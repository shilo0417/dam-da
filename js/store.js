// 앱 상태와 저장. 1단계(로그인 전)에는 모두 이 폰의 IndexedDB에 저장됩니다.
// 2단계에서 서버(Supabase)를 붙일 때는 이 파일의 save/load와 actions만 서버 호출로 바꾸면 되도록 나눠 두었습니다.
import { kv } from './db.js';
import { uid, ymd, debounce, givenName } from './util.js';

const KEY = 'state-v1';
const listeners = new Set();

export const YEAR = () => new Date().getFullYear();

function newSpace() {
  const jarId = uid();
  return {
    mode: 'jar', jarSkin: 'mason', boardSkin: 'cork', texture: 'soft', face: true,
    bgColor: '#F7F3EF', bgImg: null,
    jars: [{ id: jarId, layout: {} }], activeJar: jarId,
    board: { h: 1, layout: {} },
    updatedAt: Date.now(),
  };
}

function initial() {
  return {
    v: 1,
    me: null,
    server: { id: 'demo', name: '우리 교회 청년회', code: 'DAMDA-' + Math.random().toString(36).slice(2, 6).toUpperCase(), admins: [] },
    settings: {
      theme: 'light', font: 'gowun', fontScale: 1, sound: false, tilt: true, season: true,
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
    notice: { hiddenYear: null },
    tutorial: { done: false, step: 0 },
  };
}

export const store = {
  state: initial(),
  ready: false,
  async load() {
    try {
      const s = await kv.get(KEY);
      if (s && s.v === 1) this.state = Object.assign(initial(), s);
    } catch (e) { console.warn('load fail', e); }
    this.ensureYear();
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
        Object.assign(sp, { mode: p.mode, jarSkin: p.jarSkin, boardSkin: p.boardSkin, texture: p.texture, face: p.face, bgColor: p.bgColor, bgImg: p.bgImg });
      }
      st.years[year] = sp;
    }
  },
  space(year = YEAR()) { this.ensureYear(year); return this.state.years[year]; },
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

export function touch(year = YEAR()) { store.space(year).updatedAt = Date.now(); store.save(); }

export function setSetting(k, v) { store.state.settings[k] = v; store.save(); store.emit('settings'); }

export function activeJar(year = YEAR()) {
  const sp = store.space(year);
  return sp.jars.find(j => j.id === sp.activeJar) || sp.jars[sp.jars.length - 1];
}

export const JAR_CAPACITY = { mason: 40, cork: 26, bowl: 34 }; // '보통' 크기 기준 개수

function jarLoad(jarId, year) {
  const SZ = { s: 0.6, m: 1, l: 1.65 };
  return store.elementsOf(year).filter(e => e.jarId === jarId).reduce((a, e) => a + (typeof e.size === 'number' ? e.size * e.size : SZ[e.size] || 1), 0);
}

// 병이 가득 차면 선반에 새 병
export function jarForNew(year = YEAR()) {
  const sp = store.space(year);
  let jar = sp.jars[sp.jars.length - 1];
  if (jarLoad(jar.id, year) >= (JAR_CAPACITY[sp.jarSkin] || 40)) {
    jar = { id: uid(), layout: {} };
    sp.jars.push(jar);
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
  store.state.elements[el.id] = el;
  store.space(year).activeJar = jar.id;
  touch(year); store.emit('elements');
  return el;
}

export function fillElement(id, { title, body, date }) {
  const el = store.state.elements[id];
  if (!el) return;
  Object.assign(el, { title: (title || '').trim(), body: (body || '').trim(), date: date || ymd(), empty: false, createdAt: Date.now() });
  touch(el.year); store.emit('elements');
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
  sp.jars.forEach(j => delete j.layout[id]);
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
