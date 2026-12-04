// 공간 화면(내 공간·남의 공간)의 배경과 화면 밝기
// - 배경 이미지는 화면 전체에 깔림
// - 바탕색/배경 이미지를 따로 고른 공간은, 다크 모드 설정과 상관없이 배경이 밝으면 밝은 화면, 어두우면 어두운 화면
// - 기본 바탕(따로 고르지 않음)이면 다크 모드 설정을 따름
import { store } from '../store.js';

export const DEFAULT_BG = '#F7F3EF';

// 0.1.6~: 바탕색은 앱 전체 설정(설정 > 배경 색)이고 화면 밝기는 화면 모드가 정함.
// 공간마다 저장된 bgColor는 지우지 않지만 화면에는 쓰지 않음 (남의 공간도 내 바탕 위에서 봄)
const toned = new Map(); // el → scene: 화면 모드가 바뀌면 다시 칠함
export function retoneAll() { for (const [el, sc] of toned) { if (!el.isConnected) toned.delete(el); else applySpaceTone(el, null, sc); } }
export async function applySpaceTone(el, sp, scene) {
  if (!el) return;
  toned.set(el, scene);
  const dark = store.state.settings.theme === 'dark';
  const layer = el.querySelector(':scope > .space-bgimg'); if (layer) layer.remove();
  el.style.removeProperty('--space-bg');
  el.classList.toggle('ui-dark', dark);
  el.classList.toggle('ui-light', !dark);
  if (scene) { scene.dark = dark; scene.dirty = true; }
}
