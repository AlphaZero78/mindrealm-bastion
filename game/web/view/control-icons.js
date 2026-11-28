import {stickerIcon} from './sticker-icons.js';

// Interface symbols use one stroke weight. Collectible artwork keeps its own palette.
const drawing={
  arrow:'M4 12h15m-6-6 6 6-6 6', back:'M20 12H5m6-6-6 6 6 6', close:'M6 6l12 12M18 6 6 18',
  check:'m4 12 5 5L20 6', play:'m8 4 12 8-12 8Z', pause:'M8 5v14m8-14v14',
  settings:'M3 6h7m4 0h7M3 12h13m4 0h1M3 18h2m4 0h12M10 3v6m6 0v6M6 15v6',
  tutorial:'M2 5c4-1 7-1 10 2 3-3 6-3 10-2v14c-4-1-7-1-10 2-3-3-6-3-10-2Zm10 2v14m5-16v7l2-2 2 1V5',
  book:'M3 4h5c2 0 3 .8 4 2 1-1.2 2-2 4-2h5v14h-5c-2 0-3 .6-4 2-1-1.4-2-2-4-2H3Zm9 2v14',
  map:'m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2Zm6-2v15m6-12v15',
  locate:'M12 2v5m0 10v5M2 12h5m10 0h5M12 5a7 7 0 1 0 .01 0ZM12 10v4m-2-2h4',
  spirit:'M2 12h5l3-7 4 14 3-7h5',focus:'m12 2-8 12h7l-1 8 10-14h-8Z',
  bandwidth:'M3 19v-5h3v5Zm7 0V9h3v10Zm7 0V4h3v15Z',
  depth:'m3 9 9-6 9 6-9 6Zm0 5 9 6 9-6',bag:'M4 8h16v12H4Zm4 0V5h8v3M4 12h16m-9 0v3h2v-3',
  battle:'m5 3 3 1 10 12-2 2L5 6Zm14 0-3 1-4 5m-3 4-3 3 2 2 3-3m2 0 6 6m-3-1 4-4M4 16l4 4m-3 1 3-3',
  elite:'m12 2 9 7-3 9-6 4-6-4-3-9Zm-5 9 5 4 5-4m-5 4v4',
  boss:'m3 4 5 5 4-7 4 7 5-5-2 12-7 6-7-6Zm5 9 2 1m4 0 2-1',
  unknown:'M8 8a4 4 0 0 1 8 0c0 3-4 3-4 7m0 3v1',event:'M8 8a4 4 0 0 1 8 0c0 3-4 3-4 7m0 3v1',
  camp:'m2 20 10-16 10 16ZM8 20l4-7 4 7',workshop:'M14 4a5 5 0 0 0-6 6L3 16a3 3 0 0 0 4 4l6-7c4 1 8-3 7-7l-4 4-3-3 4-4Z',
  shop:'M3 10h18l-2-6H5Zm2 0v10h14V10m-10 9v-5h6v5',treasure:'M3 8l3-4h12l3 4v12H3Zm0 2h18m-11 0v4h4v-4',
  support:'m12 3 8 4v8l-8 6-8-6V7Zm-4 9h8m-4-4v8',raise:'M4 19h16m-8-4V4m-5 5 5-5 5 5',
  lock:'M6 10h12v11H6Zm2 0V7a4 4 0 1 1 8 0v3m-4 4v3'
};
export function controlIcon(name,cls=''){
  const path=drawing[name];
  if(!path)return stickerIcon(name,cls);
  return `<svg class="icon control-glyph ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
}
