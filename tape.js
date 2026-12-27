// 録画を、撮っている最中からこの端末の中（IndexedDB）へ1秒ずつ残す。ページが読み込み直されても取り出せる。残すのは新しい2本だけ、外へは送らない
const KEEP = 2;
const db = () => new Promise((ok, ng) => { const q = indexedDB.open('take', 1); q.onupgradeneeded = () => { q.result.createObjectStore('m', { keyPath: 'id' }); q.result.createObjectStore('c'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
const act = async (mode, f) => { const d = await db(); try { return await new Promise((ok, ng) => { const T = d.transaction(['m', 'c'], mode), q = f(T.objectStore('m'), T.objectStore('c')); T.oncomplete = () => ok(q?.result); T.onerror = T.onabort = () => ng(T.error || Error('保存できません')); }); } finally { d.close(); } };
const span = id => IDBKeyRange.bound([id, 0], [id, Infinity]);
export const list = () => act('readonly', m => m.getAll()).then(a => a.filter(x => x.n).sort((a, b) => b.id - a.id), () => []); // 新しい順
export const drop = id => act('readwrite', (m, c) => { m.delete(id); c.delete(span(id)); });
export const saved = id => act('readwrite', m => { const q = m.get(id); q.onsuccess = () => q.result && m.put({ ...q.result, saved: true }); });
export async function load(t) { const a = await act('readonly', (m, c) => c.getAll(span(t.id))); return new File(a, t.name, { type: t.type }); }
export function start(name, type) { // 返す add に、できた分を順に渡す。書けなくなっても録画そのものは止めない
  const id = Date.now(); let n = 0, bad = null, last = (async () => { navigator.storage?.persist?.().catch(() => {}); for (const o of (await list()).slice(KEEP - 1)) await drop(o.id); })().catch(() => {});
  return { id, get bad() { return bad; }, add(b) { const k = n++; last = last.then(async () => { if (bad) return; const u = await b.arrayBuffer(); await act('readwrite', (m, c) => { c.put(u, [id, k]); m.put({ id, name, type, n: k + 1, at: id }); }); }).catch(e => { bad = e; }); return last; }, end: () => last.then(() => !bad && n > 0) };
}
