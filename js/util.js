// 공용 도구 모음

// append(조건 ? 요소 : null) 처럼 쓰면 화면에 "null" 글자가 찍히는 문제 방지
for (const P of [Element.prototype, DocumentFragment.prototype]) {
  const orig = P.append;
  P.append = function (...nodes) { return orig.apply(this, nodes.filter(n => n != null && n !== false)); };
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = {
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutCubic: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: t => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};

// 시드가 있는 난수 (같은 요소는 항상 같은 모양)
export function rng(seed) {
  let s = 0;
  const str = String(seed);
  for (let i = 0; i < str.length; i++) s = (Math.imul(31, s) + str.charCodeAt(i)) | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(str) {
  let s = 0;
  for (let i = 0; i < str.length; i++) s = (Math.imul(31, s) + str.charCodeAt(i)) | 0;
  return Math.abs(s);
}

// 날짜
export const pad = n => String(n).padStart(2, '0');
export function ymd(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export function prettyDate(s) { const d = parseYmd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`; }

// 한국어 이름 → 성을 뺀 이름
const TWO_SURNAMES = ['남궁', '황보', '제갈', '사공', '선우', '서문', '독고', '동방', '어금', '망절', '무본', '장곡'];
export function givenName(full) {
  const n = (full || '').trim().replace(/\s+/g, '');
  if (n.length <= 1) return n;
  if (n.length >= 4 && TWO_SURNAMES.includes(n.slice(0, 2))) return n.slice(2);
  if (n.length === 2) return n.slice(1);
  return n.slice(1);
}

// 글자 수 세기 (한글 한 글자 = 1)
export const chars = s => [...(s || '')];
// 제목 글자 수: 띄어쓰기는 세지 않음
export function titleLen(s) { return chars(s || '').filter(c => c.trim()).length; }
// 띄어쓰기 빼고 n자까지 남김 (ell이면 넘칠 때 끝을 '…'로). 띄어쓰기가 여러 개 이어지면 하나로
export function cutTitle(s, n, ell = true) {
  const c = chars(String(s || '').replace(/\s+/g, ' ').trimStart());
  if (titleLen(c.join('')) <= n) return c.join('');
  const keep = ell ? Math.max(1, n - 1) : n; let k = 0, out = '';
  for (const ch of c) { if (ch.trim()) { if (k >= keep) break; k++; } out += ch; }
  return ell ? out.trimEnd() + '…' : out;
}
export function cut(s, n) { const c = chars(s); return c.length <= n ? s : c.slice(0, Math.max(1, n - 1)).join('') + '…'; }

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

export function vibrate(ms = 10) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

export function hexToRgb(hex) {
  const v = hex.replace('#', '');
  const n = parseInt(v.length === 3 ? v.split('').map(c => c + c).join('') : v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) { return '#' + [r, g, b].map(x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join(''); }
export function shade(hex, amt) { // amt -1..1
  const [r, g, b] = hexToRgb(hex);
  const f = amt < 0 ? 0 : 255, p = Math.abs(amt);
  return rgbToHex(r + (f - r) * p, g + (f - g) * p, b + (f - b) * p);
}
export function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
export function luminance(hex) { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
