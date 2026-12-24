/**
 * V11 熱延 建屋・共通設備ビルダー
 * 建屋・運転室・保守クレーン・油圧と潤滑の装置・スケール沈殿槽・予備ロール置場・安全設備
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildHsmFacility(root, mats) {
        const Z = global.ZRM;
        const K = Z.facilityKit;
        const L = Z.HSM_LAYOUT;
        const B = L.BUILDING;
        const box = Z.makeBox;
        const signs = K.buildSigns(mats);
        const id = 'hsm_building_shell';
        const shell = K.buildShell(root, mats, { xMin: B.xMin, xMax: B.xMax, zMin: B.zMin, zMax: B.zMax, eave: B.eave, ridgeY: B.ridgeY, ridgeZ: B.ridgeZ, bay: 7, id: id, noGround: true, trussStart: B.xMin + 3, ends: ['full', 'full'] });
        const ap = new THREE.Group();
        ap.add(K.makeApron(mats, Object.assign({ pits: Z.elecGroundHoles(L) }, B)));
        K.markBackground(ap, true);
        Z.finishDetail(root, ap, id);
        K.addPipeRack(root, mats, { x0: -58, x1: 78, y: 6.4, z: -19.4, id: 'hsm_pipe_rack' });

        // --- 運転室 ---
        const units = Z.createLineUnits(root, mats, { entryRolls: [], processRolls: [] });
        [['rough', 'hsm_pulpit_rough'], ['finish', 'hsm_pulpit_finish']].forEach(function (p) { const q = L.PULPITS[p[0]]; units.buildOperatorPulpit(q.x, q.y, q.z, 5.4, 3.0, -1, p[1]); });

        // --- 保守用天井クレーン（仕上圧延機の上） ---
        const cr = new THREE.Group();
        const cx = L.STAND_X[6] + 6.4;
        const cy = L.CRANE_RAIL_Y;
        [-1.1, 1.1].forEach(function (d) { const g = Z.makeIBeam(34.2, 0.95, 0.44, 0.045, 0.03, mats.safetyYellow, 'z'); g.position.set(cx + d, cy + 0.62, -3.0); cr.add(g, box(0.07, 0.08, 33.6, mats.galvSteel, cx + d, cy + 1.14, -3.0)); });
        [14.2, -20.2].forEach(function (z) { cr.add(box(3.8, 0.40, 0.46, mats.safetyYellow, cx, cy + 0.22, z)); [-1.4, 1.4].forEach(function (d) { cr.add(Z.makeXRoll(0.20, 0.14, mats.darkSteel, cx + d, cy + 0.20, z, 24)); }); });
        cr.add(box(2.8, 0.40, 1.9, mats.safetyOrange, cx, cy + 1.40, -11.0), Z.makeXRoll(0.36, 1.7, mats.darkSteel, cx, cy + 1.86, -11.0, 28), box(2.3, 0.34, 0.02, Z.makeSignMaterial(['保守クレーン 60t'], '#f2c21a', '#1a1a1a', 2.3, 0.34), cx, cy + 0.62, 14.14));
        [-0.18, 0.18].forEach(function (d) { cr.add(Z.makePost(0.018, 3.6, mats.darkSteel, cx + d, cy - 0.7, -11.0, 8)); });
        cr.add(box(0.62, 0.70, 0.40, mats.safetyYellow, cx, cy - 2.7, -11.0));
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 12, 26, Math.PI * 1.45), mats.darkSteel);
        hook.rotation.z = Math.PI * 0.80;
        hook.position.set(cx, cy - 3.36, -11.0);
        cr.add(hook);
        Z.finishDetail(root, cr, 'hsm_mill_crane');

        // --- 油圧装置・潤滑装置 ---
        const hy = new THREE.Group();
        const hx = 24.0;
        hy.add(box(8.6, 0.10, 3.4, mats.hazardStripe, hx, 0.05, -15.4), box(8.4, 0.14, 3.2, mats.darkSteel, hx, 0.07, -15.4), Z.makeControlBox(3.0, 1.5, 1.6, mats, hx - 2.4, 0.90, -15.9));
        [0, 1.5, 3.0].forEach(function (d) { const p = Z.makePumpSet(1.25, mats, mats.frameBlue); p.position.set(hx + d - 0.2, 0.14, -15.6); hy.add(p); });
        [-3.6, -3.0, -2.4, -1.8, -1.2].forEach(function (d) { hy.add(Z.makePost(0.15, 1.7, mats.safetyOrange, hx + d, 1.0, -14.4, 22)); });
        hy.add(Z.makePipeRun([[hx + 3.6, 0.9, -15.6], [hx + 3.6, 2.6, -15.6], [hx + 3.6, 2.6, -12.6], [hx - 8.0, 2.6, -12.6]], 0.07, mats.safetyOrange));
        Z.finishDetail(root, hy, 'hsm_hydraulic_unit');
        const lu = new THREE.Group();
        const lx = 38.0;
        const tank = Z.makeZRoll(0.95, 3.2, mats.frameTeal, lx, 1.35, -15.8, 40);
        lu.add(tank, box(2.4, 0.4, 0.3, mats.darkSteel, lx, 0.30, -14.8), box(2.4, 0.4, 0.3, mats.darkSteel, lx, 0.30, -16.8));
        [2.2, 3.9].forEach(function (d) { const p = Z.makePumpSet(1.3, mats, mats.frameTeal); p.position.set(lx + d - 0.4, 0, -15.6); lu.add(p); });
        lu.add(box(1.0, 1.7, 0.8, mats.frameTeal, lx - 2.2, 0.85, -15.6), Z.makePipeRun([[lx - 0.4, 2.2, -14.6], [lx - 0.4, 3.0, -14.6], [lx - 0.4, 3.0, -12.2], [lx - 12.0, 3.0, -12.2]], 0.10, mats.frameTeal));
        Z.finishDetail(root, lu, 'hsm_lube_unit');

        // --- スケール沈殿槽（圧延機から流した酸化膜を水と分ける） ---
        const sp = new THREE.Group();
        const sx = -14.0;
        [[-3.6, 0], [3.6, 0]].forEach(function (p) { sp.add(box(0.25, 1.1, 4.4, mats.concreteMat, sx + p[0], 0.55, -15.0)); });
        [-2.1, 2.1].forEach(function (z) { sp.add(box(7.4, 1.1, 0.25, mats.concreteMat, sx, 0.55, -15.0 + z), Z.makeHandrail([sx - 3.7, 1.1, -15.0 + z], [sx + 3.7, 1.1, -15.0 + z], 1.0, mats.safetyYellow)); });
        sp.add(box(7.0, 0.04, 4.0, mats.liquidWater || mats.waterPipe, sx, 0.78, -15.0), box(7.0, 0.10, 4.0, mats.scaleFloor, sx, 0.08, -15.0));
        // かき揚げクレーン（グラブ）
        [-3.3, 3.3].forEach(function (d) { [-2.6, 2.6].forEach(function (z) { sp.add(box(0.22, 4.2, 0.22, mats.safetyYellow, sx + d, 2.1, -15.0 + z)); }); sp.add(box(0.30, 0.34, 5.6, mats.safetyYellow, sx + d, 4.3, -15.0)); });
        sp.add(box(6.8, 0.40, 0.5, mats.safetyYellow, sx, 4.62, -15.4), box(0.9, 0.5, 0.8, mats.safetyOrange, sx + 0.8, 5.0, -15.4), Z.makePost(0.02, 2.4, mats.darkSteel, sx + 0.8, 3.5, -15.4, 8));
        [-1, 1].forEach(function (s) { const j = Z.makePlate([[0, 0], [0.55, -0.35], [0.42, -0.85], [0, -0.95]], 0.9, mats.darkSteel, 0, 0, 0); j.scale.x = s; j.position.set(sx + 0.8, 2.42, -15.4); sp.add(j); });
        Z.finishDetail(root, sp, 'hsm_scale_pit');

        // --- 予備ロール置場 ---
        const rl = new THREE.Group();
        for (let i = 0; i < 6; i++) {
            const x = 54.0 + i * 1.35;
            const set = Z.makeWorkRollSet(mats, i < 3 ? 0.38 : 0.33, 1.45, 1.0, i % 2 === 0);
            set.position.set(x, 0.02, 12.4);
            rl.add(set);
            [-0.9, 0.9].forEach(function (z) { rl.add(box(1.1, 0.24, 0.30, mats.frameTeal, x, 0.12, 12.4 + z)); });
        }
        Z.finishDetail(root, rl, 'hsm_roll_storage');

        // --- 消火・安全 ---
        const fire = new THREE.Group();
        [-88, -62, -44, -20, 2, 20, 48, 70, 94].forEach(function (x, i) {
            const e = i % 2 ? K.makeHydrantBox(mats, signs.hydrant) : K.makeExtinguisher(mats, signs.fire);
            e.position.set(x, 0, B.zMax - 0.4);
            e.rotation.y = Math.PI;
            fire.add(e);
        });
        const co2 = K.makeCo2Rack(mats, 10);
        co2.position.set(L.STAND_X[0] - 4.0, 0, -13.6);
        fire.add(co2);
        Z.finishDetail(root, fire, 'hsm_fire_protection');
        const safe = new THREE.Group();
        K.addWalkway(safe, mats, B.xMin + 1, B.xMax - 6, 14.6, 1.0);
        [[-22.0, 3.4, 10.0], [64.8, 3.2, 20.0], [-60.5, 3.4, 4.0]].forEach(function (f) { const e = K.makeFence(f[2], mats); e.position.set(f[0], 0, f[1]); safe.add(e); });
        const hot = Z.makeSignMaterial(['高温注意', '赤熱鋼 1200℃'], '#c9302c', '#ffffff', 1.6, 0.8);
        [[-22.0, 3.45], [64.8, 3.25], [-60.5, 3.45]].forEach(function (p) { safe.add(box(1.6, 0.8, 0.03, hot, p[0], 1.5, p[1])); });
        [[-46, 0], [-4, 1], [36, 0], [76, 1]].forEach(function (p) { safe.add(box(4.6, 1.2, 0.05, p[1] ? signs.safety : signs.crane, p[0], 7.6, B.zMin + 0.45)); });
        // コンベヤ・巻取機ピットの周りの手すり
        L.DC_X.forEach(function (x) { [-2.25, 2.15].forEach(function (d) { safe.add(Z.makeHandrail([x + d, 0, 2.0], [x + d, 0, 6.2], 1.05, mats.safetyYellow)); }); });
        Z.finishDetail(root, safe, 'hsm_safety_facilities');

        K.addWorkers(root, mats, [
            [L.YARD.x + 4.6, 0, 7.4, -2.5, 'point'], [L.FURNACE.x + 5.6, 0, -8.6, -Math.PI / 2, 'stand'], [L.R1_X + 4.0, 0, 7.4, -2.6, 'stand'], [L.CROP_X + 1.0, 0, 5.6, Math.PI, 'point'],
            [L.STAND_X[3] + 2.7, 0, 13.4, Math.PI, 'stand'], [L.GAUGE_X + 1.2, 0, 4.6, Math.PI, 'point'], [L.DC_X[0] + 14.4, 0, 12.0, -2.4, 'point']
        ], 'hsm_workers');

        // 出入口（スラブ台車・コイルコンベヤ）
        const gates = new THREE.Group();
        [[B.xMin, 1, 3.4, 1.7], [B.xMax, -1, L.CONVEYOR_Z + 0.2, 1.95]].forEach(function (d) {
            const x = d[0] + d[1] * 0.10;
            [-d[3], d[3]].forEach(function (z) { gates.add(box(0.18, 3.2, 0.18, mats.safetyYellow, x, 1.6, d[2] + z)); });
            gates.add(box(0.24, 0.26, d[3] * 2 + 0.2, mats.safetyYellow, x, 3.28, d[2]));
            const n = Math.round(d[3] * 2 / 0.32);
            for (let i = 0; i < n; i++) gates.add(box(0.012, 2.9, 0.34, mats.sheetCurtain, x + (i % 2 ? 0.03 : -0.01), 1.75, d[2] - d[3] + 0.2 + i * 0.32));
        });
        Z.finishDetail(root, gates, id);
        gates.traverse(function (o) { if (o.isMesh) o.userData.noPick = true; });

        return { updateView: function (camera) { shell.updateView(camera); } };
    }

    global.ZRM.buildHsmFacility = buildHsmFacility;
})(window);
