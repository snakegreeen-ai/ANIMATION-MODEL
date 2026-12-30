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
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const P = Z.stripPoint;
        const U = ctx.unitsEntry;

        const ch = Z.buildEntryHandling(root, mats, U, L, {
            crane: 'cgl_entry_crane', yard: 'cgl_coil_yard', wb: 'cgl_entry_wb', cutter: 'cgl_band_cutter', transfer: 'cgl_entry_transfer', cars: 'cgl_entry_cars', reelPhoto: 'cgl_por_photo'
        });
        const E = L.ENTRY_LINE;
        const por1Ctrl = U.buildPor({ spot: L.POR1, coilR: L.COIL_R, passY: E.PASS1, floorY: E.DECK.y, tower: true, lane: 1, id: 'cgl_por1' });
        const por2Ctrl = U.buildPor({ spot: L.POR2, coilR: L.COIL_R, passY: E.PASS2, floorY: 0, tower: false, lane: 2, id: 'cgl_por2' });
        U.buildLeveler(E.LEVELER1_X, E.PASS1, E.DECK.y, 'cgl_entry_leveler', 1);
        U.buildLeveler(E.LEVELER2_X, E.PASS2, 0, 'cgl_entry_leveler', 2);
        const shears = Z.buildEntryShears(root, mats, { x: E.SHEAR_X, pass: [E.PASS1, E.PASS2], ids: ['cgl_entry_shear', 'cgl_entry_shear'], scrapId: 'cgl_entry_scrap' }).shears;
        const shear1 = shears[0];
        const shear2 = shears[1];

        // ============================================================
        // 口出しのマグネットガイド（コイルの上からピンチロールまで。板を上から吸い上げ、たるませずに送る）
        // ============================================================
        const mgp = new THREE.Group();
        const mgf = new THREE.Group();
        const porMagnets = [[L.POR1, por1Ctrl], [L.POR2, por2Ctrl]].map(function (q, i) {
            const nip = q[1].exit;
            const px = nip[0] - 0.32;           // 腕の支点。ピンチロールの架台の、上流側の上に置く
            const py = nip[1] + 0.36;
            /** コイルからピンチロールへ上る板の傾き（コイルが細いほど急になる） */
            const slope = function (r) {
                const t = Z.upperTangent(q[0].x, q[0].y, r + 0.004, nip[0], nip[1]);
                return Math.atan2(nip[1] - t[1], nip[0] - t[0]);
            };
            const full = slope(L.COIL_R);
            const drop = 0.36 * Math.cos(full) + 0.32 * Math.sin(full);         // 支点から板までの、板に直角な距離
            const arm = Z.createMagnetArm(mats, { pivot: [px, py], side: -1, s0: 0.06, len: 0.86, off: -(drop - L.HT - 0.006), armZ: 0.72, rest: 22 * Math.PI / 180, work: -full });
            [-0.88, 0.88].forEach(function (z) { mgf.add(box(0.24, 0.14, 0.09, mats.frameBlue, px + 0.05, py, z)); });
            mgf.add(Z.makeZRoll(0.036, 2.02, mats.frameBlue, px, py, -0.06, 16), Z.makeZRoll(0.105, 0.26, mats.safetyOrange, px, py, -1.06, 26));      // 軸と、腕を回す揺動モーター
            mgp.add(arm.group);
            return {
                arm: arm,
                /** 0=持ち上げて退避 / 1=板のすぐ上へ下ろす */
                set: function (v) {
                    const r = q[1].coil.getRadius();
                    const st = arm.set(v, -slope(r > 0.27 ? Math.min(L.COIL_R, r) : L.COIL_R));
                    const f = arm.face();
                    merge.lanes[i].setFlat(st.engage > 0 ? [f[1][0] - 0.05, f[0][0] + 0.05, st.engage] : null);        // 巻きぐせで持ち上がる板を、平らに吸い付ける
                    return st;
                }
            };
        });
        Z.compactGroup(mgf);
        mgp.add(mgf);
        tag(mgp, 'cgl_magnet_por');
        root.add(mgp);

        // ============================================================
        // 合流ロール・重ね抵抗シーム溶接機
        // ============================================================
        const WY = L.WELD_Y;
        const wx = L.WELDER_X;
        const D = WY - 2.20;        // 架台の高さは、パスライン2.20 mの時の値からのずれで表す
        const mg = new THREE.Group();
        const mf = new THREE.Group();
        const merge = Z.buildEntryMerge(root, mats, U, L, { prefix: 'cgl_strip_', cellId: 'cgl_entry_pc', tableId: 'cgl_entry_table', lifterId: 'cgl_loop_lifter', bridleX: L.BRIDLES.b1, por: [por1Ctrl, por2Ctrl], rolls: ctx.entryRolls, clampMat: mats.rubberBelt, group: mg, fixed: mf });
        Z.compactGroup(mf);
        mg.add(mf);
        tag(mg, 'cgl_welder');
        root.add(mg);

        const wg = new THREE.Group();
        const wf = new THREE.Group();
        U.addWelderFrame(wf, wx, WY, true);
        // 電極輪台車の案内梁（上下）・溶接電源・冷却水・制御盤
        wf.add(box(0.34, 0.16, 2.90, mats.galvSteel, wx, 3.08 + D, -0.15), box(0.34, 0.14, 2.90, mats.galvSteel, wx, 1.44 + D, -0.15));
        [3.16, 1.52].forEach(function (h) { const y = h + D; [-0.12, 0.12].forEach(function (dx) { wf.add(box(0.03, 0.04, 2.80, mats.chromeRoll, wx + dx, y - (h > 2 ? 0.18 : 0), -0.15)); }); });
        const trf = Z.makeControlBox(1.3, 1.7, 0.85, mats, mats.ledGreen);
        trf.position.set(wx + 0.3, 0, -3.3);
        trf.rotation.y = Math.PI;
        wf.add(trf, box(0.9, 0.34, 0.02, Z.makeSignMaterial(['シーム溶接機'], '#1f3a5a', '#ffffff', 0.9, 0.34), wx, 3.36 + D, 0.99));
        [-0.1, 0.1].forEach(function (d) { wf.add(Z.makeHose([[wx + 0.3 + d, 1.8, -3.2], [wx + 0.2 + d, 3.6 + D, -2.4], [wx + d, 3.75 + D, -1.6]], 0.05, mats.copper, 18)); });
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
            hf.add(box(0.30, 0.16, 0.34, mats.safetyOrange, wx, (s > 0 ? 2.92 : 1.62) + D, 0));
            hf.add(xroll(0.060, 0.05, mats.workRoll, wx, WY + s * 0.067, -0.30, 24), box(0.09, 0.40, 0.09, mats.frameTeal, wx, WY + s * 0.30, -0.30));
        });
        const cm = Z.makeCoolingMotor(0.09, 0.22, mats.motorBody, mats.darkSteel);
        cm.position.set(wx, 2.92 + D, 0.30);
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
            const z = c < 0.12 ? HEAD_HOME + (-0.532 - HEAD_HOME) * c / 0.12 : -0.70 + 1.40 * c;      // 待機位置から板端までも続けて動かす
            head.position.z = z;
            wheels.forEach(function (w) { w.mesh.rotation.x = -w.s * (z - HEAD_HOME) / 0.163; });
            spark.visible = Boolean(sparkOn) && c > 0.08;
        }
        setWelder(0, false);

        // ============================================================
        // #1ブライドル・入側縦型ルーパー・#2ブライドル
        // ============================================================
        const br1 = U.buildBridleUnit(L.BRIDLES.b1, WY, 0, 'cgl_bridle1');
        const T = L.LOOPERS.entry;
        const looper = Z.createVerticalLooper(root, mats, {
            x0: T.x0, n: T.n, pitch: T.pitch, r: T.r, y: T.y, yLow: T.yLow, yHigh: T.yHigh, top: T.top, id: 'cgl_entry_looper', name: '入側ルーパー',
            onRoll: function (r) { ctx.loopRolls.push(Object.assign(r, { from: 'entry', to: 'proc' })); }
        });

        // ============================================================
        // 入側の帯鋼（2レーン → 溶接機 → #1ブライドル）
        // ============================================================
        const strips = merge.strips;
        strips.bridle = Z.createStrip(mats, 140);
        strips.bridle.mesh.name = 'cgl_strip_bridle1';
        strips.bridle.setPoints(Z.solveStripPath([P(L.LOOP_OUT[1], WY)].concat(br1, [P(looper.xa - 0.35, WY)])));
        root.add(strips.bridle.mesh);
        ctx.mainStrips.push(strips.weld, strips.loopOut, strips.bridle, looper.strip);
        ctx.upstreamStrips.push(strips.loopIn);
        looper.strip.mesh.name = 'cgl_strip_entry_looper';

        ch.setCarPose(0, 0, 0);
        ch.setCarPose(1, 0, 0);

        U.buildOperatorPulpit(L.PULPITS.entry.x, L.PULPITS.entry.y, L.PULPITS.entry.z, 4.8, 3.0, -1, 'cgl_pulpit_entry');

        return Object.assign({}, ch, {
            por1Ctrl: por1Ctrl, por2Ctrl: por2Ctrl, shear1: shear1, shear2: shear2,
            porMagnets: porMagnets, setPorMagnet: function (i, v) { return porMagnets[i ? 1 : 0].set(v); },
            setWelder: setWelder, setReelStrip: merge.setReelStrip, laneMarks: merge.marks, weldGap: merge.gap, photoCells: merge.photoCells, entryTables: merge.tables, setEntryGap: merge.setEntryGap, setWeldLoops: merge.setWeldLoops, entryLooper: looper, entryStrips: strips,
            /** 払出しレーンの帯鋼 [尾端, 先端]（0〜1）。true=全長、なし=null */
            setLaneStrips: function (a, b) { merge.lanes[0].setRange(a); merge.lanes[1].setRange(b); },
            setLaneScale: function (i, w, t, c) { merge.lanes[i ? 1 : 0].setScale(w, t, c); }
        });
    }

    global.ZRM.buildCglEntry = buildCglEntry;
})(window);
