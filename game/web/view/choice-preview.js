// A preview belongs to the pointer or to keyboard focus. Committing a choice is handled by the caller.
export function bindChoicePreview(group,selector,activeClass,change){
  let active=null,source=null,point=null;
  const item=target=>{
    const match=target?.closest?.(selector);
    return match&&group.contains(match)?match:null;
  };
  function display(next,kind){
    if(!next)kind=null;
    if(next===active&&kind===source)return;
    active?.classList.remove(activeClass);
    active=next;source=kind;
    active?.classList.add(activeClass);
    change(active);
  }
  function clear(){
    point=null;display(null,null);
  }
  function pointAt(event){
    if(event.pointerType==='touch'||event.buttons)return;
    point={x:event.clientX,y:event.clientY};
    display(item(event.target),'pointer');
  }
  function focus(target){
    point=null;display(item(target),'keyboard');
  }
  group.addEventListener('pointermove',pointAt);
  group.addEventListener('pointerout',event=>{
    if(event.pointerType==='touch'||!point)return;
    if(!event.relatedTarget?.nodeType||!group.contains(event.relatedTarget)){clear();return;}
    display(item(event.relatedTarget),'pointer');
  });
  group.addEventListener('pointerleave',()=>{if(point)clear();});
  group.addEventListener('pointercancel',clear);
  group.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')clear();});
  group.addEventListener('focusin',event=>{
    const next=item(event.target);
    if(next?.matches(':focus-visible'))focus(next);
  });
  group.addEventListener('focusout',()=>{if(source==='keyboard')clear();});
  group.addEventListener('keydown',event=>{
    if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(event.key)&&item(event.target))focus(event.target);
  });
  return {clear,refresh(){
    if(point)display(item(group.ownerDocument.elementFromPoint(point.x,point.y)),'pointer');
  }};
}
