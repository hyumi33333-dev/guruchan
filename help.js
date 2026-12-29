const $ = i => document.getElementById(i), T0 = Date.now(), log = [], E = window.EL ||= [];
export const mask = t => { t = String(t); let k = ''; try {
    k = localStorage.getItem('gk') || '';
}
catch (e) { } for (const s of [k, location.hash.slice(1)])
    if (s && s.length > 5)
        t = t.split(s).join('（かぎ）'); return t.replace(/https?:\/\/[ab]\.upload\.youtube\.com\S*/g, '（配信の URL）').replace(/cid=[\w-]+/g, 'cid=（かぎ）').replace(/AIza[\w-]{10,}/g, '（API キー）').replace(/\b[a-z0-9]{4}(-[a-z0-9]{4}){3,}\b/gi, '（ストリームキー）').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '（メール）').replace(/#[\w-]{12,}/g, '#（かぎ）'); };
const say = t => { t = (t || '').trim(); if (!t || /^1秒に|コマ$/.test(t) || log.at(-1)?.[1] === t)
    return; log.push([Math.round((Date.now() - T0) / 1000), t]); if (log.length > 14)
    log.shift(); };
new MutationObserver(L => { for (const m of L) {
    const e = (m.target.nodeType === 3 ? m.target.parentNode : m.target)?.closest?.('#msg,#lerr,#cme,#cms,#wdm,#tms,#lvs');
    if (e)
        say(e.textContent);
} }).observe(document.body, { subtree: true, childList: true, characterData: true });
const J = f => fetch(new URL('./help/' + f, import.meta.url)).then(r => r.ok ? r : Promise.reject(r.status));
let QA = [], AI = '';
const ready = Promise.all([J('qa.json').then(r => r.json()).then(j => QA = j), J('AI.txt').then(r => r.text()).then(t => AI = t)]).catch(() => { });
const perm = async (n) => { try {
    return { granted: '許可されています', denied: '⚠️ 許可されていません', prompt: 'まだ聞いていません' }[(await navigator.permissions.query({ name: n })).state];
}
catch (e) {
    return '調べられません';
} };
export async function check() {
    const u = navigator.userAgent, os = u.match(/(?:iPhone )?OS (\d+)[_.](\d+)/), ios = /iPhone|iPad/.test(u) || /Mac/.test(u) && navigator.maxTouchPoints > 1, inapp = /Line\/|FBAN|FBAV|Instagram|TikTok|musical_ly|BytedanceWebview/i.test(u), br = /CriOS|Chrome\//.test(u) ? /Edg/.test(u) ? 'Edge' : 'Chrome' : /FxiOS|Firefox/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : 'ほか', L = [];
    const add = (n, v, ok = true) => L.push([n, v, ok]);
    add('端末', (ios ? 'iPhone・iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'ほか') + (os && ios ? '（iOS ' + (u.match(/Version\/([\d.]+)/)?.[1] || os[1] + '.' + os[2]) + '）' : ''));
    add('ブラウザ', br + (inapp ? '（⚠️ ほかのアプリの中のブラウザ。Safari か Chrome で開き直してください）' : ''), !inapp);
    add('安全なページ（https）', isSecureContext ? 'はい' : '⚠️ いいえ（カメラとマイクは使えません）', isSecureContext);
    const c = await perm('camera'), m = await perm('microphone');
    add('カメラの許可', c, !/⚠️/.test(c));
    add('マイクの許可', m, !/⚠️/.test(m));
    try {
        const d = await navigator.mediaDevices.enumerateDevices(), n = k => d.filter(x => x.kind === k).length;
        add('見つかった数', `カメラ ${n('videoinput')}・マイク ${n('audioinput')}`, n('videoinput') > 0);
    }
    catch (e) {
        add('カメラとマイク', '⚠️ 調べられません', false);
    }
    try {
        const g = document.createElement('canvas').getContext('webgl2');
        add('立体の絵を描く部品', g ? 'あります' : '⚠️ ありません（端末かブラウザが古い）', !!g);
        g?.getExtension('WEBGL_lose_context')?.loseContext();
    }
    catch (e) {
        add('立体の絵を描く部品', '⚠️ ' + e.message, false);
    }
    let lv = false;
    try {
        lv = !!self.VideoEncoder && !!self.AudioEncoder && (await VideoEncoder.isConfigSupported({ codec: 'avc1.4d0020', width: 720, height: 1280, bitrate: 3e6, framerate: 30 })).supported;
    }
    catch (e) { }
    add('ライブ用の映像を作る部品', lv ? 'あります' : 'ありません（録画は使えることがあります）', lv);
    add('録画の部品', self.MediaRecorder ? 'あります' : '⚠️ ありません', !!self.MediaRecorder);
    try {
        const e = await navigator.storage.estimate(), g = (e.quota - e.usage) / 1e9;
        add('録画を残せる場所', g.toFixed(1) + ' GB', g > 1);
    }
    catch (e) { }
    add('ネット', navigator.onLine ? 'つながっています' : '⚠️ 切れています', navigator.onLine);
    return L;
}
const hits = () => { const t = [...log.map(l => l[1]), ...E].join('\n'); return QA.filter(q => q.m && new RegExp(q.m).test(t)); };
let L0 = [];
export function text(word) {
    const L = L0, s = window.HX?.() || {};
    return mask(`カメラでキャラを動かすアプリの使い方で困っています。下の「アプリの説明」と「いまの様子」を読んで、助けてください。
・私はプログラムにくわしくありません。やさしい日本語で、1回に1つずつ、押す場所を教えてください。
・配信の URL・ストリームキー・API キー・パスワード・このアプリのかぎは、聞かないでください。私も書きません。
・分からないことは「分からない」と言ってください。推測のときは、推測だと書いてください。

【困っていること】
${word?.trim() || '（ここに、何をしたら・どうなったかを書いてください）'}

【いまの様子】（アプリが自動で調べた物）
${L.map(([n, v]) => `・${n}：${v}`).join('\n')}
${Object.entries(s).map(([n, v]) => `・${n}：${v}`).join('\n')}
・ページの場所：${location.host}${location.pathname}
・くわしい端末の名前：${navigator.userAgent}
・画面：${innerWidth}×${innerHeight}

【画面に出たお知らせ】（開いてからの秒数）
${log.map(([t, x]) => `・${t}秒：${x}`).join('\n') || '・なし'}

【中で起きたエラー】
${E.slice(-10).map(x => '・' + x).join('\n') || '・なし'}

==== ここから、アプリの説明（AI が読む物）====
${AI || '（説明を読みこめませんでした。help/AI.txt を見てください）'}`);
}
const css = document.createElement('style');
css.textContent = '#hpd{display:none;position:fixed;inset:0;background:#0009;align-items:center;justify-content:center;padding:16px;z-index:12;color:#33413d}#hpd>div{background:#fffdf8;border-radius:18px;padding:18px;max-width:440px;width:100%;max-height:100%;overflow:auto;font-size:15px;line-height:1.7}#hpd h2{font-size:18px;margin:0 0 4px}#hpd h3{font-size:15px;margin:16px 0 4px}#hpd button,#hpd a.go{display:inline-block;border:0;border-radius:99px;margin:4px 4px 0 0;padding:11px 16px;min-height:44px;font:inherit;font-size:14px;background:#e6efec;color:#33413d;text-decoration:none;cursor:pointer;box-shadow:none}#hpd #hpc{background:#c62f4b;color:#fff;font-weight:bold;width:100%;font-size:16px}#hpd textarea{width:100%;font:inherit;font-size:16px;padding:10px;border:1px solid #9bb;border-radius:10px;background:#fff;color:#33413d}#hpd details{border-top:1px solid #dbe5e1;padding:8px 0}#hpd summary{cursor:pointer;font-weight:bold}#hpd ol{margin:4px 0;padding-left:1.4em}#hpd .r{display:flex;gap:8px;border-top:1px solid #eef3f1;padding:4px 0;font-size:14px}#hpd .r span:first-child{flex:0 0 46%}#hpd .ng{color:#b3261e;font-weight:bold}#hps{min-height:1.7em;font-weight:bold;color:#2f625c;margin:4px 0}#hpb{display:none;position:fixed;left:12px;right:12px;top:40%;z-index:11;background:#fffdf8;color:#33413d;border-radius:16px;padding:16px;text-align:center;box-shadow:0 4px 20px #0006;font-size:15px}#hpb button{border:0;border-radius:99px;padding:12px 20px;font:inherit;background:#c62f4b;color:#fff;margin-top:8px}';
document.head.append(css);
const D = document.createElement('div');
D.id = 'hpd';
D.setAttribute('role', 'dialog');
D.setAttribute('aria-label', '困ったとき');
D.innerHTML = `<div><h2>困ったとき</h2><div id="hph"></div><h3>AI に聞く</h3><p style="margin:0">ふだん使っている AI（どれでも）に貼るだけの文を作ります。端末の様子とエラーは、自動で入ります。配信の URL やかぎは入りません。</p><textarea id="hpw" rows="2" aria-label="困っていること" placeholder="困っていること（例：ライブが始まらない）"></textarea><button id="hpc">AI に聞く文をコピー</button><p id="hps" role="status"></p><details><summary>コピーされる文を見る</summary><textarea id="hpt" rows="8" readonly aria-label="コピーされる文"></textarea></details><div id="hpm" hidden><h3>説明書</h3><a class="go" href="./help/index.html" target="_blank" rel="noopener">文と動画の説明書をひらく</a></div><h3>いまの様子</h3><div id="hpk">調べています…</div><h3>よくある困りごと</h3><div id="hpq"></div><button id="hpx">とじる</button></div>`;
document.body.append(D);
const B = document.createElement('div');
B.id = 'hpb';
B.innerHTML = 'うまく開けていないようです。<br><button>直し方を見る</button>';
document.body.append(B);
const card = (q, open) => { const d = document.createElement('details'), s = document.createElement('summary'), p = document.createElement('p'), o = document.createElement('ol'); d.open = open; s.textContent = q.q; p.textContent = q.why; p.style.margin = '4px 0'; for (const x of q.do) {
    const l = document.createElement('li');
    l.textContent = x;
    o.append(l);
} d.append(s, p, o); return d; };
export async function open() {
    D.style.display = 'flex';
    B.style.display = 'none';
    $('hps').textContent = '';
    await ready;
    const h = hits();
    $('hph').replaceChildren(...h.length ? [Object.assign(document.createElement('h3'), { textContent: 'さっきのお知らせに合う直し方' }), ...h.map((q, i) => card(q, !i))] : []);
    $('hpq').replaceChildren(...QA.filter(q => !h.includes(q)).map(q => card(q)));
    const L = L0 = await check();
    $('hpk').replaceChildren(...L.map(([n, v, ok]) => { const r = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'); r.className = 'r'; a.textContent = n; b.textContent = v; if (!ok)
        b.className = 'ng'; r.append(a, b); return r; }));
    $('hpt').value = text($('hpw').value);
}
$('hpw').oninput = () => { $('hpt').value = text($('hpw').value); };
$('hpc').onclick = () => { const t = $('hpt').value = text($('hpw').value), end = ok => { if (!ok) {
    $('hpt').closest('details').open = true;
    $('hpt').focus();
    $('hpt').select();
    try {
        ok = document.execCommand('copy');
    }
    catch (e) { }
} $('hps').textContent = ok ? 'コピーしました。いつもの AI を開いて、貼って送ってください。' : 'コピーできませんでした。下の文を長押しして、全部選んでコピーしてください。'; }; try {
    navigator.clipboard.writeText(t).then(() => end(true), () => end(false));
}
catch (e) {
    end(false);
} };
$('hpx').onclick = () => { D.style.display = 'none'; };
const hb = $('help');
if (hb)
    hb.onclick = open;
B.querySelector('button').onclick = open;
const stuck = () => !document.body.dataset.ready && !document.body.classList.contains('locked') && ($('msg')?.textContent || '').startsWith('読みこみ中');
setTimeout(() => { if (stuck())
    B.style.display = 'block'; }, 40000);
setInterval(() => { if (B.style.display === 'block' && !stuck())
    B.style.display = 'none';
else if (E.length && stuck() && Date.now() - T0 > 6000)
    B.style.display = 'block'; }, 3000);
fetch('./help/index.html', { method: 'HEAD' }).then(r => { document.getElementById('hpm').hidden = !r.ok; }).catch(() => { });
