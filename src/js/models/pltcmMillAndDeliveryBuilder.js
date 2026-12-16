/**
 * PLTCM IH・TCM 6Hi(透過/ベンダー/シフト/上下圧下)・計測群・クーラント・カローゼル・検査・運転室/電気室 ビルダー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmMillAndDelivery(root, mats, ctx) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeCylinderBetween = global.ZRM.makeCylinderBetween;
        const makeIBeam = global.ZRM.makeIBeam;
        const makePillowBlock = global.ZRM.makePillowBlock;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
        const makeValveAssembly = global.ZRM.makeValveAssembly;
        const makePressureGauge = global.ZRM.makePressureGauge;
        const addContactShadow = global.ZRM.addContactShadow;
        const addMark = global.ZRM.addRollRotationMark;
        const tag = global.ZRM.tagEquipment;

        const PASS_Y = 1.65;
        const housingMeshes = ctx.housingMeshes;
        const elecWallMeshes = ctx.elecWallMeshes;
        const processRolls = ctx.processRolls;
        const tcmRolls = ctx.tcmRolls;

        // ============================================================
        // 3. IH 誘導加熱装置・#7 ブライドル (1F TCM入側)
        // ============================================================
        // 3-1. IH 誘導加熱装置 (X = +28.0, Y = 1.65) - ヘリカル銅巻線コイル造形
        const ihGroup = new THREE.Group();
        ihGroup.position.set(28.0, 0, 0);
        ihGroup.add(makeBox(1.45, 1.15, 1.85, mats.darkSteel, 0, 0.575, 0)); // 絶縁架台
        ihGroup.add(makeBox(1.30, 0.25, 1.65, mats.frameBlue, 0, 2.35, 0));  // 電磁コア上部
        // 水冷銅管ヘリカルソレノイド巻線ループ
        for (let t = -0.45; t <= 0.45; t += 0.18) {
            ihGroup.add(makeBox(0.08, 0.46, 1.56, mats.brass, t, PASS_Y, 0));
        }
        ihGroup.add(makeBox(1.15, 1.35, 0.72, mats.safetyOrange, 0, 1.25, -1.45)); // 高周波整合盤
        ihGroup.add(makeCylinderBetween([0, 1.6, -1.1], [0, 1.8, -0.78], 0.06, mats.brass, 10));
        tag(ihGroup, 'pltcm_ih');
        root.add(ihGroup);

        // 3-2. #7 ブライドルロール（TCM入側 X = +29.6, Y = 1.65）
        ctx.buildBridleUnit(29.6, PASS_Y, 'pltcm_bridle7');

        // ============================================================
        // 4. TCM 6Hi 5スタンド (F1〜F5)・透過/ベンダー/シフト/下側圧下/上側ウェッジ・計測・交換台車・クーラント
        // ============================================================
        const tcmGroup = new THREE.Group();
        const tcmDrivesGroup = new THREE.Group();
        const standList = [];
        const sprayConeMeshes = [];

        const tcmHousingMat = mats.housingSolid.clone ? mats.housingSolid.clone() : mats.housingSolid;

        for (let st = 0; st < 5; st++) {
            const sx = 32.4 + st * 2.0;
            const stGrp = new THREE.Group();
            stGrp.position.set(sx, 0, 0);

            // 外枠ハウジング（操作側/駆動側ポスト＋トップクロスビーム → ハウジング透過対応）
            const hPostF = makeBox(1.05, 3.85, 0.34, tcmHousingMat, 0, 1.925, 1.05);
            const hPostB = makeBox(1.05, 3.85, 0.34, tcmHousingMat, 0, 1.925, -1.05);
            const hTop = makeBox(1.12, 0.42, 2.48, tcmHousingMat, 0, 3.92, 0);
            const hBot = makeBox(1.18, 0.36, 2.48, mats.darkSteel, 0, 0.18, 0);
            stGrp.add(hPostF, hPostB, hTop, hBot);
            housingMeshes.push(hPostF, hPostB, hTop);

            // --- 6Hi ロール群 (WR上下 + IMR上下 + BUR上下) ---
            const wrU = makeZRoll(0.095, 1.48, mats.workRoll, 0, PASS_Y + 0.105, 0, 18);
            const wrL = makeZRoll(0.095, 1.48, mats.workRoll, 0, PASS_Y - 0.105, 0, 18);
            const imrU = makeZRoll(0.145, 1.56, mats.chromeRoll, 0, PASS_Y + 0.36, 0, 18);
            const imrL = makeZRoll(0.145, 1.56, mats.chromeRoll, 0, PASS_Y - 0.36, 0, 18);
            const buU = makeZRoll(0.28, 1.48, mats.bubRoll, 0, PASS_Y + 0.80, 0, 22);
            const buL = makeZRoll(0.28, 1.48, mats.bubRoll, 0, PASS_Y - 0.80, 0, 22);
            addMark(wrU, 0.09, 0.74, mats.darkSteel);
            addMark(wrL, 0.09, 0.74, mats.darkSteel);
            addMark(imrU, 0.14, 0.78, mats.safetyOrange);
            addMark(imrL, 0.14, 0.78, mats.safetyOrange);
            stGrp.add(wrU, wrL, imrU, imrL, buU, buL);
            tcmRolls.push({ mesh: wrU, radius: 0.095, stand: st, sign: 1 }, { mesh: wrL, radius: 0.095, stand: st, sign: -1 });

            // --- WR / IMR チョック＆油圧ベンダーシリンダーブロック ---
            const benderBlocks = [];
            [-0.82, 0.82].forEach(function (cz) {
                const wrChockU = makeBox(0.34, 0.18, 0.18, mats.frameBlue, 0, PASS_Y + 0.11, cz);
                const wrChockL = makeBox(0.34, 0.18, 0.18, mats.frameBlue, 0, PASS_Y - 0.11, cz);
                const imrChockU = makeBox(0.38, 0.22, 0.18, mats.frameTeal, 0, PASS_Y + 0.36, cz);
                const imrChockL = makeBox(0.38, 0.22, 0.18, mats.frameTeal, 0, PASS_Y - 0.36, cz);
                const benderCyl = makeBox(0.14, 0.26, 0.14, mats.safetyOrange, 0.22, PASS_Y + 0.24, cz);
                const benderCylL = makeBox(0.14, 0.26, 0.14, mats.safetyOrange, 0.22, PASS_Y - 0.24, cz);
                stGrp.add(wrChockU, wrChockL, imrChockU, imrChockL, benderCyl, benderCylL);
                benderBlocks.push(benderCyl, benderCylL);
            });

            // --- IMRシフト機構 ＆ WRシフト機構（操作側 Z > 0 シフトビーム＋シリンダー）---
            const imrShiftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 12), mats.safetyYellow);
            imrShiftRod.rotation.x = Math.PI / 2;
            imrShiftRod.position.set(-0.24, PASS_Y + 0.36, 1.25);
            const wrShiftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 12), mats.safetyOrange);
            wrShiftRod.rotation.x = Math.PI / 2;
            wrShiftRod.position.set(0.24, PASS_Y + 0.105, 1.25);
            stGrp.add(imrShiftRod, wrShiftRod);

            // --- 下側：油圧圧下装置（ボトムロール圧下サーボシリンダー左右2基）---
            const hydGroup = new THREE.Group();
            [-0.65, 0.65].forEach(function (hz) {
                const body = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.38, 16), mats.safetyOrange);
                body.position.set(0, 0.44, hz);
                const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 16), mats.chromeRoll);
                ram.position.set(0, 0.62, hz);
                hydGroup.add(body, ram);
            });
            stGrp.add(hydGroup);

            // --- 上側：パスライン調整装置（ウェッジ＋ロッカープレート）---
            const topPasslineGroup = new THREE.Group();
            topPasslineGroup.position.set(0, 3.28, 0);
            // ロッカープレート（BURトップチョック受け揺動座）
            const rockerPlate = makeBox(0.86, 0.16, 1.72, mats.frameTeal, 0, -0.14, 0);
            // 傾斜ウェッジ（くさび左右スライダー＋駆動シリンダー）
            const wedgeBlock = makeBox(0.76, 0.22, 1.62, mats.safetyYellow, 0, 0.08, 0);
            wedgeBlock.rotation.z = 0.08;
            const wedgeCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.48, 12), mats.safetyOrange);
            wedgeCyl.rotation.z = Math.PI / 2;
            wedgeCyl.position.set(-0.55, 0.10, 0);
            topPasslineGroup.add(rockerPlate, wedgeBlock, wedgeCyl);
            stGrp.add(topPasslineGroup);

            // --- 各スタンド クーラントスプレー（ロールバイト＋通過板表裏へ直接噴射）---
            const sprayBarIn = makeZRoll(0.032, 1.48, mats.pipeCoolantSupply, -0.45, PASS_Y + 0.22, 0, 10);
            const sprayBarBot = makeZRoll(0.032, 1.48, mats.pipeCoolantSupply, -0.45, PASS_Y - 0.22, 0, 10);
            stGrp.add(sprayBarIn, sprayBarBot);
            // ロール＆板表面へ広がる半透明扇状クーラント噴流
            const jetMat = mats.coolantJet || new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
            const jetRollU = makeBox(0.36, 0.16, 1.24, jetMat, -0.22, PASS_Y + 0.13, 0);
            jetRollU.rotation.z = -0.32;
            const jetStripTop = makeBox(0.42, 0.08, 1.26, jetMat, -0.32, PASS_Y + 0.06, 0);
            jetStripTop.rotation.z = -0.22;
            const jetStripBot = makeBox(0.42, 0.08, 1.26, jetMat, -0.32, PASS_Y - 0.06, 0);
            jetStripBot.rotation.z = 0.22;
            stGrp.add(jetRollU, jetStripTop, jetStripBot);
            sprayConeMeshes.push(jetRollU, jetStripTop, jetStripBot);

            tcmGroup.add(stGrp);
            standList.push({
                wrU: wrU, wrL: wrL, imrU: imrU, imrL: imrL, buL: buL,
                imrShiftRod: imrShiftRod, wrShiftRod: wrShiftRod,
                wedgeBlock: wedgeBlock, rockerPlate: rockerPlate,
                hydGroup: hydGroup, benderBlocks: benderBlocks
            });

            // 駆動装置（Z < 0）
            tcmDrivesGroup.add(makeBox(1.05, 1.75, 1.05, mats.frameBlue, sx, 0.875, -2.9));
            const tMot = makeCoolingMotor(0.48, 1.45, mats.motorBody, mats.darkSteel);
            tMot.position.set(sx, 1.20, -4.5);
            tcmDrivesGroup.add(tMot);
            tcmDrivesGroup.add(makeZRoll(0.08, 1.55, mats.chromeRoll, sx, PASS_Y + 0.105, -1.7, 12));
            tcmDrivesGroup.add(makeZRoll(0.08, 1.55, mats.chromeRoll, sx, PASS_Y - 0.105, -1.7, 12));
            addContactShadow(root, mats, sx, 0, 0, 1.5, 2.8);
        }
        tag(tcmGroup, 'pltcm_tcm');
        tag(tcmDrivesGroup, 'pltcm_tcm_drives');
        root.add(tcmGroup, tcmDrivesGroup);

        // --- TCM ロール交換台車 ＆ プッシュプラー（操作側 Z = +3.2）---
        const rollChangerRoot = new THREE.Group();
        rollChangerRoot.add(makeBox(11.0, 0.08, 0.10, mats.darkSteel, 36.4, 0.04, 2.45));
        rollChangerRoot.add(makeBox(11.0, 0.08, 0.10, mats.darkSteel, 36.4, 0.04, 3.85));
        const rcCar = new THREE.Group();
        rcCar.position.set(34.4, 0.10, 3.15);
        rcCar.add(makeBox(1.55, 0.34, 1.65, mats.safetyYellow, 0, 0.22, 0));
        rcCar.add(makeBox(1.30, 0.95, 1.35, mats.frameBlue, 0, 0.85, 0));
        // 予備ロール待機搭載
        rcCar.add(makeZRoll(0.095, 1.42, mats.chromeRoll, -0.25, 1.48, 0, 14));
        rcCar.add(makeZRoll(0.145, 1.48, mats.chromeRoll, 0.25, 1.52, 0, 14));
        // プッシュプラー（油圧押出/引抜シリンダー＆抜換フォーク）
        const pushPuller = new THREE.Group();
        pushPuller.position.set(0, 1.45, -0.75);
        pushPuller.add(makeBox(0.38, 0.26, 1.15, mats.safetyOrange, 0, 0, 0));
        pushPuller.add(makeBox(0.24, 0.14, 0.95, mats.chromeRoll, 0, -0.18, -0.35));
        rcCar.add(pushPuller);
        rollChangerRoot.add(rcCar);
        tag(rollChangerRoot, 'pltcm_tcm_roll_changer');
        root.add(rollChangerRoot);

        // --- TCM 計測センサー群 (板厚計×4, 張力計×6, 形状計ロール×2) ---
        // 1) 板厚計 (1STD入側:31.5, 1STD出側:33.2, 4STD出側:39.2, 5STD出側:41.2)
        const thicknessGroup = new THREE.Group();
        [31.5, 33.2, 39.2, 41.2].forEach(function (gx) {
            const cFrame = new THREE.Group();
            cFrame.position.set(gx, PASS_Y, 0);
            cFrame.add(makeBox(0.22, 0.88, 0.26, mats.safetyOrange, 0, 0, 0.88)); // C支柱
            cFrame.add(makeBox(0.26, 0.18, 0.95, mats.safetyYellow, 0, 0.36, 0.42)); // 上投光アーム
            cFrame.add(makeBox(0.26, 0.18, 0.95, mats.safetyYellow, 0, -0.36, 0.42)); // 下受光アーム
            cFrame.add(makeBox(0.12, 0.12, 0.12, mats.ledRed, 0, 0.50, 0.88)); // X線表示灯
            thicknessGroup.add(cFrame);
        });
        tag(thicknessGroup, 'pltcm_thickness_gauges');
        root.add(thicknessGroup);

        // 2) 張力計ロール (ミル入側:31.0, F1-F2:33.4, F2-F3:35.4, F3-F4:37.4, F4-F5:39.5, ミル出側:41.6)
        const tensionGroup = new THREE.Group();
        [31.0, 33.4, 35.4, 37.4, 39.5, 41.6].forEach(function (tx) {
            const tr = makeZRoll(0.11, 1.44, mats.workRoll, tx, PASS_Y - 0.12, 0, 16);
            tensionGroup.add(tr);
            [-0.82, 0.82].forEach(function (tz) {
                tensionGroup.add(makeBox(0.22, 0.28, 0.14, mats.frameTeal, tx, PASS_Y - 0.18, tz));
                tensionGroup.add(makeBox(0.14, 0.10, 0.12, mats.brass, tx, PASS_Y - 0.34, tz)); // ロードセル
            });
            processRolls.push({ mesh: tr, radius: 0.11 });
        });
        tag(tensionGroup, 'pltcm_tension_meters');
        root.add(tensionGroup);

        // 3) 形状計ロール (1STD出側:33.7, 5STD出側:42.1)
        const shapeGroup = new THREE.Group();
        [33.7, 42.1].forEach(function (shx) {
            const sr = makeZRoll(0.15, 1.46, mats.chromeRoll, shx, PASS_Y - 0.15, 0, 18);
            shapeGroup.add(sr);
            for (let seg = -0.60; seg <= 0.60; seg += 0.15) {
                shapeGroup.add(makeZRoll(0.154, 0.025, mats.darkSteel, shx, PASS_Y - 0.15, seg, 14));
            }
            shapeGroup.add(makeBox(0.28, 0.32, 0.24, mats.safetyOrange, shx, PASS_Y - 0.15, 0.90)); // エンコーダ端子箱
            processRolls.push({ mesh: sr, radius: 0.15 });
        });
        tag(shapeGroup, 'pltcm_shape_rolls');
        root.add(shapeGroup);

        // --- 地下B1F クーラント装置（リターンタンク・リターンポンプ・S1タンク・S2タンク・スプレーポンプ）---
        const coolantSysGroup = new THREE.Group();
        // リターンタンク (X = 32.8, Y = -3.3, Z = +3.6) + リターンポンプ×2
        coolantSysGroup.add(makeBox(2.8, 1.4, 2.0, mats.darkSteel, 32.8, -3.35, 3.6));
        [31.8, 32.5].forEach(function (px) {
            const rp = makeCoolingMotor(0.22, 0.58, mats.frameTeal, mats.darkSteel);
            rp.position.set(px, -3.65, 2.2);
            coolantSysGroup.add(rp);
        });
        // S1タンク (X = 36.2, Y = -3.2, Z = +3.6) & S2タンク (X = 39.6, Y = -3.2, Z = +3.6)
        coolantSysGroup.add(makeBox(2.6, 1.65, 2.1, mats.frameBlue, 36.2, -3.22, 3.6));
        coolantSysGroup.add(makeBox(2.6, 1.65, 2.1, mats.frameTeal, 39.6, -3.22, 3.6));
        // 高圧スプレーポンプ×2 (S1用/S2用) & 供給ライザー管
        [35.6, 39.0].forEach(function (spx) {
            const sp = makeCoolingMotor(0.28, 0.72, mats.safetyOrange, mats.darkSteel);
            sp.position.set(spx, -3.55, 2.2);
            coolantSysGroup.add(sp);
            coolantSysGroup.add(makeCylinderBetween([spx, -3.2, 2.2], [spx, PASS_Y + 0.2, 1.35], 0.08, mats.pipeCoolantSupply, 10));
            const pg = makePressureGauge(0.14, mats);
            pg.position.set(spx, -2.5, 2.2);
            coolantSysGroup.add(pg);
        });
        tag(coolantSysGroup, 'pltcm_tcm_coolant_sys');
        root.add(coolantSysGroup);

        // TCM ミル上部 蒸気＆排煙ヒュームファン
        const tcmSteam = ctx.buildSteamEmitter(32.0, 40.8, 3.65, 0, 12);
        const tcmFumeFan = ctx.buildFumeFanUnit(36.4, 4.55, 0, 9.6, 'pltcm_tcm_fume');

        // ============================================================
        // 5. ロータリーシャー・反転カローゼルTR・出側コイルカー・検査台＆検査POR・出側WB・出側クレーン
        // ============================================================
        // 5-1. 出側ロータリーシャー (X = +43.2, Y = 1.65)
        const fsGroup = new THREE.Group();
        fsGroup.position.set(43.2, 0, 0);
        [-0.88, 0.88].forEach(function (fz) {
            fsGroup.add(makeBox(1.25, 2.25, 0.24, mats.frameBlue, 0, 1.25, fz));
        });
        fsGroup.add(makeBox(1.35, 0.35, 1.95, mats.darkSteel, 0, 0.20, 0));
        // タイミングギヤボックス (Z < 0)
        fsGroup.add(makeBox(0.95, 1.25, 0.55, mats.housingSolid, 0, PASS_Y, -1.25));
        // 上下回転切欠きドラム＋対向ロータリーナイフ刃
        const fsDrumU = new THREE.Group();
        fsDrumU.position.set(0, PASS_Y + 0.28, 0);
        fsDrumU.add(makeZRoll(0.24, 1.44, mats.chromeRoll, 0, 0, 0, 20));
        fsDrumU.add(makeBox(0.10, 0.14, 1.46, mats.safetyOrange, 0, -0.25, 0)); // ナイフ刃U
        const fsDrumL = new THREE.Group();
        fsDrumL.position.set(0, PASS_Y - 0.28, 0);
        fsDrumL.add(makeZRoll(0.24, 1.44, mats.chromeRoll, 0, 0, 0, 20));
        fsDrumL.add(makeBox(0.10, 0.14, 1.46, mats.safetyOrange, 0, 0.25, 0)); // ナイフ刃L
        fsGroup.add(fsDrumU, fsDrumL);
        tag(fsGroup, 'pltcm_flying_shear');
        root.add(fsGroup);

        // 5-2. 出側カローゼルTR (X = +45.8, 反転旋回＆ベルトラッパー側/コイルカー側位置反転)
        // ※ 上流側 (X=-0.82) がベルトラッパー・スナバー・先端支持付きの巻取位置
        //    下流側 (X=+0.82) が昇降式出側コイルカーによる抜取・払出位置
        const carouselGroup = new THREE.Group();
        carouselGroup.position.set(45.8, 0, 0);
        carouselGroup.add(makeBox(2.45, 2.25, 0.95, mats.housingSolid, 0, 1.125, -1.35));
        const turretPivot = new THREE.Group();
        turretPivot.position.set(0, 1.38, 0);
        turretPivot.add(makeZRoll(0.85, 0.42, mats.frameBlue, 0, 0, -0.85, 24));
        // ドラムA (初期: 左上流側 -0.82 = 巻取側), ドラムB (初期: 右下流側 +0.82 = コイルカー払出側)
        const drumA = makeZRoll(0.26, 1.36, mats.chromeRoll, -0.82, 0.18, 0, 22);
        const drumB = makeZRoll(0.26, 1.36, mats.chromeRoll, 0.82, -0.18, 0, 22);
        addMark(drumA, 0.25, 0.68, mats.safetyOrange);
        addMark(drumB, 0.25, 0.68, mats.safetyOrange);
        const trACoil = makeZRoll(1, 1.24, mats.coilSteel, -0.82, 0.18, 0, 28);
        const trBCoil = makeZRoll(1, 1.24, mats.coilSteel, 0.82, -0.18, 0, 28);
        trACoil.visible = false;
        trBCoil.visible = false;
        turretPivot.add(drumA, drumB, trACoil, trBCoil);
        carouselGroup.add(turretPivot);

        // 巻取側 (上流 X = -0.82) 付帯機構：先端支持 + スナバーロール + ベルトラッパー
        const trTipSupport = new THREE.Group();
        trTipSupport.position.set(-0.82, 1.56, 1.05);
        trTipSupport.add(makeBox(0.45, 1.15, 0.34, mats.darkSteel, 0, -0.45, 0));
        trTipSupport.add(makeZRoll(0.16, 0.24, mats.chromeRoll, 0, 0, -0.15, 14));
        const trSnubber = new THREE.Group();
        trSnubber.position.set(-1.35, 2.25, 0);
        trSnubber.add(makeBox(0.68, 0.15, 1.36, mats.safetyOrange, 0.25, 0, 0));
        trSnubber.add(makeZRoll(0.13, 1.28, mats.chromeRoll, 0.52, -0.10, 0, 14));
        const trBeltWrapper = new THREE.Group();
        trBeltWrapper.position.set(-1.45, 0.95, 0);
        trBeltWrapper.add(makeBox(0.75, 0.85, 1.50, mats.frameTeal, 0, 0, 0));
        trBeltWrapper.add(makeBox(0.55, 0.24, 1.32, mats.safetyYellow, 0.35, 0.48, 0)); // 上ラップアーム
        trBeltWrapper.add(makeBox(0.55, 0.24, 1.32, mats.safetyYellow, 0.35, -0.22, 0)); // 下ラップアーム
        trBeltWrapper.add(makeBox(0.32, 0.65, 1.22, mats.darkSteel, 0.52, 0.12, 0));    // エンドレスベルト面
        carouselGroup.add(trTipSupport, trSnubber, trBeltWrapper);

        tag(carouselGroup, 'pltcm_carousel_tr');
        root.add(carouselGroup);

        // 5-3. 出側昇降式コイルカー（コイルカー側 X=+46.62 から抜き取り、検査POR/出側WBへ搬送）
        const exitCarRoot = new THREE.Group();
        exitCarRoot.add(makeBox(8.6, 0.08, 0.10, mats.darkSteel, 50.4, 0.04, -0.55));
        exitCarRoot.add(makeBox(8.6, 0.08, 0.10, mats.darkSteel, 50.4, 0.04, 0.55));
        const exitCar = ctx.buildElevatingCoilCar(46.62, 0, 1.32);
        exitCarRoot.add(exitCar.group);
        tag(exitCarRoot, 'pltcm_exit_coil_car');
        root.add(exitCarRoot);
        const exitCarCoil = ctx.makeDynamicCoil(46.62, 1.25, 0);

        // 5-4. 出側検査台 (X = +50.8, Y = 1.65) ＆ TR反対側の検査用POR (X = +54.2, Y = 1.25)
        const inspTableGroup = new THREE.Group();
        inspTableGroup.position.set(50.8, 0, 0);
        inspTableGroup.add(makeBox(3.4, 1.15, 1.85, mats.frameTeal, 0, 0.575, 0));
        inspTableGroup.add(makeZRoll(0.14, 1.42, mats.chromeRoll, -1.55, PASS_Y - 0.12, 0, 16));
        inspTableGroup.add(makeZRoll(0.14, 1.42, mats.chromeRoll, 1.55, PASS_Y - 0.12, 0, 16));
        // 高照度LED検査照明ブリッジ
        inspTableGroup.add(makeBox(0.18, 2.2, 0.18, mats.darkSteel, 0, 2.2, -0.92));
        inspTableGroup.add(makeBox(2.6, 0.22, 1.65, mats.safetyYellow, 0, 3.25, 0));
        tag(inspTableGroup, 'pltcm_inspection_table');
        root.add(inspTableGroup);

        // 検査用POR (TRの反対側下流端 X = +54.2)
        const inspPorGroup = new THREE.Group();
        inspPorGroup.position.set(54.2, 1.25, 0);
        inspPorGroup.add(makeBox(1.35, 1.55, 0.90, mats.frameBlue, 0, 0, -1.10));
        const inspMot = makeCoolingMotor(0.36, 0.85, mats.motorBody, mats.darkSteel);
        inspMot.position.set(0, 0, -1.95);
        const inspDrum = makeZRoll(0.26, 1.36, mats.chromeRoll, 0, 0, 0, 20);
        addMark(inspDrum, 0.25, 0.68, mats.safetyOrange);
        inspPorGroup.add(inspMot, inspDrum);
        tag(inspPorGroup, 'pltcm_inspection_por');
        root.add(inspPorGroup);
        const inspPorCoil = ctx.makeDynamicCoil(54.2, 1.25, 0);
        const stripInspect = makeBox(1, 0.020, 1.08, mats.stripSteel, 52.5, PASS_Y - 0.08, 0);
        stripInspect.visible = false;
        root.add(stripInspect);

        // 5-5. 出側ウォーキングビームコンベヤ (X = +49.0 .. +56.0, Z = +3.6, 縦横4相矩形モーション)
        const exitWbGroup = new THREE.Group();
        exitWbGroup.position.set(52.2, 0, 3.6);
        exitWbGroup.add(makeBox(7.2, 0.24, 1.85, mats.darkSteel, 0, 0.12, 0));
        for (let sx = -2.6; sx <= 2.6; sx += 2.6) {
            exitWbGroup.add(makeBox(0.68, 0.42, 1.50, mats.frameBlue, sx, 0.44, 0));
        }
        const exitWbBeam = new THREE.Group();
        exitWbBeam.add(makeBox(6.4, 0.22, 0.60, mats.safetyOrange, 0, 0.36, 0));
        exitWbGroup.add(exitWbBeam);
        tag(exitWbGroup, 'pltcm_exit_wb');
        root.add(exitWbGroup);
        const exitWbCoil = ctx.makeDynamicCoil(49.6, 1.15, 3.6);

        // 5-6. 出側天井クレーン (X = +54.8, Z = +3.6 コンベヤ上の製品コイルを吊上げ搬出)
        const exitCraneRoot = new THREE.Group();
        const exitBridge = new THREE.Group();
        exitBridge.position.set(54.8, 9.6, 0);
        exitBridge.add(makeIBeam(23.4, 0.52, 0.42, 0.04, 0.03, mats.safetyOrange, 'z'));
        const exitTrolley = new THREE.Group();
        exitTrolley.position.set(0, -0.4, 3.6);
        exitTrolley.add(makeBox(1.5, 0.65, 1.5, mats.darkSteel, 0, 0, 0));
        const exitHoist = new THREE.Group();
        exitHoist.position.set(0, -3.2, 0);
        exitHoist.add(makeCylinderBetween([0, 3.0, 0], [0, 0.4, 0], 0.03, mats.chromeRoll, 8));
        exitHoist.add(makeBox(0.35, 0.42, 1.35, mats.hazardStripe, 0, 0.25, 0));
        exitHoist.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, -0.68));
        exitHoist.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, 0.68));
        const exitCraneCoil = makeZRoll(0.78, 1.20, mats.coilSteel, 0, -0.55, 0, 24);
        exitCraneCoil.visible = false;
        exitHoist.add(exitCraneCoil);
        exitTrolley.add(exitHoist);
        exitBridge.add(exitTrolley);
        exitCraneRoot.add(exitBridge);
        tag(exitCraneRoot, 'pltcm_exit_crane');
        root.add(exitCraneRoot);

        // ============================================================
        // 6. 2F中央運転室（パルピット）＆ PLTCM 電気室
        // ============================================================
        // 6-1. 2F 運転室 (X = +35.0, Y = 4.4, Z = +6.6)
        const pulpitGroup = new THREE.Group();
        pulpitGroup.position.set(35.0, 0, 6.6);
        // 支持脚柱4本＋階段風傾斜スロープ
        [[-2.2, -1.3], [2.2, -1.3], [-2.2, 1.3], [2.2, 1.3]].forEach(function (pt) {
            pulpitGroup.add(makeIBeam(4.2, 0.24, 0.22, 0.03, 0.02, mats.frameBlue, 'y').translateX(pt[0]).translateY(2.1).translateZ(pt[1]));
        });
        pulpitGroup.add(makeBox(5.2, 0.24, 3.2, mats.darkSteel, 0, 4.2, 0));
        pulpitGroup.add(makeBox(5.2, 0.95, 0.35, mats.frameTeal, 0, 4.75, 1.45));
        pulpitGroup.add(makeBox(5.2, 0.35, 3.2, mats.darkSteel, 0, 6.65, 0));
        // 監視窓（ライン側 Z < 0 面ガラス透過）
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.28, depthWrite: false, roughness: 0.1 });
        pulpitGroup.add(makeBox(4.8, 1.65, 0.06, glassMat, 0, 5.45, -1.45));
        // 内部操作デスク＋マルチ監視画面
        pulpitGroup.add(makeBox(3.6, 0.85, 0.72, mats.panelCabinet, 0, 4.75, -0.75));
        for (let m = -1.2; m <= 1.2; m += 0.8) {
            pulpitGroup.add(makeBox(0.55, 0.36, 0.08, mats.ledGreen, m, 5.38, -0.82));
        }
        tag(pulpitGroup, 'pltcm_pulpit');
        root.add(pulpitGroup);

        // 6-2. PLTCM 電気室建屋＆盤群 (X = +35.0, Z = -9.2)
        const elecRoot = new THREE.Group();
        elecRoot.position.set(35.0, 0, -9.2);
        const elecMat = mats.elecWallMat || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, transparent: true, opacity: 1.0 });
        const eWallF = makeBox(16.0, 4.2, 0.22, elecMat, 0, 2.1, 2.8);
        const eWallB = makeBox(16.0, 4.2, 0.22, elecMat, 0, 2.1, -2.8);
        const eRoof = makeBox(16.2, 0.24, 5.8, elecMat, 0, 4.3, 0);
        elecRoot.add(eWallF, eWallB, eRoof);
        elecWallMeshes.push(eWallF, eWallB, eRoof);
        // 高圧盤・MCC・PLC・VVVFドライブ・特殊計測盤
        [-6.0, -3.0, 0.0, 3.0, 6.0].forEach(function (px, idx) {
            const cab = makeBox(2.2, 2.35, 1.05, idx === 0 ? mats.safetyOrange : mats.panelCabinet, px, 1.175, 0);
            elecRoot.add(cab);
            elecRoot.add(makeBox(1.8, 0.16, 0.08, idx % 2 === 0 ? mats.ledGreen : mats.ledAmber, px, 2.05, 0.56));
        });
        tag(elecRoot, 'pltcm_elec_room');
        root.add(elecRoot);

        // ============================================================
        // 1F TCM部・出側ストリップ (溶接後異幅厚対応)
        // ============================================================
        const stripTcmIn = makeBox(5.2, 0.028, 1.24, mats.stripSteel, 29.8, PASS_Y, 0);
        const stripTcmBody = makeBox(9.2, 0.022, 1.22, mats.stripSteel, 36.4, PASS_Y, 0);
        const stripTcmOut = makeBox(5.4, 0.014, 1.20, mats.stripSteel, 42.8, PASS_Y, 0);
        root.add(stripTcmIn, stripTcmBody, stripTcmOut);

        return {
            standList: standList,
            rcCar: rcCar,
            pushPuller: pushPuller,
            sprayConeMeshes: sprayConeMeshes,
            tcmSteam: tcmSteam,
            tcmFumeFan: tcmFumeFan,
            fsDrumU: fsDrumU,
            fsDrumL: fsDrumL,
            turretPivot: turretPivot,
            drumA: drumA,
            drumB: drumB,
            trACoil: trACoil,
            trBCoil: trBCoil,
            trTipSupport: trTipSupport,
            trSnubber: trSnubber,
            trBeltWrapper: trBeltWrapper,
            exitCar: exitCar,
            exitCarCoil: exitCarCoil,
            inspDrum: inspDrum,
            inspPorCoil: inspPorCoil,
            stripInspect: stripInspect,
            exitWbBeam: exitWbBeam,
            exitWbCoil: exitWbCoil,
            exitBridge: exitBridge,
            exitHoist: exitHoist,
            exitCraneCoil: exitCraneCoil,
            stripsMillAndOut: {
                stripTcmIn: stripTcmIn,
                stripTcmBody: stripTcmBody,
                stripTcmOut: stripTcmOut
            }
        };
    }

    global.ZRM.buildPltcmMillAndDelivery = buildPltcmMillAndDelivery;
})(window);
