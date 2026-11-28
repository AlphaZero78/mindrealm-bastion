import {eventFor,towers} from './core/content.js';
import {eventStory,eventArtPath} from './core/event-stories.js';
import {eventPreview} from './core/state.js';
import {eventModifierInfo} from './core/event-balance.js';
import {inventoryStatus,items} from './core/inventory.js';
import {escapeHTML as e} from './ui.js';
import {controlIcon as icon} from './view/control-icons.js';
import {revealContent} from './view/interface-motion.js';

// Older saves recorded the future exchanges in parentheses on the receipt.
export const displayedEventDetail=line=>line.startsWith('获得线索：')?line.split('（')[0]:line;

export function eventEffectRows(details,failures=[]){
 return details.map(line=>{
  const text=displayedEventDetail(line);
  const warning=failures.includes(text)||text.startsWith('条件不足')||text.includes('将导致本局失败');
  const formatted=e(text)
   .replace(/^([0-9]+%)：/, '<b class="event-chance">$1</b>：')
   .replace(/(^|\s)([+-]\d+(?:\.\d+)?%?)/g,(_,space,value,offset,line)=>{
    const pressure=line.slice(0,offset).endsWith(eventModifierInfo.pressure_mult[0]);
    const cost=pressure?value.startsWith('+'):value.startsWith('-');
    return `${space}<b class="event-value ${cost?'cost':'gain'}">${value}</b>`;
   });
  return `<span class="event-effect-row${warning?' is-warning':''}">${formatted}</span>`;
 }).join('');
}

export function eventScene(state,hud){
 const data=state.currentNode.eventData,event=eventFor(state,data.id),story=eventStory(state,data.id),outcome=data.outcome,branch=outcome&&{...story.choices[outcome.index],...outcome},bag=inventoryStatus(state);
 const chosen=outcome&&event.choices[outcome.index];
 if(chosen?.effects.gain_clue&&!chosen.risk)branch.text=story.choices[outcome.index].text;
 const options=outcome?`<article class="event-outcome"><h3 class="event-option-title">${e(branch.title)}</h3><div class="event-result">${eventEffectRows(outcome.details)}</div><button class="event-choice-button event-continue" data-action="event-continue"><strong>${outcome.followup?'进入精英战准备':state.rewardQueue.length?'查看获得的奖励':'继续前进'}</strong>${icon('arrow')}</button></article>`:event.choices.map((choice,index)=>{
  const preview=eventPreview(state,index),fx=choice.effects;
  return `<article class="event-choice ${preview.canChoose?'':'unavailable'}" data-event-card="${index}" style="--order:${index}"><div class="event-action-track"><button class="event-choice-button" data-action="event-choice" data-index="${index}" aria-expanded="false" aria-controls="event-confirmation-${index}" ${preview.canChoose?'':'disabled'}><strong class="event-option-title">${e(story.choices[index].label)}</strong><span class="event-effects-body"><span class="event-result">${eventEffectRows(preview.details,preview.failures)}</span><span class="event-choice-cue" aria-hidden="true">${icon('arrow')}</span></span><span class="event-choice-hint" ${preview.canChoose?'hidden':''}>条件不足</span></button><button type="button" class="event-confirmation" id="event-confirmation-${index}" data-action="event-confirm" data-index="${index}" aria-label="确认：${e(story.choices[index].label)}" hidden>${icon('check')}<span>确认</span></button></div>${fx.recycle?`<label class="event-material">回收库存构造<select data-event-unit="${index}" aria-label="选择要回收的库存构造">${bag.stored.map(u=>`<option value="${u.uid}" ${u.uid===preview.recycleUid?'selected':''}>${e(towers[u.type].name)} T${u.tier}${u.branch||''} · ${u.uid}</option>`).join('')||'<option value="">没有可回收的库存构造</option>'}</select></label>`:''}${fx.consume_item?`<label class="event-material">需交出的道具<select data-event-item="${index}" aria-label="选择要交出的道具">${bag.items.map(item=>`<option value="${item.uid}" ${item.uid===preview.itemUid?'selected':''}>${e(items[item.type].name)}</option>`).join('')||'<option value="">没有可交换的道具</option>'}</select></label>`:''}</article>`;
 }).join('');
 const art=eventArtPath(data.id);
 return `<main class="app-shell event-screen">${hud}<section class="event-stage ${outcome?'is-outcome':''}" aria-label="${e(event.title)}"><div class="event-landscape"><img class="event-atmosphere" src="${art}" alt="" aria-hidden="true"><div class="event-aperture"><img class="event-cg" src="${art}" alt="${e(event.title)}的场景插画" fetchpriority="high"></div></div><div class="event-shade" aria-hidden="true"></div><div class="event-location">${outcome?'事件回响':'未知信号'}</div><div class="event-story-wrap"><div class="event-story"><header class="event-title-ribbon"><h2>${e(event.title)}</h2><button type="button" class="event-skip" data-action="event-skip" hidden>显示全文</button></header><p class="event-prose">${e(branch?branch.text:story.intro)}</p></div></div><div class="event-options-wrap"><div class="event-options" aria-label="${outcome?'事件结果':'可选行动'}">${options}${!outcome&&data.designVersion===2?'<button class="event-decline" data-action="event-decline">保留资源，继续赶路</button>':''}</div></div></section></main>`;
}

export function revealEvent(stage){
 const prose=stage.querySelector('.event-prose'),options=stage.querySelector('.event-options'),skip=stage.querySelector('.event-skip');
 const full=prose.textContent,letters=Array.from(full),spoken=document.createElement('span'),waiting=document.createElement('span');
 const accessible=document.createElement('span');accessible.className='sr-only';accessible.textContent=full;
 spoken.setAttribute('aria-hidden','true');waiting.setAttribute('aria-hidden','true');waiting.style.visibility='hidden';waiting.textContent=full;
 prose.replaceChildren(accessible,spoken,waiting);options.inert=true;skip.hidden=false;stage.classList.add('event-revealing');
 const started=performance.now(),lead=stage.classList.contains('is-outcome')?70:190,duration=Math.min(1500,Math.max(500,letters.length*15));
 let raf=0,last=0,done=false;
 function finish(immediate=false){
  if(done)return false;done=true;cancelAnimationFrame(raf);
  const focused=skip===document.activeElement;
  options.inert=false;skip.hidden=true;stage.classList.remove('event-revealing');
  if(immediate==='skip'&&stage.isConnected&&!document.hidden&&!document.body.classList.contains('reduce-motion')&&waiting.animate){
   accessible.remove();spoken.removeAttribute('aria-hidden');waiting.removeAttribute('aria-hidden');waiting.style.visibility='visible';
   const fade=waiting.animate([{opacity:0},{opacity:1}],{id:'interface-reveal',duration:155,easing:'ease-out'});
   fade.oncancel=fade.onfinish=()=>{if(waiting.parentNode===prose)prose.textContent=full;};
   stage.classList.remove('play-entrance');revealContent(options);
  }else{
   prose.textContent=full;
   if(immediate)stage.classList.remove('play-entrance');else stage.classList.add('choices-enter');
  }
  if(focused)options.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  return true;
 }
 function frame(now){
  if(!stage.isConnected||document.hidden){finish(true);return;}
  const count=Math.floor(letters.length*Math.max(0,Math.min(1,(now-started-lead)/duration)));
  if(count===letters.length){finish();return;}
  if(count!==last){spoken.textContent=letters.slice(0,count).join('');waiting.textContent=letters.slice(count).join('');last=count;}
  raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
 return finish;
}
