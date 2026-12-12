// Native input on an isolated QA run. Sample the actual SVG stroke as Chromium paints it.
async page=>{
  const url=new URL(page.url());
  if(url.hostname!=='127.0.0.1'||url.port==='4173'||url.searchParams.get('qa')!=='1')throw Error('Use an isolated QA server');
  const checks=[],check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  const idle=()=>page.waitForFunction(()=>window.__mindrealm&&!__mindrealm.transitions.active&&!__mindrealm.dialogs.active&&!document.querySelector('.act-entry'));
  const click=async selector=>{await idle();await page.locator(selector).first().click();await idle();};
  const node=id=>page.locator('.map-node[data-id="'+id+'"]');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>{__mindrealm.getSettings().reducedMotion=false;__mindrealm.getSettings().tutorial=false;__mindrealm.render();});await idle();
  const key=page.locator('.home-primary');
  const surface=()=>key.evaluate(el=>{const s=getComputedStyle(el),b=el.getBoundingClientRect();return {box:[b.x,b.y,b.width,b.height],shadow:s.boxShadow,radius:parseFloat(s.borderRadius)};});
  await page.mouse.move(2,2);await page.waitForTimeout(350);const rest=await surface();
  await key.hover();await page.waitForTimeout(180);const lit=await surface();
  await page.mouse.down();await page.waitForTimeout(180);const down=await surface();await page.mouse.up();await idle();
  check(rest.radius>=8&&rest.shadow!=='none'&&rest.shadow!==lit.shadow&&lit.shadow!==down.shadow&&String(rest.box)===String(down.box),'rounded button lights and depresses without moving its hit area');
  const tier=page.locator('[data-pressure-preview="8"]'),seed=page.locator('#seed-input');
  const read=()=>page.locator('[data-difficulty-summary] small').first().innerText();
  await tier.hover();check((await read()).includes('压力 8 '),'hovering a pressure level previews it');
  await seed.hover();check((await read()).includes('压力 0 ')&&!await page.locator('.pressure-steps .previewing').count(),'leaving the grid clears its temporary level');
  await tier.click();await seed.hover();check((await read()).includes('压力 8 ')&&await page.locator('#pressure-input').inputValue()==='0','a deliberately inspected locked level keeps its explanation and the selected difficulty');
  await seed.fill('reference-0');await click('.modal-footer .primary');
  const gifts=page.locator('.nexus-gift');await gifts.first().click();await page.waitForTimeout(260);
  const railPos=selector=>page.locator(selector).evaluate(el=>getComputedStyle(el,'::after').transform);
  const giftRail='[data-switch-rail][data-rail-axis="y"]',first=await railPos(giftRail);
  await gifts.nth(2).click();await page.waitForTimeout(270);
  check(first!==await railPos(giftRail)&&await gifts.nth(2).getAttribute('aria-pressed')==='true','gift indicator settles on the chosen row');
  await click('[data-action="accept-gift"]');
  const ids=await page.evaluate(()=>{
    const all=__mindrealm.getState().maps[0].nodes,open=all.filter(n=>n.floor===0).sort((a,b)=>a.lane-b.lane);
    const lower=open.at(-1),upper=open[0],child=all.filter(n=>lower.next.includes(n.id)).sort((a,b)=>Math.abs(b.lane-lower.lane)-Math.abs(a.lane-lower.lane))[0];
    return {lower:lower.id,upper:upper.id,child:child.id,middle:open[1].id};
  });
  const sc=page.locator('#map-scroll'),blank=async()=>{const b=await sc.boundingBox();await page.mouse.move(b.x+7,b.y+8);};
  const reset=async()=>{await blank();await page.waitForTimeout(550);};
  const settled=(from,to)=>page.waitForFunction(({from,to})=>{
    const ink=document.querySelector('.route-ink'),edge=document.querySelector('.route-edge[data-from="'+from+'"][data-to="'+to+'"]');
    if(!ink?.hasAttribute('d')||ink.parentElement.dataset.target!==to||!edge)return false;
    const a=ink.getPointAtLength(ink.getTotalLength()),b=edge.getPointAtLength(edge.getTotalLength());
    return Math.hypot(a.x-b.x,a.y-b.y)<.07;
  },{from,to});
  const arm=async(from,to,ms)=>page.evaluate(({from,to,ms})=>{
    const svg=document.querySelector('.connections'),ink=svg.querySelector('.route-ink'),edge=svg.querySelector('.route-edge[data-from="'+from+'"][data-to="'+to+'"]');
    const total=edge.getTotalLength();
    window.__routeFrames=new Promise(done=>{
      const begin=()=>{
        const start=performance.now(),frames=[];
        function sample(now){
          const length=ink.hasAttribute('d')?ink.getTotalLength():0;
          const at=length?ink.getPointAtLength(length):null;
          const onEdge=edge.getPointAtLength(Math.min(total,length));
          const head=at&&ink.getPointAtLength(Math.max(0,length-1));
          const tangent=edge.getPointAtLength(Math.max(0,Math.min(total,length)-1));
          const angle=at&&Math.atan2(at.y-head.y,at.x-head.x);
          const expected=Math.atan2(onEdge.y-tangent.y,onEdge.x-tangent.x);
          frames.push({t:now-start,length,err:at?Math.hypot(at.x-onEdge.x,at.y-onEdge.y):0,angle,angleErr:at?Math.abs(Math.atan2(Math.sin(angle-expected),Math.cos(angle-expected))):0});
          if(now-start<ms)requestAnimationFrame(sample);else done({frames,total});
        }
        requestAnimationFrame(sample);
      };
      document.querySelector('#map-scroll').addEventListener('pointermove',begin,{once:true,capture:true});
    });
  },{from,to,ms});
  const frames=()=>page.evaluate(()=>window.__routeFrames);
  await reset();await arm('nexus',ids.lower,620);await node(ids.lower).hover();const growth=await frames();
  const middle=growth.frames.filter(f=>f.length>3&&f.length<growth.total-1);
  check(middle.length>=5&&middle.every(f=>f.err<.55&&f.angleErr<.09),'the growing tip lies on the drawn road and turns along its tangent in every sampled frame');
  const angles=middle.map(f=>f.angle);
  check(Math.max(...angles)-Math.min(...angles)>.18&&await page.locator('#route-arrowhead').getAttribute('orient')==='auto'&&await page.locator('.route-ink').getAttribute('marker-end')==='url(#route-arrowhead)','the arrowhead belongs to the curved shaft, including on steep bends');
  const when=ratio=>{
    const at=growth.total*ratio,i=growth.frames.findIndex(f=>f.length>=at),b=growth.frames[i],a=growth.frames[i-1]||{length:0,t:0};
    return a.t+(at-a.length)*(b.t-a.t)/(b.length-a.length);
  };
  check(when(.2)-when(.01)>(when(.6)-when(.41))*1.18&&when(.99)-when(.8)>(when(.6)-when(.41))*1.18,'measured arc length accelerates out of the origin and decelerates into the destination');
  await settled('nexus',ids.lower);await node(ids.child).hover();await settled(ids.lower,ids.child);
  check(await page.locator('.route-ink').evaluate(el=>(el.getAttribute('d').match(/C/g)||[]).length===2),'a connected child extends the existing branch through the previous node');
  await arm('nexus',ids.upper,950);await node(ids.upper).hover();const change=await frames();await settled('nexus',ids.upper);
  const sizes=change.frames.map(f=>f.length),low=Math.min(...sizes),fork=sizes.indexOf(low);
  check(sizes[0]>100&&low<12&&fork>1&&fork<sizes.length-2&&sizes.at(-1)>60,'sibling switch retracts to the shared fork before drawing the other curve');
  await reset();await node(ids.lower).hover();
  await page.waitForFunction(()=>{const el=document.querySelector('.route-ink');return el.hasAttribute('d')&&el.getTotalLength()>16;});
  await page.evaluate(()=>{
    const el=document.querySelector('.route-ink'),p=()=>el.getPointAtLength(el.getTotalLength());
    window.__handover=new Promise(done=>document.querySelector('#map-scroll').addEventListener('pointerout',()=>{
      const a=p();queueMicrotask(()=>{const b=p();done(Math.hypot(a.x-b.x,a.y-b.y));});
    },{once:true,capture:true}));
  });
  await node(ids.middle).hover();const jump=await page.evaluate(()=>__handover);await settled('nexus',ids.middle);
  check(jump<30&&await node(ids.middle).evaluate(n=>n.classList.contains('is-inspected')),'a rapid retarget keeps the tip on screen and lands on the latest node');
  await blank();
  check(!await page.locator('.is-inspected,.is-linked,.route-trace[data-target]').count()&&!await page.locator('#route-tooltip').isVisible(),'empty map clears temporary artwork, lines and reader');
  await node(ids.upper).click();await node(ids.lower).hover();await settled('nexus',ids.lower);await blank();
  check(await node(ids.upper).getAttribute('aria-pressed')==='true'&&await page.locator('.route-commit').getAttribute('data-id')===ids.upper&&!await page.locator('.map-node.is-inspected').count(),'hovering another branch keeps the explicitly chosen destination');
  await page.keyboard.press('Escape');await node(ids.upper).focus();await page.keyboard.press('ArrowDown');
  const focus=await page.evaluate(()=>document.activeElement.dataset.id);await settled('nexus',focus);
  await page.keyboard.press('Enter');check(await page.locator('.route-commit').evaluate(b=>b===document.activeElement),'keyboard activation reaches the chosen destination button');
  await page.keyboard.press('Escape');await blank();await node(ids.lower).hover();
  await sc.dispatchEvent('pointercancel',{pointerType:'mouse'});
  check(!await page.locator('.route-trace[data-target],.map-node.is-inspected').count(),'pointer cancellation clears the trace');
  await node(ids.upper).hover();await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  check(!await page.locator('.route-trace[data-target],.map-node.is-inspected').count(),'losing window focus clears the trace');
  await page.setViewportSize({width:1180,height:700});await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{__mindrealm.getSettings().uiScale=1.25;__mindrealm.render();});await idle();
  await node(ids.upper).hover();await settled('nexus',ids.upper);
  const fit=await node(ids.upper).evaluate(el=>{
    const ink=document.querySelector('.route-ink'),tip=ink.getPointAtLength(ink.getTotalLength()).matrixTransform(ink.getScreenCTM()),b=el.querySelector('.route-symbol').getBoundingClientRect();
    return Math.abs(Math.hypot(tip.x-b.x-b.width/2,tip.y-b.y-b.height/2)-b.width/2);
  });
  check(fit<5&&await node(ids.upper).evaluate(el=>getComputedStyle(el).outlineStyle==='none'&&getComputedStyle(el).borderRadius==='50%'),'reduced motion snaps to the illustrated seal at the resized interface scale');
  await sc.evaluate(el=>el.scrollLeft=470);await page.waitForTimeout(75);
  check(!await node(ids.upper).evaluate(el=>el.classList.contains('is-inspected')),'panning underneath a stationary pointer releases the old branch');
  const next=await page.evaluate(id=>{
    const s=__mindrealm.getState(),chosen=s.maps[s.act].nodes.find(n=>n.id===id);
    chosen.completed=true;s.floor=chosen.floor;s.nextNodes=[...chosen.next];__mindrealm.loadState(s);
    return chosen.next[0];
  },ids.lower);
  await idle();await node(next).hover();await settled(ids.lower,next);
  await node(ids.upper).hover();
  check(!await page.locator('.route-trace[data-target],.route-ink[d]').count()&&(await page.locator('#route-tooltip').innerText()).includes('当前路线不可达'),'an unchosen earlier station has no arrow, even though it has an incoming edge');
  // Measure drawn seals, captions and buttons with the same scaled layout the player uses.
  for(const [width,height] of [[960,540],[320,568]]){
    await page.setViewportSize({width,height});
    await page.evaluate(async()=>{
      const R=await import('/web/core/state.js'),s=R.newRun('shieldRoute1');
      R.chooseNexus(s,s.nexus[0].options[0]);__mindrealm.loadState(s);
    });
    await click('.map-node.available');
    check(await page.evaluate(()=>{
      const bounds=s=>document.querySelector(s).getBoundingClientRect();
      const panel=bounds('.route-inspector'),button=bounds('.route-commit'),ruler=bounds('.route-ruler');
      const labels=[...document.querySelectorAll('.map-node.available .route-node-label')].map(e=>e.getBoundingClientRect());
      const seals=[...document.querySelectorAll('.map-node.available .route-symbol')].map(e=>e.getBoundingClientRect());
      return button.bottom<=panel.bottom&&button.top>=panel.top&&labels.length>1&&labels.every(a=>a.bottom<=ruler.top&&
        seals.every(b=>a.top>=b.bottom||a.bottom<=b.top));
    }),'route captions and pinned action fit at '+width);
    await click('.route-commit');
    await page.evaluate(async()=>{
      const R=await import('/web/core/state.js'),s=__mindrealm.getState();
      R.finishBattle(s,{won:true});__mindrealm.loadState(s);
    });
    await idle();
    check(await page.locator('.choice-card').evaluateAll(cards=>cards.length===3&&cards.every(card=>{
      const art=card.querySelector('.choice-art .sprite').getBoundingClientRect(),title=card.querySelector('h3').getBoundingClientRect();
      const claim=card.querySelector('[data-action=reward]').getBoundingClientRect();
      return art.width>30&&(art.bottom<=title.top||art.right<=title.left)&&(innerWidth<700||claim.bottom<=innerHeight);
    })),'reward portraits stay clear of titles and actions at '+width);
  }
  return {checks,framesOnFirstBend:middle.length,tangentErrorDegrees:Math.max(...middle.map(f=>f.angleErr))*180/Math.PI,firstFifthMs:Math.round(when(.2)-when(.01)),middleFifthMs:Math.round(when(.6)-when(.41)),lastFifthMs:Math.round(when(.99)-when(.8)),forkLength:low,scaledTipGap:fit};
}
