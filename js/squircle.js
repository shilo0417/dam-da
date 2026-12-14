// 가변 곡률(애플식 둥근 네모): 모서리가 직선에서 곡선으로 서서히 이어지는 모양.
// 크롬(갤럭시)은 CSS corner-shape: squircle로 바로 그림. 사파리(아이폰/아이패드)는 아직 지원하지 않아서
// 같은 모양(초타원, 지수 4)을 SVG로 그려 배경/테두리/그림자를 대신 그림.
// 알약 모양(999px)과 동그라미(50%)는 원래 모양 그대로라서 대상이 아님.

// 가변 곡률 대상 (app.css의 '가변 곡률' 목록과 같게)
export const SQ_SEL = [
  '.notice', '.field', '.stage', '.act', '.kind-btn', '.clip-note', '.sheet', '.dialog', '.ach-pop', '.empty-cell', '.rec-item', '.cal-day',
  '.empty-note', '.font-sample', '.ach-item', '.code', '.warn', '.img-cell', '.seat-lock', '.year-card', '.msg', '.inbox-item', '.server-card',
  '.tut-tip', '.edit-dock', '.visit-stage', '.locked-row', '.cat-item', '.cat-lock', '.preset', '.wall-sw', '.floor-sw', '.notice-card',
  '.visit-room', '.room-host', '.dp-day', '.rotate-phone', '.zoom-card', '.update-card', '.album-th-img',
].join(', ');
// 안쪽 내용(그림, 캔버스)까지 같은 모양으로 잘라야 하는 것
const CLIP_SEL = '.img-cell, .room-host, .visit-room, .wall-sw, .floor-sw, .album-th-img';

// ?sqpoly: 크롬에서도 사파리용 대신 그리기를 켜서 점검
export const nativeSq = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('corner-shape', 'squircle') && !/[?&]sqpoly/.test(location.search);

// 모서리 한 개의 점들. n=4: 가변 곡률, n=2: 원호. off: 바깥(+)/안쪽(-)으로 평행 이동 (튜토리얼 강조 테두리용)
function cornerPts(cx, cy, sx, sy, rx, ry, n, off, out, rev) {
  const N = 14, e = 2 / n;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI / 2;
    const c = Math.cos(t), s = Math.sin(t);
    const u = Math.pow(c, e), v = Math.pow(s, e); // |u|^n + |v|^n = 1
    // 법선 = 기울기 (u^(n-1), v^(n-1)), 가로세로 반지름이 다르면 그만큼 보정
    let nx = Math.pow(u, n - 1) / (rx || 1), ny = Math.pow(v, n - 1) / (ry || 1);
    if (!rx && !ry) { nx = c; ny = s; }
    const L = Math.hypot(nx, ny) || 1;
    pts.push([cx + sx * (rx * u + off * nx / L), cy + sy * (ry * v + off * ny / L)]);
  }
  if (rev) pts.reverse();
  out.push(...pts);
}

// w×h 상자의 둥근 네모 경로 (radii: [왼위, 오른위, 오른아래, 왼아래], 각각 숫자 또는 [가로, 세로])
export function shapePath(x, y, w, h, radii, { n = 4, off = 0 } = {}) {
  let R = radii.map(r => Array.isArray(r) ? [...r] : [r, r]);
  // CSS처럼: 이웃한 모서리 합이 변보다 길면 모두 같은 비율로 줄임
  const f = Math.min(1,
    w / ((R[0][0] + R[1][0]) || 1), w / ((R[3][0] + R[2][0]) || 1),
    h / ((R[0][1] + R[3][1]) || 1), h / ((R[1][1] + R[2][1]) || 1));
  R = R.map(([a, b]) => [Math.max(0, a * f), Math.max(0, b * f)]);
  const pts = [];
  // 왼위 (왼쪽 변 → 위 변)
  cornerPts(x + R[0][0], y + R[0][1], -1, -1, R[0][0], R[0][1], n, off, pts, false);
  // 오른위 (위 변 → 오른 변)
  cornerPts(x + w - R[1][0], y + R[1][1], 1, -1, R[1][0], R[1][1], n, off, pts, true);
  // 오른아래
  cornerPts(x + w - R[2][0], y + h - R[2][1], 1, 1, R[2][0], R[2][1], n, off, pts, false);
  // 왼아래
  cornerPts(x + R[3][0], y + h - R[3][1], -1, 1, R[3][0], R[3][1], n, off, pts, true);
  return 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z';
}

// 계산된 스타일에서 모서리 반지름 4개 (px)
export function radiiOf(cs, w, h) {
  return ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(k => {
    const v = cs['border' + k + 'Radius'].split(' ');
    const p = (s, base) => s.endsWith('%') ? base * parseFloat(s) / 100 : parseFloat(s) || 0;
    return [p(v[0], w), p(v[1] || v[0], h)];
  });
}
// 알약/동그라미(반지름이 짧은 변의 절반 이상)는 원호로
export function isRoundish(radii, w, h) {
  return radii.every(([a, b]) => a >= Math.min(w, h) / 2 - 0.5 && b >= Math.min(w, h) / 2 - 0.5);
}

// ---------- 사파리용 대신 그리기 ----------
const enc = s => 'url("data:image/svg+xml,' + s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E') + '")';
const tracked = new Set();
let ro = null, mo = null, queued = new Set(), rafId = 0;

function parseShadow(s) {
  if (!s || s === 'none') return null;
  // 첫 번째 그림자만 (색 안의 쉼표는 건너뜀)
  const first = s.split(/,(?![^(]*\))/)[0].trim();
  const color = (first.match(/(rgba?\([^)]*\)|#[0-9a-f]+|[a-z]+)/i) || [])[0];
  const nums = first.replace(color, '').trim().split(/\s+/).filter(x => /px$|^0$/.test(x)).map(parseFloat);
  return { inset: /inset/.test(first), x: nums[0] || 0, y: nums[1] || 0, blur: nums[2] || 0, spread: nums[3] || 0, color };
}

function render(el) {
  if (!el.isConnected) { untrack(el); return; }
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) return;
  // 원래 스타일을 읽으려고 잠깐 대신 그리기를 끔 (전환 효과가 생기지 않게)
  el.classList.add('sq-measure');
  el.classList.remove('sq-on', 'sq-clip');
  el.style.backgroundImage = el.style.backgroundSize = el.style.backgroundPosition = el.style.backgroundRepeat = el.style.backgroundOrigin = el.style.filter = el.style.clipPath = '';
  const cs = getComputedStyle(el);
  const radii = radiiOf(cs, w, h);
  const bw = ['Top', 'Right', 'Bottom', 'Left'].map(k => cs['border' + k + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + k + 'Width']) || 0);
  const st = {
    bg: cs.backgroundColor, img: cs.backgroundImage, size: cs.backgroundSize, pos: cs.backgroundPosition, rep: cs.backgroundRepeat, origin: cs.backgroundOrigin,
    bc: cs.borderTopColor, bstyle: cs.borderTopStyle, shadow: parseShadow(cs.boxShadow), filter: cs.filter,
  };
  const skip = radii.every(([a]) => a < 0.5) || isRoundish(radii, w, h);
  if (skip) { el.__sqR = null; el.classList.remove('sq-measure'); return; }
  el.__sqR = radii; // 튜토리얼 강조가 원래 반지름을 알 수 있게 (대신 그리는 동안 CSS 반지름은 0)
  const clip = el.matches(CLIP_SEL) || st.img !== 'none' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
  // SVG: 배경(채움) + 테두리
  const out = shapePath(0, 0, w, h, radii);
  let svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>`;
  if (!clip && !/rgba\(0, 0, 0, 0\)|transparent/.test(st.bg)) svg += `<path d='${out}' fill='${st.bg}'/>`;
  const uniform = bw.every(b => Math.abs(b - bw[0]) < 0.01);
  if (bw.some(b => b > 0) && !/rgba\(0, 0, 0, 0\)|transparent/.test(st.bc)) {
    if (uniform && (st.bstyle === 'dashed' || st.bstyle === 'dotted')) {
      const b = bw[0], mid = shapePath(b / 2, b / 2, w - b, h - b, radii.map(([a, c]) => [Math.max(0, a - b / 2), Math.max(0, c - b / 2)]));
      const dash = st.bstyle === 'dashed' ? `${(b * 3).toFixed(1)} ${(b * 2.4).toFixed(1)}` : `0 ${(b * 2).toFixed(1)}`;
      svg += `<path d='${mid}' fill='none' stroke='${st.bc}' stroke-width='${b}' stroke-dasharray='${dash}' stroke-linecap='${st.bstyle === 'dotted' ? 'round' : 'butt'}'/>`;
    } else {
      const [t, r, b, l] = bw;
      const inner = shapePath(l, t, w - l - r, h - t - b, radii.map(([a, c], i) => {
        const sx = i === 0 || i === 3 ? l : r, sy = i < 2 ? t : b;
        return [Math.max(0, a - sx), Math.max(0, c - sy)];
      }));
      svg += `<path d='${out}${inner}' fill='${st.bc}' fill-rule='evenodd'/>`;
    }
  }
  // 안쪽 그림자가 테두리 대신 쓰인 경우 (달력의 고른 날)
  const sh = st.shadow;
  if (sh && sh.inset && !sh.blur && sh.spread > 0) {
    const s = sh.spread;
    const inner = shapePath(s, s, w - 2 * s, h - 2 * s, radii.map(([a, c]) => [Math.max(0, a - s), Math.max(0, c - s)]));
    svg += `<path d='${out}${inner}' fill='${sh.color}' fill-rule='evenodd'/>`;
  }
  svg += '</svg>';
  el.classList.add(clip ? 'sq-clip' : 'sq-on');
  if (clip) {
    el.style.clipPath = `path('${out}')`;
    el.style.backgroundImage = enc(svg) + (st.img !== 'none' ? ', ' + st.img : '');
    const multi = (v, d) => st.img !== 'none' ? d + ', ' + v : d;
    el.style.backgroundSize = multi(st.size, '100% 100%');
    el.style.backgroundPosition = multi(st.pos, '0 0');
    el.style.backgroundRepeat = multi(st.rep, 'no-repeat');
    el.style.backgroundOrigin = multi(st.origin, 'border-box');
  } else {
    el.style.backgroundImage = enc(svg);
    el.style.backgroundSize = '100% 100%'; el.style.backgroundPosition = '0 0'; el.style.backgroundRepeat = 'no-repeat'; el.style.backgroundOrigin = 'border-box';
    // 바깥 그림자는 모양을 따라가는 drop-shadow로
    const ds = sh && !sh.inset ? `drop-shadow(${sh.x}px ${sh.y}px ${sh.blur / 2}px ${sh.color})` : '';
    const f = [st.filter !== 'none' ? st.filter : '', ds].filter(Boolean).join(' ');
    el.style.filter = f;
  }
  el.classList.remove('sq-measure');
}

function queue(el) { queued.add(el); if (!rafId) rafId = requestAnimationFrame(flush); }
function flush() {
  rafId = 0;
  const list = [...queued]; queued.clear();
  list.forEach(render);
}
function track(el) {
  if (tracked.has(el)) return;
  tracked.add(el); ro.observe(el); queue(el);
}
function untrack(el) { tracked.delete(el); ro && ro.unobserve(el); }
function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.matches(SQ_SEL)) track(root);
  root.querySelectorAll(SQ_SEL).forEach(track);
}
export function refreshSquircles(root = document) {
  if (nativeSq) return;
  tracked.forEach(el => { if (!el.isConnected) untrack(el); else if (root === document || root.contains(el)) queue(el); });
}

export function startSquircles() {
  if (nativeSq || typeof ResizeObserver === 'undefined') return;
  document.documentElement.classList.add('sq-poly');
  ro = new ResizeObserver(es => es.forEach(e => queue(e.target)));
  mo = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'childList') { m.addedNodes.forEach(scan); m.removedNodes.forEach(n => { if (n.nodeType === 1) { if (tracked.has(n)) untrack(n); n.querySelectorAll && n.querySelectorAll(SQ_SEL).forEach(untrack); } }); }
      else if (m.type === 'attributes') {
        const t = m.target;
        if (t.classList.contains('sq-measure')) continue;
        // 우리가 바꾼 sq-* 클래스만 달라졌으면 무시
        const a = (m.oldValue || '').split(/\s+/).filter(c => !c.startsWith('sq-')).sort().join(' ');
        const b = [...t.classList].filter(c => !c.startsWith('sq-')).sort().join(' ');
        if (a === b && m.attributeName === 'class') continue;
        if (t === document.documentElement || t === document.body) refreshSquircles();
        else { if (tracked.has(t)) queue(t); t.querySelectorAll && t.querySelectorAll(SQ_SEL).forEach(e => tracked.has(e) && queue(e)); }
      }
    }
  });
  mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-view'], attributeOldValue: true });
  // 글자칸 강조 테두리 (:focus) 색이 바뀜
  addEventListener('focusin', e => tracked.has(e.target) && queue(e.target));
  addEventListener('focusout', e => tracked.has(e.target) && queue(e.target));
  scan(document.body);
}
