/**
 * V7 CGL 付帯設備ビルダー
 * ・地下：アルカリ循環装置、油圧ユニット、冷却水循環装置
 * ・1F：ポット・合金化炉の誘導加熱電源、蛇行検出器、トリマー屑処理、ラベリングロボット、電気室、中央運転室
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const B1 = -4.12;

    function buildCglUtilities(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const pipe = Z.makePipeRun;
        const between = Z.makeCylinderBetween;
        const U = ctx.units;

        U.buildElecRoom(L.ELEC_ROOM, 'cgl_elec_room');
        U.buildOperatorPulpit(L.PULPITS.process.x, L.PULPITS.process.y, L.PULPITS.process.z, 5.2, 3.0, -1, 'cgl_pulpit_process');

        function pump(g, x, z, s, mat) {
            const p = Z.makePumpSet(s, mats, mat || mats.frameBlue);
            p.position.set(x, B1, z);
            g.add(p, box(1.4 * s, 0.10, 0.7 * s, mats.concreteMat, x, B1 + 0.03, z));
        }
        /** 板式熱交換器 */
        function plateHx(g, x, y, z) {
            g.add(box(0.08, 1.5, 0.62, mats.frameBlue, x - 0.42, y + 0.78, z), box(0.08, 1.5, 0.62, mats.frameBlue, x + 0.42, y + 0.78, z));
            for (let i = -6; i <= 6; i++) g.add(box(0.035, 1.30, 0.52, i % 2 ? mats.galvSteel : mats.hoseRubber, x + i * 0.055, y + 0.76, z));
            [-0.32, 0.32].forEach(function (dz) { [0.12, 1.44].forEach(function (dy) { g.add(xroll(0.018, 1.0, mats.galvSteel, x, y + dy, z + dz, 10)); }); });
        }

        // ------------------------------------------------------------
        // 1. アルカリ循環装置（浸漬・電解・リンスの3系統）
        // ------------------------------------------------------------
        const ak = new THREE.Group();
        [[L.DIP_X + 0.4, mats.frpTank], [L.CELL_X + 1.2, mats.frpTank], [L.RINSE_X, mats.stackPaint]].forEach(function (t, i) {
            const x = t[0];
            const tk = Z.makeVerticalTank(0.95, 2.1, t[1], mats);
            tk.position.set(x, B1, -4.2);
            ak.add(tk);
            pump(ak, x - 0.5, -1.9, 0.95);
            pump(ak, x - 0.5, -0.9, 0.95);
            ak.add(pipe([[x, B1 + 0.5, -3.2], [x, B1 + 0.5, -1.9]], 0.07, mats.waterPipe));
            ak.add(pipe([[x - 0.18, B1 + 0.72, -1.82], [x - 0.18, B1 + 2.6, -1.82], [x - 0.18, B1 + 2.6, 1.32], [x - 0.18, i < 2 ? 0.30 : 3.7, 1.32]], 0.06, mats.waterPipe));
            ak.add(pipe([[x + 0.6, i < 2 ? 0.45 : 3.7, -0.7], [x + 0.6, B1 + 2.9, -0.7], [x + 0.6, B1 + 2.9, -4.2], [x + 0.6, B1 + 2.3, -4.2]], 0.08, mats.pipeReturn));
            const vlv = Z.makeValveAssembly(0.9, mats.waterPipe, mats.ledRed);
            vlv.position.set(x, B1 + 0.5, -2.7);
            ak.add(vlv);
            if (i < 2) plateHx(ak, x + 1.7, B1, -3.2);
        });
        // 磁気フィルター（鉄粉除去）と制御盤
        const mfx = L.CELL_X + 4.2;
        ak.add(post(0.34, 1.1, mats.safetyYellow, mfx, B1 + 0.95, -3.3, 30), post(0.38, 0.08, mats.darkSteel, mfx, B1 + 1.52, -3.3, 30), post(0.30, 0.36, mats.darkSteel, mfx, B1 + 0.20, -3.3, 24));
        const akp = Z.makeControlBox(1.0, 1.8, 0.45, mats, mats.ledGreen);
        akp.position.set(mfx + 1.2, B1, -3.4);
        ak.add(akp);
        Z.finishDetail(root, ak, 'cgl_alkali_circulation');

        // ------------------------------------------------------------
        // 2. 油圧ユニット（調質圧延機・レベラー・ルーパー用）
        // ------------------------------------------------------------
        const hy = new THREE.Group();
        const hx = L.SPM_X + 4.2;
        const hz = -3.6;
        hy.add(box(3.2, 1.15, 1.35, mats.frameTeal, hx, B1 + 0.80, hz), box(3.4, 0.22, 1.55, mats.darkSteel, hx, B1 + 0.11, hz), box(0.7, 0.05, 0.5, mats.darkSteel, hx - 0.9, B1 + 1.40, hz), box(0.05, 0.55, 0.10, mats.glassPanel, hx + 1.2, B1 + 0.9, hz + 0.70));
        for (let i = 0; i < 4; i++) {
            pump(hy, hx - 1.8 + i * 1.35, hz + 1.9, 0.9, mats.safetyOrange);
            hy.add(pipe([[hx - 1.5 + i * 1.35, B1 + 0.7, hz + 1.97], [hx - 1.5 + i * 1.35, B1 + 1.75, hz + 1.97], [hx - 1.5 + i * 1.35, B1 + 1.75, hz + 0.9]], 0.035, mats.pipeHydraulic));
        }
        hy.add(xroll(0.05, 6.0, mats.pipeHydraulic, hx - 0.8, B1 + 1.75, hz + 0.9, 16));
        // アキュムレーター・バルブスタンド
        for (let i = 0; i < 5; i++) hy.add(post(0.13, 1.35, mats.firePipe, hx + 2.4 + i * 0.36, B1 + 0.98, hz, 22), post(0.05, 0.12, mats.brass, hx + 2.4 + i * 0.36, B1 + 1.72, hz, 12));
        hy.add(box(2.0, 0.10, 0.40, mats.darkSteel, hx + 3.1, B1 + 0.25, hz), box(1.9, 0.06, 0.32, mats.galvSteel, hx + 3.1, B1 + 1.2, hz));
        hy.add(box(1.5, 0.9, 0.35, mats.darkSteel, hx - 3.6, B1 + 0.95, hz + 0.6));
        for (let i = 0; i < 5; i++) hy.add(box(0.20, 0.22, 0.24, mats.safetyOrange, hx - 4.15 + i * 0.28, B1 + 1.52, hz + 0.6));
        hy.add(pipe([[hx - 3.8, B1 + 1.75, hz + 0.9], [L.SPM_X + 1.9, B1 + 1.75, hz + 0.9], [L.SPM_X + 1.9, -0.3, hz + 0.9]], 0.045, mats.pipeHydraulic));
        Z.finishDetail(root, hy, 'cgl_hydraulic_unit');

        // ------------------------------------------------------------
        // 3. 冷却水循環装置（水冷槽・ロール冷却）
        // ------------------------------------------------------------
        const cw = new THREE.Group();
        const wx = L.COOL_X + 1.2;
        cw.add(box(3.4, 1.7, 2.2, mats.frpTank, wx, B1 + 0.87, -5.2), box(3.5, 0.08, 2.3, mats.industrialGreenSteel, wx, B1 + 1.74, -5.2));
        [0, 1, 2].forEach(function (i) { pump(cw, wx - 1.3 + i * 1.5, -3.2, 1.0); });
        cw.add(xroll(0.08, 4.4, mats.waterPipe, wx + 0.2, B1 + 1.25, -2.7, 18), pipe([[wx - 1.7, B1 + 1.25, -2.7], [wx - 1.7, B1 + 2.75, -2.7], [L.COOL_X + 0.35, B1 + 2.75, -2.7], [L.COOL_X + 0.35, B1 + 2.75, -0.4]], 0.08, mats.waterPipe));
        plateHx(cw, wx + 2.9, B1, -4.8);
        Z.finishDetail(root, cw, 'cgl_cooling_water');

        // ------------------------------------------------------------
        // 4. 誘導加熱電源（ポット・合金化炉）
        // ------------------------------------------------------------
        const pw = new THREE.Group();
        const px = L.POT_X - 1.4;
        const pz = -9.3;
        for (let i = 0; i < 5; i++) {
            pw.add(box(0.98, 2.25, 0.95, i < 2 ? (mats.hvCabinet || mats.panelCabinet) : mats.panelCabinet, px + i * 1.0, 1.20, pz), box(0.86, 1.95, 0.02, mats.panelPaint, px + i * 1.0, 1.22, pz + 0.49), box(0.36, 0.20, 0.02, mats.glassPanel, px + i * 1.0, 1.88, pz + 0.505), box(0.03, 0.18, 0.04, mats.darkSteel, px + i * 1.0 + 0.34, 1.2, pz + 0.51));
            pw.add(zroll(0.022, 0.02, mats.ledGreen, px + i * 1.0 - 0.28, 1.88, pz + 0.51, 10));
        }
        pw.add(box(5.2, 0.10, 1.1, mats.darkSteel, px + 2, 0.05, pz));
        // 導体（銅母線）で合金化炉走行部のフレキ端子へ
        [0, 0.16].forEach(function (d) { pw.add(pipe([[px + 1 + d, 2.35, pz], [px + 1 + d, 2.9 + d, pz], [px + 1 + d, 2.9 + d, -6.4]], 0.04, mats.copper)); });
        pw.add(box(0.9, 0.35, 0.30, mats.panelPaint, px + 1.1, 2.98, -6.3), box(0.14, 2.8, 0.14, mats.structureSteel, px + 1.1, 1.4, -6.45), box(0.9, 0.40, 0.02, Z.makeSignMaterial(['高周波電源'], '#f2c21a', '#1a1a1a', 0.9, 0.40), px + 2, 2.62, pz + 0.30), box(0.05, 0.35, 0.05, mats.darkSteel, px + 2, 2.42, pz + 0.26));
        Z.finishDetail(root, pw, 'cgl_pot_power');

        // ------------------------------------------------------------
        // 5. 蛇行検出器（CPC）と操舵シリンダー
        // ------------------------------------------------------------
        const cp = new THREE.Group();
        [[L.LOOPERS.entry.x1 + 1.55, L.WELD_Y], [L.LOOPERS.exit.x1 + 1.38, L.PASS_Y]].forEach(function (p) {
            [-1, 1].forEach(function (s) {
                cp.add(box(0.16, p[1] + 0.48, 0.12, mats.safetyYellow, p[0], (p[1] + 0.48) / 2, s * 1.10), box(0.34, 0.04, 0.34, mats.darkSteel, p[0], 0.02, s * 1.10));
                [-0.36, 0.42].forEach(function (dy) { cp.add(box(0.14, 0.10, 0.58, mats.frameBlue, p[0], p[1] + dy, s * 0.84), box(0.10, 0.03, 0.30, dy > 0 ? mats.lineWhite : mats.hoseRubber, p[0], p[1] + dy - Math.sign(dy) * 0.065, s * 0.64)); });
            });
            cp.add(box(0.22, 0.30, 0.16, mats.panelPaint, p[0], 1.05, 1.24));
        });
        Z.finishDetail(root, cp, 'cgl_cpc');

        // ------------------------------------------------------------
        // 6. トリマー屑処理（シュート・コンベヤ・回収箱）
        // ------------------------------------------------------------
        const sc = new THREE.Group();
        const sx = L.TRIMMER_X + 1.0;
        [-1, 1].forEach(function (s) {
            sc.add(box(0.42, 0.03, 0.42, mats.galvSteel, sx, L.EXIT_DECK_Y + 0.02, s * 0.66), between([sx, L.EXIT_DECK_Y - 0.05, s * 0.66], [sx, 1.15, s * 0.45], 0.17, mats.galvSteel, 20));
        });
        sc.add(box(0.62, 0.10, 5.6, mats.frameTeal, sx, 0.72, -1.7), box(0.50, 0.03, 5.5, mats.rubberBelt, sx, 0.785, -1.7));
        [-0.33, 0.33].forEach(function (d) { sc.add(box(0.04, 0.24, 5.6, mats.frameTeal, sx + d, 0.88, -1.7)); [-4.1, -1.7, 0.7].forEach(function (z) { sc.add(box(0.08, 0.68, 0.08, mats.darkSteel, sx + d * 0.8, 0.34, z)); }); });
        [-4.5, 1.1].forEach(function (z) { sc.add(xroll(0.07, 0.56, mats.darkSteel, sx, 0.72, z, 18)); });
        sc.add(box(1.5, 0.05, 1.3, mats.darkSteel, sx, 0.14, -5.35), box(1.5, 0.62, 0.05, mats.safetyYellow, sx, 0.33, -4.75), box(1.5, 0.62, 0.05, mats.safetyYellow, sx, 0.33, -5.98));
        [-0.74, 0.74].forEach(function (d) { sc.add(box(0.05, 0.62, 1.25, mats.safetyYellow, sx + d, 0.33, -5.36)); });
        const cols = 34;
        for (let i = 0; i < cols; i++) {
            const a = i * 2.39996;
            const q = box(0.10, 0.012, 0.045, mats.zincIngot, sx + Math.cos(a) * 0.5 * Math.sqrt(i / cols), 0.40 + 0.18 * (1 - i / cols), -5.36 + Math.sin(a) * 0.45 * Math.sqrt(i / cols));
            q.rotation.set(a, a * 1.7, a * 0.6);
            sc.add(q);
        }
        Z.finishDetail(root, sc, 'cgl_trimmer_scrap');

        // ------------------------------------------------------------
        // 7. ラベリングロボット（結束後のコイルに製品札を貼る）
        // ------------------------------------------------------------
        const rb = new THREE.Group();
        const rx = L.OUT_STATIONS[2] + 1.75;
        const rz = L.OUT_WB_Z + 2.0;
        rb.add(post(0.28, 0.10, mats.darkSteel, rx, 0.05, rz, 28), post(0.23, 0.42, mats.safetyOrange, rx, 0.31, rz, 28), box(0.40, 0.38, 0.38, mats.safetyOrange, rx, 0.70, rz), zroll(0.16, 0.44, mats.darkSteel, rx, 0.88, rz, 24));
        rb.add(between([rx, 0.88, rz], [rx - 0.05, 1.78, rz + 0.12], 0.11, mats.safetyOrange, 20), zroll(0.14, 0.36, mats.darkSteel, rx - 0.05, 1.78, rz + 0.12, 24), between([rx - 0.05, 1.78, rz + 0.12], [rx + 0.20, 1.45, rz - 0.70], 0.08, mats.safetyOrange, 20), box(0.15, 0.15, 0.16, mats.darkSteel, rx + 0.20, 1.43, rz - 0.78), box(0.26, 0.20, 0.03, mats.lineWhite, rx + 0.20, 1.43, rz - 0.875));
        const rc = Z.makeControlBox(0.8, 1.15, 0.45, mats, mats.ledGreen);
        rc.position.set(rx + 1.0, 0, rz + 0.5);
        rb.add(rc);
        Z.finishDetail(root, rb, 'cgl_labeling_robot');
        ctx.unitsExit.addLocalHmiStand(L.INSPECT_X + 0.9, L.EXIT_DECK_Y, 2.05);
    }

    global.ZRM.buildCglUtilities = buildCglUtilities;
})(window);
