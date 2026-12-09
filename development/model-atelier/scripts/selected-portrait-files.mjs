import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// New editions ship independently painted portraits. The older model packs also
// carry baked images and bounds for the same paths.
export async function selectedPortraitFiles(target) {
  let record;
  try {
    record = JSON.parse(await readFile(join(target, 'development/assets/art-selection.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return new Set();
    throw error;
  }
  const files = new Set(record.assets
    .filter(asset => /^(tower|enemy)--/.test(asset.id) && /^game\/assets\/game\/portraits\/[a-z0-9_]+\.png$/.test(asset.path))
    .map(asset => asset.path.slice(5)));
  if (files.size) files.add('web/view/model-portraits.js');
  return files;
}
