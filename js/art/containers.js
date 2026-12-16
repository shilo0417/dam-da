// 유리병 3종과 보드판 4종을 코드로 그림. 월드 크기 360 × 600
import { rng, shade, mix } from '../util.js';

export const W = 360, H = 600;
let INK = '#38343a';
export function setContainerInk(dark) { INK = dark ? '#EDE6DD' : '#38343a'; }

function arcPts(cx, cy, r, a0, a1, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return pts;
}

// 병마다 '가득' 기준 개수(FILL)가 같게 들어가도록 안쪽 넓이를 맞춘 배율 (바닥 가운데 기준으로 키우거나 줄임)
// 원래 넓이: 메이슨 116.9k · 코르크 75.4k · 어항 82.0k → 모두 약 90k
// 메이슨 자는 옆으로 넓고 키는 낮게 (가로 0.9 · 세로 0.72), 나머지는 같은 비율
export const JAR_FIT = { mason: [0.9, 0.72], cork: [1.0, 1.0], bowl: [1.06, 1.06], aquarium: [1, 1], gacha: [1, 1] };
// 물이 차 있는 병 (어항, 수족관)
export const jarWater = skin => skin === 'bowl' || skin === 'aquarium';
const _geo = {};
export function jarGeom(skin) {
  if (_geo[skin]) return _geo[skin];
  const b = baseGeom(skin), [kx, ky] = JAR_FIT[skin] || [1, 1], k = Math.sqrt(kx * ky), px = 180, py = b.floor;
  const T = ([x, y]) => [px + (x - px) * kx, py + (y - py) * ky];
  const o = b.opening, l = b.lid;
  const [ox1, oy] = T([o.x1, o.y]), [ox2] = T([o.x2, o.y]);
  const g = {
    ...b, k, kx, ky, pivot: [px, py], base: b,
    inner: b.inner.map(T), opening: { x1: ox1, x2: ox2, y: oy },
    lid: l ? (() => { const [x, y] = T([l.x, l.y]); return { kind: l.kind, x, y, w: l.w * kx, h: l.h * ky }; })() : null,
    waterY: T([0, b.waterY])[1], center: T(b.center), spawnY: b.spawnY == null ? null : T([0, b.spawnY])[1], bottom: b.bottom,
  };
  return (_geo[skin] = g);
}
// 그림은 원래 크기로 그리고 배율만 씌움
function withFit(ctx, g, fn) {
  if (!g.base) return fn(g);
  ctx.save(); ctx.translate(g.pivot[0], g.pivot[1]); ctx.scale(g.kx, g.ky); ctx.translate(-g.pivot[0], -g.pivot[1]);
  fn(g.base); ctx.restore();
}
// 병 그림이 차지하는 영역 (미리보기·방에서 자를 때)
export function jarBounds(g) {
  const xs = g.inner.map(p => p[0]), ys = g.inner.map(p => p[1]);
  const top = Math.min(...ys, g.lid ? g.lid.y : 1e9);
  return { x: Math.min(...xs) - 16, y: top - 10, w: Math.max(...xs) - Math.min(...xs) + 32, h: (g.bottom || g.floor + 22) - (top - 10) };
}

// 안쪽 벽 경로(시계 방향, 입구 왼쪽에서 시작해 입구 오른쪽에서 끝남)
function baseGeom(skin) {
  if (skin === 'mason') {
    const L = 52, R = 308, T = 150, B = 560, cr = 46;
    const neckL = 86, neckR = 274, neckT = 92;
    const pts = [];
    pts.push([neckL, neckT], [neckL, 112]);
    pts.push(...arcPts(L + 40, 150, 40, -Math.PI * 0.62, -Math.PI, 6).map(([x, y]) => [x, y]));
    pts.push([L, B - cr]);
    pts.push(...arcPts(L + cr, B - cr, cr, Math.PI, Math.PI / 2, 8).slice(1));
    pts.push(...arcPts(R - cr, B - cr, cr, Math.PI / 2, 0, 8).slice(1));
    pts.push([R, 150]);
    pts.push(...arcPts(R - 40, 150, 40, 0, -Math.PI * 0.38, 6).slice(1));
    pts.push([neckR, 112], [neckR, neckT]);
    return { skin, inner: pts, opening: { x1: neckL, x2: neckR, y: neckT }, lid: { kind: 'mason', x: 76, y: 60, w: 208, h: 38 }, floor: B, waterY: 170, center: [180, 360], spawnY: 150 };
  }
  if (skin === 'cork') {
    const cx = 180, cy = 398, R = 150, nL = 150, nR = 210, nT = 168;
    const a = Math.asin((nR - cx) / R); // 목과 만나는 각
    const pts = [[nL, nT], [nL, cy - Math.cos(a) * R + 2]];
    pts.push(...arcPts(cx, cy, R, -Math.PI / 2 - a, -Math.PI / 2 - a - (Math.PI * 2 - 2 * a), 48).slice(1));
    pts.push([nR, nT]);
    return { skin, inner: pts, opening: { x1: nL, x2: nR, y: nT }, lid: { kind: 'cork', x: 146, y: 116, w: 68, h: 60 }, floor: cy + R, waterY: 300, center: [cx, cy], spawnY: 300 };
  }
  if (skin === 'aquarium') {
    // 수족관: 가로로 긴 네모 수조, 위는 열려 있음 (0.9.19)
    const L = 20, Rr = 340, T = 288, B = 560, cr = 14;
    const pts = [[L, T], [L, B - cr], ...arcPts(L + cr, B - cr, cr, Math.PI, Math.PI / 2, 5).slice(1), ...arcPts(Rr - cr, B - cr, cr, Math.PI / 2, 0, 5).slice(1), [Rr, T]];
    return { skin, inner: pts, opening: { x1: L, x2: Rr, y: T }, lid: null, floor: B, waterY: T + 14, center: [180, 424], spawnY: null, bottom: B + 26 };
  }
  if (skin === 'gacha') {
    // 캔디 뽑기 기계: 둥근 유리 통 + 빨간 뚜껑 + 아래 받침 (0.9.19)
    const cx = 180, cy = 262, R = 168, half = 44;
    const a = Math.asin(half / R), topY = cy - Math.cos(a) * R;
    const pts = [[cx - half, topY - 4], ...arcPts(cx, cy, R, -Math.PI / 2 - a, -Math.PI / 2 - a - (Math.PI * 2 - 2 * a), 52), [cx + half, topY - 4]];
    return { skin, inner: pts, opening: { x1: cx - half, x2: cx + half, y: topY - 4 }, lid: { kind: 'gacha', x: cx - 58, y: topY - 40, w: 116, h: 42 }, floor: cy + R, waterY: 300, center: [cx, cy], spawnY: topY + 40, bottom: 580 };
  }
  // bowl 어항
  const cx = 180, cy = 382, R = 168, half = 112;
  const a = Math.asin(half / R);
  const topY = cy - Math.cos(a) * R;
  const pts = arcPts(cx, cy, R, -Math.PI / 2 - a, -Math.PI / 2 - a - (Math.PI * 2 - 2 * a), 56);
  return { skin, inner: pts, opening: { x1: cx - half, x2: cx + half, y: topY }, lid: null, floor: cy + R, waterY: topY + 26, center: [cx, cy], spawnY: null };
}

export function pointInPoly(x, y, pts) {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}

function polyPath(ctx, pts, close = true) {
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (close) ctx.closePath();
}
// 손그림 선: 긴 직선도 잘게 나눠 부드럽게 흔들리게 (자로 그은 듯한 일직선을 피함)
export function wobblyPolyPath(ctx, pts, seed, amp = 1.2, close = false) {
  const R = rng(seed); const f1 = 0.035 + R() * 0.02, f2 = 0.09 + R() * 0.04, p1 = R() * 6, p2 = R() * 6;
  let dist = 0; ctx.beginPath();
  const P = close ? pts.concat([pts[0]]) : pts;
  for (let i = 0; i < P.length; i++) {
    const [x, y] = P[i];
    if (i === 0) { ctx.moveTo(x, y); continue; }
    const [x0, y0] = P[i - 1], len = Math.hypot(x - x0, y - y0), n = Math.max(1, Math.round(len / 12));
    const nx = -(y - y0) / (len || 1), ny = (x - x0) / (len || 1);
    for (let k = 1; k <= n; k++) {
      const t = k / n, d = dist + len * t;
      const w = (Math.sin(d * f1 + p1) * 0.7 + Math.sin(d * f2 + p2) * 0.3) * amp * (k === n && i === P.length - 1 && !close ? 0.3 : 1);
      ctx.lineTo(x0 + (x - x0) * t + nx * w, y0 + (y - y0) * t + ny * w);
    }
    dist += len;
  }
  if (close) ctx.closePath();
}
export function rrPts(x, y, w, h, r) {
  const pts = [], seg = 4;
  const corner = (cx, cy, a0) => { for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  corner(x + w - r, y + r, -Math.PI / 2); corner(x + w - r, y + h - r, 0); corner(x + r, y + h - r, Math.PI / 2); corner(x + r, y + r, Math.PI);
  return pts;
}
export function wobblyLine(ctx, x1, y1, x2, y2, seed, amp = 1.2) { wobblyPolyPath(ctx, [[x1, y1], [x2, y2]], seed, amp); }

// 바깥 유리 테두리 (안쪽 경로를 조금 키움)
function outerPts(g, off = 7) {
  const [cx, cy] = g.center;
  return g.inner.map(([x, y]) => { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1; return [x + (dx / d) * off, y + (dy / d) * off]; });
}

// 병 뒷면 (내용물 아래에 그림)
export function drawJarBack(ctx, gg, ...rest) { withFit(ctx, gg, g => _drawJarBack(ctx, g, ...rest)); }
function _drawJarBack(ctx, g, texture, opt = {}) {
  ctx.save();
  if (g.skin === 'gacha') gachaBase(ctx, g, texture, opt);
  polyPath(ctx, g.inner);
  const tint = opt.dark ? 'rgba(180,200,230,0.10)' : texture === 'soft' ? 'rgba(214,234,243,0.26)' : 'rgba(205,228,240,0.32)';
  ctx.fillStyle = tint; ctx.fill();
  if (opt.water) {
    ctx.save(); polyPath(ctx, g.inner); ctx.clip();
    const grd = ctx.createLinearGradient(0, g.waterY, 0, g.floor);
    grd.addColorStop(0, opt.dark ? 'rgba(110,150,200,0.22)' : 'rgba(150,200,235,0.38)');
    grd.addColorStop(1, opt.dark ? 'rgba(80,120,180,0.30)' : 'rgba(120,180,225,0.45)');
    ctx.fillStyle = grd; ctx.fillRect(0, g.waterY + 2, W, H);
    // 물결
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 6) { const y = g.waterY + Math.sin(x / 18 + (opt.t || 0) * 1.5) * 2.2; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.restore();
  }
  if (g.skin === 'aquarium') aquaDecor(ctx, g, texture, opt);
  ctx.restore();
}

// 수족관 바닥 모래와 수초 (물 뒤)
const GACHA_RED = '#EE7480';
function aquaDecor(ctx, g, texture, opt) {
  ctx.save(); polyPath(ctx, g.inner); ctx.clip();
  const line = texture === 'line', t = opt.t || 0;
  ctx.fillStyle = opt.dark ? 'rgba(200,180,140,0.35)' : 'rgba(236,214,168,0.9)';
  ctx.beginPath(); ctx.moveTo(0, 560);
  for (let x = 0; x <= W; x += 10) ctx.lineTo(x, 538 + Math.sin(x / 40) * 5);
  ctx.lineTo(W, 570); ctx.lineTo(0, 570); ctx.closePath(); ctx.fill();
  if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke(); }
  ctx.lineCap = 'round';
  for (const [x, hgt, c, ph] of [[52, 110, '#7CC79A', 0], [76, 76, '#97D6A8', 1.3], [300, 96, '#7CC79A', 2.1], [318, 64, '#A8DDB6', 0.6]]) {
    ctx.strokeStyle = opt.dark ? shade(c, -0.25) : c; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x, 548);
    for (let k = 1; k <= 8; k++) { const y = 548 - hgt * k / 8; ctx.lineTo(x + Math.sin(k * 0.9 + ph + t * 0.8) * 6 * k / 8, y); }
    ctx.stroke();
  }
  ctx.fillStyle = opt.dark ? '#7C7F8E' : '#C9C4BA';
  ctx.beginPath(); ctx.ellipse(250, 548, 26, 13, 0, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.ellipse(120, 550, 16, 9, 0, Math.PI, 0); ctx.fill();
  ctx.restore();
}
// 수족관 틀 (위 테두리 + 아래 받침)
function aquaFrame(ctx, g, texture, opt) {
  const c = opt.dark ? '#8C7A68' : '#CDAA84', line = texture === 'line';
  ctx.fillStyle = shade(c, -0.12); ctx.beginPath(); ctx.roundRect(10, 563, 340, 24, 6); ctx.fill();
  ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(10, 558, 340, 22, 6); ctx.fill();
  ctx.beginPath(); ctx.roundRect(12, 280, 336, 10, 5); ctx.fill();
  if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(10, 558, 340, 22, 6); ctx.roundRect(12, 280, 336, 10, 5); ctx.stroke(); }
}
// 뽑기 기계 받침 (유리 통 아래)
function gachaBase(ctx, g, texture, opt) {
  const red = opt.dark ? shade(GACHA_RED, -0.15) : GACHA_RED, line = texture === 'line';
  const body = () => { ctx.beginPath(); ctx.moveTo(96, 418); ctx.lineTo(264, 418); ctx.quadraticCurveTo(272, 418, 274, 428); ctx.lineTo(290, 566); ctx.quadraticCurveTo(291, 578, 278, 578); ctx.lineTo(82, 578); ctx.quadraticCurveTo(69, 578, 70, 566); ctx.lineTo(86, 428); ctx.quadraticCurveTo(88, 418, 96, 418); ctx.closePath(); };
  ctx.save(); ctx.translate(0, 6); body(); ctx.fillStyle = shade(red, -0.14); ctx.fill(); ctx.restore();
  body(); ctx.fillStyle = red; ctx.fill(); if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke(); }
  ctx.fillStyle = '#F4EFE6'; ctx.beginPath(); ctx.arc(180, 478, 25, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#DCD5C8'; ctx.beginPath(); ctx.roundRect(174, 456, 12, 44, 6); ctx.fill();
  ctx.fillStyle = shade(red, -0.3); ctx.beginPath(); ctx.roundRect(150, 528, 60, 30, 8); ctx.fill();
  ctx.fillStyle = shade(red, -0.45); ctx.beginPath(); ctx.roundRect(156, 540, 48, 14, 5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.roundRect(96, 430, 10, 110, 5); ctx.fill();
  if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(180, 478, 25, 0, 6.29); ctx.stroke(); }
  ctx.fillStyle = shade(red, -0.08); ctx.beginPath(); ctx.ellipse(180, 422, 92, 12, 0, 0, 6.29); ctx.fill();
}

// 병 앞면 (내용물 위에 그림): 반사광과 테두리
export function drawJarFront(ctx, gg, ...rest) { withFit(ctx, gg, g => _drawJarFront(ctx, g, ...rest)); }
function _drawJarFront(ctx, g, texture, opt = {}) {
  ctx.save();
  const outer = outerPts(g, 6);
  const line = texture === 'line';
  // 유리 두께
  ctx.lineJoin = 'round';
  if (texture === 'soft') { drawJarFrontSoft(ctx, g, opt); if (g.skin === 'aquarium') aquaFrame(ctx, g, texture, opt); ctx.restore(); return; }
  if (line) {
    wobblyPolyPath(ctx, outer, 'jar-o' + (opt.variant || 0), 1.6); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
    wobblyPolyPath(ctx, g.inner, 'jar-i' + (opt.variant || 0), 1.4); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.6; ctx.stroke(); ctx.globalAlpha = 1;
  } else {
    polyPath(ctx, outer, false); ctx.strokeStyle = opt.dark ? 'rgba(200,220,240,0.55)' : 'rgba(150,180,200,0.75)';
    ctx.lineWidth = texture === 'marker' ? 4 : 3; ctx.stroke();
    polyPath(ctx, g.inner, false); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  // 반사광 (흰 줄)
  ctx.lineCap = 'round';
  const [cx, cy] = g.center;
  ctx.strokeStyle = line ? 'rgba(56,52,58,0.55)' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = line ? 2 : texture === 'marker' ? 9 : 7;
  if (g.skin === 'aquarium') {
    ctx.beginPath(); ctx.moveTo(36, 320); ctx.lineTo(36, 470); ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(324, 360); ctx.lineTo(324, 420); ctx.stroke(); ctx.globalAlpha = 1;
    aquaFrame(ctx, g, texture, opt);
  } else if (g.skin === 'mason') {
    const L = (a, b, c, d, k) => { if (line) wobblyLine(ctx, a, b, c, d, 'hl' + k + (opt.variant || 0), 1.4); else { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); } ctx.stroke(); };
    L(74, 200, 74, 420, 1);
    ctx.lineWidth = line ? 2 : 4; L(74, 445, 74, 470, 2);
    ctx.globalAlpha = 0.5; ctx.lineWidth = line ? 1.5 : 5; L(290, 230, 290, 330, 3); ctx.globalAlpha = 1;
    // 목 둘레 홈
    ctx.strokeStyle = line ? INK : 'rgba(150,180,200,0.6)'; ctx.lineWidth = 1.6;
    for (const y of [100, 108]) { if (line) wobblyLine(ctx, 82, y, 278, y, 'neck' + y + (opt.variant || 0), 1.2); else { ctx.beginPath(); ctx.moveTo(82, y); ctx.lineTo(278, y); } ctx.stroke(); }
  } else {
    const R = g.skin === 'cork' ? 150 : 168;
    ctx.beginPath(); ctx.arc(cx, cy, R - 22, Math.PI * 1.08, Math.PI * 1.38); ctx.stroke();
    ctx.lineWidth = line ? 2 : 4; ctx.beginPath(); ctx.arc(cx, cy, R - 22, Math.PI * 1.43, Math.PI * 1.48); ctx.stroke();
    ctx.globalAlpha = 0.45; ctx.lineWidth = line ? 1.5 : 5; ctx.beginPath(); ctx.arc(cx, cy, R - 26, Math.PI * 0.05, Math.PI * 0.22); ctx.stroke(); ctx.globalAlpha = 1;
    if (g.skin === 'bowl') {
      // 입구 테두리
      const { x1, x2, y } = g.opening;
      ctx.strokeStyle = line ? INK : opt.dark ? 'rgba(200,220,240,0.7)' : 'rgba(150,180,200,0.85)'; ctx.lineWidth = line ? 2.2 : 3;
      ctx.beginPath(); ctx.ellipse(180, y, (x2 - x1) / 2 + 8, 10, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}

// 말랑: 테두리 선 없이 두꺼운 유리 띠와 둥근 반사광만
function drawJarFrontSoft(ctx, g, opt) {
  const glass = opt.dark ? 'rgba(190,215,240,0.36)' : 'rgba(160,198,222,0.62)';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  polyPath(ctx, outerPts(g, 4), false); ctx.strokeStyle = glass; ctx.lineWidth = 9; ctx.stroke();
  const [cx, cy] = g.center;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  if (g.skin === 'mason') {
    ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(76, 205); ctx.lineTo(76, 380); ctx.stroke();
    ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(76, 410); ctx.lineTo(76, 418); ctx.stroke();
    ctx.globalAlpha = 0.6; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(288, 240); ctx.lineTo(288, 300); ctx.stroke(); ctx.globalAlpha = 1;
    // 목 띠
    ctx.fillStyle = glass; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(80, 96, 200, 16, 8) : ctx.rect(80, 96, 200, 16); ctx.fill();
  } else if (g.skin === 'aquarium') {
    ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(38, 318); ctx.lineTo(38, 460); ctx.stroke();
    ctx.globalAlpha = 0.6; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(322, 360); ctx.lineTo(322, 420); ctx.stroke(); ctx.globalAlpha = 1;
  } else {
    const R = g.skin === 'cork' ? 150 : 168;
    ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(cx, cy, R - 24, Math.PI * 1.1, Math.PI * 1.34); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R - 24, Math.PI * 1.41, Math.PI * 1.43); ctx.stroke();
    ctx.globalAlpha = 0.55; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, cy, R - 28, Math.PI * 0.08, Math.PI * 0.2); ctx.stroke(); ctx.globalAlpha = 1;
    if (g.skin === 'bowl') {
      const { x1, x2, y } = g.opening;
      ctx.strokeStyle = glass; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.ellipse(180, y, (x2 - x1) / 2 + 6, 9, 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      // 코르크병 목 띠
      const { x1, x2, y } = g.opening;
      ctx.fillStyle = glass; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x1 - 8, y + 6, x2 - x1 + 16, 13, 6.5) : ctx.rect(x1 - 8, y + 6, x2 - x1 + 16, 13); ctx.fill();
    }
  }
}

// 바닥 그림자
export function drawJarShadow(ctx, gg, ...rest) { withFit(ctx, gg, g => _drawJarShadow(ctx, g, ...rest)); }
function _drawJarShadow(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.beginPath(); ctx.ellipse(180, (g.bottom ? g.bottom - 8 : g.floor) + 12, g.skin === 'mason' ? 140 : g.skin === 'aquarium' ? 178 : 120, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 뚜껑 (원점 = 뚜껑 중심)
export function drawLid(ctx, lid, texture, opt = {}) {
  const line = texture === 'line';
  ctx.save();
  if (lid.kind === 'gacha') {
    // 빨간 둥근 뚜껑 + 꼭지
    const w = lid.w, h = lid.h, red = opt.dark ? shade(GACHA_RED, -0.15) : GACHA_RED;
    const dome = () => { ctx.beginPath(); ctx.moveTo(-w / 2, h / 2); ctx.quadraticCurveTo(-w / 2, -h / 2, 0, -h / 2); ctx.quadraticCurveTo(w / 2, -h / 2, w / 2, h / 2); ctx.closePath(); };
    ctx.save(); ctx.translate(0, 4); dome(); ctx.fillStyle = shade(red, -0.14); ctx.fill(); ctx.restore();
    dome(); ctx.fillStyle = red; ctx.fill();
    ctx.beginPath(); ctx.arc(0, -h / 2 - 4, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(-w * 0.22, -h * 0.05, w * 0.1, 4, -0.5, 0, 6.29); ctx.fill();
    if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 2; dome(); ctx.stroke(); }
    ctx.restore(); return;
  }
  if (texture === 'soft') {
    const w = lid.w, h = lid.h;
    if (lid.kind === 'mason') {
      ctx.fillStyle = '#F2CF6E';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, 12) : ctx.rect(-w / 2, -h / 2, w, h); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2 + 12, -h / 2 + 6, w * 0.28, 6, 3) : ctx.rect(-w / 2 + 12, -h / 2 + 6, w * 0.28, 6); ctx.fill();
      ctx.fillStyle = opt.ribbon || '#FFB5C1'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2 - 3, 2, w + 6, 9, 4.5) : ctx.rect(-w / 2 - 3, 2, w + 6, 9); ctx.fill();
    } else {
      ctx.fillStyle = '#D9A574';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, 14) : ctx.rect(-w / 2, -h / 2, w, h); ctx.fill();
      const R = rng('cork'); ctx.fillStyle = '#C58F5E';
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse((R() - 0.5) * (w - 20), (R() - 0.5) * (h - 18), 2.5 + R() * 2, 2 + R() * 1.5, R() * 3, 0, 6.28); ctx.fill(); }
    }
    ctx.restore(); return;
  }
  if (lid.kind === 'mason') {
    const w = lid.w, h = lid.h;
    const base = '#E8C77A';
    ctx.fillStyle = line ? mix('#FBF8F2', base, 0.5) : base;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, 8) : ctx.rect(-w / 2, -h / 2, w, h); ctx.fill();
    if (!line) {
      const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.strokeStyle = line ? INK : shade(base, -0.3); ctx.lineWidth = line ? 2.2 : 1.2;
    if (line) {
      // 손그림: 결은 몇 줄만, 테두리도 흔들리게
      ctx.lineWidth = 1.6;
      for (let x = -w / 2 + 22, k = 0; x < w / 2 - 14; x += 26, k++) { ctx.globalAlpha = 0.45; wobblyLine(ctx, x, -h / 2 + 7, x + 1, h / 2 - 7, 'lid' + k, 0.9); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.lineWidth = 2.2;
      wobblyPolyPath(ctx, rrPts(-w / 2, -h / 2, w, h, 9), 'lido', 1.1, true); ctx.stroke();
    } else {
      for (let x = -w / 2 + 10; x < w / 2 - 6; x += 9) { ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(x, -h / 2 + 6); ctx.lineTo(x, h / 2 - 6); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    // 천 덮개 느낌 리본
    ctx.fillStyle = opt.ribbon || '#F7848E'; ctx.globalAlpha = 0.9;
    ctx.fillRect(-w / 2 - 2, -3, w + 4, 6); ctx.globalAlpha = 1;
  } else {
    const w = lid.w, h = lid.h;
    const base = '#C9925A';
    ctx.fillStyle = line ? mix('#FBF8F2', base, 0.5) : base;
    ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2 - 8, h / 2); ctx.lineTo(-w / 2 + 8, h / 2); ctx.closePath(); ctx.fill();
    if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 2; wobblyPolyPath(ctx, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2 - 8, h / 2], [-w / 2 + 8, h / 2]], 'cork-o', 1, true); ctx.stroke(); }
    const R = rng('cork');
    ctx.fillStyle = shade(base, -0.3);
    for (let i = 0; i < 28; i++) { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc((R() - 0.5) * (w - 14), (R() - 0.5) * (h - 8), 0.8 + R() * 1.6, 0, 6.28); ctx.fill(); }
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2 + 6, -h / 2 + 3, 8, h - 10);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------- 보드판 ----------
// 보드판 크기: 세로(hMul)·가로(wMul) 배율. 가로가 화면보다 넓으면 화면이 그만큼 작게 맞춰지고, 손가락으로 확대해서 봄
// 세로 배율 범위: 최소는 예전(1)의 판 높이보다 1/3 짧게(가로로 긴 판도 되게), 최대도 4 → 2.7로 줄임
export const BOARD_H_MIN = 0.72, BOARD_H_MAX = 2.7;
export function boardRect(hMul = 1, wMul = 1) {
  const w = (W - 28) * wMul;
  return { x: wMul >= 1 ? 14 : (W - w) / 2, y: 64, w, h: H * hMul - 84 };
}
export function boardContentW(wMul = 1) { return Math.max(W, 28 + (W - 28) * wMul); }

export function drawBoard(ctx, skin, rect, texture, opt = {}) {
  const { x, y, w, h } = rect;
  const line = texture === 'line';
  const R = rng('board' + skin);
  ctx.save();
  // 테두리
  const frame = skin === 'cork' ? '#B98A5E' : skin === 'chalk' ? '#A9784E' : skin === 'grid' ? '#E9E4DA' : skin === 'space' ? '#4A4F78' : '#D8DCE0';
  ctx.fillStyle = frame;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 8, y - 8, w + 16, h + 16, 10) : ctx.rect(x - 8, y - 8, w + 16, h + 16); ctx.fill();
  const face = skin === 'cork' ? '#D7AE7E' : skin === 'chalk' ? '#3E6B55' : skin === 'grid' ? '#FCFBF7' : skin === 'space' ? '#23264A' : '#FAFBFC';
  ctx.fillStyle = face; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (skin === 'cork') {
    for (let i = 0; i < w * h / 55; i++) {
      ctx.fillStyle = R() > 0.5 ? 'rgba(120,80,40,0.25)' : 'rgba(255,240,210,0.35)';
      ctx.beginPath(); ctx.arc(x + R() * w, y + R() * h, 0.6 + R() * 1.8, 0, 6.28); ctx.fill();
    }
  } else if (skin === 'chalk') {
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.03 + R() * 0.05})`; ctx.lineWidth = 8 + R() * 30;
      ctx.beginPath(); const sx = x + R() * w, sy = y + R() * h; ctx.moveTo(sx, sy); ctx.lineTo(sx + (R() - 0.5) * 160, sy + (R() - 0.5) * 40); ctx.stroke();
    }
    // 분필 받침
  } else if (skin === 'white') {
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(150,160,175,${0.04 + R() * 0.05})`; ctx.lineWidth = 14 + R() * 20; ctx.lineCap = 'round';
      ctx.beginPath(); const sx = x + R() * w, sy = y + R() * h; ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 50, sy - 20, sx + (R() - 0.3) * 140, sy + 10); ctx.stroke();
    }
  } else if (skin === 'space') {
    // 우주: 은은한 성운 + 작은 별 + 행성 하나 (0.9.19)
    for (const [cxk, cyk, rk, c] of [[0.25, 0.3, 0.5, 'rgba(150,110,210,0.22)'], [0.8, 0.7, 0.55, 'rgba(90,150,220,0.18)'], [0.55, 0.12, 0.3, 'rgba(230,140,190,0.14)']]) {
      const gx = x + w * cxk, gy = y + h * cyk, rr = Math.max(w, 200) * rk, gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, rr);
      gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
    }
    for (let i = 0; i < w * h / 900; i++) { ctx.fillStyle = `rgba(255,248,220,${0.35 + R() * 0.55})`; ctx.beginPath(); ctx.arc(x + R() * w, y + R() * h, 0.5 + R() * 1.3, 0, 6.28); ctx.fill(); }
    const px = x + w * 0.8, py = y + 46;
    ctx.fillStyle = '#F2B88E'; ctx.beginPath(); ctx.arc(px, py, 16, 0, 6.28); ctx.fill();
    ctx.strokeStyle = 'rgba(250,219,112,0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(px, py, 28, 7, -0.35, 0, 6.28); ctx.stroke();
  } else if (skin === 'grid') {
    ctx.strokeStyle = 'rgba(120,140,160,0.18)'; ctx.lineWidth = 1;
    for (let gx = x; gx < x + w; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke(); }
    for (let gy = y; gy < y + h; gy += 16) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }
  }
  if (opt.bgImg) {
    const im = opt.bgImg, sc = Math.max(w / im.width, h / im.height);
    ctx.globalAlpha = opt.bgOp ?? 0.35; ctx.drawImage(im, x + (w - im.width * sc) / 2, y + (h - im.height * sc) / 2, im.width * sc, im.height * sc); ctx.globalAlpha = 1;
  }
  ctx.restore();
  // 안쪽 그림자
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 2.4; wobblyPolyPath(ctx, [[x - 8, y - 8], [x + w + 8, y - 8], [x + w + 8, y + h + 8], [x - 8, y + h + 8], [x - 8, y - 8]], 'bf' + (opt.variant || 0), 2); ctx.stroke(); }
  if (skin === 'chalk' || skin === 'white') {
    // 받침대
    ctx.fillStyle = shade(frame, -0.1); ctx.fillRect(x + w * 0.15, y + h + 4, w * 0.7, 7);
    ctx.fillStyle = skin === 'chalk' ? '#F5F0E6' : '#F7848E'; ctx.fillRect(x + w * 0.62, y + h + 1, 22, 5);
    ctx.fillStyle = skin === 'chalk' ? '#F3D36B' : '#86A9E8'; ctx.fillRect(x + w * 0.7, y + h + 1, 18, 5);
  }
  ctx.restore();
}

// 압정·자석
export function drawPin(ctx, skin, color = '#F7848E', texture) {
  ctx.save();
  if (skin === 'white' || skin === 'chalk') {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-2, -2, 2, 0, 6.28); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(2.5, 3, 5, 3, 0.5, 0, 6.28); ctx.fill();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, 6.28); ctx.fill();
    ctx.fillStyle = shade(color, -0.25); ctx.beginPath(); ctx.arc(0, 0, 3, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-1.8, -1.8, 1.6, 0, 6.28); ctx.fill();
  }
  if (texture === 'line') { ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, 6.28); ctx.stroke(); }
  ctx.restore();
}
// 포스트잇용 테이프
export function drawTape(ctx, w = 30) {
  ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.beginPath(); ctx.moveTo(-w / 2, -6); ctx.lineTo(w / 2, -7); ctx.lineTo(w / 2 + 1, 6); ctx.lineTo(-w / 2 - 1, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
