/**
 * V2 地下B1F配置 油圧装置・クーラント装置 ＆ 1F立上ライザー配管・排気設備ビルダー
 * 油圧ポンプ・弁台・クーラントタンク・供給ポンプ・濾過・熱交換器はすべて地下B1F (Y = -4.0) へ配置。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildUtilitySystems(scene, mats) {
        const makeBox = global.ZRM.makeBox;
        const makePipeRun = global.ZRM.makePipeRun;
        const makeBoltedFlange = global.ZRM.makeBoltedFlange;
        const makeValveAssembly = global.ZRM.makeValveAssembly;
        const makePressureGauge = global.ZRM.makePressureGauge;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
        const tag = global.ZRM.tagEquipment;

        const B1F_Y = -4.0;

        // ============================================================
        // 7. 地下B1F 油圧装置 (X = -8.5 ~ -2.0, Y = -4.0)
        // ============================================================
        // 7-1. メイン油圧ユニット HPU (X = -6.5, Z = -6.2)
        const hpuGroup = new THREE.Group();
        hpuGroup.position.set(-6.5, B1F_Y, -6.2);
        hpuGroup.add(makeBox(3.5, 0.16, 2.3, mats.darkSteel, 0, 0.08, 0));
        hpuGroup.add(makeBox(2.2, 1.35, 1.65, mats.safetyOrange, -0.45, 0.84, 0));
        hpuGroup.add(makeBox(0.18, 0.8, 0.06, mats.chromeRoll, -0.45, 0.85, 0.85));
        [-0.45, 0.45].forEach(function (zOff) {
            const pMotor = makeCoolingMotor(0.24, 0.65, mats.motorBody, mats.darkSteel);
            pMotor.rotation.y = Math.PI / 2;
            pMotor.position.set(1.05, 0.52, zOff);
            hpuGroup.add(pMotor);
            hpuGroup.add(makeBox(0.32, 0.36, 0.32, mats.darkSteel, 0.55, 0.52, zOff));
            const hpuVal = makeValveAssembly(0.85, mats.darkSteel, mats.safetyOrange);
            hpuVal.position.set(0.55, 0.85, zOff);
            hpuGroup.add(hpuVal);
        });
        for (let i = 0; i < 4; i++) {
            const xOff = -1.2 + i * 0.48;
            const acc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.15, 18), mats.safetyYellow);
            acc.position.set(xOff, 2.1, -0.42);
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), mats.safetyYellow);
            cap.position.set(xOff, 2.68, -0.42);
            hpuGroup.add(acc, cap);
        }
        // HPU 圧力計パネル＋縦型液面計ガラス管
        hpuGroup.add(makeBox(0.75, 0.42, 0.15, mats.panelCabinet, 0.2, 1.82, 0.68));
        const g1 = makePressureGauge(0.09, mats);
        g1.position.set(0.02, 1.84, 0.77);
        const g2 = makePressureGauge(0.09, mats);
        g2.position.set(0.36, 1.84, 0.77);
        const sightGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 10), mats.glassPanel);
        sightGlass.position.set(-0.85, 0.88, 0.86);
        hpuGroup.add(g1, g2, sightGlass);
        global.ZRM.compactGroup(hpuGroup);
        tag(hpuGroup, 'hpu_unit');
        scene.add(hpuGroup);

        // 7-2. 地下高圧圧下用サーボバルブスタンド (X = -2.6, Z = -4.5)
        const servoStand = new THREE.Group();
        servoStand.position.set(-2.6, B1F_Y, -4.5);
        servoStand.add(makeBox(1.3, 0.14, 1.05, mats.darkSteel, 0, 0.07, 0));
        servoStand.add(makeBox(1.15, 1.5, 0.14, mats.frameBlue, 0, 0.88, -0.35));
        servoStand.add(makeBox(0.95, 0.65, 0.32, mats.chromeRoll, 0, 1.15, -0.1));
        for (let i = 0; i < 4; i++) {
            const x = -0.34 + i * 0.22;
            servoStand.add(makeBox(0.14, 0.28, 0.24, mats.safetyOrange, x, 1.22, 0.15));
            servoStand.add(makeBox(0.06, 0.06, 0.04, mats.ledGreen, x, 1.42, 0.16));
        }
        const miniAcc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.85, 16), mats.safetyYellow);
        miniAcc.position.set(0.42, 1.85, -0.15);
        servoStand.add(miniAcc);
        global.ZRM.compactGroup(servoStand);
        tag(servoStand, 'servo_valve_stand');
        scene.add(servoStand);

        // 7-3. 地下補助油圧バルブスタンド (X = -4.4, Z = -4.5)
        const auxStand = new THREE.Group();
        auxStand.position.set(-4.4, B1F_Y, -4.5);
        auxStand.add(makeBox(1.3, 0.14, 1.05, mats.darkSteel, 0, 0.07, 0));
        auxStand.add(makeBox(1.15, 1.4, 0.14, mats.frameTeal, 0, 0.84, -0.35));
        auxStand.add(makeBox(1.0, 0.55, 0.28, mats.darkSteel, 0, 1.08, -0.1));
        for (let i = 0; i < 5; i++) {
            auxStand.add(makeBox(0.12, 0.20, 0.22, mats.safetyYellow, -0.4 + i * 0.2, 1.10, 0.14));
        }
        global.ZRM.compactGroup(auxStand);
        tag(auxStand, 'aux_valve_stand');
        scene.add(auxStand);

        // 7-4. 高圧油圧ライザー配管（B1F弁台 → 1F床貫通 → ミル/リール）
        const hydPipeGroup = new THREE.Group();
        // B1F HPU → 弁台
        hydPipeGroup.add(makePipeRun([
            [-5.2, B1F_Y + 1.5, -6.0],
            [-4.4, B1F_Y + 1.5, -6.0],
            [-4.4, B1F_Y + 1.5, -4.5],
            [-2.6, B1F_Y + 1.5, -4.5]
        ], 0.055, mats.pipeHydraulic));
        // サーボ弁台 → 1Fミル上部圧下シリンダー立上げ
        hydPipeGroup.add(makePipeRun([
            [-2.6, B1F_Y + 1.55, -4.3],
            [-2.6, B1F_Y + 2.6, -4.3],
            [-2.6, B1F_Y + 2.6, -1.35],
            [-2.6, 2.85, -1.35],
            [-0.55, 3.35, -0.95],
            [-0.55, 3.70, -0.20]
        ], 0.05, mats.pipeHydraulic));
        hydPipeGroup.add(makePipeRun([
            [-2.35, B1F_Y + 1.55, -4.3],
            [-2.35, B1F_Y + 2.4, -4.3],
            [-2.35, B1F_Y + 2.4, -1.5],
            [-2.35, 2.65, -1.5],
            [0.55, 3.35, -0.95],
            [0.55, 3.70, -0.20]
        ], 0.045, mats.pipeReturn));
        // 補助弁台 → 1F POR/LTR/RTR油圧ヘッダー
        hydPipeGroup.add(makePipeRun([
            [-4.4, B1F_Y + 1.4, -4.3],
            [-4.4, B1F_Y + 2.8, -2.2],
            [-4.4, 0.12, -2.2],
            [-4.4, 0.12, -5.2],
            [global.ZRM.ZRM_LAYOUT.POR_X, 0.12, -5.2],
            [global.ZRM.ZRM_LAYOUT.POR_X, 0.12, -4.75]
        ], 0.04, mats.pipeHydraulic));
        global.ZRM.compactGroup(hydPipeGroup);
        tag(hydPipeGroup, 'hydraulic_piping');
        scene.add(hydPipeGroup);

        // ============================================================
        // 8. 地下B1F クーラント装置 (X = +3.5 ~ +9.8, Y = -4.0)
        // ============================================================
        // 8-1. 地下圧延油クーラントタンク (X = +6.8, Z = -6.8)
        const cTankGroup = new THREE.Group();
        cTankGroup.position.set(6.8, B1F_Y, -6.8);
        cTankGroup.add(makeBox(4.5, 0.18, 2.5, mats.darkSteel, 0, 0.09, 0));
        cTankGroup.add(makeBox(2.1, 1.8, 2.2, mats.frameTeal, -1.1, 1.08, 0));
        cTankGroup.add(makeBox(2.1, 1.8, 2.2, mats.pipeCoolantSupply, 1.1, 1.08, 0));
        const hatch1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 18), mats.darkSteel);
        hatch1.position.set(-1.1, 2.02, 0);
        const hatch2 = hatch1.clone();
        hatch2.position.set(1.1, 2.02, 0);
        const agitator = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.55, 16), mats.motorBody);
        agitator.position.set(-1.1, 2.35, 0.45);
        cTankGroup.add(hatch1, hatch2, agitator);
        global.ZRM.compactGroup(cTankGroup);
        tag(cTankGroup, 'coolant_tank');
        scene.add(cTankGroup);

        // 8-2. 地下クーラント供給ポンプユニット (X = +4.0, Z = -5.8)
        const cPumpGroup = new THREE.Group();
        cPumpGroup.position.set(4.0, B1F_Y, -5.8);
        cPumpGroup.add(makeBox(1.85, 0.16, 2.2, mats.darkSteel, 0, 0.08, 0));
        [-0.65, 0, 0.65].forEach(function (zOff) {
            const motor = makeCoolingMotor(0.24, 0.68, mats.motorBody, mats.darkSteel);
            motor.rotation.y = Math.PI / 2;
            motor.position.set(-0.35, 0.52, zOff);
            const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 18), mats.pipeCoolantSupply);
            volute.rotation.z = Math.PI / 2;
            volute.position.set(0.32, 0.52, zOff);
            const pValve = makeValveAssembly(0.8, mats.pipeCoolantSupply, mats.safetyYellow);
            pValve.position.set(0.32, 0.90, zOff);
            cPumpGroup.add(motor, volute, pValve);
        });
        cPumpGroup.add(makeBox(0.22, 0.22, 1.9, mats.pipeCoolantSupply, 0.32, 1.05, 0));
        global.ZRM.compactGroup(cPumpGroup);
        tag(cPumpGroup, 'coolant_pump');
        scene.add(cPumpGroup);

        // 8-3. 地下クーラント濾過装置 (X = +6.6, Z = -4.4)
        const cFilterGroup = new THREE.Group();
        cFilterGroup.position.set(6.6, B1F_Y, -4.4);
        cFilterGroup.add(makeBox(2.6, 0.14, 1.4, mats.darkSteel, 0, 0.07, 0));
        [-0.65, 0.65].forEach(function (xOff) {
            const vessel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 1.65, 22), mats.chromeRoll);
            vessel.position.set(xOff, 1.02, 0);
            const dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), mats.chromeRoll);
            dome.position.set(xOff, 1.84, 0);
            const flange = makeBoltedFlange(0.52, 0.09, 12, mats.frameTeal, mats.chromeRoll);
            flange.rotation.x = Math.PI / 2;
            flange.position.set(xOff, 1.82, 0);
            const fGauge = makePressureGauge(0.08, mats);
            fGauge.position.set(xOff, 2.02, 0.42);
            cFilterGroup.add(vessel, dome, flange, fGauge);
        });
        cFilterGroup.add(makeBox(0.85, 0.65, 0.55, mats.safetyYellow, 0, 0.5, 0.45));
        global.ZRM.compactGroup(cFilterGroup);
        tag(cFilterGroup, 'coolant_filter');
        scene.add(cFilterGroup);

        // 8-4. 地下プレート式熱交換器 (X = +9.0, Z = -5.6)
        const cCoolerGroup = new THREE.Group();
        cCoolerGroup.position.set(9.0, B1F_Y, -5.6);
        cCoolerGroup.add(makeBox(1.5, 0.14, 1.7, mats.darkSteel, 0, 0.07, 0));
        cCoolerGroup.add(makeBox(0.14, 1.65, 0.95, mats.frameBlue, -0.58, 0.96, 0));
        cCoolerGroup.add(makeBox(0.14, 1.65, 0.95, mats.frameBlue, 0.58, 0.96, 0));
        for (let i = -4; i <= 4; i++) {
            cCoolerGroup.add(makeBox(0.05, 1.48, 0.86, mats.chromeRoll, i * 0.11, 0.96, 0));
        }
        global.ZRM.compactGroup(cCoolerGroup);
        tag(cCoolerGroup, 'coolant_cooler');
        scene.add(cCoolerGroup);

        // 8-5. クーラント供給ライザー＆自然流下ドレン配管 (B1F ↔ 1Fミル)
        const cPipeGroup = new THREE.Group();
        cPipeGroup.add(makePipeRun([
            [4.3, B1F_Y + 1.05, -5.8],
            [4.3, B1F_Y + 1.55, -4.4],
            [5.8, B1F_Y + 1.55, -4.4],
            [9.0, B1F_Y + 1.55, -5.0],
            [9.0, B1F_Y + 2.45, -5.0],
            [3.2, B1F_Y + 2.45, -1.6],
            [3.2, 2.20, -1.6],
            [0.95, 1.95, -1.1]
        ], 0.075, mats.pipeCoolantSupply));
        // ミル下部ドレンパン → 地下ダーティ槽へ自然流下戻り
        cPipeGroup.add(makeBox(3.0, 0.16, 2.5, mats.pipeCoolantDrain, 0, -0.05, 0));
        cPipeGroup.add(makePipeRun([
            [1.4, -0.15, -0.8],
            [2.4, -1.8, -2.5],
            [5.6, B1F_Y + 1.6, -6.8]
        ], 0.11, mats.pipeCoolantDrain));
        global.ZRM.compactGroup(cPipeGroup);
        tag(cPipeGroup, 'coolant_piping');
        scene.add(cPipeGroup);

        // 8-6. ヒューム排気フード＆ダクト・ミストコレクター
        const exhaustGroup = new THREE.Group();
        const hoodGeo = new THREE.CylinderGeometry(0.55, 1.6, 0.72, 4);
        hoodGeo.rotateY(Math.PI / 4);
        const hood = new THREE.Mesh(hoodGeo, mats.exhaustDuct);
        hood.position.set(0, 4.65, 0);
        exhaustGroup.add(hood);
        exhaustGroup.add(makePipeRun([
            [0, 5.0, 0],
            [0, 5.5, 0],
            [0, 5.5, -5.5],
            [4.5, 5.5, -7.8],
            [4.5, 1.4, -7.8]
        ], 0.32, mats.exhaustDuct));
        const demister = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.8, 22), mats.frameTeal);
        demister.position.set(4.5, 1.4, -7.8);
        exhaustGroup.add(demister);
        global.ZRM.compactGroup(exhaustGroup);
        tag(exhaustGroup, 'fume_exhaust');
        scene.add(exhaustGroup);

        return {
            hpuGroup: hpuGroup,
            cTankGroup: cTankGroup,
            exhaustGroup: exhaustGroup
        };
    }

    global.ZRM.buildUtilitySystems = buildUtilitySystems;
})(window);
