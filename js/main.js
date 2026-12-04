// 시작점
import { store } from './store.js';
import { FONTS } from './palette.js';
import { persist } from './db.js';
import { mountHome, home } from './ui/home.js';
import { initMotion } from './ui/motion.js';
import { showOnboarding } from './ui/onboarding.js';
import { startTutorial } from './ui/tutorial.js';
import { startTilt, needsPermission, tilt } from './tilt.js';
import { currentSeason } from './scene/season.js';
import { unlock } from './ach.js';
import { invalidateSprites } from './art/sprites.js';
import { setInkDark, loadTextures } from './art/elements.js';
import { setContainerInk } from './art/containers.js';
import { VERSION } from './version.js';
import { bgShade } from './palette.js';
import { retoneAll } from './ui/bgtheme.js';

const loadedFonts = new Set();
function loadFontCss(key) {
  const f = FONTS[key]; if (!f || loadedFonts.has(f.css)) return;
  loadedFonts.add(f.css);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `vendor/fonts/${f.css}.css` }));
}

export function applyLook() {
  const s = store.state.settings;
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  // 바탕색은 앱 전체에 (설정 > 배경 색). 밤 모드면 같은 색을 어둡게
  const appBg = bgShade(s.bg, s.theme === 'dark');
  root.style.setProperty('--bg', appBg);
  try { localStorage.setItem('damda-theme', s.theme); } catch (e) {}
  setInkDark(s.theme === 'dark'); setContainerInk(s.theme === 'dark'); invalidateSprites();
  loadFontCss(s.font);
  root.style.setProperty('--font-user', FONTS[s.font].family);
  root.style.setProperty('--fs', s.fontScale);
  root.classList.toggle('reduce-motion', !!s.reduceMotion);
  const season = currentSeason();
  root.dataset.season = s.season && season ? season : '';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = appBg;
  retoneAll();
  // 글씨체를 다 불러오면 요소 그림 다시 그리기
  if (document.fonts) document.fonts.load(`16px ${FONTS[s.font].family}`, '가나다').then(() => { invalidateSprites(); }).catch(() => {});
}

import { syncTheme, watchTheme } from './theme.js';

async function boot() {
  loadFontCss('gowun'); loadFontCss('jua');
  initMotion();
  loadTextures(() => invalidateSprites());
  await store.load();
  if (!store.state.settings.themeMode) store.state.settings.themeMode = store.state.settings.theme || 'light';
  syncTheme();
  applyLook();
  watchTheme(() => { applyLook(); if (store.state.settings.theme === 'dark') unlock('night'); });
  persist();
  const root = document.getElementById('app');
  const splash = document.getElementById('splash');
  if (splash) { const wait = Math.max(0, 700 - performance.now()); setTimeout(() => { splash.classList.add('out'); setTimeout(() => splash.remove(), 400); }, wait); }
  if (!store.state.me) await showOnboarding(root);
  mountHome(root);
  if (store.state.settings.tilt && !needsPermission()) startTilt();
  // 아이폰: 화면을 한 번 터치하면 기울기 허용을 이어서 받음 (이미 허용했다면 조용히 시작)
  if (needsPermission() && store.state.settings.tilt) {
    const once = async () => { window.removeEventListener('pointerup', once); try { const { requestTilt } = await import('./tilt.js'); if (store.state.tutorial.done) await requestTilt(); } catch (e) {} };
    window.addEventListener('pointerup', once);
  }
  setTimeout(() => startTutorial(), 600);
  setInterval(() => { if (tilt.shake > 0.6) unlock('shake'); }, 500);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.__damda = { store, home, VERSION };
}

boot().catch(e => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<p style="padding:20px">앱을 여는 중에 문제가 생겼어요. 새로고침해 주세요.<br><small>${String(e && e.message || e)}</small></p>`);
});

// 키보드: 크롬(안드로이드)은 viewport의 interactive-widget=resizes-content로 화면이 줄어듦.
// 그걸 모르는 브라우저(아이폰 사파리 등)는 키보드 높이를 재서 --kb로 시트·첫 화면을 그만큼 올림
(function watchKeyboard() {
  const vv = window.visualViewport; if (!vv) return;
  const upd = () => {
    const kb = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px');
  };
  vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); upd();
  // 입력칸을 누르면 그 칸이 보이게
  document.addEventListener('focusin', e => {
    if (!e.target.matches('input, textarea')) return;
    setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320);
  });
})();
