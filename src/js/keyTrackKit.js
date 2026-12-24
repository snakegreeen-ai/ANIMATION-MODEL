/**
 * V11 時間軸キット（製銑・製鋼／熱延 共用）
 * 1サイクルの通し時刻に対する「折れ線の表」から、機械の位置を求める。
 * 同じ時刻なら必ず同じ姿勢になるため、工程の切替わりで飛びや消失が起きない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function clamp01(v) { return v > 0 ? (v < 1 ? v : 1) : 0; }
    function smooth(k) { return k * k * (3 - 2 * k); }

    /**
     * keys: [[時刻, 値, 'l'（この点までを等速にする時だけ）], ...]。時刻は昇順。値は数値か、同じ長さの数値配列
     * 範囲外の時刻では、両端の値を返す
     */
    function track(keys) {
        const n = keys.length;
        const multi = Array.isArray(keys[0][1]);
        for (let i = 1; i < n; i++) if (!(keys[i][0] >= keys[i - 1][0])) throw new Error('時間軸の並びが不正です: ' + keys[i - 1][0] + ' → ' + keys[i][0]);
        return function (t) {
            if (!(t > keys[0][0])) return keys[0][1];
            if (t >= keys[n - 1][0]) return keys[n - 1][1];
            let i = 1;
            while (t > keys[i][0]) i++;
            const a = keys[i - 1];
            const b = keys[i];
            const d = b[0] - a[0];
            const k = d > 1e-9 ? (t - a[0]) / d : 1;
            const e = b[2] === 'l' ? k : smooth(k);
            if (!multi) return a[1] + (b[1] - a[1]) * e;
            return a[1].map(function (v, j) { return v + (b[1][j] - v) * e; });
        };
    }

    /** 加速 → 等速 → 減速で 0〜1 を進む。a: 加速・減速に使う時間の割合 */
    function cruise(k, a) {
        const t = clamp01(k);
        const r = Math.max(1e-6, Math.min(0.5, a));
        const v = 1 / (1 - r);
        if (t < r) return v * t * t / (2 * r);
        if (t > 1 - r) return 1 - v * (1 - t) * (1 - t) / (2 * r);
        return v * (t - r / 2);
    }

    /**
     * 工程表から通し時刻を扱う道具を作る。
     * at('工程種別', 0〜1) → 通し時刻 / total → 1周の秒数 / start[番号]
     */
    function timeline(steps) {
        const start = [];
        const index = {};
        let sum = 0;
        steps.forEach(function (s, i) { start.push(sum); index[s.type] = i; sum += s.durationSec; });
        return {
            total: sum,
            start: start,
            time: function (i, t) { return start[i] + steps[i].durationSec * t; },
            at: function (type, t) {
                const i = index[type];
                if (i === undefined) throw new Error('工程がありません: ' + type);
                return start[i] + steps[i].durationSec * t;
            }
        };
    }

    global.ZRM.keyTrack = Object.freeze({ track: track, cruise: cruise, timeline: timeline, smooth: smooth, clamp01: clamp01 });
})(window);
