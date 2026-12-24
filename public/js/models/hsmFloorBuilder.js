/**
 * V11 熱延 床・機械ピット・建屋鉄骨ビルダー
 * 床の開口は HSM_LAYOUT から求め、床板は開口を避けて自動で分割する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const B1_Y = -4.12;

    /** 床開口の一覧（炉のビーム駆動部・圧延機基礎・巻取機ピット） */
    function hsmFloorHoles() {
        const L = global.ZRM.HSM_LAYOUT;
        const F = L.FURNACE;
        const holes = [
            { key: 'furnace', x0: F.x - 2.6, x1: F.x + 2.6, z0: F.z0 + 0.5, z1: F.z1 - 0.5, depth: 1.75 },
            { key: 'r1', x0: L.R1_X - 1.75, x1: L.R1_X + 1.75, z0: -1.95, z1: 1.95, depth: 1.20 },
            { key: 'r2', x0: L.R2_X - 1.75, x1: L.R2_X + 1.75, z0: -1.95, z1: 1.95, depth: 2.30 },
            { key: 'crop', x0: L.CROP_X - 0.75, x1: L.CROP_X + 1.35, z0: -1.9, z1: 1.9, depth: 1.70 }
        ];
        L.STAND_X.forEach(function (x, i) { holes.push({ key: 'f' + (i + 1), x0: x - 1.40, x1: x + 1.40, z0: -1.85, z1: 1.85, depth: 1.90 }); });
        L.DC_X.forEach(function (x, i) { holes.push({ key: 'dc' + (i + 1), x0: x - 2.05, x1: x + 1.95, z0: -2.6, z1: 9.0, depth: 3.05 }); });
        return holes;
    }

    function buildHsmFloor(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.HSM_LAYOUT;
        const B = L.BUILDING;
        const box = Z.makeBox;
        const len = B.xMax - B.xMin;
        const cx = (B.xMin + B.xMax) / 2;
        const cz = (B.zMin + B.zMax) / 2;
        const holes = hsmFloorHoles();

        root.add(box(len, 0.25, B.zMax - B.zMin, mats.concreteMat, cx, B1_Y - 0.125, cz));
        const floorMat = mats.concreteMat.clone();
        const slab = new THREE.Group();
        Z.tileFloor(B.xMin, B.xMax, B.zMin, B.zMax, holes, function (w, d, x, z) { slab.add(box(w, 0.22, d, floorMat, x, -0.11, z)); });
        Z.compactGroup(slab);
        slab.traverse(function (m) { if (m.isMesh) { m.receiveShadow = true; ctx.floor1Meshes.push(m); } });
        root.add(slab);

        const civil = new THREE.Group();
        holes.forEach(function (h) {
            const w = h.x1 - h.x0;
            const d = h.z1 - h.z0;
            const mx = (h.x0 + h.x1) / 2;
            const mz = (h.z0 + h.z1) / 2;
            civil.add(box(w + 0.4, 0.20, d + 0.4, mats.scaleFloor, mx, -h.depth - 0.10, mz));
            [-1, 1].forEach(function (s) {
                civil.add(box(w + 0.4, h.depth - 0.02, 0.18, mats.concreteMat, mx, -h.depth / 2 - 0.01, mz + s * (d / 2 + 0.09)), box(0.18, h.depth - 0.02, d, mats.concreteMat, mx + s * (w / 2 + 0.09), -h.depth / 2 - 0.01, mz));
                if (h.key !== 'furnace') civil.add(box(w, 0.02, 0.08, mats.hazardStripe, mx, 0.006, mz + s * (d / 2 + 0.04)), box(0.08, 0.02, d + 0.16, mats.hazardStripe, mx + s * (w / 2 + 0.04), 0.006, mz));
            });
        });
        // 圧延機前の作業区画
        [[L.R1_X, 5.0, 4.6], [L.R2_X, 5.0, 4.6], [(L.STAND_X[0] + L.STAND_X[6]) / 2, 4.9, L.STAND_X[6] - L.STAND_X[0] + 5.2]].forEach(function (b) {
            const d = 3.6;
            civil.add(box(b[2], 0.015, d, mats.factoryRedFloorMat, b[0], 0.008, b[1]));
            [-d / 2, d / 2].forEach(function (dz) { civil.add(box(b[2], 0.017, 0.08, mats.lineWhite, b[0], 0.010, b[1] + dz)); });
        });
        Z.compactGroup(civil);
        root.add(civil);

        // --- 建屋鉄骨・クレーンガーダー ---
        const steel = ctx.steelFrame = Z.facilityKit.createSteelFrame(root, 12.0);
        const h = B.eave - 0.2;
        for (let x = B.xMin + 3; x <= B.xMax; x += 14) {
            [15.0, -21.0].forEach(function (z) {
                const c = Z.makeIBeam(h, 0.50, 0.40, 0.04, 0.03, mats.structureSteel, 'y');
                c.position.set(x, h / 2, z);
                steel.side(z).add(c, box(0.78, 0.05, 0.68, mats.darkSteel, x, 0.025, z), Z.makePlate([[-0.42, 0], [0.42, 0], [0.42, -0.10], [0, -0.55], [-0.42, -0.10]], 0.30, mats.structureSteel, x, L.CRANE_RAIL_Y - 0.62, z + (z > 0 ? -0.55 : 0.55)));
            });
            const rafter = Z.makeIBeam(36.4, 0.44, 0.28, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, h - 0.1, -3.0);
            steel.top.add(rafter);
        }
        [14.2, -20.2].forEach(function (z) {
            const g = Z.makeIBeam(len - 2, 0.56, 0.38, 0.04, 0.03, mats.safetyYellow, 'x');
            g.position.set(cx, L.CRANE_RAIL_Y - 0.37, z);
            steel.side(z).add(g, box(len - 2, 0.09, 0.07, mats.galvSteel, cx, L.CRANE_RAIL_Y - 0.045, z));
        });
        steel.finish();
    }

    global.ZRM.hsmFloorHoles = hsmFloorHoles;
    global.ZRM.buildHsmFloor = buildHsmFloor;
})(window);
