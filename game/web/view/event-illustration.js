import {eventArtPath} from '../core/event-stories.js';
import {escapeHTML} from '../ui.js';

// Centers and radii are percentages of the uncropped illustration. Keep each
// moving detail on its own water, distant air or light source, away from faces.
const details = {
  abandoned_relay: ['reflection',65,74,14,20], archived_voice: ['light',9,23,9,20],
  assembly_line: ['light',10,13,13,18], breach_plan: ['light',5,85,8,12],
  clean_signal: ['air',61,37,17,29], closed_shop: ['air',8,28,8,23],
  control_key: ['light',80,24,13,19], cooling_well: ['reflection',62,84,19,13],
  defense_clinic: ['light',76,23,16,20], echo_foundry: ['light',34,63,14,15],
  false_memory: ['light',53,43,10,13], field_brewer: ['reflection',10,68,8,22],
  final_broadcast: ['light',55,52,9,16], forbidden_archive: ['light',65,61,11,11],
  frequency_twin: ['reflection',60,80,24,13], identity_checkpoint: ['air',68,24,16,19],
  last_logistics: ['light',17,54,10,16], last_workshop: ['light',10,37,7,13],
  lost_courier: ['reflection',95,76,7,16], maintenance_strike: ['air',86,32,11,22],
  many_voices: ['light',48,19,21,12], mass_memory: ['reflection',16,47,11,27],
  memory_press: ['light',13,22,12,18], memory_tax: ['light',16,53,9,15],
  narrow_channel: ['reflection',31,11,13,7], noise_market: ['light',29,46,10,18],
  quiet_room: ['light',37,10,9,10], resistance_pool: ['reflection',47,55,19,10],
  resonance_storm: ['air',18,37,21,22], resonance_vault: ['reflection',14,47,10,27],
  scrap_bridge: ['air',70,35,21,20], signal_distillery: ['light',13,44,11,28],
  silent_exchange: ['reflection',63,85,24,10], split_identity: ['light',51,11,11,10],
  stress_test: ['light',44,63,8,10], unstable_lift: ['light',66,19,7,14],
};

// On these two wet streets the reflected light is far from its visible source.
const lamps = {abandoned_relay:['light',14,31,8,14],lost_courier:['light',38,13,8,11]};

function movingDetail([material,x,y,width,height]) {
  return `<div class="event-detail" data-material="${material}" aria-hidden="true"
    style="--detail-x:${x}%;--detail-y:${y}%;--detail-w:${width}%;--detail-h:${height}%"><i></i></div>`;
}

export function eventLandscape(id, title) {
  const art = escapeHTML(eventArtPath(id));
  const local = [details[id],lamps[id]].filter(Boolean).map(movingDetail).join('');
  return `<div class="event-landscape" style="--event-plate:url('${art}')">
    <img class="event-atmosphere" src="${art}" alt="" aria-hidden="true">
    <div class="event-aperture"><div class="event-film">
      <img class="event-cg" src="${art}" alt="${escapeHTML(title)}的场景插画" fetchpriority="high">${local}
    </div></div></div>`;
}

export function developIllustration(stage) {
  const image = stage.querySelector('.event-cg');
  const settle = () => {
    if (!stage.isConnected) return;
    if (image.naturalWidth) stage.style.setProperty('--art-ratio', String(image.naturalWidth / image.naturalHeight));
    stage.dataset.art = image.naturalWidth ? 'ready' : 'missing';
  };
  if (image.complete && image.naturalWidth) { settle(); return; }
  stage.dataset.art = 'waiting';
  if (image.decode) image.decode().then(settle, settle);
  else { image.addEventListener('load', settle, {once:true}); image.addEventListener('error', settle, {once:true}); }
}
