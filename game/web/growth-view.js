import {towers} from './core/content.js';
import {unitStats, growthPreview, fusionCandidates, onField, upgradeCost} from './core/rules.js';
import {unitEffectLines,unitEffectText} from './core/unit-details.js';
import {upgradeRequirement} from './core/difficulty.js';
import {escapeHTML as e,n,sprite} from './ui.js';

export function positionLabel(u){
  return onField(u)?`${u.hp>0?'已部署':'损毁'} · (${u.x}, ${u.z})`:u.hp>0?'仓库':'仓库 · 损毁';
}

// A prospective reward has no UID. Only copies that could actually
// participate in the same fusion are counted, including the T2 branch.
export function copyHint(state,offer){
  if(offer.tier>=3)return '';
  const owned=fusionCandidates(state,offer).length;
  if(!owned)return '';
  const req=upgradeRequirement(state,offer),condition=req.ok?'凑齐三件':`深度 ${req.depth} 开放融合`;
  const detail=owned>=2?` · ${condition}`:'';
  return `<span class="copy-hint${owned>=2?' complete':''}">同阶已有 ${owned}${detail}</span>`;
}

export function upgradeComparison(state,u,branch,options={}){
  const plan=options.plan||growthPreview(state,u,branch,options);
  const next=plan.next||{...u,tier:u.tier+1,branch};
  const a=unitStats(state,u),b=unitStats(state,next);
  const rows=[['耐久上限',a.maxHp,b.maxHp],['攻击 / 维修',a.attack,b.attack],['间隔（秒）',a.rate,b.rate],['基础范围',a.range,b.range],['护甲',a.armor,b.armor],['带宽占用',a.bandwidth,b.bandwidth]];
  const previous=unitEffectLines(state,u),future=unitEffectLines(state,next);
  const changed=p=>!previous.some(old=>old.id===p.id&&old.text===p.text);
  const list=(parts,compare=false)=>`<ul class="unit-effect-list">${parts.map(p=>`<li class="${compare&&changed(p)?'effect-changed':''}" data-effect="${p.id}">${e(p.text)}</li>`).join('')}</ul>`;
  const effects=options.compact?list(future.filter(changed),true):
    `<div class="upgrade-effects"><section><span class="eyebrow">当前 · T${u.tier}</span>${list(previous)}</section><section><span class="eyebrow mint">下一级 · T${next.tier}${branch}</span>${list(future,true)}</section></div>`;
  const table=rows.filter(([,x,y])=>!options.compact||x!==y).map(([label,x,y])=>
    `<tr><th>${label}</th><td>${n(x)}</td><td class="${x!==y?'changed':''}">${n(y)}${x!==y?` <small>(${y>x?'+':''}${n(y-x)})</small>`:''}</td></tr>`).join('');
  return `<div class="upgrade-comparison">${effects}<table><thead><tr><th>属性</th><th>当前</th><th>下一级</th></tr></thead><tbody>${table}</tbody></table>
    ${options.compact?'':`<p class="${plan.ok?'cost-line':'danger-line'}">${e(plan.reason)}</p>`}</div>`;
}

function materialsPicker(state,unit,ids){
  const candidates=fusionCandidates(state,unit);
  const parts=candidates.map(u=>{
    const checked=ids.includes(u.uid);
    return `<label class="material-choice">
      <input type="checkbox" name="material" value="${e(u.uid)}" ${checked?'checked':ids.length===2?'disabled':''}>
      <span><strong>${positionLabel(u)}</strong><small>#${e(u.uid.slice(1))} · 耐久 ${n(u.hp)} / ${n(unitStats(state,u).maxHp)}</small></span>
    </label>`;
  }).join('');
  return `<fieldset class="material-picker"><legend>选择两座作为材料</legend>
    <div class="material-list">${parts}</div><div class="material-warning" role="status">${materialWarning(state,ids,candidates.length)}</div></fieldset>`;
}

export function materialWarning(state,ids,available){
  if(ids.length<2)return `已选 ${ids.length} / 2 · 还需选择 ${2-ids.length} 座材料`;
  const taken=state.units.filter(u=>ids.includes(u.uid)&&onField(u));
  const loss=taken.length?`<strong>将从战场移除 ${taken.map(u=>`(${u.x}, ${u.z})`).join('、')}</strong>`:'只消耗仓库构造';
  return available>2?`${loss} · 取消勾选可更换材料`:loss;
}

export function growthBranches(state,u,options){
  const branches=u.tier===1?['A','B']:[u.branch];
  return branches.map(branch=>{
    const plan=growthPreview(state,u,branch,options);
    const next=plan.next||{...u,tier:u.tier+1,branch};
    const prediction=plan.ok?`耐久 ${n(next.hp)} / ${n(unitStats(state,next).maxHp)} · ${plan.returnToStorage?'回到仓库':onField(next)?'保留原位':'留在仓库'} · 带宽 ${plan.bandwidth.used}/${plan.bandwidth.cap}`:plan.reason;
    const label=options.fusion?'融合':u.tier===2?'升至 T3':'确认';
    return `<article class="choice-card growth-branch">
      <header>${sprite(u.type,'towers','big',next)}<div><small>T${next.tier} · ${branch}</small><h3>${e(towers[u.type].branches[branch].name)}</h3></div></header>
      ${upgradeComparison(state,u,branch,{plan,compact:true})}
      <div class="growth-prediction${plan.ok?'':' blocked'}">${e(prediction)}</div>
      <button class="btn primary wide" type="button" data-dialog-upgrade="${branch}" ${plan.ok?'':'disabled'}>${label} · ${e(towers[u.type].branches[branch].name)}</button>
    </article>`;
  }).join('');
}

export function growthDialog(state,u,options){
  const {fusion,free,materialIds}=options,cost=upgradeCost(state,u);
  const price=fusion?'继承三座的总耐久比例':free?'本次免费':`消耗 ${cost} 专注 · ${state.focus>=cost?'剩余 '+n(state.focus-cost):'还差 '+n(cost-state.focus)}`;
  return `<div class="growth-panel">
    <header class="growth-origin">
      ${sprite(u.type,'towers','small',u)}
      <div><h3>${fusion?'核心 · ':''}${e(towers[u.type].name)} T${u.tier}${u.branch||''} <small>#${e(u.uid.slice(1))} · ${positionLabel(u)} · 耐久 ${n(u.hp)} / ${n(unitStats(state,u).maxHp)}</small></h3>
        <p>当前效果　${e(unitEffectText(state,u))}</p></div>
      <strong>${price}</strong>
    </header>
    ${fusion?materialsPicker(state,u,materialIds):''}
    <div class="growth-branches">${growthBranches(state,u,options)}</div>
  </div>`;
}
