import {bindChoicePreview} from './view/choice-preview.js';
import {revealContent} from './view/interface-motion.js';
import {bindRouteTrace} from './view/route-trace.js';
import {readout} from './view/readouts.js';
import {routeFacts} from './field-report.js';
import {availableNodes} from './core/state.js';
import {messengers,relics} from './core/content.js';
import {escapeHTML as e,labels,icon,contentIcon} from './ui.js';
import {controlIcon as mark} from './view/control-icons.js';

const gap=170, firstColumn=196, nexusColumn=65;
const column=floor=>firstColumn+floor*gap;
const laneY=lane=>16+17*lane;
const typeOf=node=>node.originalType==='unknown'||node.type==='event'?'unknown':node.type;
const two=value=>String(value).padStart(2,'0');
const chapters=['第一幕','第二幕','第三幕'];
const routeTypes=['battle','elite','unknown','shop','camp','workshop','treasure','boss'];

// The saved frontier is authoritative, including in tutorials and resumed expeditions.
export function reachableRouteNodes(state){
  const nodes=new Map(state.maps[state.act].nodes.map(node=>[node.id,node]));
  const queue=availableNodes(state),seen=new Set(queue.map(node=>node.id));
  for(let i=0;i<queue.length;i++)for(const id of queue[i].next){
    const node=nodes.get(id);
    if(!node||node.completed||seen.has(id))continue;
    seen.add(id);queue.push(node);
  }
  return seen;
}

export function routeBody(state,practice=false){
  const map=state.maps[state.act],available=availableNodes(state),ids=new Set(available.map(n=>n.id)),reachable=reachableRouteNodes(state);
  const floor=available[0]?.floor??state.floor,room=practice?null:state.nexus?.[state.act];
  const width=column(Math.max(0,map.floors-1))+118,byId=new Map(map.nodes.map(n=>[n.id,n]));
  function edge(from,to,status){
    return `<path class="route-edge ${status}" data-from="${e(from?.id||'nexus')}" data-to="${e(to.id)}" vector-effect="non-scaling-stroke"/>`;
  }
  const lines=map.nodes.flatMap(from=>from.next.map(id=>{
    const to=byId.get(id),status=from.completed&&to.completed?'visited':from.completed&&ids.has(id)?'open':'future';
    return edge(from,to,status);
  }));
  if(room)for(const node of map.nodes.filter(n=>n.floor===0))lines.push(edge(null,node,node.completed?'visited':ids.has(node.id)?'open':'future'));
  const nodes=map.nodes.map(node=>{
    const type=typeOf(node),can=ids.has(node.id),status=can?'available':node.completed?'completed':'locked';
    return `<button type="button" class="map-node ${type} ${status}" data-action="map-node" data-id="${e(node.id)}" tabindex="${can?0:-1}" aria-describedby="route-tooltip" aria-pressed="false" aria-label="第${node.floor+1}层，第${node.lane+1}道，${labels[type]}，${can?'可进入':node.completed?'已完成':reachable.has(node.id)?'后续可达':'当前路线不可达'}" style="left:${column(node.floor)}px;top:${laneY(node.lane)}%">
      <span class="route-symbol">${icon(type,'route-sticker')}</span><span class="route-node-label">${labels[type]}</span>${node.completed?'<span class="node-check">✓</span>':''}</button>`;
  }).join('');
  const ticks=Array.from({length:map.floors},(_,i)=>`<span class="route-tick ${i===floor?'now':''}" style="left:${column(i)}px">${two(i+1)}</span>`).join('');
  const legend=routeTypes.map(type=>`<span>${icon(type)}${labels[type]}</span>`).join('');
  const messenger=messengers[room?.messenger],gift=relics[room?.choice];
  const origin=room?`<button class="route-nexus" type="button" data-action="nexus-recap" style="left:${nexusColumn}px" aria-label="心神枢纽 · ${e(messenger?.name||'本幕入口')} · ${e(gift?.name||'已越过本幕入口')}" title="${e(gift?.name||'已越过本幕入口')}">
    <span class="nexus-seal">${messenger?contentIcon('messengers',messenger.id):icon('gift')}</span><strong>心神枢纽</strong><small>${e(messenger?.name||'已越过')}</small></button>`:'';
  return `<div class="journey">
    <header class="journey-head"><div class="journey-title"><span>${practice?'引导练习':chapters[state.act]}</span><h2>${e(map.name)}</h2></div>
      <div class="journey-position"><strong>${readout('route-layer',floor+1,'two')}</strong><span>/ ${two(map.floors)} 层</span></div>
      <div class="route-tools">${practice?'':`<button class="route-locate" type="button" data-action="boss-intel" aria-label="本幕首领情报">${mark('boss')}<span class="route-boss-label"><span>本幕</span>首领情报</span></button>`}
        <button class="route-locate" type="button" data-route-locate aria-label="回到当前位置" title="回到当前位置">${mark('locate')}<span>当前位置</span></button></div></header>
    <div class="journey-layout"><div class="route-reader-canvas">
      <div class="map-scroll interactive" id="map-scroll" aria-label="分支路线，从左向右推进"><div class="route-map" style="width:${width}px">
        <div class="route-frontier" style="left:${column(floor)}px"><span>可前往</span></div>
        <svg class="connections" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <defs><marker id="route-arrowhead" markerUnits="userSpaceOnUse" viewBox="0 0 15 14" markerWidth="15" markerHeight="14" refX="14" refY="7" orient="auto">
            <path d="M1 1.1 Q.2.8.7 1.8 L3.8 7 .7 12.2 Q.2 13.2 1 12.9 L13.6 7.6 Q14.6 7 13.6 6.4Z"/></marker></defs>
          ${lines.join('')}<g class="route-trace"><path class="route-ink" marker-end="url(#route-arrowhead)"/></g>
        </svg>
        ${origin}${nodes}
        <div class="route-ruler" aria-hidden="true">${ticks}</div>
      </div></div>
      <footer class="route-key"><span><i class="completed-key"></i>已走过</span><span><i class="open-key"></i>可前往</span><span><i></i>后续路线</span><small>拖动或滚轮浏览</small></footer>
    </div>
    <aside class="route-inspector" aria-label="路线情报">
      <div id="route-tooltip" class="route-detail" role="region" aria-label="节点详情" tabindex="-1" hidden></div>
      <div class="route-reader-intro"><div class="reader-emblem">${mark('map')}</div><h3>选择下一站</h3>
        <p>第 ${floor+1} 层有 ${available.length} 个可选节点。选中后可查看去向，再决定是否前往。</p>
        <div class="atlas-legend">${legend}</div></div>
    </aside></div></div>`;
}
export function mapDetail(state,id,pinned=false,reachable=reachableRouteNodes(state)){
  const map=state.maps[state.act],node=map.nodes.find(n=>n.id===id);
  if(!node)return '';
  const can=availableNodes(state).some(n=>n.id===id),type=typeOf(node),status=node.completed?'已完成':can?'可前往':reachable.has(id)?'后续可达':'当前路线不可达';
  const next=map.nodes.filter(n=>node.next.includes(n.id)).sort((a,b)=>a.lane-b.lane);
  return `<header class="route-detail-heading"><div class="route-type-badge">${icon(type)}</div><div><small>第 ${two(node.floor+1)} 层 · 第 ${node.lane+1} 道</small><h3>${labels[type]}</h3></div></header>
  <p class="reader-status">${pinned&&can?'已选定 · 可前往':status}</p><dl class="route-facts">${routeFacts(state,node)}
  <div><dt>后续去向</dt><dd class="route-exits">${next.map(n=>`<span>${n.lane<node.lane?'↗':n.lane>node.lane?'↘':'→'} ${labels[typeOf(n)]} · 第 ${n.lane+1} 道</span>`).join('')||'本幕终点'}</dd></div></dl>
  ${can&&pinned?`<button type="button" class="btn route-commit primary" data-action="enter" data-id="${e(id)}">进入节点 ${mark('arrow')}</button>`:`<small class="route-entry-hint">${can?'点击地图上的节点选定路线':status}</small>`}`;
}

export function bindJourney(root,state,previous){
  const sc=root.querySelector('#map-scroll'),tip=root.querySelector('#route-tooltip');
  if(!sc||!tip)return null;
  const nodes=state.maps[state.act].nodes,buttons=new Map([...sc.querySelectorAll('.map-node')].map(b=>[b.dataset.id,b]));
  const edges=[...sc.querySelectorAll('.route-edge')];
  const intro=tip.nextElementSibling;
  let inspected=null,pinned=null,briefed=null,wasPinned=false,linked=[],drag=null,suppress=false;
  let animation=0,aim=0,visibleLeft=0,lastFrame=0;
  const reduced=()=>root.classList.contains('reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const origins=new Map(buttons),nexus=sc.querySelector('.route-nexus');
  if(nexus)origins.set('nexus',nexus);
  const available=availableNodes(state),frontier=new Set(available.map(node=>node.id)),reachable=reachableRouteNodes(state);
  const floor=available[0]?.floor??state.floor;
  const departure=nodes.find(node=>node.completed&&node.floor===floor-1)?.id||(nexus?'nexus':null);
  const trace=bindRouteTrace(sc.querySelector('.connections'),origins,departure,frontier,reachable,reduced);
  const clampLeft=x=>Math.max(0,Math.min(sc.scrollWidth-sc.clientWidth,x));
  const currentColumn=()=>floor===0?0:column(floor)-Math.max(sc.clientWidth*.25,gap+45);
  function stop(){cancelAnimationFrame(animation);animation=0;}
  function advance(time){
    const dt=Math.min(64,Math.max(1,time-lastFrame));lastFrame=time;
    visibleLeft+=(aim-visibleLeft)*(1-Math.exp(-dt/82));
    if(Math.abs(aim-visibleLeft)<.6){sc.scrollLeft=aim;animation=0;return;}
    sc.scrollLeft=visibleLeft;animation=requestAnimationFrame(advance);
  }
  function glide(left){
    aim=clampLeft(left);
    if(reduced()||Math.abs(sc.scrollLeft-aim)<.6){stop();sc.scrollLeft=aim;return;}
    if(!animation){visibleLeft=sc.scrollLeft;lastFrame=performance.now();animation=requestAnimationFrame(advance);}
  }
  function reveal(button){
    const center=button.offsetLeft,pad=Math.min(sc.clientWidth*.26,104);
    if(center<sc.scrollLeft+pad)glide(center-pad);
    else if(center>sc.scrollLeft+sc.clientWidth-pad)glide(center-sc.clientWidth+pad);
  }
  function updateReader(){
    const next=inspected||pinned,pin=!!next&&next===pinned;
    if(next===briefed&&pin===wasPinned)return;
    if(next!==briefed){
      for(const element of linked)element.classList.remove('is-linked');
      linked=[];
      if(next&&reachable.has(next.dataset.id))for(const edge of edges){
        const {from,to}=edge.dataset,id=next.dataset.id;if(from!==id&&to!==id)continue;
        if(!reachable.has(to)||(from===departure?!frontier.has(to):!reachable.has(from)))continue;
        linked.push(edge);const other=buttons.get(from===id?to:from);if(other)linked.push(other);
      }
      for(const element of linked)element.classList.add('is-linked');
    }
    briefed=next;wasPinned=pin;tip.hidden=!next;
    if(next){tip.innerHTML=mapDetail(state,next.dataset.id,pin,reachable);tip.scrollTop=0;revealContent(tip);}
    else{tip.replaceChildren();revealContent(intro);}
  }
  const preview=bindChoicePreview(sc,'.map-node','is-inspected',button=>{
    inspected=button;
    trace.to(button?.dataset.id);
    updateReader();
  });
  function pin(button){
    if(pinned!==button){
      if(pinned){pinned.classList.remove('is-pinned');pinned.setAttribute('aria-pressed','false');}
      pinned=button;
      if(pinned){pinned.classList.add('is-pinned');pinned.setAttribute('aria-pressed','true');}
    }
    updateReader();
  }
  function clearPreview(){preview.clear();trace.to(null);}
  function reset(){clearPreview();pin(null);}
  function locate(){reset();glide(currentColumn());}
  root.querySelector('[data-route-locate]').addEventListener('click',locate);
  sc.addEventListener('scroll',preview.refresh,{passive:true});
  sc.addEventListener('keydown',event=>{
    const current=nodes.find(n=>buttons.get(n.id)===event.target);if(!current)return;
    if(event.key==='Home'){event.preventDefault();locate();buttons.get(availableNodes(state)[0]?.id)?.focus({preventScroll:true});return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();let choices;
    if(event.key==='ArrowRight')choices=nodes.filter(n=>current.next.includes(n.id));
    else if(event.key==='ArrowLeft')choices=nodes.filter(n=>n.next.includes(current.id));
    else choices=nodes.filter(n=>n.floor===current.floor&&(event.key==='ArrowUp'?n.lane<current.lane:n.lane>current.lane));
    choices.sort((a,b)=>Math.abs(a.lane-current.lane)-Math.abs(b.lane-current.lane));
    if(choices.length){reset();const target=buttons.get(choices[0].id);target.focus({preventScroll:true});reveal(target);}
  });
  sc.addEventListener('wheel',event=>{
    if(event.ctrlKey||drag)return;
    const delta=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
    if(!delta)return;event.preventDefault();
    const unit=event.deltaMode===1?18:event.deltaMode===2?sc.clientWidth:1;
    glide((animation?aim:sc.scrollLeft)+delta*unit);
  },{passive:false});
  sc.addEventListener('pointerdown',event=>{
    stop();suppress=false;
    if(event.pointerType==='touch'||![0,2].includes(event.button))return;
    if(event.button===2)event.preventDefault();
    drag={x:event.clientX,left:sc.scrollLeft,id:event.pointerId,moved:false,at:performance.now(),velocity:0};
  });
  sc.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const dx=event.clientX-drag.x,scale=sc.getBoundingClientRect().width/sc.clientWidth||1;
    if(!drag.moved&&Math.abs(dx)<5)return;
    if(!drag.moved){preview.clear();drag.moved=true;sc.setPointerCapture(event.pointerId);sc.classList.add('dragging');}
    const before=sc.scrollLeft,now=performance.now();sc.scrollLeft=drag.left-dx/scale;
    const dt=Math.max(8,now-drag.at);drag.velocity=dt>100?0:.38*drag.velocity+.62*(sc.scrollLeft-before)/dt;drag.at=now;
  });
  const end=event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const release=drag;drag=null;suppress=release.moved;sc.classList.remove('dragging');
    if(sc.hasPointerCapture(event.pointerId))sc.releasePointerCapture(event.pointerId);
    if(event.type==='pointerup'&&release.moved&&performance.now()-release.at<90)glide(sc.scrollLeft+Math.max(-300,Math.min(300,release.velocity*115)));
  };
  sc.addEventListener('pointerup',end);sc.addEventListener('pointercancel',end);sc.addEventListener('lostpointercapture',end);
  sc.addEventListener('pointerleave',()=>{if(drag&&!drag.moved)drag=null;});
  sc.addEventListener('contextmenu',e=>e.preventDefault());
  sc.addEventListener('click',e=>{if(suppress&&e.detail!==0){suppress=false;e.preventDefault();e.stopPropagation();}else if(!e.target.closest('button'))reset();},true);
  if(previous){sc.scrollLeft=previous.left;if(previous.id)pin(buttons.get(previous.id)||null);}else sc.scrollLeft=clampLeft(currentColumn());
  return {get selectedId(){return pinned?.dataset.id;},snapshot:()=>({id:pinned?.dataset.id,left:sc.scrollLeft}),locate,clearPreview,dispose(){stop();trace.dispose();},
    select(button,keyboard=false){pin(button);trace.to(button.dataset.id);if(keyboard)tip.querySelector('.route-commit')?.focus({preventScroll:true});},
    dismiss(){if(tip.hidden)return false;const focus=tip.contains(document.activeElement)?briefed:null;reset();if(focus){focus.focus({preventScroll:true});preview.clear();}return true;}
  };
}
