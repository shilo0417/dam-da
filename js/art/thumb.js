// 전체 목록용 작은 미리보기 (물리 없이 차곡차곡 쌓인 모양으로)
import { W, H, jarGeom, drawJarBack, drawJarFront, drawLid, drawBoard, drawPin, drawTape, boardRect, pointInPoly } from './containers.js';
import { getSprite } from './sprites.js';
import { elementRadius } from './elements.js';
import { displayKind } from '../palette.js';
import { rng } from '../util.js';

export function packJar(g, els) {
  const pos = {};
  const R = rng('pack' + els.length);
  const solids = els.filter(e => displayKind(e.kind, 'jar') !== 'fish');
  let y = g.floor - 20, row = 0;
  let i = 0;
  while (i < solids.length && y > g.opening.y + 10) {
    const r = elementRadius(solids[i]) * 0.72;
    const off = row % 2 ? r : 0;
    let placedInRow = 0;
    for (let x = 20 + off; x < W - 20 && i < solids.length; x += r * 2) {
      if (pointInPoly(x - r * 0.9, y + r * 0.6, g.inner) && pointInPoly(x + r * 0.9, y + r * 0.6, g.inner) && pointInPoly(x, y - r * 0.5, g.inner)) {
        pos[solids[i].id] = { x: x + (R() - 0.5) * 4, y: y + (R() - 0.5) * 4, a: R() * 6.28 };
        i++; placedInRow++;
      }
    }
    y -= r * 1.6; row++;
  }
  for (const e of els) if (displayKind(e.kind, 'jar') === 'fish') {
    for (let k = 0; k < 40; k++) {
      const x = 60 + R() * (W - 120), yy = g.waterY + 30 + R() * (g.floor - g.waterY - 60);
      if (pointInPoly(x, yy, g.inner)) { pos[e.id] = { x, y: yy, a: 0, dir: R() > 0.5 ? 1 : -1 }; break; }
    }
  }
  return pos;
}

export function drawThumb(canvas, space, els, { privacy = 'all', dark = false } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 100, hgt = canvas.clientHeight || 140;
  canvas.width = w * dpr; canvas.height = hgt * dpr;
  const ctx = canvas.getContext('2d');
  const view = space.mode === 'jar' ? { x: 30, y: 40, w: 300, h: 540 } : { x: 0, y: 55, w: W, h: Math.min(H * (space.board.h || 1), H) - 30 };
  const sc = Math.min(w / view.w, hgt / view.h);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ((w - view.w * sc) / 2 - view.x * sc), dpr * ((hgt - view.h * sc) / 2 - view.y * sc));
  const px = sc * dpr;
  const show = privacy === 'jar' || privacy === 'private' ? [] : els.filter(e => !e.empty);
  const o = { texture: space.texture, face: space.face, locked: privacy === 'shape', noText: true };
  if (space.mode === 'jar') {
    const g = jarGeom(space.jarSkin);
    const jar = space.jars.find(j => j.id === space.activeJar) || space.jars[space.jars.length - 1];
    const list = show.filter(e => e.jarId === jar.id);
    const lay = Object.keys(jar.layout || {}).length >= list.length * 0.8 ? jar.layout : packJar(g, list);
    const hasFish = list.some(e => displayKind(e.kind, 'jar') === 'fish');
    drawJarBack(ctx, g, space.texture, { water: space.jarSkin === 'bowl' || hasFish, dark });
    const sorted = list.filter(e => lay[e.id]).sort((a, b) => lay[b.id].y - lay[a.id].y);
    for (const e of sorted) {
      const L = lay[e.id], kind = displayKind(e.kind, 'jar');
      const spr = getSprite(e, kind, px, { ...o, flip: kind === 'fish' && L.dir > 0 });
      ctx.save(); ctx.translate(L.x, L.y); if (kind !== 'fish') ctx.rotate(L.a || 0);
      ctx.drawImage(spr, -spr.ext, -spr.ext, spr.ext * 2, spr.ext * 2); ctx.restore();
    }
    drawJarFront(ctx, g, space.texture, { dark });
    if (g.lid) { ctx.save(); ctx.translate(g.lid.x + g.lid.w / 2, g.lid.y + g.lid.h / 2); drawLid(ctx, g.lid, space.texture); ctx.restore(); }
  } else {
    const rect = boardRect(space.board.h || 1);
    drawBoard(ctx, space.boardSkin, rect, space.texture, {});
    const lay = { ...space.board.layout };
    const missing = show.filter(e => !lay[e.id]);
    const cols = Math.max(1, Math.min(5, Math.ceil(Math.sqrt(missing.length))));
    missing.forEach((e, i) => { lay[e.id] = { x: W / 2 - (cols * 70) / 2 + 35 + (i % cols) * 70, y: rect.y + 46 + Math.floor(i / cols) * 70, a: ((i % 5) - 2) * 0.05 }; });
    for (const e of show) {
      const L = lay[e.id]; if (!L) continue;
      const kind = displayKind(e.kind, 'board');
      const spr = getSprite(e, kind, px, o);
      ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.a || 0);
      ctx.drawImage(spr, -spr.ext, -spr.ext, spr.ext * 2, spr.ext * 2);
      ctx.translate(0, -elementRadius(e) * (kind === 'postit' ? 0.85 : 0.55));
      if (kind === 'postit') drawTape(ctx, 24); else drawPin(ctx, space.boardSkin);
      ctx.restore();
    }
  }
}
