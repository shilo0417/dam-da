// 시즌 효과: 겨울 눈, 가을 낙엽, 봄 꽃잎. 요소·뚜껑·물고기 머리 위에 내려앉음.
import { store } from '../store.js';
import { pointInPoly } from '../art/containers.js';

export function currentSeason(d = new Date()) {
  const m = d.getMonth() + 1;
  if (m === 12 || m <= 2) return 'winter';
  if (m >= 9) return 'autumn';
  if (m >= 3 && m <= 5) return 'spring';
  return null;
}
export const SEASON_NAMES = { winter: '겨울 눈', autumn: '가을 낙엽', spring: '봄 꽃잎' };

const MAX = 110;

export class Season {
  constructor() { this.parts = []; this.kind = currentSeason(); this.acc = 0; }
  get on() { return !!this.kind && store.state.settings.season; }

  // targets: [{id, x, y, r, a, kind, fish?}] , jar: {inner, opening, lidOn, lidRect}
  step(dt, view, targets, jar) {
    if (!this.on) { this.parts.length = 0; return; }
    const k = dt / 16.7;
    this.acc += dt;
    const rate = this.kind === 'winter' ? 220 : 650;
    while (this.acc > rate) {
      this.acc -= rate;
      if (this.parts.length < MAX) this.parts.push(this.make(view));
    }
    const byId = new Map(targets.map(t => [t.id, t]));
    if (jar) jar.lidCount = 0;
    for (const p of this.parts) {
      if (p.stuck === 'lid') { if (jar) jar.lidCount++; }
      else if (p.stuck) { const t = byId.get(p.stuck); if (t) t.count = (t.count || 0) + 1; }
    }
    for (const p of this.parts) {
      if (p.stuck) {
        const t = p.stuck === 'lid' ? jar && jar.lidT : byId.get(p.stuck);
        if (!t) { p.stuck = null; p.vy = 0.3; continue; }
        if (t.fish && (t.turned || Math.abs(t.vx || 0) > 1.1)) { p.stuck = null; p.vy = 0.2; p.vx = -t.dir * 0.6; continue; }
        const c = Math.cos(t.a || 0), s = Math.sin(t.a || 0);
        const lx = t.fish ? p.lx * t.dir : p.lx;
        p.x = t.x + lx * c - p.ly * s; p.y = t.y + lx * s + p.ly * c;
        p.life -= 0.0007 * k;
        if (p.life <= 0) p.dead = true;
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
        if (jar.lidOn && jar.lidT) {
          const L = jar.lidT;
          if (p.y > L.y - L.h / 2 - 2 && p.y < L.y && Math.abs(p.x - L.x) < L.w / 2 - 4 && (jar.lidCount || 0) < 14) {
            p.stuck = 'lid'; p.lx = p.x - L.x; p.ly = -L.h / 2 - p.size * 0.4; jar.lidCount = (jar.lidCount || 0) + 1; continue;
          }
        }
      }
      // 요소 위에 내려앉기
      for (const t of targets) {
        const dx = p.x - t.x, dy = p.y - t.y;
        const rr = t.fish ? t.r * 0.55 : t.r * 0.8;
        if (dy < 0 && dx * dx + dy * dy < rr * rr && (t.count || 0) < (t.fish ? 7 : 4)) {
          const c = Math.cos(-(t.a || 0)), s = Math.sin(-(t.a || 0));
          let lx = dx * c - dy * s, ly = dx * s + dy * c;
          if (t.fish) lx *= t.dir;
          p.stuck = t.id; p.lx = lx; p.ly = ly; t.count = (t.count || 0) + 1;
          break;
        }
      }
    }
    this.parts = this.parts.filter(p => !p.dead);
  }

  fishFlakes(id) { let n = 0; for (const p of this.parts) if (p.stuck === id) n++; return n; }

  make(view) {
    const kind = this.kind;
    return {
      x: view.x0 + Math.random() * (view.x1 - view.x0), y: view.y0 - 10,
      vx: kind === 'autumn' ? 0.15 : 0, vy: kind === 'winter' ? 0.35 + Math.random() * 0.35 : 0.5 + Math.random() * 0.3,
      sway: kind === 'winter' ? 0.25 : 0.7, t: 0, seed: Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.04,
      size: kind === 'winter' ? 2 + Math.random() * 3.2 : 5 + Math.random() * 4, life: 1,
      hue: Math.random(),
    };
  }

  draw(ctx) {
    if (!this.on) return;
    for (const p of this.parts) {
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      if (this.kind === 'winter') {
        ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(120,150,190,0.5)'; ctx.shadowBlur = 2;
        ctx.beginPath(); ctx.arc(0, 0, p.size, 0, 6.28); ctx.fill();
      } else if (this.kind === 'autumn') {
        ctx.rotate(p.rot); ctx.fillStyle = ['#E8A05A', '#D9763E', '#E6C25B', '#C7643A'][Math.floor(p.hue * 4)];
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, 6.28); ctx.fill();
        ctx.strokeStyle = 'rgba(80,40,20,0.35)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-p.size, 0); ctx.lineTo(p.size, 0); ctx.stroke();
      } else {
        ctx.rotate(p.rot); ctx.fillStyle = p.hue > 0.5 ? '#FFC7D3' : '#FFDCE4';
        ctx.beginPath(); ctx.moveTo(0, -p.size * 0.6); ctx.quadraticCurveTo(p.size, -p.size * 0.4, 0, p.size * 0.7); ctx.quadraticCurveTo(-p.size, -p.size * 0.4, 0, -p.size * 0.6); ctx.fill();
      }
      ctx.restore();
    }
  }
}
