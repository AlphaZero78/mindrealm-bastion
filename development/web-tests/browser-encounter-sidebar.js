async page=>{
 const url=new URL(page.url());if(!['127.0.0.1','localhost'].includes(url.hostname)||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use isolated QA storage');
 const checks=[],layouts=[],errors=[],onError=e=>errors.push(e.message);page.on('pageerror',onError);
 const check=(ok,name)=>{if(!ok)throw Error(name);checks.push(name);};
 const idle=()=>page.waitForFunction(()=>{const q=window.__mindrealm;return q&&!q.transitions.active&&!q.dialogs.active&&q.dialogs.animations.size===0;});
 const click=async selector=>{await idle();await page.locator(selector).first().click();await idle();};
 try{
  await page.setViewportSize({width:320,height:568});
  await page.reload();await idle();
  const expected=await page.evaluate(async()=>{
   const q=window.__mindrealm,R=await import('/web/core/state.js'),B=await import('/web/core/battle.js'),C=await import('/web/core/content.js');let state,plan;
   for(let i=0;i<30;i++){
    const s=R.newRun('entrance-sidebar-'+i);if(s.maps[2].boss!=='zero_frequency_mind')continue;
    s.nexus.forEach(room=>room.skipped=true);s.act=2;s.phase='map';const node=s.maps[2].nodes.find(n=>n.type==='boss');s.nextNodes=[node.id];R.enterNode(s,node.id);const encounter=B.makeEncounter(s);
    if(encounter.queue.some(row=>C.enemies[row.type].air)){state=s;plan=encounter;break;}
   }
   if(!state)throw Error('No representative entrance fixture');q.getSettings().reducedMotion=true;q.getSettings().tutorial=false;q.loadState(state);q.field.frameBoard();
   const counts={};for(const row of plan.queue){counts[row.entry]??={};counts[row.entry][row.type]=(counts[row.entry][row.type]||0)+1;}
   return{counts,total:plan.queue.length,air:plan.queue.find(row=>C.enemies[row.type].air).type};
  });await idle();
  const toggles=page.locator('.gate-toggle');
  check(await toggles.count()===Object.keys(expected.counts).length,'one marker per scheduled entrance');
  check(!await page.locator('.battle-sidebar .entry-intel,.battle-sidebar .entry-enemy,.gate-roster:visible').count(),'side rail and playfield start clear');
  const actual=await page.locator('.entry-intel').evaluateAll(sections=>Object.fromEntries(sections.map(el=>[el.dataset.entry,Object.fromEntries([...el.querySelectorAll('.entry-enemy')].map(b=>[b.dataset.id,Number(b.dataset.enemyCount)]))])));
  check(JSON.stringify(actual)===JSON.stringify(expected.counts)||Object.keys(expected.counts).every(id=>Object.entries(expected.counts[id]).every(([k,n])=>actual[id][k]===n)&&Object.keys(actual[id]).length===Object.keys(expected.counts[id]).length),'all per-gate counts match the scheduled queue');
  const ids=Object.keys(expected.counts),first=page.locator('.entry-intel[data-entry="'+ids[0]+'"] .gate-toggle'),second=page.locator('.entry-intel[data-entry="'+ids[1]+'"] .gate-toggle');
  await first.hover();check(!await page.locator('.gate-roster:visible').count(),'hover keeps the roster folded');
  await first.focus();await first.press('Enter');await page.waitForSelector('.gate-roster:visible');
  await second.click();check(await page.locator('.gate-roster:visible').count()===1&&await first.getAttribute('aria-expanded')==='false','switching gates leaves one local panel');
  const gatesAccessible=()=>toggles.evaluateAll(buttons=>buttons.filter(b=>b.offsetWidth).every(b=>{
   const r=b.getBoundingClientRect();
   return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }));
  check(await gatesAccessible(),'a narrow side roster leaves its neighbouring entrances reachable');
  await second.press('Escape');check(!await page.locator('.gate-roster:visible').count(),'Escape closes the roster without leaving preparation');
  for(const [width,height,scale] of [[320,568,1],[1440,900,1],[960,540,1],[960,700,1.5]]){
   await page.setViewportSize({width,height});
   await page.evaluate(scale=>{const q=window.__mindrealm;q.getSettings().uiScale=scale;q.render();q.field.frameBoard();},scale);await idle();
   const open=page.locator('.entry-intel:not([hidden]) .gate-toggle').first();
   await open.click();
   const measure=()=>page.locator('.entry-intel.expanded').evaluate(el=>{
    const layer=el.closest('.gate-markers'),vp=layer.getBoundingClientRect(),p=el.querySelector('.gate-roster').getBoundingClientRect(),b=el.querySelector('.gate-toggle').getBoundingClientRect();
    const f=window.__mindrealm.field,g=f.state.terrain.entries.find(g=>g.id===el.dataset.entry),base=f.project(g.x+.5,g.z+.5,f.heightAt(g.x,g.z)),point=f.project(g.x+.5,g.z+.5,f.heightAt(g.x,g.z)+1.65);
    return {id:g.id,width:innerWidth,panelFits:p.left>=vp.left-.6&&p.right<=vp.right+.6&&p.top>=vp.top-.6&&p.bottom<=vp.bottom+.6,above:b.bottom<vp.top+base.y,dx:Math.abs(b.x+b.width/2-vp.left-point.x),position:[b.x,b.y],scrollable:el.querySelector('.gate-roster').scrollHeight>=p.height/Math.max(1,window.__mindrealm.getSettings().uiScale)-2};
   });
   check(await gatesAccessible(),'each entrance remains clickable at '+width+'/'+scale);
   const firstLayout=await measure();check(firstLayout.panelFits&&firstLayout.above&&firstLayout.dx<3,'button follows its pylon and roster fits at '+width+'/'+scale);layouts.push(firstLayout);
   await page.screenshot({path:'output/playwright/entrance-'+width+'-'+height+'.jpg',type:'jpeg',quality:82});
   await page.evaluate(()=>{const f=window.__mindrealm.field;f.rotate(.24);f.zoom('in');});
   await page.waitForFunction(([oldX,oldY])=>{const r=document.querySelector('.entry-intel.expanded .gate-toggle')?.getBoundingClientRect();return r&&(Math.abs(r.x-oldX)>1||Math.abs(r.y-oldY)>1);},firstLayout.position);
   check(await gatesAccessible(),'rotating does not cover a different entrance at '+width+'/'+scale);
   const after=await measure();check(after.panelFits&&after.dx<3,'expanded marker tracks rotated and zoomed camera');
   await page.locator('.gate-roster:visible .entry-enemy').first().click();
   check(await page.locator('#dialog-title').isVisible(),'enemy details remain accessible from the gate');
   await click('[data-modal="close"]');
   await page.locator('.entry-intel.expanded .gate-toggle').press('Escape');
  }
  await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>{const q=window.__mindrealm;q.getSettings().uiScale=1;q.render();q.field.frameBoard();});
  await click('[data-action="start"]');await click('.modal-footer .primary');await click('[data-action="pause"]');
  check(!await page.locator('.gate-roster:visible').count(),'battle begins folded');
  await first.focus();await first.press('Space');await page.waitForSelector('.gate-roster:visible');
  check(await page.evaluate(()=>window.__mindrealm.getContext().paused),'Space opens a focused gate without resuming combat');
  await page.evaluate(()=>window.__mindrealm.advance(3));
  const live=await page.evaluate(async id=>{const q=window.__mindrealm,b=q.getState().battle,{nextArrivalText}=await import('/web/encounter-view.js');return {next:nextArrivalText(b,id),count:b.enemies.filter(e=>!e.dead).length+' 活动 / '+(b.total-b.spawned)+' 待到达'};},ids[0]);
  check(await page.locator('.gate-roster:visible .gate-next').textContent()===live.next&&await page.locator('#hud-enemies').textContent()===live.count,'per-gate arrival and global counts follow the live queue');
  await page.locator('.gate-roster:visible [data-action="encounter"]').click();check(await page.locator('#dialog-title').textContent()==='本场敌群情报','full queue opens deliberately');await click('[data-modal="close"]');
  await page.evaluate(()=>{const q=window.__mindrealm;q.getState().battle.bossKilled=true;q.advance(.05);});
  check(await page.locator('#hud-wave').isVisible(),'boss clearance is visible independently of the gate');
  check(!errors.length,'no page errors');return{status:'ENTRANCE_MARKERS_OK',checks,layouts,totalPlanned:expected.total,errors};
 }finally{page.off('pageerror',onError);}
}
