import * as THREE from '../../assets/third_party/three/three.bundle.js';
import {RELIEF_Y} from './relief-surface.js';

// Static cast-metal parts are merged into a single mesh in the terrain pass.
// Entry activity and the fire's pulse are still drawn on the simulation clock.
export function landmarkGeometry(model){
 const vertices=[],normals=[],colors=[],v=new THREE.Vector3(),n=new THREE.Vector3();
 const frame=new THREE.Matrix4(),normalFrame=new THREE.Matrix3(),up=new THREE.Vector3(0,1,0);
 const box=new THREE.BoxGeometry(1,1,1),drum=new THREE.CylinderGeometry(1,1,1,24);
 const socket=new THREE.CylinderGeometry(.82,1,1,12),tube=new THREE.CylinderGeometry(1,1,1,7);
 const gem=new THREE.OctahedronGeometry(1,1),ring=new THREE.TorusGeometry(1,.055,6,36);
 const alloy='#555565',edge='#aaa4a1',copper='#c18b67',carbon='#302e40',amber='#ffc580',pearl='#fff2bb';
 function part(shape,p,scale,tint,orient=new THREE.Quaternion()){
  frame.compose(new THREE.Vector3(...p),orient,new THREE.Vector3(...scale));normalFrame.getNormalMatrix(frame);
  const rgb=new THREE.Color(tint),src=shape.attributes.position,nor=shape.attributes.normal,idx=shape.index;
  for(let i=0;i<(idx?idx.count:src.count);i++){
   const j=idx?idx.getX(i):i;v.fromBufferAttribute(src,j).applyMatrix4(frame);n.fromBufferAttribute(nor,j).applyNormalMatrix(normalFrame);
   vertices.push(v.x,v.y,v.z);normals.push(n.x,n.y,n.z);colors.push(rgb.r,rgb.g,rgb.b);
  }
 }
 function bar(a,b,r,tint){
  const d=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),length=d.length();
  part(tube,a.map((v,i)=>(v+b[i])/2),[r,length,r],tint,new THREE.Quaternion().setFromUnitVectors(up,d.normalize()));
 }
 const horizontal=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2);
 const core=model.sites.find(s=>s.kind==='core');
 if(core){
  const {x,z}=core,y=core.h*RELIEF_Y,size=core.w/5;
  const at=(r,h,angle)=>[x+Math.cos(angle)*r*size,y+h*size,z+Math.sin(angle)*r*size];
  function center(shape,h,scale,tint,q){part(shape,at(0,h,0),scale.map(s=>s*size),tint,q);}
  center(socket,.14,[2.13,.38,2.13],carbon);center(drum,.36,[1.70,.24,1.70],alloy);
  center(ring,.5,[1.46,1.46,.9],copper,horizontal);center(socket,.55,[1.02,.39,1.02],carbon);
  center(ring,.78,[.87,.87,.52],amber,horizontal);center(gem,1.54,[.44,1.13,.44],amber);
  center(gem,1.66,[.29,1.22,.29],pearl);center(ring,1.38,[.69,.69,.65],copper,horizontal);
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3,p0=at(1.65,.21,a),p1=at(1.32,.88,a),p2=at(.95,1.86,a+.12);
   part(socket,p0,[.33*size,.42*size,.33*size],edge);
   bar(p0,p1,.20*size,alloy);bar(p1,p2,.14*size,copper);
   bar(at(1.28,.89,a),at(.90,1.78,a+.12),.043*size,pearl);
   const q=new THREE.Quaternion().setFromAxisAngle(up,-a);
   for(let j=0;j<3;j++)part(box,at(1.57,.49,a+.19+j*.087),[.36*size,.07*size,.07*size],carbon,q);
  }
 }
 for(const gate of model.terrain.entries||[]){
  const x=gate.x+.5,z=gate.z+.5,n=model.size;
  const dir=gate.z===0?[0,1]:gate.z===n-1?[0,-1]:gate.x===0?[1,0]:[-1,0];
  const y=model.heightAt(x,z)*RELIEF_Y,yaw=Math.atan2(dir[0],dir[1]),q=new THREE.Quaternion().setFromAxisAngle(up,yaw);
  const at=(w,h,d)=>[x+dir[1]*w+dir[0]*d,y+h,z-dir[0]*w+dir[1]*d];
  part(box,at(0,.06,-.1),[2.64,.15,1.63],carbon,q);
  for(let i=0;i<5;i++)part(box,at(0,.16,-.69+i*.27),[1.68,.08,.11],alloy,q);
  for(const s of [-1,1]){
   part(socket,at(s*1.13,.15,-.3),[.44,.39,.48],edge,q);
   bar(at(s*1.18,.26,-.4),at(s*1.31,1.59,-.62),.23,carbon);
   bar(at(s*1.31,1.59,-.62),at(s*.78,2.19,-.45),.18,copper);
   bar(at(s*1.11,.5,-.24),at(s*1.18,1.59,-.45),.055,amber);
   part(box,at(s*1.12,.22,.27),[.20,.12,.91],copper,q);
  }
 }
 for(const g of [box,drum,socket,tube,gem,ring])g.dispose();
 const out=new THREE.BufferGeometry();
 for(const [name,data] of [['position',vertices],['normal',normals],['color',colors]])out.setAttribute(name,new THREE.Float32BufferAttribute(data,3));
 return out;
}
