// 공간 화면(내 공간·남의 공간)의 배경과 화면 밝기
// - 배경 이미지는 화면 전체에 깔림
// - 바탕색/배경 이미지를 따로 고른 공간은, 다크 모드 설정과 상관없이 배경이 밝으면 밝은 화면, 어두우면 어두운 화면
// - 기본 바탕(따로 고르지 않음)이면 다크 모드 설정을 따름
import { h, mix, luminance } from '../util.js';
import { store } from '../store.js';
import { bgInfo } from '../images.js';

export const DEFAULT_BG = '#F7F3EF';

export async function applySpaceTone(el, sp, scene) {
  if (!el || !sp) return;
  const userDark = store.state.settings.theme === 'dark';
  const custom = (sp.bgColor || DEFAULT_BG).toUpperCase() !== DEFAULT_BG; // 배경 이미지는 더 이상 쓰지 않음
  let layer = el.querySelector(':scope > .space-bgimg');
  if (!layer) { layer = h('div', { class: 'space-bgimg', 'aria-hidden': 'true' }); el.prepend(layer); }
  let dark, bg;
  if (!custom) { dark = userDark; bg = userDark ? '#1F1D24' : DEFAULT_BG; layer.style.backgroundImage = ''; layer.style.opacity = 0; }
  else {
    bg = sp.bgColor || DEFAULT_BG;
    let tone = bg;
    if (false && sp.bgImg) {
      const info = await bgInfo(sp.bgImg.id);
      if (info) {
        const op = sp.bgImg.op ?? 0.35;
        layer.style.backgroundImage = `url("${info.url}")`; layer.style.opacity = op;
        tone = mix(bg, info.avg, op);
      }
    } else { layer.style.backgroundImage = ''; layer.style.opacity = 0; }
    dark = luminance(tone) < 0.42;
  }
  el.style.setProperty('--space-bg', bg);
  el.classList.toggle('ui-dark', dark);
  el.classList.toggle('ui-light', !dark);
  if (scene) { scene.dark = dark; scene.dirty = true; }
}
