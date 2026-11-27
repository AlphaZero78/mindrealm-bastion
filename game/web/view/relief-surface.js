import {hashSeed,towers} from '../core/content.js';
import {onField,unitFootprint} from '../core/rules.js';

// Geometry uses game heights. Both renderers convert the vertical axis by 0.95.
// The inner lattice has four intervals per tile; distant scenery uses longer edges.
export const RELIEF_STEP=4;
export const RELIEF_Y=.95;
export const ROCK_MAPS={
 diffuse:'/assets/third_party/polyhaven/rocky_terrain_02/rocky_terrain_02_diff_1k.jpg',
 normal:'/assets/third_party/polyhaven/rocky_terrain_02/rocky_terrain_02_nor_gl_1k.jpg'
};
export const BOULDER_MODEL='/assets/third_party/polyhaven/boulder_01/field-boulder.glb';
const margins=[32,24,18,14,11,8,6,4,3,2,1];
const palettes=[
 {earth:[149,91,69],sand:[224,161,98],shale:[93,95,133],summit:[232,191,146],haze:[39,42,66]},
 {earth:[106,91,112],sand:[187,136,99],shale:[84,109,155],summit:[205,205,224],haze:[35,41,70]},
 {earth:[116,68,86],sand:[191,113,94],shale:[94,80,134],summit:[228,168,147],haze:[43,32,57]}
];
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
function random(x,z,seed){
 let h=Math.imul(x,1597334677)^Math.imul(z,3812015801)^seed;
 h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
 return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x,z,seed){
 const i=Math.floor(x),j=Math.floor(z),u=smooth(x-i),v=smooth(z-j);
 return mix(mix(random(i,j,seed),random(i+1,j,seed),u),mix(random(i,j+1,seed),random(i+1,j+1,seed),u),v);
}

export function foundationKey(units){
 let key='';
 for(const u of units||[])if(onField(u))key+='|'+[u.uid,u.type,u.x,u.z,u.rotation||0,u.hp>0?1:0].join(',');
 return key;
}

function foundations(state){
 const core=state.terrain.core,sites=[],n=state.terrain.size;
 if(core){const width=core.size||3;sites.push({x:core.x+.5,z:core.z+.5,w:width,d:width,kind:'core',ruin:false});}
 for(const unit of state.units||[]){
  if(!onField(unit))continue;
  const [w,d]=unitFootprint(unit);
  sites.push({x:unit.x+w/2,z:unit.z+d/2,w,d,kind:towers[unit.type]?.role||'support',ruin:unit.hp<=0});
 }
 const nearby=Array.from({length:n*n},()=>[]);
 for(const site of sites){
  site.h=state.terrain.cells[clamp(Math.floor(site.z),0,n-1)*n+clamp(Math.floor(site.x),0,n-1)].h;
  for(let z=Math.max(0,Math.floor(site.z-site.d/2-2));z<Math.min(n,Math.ceil(site.z+site.d/2+2));z++){
   for(let x=Math.max(0,Math.floor(site.x-site.w/2-2));x<Math.min(n,Math.ceil(site.x+site.w/2+2));x++)nearby[z*n+x].push(site);
  }
 }
 return {sites,nearby};
}

function foundationTracks(sites){
 const tracks=[],strip=(path,width,rise,color)=>tracks.push({path,width,rise,color});
 for(const site of sites){
  const {x,z,w,d,kind,ruin}=site,metal=(ruin?'#453847':kind==='support'?'#78adc9':'#ac815e'),stripe=(ruin?'#4b3c45':'#e1aa65');
  const a=w/2+.17,b=d/2+.17;
  for(const sx of [-1,1])for(const sz of [-1,1]){
   strip([[x+sx*(a-.55),z+sz*b],[x+sx*(a-.2),z+sz*b],[x+sx*a,z+sz*(b-.2)],[x+sx*a,z+sz*(b-.55)]],.16,.12,metal);
  }
  if(kind==='support'||kind==='core'){
   for(const sign of [-1,1])for(const offset of [-.11,.11]){
    const path=Array.from({length:10},(_,i)=>{const t=i/9;return [x+sign*(a-.1+t*1.52),z+offset+sign*(.28+.26*Math.sin(t*2.7))];});
    strip(path,.09,.058,metal);
   }
  }else{
   for(const sign of [-1,1])for(let i=0;i<3;i++){
    const zz=z+sign*(b+.15+i*.22);strip([[x-.48,zz],[x,zz],[x+.48,zz]],kind==='melee' ? .16 : .09,.045,i===0?stripe:metal);
   }
  }
 }
 return tracks;
}

function axisIndex(axis,point,n){
 if(point>=0&&point<n)return margins.length+Math.floor(point*RELIEF_STEP);
 let lo=0,hi=axis.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(axis[mid]>point)hi=mid;else lo=mid;}
 return lo;
}

export function createRelief(state){
 const terrain=state.terrain,n=terrain.size,cells=terrain.cells,seed=hashSeed(String(state.seed||'terrain'));
 const palette=palettes[state.act]||palettes[0],{sites,nearby}=foundations(state);
 const axis=Float32Array.from([...margins.map(v=>-v),...Array.from({length:n*RELIEF_STEP+1},(_,i)=>i/RELIEF_STEP),...margins.slice().reverse().map(v=>n+v)]);
 const width=axis.length,count=width*width,position=new Float32Array(count*3),normal=new Float32Array(count*3);
 const heights=new Float32Array(count);
 const color=new Uint8Array(count*3),surfaceData=new Uint8Array(count*3),index=new (count>65535?Uint32Array:Uint16Array)((width-1)**2*6);
 const cell=(x,z)=>cells[clamp(z,0,n-1)*n+clamp(x,0,n-1)].h;
 const blurred=new Float32Array(n*n),kernel=[1,4,6,4,1];
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  let sum=0;for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)sum+=cell(x+dx,z+dz)*kernel[dx+2]*kernel[dz+2];
  blurred[z*n+x]=sum/256;
 }
 const shoulder=(x,z)=>blurred[clamp(z,0,n-1)*n+clamp(x,0,n-1)];
 const directions=[[0,-1],[1,0],[0,1],[-1,0]],ramps=new Map();
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const source=cells[z*n+x],dir=directions[source.ramp];if(!dir||cell(x+dir[0],z+dir[1])!==source.h+1)continue;
  const ramp={x:x+.5,z:z+.5,dx:dir[0],dz:dir[1],h:source.h};
  for(let j=Math.max(0,z-1);j<=Math.min(n-1,z+1);j++)for(let i=Math.max(0,x-1);i<=Math.min(n-1,x+1);i++){
   const id=j*n+i;if(!ramps.has(id))ramps.set(id,[]);ramps.get(id).push(ramp);
  }
 }
 function heightAt(x,z){
  const i=axisIndex(axis,x,n),j=axisIndex(axis,z,n),a=j*width+i;
  const u=clamp((x-axis[i])/(axis[i+1]-axis[i])),v=clamp((z-axis[j])/(axis[j+1]-axis[j]));
  if(u+v<=1)return heights[a]+(heights[a+1]-heights[a])*u+(heights[a+width]-heights[a])*v;
  const far=heights[a+width+1];
  return far+(heights[a+width]-far)*(1-u)+(heights[a+1]-far)*(1-v);
 }
 let k=0;
 for(let iz=0;iz<width;iz++)for(let ix=0;ix<width;ix++){
  const i=iz*width+ix,x=axis[ix],z=axis[iz],out=Math.max(0,-x,-z,x-n,z-n);
  const broad=noise(x*.135,z*.135,seed),grit=noise(x*1.8,z*1.8,seed+4);
  // Warp the interpolant near borders only. Cell centres and authored cliffs
  // survive edits; contacts between ordinary neighbours become rock shoulders.
  const wx=x-.5+(noise(x*.31,z*.31,seed+1)-.5)*.68*Math.cos(Math.PI*x)**2;
  const wz=z-.5+(noise(x*.31,z*.31,seed+2)-.5)*.68*Math.cos(Math.PI*z)**2;
  const cx=Math.floor(wx),cz=Math.floor(wz),a=cell(cx,cz),b=cell(cx+1,cz),c=cell(cx,cz+1),d=cell(cx+1,cz+1);
  const u=wx-cx,v=wz-cz,blend=(l,r,t)=>mix(l,r,Math.abs(l-r)>1.55?smooth((t-.38)/.24):smooth(t));
  const authored=blend(blend(a,b,u),blend(c,d,u),v),steep=Math.max(a,b,c,d)-Math.min(a,b,c,d)>1;
  const soft=mix(mix(shoulder(cx,cz),shoulder(cx+1,cz),u),mix(shoulder(cx,cz+1),shoulder(cx+1,cz+1),u),v);
  const h=steep?authored:mix(authored,soft,.52);
  const folded=Math.abs(noise(x*.52,z*.52,seed+3)*2-1);
  let y=h+(broad-.5)*(.18+.34*Math.min(2,h))+(grit-.5)*(.07+.12*Math.min(2,h))+folded*.16*Math.min(h,2);
  if(out){const ridge=1-Math.abs(noise(x*.077,z*.077,seed+11)*2-1);y=mix(y,-.65+ridge**2*(2.7+5*broad)+grit*.4,smooth(out/4));}
  const cellIndex=clamp(Math.floor(z),0,n-1)*n+clamp(Math.floor(x),0,n-1);
  let wear=0;
  for(const ramp of ramps.get(cellIndex)||[]){
   const along=(x-ramp.x)*ramp.dx+(z-ramp.z)*ramp.dz,across=(x-ramp.x)*ramp.dz-(z-ramp.z)*ramp.dx;
   const weight=smooth((.53-Math.abs(across))/.22)*smooth((along+.46)/.32)*smooth((1.35-along)/.34);
   y=mix(y,ramp.h+smooth((along+.22)/1.1),weight);wear=Math.max(wear,weight);
  }
  let pad=0,site=null;
  for(const s of nearby[cellIndex]){
   const dx=Math.max(0,Math.abs(x-s.x)-s.w/2),dz=Math.max(0,Math.abs(z-s.z)-s.d/2),dist=Math.hypot(dx,dz);
   const weight=1-smooth((dist-.12)/(s.kind==='core'?1.55:1.15));
   if(weight>pad){pad=weight;site=s;}
  }
  if(site)y=pad===1?site.h:mix(y,site.h+.13*Math.sin(Math.PI*pad),pad);
  heights[i]=y;position.set([x,y*RELIEF_Y,z],i*3);
  const exposed=smooth((h-.34)*.7+folded*.56+(broad-.5)*.95),vein=smooth((broad-.25)*1.35);
  const peak=smooth((h-1.55)*.37+folded*.48),haze=smooth(out/9)*.82;
  for(let ch=0;ch<3;ch++){
   let tint=mix(mix(palette.earth[ch],palette.sand[ch],vein),palette.shale[ch],exposed);
   tint=mix(tint,palette.summit[ch],peak);
   tint=mix(tint,palette.sand[ch],wear*.65);
   if(site)tint=mix(tint,(site.ruin?[55,46,59]:site.kind==='support'?[89,104,122]:[110,91,84])[ch],pad*.86);
   color[i*3+ch]=clamp(mix(tint,palette.haze[ch],haze)*(1+(grit-.5)*.10),0,255);
  }
  surfaceData[i*3]=pad*255;surfaceData[i*3+2]=smooth(out/8)*255;
  if(ix<width-1&&iz<width-1){const below=i+width;index[k++]=i;index[k++]=below;index[k++]=i+1;index[k++]=i+1;index[k++]=below;index[k++]=below+1;}
 }
 // Normal and horizon lighting are shared by the textured relief and the
 // software preview. The oblique sun picks out connected ridges at board zoom.
 for(let j=0;j<width;j++)for(let i=0;i<width;i++){
  const p=j*width+i,l=Math.max(0,i-1),r=Math.min(width-1,i+1),t=Math.max(0,j-1),b=Math.min(width-1,j+1);
  const dx=(position[(j*width+r)*3+1]-position[(j*width+l)*3+1])/(axis[r]-axis[l]);
  const dz=(position[(b*width+i)*3+1]-position[(t*width+i)*3+1])/(axis[b]-axis[t]);
  const inv=1/Math.hypot(dx,1,dz);normal.set([-dx*inv,inv,-dz*inv],p*3);
  let shadow=0;
  for(const step of [2,5,10,18,28]){
   const sx=Math.max(0,i-step),sz=Math.min(width-1,j+(step>>1));
   const dist=Math.hypot(axis[i]-axis[sx],axis[j]-axis[sz]);
   if(dist>.01)shadow=Math.max(shadow,(position[(sz*width+sx)*3+1]-position[p*3+1])/dist);
  }
  surfaceData[p*3+1]=Math.round(255*(1-.5*smooth((shadow-.23)/.8)));
 }
 const rocks=[],grass=[];
 for(let z=-9;z<n+9;z++)for(let x=-9;x<n+9;x++){
  const r=random(x,z,seed+81),patch=noise(x*.28,z*.28,seed+53);
  const px=x+.12+.75*random(x,z,seed+82),pz=z+.12+.75*random(x,z,seed+83);
  const i=axisIndex(axis,px,n)+axisIndex(axis,pz,n)*width;
  if(surfaceData[i*3]>12)continue;
  const outside=px<0||px>=n||pz<0||pz>=n,cellId=clamp(z,0,n-1)*n+clamp(x,0,n-1);
  if(!outside&&cells[cellId].protected)continue;
  const h=heightAt(px,pz),raised=h>.62||outside;
  if(raised&&patch>.44&&r>.58||!raised&&patch>.63&&r>.9){
   const scale=(.11+.66*r**5)*(raised?1:.43)*(outside?1.07:1),shade=1-.54*smooth(Math.max(0,-px,-pz,px-n,pz-n)/7);
   rocks.push({x:px,z:pz,y:h,s:scale,angle:patch*9+r*4,shape:(x*x+z*z)%3,shade});
   if(r>.87)rocks.push({x:px+.36,z:pz-.18,y:heightAt(px+.36,pz-.18),s:scale*.41,angle:r*6,shape:1,shade});
  }else if(patch>.51&&r<.24)grass.push({x:px,z:pz,y:h,s:.26+r*1.3,angle:patch*9});
 }
 // Contact darkening sits on the terrain, follows its slope, and is rebuilt
 // along with stones displaced by construction or a terrain edit.
 for(const rock of rocks){
  if(rock.s<.27)continue;
  const x=rock.x+rock.s*.23,z=rock.z-rock.s*.12,r=rock.s*1.15;
  for(let j=axisIndex(axis,z-r,n);j<width&&axis[j]<=z+r;j++)for(let i=axisIndex(axis,x-r,n);i<width&&axis[i]<=x+r;i++){
   const distance=Math.hypot((axis[i]-x)/r,(axis[j]-z)/r/.8);
   const idx=(j*width+i)*3;
   if(distance<1)for(let ch=0;ch<3;ch++)color[idx+ch]*=.62+.38*smooth(distance);
  }
 }
 return {terrain,axis,width,size:n,position,normal,color,surfaceData,index,sites,tracks:foundationTracks(sites),rocks,grass,palette,heightAt};
}
