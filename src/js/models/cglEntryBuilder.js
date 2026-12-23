/**
 * V7 CGL 入側ビルダー（コイル搬送〜ペイオフリール〜シーム溶接機〜入側縦型ルーパー）
 * コイル搬送・リール・シャーは PLTCM と共用のキットで構成し、溶接機は重ね抵抗シーム溶接機とする。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildCglEntry(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const box = Z.makeBox;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const U = ctx.unitsEntry;

        const ch = Z.buildEntryHandling(root, mats, U, L, {
            crane: 'cgl_entry_crane', yard: 'cgl_coil_yard', wb: 'cgl_entry_wb', cutter: 'cgl_band_cutter', transfer: 'cgl_entry_transfer', cars: 'cgl_entry_cars'
        });
        const por1Ctrl = U.buildPor({ x: L.POR1.x, y: L.POR1.y, passY: 3.60, floorY: 2.55, tower: true, lane: 1, id: 'cgl_por1' });
        const por2Ctrl = U.buildPor({ x: L.POR2.x, y: L.POR2.y, passY: 1.35, floorY: 0, tower: false, lane: 2, id: 'cgl_por2' });
        U.buildLeveler(-37.5, 3.60, 2.55, 'cgl_entry_leveler', 1);
        U.buildLeveler(-34.2, 1.35, 0, 'cgl_entry_leveler', 2);
        const shear1 = U.buildShear(-34.8, 3.60, 2.55, 'cgl_entry_shear');
        const shear2 = U.buildShear(-32.0, 1.35, 0, 'cgl_entry_shear');

        // ============================================================
        // 合流ロール・重ね抵抗シーム溶接機
        // ============================================================
        const WY = L.WELD_Y;
        const wx = L.WELDER_X;
        const mg = new THREE.Group();
        const mf = new THREE.Group();
        [[-32.7, 3.60 - 0.217, 0.21, false, 1], [-30.6, WY + 0.217, 0.21, true, 0], [-31.35, 1.35 + 0.187, 0.18, true, 2], [-30.6, WY - 0.217, 0.21, false, 0]].forEach(function (r) {
            const m = Z.addLineRoll(mg, mf, mats, r[0], r[1], r[2], { len: 1.42 });
            ctx.entryRolls.push({ mesh: m, radius: r[2], inverted: r[3], lane: r[4] || undefined });
        });
        [-0.92, 0.92].forEach(function (z) {
            mf.add(box(0.16, 2.95, 0.12, mats.frameBlue, -30.6, 1.475, z), box(0.42, 0.04, 0.34, mats.darkSteel, -30.6, 0.02, z));
            mf.add(box(0.14, 3.20, 0.12, mats.frameBlue, -32.98, 1.60, z), box(0.40, 0.10, 0.10, mats.frameBlue, -32.82, 3.16, z), box(0.42, 0.04, 0.34, mats.darkSteel, -32.98, 0.02, z));
            mf.add(box(0.12, 1.45, 0.12, mats.frameBlue, -31.35, 0.72, z), box(0.12, 0.12, 0.12, mats.frameBlue, -31.35, 1.50, z));
        });
        [-30.6, -32.98].forEach(function (x) { mf.add(box(0.12, 0.12, 1.86, mats.frameBlue, x, 2.82, 0)); });
        // 溶接機の入出側ピンチロール（板の先後端を寄せて重ねる）
        [wx - 1.45, wx + 1.45].forEach(function (x) {
            [[-0.137, false], [0.137, true]].forEach(function (r) {
                const m = Z.addLineRoll(mg, mf, mats, x, WY + r[0], 0.13, { len: 1.42, mat: r[1] ? mats.rubberBelt : mats.chromeRoll });
                ctx.entryRolls.push({ mesh: m, radius: 0.13, inverted: r[1] });
            });
            [-0.90, 0.90].forEach(function (z) { mf.add(box(0.30, 2.55, 0.10, mats.frameBlue, x, 1.275, z), box(0.46, 0.04, 0.32, mats.darkSteel, x, 0.02, z), post(0.05, 0.26, mats.safetyOrange, x, 2.74, z * 0.88, 16)); });
            mf.add(box(0.22, 0.12, 1.90, mats.frameBlue, x, 2.60, 0));
        });
        Z.compactGroup(mf);
        mg.add(mf);
        tag(mg, 'cgl_welder');
        root.add(mg);

        const wg = new THREE.Group();
        const wf = new THREE.Group();
        U.addWelderFrame(wf, wx, WY, true);
        // 電極輪台車の案内梁（上下）・溶接電源・冷却水・制御盤
        wf.add(box(0.34, 0.16, 2.90, mats.galvSteel, wx, 3.08, -0.15), box(0.34, 0.14, 2.90, mats.galvSteel, wx, 1.44, -0.15));
        [3.16, 1.52].forEach(function (y) { [-0.12, 0.12].forEach(function (dx) { wf.add(box(0.03, 0.04, 2.80, mats.chromeRoll, wx + dx, y - (y > 2 ? 0.18 : 0), -0.15)); }); });
        const trf = Z.makeControlBox(1.3, 1.7, 0.85, mats, mats.ledGreen);
        trf.position.set(wx + 0.3, 0, -3.3);
        trf.rotation.y = Math.PI;
        wf.add(trf, box(0.9, 0.34, 0.02, Z.makeSignMaterial(['シーム溶接機'], '#1f3a5a', '#ffffff', 0.9, 0.34), wx, 3.36, 0.99));
        [-0.1, 0.1].forEach(function (d) { wf.add(Z.makeHose([[wx + 0.3 + d, 1.8, -3.2], [wx + 0.2 + d, 3.6, -2.4], [wx + d, 3.75, -1.6]], 0.05, mats.copper, 18)); });
        Z.compactGroup(wf);
        wg.add(wf);
        // 上下電極輪＋押しならしロールの走行台車（z=0 が板幅中央）
        const head = new THREE.Group();
        const hf = new THREE.Group();
        const wheels = [];
        [1, -1].forEach(function (s) {
            const cy = WY + s * 0.170;
            const w = new THREE.Group();
            w.position.set(wx, cy, 0);
            const wv = new THREE.Group();
            wv.add(xroll(0.163, 0.022, mats.copper, 0, 0, 0, 40), xroll(0.10, 0.055, mats.brass, 0, 0, 0, 28), xroll(0.035, 0.24, mats.galvSteel, 0, 0, 0, 14), box(0.058, 0.05, 0.03, mats.safetyOrange, 0, 0.07, 0));
            Z.compactGroup(wv);
            w.add(wv);
            head.add(w);
            wheels.push({ mesh: w, s: s });
            [-0.11, 0.11].forEach(function (dx) { hf.add(box(0.035, s > 0 ? 0.62 : 0.50, 0.14, mats.frameTeal, wx + dx, cy + s * (s > 0 ? 0.27 : 0.21), 0)); });
            hf.add(box(0.30, 0.16, 0.34, mats.safetyOrange, wx, s > 0 ? 2.92 : 1.62, 0));
            hf.add(xroll(0.060, 0.05, mats.workRoll, wx, WY + s * 0.067, -0.30, 24), box(0.09, 0.40, 0.09, mats.frameTeal, wx, WY + s * 0.30, -0.30));
        });
        const cm = Z.makeCoolingMotor(0.09, 0.22, mats.motorBody, mats.darkSteel);
        cm.position.set(wx, 2.92, 0.30);
        hf.add(cm);
        Z.compactGroup(hf);
        head.add(hf);
        const spark = box(0.05, 0.05, 0.10, mats.ledAmber, wx, WY, 0.05);
        spark.visible = false;
        head.add(spark);
        wg.add(head);
        tag(wg, 'cgl_welder');
        root.add(wg);
        U.addLocalHmiStand(wx + 1.5, 0, 2.15);
        Z.addContactShadow(root, mats, wx, 0, 0, 2.8, 3.6);
        const HEAD_HOME = -1.08;
        /** 0=駆動側で待機、0〜1=板幅方向へ溶接走行 */
        function setWelder(k, sparkOn) {
            const c = clamp01(k);
            const z = c > 0 ? -0.70 + 1.40 * c : HEAD_HOME;
            head.position.z = z;
            wheels.forEach(function (w) { w.mesh.rotation.x = -w.s * (z - HEAD_HOME) / 0.163; });
            spark.visible = Boolean(sparkOn) && c > 0;
        }
        setWelder(0, false);

        // ============================================================
        // #1ブライドル・入側縦型ルーパー・#2ブライドル
        // ============================================================
        const br1 = U.buildBridleUnit(L.BRIDLES.b1, WY, 0, 'cgl_bridle1');
        const E = L.LOOPERS.entry;
        const looper = Z.createVerticalLooper(root, mats, {
            x0: E.x0, n: E.n, pitch: L.LOOP_PITCH, r: L.LOOP_R, y: E.y, yLow: E.yLow, yHigh: E.yHigh, top: E.top, id: 'cgl_entry_looper', name: '入側ルーパー',
            onRoll: function (r) { ctx.loopRolls.push(Object.assign(r, { from: 'entry', to: 'proc' })); }
        });

        // ============================================================
        // 入側の帯鋼（2レーン → 溶接機 → #1ブライドル）
        // ============================================================
        const strips = {};
        ['lane1Reel', 'lane1', 'lane2Reel', 'lane2', 'weld'].forEach(function (k) {
            strips[k] = Z.createStrip(mats, k === 'weld' ? 140 : 24);
            strips[k].mesh.name = 'cgl_strip_' + k;
            root.add(strips[k].mesh);
        });
        const join = wx - 1.45;
        strips.lane1.setPoints(Z.solveStripPath([P(por1Ctrl.exit[0], 3.60), RL(-32.7, 3.383, 0.217, -1), RL(-30.6, WY + 0.217, 0.217, 1), P(join, WY)]));
        strips.lane2.setPoints(Z.solveStripPath([P(por2Ctrl.exit[0], 1.35), RL(-31.35, 1.537, 0.187, 1), RL(-30.6, WY - 0.217, 0.217, -1), P(join, WY)]));
        strips.weld.setPoints(Z.solveStripPath([P(join, WY)].concat(br1, [P(looper.xa - 0.35, WY)])));
        const lanes = [Z.createPayoffLane(strips.lane1Reel, strips.lane1), Z.createPayoffLane(strips.lane2Reel, strips.lane2)];
        ctx.mainStrips.push(strips.weld, looper.strip);
        looper.strip.mesh.name = 'cgl_strip_entry_looper';

        function setReelStrip(i, r) {
            const list = U.reelStripPoints(i ? L.POR2 : L.POR1, r, (i ? por2Ctrl : por1Ctrl).exit);
            if (!list) return false;
            lanes[i ? 1 : 0].setReel(list);
            return true;
        }
        setReelStrip(0, L.COIL_R);
        setReelStrip(1, L.COIL_R);
        lanes.forEach(function (l) { l.setRange(null); });
        ch.setCarPose(0, 0, 0);
        ch.setCarPose(1, 0, 0);

        U.buildOperatorPulpit(L.PULPITS.entry.x, L.PULPITS.entry.y, L.PULPITS.entry.z, 4.8, 3.0, -1, 'cgl_pulpit_entry');

        return Object.assign({}, ch, {
            por1Ctrl: por1Ctrl, por2Ctrl: por2Ctrl, shear1: shear1, shear2: shear2,
            setWelder: setWelder, setReelStrip: setReelStrip, entryLooper: looper, entryStrips: strips,
            /** 払出しレーンの帯鋼 [尾端, 先端]（0〜1）。true=全長、なし=null */
            setLaneStrips: function (a, b) { lanes[0].setRange(a); lanes[1].setRange(b); },
            setLaneScale: function (i, w, t) { lanes[i ? 1 : 0].setScale(w, t); }
        });
    }

    global.ZRM.buildCglEntry = buildCglEntry;
})(window);
