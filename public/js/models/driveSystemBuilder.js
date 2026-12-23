/**
 * V2 主電動機・スピンドル・ピニオンスタンド・リール駆動 および
 * 電気室機器（高圧受配電盤・MCC・分電盤・PLC盤・VVVFドライブ盤・特殊計測器盤）ビルダー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildDriveSystem(scene, mats) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeBoltedFlange = global.ZRM.makeBoltedFlange;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
        const tag = global.ZRM.tagEquipment;
        const addMark = global.ZRM.addRollRotationMark;

        const PASSLINE_Y = 1.65;
        const rotatingSpindles = [];

        // 1. 4軸ユニバーサルスピンドル
        const spindlesGroup = new THREE.Group();
        const spindleCoords = [
            { x: -0.205, y: PASSLINE_Y + 0.285, sign: 1 },
            { x: 0.205, y: PASSLINE_Y + 0.285, sign: 1 },
            { x: -0.205, y: PASSLINE_Y - 0.285, sign: -1 },
            { x: 0.205, y: PASSLINE_Y - 0.285, sign: -1 }
        ];
        spindleCoords.forEach(function (c) {
            const shaftG = new THREE.Group();
            shaftG.position.set(c.x, c.y, -2.55);
            const body = makeZRoll(0.082, 3.15, mats.chromeRoll, 0, 0, 0, 18);
            addMark(body, 0.088, 0.0, mats.safetyYellow);
            shaftG.add(body);
            shaftG.add(makeZRoll(0.115, 0.24, mats.brass, 0, 0, 1.45, 16));
            shaftG.add(makeZRoll(0.115, 0.24, mats.brass, 0, 0, -1.45, 16));
            shaftG.add(makeBox(0.17, 0.03, 2.7, mats.safetyOrange, 0, 0, 0));
            spindlesGroup.add(shaftG);
            // スピンドル両端ヨーク型ユニバーサルジョイントクロス
            shaftG.add(makeBox(0.24, 0.08, 0.26, mats.darkSteel, 0, 0, 1.45));
            shaftG.add(makeBox(0.08, 0.24, 0.26, mats.darkSteel, 0, 0, -1.45));
            rotatingSpindles.push({ mesh: shaftG, sign: c.sign });
        });
        spindlesGroup.add(makeBox(1.15, 1.3, 0.22, mats.darkSteel, 0, 0.65, -2.55));
        tag(spindlesGroup, 'spindles');
        scene.add(spindlesGroup);

        // 2. ピニオンスタンド＆減速機 (X = 0, Z = -4.8)
        const pinionGroup = new THREE.Group();
        pinionGroup.position.set(0, 0, -4.8);
        const pinionCase = global.ZRM.buildGearcase(mats, { w: 1.65, h: 2.62, d: 1.30, shaftY: PASSLINE_Y, mat: mats.frameBlue });
        pinionGroup.add(pinionCase);
        // 4本の出力軸（スピンドル側）の軸受カバー
        spindleCoords.forEach(function (c) {
            const f = makeBoltedFlange(0.150, 0.07, 8, mats.galvSteel, mats.darkSteel);
            f.position.set(c.x, c.y, 0.69);
            pinionGroup.add(f);
        });
        const inCov = makeBoltedFlange(0.36, 0.08, 12, mats.galvSteel, mats.darkSteel);
        inCov.position.set(0, 1.35, -0.69);
        pinionGroup.add(inCov);
        const mainCoupling = makeBoltedFlange(0.32, 0.62, 10, mats.brass, mats.darkSteel);
        mainCoupling.position.set(0, 1.35, -0.95);
        pinionGroup.add(mainCoupling);
        global.ZRM.compactGroup(pinionGroup);
        tag(pinionGroup, 'pinion_stand');
        scene.add(pinionGroup);

        // 3. ミル主電動機（冷却フィン付タンデムモーター: X = 0, Z = -7.0）
        const mainMotorGroup = new THREE.Group();
        mainMotorGroup.position.set(0, 0, -7.0);
        mainMotorGroup.add(makeBox(2.3, 0.36, 3.3, mats.darkSteel, 0, 0.18, 0));
        const m1 = makeCoolingMotor(0.90, 1.32, mats.motorBody, mats.darkSteel);
        m1.position.set(0, 1.35, 0.78);
        const m2 = makeCoolingMotor(0.90, 1.32, mats.motorBody, mats.darkSteel);
        m2.position.set(0, 1.35, -0.78);
        mainMotorGroup.add(m1, m2);
        mainMotorGroup.add(makeBox(1.45, 0.70, 2.9, mats.frameTeal, 0, 2.45, 0));
        mainMotorGroup.add(makeBox(0.32, 0.65, 0.85, mats.safetyYellow, 1.05, 1.4, 0.4));
        tag(mainMotorGroup, 'main_motor');
        scene.add(mainMotorGroup);

        // 4. リール駆動装置（減速機の下段入力軸へ直結する主電動機: POR / LTR / RTR）
        const L = global.ZRM.ZRM_LAYOUT;
        const INPUT_Y = 0.62;
        function createReelDrive(xPos, eqId, scale) {
            const s = scale || 1.0;
            const g = new THREE.Group();
            g.position.set(xPos, 0, 0);
            const len = 1.30 * s;
            const mz = -2.98 - len / 2;
            const rm = makeCoolingMotor(0.50 * s, len, mats.motorBody, mats.darkSteel);
            rm.position.set(0, INPUT_Y, mz);
            g.add(rm);
            // 共通台盤（形鋼枠）・据付脚・ジャッキボルト
            [-0.46, 0.46].forEach(function (x) {
                g.add(makeBox(0.16, 0.14, len + 0.36, mats.darkSteel, x * s, 0.07, mz));
                [-0.36, 0.36].forEach(function (k) {
                    g.add(makeBox(0.20 * s, 0.09, 0.22, mats.frameBlue, x * s, 0.185, mz + k * len));
                    g.add(global.ZRM.makePost(0.020, 0.12, mats.galvSteel, (x + Math.sign(x) * 0.06) * s, 0.23, mz + k * len, 8));
                });
            });
            // 上置き強制冷却ファン＋端子箱
            g.add(makeBox(0.60 * s, 0.26 * s, 0.84 * s, mats.frameTeal, 0, INPUT_Y + 0.60 * s, mz));
            for (let i = 0; i < 5; i++) g.add(makeBox(0.012, 0.016, 0.70 * s, mats.darkSteel, 0.306 * s, INPUT_Y + (0.52 + i * 0.04) * s, mz));
            const fan = makeCoolingMotor(0.13 * s, 0.24 * s, mats.motorBody, mats.darkSteel);
            fan.rotation.x = Math.PI / 2;
            fan.position.set(0, INPUT_Y + 0.86 * s, mz);
            g.add(fan, makeBox(0.16, 0.30 * s, 0.34 * s, mats.panelPaint, 0.56 * s, INPUT_Y + 0.06, mz + 0.15));
            // 入力軸カップリング（安全カバーは上半分のみ）
            const shaft = makeBoltedFlange(0.19 * s, 0.30, 8, mats.galvSteel, mats.darkSteel);
            shaft.position.set(0, INPUT_Y, -2.66);
            g.add(shaft, makeZRoll(0.075, 0.80, mats.galvSteel, 0, INPUT_Y, -2.56, 20));
            const inF = makeBoltedFlange(0.17, 0.07, 8, mats.galvSteel, mats.darkSteel);
            inF.position.set(0, INPUT_Y, -2.19);
            g.add(inF);
            const fixed = new THREE.Group();
            g.children.slice().forEach(function (o) { if (o !== shaft) fixed.add(o); });
            g.add(fixed);
            global.ZRM.compactGroup(fixed);
            tag(g, eqId);
            scene.add(g);
            return { group: g, shaft: shaft };
        }
        const ltrDrive = createReelDrive(L.LTR_X, 'ltr_drive', 1.0);
        const rtrDrive = createReelDrive(L.RTR_X, 'rtr_drive', 1.0);
        createReelDrive(L.POR_X, 'por_drive', 0.86);

        // ============================================================
        // 5. 電気室内部の盤列（Z = -10.5 ＆ Z = -12.8）
        // ============================================================
        function createCabinetLineup(xCenter, zPos, count, widthPer, height, depth, bodyMat, ledMat, eqId, hasScreen) {
            const g = new THREE.Group();
            g.position.set(xCenter, 0.18, zPos);
            g.add(makeBox(count * widthPer + 0.25, 0.10, depth + 0.25, mats.darkSteel, 0, 0.05, 0));
            const startX = -((count - 1) * widthPer) * 0.5;
            for (let i = 0; i < count; i++) {
                const x = startX + i * widthPer;
                g.add(makeBox(widthPer - 0.06, height, depth, bodyMat, x, height * 0.5 + 0.1, 0));
                g.add(makeBox(0.08, 0.08, 0.04, ledMat, x + widthPer * 0.25, height - 0.22, depth * 0.5 + 0.02));
                if (hasScreen) {
                    const scrMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.48 });
                    g.add(makeBox(widthPer * 0.44, 0.24, 0.04, scrMat, x, height * 0.68, depth * 0.5 + 0.02));
                }
            }
            global.ZRM.compactGroup(g);
            tag(g, eqId);
            scene.add(g);
            return g;
        }

        // 前列 (Z = -10.5): VVVFドライブ盤（左〜中央） ＋ 特殊計測器盤（右）
        createCabinetLineup(-2.0, -10.5, 5, 0.96, 2.35, 0.90, mats.panelCabinet, mats.ledGreen, 'elec_drive_panels', true);
        createCabinetLineup(3.2, -10.5, 3, 0.96, 2.25, 0.85, mats.frameTeal, mats.ledAmber, 'elec_gauge_panel', true);

        // 後列 (Z = -12.8): 高圧受配電盤 / MCC / 分電盤 / PLC・AGC盤
        createCabinetLineup(-5.5, -12.8, 3, 1.05, 2.45, 1.05, mats.hvCabinet, mats.ledRed, 'elec_hv_panel', false);
        createCabinetLineup(-1.8, -12.8, 3, 0.95, 2.30, 0.85, mats.panelCabinet, mats.ledGreen, 'elec_mcc_panel', false);
        createCabinetLineup(1.8, -12.8, 2, 0.90, 2.15, 0.75, mats.frameBlue, mats.ledGreen, 'elec_dist_panel', false);
        createCabinetLineup(4.8, -12.8, 3, 0.95, 2.25, 0.85, mats.panelCabinet, mats.ledAmber, 'elec_plc_panel', true);

        function rotateDrives(dt, surfaceSpeed, dir) {
            if (!surfaceSpeed || !dir) return;
            const angular = (surfaceSpeed * dir / 0.12) * dt;
            rotatingSpindles.forEach(function (s) {
                s.mesh.rotation.z += (s.sign === 1 ? angular : -angular);
            });
            mainCoupling.rotation.z += angular * 0.7;
            ltrDrive.shaft.rotation.z -= (surfaceSpeed * dir / 0.35) * dt;
            rtrDrive.shaft.rotation.z -= (surfaceSpeed * dir / 0.35) * dt;
        }

        return {
            rotatingSpindles: rotatingSpindles,
            rotateDrives: rotateDrives
        };
    }

    global.ZRM.buildDriveSystem = buildDriveSystem;
})(window);
