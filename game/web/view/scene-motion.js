// The same city is viewed at different distances: a route, an illustrated
// encounter, a field instrument, or a page of the expedition records.
const desk = new Set(['settings', 'help', 'credits', 'codex']);
const stories = new Set(['event', 'outcome', 'nexus', 'interlude', 'won', 'lost']);
const fields = new Set(['prep', 'battle']);
const CENTER = Object.freeze({ x: .48, y: .49 });
const EASE = 'cubic-bezier(.22,.68,.22,1)';

export function describeView(screen, state) {
  let kind = screen;
  if (screen === 'run' && state) {
    kind = state.phase;
    if (kind === 'node') {
      kind = state.currentNode?.eventData ? (state.currentNode.eventData.outcome ? 'outcome' : 'event') : state.currentNode?.type || 'node';
    }
  }
  return { kind, node: state?.currentNode?.id, event: state?.currentNode?.eventData?.id, seed: state?.seed, act: state?.act };
}

export function passageBetween(from, to, chapterEntry = false) {
  if (!from || !to) return null;
  const a = from.kind, b = to.kind;
  if (chapterEntry) return { kind: 'chapter', duration: 310 };
  if (a === 'event' && b === 'outcome' && from.node === to.node && from.event === to.event && from.act === to.act && from.seed === to.seed) return { kind: 'decision', duration: 365 };
  if (a === b && (desk.has(b) || b === 'reward')) return { kind: 'leaf', duration: 235 };
  if (desk.has(a) || desk.has(b) || b === 'menu') {
    return { kind: 'pan', direction: b === 'menu' || (desk.has(a) && !desk.has(b)) ? -1 : 1, duration: 380 };
  }
  if (stories.has(b)) return { kind: 'open', duration: b === 'event' ? 1160 : 840 };
  if (stories.has(a)) return { kind: 'close', duration: a === 'outcome' || a === 'event' ? 680 : 615 };
  if (fields.has(a) && fields.has(b)) return { kind: 'engage', duration: 220 };
  if (b === 'map') return { kind: 'return', duration: 345 };
  return { kind: 'file', duration: 405 };
}

export function routePoint(root, id, viewport) {
  if (!id) return null;
  const chart = root.querySelector('.map-scroll');
  if (!chart) return null;
  const button = [...chart.querySelectorAll('.map-node')].find(node => node.dataset.id === id);
  if (!button) return null;
  const bounds = (button.querySelector('.route-symbol') || button).getBoundingClientRect();
  const frame = chart.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2, y = bounds.top + bounds.height / 2;
  if (!bounds.width || x < frame.left || x > frame.right || y < frame.top || y > frame.bottom) return null;
  return { x: x / viewport.innerWidth, y: y / viewport.innerHeight };
}

// The alpha image is solid in its middle, with split nibs, pinholes and
// detached drops around its edge. Only its size and position are animated.
function inkTrack(point, width, height, inverse, rim) {
  function impression(spread) {
    const travel = spread * spread * (3 - 2 * spread);
    const cx = (point.x + (CENTER.x - point.x) * travel) * width;
    const cy = (point.y + (CENTER.y - point.y) * travel) * height;
    const scale = .002 + 2.95 * spread;
    // Keep the developing mark reasonably round on ultrawide and portrait screens.
    const w = scale * Math.max(width, height * .95);
    const h = scale * Math.max(height, width * .58) * (1 + .12 * (1 - spread));
    const size = w.toFixed(2) + 'px ' + h.toFixed(2) + 'px';
    const pos = (cx - w / 2).toFixed(2) + 'px ' + (cy - h / 2).toFixed(2) + 'px';
    return {size, pos};
  }
  return Array.from({length: 21}, (_, i) => {
    const offset = i / 20, outer = impression(offset);
    if (rim) {
      const inner = impression(offset - .028 * Math.sin(Math.PI * offset));
      return {offset, maskSize: outer.size + ', ' + inner.size, maskPosition: outer.pos + ', ' + inner.pos};
    }
    return {offset, maskSize: (inverse ? '100% 100%, ' : '') + outer.size,
      maskPosition: (inverse ? '0px 0px, ' : '') + outer.pos};
  });
}

export function prepareInk(viewport) {
  if (!viewport?.CSS?.supports?.('mask-composite', 'exclude') || !viewport.Image) return null;
  const image = new viewport.Image();
  image.crossOrigin = 'anonymous';
  image.src = '/assets/game/ui/signal-ink.png';
  return image;
}

function developInk(record, motion, viewport, play) {
  const { overlay } = record, doc = overlay.ownerDocument;
  const negative = motion.kind === 'open';
  const paper = doc.createElement('div'), pigment = doc.createElement('div');
  paper.className = 'ink-impression'; pigment.className = 'ink-bleed';
  const mode = negative ? 'ink-negative' : 'ink-positive';
  pigment.dataset.ink = negative ? motion.to : motion.from;
  paper.classList.add(mode); pigment.classList.add('ink-rim');
  while (overlay.firstChild) paper.append(overlay.firstChild);
  overlay.append(paper, pigment);
  record.ink = { paper, pigment };
  const point = motion.point || CENTER;
  // A small first mark, a fast sweep through the picture, then a long settling edge.
  const eventPage = motion.to === 'event' || motion.from === 'event' || motion.from === 'outcome';
  const options = { direction: negative ? 'normal' : 'reverse', easing: eventPage ? 'cubic-bezier(.62,.012,.20,1)' : 'cubic-bezier(.45,.04,.37,1)' };
  for (const node of [pigment, paper]) {
    play(node, inkTrack(point, viewport.innerWidth, viewport.innerHeight, negative, node === pigment), options);
  }
  if (eventPage && negative) {
    const veil=doc.createElement('div');
    veil.className='page-veil';paper.append(veil);
    play(veil,[{opacity:0},{offset:.22,opacity:.26},{opacity:.26}],{easing:'ease-out'});
  }
}

const arrivals = {
  menu: ['.home-title', '.home-dock', '.home-profile'],
  map: ['.journey-head', '.route-inspector'],
  event: ['.event-location', '.event-story'],
  outcome: ['.event-outcome-copy'],
  nexus: ['.messenger-caption', '.gift-counter header', '.nexus-offers'],
  interlude: ['.act-passage-content'],
  won: ['.debrief-title', '.summary-numbers', '.debrief-panels'], lost: ['.debrief-title', '.summary-numbers', '.debrief-panels'],
  prep: ['.dock-toolbar'], battle: ['.arrival-strip'],
  reward: ['.content-heading', '.choice-grid, .item-reward'],
  settings: ['.content-heading', '.settings-grid'], help: ['.content-heading', '.manual-sections'],
  credits: ['.content-heading', '.credits-list'], codex: ['.collection-header', '.codex-grid, .help-grid, .choice-grid'],
};
const serviceArrival = ['.content-heading', '.node-content'];

export function playPassage(record, app, motion, viewport, transform, inkReady) {
  const duration = motion.duration;
  const play = (node, frames, options = {}) => {
    const animation = node.animate(frames, { duration, easing: EASE, fill: 'both', ...options });
    Promise.resolve(animation.finished).catch(() => {});
    record.animations.push(animation);
  };
  if ((motion.kind === 'open' || motion.kind === 'close') && inkReady) {
    developInk(record, motion, viewport, play);
  } else {
    const direction = motion.direction || 1;
    const pan = motion.kind === 'pan';
    const still = ['engage', 'decision', 'leaf'].includes(motion.kind);
    const outgoing = pan ? 'translateX(' + (-4 * direction) + 'vw) scale(1.035)' : 'none';
    const incoming = pan ? 'translateX(' + (4 * direction) + 'vw) scale(1.035)' :
      motion.kind === 'return' ? 'translateY(-11px) scale(1.018)' : 'translateY(12px) scale(.992)';
    play(record.overlay, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: outgoing }],
      motion.kind === 'decision' ? {duration: 175, easing: 'ease-in-out'} : {});
    if (!still) {
      // A toolbar attached to the glass stays at y=0 throughout navigation.
      const surface=app.querySelector('.run-hud')?.nextElementSibling || app;
      const end=surface===app ? transform : 'none';
      play(surface, [{ opacity: .32, transform: incoming + (end === 'none' ? '' : ' ' + end) },
        { offset: .70, opacity: 1 }, { opacity: 1, transform:end }]);
    }
  }
  const selectors = arrivals[motion.to] || serviceArrival;
  selectors.forEach((selector, index) => {
    const part = app.querySelector(selector);
    if (!part) return;
    const delay = Math.round(duration * ((motion.to==='event'?.24:.12) + index * .105));
    play(part, [{ opacity: 0, transform: 'translateY(' + (7 + index * 2) + 'px)' },
      { opacity: 1, transform: 'none' }], { delay, duration: Math.round(duration * .67) - index * 9 });
  });
}
