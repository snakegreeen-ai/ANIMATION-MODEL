/**
 * V15 CGL の追加設備（公開されている実物写真・動画と見比べて追加したもの）
 * ・焼鈍炉を囲む多層の鉄骨と歩廊：各階の歩廊・折り返し階段・ダクト・ケーブルラック。炉の中が見える手前側は開けておく
 * ・入側の渡りデッキと階段：ペイオフリールの間をまたいで操作側と駆動側をつなぐ通路、緑の床鋼板、位置センサーの支柱
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const FRAME = Object.freeze({
        X: Object.freeze([11.96, 16.30, 22.18, 26.24, 30.42]),      // 柱の列（炉帯の境目に合わせ、炉の中を隠さない）
        Z_FRONT: 2.85, Z_BACK: -5.28,
        LEVELS: Object.freeze([3.6, 7.4, 11.2, 14.2]),
        MIDS: Object.freeze([5.5, 9.3]),            // 階段の踊り場と同じ高さの中間階
        TOP0: Object.freeze([11.52, 12.34]),        // 最上階は、高い建屋の壁の内側に収める
        END0: Object.freeze([11.05, 11.90]), END1: Object.freeze([30.60, 31.45])
    });
    const BRIDGE = Object.freeze({ x0: -40.05, x1: -39.05, y: 5.25, z0: -4.95, z1: 6.45 });

    /** 焼鈍炉の多層鉄骨・歩廊 */
    function buildFurnaceFrame(root, mats) {
        const box = Z.makeBox;
        const g = new THREE.Group();
        const F = FRAME;
        const blue = mats.frameBlue;
        const X0 = F.X[0];
        const X1 = F.X[F.X.length - 1];
        const TOP = F.LEVELS[3];
        const cx = (X0 + X1) / 2;
        const zc = (F.Z_FRONT + F.Z_BACK) / 2;
        const depth = F.Z_FRONT - F.Z_BACK;
        // 柱（手前は細めの角柱、奥はH形鋼）
        F.X.forEach(function (x) {
            const c = Z.makeIBeam(TOP, 0.26, 0.22, 0.024, 0.016, blue, 'y');
            c.position.set(x, TOP / 2, F.Z_BACK);
            g.add(c, box(0.18, TOP, 0.18, blue, x, TOP / 2, F.Z_FRONT));
            [F.Z_BACK, F.Z_FRONT].forEach(function (z) { g.add(box(0.46, 0.04, 0.46, mats.darkSteel, x, 0.02, z)); });
            const b = Z.makeIBeam(depth, 0.28, 0.18, 0.022, 0.014, blue, 'z');
            b.position.set(x, TOP - 0.20, zc);
            g.add(b);
        });
        // 桁。手前側は最上階だけを太くし、途中の階は細い桁だけにして炉の中を見せる
        F.LEVELS.forEach(function (y, i) {
            const top = i === 3;
            const back = Z.makeIBeam(X1 - X0, 0.22, 0.14, 0.02, 0.012, blue, 'x');
            back.position.set(cx, y - 0.18, F.Z_BACK);
            g.add(back);
            if (i > 0) g.add(box(X1 - X0, top ? 0.24 : 0.09, top ? 0.14 : 0.07, blue, cx, y - 0.16, F.Z_FRONT));
        });
        // 奥の構面の筋かい（1区画おき）
        [0, 2].forEach(function (i) {
            const ys = [0.1].concat(F.LEVELS.slice(0, 3));
            for (let k = 0; k < 3; k++) {
                g.add(Z.makeCylinderBetween([F.X[i], ys[k], F.Z_BACK], [F.X[i + 1], ys[k + 1] - 0.25, F.Z_BACK], 0.045, blue, 8));
            }
        });
        // 両端の歩廊（奥の点検架台と手前の柱をつなぐ）
        [F.LEVELS[1], F.LEVELS[2]].forEach(function (y) {
            g.add(Z.makeAccessDeck(mats, { x0: F.END0[0], x1: F.END0[1], z0: -5.52, z1: F.Z_FRONT + 0.1, y: y, rails: ['x0', 'z1'], beam: blue }));
            // 出側の端。低い階は均圧帯の屋根に当たるため、奥側だけの張り出しにする
            const zEnd = y < 8 ? -1.75 : F.Z_FRONT + 0.1;
            g.add(Z.makeAccessDeck(mats, { x0: F.END1[0], x1: F.END1[1], z0: -4.0, z1: zEnd, y: y, rails: ['x1', 'z1', 'z0'], beam: blue }));
            [[X0, F.END0[0]], [X1, F.END1[1]]].forEach(function (e) { [-3.4, F.Z_FRONT - 0.2].forEach(function (z) { g.add(box(Math.abs(e[1] - e[0]), 0.12, 0.10, blue, (e[0] + e[1]) / 2, y - 0.27, z)); }); });
            [X0, X1].forEach(function (x) { g.add(box(0.10, 0.18, depth, blue, x, y - 0.28, zc)); });
        });
        // 中間階：両端の歩廊と、奥の細い歩廊。踊り場から渡り板でつながる。燃焼空気の配管が通る所は空ける
        F.MIDS.forEach(function (y, i) {
            const back = Z.makeIBeam(X1 - X0, 0.16, 0.10, 0.016, 0.010, blue, 'x');
            back.position.set(cx, y - 0.16, F.Z_BACK);
            g.add(back);
            g.add(Z.makeAccessDeck(mats, { x0: F.END0[0], x1: F.END0[1], z0: -3.85, z1: F.Z_FRONT + 0.1, y: y, rails: ['x0', 'z1', 'z0'], beam: blue }));
            g.add(Z.makeAccessDeck(mats, { x0: F.END1[0], x1: F.END1[1], z0: -4.0, z1: i ? F.Z_FRONT + 0.1 : -2.45, y: y, rails: ['x1', 'z1', 'z0'], beam: blue }));
            [X0, X1].forEach(function (x) { g.add(box(0.10, 0.14, depth, blue, x, y - 0.24, zc)); });
            (i ? [[12.25, 18.35], [23.75, 30.45]] : [[12.25, 30.45]]).forEach(function (r) { g.add(Z.makeAccessDeck(mats, { x0: r[0], x1: r[1], z0: -5.02, z1: -4.35, y: y, rails: ['z1'], beam: blue })); });
            // 奥側の手すり。踊り場からの渡り板の所だけ開ける
            (i ? [[12.25, 13.42], [14.23, 18.35], [23.75, 30.45]] : [[12.25, 13.42], [14.23, 30.45]]).forEach(function (r) { g.add(Z.makeHandrail([r[0], y, -5.02], [r[1], y, -5.02], 1.05, mats.safetyYellow)); });
            g.add(Z.makeAccessDeck(mats, { x0: 13.42, x1: 14.23, z0: -5.53, z1: -5.02, y: y, rails: [], beam: blue }));
        });
        // 最上階の歩廊（四周）
        g.add(Z.makeAccessDeck(mats, { x0: F.TOP0[0], x1: F.END1[1], z0: F.Z_FRONT - 0.75, z1: F.Z_FRONT + 0.2, y: TOP, rails: ['z0', 'z1'], beam: blue }));
        g.add(Z.makeAccessDeck(mats, { x0: F.TOP0[0], x1: F.END1[1], z0: F.Z_BACK - 0.05, z1: F.Z_BACK + 0.95, y: TOP, rails: ['z1'], beam: blue }));
        g.add(Z.makeHandrail([F.TOP0[0], TOP, F.Z_BACK - 0.05], [F.END1[1], TOP, F.Z_BACK - 0.05], 1.05, mats.safetyYellow));
        g.add(Z.makeAccessDeck(mats, { x0: F.TOP0[0], x1: F.TOP0[1], z0: F.Z_BACK + 0.95, z1: F.Z_FRONT - 0.75, y: TOP, rails: ['x0', 'x1'], beam: blue }));
        g.add(Z.makeAccessDeck(mats, { x0: F.END1[0], x1: F.END1[1], z0: F.Z_BACK + 0.95, z1: F.Z_FRONT - 0.75, y: TOP, rails: ['x0', 'x1'], beam: blue }));
        // 折り返し階段（奥の入側寄り）と、各階への渡り
        g.add(Z.makeAccessDeck(mats, { x0: 10.95, x1: 12.10, z0: -5.52, z1: -3.95, y: F.LEVELS[0], rails: ['x0', 'z1'], beam: blue }));
        g.add(Z.makeStairTower(mats, { x0: 10.95, x1: 14.25, z: -5.95, dz: -0.95, w: 0.74, levels: [0].concat(F.LEVELS.slice(0, 3)), midOpen: true, beam: blue }).group);
        // 最上階へは、奥の点検架台からはしごで上がる
        const ld = Z.makeLadder(TOP - F.LEVELS[2] + 0.9, mats.safetyYellow, true);
        ld.position.set(28.6, F.LEVELS[2], F.Z_BACK - 0.22);
        g.add(ld);
        // 炉の上を通る角ダクト（冷却帯・予熱帯へ下りる枝つき）とケーブルラック
        const duct = mats.galvSteel;
        g.add(box(X1 - X0 - 1.0, 0.62, 0.72, duct, cx, 13.42, -2.55));
        for (let x = X0 + 0.9; x < X1 - 0.6; x += 1.45) g.add(box(0.05, 0.70, 0.80, mats.furnaceFrame, x, 13.42, -2.55));
        F.X.slice(1, 4).forEach(function (x) { [-0.42, 0.42].forEach(function (d) { g.add(box(0.03, 0.50, 0.03, mats.darkSteel, x, 13.86, -2.55 + d)); }); });
        [F.X[0] + 2.2, F.X[4] - 2.1].forEach(function (x) { g.add(box(0.50, 1.10, 0.50, duct, x, 12.56, -2.55), box(0.62, 0.05, 0.62, mats.furnaceFrame, x, 12.20, -2.55)); });
        [-0.30, 0.30].forEach(function (d) { g.add(box(X1 - X0, 0.09, 0.03, mats.galvSteel, cx, 13.42, 1.30 + d)); });
        g.add(box(X1 - X0, 0.012, 0.58, mats.galvSteel, cx, 13.385, 1.30));
        [-0.20, -0.10, 0.02, 0.15].forEach(function (d) { g.add(Z.makeXRoll(0.028, X1 - X0, mats.cableJacket, cx, 13.42, 1.30 + d, 8)); });
        F.X.forEach(function (x) { [-0.33, 0.33].forEach(function (d) { g.add(box(0.03, 0.50, 0.03, mats.darkSteel, x, 13.62, 1.30 + d)); }); });
        Z.finishDetail(root, g, 'cgl_furnace_frame');
        return FRAME;
    }

    /** 入側の渡りデッキ・緑の床鋼板・位置センサーの支柱 */
    function buildEntryBridge(root, mats) {
        const box = Z.makeBox;
        const g = new THREE.Group();
        const B = BRIDGE;
        const cx = (B.x0 + B.x1) / 2;
        const green = mats.industrialGreenSteel;
        g.add(Z.makeAccessDeck(mats, { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1, y: B.y, rails: ['x0', 'x1'], beam: mats.frameBlue, plate: green }));
        [-4.85, 3.42, 6.35].forEach(function (z) {
            [B.x0 + 0.08, B.x1 - 0.08].forEach(function (x) { g.add(box(0.15, B.y - 0.20, 0.15, mats.frameBlue, x, (B.y - 0.20) / 2, z), box(0.34, 0.03, 0.34, mats.darkSteel, x, 0.015, z)); });
            g.add(box(B.x1 - B.x0, 0.16, 0.12, mats.frameBlue, cx, B.y - 0.28, z));
        });
        // 長い区間の桁を深くする（コイルの通り道の上）
        [B.x0 + 0.05, B.x1 - 0.05].forEach(function (x) { g.add(box(0.08, 0.30, B.z1 - B.z0, mats.frameBlue, x, B.y - 0.21, (B.z0 + B.z1) / 2)); });
        g.add(Z.makeStairFlight(mats, [cx, 0, B.z1 + 4.6], [cx, B.y, B.z1], 0.80));
        g.add(Z.makeStairFlight(mats, [cx, 0, B.z0 - 4.6], [cx, B.y, B.z0], 0.80));
        // 緑の床鋼板（溶接機の操作側の通路）
        const x0 = -35.4;
        const x1 = -23.6;
        g.add(box(x1 - x0, 0.024, 1.55, green, (x0 + x1) / 2, 0.012, 2.75));
        [1.97, 3.53].forEach(function (z) { g.add(box(x1 - x0, 0.026, 0.05, mats.safetyYellow, (x0 + x1) / 2, 0.013, z)); });
        // ループの深さを見る位置センサー。黄色い箱を縦に並べた支柱
        [-29.0, -24.95].forEach(function (x, k) {
            [-1.30, 1.30].forEach(function (z) {
                const s = z > 0 ? -1 : 1;
                g.add(box(0.12, 2.90, 0.12, mats.frameBlue, x, 1.45, z), box(0.30, 0.03, 0.30, mats.darkSteel, x, 0.015, z));
                for (let i = 0; i < 6; i++) g.add(box(0.13, 0.17, 0.10, mats.safetyYellow, x, 1.35 + i * 0.27, z + s * 0.11), box(0.05, 0.05, 0.012, k ? mats.ledGreen : mats.ledRed, x, 1.35 + i * 0.27, z + s * 0.166));
                g.add(Z.makeCylinderBetween([x, 0.03, z - s * 0.09], [x, 2.80, z - s * 0.09], 0.018, mats.galvSteel, 8));
            });
        });
        Z.finishDetail(root, g, 'cgl_entry_bridge');
        return BRIDGE;
    }

    Z.CGL_FURNACE_FRAME = FRAME;
    Z.CGL_ENTRY_BRIDGE = BRIDGE;
    Z.buildCglFurnaceFrame = buildFurnaceFrame;
    Z.buildCglEntryBridge = buildEntryBridge;
})(window);
