/**
 * V6 ZRM ワークロール組替装置ビルダー
 * ・走行台車（床面レール・ギヤードモーター）
 * ・横移動テーブル（旧ロール受け／新ロール受けの2ポジション）
 * ・3段伸縮の押引き装置（ロールネックを把持するグリッパー付き）
 * ・新旧ワークロール待機ラック
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const WAIT_Z = 5.35;       // 待機位置
    const WORK_Z = 2.25;       // ミル前面位置
    const STROKE = 2.25;       // 押引きストローク
    const SLOT = 0.32;         // 新旧ロール受けの中心間距離

    function buildRollChanger(scene, mats) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const tag = Z.tagEquipment;
        const PASS = 1.65;
        const BARREL = 1.45;
        const WR_R = 0.045;
        const YU = PASS + WR_R + 0.0100;      // 引出し時の上ワークロール芯高さ
        const YL = PASS - WR_R + 0.0038;      // 同 下ワークロール芯高さ

        // --- 1. 走行レール（埋込みベースプレート・締結金具・終端ストッパー） ---
        const rails = new THREE.Group();
        [-0.72, 0.72].forEach(function (x) {
            rails.add(box(0.22, 0.02, 6.0, mats.darkSteel, x, 0.01, 4.60), box(0.022, 0.055, 6.0, mats.darkSteel, x, 0.045, 4.60), box(0.062, 0.030, 6.0, mats.galvSteel, x, 0.085, 4.60));
            for (let z = 1.75; z < 7.6; z += 0.55) {
                [-1, 1].forEach(function (s) { rails.add(box(0.05, 0.03, 0.09, mats.galvSteel, x + s * 0.055, 0.033, z)); });
            }
            rails.add(Z.makePlate([[-0.14, 0], [0.16, 0], [-0.06, 0.34], [-0.14, 0.34]], 0.12, mats.safetyYellow, 0, 0, 0));
            const st = rails.children[rails.children.length - 1];
            st.rotation.y = Math.PI / 2;
            st.position.set(x, 0.02, 7.60);
            rails.add(zroll(0.05, 0.09, mats.hoseRubber, x, 0.24, 7.42, 18));
        });
        // ケーブルチェーンの受け樋
        rails.add(box(0.012, 0.09, 5.6, mats.galvSteel, -1.13, 0.045, 4.7), box(0.012, 0.09, 5.6, mats.galvSteel, -0.97, 0.045, 4.7));
        for (let z = 2.0; z < 7.3; z += 0.075) rails.add(box(0.12, 0.05, 0.062, mats.hoseRubber, -1.05, 0.03, z));
        Z.compactGroup(rails);
        tag(rails, 'roll_change_rails');
        scene.add(rails);

        // --- 2. 走行台車 ---
        const carriageRoot = new THREE.Group();
        const body = new THREE.Group();
        const RAIL_TOP = 0.10;
        [-0.72, 0.72].forEach(function (x) {
            body.add(box(0.16, 0.24, 2.72, mats.safetyOrange, x, 0.40, 0.74));
            [-0.36, 1.78].forEach(function (z) {
                Z.addRailWheel(body, mats, x, RAIL_TOP + 0.125, z, 0.125);
                body.add(box(0.05, 0.22, 0.30, mats.safetyOrange, x + Math.sign(x) * 0.085, 0.27, z));
            });
        });
        [-0.52, 0.30, 1.10, 2.02].forEach(function (z) { body.add(box(1.36, 0.18, 0.14, mats.safetyOrange, 0, 0.40, z)); });
        body.add(box(1.30, 0.02, 1.05, mats.checkerPlate || mats.galvSteel, 0, 0.53, 1.52));
        // 走行駆動
        const m = Z.makeCoolingMotor(0.105, 0.26, mats.motorBody, mats.darkSteel);
        m.rotation.y = Math.PI / 2;
        m.position.set(0.18, 0.32, 1.78);
        body.add(m, box(0.20, 0.22, 0.22, mats.frameBlue, -0.10, 0.30, 1.78), Z.makeXRoll(0.026, 1.36, mats.galvSteel, 0, RAIL_TOP + 0.125, 1.78, 14));
        // 横移動テーブルの直動レールとシリンダー
        [-0.42, 0.42].forEach(function (z) {
            body.add(box(1.62, 0.07, 0.10, mats.safetyOrange, 0, 0.545, z), box(1.58, 0.03, 0.045, mats.galvSteel, 0, 0.595, z));
        });
        // 押引き装置の台座（溶接ペデスタル）
        [-0.17, 0.17].forEach(function (x) {
            body.add(Z.makePlate([[-0.52, 0], [0.52, 0], [0.36, 1.02], [-0.36, 1.02]], 0.03, mats.frameBlue, 0, 0, 0));
            const p = body.children[body.children.length - 1];
            p.rotation.y = Math.PI / 2;
            p.position.set(x, 0.50, 1.56);
        });
        body.add(box(0.38, 0.04, 0.80, mats.frameBlue, 0, 1.52, 1.56));
        [1.24, 1.88].forEach(function (z) { body.add(box(0.34, 0.80, 0.025, mats.frameBlue, 0, 0.92, z)); });
        // 伸縮ビーム外筒・駆動モーター
        [-0.105, 0.105].forEach(function (x) { body.add(box(0.03, 0.20, 1.16, mats.safetyYellow, x, PASS, 1.62)); });
        [-0.115, 0.115].forEach(function (y) { body.add(box(0.24, 0.03, 1.16, mats.safetyYellow, 0, PASS + y, 1.62)); });
        const m2 = Z.makeCoolingMotor(0.075, 0.22, mats.motorBody, mats.darkSteel);
        m2.position.set(0.24, PASS, 1.96);
        body.add(m2, box(0.16, 0.16, 0.10, mats.frameBlue, 0.20, PASS, 1.79));
        // 操作盤・配管・回転灯・手すり
        body.add(box(0.30, 0.46, 0.18, mats.panelPaint, 0.58, 0.96, 1.80), box(0.06, 0.24, 0.06, mats.galvSteel, 0.58, 0.63, 1.80));
        for (let i = 0; i < 4; i++) body.add(zroll(0.014, 0.02, [mats.ledGreen, mats.ledAmber, mats.ledRed, mats.lineWhite][i], 0.50 + i * 0.055, 1.08, 1.895, 10));
        body.add(post(0.012, 0.16, mats.galvSteel, 0.68, 1.27, 1.80, 8), post(0.034, 0.07, mats.ledAmber, 0.68, 1.38, 1.80, 16));
        body.add(Z.makeHose([[-0.80, 0.42, 1.9], [-1.02, 0.36, 1.8], [-1.06, 0.14, 1.5], [-1.05, 0.07, 1.1]], 0.026, mats.hoseRubber, 16));
        body.add(Z.makeHandrail([-0.76, 0.54, 1.10], [-0.76, 0.54, 2.06], 0.95, mats.safetyYellow));
        Z.compactGroup(body);
        carriageRoot.add(body);

        // --- 3. 横移動テーブル（ロール受け2組） ---
        const shiftTable = new THREE.Group();
        const frame = new THREE.Group();
        const mid = SLOT / 2;
        frame.add(box(0.98, 0.06, 1.06, mats.frameTeal, mid, 0.67, 0));
        [-0.42, 0.42].forEach(function (z) { [-0.26, 0.58].forEach(function (x) { frame.add(box(0.16, 0.06, 0.12, mats.brass, x, 0.625, z)); }); });
        [-0.44, 0.44].forEach(function (z) {
            [-0.145, mid, SLOT + 0.145].forEach(function (x) {
                frame.add(box(0.045, 1.20, 0.12, mats.frameTeal, x, 1.29, z));
                frame.add(Z.makePlate([[0, 0], [0.12, 0], [0, 0.26]], 0.02, mats.frameTeal, x + 0.02, 0.70, z));
            });
            [0, SLOT].forEach(function (x) {
                // 下ロールはV配置の受けローラー、上ロールは両脇の案内ローラーで支える
                [[YL, 0.0445, -0.0390], [YU, 0.0545, -0.0245]].forEach(function (c) {
                    [-1, 1].forEach(function (s) {
                        const ry = c[0] + c[2];
                        frame.add(zroll(0.0135, 0.09, mats.brass, x + s * c[1], ry, z, 14));
                        frame.add(box(0.075, 0.016, 0.07, mats.frameTeal, x + s * (c[1] + 0.046), ry - 0.004, z));
                    });
                });
            });
        });
        Z.compactGroup(frame);
        shiftTable.add(frame);

        /** チョックレスのワークロール1対（ネック・把持溝付き）。z=0が胴中心 */
        function rollPair(bodyMat, bandMat) {
            const g = new THREE.Group();
            [YL, YU].forEach(function (y) {
                g.add(zroll(WR_R, BARREL, bodyMat, 0, y, 0, 32));
                g.add(zroll(0.028, 0.22, mats.galvSteel, 0, y, 0.835, 20), zroll(0.028, 0.16, mats.galvSteel, 0, y, -0.805, 20));
                g.add(zroll(0.0465, 0.02, bandMat, 0, y, 0.700, 28));
            });
            Z.compactGroup(g);
            return g;
        }
        const spareNewWrGroup = rollPair(mats.chromeRoll, mats.ledGreen);
        spareNewWrGroup.position.x = SLOT;
        const carriedOldWrGroup = rollPair(mats.workRoll, mats.safetyOrange);
        carriedOldWrGroup.visible = false;
        shiftTable.add(spareNewWrGroup, carriedOldWrGroup);
        carriageRoot.add(shiftTable);
        const shiftCyl = Z.createActuator(mats, 0.036, 0.46, mats.safetyOrange);
        carriageRoot.add(shiftCyl.group);

        // --- 4. 押引き装置（伸縮ビーム2段＋グリッパーヘッド） ---
        const stage1 = new THREE.Group();
        stage1.add(box(0.150, 0.170, 1.18, mats.galvSteel, 0, PASS, 1.62), box(0.17, 0.02, 0.05, mats.brass, 0, PASS + 0.09, 1.06));
        Z.compactGroup(stage1);
        const extractorArm = new THREE.Group();
        extractorArm.add(box(0.105, 0.115, 1.18, mats.workRoll, 0, PASS, 1.62));
        extractorArm.add(box(0.13, 0.32, 0.055, mats.safetyYellow, 0, PASS + 0.016, 1.015));
        [YL, YU].forEach(function (y) {
            [-1, 1].forEach(function (s) { extractorArm.add(box(0.022, 0.060, 0.10, mats.darkSteel, s * 0.042, y, 0.955)); });
            extractorArm.add(zroll(0.030, 0.05, mats.brass, 0, y, 1.050, 16));
        });
        Z.compactGroup(extractorArm);
        carriageRoot.add(stage1, extractorArm);
        tag(carriageRoot, 'roll_changer_carriage');
        scene.add(carriageRoot);

        // --- 5. 新旧ワークロール待機ラック ---
        const rack = new THREE.Group();
        rack.position.set(2.45, 0, 5.6);
        [-0.50, 0.50].forEach(function (z) {
            [-0.62, 0.62].forEach(function (x) {
                rack.add(box(0.09, 1.50, 0.09, mats.frameTeal, x, 0.75, z), box(0.24, 0.02, 0.24, mats.darkSteel, x, 0.01, z));
            });
            [0.52, 0.92, 1.32].forEach(function (y) {
                rack.add(box(1.24, 0.09, 0.07, mats.frameTeal, 0, y, z));
                for (let i = 0; i < 8; i++) rack.add(box(0.03, 0.07, 0.09, mats.urethane, -0.54 + i * 0.154, y + 0.075, z));
            });
        });
        [-0.62, 0.62].forEach(function (x) { rack.add(box(0.06, 0.06, 0.94, mats.frameTeal, x, 0.22, 0), box(0.06, 0.06, 0.94, mats.frameTeal, x, 1.44, 0)); });
        [[0.52, mats.workRoll, mats.safetyOrange], [0.92, mats.workRoll, mats.safetyOrange], [1.32, mats.chromeRoll, mats.ledGreen]].forEach(function (lv) {
            for (let i = 0; i < 7; i++) {
                const x = -0.463 + i * 0.154;
                rack.add(zroll(WR_R, BARREL, lv[1], x, lv[0] + 0.095, 0, 28), zroll(0.028, 1.82, mats.galvSteel, x, lv[0] + 0.095, 0.03, 16), zroll(0.0465, 0.02, lv[2], x, lv[0] + 0.095, 0.700, 24));
            }
        });
        Z.compactGroup(rack);
        tag(rack, 'roll_rack');
        scene.add(rack);

        /**
         * tableX: 横移動テーブルの位置（0=旧ロール受けが中心 / -SLOT=新ロール受けが中心）
         * z: 台車のZ、arm: 押引きの前進量(0〜STROKE)
         */
        function setCarriagePose(tableX, z, arm) {
            const x = isFinite(tableX) ? Math.max(-SLOT, Math.min(0, tableX)) : 0;
            const a = isFinite(arm) ? Math.max(0, Math.min(STROKE, arm)) : 0;
            shiftTable.position.x = x;
            if (isFinite(z)) carriageRoot.position.z = Math.max(WORK_Z, Math.min(WAIT_Z, z));
            stage1.position.z = -a * 0.5;
            extractorArm.position.z = -a;
            shiftCyl.set([0.74, 0.62, -0.18], [0.22 + x, 0.62, -0.18]);
        }
        setCarriagePose(0, WAIT_Z, 0);

        return {
            carriageRoot: carriageRoot,
            shiftTable: shiftTable,
            extractorArm: extractorArm,
            spareNewWrGroup: spareNewWrGroup,
            carriedOldWrGroup: carriedOldWrGroup,
            setCarriagePose: setCarriagePose,
            WAIT_Z: WAIT_Z,
            WORK_Z: WORK_Z,
            STROKE: STROKE,
            SLOT: SLOT
        };
    }

    global.ZRM.buildRollChanger = buildRollChanger;
})(window);
