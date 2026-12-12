// Run against the isolated QA server. The fixture and saves exist only in memory.
async page=>{
  const url=new URL(page.url());
  if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use the isolated QA server');
  const checks=[],errors=[];
  const check=(ok,msg)=>{if(!ok)throw Error(msg);checks.push(msg);};
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.reload();
  await page.waitForFunction(()=>window.__mindrealm?.field.realtime?.ready,null,{timeout:60000});
  const clearControls=selector=>page.locator(selector).evaluateAll(controls=>{
    const boxes=controls.map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
    return boxes.every((a,i)=>a.left>=-1&&a.right<=innerWidth+1&&a.bottom<=innerHeight+1&&
      boxes.slice(i+1).every(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1||Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=1));
  });
  const prep=async()=>page.evaluate(async()=>{
    const R=await import('/web/core/state.js'),q=window.__mindrealm,s=R.newRun('defense-layout');
    R.chooseNexus(s,s.nexus[0].options[0]);R.enterNode(s,R.availableNodes(s)[0].id);
    q.getSettings().tutorial=false;q.getSettings().reducedMotion=true;q.loadState(s);
  });
  await prep();
  for(const [width,height,scale] of [[1440,900,1],[1024,600,1.25],[390,844,1],[320,568,1.5]]){
    await page.setViewportSize({width,height});await page.evaluate(scale=>{__mindrealm.getSettings().uiScale=scale;__mindrealm.render();},scale);
    const result=await page.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect(),mid=r=>r.top+r.height/2;
      const group=rect('.warehouse-filters'),icons=rect('.dock-insights'),caption=rect('.battle-caption h2'),phase=rect('.battle-caption>span');
      const targets=[...document.querySelectorAll('.dock-toolbar button:not([hidden])')].filter(b=>b.getBoundingClientRect().width>0);
      const overlaps=[];
      for(const [i,a] of targets.entries())for(const b of targets.slice(i+1)){
        const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
        if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)overlaps.push([a.dataset.action,b.dataset.action]);
      }
      const rail=document.querySelector('.hud-wing'),selected=document.querySelector('.warehouse-filters .active'),slide=getComputedStyle(selected.parentElement,'::after');
      const matrix=new DOMMatrix(slide.transform),buttons=[...selected.parentElement.children].map(b=>b.getBoundingClientRect().width);
      const camera=rect('.camera-controls'),arrival=rect('.arrival-strip');
      return {overlaps,caption:Math.abs(mid(caption)-mid(phase))<1.1,
        camera:Math.abs(mid(camera)-mid(arrival))>Math.min(camera.height,arrival.height)||camera.left>=arrival.right-1,
        bounded:targets.every(b=>{const r=b.getBoundingClientRect();return r.right<=innerWidth+1&&r.left>=-1;}),
        tabs:Math.max(...buttons)-Math.min(...buttons)<1.1&&Math.abs(matrix.m41-selected.offsetLeft)<=1,
        aligned:Math.abs(group.height-icons.height)<1,
        single:['::before','::after'].every(p=>getComputedStyle(rail,p).content==='none')};
    });
    check(!result.overlaps.length&&Object.entries(result).every(([k,v])=>k==='overlaps'||v),'battle controls at '+width+'px / '+scale+' '+JSON.stringify(result));
    await page.locator('[data-action=tab-terrain]').click();
    await page.locator('[data-tool=ramp]').click();
    check(await clearControls('.terrain-toolbar :is(button,select),.height-key,.terrain-note'),'ramp tools and confirmation fit at '+width);
    await page.locator('[data-action=tab-units]').click();
    await page.locator('.unit-card').first().click();
    check(await page.locator('.inspector .stat').evaluateAll(rows=>rows.length===4&&rows.every(row=>{
      const a=row.querySelector('small').getBoundingClientRect(),b=row.querySelector('b').getBoundingClientRect();
      return a.right<=b.left&&a.top<b.bottom&&b.top<a.bottom;
    })),'each unit value fits beside its label at '+width);
    await page.locator('[data-action=clear-selection]').click();
  }
  await page.locator('[data-action=warehouse-tab][data-tab=deployed]').click();
  check(await page.locator('.warehouse-row .empty').isVisible(),'warehouse filter switches both highlight and content');
  await page.locator('[data-action=warehouse-tab][data-tab=all]').click();
  check(await page.locator('.warehouse-row .unit-card').count()>0,'all units return under the all tab');
  for(const [result,width] of [['lost',390],['won',1440]]){
    await page.setViewportSize({width,height:860});await prep();
    await page.evaluate(async result=>{
      const R=await import('/web/core/state.js'),q=window.__mindrealm,s=q.getState();
      for(let i=0;i<11;i++)R.addUnit(s,['drone_loom','resistance_beacon','arc_mortar'][i%3],3,i%2?'B':'A');
      if(result==='won'){s.act=2;s.currentNode.type='boss';}R.finishBattle(s,{won:result==='won'});q.loadState(s);
    },result);
    const panel=page.locator('.debrief-build');await panel.scrollIntoViewIfNeeded();
    check(await panel.evaluate(el=>{
      const bounds=el.getBoundingClientRect(),caption=el.querySelector('p').getBoundingClientRect();
      return el.querySelectorAll('.build-list button').length>=10&&[...el.querySelectorAll('.build-list button')].every(b=>{
        const r=b.getBoundingClientRect(),p=b.querySelector('svg').getBoundingClientRect();
        return p.width>12&&p.left>=r.left+2&&p.right<=r.right-2&&p.top>=r.top+2&&p.bottom<=r.bottom-2&&r.right<=bounds.right&&r.bottom<caption.top;
      });
    }),result+' debrief contains every full portrait above the count');
    const unit=panel.locator('[data-action=unit-info]').last();await unit.click();check(await page.getByRole('dialog').isVisible(),'wrapped portrait opens its unit on '+result);
    await page.keyboard.press('Escape');
  }
  await page.evaluate(async()=>{
    const F=await import('/development/web-tests/helpers/battle-fixture.mjs'),q=__mindrealm,s=F.fixture('defense-depth',{revision:7});
    F.place(s,'phase_blade',6,7);const es=F.battle(s,['scrap_bulwark','shield_echo']);
    s.battle.queue.push({type:'static_drifter',entry:'north',at:999,group:0});
    es.forEach((e,i)=>Object.assign(e,{x:16+i*4,z:18,h:0,speed:0,facing:.9,cooldown:999,abilityClock:999}));
    q.loadState(s);
  });
  await page.locator('[data-action=pause]').click();
  await page.setViewportSize({width:320,height:568});
  check(await clearControls('.dock-toolbar button,.battle-clock'),'combat speed and pause stay clear of the filters on a phone');
  await page.locator('[data-action=speed][data-speed="2"]').click();
  check(await page.locator('[data-speed="2"]').getAttribute('aria-pressed')==='true','combat speed can be selected at phone width');
  await page.setViewportSize({width:1440,height:860});
  const volumes=await page.evaluate(()=>{
    const q=__mindrealm,f=q.field,b=q.getState().battle,renderer=f.realtime;
    const counts=()=>[0,120].map(arc=>(renderer.defenses.batches.get(arc)||[]).reduce((n,m)=>n+(m.visible?m.count:0),0));
    const render=()=>f.render(performance.now());
    f.aimCamera({...f.cameraPose(),x:18,z:18,yaw:.6,zoom:3},false,0);render();const active=counts();
    f.rotate(Math.PI,false);render();const rotated=counts();
    const guard=b.enemies[0],reserve=guard.shield;guard.shield=0;render();const broken=counts();guard.shield=reserve;render();const recharged=counts();
    let sprite=false;f.realtime=null;f.dirty=true;
    try{render();sprite=f.entityFrames.some(e=>e.type===guard.type&&e.renderMode!=='realtime-webgl');}finally{f.realtime=renderer;f.dirty=true;}
    const prototype=b.enemies.slice();
    b.enemies=Array.from({length:100},(_,i)=>({...prototype[i%2],id:'shields-'+i,x:10+i%10*2,z:10+Math.floor(i/10)*2,shield:0}));
    for(const e of b.enemies)e.shield=10;
    render();const crowded=counts();
    // Repaint the same frozen meshes so adaptive model LOD and the shadow pass stay identical.
    const meshes=[...renderer.defenses.batches.values()].flat().filter(mesh=>mesh.visible);
    const calls=()=>{renderer.renderer.render(renderer.scene,renderer.camera);return renderer.renderer.info.render.calls;};
    meshes.forEach(mesh=>mesh.visible=false);const base=calls();
    meshes.forEach(mesh=>mesh.visible=true);const extraCalls=calls()-base;
    b.enemies=prototype;render();
    return {active,rotated,broken,recharged,sprite,crowded,extraCalls};
  });
  check([volumes.active,volumes.rotated,volumes.recharged].every(v=>v.join()==='2,1')&&volumes.broken.join()==='1,0','shield break and recharge toggle the matching world surfaces');
  check(volumes.sprite,'the same shielded enemy renders through the sprite fallback');
  check(volumes.crowded.join()==='100,50'&&volumes.extraCalls>0&&volumes.extraCalls<=4,'100 shielded units add at most four draw calls '+JSON.stringify(volumes));
  check(!errors.length,'browser and GPU report no errors '+errors.join(' '));
  return {checks:checks.length,volumes,errors};
}
