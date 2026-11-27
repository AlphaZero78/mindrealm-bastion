import {messengers,relics,acts} from './core/content.js';
import {escapeHTML as e,icon,contentIcon} from './ui.js';
import {NEXUS_ART} from './view/nexus-art.js';

export function nexusBody(state){
 const room=state.nexus[state.act],m=messengers[room.messenger],art=NEXUS_ART[m.id];
 const gifts=room.options.map((id,index)=>{
  const gift=relics[id];
  return `<button type="button" class="nexus-gift" style="--order:${index}" data-action="nexus-gift" data-id="${id}" aria-label="查看赠礼：${e(gift.name)}" aria-describedby="gift-desc-${index}">
   <span class="nexus-gift-art">${contentIcon('relics',id,'sticker-large')}</span>
   <strong class="nexus-gift-name">${e(gift.name)}</strong>
   <span class="nexus-gift-desc" id="gift-desc-${index}">${e(gift.description)}</span>
   <span class="nexus-gift-cta" aria-hidden="true">查看赠礼 ${icon('arrow')}</span></button>`;
 }).join('');
 return `<div class="nexus-room" style="--nexus-color:${m.color}"><aside class="messenger-panel"><img class="nexus-cg" src="${art.path}" alt="${e(art.description)}" width="1600" height="900" fetchpriority="high"><div class="messenger-caption"><span class="tag gold">${acts[state.act].name} · 精神使者</span><div class="messenger-identity"><h3>${m.name}</h3><p>${m.title}</p></div><blockquote>“${m.quote}”</blockquote><small>从三份赠礼中选择一份，持续到本局结束。</small></div></aside><div class="nexus-offers">${gifts}</div></div>`;
}
