// 처음 사용 안내: 실제 화면 위에서 누를 곳을 강조하고 직접 해 보게 함
import { h, $ } from '../util.js';
import { store } from '../store.js';
import { requestTilt, needsPermission } from '../tilt.js';
import { sheet } from './kit.js';
import { unlock } from '../ach.js';

const STEPS = [
  { sel: '#fab', text: '+ 버튼을 눌러 첫 선행을 담아 보세요. 아주 작은 것도 괜찮아요.', wait: 'picker' },
  { sel: '.picker .pick', all: true, text: '어떤 모양으로 담을지 골라요.', wait: 'form' },
  { sel: '.form-sheet .sheet', text: '제목이나 내용 중 하나만 써도 돼요. 다 쓰면 "담기"를 눌러요.', wait: 'saved', place: 'top' },
  { sel: '#sceneHost', text: '방금 담은 선행이 들어갔어요. 요소를 톡 눌러 보세요.', wait: 'opened', delay: 900 },
  { sel: '#btnEdit', text: '편집에서는 모양·색·크기·이미지를 꾸미고, 끌어서 자리를 바꿀 수 있어요.', next: true },
  { sel: '#btnRecords', text: '목록과 달력으로 지금까지 담은 선행을 모아 봐요.', next: true },
  { sel: '#btnCommunity', text: '전체 목록에서 다른 사람의 공간에 놀러 갈 수 있어요.', next: true },
  { special: 'a2hs' },
  { special: 'tilt' },
];

let cur = -1, ov = null, raf = 0, waitTimer = 0;

export function startTutorial() {
  const t = store.state.tutorial;
  if (t.done) return;
  cur = -1; next();
}
export function restartTutorial() { store.state.tutorial = { done: false, step: 0 }; store.save(); startTutorial(); }

export function tutorialEvent(ev) {
  if (cur < 0 || cur >= STEPS.length) return;
  const s = STEPS[cur];
  if (s.wait === ev) { clearTimeout(waitTimer); waitTimer = setTimeout(next, 120); }
}

function next() {
  cur++;
  cleanup();
  if (cur >= STEPS.length) return finish();
  const s = STEPS[cur];
  if (s.special === 'a2hs') return a2hsStep();
  if (s.special === 'tilt') return tiltStep();
  setTimeout(() => show(s), s.delay || 250);
}

function show(s) {
  ov = h('div', { class: 'tut' });
  const hole = h('div', { class: 'tut-hole' });
  const tip = h('div', { class: 'tut-tip' }, h('p', {}, s.text),
    h('div', { class: 'tut-btns' },
      h('button', { class: 'btn tiny ghost', onclick: () => { cur = STEPS.length; cleanup(); finish(); } }, '건너뛰기'),
      s.next ? h('button', { class: 'btn tiny primary', onclick: next }, '다음') : h('span', { class: 'tut-step' }, `${cur + 1}/${STEPS.length}`)));
  ov.append(hole, tip);
  document.body.append(ov);
  const place = () => {
    const els = s.all ? [...document.querySelectorAll(s.sel)] : [$(s.sel)].filter(Boolean);
    if (!els.length) { hole.style.opacity = 0; raf = requestAnimationFrame(place); return; }
    const rs = els.map(e => e.getBoundingClientRect());
    const r = { left: Math.min(...rs.map(x => x.left)), top: Math.min(...rs.map(x => x.top)), right: Math.max(...rs.map(x => x.right)), bottom: Math.max(...rs.map(x => x.bottom)) };
    const pad = 8;
    Object.assign(hole.style, { opacity: 1, left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.right - r.left + pad * 2 + 'px', height: r.bottom - r.top + pad * 2 + 'px' });
    const vh = window.innerHeight;
    const below = s.place !== 'top' && r.bottom + 150 < vh;
    const above = r.top > 160;
    tip.style.top = below ? r.bottom + 16 + 'px' : above ? '' : '16px';
    tip.style.bottom = !below && above ? vh - r.top + 16 + 'px' : '';
    raf = requestAnimationFrame(place);
  };
  place();
}

function cleanup() { cancelAnimationFrame(raf); if (ov) { ov.remove(); ov = null; } }

function a2hsStep() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) return next();
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const kakao = /KAKAOTALK/i.test(navigator.userAgent);
  let layer;
  layer = sheet(h('div', { class: 'a2hs' },
    h('p', {}, '홈 화면에 추가하면 앱처럼 바로 열리고, 기록도 더 안정적으로 보관돼요.'),
    kakao ? h('p', { class: 'warn' }, '카카오톡 안에서는 추가할 수 없어요. 메뉴에서 "다른 브라우저로 열기"를 먼저 눌러 주세요.') : null,
    ios ? h('ol', {}, h('li', {}, 'Safari 아래쪽 공유 버튼을 눌러요.'), h('li', {}, '"홈 화면에 추가"를 눌러요.'))
      : h('ol', {}, h('li', {}, '브라우저 메뉴(⋮ 또는 ≡)를 눌러요.'), h('li', {}, '"홈 화면에 추가" 또는 "앱 설치"를 눌러요.')),
    h('button', { class: 'btn primary wide', onclick: () => layer.close() }, '알겠어요')), { title: '홈 화면에 추가하기', onClose: () => setTimeout(next, 200) });
}

function tiltStep() {
  let layer;
  const go = async () => { await requestTilt(); layer.close(); };
  layer = sheet(h('div', { class: 'a2hs' },
    h('p', {}, '폰을 기울이면 병 속 구슬과 별도 함께 기울어져요. 숨겨진 재미도 있어요.'),
    h('p', { class: 'muted small' }, '누워서 볼 때 불편하면 설정에서 "기울기 반응"을 끌 수 있어요.'),
    h('button', { class: 'btn primary wide', onclick: go }, needsPermission() ? '기울기 허용하기' : '좋아요')), { title: '기울여 보세요', onClose: () => setTimeout(next, 200) });
}

function finish() {
  store.state.tutorial = { done: true, step: STEPS.length };
  store.save();
}
