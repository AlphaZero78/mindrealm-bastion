import {seededRandom,shuffle,towers} from './content.js';
import {onField,unitStats,cellAt} from './rules.js';

// Only known, competing ordinary battles carry recovery orders. Use a private
// stream so map links, encounters, events, and normal rewards never move.
const opening=['intact','distance','tandem','reserve'];
const later=[...opening,'ridge','silence'];
export function assignRecovery(layers,seed,act){
  for(const layer of layers){
    const battles=layer.filter(node=>node.type==='battle');
    if(battles.length<2)continue;
    const floor=layer[0].floor;
    const deck=shuffle(floor===0?opening:later,seededRandom(`${seed}:recovery:${act}:${floor}`));
    battles.forEach((node,i)=>{node.recovery=deck[i];});
  }
}

export const validRecovery=id=>later.includes(id);
export function recoveryGoal(state,node=state.currentNode){
  if(node?.type!=='battle'||node.originalType||node.eventEncounter||!validRecovery(node.recovery))return null;
  const id=node.recovery,act=state.act;
  switch(id){
    case 'intact':return {id,name:'守住阵线',text:'没有敌人突破，也没有构造损毁'};
    case 'reserve':return {id,name:'预留带宽',text:'开战时至少空出 3 带宽，全程零突破',target:3};
    case 'distance':{
      const target=4+2*act;
      return {id,name:'远距截击',text:`在距火种至少 12 格处击破 ${target} 个敌人`,target};
    }
    case 'tandem':{
      const target=100+80*act;
      return {id,name:'协同防守',text:`近战和远程构造各造成 ${target} 点生命伤害`,target};
    }
    case 'ridge':{
      const target=360+240*act;
      return {id,name:'高台压制',text:`用 2 级及以上高台的远程构造造成 ${target} 点生命伤害`,target};
    }
    case 'silence':{
      const target=5+2*act;
      return {id,name:'无声清除',text:`完全抵消 ${target} 个敌人的死亡压力`,target};
    }
  }
}

export function recoveryProgress(goal,score){
  const {id,target}=goal;
  const count=(value,label)=>({met:value>=target,failed:false,text:`${label} ${Math.min(target,Math.floor(value))}/${target}`});
  switch(id){
    case 'intact':{
      const failed=score.breaches>0||score.broken>0;
      return {met:!failed,failed,text:`${score.breaches} 突破 · ${score.broken} 损毁`};
    }
    case 'reserve':{
      const failed=score.breaches>0||score.spare<target;
      return {met:!failed,failed,text:`开战空余 ${score.spare} · ${score.breaches} 突破`};
    }
    case 'distance':return count(score.far,'远距击破');
    case 'tandem':return {met:Math.min(score.melee,score.ranged)>=target,failed:false,
      text:`近战 ${Math.min(target,Math.floor(score.melee))}/${target} · 远程 ${Math.min(target,Math.floor(score.ranged))}/${target}`};
    case 'ridge':return count(score.high,'高台伤害');
    case 'silence':return count(score.quiet,'完全抵消');
  }
}

// Per-fight counters cannot be derived from the bounded 600-entry pressure
// log: its oldest entries can disappear even before an expedition is over.
export function beginFieldRecord(spare){
  return {spare,far:0,quiet:0,shields:{},repairs:{},taken:{},deflected:{}};
}
const fieldDamage=(state,u)=>Math.max(0,(state.stats.damageByUnit[u.uid]||0)-(state.preBattle.stats.damageByUnit[u.uid]||0));
export function battleTotals(state){
  const before=state.preBattle,track=state.battle.record;
  let melee=0,ranged=0,high=0;
  for(const u of before.units){
    if(!onField(u)||u.hp<=0)continue;
    const damage=fieldDamage(state,u),role=towers[u.type].role;
    if(role==='melee')melee+=damage;
    if(role==='ranged'){
      ranged+=damage;
      if(cellAt(before,u.x,u.z).h>=2)high+=damage;
    }
  }
  return {melee,ranged,high,spare:track.spare,far:track.far,quiet:track.quiet,
    kills:state.stats.kills-before.stats.kills,breaches:state.stats.breaches-before.stats.breaches,
    broken:state.stats.destroyed-before.stats.destroyed};
}

// A second tray changes what can be chosen, never how much is granted.
// Preserve the original three and favour a missing third copy in the new set.
export function addRecoveryBatch(state,reward){
  const pool=state.contentPool.towers.filter(id=>!reward.options.includes(id));
  const pairs=new Set(pool.filter(id=>state.units.filter(u=>u.type===id&&u.tier===1).length===2));
  const order=shuffle(pool,seededRandom(`${state.seed}:recovery-offer:${state.currentNode.id}`));
  order.sort((a,b)=>Number(pairs.has(b))-Number(pairs.has(a)));
  reward.reserves=[...reward.options,...order.slice(0,3)];
  reward.recoveryBatch=0;
}

export function makeBattleReport(state,won,beforeDamage,afterDamage){
  const start=state.preBattle,b=state.battle,track=b.record,score=battleTotals(state);
  const goal=recoveryGoal(state);
  const units=start.units.filter(u=>onField(u)&&u.hp>0).map(u=>{
    const current=state.units.find(now=>now.uid===u.uid);
    return {uid:u.uid,type:u.type,tier:u.tier,branch:u.branch,x:u.x,z:u.z,
      hp:current.hp,maxHp:unitStats(state,current).maxHp,
      damage:fieldDamage(state,u),shield:track.shields[u.uid]||0,repaired:track.repairs[u.uid]||0,
      hits:current.hitsTaken||0,taken:track.taken[u.uid]||0,deflected:track.deflected[u.uid]||0};
  });
  const pressure=Math.max(0,afterDamage.pressure-beforeDamage.pressure);
  const drain=Math.max(0,afterDamage.drainDamage-beforeDamage.drainDamage);
  const breach=Math.max(0,afterDamage.breachDamage-beforeDamage.breachDamage);
  return {nodeId:state.currentNode.id,act:state.act,floor:state.floor,won,time:b.time,
    score,units,pressure,drain,breach,focus:state.focus-start.focus,
    restored:Math.max(0,state.spirit-start.spirit+pressure+drain+breach),
    goal:goal?.id||null,achieved:!!(won&&goal&&recoveryProgress(goal,score).met)};
}
