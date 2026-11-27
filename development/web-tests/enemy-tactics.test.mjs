import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,place,battle,tick} from './helpers/battle-fixture.mjs';
import {stepBattle,makeEncounter} from '../../game/web/core/battle.js';
import {enemies} from '../../game/web/core/content.js';
import {unitCenter} from '../../game/web/core/rules.js';
import {enemyBrief} from '../../game/web/encounter-view.js';

const pin=(enemy,x,z)=>Object.assign(enemy,{x,z,h:0,speed:0,cooldown:1000,abilityClock:1000});
const shot=(s,unit)=>{unit.cooldown=0;return stepBattle(s,.05).events.find(event=>event.type==='shot'&&event.unit===unit.uid);};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('a charged shield attracts eligible fire, absorbs frontal direct hits and stops deflecting on the breaking hit',()=>{
 const s=fixture('frontal-shield',{revision:6}),tower=place(s,'pulse_array',10,10,{h:1});
 const [guard,bait]=battle(s,['scrap_bulwark','static_drifter']);pin(guard,15,10.5);pin(bait,14,10.5);
 guard.facing=-Math.PI/2;guard.hp=guard.maxHp=1000;guard.shield=400;bait.hp=2000;
 for(const priority of ['near','far','hp']){
  tower.priority=priority;const hit=shot(s,tower);assert.equal(hit.targetId,guard.id);close(hit.deflected,.7*hit.amount);close(hit.shieldDamage,.3*hit.amount);
 }
 guard.facing=0;const side=shot(s,tower);assert.equal(side.deflected,undefined);close(side.shieldDamage,side.amount);
 guard.facing=Math.PI/2;const rear=shot(s,tower);assert.equal(rear.deflected,undefined);
 guard.facing=-Math.PI/2;guard.shield=1;const breaking=shot(s,tower);close(breaking.damage,breaking.amount-1/(1-.7));assert.equal(guard.shield,0);
 assert.equal(shot(s,tower).targetId,bait.id);
 guard.shield=100;guard.x=35;assert.equal(shot(s,tower).targetId,bait.id,'a shield outside legal range cannot draw shots');
});

test('indirect fire bypasses the front plate; one echo pulse reactivates only the lowest nearby shield',()=>{
 const s=fixture('shield-escort',{revision:6}),tower=place(s,'arc_mortar',10,10,{h:1});
 const [a,b,echo]=battle(s,['scrap_bulwark','scrap_bulwark','shield_echo']);
 pin(a,15,10.5);pin(b,16,12);pin(echo,15,11);a.facing=-Math.PI/2;a.shield=100;b.shield=0;
 const hit=shot(s,tower);assert.equal(hit.targetId,a.id);assert.equal(hit.deflected,undefined);close(hit.shieldDamage,hit.amount);
 a.shield=2;b.shield=0;tower.cooldown=1000;echo.abilityClock=0;
 const pulse=stepBattle(s,.05).events.find(ev=>ev.label==='回声补盾');assert.equal(pulse.impacts[0].targetId,b.id);close(b.shield,b.maxHp*.15);assert.equal(a.shield,2);
 b.shield=0;b.x=30;a.shield=0;a.x=29;echo.abilityClock=0;
 stepBattle(s,.05);assert.equal(a.shield,0);assert.equal(b.shield,0);
});

test('a flying raider leaves its route for the nearest high platform, telegraphs one strike, then advances',()=>{
 const s=fixture('highland-raid',{revision:6});
 const ground=place(s,'anchor_bulwark',13,14),near=place(s,'pulse_array',16,14,{h:1}),far=place(s,'bandwidth_relay',18,15,{h:3});
 const [wing]=battle(s,['echo_glider']);for(const u of s.units)u.cooldown=1000;
 Object.assign(wing,{x:10,z:14.5,raidReadyAt:0,abilityClock:1000,raidTargetId:null,raidFireAt:0});
 const oldHP=near.hp;stepBattle(s,.05);assert.equal(wing.raidTargetId,near.uid);assert.ok(wing.x>10&&near.hp===oldHP);
 for(let i=0;i<100&&!wing.raidFireAt;i++)stepBattle(s,.05);
 assert.ok(wing.raidFireAt>s.battle.time);assert.equal(wing.actionTargetId,near.uid);
 const x=wing.x;tick(s,.6);close(wing.x,x);assert.equal(near.hp,oldHP);
 tick(s,.7);assert.ok(near.hp<oldHP);assert.ok(wing.raidReadyAt>s.battle.time+5);assert.equal(wing.raidTargetId,null);
 const h=near.hp;tick(s,1.5);assert.equal(near.hp,h);assert.ok(Math.hypot(wing.x-x,wing.z-14.5)>.1);
 wing.raidReadyAt=0;const p=unitCenter(near);Object.assign(wing,{x:p.x-2,z:p.z});
 stepBattle(s,.05);assert.equal(wing.raidTargetId,near.uid);near.hp=0;stepBattle(s,.05);assert.equal(wing.raidTargetId,far.uid);
 far.hp=0;stepBattle(s,.05);assert.equal(wing.raidTargetId,null);assert.equal(wing.raidFireAt,0);assert.ok(ground.hp>0);
});

test('escort formations share a gate in normal play and older expeditions retain their original tactics',()=>{
 const pairs=[['scrap_bulwark','shield_echo'],['siege_ram','repair_skiff'],['ordered_sentinel','shield_conductor']];
 for(const [act,[leader,escort]] of pairs.entries()){
  const s=fixture('escort-plan',{revision:6});s.act=act;s.floor=7;
  const plan=makeEncounter(s),wave=plan.queue.filter(row=>row.group===1);
  assert.deepEqual(makeEncounter(s),plan);
  assert.ok(wave.some((a,i)=>a.type===leader&&wave.slice(i+1).some(b=>b.type===escort&&b.entry===a.entry)));
  const old={...s,difficultyRevision:5};assert.equal(makeEncounter(old).total,plan.total);
 }
 const old=fixture('original-armour',{revision:5}),[guard,wing]=battle(old,['scrap_bulwark','echo_glider']);
 assert.equal(guard.shield,0);assert.equal(guard.tactics,undefined);assert.equal(wing.tactics,undefined);
 assert.doesNotMatch(enemyBrief(enemies.scrap_bulwark,old).feature,/正面/);
});
