async page=>{
 const url=new URL(page.url());
 if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Expected isolated QA storage');
 const errors=[],checks=[],onError=err=>errors.push(err.message);page.on('pageerror',onError);
 const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
 const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.dialogs.active&&!__mindrealm.transitions.active&&!__mindrealm.dialogs.animations.size);
 const click=async selector=>{await idle();await page.locator(selector).first().click();};
 const pause=async ms=>{if(url.searchParams.has('demo'))await page.waitForTimeout(ms);};
 try{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>document.querySelector('[data-menu-film]')?.currentTime>.1);
  check('own silent control-core footage on the menu',await page.locator('[data-menu-film]').evaluate(v=>v.muted&&v.loop&&v.currentSrc.endsWith('menu-core.mp4')));
  await pause(950);await click('[data-action="new"]');await idle();
  check('the configuration drawer pauses the city',await page.locator('[data-menu-film]').evaluate(v=>v.paused));
  await page.locator('[data-pressure-preview="2"]').hover();await pause(700);
  check('browsing locked pressure leaves the selected value alone',await page.locator('#pressure-input').inputValue()==='0');
  await page.locator('[data-pressure-preview="0"]').click();await page.locator('#seed-input').fill('reference-0');await pause(500);
  await click('.modal-footer .primary');await idle();await page.locator('.nexus-cg').evaluate(img=>img.decode());
  await pause(900);await click('[data-action="nexus-gift"]');await idle();await pause(650);await click('[data-action="accept-gift"]');await idle();
  const fixture=await page.evaluate(async()=>{
   const q=window.__mindrealm,s=q.getState(),R=await import('/web/core/state.js');
   const [target,alternative]=R.availableNodes(s);
   Object.assign(target,{type:'unknown',originalType:'unknown',revealType:'event',event:'lost_courier',name:'未知信号',risk:'前方信号尚未识别',reward:'进入后揭晓'});
   s.contentPool.events=[...new Set([...s.contentPool.events,'lost_courier'])];
   q.render();return {target:target.id,other:alternative.id};
  });await idle();
  const node=id=>page.locator('.map-node[data-id="'+id+'"]');
  const state=()=>page.evaluate(()=>JSON.stringify(window.__mindrealm.getState()));
  const previous=await state();await node(fixture.other).click();await pause(450);
  await node(fixture.target).click();await node(fixture.other).hover();await pause(480);
  check('hover cannot overwrite a pinned destination or enter it',await page.locator('.route-commit').getAttribute('data-id')===fixture.target&&await state()===previous);
  await page.keyboard.press('Escape');check('Escape clears the choice',!await page.locator('.route-commit').count()&&await state()===previous);
  await node(fixture.target).click();await pause(650);await page.screenshot({path:'output/playwright/route-selected.jpg',type:'jpeg',quality:82});
  await page.locator('[data-action="enter"]').click();
  const entry=await page.locator('.event-stage').evaluate(el=>({inert:el.querySelector('.event-options').inert,iris:el.classList.contains('play-entrance'),skip:!el.querySelector('.event-skip').hidden}));
  check('event opens with the illustration and narration before choices',entry.inert&&entry.iris&&entry.skip);
  await page.locator('.event-choice-button').first().waitFor();await page.waitForFunction(()=>!document.querySelector('.event-options').inert);await pause(500);
  const before=await state(),choice=i=>page.locator('[data-action="event-choice"][data-index="'+i+'"]');
  await choice(1).click();await pause(650);await choice(0).click();await pause(650);
  check('changing your mind is free',await state()===before&&await page.locator('[data-action=event-confirm]:visible').count()===1);
  await page.screenshot({path:'output/playwright/story-selected.jpg',type:'jpeg',quality:87});
  await page.locator('[data-action="event-confirm"]:visible').click();await idle();
  await page.waitForFunction(()=>!document.querySelector('.event-options').inert);await pause(700);
  check('only the confirmed story branch is applied',await page.evaluate(()=>__mindrealm.getState().currentNode.eventData.outcome.index===0&&__mindrealm.getState().eventClues.filter(v=>v==='courier_seal').length===1));
  await click('[data-action="event-continue"]');await idle();await pause(400);await click('[data-action="menu"]');await idle();
  check('saved expedition becomes the primary menu action',await page.locator('.home-primary').getAttribute('data-action')==='continue');
  await pause(800);check('no rendering or page errors',!errors.length&&!await page.evaluate(()=>__mindrealm.field.errors.length));
  return {status:'EXPEDITION_PRESENTATION_OK',checks,errors};
 }finally{page.off('pageerror',onError);}
}
