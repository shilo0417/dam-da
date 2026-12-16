// 전체 목록에서 '내 집'을 고른 사람: 건물 겉모습만 작게 (0.9.17). 방 안은 눌러 들어가야 보임
import { ROOM_H, FLOOR_Y, FURNITURE, drawFurniture, drawRoomBg, roomBoxUnder, roomBoxClip, itemBox } from './furniture.js';
import { drawBuilding, bldGeom, drawFacade } from './building.js';
import { paintContainer, containerView } from './thumb.js';
import { boardRect } from './containers.js';
import { containerSpace } from '../store.js';
import { ROOM_TIERS } from '../store.js';

const ROOM_W1 = 380, JAR_H = 150, BOARD_W = 118;
const rw = tier => ROOM_W1 * ((ROOM_TIERS.find(t => t.tier === tier) || ROOM_TIERS[0]).width);

// room: 그 사람 방, space/els: 그해 공간과 마음 (다른 해 병은 빈 병으로)
export function drawHomeThumb(canvas, room, space, els, { privacy = 'all', dark = false, year } = {}) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 100, hgt = canvas.clientHeight || 140;
  canvas.width = w * dpr; canvas.height = hgt * dpr;
  const ctx = canvas.getContext('2d');
  const RW = rw(room.tier || 2), half = RW / 2 + 34, g = bldGeom(RW, half, (room.bld || {}).top);
  const vx = RW / 2 - half + 10, vw = half * 2 - 20, vy = g.topY + 4, vh = ROOM_H + 18 - vy;
  const sc = Math.min(w / vw, hgt / vh);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ((w - vw * sc) / 2 - vx * sc), dpr * ((hgt - vh * sc) - vy * sc));
  ctx.save(); ctx.beginPath(); ctx.rect(vx, vy - 200, vw, vh + 400); ctx.clip(); // 건물 옆 끝은 잘라서 (끝없이 이어지는 느낌 그대로)
  drawBuilding(ctx, RW, half, room, { dark });
  ctx.restore();
  drawFacade(ctx, RW, room, { dark });
}

function container(ctx, it, space, els, privacy, year, px) {
  if (!space || !space.jars || it.ref.year !== year) return; // 그해 것만
  const jar = space.jars.find(j => j.id === it.ref.jarId); if (!jar) return;
  const cs = containerSpace(space, jar), s = it.s || 1;
  let view, bw, bh, by;
  if (it.type === 'board') { const r = boardRect(cs.board.h || 1, cs.board.w || 1); view = { x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 }; bw = BOARD_W * s; bh = bw * view.h / view.w; by = 10; }
  else { view = containerView({ mode: 'jar', jarSkin: cs.jarSkin }); const k = JAR_H * s / 540; bw = view.w * k; bh = view.h * k; by = -bh; }
  const k = bw / view.w;
  ctx.save(); ctx.translate(-bw / 2, by); ctx.scale(k, k); ctx.translate(-view.x, -view.y);
  paintContainer(ctx, it.type === 'board' ? { ...cs, mode: 'board' } : { ...cs, mode: 'jar' }, (els || []).filter(e => e.jarId === jar.id), px * k, { privacy, jarId: jar.id });
  ctx.restore();
}
