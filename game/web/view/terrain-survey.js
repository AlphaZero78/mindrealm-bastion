import {DIRECTIONS} from '../core/rules.js';

// The same five inks appear on the editing surface and in its key.
export const heightInks=['#536e8c','#4dabc0','#96b56c','#deb269','#c899c7'];
export const compassNames=['北','东','南','西'];

// Place a number inside every contiguous terrace, with repeat marks across large areas.
function labelSites({size,cells},stride){
  const seen=new Uint8Array(cells.length),sites=[],repeats=[];
  for(let start=0;start<cells.length;start++){
    if(seen[start])continue;
    const level=cells[start].h,region=[start];seen[start]=1;
    let sumX=0,sumZ=0;
    for(let k=0;k<region.length;k++){
      const i=region[k],x=i%size,z=Math.floor(i/size);sumX+=x;sumZ+=z;
      for(const d of DIRECTIONS){
        const nx=x+d.x,nz=z+d.z,j=nz*size+nx;
        if(nx<0||nx>=size||nz<0||nz>=size||seen[j]||cells[j].h!==level)continue;
        seen[j]=1;region.push(j);
      }
    }
    const cx=sumX/region.length,cz=sumZ/region.length;let best=start,score=Infinity;
    for(const i of region){
      const x=i%size,z=Math.floor(i/size),distance=(x-cx)**2+(z-cz)**2;
      if(distance<score){score=distance;best=i;}
      if(region.length>stride*stride&&x%stride===Math.floor(stride/2)&&z%stride===Math.floor(stride/2))repeats.push(i);
    }
    sites.push({index:best,area:region.length});
  }
  sites.sort((a,b)=>b.area-a.area);
  return [...sites.map(site=>site.index),...repeats];
}

function cellPath(ctx,points){
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
  ctx.closePath();
}

export function paintTerrainSurvey(field,ctx,state){
  const {terrain}=state,{size,cells}=terrain,tiles=field.tiles,camera=field.camera;
  // Paint the annotation separately so a foreground cliff can mask the ink behind it.
  const layer=field.surveyLayer??=document.createElement('canvas');
  if(layer.width!==field.cache.width)layer.width=field.cache.width;
  if(layer.height!==field.cache.height)layer.height=field.cache.height;
  const ink=layer.getContext('2d');ink.setTransform(layer.width/camera.width,0,0,layer.height/camera.height,0,0);
  ink.clearRect(0,0,camera.width,camera.height);
  for(const tile of tiles){
    if(tile.box.right<0||tile.box.bottom<0||tile.box.left>camera.width||tile.box.top>camera.height)continue;
    if(tile.sides.length){
      ink.globalCompositeOperation='destination-out';ink.fillStyle='#000';
      for(const side of tile.sides){cellPath(ink,side.p);ink.fill();}
      ink.globalCompositeOperation='source-over';
    }
    const {x,z,h,q}=tile;cellPath(ink,q);ink.fillStyle=heightInks[h]+(h===0?'84':'a3');ink.fill();
    ink.strokeStyle='#12212a77';ink.lineWidth=.65;ink.stroke();
    const perEdge=q.length/4;
    for(let edge=0;edge<4;edge++){
      const d=DIRECTIONS[edge],nx=x+d.x,nz=z+d.z;
      if(nx<0||nx>=size||nz<0||nz>=size||cells[nz*size+nx].h>=h)continue;
      ink.beginPath();ink.moveTo(q[edge*perEdge].x,q[edge*perEdge].y);
      for(let k=1;k<=perEdge;k++){const p=q[(edge*perEdge+k)%q.length];ink.lineTo(p.x,p.y);}
      ink.strokeStyle='#15202ae6';ink.lineWidth=2.8;ink.stroke();ink.strokeStyle=heightInks[h];ink.lineWidth=1.45;ink.stroke();
    }
    if(tile.ramp>=0)field.drawRamp(ink,tile);
  }
  const stride=Math.max(4,Math.ceil(115/camera.scale)),revision=terrain.revision??0;
  let layout=field.surveyLayout;
  if(!layout||layout.terrain!==terrain||layout.revision!==revision||layout.stride!==stride){
    layout=field.surveyLayout={terrain,revision,stride,sites:labelSites(terrain,stride)};
  }
  const occupied=[],fontSize=Math.max(11,Math.min(15,Math.round(camera.scale*.55)));
  ink.font='bold '+fontSize+'px Arial, sans-serif';ink.textAlign='center';ink.textBaseline='middle';
  for(const i of layout.sites){
    if(cells[i].ramp>=0||cells[i].protected)continue;
    const x=i%size,z=Math.floor(i/size),p=field.groundPoint(x+.5,z+.5);
    if(p.x<9||p.y<10||p.x>camera.width-9||p.y>camera.height-10||occupied.some(o=>Math.abs(o.x-p.x)<57&&Math.abs(o.y-p.y)<29))continue;
    occupied.push(p);const h=cells[i].h,b=fontSize+4;
    ink.beginPath();ink.arc(p.x,p.y,b*.54,0,2*Math.PI);ink.fillStyle='#14232deb';ink.fill();
    ink.strokeStyle=heightInks[h];ink.lineWidth=1.25;ink.stroke();
    ink.fillStyle='#fff5df';ink.fillText(String(h),p.x,p.y-.4);
  }
  ctx.drawImage(layer,0,0,camera.width,camera.height);
}

export function paintRampArrow(field,ctx,origin,direction,valid){
  const d=DIRECTIONS[direction];if(!d)return;
  const {size}=field.state.terrain,nx=origin.x+d.x,nz=origin.z+d.z;if(nx<0||nx>=size||nz<0||nz>=size)return;
  const from=field.groundPoint(origin.x+.5,origin.z+.5),to=field.groundPoint(nx+.5,nz+.5);
  const dx=to.x-from.x,dy=to.y-from.y,distance=Math.hypot(dx,dy);if(distance<2)return;
  const ux=dx/distance,uy=dy/distance,w=Math.min(6,distance*.29);
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);
  ctx.moveTo(to.x-ux*w*1.5-uy*w,to.y-uy*w*1.5+ux*w);ctx.lineTo(to.x,to.y);ctx.lineTo(to.x-ux*w*1.5+uy*w,to.y-uy*w*1.5-ux*w);
  ctx.strokeStyle='#15212b';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle=valid?'#fff1a5':'#ff887e';ctx.lineWidth=2.6;ctx.stroke();ctx.restore();
}
