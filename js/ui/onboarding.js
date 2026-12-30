// 처음 들어왔을 때: 모임(서버) 고르기 → 이름 → 표시 이름
import { h, givenName } from '../util.js';
import { store, setMe, setServerMe, isRealServer, trialAllowed } from '../store.js';
import * as server from '../server.js';
import * as sync from '../sync.js';
import { DEVICE_WORD } from '../device.js';
import { toast } from './kit.js';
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
    let trialEnded = false;
    try { trialEnded = sessionStorage.getItem('damda-trial-ended') === '1' && Object.values(st.elements || {}).some(e => !e.empty); } catch (e) {}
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
          h('button', { class: 'btn kakao wide', onclick: async e => {
            const b = e.currentTarget; b.disabled = true; b.textContent = '카카오로 가는 중…';
            try { await server.signInKakao(hashCode()); } // 카카오 로그인 화면으로 넘어감 → 돌아오면 stepGroups
            catch (err) { b.disabled = false; b.textContent = '카카오로 시작하기'; toast(server.friendly(err).message); }
          } }, '카카오로 시작하기'),
          trialAllowed() ? h('button', { class: 'btn primary wide', onclick: e => step2(e) }, '체험으로 시작하기') : null,
          trialEnded ? h('p', { class: 'onboard-note strong' }, '체험 버전이 끝났어요. 카카오로 로그인하면 지금까지 담은 마음을 모임으로 가져올 수 있어요.') : null,
          h('p', { class: 'onboard-note' }, '카카오 닉네임만 써요. 이메일, 사진은 선택이고 앱에서 쓰지 않아요.')));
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
    // ---------- 카카오로 로그인한 뒤: 모임 고르기 / 초대 코드로 들어가기 / 새 모임 만들기 ----------
    const finish = async (user, g) => {
      const admin = await server.isAppAdmin(user.id).catch(() => false);
      setServerMe(user, g, admin);
      // 이 모임의 내 공간 꺼내기: 다른 기기에서 쓰던 기록이 있으면 그걸, 체험 기록만 있으면 가져올지 물어봄
      const r = await sync.enterGroup(user, g.id);
      if (r.ask) sync.applyImportChoice(await sync.askImport(r.ask, DEVICE_WORD));
      await store.saveNow();
      while (guards.length) popBack();
      wrap.classList.add('leaving');
      setTimeout(() => { wrap.remove(); resolve(); }, 250);
    };
    const stepGroups = async (user, how) => {
      endScene();
      if (how) go(how); else wrap.innerHTML = '';
      const pending = server.takePendingJoin() || hashCode();
      const list = h('div', { class: 'server-list' }, h('p', { class: 'muted small' }, '내 모임을 불러오는 중…'));
      const code = h('input', { class: 'field', placeholder: 'DAMDA-XXXXX', 'aria-label': '초대 코드', value: pending || '', autocapitalize: 'characters' });
      const err = h('p', { class: 'form-err', role: 'alert' });
      wrap.append(
        h('h2', { class: 'onboard-h2' }, '어느 모임에 들어갈까요?'),
        list,
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '초대 코드로 들어가기'), code),
        err,
        h('button', { class: 'btn primary wide', onpointerdown: e => { if (document.activeElement === code) e.preventDefault(); }, onclick: () => {
          const c = code.value.trim().toUpperCase();
          if (!c) { err.textContent = '초대 코드를 써 주세요.'; code.focus(); return; }
          pushBack(() => stepGroups(user, 'back-in'));
          stepName(user, { mode: 'join', code: c });
        } }, '초대 코드로 들어가기'),
        h('button', { class: 'btn wide', onclick: () => { pushBack(() => stepGroups(user, 'back-in')); stepNewGroup(user); } }, '새 모임 만들기'),
        h('button', { class: 'btn ghost small onboard-logout', onclick: async () => {
          try { await server.signOut(); } catch (e) {}
          go('back-in'); step1();
        } }, '다른 카카오 계정으로 로그인'));
      try {
        const gs = (await server.myGroups(user.id, { held: true })).filter(g => !g.deletedAt || g.role === 'owner');
        list.innerHTML = '';
        if (!gs.length) list.append(h('p', { class: 'muted small' }, '아직 들어간 모임이 없어요. 초대 코드를 받았다면 아래에 써 주세요.'));
        const { daysLeft, confirmAndRestoreGroup } = await import('./groupdelete.js');
        for (const g of gs) list.append(g.deletedAt
          ? h('button', { class: 'server-card', onclick: async () => { if (await confirmAndRestoreGroup(g)) finish(user, { ...g, deletedAt: null }); } },
            h('b', {}, g.groupName), h('small', {}, `삭제 대기, ${daysLeft(g.deletedAt)}일 남음. 눌러서 되살리기`))
          : h('button', { class: 'server-card', onclick: () => finish(user, g) },
            h('b', {}, g.groupName), h('small', {}, `${ROLE_WORD[g.role]}, ${g.myNick}`)));
      } catch (e) { list.innerHTML = ''; list.append(h('p', { class: 'form-err' }, server.friendly(e).message)); }
    };
    const stepNewGroup = user => {
      go('stack-in');
      const nm = h('input', { class: 'field', placeholder: '예: 우리 교회 청년회', 'aria-label': '모임 이름', maxlength: 30 });
      const err = h('p', { class: 'form-err', role: 'alert' });
      wrap.append(
        backBtn(() => stepGroups(user, 'back-in')),
        h('h2', { class: 'onboard-h2' }, '새 모임 만들기'),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '모임 이름'), nm),
        h('p', { class: 'muted small' }, '모임을 만든 사람이 관리자가 돼요. 관리자는 부관리자를 정하고, 나중에 관리자를 다른 사람에게 넘길 수 있어요. 한 사람이 관리자로 있는 모임은 하나까지예요.'),
        err,
        h('button', { class: 'btn primary wide', onclick: () => {
          if (!nm.value.trim()) { err.textContent = '모임 이름을 써 주세요.'; nm.focus(); return; }
          pushBack(() => stepNewGroup(user));
          stepName(user, { mode: 'create', groupName: nm.value.trim() });
        } }, '다음'));
      setTimeout(() => nm.focus(), 450);
    };
    const stepName = (user, opt) => {
      go('stack-in');
      const name = h('input', { class: 'field', placeholder: '예: 김하늘', 'aria-label': '이름', autocomplete: 'name', maxlength: 20, value: user.kakaoNick || '' });
      const nick = h('input', { class: 'field', placeholder: '다른 사람에게 보이는 이름', 'aria-label': '표시 이름', maxlength: 10, value: givenName(user.kakaoNick || '') });
      let touched = false;
      name.addEventListener('input', () => { if (!touched) nick.value = givenName(name.value); });
      nick.addEventListener('input', () => { touched = true; });
      const err = h('p', { class: 'form-err', role: 'alert' });
      const btn = h('button', { class: 'btn primary wide', onclick: async () => {
        if (!name.value.trim()) { err.textContent = '이름을 써 주세요.'; name.focus(); return; }
        const n = name.value.trim(), k = nick.value.trim() || givenName(n);
        btn.disabled = true; err.textContent = '';
        try {
          const g = opt.mode === 'join' ? await server.joinGroup(opt.code, n, k) : await server.createGroup(opt.groupName, n, k);
          const gs = await server.myGroups(user.id);
          const mine = gs.find(x => x.id === g.id);
          if (!mine) throw new Error('잠시 뒤 다시 해 주세요.');
          await finish(user, mine);
        } catch (e) { btn.disabled = false; err.textContent = e.message || server.friendly(e).message; }
      } }, opt.mode === 'join' ? '들어가기' : '모임 만들기');
      wrap.append(
        backBtn(() => (opt.mode === 'join' ? stepGroups(user, 'back-in') : stepNewGroup(user))),
        h('h2', { class: 'onboard-h2' }, '이름을 알려 주세요'),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '이름'), name),
        h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '표시 이름'), nick),
        h('p', { class: 'muted small' }, '모임 사람들이 알아볼 수 있게 실제 이름을 써 주세요. 표시 이름은 성을 뺀 이름으로 자동으로 채워져요. 남궁, 제갈처럼 두 글자 성이면 맞게 고쳐 주세요.'),
        err, btn);
    };

    // 카카오에서 막 돌아왔거나 로그인한 적이 있으면 첫 화면 대신 모임 고르기부터
    (async () => {
      let user = null;
      if (server.mightBeLoggedIn()) {
        try { user = await server.currentUser(); } catch (e) { toast('서버에 연결하지 못했어요. 인터넷을 확인해 주세요.'); }
      }
      if (user) stepGroups(user); else step1();
    })();
  });
}
const ROLE_WORD = { owner: '관리자', sub: '부관리자', member: '회원' };
const hashCode = () => (location.hash.match(/join=([\w-]+)/) || [])[1] || null;

// 앱을 열 때마다: 서버 모임이면 모임 이름, 초대 코드, 내 역할을 새로 받아 옴. 모임에서 빠졌으면 첫 화면으로
export async function syncServer() {
  if (!isRealServer()) return;
  const st = store.state;
  try {
    const user = await server.currentUser();
    if (!user) {
      if (!navigator.onLine) return;
      // 서버가 잠들었거나 고장이면 로그인이 풀린 게 아님: 이 기기 기록으로 계속 쓰고, 서버가 돌아오면 올림
      if (!(await server.serverAwake())) { toast('서버와 연결이 잠시 안 돼요. 기록은 이 기기에 안전하게 저장돼요.', 4000); return; }
      leaveToStart('로그인이 풀렸어요. 다시 로그인해 주세요.'); return;
    }
    const gs = await server.myGroups(user.id, { held: true });
    const g = gs.find(x => x.id === st.server.id);
    if (!g) { leaveToStart('지금 모임에서 빠졌어요. 다른 모임을 골라 주세요.'); return; }
    if (g.deletedAt) { leaveToStart(g.role === 'owner' ? '이 모임은 삭제 대기 중이에요. 30일 안에는 모임 고르기에서 되살릴 수 있어요.' : '이 모임은 삭제 대기 중이에요. 관리자가 30일 안에 되살릴 수 있어요.'); return; }
    const admin = await server.isAppAdmin(user.id).catch(() => st.me.role === 'admin');
    Object.assign(st.server, { name: g.groupName, code: g.code, ownerId: g.ownerId, role: g.role, chatBanned: !!g.chatBanned });
    Object.assign(st.me, { uid: user.id, name: g.myName, nick: g.myNick, role: admin ? 'admin' : 'member' });
    // 2단계: 서버에 내 공간 저장. 0.7.x에서 이미 로그인해 쓰던 사람은 여기서 처음 연결됨
    // → 로그인한 뒤 담은 기록이니 묻지 않고 그대로 서버에 올림 (체험만 하던 사람은 모임에 들어갈 때 물어봄: finish)
    const r = await sync.enterGroup(user, g.id);
    if (r.ask) sync.applyImportChoice('import');
    store.save(); store.emit('me');
    await sync.pullAll();
  } catch (e) { /* 인터넷이 안 되면 지난번 정보 그대로 */ }
}
export async function leaveToStart(msg) {
  const st = store.state;
  await sync.leaveSync(); // 지금 모임 기록은 이 기기에 보관하고 화면은 비움
  st.me = null;
  st.server = { id: 'demo', name: '우리 교회 청년회', code: 'DAMDA-' + Math.random().toString(36).slice(2, 6).toUpperCase(), admins: [] };
  await store.saveNow();
  try { if (msg) sessionStorage.setItem('damda-msg', msg); } catch (e) {}
  location.reload();
}

function demoJar() {
  const colors = ['butter', 'pink', 'sky', 'mint', 'lilac', 'peach', 'coral', 'leaf'];
  // 첫 화면 미리보기: 한 병 분량(FILL)의 70% 정도만 담아 숨 쉴 틈을 둠
  // 첫 화면 병: 별 10개, 기본보다 조금 작게
  const els = Array.from({ length: 10 }, (_, i) => ({ id: 'ob' + i, kind: 'star', color: colors[i % colors.length], size: 0.82, title: '', body: '', jarId: 'ob', empty: false, createdAt: i }));
  return { space: { mode: 'jar', jarSkin: 'mason', texture: 'soft', face: true, bgColor: '#F7F3EF', bgImg: null, jars: [{ id: 'ob', layout: {} }], activeJar: 'ob', board: { h: 1, layout: {} } }, els };
}
