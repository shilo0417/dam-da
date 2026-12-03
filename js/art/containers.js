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

// 안쪽 벽 경로(시계 방향, 입구 왼쪽에서 시작해 입구 오른쪽에서 끝남)
export function jarGeom(skin) {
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
function wobblyPolyPath(ctx, pts, seed, amp = 1.2) {
  const R = rng(seed); ctx.beginPath();
  pts.forEach(([x, y], i) => { const jx = x + (R() - 0.5) * amp, jy = y + (R() - 0.5) * amp; i ? ctx.lineTo(jx, jy) : ctx.moveTo(jx, jy); });
}

// 바깥 유리 테두리 (안쪽 경로를 조금 키움)
function outerPts(g, off = 7) {
  const [cx, cy] = g.center;
  return g.inner.map(([x, y]) => { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1; return [x + (dx / d) * off, y + (dy / d) * off]; });
}

// 병 뒷면 (내용물 아래에 그림)
export function drawJarBack(ctx, g, texture, opt = {}) {
  ctx.save();
  polyPath(ctx, g.inner);
  const tint = opt.dark ? 'rgba(180,200,230,0.10)' : texture === 'soft' ? 'rgba(214,234,243,0.5)' : 'rgba(205,228,240,0.32)';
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
  // 말랑: 테두리 선 없이 두꺼운 유리 띠와 둥근 반사광만
function drawJarFrontSoft(ctx, g, opt) {
  const glass = opt.dark ? 'rgba(190,215,240,0.28)' : 'rgba(178,212,230,0.55)';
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

// 바닥 그림자 안쪽
  ctx.restore();
}

// 병 앞면 (내용물 위에 그림): 반사광과 테두리
export function drawJarFront(ctx, g, texture, opt = {}) {
  ctx.save();
  const outer = outerPts(g, 6);
  const line = texture === 'line';
  // 유리 두께
  ctx.lineJoin = 'round';
  if (texture === 'soft') { drawJarFrontSoft(ctx, g, opt); ctx.restore(); return; }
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
  if (g.skin === 'mason') {
    ctx.beginPath(); ctx.moveTo(74, 200); ctx.lineTo(74, 420); ctx.stroke();
    ctx.lineWidth = line ? 2 : 4; ctx.beginPath(); ctx.moveTo(74, 445); ctx.lineTo(74, 470); ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.lineWidth = line ? 1.5 : 5; ctx.beginPath(); ctx.moveTo(290, 230); ctx.lineTo(290, 330); ctx.stroke(); ctx.globalAlpha = 1;
    // 목 둘레 홈
    ctx.strokeStyle = line ? INK : 'rgba(150,180,200,0.6)'; ctx.lineWidth = 1.6;
    for (const y of [100, 108]) { ctx.beginPath(); ctx.moveTo(82, y); ctx.lineTo(278, y); ctx.stroke(); }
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
  const glass = opt.dark ? 'rgba(190,215,240,0.28)' : 'rgba(178,212,230,0.55)';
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
export function drawJarShadow(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.beginPath(); ctx.ellipse(180, g.floor + 12, g.skin === 'mason' ? 140 : 120, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 뚜껑 (원점 = 뚜껑 중심)
export function drawLid(ctx, lid, texture, opt = {}) {
  const line = texture === 'line';
  ctx.save();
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
    for (let x = -w / 2 + 10; x < w / 2 - 6; x += 9) { ctx.globalAlpha = line ? 0.5 : 0.55; ctx.beginPath(); ctx.moveTo(x, -h / 2 + 6); ctx.lineTo(x, h / 2 - 6); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (line) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, 8) : ctx.rect(-w / 2, -h / 2, w, h); ctx.stroke(); }
    // 천 덮개 느낌 리본
    ctx.fillStyle = opt.ribbon || '#F7848E'; ctx.globalAlpha = 0.9;
    ctx.fillRect(-w / 2 - 2, -3, w + 4, 6); ctx.globalAlpha = 1;
  } else {
    const w = lid.w, h = lid.h;
    const base = '#C9925A';
    ctx.fillStyle = line ? mix('#FBF8F2', base, 0.5) : base;
    ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2 - 8, h / 2); ctx.lineTo(-w / 2 + 8, h / 2); ctx.closePath(); ctx.fill();
    if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); }
    const R = rng('cork');
    ctx.fillStyle = shade(base, -0.3);
    for (let i = 0; i < 28; i++) { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc((R() - 0.5) * (w - 14), (R() - 0.5) * (h - 8), 0.8 + R() * 1.6, 0, 6.28); ctx.fill(); }
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2 + 6, -h / 2 + 3, 8, h - 10);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------- 보드판 ----------
export function boardRect(hMul = 1) { return { x: 14, y: 70, w: W - 28, h: H * hMul - 100 }; }

export function drawBoard(ctx, skin, rect, texture, opt = {}) {
  const { x, y, w, h } = rect;
  const line = texture === 'line';
  const R = rng('board' + skin);
  ctx.save();
  // 테두리
  const frame = skin === 'cork' ? '#B98A5E' : skin === 'chalk' ? '#A9784E' : skin === 'grid' ? '#E9E4DA' : '#D8DCE0';
  ctx.fillStyle = frame;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 8, y - 8, w + 16, h + 16, 10) : ctx.rect(x - 8, y - 8, w + 16, h + 16); ctx.fill();
  const face = skin === 'cork' ? '#D7AE7E' : skin === 'chalk' ? '#3E6B55' : skin === 'grid' ? '#FCFBF7' : '#FAFBFC';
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
