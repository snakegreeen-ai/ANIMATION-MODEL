/**
 * V7 CGL 建屋・共通設備ビルダー
 * 炉と冷却塔のある中央だけを高層棟とし、前後の低層棟を屋根の段差でつなぐ。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildCglFacility(root, mats) {
        const Z = global.ZRM;
        const K = Z.facilityKit;
        const L = Z.CGL_LAYOUT;
        const B = L.BUILDING;
        const box = Z.makeBox;
        const post = Z.makePost;
        const signs = K.buildSigns(mats);
        const id = 'cgl_building_shell';
        const low = { eave: B.eave, ridgeY: B.ridgeY };
        const base = { zMin: B.zMin, zMax: B.zMax, ridgeZ: 0.5, bay: 7, id: id, noGround: true };
        const shells = [
            K.buildShell(root, mats, Object.assign({}, base, { xMin: B.xMin, xMax: B.highX0, eave: B.eave, ridgeY: B.ridgeY, trussStart: -54, ends: ['full', 'none'] })),
            K.buildShell(root, mats, Object.assign({}, base, { xMin: B.highX0, xMax: B.highX1, eave: B.highEave, ridgeY: B.highRidgeY, trussStart: B.highX0 + 3, ends: [low, low] })),
            K.buildShell(root, mats, Object.assign({}, base, { xMin: B.highX1, xMax: B.xMax, eave: B.eave, ridgeY: B.ridgeY, trussStart: B.highX1 + 5, ends: ['none', 'full'] }))
        ];
        const ap = new THREE.Group();
        ap.add(K.makeApron(mats, B));
        K.markBackground(ap, true);
        Z.finishDetail(root, ap, id);

        K.addPipeRack(root, mats, { x0: -30, x1: L.ELEC_ROOM.x - L.ELEC_ROOM.w / 2 - 0.6, y: 5.3, z: -12.6, id: 'cgl_pipe_rack' });
        K.addPipeRack(root, mats, { x0: L.ELEC_ROOM.x + L.ELEC_ROOM.w / 2 + 0.6, x1: 78, y: 5.3, z: -12.6, id: 'cgl_pipe_rack' });

        // --- 高層棟のプロセスクレーン（ポットロール・浴中機器の交換用） ---
        const cr = new THREE.Group();
        const cx = L.POT_X + 3.6;
        const cy = 18.96;
        [-0.95, 0.95].forEach(function (dx) { const g = Z.makeIBeam(27.2, 0.80, 0.40, 0.04, 0.03, mats.safetyYellow, 'z'); g.position.set(cx + dx, cy + 0.36, 0.5); cr.add(g, box(0.07, 0.08, 26.6, mats.galvSteel, cx + dx, cy + 0.80, 0.5)); });
        [14.2, -13.2].forEach(function (z) { cr.add(box(3.4, 0.36, 0.42, mats.safetyYellow, cx, cy + 0.05, z)); [-1.3, 1.3].forEach(function (d) { cr.add(Z.makeZRoll(0.20, 0.14, mats.darkSteel, cx + d, cy - 0.10, z, 24)); }); });
        cr.add(box(2.4, 0.36, 1.7, mats.safetyOrange, cx, cy + 1.02, 7.0), Z.makeXRoll(0.32, 1.5, mats.darkSteel, cx, cy + 1.42, 7.0, 28), box(2.1, 0.30, 0.02, Z.makeSignMaterial(['プロセスクレーン 20t'], '#f2c21a', '#1a1a1a', 2.1, 0.30), cx, cy + 0.36, 14.12));
        [-0.12, 0.12].forEach(function (d) { cr.add(post(0.014, 7.0, mats.darkSteel, cx + d, cy - 3.0, 7.0, 6)); });
        cr.add(box(0.50, 0.55, 0.36, mats.safetyYellow, cx, cy - 6.6, 7.0));
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 12, 26, Math.PI * 1.45), mats.darkSteel);
        hook.rotation.z = Math.PI * 0.80;
        hook.position.set(cx, cy - 7.12, 7.0);
        cr.add(hook);
        Z.finishDetail(root, cr, 'cgl_process_crane');

        // --- 消火・安全設備 ---
        const fire = new THREE.Group();
        const co2 = K.makeCo2Rack(mats, 10);
        co2.position.set(L.COATER_X + 1.2, 0, -6.2);
        fire.add(co2, Z.makePipeRun([[L.COATER_X, 1.9, -6.38], [L.COATER_X, 7.4, -6.38], [L.COATER_X, 7.4, -1.0]], 0.05, mats.firePipe));
        [-50, -24, 0, 24, 44, 62, 80, 98, 112].forEach(function (x, i) {
            const e = i % 2 ? K.makeHydrantBox(mats, signs.hydrant) : K.makeExtinguisher(mats, signs.fire);
            e.position.set(x, 0, B.zMax - 0.4);
            e.rotation.y = Math.PI;
            fire.add(e);
        });
        Z.finishDetail(root, fire, 'cgl_fire_protection');

        const safe = new THREE.Group();
        K.addWalkway(safe, mats, B.xMin + 1, L.SPM_X - 2.4, 12.4, 1.0);
        K.addWalkway(safe, mats, L.SPM_X + 2.4, B.xMax - 1, 12.4, 1.0);
        [[(L.TRENCH.x0 + L.TRENCH.x1) / 2, L.TRENCH.z1 + 1.05, L.TRENCH.x1 - L.TRENCH.x0], [(L.OUT_TRENCH.x0 + L.OUT_TRENCH.x1) / 2, L.OUT_TRENCH.z1 + 1.05, L.OUT_TRENCH.x1 - L.OUT_TRENCH.x0]].forEach(function (f) {
            const fence = K.makeFence(f[2], mats);
            fence.position.set(f[0], 0, f[1]);
            safe.add(fence, box(1.1, 0.4, 0.02, signs.pinch, f[0], 1.16, f[1] + 0.05));
        });
        [[-20, 0], [24, 1], [66, 0], [98, 1]].forEach(function (p) { safe.add(box(4.6, 1.2, 0.05, p[1] ? signs.safety : signs.crane, p[0], 8.4, 13.9)); });
        const hot = Z.makeSignMaterial(['高温注意', '溶融亜鉛 460℃'], '#c9302c', '#ffffff', 1.5, 0.75);
        const alk = Z.makeSignMaterial(['アルカリ使用', '保護具着用'], '#e07b1f', '#1a1a1a', 1.4, 0.7);
        safe.add(box(1.5, 0.75, 0.03, hot, L.POT_X - 3.4, 1.45, 6.80), box(1.4, 0.7, 0.03, alk, L.CELL_X + 1.2, L.DECK_Y - 0.55, 2.72));
        // ポット周りの熱遮へい柵、洗眼器
        [[L.POT_X - 1.0, 6.75, 7.0]].forEach(function (f) { const e = K.makeFence(f[2], mats); e.position.set(f[0], 0, f[1]); safe.add(e); });
        [L.DIP_X - 1.6, L.RINSE_X + 1.4].forEach(function (x) {
            const z = 3.6;
            safe.add(post(0.03, 2.3, mats.waterPipe, x, 1.15, z, 12), Z.makeCylinderBetween([x, 2.28, z], [x + 0.5, 2.28, z], 0.026, mats.waterPipe, 10), post(0.13, 0.06, mats.safetyYellow, x + 0.5, 2.22, z, 18));
            const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.safetyYellow);
            bowl.position.set(x + 0.16, 1.08, z);
            safe.add(bowl);
        });
        Z.finishDetail(root, safe, 'cgl_safety_facilities');

        // --- デッキ階段（洗浄部デッキ・出側デッキ） ---
        const acc = new THREE.Group();
        function stair(xBottom, dir, dy, half) {
            const n = Math.round(dy / 0.203);
            const run = 0.25;
            const z = half + 0.55;
            for (let i = 1; i <= n; i++) acc.add(box(0.28, 0.04, 0.90, mats.galvSteel, xBottom + dir * (i - 0.5) * run, dy / n * i, z));
            const xt = xBottom + dir * n * run;
            [z - 0.48, z + 0.48].forEach(function (zz) { acc.add(Z.makeCylinderBetween([xBottom - dir * 0.2, 0.05, zz], [xt, dy, zz], 0.07, mats.safetyYellow, 10), Z.makeHandrail([xBottom, 0.20, zz], [xt, dy, zz], 0.95, mats.safetyYellow)); });
            acc.add(box(1.1, 0.07, 1.10, mats.galvSteel, xt + dir * 0.55, dy - 0.02, z - 0.02), Z.makeHandrail([xt, dy, z + 0.5], [xt + dir * 1.1, dy, z + 0.5], 1.0, mats.safetyYellow), Z.makeHandrail([xt + dir * 1.1, dy, z + 0.5], [xt + dir * 1.1, dy, z - 0.45], 1.0, mats.safetyYellow));
            [0.12, 0.98].forEach(function (d) { acc.add(box(0.12, dy - 0.06, 0.12, mats.structureSteel, xt + dir * d, (dy - 0.06) / 2, z + 0.44)); });
        }
        stair(3.2, 1, L.DECK_Y, 2.65);
        stair(75.6, 1, L.EXIT_DECK_Y, 2.55);
        const lad = Z.makeLadder(L.DECK_Y, mats.safetyYellow, true);
        lad.rotation.y = -Math.PI / 2;
        lad.position.set(L.RISER1_X - 1.0, 0, -2.0);
        acc.add(lad);
        Z.finishDetail(root, acc, 'cgl_access_stairs');

        K.addWorkers(root, mats, [
            [L.WELDER_X + 1.55, 0, 2.85, Math.PI, 'panel'], [-48.6, 0, 8.0, -2.6, 'point'], [6.0, L.DECK_Y + 0.01, 2.15, Math.PI, 'panel'],
            [L.POT_X + 3.0, 0, 5.4, -2.5, 'point'], [L.TL_X + 1.4, 0, 2.65, Math.PI, 'panel'], [L.INSPECT_BRIDGE.x0 + 0.50, L.INSPECT_BRIDGE.y + 0.005, 0.10, Math.PI / 2, 'point'], [L.INSPECT_X + 0.25, L.EXIT_DECK_Y + 0.005, 0.20, -Math.PI / 2, 'stand'],
            [L.SPM_X - 4.4, 0, 8.6, 2.4, 'stand'], [24.0, 0, 12.4, Math.PI / 2, 'stand'], [L.DIP_X + 3.5, -4.12, -2.2, Math.PI, 'panel']
        ], 'cgl_workers');

        const yard = [];
        [-5.0, -7.7, -10.4].forEach(function (z, k) { for (let i = 0; i < 4 - (k > 1 ? 1 : 0); i++) yard.push([-54.6 + i * 2.1, z, [0.84, 0.84, 0.80, 0.84][(i + k) % 4], 1.24]); });
        [-3.6, -6.3, -9.0].forEach(function (z, k) { for (let i = 0; i < 4; i++) yard.push([106.2 + i * 2.2, z, [0.84, 0.80, 0.84, 0.76][(i + k) % 4], 1.22]); });
        K.addCoilYard(root, mats, yard, 'cgl_coil_yard');

        // 無人搬送台車の出入口（のれん状シート）
        const gates = new THREE.Group();
        [[B.xMin, 1, L.ENTRY_WB_Z], [B.xMax, -1, L.OUT_WB_Z]].forEach(function (d) {
            const x = d[0] + d[1] * 0.10;
            [-1.45, 1.45].forEach(function (z) { gates.add(box(0.18, 3.2, 0.18, mats.safetyYellow, x, 1.6, d[2] + z)); });
            gates.add(box(0.24, 0.26, 3.1, mats.safetyYellow, x, 3.28, d[2]));
            for (let i = 0; i < 9; i++) gates.add(box(0.012, 3.10, 0.33, mats.sheetCurtain, x + (i % 2 ? 0.03 : -0.01), 1.60, d[2] - 1.20 + i * 0.30));
        });
        Z.finishDetail(root, gates, id);
        gates.traverse(function (o) { if (o.isMesh) o.userData.noPick = true; });

        return {
            /** 俯瞰時は、カメラより低い棟の屋根骨組みを隠して設備を見やすくする */
            updateView: function (camera) { shells.forEach(function (s) { s.updateView(camera); }); }
        };
    }

    global.ZRM.buildCglFacility = buildCglFacility;
})(window);
