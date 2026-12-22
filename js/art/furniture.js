// 내 방 가구·벽지·바닥 (정면에서 본 납작한 모습, 말랑 그래픽)
// 좌표: 바닥·물건은 아래 가운데가 (0,0), 벽에 거는 것은 못 자리(위 가운데)가 (0,0), 벽에 붙이는 것은 가운데가 (0,0)
import { shade, mix, rng } from '../util.js';
import { wobblyPolyPath, rrPts } from './containers.js';
import { getImage } from '../images.js';

let CUR_IMG = null; // 액자에 넣은 사진 (그리는 동안만)
let CUR_IMGS = []; // 앨범 사진들 (대표 사진이 맨 앞, 그리는 동안만, 0.9.13)

export const ROOM_H = 600, FLOOR_Y = 540, ROOM_W1 = 380;
// 방 상자 (0.9.15): 천장(CEIL_Y)부터 바닥 아래(ROOM_H)까지, 양옆은 방 폭보다 조금 넓게.
// 화면이 방보다 크면(축소, 키 큰 폰, 넓은 화면) 벽이 끝없이 이어지지 않고 상자 밖은 앱 바탕이 보임 = 미니어처 방
export const CEIL_Y = -110; // 0.9.17: 조금 더 높게 (긴 창을 맨 위(y 40)에 걸어도 위 끝 -58과 넉넉히 떨어지게)
export function roomBox(RW) { return { x: -12, y: CEIL_Y, w: RW + 24, h: ROOM_H - CEIL_Y, r: 22 }; }

let LINE = false, INK = '#38343a', SEED = 1;
function setStyle(opt = {}) { LINE = opt.texture === 'line' || opt.texture === 'marker'; INK = opt.dark ? '#EDE6DD' : '#38343a'; }

// 말랑 사각형: 아래쪽 그림자 한 겹 + 본색 + 위쪽 살짝 밝게. 손그림 선 질감이면 흔들리는 테두리
function box(ctx, x, y, w, h, r, col, { under = true, hi = true } = {}) {
  r = Math.min(r, w / 2, h / 2);
  if (under) { ctx.fillStyle = shade(col, -0.14); ctx.beginPath(); ctx.roundRect(x, y + Math.min(4, h * 0.12), w, h, r); ctx.fill(); }
  ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  if (hi && h > 10 && w > 10) { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.roundRect(x + r * 0.6 + 2, y + 2.5, Math.max(0, w - r * 1.2 - 4), Math.min(5, h * 0.18), 3); ctx.fill(); }
  if (LINE) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = 'round'; wobblyPolyPath(ctx, rrPts(x, y, w, h, Math.max(1, r)), SEED++, 0.8, true); ctx.stroke(); }
}
function circle(ctx, x, y, r, col, under = true) {
  if (under) { ctx.fillStyle = shade(col, -0.14); ctx.beginPath(); ctx.arc(x, y + Math.min(3, r * 0.15), r, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (LINE) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
}
function poly(ctx, pts, col, under = true) {
  const path = (dy = 0) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y + dy) : ctx.moveTo(x, y + dy)); ctx.closePath(); };
  if (under) { ctx.fillStyle = shade(col, -0.14); path(3); ctx.fill(); }
  ctx.fillStyle = col; path(); ctx.fill();
  if (LINE) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = 'round'; wobblyPolyPath(ctx, pts, SEED++, 0.7, true); ctx.stroke(); }
}
const knob = (ctx, x, y, col) => circle(ctx, x, y, 3.2, shade(col, -0.35), false);

// 가구는 한 톤 낮춘 차분한 색: 병 속 요소(진한 파스텔)가 방에서 가장 먼저 눈에 들어오도록
const WOOD = '#E1C99C', WHITE = '#F4F0E9', MINT = '#B1DACA', PINK = '#F4BCC5', SKY = '#B0D1F0', LILAC = '#CCBEE5', BUTTER = '#F4DE96', PEACH = '#F2C6A8', LEAF = '#A5CD93', NIGHT = '#61657D', CLOUD = '#DAD6CC', WALNUT = '#C29E7C', CORAL = '#EEA4A9', BLUE = '#AAC0E7';

function books(ctx, x0, x1, base, maxH, seed) {
  const R = rng('bk' + seed), cols = [PINK, SKY, BUTTER, MINT, LILAC, PEACH, CORAL, BLUE];
  let x = x0;
  while (x < x1 - 6) {
    const w = 7 + R() * 6, hh = maxH * (0.62 + R() * 0.38);
    if (x + w > x1) break;
    const lean = R() < 0.12 && x + w + 10 < x1;
    ctx.save();
    if (lean) { ctx.translate(x + w, base); ctx.rotate(0.18); box(ctx, -w, -hh, w, hh, 2, cols[Math.floor(R() * cols.length)], { hi: false }); ctx.restore(); x += w + 9; continue; }
    box(ctx, x, base - hh, w, hh, 2, cols[Math.floor(R() * cols.length)], { hi: false });
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(x + 1.5, base - hh * 0.75, w - 3, 2);
    ctx.restore();
    x += w + 1;
  }
}

// 그림 액자 속 그림
function art(ctx, kind, w, h, c, img = CUR_IMG) {
  ctx.save(); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip();
  ctx.fillStyle = c.bg; ctx.fillRect(-w / 2, -h / 2, w, h);
  // 사용자가 넣은 사진: 칸을 꽉 채우게(넘치는 쪽은 잘라냄)
  if (img) {
    const k = Math.max(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k;
    ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih); ctx.restore(); return;
  }
  if (kind === 'hill') {
    ctx.fillStyle = c.a; ctx.beginPath(); ctx.ellipse(-w * 0.2, h * 0.5, w * 0.6, h * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.b; ctx.beginPath(); ctx.ellipse(w * 0.35, h * 0.55, w * 0.5, h * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = BUTTER; ctx.beginPath(); ctx.arc(w * 0.2, -h * 0.2, w * 0.12, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'cross') {
    ctx.fillStyle = c.a; const t = w * 0.11; ctx.beginPath(); ctx.roundRect(-t / 2, -h * 0.34, t, h * 0.68, 2); ctx.roundRect(-w * 0.24, -h * 0.16, w * 0.48, t, 2); ctx.fill();
  } else if (kind === 'heart') {
    const s = w * 0.26; ctx.fillStyle = c.a; ctx.beginPath(); ctx.moveTo(0, s * 1.1);
    ctx.bezierCurveTo(-s * 1.9, -s * 0.2, -s * 0.8, -s * 1.5, 0, -s * 0.5); ctx.bezierCurveTo(s * 0.8, -s * 1.5, s * 1.9, -s * 0.2, 0, s * 1.1); ctx.fill();
  } else if (kind === 'star') {
    ctx.fillStyle = c.a; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 0.45 : 1) * w * 0.3; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = w * 0.08; ctx.strokeStyle = c.a; ctx.stroke(); ctx.fill();
    ctx.fillStyle = '#38343a'; ctx.beginPath(); ctx.ellipse(-w * 0.06, -h * 0.01, 1.8, 2.6, 0, 0, Math.PI * 2); ctx.ellipse(w * 0.06, -h * 0.01, 1.8, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'word') {
    ctx.fillStyle = c.a; ctx.font = `600 ${Math.round(h * 0.2)}px 'Gowun Dodum', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('담다', 0, -h * 0.1); ctx.font = `${Math.round(h * 0.13)}px 'Gowun Dodum', sans-serif`; ctx.fillText('닮다', 0, h * 0.16);
  }
  ctx.restore();
}

const SKY_DAY = '#DCEAF4', SKY_EVE = '#F6DCCB', SKY_NIGHT = '#5A608A';
// 창밖 하늘: 구름(낮·노을) 또는 별·달(밤), 그리고 계절 효과(눈·낙엽)를 창 모양대로 잘라 그림
export const SKIES = { day: SKY_DAY, evening: SKY_EVE, night: SKY_NIGHT };
function skyPane(ctx, _sky, path, x, y, w, h, t) {
  const sky = SKIES[(t && t.phase) || 'day'];
  ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
  ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
  // 방에서는 여러 창이 하나의 하늘을 나눠 봄 (해·달·구름·별 위치를 방이 정함)
  if (t && t.backdrop) t.backdrop(x, y, w, h);
  else if (sky === SKY_NIGHT) { ctx.fillStyle = '#FFF4C8'; [[0.2, 0.25], [0.7, 0.18], [0.55, 0.55], [0.3, 0.7], [0.82, 0.62]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(x + a * w, y + b * h, 1.6, 0, 7); ctx.fill(); }); ctx.beginPath(); ctx.arc(x + w * 0.72, y + h * 0.3, Math.min(w, h) * 0.08, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = 'rgba(255,255,255,0.85)'; const cx = x + w * 0.32, cy = y + h * 0.3; ctx.beginPath(); ctx.ellipse(cx, cy, Math.min(18, w * 0.2), 7, 0, 0, 7); ctx.ellipse(cx + 10, cy - 4, Math.min(12, w * 0.14), 8, 0, 0, 7); ctx.fill(); }
  if (t && t.outside) t.outside(x, y, w, h);
  ctx.restore();
}

// ── 가구 목록 ─────────────────────────────────────────────
// mount: floor(바닥에 섬) object(위에 올려 둠·떨어짐) wall(벽에 고정) hang(못에 걸려 흔들림) rug(바닥 깔개)
// need: 열리는 조건 { full: 가득 찬 병 수 } 또는 { ach: 도전과제 }
// sizes: 작게/보통/크게 가로 길이 (통째로 키우지 않고 옆으로 늘어나거나 칸·깃발 수가 늘어남). 없으면 크기 한 가지
// surf(W): 물건을 올려 둘 수 있는 면 (아이템 원점 기준)
const legs = (ctx, W, h, c, inset = 10, lw = 10) => { box(ctx, -W / 2 + inset, -h, lw, h, 4, shade(c, -0.08)); box(ctx, W / 2 - inset - lw, -h, lw, h, 4, shade(c, -0.08)); };
const top = W => [{ y: 0, x0: -W / 2 + 4, x1: W / 2 - 4 }];
const at = (y, W, pad = 4) => [{ y, x0: -W / 2 + pad, x1: W / 2 - pad }];
const flagN = W => Math.round(W / 27);
const bulbN = W => Math.max(3, Math.round(W / 26));

export const FURNITURE = {
  // ── 가구 ──
  desk: {
    name: '책상', cat: 'furn', mount: 'floor', w: 160, h: 96, sizes: [120, 160, 210], need: { full: 1 },
    surf: W => at(-96, W),
    presets: [{ name: '원목', c: WOOD }, { name: '하양', c: WHITE }, { name: '민트', c: MINT }, { name: '분홍', c: PINK }, { name: '호두', c: WALNUT }],
    draw(ctx, p, t, s, W) {
      const c = p.c;
      legs(ctx, W, 84, c);
      box(ctx, W / 2 - 72, -84, 56, 26, 5, shade(c, 0.04)); knob(ctx, W / 2 - 44, -71, c);
      if (W > 180) { box(ctx, -W / 2 + 16, -84, 56, 26, 5, shade(c, 0.04)); knob(ctx, -W / 2 + 44, -71, c); }
      box(ctx, -W / 2, -98, W, 14, 6, c);
    },
  },
  chair: {
    name: '의자', cat: 'furn', mount: 'floor', w: 62, h: 104, need: { full: 1 },
    surf: () => [{ y: -50, x0: -26, x1: 18 }],
    presets: [{ name: '원목', c: WOOD }, { name: '버터', c: BUTTER }, { name: '하늘', c: SKY }, { name: '분홍', c: PINK }],
    draw(ctx, p) {
      const c = p.c;
      box(ctx, -27, -40, 8, 40, 3, shade(c, -0.1)); box(ctx, 17, -40, 8, 40, 3, shade(c, -0.1));
      box(ctx, 20, -104, 10, 64, 4, shade(c, -0.04)); box(ctx, 14, -100, 16, 34, 6, c);
      box(ctx, -30, -50, 58, 11, 5, c);
    },
  },
  plantBig: {
    name: '큰 화분', cat: 'furn', mount: 'floor', w: 78, h: 132, need: { full: 1 },
    presets: [{ name: '테라코타', c: '#E2B9A0' }, { name: '하양', c: WHITE }, { name: '하늘', c: SKY }],
    draw(ctx, p) {
      const leaf = (x, y, a, s) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = shade(LEAF, -0.12); ctx.beginPath(); ctx.ellipse(0, -s, s * 0.42, s, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = LEAF; ctx.beginPath(); ctx.ellipse(-1, -s - 1, s * 0.36, s * 0.92, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
      ctx.strokeStyle = shade(LEAF, -0.3); ctx.lineWidth = 3; ctx.lineCap = 'round';
      [[-0.5, 70], [0.1, 84], [0.6, 64]].forEach(([a, l]) => { ctx.beginPath(); ctx.moveTo(0, -46); ctx.quadraticCurveTo(Math.sin(a) * l * 0.3, -46 - l * 0.6, Math.sin(a) * l * 0.6, -46 - l * Math.cos(a)); ctx.stroke(); });
      leaf(-30, -96, -0.7, 22); leaf(26, -100, 0.6, 22); leaf(4, -122, 0.1, 22); leaf(-14, -70, -1.1, 18); leaf(20, -72, 1.0, 18);
      poly(ctx, [[-28, -50], [28, -50], [22, 0], [-22, 0]], p.c);
      box(ctx, -31, -54, 62, 10, 4, shade(p.c, 0.05));
    },
  },
  rug: {
    name: '러그', cat: 'furn', mount: 'rug', w: 210, h: 16, sizes: [150, 210, 280], need: { full: 1 },
    presets: [{ name: '분홍', c: PINK }, { name: '민트', c: MINT }, { name: '하늘', c: SKY }, { name: '모래', c: '#EADFC8' }],
    draw(ctx, p, t, s, W) {
      box(ctx, -W / 2, -8, W, 16, 8, p.c, { hi: false });
      ctx.fillStyle = shade(p.c, 0.18); for (let x = -W / 2 + 15; x < W / 2 - 20; x += 22) { ctx.beginPath(); ctx.roundRect(x, -3, 12, 4, 2); ctx.fill(); }
    },
  },
  drawers: {
    name: '서랍장', cat: 'furn', mount: 'floor', w: 112, h: 118, sizes: [84, 112, 170], need: { full: 2 },
    surf: W => at(-118, W),
    presets: [{ name: '하양', c: WHITE }, { name: '원목', c: WOOD }, { name: '라일락', c: LILAC }, { name: '복숭아', c: PEACH }],
    draw(ctx, p, t, s, W) {
      const c = p.c, cols = W > 150 ? 2 : 1, cw = (W - 16 - (cols - 1) * 6) / cols;
      box(ctx, -W / 2 + 8, -12, 10, 12, 3, shade(c, -0.2)); box(ctx, W / 2 - 18, -12, 10, 12, 3, shade(c, -0.2));
      box(ctx, -W / 2, -118, W, 108, 9, c);
      for (let k = 0; k < cols; k++) for (let i = 0; i < 3; i++) { const x = -W / 2 + 8 + k * (cw + 6); box(ctx, x, -110 + i * 33, cw, 28, 6, shade(c, 0.06), { under: false }); knob(ctx, x + cw / 2, -96 + i * 33, c); }
    },
  },
  armchair: {
    name: '1인 소파', cat: 'furn', mount: 'floor', w: 110, h: 94, need: { full: 2 },
    surf: () => [{ y: -44, x0: -30, x1: 30 }],
    presets: [{ name: '버터', c: BUTTER }, { name: '복숭아', c: PEACH }, { name: '라일락', c: LILAC }, { name: '잎', c: LEAF }],
    draw(ctx, p) {
      const c = p.c;
      box(ctx, -42, -12, 9, 12, 3, WALNUT); box(ctx, 33, -12, 9, 12, 3, WALNUT);
      box(ctx, -40, -94, 80, 56, 22, shade(c, -0.05));
      box(ctx, -44, -46, 88, 36, 13, c);
      box(ctx, -55, -66, 24, 56, 11, c); box(ctx, 31, -66, 24, 56, 11, c);
    },
  },
  sidetable: {
    name: '협탁', cat: 'furn', mount: 'floor', w: 66, h: 70, need: { full: 2 },
    surf: () => at(-70, 66),
    presets: [{ name: '원목', c: WOOD }, { name: '하양', c: WHITE }, { name: '분홍', c: PINK }],
    draw(ctx, p) {
      const c = p.c;
      box(ctx, -26, -60, 7, 60, 3, shade(c, -0.1)); box(ctx, 19, -60, 7, 60, 3, shade(c, -0.1));
      box(ctx, -28, -60, 56, 22, 5, shade(c, 0.03)); knob(ctx, 0, -49, c);
      box(ctx, -34, -71, 68, 12, 6, c);
    },
  },
  guitar: {
    name: '기타', cat: 'furn', mount: 'floor', w: 50, h: 128, need: { full: 2 },
    presets: [{ name: '원목', c: '#E5C49A' }, { name: '하양', c: WHITE }, { name: '하늘', c: SKY }],
    draw(ctx, p) {
      ctx.save(); ctx.rotate(-0.12);
      box(ctx, -4, -126, 8, 70, 3, WALNUT, { hi: false }); box(ctx, -7, -132, 14, 14, 4, WALNUT);
      circle(ctx, 0, -48, 18, p.c); circle(ctx, 0, -22, 23, p.c);
      circle(ctx, 0, -40, 6, shade(p.c, -0.4), false); box(ctx, -9, -20, 18, 5, 2, WALNUT, { under: false, hi: false });
      ctx.restore();
    },
  },
  sofa: {
    name: '소파', cat: 'furn', mount: 'floor', w: 196, h: 98, sizes: [150, 196, 250], need: { full: 3 },
    surf: W => [{ y: -46, x0: -W / 2 + 26, x1: W / 2 - 26 }],
    presets: [{ name: '하늘', c: SKY }, { name: '분홍', c: PINK }, { name: '버터', c: BUTTER }, { name: '민트', c: MINT }, { name: '밤', c: NIGHT }],
    draw(ctx, p, t, s, W) {
      const c = p.c, n = W > 220 ? 3 : 2;
      box(ctx, -W / 2 + 12, -12, 10, 12, 3, WALNUT); box(ctx, W / 2 - 22, -12, 10, 12, 3, WALNUT);
      box(ctx, -W / 2 + 16, -98, W - 32, 60, 22, shade(c, -0.05));
      box(ctx, -W / 2 + 10, -48, W - 20, 38, 14, c);
      box(ctx, -W / 2, -70, 28, 60, 13, c); box(ctx, W / 2 - 28, -70, 28, 60, 13, c);
      ctx.strokeStyle = shade(c, -0.12); ctx.lineWidth = 2;
      for (let i = 1; i < n; i++) { const x = -W / 2 + 16 + (W - 32) * i / n; ctx.beginPath(); ctx.moveTo(x, -94); ctx.lineTo(x, -52); ctx.stroke(); }
    },
  },
  bookshelf: {
    name: '책장', cat: 'furn', mount: 'floor', w: 112, h: 212, sizes: [80, 112, 170], need: { full: 3 },
    surf: W => [{ y: -212, x0: -W / 2 + 2, x1: W / 2 - 2 }, { y: -146, x0: -W / 2 + 8, x1: -2 }],
    presets: [{ name: '원목', c: WOOD }, { name: '하양', c: WHITE }, { name: '호두', c: WALNUT }, { name: '민트', c: MINT }],
    draw(ctx, p, t, seed, W) {
      const c = p.c, L = -W / 2 + 9, R = W / 2 - 9;
      box(ctx, -W / 2, -212, W, 212, 8, c);
      ctx.fillStyle = shade(c, -0.18);
      [[-200, -152], [-138, -80], [-68, -12]].forEach(([a, b]) => { ctx.beginPath(); ctx.roundRect(L, a, R - L, b - a, 4); ctx.fill(); });
      books(ctx, L + 3, R - 2, -12, 50, seed); books(ctx, 0, R - 2, -80, 50, seed + 7); books(ctx, L + 3, L + (R - L) * 0.7, -152, 42, seed + 3);
    },
  },
  bed: {
    name: '침대', cat: 'furn', mount: 'floor', w: 200, h: 100, sizes: [150, 200, 250], need: { full: 3 },
    surf: W => [{ y: -52, x0: -W / 2 + 40, x1: W / 2 - 10 }],
    presets: [{ name: '하늘 이불', c: WOOD, q: SKY }, { name: '분홍 이불', c: WHITE, q: PINK }, { name: '버터 이불', c: WALNUT, q: BUTTER }, { name: '민트 이불', c: WOOD, q: MINT }],
    draw(ctx, p, t, s, W) {
      box(ctx, -W / 2, -100, 18, 100, 7, p.c); box(ctx, W / 2 - 14, -64, 14, 64, 6, p.c);
      box(ctx, -W / 2 + 10, -36, W - 18, 24, 6, shade(p.c, 0.04));
      box(ctx, -W / 2 + 14, -54, W - 26, 22, 10, '#FBF8F3');
      box(ctx, -W / 2 + 20, -74, 46, 22, 10, '#FBF8F3');
      box(ctx, -W / 2 + 60, -60, W - 72, 30, 12, p.q);
      ctx.fillStyle = shade(p.q, 0.15); ctx.beginPath(); ctx.roundRect(-W / 2 + 60, -60, W - 72, 7, 4); ctx.fill();
    },
  },
  wardrobe: {
    name: '옷장', cat: 'furn', mount: 'floor', w: 120, h: 220, sizes: [86, 120, 170], need: { full: 3 },
    surf: W => at(-220, W),
    presets: [{ name: '하양', c: WHITE }, { name: '원목', c: WOOD }, { name: '라일락', c: LILAC }, { name: '민트', c: MINT }],
    draw(ctx, p, t, s, W) {
      const c = p.c, n = W > 150 ? 3 : W > 100 ? 2 : 1, dw = (W - 16 - (n - 1) * 4) / n;
      box(ctx, -W / 2 + 8, -12, 10, 12, 3, shade(c, -0.2)); box(ctx, W / 2 - 18, -12, 10, 12, 3, shade(c, -0.2));
      box(ctx, -W / 2, -220, W, 210, 9, c);
      for (let i = 0; i < n; i++) { const x = -W / 2 + 8 + i * (dw + 4); box(ctx, x, -212, dw, 194, 6, shade(c, 0.05), { under: false }); box(ctx, x + (i % 2 ? 6 : dw - 10), -130, 4, 26, 2, shade(c, -0.3), { under: false, hi: false }); }
    },
  },
  piano: {
    name: '피아노', cat: 'furn', mount: 'floor', w: 150, h: 120, need: { ach: 'sound' },
    surf: () => at(-120, 150),
    presets: [{ name: '검정', c: '#57586A' }, { name: '하양', c: WHITE }, { name: '원목', c: WALNUT }],
    draw(ctx, p) {
      const c = p.c;
      box(ctx, -70, -60, 12, 60, 4, shade(c, -0.08)); box(ctx, 58, -60, 12, 60, 4, shade(c, -0.08));
      box(ctx, -75, -120, 150, 62, 8, c);
      box(ctx, -78, -64, 156, 14, 4, shade(c, 0.05));
      ctx.fillStyle = '#FBF8F3'; ctx.beginPath(); ctx.roundRect(-70, -62, 140, 9, 2); ctx.fill();
      ctx.fillStyle = '#3c3a40'; for (let x = -66; x < 66; x += 9) if ((Math.round((x + 66) / 9) % 7) % 3 !== 2) { ctx.beginPath(); ctx.roundRect(x + 5, -62, 4, 5, 1); ctx.fill(); }
      box(ctx, -30, -104, 60, 30, 3, '#FBF8F3', { hi: false });
    },
  },
  lectern: {
    name: '독서대', cat: 'furn', mount: 'floor', w: 60, h: 112, need: { full: 3 },
    presets: [{ name: '원목', c: WOOD }, { name: '호두', c: WALNUT }, { name: '하양', c: WHITE }],
    draw(ctx, p) {
      const c = p.c;
      box(ctx, -24, -8, 48, 8, 4, shade(c, -0.08)); box(ctx, -5, -92, 10, 86, 4, shade(c, -0.05));
      poly(ctx, [[-32, -104], [32, -112], [34, -96], [-30, -88]], c);
      poly(ctx, [[-26, -106], [0, -112], [0, -98], [-24, -94]], '#FBF8F3', false); poly(ctx, [[0, -112], [26, -114], [26, -101], [0, -98]], '#F3EEE6', false);
      ctx.fillStyle = CORAL; ctx.fillRect(-2, -112, 3, 20);
    },
  },
  floorlamp: {
    name: '스탠드', cat: 'furn', mount: 'floor', w: 70, h: 178, need: { full: 3 },
    presets: [{ name: '버터', c: BUTTER }, { name: '하양', c: WHITE }, { name: '분홍', c: PINK }],
    draw(ctx, p) {
      ctx.save(); const glow = ctx.createRadialGradient(0, -140, 4, 0, -140, 90); glow.addColorStop(0, 'rgba(255,230,150,0.3)'); glow.addColorStop(1, 'rgba(255,230,150,0)'); ctx.fillStyle = glow; ctx.fillRect(-90, -230, 180, 180); ctx.restore();
      box(ctx, -3, -150, 6, 146, 3, '#A8A194', { hi: false });
      box(ctx, -24, -8, 48, 8, 4, '#A8A194');
      poly(ctx, [[-20, -178], [20, -178], [34, -136], [-34, -136]], p.c);
    },
  },

  // ── 벽 ──
  window: {
    name: '창문', cat: 'wall', mount: 'wall', w: 128, h: 140, sizes: [92, 128, 190], need: { full: 1 },
    pane: W => { const iw = W - 20, cols = W > 160 ? 3 : 2, bars = [{ x: -iw / 2, y: -3, w: iw, h: 6 }]; for (let i = 1; i < cols; i++) bars.push({ x: -iw / 2 + iw * i / cols - 3, y: -56, w: 6, h: 108 }); return { x: -iw / 2, y: -56, w: iw, h: 108, sill: 56, bars, frame: { x: -W / 2, y: -66, w: W, h: 132, r: 10 } }; },
    presets: [{ name: '하양', c: WHITE }, { name: '원목', c: WOOD }, { name: '분홍 커튼', c: WHITE, curtain: PINK }, { name: '하늘 커튼', c: WOOD, curtain: SKY }],
    draw(ctx, p, t, s, W) {
      const iw = W - 20, cols = W > 160 ? 3 : 2;
      box(ctx, -W / 2, -66, W, 132, 10, p.c);
      const path = c => c.roundRect(-iw / 2, -56, iw, 108, 6);
      skyPane(ctx, p.sky, path, -iw / 2, -56, iw, 108, t);
      ctx.fillStyle = p.c; for (let i = 1; i < cols; i++) ctx.fillRect(-iw / 2 + iw * i / cols - 3, -56, 6, 108); ctx.fillRect(-iw / 2, -3, iw, 6);
      box(ctx, -W / 2 - 6, 56, W + 12, 12, 5, shade(p.c, -0.03));
      if (t && t.sill) t.sill(-W / 2 - 6, 56, W + 12);
      if (p.curtain) { box(ctx, -W / 2 - 10, -72, 34, 124, 12, p.curtain); box(ctx, W / 2 - 24, -72, 34, 124, 12, p.curtain); box(ctx, -W / 2 - 14, -76, W + 28, 8, 4, WALNUT, { hi: false }); }
    },
  },
  windowArch: {
    name: '아치 창', cat: 'wall', mount: 'wall', w: 110, h: 160, sizes: [80, 110, 150], need: { full: 1 },
    pane: W => { const iw = W - 18, r = iw / 2; return { x: -r, y: -72, w: iw, h: 136, sill: 66, shape: 'arch', bars: [{ x: -3, y: -72, w: 6, h: 136 }, { x: -r, y: -72 + r + 4, w: iw, h: 6 }], frame: { x: -W / 2, y: -80, w: W, h: 146, shape: 'arch' } }; },
    presets: [{ name: '하양', c: WHITE }, { name: '원목', c: WOOD }, { name: '호두', c: WALNUT }, { name: '민트', c: MINT }],
    draw(ctx, p, t, s, W) {
      const iw = W - 18, r = iw / 2, top = -80 + 8;
      const outer = c => { c.moveTo(-W / 2, 66); c.lineTo(-W / 2, top - 8 + W / 2); c.arc(0, top - 8 + W / 2, W / 2, Math.PI, 0); c.lineTo(W / 2, 66); c.closePath(); };
      ctx.fillStyle = shade(p.c, -0.14); ctx.save(); ctx.translate(0, 3); ctx.beginPath(); outer(ctx); ctx.fill(); ctx.restore();
      ctx.fillStyle = p.c; ctx.beginPath(); outer(ctx); ctx.fill();
      const path = c => { c.moveTo(-r, 64); c.lineTo(-r, top + r); c.arc(0, top + r, r, Math.PI, 0); c.lineTo(r, 64); c.closePath(); };
      skyPane(ctx, p.sky, path, -r, top, iw, 64 - top, t);
      ctx.fillStyle = p.c; ctx.fillRect(-3, top, 6, 64 - top); ctx.fillRect(-r, top + r + 4, iw, 6);
      ctx.strokeStyle = p.c; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, top + r, r * 0.5, Math.PI, 0); ctx.stroke();
      box(ctx, -W / 2 - 6, 64, W + 12, 11, 5, shade(p.c, -0.03));
      if (t && t.sill) t.sill(-W / 2 - 6, 64, W + 12);
    },
  },
  windowRound: {
    name: '동그란 창', cat: 'wall', mount: 'wall', w: 84, h: 84, sizes: [60, 84, 112], hs: [60, 84, 112], need: { full: 2 },
    pane: W => { const r = W / 2 - 8; return { x: -r, y: -r, w: r * 2, h: r * 2, round: true, shape: 'circle', bars: [{ x: -r, y: -2.5, w: r * 2, h: 5 }, { x: -2.5, y: -r, w: 5, h: r * 2 }], frame: { x: -W / 2, y: -W / 2, w: W, h: W, shape: 'circle' } }; },
    presets: [{ name: '하양', c: WHITE }, { name: '하늘', c: SKY }, { name: '분홍', c: PINK }, { name: '원목', c: WOOD }],
    draw(ctx, p, t, s, W) {
      const R = W / 2, r = R - 8;
      circle(ctx, 0, 0, R, p.c);
      skyPane(ctx, p.sky, c => c.arc(0, 0, r, 0, Math.PI * 2), -r, -r, r * 2, r * 2, t);
      ctx.fillStyle = p.c; ctx.fillRect(-r, -2.5, r * 2, 5); ctx.fillRect(-2.5, -r, 5, r * 2);
    },
  },
  windowTall: {
    name: '긴 창', cat: 'wall', mount: 'wall', w: 74, h: 196, sizes: [56, 74, 100], need: { full: 2 },
    pane: W => { const iw = W - 16, bars = [{ x: -iw / 2, y: -6, w: iw, h: 7 }, { x: -iw / 2, y: -52, w: iw, h: 4 }, { x: -iw / 2, y: 40, w: iw, h: 4 }]; if (W > 80) bars.push({ x: -2.5, y: -90, w: 5, h: 176 }); return { x: -iw / 2, y: -90, w: iw, h: 176, sill: 90, bars, frame: { x: -W / 2, y: -98, w: W, h: 192, r: 8 } }; },
    presets: [{ name: '하양', c: WHITE }, { name: '민트', c: MINT }, { name: '원목', c: WOOD }, { name: '남색', c: NIGHT }],
    draw(ctx, p, t, s, W) {
      const iw = W - 16;
      box(ctx, -W / 2, -98, W, 192, 8, p.c);
      skyPane(ctx, p.sky, c => c.roundRect(-iw / 2, -90, iw, 176, 5), -iw / 2, -90, iw, 176, t);
      ctx.fillStyle = p.c; ctx.fillRect(-iw / 2, -6, iw, 7); ctx.fillRect(-iw / 2, -52, iw, 4); ctx.fillRect(-iw / 2, 40, iw, 4);
      if (W > 80) ctx.fillRect(-2.5, -90, 5, 176);
      box(ctx, -W / 2 - 5, 90, W + 10, 10, 4, shade(p.c, -0.03));
      if (t && t.sill) t.sill(-W / 2 - 5, 90, W + 10);
    },
  },
  windowSmall: {
    name: '작은 창', cat: 'wall', mount: 'wall', w: 72, h: 80, sizes: [56, 72, 92], hs: [64, 80, 100], need: { full: 3 },
    pane: W => { const iw = W - 14, y0 = -iw / 2 - 4; return { x: -iw / 2, y: y0, w: iw, h: iw, sill: iw / 2 + 4, bars: [{ x: -2.5, y: y0, w: 5, h: iw }, { x: -iw / 2, y: y0 + iw / 2 - 2.5, w: iw, h: 5 }], frame: { x: -W / 2, y: y0 - 7, w: W, h: iw + 14, r: 7 } }; },
    presets: [{ name: '덧문 하늘', c: WHITE, shutter: SKY }, { name: '덧문 분홍', c: WHITE, shutter: PINK }, { name: '덧문 민트', c: WOOD, shutter: MINT }, { name: '덧문 없이', c: WHITE }],
    draw(ctx, p, t, s, W) {
      const iw = W - 14, y0 = -iw / 2 - 4;
      if (p.shutter) { box(ctx, -W / 2 - iw * 0.45, y0 - 3, iw * 0.45, iw + 6, 4, p.shutter); box(ctx, W / 2, y0 - 3, iw * 0.45, iw + 6, 4, p.shutter);
        ctx.strokeStyle = shade(p.shutter, -0.1); ctx.lineWidth = 1.5; for (let y = y0 + 6; y < y0 + iw; y += 7) { ctx.beginPath(); ctx.moveTo(-W / 2 - iw * 0.4, y); ctx.lineTo(-W / 2 - 4, y); ctx.moveTo(W / 2 + 4, y); ctx.lineTo(W / 2 + iw * 0.4, y); ctx.stroke(); } }
      box(ctx, -W / 2, y0 - 7, W, iw + 14, 7, p.c);
      skyPane(ctx, p.sky, c => c.roundRect(-iw / 2, y0, iw, iw, 4), -iw / 2, y0, iw, iw, t);
      ctx.fillStyle = p.c; ctx.fillRect(-2.5, y0, 5, iw); ctx.fillRect(-iw / 2, y0 + iw / 2 - 2.5, iw, 5);
      box(ctx, -W / 2 - 5, y0 + iw + 6, W + 10, 9, 4, shade(p.c, -0.03));
      if (t && t.sill) t.sill(-W / 2 - 5, y0 + iw + 6, W + 10);
    },
  },
  frame: {
    name: '액자', cat: 'wall', mount: 'hang', w: 64, h: 80, photo: true, album: true, need: { full: 1 },
    // 비율/크기 (0.9.22 작업자: 앨범처럼 액자도). 기본 비율은 예전 모양(세로 3:4)
    sizes: [52, 64, 84], ratio: true, ratioDef: '3:4',
    dims(item) { const g = frameGeo(item); return { w: g.W * g.S, h: g.H * g.S }; },
    presets: [{ name: '언덕', art: 'hill', c: WOOD, bg: '#E3EEF5', a: LEAF, b: MINT }, { name: '하늘 하트', art: 'heart', c: WHITE, bg: '#F1F5F8', a: SKY }, { name: '하트', art: 'heart', c: PINK, bg: '#FBF3F4', a: CORAL }, { name: '담이', art: 'star', c: WOOD, bg: '#FBF5E8', a: BUTTER }, { name: '글씨', art: 'word', c: NIGHT, bg: '#FBF6EE', a: NIGHT }],
    draw(ctx, p, t, seed, W0, item = {}) {
      const g = frameGeo(item);
      ctx.save(); ctx.scale(g.S, g.S);
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-18, 16); ctx.lineTo(0, 0); ctx.lineTo(18, 16); ctx.stroke();
      circle(ctx, 0, 0, 3, '#A8A194', false);
      box(ctx, -g.W / 2, 14, g.W, g.H, 7, p.c);
      ctx.save(); ctx.translate(0, 14 + g.H / 2); art(ctx, p.art, g.aw, g.ah, p); ctx.restore();
      ctx.restore();
    },
  },
  // ── 앨범 (0.9.13): 사진 여러 장 + 대표 사진. 방에서는 대표 사진(사진 줄은 앞의 몇 장)이 보이고, 누르면 펼쳐서 넘겨 봄
  album: {
    name: '앨범', cat: 'small', mount: 'object', w: 46, h: 40, sizes: [36, 46, 60], photo: true, album: true, ratio: true, need: { full: 1 },
    // 가로세로 비율(표지 모양)과 크기 단계로 실제 크기
    dims(item) { const S = [0.8, 1, 1.3][item.size ?? 1], r = ratioOf(item), q = Math.sqrt(r); return { w: (42 * q + 4) * S, h: (40 / q) * S }; },
    presets: [{ name: '분홍', c: PINK, bg: '#FBF3F4', a: CORAL }, { name: '하늘', c: SKY, bg: '#F1F5F8', a: BLUE }, { name: '원목', c: WOOD, bg: '#FBF5E8', a: BUTTER }, { name: '민트', c: MINT, bg: '#EFF7F3', a: LEAF }],
    draw(ctx, p, t, seed, W, item = {}) {
      const S = [0.8, 1, 1.3][item.size ?? 1], q = Math.sqrt(ratioOf(item)), cw = 42 * q, ch = 40 / q;
      ctx.save(); ctx.scale(S, S);
      const x0 = -cw / 2 - 2;
      box(ctx, x0 + 4, -ch + 2, cw, ch - 2, 5, shade(p.c, -0.12), { hi: false }); // 뒤표지
      ctx.fillStyle = '#FBF8F2'; ctx.fillRect(x0 + 5, -ch + 5, cw - 2, ch - 7); ctx.fillStyle = 'rgba(0,0,0,0.06)'; for (let y = -ch + 10; y < -4; y += 10) ctx.fillRect(x0 + 5, y, cw - 2, 1); // 속지
      box(ctx, x0, -ch, cw, ch, 5, p.c); // 앞표지
      ctx.fillStyle = shade(p.c, -0.16); ctx.fillRect(x0 + 5, -ch, 3, ch); // 묶은 자리
      const ww = cw - 16, wh = ch - 14;
      ctx.save(); ctx.translate(x0 + 4 + cw / 2, -ch / 2); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(-ww / 2 - 2, -wh / 2 - 2, ww + 4, wh + 4, 2); ctx.fill(); art(ctx, 'heart', ww, wh, p); ctx.restore();
      ctx.restore();
    },
  },
  photoline: {
    name: '사진 줄', cat: 'wall', mount: 'wall', w: 190, h: 74, sizes: [130, 190, 260], need: { full: 1 }, album: true, ratio: true,
    dims(item) { const W = [130, 190, 260][item.size ?? 1], ph = 28 / Math.sqrt(ratioOf(item)); return { w: W, h: Math.max(74, 2 * (ph + 22)) }; },
    presets: [{ name: '원목', c: WOOD, pin: '#C9A572', bg: '#FBF5E8', a: BUTTER }, { name: '분홍', c: PINK, pin: CORAL, bg: '#FBF3F4', a: CORAL }, { name: '하늘', c: SKY, pin: BLUE, bg: '#F1F5F8', a: SKY }, { name: '민트', c: MINT, pin: shade(MINT, -0.25), bg: '#EFF7F3', a: LEAF }],
    draw(ctx, p, t, seed, W, item = {}) {
      const q = Math.sqrt(ratioOf(item)), pw = 28 * q, ph = 28 / q;
      const n = Math.max(1, Math.min(W < 150 ? 2 : W < 220 ? 3 : 4, Math.floor((W - 12) / (pw + 14)))), x0 = -W / 2 + 6, x1 = W / 2 - 6, sag = 10, y0 = -Math.max(30, ph / 2 + 16);
      const yAt = x => y0 + sag * (1 - Math.pow((x - (x0 + x1) / 2) / ((x1 - x0) / 2), 2));
      circle(ctx, x0, y0, 3, '#A8A194', false); circle(ctx, x1, y0, 3, '#A8A194', false);
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let i = 0; i <= 20; i++) { const x = x0 + (x1 - x0) * i / 20; i ? ctx.lineTo(x, yAt(x)) : ctx.moveTo(x, yAt(x)); } ctx.stroke();
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / n, y = yAt(x), a = ((i * 37 + seed * 11) % 7 - 3) * 0.035;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        box(ctx, -pw / 2 - 3, 2, pw + 6, ph + 14, 2, '#FFFFFF', { hi: false });
        ctx.save(); ctx.translate(0, 5 + ph / 2); art(ctx, 'heart', pw, ph, p, CUR_IMGS.length ? CUR_IMGS[i % CUR_IMGS.length] : undefined); ctx.restore();
        box(ctx, -4, -4, 8, 11, 2, p.pin, { under: false, hi: false }); // 집게
        ctx.restore();
      }
    },
  },
  calendar: {
    name: '달력', cat: 'wall', mount: 'hang', w: 50, h: 62, need: { full: 1 },
    presets: [{ name: '분홍', c: PINK }, { name: '하늘', c: SKY }, { name: '민트', c: MINT }],
    draw(ctx, p) {
      circle(ctx, 0, 0, 3, '#A8A194', false);
      box(ctx, -25, 6, 50, 60, 5, '#FBF8F3'); box(ctx, -25, 6, 50, 16, 5, p.c, { hi: false });
      ctx.fillStyle = '#9b958c'; ctx.font = "600 12px 'Gowun Dodum', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(new Date().getMonth() + 1), 0, 14);
      ctx.fillStyle = '#d6d0c6'; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { ctx.beginPath(); ctx.arc(-16 + c * 8, 32 + r * 8, 1.6, 0, 7); ctx.fill(); }
      ctx.strokeStyle = CORAL; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 40, 4, 0, 7); ctx.stroke();
    },
  },
  frameRound: {
    name: '동그란 액자', cat: 'wall', mount: 'hang', w: 52, h: 52, photo: true, album: true, need: { full: 2 },
    sizes: [42, 52, 68], dims(item) { const S = [0.8, 1, 1.3][item.size ?? 1]; return { w: 52 * S, h: 52 * S }; }, // 크기 (0.9.22, 동그라미라 비율은 없음)
    presets: [{ name: '담이', art: 'star', c: BUTTER, bg: '#FBF5E8', a: BUTTER }, { name: '하트', art: 'heart', c: WHITE, bg: '#FBF3F4', a: PINK }, { name: '민트 하트', art: 'heart', c: WOOD, bg: '#F1F6F3', a: MINT }],
    draw(ctx, p, t, seed, W0, item = {}) {
      ctx.save(); const S = [0.8, 1, 1.3][item.size ?? 1]; ctx.scale(S, S);
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12); ctx.stroke(); circle(ctx, 0, 0, 3, '#A8A194', false);
      circle(ctx, 0, 38, 26, p.c);
      ctx.save(); ctx.translate(0, 38); ctx.beginPath(); ctx.arc(0, 0, 19, 0, 7); ctx.clip(); art(ctx, p.art, 40, 40, p); ctx.restore();
      ctx.restore();
    },
  },
  mirror: {
    name: '거울', cat: 'wall', mount: 'hang', w: 56, h: 84, need: { full: 2 },
    presets: [{ name: '원목', c: WOOD }, { name: '분홍', c: PINK }, { name: '하양', c: WHITE }],
    draw(ctx, p) {
      circle(ctx, 0, 0, 3, '#A8A194', false); ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 8); ctx.stroke();
      box(ctx, -28, 8, 56, 84, 28, p.c);
      ctx.fillStyle = '#E8EFF3'; ctx.beginPath(); ctx.roundRect(-21, 15, 42, 70, 21); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-10, 32); ctx.lineTo(-10, 52); ctx.stroke();
    },
  },
  hangingPlant: {
    name: '행잉 화분', cat: 'wall', mount: 'hang', w: 50, h: 96, need: { full: 2 },
    presets: [{ name: '하양', c: WHITE }, { name: '테라코타', c: '#E2B9A0' }],
    draw(ctx, p) {
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-16, 44); ctx.moveTo(0, 0); ctx.lineTo(16, 44); ctx.stroke(); circle(ctx, 0, 0, 3, '#A8A194', false);
      ctx.fillStyle = LEAF; for (const [x, l] of [[-14, 40], [-4, 52], [8, 34], [16, 46]]) { for (let k = 0; k < l; k += 9) { ctx.beginPath(); ctx.ellipse(x + Math.sin(k / 7) * 3, 58 + k, 4, 6, 0.4, 0, 7); ctx.fill(); } }
      poly(ctx, [[-20, 42], [20, 42], [15, 64], [-15, 64]], p.c);
    },
  },
  wallshelf: {
    name: '벽 선반', cat: 'wall', mount: 'wall', w: 120, h: 24, sizes: [80, 120, 170], need: { full: 2 },
    surf: W => [{ y: -6, x0: -W / 2 + 4, x1: W / 2 - 4 }],
    presets: [{ name: '원목', c: WOOD }, { name: '하양', c: WHITE }, { name: '호두', c: WALNUT }],
    draw(ctx, p, t, s, W) {
      const k = W / 2 - 16;
      poly(ctx, [[-k - 8, 4], [-k, 4], [-k, 18]], shade(p.c, -0.15), false); poly(ctx, [[k + 8, 4], [k, 4], [k, 18]], shade(p.c, -0.15), false);
      box(ctx, -W / 2, -6, W, 11, 5, p.c);
    },
  },
  garland: {
    name: '가랜드', cat: 'wall', mount: 'wall', w: 190, h: 46, sizes: [5 * 27, 7 * 27, 11 * 27], need: { full: 2 },
    presets: [{ name: '알록달록', cols: [PINK, BUTTER, SKY, MINT, LILAC] }, { name: '분홍', cols: [PINK, '#F6E3E6'] }, { name: '하늘', cols: [SKY, '#E6EEF6'] }],
    draw(ctx, p, t, s, W) {
      const n = flagN(W), sag = 14 + n * 1.6;
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-W / 2, -14); ctx.quadraticCurveTo(0, -14 + sag * 2, W / 2, -14); ctx.stroke();
      for (let i = 0; i < n; i++) {
        const tt = (i + 0.5) / n, x = -W / 2 + W * tt, y = -14 + 2 * tt * (1 - tt) * sag * 2;
        poly(ctx, [[x - 11, y], [x + 11, y], [x, y + 22]], p.cols[i % p.cols.length], false);
      }
    },
  },
  stringLights: {
    name: '줄 조명', cat: 'wall', mount: 'wall', w: 190, h: 40, sizes: [130, 190, 280], need: { full: 3 },
    presets: [{ name: '노랑', cols: ['#F6DE97'] }, { name: '알록달록', cols: ['#F6DE97', '#F3C6CC', '#C9DDF0', '#C8E4D6'] }],
    draw(ctx, p, t, s, W) {
      const n = bulbN(W), sag = 18;
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-W / 2, -12); ctx.quadraticCurveTo(0, -12 + sag * 2, W / 2, -12); ctx.stroke();
      const tw = typeof t === 'number' ? t : (t && t.now) || 0;
      for (let i = 0; i < n; i++) {
        const tt = (i + 0.5) / n, x = -W / 2 + W * tt, y = -12 + 2 * tt * (1 - tt) * sag * 2;
        const on = 0.75 + Math.sin(tw / 600 + i * 1.7) * 0.25, c = p.cols[i % p.cols.length];
        ctx.fillStyle = c; ctx.globalAlpha = 0.25 * on; ctx.beginPath(); ctx.arc(x, y + 9, 9, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = '#A8A194'; ctx.fillRect(x - 2, y, 4, 4);
        ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + 9, 4, 6, 0, 0, 7); ctx.fill();
      }
    },
  },
  clock: {
    name: '시계', cat: 'wall', mount: 'hang', w: 56, h: 56, need: { full: 3 },
    presets: [{ name: '하양', c: WHITE }, { name: '민트', c: MINT }, { name: '버터', c: BUTTER }],
    draw(ctx, p) {
      circle(ctx, 0, 0, 3, '#A8A194', false);
      circle(ctx, 0, 30, 27, p.c); circle(ctx, 0, 30, 21, '#FFFDF8', false);
      ctx.fillStyle = '#c8c0b4'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath(); ctx.arc(Math.cos(a) * 16, 30 + Math.sin(a) * 16, 1.3, 0, 7); ctx.fill(); }
      const d = new Date(), hA = ((d.getHours() % 12) + d.getMinutes() / 60) * Math.PI / 6 - Math.PI / 2, mA = d.getMinutes() * Math.PI / 30 - Math.PI / 2;
      ctx.strokeStyle = '#5a565c'; ctx.lineCap = 'round'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(Math.cos(hA) * 9, 30 + Math.sin(hA) * 9); ctx.stroke();
      ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(Math.cos(mA) * 14, 30 + Math.sin(mA) * 14); ctx.stroke();
    },
  },
  grid: {
    name: '모눈 메모판', cat: 'wall', mount: 'hang', w: 70, h: 56, need: { ach: 'editor' },
    presets: [{ name: '하양', c: WHITE }],
    draw(ctx, p) {
      circle(ctx, 0, 0, 3, '#A8A194', false); box(ctx, -35, 6, 70, 52, 5, p.c);
      ctx.strokeStyle = 'rgba(120,160,210,0.35)'; ctx.lineWidth = 1; for (let x = -30; x <= 30; x += 7) { ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, 54); ctx.stroke(); } for (let y = 12; y <= 54; y += 7) { ctx.beginPath(); ctx.moveTo(-32, y); ctx.lineTo(32, y); ctx.stroke(); }
    },
  },

  // ── 소품 ──
  plant: {
    name: '작은 화분', cat: 'small', mount: 'object', w: 36, h: 46, need: { full: 1 },
    presets: [{ name: '테라코타', c: '#E2B9A0' }, { name: '하양', c: WHITE }, { name: '분홍', c: PINK }],
    draw(ctx, p) {
      ctx.fillStyle = LEAF; [[-8, -34, -0.5], [7, -36, 0.5], [0, -44, 0]].forEach(([x, y, a]) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, 6, 12, 0, 0, 7); ctx.fill(); ctx.restore(); });
      poly(ctx, [[-15, -24], [15, -24], [11, 0], [-11, 0]], p.c);
    },
  },
  cushion: {
    name: '쿠션', cat: 'small', mount: 'object', w: 44, h: 34, need: { full: 1 },
    presets: [{ name: '분홍', c: PINK }, { name: '버터', c: BUTTER }, { name: '하늘', c: SKY }, { name: '민트', c: MINT }],
    draw(ctx, p) { box(ctx, -22, -34, 44, 34, 14, p.c); ctx.fillStyle = shade(p.c, -0.1); ctx.beginPath(); ctx.arc(0, -17, 2.5, 0, 7); ctx.fill(); },
  },
  vase: {
    name: '꽃병', cat: 'small', mount: 'object', w: 34, h: 56, need: { full: 1 },
    presets: [{ name: '분홍 꽃', c: '#E9EEF1', f: CORAL }, { name: '노랑 꽃', c: WHITE, f: BUTTER }, { name: '하늘 꽃', c: '#F1EDE6', f: SKY }],
    draw(ctx, p) {
      ctx.strokeStyle = shade(LEAF, -0.2); ctx.lineWidth = 2; for (const [x, y] of [[-8, -50], [3, -56], [10, -46]]) { ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(x, y); ctx.stroke(); }
      for (const [x, y] of [[-8, -50], [3, -56], [10, -46]]) { ctx.fillStyle = p.f; for (let k = 0; k < 5; k++) { const a = k * 1.256; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 3.5, y + Math.sin(a) * 3.5, 3, 0, 7); ctx.fill(); } ctx.fillStyle = '#F6DE97'; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
      poly(ctx, [[-8, -28], [8, -28], [14, -12], [10, 0], [-10, 0], [-14, -12]], p.c);
    },
  },
  desklamp: {
    name: '탁상 스탠드', cat: 'small', mount: 'object', w: 46, h: 62, need: { full: 2 },
    presets: [{ name: '버터', c: BUTTER }, { name: '민트', c: MINT }, { name: '하양', c: WHITE }],
    draw(ctx, p) {
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-12, -34); ctx.lineTo(6, -50); ctx.stroke();
      box(ctx, -18, -7, 30, 7, 3, '#A8A194');
      ctx.save(); ctx.translate(10, -52); ctx.rotate(0.5); poly(ctx, [[-10, -8], [10, -8], [16, 10], [-16, 10]], p.c); ctx.restore();
    },
  },
  bookstack: {
    name: '책 더미', cat: 'small', mount: 'object', w: 54, h: 34, need: { full: 2 },
    presets: [{ name: '알록달록', cols: [SKY, PINK, BUTTER] }, { name: '차분하게', cols: [MINT, CLOUD, LILAC] }],
    draw(ctx, p) { box(ctx, -25, -11, 50, 11, 3, p.cols[0], { hi: false }); box(ctx, -21, -22, 44, 11, 3, p.cols[1], { hi: false }); box(ctx, -24, -33, 46, 11, 3, p.cols[2], { hi: false }); },
  },
  mug: {
    name: '머그', cat: 'small', mount: 'object', w: 30, h: 26, need: { full: 2 },
    presets: [{ name: '하양', c: WHITE }, { name: '분홍', c: PINK }, { name: '하늘', c: SKY }],
    draw(ctx, p) {
      ctx.strokeStyle = shade(p.c, -0.15); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(10, -13, 7, -1.2, 1.2); ctx.stroke();
      box(ctx, -12, -24, 22, 24, 6, p.c);
    },
  },
  basket: {
    name: '바구니', cat: 'small', mount: 'object', w: 56, h: 36, need: { full: 2 },
    presets: [{ name: '라탄', c: '#E2CBA4' }, { name: '하양', c: WHITE }],
    draw(ctx, p) {
      poly(ctx, [[-28, -30], [28, -30], [22, 0], [-22, 0]], p.c);
      ctx.strokeStyle = shade(p.c, -0.12); ctx.lineWidth = 1.5; for (let y = -24; y < 0; y += 6) { ctx.beginPath(); ctx.moveTo(-26 + (y + 30) * 0.2, y); ctx.lineTo(26 - (y + 30) * 0.2, y); ctx.stroke(); }
      box(ctx, -30, -34, 60, 7, 3, shade(p.c, 0.05));
    },
  },
  radio: {
    name: '라디오', cat: 'small', mount: 'object', w: 54, h: 40, need: { full: 2 },
    presets: [{ name: '민트', c: MINT }, { name: '버터', c: BUTTER }, { name: '분홍', c: PINK }],
    draw(ctx, p) {
      ctx.strokeStyle = '#A8A194'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, -34); ctx.lineTo(24, -52); ctx.stroke();
      box(ctx, -27, -36, 54, 36, 9, p.c);
      circle(ctx, -10, -18, 10, shade(p.c, -0.1), false); ctx.fillStyle = shade(p.c, -0.25); for (let a = 0; a < 6.28; a += 1.05) { ctx.beginPath(); ctx.arc(-10 + Math.cos(a) * 5, -18 + Math.sin(a) * 5, 1.3, 0, 7); ctx.fill(); }
      box(ctx, 6, -26, 14, 6, 2, '#FBF8F3', { under: false, hi: false }); circle(ctx, 13, -12, 3.5, shade(p.c, -0.3), false);
    },
  },
  candle: {
    name: '초', cat: 'small', mount: 'object', w: 22, h: 40, need: { ach: 'night' },
    presets: [{ name: '하양', c: WHITE }, { name: '분홍', c: PINK }],
    draw(ctx, p, t) {
      const tw = typeof t === 'number' ? t : (t && t.now) || 0, f = Math.sin(tw / 180) * 1.2;
      ctx.fillStyle = 'rgba(255,214,120,0.25)'; ctx.beginPath(); ctx.arc(0, -36, 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#F6C870'; ctx.beginPath(); ctx.ellipse(f * 0.5, -36, 4, 7, f * 0.05, 0, 7); ctx.fill();
      box(ctx, -8, -28, 16, 28, 5, p.c);
    },
  },
  candyjar: {
    name: '사탕 단지', cat: 'small', mount: 'object', w: 40, h: 44, need: { ach: 'candy' },
    presets: [{ name: '분홍 뚜껑', c: PINK }, { name: '민트 뚜껑', c: MINT }],
    draw(ctx, p) {
      ctx.fillStyle = 'rgba(200,222,236,0.5)'; ctx.beginPath(); ctx.roundRect(-18, -36, 36, 36, 12); ctx.fill();
      [[-8, -10, PINK], [6, -12, BUTTER], [-2, -22, SKY], [9, -24, MINT]].forEach(([x, y, c]) => circle(ctx, x, y, 6, c, false));
      box(ctx, -12, -44, 24, 9, 4, p.c);
    },
  },
  fishbowl: {
    name: '작은 어항', cat: 'small', mount: 'object', w: 46, h: 44, need: { ach: 'spill' },
    presets: [{ name: '주황 물고기', c: PEACH }, { name: '하늘 물고기', c: SKY }],
    draw(ctx, p, t) {
      const tw = typeof t === 'number' ? t : (t && t.now) || 0;
      ctx.fillStyle = 'rgba(180,212,232,0.5)'; ctx.beginPath(); ctx.arc(0, -22, 22, 0, 7); ctx.fill();
      const fx = Math.sin(tw / 900) * 8, dir = Math.cos(tw / 900) > 0 ? -1 : 1; ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(fx, -18, 7, 5, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fx + dir * 6, -18); ctx.lineTo(fx + dir * 12, -23); ctx.lineTo(fx + dir * 12, -13); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -22, 16, -2.6, -1.9); ctx.stroke();
    },
  },
  // ↓ 시크릿 소품 (0.9.19): 숨은 도전과제를 달성하기 전에는 목록에 안 보임
  miniAquarium: {
    name: '미니 수족관', cat: 'small', mount: 'object', w: 74, h: 50, need: { ach: 'fishmarket' }, secret: true,
    presets: [{ name: '나무 틀', c: WALNUT }, { name: '하양 틀', c: WHITE }],
    draw(ctx, p, t) {
      const tw = typeof t === 'number' ? t : (t && t.now) || 0;
      box(ctx, -37, -8, 74, 8, 3, p.c);
      ctx.fillStyle = 'rgba(170,210,236,0.6)'; ctx.fillRect(-34, -46, 68, 38);
      ctx.fillStyle = '#EBD9AE'; ctx.beginPath(); ctx.moveTo(-34, -8); for (let x = -34; x <= 34; x += 6) ctx.lineTo(x, -13 + Math.sin(x / 8) * 1.5); ctx.lineTo(34, -8); ctx.fill();
      ctx.strokeStyle = '#7CC79A'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const [x, hh, ph] of [[-26, 22, 0], [24, 16, 2]]) { ctx.beginPath(); ctx.moveTo(x, -11); for (let k = 1; k <= 5; k++) ctx.lineTo(x + Math.sin(k + ph + tw / 700) * 2.5, -11 - hh * k / 5); ctx.stroke(); }
      for (const [c, sp, y, ph] of [[PEACH, 900, -30, 0], [BLUE, 1300, -22, 2]]) {
        const fx = Math.sin(tw / sp + ph) * 20, dir = Math.cos(tw / sp + ph) > 0 ? -1 : 1;
        ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(fx, y, 5.5, 3.8, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(fx + dir * 4.5, y); ctx.lineTo(fx + dir * 9, y - 3.5); ctx.lineTo(fx + dir * 9, y + 3.5); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-29, -42); ctx.lineTo(-29, -20); ctx.stroke();
      box(ctx, -36, -50, 72, 5, 2, p.c, { under: false, hi: false });
      if (LINE) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(-34, -46, 68, 38); }
    },
  },
  miniGacha: {
    name: '미니 뽑기 기계', cat: 'small', mount: 'object', w: 40, h: 66, need: { ach: 'sweet' }, secret: true,
    presets: [{ name: '빨강', c: '#EE7480' }, { name: '민트', c: '#7FCFB2' }],
    draw(ctx, p) {
      poly(ctx, [[-15, -26], [15, -26], [18, 0], [-18, 0]], p.c);
      circle(ctx, 0, -15, 5, '#F4EFE6', false);
      box(ctx, -6, -8, 12, 6, 2, shade(p.c, -0.35), { under: false, hi: false });
      ctx.fillStyle = 'rgba(205,228,240,0.6)'; ctx.beginPath(); ctx.arc(0, -44, 18, 0, 7); ctx.fill();
      for (const [x, y, c] of [[-8, -36, PINK], [5, -34, BUTTER], [-2, -45, SKY], [8, -46, MINT], [-9, -50, LILAC], [2, -54, PEACH]]) circle(ctx, x, y, 4.2, c, false);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -44, 13, -2.6, -1.9); ctx.stroke();
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, -62, 9, 5, 0, Math.PI, 0); ctx.fill();
      if (LINE) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -44, 18, 0, 7); ctx.stroke(); }
    },
  },
};

export const CATS = [['furn', '가구'], ['wall', '벽'], ['small', '소품']];

export const SIZE_NAMES = ['작게', '보통', '크게'];
// 아이템의 가로 길이 (크기 단계가 있으면 그 단계 길이)
export function itemW(item) { const d = FURNITURE[item.type]; if (!d) return 120; if (d.dims) return d.dims(item).w; return d.sizes ? d.sizes[item.size ?? 1] : d.w; }
// 올려 둘 수 있는 면 (뒤집힌 것까지 반영)
export function itemSurfaces(item) {
  const d = FURNITURE[item.type]; if (!d || !d.surf) return [];
  return d.surf(itemW(item)).map(s => item.flip ? { y: s.y, x0: -s.x1, x1: -s.x0 } : s);
}

// t: 시간(ms) 또는 { now, outside(x,y,w,h), sill(x,y,w) } (창문에 계절 효과를 그릴 때)
export function drawFurniture(ctx, item, t = 0, opt = {}) {
  const def = FURNITURE[item.type]; if (!def) return;
  setStyle(opt); SEED = (item.seed || 1) * 7;
  const p = def.presets[item.preset || 0] || def.presets[0];
  CUR_IMG = (def.photo || def.album) && item.img ? getImage(item.img) : null;
  CUR_IMGS = def.album ? albumPhotos(item).map(id => getImage(id)).filter(Boolean) : [];
  ctx.save();
  if (item.flip && !def.photo) ctx.scale(-1, 1);
  def.draw(ctx, p, t, item.seed || 1, itemW(item), item);
  ctx.restore();
  CUR_IMG = null; CUR_IMGS = [];
}
// 앨범 사진 순서: 대표 사진(item.img)이 맨 앞, 나머지는 넣은 순서
export function albumPhotos(item) {
  const list = (item.photos || []).filter(Boolean);
  if (item.img && list.includes(item.img)) return [item.img, ...list.filter(id => id !== item.img)];
  return item.img ? [item.img, ...list] : list;
}
export const ALBUM_MAX = 20;
// 앨범/사진 줄 가로세로 비율 (0.9.15)
export const RATIOS = [['1:1', '1:1'], ['4:3', '4:3'], ['3:4', '3:4'], ['16:9', '16:9'], ['9:16', '9:16']];
// 네모 액자 모양: 사진 칸 넓이는 예전(46x62)과 같게, 비율만 바꿈. 테두리 9
function frameGeo(item) { const r = ratioOf(item), A = 46 * 62, aw = Math.sqrt(A * r), ah = Math.sqrt(A / r); return { S: [0.8, 1, 1.3][item.size ?? 1], aw, ah, W: aw + 18, H: ah + 18 }; }
export function ratioOf(item) { const [a, b] = String(item.ratio || (FURNITURE[item.type] || {}).ratioDef || '1:1').split(':').map(Number); return a > 0 && b > 0 ? a / b : 1; }

// 아이템이 차지하는 상자 (아이템 원점 기준)
export function itemBox(item) {
  const d = FURNITURE[item.type];
  if (!d) return { x: -60, y: -100, w: 120, h: 100 };
  const w = itemW(item);
  if (d.mount === 'hang') return { x: -w / 2, y: 0, w, h: d.h + 16 };
  const hh = d.dims ? d.dims(item).h : d.hs ? d.hs[item.size ?? 1] : d.h;
  if (d.mount === 'wall') return { x: -w / 2 - (d.pane ? 8 : 0), y: -hh / 2, w: w + (d.pane ? 16 : 0), h: hh };
  if (d.mount === 'rug') return { x: -w / 2, y: -d.h / 2, w, h: d.h };
  const oh = d.dims ? d.dims(item).h : d.hs ? d.hs[item.size ?? 1] : d.h; // 크기, 비율이 있는 소품(앨범)은 높이도 같이
  return { x: -w / 2, y: -oh, w, h: oh };
}

// ── 벽지·바닥 ──────────────────────────────────────────────
export const WALLS = [
  // 벽지는 눈에 덜 띄게: 밝고 채도 낮은 색, 무늬도 바탕과 아주 조금만 차이 나게
  { id: 'white', name: '하양', c: '#FBFAF7', need: { full: 1 } },
  { id: 'cream', name: '크림', c: '#F8F5F0', need: { full: 1 } },
  { id: 'butter', name: '버터 줄무늬', c: '#F9F5E9', stripe: '#F6F0DF', need: { full: 1 } },
  { id: 'sky', name: '하늘 물방울', c: '#F4F5F6', dot: '#ECF0F3', need: { full: 1 } },
  { id: 'mint', name: '민트 반벽', c: '#F8F6F2', lower: '#EAF1EC', need: { full: 2 } },
  { id: 'pink', name: '분홍 체크', c: '#F9F4F3', check: '#F4ECEA', need: { full: 2 } },
  { id: 'lilac', name: '라일락', c: '#F5F3F6', need: { full: 3 } },
  { id: 'gray', name: '연회색', c: '#F3F2EF', need: { full: 3 } },
  // 0.9.19: 밤하늘은 '별 헤는 밤'(별로 가득 찬 보드판) 보상으로 옮김, 별 더 많이 + 반짝임
  { id: 'night', name: '밤하늘', c: '#3E4260', stars: 3, twinkle: true, need: { ach: 'starnight' }, secret: true },
  { id: 'deepsea', name: '심해 바다', c: '#1E3A57', sea: true, need: { ach: 'fishmarket' }, secret: true },
  { id: 'candy', name: '분홍 줄무늬', c: '#F7A3C0', stripe: '#F27FA8', wide: true, need: { ach: 'sweet' }, secret: true },
  { id: 'galaxy', name: '은하수', c: '#1C1D3C', stars: 2, milky: true, twinkle: true, need: { ach: 'genesis' }, secret: true },
];
export const FLOORS = [
  { id: 'thin', name: '가는 선', need: { full: 1 } },
  { id: 'thick', name: '굵은 선', need: { full: 1 } },
  { id: 'wood', name: '마루', need: { full: 1 } },
  { id: 'tile', name: '타일', need: { full: 2 } },
  { id: 'carpet', name: '카펫', need: { full: 3 } },
];

export function wallInfo(id) { return WALLS.find(w => w.id === id) || WALLS[0]; }

export function drawRoomBg(ctx, room, RW, opt = {}) {
  const wl = wallInfo(room.wall), dark = wallIsDark(wl.id);
  // 벽지는 방 위쪽으로 넉넉히(TOP까지). 넓은 방을 축소해 보면 키 큰 화면에서 방 위쪽이 -400보다 더 위까지 보임 (0.9.9)
  // 예전엔 거기가 비어 있어 이전 프레임 그림이 남아 벽지 위쪽이 물결처럼 번져 보였음
  const TOP = -2600;
  ctx.fillStyle = wl.c; ctx.fillRect(-400, TOP, RW + 800, ROOM_H + 400 - TOP);
  ctx.save(); ctx.beginPath(); ctx.rect(-400, TOP, RW + 800, FLOOR_Y - TOP); ctx.clip();
  if (wl.stripe) { ctx.fillStyle = wl.stripe; const st = wl.wide ? 48 : 36, sw = wl.wide ? 22 : 14; for (let x = -400; x < RW + 400; x += st) ctx.fillRect(x, TOP, sw, FLOOR_Y - TOP); }
  if (wl.sea) {
    // 심해: 위는 조금 밝고 아래로 갈수록 깊게 + 위에서 내려오는 빛줄기 + 물방울
    const g = ctx.createLinearGradient(0, CEIL_Y, 0, FLOOR_Y); g.addColorStop(0, '#2E5E80'); g.addColorStop(1, '#122338');
    ctx.fillStyle = g; ctx.fillRect(-400, CEIL_Y, RW + 800, FLOOR_Y - CEIL_Y);
    ctx.fillStyle = '#2E5E80'; ctx.fillRect(-400, TOP, RW + 800, CEIL_Y - TOP);
    ctx.fillStyle = 'rgba(180,225,255,0.05)';
    for (let x = -300; x < RW + 400; x += 170) { ctx.beginPath(); ctx.moveTo(x, CEIL_Y); ctx.lineTo(x + 60, CEIL_Y); ctx.lineTo(x + 170, FLOOR_Y); ctx.lineTo(x + 40, FLOOR_Y); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = 'rgba(200,235,255,0.28)'; ctx.lineWidth = 1.4;
    const Rb = rng('bubbles'); for (let i = 0; i < 70; i++) { ctx.beginPath(); ctx.arc(-400 + Rb() * (RW + 800), CEIL_Y + Rb() * (FLOOR_Y - CEIL_Y), 1.5 + Rb() * 4, 0, 7); ctx.stroke(); }
  }
  if (wl.milky) {
    // 은하수: 비스듬한 빛 띠 + 띠를 따라 촘촘한 별
    ctx.save(); ctx.translate(RW / 2, (CEIL_Y + FLOOR_Y) / 2); ctx.rotate(-0.5);
    for (const [w2, a] of [[260, 0.09], [170, 0.12], [90, 0.16]]) { const g = ctx.createLinearGradient(0, -w2, 0, w2); g.addColorStop(0, 'rgba(180,160,255,0)'); g.addColorStop(0.5, `rgba(214,200,255,${a})`); g.addColorStop(1, 'rgba(180,160,255,0)'); ctx.fillStyle = g; ctx.fillRect(-1600, -w2, 3200, w2 * 2); }
    const Rm = rng('milky'); ctx.fillStyle = 'rgba(255,248,230,0.85)';
    for (let i = 0; i < 520; i++) { const x = (Rm() - 0.5) * 3000, y = (Rm() + Rm() + Rm() - 1.5) * 120; ctx.globalAlpha = 0.3 + Rm() * 0.6; ctx.beginPath(); ctx.arc(x, y, 0.5 + Rm() * 1.2, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.restore();
  }
  if (wl.dot) { ctx.fillStyle = wl.dot; for (let y = -380, r = 0; y > TOP; y -= 30, r--) for (let x = -400 + (Math.abs(r) % 2) * 18; x < RW + 400; x += 36) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
    for (let y = -380, r = 0; y < FLOOR_Y; y += 30, r++) for (let x = -400 + (r % 2) * 18; x < RW + 400; x += 36) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); } }
  if (wl.check) { ctx.fillStyle = wl.check; ctx.globalAlpha = 0.6; for (let x = -400; x < RW + 400; x += 40) ctx.fillRect(x, TOP, 18, FLOOR_Y - TOP); for (let y = -400; y > TOP; y -= 40) ctx.fillRect(-400, y, RW + 800, 18); for (let y = -360; y < FLOOR_Y; y += 40) ctx.fillRect(-400, y, RW + 800, 18); ctx.globalAlpha = 1; }
  if (wl.lower) { ctx.fillStyle = wl.lower; ctx.fillRect(-400, FLOOR_Y - 150, RW + 800, 150); ctx.fillStyle = shade(wl.lower, 0.12); ctx.fillRect(-400, FLOOR_Y - 154, RW + 800, 8); }
  if (wl.stars) {
    ctx.fillStyle = 'rgba(255,244,200,0.8)';
    const R = rng('stars'), K = typeof wl.stars === 'number' ? wl.stars : 1; for (let i = 0; i < 90 * K; i++) { ctx.beginPath(); ctx.arc(-400 + R() * (RW + 800), -400 + R() * (FLOOR_Y + 380), 0.8 + R() * 1.4, 0, 7); ctx.fill(); }
    const R2 = rng('stars-top'); for (let i = 0; i < 200 * K; i++) { ctx.beginPath(); ctx.arc(-400 + R2() * (RW + 800), TOP + R2() * (-400 - TOP), 0.8 + R2() * 1.4, 0, 7); ctx.fill(); }
  }
  ctx.restore();
  // 바닥: 기본은 한 줄. 마루·타일·카펫은 아래쪽을 채움
  const ink = dark ? '#EDE6DD' : '#38343a';
  const fl = room.floor;
  const below = fl === 'wood' ? '#EBDBBE' : fl === 'tile' ? '#EEEAE3' : fl === 'carpet' ? mix(wl.c, '#C9B8A6', 0.35) : shade(wl.c, dark ? 0.06 : -0.03);
  ctx.fillStyle = below; ctx.fillRect(-400, FLOOR_Y, RW + 800, ROOM_H - FLOOR_Y + 400);
  if (fl === 'wood') { ctx.strokeStyle = shade('#EBDBBE', -0.08); ctx.lineWidth = 2; for (let y = FLOOR_Y + 22, r = 0; y < ROOM_H + 400; y += 22, r++) { ctx.beginPath(); ctx.moveTo(-400, y); ctx.lineTo(RW + 400, y); ctx.stroke(); for (let x = -400 + (r % 2) * 60; x < RW + 400; x += 120) { ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x, y); ctx.stroke(); } } }
  if (fl === 'tile') { ctx.strokeStyle = '#E0DAD0'; ctx.lineWidth = 1.5; for (let y = FLOOR_Y + 34; y < ROOM_H + 400; y += 34) { ctx.beginPath(); ctx.moveTo(-400, y); ctx.lineTo(RW + 400, y); ctx.stroke(); } for (let x = -400; x < RW + 400; x += 34) { ctx.beginPath(); ctx.moveTo(x, FLOOR_Y); ctx.lineTo(x, ROOM_H + 400); ctx.stroke(); } }
  // 벽과 바닥의 경계선은 연하게
  ctx.strokeStyle = dark ? 'rgba(237,230,221,0.35)' : 'rgba(56,52,58,0.28)'; ctx.lineCap = 'round';
  ctx.lineWidth = fl === 'thick' ? 5 : fl === 'thin' ? 1.6 : 2.4;
  ctx.beginPath(); ctx.moveTo(-400, FLOOR_Y); ctx.lineTo(RW + 400, FLOOR_Y); ctx.stroke();
  if (fl === 'thin' || fl === 'thick') ctx.fillStyle = 'transparent';
  // 천장 몰딩: 벽 색보다 살짝 밝은 띠 + 아래 연한 그림자 (축소했을 때만 보임)
  ctx.fillStyle = shade(wl.c, dark ? 0.1 : 0.05); ctx.fillRect(-400, CEIL_Y, RW + 800, 9);
  ctx.fillStyle = dark ? 'rgba(0,0,0,0.18)' : 'rgba(56,52,58,0.07)'; ctx.fillRect(-400, CEIL_Y + 9, RW + 800, 3);
}
// 상자 바깥 말랑 그림자(같은 색을 어둡게 해 아래로 살짝) + 상자 모양으로 자르기. 다음 그림은 상자 안에만 (restore는 부른 쪽)
export function roomBoxUnder(ctx, room, RW) {
  const b = roomBox(RW), wl = wallInfo(room.wall);
  ctx.fillStyle = shade(wl.c, -0.14); ctx.beginPath(); ctx.roundRect(b.x, b.y + 7, b.w, b.h, b.r); ctx.fill();
}
export function roomBoxClip(ctx, RW) { const b = roomBox(RW); ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, b.r); ctx.clip(); }

export function wallIsDark(id) { return id === 'night' || id === 'deepsea' || id === 'galaxy'; }
// 반짝이는 별 (매 프레임 위에 덧그림, 바탕 그림은 그대로 둔 채): 밤하늘, 은하수 (0.9.19)
export function drawWallTwinkle(ctx, room, RW, t) {
  const wl = wallInfo(room.wall); if (!wl.twinkle) return;
  const R = rng('twinkle' + wl.id), n = Math.round((RW + 200) / 9);
  for (let i = 0; i < n; i++) {
    const x = -100 + R() * (RW + 200), y = CEIL_Y + 10 + R() * (FLOOR_Y - CEIL_Y - 30), ph = R() * 6.28, sp = 700 + R() * 900, big = R() < 0.25;
    const a = Math.max(0, Math.sin(t / sp + ph));
    if (a < 0.05) continue;
    ctx.globalAlpha = a * 0.95; ctx.fillStyle = '#FFF6D6';
    if (big) {
      const k = 2.2 + a * 2.5; ctx.beginPath(); ctx.moveTo(x, y - k * 1.6); ctx.quadraticCurveTo(x, y, x + k * 1.6, y); ctx.quadraticCurveTo(x, y, x, y + k * 1.6); ctx.quadraticCurveTo(x, y, x - k * 1.6, y); ctx.quadraticCurveTo(x, y, x, y - k * 1.6); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(x, y, 1 + a * 1.1, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}
