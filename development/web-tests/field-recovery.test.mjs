import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,place,battle} from './helpers/battle-fixture.mjs';
import * as Run from '../../game/web/core/state.js';
import * as Rules from '../../game/web/core/rules.js';
import {enemies} from '../../game/web/core/content.js';
import {recoveryGoal,recoveryProgress,battleTotals,addRecoveryBatch} from '../../game/web/core/field-recovery.js';
import {currentResistance,makeEncounter,startBattle,stepBattle} from '../../game/web/core/battle.js';
import {createSaveStore} from '../../game/web/core/save.js';
import {routeFacts,preflight,reportBody} from '../../game/web/field-report.js';
import {copyHint} from '../../game/web/growth-view.js';
import {inspector,rewardScreen} from '../../game/web/screens.js';

function memoryStore(){
  const data=new Map();
  return createSaveStore({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},'recovery.test');
}

function opening(){
  const state=Run.newRun('night-post-01');
  assert.ok(Run.chooseNexus(state,state.nexus[0].options[2]).ok);
  return state;
}

test('deployment marks follow the whole footprint, orientation, protected sites, ramps and budget',()=>{
  const s=fixture('forecast',{revision:7}),rail=Run.addUnit(s,'focus_rail');
  for(let z=5;z<10;z++)for(let x=4;x<14;x++)Rules.cellAt(s,x,z).h=1;
  Rules.cellAt(s,5,5).ramp=1;
  Rules.cellAt(s,6,7).protected=true;
  place(s,'pulse_array',11,8,{h:1});
  const before=Run.cloneState(s);
  for(const rotation of [0,1]){
    const unit={...rail,rotation},guide=Rules.placementGuide(s,unit);
    assert.ok(guide.count>0);
    for(let z=4;z<10;z++)for(let x=3;x<14;x++)
      assert.equal(Boolean(guide.origins[z*41+x]),Rules.placement(s,unit,x,z).ok,`rotation ${rotation} at ${x},${z}`);
    assert.equal(guide.origins.at(-1),0);
  }
  assert.deepEqual(s,before);
  s.bandwidth=4;
  const blocked=Rules.placementGuide(s,rail);
  assert.equal(blocked.count,0);
  assert.match(blocked.reason,/带宽不足/);
  assert.equal(Rules.placement(s,rail,1,1).reason,blocked.reason);
  s.bandwidth=20;rail.everDeployed=true;s.focus=0;
  assert.match(Rules.placementGuide(s,rail).reason,/搬迁需要/);
  const relay=Run.addUnit(s,'bandwidth_relay');
  assert.ok(Rules.placementGuide(s,relay).cap>20);
});

test('fusion defaults to stored copies but only consumes the two actually selected',()=>{
  const s=fixture('fusion-pick',{revision:7});s.depth=3;
  const core=place(s,'pulse_array',4,4,{h:1}),front=place(s,core.type,8,4,{h:1});
  const keep=place(s,core.type,12,4,{h:1}),spare=Run.addUnit(s,core.type);
  front.hp*=.4;keep.hp*=.7;
  const before=Run.cloneState(s);
  const automatic=Rules.growthPreview(s,core,'A',{fusion:true});
  assert.deepEqual(automatic.materials.map(m=>m.uid),[spare.uid,front.uid]);
  const ids=[spare.uid,keep.uid],plan=Rules.growthPreview(s,core,'A',{fusion:true,materialIds:ids});
  assert.ok(plan.ok);assert.notEqual(plan.next.hp,automatic.next.hp);
  for(const invalid of [[],[spare.uid],[spare.uid,spare.uid],[core.uid,keep.uid],['u999',front.uid],null]){
    assert.equal(Rules.fuse(s,core.uid,'A',invalid).ok,false);
    assert.deepEqual(s,before);
  }
  assert.deepEqual(Rules.fuse(s,core.uid,'A',ids).consumed,ids);
  assert.deepEqual(s.units.map(u=>u.uid),[core.uid,front.uid]);
  assert.equal(core.hp,plan.next.hp);assert.equal(core.x,4);assert.equal(core.z,4);
  assert.equal(Rules.bandwidthState(s).used,plan.bandwidth.used);
  assert.equal(s.focus,before.focus);
});

test('a wreck revived by fusion cannot overlap its replacement or bypass bandwidth',()=>{
  const s=fixture('fusion-wreck',{revision:7});s.depth=5;
  const core=place(s,'phase_blade',8,8);core.hp=0;
  Run.addUnit(s,core.type);Run.addUnit(s,core.type);s.bandwidth=3;
  const before=Run.cloneState(s);
  assert.equal(Rules.fuse(s,core.uid,'B').ok,false);assert.deepEqual(s,before);
  s.bandwidth=20;
  const replacement=place(s,'anchor_bulwark',8,8);
  const preview=Rules.growthPreview(s,core,'B',{fusion:true});
  assert.equal(preview.returnToStorage,true);
  assert.equal(Rules.fuse(s,core.uid,'B').ok,true);
  assert.equal(core.x,null);assert.equal(core.z,null);assert.ok(core.hp>0);
  assert.equal(replacement.x,8);
  const wrong=Run.addUnit(s,core.type,2,'A'),right=Run.addUnit(s,core.type,2,'B');
  Run.addUnit(s,core.type,2,'B');
  assert.equal(Rules.fuse(s,core.uid,'B',[right.uid,wrong.uid]).ok,false);
  assert.equal(Rules.fusionCandidates(s,core).length,2);
});

test('map previews use the target floor and keep unknown encounters sealed',()=>{
  const s=opening(),twin=opening();
  assert.deepEqual(s.maps,twin.maps);
  for(const [act,map] of s.maps.entries()){
    const four=map.nodes.filter(n=>n.floor===0);
    assert.equal(new Set(four.map(n=>n.recovery)).size,4);
    for(const node of map.nodes){
      const context={...s,act},info=routeFacts(context,node);
      if(node.type==='unknown'){
        assert.equal(recoveryGoal(context,node),null);assert.doesNotMatch(info,/地面 |飞行 |战地回收/);
        assert.equal(info,routeFacts(context,{...node,revealType:'battle',event:'different'}));
      }
      if(node.type==='battle'||node.type==='elite'){
        const plan=makeEncounter({...context,floor:node.floor},node),air=plan.queue.filter(row=>enemies[row.type].air).length;
        assert.ok(info.includes('飞行 '+air));assert.ok(info.includes('地面 '+(plan.total-air)));
      }
      if(node.type!=='battle')assert.equal(node.recovery,undefined);
    }
  }
  assert.deepEqual(s,twin);
});

test('recovery thresholds include the boundary and fail without affecting ordinary rewards',()=>{
  const s=opening();
  for(const [id,pass,fail] of [
    ['intact',{breaches:0,broken:0},{breaches:0,broken:1}],
    ['reserve',{spare:3,breaches:0},{spare:2,breaches:0}],
    ['distance',{far:4},{far:3}],
    ['tandem',{melee:100,ranged:100},{melee:99.9,ranged:200}],
    ['ridge',{high:360},{high:359}],
    ['silence',{quiet:5},{quiet:4}],
  ]){
    const goal=recoveryGoal(s,{type:'battle',recovery:id});
    assert.equal(recoveryProgress(goal,pass).met,true);
    assert.equal(recoveryProgress(goal,fail).met,false);
    assert.equal(recoveryGoal(s,{type:'battle',recovery:id,originalType:'unknown'}),null);
  }
  const offer={kind:'unit',options:['phase_blade','resonance_guard','memory_mechanic']};
  s.currentNode=Run.availableNodes(s)[0];
  addRecoveryBatch(s,offer);
  assert.equal(offer.reserves[3],'pulse_array');
  assert.equal(new Set(offer.reserves).size,6);
  assert.match(copyHint(s,{type:'pulse_array',tier:1}),/深度 2/);
});

test('a real win records only this battle, restores the selected tray and grants one unit',()=>{
  const s=opening(),store=memoryStore();
  const node=Run.availableNodes(s).find(n=>n.recovery==='reserve');
  Run.enterNode(s,node.id);
  for(const [id,x,z] of [['u6',18,22],['u4',16,32],['u5',16,15],['u1',15,27],['u2',14,25]]){
    assert.ok(Rules.deploy(s,id,x,z).ok,'expected a legal position for '+id);
  }
  s.stats.damageByUnit.u5=10000;
  assert.ok(startBattle(s).ok);
  assert.ok(store.save(s).ok);
  const checkpoint=store.load().state;
  assert.equal(checkpoint.phase,'prep');assert.equal(checkpoint.lastReport,undefined);
  for(let i=0;i<1800&&!s.battle.result;i++)stepBattle(s,.05);
  assert.equal(s.battle.result,'won');
  const end=Run.cloneState(s);
  assert.equal(battleTotals(s).spare,3);
  assert.ok(Run.finishBattle(s,{won:true}).ok);
  assert.equal(s.battle,null);assert.equal(s.preBattle,null);
  const report=s.lastReport,offer=s.rewardQueue[0],first=offer.options.slice();
  assert.equal(report.achieved,true);assert.equal(report.score.kills,16);assert.equal(report.score.breaches,0);
  assert.equal(report.units.find(u=>u.uid==='u5').damage,s.stats.damageByUnit.u5-10000);
  assert.ok(report.units.some(u=>u.shield>0));assert.ok(report.pressure>0);
  assert.equal(report.restored,report.pressure);
  const combatLog=reportBody(report),blade=report.units.find(u=>u.uid==='u2');
  assert.match(combatLog,/回收成功/);assert.match(combatLog,/重盾从正面挡掉了/);
  assert.ok(blade.hits>0&&blade.taken>blade.maxHp-blade.hp,'lifesteal does not erase earlier hits');
  const tower=report.units.find(u=>u.uid==='u5');
  assert.ok(tower.deflected>0&&tower.shield>0,'shielded impacts track both prevention and actual shield damage');
  const stopped={...blade,damage:0,shield:0,hits:1};
  assert.doesNotMatch(reportBody({...report,units:[stopped]}),/没有受击|检查射程/);
  assert.match(reportBody({...report,units:[{...stopped,hits:0,taken:0}]}),/没有受击/);
  assert.deepEqual(Run.getSummary(s).recovery,{completed:1,total:1});
  assert.equal(new Set(offer.reserves).size,6);
  assert.equal(Run.chooseReward(s,'skip').ok,false);
  assert.equal(Run.selectRecoveryBatch(s,2).ok,false);
  assert.ok(Run.selectRecoveryBatch(s,1).ok);const second=offer.options.slice();
  assert.equal(Run.chooseReward(s,first[0]).ok,false);
  assert.ok(store.save(s).ok);
  const loaded=store.load().state;
  assert.deepEqual(Run.getSummary(loaded).recovery,{completed:1,total:1});
  assert.deepEqual(loaded.lastReport,report);assert.deepEqual(loaded.rewardQueue[0].options,second);
  assert.ok(Run.selectRecoveryBatch(loaded,0).ok);assert.deepEqual(loaded.rewardQueue[0].options,first);
  assert.ok(Run.selectRecoveryBatch(loaded,1).ok);
  const count=loaded.units.length;
  assert.ok(Run.chooseReward(loaded,second[0]).ok);assert.equal(loaded.units.length,count+1);
  assert.equal(Run.selectRecoveryBatch(loaded,0).ok,false);
  const tampered=Run.cloneState(s);tampered.rewardQueue[0].options=first;assert.equal(store.save(tampered).ok,false);
  const malformed=Run.cloneState(s);malformed.lastReport.units[0].taken=-1;
  assert.equal(store.save(malformed).ok,false);
  const old=Run.cloneState(end);
  for(const map of old.maps)for(const n of map.nodes)delete n.recovery;
  delete old.currentNode.recovery;
  assert.ok(Run.finishBattle(old,{won:true}).ok);
  assert.deepEqual(old.rewardQueue[0].options,first);
  assert.equal(old.rewardQueue[0].recoveryBatch,undefined);
  assert.deepEqual(Run.getSummary(old).recovery,{completed:0,total:0});
  assert.equal(Run.selectRecoveryBatch(old,1).ok,false);
  assert.ok(store.save(old).ok);
  end.stats.breaches++;
  assert.ok(Run.finishBattle(end,{won:true}).ok);
  assert.equal(end.lastReport.achieved,false);
  assert.deepEqual(Run.getSummary(end).recovery,{completed:0,total:1});
  assert.deepEqual(end.rewardQueue,old.rewardQueue);
});

test('report counts effective repairs, protection and old damage separately, not stale boosts',()=>{
  const s=fixture('field-medic',{revision:7}),u=place(s,'phase_blade',10,10),medic=place(s,'memory_mechanic',13,10);
  place(s,'resistance_beacon',18,10);
  const hp=u.hp;u.hp=hp-2;s.stats.pressure=9;s.stats.breaches=2;
  const [e]=battle(s);Object.assign(e,{x:2,z:2,speed:0,hp:1e4});
  assert.equal(currentResistance(s),3);
  assert.doesNotMatch(inspector(s,{selectedUid:medic.uid}),/攻击优先级/);
  medic.cooldown=0;stepBattle(s,.05);
  assert.equal(u.hp,hp);s.battle.jam=13;
  Run.finishBattle(s,{won:false});
  assert.equal(s.lastReport.won,false);assert.equal(s.lastReport.achieved,false);
  assert.equal(s.lastReport.score.breaches,0);assert.equal(s.lastReport.pressure,0);
  assert.equal(s.lastReport.units.find(x=>x.uid===medic.uid).repaired,2);
  assert.equal(Rules.bandwidthState(s).cap,s.bandwidth);
  assert.equal(s.rewardQueue.length,0);
});

test('full bags can decline a unit without losing other offers or replacing existing units',()=>{
  const s=opening();Run.enterNode(s,Run.availableNodes(s)[0].id);
  const plan=makeEncounter(s);
  assert.match(preflight(s,plan),/没有部署/);
  place(s,'phase_blade',6,6);
  assert.match(preflight(s,plan),/防线缺少对空/);
  while(s.units.length<12)Run.addUnit(s,'pulse_array');
  Run.finishBattle(s,{won:true});
  assert.match(rewardScreen(s),/背包已满/);
  const before=Run.cloneState(s);
  assert.ok(Run.chooseReward(s,'skip').ok);
  assert.deepEqual(s.units,before.units);
  assert.deepEqual(s.rewardQueue,before.rewardQueue.slice(1));
  assert.equal(s.focus,before.focus);
});
