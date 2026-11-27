async page=>{
 const location=new URL(page.url());if(!['127.0.0.1','localhost'].includes(location.hostname)||location.port==='4173')throw Error('Use a dedicated local QA server');const origin=location.origin,scope=location.searchParams.get('qaScope')==='support'?'support':'full';
 const checks=[],errors=[],requests=[];page.setDefaultTimeout(12000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)requests.push(`${r.status()} ${r.url()}`);});
 const check=(ok,name)=>{if(!ok)throw Error(name);checks.push(name);};
 const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!window.__mindrealm.transitions.active&&!window.__mindrealm.dialogs.active);
 const click=async action=>{await idle();await page.locator(`[data-action="${action}"]`).first().click();await idle();};
 const shot=async name=>{await page.waitForFunction(()=>!document.querySelector('#modal-root').getAnimations({subtree:true}).some(a=>a.playState==='running'));return page.screenshot({path:`mindrealm-experience-qa/${name}.png`});};
 const point=cell=>page.evaluate(c=>{const f=window.__mindrealm.field,r=f.canvas.getBoundingClientRect(),p=f.project(c.x+.5,c.z+.5,f.heightAt(c.x,c.z));return{x:r.x+p.x,y:r.y+p.y};},cell);
 await page.goto(`${origin}/?qa=1${scope==='support'?'&qaScope=support':''}`);await page.waitForFunction(()=>window.__mindrealm);
 await page.setViewportSize({width:1440,height:900});
 await page.evaluate(()=>window.__mindrealm.newRun('experience-acceptance'));await idle();
 await click('nexus-gift');await page.getByRole('button',{name:'接纳并进入本幕',exact:true}).click();await idle();
 check(await page.evaluate(()=>window.__mindrealm.getState().phase)==='map','confirmed nexus gift opens the route');
 if(scope==='full'){
 const chart=await page.locator('#map-scroll').boundingBox(),reader=await page.locator('.route-inspector').boundingBox();
 check(chart.x+chart.width<=reader.x+.5,'route reader sits outside the chart');
 await page.locator('.map-node.available').first().hover();
 check(await page.locator('#route-tooltip').isVisible()&&/风险.*收益.*后续去向/s.test(await page.locator('#route-tooltip').textContent()),'fixed route reader contains risks rewards connections');await shot('route-tooltip');
 const originLeft=await page.locator('#map-scroll').evaluate(e=>e.scrollLeft);
 const x=chart.x+chart.width*.65,y=chart.y+chart.height*.47;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-150,y,{steps:12});await page.mouse.up();
 check(await page.locator('#map-scroll').evaluate(e=>e.scrollLeft)>originLeft,'horizontal drag scrolls the route');check(await page.evaluate(()=>window.__mindrealm.getState().phase)==='map','route drag never enters a node');
 await page.locator('.map-node.available').first().click();await page.locator('.route-commit').click();await idle();check(await page.evaluate(()=>window.__mindrealm.getState().phase)==='prep','confirming the pinned route enters preparation');await shot('prep-natural');
 const camera=await page.evaluate(()=>({...window.__mindrealm.field.camera})),area=await page.locator('#battlefield').boundingBox();
 await page.mouse.move(area.x+area.width/2,area.y+area.height/2);await page.mouse.down();await page.mouse.move(area.x+area.width/2+90,area.y+area.height/2+30,{steps:12});await page.mouse.up();
 check(await page.evaluate(c=>{const f=window.__mindrealm.field;return Math.hypot(f.camera.x-c.x,f.camera.z-c.z)>2;},camera),'left drag pans battlefield');
 }
 // This UI fixture retains revision 2 terrain prices and upgrade availability.
 const setup=async()=>{await page.evaluate(async()=>{const q=window.__mindrealm,Run=await import('/web/core/state.js'),R=await import('/web/core/rules.js'),{unblessedRun}=await import('/development/web-tests/helpers/unblessed-run.mjs');const s=unblessedRun('interaction-fixture');s.difficultyRevision=2;Run.enterNode(s,Run.availableNodes(s)[0].id);for(const c of s.terrain.cells){c.h=0;c.ramp=-1;}s.terrain.revision++;s.units=[];s.bandwidth=40;s.focus=500;
  const repair=Run.addUnit(s,'memory_mechanic'),near=Run.addUnit(s,'boundary_riveter'),far=Run.addUnit(s,'phase_blade'),rail=Run.addUnit(s,'focus_rail');R.deploy(s,repair.uid,18,18);R.deploy(s,near.uid,21,18);R.deploy(s,far.uid,6,6);
  for(let z=13;z<16;z++)for(let x=18;x<20;x++)R.cellAt(s,x,z).h=1;
  q.loadState(s);q.field.camera.x=20;q.field.camera.z=19;q.field.zoomLevel=1.5;q.field.updateScale();q.field.dirty=true;window.fixtureIds={repair:repair.uid,near:near.uid,far:far.uid,rail:rail.uid};});await idle();await click('tab-units');if(await page.locator('#footer-drawer').isHidden())await click('toggle-footer');};
 await setup();
 await page.locator('[data-action="warehouse-tab"][data-tab="all"]').click();
 const ids=await page.evaluate(()=>window.fixtureIds);
 await page.locator(`[data-action="select-unit"][data-uid="${ids.repair}"]`).click();
 check(await page.evaluate(()=>{
  const field=window.__mindrealm.field,outlined=[],drawOutline=field.drawUnitOutline;
  field.drawUnitOutline=function(unit,...args){outlined.push(unit.uid);return drawOutline.call(this,unit,...args);};
  try{field.render(performance.now());}finally{field.drawUnitOutline=drawOutline;}
  const aura=field.rangeAuras.find(a=>a.id==='repair');
  return aura?.cells.length>50&&aura.edges.length>0&&outlined.includes(window.fixtureIds.near)&&!outlined.includes(window.fixtureIds.far);
 }), 'repair aura and only its nearby ally highlight are rendered');await shot('support-range');
 if(scope==='support'){
  check(!errors.length,'no runtime errors');check(!requests.length,'no failed resource requests');
  return {status:'EXPERIENCE_SUPPORT_OK',scope,checks,errors,requests,screenshot:'mindrealm-experience-qa/support-range.png'};
 }
 await page.locator(`[data-action="select-unit"][data-uid="${ids.rail}"]`).click();await page.keyboard.press('r');
 check(await page.evaluate(()=>window.__mindrealm.getContext().deployRotation===1),'R rotates warehouse placement');
 let p=await point({x:18,z:13});await page.mouse.move(p.x,p.y);await page.mouse.click(p.x,p.y);
 check(await page.evaluate(()=>{const q=window.__mindrealm,u=q.getState().units.find(u=>u.uid===window.fixtureIds.rail);return u.x===18&&u.z===13&&u.rotation===1;}),'rotated rectangle deploys on matching 2 by 3 platform');
 await page.keyboard.press('r');check(await page.evaluate(()=>window.__mindrealm.getContext().deployUid===window.fixtureIds.rail),'R on a deployed rectangle opens relocation preview');await page.keyboard.press('Escape');check(await page.evaluate(()=>window.__mindrealm.getState().units.find(u=>u.uid===window.fixtureIds.rail).rotation===1),'cancel rotated move preserves original footprint');
 await click('tab-terrain');const before=await page.evaluate(()=>({focus:window.__mindrealm.getState().focus,terrain:JSON.stringify(window.__mindrealm.getState().terrain)}));
 for(const cell of [{x:16,z:17},{x:16,z:18},{x:16,z:19}]){p=await point(cell);await page.mouse.click(p.x,p.y);}
 check(await page.evaluate(b=>{const q=window.__mindrealm;return q.getContext().terrainCommands.length===3&&q.getState().focus===b.focus&&JSON.stringify(q.getState().terrain)===b.terrain;},before),'three clicks stage one unpaid draft');
 await shot('terrain-draft');await click('terrain-commit');await page.getByRole('button',{name:'取消',exact:true}).click();await idle();
 check(await page.evaluate(()=>window.__mindrealm.getContext().terrainCommands.length===3),'cancel confirmation keeps editable draft');
 await click('terrain-commit');await page.getByRole('button',{name:'支付并确认全部',exact:true}).click();await idle();
 check(await page.evaluate(b=>window.__mindrealm.getState().focus===b.focus-6,before),'single batch confirmation charges exact total');
 await click('undo');check(await page.evaluate(b=>window.__mindrealm.getState().focus===b.focus,before),'committed batch undo refunds full cost');
 p=await point({x:16,z:17});await page.mouse.click(p.x,p.y);await click('terrain-cancel');check(await page.evaluate(()=>window.__mindrealm.getContext().terrainCommands.length===0),'cancel all discards draft');
 await click('tab-units');await page.locator(`[data-action="select-unit"][data-uid="${ids.near}"]`).click();await click('upgrade');
 check(await page.locator('.upgrade-comparison').count()===2,'branch dialog compares both branches');check(/当前.*下一级/s.test(await page.locator('.upgrade-comparison').first().textContent()),'upgrade dialog shows current and next effects');await shot('upgrade-comparison');
 await page.getByRole('button',{name:'取消',exact:true}).click();await idle();
 const expandedHeight=await page.locator('#battlefield').evaluate(e=>e.getBoundingClientRect().height);await click('toggle-footer');
 check(await page.locator('#footer-drawer').isHidden(),'footer hides drawer');check(await page.locator('#battlefield').evaluate(e=>e.getBoundingClientRect().height)>expandedHeight,'collapsed footer gives space back to battlefield');await click('toggle-footer');
 await click('start');await page.getByRole('button',{name:'开始战斗',exact:true}).click();await idle();await page.keyboard.press('Space');
 check(await page.locator('#footer-drawer').isHidden(),'battle auto collapses footer');await shot('battle-collapsed');await click('toggle-footer');check(await page.locator('#footer-drawer').isVisible(),'battle permits manual re-expansion');
 await page.evaluate(()=>{const q=window.__mindrealm,s=q.getState();s.phase='node';s.battle=null;s.currentNode={type:'workshop',risk:'维修与分支成长'};s.units.reverse();q.loadState(s);});await idle();
 check(await page.locator('.service-unit').first().evaluate(e=>e.classList.contains('is-deployed')),'workshop sorts deployed units ahead of storage');await shot('workshop');
 for(const size of [{width:1920,height:1080},{width:1366,height:768},{width:960,height:540}]){
  await page.setViewportSize(size);await setup();await page.locator('[data-action="warehouse-tab"][data-tab="all"]').click();await page.locator(`[data-action="select-unit"][data-uid="${ids.repair}"]`).click();
  check(await page.evaluate(()=>{const r=document.querySelector('#battlefield').getBoundingClientRect(),v=document.querySelector('#battle-viewport').getBoundingClientRect();return r.width>400&&r.height>100&&Math.abs(r.left-v.left)<1&&Math.abs(r.top-v.top)<1&&Math.abs(r.height-v.height)<1&&document.documentElement.scrollWidth===innerWidth;}),`${size.width}: canvas follows actual unobscured viewport`);
  await shot(`support-${size.width}`);await click('tab-terrain');await shot(`terrain-${size.width}`);
 }
 check(!errors.length,'no runtime errors');check(!requests.length,'no failed resource requests');
 return {status:'EXPERIENCE_BROWSER_OK',scope,checks,errors,requests};
}
