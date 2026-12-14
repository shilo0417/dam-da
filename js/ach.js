// 숨겨진 도전과제. 달성하면 위트 있는 문장과 함께 알려 줌.
import { store } from './store.js';
import { h } from './util.js';
import * as sfx from './audio.js';

export const ACH = {
  first: { name: '기념비적인 첫 마음', text: '모든 별은 처음 하나에서 시작해요. 첫 별, 반짝!', open: true },
  ten: { name: '열 개의 별빛', text: '열 번의 작은 손길. 병 안이 조금씩 환해지고 있어요.', open: true },
  thirty: { name: '서른 걸음', text: '서른 번째 마음. 이쯤 되면 습관이라 불러도 되겠죠?', open: true },
  hundred: { name: '백 번의 작은 손길', text: '백 개! 이 병을 보는 사람마다 미소 지을 거예요.', open: true },
  shelf2: { name: '두 번째 병', text: '병 하나로는 모자랐어요. 선반에 새 병이 생겼어요.', open: true },
  pop: { name: '뽕!', text: '뚜껑이 열린다는 걸 알아 버렸다. 이제 아무도 막을 수 없다.' },
  spill: { name: '대참사', text: '어항에 있던 것들이 전부 바깥 구경 중이에요. 다시 들어오면 제자리예요.' },
  destroyer: { name: '파괴신', text: '뚜껑을 따고 병 속 마음을 전부 밖으로 꺼냈어요. 병이 텅 비었네요…' },
  shake: { name: '흔들어 주세요', text: '달그락달그락. 폰을 흔들면 병도 같이 흔들려요.' },
  fishsnow: { name: '물고기 눈사람', text: '머리에 눈을 소복이 얹고 헤엄치는 중. 춥지는 않대요.' },
  editor: { name: '꼼꼼한 편집자', text: '실행 취소 열 번. 완벽주의자에게 모눈 노트를 드려요.', unlock: '보드판 스킨, 모눈 노트' },
  dup: { name: '미리 준비하는 사람', text: '빈자리를 복제했어요. 채워질 날을 기다리며.' },
  fill: { name: '빈자리를 채우다', text: '미리 만들어 둔 빈자리가 마음으로 채워졌어요.' },
  night: { name: '밤의 산책자', text: '불을 끄니 별이 더 잘 보이네요.' },
  sound: { name: '들리시나요?', text: '이제 구슬이 부딪히면 짤랑 소리가 나요.' },
  lying: { name: '누워서 보는 사람', text: '기울기 반응을 껐어요. 이제 편하게 누워서 보세요.' },
  visit: { name: '첫 방문', text: '다른 사람의 공간에 처음 놀러 갔어요. 실례합니다~' },
  textures: { name: '질감 탐험가', text: '다섯 가지 질감을 하나씩 모두 입혀 봤어요.' },
  candy: { name: '포장 뜯는 소리', text: '사탕 포장을 처음 벗겼어요. 바스락.' },
  season: { name: '계절 손님', text: '창문을 활짝 열었더니 계절이 놀러 왔어요. 눈, 꽃잎, 낙엽이 마음 위에 살포시 내려앉을 거예요.' },
  fullJar: { name: '가득 찬 첫 병', text: '유리병을 처음으로 가득 채웠어요. 반짝반짝 꽉 찼네요!', open: true, unlock: '내 방 꾸미기, 크기 조절, 확대/축소' },
  fullBoard: { name: '가득 찬 첫 보드판', text: '보드판을 처음으로 빈틈없이 채웠어요. 빼곡해요!', open: true, unlock: '내 방 꾸미기, 크기 조절, 확대/축소' },
  room2: { name: '방이 넓어졌어요', text: '가득 찬 병이 둘. 방이 한 칸 넓어졌어요.', unlock: '방 2단' },
  // 문구의 마리 수는 달성한 순간의 수 (stats.fishmarket에 저장)
  fishmarket: { name: '수산시장 개장', get text() { return `물고기 ${(store.state.stats && store.state.stats.fishmarket) || 15}마리가 보드판에 나란히 걸렸어요. 다들 숨 참는 중이에요. 오늘 물건 아주 싱싱합니다!`; } },
  room3: { name: '넓은 방의 주인', text: '가득 찬 병이 셋. 방이 가장 넓어졌어요.', unlock: '방 3단' },
};

// 숨겨진 도전과제의 힌트 (도전과제 목록에서 잠긴 과제 아래에 한 줄)
export const ACH_HINTS = {
  pop: '뚜껑을 힘껏 당겨 보면…', spill: '어항을 기울이다 보면…', shake: '폰을 흔들어 보면…', fishsnow: '겨울, 물고기 머리 위에…',
  editor: '편집에서 되돌리기를 여러 번…', dup: '빈자리를 복제해 보면…', fill: '미리 만든 빈자리를 채우면…', night: '화면을 어둡게 바꿔 보면…',
  sound: '소리를 켜 보면…', lying: '누워서 볼 때 불편하다면…', visit: '다른 사람의 공간에 놀러 가면…', textures: '질감을 하나씩 다 입혀 보면…',
  candy: '사탕을 열어 보면…', fishmarket: '물고기가 가득한 병을 보드판으로 바꾸면…', season: '설정에서 계절을 불러오면…', destroyer: '뚜껑을 딴 병을 몽땅 비우면…', room2: '병을 더 가득 채우면…', room3: '병을 더, 더 가득 채우면…',
};

let queue = [], showing = false;

export function unlock(key) {
  const st = store.state;
  if (!ACH[key] || st.ach[key]) return false;
  st.ach[key] = Date.now();
  store.save();
  queue.push(key);
  if (!showing) next();
  store.emit('ach');
  return true;
}
export const has = key => !!store.state.ach[key];

function next() {
  const key = queue.shift(); if (!key) { showing = false; return; }
  showing = true;
  const a = ACH[key];
  const el = h('div', { class: 'ach-pop', role: 'status' },
    h('div', { class: 'ach-badge' }, achBadge(key, true, 40)),
    h('div', {}, h('div', { class: 'ach-label' }, '도전과제 달성'), h('div', { class: 'ach-name' }, a.name), h('div', { class: 'ach-text' }, a.text),
      a.unlock ? h('div', { class: 'ach-unlock' }, '해금: ' + a.unlock) : null));
  document.body.append(el);
  sfx.chime();
  requestAnimationFrame(() => el.classList.add('on'));
  // 탭하거나 위로 밀어 올리면 바로 닫힘
  let sy = null, dy = 0, moved = false;
  el.addEventListener('pointerdown', e => { sy = e.clientY; dy = 0; moved = false; el.setPointerCapture(e.pointerId); el.style.transition = 'none'; clearTimeout(t); });
  el.addEventListener('pointermove', e => {
    if (sy === null) return;
    dy = e.clientY - sy; if (Math.abs(dy) > 4) moved = true;
    el.style.transform = `translate(-50%, ${dy < 0 ? dy : dy * 0.25}px)`;
  });
  const end = () => {
    if (sy === null) return; sy = null;
    el.style.transition = ''; el.style.transform = '';
    if (!moved || dy < -24) done(); else t = setTimeout(done, 2400);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  let t = setTimeout(done, 3600);
  let closed = false;
  function done() { if (closed) return; closed = true; clearTimeout(t); el.classList.remove('on'); setTimeout(() => { el.remove(); next(); }, 350); }
}

// 개수 기반 도전과제
export function checkCounts(n, jars) {
  if (n >= 1) unlock('first');
  if (n >= 10) unlock('ten');
  if (n >= 30) unlock('thirty');
  if (n >= 100) unlock('hundred');
  if (jars >= 2) unlock('shelf2');
}

// 도전과제 배지: 담이와 보류해 둔 친구들 (선 없는 말랑 별)
const BADGE_COLORS = ['butter', 'pink', 'mint', 'sky', 'lilac', 'peach', 'coral', 'leaf', 'sand'];
export function achBadge(key, got = true, size = 46) {
  const c = document.createElement('canvas');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(size * dpr); c.className = 'ach-badge-cv'; c.style.width = c.style.height = size + 'px';
  const keys = Object.keys(ACH); const i = Math.max(0, keys.indexOf(key));
  import('./art/elements.js').then(({ drawElement }) => {
    const x = c.getContext('2d'); x.scale(dpr, dpr); x.translate(size / 2, size / 2 + 1);
    drawElement(x, { id: 'ach-' + key, color: got ? BADGE_COLORS[i % BADGE_COLORS.length] : 'cloud' }, 'star', size * 0.36, { texture: 'soft', face: got, text: false });
    if (!got) { x.fillStyle = 'rgba(110,104,115,.9)'; x.font = `600 ${size * 0.32}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 0, 1); }
  });
  return c;
}
