// 건물 바깥 (0.9.19): 방을 건물까지 줄였을 때 바깥에 계절 효과가 내리고 지붕/꼭대기 장식 위에 쌓임.
// 꼭대기 장식을 누르면 통통 흔들리며 쌓인 것을 털고, 장식마다 조금씩 다른 반응 (종, 별, 트리, 망원경)
// RoomScene에 섞어 씀 (Object.assign(RoomScene.prototype, Outside))
import { bldGeom, bldOf, roofY, topBase, topperMask, TOP_S, drawTopLayer, drawAurora } from '../art/building.js';
import { roomBox, CEIL_Y } from '../art/furniture.js';
import { drawFirefly, fireflyGlow } from './season.js';
import { store } from '../store.js';
import * as sfx from '../audio.js';
import { haptic } from '../haptic.js';

const BIN = 7;                    // 지붕 쌓임 칸 너비 (월드)
const LEAF = ['#E8A05A', '#D9763E', '#E6C25B', '#C7643A'], PETAL = ['#FFC7D3', '#FFDCE4'];
const TOP_UNITS = { cross: 56, crossBall: 66, woodCross: 63, belfry: 80, spire: 102, star: 52, tree: 60, telescope: 70 }; // building.js와 같게

export const Outside = {
  outView() { const x0 = this.panX, y0 = this.oy(); return { x0, y0, x1: x0 + this.w / this.scale, y1: y0 + this.h / this.scale }; },
  // 건물 바깥이 화면에 보이는지 (방 상자 위나 옆)
  outsideVisible() {
    if (!this.hasBld) return false;
    const v = this.outView(), b = roomBox(this.RW);
    return v.y0 < b.y - 2 || v.x0 < b.x - 2 || v.x1 > b.x + b.w + 2;
  },
  outG() {
    const b = bldOf(this.room), g = bldGeom(this.RW, this.bldFit().half, b.top), S = this.ox;
    // 화면 크기가 바뀌면(편집 창 열고 닫기 등) 건물 폭과 지붕 꼭대기 높이가 달라짐 → 지붕에 쌓인 것도 같이 옮김 (0.9.20)
    if (S && S.apexY !== g.apexY) {
      if (S.apexY != null) { const d = g.apexY - S.apexY; for (const p of S.roof) p.y += d; for (const p of S.parts) if (p.rest > 0) p.y += d; }
      S.apexY = g.apexY;
    }
    return { g, top: b.top };
  },
  outState() {
    const b = bldOf(this.room), key = [JSON.stringify(b), this.RW, this.season].join('|');
    if (!this.ox || this.ox.key !== key) {
      const old = this.ox;
      this.ox = { key, parts: [], roof: [], top: [], bins: new Map(), tbins: new Map(), acc: 0, warmed: false,
        fx: old ? old.fx : { ang: 0, av: 0, flash: 0, lights: 0, tele: 0, telev: 0, bell: 0, bellv: 0 }, shoot: null, burst: [] };
    }
    return this.ox;
  },
  piece(kind, x, y) {
    const R = Math.random;
    if (kind === 'winter') return { kind, x, y, s: 3.2 + R() * 2.6, c: '#FFFFFF', rot: 0 };
    if (kind === 'autumn') return { kind, x, y, s: 6 + R() * 3, c: LEAF[Math.floor(R() * 4)], rot: (R() - 0.5) * 1.2 };
    return { kind, x, y, s: 5 + R() * 2.5, c: PETAL[R() > 0.5 ? 1 : 0], rot: (R() - 0.5) * 1.6 };
  },
  stepOutside(dt) {
    const kind = this.season;
    if (!kind || !this.outsideVisible() || store.state.settings.reduceMotion) { if (this.ox) this.ox.parts.length = 0; this.stepTopFx(dt); return; }
    const S = this.outState(), { g, top } = this.outG(), v = this.outView(), box = roomBox(this.RW);
    const inBox = (x, y) => x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
    const area = (v.x1 - v.x0) * (v.y1 - v.y0), max = kind === 'summer' ? Math.max(5, Math.round(area / 60000)) : Math.min(160, Math.round(area / 3500));
    // 처음: 화면에 흩뿌리고 지붕에도 조금 쌓인 채로 시작
    if (!S.warmed) {
      S.warmed = true;
      for (let i = 0; i < max * (kind === 'summer' ? 1 : 0.6); i++) { const p = this.ofl(kind, v); p.y = v.y0 + Math.random() * (v.y1 - v.y0); if (!inBox(p.x, p.y)) S.parts.push(p); }
      if (kind !== 'summer') {
        const m0 = topperMask(top), b0 = topBase(g);
        m0.ys.forEach((ty, li) => { if (ty == null || li % 3 || Math.random() > (kind === 'winter' ? 0.8 : 0.35)) return; const lx = (m0.x0 + li * m0.step) * TOP_S; S.top.push({ ...this.piece(kind, lx, ty * TOP_S - 1), li }); S.tbins.set(li, (S.tbins.get(li) || 0) + 1); });
      }
      if (kind !== 'summer') for (let x = v.x0 - 40; x < v.x1 + 40; x += BIN) for (let k = Math.random() * (kind === 'winter' ? 3 : 1.4); k > 1; k--) this.landRoof(S, g, kind, x + Math.random() * BIN);
    }
    const rate = kind === 'winter' ? 0.05 : kind === 'summer' ? 0.6 : 0.16;
    S.acc += dt;
    while (S.acc > rate) { S.acc -= rate; if (S.parts.length < max) S.parts.push(this.ofl(kind, v)); }
    const m = topperMask(top), base = topBase(g);
    for (const p of S.parts) {
      if (kind === 'summer') { this.stepFly(p, dt, v, g, inBox); continue; }
      p.t += dt; p.x += (p.vx + Math.sin(p.t * 1.6 + p.ph) * p.sw) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > v.y1 + 10 || p.x < v.x0 - 30 || p.x > v.x1 + 30 || inBox(p.x, p.y)) { p.dead = true; continue; }
      // 꼭대기 장식 위
      const li = Math.round(((p.x - base.x) / TOP_S - m.x0) / m.step), ty = m.ys[li];
      if (ty != null && Math.abs(S.fx.ang) < 0.05) {
        const n = S.tbins.get(li) || 0, sy = base.y + ty * TOP_S - n * (kind === 'winter' ? 2.4 : 1.6);
        if (p.y >= sy && p.y < sy + 14) {
          if (n < (kind === 'winter' ? 4 : 2)) { S.top.push({ ...this.piece(kind, p.x - base.x, sy - base.y - 1), li }); for (const d of [-1, 0, 1]) S.tbins.set(li + d, (S.tbins.get(li + d) || 0) + (d ? 0.5 : 1)); }
          p.dead = true; continue;
        }
      }
      // 지붕 위
      if (p.y >= roofY(g, p.x) - 30) { if (this.landRoof(S, g, kind, p.x, p.y)) p.dead = true; }
    }
    S.parts = S.parts.filter(p => !p.dead);
    this.stepTopFx(dt);
  },
  landRoof(S, g, kind, x, py) {
    const bi = Math.floor(x / BIN), n = S.bins.get(bi) || 0, h = kind === 'winter' ? 2.2 : 1.3;
    const sy = roofY(g, x) - 2 - n * h;
    if (py != null && py < sy) return false;
    if (n < (kind === 'winter' ? 5 : 2) && S.roof.length < 900) { S.roof.push({ ...this.piece(kind, x, sy), bi }); S.bins.set(bi, n + 1); }
    return true;
  },
  ofl(kind, v) {
    const R = Math.random;
    if (kind === 'summer') return { x: v.x0 + R() * (v.x1 - v.x0), y: v.y0 + R() * (v.y1 - v.y0), vx: (R() - 0.5) * 16, vy: (R() - 0.5) * 12, t: R() * 9, ph: R() * 6, seed: R() * 6, s: 2.6 + R() * 1.4, rest: 0, cool: 2 + R() * 4 };
    const p = this.piece(kind, v.x0 - 20 + R() * (v.x1 - v.x0 + 40), v.y0 - 10);
    return { ...p, vx: kind === 'autumn' ? 8 : 0, vy: kind === 'winter' ? 22 + R() * 20 : 26 + R() * 16, sw: kind === 'winter' ? 12 : 30, t: 0, ph: R() * 6, vr: (R() - 0.5) * 2 };
  },
  // 반딧불이: 바깥을 떠다니다 가끔 지붕 위에 앉아 깜빡임
  stepFly(p, dt, v, g, inBox) {
    if (p.rest > 0) { p.rest -= dt; if (p.rest <= 0) { p.vy = -14; p.cool = 4; } return; }
    p.t += dt; p.cool -= dt;
    p.vx += (Math.sin(p.t * 0.9 + p.seed) * 9 - p.vx * 0.6) * dt; p.vy += (Math.cos(p.t * 0.7 + p.seed * 2) * 7 - p.vy * 0.6) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < v.x0 + 10) p.vx += 30 * dt; if (p.x > v.x1 - 10) p.vx -= 30 * dt; if (p.y < v.y0 + 10) p.vy += 30 * dt; if (p.y > v.y1 - 20) p.vy -= 30 * dt;
    if (inBox(p.x, p.y)) { p.vy -= 60 * dt; p.y -= 2; }
    const ry = roofY(g, p.x);
    if (p.y > ry - 4 && p.y < ry + 40) { if (p.cool <= 0 && Math.random() < 0.3) { p.y = ry - 3; p.rest = 2.5 + Math.random() * 4; } else { p.vy -= 40 * dt; } }
  },
  stepTopFx(dt) {
    const S = this.ox; if (!S) return;
    const f = S.fx;
    f.av += (-90 * f.ang - 5 * f.av) * dt; f.ang += f.av * dt;
    f.bellv += (-60 * f.bell - 3 * f.bellv) * dt; f.bell += f.bellv * dt;
    f.telev += (-14 * f.tele - 4 * f.telev) * dt; f.tele += f.telev * dt;
    f.flash = Math.max(0, f.flash - dt * 1.2); f.lights = Math.max(0, f.lights - dt * 0.6);
    for (const p of S.burst) { p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt * 0.9; }
    S.burst = S.burst.filter(p => p.life > 0);
    if (S.shoot) { S.shoot.t += dt; if (S.shoot.t > 1.2) S.shoot = null; }
  },
  drawOutside(ctx, t) {
    if (!this.hasBld) return;
    const S = this.outState(), { g, top } = this.outG(), base = topBase(g), f = S.fx;
    const o = { dark: store.state.settings.theme === 'dark', night: this.phase === 'night' };
    // 꼭대기 장식 + 그 앞 지붕 판 (bg에는 장식을 빼고 그림)
    if (top === 'telescope') { // 오로라: 지붕 위 하늘에만, 천천히 흐르며 색이 번갈아 (움직임 줄이기면 멈춤)
      const v = this.outView(), L = v.x0 - 40, R = v.x1 + 40;
      ctx.save(); ctx.beginPath(); ctx.moveTo(L, v.y0 - 40); ctx.lineTo(R, v.y0 - 40); ctx.lineTo(R, roofY(g, R)); ctx.lineTo(g.cx, g.apexY); ctx.lineTo(L, roofY(g, L)); ctx.closePath(); ctx.clip();
      drawAurora(ctx, g, L, R, store.state.settings.reduceMotion ? 0 : t); ctx.restore();
    }
    drawTopLayer(ctx, this.RW, this.bldFit().half, this.room, o, { ...f, t });
    const kind = this.season;
    const draw = p => {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0); ctx.fillStyle = p.c;
      if (p.kind === 'winter') { ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 7); ctx.fill(); }
      else if (p.kind === 'autumn') { ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.5, 0, 0, 7); ctx.fill(); }
      else { const s = p.s; ctx.beginPath(); ctx.moveTo(0, -s * 0.6); ctx.quadraticCurveTo(s, -s * 0.4, 0, s * 0.7); ctx.quadraticCurveTo(-s, -s * 0.4, 0, -s * 0.6); ctx.fill(); }
      ctx.restore();
    };
    for (const p of S.roof) draw(p);
    ctx.save(); ctx.translate(base.x, base.y); ctx.rotate(f.ang); for (const p of S.top) draw(p); ctx.restore();
    for (const p of S.burst) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life)); draw(p); } ctx.globalAlpha = 1;
    if (S.shoot) {
      const k = S.shoot.t / 1.2, x = S.shoot.x0 + k * 520, y = S.shoot.y0 + k * 170;
      const gr = ctx.createLinearGradient(x - 120, y - 40, x, y); gr.addColorStop(0, 'rgba(255,248,210,0)'); gr.addColorStop(1, `rgba(255,248,210,${0.9 * (1 - k)})`);
      ctx.strokeStyle = gr; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 120, y - 40); ctx.lineTo(x, y); ctx.stroke();
    }
    if (!kind || !S.parts.length) return;
    // 내리는 것: 방 상자 안(방 내부)에는 안 그림
    const b = roomBox(this.RW), v = this.outView();
    ctx.save(); ctx.beginPath(); ctx.rect(v.x0 - 50, v.y0 - 50, v.x1 - v.x0 + 100, v.y1 - v.y0 + 100); ctx.roundRect(b.x, b.y, b.w, b.h, b.r); ctx.clip('evenodd');
    for (const p of S.parts) {
      if (kind === 'summer') { ctx.save(); ctx.translate(p.x, p.y); drawFirefly(ctx, p.s, fireflyGlow(p, t)); ctx.restore(); }
      else draw(p);
    }
    ctx.restore();
  },
  hitTopper(p) {
    if (!this.hasBld) return false;
    const { g, top } = this.outG(), base = topBase(g), hgt = (TOP_UNITS[top] || 56) * TOP_S;
    return Math.abs(p.x - base.x) < 30 * TOP_S && p.y < base.y + 10 && p.y > base.y - hgt - 20;
  },
  knockTopper() {
    const S = this.outState(), { g, top } = this.outG(), base = topBase(g), f = S.fx;
    f.av += (Math.random() < 0.5 ? -1 : 1) * 2.6;
    const fling = (p, ox, oy) => S.burst.push({ ...p, x: p.x + ox, y: p.y + oy, vx: (Math.random() - 0.5) * 160 + (p.x + ox - base.x) * 0.6, vy: -60 - Math.random() * 120, vr: (Math.random() - 0.5) * 8, life: 1.3 });
    for (const p of S.top) fling(p, base.x, base.y);
    S.top = []; S.tbins.clear();
    // 꼭대기 근처 지붕에 쌓인 것만 (지붕 전체가 비면 다시 쌓일 때까지 허전해서)
    const near = p => Math.abs(p.x - base.x) < 110;
    for (const p of S.roof) if (near(p) && Math.random() < 0.85) { fling(p, 0, 0); p.gone = true; }
    S.roof = S.roof.filter(p => !p.gone);
    S.bins.clear(); for (const p of S.roof) S.bins.set(p.bi, (S.bins.get(p.bi) || 0) + 1);
    // 장식마다 반응
    if (top === 'belfry') { f.bellv += 7; sfx.bell && sfx.bell(); }
    else if (top === 'star') { f.flash = 1; sfx.chime && store.state.settings.sound && sfx.tick(); }
    else if (top === 'tree') f.lights = 1.6;
    else if (top === 'telescope') { f.telev += (Math.random() < 0.5 ? -1 : 1) * 3.2; S.shoot = { t: 0, x0: base.x - 380 + Math.random() * 120, y0: g.apexY - 340 - Math.random() * 120 }; }
    haptic('tick');
    // 여러 번 두드리면 숨은 도전과제
    const st = store.state.stats; st.knock = (st.knock || 0) + 1;
    if (st.knock >= 10) this.opts.onAchieve && this.opts.onAchieve('knock');
  },
};
