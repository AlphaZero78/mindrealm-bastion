import {eventFor,towers} from './core/content.js';
import {eventStory} from './core/event-stories.js';
import {eventLandscape} from './view/event-illustration.js';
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

function eventMaterials(state,effects,index,bag,preview){
 const labels=[];
 if(effects.recycle){
  const options=bag.stored.map(u=>{
   const candidate=eventPreview(state,index,{uid:u.uid});
   return `<option value="${e(u.uid)}" ${u.uid===preview.recycleUid?'selected':''} ${candidate.canChoose?'':'disabled'}>${e(towers[u.type].name)} T${u.tier}${u.branch||''} · ${e(u.uid)}</option>`;
  }).join('');
  labels.push(`<label class="event-material">回收库存构造<select data-event-unit="${index}" aria-label="选择要回收的库存构造">${options||'<option value="">没有可回收的库存构造</option>'}</select></label>`);
 }
 if(effects.consume_item){
  const options=bag.items.map(item=>`<option value="${e(item.uid)}" ${item.uid===preview.itemUid?'selected':''}>${e(items[item.type].name)}</option>`).join('');
  labels.push(`<label class="event-material">需交出的道具<select data-event-item="${index}" aria-label="选择要交出的道具">${options||'<option value="">没有可交换的道具</option>'}</select></label>`);
 }
 return labels.length?`<div class="event-fold event-materials" id="event-materials-${index}" inert><div>${labels.join('')}</div></div>`:'';
}

function choiceCard(state,choice,index,label,bag){
 const preview=eventPreview(state,index),materials=eventMaterials(state,choice.effects,index,bag,preview);
 const foldId=`event-details-${index}`;
 return `<article class="event-card event-choice${preview.canChoose?'':' unavailable'}" data-event-card="${index}" style="--order:${index}">
  <button type="button" class="event-choice-button" data-action="event-choice" data-index="${index}" aria-expanded="false" aria-controls="${foldId}${materials?' event-materials-'+index:''}" ${preview.canChoose?'':'disabled'}>
   <span class="event-choice-heading"><strong class="event-option-title">${e(label)}</strong><span class="event-choice-cue" aria-hidden="true">${icon('arrow')}</span></span>
   <span class="event-choice-hint" ${preview.canChoose?'hidden':''}>${e(preview.failures.join(' · ')||preview.details.find(row=>row.startsWith('条件不足'))||'条件不足')}</span>
   <span class="event-fold" id="${foldId}" aria-hidden="true"><span><span class="event-result">${eventEffectRows(preview.details,preview.failures)}</span><span class="event-prompt">再次点击确认</span></span></span>
  </button>${materials}</article>`;
}

function outcomeCard(branch,outcome,state){
 const onward=outcome.followup?'进入精英战准备':state.rewardQueue.length?'查看获得的奖励':'继续前进';
 return `<article class="event-card event-outcome"><button type="button" class="event-choice-button event-continue" data-action="event-continue">
  <span class="event-outcome-copy"><strong class="event-option-title">${e(branch.title)}</strong><span class="event-result">${eventEffectRows(outcome.details)}</span><span class="event-onward">${onward}${icon('arrow')}</span></span>
 </button></article>`;
}

export function eventScene(state,hud){
 const data=state.currentNode.eventData,event=eventFor(state,data.id),story=eventStory(state,data.id),outcome=data.outcome,branch=outcome&&{...story.choices[outcome.index],...outcome},bag=inventoryStatus(state);
 const chosen=outcome&&event.choices[outcome.index];
 if(chosen?.effects.gain_clue&&!chosen.risk)branch.text=story.choices[outcome.index].text;
 const options=outcome?outcomeCard(branch,outcome,state):event.choices.map((choice,index)=>choiceCard(state,choice,index,story.choices[index].label,bag)).join('');
 return `<main class="app-shell event-screen">${hud}<section class="event-stage ${outcome?'is-outcome':''}" aria-label="${e(event.title)}">${eventLandscape(data.id,event.title)}<div class="event-shade" aria-hidden="true"></div><div class="event-location">${outcome?'事件回响':'未知信号'}</div><div class="event-story-wrap"><div class="event-story"><header class="event-title-ribbon"><h2>${e(event.title)}</h2><button type="button" class="event-skip" data-action="event-skip" hidden>显示全文</button></header><p class="event-prose">${e(branch?branch.text:story.intro)}</p></div></div><div class="event-options-wrap"><div class="event-options" aria-label="${outcome?'事件结果':'可选行动'}">${options}${!outcome&&data.designVersion===2?'<button class="event-decline" data-action="event-decline">保留资源，继续赶路</button>':''}</div></div></section></main>`;
}

// The instrument and the illustration remain connected while the decision is signed.
// Only changed HUD values or slots are patched, including inventory paid to an event.
function patchHud(live,next){
 if(live.isEqualNode(next))return;
 if(live.nodeType!==next.nodeType||live.nodeName!==next.nodeName){live.replaceWith(next.cloneNode(true));return;}
 if(live.nodeType===Node.TEXT_NODE){live.nodeValue=next.nodeValue;return;}
 for(const attr of [...live.attributes])if(!next.hasAttribute(attr.name))live.removeAttribute(attr.name);
 for(const attr of next.attributes)if(live.getAttribute(attr.name)!==attr.value)live.setAttribute(attr.name,attr.value);
 if(live.childNodes.length!==next.childNodes.length){live.replaceChildren(...next.childNodes);return;}
 const children=[...next.childNodes];
 children.forEach((node,i)=>patchHud(live.childNodes[i],node));
}

export function refreshEventScene(main,markup){
 const template=document.createElement('template');template.innerHTML=markup;
 const next=template.content,stage=main.querySelector('.event-stage');
 patchHud(main.querySelector('.run-hud'),next.querySelector('.run-hud'));
 stage.classList.toggle('is-outcome',!!next.querySelector('.is-outcome'));
 stage.classList.remove('choices-enter','event-revealing','play-entrance','awaiting-print');
 for(const selector of ['.event-location','.event-prose']){
  const live=stage.querySelector(selector),fresh=next.querySelector(selector);
  if(!live.isEqualNode(fresh))live.replaceWith(fresh);
 }
 const options=stage.querySelector('.event-options'),fresh=next.querySelector('.event-options');
 const card=options.querySelector('.event-choice.is-armed'),receipt=fresh.querySelector('.event-outcome');
 if(!card||!receipt){if(!options.isEqualNode(fresh))options.replaceWith(fresh);return;}
 const before=card.getBoundingClientRect(),button=card.querySelector('button'),hadFocus=card.contains(document.activeElement);
 card.className=receipt.className;
 card.removeAttribute('data-event-card');card.removeAttribute('style');
 patchHud(button,receipt.querySelector('button'));
 for(const child of [...card.children])if(child!==button)child.remove();
 for(const sibling of [...options.children])if(sibling!==card)sibling.remove();
 options.setAttribute('aria-label',fresh.getAttribute('aria-label'));
 if(hadFocus)button.focus({preventScroll:true});
 if(document.body.classList.contains('reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const after=card.getBoundingClientRect(),zoom=after.width/card.offsetWidth||1;
 card.animate([
  {translate:`${(before.right-after.right)/zoom}px ${(before.top-after.top)/zoom}px`,width:`${before.width/zoom}px`,height:`${before.height/zoom}px`},
  {translate:'0 0',width:`${after.width/zoom}px`,height:`${after.height/zoom}px`}
 ],{duration:320,easing:'cubic-bezier(.35,0,.18,1)'});
}

export function revealEvent(stage,{lead=stage.classList.contains('is-outcome')?85:250}={}){
 const prose=stage.querySelector('.event-prose'),options=stage.querySelector('.event-options'),skip=stage.querySelector('.event-skip');
 const full=prose.textContent,letters=Array.from(full),spoken=document.createElement('span'),waiting=document.createElement('span');
 const accessible=document.createElement('span');accessible.className='sr-only';accessible.textContent=full;
 spoken.setAttribute('aria-hidden','true');waiting.setAttribute('aria-hidden','true');waiting.style.visibility='hidden';waiting.textContent=full;
 const receipt=stage.classList.contains('is-outcome');
 prose.replaceChildren(accessible,spoken,waiting);options.inert=!receipt;skip.hidden=false;stage.classList.add('event-revealing');
 const started=performance.now(),duration=Math.min(1350,Math.max(440,letters.length*13));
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
   if(immediate)stage.classList.remove('play-entrance');else if(!receipt)stage.classList.add('choices-enter');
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
