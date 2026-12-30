// 처음 사용 안내: 실제 화면 위에서 누를 곳을 강조하고 직접 해 보게 함
import { h, $ } from '../util.js';
import { store } from '../store.js';
import { requestTilt, needsPermission } from '../tilt.js';
import { sheet } from './kit.js';
import { shapePath, radiiOf, isRoundish, SQ_SEL } from '../squircle.js';
import { unlock } from '../ach.js';

// 순서: 담기 → 열어 보기(닫은 뒤에 다음으로) → 이 화면(목록·메시지·설정·전체 목록) → 마지막에 편집
// 아래 버튼들은 아이콘·글자만 강조 (넓은 버튼 칸을 통째로 잡으면 + 버튼과 겹쳐 보임)
const STEPS = [
  { sel: '#fab', text: '+ 버튼을 눌러 첫 마음을 담아 보세요.\n아주 작은 것도 괜찮아요.', wait: 'picker' },
  // 빈자리 채우기를 고르면 갈래가 나뉨: 빈자리 고르기 → (같은) 쓰기 단계로 합류
  { sel: '.picker .pick', all: true, text: '어떤 모양으로 담을지 골라요.', wait: 'form',
    alt: { emptyPick: { sel: '.empty-sheet .sheet', text: '채우고 싶은 빈자리를 하나 골라요.', wait: 'form', place: 'top' } } },
  { sel: '.form-sheet .sheet', text: '제목이나 내용 중 하나만 써도 돼요.\n다 쓰면 "담기"를 눌러요.', wait: 'saved', place: 'top' },
  { sel: '#sceneHost', text: '방금 담은 마음이 들어갔어요.\n마음을 톡 눌러 보고, 다 보면 닫아 주세요.', wait: 'opened', delay: 900 },
  { sel: '#btnRecords', text: '목록과 달력으로\n지금까지 담은 마음을 모아 봐요.', next: true, delay: 350 },
  { sel: '#btnInbox', text: '다른 사람이 보낸 응원 메시지는\n여기 메시지함으로 와요.', next: true },
  { sel: '#btnSettings', text: '화면 모드, 글씨체, 소리 같은 설정은\n여기에서 바꿔요.', next: true },
  { sel: '#btnCommunity > *', all: true, square: true, text: '전체 목록에서\n다른 사람의 공간에 놀러 갈 수 있어요.', next: true },
  { sel: '#btnEdit > *', all: true, square: true, text: '편집에서는 모양, 색, 크기, 이미지를 꾸미고,\n끌어서 자리를 바꿀 수 있어요.', next: true },
  { special: 'a2hs' },
  { special: 'tilt' },
];

let cur = -1, ov = null, raf = 0, waitTimer = 0, steps = STEPS, active = null; // active: 지금 보여 주는 단계 (갈래 단계 포함)

export function startTutorial() {
  const t = store.state.tutorial;
  if (t.done) return;
  steps = STEPS;
  // 중간에 앱을 닫았다 열면 하던 단계부터 (처음부터 다시 하지 않게). 담기 흐름(+ → 모양 → 쓰기) 도중이었으면
  // 그 흐름의 처음(+)부터, 이미 마음을 담았으면 담기 단계는 건너뜀
  const has = Object.values(store.state.elements || {}).some(e => !e.empty);
  let from = Math.max(0, Math.min(t.step || 0, STEPS.length - 1));
  // 이어 하기일 때만 (step > 0). '사용 안내 다시 보기'나 처음 시작은 늘 1단계부터
  if (from > 0 && from < 3) from = has ? 3 : 0;
  resumed = from > 0;
  cur = from - 1; next();
}
let resumed = false;
// 다른 안내(내 방 등)도 같은 방식으로
export function startTour(list) { cleanup(); steps = list; cur = -1; next(); }
export function restartTutorial() { store.state.tutorial = { done: false, step: 0 }; store.save(); startTutorial(); }

export function tutorialEvent(ev) {
  if (cur < 0 || cur >= steps.length || !active) return;
  const s = active;
  if (s.wait === ev) { clearTimeout(waitTimer); waitTimer = setTimeout(next, 120); return; }
  // 갈래: 같은 단계 번호 안에서 다른 안내로 바꿔 보여 줌
  const alt = s.alt && s.alt[ev];
  if (alt) { cleanup(); active = alt; setTimeout(() => { if (active === alt) show(alt); }, 250); }
}
// 지금 안내가 이 행동을 기다리는 중인지 (예: 담은 마음 열어 보기 단계에서는 빈자리를 눌러도 반응하지 않게)
export function tutorialWaits(ev) { return cur >= 0 && cur < steps.length && !!active && active.wait === ev; }

function next() {
  cur++;
  cleanup();
  if (cur >= steps.length) return finish();
  let s = steps[cur];
  if (steps === STEPS) { store.state.tutorial = { done: false, step: cur }; store.save(); }
  // 다시 열어서 이어 하는 '열어 보기' 단계는 '방금 담은'이 아니라서 말을 바꿈
  if (resumed && steps === STEPS && cur === 3) s = { ...s, text: '병 속 마음을 톡 눌러 보고,\n다 보면 닫아 주세요.', delay: 600 };
  resumed = false;
  active = s;
  // 보기만 하는 단계로 넘어갈 때, 안내 도중에 열린 창(마음 고치기 등)이 남아 있으면 닫음
  if (s.next || s.special) document.querySelectorAll('.sheet-wrap .sheet-back').forEach(b => b.click());
  if (s.special === 'a2hs') return a2hsStep();
  if (s.special === 'tilt') return tiltStep();
  setTimeout(() => show(s), s.delay || 250);
}

function show(s) {
  if (ov) cleanup();
  ov = h('div', { class: 'tut' });
  // 강조 구멍: 화면 전체를 어둡게 덮고 대상 모양 그대로(가변 곡률 포함) 여백만큼 바깥으로 넓힌 구멍 + 점선. SVG로 직접 그림
  const NS = 'http://www.w3.org/2000/svg';
  const hole = document.createElementNS(NS, 'svg'); hole.setAttribute('class', 'tut-hole');
  const dim = document.createElementNS(NS, 'path'); dim.setAttribute('fill-rule', 'evenodd'); dim.setAttribute('class', 'tut-dim');
  const dash = document.createElementNS(NS, 'path'); dash.setAttribute('class', 'tut-dash');
  hole.append(dim, dash);
  let lastD = '';
  // 안내 중에는 다른 곳을 누를 수 없게 막음. '다음'으로 넘기는 단계는 강조한 곳도 보기만(누르면 엉뚱한 화면이 열리니까),
  // 직접 해 보는 단계(+ 누르기, 모양 고르기 등)는 강조한 곳만 눌림
  const blocks = [0, 1, 2, 3].map(() => h('div', { class: 'tut-block' }));
  const blockAll = !!s.next;
  ov.append(...blocks);
  const tip = h('div', { class: 'tut-tip' }, h('p', {}, s.text),
    h('div', { class: 'tut-btns' },
      h('button', { class: 'btn tiny ghost', onclick: () => { cur = steps.length; cleanup(); finish(); } }, '건너뛰기'),
      // 단계 숫자는 모든 단계에 ('다음' 단계는 버튼 옆에)
      h('span', { class: 'tut-right' }, h('span', { class: 'tut-step' }, `${cur + 1}/${steps.length}`), s.next ? h('button', { class: 'btn tiny primary', onclick: next }, '다음') : null)));
  ov.append(hole, tip);
  document.body.append(ov);
  // 말풍선 자리: 대상 아래 → 위 → 화면 맨 위. 맨 위에 둘 때는 시트·편집창이 그만큼 내려가도록 자리를 비워 둠
  // 좌표 맞추기: 아이패드 사파리는 키보드가 뜨면 getBoundingClientRect를 '지금 보이는 영역' 기준으로 알려 주는데,
  // 안내 판(화면 고정)은 원래 화면 기준이라 둘이 굴려진 만큼 어긋남(어두운 판과 점선이 시트보다 위로 밀려 보이던 원인).
  // 안내 판 자신의 위치를 같은 방법으로 재서 그 차이만큼 옮겨 그리면 어느 브라우저에서든 맞음.
  // fr = { ox, oy: 재서 나온 값 → 판 안 좌표로 더할 값, top/bot: 판 안 좌표로 지금 보이는 영역 위/아래 }
  const frame = () => {
    const o = ov.getBoundingClientRect(), vv = window.visualViewport;
    const oy = -o.top, visH = vv ? vv.height : innerHeight;
    return { ox: -o.left, oy, top: oy, bot: oy + visH, W: ov.clientWidth || innerWidth, H: ov.clientHeight || innerHeight };
  };
  const placeTip = (r, fr) => {
    const tipH = tip.offsetHeight || 90;
    const below = r && s.place !== 'top' && r.bottom + tipH + 32 < fr.bot;
    const above = r && s.place !== 'top' && r.top - fr.top > tipH + 32;
    // 위에 도전과제 알림이 떠 있으면 그 아래로 비켜 앉음 (겹치지 않게)
    const ach = document.querySelector('.ach-pop.on'), achB = ach ? ach.getBoundingClientRect().bottom + fr.oy + 8 : 0;
    tip.style.top = below ? Math.max(r.bottom + 16, achB) + 'px' : above ? '' : (achB ? achB + 'px' : `calc(12px + var(--safe-t) + ${fr.top}px)`); // 지금 보이는 영역 맨 위
    tip.style.bottom = !below && above ? fr.H - r.top + 16 + 'px' : '';
    // 시트를 얼마나 낮출지: 말풍선과 시트 모두 화면에 고정된 같은 좌표(CSS)로 계산 (getBoundingClientRect는 아이패드에서 키보드가 뜨면
    // 기준이 달라져 0으로 계산되어, 시트가 말풍선 위로 올라와 겹치던 원인)
    // 시트 칸도 굴려진 만큼(--vvt) 내려가 있으니 그 위치 기준으로
    const vvt = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vvt')) || 0;
    const reserve = !below && !above ? Math.max(0, tip.offsetTop + tip.offsetHeight + 10 - vvt) : 0;
    document.documentElement.style.setProperty('--tut-reserve', reserve + 'px');
  };
  document.documentElement.classList.add('tut-on');
  const place = () => {
    const els = (s.all ? [...document.querySelectorAll(s.sel)] : [$(s.sel)].filter(Boolean)).filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; });
    const fr = frame();
    if (!els.length) { hole.style.opacity = 0; placeTip(null, fr); raf = requestAnimationFrame(place); return; }
    const rs = els.map(e => { const b = e.getBoundingClientRect(); return { left: b.left + fr.ox, right: b.right + fr.ox, top: b.top + fr.oy, bottom: b.bottom + fr.oy, width: b.width, height: b.height }; });
    const r = { left: Math.min(...rs.map(x => x.left)), top: Math.min(...rs.map(x => x.top)), right: Math.max(...rs.map(x => x.right)), bottom: Math.max(...rs.map(x => x.bottom)) };
    if (s.square) { // 아이콘+글자 버튼은 정사각형으로 (전체 목록·편집이 같은 모양)
      const w = r.right - r.left, hh = r.bottom - r.top, d = Math.max(w, hh), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      r.left = cx - d / 2; r.right = cx + d / 2; r.top = cy - d / 2; r.bottom = cy + d / 2;
    }
    const pad = 8;
    // 대상의 모서리(가로/세로 반지름 4개)와 모양(가변 곡률이면 4, 원호면 2). 화면에서 커지고 작아지는 중이면 그 비율만큼
    const info = els.map((e, i) => {
      const w = e.offsetWidth || rs[i].width, hh0 = e.offsetHeight || rs[i].height, k = rs[i].width / (w || 1);
      const radii = (e.__sqR || radiiOf(getComputedStyle(e), w, hh0)).map(([a, b]) => [a * k, b * k]);
      const sq = e.matches(SQ_SEL) && !isRoundish(radii, rs[i].width, rs[i].height);
      return { radii, sq };
    });
    const one = els.length === 1 && !s.square;
    const radii = one ? info[0].radii : (s.square ? [0, 0, 0, 0].map(() => [13, 13]) : [0, 1, 2, 3].map(c => { const m = Math.max(...info.map(x => x.radii[c][0])); return [m, m]; }));
    // 정사각형 강조(아래 버튼)는 그 자체가 둥근 네모라 가변 곡률로
    const n = s.square || info.every(x => x.sq) ? 4 : 2;
    const hw = r.right - r.left + pad * 2, hh = r.bottom - r.top + pad * 2;
    // 막는 판 네 장: 구멍 둘레 (모두 막는 단계는 한 장이 화면 전체)
    const L = r.left - pad, T = r.top - pad, Rr = L + hw, Bt = T + hh, VW = fr.W, VH = fr.H;
    const rects = blockAll ? [[0, 0, VW, VH], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]] : [[0, 0, VW, Math.max(0, T)], [0, Bt, VW, Math.max(0, VH - Bt)], [0, T, Math.max(0, L), hh], [Rr, T, Math.max(0, VW - Rr), hh]];
    rects.forEach(([x, y, w, ht], i) => Object.assign(blocks[i].style, { left: x + 'px', top: y + 'px', width: w + 'px', height: ht + 'px' }));
    // 구멍 가장자리 = 대상 테두리에서 정확히 pad만큼 바깥 (곡선도 나란히), 점선은 그 안쪽 1.25px에 중심
    const W = r.right - r.left, H = r.bottom - r.top;
    const d = shapePath(r.left, r.top, W, H, radii, { n, off: pad }), dd = shapePath(r.left, r.top, W, H, radii, { n, off: pad - 1.25 });
    const key = VW + 'x' + VH + d;
    if (key !== lastD) { lastD = key; dim.setAttribute('d', `M0 0H${VW}V${VH}H0Z` + d); dash.setAttribute('d', dd); hole.setAttribute('viewBox', `0 0 ${VW} ${VH}`); }
    hole.style.opacity = 1;
    placeTip(r, fr);
    raf = requestAnimationFrame(place);
  };
  place();
}

// 인터넷이 느려 화면이 먼저 뜬 뒤에, 이 계정은 다른 곳에서 이미 사용 안내를 봤다고 알게 되면 조용히 끝냄 (sync.js)
if (typeof window !== 'undefined') window.addEventListener('damda-tutorial-skip', () => {
  if (steps !== STEPS || cur < 0 || cur >= steps.length) return;
  cur = steps.length; cleanup(); finish();
  document.querySelectorAll('.sheet-wrap .sheet-back').forEach(b => b.click());
});

function cleanup() {
  cancelAnimationFrame(raf); if (ov) { ov.remove(); ov = null; }
  document.documentElement.classList.remove('tut-on');
  document.documentElement.style.removeProperty('--tut-reserve');
}

function a2hsStep() {
  // 이미 앱으로 쓰는 중이면 '홈 화면에 추가' 안내는 건너뜀 (설치한 웹앱, 안드로이드 앱)
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone || /Damda(App|Lab)\//.test(navigator.userAgent);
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
    h('button', { class: 'btn primary wide', onclick: go }, needsPermission() ? '기울기 허용하기' : '좋아요'),
    // 허용하고 싶지 않은 사람도 빠져나갈 길 (나중에 설정에서 켤 수 있음)
    needsPermission() ? h('button', { class: 'btn ghost wide', onclick: () => layer.close() }, '나중에') : null), { title: '기울여 보세요', onClose: () => setTimeout(next, 200) });
}

function finish() {
  active = null;
  if (steps !== STEPS) return;
  store.state.tutorial = { done: true, step: steps.length }; store.state.tutorialEver = true;
  store.save();
  store.emit('notices'); // 안내 중 숨겨 둔 공지를 이제 띄움
}
