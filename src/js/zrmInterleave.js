/**
 * V15 ZRM 合紙（あいし）の運転
 * ステンレスの板どうしが擦れて傷つくのを防ぐ紙を、コイルに巻く時は挟み込み、ほどく時は巻き取る。
 * 紙ロールの残量は、そのリールに巻かれた板の量だけから決まるため、途中の工程へ飛んでも姿勢が食い違わない。
 * 使わない設定の時は、紙を出さず待機姿勢のままにする。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const clamp = function (v) { return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; };
    const ramp = function (t, a, b) { const s = clamp((t - a) / (b - a)); return s * s * (3 - 2 * s); };

    /** 紙を挟まず待機している姿勢 */
    function idle() { return { remain: 1, web: 0, swap: null, stock: null }; }

    /**
     * 紙ロールを交換した後の置き場の状態。口出しと最初のパスの間に、昇降台が使用済みを地下へ下ろし、新品を載せて戻る
     * used: 使い終わったロールの残量。戻り値 { down:下がった割合, oldK・newK:使用済み・新品が載っている割合, used }。補充が済んでいれば null
     */
    function restock(step, t, pass, used) {
        if (step.type === 'threading') return { down: 0, oldK: 1, newK: 0, used: clamp(used) };
        if (step.type !== 'rolling' || pass !== 1 || t >= 0.80) return null;
        return { down: ramp(t, 0.08, 0.36) * (1 - ramp(t, 0.52, 0.80)), oldK: 1 - ramp(t, 0.37, 0.43), newK: ramp(t, 0.44, 0.50), used: clamp(used) };
    }
    function usedRemain(V, rightSleeve) {
        return rightSleeve ? [1 - V.SMALL, 1 - V.PRODUCT] : [1 - V.SMALL - V.REWOUND, 1 - V.SCRAP];
    }

    /**
     * 左右の紙ロールの状態を返す。
     * remain: 紙ロールの残量 0〜1、web: 紙がコイルまで届いている割合 0〜1、swap: 紙ロール交換の進み 0〜1（交換中以外は null）
     * @param {object} step 工程、rate: 工程の進み、frac: { ltr, rtr } リールに巻かれた量、cycle: 何本目のコイルか
     */
    function interleavePose(step, rate, frac, cycle, rightSleeve) {
        const time = Z.zrmGripTime(step, clamp(rate) * step.durationSec);
        const t = time.dur > 0 ? clamp(time.sec / time.dur) : clamp(rate);      // グリッパーの作業の時間を除いた進み
        const V = Z.ZRM_FINISH_VOLUME;
        const l = clamp(frac && frac.ltr);
        const r = clamp(frac && frac.rtr);
        const L = idle();
        const R = idle();
        const pass = step.passInfo ? step.passInfo.pass : 0;
        const used = usedRemain(V, rightSleeve);
        if (cycle > 0) {
            L.stock = restock(step, t, pass, used[0]);
            R.stock = restock(step, t, pass, used[1]);
        }
        switch (step.type) {
        case 'loading':
            // 前のコイルが紙を挟んだまま出て行った分、新しい紙ロールへ交換する
            if (cycle > 0) {
                L.swap = R.swap = clamp((t - 0.03) / 0.94);
                L.remain = used[0];
                R.remain = used[1];
            }
            break;
        case 'threading':
            R.remain = 1 - r;
            break;
        case 'rolling':
            L.remain = 1 - l;
            R.remain = 1 - r;
            R.web = pass === 1 ? ramp(t, 0, 0.05) : 1;
            L.web = pass === 1 ? 0 : (pass === 2 ? ramp(t, 0, 0.05) : 1);
            break;
        case 'tail_transfer':
            L.remain = 1 - l;
            R.remain = 1 - r;
            R.web = 1;
            break;
        case 'dividing':
            L.remain = 1 - l;
            R.remain = 1 - r;
            L.web = 1 - ramp(t, 0.86, 1);
            R.web = 1;
            break;
        case 'unload_small':
            L.remain = 1 - V.SMALL;
            R.remain = 1 - V.PRODUCT;
            R.web = rightSleeve ? 1 - ramp(t, 0.84, 1) : 1;
            break;
        case 'rewind':
            L.remain = 1 - V.SMALL - l;
            R.remain = 1 - r;
            L.web = ramp(t, 0.51, 0.55) * (1 - ramp(t, 0.97, 1));
            R.web = 1 - ramp(t, 0.95, 1);
            break;
        case 'unload_left':
            L.remain = 1 - V.SMALL - V.REWOUND;
            R.remain = 1 - V.SCRAP;
            break;
        case 'unloading':
            L.remain = 1 - V.SMALL;
            R.remain = 1 - V.PRODUCT;
            break;
        default:
            break;
        }
        L.remain = clamp(L.remain);
        R.remain = clamp(R.remain);
        return { ltr: L, rtr: R };
    }

    Z.zrmInterleavePose = interleavePose;
    Z.zrmInterleaveIdle = function () { return { ltr: idle(), rtr: idle() }; };
})(window);
