/**
 * PLTCM 圧延部（TCM 6Hi 5スタンド）詳細設備ビルダー（V6配置）
 * ・ロールチョック／ベンディング（プロジェクト）ブロック／油圧圧下サーボ・荷重計／スタンド間ガイド
 * ・減速機潤滑・カップリング／主電動機冷却／クーラントヘッダー／駆動側歩廊／地下ろ過装置
 * 寸法・位置はすべて PLTCM_LAYOUT とスタンド情報から求める。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmTcmDetails(root, mats, md) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const PASS = L.PASS_Y;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const finish = Z.finishDetail;
        const F = L.STAND_X;
        const E = L.ENCLOSURE;
        const cx = (E.x0 + E.x1) / 2;

        md.standList.forEach(function (st, idx) {
            const g = st.group;
            const f = st.offsets;

            // --------------------------------------------------------
            // 1. ロールチョック（WR / IMR / BUR）
            // --------------------------------------------------------
            const parts = {};
            [['wr', f.wr], ['imr', f.imr], ['bur', f.bur]].forEach(function (k) {
                ['U', 'L'].forEach(function (s) {
                    const spec = Z.TCM_CHOCK[k[0]](mats);
                    if (spec.dy && s === 'L') spec.dy = -spec.dy;       // バックアップロールの箱は、中間ロールの箱から離して外側へ寄せる
                    const c = Z.makeChockPair(mats, spec);
                    c.position.y = PASS + (s === 'U' ? 1 : -1) * k[1];
                    const key = (k[0] === 'bur' ? 'bu' : k[0]) + s;
                    parts[key] = c;
                    finish(g, c, 'pltcm_tcm_chocks');
                });
            });
            st.chocks = parts;
            st.syncDetails = function () {
                ['wrU', 'wrL', 'imrU', 'imrL', 'buU', 'buL'].forEach(function (k) {
                    parts[k].position.y = st[k].position.y;
                    parts[k].position.z = st[k].position.z;
                });
            };

            // --------------------------------------------------------
            // 2. ベンディングブロック（ハウジング窓に固定・シリンダー内蔵）
            // --------------------------------------------------------
            const bend = new THREE.Group();
            [1.28, -1.28].forEach(function (z) {
                [-1, 1].forEach(function (sx) {
                    // 中央のシリンダー胴と、チョックを案内する上下の薄板部
                    bend.add(box(0.165, 0.84, 0.52, mats.galvSteel, sx * 0.5825, PASS, z), box(0.055, 1.88, 0.52, mats.galvSteel, sx * 0.6375, PASS, z));
                    [0.32, 0.12, -0.12, -0.32].forEach(function (dy) { bend.add(zroll(0.038, 0.03, mats.darkSteel, sx * 0.585, PASS + dy, z + Math.sign(z) * 0.275, 6)); });
                });
            });
            [-1, 1].forEach(function (sx) {
                bend.add(box(0.16, 0.42, 0.11, mats.waterPipe, sx * 0.90, PASS + 0.62, 1.67));
                for (let i = 0; i < 4; i++) {
                    bend.add(Z.makeHose([[sx * 0.86, PASS + 0.48 + i * 0.09, 1.73], [sx * 0.74, PASS + 0.42 + i * 0.06, 1.80],
                        [sx * 0.585, PASS + 0.34 - i * 0.20, 1.58]], 0.014, mats.hoseRubber, 12));
                }
            });
            finish(g, bend, 'pltcm_tcm_bending');

            // --------------------------------------------------------
            // 3. 油圧圧下（HAGC）サーボ弁・位置検出器・ロードセル
            // --------------------------------------------------------
            const agc = new THREE.Group();
            [-1.28, 1.28].forEach(function (z) {
                [-1, 1].forEach(function (sx) {
                    agc.add(post(0.026, 0.26, mats.galvSteel, sx * 0.55, -0.80, z, 12), box(0.07, 0.10, 0.07, mats.hoseRubber, sx * 0.55, -0.64, z));
                });
            });
            // 操作側のサーボ弁ブロック・配管
            [-0.52, 0.52].forEach(function (x) {
                agc.add(box(0.26, 0.30, 0.16, mats.galvSteel, x, -0.72, 1.70), box(0.16, 0.14, 0.14, mats.waterPipe, x, -0.50, 1.70), zroll(0.045, 0.10, mats.brass, x, -0.74, 1.82, 16));
                agc.add(Z.makeHose([[x, -0.66, 1.80], [x * 0.7, -0.58, 1.84], [x * 0.25, -0.80, 1.72]], 0.020, mats.hoseRubber, 12));
            });
            finish(st.hydGroup, agc, 'pltcm_tcm_hagc');

            // --------------------------------------------------------
            // 4. スタンド間ガイド（サイドガイド・通板台・エアワイパー）
            // --------------------------------------------------------
            if (idx < 4) {
                const sg = new THREE.Group();
                const mx = 1.10;
                [-0.74, 0.74].forEach(function (z) {
                    sg.add(box(0.44, 0.14, 0.05, mats.galvSteel, mx - 0.12, PASS + 0.01, z), box(0.09, 0.09, 0.30, mats.frameTeal, mx - 0.12, PASS + 0.05, z * 1.24));
                    [-0.14, 0.14].forEach(function (dx) { sg.add(post(0.036, 0.20, mats.workRoll, mx - 0.12 + dx, PASS, z * 0.93, 18)); });
                });
                for (let z = -0.60; z <= 0.61; z += 0.15) sg.add(box(0.50, 0.025, 0.08, mats.galvSteel, mx - 0.24, PASS - 0.060, z));
                sg.add(box(0.10, 0.10, 1.84, mats.galvSteel, mx - 0.24, PASS - 0.13, 0));
                sg.add(zroll(0.034, 1.60, mats.airPipe, mx - 0.10, PASS + 0.30, 0, 14));
                for (let z = -0.66; z <= 0.67; z += 0.12) {
                    const nz = post(0.012, 0.09, mats.brass, mx - 0.13, PASS + 0.24, z, 8);
                    nz.rotation.z = -0.5;
                    sg.add(nz);
                }
                finish(g, sg, 'pltcm_tcm_interstand');
            }
        });

        // ------------------------------------------------------------
        // 5. 減速機の潤滑配管・カップリングカバー／6. 主電動機の冷却・軸受潤滑
        // ------------------------------------------------------------
        const gear = new THREE.Group();
        const cool = new THREE.Group();
        F.forEach(function (x) {
            // 給油ポンプ・フィルター・ヘッダー
            gear.add(box(0.62, 0.10, 0.50, mats.darkSteel, x + 1.35, 0.05, -4.80), Z.makeCoolingMotor(0.10, 0.24, mats.motorBody, mats.darkSteel).translateX(x + 1.25).translateY(0.26).translateZ(-4.80));
            gear.add(post(0.08, 0.34, mats.frameTeal, x + 1.52, 0.27, -4.70, 18), post(0.095, 0.04, mats.galvSteel, x + 1.52, 0.46, -4.70, 18));
            gear.add(Z.makePipeRun([[x + 1.52, 0.44, -4.70], [x + 1.52, 2.86, -4.70], [x + 0.35, 2.86, -4.70], [x + 0.35, 2.52, -4.70]], 0.030, mats.pipeHydraulic));
            gear.add(xroll(0.028, 0.62, mats.pipeHydraulic, x, 2.86, -4.70, 12));
            const pg = Z.makePressureGauge(0.07, mats);
            pg.position.set(x + 1.52, 1.35, -4.63);
            gear.add(pg);
            // カップリング安全カバー（低速側・高速側）
            const cv = Z.makePlate([[-0.40, 0.92], [0.40, 0.92], [0.40, 1.42], [0.26, 1.66], [-0.26, 1.66], [-0.40, 1.42]], 0.05, mats.safetyYellow, x, 0, -6.28);
            gear.add(cv, box(0.86, 0.60, 0.05, mats.safetyYellow, x, 0.44, -6.28));

            // 主電動機：全閉空水冷の熱交換器・冷却水配管・端子箱
            cool.add(box(1.24, 0.12, 1.66, mats.motorBody, x, 1.94, -7.45), box(1.18, 0.78, 1.60, mats.motorBody, x, 2.38, -7.45));
            for (let i = 0; i < 9; i++) cool.add(box(0.94, 0.028, 0.02, mats.darkSteel, x, 2.10 + i * 0.068, -8.26));
            [-0.34, 0.34].forEach(function (dx) {
                const fan = Z.makeCoolingMotor(0.13, 0.24, mats.motorBody, mats.darkSteel);
                fan.rotation.x = Math.PI / 2;
                fan.position.set(x + dx, 2.92, -7.45 + dx);
                cool.add(fan);
            });
            [2.22, 2.52].forEach(function (y) { cool.add(xroll(0.055, 0.36, mats.waterPipe, x + 0.76, y, -7.90, 16)); });
            cool.add(post(0.055, 2.40, mats.waterPipe, x + 0.94, 1.32, -7.90, 16), post(0.055, 2.10, mats.waterPipe, x + 0.94, 1.17, -7.70, 16));
            cool.add(box(0.34, 0.60, 0.62, mats.panelPaint, x - 0.80, 1.25, -7.60), box(0.36, 1.05, 0.26, mats.panelPaint, x - 0.98, 0.53, -8.42), zroll(0.022, 0.03, mats.ledGreen, x - 0.98, 0.92, -8.28, 10));
            [-6.54, -8.36].forEach(function (z) { cool.add(box(0.40, 0.72, 0.16, mats.darkSteel, x, 0.88, z), zroll(0.24, 0.17, mats.galvSteel, x, 1.25, z, 28)); });
        });
        finish(root, gear, 'pltcm_tcm_gearbox');
        finish(root, cool, 'pltcm_tcm_motor_cooling');

        // ------------------------------------------------------------
        // 7. スタンドクーラント供給ヘッダー（防音カバー背面）
        // ------------------------------------------------------------
        const hdr = new THREE.Group();
        const hz = -E.z - 0.42;
        const hl = E.x1 - E.x0 - 0.8;
        const lines = [[4.75, 0.19], [4.18, 0.15]];
        lines.forEach(function (p) {
            hdr.add(xroll(p[1], hl, mats.pipeCoolantSupply, cx, p[0], hz, 32));
            for (let x = E.x0 + 1.0; x < E.x1; x += 4.5) hdr.add(xroll(p[1] * 1.5, 0.07, mats.galvSteel, x, p[0], hz, 28));
        });
        for (let x = E.x0 + 0.9; x < E.x1; x += 2.25) hdr.add(box(0.10, 0.10, 0.60, mats.structureSteel, x, 4.46, hz + 0.10), box(0.10, 1.10, 0.10, mats.structureSteel, x, 4.46, hz - 0.24));
        F.forEach(function (x) {
            [-0.95, 0.95].forEach(function (dx, i) {
                const y0 = lines[i][0];
                const r = i ? 0.065 : 0.085;
                const px = x + dx;
                hdr.add(Z.makePipeRun([[px, y0, hz], [px, 3.36, hz], [px, 3.36, -E.z + 0.12]], r, mats.pipeCoolantSupply));
                hdr.add(box(r * 3.0, r * 3.2, r * 2.6, mats.galvSteel, px, 3.72, hz), xroll(0.075, 0.26, mats.safetyYellow, px + 0.02, 3.72, hz - 0.20, 18));
                [3.56, 3.88].forEach(function (y) { hdr.add(post(r * 1.6, 0.03, mats.galvSteel, px, y, hz, 20)); });
            });
            const pg = Z.makePressureGauge(0.08, mats);
            pg.rotation.y = Math.PI;
            pg.position.set(x, 3.95, hz - 0.16);
            hdr.add(pg);
        });
        const hx = E.x1 + 0.42;
        hdr.add(Z.makePipeRun([[E.x1 - 0.4, 4.75, hz], [hx, 4.75, hz], [hx, 0.02, hz]], 0.19, mats.pipeCoolantSupply));
        finish(root, hdr, 'pltcm_tcm_coolant_header');

        // ------------------------------------------------------------
        // 8. 駆動側点検歩廊（スピンドル・減速機の上部）
        // ------------------------------------------------------------
        const plat = new THREE.Group();
        const pl = E.x1 - E.x0 - 0.6;
        const dy = 3.02;
        const pz = -5.98;
        const deck = Z.makeGrating(pl, 0.80, mats.galvSteel, mats.safetyYellow);
        deck.position.set(cx, dy, pz);
        plat.add(deck);
        const px0 = cx - pl / 2 + 0.05;
        const px1 = cx + pl / 2 - 0.05;
        [px0 + 0.1].concat(F.slice(0, 4).map(function (x) { return x + L.STAND_PITCH / 2; }), [px1 - 0.1]).forEach(function (x) {
            [pz + 0.34, pz - 0.34].forEach(function (z) { plat.add(box(0.12, dy - 0.05, 0.12, mats.structureSteel, x, (dy - 0.05) / 2, z), box(0.28, 0.03, 0.28, mats.darkSteel, x, 0.015, z)); });
            plat.add(box(0.10, 0.12, 0.80, mats.structureSteel, x, dy - 0.10, pz));
        });
        [pz + 0.38, pz - 0.38].forEach(function (z) { plat.add(Z.makeHandrail([px0, dy + 0.03, z], [px1, dy + 0.03, z], 1.0, mats.safetyYellow), box(pl, 0.12, 0.012, mats.safetyYellow, cx, dy + 0.09, z)); });
        plat.add(Z.makeHandrail([px0, dy + 0.03, pz + 0.38], [px0, dy + 0.03, pz - 0.38], 1.0, mats.safetyYellow));
        const lad = Z.makeLadder(dy + 0.04, mats.safetyYellow, true);
        lad.rotation.y = Math.PI / 2;
        lad.position.set(px1 + 0.18, 0, pz);
        plat.add(lad);
        finish(root, plat, 'pltcm_tcm_drive_platform');

        // ------------------------------------------------------------
        // 9. 地下クーラントろ過装置（ロール紙式フィルター＋磁気セパレーター）
        // ------------------------------------------------------------
        const fil = new THREE.Group();
        const by = -4.12;
        const fx = 75.4;
        const fz = 4.3;
        fil.add(box(4.2, 0.14, 2.2, mats.darkSteel, fx, by + 0.07, fz), box(3.8, 1.05, 1.9, mats.frameTeal, fx, by + 0.80, fz), box(3.9, 0.10, 2.0, mats.galvSteel, fx, by + 1.36, fz));
        [-1.4, 0, 1.4].forEach(function (dx) { fil.add(zroll(0.14, 1.8, mats.galvSteel, fx + dx, by + 1.54, fz, 22)); });
        fil.add(zroll(0.32, 1.60, mats.lineWhite, fx + 2.35, by + 1.05, fz, 32), zroll(0.05, 1.95, mats.galvSteel, fx + 2.35, by + 1.05, fz, 14));
        [-0.94, 0.94].forEach(function (z) { fil.add(box(0.16, 1.15, 0.08, mats.frameTeal, fx + 2.35, by + 0.575, fz + z)); });
        const fm = Z.makeCoolingMotor(0.13, 0.30, mats.motorBody, mats.darkSteel);
        fm.position.set(fx - 1.4, by + 1.54, fz + 1.15);
        fil.add(fm);
        // リターンタンク上の磁気ドラム
        [-1, 1].forEach(function (s) { fil.add(zroll(0.36, 1.9, mats.galvSteel, 52.0 + s * 0.9, by + 2.52, 4.30, 34), box(0.10, 0.70, 2.0, mats.safetyOrange, 52.0 + s * 0.9 + 0.45, by + 2.44, 4.30)); });
        fil.add(Z.makePipeRun([[67.45, by + 0.95, 4.0], [70.4, by + 0.95, 4.0], [fx - 1.95, by + 0.95, 4.0]], 0.13, mats.pipeCoolantDrain));
        const pump = Z.makePumpSet(1.2, mats, mats.pipeCoolantSupply);
        pump.position.set(fx, by, 2.3);
        fil.add(pump, Z.makePipeRun([[fx + 0.39, by + 0.86, 2.40], [fx + 0.39, by + 2.75, 2.40], [68.3, by + 2.75, 2.30]], 0.10, mats.pipeCoolantSupply));
        finish(root, fil, 'pltcm_tcm_filter');
    }

    global.ZRM.buildPltcmTcmDetails = buildPltcmTcmDetails;
})(window);
