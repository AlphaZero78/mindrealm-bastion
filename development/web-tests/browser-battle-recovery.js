// Run on the isolated development host. Only the in-memory QA store is used.
async page=>{
  const url=new URL(page.url());
  if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use the isolated QA server');
  const checks=[],errors=[];
  const check=(ok,name)=>{if(!ok)throw Error(name);checks.push(name);};
  const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.transitions.active&&!__mindrealm.dialogs.active&&!__mindrealm.dialogs.animations.size);
  const click=async selector=>{await idle();await page.locator(selector).first().click({timeout:5500});await idle();};
  const esc=async()=>{await page.keyboard.press('Escape');await idle();};
  const act=name=>click('[data-action="'+name+'"]');
  const confirm=()=>click('.modal-footer .primary');
  const positions=[['u6',18,22],['u4',16,32],['u5',16,15],['u1',15,27],['u2',14,25]];
  const viewport=(width,height)=>page.setViewportSize({width,height});
  const onError=e=>errors.push(e.message);
  const onConsole=m=>{if(m.type()==='error')errors.push(m.text());};
  page.on('pageerror',onError);page.on('console',onConsole);
  try{
    await viewport(320,568);await page.reload();await idle();
    const target=await page.evaluate(async()=>{
      const R=await import('/web/core/state.js'),q=__mindrealm,s=R.newRun('night-post-01');
      q.getSettings().tutorial=false;q.getSettings().reducedMotion=true;
      R.chooseNexus(s,s.nexus[0].options[2]);q.loadState(s);
      return R.availableNodes(s).find(n=>n.recovery==='reserve').id;
    });
    await click('.map-node[data-id="'+target+'"]');
    await page.waitForSelector('.route-order');
    check(await page.locator('.route-facts').evaluate(el=>el.innerText.includes('至少空出 3')&&el.scrollHeight<=el.clientHeight+1),'goal and route fit a phone together');
    await act('enter');await act('recovery-info');
    check((await page.locator('.order-details').innerText()).includes('当前空余带宽 20'),'preparation shows the actual free bandwidth');
    await esc();await act('start');
    check((await page.locator('.preflight').innerText()).includes('没有部署'),'empty defense warning is actionable');
    await esc();
    await viewport(1280,760);
    const shelf=page.locator('.warehouse-row'),cards=shelf.locator('.unit-card');
    check(await shelf.evaluate(row=>row.querySelectorAll('.unit-card').length===7&&row.scrollWidth<=row.clientWidth+1),'the opening seven fit without a clipped card at 1280');
    const zoom=await page.evaluate(()=>__mindrealm.field.zoomLevel);
    await viewport(960,540);await cards.first().hover();
    await page.mouse.wheel(0,280);
    await page.waitForFunction(()=>document.querySelector('.warehouse-row').scrollLeft>0,null,{timeout:2000});
    check(await page.evaluate(()=>__mindrealm.field.zoomLevel)===zoom,'wheel over the warehouse scrolls the cards without zooming the camera');
    await cards.first().focus();await cards.first().press('End');
    check(await cards.last().evaluate(el=>el===document.activeElement&&el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right+1),'End makes the last card reachable');
    await page.keyboard.press('ArrowLeft');
    check(await cards.nth(5).evaluate(el=>el===document.activeElement),'left arrow moves one card without deploying it');
    await page.keyboard.press('Home');
    check(await cards.first().evaluate(el=>el===document.activeElement&&el.parentElement.scrollLeft<=1),'Home returns to the first stored construct');
    await viewport(1366,768);await page.waitForFunction(()=>__mindrealm.field.realtime?.ready);
    await click('.unit-card[data-uid="u4"]');
    await page.waitForFunction(()=>__mindrealm.field.placementSites?.count>0);
    const goTo=async(x,z)=>{
      const p=await page.evaluate(([x,z])=>{
        const f=__mindrealm.field,r=f.canvas.getBoundingClientRect(),p=f.project(x+.5,z+.5,f.surfaceHeight(x,z));
        return {x:r.left+p.x,y:r.top+p.y};
      },[x,z]);
      await page.mouse.move(p.x,p.y);
    };
    await goTo(27,24);
    check(await page.locator('#placement-status .invalid').isVisible()&&!await page.locator('.placement-note').count(),'invalid terrain explains the failed footprint without a floating panel');
    await goTo(20,22);
    check(await page.evaluate(()=>__mindrealm.getContext().preview?.ok&&__mindrealm.field.placementSites.origins[22*41+20]),'marked cell and real pointer preview agree');
    await esc();
    check(await page.evaluate(()=>!__mindrealm.field.placementSites&&!__mindrealm.getContext().deployUid),'cancel clears the placement guide');

    await page.evaluate(async positions=>{
      const q=__mindrealm,s=q.getState(),R=await import('/web/core/state.js'),rules=await import('/web/core/rules.js');
      const trial=R.cloneState(s);trial.depth=2;
      R.addUnit(trial,'pulse_array');R.addUnit(trial,'pulse_array');
      for(const args of [positions[1],positions[2],['u8',20,22]])if(!rules.deploy(trial,...args).ok)throw Error('fusion preparation');
      q.loadState(trial);
    },positions);
    await click('[data-tab=deployed]');await click('.unit-card[data-uid="u5"]');
    await act('fuse');
    check(await page.locator('input[name=material][value=u9]').isChecked(),'fusion selects a stored duplicate first');
    await click('input[name=material][value=u4]');
    check(await page.locator('[data-dialog-upgrade=A]').isDisabled(),'cannot fuse a single material');
    await click('input[name=material][value=u8]');
    check((await page.locator('.material-warning').innerText()).includes('(20, 22)'),'the new position at risk is shown');
    await esc();
    check(await page.evaluate(()=>__mindrealm.getState().units.length===9&&__mindrealm.getState().units.every(u=>u.tier===1)),'cancel keeps every copy intact');
    await act('fuse');await click('input[name=material][value=u4]');await click('input[name=material][value=u8]');
    await click('[data-dialog-upgrade=A]');
    check(await page.evaluate(()=>{
      const units=__mindrealm.getState().units;
      return units.length===7&&units.some(u=>u.uid==='u5'&&u.tier===2&&u.branch==='A')&&units.some(u=>u.uid==='u4'&&u.z===32)&&!units.some(u=>['u8','u9'].includes(u.uid));
    }),'the deployed duplicate left unchecked survives at its original position');

    await page.evaluate(async({positions,target})=>{
      const q=__mindrealm,R=await import('/web/core/state.js'),rules=await import('/web/core/rules.js'),s=R.newRun('night-post-01');
      R.chooseNexus(s,s.nexus[0].options[2]);R.enterNode(s,target);
      for(const args of positions)if(!rules.deploy(s,...args).ok)throw Error('deployment '+args[0]);
      q.loadState(s);
    },{positions,target});
    await act('start');await confirm();await act('pause');
    check(await page.evaluate(()=>__mindrealm.getContext().paused&&__mindrealm.getState().battle.record.spare===3),'the goal locks in the three spare points at battle start');
    await page.evaluate(()=>__mindrealm.advance(105));await idle();
    check(await page.evaluate(()=>{
      const s=__mindrealm.getState();
      return s.phase==='reward'&&s.lastReport.achieved&&s.lastReport.score.kills===16&&s.lastReport.score.breaches===0;
    }),'real fixed-step combat unlocks the second tray on victory');
    await act('field-report');
    check(await page.locator('.report-unit').count()===5&&(await page.locator('.report-order').innerText()).includes('回收成功'),'report contains just the participating units and the completed goal');
    await esc();
    await click('[data-action=reward-batch][data-index="1"]');
    const saved=await page.evaluate(()=>{
      const q=__mindrealm,s=q.store.load().state;
      if(!s)return null;
      q.loadState(s);return s.rewardQueue[0];
    });
    check(saved?.recoveryBatch===1&&saved.options.join()===saved.reserves.slice(3).join(),'selected tray survives a reload');
    await click('[data-action=reward-batch][data-index="0"]');await click('[data-action=reward-batch][data-index="1"]');
    await act('reward');
    check(await page.evaluate(types=>{
      const s=__mindrealm.getState();return s.units.length===8&&types.includes(s.units.at(-1).type)&&s.rewardQueue[0]?.recoveryBatch===undefined;
    },saved.options),'switching twice still grants only the chosen unit');

    const queue=await page.evaluate(async target=>{
      const q=__mindrealm,R=await import('/web/core/state.js'),s=R.newRun('night-post-01');
      R.chooseNexus(s,s.nexus[0].options[2]);R.enterNode(s,target);
      while(s.units.length<12)R.addUnit(s,'pulse_array');
      s.pendingUnitRewards=1;R.finishBattle(s,{won:true});q.loadState(s);
      return s.rewardQueue.length;
    },target);
    await act('pass-unit');await esc();
    check(await page.evaluate(n=>__mindrealm.getState().rewardQueue.length===n,queue),'cancel leaves the full-bag reward pending');
    await act('pass-unit');await confirm();
    check(await page.evaluate(n=>{
      const s=__mindrealm.getState();return s.units.length===12&&s.rewardQueue.length===n-1;
    },queue),'declining a full-bag reward consumes no units or later offers');

    await viewport(320,568);
    const seed='test "远征" <&>';
    await page.evaluate(async seed=>{
      const q=__mindrealm,R=await import('/web/core/state.js'),s=R.newRun(seed,2);
      q.getProfile().unlockedPressure=2;
      R.chooseNexus(s,s.nexus[0].options[0]);
      R.enterNode(s,R.availableNodes(s).find(n=>n.recovery).id);
      s.spirit=1;q.loadState(s);
    },seed);
    await act('start');await confirm();await page.evaluate(()=>__mindrealm.advance(120));await idle();
    check(await page.locator('.debrief-goals').evaluate(el=>el.innerText.includes('0 / 1')),'a lost defense is counted once, with no free recovery');
    check(await page.locator('.debrief-actions button').evaluateAll(buttons=>buttons.length===3&&buttons.every(el=>{
      const box=el.getBoundingClientRect();return box.width>0&&box.left>=-1&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1;
    })),'all retry controls fit the smallest supported portrait');
    await act('retry-seed');
    check(await page.locator('#seed-input').inputValue()===seed&&await page.locator('#pressure-input').inputValue()==='2','the replay carries the exact seed and unlocked difficulty');
    await esc();
    check(await page.evaluate(()=>__mindrealm.getState().phase==='lost'&&__mindrealm.store.load().state.phase==='lost'),'cancel keeps the settled run');
    await act('retry-seed');await confirm();
    check(await page.evaluate(seed=>{
      const s=__mindrealm.getState();return s.phase==='nexus'&&s.seed===seed&&s.pressureLevel===2&&!s.lastReport&&s.stats.completedNodes===0;
    },seed),'confirmation starts a clean expedition');
    check(!errors.length,'no browser errors '+errors.join(' '));
    return {checks:checks.length,errors};
  }finally{
    page.off('pageerror',onError);page.off('console',onConsole);
  }
}
