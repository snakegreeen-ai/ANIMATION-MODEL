/**
 * V15 熱延の追加設備（公開されている実物写真・動画と見比べて追加したもの）
 * 巻取機まわりの歩廊と駆動機：通板テーブルの両側の歩廊・渡り橋・階段、ピンチロールの大型電動機と減速機、押付けシリンダー
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const GALLERY = Object.freeze({ x0: 78.05, x1: 91.35, y: 1.95, zi: 1.76, zo: 2.66, cross: Object.freeze([84.25, 85.15]), legs: Object.freeze([78.3, 84.05, 86.05, 91.1]) });

    function buildHsmCoilerGallery(root, mats) {
        const L = Z.HSM_LAYOUT;
        const G = GALLERY;
        const box = Z.makeBox;
        const blue = mats.frameBlue;
        const g = new THREE.Group();
        const plate = mats.checkerPlate || mats.galvSteel;
        const cut = G.cross;
        [-1, 1].forEach(function (s) {
            const z0 = s > 0 ? G.zi : -G.zo;
            const z1 = s > 0 ? G.zo : -G.zi;
            const inner = s > 0 ? 'z0' : 'z1';
            const outer = s > 0 ? 'z1' : 'z0';
            // 内側の手すりは、渡り橋の所だけ切る
            [[G.x0, cut[0], [inner, outer, 'x0']], [cut[0], cut[1], [outer]], [cut[1], G.x1, [inner, outer]]].forEach(function (r) {
                g.add(Z.makeAccessDeck(mats, { x0: r[0], x1: r[1], z0: z0, z1: z1, y: G.y, rails: r[2], beam: blue, plate: plate }));
            });
            // 床の開口（コイルの通り道）をまたぐため、桁を深くする
            [z0 + 0.05, z1 - 0.05].forEach(function (z) {
                g.add(box(G.x1 - G.x0, 0.24, 0.09, blue, (G.x0 + G.x1) / 2, G.y - 0.17, z));
                G.legs.forEach(function (x) { g.add(box(0.14, G.y - 0.28, 0.14, blue, x, (G.y - 0.28) / 2, z), box(0.30, 0.03, 0.30, mats.darkSteel, x, 0.015, z)); });
            });
            g.add(Z.makeStairFlight(mats, [G.x1 + 1.95, 0, s * (G.zi + G.zo) / 2], [G.x1, G.y, s * (G.zi + G.zo) / 2], 0.74));
        });
        g.add(Z.makeAccessDeck(mats, { x0: cut[0], x1: cut[1], z0: -G.zi, z1: G.zi, y: G.y, rails: ['x0', 'x1'], beam: blue, plate: plate }));

        L.DC_X.forEach(function (dx, n) {
            const P = dx + L.PINCH_DX;
            const sx = P + 0.10;
            // 上ロールの駆動：スピンドル → 減速機 → 大型電動機
            g.add(Z.makeCylinderBetween([sx, L.TABLE_Y + 0.42, -1.46], [sx, 1.58, -4.05], 0.085, mats.galvSteel, 16));
            [[L.TABLE_Y + 0.43, -1.62], [1.57, -3.92]].forEach(function (p) { g.add(Z.makeZRoll(0.16, 0.26, mats.darkSteel, sx, p[0], p[1], 20)); });
            g.add(box(1.34, 1.90, 0.86, blue, sx, 1.17, -4.50), box(1.46, 0.10, 0.98, blue, sx, 1.62, -4.50), box(1.62, 0.22, 1.10, mats.darkSteel, sx, 0.11, -4.50));
            [-0.52, 0.52].forEach(function (d) { [-4.92, -4.08].forEach(function (z) { g.add(box(0.08, 1.86, 0.05, blue, sx + d, 1.15, z)); }); });
            g.add(Z.makeZRoll(0.24, 0.10, mats.darkSteel, sx, 1.58, -4.02, 24), Z.makeZRoll(0.24, 0.10, mats.darkSteel, sx, 1.05, -4.98, 24), Z.makeZRoll(0.10, 0.60, mats.galvSteel, sx, 1.05, -5.15, 18), Z.makeZRoll(0.21, 0.30, mats.safetyYellow, sx, 1.05, -5.22, 22));
            const m = Z.makeCoolingMotor(0.52, 1.50, mats.motorBody, mats.darkSteel);
            m.position.set(sx, 1.05, -6.35);
            g.add(m, box(1.20, 0.50, 1.70, mats.concreteMat, sx, 0.25, -6.35), box(0.62, 0.50, 0.90, mats.panelPaint, sx, 1.80, -6.35));
            // 上ロールを押し付ける大型シリンダー（門形の上）
            [-0.62, 0.62].forEach(function (z) {
                const x = P - 0.22;
                g.add(Z.makePost(0.17, 0.92, mats.safetyOrange, x, 3.20, z, 26), Z.makePost(0.205, 0.10, mats.darkSteel, x, 2.79, z, 26), Z.makePost(0.205, 0.10, mats.darkSteel, x, 3.64, z, 26));
                g.add(Z.makeHose([[x + 0.18, 3.52, z], [x + 0.46, 3.62, z * 1.1], [x + 0.52, 3.10, z * 1.3], [x + 0.50, 2.76, z * 1.45]], 0.022, mats.hoseRubber, 16));
            });
            const no = Z.makeSignMaterial(['No.' + (n + 1) + ' 巻取機'], '#1f3a5a', '#ffffff', 1.3, 0.30);
            g.add(box(1.30, 0.30, 0.02, no, dx, G.y + 0.86, G.zo + 0.04));
        });
        Z.finishDetail(root, g, 'hsm_dc_gallery');
        return GALLERY;
    }

    Z.HSM_COILER_GALLERY = GALLERY;
    Z.buildHsmCoilerGallery = buildHsmCoilerGallery;
})(window);
