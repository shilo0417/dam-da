// 화면 모드: 밝게(낮) / 어둡게(밤) / 기기 설정 따라 / 시간 따라
// settings.themeMode = 사용자가 고른 방식, settings.theme = 지금 실제로 쓰는 'light' | 'dark'
import { store, setSetting } from './store.js';

export const THEME_MODES = [
  ['light', '밝게 (낮)', '언제나 밝은 화면, 방은 낮'],
  ['dark', '어둡게 (밤)', '언제나 어두운 화면, 방은 밤'],
  ['system', '기기 설정 따라', '폰의 밝게, 어둡게 설정을 그대로 따라요'],
  ['time', '해 따라 바뀌기', '아침 7시부터 저녁 7시까지는 낮, 그 밖에는 밤'],
];
export const DAY_FROM = 7, DAY_TO = 19;
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export function themeMode() { const s = store.state.settings; return s.themeMode || s.theme || 'light'; }
export function resolveTheme(mode = themeMode(), d = new Date()) {
  if (mode === 'dark' || mode === 'light') return mode;
  if (mode === 'system') return mq && mq.matches ? 'dark' : 'light';
  const h = d.getHours();
  return h >= DAY_FROM && h < DAY_TO ? 'light' : 'dark';
}
// 노을: 시간 따라일 때 저녁 5~7시는 창밖이 노을빛
export function skyPhase(d = new Date()) {
  if (store.state.settings.theme === 'dark') return 'night';
  const h = d.getHours();
  return themeMode() === 'time' && h >= 17 && h < DAY_TO ? 'evening' : 'day';
}

// 고른 방식에 맞게 실제 화면 모드를 맞춤. 바뀌었으면 true
export function syncTheme(apply) {
  const t = resolveTheme();
  if (store.state.settings.theme === t) return false;
  setSetting('theme', t);
  apply && apply();
  return true;
}
export function setThemeMode(mode, apply) {
  setSetting('themeMode', mode);
  if (!syncTheme(apply)) apply && apply();
}
// 기기 설정이 바뀌거나, 시간이 지나 낮·밤이 바뀌면 자동으로
export function watchTheme(apply) {
  if (mq && mq.addEventListener) mq.addEventListener('change', () => syncTheme(apply));
  setInterval(() => syncTheme(apply), 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncTheme(apply); });
}
