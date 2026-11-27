import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelief,foundationKey,RELIEF_STEP} from '../../game/web/view/relief-surface.js';
import {unitFootprint} from '../../game/web/core/rules.js';

function terrain(){
 const size=13,cells=Array.from({length:size*size},()=>({h:0,ramp:-1,protected:false}));
 return {seed:'ridge-shape',act:0,units:[],terrain:{size,cells,entries:[],revision:0}};
}
function tint(model,x,z){
 const ix=model.axis.indexOf(x),iz=model.axis.indexOf(z),idx=(iz*model.width+ix)*3;
 return [...model.color.subarray(idx,idx+3)];
}
test('isolated knolls join into a ridge at the shared edge; a ramp cuts its own inclined approach',()=>{
 const s=terrain(),at=(x,z)=>s.terrain.cells[z*13+x];at(5,5).h=2;
 const isolated=createRelief(s);at(6,5).h=2;at(7,5).h=2;
 const ridge=createRelief(s);assert.ok(ridge.heightAt(6,5.5)>isolated.heightAt(6,5.5)+.35);
 assert.ok(ridge.heightAt(5.5,5.5)>ridge.heightAt(4.35,5.5)+.8);
 at(6,4).h=1;
 const uncut=createRelief(s);at(6,4).ramp=2;const ramp=createRelief(s);
 assert.ok(ramp.heightAt(6.5,5.4)>ramp.heightAt(6.5,4.35)+.6);
 assert.notDeepEqual(tint(uncut,6.5,4.75),tint(ramp,6.5,4.75));
 assert.equal(ramp.index.length,6*(ramp.width-1)**2);
 assert.ok((ramp.width-1)/s.terrain.size>=RELIEF_STEP);
 const second=createRelief(s);assert.deepEqual(second.position,ramp.position);assert.deepEqual(second.rocks,ramp.rocks);
});
test('rotated construction grades the whole footprint, displaces scenery and restores the vacated site',()=>{
 const s=terrain(),before=structuredClone(s.terrain),bare=createRelief(s);
 const unit={uid:'u1',type:'focus_rail',x:4,z:5,hp:100,rotation:1};
 s.units=[unit];const built=createRelief(s),site=built.sites[0],[w,d]=unitFootprint(unit);
 assert.deepEqual([site.w,site.d],[w,d]);assert.deepEqual([site.x,site.z],[4+w/2,5+d/2]);
 assert.equal(built.heightAt(site.x,site.z),0);assert.notDeepEqual(tint(built,5,6),tint(bare,5,6));
 assert.ok(built.tracks.some(track=>track.path.some(([x,z])=>x<4||z<5||x>4+w||z>5+d)));
 assert.equal(built.rocks.some(r=>r.x>4&&r.x<4+w&&r.z>5&&r.z<5+d),false);
 const key=foundationKey(s.units);unit.hp=20;assert.equal(foundationKey(s.units),key);
 unit.hp=0;assert.notEqual(foundationKey(s.units),key);assert.notDeepEqual(tint(createRelief(s),5,6),tint(built,5,6));
 unit.hp=100;unit.x=8;assert.deepEqual(tint(createRelief(s),5,6),tint(bare,5,6));
 unit.x=unit.z=null;const withdrawn=createRelief(s);
 assert.deepEqual(withdrawn.position,bare.position);assert.deepEqual(withdrawn.color,bare.color);
 assert.deepEqual(s.terrain,before);
});
