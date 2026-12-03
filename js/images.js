// 내 이미지함: 올릴 때 작게 줄여 저장하고, 편집할 때 골라 씀
import { imgStore } from './db.js';
import { store } from './store.js';
import { uid } from './util.js';

export const IMAGE_LIMIT = 30;
const cache = new Map(); // id -> ImageBitmap|HTMLImageElement
const loading = new Map();

async function blobToBitmap(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) {} }
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(blob); });
}

async function resize(file, maxSide, quality = 0.82) {
  const bmp = await blobToBitmap(file);
  const sc = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise(res => c.toBlob(b => res(b), 'image/webp', quality));
  const out = blob && blob.type === 'image/webp' ? blob : await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
  return { blob: out, w, h };
}

export async function addImages(files) {
  const st = store.state;
  const added = [];
  for (const f of files) {
    if (st.images.length >= IMAGE_LIMIT) break;
    if (!f.type.startsWith('image/')) continue;
    try {
      const big = await resize(f, 1280);
      const thumb = await resize(f, 256, 0.75);
      const id = uid();
      await imgStore.set(id, { big: big.blob, thumb: thumb.blob });
      st.images.push({ id, w: big.w, h: big.h, bytes: big.blob.size + thumb.blob.size, at: Date.now() });
      added.push(id);
    } catch (e) { console.warn('image fail', e); }
  }
  store.save(); store.emit('images');
  return added;
}

export async function removeImage(id) {
  const st = store.state;
  st.images = st.images.filter(i => i.id !== id);
  await imgStore.del(id);
  cache.delete(id); cache.delete(id + ':t');
  // 이 이미지를 쓰던 곳에서 빼기
  for (const el of Object.values(st.elements)) if (el.img && el.img.id === id) el.img = null;
  for (const sp of Object.values(st.years)) if (sp.bgImg && sp.bgImg.id === id) sp.bgImg = null;
  store.save(); store.emit('images'); store.emit('elements');
}

// 바로 쓸 수 있으면 돌려주고, 아니면 불러온 뒤 'img' 알림
export function getImage(id, thumb = false) {
  if (!id) return null;
  const key = thumb ? id + ':t' : id;
  if (cache.has(key)) return cache.get(key);
  if (!loading.has(key)) {
    loading.set(key, imgStore.get(id).then(async rec => {
      if (!rec) return null;
      const bmp = await blobToBitmap(thumb ? rec.thumb : rec.big);
      cache.set(key, bmp); store.emit('img');
      return bmp;
    }).catch(() => null));
  }
  return null;
}
export async function thumbURL(id) {
  const rec = await imgStore.get(id);
  return rec ? URL.createObjectURL(rec.thumb) : '';
}
