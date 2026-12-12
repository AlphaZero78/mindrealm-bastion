// Each new act adds a different formation: escorts, repair convoys, then siege.
export const actEnemies=[
 {id:'scrap_bulwark',name:'废响重盾',act:1,hp:156,speed:.64,attack:18,armor:7,pressure:6,xp:28,focus:4,core_damage:6,air:false,ability:'armored',kind:'normal',frontline:true,description:"低速重甲前排，攻击穿透 35% 护甲。用高伤单发或破甲构造处理。"},
 {id:'echo_glider',name:'回声滑翔翼',act:1,hp:78,speed:1.16,attack:9,armor:0,pressure:5,xp:27,focus:4,core_damage:5,air:true,ability:'haste',kind:'normal',description:"飞行护航机。预警后让 6 格内敌人移速提高 20%，持续 4 秒；优先用对空火力打断编队。"},
 {id:'noise_bell',name:'噪声丧钟',act:1,hp:670,speed:.7,attack:27,armor:6,pressure:25,xp:185,focus:22,core_damage:17,air:false,ability:'pressure_aura',kind:'elite',description:"预警后开启 4 秒压力场，使 6 格内敌人的死亡压力提高 25%。在远处优先击杀，避免与敌群一起进入火种近区。"},
 {id:'memory_runner',name:'记忆赶工者',act:2,hp:172,speed:1.2,attack:25,armor:4,pressure:8,xp:42,focus:6,core_damage:8,air:false,ability:'sprint',kind:'normal',frontline:true,description:"工厂快速突击体。预警后冲刺 2.5 秒，移速提高 65%；比边境奔袭体更耐打，适合用定身与近战拦截。"},
 {id:'repair_skiff',name:'修复穿梭艇',act:2,hp:152,speed:.95,attack:11,armor:3,pressure:8,xp:48,focus:7,core_damage:7,air:true,ability:'heal',kind:'normal',healFraction:.11,description:"飞行维修艇。预警后为 6 格内敌人恢复 11% 生命；护航重甲队列时威胁很大，需要对空集火。"},
 {id:'archive_warden',name:'档案典狱长',act:2,hp:1080,speed:.68,attack:37,armor:12,pressure:31,xp:270,focus:30,core_damage:23,air:false,ability:'group_shield',kind:'elite',shieldFraction:.18,description:"预警后为 6 格内敌人提供 18% 生命值的护盾。群体护盾取较高值；集火典狱长能截断后续补盾。"},
 {id:'ordered_sentinel',name:'秩序重卫',act:3,hp:385,speed:.68,attack:41,armor:15,pressure:15,xp:78,focus:11,core_damage:12,air:false,ability:'armored',kind:'normal',frontline:true,pierce:.45,description:"统御核心的重装前排，攻击穿透 45% 护甲。生命、护甲和突破伤害都更高；破甲火力与持续维修需要配合。"},
 {id:'null_wing',name:'缄默巡翼',act:3,hp:218,speed:1.07,attack:19,armor:7,pressure:14,xp:75,focus:11,core_damage:10,air:true,ability:'jam',kind:'normal',jamBaseStrength:3,jamDuration:4,description:"飞行干扰机。预警后压低 3 点带宽，持续 4 秒；多机效果叠加，预留带宽或提前击落能避免防线过载。"},
 {id:'entropy_engine',name:'熵蚀攻城机',act:3,hp:1530,speed:.57,attack:68,armor:18,pressure:42,xp:355,focus:38,core_damage:29,air:false,ability:'siege',kind:'elite',attackRange:4.4,pierce:.3,description:"4.4 格内攻击构造，穿透 30% 护甲，对地形屏障造成 3 倍伤害。3 次齐射后推进 2.5 秒；在高地布置远程火力并分散防线。"},
];

export const frontlineByAct=[
 ['static_drifter','spike_runner','scrap_bulwark'],
 ['memory_runner','remote_hunter','siege_ram'],
 ['armored_worm','ordered_sentinel','detonation_shell'],
];

const guard={shieldFraction:.18,arc:120,reduction:.7};
const raid={scan:8,range:4.5,windup:1.2,recovery:6,power:.8};
const tactics={
 scrap_bulwark:{guard,brief:'持盾吸引火力，正面直击减伤'},
 ordered_sentinel:{guard,brief:'持盾吸引火力，正面直击减伤'},
 shield_echo:{relay:{radius:6,fraction:.15},brief:'为自己和附近一面重盾补盾'},
 echo_glider:{raid,brief:'锁定最近高台，脉冲加速友军'},
 null_wing:{raid,brief:'锁定最近高台，干扰防线带宽'}
};
export function enemyTactics(state,type){
 return (!state||state.difficultyRevision>=6)?tactics[type]:undefined;
}
export function tacticDescription(tactic){
 if(tactic?.guard){const g=tactic.guard;return `入场护盾相当于生命上限的 ${g.shieldFraction*100}%。有盾时，能打到它的构造会优先攻击它。正面 ${g.arc}° 内的直射和近战伤害在盾上降低 ${Math.round(g.reduction*100)}%。从侧后攻击，或使用迫击炮、无人机，可以绕过这层减伤。盾破后失去吸引火力的效果，补盾后恢复。`;}
 if(tactic?.raid){const r=tactic.raid;return `搜索 ${r.scan} 格内最近的高台构造，飞到 ${r.range} 格内锁定 ${r.windup} 秒，造成攻击力 ${r.power*100}% 的伤害。射击后向火种飞行 ${r.recovery} 秒，再寻找高台。锁定期间击落它可以取消这次空袭。`;}
 if(tactic?.relay)return `每次自身补盾时，也为 ${tactic.relay.radius} 格内护盾比例最低的一架重盾单位补至其生命上限的 ${tactic.relay.fraction*100}%。击破投射器可以截断这条补给线。`;
 return '';
}
export const escortByAct=[
 ['scrap_bulwark','shield_echo','echo_glider'],
 ['siege_ram','repair_skiff'],
 ['ordered_sentinel','shield_conductor','null_wing']
];
const castNames={
  heal:'群体治疗',group_shield:'群体护盾',summon:'召援',copy:'复制',teleport:'迁跃',jam:'干扰带宽',
  sprint:'冲刺',pressure_aura:'压力增幅',haste:'群体加速',shield:'补盾'
};
export function enemyCastName(enemy){
  if(enemy.ability==='siege')return enemy.kind==='boss'?'零频冲击':'攻城准备';
  if(enemy.ability==='corrode_resistance')return enemy.kind==='elite'?'精神征收':'削弱抗性';
  if(enemy.type==='chorus_overseer'&&enemy.phase>=1)return '群盾与干扰';
  if(enemy.type==='noise_hive'&&enemy.phase>=1)return '召援与加速';
  if(enemy.type==='mirror_censor'&&enemy.phase>=1)return '复制与补盾';
  return castNames[enemy.ability]||'能力蓄力';
}
