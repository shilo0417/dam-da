// 내 방 장면: 정면에서 본 방. 가구는 바닥에 서고, 물건(병·소품)은 아래 면에 떨어져 얹히고, 액자는 못에 걸려 흔들림
import { FURNITURE, ROOM_H, FLOOR_Y, ROOM_W1, CEIL_Y, drawFurniture, drawRoomBg, roomBoxUnder, roomBoxClip, itemBox, itemSurfaces, itemW, wallIsDark, wallInfo, drawWallTwinkle } from '../art/furniture.js';
import { paintContainer, containerView } from '../art/thumb.js';
import { boardRect } from '../art/containers.js';
import { store, ROOM_TIERS, containerSpace } from '../store.js';
import { tilt } from '../tilt.js';
import { uid, clamp } from '../util.js';
import * as sfx from '../audio.js';
import { haptic } from '../haptic.js';
import { currentSeason, drawFirefly, fireflyGlow } from './season.js';
import { drawBuilding, bldGeom, PITCH } from '../art/building.js';
import { skyPhase } from '../theme.js';
import { rng } from '../util.js';
import { Outside } from './outside.js';
const PAN_OVER = 46; // 방 끝 너머로 밀 수 있는 거리 (건물 벽)
const FIT_TOP = 'spire'; // 건물 맞춤 기준 장식 (가장 높은 것)
const ZOOM_MAX = 2.6; // 방 확대 최대 배율
const SPR_BUDGET = 8; // 한 프레임에 병/보드판 새로 그리기에 쓸 시간(ms). 넘으면 다음 프레임으로

const JAR_H = 150; // 병 기본 높이 (방 좌표)
const BOARD_W = 118;

export function roomWidth(tier) { return ROOM_W1 * ((ROOM_TIERS.find(t => t.tier === tier) || ROOM_TIERS[0]).width); }

// 방에 둘 수 있는 병·보드판 목록 (모든 해)
// 방 데이터는 기본은 내 것(store), 남의 방을 볼 때는 그 사람 것 (opts.src)
export const MY_ROOM_SRC = {
  get room() { return store.state.room; },
  years: () => store.years(), space: y => store.space(y), elementsOf: y => store.elementsOf(y), hasYear: y => !!store.state.years[y],
};
export function containersAll(src = MY_ROOM_SRC) {
  const out = [];
  for (const y of src.years().slice().reverse()) {
    const sp = src.space(y);
    // 칸마다 병이거나 보드판
    sp.jars.forEach((j, i) => out.push({ key: `${y}:${j.id}`, year: y, jarId: j.id, n: i + 1, board: j.kind === 'board' }));
  }
  return out;
}
export const refKey = r => `${r.year}:${r.jarId || 'board'}`;

export class RoomScene {
  constructor(host, opts = {}) {
    this.host = host; this.opts = opts;
    this.cv = document.createElement('canvas'); this.cv.className = 'room-canvas';
    host.append(this.cv);
    this.ctx = this.cv.getContext('2d');
    this.items = []; this.rt = new Map(); // 실행 중 상태(흔들림·떨어짐)
    this.editing = false; this.sel = null; this.panX = 0; this.drag = null; this.reveal = 1;
    this.cache = new Map(); this.lastSpr = new Map(); this.bgCache = null;
    this.running = false;
    this._onDown = e => this.down(e); this._onMove = e => this.move(e); this._onUp = e => this.up(e);
    this.cv.addEventListener('pointerdown', this._onDown);
    this.cv.addEventListener('wheel', e => this.wheel(e), { passive: false });
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.resize();
  }

  get src() { return this.opts.src || MY_ROOM_SRC; }
  get room() { return this.src.room; }
  get RW() { return roomWidth(this.room.tier); }

  // 칸 하나의 모양(병 종류, 보드판)
  cspace(ref) { const sp = this.src.space(ref.year); return containerSpace(sp, sp.jars.find(j => j.id === ref.jarId)); }
  // 예전 방 데이터(그해 보드판 하나 = board: true)를 칸 id로 바꾸고, 칸 종류가 바뀌었으면(병 ↔ 보드판) 방의 물건도 맞춰 바꿈
  fixRefs() {
    for (const it of this.items) {
      if (!it.ref) continue;
      if (!it.ref.jarId && this.src.hasYear(it.ref.year)) {
        const sp = this.src.space(it.ref.year), j = sp.jars.find(x => x.kind === 'board') || sp.jars[sp.jars.length - 1];
        it.ref = { year: it.ref.year, jarId: j.id };
      }
      delete it.ref.board;
      const sp = this.src.hasYear(it.ref.year) ? this.src.space(it.ref.year) : null;
      const j = sp && sp.jars.find(x => x.id === it.ref.jarId);
      if (!j) continue;
      const want = j.kind === 'board' ? 'board' : 'jar';
      if (it.type !== want) {
        it.type = want; delete it.parent; delete it.dx;
        if (want === 'board') { it.x = this.freeWallX(); it.y = 150; }
        else { const spot = this.freeSpot(it); if (spot) { it.x = spot.x; it.y = spot.y; } else { it.hidden = true; it.x = this.RW / 2; it.y = FLOOR_Y; } }
      }
    }
  }
  setItems(items) { this.items = items; this.fixRefs(); this.settleAll(true); this.ensureContainers(); this.settleAll(true); this.bgCache = null; }
  invalidate(key) { if (key) { for (const k of this.cache.keys()) if (k.startsWith(key)) this.cache.delete(k); } else this.cache.clear(); }

  // 칸(병/보드판)의 마음: 프레임마다 한 번만 해마다 칸별로 나눠 둠 (병이 많아도 칸마다 마음 전체를 다시 훑지 않게, 0.9.23)
  jarEls(ref) {
    if (!this._els) this._els = new Map();
    let m = this._els.get(ref.year);
    if (!m) { m = new Map(); for (const e of this.src.elementsOf(ref.year)) { let a = m.get(e.jarId); if (!a) m.set(e.jarId, a = []); a.push(e); } this._els.set(ref.year, m); }
    return m.get(ref.jarId) || [];
  }
  // 새로 만든 빈 병/보드판이 편집을 열기 전에도 방에 바로 보이게 (0.9.20 작업자 버그). 병 목록이 바뀌었을 때만
  syncContainers() {
    if (!this.items) return;
    let sig = ''; for (const y of this.src.years()) { const j = this.src.space(y).jars; sig += y + ':' + j.length + ':' + (j.length ? j[j.length - 1].id : '') + '|'; }
    if (sig === this._csig) return;
    const first = this._csig == null; this._csig = sig;
    if (first) return;
    const n = this.items.length; this.ensureContainers();
    if (this.items.length !== n) { this.settleAll(true); this.bgCache = null; if (this.src === MY_ROOM_SRC && !this.editing) store.save(); }
  }
  // 벽 물건을 놓을 수 있는 가장 높은 곳: 물건 윗끝이 천장 바로 아래(14)까지 (0.9.20 작업자: 천장을 올렸는데 예전 한계 y 40 그대로였음)
  wallTop(it) { const b = this.boxOf(it); return Math.min(40, CEIL_Y + 14 - b.y); }
  // 방에 아직 없는 병은 빈 자리에 놓음
  ensureContainers() {
    const have = new Set(this.items.filter(i => i.ref).map(i => refKey(i.ref)));
    for (const c of containersAll(this.src)) {
      if (have.has(c.key)) continue;
      const ref = { year: c.year, jarId: c.jarId };
      const it = { id: uid(), type: c.board ? 'board' : 'jar', ref, s: 1, seed: Math.floor(Math.random() * 999) };
      if (c.board) { it.x = this.freeWallX(); it.y = 150; }
      else {
        // 빈 바닥 → 빈 가구 위 → 자리가 없으면 보관함(내 병)에
        const spot = this.freeSpot(it);
        if (spot) { it.x = spot.x; it.y = spot.y; } else { it.hidden = true; it.x = this.RW / 2; it.y = FLOOR_Y; }
      }
      this.items.push(it);
      if (!it.hidden && this.mountOf(it) === 'object') this.dropObject(it), this.rtOf(it).falling = false, it.y = this.rtOf(it).target.y;
    }
  }
  freeFloorX(w) {
    const RW = this.RW, taken = this.items.filter(i => this.mountOf(i) === 'floor' || (this.mountOf(i) === 'object' && !i.parent)).map(i => { const b = this.boxOf(i); return [i.x + b.x, i.x + b.x + b.w]; });
    for (let x = w / 2 + 16; x < RW - w / 2 - 10; x += 12) if (!taken.some(([a, b]) => x + w / 2 > a && x - w / 2 < b)) return x;
    return RW / 2;
  }
  freeSpot(it) {
    const b = this.boxOf(it), w = b.w + 8, RW = this.RW;
    const objs = this.items.filter(o => o !== it && !o.hidden && this.mountOf(o) === 'object').map(o => { const ob = this.boxOf(o); return { y: o.y, a: o.x + ob.x, b: o.x + ob.x + ob.w }; });
    const furn = this.items.filter(o => !o.hidden && this.mountOf(o) === 'floor').map(o => { const ob = this.boxOf(o); return [o.x + ob.x, o.x + ob.x + ob.w]; });
    const surf = this.surfaces(it).filter(sf => !sf.owner || this.mountOf(this.items.find(o => o.id === sf.owner)) === 'floor').sort((p, q) => (q.y === FLOOR_Y) - (p.y === FLOOR_Y));
    for (const sf of surf) {
      const x0 = Math.max(sf.x0, 0) + w / 2 + 4, x1 = Math.min(sf.x1, RW) - w / 2 - 4;
      for (let x = x0; x <= x1; x += 6) {
        if (objs.some(o => Math.abs(o.y - sf.y) < 3 && x + w / 2 > o.a && x - w / 2 < o.b)) continue;
        if (sf.y === FLOOR_Y && furn.some(([a, c]) => x + w / 2 > a && x - w / 2 < c)) continue;
        if (sf.y < FLOOR_Y && sf.y - b.h < 30) continue;
        return { x, y: sf.y };
      }
    }
    return null;
  }
  freeWallX() { const ws = this.items.filter(i => ['wall', 'hang'].includes(this.mountOf(i))).map(i => i.x); for (let x = 70; x < this.RW - 60; x += 20) if (!ws.some(v => Math.abs(v - x) < 90)) return x; return this.RW / 2; }

  mountOf(it) { return it.type === 'jar' ? 'object' : it.type === 'board' ? 'hang' : (FURNITURE[it.type] || {}).mount || 'floor'; }
  // 아이템 원점 기준 상자
  boxOf(it) {
    const s = it.s || 1;
    if (it.type === 'jar') { const v = containerView({ mode: 'jar', jarSkin: this.cspace(it.ref).jarSkin }), k = JAR_H * s / 540, h = v.h * k, w = v.w * k; return { x: -w / 2, y: -h, w, h }; }
    if (it.type === 'board') { const v = this.boardView(it); const w = BOARD_W * s, h = w * v.h / v.w; return { x: -w / 2, y: 10, w, h: h }; }
    return itemBox(it);
  }
  boardView(it) { const sp = this.cspace(it.ref); const r = boardRect(sp.board.h || 1, sp.board.w || 1); return { x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 }; }

  surfaces(exclude) {
    const out = [{ y: FLOOR_Y, x0: -1e4, x1: 1e4, owner: null }];
    for (const it of this.items) {
      if (it === exclude || it.hidden) continue;
      for (const s of itemSurfaces(it)) out.push({ y: it.y + s.y, x0: it.x + s.x0, x1: it.x + s.x1, owner: it.id });
    }
    return out;
  }
  // 물건을 아래쪽 가장 가까운 면에 얹음
  landing(it, fromY) {
    const list = this.surfaces(it).filter(s => it.x >= s.x0 && it.x <= s.x1 && s.y >= fromY - 6);
    list.sort((a, b) => a.y - b.y);
    return list[0];
  }
  settleAll(instant) {
    for (const it of this.items) {
      const m = this.mountOf(it);
      it.x = clamp(it.x ?? this.RW / 2, 20, this.RW - 20);
      if (m === 'floor') it.y = FLOOR_Y;
      else if (m === 'rug') it.y = FLOOR_Y + 9;
      else if (m === 'object') {
        const par = it.parent && this.items.find(p => p.id === it.parent && !p.hidden);
        if (par && it.dx != null) it.x = par.x + it.dx;
        const s = this.landing(it, (it.y ?? FLOOR_Y) - 2);
        if (instant) { it.y = s.y; it.parent = s.owner; it.dx = s.owner ? it.x - this.items.find(p => p.id === s.owner).x : null; }
      } else { it.y = clamp(it.y ?? 200, this.wallTop(it), FLOOR_Y - 60); }
    }
  }

  resize() {
    const r = { width: this.host.clientWidth, height: this.host.clientHeight };
    if (!r.width || !r.height) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1); // 갤럭시(약 2.8배)·아이폰(3배) 화면에서 뿌옇지 않게
    const sameDpr = this.dpr === dpr;
    this.w = r.width; this.h = r.height; this.dpr = dpr;
    // 캔버스는 커질 때만 다시 만듦 (0.9.9). 편집 창을 끄는 동안 칸 높이가 매 프레임 바뀌는데,
    // 그때마다 화면만 한 캔버스를 새로 만들면(그림 캐시까지 두 장) 렉이 걸렸음.
    // 칸보다 큰 부분은 칸 밖이라 잘려 보이지 않음 (그림은 왼쪽 위 기준)
    const nw = Math.round(r.width * dpr), nh = Math.round(r.height * dpr);
    const cw = sameDpr ? Math.max(this.cv.width, nw) : nw, ch = sameDpr ? Math.max(this.cv.height, nh) : nh;
    const grown = this.cv.width !== cw || this.cv.height !== ch;
    if (grown) { this.cv.width = cw; this.cv.height = ch; this.cv.style.width = cw / dpr + 'px'; this.cv.style.height = ch / dpr + 'px'; }
    // 세로를 방 높이에 맞추고, 1단 방이 가로에 다 들어오도록
    const prev = this.scale;
    const wasBld = this.hasBld && this._bf && this.zoom && this.zoom <= this._bf.z * 1.03; // 건물 단계였으면 크기가 바뀌어도 건물 단계 그대로
    this.base = Math.min(r.height / (ROOM_H - 30), r.width / (ROOM_W1 + 10));
    this.zoom = wasBld ? this.zoomMin() : !this.zoom && this.wide ? this.homeZ() : clamp(this.zoom || 1, this.zoomMin(), ZOOM_MAX); // 넓은 화면은 방이 위아래에 닿는 크기가 기본
    this.scale = this.base * this.zoom;
    this.clampPan();
    // 편집 창을 끄는 동안엔 크기가 매 프레임 바뀜: 그림 캐시는 끝난 뒤 한 번만 새로 (매번 비우면 다시 그리느라 깜빡임)
    const reset = () => { this.bgCache = null; this.dirty = true; }; // 병/보드판 그림은 이름에 크기가 들어 있어 비우지 않음 (0.9.24: 창 크기가 바뀔 때마다 전부 다시 그렸음)
    if (!prev || Math.abs(this.scale - prev) / prev > 0.25) reset();
    clearTimeout(this._rt); this._rt = setTimeout(reset, 180);
    // 캔버스를 새로 만들었으면 지워졌으므로 바로 다시 그림 (아니면 다음 프레임에 그림: 한 프레임에 두 번 그리지 않게)
    if (grown || !this.running) { try { this.draw(performance.now()); } catch (e) { /* 준비 전 */ } }
  }
  // 내 집(건물)은 방이 2단계로 넓어진 뒤부터 (0.9.17)
  get hasBld() { return (this.room.tier || 1) >= 2; }
  // 건물 단계 축소: 2단계 방(가로 1.5배)이 화면 가로에 꼭 맞는 정도까지. 3단계도 같은 배율이라 옆으로 밀어 봄.
  // 지붕과 꼭대기 장식까지 세로로 다 들어오게 조금 더 줄일 수 있음 (가로가 넓은 패드는 더 많이).
  // half: 건물 반 폭. 이 배율에서 보이는 넓이보다 넉넉히 넓게 → 건물 양 끝은 화면에 안 나옴
  bldFit() {
    // 꼭대기 장식은 늘 가장 높은 것(뾰족탑) 기준으로 맞춤: 장식을 바꿔도 건물 크기/높이가 그대로 (0.9.20, 12-17 작업자)
    const key = [this.w, this.h, this.base, this.RW, PITCH, this.wide].join('|');
    if (this._bf && this._bf.key === key) return this._bf;
    const top = FIT_TOP;
    // 넓은 화면(패드, 펼친 폴드, PC): 가장 넓은 3단계 방이 가로에 꽉 차는 배율에서 시작, 건물 전체가 세로로 들어오게 (12-16 작업자)
    let z = Math.min(1, (this.w / (ROOM_W1 * (this.wide ? 2 : 1.5) + 10)) / this.base), half = 0;
    for (let i = 0; i < 8; i++) {
      const s = this.base * z, vw = this.w / s, vh = this.h / s;
      half = Math.max(this.RW / 2, vw / 2) + 60;
      const need = (ROOM_H + 16) - bldGeom(this.RW, half, top).topY + 14;
      if (vh >= need - 0.5) break;
      z *= vh / need;
    }
    const s = this.base * z; half = Math.max(this.RW / 2, this.w / s / 2) + 60;
    return (this._bf = { key, z, half });
  }
  // 걸리는 단계: 폰은 1배(처음 방 화면). 넓은 화면은 방(천장~바닥)이 화면 위아래에 꼭 닿는 크기 (12-16 작업자)
  // 넓은 화면에서 그 크기가 가장 작게 줄인 것과 거의 같으면 걸림 없음
  stopZ() {
    if (!this.wide) return this.hasBld ? 1 : null;
    const z = (this.h / (ROOM_H + 6 - CEIL_Y)) / this.base;
    return !this.hasBld || z > this.bldFit().z * 1.05 ? z : null;
  }
  // 넓은 화면의 기본 크기: 방(천장~바닥)이 화면 위아래에 꼭 닿는 크기. 방이 넓어지는 단계와 상관없이 같음 (12-16 작업자)
  homeZ() { return this.wide ? (this.h / (ROOM_H + 6 - CEIL_Y)) / this.base : 1; }
  // 넓은 화면(패드, 펼친 폴드, PC): 창의 짧은 쪽이 600 이상. 폰은 360~430이라 편집 창으로 방 칸이 납작해져도 그대로 폰
  get wide() { return Math.min(window.innerWidth, window.innerHeight) >= 600; }
  // 두 손가락 확대·축소: 처음 방 크기(1배)보다 작게는 넓어진 방 전체가 한눈에 들어올 때까지만
  zoomMin() {
    if (!this.base) return 1;
    if (this.wide) return this.hasBld ? Math.min(this.bldFit().z, this.homeZ()) : this.homeZ(); // 넓은 화면 1단계 방은 더 줄이지 않음
    if (this.hasBld) return this.bldFit().z;
    const all = Math.min(this.h / (ROOM_H - 30 - CEIL_Y + 8), // 천장까지 다 보이게 (0.9.16)
      this.w / ((this.RW || ROOM_W1) + 10));
    return Math.min(1, all / this.base);
  }
  // 보이는 맨 위: 건물이면 꼭대기 장식, 아니면 천장
  topLimit() { return this.hasBld ? bldGeom(this.RW, this.bldFit().half, FIT_TOP).topY - 6 : CEIL_Y; }
  // 지금 건물 단계(가장 작게 줄인 상태)인지
  get atBld() { return this.hasBld && this.zoom <= this.zoomMin() * 1.03; }
  // 세로 위치: 보통은 바닥을 아래에 붙임. 화면이 방(건물)보다 높으면 가운데쯤에 (0.9.15, 0.9.17)
  baseOy() {
    const vh = this.h / this.scale, top = this.topLimit(), boxH = ROOM_H + 16 - top;
    return Math.max(this.wide ? ROOM_H + 6 - vh : (ROOM_H - 30) - vh + 10, top - (vh - boxH) * (this.hasBld ? 0.5 : 0.55)); // 넓은 화면은 바닥 아래 끝까지 보이게
  }
  clampPan() {
    // 세로: 바닥은 아래에 붙여 두고, 확대했을 때만 위로 올려 볼 수 있게
    const b = this.baseOy();
    // 넓은 화면에서 건물이 있으면 1배 이하에서도 위아래로 밀어 지붕을 봄
    this.panY = (this.zoom || 1) <= 1.001 && !(this.hasBld && this.wide) ? 0 : clamp(this.panY || 0, Math.min(0, (this.hasBld ? this.topLimit() : CEIL_Y - 8) - b), 0);
    const vw = this.w / this.scale, RW = this.RW;
    const ov = this.hasBld ? PAN_OVER : 10; // 건물이 있으면 방 끝보다 조금 더 밀려서 건물 외벽이 보이게 (0.9.20 작업자: 끝 가구 고치기 편하게)
    if (RW + ov * 2 <= vw) this.panX = -(vw - RW) / 2; else this.panX = clamp(this.panX, -ov, RW - vw + ov);
  }
  toWorld(cx, cy) { const r = this.cv.getBoundingClientRect(); return { x: (cx - r.left) / this.scale + this.panX, y: (cy - r.top) / this.scale + this.oy() }; }
  oy() { return this.baseOy() + (this.panY || 0); }
  toScreen(x, y) { const r = this.cv.getBoundingClientRect(); return { x: r.left + (x - this.panX) * this.scale, y: r.top + (y - this.oy()) * this.scale }; }
  // 아이템이 화면에서 차지하는 사각형 (확대 전환용)
  screenRect(it) { const b = this.boxOf(it), a = this.toScreen(it.x + b.x, it.y + b.y), c = this.toScreen(it.x + b.x + b.w, it.y + b.y + b.h); return { left: a.x, top: a.y, width: c.x - a.x, height: c.y - a.y }; }
  itemFor(ref) { return this.items.find(i => i.ref && refKey(i.ref) === refKey(ref) && !i.hidden); }
  // 방이 화면보다 넓으면 옆으로 살짝 밀렸다 돌아와서 '옆으로 더 있다'는 걸 알려 줌 (손대면 바로 멈춤)
  nudge() {
    const vw = this.w / this.scale, room = this.RW - vw;
    if (!this.w || room < 24) return;
    const d = Math.min(70, room), p0 = this.panX, T = 1400, t0 = performance.now();
    const step = now => {
      if (this.drag || this.pinch) return;
      const t = Math.min(1, (now - t0) / T), k = Math.sin(t * Math.PI) * (1 - t * 0.15);
      this.panX = p0 + d * Math.max(0, k); this.clampPan();
      if (t < 1) requestAnimationFrame(step); else this.panX = p0;
    };
    setTimeout(() => requestAnimationFrame(step), 500);
  }
  centerOn(it) { if (!it) return; const vw = this.w / this.scale; this.panX = it.x - vw / 2; this.clampPan(); }

  start() { if (this.running) return; this.running = true; this.last = performance.now(); const loop = t => { if (!this.running) return; this.step(Math.min(0.05, (t - this.last) / 1000)); this.last = t; this.draw(t); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  destroy() { this.stop(); this.ro.disconnect(); window.removeEventListener('pointermove', this._onMove); window.removeEventListener('pointerup', this._onUp); window.removeEventListener('pointercancel', this._onUp); this.cv.remove(); }

  rtOf(it) { let r = this.rt.get(it.id); if (!r) { r = { ang: 0, av: 0, vy: 0, sq: 0, sqv: 0 }; this.rt.set(it.id, r); } return r; }

  step(dt) {
    const tiltOn = store.state.settings.tilt && tilt.active;
    for (const it of this.items) {
      if (it.hidden) continue;
      const r = this.rtOf(it), m = this.mountOf(it);
      // 말랑하게 눌렸다 돌아오는 스프링
      r.sqv += (-260 * r.sq - 16 * r.sqv) * dt; r.sq += r.sqv * dt;
      // 꾸미는 중에는 벽에 건 것을 똑바로 (흔들리면 놓일 자리를 알아보기 어려움, 0.9.10). 꾸미기를 마치면 다시 흔들림
      if (m === 'hang' && this.editing) { r.ang = 0; r.av = 0; }
      else if (m === 'hang') {
        const target = tiltOn ? clamp(-tilt.gx * 0.55, -0.32, 0.32) : 0;
        r.av += (-(r.ang - target) * 38 - r.av * 2.6) * dt; r.ang = clamp(r.ang + r.av * dt, -0.5, 0.5);
      }
      if (m === 'object' && r.falling && (!this.drag || this.drag.it !== it)) {
        r.vy += 2600 * dt; it.y += r.vy * dt;
        const s = r.target;
        if (it.y >= s.y) {
          it.y = s.y;
          if (r.vy > 380) { r.sqv -= Math.min(14, r.vy / 70); sfx.hit && sfx.hit('star', Math.min(1, r.vy / 1400), 1); r.vy *= -0.22; }
          else { r.vy = 0; r.falling = false; }
        }
      }
      // 부모 가구를 따라감
      if (m === 'object' && it.parent && !r.falling && (!this.drag || this.drag.it !== it)) {
        const par = this.items.find(p => p.id === it.parent);
        if (par && it.dx != null) { it.x = par.x + it.dx; const sf = this.landing(it, it.y - 4); if (sf && sf.owner === it.parent) it.y = sf.y; }
      }
    }
    if (this.drag && this.drag.edge) { this.panX += this.drag.edge * dt * 260; this.clampPan(); }
    this.stepWeather(dt);
    if (this.hasBld) this.stepOutside(dt);
  }

  // 밤: 방 전체를 푸르스름하게 낮추고, 조명은 따뜻하게 번지고, 병·보드판은 은은하게 빛남
  drawNight(ctx, list, t, opt) {
    // 달빛 자리에 보여 줄 '어둡게 하기 전' 방 모습을 먼저 떠 둠
    const day = this.layer('_day'); { const d = day.getContext('2d'); d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, day.width, day.height); d.drawImage(this.cv, 0, 0); }
    // 곱하기로 색은 살리면서 푸르게 어둡게 (회색 안개처럼 뜨지 않게). 대비는 낮의 절반쯤
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#8287B2'; ctx.fillRect(-400, -400, this.RW + 800, ROOM_H + 800);
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(14,16,36,0.08)'; ctx.fillRect(-400, -400, this.RW + 800, ROOM_H + 800); ctx.restore();
    const glow = (x, y, r, c, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const it of list) {
      const flick = 0.9 + Math.sin(t / 230 + (it.seed || 1)) * 0.06;
      if (it.type === 'floorlamp') glow(it.x, it.y - 150, 120, '255,206,130', 0.30 * flick);
      else if (it.type === 'desklamp') glow(it.x + (it.flip ? -10 : 10), it.y - 40, 70, '255,206,130', 0.32 * flick);
      else if (it.type === 'candle') glow(it.x, it.y - 36, 46, '255,196,110', 0.38 * flick);
      else if (it.type === 'stringLights') { const b = this.boxOf(it); glow(it.x, it.y + 10, b.w * 0.6, '255,220,150', 0.16 * flick); }
    }
    ctx.restore();
    // 달빛: 창 모양 그대로(창살은 그림자로 비워 둔 채) 사선 아래로 비춘 밝은 조각.
    // 벽·가구에 닿은 부분은 그대로, 바닥선 아래로 넘어간 부분은 바닥에 눕듯 납작하게
    this.drawMoonlight(ctx, list);
    // 병·보드판: 윤곽을 따라 은은하게 빛남 (그림의 모양 그대로 번지는 그림자를 빛으로 씀)
    const blur = Math.max(5, 12 * this.scale * this.dpr);
    for (const it of list) {
      if (it.type !== 'jar' && it.type !== 'board') continue;
      const pulse = 0.75 + Math.sin(t / 1400 + (it.seed || 1)) * 0.2;
      // 그림을 멀리 옮겨 그리고 그림자만 제자리로 돌려 받음 → 윤곽 모양 그대로의 빛만 남음 (두 겹: 넓게 + 가까이)
      const S = this.scale * this.dpr, OFF = 5000;
      for (const [b, a] of [[blur * 1.6, 0.45], [blur * 0.5, 0.55]]) {
        ctx.save(); ctx.shadowColor = `rgba(255,226,150,${a * pulse})`; ctx.shadowBlur = b; ctx.shadowOffsetX = OFF * S; ctx.translate(-OFF, 0);
        this.drawItem(ctx, it, t, opt); ctx.restore();
      }
      this.drawItem(ctx, it, t, opt);
    }
  }

  layer(name) {
    if (!this[name]) this[name] = document.createElement('canvas');
    const c = this[name]; if (c.width !== this.cv.width || c.height !== this.cv.height) { c.width = this.cv.width; c.height = this.cv.height; }
    return c;
  }
  // 달빛: 창마다 사선으로 들어오는 빛줄기와, 그 끝에 창 모양(창살 그림자 포함)으로 떨어지는 빛 조각.
  // 그 자리는 하얗게 칠하지 않고 '낮의 방 모습'이 비쳐 보이게 겹침 (창에서 멀어질수록 옅게)
  drawMoonlight(ctx, list) {
    const wins = list.filter(it => FURNITURE[it.type] && FURNITURE[it.type].pane);
    if (!wins.length || !this._day) return;
    const M = this.layer('_moon'), x = M.getContext('2d'), S = this.scale * this.dpr;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, M.width, M.height);
    x.setTransform(S, 0, 0, S, -this.panX * S, -this.oy() * S);
    const K = -0.42; // 위에서 아래로 갈수록 왼쪽으로
    // 빛줄기들을 불투명하게 한 장에 모두 그려 '합친 모양' 하나로 만듦 (겹친 곳이 더 밝아지지 않게)
    // 창문의 바깥 윤곽(창틀까지)을 빛 방향으로 쭉 밀어 낸 모양 = 창에서 그대로 새어 나오는 빛
    const outline = it => {
      // 창틀 바깥 윤곽 그대로 (둥근 모서리·아치·동그라미까지)
      const pn = FURNITURE[it.type].pane(itemW(it)), f = pn.frame || { x: pn.x - 9, y: pn.y - 9, w: pn.w + 18, h: pn.h + 18, r: 8 };
      const X = it.x + f.x, Y = it.y + f.y, pts = [];
      const arc = (cx, cy, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
      if (f.shape === 'circle') arc(X + f.w / 2, Y + f.h / 2, f.w / 2, 0, Math.PI * 2, 32);
      else if (f.shape === 'arch') { const r = f.w / 2; pts.push([X, Y + f.h], [X + f.w, Y + f.h]); arc(X + r, Y + r, r, Math.PI, Math.PI * 2, 20); }
      else { const r = Math.min(f.r || 0, f.w / 2, f.h / 2); arc(X + r, Y + r, r, Math.PI, Math.PI * 1.5, 6); arc(X + f.w - r, Y + r, r, Math.PI * 1.5, Math.PI * 2, 6); arc(X + f.w - r, Y + f.h - r, r, 0, Math.PI * 0.5, 6); arc(X + r, Y + f.h - r, r, Math.PI * 0.5, Math.PI, 6); }
      return pts;
    };
    const hull = P => { // 볼록 껍질 (모노톤 체인)
      P = P.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], up = [];
      for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      return lo.slice(0, -1).concat(up.slice(0, -1));
    };
    const beams = () => {
      x.fillStyle = '#000';
      for (const it of wins) {
        const pts = outline(it), vy = FLOOR_Y + 900 - Math.min(...pts.map(p => p[1])), vx = K * vy; // 바닥 끝까지 넉넉히
        const H = hull(pts.concat(pts.map(([px, py]) => [px + vx, py + vy])));
        x.beginPath(); H.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.fill();
      }
    };
    // 벽·가구 위는 그대로, 바닥선 아래로 넘어간 부분은 바닥에 눕듯 납작하게 꺾임
    x.save(); x.beginPath(); x.rect(-400, -400, this.RW + 800, FLOOR_Y + 400); x.clip(); beams(); x.restore();
    x.save(); x.beginPath(); x.rect(-400, FLOOR_Y, this.RW + 800, 300); x.clip(); x.translate(0, FLOOR_Y); x.scale(1, 0.28); x.translate(0, -FLOOR_Y); beams(); x.restore();
    // 마스크 모양대로 낮의 방을 잘라 냄 → 지금 화면 위에 겹침
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.drawImage(this._day, 0, 0); x.globalCompositeOperation = 'source-over';
    // 합친 빛 영역에 낮의 방을 한 번만, 같은 세기로 겹침
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.38; ctx.drawImage(M, 0, 0);
    // 달빛이라 살짝 푸른 기운
    ctx.filter = 'none'; ctx.restore();
  }

  // ── 창밖 하늘: 여러 창문이 하나의 하늘을 나눠 봄 ──
  // 해(낮)·달(밤)은 가장 큰 창문 오른쪽 위에 하나만 뜨고, 구름과 별은 방 전체에 걸쳐 이어져서 창마다 그 부분이 보임
  mainWindow() {
    let best = null, area = 0;
    for (const it of this.items) {
      const d = FURNITURE[it.type]; if (it.hidden || !d || !d.pane) continue;
      const pn = d.pane(itemW(it)), a = pn.w * pn.h;
      if (a > area) { area = a; best = { it, pn }; }
    }
    return best;
  }
  drawSky(ctx, it, x, y, w, h, now) {
    const phase = this.phase, ox = it.x, oy = it.y; // 창 원점 → 방 좌표
    if (phase === 'night') {
      // 별: 방 좌표 격자마다 하나씩 (어느 창에서 봐도 같은 자리)
      const g = 22, x0 = Math.floor((ox + x) / g), x1 = Math.ceil((ox + x + w) / g), y0 = Math.floor((oy + y) / g), y1 = Math.ceil((oy + y + h) / g);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const R = rng('st' + gx + ':' + gy); if (R() > 0.4) continue;
        const sx = gx * g + R() * g - ox, sy = gy * g + R() * g - oy, tw = 0.55 + Math.sin(now / 700 + gx * 3 + gy) * 0.35;
        ctx.fillStyle = `rgba(255,244,200,${tw})`; ctx.beginPath(); ctx.arc(sx, sy, 0.8 + R() * 1.1, 0, 7); ctx.fill();
      }
    } else {
      // 구름: 천천히 흘러감
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      const span = this.RW + 300;
      for (let i = 0; i < 7; i++) {
        const R = rng('cl' + i), cx = ((i * 131 + R() * 80 + now * (0.004 + R() * 0.004)) % span) - 150 - ox, cy = 120 + R() * 220 - oy, s = 0.7 + R() * 0.6;
        ctx.beginPath(); ctx.ellipse(cx, cy, 20 * s, 7 * s, 0, 0, 7); ctx.ellipse(cx + 11 * s, cy - 5 * s, 12 * s, 8 * s, 0, 0, 7); ctx.ellipse(cx - 10 * s, cy - 2 * s, 9 * s, 6 * s, 0, 0, 7); ctx.fill();
      }
    }
    const m = this.mainWindow();
    if (m) {
      const r = Math.max(7, Math.min(16, Math.min(m.pn.w, m.pn.h) * 0.13));
      const sx = m.it.x + m.pn.x + m.pn.w * 0.72 - ox, sy = m.it.y + m.pn.y + Math.max(r + 6, m.pn.h * 0.24) - oy;
      if (phase === 'night') {
        ctx.fillStyle = 'rgba(255,240,190,0.18)'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, 0, 7); ctx.fill();
        ctx.fillStyle = '#FFF1C4'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
        ctx.fillStyle = '#5A608A'; ctx.beginPath(); ctx.arc(sx + r * 0.45, sy - r * 0.3, r * 0.85, 0, 7); ctx.fill(); // 초승달
      } else {
        const c = phase === 'evening' ? '#F6A57E' : '#FFD66E';
        ctx.fillStyle = phase === 'evening' ? 'rgba(246,165,126,0.25)' : 'rgba(255,214,110,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.8, 0, 7); ctx.fill();
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
      }
    }
  }

  // ── 계절: 창밖으로만 내리고 창틀에 쌓임. 창문을 누르면 몇 송이가 방 안으로 들어왔다 사라짐 ──
  get season() { return store.state.settings.season ? currentSeason() : null; }
  wxOf(it) { const r = this.rtOf(it); if (!r.wx) r.wx = { parts: [], pile: [], acc: 0 }; return r.wx; }
  stepWeather(dt) {
    const kind = this.season;
    this.indoor = this.indoor || [];
    if (!kind) { this.indoor.length = 0; return; }
    for (const it of this.items) {
      const d = FURNITURE[it.type]; if (!d || !d.pane || it.hidden) continue;
      const pn = d.pane(itemW(it)), wx = this.wxOf(it), rate = (kind === 'winter' ? 0.16 : 0.5) * 110 / Math.max(40, pn.w), bottom = pn.y + pn.h;
      wx.acc += dt;
      while (wx.acc > rate) { wx.acc -= rate; if (wx.parts.length < (kind === 'summer' ? 3 : 30)) wx.parts.push(this.flake(kind, pn.x + Math.random() * pn.w, pn.y - 6)); }
      for (const p of wx.parts) { p.y += p.vy * dt; p.x += Math.sin(p.ph + p.y / 14) * p.sw * dt; p.a += p.va * dt; }
      // 창 아래 끝에 닿으면 창틀에 쌓임 (창틀이 없는 동그란 창은 그냥 지나감)
      const land = wx.parts.filter(p => p.y > bottom - 4);
      wx.parts = wx.parts.filter(p => p.y <= bottom - 4 && p.x > pn.x - 8 && p.x < pn.x + pn.w + 8);
      if (pn.sill != null && kind !== 'summer') for (const p of land) if (wx.pile.length < 18 + pn.w / 5) wx.pile.push({ x: clamp(p.x, pn.x - 4, pn.x + pn.w + 4), c: p.c, a: p.a, s: p.s });
    }
    for (const p of this.indoor) {
      if (p.rest) { p.life -= dt; continue; }
      p.vy = Math.min(p.vy + 40 * dt, 70); p.vx *= 1 - dt * 0.6;
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      const sf = this.surfaces().filter(s => p.x >= s.x0 && p.x <= s.x1 && s.y >= p.y - 2 && s.y <= p.y + 4)[0];
      if (sf) { p.y = sf.y - 1; p.rest = true; }
    }
    this.indoor = this.indoor.filter(p => p.life > 0);
  }
  flake(kind, x, y) {
    const R = Math.random;
    if (kind === 'summer') return { x, y: y + 10 + R() * 40, vy: 3 + R() * 4, sw: 10 + R() * 8, ph: R() * 6, a: 0, va: 0, s: 2 + R(), c: '#FFF6B0', kind, seed: R() * 6 };
    if (kind === 'winter') return { x, y, vy: 18 + R() * 14, sw: 8 + R() * 8, ph: R() * 6, a: 0, va: 0, s: 1.4 + R() * 1.6, c: '#FFFFFF', kind };
    const cols = kind === 'autumn' ? ['#E9B48A', '#E7C58C', '#D9A07E'] : ['#F4C9D2', '#F8DCE2', '#F1BCC8'];
    return { x, y, vy: 16 + R() * 10, sw: 14 + R() * 10, ph: R() * 6, a: R() * 6, va: (R() - 0.5) * 3, s: kind === 'autumn' ? 3.6 + R() * 1.6 : 2.6 + R() * 1.2, c: cols[Math.floor(R() * cols.length)], kind };
  }
  drawFlake(ctx, p) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
    if (p.kind === 'summer') drawFirefly(ctx, p.s, fireflyGlow(p, performance.now()));
    else if (p.kind === 'winter') { ctx.globalAlpha *= 0.95; ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 7); ctx.fill(); }
    else if (p.kind === 'autumn') { ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.6, 0, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.7, 0, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  // 창문을 열면 바람과 함께 몇 송이가 들어옴
  openWindow(it) {
    const kind = this.season; if (!kind) return;
    this.indoor = this.indoor || [];
    for (let i = 0; i < 9; i++) {
      const p = this.flake(kind, it.x + (Math.random() - 0.5) * 60, it.y + (Math.random() - 0.3) * 60);
      p.vx = (Math.random() - 0.5) * 90; p.vy = 10 + Math.random() * 20; p.va = (Math.random() - 0.5) * 4; p.life = 2.5 + Math.random() * 2;
      this.indoor.push(p);
    }
  }

  dropObject(it) {
    const s = this.landing(it, it.y - 2), r = this.rtOf(it);
    r.target = s; r.vy = 0; r.falling = it.y < s.y - 0.5;
    it.parent = s.owner; it.dx = s.owner ? it.x - this.items.find(p => p.id === s.owner).x : null;
    if (!r.falling) { it.y = s.y; r.sqv -= 6; }
  }

  // 병·보드판 그림 (크기마다 새로 그려서 늘어난 느낌이 없게)
  containerSprite(it) {
    const sp = this.cspace(it.ref);
    const b = this.boxOf(it), px = Math.pow(2, Math.ceil(Math.log2(this.scale * this.dpr) * 4) / 4); // 확대 중 매 프레임 새로 그리지 않게 단계로 (올림: 뿌예지지 않게)
    // 그 칸의 마음만 (0.9.23: 예전엔 그해 마음 전부로 이름을 만들어서, 마음 하나를 담으면 방의 병/보드판을 모두 한꺼번에 다시 그려 렉. 병이 많을수록 심함)
    const els = this.jarEls(it.ref);
    const lay = sp.mode === 'board' ? sp.board.layout : {};
    const sig = els.length + ':' + els.reduce((a, e) => a + (e.createdAt || 0) % 9973, 0) + ':' + sp.mode + ':' + Object.values(lay).reduce((a, L) => a + Math.round(L.x * 3 + L.y * 7 + (L.a || 0) * 100), 0) + ':' + (sp.board.h || 1) + (sp.board.w || 1) + els.map(e => e.kind[0] + e.color[0] + (e.skin || '')).join('');
    const key = refKey(it.ref) + '|' + Math.round(b.w * px) + '|' + sp.texture + sp.jarSkin + sp.boardSkin + sp.face + '|' + sig;
    let c = this.cache.get(key);
    if (c) return c;
    // 새로 그릴 병/보드판이 많으면 한 프레임에 몰지 않고 나눠 그림 (0.9.24: 앱 시작/확대 단계 바뀜/창 크기 바뀜 때 병 수십 개를 한꺼번에 그려 멈칫)
    // 그동안은 직전 그림을 늘려 쓰고, 직전 그림도 없으면 이번 프레임엔 건너뜀
    const rk = refKey(it.ref), old = this.lastSpr.get(rk), now = performance.now();
    if (this._sprN > 0 && now - this._sprT0 > SPR_BUDGET) return old || null;
    this._sprN = (this._sprN || 0) + 1;
    for (const k of this.cache.keys()) if (k.startsWith(rk + '|')) this.cache.delete(k);
    const view = it.type === 'board' ? this.boardView(it) : containerView({ mode: 'jar', jarSkin: sp.jarSkin });
    c = document.createElement('canvas');
    c.width = Math.max(4, Math.ceil(b.w * px)); c.height = Math.max(4, Math.ceil(b.h * px));
    const x = c.getContext('2d'), sc = c.width / view.w;
    x.setTransform(sc, 0, 0, sc, -view.x * sc, -view.y * sc);
    const space = it.type === 'board' ? { ...sp, mode: 'board' } : { ...sp, mode: 'jar' };
    paintContainer(x, space, els, sc, { jarId: it.ref.jarId, dark: false });
    this.cache.set(key, c); this.lastSpr.set(rk, c);
    return c;
  }

  bg() {
    const RW = this.RW, bk = this.hasBld ? JSON.stringify([this.room.bld || 0, this.bldFit().half, PITCH, skyPhase(), store.state.settings.theme, this.season]) : '', key = [this.room.wall, this.room.floor, RW, bk, this.w, this.h, this.panX.toFixed(1), this.scale.toFixed(4), this.oy().toFixed(1)].join('|');
    if (this.bgCache && this.bgCache.key === key) return this.bgCache.c;
    const c = this.bgCache && this.bgCache.c || document.createElement('canvas');
    if (c.width !== this.cv.width || c.height !== this.cv.height) { c.width = this.cv.width; c.height = this.cv.height; }
    const x = c.getContext('2d');
    // 캔버스 전체를 먼저 비움 (방 상자 밖은 앱 바탕이 보이게, 0.9.15)
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
    x.setTransform(this.scale * this.dpr, 0, 0, this.scale * this.dpr, -this.panX * this.scale * this.dpr, -this.oy() * this.scale * this.dpr);
    if (this.hasBld) drawBuilding(x, RW, this.bldFit().half, this.room, { dark: store.state.settings.theme === 'dark', night: skyPhase() === 'night', season: this.season, noTop: true, liveAurora: true });
    roomBoxUnder(x, this.room, RW);
    x.save(); roomBoxClip(x, RW); drawRoomBg(x, this.room, RW); x.restore();
    this.bgCache = { key, c };
    return c;
  }

  drawItem(ctx, it, t, opt) {
    const r = this.rtOf(it), m = this.mountOf(it);
    ctx.save(); ctx.translate(it.x, it.y);
    if (m === 'hang') ctx.rotate(r.ang);
    if (r.sq) { const k = clamp(r.sq, -0.25, 0.25); ctx.scale(1 - k * 0.6, 1 + k); } // 떨어지거나 누르면 먼저 납작(가로로 퍼짐)했다가 통 하고 돌아옴
    if (it.type === 'jar' || it.type === 'board') {
      const b = this.boxOf(it), spr = this.containerSprite(it);
      if (it.type === 'board') { ctx.strokeStyle = '#8b8478'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-b.w * 0.3, b.y + 4); ctx.lineTo(0, 0); ctx.lineTo(b.w * 0.3, b.y + 4); ctx.stroke(); ctx.fillStyle = '#8b8478'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill(); }
      if (it.type === 'jar') { ctx.fillStyle = 'rgba(60,50,40,0.10)'; ctx.beginPath(); ctx.ellipse(0, -1, b.w * 0.42, 4.5, 0, 0, 7); ctx.fill(); }
      if (spr) ctx.drawImage(spr, b.x, b.y, b.w, b.h);
    } else if (FURNITURE[it.type] && FURNITURE[it.type].pane) {
      const wx = this.season ? this.wxOf(it) : null;
      drawFurniture(ctx, it, {
        now: t, phase: this.phase,
        backdrop: (x, y, w, hh) => this.drawSky(ctx, it, x, y, w, hh, t),
        outside: wx ? () => { for (const p of wx.parts) this.drawFlake(ctx, p); } : null,
        sill: wx ? (x, y) => { for (const p of wx.pile) this.drawFlake(ctx, { ...p, y: y - p.s * 0.4, kind: p.c === '#FFFFFF' ? 'winter' : 'leaf' }); } : null,
      }, opt);
    } else drawFurniture(ctx, it, t, opt);
    ctx.restore();
  }

  draw(t) {
    if (!this.w || !this.h || !this.scale) return;
    this._sprN = 0; this._sprT0 = performance.now();
    this._els = null; // 칸별 마음 묶음은 한 프레임에 한 번만 (jarEls)
    this.syncContainers();
    const ctx = this.ctx, S = this.scale * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.reveal < 1) return this.drawReveal(t);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    ctx.drawImage(this.bg(), 0, 0);
    ctx.setTransform(S, 0, 0, S, -this.panX * S, -this.oy() * S);
    if (this.hasBld) { this.phase = skyPhase(); this.drawOutside(ctx, t); }
    ctx.save(); roomBoxClip(ctx, this.RW); // 방 상자 안에만 (밤 어둡게 하기, 빛 번짐이 상자 밖으로 나가지 않게)
    this._drawIn(t, ctx);
    ctx.restore();
  }
  _drawIn(t, ctx) {
    const sp = this.src.space(this.src.years()[0]);
    const opt = { texture: sp.texture, dark: wallIsDark(this.room.wall) };
    const order = { rug: 0, wall: 1, hang: 2, floor: 3, object: 4 };
    const vis = this.items.filter(i => !i.hidden && (i.ref ? this.refAlive(i.ref) : true));
    const list = vis.slice().sort((a, b) => (order[this.mountOf(a)] - order[this.mountOf(b)]) || ((a === this.sel) - (b === this.sel)));
    this.phase = skyPhase();
    drawWallTwinkle(ctx, this.room, this.RW, t);
    const night = this.phase === 'night', isC = it => it.type === 'jar' || it.type === 'board';
    // 화면 밖 물건은 건너뜀 (0.9.24: 넓은 방에 물건이 많으면 안 보이는 것까지 매 프레임 그리느라 느렸음)
    const vx0 = this.panX - 40, vx1 = this.panX + this.w / this.scale + 40, vy0 = this.oy() - 40, vy1 = this.oy() + this.h / this.scale + 40;
    const seen = it => { if (it === this.sel || (this.drag && this.drag.it === it)) return true; const b = this.boxOf(it), m = 30 + Math.max(b.w, b.h) * 0.3; return it.x + b.x + b.w + m > vx0 && it.x + b.x - m < vx1 && it.y + b.y + b.h + m > vy0 && it.y + b.y - m < vy1; };
    for (const it of list) if ((!night || !isC(it)) && seen(it)) this.drawItem(ctx, it, t, opt);
    if (night) this.drawNight(ctx, list, t, opt);
    for (const p of this.indoor || []) { ctx.save(); ctx.globalAlpha = p.rest ? Math.min(1, p.life) : 1; this.drawFlake(ctx, p); ctx.restore(); }
    if (this.editing && this.sel && !this.sel.hidden) {
      const it = this.sel, b = this.boxOf(it), r = this.rtOf(it);
      ctx.save(); ctx.translate(it.x, it.y); if (this.mountOf(it) === 'hang') ctx.rotate(r.ang);
      ctx.setLineDash([6, 5]); ctx.lineWidth = 2 / this.scale * 1.2; ctx.strokeStyle = opt.dark ? '#fff' : '#38343a';
      ctx.beginPath(); ctx.roundRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12, 10); ctx.stroke(); ctx.restore();
    }
  }
  // 처음 열리는 장면: 책상이 먼저 쏙 → 바닥 선이 양옆으로 → 벽과 나머지가 칠해짐
  drawReveal(t) {
    const ctx = this.ctx, S = this.scale * this.dpr, r = this.reveal;
    this.phase = skyPhase();
    const ease = x => 1 - Math.pow(1 - x, 3), back = x => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
    const pA = clamp(r / 0.3, 0, 1), pB = clamp((r - 0.25) / 0.35, 0, 1), pC = clamp((r - 0.55) / 0.45, 0, 1);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    if (pC > 0) { ctx.globalAlpha = ease(pC); ctx.drawImage(this.bg(), 0, 0); ctx.globalAlpha = 1; }
    ctx.setTransform(S, 0, 0, S, -this.panX * S, -this.oy() * S);
    const desk = this.items.find(i => i.type === 'desk' && !i.hidden);
    if (pB > 0 && pC < 1) {
      const cx = desk ? desk.x : this.RW / 2, half = (this.RW + 200) * ease(pB);
      ctx.strokeStyle = 'rgba(56,52,58,0.28)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.globalAlpha = 1 - pC; ctx.beginPath(); ctx.moveTo(cx - half, FLOOR_Y); ctx.lineTo(cx + half, FLOOR_Y); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const sp = this.src.space(this.src.years()[0]);
    const opt = { texture: sp.texture, dark: wallIsDark(this.room.wall) };
    const order = { rug: 0, wall: 1, hang: 2, floor: 3, object: 4 };
    const list = this.items.filter(i => !i.hidden && (!i.ref || this.refAlive(i.ref))).sort((a, b) => order[this.mountOf(a)] - order[this.mountOf(b)]);
    for (const it of list) {
      if (it === this.revealTarget) continue; // 병 화면이 작아지며 이 자리에 겹쳐짐
      if (it === desk) {
        if (pA <= 0) continue;
        const k = Math.max(0.01, back(pA));
        ctx.save(); ctx.translate(it.x, it.y); ctx.scale(k, k); ctx.translate(-it.x, -it.y); this.drawItem(ctx, it, t, opt); ctx.restore();
        continue;
      }
      if (pC <= 0) continue;
      ctx.save(); ctx.globalAlpha = ease(pC); this.drawItem(ctx, it, t, opt); ctx.restore();
    }
  }
  refAlive(ref) {
    if (!this.src.hasYear(ref.year)) return false; const sp = this.src.space(ref.year);
    return sp.jars.some(j => j.id === ref.jarId);
  }

  hitTest(x, y) {
    const vis = this.items.filter(i => !i.hidden && (!i.ref || this.refAlive(i.ref))).reverse();
    const order = { rug: 0, wall: 1, hang: 2, floor: 3, object: 4 };
    vis.sort((a, b) => (order[this.mountOf(b)] - order[this.mountOf(a)]) || ((b === this.sel) - (a === this.sel)));
    for (const it of vis) if (this.hitOne(it, x, y)) return it;
    return null;
  }
  hitOne(it, x, y) {
    const b = this.boxOf(it), m = this.mountOf(it);
    let lx = x - it.x, ly = y - it.y;
    if (m === 'hang') { const a = -this.rtOf(it).ang; [lx, ly] = [lx * Math.cos(a) - ly * Math.sin(a), lx * Math.sin(a) + ly * Math.cos(a)]; }
    const pad = it.type === 'jar' || m === 'object' ? 10 : 4;
    return lx >= b.x - pad && lx <= b.x + b.w + pad && ly >= b.y - pad && ly <= b.y + b.h + pad;
  }

  pinchPts() { return [...this.ptrs.values()]; }
  down(e) {
    this.ptrs = this.ptrs || new Map();
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.ptrs.size === 2 && this.reveal >= 1) {
      // 두 번째 손가락: 끌던 것은 내려놓고 확대·축소 시작
      const d = this.drag;
      if (d && d.it && d.moved && this.editing) { const m = this.mountOf(d.it); if (m === 'object') this.dropObject(d.it); this.opts.onChange && this.opts.onChange(); }
      this.drag = null;
      const [a, b] = this.pinchPts(), r = this.cv.getBoundingClientRect();
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.pinch = { d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, z0: this.zoom, wx: (mx - r.left) / this.scale + this.panX, wy: (my - r.top) / this.scale + this.oy() };
      return;
    }
    if (this.reveal < 1 || this.drag || this.pinch) return;
    const p = this.toWorld(e.clientX, e.clientY), hit = this.hitTest(p.x, p.y);
    // 방 꾸미기: 끌어서 옮기는 건 이미 고른 물건만 (0.9.9). 다른 물건은 눌렀다 떼야(톡) 골라짐.
    // 그래서 물건 위에서 시작해 쓸어도 화면이 넘어가고, 지나가다 닿은 물건이 골라지거나 끌려가지 않음
    const it = this.editing ? (this.sel && !this.sel.hidden && this.hitOne(this.sel, p.x, p.y) ? this.sel : null) : hit;
    this.cv.setPointerCapture && this.cv.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, it, tap: hit, px: p.x, py: p.y, ox: it ? it.x - p.x : 0, oy: it ? it.y - p.y : 0, panX: this.panX, panY: this.panY || 0, moved: false, t: performance.now(), lastX: p.x };
    if (this.editing && it) { sfx.grab && sfx.grab(); haptic('grab'); }
  }
  move(e) {
    if (this.ptrs && this.ptrs.has(e.pointerId)) this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.ptrs.size >= 2) {
      const [a, b] = this.pinchPts(), r = this.cv.getBoundingClientRect(), P = this.pinch;
      const raw = P.z0 * Math.hypot(b.x - a.x, b.y - a.y) / P.d0;
      const S = this.stopZ(), z = clamp(this.hasBld && S ? this.detent(raw, P.z0, S) : raw, this.zoomMin() * 0.94, ZOOM_MAX * 1.06);
      const held = this.hasBld && S && z === S && raw !== S;
      if (held && !P.held) haptic('tick');
      P.held = held;
      this.zoom = z; this.scale = this.base * z;
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      // 두 손가락 가운데의 그 자리가 손가락을 따라오게
      this.panX = P.wx - mx / this.scale;
      this.panY = (P.wy - my / this.scale) - this.baseOy();
      this.clampPan();
      return;
    }
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    d.moved = true;
    const p = this.toWorld(e.clientX, e.clientY);
    if (this.editing && d.it) {
      const it = d.it, m = this.mountOf(it), b = this.boxOf(it);
      const nx = clamp(p.x + d.ox, -b.x + 4, this.RW + b.x - 4);
      const vx = nx - it.x; it.x = nx;
      if (m === 'wall' || m === 'hang') it.y = clamp(p.y + d.oy, this.wallTop(it), FLOOR_Y - (m === 'hang' ? b.h + 10 : b.h / 2 + 6));
      else if (m === 'object') { it.y = Math.min(FLOOR_Y, p.y + d.oy); it.parent = null; this.rtOf(it).falling = false; }
      if (m === 'hang') this.rtOf(it).av += vx * 0.9;
      // 가장자리에서 자동으로 옆으로 밀림
      const sx = e.clientX - this.cv.getBoundingClientRect().left;
      d.edge = sx < 36 ? -1 : sx > this.w - 36 ? 1 : 0;
    } else {
      this.panX = d.panX - (e.clientX - d.sx) / this.scale;
      this.panY = d.panY - (e.clientY - d.sy) / this.scale; // 확대했을 때만 위아래로도 움직임 (clampPan이 막음)
      this.clampPan();
    }
  }
  up(e) {
    if (this.ptrs) this.ptrs.delete(e.pointerId);
    if (this.pinch) {
      if (this.ptrs.size < 2) {
        this.pinch = null;
        // 범위를 살짝 넘겨 놓았으면 스르르 제자리로
        let z = clamp(this.zoom, this.zoomMin(), ZOOM_MAX);
        // 건물이 있으면 1배(처음 방)와 건물 사이 어중간한 크기로 남지 않게 가까운 쪽으로 (0.9.17)
        const zm = this.zoomMin(), S = this.stopZ();
        if (this.hasBld && S && z > zm + 1e-3 && z < S - 1e-3) z = (z - zm) < (S - zm) * 0.5 ? zm : S;
        if (z !== this.zoom) this.animZoom(z);
      }
      return;
    }
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    let it = d.it;
    if (!d.moved) {
      if (this.editing) {
        // 톡: 누른 물건을 고름 (고른 물건과 겹친 곳이면 고른 물건 그대로), 빈 곳이면 고르기 해제
        it = d.tap || it;
        if (!it) { this.select(null); return; }
        if (it !== this.sel) { this.select(it); sfx.grab && sfx.grab(); haptic('grab'); }
      }
      if (!it && !this.editing && this.hasBld) { const p = this.toWorld(e.clientX, e.clientY); if (this.hitTopper(p)) this.knockTopper(); return; }
      if (!it) return;
      const r = this.rtOf(it), m = this.mountOf(it);
      if (m === 'hang') r.av += (Math.random() < 0.5 ? -1 : 1) * 2.4; else r.sqv -= 7;
      if (!this.editing && FURNITURE[it.type] && FURNITURE[it.type].pane) this.openWindow(it);
      if (!this.editing && it.ref) this.opts.onOpen && this.opts.onOpen(it);
      if (!this.editing && FURNITURE[it.type] && FURNITURE[it.type].album) this.opts.onAlbum && this.opts.onAlbum(it); // 앨범 펼쳐 보기 (0.9.13)
      return;
    }
    if (this.editing && it) {
      const m = this.mountOf(it);
      if (m === 'object') this.dropObject(it);
      if (m === 'floor') { this.rtOf(it).sqv -= 5; sfx.stick && sfx.stick(); haptic('drop'); }
      this.opts.onChange && this.opts.onChange();
    }
  }

  // PC 마우스 휠: 굴리면 위아래(넓은 방은 옆으로도), Ctrl+휠(노트북 터치패드 두 손가락 확대)은 확대/축소 (0.9.17)
  wheel(e) {
    if (this.reveal < 1) return;
    e.preventDefault();
    if (e.ctrlKey) {
      this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.004), this.zoomMin(), ZOOM_MAX); this.scale = this.base * this.zoom; this.clampPan();
      clearTimeout(this._wt); this._wt = setTimeout(() => { const zm = this.zoomMin(), z = this.zoom, S = this.stopZ(); if (this.hasBld && S && z > zm + 1e-3 && z < S - 1e-3) this.animZoom((z - zm) < (S - zm) * 0.5 ? zm : S); }, 220);
      return;
    }
    this.panY = (this.panY || 0) + e.deltaY / this.scale; this.panX += e.deltaX / this.scale; this.clampPan();
  }
  // 1배(처음 방 크기)에 걸리는 느낌: 지나가려면 손가락을 조금 더 움직여야 함 (0.9.17)
  detent(raw, z0, S = 1) {
    const G = 0.14, r = raw / S;
    if (z0 >= S * 0.999) return S * (r >= 1 ? r : r > 1 - G ? 1 : r / (1 - G));
    return S * (r <= 1 ? r : r < 1 + G ? 1 : r / (1 + G));
  }
  animZoom(to) {
    const from = this.zoom, t0 = performance.now(), r = this.cv.getBoundingClientRect();
    const cx = this.w / 2, cy = this.h / 2, wx = cx / this.scale + this.panX, wy = cy / this.scale + this.oy();
    const stepZ = now => {
      const t = Math.min(1, (now - t0) / 260), e = 1 - Math.pow(1 - t, 3);
      this.zoom = from + (to - from) * e; this.scale = this.base * this.zoom;
      this.panX = wx - cx / this.scale; this.panY = (wy - cy / this.scale) - this.baseOy(); this.clampPan();
      if (t < 1) requestAnimationFrame(stepZ);
    };
    requestAnimationFrame(stepZ);
  }
  select(it) { this.sel = it; this.opts.onSelect && this.opts.onSelect(it); }

  addItem(type, extra = {}) {
    const vw = this.w / this.scale, cx = clamp(this.panX + vw / 2 + (Math.random() - 0.5) * 40, 50, this.RW - 50);
    const it = { id: uid(), type, preset: 0, x: cx, seed: Math.floor(Math.random() * 999), ...extra };
    const m = this.mountOf(it);
    // 바닥 가구는 보이는 화면 안의 빈 바닥에 (없으면 가운데)
    if (m === 'floor') {
      const b = this.boxOf(it), vw = this.w / this.scale, w = b.w + 6;
      const taken = this.items.filter(o => !o.hidden && this.mountOf(o) === 'floor').map(o => { const ob = this.boxOf(o); return [o.x + ob.x, o.x + ob.x + ob.w]; });
      const lo = Math.max(w / 2, this.panX + w / 2), hi = Math.min(this.RW - w / 2, this.panX + vw - w / 2);
      let best = null;
      for (let x = lo; x <= hi; x += 6) if (!taken.some(([a, c]) => x + w / 2 > a && x - w / 2 < c)) { if (best == null || Math.abs(x - cx) < Math.abs(best - cx)) best = x; }
      if (best != null) it.x = best;
    }
    it.y = m === 'object' ? 120 : m === 'hang' ? 150 : m === 'wall' ? 250 : FLOOR_Y;
    this.items.push(it);
    if (m === 'object') this.dropObject(it); else { this.settleAll(false); this.rtOf(it).sqv -= 8; }
    if (m === 'hang') this.rtOf(it).av = 3;
    this.select(it);
    return it;
  }
  removeItem(it) {
    const kids = this.items.filter(o => o.parent === it.id);
    if (it.ref) it.hidden = true; else this.items.splice(this.items.indexOf(it), 1);
    for (const k of kids) { k.parent = null; this.dropObject(k); }
    if (this.sel === it) this.select(null);
  }
  // 크기 단계 바꾸기: 위에 올려 둔 물건은 새 면에 다시 떨어짐
  resizeItem(it, size) {
    it.size = size;
    const b = this.boxOf(it); it.x = clamp(it.x, -b.x + 4, this.RW + b.x - 4);
    for (const k of this.items.filter(o => o.parent === it.id)) { if (k.dx != null) k.x = it.x + k.dx; k.parent = null; k.y -= 2; this.dropObject(k); }
    this.rtOf(it).sqv -= 5; this.bgCache = null;
    this.opts.onChange && this.opts.onChange();
  }
  bringFront(it) { const i = this.items.indexOf(it); if (i >= 0) { this.items.splice(i, 1); this.items.push(it); } }
  refreshDrop(it) { if (this.mountOf(it) === 'object') { it.y -= 30; this.dropObject(it); } }
}
Object.assign(RoomScene.prototype, Outside);
