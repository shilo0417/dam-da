// 설정, 도전과제, 초대하기, 서버 관리
import { h, givenName, uid, ymd } from '../util.js';
import { store, setSetting, YEAR, canManage, isRealServer } from '../store.js';
import * as server from '../server.js';
import { leaveToStart } from './onboarding.js';
import { flush, notePrivacy } from '../sync.js';
import { FONTS, PRIVACY, BG_COLORS, privacyText, bgShade } from '../palette.js';
import { page, sheet, toggle, toast, confirmBox, icon, segmented } from './kit.js';
import { ACH, ACH_HINTS, unlock, achBadge } from '../ach.js';
import { openNotices, openNoticeForm } from './notice.js';
import { openImages } from './images.js';
import { requestTilt, startTilt, stopTilt, needsPermission } from '../tilt.js';
import { currentSeason, SEASON_NAMES } from '../scene/season.js';
import { invalidateSprites } from '../art/sprites.js';
import { applyLook } from '../main.js';
import { THEME_MODES, themeMode, setThemeMode } from '../theme.js';
import { restartTutorial } from './tutorial.js';
import { demoMembers } from '../demo.js';
import { imgStore } from '../db.js';
import { VERSION } from '../version.js';
import { DEVICE_WORD } from '../device.js';
import { drawThumb } from '../art/thumb.js';
import { canHaptic, haptic } from '../haptic.js';

function item(ic, label, right, onclick, sub) {
  return h(onclick ? 'button' : 'div', { class: 'set-item', onclick },
    h('span', { class: 'set-ico' }, icon(ic)),
    h('span', { class: 'set-label' }, label, sub ? h('small', {}, sub) : null),
    h('span', { class: 'set-right' }, right || (onclick ? h('span', { class: 'chev' }, '›') : null)));
}
function openBg() {
  const s = store.state.settings, dark = s.theme === 'dark';
  const pal = h('div', { class: 'palette' }, BG_COLORS.map(c => h('button', { class: 'swatch' + (c === s.bg ? ' on' : ''), style: { '--c': bgShade(c, dark) }, 'aria-label': '배경 색', onclick: ev => {
    setSetting('bg', c); applyLook();
    pal.querySelectorAll('.swatch').forEach(b => b.classList.toggle('on', b === ev.currentTarget));
    document.querySelectorAll('.swatch.mini').forEach(b => b.style.setProperty('--c', bgShade(c, dark)));
  } })));
  sheet(h('div', { class: 'sheet-pad' }, pal, h('p', { class: 'muted small' }, dark ? '앱 전체의 바탕색이에요. 밤에는 같은 색을 어둡게 보여 줘요.' : '앱 전체의 바탕색이에요. 종이 질감은 그대로 두고 색만 바뀌어요.')), { title: '배경 색' });
}
function openTheme() {
  let layer;
  const pick = mode => { setThemeMode(mode, () => { invalidateSprites(); applyLook(); }); if (store.state.settings.theme === 'dark') unlock('night'); layer.close(); };
  layer = sheet(h('div', { class: 'privacy' }, ...THEME_MODES.map(([k, name, sub]) =>
    h('button', { class: 'priv-opt' + (themeMode() === k ? ' on' : ''), onclick: () => pick(k) }, h('div', {}, h('b', {}, name), h('small', {}, sub)), h('span', { class: 'radio' })))), { title: '화면 모드' });
}
const section = (title, ...items) => h('section', { class: 'set-sec' }, h('h2', {}, title), ...items);

export function openSettings() {
  const st = store.state, s = st.settings;
  const body = h('div', { class: 'settings' });
  const fsBox = fontSizeBox(); // 목록을 다시 그려도 같은 상자를 다시 붙여서 펼침 움직임이 이어지게
  // '새로 시작' 전 기록이 보관돼 있으면 되살리기 메뉴를 보여 줌 (sync.js)
  let backup = null;
  if (isRealServer()) import('../sync.js').then(m => m.getBackup()).then(b => { if (b && !layer.el.classList.contains('leaving')) { backup = b; render(); } }).catch(() => {});
  const render = () => {
    body.innerHTML = '';
    const season = currentSeason();
    const isAdmin = canManage();
    const real = isRealServer();
    body.append(
      section('화면',
        item('sun', '화면 모드', h('span', { class: 'muted small' }, (THEME_MODES.find(m => m[0] === themeMode()) || THEME_MODES[0])[1]), () => openTheme(), '밝게는 낮, 어둡게는 밤의 방이 돼요'),
        item('image', '배경 색', h('span', { class: 'swatch mini', style: { '--c': bgShade(s.bg, s.theme === 'dark') } }), () => openBg(), '앱 전체의 바탕색이에요'),
        fsBox,
        item('pencil', '글씨체', h('span', { class: 'muted small' }, FONTS[s.font].name), () => openFonts()),
        item('eye', '움직임 줄이기', toggle(s.reduceMotion, v => { setSetting('reduceMotion', v); applyLook(); }), null, '확대 애니메이션 등을 짧게')),
      section('움직임과 소리',
        item('shelf', '기울기 반응', toggle(s.tilt, v => {
          if (v) setSetting('tilt', true);
          else { setSetting('tilt', false); unlock('lying'); }
        }, '기울기 반응', { gesture: async v => {
          if (v) { const ok = await requestTilt(); if (!ok && needsPermission()) toast('기울기 허용이 필요해요. 다시 켜면 허용 창이 떠요'); }
          else stopTilt();
        } }), null, '끄면 폰을 어떻게 들어도 아래로만 떨어져요'),
        item('sound', '소리', toggle(s.sound, v => { setSetting('sound', v); if (v) unlock('sound'); })),
        canHaptic() ? item('vibe', '진동', toggle(!!s.haptic, v => { setSetting('haptic', v); if (v) haptic('drop'); }), null, '고르거나 잡고 놓을 때 짧게 톡') : null,
        item('sun', '시즌 효과', season ? toggle(s.season, v => { setSetting('season', v); applyLook(); if (v) unlock('season'); }) : h('span', { class: 'muted small' }, '지금은 없음'), null, season ? `지금: ${SEASON_NAMES[season]}` : '봄, 가을, 겨울에 나타나요')),
      section('내 공간',
        item('lock', '공개 범위', h('span', { class: 'muted small' }, privacyText(s.privacy, store.space().mode).name), () => openPrivacy()),
        item('people', '전체 목록에 보일 모습', h('span', { class: 'muted small' }, (SHOWS.find(x => x[0] === (st.room.show || 'recent')) || SHOWS[0])[1]), () => openShow(), '모임 전체 목록에서 내 자리에 보이는 그림이에요'),
        item('image', '내 이미지함', h('span', { class: 'muted small' }, `${st.images.length}/30`), () => openImages()),
        item('trophy', '도전과제', h('span', { class: 'muted small' }, `${Object.keys(st.ach).length}/${Object.keys(ACH).length}`), () => openAch())),
      section('내 정보',
        item('people', '이름', h('span', { class: 'muted small' }, st.me ? st.me.name : ''), () => openProfile()),
        item('people', '표시 이름(닉네임)', h('span', { class: 'muted small' }, st.me ? st.me.nick : ''), () => openProfile())),
      section('모임',
        real ? item('people', st.server.name, h('span', { class: 'muted small' }, ROLE_WORD[st.server.role] || ''), null) : null,
        real ? item('swap', '모임 바꾸기', null, () => openSwitchGroup(), '다른 모임으로 가거나, 초대 코드로 들어가거나, 새 모임을 만들어요') : null,
        item('invite', '초대하기', null, () => openInvite()),
        item('info', '공지사항', null, () => openNotices()),
        real && st.me.role === 'admin' ? item('admin', '앱 관리', h('span', { class: 'muted small' }, '앱 관리자'), () => import('./appadmin.js').then(m => m.openAppAdmin()), '모든 모임 보기, 비상시 관리자 바꾸기, 모임 삭제') : null,
        isAdmin ? item('admin', '모임 관리', h('span', { class: 'muted small' }, real ? (ROLE_WORD[st.server.role] === '회원' ? '앱 관리자' : ROLE_WORD[st.server.role]) : st.me.role === 'admin' ? '앱 관리자' : '모임 관리자'), () => (real ? openAdminReal() : openAdmin())) : null),
      section('도움말',
        item('info', '사용 안내 다시 보기', null, () => { closeSelf(); restartTutorial(); }),
        item('info', '홈 화면에 추가하는 방법', null, () => openA2HS())),
      section('내 기록 지키기',
        item('share', '내 기록 파일로 저장', null, async () => {
          toast('파일을 만드는 중…');
          try {
            const { saveBackupFile } = await import('../backupfile.js');
            const r = await saveBackupFile();
            if (r.ok) { toast(r.missing ? `저장했어요. 이미지 ${r.missing}장은 받지 못해 빠졌어요` : '저장했어요', 3200); }
          } catch (e) { console.warn(e); toast('저장하지 못했어요'); }
        }, '병, 마음, 방, 이미지를 파일 하나로. 드라이브나 PC에 두면 서버에 문제가 생겨도 되살릴 수 있어요'),
        item('undo', '파일에서 되살리기', null, async () => {
          const { pickBackupFile, restoreFromBackup } = await import('../backupfile.js');
          const r = await pickBackupFile(); if (!r) return;
          if (r.error) return toast(r.error);
          const when = r.data.savedAt ? new Date(r.data.savedAt).toLocaleDateString('ko-KR') : '';
          if (!(await confirmBox(`${when} 저장한 기록(마음 ${r.count}개)으로 되돌릴까요? 지금 ${real ? '이 모임의 ' : ''}병, 마음, 방은 그 기록으로 바뀌어요.`, { ok: '되살리기', danger: true }))) return;
          try { await restoreFromBackup(r.data); toast('되살렸어요'); setTimeout(() => location.reload(), 800); }
          catch (e) { console.warn(e); toast('되살리지 못했어요'); }
        }, '지금 기록은 혹시 몰라 이 기기에 30일 보관해요')),
      real ? section('계정',
        item('back', '모임 나가기', null, () => leaveCurrent(), '다른 모임으로 가거나 새 모임을 만들 수 있어요'),
        backup ? item('undo', '이전 기록 되살리기', null, async () => {
          if (!(await confirmBox(`'새로 시작'이나 '파일에서 되살리기'를 하기 전 기록(마음 ${backup.count}개)으로 되돌릴까요? 지금 이 모임의 병, 마음, 방은 그 기록으로 바뀌어요.`, { ok: '되살리기', danger: true }))) return;
          const { restoreBackup } = await import('../sync.js');
          if (await restoreBackup()) { toast('되살렸어요'); setTimeout(() => location.reload(), 600); }
        }, '실수로 새로 시작했거나 잘못 되살렸을 때. 30일 동안 보관해요') : null,
        item('back', '로그아웃', null, async () => {
          if (!(await confirmBox('로그아웃할까요? 다시 카카오로 로그인하면 돼요.', { ok: '로그아웃' }))) return;
          try { await server.signOut(); } catch (e) {}
          leaveToStart('로그아웃했어요');
        })) : null,
      real ? null : section('체험 버전',
        h('p', { class: 'muted small pad' }, `지금은 로그인 연결 전 체험 버전이에요. 기록은 이 ${DEVICE_WORD}에만 저장되고, 다른 회원은 데모 회원이에요.`),
        item('people', '카카오로 로그인하기', null, async () => {
          if (!(await confirmBox('카카오로 로그인할까요? 모임에 들어갈 때 지금까지 체험으로 담은 기록을 가져올지 물어봐요.', { ok: '로그인하러 가기' }))) return;
          leaveToStart('');
        }, '체험 기록은 모임에 들어갈 때 가져올 수 있어요'),
        item('year', '지난해 공간 만들어 보기', null, () => makePastYear(), '연도 선택과 보기 전용 화면을 시험해요'),
        item('trash', '체험 데이터 모두 지우기', null, async () => {
          if (await confirmBox(`이 ${DEVICE_WORD}에 저장된 공간, 마음, 이미지, 도전과제를 모두 지울까요?`, { ok: '모두 지우기', danger: true })) {
            if (await confirmBox('정말 지울까요? 되돌릴 수 없어요.', { ok: '지우기', danger: true })) { await imgStore.clear(); await store.reset(); location.reload(); }
          }
        })),
      h('div', { class: 'version' }, h('div', { class: 'logo small', role: 'img', 'aria-label': 'dam·da' }, h('img', { class: 'logo-light', src: 'brand/damda-wordmark.svg', alt: '' }), h('img', { class: 'logo-dark', src: 'brand/damda-wordmark-dark-t.svg', alt: '' })), `버전 ${VERSION}`));
  };
  render();
  const layer = page('설정', body);
  const closeSelf = () => layer.close();
  const unsub = store.subscribe(w => { if (w === 'settings' || w === 'ach' || w === 'images' || w === 'me') render(); });
  layer.el.addEventListener('transitionend', () => {}, { once: true });
  const oldClose = layer.close; layer.close = (p) => { unsub(); oldClose(p); };
}

// 글씨 크기: [매우 작게 / 작게 / 보통 / 크게 / 매우 크게] + [사용자 지정]
// 사용자 지정을 누르면 아래로 막대가 스르르 펼쳐지고, 미리 정한 크기를 다시 누르면 접힘
export const FS_PRESETS = [['xs', '매우 작게', 0.85], ['s', '작게', 0.92], ['m', '보통', 1], ['l', '크게', 1.1], ['xl', '매우 크게', 1.22]];
function fontSizeBox() {
  const s = store.state.settings;
  const save = (k, v) => { s[k] = v; store.save(); }; // 목록 전체를 다시 그리지 않게 조용히 저장 (펼침 움직임 유지)
  const preset = FS_PRESETS.find(p => Math.abs(p[2] - s.fontScale) < 0.001);
  const mode = s.fontCustom || !preset ? 'custom' : preset[0];
  const pct = h('span', { class: 'muted small' });
  const showPct = () => { pct.textContent = Math.round(s.fontScale * 100) + '%'; };
  const range = h('input', { type: 'range', min: 0.8, max: 1.4, step: 0.02, value: s.fontScale, class: 'range', 'aria-label': '글씨 크기 직접 정하기' });
  range.addEventListener('input', () => { save('fontScale', +range.value); showPct(); applyLook(); });
  const custom = h('div', { class: 'fs-custom' + (mode === 'custom' ? ' open' : '') }, h('div', {}, h('div', { class: 'slider-row' }, h('span', { class: 'small' }, '가'), range, h('span', { style: { fontSize: '1.3em' } }, '가'))));
  const opts = segmented([...FS_PRESETS.map(([k, n]) => [k, n]), ['custom', '사용자 지정']], mode, k => {
    if (k === 'custom') { save('fontCustom', true); custom.classList.add('open'); return; }
    const v = FS_PRESETS.find(p => p[0] === k)[2];
    save('fontCustom', false); save('fontScale', v); range.value = v; showPct(); custom.classList.remove('open'); applyLook();
  });
  opts.classList.add('fs-opts');
  showPct();
  return h('div', { class: 'fs-box' },
    h('div', { class: 'fs-top' }, h('span', { class: 'set-ico' }, icon('textsize')), h('span', { class: 'set-label' }, '글씨 크기'), pct),
    opts, custom);
}

function openFonts() {
  const s = store.state.settings;
  const body = h('div', { class: 'fonts' });
  const sample = h('div', { class: 'font-sample' }, h('div', { class: 'tape-title' }, '말씀을 담다, 주님을 닮다'), h('p', {}, '의자 위에 남은 컵을 치웠어요.'));
  const list = h('div', { class: 'font-list', role: 'radiogroup' });
  const render = () => {
    list.innerHTML = '';
    for (const [k, f] of Object.entries(FONTS)) {
      list.append(h('button', { class: 'font-opt' + (k === s.font ? ' on' : ''), role: 'radio', 'aria-checked': String(k === s.font), style: { fontFamily: f.family }, onclick: () => { setSetting('font', k); applyLook(); invalidateSprites(); render(); } }, f.name, h('span', { class: 'radio' })));
    }
  };
  render();
  body.append(sample, h('div', { class: 'set-sec' }, h('h2', {}, '글씨체'), list));
  page('글씨체', body);
}

// 전체 목록에서 내 자리에 보일 모습 (0.9.17): 방 정보(room.show, room.showJar)에 저장해서 모임 사람들에게도 같이 감
const SHOWS = [
  ['recent', '최근 병', '가장 최근에 마음을 담은 유리병(보드판)이 보여요'],
  ['pick', '대표 병', '내가 고른 유리병(보드판) 하나가 늘 보여요'],
  ['home', '내 집', '내 집(건물과 방 안)이 작게 보여요. 방이 2단계로 넓어지면 고를 수 있어요'],
];
function openShow() {
  const R = store.state.room;
  const body = h('div', { class: 'privacy' });
  const render = () => {
    body.innerHTML = '';
    body.append(h('p', { class: 'muted' }, '모임 전체 목록에서 내 자리에 무엇을 보여 줄지 골라요. 마음이 얼마나 보이는지는 공개 범위를 따라요.'));
    for (const [k, name, desc] of SHOWS) {
      const locked = k === 'home' && !(R.unlocked && (R.tier || 1) >= 2);
      body.append(h('button', { class: 'priv-opt' + ((R.show || 'recent') === k ? ' on' : '') + (locked ? ' locked' : ''), onclick: () => {
        if (locked) { toast('가득 찬 병이 2개가 되어 방이 넓어지면 고를 수 있어요'); return; }
        R.show = k; if (k === 'pick' && !R.showJar) R.showJar = store.space().activeJar; store.save(); render();
      } }, h('div', {}, h('b', {}, name, locked ? ' 🔒' : ''), h('small', {}, desc)), h('span', { class: 'radio' })));
    }
    if ((R.show || 'recent') === 'pick') {
      const sp = store.space(), list = h('div', { class: 'show-jars' });
      sp.jars.forEach((j, i) => {
        const c = h('canvas', { class: 'show-jar-c' });
        list.append(h('button', { class: 'show-jar' + (R.showJar === j.id ? ' on' : ''), onclick: () => { R.showJar = j.id; store.save(); render(); } }, c, h('span', {}, j.kind === 'board' ? `${i + 1}번째 (보드판)` : `${i + 1}번째 병`)));
        requestAnimationFrame(() => drawThumb(c, sp, store.elementsOf(YEAR()), { jarId: j.id, dark: store.state.settings.theme === 'dark' }));
      });
      body.append(h('div', { class: 'set-sec' }, h('h2', {}, '대표로 보일 병'), list));
    }
  };
  render();
  page('전체 목록에 보일 모습', body);
}

function openPrivacy() {
  const s = store.state.settings;
  const body = h('div', { class: 'privacy' });
  const render = () => {
    body.innerHTML = '';
    body.append(h('p', { class: 'muted' }, '다른 사람이 내 공간에 놀러 왔을 때 어디까지 보여 줄지 정해요. 빈자리는 언제나 나만 보여요.'));
    for (const k of Object.keys(PRIVACY)) {
      const p = privacyText(k, store.space().mode);
      body.append(h('button', { class: 'priv-opt' + (k === s.privacy ? ' on' : ''), onclick: () => { setSetting('privacy', k); notePrivacy(); render(); } }, h('div', {}, h('b', {}, p.name), h('small', {}, p.desc)), h('span', { class: 'radio' })));
    }
  };
  render();
  page('공개 범위', body);
}

function openProfile() {
  const me = store.state.me;
  const name = h('input', { class: 'field', value: me.name, 'aria-label': '이름' });
  const nick = h('input', { class: 'field', value: me.nick, maxlength: 10, 'aria-label': '표시 이름' });
  let layer;
  layer = sheet(h('div', { class: 'form' },
    h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '이름'), name),
    h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '표시 이름 (다른 사람에게 보이는 이름)'), nick),
    h('button', { class: 'btn ghost small', onclick: () => { nick.value = givenName(name.value); } }, '성을 뺀 이름으로'),
    h('button', { class: 'btn primary wide', onclick: () => {
      if (!name.value.trim()) { toast('이름을 써 주세요'); return; }
      me.name = name.value.trim(); me.nick = nick.value.trim() || givenName(me.name);
      store.save(); store.emit('me'); const hn = document.querySelector('.home-nick'); if (hn) hn.textContent = me.nick; layer.close(); toast('저장했어요');
      // 서버 모임이면 모임 사람들에게 보이는 이름도 바꿈
      if (isRealServer()) server.updateMe(store.state.server.id, { name: me.name, nick: me.nick }).catch(e => toast(e.message));
    } }, '저장')), { title: '내 정보' });
}

function openAch() {
  const st = store.state;
  const body = h('div', { class: 'ach-list' });
  const keys = Object.keys(ACH);
  body.append(h('p', { class: 'muted' }, `${Object.keys(st.ach).length}개 달성, 숨겨진 도전과제는 해 보면 나타나요.`));
  for (const k of keys) {
    const a = ACH[k], got = st.ach[k];
    body.append(h('div', { class: 'ach-item' + (got ? ' got' : '') },
      h('div', { class: 'ach-badge small' }, achBadge(k, !!got, 40)),
      h('div', {}, h('b', {}, got || a.open ? a.name : '???'), h('small', {}, got ? a.text : a.open ? '아직 달성하지 않았어요' : (ACH_HINTS[k] ? '힌트: ' + ACH_HINTS[k] : '숨겨진 도전과제')),
        got && a.unlock ? h('small', { class: 'ach-unlock' }, '해금: ' + a.unlock) : null)));
  }
  page('도전과제', body);
}

function openInvite() {
  const st = store.state;
  const url = location.origin + location.pathname + '#join=' + st.server.code;
  // 카카오톡은 공유 제목과 본문을 이어 붙여 보여 줘서, 제목 없이 본문만 보냄 (앱 이름이 두 번 나오지 않게)
  const text = `'${st.server.name}' 모임에 초대해요.\n작은 마음 하나를 별 하나로, 일 년 동안 함께 차곡차곡 담아 가요.\n\n아래 링크로 들어와서 카카오로 시작하면 돼요.\n${url}\n\n초대 코드를 물어보면 ${st.server.code} 를 넣어 주세요.`;
  sheet(h('div', { class: 'invite' },
    h('p', {}, `${st.server.name}`),
    h('div', { class: 'code' }, st.server.code),
    h('p', { class: 'muted small' }, '초대 코드는 누구에게나 공유할 수 있어요. 엉뚱한 사람이 들어오면 모임 관리자가 내보내고 코드를 새로 바꿀 수 있어요.'),
    h('div', { class: 'row-gap' },
      h('button', { class: 'btn primary', onclick: async () => {
        // 안드로이드 앱은 웹뷰라 navigator.share가 없음 → 앱의 공유 창으로
        if (window.DamdaLab && window.DamdaLab.share) { try { window.DamdaLab.share(text); } catch (e) {} }
        else if (navigator.share) { try { await navigator.share({ text }); } catch (e) {} }
        else { await navigator.clipboard?.writeText(text); toast('초대 문구를 복사했어요'); }
      } }, icon('share'), ' 공유하기'),
      h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(st.server.code); toast('코드를 복사했어요'); } catch (e) { toast('복사하지 못했어요'); } } }, '코드 복사'))), { title: '초대하기' });
}

function openAdmin() {
  const st = store.state;
  const body = h('div', { class: 'admin' });
  const isApp = st.me.role === 'admin';
  const render = () => {
    body.innerHTML = '';
    body.append(
      h('div', { class: 'set-sec' }, h('h2', {}, '전체 공지'),
        h('p', { class: 'muted small' }, '홈 위에 공지로 떠요. 두 줄이 넘으면 \'공지 보러 가기\'로 전체를 볼 수 있어요.'),
        h('div', { class: 'row-gap' }, h('button', { class: 'btn primary', onclick: () => openNoticeForm(null) }, '공지 쓰기'), h('button', { class: 'btn', onclick: () => openNotices() }, '공지 목록'))),
      h('div', { class: 'set-sec' }, h('h2', {}, '초대 코드'),
        h('div', { class: 'code' }, st.server.code),
        h('button', { class: 'btn', onclick: async () => {
          const a = await confirmBox('정말 초대 코드를 바꿀까요? 기존 초대 링크와 코드는 더 이상 사용할 수 없게 돼요.', { ok: '예', cancel: '아니오', danger: true });
          if (!a) return;
          const b = await confirmBox('초대 코드를 새로 갱신합니다.', { ok: '확인', cancel: '취소' });
          if (!b) return;
          st.server.code = 'DAMDA-' + Math.random().toString(36).slice(2, 6).toUpperCase(); store.save(); render(); toast('초대 코드를 새로 바꿨어요');
        } }, '초대 코드 새로 바꾸기')),
      h('div', { class: 'set-sec' }, h('h2', {}, `회원 (${demoMembers().length + 1}명)`),
        h('p', { class: 'muted small' }, isApp ? '앱 관리자는 모임 관리자를 지정하거나 해제할 수 있어요. 모임 관리자는 모두 같은 권한이에요.' : '이름을 보고 모르는 사람이 있으면 내보낼 수 있어요.'),
        ...demoMembers().map(m => {
          const adm = st.server.admins.includes(m.id);
          return h('div', { class: 'member-row' },
            h('div', {}, h('b', {}, m.name), h('small', {}, ` ${m.nick}`), adm ? h('span', { class: 'badge' }, '모임 관리자') : null),
            h('div', { class: 'row-gap' },
              isApp ? h('button', { class: 'btn tiny', onclick: () => { if (adm) st.server.admins = st.server.admins.filter(x => x !== m.id); else st.server.admins.push(m.id); store.save(); render(); } }, adm ? '관리자 해제' : '관리자 지정') : null,
              h('button', { class: 'btn tiny danger-line', onclick: async () => {
                if (await confirmBox(`${m.name} 님을 정말 내보낼까요? 기록도 함께 지워져요.`, { ok: '내보내기', danger: true })) {
                  st.kicked.push(m.id); st.server.admins = st.server.admins.filter(x => x !== m.id); store.save(); render(); toast(`${m.name} 님을 내보냈어요`);
                }
              } }, '내보내기')));
        })));
  };
  render();
  page('모임 관리', body);
}

// ---------- 모임 바꾸기 (모임마다 병이 따로) ----------
async function openSwitchGroup() {
  const st = store.state;
  const list = h('div', { class: 'server-list' }, h('p', { class: 'muted small' }, '내 모임을 불러오는 중…'));
  let layer;
  layer = sheet(h('div', { class: 'form' }, list,
    h('button', { class: 'btn wide', onclick: async () => { layer.close(); await flush().catch(() => {}); leaveToStart(''); } }, '초대 코드로 들어가기, 새 모임 만들기')),
    { title: '모임 바꾸기' });
  try {
    const user = await server.currentUser();
    const gs = (await server.myGroups(user.id, { held: true })).filter(g => !g.deletedAt || g.role === 'owner');
    list.innerHTML = '';
    const { daysLeft, confirmAndRestoreGroup } = await import('./groupdelete.js');
    for (const g of gs) {
      if (g.deletedAt) { // 내가 관리자인 삭제 대기 모임: 눌러서 되살리기
        list.append(h('button', { class: 'server-card', onclick: async () => { if (await confirmAndRestoreGroup(g)) { layer.close(); openSwitchGroup(); } } },
          h('b', {}, g.groupName), h('small', {}, `삭제 대기, ${daysLeft(g.deletedAt)}일 남음. 눌러서 되살리기`)));
        continue;
      }
      const cur = g.id === st.server.id;
      list.append(h('button', { class: 'server-card' + (cur ? ' on' : ''), disabled: cur, onclick: async () => {
        layer.close();
        await flush().catch(() => {});
        const { enterGroup, askImport, applyImportChoice } = await import('../sync.js');
        const { setServerMe } = await import('../store.js');
        const admin = await server.isAppAdmin(user.id).catch(() => false);
        setServerMe(user, g, admin);
        const r = await enterGroup(user, g.id);
        if (r.ask) applyImportChoice(await askImport(r.ask, DEVICE_WORD));
        await store.saveNow();
        location.reload();
      } }, h('b', {}, g.groupName), h('small', {}, cur ? '지금 모임' : `${ROLE_WORD[g.role]}, ${g.myNick}`)));
    }
  } catch (e) { list.innerHTML = ''; list.append(h('p', { class: 'form-err' }, e.message || '인터넷 연결을 확인해 주세요.')); }
}

// ---------- 서버 모임 관리 (관리자, 부관리자, 앱 관리자) ----------
const ROLE_WORD = { owner: '관리자', sub: '부관리자', member: '회원' };
async function leaveCurrent() {
  const st = store.state;
  if (st.server.role === 'owner') { toast('관리자는 모임을 나가기 전에 다른 사람에게 관리자를 넘겨야 해요'); return; }
  if (!(await confirmBox(`${st.server.name}에서 나갈까요? 다시 들어오려면 초대 코드가 있어야 해요.`, { ok: '나가기', danger: true }))) return;
  try { await server.leaveGroup(st.server.id); leaveToStart('모임에서 나왔어요'); } catch (e) { toast(e.message); }
}
function openAdminReal() {
  const st = store.state, gid = st.server.id;
  const body = h('div', { class: 'admin' });
  let layer;
  const run = async (fn, done) => { try { const r = await fn(); if (done) toast(done); return r ?? true; } catch (e) { toast(e.message || '잠시 뒤 다시 해 주세요'); return false; } };
  const render = async () => {
    const mine = st.server.role, isOwner = mine === 'owner', isSub = mine === 'sub', isApp = st.me.role === 'admin';
    body.innerHTML = '';
    body.append(h('p', { class: 'muted small pad' }, '불러오는 중…'));
    let ms = [], bs = [], rs = [];
    try { [ms, bs, rs] = await Promise.all([server.members(gid), (isOwner || isSub) ? server.bans(gid) : [], server.reports(gid).catch(() => [])]); }
    catch (e) { body.innerHTML = ''; body.append(h('p', { class: 'form-err pad' }, e.message)); return; }
    body.innerHTML = '';
    const subs = ms.filter(m => m.role === 'sub').length;
    body.append(
      h('div', { class: 'set-sec' }, h('h2', {}, '전체 공지'),
        h('p', { class: 'muted small' }, '홈 위에 공지로 떠요. 모임 사람 모두에게 보여요.'),
        h('div', { class: 'row-gap' }, h('button', { class: 'btn primary', onclick: () => openNoticeForm(null) }, '공지 쓰기'), h('button', { class: 'btn', onclick: () => openNotices() }, '공지 목록'))),
      (isOwner || isSub) ? h('div', { class: 'set-sec' }, h('h2', {}, '초대 코드'),
        h('div', { class: 'code' }, st.server.code),
        h('button', { class: 'btn', onclick: async () => {
          if (!(await confirmBox('정말 초대 코드를 바꿀까요? 기존 초대 링크와 코드는 더 이상 사용할 수 없게 돼요.', { ok: '예', cancel: '아니오', danger: true }))) return;
          if (!(await confirmBox('초대 코드를 새로 갱신합니다.', { ok: '확인', cancel: '취소' }))) return;
          const c = await run(() => server.renewCode(gid), '초대 코드를 새로 바꿨어요');
          if (c) { st.server.code = c; store.save(); render(); }
        } }, '초대 코드 새로 바꾸기')) : null,
      isOwner ? h('div', { class: 'set-sec' }, h('h2', {}, '모임 이름'),
        h('p', {}, st.server.name),
        h('button', { class: 'btn', onclick: () => renameSheet() }, '모임 이름 바꾸기')) : null,
      h('div', { class: 'set-sec' }, h('h2', {}, `회원 (${ms.length}명)`),
        h('p', { class: 'muted small' }, isOwner ? `이름을 누르면 부관리자(지금 ${subs}/3명), 관리자 넘기기, 채팅 금지, 내보내기를 할 수 있어요.` : '회원 이름을 누르면 채팅 금지, 내보내기를 할 수 있어요.'),
        ...ms.map(m => {
          const self = m.user_id === st.me.uid;
          const acts = self ? [] : actionsFor(m, mine, subs);
          return h('button', { class: 'member-row' + (acts.length ? '' : ' plain'), disabled: !acts.length, onclick: () => memberSheet(m, acts) },
            h('div', {}, h('b', {}, m.name), h('small', {}, ` ${m.nick}`), self ? h('small', {}, ' (나)') : null),
            h('div', { class: 'row-gap' },
              m.role !== 'member' ? h('span', { class: 'badge' }, ROLE_WORD[m.role]) : null,
              m.chat_banned ? h('span', { class: 'badge warn' }, '채팅 금지') : null));
        })),
      reportSec(rs, ms),
      (isOwner || isSub) ? h('div', { class: 'set-sec' }, h('h2', {}, `내보낸 사람 (${bs.length}명)`),
        h('p', { class: 'muted small' }, '내보낸 사람은 초대 코드가 있어도 다시 들어올 수 없어요. 풀어 주면 다시 들어올 수 있어요.'),
        ...bs.map(b => h('div', { class: 'member-row plain' }, h('div', {}, h('b', {}, b.name || '(이름 없음)')),
          h('button', { class: 'btn tiny', onclick: async () => {
            if (!(await confirmBox(`${b.name || '이 사람'} 님을 풀어 줄까요? 초대 코드로 다시 들어올 수 있게 돼요.`, { ok: '풀어 주기' }))) return;
            if (await run(() => server.unbanMember(gid, b.user_id), '풀어 줬어요')) render();
          } }, '풀어 주기')))) : null,
      (isOwner || isApp) ? h('div', { class: 'set-sec' }, h('h2', {}, '모임 삭제'),
        h('p', { class: 'muted small' }, '모임과 회원 목록이 모두 지워지고 되돌릴 수 없어요.'),
        h('button', { class: 'btn danger-line', onclick: () => deleteSheet() }, '모임 삭제하기')) : null);
  };
  // 신고: 처리 안 한 것 먼저. [처리함]을 누르면 아래로 (회원을 누르면 채팅 금지, 내보내기)
  const REASON = { abuse: '욕설, 비방', spam: '스팸, 도배', etc: '기타' };
  const reportSec = (rs, ms) => {
    const nick = id => (ms.find(m => m.user_id === id) || {}).nick;
    const open = rs.filter(r => !r.done_at), done = rs.filter(r => r.done_at).slice(0, 10);
    const row = r => h('div', { class: 'member-row plain report-row' + (r.done_at ? ' done' : '') },
      h('div', {}, h('b', {}, nick(r.target) || r.target_nick || '(나간 사람)'), h('small', {}, ` ${REASON[r.reason]}${r.place === 'chat' ? ', 메시지' : ', 공간'}`),
        r.detail ? h('div', { class: 'muted small' }, r.detail) : null,
        h('div', { class: 'muted small' }, `${new Date(r.created_at).toLocaleDateString('ko-KR')} 신고: ${nick(r.reporter) || '(나간 사람)'}`)),
      r.done_at ? h('span', { class: 'badge' }, '처리함') : h('button', { class: 'btn tiny', onclick: async () => { if (await run(() => server.resolveReport(r.id), '처리함으로 표시했어요')) render(); } }, '처리함'));
    return h('div', { class: 'set-sec' }, h('h2', {}, `신고 (${open.length}건)`),
      h('p', { class: 'muted small' }, rs.length ? '확인하고 필요하면 그 사람을 채팅 금지하거나 내보내 주세요. 신고한 사람은 상대에게 알리지 않아요.' : '아직 들어온 신고가 없어요.'),
      ...open.map(row), ...done.map(row));
  };
  // 이 사람에게 내가 할 수 있는 일
  const actionsFor = (m, mine, subs) => {
    const a = [];
    if (m.role === 'owner') return a;
    if (mine === 'owner') {
      if (m.role === 'sub') a.push(['부관리자 해제', async () => { if (await run(() => server.setSub(gid, m.user_id, false), '부관리자를 해제했어요')) render(); }]);
      else a.push([subs >= 3 ? '부관리자로 정하기 (3명이 꽉 찼어요)' : '부관리자로 정하기', async () => { if (await run(() => server.setSub(gid, m.user_id, true), '부관리자로 정했어요')) render(); }, subs >= 3]);
      a.push(['관리자 넘기기', async () => {
        if (!(await confirmBox(`관리자를 ${m.name} 님에게 넘길까요? 넘기면 나는 부관리자가 돼요. (부관리자가 이미 3명이면 회원)`, { ok: '넘기기', danger: true }))) return;
        if (!(await confirmBox(`${m.name} 님이 이 모임의 관리자가 됩니다.`, { ok: '확인' }))) return;
        if (await run(() => server.transferOwner(gid, m.user_id), '관리자를 넘겼어요')) { const { syncServer } = await import('./onboarding.js'); await syncServer(); layer.close(); }
      }]);
    }
    if (mine === 'owner' || (mine === 'sub' && m.role === 'member')) {
      a.push([m.chat_banned ? '채팅 금지 풀기' : '채팅 금지', async () => {
        if (!m.chat_banned && !(await confirmBox(`${m.name} 님의 채팅을 막을까요? 메시지만 못 보내고 다른 기능은 그대로 쓸 수 있어요.`, { ok: '채팅 금지' }))) return;
        if (await run(() => server.setChatBan(gid, m.user_id, !m.chat_banned), m.chat_banned ? '채팅 금지를 풀었어요' : '채팅을 막았어요')) render();
      }]);
      a.push(['내보내기', async () => {
        if (!(await confirmBox(`${m.name} 님을 정말 내보낼까요? 같은 초대 코드로 다시 들어올 수 없어요. 나중에 '내보낸 사람'에서 풀어 줄 수 있어요.`, { ok: '내보내기', danger: true }))) return;
        if (await run(() => server.kickMember(gid, m.user_id), `${m.name} 님을 내보냈어요`)) render();
      }, false, true]);
    }
    return a;
  };
  const memberSheet = (m, acts) => {
    let sh;
    sh = sheet(h('div', { class: 'act-list' }, ...acts.map(([label, fn, off, danger]) => h('button', { class: 'btn wide' + (danger ? ' danger-line' : ''), disabled: !!off, onclick: () => { sh.close(); fn(); } }, label))),
      { title: `${m.name} (${m.nick})` });
  };
  const renameSheet = () => {
    const inp = h('input', { class: 'field', value: st.server.name, maxlength: 30, 'aria-label': '모임 이름' });
    let sh;
    sh = sheet(h('div', { class: 'form' }, h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '새 모임 이름'), inp),
      h('button', { class: 'btn primary wide', onclick: async () => {
        const v = inp.value.trim(); if (!v) { toast('모임 이름을 써 주세요'); return; }
        if (await run(() => server.renameGroup(gid, v), '모임 이름을 바꿨어요')) { st.server.name = v; store.save(); store.emit('me'); sh.close(); render(); }
      } }, '바꾸기')), { title: '모임 이름 바꾸기' });
  };
  const deleteSheet = () => {
    const inp = h('input', { class: 'field', placeholder: st.server.name, 'aria-label': '모임 이름 확인' });
    const btn = h('button', { class: 'btn wide danger-line', disabled: true, onclick: async () => {
      const { confirmAndDeleteGroup, deletedMsg } = await import('./groupdelete.js');
      const r = await confirmAndDeleteGroup({ id: gid, name: st.server.name }, inp.value);
      if (r) leaveToStart(deletedMsg(r));
    } }, '모임 삭제하기');
    inp.addEventListener('input', () => { btn.disabled = inp.value.trim() !== st.server.name; });
    sheet(h('div', { class: 'form' }, h('p', {}, `확인을 위해 모임 이름 '${st.server.name}'을(를) 똑같이 써 주세요.`), inp, btn), { title: '모임 삭제' });
  };
  render();
  layer = page('모임 관리', body);
}

export function openA2HS() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const kakao = /KAKAOTALK/i.test(navigator.userAgent);
  sheet(h('div', { class: 'a2hs' },
    kakao ? h('p', { class: 'warn' }, '카카오톡 안에서는 홈 화면에 추가할 수 없어요. 오른쪽 아래(또는 위) 메뉴에서 "다른 브라우저로 열기"를 먼저 눌러 주세요.') : null,
    ios ? h('ol', {}, h('li', {}, 'Safari에서 열어요.'), h('li', {}, '아래쪽 공유 버튼(네모에 화살표)을 눌러요.'), h('li', {}, '"홈 화면에 추가"를 눌러요.'))
      : h('ol', {}, h('li', {}, '크롬이나 삼성 인터넷에서 열어요.'), h('li', {}, '메뉴(⋮ 또는 ≡)를 눌러요.'), h('li', {}, '"홈 화면에 추가" 또는 "앱 설치"를 눌러요.')),
    h('p', { class: 'muted small' }, '홈 화면에 추가하면 앱처럼 열리고, 인터넷이 약할 때도 열려요. 기록도 더 안정적으로 보관돼요.')), { title: '홈 화면에 추가하기' });
}

function makePastYear() {
  const st = store.state, y = YEAR() - 1;
  if (st.years[y]) { toast(`${y}년 공간이 이미 있어요. 전체 목록에서 연도를 골라 보세요`); return; }
  st.years[y] = JSON.parse(JSON.stringify(store.space()));
  const sp = st.years[y];
  sp.jars = [{ id: 'past' + y, layout: {} }]; sp.activeJar = 'past' + y; sp.board = { h: 1, layout: {} };
  const samples = [['성탄 장식', '청년부실 성탄 장식을 같이 달았다.'], ['수련회 짐', '수련회 짐을 차에 실었다.'], ['첫 인사', '새로 온 친구에게 먼저 인사했다.'], ['빈 의자 정리', '예배 후 의자를 줄 맞춰 정리했다.'], ['', '봉사 마치고 남은 간식을 나눠 드렸다.']];
  samples.forEach((s, i) => { const id = uid(); st.elements[id] = { id, kind: 'star', color: ['butter', 'pink', 'sky', 'mint', 'lilac'][i], size: 'm', img: null, title: s[0], body: s[1], date: `${y}-12-${10 + i}`, createdAt: Date.now() - 1e9 + i, year: y, jarId: 'past' + y, empty: false }; });
  store.save(); toast(`${y}년 공간을 만들었어요. 전체 목록에서 연도를 골라 보세요`);
}
