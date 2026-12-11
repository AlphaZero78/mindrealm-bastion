import {n} from '../ui.js';

const causes = {
  pressure: ['死亡压力', '≈', '153 213 226'],
  breach: ['突破伤害', '↘', '241 160 118'],
  drain: ['精神征收', '↓', '206 178 225'],
  event: ['事件代价', '−', '219 183 146'],
  gift: ['赠礼代价', '−', '219 183 146'],
};
const HOLD = 2250, FADE = 280;

export class SpiritFeedback {
  constructor() { this.rows = new Map(); this.lastPulse = -Infinity; }

  bind(root, scope, reduced, now = performance.now()) {
    if (scope !== this.scope) {
      this.rows.clear(); this.scope = scope; this.lastPulse = -Infinity;
    }
    this.reduced = reduced;
    this.notice = root.querySelector('.spirit-notice');
    this.rim = root.querySelector('.dial-rim');
    this.edge = root.querySelector('.spirit-edge');
    if(reduced) for(const layer of [this.rim,this.edge]) layer?.getAnimations().forEach(a=>a.cancel());
    this.tick(now);
    for (const entry of this.rows.values()) {
      this.draw(entry);
      if(reduced)entry.number?.getAnimations().forEach(a=>a.cancel());
    }
  }

  receive(events, now = performance.now()) {
    const totals = new Map();
    for (const {spiritCause, amount} of events) {
      if (causes[spiritCause] && amount > 0) totals.set(spiritCause, (totals.get(spiritCause)||0) + amount);
    }
    for (const [cause, amount] of totals) this.loss(cause, amount, now);
    return totals.size > 0;
  }

  loss(cause, amount, now = performance.now()) {
    if (!this.notice || !(amount > 0)) return;
    let entry = this.rows.get(cause);
    if (!entry) { entry = {cause, amount:0}; this.rows.set(cause, entry); }
    // Nearby hits share a line; a continuous stream starts a fresh subtotal each second.
    if (entry.start == null || now-entry.last > 650 || now-entry.start >= 1100) {
      entry.start = now; entry.amount = 0;
    }
    entry.amount += amount; entry.last = now;
    this.draw(entry);
    if (this.reduced || now-this.lastPulse < 420) return;
    this.lastPulse = now;
    const peak = .38 + .37*Math.min(1,amount/14);
    for (const layer of [this.rim, this.edge]) {
      if (!layer?.animate) continue;
      layer.style.setProperty('--loss-ink', causes[cause][2]);
      layer.getAnimations().forEach(animation => animation.cancel());
      const frames=[{opacity:0},{opacity:peak,offset:.24},{opacity:peak*.59,offset:.49},{opacity:0}];
      if(layer===this.edge){
        const reach=44+Math.min(amount,20)*1.7;
        [8,reach*.83,reach,10].forEach((v,i)=>{frames[i]['--signal-reach']=v+'px';});
      }
      layer.animate(frames,{duration:layer===this.rim?900:1150,easing:'ease-in-out'});
    }
  }

  draw(entry) {
    if (!this.notice) return;
    const [label, symbol, color] = causes[entry.cause];
    if (entry.node?.parentElement !== this.notice) {
      const doc = this.notice.ownerDocument;
      entry.node = doc.createElement('span'); entry.node.className = 'spirit-loss';
      const sign = doc.createElement('i'); sign.textContent = symbol; sign.setAttribute('aria-hidden','true');
      entry.node.dataset.cause = entry.cause; entry.node.style.setProperty('--loss-ink',color);
      entry.number = doc.createElement('b');
      entry.node.append(sign, doc.createTextNode(label+' '), entry.number);
      this.notice.append(entry.node);
    }
    entry.node.classList.remove('leaving');
    const text = '−' + (entry.amount < .05 ? '<0.1' : n(entry.amount));
    if (entry.number.textContent !== text) {
      if(entry.number.textContent && !this.reduced && !entry.number.getAnimations().length){
        entry.number.animate([{transform:'translateY(-2px)',opacity:.65},{transform:'translateY(0)',opacity:1}],
          {duration:180,easing:'ease-out'});
      }
      entry.number.textContent = text;
    }
  }

  tick(now) {
    for (const [cause, entry] of this.rows) {
      if (now-entry.last >= HOLD+FADE) {
        entry.node?.remove(); this.rows.delete(cause);
      } else if (now-entry.last >= HOLD) entry.node?.classList.add('leaving');
    }
  }
}
