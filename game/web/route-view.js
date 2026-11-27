import {availableNodes} from './core/state.js';
import {acts,messengers} from './core/content.js';
import {escapeHTML as e,labels} from './ui.js';
import {controlIcon as mark} from './view/control-icons.js';

const gap=170, firstColumn=157;
const column=floor=>firstColumn+floor*gap;
const laneY=lane=>16+17*lane;
const typeOf=node=>node.originalType==='unknown'||node.type==='event'?'unknown':node.type;
const two=value=>String(value).padStart(2,'0');
const chapters=['第一幕','第二幕','第三幕'];
const routeTypes=['battle','elite','unknown','shop','camp','workshop','treasure','boss'];

export function routeBody(state,practice=false){
  const map=state.maps[state.act],available=availableNodes(state),ids=new Set(available.map(n=>n.id));
  const floor=available[0]?.floor??state.floor,room=practice?null:state.nexus?.[state.act];
  const width=column(Math.max(0,map.floors-1))+118,byId=new Map(map.nodes.map(n=>[n.id,n]));
  function edge(from,to,x,y,status){
    const end=column(to.floor),height=laneY(to.lane),mid=(x+end)/2;
    return `<path class="route-edge ${status}" ${from?'data-from="'+e(from.id)+'"':''} data-to="${e(to.id)}" d="M ${x} ${y} C ${mid} ${y}, ${mid} ${height}, ${end} ${height}" vector-effect="non-scaling-stroke"/>`;
  }
  const lines=map.nodes.flatMap(from=>from.next.map(id=>{
    const to=byId.get(id),status=from.completed&&to.completed?'visited':from.completed&&ids.has(id)?'open':'future';
    return edge(from,to,column(from.floor),laneY(from.lane),status);
  }));
  if(room)for(const node of map.nodes.filter(n=>n.floor===0))lines.push(edge(null,node,37,50,node.completed?'visited':ids.has(node.id)?'open':'future'));
  const nodes=map.nodes.map(node=>{
    const type=typeOf(node),can=ids.has(node.id),status=can?'available':node.completed?'completed':'locked';
    return `<button type="button" class="map-node ${type} ${status}" data-action="map-node" data-id="${e(node.id)}" tabindex="${can?0:-1}" aria-describedby="route-tooltip" aria-pressed="false" aria-label="第${node.floor+1}层，第${node.lane+1}道，${labels[type]}，${can?'可进入':node.completed?'已完成':'可查看'}" style="left:${column(node.floor)}px;top:${laneY(node.lane)}%">
      <span class="route-symbol">${mark(type,'route-sticker')}</span><span class="route-node-label">${labels[type]}</span>${node.completed?'<span class="node-check">✓</span>':''}</button>`;
  }).join('');
  const ticks=Array.from({length:map.floors},(_,i)=>`<span class="route-tick ${i===floor?'now':''}" style="left:${column(i)}px">${two(i+1)}</span>`).join('');
  const legend=routeTypes.map(type=>`<span>${mark(type)}${labels[type]}</span>`).join('');
  return `<div class="journey">
    <header class="journey-head"><div class="journey-title"><span>${practice?'引导练习':chapters[state.act]}</span><h2>${e(map.name)}</h2></div>
      <div class="journey-position"><strong>${two(floor+1)}</strong><span>/ ${two(map.floors)} 层</span></div>
      <div class="route-tools">${practice?'':`<button class="route-locate" type="button" data-action="boss-intel">${mark('boss')}本幕首领情报</button>`}
        <button class="route-locate" type="button" data-route-locate>${mark('locate')}当前位置</button></div></header>
    <div class="journey-layout"><div class="route-reader-canvas">
      <div class="map-scroll interactive" id="map-scroll" aria-label="分支路线，从左向右推进"><div class="route-map" style="width:${width}px">
        <div class="route-frontier" style="left:${column(floor)}px"><span>可前往</span></div>
        <svg class="connections" viewBox="0 0 ${width} 100" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>
        ${room?`<button class="route-nexus" type="button" data-action="nexus-recap" title="心神枢纽 · ${e(messengers[room.messenger]?.name||'本幕起点')}">${mark('depth')}<span>枢纽</span></button>`:''}${nodes}<div class="route-ruler" aria-hidden="true">${ticks}</div>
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
export function mapDetail(state,id,pinned=false){
  const map=state.maps[state.act],node=map.nodes.find(n=>n.id===id);
  if(!node)return '';
  const can=availableNodes(state).some(n=>n.id===id),type=typeOf(node),status=node.completed?'已完成':can?'可前往':'尚未抵达';
  const next=map.nodes.filter(n=>node.next.includes(n.id)).sort((a,b)=>a.lane-b.lane);
  return `<header class="route-detail-heading"><div class="route-type-badge">${mark(type)}</div><div><small>第 ${two(node.floor+1)} 层 · 第 ${node.lane+1} 道</small><h3>${labels[type]}</h3></div></header>
  <p class="reader-status">${status}</p><dl class="route-facts"><div><dt>风险</dt><dd>${e(node.risk)}</dd></div><div><dt>收益</dt><dd>${e(node.reward)}</dd></div>
  <div><dt>后续去向</dt><dd class="route-exits">${next.map(n=>`<span>${n.lane<node.lane?'↗':n.lane>node.lane?'↘':'→'} ${labels[typeOf(n)]} · 第 ${n.lane+1} 道</span>`).join('')||'本幕终点'}</dd></div></dl>
  ${can&&pinned?`<button type="button" class="btn route-commit primary" data-action="enter" data-id="${e(id)}">进入节点 ${mark('arrow')}</button>`:`<small class="route-entry-hint">${can?'点击地图上的节点选定路线':status}</small>`}`;
}

export function bindJourney(root,state,previous){
  const sc=root.querySelector('#map-scroll'),tip=root.querySelector('#route-tooltip');
  if(!sc||!tip)return null;
  const nodes=state.maps[state.act].nodes,buttons=new Map([...sc.querySelectorAll('.map-node')].map(b=>[b.dataset.id,b]));
  const edges=[...sc.querySelectorAll('.route-edge')];
  let inspected=null,pinned=null,linked=[],drag=null,suppress=false,pointerNode=null;
  const position=()=>{const floor=availableNodes(state)[0]?.floor??state.floor;sc.scrollLeft=Math.max(0,column(floor)-sc.clientWidth*.24);};
  function hide(){
    if(inspected)inspected.classList.remove('is-inspected');
    if(pinned){pinned.classList.remove('is-pinned');pinned.setAttribute('aria-pressed','false');}
    for(const element of linked)element.classList.remove('is-linked');
    linked=[];inspected=null;pinned=null;tip.hidden=true;tip.replaceChildren();
  }
  function show(button,pin=false){
    if(!button||drag?.moved||pinned&&!pin||inspected===button&&!pin)return;
    hide();inspected=button;button.classList.add('is-inspected');
    if(pin){pinned=button;button.classList.add('is-pinned');button.setAttribute('aria-pressed','true');}
    for(const edge of edges){
      const {from,to}=edge.dataset,id=button.dataset.id;if(from!==id&&to!==id)continue;
      linked.push(edge);const other=buttons.get(from===id?to:from);if(other)linked.push(other);
    }
    for(const e of linked)e.classList.add('is-linked');
    tip.innerHTML=mapDetail(state,button.dataset.id,pin);tip.hidden=false;tip.scrollTop=0;
  }
  function locate(){hide();position();pointerNode=null;}
  root.querySelector('[data-route-locate]').addEventListener('click',locate);
  sc.addEventListener('pointerover',event=>{if(event.pointerType==='touch')return;const n=event.target.closest('.map-node');if(n!==pointerNode){pointerNode=n;if(n)show(n);}});
  sc.addEventListener('pointerleave',()=>{pointerNode=null;});
  sc.addEventListener('focusin',event=>show(event.target.closest('.map-node')));
  sc.addEventListener('keydown',event=>{
    const current=nodes.find(n=>buttons.get(n.id)===event.target);if(!current)return;
    if(event.key==='Home'){event.preventDefault();locate();buttons.get(availableNodes(state)[0]?.id)?.focus({preventScroll:true});return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();let choices;
    if(event.key==='ArrowRight')choices=nodes.filter(n=>current.next.includes(n.id));
    else if(event.key==='ArrowLeft')choices=nodes.filter(n=>n.next.includes(current.id));
    else choices=nodes.filter(n=>n.floor===current.floor&&(event.key==='ArrowUp'?n.lane<current.lane:n.lane>current.lane));
    choices.sort((a,b)=>Math.abs(a.lane-current.lane)-Math.abs(b.lane-current.lane));
    if(choices.length){hide();const target=buttons.get(choices[0].id);target.focus({preventScroll:true});target.scrollIntoView({block:'nearest',inline:'nearest'});}
  });
  sc.addEventListener('wheel',event=>{
    if(event.ctrlKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    event.preventDefault();sc.scrollLeft+=event.deltaY*(event.deltaMode===1?18:event.deltaMode===2?sc.clientWidth:1);
  },{passive:false});
  sc.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch'||![0,2].includes(event.button))return;
    if(event.button===2)event.preventDefault();drag={x:event.clientX,left:sc.scrollLeft,id:event.pointerId,moved:false};suppress=false;
  });
  sc.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const dx=event.clientX-drag.x,scale=sc.getBoundingClientRect().width/sc.clientWidth||1;
    if(!drag.moved&&Math.abs(dx)<5)return;
    if(!drag.moved){hide();drag.moved=true;sc.setPointerCapture(event.pointerId);sc.classList.add('dragging');}
    sc.scrollLeft=drag.left-dx/scale;
  });
  const end=event=>{if(!drag||drag.id!==event.pointerId)return;suppress=drag.moved;drag=null;sc.classList.remove('dragging');if(sc.hasPointerCapture(event.pointerId))sc.releasePointerCapture(event.pointerId);};
  sc.addEventListener('pointerup',end);sc.addEventListener('pointercancel',end);sc.addEventListener('lostpointercapture',end);
  sc.addEventListener('pointerleave',()=>{if(drag&&!drag.moved)drag=null;});
  sc.addEventListener('contextmenu',e=>e.preventDefault());
  sc.addEventListener('click',e=>{if(suppress){suppress=false;e.preventDefault();e.stopPropagation();}else if(!e.target.closest('button'))hide();},true);
  if(previous){sc.scrollLeft=previous.left;if(previous.id)show(buttons.get(previous.id),true);}else position();
  return {get selectedId(){return pinned?.dataset.id;},snapshot:()=>({id:pinned?.dataset.id,left:sc.scrollLeft}),locate,
    select(button,keyboard=false){show(button,true);if(keyboard)tip.querySelector('.route-commit')?.focus({preventScroll:true});},
    dismiss(){if(tip.hidden)return false;const focus=tip.contains(document.activeElement)?inspected:null;hide();if(focus){focus.focus({preventScroll:true});hide();}return true;}
  };
}
