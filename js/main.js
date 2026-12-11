// 시작점
import { store } from './store.js';
import { FONTS } from './palette.js';
import { persist } from './db.js';
import { mountHome, home } from './ui/home.js';
import { initMotion } from './ui/motion.js';
import { initHaptic } from './haptic.js';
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
import { DEVICE, isIOS, screenTurned, typing } from './device.js';
import { startSquircles, refreshSquircles } from './squircle.js';
import { enableExitGuard } from './ui/kit.js';
// 기기 표시: 패드는 기본 UI를 조금 크게, 아이패드는 위쪽 유리 흐림(사파리 26) 아래로 화면을 내림, 폰은 세로 전용
document.documentElement.classList.add('dev-' + DEVICE);
if (isIOS && DEVICE === 'pad') document.documentElement.classList.add('ipad');
// 뒤로가기를 실수로 했을 때 바로 나가지 않고 '한 번 더' 안내 (아이폰/아이패드는 뒤로가기 버튼이 없어서 제외)
if (!isIOS) enableExitGuard();

// 한글 서체는 글자 묶음별로 약 90조각이라, 새 화면에 처음 나오는 글자가 있으면 그때 그 조각을 받음 (그동안 기본 글씨로 보였다 바뀜).
// → 쓰는 서체(고른 글씨체 + 제목용 주아)는 화면이 뜬 뒤 남는 시간에 조각을 전부 미리 받아 둠. 받은 조각은 버전이 바뀌어도 남음 (sw.js FONT_CACHE)
const loadedFonts = new Map(); // css 이름 → 서체 목록을 다 읽었을 때
const warmed = new Set();
function loadFontCss(key) {
  const f = FONTS[key]; if (!f) return Promise.resolve();
  if (!loadedFonts.has(f.css)) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `vendor/fonts/${f.css}.css` });
    loadedFonts.set(f.css, new Promise(ok => { link.onload = link.onerror = ok; }));
    document.head.append(link);
  }
  warmFont(key);
  return loadedFonts.get(f.css);
}
function warmFont(key) {
  if (warmed.has(key)) return; warmed.add(key);
  if (navigator.connection && navigator.connection.saveData) return; // 데이터 절약 모드면 필요한 조각만
  const fam = FONTS[key].family.replace(/['"]/g, '');
  const go = async () => {
    await loadedFonts.get(FONTS[key].css);
    const faces = [...document.fonts].filter(x => x.family.replace(/['"]/g, '') === fam && x.status === 'unloaded');
    let i = 0;
    const next = () => { const ff = faces[i++]; if (ff) ff.load().catch(() => {}).finally(next); };
    for (let k = 0; k < 4; k++) next(); // 한꺼번에 4개씩 (화면 움직임을 방해하지 않게)
  };
  const idle = window.requestIdleCallback || (cb => setTimeout(cb, 300));
  setTimeout(() => idle(() => go()), 2000);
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
  // 실험판 안드로이드 앱: 위아래 바가 투명해서 앱 바탕이 비침 → 바 아이콘(시계, 배터리)을 바탕에 맞게 밝게/어둡게
  try { if (window.DamdaLab && window.DamdaLab.setDark) window.DamdaLab.setDark(s.theme === 'dark'); } catch (e) {}
  retoneAll();
  refreshSquircles(); // 사파리: 가변 곡률 대신 그린 배경/테두리 색도 새로
  // 글씨체를 다 불러오면 요소 그림 다시 그리기
  if (document.fonts) document.fonts.load(`16px ${FONTS[s.font].family}`, '가나다').then(() => { invalidateSprites(); }).catch(() => {});
}

import { watchUpdates } from './ui/update.js';
import { syncServer } from './ui/onboarding.js';
import { initSync, markMounted } from './sync.js';
import { isRealServer, trialAllowed } from './store.js';
import { toast } from './ui/kit.js';
import { syncTheme, watchTheme } from './theme.js';

async function boot() {
  loadFontCss('gowun'); loadFontCss('jua');
  initMotion(); initHaptic();
  loadTextures(() => invalidateSprites());
  await store.load();
  if (!store.state.settings.themeMode) store.state.settings.themeMode = store.state.settings.theme || 'light';
  syncTheme();
  applyLook();
  watchTheme(() => { applyLook(); if (store.state.settings.theme === 'dark') unlock('night'); });
  persist();
  watchUpdates(); // 서비스 워커 등록 + 새 버전 알림 (ui/update.js). 첫 화면(가입 전)에서도 되게 처음부터
  const root = document.getElementById('app');
  const splash = document.getElementById('splash');
  if (splash) { const wait = Math.max(0, 700 - performance.now()); setTimeout(() => { splash.classList.add('out'); setTimeout(() => splash.remove(), 400); }, wait); }
  // 모임에서 빠져 첫 화면으로 돌아온 경우 등 (onboarding.js leaveToStart)
  try { const m = sessionStorage.getItem('damda-msg'); if (m) { sessionStorage.removeItem('damda-msg'); setTimeout(() => toast(m, 3500), 900); } } catch (e) {}
  initSync();
  // 다른 기기에서 바꾼 화면, 글씨 설정을 받아 오면 바로 맞춤 (sync.js)
  window.addEventListener('damda-settings-remote', () => { syncTheme(); applyLook(); store.emit('settings'); });
  // 3단계부터 체험 버전이 없어짐: 체험으로 쓰던 사람은 첫 화면(카카오 로그인)으로. 담은 마음은 그대로 두었다가
  // 모임에 들어갈 때 [가져오기]/[새로 시작]을 물어봄 (sync.enterGroup). 시험용(__damda_trial)은 예전처럼
  if (store.state.me && !isRealServer() && !trialAllowed()) {
    store.state.me = null; await store.saveNow();
    try { sessionStorage.setItem('damda-trial-ended', '1'); } catch (e) {}
  }
  if (!store.state.me) await showOnboarding(root);
  // 서버 모임이면 모임 정보와 내 공간을 새로 받아 옴 (강퇴, 모임 삭제도 여기서 알아챔).
  // 인터넷이 느리면 3.5초만 기다리고 이 기기 기록으로 먼저 열고, 받아 온 게 다르면 그때 다시 그림
  if (isRealServer()) await Promise.race([syncServer(), new Promise(r => setTimeout(r, 3500))]);
  mountHome(root);
  markMounted();
  // 1:1 메시지: 지난 메시지 받기 + 앱을 켜 둔 동안 새 메시지 바로 받기 (together.js)
  if (isRealServer()) import('./together.js').then(t => t.startMessages()).catch(() => {});
  if (store.state.settings.tilt && !needsPermission()) startTilt();
  // 아이폰: 화면을 한 번 터치하면 기울기 허용을 이어서 받음 (이미 허용했다면 조용히 시작)
  if (needsPermission() && store.state.settings.tilt) {
    const once = async () => { window.removeEventListener('pointerup', once); try { const { requestTilt } = await import('./tilt.js'); if (store.state.tutorial.done) await requestTilt(); } catch (e) {} };
    window.addEventListener('pointerup', once);
  }
  setTimeout(() => startTutorial(), 600);
  setInterval(() => { if (tilt.shake > 0.6) unlock('shake'); }, 500);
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
  // --vvh: 지금 실제로 보이는 높이(키보드 위). 시트 칸을 이 높이에 맞추면 [담기]가 키보드 바로 위에 있고 위쪽도 화면 밖으로 안 나감.
  // --vvt: 아이패드 사파리가 키보드를 띄우며 보이는 영역을 위로 굴린 만큼. 화면 고정 요소(시트 칸, 안내 말풍선)는 이만큼 내려야
  // 보이는 영역에 맞음. (밝은 띠 문제는 뒤 어두운 판을 위아래로 넉넉히 덮어서 해결, app.css)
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
      const top = Math.max(b.top, 0), bottom = Math.min(b.bottom, vv.height) - (foot ? foot.offsetHeight : 0);
      if (r.top >= top + 8 && r.bottom <= bottom - 8) return;
      box.scrollBy({ top: r.top - (top + (bottom - top) / 2 - Math.min(r.height, (bottom - top) / 2) / 2), behavior: 'smooth' });
    }, 320);
  });
})();

// 폰은 세로 전용: 가로로 돌리면 '세로로 세워 주세요' 안내 (브라우저가 화면을 돌려 버리는 경우까지 막을 수는 없어서)
// 화면 고정: 스크롤 영역이 아닌 곳을 끌면 페이지 전체가 밀리거나(아이패드 고무줄) 당겨서 새로고침이 되던 문제.
// 손가락이 움직이는 방향으로 실제 스크롤할 수 있는 상자가 있을 때만 브라우저 스크롤을 허용.
// 사파리(아이폰/아이패드): 가변 곡률을 SVG로 대신 그림 (크롬은 CSS로 바로)
if (document.body) startSquircles(); else addEventListener('DOMContentLoaded', startSquircles);

(function lockPageScroll() {
  let sx = 0, sy = 0;
  const canScroll = (el, dx, dy) => {
    for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (el.matches?.('input[type=range], textarea, input')) return true;
      const cs = getComputedStyle(el);
      if (Math.abs(dy) >= Math.abs(dx)) {
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          if (dy > 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        }
      } else if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        if (dx > 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1) return true;
      }
    }
    return false;
  };
  addEventListener('touchstart', e => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
  addEventListener('touchmove', e => {
    if (e.touches.length !== 1 || !e.cancelable) return;
    const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (!canScroll(e.target, dx, dy)) e.preventDefault();
  }, { passive: false });
})();

(function portraitOnly() {
  if (DEVICE !== 'phone') return;
  // 창 모양만으로 정하지 않음: 키보드/자동완성 줄 때문에 창이 납작해져도 폰을 세워 들고 있으면 안내하지 않음
  const lying = () => {
    if (!(innerWidth > innerHeight && innerHeight <= 520)) return false;
    const t = screenTurned();
    return t == null ? !typing() : t;
  };
  let el = null;
  const upd = () => {
    const on = lying();
    if (on && !el) {
      el = document.createElement('div'); el.className = 'rotate-note'; el.setAttribute('role', 'alert');
      el.innerHTML = '<div class="rotate-phone"><img src="brand/damda-dami.svg" alt=""></div><b>폰을 세로로 세워 주세요</b><span>dam·da는 세로 화면에서 별이 제일 잘 쌓여요</span>';
      document.body.append(el);
    } else if (!on && el) { el.remove(); el = null; }
  };
  addEventListener('resize', upd);
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', upd);
  addEventListener('orientationchange', () => setTimeout(upd, 200));
  upd();
  try { screen.orientation && screen.orientation.lock && screen.orientation.lock('portrait').catch(() => {}); } catch (e) {}
})();
