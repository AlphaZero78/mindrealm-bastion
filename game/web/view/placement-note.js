// Coordinates in the canvas and the zoomed interface use different units.
export function bindPlacementNote(note, field) {
  if (!note) return null;
  const viewport = note.parentElement, copy = note.querySelector('span');
  let last;
  return verdict => {
    if (!verdict) { if (!note.hidden) note.hidden = true; last=null; return; }
    const width = viewport.clientWidth, height = viewport.clientHeight;
    if(last?.verdict===verdict && last.grid===field.tileGrid && last.width===width && last.height===height)return;
    last={verdict,grid:field.tileGrid,width,height};
    const sx = width / field.camera.width, sy = height / field.camera.height;
    const size = field.state.terrain.size;
    let left = width, right = 0, top = height, bottom = 0;
    for (const {x, z} of verdict.cells) {
      if (x < 0 || z < 0 || x >= size || z >= size) continue;
      const tile = field.tileGrid[z * size + x];
      for (const p of tile.q) {
        left = Math.min(left, p.x * sx); right = Math.max(right, p.x * sx);
        top = Math.min(top, p.y * sy); bottom = Math.max(bottom, p.y * sy);
      }
    }
    if (copy.textContent !== verdict.reason) copy.textContent = verdict.reason;
    note.hidden = false;
    const w = note.offsetWidth, h = note.offsetHeight, gap = 8;
    let x = right + gap, y = (top + bottom - h) / 2;
    if (x + w + gap > width) {
      x = left - gap - w;
      if (x < gap) {
        x = (left + right - w) / 2;
        y = top >= h + 2 * gap ? top - h - gap : bottom + gap;
      }
    }
    const inside = (v, limit) => Math.round(Math.max(3, Math.min(v, limit - 3)));
    const position = `translate(${inside(x, width-w)}px, ${inside(y, height-h)}px)`;
    if (note.style.transform !== position) note.style.transform = position;
  };
}
