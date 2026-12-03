// 숨겨진 도전과제. 달성하면 위트 있는 문장과 함께 알려 줌.
import { store } from './store.js';
import { h } from './util.js';
import * as sfx from './audio.js';

export const ACH = {
  first: { name: '기념비적인 첫 선행', text: '모든 별은 처음 하나에서 시작해요. 첫 별, 반짝!', open: true },
  ten: { name: '열 개의 별빛', text: '열 번의 작은 손길. 병 안이 조금씩 환해지고 있어요.', open: true },
  thirty: { name: '서른 걸음', text: '서른 번째 선행. 이쯤 되면 습관이라 불러도 되겠죠?', open: true },
  hundred: { name: '백 번의 작은 손길', text: '백 개! 이 병을 보는 사람마다 미소 지을 거예요.', open: true },
  shelf2: { name: '두 번째 병', text: '병 하나로는 모자랐어요. 선반에 새 병이 생겼어요.', open: true },
  pop: { name: '뽕!', text: '뚜껑이 열린다는 걸 알아 버렸다. 이제 아무도 막을 수 없다.' },
  spill: { name: '대참사', text: '어항에 있던 것들이 전부 바깥 구경 중이에요. 다시 들어오면 제자리예요.' },
  shake: { name: '흔들어 주세요', text: '달그락달그락. 폰을 흔들면 병도 같이 흔들려요.' },
  fishsnow: { name: '물고기 눈사람', text: '머리에 눈을 소복이 얹고 헤엄치는 중. 춥지는 않대요.' },
  editor: { name: '꼼꼼한 편집자', text: '실행 취소 열 번. 완벽주의자에게 모눈 노트를 드려요.', unlock: '보드판 스킨 · 모눈 노트' },
  dup: { name: '미리 준비하는 사람', text: '빈 요소를 복제했어요. 채워질 날을 기다리며.' },
  fill: { name: '빈자리를 채우다', text: '미리 만들어 둔 빈 요소가 선행으로 채워졌어요.' },
  night: { name: '밤의 산책자', text: '불을 끄니 별이 더 잘 보이네요.' },
  sound: { name: '들리시나요?', text: '이제 구슬이 부딪히면 짤랑 소리가 나요.' },
  lying: { name: '누워서 보는 사람', text: '기울기 반응을 껐어요. 이제 편하게 누워서 보세요.' },
  visit: { name: '첫 방문', text: '다른 사람의 공간에 처음 놀러 갔어요. 실례합니다~' },
  textures: { name: '질감 탐험가', text: '매끈·수채·마커·손그림 선을 모두 입혀 봤어요.' },
  candy: { name: '포장 뜯는 소리', text: '사탕 포장을 처음 벗겼어요. 바스락.' },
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
    h('div', { class: 'ach-badge' }, '★'),
    h('div', {}, h('div', { class: 'ach-label' }, '도전과제 달성'), h('div', { class: 'ach-name' }, a.name), h('div', { class: 'ach-text' }, a.text),
      a.unlock ? h('div', { class: 'ach-unlock' }, '해금: ' + a.unlock) : null));
  document.body.append(el);
  sfx.chime();
  requestAnimationFrame(() => el.classList.add('on'));
  el.addEventListener('click', () => done());
  const t = setTimeout(done, 3600);
  function done() { clearTimeout(t); el.classList.remove('on'); setTimeout(() => { el.remove(); next(); }, 350); }
}

// 개수 기반 도전과제
export function checkCounts(n, jars) {
  if (n >= 1) unlock('first');
  if (n >= 10) unlock('ten');
  if (n >= 30) unlock('thirty');
  if (n >= 100) unlock('hundred');
  if (jars >= 2) unlock('shelf2');
}
