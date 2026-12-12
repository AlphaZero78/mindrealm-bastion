import * as Rules from '../core/rules.js';
import {paintTerrainSurvey,paintRampArrow} from './terrain-survey.js';
import {enemies} from '../core/content.js';
import {enemyCastName} from '../core/enemy-expansion.js';
import {normalizeResolution,resolveRenderResolution} from './display-settings.js';
import {ENTITY_ART} from './entity-art.js';
import {EntityMotion} from './entity-motion.js';
import {enemyDefense,paintSpriteDefense} from './defense-volumes.js';
import {LandscapeRenderer} from './landscape-renderer.js';
import {createRelief,foundationKey,RELIEF_STEP} from './relief-surface.js';

const TAU=Math.PI*2, TILT=55*Math.PI/180, S=Math.sin(TILT), C=Math.cos(TILT), HEIGHT=.95;
const COLORS={mint:'#9ad9ff',coral:'#ff806c',gold:'#ffd08d',ink:'#17182d',ivory:'#fff0df'};
// Clockwise from north, matching the authored ramp orientations.
const TILE_EDGES=[[0,-1,0,1],[1,0,1,2],[0,1,2,3],[-1,0,3,0]];
const CORNERS=[[0,0],[1,0],[1,1],[0,1]];
const CLIFF=['#655773','#393a59','#93765f','#52506a'];
const GATE_NORMAL={north:[0,1],top:[0,1],east:[-1,0],right:[-1,0],south:[0,-1],bottom:[0,-1],west:[1,0],left:[1,0]};
const CORE_UPPER=['#ffd58f','#eb9456','#fff5cb','#f7bc74'];
const CORE_LOWER=['#864b42','#b36446','#d99058','#9b5546'];
const TOWERS=['anchor_bulwark','phase_blade','boundary_riveter','resonance_guard','pulse_array','focus_rail','arc_mortar','drone_loom','bandwidth_relay','memory_mechanic','frequency_choir','resistance_beacon'];
const ENEMIES=Object.keys(enemies);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function containsPoint(points,p){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
export function wrapAngle(a){return (a%TAU+TAU)%TAU;}
// Geometry and input use CSS pixels. Only the backing store uses device pixels;
// the cap keeps large/high-DPI displays from multiplying terrain fill work.
export function renderResolution(width,height,dpr=1){const {resolution,...size}=resolveRenderResolution({cssWidth:width,cssHeight:height,windowWidth:width,windowHeight:height,dpr,resolution:'auto'});return size;}
export function rangeBoundary(cells){const occupied=new Set(cells.map(c=>`${c.x},${c.z}`)),edges=[];for(const c of cells)for(const [dx,dz,a,b]of [[0,-1,[0,0],[1,0]],[1,0,[1,0],[1,1]],[0,1,[1,1],[0,1]],[-1,0,[0,1],[0,0]]])if(!occupied.has(`${c.x+dx},${c.z+dz}`))edges.push({x:c.x,z:c.z,a,b});return edges;}
export function worldToScreen(x,z,h,camera){const dx=x-camera.x,dz=z-camera.z,c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);return {x:camera.width/2+(dx*c-dz*s)*camera.scale,y:camera.height/2+((dx*s+dz*c)*S-h*HEIGHT*C)*camera.scale};}
export function screenToGround(x,y,h,camera){const u=(x-camera.width/2)/camera.scale,v=((y-camera.height/2)/camera.scale+h*HEIGHT*C)/S,c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);return {x:camera.x+u*c+v*s,z:camera.z-u*s+v*c};}
export function panScreen(camera,dx,dy){const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw),u=dx/camera.scale,v=dy/(camera.scale*S);camera.x+=u*c+v*s;camera.z+=-u*s+v*c;return camera;}
// The authored front faces world +Z. The atlas and world use the same 55° view.
export function directionFrame(dx,dz,yaw,bearing=0){return Math.round(wrapAngle(Math.atan2(dx,dz)-yaw+bearing)/TAU*8)%8;}
export function cameraStep(camera,keys,dt){const delta=clamp(dt,0,.05),dx=(keys.has('d')?1:0)-(keys.has('a')?1:0),dy=(keys.has('s')?1:0)-(keys.has('w')?1:0),turn=(keys.has('e')?1:0)-(keys.has('q')?1:0);camera.yaw=wrapAngle(camera.yaw+turn*Math.PI/2*delta);if(dx||dy)panScreen(camera,dx*150*delta,dy*150*delta);return !!(dx||dy||turn);}
function polygon(ctx,points,fill,stroke,width=1){ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}}
function line(ctx,points,color,width=1){if(!points.length)return;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function makeCanvas(){return document.createElement('canvas');}

/** A presentation-only orthographic battlefield. All game verdicts come from Rules. */
export class Battlefield{
  constructor(canvas,{onCell=()=>{},onHover=()=>{},onEnemyHover=()=>{},onAreaPreview=()=>{},onArea=()=>{},onCancel=()=>{},onError=()=>{}}={}){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.callbacks={onCell,onHover,onEnemyHover,onAreaPreview,onArea,onCancel,onError};
    this.hoveredEnemy=null;this.hoveredEnemyPhase=0;this.hoveredEnemyMarked=false;this.hoveredGuard=false;
    this.camera={x:20,z:21,yaw:Math.PI/4,scale:8,width:640,height:400};this.zoomLevel=1;this.state=null;this.selection={};this.pointer=null;this.hover=null;this.keys=new Set();this.effects=[];this.images=new Map();this.errors=[];this.lastTime=0;this.dirty=true;this.cache=makeCanvas();this.tiles=[];this.tileBuckets=new Map();this.paths=[];this.range=[];this.rangeKey='';this.listeners=[];this.isDragging=false;this.interactive=false;this.encounter=null;this.pathTerrain=null;this.pathRevision=-1;
    this.worldLabels=[];this.entityBoxes=[];this.rangeBlocked=[];this.rangeEdges=[];this.rangeBlockedEdges=[];this.resolution='auto';this.pointerClient=null;this.entityMotion=new EntityMotion();this.entityFrames=[];
    canvas.tabIndex=0;canvas.setAttribute('aria-label',"战场。右键拖动或 WASD 平移，Q/E 旋转，滚轮缩放，F 回到火种，右键单击取消。");canvas.style.touchAction='none';canvas.style.imageRendering='auto';
    this.realtime=null;this.reliefCache=new WeakMap();this.overlays=[];this.interpolation=1;this.deathImages=new Map();
    if(typeof HTMLCanvasElement!=='undefined'&&canvas instanceof HTMLCanvasElement){try{this.realtime=new LandscapeRenderer({onError:message=>this.reportError(message)});}catch(error){this.accelerationFallback=error.message;}}
    for(const id of [...TOWERS,...ENEMIES]){const art=ENTITY_ART[id],img=new Image();img.onload=()=>{if(img.naturalWidth!==art.cell*art.directions||img.naturalHeight!==art.cell*art.rows)this.reportError(`动作图集尺寸错误：${id}`);};img.onerror=()=>this.reportError(`动作素材加载失败：${id}`);img.src=art.animationPath;this.images.set(id,img);
      if(art.deathPath){const dead=new Image();dead.onload=()=>{if(dead.naturalWidth!==art.cell*art.directions||dead.naturalHeight!==art.cell*art.deathRows*art.variants.length)this.reportError(`死亡图集尺寸错误：${id}`);};dead.onerror=()=>this.reportError(`死亡素材加载失败：${id}`);dead.src=art.deathPath;this.deathImages.set(id,dead);}
    }
    const bind=(target,type,fn,options)=>{target.addEventListener(type,fn,options);this.listeners.push(()=>target.removeEventListener(type,fn,options));};
    bind(canvas,'pointermove',e=>{if(!this.interactive)return;const p=this.pointerPosition(e);if(this.drag&&!this.areaDrag){if(this.isDragging||Math.hypot(p.x-this.drag.x,p.y-this.drag.y)>5){panScreen(this.camera,this.drag.x-p.x,this.drag.y-p.y);this.drag=p;this.dirty=true;this.isDragging=true;canvas.style.cursor='grabbing';}}this.pointer=p;this.updateHover();if(this.areaDrag){canvas.style.cursor='crosshair';this.callbacks.onAreaPreview(this.hover?{...this.areaDrag,x2:this.hover.x,z2:this.hover.z}:null);}});
    bind(canvas,'pointerdown',e=>{if(!this.interactive||![0,1,2].includes(e.button))return;this.cameraTravel=null;if(this.drag)this.cancelPointer();canvas.focus({preventScroll:true});const p=this.pointerPosition(e);e.preventDefault();this.drag=p;this.dragPointer=e.pointerId;this.dragButton=e.button;this.isDragging=false;this.pointer=p;this.updateHover();if(e.button===0&&this.selection.terrainTool&&this.selection.brush==='box'&&this.hover){this.areaDrag={...this.hover};this.callbacks.onAreaPreview({...this.areaDrag,x2:this.hover.x,z2:this.hover.z});}canvas.setPointerCapture(e.pointerId);});
    bind(canvas,'pointerup',e=>{if(!this.drag||e.pointerId!==this.dragPointer)return;const area=this.areaDrag,moved=this.isDragging,right=this.dragButton===2,click=this.dragButton===0&&!moved;this.drag=null;this.areaDrag=null;this.dragButton=null;this.isDragging=false;canvas.style.cursor='';if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);this.pointer=this.pointerPosition(e);this.updateHover();if(right){this.contextSuppressUntil=performance.now()+300;if(!moved)this.callbacks.onCancel();}else if(area){this.callbacks.onAreaPreview(null);if(this.hover)this.callbacks.onArea({...area,x2:this.hover.x,z2:this.hover.z});}else if(click&&this.hover)this.callbacks.onCell({...this.hover});});
    bind(canvas,'pointercancel',()=>{this.cancelPointer();this.clearHover();});
    bind(canvas,'pointerleave',()=>{if(!this.drag)this.clearHover();});
    bind(canvas,'contextmenu',e=>{if(!this.interactive)return;e.preventDefault();if(this.dragButton===2||performance.now()<(this.contextSuppressUntil||0))return;this.cancelPointer();this.callbacks.onCancel();});
    bind(canvas,'wheel',e=>{if(!this.interactive)return;e.preventDefault();const unit=e.deltaMode===1?16:e.deltaMode===2?this.camera.height:1;this.changeZoom(Math.exp(-e.deltaY*unit*.0012),this.pointerPosition(e),true);},{passive:false});
    bind(window,'keydown',e=>{if(!this.interactive||e.ctrlKey||e.altKey||e.metaKey||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||e.target?.isContentEditable)return;if(!this.canvas.isConnected||this.canvas.clientWidth===0)return;const key=e.key.toLowerCase();if(['w','a','s','d','q','e'].includes(key)){this.keys.add(key);e.preventDefault();}if(key==='f'&&!e.repeat){this.focus(true);e.preventDefault();}});
    bind(window,'keyup',e=>this.keys.delete(e.key.toLowerCase()));bind(window,'blur',()=>{this.cameraTravel=null;this.keys.clear();this.cancelPointer();});
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);this.resize();
  }
  reportError(message){this.errors.push(message);this.callbacks.onError(message);}
  cancelPointer(){const hadArea=!!this.areaDrag;this.drag=null;this.areaDrag=null;this.dragButton=null;this.isDragging=false;this.canvas.style.cursor='';if(this.dragPointer!=null&&this.canvas.hasPointerCapture(this.dragPointer))this.canvas.releasePointerCapture(this.dragPointer);this.dragPointer=null;if(hadArea)this.callbacks.onAreaPreview(null);}
  clearHover(){
    const hadCell=!!this.hover;
    this.pointer=null;this.pointerClient=null;this.hover=null;this.rangeKey='';
    if(this.hoveredEnemy)this.updateHoveredEnemy();
    if(hadCell)this.callbacks.onHover(null);
  }
  pointerPosition(e){const r=this.canvas.getBoundingClientRect();this.pointerClient={x:e.clientX,y:e.clientY};return {x:(e.clientX-r.left)*this.camera.width/r.width,y:(e.clientY-r.top)*this.camera.height/r.height};}
  setResolution(preset){this.resolution=normalizeResolution(preset);return this.resize();}
  resize({force=false}={}){const r=this.canvas.getBoundingClientRect();if(r.width<1||r.height<1)return false;const resolution=resolveRenderResolution({cssWidth:r.width,cssHeight:r.height,windowWidth:window.innerWidth||r.width,windowHeight:window.innerHeight||r.height,dpr:window.devicePixelRatio||1,resolution:this.resolution}),geometryChanged=this.camera.width!==resolution.width||this.camera.height!==resolution.height,bufferChanged=this.canvas.width!==resolution.pixelWidth||this.canvas.height!==resolution.pixelHeight||this.cache.width!==resolution.pixelWidth||this.cache.height!==resolution.pixelHeight;
    // Assigning either canvas dimension clears its pixels and context, even when
    // the value is unchanged. UI refreshes must leave the current frame intact.
    if(!geometryChanged&&!bufferChanged&&!force)return false;
    this.bufferGeneration=(this.bufferGeneration||0)+1;
    if(this.canvas.width!==resolution.pixelWidth)this.canvas.width=resolution.pixelWidth;if(this.canvas.height!==resolution.pixelHeight)this.canvas.height=resolution.pixelHeight;if(this.cache.width!==resolution.pixelWidth)this.cache.width=resolution.pixelWidth;if(this.cache.height!==resolution.pixelHeight)this.cache.height=resolution.pixelHeight;
    this.camera.width=resolution.width;this.camera.height=resolution.height;this.ctx.setTransform(this.canvas.width/this.camera.width,0,0,this.canvas.height/this.camera.height,0,0);this.ctx.imageSmoothingEnabled=false;this.updateScale();this.dirty=true;
    if(geometryChanged&&this.pointerClient){const point={x:(this.pointerClient.x-r.left)*this.camera.width/r.width,y:(this.pointerClient.y-r.top)*this.camera.height/r.height};if(this.pointer)this.pointer=point;if(this.drag)this.drag={...point};}this.updateHover();return true;}
  updateScale(){const n=this.state?.terrain?.size||41;this.camera.scale=Math.min(this.camera.width/(n*1.52),this.camera.height/(n*1.3))*this.zoomLevel;}
  setState(state){const changed=this.state!==state;this.state=state;this.placementSites=null;this.dirty=true;this.rangeKey='';if(changed){this.cameraTravel=null;this.effects=[];this.encounter=null;this.entityMotion.reset();this.entityFrames=[];this.interpolation=1;}this.updateScale();if(!state)this.paths=[];}
  setInterpolation(value){this.interpolation=clamp(value,0,1);}
  setEncounter(encounter){this.encounter=encounter||null;this.entranceRects=[];}
  setInteractive(value){this.interactive=!!value;if(!this.interactive){this.cameraTravel=null;this.keys.clear();this.cancelPointer();this.clearHover();}this.canvas.tabIndex=this.interactive?0:-1;}
  setSelection(selection={}){
    if(this.selection.terrainTool!==selection.terrainTool){this.cancelPointer();this.dirty=true;}
    if(selection.unit||this.selection.unit)this.dirty=true;
    this.selection=selection;this.rangeKey='';this.updatePlacementGuide();
    this.updateHover();
  }
  updatePlacementGuide(){
    const {unit,terrainTool,practice}=this.selection;
    this.placementSites=unit&&!practice&&!terrainTool&&this.state?.phase==='prep'?Rules.placementGuide(this.state,unit):null;
    this.guideRevision=this.state?.terrain?.revision;
  }
  cameraPose(){const {x,z,yaw}=this.camera;return {x,z,yaw,zoom:this.zoomLevel};}
  paintCamera({x,z,yaw,zoom}){Object.assign(this.camera,{x,z,yaw:wrapAngle(yaw)});this.zoomLevel=zoom;this.updateScale();this.dirty=true;this.updateHover();}
  aimCamera(end,smooth,ms){
    const start=this.cameraPose(),turn=wrapAngle(end.yaw-start.yaw+Math.PI)-Math.PI;
    this.cameraTravel=null;
    if(!smooth||!this.interactive||this.selection.reducedMotion||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){this.paintCamera(end);return;}
    if(Math.abs(turn)+Math.abs(end.zoom-start.zoom)+Math.abs(end.x-start.x)+Math.abs(end.z-start.z)<.00001)return;
    this.cameraTravel={start,end,turn,at:performance.now(),ms};
  }
  advanceCamera(time){
    const travel=this.cameraTravel;if(!travel)return false;
    const {start,end,turn,at,ms}=travel,t=clamp((time-at)/ms,0,1);
    if(t===1||this.selection.reducedMotion||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){this.cameraTravel=null;this.paintCamera(end);return true;}
    const u=t*t*(3-2*t);
    // Interpolate inverse scale so the ground point under the wheel stays
    // under exactly the same pixel through every intermediate projection.
    this.paintCamera({x:start.x+(end.x-start.x)*u,z:start.z+(end.z-start.z)*u,yaw:start.yaw+turn*u,zoom:1/((1-u)/start.zoom+u/end.zoom)});
    return true;
  }
  rotate(delta,smooth=false){if(!Number.isFinite(delta))return;const pose=smooth&&this.cameraTravel?this.cameraTravel.end:this.cameraPose();this.aimCamera({...pose,yaw:wrapAngle(pose.yaw+delta)},smooth,245);}
  changeZoom(factor,point={x:this.camera.width/2,y:this.camera.height/2},smooth=false){
    if(!Number.isFinite(factor)||factor<=0)return;
    const pose=this.cameraPose(),zoom=clamp((smooth&&this.cameraTravel?this.cameraTravel.end.zoom:pose.zoom)*factor,.62,3.3);
    const before=screenToGround(point.x,point.y,0,this.camera),after=screenToGround(point.x,point.y,0,{...this.camera,scale:this.camera.scale*zoom/pose.zoom});
    this.aimCamera({...pose,x:pose.x+before.x-after.x,z:pose.z+before.z-after.z,zoom},smooth,185);
  }
  zoom(direction,smooth=false){this.changeZoom(direction==='in'?1.2:direction==='out'?1/1.2:1,undefined,smooth);}
  focus(smooth=false){const core=this.state?Rules.coreOf(this.state):null;this.aimCamera({...this.cameraPose(),x:(core?.x??20)+.5,z:(core?.z??24)+.5,zoom:1.1},smooth,295);}
  frameBoard(){const center=(this.state?.terrain.size||41)/2;this.aimCamera({...this.cameraPose(),x:center,z:center,zoom:1},false,0);}
  project(x,z,h=0){const p=worldToScreen(x,z,h,this.camera),r=this.canvas.getBoundingClientRect();return {x:p.x*r.width/this.camera.width,y:p.y*r.height/this.camera.height};}
  p(x,z,h=0){const camera=this.camera;if(this.projectionYaw!==camera.yaw){this.projectionYaw=camera.yaw;this.projectionCos=Math.cos(camera.yaw);this.projectionSin=Math.sin(camera.yaw);}const dx=x-camera.x,dz=z-camera.z,c=this.projectionCos,s=this.projectionSin;return {x:camera.width/2+(dx*c-dz*s)*camera.scale,y:camera.height/2+((dx*s+dz*c)*S-h*HEIGHT*C)*camera.scale};}
  heightAt(x,z){return this.state?Rules.cellAt(this.state,x,z)?.h||0:0;}
  reliefFor(state){
    const key=foundationKey(state.units),terrain=state.terrain,revision=terrain.revision??state.terrainRevision??0,old=this.reliefCache.get(terrain);
    if(old&&old.revision===revision&&old.key===key&&old.act===state.act&&old.seed===state.seed)return old.model;
    const model=createRelief(state);this.reliefCache.set(terrain,{revision,key,act:state.act,seed:state.seed,model});return model;
  }
  groundPoint(x,z,model=this.relief){return this.p(x,z,model?model.heightAt(x,z):this.heightAt(Math.floor(x),Math.floor(z)));}
  updateHover(){
    if(!this.pointer||!this.state)return;
    // Cast through the visible mesh in world space. A proposed edit must
    // still pick the original surface. Steep cut faces cannot select a rear cell.
    const model=this.reliefFor(this.state),cam=this.camera,start=screenToGround(this.pointer.x,this.pointer.y,0,cam);
    const dx=Math.sin(cam.yaw)*HEIGHT*C/S,dz=Math.cos(cam.yaw)*HEIGHT*C/S;
    const clearance=h=>h-model.heightAt(start.x+dx*h,start.z+dz*h);
    let best=null,above=9;
    for(let h=8.8;h>=-2;h-=.2){
      if(clearance(h)>0){above=h;continue;}
      let low=h,high=above;
      for(let i=0;i<7;i++){const mid=(low+high)/2;if(clearance(mid)>0)high=mid;else low=mid;}
      const x=start.x+dx*high,z=start.z+dz*high;
      if(x>=0&&z>=0&&x<model.size&&z<model.size){
        const gradient=Math.hypot(model.heightAt(x+.04,z)-model.heightAt(x-.04,z),model.heightAt(x,z+.04)-model.heightAt(x,z-.04))/.08;
        if(gradient<2.65){
          best={x:Math.floor(x),z:Math.floor(z)};
          if(this.selection.terrainTool==='ramp'&&this.selection.brush==='single'){
            const fx=x-best.x-.5,fz=z-best.z-.5;
            best.rampSide=Math.max(Math.abs(fx),Math.abs(fz))<.17?-1:Math.abs(fx)>Math.abs(fz)?(fx>0?1:3):(fz>0?2:0);
          }
        }
      }break;
    }
    if(best?.x!==this.hover?.x||best?.z!==this.hover?.z||best?.rampSide!==this.hover?.rampSide){this.hover=best;this.rangeKey='';this.callbacks.onHover(best?{...best}:null);}
  }
  depth(x,z){return x*Math.sin(this.camera.yaw)+z*Math.cos(this.camera.yaw);}
  quad(x,z,w,d,h){return [this.p(x,z,h),this.p(x+w,z,h),this.p(x+w,z+d,h),this.p(x,z+d,h)];}
  terrainPreviewState(){
    const preview=this.selection.terrainTool?this.selection.preview:null;
    if(!preview?.ok||!preview.cells?.length)return this.state;
    const cache=this.terrainPreviewCache,revision=this.state.terrain.revision;
    if(cache?.state===this.state&&cache.preview===preview&&cache.revision===revision)return cache.source;
    const terrain={...this.state.terrain,cells:this.state.terrain.cells.slice()};
    for(const cell of preview.cells)if(cell.after)terrain.cells[cell.z*terrain.size+cell.x]=cell.after;
    const source={...this.state,terrain};this.terrainPreviewCache={state:this.state,preview,revision,source};return source;
  }
  surfaceHeight(x,z){return Rules.cellAt(this.surfaceState||this.state,x,z)?.h||0;}
  groundMasks(source=this.surfaceState||this.state){
    const width=this.canvas.width,height=this.canvas.height,old=this.groundMaskCache;
    if(old?.source===source&&old.tiles===this.tiles&&old.width===width&&old.height===height)return old.masks;
    if(old)for(const surface of old.masks.values())surface.width=surface.height=0;
    const tiles=source===(this.surfaceState||this.state)?this.tiles:this.projectTerrain(source),masks=new Map(),rx=width/this.camera.width,ry=height/this.camera.height;
    for(const receiver of new Set(tiles.map(t=>t.h))){const canvas=makeCanvas();canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');ctx.setTransform(rx,0,0,ry,0,0);
      for(const tile of tiles){if(tile.box.right<0||tile.box.left>this.camera.width||tile.box.bottom<0||tile.box.top>this.camera.height)continue;ctx.globalCompositeOperation='destination-out';for(const side of tile.sides)polygon(ctx,side.p,'#000',null);ctx.globalCompositeOperation=tile.h===receiver?'source-over':'destination-out';polygon(ctx,tile.q,'#000',null);}masks.set(receiver,canvas);
    }
    this.groundMaskCache={source,tiles:this.tiles,width,height,masks};return masks;
  }
  drawGroundGroups(groups,destination=this.ctx,source=this.surfaceState||this.state){
    if(!groups.size)return;
    const masks=this.groundMasks(source),surface=this.groundPaint||=makeCanvas(),width=this.canvas.width,height=this.canvas.height;
    if(surface.width!==width)surface.width=width;if(surface.height!==height)surface.height=height;
    const paint=surface.getContext('2d'),rx=width/this.camera.width,ry=height/this.camera.height;
    for(const [h,draw]of groups){const mask=masks.get(h);if(!mask)continue;paint.setTransform(1,0,0,1,0,0);paint.clearRect(0,0,width,height);paint.save();paint.setTransform(rx,0,0,ry,0,0);draw(paint);paint.setTransform(1,0,0,1,0,0);paint.globalCompositeOperation='destination-in';paint.drawImage(mask,0,0);paint.restore();destination.drawImage(surface,0,0,this.camera.width,this.camera.height);}
  }
  cellOutline(x,z,model=this.relief){
    const {size,cells}=model.terrain,h=cells[z*size+x].h;
    const inset=(nx,nz)=>nx>=0&&nz>=0&&nx<size&&nz<size&&Math.abs(cells[nz*size+nx].h-h)>1?.25:0;
    const l=x+inset(x-1,z),r=x+1-inset(x+1,z),t=z+inset(x,z-1),b=z+1-inset(x,z+1);
    const corners=[[l,t],[r,t],[r,b],[l,b]],points=[];
    for(let edge=0;edge<4;edge++){
      const a=corners[edge],v=corners[(edge+1)%4];
      for(let j=0;j<RELIEF_STEP;j++)points.push(this.groundPoint(a[0]+(v[0]-a[0])*j/RELIEF_STEP,a[1]+(v[1]-a[1])*j/RELIEF_STEP,model));
    }return points;
  }
  projectTerrain(state=this.state,model=this.reliefFor(state)){
    const {size,cells}=state.terrain,tiles=[],c=Math.cos(this.camera.yaw),s=Math.sin(this.camera.yaw);
    for(let z=0;z<size;z++)for(let x=0;x<size;x++){
      const cell=cells[z*size+x],h=cell.h,q=this.cellOutline(x,z,model),sides=[];
      for(let edge=0;edge<4;edge++){
        const [dx,dz]=TILE_EDGES[edge],nx=x+dx,nz=z+dz;
        if(dx*s+dz*c<=.001||nx<0||nz<0||nx>=size||nz>=size)continue;
        const nh=cells[nz*size+nx].h;if(h-nh<=1)continue;
        const cx=x+.5+dx*.5,cz=z+.5+dz*.5;
        const side=(along,offset)=>this.groundPoint(cx+dz*along+dx*offset,cz-dx*along+dz*offset,model);
        sides.push({p:[side(-.5,-.25),side(.5,-.25),side(.5,.25),side(-.5,.25)],fill:CLIFF[edge],bottom:nh});
      }
      const box={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
      for(const face of [q,...sides.map(side=>side.p)])for(const p of face){box.left=Math.min(box.left,p.x);box.right=Math.max(box.right,p.x);box.top=Math.min(box.top,p.y);box.bottom=Math.max(box.bottom,p.y);}
      tiles.push({x,z,h,q,sides,ramp:cell.ramp,protected:cell.protected,depth:(x+.5)*s+(z+.5)*c,box});
    }
    return tiles.sort((a,b)=>a.depth-b.depth);
  }
  buildTerrain(state=this.state,model=state&&this.reliefFor(state)){
    if(!state)return;
    const ctx=this.cache.getContext('2d');ctx.setTransform(this.cache.width/this.camera.width,0,0,this.cache.height/this.camera.height,0,0);
    this.paintBackdrop(ctx);ctx.imageSmoothingEnabled=true;this.surfaceState=state;this.relief=model;
    this.tiles=this.projectTerrain(state,model);this.pickingTiles=state===this.state?this.tiles:this.projectTerrain(this.state);
    this.tileBuckets.clear();this.tileGrid=new Array(model.size**2);
    if(this.selection.unit&&(!this.placementSites||state.terrain.revision!==this.guideRevision))this.updatePlacementGuide();
    const painted=this.realtime?.paintLandscape?.(ctx,this.camera.width,this.camera.height,model);
    if(!painted)this.drawOuterRelief(ctx,model);
    for(const t of this.tiles){
      this.tileGrid[t.z*model.size+t.x]=t;
      const b=t.box;if(b.right<0||b.left>this.camera.width||b.bottom<0||b.top>this.camera.height)continue;
      if(!painted)this.drawTile(ctx,t);
      if(this.selection.unit&&!this.selection.terrainTool)this.paintDeploymentTile(ctx,t);
      if(t.ramp!=null&&t.ramp!==false&&t.ramp!==-1)this.drawRamp(ctx,t);
      for(let bx=Math.floor(b.left/48);bx<=Math.floor(b.right/48);bx++)for(let by=Math.floor(b.top/48);by<=Math.floor(b.bottom/48);by++){
        const key=bx+':'+by;if(!this.tileBuckets.has(key))this.tileBuckets.set(key,[]);this.tileBuckets.get(key).push(t);
      }
    }
    if(!painted){
      for(const track of model.tracks)line(ctx,track.path.map(([x,z])=>this.groundPoint(x,z)),track.color,Math.max(.65,track.width*this.camera.scale));
    }
    if(this.selection.terrainTool)paintTerrainSurvey(this,ctx,state);
    this.updatePaths(state);this.buildRouteDecals(ctx);
    this.terrainRevision=state.terrain.revision??state.terrainRevision;this.paintVersion=this.realtime?.paintVersion;this.gpuTerrain=!!painted;this.dirty=false;
  }

  // Baked with the terrain. The pips mark selectable origins, so even an
  // isolated, exactly-fitting plateau can be picked at the default zoom.
  paintDeploymentTile(ctx,t){
    const sites=this.placementSites,n=this.relief.size;
    if(!sites){polygon(ctx,t.q,null,'#efdec544',.55);return;}
    if(!sites.origins[t.z*n+t.x]){
      polygon(ctx,t.q,sites.count?'#0b19221c':null,'#efdec52a',.6);return;
    }
    const sparse=sites.count<n*n*.22,scale=this.camera.scale;
    let edgeTile=false;
    polygon(ctx,t.q,sparse?'#4de7b954':'#41d4b52b','#d2fff340',.65);
    for(const [dx,dz,edge] of TILE_EDGES){
      const x=t.x+dx,z=t.z+dz;
      if(x>=0&&z>=0&&x<n&&z<n&&sites.origins[z*n+x]&&this.heightAt(x,z)===t.h)continue;
      edgeTile=true;
      const points=[];
      for(let i=0;i<=RELIEF_STEP;i++)points.push(t.q[(edge*RELIEF_STEP+i)%t.q.length]);
      line(ctx,points,'#143435bd',2.6);line(ctx,points,sparse?'#98ffe2':'#a2f4d6bb',1.3);
    }
    if((!sparse||!edgeTile)&&scale<14)return;
    const p=this.groundPoint(t.x+.5,t.z+.5),r=clamp(scale*.13,1.25,2.6);
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.fillStyle=sparse?'#dcfff5ad':'#d2fff369';ctx.fill();
  }

  updatePaths(state=this.state){const terrain=state.terrain,revision=terrain.revision??state.terrainRevision??0;if(this.pathTerrain===terrain&&this.pathRevision===revision)return;this.paths=Rules.entriesOf(state).map(entry=>({entry,path:Rules.pathToCore(state,entry.x,entry.z)}));this.pathTerrain=terrain;this.pathRevision=revision;}
  entryStatus(entry){const entries=(this.state?.phase==='battle'?this.state.battle?.entries:null)||this.encounter?.entries;if(!entries)return {...entry,active:false};const active=(Array.isArray(entries)?entries:Object.values(entries)).find(e=>(e.id??e)===entry.id);return {...entry,...(typeof active==='object'?active:{}),active:!!active};}
  reliefTint(m,i){
    const lit=(.73+.35*Math.max(0,-m.normal[3*i]*.72+m.normal[3*i+1]*.62+m.normal[3*i+2]*.34))*(.75+.25*m.surfaceData[3*i+1]/255);
    return 'rgb('+[0,1,2].map(ch=>Math.min(255,Math.round(lit*m.color[3*i+ch]))).join(',')+')';
  }
  drawOuterRelief(ctx,m){
    const axis=m.axis,offset=(m.width-(m.size*RELIEF_STEP+1))/2,steps=[];
    for(let i=0;i<axis.length;i++)if(axis[i]<0||axis[i]>m.size||(i-offset)%RELIEF_STEP===0)steps.push(i);
    const order=[];
    for(let j=0;j<steps.length-1;j++)for(let i=0;i<steps.length-1;i++){
      const left=steps[i],right=steps[i+1],top=steps[j],bottom=steps[j+1];
      if(axis[left]>=0&&axis[top]>=0&&axis[right]<=m.size&&axis[bottom]<=m.size)continue;
      const corners=[[left,top],[right,top],[right,bottom],[left,bottom]].map(([x,z])=>this.groundPoint(axis[x],axis[z],m));
      if(corners.every(p=>p.x<0)||corners.every(p=>p.y<0)||corners.every(p=>p.x>this.camera.width)||corners.every(p=>p.y>this.camera.height))continue;
      order.push({corners,color:this.reliefTint(m,top*m.width+left),depth:this.depth(axis[left],axis[top])});
    }
    for(const tile of order.sort((a,b)=>a.depth-b.depth))polygon(ctx,tile.corners,tile.color,null);
  }
  drawTile(ctx,t){
    const m=this.relief,offset=(m.width-(m.size*RELIEF_STEP+1))/2;
    for(const side of t.sides)polygon(ctx,side.p,side.fill,null);
    const center=this.groundPoint(t.x+.5,t.z+.5);
    for(let edge=0;edge<4;edge++){
      const [dx,dz]=TILE_EDGES[edge],i=(offset+t.z*RELIEF_STEP+2+dz)*m.width+offset+t.x*RELIEF_STEP+2+dx;
      const points=[center];for(let j=0;j<=RELIEF_STEP;j++)points.push(t.q[(edge*RELIEF_STEP+j)%t.q.length]);
      polygon(ctx,points,this.reliefTint(m,i),null);
    }
  }
  drawRamp(ctx,t){
    const dirs=typeof t.ramp==='string'?({north:[0,-1],south:[0,1],east:[1,0],west:[-1,0],n:[0,-1],s:[0,1],e:[1,0],w:[-1,0]})[t.ramp]:TILE_EDGES[t.ramp];
    if(!dirs)return;const [dx,dz]=dirs,x=t.x+.5,z=t.z+.5,mark=(at,across)=>this.groundPoint(x+dx*at+dz*across,z+dz*at-dx*across);
    for(const at of [-.16,.19])line(ctx,[mark(at-.14,-.29),mark(at+.1,0),mark(at-.14,.29)],COLORS.gold,clamp(this.camera.scale*.085,1,2));
  }
  paintBackdrop(ctx){
    const {width:w,height:h}=this.camera,gradient=ctx.createLinearGradient?.(0,0,w*.25,h);
    if(gradient?.addColorStop){gradient.addColorStop(0,'#5b5267');gradient.addColorStop(.53,'#30324c');gradient.addColorStop(1,'#171b2e');}
    ctx.fillStyle=gradient?.addColorStop?gradient:'#24263f';ctx.fillRect(0,0,w,h);
  }

  drawBackground(){
    if(this.state?.terrain)this.ctx.drawImage(this.cache,0,0,this.camera.width,this.camera.height);
    else this.paintBackdrop(this.ctx);
  }
  drawGroundPath(path,color,width,dash=[],offset=0,destination=this.ctx){
    const groups=new Map();
    path.forEach((cell,i)=>{const h=this.surfaceHeight(cell.x,cell.z),previous=path[i-1],next=path[i+1],points=[];
      if(previous)points.push(this.groundPoint((cell.x+previous.x)/2+.5,(cell.z+previous.z)/2+.5));
      points.push(this.groundPoint(cell.x+.5,cell.z+.5));
      if(next)points.push(this.groundPoint((cell.x+next.x)/2+.5,(cell.z+next.z)/2+.5));
      if(!groups.has(h))groups.set(h,[]);groups.get(h).push(points);
    });
    this.drawGroundGroups(new Map([...groups].map(([h,segments])=>[h,ctx=>{
      ctx.setLineDash(dash);ctx.lineDashOffset=offset;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
      for(const points of segments){ctx.moveTo(points[0].x,points[0].y);for(let j=1;j<points.length;j++)ctx.lineTo(points[j].x,points[j].y);}ctx.stroke();
    }])),destination);
  }
  routePlan(){return this.state.phase==='battle'?(this.selection.terrainTool?this.state.battle:null):this.encounter;}
  buildRouteDecals(destination){
    // Bake ground ink and breach markers on the existing terrain surface.
    // Air routes stay animated and labels still avoid moving units each frame.
    this.paintedPlan=this.routePlan();this.paintedPreview=this.selection.terrainTool?this.selection.preview?.paths:null;
    this.routeLabels=[];this.airRoutes=[];
    if(!this.paintedPlan)return;
    const preview=this.selection.terrainTool?this.selection.preview:null,routes=preview?.ok&&preview.paths?.length?preview.paths.map(route=>({entry:Rules.entriesOf(this.state).find(e=>e.id===route.entry),path:route.path})):this.paths;
    for(const {entry,path} of routes){
      if(!entry)continue;const status=this.entryStatus(entry);if(!status.active)continue;
      const queue=this.paintedPlan.queue||[],air=status.airCount??queue.filter(q=>q.entry===entry.id&&enemies[q.type]?.air).length,ground=status.groundCount??queue.filter(q=>q.entry===entry.id&&!enemies[q.type]?.air).length;
      if(ground){this.drawGroundPath(path,preview?.ok?'#f6da94df':'#e5c78dd6',1.6,[2,5],0,destination);
        const cell=path[Math.min(6,path.length-1)];if(cell)this.routeLabels.push({text:`陆路 ${ground}`,anchor:this.p(cell.x+.5,cell.z+.5,this.surfaceHeight(cell.x,cell.z)),color:COLORS.gold,dx:-1,dy:1});
        for(const cell of path)if(cell.barrier){const h=this.surfaceHeight(cell.barrier.x,cell.barrier.z),p=this.p(cell.barrier.x+.5,cell.barrier.z+.5,h);this.drawGroundGroups(new Map([[h,ctx=>{ctx.fillStyle=COLORS.coral;ctx.fillRect(Math.round(p.x)-1,Math.round(p.y)-3,2,4);ctx.fillRect(Math.round(p.x)-1,Math.round(p.y)+2,2,1);}]]),destination);}
      }
      if(air)this.airRoutes.push({entry,air});
    }
  }
  drawRoutes(time){
    const ctx=this.ctx,core=Rules.coreOf(this.state);
    this.worldLabels.push(...this.routeLabels);
    for(const {entry,air} of this.airRoutes){
      const a=this.p(entry.x+.5,entry.z+.5,4.4),b=this.p(core.x+.5,core.z+.5,4.4);
      ctx.setLineDash([10,5]);ctx.lineDashOffset=-time*.012;line(ctx,[a,b],'#8cdfffee',2);ctx.setLineDash([]);ctx.lineDashOffset=0;
      const dx=b.x-a.x,dy=b.y-a.y,length=Math.max(1,Math.hypot(dx,dy)),ux=dx/length,uy=dy/length;
      for(const t of [.25,.55,.8]){
        const x=a.x+dx*t,y=a.y+dy*t;
        line(ctx,[{x:x-ux*7-uy*4,y:y-uy*7+ux*4},{x,y},{x:x-ux*7+uy*4,y:y-uy*7-ux*4}],'#b5ebff',2);
      }
      this.worldLabels.push({text:`空路 ${air} · 直达火种`,anchor:{x:a.x+dx*.22,y:a.y+dy*.22},color:'#8cdfff',dx:1,dy:-1});
    }
    ctx.lineDashOffset=0;
  }
  drawCore(time){const core=Rules.coreOf(this.state),x=core.x+.5,z=core.z+.5,w=core.size||5,ctx=this.ctx,base=this.heightAt(x,z),pulse=(Math.sin(time*.002)+1)/2;
    if(this.gpuTerrain){
      const p=this.p(x,z,base+1.65);
      ctx.beginPath();ctx.arc(p.x,p.y,Math.max(1,this.camera.scale*(.12+.06*pulse)),0,TAU);ctx.fillStyle='#fff0bb';ctx.fill();
      this.worldLabels.push({text:'火种',anchor:this.p(x,z,base),color:COLORS.gold,dx:0,dy:1});return;
    }
    polygon(ctx,this.quad(x-w/2,z-w/2,w,w,base+.04),'#5f4d58','#e8b381',1);polygon(ctx,this.quad(x-w/2+.28,z-w/2+.28,w-.56,w-.56,base+.06),null,'#bb947a',.6);
    const socket=w*.33,pylons=CORNERS.map(([a,b])=>({dx:(2*a-1)*socket,dz:(2*b-1)*socket}));
    for(const post of pylons){
      const {dx,dz}=post;
      line(ctx,[this.p(x+dx,z+dz,base+.07),this.p(x+dx*.61,z+dz*.61,base+.07),this.p(x+dx*.61,z+dz*.28,base+.07)],'#c79878',.9);
      post.depth=this.depth(dx,dz);
    }
    const p=this.p(x,z,base+.16),radius=this.camera.scale*1.13;
    ctx.beginPath();ctx.ellipse(p.x,p.y,radius,radius*S,0,0,TAU);ctx.fillStyle='#393348';ctx.fill();ctx.strokeStyle='#e6b580';ctx.lineWidth=1.2;ctx.stroke();
    for(const post of pylons)if(post.depth<=0)this.drawPylon(x+post.dx,z+post.dz,base,1.1,'#ba9887');
    const lift=pulse*.16,top=this.p(x,z,base+3.5+lift),bottom=this.p(x,z,base+.55+lift);
    const ring=TILE_EDGES.map(([dx,dz])=>this.p(x+dx*.91,z+dz*.91,base+1.75+lift));
    const facet=(tip,a,b,fill)=>{if((a.x-tip.x)*(b.y-tip.y)>(a.y-tip.y)*(b.x-tip.x))polygon(ctx,[tip,a,b],fill,null);};
    for(let edge=0;edge<4;edge++){const a=ring[edge],b=ring[(edge+1)%4];facet(top,a,b,CORE_UPPER[edge]);facet(bottom,b,a,CORE_LOWER[edge]);}
    for(const post of pylons)if(post.depth>0)this.drawPylon(x+post.dx,z+post.dz,base,1.1,'#ba9887');
    for(let i=0;i<6;i++){const phase=(time*.00016+i/6)%1,sp=this.p(x+Math.sin(i*2.4)*.7,z+Math.cos(i*2.4)*.7,base+.5+phase*3.6);ctx.fillStyle=`rgba(255,192,111,${(1-phase)*.7})`;ctx.fillRect(Math.round(sp.x),Math.round(sp.y),1,2);}
    const label=this.p(x,z,base);this.worldLabels.push({text:'火种',anchor:label,color:COLORS.mint,dx:0,dy:1});
  }
  drawPylon(x,z,h,height,color){
    const ctx=this.ctx,base=this.quad(x-.34,z-.34,.68,.68,h),cap=this.quad(x-.22,z-.22,.44,.44,h+height);
    for(let e=0;e<4;e++){const [dx,dz,a,b]=TILE_EDGES[e];if(this.depth(dx,dz)>0)polygon(ctx,[base[a],base[b],cap[b],cap[a]],CLIFF[e],null);}
    polygon(ctx,cap,color,'#dfc2a5',.65);
  }
  drawEntry(entry,time){
    const ctx=this.ctx,active=entry.active!==false&&entry.enabled!==false,x=entry.x+.5,z=entry.z+.5,h=this.heightAt(entry.x,entry.z),p=this.p(x,z,h),s=this.camera.scale,color=active?COLORS.coral:'#8c869e';
    const [dx,dz]=GATE_NORMAL[entry.id]||[0,1],mark=(at,across,up=.05)=>this.p(x+dx*at+dz*across,z+dz*at-dx*across,h+up);
    if(!this.gpuTerrain)polygon(ctx,[mark(-.78,-1.12),mark(-.78,1.12),mark(.68,1.12),mark(1.22,.6),mark(1.22,-.6),mark(.68,-1.12)],active?'#66443c':'#3f3e51',color,.9);
    if(active){
      const beat=Math.floor(time*.0024)%3;
      for(let i=0;i<3;i++){const at=-.49+i*.53;line(ctx,[mark(at,-.61),mark(at+.32,0),mark(at,.61)],i===beat?'#ffddb2':'#c48870',clamp(s*.11,1.1,2.8));}
    }else line(ctx,[mark(-.26,-.6),mark(-.26,.6)],color,2);
    if(!this.gpuTerrain)for(const side of [-1,1])this.drawPylon(x+dz*side*.99-dx*.35,z-dx*side*.99-dz*.35,h,active?1.65:.65,active?'#edaf7d':'#777184');
    if(active&&this.hasEntranceMarkers)return;
    const names={north:'北',south:'南',east:'东',west:'西',top:'北',bottom:'南',left:'西',right:'东'},core=Rules.coreOf(this.state),center=this.p(core.x+.5,core.z+.5,0),distance=Math.max(1,Math.hypot(p.x-center.x,p.y-center.y));this.worldLabels.push({text:`${active?'▲':'◇'} ${names[entry.id]||entry.name||entry.id}${active?` ${entry.count??'?'}`:''}`,anchor:p,color,dx:(p.x-center.x)/distance,dy:(p.y-center.y)/distance});
  }
  label(text,x,y,color=COLORS.ivory,size=12){const ctx=this.ctx;size=clamp(size,11,14);ctx.font=`${size}px Pixel, monospace`;ctx.textAlign='center';ctx.textBaseline='middle';const w=ctx.measureText(text).width;ctx.fillStyle='#10202af0';ctx.beginPath();ctx.roundRect(Math.round(x-w/2-4),Math.round(y-size/2-3),Math.ceil(w+8),size+6,6);ctx.fill();ctx.fillStyle=color;ctx.fillText(text,Math.round(x),Math.round(y));}
  drawWorldLabels(){
    const ctx=this.ctx,{width:w,height:h}=this.camera;
    const occupied=[...this.entityBoxes,...(this.entranceRects||[]),{left:w-65,right:w,top:0,bottom:65}];
    const overlaps=(a,b)=>a.left<b.right+5&&a.right>b.left-5&&a.top<b.bottom+5&&a.bottom>b.top-5;
    ctx.font='12px Pixel, monospace';
    // A crowded group keeps its windups, but only a few text labels. Boss
    // surges and the unit under the pointer take precedence over normal casts.
    let casts=0;
    for(const item of this.worldLabels){
      if(item.cast&&!item.priority&&casts>=4)continue;
      if(item.anchor.x<0||item.anchor.x>w||item.anchor.y<0||item.anchor.y>h)continue;
      const width=ctx.measureText(item.text).width+8,height=18;
      let placed=null;
      for(const distance of [24,42,64,88]){
        for(const [dx,dy] of [[item.dx,item.dy],[-item.dy,item.dx],[item.dy,-item.dx],[0,-1],[0,1]]){
          const x=clamp(item.anchor.x+dx*(distance+width*.35),width/2+12,w-width/2-12);
          const y=clamp(item.anchor.y+dy*(distance+height*.35),height/2+12,h-height/2-12);
          const box={left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2};
          if(!occupied.some(other=>overlaps(box,other))){placed={x,y,box};break;}
        }
        if(placed)break;
      }
      if(!placed)continue;
      const {x,y,box}=placed;
      line(ctx,[item.anchor,placed],`${item.color}80`,1);
      this.label(item.text,x,y,item.color,12);
      if(item.cast){
        casts++;
        ctx.fillStyle=item.color;
        ctx.fillRect(Math.round(box.left+3),Math.round(box.bottom-2),Math.round((width-6)*item.remaining),2);
      }
      occupied.push(box);
    }
  }
  drawSurgeTelegraphs(){
    const battle=this.state.battle;if(!battle)return;
    const radius=difficultyProfile(this.state).surge.range,ctx=this.ctx;
    for(const enemy of battle.enemies){
      if(enemy.dead||!(enemy.raidFireAt>battle.time))continue;
      const unit=this.state.units.find(u=>u.uid===enemy.raidTargetId);
      if(!unit||unit.hp<=0||!Rules.onField(unit))continue;
      const g=this.entityGeometry(enemy,true),center=Rules.unitCenter(unit);
      const start=this.p(g.x,g.z,g.h+.6),end=this.p(center.x+.5,center.z+.5,this.heightAt(unit.x,unit.z)+.35);
      this.drawUnitOutline(unit,COLORS.coral);ctx.setLineDash([4,4]);line(ctx,[start,end],COLORS.coral,1.5);ctx.setLineDash([]);
      this.worldLabels.push({text:'高台锁定',anchor:end,color:COLORS.coral,dx:0,dy:-1});
    }
    for(const enemy of battle.enemies){if(enemy.dead||enemy.hp<=0)continue;const warning=enemy.pushWarningUntil>battle.time,pushing=enemy.pushUntil>battle.time;if(!warning&&!pushing)continue;const a=this.p(enemy.x+.5,enemy.z+.5,(enemy.h||0)+.2),path=Rules.pathToCore(this.state,enemy.x,enemy.z),next=path[Math.min(4,path.length-1)]||Rules.coreOf(this.state),b=this.p(next.x+.5,next.z+.5,this.heightAt(next.x,next.z)+.2);ctx.setLineDash(warning?[6,4]:[]);line(ctx,[a,b],'#f2bd6ee8',3);ctx.setLineDash([]);const g=this.entityGeometry(enemy,true),p=this.p(g.x,g.z,g.h),box=this.modelBox(p,this.modelSize(enemy,g,true),ENTITY_ART[enemy.type]);this.worldLabels.push({text:warning?`! 破阵 · ${(enemy.pushWarningUntil-battle.time).toFixed(1)} 秒`:`破阵推进 · ${(enemy.pushUntil-battle.time).toFixed(1)} 秒`,anchor:{x:p.x,y:Math.max(22,box.top-30)},color:COLORS.gold,dx:0,dy:-1});}
    for(const enemy of battle.enemies){
      if(enemy.dead||enemy.hp<=0||!(enemy.surgeWarningUntil>battle.time)||!enemy.surgeOrigin)continue;
      const origin=enemy.surgeOrigin,points=[];
      for(let i=0;i<=48;i++){const angle=i/48*TAU,x=origin.x+Math.cos(angle)*radius,z=origin.z+Math.sin(angle)*radius;points.push(this.p(x,z,this.heightAt(x,z)+.15));}
      ctx.setLineDash([7,4]);line(ctx,points,'#10252dec',5);line(ctx,points,COLORS.coral,2);ctx.setLineDash([]);
      const anchor=this.p(origin.x,origin.z,origin.h||0);
      this.worldLabels.unshift({text:`! 频震 · ${(enemy.surgeWarningUntil-battle.time).toFixed(1)} 秒`,anchor,color:COLORS.coral,dx:0,dy:-1});
      for(const uid of enemy.surgeTargets||[]){const unit=this.state.units.find(u=>u.uid===uid);if(!unit||unit.hp<=0||!Rules.onField(unit))continue;const center=Rules.unitCenter(unit),target=this.p(center.x,center.z,this.heightAt(center.x,center.z)+.2);this.drawUnitOutline(unit,COLORS.coral);ctx.setLineDash([3,5]);line(ctx,[anchor,target],COLORS.coral,1.5);ctx.setLineDash([]);this.worldLabels.push({text:'! 频震锁定',anchor:target,color:COLORS.coral,dx:0,dy:1});}
    }
  }
  stats(unit){return Rules.unitStats(this.state,unit);}
  previewOrigin(){return this.hover||(!this.interactive?this.selection.previewOrigin:null)||null;}
  deploymentVerdict(){
    const {unit,preview}=this.selection,origin=this.previewOrigin();
    return unit&&origin ? preview||Rules.placement(this.state,unit,origin.x,origin.z) : null;
  }
  clearRange(){this.range=[];this.rangeBlocked=[];this.rangeEdges=[];this.rangeBlockedEdges=[];this.rangeAuras=[];this.rangeSource=null;}
  updateRange(placement=this.deploymentVerdict()){
    const selected=this.selection.unit||this.state.units?.find(u=>u.uid===this.selection.selectedUid);
    const pos=this.selection.unit?this.previewOrigin():selected;
    if(!pos||pos.x==null||pos.z==null||(placement&&!placement.ok)){
      this.rangeKey='';
      if(this.rangeSource||!this.rangeAuras)this.clearRange();
      return;
    }
    const rev=this.state.terrain.revision??this.state.terrainRevision,stats=this.stats(selected),preview=this.selection.terrainTool?this.selection.preview:null,key=`${selected.uid}:${selected.type}:${selected.tier}:${selected.branch}:${pos.x}:${pos.z}:${selected.rotation||0}:${rev}:${stats.range}:${stats.targets}:${(this.state.relics||[]).join(',')}:${(this.state.talents||[]).join(',')}:${JSON.stringify(this.state.modifiers||{})}`;if(key===this.rangeKey&&preview===this.rangePreview)return;this.rangeKey=key;this.rangePreview=preview;this.clearRange();const source=this.terrainPreviewState(),unit={...selected,x:pos.x,z:pos.z},n=this.state.terrain.size;
    // Obtain the largest possible radius from the same combat solver. Testing
    // only its bounding box avoids 1,681 expensive rule calls on every hover.
    const origin=Rules.unitCenter(unit),target={id:'preview',type:'static_drifter',hp:100,maxHp:100,air:stats.targets==='air',armor:0},radius=Rules.solveAttack(source,unit,{...target,...origin,h:0}).range;
    if(stats.attack_kind!=='support')for(let z=Math.max(0,Math.floor(origin.z-radius));z<=Math.min(n-1,Math.ceil(origin.z+radius));z++)for(let x=Math.max(0,Math.floor(origin.x-radius));x<=Math.min(n-1,Math.ceil(origin.x+radius));x++){const result=Rules.solveAttack(source,unit,{...target,x,z});if(result.ok)this.range.push({x,z});else if(result.blocked&&result.distance<=result.range)this.rangeBlocked.push({x,z});}
    for(const aura of Rules.unitAuras(source,unit)){const cells=[],r=aura.radius;if(r!=null)for(let z=Math.max(0,Math.floor(origin.z-r));z<=Math.min(n-1,Math.ceil(origin.z+r));z++)for(let x=Math.max(0,Math.floor(origin.x-r));x<=Math.min(n-1,Math.ceil(origin.x+r));x++)if(Math.hypot(x-origin.x,z-origin.z)<=r)cells.push({x,z});this.rangeAuras.push({...aura,cells,edges:rangeBoundary(cells),color:aura.target==='ally'?COLORS.gold:'#acb4ff'});}
    this.rangeEdges=rangeBoundary(this.range);this.rangeBlockedEdges=rangeBoundary(this.rangeBlocked);this.rangeSource=source;
  }
  rangeHeight(cell){return Rules.cellAt(this.rangeSource||this.state,cell.x,cell.z)?.h||0;}
  drawRangeFill(placement=this.deploymentVerdict()){
    this.updateRange(placement);
    if(!this.range.length&&!this.rangeBlocked.length&&!this.rangeAuras.some(a=>a.cells.length))return;
    const width=this.canvas.width,height=this.canvas.height,previous=this.rangeLayerState;
    const state={tiles:this.tiles,source:this.rangeSource,range:this.range,blocked:this.rangeBlocked,auras:this.rangeAuras,width,height};
    if(!previous||Object.keys(state).some(key=>state[key]!==previous[key])){this.buildRangeLayer(width,height);this.rangeLayerState=state;}
    this.ctx.drawImage(this.rangeLayer,0,0,this.camera.width,this.camera.height);
  }
  buildRangeLayer(width,height){
    // Ground overlays share the terrain's visible top faces. Cache the complete
    // fill/outline image until selection, terrain, camera or resolution changes.
    if(!this.rangeLayer)this.rangeLayer=makeCanvas();
    const rx=width/this.camera.width,ry=height/this.camera.height;
    for(const surface of [this.rangeLayer]){if(surface.width!==width)surface.width=width;if(surface.height!==height)surface.height=height;}
    const output=this.rangeLayer.getContext('2d');
    output.setTransform(1,0,0,1,0,0);output.clearRect(0,0,width,height);
    const groups=new Map(),group=cell=>{const h=this.rangeHeight(cell);if(!groups.has(h))groups.set(h,{fills:[],edges:[]});return groups.get(h);};
    const fills=(cells,color,hatched=false)=>{for(const cell of cells)group(cell).fills.push({cell,color,hatched});};
    const edges=(list,color,dashed=false)=>{const byHeight=new Map();for(const edge of list){const target=group(edge);if(!byHeight.has(target))byHeight.set(target,[]);byHeight.get(target).push(edge);}for(const [target,items]of byHeight)target.edges.push({items,color,dashed});};
    for(const aura of this.rangeAuras)fills(aura.cells,`${aura.color}20`);
    fills(this.range,'#79c9ff40');fills(this.rangeBlocked,'#ec987020',true);
    edges(this.rangeBlockedEdges,'#f1b586',true);edges(this.rangeEdges,'#bde7ff');
    for(const aura of this.rangeAuras)edges(aura.edges,aura.color,true);
    const draws=new Map();
    for(const [receiver,content]of groups)draws.set(receiver,paint=>{
      for(const {cell,color,hatched}of content.fills){polygon(paint,this.tileGrid[cell.z*this.relief.size+cell.x].q,color,null);if(hatched&&(cell.x+cell.z)%2===0)line(paint,[this.groundPoint(cell.x+.25,cell.z+.25),this.groundPoint(cell.x+.75,cell.z+.75)],'#edb28788',1);}
      for(const {items,color,dashed}of content.edges)this.drawRangeEdges(items,color,dashed,paint);
    });
    output.setTransform(rx,0,0,ry,0,0);this.drawGroundGroups(draws,output,this.rangeSource||this.state);
  }

  drawRangeEdges(edges,color,dashed=false,ctx=this.ctx){if(!edges.length)return;ctx.beginPath();for(const edge of edges){for(let i=0;i<=RELIEF_STEP;i++){const t=i/RELIEF_STEP,p=this.groundPoint(edge.x+edge.a[0]*(1-t)+edge.b[0]*t,edge.z+edge.a[1]*(1-t)+edge.b[1]*t);if(!i)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);}}ctx.setLineDash(dashed?[5,4]:[]);ctx.lineWidth=4;ctx.strokeStyle='#171629ed';ctx.stroke();ctx.lineWidth=dashed?1.5:2;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([]);}
  drawUnitOutline(unit,color){const g=this.entityGeometry(unit),p=this.p(g.x,g.z,g.h),size=this.modelSize(unit,g),box=this.modelBox(p,size,ENTITY_ART[unit.type]),left=box.left-3,right=box.right+3,top=box.top-3,bottom=box.bottom+3,l=clamp((right-left)*.2,6,12);for(const [x,y,dx,dy]of [[left,top,1,1],[right,top,-1,1],[left,bottom,1,-1],[right,bottom,-1,-1]]){const points=[{x:x+dx*l,y},{x,y},{x,y:y+dy*l}];line(this.ctx,points,'#10292c',4);line(this.ctx,points,color,2);}}
  drawSelectionGround(placement=this.deploymentVerdict()){
    const sel=this.selection,origin=this.previewOrigin(),groups=new Map();
    const add=(h,draw)=>{if(!groups.has(h))groups.set(h,[]);groups.get(h).push(draw);};
    const outline=(unit,color,fill=null)=>{for(const cell of Rules.footprint(this.state,unit,unit.x,unit.z)){if(!Rules.cellAt(this.state,cell.x,cell.z))continue;const h=this.surfaceHeight(cell.x,cell.z);add(h,ctx=>polygon(ctx,this.tileGrid[cell.z*this.relief.size+cell.x].q,fill,color,2));}};
    const selected=this.state.units.find(u=>u.uid===sel.selectedUid);
    if(selected?.x!=null&&!sel.unit)outline(selected,COLORS.gold);
    const rangeUnit=sel.unit&&origin?{...sel.unit,...origin}:selected;
    if(rangeUnit?.x!=null)for(const aura of this.rangeAuras)for(const ally of Rules.auraCoverage(this.state,rangeUnit,aura,{preview:!!sel.unit}).affected)outline(ally,aura.color,`${aura.color}30`);
    if(origin){let cells=[origin],verdict=sel.preview;
      if(sel.unit){verdict=placement;cells=verdict.cells||Rules.footprint(this.state,sel.unit,origin.x,origin.z);}
      else if(sel.terrainTool){verdict||=Rules.previewTerrain(this.state,{tool:sel.terrainTool,brush:sel.brush||'single',...origin,direction:sel.direction??0});cells=(!verdict.ok?verdict.selectionCells:verdict.changes||verdict.cells)||cells;}
      const valid=!verdict||verdict.ok||verdict.valid,color=valid?COLORS.mint:COLORS.coral;
      for(const cell of cells){if(!Rules.cellAt(this.state,cell.x,cell.z))continue;const h=this.surfaceHeight(cell.x,cell.z),changed=sel.terrainTool&&valid&&h!==this.heightAt(cell.x,cell.z);
        const marked=!valid&&(!verdict.invalidCells||verdict.invalidCells.some(c=>c.x===cell.x&&c.z===cell.z));
        add(h,ctx=>{
          const q=this.tileGrid[cell.z*this.relief.size+cell.x].q;
          polygon(ctx,q,marked?'#ff75657a':valid?(changed?'#ffd19655':'#8ccfff50'):'#b6c7c229','#20192b',3);
          polygon(ctx,q,null,marked?COLORS.coral:!valid?'#d5ddd9':changed?COLORS.gold:color,1.8);
          if(marked){
            const cross=this.quad(cell.x+.20,cell.z+.20,.60,.60,h);
            for(const [a,b] of [[0,2],[1,3]]){
              line(ctx,[cross[a],cross[b]],'#382420',3.5);
              line(ctx,[cross[a],cross[b]],'#ffdbad',1.7);
            }
          }
        });
      }
    }
    this.drawGroundGroups(new Map([...groups].map(([h,draws])=>[h,ctx=>{for(const draw of draws)draw(ctx);}])));
  }
  drawSelection(deployment=this.deploymentVerdict()){const ctx=this.ctx,sel=this.selection,origin=this.previewOrigin();this.updateRange(deployment);const rangeUnit=sel.unit?{...sel.unit,...origin}:this.state.units.find(u=>u.uid===sel.selectedUid);if(rangeUnit&&rangeUnit.x!=null){const center=Rules.unitCenter(rangeUnit);for(const aura of this.rangeAuras){const coverage=Rules.auraCoverage(this.state,rangeUnit,aura,{preview:!!sel.unit});for(const ally of coverage.affected){this.drawUnitOutline(ally,aura.color);}const cell=aura.cells[Math.floor(aura.cells.length/2)],anchor=cell?this.p(cell.x+.5,cell.z+.5,this.rangeHeight(cell)+.1):this.p(center.x+.5,center.z+.5,this.heightAt(center.x,center.z)+.5);this.worldLabels.push({text:`${aura.label}${aura.radius==null?' · 全场':` · ${Number(aura.radius.toFixed(1))} 格`}${coverage.active?'':' · 未生效'}`,anchor,color:aura.color,dx:-1,dy:-1});}if(this.range.length)this.worldLabels.push({text:'攻击范围',anchor:this.p(center.x+.5,center.z+.5,this.heightAt(center.x,center.z)),color:COLORS.mint,dx:1,dy:1});}
    const selected=this.state.units?.find(u=>u.uid===sel.selectedUid);if(selected&&selected.x!=null&&!sel.unit){this.drawUnitOutline(selected,COLORS.gold);}
    if(!origin)return;
    if(sel.terrainTool==='ramp')paintRampArrow(this,this.ctx,origin,sel.direction,!!sel.preview?.ok);
    if(sel.unit&&deployment?.ok){const ghost={...sel.unit,x:origin.x,z:origin.z};this.drawEntityItem({kind:'unit',value:ghost,ghost:true});this.drawUnitOutline(ghost,COLORS.mint);}
  }
  entityGeometry(entity,enemy=false){const stats=enemy?null:this.stats(entity),fp=stats?.footprint||[1,1],center=enemy?entity:Rules.unitCenter(entity),motion=enemy&&entity.motion,blend=motion&&Math.hypot(motion.dx,motion.dz)<1?1-this.interpolation:0,x=center.x+.5-(motion?.dx||0)*blend,z=center.z+.5-(motion?.dz||0)*blend;
    const logical=this.heightAt(entity.x,entity.z);
    const ground=enemy&&Number.isFinite(entity.h)&&entity.h!==logical?entity.h:this.relief?this.relief.heightAt(x,z):logical;
    return {x,z,h:ground+(enemy&&entity.air?1.3:0),fp,stats,depth:this.depth(x,z)};}
  modelSize(entity,g,enemy=false){const art=ENTITY_ART[entity.type],boss=entity.kind==='boss'||entity.boss,elite=entity.kind==='elite'||entity.elite,world=enemy?(boss?5.1:elite?3.4:2.65):Math.max(...g.fp)*1.05+1.25,minimum=enemy?(boss?38:elite?26:20):28,extent=enemy&&art?.minVisibleSpan?art.minVisibleSpan:Math.max(art?.bounds?.width||80,art?.bounds?.height||80);return Math.max(this.camera.scale*world*1.5,minimum*(art?.cell||80)/extent);}
  modelBox(p,size,art){const b=art?.bounds||{x:0,y:0,width:80,height:80},cell=art?.cell||80,baseline=art?.baseline||.72;return {left:p.x-size/2+b.x/cell*size,right:p.x-size/2+(b.x+b.width)/cell*size,top:p.y-size*baseline+b.y/cell*size,bottom:p.y-size*baseline+(b.y+b.height)/cell*size};}
  drawGroundShadow(p,radiusX,radiusY,height,color,base=null){
    let left=p.x-radiusX-2,right=p.x+radiusX+2,top=p.y-radiusY-2,bottom=p.y+radiusY+2;
    for(const point of base?.points||[]){left=Math.min(left,point.x-2);right=Math.max(right,point.x+2);top=Math.min(top,point.y-2);bottom=Math.max(bottom,point.y+2);}
    const x=Math.max(0,Math.floor(left)),y=Math.max(0,Math.floor(top)),w=Math.min(this.camera.width,Math.ceil(right))-x,h=Math.min(this.camera.height,Math.ceil(bottom))-y;
    if(w<=0||h<=0)return;
    const candidates=new Set();
    for(let bx=Math.floor(x/48);bx<=Math.floor((x+w)/48);bx++)for(let by=Math.floor(y/48);by<=Math.floor((y+h)/48);by++)for(const tile of this.tileBuckets.get(`${bx}:${by}`)||[]){
      if(tile.box.right>x&&tile.box.left<x+w&&tile.box.bottom>y&&tile.box.top<y+h)candidates.add(tile);
    }
    if(!candidates.size)return;
    const draw=ctx=>{if(base)polygon(ctx,base.points,base.fill,base.stroke,base.width);ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(p.x,p.y,radiusX,radiusY,0,0,TAU);ctx.fill();};
    const tiles=[...candidates],inside=point=>point.x>=0&&point.z>=0&&point.x<=this.state.terrain.size&&point.z<=this.state.terrain.size;
    if(tiles.every(tile=>Math.abs(tile.h-height)<1e-6&&!tile.sides.length)&&[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].every(([sx,sy])=>inside(screenToGround(sx,sy,height,this.camera)))){draw(this.ctx);return;}
    // Reproduce the terrain's visible faces in a small private receiver mask.
    // This clips the contact shadow and footprint tint without repainting or
    // erasing terrain and previously drawn entities on the main canvas.
    tiles.sort((a,b)=>a.depth-b.depth||a.z-b.z||a.x-b.x);
    const rx=this.canvas.width/this.camera.width,ry=this.canvas.height/this.camera.height,pw=Math.ceil(w*rx),ph=Math.ceil(h*ry);
    if(!this.shadowLayer){this.shadowLayer=makeCanvas();this.shadowMask=makeCanvas();for(const surface of [this.shadowLayer,this.shadowMask])surface.width=surface.height=1;}
    for(const surface of [this.shadowLayer,this.shadowMask]){if(surface.width<pw)surface.width=Math.ceil(pw/32)*32;if(surface.height<ph)surface.height=Math.ceil(ph/32)*32;}
    const mask=this.shadowMask.getContext('2d'),paint=this.shadowLayer.getContext('2d');
    for(const ctx of [mask,paint]){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,pw,ph);ctx.save();ctx.setTransform(rx,0,0,ry,-x*rx,-y*ry);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
    for(const tile of tiles){
      mask.globalCompositeOperation='destination-out';for(const side of tile.sides)polygon(mask,side.p,'#000',null);
      mask.globalCompositeOperation=Math.abs(tile.h-height)<1e-6?'source-over':'destination-out';polygon(mask,tile.q,'#000',null);
    }
    mask.restore();
    draw(paint);
    paint.setTransform(1,0,0,1,0,0);paint.globalCompositeOperation='destination-in';paint.drawImage(this.shadowMask,0,0,pw,ph,0,0,pw,ph);paint.restore();
    this.ctx.drawImage(this.shadowLayer,0,0,w*rx,h*ry,x,y,w,h);
  }
  drawModel(type,pose,p,size,{opacity=1,wreck=false,geometry=null,defense=null}={}){
    if(this.realtime&&this.realtime.add(type,pose,geometry,{opacity,wreck,defense,reducedMotion:!!this.selection.reducedMotion})){this.entityFrames.push({...pose,type,direction:directionFrame(Math.sin(pose.facing),Math.cos(pose.facing),this.camera.yaw),x:p.x,y:p.y,size,renderMode:'realtime-webgl'});return;}
    const art=ENTITY_ART[type],dead=pose.action==='death'&&art?.deathPath,img=(dead?this.deathImages:this.images).get(type);if(!art||!img?.complete||!img.naturalWidth){this.label('…',p.x,p.y-5,COLORS.mint,9);return;}
    const ctx=this.ctx,frame=directionFrame(Math.sin(pose.facing),Math.cos(pose.facing),this.camera.yaw,art.bearing),drawSize=size*(1-pose.spawn*.18),height=drawSize*(wreck&&!dead?.6:1),row=dead?pose.variantIndex*art.deathRows+Math.min(art.deathRows-1,Math.floor(pose.progress*art.deathRows)):pose.row,shake=pose.hit>0?Math.round(Math.sin(pose.hit*19)*pose.hit*1.5):0;
    const x=Math.round(p.x-drawSize/2)+shake,y=Math.round(p.y-height*art.baseline),width=Math.round(drawSize),h=Math.round(height);
    const shieldBox=defense&&this.modelBox(p,drawSize,art);
    if(defense)paintSpriteDefense(this,defense,geometry,shieldBox,false);
    ctx.save();ctx.globalAlpha*=opacity*(1-pose.spawn*.65);ctx.drawImage(img,frame*art.cell,row*art.cell,art.cell,art.cell,x,y,width,h);
    if(pose.hit>.05){ctx.globalCompositeOperation='screen';ctx.globalAlpha*=pose.hit*.7;ctx.drawImage(img,frame*art.cell,row*art.cell,art.cell,art.cell,x,y,width,h);}
    ctx.restore();
    if(defense)paintSpriteDefense(this,defense,geometry,shieldBox,true);
    this.entityFrames.push({...pose,type,direction:frame,x:p.x,y:p.y,size:drawSize});
  }
  drawUnit(unit,time,ghost=false){if(unit.x==null||unit.z==null)return;const g=this.entityGeometry(unit),ctx=this.ctx,p=this.p(g.x,g.z,g.h),s=this.camera.scale,selected=this.selection.selectedUid===unit.uid,size=this.modelSize(unit,g),art=ENTITY_ART[unit.type],box=this.modelBox(p,size,art),pose=this.entityMotion.sample(unit,'unit',{reducedMotion:this.selection.reducedMotion,ghost,variants:art?.variants});if(ghost||this.state.phase==='prep'||unit.lastActionAt==null)pose.facing=(unit.rotation||0)*Math.PI/2;ctx.save();
    this.drawGroundShadow({x:p.x,y:p.y+1},s*Math.max(...g.fp)*.44,s*.32,this.heightAt(unit.x,unit.z),'#1b142a70',selected?{points:this.quad(unit.x,unit.z,g.fp[0],g.fp[1],g.h+.06),fill:'#b3c9f433',stroke:COLORS.gold,width:1}:null);
    this.drawModel(unit.type,pose,p,size,{opacity:ghost?.6:unit.hp<=0?.38:pose.action==='disabled'?.43:1,wreck:unit.hp<=0,geometry:g});
    ctx.restore();this.entityBoxes.push(box);if(!ghost){this.queueOverlay(()=>{if(unit.hp<g.stats.hp||selected||pose.action==='disabled')this.bar(p.x,box.bottom+3,Math.max(26,s*g.fp[0]),unit.hp/g.stats.hp,COLORS.mint);if(pose.action==='disabled')this.label('Ⅱ 停机',p.x,box.top-7,COLORS.gold,11);else if(unit.hp<=0)this.label('× 待维修',p.x,box.top-7,COLORS.coral,11);else if((unit.tier||1)>1){ctx.fillStyle=unit.branch==='B'?COLORS.ivory:COLORS.gold;for(let i=0;i<unit.tier-1;i++)ctx.fillRect(Math.round(p.x+(i-(unit.tier-2)/2)*5)-1,Math.round(box.top)-5,3,3);}});}
  }
  drawEnemy(enemy,time){if(enemy.hp<=0||enemy.dead)return;const g=this.entityGeometry(enemy,true),ctx=this.ctx,p=this.p(g.x,g.z,g.h),s=this.camera.scale,boss=enemy.kind==='boss'||enemy.boss,elite=enemy.kind==='elite'||enemy.elite,size=this.modelSize(enemy,g,true),art=ENTITY_ART[enemy.type],box=this.modelBox(p,size,art),pose=this.entityMotion.sample(enemy,'enemy',{reducedMotion:this.selection.reducedMotion,variants:art?.variants});
    const defense=enemyDefense(enemy,this.state.battle?.time??0,this.selection.reducedMotion);
    const ground=this.heightAt(Math.floor(g.x),Math.floor(g.z)),shadow=this.groundPoint(g.x,g.z);
    this.drawGroundShadow({x:shadow.x,y:shadow.y+s*.1},size*.23,size*.09,ground,'#1d152a8a');
    this.drawModel(enemy.type,pose,p,size,{geometry:g,defense});
    Object.assign(box,{enemy,depth:g.depth,h:g.h});
    this.entityBoxes.push(box);this.queueOverlay(()=>{this.bar(p.x,box.top-6,Math.max(20,(box.right-box.left)*.8),enemy.hp/enemy.maxHp,COLORS.coral);if(boss)this.label(`◆ 首领 · ${['Ⅰ','Ⅱ','Ⅲ'][clamp(enemy.phase||0,0,2)]}`,p.x,box.top-17,COLORS.gold);if(enemy.pressureMarked){const x=box.left-4,y=box.top-4;polygon(ctx,[{x,y:y-3},{x:x+3,y},{x,y:y+3},{x:x-3,y}],COLORS.gold,'#10292c',.8);ctx.fillStyle='#10292c';ctx.fillRect(Math.round(x),Math.round(y)-1,1,2);if(!this.selection.reducedMotion&&Math.sin(time*.006)>0){ctx.strokeStyle=COLORS.gold;ctx.strokeRect(Math.round(x)-4,Math.round(y)-4,8,8);}}
    const until=Number.isFinite(enemy.castUntil)?enemy.castUntil:enemy.warningUntil;
    const left=until-(this.state.battle?.time??0);
    if(left>0||enemy.telegraph||enemy.casting){
      const r=size*.52;
      ctx.setLineDash([2,2]);ctx.strokeStyle=COLORS.coral;ctx.beginPath();
      ctx.ellipse(p.x,p.y,r,r*.45,0,0,TAU);ctx.stroke();ctx.setLineDash([]);
      const priority=boss||elite||enemy===this.hoveredEnemy;
      const tag={text:'! '+enemyCastName(enemy),anchor:{x:p.x,y:box.top-(boss?28:8)},color:COLORS.gold,dx:0,dy:-1,
        cast:true,priority,remaining:Number.isFinite(left)&&enemy.castDuration>0?clamp(left/enemy.castDuration,0,1):1};
      if(priority)this.worldLabels.unshift(tag);else this.worldLabels.push(tag);
    }});
  }
  drawDeath(death){const enemy=death.entity,art=ENTITY_ART[enemy.type];if(!art)return;const age=clamp((this.entityMotion.clock-death.at)/650,0,1),g=this.entityGeometry(enemy,true),size=this.modelSize(enemy,g,true),pose=this.entityMotion.sample({...enemy,hp:0},'enemy',{variants:art.variants,reducedMotion:true});
    if(!this.realtime&&art.deathPath&&enemy.air)g.h-=1.3*Math.min(1,((this.selection.reducedMotion?1:age)/.74)**2);const p=this.p(g.x,g.z,g.h);
    this.ctx.save();const collapsed=art.deathPath||this.selection.reducedMotion?size:size*(1-age*.32),progress=this.selection.reducedMotion?1:age;this.drawModel(enemy.type,{...pose,action:'death',progress,deathStartClock:death.at},p,collapsed,{opacity:(1-age)*.65,wreck:true,geometry:g});this.ctx.restore();
  }
  updateHoveredEnemy(){
    const p=this.pointer;
    let enemy=null;
    if(p&&this.interactive&&!this.isDragging&&this.state?.phase==='battle'){
      // Use the same projected boxes and foreground terrain faces as painting.
      // Taking the frontmost box also gives a construction priority over enemies behind it.
      const box=this.entityBoxes.findLast(b=>p.x>=b.left&&p.x<=b.right&&p.y>=b.top&&p.y<=b.bottom);
      if(box?.enemy){
        const tiles=this.tileBuckets.get(`${Math.floor(p.x/48)}:${Math.floor(p.y/48)}`)||[];
        const covered=tiles.some(t=>t.depth>box.depth+.45&&t.h>box.h+.4&&
          (containsPoint(t.q,p)||t.sides.some(side=>containsPoint(side.p,p))));
        if(!covered)enemy=box.enemy;
      }
    }
    const phase=enemy?.phase??0,marked=!!enemy?.pressureMarked,guard=!!enemy?.tactics?.guard&&enemy.shield>0;
    if(enemy!==this.hoveredEnemy||phase!==this.hoveredEnemyPhase||marked!==this.hoveredEnemyMarked||guard!==this.hoveredGuard){
      this.hoveredEnemy=enemy;
      this.hoveredEnemyPhase=phase;
      this.hoveredEnemyMarked=marked;
      this.hoveredGuard=guard;
      this.callbacks.onEnemyHover(enemy);
    }
  }
  queueOverlay(draw){if(this.realtime)this.overlays.push(draw);else draw();}
  occluders(g,p,size){
    const candidates=new Set();for(let bx=Math.floor((p.x-size/2)/48);bx<=Math.floor((p.x+size/2)/48);bx++)for(let by=Math.floor((p.y-size)/48);by<=Math.floor((p.y+size*.2)/48);by++)for(const tile of this.tileBuckets.get(`${bx}:${by}`)||[])if(tile.depth>g.depth+.45&&tile.h>g.h+.4&&tile.box.right>p.x-size/2&&tile.box.left<p.x+size/2&&tile.box.bottom>p.y-size&&tile.box.top<p.y+size*.2)candidates.add(tile);
    return candidates;
  }
  occlude(g,p,size){
    // Each foreground polygon erases only this entity's private layer. All
    // previously composed terrain and entities keep their painter order.
    if(!this.maskingEntity)return;
    this.ctx.save();this.ctx.globalCompositeOperation='destination-out';
    for(const tile of this.occlusionTiles){for(const side of tile.sides)polygon(this.ctx,side.p,'#000',null);polygon(this.ctx,tile.q,'#000',null);}
    this.ctx.restore();
  }
  drawEntityItem(item){
    const entity=item.kind==='death'?item.value.entity:item.value,enemy=item.kind!=='unit',g=this.entityGeometry(entity,enemy),p=this.p(g.x,g.z,g.h),size=this.modelSize(entity,g,enemy);
    const draw=()=>{if(item.kind==='unit')this.drawUnit(entity,this.entityMotion.clock,!!item.ghost);else if(item.kind==='death')this.drawDeath(item.value);else this.drawEnemy(entity,this.entityMotion.clock);};
    if(this.realtime){draw();return;}
    this.drawOccluded(g,p,size,draw);
  }
  drawOccluded(g,p,size,draw){
    this.occlusionTiles=this.occluders(g,p,size);if(!this.occlusionTiles.size){draw();return;}
    const main=this.ctx,layer=this.entityLayer||=makeCanvas(),rx=this.canvas.width/this.camera.width,ry=this.canvas.height/this.camera.height;
    const x=Math.max(0,Math.floor(p.x-size)),y=Math.max(0,Math.floor(p.y-size*1.6)),w=Math.min(this.camera.width-x,Math.ceil(size*2)),h=Math.min(this.camera.height-y,Math.ceil(size*2.2));if(w<=0||h<=0)return;
    const pw=Math.ceil(w*rx),ph=Math.ceil(h*ry);if(layer.width<pw)layer.width=Math.ceil(pw/64)*64;if(layer.height<ph)layer.height=Math.ceil(ph/64)*64;const ctx=layer.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,pw,ph);ctx.setTransform(rx,0,0,ry,-x*rx,-y*ry);ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.imageSmoothingEnabled=false;
    this.ctx=ctx;this.maskingEntity=true;try{draw();this.occlude(g,p,size);}finally{this.maskingEntity=false;this.ctx=main;ctx.restore();}
    main.drawImage(layer,0,0,w*rx,h*ry,x,y,w,h);
  }
  bar(x,y,width,value,color){const ctx=this.ctx,w=Math.round(width),left=Math.round(x-w/2),top=Math.round(y);ctx.fillStyle='#122e2be8';ctx.fillRect(left-1,top-1,w+2,6);ctx.fillStyle='#59766a';ctx.fillRect(left,top,w,4);ctx.fillStyle=color;ctx.fillRect(left,top,Math.round(w*clamp(value||0,0,1)),4);}
  consumeEvents(events,time){for(const event of events){
    if(event.type==='shot'&&event.stage==='launch')continue;
    const type=event.action==='spawn'?'spawn':event.action==='death'?'death':event.action==='phase'?'boss_phase':event.action==='breach'?'breakthrough':({hit:'enemy_attack',terrain:'terrain_break',warning:'ability',boss:'ability'})[event.type]||event.type;
    if(!['shot','attack','unit_attack','enemy_attack','death','pressure','explosion','heal','repair','spawn','terrain_break','breakthrough','boss_phase','ability','support'].includes(type))continue;
    if(event.ability==='surge'&&event.stage==='windup')continue; // Dedicated world-space lock and countdown.
    const start=Number.isFinite(event.time)?event.time*1000:time,duration=event.stage==='windup'?Math.max(50,(event.duration||.4)*1000):type==='shot'||type==='enemy_attack'?260:type==='support'?420:type==='boss_phase'?700:500;
    this.effects.push({...event,type,from:event.from||(Number.isFinite(event.tx)?{x:event.x,z:event.z}:event.unit),to:event.to||(Number.isFinite(event.tx)?{x:event.tx,z:event.tz}:event.target),damage:event.damage||event.amount,start,duration});
  }if(this.effects.length>180)this.effects.splice(0,this.effects.length-180);}
  eventPoint(value,fallback,kind,type){const air=kind==='enemy'&&enemies[type]?.air?1.3:0;if(value&&Number.isFinite(value.x)&&Number.isFinite(value.z))return this.p(value.x+.5,value.z+.5,(value.h??this.heightAt(value.x,value.z))+.8+air);const id=typeof value==='object'?(value?.uid??value?.id):value,entity=this.state.units?.find(u=>u.uid===id)||this.state.battle?.enemies?.find(e=>e.id===id);if(entity){const g=this.entityGeometry(entity,!!entity.maxHp);return this.p(g.x,g.z,g.h+.8);}if(fallback&&Number.isFinite(fallback.x))return this.p(fallback.x+.5,fallback.z+.5,this.heightAt(fallback.x,fallback.z)+.3+air);return null;}
  drawEffects(time){const ctx=this.ctx,reduced=!!this.selection.reducedMotion;this.effects=this.effects.filter(e=>time-e.start<e.duration);for(const e of this.effects){if(time<e.start)continue;
    const age=clamp((time-e.start)/e.duration,0,1),origin=this.eventPoint(e.from||e.sourceId||e.unit,e,e.sourceKind,e.sourceType),target=this.eventPoint(e.to||e.targetId||e.target,null,e.targetKind,e.targetType),p=origin||this.eventPoint(e.position||e.at||e.enemy,e,e.sourceKind,e.sourceType);ctx.save();ctx.globalAlpha=(1-age)*(e.type==='support'?.55:1);
    if(['shot','attack','unit_attack','enemy_attack'].includes(e.type)&&origin&&target){
      const color=e.type==='enemy_attack'?COLORS.coral:COLORS.gold,kind=e.actionKind||e.kind,dx=target.x-origin.x,dy=target.y-origin.y;
      if(kind==='drone-impact'){
        const radius=3+age*8;ctx.strokeStyle=COLORS.mint;ctx.lineWidth=2;ctx.beginPath();ctx.arc(target.x,target.y,radius,0,TAU);ctx.stroke();
      }else if(kind==='melee'&&e.sourceType==='anchor_bulwark'){
        ctx.strokeStyle=COLORS.gold;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(target.x,target.y,4+age*13,2+age*6,0,0,TAU);ctx.stroke();
      }else if(kind==='melee'&&e.sourceType==='boundary_riveter'){
        const r=clamp(this.camera.scale*.65,5,16);line(ctx,[{x:target.x-r,y:target.y},{x:target.x+r,y:target.y}],COLORS.gold,3);line(ctx,[{x:target.x,y:target.y-r*.6},{x:target.x,y:target.y+r*.6}],COLORS.gold,2);
      }else if(kind==='melee'){
        const r=clamp(this.camera.scale*.55,5,17);ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(target.x-r,target.y-r*.3);ctx.quadraticCurveTo(target.x+r*.7,target.y-r*1.4,target.x+r,target.y+r*.45);ctx.stroke();
      }else if(kind==='indirect'){
        const lift=Math.max(10,Math.hypot(dx,dy)*.23);ctx.strokeStyle=color;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(origin.x,origin.y);ctx.quadraticCurveTo((origin.x+target.x)/2,(origin.y+target.y)/2-lift,target.x,target.y);ctx.stroke();
        if(!reduced){ctx.strokeStyle=COLORS.coral;ctx.beginPath();ctx.ellipse(target.x,target.y,4+age*12,2+age*6,0,0,TAU);ctx.stroke();}
      }else if(kind==='drone'){
        ctx.setLineDash([3,4]);line(ctx,[origin,target],COLORS.mint,1.3);ctx.setLineDash([]);const x=target.x-dx*.2,y=target.y-dy*.2;polygon(ctx,[{x:x-4,y},{x,y:y-3},{x:x+4,y},{x,y:y+3}],COLORS.ivory,COLORS.mint,1);
      }else if(kind==='chain'){
        const normal={x:-dy*.07,y:dx*.07};line(ctx,[origin,{x:origin.x+dx*.32+normal.x,y:origin.y+dy*.32+normal.y},{x:origin.x+dx*.63-normal.x,y:origin.y+dy*.63-normal.y},target],COLORS.mint,1.6);
      }else if(e.sourceType==='pulse_array'){
        for(const offset of [0,.16,.32]){const t=clamp(age*2-offset,0,1),tail=Math.max(0,t-.11);line(ctx,[{x:origin.x+dx*tail,y:origin.y+dy*tail},{x:origin.x+dx*t,y:origin.y+dy*t}],COLORS.mint,2);}
      }else {line(ctx,[origin,target],color,e.sourceType==='focus_rail'?3.8:1.6);if(e.sourceType==='focus_rail'){line(ctx,[origin,target],COLORS.ivory,1.1);const length=Math.max(1,Math.hypot(dx,dy));for(const side of [-1,1])line(ctx,[{x:target.x-dy/length*side*8,y:target.y+dx/length*side*8},target],COLORS.gold,1.3);}}
      ctx.fillStyle=COLORS.ivory;ctx.fillRect(Math.round(target.x)-2,Math.round(target.y)-2,4,4);
    }else if((e.type==='heal'||e.type==='repair')&&origin&&target){
      ctx.strokeStyle=COLORS.mint;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(origin.x,origin.y);ctx.quadraticCurveTo((origin.x+target.x)/2,(origin.y+target.y)/2-10,target.x,target.y);ctx.stroke();ctx.fillStyle=COLORS.mint;ctx.fillRect(Math.round(target.x)-1,Math.round(target.y)-4,2,8);ctx.fillRect(Math.round(target.x)-4,Math.round(target.y)-1,8,2);
    }else if(p){
      const progress=reduced?0:age,color=e.type==='heal'||e.type==='repair'||e.type==='support'?COLORS.mint:e.type==='pressure'||e.type==='boss_phase'?COLORS.gold:COLORS.coral,r=this.camera.scale*(.4+progress*(e.type==='pressure'?5:1.8));
      ctx.strokeStyle=color;ctx.lineWidth=e.type==='boss_phase'?2:1;ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.5,0,0,TAU);ctx.stroke();
      if(!reduced&&e.stage!=='windup')for(let i=0;i<(e.type==='support'?3:5);i++){const a=i*TAU/5,px=p.x+Math.cos(a)*r,py=p.y+Math.sin(a)*r*.5-age*8;ctx.fillStyle=color;ctx.fillRect(Math.round(px),Math.round(py),2,2);}
      if(e.damage>0&&e.type!=='death')this.label(`${e.type==='heal'?'+':'−'}${Math.ceil(e.damage)}`,p.x,p.y-(reduced?4:age*16),color,9);
    }ctx.restore();
  }}
  drawCompass(){const ctx=this.ctx,x=this.camera.width-33,y=33,r=16;ctx.fillStyle='#10292ceb';ctx.beginPath();ctx.arc(x,y+2,28,0,TAU);ctx.fill();ctx.strokeStyle='#517b68';ctx.stroke();ctx.font='11px Pixel, monospace';ctx.textAlign='center';ctx.textBaseline='middle';for(const [name,dx,dz]of[['北',0,-1],['南',0,1],['西',-1,0],['东',1,0]]){const c=Math.cos(this.camera.yaw),s=Math.sin(this.camera.yaw),px=x+(dx*c-dz*s)*r,py=y+(dx*s+dz*c)*r*S;ctx.fillStyle=name==='北'?COLORS.gold:'#8cb5a1';ctx.fillText(name,Math.round(px),Math.round(py));}ctx.fillStyle=COLORS.mint;ctx.fillRect(x-1,y-1,3,3);ctx.fillStyle='#9bb7a4';ctx.fillText(`${Math.round(wrapAngle(this.camera.yaw)*180/Math.PI)}°`,x,y+23);}
  drawDrones(){for(const drone of this.state.battle?.drones||[]){const blend=1-this.interpolation,x=drone.x+.5-(drone.motion?.dx||0)*blend,z=drone.z+.5-(drone.motion?.dz||0)*blend,h=drone.h-(drone.motion?.dh||0)*blend,p=this.p(x,z,h),tail=this.p(x-Math.sin(drone.facing)*.95,z-Math.cos(drone.facing)*.95,h);line(this.ctx,[tail,p],'#8bfff4b0',2);this.realtime?.addDrone(drone,{x,z,h},this.entityMotion.clock);if(!this.realtime){this.ctx.fillStyle=COLORS.ivory;this.ctx.fillRect(p.x-2,p.y-2,4,4);}}}
  render(time=performance.now(),events=[]){
    const state=this.state;if(!state)return this.renderFrame(time,events);
    // Read-only, synchronous drawing shares one rules cache and always drops it.
    Rules.beginRulesFrame(state);try{return this.renderFrame(time,events);}finally{Rules.endRulesFrame(state);}
  }
  renderFrame(time,events){const delta=clamp((time-this.lastTime)/1000,0,.05);this.lastTime=time;if(this.keys.size)this.cameraTravel=null;const moving=this.interactive&&(this.advanceCamera(time)||cameraStep(this.camera,this.keys,delta));if(moving)this.dirty=true;if(this.fastTerrain!==moving){this.fastTerrain=moving;this.dirty=true;}const visualTime=this.selection.reducedMotion?0:time;if(!this.state?.terrain){this.drawBackground();return;}
    const surface=this.terrainPreviewState(),model=this.reliefFor(surface);this.realtime?.prepareState(this.state);this.realtime?.begin(this.camera,surface.terrain,this.canvas.width,this.canvas.height,model);this.overlays=[];
    const rev=surface.terrain.revision??surface.terrainRevision;if(this.dirty||rev!==this.terrainRevision||this.relief!==model||this.surfaceState!==surface||this.paintVersion!==this.realtime?.paintVersion||this.realtime?.ready&&!this.gpuTerrain&&this.realtime.paintLandscape||this.paintedPlan!==this.routePlan()||this.paintedPreview!==(this.selection.terrainTool?this.selection.preview?.paths:null)){this.buildTerrain(surface,model);this.updateHover();}this.entityMotion.update(this.state,events,time,this.interpolation);this.entityFrames=[];this.consumeEvents(events,this.entityMotion.clock);this.worldLabels=[];this.entityBoxes=[];this.drawBackground();if(this.state.phase!=='battle'||this.selection.terrainTool)this.drawRoutes(visualTime);const placement=this.deploymentVerdict();this.drawRangeFill(placement);this.drawSelectionGround(placement);
    const core=Rules.coreOf(this.state),items=[{depth:this.depth(core.x+.5,core.z+.5),kind:'core'}];for(const e of Rules.entriesOf(this.state))items.push({depth:this.depth(e.x+.5,e.z+.5),kind:'entry',value:this.entryStatus(e)});for(const u of this.state.units||[])if(u.x!=null&&u.z!=null){const g=this.entityGeometry(u);items.push({depth:g.depth,kind:'unit',value:u});}for(const e of this.state.battle?.enemies||[])items.push({depth:this.depth(e.x+.5,e.z+.5),kind:'enemy',value:e});for(const death of this.entityMotion.deaths)items.push({depth:this.depth(death.entity.x+.5,death.entity.z+.5),kind:'death',value:death});items.sort((a,b)=>a.depth-b.depth);for(const item of items){if(item.kind==='core'||item.kind==='entry'){const e=item.kind==='core'?core:item.value,g={x:e.x+.5,z:e.z+.5,h:this.heightAt(e.x,e.z),depth:item.depth},p=this.p(g.x,g.z,g.h);this.drawOccluded(g,p,this.camera.scale*(item.kind==='core'?9:5),()=>item.kind==='core'?this.drawCore(visualTime):this.drawEntry(e,visualTime));}else this.drawEntityItem(item);}
    this.drawSelection(placement);this.drawDrones();if(this.realtime?.flush())this.ctx.drawImage(this.realtime.canvas,0,0,this.camera.width,this.camera.height);for(const overlay of this.overlays)overlay();this.overlays=[];
    this.drawEffects(this.entityMotion.clock);this.drawSurgeTelegraphs();this.drawWorldLabels();this.drawCompass();this.updateHoveredEnemy();if(this.realtime&&!this.realtime.ready&&!this.errors.length)this.label("正在载入精细模型……",this.camera.width/2,24,COLORS.mint,12);if(this.errors.length)this.label(this.errors[0],this.camera.width/2,20,COLORS.coral,12);
  }
  destroy(){for(const remove of this.listeners)remove();this.observer.disconnect();this.keys.clear();this.effects=[];this.images.clear();this.entityMotion.reset();this.entityFrames=[];for(const surface of [this.shadowLayer,this.shadowMask,this.rangeLayer,this.groundPaint,this.entityLayer,...(this.groundMaskCache?.masks.values()||[])])if(surface)surface.width=surface.height=0;this.realtime?.destroy();}
}
import {difficultyProfile} from '../core/difficulty.js';
