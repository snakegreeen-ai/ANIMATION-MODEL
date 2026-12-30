/**
 * V30 電気室：大容量ドライブの純水冷却
 * 純水冷却装置（盤の種類 drv_wcu）と、コンバータ盤・インバータ盤をつなぐ天井配管。青が給水、赤が戻り。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const BLUE = '#2f6db5';
    const RED = '#b5462f';

    /** panels は electricalData.js の盤データ。冷やす相手か装置が無ければ null */
    function buildPipes(panels) {
        const T = Z.ELEC_PANEL_TYPES;
        const unit = panels.filter(function (p) { return p.type === 'drv_wcu'; })[0];
        const users = panels.filter(function (p) { return p.type === 'drv_conv' || p.type === 'drv_inv'; });
        if (!unit || !users.length) return null;
        const m = Z.createPartBatch();
        const s = Z.createPartBatch();
        const top = unit.y + T.drv_wcu.size[1];
        [[BLUE, -0.36, 2.78, 1.80], [RED, 0.36, 2.96, 2.02]].forEach(function (c, i) {
            const x = unit.x + c[1];
            const y = unit.y + c[2];
            const xs = users.map(function (p) { return p.x + (i ? 0.30 : -0.30); }).concat([x]);
            const a = Math.min.apply(null, xs);
            const b = Math.max.apply(null, xs);
            m.tube([[x, top - 0.02, unit.z], [x, y, unit.z], [x, y, c[3]]], 0.038, c[0], 0.12, 12);
            m.tube([[a, y, c[3]], [b, y, c[3]]], 0.038, c[0], 0, 12);
            users.forEach(function (p) {
                const px = p.x + (i ? 0.30 : -0.30);
                m.tube([[px, y, c[3]], [px, y, p.z + 0.16], [px, p.y + T[p.type].size[1] - 0.02, p.z + 0.16]], 0.020, c[0], 0.07, 10);
                s.cyl(0.030, 0.07, '#c9a23a', px, p.y + T[p.type].size[1] + 0.16, p.z + 0.16, 'y', 12);      // 元弁
            });
            for (let q = Math.ceil(a); q < b; q += 1.2) s.box(0.03, 3.40 - c[2], 0.03, '#8f969a', q, unit.y + (3.40 + c[2]) / 2, c[3]);     // 天井から吊る金具
            m.cyl(0.0395, 0.05, '#e9ecec', x, y, (unit.z + c[3]) / 2, 'z', 12);
        });
        return { matte: m.build(), metal: s.build() };
    }

    Z.elecCoolingKit = Object.freeze({ buildPipes: buildPipes });
})(window);
