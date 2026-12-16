// 전체 목록용 작은 미리보기 (물리 없이 차곡차곡 쌓인 모양으로)
import { W, H, jarGeom, jarBounds, drawJarBack, drawJarFront, drawLid, drawBoard, drawPin, drawTape, boardRect, pointInPoly, jarWater } from './containers.js';
import { getSprite } from './sprites.js';
import { elementRadius } from './elements.js';
import { displayKind, boardStick } from '../palette.js';
import { rng } from '../util.js';
import { containerSpace } from '../store.js';

export function packJar(g, els) {
  const pos = {};
  const R = rng('pack' + els.length);
  const solids = els.filter(e => displayKind(e.kind, 'jar') !== 'fish');
  // 바닥부터 줄줄이 쌓음. 요소 그림이 유리 밖으로 나가지 않게 위·아래·양옆 끝이 모두 병 안에 들어오는 자리만 씀
  const r0 = solids.length ? elementRadius(solids[0]) : 30;
  let y = g.floor - r0 * 0.95, row = 0;
  let i = 0;
  while (i < solids.length && y > g.opening.y + 10) {
    const r = elementRadius(solids[i]);
    const off = row % 2 ? r * 0.85 : 0;
    for (let x = 16 + r + off; x < W - 16 - r && i < solids.length; x += r * 1.7) {
      const k = r * 0.86;
      if (pointInPoly(x - k, y, g.inner) && pointInPoly(x + k, y, g.inner) && pointInPoly(x, y + k, g.inner) && pointInPoly(x - k * 0.7, y + k * 0.7, g.inner) && pointInPoly(x + k * 0.7, y + k * 0.7, g.inner)) {
        pos[solids[i].id] = { x: x + (R() - 0.5) * 4, y: y + (R() - 0.5) * 3, a: (R() - 0.5) * 0.8 };
        i++;
      }
    }
    y -= r * 1.45; row++;
  }
  for (const e of els) if (displayKind(e.kind, 'jar') === 'fish') {
    for (let k = 0; k < 40; k++) {
      const x = 60 + R() * (W - 120), yy = g.waterY + 30 + R() * (g.floor - g.waterY - 60);
      if (pointInPoly(x, yy, g.inner)) { pos[e.id] = { x, y: yy, a: 0, dir: R() > 0.5 ? 1 : -1 }; break; }
    }
  }
  return pos;
}

// 병·보드판이 그림 안에서 차지하는 영역 (월드 좌표)
export function containerView(space) {
  return space.mode === 'jar' ? jarBounds(jarGeom(space.jarSkin)) : { x: 0, y: 55, w: W, h: Math.min(H * (space.board.h || 1), H) - 30 };
}
// 어느 병을 보여 줄지: 지정한 병 → 가장 최근에 요소가 담긴 병 → 지금 쓰는 병
export function pickJar(space, els, jarId) {
  if (jarId) return space.jars.find(j => j.id === jarId) || space.jars[space.jars.length - 1];
  let last = null; for (const e of els) if (!e.empty && (!last || (e.createdAt || 0) > (last.createdAt || 0))) last = e;
  return (last && space.jars.find(j => j.id === last.jarId)) || space.jars.find(j => j.id === space.activeJar) || space.jars[space.jars.length - 1];
}

export function drawThumb(canvas, space, els, { privacy = 'all', dark = false, jarId = null } = {}) {
  const dpr = Math.min(3, window.devicePixelRatio || 1); // 갤럭시(약 2.8배)·아이폰(3배) 화면에서 뿌옇지 않게
  const w = canvas.clientWidth || 100, hgt = canvas.clientHeight || 140;
  canvas.width = w * dpr; canvas.height = hgt * dpr;
  const ctx = canvas.getContext('2d');
  // 칸마다 종류가 달라서, 보여 줄 칸을 먼저 고르고 그 칸의 모양으로 그림
  if (space.jars) { const j = pickJar(space, els, jarId); space = containerSpace(space, j); jarId = j.id; }
  const view = containerView(space);
  const sc = Math.min(w / view.w, hgt / view.h);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ((w - view.w * sc) / 2 - view.x * sc), dpr * ((hgt - view.h * sc) / 2 - view.y * sc));
  paintContainer(ctx, space, els, sc * dpr, { privacy, dark, jarId });
}

// 월드 좌표(360×600)로 병·보드판과 내용물을 그림. px = 월드 1당 실제 픽셀
export function paintContainer(ctx, space, els, px, { privacy = 'all', dark = false, jarId = null } = {}) {
  let show = privacy === 'jar' || privacy === 'private' ? [] : els.filter(e => !e.empty);
  const o = { texture: space.texture, face: space.face, locked: privacy === 'shape', noText: true };
  if (space.mode === 'jar') {
    const g = jarGeom(space.jarSkin);
    const jar = pickJar(space, els, jarId);
    const list = show.filter(e => e.jarId === jar.id);
    const lay = Object.keys(jar.layout || {}).length >= list.length * 0.8 ? jar.layout : packJar(g, list);
    const hasFish = list.some(e => displayKind(e.kind, 'jar') === 'fish');
    drawJarBack(ctx, g, space.texture, { water: jarWater(space.jarSkin) || hasFish, dark });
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
    const rect = boardRect(space.board.h || 1, space.board.w || 1);
    drawBoard(ctx, space.boardSkin, rect, space.texture, {});
    const lay = { ...space.board.layout };
    const bj = jarId || space.activeJar;
    if (bj) show = show.filter(e => e.jarId === bj);
    const missing = show.filter(e => !lay[e.id]);
    const cols = Math.max(1, Math.min(5, Math.ceil(Math.sqrt(missing.length))));
    missing.forEach((e, i) => { lay[e.id] = { x: W / 2 - (cols * 70) / 2 + 35 + (i % cols) * 70, y: rect.y + 46 + Math.floor(i / cols) * 70, a: ((i % 5) - 2) * 0.05 }; });
    for (const e of show) {
      const L = lay[e.id]; if (!L) continue;
      const kind = displayKind(e.kind, 'board'), st = boardStick(kind);
      const spr = getSprite(e, kind, px, { ...o, xeyes: st.xeyes });
      ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.a || 0);
      ctx.save(); ctx.rotate(st.rot || 0); ctx.drawImage(spr, -spr.ext, -spr.ext, spr.ext * 2, spr.ext * 2); ctx.restore();
      ctx.translate(0, -elementRadius(e) * st.pin);
      if (st.tape) drawTape(ctx, kind === 'postit' ? 24 : 18); else drawPin(ctx, space.boardSkin);
      ctx.restore();
    }
  }
}
