// 録画を、撮っている最中からこの端末の中（IndexedDB）へ1秒ずつ残す。ページが読み込み直されても取り出せる。外へは送らない
// 自分からは消さない（「保存」を押したことは、保存できた証拠にならない）。消すのは、本人が「この録画を消す」を押したときだけ
const db = () => new Promise((ok, ng) => { const q = indexedDB.open('take', 1); q.onupgradeneeded = () => { q.result.createObjectStore('m', { keyPath: 'id' }); q.result.createObjectStore('c'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
const act = async (mode, f) => { const d = await db(); try { return await new Promise((ok, ng) => { const T = d.transaction(['m', 'c'], mode), q = f(T.objectStore('m'), T.objectStore('c')); T.oncomplete = () => ok(q?.result); T.onerror = T.onabort = () => ng(T.error || Error('保存できません')); }); } finally { d.close(); } };
const FN = id => `take_${id}.mp4`; const span = id => IDBKeyRange.bound([id, 0], [id, Infinity]);
export const list = () => act('readonly', m => m.getAll()).then(a => a.filter(x => x.n).sort((a, b) => b.id - a.id), () => []); // 新しい順
export const drop = async id => { await act('readwrite', (m, c) => { m.delete(id); c.delete(span(id)); }); try { await (await navigator.storage.getDirectory()).removeEntry(FN(id)); } catch (e) {} };
export const saved = id => act('readwrite', m => { const q = m.get(id); q.onsuccess = () => q.result && m.put({ ...q.result, saved: true }); });
export const room = async () => { const e = await navigator.storage?.estimate?.().catch(() => 0); return e?.quota ? e.quota - e.usage : Infinity; }; // 残せる大きさ（目安）
// 録画を1つのファイルとして返す。まだ小分けのままの録画は、1つずつ端末の中のファイルへ書きうつしてから開く（全部をメモリに広げると、iPhone ではページごと落ちる）。小分けの方は消さない
const disk = async t => (await (await navigator.storage.getDirectory()).getFileHandle(FN(t.id))).getFile();
export async function load(t, on) { const wrap = f => new File([f], t.name, { type: t.type }); if (t.file) return wrap(await disk(t));
  const ks = await act('readonly', (m, c) => c.getAllKeys(span(t.id))), one = k => act('readonly', (m, c) => c.get(k)); let sum = 0, w = null;
  try { w = pen(FN(t.id)); for (let i = 0; i < ks.length; i++) { const u = new Uint8Array(await one(ks[i])); sum += u.byteLength; if (!await w.ask({ b: u }, [u.buffer])) throw w.bad; on?.((i + 1) / ks.length); } await w.ask({ end: 1 }); w.stop(); const f = await disk(t); if (f.size !== sum) throw Error('大きさが合いません'); return wrap(f); }
  catch (e) { w?.stop(); const L = []; for (const k of ks) L.push(new Blob([await one(k)])); return new File(L, t.name, { type: t.type }); } }
export function start(name, type) { // 返す add に、できた分を順に渡す。書けなくなっても録画そのものは止めない
  const id = Date.now(); let n = 0, bad = null, last = (async () => { navigator.storage?.persist?.().catch(() => {}); })().catch(() => {});
  return { id, get bad() { return bad; }, add(b) { const k = n++; last = last.then(async () => { if (bad) return; const u = await b.arrayBuffer(); await act('readwrite', (m, c) => { c.put(u, [id, k]); m.put({ id, name, type, n: k + 1, at: id }); }); }).catch(e => { bad = e; }); return last; }, end: () => last.then(() => !bad && n > 0) };
}
// 長い録画（ライブ）用：1つのファイルに書き足していく。書くのは別の働き手（Worker）なので、絵は止まらない
const WK = `let h, o = 0, q = Promise.resolve(); onmessage = e => { q = q.then(async () => { const d = e.data; try { if (d.open) { h = await (await (await navigator.storage.getDirectory()).getFileHandle(d.open, { create: true })).createSyncAccessHandle(); h.truncate(0); } else if (d.b) { const n = h.write(d.b, { at: o }); if (n !== d.b.byteLength) throw Error('空きが足りません'); o += n; h.flush(); } else { h?.close(); } postMessage({ ok: 1 }); } catch (x) { postMessage({ err: String(x.message || x) }); } }); };`;
function pen(fn) { let bad = null, wait = []; const u = URL.createObjectURL(new Blob([WK], { type: 'text/javascript' })), w = new Worker(u), P = { get bad() { return bad; }, ask: (d, tr) => new Promise(ok => { if (bad && !d.end) return ok(false); wait.push(ok); w.postMessage(d, tr || []); }), stop: () => { w.terminate(); URL.revokeObjectURL(u); wait.splice(0).forEach(f => f(false)); } };
  w.onmessage = e => { if (e.data.err) bad ||= Error(e.data.err); wait.shift()?.(!e.data.err); }; w.onerror = e => { bad ||= Error(e.message || '書きこめません'); wait.splice(0).forEach(f => f(false)); }; P.ask({ open: fn }); return P; }
let lastId = 0; export function file(name, type) { const id = lastId = Math.max(Date.now(), lastId + 1), w = pen(FN(id)); let bad = null, n = 0, size = 0; navigator.storage?.persist?.().catch(() => {});
  return { id, get bad() { return bad || w.bad; }, get size() { return size; }, async add(u) { const z = u.byteLength; if (this.bad || !await w.ask({ b: u }, [u.buffer])) return false; size += z; n++; if (n === 1 || n % 5 === 0) await act('readwrite', m => m.put({ id, name, type, n, at: id, file: true })).catch(e => { bad ||= e; }); return true; }, async end() { await Promise.race([w.ask({ end: 1 }), new Promise(r => setTimeout(r, 8000))]); w.stop(); return !this.bad && n > 0; } }; }
