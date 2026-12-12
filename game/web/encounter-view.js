import {enemies} from './core/content.js';
import {entriesOf} from './core/rules.js';
import {enemyTactics} from './core/enemy-expansion.js';
import {escapeHTML as e,icon,n,sprite} from './ui.js';
import {readout} from './view/readouts.js';
import {revealContent} from './view/interface-motion.js';

const abilityHints={
 none:'沿通路推进，攻击拦路构造',sprint:'预警后短时冲刺',shield:'自带护盾，周期补盾',
 haste:'提高附近敌人的移速',split:'死亡时分裂出援兵',air:'越过地形与地面阻挡',
 tower_hunter:'远程攻击各类构造',siege:'攻击构造，快速拆除屏障',heal:'恢复附近敌人的生命',
 jam:'降低带宽，效果可叠加',teleport:'沿通路向前迁跃',copy:'复制附近的普通敌人',
 pressure_aura:'提高附近敌人的死亡压力',armored:'重甲推进，攻击附带穿甲',
 group_shield:'为附近敌人补充护盾',summon:'召来援兵',
 corrode_resistance:'降低精神抗性，可叠加',explode:'死亡时对附近构造造成爆炸'
};
const specificHints={spirit_taxer:'腐蚀抗性，直接造成精神伤害',chorus_overseer:'群体护盾，后续阶段干扰带宽',zero_frequency_mind:'范围冲击构造，快速拆障'};
const entryId=value=>typeof value==='string'?value:value?.id;
const entryNames={north:'北入口',west:'西入口',east:'东入口',south:'南入口'};

/** Qualitative labels consume the same movement and ability facts as combat. */
export function enemyBrief(spec,state=null){
 return {movement:spec.air?'air':'ground',movementLabel:spec.air?'飞行':'陆地',siege:spec.ability==='siege',
  rank:spec.kind==='boss'?'首领':spec.kind==='elite'?'精英':null,
  feature:enemyTactics(state,spec.id)?.brief||specificHints[spec.id]||abilityHints[spec.ability]||spec.description.split('。')[0]};
}

export function encounterEntries(state,plan){
 const definitions=new Map(entriesOf(state).map(entry=>[entry.id,entry])),entryList=Array.isArray(plan.entries)?plan.entries:Object.values(plan.entries||{});
 for(const entry of entryList)if(typeof entry==='object')definitions.set(entry.id,entry);
 const queue=plan.queue||[],ids=[...new Set([...entryList.map(entryId),...queue.map(item=>entryId(item.entry))])].filter(Boolean);
 return ids.map(id=>{
  const scheduled=queue.filter(item=>entryId(item.entry)===id),types=new Map();
  for(const item of scheduled)types.set(item.type,(types.get(item.type)||0)+1);
  return{id,name:definitions.get(id)?.name||entryNames[id]||id,total:scheduled.length,
   firstAt:scheduled.length?Math.min(...scheduled.map(item=>item.at)):null,
   enemies:[...types].map(([type,count])=>({type,count,...enemyBrief(enemies[type],state)}))};
 });
}

export function nextArrivalText(plan,id){
 const next=plan.queue?.find((row,index)=>index>=(plan.spawned||0)&&entryId(row.entry)===id);
 if(!next)return '本入口已无待到达敌人';
 const seconds=Math.ceil(next.at-(plan.time||0));
 return `${enemies[next.type].name} · ${seconds>0?`${seconds} 秒后`:'等待入场'}`;
}

export function encounterProgress(state,plan){
 const total=plan.queue?.length||0,arrived=plan.spawned||0,combat=state.phase==='battle';
 return `<section class="arrival-strip" aria-label="计划敌群到达进度"><div class="arrival-heading"><span>已到达</span><b id="arrival-count">${readout('arrived',arrived)} / ${readout('scheduled',total)}</b></div><progress id="arrival-progress" class="arrival-progress" max="${Math.max(1,total)}" value="${arrived}" aria-label="计划敌人已到达数量"></progress><small id="hud-enemies" ${combat?'':'hidden'}>${combat?`${readout('active-enemies',plan.enemies?.filter(enemy=>!enemy.dead).length||0)} 活动 / ${readout('waiting-enemies',Math.max(0,total-arrived))} 待到达`:''}</small></section><p id="hud-wave" class="encounter-alert" ${combat&&plan.bossKilled?'':'hidden'}>首领已击败 · 清理余敌</p>`;
}

export function entranceMarkers(state,plan){
 const entries=encounterEntries(state,plan);
 const cards=entries.map(entry=>`<section class="entry-intel" data-entry="${e(entry.id)}"><button type="button" class="gate-toggle" data-action="enemy-intel" aria-expanded="false" aria-controls="gate-roster-${e(entry.id)}" aria-label="${e(entry.name)}威胁，计划 ${entry.total} 个敌人">${e(entry.name)} <b>${entry.total}</b><i aria-hidden="true"></i></button><div class="gate-roster" id="gate-roster-${e(entry.id)}" hidden><header class="entry-intel-heading"><h3>${e(entry.name)}威胁</h3><span>计划 ${entry.total}${entry.firstAt===null?'':` · ${n(entry.firstAt)} 秒起`}</span></header><p class="gate-next">${e(nextArrivalText(plan,entry.id))}</p><div class="entry-enemies">${entry.enemies.map(item=>{
  const spec=enemies[item.type];
  return `<button class="entry-enemy" data-action="enemy-info" data-id="${e(item.type)}" data-enemy-count="${item.count}" aria-label="${e(spec.name)}，${item.movementLabel}${item.siege?'、攻城':''}${item.rank?'、'+item.rank:''}，${e(item.feature)}，计划 ${item.count} 个，查看详情">${sprite(item.type,'enemies','threat-portrait')}<span class="entry-enemy-copy"><span class="entry-enemy-heading"><strong>${e(spec.name)}</strong><b>×${item.count}</b></span><span class="enemy-traits"><span class="enemy-trait ${item.movement}">${item.movementLabel}</span>${item.siege?'<span class="enemy-trait siege">攻城</span>':''}${item.rank?`<span class="enemy-trait rank">${item.rank}</span>`:''}</span><span class="enemy-feature">${e(item.feature)}</span></span></button>`;
 }).join('')||'<span class="entry-empty">本入口暂无计划敌人</span>'}</div><button class="btn ghost wide encounter-details" data-action="encounter">本场完整队列 ${icon('arrow')}</button></div></section>`).join('');
 return `<div class="gate-markers enemy-intel" role="group" aria-label="入口威胁">${cards}</div>`;
}

// Reuse the battlefield projection, including its internal resolution and the HUD's CSS zoom.
// Fit the roster next to its marker, leaving every other marker clickable.
// A column may be split into several vertical gaps by the other entrances.
function rosterBox(anchor,buttons,w,h){
 const {left,right,top}=anchor,center=(left+right)/2,gap=4,width=Math.min(250,w-2*gap);
 const columns=[
  {x:right+gap,width:Math.min(width,w-right-2*gap),outer:center>=w/2},
  {x:Math.max(gap,left-width-gap),width:Math.min(width,left-2*gap),outer:center<w/2},
  {x:Math.max(gap,Math.min(w-width-gap,center-width/2)),width}
 ];
 let best;
 for(const column of columns){
  const {x,width}=column;
  if(width<Math.min(172,w-2*gap))continue;
  const obstacles=buttons.filter(b=>b.left<x+width+gap&&b.right>x-gap).sort((a,b)=>a.top-b.top);
  let start=gap;
  for(const stop of [...obstacles,{top:h,bottom:h}]){
   const height=Math.min(312,stop.top-gap-start);
   if(height>0){
    const y=Math.max(start,Math.min(stop.top-gap-height,top));
    const detached=Math.max(0,top-y-height,y-anchor.bottom);
    const score=width*height-detached*140+(column.outer?5000:0);
    if(!best||score>best.score)best={x,y,width,height,score};
   }
   start=Math.max(start,stop.bottom+gap);
  }
 }
 return best;
}

export function bindEntranceMarkers(layer,field,openId=null){
 if(!layer)return null;
 const gates=new Map(entriesOf(field.state).map(entry=>[entry.id,entry]));
 const markers=[...layer.querySelectorAll('.entry-intel')].map(element=>({
  element,gate:gates.get(element.dataset.entry),button:element.querySelector('.gate-toggle'),
  panel:element.querySelector('.gate-roster'),clock:element.querySelector('.gate-next')
 })).filter(marker=>marker.gate);
 let opened=null,lastCamera='';
 function select(marker){
  if(opened){opened.element.classList.remove('expanded');opened.button.setAttribute('aria-expanded','false');opened.panel.inert=true;opened.panel.hidden=true;}
  opened=marker;
  if(opened){opened.element.classList.add('expanded');opened.button.setAttribute('aria-expanded','true');opened.panel.inert=false;opened.panel.hidden=false;}
  lastCamera='';
 }
 function position(){
  const c=field.camera,w=layer.clientWidth,h=layer.clientHeight;
  if(!w||!h||!c.width||!c.height)return;
  const key=[c.x,c.z,c.yaw,c.scale,c.width,c.height,w,h,field.state.terrain.revision].join('/');
  if(lastCamera===key)return;
  lastCamera=key;
  // Reserve the HTML badges in the canvas label solver. Both use the same
  // projection, even when the interface has a different zoom from the field.
  const occupied=field.entranceRects=[],buttons=[];
  const reserve=(x,y,width,height)=>occupied.push({
    left:x*c.width/w,right:(x+width)*c.width/w,top:y*c.height/h,bottom:(y+height)*c.height/h
  });
  for(const marker of markers){
   const {gate,element,button}=marker,x=gate.x+.5,z=gate.z+.5,ground=field.heightAt(gate.x,gate.z);
   const base=field.p(x,z,ground),top=field.p(x,z,ground+1.65);
   const visible=base.x>=0&&base.x<=c.width&&base.y>=0&&base.y<=c.height;
   element.hidden=!visible;
   if(!visible){if(opened===marker)select(null);continue;}
   const half=button.offsetWidth/2,buttonHeight=button.offsetHeight;
   const left=Math.round(Math.max(half+3,Math.min(w-half-3,top.x*w/c.width)));
   const bottom=Math.round(Math.max(buttonHeight+4,Math.min(h-3,top.y*h/c.height-3)));
   element.style.transform=`translate(${left}px,${bottom}px)`;
   buttons.push({marker,left:left-half,right:left+half,top:bottom-buttonHeight,bottom});
   reserve(left-half,bottom-buttonHeight,half*2,buttonHeight);
  }
  if(!opened)return;
  const anchor=buttons.find(b=>b.marker===opened),panel=opened.panel;
  const box=rosterBox(anchor,buttons,w,h);
  if(!box){select(null);return;}
  const center=(anchor.left+anchor.right)/2;
  panel.style.width=`${box.width}px`;panel.style.maxHeight=`${box.height}px`;
  panel.style.left=`${box.x-center}px`;panel.style.top=`${box.y-anchor.bottom}px`;
  reserve(box.x,box.y,panel.offsetWidth,panel.offsetHeight);
 }
 select(markers.find(marker=>marker.gate.id===openId)||null);
 return {position,get openId(){return opened?.gate.id;},
  toggle(button){const marker=markers.find(m=>m.button===button);select(opened===marker?null:marker);position();},
  close(focus=false){if(!opened)return false;const button=opened.button;select(null);if(focus)button.focus({preventScroll:true});return true;},
  updateClock(plan){if(opened){const label=nextArrivalText(plan,opened.gate.id);if(opened.clock.textContent!==label){opened.clock.textContent=label;revealContent(opened.clock,2);}}}
 };
}
