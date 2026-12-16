// 요소(종이 별·구슬·사탕·물고기·포스트잇)를 코드로 그립니다.
// 구조: 모양(색 바꿈) + 질감 스킨 + 선 디테일 + 얹는 것(표정·글씨·이미지)
import { rng, shade, mix, luminance, cut, chars, cutTitle } from '../util.js';
import { colorHex, KINDS, skinOf, JAR_R_MUL } from '../palette.js';

import { BASE_R } from '../config.js';
export { BASE_R }; // '보통' 크기 반지름 (월드 단위). config.js에서 FILL에 맞춰 정해짐
let INK = '#38343a';
// 마음 위에 올라가는 눈·글씨는 화면 모드가 아니라 마음 색으로 정함 (밝은 색 위엔 늘 진한 색)
const ON_LIGHT = '#38343a', ON_DARK = '#F4EFE8';
const inkOn = base => base && luminance(base) < 0.45 ? ON_DARK : ON_LIGHT;
export function setInkDark(dark) { INK = dark ? '#EDE6DD' : '#38343a'; }

// ---------- 모양 경로 ----------
function wobbleR(r, a, rnd, amp) {
  return r * (1 + amp * (Math.sin(a * 3 + rnd.p1) * 0.5 + Math.sin(a * 5 + rnd.p2) * 0.3 + Math.sin(a * 2 + rnd.p3) * 0.4));
}
function seedObj(seed) { const R = rng(seed); return { R, p1: R() * 6.28, p2: R() * 6.28, p3: R() * 6.28 }; }

export function blob(ctx, r, s, amp) {
  ctx.beginPath();
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const rr = wobbleR(r, a, s, amp);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}

// 말랑한 별: 꼭짓점 길이·각도가 조금씩 다르고, 끝과 안쪽이 모두 둥글다
export function starPts(r, s, amp) {
  const pts = [];
  const irr = amp > 0.01 ? 1 : 0.3;
  const rot = -Math.PI / 2 + (s.R() - 0.5) * 0.12 * irr;
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5 + (s.R() - 0.5) * 0.16 * irr;
    if (i % 2) { const rr = r * 0.72 * (1 + (s.R() - 0.5) * 0.12 * irr); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    else {
      const rr = r * 1.2 * (1 + (s.R() - 0.5) * 0.1 * irr), sp = 0.13, sh = 0.9;
      pts.push([Math.cos(a - sp) * rr * sh, Math.sin(a - sp) * rr * sh], [Math.cos(a + sp) * rr * sh, Math.sin(a + sp) * rr * sh]);
    }
  }
  return pts;
}
function chaikin(pts, n) {
  let P = pts;
  for (let k = 0; k < n; k++) {
    const Q = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    P = Q;
  }
  return P;
}
// 빈자리 표시: 종이 별 모양 실루엣의 점 목록 (매끈하게 다듬은 것). 가운데 맞춤은 그리는 쪽에서 테두리 상자 기준으로
export function starOutline(r, seed = 'empty-star') { return chaikin(starPts(r, seedObj(seed), 0.03), 4); }
function starPath(ctx, pts) {
  const P = pts._smooth || (pts._smooth = chaikin(pts, 4));
  ctx.beginPath();
  P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function fishBody(ctx, r, s, amp) {
  const rx = r * 0.82, ry = r * 0.56, cx = -r * 0.12;
  ctx.beginPath();
  const N = 36;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const w = 1 + amp * Math.sin(a * 3 + s.p1) * 0.6;
    const x = cx + Math.cos(a) * rx * w, y = Math.sin(a) * ry * w * (Math.cos(a) > 0 ? 0.92 : 1);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
function fishTail(ctx, r, t = 0) {
  const bx = r * 0.62, sw = Math.sin(t) * r * 0.08;
  ctx.beginPath();
  ctx.moveTo(bx, 0);
  ctx.quadraticCurveTo(bx + r * 0.25, -r * 0.1, bx + r * 0.42 + sw, -r * 0.44);
  ctx.quadraticCurveTo(bx + r * 0.3 + sw * 0.5, 0, bx + r * 0.42 + sw, r * 0.44);
  ctx.quadraticCurveTo(bx + r * 0.25, r * 0.1, bx, 0);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, rad) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function postitPath(ctx, r, s, amp) {
  const w = r * 1.9, hh = r * 1.9;
  ctx.beginPath();
  const x0 = -w / 2, y0 = -hh / 2;
  const j = () => (s.R() - 0.5) * amp * r * 0.6;
  ctx.moveTo(x0 + j(), y0 + j());
  ctx.lineTo(x0 + w + j(), y0 + j());
  ctx.lineTo(x0 + w + j(), y0 + hh * 0.82);
  ctx.quadraticCurveTo(x0 + w - r * 0.05, y0 + hh * 0.96, x0 + w - r * 0.3, y0 + hh + j() * 0.3);
  ctx.lineTo(x0 + j(), y0 + hh + j());
  ctx.closePath();
}

// 모양의 바깥 경로 (질감·클립 공용)
export function shapePath(ctx, kind, r, s, amp) {
  if (s.skin && SKIN_PATH[s.skin]) return SKIN_PATH[s.skin](ctx, r, s, amp);
  switch (kind) {
    case 'star': starPath(ctx, s.starPts || (s.starPts = starPts(r, s, amp * 0.5))); break;
    case 'marble': blob(ctx, r * 0.92, s, amp * 0.6); break;
    case 'candy': blob(ctx, r * 0.66, s, amp * 0.5); break;
    case 'fish': fishBody(ctx, r, s, amp); break;
    case 'postit': if (s.soft) { const w = r * 1.9; roundRect(ctx, -w / 2 + Math.sin(s.p1) * r * 0.03, -w / 2 + Math.sin(s.p2) * r * 0.03, w, w, r * 0.16); } else postitPath(ctx, r, s, amp); break;
  }
}

// ---------- 질감 ----------
// 수채: 실제 물감 얼룩 이미지(흑백 → 투명도) 12장을 요소 모양 안에 입혀 진짜 번진 느낌을 냄. 불러오기 전에는 코드로 흉내
// 크레파스도 실제 문지른 덩어리 6장. 둘 다 흰색+투명도만 담은 작은 이미지(합쳐서 약 210KB)
const WATER_TEX = [], CRAYON_TEX = [];
export function loadTextures(onReady) {
  const sets = [[WATER_TEX, 'water', 12], [CRAYON_TEX, 'crayon', 6]];
  let left = 18;
  for (const [arr, dir, n] of sets) for (let i = 0; i < n; i++) {
    const im = new Image();
    im.onload = () => { arr[i] = im; if (--left === 0) onReady && onReady(); };
    im.onerror = () => { if (--left === 0) onReady && onReady(); };
    im.src = `tex/${dir}/${i}.png`;
  }
}
const tintCache = new Map();
function tinted(i, color, set = WATER_TEX) {
  const key = (set === WATER_TEX ? 'w' : 'c') + i + color; let c = tintCache.get(key);
  if (c) return c;
  const im = set[i]; c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  if (tintCache.size > 120) tintCache.clear();
  tintCache.set(key, c); return c;
}
function crayonTex(ctx, kind, r, s, base, amp) {
  if (CRAYON_TEX.filter(Boolean).length < 6) return false;
  const i = Math.floor(s.R() * 6), a = (s.R() - 0.5) * 0.6, dark = shade(base, -0.1);
  // 바탕: 밝게 한 겹 (크레파스가 덜 묻은 틈으로 비침)
  ctx.save(); shapePath(ctx, kind, r * 0.97, s, amp); ctx.clip();
  ctx.fillStyle = mix(base, '#ffffff', 0.38); ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  ctx.rotate(a); ctx.drawImage(tinted(i, base, CRAYON_TEX), -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
  ctx.rotate(0.5); ctx.globalAlpha = 0.45; ctx.drawImage(tinted((i + 3) % 6, dark, CRAYON_TEX), -r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
  ctx.restore();
  // 가장자리: 살짝 넘치게 거칠게
  ctx.save(); shapePath(ctx, kind, r * 1.05, s, amp); ctx.clip();
  shapePath(ctx, kind, r * 0.93, s, amp); ctx.rect(r * 3, -r * 3, -r * 6, r * 6); ctx.clip('evenodd');
  ctx.globalAlpha = 0.7; ctx.rotate(a); ctx.drawImage(tinted(i, dark, CRAYON_TEX), -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
  ctx.restore(); ctx.globalAlpha = 1;
  return true;
}
function waterTex(ctx, kind, r, s, base, amp) {
  const ready = WATER_TEX.filter(Boolean); if (ready.length < 12) return false;
  const i = Math.floor(s.R() * 12), j = (i + 1 + Math.floor(s.R() * 11)) % 12, a1 = s.R() * 6.28, a2 = s.R() * 6.28;
  const light = mix(base, '#ffffff', 0.35);
  // 가장자리 번짐: 모양보다 살짝 넓은 범위에 옅게
  ctx.save(); shapePath(ctx, kind, r * 1.13, s, amp); ctx.clip();
  ctx.globalAlpha = 0.45; ctx.rotate(a1); ctx.drawImage(tinted(i, base), -r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
  ctx.restore();
  // 몸통: 옅은 바탕 + 얼룩 두 장 겹침
  ctx.save(); shapePath(ctx, kind, r, s, amp); ctx.clip();
  ctx.fillStyle = light; ctx.globalAlpha = 0.8; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  ctx.globalAlpha = 0.9; ctx.rotate(a1); ctx.drawImage(tinted(i, base), -r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
  ctx.rotate(a2 - a1); ctx.globalAlpha = 0.35; ctx.drawImage(tinted(j, shade(base, -0.06)), -r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
  ctx.restore();
  ctx.globalAlpha = 1;
  return true;
}

function grain(ctx, r, s, color, n, alpha) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = s.R() * 6.28, d = Math.sqrt(s.R()) * r * 1.1;
    ctx.globalAlpha = alpha * (0.4 + s.R() * 0.6);
    const sz = 0.5 + s.R() * 1.1;
    ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d, sz, sz);
  }
  ctx.globalAlpha = 1;
}

function paintBase(ctx, kind, r, s, base, texture, paper) {
  const amp = texture === 'smooth' || texture === 'soft' ? 0.015 : texture === 'line' ? 0.05 : 0.045;
  if (texture === 'soft') {
    // 바닥 쪽에 같은 색의 진한 면을 살짝 깔아 종이 두께처럼 (선 없이도 배경과 구분)
    ctx.save(); ctx.translate(0, Math.max(1.2, r * 0.07));
    shapePath(ctx, kind, r, s, amp); ctx.fillStyle = shade(base, -0.13); ctx.fill();
    ctx.restore();
    shapePath(ctx, kind, r, s, amp);
    ctx.fillStyle = base; ctx.fill();
  } else if (texture === 'smooth') {
    // 매끈: 한 가지 색으로 납작하게 (볼터치는 표정에서 같은 색 진하게)
    shapePath(ctx, kind, r, s, amp);
    ctx.fillStyle = base; ctx.fill();
  } else if (texture === 'water' && kind === 'postit') {
    // 포스트잇은 네모난 종이라 물감이 밖으로 번지지 않게 모양 안에서만
    ctx.save(); shapePath(ctx, kind, r, s, amp); ctx.clip();
    paintBase(ctx, 'marble', r * 1.25, s, base, 'water', paper);
    ctx.restore();
  } else if (texture === 'marker' && kind === 'postit') {
    ctx.save(); shapePath(ctx, kind, r, s, amp); ctx.clip();
    ctx.fillStyle = mix(base, '#ffffff', 0.1); ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    paintBase(ctx, 'marble', r * 1.25, s, base, 'marker', paper);
    ctx.restore();
  } else if (texture === 'water' && waterTex(ctx, kind, r, s, base, amp)) {
    // (진짜 물감 얼룩 이미지로 칠함)
  } else if (texture === 'water') {
    // 수채: 붓으로 문지른 결이 그대로 보이고, 가장자리는 보송하게 번져 흐트러짐 (진한 테 없이 옅고 맑게)
    const light = mix(base, '#ffffff', 0.3), mid = mix(base, '#ffffff', 0.12), deep = shade(base, -0.04);
    // 바탕: 모양보다 조금 작게 옅은 물감
    shapePath(ctx, kind, r * 0.84, s, amp); ctx.fillStyle = light; ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
    // 붓질 자리 고르기: 모양 안쪽(가장자리는 살짝 넘어가도 됨)
    const T = ctx.getTransform();
    shapePath(ctx, kind, r * 1.06, s, amp);
    const inside = (x, y) => { const q = T.transformPoint({ x, y }); return ctx.isPointInPath(q.x, q.y); };
    const ang = -0.65 + (s.R() - 0.5) * 0.3; // 한 방향으로 문지른 느낌
    ctx.lineCap = 'round';
    let n = 0;
    for (let i = 0; i < 420 && n < 170; i++) {
      const x = (s.R() - 0.5) * r * 2.3, y = (s.R() - 0.5) * r * 2.3;
      if (!inside(x, y)) continue;
      n++;
      const edge = Math.hypot(x, y) > r * 0.7; // 가장자리 붓질은 짧고 옅게 → 보송하게 흐트러짐
      const L = r * (edge ? 0.12 + s.R() * 0.18 : 0.22 + s.R() * 0.3), a = ang + (s.R() - 0.5) * 0.8;
      ctx.strokeStyle = n % 4 === 0 ? deep : n % 3 === 0 ? light : mid;
      ctx.globalAlpha = edge ? 0.14 + s.R() * 0.16 : 0.2 + s.R() * 0.22; ctx.lineWidth = r * (edge ? 0.07 + s.R() * 0.08 : 0.1 + s.R() * 0.12);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * L / 2, y - Math.sin(a) * L / 2); ctx.lineTo(x + Math.cos(a) * L / 2, y + Math.sin(a) * L / 2); ctx.stroke();
    }
    // 붓털 자국: 같은 방향 가는 결
    ctx.save(); shapePath(ctx, kind, r * 0.95, s, amp); ctx.clip();
    ctx.strokeStyle = deep;
    for (let i = 0; i < 26; i++) {
      const x = (s.R() - 0.5) * r * 1.9, y = (s.R() - 0.5) * r * 1.9, L = r * (0.25 + s.R() * 0.45), a = ang + (s.R() - 0.5) * 0.25;
      ctx.globalAlpha = 0.08 + s.R() * 0.1; ctx.lineWidth = Math.max(0.5, r * 0.022);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * L / 2, y - Math.sin(a) * L / 2); ctx.lineTo(x + Math.cos(a) * L / 2, y + Math.sin(a) * L / 2); ctx.stroke();
    }
    ctx.restore();
    // 마른 붓 자국: 결 사이로 종이가 살짝 비침
    ctx.save(); shapePath(ctx, kind, r * 1.05, s, amp); ctx.clip();
    ctx.strokeStyle = '#ffffff';
    for (let i = 0; i < 16; i++) {
      const x = (s.R() - 0.5) * r * 1.8, y = (s.R() - 0.5) * r * 1.8, L = r * (0.3 + s.R() * 0.4);
      ctx.globalAlpha = 0.12 + s.R() * 0.14; ctx.lineWidth = Math.max(0.6, r * 0.03);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * L / 2, y - Math.sin(ang) * L / 2); ctx.lineTo(x + Math.cos(ang) * L / 2, y + Math.sin(ang) * L / 2); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.save(); shapePath(ctx, kind, r * 1.05, s, amp); ctx.clip(); grain(ctx, r, s, shade(base, -0.2), 50, 0.08); ctx.restore();
  } else if (texture === 'marker' && kind !== 'postit' && crayonTex(ctx, kind, r, s, base, amp)) {
    // (실제 크레파스 덩어리 이미지로 칠함)
  } else if (texture === 'marker') {
    // 크레용: 한 방향으로 촘촘히 칠한 결 + 종이 요철에 걸리지 않아 하얗게 남은 점들 + 거칠고 진한 가장자리
    const wax = mix(base, '#ffffff', 0.1), dark = shade(base, -0.12);
    shapePath(ctx, kind, r * 0.97, s, amp); ctx.fillStyle = wax; ctx.fill();
    ctx.save(); shapePath(ctx, kind, r * 0.98, s, amp); ctx.clip();
    const ang = -0.95 + (s.R() - 0.5) * 0.2, ca = Math.cos(ang), sa = Math.sin(ang);
    ctx.lineCap = 'round';
    for (let d = -r * 1.3; d < r * 1.3; d += Math.max(0.9, r * 0.045)) {
      // 결 하나하나: 조금씩 흔들리고 진하기가 다름
      const ox = -sa * d, oy = ca * d, L = r * 1.4;
      ctx.strokeStyle = s.R() < 0.3 ? dark : base; ctx.globalAlpha = 0.35 + s.R() * 0.35; ctx.lineWidth = Math.max(0.7, r * (0.03 + s.R() * 0.025));
      ctx.beginPath(); ctx.moveTo(ox - ca * L + (s.R() - 0.5), oy - sa * L); ctx.lineTo(ox + ca * L, oy + sa * L + (s.R() - 0.5)); ctx.stroke();
    }
    // 종이 요철: 하얀 점들
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 140; i++) { const x = (s.R() - 0.5) * r * 2, y = (s.R() - 0.5) * r * 2; ctx.globalAlpha = 0.25 + s.R() * 0.4; ctx.fillRect(x, y, 0.6 + s.R() * 0.9, 0.5 + s.R() * 0.6); }
    ctx.restore();
    // 가장자리: 진하고 거칠게 두세 번 덧칠
    for (let k = 0; k < 3; k++) {
      ctx.save(); ctx.translate((s.R() - 0.5) * 1.2, (s.R() - 0.5) * 1.2);
      shapePath(ctx, kind, r * (0.965 + k * 0.012), s, amp);
      ctx.setLineDash([1.5 + s.R() * 3, 0.6 + s.R() * 1.4]); ctx.lineDashOffset = s.R() * 10;
      ctx.strokeStyle = dark; ctx.globalAlpha = 0.55 - k * 0.15; ctx.lineWidth = Math.max(1, r * 0.05) - k * 0.2; ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  } else { // line: 색 면이 선에서 살짝 어긋나게 찍힌 판화 느낌 + 손그림 테두리
    ctx.save(); ctx.translate(r * 0.1, r * 0.08);
    shapePath(ctx, kind, r * 0.97, s, amp);
    ctx.fillStyle = mix(base, paper, 0.12); ctx.fill();
    ctx.restore();
  }
}

function inkOutline(ctx, kind, r, s, variant, texture) {
  if (texture !== 'line') return;
  const s2 = { R: rng(s.seed + 'v' + variant), p1: s.p1 + variant * 0.4, p2: s.p2, p3: s.p3 + variant * 0.3, skin: s.skin };
  if (kind === 'star') s2.starPts = s.starPts.map(([x, y]) => [x + (s2.R() - 0.5) * 0.8, y + (s2.R() - 0.5) * 0.8]);
  shapePath(ctx, kind, r * 1.0, s2, 0.025);
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
}

// ---------- 종류별 디테일 ----------
function starTips(pts) { const t = []; for (let i = 0; i < pts.length; i += 3) t.push([(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]); return t; }
function starFacets(ctx, r, s, base, texture) {
  return; // 접힌 결은 그리지 않음 (얼굴과 겹쳐 보이고 레퍼런스 결과 맞지 않음)
  const tips = starTips(s.starPts);
  ctx.save(); starPath(ctx, s.starPts); ctx.clip();
  ctx.strokeStyle = texture === 'line' ? 'rgba(56,52,58,0.3)' : shade(base, -0.18);
  ctx.globalAlpha = texture === 'line' ? 1 : 0.35; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  for (const [x, y] of tips) { ctx.beginPath(); ctx.moveTo(x * 0.3, y * 0.3); ctx.lineTo(x * 0.7, y * 0.7); ctx.stroke(); }
  ctx.restore();
}
function marbleDetail(ctx, r, s, base, texture) {
  // 얼굴과 헷갈리지 않게: 반사광 하나만
  if (true) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-r * 0.36, -r * 0.38, r * 0.2, r * 0.12, -0.75, 0, 6.28); ctx.fill();
    return;
  }
  ctx.save(); blob(ctx, r * 0.92, s, 0.02); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(r * 0.1, r * 0.15, r * 0.55, Math.PI * 0.9 + s.p1 * 0.1, Math.PI * 1.7 + s.p1 * 0.1); ctx.stroke();
  ctx.strokeStyle = shade(base, -0.18) + '80'; ctx.lineWidth = r * 0.12;
  ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.1, r * 0.5, 0.1 + s.p2 * 0.1, 1.2 + s.p2 * 0.1); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.4, r * 0.15, r * 0.1, -0.7, 0, 6.28); ctx.fill();
  ctx.beginPath(); ctx.arc(-r * 0.16, -r * 0.56, r * 0.05, 0, 6.28); ctx.fill();
}
export function candyEnds(ctx, r, s, base, texture, paper, side = 0, spread = 0) {
  // side: 0=양쪽, -1=왼쪽만, 1=오른쪽만
  const wr = texture === 'line' ? mix(paper, base, 0.35) : mix(base, '#ffffff', texture === 'soft' ? 0.28 : 0.45);
  const A = ctx.globalAlpha;
  for (const dir of [-1, 1]) {
    if (side && side !== dir) continue;
    ctx.save(); ctx.translate(dir * spread, 0);
    ctx.beginPath();
    const x0 = dir * r * 0.58, x1 = dir * r * 1.08;
    ctx.moveTo(x0, -r * 0.12);
    ctx.quadraticCurveTo(dir * r * 0.78, -r * 0.08, x1, -r * 0.42);
    ctx.quadraticCurveTo(dir * r * 0.98, 0, x1, r * 0.42);
    ctx.quadraticCurveTo(dir * r * 0.78, r * 0.08, x0, r * 0.12);
    ctx.closePath();
    ctx.fillStyle = wr; ctx.fill();
    if (texture === 'soft') { ctx.restore(); continue; }
    ctx.strokeStyle = texture === 'line' ? INK : shade(base, -0.15); ctx.lineWidth = texture === 'line' ? 1.6 : 1; ctx.globalAlpha = A * (texture === 'line' ? 1 : 0.6); ctx.stroke();
    ctx.globalAlpha = A * 0.5; ctx.lineWidth = 0.8;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x0 + dir * r * 0.04, (k - 1) * r * 0.05); ctx.lineTo(x1 - dir * r * 0.06, (k - 1) * r * 0.26); ctx.stroke(); }
    ctx.globalAlpha = A; ctx.restore();
  }
}
function candyWrapStripes(ctx, r, s, base, texture) {
  if (texture === 'soft' || texture === 'line') {
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-r * 0.24, -r * 0.28, r * 0.15, r * 0.09, -0.6, 0, 6.28); ctx.fill();
    return;
  }
  ctx.save(); blob(ctx, r * 0.66, s, 0.02); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = r * 0.12;
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.32 - r, -r); ctx.lineTo(i * r * 0.32 + r, r); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-r * 0.25, -r * 0.3, r * 0.14, r * 0.08, -0.6, 0, 6.28); ctx.fill();
  ctx.restore();
}
// 보드판에 붙은 물고기: 눈이 X (어항이 그리워서)
function xEye(ctx, x, y, k, col) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = k * 0.55; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k); ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke(); ctx.restore(); }
function fishDetail(ctx, r, s, base, texture, t, xeyes) {
  if (texture === 'soft') {
    ctx.fillStyle = shade(base, -0.08);
    ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.46); ctx.quadraticCurveTo(r * 0.02, -r * 0.84, r * 0.28, -r * 0.4); ctx.closePath(); ctx.fill();
    fishEye(ctx, r, base, texture, xeyes);
    return;
  }
  // 지느러미
  ctx.fillStyle = shade(base, -0.1); ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.moveTo(-r * 0.25, -r * 0.48); ctx.quadraticCurveTo(r * 0.05, -r * 0.82, r * 0.25, -r * 0.42); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  fishEye(ctx, r, base, texture, xeyes);
}
// 아가미 + 눈: 이미지를 넣으면 몸통 전체를 덮으니, 이미지 위에 한 번 더 그림 (drawElement)
function fishEye(ctx, r, base, texture, xeyes) {
  if (texture === 'soft') {
    if (xeyes) xEye(ctx, -r * 0.56, -r * 0.1, r * 0.1, inkOn(base));
    else { ctx.fillStyle = inkOn(base); ctx.beginPath(); ctx.ellipse(-r * 0.56, -r * 0.1, r * 0.075, r * 0.1, -0.15, 0, 6.28); ctx.fill(); }
    return;
  }
  ctx.strokeStyle = texture === 'line' ? INK : shade(base, -0.25); ctx.lineWidth = 1.2; ctx.globalAlpha = 0.7;
  ctx.beginPath(); ctx.arc(-r * 0.62, 0, r * 0.32, -0.9, 0.9); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-r * 0.62, -r * 0.12, r * 0.13, 0, 6.28); ctx.fill();
  if (xeyes) xEye(ctx, -r * 0.62, -r * 0.12, r * 0.08, inkOn(base));
  else { ctx.fillStyle = inkOn(base); ctx.beginPath(); ctx.arc(-r * 0.65, -r * 0.12, r * 0.07, 0, 6.28); ctx.fill(); }
}
function postitDetail(ctx, r, s, base, texture) {
  const w = r * 1.9, hh = r * 1.9;
  if (texture === 'soft') {
    ctx.fillStyle = mix(base, '#ffffff', 0.35);
    ctx.beginPath(); ctx.moveTo(w / 2 - r * 0.32, hh / 2); ctx.quadraticCurveTo(w / 2 - r * 0.3, hh / 2 - r * 0.3, w / 2, hh / 2 - hh * 0.17); ctx.closePath(); ctx.fill();
    return;
  }
  // 접힌 모서리 그림자
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.beginPath(); ctx.moveTo(w / 2 - r * 0.3, hh / 2); ctx.quadraticCurveTo(w / 2 - r * 0.05, hh / 2 - r * 0.12, w / 2, hh / 2 - hh * 0.18); ctx.lineTo(w / 2 - r * 0.25, hh / 2 - r * 0.05); ctx.closePath(); ctx.fill();
  // 위쪽 끈끈이 띠
  ctx.fillStyle = shade(base, -0.06); ctx.globalAlpha = 0.6; ctx.fillRect(-w / 2 + 1, -hh / 2 + 1, w - 2, hh * 0.14); ctx.globalAlpha = 1;
}

// ---------- 표정 (담이처럼 까만 타원 눈) ----------
const FACES = ['dot', 'dot', 'dot', 'joy', 'calm', 'wink'];
export const FACE_TYPES = [['auto', '랜덤'], ['dot', '동글'], ['joy', '방긋'], ['calm', '편안'], ['wink', '윙크']];
function face(ctx, r, s, kind, texture, base, pick) {
  const rnd = FACES[Math.floor(s.R() * FACES.length)];
  const f = pick && pick !== 'auto' ? pick : rnd;
  const dx = (s.R() - 0.35) * r * 0.12, tilt = (s.R() - 0.5) * 0.25;
  const y = (kind === 'star' ? r * 0.02 : -r * 0.08) + (s.R() - 0.5) * r * 0.06;
  const gap = r * 0.18, ew = Math.max(1.7, r * 0.085), eh = Math.max(2.4, r * 0.118);
  ctx.save(); ctx.translate(dx, y); ctx.rotate(tilt);
  const eyeC = inkOn(base);
  ctx.fillStyle = eyeC; ctx.strokeStyle = eyeC; ctx.lineWidth = Math.max(1.4, r * 0.065); ctx.lineCap = 'round';
  const eye = (ex, kindE) => {
    if (kindE === 'joy') { ctx.beginPath(); ctx.arc(ex, eh * 0.4, ew * 1.3, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    else if (kindE === 'calm') { ctx.beginPath(); ctx.arc(ex, -eh * 0.4, ew * 1.3, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    else if (kindE === 'line') { ctx.beginPath(); ctx.moveTo(ex - ew * 1.1, 0); ctx.lineTo(ex + ew * 1.1, 0); ctx.stroke(); }
    else { ctx.beginPath(); ctx.ellipse(ex, 0, ew, eh, 0, 0, 6.28); ctx.fill(); }
  };
  eye(-gap, f === 'wink' ? 'dot' : f); eye(gap, f === 'wink' ? 'line' : f);
  // 질감별 볼: 매끈=같은 색 진하게, 수채·크레용=분홍 번짐, 손그림=주근깨
  const cy = eh * 1.3, cx = gap + ew * 2.6;
  if (texture === 'smooth') { ctx.fillStyle = shade(base, -0.12); for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * cx, cy * 0.6, r * 0.13, 0, 6.28); ctx.fill(); } }
  else if (texture === 'water' || texture === 'marker') {
    for (const sx of [-1, 1]) { const g = ctx.createRadialGradient(sx * cx, cy, 0, sx * cx, cy, r * 0.15); g.addColorStop(0, 'rgba(240,120,140,.45)'); g.addColorStop(1, 'rgba(240,120,140,0)'); ctx.fillStyle = g; ctx.fillRect(sx * cx - r * 0.2, cy - r * 0.2, r * 0.4, r * 0.4); }
  } else if (texture === 'line') {
    ctx.fillStyle = eyeC; ctx.globalAlpha = 0.55;
    for (const sx of [-1, 1]) for (const [dx, dy] of [[-0.05, 0], [0.04, 0.02], [0, 0.07]]) { ctx.beginPath(); ctx.arc(sx * cx + dx * r, cy * 0.7 + dy * r, Math.max(0.5, r * 0.022), 0, 6.28); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------- 글씨 ----------
export function labelOf(el) {
  const n = (KINDS[el.kind] || KINDS.star).titleLen;
  // 띄어쓰기는 글자 수에 넣지 않음
  if (el.title) return cutTitle(el.title.trim(), n);
  if (el.body) return cutTitle(el.body.trim(), n);
  return '';
}
function textOn(ctx, el, kind, r, base, font, locked, fx = 1, style = 'plain') {
  let label = locked ? '' : labelOf({ ...el, kind });
  if (!label) return;
  const dark = luminance(base) > 0.45;
  ctx.fillStyle = dark ? ON_LIGHT : '#fffaf2';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (kind === 'postit') {
    const max = r * 1.6; let fs = Math.max(9, r * 0.36);
    ctx.font = `${fs}px ${font}`;
    const txt = el.title || el.body; const cs = chars(txt); const lines = []; let cur = '';
    for (const c of cs) { if (ctx.measureText(cur + c).width > max) { lines.push(cur); cur = c; if (lines.length >= 3) break; } else cur += c; }
    if (lines.length < 3 && cur) lines.push(cur);
    if (lines.length === 3 && cs.length > lines.join('').length) lines[2] = cut(lines[2], chars(lines[2]).length);
    const lh = fs * 1.25, y0 = -((lines.length - 1) * lh) / 2 + r * 0.12;
    lines.forEach((l, i) => ctx.fillText(l, 0, y0 + i * lh));
    return;
  }
  if (style === 'tape') { tapeLabel(ctx, el, label, kind, r, font, fx); return; }
  const n = chars(label).length;
  const x = kind === 'fish' ? r * 0.12 * fx : 0; // 물고기는 눈(머리) 쪽을 비켜 몸통 가운데로
  const put = (t, y, fs) => {
    if (!dark) { ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.2, fs * 0.2); ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.strokeText(t, x, y); ctx.restore(); }
    ctx.fillText(t, x, y);
  };
  if (n <= 4) {
    // 4자까지: 예전처럼 한 줄
    const avail = kind === 'fish' ? r * 1.2 : kind === 'marble' ? r * 1.35 : kind === 'candy' ? r * 1.0 : r * 0.95;
    const fs = Math.max(8, Math.min(r * 0.42, (avail / Math.max(n, 1)) * 1.15));
    ctx.font = `${fs}px ${font}`;
    put(label, (kind === 'star' ? r * 0.42 : kind === 'fish' ? r * 0.04 : r * 0.5) + 0.5, fs); // 물고기는 옆을 봐서 가운데가 비어 있음 → 가운데에
    return;
  }
  // 5~6자: 두 줄로 (띄어쓰기가 있으면 거기서, 없으면 반으로). 한 줄에 6자를 넣으면 글씨가 너무 작아짐
  const L = splitTwo(label), m = Math.max(...L.map(l => chars(l).length));
  const avail = kind === 'fish' ? r * 1.2 : kind === 'marble' ? r * 1.25 : kind === 'candy' ? r * 0.95 : r * 0.9;
  const fs = Math.min(r * 0.31, (avail / m) * 1.05);
  ctx.font = `${fs}px ${font}`;
  const lh = fs * 1.05;
  const yc = kind === 'star' ? r * 0.47 : kind === 'fish' ? r * 0.06 : kind === 'candy' ? r * 0.4 : r * 0.5;
  L.forEach((l, i) => put(l, yc + (i - (L.length - 1) / 2) * lh, fs));
}
// 마스킹테이프 이름표: 작은 종이 테이프 위에 한 줄로. 되도록 마음 모양 안쪽에 들어가게 작게
function tapeLabel(ctx, el, label, kind, r, font, fx) {
  const R = rng(el.id + 'tape'), rot = (R() - 0.5) * 0.14;
  const maxW = kind === 'candy' ? r * 1.2 : kind === 'fish' ? r * 1.25 : kind === 'marble' ? r * 1.45 : r * 1.3;
  let fs = r * 0.26;
  ctx.font = `${fs}px ${font}`;
  let tw = ctx.measureText(label).width;
  const pad = 0.75;
  if (tw + fs * pad > maxW) { fs = fs * maxW / (tw + fs * pad); ctx.font = `${fs}px ${font}`; tw = ctx.measureText(label).width; }
  const w = tw + fs * pad, hh = fs * 1.4, z = hh / 6;
  // 물고기는 테이프가 눈을 가리지 않게 배 쪽 아래로 (가운데로 올리는 건 글씨 방식만)
  const x = kind === 'fish' ? r * 0.08 * fx : 0;
  const y = kind === 'star' ? r * 0.44 : kind === 'fish' ? r * 0.36 : kind === 'candy' ? r * 0.36 : r * 0.44;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  // 양 끝은 손으로 찢은 듯 지그재그
  ctx.beginPath();
  ctx.moveTo(-w / 2, -hh / 2); ctx.lineTo(w / 2, -hh / 2);
  for (let i = 0; i < 6; i++) ctx.lineTo(w / 2 + (i % 2 ? 0 : z * 0.7), -hh / 2 + (i + 1) * z);
  ctx.lineTo(-w / 2, hh / 2);
  for (let i = 0; i < 6; i++) ctx.lineTo(-w / 2 - (i % 2 ? 0 : z * 0.7), hh / 2 - (i + 1) * z);
  ctx.closePath();
  ctx.fillStyle = 'rgba(252,248,238,0.94)'; ctx.fill();
  ctx.strokeStyle = 'rgba(56,52,58,0.16)'; ctx.lineWidth = Math.max(0.5, fs * 0.06); ctx.stroke();
  ctx.fillStyle = ON_LIGHT; ctx.fillText(label, 0, fs * 0.05);
  ctx.restore();
}
// 제목을 두 줄로: 띄어쓰기에서 나누되 한쪽이 너무 길면 글자 수 반으로
function splitTwo(t) {
  const c = chars(t), len = c.length;
  // 띄어쓰기 중 두 줄 길이가 가장 비슷해지는 곳에서 나눔. 한 줄이 너무 길어지면 글자 수 반으로
  let best = null;
  c.forEach((ch, i) => {
    if (ch !== ' ' || i === 0 || i === len - 1) return;
    const a = c.slice(0, i).join('').trim(), b = c.slice(i + 1).join('').trim();
    const m = Math.max(chars(a).length, chars(b).length);
    if (!best || m < best.m) best = { a, b, m };
  });
  if (best && best.m <= Math.ceil(len / 2) + 1) return [best.a, best.b];
  const h = Math.ceil(len / 2);
  return [c.slice(0, h).join('').trim(), c.slice(h).join('').trim()];
}

// ---------- 이미지 ----------
function imageIn(ctx, kind, r, s, img, op, texture) {
  if (!img) return;
  ctx.save();
  if (s.skin) shapePath(ctx, kind, r, s, 0.02);
  else if (kind === 'candy') blob(ctx, r * 0.66, s, 0.02);
  else if (kind === 'fish') fishBody(ctx, r, s, 0.02); // 몸통 전체 (꼬리, 등지느러미는 원래 색)
  else shapePath(ctx, kind, r, s, 0.02);
  ctx.clip();
  const w = img.width, hh = img.height, box = r * 2;
  const sc = Math.max(box / w, box / hh);
  ctx.globalAlpha = op;
  if (kind === 'star') ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(img, -w * sc / 2, -hh * sc / 2, w * sc, hh * sc);
  ctx.restore();
}


// ---------- 마음 스킨 (0.9.19) ----------
// 모양(물리 반지름)은 기본 모양과 같고 그림만 바뀜. shapePath가 s.skin을 보고 이 경로를 씀 → 질감(말랑/수채/크레용/손그림)도 그대로 입혀짐
const _polyCache = new Map();
function polyStar(n, ro, ri, rot = -Math.PI / 2, smooth = 3, dx = 0, dy = 0) {
  const key = [n, ro, ri, rot, smooth, dx, dy].join();
  let P = _polyCache.get(key);
  if (!P) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? ri : ro; pts.push([dx + Math.cos(a) * rr, dy + Math.sin(a) * rr]); }
    P = chaikin(pts, smooth);
    if (_polyCache.size > 400) _polyCache.clear();
    _polyCache.set(key, P);
  }
  return P;
}
function ptsPath(ctx, P, fresh = true) { if (fresh) ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
function heartPath(ctx, r, cx = 0, cy = 0) {
  ctx.moveTo(cx, cy + r * 0.62);
  ctx.bezierCurveTo(cx - r * 0.9, cy + r * 0.05, cx - r * 0.62, cy - r * 0.72, cx, cy - r * 0.3);
  ctx.bezierCurveTo(cx + r * 0.62, cy - r * 0.72, cx + r * 0.9, cy + r * 0.05, cx, cy + r * 0.62);
  ctx.closePath();
}
const SKIN_PATH = {
  // 물고기
  angel(ctx, r) {
    ctx.beginPath(); ctx.moveTo(-r * 0.78, 0);
    ctx.quadraticCurveTo(-r * 0.45, -r * 0.5, -r * 0.05, -r * 0.98);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.45, r * 0.58, -r * 0.08);
    ctx.lineTo(r * 0.58, r * 0.08);
    ctx.quadraticCurveTo(r * 0.2, r * 0.45, -r * 0.05, r * 0.98);
    ctx.quadraticCurveTo(-r * 0.45, r * 0.5, -r * 0.78, 0); ctx.closePath();
  },
  puffer(ctx, r) { ctx.beginPath(); ctx.ellipse(-r * 0.06, 0, r * 0.7, r * 0.66, 0, 0, 6.29); },
  stripe(ctx, r, s, amp) { fishBody(ctx, r, s, amp); },
  shrimp(ctx, r) {
    // C자로 말린 몸: 머리(왼쪽 위)에서 등을 따라 오른쪽으로 돌아 꼬리(아래)까지 점점 가늘게
    const cx = r * 0.05, cy = r * 0.02, R = r * 0.5, a0 = Math.PI * 1.05, a1 = Math.PI * 2.55, N = 24;
    const w = t => r * (0.3 - t * 0.17);
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const t = i / N, a = a0 + (a1 - a0) * t, rr = R + w(t); const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    for (let i = N; i >= 0; i--) { const t = i / N, a = a0 + (a1 - a0) * t, rr = R - w(t) * 0.8; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath();
    // 머리 (둥글게)
    ctx.moveTo(-r * 0.28 + r * 0.34, -r * 0.1); ctx.ellipse(-r * 0.4, -r * 0.1, r * 0.34, r * 0.3, -0.3, 0, 6.29);
  },
  crab(ctx, r) {
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 0.72, r * 0.46, 0, 0, 6.29);
    for (const sx of [-1, 1]) { ctx.moveTo(sx * r * 0.78 + r * 0.22, -r * 0.42); ctx.arc(sx * r * 0.78, -r * 0.42, r * 0.22, 0, 6.29); }
  },
  // 사탕
  swirl(ctx, r) { ctx.beginPath(); ctx.arc(-r * 0.04, -r * 0.14, r * 0.72, 0, 6.29); },
  ball(ctx, r) { ctx.beginPath(); ctx.arc(-r * 0.04, -r * 0.16, r * 0.68, 0, 6.29); },
  heart(ctx, r) { ctx.beginPath(); heartPath(ctx, r * 1.08, -r * 0.04, -r * 0.1); },
  bear(ctx, r) {
    ctx.beginPath();
    const C = (x, y, rr) => { ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, 6.29); };
    C(-r * 0.27, -r * 0.7, r * 0.15); C(r * 0.27, -r * 0.7, r * 0.15);
    C(0, -r * 0.42, r * 0.36);
    ctx.moveTo(r * 0.44, r * 0.2); ctx.ellipse(0, r * 0.2, r * 0.44, r * 0.48, 0, 0, 6.29);
    C(-r * 0.44, r * 0.02, r * 0.16); C(r * 0.44, r * 0.02, r * 0.16);
    C(-r * 0.26, r * 0.66, r * 0.19); C(r * 0.26, r * 0.66, r * 0.19);
  },
  eye(ctx, r) { ctx.beginPath(); ctx.arc(0, 0, r * 0.74, 0, 6.29); },
  // 종이 별
  sparkle(ctx, r) { ptsPath(ctx, polyStar(4, r * 0.98, r * 0.3, -Math.PI / 2, 3)); },
  shooting(ctx, r) { ptsPath(ctx, polyStar(5, r * 0.84, r * 0.42, -Math.PI / 2, 3, -r * 0.14, -r * 0.1)); },
  lucky(ctx, r) { ptsPath(ctx, polyStar(5, r * 0.92, r * 0.62, -Math.PI / 2, 4, 0, r * 0.04)); },
  six(ctx, r) { ptsPath(ctx, polyStar(6, r * 0.92, r * 0.56, -Math.PI / 2, 3)); },
};
const FISH_TAIL_SKINS = ['angel', 'stripe', 'puffer'];
// 몸 뒤에 먼저 그리는 것 (꼬리, 다리, 막대, 꼬리별)
function skinUnder(ctx, sk, r, s, base, texture, paper, t) {
  const line = texture === 'line', soft = texture === 'soft';
  const fillC = line ? mix(paper, base, 0.55) : shade(base, -0.06);
  const stroke = () => { if (line) { ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke(); } };
  ctx.lineCap = 'round';
  if (FISH_TAIL_SKINS.includes(sk)) {
    ctx.save(); if (sk === 'puffer') { ctx.translate(r * 0.08, 0); ctx.scale(0.75, 0.75); }
    fishTail(ctx, r, t); ctx.fillStyle = fillC; ctx.fill(); stroke(); ctx.restore();
  }
  if (sk === 'shrimp') {
    // 더듬이 두 가닥 + 꼬리 부채 + 작은 다리
    ctx.strokeStyle = line ? INK : shade(base, -0.18); ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath(); ctx.moveTo(-r * 0.62, -r * 0.22); ctx.quadraticCurveTo(-r * 1.0, -r * 0.5, -r * 0.7, -r * 0.98); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.58, -r * 0.28); ctx.quadraticCurveTo(-r * 0.7, -r * 0.8, -r * 0.3, -r * 1.0); ctx.stroke();
    ctx.lineWidth = Math.max(1, r * 0.05);
    for (let i = 0; i < 4; i++) { const x = -r * 0.32 + i * r * 0.16; ctx.beginPath(); ctx.moveTo(x, r * 0.12); ctx.lineTo(x - r * 0.05, r * 0.34); ctx.stroke(); }
    ctx.fillStyle = fillC; ctx.beginPath();
    const tx = -r * 0.2, ty = r * 0.46;
    ctx.moveTo(tx + r * 0.08, ty - r * 0.04); ctx.quadraticCurveTo(tx - r * 0.25, ty + r * 0.05, tx - r * 0.3, ty + r * 0.3);
    ctx.quadraticCurveTo(tx - r * 0.05, ty + r * 0.22, tx + r * 0.12, ty + r * 0.08); ctx.closePath(); ctx.fill(); stroke();
  }
  if (sk === 'crab') {
    ctx.strokeStyle = line ? INK : shade(base, -0.12); ctx.lineWidth = Math.max(1.2, r * 0.09);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
      const y = r * (0.12 + i * 0.16); ctx.beginPath(); ctx.moveTo(sx * r * 0.5, y); ctx.quadraticCurveTo(sx * r * 0.88, y + r * 0.02, sx * r * 0.96, y + r * 0.22); ctx.stroke();
    }
    // 집게 팔
    ctx.lineWidth = Math.max(1.4, r * 0.11);
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * r * 0.42, -r * 0.08); ctx.lineTo(sx * r * 0.7, -r * 0.3); ctx.stroke(); }
    // 눈 줄기
    ctx.lineWidth = Math.max(1, r * 0.06); ctx.strokeStyle = line ? INK : shade(base, -0.1);
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * r * 0.18, -r * 0.2); ctx.lineTo(sx * r * 0.2, -r * 0.42); ctx.stroke(); }
  }
  if (['swirl', 'ball', 'heart'].includes(sk)) {
    // 막대 (흰 종이 막대)
    ctx.strokeStyle = line ? INK : '#F4EFE6'; ctx.lineWidth = r * (line ? 0.16 : 0.13);
    ctx.beginPath(); ctx.moveTo(-r * 0.04, -r * 0.1); ctx.lineTo(r * 0.34, r * 0.98); ctx.stroke();
    if (line) { ctx.strokeStyle = '#F4EFE6'; ctx.lineWidth = r * 0.1; ctx.stroke(); }
    else if (soft) { ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = r * 0.04; ctx.beginPath(); ctx.moveTo(r * 0.04, -r * 0.05); ctx.lineTo(r * 0.42, r * 0.9); ctx.stroke(); }
  }
  if (sk === 'shooting') {
    // 꼬리: 같은 색이 옅어지며 오른쪽 아래로
    for (const [k, w, dy] of [[1, 0.2, 0], [0.75, 0.12, -0.24], [0.75, 0.12, 0.24]]) {
      const g = ctx.createLinearGradient(-r * 0.1, -r * 0.05, r * 0.95, r * 0.75);
      const c = mix(base, '#ffffff', 0.25);
      g.addColorStop(0, c); g.addColorStop(1, c + '00');
      ctx.strokeStyle = g; ctx.lineWidth = r * w; ctx.globalAlpha = 0.85 * k;
      ctx.beginPath(); ctx.moveTo(-r * 0.05 + dy * r * 0.3, -r * 0.05 - dy * r * 0.3); ctx.lineTo(r * 0.95 + dy * r * 0.3, r * 0.75 - dy * r * 0.3); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
// 몸 위에 그리는 무늬, 눈
function skinDetail(ctx, sk, r, s, base, texture, xeyes) {
  const line = texture === 'line', soft = texture === 'soft';
  const dark = shade(base, -0.16), eyeC = inkOn(base);
  const eye = (x, y, k = 1) => {
    if (xeyes) return xEye(ctx, x, y, r * 0.09 * k, eyeC);
    ctx.fillStyle = eyeC; ctx.beginPath(); ctx.ellipse(x, y, r * 0.075 * k, r * 0.1 * k, -0.1, 0, 6.29); ctx.fill();
  };
  const clipTo = fn => { ctx.save(); SKIN_PATH[sk](ctx, r, s, 0.015); ctx.clip(); fn(); ctx.restore(); };
  const shine = (x, y, w, hgt, a = -0.6) => { ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.beginPath(); ctx.ellipse(x, y, w, hgt, a, 0, 6.29); ctx.fill(); };
  switch (sk) {
    case 'angel':
      clipTo(() => { ctx.fillStyle = line ? 'rgba(56,52,58,0.25)' : dark; ctx.globalAlpha = line ? 1 : 0.55; for (const x of [-r * 0.32, r * 0.08]) ctx.fillRect(x, -r, r * 0.14, r * 2); ctx.globalAlpha = 1; });
      eye(-r * 0.52, -r * 0.08); break;
    case 'puffer':
      // 가시 (몸 둘레 짧은 삼각) + 밝은 배 + 동그란 입
      ctx.fillStyle = line ? INK : dark;
      for (let i = 0; i < 11; i++) { const a = -2.6 + i * 0.5, x = -r * 0.06 + Math.cos(a) * r * 0.68, y = Math.sin(a) * r * 0.64; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, -r * 0.05); ctx.lineTo(r * 0.12, 0); ctx.lineTo(0, r * 0.05); ctx.closePath(); ctx.fill(); ctx.restore(); }
      clipTo(() => { ctx.fillStyle = mix(base, '#ffffff', 0.45); ctx.beginPath(); ctx.ellipse(-r * 0.06, r * 0.5, r * 0.6, r * 0.32, 0, 0, 6.29); ctx.fill(); });
      eye(-r * 0.4, -r * 0.18, 1.25);
      ctx.strokeStyle = eyeC; ctx.lineWidth = Math.max(1, r * 0.04); ctx.beginPath(); ctx.arc(-r * 0.66, r * 0.08, r * 0.05, 0, 6.29); ctx.stroke();
      break;
    case 'stripe':
      clipTo(() => {
        for (const x of [-r * 0.36, r * 0.16]) {
          if (!line) { ctx.fillStyle = dark; ctx.globalAlpha = 0.5; ctx.fillRect(x - r * 0.04, -r, r * 0.26, r * 2); ctx.globalAlpha = 1; }
          ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 0.9; ctx.fillRect(x, -r, r * 0.17, r * 2); ctx.globalAlpha = 1;
        }
      });
      eye(-r * 0.56, -r * 0.1); break;
    case 'shrimp':
      // 마디 줄
      clipTo(() => {
        ctx.strokeStyle = line ? 'rgba(56,52,58,0.45)' : dark; ctx.globalAlpha = line ? 1 : 0.6; ctx.lineWidth = Math.max(1, r * 0.045);
        const cx = r * 0.05, cy = r * 0.02;
        for (let i = 1; i < 6; i++) { const a = Math.PI * 1.05 + (Math.PI * 1.5) * (i / 6); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3); ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); ctx.stroke(); }
        ctx.globalAlpha = 1;
      });
      eye(-r * 0.5, -r * 0.18); break;
    case 'crab':
      // 집게 홈 + 눈
      ctx.fillStyle = soft || !line ? mix(base, '#ffffff', 0.0) : base;
      for (const sx of [-1, 1]) {
        ctx.save(); ctx.fillStyle = line ? '#FBF8F2' : shade(base, 0.12); ctx.beginPath(); ctx.moveTo(sx * r * 0.78, -r * 0.42); ctx.lineTo(sx * r * 0.98, -r * 0.62); ctx.lineTo(sx * r * 1.02, -r * 0.42); ctx.closePath(); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(sx * r * 0.2, -r * 0.46, r * 0.11, 0, 6.29); ctx.fill();
        if (xeyes) xEye(ctx, sx * r * 0.2, -r * 0.46, r * 0.06, ON_LIGHT);
        else { ctx.fillStyle = ON_LIGHT; ctx.beginPath(); ctx.arc(sx * r * 0.21, -r * 0.45, r * 0.055, 0, 6.29); ctx.fill(); }
      }
      if (!line) shine(-r * 0.36, -r * 0.04, r * 0.14, r * 0.07);
      break;
    case 'swirl':
      clipTo(() => {
        ctx.strokeStyle = '#FFFFFF'; ctx.globalAlpha = 0.7; ctx.lineWidth = r * 0.1; ctx.lineCap = 'round';
        ctx.beginPath(); for (let i = 0; i <= 60; i++) { const a = i * 0.21, rr = r * 0.03 + i * r * 0.0115; const x = -r * 0.04 + Math.cos(a) * rr, y = -r * 0.14 + Math.sin(a) * rr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
        ctx.globalAlpha = 1;
      });
      break;
    case 'ball':
      clipTo(() => {
        ctx.strokeStyle = '#FFFFFF'; ctx.globalAlpha = 0.6; ctx.lineWidth = r * 0.1;
        for (const k of [-0.3, 0.08, 0.46]) { ctx.beginPath(); ctx.ellipse(-r * 0.04, -r * 0.16 + k * r, r * 0.82, r * 0.22, 0, 0, Math.PI); ctx.stroke(); }
        ctx.globalAlpha = 1;
      });
      shine(-r * 0.28, -r * 0.42, r * 0.13, r * 0.08); break;
    case 'heart':
      ctx.strokeStyle = '#FFFFFF'; ctx.globalAlpha = 0.55; ctx.lineWidth = r * 0.07; ctx.beginPath(); heartPath(ctx, r * 0.72, -r * 0.04, -r * 0.08); ctx.stroke(); ctx.globalAlpha = 1;
      shine(-r * 0.36, -r * 0.4, r * 0.11, r * 0.07); break;
    case 'bear':
      // 반투명 젤리 느낌: 밝은 배 + 주둥이 + 눈
      clipTo(() => { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(0, r * 0.25, r * 0.26, r * 0.3, 0, 0, 6.29); ctx.fill(); });
      ctx.fillStyle = mix(base, '#ffffff', 0.35); ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.15, r * 0.11, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = eyeC; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * r * 0.14, -r * 0.5, r * 0.045, r * 0.06, 0, 0, 6.29); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(0, -r * 0.35, r * 0.05, r * 0.035, 0, 0, 6.29); ctx.fill();
      shine(-r * 0.22, -r * 0.62, r * 0.07, r * 0.045); break;
    case 'eye':
      clipTo(() => {
        ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 0.5;
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a, a + 0.32); ctx.closePath(); ctx.fill(); }
        ctx.globalAlpha = 1;
      });
      shine(-r * 0.34, -r * 0.4, r * 0.16, r * 0.09); break;
    case 'lucky':
      // 접힌 종이별: 가운데에서 오목한 곳으로 접힌 결
      ctx.strokeStyle = line ? 'rgba(56,52,58,0.35)' : dark; ctx.globalAlpha = line ? 1 : 0.4; ctx.lineWidth = Math.max(0.8, r * 0.035); ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i + 0.5) * (Math.PI * 2 / 5); ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.26, r * 0.04 + Math.sin(a) * r * 0.26); ctx.lineTo(Math.cos(a) * r * 0.55, r * 0.04 + Math.sin(a) * r * 0.55); ctx.stroke(); }
      ctx.globalAlpha = 1; break;
    case 'sparkle': if (!line) shine(-r * 0.08, -r * 0.4, r * 0.06, r * 0.14, 0); break;
  }
}
// 표정을 올리는 스킨 (생물은 자기 눈이 있어서 빼고, 물고기 스킨도 빼고)
const FACE_SKINS = ['swirl', 'ball', 'heart', 'eye', 'sparkle', 'shooting', 'lucky', 'six'];

// ---------- 하나의 요소를 원점 중심으로 그리기 ----------
// opt: { texture, face, font, paper, img (HTMLImage|null), variant, t(애니메이션 시간), locked, unwrapped }
export function drawElement(ctx, el, kind, r, opt) {
  const texture = opt.texture || 'soft';
  const s = seedObj(el.id + kind);
  s.seed = el.id + kind;
  s.soft = texture === 'soft';
  const base = colorHex(el.color);
  const paper = opt.paper || '#FBF8F2';
  if (kind === 'star') s.starPts = starPts(r, s, 0.03);
  const sk = skinOf(el, kind);
  if (sk) return drawSkinned(ctx, el, kind, sk, r, s, base, texture, paper, opt);

  ctx.save();
  if (opt.flip) ctx.scale(-1, 1);
  if (kind === 'fish') {
    // 꼬리 먼저
    ctx.save(); fishTail(ctx, r, opt.t || 0);
    ctx.fillStyle = texture === 'line' ? mix(paper, base, 0.55) : shade(base, -0.06); ctx.fill();
    if (texture === 'line') { ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke(); }
    ctx.restore();
  }
  if (kind === 'candy' && !opt.unwrapped) {
    candyEnds(ctx, r, s, base, texture, paper);
  }
  const candyCore = kind === 'candy' && opt.unwrapped;
  paintBase(ctx, kind, r, s, candyCore ? shade(base, -0.05) : base, texture, paper);
  if (kind === 'star') starFacets(ctx, r, s, base, texture);
  if (kind === 'marble') marbleDetail(ctx, r, s, base, texture);
  if (kind === 'candy' && !opt.unwrapped) candyWrapStripes(ctx, r, s, base, texture);
  if (kind === 'fish') fishDetail(ctx, r, s, base, texture, opt.t || 0, opt.xeyes);
  if (kind === 'postit') postitDetail(ctx, r, s, base, texture);
  if (!candyCore) imageIn(ctx, kind, r, s, opt.img, opt.imgOp ?? 0.6, texture);
  if (kind === 'fish' && opt.img) fishEye(ctx, r, base, texture, opt.xeyes);
  inkOutline(ctx, kind, r, s, opt.variant || 0, texture);
  if (opt.face && kind !== 'postit' && kind !== 'fish' && !opt.noFace) face(ctx, r, seedObj(el.id + 'face'), kind, texture, base, el.faceType);
  ctx.restore();
  if (opt.text !== false) textOn(ctx, el, kind, r, base, opt.font || "'Gowun Dodum'", opt.locked, opt.flip ? -1 : 1, opt.label);
}

function drawSkinned(ctx, el, kind, sk, r, s, base, texture, paper, opt) {
  s.skin = sk;
  ctx.save();
  if (opt.flip) ctx.scale(-1, 1);
  skinUnder(ctx, sk, r, s, base, texture, paper, opt.t || 0);
  paintBase(ctx, kind, r, s, base, texture, paper);
  imageIn(ctx, kind, r, s, opt.img, opt.imgOp ?? 0.6, texture);
  skinDetail(ctx, sk, r, s, base, texture, opt.xeyes);
  inkOutline(ctx, kind, r, s, opt.variant || 0, texture);
  if (opt.face && FACE_SKINS.includes(sk) && !opt.noFace) {
    // 롤리팝은 사탕 머리(위쪽) 가운데에, 별똥별은 별 가운데에
    ctx.save(); if (['swirl', 'ball', 'heart'].includes(sk)) ctx.translate(-r * 0.04, -r * 0.12); else if (sk === 'shooting') ctx.translate(-r * 0.14, -r * 0.08);
    face(ctx, sk === 'shooting' ? r * 0.8 : r, seedObj(el.id + 'face'), 'star', texture, base, el.faceType); ctx.restore();
  }
  ctx.restore();
  if (opt.text !== false) textOn(ctx, el, kind, r, base, opt.font || "'Gowun Dodum'", opt.locked, opt.flip ? -1 : 1, opt.label);
}

// 수족관처럼 마음을 작게 담는 병: 병 번호 → 배율 (store.normSpace가 채움)
export const JAR_RK = new Map();
export function setJarRk(jarId, skin) { const k = JAR_R_MUL[skin]; if (k) JAR_RK.set(jarId, k); else JAR_RK.delete(jarId); }
// 요소가 차지하는 반지름 (그림 기준)
export function elementRadius(el, scale = 1) {
  const SZ = { s: 0.78, m: 1, l: 1.28 };
  const f = typeof el.size === 'number' ? el.size : SZ[el.size] || 1;
  return BASE_R * f * scale * (JAR_RK.get(el.jarId) || 1);
}
// 그림 상자의 반쪽 크기 (꼬리·포장 끝 포함)
export function spriteExtent(kind) { return kind === 'candy' ? 1.18 : kind === 'fish' ? 1.15 : kind === 'postit' ? 1.05 : 1.05; }
