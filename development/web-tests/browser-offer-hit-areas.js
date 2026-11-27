// Real mouse input catches a stretched button losing its hit area between press and release.
async page=>{
  const url=new URL(page.url());
  if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use an isolated QA server');
  const checks=[];
  const check=(ok,name)=>{if(!ok)throw Error(name);checks.push(name);};
  const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.dialogs.active&&!__mindrealm.transitions.active);
  const click=async selector=>{await page.locator(selector).first().click();await idle();};
  const clickTitle=async selector=>{
    const title=page.locator(selector).first();await title.scrollIntoViewIfNeeded();
    const rect=await title.boundingBox();
    await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);await idle();
  };
  await page.setViewportSize({width:960,height:540});
  const route=await page.evaluate(async()=>{
    const R=await import('/web/core/state.js'),q=__mindrealm,s=R.newRun('shop-preview');
    q.getSettings().reducedMotion=true;q.getSettings().uiScale=1.5;
    R.chooseNexus(s,s.nexus[0].options[0]);const route=R.cloneState(s);
    const shop=s.maps[0].nodes.find(n=>n.type==='shop');s.nextNodes=[shop.id];s.focus=500;
    R.enterNode(s,shop.id);q.loadState(s);return route;
  });
  await idle();await click('[data-shelf="items"]');
  const offer=page.locator('.shop-items .shop-product').first(),button=offer.locator('button');
  const cost=parseInt(await button.innerText(),10),key=await button.getAttribute('data-id');
  await clickTitle('.shop-items .shop-product h3');
  check(await page.locator('#dialog-title').innerText()==='确认购买','pressing the product name opens the purchase');
  await click('[data-modal="close"]');
  check(await page.evaluate(()=>__mindrealm.getState().focus)===500&&await button.isEnabled(),'cancelling preserves stock and currency');
  await clickTitle('.shop-items .shop-product h3');await click('.modal-footer .primary');
  check(await page.evaluate(()=>__mindrealm.getState().focus)===500-cost&&await button.isDisabled()&&await button.getAttribute('data-id')===key&&await button.innerText()==='已售出'&&await page.locator('[data-shelf="items"]').getAttribute('aria-pressed')==='true','one purchase keeps the same shelf, price and sold slot');

  const firstReward=await page.evaluate(async route=>{
    const R=await import('/web/core/state.js');R.enterNode(route,route.nextNodes[0]);R.finishBattle(route,{won:true});__mindrealm.loadState(route);
    return{units:route.units.length,id:route.rewardQueue[0].options[0]};
  },route);
  await idle();await clickTitle('.reward-screen .choice-grid h3');
  check(await page.evaluate(({units,id})=>{const s=__mindrealm.getState();return s.units.length===units+1&&s.units.at(-1).type===id;},firstReward),'the reward title grants the same unit as its claim button');

  await page.evaluate(async route=>{
    const R=await import('/web/core/state.js');R.enterNode(route,route.nextNodes[0]);R.finishBattle(route,{won:true});
    route.rewardQueue=[{kind:'item',options:['overclock'],title:'应急道具'}];__mindrealm.loadState(route);
  },route);
  await idle();await clickTitle('.item-reward h3');
  check(await page.locator('#dialog-title').count()===0&&await page.evaluate(()=>__mindrealm.getState().phase)==='reward','the neutral item title neither claims nor discards it');
  await click('[data-action="item-skip"]');
  check(await page.locator('#dialog-title').innerText()==='放弃本次道具','only the discard button opens discard confirmation');
  await click('[data-modal="close"]');await click('.item-reward [data-action="reward"]');
  check(await page.evaluate(()=>__mindrealm.getState().inventory.items.some(i=>i.type==='overclock')),'cancel discard then claim stores the actual item');

  await page.evaluate(async route=>{
    const R=await import('/web/core/state.js'),n=route.maps[0].nodes.find(n=>n.type==='treasure');
    route.nextNodes=[n.id];R.enterNode(route,n.id);__mindrealm.loadState(route);
  },route);
  await idle();await clickTitle('.node-treasure .choice-card h3');
  check(await page.locator('#dialog-title').innerText()==='选择这件收藏品','the treasure title opens its confirmation');
  await click('[data-modal="close"]');
  return {status:'OFFER_HIT_AREAS_OK',checks};
}
