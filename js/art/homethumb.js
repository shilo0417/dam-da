// 전체 목록에서 '내 집'을 고른 사람: 미니미 집 (0.9.20, 그전엔 건물 겉모습을 줄여 씀). 방 안은 눌러 들어가야 보임
import { ROOM_H, FLOOR_Y, FURNITURE, drawFurniture, drawRoomBg, roomBoxUnder, roomBoxClip, itemBox } from './furniture.js';
import { drawMiniHome, miniHomeBox } from './building.js';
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
  // 미니미 집 (0.9.20): 진짜 건물을 줄이지 않고 SD 그림체로 따로 (몸집 작고 지붕/창/장식 크게)
  const B = miniHomeBox(room), vx = B.x, vw = B.w, vy = B.y, vh = B.bottom - B.y;
  const sc = Math.min(w / vw, hgt / vh);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ((w - vw * sc) / 2 - vx * sc), dpr * ((hgt - vh * sc) - vy * sc));
  drawMiniHome(ctx, room, { dark });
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
