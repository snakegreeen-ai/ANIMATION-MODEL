/**
 * PLTCM IH・TCM 6Hi(縦シャッター/長ストローク組替台車5基/計測12点/クーラント)・手前運転室・対面検査台・直交出側WB・出側クレーン ビルダー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmMillAndDelivery(root, mats, ctx) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeCylinderBetween = global.ZRM.makeCylinderBetween;
        const makeIBeam = global.ZRM.makeIBeam;
        const makeBoltedFlange = global.ZRM.makeBoltedFlange;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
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
        // 3. IH 誘導加熱装置・#7 ブライドル
        // ============================================================
        const ihGroup = new THREE.Group();
        ihGroup.position.set(28.2, 0, 0);
        ihGroup.add(makeBox(1.45, 1.15, 1.85, mats.darkSteel, 0, 0.575, 0));
        ihGroup.add(makeBox(1.30, 0.25, 1.65, mats.frameBlue, 0, 2.35, 0));
        for (let t = -0.45; t <= 0.45; t += 0.18) {
            ihGroup.add(makeBox(0.08, 0.46, 1.56, mats.brass, t, PASS_Y, 0));
        }
        ihGroup.add(makeBox(1.15, 1.35, 0.72, mats.safetyOrange, 0, 1.25, -1.45));
        ihGroup.add(makeCylinderBetween([0, 1.6, -1.1], [0, 1.8, -0.78], 0.06, mats.brass, 10));
        tag(ihGroup, 'pltcm_ih');
        root.add(ihGroup);

        ctx.buildBridleUnit(29.8, PASS_Y, 'pltcm_bridle7');

        // ============================================================
        // 4. TCM 6Hi 5スタンド (F1〜F5)・縦型シャッター・各STD長ストローク組替台車5基
        // ============================================================
        const tcmGroup = new THREE.Group();
        const tcmDrivesGroup = new THREE.Group();
        const rollChangerRoot = new THREE.Group();
        const standList = [];
        const rollChangerUnits = [];
        const sprayConeMeshes = [];

        const tcmHousingMat = (mats.housingSolid && mats.housingSolid.clone) ? mats.housingSolid.clone() : mats.housingSolid;
        const encMat = (mats.tcmEnclosureMat && mats.tcmEnclosureMat.clone) ? mats.tcmEnclosureMat.clone() : tcmHousingMat;
        const shutterDoorMat = (mats.tcmShutterMat && mats.tcmShutterMat.clone) ? mats.tcmShutterMat.clone() : tcmHousingMat;

        // ★画像2枚目準拠：TCM 5スタンド全体を包む光沢シルバーグレー防音カバーハウス（角R・パネル目地付）
        const encRoot = new THREE.Group();
        // 背面壁(Z=-2.15) & 天井カバー(Y=5.12) & 入出側端板(板通過スリット上下分割)
        const encBack = makeBox(11.6, 5.05, 0.18, encMat, 37.0, 2.525, -2.15);
        const encRoof = makeBox(11.6, 0.22, 4.10, encMat, 37.0, 5.15, 0.0);
        const encTopHeader = makeBox(11.6, 1.58, 0.18, encMat, 37.0, 4.35, 2.15);
        // 正面角R丸みモールディング（画像2枚目の丸角）
        const topEdgeR = makeZRoll(0.28, 11.6, encMat, 37.0, 5.02, 2.02, 16);
        topEdgeR.rotation.y = Math.PI / 2;
        const cornerFrontR = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.15, 16), encMat);
        cornerFrontR.position.set(31.32, 2.575, 2.02);
        // 入側端面カバー & 出側端面カバー (上段 Y=2.4..5.1)
        const encEndIn = makeBox(0.18, 2.85, 4.10, encMat, 31.22, 3.65, 0.0);
        const encEndOut = makeBox(0.18, 2.85, 4.10, encMat, 42.78, 3.65, 0.0);
        encRoot.add(encBack, encRoof, encTopHeader, topEdgeR, cornerFrontR, encEndIn, encEndOut);
        housingMeshes.push(encBack, encRoof, encTopHeader, topEdgeR, cornerFrontR, encEndIn, encEndOut);

        // 正面縦柱パネル（5連シャッター間の壁柱 + 間口ステップ手すり + 左端黄色作業階段/HMI）
        [31.65, 33.7, 35.9, 38.1, 40.3, 42.35].forEach(function (px, idx) {
            const pCol = makeBox(idx === 0 || idx === 5 ? 0.85 : 1.06, 3.62, 0.18, encMat, px, 1.81, 2.15);
            encRoot.add(pCol);
            housingMeshes.push(pCol);
            if (idx >= 1 && idx <= 4) {
                encRoot.add(makeBox(0.45, 0.65, 0.35, mats.safetyYellow, px, 0.45, 2.38)); // 黄色メンテナンスステップ手すり
            }
        });
        // 入側左脇の黄色昇降ステージ＋警告標識（画像2枚目左下）
        encRoot.add(makeBox(1.25, 1.45, 1.15, mats.safetyYellow, 30.8, 0.725, 2.85));
        encRoot.add(makeBox(0.45, 0.45, 0.06, mats.safetyYellow, 31.1, 1.65, 3.45));
        tcmGroup.add(encRoot);

        for (let st = 0; st < 5; st++) {
            const sx = 32.6 + st * 2.2;
            const stGrp = new THREE.Group();
            stGrp.position.set(sx, 0, 0);

            // ハウジング（操作側/駆動側ポスト＋トップクロスビーム → ハウジング透過対応）
            const hPostF = makeBox(1.12, 3.95, 0.34, tcmHousingMat, 0, 1.975, 1.05);
            const hPostB = makeBox(1.12, 3.95, 0.34, tcmHousingMat, 0, 1.975, -1.05);
            const hTop = makeBox(1.18, 0.44, 2.52, tcmHousingMat, 0, 4.02, 0);
            const hBot = makeBox(1.24, 0.38, 2.52, mats.darkSteel, 0, 0.19, 0);
            stGrp.add(hPostF, hPostB, hTop, hBot);
            housingMeshes.push(hPostF, hPostB, hTop);

            // ★画像2枚目準拠：エンクロージャー正面(Z=+2.16) 蛇腹縦型ロールアップシャッター＋ガイド枠＋赤色警告灯
            stGrp.add(makeBox(0.09, 3.65, 0.22, mats.darkSteel, -0.58, 1.825, 2.16));
            stGrp.add(makeBox(0.09, 3.65, 0.22, mats.darkSteel, 0.58, 1.825, 2.16));
            stGrp.add(makeBox(0.10, 0.14, 0.10, mats.ledRed, -0.62, 3.25, 2.28));
            const shutterDoor = makeBox(1.06, 3.45, 0.08, shutterDoorMat, 0, 1.78, 2.16);
            stGrp.add(shutterDoor);
            housingMeshes.push(shutterDoor);
            const shCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 12), mats.safetyOrange);
            shCyl.position.set(0, 3.95, 2.02);
            stGrp.add(shCyl);

            // 画像1枚目準拠：スタンド下部 HYROP-F 高応答油圧圧下バルブ＆アキュムレータユニット
            stGrp.add(makeBox(1.42, 0.52, 1.15, mats.darkSteel, 0, 0.26, 1.48));
            stGrp.add(makeBox(0.95, 0.38, 0.55, mats.industrialGreenSteel, 0, 0.58, 1.45));
            const hyropAcc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 12), mats.safetyOrange);
            hyropAcc.position.set(0.45, 0.72, 1.68);
            stGrp.add(hyropAcc);

            // 6Hi ロール群 (WR上下 + IMR上下 + BUR上下)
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

            // WR/IMRチョック＆油圧ベンダー
            const benderBlocks = [];
            [-0.82, 0.82].forEach(function (cz) {
                stGrp.add(makeBox(0.34, 0.18, 0.18, mats.frameBlue, 0, PASS_Y + 0.11, cz));
                stGrp.add(makeBox(0.34, 0.18, 0.18, mats.frameBlue, 0, PASS_Y - 0.11, cz));
                stGrp.add(makeBox(0.38, 0.22, 0.18, mats.frameTeal, 0, PASS_Y + 0.36, cz));
                stGrp.add(makeBox(0.38, 0.22, 0.18, mats.frameTeal, 0, PASS_Y - 0.36, cz));
                const bU = makeBox(0.14, 0.26, 0.14, mats.safetyOrange, 0.22, PASS_Y + 0.24, cz);
                const bL = makeBox(0.14, 0.26, 0.14, mats.safetyOrange, 0.22, PASS_Y - 0.24, cz);
                stGrp.add(bU, bL);
                benderBlocks.push(bU, bL);
            });

            // IMRシフト＆WRシフト
            const imrShiftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 12), mats.safetyYellow);
            imrShiftRod.rotation.x = Math.PI / 2;
            imrShiftRod.position.set(-0.24, PASS_Y + 0.36, 1.32);
            const wrShiftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 12), mats.safetyOrange);
            wrShiftRod.rotation.x = Math.PI / 2;
            wrShiftRod.position.set(0.24, PASS_Y + 0.105, 1.32);
            stGrp.add(imrShiftRod, wrShiftRod);

            // 下側：油圧圧下装置
            const hydGroup = new THREE.Group();
            [-0.65, 0.65].forEach(function (hz) {
                const body = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.38, 16), mats.safetyOrange);
                body.position.set(0, 0.44, hz);
                const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 16), mats.chromeRoll);
                ram.position.set(0, 0.62, hz);
                hydGroup.add(body, ram);
            });
            stGrp.add(hydGroup);

            // 上側：パスライン調整装置（ロッカープレート＆ウェッジ）
            const topPasslineGroup = new THREE.Group();
            topPasslineGroup.position.set(0, 3.35, 0);
            const rockerPlate = makeBox(0.86, 0.16, 1.72, mats.frameTeal, 0, -0.14, 0);
            const wedgeBlock = makeBox(0.76, 0.22, 1.62, mats.safetyYellow, 0, 0.08, 0);
            wedgeBlock.rotation.z = 0.08;
            const wedgeCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.48, 12), mats.safetyOrange);
            wedgeCyl.rotation.z = Math.PI / 2;
            wedgeCyl.position.set(-0.55, 0.10, 0);
            topPasslineGroup.add(rockerPlate, wedgeBlock, wedgeCyl);
            stGrp.add(topPasslineGroup);

            // 各スタンド クーラントスプレー（ロールバイト＋板表裏直接噴射）
            stGrp.add(makeZRoll(0.032, 1.48, mats.pipeCoolantSupply, -0.45, PASS_Y + 0.22, 0, 10));
            stGrp.add(makeZRoll(0.032, 1.48, mats.pipeCoolantSupply, -0.45, PASS_Y - 0.22, 0, 10));
            const jetMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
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
                shutterDoor: shutterDoor,
                wrU: wrU, wrL: wrL, imrU: imrU, imrL: imrL, buL: buL,
                imrShiftRod: imrShiftRod, wrShiftRod: wrShiftRod,
                wedgeBlock: wedgeBlock, rockerPlate: rockerPlate,
                hydGroup: hydGroup, benderBlocks: benderBlocks
            });

            // 駆動装置 (Z < 0)
            tcmDrivesGroup.add(makeBox(1.10, 1.80, 1.10, mats.frameBlue, sx, 0.90, -2.95));
            const tMot = makeCoolingMotor(0.48, 1.48, mats.motorBody, mats.darkSteel);
            tMot.position.set(sx, 1.20, -4.6);
            tcmDrivesGroup.add(tMot);
            tcmDrivesGroup.add(makeZRoll(0.08, 1.60, mats.chromeRoll, sx, PASS_Y + 0.105, -1.7, 12));
            tcmDrivesGroup.add(makeZRoll(0.08, 1.60, mats.chromeRoll, sx, PASS_Y - 0.105, -1.7, 12));
            const flD = makeBoltedFlange(0.24, 0.06, 8, mats.darkSteel, mats.chromeRoll);
            flD.position.set(sx, 1.20, -3.7);
            tcmDrivesGroup.add(flD);
            addContactShadow(root, mats, sx, 0, 0, 1.6, 2.8);

            // ★各STD個別 長ストロークロール組替台車＋長大レール (Z = +2.2 .. +11.4, 約9.2m長ストローク！)
            rollChangerRoot.add(makeBox(0.10, 0.08, 9.2, mats.darkSteel, sx - 0.56, 0.04, 6.8));
            rollChangerRoot.add(makeBox(0.10, 0.08, 9.2, mats.darkSteel, sx + 0.56, 0.04, 6.8));
            const carGrp = new THREE.Group();
            carGrp.position.set(sx, 0.10, 9.4); // 待機位置 Z=+9.4
            carGrp.add(makeBox(1.28, 0.28, 3.2, mats.safetyYellow, 0, 0.16, 0));
            carGrp.add(makeBox(1.12, 0.90, 2.8, mats.frameBlue, 0, 0.72, 0));
            // 予備新ロール2段搭載
            carGrp.add(makeZRoll(0.095, 1.44, mats.chromeRoll, -0.25, 1.38, 0.3, 14));
            carGrp.add(makeZRoll(0.145, 1.50, mats.chromeRoll, 0.25, 1.42, -0.3, 14));
            // 長ストローク油圧プッシュプラー
            const pp = new THREE.Group();
            pp.position.set(0, 1.40, -1.15);
            pp.add(makeBox(0.36, 0.24, 2.2, mats.safetyOrange, 0, 0, 0));
            const extractFork = makeBox(0.22, 0.14, 1.8, mats.chromeRoll, 0, -0.15, -0.65);
            pp.add(extractFork);
            carGrp.add(pp);
            rollChangerRoot.add(carGrp);
            rollChangerUnits.push({ carGrp: carGrp, pp: pp });
        }
        tag(tcmGroup, 'pltcm_tcm');
        tag(tcmDrivesGroup, 'pltcm_tcm_drives');
        tag(rollChangerRoot, 'pltcm_tcm_roll_changer');
        root.add(tcmGroup, tcmDrivesGroup, rollChangerRoot);
        ctx.addLocalHmiStand(37.0, 0, 11.6);

        // --- TCM 計測センサー群 (板厚計×4, 張力計×6, 形状計ロール×2) ---
        const thicknessGroup = new THREE.Group();
        [31.5, 33.7, 40.2, 42.5].forEach(function (gx) {
            const cFrame = new THREE.Group();
            cFrame.position.set(gx, PASS_Y, 0);
            cFrame.add(makeBox(0.22, 0.88, 0.26, mats.safetyOrange, 0, 0, 0.88));
            cFrame.add(makeBox(0.26, 0.18, 0.95, mats.safetyYellow, 0, 0.36, 0.42));
            cFrame.add(makeBox(0.26, 0.18, 0.95, mats.safetyYellow, 0, -0.36, 0.42));
            cFrame.add(makeBox(0.12, 0.12, 0.12, mats.ledRed, 0, 0.50, 0.88));
            thicknessGroup.add(cFrame);
        });
        tag(thicknessGroup, 'pltcm_thickness_gauges');
        root.add(thicknessGroup);

        const tensionGroup = new THREE.Group();
        [31.0, 33.9, 35.9, 38.1, 40.5, 42.8].forEach(function (tx) {
            const tr = makeZRoll(0.11, 1.44, mats.workRoll, tx, PASS_Y - 0.12, 0, 16);
            tensionGroup.add(tr);
            [-0.82, 0.82].forEach(function (tz) {
                tensionGroup.add(makeBox(0.22, 0.28, 0.14, mats.frameTeal, tx, PASS_Y - 0.18, tz));
                tensionGroup.add(makeBox(0.14, 0.10, 0.12, mats.brass, tx, PASS_Y - 0.34, tz));
            });
            processRolls.push({ mesh: tr, radius: 0.11 });
        });
        tag(tensionGroup, 'pltcm_tension_meters');
        root.add(tensionGroup);

        const shapeGroup = new THREE.Group();
        [34.2, 43.2].forEach(function (shx) {
            const sr = makeZRoll(0.15, 1.46, mats.chromeRoll, shx, PASS_Y - 0.15, 0, 18);
            shapeGroup.add(sr);
            for (let seg = -0.60; seg <= 0.60; seg += 0.15) {
                shapeGroup.add(makeZRoll(0.154, 0.025, mats.darkSteel, shx, PASS_Y - 0.15, seg, 14));
            }
            shapeGroup.add(makeBox(0.28, 0.32, 0.24, mats.safetyOrange, shx, PASS_Y - 0.15, 0.90));
            processRolls.push({ mesh: sr, radius: 0.15 });
        });
        tag(shapeGroup, 'pltcm_shape_rolls');
        root.add(shapeGroup);

        // --- 地下B1F クーラント装置（リターン/S1/S2タンク・ポンプ）---
        const coolantSysGroup = new THREE.Group();
        coolantSysGroup.add(makeBox(2.8, 1.4, 2.0, mats.darkSteel, 33.0, -3.35, 3.8));
        [32.0, 32.7].forEach(function (px) {
            const rp = makeCoolingMotor(0.22, 0.58, mats.frameTeal, mats.darkSteel);
            rp.position.set(px, -3.65, 2.3);
            coolantSysGroup.add(rp);
        });
        coolantSysGroup.add(makeBox(2.6, 1.65, 2.1, mats.frameBlue, 36.6, -3.22, 3.8));
        coolantSysGroup.add(makeBox(2.6, 1.65, 2.1, mats.frameTeal, 40.0, -3.22, 3.8));
        [36.0, 39.4].forEach(function (spx) {
            const sp = makeCoolingMotor(0.28, 0.72, mats.safetyOrange, mats.darkSteel);
            sp.position.set(spx, -3.55, 2.3);
            coolantSysGroup.add(sp);
            coolantSysGroup.add(makeCylinderBetween([spx, -3.2, 2.3], [spx, PASS_Y + 0.2, 1.35], 0.08, mats.pipeCoolantSupply, 10));
            const pg = makePressureGauge(0.14, mats);
            pg.position.set(spx, -2.5, 2.3);
            coolantSysGroup.add(pg);
        });
        tag(coolantSysGroup, 'pltcm_tcm_coolant_sys');
        root.add(coolantSysGroup);

        const tcmSteam = ctx.buildSteamEmitter(32.2, 41.8, 3.85, 0, 12);
        const tcmFumeFan = ctx.buildFumeFanUnit(37.0, 5.45, 0, 10.6, 'pltcm_tcm_fume');
        root.add(makeCylinderBetween([31.2, 4.95, 0.8], [32.0, 5.65, 0], 0.34, mats.exhaustDuct, 14));

        // ============================================================
        // 5. ロータリーシャー・反転カローゼルTR・TR対面検査台/POR・Z直交出側WB・出側クレーン
        // ============================================================
        const fsGroup = new THREE.Group();
        fsGroup.position.set(44.2, 0, 0);
        [-0.88, 0.88].forEach(function (fz) {
            fsGroup.add(makeBox(1.25, 2.25, 0.24, mats.frameBlue, 0, 1.25, fz));
        });
        fsGroup.add(makeBox(1.35, 0.35, 1.95, mats.darkSteel, 0, 0.20, 0));
        fsGroup.add(makeBox(0.95, 1.25, 0.55, mats.housingSolid, 0, PASS_Y, -1.25));
        const fsDrumU = new THREE.Group();
        fsDrumU.position.set(0, PASS_Y + 0.28, 0);
        fsDrumU.add(makeZRoll(0.24, 1.44, mats.chromeRoll, 0, 0, 0, 20));
        fsDrumU.add(makeBox(0.10, 0.14, 1.46, mats.safetyOrange, 0, -0.25, 0));
        const fsDrumL = new THREE.Group();
        fsDrumL.position.set(0, PASS_Y - 0.28, 0);
        fsDrumL.add(makeZRoll(0.24, 1.44, mats.chromeRoll, 0, 0, 0, 20));
        fsDrumL.add(makeBox(0.10, 0.14, 1.46, mats.safetyOrange, 0, 0.25, 0));
        fsGroup.add(fsDrumU, fsDrumL);
        tag(fsGroup, 'pltcm_flying_shear');
        root.add(fsGroup);

        // 出側カローゼルTR (X = +46.8)
        const carouselGroup = new THREE.Group();
        carouselGroup.position.set(46.8, 0, 0);
        carouselGroup.add(makeBox(2.45, 2.25, 0.95, mats.housingSolid, 0, 1.125, -1.35));
        const turretPivot = new THREE.Group();
        turretPivot.position.set(0, 1.38, 0);
        turretPivot.add(makeZRoll(0.85, 0.42, mats.frameBlue, 0, 0, -0.85, 24));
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
        trBeltWrapper.add(makeBox(0.55, 0.24, 1.32, mats.safetyYellow, 0.35, 0.48, 0));
        trBeltWrapper.add(makeBox(0.55, 0.24, 1.32, mats.safetyYellow, 0.35, -0.22, 0));
        trBeltWrapper.add(makeBox(0.32, 0.65, 1.22, mats.darkSteel, 0.52, 0.12, 0));
        carouselGroup.add(trTipSupport, trSnubber, trBeltWrapper);
        tag(carouselGroup, 'pltcm_carousel_tr');
        root.add(carouselGroup);

        // 出側昇降式コイルカー (払出点 X=47.62, Z=0 → 対面検査 X=55.6 または 直交出側WB Z=+3.2へ搬送)
        const exitCarRoot = new THREE.Group();
        exitCarRoot.add(makeBox(8.6, 0.08, 0.10, mats.darkSteel, 51.6, 0.04, -0.55));
        exitCarRoot.add(makeBox(8.6, 0.08, 0.10, mats.darkSteel, 51.6, 0.04, 0.55));
        exitCarRoot.add(makeBox(0.10, 0.08, 3.8, mats.darkSteel, 47.07, 0.04, 1.7));
        exitCarRoot.add(makeBox(0.10, 0.08, 3.8, mats.darkSteel, 48.17, 0.04, 1.7));
        const exitCar = ctx.buildElevatingCoilCar(47.62, 0, 1.32);
        exitCarRoot.add(exitCar.group);
        tag(exitCarRoot, 'pltcm_exit_coil_car');
        root.add(exitCarRoot);
        const exitCarCoil = ctx.makeDynamicCoil(47.62, 1.25, 0);

        // TR正面対面(Z=0延長線) 検査台(X=51.8) ＆ 検査用POR(X=55.6)
        const inspTableGroup = new THREE.Group();
        inspTableGroup.position.set(51.8, 0, 0);
        inspTableGroup.add(makeBox(3.6, 1.15, 1.85, mats.frameTeal, 0, 0.575, 0));
        inspTableGroup.add(makeZRoll(0.14, 1.42, mats.chromeRoll, -1.65, PASS_Y - 0.12, 0, 16));
        inspTableGroup.add(makeZRoll(0.14, 1.42, mats.chromeRoll, 1.65, PASS_Y - 0.12, 0, 16));
        inspTableGroup.add(makeBox(0.18, 2.2, 0.18, mats.darkSteel, 0, 2.2, -0.92));
        inspTableGroup.add(makeBox(2.6, 0.22, 1.65, mats.safetyYellow, 0, 3.25, 0));
        tag(inspTableGroup, 'pltcm_inspection_table');
        root.add(inspTableGroup);

        const inspPorGroup = new THREE.Group();
        inspPorGroup.position.set(55.6, 1.25, 0);
        inspPorGroup.add(makeBox(1.35, 1.55, 0.90, mats.frameBlue, 0, 0, -1.10));
        const inspMot = makeCoolingMotor(0.36, 0.85, mats.motorBody, mats.darkSteel);
        inspMot.position.set(0, 0, -1.95);
        const inspDrum = makeZRoll(0.26, 1.36, mats.chromeRoll, 0, 0, 0, 20);
        addMark(inspDrum, 0.25, 0.68, mats.safetyOrange);
        inspPorGroup.add(inspMot, inspDrum);
        tag(inspPorGroup, 'pltcm_inspection_por');
        root.add(inspPorGroup);
        const inspPorCoil = ctx.makeDynamicCoil(55.6, 1.25, 0);
        const stripInspect = makeBox(1, 0.020, 1.08, mats.stripSteel, 53.5, PASS_Y - 0.08, 0);
        stripInspect.visible = false;
        root.add(stripInspect);

        // 直交型 出側ウォーキングビームコンベヤ (X = +48.2, Z = +3.0 .. +9.4)
        const exitWbGroup = new THREE.Group();
        exitWbGroup.position.set(48.2, 0, 6.2);
        exitWbGroup.add(makeBox(1.85, 0.24, 6.8, mats.darkSteel, 0, 0.12, 0));
        for (let sz = -2.4; sz <= 2.4; sz += 2.4) {
            exitWbGroup.add(makeBox(1.50, 0.42, 0.68, mats.frameBlue, 0, 0.44, sz));
        }
        const exitWbBeam = new THREE.Group();
        exitWbBeam.add(makeBox(0.60, 0.22, 6.0, mats.safetyOrange, 0, 0.36, 0));
        exitWbGroup.add(exitWbBeam);
        tag(exitWbGroup, 'pltcm_exit_wb');
        root.add(exitWbGroup);
        const exitWbCoil = ctx.makeDynamicCoil(48.2, 1.15, 3.6);

        // 出側天井クレーン (WB終端 X=48.2, Z=8.8 から吊上げ搬出)
        const exitCraneRoot = new THREE.Group();
        const exitBridge = new THREE.Group();
        exitBridge.position.set(48.2, 9.8, 0);
        exitBridge.add(makeIBeam(27.6, 0.52, 0.42, 0.04, 0.03, mats.safetyOrange, 'z'));
        const exitTrolley = new THREE.Group();
        exitTrolley.position.set(0, -0.4, 8.8);
        exitTrolley.add(makeBox(1.55, 0.68, 1.55, mats.darkSteel, 0, 0, 0));
        const exitHoist = new THREE.Group();
        exitHoist.position.set(0, -3.2, 0);
        exitHoist.add(makeCylinderBetween([0, 3.0, 0], [0, 0.4, 0], 0.03, mats.chromeRoll, 8));
        exitHoist.add(makeBox(0.36, 0.42, 1.38, mats.hazardStripe, 0, 0.25, 0));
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
        // 6. TCM最手前運転室(Z=+13.2) ＆ 電気室(Z=-9.6)
        // ============================================================
        ctx.buildOperatorPulpit(37.0, 5.4, 13.2, 5.4, 3.2, -1, 'pltcm_pulpit');

        const elecRoot = new THREE.Group();
        elecRoot.position.set(37.0, 0, -9.6);
        const elecMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, transparent: true, opacity: 1.0 });
        const eWallF = makeBox(16.5, 4.2, 0.22, elecMat, 0, 2.1, 2.8);
        const eWallB = makeBox(16.5, 4.2, 0.22, elecMat, 0, 2.1, -2.8);
        const eRoof = makeBox(16.8, 0.24, 5.8, elecMat, 0, 4.3, 0);
        elecRoot.add(eWallF, eWallB, eRoof);
        elecWallMeshes.push(eWallF, eWallB, eRoof);
        [-6.0, -3.0, 0.0, 3.0, 6.0].forEach(function (px, idx) {
            elecRoot.add(makeBox(2.2, 2.35, 1.05, idx === 0 ? mats.safetyOrange : mats.panelCabinet, px, 1.175, 0));
            elecRoot.add(makeBox(1.8, 0.16, 0.08, idx % 2 === 0 ? mats.ledGreen : mats.ledAmber, px, 2.05, 0.56));
        });
        tag(elecRoot, 'pltcm_elec_room');
        root.add(elecRoot);

        // ============================================================
        // 1F TCM部・ロータリーシャー・TR巻取接点まで完全連続帯鋼接続
        // ============================================================
        const sTcmFull = ctx.makeContinuousSegment(27.0, PASS_Y, 45.98, PASS_Y, 0.022, 1.22);
        ctx.mainSegs.push(sTcmFull);

        return {
            standList: standList,
            rollChangerUnits: rollChangerUnits,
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
            setMillLineStrip: function (on) {
                sTcmFull.visible = Boolean(on);
            }
        };
    }

    global.ZRM.buildPltcmMillAndDelivery = buildPltcmMillAndDelivery;
})(window);
