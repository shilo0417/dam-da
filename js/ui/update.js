// 새 버전 알림: 새로 올린 버전을 서비스 워커가 받아 오면 아래에 작은 알림을 띄우고, 누르면 바로 새 버전으로 다시 엶.
// (전에는 올린 뒤 첫 실행엔 예전 화면이 보이고, 앱을 껐다 켜야 반영됐음)
// - 앱을 다시 볼 때(다른 앱 갔다 오기 등)와 30분마다 새 버전이 있는지 확인
// - 편집 중에는 바로 다시 열지 않음 (꾸민 것이 날아가지 않게)
import { h } from '../util.js';
import { toast } from './kit.js';
import { typing } from '../device.js';
import { VERSION } from '../version.js';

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

// 알림 카드: [담이] 새 버전이 나왔어요 / 0.8.0 → 0.8.1, 누르면 바로 바뀌어요
//            [나중에]          [바로 바꾸기]
// - 아래 두 버튼은 카드 안쪽 여백만큼 떨어져 카드 모서리와 같은 중심의 곡률(안쪽 곡률 + 여백)을 이룸 (app.css)
// - 위로 밀거나 [나중에]로 닫음. 누르면 '바꾸는 중…'으로 바뀐 뒤 다시 열림
export function showBanner() {
  if (shown) return; shown = true;
  const sub = h('span', { class: 'update-sub' }, '누르면 바로 새 버전으로 바뀌어요');
  // 새 버전 번호 (지금 버전 → 새 버전). 못 받아 오면 위 문장만
  fetch('js/version.js', { cache: 'no-store' }).then(r => r.text()).then(t => {
    const v = (t.match(/VERSION\s*=\s*'([^']+)'/) || [])[1];
    if (v && v !== VERSION) sub.textContent = `${VERSION} → ${v}, 누르면 바로 바뀌어요`;
  }).catch(() => {});
  const close = () => { el.classList.remove('on'); document.body.classList.remove('update-on'); setTimeout(() => el.remove(), 400); shown = false; };
  const go = h('button', { class: 'btn primary update-go', onclick: () => {
    if (document.body.classList.contains('editing') || typing()) { toast('지금 하던 걸 마친 뒤에 눌러 주세요'); return; }
    go.disabled = true; go.textContent = '바꾸는 중…';
    setTimeout(() => location.reload(), 220);
  } }, '바로 바꾸기');
  const el = h('div', { class: 'update-card', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'update-top' },
      h('img', { class: 'update-ico', src: 'brand/damda-dami.svg', alt: '' }),
      h('div', { class: 'update-text' }, h('b', {}, '새 버전이 나왔어요'), sub)),
    h('div', { class: 'update-btns' },
      h('button', { class: 'btn update-later', onclick: close }, '나중에'),
      go));
  // 위로 밀어 닫기
  let sy = null, dy = 0;
  el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sy = e.clientY; dy = 0; el.classList.add('drag'); el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (sy == null) return; dy = Math.min(0, e.clientY - sy) + Math.max(0, e.clientY - sy) * 0.15; el.style.translate = `0 ${dy}px`; });
  const end = () => { if (sy == null) return; sy = null; el.classList.remove('drag'); el.style.translate = ''; if (dy < -36) close(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  document.body.append(el);
  document.body.classList.add('update-on');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
}
