import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../game/assets/third_party/three/three.bundle.js';
import {DefenseVolumes,enemyDefense} from '../../game/web/view/defense-volumes.js';

test('defenses follow the live shield, incoming hit and simulated facing',()=>{
  const e={hp:100,shield:18,facing:Math.PI/2,tactics:{guard:{arc:120}},guardHitAt:4.9,lastHitAt:5};
  const defense=enemyDefense(e,5);
  assert.equal(defense.arc,120);assert.equal(defense.hit,1);assert.ok(defense.block>0&&defense.block<1);
  assert.equal(enemyDefense(e,5,true).block,0);
  assert.equal(enemyDefense(e,4.5).block,0);
  assert.equal(enemyDefense({...e,shield:0},5),null);
  assert.equal(enemyDefense({...e,dead:true},5),null);
  assert.equal(enemyDefense({...e,tactics:undefined},5).arc,0);
  const scene=new THREE.Scene(),volumes=new DefenseVolumes(scene);
  volumes.begin();volumes.add(defense,8,2,12,2.2,1.4);volumes.flush();
  const sphere=scene.children.find(m=>m.geometry.type==='SphereGeometry');
  const wall=scene.children.find(m=>m.geometry.type==='CylinderGeometry');
  assert.ok(sphere.visible&&wall.visible);
  assert.ok(wall.geometry.parameters.openEnded);
  assert.equal(wall.geometry.parameters.thetaLength,120*Math.PI/180);
  assert.equal(wall.geometry.parameters.thetaStart,-wall.geometry.parameters.thetaLength/2);
  const matrix=new THREE.Matrix4();wall.getMatrixAt(0,matrix);
  const forward=new THREE.Vector3(0,0,1).transformDirection(matrix);
  assert.ok(Math.abs(forward.x-1)<.0001&&Math.abs(forward.z)<.0001);
  assert.ok(matrix.elements[13]>2&&matrix.elements[13]<4);
  for(const mesh of scene.children){
    assert.equal(mesh.material.transparent,true);assert.equal(mesh.material.depthWrite,false);assert.equal(mesh.material.depthTest,true);
    assert.equal(mesh.castShadow,false);
  }
  volumes.begin();volumes.flush();assert.ok(scene.children.every(m=>!m.visible&&m.count===0));
  volumes.begin();for(let i=0;i<100;i++)volumes.add(defense,i,0,10,2.2,1.4);volumes.flush();
  assert.equal(scene.children.length,4);assert.equal(scene.children.reduce((sum,m)=>sum+m.count,0),200);
  volumes.dispose();assert.equal(scene.children.length,0);
});
