import assert from 'node:assert/strict';
import test from 'node:test';
import * as Run from '../../game/web/core/state.js';
import * as Rules from '../../game/web/core/rules.js';
import {stepBattle, useItem} from '../../game/web/core/battle.js';
import {resumePosition} from '../../game/web/screens.js';
import {ReadoutMotion} from '../../game/web/view/readouts.js';
import {fixture, battle} from './helpers/battle-fixture.mjs';

test('placement identifies only the off-height squares in either rail orientation',()=>{
  const s=fixture(), rail=Run.addUnit(s,'focus_rail');
  for(const rotation of [0,1]){
    rail.rotation=rotation;
    const cells=Rules.footprint(s,rail,8,8);
    for(const c of cells)Rules.cellAt(s,c.x,c.z).h=2;
    assert.ok(Rules.placement(s,rail,8,8).ok);
    for(const odd of [cells[0],cells.at(-1)]){
      Rules.cellAt(s,odd.x,odd.z).h=1;
      const preview=Rules.placement(s,rail,8,8);
      assert.equal(preview.reason,'这 6 格必须等高');
      assert.deepEqual(preview.invalidCells,[odd]);
      assert.deepEqual(Rules.deploy(s,rail.uid,8,8,rotation),preview);
      Rules.cellAt(s,odd.x,odd.z).h=2;
    }
    const slope=cells[2]; Rules.cellAt(s,slope.x,slope.z).ramp=1;
    assert.deepEqual(Rules.placement(s,rail,8,8).invalidCells,[slope]);
    Rules.cellAt(s,slope.x,slope.z).ramp=-1;
  }
});

test('the loss shown for a kill is the effective pressure after shields and the remaining spirit cap',()=>{
  for(const [shield,spirit] of [[0,100],[4,100],[20,100],[0,2]]){
    const s=fixture(),core=Rules.coreOf(s),[enemy]=battle(s);
    s.spirit=spirit; s.resistance=0; s.battle.itemShield=shield;
    Object.assign(enemy,{x:core.x+6,z:core.z,hp:1,pressure:15.8});
    s.inventory.items.push({uid:'test-bomb',type:'pulse_bomb'});
    const use=useItem(s,'test-bomb'),hit=use.events.find(e=>e.spiritCause==='pressure');
    const expected=Math.min(spirit,Math.max(0,7.9-shield));
    assert.ok(use.ok); assert.ok(Math.abs(hit.amount-expected)<1e-7);
    assert.equal(hit.amount,s.stats.pressureLog.at(-1).damage);
    assert.equal(s.stats.breachDamage,0);
    assert.ok(Math.abs(s.spirit-(spirit-expected))<1e-7);
  }
});

test('a breakthrough reports its own cause and old levy logs retain their attribution',()=>{
  const s=fixture(),core=Rules.coreOf(s),[enemy]=battle(s);
  Object.assign(enemy,{...core,x:core.x,z:core.z,core_damage:8,cooldown:0});
  const hit=stepBattle(s,.05).events.find(e=>e.spiritCause==='breach');
  assert.equal(hit.amount,8);assert.equal(s.stats.breachDamage,8);
  assert.deepEqual(Run.spiritDamage({pressure:9,breachDamage:8,pressureLog:[{kind:'drain',damage:2}]}),
    {pressure:7,drainDamage:2,breachDamage:8});
});

test('continue text follows the open route and distinguishes an unfinished event and a pending reward',()=>{
  const s=Run.newRun('watch-3');
  assert.match(resumePosition(s),/枢纽/);
  Run.chooseNexus(s,s.nexus[0].options[0]);assert.match(resumePosition(s),/下一站第 1 层/);
  Run.enterNode(s,'a0f0l0');assert.match(resumePosition(s),/第 1 层 · 战前部署/);
  Run.finishBattle(s,{won:true});assert.match(resumePosition(s),/第 1 层 · 待领取奖励/);
  while(s.rewardQueue.length){const r=s.rewardQueue[0];Run.chooseReward(s,r.kind==='item'?'skip':r.options[0]);}
  Run.enterNode(s,'a0f1l0');assert.match(resumePosition(s),/第 2 层 · 事件待选择/);
  Run.nodeAction(s,'event',{index:0});assert.match(resumePosition(s),/待查看事件结果/);
  Run.nodeAction(s,'event-continue');
  assert.match(resumePosition(s),/已完成第 2 层 · 下一站第 3 层/);
  assert.ok(Run.availableNodes(s).every(node=>node.floor===2));
  assert.match(resumePosition({...s,phase:'interlude',nextAct:1}),/本幕已完成 · 下一站/);
});

test('readouts retarget from the visible value and snap on load or reduced motion',()=>{
  const motion=new ReadoutMotion(),run={};
  const node=(to)=>({dataset:{readout:'focus',format:'integer',value:String(to)},textContent:String(to)});
  let a=node(100), b=node(100);
  const root={querySelectorAll:()=>[a,b]};
  motion.bind([root],run,false,0); motion.set('focus',60,0); motion.tick(140);
  assert.equal(a.textContent,b.textContent);const intermediate=Number(a.textContent);
  assert.ok(intermediate>60&&intermediate<100);
  a=node(20);b=node(20);motion.bind([root],run,false,140);
  assert.equal(Number(a.textContent),intermediate);
  motion.tick(300);assert.ok(Number(b.textContent)<intermediate&&Number(b.textContent)>20);
  motion.bind([root],run,true,310);assert.equal(b.textContent,'20');
  a=node(99);b=node(99);motion.bind([root],{},false,330);
  assert.equal(a.textContent,'99');assert.equal(motion.active.size,0);
});
