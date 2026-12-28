/**
 * V6 PLTCM 建屋床・地下ピット・高架デッキ・建屋鉄骨ビルダー
 * 床スラブは PLTCM_LAYOUT のピット寸法で自動分割する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const B1_Y = -4.12;

    /** 床開口の一覧（コイルカーピット・搬送ピット・ルーパー・ミル基礎・ロール組替台車のピット） */
    function pltcmFloorHoles() {
        const L = global.ZRM.PLTCM_LAYOUT;
        const h = L.PIT_HALF_W;
        const T = L.TRENCH;
        const holes = [];
        [L.POR1.x, L.POR2.x].forEach(function (x) { holes.push({ x0: x - h, x1: x + h, z0: -1.05, z1: T.z1 }); });
        holes.push({ x0: T.x0, x1: T.x1, z0: T.z0, z1: T.z1 });
        holes.push({ x0: L.ENTRY_STATIONS[0] - 1.4, x1: T.x0, z0: L.ENTRY_WB_Z - 0.65, z1: L.ENTRY_WB_Z + 0.65 });
        ['entry', 'mid', 'pre'].forEach(function (k) {
            holes.push({ x0: L.LOOPERS[k].x0 - 0.75, x1: L.LOOPERS[k].x1 + 0.75, z0: -1.65, z1: 1.65, looper: true, x2: L.LOOPERS[k].x2 });
        });
        holes.push({ x0: L.MILL_PIT.x0, x1: L.MILL_PIT.x1, z0: -L.MILL_PIT.z, z1: L.MILL_PIT.z, mill: true });
        const RP = L.RC_PIT;
        L.STAND_X.forEach(function (x) { holes.push({ x0: x - RP.half, x1: x + RP.half, z0: RP.z0, z1: RP.z1, change: true }); });
        holes.push({ x0: L.EXIT_X - h, x1: L.EXIT_X + h, z0: -1.05, z1: L.EXIT_PIT_Z1 });
        // カローゼルの旋回ピット（コイルカーピットとつながる）とベルトラッパーの縦ピット（空マンドレルの逃げより下流は、その底が開いている）
        const TP = L.TURRET_PIT;
        const MP = L.MANDREL_PIT;
        const WP = L.WRAPPER_PIT;
        holes.push({ x0: TP.x0, x1: TP.x1, z0: TP.z0, z1: -1.05 });
        holes.push({ x0: MP.x0, x1: L.EXIT_X - h, z0: -1.05, z1: MP.z1 });
        holes.push({ x0: WP.x0, x1: MP.x0, z0: -WP.z, z1: WP.z });
        holes.push({ x0: L.EXIT_X + h, x1: L.EXIT_WB_X1, z0: L.EXIT_WB_Z - 0.65, z1: L.EXIT_WB_Z + 0.65 });
        return holes;
    }

    function buildPltcmFloor(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const B = L.BUILDING;
        const box = Z.makeBox;
        const len = B.xMax - B.xMin;
        const cx = (B.xMin + B.xMax) / 2;
        const holes = pltcmFloorHoles();

        // --- 地下B1F床と1F床スラブ ---
        root.add(box(len, 0.25, B.zMax - B.zMin, mats.concreteMat, cx, B1_Y - 0.125, 0));
        const floorMat = mats.epoxyFloorMat.clone();
        const slab = new THREE.Group();
        Z.tileFloor(B.xMin, B.xMax, B.zMin, B.zMax, holes, function (w, d, x, z) { slab.add(box(w, 0.22, d, floorMat, x, -0.11, z)); });
        Z.compactGroup(slab);
        slab.traverse(function (m) { if (m.isMesh) { m.receiveShadow = true; ctx.floor1Meshes.push(m); } });
        root.add(slab);

        // --- ルーパーピット側壁・開口手すり・ミル基礎 ---
        const civil = new THREE.Group();
        holes.forEach(function (h) {
            const w = h.x1 - h.x0;
            const mx = (h.x0 + h.x1) / 2;
            if (h.looper) {
                [-1, 1].forEach(function (s) {
                    // 側壁は柱形＋下部を開放し、地下通路から内部が見える
                    // 台車の走行路は開口より下流まで床下に続くので、柱と梁も走行路の端まで設ける
                    const run = h.x2 + 0.4 - h.x0;
                    civil.add(box(run + 0.4, 0.55, 0.22, mats.concreteMat, h.x0 + run / 2, -0.50, s * 1.77));
                    for (let x = h.x0 - 0.1; x <= h.x2 + 0.51; x += (run + 0.2) / Math.max(2, Math.round(run / 2.9))) {
                        civil.add(box(0.34, -B1_Y - 0.2, 0.30, mats.concreteMat, x, B1_Y / 2 - 0.1, s * 1.80));
                    }
                    civil.add(Z.makeHandrail([h.x0, 0.0, s * 1.72], [h.x1, 0.0, s * 1.72], 1.05, mats.safetyYellow));
                    civil.add(box(w, 0.12, 0.02, mats.safetyYellow, mx, 0.06, s * 1.72));
                });
                [h.x0, h.x1].forEach(function (x) {
                    // すぐ隣にブライドルがある端は、架台に当たらない位置から手すりを始める
                    const z0 = L.BRIDLES.some(function (b) { return Math.abs(b - x) < 1.1; }) ? 1.18 : 0.80;
                    civil.add(Z.makeHandrail([x, 0, -1.72], [x, 0, -z0], 1.05, mats.safetyYellow), Z.makeHandrail([x, 0, z0], [x, 0, 1.72], 1.05, mats.safetyYellow));
                });
            } else if (h.change) {
                // ロール組替台車のピット（底・側壁・縁の注意表示）
                const d = L.RC_PIT.depth;
                const l = h.z1 - h.z0;
                const mz = (h.z0 + h.z1) / 2;
                civil.add(box(w + 0.32, 0.16, l + 0.32, mats.concreteMat, mx, -d - 0.08, mz));
                [-1, 1].forEach(function (s) {
                    civil.add(box(0.16, d - 0.22, l + 0.32, mats.concreteMat, mx + s * (w / 2 + 0.08), -0.22 - (d - 0.22) / 2, mz));
                    civil.add(box(w, d - 0.22, 0.16, mats.concreteMat, mx, -0.22 - (d - 0.22) / 2, s < 0 ? h.z0 - 0.08 : h.z1 + 0.08));
                    civil.add(box(0.09, 0.02, l, mats.hazardStripe, mx + s * (w / 2 + 0.045), 0.002, mz));
                });
                civil.add(box(w + 0.18, 0.02, 0.09, mats.hazardStripe, mx, 0.002, h.z1 + 0.045));
            } else if (h.mill) {
                [-1, 1].forEach(function (s) {
                    civil.add(box(w + 0.4, 1.35, 0.22, mats.concreteMat, mx, -0.89, s * (h.z1 + 0.11)));
                    // ハウジングを受ける長手基礎
                    civil.add(box(w + 0.2, B1_Y * -1 - 1.62, 0.95, mats.concreteMat, mx, (B1_Y - 1.62) / 2, s * 1.30));
                });
                // クーラント受けパン（中央へ勾配）
                [-1, 1].forEach(function (s) {
                    const p = box(w, 0.05, 0.92, mats.galvSteel, mx, -1.78, s * 0.42);
                    p.rotation.x = s * 0.14;
                    civil.add(p);
                });
            }
        });
        // 作業区画（赤茶床）と区画線（床の透過に合わせて一緒に透ける）
        const zone = new THREE.Group();
        const redMat = mats.factoryRedFloorMat.clone();
        const lineMat = mats.lineWhite.clone();
        [[-10.0, 6.4, 12.0], [22.0, 6.4, 12.0]].forEach(function (b) {
            const p = box(b[2], 0.015, 5.0, redMat, b[0], 0.008, b[1]);
            zone.add(p);
            [-2.5, 2.5].forEach(function (dz) { zone.add(box(b[2], 0.017, 0.08, lineMat, b[0], 0.010, b[1] + dz)); });
            [-b[2] / 2, b[2] / 2].forEach(function (dx) { zone.add(box(0.08, 0.017, 5.0, lineMat, b[0] + dx, 0.010, b[1])); });
        });
        // ミルの前の通路の線。ピットの上はフロアプレートに描いた線がつなぐ
        [-1, 0, 1, 2, 3, 4].forEach(function (i) {
            const a = i < 0 ? L.ENCLOSURE.x0 : L.STAND_X[i] + L.RC_PIT.half + 0.09;
            const b = i > 3 ? L.ENCLOSURE.x1 : L.STAND_X[i + 1] - L.RC_PIT.half - 0.09;
            L.FLOOR_PLATE.lineZ.forEach(function (z) { zone.add(box(b - a, 0.008, 0.08, lineMat, (a + b) / 2, 0.005, z)); });
        });
        Z.compactGroup(zone);
        zone.traverse(function (m) { if (m.isMesh) { m.receiveShadow = true; ctx.floor1Meshes.push(m); } });
        Z.compactGroup(civil);
        root.add(civil, zone);

        // --- 予備ロール／治具ラック（作業区画内） ---
        const rack = new THREE.Group();
        [-1.5, 1.5].forEach(function (x) { [-0.6, 0.6].forEach(function (z) { rack.add(box(0.12, 2.3, 0.12, mats.industrialGreenSteel, x, 1.15, z)); }); });
        [0.45, 1.15, 1.85].forEach(function (y, k) {
            [-0.6, 0.6].forEach(function (z) { rack.add(box(3.1, 0.12, 0.10, mats.industrialGreenSteel, 0, y, z)); });
            for (let i = 0; i < 4 - k; i++) {
                rack.add(Z.makeZRoll(0.17, 1.44, i % 2 ? mats.chromeRoll : mats.rubberBelt, -1.1 + i * 0.62, y + 0.24, 0, 26), Z.makeZRoll(0.06, 1.90, mats.galvSteel, -1.1 + i * 0.62, y + 0.24, 0, 14));
            }
        });
        rack.position.set(24.5, 0, 7.4);
        Z.compactGroup(rack);
        root.add(rack);

        // --- 建屋鉄骨・クレーンガーダー ---
        const steel = ctx.steelFrame = Z.facilityKit.createSteelFrame(root, 11.8);
        for (let x = -54; x <= B.xMax; x += 14) {
            [15.0, -14.0].forEach(function (z) {
                const c = Z.makeIBeam(12.2, 0.48, 0.38, 0.04, 0.03, mats.structureSteel, 'y');
                c.position.set(x, 6.1, z);
                steel.side(z).add(c);
                steel.side(z).add(box(0.75, 0.05, 0.65, mats.darkSteel, x, 0.025, z));
                // クレーンガーダーを受けるブラケット
                steel.side(z).add(Z.makePlate([[-0.42, 0], [0.42, 0], [0.42, -0.10], [0, -0.55], [-0.42, -0.10]], 0.30, mats.structureSteel, x, 9.12, z + (z > 0 ? -0.55 : 0.55)));
            });
            const rafter = Z.makeIBeam(29.2, 0.40, 0.26, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, 12.1, 0.5);
            steel.top.add(rafter);
        }
        [14.2, -13.2].forEach(function (z) {
            const g = Z.makeIBeam(len - 3, 0.54, 0.36, 0.04, 0.03, mats.safetyYellow, 'x');
            g.position.set(cx, 9.4, z);
            steel.side(z).add(g, box(len - 3, 0.09, 0.07, mats.galvSteel, cx, 9.72, z));
        });
        steel.finish();

        // --- 高架デッキ ---
        const addDeck = ctx.units.addDeck;
        const hole = ctx.units.bridleHole;
        const S = L.PROCESS_SHIFT;
        addDeck(L.ENTRY_LINE.DECK);
        addDeck({ x0: L.LOOPERS.entry.x1 + 0.1, x1: 6.65 + S, y: 3.85, half: 2.65, cols: [-10.3, -4.6, 0.0, 4.6, 9.2, 13.8, 18.4, 21.0], holes: [hole(L.BRIDLES[1], 4), hole(L.BRIDLES[2], 4), hole(L.BRIDLES[3], 2)] });
        addDeck({ x0: 11.9 + S, x1: L.LOOPERS.pre.x0 - 0.1, y: 3.85, half: 2.35, cols: [12.6 + S, 15.1 + S, 17.6 + S], holes: [hole(L.BRIDLES[4], 2)] });
    }

    global.ZRM.pltcmFloorHoles = pltcmFloorHoles;
    global.ZRM.buildPltcmFloor = buildPltcmFloor;
})(window);
