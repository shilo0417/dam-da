// 유리병 물리: 구슬·사탕은 묵직하게, 종이 별은 가볍게 쌓임. 물고기는 따로 헤엄.
import { jarGeom, pointInPoly, W, H } from '../art/containers.js';
import { elementRadius } from '../art/elements.js';
import { displayKind } from '../palette.js';
import { gravity, tilt } from '../tilt.js';
import * as sfx from '../audio.js';
import { rng } from '../util.js';

const M = () => window.Matter;

const MAT = {
  marble: { density: 0.004, restitution: 0.28, friction: 0.05, frictionAir: 0.008, k: 0.68 },
  candy: { density: 0.003, restitution: 0.18, friction: 0.12, frictionAir: 0.012, k: 0.66 },
  star: { density: 0.0009, restitution: 0.08, friction: 0.3, frictionAir: 0.045, k: 0.7 },
};

import { BASE_R } from '../config.js';

export class JarSim {
  constructor(skin, view) {
    const { Engine, World, Bodies, Body, Events, Composite } = M();
    this.g = jarGeom(skin);
    this.engine = Engine.create({ enableSleeping: true });
    this.engine.gravity.scale = 0.0012;
    this.world = this.engine.world;
    this.items = new Map(); // id -> {el, body, kind, r}
    this.fish = new Map();  // id -> fish state
    this.view = view; // {x0,y0,x1,y1} 보이는 월드 영역
    this.lid = this.g.lid ? { ...this.g.lid, state: 'on', dx: 0, dy: 0, a: 0, body: null, pull: null } : null;
    this.spawnQueue = [];
    this.lastSpawn = 0;
    this.time = 0;
    // 안쪽 벽
    const pts = this.g.inner, T = 24; // 두꺼운 벽: 한꺼번에 여러 개가 생겨 서로 밀어낼 때 유리를 뚫고 나가지 않게
    this.walls = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1); if (len < 0.5) continue;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      // 경로가 시계 반대(왼쪽→아래→오른쪽) 방향이라 바깥쪽 법선 = (dy, -dx)... 중심에서 멀어지는 쪽으로 보정
      let nx = Math.sin(ang), ny = -Math.cos(ang);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const [cx, cy] = this.g.center;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
      // 벽을 안쪽으로 조금 당김: 요소 그림이 물리 반지름보다 커서 유리 밖으로 삐져나오지 않게
      const IN = BASE_R * 0.24;
      const b = Bodies.rectangle(mx + nx * (T / 2 - IN), my + ny * (T / 2 - IN), len + 6, T, { isStatic: true, angle: ang, friction: 0.2, restitution: 0.2, label: 'glass', collisionFilter: { group: 0, category: 0x0002, mask: 0xFFFFFFFF } });
      this.walls.push(b);
    }
    World.add(this.world, this.walls);
    // 뚜껑 막이
    if (this.lid) {
      const o = this.g.opening;
      this.lidWall = Bodies.rectangle((o.x1 + o.x2) / 2, o.y - 8, o.x2 - o.x1 + 20, 16, { isStatic: true, label: 'lid' });
      World.add(this.world, this.lidWall);
    }
    this.setBounds(view);
    Events.on(this.engine, 'collisionStart', ev => this.onCollide(ev));
  }

  setBounds(view) {
    const { World, Bodies } = M();
    if (this.bounds) World.remove(this.world, this.bounds);
    this.view = view;
    const T = 60, { x0, y0, x1, y1 } = view;
    const floorY = Math.max(y1, this.g.floor + 30);
    this.bounds = [
      Bodies.rectangle((x0 + x1) / 2, floorY + T / 2, x1 - x0 + 400, T, { isStatic: true, label: 'floor' }),
      Bodies.rectangle(x0 - T / 2, (y0 + floorY) / 2, T, floorY - y0 + 2000, { isStatic: true, label: 'side' }),
      Bodies.rectangle(x1 + T / 2, (y0 + floorY) / 2, T, floorY - y0 + 2000, { isStatic: true, label: 'side' }),
      Bodies.rectangle((x0 + x1) / 2, y0 - T / 2, x1 - x0 + 400, T, { isStatic: true, label: 'ceiling' }),
    ];
    World.add(this.world, this.bounds);
  }

  // 요소 목록을 맞춤 (layout: 저장된 위치)
  sync(els, mode, layout, opts = {}) {
    const { World, Bodies, Body } = M();
    const ids = new Set(els.map(e => e.id));
    for (const [id, it] of this.items) if (!ids.has(id)) { World.remove(this.world, it.body); this.items.delete(id); }
    for (const id of [...this.fish.keys()]) if (!ids.has(id)) this.fish.delete(id);
    for (const el of els) {
      const kind = displayKind(el.kind, 'jar');
      const r = elementRadius(el);
      const ex = this.items.get(el.id) || this.fish.get(el.id);
      if (ex && ex.kind === kind && ex.r === r) { ex.el = el; continue; }
      if (ex) { if (ex.body) World.remove(this.world, ex.body); this.items.delete(el.id); this.fish.delete(el.id); }
      const L = layout[el.id];
      if (kind === 'fish') {
        const R = rng(el.id);
        const p = L && pointInPoly(L.x, L.y, this.g.inner) ? [L.x, L.y] : this.randomInside(R, r);
        this.fish.set(el.id, { el, kind, r, x: p[0], y: p[1], vx: (R() - 0.5) * 0.6, vy: (R() - 0.5) * 0.2, dir: R() > 0.5 ? 1 : -1, phase: R() * 6, target: null, flakes: [] });
        continue;
      }
      const m = MAT[kind];
      const body = Bodies.circle(0, 0, r * m.k, { density: m.density, restitution: m.restitution, friction: m.friction, frictionAir: m.frictionAir, label: 'el', sleepThreshold: 40 });
      body.elId = el.id;
      const it = { el, body, kind, r, flakes: [] };
      if (L && !opts.dropAll && pointInPoly(L.x, L.y, this.g.inner)) {
        Body.setPosition(body, { x: L.x, y: L.y }); Body.setAngle(body, L.a || 0);
        World.add(this.world, body);
      } else {
        this.spawnQueue.push(it);
      }
      this.items.set(el.id, it);
    }
  }

  randomInside(R, r) {
    const pts = this.g.inner;
    for (let i = 0; i < 80; i++) {
      const x = 40 + R() * (W - 80), y = this.g.waterY + 20 + R() * (this.g.floor - this.g.waterY - 40);
      if (pointInPoly(x, y, pts) && pointInPoly(x - r, y, pts) && pointInPoly(x + r, y, pts)) return [x, y];
    }
    return [...this.g.center];
  }

  spawn(now) {
    if (!this.spawnQueue.length || now - this.lastSpawn < 110) return;
    const { World, Body } = M();
    const it = this.spawnQueue.shift();
    const o = this.g.opening;
    let x = (o.x1 + o.x2) / 2 + (Math.random() - 0.5) * (o.x2 - o.x1) * 0.3;
    const lidOn = this.lid && this.lid.state === 'on';
    // 뚜껑이 닫혀 있거나 목이 좁은 병이면 병 안쪽 위에서 떨어뜨림
    const y = this.g.spawnY ? (lidOn || this.g.skin === 'cork' ? this.g.spawnY : o.y - 30) : o.y - 30;
    if (this.g.skin === 'cork') x = 180 + (Math.random() - 0.5) * 80;
    Body.setPosition(it.body, { x, y });
    Body.setVelocity(it.body, { x: (Math.random() - 0.5) * 1.2, y: 1 });
    Body.setAngle(it.body, Math.random() * 6.28);
    World.add(this.world, it.body);
    this.lastSpawn = now;
  }

  onCollide(ev) {
    for (const p of ev.pairs) {
      const a = p.bodyA, b = p.bodyB;
      const el = a.label === 'el' ? a : b.label === 'el' ? b : null;
      if (!el) continue;
      const other = el === a ? b : a;
      const v = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
      const it = this.items.get(el.elId); if (!it) continue;
      sfx.hit(it.kind, Math.min(1, v / 9), it.r / 25, other.label === 'glass');
    }
  }

  // 뚜껑 당기기: 조금씩 버티다가 일정 거리를 넘으면 뽕
  lidHit(x, y) {
    const l = this.lid; if (!l || l.state === 'gone') return false;
    if (l.state === 'off') return M().Query.point([l.body], { x, y }).length > 0 || M().Vertices.contains(l.body.vertices, { x, y });
    const cx = l.x + l.w / 2, cy = l.y + l.h / 2;
    return x > l.x - 14 && x < l.x + l.w + 14 && y > l.y - 18 && y < l.y + l.h + 10;
  }
  lidPull(dx, dy) {
    const l = this.lid; if (!l || l.state !== 'on') return null;
    const d = Math.hypot(dx, dy);
    const resist = 1 - Math.exp(-d / 220);
    const k = (resist * 12) / (d || 1);
    l.dx = dx * k; l.dy = Math.min(dy * k, 2); l.a = (dx / 400) * 0.25 + Math.sin(performance.now() / 40) * 0.015 * resist;
    if (d > 130 && dy < 40) { this.popLid(dx, dy); return 'pop'; }
    return null;
  }
  // 빠진 뚜껑 잡기: 잡고 있는 동안은 유리를 통과해서 병 밖으로 꺼낼 수 있음
  lidGrab(on) {
    const l = this.lid; if (!l || l.state !== 'off') return null;
    l.body.collisionFilter = on ? { group: 0, category: 0x0004, mask: 0x0001 } : { group: 0, category: 0x0001, mask: 0xFFFFFFFF };
    M().Sleeping.set(l.body, false);
    return l.body;
  }
  lidRelease() { const l = this.lid; if (l && l.state === 'on') { l.dx = 0; l.dy = 0; l.a = 0; } }
  popLid(dx, dy) {
    const { World, Bodies, Body } = M();
    const l = this.lid;
    l.state = 'off';
    World.remove(this.world, this.lidWall);
    const cx = l.x + l.w / 2 + l.dx, cy = l.y + l.h / 2 + l.dy;
    l.body = Bodies.rectangle(cx, cy, l.w, l.h, { density: 0.002, restitution: 0.35, friction: 0.3, frictionAir: 0.01, label: 'lidBody', chamfer: { radius: 6 } });
    World.add(this.world, l.body);
    // 날아가는 연출 없이: 빠진 순간부터 뚜껑은 당기던 손가락에 그대로 붙어 있음 (space.js가 이어서 잡음)
    Body.setVelocity(l.body, { x: 0, y: 0 });
    Body.setAngularVelocity(l.body, 0);
    Body.setAngle(l.body, l.a || 0);
    sfx.pop();
    // 병 안 요소 깨우기
    for (const it of this.items.values()) M().Sleeping.set(it.body, false);
  }

  bodyAt(x, y) {
    let best = null, bd = 1e9;
    for (const it of this.items.values()) {
      if (!it.body.position) continue;
      const d = Math.hypot(x - it.body.position.x, y - it.body.position.y);
      if (d < it.r * 1.0 && d < bd) { best = it; bd = d; }
    }
    let fishBest = null;
    for (const f of this.fish.values()) {
      const d = Math.hypot((x - f.x) / 1.2, y - f.y);
      if (d < f.r * 0.9 && d < bd) { fishBest = f; bd = d; }
    }
    return fishBest || best;
  }

  outsideCount() {
    let n = 0, total = 0;
    // 한 번이라도 병 안에 있었다가 밖으로 나간 것만 셈 (처음 떨어지는 중인 요소는 제외)
    for (const it of this.items.values()) { total++; const inside = pointInPoly(it.body.position.x, it.body.position.y, this.g.inner); if (inside) it.wasIn = true; else if (it.wasIn) n++; }
    return { n, total };
  }

  step(dt, now) {
    const { Engine, Sleeping } = M();
    this.time += dt;
    const g = gravity();
    const changed = Math.abs(this.engine.gravity.x - g.x) + Math.abs(this.engine.gravity.y - g.y) > 0.02;
    this.engine.gravity.x = g.x; this.engine.gravity.y = g.y;
    if (changed || tilt.shake > 0.1) for (const it of this.items.values()) Sleeping.set(it.body, false);
    if (tilt.shake > 0) {
      for (const it of this.items.values()) M().Body.applyForce(it.body, it.body.position, { x: (Math.random() - 0.5) * 0.002 * tilt.shake * it.body.mass * 40, y: -0.001 * tilt.shake * it.body.mass * 40 });
      tilt.shake *= 0.85; if (tilt.shake < 0.05) tilt.shake = 0;
    }
    this.spawn(now);
    // 뚜껑이 닫혀 있는데 병 밖으로 빠져나간 요소는 병 안으로 되돌림 (강하게 겹쳐 생길 때 드물게 생김)
    if (this.lid && this.lid.state === 'on' && (this._guard = (this._guard || 0) + 1) % 20 === 0) {
      for (const it of this.items.values()) {
        if (it.dragged) continue;
        const p = it.body.position;
        if (!pointInPoly(p.x, p.y, this.g.inner)) {
          const [x, y] = this.randomInside(this.rng || Math.random, it.r);
          M().Body.setPosition(it.body, { x, y }); M().Body.setVelocity(it.body, { x: 0, y: 0 });
        }
      }
    }
    const steps = dt > 17 ? 2 : 1;
    for (let i = 0; i < steps; i++) Engine.update(this.engine, Math.min(dt / steps, 16.66));
    // 화면 밖으로 튕겨 나가지 않게: 아주 세게 부딪혀 바깥 벽을 뚫은 요소·뚜껑은 화면 안쪽 가장자리로 되돌림
    const v = this.view;
    if (v) {
      const { Body } = M();
      const keep = (b, r) => {
        const p = b.position; let x = p.x, y = p.y, out = false;
        if (x < v.x0 + r) { x = v.x0 + r; out = true; } else if (x > v.x1 - r) { x = v.x1 - r; out = true; }
        if (y < v.y0 + r) { y = v.y0 + r; out = true; } else if (y > Math.max(v.y1, this.g.floor + 30) - r) { y = Math.max(v.y1, this.g.floor + 30) - r; out = true; }
        if (out) { Body.setPosition(b, { x, y }); Body.setVelocity(b, { x: b.velocity.x * -0.3, y: b.velocity.y * -0.3 }); }
      };
      for (const it of this.items.values()) if (it.body) keep(it.body, it.r * 0.6);
      if (this.lid && this.lid.body) keep(this.lid.body, Math.min(this.lid.w, this.lid.h) * 0.5);
    }
    this.stepFish(dt);
  }

  stepFish(dt) {
    const inner = this.g.inner, top = this.g.waterY + 14;
    const k = dt / 16.7;
    for (const f of this.fish.values()) {
      if (f.dragging) continue;
      f.phase += 0.12 * k;
      if (!f.target || Math.random() < 0.004 * k || Math.hypot(f.target[0] - f.x, f.target[1] - f.y) < 8) {
        f.target = this.randomInside(Math.random, f.r);
      }
      const dx = f.target[0] - f.x, dy = f.target[1] - f.y, d = Math.hypot(dx, dy) || 1;
      const sp = 0.55 + (f.boost || 0);
      f.vx += (dx / d) * 0.03 * k; f.vy += (dy / d) * 0.02 * k;
      const v = Math.hypot(f.vx, f.vy); if (v > sp) { f.vx *= sp / v; f.vy *= sp / v; }
      f.boost = (f.boost || 0) * 0.96;
      let nx = f.x + f.vx * k, ny = f.y + f.vy * k;
      if (ny < top) { ny = top; f.vy = Math.abs(f.vy); }
      if (!pointInPoly(nx + Math.sign(f.vx) * f.r * 0.8, ny, inner) || !pointInPoly(nx, ny + f.r * 0.5, inner)) { f.vx *= -0.6; f.vy *= -0.6; f.target = null; nx = f.x; ny = f.y; }
      const newDir = f.vx > 0.05 ? 1 : f.vx < -0.05 ? -1 : f.dir;
      f.turned = newDir !== f.dir; f.dir = newDir;
      f.x = nx; f.y = ny;
      if (Math.random() < 0.002 * k) { sfx.bubble(); (this.bubbles || (this.bubbles = [])).push({ x: f.x - f.dir * f.r * 0.8, y: f.y - 4, r: 2 + Math.random() * 2.5, life: 1 }); }
    }
    if (this.bubbles) {
      for (const b of this.bubbles) { b.y -= 0.6 * k; b.x += Math.sin(b.y / 8) * 0.2; if (b.y < this.g.waterY) b.life = 0; }
      this.bubbles = this.bubbles.filter(b => b.life > 0);
    }
  }

  // 현재 위치 저장용
  snapshot() {
    const out = {};
    for (const [id, it] of this.items) if (this.world.bodies.includes(it.body)) out[id] = { x: +it.body.position.x.toFixed(1), y: +it.body.position.y.toFixed(1), a: +it.body.angle.toFixed(3) };
    for (const [id, f] of this.fish) out[id] = { x: +f.x.toFixed(1), y: +f.y.toFixed(1), a: 0 };
    return out;
  }
  settled() {
    if (this.spawnQueue.length) return false;
    for (const it of this.items.values()) if (!it.body.isSleeping && it.body.speed > 0.08) return false;
    return true;
  }
  destroy() { const { World, Engine } = M(); World.clear(this.world, false); Engine.clear(this.engine); }
}
