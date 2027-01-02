/**
 * V30 画面が止まった時の記録と、「画面を離れていたか」の見張り
 * 止まる理由（描画装置の停止・ブラウザによるタブの休止・異常終了）は、画面の見た目だけでは区別できない。
 * 後から理由を確かめられるよう、時刻・種類・ライン・工程だけを端末の中に残す（外部へは送らない・個人情報は含めない）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const KEY = 'steelLineSim.stops';
    const MAX = 30;
    const MAX_LEN = 12000;
    const BEAT_MS = 1000;
    const GAP_MS = 6000;             // 時計がこれ以上飛んだら、スリープなどで止まっていたとみなす
    const RECENT_MS = 15000;         // 戻ってからこの間の停止は、離れていた間に起きた物として扱う
    const KINDS = Object.freeze({
        lost: '描画装置（GPU）の停止',
        restored: '描画装置の復帰',
        discard: 'ブラウザがタブを休ませた後の読み直し',
        crash: 'ページの異常終了の後の読み直し',
        reload: '復帰しないための読み直し',
        slow: '画面が長く止まった',
        reopen: 'ページの読み直し（止まった記録は無い）',
        prepare: '描画の準備のやり直し（ラインの切替ではない）'
    });

    // ページを読み直したきっかけ（ブラウザが教えてくれる種類）
    const HOW = Object.freeze({ reload: '再読み込みの操作、または自動の再読み込み', back_forward: '「戻る」「進む」', navigate: '同じタブで開き直し' });

    // 読み直す直前に、この画面で押されたキー（reloadTrace.js）
    const BY = Object.freeze({ f5: 'F5キー', ctrl_r: 'Ctrl＋R', none: 'キー操作なし' });

    const isNum = function (v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; };
    const word = function (v) { return typeof v === 'string' && v.length <= 24 ? v : null; };

    /** 保存値は書き換えられる前提で、1件ずつ検査する */
    function clean(e) {
        if (!e || typeof e !== 'object' || !Object.prototype.hasOwnProperty.call(KINDS, e.kind) || !isNum(e.at, 0, 8.64e15)) return null;
        return { at: e.at, kind: e.kind, line: word(e.line), step: Number.isInteger(e.step) && e.step >= 0 && e.step < 100 ? e.step : null, away: isNum(e.away, 0, 1e9) ? e.away : 0, sec: isNum(e.sec, 0, 1e6) ? e.sec : null, how: typeof e.how === 'string' && Object.prototype.hasOwnProperty.call(HOW, e.how) ? e.how : null, tour: e.tour === true, by: typeof e.by === 'string' && Object.prototype.hasOwnProperty.call(BY, e.by) ? e.by : null, idle: isNum(e.idle, 0, 1e6) ? e.idle : null };
    }
    function load() {
        try {
            const s = global.localStorage.getItem(KEY);
            if (typeof s !== 'string' || s.length > MAX_LEN) return [];
            const v = JSON.parse(s);
            return Array.isArray(v) ? v.slice(-MAX).map(clean).filter(Boolean) : [];
        } catch (e) { return []; }
    }
    function add(entry) {
        const e = clean(Object.assign({ at: Date.now() }, entry));
        if (!e) return false;
        try { global.localStorage.setItem(KEY, JSON.stringify(load().concat(e).slice(-MAX))); return true; } catch (err) { return false; }
    }
    function clear() { try { global.localStorage.removeItem(KEY); } catch (e) { /* 消せなくても動作は続ける */ } }

    /** 1件を文章にする */
    function textOf(e) {
        const d = new Date(e.at);
        const p = function (n) { return String(n).padStart(2, '0'); };
        const parts = [d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()), KINDS[e.kind] + (e.sec !== null ? '（' + e.sec.toFixed(1) + '秒）' : '')];
        if (e.line) parts.push(e.line.toUpperCase() + (e.step !== null ? ' 工程' + (e.step + 1) : ''));
        if (e.how) parts.push('きっかけ：' + HOW[e.how]);
        if (e.by) parts.push('直前の操作：' + BY[e.by] + (e.idle !== null ? '（最後の操作から ' + e.idle.toFixed(1) + '秒）' : '（開いてから操作なし）'));
        if (e.tour) parts.push('見学・学習の途中');
        if (e.away > 0) parts.push('直前に画面を離れていた時間 約' + Math.round(e.away) + '秒');
        return parts.join(' ／ ');
    }

    /**
     * 画面を離れていたか（タブの切替・窓の最小化・スリープ）を見張る。
     * now は試験用の時計
     */
    function createAwayWatch(now) {
        const clock = typeof now === 'function' ? now : Date.now;
        const doc = global.document;
        let hiddenAt = doc.hidden ? clock() : 0;
        let last = clock();
        let backAt = -Infinity;
        let awaySec = 0;
        const handlers = [];
        function back(sec) {
            backAt = clock();
            awaySec = sec;
            handlers.forEach(function (f) { f(sec); });
        }
        /** 時計の飛びを調べる。1秒ごとに呼ぶ */
        function beat() {
            const t = clock();
            const gap = t - last;
            last = t;
            if (!hiddenAt && gap > GAP_MS) back(gap / 1000);
        }
        function change(hidden) {
            beat();
            if (hidden) { hiddenAt = clock(); return; }
            const from = hiddenAt;
            hiddenAt = 0;
            if (from) back(Math.max(0, (clock() - from) / 1000));
        }
        doc.addEventListener('visibilitychange', function () { change(doc.hidden); });
        global.setInterval(beat, BEAT_MS);
        return {
            beat: beat, change: change,
            onBack: function (f) { if (typeof f === 'function') handlers.push(f); },
            /** 離れている間か、戻った直後か */
            isAway: function () { beat(); return Boolean(hiddenAt) || clock() - backAt < RECENT_MS; },
            /** 直前に離れていた秒数。離れていなければ 0 */
            seconds: function () { return hiddenAt ? (clock() - hiddenAt) / 1000 : clock() - backAt < RECENT_MS ? awaySec : 0; }
        };
    }

    global.ZRM.stopLog = Object.freeze({ KEY: KEY, KINDS: KINDS, load: load, add: add, clear: clear, textOf: textOf, createAwayWatch: createAwayWatch });
})(window);
