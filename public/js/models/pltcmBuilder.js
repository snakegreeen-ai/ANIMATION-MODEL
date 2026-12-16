/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）3D CADモデルビルダー
 * 全長約80mの連続ライン全24機器および建屋・動的コイル・横ルーパー・TCM5スタンド・カローゼルを構築する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmLine(scene, mats) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeCylinderBetween = global.ZRM.makeCylinderBetween;
        const makePipeRun = global.ZRM.makePipeRun;
        const makeIBeam = global.ZRM.makeIBeam;
        const makeBoltedFlange = global.ZRM.makeBoltedFlange;
        const makePillowBlock = global.ZRM.makePillowBlock;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
        const makeValveAssembly = global.ZRM.makeValveAssembly;
        const makePressureGauge = global.ZRM.makePressureGauge;
        const addContactShadow = global.ZRM.addContactShadow;
        const addMark = global.ZRM.addRollRotationMark;
        const tag = global.ZRM.tagEquipment;

        const root = new THREE.Group();
        root.name = 'PLTCM_Root';
        root.visible = false;
        scene.add(root);

        const PASS_Y = 1.65;
        const REEL_Y = 1.15;
        const LANE1_Z = -1.85;
        const LANE2_Z = 1.85;

        const entryRolls = [];
        const processRolls = [];
        const tcmRolls = [];

        // ============================================================
        // 0. PLTCM 建屋フロア（88m × 24m コンクリート床・H形鋼柱・クレーン桁）
        // ============================================================
        const floorMat = new THREE.MeshStandardMaterial({
            map: mats.floorTex.map,
            roughnessMap: mats.floorTex.roughnessMap,
            bumpMap: mats.floorTex.bumpMap,
            bumpScale: 0.015,
            color: 0x8a95a3,
            metalness: 0.14,
            roughness: 0.86
        });
        const floorMesh = makeBox(92, 0.20, 24, floorMat, 2.0, -0.10, 0);
        floorMesh.receiveShadow = true;
        root.add(floorMesh);
        root.add(makeBox(86, 0.014, 0.07, mats.safetyYellow, 2.0, 0.008, 0));

        for (let x = -40; x <= 44; x += 12) {
            const cF = makeIBeam(9.6, 0.44, 0.36, 0.04, 0.03, mats.frameBlue, 'y');
            cF.position.set(x, 4.8, 10.6);
            const cB = makeIBeam(9.6, 0.44, 0.36, 0.04, 0.03, mats.frameBlue, 'y');
            cB.position.set(x, 4.8, -10.6);
            const rafter = makeIBeam(21.4, 0.34, 0.24, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, 9.5, 0);
            root.add(cF, cB, rafter);
        }
        const runwayF = makeIBeam(88, 0.50, 0.34, 0.04, 0.03, mats.safetyYellow, 'x');
        runwayF.position.set(2, 7.6, 10.2);
        const runwayB = makeIBeam(88, 0.50, 0.34, 0.04, 0.03, mats.safetyYellow, 'x');
        runwayB.position.set(2, 7.6, -10.2);
        root.add(runwayF, runwayB);

        // 動的コイル生成ヘルパー
        function makeDynamicCoil(x, y, z) {
            const g = new THREE.Group();
            g.position.set(x, y, z);
            const cyl = makeZRoll(1, 1.25, mats.coilSteel, 0, 0, 0, 32);
            addMark(cyl, 0.96, 0.63, mats.darkSteel);
            g.add(cyl);
            g.add(makeZRoll(0.28, 1.28, mats.darkSteel, 0, 0, 0, 20));
            root.add(g);
            return {
                group: g,
                setRadius: function (r) {
                    if (r <= 0.30) {
                        g.visible = false;
                        return;
                    }
                    g.visible = true;
                    cyl.scale.set(r, r, 1);
                },
                rotate: function (dA) {
                    cyl.rotation.z += dA;
                }
            };
        }

        // ============================================================
        // 1. 入側天井クレーン・入側WBコンベヤ・コイルカー×2
        // ============================================================
        // 1-1. 入側天井クレーン (X = -39 .. -33)
        const craneRoot = new THREE.Group();
        const craneBridge = new THREE.Group();
        craneBridge.position.set(-36.5, 8.0, 0);
        const brBeam = makeIBeam(20.6, 0.52, 0.42, 0.04, 0.03, mats.safetyOrange, 'z');
        craneBridge.add(brBeam);

        const trolley = new THREE.Group();
        trolley.position.set(0, -0.4, 3.8);
        trolley.add(makeBox(1.5, 0.65, 1.5, mats.darkSteel, 0, 0, 0));
        const hoistGroup = new THREE.Group();
        hoistGroup.position.set(0, -2.5, 0);
        const cableMesh = makeCylinderBetween([0, 2.2, 0], [0, 0.4, 0], 0.03, mats.chromeRoll, 8);
        // 電動コイルトング（Cフック爪）
        hoistGroup.add(cableMesh);
        hoistGroup.add(makeBox(0.35, 0.45, 1.35, mats.hazardStripe, 0, 0.25, 0));
        hoistGroup.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, -0.68));
        hoistGroup.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, 0.68));
        // クレーン吊り下げ中コイル
        const craneCoilMesh = makeZRoll(0.78, 1.20, mats.coilSteel, 0, -0.55, 0, 28);
        hoistGroup.add(craneCoilMesh);
        trolley.add(hoistGroup);
        craneBridge.add(trolley);
        craneRoot.add(craneBridge);
        tag(craneRoot, 'pltcm_entry_crane');
        root.add(craneRoot);

        // 1-2. 入側ウォーキングビームコンベヤ (X = -37.5 .. -32.2, Z = +3.8)
        const entryWbGroup = new THREE.Group();
        entryWbGroup.position.set(-34.8, 0, 3.8);
        entryWbGroup.add(makeBox(6.8, 0.24, 1.85, mats.darkSteel, 0, 0.12, 0));
        // 固定サドル列
        for (let i = -2; i <= 2; i += 2) {
            entryWbGroup.add(makeBox(0.7, 0.42, 1.5, mats.frameBlue, i, 0.44, 0));
        }
        // 可動ウォーキングビーム
        const entryWbBeam = new THREE.Group();
        entryWbBeam.add(makeBox(6.2, 0.22, 0.55, mats.safetyOrange, 0, 0.36, 0));
        entryWbGroup.add(entryWbBeam);
        // 待機置場コイル（左端）
        entryWbGroup.add(makeZRoll(0.75, 1.20, mats.coilSteel, -3.5, 1.05, 0, 26));
        tag(entryWbGroup, 'pltcm_entry_wb');
        root.add(entryWbGroup);
        const wbCarryCoil = makeDynamicCoil(-36.5, 1.15, 3.8);

        // 1-3. 入側コイルカー ×2 (#1/-1.85, #2/+1.85)
        const entryCarsGroup = new THREE.Group();
        entryCarsGroup.add(makeBox(0.10, 0.08, 7.2, mats.darkSteel, -31.5, 0.04, 0.8));
        entryCarsGroup.add(makeBox(0.10, 0.08, 7.2, mats.darkSteel, -30.5, 0.04, 0.8));
        function makeCarBody(zInit) {
            const c = new THREE.Group();
            c.position.set(-31.0, 0.12, zInit);
            c.add(makeBox(1.35, 0.24, 1.45, mats.safetyYellow, 0, 0.16, 0));
            c.add(makeBox(1.15, 0.22, 1.20, mats.frameBlue, 0, 0.38, 0));
            return c;
        }
        const entryCar1 = makeCarBody(3.6);
        const entryCar2 = makeCarBody(3.6);
        entryCarsGroup.add(entryCar1, entryCar2);
        tag(entryCarsGroup, 'pltcm_entry_cars');
        root.add(entryCarsGroup);
        const car1Coil = makeDynamicCoil(-31.0, 1.15, 3.6);
        const car2Coil = makeDynamicCoil(-31.0, 1.15, 3.6);

        // ============================================================
        // 2. デュアル入側(2ライン) POR・プロセッサー・シャー・溶接機
        // ============================================================
        function buildPorStation(zPos, eqId) {
            const g = new THREE.Group();
            g.position.set(-31.0, 0, zPos);
            g.add(makeBox(1.5, 1.75, 0.9, mats.frameBlue, 0, 0.875, zPos < 0 ? -1.1 : 1.1));
            g.add(makeBox(1.7, 0.22, 1.2, mats.darkSteel, 0, 0.11, zPos < 0 ? -1.1 : 1.1));
            const drum = makeZRoll(0.28, 1.38, mats.chromeRoll, 0, REEL_Y, 0, 24);
            addMark(drum, 0.27, 0.70, mats.safetyOrange);
            g.add(drum);
            const m = makeCoolingMotor(0.42, 0.95, mats.motorBody, mats.darkSteel);
            m.position.set(0, REEL_Y, zPos < 0 ? -1.95 : 1.95);
            g.add(m);
            tag(g, eqId);
            root.add(g);
            entryRolls.push({ mesh: drum, radius: 0.28 });
            addContactShadow(root, mats, -31.0, 0, zPos, 2.4, 3.0);
            return drum;
        }
        buildPorStation(LANE1_Z, 'pltcm_por1');
        buildPorStation(LANE2_Z, 'pltcm_por2');
        const por1Coil = makeDynamicCoil(-31.0, REEL_Y, LANE1_Z);
        const por2Coil = makeDynamicCoil(-31.0, REEL_Y, LANE2_Z);

        function buildProcessor(zPos, eqId) {
            const g = new THREE.Group();
            g.position.set(-28.0, 0, zPos);
            g.add(makeBox(1.6, 1.85, 1.75, mats.frameTeal, 0, 0.925, 0));
            for (let i = -2; i <= 2; i++) {
                const rU = makeZRoll(0.10, 1.38, mats.chromeRoll, i * 0.26, PASS_Y + 0.12, 0, 14);
                const rL = makeZRoll(0.10, 1.38, mats.chromeRoll, i * 0.26, PASS_Y - 0.12, 0, 14);
                g.add(rU, rL);
                entryRolls.push({ mesh: rU, radius: 0.10, inverted: true }, { mesh: rL, radius: 0.10 });
            }
            tag(g, eqId);
            root.add(g);
        }
        buildProcessor(LANE1_Z, 'pltcm_proc1');
        buildProcessor(LANE2_Z, 'pltcm_proc2');

        function buildEntryShear(zPos, eqId) {
            const g = new THREE.Group();
            g.position.set(-25.2, 0, zPos);
            g.add(makeBox(0.95, 2.35, 1.80, mats.housingSolid, 0, 1.175, 0));
            const blade = makeBox(0.18, 0.55, 1.48, mats.safetyOrange, 0, PASS_Y + 0.35, 0);
            g.add(blade);
            tag(g, eqId);
            root.add(g);
            return {
                setCut: function (cutNorm) {
                    blade.position.y = PASS_Y + 0.35 - Math.max(0, Math.min(1, cutNorm)) * 0.38;
                }
            };
        }
        const shear1 = buildEntryShear(LANE1_Z, 'pltcm_shear1');
        const shear2 = buildEntryShear(LANE2_Z, 'pltcm_shear2');

        // 2-4. 溶接機 (X = -22.5, Z = 0)
        const welderGroup = new THREE.Group();
        welderGroup.position.set(-22.5, 0, 0);
        welderGroup.add(makeBox(1.9, 2.9, 2.4, mats.housingSolid, 0, 1.45, 0));
        welderGroup.add(makeBox(1.2, 0.55, 2.1, mats.safetyOrange, 0, 2.95, 0));
        const welderSpark = makeBox(0.45, 0.35, 1.35, mats.ledAmber, 0, PASS_Y + 0.05, 0);
        welderSpark.visible = false;
        welderGroup.add(welderSpark);
        tag(welderGroup, 'pltcm_welder');
        root.add(welderGroup);
        addContactShadow(root, mats, -22.5, 0, 0, 2.6, 3.0);

        // ============================================================
        // 3. 3連横ルーパー・テンションレベラー・酸洗・ノッチャ+トリマー
        // ============================================================
        function buildHorizontalLooper(xStart, xEnd, eqId) {
            const g = new THREE.Group();
            const len = xEnd - xStart;
            const midX = (xStart + xEnd) * 0.5;
            // 水平ガイドレール
            g.add(makeBox(len, 0.14, 0.14, mats.darkSteel, midX, 0.45, 0.85));
            g.add(makeBox(len, 0.14, 0.14, mats.darkSteel, midX, 0.45, -0.85));
            // 固定折返しロール（出口側端 xEnd）
            const fixedRoll = makeZRoll(0.24, 1.45, mats.chromeRoll, xEnd - 0.3, 1.25, 0, 22);
            const pbF = makePillowBlock(0.10, mats.darkSteel, mats.brass);
            pbF.position.set(xEnd - 0.3, 1.25, 0.85);
            g.add(fixedRoll, pbF);
            processRolls.push({ mesh: fixedRoll, radius: 0.24 });

            // 可動ルーパーカー
            const car = new THREE.Group();
            car.position.set(xStart + 0.8, 0.52, 0);
            car.add(makeBox(1.1, 0.32, 1.85, mats.safetyYellow, 0, 0.16, 0));
            const carRoll = makeZRoll(0.24, 1.45, mats.chromeRoll, 0, 0.72, 0, 22);
            car.add(carRoll);
            processRolls.push({ mesh: carRoll, radius: 0.24 });
            g.add(car);

            // ループ帯鋼（上下2層表現）
            const loopStrip = makeBox(1, 0.02, 1.24, mats.stripSteel, midX, 1.48, 0);
            const loopStripRet = makeBox(1, 0.02, 1.24, mats.stripSteel, midX, 1.02, 0);
            g.add(loopStrip, loopStripRet);

            tag(g, eqId);
            root.add(g);

            return {
                setPos: function (posNorm) {
                    // posNorm: 0=縮(吐出端xEnd寄り), 1=伸(満貯蔵xStart寄り)
                    const p = Math.max(0, Math.min(1, posNorm));
                    const curX = (xEnd - 1.2) - p * (len - 2.2);
                    car.position.x = curX;
                    const span = Math.max(0.4, (xEnd - 0.3) - curX);
                    loopStrip.scale.x = span;
                    loopStrip.position.x = (curX + (xEnd - 0.3)) * 0.5;
                    loopStripRet.scale.x = span;
                    loopStripRet.position.x = (curX + (xEnd - 0.3)) * 0.5;
                }
            };
        }

        const looperEntry = buildHorizontalLooper(-19.5, -11.5, 'pltcm_looper_entry');

        // 3-2. テンションレベラー (X = -9.5)
        const tlGroup = new THREE.Group();
        tlGroup.position.set(-9.5, 0, 0);
        tlGroup.add(makeBox(2.4, 2.2, 1.85, mats.frameBlue, 0, 1.1, 0));
        for (let i = -2; i <= 2; i++) {
            const r = makeZRoll(0.14, 1.42, mats.chromeRoll, i * 0.42, PASS_Y + (i % 2 === 0 ? 0.14 : -0.14), 0, 16);
            tlGroup.add(r);
            processRolls.push({ mesh: r, radius: 0.14 });
        }
        tag(tlGroup, 'pltcm_tension_leveler');
        root.add(tlGroup);

        // 3-3. 酸洗タンク群（#1〜#3塩酸槽＋リンス・ドライヤ: X = -6.5 .. +3.5）
        const picklingGroup = new THREE.Group();
        [-4.5, -1.2, 2.1].forEach(function (tx) {
            picklingGroup.add(makeBox(2.8, 1.35, 1.95, mats.frameTeal, tx, 1.15, 0));
            // 密閉蓋＆FRP排気立上ダクト
            picklingGroup.add(makeBox(2.85, 0.22, 2.0, mats.darkSteel, tx, 1.92, 0));
            const hood = makeZRoll(0.22, 0.4, mats.exhaustDuct, tx, 2.35, -0.6, 14);
            hood.rotation.x = Math.PI / 2;
            picklingGroup.add(hood);
            // 酸液循環バルブ＆圧力計
            const pv = makeValveAssembly(0.85, mats.pipeCoolantDrain, mats.safetyOrange);
            pv.position.set(tx, 1.1, 1.15);
            picklingGroup.add(pv);
        });
        // 熱風ドライヤ (X = +4.0)
        picklingGroup.add(makeBox(1.2, 1.85, 1.85, mats.safetyOrange, 4.0, 1.35, 0));
        tag(picklingGroup, 'pltcm_pickling');
        root.add(picklingGroup);
        addContactShadow(root, mats, -1.0, 0, 0, 10.5, 2.8);

        const looperMid = buildHorizontalLooper(5.2, 10.6, 'pltcm_looper_mid');

        // 3-5. ノッチャ＋サイドトリマー (X = +12.5)
        const trimGroup = new THREE.Group();
        trimGroup.position.set(12.5, 0, 0);
        trimGroup.add(makeBox(2.0, 2.05, 1.95, mats.frameBlue, 0, 1.025, 0));
        // 円盤トリマー刃（両耳 Z=±0.65）
        [-0.65, 0.65].forEach(function (tz) {
            const disc = makeZRoll(0.20, 0.06, mats.brass, 0.35, PASS_Y, tz, 20);
            trimGroup.add(disc);
            processRolls.push({ mesh: disc, radius: 0.20 });
        });
        // スクラップチョッパシュート
        trimGroup.add(makeBox(0.65, 0.95, 0.65, mats.safetyYellow, 0.35, 0.48, 1.15));
        tag(trimGroup, 'pltcm_notcher_trimmer');
        root.add(trimGroup);

        const looperPreTcm = buildHorizontalLooper(14.2, 19.6, 'pltcm_looper_pre_tcm');

        // ============================================================
        // 4. IH・TCM 5スタンド連続冷間圧延機・TCM駆動装置群
        // ============================================================
        // 4-1. IH 誘導加熱装置 (X = +21.2)
        const ihGroup = new THREE.Group();
        ihGroup.position.set(21.2, 0, 0);
        ihGroup.add(makeBox(1.4, 1.85, 1.85, mats.safetyOrange, 0, 1.25, 0));
        ihGroup.add(makeBox(1.1, 0.35, 1.5, mats.brass, 0, PASS_Y, 0));
        tag(ihGroup, 'pltcm_ih');
        root.add(ihGroup);

        // 4-2. TCM 5スタンド連続冷間圧延機 (F1〜F5: X = +23.2 .. +29.2)
        const tcmGroup = new THREE.Group();
        const tcmDrivesGroup = new THREE.Group();
        for (let st = 0; st < 5; st++) {
            const sx = 23.2 + st * 1.5;
            // スタンドハウジング
            tcmGroup.add(makeBox(0.95, 3.25, 2.30, mats.housingSolid, sx, 1.625, 0));
            // 圧下油圧シリンダー左右
            [-0.65, 0.65].forEach(function (cz) {
                const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.65, 16), mats.safetyOrange);
                cyl.position.set(sx, 3.55, cz);
                tcmGroup.add(cyl);
            });
            // 4Hiロール可視ウィンドウ（WR上下＋BUR上下）
            const wrU = makeZRoll(0.10, 1.48, mats.workRoll, sx, PASS_Y + 0.11, 0, 18);
            const wrL = makeZRoll(0.10, 1.48, mats.workRoll, sx, PASS_Y - 0.11, 0, 18);
            const buU = makeZRoll(0.24, 1.48, mats.bubRoll, sx, PASS_Y + 0.45, 0, 20);
            const buL = makeZRoll(0.24, 1.48, mats.bubRoll, sx, PASS_Y - 0.45, 0, 20);
            addMark(wrU, 0.095, 0.75, mats.darkSteel);
            addMark(wrL, 0.095, 0.75, mats.darkSteel);
            tcmGroup.add(wrU, wrL, buU, buL);
            tcmRolls.push({ mesh: wrU, radius: 0.10, stand: st, sign: 1 }, { mesh: wrL, radius: 0.10, stand: st, sign: -1 });

            // 駆動モーター＆ピニオン＆スピンドル (Z < 0)
            tcmDrivesGroup.add(makeBox(0.92, 1.65, 0.95, mats.frameBlue, sx, 0.825, -2.8));
            const tMot = makeCoolingMotor(0.48, 1.45, mats.motorBody, mats.darkSteel);
            tMot.position.set(sx, 1.15, -4.4);
            tcmDrivesGroup.add(tMot);
            tcmDrivesGroup.add(makeZRoll(0.08, 1.55, mats.chromeRoll, sx, PASS_Y + 0.12, -1.65, 12));
            tcmDrivesGroup.add(makeZRoll(0.08, 1.55, mats.chromeRoll, sx, PASS_Y - 0.12, -1.65, 12));
            addContactShadow(root, mats, sx, 0, 0, 1.4, 2.8);
        }
        tag(tcmGroup, 'pltcm_tcm');
        tag(tcmDrivesGroup, 'pltcm_tcm_drives');
        root.add(tcmGroup, tcmDrivesGroup);

        // ============================================================
        // 5. フライングシャー・カローゼルTR・出側WB・検査台
        // ============================================================
        // 5-1. フライングシャー (X = +31.2)
        const fsGroup = new THREE.Group();
        fsGroup.position.set(31.2, 0, 0);
        fsGroup.add(makeBox(1.15, 2.2, 1.85, mats.frameBlue, 0, 1.1, 0));
        const fsDrumU = makeZRoll(0.22, 1.42, mats.safetyOrange, 0, PASS_Y + 0.24, 0, 20);
        const fsDrumL = makeZRoll(0.22, 1.42, mats.safetyOrange, 0, PASS_Y - 0.24, 0, 20);
        addMark(fsDrumU, 0.21, 0.72, mats.darkSteel);
        fsGroup.add(fsDrumU, fsDrumL);
        tag(fsGroup, 'pltcm_flying_shear');
        root.add(fsGroup);

        // 5-2. 出側カローゼルテンションリール (X = +33.8, 2軸180°旋回タレット)
        const carouselGroup = new THREE.Group();
        carouselGroup.position.set(33.8, 0, 0);
        carouselGroup.add(makeBox(2.2, 2.1, 1.0, mats.housingSolid, 0, 1.05, -1.35));
        const turretPivot = new THREE.Group();
        turretPivot.position.set(0, 1.35, 0);
        turretPivot.add(makeZRoll(0.75, 0.42, mats.frameBlue, 0, 0, -0.85, 24));
        // ドラムA (初期: 左上巻取側) / ドラムB (初期: 右下払出側)
        const drumA = makeZRoll(0.26, 1.35, mats.chromeRoll, -0.75, 0.28, 0, 22);
        const drumB = makeZRoll(0.26, 1.35, mats.chromeRoll, 0.75, -0.28, 0, 22);
        const trACoil = makeZRoll(1, 1.24, mats.coilSteel, -0.75, 0.28, 0, 28);
        const trBCoil = makeZRoll(1, 1.24, mats.coilSteel, 0.75, -0.28, 0, 28);
        trACoil.visible = false;
        trBCoil.visible = false;
        turretPivot.add(drumA, drumB, trACoil, trBCoil);
        carouselGroup.add(turretPivot);
        tag(carouselGroup, 'pltcm_carousel_tr');
        root.add(carouselGroup);
        addContactShadow(root, mats, 33.8, 0, 0, 2.8, 2.8);

        // 5-3. 出側ウォーキングビームコンベヤ (X = +35.0 .. +39.8, Z = +2.8)
        const exitWbGroup = new THREE.Group();
        exitWbGroup.position.set(37.2, 0, 2.8);
        exitWbGroup.add(makeBox(5.6, 0.24, 1.85, mats.darkSteel, 0, 0.12, 0));
        for (let i = -2; i <= 2; i += 2) {
            exitWbGroup.add(makeBox(0.7, 0.42, 1.5, mats.frameBlue, i, 0.44, 0));
        }
        const exitWbBeam = makeBox(5.2, 0.22, 0.55, mats.safetyOrange, 0, 0.36, 0);
        exitWbGroup.add(exitWbBeam);
        tag(exitWbGroup, 'pltcm_exit_wb');
        root.add(exitWbGroup);
        const exitWbCoil = makeDynamicCoil(35.2, 1.15, 2.8);

        // 5-4. 出側検査台 (X = +41.2, Z = +2.8)
        const inspGroup = new THREE.Group();
        inspGroup.position.set(41.2, 0, 2.8);
        inspGroup.add(makeBox(2.0, 0.48, 1.9, mats.frameTeal, 0, 0.24, 0));
        inspGroup.add(makeBox(0.18, 2.4, 0.18, mats.darkSteel, 0.85, 1.2, -0.85));
        inspGroup.add(makeBox(1.8, 0.22, 1.6, mats.safetyYellow, 0, 2.45, 0)); // 照明フード
        inspGroup.add(makeBox(0.55, 1.1, 0.45, mats.panelCabinet, -0.95, 0.55, 0.95));
        tag(inspGroup, 'pltcm_inspection_table');
        root.add(inspGroup);
        const inspCoil = makeDynamicCoil(41.2, 1.15, 2.8);

        // ============================================================
        // ライン連続ストリップ表示（入側2本→溶接→酸洗→TCM→カローゼル）
        // ============================================================
        const stripLane1 = makeBox(8.5, 0.025, 1.22, mats.stripSteel, -26.75, PASS_Y, LANE1_Z);
        const stripLane2 = makeBox(8.5, 0.025, 1.22, mats.stripSteel, -26.75, PASS_Y, LANE2_Z);
        const stripMid = makeBox(11.0, 0.024, 1.22, mats.stripSteel, -6.0, PASS_Y, 0);
        const stripTrim = makeBox(4.0, 0.022, 1.20, mats.stripSteel, 12.4, PASS_Y, 0);
        const stripTcmIn = makeBox(3.6, 0.022, 1.20, mats.stripSteel, 21.4, PASS_Y, 0);
        const stripTcmOut = makeBox(10.5, 0.012, 1.20, mats.stripSteel, 28.4, PASS_Y, 0);
        root.add(stripLane1, stripLane2, stripMid, stripTrim, stripTcmIn, stripTcmOut);

        // 制御メソッド群
        function setCranePose(xNorm, hoistNorm, hasCoil) {
            const xn = Math.max(0, Math.min(1, xNorm));
            const hn = Math.max(0, Math.min(1, hoistNorm));
            craneBridge.position.x = -38.5 + xn * 2.2;
            hoistGroup.position.y = -4.2 + hn * 2.4;
            craneCoilMesh.visible = Boolean(hasCoil);
        }

        function setEntryWbPose(liftNorm, advNorm) {
            entryWbBeam.position.y = Math.max(0, Math.min(1, liftNorm)) * 0.25;
            entryWbBeam.position.x = Math.max(0, Math.min(1, advNorm)) * 1.4;
        }

        function setEntryCarsPose(c1Norm, c2Norm) {
            entryCar1.position.z = 3.6 + (LANE1_Z - 3.6) * Math.max(0, Math.min(1, c1Norm));
            entryCar2.position.z = 3.6 + (LANE2_Z - 3.6) * Math.max(0, Math.min(1, c2Norm));
        }

        function setCarouselAngle(angleNorm) {
            turretPivot.rotation.z = Math.max(0, Math.min(1, angleNorm)) * Math.PI;
        }

        function setExitWbPose(liftNorm, advNorm) {
            exitWbBeam.position.y = Math.max(0, Math.min(1, liftNorm)) * 0.25;
            exitWbBeam.position.x = Math.max(0, Math.min(1, advNorm)) * 1.4;
        }

        function setStripVisibility(lane1, lane2, mainLine) {
            stripLane1.visible = Boolean(lane1);
            stripLane2.visible = Boolean(lane2);
            stripMid.visible = Boolean(mainLine);
            stripTrim.visible = Boolean(mainLine);
            stripTcmIn.visible = Boolean(mainLine);
            stripTcmOut.visible = Boolean(mainLine);
        }

        function rotateContinuousRolls(dt, entrySpeed, procSpeed) {
            if (entrySpeed > 0) {
                entryRolls.forEach(function (r) {
                    const a = (entrySpeed / r.radius) * dt;
                    r.mesh.rotation.z += r.inverted ? a : -a;
                });
            }
            if (procSpeed > 0) {
                processRolls.forEach(function (r) {
                    r.mesh.rotation.z -= (procSpeed / r.radius) * dt;
                });
                tcmRolls.forEach(function (r) {
                    // スタンドF1→F5に向けて速度増大（板厚減少分だけ高速化）
                    const standSpeed = procSpeed * (1 + r.stand * 0.55);
                    r.mesh.rotation.z += r.sign * (standSpeed / r.radius) * dt;
                });
            }
        }

        return {
            root: root,
            wbCarryCoil: wbCarryCoil,
            car1Coil: car1Coil,
            car2Coil: car2Coil,
            por1Coil: por1Coil,
            por2Coil: por2Coil,
            trACoil: trACoil,
            trBCoil: trBCoil,
            exitWbCoil: exitWbCoil,
            inspCoil: inspCoil,
            shear1: shear1,
            shear2: shear2,
            welderSpark: welderSpark,
            looperEntry: looperEntry,
            looperMid: looperMid,
            looperPreTcm: looperPreTcm,
            fsDrumU: fsDrumU,
            fsDrumL: fsDrumL,
            setCranePose: setCranePose,
            setEntryWbPose: setEntryWbPose,
            setEntryCarsPose: setEntryCarsPose,
            setCarouselAngle: setCarouselAngle,
            setExitWbPose: setExitWbPose,
            setStripVisibility: setStripVisibility,
            rotateContinuousRolls: rotateContinuousRolls
        };
    }

    global.ZRM.buildPltcmLine = buildPltcmLine;
})(window);
