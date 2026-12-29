const db = () => new Promise((ok, ng) => { const q = indexedDB.open('take', 1); q.onupgradeneeded = () => { q.result.createObjectStore('m', { keyPath: 'id' }); q.result.createObjectStore('c'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
const act = async (mode, f) => { const d = await db(); try {
    return await new Promise((ok, ng) => { const T = d.transaction(['m', 'c'], mode), q = f(T.objectStore('m'), T.objectStore('c')); T.oncomplete = () => ok(q?.result); T.onerror = T.onabort = () => ng(T.error || Error('保存できません')); });
}
finally {
    d.close();
} };
const FN = id => `take_${id}.mp4`;
const span = id => IDBKeyRange.bound([id, 0], [id, Infinity]);
export const list = () => act('readonly', m => m.getAll()).then(a => a.filter(x => x.n).sort((a, b) => b.id - a.id), () => []);
export const drop = async (id) => { await act('readwrite', (m, c) => { m.delete(id); c.delete(span(id)); }); try {
    await (await navigator.storage.getDirectory()).removeEntry(FN(id));
}
catch (e) { } };
export const saved = id => act('readwrite', m => { const q = m.get(id); q.onsuccess = () => q.result && m.put({ ...q.result, saved: true }); });
export const room = async () => { const e = await navigator.storage?.estimate?.().catch(() => 0); return e?.quota ? e.quota - e.usage : Infinity; };
export async function load(t) {
    if (t.file)
        return new File([await (await (await navigator.storage.getDirectory()).getFileHandle(FN(t.id))).getFile()], t.name, { type: t.type });
    const a = await act('readonly', (m, c) => c.getAll(span(t.id)));
    return new File(a, t.name, { type: t.type });
}
export function start(name, type) {
    const id = Date.now();
    let n = 0, bad = null, last = (async () => { navigator.storage?.persist?.().catch(() => { }); })().catch(() => { });
    return { id, get bad() { return bad; }, add(b) { const k = n++; last = last.then(async () => { if (bad)
            return; const u = await b.arrayBuffer(); await act('readwrite', (m, c) => { c.put(u, [id, k]); m.put({ id, name, type, n: k + 1, at: id }); }); }).catch(e => { bad = e; }); return last; }, end: () => last.then(() => !bad && n > 0) };
}
const WK = `let h, o = 0, q = Promise.resolve(); onmessage = e => { q = q.then(async () => { const d = e.data; try { if (d.open) { h = await (await (await navigator.storage.getDirectory()).getFileHandle(d.open, { create: true })).createSyncAccessHandle(); h.truncate(0); } else if (d.b) { const n = h.write(d.b, { at: o }); if (n !== d.b.byteLength) throw Error('空きが足りません'); o += n; h.flush(); } else { h?.close(); } postMessage({ ok: 1 }); } catch (x) { postMessage({ err: String(x.message || x) }); } }); };`;
let lastId = 0;
export function file(name, type) {
    const id = lastId = Math.max(Date.now(), lastId + 1);
    let bad = null, n = 0, wait = [];
    const w = new Worker(URL.createObjectURL(new Blob([WK], { type: 'text/javascript' }))), ask = (d, tr) => new Promise(ok => { wait.push(ok); w.postMessage(d, tr || []); });
    w.onmessage = e => { if (e.data.err)
        bad ||= Error(e.data.err); wait.shift()?.(!e.data.err); };
    w.onerror = e => { bad ||= Error(e.message || '書きこめません'); wait.splice(0).forEach(f => f(false)); };
    navigator.storage?.persist?.().catch(() => { });
    ask({ open: FN(id) });
    return { id, get bad() { return bad; }, async add(u) { if (bad)
            return; const ok = await ask({ b: u }, [u.buffer]); if (ok) {
            n++;
            if (n === 1 || n % 5 === 0)
                await act('readwrite', m => m.put({ id, name, type, n, at: id, file: true })).catch(e => { bad ||= e; });
        } }, async end() { await Promise.race([ask({ end: 1 }), new Promise(r => setTimeout(r, 8000))]); w.terminate(); return !bad && n > 0; } };
}
