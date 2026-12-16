// + 버튼 위에 내리는 눈·낙엽·꽃잎이 조금씩 쌓이고, 누르면 흩뿌려지며 사라짐
const LEAF = ['#E8A05A', '#D9763E', '#E6C25B', '#C7643A'];
const PETAL = ['#FFC7D3', '#FFDCE4'];

export function attachPile(btn) {
  const layer = document.createElement('span');
  layer.className = 'fab-pile'; layer.setAttribute('aria-hidden', 'true');
  btn.prepend(layer);
  const bins = new Array(7).fill(0);
  let timer = null, count = 0;
  const kind = () => document.documentElement.dataset.season || '';
  const reduce = () => document.documentElement.classList.contains('reduce-motion');

  function addOne() {
    const k = kind(); if (!k || reduce() || !btn.isConnected) return;
    if (k === 'summer') {
      // 반딧불이: 쌓이지 않고 잠깐 앉아 깜빡이다 날아감 (한 번에 3마리까지)
      if (layer.querySelectorAll('.pf-summer').length >= 3) return;
      const R0 = btn.offsetWidth / 2 || 33, x = (Math.random() - 0.5) * R0 * 1.1, top = R0 - Math.sqrt(Math.max(0, R0 * R0 - x * x));
      const f = document.createElement('i'); f.className = 'pf pf-summer';
      f.style.cssText = `left:${R0 + x - 4}px;top:${top - 6}px;width:8px;height:8px;animation-delay:${-Math.random() * 2}s`;
      layer.append(f);
      f.animate([{ opacity: 0, translate: '6px -16px' }, { opacity: 1, translate: '0 0' }], { duration: 900, easing: 'ease-out' });
      setTimeout(() => { const a = f.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '-10px -24px' }], { duration: 900, easing: 'ease-in' }); a.onfinish = () => f.remove(); }, 4000 + Math.random() * 4000);
      return;
    }
    if (count >= 16) return;
    const R = btn.offsetWidth / 2 || 33;
    // 가운데 칸일수록 잘 쌓이게
    const w = bins.map((h, i) => (1.4 - Math.abs(i - 3) / 3) / (1 + h * 0.6));
    let r = Math.random() * w.reduce((a, b) => a + b), i = 0; while ((r -= w[i]) > 0 && i < 6) i++;
    const x = (i - 3) / 3 * R * 0.62 + (Math.random() - 0.5) * 6;
    const top = R - Math.sqrt(Math.max(0, R * R - x * x));
    const size = k === 'winter' ? 9 + Math.random() * 6 : 11 + Math.random() * 5;
    const f = document.createElement('i');
    f.className = 'pf pf-' + k;
    const y = top - size * 0.55 - bins[i] * (k === 'winter' ? 3.2 : 2.2);
    f.style.cssText = `left:${R + x - size / 2}px;top:${y}px;width:${size}px;height:${k === 'winter' ? size : size * 0.55}px;` +
      (k === 'autumn' ? `background:${LEAF[Math.floor(Math.random() * 4)]};transform:rotate(${(Math.random() - 0.5) * 70}deg)` :
       k === 'spring' ? `background:${PETAL[Math.random() > 0.5 ? 1 : 0]};transform:rotate(${(Math.random() - 0.5) * 90}deg)` : '');
    f.dataset.bin = i;
    layer.append(f);
    f.animate([{ opacity: 0, translate: '0 -14px' }, { opacity: 1, translate: '0 0' }], { duration: 700, easing: 'ease-out' });
    bins[i]++; count++;
  }
  function schedule() {
    clearTimeout(timer);
    if (!btn.isConnected) return;
    const k = kind();
    timer = setTimeout(() => { addOne(); schedule(); }, k === 'winter' ? 1600 + Math.random() * 1400 : 3200 + Math.random() * 2000);
  }
  function scatter() {
    const R = btn.offsetWidth / 2 || 33;
    for (const f of [...layer.children]) {
      const cx = parseFloat(f.style.left) - R, a = Math.atan2(-1, cx / R * 1.3) + (Math.random() - 0.5) * 0.8;
      const d = 30 + Math.random() * 40;
      const an = f.animate([{ translate: '0 0', opacity: 1 }, { translate: `${Math.cos(a) * d}px ${Math.sin(a) * d - 6}px`, opacity: 0.9, offset: 0.5 },
        { translate: `${Math.cos(a) * d * 1.5}px ${Math.sin(a) * d + 30}px`, opacity: 0 }], { duration: 650 + Math.random() * 250, easing: 'cubic-bezier(.2,.7,.4,1)' });
      an.onfinish = () => f.remove();
    }
    bins.fill(0); count = 0;
  }
  btn.addEventListener('pointerdown', scatter);
  schedule();
  return { scatter };
}
