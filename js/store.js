// 앱 상태와 저장. 1단계(로그인 전)에는 모두 이 폰의 IndexedDB에 저장됩니다.
// 2단계에서 서버(Supabase)를 붙일 때는 이 파일의 save/load와 actions만 서버 호출로 바꾸면 되도록 나눠 두었습니다.
import { kv } from './db.js';
import { uid, ymd, debounce, givenName } from './util.js';
import { setJarRk } from './art/elements.js';
import { JAR_CAP_MUL } from './palette.js';

const KEY = 'state-v1';
const listeners = new Set();

export const YEAR = () => new Date().getFullYear();

export function newSpace() {
  const jarId = uid(), board = { h: 1, layout: {} };
  return {
    mode: 'jar', jarSkin: 'mason', boardSkin: 'cork', texture: 'soft', face: true, label: 'plain',
    bgColor: '#F7F3EF', bgImg: null,
    jars: [{ id: jarId, layout: {}, kind: 'jar', skin: 'mason', board }], activeJar: jarId,
    board,
    updatedAt: Date.now(),
  };
}

// ---------- 칸(병, 보드판) ----------
// 한 해 공간에는 칸이 여러 개(jars). 칸마다 따로: kind 'jar' | 'board', skin(메이슨 자/코르크/어항, 코르크/화이트/칠판), 병 속 자리(layout), 보드판(board)
// 위쪽 값(mode, jarSkin, boardSkin, board)은 '지금 보고 있는 칸'의 값을 그대로 비춘 것 (예전 코드가 그대로 쓰도록)
export function normSpace(sp) {
  if (!sp || !sp.jars || !sp.jars.length) return sp;
  if (!sp.board) sp.board = { h: 1, layout: {} };
  for (const j of sp.jars) {
    if (!j.layout) j.layout = {};
    if (!j.kind) { j.kind = sp.mode === 'board' ? 'board' : 'jar'; j.skin = j.kind === 'board' ? sp.boardSkin : sp.jarSkin; }
    if (!j.skin) j.skin = j.kind === 'board' ? (sp.boardSkin || 'cork') : (sp.jarSkin || 'mason');
    if (!j.board) j.board = j.id === sp.activeJar ? sp.board : JSON.parse(JSON.stringify(sp.board));
  }
  let a = sp.jars.find(j => j.id === sp.activeJar);
  if (!a) { a = sp.jars[sp.jars.length - 1]; sp.activeJar = a.id; }
  // 위쪽 값이 기준: 편집에서 바꾼 것을 지금 칸에 써 넣고, 보드판은 같은 것을 가리키게
  a.kind = sp.mode === 'board' ? 'board' : 'jar';
  a.skin = a.kind === 'board' ? sp.boardSkin : sp.jarSkin;
  a.board = sp.board;
  for (const j of sp.jars) setJarRk(j.id, j.kind === 'jar' ? j.skin : null);
  return sp;
}
// 보고 있는 칸 바꾸기
export function selectContainer(sp, id) {
  normSpace(sp);
  const a = sp.jars.find(j => j.id === id); if (!a) return;
  sp.activeJar = id; sp.mode = a.kind;
  if (a.kind === 'board') sp.boardSkin = a.skin; else sp.jarSkin = a.skin;
  sp.board = a.board;
}
// 칸 하나만 그릴 때 쓰는 공간 모양 (방, 선반, 전체 목록 미리보기)
export function containerSpace(sp, j) {
  normSpace(sp);
  if (!j) return sp;
  return { ...sp, mode: j.kind, jarSkin: j.kind === 'jar' ? j.skin : sp.jarSkin, boardSkin: j.kind === 'board' ? j.skin : sp.boardSkin, board: j.board, activeJar: j.id };
}
// 새 칸: 지금 칸과 같은 종류로 (편집의 '새 병/보드판'이나, 지금 칸이 가득 찼을 때)
export function newContainer(sp, like) {
  normSpace(sp);
  const base = like || sp.jars.find(j => j.id === sp.activeJar);
  const j = { id: uid(), layout: {}, kind: base.kind, skin: base.skin, board: { h: 1, w: base.board && base.board.w, layout: {} } };
  sp.jars.push(j);
  return j;
}

// 내 방: 해가 바뀌어도 이어지는 공간 (병·보드판을 처음 가득 채우면 열림)
export function newRoom() {
  return { unlocked: false, tier: 1, seen: false, wall: 'white', floor: 'thin', items: [], unlockedItems: [], cam: null };
}

function initial() {
  return {
    v: 1,
    me: null,
    server: { id: 'demo', name: '우리 교회 청년회', code: 'DAMDA-' + Math.random().toString(36).slice(2, 6).toUpperCase(), admins: [] },
    settings: {
      theme: 'light', themeMode: 'light', font: 'gowun', fontScale: 1, sound: false, tilt: true, season: false, // 시즌 효과는 처음엔 꺼 둠 (설정에서 켜면 도전과제)
      privacy: 'all', reduceMotion: false,
    },
    years: {},
    elements: {},
    images: [],
    ach: {},
    stats: { undo: 0, pops: 0, visits: 0, spills: 0, flakesOnFish: 0 },
    chats: {},
    unread: {},
    kicked: [],
    draft: null,
    notice: { hiddenYear: null, hidden: [] },
    notices: [],
    tutorial: { done: false, step: 0 },
    room: newRoom(),
  };
}

export const store = {
  state: initial(),
  ready: false,
  async load() {
    try {
      const s = await kv.get(KEY);
      if (s && s.v === 1) this.state = Object.assign(initial(), s);
      this.state.room = Object.assign(newRoom(), this.state.room || {});
    } catch (e) { console.warn('load fail', e); }
    this.ensureYear();
    // 바탕색을 공간 꾸밈에서 앱 설정으로 옮김 (0.1.6): 쓰던 색이 있으면 그대로 이어 받음
    const set = this.state.settings;
    if (!set.bg) set.bg = (this.space() && this.space().bgColor) || '#F7F3EF';
    this.ready = true;
  },
  ensureYear(year = YEAR()) {
    const st = this.state;
    if (!st.years[year]) {
      // 해가 바뀌면 빈 병으로, 마지막으로 쓰던 스킨·설정은 이어 받음
      const prevYears = Object.keys(st.years).map(Number).filter(y => y < year).sort((a, b) => b - a);
      const sp = newSpace();
      if (prevYears.length) {
        const p = st.years[prevYears[0]];
        Object.assign(sp, { mode: p.mode, jarSkin: p.jarSkin, boardSkin: p.boardSkin, texture: p.texture, face: p.face, label: p.label || 'plain', bgColor: p.bgColor, bgImg: p.bgImg });
      }
      st.years[year] = sp;
    }
  },
  space(year = YEAR()) { this.ensureYear(year); return normSpace(this.state.years[year]); },
  elementsOf(year = YEAR()) { return Object.values(this.state.elements).filter(e => e.year === year); },
  years() { return Object.keys(this.state.years).map(Number).sort((a, b) => b - a); },
  isReadOnlyYear(year) { return year < YEAR(); },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(what) { for (const fn of listeners) fn(what); },
  save: null,
  saveNow() { return kv.set(KEY, this.state).catch(e => console.warn('save fail', e)); },
  async reset() { this.state = initial(); this.ensureYear(); await this.saveNow(); this.emit('all'); },
};
store.save = debounce(() => store.saveNow(), 250);

// ---------- actions ----------
export function setMe(name, nick) {
  const st = store.state;
  st.me = { id: 'me', name, nick: nick || givenName(name), role: 'admin', joinedAt: Date.now() };
  st.server.admins = ['me'];
  touch(); store.emit('me');
}

// 서버 모임으로 들어감: 카카오 로그인한 사람 + 고른 모임 (server.js myGroups 한 줄)
// me.id는 폰 안 기록과 맞추려고 'me' 그대로 두고, 서버의 사용자 번호는 me.uid
export function setServerMe(user, g, appAdmin = false) {
  const st = store.state;
  st.me = { id: 'me', uid: user.id, name: g.myName, nick: g.myNick, role: appAdmin ? 'admin' : 'member', joinedAt: (st.me && st.me.joinedAt) || Date.now() };
  st.server = { id: g.id, name: g.groupName, code: g.code, ownerId: g.ownerId, role: g.role, chatBanned: !!g.chatBanned, real: true, admins: [] };
  touch(); store.emit('me');
}
// 시험용 체험 모드 (tools/의 테스트 스크립트만 켬). 3단계부터 사용자에게는 체험 버전이 없음
export const trialAllowed = () => { try { return localStorage.getItem('__damda_trial') === '1'; } catch (e) { return false; } };
export const isRealServer = () => !!(store.state.server && store.state.server.real);
// 모임 관리 화면을 볼 수 있는 사람: 서버면 관리자, 부관리자, 앱 관리자 / 체험이면 예전처럼
export function canManage() {
  const st = store.state;
  if (!st.me) return false;
  if (isRealServer()) return st.server.role === 'owner' || st.server.role === 'sub' || st.me.role === 'admin';
  return st.me.role === 'admin' || st.server.admins.includes(st.me.id);
}

export function touch(year = YEAR()) { store.space(year).updatedAt = Date.now(); store.save(); }

export function setSetting(k, v) { store.state.settings[k] = v; store.save(); store.emit('settings'); }

export function activeJar(year = YEAR()) {
  const sp = store.space(year);
  return sp.jars.find(j => j.id === sp.activeJar) || sp.jars[sp.jars.length - 1];
}

// 한 병(보드판) 분량: 요소 크기와 상관없이 개수로 셈. 병·보드판 모두 같은 개수가 들어가게 크기를 맞춰 둠
// ※ 개수는 config.js의 FILL 하나만 바꾸면 됨 (요소 크기도 거기에 맞춰 바뀜)
import { FILL } from './config.js';
export { FILL };
export const JAR_CAPACITY = { mason: FILL, cork: FILL, bowl: FILL };
export const BOARD_CAPACITY = FILL;
// 칸 하나에 담을 수 있는 수. 병은 늘 FILL.
// 보드판은 방이 열린 뒤(크기 조절을 쓸 수 있게 된 뒤) 판 넓이만큼 늘어남: 기본 판의 2배 넓이면 40개 (5개 단위로 내림, 최소 FILL) (0.9.8)
// 넓이는 art/containers.js의 boardRect와 같은 셈 (W=360, H=600: 판 가로 (W-28)×w, 세로 H×h-84)
export function containerCap(j) {
  if (j && j.kind === 'jar') return FILL * (JAR_CAP_MUL[j.skin] || 1); // 수족관은 40개
  if (!j || j.kind !== 'board' || !(store.state.room && store.state.room.unlocked)) return FILL;
  const b = j.board || {}, ratio = ((600 * (b.h || 1) - 84) * (b.w || 1)) / (600 - 84);
  return Math.max(FILL, Math.floor(FILL * ratio / 5) * 5);
}
export function capacityOf(sp) {
  if (sp.mode !== 'board') return FILL * (JAR_CAP_MUL[sp.jarSkin] || 1);
  return containerCap(sp.jars.find(j => j.id === sp.activeJar) || sp.jars[sp.jars.length - 1]);
}

function jarLoad(jarId, year) {
  return store.elementsOf(year).filter(e => e.jarId === jarId).length;
}
// 실제로 담은 선행(빈 요소 제외) 개수
export function jarReal(jarId, year = YEAR()) { return store.elementsOf(year).filter(e => e.jarId === jarId && !e.empty).length; }

// 가득 채운 병·보드판 개수 (모든 해 합산) → 방 열림·평수
// 병과 보드판은 똑같이 셈 (둘을 합친 수로 방이 열리고 넓어짐). 도전과제만 따로
export function fullCounts() {
  let jar = 0, board = 0;
  for (const y of Object.keys(store.state.years)) {
    const year = +y, sp = store.space(year), cap = FILL;
    // 큰 보드판은 FILL개마다 하나씩 '가득'으로 셈 (판을 키워 한 판에 모아도 방이 똑같이 넓어지게)
    for (const j of sp.jars) { const n = jarReal(j.id, year); if (j.kind === 'board') board += Math.floor(n / cap); else jar += JAR_CAP_MUL[j.skin] ? Math.floor(n / cap) : n >= cap ? 1 : 0; }
  }
  return { jar, board };
}
export function fullCount() { const c = fullCounts(); return c.jar + c.board; }
export const ROOM_TIERS = [{ tier: 1, need: 1, width: 1 }, { tier: 2, need: 2, width: 1.5 }, { tier: 3, need: 3, width: 2 }];
// 방 상태 갱신: 처음 가득 채우면 열리고, 더 채울수록 넓어짐. 바뀐 게 있으면 'room'을 알림
export function checkRoom() {
  const room = store.state.room, c = fullCounts(), n = c.jar + c.board;
  let changed = null;
  // 처음 가득 채운 병 / 보드판 도전과제 (방 열림과 별개로 각각 한 번)
  if (c.jar >= 1) store.emit('full:jar');
  if (c.board >= 1) store.emit('full:board');
  if (!room.unlocked && n >= 1) { room.unlocked = true; room.unlockedAt = Date.now(); changed = 'unlocked'; }
  const tier = ROOM_TIERS.filter(t => n >= t.need).reduce((a, t) => Math.max(a, t.tier), 1);
  if (room.unlocked && tier > room.tier) { room.tier = tier; changed = changed || 'tier'; }
  if (changed) { store.save(); store.emit('room:' + changed); }
  return changed;
}
// 지금 병이 얼마나 찼는지 (힌트용)
export function fillProgress(year = YEAR()) {
  const sp = store.space(year);
  const jar = sp.jars.find(j => j.id === sp.activeJar) || sp.jars[sp.jars.length - 1];
  const n = jarReal(jar.id, year);
  // 판을 줄여서 이미 붙인 수보다 작아졌으면 지금 수를 '가득'으로 보여 줌 (다음 마음은 새 판에)
  return { n, cap: Math.max(containerCap(jar), n) };
}

// 병이 가득 차면 선반에 새 병
// 새 마음은 지금 보고 있는 칸에. 그 칸이 가득 찼으면 같은 종류의 새 칸을 만들어서
export function jarForNew(year = YEAR()) {
  const sp = store.space(year);
  let jar = sp.jars.find(j => j.id === sp.activeJar) || sp.jars[sp.jars.length - 1];
  if (jarLoad(jar.id, year) >= containerCap(jar)) {
    jar = newContainer(sp, jar);
    selectContainer(sp, jar.id);
    store.emit('newjar');
  }
  return jar;
}

export function addElement(data, year = YEAR()) {
  const jar = jarForNew(year);
  const el = {
    id: uid(), kind: data.kind || 'star', color: data.color || 'butter', size: data.size || 'm',
    img: data.img || null, title: (data.title || '').trim(), body: (data.body || '').trim(),
    date: data.date || ymd(), createdAt: Date.now(), year, jarId: jar.id, empty: !!data.empty,
  };
  if (data.faceType && data.faceType !== 'auto') el.faceType = data.faceType;
  if (data.skin) el.skin = data.skin;
  store.state.elements[el.id] = el;
  selectContainer(store.space(year), jar.id);
  touch(year); store.emit('elements');
  if (!el.empty) checkRoom();
  return el;
}

export function fillElement(id, { title, body, date }) {
  const el = store.state.elements[id];
  if (!el) return;
  Object.assign(el, { title: (title || '').trim(), body: (body || '').trim(), date: date || ymd(), empty: false, createdAt: Date.now() });
  touch(el.year); store.emit('elements'); checkRoom();
  return el;
}

export function updateElement(id, patch) {
  const el = store.state.elements[id];
  if (!el) return;
  Object.assign(el, patch);
  touch(el.year); store.emit('elements');
}

export function deleteElement(id) {
  const el = store.state.elements[id];
  if (!el) return;
  delete store.state.elements[id];
  const sp = store.space(el.year);
  sp.jars.forEach(j => { delete j.layout[id]; if (j.board) delete j.board.layout[id]; });
  delete sp.board.layout[id];
  touch(el.year); store.emit('elements');
}

export function realCount(year = YEAR()) { return store.elementsOf(year).filter(e => !e.empty).length; }

// ---------- 편집 모드 히스토리 ----------
export const history = {
  undo: [], redo: [], base: null, year: null,
  snap() {
    const y = this.year;
    return JSON.stringify({ space: store.space(y), els: store.elementsOf(y) });
  },
  begin(year = YEAR()) { this.year = year; this.base = this.snap(); this.undo = []; this.redo = []; },
  push() { this.undo.push(this.snap()); if (this.undo.length > 80) this.undo.shift(); this.redo = []; },
  restore(json) {
    const { space, els } = JSON.parse(json);
    const st = store.state;
    st.years[this.year] = space;
    for (const id of Object.keys(st.elements)) if (st.elements[id].year === this.year) delete st.elements[id];
    for (const e of els) st.elements[e.id] = e;
    store.emit('elements');
  },
  doUndo() { if (!this.undo.length) return false; this.redo.push(this.snap()); this.restore(this.undo.pop()); store.state.stats.undo++; return true; },
  doRedo() { if (!this.redo.length) return false; this.undo.push(this.snap()); this.restore(this.redo.pop()); return true; },
  cancel() { if (this.base) this.restore(this.base); this.base = null; this.undo = []; this.redo = []; },
  commit() { this.base = null; this.undo = []; this.redo = []; touch(this.year); store.saveNow(); },
  get dirty() { return this.base != null && this.base !== this.snap(); },
};
