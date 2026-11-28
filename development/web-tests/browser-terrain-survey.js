// Real clicks on the game terrain. The five-terrace fixture at the end checks every legend ink.
async page=>{
  const url=new URL(page.url());
  if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use an isolated QA server');
  const checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.dialogs.active&&!__mindrealm.transitions.active);
  const click=async selector=>{await idle();await page.locator(selector).first().click();await idle();};
  const shot=async name=>{if(url.searchParams.has('shots'))await page.screenshot({path:'refit-'+name+'.jpg',quality:91});};
  await page.setViewportSize({width:1440,height:900});
  await page.evaluate(async()=>{
    const q=__mindrealm,R=await import('/web/core/state.js'),s=R.newRun('reference-0');
    q.getSettings().reducedMotion=true;q.getSettings().tutorial=true;R.chooseNexus(s,s.nexus[0].options[0]);R.enterNode(s,s.nextNodes[0]);q.loadState(s);q.field.frameBoard();
  });
  await idle();const board=page.locator('#battle-viewport'),prep=await board.boundingBox();
  check(prep.x<1&&prep.width===1440&&!await page.locator('.battle-sidebar').isVisible()&&!await page.locator('.deployment-plan').count(),'preparation has a full-width battlefield without a deployment overview');
  await shot('prep');await click('.unit-card');
  check(await page.locator('#inspector .inspector').isVisible()&&(await board.boundingBox()).width>prep.width*.80,'a selected construction gets a compact voluntary inspector');
  await page.keyboard.press('Escape');await idle();
  check((await board.boundingBox()).width===prep.width,'dismissing the inspector restores the whole field');
  await click('[data-action="tab-terrain"]');
  check(await page.locator('.height-key span').count()===5&&(await board.boundingBox()).width===prep.width,'editing keeps the full field and shows levels zero to four');
  await shot('heights');
  await click('[data-tool="ramp"]');
  check(await page.locator('[data-action="brush"]').inputValue()==='single'&&await page.locator('[data-action="direction"]').inputValue()==='auto','slope tool opens with a single tile and automatic direction');
  const target=await page.evaluate(async()=>{
    const q=__mindrealm,R=await import('/web/core/rules.js'),s=q.getState(),f=q.field,model=f.reliefFor(s),options=[];
    for(let z=6;z<34;z++)for(let x=6;x<34;x++){
      const c=R.cellAt(s,x,z),dirs=R.rampDirections(s,x,z);
      if(c.protected||c.ramp>=0||dirs.length<2)continue;
      const safe=dirs.filter(dir=>{
        const d=R.DIRECTIONS[dir],X=x+.5+d.x*.27,Z=z+.5+d.z*.27;
        return Math.hypot(model.heightAt(X+.04,Z)-model.heightAt(X-.04,Z),model.heightAt(X,Z+.04)-model.heightAt(X,Z-.04))/.08<1.7;
      });
      if(safe.length>1)options.push({x,z,dirs:safe,h:c.h,focus:s.focus});
    }
    const p=options.sort((a,b)=>Math.hypot(a.x-20,a.z-20)-Math.hypot(b.x-20,b.z-20))[0];if(!p)throw Error('Expected two adjacent higher terraces');
    Object.assign(f.camera,{x:p.x+.5,z:p.z+.5});f.zoomLevel=2.6;f.updateScale();f.dirty=true;f.render(performance.now());return p;
  });
  const point=async(x,z,dir=-1)=>page.evaluate(async({x,z,dir})=>{
    const q=__mindrealm,f=q.field,R=await import('/web/core/rules.js'),d=R.DIRECTIONS[dir]||{x:0,z:0},X=x+.5+d.x*.27,Z=z+.5+d.z*.27,model=f.reliefFor(f.state),p=f.project(X,Z,model.heightAt(X,Z)),r=f.canvas.getBoundingClientRect();
    return{x:r.x+p.x,y:r.y+p.y};
  },{x,z,dir});
  const move=async(x,z,dir)=>{const p=await point(x,z,dir);await page.mouse.move(p.x,p.y);await page.waitForFunction(({x,z})=>{const c=__mindrealm.getContext();return c.hover?.x===x&&c.hover?.z===z;},{x,z});return p;};
  for(const dir of target.dirs.slice(0,2)){
    await move(target.x,target.z,dir);
    await page.waitForFunction(dir=>__mindrealm.getContext().preview?.ok&&__mindrealm.field.selection.direction===dir,dir);
    check(await page.locator('#placement-status').innerText().then(t=>t.includes(target.h+' 级 → '+(target.h+1)+' 级')),'pointer selects higher neighbor '+dir+' and reports both levels');
  }
  await shot('slope');const direction=target.dirs[1],chosen=await point(target.x,target.z,direction);await page.mouse.click(chosen.x,chosen.y);
  const draft=await page.evaluate(({x,z})=>{const q=__mindrealm,b=q.getContext().terrainBatch,s=q.getState();return{dir:b?.cells.find(c=>c.x===x&&c.z===z)?.after.ramp,cost:b?.cost,actual:s.terrain.cells[z*s.terrain.size+x].ramp,focus:s.focus};},target);
  check(draft.dir===direction&&draft.actual===-1&&draft.focus===target.focus&&draft.cost>0,'draft uses the displayed edge without charging');
  await click('[data-action="terrain-commit"]');await click('[data-modal="close"]');
  check(await page.evaluate(()=>!!__mindrealm.getContext().terrainBatch),'cancelling the bill keeps the draft');
  await click('[data-action="terrain-commit"]');await click('.modal-footer .primary');
  const result=await page.evaluate(async({x,z,dir})=>{const q=__mindrealm,R=await import('/web/core/rules.js'),s=q.getState(),d=R.DIRECTIONS[dir],saved=q.store.load().state;return{ramp:R.cellAt(s,x,z).ramp,passable:R.edgeInfo(s,{x,z},{x:x+d.x,z:z+d.z}).passable,focus:s.focus,savedRamp:R.cellAt(saved,x,z).ramp};},{...target,dir:direction});
  check(result.ramp===direction&&result.savedRamp===direction&&result.passable&&result.focus===target.focus-draft.cost,'confirmed slope is traversable, charged once and saved');
  await click('[data-action="undo"]');check(await page.evaluate(({x,z,focus})=>{const s=__mindrealm.getState();return s.focus===focus&&s.terrain.cells[z*s.terrain.size+x].ramp===-1;},target),'undo restores the original tile and focus');
  const invalid=await page.evaluate(async({x,z})=>{const R=await import('/web/core/rules.js'),dirs=R.rampDirections(__mindrealm.getState(),x,z);return [0,1,2,3].find(v=>!dirs.includes(v));},target);
  if(invalid!==undefined){
    await page.locator('[data-action="direction"]').selectOption(String(invalid));await move(target.x,target.z,-1);
    check(await page.evaluate(()=>!__mindrealm.getContext().preview.ok),'wrong manual direction shows an invalid preview');const p=await point(target.x,target.z);await page.mouse.click(p.x,p.y);
    check(await page.evaluate(()=>!__mindrealm.getContext().terrainBatch),'invalid slope creates no draft');
  }
  await page.keyboard.press('Escape');check(!await page.locator('.height-key').count(),'exiting terrain editing removes its key and tool');
  const labels=await page.evaluate(async()=>{
    const q=__mindrealm,R=await import('/web/core/state.js'),s=R.cloneState(q.getState()),n=s.terrain.size;
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){const c=s.terrain.cells[z*n+x];c.h=Math.min(4,Math.floor(5*x/n));c.ramp=-1;}
    s.terrain.revision++;q.loadState(s);q.field.frameBoard();
    const proto=CanvasRenderingContext2D.prototype,text=proto.fillText,observed=new Set();
    try{proto.fillText=function(value,...args){if(this.canvas===q.field.surveyLayer)observed.add(value);return text.call(this,value,...args);};
      document.querySelector('[data-action="tab-terrain"]').click();q.field.render(performance.now());
    }finally{proto.fillText=text;}
    return [...observed].sort();
  });
  check(labels.join('')==='01234','the actual terrain canvas prints a numeric label on every tested elevation');
  return{checks,prep,selectedTile:target,commit:result,labels};
}
