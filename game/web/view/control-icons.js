import { imageGlyph, stickerIcon } from './sticker-icons.js';

export const CONTROL_ICONS = Object.freeze([
  'arrow', 'back', 'close', 'check', 'play', 'pause', 'settings', 'tutorial',
  'book', 'map', 'locate', 'spirit', 'focus', 'bandwidth', 'depth', 'bag',
  'battle', 'elite', 'boss', 'unknown', 'event', 'camp', 'workshop', 'shop',
  'treasure', 'support', 'raise', 'lock'
]);

export function controlIcon(name, cls = '') {
  return CONTROL_ICONS.includes(name) ? imageGlyph('control', name, 'control-glyph', cls) : stickerIcon(name, cls);
}
