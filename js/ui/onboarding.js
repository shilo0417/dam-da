// 처음 들어왔을 때: 서버(청년회) 고르기 → 이름 → 표시 이름
import { h, givenName } from '../util.js';
import { store, setMe } from '../store.js';
import { drawThumb } from '../art/thumb.js';
import { uid } from '../util.js';

export function showOnboarding(root) {
  return new Promise(resolve => {
    const st = store.state;
    const wrap = h('section', { class: 'onboard' });
    root.append(wrap);
    const step1 = () => {
      wrap.innerHTML = '';
      const c = h('canvas', { class: 'onboard-jar' });
      wrap.append(
        h('div', { class: 'logo', role: 'img', 'aria-label': 'dam·da' }, h('img', { class: 'logo-light', src: 'brand/damda-wordmark.svg', alt: '' }), h('img', { class: 'logo-dark', src: 'brand/damda-wordmark-dark-t.svg', alt: '' })),
        h('div', { class: 'onboard-hero' }, c),
        h('h1', { class: 'onboard-title' }, h('span', { class: 'tape', style: { '--tape': '#FFE59A' } }, '말씀을 담다,'), h('br'), h('span', { class: 'tape', style: { '--tape': '#A9D3FF' } }, '주님을 닮다')),
        h('p', { class: 'onboard-desc' }, '아주 작은 선행 하나를 별 하나로 담아요.\n일 년 동안 차곡차곡 쌓아 가요.'),
        h('div', { class: 'onboard-btns' },
          h('button', { class: 'btn kakao wide', disabled: true, title: '서버 연결 후 사용할 수 있어요' }, '카카오로 시작하기 (준비 중)'),
          h('button', { class: 'btn primary wide', onclick: step2 }, '체험으로 시작하기')),
        h('p', { class: 'muted small center' }, '지금은 체험 버전이에요. 기록은 이 폰에만 저장돼요.'));
      const demo = demoJar();
      requestAnimationFrame(() => drawThumb(c, demo.space, demo.els));
    };
    const step2 = () => {
      wrap.innerHTML = '';
      const code = h('input', { class: 'field', placeholder: '초대 코드 (체험 버전은 비워도 돼요)', 'aria-label': '초대 코드', value: (location.hash.match(/join=([\w-]+)/) || [])[1] || '' });
      wrap.append(
        h('h2', { class: 'onboard-h2' }, '어느 청년회에 들어갈까요?'),
        h('button', { class: 'server-card on' }, h('b', {}, st.server.name), h('small', {}, '체험용 서버')),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '초대 코드'), code),
        h('button', { class: 'btn primary wide', onclick: step3 }, '다음'));
    };
    const step3 = () => {
      wrap.innerHTML = '';
      const name = h('input', { class: 'field', placeholder: '예: 김하늘', 'aria-label': '이름', autocomplete: 'name' });
      const nick = h('input', { class: 'field', placeholder: '다른 사람에게 보이는 이름', 'aria-label': '표시 이름', maxlength: 10 });
      let touched = false;
      name.addEventListener('input', () => { if (!touched) nick.value = givenName(name.value); });
      nick.addEventListener('input', () => { touched = true; });
      const err = h('p', { class: 'form-err', role: 'alert' });
      wrap.append(
        h('h2', { class: 'onboard-h2' }, '이름을 알려 주세요'),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '이름'), name),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '표시 이름'), nick),
        h('p', { class: 'muted small' }, '표시 이름은 성을 뺀 이름으로 자동으로 채워져요. 남궁·제갈처럼 두 글자 성이면 맞게 고쳐 주세요.'),
        err,
        h('button', { class: 'btn primary wide', onclick: () => {
          if (!name.value.trim()) { err.textContent = '이름을 써 주세요.'; name.focus(); return; }
          setMe(name.value.trim(), nick.value.trim() || givenName(name.value));
          store.saveNow();
          wrap.classList.add('leaving');
          setTimeout(() => { wrap.remove(); resolve(); }, 250);
        } }, '시작하기'));
      setTimeout(() => name.focus(), 100);
    };
    step1();
  });
}

function demoJar() {
  const colors = ['butter', 'pink', 'sky', 'mint', 'lilac', 'peach', 'coral', 'leaf'];
  const els = Array.from({ length: 22 }, (_, i) => ({ id: 'ob' + i, kind: 'star', color: colors[i % colors.length], size: 'm', title: '', body: '', jarId: 'ob', empty: false }));
  return { space: { mode: 'jar', jarSkin: 'mason', texture: 'soft', face: true, jars: [{ id: 'ob', layout: {} }], activeJar: 'ob', board: { h: 1, layout: {} } }, els };
}
