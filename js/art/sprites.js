// 요소 그림을 미리 만들어 두는 캐시. 같은 요소는 한 번만 그리고 계속 재사용합니다.
import { drawElement, elementRadius, spriteExtent } from './elements.js';
import { getImage } from '../images.js';
import { store } from '../store.js';
import { FONTS } from '../palette.js';

const cache = new Map();
let gen = 0; // 설정이 바뀌면 전체 무효화
export function invalidateSprites() { gen++; cache.clear(); }

export function fontFamily() { const f = FONTS[store.state.settings.font] || FONTS.gowun; return f.family + ", 'Gowun Dodum', sans-serif"; }
export function paperColor() { return store.state.settings.theme === 'dark' ? '#2A2830' : '#FBF8F2'; }

// px: 화면 픽셀 기준 배율 (월드→화면 배율 × devicePixelRatio)
export function getSprite(el, kind, px, opt = {}) {
  const r = elementRadius(el);
  const q = Math.max(0.5, Math.ceil(px * 4) / 4); // 배율을 0.25 단위로 묶어 캐시 효율 (올림: 필요보다 작게 그려 늘어나 뿌예지지 않게)
  const img = el.img ? getImage(el.img.id) : null;
  const key = [gen, el.id, kind, el.skin || '', r, el.color, el.size, el.title, el.body, el.img ? el.img.id + el.img.op : '', !!img, opt.texture, opt.face, opt.label || 'plain', el.faceType || '', opt.locked, opt.variant || 0, q, opt.unwrapped ? 1 : 0, opt.noText ? 1 : 0, opt.dim || 0, store.state.settings.font, opt.flip ? 1 : 0, opt.xeyes ? 1 : 0].join('|');
  let c = cache.get(key);
  if (c) { cache.delete(key); cache.set(key, c); return c; }
  if (opt.peek) return null; // 이미 그려 둔 것만 (없으면 새로 그리지 않음, 0.9.11)
  const ext = r * spriteExtent(kind) + 6;
  const size = Math.ceil(ext * 2 * q);
  c = document.createElement('canvas');
  c.width = c.height = Math.max(4, size);
  // 이미지가 든 마음은 폰 메모리(CPU)에서 그림을 끝까지 완성해 둠.
  // 그래픽 처리(GPU)에 맡기면 일부 안드로이드에서 화면에 다시 그릴 때 이미지 부분이 프레임마다 빠졌다 나왔다 함 (깜빡임)
  const ctx = img ? c.getContext('2d', { willReadFrequently: true }) : c.getContext('2d');
  ctx.translate(size / 2, size / 2); ctx.scale(q, q);
  drawElement(ctx, el, kind, r, {
    texture: opt.texture, face: opt.face, font: fontFamily(), paper: paperColor(),
    img, imgOp: el.img ? el.img.op : 0, variant: opt.variant, t: kind === 'fish' ? (opt.variant || 0) * 1.57 : 0,
    locked: opt.locked, unwrapped: opt.unwrapped, flip: opt.flip, xeyes: opt.xeyes,
    text: !opt.noText, label: opt.label,
  });
  if (opt.dim) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(40,30,60,${0.07 * opt.dim})`; ctx.fillRect(0, 0, size, size); }
  c.ext = ext; // 월드 단위 반쪽 크기
  // 캔버스를 너무 많이 쌓으면 폰 메모리가 모자라 그림이 깨질 수 있어 오래된 것부터 정리
  if (cache.size > 360) { const it = cache.keys(); for (let i = 0; i < 120; i++) cache.delete(it.next().value); }
  cache.set(key, c);
  return c;
}
