// 한 사람의 공간(유리병 또는 보드판)을 그리고 움직이는 장면
import { W, H, jarGeom, drawJarBack, drawJarFront, drawJarShadow, drawLid, drawBoard, drawPin, drawTape, boardRect, pointInPoly } from '../art/containers.js';
import { getSprite, paperColor } from '../art/sprites.js';
import { elementRadius } from '../art/elements.js';
import { displayKind } from '../palette.js';
import { JarSim } from './jarsim.js';
import { Season } from './season.js';
import { getImage } from '../images.js';
import { store } from '../store.js';
import { clamp, vibrate } from '../util.js';
import * as sfx from '../audio.js';

const TAP_MOVE = 9, TAP_MS = 380;

export class SpaceScene {
  // opts: { owner, privacy ('all'|'shape'|'jar'), onTap(el, info), onSelect(id), onAchieve(key, data), onChange() }
  constructor(host, opts = {}) {
    this.host = host; this.opts = opts;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'scene-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', opts.owner ? '내 공간. 요소를 누르면 내용이 보여요. 목록·달력 버튼으로 하나씩 볼 수도 있어요.' : '공간 미리보기. 요소를 누르면 내용이 보여요.');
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
    this.ro = new ResizeObserver(this.resize); this.ro.observe(host);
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
    this.els = this.owner ? els : els.filter(e => !e.empty);
    if (this.privacy === 'jar') this.els = [];
    const mode = space.mode;
    const jarKey = mode === 'jar' ? space.jarSkin + ':' + space.activeJar : 'board';
    if (mode !== this.mode || this.jarKey !== jarKey) {
      if (this.sim) { this.sim.destroy(); this.sim = null; }
      this.mode = mode; this.jarKey = jarKey;
      if (mode === 'jar') this.sim = new JarSim(space.jarSkin, this.viewRect());
      this.board.offsets.clear();
      this.season = new Season();
    }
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
    const rect = boardRect(sp.board.h || 1);
    const placed = this.els.filter(e => lay[e.id]);
    const cell = 70;
    const cols = Math.max(1, Math.min(Math.floor((rect.w - 20) / cell), Math.ceil(Math.sqrt(missing.length))));
    const rows = Math.ceil(missing.length / cols);
    let startY;
    if (!placed.length) startY = rect.y + 46;
    else startY = Math.max(...placed.map(e => lay[e.id].y)) + cell;
    const needH = startY + rows * cell - rect.y + 40;
    if (needH > rect.h) {
      sp.board.h = Math.min(6, Math.ceil((needH + 100) / H * 10) / 10 + 0.1);
    }
    const blockW = cols * cell;
    const x0 = W / 2 - blockW / 2 + cell / 2;
    missing.forEach((e, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      lay[e.id] = { x: x0 + c * cell, y: startY + r * cell, a: ((e.id.charCodeAt(e.id.length - 1) % 7) - 3) * 0.04 };
    });
    if (this.owner) store.save();
  }

  setJar(id) { if (!this.space) return; this.space.activeJar = id; this.setData(this.space, this.allEls || this.els); }

  // ---------- 화면 크기 ----------
  resize() {
    const r = this.host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.dpr = dpr; this.cw = r.width; this.ch = r.height;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.canvas.style.width = r.width + 'px'; this.canvas.style.height = r.height + 'px';
    const sc = Math.min(r.width / W, r.height / H);
    this.scale = sc;
    this.ox = (r.width - W * sc) / 2; this.oy = Math.max(0, (r.height - H * sc) / 2);
    if (this.sim) this.sim.setBounds(this.viewRect());
  }
  viewRect() {
    return { x0: -this.ox / this.scale, y0: -this.oy / this.scale, x1: (this.cw - this.ox) / this.scale, y1: (this.ch - this.oy) / this.scale };
  }
  toWorld(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (cx - r.left - this.ox) / this.scale, y: (cy - r.top - this.oy) / this.scale + (this.mode === 'board' ? this.board.scroll : 0) };
  }
  toScreen(x, y) {
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + this.ox + x * this.scale, y: r.top + this.oy + (y - (this.mode === 'board' ? this.board.scroll : 0)) * this.scale };
  }

  // ---------- 입력 ----------
  bindInput() {
    const c = this.canvas;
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
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.toWorld(e.clientX, e.clientY);
    const info = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t: performance.now(), x: p.x, y: p.y, moved: false, target: null };
    this.pointers.set(e.pointerId, info);
    // 두 손가락: 선택된 보드 요소 회전
    if (this.pointers.size === 2 && this.edit && this.mode === 'board' && this.selected) {
      const [a, b] = [...this.pointers.values()];
      this.rot = { start: Math.atan2(b.sy - a.sy, b.sx - a.sx), base: this.space.board.layout[this.selected].a || 0 };
      return;
    }
    if (this.pointers.size > 1) return;
    if (this.mode === 'jar') {
      if (this.sim.lidHit(p.x, p.y)) { info.target = { type: 'lid' }; return; }
      const it = this.sim.bodyAt(p.x, p.y);
      if (it && it.el.id !== this.hidden) info.target = { type: it.body ? 'item' : 'fish', it };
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
    const dist = Math.hypot(e.clientX - info.sx, e.clientY - info.sy);
    if (!info.moved && dist > TAP_MOVE) {
      info.moved = true;
      this.startDrag(info, p);
    }
    if (info.moved) this.drag(info, p);
  }
  startDrag(info, p) {
    const t = info.target; if (!t) return;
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
    } else if (t.type === 'lid') {
      info.lidStart = p;
    }
  }
  drag(info, p) {
    const t = info.target; if (!t) return;
    if (t.type === 'item' && info.con) { info.con.pointA = { x: p.x, y: p.y }; }
    else if (t.type === 'fish') {
      const f = t.it; const nx = p.x + info.off.x, ny = p.y + info.off.y;
      f.vx = (nx - f.x) * 0.5; f.dir = f.vx > 0.3 ? 1 : f.vx < -0.3 ? -1 : f.dir;
      if (pointInPoly(nx, ny, this.sim.g.inner)) { f.x = nx; f.y = Math.max(ny, this.sim.g.waterY + 10); }
    } else if (t.type === 'board') {
      const L = this.space.board.layout[t.el.id];
      const dx = p.x - info.x, dy = p.y - info.y;
      if (this.edit && this.owner) {
        const rect = boardRect(this.space.board.h || 1);
        L.x = clamp(t.L0.x + dx, rect.x + 10, rect.x + rect.w - 10);
        L.y = clamp(t.L0.y + dy, rect.y + 10, rect.y + rect.h - 10);
      } else {
        // 방문자·보기 모드: 압정을 축으로 살짝만 흔들림
        const o = this.board.offsets.get(t.el.id) || { dx: 0, dy: 0, da: 0, vx: 0, vy: 0, va: 0 };
        o.dx = clamp(dx * 0.18, -10, 10); o.dy = clamp(dy * 0.18, -10, 10); o.da = clamp(dx * 0.004, -0.35, 0.35); o.held = true;
        this.board.offsets.set(t.el.id, o);
      }
    } else if (t.type === 'scroll') {
      const rect = boardRect(this.space.board.h || 1);
      const maxS = Math.max(0, rect.y + rect.h + 40 - (this.ch - this.oy) / this.scale);
      this.board.scroll = clamp(t.s0 - (info.cy - info.sy) / this.scale, 0, maxS);
    } else if (t.type === 'lid') {
      const r = this.sim.lidPull(p.x - info.x, p.y - info.y);
      if (r === 'pop') { info.target = null; vibrate(25); this.opts.onAchieve && this.opts.onAchieve('pop'); }
    }
  }
  up(e, cancel) {
    const info = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.rot) { if (this.pointers.size === 0) { this.rot = null; this.opts.onChange && this.opts.onChange(); } return; }
    if (!info) return;
    const t = info.target;
    const { World } = window.Matter;
    if (info.con) { World.remove(this.sim.world, info.con); info.con = null; }
    if (t && t.type === 'fish') { t.it.dragging = false; t.it.boost = 0.8; }
    if (t && t.type === 'lid') this.sim.lidRelease();
    if (t && t.type === 'board') {
      const o = this.board.offsets.get(t.el.id); if (o) o.held = false;
      if (this.edit && info.moved) this.opts.onChange && this.opts.onChange();
    }
    if (info.moved && this.edit && (t?.type === 'item' || t?.type === 'fish')) this.opts.onChange && this.opts.onChange();
    if (cancel || info.moved) return;
    if (performance.now() - info.t > TAP_MS) return;
    // 탭
    let el = null;
    if (t && (t.type === 'item' || t.type === 'fish')) el = t.it.el;
    else if (t && t.type === 'board') el = t.el;
    if (this.edit) { this.select(el ? el.id : null); return; }
    if (el) this.openTap(el);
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
      const L = this.space.board.layout[el.id]; x = L.x; y = L.y; a = L.a || 0; kind = displayKind(el.kind, 'board');
    }
    const s = this.toScreen(x, y);
    const fishFlip = kind === 'fish' ? (this.sim.fish.get(el.id).dir > 0 ? -1 : 1) : 1;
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
    if (document.hidden) return;
    const dt = Math.min(50, now - this.last); this.last = now;
    if (!this.space) return;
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
    this.draw(now);
  }

  checkSpill() {
    if (this.space.jarSkin !== 'bowl' && !(this.sim.lid && this.sim.lid.state !== 'on')) return;
    const { n, total } = this.sim.outsideCount();
    if (total >= 3 && n === total && !this.spilled) { this.spilled = true; this.opts.onAchieve && this.opts.onAchieve('spill'); }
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
      for (const it of this.sim.items.values()) out.push({ id: it.el.id, x: it.body.position.x, y: it.body.position.y, r: it.r, a: it.body.angle });
      for (const f of this.sim.fish.values()) out.push({ id: f.el.id, x: f.x, y: f.y, r: f.r, a: 0, fish: true, dir: f.dir, turned: f.turned, vx: f.vx });
    } else {
      for (const e of this.els) { const L = this.space.board.layout[e.id]; if (L) out.push({ id: e.id, x: L.x, y: L.y, r: elementRadius(e), a: L.a || 0 }); }
    }
    return out;
  }
  stepSeason(dt) {
    const v = this.viewRect();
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
        if (this.season.fishFlakes(f.el.id) >= 5 && !this.fishSnow) { this.fishSnow = true; this.opts.onAchieve && this.opts.onAchieve('fishsnow'); }
      }
    }
  }

  spriteOpts(extra = {}) {
    const sp = this.space;
    return { texture: sp.texture, face: sp.face, locked: this.privacy === 'shape', ...extra };
  }

  draw(now) {
    const ctx = this.ctx, dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * this.ox, dpr * this.oy);
    const sp = this.space;
    const px = this.scale * dpr;
    const boil = sp.texture === 'line' ? Math.floor(now / 170) % 3 : 0;
    const dark = store.state.settings.theme === 'dark';
    const bgImg = sp.bgImg ? getImage(sp.bgImg.id) : null;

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
      drawJarBack(ctx, g, sp.texture, { water: sp.jarSkin === 'bowl' || hasFish, dark, t: now / 1000 });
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
      const rect = boardRect(sp.board.h || 1);
      drawBoard(ctx, sp.boardSkin, rect, sp.texture, { bgImg, bgOp: sp.bgImg ? sp.bgImg.op : 0, variant: boil });
      const lay = sp.board.layout;
      for (const e of this.els) {
        const L = lay[e.id]; if (!L) continue;
        const kind = displayKind(e.kind, 'board');
        const o = this.board.offsets.get(e.id);
        const pinY = L.y - elementRadius(e) * (kind === 'postit' ? 0.85 : 0.55);
        ctx.save();
        // 압정을 축으로 흔들림
        ctx.translate(L.x + (o ? o.dx * 0.3 : 0), pinY + (o ? o.dy * 0.3 : 0));
        ctx.rotate((L.a || 0) + (o ? o.da : 0));
        ctx.translate(0, L.y - pinY);
        if (e.id !== this.hidden) {
          ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.translate(2, 3);
          ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(0, 0, elementRadius(e) * 0.8, 0, 6.28); ctx.fill(); ctx.restore();
          this.drawItem(ctx, e, kind, 0, 0, 0, px, boil, 0);
          ctx.translate(0, -(L.y - pinY));
          if (kind === 'postit') drawTape(ctx, elementRadius(e) * 1.1); else drawPin(ctx, sp.boardSkin, '#F7848E', sp.texture);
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

  drawSelect(ctx, x, y, r, now) {
    ctx.save(); ctx.strokeStyle = '#4B6BFB'; ctx.lineWidth = 2.2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -now / 40;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 6.28); ctx.stroke(); ctx.restore();
  }

  drawItem(ctx, el, kind, x, y, a, px, boil, dim) {
    if (el.id === this.hidden) return;
    const spr = getSprite(el, kind, px, this.spriteOpts({ variant: boil, dim }));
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
    const spr = getSprite(f.el, 'fish', px, this.spriteOpts({ variant: frame, flip: f.dir > 0 }));
    ctx.save(); ctx.translate(f.x, f.y + Math.sin(now / 500 + f.phase) * 1.5);
    ctx.rotate(clamp(f.vy * 0.25, -0.3, 0.3) * (f.dir > 0 ? 1 : -1));
    if (f.el.empty) ctx.globalAlpha = 0.42;
    ctx.drawImage(spr, -spr.ext, -spr.ext, spr.ext * 2, spr.ext * 2);
    ctx.restore();
  }

  // 편집 저장용 현재 배치
  layoutSnapshot() { return this.mode === 'jar' && this.sim ? this.sim.snapshot() : null; }

  destroy() {
    this.running = false; cancelAnimationFrame(this.raf); this.ro.disconnect();
    document.removeEventListener('visibilitychange', this.visHandler);
    if (this.sim) this.sim.destroy();
    this.canvas.remove();
  }
}
