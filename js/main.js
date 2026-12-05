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
import { DEVICE, isIOS } from './device.js';
// 기기 표시: 패드는 기본 UI를 조금 크게, 아이패드는 위쪽 유리 흐림(사파리 26) 아래로 화면을 내림, 폰은 세로 전용
document.documentElement.classList.add('dev-' + DEVICE);
if (isIOS && DEVICE === 'pad') document.documentElement.classList.add('ipad');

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
  const root = document.documentElement;
  // --vvh/--vvt: 지금 실제로 보이는 영역(키보드 위)의 높이와 위치. 아이패드 사파리는 키보드가 올라오면 화면 자체를 위로 밀어 올리기도 해서
  // 시트를 '보이는 영역'에 맞춰 두면 키보드가 올라와도 [담기]가 키보드 위에 있고, 위쪽도 화면 밖으로 안 나감
  const upd = () => {
    const kb = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
    root.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px');
    root.style.setProperty('--vvh', Math.round(vv.height) + 'px');
    root.style.setProperty('--vvt', Math.max(0, Math.round(vv.offsetTop)) + 'px');
  };
  vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); window.addEventListener('resize', upd); upd();
  // 입력칸을 누르면 그 칸이 보이게: 문서 전체를 굴리지 않고(아이패드에서 화면이 통째로 밀려 올라가던 원인) 그 칸이 든 상자만 굴림.
  // 시트 아래에 붙은 [담기] 줄 높이만큼은 빼고 그 위 가운데로
  document.addEventListener('focusin', e => {
    if (!e.target.matches('input, textarea')) return;
    setTimeout(() => {
      const el = e.target; if (!el.isConnected) return;
      const box = el.closest('.sheet, .page-body, .dock-scroll, .onboard, .chat-list');
      if (!box) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      const foot = box.querySelector(':scope .form-foot');
      const top = Math.max(b.top, 0), bottom = Math.min(b.bottom, vv.height + vv.offsetTop) - (foot ? foot.offsetHeight : 0);
      if (r.top >= top + 8 && r.bottom <= bottom - 8) return;
      box.scrollBy({ top: r.top - (top + (bottom - top) / 2 - Math.min(r.height, (bottom - top) / 2) / 2), behavior: 'smooth' });
    }, 320);
  });
})();

// 폰은 세로 전용: 가로로 돌리면 '세로로 세워 주세요' 안내 (브라우저가 화면을 돌려 버리는 경우까지 막을 수는 없어서)
(function portraitOnly() {
  if (DEVICE !== 'phone') return;
  const mq = matchMedia('(orientation: landscape) and (max-height: 520px)');
  let el = null;
  const upd = () => {
    if (mq.matches && !el) {
      el = document.createElement('div'); el.className = 'rotate-note'; el.setAttribute('role', 'alert');
      el.innerHTML = '<div class="rotate-phone"><img src="brand/damda-dami.svg" alt=""></div><b>폰을 세로로 세워 주세요</b><span>dam·da는 세로 화면에서 별이 제일 잘 쌓여요</span>';
      document.body.append(el);
    } else if (!mq.matches && el) { el.remove(); el = null; }
  };
  mq.addEventListener('change', upd); upd();
  try { screen.orientation && screen.orientation.lock && screen.orientation.lock('portrait').catch(() => {}); } catch (e) {}
})();
