// 한 사람의 공간(유리병 또는 보드판)을 그리고 움직이는 장면
import { W, H, jarGeom, drawJarBack, drawJarFront, drawJarShadow, drawLid, drawBoard, drawPin, drawTape, boardRect, boardContentW, pointInPoly, jarWater } from '../art/containers.js';
import { getSprite, paperColor } from '../art/sprites.js';
import { elementRadius } from '../art/elements.js';
import { displayKind, boardStick } from '../palette.js';
import { JarSim } from './jarsim.js';
import { Season } from './season.js';
import { getImage } from '../images.js';
import { store, normSpace, selectContainer } from '../store.js';
import { FILL } from '../config.js';
import { JAR_CAP_MUL } from '../palette.js';
import { clamp } from '../util.js';
import { haptic } from '../haptic.js';
import * as sfx from '../audio.js';

const TAP_MOVE = 9, TAP_MS = 380;
// 크기가 멈춘 뒤 새 배율 그림으로 바꿀 때 한 프레임에 새로 그리는 양 (개수, 시간 ms)
const SPR_PER_FRAME = 6, SPR_MS = 4;

export class SpaceScene {
  // opts: { owner, privacy ('all'|'shape'|'jar'), onTap(el, info), onSelect(id), onAchieve(key, data), onChange() }
  constructor(host, opts = {}) {
    this.host = host; this.opts = opts;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'scene-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', opts.owner ? '내 공간. 마음을 누르면 내용이 보여요. 목록, 달력 버튼으로 하나씩 볼 수도 있어요.' : '공간 미리보기. 마음을 누르면 내용이 보여요.');
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.season = new Season();
    this.space = null; this.els = []; this.sim = null; this.mode = null;
    this.edit = false; this.selected = null; this.hidden = null;
    this.board = { offsets: new Map(), scroll: 0 };
    this.t0 = performance.now(); this.last = this.t0;
    this.pointers = new Map();
    this.running = true;
    this.resize = this.resize.bind(this);
    this.ro = new ResizeObserver(() => { if (this.sizeKey() !== this._sizeKey) this.resize(); }); this.ro.observe(host); if (opts.bleed) this.ro.observe(opts.bleed);
    this.bindInput();
    this.resize();
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
    this.visHandler = () => { if (!document.hidden) { this.last = performance.now(); } };
    document.addEventListener('visibilitychange', this.visHandler);
  }

  get privacy() { return this.opts.privacy || 'all'; }
  get owner() { return !!this.opts.owner; }

  // ---------- 데이터 ----------
  setData(space, els, { dropAll = false } = {}) {
    this.space = space;
    this.allEls = els;
    normSpace(space);
    this.els = this.owner ? els : els.filter(e => !e.empty);
    if (this.privacy === 'jar') this.els = [];
    const mode = space.mode;
    // 보드판도 칸마다 따로: 지금 칸에 담긴 마음만
    if (mode === 'board') this.els = this.els.filter(e => e.jarId === space.activeJar);
    const jarKey = mode === 'jar' ? space.jarSkin + ':' + space.activeJar : 'board:' + space.activeJar;
    if (mode !== this.mode || this.jarKey !== jarKey) {
      if (this.sim) { this.sim.destroy(); this.sim = null; }
      this.mode = mode; this.jarKey = jarKey;
      if (mode === 'jar') this.sim = new JarSim(space.jarSkin, this.viewRect());
      this.board.offsets.clear();
      this.season = new Season();
    }
    // 보드판 가로 크기가 바뀌면 화면 맞춤 다시 계산
    const bw = mode === 'board' ? (space.board.w || 1) : 1, bh = mode === 'board' ? (space.board.h || 1) : 1;
    if (this.lastBW !== bw || this.lastBH !== bh) { this.lastBW = bw; this.lastBH = bh; if (this.cw) this.resize(); }
    if (mode === 'jar') {
      const jar = space.jars.find(j => j.id === space.activeJar) || space.jars[space.jars.length - 1];
      const list = this.els.filter(e => e.jarId === jar.id);
      this.sim.sync(list, 'jar', jar.layout || {}, { dropAll });
      this.jar = jar;
    } else {
      this.ensureBoardLayout();
    }
    this.needsAutoSave = this.owner;
  }

  // 보드판: 처음엔 정사각 배열, 새로 생긴 요소는 기존 배치 중앙 하단에 정사각 배열로 추가
  ensureBoardLayout() {
    const sp = this.space, lay = sp.board.layout;
    const missing = this.els.filter(e => !lay[e.id]);
    if (!missing.length) return;
    const rect = boardRect(sp.board.h || 1, sp.board.w || 1);
    // 빈 칸을 위에서부터 차례로 채움. 기본 보드판에 한 판 분량(FILL)이 꼭 맞는 칸 수 (20개면 4칸 × 5줄)
    const base = boardRect(1, sp.board.w || 1);
    const cols = Math.max(1, Math.round(Math.sqrt(FILL * (base.w - 16) / (base.h - 60)))), rowsN = Math.ceil(FILL / cols);
    const cw = (base.w - 16) / cols, ch = (base.h - 60) / rowsN;
    const taken = this.els.filter(e => lay[e.id]).map(e => lay[e.id]);
    for (const e of missing) {
      let spot = null;
      for (let r = 0; !spot && r < 200; r++) for (let c = 0; c < cols; c++) {
        const x = rect.x + 8 + cw * (c + 0.5), y = rect.y + 56 + r * ch;
        if (!taken.some(L => Math.abs(L.x - x) < cw * 0.6 && Math.abs(L.y - y) < ch * 0.6)) { spot = { x, y }; break; }
      }
      const j = e.id.charCodeAt(e.id.length - 1);
      lay[e.id] = { x: spot.x + ((j % 5) - 2) * 3, y: spot.y + ((j % 3) - 1) * 4, a: ((j % 7) - 3) * 0.05 };
      taken.push(lay[e.id]);
      const needH = spot.y + ch / 2 + 30 - rect.y;
      if (needH > rect.h) sp.board.h = Math.min(6, Math.ceil((needH + 100) / H * 10) / 10);
    }
    if (this.owner) store.save();
  }

  setJar(id) { if (!this.space) return; selectContainer(this.space, id); this.setData(this.space, this.allEls || this.els); }

  // ---------- 화면 크기 ----------
  // 칸 크기가 바뀌었는지 (편집 창을 끄는 동안은 매 프레임 바뀜)
  sizeKey() {
    const B = this.opts.bleed;
    return this.host.clientWidth + 'x' + this.host.clientHeight + (B ? '|' + B.clientWidth + 'x' + B.clientHeight : '');
  }
  // noDraw: 매 프레임 그리기 직전에 부를 때. 크기를 바꾼 뒤 그 프레임에서 한 번만 그리게 (0.9.9)
  // 예전: 편집 창을 끄는 동안 프레임마다 한 번 그리고, 크기 바뀜 알림(ResizeObserver)에서 또 한 번 → 두 번씩 그렸음
  resize(noDraw) {
    // 전환 애니메이션 중(transform)에도 실제 크기로 (getBoundingClientRect는 변형된 크기를 줌)
    const r = { width: this.host.clientWidth, height: this.host.clientHeight };
    if (!r.width || !r.height) return;
    this._sizeKey = this.sizeKey();
    const dpr = Math.min(window.devicePixelRatio || 1, 3); // 갤럭시(약 2.8배)·아이폰(3배) 화면에서 뿌옇지 않게
    this.dpr = dpr; this.cw = r.width; this.ch = r.height;
    // bleed: 그림은 화면(바깥 요소) 전체에 그리고, 요소가 움직일 수 있는 범위만 이 칸 안으로.
    // 그래서 칸 가장자리에서 그림이 잘리지 않고, 눈도 화면 맨 위부터 내림
    let off = { l: 0, t: 0, w: r.width, h: r.height };
    const B = this.opts.bleed;
    if (B && B.clientWidth) {
      let x = 0, y = 0, el = this.host;
      while (el && el !== B) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
      if (el === B) off = { l: x, t: y, w: B.clientWidth, h: B.clientHeight };
    }
    this.off = off;
    // 캔버스 크기를 다시 정하면 그림이 지워짐 → 크기가 실제로 바뀔 때만 (편집 창을 끌 때 칸만 바뀌고 캔버스는 그대로라 깜빡이지 않게)
    const nw = Math.round(off.w * dpr), nh = Math.round(off.h * dpr);
    if (this.canvas.width !== nw || this.canvas.height !== nh) { this.canvas.width = nw; this.canvas.height = nh; }
    Object.assign(this.canvas.style, { width: off.w + 'px', height: off.h + 'px', left: -off.l + 'px', top: -off.t + 'px' });
    this.canvas.classList.toggle('bleed', !!B);
    const CW = this.space && this.space.mode === 'board' ? boardContentW(this.space.board.w || 1) : W;
    const sc = Math.min(r.width / CW, r.height / H);
    this.scale = sc;
    this.ox = (r.width - CW * sc) / 2; this.oy = Math.max(0, (r.height - H * sc) / 2);
    // 짧은(가로로 긴) 보드판은 위에 붙지 않고 칸 가운데쯤에
    if (this.space && this.space.mode === 'board') {
      const br = boardRect(this.space.board.h || 1, this.space.board.w || 1);
      const shift = (H - (br.h + 16)) / 2 - (br.y - 8);
      if (shift > 0) this.oy += shift * sc * 0.85;
    }
    this.base = { scale: sc, ox: this.ox, oy: this.oy };
    if (this.sim) this.sim.setBounds(this.viewRect());
    this.zoom = 1;
    // 바로 다시 그림: 다음 프레임까지 빈 화면이 보이지 않게
    if (!noDraw && this.space && !this.destroyed) { try { this.draw(performance.now()); } catch (e) { /* 준비 전 */ } }
  }
  viewRect() {
    return { x0: -this.ox / this.scale, y0: -this.oy / this.scale, x1: (this.cw - this.ox) / this.scale, y1: (this.ch - this.oy) / this.scale };
  }
  // 화면 좌표 ↔ 월드 좌표는 언제나 이 칸(host) 기준 (그림 캔버스가 더 커도)
  hostRect() { return this.host.getBoundingClientRect(); }
  fullRect() { // 그림이 그려지는 전체 영역 (월드 좌표)
    const o = this.off || { l: 0, t: 0, w: this.cw, h: this.ch };
    return { x0: (-o.l - this.ox) / this.scale, y0: (-o.t - this.oy) / this.scale, x1: (o.w - o.l - this.ox) / this.scale, y1: (o.h - o.t - this.oy) / this.scale, px: o.w * o.h };
  }
  toWorld(cx, cy) {
    const r = this.hostRect();
    return { x: (cx - r.left - this.ox) / this.scale, y: (cy - r.top - this.oy) / this.scale + (this.mode === 'board' ? this.board.scroll : 0) };
  }
  toScreen(x, y) {
    const r = this.hostRect();
    return { x: r.left + this.ox + x * this.scale, y: r.top + this.oy + (y - (this.mode === 'board' ? this.board.scroll : 0)) * this.scale };
  }

  // ---------- 입력 ----------
  bindInput() {
    const c = this.host; // 입력은 칸에서 받음 (큰 캔버스는 위아래 버튼을 가리지 않게 눌림을 통과시킴)
    c.addEventListener('pointerdown', e => this.down(e));
    c.addEventListener('pointermove', e => this.move(e));
    c.addEventListener('pointerup', e => this.up(e));
    c.addEventListener('pointercancel', e => this.up(e, true));
    c.addEventListener('contextmenu', e => e.preventDefault());
  }
  hitBoard(x, y) {
    const lay = this.space.board.layout;
    for (let i = this.els.length - 1; i >= 0; i--) {
      const e = this.els[i], L = lay[e.id]; if (!L) continue;
      const r = elementRadius(e) * (e.kind === 'postit' && displayKind(e.kind, 'board') === 'postit' ? 1.0 : 0.95);
      if (Math.abs(x - L.x) < r && Math.abs(y - L.y) < r) return e;
    }
    return null;
  }
  down(e) {
    if (!this.space) return;
    sfx.unlockAudio();
    this.host.setPointerCapture(e.pointerId);
    const p = this.toWorld(e.clientX, e.clientY);
    const info = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t: performance.now(), x: p.x, y: p.y, moved: false, target: null };
    this.pointers.set(e.pointerId, info);
    // 두 손가락: 선택된 보드 요소 회전
    if (this.pointers.size === 2 && this.edit && this.mode === 'board' && this.selected) {
      const [a, b] = [...this.pointers.values()];
      this.rot = { start: Math.atan2(b.sy - a.sy, b.sx - a.sx), base: this.space.board.layout[this.selected].a || 0 };
      return;
    }
    // 두 손가락: 확대/축소 (요소를 잡고 있었다면 놓음). '내 방'이 열린 뒤부터
    if (this.pointers.size === 2 && this.owner && !(store.state.room && store.state.room.unlocked) && !this._pinchHint) { this._pinchHint = true; this.opts.onHint && this.opts.onHint('병을 가득 채우면 두 손가락으로 확대할 수 있어요'); }
    if (this.pointers.size === 2 && store.state.room && store.state.room.unlocked) {
      const [a, b] = [...this.pointers.values()];
      if (a.con) { window.Matter.World.remove(this.sim.world, a.con); a.con = null; }
      if (a.target && a.target.type === 'fish') a.target.it.dragging = false;
      if (a.target && a.target.type === 'lidOff') this.sim.lidGrab(false);
      a.target = null; a.moved = true; b.moved = true;
      const mid = { x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 };
      this.pinch = { d0: Math.hypot(b.sx - a.sx, b.sy - a.sy) || 1, s0: this.scale, ox0: this.ox, oy0: this.oy, mid0: mid };
      return;
    }
    if (this.pointers.size > 1) return;
    if (this.mode === 'jar') {
      // 요소를 먼저 고르고, 없을 때만 뚜껑
      const it = this.sim.bodyAt(p.x, p.y);
      if (it && it.el.id !== this.hidden) info.target = { type: it.body ? 'item' : 'fish', it };
      else if (this.sim.lidHit(p.x, p.y)) info.target = { type: this.sim.lid.state === 'off' ? 'lidOff' : 'lid' };
      else if (this.zoom > 1.02) info.target = { type: 'pan', ox0: this.ox, oy0: this.oy };
    } else {
      const el = this.hitBoard(p.x, p.y);
      if (el) info.target = { type: 'board', el, L0: { ...this.space.board.layout[el.id] } };
      else info.target = { type: 'scroll', s0: this.board.scroll };
    }
  }
  move(e) {
    const info = this.pointers.get(e.pointerId); if (!info) return;
    const p = this.toWorld(e.clientX, e.clientY);
    if (this.rot && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      info.sx2 = e.clientX; info.sy2 = e.clientY;
      const pa = a.id === e.pointerId ? { x: e.clientX, y: e.clientY } : { x: a.cx ?? a.sx, y: a.cy ?? a.sy };
      const pb = b.id === e.pointerId ? { x: e.clientX, y: e.clientY } : { x: b.cx ?? b.sx, y: b.cy ?? b.sy };
      info.cx = e.clientX; info.cy = e.clientY;
      const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
      if (!this.rot.pushed) { this.opts.onBeforeEdit && this.opts.onBeforeEdit(); this.rot.pushed = true; }
      this.space.board.layout[this.selected].a = this.rot.base + (ang - this.rot.start);
      return;
    }
    info.cx = e.clientX; info.cy = e.clientY;
    if (this.pinch && this.pointers.size === 2) { this.pinchMove(); return; }
    const dist = Math.hypot(e.clientX - info.sx, e.clientY - info.sy);
    if (!info.moved && dist > TAP_MOVE) {
      info.moved = true;
      this.startDrag(info, p);
    }
    if (info.moved) this.drag(info, p);
  }
  startDrag(info, p) {
    const t = info.target; if (!t) return;
    if (t.it) this.season.scatter(t.it.el.id); else if (t.el) this.season.scatter(t.el.id); else if (t.type === 'lid') this.season.scatter('__lid');
    if (t.type === 'item' || t.type === 'fish' || t.type === 'board') haptic('grab');
    const { Constraint, World, Sleeping } = window.Matter;
    if (t.type === 'item') {
      if (this.edit && this.opts.onBeforeEdit) this.opts.onBeforeEdit();
      Sleeping.set(t.it.body, false);
      info.con = Constraint.create({ pointA: { x: p.x, y: p.y }, bodyB: t.it.body, pointB: { x: p.x - t.it.body.position.x, y: p.y - t.it.body.position.y }, stiffness: 0.12, damping: 0.1, length: 0 });
      World.add(this.sim.world, info.con);
    } else if (t.type === 'fish') {
      if (this.edit && this.opts.onBeforeEdit) this.opts.onBeforeEdit();
      t.it.dragging = true; info.off = { x: t.it.x - p.x, y: t.it.y - p.y };
    } else if (t.type === 'board') {
      if (this.edit && this.owner) { this.opts.onBeforeEdit && this.opts.onBeforeEdit(); this.select(t.el.id); }
      // 잡은 곳(압정 기준 어디를 잡았는지)에 따라 끌 때 기울어지는 방향이 달라짐
      const L = this.space.board.layout[t.el.id];
      t.grab = { gx: p.x - L.x, gy: p.y - (L.y - elementRadius(t.el) * 0.7), px: p.x, py: p.y };
      if (displayKind(t.el.kind, 'board') === 'postit' || t.el.kind === 'star') sfx.grab();
    } else if (t.type === 'lid') {
      info.lidStart = p;
    } else if (t.type === 'lidOff') {
      const b = this.sim.lidGrab(true); if (!b) return;
      info.con = Constraint.create({ pointA: { x: p.x, y: p.y }, bodyB: b, pointB: { x: p.x - b.position.x, y: p.y - b.position.y }, stiffness: 0.12, damping: 0.1, length: 0 });
      World.add(this.sim.world, info.con);
    }
  }
  drag(info, p) {
    const t = info.target; if (!t) return;
    if ((t.type === 'item' || t.type === 'lidOff') && info.con) {
      let y = p.y;
      // 뚜껑이 닫혀 있으면 요소를 뚜껑 위로 끌어올릴 수 없음
      if (t.type === 'item' && this.sim.lid && this.sim.lid.state === 'on') y = Math.max(y, this.sim.g.opening.y + t.it.r * 0.9);
      info.con.pointA = { x: p.x, y };
    }
    else if (t.type === 'fish') {
      const f = t.it; const nx = p.x + info.off.x, ny = p.y + info.off.y;
      f.vx = (nx - f.x) * 0.5; f.dir = f.vx > 0.3 ? 1 : f.vx < -0.3 ? -1 : f.dir;
      // 물고기는 병 안에서만: 몸 둘레까지 유리 안쪽, 뚜껑이 있으면 뚜껑 아래
      const inner = this.sim.g.inner, rr = f.r * 0.7;
      const top = Math.max(this.sim.g.waterY + 10, this.sim.g.opening ? this.sim.g.opening.y + f.r * 0.9 : -1e9);
      const cy = Math.max(ny, top);
      const ok = (x, y) => pointInPoly(x, y, inner) && pointInPoly(x - rr, y, inner) && pointInPoly(x + rr, y, inner) && pointInPoly(x, y + rr * 0.8, inner);
      if (ok(nx, cy)) { f.x = nx; f.y = cy; }
      else if (ok(f.x, cy)) f.y = cy;
      else if (ok(nx, f.y)) f.x = nx;
    } else if (t.type === 'board') {
      const L = this.space.board.layout[t.el.id];
      const dx = p.x - info.x, dy = p.y - info.y;
      const g = t.grab || { gx: 0, gy: 0, px: p.x, py: p.y };
      const vx = p.x - g.px, vy = p.y - g.py; g.px = p.x; g.py = p.y;
      const r0 = elementRadius(t.el);
      // 회전 힘 = 잡은 위치 × 끄는 방향 (위쪽을 잡고 오른쪽으로 끌면 그쪽으로 기울어짐)
      const torque = clamp((g.gx * vy - g.gy * vx) / (r0 * r0) * 0.9, -0.12, 0.12);
      const o = this.board.offsets.get(t.el.id) || { dx: 0, dy: 0, da: 0, vx: 0, vy: 0, va: 0 };
      if (this.edit && this.owner) {
        const rect = boardRect(this.space.board.h || 1, this.space.board.w || 1);
        L.x = clamp(t.L0.x + dx, rect.x + 10, rect.x + rect.w - 10);
        L.y = clamp(t.L0.y + dy, rect.y + 10, rect.y + rect.h - 10);
        // 끄는 동안만 살짝 기울었다가, 놓으면 제자리로
        o.dx = 0; o.dy = 0; o.da = clamp(o.da * 0.85 + torque * 1.6, -0.4, 0.4); o.held = true;
      } else {
        // 방문자·보기 모드: 압정을 축으로 살짝만 흔들림
        o.dx = clamp(dx * 0.18, -10, 10); o.dy = clamp(dy * 0.18, -10, 10);
        o.da = clamp(o.da * 0.85 + torque * 1.4 + dx * 0.0006, -0.35, 0.35); o.held = true;
      }
      this.board.offsets.set(t.el.id, o);
    } else if (t.type === 'pan') {
      this.ox = t.ox0 + (info.cx - info.sx); this.oy = t.oy0 + (info.cy - info.sy); this.clampPan();
    } else if (t.type === 'scroll') {
      if (this.zoom > 1.02) { t.ox0 = t.ox0 ?? this.ox; this.ox = t.ox0 + (info.cx - info.sx); this.clampPan(); }
      const rect = boardRect(this.space.board.h || 1, this.space.board.w || 1);
      const maxS = Math.max(0, rect.y + rect.h + 40 - (this.ch - this.oy) / this.scale);
      this.board.scroll = clamp(t.s0 - (info.cy - info.sy) / this.scale, 0, maxS);
    } else if (t.type === 'lid') {
      const r = this.sim.lidPull(p.x - info.x, p.y - info.y);
      if (r === 'pop') {
        haptic('pop'); this.opts.onAchieve && this.opts.onAchieve('pop');
        // 빠진 뚜껑을 그대로 손가락이 잡고 있게: 놓을 때까지 끄는 대로 따라옴
        const { Constraint, World } = window.Matter;
        const b = this.sim.lidGrab(true);
        if (b) {
          info.target = { type: 'lidOff' };
          info.con = Constraint.create({ pointA: { x: p.x, y: p.y }, bodyB: b, pointB: { x: p.x - b.position.x, y: p.y - b.position.y }, stiffness: 0.12, damping: 0.1, length: 0 });
          World.add(this.sim.world, info.con);
        } else info.target = null;
      }
    }
  }
  pinchMove() {
    const [a, b] = [...this.pointers.values()];
    const ax = a.cx ?? a.sx, ay = a.cy ?? a.sy, bx = b.cx ?? b.sx, by = b.cy ?? b.sy;
    const pz = this.pinch, r = this.hostRect();
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const sMin = this.base.scale, sMax = this.base.scale * 2.6;
    const sc = clamp(pz.s0 * d / pz.d0, sMin * 0.92, sMax);
    const m0 = { x: pz.mid0.x - r.left, y: pz.mid0.y - r.top }, m = { x: (ax + bx) / 2 - r.left, y: (ay + by) / 2 - r.top };
    const wx = (m0.x - pz.ox0) / pz.s0, wy = (m0.y - pz.oy0) / pz.s0;
    this.scale = sc; this.ox = m.x - wx * sc; this.oy = m.y - wy * sc;
    this.zoom = sc / sMin; this.clampPan();
  }
  clampPan() {
    // 확대한 만큼만 움직일 수 있게 (내용이 화면 밖으로 다 빠지지 않게)
    const b = this.base, sc = this.scale;
    const CW = this.space && this.space.mode === 'board' ? boardContentW(this.space.board.w || 1) : W;
    this.ox = clamp(this.ox, this.cw - b.ox - CW * sc, b.ox);
    this.oy = clamp(this.oy, Math.min(b.oy, this.ch - b.oy - H * sc), Math.max(b.oy, b.oy));
  }
  resetZoom(animate = true) {
    const from = { s: this.scale, x: this.ox, y: this.oy }, to = this.base, t0 = performance.now();
    if (!animate) { this.scale = to.scale; this.ox = to.ox; this.oy = to.oy; this.zoom = 1; return; }
    const step = now => {
      const k = Math.min(1, (now - t0) / 260), e = 1 - Math.pow(1 - k, 3);
      this.scale = from.s + (to.scale - from.s) * e; this.ox = from.x + (to.ox - from.x) * e; this.oy = from.y + (to.oy - from.y) * e;
      if (k < 1) requestAnimationFrame(step); else this.zoom = 1;
    };
    requestAnimationFrame(step);
  }
  up(e, cancel) {
    const info = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) { this.pinch = null; if (this.scale < this.base.scale * 1.06) this.resetZoom(); }
      if (info) info.target = null;
      return;
    }
    if (this.rot) { if (this.pointers.size === 0) { this.rot = null; this.opts.onChange && this.opts.onChange(); } return; }
    if (!info) return;
    const t = info.target;
    const { World } = window.Matter;
    if (info.con) { World.remove(this.sim.world, info.con); info.con = null; }
    if (t && t.type === 'fish') { t.it.dragging = false; t.it.boost = 0.8; }
    if (t && t.type === 'lid') this.sim.lidRelease();
    if (t && t.type === 'lidOff') this.sim.lidGrab(false);
    if (t && t.type === 'board') {
      const o = this.board.offsets.get(t.el.id); if (o) o.held = false;
      if (this.edit && info.moved) this.opts.onChange && this.opts.onChange();
    }
    if (info.moved && this.edit && (t?.type === 'item' || t?.type === 'fish')) this.opts.onChange && this.opts.onChange();
    if (info.moved && !cancel && (t?.type === 'item' || t?.type === 'fish' || t?.type === 'board')) haptic('drop');
    if (cancel || info.moved) return;
    if (performance.now() - info.t > TAP_MS) return;
    // 탭
    let el = null;
    if (t && (t.type === 'item' || t.type === 'fish')) el = t.it.el;
    else if (t && t.type === 'board') el = t.el;
    if (this.edit) { this.select(el ? el.id : null); return; }
    if (el) { this.season.scatter(el.id); this.openTap(el); return; }
    // 빈 곳을 두 번 톡 → 확대 원래대로
    const now = performance.now();
    if (this.zoom > 1.02 && this.lastEmptyTap && now - this.lastEmptyTap < 350) { this.resetZoom(); this.lastEmptyTap = 0; }
    else this.lastEmptyTap = now;
  }

  select(id) { this.selected = id; this.opts.onSelect && this.opts.onSelect(id); }

  // 탭한 요소의 화면 위치·크기·기울기
  elementScreenInfo(el) {
    let x, y, a = 0, kind;
    if (this.mode === 'jar') {
      const it = this.sim.items.get(el.id) || this.sim.fish.get(el.id);
      if (!it) return null;
      if (it.body) { x = it.body.position.x; y = it.body.position.y; a = it.body.angle; } else { x = it.x; y = it.y; a = 0; }
      kind = it.kind;
    } else {
      const L = this.space.board.layout[el.id]; x = L.x; y = L.y; kind = displayKind(el.kind, 'board'); a = (L.a || 0) + (boardStick(kind).rot || 0);
    }
    const s = this.toScreen(x, y);
    const fishFlip = kind === 'fish' && this.mode === 'jar' ? (this.sim.fish.get(el.id).dir > 0 ? -1 : 1) : 1;
    return { x: s.x, y: s.y, r: elementRadius(el) * this.scale, a, kind, flip: fishFlip };
  }
  openTap(el) {
    const info = this.elementScreenInfo(el); if (!info) return;
    this.hidden = el.id;
    if (this.mode === 'jar') {
      const it = this.sim.items.get(el.id);
      if (it) window.Matter.Body.setStatic(it.body, true);
      const f = this.sim.fish.get(el.id); if (f) f.dragging = true;
    }
    this.opts.onTap && this.opts.onTap(el, info, () => this.closeTap(el));
  }
  closeTap(el) {
    if (this.mode === 'jar' && this.sim) {
      const it = this.sim.items.get(el.id);
      if (it) { window.Matter.Body.setStatic(it.body, false); window.Matter.Sleeping.set(it.body, false); }
      const f = this.sim.fish.get(el.id); if (f) f.dragging = false;
    }
    this.hidden = null;
  }

  // ---------- 매 프레임 ----------
  frame(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    // 다른 화면(설정·전체 목록·남의 공간 등)이 위를 덮으면 멈춤: 안 보이는 데서 기울기로 쏟아지지 않게
    if (document.hidden || this.paused || (this.opts.covered && this.opts.covered())) { this.last = now; return; }
    const dt = Math.min(50, now - this.last); this.last = now;
    if (!this.space) return;
    // 칸 크기가 바뀌었으면 여기서 맞추고 이 프레임에 한 번만 그림 (뒤따르는 크기 바뀜 알림은 같은 크기라 건너뜀)
    if (this.cw && this.sizeKey() !== this._sizeKey) this.resize(true);
    if (this.mode === 'jar' && this.sim) {
      this.sim.step(dt, now);
      this.checkSpill();
      // 새로 담긴 요소는 자리 잡은 뒤 자동 저장 (주인만, 편집 중이 아닐 때)
      if (this.owner && !this.edit && this.needsAutoSave && this.sim.settled()) {
        const snap = this.sim.snapshot(); let added = false;
        for (const id of Object.keys(snap)) if (!this.jar.layout[id]) { this.jar.layout[id] = snap[id]; added = true; }
        if (added) store.save();
        this.needsAutoSave = false;
      }
    } else this.stepBoard(dt);
    this.stepSeason(dt);
    // 병 밖으로 쏟아졌거나 뚜껑이 빠졌으면 '다시 담기'를 보여 줌 (가끔만 검사)
    if (this.opts.onMessy && this.mode === 'jar' && this.sim && (this._mt = (this._mt || 0) + dt) > 600) {
      this._mt = 0;
      const l = this.sim.lid, messy = (l && l.state !== 'on') || this.sim.outsideCount().n > 0;
      if (messy !== this._messy) { this._messy = messy; this.opts.onMessy(messy); }
      // 내 잔이 넘치나이다: 뚜껑은 그대로인데 병보다 마음이 많아 넘쳐서 '다시 담기'가 나옴 (보드판을 키워 채운 뒤 병으로 바꾸면)
      const nIn = this.sim.items.size + this.sim.fish.size, cap = FILL * (JAR_CAP_MUL[this.space.jarSkin] || 1);
      if (this.owner && this.opts.onAchieve && !(l && l.state !== 'on') && nIn > cap && (messy || nIn >= cap * 1.5)) this.opts.onAchieve('overflow');
    }
    this.draw(now);
  }

  checkSpill() {
    if (!jarWater(this.space.jarSkin) && !(this.sim.lid && this.sim.lid.state !== 'on')) return;
    const { n, total } = this.sim.outsideCount();
    // 어항을 쏟으면 '대참사', 뚜껑을 딴 병에서 모두 꺼내면 '파괴신'
    if (total >= 3 && n === total && !this.spilled) { this.spilled = true; this.opts.onAchieve && this.opts.onAchieve(jarWater(this.space.jarSkin) ? 'spill' : 'destroyer'); }
  }

  stepBoard(dt) {
    const k = dt / 16.7;
    for (const [id, o] of this.board.offsets) {
      if (o.held) continue;
      // 스프링으로 제자리
      o.vx = (o.vx - o.dx * 0.18) * 0.82; o.vy = (o.vy - o.dy * 0.18) * 0.82; o.va = (o.va - o.da * 0.16) * 0.84;
      o.dx += o.vx * k; o.dy += o.vy * k; o.da += o.va * k;
      if (Math.abs(o.dx) + Math.abs(o.dy) + Math.abs(o.da) + Math.abs(o.vx) < 0.02) this.board.offsets.delete(id);
    }
  }

  seasonTargets() {
    const out = [];
    if (this.mode === 'jar') {
      for (const it of this.sim.items.values()) out.push({ id: it.el.id, x: it.body.position.x, y: it.body.position.y, r: it.r });
      for (const f of this.sim.fish.values()) out.push({ id: f.el.id, x: f.x, y: f.y, r: f.r, fish: true, turned: f.turned });
    } else {
      for (const e of this.els) { const L = this.space.board.layout[e.id]; if (L) { const o = this.board.offsets.get(e.id); out.push({ id: e.id, x: L.x + (o ? o.dx : 0), y: L.y + (o ? o.dy : 0), r: elementRadius(e) }); } }
    }
    return out;
  }
  stepSeason(dt) {
    const v = this.fullRect();
    if (this.mode === 'board') { v.y0 += this.board.scroll; v.y1 += this.board.scroll; }
    let jar = null;
    if (this.mode === 'jar') {
      const l = this.sim.lid;
      jar = { inner: this.sim.g.inner, opening: this.sim.g.opening, lidOn: l ? l.state === 'on' : false,
        lidT: l && l.state === 'on' ? { x: l.x + l.w / 2 + l.dx, y: l.y + l.h / 2 + l.dy, w: l.w, h: l.h, a: l.a } : null };
    }
    this.season.step(dt, v, this.seasonTargets(), jar);
    if (this.mode === 'jar') {
      for (const f of this.sim.fish.values()) {
        if (this.season.kind !== 'summer' && this.season.fishFlakes(f.el.id) >= 5 && !this.fishSnow) { this.fishSnow = true; this.opts.onAchieve && this.opts.onAchieve('fishsnow'); }
      }
    }
  }

  spriteOpts(extra = {}) {
    const sp = this.space;
    return { texture: sp.texture, face: sp.face, label: sp.label, locked: this.privacy === 'shape', ...extra };
  }

  // 크기가 멈춘 뒤 새 배율 그림으로 바꿀 때, 한 프레임에 전부 새로 그리면 그 프레임이 길어져 '툭' 끊김.
  // → 한 프레임에 조금씩만 새로 그리고, 아직 안 된 것은 직전 그림을 늘여서 씀. 다 바뀌면 끝 (0.9.11)
  draw(now) {
    this._sprT0 = performance.now(); this._sprMade = 0; this._sprMiss = false;
    this.drawFrame(now);
    if (this._pxTo != null && !this._sprMiss) { this._pxHold = this._pxTo; this._pxTo = null; }
  }
  // 요소 그림 고르기: 바꾸는 중이면 새 배율 그림이 있으면 그것, 없으면 이번 프레임 몫이 남았을 때만 새로 그림
  sprite(el, kind, px, o) {
    const to = this._pxTo;
    if (to == null) return getSprite(el, kind, px, o);
    const hit = getSprite(el, kind, to, { ...o, peek: true });
    if (hit) return hit;
    if (this.sprBudget()) { this._sprMade++; return getSprite(el, kind, to, o); }
    const old = getSprite(el, kind, px, { ...o, peek: true });
    if (old) { this._sprMiss = true; return old; }
    this._sprMade++; return getSprite(el, kind, to, o);
  }
  sprBudget() { return this._sprMade === 0 || (this._sprMade < SPR_PER_FRAME && performance.now() - this._sprT0 < SPR_MS); }

  drawFrame(now) {
    if (!this.cw || !this.ch || !this.scale) return; // 아직 크기가 없는 화면(숨겨진 칸 등)
    const ctx = this.ctx, dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const O = this.off || { l: 0, t: 0 };
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * (this.ox + O.l), dpr * (this.oy + O.t));
    const sp = this.space;
    // 그림 선명도 배율(px): 편집 창을 끌거나 두 손가락으로 확대하는 동안에는 화면 크기가 매 프레임 바뀌는데,
    // 그때마다 요소 그림(눈 쌓인 별, 물고기 여러 장 등)을 새 배율로 전부 다시 그리면 렉이 걸림.
    // → 크기가 바뀌는 동안은 이미 그려 둔 그림을 늘이고 줄여서 쓰고, 멈춘 뒤에 한 번만 새로 그림 (0.9.8)
    const pxNow = this.scale * dpr;
    if (pxNow !== this._pxLast) { this._pxLast = pxNow; this._pxAt = now; this._pxCalm = 0; } else this._pxCalm = (this._pxCalm || 0) + 1;
    const live = this.pinch || document.body.classList.contains('dock-dragging'); // 손가락으로 끄는 중
    if (this._pxHold == null) this._pxHold = pxNow;
    else if (!live && this._pxCalm >= 3 && now - this._pxAt > 150) { if (pxNow !== this._pxHold) this._pxTo = pxNow; }
    if (this._pxTo != null && (live || this._pxTo !== pxNow)) this._pxTo = null; // 다시 크기가 바뀌기 시작하면 멈춘 뒤에 다시
    const px = this._pxHold;
    const boil = sp.texture === 'line' ? Math.floor(now / 170) % 3 : 0;
    // 화면 밝기는 배경에 따라 정해짐 (bgtheme.js), 정해지기 전엔 다크 모드 설정
    const dark = this.dark ?? store.state.settings.theme === 'dark';
    const bgImg = null; // 배경 이미지는 이제 화면 전체(CSS)에 깔림

    if (this.mode === 'jar') {
      const g = this.sim.g;
      const hasFish = this.sim.fish.size > 0;
      if (bgImg) {
        // 병 뒤 은은한 배경 이미지
        ctx.save(); ctx.globalAlpha = sp.bgImg.op ?? 0.35;
        const v = this.viewRect(); const bw = v.x1 - v.x0, bh = v.y1 - v.y0;
        const s2 = Math.max(bw / bgImg.width, bh / bgImg.height);
        ctx.drawImage(bgImg, v.x0 + (bw - bgImg.width * s2) / 2, v.y0 + (bh - bgImg.height * s2) / 2, bgImg.width * s2, bgImg.height * s2);
        ctx.restore();
      }
      drawJarShadow(ctx, g);
      drawJarBack(ctx, g, sp.texture, { water: jarWater(sp.jarSkin) || hasFish, dark, t: now / 1000 });
      // 요소: 아래쪽부터 그려서 위쪽 요소가 앞에 보이게
      const items = [...this.sim.items.values()].filter(it => this.sim.world.bodies.includes(it.body));
      const inside = [], outside = [];
      for (const it of items) (pointInPoly(it.body.position.x, it.body.position.y, g.inner) ? inside : outside).push(it);
      inside.sort((a, b) => b.body.position.y - a.body.position.y);
      const ys = inside.map(i => i.body.position.y);
      const topY = ys.length ? Math.min(...ys) : 0, span = Math.max(1, g.floor - topY);
      for (const it of inside) {
        const dim = Math.min(2, Math.floor(((it.body.position.y - topY) / span) * 3));
        this.drawItem(ctx, it.el, it.kind, it.body.position.x, it.body.position.y, it.body.angle, px, boil, dim);
      }
      for (const f of this.sim.fish.values()) this.drawFish(ctx, f, px, now);
      if (this.sim.bubbles) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2; for (const b of this.sim.bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.28); ctx.stroke(); } }
      drawJarFront(ctx, g, sp.texture, { dark, variant: boil });
      for (const it of outside) this.drawItem(ctx, it.el, it.kind, it.body.position.x, it.body.position.y, it.body.angle, px, boil, 0);
      const l = this.sim.lid;
      if (l) {
        ctx.save();
        if (l.state === 'on') ctx.translate(l.x + l.w / 2 + l.dx, l.y + l.h / 2 + l.dy), ctx.rotate(l.a);
        else { ctx.translate(l.body.position.x, l.body.position.y); ctx.rotate(l.body.angle); }
        drawLid(ctx, l, sp.texture);
        ctx.restore();
      }
    } else {
      ctx.save(); ctx.translate(0, -this.board.scroll);
      const rect = boardRect(sp.board.h || 1, sp.board.w || 1);
      if (!this.boardLayer(ctx, sp, rect, px, boil)) drawBoard(ctx, sp.boardSkin, rect, sp.texture, { bgImg, bgOp: sp.bgImg ? sp.bgImg.op : 0, variant: boil });
      const lay = sp.board.layout;
      for (const e of this.els) {
        const L = lay[e.id]; if (!L) continue;
        const kind = displayKind(e.kind, 'board'), st = boardStick(kind);
        const o = this.board.offsets.get(e.id);
        const pinY = L.y - elementRadius(e) * st.pin;
        ctx.save();
        // 압정을 축으로 흔들림
        ctx.translate(L.x + (o ? o.dx * 0.3 : 0), pinY + (o ? o.dy * 0.3 : 0));
        ctx.rotate((L.a || 0) + (o ? o.da : 0));
        ctx.translate(0, L.y - pinY);
        if (e.id !== this.hidden) {
          ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.translate(2, 3);
          ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(0, 0, elementRadius(e) * 0.8, 0, 6.28); ctx.fill(); ctx.restore();
          this.drawItem(ctx, e, kind, 0, 0, st.rot || 0, px, boil, 0, st.xeyes);
          ctx.translate(0, -(L.y - pinY));
          if (st.tape) drawTape(ctx, elementRadius(e) * (kind === 'postit' ? 1.1 : 0.9)); else drawPin(ctx, sp.boardSkin, '#F7848E', sp.texture);
        }
        ctx.restore();
        if (this.edit && this.selected === e.id) this.drawSelect(ctx, L.x, L.y, elementRadius(e) * 1.15, now);
      }
      this.season.draw(ctx);
      ctx.restore();
      return;
    }
    this.season.draw(ctx);
    if (this.edit && this.selected && this.mode === 'jar') {
      const it = this.sim.items.get(this.selected) || this.sim.fish.get(this.selected);
      if (it) this.drawSelect(ctx, it.body ? it.body.position.x : it.x, it.body ? it.body.position.y : it.y, it.r * 1.15, now);
    }
  }

  // 보드판 바탕(테두리, 코르크 점무늬 등)은 매번 똑같으니 한 번 그려 두고 재사용.
  // 코르크 점무늬만 수천 개라 매 프레임 그리면 폰에서 렉의 대부분을 차지했음 (0.9.6)
  // 너무 크게 확대해서 그림이 지나치게 커지면 예전처럼 직접 그림 (false)
  boardLayer(ctx, sp, rect, px, variant) {
    const pad = 16;
    let c = null;
    // 크기가 멈춘 뒤 바꾸는 중: 새 배율 바탕이 없으면 이번 프레임에 이것만 새로 그리고(요소 그림은 다음 프레임부터),
    // 이미 다른 걸 새로 그린 프레임이면 직전 바탕을 늘여서 씀 (0.9.11)
    if (this._pxTo != null) {
      c = this.boardCanvas(sp, rect, this._pxTo, variant, true);
      if (c === null) {
        if (this._sprMade === 0) { c = this.boardCanvas(sp, rect, this._pxTo, variant); this._sprMade = SPR_PER_FRAME; }
        else { c = this.boardCanvas(sp, rect, px, variant, true); if (c) this._sprMiss = true; else c = this.boardCanvas(sp, rect, this._pxTo, variant); }
      }
    } else c = this.boardCanvas(sp, rect, px, variant);
    if (!c) return false;
    ctx.drawImage(c, rect.x - pad, rect.y - pad, c.width / c.q, c.height / c.q);
    return true;
  }
  // 바탕 그림 (peek: 이미 있는 것만, 없으면 null). 너무 크면 false
  boardCanvas(sp, rect, px, variant, peek) {
    const pad = 16, q = Math.ceil(px * 4) / 4; // 요소 그림과 같은 방식: 0.25 단위로 올림해서 뿌옇지 않게
    const cw = Math.ceil((rect.w + pad * 2) * q), ch = Math.ceil((rect.h + pad * 2) * q);
    if (cw * ch > 12e6) return false;
    const key = [sp.boardSkin, rect.x, rect.y, rect.w, rect.h, sp.texture, variant, q].join('|');
    const cache = this.boardCache || (this.boardCache = new Map());
    let c = cache.get(key);
    if (c) { cache.delete(key); cache.set(key, c); return c; } // 최근에 쓴 것은 뒤로 (바꾸는 동안 옛 바탕이 먼저 지워지지 않게)
    if (peek) return null;
    if (cache.size >= 4) cache.delete(cache.keys().next().value);
    c = document.createElement('canvas'); c.width = cw; c.height = ch; c.q = q;
    const x = c.getContext('2d');
    x.scale(q, q); x.translate(pad - rect.x, pad - rect.y);
    drawBoard(x, sp.boardSkin, rect, sp.texture, { variant });
    cache.set(key, c);
    return c;
  }

  drawSelect(ctx, x, y, r, now) {
    ctx.save(); ctx.strokeStyle = '#4B6BFB'; ctx.lineWidth = 2.2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -now / 40;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 6.28); ctx.stroke(); ctx.restore();
  }

  drawItem(ctx, el, kind, x, y, a, px, boil, dim, xeyes) {
    if (el.id === this.hidden) return;
    const spr = this.sprite(el, kind, px, this.spriteOpts({ variant: boil, dim, xeyes }));
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    if (el.empty) ctx.globalAlpha = 0.42;
    const s = spr.ext * 2;
    ctx.drawImage(spr, -spr.ext, -spr.ext, s, s);
    ctx.restore();
  }
  drawFish(ctx, f, px, now) {
    if (f.el.id === this.hidden) return;
    const frame = Math.floor((now / 140 + f.phase) % 4);
    // 그림은 왼쪽을 봄 → 오른쪽으로 갈 때는 뒤집힌 그림 (글씨는 그대로)
    const spr = this.sprite(f.el, 'fish', px, this.spriteOpts({ variant: frame, flip: f.dir > 0 }));
    ctx.save(); ctx.translate(f.x, f.y + Math.sin(now / 500 + f.phase) * 1.5);
    ctx.rotate(clamp(f.vy * 0.25, -0.3, 0.3) * (f.dir > 0 ? 1 : -1));
    if (f.el.empty) ctx.globalAlpha = 0.42;
    ctx.drawImage(spr, -spr.ext, -spr.ext, spr.ext * 2, spr.ext * 2);
    ctx.restore();
  }

  // 편집 저장용 현재 배치
  // 다시 담기: 뚜껑을 닫고 모든 마음을 병 안으로 다시 떨어뜨림
  gatherBack() {
    if (this.mode !== 'jar' || !this.space) return;
    if (this.jar) this.jar.layout = {};
    this.mode = null; this._messy = false; this.spilled = false;
    this.setData(this.space, this.allEls || this.els, { dropAll: true });
    this.needsAutoSave = this.owner;
    this.opts.onMessy && this.opts.onMessy(false);
  }
  layoutSnapshot() { return this.mode === 'jar' && this.sim ? this.sim.snapshot() : null; }

  destroy() {
    this.running = false; this.boardCache = null; cancelAnimationFrame(this.raf); this.ro.disconnect();
    document.removeEventListener('visibilitychange', this.visHandler);
    if (this.sim) this.sim.destroy();
    this.canvas.remove();
  }
}
