// 진동(햅틱): 설정 '진동'을 켰을 때만. 고르기/잡기/놓기 같은 '순간'에만 아주 짧게 톡.
// - 안드로이드: navigator.vibrate (길이만 정할 수 있고 세기는 못 정해서, 짧을수록 약하게 느껴짐)
// - 아이폰: 웹에 진동 기능이 없어서, iOS 18부터 생긴 '스위치 입력칸'을 눌렀을 때 나는 톡을 빌려 씀
//   (손가락으로 누른 그 순간에만 됨. 끌다가/물리 충돌 때는 안 됨. iOS 17 이하는 진동 없음)
// - 반복되는 충돌(병 속 별끼리 부딪힘)에는 안 씀. 너무 잦지 않게 간격 제한
import { store } from './store.js';
import { DEVICE, isIOS } from './device.js';

// 종류별 길이(ms). 뚜껑 뽕은 원래 쓰던 25ms 그대로
const MS = { tick: 6, grab: 8, drop: 12, pop: 25 };
const GAP = 70; // 이보다 잦으면 건너뜀
let last = 0, iosEl = null;

// 진동을 낼 수 있는 기기인지 (설정에 '진동' 줄을 보일지)
export const canHaptic = () => DEVICE === 'phone' && (typeof navigator.vibrate === 'function' || isIOS);

function iosTap() {
  if (!iosEl) {
    const id = 'damda-haptic';
    iosEl = document.createElement('label');
    iosEl.setAttribute('for', id); iosEl.setAttribute('aria-hidden', 'true'); iosEl.dataset.haptic = '1';
    iosEl.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    const inp = document.createElement('input');
    inp.type = 'checkbox'; inp.id = id; inp.setAttribute('switch', ''); inp.tabIndex = -1; inp.dataset.haptic = '1';
    iosEl.append(inp); document.body.append(iosEl);
  }
  try { iosEl.click(); } catch (e) {}
}

export function haptic(kind = 'tick') {
  const s = store.state.settings;
  if (!s.haptic || !canHaptic()) return;
  const now = performance.now();
  if (kind !== 'pop' && now - last < GAP) return;
  last = now;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(MS[kind] || 6);
    else if (isIOS) iosTap();
  } catch (e) {}
}

// 화면 곳곳의 '고르기': 색, 칸 버튼(글씨 크기 등), 모양 고르기, 방 꾸미기 고르기, 스위치
const PICK = '.swatch, .seg-btn, .pick, .kind-btn, .preset, .wall-sw, .floor-sw, .cat-item, .face-btn, [role=radio], [role=tab]';
export function initHaptic() {
  document.addEventListener('click', e => {
    const t = e.target; if (!(t instanceof Element) || t.closest('[data-haptic]')) return;
    const el = t.closest(PICK);
    if (el && !el.disabled && !el.classList.contains('locked')) haptic('tick');
  }, true);
  document.addEventListener('change', e => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.type === 'checkbox' && !t.dataset.haptic) haptic('tick');
  }, true);
}
