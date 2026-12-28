// 録画を、撮っている最中からこの端末の中（IndexedDB）へ1秒ずつ残す。ページが読み込み直されても取り出せる。外へは送らない
// 自分から消すのは、保存ずみで、新しい2本より古く、保存から7日たった物だけ。それも、次の録画がちゃんと残ったあと。保存していない録画は、本人が消すまで消さない
const KEEP = 2, WAIT = 7 * 864e5;
const db = () => new Promise((ok, ng) => { const q = indexedDB.open('take', 1); q.onupgradeneeded = () => { q.result.createObjectStore('m', { keyPath: 'id' }); q.result.createObjectStore('c'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
const act = async (mode, f) => { const d = await db(); try { return await new Promise((ok, ng) => { const T = d.transaction(['m', 'c'], mode), q = f(T.objectStore('m'), T.objectStore('c')); T.oncomplete = () => ok(q?.result); T.onerror = T.onabort = () => ng(T.error || Error('保存できません')); }); } finally { d.close(); } };
const span = id => IDBKeyRange.bound([id, 0], [id, Infinity]);
export const list = () => act('readonly', m => m.getAll()).then(a => a.filter(x => x.n).sort((a, b) => b.id - a.id), () => []); // 新しい順
export const drop = id => act('readwrite', (m, c) => { m.delete(id); c.delete(span(id)); });
export const saved = id => act('readwrite', m => { const q = m.get(id); q.onsuccess = () => q.result && m.put({ ...q.result, saved: Date.now() }); });
export async function tidy(now = Date.now()) { for (const o of (await list()).slice(KEEP)) if (o.saved && now - (o.saved === true ? o.at : o.saved) > WAIT) await drop(o.id); }
export const room = async () => { const e = await navigator.storage?.estimate?.().catch(() => 0); return e?.quota ? e.quota - e.usage : Infinity; }; // 残せる大きさ（目安）
export async function load(t) { const a = await act('readonly', (m, c) => c.getAll(span(t.id))); return new File(a, t.name, { type: t.type }); }
export function start(name, type) { // 返す add に、できた分を順に渡す。書けなくなっても録画そのものは止めない
  const id = Date.now(); let n = 0, bad = null, last = (async () => { navigator.storage?.persist?.().catch(() => {}); })().catch(() => {});
  return { id, get bad() { return bad; }, add(b) { const k = n++; last = last.then(async () => { if (bad) return; const u = await b.arrayBuffer(); await act('readwrite', (m, c) => { c.put(u, [id, k]); m.put({ id, name, type, n: k + 1, at: id }); }); }).catch(e => { bad = e; }); return last; }, end: () => last.then(async () => { const ok = !bad && n > 0; if (ok) await tidy().catch(() => {}); return ok; }) };
}
