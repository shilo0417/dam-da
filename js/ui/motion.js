// dam·da 움직임: 누르면 말랑하게 눌렸다가 탱 하고 돌아옴
const SEL = 'button, .btn, .icon-btn, .set-item, .seg-btn, .swatch, .act, label.switch, [role=button], .press';
const reduce = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const SPRING = 'linear(0, 0.087, 0.295, 0.552, 0.799, 0.999, 1.135, 1.205, 1.219, 1.193, 1.143, 1.087, 1.034, 0.993, 0.966, 0.953, 0.952, 0.96, 0.971, 0.984, 0.995, 1.003, 1.008, 1.011, 1.01, 1.008, 1.006, 1.003, 1.001, 0.999, 0.998, 0.998, 0.998, 0.998, 0.999, 0.999, 1)';

function depth(el) {
  const w = el.offsetWidth;
  return w > 240 ? 0.975 : w > 120 ? 0.955 : 0.9;
}
let cur = null;
const squishKF = d => { const o = 1 + (1 - d) * 0.45; return [{ scale: `${d}` }, { scale: `${o} ${2 - o}`, offset: 0.35 }, { scale: `${2 - o * 0.99} ${o * 0.99}`, offset: 0.62 }, { scale: '1' }]; };
// 고른 표시(.on)가 새로 생길 때: 동그라미 표시·색 테두리가 톡 하고 나타남
const popOn = el => {
  const dot = el.querySelector(':scope > .radio');
  if (dot) dot.animate([{ scale: '0.6' }, { scale: '1.18', offset: 0.45 }, { scale: '1' }], { duration: 380, easing: 'ease-out' });
  if (el.classList.contains('swatch')) el.animate([{ boxShadow: 'inset 0 0 0 0 var(--ink), inset 0 0 0 0 var(--bg)' }, { boxShadow: 'inset 0 0 0 1px var(--ink), inset 0 0 0 7px var(--bg)', offset: 0.5 }, { boxShadow: 'inset 0 0 0 1px var(--ink), inset 0 0 0 4px var(--bg)' }], { duration: 420, easing: 'ease-out' });
};
// 눌렀더니 화면이 다시 그려져 버튼이 새것으로 바뀐 경우: 같은 자리의 새 버튼에서 움직임을 이어서 보여 줌
function handoff(old, rect, d, t0) {
  let tries = 0;
  const look = () => {
    if (old.isConnected) return; // 그대로 있으면 원래 애니메이션이 보임
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    const nu = hit && hit.closest(SEL);
    if (!nu || nu === old) { if (++tries < 6) requestAnimationFrame(look); return; }
    const done = Math.min(0.9, (performance.now() - t0) / 420);
    nu.animate(squishKF(d), { duration: 420, easing: 'ease-out', iterationStart: 0, delay: -done * 420 });
    if (nu.classList.contains('on') || nu.querySelector(':scope > .radio') && nu.classList.contains('on')) popOn(nu);
  };
  requestAnimationFrame(look);
}
function release(squish = true) {
  const el = cur; cur = null; if (!el) return;
  el.classList.remove('is-pressed');
  if (!squish || reduce()) return;
  const d = depth(el), rect = el.getBoundingClientRect(), t0 = performance.now();
  el.animate(squishKF(d), { duration: 420, easing: 'ease-out' });
  // 바로 고른 표시가 붙는 경우(다시 그리지 않는 곳)
  setTimeout(() => { if (el.isConnected && el.classList.contains('on')) popOn(el); }, 0);
  // 클릭 처리로 화면이 다시 그려지면 새 버튼에 이어서
  setTimeout(() => handoff(el, rect, d, t0), 0);
}
export function initMotion() {
  document.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const el = e.target.closest(SEL);
    if (!el || el.disabled || el.closest('canvas') || el.classList.contains('no-press')) return;
    release(false);
    cur = el;
    el.style.setProperty('--press', depth(el));
    el.classList.add('is-pressed');
  }, { passive: true });
  document.addEventListener('pointerup', () => release(true), { passive: true });
  document.addEventListener('pointercancel', () => release(false), { passive: true });
  // 스위치: 손잡이가 미끄러지며 살짝 늘어났다 돌아옴
  document.addEventListener('change', e => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.type !== 'checkbox' || reduce()) return;
    const knob = t.parentElement && t.parentElement.querySelector('.switch-knob');
    if (knob) knob.animate([{ scale: '1' }, { scale: '1.4 0.78', offset: 0.35 }, { scale: '0.92 1.08', offset: 0.7 }, { scale: '1' }], { duration: 460, easing: 'ease-out' });
    // 짧게 톡 눌러도 몽글: 스위치 전체가 눌렸다 튀어 오름 (길게 누를 때와 같은 느낌)
    const track = t.parentElement && t.parentElement.querySelector('.switch-track');
    if (track) track.animate([{ scale: '1' }, { scale: '0.9 0.94', offset: 0.18 }, { scale: '1.07 0.95', offset: 0.45 }, { scale: '0.98 1.03', offset: 0.72 }, { scale: '1' }], { duration: 520, easing: 'ease-out' });
  });
}
