// 처음 들어왔을 때: 모임(서버) 고르기 → 이름 → 표시 이름
import { h, givenName } from '../util.js';
import { store, setMe } from '../store.js';
import { SpaceScene } from '../scene/space.js';
import { tilt, startTilt, requestTilt, needsPermission } from '../tilt.js';
import { uid } from '../util.js';
import { icon, backGuard } from './kit.js';

export function showOnboarding(root) {
  return new Promise(resolve => {
    const st = store.state;
    let wrap = h('section', { class: 'onboard' });
    root.append(wrap);
    // 다음 화면으로: 새 화면을 위에 얹고 (터치한 곳에서 동그랗게 퍼지기 / 카드 쌓이듯), 끝나면 이전 화면 치움
    const go = (how, ev) => {
      const old = wrap;
      wrap = h('section', { class: 'onboard ' + how });
      if (how === 'reveal' && ev) { wrap.style.setProperty('--rx', ev.clientX + 'px'); wrap.style.setProperty('--ry', ev.clientY + 'px'); }
      if (how === 'stack-in') old.classList.add('stack-out');
      root.append(wrap);
      const fin = () => { old.remove(); wrap.classList.remove(how); };
      wrap.addEventListener('animationend', e => { if (e.target === wrap) fin(); }, { once: true });
      setTimeout(() => { if (old.isConnected) fin(); }, 900);
    };
    // 뒤로: 화면 왼쪽 위 ‹, 안드로이드 뒤로가기도 같게 (모임 → 첫 화면, 이름 → 모임)
    const guards = [];
    const pushBack = fn => guards.push(backGuard(() => { guards.pop(); fn(); }));
    const popBack = () => { const g = guards.pop(); if (g && g.active) g.release(); };
    const backBtn = fn => h('button', { class: 'icon-btn onboard-back', 'aria-label': '뒤로', onclick: () => { popBack(); fn(); } }, icon('back'));
    let scene = null;
    const endScene = () => { if (scene) { scene.destroy(); scene = null; } tilt.force = false; };
    const step1 = () => {
      wrap.innerHTML = '';
      // 진짜 물리가 적용되는 작은 병: 별이 떨어져 쌓이고, 폰을 기울이면 같이 기울어짐 (이 화면에서는 설정과 상관없이)
      const c = h('div', { class: 'onboard-jar' });
      // 첫 화면은 병 + 로고만 (설명 없이 미니멀하게)
      wrap.append(
        h('div', { class: 'onboard-main' },
          h('div', { class: 'onboard-hero' }, c),
          h('div', { class: 'logo onboard-logo', role: 'img', 'aria-label': 'dam·da' }, h('img', { class: 'logo-light', src: 'brand/damda-wordmark.svg', alt: '' }), h('img', { class: 'logo-dark', src: 'brand/damda-wordmark-dark-t.svg', alt: '' }))),
        h('div', { class: 'onboard-btns' },
          h('button', { class: 'btn kakao wide', disabled: true, title: '정식 버전에서 쓸 수 있어요' }, '카카오로 시작하기 (준비 중)'),
          h('button', { class: 'btn primary wide', onclick: e => step2(e) }, '체험으로 시작하기')));
      const demo = demoJar();
      requestAnimationFrame(() => {
        scene = new SpaceScene(c, { owner: false, bleed: wrap, onTap: (el, info, done) => done && done() }); // 그림은 첫 화면 전체에 (칸 밖으로 나가도 잘리지 않게)
        scene.setData(demo.space, demo.els);
      });
      tilt.force = true;
      if (!needsPermission()) startTilt();
      else { // 아이폰: 화면을 한 번 만지면 기울기 허용을 물어봄
        const once = () => { wrap.removeEventListener('pointerup', once); if (scene) requestTilt(); };
        wrap.addEventListener('pointerup', once);
      }
    };
    const toStep1 = () => { go('back-in'); step1(); };
    const toStep2 = () => { go('back-in'); step2(null, true); };
    const step2 = (ev, back) => {
      endScene();
      if (!back) { go('reveal', ev); pushBack(toStep1); } // 이름에서 돌아온 거면 첫 화면으로 가는 뒤로는 이미 걸려 있음
      const code = h('input', { class: 'field', placeholder: '초대 코드 (체험 버전은 비워도 돼요)', 'aria-label': '초대 코드', value: (location.hash.match(/join=([\w-]+)/) || [])[1] || '' });
      wrap.append(
        backBtn(toStep1),
        h('h2', { class: 'onboard-h2' }, '어느 모임에 들어갈까요?'),
        h('button', { class: 'server-card on' }, h('b', {}, st.server.name), h('small', {}, '체험용 모임')),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '초대 코드'), code),
        h('button', { class: 'btn primary wide', onclick: step3 }, '다음'));
      // 동그랗게 퍼지는 동안 옛 화면의 병이 멈춰 보이지 않게, 퍼지는 화면 안은 처음부터 완성된 상태
    };
    const step3 = () => {
      go('stack-in'); pushBack(toStep2);
      const name = h('input', { class: 'field', placeholder: '예: 김하늘', 'aria-label': '이름', autocomplete: 'name' });
      const nick = h('input', { class: 'field', placeholder: '다른 사람에게 보이는 이름', 'aria-label': '표시 이름', maxlength: 10 });
      let touched = false;
      name.addEventListener('input', () => { if (!touched) nick.value = givenName(name.value); });
      nick.addEventListener('input', () => { touched = true; });
      const err = h('p', { class: 'form-err', role: 'alert' });
      wrap.append(
        backBtn(toStep2),
        h('h2', { class: 'onboard-h2' }, '이름을 알려 주세요'),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '이름'), name),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '표시 이름'), nick),
        h('p', { class: 'muted small' }, '표시 이름은 성을 뺀 이름으로 자동으로 채워져요. 남궁, 제갈처럼 두 글자 성이면 맞게 고쳐 주세요.'),
        err,
        h('button', { class: 'btn primary wide', onclick: () => {
          if (!name.value.trim()) { err.textContent = '이름을 써 주세요.'; name.focus(); return; }
          setMe(name.value.trim(), nick.value.trim() || givenName(name.value));
          store.saveNow();
          while (guards.length) popBack();
          wrap.classList.add('leaving');
          setTimeout(() => { wrap.remove(); resolve(); }, 250);
        } }, '시작하기'));
      setTimeout(() => name.focus(), 450);
    };
    step1();
  });
}

function demoJar() {
  const colors = ['butter', 'pink', 'sky', 'mint', 'lilac', 'peach', 'coral', 'leaf'];
  // 첫 화면 미리보기: 한 병 분량(FILL)의 70% 정도만 담아 숨 쉴 틈을 둠
  // 첫 화면 병: 별 10개, 기본보다 조금 작게
  const els = Array.from({ length: 10 }, (_, i) => ({ id: 'ob' + i, kind: 'star', color: colors[i % colors.length], size: 0.82, title: '', body: '', jarId: 'ob', empty: false, createdAt: i }));
  return { space: { mode: 'jar', jarSkin: 'mason', texture: 'soft', face: true, bgColor: '#F7F3EF', bgImg: null, jars: [{ id: 'ob', layout: {} }], activeJar: 'ob', board: { h: 1, layout: {} } }, els };
}
