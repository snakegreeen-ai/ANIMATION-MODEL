/**
 * V40 ページが読み直される直前の操作
 * 残すのは「F5」「Ctrl＋R」「どちらでもない」の区別と、最後の操作からの秒数だけ。ほかのキーや入力した文字は、覚えも残しもしない。
 * 閉じる時に sessionStorage（そのタブの中だけ）へ置き、次に開いた時に1回だけ読んで消す。外部へは送らない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const KEY = 'steelLineSim.reloadTrace';
    const NEAR_MS = 3000;            // 読み直しのキーは、閉じるまでがこの間の時だけ、きっかけとみなす
    const MAX_SEC = 1e6;
    const BY = Object.freeze(['f5', 'ctrl_r', 'none']);

    /** 読み直しのキーなら種類を返す。それ以外のキーは null（中身は返さない） */
    function reloadKeyOf(e) {
        if (!e) return null;
        if (e.key === 'F5' || e.code === 'F5') return 'f5';
        const r = e.code === 'KeyR' || e.key === 'r' || e.key === 'R';
        return r && (e.ctrlKey === true || e.metaKey === true) && e.altKey !== true ? 'ctrl_r' : null;
    }
    /** 保存値は書き換えられる前提で検査する */
    function clean(v) {
        if (!v || typeof v !== 'object' || BY.indexOf(v.by) < 0) return { by: null, idle: null };
        return { by: v.by, idle: typeof v.idle === 'number' && isFinite(v.idle) && v.idle >= 0 && v.idle <= MAX_SEC ? v.idle : null };
    }
    /** 操作の時刻を覚える。now は試験用の時計 */
    function createWatch(target, now) {
        const clock = typeof now === 'function' ? now : Date.now;
        let lastAt = null;
        let by = null;
        let byAt = 0;
        const touch = function () { lastAt = clock(); };
        ['pointerdown', 'wheel', 'touchstart'].forEach(function (n) { target.addEventListener(n, touch, { capture: true, passive: true }); });
        target.addEventListener('keydown', function (e) {
            touch();
            const k = reloadKeyOf(e);
            if (k) { by = k; byAt = lastAt; }
        }, { capture: true, passive: true });
        const get = function () {
            const t = clock();
            const near = by !== null && t - byAt >= 0 && t - byAt <= NEAR_MS;
            return { by: near ? by : 'none', idle: lastAt === null ? null : Math.min(MAX_SEC, Math.max(0, Math.round((t - lastAt) / 100) / 10)) };
        };
        return {
            get: get,
            /** ページを閉じる時に呼ぶ */
            save: function () { try { global.sessionStorage.setItem(KEY, JSON.stringify(get())); return true; } catch (err) { return false; } }
        };
    }
    /** 前のページが残した物を読み、消す */
    function take() {
        try {
            const s = global.sessionStorage.getItem(KEY);
            global.sessionStorage.removeItem(KEY);
            return clean(typeof s === 'string' && s.length < 200 ? JSON.parse(s) : null);
        } catch (err) { return clean(null); }
    }

    global.ZRM.reloadTrace = Object.freeze({ KEY: KEY, BY: BY, clean: clean, createWatch: createWatch, take: take });
})(window);
