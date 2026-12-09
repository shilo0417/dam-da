// 공지사항: 관리자가 쓰는 전체 공지 + 12월 연말 안내(자동)
import { DEVICE_WORD } from '../device.js';
// - 홈 위 작은 팝업은 연말 공지와 같은 크기·두 줄. 넘치면 '…'로 줄이고 '공지 보러 가기'를 함께 보여 줌
import { h, uid, prettyDate, ymd } from '../util.js';
import { store, canManage } from '../store.js';
import { page, sheet, toast, confirmBox } from './kit.js';
import { syncActive, refreshNotices, saveNotice, deleteNotice } from '../sync.js';

// 공지를 쓰고 고칠 수 있는 사람: 서버 모임이면 관리자, 부관리자, 앱 관리자 / 체험이면 예전처럼 (store.canManage)
const isAdmin = () => canManage();

function yearNotice(now = new Date()) {
  if (now.getMonth() !== 11) return null;
  const y = now.getFullYear();
  return { id: 'year-' + y, system: true, at: new Date(y, 11, 1).getTime(),
    title: `${y}년 공간은 12월 31일까지 꾸밀 수 있어요.`,
    body: '1월 1일부터는 같은 꾸밈으로 새 병이 시작되고, 올해 공간은 보기만 할 수 있어요.' };
}
// 보여 줄 공지들 (최근 것 먼저)
export function allNotices() {
  const list = (store.state.notices || []).slice().sort((a, b) => b.at - a.at);
  const yn = yearNotice(); if (yn) list.push(yn);
  return list;
}
function hiddenIds() {
  const n = store.state.notice || (store.state.notice = {});
  if (!n.hidden) n.hidden = []; return n.hidden;
}
// 홈 팝업: 아직 '다시 보지 않기' 안 했고, 이번에 닫지 않은 가장 최근 공지 하나
export function noticePopup(onGone) {
  const hidden = hiddenIds(), y = new Date().getFullYear();
  const n = allNotices().find(x => !hidden.includes(x.id) && !(x.system && store.state.notice.hiddenYear === y) && !sessionStorage.getItem('noticeClosed:' + x.id));
  if (!n) return null;
  const text = h('div', { class: 'notice-text' }, h('b', {}, n.title), n.body ? ' ' + n.body : '');
  const gone = () => { el.remove(); onGone && onGone(); };
  const btns = h('div', { class: 'notice-btns' });
  const el = h('div', { class: 'notice', role: 'note' }, text, btns);
  const close = h('button', { class: 'btn tiny ghost', onclick: () => { sessionStorage.setItem('noticeClosed:' + n.id, '1'); gone(); } }, '닫기');
  const never = h('button', { class: 'btn tiny ghost', onclick: () => { hiddenIds().push(n.id); store.save(); gone(); } }, '다시 보지 않기');
  const more = h('button', { class: 'btn tiny primary', onclick: () => { sessionStorage.setItem('noticeClosed:' + n.id, '1'); gone(); openNotices(n.id); } }, '공지 보러 가기');
  btns.append(close, never);
  // 두 줄에 다 들어가지 않으면 '…' (CSS) + 공지 보러 가기
  requestAnimationFrame(() => { if (text.scrollHeight > text.clientHeight + 2) btns.prepend(more); });
  return el;
}

export function openNotices(focusId) {
  const body = h('div', { class: 'notices' });
  // 편집 모드: 위의 [편집]을 누르면 공지마다 [고치기] [지우기]가 나옴 (자동 안내는 제외)
  let editing = false;
  const render = () => {
    body.innerHTML = '';
    const list = allNotices();
    if (!list.length) body.append(h('p', { class: 'muted empty-note' }, '아직 공지가 없어요.'));
    for (const n of list) {
      const card = h('article', { class: 'notice-card' + (n.id === focusId ? ' focus' : ''), id: 'nt-' + n.id },
        h('div', { class: 'notice-card-head' }, h('b', {}, n.title), h('small', { class: 'muted' }, n.system ? '자동 안내' : prettyDate(ymd(new Date(n.at))))),
        n.body ? h('p', { class: 'notice-card-body' }, n.body) : null,
        editing && isAdmin() && !n.system ? h('div', { class: 'row-gap notice-edit' },
          h('button', { class: 'btn tiny', onclick: () => openNoticeForm(n, render) }, '고치기'),
          h('button', { class: 'btn tiny danger', onclick: async () => {
            if (!(await confirmBox('이 공지를 지울까요?', { ok: '지우기', danger: true }))) return;
            if (syncActive()) { try { await deleteNotice(n.id); } catch (e) { toast(e.message); return; } }
            else { store.state.notices = store.state.notices.filter(x => x.id !== n.id); store.save(); }
            render();
          } }, '지우기')) : null);
      body.append(card);
    }
    if (editing && !list.some(n => !n.system)) body.append(h('p', { class: 'muted small' }, '고치거나 지울 공지가 없어요. (12월 연말 안내는 자동이라 고칠 수 없어요)'));
    if (focusId) requestAnimationFrame(() => { const f = body.querySelector('#nt-' + focusId); f && f.scrollIntoView({ block: 'start' }); });
  };
  render();
  // 서버 모임이면 열 때 새 공지를 받아 옴
  if (syncActive()) refreshNotices().then(render);
  const editBtn = h('button', { class: 'btn tiny', onclick: () => {
    editing = !editing; editBtn.textContent = editing ? '완료' : '편집'; editBtn.classList.toggle('primary', editing); render();
  } }, '편집');
  page('공지사항', body, { actions: isAdmin() ? [editBtn, h('button', { class: 'btn tiny primary', onclick: () => openNoticeForm(null, render) }, '공지 쓰기')] : [] });
}

// 관리자: 전체 공지 쓰기·고치기 (체험 버전은 이 폰에만, 서버 연결 후 모두에게)
export function openNoticeForm(n, after) {
  const title = h('input', { class: 'field', placeholder: '제목 (홈 공지에 굵게 보여요)', maxlength: 60, value: n ? n.title : '' });
  const text = h('textarea', { class: 'field', rows: 7, placeholder: '내용. 길어지면 홈 공지에는 두 줄까지만 보이고 \'공지 보러 가기\'가 생겨요.' }, n ? n.body : '');
  let layer;
  const save = async () => {
    const t = title.value.trim(), b = text.value.trim();
    if (!t) { title.focus(); toast('제목을 써 주세요'); return; }
    if (syncActive()) {
      try { await saveNotice(n, t, b); } catch (e) { toast(e.message || '잠시 뒤 다시 해 주세요'); return; }
      layer.close(); toast(n ? '공지를 고쳤어요' : '공지를 올렸어요'); after && after(); return;
    }
    const st = store.state; st.notices = st.notices || [];
    if (n) Object.assign(n, { title: t, body: b, edited: Date.now() });
    else st.notices.push({ id: uid(), title: t, body: b, at: Date.now(), by: st.me ? st.me.nick : '' });
    store.save(); store.emit('notices'); layer.close(); toast(n ? '공지를 고쳤어요' : '공지를 올렸어요'); after && after();
  };
  layer = sheet(h('div', { class: 'form' },
    h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '제목'), title),
    h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '내용'), text),
    h('p', { class: 'muted small' }, syncActive() ? '모임 사람 모두에게 보여요.' : `체험 버전에서는 이 ${DEVICE_WORD}에서만 보여요.`),
    h('div', { class: 'form-foot' }, h('button', { class: 'btn primary wide', onclick: save }, n ? '고치기' : '올리기'))), { title: n ? '공지 고치기' : '전체 공지 쓰기', cls: 'form-sheet' });
}
