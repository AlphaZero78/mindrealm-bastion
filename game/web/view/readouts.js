import {escapeHTML, n} from '../ui.js';

function format(value, style) {
  if (style === 'decimal' || style === 'clock') return n(value);
  if (style === 'two') return String(Math.round(value)).padStart(2, '0');
  return n(Math.round(value));
}

export function readout(key, value, style = 'integer') {
  return `<span class="game-number" data-readout="${escapeHTML(key)}" data-value="${Number(value)}" data-format="${style}">${format(value, style)}</span>`;
}

function sample(track, now) {
  if (!track.duration) return track.to;
  const t = Math.min(1, Math.max(0, (now - track.start) / track.duration));
  const fraction = track.style === 'clock' ? t : t*t*(3-2*t);
  return track.from + (track.to-track.from)*fraction;
}

function paint(track, value) {
  const integers = track.key!=='spirit' && track.style==='decimal' && Number.isInteger(track.from) && Number.isInteger(track.to);
  const text = format(value, integers?'integer':track.style);
  for (const node of track.nodes) {
    if (node.textContent !== text) node.textContent = text;
  }
  if (track.meter) {
    const max = Math.max(1, Number(track.meter.getAttribute('aria-valuemax')));
    const sweep = (256*Math.min(1, Math.max(0, value/max))).toFixed(1)+'deg';
    if (track.meter.style.getPropertyValue('--hud-sweep') !== sweep) track.meter.style.setProperty('--hud-sweep',sweep);
  }
  if (track.bar) track.bar.value = Math.min(track.bar.max, value);
}

function accent(track, from, now) {
  if (track.style === 'clock' || now-track.lastAccent < 260) return;
  track.lastAccent = now;
  for (const node of track.nodes) {
    if (!node.animate) continue;
    const down = track.to < from;
    if (track.key === 'spirit') {
      const window = node.closest('.dial-window'), echo = window?.querySelector('.dial-echo');
      if (!echo) continue;
      echo.textContent = format(from, track.style);
      echo.getAnimations().forEach(a => a.cancel());
      echo.animate([{opacity:.85,transform:'translateY(0)'},{opacity:0,transform:`translateY(${down?'':'-'}95%)`}],
        {duration:280,easing:'cubic-bezier(.40,0,.75,1)'});
      node.getAnimations().forEach(a => a.cancel());
      node.animate([{opacity:.25,transform:`translateY(${down?'-':''}72%)`},{opacity:1,transform:'translateY(0)'}],
        {duration:410,easing:'cubic-bezier(.18,.70,.26,1)'});
    } else {
      node.animate([{color:down?'#efc3a4':'#d4ebdb',transform:`translateY(${down?'-':''}.12em)`},{transform:'translateY(0)'}],
        {duration:245,easing:'ease-out'});
    }
  }
}

// Records follow the value (including duplicate readouts) when a screen is redrawn.
// A newly loaded run starts at its own numbers. Game rules always use the real value.
export class ReadoutMotion {
  constructor() {
    this.tracks = new Map();
    this.active = new Set();
  }
  target(key) { return this.tracks.get(key)?.to; }
  moving(key) { return this.active.has(this.tracks.get(key)); }
  bind(roots, scope, reduced, now = performance.now()) {
    if (this.scope !== scope) { this.tracks.clear(); this.active.clear(); this.scope = scope; }
    this.reduced = reduced;
    const groups = new Map();
    for (const root of roots) for (const node of root.querySelectorAll('[data-readout]')) {
      const key = node.dataset.readout;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(node);
    }
    for (const [key, track] of this.tracks) if (!groups.has(key)) {
      this.tracks.delete(key); this.active.delete(track);
    }
    for (const [key, nodes] of groups) {
      const target = Number(nodes[0].dataset.value);
      if (!Number.isFinite(target)) continue;
      let track = this.tracks.get(key);
      if (!track) {
        track = {key, from:target, to:target, duration:0, start:now, lastAccent:-Infinity};
        this.tracks.set(key, track);
      }
      track.nodes = nodes; track.style = nodes[0].dataset.format;
      if(key==='spirit')track.meter=nodes[0].closest('[role="meter"]');
      if(key==='xp')track.bar=nodes[0].closest('.hud-experience')?.querySelector('progress');
      this.set(key, target, now);
      if (reduced) {
        track.duration = 0; this.active.delete(track);
        for(const el of nodes) el.getAnimations?.().forEach(a=>a.cancel());
        track.meter?.querySelector('.dial-echo')?.getAnimations().forEach(a=>a.cancel());
      }
      paint(track, sample(track, now));
    }
  }
  set(key, target, now = performance.now(), startValue) {
    const track = this.tracks.get(key);
    if (!track || !Number.isFinite(target) || target === track.to) return;
    const from = startValue ?? sample(track, now);
    track.from = from; track.to = target; track.start = now;
    for (const node of track.nodes) node.dataset.value = String(target);
    if (this.reduced || from===target) {
      track.duration = 0; this.active.delete(track); paint(track, target); return;
    }
    track.duration = key === 'spirit' ? Math.min(820, 440+52*Math.sqrt(Math.abs(target-from)))
      : track.style === 'clock' || track.style === 'control' ? 175 : 340;
    this.active.add(track);
    accent(track, from, now);
  }
  tick(now) {
    for (const track of this.active) {
      if (now >= track.start + track.duration) { track.duration = 0; this.active.delete(track); }
      paint(track, sample(track, now));
    }
  }
}
