// Work in the map's own CSS pixels. Arc lengths, route strokes and the SVG marker
// then share the same geometry at every aspect ratio and interface scale.
const samples=48;
const mix=(a,b,t)=>a+(b-a)*t;

function point(curve,t){
  const {a,b,c,d}=curve,u=1-t;
  return {x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y};
}
function tangent(curve,t){
  const {a,b,c,d}=curve,u=1-t;
  return {x:3*(u*u*(b.x-a.x)+2*u*t*(c.x-b.x)+t*t*(d.x-c.x)),y:3*(u*u*(b.y-a.y)+2*u*t*(c.y-b.y)+t*t*(d.y-c.y))};
}
function measure(a,d){
  const b={x:mix(a.x,d.x,.44),y:mix(a.y,d.y,.10)},c={x:mix(a.x,d.x,.68),y:mix(a.y,d.y,.80)};
  const curve={a,b,c,d,lengths:[0],length:0};
  let prior=a;
  for(let i=1;i<=samples;i++){
    const next=point(curve,i/samples);
    curve.length+=Math.hypot(next.x-prior.x,next.y-prior.y);
    curve.lengths.push(curve.length);prior=next;
  }
  return curve;
}
function parameter(curve,distance){
  if(distance<=0)return 0;
  if(distance>=curve.length)return 1;
  const lengths=curve.lengths;
  let lo=0,hi=samples;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<distance)lo=mid;else hi=mid;}
  return (lo+(distance-lengths[lo])/(lengths[hi]-lengths[lo]))/samples;
}
// An exact subcurve of the original cubic. marker-end consequently follows the
// derivative at the growing tip, including while an unfinished stroke retracts.
function section(curve,start,end,move){
  const t0=parameter(curve,start),t1=parameter(curve,end),span=(t1-t0)/3;
  const a=point(curve,t0),d=point(curve,t1),v=tangent(curve,t0),w=tangent(curve,t1);
  const xy=(x,y)=>x.toFixed(2)+' '+y.toFixed(2);
  return (move?'M'+xy(a.x,a.y):'')+'C'+xy(a.x+v.x*span,a.y+v.y*span)+' '+xy(d.x-w.x*span,d.y-w.y*span)+' '+xy(d.x,d.y);
}

export function bindRouteTrace(svg,buttons,departure,reduced){
  const map=svg.parentElement,layer=svg.querySelector('.route-trace'),ink=layer.querySelector('path');
  const edges=[...svg.querySelectorAll('.route-edge')].map(path=>({path,from:path.dataset.from,to:path.dataset.to}));
  const outgoing=new Map(),incoming=new Map();
  for(const edge of edges){
    if(!outgoing.has(edge.from))outgoing.set(edge.from,[]);
    if(!incoming.has(edge.to))incoming.set(edge.to,[]);
    outgoing.get(edge.from).push(edge);incoming.get(edge.to).push(edge);
  }
  let shown=[],wanted=[],distance=0,target=null,frame=0,fade=0,width=0,height=0;
  let legs=[],started=0;

  function pathFrom(from,to){
    const queue=[from],via=new Map([[from,null]]);
    for(let i=0;i<queue.length&&!via.has(to);i++)for(const edge of outgoing.get(queue[i])||[]){
      if(via.has(edge.to))continue;
      via.set(edge.to,edge);queue.push(edge.to);
    }
    if(!via.has(to))return null;
    const result=[];
    for(let edge=via.get(to);edge;edge=via.get(edge.from))result.push(edge);
    return result.reverse();
  }
  function routeTo(id){
    // Prefer extending the branch under inspection, especially where routes merge.
    const last=wanted.at(-1),onward=outgoing.get(last?.to)?.find(edge=>edge.to===id);
    if(last?.to===id)return wanted;
    if(onward)return [...wanted,onward];
    const reachable=pathFrom(departure,id);
    if(wanted[0]?.from===departure||!reachable?.length)for(let i=wanted.length;i>0;i--){
      const tail=pathFrom(wanted[i-1].to,id);
      if(tail)return wanted.slice(0,i).concat(tail);
    }
    if(reachable?.length)return reachable;
    // When inspecting an earlier or unreachable node, show a real incoming
    // connection from the map. This also works for the completed departure.
    const local=incoming.get(id)||[];
    const entry=local.find(e=>e.path.classList.contains('visited'))||local.reduce((best,e)=>!best||e.curve.length<best.curve.length?e:best,null);
    return entry?[entry]:[];
  }
  const startOf=route=>route[0]?.curve.a.radius||0;
  const endOf=route=>route.reduce((sum,e)=>sum+e.curve.length,0)-(route.at(-1)?.curve.d.radius||0);
  function paint(route,at){
    shown=route;distance=at;
    let remaining=at,d='';
    for(const edge of route){
      const curve=edge.curve,from=d?0:startOf(route),to=Math.min(remaining,curve.length);
      if(to<=from+.015)break;
      d+=section(curve,from,to,!d);
      remaining-=curve.length;
      if(remaining<=0)break;
    }
    if(d)ink.setAttribute('d',d);else ink.removeAttribute('d');
  }
  function advance(now){
    while(legs.length){
      const leg=legs[0],t=Math.min(1,Math.max(0,(now-started)/leg.ms));
      paint(leg.route,mix(leg.from,leg.to,(1-Math.cos(Math.PI*t))/2));
      if(t<1)return;
      started+=leg.ms;legs.shift();
    }
    paint(wanted,endOf(wanted));
  }
  function tick(now){
    frame=0;
    if(reduced()){legs=[];paint(wanted,endOf(wanted));return;}
    advance(now);if(legs.length)frame=requestAnimationFrame(tick);
  }
  function settle(){cancelAnimationFrame(frame);frame=0;legs=[];}
  function clear(){
    wanted=[];paint([],0);
  }
  function to(id){
    id=id||null;if(id===target)return;
    const now=performance.now();
    if(legs.length)advance(now);
    settle();clearTimeout(fade);target=id;
    if(!id){
      layer.removeAttribute('data-target');
      // Crossing empty pixels between buttons can outlast the visual fade.
      // Keep the endpoint briefly so the next connected node extends from it.
      fade=setTimeout(clear,520);
      return;
    }
    const next=routeTo(id);
    if(!next.length){layer.removeAttribute('data-target');clear();return;}
    wanted=next;layer.setAttribute('data-target',id);
    const end=endOf(next);
    if(reduced()){paint(next,end);return;}
    let common=0;
    for(let i=0;i<Math.min(shown.length,next.length)&&shown[i]===next[i];i++)common+=next[i].curve.length;
    const fork=Math.min(distance,common,end),back=Math.max(fork,startOf(shown)),forward=Math.max(fork,startOf(next));
    if(distance>back+.1)legs.push({route:shown,from:distance,to:back,ms:Math.min(270,100+(distance-back)*.65)});
    if(end>forward+.1)legs.push({route:next,from:forward,to:end,ms:Math.min(590,190+(end-forward)*.85)});
    started=now;tick(now);
  }
  function layout(){
    const w=map.clientWidth,h=map.clientHeight;
    if(!w||!h||(w===width&&h===height))return;
    width=w;height=h;svg.setAttribute('viewBox','0 0 '+w+' '+h);
    const locations=new Map();
    for(const [id,button] of buttons){
      const seal=button.querySelector('.route-symbol,.nexus-seal');
      locations.set(id,{x:button.offsetLeft,y:button.offsetTop,radius:seal.offsetWidth/2+2});
    }
    for(const edge of edges){
      const curve=measure(locations.get(edge.from),locations.get(edge.to));
      edge.curve=curve;
      edge.path.setAttribute('d',section(curve,curve.a.radius,curve.length-curve.d.radius,true));
    }
    settle();
    if(target)paint(wanted,endOf(wanted));else clear();
  }
  layout();
  const observer=new ResizeObserver(layout);observer.observe(map);
  return {to,dispose(){settle();clearTimeout(fade);observer.disconnect();}};
}
