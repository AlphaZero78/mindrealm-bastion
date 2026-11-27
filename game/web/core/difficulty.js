export const CURRENT_DIFFICULTY_REVISION=7;
const healthCurve=[1,1.10,1.22,1.36,1.53,1.73,1.96,2.22,2.51,2.84,3.2];
const bound=(value,min,max)=>Math.max(min,Math.min(max,value));

// Each row introduces one condition. Region growth and fragment bonuses are
// the displayed totals for that tier. The same rows drive the selector and combat.
export const pressureTiers=[
  {name:'清醒信号',text:'使用本幕的基础敌群与开局资源。',growth:0,bonus:0},
  {name:'噪声回返',text:'敌人被击破时释放的死亡压力提高 8%。',growth:0,bonus:5,changes:{deathPressure:8}},
  {name:'火种微弱',text:'初始精神稳定及其上限减少 8 点。',growth:0,bonus:10,changes:{spiritPenalty:8}},
  {name:'余震',text:'若有敌人突破，战斗胜利后积累 1 层余震。每层令后续敌人的死亡压力再提高 4%，最多 6 层。',growth:0,bonus:15,changes:{breachEcho:1}},
  {name:'精英追猎',text:'精英敌人的攻击提高 12%。',growth:0,bonus:20,changes:{eliteAttack:12}},
  {name:'信号增幅',text:'所有敌人的基础生命和攻击提高 5%。从第一幕起，生命和攻击还会按本档的每幕增幅逐幕相乘。',growth:2,bonus:25,changes:{health:5,attack:5}},
  {name:'补给紧缩',text:'在商店购买 T2 构造多花 12 专注。',growth:3,bonus:30,changes:{shopT2:12}},
  {name:'护甲覆层',text:'所有敌人增加 2 点护甲。',growth:4,bonus:35,changes:{armor:2}},
  {name:'信号偏折',text:'所有敌人受到的伤害减少 5%，护盾也受保护。',growth:5,bonus:40,changes:{mitigation:5}},
  {name:'通道占用',text:'初始带宽减少 2 点，开局可用 18 点。',growth:7,bonus:45,changes:{bandwidthPenalty:2}},
  {name:'指令过载',text:'所有敌人的基础攻击再提高 8%。',growth:9,bonus:50,changes:{attack:8}},
  {name:'核心屏障',text:'首领额外抵消所受伤害的 6%。',growth:11,bonus:50,changes:{bossMitigation:6}},
  {name:'频震',text:'进入第二、三幕时各增加 1 层余震。首领每 12 秒蓄力一次，预警 1.5 秒后冲击 8 格内最多两座构造，造成 55% 攻击伤害。',growth:13,bonus:50,changes:{entryEcho:1,surge:1}},
  {name:'精锐屏障',text:'精英和首领再抵消所受伤害的 5%。各层屏障依次生效。',growth:15,bonus:50,changes:{eliteBossMitigation:5}},
  {name:'重装再编',text:'所有敌人的基础生命再提高 8%，护甲再增加 1 点。',growth:17,bonus:50,changes:{health:8,armor:1}},
  {name:'失控共振',text:'三幕入场时的余震增量依次变为 1、2、3 层。所有敌人的基础生命和攻击各再提高 8%。',growth:20,bonus:50,changes:{risingEcho:1,health:8,attack:8}}
];
export const MAX_PRESSURE=pressureTiers.length-1;
export const MAX_ECHO=6;
export const ECHO_PRESSURE_PERCENT=4;
const starts={health:0,attack:0,armor:0,deathPressure:0,spiritPenalty:0,bandwidthPenalty:0,eliteAttack:0,shopT2:0,mitigation:0,bossMitigation:0,eliteBossMitigation:0,breachEcho:0,entryEcho:0,risingEcho:0,surge:0};
const accumulated={...starts};
const currentProfiles=pressureTiers.map((tier,level)=>{
  for(const [key,increase] of Object.entries(tier.changes||{}))accumulated[key]+=increase;
  const rules={...accumulated};
  return [0,1,2].map(act=>{
    const regional=(1+tier.growth/100)**(act+1);
    return {revision:7,level,legacy:false,hpMultiplier:(1+rules.health/100)*regional,attackMultiplier:(1+rules.attack/100)*regional,
      speedMultiplier:1,breachMultiplier:1,pressureMultiplier:1+rules.deathPressure/100,armorBonus:rules.armor,
      abilityIntervalMultiplier:1,bossIntervalMultiplier:1,controlDurationMultiplier:1,jamBonus:0,earlyEnemyAct:0,functionalDensity:.4,serviceMultiplier:1,campHeal:.3,
      startingSpirit:100-rules.spiritPenalty,startingBandwidth:20-rules.bandwidthPenalty,eliteAttack:1+rules.eliteAttack/100,shopT2:rules.shopT2,
      damageTaken:1-rules.mitigation/100,bossDamageTaken:1-rules.bossMitigation/100,eliteBossDamageTaken:1-rules.eliteBossMitigation/100,
      breachEcho:rules.breachEcho,entryEcho:rules.risingEcho?act+1:act>0?rules.entryEcho:0,growth:tier.growth,fragmentBonus:tier.bonus,
      surge:{enabled:!!rules.surge,interval:12,warning:1.5,range:8,maxTargets:2,attackFraction:.55}};
  });
});

// A numeric argument describes a new run. Old saves deliberately retain their
// revision until the run ends; opening them never silently changes the rules.
export function normalizeDifficulty(value) {
  const level=typeof value==='object'&&value!==null?value.pressureLevel:value;
  const maximum=value&&typeof value==='object'&&!(value.difficultyRevision>=7)?10:MAX_PRESSURE;
  return Number.isFinite(level)?bound(Math.floor(level),0,maximum):0;
}
export function difficultyProfile(value=0) {
  const level=normalizeDifficulty(value),revision=typeof value==='object'&&value!==null?(value.difficultyRevision||1):CURRENT_DIFFICULTY_REVISION,legacy=revision===1;
  if(revision>=7)return currentProfiles[level][bound(Math.floor(value?.act||0),0,2)];
  return {
    revision,level,legacy,
    hpMultiplier:legacy?(level>=1?1.1:1)*(level>=10?1.1:1):healthCurve[level],
    attackMultiplier:legacy?(level>=2?1.1:1)*(level>=10?1.1:1):1+.09*level,
    speedMultiplier:legacy?1:1+.016*level,
    breachMultiplier:legacy?1:1+.065*level,
    pressureMultiplier:legacy?(level>=6?1.15:1)*(level>=10?1.1:1):1+.06*level,
    armorBonus:legacy?0:Math.floor(level/3),
    abilityIntervalMultiplier:legacy?1:1-.02*level,
    bossIntervalMultiplier:legacy&&level>=9?.8:1,
    controlDurationMultiplier:legacy?1:1-Math.max(0,level-5)*.05,
    jamBonus:legacy&&level>=8?2:0,
    earlyEnemyAct:legacy&&level>=3?1:0,
    functionalDensity:revision>=3?.4:legacy&&level>=4?.5:.25,
    serviceMultiplier:legacy&&level>=7?1.15:1,
    campHeal:legacy&&level>=5?.2:.3,
    surge:{enabled:!legacy&&level>=8,interval:12,warning:1.5,range:8,maxTargets:2,attackFraction:.55}
  };
}

export function enemyStats(state,spec) {
  const p=difficultyProfile(state),modern=p.revision>=3,scale=modern?1.35*(1+(state.act||0)*.35+Math.max(0,state.floor||0)*.025):1+(state.act||0)*.08+(state.floor||0)*.015;
  const actPower=p.revision>=4?1+(state.act||0)*.12:1,baseHp=spec.hp*scale*actPower,maxHp=baseHp*p.hpMultiplier;
  const boss=spec.kind==='boss',elite=spec.kind==='elite';
  const pressure=p.pressureMultiplier+(p.breachEcho?(state.echo||0)*ECHO_PRESSURE_PERCENT/100:0);
  return {...spec,baseHp,maxHp,hp:maxHp,
    damageTaken:(p.damageTaken??1)*(boss?(p.bossDamageTaken??1):1)*(elite||boss?(p.eliteBossDamageTaken??1):1),
    supportHp:spec.kind==='boss'&&!p.legacy?baseHp*Math.sqrt(p.hpMultiplier):maxHp,
    attack:spec.attack*p.attackMultiplier*(elite?(p.eliteAttack??1):1)*(modern?1.12+(state.act||0)*.06:1)*actPower,
    pressure:spec.pressure*pressure*(1+(state.modifiers?.pressure_mult||0)),
    speed:spec.speed*1.5*p.speedMultiplier*(modern?1.04:1),
    armor:spec.armor+p.armorBonus,
    core_damage:spec.core_damage*p.breachMultiplier
  };
}

export function fragmentReward(state){
  const {completedNodes,elites,bosses}=state.stats;
  const base=completedNodes*2+elites*5+bosses.length*10+(state.phase==='won'?50:0);
  return Math.floor(base*(100+(difficultyProfile(state).fragmentBonus||0))/100);
}

export const xpRequirement=state=>difficultyProfile(state).revision>=3?state.depth*400:200+(state.depth-1)*125;
export const killRewardScale=state=>difficultyProfile(state).revision>=5?{xp:.65,focus:.4}:difficultyProfile(state).revision>=3?{xp:.65,focus:.65}:{xp:1,focus:1};
export function combatFocusReward(state,type){
 const act=state.act||0;
 if(difficultyProfile(state).revision>=5)return type==='boss'?70+act*20:type==='elite'?55+act*5:25+act*5;
 return type==='boss'?100+act*25:type==='elite'?80+act*10:35+act*5;
}
export const levelBandwidth=state=>difficultyProfile(state).revision>=4?3:1;
export const bossAdvanceProfile=state=>({enabled:difficultyProfile(state).revision>=4,attacks:6,warning:1.1,duration:2.5,speedMultiplier:1.2});
export function upgradeRequirement(state,unit){
  if(!unit||unit.tier>=3)return {ok:false,reason:'已达到 T3'};
  const depth=difficultyProfile(state).revision>=3?(unit.tier===1?2:5):1;
  return state.depth>=depth?{ok:true,depth}:{ok:false,depth,reason:`T${unit.tier+1} 在精神深度 ${depth} 开放（当前 ${state.depth}）`};
}

// Used for every source of boss healing/shielding, including ordinary support
// enemies, so a healer cannot bypass the cap by targeting a strengthened boss.
export function enemyRecoveryBase(state,enemy) {
  const p=difficultyProfile(state),maxHp=enemy.maxHp??enemyStats(state,enemy).maxHp;
  return enemy.kind==='boss'&&!p.legacy?maxHp/Math.sqrt(p.hpMultiplier):maxHp;
}
export function enemyAbilityProfile(state,spec,phase=spec.phase||0) {
  const p=difficultyProfile(state),boss=spec.kind==='boss',stage=bound(Math.floor(phase)||0,0,2);
  const cycle=(boss?6.5-stage*.8:7.5)*(boss?p.bossIntervalMultiplier:p.abilityIntervalMultiplier);
  const healFraction=spec.ability==='heal'?(spec.healFraction??(boss?.07+stage*.015:.09)):0;
  const shieldFraction=spec.ability==='group_shield'?(spec.shieldFraction??(boss?.18:.12)):spec.ability==='shield'?.15:boss&&spec.type==='mirror_censor'&&stage>=1?.025:boss&&spec.id==='mirror_censor'&&stage>=1?.025:0;
  const recoveryBase=enemyRecoveryBase(state,spec);
  const rawJamDuration=spec.ability==='jam'?(spec.jamDuration??(boss?5:3)):boss&&['chorus_overseer'].includes(spec.type||spec.id)&&stage>=1?2:0;
  return {cycle,warning:1.1,healFraction,healAmount:recoveryBase*healFraction,
    shieldFraction,shieldAmount:recoveryBase*shieldFraction,
    jamDuration:p.legacy?rawJamDuration:Math.min(rawJamDuration,Math.max(0,cycle-1.1)),
    jamStrength:rawJamDuration?(spec.jamBaseStrength??(spec.ability==='jam'&&boss?6+stage*2:boss?6:2)):0,
    surge:{...p.surge,enabled:boss&&p.surge.enabled}
  };
}

export function difficultySummary(value=0) {
  const p=difficultyProfile(value),percent=n=>`${Number(((n-1)*100).toFixed(1))}%`;
  if(p.level===0)return [];
  if(p.revision>=7)return pressureTiers.slice(1,p.level+1).map(t=>t.text);
  if(p.legacy){
    const lines=[];
    if(p.level>=1)lines.push(`敌人生命提高 ${percent(p.hpMultiplier)}。`);
    if(p.level>=2)lines.push(`敌人攻击提高 ${percent(p.attackMultiplier)}。`);
    if(p.level>=3)lines.push('后续幕敌人提前出现。');
    if(p.level>=4)lines.push('功能敌人槽位约占一半。');
    if(p.level>=5)lines.push('营地精神恢复为最大值的 20%。');
    if(p.level>=6)lines.push(`死亡压力提高 ${percent(p.pressureMultiplier)}。`);
    if(p.level>=7)lines.push('商店、维修和升级费用提高 15%。');
    if(p.level>=8)lines.push("存在带宽干扰时，额外降低 2 点带宽。");
    if(p.level>=9)lines.push('首领能力间隔缩短 20%。');
    return lines;
  }
  const lines=[`敌人生命 +${percent(p.hpMultiplier)}，攻击 +${percent(p.attackMultiplier)}，移速 +${percent(p.speedMultiplier)}。`,
    `突破伤害 +${percent(p.breachMultiplier)}，死亡压力 +${percent(p.pressureMultiplier)}。`,
    `普通与精英能力间隔 −${Math.round((1-p.abilityIntervalMultiplier)*100)}%。`];
  if(p.armorBonus)lines.push(`敌人护甲 +${p.armorBonus}。`);
  if(p.controlDurationMultiplier<1)lines.push(`敌人受到的减速与定身时长 −${Math.round((1-p.controlDurationMultiplier)*100)}%。`);
  lines.push(`首领治疗与护盾 +${percent(Math.sqrt(p.hpMultiplier))}。`);
  if(p.surge.enabled)lines.push('首领每 12 秒准备频震：预警 1.5 秒后，对 8 格内最多 2 座构造造成 55% 攻击力伤害；嘲讽优先，护甲与高地保护生效。');
  return lines;
}
