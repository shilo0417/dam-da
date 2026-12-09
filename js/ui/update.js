// 새 버전 알림: 새로 올린 버전을 서비스 워커가 받아 오면 아래에 작은 알림을 띄우고, 누르면 바로 새 버전으로 다시 엶.
// (전에는 올린 뒤 첫 실행엔 예전 화면이 보이고, 앱을 껐다 켜야 반영됐음)
// - 앱을 다시 볼 때(다른 앱 갔다 오기 등)와 30분마다 새 버전이 있는지 확인
// - 편집 중에는 바로 다시 열지 않음 (꾸민 것이 날아가지 않게)
import { h } from '../util.js';
import { toast } from './kit.js';
import { typing } from '../device.js';

let shown = false;
export function watchUpdates() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const hadController = !!navigator.serviceWorker.controller; // 처음 설치 때는 알림 안 띄움
  navigator.serviceWorker.register('sw.js').then(reg => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {});
  // 새 서비스 워커가 자리 잡으면(sw.js가 바로 넘겨받음) 이 화면은 아직 예전 버전 → 알림
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showBanner(); });
}

function showBanner() {
  if (shown) return; shown = true;
  const reload = () => {
    if (document.body.classList.contains('editing') || typing()) { toast('지금 하던 걸 마친 뒤에 눌러 주세요'); return; }
    el.classList.remove('on');
    setTimeout(() => location.reload(), 180);
  };
  const el = h('div', { class: 'update-bar', role: 'status' },
    h('span', {}, '새 버전이 나왔어요'),
    h('button', { class: 'update-go', onclick: reload }, '바로 보기'),
    h('button', { class: 'update-x', 'aria-label': '닫기', onclick: () => el.classList.remove('on') }, '✕'));
  document.body.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
}
