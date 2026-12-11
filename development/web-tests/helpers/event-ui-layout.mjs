// Browser-only assertions for the shared event presentation.
export function eventUISizing(){
 return [...document.querySelectorAll('.event-aperture,.event-title-ribbon,.event-prose,.run-hud')].map(el=>{
  const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
  const snap=value=>Math.round(value*100)/100;
  return {class:el.className,x:snap(rect.x),y:snap(rect.y),width:snap(rect.width),height:snap(rect.height),fontSize:style.fontSize};
 });
}
export function eventUISizingStable(before,after){
 return before.length===after.length&&before.every((item,index)=>item.class===after[index].class&&item.fontSize===after[index].fontSize&&['x','y','width','height'].every(key=>Math.abs(item[key]-after[index][key])<=.25));
}
export function eventLayoutIssues(){
 const stage=document.querySelector('.event-stage');if(!stage)return[{reason:'event stage missing'}];
 const issues=[],rect=stage.getBoundingClientRect(),image=stage.querySelector('.event-cg'),fog=stage.querySelector('.event-atmosphere');
 if(stage.scrollTop||stage.scrollLeft||getComputedStyle(stage).overflow!=='clip')issues.push({reason:'oversized fog must not make the stage scroll when an option is focused'});
 const aperture=stage.querySelector('.event-aperture'),frame=aperture.getBoundingClientRect();
 const portrait=matchMedia('(max-width:650px) and (orientation:portrait)').matches;
 if(frame.width<rect.width*.84||frame.height<rect.height*(portrait?.15:.68))issues.push({reason:'the illustration must remain visible',frame:frame.toJSON()});
 if(!aperture||getComputedStyle(aperture).maskImage==='none'||!getComputedStyle(fog).filter.includes('blur(')||fog.currentSrc!==image.currentSrc)issues.push({reason:'scene aperture or matching atmosphere is missing'});
 const story=stage.querySelector('.event-story'),storyStyle=getComputedStyle(story);
 if(storyStyle.backgroundColor!=='rgba(0, 0, 0, 0)'||parseFloat(storyStyle.borderLeftWidth)>0)issues.push({reason:'story body gained an enclosing panel'});
 if(/查看并确认选择|选择\s*0[1-9]/.test(stage.querySelector('.event-options').textContent))issues.push({reason:'obsolete choice labels remain'});
 for(const el of document.querySelectorAll('.event-story,.event-title-ribbon,.event-prose,.event-choice,.event-outcome,.event-option-title,.event-choice.is-armed .event-material,.resource.depth')){
  const r=el.getBoundingClientRect();
  const rail=el.closest('.event-options-wrap'),scrollable=rail&&rail.scrollHeight>rail.clientHeight+1;
  if(r.left<-.75||r.right>innerWidth+.75||(!scrollable&&(r.top<-.75||r.bottom>innerHeight+.75))||el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2)issues.push({reason:'content clipped',class:el.className,rect:r.toJSON(),content:[el.scrollWidth,el.scrollHeight],client:[el.clientWidth,el.clientHeight]});
 }
 for(const choice of stage.querySelectorAll('.event-choice')){
  const title=choice.querySelector('.event-option-title'),button=choice.querySelector('.event-choice-button'),fold=button.querySelector('.event-fold');
  const armed=choice.classList.contains('is-armed');
  if(!title?.textContent.trim()||choice.querySelectorAll('button').length!==1)issues.push({reason:'each choice needs one titled action'});
  if(button.disabled!==!choice.querySelector('.event-choice-hint').hidden)issues.push({reason:'unavailable reason disagrees with button state'});
  if(button.getAttribute('aria-expanded')!==String(armed)||fold.getAttribute('aria-hidden')===String(armed)||(armed&&button.disabled))issues.push({reason:'the inline preview and action must agree'});

 }
 if(stage.querySelectorAll('.event-choice.is-armed').length>1)issues.push({reason:'only one event action can await confirmation'});
 return issues;
}
