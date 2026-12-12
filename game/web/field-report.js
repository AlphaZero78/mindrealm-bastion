import {enemies,towers} from './core/content.js';
import {enemyTactics} from './core/enemy-expansion.js';
import {makeEncounter,currentResistance} from './core/battle.js';
import {onField,bandwidthState} from './core/rules.js';
import {battleTotals,recoveryGoal,recoveryProgress} from './core/field-recovery.js';
import {escapeHTML as e,n,sprite} from './ui.js';
import {controlIcon} from './view/control-icons.js';

const signed=value=>(value>0?'+':'')+n(value);
const countAir=plan=>plan.queue.reduce((sum,row)=>sum+Number(!!enemies[row.type].air),0);
const formatReportTitle=report=>`第 ${report.act+1} 幕 · 第 ${report.floor+1} 层`;

export function routeFacts(state,node){
  const combat=['battle','elite'].includes(node.type)&&!node.originalType&&state.terrain&&state.maps[state.act].id!=='tutorial-route';
  if(!combat)return `<div><dt>风险</dt><dd>${e(node.risk)}</dd></div><div><dt>收益</dt><dd>${e(node.reward)}</dd></div>`;
  // Generate for the *destination* floor. Never resolve a question mark, or
  // expose the identity of the boss ahead of its story reveal.
  const plan=makeEncounter({...state,floor:node.floor},node),air=countAir(plan);
  const elite=plan.queue.find(row=>enemies[row.type].kind==='elite');
  const guards=plan.queue.filter(row=>enemyTactics(state,row.type)?.guard).length;
  const special=elite?' · '+enemies[elite.type].name:'';
  const ground=String(plan.total-air)+(guards?'（重盾 '+guards+'）':'');
  const goal=recoveryGoal(state,node);
  return `<div><dt>风险</dt><dd>地面 ${ground} · 飞行 ${air}${e(special)}</dd></div>
    <div><dt>收益</dt><dd>${node.type==='battle'?'构造三选一、专注、恢复':e(node.reward)}</dd></div>
    ${goal?`<div class="route-order"><dt>战地回收</dt><dd>${goal.text}<small>达成后可多看一组构造</small></dd></div>`:''}`;
}

export function battleOrder(state){
  const goal=recoveryGoal(state);if(!goal)return '';
  return `<button class="field-order" type="button" data-action="recovery-info" aria-label="可选战地回收 · ${goal.name}，${goal.text}" title="${goal.text}">
    <span>回收</span><strong>${goal.name}</strong><small></small>
  </button>`;
}

export function updateOrder(button,state){
  if(!button||!state.battle?.record||!state.preBattle)return;
  const goal=recoveryGoal(state);if(!goal)return;
  const progress=recoveryProgress(goal,battleTotals(state));
  const status=progress.failed?'missed':progress.met&&goal.id!=='reserve'&&goal.id!=='intact'?'met':'active';
  if(button.dataset.status!==status)button.dataset.status=status;
  const copy=button.querySelector('small'),value=progress.failed?'未达成':progress.text;
  if(copy.textContent!==value)copy.textContent=value;
}

export function orderDetails(state){
  const goal=recoveryGoal(state);
  if(!goal)return '';
  const current=state.phase==='battle'&&state.battle?.record?recoveryProgress(goal,battleTotals(state)):null;
  const spare=state.phase==='prep'&&goal.id==='reserve'?bandwidthState(state):null;
  const hint=current?current.text+(current.failed?' · 本场已错过':''):spare?`当前空余带宽 ${spare.cap-spare.used}`:'';
  return `<div class="order-details"><h3>${goal.name}</h3><p>${goal.text}。</p>
    ${hint?`<p class="order-count">${hint}</p>`:''}
    <p>达成目标并守住火种后，第一份构造奖励会多出一组候选。可以来回比较两组，最后领取一座。</p>
    <p>未达成也能照常领取战斗奖励。</p></div>`;
}

export function preflight(state,plan){
  const bw=bandwidthState(state),air=countAir(plan),goal=recoveryGoal(state);
  const live=state.units.filter(u=>onField(u)&&u.hp>0&&!bw.disabled.includes(u.uid));
  const antiAir=live.filter(u=>['air','all'].includes(towers[u.type].targets));
  const threats=[];
  if(!live.length)threats.push('当前没有部署任何存活构造，敌人将直接威胁火种。');
  else if(!live.some(u=>towers[u.type].attack_kind!=='support'))threats.push('只有支援构造在场，无法主动攻击敌人。');
  else if(air&&!antiAir.length)threats.push(`本场有 ${air} 个飞行敌人，防线缺少对空火力。可部署能对空的远程构造。`);
  if(goal?.id==='reserve'&&bw.cap-bw.used<goal.target)threats.push(`当前空余带宽不足 ${goal.target}，本场无法完成回收。常规奖励不受影响。`);
  return `<div class="preflight">
    <p>${live.length} 个构造已部署 · 带宽 ${bw.used} / ${bw.cap} · 抗性 ${n(currentResistance(state))}</p>
    <p>地面 ${plan.total-air} · 飞行 ${air}${air?`　防线中有 ${antiAir.length} 座可对空`:''}</p>
    ${goal?`<p class="preflight-order">战地回收（可选）<strong>${goal.text}</strong></p>`:''}
    ${threats.map(text=>`<div class="danger-line">${text}</div>`).join('')}
    <p>战斗中可暂停和调整速度。开战后不能调整部署、维修、升阶或改造地形。</p>
  </div>`;
}

export function reportLink(report,returnTo=''){
  if(!report)return '';
  if(returnTo)return `<button type="button" class="btn prior-report" data-action="field-report" data-return-to="${e(returnTo)}">${formatReportTitle(report)} · 查看战报 ${controlIcon('arrow')}</button>`;
  const {score}=report,broken=report.units.filter(u=>u.hp<=0);
  const lost=report.breach+report.pressure+report.drain;
  const news=broken.length===1?towers[broken[0].type].name+'损毁':score.broken?`${score.broken} 座损毁`:'';
  return `<button class="report-link" type="button" data-action="field-report">
    <span><b>击破 ${score.kills} · 突破 ${score.breaches} · 专注 ${signed(report.focus)}</b>
    <small>精神损失 ${n(lost)} · 恢复 ${n(report.restored)}${news?` <em>${news}</em>`:''}</small></span>
    <strong>战报 ${controlIcon('arrow')}</strong>
  </button>`;
}

export function reportBody(report){
  const {score}=report,goal=report.goal&&recoveryGoal(report,{type:'battle',recovery:report.goal});
  const progress=goal&&recoveryProgress(goal,score);
  const units=[...report.units].sort((a,b)=>Number(a.hp>0)-Number(b.hp>0)||b.damage-a.damage);
  const result=report.achieved?'回收成功':!report.won?'防线失守':'未达成';
  const metric=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const unengaged=units.filter(u=>!u.hits&&!u.damage&&!u.shield&&towers[u.type].role==='melee');
  const silent=units.filter(u=>!u.damage&&!u.shield&&towers[u.type].role==='ranged');
  const deflected=units.reduce((total,u)=>total+(u.deflected||0),0);
  const names=group=>group.map(u=>towers[u.type].name+' #'+e(u.uid.slice(1))).join('、');
  const taken=u=>u.taken==null?u.hits+' 次':n(u.taken)+(u.hits?`<small>${u.hits} 次</small>`:'');
  return `<section class="field-report">
    <div class="report-heading"><strong>${report.won?'守住火种':'防线失守'}</strong><span>${formatReportTitle(report)} · ${n(report.time)} 秒</span></div>
    <dl class="report-numbers">${metric('击破',score.kills)}${metric('突破',score.breaches)}${metric('新增损毁',score.broken)}${metric('专注变化',signed(report.focus))}</dl>
    <p class="report-loss">死亡压力 ${n(report.pressure)}　突破伤害 ${n(report.breach)}${report.drain?`　精神征收 ${n(report.drain)}`:''}　精神恢复 ${n(report.restored)}</p>
    ${goal?`<div class="report-order"><strong>${goal.name} · ${result}</strong><span>${goal.text}</span><small>${progress.text}</small></div>`:''}
    ${deflected>0?`<p class="report-deflect">重盾从正面挡掉了 <b>${n(deflected)}</b> 点伤害。侧后方攻击、迫击炮和无人机可以绕过正面减伤。</p>`:''}
    <h3>本场参战构造</h3>
    ${!units.length?'<p>没有存活构造参战。</p>':`<div class="report-rows">
      <div class="report-row report-labels"><span>构造与位置</span><span>生命伤害</span><span>破盾伤害</span><span>维修量</span><span>承伤</span><span>战后耐久</span></div>
      ${units.map(u=>`<div class="report-row${u.hp<=0?' wrecked':''}">
       <span class="report-unit">${sprite(u.type,'towers','small',u)}<span>${towers[u.type].name} T${u.tier}${u.branch||''}
       <small>#${e(u.uid.slice(1))} · (${u.x}, ${u.z})</small></span></span>
       <span data-label="生命伤害">${n(u.damage)}</span><span data-label="破盾伤害">${n(u.shield)}</span>
       <span data-label="维修量">${n(u.repaired)}</span><span data-label="承伤" class="report-taken">${taken(u)}</span>
       <span data-label="耐久">${u.hp>0?n(u.hp)+' / '+n(u.maxHp):'损毁'}</span>
      </div>`).join('')}</div>`}
    ${unengaged.length?`<p class="report-review">${names(unengaged)} 本场没有受击，也没有造成伤害。${score.breaches?'下次可检查地面敌人能否绕过它。':'可留在火种附近防漏，或移到敌人汇合处。'}</p>`:''}
    ${silent.length?`<p class="report-review">${names(silent)} 本场没有打掉生命或护盾。对照敌人路线检查射程${silent.some(u=>towers[u.type].attack_kind==='direct')?'，直射构造还要检查视线':''}。</p>`:''}
    <small>承伤只计攻击实际扣除的耐久。维修量只计修复友军的耐久，光环和全场增益不计入伤害。</small>
  </section>`;
}
