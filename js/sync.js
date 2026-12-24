// 서버 2단계: 내 공간을 서버에 저장하고 다른 기기에서 받아 오기
// - 폰 안(IndexedDB)에 먼저 저장 → 바뀐 게 있으면 1.5초 뒤 묶어서 서버에 올림. 인터넷이 없으면 기다렸다가 다시
// - 앱을 열 때(그리고 앱으로 돌아올 때) 서버에서 받아 와서, 다른 기기에서 고친 게 있으면 맞춤
// - 두 기기에서 따로 고쳤으면 '나중에 저장한 쪽'이 남음
// - 모임마다 공간이 따로: 모임을 바꾸면 지금 모임 기록은 이 기기에 보관해 두고(space:사용자:모임) 다른 모임 기록을 꺼냄
// 서버 표: supabase/02_내공간.sql (spaces, user_data, notices, 저장소 images)
import { store, isRealServer, newRoom } from './store.js';
import * as server from './server.js';
import { kv, imgStore } from './db.js';

const WAIT = 1500;
const st = () => store.state;
// 모임마다 저장하는 것 / 계정 하나에 저장하는 것
const spaceBody = s => ({ v: 1, years: s.years, elements: s.elements, room: s.room });
// tut: 사용 안내를 한 번이라도 끝까지 봤는지 (계정에 하나). 다른 기기, 다른 브라우저에서 처음 열어도 다시 시작하지 않게
const tutSeen = s => !!(s.tutorialEver || (s.tutorial && s.tutorial.done));
// 계정에 하나로 맞추는 설정 (화면, 글씨, 소리 등). 기울기, 진동은 기기마다 따로 (허용, 지원 여부가 기기마다 달라서).
// 공개 범위는 모임마다 서버(group_members.privacy)에 따로 저장: notePrivacy
export const SYNC_SET = ['themeMode', 'bg', 'font', 'fontScale', 'sound', 'season', 'reduceMotion'];
const pickSet = o => { const r = {}; for (const k of SYNC_SET) if (o && o[k] !== undefined) r[k] = o[k]; return r; };
// gone: 지운 이미지 번호 → 지운 때. 다른 기기가 목록을 합칠 때 지운 이미지가 되살아나지 않게 (최근 200개만)
const goneOf = s => { const g = s.imagesGone || {}; const ks = Object.keys(g); if (ks.length <= 200) return g; return Object.fromEntries(ks.sort((a, b) => g[b] - g[a]).slice(0, 200).map(k => [k, g[k]])); };
const acctBody = s => ({ v: 1, images: (s.images || []).map(({ id, w, h, bytes, at }) => ({ id, w, h, bytes, at })), ach: s.ach, stats: s.stats, tut: tutSeen(s), set: pickSet(s.settings), gone: goneOf(s) });
const hash = o => { const t = JSON.stringify(o); let x = 0; for (let i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) | 0; return x + ':' + t.length; };
const parkKey = (uid, gid) => `space:${uid}:${gid}`;
const BACKUP_KEY = 'backup:before-new';
const active = () => { const s = st(); return isRealServer() && s.sync && s.sync.gid === s.server.id && s.sync.uid === (s.me && s.me.uid); };

// ---------- 상태 알림 (홈의 작은 표시) ----------
let status = 'idle';   // saved | saving | waiting | idle
function setStatus(x) { if (status !== x) { status = x; store.emit('sync'); } }
export const syncStatus = () => status;

// ---------- 인터넷 끊김 표시 ('이 폰에 저장 중') ----------
// 끊긴 상태가 OFF_WAIT 넘게 이어질 때만 띄우고, 다시 연결돼도 ON_WAIT 동안 안정적이어야 내림.
// (신호가 잠깐 흔들릴 때마다 떴다 사라졌다 하지 않게) 못 올린 게 있으면 올라갈 때까지 계속 보임
const OFF_WAIT = 3000, ON_WAIT = 1500;
let offline = false, netTimer = 0;
function netChange() {
  clearTimeout(netTimer);
  const on = navigator.onLine !== false;
  if (on === !offline) return;
  netTimer = setTimeout(() => {
    if ((navigator.onLine !== false) !== on) return;
    offline = !on; store.emit('sync');
    if (on) schedule(200);
  }, on ? ON_WAIT : OFF_WAIT);
}
export const showLocalChip = () => offline || status === 'waiting';

// ---------- 바뀐 걸 알아채기: store.saveNow 뒤에 ----------
let origSave = null, timer = null, mounted = false;
export function initSync() {
  if (origSave) return;
  origSave = store.saveNow.bind(store);
  store.saveNow = function () { const p = origSave(); if (active()) noteChange(); return p; };
  window.addEventListener('online', () => { schedule(200); netChange(); });
  window.addEventListener('offline', netChange);
  netChange(); // 처음 열 때부터 끊겨 있으면
  document.addEventListener('visibilitychange', () => {
    if (!active()) return;
    if (document.visibilityState === 'hidden') flush();            // 앱을 내릴 때 바로 올림
    else if (Date.now() - lastPull > 60000) pullAll({ late: true }); // 1분 넘게 다른 앱에 있다 돌아오면 받아 옴
  });
}
export function markMounted() { mounted = true; }
function noteChange() {
  const s = st(), y = s.sync;
  const h1 = hash(spaceBody(s)), h2 = hash(acctBody(s));
  let changed = false;
  if (h1 !== y.hash) { y.dirty = true; changed = true; }
  if (h2 !== y.acctHash) { y.acctDirty = true; changed = true; }
  if (changed) { y.localAt = Date.now(); origSave(); schedule(); }
}
function schedule(ms = WAIT) { clearTimeout(timer); if (active()) { setStatus('saving'); timer = setTimeout(push, ms); } }
export function flush() { clearTimeout(timer); return push(); }

// ---------- 올리기 ----------
let pushing = null, again = false;
async function push() {
  if (!active()) return;
  if (pushing) { again = true; return pushing; }
  pushing = (async () => {
    const s = st(), y = s.sync;
    try {
      const c = await server.loadClient();
      await uploadImages(c);
      if (y.dirty) {
        const body = spaceBody(s), h = hash(body);
        const { data, error } = await c.from('spaces').upsert({ group_id: y.gid, user_id: y.uid, data: body }, { onConflict: 'group_id,user_id' }).select('updated_at').single();
        if (error) throw error;
        y.at = data.updated_at; y.hash = h; y.dirty = hash(spaceBody(s)) !== h; // 올리는 동안 또 바뀌었으면 한 번 더
      }
      if (y.acctDirty) {
        const body = acctBody(s), h = hash(body);
        const { data, error } = await c.from('user_data').upsert({ user_id: y.uid, data: body }, { onConflict: 'user_id' }).select('updated_at').single();
        if (error) throw error;
        y.acctAt = data.updated_at; y.acctHash = h; y.acctDirty = hash(acctBody(s)) !== h; y.setHash = hash(body.set);
      }
      if (y.privDirty) {
        const k = s.settings.privacy;
        await server.updateMe(y.gid, { privacy: k });
        y.priv = k; y.privDirty = s.settings.privacy !== k;
      }
      origSave();
      setStatus(y.dirty || y.acctDirty || y.privDirty ? 'saving' : 'saved');
      if (y.dirty || y.acctDirty || y.privDirty) again = true;
    } catch (e) {
      console.warn('sync push', e);
      setStatus('waiting');
      clearTimeout(timer); timer = setTimeout(push, navigator.onLine ? 20000 : 60000);
    }
  })();
  try { await pushing; } finally { pushing = null; if (again) { again = false; schedule(300); } }
}

// ---------- 이미지: 올리기 / 받아 오기 ----------
async function uploadImages(c) {
  const s = st(), uid = s.sync.uid;
  for (const im of s.images || []) {
    if (im.up) continue;
    const rec = await imgStore.get(im.id); if (!rec) continue;
    for (const [suffix, blob] of [['', rec.big], ['_t', rec.thumb]]) {
      const { error } = await c.storage.from('images').upload(`${uid}/${im.id}${suffix}`, blob, { upsert: true, contentType: blob.type || 'image/webp' });
      if (error) throw error;
    }
    im.up = true; s.sync.acctDirty = true;
  }
}
// 서버에 실제로 파일이 있는지 앱을 켤 때 한 번 확인: 이 기기에 원본이 있는데 서버에 없으면 다시 올림
// (예전에 '올렸음' 표시만 되고 파일이 없던 경우를 고침. 그래야 다른 기기, 다른 사람에게 보임)
let checkedUploads = '';
async function healUploads(c) {
  const s = st(), uid = s.sync.uid;
  if (checkedUploads === uid || !(s.images || []).length) return;
  const { data, error } = await c.storage.from('images').list(uid, { limit: 1000 });
  if (error) return;
  checkedUploads = uid;
  const onServer = new Set((data || []).map(o => o.name));
  let fix = 0;
  for (const im of s.images) if (im.up && !(onServer.has(im.id) && onServer.has(im.id + '_t')) && (await imgStore.get(im.id))) { im.up = false; fix++; }
  if (fix) { console.info('damda: 서버에 없던 이미지 다시 올림', fix); schedule(300); }
}
// 이 기기에 없는 이미지(다른 기기에서 올린 것)를 서버에서 받아 옴. owner: 이미지 주인의 사용자 번호(3단계 방문용)
const fetching = new Map(), failedAt = new Map();
export function remoteImage(id, owner) {
  const s = st();
  if (!isRealServer() || !s.sync) return Promise.resolve(null);
  const uid = owner || s.sync.uid, key = uid + '/' + id;
  if (Date.now() - (failedAt.get(key) || 0) < 30000) return Promise.resolve(null); // 실패했으면 30초 뒤에 다시
  if (!fetching.has(key)) fetching.set(key, (async () => {
    try {
      const c = await server.loadClient();
      const get = async p => { const { data, error } = await c.storage.from('images').download(p); if (error) throw error; return data; };
      const [big, thumb] = await Promise.all([get(`${uid}/${id}`), get(`${uid}/${id}_t`)]);
      const rec = { big, thumb };
      if (!owner || owner === s.sync.uid) await imgStore.set(id, rec);
      return rec;
    } catch (e) { fetching.delete(key); failedAt.set(key, Date.now()); return null; }
  })());
  return fetching.get(key);
}
export async function removeRemoteImage(id) {
  if (!active()) return;
  try { const c = await server.loadClient(); const uid = st().sync.uid; await c.storage.from('images').remove([`${uid}/${id}`, `${uid}/${id}_t`]); } catch (e) {}
}

// ---------- 받아 오기 ----------
let lastPull = 0;
function applySpace(d) {
  const s = st();
  s.years = (d && d.years) || {};
  s.elements = (d && d.elements) || {};
  s.room = Object.assign(newRoom(), (d && d.room) || {});
  store.ensureYear();
}
function applyAcct(d) {
  const s = st(); if (!d) return;
  // 이미지 목록은 합침(어느 기기에서 올렸든), 도전과제도 합침, 숫자는 큰 쪽
  // 지운 이미지(어느 기기에서든)는 합칠 때 빼고, 이 기기에 남은 파일도 지움
  const gone = Object.assign({}, s.imagesGone || {});
  for (const [k, t] of Object.entries(d.gone || {})) gone[k] = Math.max(t, gone[k] || 0);
  s.imagesGone = gone;
  const have = new Map((s.images || []).map(i => [i.id, i]));
  for (const i of d.images || []) if (!have.has(i.id)) { have.set(i.id, { ...i, up: true }); } else have.get(i.id).up = true;
  for (const id of Object.keys(gone)) if (have.has(id)) { have.delete(id); imgStore.del(id).catch(() => {}); }
  s.images = [...have.values()].sort((a, b) => a.at - b.at).slice(-30);
  s.ach = Object.assign({}, d.ach || {}, s.ach || {});
  const st2 = Object.assign({}, s.stats || {});
  for (const [k, v] of Object.entries(d.stats || {})) if (typeof v === 'number') st2[k] = Math.max(v, st2[k] || 0); else if (st2[k] == null) st2[k] = v;
  s.stats = st2;
  // 다른 곳에서 사용 안내를 이미 봤으면 여기서는 건너뜀. '사용 안내 다시 보기'로 다시 보는 중이면 그대로 둠 (tutorialEver가 이미 true)
  if (d.tut) {
    if (!s.tutorialEver && !(s.tutorial && s.tutorial.done)) { s.tutorial = { done: true, step: 0 }; if (typeof window !== 'undefined') window.dispatchEvent(new Event('damda-tutorial-skip')); }
    s.tutorialEver = true;
  }
  // 설정: 이 기기에서 지난번 맞춘 뒤로 안 바꿨으면(또는 이 기기에서 처음이면) 계정 값을 따름.
  // 이 기기에서 바꾼 게 아직 안 올라갔으면 이 기기 값이 남음 (나중에 바꾼 쪽)
  const y = s.sync;
  if (d.set && Object.keys(d.set).length) {
    const mine = hash(pickSet(s.settings));
    const localChanged = y && y.setHash && mine !== y.setHash;
    if (!localChanged) {
      if (hash(pickSet(Object.assign({}, s.settings, d.set))) !== mine) {
        Object.assign(s.settings, pickSet(d.set));
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('damda-settings-remote'));
      }
      if (y) y.setHash = hash(pickSet(s.settings));
    }
  }
}
async function pullNotices(c) {
  const s = st();
  const { data, error } = await c.from('notices').select('id, title, body, by_name, created_at, edited_at').eq('group_id', s.sync.gid).order('created_at', { ascending: false });
  if (error) throw error;
  s.notices = (data || []).map(n => ({ id: n.id, title: n.title, body: n.body, by: n.by_name, at: Date.parse(n.created_at), edited: n.edited_at ? Date.parse(n.edited_at) : null, remote: true }));
  store.emit('notices');
}
// 서버에서 받아 와서 맞춤. 돌려주는 값: 이 기기 화면이 바뀌어야 하면 true
export async function pullAll({ late = false } = {}) {
  if (!active()) return false;
  if (late && document.body.classList.contains('editing')) return false; // 꾸미는 중에는 받아 오지 않음
  lastPull = Date.now();
  const s = st(), y = s.sync;
  let changed = false;
  try {
    const c = await server.loadClient();
    healUploads(c).catch(() => {});
    const [sp, ac, pv] = await Promise.all([
      c.from('spaces').select('data, updated_at').eq('group_id', y.gid).eq('user_id', y.uid).maybeSingle(),
      c.from('user_data').select('data, updated_at').eq('user_id', y.uid).maybeSingle(),
      c.from('group_members').select('privacy').eq('group_id', y.gid).eq('user_id', y.uid).maybeSingle(),
    ]);
    // 공개 범위: 이 기기에서 바꾼 게 아직 안 올라갔으면 그대로 두고, 아니면 서버(이 모임) 값을 따름
    if (pv && pv.data && pv.data.privacy && !y.privDirty) {
      if (s.settings.privacy !== pv.data.privacy) { s.settings.privacy = pv.data.privacy; changed = true; }
      y.priv = pv.data.privacy;
    }
    if (sp.error) throw sp.error;
    // 서버 기록이 이 기기가 마지막으로 본 것보다 '예전'이면 (서버를 예전 백업으로 되살린 경우) 폰의 최신 기록을 덮지 않고 다시 올림 (0.9.25)
    const older = (a, b) => a && b && Date.parse(a) < Date.parse(b);
    if (sp.data && older(sp.data.updated_at, y.at)) { y.dirty = true; console.warn('sync: server space is older than this device, keep local'); }
    else if (sp.data && sp.data.updated_at !== y.at) {
      if (y.dirty) { /* 이 기기에도 아직 안 올린 게 있음 → 나중에 저장한 쪽(지금 올리는 이 기기)이 남음 */ }
      else { applySpace(sp.data.data); y.at = sp.data.updated_at; y.hash = hash(spaceBody(s)); y.dirty = false; changed = true; }
    }
    if (!sp.data) y.dirty = true; // 서버에 아직 없음 → 올림
    if (ac.data && ac.data.updated_at !== y.acctAt) {
      const before = hash(acctBody(s)), d = ac.data.data || {};
      applyAcct(d); y.acctAt = ac.data.updated_at;
      y.acctHash = hash(acctBody({ images: d.images || [], ach: d.ach, stats: d.stats, tutorialEver: !!d.tut, settings: d.set || {}, imagesGone: d.gone || {} }));
      y.acctDirty = hash(acctBody(s)) !== y.acctHash; // 이 기기에만 있던 게 합쳐졌으면 다시 올림
      if (hash(acctBody(s)) !== before) changed = true;
    }
    if (!ac.data) y.acctDirty = true;
    if (ac.data && !y.setHash && !(ac.data.data && ac.data.data.set)) y.acctDirty = true; // 0.8.2까지 쓰던 계정: 설정을 처음 올림
    await pullNotices(c);
    origSave();
    setStatus(y.dirty || y.acctDirty || y.privDirty ? 'saving' : 'saved');
    if (y.dirty || y.acctDirty || y.privDirty) schedule(300);
  } catch (e) { console.warn('sync pull', e); setStatus('waiting'); }
  // 화면이 이미 떠 있는데 다른 기기 기록으로 바뀌었으면 다시 그림 (편집 중이면 다음에)
  if (changed && late && mounted && !document.body.classList.contains('editing')) { location.reload(); }
  return changed;
}

// ---------- 모임에 들어갈 때 (처음 로그인, 모임 바꾸기, 업데이트 뒤 첫 실행) ----------
// 돌려주는 값: { ask: n }이면 '체험 기록 가져오기'를 물어봐야 함 (n = 이 기기에 담긴 마음 수)
export async function enterGroup(user, gid) {
  const s = st(), prev = s.sync;
  if (prev && prev.gid === gid && prev.uid === user.id) return {};
  if (prev && prev.gid) await park();
  const parked = await kv.get(parkKey(user.id, gid)).catch(() => null);
  if (parked) {
    s.years = parked.years; s.elements = parked.elements; s.room = Object.assign(newRoom(), parked.room || {}); s.notices = parked.notices || [];
    s.sync = parked.sync; store.ensureYear(); origSave && origSave();
    return {};
  }
  const trial = !prev ? Object.values(s.elements || {}).filter(e => !e.empty).length : 0;
  if (prev) resetSpace();
  s.sync = { uid: user.id, gid, at: null, hash: null, dirty: false, acctAt: null, acctHash: null, acctDirty: true, localAt: Date.now() };
  // 서버에 이미 이 모임 기록이 있으면(다른 기기에서 쓰던 것) 그걸 씀
  try {
    const c = await server.loadClient();
    const { data } = await c.from('spaces').select('data, updated_at').eq('group_id', gid).eq('user_id', user.id).maybeSingle();
    if (data) { applySpace(data.data); s.sync.at = data.updated_at; s.sync.hash = hash(spaceBody(s)); origSave && origSave(); return {}; }
  } catch (e) { /* 인터넷이 없으면 아래처럼 이 기기 기록으로 시작 */ }
  s.sync.dirty = true;
  if (trial > 0) return { ask: trial };
  return {};
}
// 지금 모임 기록을 이 기기에 보관
export async function park() {
  const s = st(), y = s.sync; if (!y || !y.gid) return;
  await kv.set(parkKey(y.uid, y.gid), { years: s.years, elements: s.elements, room: s.room, notices: s.notices || [], sync: y }).catch(() => {});
}
export function resetSpace() {
  const s = st();
  s.years = {}; s.elements = {}; s.room = newRoom(); s.notices = [];
  store.ensureYear();
}
// 로그아웃, 모임에서 빠짐: 보관하고 이 기기 화면은 비움 (체험 버전으로 들어가도 남의 기록이 안 보이게)
export async function leaveSync() {
  const s = st();
  if (s.sync && s.sync.gid) { await flush().catch(() => {}); await park(); resetSpace(); }
  s.sync = null;
}

// 체험 기록 가져오기 물어보기: [가져오기] [새로 시작] (바깥을 눌러도 닫히지 않음)
export function askImport(n, word = '폰') {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'dialog-wrap import-ask';
    wrap.innerHTML = `<div class="dialog-back"></div><div class="dialog" role="alertdialog">
      <h2>체험 기록이 있어요</h2>
      <p>이 ${word}에 체험으로 담은 마음 ${n}개가 있어요. 이 모임으로 가져올까요?</p>
      <p class="muted small">가져오면 병, 마음, 방, 이미지가 그대로 서버에 저장돼요. 새로 시작하면 빈 병부터 시작해요.</p>
      <div class="dialog-btns"><button class="btn" data-v="new">새로 시작</button><button class="btn primary" data-v="import">가져오기</button></div></div>`;
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      wrap.remove(); resolve(b.dataset.v);
    });
    document.body.append(wrap);
    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('shown')));
  });
}
// 물어본 결과 반영
export function applyImportChoice(choice) {
  const s = st();
  if (choice === 'new') {
    // 실수로 눌렀을 때를 위해 이전 기록을 이 기기에 30일 보관 (설정 > 계정 > 이전 체험 기록 되살리기)
    kv.set(BACKUP_KEY, { at: Date.now(), years: s.years, elements: s.elements, room: s.room }).catch(() => {});
    resetSpace();
  }
  s.sync.dirty = true; s.sync.localAt = Date.now();
  // 체험 기록을 가져오면 체험 때 고른 공개 범위도 이 모임에 같이 (기본값 그대로면 올릴 것 없음)
  if (choice !== 'new' && s.settings.privacy && s.settings.privacy !== 'all') s.sync.privDirty = true;
  origSave && origSave();
}
// 설정에서 공개 범위를 바꾸면 이 모임 서버 정보에 저장 (인터넷이 없으면 연결될 때)
export function notePrivacy() {
  const s = st(); if (!active()) return;
  s.sync.privDirty = s.settings.privacy !== s.sync.priv || s.sync.priv == null;
  origSave(); schedule(300);
}

// ---------- 모임 공지 (관리자, 부관리자, 앱 관리자가 쓰면 모임 모두에게) ----------
export async function refreshNotices() {
  if (!active()) return;
  try { await pullNotices(await server.loadClient()); origSave(); } catch (e) { /* 인터넷이 없으면 지난번 목록 */ }
}
export async function saveNotice(n, title, body) {
  const s = st(), c = await server.loadClient();
  const r = n
    ? await c.from('notices').update({ title, body, edited_at: new Date().toISOString() }).eq('id', n.id)
    : await c.from('notices').insert({ group_id: s.sync.gid, title, body, by_user: s.sync.uid, by_name: s.me.nick });
  if (r.error) throw server.friendly(r.error);
  await refreshNotices();
}
export async function deleteNotice(id) {
  const c = await server.loadClient();
  const r = await c.from('notices').delete().eq('id', id);
  if (r.error) throw server.friendly(r.error);
  await refreshNotices();
}
export const syncActive = active;

// '새로 시작'을 고르기 전 기록 (30일 동안 되살릴 수 있음)
export async function getBackup() {
  const b = await kv.get(BACKUP_KEY).catch(() => null);
  if (!b) return null;
  if (Date.now() - b.at > 30 * 86400000) { kv.del(BACKUP_KEY).catch(() => {}); return null; }
  return { ...b, count: Object.values(b.elements || {}).filter(e => !e.empty).length };
}
export async function restoreBackup() {
  const b = await getBackup(); if (!b) return false;
  const s = st();
  s.years = b.years || {}; s.elements = b.elements || {}; s.room = Object.assign(newRoom(), b.room || {});
  store.ensureYear();
  await kv.del(BACKUP_KEY).catch(() => {});
  await store.saveNow(); // 바뀐 걸 알아채서 서버에도 올림
  return true;
}
