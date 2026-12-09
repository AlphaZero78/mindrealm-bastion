import {acts} from './core/content.js';
import {inventoryStatus} from './core/inventory.js';
import {eventArtPath} from './core/event-stories.js';
import {icon,escapeHTML as e} from './ui.js';

// The three seals depict the local relay, the memory press and the iris of the
// control core. The map beneath the last exposure is the player's actual route.
const chapters=[
 {ink:'#ecb27c',motto:'屋顶深处，最后一座中继塔还亮着。',
  seal:'frontier'},
 {ink:'#aac6ed',motto:'厂房里没有工人。冲压机还记得他们的节拍。',
  seal:'factory'},
 {ink:'#de9f9a',motto:'最后一道闸门之内，所有声音共有一个频率。',
  seal:'core'}
];

function contourPlate(act){
 // Uneven, nested isolines travel outwards as one printed sheet.
 const lines=Array.from({length:26},(_,i)=>{
  const r=18+i*12;
  const points=Array.from({length:97},(_,j)=>{
   const a=j*Math.PI/48,shape=1+.10*Math.sin(3*a+act+.2)+.065*Math.cos(5*a-act)+.035*Math.sin(8*a+i*.09);
   return (j?'L':'M')+(400+Math.cos(a)*r*shape*1.65).toFixed(1)+' '+(225+Math.sin(a)*r*shape).toFixed(1);
  }).join('');
  return `<path d="${points}Z" opacity="${i%4===0?.8:.37}"/>`;
 }).join('');
 return `<svg class="entry-contours" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".75">${lines}</g></svg>`;
}

export function playActEntry({act},map,onFinish){
 const chapter=chapters[act],duration=3200;
 const layer=document.createElement('section');
 layer.className='act-entry';layer.dataset.act=String(act);layer.style.setProperty('--chapter-ink',chapter.ink);
 layer.style.setProperty('--entry-duration',`${duration}ms`);
 layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-labelledby','entry-title');
 layer.innerHTML=`<div class="entry-plate" aria-hidden="true"></div><div class="entry-wash" aria-hidden="true"></div>
 ${contourPlate(act)}<div class="entry-ripple" aria-hidden="true"><i></i><i></i><i></i></div>
 <div class="entry-identity"><svg class="entry-seal" aria-hidden="true" viewBox="0 0 96 96"><image href="/assets/game/icons/seal--${chapter.seal}.webp" width="96" height="96"/></svg>
 <div class="entry-caption"><span class="entry-chapter">第${['一','二','三'][act]}幕</span><h2 id="entry-title">${e(acts[act].name)}</h2><p>${chapter.motto}</p></div></div>
 <button type="button" class="entry-skip">跳过 <span aria-hidden="true">››</span></button>`;
 document.body.append(layer);
 map.classList.add('act-revealing');
 let fade=null;
 const finish=(restoreFocus=true)=>{
  if(!layer.isConnected)return;
  clearTimeout(timer);fade?.cancel();layer.remove();map.classList.remove('act-revealing');onFinish();
  if(restoreFocus&&map.isConnected){map.tabIndex=-1;map.focus({preventScroll:true});}
 };
 let timer=setTimeout(()=>finish(),duration);
 const close=(restoreFocus=true)=>{
  if(!restoreFocus||document.hidden||document.body.classList.contains('reduce-motion')||!layer.animate){finish(restoreFocus);return;}
  if(fade||!layer.isConnected)return;
  const opacity=Number(getComputedStyle(layer).opacity);
  if(opacity<.035){finish();return;}
  clearTimeout(timer);map.classList.remove('act-revealing');
  fade=layer.animate([{opacity},{opacity:0}],{duration:150,easing:'ease-out',fill:'forwards'});
  fade.onfinish=()=>finish();timer=setTimeout(()=>finish(),195);
 };
 const skip=layer.querySelector('.entry-skip');
 skip.addEventListener('click',()=>close());skip.focus({preventScroll:true});
 return close;
}

export function actTransitionScene(state,hud,{reducedMotion=false}={}){
 const {overflow}=inventoryStatus(state);
 const next=state.nextAct,art=eventArtPath(next===1?'memory_press':'control_key');
 return `<main class="app-shell act-passage" data-reduced-motion="${reducedMotion}">${hud}<section class="act-passage-stage" aria-label="幕间转场"><img class="act-passage-art" src="${art}" alt="${e(acts[next].name)}的叙事场景"><div class="act-passage-shade"></div><div class="act-passage-content"><span class="eyebrow">本幕敌群已清理 · 控制信号已切断</span><div class="act-passage-emblem">${icon('map')}</div><p class="act-passage-from">离开${e(acts[state.act].name)}</p><h2>前往${e(acts[next].name)}</h2><p>火种越过这一层控制。防线、构造与沿途的选择，将随你继续深入。</p><ol class="act-passage-route">${acts.map((a,i)=>`<li class="${i<next?'complete':i===next?'next':''}"><b>${i+1}</b><span>${e(a.name)}</span></li>`).join('')}</ol><div class="act-passage-actions"><button class="btn ${overflow?'primary':'ghost'}" data-action="inventory">${overflow?'整理构造背包':'检查构造背包'}</button><button class="btn ${overflow?'ghost':'primary'}" data-action="act-continue" ${overflow?'disabled aria-describedby="act-capacity"':''}>进入第 ${next+1} 幕 ${icon('arrow')}</button></div><small id="act-capacity">${overflow?`背包超出 ${overflow} 格，整理后即可进入下一幕。`:'准备好后再进入下一幕的心神枢纽。'}</small></div></section></main>`;
}
