// Run from an isolated development server. Only the travel between chapters is
// shortened. Entry, gifts, confirmation, the cinematic and resume use the UI.
async page=>{
 const url=new URL(page.url());
 if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Expected isolated QA storage');
 const checks=[],chapters=[],errors=[],onError=error=>errors.push(error.message);
 page.on('pageerror',onError);
 const check=(value,name)=>{if(!value)throw Error(name);checks.push(name);};
 const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.dialogs.active&&!__mindrealm.transitions.active);
 const click=async selector=>{await idle();await page.locator(selector).first().click();};
 const point=async(locator,rx,ry)=>{
  await locator.scrollIntoViewIfNeeded();const b=await locator.boundingBox();
  await page.mouse.click(b.x+b.width*rx,b.y+b.height*ry);
 };
 try{
  await page.emulateMedia({reducedMotion:'no-preference'});await idle();
  await page.evaluate(()=>{__mindrealm.getSettings().reducedMotion=false;});
  await click('[data-action="new"]');await idle();
  const select=page.locator('#pressure-input'),high=page.locator('[data-pressure-preview="15"]');
  await high.click();
  check(await select.inputValue()==='0'&&await page.locator('.difficulty-preview-info').innerText().then(t=>t.includes('通关压力 14 后开放')),'locked tier is inspectable without changing the run');
  await click('[data-modal="close"]');await idle();
  await page.evaluate(()=>{__mindrealm.getProfile().unlockedPressure=15;});
  await click('[data-action="new"]');await idle();await high.click();
  check(await select.inputValue()==='15'&&await page.locator('.setup-resources').innerText().then(s=>s.includes('92')&&s.includes('18')),'selecting tier 15 changes the real starting resources');
  if(url.searchParams.has('demo'))await page.waitForTimeout(900);
  await page.locator('#seed-input').fill('reference-0');await click('.modal-footer .primary');await idle();
  check(await page.evaluate(()=>{const s=__mindrealm.getState();return s.pressureLevel===15&&s.maxSpirit===92&&s.bandwidth===18&&s.echo===1;}),'new run uses selected tier');
  const firstNexus=await page.evaluate(()=>__mindrealm.getState());
  for(let act=0;act<3;act++){
   if(act){
    await page.evaluate(async()=>{
     const R=await import('/web/core/state.js'),s=__mindrealm.getState(),boss=s.maps[s.act].nodes.find(n=>n.type==='boss');
     s.nextNodes=[boss.id];if(!R.enterNode(s,boss.id).ok||!R.finishBattle(s,{won:true}).ok)throw Error('Failed to prepare interlude');
     while(s.phase==='reward'){const o=s.rewardQueue[0];if(!R.chooseReward(s,o.kind==='item'?'skip':o.options[0]).ok)throw Error('Reward fixture failed');}
     __mindrealm.loadState(s);
    });
    await click('[data-action="act-continue"]');await idle();
   }
   const cards=page.locator('button.nexus-gift');
   check(await cards.count()===3,'three native gift buttons in act '+(act+1));
   if(!act){
    for(const [i,rx,ry] of [[0,.5,.19],[1,.9,.05],[2,.5,.94]]){
     const card=cards.nth(i),name=await card.locator('.nexus-gift-name').innerText();
     await idle();await point(card,rx,ry);
     check(await card.getAttribute('aria-pressed')==='true'&&await page.locator('.gift-decision-name').innerText()===name,'card hit selects the correct gift '+i);
     if(i===2){await page.keyboard.press('Escape');check(await page.locator('[data-action="accept-gift"]').isDisabled(),'Escape clears the pending gift');}
    }
    check(await page.evaluate(()=>!__mindrealm.getState().nexus[0].choice),'comparing gifts and cancelling grants nothing');
   }
   const gift=cards.nth(act),id=await gift.getAttribute('data-id');
   if(act===2){await gift.focus();await page.keyboard.press('Enter');}else await point(gift.locator('.nexus-gift-art'),.5,.38);
   await click('[data-action="accept-gift"]');
   await page.waitForFunction(()=>{const s=document.querySelector('.entry-identity');return s&&Number(getComputedStyle(s).opacity)>.94;});
   chapters.push(await page.locator('#entry-title').innerText());
   const saved=await page.evaluate(({act,id})=>{const s=__mindrealm.store.load().state;return s.phase==='map'&&s.nexus[act].choice===id&&s.relics.filter(x=>x===id).length===1&&document.querySelector('#app').inert;},{act,id});
   check(saved,'gift saved once and route input locked during act '+(act+1));
   await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.entry-contours')).opacity)>.45);
   check(!/死亡压力|支援信号|带宽干扰|余震/.test(await page.locator('.act-entry').textContent()),'chapter introduction contains no combat briefing in act '+(act+1));
   if(act===1)await click('.entry-skip');
   if(act===2)await page.keyboard.press('Escape');
   await page.waitForFunction(()=>!document.querySelector('.act-entry')&&!document.querySelector('#app').inert);
   check(await page.evaluate(()=>__mindrealm.getState().phase==='map'&&!__mindrealm.getState().currentNode&&!__mindrealm.dialogs.active&&!document.querySelector('.route-commit')&&!!document.querySelector('.map-node.available')),'entry returns directly to the playable route '+(act+1));
   if(act===0){
    if(url.searchParams.has('demo'))await page.waitForTimeout(650);
    const first=page.locator('.map-node.available').first();
    await first.click();
    check(await page.locator('.route-commit').getAttribute('data-id')===await first.getAttribute('data-id'),'first route node accepts input after the wave');
    await page.keyboard.press('Escape');
   }
  }
  check(chapters.join('/')==='噪声边境/记忆工厂/统御核心','all three chapter identities appear in order');
  await click('[data-action="menu"]');await click('[data-action="continue"]');await idle();
  check(await page.evaluate(()=>!document.querySelector('.act-entry')&&__mindrealm.getState().nexus.every(n=>n.choice)),'continue resumes chosen route without replay or duplicate gift');
  await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:960,height:540});
  await page.evaluate(s=>__mindrealm.loadState(s),firstNexus);await idle();
  await point(page.locator('button.nexus-gift').first(),.45,.09);await click('[data-action="accept-gift"]');await idle();
  check(await page.evaluate(()=>__mindrealm.getState().phase==='map'&&!document.querySelector('.act-entry')),'960px upper card works and reduced motion goes directly to map');
  check(errors.length===0,'no uncaught browser errors');
  return {status:'CHAPTER_ENTRY_OK',chapters,checks,errors};
 }finally{page.removeListener('pageerror',onError);}
}
