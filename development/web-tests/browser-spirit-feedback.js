// Run with the isolated development server. No player storage is used.
async page => {
  const url = new URL(page.url());
  if (url.hostname !== '127.0.0.1' || url.port === '4173' || url.searchParams.get('qa') !== '1') throw Error('Use an isolated QA port');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.reload();
  await page.waitForFunction(() => window.__mindrealm?.field.realtime?.ready);
  const samples = [];
  for (const reduced of [false, true]) {
    await page.setViewportSize(reduced ? {width:390,height:844} : {width:1440,height:900});
    await page.evaluate(async reduced => {
      const {fixture,place,battle} = await import('/development/web-tests/helpers/battle-fixture.mjs');
      const {coreOf} = await import('/web/core/rules.js');
      const s = fixture('instrument-pressure', {revision:5}), core = coreOf(s);
      const tower = place(s,'pulse_array',core.x-4,core.z-8,{h:1});
      tower.cooldown = 40;
      const [enemy] = battle(s);
      s.battle.queue.push({type:'static_drifter',entry:'north',at:999,group:0});
      s.battle.total = s.battle.queue.length;
      s.battle.time = 45.4; tower.cooldown = .6;
      Object.assign(enemy,{x:core.x,z:core.z-6,speed:0,hp:1,pressure:15.8});
      const qa = window.__mindrealm;
      qa.getSettings().reducedMotion = reduced; qa.getSettings().tutorial = false;
      qa.loadState(s);
    },reduced);
    const seen = await page.evaluate(() => new Promise((resolve,reject) => {
      const start=performance.now(), values=new Set();
      let edge=false, notice='';
      function record() {
        const value=document.querySelector('#spirit-current')?.textContent;
        if(value)values.add(value);
        const layer=document.querySelector('.spirit-edge');
        if(layer && Number(getComputedStyle(layer).opacity)>.01)edge=true;
        notice=document.querySelector('.spirit-loss[data-cause="pressure"]')?.textContent||notice;
        if(value==='92.1' && notice)resolve({values:[...values],edge,notice,breach:window.__mindrealm.getState().stats.breachDamage});
        else if(performance.now()-start>8000)reject(Error('Expected a 7.9 spirit loss from the first kill'));
        else requestAnimationFrame(record);
      }
      record();
    }));
    if(seen.breach!==0 || !seen.notice.includes('死亡压力 −7.9') || seen.edge===reduced ||
       seen.values.some(v=>Number(v)<100 && Number(v)>92.1)===reduced)throw Error(JSON.stringify(seen));
    await page.waitForFunction(()=>!document.querySelector('.spirit-loss'));
    samples.push({reduced,...seen});
  }
  return {status:'SPIRIT_READOUT_OK',samples};
}
