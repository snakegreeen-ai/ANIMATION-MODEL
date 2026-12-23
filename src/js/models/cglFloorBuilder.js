/**
 * V7 CGL 床・ピット・2Fデッキ・建屋鉄骨ビルダー
 * 床スラブとデッキは CGL_LAYOUT の開口寸法で自動分割する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const B1_Y = -4.12;

    /** 床開口の一覧（コイルカーピット・搬送ピット・めっきポット・水冷槽・調質圧延機基礎） */
    function cglFloorHoles() {
        const L = global.ZRM.CGL_LAYOUT;
        const h = L.PIT_HALF_W;
        const holes = [];
        [[L.TRENCH, [L.POR1.x, L.POR2.x]], [L.OUT_TRENCH, [L.TR1.x, L.TR2.x]]].forEach(function (s) {
            const T = s[0];
            s[1].forEach(function (x) { holes.push({ x0: x - h, x1: x + h, z0: -1.05, z1: T.z1 }); });
            holes.push({ x0: T.x0, x1: T.x1, z0: T.z0, z1: T.z1 });
        });
        holes.push({ x0: L.ENTRY_STATIONS[0] - 1.4, x1: L.TRENCH.x0, z0: L.ENTRY_WB_Z - 0.65, z1: L.ENTRY_WB_Z + 0.65 });
        holes.push({ x0: L.OUT_TRENCH.x1, x1: L.OUT_STATIONS[3] + 0.6, z0: L.OUT_WB_Z - 0.65, z1: L.OUT_WB_Z + 0.65 });
        holes.push({ key: 'pot', x0: L.SINK_X - 1.95, x1: L.SINK_X + 2.15, z0: -1.95, z1: 1.95, depth: 1.75 });
        holes.push({ key: 'quench', x0: L.COOL_X - 0.62, x1: L.COOL_X + 1.34, z0: -1.25, z1: 1.25, depth: 1.45 });
        holes.push({ key: 'mill', x0: L.SPM_X - 1.45, x1: L.SPM_X + 1.45, z0: -1.75, z1: 1.75, depth: 1.05 });
        return holes;
    }

    function buildCglFloor(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const B = L.BUILDING;
        const box = Z.makeBox;
        const len = B.xMax - B.xMin;
        const cx = (B.xMin + B.xMax) / 2;
        const holes = cglFloorHoles();

        root.add(box(len, 0.25, B.zMax - B.zMin, mats.concreteMat, cx, B1_Y - 0.125, 0));
        const floorMat = mats.epoxyFloorMat.clone();
        const slab = new THREE.Group();
        Z.tileFloor(B.xMin, B.xMax, B.zMin, B.zMax, holes, function (w, d, x, z) { slab.add(box(w, 0.22, d, floorMat, x, -0.11, z)); });
        Z.compactGroup(slab);
        slab.traverse(function (m) { if (m.isMesh) { m.receiveShadow = true; ctx.floor1Meshes.push(m); } });
        root.add(slab);

        // --- 機械基礎ピット（底・側壁・縁の警告帯） ---
        const civil = new THREE.Group();
        holes.forEach(function (h) {
            if (!h.depth) return;
            const w = h.x1 - h.x0;
            const d = h.z1 - h.z0;
            const mx = (h.x0 + h.x1) / 2;
            civil.add(box(w + 0.4, 0.20, d + 0.4, mats.concreteMat, mx, -h.depth - 0.10, 0));
            [-1, 1].forEach(function (s) {
                civil.add(box(w + 0.4, h.depth - 0.02, 0.18, mats.concreteMat, mx, -h.depth / 2 - 0.01, s * (d / 2 + 0.09)), box(0.18, h.depth - 0.02, d, mats.concreteMat, mx + s * (w / 2 + 0.09), -h.depth / 2 - 0.01, 0));
                civil.add(box(w, 0.02, 0.08, mats.hazardStripe, mx, 0.006, s * (d / 2 + 0.04)), box(0.08, 0.02, d + 0.16, mats.hazardStripe, mx + s * (w / 2 + 0.04), 0.006, 0));
            });
        });
        // 作業区画（赤茶床）と区画線
        [[L.POT_X + 0.6, 6.6, 8.0], [L.SPM_X + 0.5, 11.3, 9.0], [L.WELDER_X + 1.6, 5.2, 5.4]].forEach(function (b) {
            civil.add(box(b[2], 0.015, 3.6, mats.factoryRedFloorMat, b[0], 0.008, b[1]));
            [-1.8, 1.8].forEach(function (dz) { civil.add(box(b[2], 0.017, 0.08, mats.lineWhite, b[0], 0.010, b[1] + dz)); });
            [-b[2] / 2, b[2] / 2].forEach(function (dx) { civil.add(box(0.08, 0.017, 3.6, mats.lineWhite, b[0] + dx, 0.010, b[1])); });
        });
        Z.compactGroup(civil);
        root.add(civil);

        // --- 建屋鉄骨・クレーンガーダー（中央の高層棟は柱と梁を高くする） ---
        const steel = ctx.steelFrame = Z.facilityKit.createSteelFrame(root, 11.8);
        const highA = B.highX0;
        const highB = B.highX1;
        for (let x = -54; x <= B.xMax; x += 14) {
            const hi = x > highA - 0.5 && x < highB + 0.5;
            const h = hi ? B.highEave - 0.2 : B.eave - 0.2;
            [15.0, -14.0].forEach(function (z) {
                const c = Z.makeIBeam(h, 0.48, 0.38, 0.04, 0.03, mats.structureSteel, 'y');
                c.position.set(x, h / 2, z);
                steel.side(z).add(c, box(0.75, 0.05, 0.65, mats.darkSteel, x, 0.025, z));
                const y = hi ? 18.12 : 9.12;
                steel.side(z).add(Z.makePlate([[-0.42, 0], [0.42, 0], [0.42, -0.10], [0, -0.55], [-0.42, -0.10]], 0.30, mats.structureSteel, x, y, z + (z > 0 ? -0.55 : 0.55)));
            });
            const rafter = Z.makeIBeam(29.2, 0.40, 0.26, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, h - 0.1, 0.5);
            steel.top.add(rafter);
        }
        [[B.xMin + 1.5, highA - 0.4, 9.4], [highA + 0.4, highB - 0.4, 18.4], [highB + 0.4, B.xMax - 1.5, 9.4]].forEach(function (s) {
            [14.2, -13.2].forEach(function (z) {
                const w = s[1] - s[0];
                const g = Z.makeIBeam(w, 0.54, 0.36, 0.04, 0.03, mats.safetyYellow, 'x');
                g.position.set((s[0] + s[1]) / 2, s[2], z);
                steel.side(z).add(g, box(w, 0.09, 0.07, mats.galvSteel, (s[0] + s[1]) / 2, s[2] + 0.32, z));
            });
        });
        steel.finish();

        /** 開口付きデッキ。holes は [x0,x1]（中央 z±1.02 をあける） */
        function addHoledDeck(o) {
            const d = new THREE.Group();
            const w = o.x1 - o.x0;
            const mx = (o.x0 + o.x1) / 2;
            const hs = o.holes.map(function (h) { return { x0: h[0], x1: h[1], z0: -1.02, z1: 1.02 }; });
            Z.tileFloor(o.x0, o.x1, -o.half, o.half, hs, function (a, b, x, z) { d.add(box(a, 0.05, b, mats.checkerPlate || mats.galvSteel, x, o.y - 0.025, z)); });
            [-o.half + 0.09, -1.12, 1.12, o.half - 0.09].forEach(function (z) {
                const b = Z.makeIBeam(w, 0.24, 0.16, 0.022, 0.016, mats.industrialGreenSteel, 'x');
                b.position.set(mx, o.y - 0.17, z);
                d.add(b);
            });
            const n = Math.max(1, Math.round(w / 1.2));
            for (let i = 0; i <= n; i++) {
                const x = o.x0 + 0.05 + (w - 0.1) / n * i;
                const cut = o.holes.some(function (h) { return x > h[0] - 0.05 && x < h[1] + 0.05; });
                if (!cut) d.add(box(0.09, 0.14, o.half * 2 - 0.2, mats.industrialGreenSteel, x, o.y - 0.13, 0));
                else [-1, 1].forEach(function (s) { d.add(box(0.09, 0.14, o.half - 1.1, mats.industrialGreenSteel, x, o.y - 0.13, s * (o.half + 1.1) / 2)); });
            }
            [-1, 1].forEach(function (s) {
                d.add(Z.makeHandrail([o.x0 + 0.05, o.y, s * (o.half - 0.06)], [o.x1 - 0.05, o.y, s * (o.half - 0.06)], 1.05, mats.safetyYellow), box(w, 0.12, 0.02, mats.safetyYellow, mx, o.y + 0.06, s * (o.half - 0.05)));
            });
            o.cols.forEach(function (x) {
                [-1, 1].forEach(function (s) {
                    const c = Z.makeIBeam(o.y - 0.28, 0.26, 0.24, 0.026, 0.018, mats.industrialGreenSteel, 'y');
                    c.position.set(x, (o.y - 0.28) / 2, s * (o.half - 0.18));
                    d.add(c, box(0.46, 0.04, 0.46, mats.darkSteel, x, 0.02, s * (o.half - 0.18)));
                });
            });
            Z.compactGroup(d);
            root.add(d);
        }
        const HD = L.HEARTH_PITCH;
        ctx.units.addDeck({ x0: -40.45, x1: -33.4, y: 2.55, half: 1.62, cols: [-39.75, -35.75, -33.65] });
        addHoledDeck({
            x0: L.RISER1_X - 0.75, x1: 11.0, y: L.DECK_Y, half: 2.65, cols: [-11.6, -7.2, -4.9, 0.0, 3.0, 6.2, 10.6],
            holes: [[L.RISER1_X - 0.60, L.RISER1_X + 0.45], [L.DIP_X - 0.55, L.DIP_X + HD + 0.55], [L.CELL_X - 0.55, L.CELL_X + HD * 3 + 0.55]]
        });
        addHoledDeck({
            x0: L.RISER2_X - 0.75, x1: L.PINCH_X + 0.55, y: L.EXIT_DECK_Y, half: 2.55, cols: [76.6, 81.0, 85.4, 90.2],
            holes: [[L.RISER2_X - 0.60, L.RISER2_X + 0.45], [L.SHEAR_X + 0.02, L.SHEAR_X + 0.80]]
        });
    }

    global.ZRM.cglFloorHoles = cglFloorHoles;
    global.ZRM.buildCglFloor = buildCglFloor;
})(window);
