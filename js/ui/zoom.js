// 탭한 요소가 그 자리에서 화면 가운데로 커지며 내용이 보이는 화면
import { h, ease, prettyDate } from '../util.js';
import { drawElement, candyEnds, elementRadius } from '../art/elements.js';
import { fontFamily, paperColor } from '../art/sprites.js';
import { getImage } from '../images.js';
import { colorHex } from '../palette.js';
import * as sfx from '../audio.js';
import { rng } from '../util.js';

export function openZoom(el, info, opts = {}) {
  // opts: { texture, face, locked, onClose, actions: [{label, cls, fn}] }
  const overlay = h('div', { class: 'zoom' });
  const back = h('div', { class: 'zoom-back' });
  const cv = h('canvas', { class: 'zoom-canvas' });
  const card = h('div', { class: 'zoom-card' });
  overlay.append(back, card, cv);
  document.body.append(overlay);

  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const vw = window.innerWidth, vh = window.innerHeight;
  cv.width = vw * dpr; cv.height = vh * dpr; cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
  const ctx = cv.getContext('2d');

  // 카드 내용
  const locked = opts.locked;
  const title = locked ? '' : el.title;
  const body = locked ? '' : el.body;
  const d = el.date ? prettyDate(el.date) : '';
  const [dd, rest] = d ? [d.split(' ')[1].replace('일', ''), d.split(' ')[0] + ' · ' + d.split(' ')[2]] : ['', ''];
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
  const img = el.img ? getImage(el.img.id) : null;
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
  if (kind === 'candy') setTimeout(() => sfx.peel(), 300); else sfx.rustle();

  function drawAt(x, y, r, a, flip, unwrapT) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a); ctx.scale(flip, 1);
    const sc = r / rWorld; ctx.scale(sc, sc);
    const o = { texture: opts.texture, face: opts.face, font: fontFamily(), paper: paperColor(), img, imgOp: el.img ? el.img.op : 0, locked: true, text: false, t: 0 };
    if (kind === 'candy' && unwrapT > 0) {
      drawElement(ctx, el, 'candy', rWorld, { ...o, unwrapped: true, text: false });
      // 포장지 양쪽 끝이 풀려 날아감
      ctx.globalAlpha = Math.max(0, 1 - unwrapT * 1.3);
      const s = { R: rng(el.id), p1: 0, p2: 0, p3: 0 };
      ctx.save(); ctx.rotate(-unwrapT * 0.6); candyEnds(ctx, rWorld, s, colorHex(el.color), opts.texture, paperColor(), -1, -unwrapT * rWorld * 1.4); ctx.restore();
      ctx.save(); ctx.rotate(unwrapT * 0.6); candyEnds(ctx, rWorld, s, colorHex(el.color), opts.texture, paperColor(), 1, unwrapT * rWorld * 1.4); ctx.restore();
      // 포장지 몸통 조각
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * 1.57 + unwrapT); ctx.translate(rWorld * (0.5 + unwrapT * 1.6), 0); ctx.rotate(unwrapT * 3); ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
      ctx.globalAlpha = 1;
    } else {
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
    const unwrap = kind === 'candy' ? Math.max(0, Math.min(1, (t - 0.45) / 0.55)) : 0;
    back.style.opacity = String(Math.min(1, t * 1.4));
    card.style.opacity = String(Math.max(0, (t - 0.35) / 0.65));
    card.style.transform = `translate(-50%, -50%) scale(${0.94 + 0.06 * Math.min(1, t * 1.2)})`;
    drawAt(x, y, Math.max(2, r), a, flip, closing ? (kind === 'candy' ? Math.max(0, (t - 0.5) * 2) : 0) : unwrap);
    if (closing && t <= 0) { overlay.remove(); opts.onClose && opts.onClose(); closeCb && closeCb(); return; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function close(cb) {
    if (closing) return;
    closing = true; closeStart = performance.now(); closeCb = cb || null;
    to = target();
    overlay.classList.add('closing');
  }
  back.addEventListener('click', () => close());
  const onKey = e => { if (e.key === 'Escape') { close(); window.removeEventListener('keydown', onKey); } };
  window.addEventListener('keydown', onKey);
  return { close };
}
