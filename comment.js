const API = 'https://youtube.googleapis.com/youtube/v3/', clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wait = (ms, sig) => new Promise(ok => { const t = setTimeout(ok, ms); sig.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
export function videoId(s) { s = (s || '').trim(); if (/^[\w-]{11}$/.test(s))
    return s; try {
    const u = new URL(/^https?:/i.test(s) ? s : 'https://' + s);
    if (!/(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname))
        return '';
    const v = u.searchParams.get('v') || (u.hostname.endsWith('youtu.be') ? u.pathname.slice(1, 12) : (u.pathname.match(/\/(?:live|video|shorts|embed)\/([\w-]{11})/) || [])[1]) || '';
    return /^[\w-]{11}$/.test(v) ? v : '';
}
catch (e) {
    return '';
} }
const WHY = { quotaExceeded: 'きょう使える回数を使いきりました。あしたの夕方（日本時間 17時ごろ、夏は16時ごろ）に戻ります。', dailyLimitExceeded: 'きょう使える回数を使いきりました。', liveChatDisabled: 'このライブは、チャットがオフになっています。', accessNotConfigured: 'かぎの設定で「YouTube Data API v3」がまだ有効になっていません。', API_KEY_INVALID: 'かぎが違うようです。貼り直してください。', API_KEY_HTTP_REFERRER_BLOCKED: 'かぎの「ウェブサイトの制限」に、このページの住所が入っていません。', API_KEY_SERVICE_BLOCKED: 'かぎの「API の制限」に、YouTube Data API v3 が入っていません。', SERVICE_DISABLED: 'かぎの設定で「YouTube Data API v3」がまだ有効になっていません。', forbidden: 'このライブのコメントは見られません。「非公開」のライブは見られないので、「限定公開」か「公開」にしてください。' };
class Err extends Error {
    constructor(why, stop) { super(WHY[why] || why); this.why = why; this.stop = stop; }
}
export class Chat {
    constructor(o) { Object.assign(this, { onmsg() { }, onstate() { }, ondel() { }, used() { }, get: (u, o) => fetch(u, o) }, o); this.on = false; }
    async call(path, q, cost, sig) {
        let r;
        this.used(cost);
        try {
            r = await this.get(API + path + '?' + new URLSearchParams(q), { headers: { 'x-goog-api-key': this.key }, signal: sig, cache: 'no-store' });
        }
        catch (e) {
            throw new Err('net');
        }
        const j = await r.json().catch(() => ({}));
        if (r.ok)
            return j;
        const e = j.error || {}, d = (e.details || []).find(x => x.reason)?.reason, w = WHY[d] ? d : e.errors?.[0]?.reason || d || 'HTTP ' + r.status;
        throw new Err(w, r.status < 500 && !['rateLimitExceeded', 'liveChatEnded', 'liveChatNotFound', 'pageTokenInvalid', 'userRateLimitExceeded'].includes(w));
    }
    stop() { this.ab?.abort(); this.on = false; }
    async start({ key, id, chan, gap = () => 5000 }) {
        this.stop();
        const ab = this.ab = new AbortController(), sig = ab.signal, live = () => !sig.aborted;
        this.on = true;
        this.key = key;
        let chat = '', page = '', first = true, bad = 0, find = 0, seen = new Set();
        this.onstate('つないでいます…', 'wait');
        while (live()) {
            try {
                if (!chat) {
                    if (!id) {
                        if (!chan)
                            throw new Err('ライブの URL を貼ってください。', true);
                        if (find++ > 12)
                            throw new Err('公開中のライブが見つかりません。ライブの URL を貼ってください。', true);
                        const s = await this.call('search', { part: 'id', channelId: chan, eventType: 'live', type: 'video', maxResults: 1 }, 100, sig);
                        id = s.items?.[0]?.id?.videoId || '';
                        if (!id) {
                            this.onstate('公開中のライブをさがしています…', 'wait');
                            await wait(30000, sig);
                            continue;
                        }
                    }
                    const v = (await this.call('videos', { part: 'snippet,liveStreamingDetails', id }, 1, sig)).items?.[0], L = v?.liveStreamingDetails;
                    if (!live())
                        return;
                    if (!v)
                        throw new Err('このライブが見つかりません。「非公開」のライブは見られないので、「限定公開」か「公開」にしてください。', true);
                    chan = v.snippet?.channelId || chan;
                    this.onfound?.({ id, chan, title: v.snippet?.title || '' });
                    if (L?.actualEndTime) {
                        if (find)
                            throw new Err('このライブは、もう終わっています。', true);
                        id = '';
                        continue;
                    }
                    if (!L?.activeLiveChatId) {
                        if (!L)
                            throw new Err('この URL は、ライブではないようです。', true);
                        this.onstate('ライブが始まるのを待っています…', 'wait');
                        await wait(15000, sig);
                        continue;
                    }
                    chat = L.activeLiveChatId;
                    page = '';
                }
                const q = { part: 'id,snippet,authorDetails', liveChatId: chat, maxResults: 200, hl: 'ja' };
                if (page)
                    q.pageToken = page;
                const j = await this.call('liveChat/messages', q, 5, sig);
                if (!live())
                    return;
                const L = [];
                for (const m of j.items || []) {
                    const s = m.snippet || {}, a = m.authorDetails || {};
                    if (s.type === 'messageDeletedEvent') {
                        this.ondel(s.messageDeletedDetails?.deletedMessageId);
                        continue;
                    }
                    if (s.type === 'userBannedEvent') {
                        this.ondel(null, s.userBannedDetails?.bannedUserDetails?.channelId);
                        continue;
                    }
                    if (s.type === 'chatEndedEvent') {
                        this.stop();
                        this.onstate('ライブが終わりました。', 'end');
                        return;
                    }
                    if (seen.has(m.id) || !s.displayMessage)
                        continue;
                    seen.add(m.id);
                    L.push({ id: m.id, ch: a.channelId, name: (a.displayName || '').replace(/^@/, ''), text: s.textMessageDetails?.messageText || s.displayMessage, own: !!a.isChatOwner, mod: !!a.isChatModerator, gift: /superChat|superSticker/i.test(s.type) ? (s.superChatDetails || s.superStickerDetails)?.amountDisplayString || 'ギフト' : '', gtext: s.superChatDetails?.userComment || '', sys: !/textMessage|superChat|superSticker/i.test(s.type), at: Date.parse(s.publishedAt) || Date.now() });
                }
                if (seen.size > 4000)
                    seen = new Set([...seen].slice(-2000));
                page = j.nextPageToken || page;
                if (bad > 2 || first)
                    this.onstate('つながっています', 'ok');
                bad = 0;
                if (L.length)
                    this.onmsg(L, first);
                first = false;
                if (j.offlineAt) {
                    this.stop();
                    this.onstate('ライブが終わりました。', 'end');
                    return;
                }
                await wait(Math.max(j.pollingIntervalMillis || 0, gap()), sig);
            }
            catch (e) {
                if (!live())
                    return;
                if (e.stop) {
                    this.stop();
                    this.onstate(e.message, 'err');
                    return;
                }
                if (e.why === 'liveChatEnded') {
                    this.stop();
                    this.onstate('ライブが終わりました。', 'end');
                    return;
                }
                if (e.why === 'pageTokenInvalid')
                    page = '';
                if (e.why === 'liveChatNotFound')
                    chat = '';
                if (++bad === 3)
                    this.onstate('コメントが途切れています。つなぎ直しています…', 'lost');
                await wait(Math.min(60000, 4000 * 2 ** Math.min(bad, 4)), sig);
            }
        }
    }
}
export const yomi = s => { s = s.replace(/https?:\/\/\S+/gi, '、リンク、').replace(/:[\w-]+:/g, '').replace(/[wｗ]{2,}/gi, 'わらわら').replace(/([^a-zａ-ｚ])[wｗ]$/i, '$1わら').replace(/[8８]{3,}/g, 'ぱちぱちぱち').replace(/\p{Extended_Pictographic}|[\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]/gu, '').replace(/(.)\1{4,}/gu, '$1$1$1').replace(/\s+/g, ' ').trim(); return [...s].length > 60 ? [...s].slice(0, 60).join('') + '、以下略' : s; };
export const line = (m, name = true) => { const n = name && m.name ? [...yomi(m.name.replace(/-[\w]{2,4}$/, ''))].slice(0, 14).join('') + 'さん。' : '', t = m.gift ? `${m.gift} のスーパーチャットです。${yomi(m.gtext || '')}` : yomi(m.text); return t ? n + t : name && n ? n + '絵文字' : ''; };
export class Reader {
    constructor({ hold = () => { }, chime = () => { }, opt }) { this.q = []; this.busy = false; this.hold = hold; this.chime = chime; this.opt = opt; this.last = ''; }
    get S() { return globalThis.speechSynthesis; }
    get ok() { return !!this.S && !!globalThis.SpeechSynthesisUtterance; }
    unlock() { if (!this.ok || this.un)
        return; this.un = 1; try {
        const u = new SpeechSynthesisUtterance('。');
        u.volume = 0;
        u.lang = 'ja-JP';
        this.S.speak(u);
    }
    catch (e) { } }
    add(ms) { const o = this.opt(); if (o.mode === 2)
        return; if (o.mode === 1 || !this.ok)
        return this.chime(); for (const m of ms) {
        const t = line(m, o.name);
        if (!t || t === this.last)
            continue;
        this.last = t;
        this.q.push(t);
    } this.next(); }
    say(t) { this.q.unshift(t); this.next(); }
    clear() { this.q = []; this.S?.cancel(); }
    async next() {
        if (this.busy || !this.q.length)
            return;
        this.busy = true;
        try {
            this.hold(true);
            this.chime();
            await new Promise(r => setTimeout(r, 420));
            while (this.q.length) {
                if (this.q.length > 5) {
                    const n = this.q.length - 3;
                    this.q.splice(0, n, `ほかに${n}件、コメントが来ています。`);
                }
                await this.one(this.q.shift());
            }
            await new Promise(r => setTimeout(r, 300));
        }
        finally {
            this.hold(false);
            this.busy = false;
        }
        if (this.q.length)
            this.next();
    }
    one(t) { return new Promise(ok => { const o = this.opt(), u = this.u = new SpeechSynthesisUtterance(t), v = this.S.getVoices().filter(v => /^ja/i.test(v.lang)); u.lang = 'ja-JP'; if (v.length)
        u.voice = v.find(x => x.localService && x.default) || v.find(x => x.localService) || v[0]; u.rate = clamp(o.rate || 1, .6, 1.6); let g; const end = () => { clearTimeout(g); u.onend = u.onerror = null; ok(); }; g = setTimeout(() => { this.S.cancel(); end(); }, 4000 + t.length * 400); u.onend = u.onerror = end; this.S.speak(u); }); }
}
