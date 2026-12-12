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
        const REEL_Y = 1.10;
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
        pinionGroup.add(makeBox(1.9, 0.3, 1.65, mats.darkSteel, 0, 0.15, 0));
        pinionGroup.add(makeBox(1.65, 2.15, 1.35, mats.frameBlue, 0, 1.35, 0));
        pinionGroup.add(makeBox(1.45, 0.25, 1.15, mats.darkSteel, 0, 2.52, 0));
        // ピニオン側ボルト点検カバー＋給油ブリーザー
        const pCov = makeBoltedFlange(0.42, 0.08, 10, mats.darkSteel, mats.chromeRoll);
        pCov.rotation.y = Math.PI / 2;
        pCov.position.set(0.84, 1.35, 0);
        pinionGroup.add(pCov);
        const mainCoupling = makeBoltedFlange(0.32, 0.62, 10, mats.brass, mats.darkSteel);
        mainCoupling.position.set(0, 1.35, -0.95);
        pinionGroup.add(mainCoupling);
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

        // 4. リール駆動装置（冷却フィン付モーター＋ボルト減速機: POR / LTR / RTR）
        function createReelDrive(xPos, zPos, eqId, scale) {
            const s = scale || 1.0;
            const g = new THREE.Group();
            g.position.set(xPos, 0, zPos);
            g.add(makeBox(1.5 * s, 0.25, 2.4 * s, mats.darkSteel, 0, 0.125, 0));
            g.add(makeBox(1.25 * s, 1.35 * s, 0.95 * s, mats.frameBlue, 0, 0.82 * s, 0.72 * s));
            const gbCov = makeBoltedFlange(0.32 * s, 0.06, 8, mats.darkSteel, mats.chromeRoll);
            gbCov.rotation.y = Math.PI / 2;
            gbCov.position.set(0.64 * s, 0.82 * s, 0.72 * s);
            g.add(gbCov);
            const shaft = makeBoltedFlange(0.22 * s, 0.95, 8, mats.chromeRoll, mats.darkSteel);
            shaft.position.set(0, REEL_Y, 1.42);
            g.add(shaft);
            const rm = makeCoolingMotor(0.56 * s, 1.30 * s, mats.motorBody, mats.darkSteel);
            rm.position.set(0, 0.95 * s, -0.55 * s);
            g.add(rm);
            g.add(makeBox(0.75 * s, 0.42 * s, 0.95 * s, mats.frameTeal, 0, 1.68 * s, -0.55 * s));
            tag(g, eqId);
            scene.add(g);
            return { group: g, shaft: shaft };
        }
        const ltrDrive = createReelDrive(-6.6, -3.1, 'ltr_drive', 1.0);
        const rtrDrive = createReelDrive(6.6, -3.1, 'rtr_drive', 1.0);
        createReelDrive(-11.5, -2.9, 'por_drive', 0.84);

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
