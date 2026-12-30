// 앱 관리 (앱 관리자만): 모든 모임 보기, 비상시 관리자 바꾸기, 모임 삭제, 앱 관리자 넘기기
// 서버 함수는 supabase/04_앱관리.sql. 앱 관리자가 아니면 서버가 거절하므로 화면이 떠도 아무것도 못 함
import { store } from '../store.js';
import * as server from '../server.js';
import { h } from '../util.js';
import { page, sheet, toast, confirmBox } from './kit.js';
import { daysLeft, confirmAndRestoreGroup } from './groupdelete.js';

const ROLE = { owner: '관리자', sub: '부관리자', member: '회원' };
const day = t => new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

export function openAppAdmin() {
  const st = store.state;
  const body = h('div', { class: 'admin app-admin' });
  const run = async (fn, done) => { try { const r = await fn(); if (done) toast(done); return r ?? true; } catch (e) { toast(e.message || '잠시 뒤 다시 해 주세요'); return false; } };
  const render = async () => {
    body.innerHTML = '';
    body.append(h('p', { class: 'muted small pad' }, '불러오는 중…'));
    let gs = [], admins = [];
    try { [gs, admins] = await Promise.all([server.appGroups(), server.appAdminList()]); }
    catch (e) { body.innerHTML = ''; body.append(h('p', { class: 'form-err pad' }, e.message)); return; }
    body.innerHTML = '';
    body.append(
      h('div', { class: 'set-sec' }, h('h2', {}, `모든 모임 (${gs.length}개)`),
        h('p', { class: 'muted small' }, '내가 들어가 있지 않은 모임도 보여요. 모임을 누르면 회원을 보고, 관리자를 바꾸거나 모임을 지울 수 있어요. 평소에는 각 모임 관리자가 운영하고, 여기는 비상시에만 써요.'),
        ...gs.map(g => h('button', { class: 'member-row', onclick: () => groupSheet(g) },
          h('div', {}, h('b', {}, g.name), h('div', { class: 'muted small' }, `관리자 ${g.owner_name || '(없음)'}${g.owner_nick ? ` ${g.owner_nick}` : ''}, ${g.members}명, ${day(g.created_at)}`)),
          g.deleted_at ? h('span', { class: 'badge' }, `삭제 대기 ${daysLeft(g.deleted_at)}일`) : st.server.id === g.id ? h('span', { class: 'badge' }, '지금 모임') : null))),
      h('div', { class: 'set-sec' }, h('h2', {}, `앱 관리자 (${admins.length}명)`),
        h('p', { class: 'muted small' }, '앱 관리자는 모든 모임을 보고 비상시 관리자를 바꾸거나 모임을 지울 수 있어요. 다른 사람에게 넘기려면 먼저 그 사람을 앱 관리자로 정한 뒤 나를 빼요. 정할 사람은 위 모임 목록에서 골라요.'),
        ...admins.map(a => h('div', { class: 'member-row plain' },
          h('div', {}, h('b', {}, a.name || '(이름 없음)'), a.nick ? h('small', {}, ` ${a.nick}`) : null, a.user_id === st.me.uid ? h('small', {}, ' (나)') : null),
          h('button', { class: 'btn tiny', disabled: admins.length <= 1, onclick: async () => {
            const me = a.user_id === st.me.uid;
            if (!(await confirmBox(me ? '나를 앱 관리자에서 뺄까요? 빼면 이 화면을 다시 열 수 없어요.' : `${a.name || '이 사람'} 님을 앱 관리자에서 뺄까요?`, { ok: '빼기', danger: true }))) return;
            if (await run(() => server.appAdminSet(a.user_id, false), '앱 관리자에서 뺐어요')) { if (me) { st.me.role = 'member'; store.save(); layer.close(); } else render(); }
          } }, '빼기')))));
  };
  // 모임 하나: 회원 목록 + 관리자 바꾸기 / 앱 관리자로 정하기 / 모임 삭제
  const groupSheet = async g => {
    let ms = [];
    try { ms = await server.members(g.id); } catch (e) { toast(e.message); return; }
    const sh = sheet(h('div', { class: 'admin' },
      h('p', { class: 'muted small' }, `초대 코드 ${g.invite_code}, ${day(g.created_at)} 만듦`),
      h('div', { class: 'set-sec' }, h('h2', {}, `회원 (${ms.length}명)`),
        h('p', { class: 'muted small' }, '이름을 누르면 관리자로 바꾸거나 앱 관리자로 정할 수 있어요.'),
        ...ms.map(m => h('button', { class: 'member-row', onclick: () => personSheet(g, m, () => { sh.close(); render(); }) },
          h('div', {}, h('b', {}, m.name), h('small', {}, ` ${m.nick}`), m.user_id === st.me.uid ? h('small', {}, ' (나)') : null),
          m.role !== 'member' ? h('span', { class: 'badge' }, ROLE[m.role]) : null))),
      g.deleted_at ? h('p', { class: 'muted small', style: 'margin-top:18px' }, `삭제 대기 중이에요. ${daysLeft(g.deleted_at)}일 뒤 완전히 지워져요.`) : null,
      g.deleted_at ? h('button', { class: 'btn wide', onclick: async () => { if (await confirmAndRestoreGroup({ ...g, deletedAt: g.deleted_at })) { sh.close(); render(); } } }, '이 모임 되살리기') : null,
      h('button', { class: 'btn wide danger-line', style: 'margin-top:18px', onclick: () => deleteSheet(g, () => { sh.close(); render(); }) }, g.deleted_at ? '기다리지 않고 바로 완전히 지우기' : '이 모임 삭제하기')), { title: g.name });
  };
  const personSheet = (g, m, done) => {
    const acts = [];
    if (m.role !== 'owner') acts.push(['이 사람을 관리자로 바꾸기', async () => {
      if (!(await confirmBox(`'${g.name}'의 관리자를 ${m.name} 님으로 바꿀까요? 지금 관리자는 부관리자(3명이 차 있으면 회원)가 돼요.`, { ok: '바꾸기', danger: true }))) return;
      if (await run(() => server.appSetOwner(g.id, m.user_id), '관리자를 바꿨어요')) { if (g.id === st.server.id) setTimeout(() => location.reload(), 600); done(); }
    }]);
    acts.push(['앱 관리자로 정하기', async () => {
      if (!(await confirmBox(`${m.name} 님을 앱 관리자로 정할까요? 모든 모임을 보고 관리할 수 있게 돼요.`, { ok: '정하기' }))) return;
      if (await run(() => server.appAdminSet(m.user_id, true), '앱 관리자로 정했어요')) done();
    }]);
    const sh = sheet(h('div', { class: 'act-list' }, ...acts.map(([label, fn]) => h('button', { class: 'btn wide', onclick: () => { sh.close(); fn(); } }, label))), { title: `${m.name} (${m.nick})` });
  };
  const deleteSheet = (g, done) => {
    const inp = h('input', { class: 'field', placeholder: g.name, 'aria-label': '모임 이름 확인' });
    const btn = h('button', { class: 'btn wide danger-line', disabled: true, onclick: async () => {
      const { confirmAndDeleteGroup, deletedMsg } = await import('./groupdelete.js');
      const r = await confirmAndDeleteGroup(g, inp.value);
      if (r) {
        sh.close(); toast(deletedMsg(r));
        if (g.id === st.server.id) { const { leaveToStart } = await import('./onboarding.js'); leaveToStart(deletedMsg(r)); } else done();
      }
    } }, '모임 삭제하기');
    inp.addEventListener('input', () => { btn.disabled = inp.value.trim() !== g.name; });
    const sh = sheet(h('div', { class: 'form' }, h('p', {}, `확인을 위해 모임 이름 '${g.name}'을(를) 똑같이 써 주세요.`), inp, btn), { title: '모임 삭제' });
  };
  render();
  const layer = page('앱 관리', body);
}
