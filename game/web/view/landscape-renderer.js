import * as THREE from '../../assets/third_party/three/three.bundle.js';
import {GLTFLoader} from '../../assets/third_party/three/addons/loaders/GLTFLoader.js';
import {EntityRenderer} from './entity-renderer.js';
import {createEntityLodGeometry} from './entity-geometry.js';
import {landmarkGeometry} from './field-landmarks.js';
import {BOULDER_MODEL,RELIEF_Y,ROCK_MAPS} from './relief-surface.js';

const vertex=`
attribute vec3 surfaceData;
varying vec3 world, landColor, landNormal, detail;
void main(){
 world=position; landColor=color; landNormal=normal; detail=surfaceData;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment=`
uniform sampler2D rock, relief;
uniform float hasScan, boardSize;
varying vec3 world, landColor, landNormal, detail;
void main(){
 vec3 N=normalize(landNormal);
 vec2 uv=world.xz*.094+vec2(.04,-.025)*world.y;
 vec2 angled=mat2(.8,.6,-.6,.8)*uv*2.35;
 vec3 photo=texture2D(rock,uv).rgb;
 float grain=dot(photo,vec3(.30,.52,.18))*.77+texture2D(rock,angled).r*.23;
 vec3 mapN=texture2D(relief,uv).xyz*2.-1.;
 vec3 T=normalize(vec3(N.y,-N.x,0.)),B=normalize(cross(T,N));
 vec3 reliefN=normalize(N+(T*mapN.x+B*mapN.y)*(.65-detail.x*.48)*hasScan);
 float incidence=dot(reliefN,normalize(vec3(-.78,.62,.38)));
 float light=smoothstep(-.38,.93,incidence)*detail.y;
 float fracture=.5+.5*sin(world.y*17.+world.x*.56-world.z*.34+grain*4.);
 vec3 tone=landColor*mix(vec3(.63,.68,.89),vec3(1.18,1.07,.92),light);
 tone*=mix(1.,clamp(.58+1.07*grain,.65,1.39),hasScan*(1.-detail.x*.62));
 float strata=abs(fract(world.y*2.7+world.x*.073+world.z*.10+grain*.59)-.5);
 tone*=1.-(1.-N.y)*(.10+.21*fracture+.38*(1.-smoothstep(.035,.15,strata)));
 tone=mix(tone,vec3(.145,.154,.235),detail.z*.50);
 // Fine inset survey marks describe the playing limit without a floating slab.
 float edge=min(min(world.x,world.z),min(boardSize-world.x,boardSize-world.z));
 float tick=step(.73,fract((abs(world.x-world.z))*.5));
 tone=mix(tone,vec3(.97,.72,.44),.44*tick*(1.-smoothstep(.025,.09,abs(edge-.08))));
 gl_FragColor=vec4(tone,1.);
}`;

function grassTuft(){
 const vertices=[];
 for(let i=0;i<8;i++){const a=i*2.399,x=Math.cos(a),z=Math.sin(a),h=.5+.5*(i%3)/2;
  vertices.push(x*.08-z*.055,0,z*.08+x*.055,x*.08+z*.055,0,z*.08-x*.055,x*.56+.15,h,z*.56);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return g;
}
function clusters(scene,geometry,material,items,tint){
 const mesh=new THREE.InstancedMesh(geometry,material,items.length),frame=new THREE.Object3D(),color=new THREE.Color();
 for(const [i,item] of items.entries()){
  const rock=item.shape!==undefined;
  frame.position.set(item.x,item.y*RELIEF_Y-(rock ? .16*item.s : .025),item.z);
  frame.rotation.set(rock ? .14*Math.cos(item.angle) : 0,item.angle,rock ? .1*Math.sin(item.angle) : 0);
  frame.scale.set(item.s*(rock ? .85+.2*item.shape : 1),item.s*(.82+.25*Math.sin(item.angle)**2),item.s);frame.updateMatrix();mesh.setMatrixAt(i,frame.matrix);
  color.setRGB(tint[0]/255,tint[1]/255,tint[2]/255,THREE.SRGBColorSpace).multiplyScalar((item.shade??1)*(.86+.23*Math.cos(item.angle)**2));mesh.setColorAt(i,color);
 }
 mesh.frustumCulled=false;scene.add(mesh);return mesh;
}

// Raised retaining lips, rail beds and conduit channels follow the actual
// rotated footprint. Each strip samples the newly graded ground underneath.
function foundationGeometry(model){
 const points=[],colors=[];
 function strip(path,width,rise,color){
  const rows=[];
  for(let i=0;i<path.length;i++){
   const [x,z]=path[i],from=path[Math.max(0,i-1)],to=path[Math.min(path.length-1,i+1)];
   const dx=to[0]-from[0],dz=to[1]-from[1],len=Math.hypot(dx,dz)||1,ox=-dz/len*width/2,oz=dx/len*width/2;
   rows.push([[-1,0],[-.55,rise],[.55,rise],[1,0]].map(([s,h])=>[x+s*ox,model.heightAt(x+s*ox,z+s*oz)*RELIEF_Y+.022+h,z+s*oz]));
  }
  for(let i=1;i<rows.length;i++)for(let j=0;j<3;j++){
   const a=rows[i-1],b=rows[i];points.push(...a[j],...a[j+1],...b[j],...b[j],...a[j+1],...b[j+1]);
   for(let k=0;k<6;k++)colors.push(color.r,color.g,color.b);
  }
 }
 for(const track of model.tracks)strip(track.path,track.width,track.rise,new THREE.Color(track.color));
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}

export class LandscapeRenderer extends EntityRenderer{
 constructor(options){
  super(options);
  this.landScene=new THREE.Scene();
  this.landScene.add(new THREE.HemisphereLight(0xe0dff8,0x5d4554,1.75));
  const sun=new THREE.DirectionalLight(0xffe0a8,2.4);sun.position.set(-9,8,4);this.landScene.add(sun);
  this.stoneMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93});
  this.grassMaterial=new THREE.MeshLambertMaterial({side:THREE.DoubleSide});
  this.padMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:.27,side:THREE.DoubleSide});
  this.reliefMaterial=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,vertexColors:true,
   uniforms:{rock:{value:null},relief:{value:null},hasScan:{value:0},boardSize:{value:41}}});
  this.tuft=grassTuft();this.dressing=[];
  this.paintVersion=0;this.scanCount=0;
  const loader=new THREE.TextureLoader();
  for(const [name,url] of Object.entries(ROCK_MAPS)){
   const texture=loader.load(url,()=>{if(this.disposed)return;if(++this.scanCount===2){this.reliefMaterial.uniforms.hasScan.value=1;this.paintVersion++;}},undefined,()=>this.onError('地貌纹理读取失败 '+url));
   texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());
   this.reliefMaterial.uniforms[name==='diffuse'?'rock':'relief'].value=texture;
  }
  new GLTFLoader().load(BOULDER_MODEL,file=>{
   const mesh=file.scene.getObjectByProperty('isMesh',true);mesh.material.dispose();
   if(this.disposed){mesh.geometry.dispose();return;}
   this.rockShape=mesh.geometry;
   this.gravelShape=createEntityLodGeometry(mesh.geometry,{cellRatio:.40}).geometry;
   if(this.landModel)this.placeRocks(this.landModel);
   this.paintVersion++;
  },undefined,()=>this.onError('岩块模型读取失败 '+BOULDER_MODEL));
 }
 placeRocks(model){
  if(!this.rockShape)return;
  const outcrops=[],gravel=[];
  for(const rock of model.rocks)(rock.s>.52&&rock.shade>.84?outcrops:gravel).push(rock);
  for(const [shape,group] of [[this.rockShape,outcrops],[this.gravelShape,gravel]])
   this.dressing.push(clusters(this.landScene,shape,this.stoneMaterial,group,[236,226,228]));
 }
 begin(camera,terrain,width,height,model=null){this.reliefInput=model;super.begin(camera,terrain,width,height);}
 syncTerrain(terrain){
  if(!terrain||!this.reliefInput){super.syncTerrain(terrain);return;}
  this.depthMesh.visible=true;
  const model=this.reliefInput;
  if(this.landModel===model&&this.depthMesh.geometry===this.landMesh.geometry)return;
  this.landModel=model;this.terrain=terrain;this.terrainRevision=terrain.revision;this.shadowStamp=null;
  this.depthMesh.geometry.dispose();const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(model.position,3));g.setAttribute('normal',new THREE.BufferAttribute(model.normal,3));
  g.setAttribute('color',new THREE.BufferAttribute(model.color,3,true));g.setAttribute('surfaceData',new THREE.BufferAttribute(model.surfaceData,3,true));
  g.setIndex(new THREE.BufferAttribute(model.index,1));g.computeBoundingSphere();this.depthMesh.geometry=g;
  if(this.landMesh)this.landMesh.geometry=g;else{this.landMesh=new THREE.Mesh(g,this.reliefMaterial);this.landMesh.frustumCulled=false;this.landScene.add(this.landMesh);}
  this.reliefMaterial.uniforms.boardSize.value=model.size;
  for(const mesh of this.dressing){this.landScene.remove(mesh);if(mesh.isInstancedMesh)mesh.dispose();else mesh.geometry.dispose();}
  const palette=model.palette;
  this.dressing=[];this.placeRocks(model);
  this.dressing.push(clusters(this.landScene,this.tuft,this.grassMaterial,model.grass,palette.sand));
  const bases=new THREE.Mesh(foundationGeometry(model),this.padMaterial);this.landScene.add(bases);this.dressing.push(bases);
  const equipment=new THREE.Mesh(landmarkGeometry(model),this.padMaterial);this.landScene.add(equipment);this.dressing.push(equipment);
 }
 paintLandscape(ctx,width,height,model){
  if(!this.ready||!this.landMesh||this.landModel!==model)return false;
  this.renderer.render(this.landScene,this.camera);
  ctx.drawImage(this.canvas,0,0,width,height);return true;
 }
 destroy(){
  if(this.disposed)return;
  for(const mesh of this.dressing){if(mesh.isInstancedMesh)mesh.dispose();else mesh.geometry.dispose();}
  this.rockShape?.dispose();this.gravelShape?.dispose();this.tuft.dispose();
  for(const name of ['rock','relief'])this.reliefMaterial.uniforms[name].value.dispose();
  for(const material of [this.reliefMaterial,this.padMaterial,this.stoneMaterial,this.grassMaterial])material.dispose();
  this.landScene.clear();super.destroy();
 }
}
