/**
 * V2 20段ミル本体ビルダー
 * ・モノブロック / 分割ハウジング 2パターン切替＆上部昇降分離
 * ・パスライン調整機構（下部ウェッジ＆ジャッキ）
 * ・第1中間ロール（1st IMR）軸方向シフト機構
 * ・3系統分離クーラントスプレー（ストリップ／上下入出WR／上下IMR）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildMillStand(scene, mats) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeBoltedFlange = global.ZRM.makeBoltedFlange;
        const makePressureGauge = global.ZRM.makePressureGauge;
        const tag = global.ZRM.tagEquipment;
        const addMark = global.ZRM.addRollRotationMark;

        const millRoot = new THREE.Group();
        millRoot.name = 'MillStandRoot';
        scene.add(millRoot);

        const PASSLINE_Y = 1.65;
        const ROLL_LEN = 1.45;

        // ============================================================
        // 1. ミルハウジング（モノブロック / 分割ハウジング 2パターン）
        // ============================================================
        const housingGroup = new THREE.Group();
        const monoGroup = new THREE.Group();
        const splitGroup = new THREE.Group();
        const splitUpperGroup = new THREE.Group();
        const splitLowerGroup = new THREE.Group();

        const housingMeshes = [];
        const housingWireframes = [];

        function addBlockTo(parent, w, h, d, solidMat, x, y, z) {
            const mesh = makeBox(w, h, d, solidMat, x, y, z);
            mesh.userData.defaultMat = solidMat;
            parent.add(mesh);
            housingMeshes.push(mesh);

            const edges = new THREE.EdgesGeometry(mesh.geometry);
            const line = new THREE.LineSegments(edges, mats.housingWireframe);
            line.position.copy(mesh.position);
            line.visible = false;
            parent.add(line);
            housingWireframes.push(line);
        }

        // --- パターンA: モノブロック一体型 ---
        addBlockTo(monoGroup, 3.4, 0.30, 3.0, mats.housingSolid, 0, 0.15, 0);
        addBlockTo(monoGroup, 3.2, 0.58, 2.65, mats.housingSolid, 0, 0.59, 0);
        addBlockTo(monoGroup, 3.2, 0.72, 2.65, mats.housingSolid, 0, 2.90, 0);
        addBlockTo(monoGroup, 0.76, 1.72, 2.65, mats.housingSolid, -1.22, 1.74, 0);
        addBlockTo(monoGroup, 0.76, 1.72, 2.65, mats.housingSolid, 1.22, 1.74, 0);
        addBlockTo(monoGroup, 1.68, 1.72, 0.36, mats.housingSolid, 0, 1.74, -1.14);
        [-1.58, 1.58].forEach(function (rx) {
            addBlockTo(monoGroup, 0.18, 2.95, 0.36, mats.housingSolid, rx, 1.76, 1.12);
            addBlockTo(monoGroup, 0.18, 2.95, 0.36, mats.housingSolid, rx, 1.76, -1.12);
        });

        // --- パターンB: 分割ハウジング（上下分離＋4本タイロッドポスト） ---
        addBlockTo(splitLowerGroup, 3.5, 0.32, 3.1, mats.housingSplitLower, 0, 0.16, 0);
        addBlockTo(splitLowerGroup, 3.3, 0.58, 2.7, mats.housingSplitLower, 0, 0.61, 0);
        addBlockTo(splitLowerGroup, 0.78, 0.85, 2.7, mats.housingSplitLower, -1.26, 1.32, 0);
        addBlockTo(splitLowerGroup, 0.78, 0.85, 2.7, mats.housingSplitLower, 1.26, 1.32, 0);
        addBlockTo(splitLowerGroup, 1.74, 0.85, 0.36, mats.housingSplitLower, 0, 1.32, -1.17);
        // 4本タイロッドガイドポスト（下部固定）
        [[-1.36, 1.15], [1.36, 1.15], [-1.36, -1.15], [1.36, -1.15]].forEach(function (p) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.65, 16), mats.chromeRoll);
            post.position.set(p[0], 1.95, p[1]);
            splitLowerGroup.add(post);
        });

        // 上部分割ハウジング（Y方向に昇降分離可能）
        addBlockTo(splitUpperGroup, 3.3, 0.74, 2.7, mats.housingSplitUpper, 0, 2.92, 0);
        addBlockTo(splitUpperGroup, 0.78, 0.84, 2.7, mats.housingSplitUpper, -1.26, 2.16, 0);
        addBlockTo(splitUpperGroup, 0.78, 0.84, 2.7, mats.housingSplitUpper, 1.26, 2.16, 0);
        addBlockTo(splitUpperGroup, 1.74, 0.84, 0.36, mats.housingSplitUpper, 0, 2.16, -1.17);
        // 分割面締結油圧ロックナット × 4（黄・黒強調）
        [[-1.36, 1.15], [1.36, 1.15], [-1.36, -1.15], [1.36, -1.15]].forEach(function (p) {
            const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 8), mats.safetyOrange);
            nut.position.set(p[0], 3.42, p[1]);
            splitUpperGroup.add(nut);
        });
        // 分割線警告ストライプ帯
        splitUpperGroup.add(makeBox(3.34, 0.06, 2.74, mats.hazardStripe, 0, 1.76, 0));

        splitGroup.add(splitLowerGroup, splitUpperGroup);
        splitGroup.visible = false;

        // ZRM型式銘板（ハウジング上部前面）＋ボルト締め側面点検カバー
        const nameplateMesh = makeBox(1.4, 0.42, 0.04, mats.nameplateMat, 0, 2.95, 1.35);
        housingGroup.add(nameplateMesh);
        [-1.62, 1.62].forEach(function (sx) {
            const cov = makeBoltedFlange(0.32, 0.06, 8, mats.darkSteel, mats.chromeRoll);
            cov.rotation.y = Math.PI / 2;
            cov.position.set(sx, 1.72, 0);
            housingGroup.add(cov);
        });

        housingGroup.add(monoGroup, splitGroup);
        tag(housingGroup, 'mill_housing');
        millRoot.add(housingGroup);

        // ============================================================
        // 2. パスライン高さ調整機構（下部ウェッジ＆電動ジャッキ）
        // ============================================================
        const passlineGroup = new THREE.Group();
        // 左右ウェッジブロック＋ウォームジャッキ本体
        [-0.55, 0.55].forEach(function (xPos) {
            passlineGroup.add(makeBox(0.45, 0.18, 1.8, mats.safetyOrange, xPos, 0.92, 0));
            const jackBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.34, 14), mats.darkSteel);
            jackBody.position.set(xPos, 0.68, 0.75);
            const screwShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.38, 12), mats.chromeRoll);
            screwShaft.position.set(xPos, 0.82, 0.75);
            passlineGroup.add(jackBody, screwShaft);
        });
        // 連動クロスシャフト＆調整モーター
        const plMotor = makeZRoll(0.11, 0.38, mats.motorBody, 0, 0.68, 1.12, 16);
        passlineGroup.add(plMotor);
        passlineGroup.add(makeBox(1.3, 0.06, 0.06, mats.chromeRoll, 0, 0.68, 0.92));
        tag(passlineGroup, 'passline_adjust');
        millRoot.add(passlineGroup);

        // ============================================================
        // 3. 前面ドア（油圧ヒンジ開閉機構）
        // ============================================================
        const doorPivot = new THREE.Group();
        doorPivot.position.set(-1.14, 1.72, 1.38);

        doorPivot.add(makeBox(2.28, 1.84, 0.18, mats.frameBlue, 1.14, 0, 0.09));
        doorPivot.add(makeBox(2.08, 0.14, 0.24, mats.darkSteel, 1.14, 0.66, 0.12));
        doorPivot.add(makeBox(2.08, 0.14, 0.24, mats.darkSteel, 1.14, -0.66, 0.12));
        // 覗き窓＋フランジ枠ボルト
        doorPivot.add(makeBox(0.96, 0.78, 0.20, mats.glassPanel, 1.14, 0, 0.09));
        doorPivot.add(makeBox(1.08, 0.07, 0.23, mats.darkSteel, 1.14, 0.41, 0.10));
        doorPivot.add(makeBox(1.08, 0.07, 0.23, mats.darkSteel, 1.14, -0.41, 0.10));
        // 4点油圧ドッグラッチクランプ爪
        [[0.22, 0.65], [2.06, 0.65], [0.22, -0.65], [2.06, -0.65]].forEach(function (dp) {
            doorPivot.add(makeBox(0.22, 0.18, 0.28, mats.safetyOrange, dp[0], dp[1], 0.14));
        });
        doorPivot.add(makeBox(0.16, 0.45, 0.14, mats.safetyYellow, 2.14, 0, 0.22));
        doorPivot.add(makeBox(0.16, 0.32, 0.24, mats.darkSteel, 0, 0.65, 0.05));
        doorPivot.add(makeBox(0.16, 0.32, 0.24, mats.darkSteel, 0, -0.65, 0.05));
        // 圧力計
        const doorGauge = makePressureGauge(0.085, mats);
        doorGauge.position.set(1.85, 0.35, 0.22);
        doorPivot.add(doorGauge);

        tag(doorPivot, 'mill_front_door');
        millRoot.add(doorPivot);

        // ============================================================
        // 4. 20段ロールクラスター（1-2-3-4配置・上下対称計20本）
        // ============================================================
        const rollClusterGroup = new THREE.Group();
        millRoot.add(rollClusterGroup);

        const rollAnimRefs = {
            wrUpper: null,
            wrLower: null,
            wrUpperGroup: null,
            wrLowerGroup: null,
            imr1: [],
            imr2: [],
            bub: []
        };

        // --- 4-1. ワークロール (WR) ---
        const wrGroup = new THREE.Group();
        const wrRadius = 0.045;
        function buildWorkRollMesh(isUpper) {
            const g = new THREE.Group();
            const body = makeZRoll(wrRadius, ROLL_LEN, mats.workRoll, 0, 0, 0, 24);
            addMark(body, wrRadius, ROLL_LEN * 0.505, mats.darkSteel);
            g.add(body);
            g.add(makeZRoll(wrRadius * 0.62, 0.22, mats.darkSteel, 0, 0, ROLL_LEN * 0.5 + 0.11, 16));
            g.add(makeZRoll(wrRadius * 0.62, 0.16, mats.darkSteel, 0, 0, -(ROLL_LEN * 0.5 + 0.08), 16));
            g.position.set(0, isUpper ? PASSLINE_Y + wrRadius + 0.002 : PASSLINE_Y - wrRadius - 0.002, 0);
            return { group: g, rollBody: body };
        }
        const wrU = buildWorkRollMesh(true);
        const wrL = buildWorkRollMesh(false);
        wrGroup.add(wrU.group, wrL.group);
        tag(wrGroup, 'wr_rolls');
        rollClusterGroup.add(wrGroup);

        rollAnimRefs.wrUpper = wrU.rollBody;
        rollAnimRefs.wrLower = wrL.rollBody;
        rollAnimRefs.wrUpperGroup = wrU.group;
        rollAnimRefs.wrLowerGroup = wrL.group;

        // --- 4-2. 第1中間ロール (1st IMR: 軸方向シフト対象) ---
        const imr1Group = new THREE.Group();
        const imr1Radius = 0.075;
        const imr1Coords = [
            { x: -0.072, y: PASSLINE_Y + 0.143, sign: 1, baseZ: 0.04, shiftDir: 1 },
            { x: 0.072, y: PASSLINE_Y + 0.143, sign: 1, baseZ: -0.04, shiftDir: -1 },
            { x: -0.072, y: PASSLINE_Y - 0.143, sign: -1, baseZ: -0.04, shiftDir: -1 },
            { x: 0.072, y: PASSLINE_Y - 0.143, sign: -1, baseZ: 0.04, shiftDir: 1 }
        ];
        imr1Coords.forEach(function (c) {
            const roll = makeZRoll(imr1Radius, ROLL_LEN * 1.06, mats.imr1Roll, c.x, c.y, c.baseZ, 22);
            addMark(roll, imr1Radius, ROLL_LEN * 0.535, mats.darkSteel);
            imr1Group.add(roll);
            rollAnimRefs.imr1.push({
                mesh: roll,
                sign: c.sign,
                radius: imr1Radius,
                baseZ: c.baseZ,
                shiftDir: c.shiftDir
            });
        });
        tag(imr1Group, 'imr1_rolls');
        rollClusterGroup.add(imr1Group);

        // --- 4-2b. 第1中間ロール 軸方向シフト機構 (IMR Shift Mechanism) ---
        const imrShiftGroup = new THREE.Group();
        const shiftCylinders = [];
        [-0.22, 0.22].forEach(function (xPos, idx) {
            // 操作側(+Z)シフトクロスヘッド＆油圧シリンダー
            const cylBody = makeZRoll(0.055, 0.48, mats.safetyOrange, xPos, PASSLINE_Y + (idx === 0 ? 0.18 : -0.18), 0.98, 14);
            const rod = makeZRoll(0.028, 0.34, mats.chromeRoll, xPos, PASSLINE_Y + (idx === 0 ? 0.18 : -0.18), 0.78, 12);
            const block = makeBox(0.14, 0.14, 0.10, mats.safetyYellow, xPos, PASSLINE_Y + (idx === 0 ? 0.18 : -0.18), 0.76);
            imrShiftGroup.add(cylBody, rod, block);
            shiftCylinders.push({ rod: rod, block: block, dir: idx === 0 ? 1 : -1 });
        });
        tag(imrShiftGroup, 'imr_shift_mech');
        rollClusterGroup.add(imrShiftGroup);

        // --- 4-3. 第2中間ロール (2nd IMR) ---
        const imr2Group = new THREE.Group();
        const imr2Radius = 0.120;
        const imr2Coords = [
            { x: -0.205, y: PASSLINE_Y + 0.285, sign: 1, driven: true },
            { x: 0.0, y: PASSLINE_Y + 0.320, sign: 1, driven: false },
            { x: 0.205, y: PASSLINE_Y + 0.285, sign: 1, driven: true },
            { x: -0.205, y: PASSLINE_Y - 0.285, sign: -1, driven: true },
            { x: 0.0, y: PASSLINE_Y - 0.320, sign: -1, driven: false },
            { x: 0.205, y: PASSLINE_Y - 0.285, sign: -1, driven: true }
        ];
        imr2Coords.forEach(function (c) {
            const rollMat = c.driven ? mats.imr2Roll : mats.chromeRoll;
            const roll = makeZRoll(imr2Radius, ROLL_LEN, rollMat, c.x, c.y, 0, 24);
            addMark(roll, imr2Radius, ROLL_LEN * 0.505, mats.darkSteel);
            imr2Group.add(roll);
            if (c.driven) {
                imr2Group.add(makeZRoll(imr2Radius * 0.72, 0.38, mats.brass, c.x, c.y, -(ROLL_LEN * 0.5 + 0.19), 18));
            }
            rollAnimRefs.imr2.push({ mesh: roll, sign: c.sign, radius: imr2Radius, driven: c.driven });
        });
        tag(imr2Group, 'imr2_rolls');
        rollClusterGroup.add(imr2Group);

        // --- 4-4. バックアップベアリング (BUB A〜H) ---
        const bubGroup = new THREE.Group();
        const bubRadius = 0.185;
        const bubCoords = [
            { x: -0.445, y: PASSLINE_Y + 0.475, sign: 1 },
            { x: -0.155, y: PASSLINE_Y + 0.585, sign: 1 },
            { x: 0.155, y: PASSLINE_Y + 0.585, sign: 1 },
            { x: 0.445, y: PASSLINE_Y + 0.475, sign: 1 },
            { x: -0.445, y: PASSLINE_Y - 0.475, sign: -1 },
            { x: -0.155, y: PASSLINE_Y - 0.585, sign: -1 },
            { x: 0.155, y: PASSLINE_Y - 0.585, sign: -1 },
            { x: 0.445, y: PASSLINE_Y - 0.475, sign: -1 }
        ];
        bubCoords.forEach(function (c) {
            const shaftGroup = new THREE.Group();
            shaftGroup.position.set(c.x, c.y, 0);
            shaftGroup.add(makeZRoll(0.065, ROLL_LEN + 0.16, mats.darkSteel, 0, 0, 0, 16));
            const bearingGroup = new THREE.Group();
            const segCount = 5;
            const span = ROLL_LEN * 0.92;
            for (let i = 0; i < segCount; i++) {
                const zPos = -span / 2 + (span / (segCount - 1)) * i;
                const brg = makeZRoll(bubRadius, 0.18, mats.bubRoll, 0, 0, zPos, 22);
                addMark(brg, bubRadius * 0.95, 0.095, mats.darkSteel);
                bearingGroup.add(brg);
                if (i < segCount - 1) {
                    const saddleZ = zPos + (span / (segCount - 1)) * 0.5;
                    shaftGroup.add(makeBox(0.24, 0.24, 0.08, mats.bubSaddle, 0, c.sign * 0.08, saddleZ));
                }
            }
            shaftGroup.add(bearingGroup);
            bubGroup.add(shaftGroup);
            rollAnimRefs.bub.push({ mesh: bearingGroup, sign: c.sign, radius: bubRadius });
        });
        tag(bubGroup, 'bub_rolls');
        rollClusterGroup.add(bubGroup);

        // ============================================================
        // 5. 圧下装置＆AS-Uクラウン調整装置
        // ============================================================
        const screwdownGroup = new THREE.Group();
        const cylL = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.95, 22), mats.safetyOrange);
        cylL.position.set(-0.55, 3.72, 0);
        const cylR = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.95, 22), mats.safetyOrange);
        cylR.position.set(0.55, 3.72, 0);
        screwdownGroup.add(cylL, cylR);
        screwdownGroup.add(makeBox(1.88, 0.34, 1.62, mats.darkSteel, 0, 3.42, 0));

        const asuActuators = [];
        for (let zIdx = 0; zIdx < 7; zIdx++) {
            const zPos = -0.66 + zIdx * 0.22;
            const rodG = new THREE.Group();
            rodG.position.set(0, 3.76, zPos);
            rodG.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.52, 14), mats.chromeRoll));
            rodG.add(makeBox(0.14, 0.12, 0.14, mats.safetyYellow, 0, 0.28, 0));
            screwdownGroup.add(rodG);
            asuActuators.push({ group: rodG, normZ: (zIdx - 3) / 3 }); // -1 .. +1
        }
        tag(screwdownGroup, 'screwdown_asu');
        millRoot.add(screwdownGroup);

        // ============================================================
        // 6. 分離クーラントスプレーヘッダー（3系統独立）
        // ============================================================
        // 6-1. ストリップクーラント噴射ヘッダー (X = ±1.05, 上下)
        const stripSprayGroup = new THREE.Group();
        const stripMistGroup = new THREE.Group();
        [-1.05, 1.05].forEach(function (xPos) {
            stripSprayGroup.add(makeZRoll(0.042, 1.44, mats.pipeCoolantSupply, xPos, PASSLINE_Y + 0.20, 0, 12));
            stripSprayGroup.add(makeZRoll(0.042, 1.44, mats.pipeCoolantSupply, xPos, PASSLINE_Y - 0.20, 0, 12));
            for (let i = -2; i <= 2; i++) {
                const cTop = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 8, 1, true), mats.sprayStrip);
                cTop.position.set(xPos, PASSLINE_Y + 0.09, i * 0.26);
                cTop.rotation.x = Math.PI;
                const cBot = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 8, 1, true), mats.sprayStrip);
                cBot.position.set(xPos, PASSLINE_Y - 0.09, i * 0.26);
                stripMistGroup.add(cTop, cBot);
            }
        });
        stripMistGroup.visible = false;
        stripSprayGroup.add(stripMistGroup);
        tag(stripSprayGroup, 'spray_strip_coolant');
        millRoot.add(stripSprayGroup);

        // 6-2. 上下入出側 ワークロール (WR) クーラントスプレー (4系統)
        const wrSprayGroup = new THREE.Group();
        const wrMistGroup = new THREE.Group();
        [[-0.36, 1], [0.36, 1], [-0.36, -1], [0.36, -1]].forEach(function (cfg) {
            const xPos = cfg[0];
            const ySign = cfg[1];
            wrSprayGroup.add(makeZRoll(0.026, 1.40, mats.brass, xPos, PASSLINE_Y + ySign * 0.12, 0, 10));
            for (let i = -2; i <= 2; i++) {
                const cone = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.30, 8, 1, true), mats.sprayWr);
                cone.position.set(xPos * 0.55, PASSLINE_Y + ySign * 0.08, i * 0.25);
                cone.rotation.z = xPos > 0 ? Math.PI * 0.45 : -Math.PI * 0.45;
                wrMistGroup.add(cone);
            }
        });
        wrMistGroup.visible = false;
        wrSprayGroup.add(wrMistGroup);
        tag(wrSprayGroup, 'spray_wr_coolant');
        millRoot.add(wrSprayGroup);

        // 6-3. 上下中間ロール (IMR) 冷却潤滑スプレー
        const imrSprayGroup = new THREE.Group();
        const imrMistGroup = new THREE.Group();
        [[-0.62, 1], [0.62, 1], [-0.62, -1], [0.62, -1]].forEach(function (cfg) {
            const xPos = cfg[0];
            const ySign = cfg[1];
            imrSprayGroup.add(makeZRoll(0.030, 1.42, mats.pipeCoolantDrain, xPos, PASSLINE_Y + ySign * 0.36, 0, 10));
            for (let i = -2; i <= 2; i++) {
                const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 8, 1, true), mats.sprayImr);
                cone.position.set(xPos * 0.65, PASSLINE_Y + ySign * 0.30, i * 0.26);
                cone.rotation.z = xPos > 0 ? Math.PI * 0.40 : -Math.PI * 0.40;
                imrMistGroup.add(cone);
            }
        });
        imrMistGroup.visible = false;
        imrSprayGroup.add(imrMistGroup);
        tag(imrSprayGroup, 'spray_imr_coolant');
        millRoot.add(imrSprayGroup);

        // ============================================================
        // 制御メソッド群
        // ============================================================
        function setHousingType(isSplit) {
            monoGroup.visible = !isSplit;
            splitGroup.visible = Boolean(isSplit);
        }

        function setSplitHousingLift(ratio) {
            const r = Math.max(0, Math.min(1, ratio));
            splitUpperGroup.position.y = r * 1.15;
            screwdownGroup.position.y = (splitGroup.visible ? r * 1.15 : 0);
        }

        function setHousingTransparent(isTransparent) {
            housingMeshes.forEach(function (m) {
                m.material = isTransparent ? mats.housingTransparent : (m.userData.defaultMat || mats.housingSolid);
                m.castShadow = !isTransparent;
            });
            housingWireframes.forEach(function (w) {
                w.visible = isTransparent;
            });
        }

        function setDoorOpenRatio(ratio) {
            const clamped = Math.max(0, Math.min(1, ratio));
            doorPivot.rotation.y = -clamped * (Math.PI * 0.62);
        }

        function setRollGapOffset(offsetY) {
            const o = Math.max(0, Math.min(0.08, offsetY));
            wrU.group.position.y = PASSLINE_Y + wrRadius + 0.002 + o;
            wrL.group.position.y = PASSLINE_Y - wrRadius - 0.002 - o * 0.4;
        }

        function setPasslineOffset(normVal) {
            // ±0.08m 視覚誇張変位
            const v = Math.max(-1, Math.min(1, normVal)) * 0.08;
            passlineGroup.position.y = v * 0.5;
            rollClusterGroup.position.y = v;
        }

        function setImrShift(normVal) {
            const shiftM = Math.max(-1, Math.min(1, normVal)) * 0.18;
            rollAnimRefs.imr1.forEach(function (r) {
                r.mesh.position.z = r.baseZ + shiftM * r.shiftDir;
            });
            shiftCylinders.forEach(function (sc) {
                const dz = shiftM * sc.dir;
                sc.rod.position.z = 0.78 + dz;
                sc.block.position.z = 0.76 + dz;
            });
        }

        function setAsuCrown(normVal) {
            const c = Math.max(-1, Math.min(1, normVal));
            asuActuators.forEach(function (a) {
                // 放物線クラウン形状
                const crownOffset = c * (1 - a.normZ * a.normZ * 2.0) * 0.09;
                a.group.position.y = 3.76 + crownOffset;
            });
        }

        function setCoolantSpraysVisible(visible) {
            stripMistGroup.visible = Boolean(visible);
            wrMistGroup.visible = Boolean(visible);
            imrMistGroup.visible = Boolean(visible);
        }

        function rotateRolls(dt, surfaceSpeed, dir) {
            if (!surfaceSpeed || !dir) return;
            const v = surfaceSpeed * dir;
            const wrAngle = (v / wrRadius) * dt;
            wrU.rollBody.rotation.z += wrAngle;
            wrL.rollBody.rotation.z -= wrAngle;

            rollAnimRefs.imr1.forEach(function (r) {
                const a = (v / r.radius) * dt;
                r.mesh.rotation.z += (r.sign === 1 ? -a : a);
            });
            rollAnimRefs.imr2.forEach(function (r) {
                const a = (v / r.radius) * dt;
                r.mesh.rotation.z += (r.sign === 1 ? a : -a);
            });
            rollAnimRefs.bub.forEach(function (r) {
                const a = (v / r.radius) * dt;
                r.mesh.rotation.z += (r.sign === 1 ? -a : a);
            });
        }

        return {
            millRoot: millRoot,
            housingGroup: housingGroup,
            doorPivot: doorPivot,
            rollAnimRefs: rollAnimRefs,
            setHousingType: setHousingType,
            setSplitHousingLift: setSplitHousingLift,
            setHousingTransparent: setHousingTransparent,
            setDoorOpenRatio: setDoorOpenRatio,
            setRollGapOffset: setRollGapOffset,
            setPasslineOffset: setPasslineOffset,
            setImrShift: setImrShift,
            setAsuCrown: setAsuCrown,
            setCoolantSpraysVisible: setCoolantSpraysVisible,
            rotateRolls: rotateRolls
        };
    }

    global.ZRM.buildMillStand = buildMillStand;
})(window);
