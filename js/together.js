// 3단계: 함께 보기 (전체 목록, 놀러 가기, 1:1 메시지, 신고) — 서버 함수와 표는 supabase/03_함께보기.sql
// - 다른 사람 공간은 공개 범위만큼만 서버가 보내 줌 (마음만: 제목, 내용 없음 / 병만: 마음 없음 / 비공개: 이름만)
// - 메시지는 서버에 저장되고, 앱을 켜 둔 동안 새 메시지가 바로 도착 (Realtime). 앱을 닫아 두면 알림은 없음
import * as server from './server.js';
import { store, YEAR, normSpace } from './store.js';
import { setImageOwner } from './images.js';
import { kv } from './db.js';

const st = () => store.state;
const gid = () => st().server.id;
const myId = () => st().me && st().me.uid;

// ---------- 사람 목록과 공간 ----------
const listCache = new Map(); // `${gid}:${year}` -> { at, list }
const cacheKey = y => `together:${gid()}:${y}`;

// 서버가 준 한 사람 → 화면에서 쓰는 모양 (데모 회원과 같은 모양: id, nick, privacy, space, elements, room)
function toMember(r) {
  const space = r.space ? normSpace(JSON.parse(JSON.stringify(r.space))) : null;
  const els = (r.elements || []).map(e => ({ ...e }));
  // 남의 이미지는 그 사람 폴더에서 받아 와야 해서, 이미지마다 주인을 적어 둠 (images.js)
  for (const e of els) if (e.img && e.img.id) setImageOwner(e.img.id, r.user_id);
  if (space && space.bgImg && space.bgImg.id) setImageOwner(space.bgImg.id, r.user_id);
  if (r.room && r.room.items) for (const it of r.room.items) {
    if (it.img) setImageOwner(typeof it.img === 'string' ? it.img : it.img.id, r.user_id);
    for (const p of it.photos || []) setImageOwner(p, r.user_id); // 앨범 사진 (0.9.13)
  }
  if (r.nick) nicks()[r.user_id] = r.nick;
  return { id: r.user_id, nick: r.nick, role: r.role, privacy: r.privacy, space, elements: els, room: r.room || null,
    updatedAt: (space && space.updatedAt) || (r.updated_at ? Date.parse(r.updated_at) : 0) };
}
const nicks = () => (st().nicks = st().nicks || {});
export const nickOf = id => nicks()[id] || '알 수 없음';

// 바로 쓸 수 있는 목록 (없으면 지난번에 받아 둔 것). 새로 받으면 onFresh(list)
export function cachedMembers(year = YEAR()) {
  const c = listCache.get(cacheKey(year));
  return c ? c.list : null;
}
export async function loadMembers(year = YEAR()) {
  const key = cacheKey(year);
  if (!listCache.has(key)) { // 인터넷이 없을 때를 위해 지난번 목록부터
    const saved = await kv.get(key).catch(() => null);
    if (saved && !listCache.has(key)) listCache.set(key, { at: 0, list: saved.map(toMember) });
  }
  const raw = await server.groupSpaces(gid(), year);
  const list = (raw || []).filter(Boolean).map(toMember);
  listCache.set(key, { at: Date.now(), list });
  kv.set(key, raw).catch(() => {});
  store.save();
  return list;
}
// 놀러 갈 때: 내용(body)까지 (공개 범위가 '전체 공개'일 때만 서버가 보냄)
export async function loadMember(id, year = YEAR()) {
  const r = await server.memberSpace(gid(), id, year);
  return r ? toMember(r) : null;
}

// ---------- 1:1 메시지 ----------
// st.chats[상대 번호] = [{ id, from: 'me' | 상대 번호, text, at, failed? }], st.unread[상대 번호] = 안 읽은 수
let channel = null, started = '', openWith = null;
const emitChat = () => { store.emit('chat'); };

function addMsg(row) {
  const s = st(), me = myId();
  const other = row.from_user === me ? row.to_user : row.from_user;
  const list = (s.chats[other] = s.chats[other] || []);
  if (row.id && list.some(m => m.id === row.id)) return false;
  // 내가 보낸 것이 서버에서 돌아오면 임시 칸을 진짜로 바꿈
  const tmp = row.from_user === me && list.find(m => m.tmp && m.text === row.body);
  if (tmp) { tmp.id = row.id; tmp.tmp = false; tmp.at = Date.parse(row.created_at); return false; }
  list.push({ id: row.id, from: row.from_user === me ? 'me' : other, text: row.body, at: Date.parse(row.created_at) });
  list.sort((a, b) => a.at - b.at);
  return row.to_user === me && !row.read_at;
}

// 모임에 들어온 뒤 한 번: 지난 메시지 받기 + 새 메시지 바로 받기 시작
export async function startMessages() {
  if (!myId() || !st().server.real) return;
  const key = gid() + ':' + myId();
  if (started === key) return refreshMessages();
  started = key;
  stopChannel();
  await refreshMessages();
  try {
    const c = await server.loadClient();
    channel = c.channel('damda-msg-' + myId())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `to_user=eq.${myId()}` }, p => onIncoming(p.new))
      .subscribe(status => { if (status === 'SUBSCRIBED') refreshMessages(); }); // 다시 연결되면 그동안 온 것 받기
  } catch (e) { /* 인터넷이 없으면 다음에 */ }
  if (!startMessages.wired) {
    startMessages.wired = true;
    window.addEventListener('online', () => refreshMessages());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshMessages(); });
  }
}
function stopChannel() { if (channel) { try { channel.unsubscribe(); } catch (e) {} channel = null; } }
export function stopMessages() { stopChannel(); started = ''; }

async function onIncoming(row) {
  if (!row || row.group_id !== gid()) return;
  if (!nicks()[row.from_user]) server.members(gid()).then(ms => { for (const m of ms) nicks()[m.user_id] = m.nick; emitChat(); }).catch(() => {});
  const fresh = addMsg(row);
  if (fresh) {
    if (openWith === row.from_user) server.markRead(gid(), row.from_user).catch(() => {});
    else st().unread[row.from_user] = (st().unread[row.from_user] || 0) + 1;
  }
  store.save(); emitChat();
}

let refreshing = null;
export function refreshMessages() {
  if (!myId() || !st().server.real) return Promise.resolve();
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const rows = await server.messages(gid());
      const s = st(), me = myId(), keepTmp = {};
      for (const [k, list] of Object.entries(s.chats || {})) { const t = list.filter(m => m.tmp || m.failed); if (t.length) keepTmp[k] = t; }
      s.chats = {}; s.unread = {};
      for (const r of rows) {
        addMsg(r);
        if (r.to_user === me && !r.read_at && openWith !== r.from_user) s.unread[r.from_user] = (s.unread[r.from_user] || 0) + 1;
      }
      for (const [k, t] of Object.entries(keepTmp)) { s.chats[k] = (s.chats[k] || []).concat(t.filter(m => !s.chats[k] || !s.chats[k].some(x => x.text === m.text && !x.tmp && Math.abs(x.at - m.at) < 60000))); }
      // 이름을 모르는 사람이 있으면 모임 사람 목록에서
      if (Object.keys(s.chats).some(id => !nicks()[id])) {
        try { for (const m of await server.members(gid())) nicks()[m.user_id] = m.nick; } catch (e) {}
      }
      store.save(); emitChat();
    } catch (e) { /* 인터넷이 없으면 지난번 것 그대로 */ }
    finally { refreshing = null; }
  })();
  return refreshing;
}

// 대화 화면을 열고 닫을 때 (열려 있는 동안 온 메시지는 바로 읽음 처리)
export function chatOpened(id) {
  openWith = id;
  if (st().unread[id]) { st().unread[id] = 0; store.save(); emitChat(); }
  server.markRead(gid(), id).catch(() => {});
}
export function chatClosed() { openWith = null; }

export async function sendMessage(to, text) {
  const s = st();
  const list = (s.chats[to] = s.chats[to] || []);
  const m = { id: null, tmp: true, from: 'me', text, at: Date.now() };
  list.push(m); store.save(); emitChat();
  try {
    const row = await server.sendMessage(gid(), myId(), to, text);
    if (row) { m.id = row.id; m.at = Date.parse(row.created_at) || m.at; }
    m.tmp = false;
  } catch (e) {
    m.tmp = false; m.failed = true;
    store.save(); emitChat();
    throw e;
  }
  store.save(); emitChat();
}
export function dropFailed(to, msg) {
  const list = st().chats[to] || [];
  const i = list.indexOf(msg); if (i >= 0) list.splice(i, 1);
  store.save(); emitChat();
}

// ---------- 신고 ----------
export const REPORT_REASONS = [['abuse', '욕설, 비방'], ['spam', '스팸, 도배'], ['etc', '기타']];
export const report = (target, nick, reason, detail, place) => server.report(gid(), myId(), target, nick, reason, detail, place);
