/**
 * V11 製銑・製鋼 床・建屋・共通設備ビルダー
 * コークス炉と高炉は屋外、溶銑受入れから下流は製鋼工場の建屋の中に置く
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 床開口の一覧（溶銑鍋ピット・スキップピット） */
    function steelFloorHoles() {
        const L = global.ZRM.STEEL_LAYOUT;
        const P = L.PIT;
        const K = L.SKIP;
        return [
            { key: 'ladle', x0: P.x - 1.35, x1: P.x + 1.35, z0: P.z - 1.4, z1: P.z + 1.4, depth: P.depth },
            { key: 'skip', x0: K.x0 - 1.7, x1: K.x0 + 1.75, z0: K.z - 1.6, z1: K.z + 1.6, depth: 2.3 }
        ];
    }

    function buildSteelFloor(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.STEEL_LAYOUT;
        const B = L.BUILDING;
        const box = Z.makeBox;
        const holes = steelFloorHoles();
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
                civil.add(box(w, 0.02, 0.08, mats.hazardStripe, mx, 0.006, mz + s * (d / 2 + 0.04)), box(0.08, 0.02, d + 0.16, mats.hazardStripe, mx + s * (w / 2 + 0.04), 0.006, mz));
            });
        });
        Z.compactGroup(civil);
        root.add(civil);

        // --- 建屋鉄骨・クレーンガーダー ---
        const steel = ctx.steelFrame = Z.facilityKit.createSteelFrame(root, B.eave - 1.4);
        const h = B.eave - 0.2;
        const len = B.xMax - B.shopX0;
        for (let x = B.shopX0 + 1; x <= B.xMax; x += 11.5) {
            [15.3, -16.3].forEach(function (z) {
                const c = Z.makeIBeam(h, 0.56, 0.44, 0.045, 0.034, mats.structureSteel, 'y');
                c.position.set(x, h / 2, z);
                steel.side(z).add(c, box(0.86, 0.05, 0.76, mats.darkSteel, x, 0.025, z), Z.makePlate([[-0.42, 0], [0.42, 0], [0.42, -0.10], [0, -0.60], [-0.42, -0.10]], 0.30, mats.structureSteel, x, L.CRANE_Y - 0.62, z + (z > 0 ? -0.6 : 0.6)));
            });
            const rafter = Z.makeIBeam(32.0, 0.46, 0.28, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, h - 0.1, -0.5);
            steel.top.add(rafter);
        }
        [14.2, -15.2].forEach(function (z) {
            const g = Z.makeIBeam(len - 1.5, 0.56, 0.40, 0.04, 0.03, mats.safetyYellow, 'x');
            g.position.set((B.shopX0 + B.xMax) / 2, L.CRANE_Y - 0.37, z);
            steel.side(z).add(g, box(len - 1.5, 0.09, 0.07, mats.galvSteel, (B.shopX0 + B.xMax) / 2, L.CRANE_Y - 0.045, z));
        });
        steel.finish();
    }

    function buildSteelFacility(root, mats) {
        const Z = global.ZRM;
        const K = Z.facilityKit;
        const L = Z.STEEL_LAYOUT;
        const B = L.BUILDING;
        const box = Z.makeBox;
        const signs = K.buildSigns(mats);
        const id = 'steel_building_shell';
        const shell = K.buildShell(root, mats, { xMin: B.shopX0, xMax: B.xMax, zMin: B.zMin, zMax: B.zMax, eave: B.eave, ridgeY: B.ridgeY, ridgeZ: B.ridgeZ, bay: 7, id: id, noGround: true, trussStart: B.shopX0 + 3, ends: ['none', 'full'] });
        const ap = new THREE.Group();
        ap.add(K.makeApron(mats, Object.assign({ pits: Z.elecGroundHoles(L) }, B)));
        K.markBackground(ap, true);
        Z.finishDetail(root, ap, id);

        // --- 運転室（転炉・連続鋳造） ---
        const units = Z.createLineUnits(root, mats, { entryRolls: [], processRolls: [] });
        [['bof', 'steel_pulpit_bof', 4.6], ['cc', 'steel_pulpit_cc', 4.4]].forEach(function (p) { const q = L.PULPITS[p[0]]; units.buildOperatorPulpit(q.x, q.y, q.z, p[2], 2.8, 1, p[1]); });

        // --- 取鍋の予熱装置（空の鍋を温めておく） ---
        const ph = new THREE.Group();
        const px = 16.4;
        const pz = 10.6;
        const spare = Z.createSteelLadle(mats, 'steel_ladle_heater', mats.vesselShell, mats.moltenSteel);
        spare.set(px, 1.55, pz, 0, 0);
        spare.bath.mesh.visible = false;
        root.add(spare.group);
        ph.add(box(2.4, 0.36, 0.5, mats.concreteMat, px, 0.18, pz - 0.6), box(2.4, 0.36, 0.5, mats.concreteMat, px, 0.18, pz + 0.6), box(0.34, 4.0, 0.34, mats.frameBlue, px + 1.9, 2.0, pz), box(2.5, 0.26, 0.34, mats.frameBlue, px + 0.8, 3.9, pz), Z.makePost(0.95, 0.20, mats.vesselShell, px, 2.90, pz, 36), Z.makePost(0.14, 1.0, mats.safetyOrange, px, 3.45, pz, 20), Z.makePipeRun([[px, 3.8, pz + 0.3], [px + 1.6, 4.3, pz + 0.3], [px + 2.3, 4.3, pz + 0.3], [px + 2.3, 0.3, pz + 0.3]], 0.09, mats.gasPipe));
        Z.finishDetail(root, ph, 'steel_ladle_heater');

        // --- 酸素・アルゴンのタンク ---
        const ox = new THREE.Group();
        [[-14.2, mats.stackPaint], [-11.4, mats.stackPaint], [-8.8, mats.frameTeal]].forEach(function (p, i) { const t = Z.makeVerticalTank(i === 2 ? 0.7 : 1.05, i === 2 ? 4.6 : 6.4, p[1], mats); t.position.set(p[0], 0.3, -13.0); ox.add(t); });
        ox.add(box(8.6, 0.3, 3.2, mats.concreteMat, -11.6, 0.15, -13.0), Z.makePipeRun([[-11.4, 1.0, -11.7], [-11.4, 6.6, -11.2], [-6.0, 6.6, -11.2], [-6.0, 12.6, -11.2], [2.9, 12.6, -4.0], [2.9, 12.6, -1.0]], 0.11, mats.waterPipe));
        Z.finishDetail(root, ox, 'steel_gas_tank');

        // --- 油圧・水処理 ---
        const hy = new THREE.Group();
        const hx = 45.0;
        hy.add(box(8.6, 0.10, 3.4, mats.hazardStripe, hx, 0.05, -12.8), box(8.4, 0.14, 3.2, mats.darkSteel, hx, 0.07, -12.8), Z.makeControlBox(3.0, 1.5, 1.6, mats, hx - 2.4, 0.90, -13.3));
        [0, 1.5, 3.0].forEach(function (d) { const p = Z.makePumpSet(1.25, mats, mats.frameBlue); p.position.set(hx + d - 0.2, 0.14, -13.0); hy.add(p); });
        [-3.6, -3.0, -2.4, -1.8, -1.2].forEach(function (d) { hy.add(Z.makePost(0.15, 1.7, mats.safetyOrange, hx + d, 1.0, -11.8, 22)); });
        hy.add(Z.makePipeRun([[hx + 3.6, 0.9, -13.0], [hx + 3.6, 2.6, -13.0], [hx + 3.6, 2.6, -10.4], [41.6, 2.6, -10.4], [41.6, 2.6, -2.2]], 0.07, mats.safetyOrange));
        Z.finishDetail(root, hy, 'steel_hydraulic_unit');
        const ct = new THREE.Group();
        const cx = 71.4;
        ct.add(box(7.4, 0.8, 4.0, mats.concreteMat, cx, 0.4, -12.4), box(7.0, 2.8, 3.6, mats.stackPaint, cx, 2.2, -12.4));
        [-1.75, 1.75].forEach(function (d) { ct.add(Z.makeRevolved([[1.25, 3.6], [1.05, 4.0], [1.15, 4.7], [1.10, 4.7], [1.0, 4.0], [1.2, 3.6]], mats.frameTeal, 0, null, 36).translateX(cx + d).translateZ(-12.4), box(2.0, 0.05, 0.24, mats.darkSteel, cx + d, 4.2, -12.4), box(0.24, 0.05, 2.0, mats.darkSteel, cx + d, 4.2, -12.4)); });
        for (let i = 0; i < 7; i++) ct.add(box(7.05, 0.06, 0.10, mats.darkSteel, cx, 1.1 + i * 0.32, -10.58));
        ct.add(Z.makePipeRun([[cx - 3.7, 0.6, -11.4], [cx - 5.0, 0.6, -11.4], [cx - 5.0, 2.0, -14.6], [cx - 20.0, 2.0, -14.6]], 0.20, mats.waterPipe));
        Z.finishDetail(root, ct, 'steel_cooling_tower');

        // --- 消火・安全 ---
        const fire = new THREE.Group();
        [-12, 4, 19, 38, 52, 68].forEach(function (x, i) {
            const e = i % 2 ? K.makeHydrantBox(mats, signs.hydrant) : K.makeExtinguisher(mats, signs.fire);
            e.position.set(x, 0, B.zMax - 0.4);
            e.rotation.y = Math.PI;
            fire.add(e);
        });
        const co2 = K.makeCo2Rack(mats, 10);
        co2.position.set(38.0, 0, -13.8);
        fire.add(co2);
        Z.finishDetail(root, fire, 'steel_fire_protection');
        const safe = new THREE.Group();
        K.addWalkway(safe, mats, B.shopX0 + 1, B.xMax - 6, 13.4, 1.0);
        [[44.0, 3.0, 8.0], [70.0, 7.4, 12.0]].forEach(function (f) { const e = K.makeFence(f[2], mats); e.position.set(f[0], 0, f[1]); safe.add(e); });
        const hot = Z.makeSignMaterial(['高温注意', '溶けた鉄 1500℃'], '#c9302c', '#ffffff', 1.6, 0.8);
        [[44.0, 3.05], [70.0, 7.45]].forEach(function (p) { safe.add(box(1.6, 0.8, 0.03, hot, p[0], 1.5, p[1])); });
        [[-8, 0], [22, 1], [52, 0]].forEach(function (p) { safe.add(box(4.6, 1.2, 0.05, p[1] ? signs.safety : signs.crane, p[0], 8.6, B.zMin + 0.45)); });
        Z.finishDetail(root, safe, 'steel_safety_facilities');

        K.addWorkers(root, mats, [
            [L.COKE.quenchX + 6.0, 0, 10.6, -2.4, 'point'], [L.BF.x + 7.6, L.BF.castY, -5.2, -0.9, 'stand'], [L.PIT.x - 3.2, 0, 8.6, 2.2, 'point'], [L.BOF.x + 5.2, 0, 3.4, -2.2, 'stand'],
            [L.CC.x + 3.4, L.CC.floorY, 2.2, -2.0, 'point'], [50.4, 0, 3.9, Math.PI, 'stand'], [62.6, 0, 9.6, -2.6, 'point']
        ], 'steel_workers');

        // スラブの出口（この先は熱延工場のスラブヤードへ続く）
        const gates = new THREE.Group();
        const gx = B.xMax - 0.10;
        [-1.5, 1.5].forEach(function (z) { gates.add(box(0.18, 3.0, 0.18, mats.safetyYellow, gx, 1.5, L.YARD_Z + z)); });
        gates.add(box(0.24, 0.26, 3.2, mats.safetyYellow, gx, 3.08, L.YARD_Z));
        for (let i = 0; i < 9; i++) gates.add(box(0.012, 2.7, 0.34, mats.sheetCurtain, gx + (i % 2 ? 0.03 : -0.01), 1.65, L.YARD_Z - 1.3 + i * 0.325));
        gates.add(box(10.0, 3.2, 0.16, mats.stackPaint, B.xMax + 5.1, 1.6, L.YARD_Z - 1.6), box(10.0, 3.2, 0.16, mats.stackPaint, B.xMax + 5.1, 1.6, L.YARD_Z + 1.6), box(10.0, 0.16, 3.5, mats.stackPaint, B.xMax + 5.1, 3.25, L.YARD_Z), box(0.16, 3.2, 3.2, mats.stackPaint, B.xMax + 10.1, 1.6, L.YARD_Z));
        Z.finishDetail(root, gates, id);
        gates.traverse(function (o) { if (o.isMesh) o.userData.noPick = true; });

        return { updateView: function (camera) { shell.updateView(camera); } };
    }

    global.ZRM.steelFloorHoles = steelFloorHoles;
    global.ZRM.buildSteelFloor = buildSteelFloor;
    global.ZRM.buildSteelFacility = buildSteelFacility;
})(window);
