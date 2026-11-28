// Follow actual controls and sample animation frames in an isolated browser.
async page=>{
 const url=new URL(page.url());
 if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use an isolated QA run');
 const checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.transitions.active&&!__mindrealm.dialogs.active&&!document.querySelector('.act-entry'));
 const click=async selector=>{await idle();await page.locator(selector).first().click();};
 const media=pref=>page.emulateMedia({reducedMotion:pref});
 await media('no-preference');await page.evaluate(()=>{__mindrealm.getSettings().reducedMotion=false;__mindrealm.render();});await idle();
 await click('[data-action="pv"]');const film=page.locator('.pv-video');
 await page.waitForFunction(()=>{const v=document.querySelector('.pv-video');return v?.readyState>=2&&!v.paused;});
 check(await film.evaluate(v=>v.videoWidth>0),'PV decodes an actual video frame');
 await click('[data-pv-close]');
 check(await film.evaluate(v=>v.paused&&v.closest('dialog').classList.contains('is-closing')),'closing the player holds the last frame as playback stops');
 await page.locator('.pv-dialog').waitFor({state:'detached'});
 check(await page.locator('[data-action="pv"]').evaluate(b=>b===document.activeElement),'PV restores keyboard focus after the dissolve');
 await click('[data-action="codex"]');await idle();
 const search=page.locator('[data-codex-search]'),cards=page.locator('#app .codex-entry'),name=await cards.nth(3).locator('h3').innerText();
 await search.fill(name);
 check(await cards.evaluateAll(ns=>ns.filter(n=>!n.hidden).length)===1&&await page.locator('body>.archive-screen[inert]').count()===1,'filtering applies to live cards immediately and fades old cards in a passive layer');
 await search.fill('');await search.fill('zzzz');await search.fill(name);
 await page.waitForTimeout(250);
 check(await cards.evaluateAll(ns=>ns.filter(n=>!n.hidden).length)===1&&await search.evaluate(n=>n===document.activeElement)&&!await page.locator('body>.archive-screen[inert]').count(),'rapid search changes settle on the last term and keep typing focus');
 await click('[data-action="menu"]');await click('[data-action="tutorial"]');await idle();
 const guide=page.locator('#tutorial-root .tutorial-guide');
 await guide.evaluate(el=>window.__priorGuide=el);await click('[data-tutorial-action="next"]');await idle();
 check(await guide.evaluate(el=>el===window.__priorGuide&&el.dataset.tutorialStep==='deploy-melee'),'a tutorial step keeps its guide and progress bar mounted');
 await click('[data-tutorial-action="exit"]');await idle();
 await page.evaluate(async()=>{
  const R=await import('/web/core/state.js'),s=R.newRun('motion-release'),q=__mindrealm;
  R.chooseNexus(s,s.nexus[0].options[0]);R.enterNode(s,R.availableNodes(s)[0].id);q.getSettings().tutorial=false;q.loadState(s);
 });await idle();
 const inventory='[data-action="inventory"]';await click(inventory);await page.waitForTimeout(220);
 await page.locator('#modal-root .modal').evaluate(el=>window.__priorDialog=el);
 await click('#modal-root [data-action="unit-info"]');
 const swap=await page.evaluate(()=>({retained:window.__priorDialog.isConnected,inert:!!window.__priorDialog.closest('[inert]'),opacity:getComputedStyle(document.querySelector('#modal-root')).opacity,live:document.querySelectorAll('[role="dialog"]').length,locked:__mindrealm.dialogs.active}));
 check(swap.retained&&swap.inert&&swap.opacity==='1'&&swap.live===1&&!swap.locked,'drilling into an inventory item keeps one backdrop, one live dialog and the departing panel');
 await page.keyboard.press('Escape');await idle();
 check(await page.locator(inventory).first().evaluate(b=>b===document.activeElement)&&!await page.locator('.dialog-exit-layer').count(),'interrupting a nested dialog releases all old layers and returns to the original opener');
 const yaw=()=>page.evaluate(()=>__mindrealm.field.camera.yaw);
 const start=await yaw();
 await click('[data-action="camera"][data-dir="right"]');
 const turns=await page.evaluate(()=>new Promise(done=>{const a=[],f=__mindrealm.field,t0=performance.now();function frame(t){a.push(f.camera.yaw);if(t-t0<400)requestAnimationFrame(frame);else done(a);}requestAnimationFrame(frame);}));
 check(new Set(turns).size>=3&&Math.abs(turns.at(-1)-start-Math.PI/4)<.0001,'rotation passes through intermediate bearings and lands at 45 degrees');
 await page.locator('[data-action="camera"][data-dir="left"]').click();await page.locator('[data-action="camera"][data-dir="right"]').click();
 await page.waitForTimeout(300);check(Math.abs(await yaw()-turns.at(-1))<.0001,'opposite rapid camera commands accumulate without overshoot');
 const canvas=page.locator('#battlefield'),box=await canvas.boundingBox(),pixel={x:box.x+box.width*.68,y:box.y+box.height*.42};
 await page.mouse.move(pixel.x,pixel.y);
 await page.evaluate(async()=>{
  const {screenToGround}=await import('/web/view/battlefield.js'),f=__mindrealm.field;
  window.__wheelFrames=new Promise(done=>f.canvas.addEventListener('wheel',event=>{
   const rect=f.canvas.getBoundingClientRect(),x=(event.clientX-rect.left)*f.camera.width/rect.width,y=(event.clientY-rect.top)*f.camera.height/rect.height;
   const sample=()=>{const p=screenToGround(x,y,0,f.camera);return [p.x,p.z,f.zoomLevel];};
   const a=[sample()],start=performance.now();function frame(t){a.push(sample());if(t-start<340)requestAnimationFrame(frame);else done(a);}requestAnimationFrame(frame);
  },{once:true,capture:true}));
 });
 await page.mouse.wheel(0,-200);const zoom=await page.evaluate(()=>__wheelFrames);
 const drift=Math.max(...zoom.map(a=>Math.hypot(a[0]-zoom[0][0],a[1]-zoom[0][1])));
 check(new Set(zoom.map(a=>a[2])).size>=3&&zoom.at(-1)[2]>zoom[0][2]&&drift<.001,'wheel zoom keeps the ground under the cursor (frames '+new Set(zoom.map(a=>a[2])).size+', drift '+drift.toFixed(4)+')');
 await click('[data-action="select-unit"]');
 const overlay=page.locator('.field-resize-frame');
 check(await overlay.count()===1&&await overlay.evaluate(n=>n.inert&&getComputedStyle(n).pointerEvents==='none')&&await page.locator('#inspector [data-unit-id]').count()===1,'opening the inspector blends the previous terrain projection without intercepting input');
 await page.keyboard.press('Escape');await page.waitForTimeout(230);
 check(!await overlay.count()&&!await page.locator('#inspector>*').count(),'closing the inspector restores the whole field and releases the old projection');
 await click('[data-action="tab-terrain"]');await click('[data-action="toggle-footer"]');await click('[data-action="toggle-footer"]');
 await page.waitForTimeout(230);check(!await page.locator('#footer-drawer').evaluate(el=>el.hidden)&&!await overlay.count(),'repeated dock changes settle at the latest layout');
 await media('reduce');await click('[data-action="camera"][data-dir="left"]');
 check(!await page.evaluate(()=>!!__mindrealm.field.cameraTravel)&&Math.abs(await yaw()-start)<.0001,'system reduced motion lands on the requested view immediately');
 await click('[data-action="toggle-footer"]');check(!await overlay.count(),'reduced motion skips the battlefield afterimage');
 await media('no-preference');
 // A parked board may be reused only while the same backing pixels still exist.
 const paintCount=async(name)=>page.evaluate(name=>{
  const f=__mindrealm.field,draw=f.render;let count=0;
  f.render=function(...args){count++;return draw.apply(this,args);};
  try{document.querySelector('[data-action="'+name+'"]').click();}finally{f.render=draw;}
  return count;
 },name);
 check(await paintCount('settings')===0,'leaving the board does no hidden battlefield draw');await idle();
 check(await paintCount('back')===0,'reopening the same board reuses the parked frame');await idle();
 await click('[data-action="settings"]');await idle();
 const preset=page.locator('#resolution-setting'),initial=await preset.inputValue();await preset.selectOption(initial==='960x540'?'1280x720':'960x540');await preset.selectOption(initial);
 check(await paintCount('back')>0,'changing the render buffer and changing it back repaints the board before it is revealed');await idle();
 await page.evaluate(async()=>{const R=await import('/web/core/state.js'),s=__mindrealm.getState();R.finishBattle(s,{won:false});__mindrealm.render();});await idle();
 check(await page.locator('.debrief-scroll').isVisible()&&await page.evaluate(()=>__mindrealm.getState().phase==='lost'),'a failed battle reaches the complete defeat screen');
 await click('[data-action="menu"]');await idle();check(await page.locator('.home-primary').isVisible(),'returning from the debrief completes the scene transition');
 return{checks,rotationFrames:new Set(turns).size,zoomFrames:new Set(zoom.map(a=>a[2])).size,backdrop:swap.opacity};
}
