import * as THREE from '../../assets/third_party/three/three.bundle.js';

const TAU=Math.PI*2;
const BATCH_SIZE=64;

export function enemyDefense(enemy,time,reducedMotion=false){
  if(!(enemy.shield>0)||enemy.dead||enemy.hp<=0)return null;
  const impact=at=>Number.isFinite(at)&&time>=at&&!reducedMotion?Math.max(0,1-(time-at)/.23):0;
  return {arc:enemy.tactics?.guard?.arc||0,facing:enemy.facing||0,hit:impact(enemy.lastHitAt),block:impact(enemy.guardHitAt)};
}

function profile(span,height){
  const radius=span*.69,vertical=Math.max(span*.46,height*.66);
  return {radius,vertical,center:Math.max(height*.51,vertical*.93),wallHeight:Math.max(span*.72,height*1.22)};
}

const vertex=`
  attribute float impact;
  varying vec2 surfaceUV;
  varying vec3 surfaceNormal;
  varying float flash;
  void main(){
    mat3 basis=mat3(instanceMatrix);
    vec3 squares=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
    surfaceNormal=normalMatrix*basis*(normal/squares);
    surfaceUV=uv;flash=impact;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }`;

const fragment=`
  uniform float directional;
  varying vec2 surfaceUV;
  varying vec3 surfaceNormal;
  varying float flash;
  void main(){
    vec3 n=normalize(surfaceNormal);
    float rim=pow(1.-abs(n.z),1.65);
    float light=max(0.,dot(n,normalize(vec3(-.48,.64,.60))));
    float reflection=pow(light,7.);
    float glint=exp(-pow((n.x+.32+n.y*.26)/.105,2.))*smoothstep(.05,.55,n.y)*smoothstep(.12,.5,n.z);
    float lip=smoothstep(.94,1.,surfaceUV.y)+.48*(1.-smoothstep(0.,.07,surfaceUV.y));
    float ends=1.-smoothstep(.0,.035,min(surfaceUV.x,1.-surfaceUV.x));
    float trim=directional*max(lip,ends);
    float wallLight=directional*exp(-pow((surfaceUV.x-.23)/.12,2.))*(.4+.6*surfaceUV.y);
    vec3 body=mix(vec3(.28,.48,.49),vec3(.015,.33,.53),directional);
    vec3 highlight=mix(vec3(1.,.90,.66),vec3(.61,.95,1.),directional);
    float sheen=clamp(.10+.48*rim+.70*reflection+.64*glint+.66*trim+.48*wallLight+.4*flash,0.,1.);
    vec3 color=mix(body,highlight,sheen);
    float alpha=.038+.041*light+.16*rim+.18*reflection+.23*glint
               +directional*(.057+.06*light)+.24*trim+.15*wallLight+.13*flash;
    gl_FragColor=vec4(color,min(alpha,.58));
    #include <colorspace_fragment>
  }`;

// Batches share the terrain and model depth buffer. A sector is open at the
// sides and back, with its exact angular limits measured from world +Z.
export class DefenseVolumes {
  constructor(scene){this.scene=scene;this.batches=new Map();this.transform=new THREE.Object3D();}
  begin(){
    for(const group of this.batches.values())for(const mesh of group){mesh.count=0;mesh.visible=false;}
  }
  batch(arc){
    let group=this.batches.get(arc);
    if(!group){group=[];this.batches.set(arc,group);}
    const available=group.find(mesh=>mesh.count<BATCH_SIZE);
    if(available)return available;
    const angle=arc*Math.PI/180;
    const geometry=arc?new THREE.CylinderGeometry(1,1,1,24,1,true,-angle/2,angle):new THREE.SphereGeometry(1,28,16);
    geometry.setAttribute('impact',new THREE.InstancedBufferAttribute(new Float32Array(BATCH_SIZE),1).setUsage(THREE.DynamicDrawUsage));
    const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{directional:{value:arc?1:0}},
      transparent:true,depthTest:true,depthWrite:false,side:arc?THREE.DoubleSide:THREE.FrontSide,forceSinglePass:true,toneMapped:false});
    const mesh=new THREE.InstancedMesh(geometry,material,BATCH_SIZE);
    mesh.name=arc?'Directional shield':'Shield envelope';mesh.renderOrder=arc?4:3;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0;
    group.push(mesh);this.scene.add(mesh);return mesh;
  }
  submit(arc,x,y,z,radius,height,yaw,hit){
    const mesh=this.batch(arc),transform=this.transform,index=mesh.count++;
    transform.position.set(x,y,z);transform.rotation.y=yaw;transform.scale.set(radius,height,radius);
    transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix);
    mesh.geometry.attributes.impact.setX(index,hit);
  }
  add(defense,x,y,z,span,height){
    const s=profile(span,height);
    this.submit(0,x,y+s.center,z,s.radius,s.vertical,0,defense.hit);
    if(defense.arc)this.submit(defense.arc,x,y+.09+s.wallHeight/2,z,s.radius*1.10,s.wallHeight,defense.facing,defense.block);
  }
  flush(){
    for(const group of this.batches.values())for(const mesh of group)if(mesh.count){
      mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;mesh.geometry.attributes.impact.needsUpdate=true;
    }
  }
  dispose(){
    for(const group of this.batches.values())for(const mesh of group){
      this.scene.remove(mesh);mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
    }
    this.batches.clear();
  }
}

// The sprite renderer paints the far half before the chassis and the near
// half afterwards, inside its existing terrain occlusion mask.
export function paintSpriteDefense(field,defense,g,box,front){
  const ctx=field.ctx,scale=field.camera.scale,width=box.right-box.left,height=box.bottom-box.top;
  const x=(box.left+box.right)/2,y=(box.top+box.bottom)/2;
  const rx=Math.max(width*.60,height*.49),ry=Math.max(height*.63,rx*.87);
  if(front){
    ctx.save();
    ctx.translate(x,y);ctx.scale(rx,ry);
    const glass=ctx.createRadialGradient(-.32,-.47,.04,0,0,1);
    glass.addColorStop(0,'rgba(249,240,193,.34)');glass.addColorStop(.25,'rgba(225,233,203,.12)');
    glass.addColorStop(.70,'rgba(158,203,188,.045)');glass.addColorStop(.95,'rgba(217,226,184,.17)');
    glass.addColorStop(1,`rgba(244,225,178,${.25+.16*defense.hit})`);
    ctx.fillStyle=glass;ctx.beginPath();ctx.arc(0,0,1,0,TAU);ctx.fill();ctx.restore();
  }
  if(!defense.arc)return;
  const shape=profile(rx/scale/.69,height/scale),radius=shape.radius*1.10;
  const half=defense.arc*Math.PI/360,bottom=g.h+.09/.95,top=bottom+shape.wallHeight/.95;
  const at=(a,h)=>field.p(g.x+Math.sin(a)*radius,g.z+Math.cos(a)*radius,h);
  // Split at the two camera tangents so each curved surface is filled once.
  const start=defense.facing-half,end=defense.facing+half,cuts=[start,end];
  let tangent=field.camera.yaw+Math.PI/2;
  tangent+=Math.ceil((start-tangent)/Math.PI)*Math.PI;
  for(;tangent<end;tangent+=Math.PI)if(tangent>start)cuts.push(tangent);
  cuts.sort((a,b)=>a-b);
  for(let j=1;j<cuts.length;j++){
    const a=cuts[j-1],b=cuts[j],near=Math.cos((a+b)/2-field.camera.yaw)>=0;
    if(near!==front)continue;
    const count=Math.max(2,Math.ceil((b-a)*12)),upper=[],lower=[];
    for(let i=0;i<=count;i++){const angle=a+(b-a)*i/count;upper.push(at(angle,top));lower.push(at(angle,bottom));}
    const mid=Math.floor(count/2),glaze=ctx.createLinearGradient(0,upper[mid].y,0,lower[mid].y);
    glaze.addColorStop(0,`rgba(181,239,248,${.37+defense.block*.22})`);glaze.addColorStop(.28,'rgba(95,205,226,.16)');
    glaze.addColorStop(.75,'rgba(64,163,188,.10)');glaze.addColorStop(1,'rgba(139,218,227,.24)');
    ctx.fillStyle=glaze;ctx.beginPath();ctx.moveTo(upper[0].x,upper[0].y);
    for(const v of upper.slice(1))ctx.lineTo(v.x,v.y);
    for(let i=count;i>=0;i--)ctx.lineTo(lower[i].x,lower[i].y);
    ctx.closePath();ctx.fill();
  }
}
