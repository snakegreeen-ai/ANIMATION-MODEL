/**
 * V29 入側の通板テーブルと、溶接ループの押上げロールの解説（PLTCM / CGL 共通）
 * 寸法・高さはモデル値。特定の実機の値ではない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    const items = function (line, areaId, L, reel) {
        const x0 = (L.LOOP_IN[0] + L.LOOP_IN[1]) / 2;
        const rise = L.LOOP_RISE.toFixed(2);
        const assist = L.LOOP_ASSIST.toFixed(2);
        const loop = function (key, label) { return { key: key, label: label, min: 0, max: 1, step: 0.05, presets: [{ name: 'なし（通板）', value: 0 }, { name: 'あり（溶接）', value: 1 }] }; };
        const eq = function (id, name, enName, shortName, description, specs, cam, actions) {
            return {
                id: id, areaId: areaId, name: name, enName: enName, shortName: shortName, floorContext: '1f', description: description,
                specs: specs.map(function (s) { return { label: s[0], value: s[1] }; }),
                cameraPos: cam[0], cameraTarget: cam[1], labelPos: cam[2], insideMill: false, actions: actions
            };
        };
        return [
            eq(line + '_entry_table', '入側通板テーブル・サイドガイド', 'Entry Threading Tables & Side Guides', '通板テーブル',
                reel + 'の出口から溶接機の先まで、ロールとロールの間で板を下から支えるテーブルです。支えが無いと、先端が垂れて次のロールの下へもぐり込んだり、板がたるんだりします。両側の黄色いサイドガイドが、板の横ずれを止めます。長い所には自由に回るロールを入れ、板の裏にきずが付くのを防ぎます。PHOTO CELLの光が通る所は、切り欠いてあります。',
                [['置く場所', '上段・下段のプロセッサー前後、シャーの前後、合流ロールの前後、溶接機の前後'], ['上面', 'パスラインのすぐ下（モデル値：板の下 約7 mm）'], ['両側', 'サイドガイド（横ずれ止め）'], ['切り欠き', 'PHOTO CELLの光の通り道']],
                [[-34.2, 5.3, 5.6], [-36.2, 3.4, 0], [-36.9, 3.75, 0.7]]),
            eq(line + '_loop_lifter', '溶接ループ押上げロール（入側・出側）', 'Weld Loop Lifting Rolls (Entry & Exit)', 'ループ押上げロール',
                '溶接の前に、板を下から少しだけ持ち上げて、ループ（たるみ）が上向きにできるように助けるロールです。溶接機の入側と出側に1本ずつあります。板の端をクランプロールで止めてから、油圧シリンダーでロールを少し上げ、板が上へふくらむ向きを決めます。ロールはそこで止まり、その先は、送り込まれた板が自分でふくらんでループになります。たるみがあると、溶接する所に引っ張る力がかからず、板の端の位置を合わせやすくなります。溶接が終わると、リールが板を巻き戻すのに合わせて下がります。下がっている間は、板を支えるテーブルのロールとして働きます。',
                [['動かし方', '油圧シリンダー×2本'], ['ロールが上がる高さ', '最大 ' + assist + ' m（モデル値）'], ['ループの高さ', '最大 ' + rise + ' m（モデル値）'], ['ロール', 'ゴム巻き φ280 mm（モデル値）'], ['案内', '門形の柱の内側のレール'], ['順番', '通板 → ロールで向きを決める → 板がふくらむ → 溶接 → 下降（ループ吸収）→ 張力 → 発進']],
                [[x0 + 2.6, 2.7, 4.6], [x0 + 0.3, 1.5, 0], [x0, L.WELD_Y + 0.35, 0.8]],
                [loop('weldLoopIn', '入側のループ（押上げロール）'), loop('weldLoopOut', '出側のループ（押上げロール）')])
        ];
    };
    const ITEMS = {
        pltcm: items('pltcm', 'pltcm_entry_area', Z.PLTCM_LAYOUT, 'ペイオフリール（POR）'),
        cgl: items('cgl', 'cgl_entry_area', Z.CGL_LAYOUT, 'ペイオフリール（POR）')
    };
    /** 機器を各ラインの区分へ加える。区分が無い項目は加えない */
    function add(areas, list, map, its) {
        if (!areas || !list || !map) return;
        its.forEach(function (it) {
            const a = areas.filter(function (q) { return q.id === it.areaId; })[0];
            if (a) Z.appendDetailEquipment(areas, a, list, map, [it]);
        });
    }
    add(Z.PLTCM_AREAS, Z.PLTCM_EQUIPMENT_LIST, Z.PLTCM_EQUIPMENT_MAP, ITEMS.pltcm);
    add(Z.CGL_AREAS, Z.CGL_EQUIPMENT_LIST, Z.CGL_EQUIPMENT_MAP, ITEMS.cgl);

    const ids = {};
    Object.keys(ITEMS).forEach(function (k) { ids[k] = Object.freeze(ITEMS[k].map(function (e) { return e.id; })); });
    Z.V29_EQUIPMENT_IDS = Object.freeze(ids);
})(window);
