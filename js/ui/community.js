// 청년회 전체 목록(예배당 장의자) → 다른 사람 공간 방문, 1:1 메시지, 연도 선택
import { h, $ } from '../util.js';
import { store, YEAR } from '../store.js';
import { demoMembers, member } from '../demo.js';
import { page, toast, icon, pushLayer, backGuard } from './kit.js';
import { drawThumb } from '../art/thumb.js';
import { SpaceScene } from '../scene/space.js';
import { openZoom } from './zoom.js';
import { unlock } from '../ach.js';
import { home } from './home.js';
import { updateChatDot, topTools } from './home.js';
import { closeAllLayers } from './kit.js';
import { tutorialEvent } from './tutorial.js';
import { applySpaceTone } from './bgtheme.js';
import { RoomScene } from '../scene/room.js';

function meAsMember(year) {
  const st = store.state;
  return { id: 'me', name: st.me.name, nick: st.me.nick, privacy: 'all', space: store.space(year), elements: store.elementsOf(year), me: true };
}

function membersFor(year) {
  const list = year === YEAR() ? [meAsMember(year), ...demoMembers()] : (store.state.years[year] ? [meAsMember(year)] : []);
  return list.sort((a, b) => (b.space.updatedAt || 0) - (a.space.updatedAt || 0));
}

export function openCommunity(year = YEAR()) {
  tutorialEvent('community');
  const st = store.state;
  const years = store.years();
  const body = h('div', { class: 'community' });
  const unreadTotal = () => Object.values(st.unread).reduce((a, b) => a + b, 0);
  const actions = topTools();
  if (years.length > 1) actions.unshift(h('button', { class: 'chip', onclick: () => openYears(y => { layer.close(); setTimeout(() => openCommunity(y), 280); }) }, `${year}년 ▾`));
  const render = () => {
    body.innerHTML = '';
    const list = membersFor(year);
    body.append(h('div', { class: 'church-head' },
      h('div', { class: 'church-title' }, st.server.name),
      h('div', { class: 'muted small' }, year === YEAR() ? `${list.length}명, 최근에 담은 순서` : `${year}년, 보기만 할 수 있어요`)));
    const per = window.innerWidth >= 600 ? 4 : 3;
    for (let i = 0; i < list.length; i += per) {
      const pew = h('div', { class: 'pew', style: { '--n': per } });
      const seats = h('div', { class: 'pew-seats' });
      list.slice(i, i + per).forEach(m => seats.append(seat(m, year)));
      pew.append(seats, h('div', { class: 'pew-back' }), h('div', { class: 'pew-bench' }), h('div', { class: 'pew-leg l' }), h('div', { class: 'pew-leg r' }));
      body.append(pew);
    }
    requestAnimationFrame(() => body.querySelectorAll('canvas[data-mid]').forEach(c => {
      const m = list.find(x => x.id === c.dataset.mid); if (!m) return;
      drawThumb(c, m.space, m.elements, { privacy: m.me ? 'all' : m.privacy, dark: st.settings.theme === 'dark' });
    }));
  };
  render();
  const layer = page(year === YEAR() ? '전체 목록' : `${year}년 전체 목록`, body, { actions, cls: 'community-page' });
  const unsub = store.subscribe(w => { if (w === 'chat') updateChatDot(); });
  const oc = layer.close; layer.close = p => { unsub(); oc(p); };
}

function seat(m, year) {
  const st = store.state;
  const unread = st.unread[m.id] || 0;
  const priv = !m.me && m.privacy === 'private';
  return h('button', { class: 'seat' + (m.me ? ' me' : ''), onclick: () => enter(m, year) },
    h('div', { class: 'seat-thumb' }, h('canvas', { 'data-mid': m.id }), priv ? h('div', { class: 'seat-lock' }, icon('lock')) : null),
    h('div', { class: 'seat-name' }, m.me ? m.nick + ' (나)' : m.nick, unread ? h('i', { class: 'dot on' }) : null));
}

function enter(m, year) {
  if (m.me) {
    if (year === YEAR()) { history.back(); return; }
    openVisit(m, year, true); return;
  }
  if (m.privacy === 'private') { toast('비공개 공간이에요'); return; }
  openVisit(m, year);
}

export function openVisit(m, year = YEAR(), ownPast = false) {
  const st = store.state;
  const host = h('div', { class: 'scene-host' });
  const stage = h('div', { class: 'stage visit-stage' }, host);
  const actions = topTools();
  // 아래 버튼 줄은 내 공간과 같은 자리: 전체 목록 / (가운데) 메시지 보내기 / 내 공간
  const bar = h('nav', { class: 'bottom-bar visit-bar' },
    h('button', { class: 'bar-btn', onclick: () => layer.close() }, icon('people'), h('span', {}, '전체 목록')),
    ownPast ? h('span') : h('button', { class: 'fab fab-chat', 'aria-label': m.nick + '에게 메시지', onclick: () => openChat(m) }, icon('chat')),
    h('button', { class: 'bar-btn', onclick: () => closeAllLayers() }, icon('home'), h('span', {}, '내 공간')));
  const note = ownPast ? h('div', { class: 'visit-note' }, `${year}년 공간, 보기만 할 수 있어요`)
    : m.privacy === 'shape' ? h('div', { class: 'visit-note' }, '마음만 공개된 공간이에요. 내용은 잠겨 있어요')
      : m.privacy === 'jar' ? h('div', { class: 'visit-note' }, m.space.mode === 'board' ? '보드판만 공개된 공간이에요' : '병만 공개된 공간이에요') : null;
  const body = h('div', { class: 'visit' }, stage, note, bar);
  let scene, roomSc = null;
  // 방까지 연 사람은 방부터 보여 줌 (병을 누르면 그 병으로, 왼쪽 위 '방'으로 돌아옴)
  const hasRoom = !ownPast && m.room && m.room.unlocked;
  let roomHost = null, roomBtn = null;
  if (hasRoom) {
    roomHost = h('div', { class: 'room-host visit-room' });
    host.classList.add('off');
    roomBtn = h('button', { class: 'visit-room-back off', onclick: () => showRoom() }, icon('back'), h('span', {}, '방'));
    stage.append(roomHost); // 병을 보는 동안 '방으로'는 위쪽 ‹ 하나가 맡음 (뒤로 버튼이 두 개로 보이지 않게)
  }
  let jarG = null; // 남의 병을 보는 동안 뒤로가기 = 왼쪽 위 '방'
  const showRoom = () => {
    if (jarG) { const g = jarG; jarG = null; if (g.active) g.release(); }
    host.classList.add('off'); roomBtn.classList.add('off');
    roomHost.classList.remove('off'); roomSc.resize(); roomSc.start();
    roomHost.animate([{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
  };
  const showJar = it => {
    if (!jarG) jarG = backGuard(() => { jarG = null; showRoom(); });
    roomSc.stop(); roomHost.classList.add('off');
    host.classList.remove('off'); roomBtn.classList.remove('off');
    if (scene) { if (it.ref.jarId) scene.setJar(it.ref.jarId); scene.resize(); }
    host.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
  };
  const layerEl = () => layer.el;
  const layer = page(ownPast ? `${year}년 내 공간` : `${m.nick}의 공간`, body, { actions, cls: 'visit-page', onClose: () => { scene && scene.destroy(); roomSc && roomSc.destroy(); } });
  if (hasRoom) layerEl().__onBack = () => { if (jarG) showRoom(); else layer.close(); };
  requestAnimationFrame(() => {
    if (hasRoom) {
      // 남의 방: 그 사람의 방·병으로 그림. 공개 범위가 '병만'이면 병 속 마음은 안 보임
      const els = m.privacy === 'jar' ? [] : m.elements.filter(e => !e.empty);
      const src = { room: m.room, years: () => [year], space: () => m.space, elementsOf: () => els, hasYear: y => y === year };
      roomSc = new RoomScene(roomHost, { src, readOnly: true, onOpen: it => showJar(it), onSelect: () => {}, onChange: () => {} });
      roomSc.setItems(JSON.parse(JSON.stringify(m.room.items)));
      roomHost.__scene = roomSc; // 점검용
      roomSc.resize(); roomSc.start();
      if (!openVisit.nudged) { openVisit.nudged = true; roomSc.nudge(); } // 처음 한 번만
    }
    scene = new SpaceScene(host, {
      owner: false, privacy: ownPast ? 'all' : m.privacy, bleed: layer.el,
      // 방을 보고 있는 동안(병 칸이 숨어 있을 때)은 병을 멈춰 둠: 안 보이는 병에서 떨어지는 소리·기울기 소리가 나지 않게
      covered: () => host.classList.contains('off'),
      onAchieve: key => unlock(key),
      onTap: (el, info, done) => openZoom(el, info, { texture: m.space.texture, face: m.space.face, locked: !ownPast && m.privacy === 'shape', onClose: done, reduce: st.settings.reduceMotion }),
    });
    // 방문할 때마다 새로 쌓이는 모습 (저장된 배치가 있으면 그 자리에서 시작)
    scene.setData(JSON.parse(JSON.stringify(m.space)), m.elements.filter(e => !e.empty));
    applySpaceTone(layer.el, m.space, scene);
  });
  if (!ownPast) { st.stats.visits++; unlock('visit'); store.save(); }
}

function openYears(onPick) {
  const body = h('div', { class: 'years' });
  let yl;
  for (const y of store.years()) {
    body.append(h('button', { class: 'year-card', onclick: () => { yl.close(); setTimeout(() => onPick(y), 250); } },
      h('b', {}, `${y}년`), h('small', {}, y === YEAR() ? '올해, 꾸밀 수 있어요' : '보기만 할 수 있어요'),
      h('span', { class: 'muted small' }, `마음 ${store.elementsOf(y).filter(e => !e.empty).length}개`)));
  }
  yl = page('연도 선택', body);
}

// ---------- 1:1 메시지 (앱 안에서만 표시, 폰 알림 없음) ----------
// 체험용 자동 답장: 어떤 말을 보내도 어색하지 않은 말만
const REPLIES = ['고마워! 😊', '앗 반가워~', '메시지 잘 받았어!', '헤헤 고마워, 이번 주도 힘내자!', '👍'];
let openChatId = null;

export function openChat(m) {
  const st = store.state;
  st.chats[m.id] = st.chats[m.id] || [];
  st.unread[m.id] = 0; store.save(); store.emit('chat'); updateChatDot();
  openChatId = m.id;
  const list = h('div', { class: 'chat-list', role: 'log' });
  const input = h('input', { class: 'chat-field', placeholder: '가볍게 한마디', maxlength: 200, 'aria-label': '메시지', enterkeyhint: 'send' });
  const render = () => {
    list.innerHTML = '';
    if (!st.chats[m.id].length) list.append(h('div', { class: 'chat-intro' }, h('p', {}, `${m.nick}에게 가볍게 말을 걸어 보세요.`), h('p', { class: 'muted small' }, '알림은 가지 않고, 앱에 들어오면 보여요.\n체험 버전에서는 데모 회원이 자동으로 답장해요.')));
    for (const c of st.chats[m.id]) list.append(h('div', { class: 'msg ' + (c.from === 'me' ? 'mine' : 'theirs') }, h('span', {}, c.text), h('small', {}, new Date(c.at).toTimeString().slice(0, 5))));
    list.scrollTop = list.scrollHeight;
  };
  const send = () => {
    const t = input.value.trim(); if (!t) return;
    st.chats[m.id].push({ from: 'me', text: t, at: Date.now() }); input.value = ''; store.save(); render();
    // 체험용 자동 답장 (서버 연결 후에는 실제 상대가 답장)
    if (member(m.id) && member(m.id).demo) setTimeout(() => {
      st.chats[m.id].push({ from: m.id, text: REPLIES[Math.floor(Math.random() * REPLIES.length)], at: Date.now(), demo: true });
      if (openChatId !== m.id) st.unread[m.id] = (st.unread[m.id] || 0) + 1;
      store.save(); store.emit('chat'); updateChatDot();
      if (openChatId === m.id) render();
    }, 2500);
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) send(); });
  // 입력창 안에 보내기 버튼 (곡률 하나로 통일)
  const body = h('div', { class: 'chat' }, list, h('div', { class: 'chat-input' }, input, h('button', { class: 'chat-send', 'aria-label': '보내기', onclick: send }, icon('send'))));
  render();
  page(m.nick, body, { cls: 'chat-page', onClose: () => { openChatId = null; } });
}

export function openInbox() {
  const st = store.state;
  const body = h('div', { class: 'inbox' });
  const ids = Object.keys(st.chats).filter(id => st.chats[id].length);
  if (!ids.length) body.append(h('div', { class: 'empty-note' }, '아직 주고받은 메시지가 없어요. 다른 사람 공간에서 말풍선을 눌러 보세요.'));
  for (const id of ids.sort((a, b) => st.chats[b].at(-1).at - st.chats[a].at(-1).at)) {
    const m = member(id); if (!m) continue;
    const last = st.chats[id].at(-1);
    body.append(h('button', { class: 'inbox-item', onclick: () => openChat(m) }, h('b', {}, m.nick), h('span', { class: 'muted small' }, last.text), st.unread[id] ? h('i', { class: 'dot on' }) : null));
  }
  page('메시지함', body);
}
