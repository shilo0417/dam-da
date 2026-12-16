// 시즌 효과: 겨울 눈, 가을 낙엽, 봄 꽃잎, 여름 반딧불이(0.9.19). 요소·뚜껑·물고기 머리 위에 내려앉음.
// 반딧불이는 쌓이지 않고 날아다니다 잠깐 앉아 깜빡이고 다시 날아감
import { store } from '../store.js';
import { pointInPoly } from '../art/containers.js';

export function currentSeason(d = new Date()) {
  const m = d.getMonth() + 1;
  if (m === 12 || m <= 2) return 'winter';
  if (m >= 9) return 'autumn';
  if (m >= 3 && m <= 5) return 'spring';
  return 'summer';
}
export const SEASON_NAMES = { winter: '겨울 눈', autumn: '가을 낙엽', spring: '봄 꽃잎', summer: '여름 반딧불이' };
// 반딧불이 한 마리 그리기 (병, 방, 건물 공용): 원점에 빛 + 깜빡임(0~1)
export function drawFirefly(ctx, size, glow) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 3.2);
  g.addColorStop(0, `rgba(226,232,90,${0.6 * glow})`); g.addColorStop(1, 'rgba(226,232,90,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, size * 3.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = `rgba(214,206,48,${0.45 + 0.55 * glow})`; ctx.beginPath(); ctx.arc(0, 0, size * 0.95, 0, 6.29); ctx.fill();
  ctx.fillStyle = `rgba(255,252,200,${0.35 + 0.65 * glow})`; ctx.beginPath(); ctx.arc(0, 0, size * 0.75, 0, 6.29); ctx.fill();
}
export const fireflyGlow = (p, now) => 0.25 + 0.75 * Math.max(0, Math.sin(now / 420 + p.seed * 3));

const MAX = 90;

export class Season {
  constructor() { this.parts = []; this.kind = currentSeason(); this.acc = 0; }
  get on() { return !!this.kind && store.state.settings.season; }
  // 넓은 화면(패드 가로, 첫 화면 양옆까지)에서는 내리는 범위가 넓어진 만큼 개수만 늘림 (크기는 그대로)
  max(view) {
    // 화면 넓이(CSS 픽셀) 기준: 폰(약 390×750)은 그대로, 패드 가로 화면은 그만큼 더 (최대 3배)
    const px = view.px || 390 * 750;
    return Math.round(MAX * Math.min(3, Math.max(1, px / (390 * 750))));
  }

  // targets: [{id, x, y, r, kind, fish?}] , jar: {inner, opening, lidOn, lidT}
  // 쌓인 눈·낙엽은 화면 기준으로 위에 얹힘(요소가 돌아도 같이 돌지 않음).
  // 요소가 움직이거나 눌리면 흩어지며 사라짐.
  step(dt, view, targets, jar) {
    if (!this.on) { this.parts.length = 0; this.warmed = false; return; }
    if (this.kind === 'summer') return this.stepFireflies(dt, view, targets, jar);
    // 처음 열 때 화면 위쪽에서만 내리기 시작하면, 눈이 아직 덜 내려온 아래쪽이 '잘린 것'처럼 보임
    // → 처음부터 화면 전체에 흩뿌려 둔 채로 시작 (남의 공간에 들어갈 때 등)
    if (!this.warmed) {
      this.warmed = true;
      const n = Math.round(this.max(view) * (this.kind === 'winter' ? 0.55 : 0.3));
      for (let i = 0; i < n * 2 && this.parts.length < n; i++) {
        const p = this.make(view); p.y = view.y0 + Math.random() * (view.y1 - view.y0);
        if (jar && pointInPoly(p.x, p.y, jar.inner)) continue; // 병 속에 처음부터 떠 있지 않게
        this.parts.push(p);
      }
    }
    const k = dt / 16.7;
    this.acc += dt;
    const rate = this.kind === 'winter' ? 200 : 600;
    while (this.acc > rate) {
      this.acc -= rate;
      if (this.parts.filter(p => !p.stuck && !p.burst).length < this.max(view)) this.parts.push(this.make(view));
    }
    if (jar && jar.lidT) targets = targets.concat([{ id: '__lid', x: jar.lidT.x, y: jar.lidT.y, r: jar.lidT.w / 2, flat: jar.lidT.h / 2, lid: true }]);
    const byId = new Map(targets.map(t => [t.id, t]));
    // 움직인 대상은 흩뿌리기
    this.prev = this.prev || new Map();
    for (const t of targets) {
      const q = this.prev.get(t.id);
      const sp = q ? Math.hypot(t.x - q.x, t.y - q.y) / Math.max(k, 0.1) : 0;
      t.moving = t.fish ? (t.turned || sp > 1.4) : sp > 0.5;
      if (t.moving && t.count0) this.scatter(t.id);
      this.prev.set(t.id, { x: t.x, y: t.y });
    }
    const counts = new Map();
    for (const p of this.parts) if (p.stuck) counts.set(p.stuck, (counts.get(p.stuck) || 0) + 1);
    for (const t of targets) t.count0 = counts.get(t.id) || 0;
    for (const p of this.parts) {
      if (p.stuck) {
        const t = byId.get(p.stuck);
        if (!t) { this.fling(p, 0); continue; }
        p.x = t.x + p.lx; p.y = t.y + p.ly;
        continue;
      }
      if (p.burst) {
        p.vy += 0.07 * k; p.vx *= 0.98;
        p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * 4 * k;
        p.life -= 0.028 * k; if (p.life <= 0) p.dead = true;
        continue;
      }
      p.t += 0.03 * k;
      p.x += (p.vx + Math.sin(p.t + p.seed) * p.sway) * k;
      p.y += p.vy * k;
      p.rot += p.vr * k;
      if (p.y > view.y1 + 10 || p.x < view.x0 - 20 || p.x > view.x1 + 20) { p.dead = true; continue; }
      // 병 유리에 닿으면 녹아 없어짐 (입구로 들어온 것만 안으로)
      if (jar) {
        const inside = pointInPoly(p.x, p.y, jar.inner);
        if (inside && !p.inJar) {
          const o = jar.opening;
          if (!jar.lidOn && p.x > o.x1 && p.x < o.x2 && p.y < o.y + 30) p.inJar = true;
          else { p.melt = true; }
        }
        if (p.melt) { p.life -= 0.04 * k; p.vy = 0; p.vx = 0; p.sway = 0; if (p.life <= 0) p.dead = true; continue; }
      }
      // 가만히 있는 요소 위에 내려앉기
      for (const t of targets) {
        if (t.moving) continue;
        const dx = p.x - t.x, dy = p.y - t.y;
        const max = t.lid ? 16 : t.fish ? 6 : Math.round(4 + t.r / 8);
        const n = counts.get(t.id) || 0;
        if (n >= max) continue;
        if (t.lid) {
          if (Math.abs(dx) < t.r - 6 && dy > -t.flat - 3 && dy < -t.flat + 4) { this.land(p, t, dx, -t.flat, n, counts); break; }
          continue;
        }
        const rr = t.fish ? t.r * 0.55 : t.r * 0.78;
        if (dy < 0 && Math.abs(dx) < rr * 0.75 && dx * dx + dy * dy < rr * rr) {
          this.land(p, t, dx, -Math.sqrt(Math.max(0, rr * rr - dx * dx)), n, counts);
          break;
        }
      }
    }
    this.parts = this.parts.filter(p => !p.dead);
  }
  // 반딧불이: 화면 안을 천천히 떠다니다 가끔 마음 위에 앉아 몇 초 깜빡이고 다시 날아감
  stepFireflies(dt, view, targets, jar) {
    const k = dt / 16.7, max = Math.max(6, Math.round(this.max(view) / 7));
    while (this.parts.length < max) {
      const p = this.make(view); p.y = view.y0 + Math.random() * (view.y1 - view.y0);
      if (jar && pointInPoly(p.x, p.y, jar.inner)) continue;
      this.parts.push(p);
    }
    const byId = new Map(targets.map(t => [t.id, t]));
    for (const p of this.parts) {
      if (p.stuck) {
        const t = byId.get(p.stuck); p.rest -= dt;
        if (!t || p.rest <= 0 || t.moving) { p.stuck = null; p.vy = -0.4; p.cool = 4000; continue; }
        p.x = t.x + p.lx; p.y = t.y + p.ly; continue;
      }
      p.t += 0.01 * k; p.cool = (p.cool || 0) - dt;
      p.vx += (Math.sin(p.t * 1.7 + p.seed) * 0.01 - p.vx * 0.02) * k; p.vy += (Math.cos(p.t * 1.3 + p.seed * 2) * 0.01 - p.vy * 0.02) * k;
      p.x += p.vx * k; p.y += p.vy * k;
      if (p.x < view.x0 + 10) p.vx += 0.02 * k; if (p.x > view.x1 - 10) p.vx -= 0.02 * k;
      if (p.y < view.y0 + 10) p.vy += 0.02 * k; if (p.y > view.y1 - 20) p.vy -= 0.02 * k;
      if (jar && pointInPoly(p.x, p.y, jar.inner)) { p.vx *= -1; p.vy *= -1; p.x += p.vx * 3; p.y += p.vy * 3; }
      if (p.cool > 0) continue;
      for (const t of targets) {
        if (t.moving || t.lid) continue;
        const dx = p.x - t.x, dy = p.y - t.y, rr = t.r * 0.8;
        if (dy < 0 && dx * dx + dy * dy < rr * rr && Math.random() < 0.02) { p.stuck = t.id; p.lx = dx; p.ly = -Math.sqrt(Math.max(0, rr * rr - dx * dx)) - 2; p.rest = 2500 + Math.random() * 4000; break; }
      }
    }
  }
  land(p, t, lx, top, n, counts) {
    p.stuck = t.id; p.lx = lx;
    p.ly = top - p.size * 0.15 - Math.min(n, 8) * (this.kind === 'winter' ? 0.9 : 0.6);
    p.vr = 0; counts.set(t.id, n + 1);
  }
  fling(p, strength = 1) {
    p.stuck = null; p.burst = true; p.inJar = true;
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const v = (1.2 + Math.random() * 2) * (0.4 + strength);
    p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.vr = (Math.random() - 0.5) * 0.2;
  }
  // 눌리거나 움직인 요소 위의 눈·낙엽을 흩뿌림
  scatter(id) { for (const p of this.parts) if (p.stuck === id) { if (this.kind === 'summer') { p.stuck = null; p.vy = -0.8; p.cool = 3000; } else this.fling(p); } }
  scatterAll() { for (const p of this.parts) if (p.stuck) { if (this.kind === 'summer') { p.stuck = null; p.vy = -0.8; p.cool = 3000; } else this.fling(p); } }

  fishFlakes(id) { let n = 0; for (const p of this.parts) if (p.stuck === id) n++; return n; }

  make(view) {
    const kind = this.kind;
    return {
      x: view.x0 + Math.random() * (view.x1 - view.x0), y: view.y0 - 10,
      vx: kind === 'autumn' ? 0.15 : 0, vy: kind === 'winter' ? 0.35 + Math.random() * 0.35 : 0.5 + Math.random() * 0.3,
      sway: kind === 'winter' ? 0.25 : 0.7, t: 0, seed: Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.04,
      size: kind === 'winter' ? 2.6 + Math.random() * 3.6 : 5 + Math.random() * 4, life: 1,
      hue: Math.random(),
      ...(kind === 'summer' ? { vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.3, size: 2.2 + Math.random() * 1.2, cool: 2000 + Math.random() * 4000 } : {}),
    };
  }

  draw(ctx) {
    if (!this.on) return;
    for (const p of this.parts) {
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      if (this.kind === 'summer') drawFirefly(ctx, p.size, fireflyGlow(p, performance.now()));
      else if (this.kind === 'winter') {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, p.size, 0, 6.28); ctx.fill();
      } else if (this.kind === 'autumn') {
        ctx.rotate(p.rot); ctx.fillStyle = ['#E8A05A', '#D9763E', '#E6C25B', '#C7643A'][Math.floor(p.hue * 4)];
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, 6.28); ctx.fill();
      } else {
        ctx.rotate(p.rot); ctx.fillStyle = p.hue > 0.5 ? '#FFC7D3' : '#FFDCE4';
        ctx.beginPath(); ctx.moveTo(0, -p.size * 0.6); ctx.quadraticCurveTo(p.size, -p.size * 0.4, 0, p.size * 0.7); ctx.quadraticCurveTo(-p.size, -p.size * 0.4, 0, -p.size * 0.6); ctx.fill();
      }
      ctx.restore();
    }
  }
}
