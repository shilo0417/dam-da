// 폰 안 저장소 (IndexedDB). 서버 연결 전에는 모든 데이터가 여기에 저장됩니다.
const DB_NAME = 'damda';
const DB_VER = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const kv = {
  get: key => tx('kv', 'readonly', s => req(s.get(key))),
  set: (key, val) => tx('kv', 'readwrite', s => req(s.put(val, key))),
  del: key => tx('kv', 'readwrite', s => req(s.delete(key))),
};
export const imgStore = {
  get: id => tx('images', 'readonly', s => req(s.get(id))),
  set: (id, val) => tx('images', 'readwrite', s => req(s.put(val, id))),
  del: id => tx('images', 'readwrite', s => req(s.delete(id))),
  clear: () => tx('images', 'readwrite', s => req(s.clear())),
};

// 저장소가 지워지지 않게 요청 (지원하는 브라우저만)
export async function persist() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
  return false;
}
