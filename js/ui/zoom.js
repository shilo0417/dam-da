// 탭한 요소가 그 자리에서 화면 가운데로 커지며 내용이 보이는 화면
import { h, ease, prettyDate } from '../util.js';
import { drawElement, candyEnds, elementRadius } from '../art/elements.js';
import { fontFamily, paperColor } from '../art/sprites.js';
import { getImage } from '../images.js';
import { colorHex } from '../palette.js';
import * as sfx from '../audio.js';
import { rng } from '../util.js';
import { backGuard } from './kit.js';

export function openZoom(el, info, opts = {}) {
  // opts: { texture, face, locked, onClose, actions: [{label, cls, fn}] }
  const overlay = h('div', { class: 'zoom' });
  const back = h('div', { class: 'zoom-back' });
  const cv = h('canvas', { class: 'zoom-canvas' });
  const card = h('div', { class: 'zoom-card' });
  overlay.append(back, card, cv);
  document.body.append(overlay);

  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const vw = window.innerWidth, vh = window.innerHeight;
  cv.width = vw * dpr; cv.height = vh * dpr; cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
  const ctx = cv.getContext('2d');

  // 카드 내용
  const locked = opts.locked;
  const title = locked ? '' : el.title;
  const body = locked ? '' : el.body;
  const d = el.date ? prettyDate(el.date) : '';
  const [dd, rest] = d ? [d.split(' ')[1].replace('일', ''), d.split(' ')[0] + ', ' + d.split(' ')[2]] : ['', ''];
  card.append(
    h('div', { class: 'zoom-space' }),
    h('div', { class: 'zoom-date' }, h('span', { class: 'zoom-day' }, dd), h('span', { class: 'zoom-dow' }, rest)),
    locked ? h('div', { class: 'zoom-lock' }, h('span', { class: 'lock-ico' }, '🔒'), '내용은 비공개예요')
      : h('div', {},
        title ? h('h2', { class: 'zoom-title' }, h('span', { class: 'tape', style: { '--tape': colorHex(el.color) } }, title)) : null,
        body ? h('p', { class: 'zoom-body' }, body) : null),
    opts.actions && opts.actions.length ? h('div', { class: 'zoom-actions' }, opts.actions.map(a => h('button', { class: 'btn ' + (a.cls || ''), onclick: () => { close(() => a.fn()); } }, a.label))) : null,
    h('button', { class: 'zoom-x', 'aria-label': '닫기', onclick: () => close() }, '✕'),
  );

  const kind = info.kind;
  const rWorld = elementRadius(el);
  const target = () => {
    const cr = card.getBoundingClientRect();
    const sp = card.querySelector('.zoom-space').getBoundingClientRect();
    return { x: sp.left + sp.width / 2, y: sp.top + sp.height / 2 + 6, r: Math.min(78, sp.height * 0.46) };
  };
  const from = { x: info.x, y: info.y, r: info.r, a: info.a, flip: info.flip || 1 };
  let to = target();
  const T = opts.reduce ? 1 : 560, T2 = 420;
  const start = performance.now();
  let closing = false, closeStart = 0, closeCb = null;
  const seed = rng(el.id + 'u');
  const spin = (seed() - 0.5) * 0.6;
  if (kind === 'candy') { if (opts.reduce) sfx.peel(); else sfx.candyUnwrap(380); } else sfx.rustle();

  function drawAt(x, y, r, a, flip, unwrapT) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a); ctx.scale(flip, 1);
    const sc = r / rWorld; ctx.scale(sc, sc);
    // 이미지는 아직 안 불러왔을 수 있어서 매 프레임 다시 확인
    const img = el.img ? getImage(el.img.id) : null;
    const o = { texture: opts.texture, face: opts.face, font: fontFamily(), paper: paperColor(), img, imgOp: el.img ? el.img.op : 0, locked: true, text: false, t: 0 };
    if (kind === 'candy' && unwrapT > 0) {
      // 사탕 봉지 열기: ① 양 끝 꼬임이 풀리며 달달 떨림 → ② 봉지가 가운데서 갈라져 양옆으로 벌어지고 → ③ 구겨지며 떨어짐
      const twist = Math.min(1, unwrapT / 0.3), open = Math.max(0, (unwrapT - 0.3) / 0.7);
      const wrapped = { ...o, face: false, text: false };
      drawElement(ctx, el, 'candy', rWorld, { ...o, unwrapped: true, text: false });
      if (open <= 0) {
        // 꼬임 풀리는 떨림
        ctx.save(); ctx.rotate(Math.sin(twist * 26) * 0.08 * (1 - twist * 0.5));
        drawElement(ctx, el, 'candy', rWorld, { ...o, text: false });
        ctx.restore();
      } else {
        const e = 1 - Math.pow(1 - open, 2.2);
        for (const side of [-1, 1]) {
          ctx.save();
          const dx = side * rWorld * (0.08 + e * 1.6), dy = e * e * rWorld * 1.4;
          ctx.translate(dx, dy); ctx.rotate(side * e * 0.9);
          ctx.scale(1 - e * 0.25, 1 - e * 0.1 + Math.sin(e * 18) * 0.03 * (1 - e)); // 구겨지는 느낌
          ctx.globalAlpha = Math.max(0, 1 - Math.max(0, e - 0.55) / 0.45);
          ctx.beginPath(); ctx.rect(side < 0 ? -rWorld * 3 : 0, -rWorld * 3, rWorld * 3, rWorld * 6); ctx.clip();
          drawElement(ctx, el, 'candy', rWorld, wrapped);
          // 찢어진 단면에 비닐 결
          ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); for (let k = -5; k <= 5; k++) ctx.lineTo((k % 2 ? 2.5 : -1) * side, k * rWorld * 0.12); ctx.stroke();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }    } else {
      drawElement(ctx, el, kind, rWorld, o);
    }
    ctx.restore();
  }

  function frame(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    let t;
    if (!closing) t = Math.min(1, (now - start) / T);
    else t = 1 - Math.min(1, (now - closeStart) / T2);
    const e = closing ? ease.inOutCubic(t) : ease.outBack(t);
    const ep = closing ? e : ease.outCubic(t);
    const x = from.x + (to.x - from.x) * ep, y = from.y + (to.y - from.y) * ep;
    const r = from.r + (to.r - from.r) * e;
    const a = from.a * (1 - ep) + spin * Math.sin(ep * Math.PI);
    const flip = from.flip * (1 - ep) + 1 * ep < 0 ? -1 : 1;
    // 사탕은 자리 잡은 뒤에 천천히 봉지를 엶 (약 1.1초)
    const unwrap = kind === 'candy' ? (opts.reduce ? 1 : Math.max(0, Math.min(1, (now - start - 380) / 1100))) : 0;
    back.style.opacity = String(Math.min(1, t * 1.4));
    card.style.opacity = String(Math.max(0, (t - 0.35) / 0.65));
    card.style.transform = `translate(-50%, -50%) scale(${0.94 + 0.06 * Math.min(1, t * 1.2)})`;
    drawAt(x, y, Math.max(2, r), a, flip, closing ? (kind === 'candy' ? 1 : 0) : unwrap);
    if (closing && t <= 0) { overlay.remove(); opts.onClose && opts.onClose(); closeCb && closeCb(); return; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 안드로이드 뒤로가기 = ✕
  const backG = backGuard(() => close());
  function close(cb) {
    if (closing) return;
    if (backG.active) backG.release();
    // 열리는 중에 닫으면 지금 커진 만큼에서부터 되돌아감
    const done = Math.min(1, (performance.now() - start) / T);
    closing = true; closeStart = performance.now() - (1 - done) * T2; closeCb = cb || null;
    to = target();
    overlay.classList.add('closing');
  }
  // 요소를 손가락으로 톡 누르면, 손을 뗀 직후 폰이 같은 자리에 '클릭'을 한 번 더 보냄.
  // 그 클릭이 막 생긴 어두운 배경에 떨어지면 열리자마자 닫혀 버림.
  // → 배경을 직접 눌렀다 뗀 경우에만 닫음.
  overlay.style.pointerEvents = 'none';
  setTimeout(() => { overlay.style.pointerEvents = ''; }, 350);
  let backDown = false;
  back.addEventListener('pointerdown', () => { backDown = performance.now() - start > 120; });
  back.addEventListener('click', () => { if (backDown) close(); backDown = false; });
  const onKey = e => { if (e.key === 'Escape') { close(); window.removeEventListener('keydown', onKey); } };
  window.addEventListener('keydown', onKey);
  return { close };
}
