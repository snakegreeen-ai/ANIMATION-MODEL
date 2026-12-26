/**
 * V15 ラインごとの塗装色
 * 公開されている実物写真で見られる色の傾向に合わせ、共通の材質からラインごとの色違いを作る。
 *   ZRM: 淡い緑〜水色の単色塗装 ／ PLTCM: 緑の大型電動機 ／ 熱延: 煤と熱で暗くくすんだ塗装
 * 特定の会社の設備の色を写したものではない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // [色, 汚れ, 剥がれ]
    const PAINTS = Object.freeze({
        zrm: Object.freeze({
            housingSolid: ['#8fb3a5', 0.55, 0.40], housingSplitUpper: ['#99bbae', 0.50, 0.40], housingSplitLower: ['#7fa396', 0.60, 0.40],
            frameTeal: ['#6fa797', 0.50, 0.60], frameBlue: ['#5f93ab', 0.50, 0.60]
        }),
        pltcm: Object.freeze({ motorBody: ['#3f7d68', 0.50, 0.50] }),
        hsm: Object.freeze({
            housingSolid: ['#59635c', 1.00, 0.70], frameBlue: ['#355c7a', 0.90, 0.80], frameTeal: ['#446f66', 0.90, 0.80],
            safetyOrange: ['#a94d24', 0.90, 0.85], motorBody: ['#3d647d', 0.80, 0.65], darkSteel: ['#383a3c', 0.80, 0.60]
        })
    });

    /** 共通の材質の一覧から、ラインの塗装色へ置き換えた一覧を作る（元の一覧は変えない） */
    function createLinePaints(mats, line) {
        const table = Object.prototype.hasOwnProperty.call(PAINTS, line) ? PAINTS[line] : null;
        const out = Object.assign({}, mats);
        if (!table) return out;
        Object.keys(table).forEach(function (key) {
            if (!mats[key]) return;
            const m = mats[key].clone();
            m.color.set(table[key][0]);
            m.userData = Object.assign({}, mats[key].userData);
            out[key] = global.ZRM.applyWeathering(m, { dirt: table[key][1], wear: table[key][2], rough: 0.5 });
        });
        return out;
    }

    global.ZRM.LINE_PAINTS = PAINTS;
    global.ZRM.createLinePaints = createLinePaints;
})(window);
