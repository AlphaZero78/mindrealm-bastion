import {routeBody} from './route-view.js';
import {battleOrder,reportLink} from './field-report.js';
import {heightInks,compassNames} from './view/terrain-survey.js';
export {mapDetail} from './route-view.js';
import {controlIcon as mark} from './view/control-icons.js';
import {encounterProgress,entranceMarkers,enemyBrief} from './encounter-view.js';
import {nexusBody} from './nexus-view.js';
import {enemyTactics,tacticDescription} from './core/enemy-expansion.js';
import {eventScene,displayedEventDetail} from './event-view.js';
import {actTransitionScene} from './act-transition-view.js';
import {PV_ASSETS} from './pv-player.js';
import {eventStory} from './core/event-stories.js';
import {unitEffectText} from './core/unit-details.js';
import {upgradeComparison,positionLabel,copyHint} from './growth-view.js';
import {towers,enemies,relics,talents,events,acts,effects,contentUnlocks,messengers} from './core/content.js';
import {normalizeDifficulty,difficultyProfile,difficultySummary,pressureTiers,MAX_PRESSURE,MAX_ECHO,enemyStats,enemyAbilityProfile,bossAdvanceProfile,xpRequirement,upgradeRequirement,CURRENT_DIFFICULTY_REVISION} from './core/difficulty.js';
import {getSummary,eventPreview,servicePrice,availableNodes,canPassUnit} from './core/state.js';
import * as Rules from './core/rules.js';
import {makeEncounter} from './core/battle.js';
import {inventoryStatus} from './core/inventory.js';
import {itemBelt,itemRewardBody,shopBody} from './inventory-view.js';
import {RESOLUTION_PRESETS} from './view/display-settings.js';
import {icon,contentIcon,escapeHTML as e,labels,n,sprite,historyLabel} from './ui.js';
import {readout} from './view/readouts.js';

export const button=(action,text,cls='',extra='')=>`<button class="btn ${cls}" data-action="${action}" ${extra}>${text}</button>`;
const ib=(action,symbol,title,cls='')=>`<button class="icon-btn ${cls}" data-action="${action}" title="${title}" aria-label="${title}">${mark(symbol)}</button>`;
export function pressureOptions(unlocked=0,selected=0){const highest=normalizeDifficulty(unlocked);return pressureTiers.map((tier,level)=>`<option value="${level}" ${level===selected?'selected':''} ${level>highest?'disabled':''}>${level} · ${level?tier.name:'标准难度'} · ${level>highest?`未解锁（通关压力 ${level-1}）`:'已解锁'}</option>`).join('');}
export function pressurePreviewLevels(unlocked=0){
 const ceiling=normalizeDifficulty(unlocked);
 const rows=pressureTiers.map((tier,level)=>`<button type="button" data-pressure-preview="${level}" data-locked="${level>ceiling}" aria-label="压力 ${level}，${level>ceiling?'未解锁':'已解锁'}">
   <b>${String(level).padStart(2,'0')}</b>${mark(level>ceiling?'lock':'check','pressure-state-icon')}<span class="pressure-row-name">${tier.name}</span><small class="pressure-row-state">${level>ceiling?'未解锁':'选择'}</small></button>`).join('');
 return `<div class="setup-preview-area"><div class="pressure-steps" data-switch-rail="pressure" role="group" aria-label="控制压力档位">${rows}</div><div class="difficulty-preview-info" tabindex="0" aria-live="polite" aria-label="档位效果"></div></div>`;
}
export function pressurePreview(level,ceiling,selected){
 const tier=pressureTiers[level],p=difficultyProfile(level),previous=difficultySummary(level-1);
 const status=level>ceiling?`通关压力 ${level-1} 后开放`:level===selected?'本次已选':'点击此档即可选择';
 return `<div data-difficulty-summary><small>控制压力 ${level} · ${level===selected?'当前档位':'效果预览'}</small>
 <h3>${tier.name}</h3><p>${tier.text}</p><dl class="pressure-metrics"><div><dt>结算碎片</dt><dd>+${p.fragmentBonus}%</dd></div><div><dt>每幕敌人生命 / 攻击</dt><dd>+${p.growth}%</dd></div></dl>
 <small class="pressure-unlock">${status}</small>${previous.length?`<details class="pressure-previous"><summary>已叠加的 ${previous.length} 项条件</summary><ol>${previous.map(line=>`<li>${e(line)}</li>`).join('')}</ol></details>`:''}</div>`;
}
export function difficultyLabel(state){const p=difficultyProfile(state);return `控制压力 ${p.level}${p.revision<CURRENT_DIFFICULTY_REVISION?' · 沿用旧规则':''}`;}
export function difficultyDetails(state,preview=false){
 const p=difficultyProfile(state),lines=difficultySummary(state);
 if(!lines.length)return '';
 const values=p.revision>=7?`<p>每幕敌人生命与攻击 +${p.growth}% · 结算碎片 +${p.fragmentBonus}%${typeof state==='object'&&p.breachEcho?` · 当前余震 ${state.echo||0}/${MAX_ECHO} 层`:''}</p>`:'';
 const list=p.revision>=7?`<details><summary>查看 ${p.level} 项累计条件</summary><ol>${lines.map(line=>`<li>${e(line)}</li>`).join('')}</ol></details>`:lines.map(e).join('<br>');
 return `<div class="cost-line" data-difficulty-summary><strong>${difficultyLabel(state)} · ${preview?'进阶效果预览':'进阶效果'}</strong>${values}${list}</div>`;
}
function bossAdvanceDescription(state,spec){const p=bossAdvanceProfile(state??0);return p.enabled&&spec.kind==='boss'&&!spec.air?`破阵：攻击构造 ${p.attacks} 次后，预警 ${n(p.warning)} 秒，再推进 ${n(p.duration)} 秒；期间越过构造阻挡、抵抗定身，移速 +${n((p.speedMultiplier-1)*100)}%。`:'';}
function enemyAbilityDetails(state,spec){
 const current=enemyStats(state,spec),boss=spec.kind==='boss',phases=(boss?[0,1,2]:[0]).map(phase=>enemyAbilityProfile(state,current,phase));
 const stages=boss?'第一 / 二 / 三阶段':'每次能力',parts=[];
 if(spec.ability!=='none')parts.push(`${stages}间隔 ${phases.map(p=>n(p.cycle)).join(' / ')} 秒`);
 if(phases.some(p=>p.healAmount))parts.push(`${stages}自身恢复 ${phases.map(p=>n(p.healAmount)).join(' / ')} 生命；范围内其他敌人按各自恢复基数计算`);
 if(phases.some(p=>p.shieldAmount))parts.push(`${stages}自身护盾补充至 ${phases.map(p=>n(p.shieldAmount)).join(' / ')}；群体护盾对其他敌人按各自恢复基数计算`);
 if(phases.some(p=>p.jamDuration))parts.push(`${stages}征用 ${phases.map(p=>n(p.jamStrength)).join(' / ')} 带宽，持续 ${phases.map(p=>n(p.jamDuration)).join(' / ')} 秒${difficultyProfile(state).jamBonus?`；本局另有 ${difficultyProfile(state).jamBonus} 全局干扰`:''}`);
 if(boss)parts.push(`生命低于 70% / 35% 时转入第二 / 三阶段；主要能力预警 ${n(phases[0].warning)} 秒`);
 const advance=bossAdvanceDescription(state,spec);if(advance)parts.push(advance);
 const surge=phases[0].surge;if(surge.enabled)parts.push(`额外频震：每 ${n(surge.interval)} 秒准备，预警 ${n(surge.warning)} 秒后打击 ${n(surge.range)} 格内最多 ${surge.maxTargets} 座构造，造成 ${n(current.attack*surge.attackFraction)} 伤害（结算护甲与高地保护前）；嘲讽优先`);
 return parts.map(e).join('<br>');
}
export function enemyDetails(state,spec){
 const current=state?enemyStats(state,spec):spec,base=!state,tactics=tacticDescription(enemyTactics(state,spec.id));
 return `<div class="enemy-profile-intro">${sprite(spec.id,'enemies','big')}<div><strong>${e(enemyBrief(spec,state).feature)}</strong><div class="eyebrow">第 ${spec.act} 幕 · ${base?'图鉴基础数值':`${difficultyLabel(state)} · 本场实际数值`}</div></div></div><div class="stats-grid"><div>${base?'基础生命':'生命上限'} ${n(current.hp)}</div><div>${base?'基础攻击':'攻击'} ${n(current.attack)}</div><div>${base?'基础护甲':'护甲'} ${n(current.armor)}</div><div>${base?'基础死亡压力':'死亡原始压力'} ${n(current.pressure)}</div><div>突破伤害 ${n(current.core_damage)}</div>${!base&&current.damageTaken<1?`<div>伤害减免 ${n((1-current.damageTaken)*100)}%</div>`:''}${base?'':`<div>移动速度 ${n(current.speed)} 格 / 秒</div>`}</div><p>${spec.air?'飞行 · 越过地形':'地面 · 寻路与破障'} · ${spec.kind==='boss'||spec.kind==='elite'?'到达火种后持续攻击':'突破后离场'}</p><section class="enemy-behavior"><h4>行为说明</h4><p>${e(spec.description)}</p>${tactics?`<p>${e(tactics)}</p>`: ''}${spec.mechanics?`<p>${e(spec.mechanics)}</p>`:''}${base&&bossAdvanceDescription(null,spec)?`<p>${e(bossAdvanceDescription(null,spec))}</p>`:''}</section>${base?'':`<p>${enemyAbilityDetails(state,spec)}</p>${difficultyDetails(state)}`}`;
}
// The sweep leaves a gap below the face for the label. Both render paths use the same scale.
export function spiritDialReading(spirit, maximum) {
 const fraction = Math.min(1, Math.max(0, spirit / Math.max(1, maximum)));
 return {sweep: `${(fraction * 256).toFixed(1)}deg`, low: fraction < .35, wide: n(spirit).length > 3};
}

function spiritDial(state) {
 const {sweep, low, wide} = spiritDialReading(state.spirit, state.maxSpirit);
 return `<div class="spirit-dial" id="hud-spirit" role="meter" aria-label="精神稳定" aria-valuemin="0"
   aria-valuemax="${state.maxSpirit}" aria-valuenow="${state.spirit}" style="--hud-sweep:${sweep}" data-low="${low}" data-wide="${wide}" title="精神稳定耗尽即失败">
   <span class="dial-glass" aria-hidden="true"></span><span class="dial-ruler" aria-hidden="true"></span>
   <span class="dial-pointer" aria-hidden="true"></span>
   <div class="dial-readout"><div class="dial-window"><strong id="spirit-current">${readout('spirit',state.spirit,'decimal')}</strong><span class="dial-echo" aria-hidden="true"></span></div><small>/ <span id="spirit-max">${readout('spirit-max',state.maxSpirit,'decimal')}</span></small></div>
   <i class="dial-rim" aria-hidden="true"></i>
   <span class="dial-name">精神稳定</span>
 </div>`;
}

const spiritNotice='<div class="spirit-notice" role="status" aria-live="polite" aria-atomic="true"></div>';
export function header(state, actions='') {
 const utilities=`<nav class="hud-nav" aria-label="游戏操作">${actions}${state?ib('build','depth','当前构筑与收藏品'):''}${ib('help','book','操作与规则')}${ib('settings','settings','设置')}${ib('menu','close','返回主菜单')}</nav>`;
 const seal='<img class="hud-seal" src="/assets/game/icons/seal--brand.webp" alt="">';
 if(!state)return `<div class="run-hud"><header class="command-rail desk-rail" aria-label="导航">
   <div class="hud-wing hud-port"><div class="hud-identity"><h1>心域防线</h1></div></div>
   <div class="desk-medallion" aria-hidden="true">${seal}</div><div class="hud-wing hud-starboard">${utilities}</div></header></div>`;
 const bw=Rules.bandwidthState(state), bag=inventoryStatus(state), capped=state.depth>=12;
 const required=capped?1:xpRequirement(state), xp=capped?1:Math.min(state.xp,required);
 const xpText=capped?'已满级':`${n(state.xp)} / ${required}`;
 const xpReading=capped?'已满级':`${readout('xp',state.xp)} / ${readout('xp-needed',required)}`;
 const echo=difficultyProfile(state).breachEcho?`<small class="hud-echo" title="防线突破或入幕干扰留下的余震">余震 <span id="hud-echo">${readout('echo',state.echo||0)}</span>/${MAX_ECHO}</small>`:'';
 const bandLabel=bw.disabled.length?'带宽过载':'已用 / 有效带宽';
 const next=nextRouteFloor(state);
 return `<div class="run-hud"><header class="command-rail expedition-rail" aria-label="远征状态与操作">
   <div class="hud-wing hud-port">
     <div class="hud-identity">${seal}<div><h1>${state.phase==='map'?'远征路线':e(acts[state.act]?.name||'心域防线')}</h1>
        <span class="hud-position">第 ${readout('act',state.act+1)} 幕 · ${next==null?'':'下一站'}第 ${readout('floor',next??Math.max(1,state.floor+1))} 层</span></div>${echo}</div>
     <div class="hud-supplies">
        <div class="resource focus hud-resource" title="用于改造、维护与节点服务">${mark('focus')}<div><strong id="hud-focus">${readout('focus',state.focus,'decimal')}</strong><span class="hud-caption">专注</span></div></div>
       <div class="resource band hud-resource" id="hud-bandwidth" data-overloaded="${!!bw.disabled.length}" title="已用带宽 / 当前有效带宽">${mark('bandwidth')}<div>
          <strong><span id="bandwidth-used">${readout('band-used',bw.used)}</span> <small>/ <span id="bandwidth-cap">${readout('band-cap',bw.cap)}</span></small></strong><span class="hud-caption" id="hud-band-label">${bandLabel}</span></div></div>
     </div>
   </div>
   ${spiritDial(state)}
   ${state.phase==='battle'?'':spiritNotice}
   <div class="hud-wing hud-starboard">
     <div class="resource depth hud-resource" title="基础抗性 ${n(state.resistance+effects(state).resistance)}">${mark('depth')}
        <div><strong id="hud-depth"><span id="depth-current">${readout('depth',state.depth)}</span> <small>/ 12</small></strong><span class="hud-caption">精神深度</span></div>
        <div class="hud-experience"><small id="hud-xp-value">${xpReading}</small><span class="hud-caption">经验</span>
         <progress class="xp-meter" id="hud-xp-bar" value="${xp}" max="${required}" aria-label="当前升级经验" aria-valuetext="${capped?'已达到最大精神深度':xpText+' 经验'}"></progress></div></div>
      <div class="hud-tools"><div class="hud-equipment">${itemBelt(state)}${button('inventory',mark('bag')+`<span class="bag-name">背包</span> <span>${readout('bag-used',bag.used)}/${readout('bag-cap',bag.capacity)}</span>`,`bag-trigger ${bag.overflow?'danger':'ghost'}`,`aria-label="背包 ${bag.used}/${bag.capacity}"`)}</div>${utilities}</div>
    </div></header><div class="spirit-edge" aria-hidden="true"></div></div>`;
}
export const actTransitionScreen=(state,reducedMotion=false)=>actTransitionScene(state,header(state),{reducedMotion});
function nextRouteFloor(state) {
 const frontier=availableNodes(state);
 return frontier.length?Math.min(...frontier.map(n=>n.floor))+1:null;
}
export function resumePosition(saved) {
 if(!saved||!acts[saved.act])return '';
 const where=acts[saved.act].name, node=saved.currentNode;
 const floor=Number.isInteger(node?.floor)?node.floor:saved.floor;
 const here=floor>=0?`第 ${floor+1} 层`:'';
 let progress;
 switch(saved.phase){
  case 'map': {
   const next=nextRouteFloor(saved);
   const completed=node?.completed||saved.maps[saved.act].nodes.some(n=>n.floor===floor&&(n.completed||saved.visited?.includes(n.id)));
   const onward=next!=null?`下一站第 ${next} 层`:'';
   progress=[completed&&here?`已完成${here}`:'',onward].filter(Boolean).join(' · ');
   break;
  }
  case 'nexus': progress='心神枢纽 · 待选择赠礼'; break;
  case 'reward': progress=`${here} · 待领取奖励`; break;
  case 'interlude': progress=`本幕已完成 · 下一站${acts[saved.nextAct]?.name||'下一幕'}`; break;
  case 'prep': case 'battle': progress=`${here} · 战前部署`; break;
  case 'node': progress=`${here} · ${node?.eventData?.outcome?'待查看事件结果':node?.eventData?'事件待选择':labels[node?.type]||'节点进行中'}`; break;
  case 'won': progress='远征胜利'; break;
  case 'lost': progress='远征结束'; break;
 }
 return [where,progress||here].filter(Boolean).join(' · ');
}
export function menu(hasSave,profile,saved=null){
 const pressure=normalizeDifficulty(profile?.unlockedPressure??profile?.maxPressure);
 const position=resumePosition(saved);
 return `<main class="expedition-home" aria-labelledby="home-title">
  <div class="home-scene" aria-hidden="true"><img src="${PV_ASSETS.menuPoster}" alt="" fetchpriority="high"><video muted playsinline loop preload="none" disablepictureinpicture tabindex="-1" data-menu-film></video></div>
  <section class="home-rail">
    <header class="home-title">
      <div class="home-sigil"><img src="/assets/game/icons/seal--brand.webp" alt=""></div>
      <h1 id="home-title">心域防线</h1><span lang="en">MINDREALM BASTION</span>
    </header>
    <nav class="home-dock" aria-label="主菜单"><div class="home-launch">
      <button type="button" class="btn home-primary" data-action="${hasSave?'continue':'new'}"><span><strong>${hasSave?'继续远征':'开始远征'}</strong>${position?`<small>${e(position)}</small>`:''}</span><i class="home-forward" aria-hidden="true"></i></button>
      ${hasSave?button('new','另开新远征','home-new'):''}</div>
      <div class="home-links">
        ${button('tutorial',mark('tutorial')+'作战教程','home-link tutorial-entry')}
        ${button('codex',mark('book')+'心智图鉴','home-link')}
        ${button('pv',mark('play')+'游戏 PV','home-link pv-entry')}
      </div>
    </nav>
    <footer class="home-profile"><span>记忆碎片 <b>${readout('fragments',profile?.fragments||0)}</b></span><span>已解锁最高压力 ${pressure}/${MAX_PRESSURE}</span></footer>
  </section>
  <nav class="home-tools" aria-label="设置与帮助">${button('help',mark('book')+' 操作指南')}${button('settings',mark('settings')+' 设置')}</nav>
  <div class="home-caption"><p>守住最后一簇醒觉火种。</p>${button('credits','制作与致谢','home-credits')}</div>
 </main>`;
}
export function mapScreen(state,hoverId,practice=false){
 const overflow=inventoryStatus(state).overflow;
 return `<main class="app-shell map-screen" data-region="${state.act}">${header(state)}${overflow?`<div class="bag-map-alert" role="status">背包超出 ${overflow} 格 ${button('inventory','整理背包','danger')}</div>`:''}${routeBody(state,practice)}</main>`;
}
export function bossIntel(state){const boss=enemies[state.maps[state.act].boss];if(!boss)return '信号尚未解码';const stage=state.bossReveal||1;if(stage<2)return `${acts[state.act].name}存在两种控制源。抵达中段后将揭示其身份与主要能力。`;if(stage<3)return `${e(boss.name)}<br>${e(boss.hint)}<br>首领前营地将提供完整战斗情报。`;const context={...state,floor:acts[state.act].floors-1},actual=enemyStats(context,boss);return `${e(boss.name)}<br>${e(boss.hint)}<br>首领战预计：生命 ${n(actual.hp)} · 攻击 ${n(actual.attack)} · 护甲 ${n(actual.armor)} · 死亡原始压力 ${n(actual.pressure)} · 突破 ${n(actual.core_damage)}<br>${enemyAbilityDetails(context,boss)}<br>到达火种后持续攻击${button('enemy-info','查看完整首领情报','ghost wide',`data-id="${boss.id}" data-boss-preview="true"`)}`;}
export function battleScreen(state,ctx){
 const plan=ctx.encounter||state.battle?.encounter||makeEncounter(state,state.currentNode),combat=state.phase==='battle';
 const warehouse=state.units.filter(u=>ctx.warehouseTab==='all'||(ctx.warehouseTab==='stored'?u.x===null:u.x!==null));

 return `<main class="battle-screen" data-phase="${state.phase}" data-footer-collapsed="${!!ctx.footerCollapsed}">${header(state)}
 <div class="battle-commandbar"><div class="battle-caption"><h2>${labels[state.currentNode.type]}</h2><span>${combat?'作战中':'战前整备'}</span></div>${encounterProgress(state,plan)}${battleOrder(state)}${combat?spiritNotice:''}
 <div class="camera-controls" aria-label="战场镜头"><span class="hint">WASD 平移 · 滚轮缩放</span><button data-action="camera" data-dir="left" aria-label="向左旋转镜头" title="左转 Q">↶</button><button data-action="camera" data-dir="right" aria-label="向右旋转镜头" title="右转 E">↷</button><button data-action="camera" data-dir="in" aria-label="放大镜头">＋</button><button data-action="camera" data-dir="out" aria-label="缩小镜头">−</button><button data-action="camera" data-dir="focus" aria-label="聚焦火种" title="聚焦火种 F">${mark('locate')}</button></div></div>
 <div id="overload"><div class="overload-banner" role="status" hidden></div></div><div id="item-status" class="active-item-status" role="status"></div>
  <div class="battle-middle"><aside class="battle-sidebar"><div id="inspector">${inspector(state,ctx)}</div></aside><div class="battle-stage"><div id="battle-viewport">${entranceMarkers(state,plan)}</div></div></div>${battleFooter(state,ctx,warehouse,combat)}</main>`;
}
function battleFooter(state,ctx,warehouse,combat){
 const status=`<div id="placement-status" role="status" aria-live="polite"></div>`;
 const counts={stored:state.units.filter(u=>u.x===null).length,deployed:state.units.filter(u=>u.x!==null).length,all:state.units.length};
 return `<footer class="battle-footer battle-dock">
 <div class="dock-toolbar"><div class="dock-navigation">
 ${button('toggle-footer',icon('arrow'),'dock-toggle ghost',`aria-expanded="${!ctx.footerCollapsed}" aria-controls="footer-drawer" aria-label="${ctx.footerCollapsed?'展开操作栏':'收起操作栏'}" title="${ctx.footerCollapsed?'展开操作栏':'收起操作栏'}"`)}
 <div class="dock-tabs" data-switch-rail="battle-tools" role="group" aria-label="战场工具">${button('tab-units',`${icon('bandwidth')} 构造仓库`,ctx.toolTab==='units'?'active':'ghost',`aria-pressed="${ctx.toolTab==='units'}"`)}${button('tab-terrain',`${icon('raise')} 地形改造`,ctx.toolTab==='terrain'?'active':'ghost',`aria-pressed="${ctx.toolTab==='terrain'}" ${combat?'disabled':''}`)}</div>
 ${ctx.toolTab==='units'&&!ctx.footerCollapsed?`<div class="warehouse-filters" data-switch-rail="warehouse" role="group" aria-label="构造筛选">${['stored','deployed','all'].map(tab=>button('warehouse-tab',`${{stored:'仓库',deployed:'已部署',all:'全部'}[tab]} ${readout('units-'+tab,counts[tab])}`,ctx.warehouseTab===tab?'active':'ghost',`data-tab="${tab}" aria-pressed="${ctx.warehouseTab===tab}"`)).join('')}</div>`:''}
 <div class="dock-insights">${ib('log','book','战斗日志')}${ib('build','depth','本局构筑')}</div>
 </div>${ctx.footerCollapsed?status:''}<div class="battle-controls">${combat?`<span class="battle-clock" id="hud-time">${readout('battle-time',state.battle.time,'clock')} 秒</span><div class="speed-controls" data-switch-rail="speed" role="group" aria-label="战斗速度">${[1,2,3].map(v=>`<button data-action="speed" data-speed="${v}" aria-pressed="${ctx.speed===v}" class="${ctx.speed===v?'active':''}" title="按 ${v} 切换倍速">${v}×</button>`).join('')}</div>${button('pause',`${icon(ctx.paused?'play':'pause')} ${ctx.paused?'继续战斗':'暂停战斗'}`,'primary',`aria-pressed="${ctx.paused}" title="空格：暂停或继续战斗"`)}`:button('start',`${icon('play')} 确认并开始战斗`,'primary')}</div></div>
 ${ctx.footerCollapsed?'':status}
 <div id="footer-drawer" class="footer-drawer" data-contents="${ctx.toolTab==='terrain'?ctx.terrainTool+'-'+ctx.brush:ctx.warehouseTab}" ${ctx.footerCollapsed?'hidden':''}>${ctx.toolTab==='terrain'?terrainTools(state,ctx,combat):`<div class="warehouse-row" aria-label="构造仓库，可用滚轮横向滚动，也可用左右方向键切换焦点">${warehouse.map(u=>unitCard(state,u,ctx.selectedUid)).join('')||'<div class="empty">此筛选下暂无构造，可切换“全部”查看防线。</div>'}</div>`}</div>
 </footer>`;
}

export function unitCard(state,u,selected){
 const tower=towers[u.type],stats=Rules.unitStats(state,u),deployed=u.x!==null;
 const status=u.hp<=0?'损毁':deployed?'已部署':'仓库';
 const label=`${tower.name} · ${labels[tower.role]} · 耐久 ${n(u.hp)}/${n(stats.maxHp)} · 带宽 ${stats.bandwidth}`;
 return `<button class="unit-card ${selected===u.uid?'selected':''} ${deployed?'deployed':''} ${u.hp<=0?'broken':''}"
   data-action="select-unit" data-uid="${u.uid}" data-hp="${u.hp}" aria-pressed="${selected===u.uid}"
   draggable="${state.phase==='prep'&&u.hp>0}" aria-label="${e(label)}">
   ${sprite(u.type,'towers','',u)}
   <div class="unit-card-info">
     <div class="card-name">${e(tower.name)}<span class="tier">T${readout(u.uid+'-tier',u.tier)}${u.branch||''}</span></div>
     <small>${labels[tower.role]} · 带宽 ${readout(u.uid+'-band',stats.bandwidth)}<span class="deployed-mark">${status}</span></small>
     <div class="hpbar"><i style="width:${Math.max(0,100*u.hp/stats.maxHp)}%"></i></div>
   </div></button>`;
}

function inspectorActions(state,u,stats){
 const uid=`data-uid="${e(u.uid)}"`,field=Rules.onField(u),depth=upgradeRequirement(state,u);
 const count=Rules.fusionCandidates(state,u).length+1,ready=depth.ok&&count>=3;
 const canUpgrade=u.tier<3,lock=`深度 ${depth.depth} 开放`;
 const fuseText=!canUpgrade?'已达到 T3':count<3?`三件融合 · ${count}/3`:depth.ok?'三件融合 · 材料已齐':`材料已齐 · ${lock}`;
 const branch=canUpgrade?(depth.ok?'升阶 '+Rules.upgradeCost(state,u):lock):'已达 T3';
 const control=(action,text,enabled,style='')=>button(action,text,style,`${uid} ${enabled?'':'disabled'}`);
 return `<div class="actions-grid">
  ${control('move','搬迁',field&&u.hp>0)}
  ${control('withdraw','撤回 · '+n(Rules.moveCost(state,u)),field)}
  ${control('repair','维修 · '+n(Rules.repairCost(state,u)),u.hp<stats.maxHp)}
  ${control('upgrade',branch,depth.ok)}
  ${canUpgrade?control('fuse',fuseText,ready,ready?'wide fusion-ready':'wide'):''}
 </div>`;
}
export function inspector(state,ctx){
 if(ctx.inspectUnit===false)return '';
 const u=state.units.find(x=>x.uid===ctx.selectedUid);if(!u)return '';
 const t=towers[u.type],s=Rules.unitStats(state,u),can=state.phase==='prep',bw=Rules.bandwidthState(state);
 const support=s.attack_kind==='support',auras=Rules.unitAuras(state,u);
 const global=auras.find(a=>a.radius==null),repair=auras.find(a=>a.id==='repair');
 const field=Rules.onField(u),broken=u.hp<=0,disabled=bw.disabled.includes(u.uid);
 const stat=(name,value)=>`<div class="stat"><small>${name}</small><b>${value}</b></div>`;
 const range=global&&!auras.some(a=>a.radius!=null)?'全场':n(s.range);
 const active=field&&!broken&&!disabled;
 const targets=active&&support?new Set(auras.flatMap(a=>Rules.auraCoverage(state,u,a).affected.map(ally=>ally.uid))).size:0;
 const effect=global?stat(global.label,'+'+n(global.value)):repair?stat('维修 / 间隔',n(repair.amount)+' / '+n(repair.interval)+'s'):
   support?stat('支援对象',field?`${targets} 座`:'范围内友军'):stat('攻击 / 间隔',`${readout(u.uid+'-attack',s.attack,'decimal')} / ${readout(u.uid+'-rate',s.rate,'decimal')}s`);
 const path=s.ability==='drone'?'无人机可越过地形':s.attack_kind==='indirect'?'间接攻击可越过地形':'直击需要清晰视线';
 const role=support?(global?'全场生效，效果不叠加':field?`当前覆盖 ${targets} 座友军`:'虚线显示支援范围'):`${path} · ${s.targets==='all'?'地空兼顾':s.targets==='air'?'只对空':'只对地'}`;
 const priority=support?'':`<label>攻击优先级<select data-action="priority" data-uid="${u.uid}" ${!can?'disabled':''}>${[['near','离火种最近'],['far','离火种最远'],['hp','当前生命最高']].map(([v,text])=>`<option value="${v}" ${u.priority===v?'selected':''}>${text}</option>`).join('')}</select></label>`;
 return `<aside class="inspector panel" data-unit-id="${e(u.uid)}"><div class="panel-head row spread"><span class="eyebrow">构造详情 · T${u.tier}${u.branch||''}</span>${ib('clear-selection','close','关闭单位检查器')}</div>
 <div class="panel-body"><div class="unit-hero">${sprite(u.type,'towers','',u)}<div><h3>${t.name}</h3><small>${labels[t.role]} · ${positionLabel(u)}<br>${u.branch?t.branches[u.branch].name:'基础构造'}</small></div></div>
 <p>${e(unitEffectText(state,u))}</p><div class="stats-grid">
 <div class="stat"><small>耐久</small><b id="selected-hp">${readout(u.uid+'-hp',u.hp,'decimal')} / ${readout(u.uid+'-max-hp',s.maxHp,'decimal')}</b></div>
 ${effect}${stat('基础范围 / 护甲',range+' / '+n(s.armor))}${stat('带宽 / 占地',s.bandwidth+' / '+s.footprint.join('×'))}</div>
 ${broken?'<p class="danger-line">构造损毁，维修前不生效。</p>':disabled?'<p class="danger-line">带宽过载，构造已暂停。</p>':`<p>${role}</p>`}
 ${priority}
 ${can?inspectorActions(state,u,s)+'<small class="maintenance-hint">维修后构造回到仓库。搬迁和撤回按维护费扣除专注。</small>':''}
 </div></aside>`;
}
function terrainTools(state,ctx,combat){
 const batch=ctx.terrainBatch,pricing=Rules.terrainPricing(state),snap=ctx.terrainTool==='ramp'&&ctx.brush==='single';
 return `<div class="terrain-toolbar"><div class="terrain-toolset" data-switch-rail="terrain" role="group" aria-label="地形工具">${['raise','lower','ramp','flatten'].map(tool=>`<button class="terrain-tool ${ctx.terrainTool===tool?'selected':''}" data-action="terrain-tool" data-tool="${tool}" aria-pressed="${ctx.terrainTool===tool}" ${combat?'disabled':''}>${icon(tool)}${{raise:'升高',lower:'降低',ramp:'斜坡',flatten:'铲平'}[tool]}</button>`).join('')}</div>
 <div class="terrain-brush"><label>笔刷<select data-action="brush" ${combat?'disabled':''}>${[['box','拖动框选'],['single','单格'],['square','3×3'],['line','直线 5 格']].map(([v,text])=>`<option value="${v}" ${ctx.brush===v?'selected':''}>${text}</option>`).join('')}</select></label><label ${ctx.terrainTool==='ramp'||ctx.brush==='line'?'':'hidden'}>朝向<select data-action="direction" ${combat?'disabled':''}>${snap?`<option value="auto" ${ctx.rampAuto?'selected':''}>自动贴合高台</option>`:''}${compassNames.map((text,i)=>`<option value="${i}" ${!(snap&&ctx.rampAuto)&&ctx.direction===i?'selected':''}>向${text}</option>`).join('')}</select></label></div>
 <div class="terrain-batch-actions">${button('undo',`${icon('undo')} ${batch?'撤销一笔':'撤销已确认'}`,'ghost',combat?'disabled':'')}${button('terrain-commit',`确认全部 · ${readout('terrain-cost',batch?.cost||0)} 专注`,'primary',batch&&!combat?'':'disabled')}${button('terrain-cancel','取消草稿','ghost',batch&&!combat?'':'disabled')}</div>
 <div class="terrain-keyline"><div class="height-key" aria-label="地形高度图例">${heightInks.map((color,h)=>`<span><i style="background:${color}"></i>${h===0?'0 平地':h+' 级'}</span>`).join('')}</div><small class="terrain-note">${batch?`${readout('terrain-strokes',ctx.terrainCommands.length)} 笔 · ${readout('terrain-cells',batch.count)} 格次待确认 · `:''}本场前 ${pricing.step} 格次 ${pricing.base} 专注/格，此后每 ${pricing.step} 格次 +1 · 累计计价</small></div></div>`;
}


function page(state,title,eyebrow,subtitle,body,actions='',screenClass=''){return `<main class="app-shell overlay-screen ${screenClass}">${header(state)}<div class="content-screen"><div class="content-heading"><div><div class="eyebrow">${eyebrow}</div><h2>${title}</h2><p>${subtitle}</p></div>${actions}</div>${body}</div></main>`;}
function rewardCard(id,kind,state){
 const unit=kind==='unit',c=unit?towers[id]:kind==='relic'?relics[id]:talents[id];
 const template=unit?{type:id,tier:1,branch:null,hp:c.hp,x:null,z:null}:null;
 const stats=unit?Rules.unitStats(state,template):null;
 const detail=unit?`<div class="reward-unit-details"><dl class="reward-stats">
   <div><dt>耐久</dt><dd>${stats.maxHp}</dd></div><div><dt>带宽</dt><dd>${stats.bandwidth}</dd></div><div><dt>占地</dt><dd>${c.footprint.join('×')}</dd></div>
   </dl><small>分支 ${c.branches.A.name} / ${c.branches.B.name}</small></div>`:'';
 return `<article class="choice-card" data-role="${unit?c.role:kind}"><div class="reward-kind"><span class="tag ${unit?'':'gold'}">${unit?labels[c.role]:c.theme}</span>${unit?copyHint(state,template):''}</div>
   <div class="choice-art">${unit?sprite(id,'towers','big'):contentIcon(kind==='relic'?'relics':'talents',id,'sticker-large')}</div>
   <h3>${c.name}</h3><p>${e(unit?unitEffectText(state,template):c.description)}</p>${detail}
   ${button('reward',`领取 ${mark('arrow')}`,'primary',`data-id="${id}" aria-label="领取${e(c.name)}"`)}</article>`;
}
export {upgradeComparison};
export function rewardScreen(state,practice=false){
 const [reward]=state.rewardQueue;
 if(!reward)return page(state,'信号已接收','','',button('refresh','返回路线'));
 const kinds={unit:'构造',relic:'收藏品',talent:'天赋',upgrade:'升阶',item:'道具'};
 const queue=`<div class="reward-queue" aria-label="实际待领取奖励">${state.rewardQueue.map((r,i)=>`<span class="${i?'':'current'}">${i+1} · ${kinds[r.kind]||'奖励'}</span>`).join('')}<small>剩余 ${readout('rewards',state.rewardQueue.length)} 项</small></div>`;
 const report=!practice&&state.lastReport?.nodeId===state.currentNode?.id?state.lastReport:null;
 const extra=reward.recoveryBatch!==undefined;
 const switcher=extra?`<div class="batch-switch" role="group" aria-label="两批构造合计领取一座" data-switch-rail="reward-batch">
   ${['常规','战地回收'].map((label,i)=>button('reward-batch',label,'ghost',`aria-pressed="${i===reward.recoveryBatch}" data-index="${i}"`)).join('')}
 </div>`:'';
 const pass=!practice&&canPassUnit(state)?button('pass-unit','背包已满 · 放弃本次','ghost pass-unit'):'';
 const toolbar=`<div class="reward-toolbar">${queue}${switcher}${pass}</div>`;
 let content;
 if(reward.kind==='item')content=itemRewardBody(state);
 else{
  const cards=reward.kind==='upgrade'?reward.options.map(id=>{
   const [uid,branch]=id.split(':'),u=state.units.find(u=>u.uid===uid),t=towers[u.type],next={...u,tier:u.tier+1,branch};
   return `<article class="choice-card upgrade-offer"><span class="tag">免费升阶 · T${next.tier}${branch}</span><div class="choice-art">${sprite(u.type,'towers','big',next)}</div><h3>${t.branches[branch].name}</h3>${upgradeComparison(state,u,branch,{free:true})}${button('reward','确认这一分支','primary',`data-id="${id}" aria-label="选择${e(t.branches[branch].name)}"`)}</article>`;
  }).join(''):reward.options.map(id=>rewardCard(id,reward.kind,state)).join('');
  content=`<div class="choice-grid">${cards}</div>`;
 }
 const subtitle=practice?'领取后继续引导练习。':extra?'回收成功。可切换两组候选，合计领取一座。':reward.kind==='item'?'可收下、替换或放弃本次道具。':pass?'仍可领取，出发前需整理背包。':'选择一项带入接下来的远征。';
 return page(state,reward.title,'战斗报酬',subtitle,toolbar+content,reportLink(report),'reward-screen');
}
export function nodeScreen(state,shopShelf='units'){const node=state.currentNode,type=node.type;let body='',subtitle=node.risk,title=labels[type];if(type==='camp'){const rate=difficultyProfile(state).campHeal;
 subtitle='在统治信号的盲区，给清醒留一点喘息。<br>这里只够完成一件事。';
 body=`<div class="node-story"><div class="node-choices">${button('camp-heal',`${icon('spirit')}<span><strong>休息 · 恢复精神稳定</strong><small>恢复最大值的 ${n(rate*100)}%（当前可恢复 ${n(Math.min(state.maxSpirit-state.spirit,state.maxSpirit*rate))}）</small></span>`,'option-button')}${button('camp-repair',`${icon('support')}<span><strong>维护 · 免费维修一个构造</strong><small>选择一个受损构造，恢复全部耐久并送回仓库。</small></span>`,'option-button')}${button('camp-upgrade',`${icon('depth')}<span><strong>研习 · 免费提升一个构造</strong><small>T2 在深度 2 开放，T3 在深度 5 开放。旧局沿用原规则。</small></span>`,'option-button')}</div></div>`;
 }else if(type==='workshop'){body=`<div class="workshop-grid">${[...state.units].sort((a,b)=>Number(b.x!==null)-Number(a.x!==null)).map(u=>serviceUnit(state,u)).join('')}</div><div class="row node-footer" style="justify-content:flex-end">${button('node-leave',`离开工坊 ${icon('arrow')}`,'primary')}</div>`;subtitle="可以反复维修与升级，完成后自行离开。";
 }else if(type==='shop'){body=shopBody(state,shopShelf);subtitle='选取货物可核对价格，离开时结束交易。';
 }else if(type==='treasure'){body=`<div class="choice-grid">${node.options.map(id=>`<article class="choice-card"><span class="tag gold">${relics[id].theme}</span><div class="choice-art">${contentIcon('relics',id,'sticker-large')}</div><h3>${relics[id].name}</h3><p>${relics[id].description}</p>${button('treasure','带走这件收藏品','primary',`data-id="${id}"`)}</article>`).join('')}</div>`;subtitle='不需要交易。只需决定，哪一段记忆值得带走。';
 }else if(type==='event'){return eventScene(state,header(state));}
 if(type==='treasure'&&!node.options.length)body=`<div class="panel panel-body"><p>本局内容池的收藏品已经集齐。</p><div class="cost-line">本次宝库兑换为 120 专注。</div>${button('empty-treasure','领取专注并离开','primary')}</div>`;
 return nodePage(state,title,acts[state.act].name,subtitle,body,type);
}
function nodePage(state,title,eyebrow,subtitle,body,type){return `<main class="app-shell overlay-screen node-screen node-${type} ${['shop','workshop','camp','treasure'].includes(type)?'service-screen':''}">${header(state)}<div class="node-fit"><div class="node-sheet"><div class="content-heading"><div><div class="eyebrow">${eyebrow}</div><h2>${title}</h2><p>${subtitle}</p></div></div><div class="node-content">${body}</div></div></div></main>`;}
export function nexusScreen(state){return `<main class="app-shell node-screen node-nexus" aria-label="心神枢纽">${header(state)}${nexusBody(state)}</main>`;}
function serviceUnit(state,u){const t=towers[u.type],s=Rules.unitStats(state,u),cost=Rules.repairCost(state,u);return `<div class="service-unit ${u.x!==null?'is-deployed':''}" data-unit="${u.uid}"><div class="row">${sprite(u.type,'towers','',u)}<div><span class="service-status">${u.hp<=0?'损毁 · 待维修':u.x!==null?'● 已部署':'○ 仓库'}</span><h3>${t.name} · T${readout(u.uid+'-tier',u.tier)}${u.branch||''}</h3><small>耐久 ${readout(u.uid+'-hp',u.hp,'decimal')} / ${readout(u.uid+'-max-hp',s.maxHp,'decimal')}</small></div></div><div class="hpbar"><i style="width:${100*u.hp/s.maxHp}%"></i></div><div class="row">${button('repair',`维修 ${readout(u.uid+'-repair',cost)}`,'',`data-uid="${u.uid}" ${u.hp>=s.maxHp||state.focus<cost?'disabled':''}`)}${button('upgrade',u.tier>=3?'已达 T3':`升阶 ${Rules.upgradeCost(state,u)}`,'',`data-uid="${u.uid}" ${!upgradeRequirement(state,u).ok?'disabled':''} title="${e(upgradeRequirement(state,u).reason||'选择发展分支')}"`)}</div></div>`;}
function summaryBase(state,s,panels){
 const total=s.breachDamage+s.pressure+(s.drainDamage||0)||1;
 const metrics=[[`${s.act} — ${s.floor}`,'到达幕 / 层'],[s.completedNodes,'完成节点'],[s.kills,'击破敌人'],['+'+s.fragments,'记忆碎片']];
 const living=state.units.filter(u=>u.hp>0);
 return `<main class="app-shell field-summary" data-result="${s.won?'won':'lost'}">${header(state)}
 <div class="debrief-scroll"><header class="debrief-title"><span>${s.won?'远征完成':'远征结束'}</span><h2>${s.won?'众声，重新响起。':'火种熄灭，记忆仍在。'}</h2><p>${s.won?'三幕控制信号全部切断。':e(s.reasons.join('；')||'精神稳定已耗尽。')}</p></header>
 <div class="summary-numbers">${metrics.map(([value,label])=>`<div class="summary-number"><small>${label}</small><b>${value}</b></div>`).join('')}</div>
 <div class="debrief-panels"><section class="debrief-loss"><h3>精神损失来源</h3><div class="damage-bar"><i class="breach" style="width:${100*s.breachDamage/total}%"></i><i class="pressure" style="width:${100*s.pressure/total}%"></i>${s.drainDamage?`<i style="width:${100*s.drainDamage/total}%;background:#bf9dcc"></i>`:''}</div>
 <div class="damage-row"><span>突破伤害 · ${s.breaches} 次突破</span><b>${n(s.breachDamage)}</b></div><div class="damage-row"><span>死亡压力</span><b>${n(s.pressure)}</b></div>${s.drainDamage?`<div class="damage-row"><span>精神征收</span><b>${n(s.drainDamage)}</b></div>`:''}
 <small>击败精英 ${s.elites} · 首领 ${s.bosses.length}/3 · 损毁构造 ${state.stats.destroyed}<br>过载 ${n(state.stats.overloadSeconds)} 秒 · 道具消耗 ${state.stats.itemsUsed||0} 瓶<br>护膜吸收 ${n(state.stats.itemAbsorbed||0)} · 枢纽屏障吸收 ${n(state.stats.nexusAbsorbed||0)}</small>${button('log','查看战斗与压力记录','ghost')}</section>
 <section class="debrief-build"><h3>留下的防线</h3><div class="build-list">${living.map(u=>`<button data-action="unit-info" data-uid="${u.uid}" aria-label="${e(towers[u.type].name)} T${u.tier}${u.branch||''}">${sprite(u.type,'towers','small',u)}</button>`).join('')}</div>
 <p>${living.length} 个存活构造 · ${state.relics.length} 件收藏品${s.recovery.total?` · <span class="debrief-goals">战地回收 ${s.recovery.completed} / ${s.recovery.total}</span>`:''}</p>${button('build','查看构筑与成长','ghost')}</section></div>
 <details class="debrief-details"><summary>本局难度、首领与收藏品</summary>${panels}<div class="debrief-relics">${state.relics.map(id=>`<span class="collection-label">${contentIcon('relics',id,'sticker-inline')}${e(relics[id].name)}</span>`).join(' ')||'本局未持有收藏品'}</div></details>
 <details class="debrief-details"><summary>远征足迹</summary><div class="history-list">${s.history.map(h=>`<span>${e(historyLabel(h))}</span>`).join('')}</div></details></div>
 <footer class="debrief-actions">${button('menu','返回主菜单','ghost')}${button('retry-seed','同种子再战')}${button('new','开始新的远征 '+mark('arrow'),'primary')}</footer></main>`;
}
function codexBase(profile,tab='towers'){
 const catalog={towers,enemies,relics,talents}[tab],discovered=new Set(profile.discoveries?.[tab]||[]);
 const tabs=Object.entries({towers:'心智构造',enemies:'异常信号',relics:'收藏品',talents:'天赋',archives:'世界档案',unlocks:'构筑解锁'}).map(([key,text])=>button('codex-tab',text,tab===key?'active':'',`data-tab="${key}" aria-pressed="${tab===key}"`)).join('');
 const toolbar=`<div class="collection-header"><div class="tabs" data-switch-rail="archive">${tabs}</div><span class="tag">记忆碎片 ${readout('fragments',profile.fragments||0)}</span></div>`;
 let contents;
 if(tab==='archives'){
  contents=`<div class="help-grid">${Object.values(enemies).filter(x=>x.boss||x.kind==='boss'||acts.some(a=>a.bosses.includes(x.id))).map(x=>{
   const known=profile.discoveries?.archives?.includes(x.id);
   return `<article class="help-card"><h3>${known?e(x.name):'尚未解锁的控制档案'}</h3><p>${known?e(x.archive||x.description||x.ability):'击败对应首领后揭示档案。'}</p></article>`;
  }).join('')}</div>`;
 }else{
  contents=`<div class="archive-search"><label>查找条目<input type="search" data-codex-search placeholder="名称或能力" autocomplete="off"></label><label><input type="checkbox" data-codex-known> 只看已发现</label><output data-codex-count aria-live="polite">${readout('catalog-count',Object.keys(catalog).length)} 项</output></div>
   <div class="codex-grid">${Object.entries(catalog).map(([id,item])=>{
    const known=discovered.has(id),role=labels[item.role]||'';
    return `<button class="codex-entry" data-action="catalog-info" data-id="${id}" data-kind="${tab}" data-known="${known}" data-keywords="${e([role,item.mechanics,item.brief,item.theme].filter(Boolean).join(' '))}">
     ${tab==='towers'||tab==='enemies'?sprite(id,tab,'small'):contentIcon(tab,id)}<h3>${e(item.name)}</h3><p>${e(item.description||item.theme||'查看属性与能力')}</p><small>${role?role+' · ':''}${known?'已发现':'尚未发现'}</small></button>`;
   }).join('')}</div><p class="archive-empty" hidden>没有符合条件的条目。可以更换关键词或取消筛选。</p>`;
 }
 return page(null,'心智图鉴','远征档案','',toolbar+contents,button('menu','返回主菜单','ghost'),'archive-screen');
}
export function settingsScreen(settings,returnButton){return page(null,'设置','系统偏好',settings.practice?'练习中的设置临时生效，退出教程后恢复原设置。':'设置自动保存，下次启动继续沿用。',`
 <div class="settings-grid"><section class="panel panel-body"><h3>声音</h3>
 ${[['master','主音量'],['music','音乐'],['sfx','战斗音效'],['ui','界面音效']].map(([key,name])=>`<div class="setting-row"><label for="volume-${key}">${name}</label><input id="volume-${key}" data-action="volume" data-key="${key}" type="range" min="0" max="100" value="${Math.round(settings[key]*100)}"><output id="value-${key}" for="volume-${key}">${readout('volume-'+key,Math.round(settings[key]*100),'control')}%</output></div>`).join('')}
 <small class="setting-help">音乐随战况平滑变化，暂停时降噪。第一次操作后启用声音。</small></section>
 <section class="panel panel-body"><h3>画面与引导</h3>
 <div class="setting-row"><label for="resolution-setting">画面渲染分辨率</label><select id="resolution-setting" data-action="resolution-setting" aria-describedby="resolution-help resolution-status">${RESOLUTION_PRESETS.map(p=>`<option value="${p.id}" ${settings.resolution===p.id?'selected':''}>${p.id==='auto'?'自动适配':p.label}</option>`).join('')}</select></div>
 <small id="resolution-help" class="setting-help">调整立即生效。分辨率低更省性能，分辨率高画面更细腻；画面按窗口比例适配，中文界面保持清晰。</small>
 <output id="resolution-status" class="resolution-status" aria-live="polite"></output>
 <div class="setting-row"><label>浏览器全屏</label>${button('fullscreen','切换全屏','ghost')}</div>
 <div class="setting-row"><label for="scale-setting">界面缩放</label><select id="scale-setting" data-action="ui-scale">${[1,1.25,1.5].map(x=>`<option value="${x}" ${settings.scale===x?'selected':''}>${x*100}%</option>`).join('')}</select></div>
 <div class="setting-row"><label for="motion-setting">减少动态效果</label><input id="motion-setting" data-action="motion-setting" type="checkbox" role="switch" ${settings.reducedMotion?'checked':''} aria-describedby="motion-help"></div>
 <small id="motion-help" class="setting-help">关闭界面转场，减少战斗特效。系统开启“减少动态效果”时，界面切换会直接完成。</small>
 <div class="setting-row"><label for="tutorial-setting">渐进教学</label><input id="tutorial-setting" data-action="tutorial-setting" type="checkbox" role="switch" ${settings.tutorial?'checked':''}></div>
 <small class="setting-help">窗口可自由调整大小。建议使用横屏与鼠标键盘；按 F11 也可切换浏览器全屏。</small></section></div>`,button(returnButton||'back','返回','ghost'));}
export function helpScreen(){const pricing=Rules.terrainPricing();const parts=[['背包与道具',"顶部背包显示全部构造与容量，已部署和损毁的构造各占 1 格。初始 12 格，最高 20 格。背包已满时可放弃当次构造奖励，也可以先领取，在下一站前整理背包。道具初始 3 个空槽，最高 4 槽；战斗胜利后可能获得，使用后消耗。战斗中可使用减速、超频、防护等道具，选取时暂停。战斗中退出会回到战前，道具效果与消耗一并还原。"],['一局远征',"在三幕、48 层的分支路线中前进。每幕入口进入心神枢纽，随机遇见四位使者中的一位，从其 6 件收藏品中随机展示 3 件，选择一件。地图从左向右推进。点选可达节点可比较风险、收益和去向，按“进入节点”前进。滚轮或拖动可浏览路线，“当前位置”可回到当前层。普通战、精英、营地、商店、未知信号和宝库提供不同选择；未知信号有 75% 概率尝试事件；只抽取本局未经历、两个选项条件均满足的事件，缺少合适事件时揭示为战斗。每个事件可以选择一项方案，或保留资源离开。各幕首领战均须清理全部敌人；前两幕领完奖励后，点击幕间按钮继续。第三幕清场获胜，精神稳定耗尽则失败。"],['部署与带宽',"选中或拖动仓库里的构造，青绿地格表示从这里放置时整座构造都能放下。指向地格可查看占地、射程和部署后的带宽。近战只放 0 级地面，远程只放 1～4 级高台，支援可放任意等高位置。非正方形构造可按 R 转向。首次部署免费；所有存活部署占用带宽。"],['战地回收',"部分普通战斗附带可选目标。选路时可查看敌人组成和条件，开战后点击回收标记查看进度。达成并获胜可在常规和回收两组中来回比较，合计领取一座构造。回收会优先寻找能凑齐三件融合的构造。目标未达成仍能照常领奖。"],['查看战报',"在领奖页点战报，查看本场突破、精神损失和损毁。战报按位置和编号区分同名构造，分开记录生命伤害、破盾和维修。若有构造没有命中，下一场先看射程能否覆盖来路。通过顶栏的当前构筑也能查看上一战。"],['镜头与取消',"WASD 按屏幕方向平移，Q/E 持续旋转，右键拖动视角，滚轮缩放。地形框选时左键选区，右键移动视角。按 F 聚焦火种。右键单击或 Esc 取消部署和地形模式，取消不扣资源。"],['地形与射界',`战前可框选矩形，或用单格、3×3、直线笔刷调整高度和斜坡。可连续编辑，再统一确认。每修改一个格子计一次，重复修改累计。前 ${pricing.step} 次每次 ${pricing.base} 专注，此后每 ${pricing.step} 次单价加 1；同场累计，撤销按原额退款。等高格可通行；高差 1 级需要正确斜坡，否则敌人会破障。直接攻击受地形视线阻挡。`],['高度、压力与抗性',"远程构造每高于目标 1 级，射程 +8%、伤害 +10%。从低处向高处攻击，每级高差基础减伤 12%。死亡压力先按 原始压力÷(1+(距离/6)²) 衰减，再扣除抗性。尽量在远离火种的位置消灭敌人。"],['成长与维护',"首次提升深度需要 400 经验，此后每级所需经验增加 400。每次提升深度，基础带宽增加 3。T2 在深度 2 开放，T3 在深度 5 开放。T1 升 T2 时选择 A/B 分支，T3 沿原分支成长并获得新特性。每次升阶增加 1 点带宽占用。融合需要三座同型同阶构造，T2 还须同分支。你选中的构造是核心，另外两座默认先用库存，取消勾选即可更换。确认前先看将移除的位置、继承耐久和带宽。维修按损伤比例收费并送回仓库；搬迁或撤回按维护费的 15% 收费。"],['战斗节奏',"确认开战后禁止部署、地形和成长操作。底部操作栏自动收起，也可手动展开。空格暂停，1/2/3 切换速度。敌人分 3～5 群到达，三个入口逐步解锁，南侧火种始终可见；所有增援共享初始编队 10% 的预算。"],['保存与继续',"自动保存到本机当前浏览器。路线、部署、奖励、货架与幕间等待都可继续。战斗中离开会回到本场战前快照。开始新局会先确认覆盖。战斗日志与结算保留失败来源。"]];return page(null,'操作与规则','远征手册','展开主题查看操作和规则。',`<div class="manual-sections">${parts.map(([title,text],i)=>`<details class="manual-section" ${i===1?'open':''}><summary>${title}</summary><p>${text}</p></details>`).join('')}</div>`,button('back','返回','ghost'));}
export function creditsScreen(){return page(null,'制作与致谢','心域防线','素材源自可免费使用的第三方资源，保留原许可和来源。',`<div class="panel panel-body credits-list"><p>游戏设计与实现：心域防线项目</p><p>建筑、敌人、无人机模型与配套动作：心域防线项目原创制作</p><p>实时 3D 渲染：Three.js · MIT</p><p>科幻音效：Kenney · CC0</p><p>自适应战斗音乐：<a href="https://opengameart.org/content/singularity-0" target="_blank" rel="noreferrer">Singularity — vitalezzz</a> · CC0</p><p>菜单、路线与节点音乐：<a href="https://opengameart.org/content/dark-sci-fi-audio-pack" target="_blank" rel="noreferrer">Dark Sci-Fi Audio Pack — SRG774</a> · CC0</p><p>中文像素字体：TakWolf / 缝合像素字体与上游作者 · SIL OFL 1.1</p><p>路线与道具符号的设计参考：<a href="https://game-icons.net/" target="_blank" rel="noreferrer">Game-icons.net / Lorc</a> · CC BY 3.0 · 游戏内图标已重新绘制</p><hr><p>愿每一个微小的不同，都能拥有继续响起的空间。</p></div>`,button('back','返回','ghost'));}
export function codexScreen(profile,tab='towers'){
 if(tab!=='unlocks')return codexBase(profile,tab);
 return page(null,'构筑解锁','远征档案','消耗记忆碎片，扩展下一次远征的内容池。开局基础属性保持一致。',`<div class="collection-header"><div class="tabs">${button('codex-tab','返回图鉴','ghost','data-tab="towers"')}<span class="tag gold">${readout('fragments',profile.fragments)} 记忆碎片</span></div></div><div class="choice-grid">${contentUnlocks.map(pack=>{const owned=profile.unlockedContent?.includes(pack.id);return `<article class="choice-card"><span class="tag gold">局外内容解锁</span><div class="choice-art">${icon('book')}</div><h3>${pack.name}</h3><p>${pack.description}</p><small>${pack.relics.map(id=>relics[id].name).join(' · ')}<br>${pack.events.map(id=>events[id].title).join(' · ')}</small>${button('unlock-content',owned?'已加入后续远征':`${pack.cost} 记忆碎片`,'primary',`data-id="${pack.id}" ${owned||profile.fragments<pack.cost?'disabled':''}`)}</article>`;}).join('')}</div>`,button('menu','返回主菜单','ghost'));
}
export function summaryScreen(state,profile){
 const summary=getSummary(state),level=normalizeDifficulty(state),highest=normalizeDifficulty(profile?.unlockedPressure??(summary.won?Math.min(MAX_PRESSURE,level+1):level));
 const event=state.currentNode?.type==='event'?state.currentNode.eventData:null,ending=event?.outcome&&{...eventStory(state,event.id)?.choices[event.outcome.index],...event.outcome};
 const eventPanel=ending?`<section class="panel panel-body event-final-record" style="margin-bottom:22px"><div class="eyebrow">事件的最后回响</div><h3>${e(events[event.id].title)} · ${e(ending.title)}</h3><p>你确认了“${e(ending.label)}”。交换耗尽了火种最后的精神稳定，意识中的联结逐一暗下。这次选择与得失已留在远征记录中。</p><div class="cost-line">${event.outcome.details.map(line=>e(displayedEventDetail(line))).join('<br>')}</div></section>`:'';
 const difficultyPanel=`<div class="panel panel-body" style="margin-bottom:22px"><h3>本局难度与后续挑战</h3><p>${difficultyLabel(state)} · 已解锁最高压力 ${highest}/${MAX_PRESSURE}</p><p>远征种子 <span class="debrief-seed">${e(state.seed)}</span></p><p>${level<MAX_PRESSURE?(summary.won?`压力 ${level+1} 已开放。`:`通关压力 ${level} 后可解锁压力 ${level+1}。`):summary.won?`已完成最高控制压力 ${MAX_PRESSURE}。`:`当前为最高控制压力 ${MAX_PRESSURE}。`}</p>${difficultyDetails(state)}</div>`;
 const panel=`<div class="panel panel-body" style="margin-bottom:22px"><div class="row spread"><strong>控制信号状态</strong><small>事件交换造成的精神损失 ${n(summary.eventDamage)}</small></div><div class="row" style="margin-top:14px;flex-wrap:wrap">${summary.bossStatus.map(b=>`<span class="tag ${b.defeated?'':'coral'}">${icon(b.defeated?'check':'boss')} ${b.act}幕 · ${e(b.name)} · ${b.defeated?'已切断':'未击败'}</span>`).join('')}</div></div>`;
 return summaryBase(state,summary,eventPanel+difficultyPanel+panel);
}
