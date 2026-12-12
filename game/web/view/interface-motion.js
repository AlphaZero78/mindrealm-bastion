const easing='cubic-bezier(.42,0,.24,1)';
const entrances=new WeakMap();
const departing=new Map();
let fieldDeparture=null;

function allowsMotion(element){
  return !!element?.isConnected&&!document.hidden&&!document.body.classList.contains('reduce-motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Animate just the new contents. Interactive controls retain their actual hit areas throughout.
export function revealContent(element,offset=0){
  if(!element)return;
  const running=entrances.get(element);
  const opacity=running?Number(getComputedStyle(element).opacity):.48;
  running?.cancel();entrances.delete(element);
  if(!allowsMotion(element)||!element.animate)return;
  const from={opacity},to={opacity:1};
  if(offset){from.translate=`0 ${offset}px`;to.translate='0 0';}
  const animation=element.animate([from,to],{id:'interface-reveal',duration:175,easing});
  entrances.set(element,animation);
  animation.oncancel=animation.onfinish=()=>{if(entrances.get(element)===animation)entrances.delete(element);};
}

// Briefly keep the old dock or inspector in its last painted position. The new
// battlefield and all hit targets take their final dimensions synchronously.
export function fadeDepartingPanel(panel,snapshots){
  if(!allowsMotion(panel)||!panel.animate)return;
  const rect=panel.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const key=panel.classList.contains('battle-dock')?'dock':'inspector';
  departing.get(key)?.();
  let copy;
  try{copy=snapshots.cloneLayer(panel);}catch{return;}
  const zoom=rect.width/panel.offsetWidth,wrapper=document.createElement('div');
  wrapper.className='battle-screen';wrapper.inert=true;wrapper.setAttribute('aria-hidden','true');
  Object.assign(wrapper.style,{position:'fixed',inset:'auto',left:rect.left/zoom+'px',top:rect.top/zoom+'px',width:rect.width/zoom+'px',height:rect.height/zoom+'px',zoom,display:'block',margin:0,padding:0,overflow:'hidden',background:'transparent',pointerEvents:'none',zIndex:3});
  Object.assign(copy.clone.style,{inset:'0',width:'100%',height:'100%',maxWidth:'none',maxHeight:'none',containerType:'normal'});
  wrapper.append(copy.clone);document.body.append(wrapper);
  for(const [node,left,top] of copy.scroll){node.scrollLeft=left;node.scrollTop=top;}
  const animation=wrapper.animate([{opacity:1},{opacity:0}],{duration:155,easing});
  const finish=()=>{wrapper.remove();if(departing.get(key)===finish)departing.delete(key);};
  departing.set(key,finish);animation.onfinish=animation.oncancel=finish;
}
export function finishInterfaceMotion(){
  for(const finish of departing.values())finish();
  fieldDeparture?.();
  for(const animation of document.getAnimations())if(['interface-reveal','archive-reflow'].includes(animation.id))animation.cancel();
}

// When a drawer changes the battlefield bounds, the old projection moves with
// the terrain until the new frame takes over. Native picking always uses the live canvas.
export function bridgeFieldFrame(field,next,contentsChanged=false){
  const canvas=field.canvas,old=canvas.getBoundingClientRect();
  if(!allowsMotion(canvas)||!canvas.animate||(!contentsChanged&&Math.abs(next.width-old.width)+Math.abs(next.height-old.height)+Math.abs(next.left-old.left)+Math.abs(next.top-old.top)<3)||!old.width||!next.width)return null;
  const frame=document.createElement('canvas'),density=Math.min(1,1100/canvas.width,720/canvas.height);
  frame.width=Math.max(1,Math.round(canvas.width*density));frame.height=Math.max(1,Math.round(canvas.height*density));
  const ctx=frame.getContext('2d');if(!ctx)return null;
  ctx.drawImage(canvas,0,0,frame.width,frame.height);
  const scale=field.camera.scale*old.width/field.camera.width;
  if(fieldDeparture){
    // Retarget the composite that was actually on screen during a rapid toggle.
    const previous=canvas.nextElementSibling;
    if(previous?.classList.contains('field-resize-frame')){
      const r=previous.getBoundingClientRect();
      ctx.globalAlpha=Number(getComputedStyle(previous).opacity);
      ctx.drawImage(previous,(r.left-old.left)*frame.width/old.width,(r.top-old.top)*frame.height/old.height,r.width*frame.width/old.width,r.height*frame.height/old.height);
    }
    fieldDeparture();
  }
  frame.className='field-resize-frame';frame.inert=true;frame.setAttribute('aria-hidden','true');
  Object.assign(frame.style,{position:'fixed',left:old.left+'px',top:old.top+'px',width:old.width+'px',height:old.height+'px',pointerEvents:'none',zIndex:1,transformOrigin:'center'});
  canvas.after(frame);
  return ()=>{
    const dx=next.left+next.width/2-old.left-old.width/2,dy=next.top+next.height/2-old.top-old.height/2;
    const ratio=field.camera.scale*next.width/field.camera.width/scale;
    const animation=frame.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale('+ratio+')'}],{duration:185,easing});
    const finish=()=>{
      canvas.removeEventListener('pointerdown',finish,true);canvas.removeEventListener('dragover',finish,true);
      animation.oncancel=animation.onfinish=null;animation.cancel();frame.remove();frame.width=frame.height=0;
      if(fieldDeparture===finish)fieldDeparture=null;
    };
    fieldDeparture=finish;animation.oncancel=animation.onfinish=finish;
    canvas.addEventListener('pointerdown',finish,true);canvas.addEventListener('dragover',finish,true);
  };
}

export function railPositions(root){
  const positions=new Map();
  for(const rail of root.querySelectorAll('[data-switch-rail][data-rail-visible]')){
    positions.set(rail.dataset.switchRail,getComputedStyle(rail,'::after').transform);
  }
  return positions;
}

// The marker is a painted pseudo-element. It never adds a tab stop or a second hit target.
export function syncRails(root,previous=null){
  for(const rail of root.querySelectorAll('[data-switch-rail]')){
    const selected=rail.querySelector(':scope > [aria-pressed="true"],:scope > .active');
    if(!selected||!selected.offsetWidth){rail.removeAttribute('data-rail-visible');continue;}
    const vertical=rail.dataset.railAxis==='y';
    const segment=rail.dataset.switchRail==='warehouse';
    if(segment){
      rail.style.setProperty('--rail-width',selected.offsetWidth+'px');
      rail.style.setProperty('--rail-height',selected.offsetHeight+'px');
    }
    const x=selected.offsetLeft+(segment?0:vertical?2:(selected.offsetWidth-22)/2);
    const y=selected.offsetTop+(segment?0:vertical?(selected.offsetHeight-22)/2:selected.offsetHeight-3);
    const end=`translate(${x}px,${y}px)`;
    if(!rail.hasAttribute('data-rail-ready')){
      rail.style.setProperty('--rail-position',previous?.get(rail.dataset.switchRail)||end);
      getComputedStyle(rail,'::after').transform;
      rail.setAttribute('data-rail-ready','');
    }
    rail.style.setProperty('--rail-position',end);
    rail.setAttribute('data-rail-visible','');
  }
}

// Route vertical mouse wheels only while this shelf overflows. Horizontal
// trackpad gestures, Shift+wheel and browser zoom retain their native behavior.
export function bindWarehouse(row){
  if(!row)return;
  row.addEventListener('wheel',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||!event.deltaY||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    if(row.scrollWidth<=row.clientWidth)return;
    event.preventDefault();
    const unit=event.deltaMode===1?18:event.deltaMode===2?row.clientWidth:1;
    const delta=event.deltaY*unit;
    row.scrollBy({left:delta,behavior:Math.abs(delta)>=45&&allowsMotion(row)?'smooth':'instant'});
  },{passive:false});
  row.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||!event.target.matches('.unit-card'))return;
    const card=event.target;
    const next={ArrowLeft:card.previousElementSibling,ArrowRight:card.nextElementSibling,Home:row.firstElementChild,End:row.lastElementChild}[event.key];
    if(!next?.matches?.('.unit-card'))return;
    event.preventDefault();next.focus({preventScroll:true});
    next.scrollIntoView({block:'nearest',inline:'nearest',behavior:allowsMotion(row)?'smooth':'instant'});
  });
}

const scrollAreas=['.content-screen','.node-content','.debrief-scroll','.warehouse-row','.battle-sidebar','.battle-dock','.route-inspector'];
const tradeCards='.service-unit[data-unit],.shop-product,.shop-service,.unit-card,.market-balance,.choice-card:has([data-action="unlock-content"])';
function controlKey(element){
  if(!element)return '';
  if(element.id)return '#'+CSS.escape(element.id);
  if(!element.hasAttribute('data-action'))return '';
  return ['action','uid','id','key','index','tab','shelf','tool','dir','speed','kind'].filter(k=>element.dataset[k]!==undefined).map(k=>'[data-'+k+'="'+CSS.escape(element.dataset[k])+'"]').join('');
}
export function matchingControl(root,original){
  const key=controlKey(original);return key?root.querySelector(key):null;
}
function cardKey(card){
  return card.dataset.unit||controlKey(card)||controlKey(card.querySelector('[data-action]'))||card.className;
}
export function rememberPage(root){
  const scroll=[];
  for(const selector of scrollAreas){
    const el=root.querySelector(selector);if(el&&(el.scrollTop||el.scrollLeft))scroll.push([selector,el.scrollTop,el.scrollLeft]);
  }
  return {scroll,focus:root.contains(document.activeElement)?document.activeElement:null,cards:new Map([...root.querySelectorAll(tradeCards)].map(card=>[cardKey(card),card.textContent]))};
}
export function restorePage(root,state){
  if(!state)return;
  for(const [selector,top,left] of state.scroll){const el=root.querySelector(selector);if(el){el.scrollTop=top;el.scrollLeft=left;}}
  if(!root.inert&&state.focus)matchingControl(root,state.focus)?.focus({preventScroll:true});
  for(const card of root.querySelectorAll(tradeCards)){
    const old=state.cards.get(cardKey(card));
    if(old!==card.textContent&&card.offsetWidth)revealContent(card);
  }
}

// Filter results take effect immediately. Only previously visible cards need
// positions or fading copies; offscreen archive entries do no animation work.
export function filterArchive(grid,matches,snapshots){
  const cards=[...grid.querySelectorAll(':scope > .codex-entry')],animate=allowsMotion(grid);
  const view=grid.closest('.content-screen').getBoundingClientRect(),prior=new Map(),leaving=[],entering=new Set();
  const keepers=new Set(cards.filter(matches)),count=keepers.size;
  if(cards.every(card=>card.hidden!==keepers.has(card)))return count;
  for(const card of cards){
    const keep=keepers.has(card);
    if(card.hidden&&keep)entering.add(card);
    if(animate&&!card.hidden){
      const rect=card.getBoundingClientRect();
      if(rect.bottom>view.top&&rect.top<view.bottom){
        if(keep)prior.set(card,rect);
        else{const {clone}=snapshots.cloneLayer(card);leaving.push({clone,rect,zoom:rect.width/card.offsetWidth||1});}
      }
    }
  }
  for(const card of cards){
    if(animate)for(const action of card.getAnimations())if(action.id==='archive-reflow')action.cancel();
    card.hidden=!keepers.has(card);
  }
  if(!animate)return count;
  for(const card of cards){
    if(card.hidden)continue;
    const rect=card.getBoundingClientRect();if(rect.top>=view.bottom||rect.bottom<=view.top)continue;
    const old=prior.get(card);
    if(!old){if(entering.has(card))revealContent(card);continue;}
    const dx=old.left-rect.left,dy=old.top-rect.top;
    const scale=rect.width/card.offsetWidth||1;
    if(Math.abs(dx)+Math.abs(dy)>1)card.animate([{translate:dx/scale+'px '+dy/scale+'px'},{translate:'0 0'}],{id:'archive-reflow',duration:190,easing});
  }
  departing.get('archive')?.();
  if(leaving.length){
    const layer=document.createElement('div');layer.className='archive-screen';layer.inert=true;layer.setAttribute('aria-hidden','true');
    Object.assign(layer.style,{position:'fixed',inset:'0',clipPath:'inset('+Math.max(0,view.top)+'px 0 '+Math.max(0,innerHeight-view.bottom)+'px)',pointerEvents:'none',zIndex:3});
    for(const {clone,rect,zoom} of leaving){
      Object.assign(clone.style,{position:'absolute',zoom,left:rect.left/zoom+'px',top:rect.top/zoom+'px',width:rect.width/zoom+'px',height:rect.height/zoom+'px',translate:'none'});
      layer.append(clone);
    }
    document.body.append(layer);
    const animation=layer.animate([{opacity:1},{opacity:0}],{duration:135,easing});
    const finish=()=>{layer.remove();if(departing.get('archive')===finish)departing.delete('archive');};
    departing.set('archive',finish);animation.onfinish=animation.oncancel=finish;
  }
  return count;
}
