// 내 집(교회 건물) (0.9.17): 방이 2단계로 넓어지면 축소했을 때 방 위로 지붕과 박공(지붕 아래 세모 벽)이 보임.
// - 건물 양옆 끝은 화면에 나오지 않게 넉넉히 넓게 (끝없이 이어지는 느낌). 지붕은 30도, 위아래 선이 평행한 판
// - 기본은 하양에서 명암만 다르게. 3단계에서 벽면/지붕/창문/장식을 고를 수 있음 (room.bld)
// 말랑 규칙: 선 없이 면, 아래에 같은 색을 조금 어둡게 한 면을 살짝 아래로
import { shade, mix, rng } from '../util.js';
import { ROOM_H, CEIL_Y } from './furniture.js';

export let PITCH = 20; // 12-16 작업자: 30 → 20
let TAN = Math.tan(PITCH * Math.PI / 180), COS = Math.cos(PITCH * Math.PI / 180);
// 시안/점검용: 지붕 각도 바꾸기
export function setPitch(d) { PITCH = d; TAN = Math.tan(d * Math.PI / 180); COS = Math.cos(d * Math.PI / 180); }
export const SLAB = 20;         // 지붕 판 두께 (판에 수직)
export const EAVE_Y = CEIL_Y - 16; // 건물 끝에서 지붕 아래 선 높이
// 꼭대기 장식: 2.6배로 그리고 지붕 뒤에서 솟게 (12-16 작업자: 2배 크게, 지붕 뒤로)
export const TOP_S = 2.6;
const TOP_UNITS = { cross: 56, crossBall: 66, woodCross: 63, belfry: 80, spire: 102, star: 52, tree: 60, telescope: 70 }; // 장식 맨 윗끝까지 (0.9.20: 뾰족탑 위 십자가가 잘리던 것)
const topH = kind => (TOP_UNITS[kind] || 56) * TOP_S + 8;

export const BLD_WALLS = [
  { id: 'white', name: '하양', c: '#F6F4F0' },
  { id: 'board', name: '세로 판자', c: '#F3F1EC', tex: 'vboard' },
  { id: 'cream', name: '크림', c: '#F3EBDD' },
  { id: 'gray', name: '연회색', c: '#E7E6E2' },
  { id: 'wood', name: '나무 판자', c: '#DEC9AC', tex: 'hboard' },
  { id: 'stone', name: '돌벽', c: '#E2DDD4', tex: 'stone' },
];
export const BLD_ROOFS = [
  { id: 'white', name: '하양', c: '#E9E6E1' },
  { id: 'gray', name: '연회색', c: '#D3D2CF' },
  { id: 'slate', name: '푸른 슬레이트', c: '#AEB6C3' },
  { id: 'charcoal', name: '짙은 회색', c: '#77777C' },
  { id: 'clay', name: '붉은 기와', c: '#C99582' },
  { id: 'teal', name: '청록', c: '#7FA9A6' },
  { id: 'wood', name: '나무', c: '#BBA389' },
];
export const BLD_WINS = [
  { id: 'round', name: '둥근 창' },
  { id: 'arch', name: '아치 창' },
  { id: 'arch2', name: '아치 창 둘' },
  { id: 'square', name: '네모 창' },
  { id: 'bell', name: '종 창' },
  { id: 'none', name: '없음' },
];
export const BLD_TOPS = [
  { id: 'cross', name: '십자가' },
  { id: 'crossBall', name: '공 십자가' },
  { id: 'woodCross', name: '나무 십자가' },
  { id: 'belfry', name: '종탑' },
  { id: 'spire', name: '뾰족탑' },
  { id: 'star', name: '별' },
  { id: 'tree', name: '트리' },
  // 숨은 도전과제 '넷째 날'로 열림. 고르면 지붕 바깥 하늘이 오로라 밤하늘로 (0.9.19)
  { id: 'telescope', name: '천체 망원경', need: 'genesis' },
];
export const BLD_DEFAULT = { wall: 'white', roof: 'white', win: 'round', top: 'cross' };
export const bldOf = room => ({ ...BLD_DEFAULT, ...((room && room.bld) || {}) });
const find = (list, id) => list.find(x => x.id === id) || list[0];

// 건물 모양 숫자: half = 방 가운데에서 건물 끝까지 (화면에 끝이 안 나오게 부른 쪽에서 넉넉히)
export function bldGeom(RW, half, top = 'cross') {
  const cx = RW / 2, apexY = EAVE_Y - half * TAN;
  const k = SLAB / COS;               // 판 두께를 세로로 잰 값
  return { cx, half, apexY, k, innerApex: apexY + k, topY: apexY + k * 0.6 - topH(top) };
}
// 지붕 위 선(바깥) y
export const roofY = (g, x) => g.apexY + Math.abs(x - g.cx) * TAN;
// 꼭대기 장식 받침 점 (장식은 여기서 TOP_S배로 그림)
export const topBase = g => ({ x: g.cx, y: g.apexY + g.k * 0.6 });

const NIGHT = '#2B2935';
function col(c, o) { return o.dark ? mix(c, NIGHT, 0.5) : c; }

export function drawBuilding(ctx, RW, half, room, o = {}) {
  const b = bldOf(room), W = find(BLD_WALLS, b.wall), Rf = find(BLD_ROOFS, b.roof);
  const g = bldGeom(RW, half, b.top), { cx } = g;
  const wc = col(W.c, o), rc = col(Rf.c, o);
  // 방 아래(둥근 모서리 밑)까지 벽이 끝없이 이어지게 (12-16 작업자: 아래가 끊겨 보임)
  const L = cx - half - 200, R = cx + half + 200, yb = ROOM_H + 4000;
  if (b.top === 'telescope') auroraSky(ctx, g, L, R, o); // o.liveAurora: 띠는 방 화면이 따로 (움직임)
  // 벽 (박공 포함): 지붕 아래 선 밑 전부
  ctx.save();
  ctx.beginPath(); ctx.moveTo(L, roofY(g, L) + g.k); ctx.lineTo(cx, g.innerApex); ctx.lineTo(R, roofY(g, R) + g.k); ctx.lineTo(R, yb); ctx.lineTo(L, yb); ctx.closePath();
  ctx.fillStyle = wc; ctx.fill(); ctx.clip();
  wallTex(ctx, W, wc, L, g.innerApex, R - L, yb - g.innerApex);
  // 지붕 아래 그늘 (벽에 살짝)
  ctx.strokeStyle = 'rgba(56,52,58,0.06)'; ctx.lineWidth = 10; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(L, roofY(g, L) + g.k + 4); ctx.lineTo(cx, g.innerApex + 4); ctx.lineTo(R, roofY(g, R) + g.k + 4); ctx.stroke();
  ctx.restore();
  // 박공 창
  const gh = CEIL_Y - g.innerApex;
  // 지붕과 방 사이(박공)를 넉넉히 채우는 크기: 박공 높이의 약 2/3 (12-16 작업자: 창이 너무 작음)
  const WH = { round: 62, arch: 66, arch2: 62, square: 58, bell: 62 };
  if (b.win !== 'none' && gh > 40) gableWindow(ctx, b.win, cx, CEIL_Y - gh * 0.44, Math.min(2.6, gh * 0.66 / (WH[b.win] || 62)), wc, o);
  // 꼭대기 장식 (지붕 판보다 먼저: 지붕 뒤에서 솟은 모습). noTop이면 방 화면이 매 프레임 따로 그림(흔들림, 눈 쌓임)
  if (!o.noTop) { ctx.save(); ctx.translate(cx, g.apexY + g.k * 0.6); ctx.scale(TOP_S, TOP_S); topper(ctx, b.top, 0, 0, rc, wc, o); ctx.restore(); }
  roofSlab(ctx, g, L, R, rc);
  // 계절: 지붕 위 눈 (방 화면에서는 내리는 눈이 직접 쌓임 → 미리보기에서만)
  if (o.season === 'winter' && !o.noTop) snowRoof(ctx, g, L, R);
  return g;
}
// 지붕 판: 가운데 선을 두께만큼 굵게 그어서 위아래 선이 평행 (꼭대기는 둥글게)
function roofSlab(ctx, g, L, R, rc) {
  const cx = g.cx, mid = d => [[L, roofY(g, L) + g.k / 2 + d], [cx, g.apexY + g.k / 2 + d], [R, roofY(g, R) + g.k / 2 + d]];
  const stroke = (pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); };
  stroke(mid(4), SLAB, shade(rc, -0.13));
  stroke(mid(0), SLAB, rc);
  stroke(mid(-SLAB * 0.3), SLAB * 0.18, 'rgba(255,255,255,0.16)'); // 위쪽 아주 연한 빛
}
// 매 프레임: 꼭대기 장식(흔들림, 반응) + 그 앞을 덮는 꼭대기 근처 지붕 판만 다시 (0.9.19)
// fx: { ang(흔들림 각), flash(0~1, 별 반짝), lights(0~1, 트리 전구), tele(망원경 고개), t }
export function drawTopLayer(ctx, RW, half, room, o = {}, fx = {}) {
  const b = bldOf(room), Rf = find(BLD_ROOFS, b.roof), W = find(BLD_WALLS, b.wall);
  const g = bldGeom(RW, half, b.top), rc = col(Rf.c, o), wc = col(W.c, o), p = topBase(g);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(fx.ang || 0); ctx.scale(TOP_S, TOP_S); topper(ctx, b.top, 0, 0, rc, wc, { ...o, fx }); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(g.cx - 160, g.apexY - 40, 320, 140); ctx.clip(); roofSlab(ctx, g, g.cx - 400, g.cx + 400, rc); ctx.restore();
  return g;
}
// 장식 윗면 높이 지도 (장식 좌표, 받침 점 기준): 내리는 눈이 장식 위에 앉을 자리. 모양마다 한 번만 계산
const _mask = new Map();
export function topperMask(kind) {
  if (_mask.has(kind)) return _mask.get(kind);
  const S = 4, w = 120, hgt = 110, c = document.createElement('canvas'); c.width = w * S; c.height = hgt * S;
  const x = c.getContext('2d'); x.scale(S, S); x.translate(w / 2, 100);
  topper(x, kind, 0, 0, '#888888', '#999999', {});
  const d = x.getImageData(0, 0, c.width, c.height).data, ys = [];
  for (let i = 0; i < w * 2; i++) {
    const px = Math.round((i / 2) * S); let top = null;
    for (let py = 0; py < c.height; py++) if (d[(py * c.width + px) * 4 + 3] > 40) { top = py / S - 100; break; }
    ys.push(top != null && top < -2 ? top : null); // 받침(지붕 판에 가려지는 곳)은 빼고
  }
  const m = { x0: -w / 2, step: 0.5, ys };
  _mask.set(kind, m);
  return m;
}
// 오로라 밤하늘 (천체 망원경을 고르면 지붕 바깥 하늘)
function auroraSky(ctx, g, L, R, o) {
  const top = g.apexY - 3000, bot = g.apexY + 400;
  const sky = ctx.createLinearGradient(0, g.apexY - 700, 0, g.apexY + 200);
  sky.addColorStop(0, '#141733'); sky.addColorStop(0.6, '#23264D'); sky.addColorStop(1, '#3A3463');
  ctx.fillStyle = sky; ctx.fillRect(L, top, R - L, bot - top);
  const Rs = rng('aurora-stars'); ctx.fillStyle = 'rgba(255,250,225,0.85)';
  for (let i = 0; i < (R - L) / 6; i++) { ctx.globalAlpha = 0.3 + Rs() * 0.6; ctx.beginPath(); ctx.arc(L + Rs() * (R - L), g.apexY - 700 + Rs() * 800, 0.6 + Rs() * 1.3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // 오로라 빛 띠는 방 화면이 매 프레임 따로 그림(drawAurora: 천천히 흐르고 색이 번갈아 밝아짐, 0.9.20)
  if (o.aurora !== false && !o.liveAurora) drawAurora(ctx, g, L, R, 0);
}
// 오로라: 띠마다 한 번 그려 둔 그림(이음새 없이 반복)을 옆으로 흘리며 붙임. 12-17 작업자: 너무 세다 → 연하게, 색이 번갈아, 움직이게
const AUR_W = 1260, AUR_H = 300, _aur = new Map();
const AURORA = [ // [기준 높이, 출렁임, 길이, 위상, 색, 흐름 속도, 밝기 주기]
  [-230, 36, 180, 0.0, '120,235,170', 16, 0.00021],
  [-170, 28, 150, 2.2, '100,215,230', -12, 0.00017],
  [-290, 42, 170, 4.1, '190,150,240', 10, 0.00025],
  [-200, 30, 140, 1.3, '240,160,210', -14, 0.00019],
];
function auroraBand(k) {
  if (_aur.has(k)) return _aur.get(k);
  const [, amp, len, ph, c1] = AURORA[k], c = document.createElement('canvas'); c.width = AUR_W; c.height = AUR_H;
  const x = c.getContext('2d'), w = 2 * Math.PI / AUR_W;
  for (let xx = 0; xx < AUR_W; xx += 6) {
    const y0 = 60 + Math.sin(xx * w * 5 + ph) * amp + Math.sin(xx * w * 17 + ph * 2) * 10;
    const gr = x.createLinearGradient(0, y0, 0, y0 + len);
    gr.addColorStop(0, `rgba(${c1},0)`); gr.addColorStop(0.35, `rgba(${c1},${0.3 + 0.12 * Math.sin(xx * w * 23 + ph)})`); gr.addColorStop(1, `rgba(${c1},0)`);
    x.fillStyle = gr; x.fillRect(xx, y0, 6.5, len);
  }
  _aur.set(k, c);
  return c;
}
export function drawAurora(ctx, g, L, R, t) {
  AURORA.forEach(([base, , , ph, , sp, per], k) => {
    const img = auroraBand(k), a = 0.22 + 0.5 * (0.5 + 0.5 * Math.sin(t * per * 6.283 + ph * 1.7)); // 띠마다 다른 주기로 밝아졌다 흐려짐
    const y = g.apexY + base - 60 + Math.sin(t * 0.0003 + ph) * 8;
    let x0 = ((t * sp / 1000) % AUR_W + AUR_W) % AUR_W - AUR_W + Math.floor(L / AUR_W) * AUR_W;
    ctx.globalAlpha = a;
    for (let x = x0; x < R; x += AUR_W) if (x + AUR_W > L) ctx.drawImage(img, x, y);
  });
  ctx.globalAlpha = 1;
}

const STONE_RES = 3, STONE_W = 440, _stone = new Map();
function stoneTile(c) {
  if (_stone.has(c)) return _stone.get(c);
  const cv = document.createElement('canvas'); cv.width = STONE_W * STONE_RES; cv.height = 48 * STONE_RES;
  const x = cv.getContext('2d'); x.scale(STONE_RES, STONE_RES);
  const R = rng('bld-stone');
  for (let r = 0; r < 2; r++) {
    const yy = r ? 24 : 48; // 무늬는 바닥(ROOM_H)에서 위로 24씩
    // 한 줄의 돌 칸 너비 합이 무늬 폭과 딱 맞게 (이음새 없이 반복)
    const cells = []; let sum = 0; for (let i = 0; i < 10; i++) { const cw = 40 + R() * 10; cells.push(cw); sum += cw; }
    let xx = r ? -22 : 0;
    for (const cw0 of cells) {
      const cw = cw0 * STONE_W / sum, sw = cw - 4 - R() * 4;
      x.fillStyle = shade(c, (R() - 0.5) * 0.07);
      for (const ox of [-STONE_W, 0, STONE_W]) { x.beginPath(); x.roundRect(xx + 2 + ox, yy - 22, sw, 20, 7); x.fill(); }
      xx += cw;
    }
  }
  _stone.set(c, cv);
  return cv;
}
function wallTex(ctx, W, c, x, y, w, h) {
  if (W.tex === 'vboard') { ctx.fillStyle = shade(c, -0.035); for (let xx = Math.floor(x / 18) * 18; xx < x + w; xx += 18) ctx.fillRect(xx, y, 2, h); }
  if (W.tex === 'hboard') { ctx.fillStyle = shade(c, -0.05); for (let yy = ROOM_H; yy > y; yy -= 16) ctx.fillRect(x, yy, w, 2); }
  if (W.tex === 'stone') {
    // 돌벽: 한 번 그린 무늬 조각을 깔기 (0.9.20). 예전엔 매번 돌 수천 개를 그리고 시작점이 건물 폭에 따라 달라져서
    // 편집 창을 올리고 내릴 때마다 돌이 다시 배치되고 느렸음. 무늬는 방 좌표에 고정
    const pat = ctx.createPattern(stoneTile(c), 'repeat');
    pat.setTransform(new DOMMatrix().translate(0, ROOM_H).scale(1 / STONE_RES));
    ctx.save(); ctx.fillStyle = pat; ctx.fillRect(x, y, w, h); ctx.restore();
  }
}

function glass(o) { return o.night ? '#F2DC9C' : o.dark ? '#5B6273' : '#CFDBE3'; }
function gableWindow(ctx, kind, x, y, s, wc, o) {
  const trim = shade(wc, -0.13), under = shade(trim, -0.14), gl = glass(o); // 창틀이 벽보다 확실히 어둡게 (0.9.20 작업자: 창틀이 잘 안 보임)
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const arch = (ax, ay, w, h) => { ctx.beginPath(); ctx.moveTo(ax - w / 2, ay + h / 2); ctx.lineTo(ax - w / 2, ay - h / 2 + w / 2); ctx.arc(ax, ay - h / 2 + w / 2, w / 2, Math.PI, 0); ctx.lineTo(ax + w / 2, ay + h / 2); ctx.closePath(); };
  const framed = (shape, bars) => {
    ctx.fillStyle = under; ctx.save(); ctx.translate(0, 3); shape(7); ctx.fill(); ctx.restore();
    ctx.fillStyle = trim; shape(7); ctx.fill();
    ctx.fillStyle = gl; shape(0); ctx.fill();
    ctx.fillStyle = trim; bars && bars();
  };
  if (kind === 'round') framed(p => { ctx.beginPath(); ctx.arc(0, 0, 24 + p, 0, 7); }, () => { ctx.fillRect(-2, -24, 4, 48); ctx.fillRect(-24, -2, 48, 4); });
  else if (kind === 'arch') framed(p => arch(0, 4, 26 + p * 2, 52 + p * 2), () => { ctx.fillRect(-1.5, -20, 3, 50); ctx.fillRect(-13, 6, 26, 3); });
  else if (kind === 'arch2') for (const ax of [-17, 17]) framed(p => arch(ax, 6, 22 + p * 2, 48 + p * 2), () => { ctx.fillRect(ax - 1.5, -16, 3, 46); ctx.fillRect(ax - 11, 8, 22, 3); });
  else if (kind === 'square') framed(p => { ctx.beginPath(); ctx.roundRect(-20 - p, -22 - p, 40 + p * 2, 44 + p * 2, 4 + p * 0.5); }, () => { ctx.fillRect(-1.5, -22, 3, 44); ctx.fillRect(-20, -1.5, 40, 3); });
  else if (kind === 'bell') {
    framed(p => arch(0, 4, 34 + p * 2, 54 + p * 2), null);
    ctx.fillStyle = o.dark ? '#3A3846' : shade(wc, -0.22); arch(0, 4, 34, 54); ctx.fill();
    bellShape(ctx, 0, -8, 1, '#B89A62');
  }
  ctx.restore();
}
function bellShape(ctx, x, y, s, c) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = shade(c, -0.25); ctx.fillRect(-1, -12, 2, 8);
  const p = dy => { ctx.beginPath(); ctx.moveTo(-11, 12 + dy); ctx.quadraticCurveTo(-10, -6 + dy, 0, -6 + dy); ctx.quadraticCurveTo(10, -6 + dy, 11, 12 + dy); ctx.closePath(); };
  ctx.fillStyle = shade(c, -0.15); p(2); ctx.fill(); ctx.fillStyle = c; p(0); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 13, 3, 0, 7); ctx.fill();
  ctx.restore();
}

function snowRoof(ctx, g, L, R) {
  const Rn = rng('bld-snow');
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  const n = 60;
  for (let i = 0; i <= n; i++) { const x = L + (R - L) * i / n; ctx.lineTo(x, roofY(g, x) - 5 - Rn() * 4 - (Math.abs(x - g.cx) < 20 ? 2 : 0)); }
  for (let i = n; i >= 0; i--) { const x = L + (R - L) * i / n; ctx.lineTo(x, roofY(g, x) + 3); }
  ctx.closePath(); ctx.fill();
}

// 꼭대기 장식: (x, y)가 지붕 꼭대기
function topper(ctx, kind, x, y, rc, wc, o) {
  const dark = shade(rc, -0.3), metal = col('#A79E92', o);
  const rr = (c, ...rs) => { ctx.fillStyle = shade(c, -0.14); ctx.beginPath(); for (const [a, b, w, h, r] of rs) ctx.roundRect(a, b + 2.5, w, h, r); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); for (const [a, b, w, h, r] of rs) ctx.roundRect(a, b, w, h, r); ctx.fill(); };
  const cross = (cx, cy, s, c) => rr(c, [cx - 3.2 * s, cy - 40 * s, 6.4 * s, 40 * s, 3 * s], [cx - 12 * s, cy - 30 * s, 24 * s, 6.4 * s, 3 * s]);
  if (kind === 'cross') { rr(dark, [x - 4, y - 14, 8, 16, 3]); cross(x, y - 12, 1, metal); }
  else if (kind === 'crossBall') { rr(dark, [x - 3, y - 12, 6, 14, 3]); ctx.fillStyle = shade(metal, -0.14); ctx.beginPath(); ctx.arc(x, y - 16 + 2, 7, 0, 7); ctx.fill(); ctx.fillStyle = metal; ctx.beginPath(); ctx.arc(x, y - 16, 7, 0, 7); ctx.fill(); cross(x, y - 21, 1, metal); }
  else if (kind === 'woodCross') { rr(col('#D8D0C2', o), [x - 9, y - 16, 18, 18, 4]); cross(x, y - 14, 1.15, col('#B65E50', o)); }
  else if (kind === 'belfry') {
    const c = shade(wc, -0.02);
    rr(c, [x - 15, y - 34, 4, 34, 2], [x + 11, y - 34, 4, 34, 2]);
    ctx.save(); ctx.translate(x, y - 28); ctx.rotate((o.fx && o.fx.bell) || 0); ctx.translate(-x, -(y - 28)); bellShape(ctx, x, y - 20, 0.7, col('#B89A62', o)); ctx.restore();
    ctx.fillStyle = shade(rc, -0.13); ctx.beginPath(); ctx.moveTo(x - 22, y - 30); ctx.quadraticCurveTo(x - 12, y - 46, x, y - 60); ctx.quadraticCurveTo(x + 12, y - 46, x + 22, y - 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rc; ctx.beginPath(); ctx.moveTo(x - 22, y - 33); ctx.quadraticCurveTo(x - 12, y - 49, x, y - 63); ctx.quadraticCurveTo(x + 12, y - 49, x + 22, y - 33); ctx.closePath(); ctx.fill();
    rr(dark, [x - 1.5, y - 76, 3, 14, 1.5], [x - 5, y - 72, 10, 3, 1.5]);
  } else if (kind === 'spire') {
    const c = shade(wc, -0.03);
    rr(c, [x - 15, y - 40, 30, 42, 3]);
    ctx.fillStyle = col('#5E5A63', o); ctx.beginPath(); ctx.moveTo(x - 6, y - 14); ctx.lineTo(x - 6, y - 26); ctx.arc(x, y - 26, 6, Math.PI, 0); ctx.lineTo(x + 6, y - 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(rc, -0.13); ctx.beginPath(); ctx.moveTo(x - 19, y - 38); ctx.lineTo(x, y - 80); ctx.lineTo(x + 19, y - 38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rc; ctx.beginPath(); ctx.moveTo(x - 19, y - 41); ctx.lineTo(x, y - 82); ctx.lineTo(x + 19, y - 41); ctx.closePath(); ctx.fill();
    cross(x, y - 80, 0.45, metal);
  } else if (kind === 'star') {
    const cy = y - 30, r1 = 18, r2 = 8, c = col('#EFCB70', o);
    const path = dy => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r2 : r1; ctx.lineTo(x + Math.cos(a) * r, cy + dy + Math.sin(a) * r); } ctx.closePath(); };
    rr(dark, [x - 3, y - 14, 6, 16, 3]);
    const fl = (o.fx && o.fx.flash) || 0;
    if (fl > 0) { const gg = ctx.createRadialGradient(x, cy, 0, x, cy, 40); gg.addColorStop(0, `rgba(255,236,150,${0.7 * fl})`); gg.addColorStop(1, 'rgba(255,236,150,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, cy, 40, 0, 7); ctx.fill(); }
    ctx.fillStyle = shade(c, -0.14); path(2.5); ctx.fill(); ctx.fillStyle = fl > 0 ? mix(c, '#FFF8D8', fl * 0.7) : c; path(0); ctx.fill();
  } else if (kind === 'telescope') {
    // 천체 망원경 (0.9.20 작업자: 과학 장비 느낌, 흰색+검정, 더 자세하게): 검은 삼각대 + 흰 적도의 받침 + 균형추 + 흰 경통/검은 후드/파인더
    const W = col('#F4F3EF', o), Wd = col('#D9D8D3', o), K = col('#2C2D33', o), Kl = col('#4A4B53', o), M = col('#B9BCC2', o), tilt = (o.fx && o.fx.tele) || 0, a = -0.6 + tilt;
    ctx.lineCap = 'round';
    // 삼각대 (검정) + 다리 사이 받침
    ctx.strokeStyle = K; ctx.lineWidth = 2.8;
    for (const ex of [-15, -3, 15]) { ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x + ex, y); ctx.stroke(); }
    ctx.strokeStyle = Kl; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 8, y - 10); ctx.lineTo(x + 8, y - 10); ctx.stroke();
    rr(W, [x - 4.5, y - 13, 9, 3, 1.5]); // 받침 접시
    // 적도의 머리 (흰색) + 균형추 축 (경통과 반대쪽 아래로)
    ctx.save(); ctx.translate(x, y - 30); ctx.rotate(a);
    ctx.strokeStyle = M; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-3, 20); ctx.stroke();
    rr(K, [-7.5, 11, 9, 4.5, 1.5], [-7.2, 16.5, 8.4, 4, 1.5]); // 균형추 두 개
    ctx.restore();
    rr(W, [x - 5, y - 27, 10, 6, 2]); rr(Wd, [x - 3.5, y - 33, 7, 7, 2.5]);
    // 경통
    ctx.save(); ctx.translate(x, y - 31); ctx.rotate(a);
    rr(K, [-27, -2.6, 6, 5.2, 1.5]); rr(Kl, [-30, -6.5, 4, 7, 1.2]); // 초점 장치 + 대각 접안렌즈
    ctx.fillStyle = Kl; ctx.fillRect(-21.5, 2.6, 2, 3.4); // 초점 손잡이
    rr(W, [-21, -5.5, 46, 11, 5.5]);
    ctx.fillStyle = Wd; ctx.beginPath(); ctx.roundRect(-21, 1.5, 46, 4, [0, 0, 5.5, 5.5]); ctx.fill(); // 경통 아래 그늘
    ctx.fillStyle = K; ctx.fillRect(-9, -6.6, 2.6, 13.2); ctx.fillRect(9, -6.6, 2.6, 13.2); // 경통 고리
    ctx.fillStyle = Kl; ctx.fillRect(-1, -5.5, 6, 0.9); // 이름 띠
    rr(K, [24, -7, 14, 14, 3]); // 이슬 후드 (검정)
    ctx.fillStyle = col('#8FA6C9', o); ctx.beginPath(); ctx.ellipse(38, 0, 1.6, 5, 0, 0, 7); ctx.fill(); // 대물렌즈 반짝
    // 파인더 (작은 흰 통, 검은 앞)
    ctx.fillStyle = K; ctx.fillRect(-4, -8.2, 1.6, 3); ctx.fillRect(6, -8.2, 1.6, 3);
    rr(W, [-7, -12.8, 17, 4.8, 2.4]); rr(K, [9, -13.3, 4, 5.8, 1.5]);
    ctx.restore();
  } else if (kind === 'tree') {
    const cy = y - 6;
    ctx.fillStyle = col('#9C7B5E', o); ctx.fillRect(x - 3, cy - 6, 6, 8);
    for (const [w, hh, yy] of [[36, 20, -4], [28, 18, -17], [18, 16, -28]]) {
      ctx.fillStyle = col('#5E8E6D', o); ctx.beginPath(); ctx.moveTo(x - w / 2, cy + yy + 2.5); ctx.lineTo(x, cy + yy - hh + 2.5); ctx.lineTo(x + w / 2, cy + yy + 2.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col('#76A585', o); ctx.beginPath(); ctx.moveTo(x - w / 2, cy + yy); ctx.lineTo(x, cy + yy - hh); ctx.lineTo(x + w / 2, cy + yy); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = col('#EFCB70', o); ctx.beginPath(); ctx.arc(x, cy - 46, 4, 0, 7); ctx.fill();
    const li = (o.fx && o.fx.lights) || 0, tt = (o.fx && o.fx.t) || 0;
    [[-8, -9, '#E07F7F'], [6, -20, '#EFCB70'], [-3, -27, '#8CB8DE'], [10, -6, '#E8A8C4']].forEach(([dx, dy, c], i) => {
      const on = li > 0 ? (Math.floor(tt / 160) + i) % 2 : 1;
      if (li > 0 && on) { ctx.fillStyle = 'rgba(255,240,180,0.5)'; ctx.beginPath(); ctx.arc(x + dx, cy + dy, 5, 0, 7); ctx.fill(); }
      ctx.fillStyle = li > 0 && !on ? shade(c, -0.35) : col(c, o); ctx.beginPath(); ctx.arc(x + dx, cy + dy, 2.4, 0, 7); ctx.fill();
    });
  }
}

// 고르기 칸에 쓰는 작은 미리보기 (그 부분만)
export function bldPreview(part, id, room, size = 52) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2; c.className = 'fur-prev';
  const x = c.getContext('2d'); const b = { ...bldOf(room), [part]: id };
  const W = find(BLD_WALLS, b.wall), Rf = find(BLD_ROOFS, b.roof);
  x.scale(size * 2 / 120, size * 2 / 120);
  if (part === 'wall') { x.fillStyle = W.c; x.beginPath(); x.roundRect(12, 12, 96, 96, 18); x.fill(); x.save(); x.clip(); wallTex(x, W, W.c, 12, 12, 96, 96); x.restore(); x.fillStyle = shade(W.c, -0.13); x.fillRect(12, 104, 96, 4); }
  else if (part === 'roof') { x.lineJoin = 'round'; x.lineWidth = 18; x.strokeStyle = shade(Rf.c, -0.13); x.beginPath(); x.moveTo(6, 96); x.lineTo(60, 64); x.lineTo(114, 96); x.stroke(); x.strokeStyle = Rf.c; x.beginPath(); x.moveTo(6, 92); x.lineTo(60, 60); x.lineTo(114, 92); x.stroke(); }
  else if (part === 'win') { x.fillStyle = W.c; x.beginPath(); x.roundRect(10, 10, 100, 100, 18); x.fill(); if (id !== 'none') gableWindow(x, id, 60, 62, 1.15, W.c, {}); else { x.fillStyle = shade(W.c, -0.2); x.font = '22px sans-serif'; x.textAlign = 'center'; x.fillText('—', 60, 68); } }
  else if (part === 'top') { x.save(); x.translate(0, 8); x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = Rf.c; x.beginPath(); x.moveTo(20, 118); x.lineTo(60, 96); x.lineTo(100, 118); x.stroke(); topper(x, id, 60, 96, Rf.c, W.c, {}); x.restore(); }
  return c;
}

// 전체 목록 미니어처: 건물 겉모습만 (방 자리에 문과 창). 눌러 들어가야 방이 보임 (12-16 작업자)
export function drawFacade(ctx, RW, room, o = {}) {
  const b = bldOf(room), W = find(BLD_WALLS, b.wall), wc = col(W.c, o);
  const x0 = -12, x1 = RW + 12, w = x1 - x0, cx = RW / 2;
  ctx.fillStyle = wc; ctx.fillRect(x0 - 2, CEIL_Y - 30, w + 4, ROOM_H - CEIL_Y + 30);
  ctx.save(); ctx.beginPath(); ctx.rect(x0 - 2, CEIL_Y - 30, w + 4, ROOM_H - CEIL_Y + 30); ctx.clip(); wallTex(ctx, W, wc, x0 - 2, CEIL_Y - 30, w + 4, ROOM_H - CEIL_Y + 30); ctx.restore();
  ctx.fillStyle = shade(wc, -0.07); ctx.fillRect(x0 - 2, ROOM_H + 2, w + 4, 14);
  // 문 (아치, 나무)
  const dw = 120, dh = 210, dy = ROOM_H + 2, door = col('#B48A64', o), trim = shade(wc, -0.12);
  const arch = (ax, top, ww, hh) => { ctx.beginPath(); ctx.moveTo(ax - ww / 2, top + hh); ctx.lineTo(ax - ww / 2, top + ww / 2); ctx.arc(ax, top + ww / 2, ww / 2, Math.PI, 0); ctx.lineTo(ax + ww / 2, top + hh); ctx.closePath(); };
  ctx.fillStyle = trim; arch(cx, dy - dh - 14, dw + 28, dh + 14); ctx.fill();
  ctx.fillStyle = shade(door, -0.14); arch(cx, dy - dh + 4, dw, dh - 4); ctx.fill();
  ctx.fillStyle = door; arch(cx, dy - dh, dw, dh - 4); ctx.fill();
  ctx.fillStyle = shade(door, -0.12); ctx.fillRect(cx - 2, dy - dh + dw / 2, 4, dh - dw / 2);
  ctx.fillStyle = shade(door, -0.35); ctx.beginPath(); ctx.arc(cx - 14, dy - dh * 0.42, 5, 0, 7); ctx.arc(cx + 14, dy - dh * 0.42, 5, 0, 7); ctx.fill();
  // 양옆 아치 창 (방 넓이만큼 몇 개)
  const n = Math.max(1, Math.round((RW - 200) / 220)), gl = glass(o);
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = cx + side * (dw / 2 + 70 + i * ((RW / 2 - dw / 2 - 90) / n) + 40);
    ctx.fillStyle = shade(trim, -0.1); arch(x, 120 + 4, 76, 190); ctx.fill();
    ctx.fillStyle = trim; arch(x, 120, 76, 190); ctx.fill();
    ctx.fillStyle = gl; arch(x, 132, 56, 166); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(x - 2.5, 140, 5, 158); ctx.fillRect(x - 28, 220, 56, 5);
  }
}

// 전체 목록 '내 집' 미니미 (0.9.20, 12-17 작업자: SD 캐릭터처럼 몸집은 작고 지붕/창/꼭대기 장식은 크게)
// 좌표: 가로 200 기준, 바닥 y 250. 돌려주는 값 = 그림이 차지하는 범위 (맞춰 줄이기용)
export const MINI_TOP_S = 1.8;
export function miniHomeBox(room) { const b = bldOf(room); return { x: 2, y: 84 - (TOP_UNITS[b.top] || 56) * MINI_TOP_S - 2, w: 196, h: 0, bottom: 246 }; }
export function drawMiniHome(ctx, room, o = {}) {
  const b = bldOf(room), W = find(BLD_WALLS, b.wall), Rf = find(BLD_ROOFS, b.roof);
  const wc = col(W.c, o), rc = col(Rf.c, o), cx = 100, bot = 236;
  const apex = 84, eaveY = 178, eaveX = 78; // 지붕 선: 꼭대기 (100, 84) → 처마 (22 / 178, 178). 12-17 작업자: 양옆 처마 짧게
  const bx0 = 36, bx1 = 164;
  // 바닥 그림자
  ctx.fillStyle = o.dark ? 'rgba(0,0,0,0.18)' : 'rgba(90,80,70,0.08)';
  ctx.beginPath(); ctx.ellipse(cx, bot + 4, 82, 7, 0, 0, 7); ctx.fill();
  // 꼭대기 장식 (지붕 뒤)
  ctx.save(); ctx.translate(cx, apex + 6); ctx.scale(MINI_TOP_S, MINI_TOP_S); topper(ctx, b.top, 0, 0, rc, wc, o); ctx.restore();
  // 몸통 + 박공 (한 덩어리, 통통하게 둥근 모서리)
  const body = () => { ctx.beginPath(); ctx.moveTo(bx0, bot - 12); ctx.lineTo(bx0, 150); ctx.lineTo(cx, 96); ctx.lineTo(bx1, 150); ctx.lineTo(bx1, bot - 12); ctx.quadraticCurveTo(bx1, bot, bx1 - 12, bot); ctx.lineTo(bx0 + 12, bot); ctx.quadraticCurveTo(bx0, bot, bx0, bot - 12); ctx.closePath(); };
  ctx.fillStyle = shade(wc, -0.13); ctx.save(); ctx.translate(0, 4); body(); ctx.fill(); ctx.restore();
  ctx.fillStyle = wc; body(); ctx.fill();
  ctx.save(); body(); ctx.clip(); wallTex(ctx, W, wc, bx0, 90, bx1 - bx0, bot - 90); ctx.restore();
  // 지붕: 두꺼운 판, 처마 크게
  const roof = (dy, c) => { ctx.strokeStyle = c; ctx.lineWidth = 26; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - eaveX, eaveY + dy); ctx.lineTo(cx, apex + dy); ctx.lineTo(cx + eaveX, eaveY + dy); ctx.stroke(); };
  roof(5, shade(rc, -0.14)); roof(0, rc);
  ctx.strokeStyle = shade(rc, 0.08); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx - eaveX + 6, eaveY - 13); ctx.lineTo(cx, apex - 10); ctx.lineTo(cx + eaveX - 6, eaveY - 13); ctx.stroke(); // 윗면 밝은 줄
  // 박공 창 (크게)
  // 박공 창: 지붕 판 아래 선에 닿지 않는 가장 큰 크기 (12-17 작업자: 창이 지붕을 뚫음)
  if (b.win !== 'none') {
    const WB = { round: [23, -31, 34], arch: [20, -29, 40], arch2: [35, -25, 40], square: [27, -29, 32], bell: [24, -30, 41] }; // 반 폭, 위, 아래 (틀/그늘 포함, 1배)
    const [a, t0, b0] = WB[b.win] || WB.round, slope = (eaveY - apex) / eaveX, edge = apex + 13 * Math.hypot(1, slope) + 3, floorY = 182;
    const k = Math.min(1.1, (floorY - edge) / (b0 - t0 + slope * a));
    gableWindow(ctx, b.win, cx, floorY - b0 * k, k, wc, o);
  }
  // 문 (크게, 아치)
  const trim = shade(wc, -0.12), door = col('#B48A64', o);
  const arch = (ax, top, ww, hh) => { ctx.beginPath(); ctx.moveTo(ax - ww / 2, top + hh); ctx.lineTo(ax - ww / 2, top + ww / 2); ctx.arc(ax, top + ww / 2, ww / 2, Math.PI, 0); ctx.lineTo(ax + ww / 2, top + hh); ctx.closePath(); };
  const dw = 34, dh = 42, dt = bot - dh;
  ctx.fillStyle = trim; arch(cx, dt - 6, dw + 12, dh + 6); ctx.fill();
  ctx.fillStyle = shade(door, -0.14); arch(cx, dt + 3, dw, dh - 3); ctx.fill();
  ctx.fillStyle = door; arch(cx, dt, dw, dh - 3); ctx.fill();
  ctx.fillStyle = shade(door, -0.12); ctx.fillRect(cx - 1, dt + dw / 2, 2, dh - dw / 2 - 3);
  ctx.fillStyle = shade(door, -0.35); ctx.beginPath(); ctx.arc(cx - 6, dt + dh * 0.58, 2.2, 0, 7); ctx.arc(cx + 6, dt + dh * 0.58, 2.2, 0, 7); ctx.fill();
  // 양옆 창 (크게, 아치)
  const gl = glass(o);
  for (const x of [cx - 43, cx + 43]) {
    ctx.fillStyle = shade(trim, -0.1); arch(x, 188 + 3, 30, 36); ctx.fill();
    ctx.fillStyle = trim; arch(x, 188, 30, 36); ctx.fill();
    ctx.fillStyle = gl; arch(x, 193, 21, 27); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(x - 1.2, 196, 2.4, 24); ctx.fillRect(x - 10.5, 206, 21, 2.4);
  }
}
