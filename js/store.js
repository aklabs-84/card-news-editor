// 브라우저 저장소: 작업 중인 초안과 버전 스냅샷을 IndexedDB에 둔다 (localStorage는 5MB쯤이라 이미지가 든 덱이 넘친다)
// IndexedDB를 못 쓰는 환경이면 초안만 localStorage로 대신 저장한다.
const DB = 'card-news-editor', LS_DRAFT = 'card-news-editor:deck:v1', LS_ORIG = 'card-news-editor:orig:v1';
const KEEP = 30; // 덱 하나당 버전 최대 개수 (넘으면 오래된 자동 저장부터 지운다)

const idb = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('draft');
    r.result.createObjectStore('v', { keyPath: 'id', autoIncrement: true }).createIndex('deck', 'deck');
  };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (t) => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });

/** 초안 저장: { deck, sel, orig }. 성공하면 true */
export async function saveDraft(obj) {
  try {
    const db = await idb(), t = db.transaction('draft', 'readwrite');
    t.objectStore('draft').put(obj, 'cur');
    await done(t);
    return true;
  } catch {
    try { localStorage.setItem(LS_DRAFT, JSON.stringify({ deck: obj.deck, sel: obj.sel })); localStorage.setItem(LS_ORIG, JSON.stringify(obj.orig)); return true; } catch { return false; }
  }
}
/** 초안 불러오기. IndexedDB에 없으면 예전 localStorage 저장본을 옮겨 온다. 없으면 null */
export async function loadDraft() {
  try {
    const db = await idb();
    const d = await req(db.transaction('draft').objectStore('draft').get('cur'));
    if (d?.deck?.cards?.length) return d;
  } catch { /* 아래 localStorage로 */ }
  try {
    const l = JSON.parse(localStorage.getItem(LS_DRAFT) || 'null');
    if (l?.deck?.cards?.length) {
      const old = { deck: l.deck, sel: l.sel || 0, orig: JSON.parse(localStorage.getItem(LS_ORIG) || 'null') };
      // IndexedDB에 옮겨 담았으면 예전 저장본은 지운다(IndexedDB를 못 쓰는 환경에서는 saveDraft가 localStorage에 다시 쓴다)
      if (await saveDraft(old) && await idb().then(() => true, () => false)) { localStorage.removeItem(LS_DRAFT); localStorage.removeItem(LS_ORIG); }
      return old;
    }
  } catch { /* 깨진 저장본은 무시 */ }
  return null;
}

export async function listVersions(deck) {
  try {
    const db = await idb();
    const all = await req(db.transaction('v').objectStore('v').index('deck').getAll(deck));
    return all.sort((a, b) => b.at - a.at);
  } catch { return []; }
}
/** json: 덱 JSON 문자열, kind: 'auto' | 'manual' */
export async function saveVersion(deck, json, { label = '', kind = 'manual', cards = 0 } = {}) {
  try {
    const db = await idb(), t = db.transaction('v', 'readwrite');
    t.objectStore('v').add({ deck, json, label, kind, cards, at: Date.now() });
    await done(t);
    const all = await listVersions(deck);
    if (all.length > KEEP) {
      const drop = [...all].reverse().filter((v) => v.kind === 'auto').slice(0, all.length - KEEP);
      const rest = all.length - KEEP - drop.length;
      if (rest > 0) drop.push(...[...all].reverse().filter((v) => v.kind !== 'auto').slice(0, rest));
      const t2 = db.transaction('v', 'readwrite'); drop.forEach((v) => t2.objectStore('v').delete(v.id)); await done(t2);
    }
    return true;
  } catch { return false; }
}
export async function deleteVersion(id) {
  try { const db = await idb(), t = db.transaction('v', 'readwrite'); t.objectStore('v').delete(id); await done(t); } catch { /* 무시 */ }
}
