import {revealContent,syncRails} from './view/interface-motion.js';
import {messengers,relics,acts} from './core/content.js';
import {controlIcon as icon} from './view/control-icons.js';
import {escapeHTML as e,contentIcon} from './ui.js';
import {NEXUS_ART} from './view/nexus-art.js';

export function selectGift(room,id){
 const cards=[...room.querySelectorAll('button.nexus-gift')],selected=cards.find(card=>card.dataset.id===id);
 for(const card of cards)card.setAttribute('aria-pressed',String(card===selected));
 const accept=room.querySelector('[data-action="accept-gift"]');
 accept.disabled=!selected;accept.dataset.id=selected?.dataset.id||'';
 const label=room.querySelector('.gift-decision-name'),name=selected?selected.querySelector('.nexus-gift-name').textContent:'请选择一份赠礼';
 if(label.textContent!==name){label.textContent=name;revealContent(label,3);}
 syncRails(room);
 return selected;
}

export function nexusBody(state){
 const room=state.nexus[state.act],m=messengers[room.messenger],art=NEXUS_ART[m.id];
 const gifts=room.options.map((id,index)=>{
  const gift=relics[id];
  return `<button type="button" class="nexus-gift" style="--order:${index}" data-action="nexus-gift" aria-pressed="false" data-id="${id}" aria-label="查看赠礼：${e(gift.name)}" aria-describedby="gift-desc-${index}">
   <span class="nexus-gift-art">${contentIcon('relics',id,'sticker-large')}</span>
   <strong class="nexus-gift-name">${e(gift.name)}</strong>
   <span class="nexus-gift-desc" id="gift-desc-${index}">${e(gift.description)}</span>
   <span class="nexus-gift-cta" aria-hidden="true"></span></button>`;
 }).join('');
 return `<div class="nexus-room" style="--nexus-color:${m.color}"><aside class="messenger-panel"><img class="nexus-cg" src="${art.path}" alt="${e(art.description)}" width="1600" height="900" fetchpriority="high"><div class="messenger-caption"><span class="tag gold">心神枢纽　/　${acts[state.act].name}</span><div class="messenger-identity"><h3>${m.name}</h3><p>${m.title}</p></div><blockquote>“${m.quote}”</blockquote></div></aside><section class="gift-counter" aria-label="枢纽赠礼"><header><span>使者赠礼</span><h2>选择一份赠礼</h2><p>接纳后，本次远征持续生效。</p></header><div class="nexus-offers" data-switch-rail="gifts" data-rail-axis="y">${gifts}</div><footer class="gift-decision"><span class="gift-decision-name" aria-live="polite">请选择一份赠礼</span><button type="button" class="btn primary" data-action="accept-gift" disabled>接纳并进入本幕 ${icon('arrow')}</button></footer></section></div>`;
}
