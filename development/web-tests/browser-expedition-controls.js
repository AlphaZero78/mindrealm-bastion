// Isolated real-input checks for the title, pressure grid, held choices, and horizontal map.
async page=>{
  const url=new URL(page.url());
  if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use an isolated QA server');
  const checks=[],layouts=[];
  const check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};
  const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.transitions.active&&!__mindrealm.dialogs.active&&!document.querySelector('.act-entry'));
  const click=async selector=>{await idle();await page.locator(selector).first().click();await idle();};
  const snap=async name=>{if(url.searchParams.has('shots'))await page.screenshot({path:'refit-'+name+'.jpg',quality:88});};
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>{__mindrealm.getSettings().reducedMotion=true;__mindrealm.render();});
  await snap('home');
  for(const [width,height,scale] of [[1440,900,1],[1280,720,1.25],[960,540,1.5]]){
    await page.setViewportSize({width,height});await page.evaluate(scale=>{__mindrealm.getSettings().uiScale=scale;__mindrealm.render();},scale);
    await click('[data-action="new"]');
    const footprint=await page.evaluate(()=>{
      const selectors=['.modal','.modal-body','.pressure-steps','.expedition-setup'];
      const offscreen=[...document.querySelectorAll('[data-pressure-preview],#seed-input,[data-random-seed],.modal-footer button')].filter(el=>{
        const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return r.width<1||r.height<1||r.top<-.5||r.bottom>innerHeight+.5||r.left<-.5||r.right>innerWidth+.5||!el.contains(hit);
      });
      return{all:document.querySelectorAll('[data-pressure-preview]').length,offscreen:offscreen.length,scroll:selectors.map(s=>{const el=document.querySelector(s);return el.scrollHeight-el.clientHeight;})};
    });
    check(footprint.all===16&&footprint.offscreen===0&&footprint.scroll.every(d=>d<=1),'all setup controls in one screen '+width+'/'+scale);layouts.push(footprint);
    const zero=page.locator('[data-pressure-preview="0"]');await zero.focus();await zero.press('ArrowDown');
    check(await page.evaluate(()=>document.activeElement.dataset.pressurePreview)==='4','arrow down follows the four-column grid '+width);
    await click('[data-pressure-preview="15"]');await click('.pressure-previous summary');
    check(await page.locator('#pressure-input').inputValue()==='0'&&await page.locator('.modal-body').evaluate(n=>n.scrollHeight<=n.clientHeight+1),'locked history expands inside the reader '+width);
    if(width===960)await snap('setup-960');await page.keyboard.press('Escape');await idle();
  }
  await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>{__mindrealm.getSettings().uiScale=1;__mindrealm.render();});await click('[data-action="new"]');
  await page.locator('#seed-input').fill('reference-0');await click('.modal-footer .primary');await page.locator('.nexus-cg').evaluate(img=>img.decode());
  const cards=page.locator('button.nexus-gift'),card=cards.nth(1),box=await card.boundingBox(),x=box.x+box.width*.58,y=box.y+1;
  await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(800);
  const held=await card.evaluate(el=>{
    const e=new PointerEvent('contextmenu',{bubbles:true,cancelable:true,pointerType:'touch'});el.dispatchEvent(e);
    return{shift:getComputedStyle(el).transform,selection:getSelection().toString(),callout:e.defaultPrevented,chosen:el.getAttribute('aria-pressed')};
  });
  check(held.shift==='none'&&held.callout&&!held.selection&&held.chosen==='false','a held gift stays in position without selection or a callout');
  await page.mouse.up();check(await card.getAttribute('aria-pressed')==='true'&&await page.evaluate(()=>!__mindrealm.getState().nexus[0].choice),'releasing the top edge selects once and does not take the gift');
  const third=await cards.nth(2).boundingBox();await page.mouse.move(x,y+4);await page.mouse.down();await page.mouse.move(third.x+third.width/2,third.y+third.height/2,{steps:9});await page.mouse.up();
  check(await card.getAttribute('aria-pressed')==='true','dragging to another gift leaves the prior selection alone');
  await page.keyboard.press('Escape');check(await page.locator('[data-action="accept-gift"]').isDisabled(),'Escape clears the pending gift');
  const touch=await page.context().newCDPSession(page);
  try{
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    const symbol=await cards.nth(2).locator('.nexus-gift-art').boundingBox();
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:symbol.x+symbol.width/2,y:symbol.y+symbol.height/2}]});
    await page.waitForTimeout(720);await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>document.querySelectorAll('.nexus-gift')[2].getAttribute('aria-pressed')==='true');
    check(await page.evaluate(()=>__mindrealm.getState().phase==='nexus'&&!getSelection().toString()),'holding and releasing a gift on a touch screen selects it without confirming');
  }finally{await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});await touch.detach();}
  await snap('gifts');await cards.first().focus();await page.keyboard.down('Enter');await page.keyboard.down('Enter');await page.keyboard.up('Enter');
  check(await cards.first().getAttribute('aria-pressed')==='true'&&await page.evaluate(()=>__mindrealm.getState().phase==='nexus'),'a repeated activation key cannot redeem the gift');
  await click('[data-action="accept-gift"]');await idle();
  const state=await page.evaluate(()=>{const s=__mindrealm.getState();return{messenger:s.nexus[s.act].messenger,art:s.maps[s.act].nodes.map(n=>'ui:'+(n.originalType==='unknown'?'unknown':n.type==='event'?'unknown':n.type))};});
  const keys=await page.locator('.map-node [data-sticker-key]').evaluateAll(n=>n.map(x=>x.dataset.stickerKey));
  check(JSON.stringify(state.art)===JSON.stringify(keys)&&await page.locator('.route-nexus [data-sticker-key]').getAttribute('data-sticker-key')==='messengers:'+state.messenger,'every node and the current messenger use the original illustrated icons');
  await click('.route-nexus');check(await page.locator('#dialog-title').innerText().then(t=>t.includes('心神枢纽')),'the hub opens the saved gift');await click('[data-modal="close"]');
  await page.evaluate(()=>{__mindrealm.getSettings().reducedMotion=false;__mindrealm.render();});await idle();await snap('map');
  const sc=page.locator('#map-scroll');
  const animation=await sc.evaluate(el=>new Promise(done=>{
    const start=el.scrollLeft,values=[];el.dispatchEvent(new WheelEvent('wheel',{deltaY:220,bubbles:true,cancelable:true}));const first=el.scrollLeft;
    const finish=performance.now()+780;function frame(now){values.push(el.scrollLeft-start);if(now<finish)requestAnimationFrame(frame);else done({start,immediate:first-start,values:[...new Set(values)],distance:el.scrollLeft-start});}requestAnimationFrame(frame);
  }));
  check(animation.immediate===0&&animation.values.length>=4&&Math.abs(animation.distance-220)<=1,'wheel advances through intermediate frames and lands at the requested distance');
  await click('[data-route-locate]');await page.waitForFunction(()=>document.querySelector('#map-scroll').scrollLeft<1);
  const first=page.locator('.map-node.available').first();await first.click();const pinned=await first.getAttribute('data-id');await page.locator('.map-node.available').nth(1).hover();
  const map=await sc.boundingBox(),reader=await page.locator('.route-inspector').boundingBox();check(map.x+map.width<=reader.x+1&&await page.locator('.route-commit').getAttribute('data-id')===pinned,'the reader stays off the map and keeps the chosen destination');
  const point={x:map.x+map.width*.62,y:map.y+map.height*.46};await page.mouse.move(point.x,point.y);await page.mouse.down();await page.mouse.move(point.x-170,point.y,{steps:10});await page.mouse.up();
  check(await sc.evaluate(el=>el.scrollLeft)>100&&await page.locator('.route-commit').getAttribute('data-id')===pinned,'dragging pans without entering or dropping the pinned node');
  await page.evaluate(()=>{__mindrealm.getSettings().reducedMotion=true;__mindrealm.render();});await idle();await click('[data-route-locate]');
  check(await sc.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{deltaY:110,cancelable:true,bubbles:true}));return Math.abs(el.scrollLeft-110)<2;}),'reduced motion gives immediate panning');
  const route=await page.evaluate(()=>structuredClone(__mindrealm.getState()));
  await page.evaluate(async route=>{
    const R=await import('/web/core/state.js'),q=__mindrealm,n=route.maps[0].nodes.find(v=>v.originalType==='unknown'||v.type==='unknown');
    Object.assign(n,{type:'unknown',originalType:'unknown',revealType:'event',event:'lost_courier'});route.contentPool.events=[...new Set([...route.contentPool.events,'lost_courier'])];route.nextNodes=[n.id];R.enterNode(route,n.id);q.loadState(route);
  },route);await idle();
  const choice=page.locator('[data-action="event-choice"]').first(),choiceBox=await choice.boundingBox();
  await page.mouse.move(choiceBox.x+choiceBox.width*.45,choiceBox.y+choiceBox.height*.35);await page.mouse.down();await page.waitForTimeout(620);await page.mouse.up();
  const signed=()=>page.evaluate(()=>__mindrealm.getState().currentNode.eventData.outcome);
  check(!await signed()&&await page.locator('[data-action=event-confirm]:visible').count()===1,'a held story option only reveals its own confirmation');
  await page.locator('[data-action=event-confirm]').press('Escape');await choice.focus();await page.keyboard.down('Enter');await page.keyboard.down('Enter');await page.keyboard.up('Enter');
  check(!await signed(),'holding Enter from a folded choice only unfolds it');
  await page.evaluate(async route=>{const R=await import('/web/core/state.js');R.enterNode(route,route.nextNodes[0]);R.finishBattle(route,{won:true});__mindrealm.loadState(route);},route);await idle();
  const ink=selector=>page.locator(selector).first().evaluate(n=>({bg:getComputedStyle(n).backgroundColor,fg:getComputedStyle(n.querySelector('h3')||n).color}));
  const dark=rgb=>Math.max(...rgb.match(/[\d.]+/g).slice(0,3).map(Number))<110;
  check(dark((await ink('.reward-screen .choice-card')).bg),'reward cards use a dark surface');await snap('reward');
  await page.evaluate(async route=>{const R=await import('/web/core/state.js'),n=route.maps[0].nodes.find(n=>n.type==='shop');route.nextNodes=[n.id];R.enterNode(route,n.id);__mindrealm.loadState(route);},route);await idle();
  check(dark((await ink('.node-shop .shop-product')).bg),'shop cards use a dark surface');await snap('shop');
  await click('[data-action="menu"]');await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{__mindrealm.getSettings().uiScale=1;__mindrealm.render();});
  await click('[data-action="new"]');const portrait=await page.locator('.modal').evaluate(modal=>{
    const body=modal.querySelector('.modal-body'),els=[...modal.querySelectorAll('[data-pressure-preview],#seed-input,.modal-footer button,.danger-line')];
    return body.scrollHeight<=body.clientHeight+1&&els.every(el=>{const b=el.getBoundingClientRect();return b.left>=-.5&&b.right<=innerWidth+.5&&b.top>=-.5&&b.bottom<=innerHeight+.5;});
  });
  check(portrait,'portrait setup fits all tiers and the save replacement warning');await snap('setup-portrait');
  return{checks,layouts,wheelFrames:animation.values};
}
