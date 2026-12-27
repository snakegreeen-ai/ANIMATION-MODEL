/**
 * V15 ラインごとの塗装色
 * 公開されている実物写真で見られる色の傾向に合わせ、共通の材質からラインごとの色違いを作る。
 *   ZRM: 淡い緑〜水色の単色塗装 ／ PLTCM: 緑の大型電動機 ／ 熱延・製銑製鋼: 煤と熱で暗くくすんだ塗装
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
        }),
        steel: Object.freeze({
            frameBlue: ['#47606e', 1.00, 0.85], frameTeal: ['#566b62', 1.00, 0.85], safetyOrange: ['#a2582f', 0.95, 0.85],
            motorBody: ['#4a6474', 0.85, 0.70], darkSteel: ['#3a3937', 0.90, 0.60]
        })
    });
    // 熱間の2ライン（製銑・製鋼／熱延）で作り足す材質の色と汚れ
    const HOT_PAINTS = Object.freeze({
        plantSteel: ['#5f5c57', 0.55, 0.60], vesselRed: ['#6b574c', 0.80, 0.85], vesselShell: ['#6b6560', 1.00, 0.50],
        furnacePaint: ['#84675a', 0.95, 0.70], castIron: ['#4d4f52', 0.90, 0.40],
        torpedoShell: ['#594a42', 0.75, 0.80], heavyGrey: ['#6f7270', 1.00, 0.60], converterShell: ['#8b8780', 1.00, 0.70]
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

    /** 熱間ラインの材質へ、煤と錆の汚れを付ける */
    function applyHotPaints(mats) {
        if (!mats || typeof mats !== 'object') return null;
        Object.keys(HOT_PAINTS).forEach(function (key) {
            if (!mats[key] || !mats[key].color) return;
            mats[key].color.set(HOT_PAINTS[key][0]);
            global.ZRM.applyWeathering(mats[key], { dirt: HOT_PAINTS[key][1], wear: HOT_PAINTS[key][2], rough: 0.5 });
        });
        return mats;
    }

    global.ZRM.LINE_PAINTS = PAINTS;
    global.ZRM.applyHotPaints = applyHotPaints;
    global.ZRM.createLinePaints = createLinePaints;
})(window);
