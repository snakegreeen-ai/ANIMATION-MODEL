/**
 * PLTCM 入側・地下ルーパー・2F酸洗・トリマー 3Dモデルビルダー
 * ・B1F地下ピット(4/2/4ストランド) + 1F(WB矩形・バンドカッター・スキッド/トランスファー・昇降2台カー・下段POR2・溶接機)
 *   + 2F高架デッキ(上段オフセットPOR1・テンションレベラー・酸洗タンク＆ドライヤー＆ヒュームファン・ノッチャー＆サイドトリマー)
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmEntryAndPickling(root, mats, ctx) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeCylinderBetween = global.ZRM.makeCylinderBetween;
        const makeIBeam = global.ZRM.makeIBeam;
        const makePillowBlock = global.ZRM.makePillowBlock;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
        const makeValveAssembly = global.ZRM.makeValveAssembly;
        const addContactShadow = global.ZRM.addContactShadow;
        const addMark = global.ZRM.addRollRotationMark;
        const tag = global.ZRM.tagEquipment;

        const floor1Meshes = ctx.floor1Meshes;
        const elecWallMeshes = ctx.elecWallMeshes;
        const entryRolls = ctx.entryRolls;
        const processRolls = ctx.processRolls;

        // ------------------------------------------------------------
        // 共通ヘルパー：ブライドルロールユニット（3ロールS字千鳥構成）
        // ------------------------------------------------------------
        function buildBridleUnit(x, y, eqId) {
            const g = new THREE.Group();
            g.position.set(x, y, 0);
            // オープンフレーム左右
            [-0.86, 0.86].forEach(function (fz) {
                g.add(makeBox(1.35, 1.35, 0.14, mats.frameBlue, 0, -0.05, fz));
            });
            g.add(makeBox(1.50, 0.14, 1.88, mats.darkSteel, 0, -0.72, 0));
            const coords = [[-0.36, 0.28], [0.02, -0.24], [0.40, 0.28]];
            coords.forEach(function (c, idx) {
                const r = makeZRoll(0.20, 1.44, mats.chromeRoll, c[0], c[1], 0, 20);
                addMark(r, 0.19, 0.73, mats.safetyOrange);
                const pbF = makePillowBlock(0.09, mats.darkSteel, mats.brass);
                pbF.position.set(c[0], c[1], 0.86);
                g.add(r, pbF);
                processRolls.push({ mesh: r, radius: 0.20, inverted: idx === 1 });
                if (idx !== 1) {
                    const m = makeCoolingMotor(0.22, 0.55, mats.motorBody, mats.darkSteel);
                    m.position.set(c[0], c[1], -1.25);
                    g.add(m);
                }
            });
            tag(g, eqId);
            root.add(g);
            return g;
        }

        // ------------------------------------------------------------
        // 共通ヘルパー：昇降式シザー型コイルカー
        // ------------------------------------------------------------
        function buildElevatingCoilCar(xPos, zInit, saddleWidth) {
            const g = new THREE.Group();
            g.position.set(xPos, 0.08, zInit);
            // 台車下部フレーム＆車輪
            g.add(makeBox(1.45, 0.20, 1.55, mats.safetyYellow, 0, 0.12, 0));
            [-0.55, 0.55].forEach(function (wx) {
                [-0.65, 0.65].forEach(function (wz) {
                    const wh = makeZRoll(0.11, 0.14, mats.darkSteel, wx, 0.04, wz, 14);
                    g.add(wh);
                });
            });
            // シザーリンク柱＆油圧シリンダー
            const scissorL = makeBox(0.16, 1.0, 0.22, mats.frameBlue, -0.35, 0.65, 0);
            const scissorR = makeBox(0.16, 1.0, 0.22, mats.frameBlue, 0.35, 0.65, 0);
            const hydCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.0, 14), mats.safetyOrange);
            hydCyl.position.set(0, 0.65, 0);
            g.add(scissorL, scissorR, hydCyl);

            // 昇降Vサドル台
            const saddleGroup = new THREE.Group();
            saddleGroup.position.set(0, 0.38, 0);
            saddleGroup.add(makeBox(1.25, 0.18, saddleWidth || 1.32, mats.frameBlue, 0, 0, 0));
            saddleGroup.add(makeBox(0.32, 0.22, 1.18, mats.darkSteel, -0.38, 0.16, 0));
            saddleGroup.add(makeBox(0.32, 0.22, 1.18, mats.darkSteel, 0.38, 0.16, 0));
            g.add(saddleGroup);

            return {
                group: g,
                setLiftY: function (liftHeight) {
                    const h = Math.max(0.25, liftHeight);
                    saddleGroup.position.y = h;
                    const midY = 0.20 + (h - 0.20) * 0.5;
                    const spanY = Math.max(0.2, h - 0.15);
                    scissorL.position.y = midY;
                    scissorL.scale.y = spanY;
                    scissorR.position.y = midY;
                    scissorR.scale.y = spanY;
                    hydCyl.position.y = midY;
                    hydCyl.scale.y = spanY;
                }
            };
        }

        // ------------------------------------------------------------
        // 共通ヘルパー：蒸気クラウド＋ヒュームファン（酸洗・TCM共用）
        // ------------------------------------------------------------
        function buildSteamEmitter(xStart, xEnd, yBase, zPos, count) {
            const group = new THREE.Group();
            const puffs = [];
            const geo = new THREE.SphereGeometry(0.45, 10, 8);
            const mat = new THREE.MeshStandardMaterial({
                color: 0xe2e8f0,
                roughness: 0.95,
                metalness: 0.0,
                transparent: true,
                opacity: 0.38,
                depthWrite: false
            });
            for (let i = 0; i < count; i++) {
                const m = new THREE.Mesh(geo, mat);
                const phase = i / count;
                const px = xStart + (xEnd - xStart) * ((i * 0.37) % 1);
                const pz = zPos + ((i % 3) - 1) * 0.35;
                m.position.set(px, yBase, pz);
                group.add(m);
                puffs.push({ mesh: m, baseX: px, baseZ: pz, phase: phase });
            }
            root.add(group);
            return {
                group: group,
                update: function (timeSec, active) {
                    group.visible = Boolean(active);
                    if (!active) return;
                    for (let i = 0; i < puffs.length; i++) {
                        const p = puffs[i];
                        const cyc = (timeSec * 0.45 + p.phase) % 1.0;
                        p.mesh.position.y = yBase + cyc * 1.9;
                        const s = 0.55 + cyc * 1.15;
                        p.mesh.scale.set(s * 1.3, s * 0.85, s * 1.1);
                    }
                }
            };
        }
        ctx.buildSteamEmitter = buildSteamEmitter;

        function buildFumeFanUnit(xCenter, yHood, zPos, hoodWidth, eqId) {
            const g = new THREE.Group();
            // 吸気フード
            g.add(makeBox(hoodWidth, 0.42, 2.5, mats.exhaustDuct, xCenter, yHood, zPos));
            // 集合立上りダクト
            const riser = makeCylinderBetween([xCenter, yHood + 0.2, zPos], [xCenter, yHood + 1.45, zPos], 0.32, mats.exhaustDuct, 16);
            g.add(riser);
            // 遠心ファンケーシング（スクロール）＋回転インペラ
            const fanY = yHood + 1.65;
            const casing = makeZRoll(0.62, 0.52, mats.frameTeal, xCenter, fanY, zPos, 20);
            g.add(casing);
            const impeller = new THREE.Group();
            impeller.position.set(xCenter, fanY, zPos + 0.30);
            for (let b = 0; b < 6; b++) {
                const blade = makeBox(0.85, 0.10, 0.06, mats.safetyOrange, 0, 0, 0);
                blade.rotation.z = (b / 6) * Math.PI;
                impeller.add(blade);
            }
            g.add(impeller);
            const fanMotor = makeCoolingMotor(0.24, 0.58, mats.motorBody, mats.darkSteel);
            fanMotor.position.set(xCenter, fanY, zPos - 0.65);
            g.add(fanMotor);
            // 屋上排気スタック
            g.add(makeCylinderBetween([xCenter, fanY + 0.4, zPos], [xCenter, fanY + 2.2, zPos], 0.26, mats.exhaustDuct, 14));
            tag(g, eqId);
            root.add(g);
            return {
                group: g,
                rotate: function (dt, active) {
                    if (active) impeller.rotation.z += dt * 14.0;
                }
            };
        }
        ctx.buildFumeFanUnit = buildFumeFanUnit;

        // ============================================================
        // 0. PLTCM 建屋・B1Fピット・開口付1F床・2F高架ステージ・クレーン桁
        // ============================================================
        // B1F 地下ピット底板 (Y = -4.2) & コンクリートピット側壁
        const b1FloorMat = new THREE.MeshStandardMaterial({
            map: mats.floorTex.map,
            color: 0x4b5563,
            roughness: 0.90,
            metalness: 0.10
        });
        root.add(makeBox(112, 0.25, 28, b1FloorMat, 4.0, -4.25, 0));
        // ピット側壁（ライン背面 Z=-1.65 / 前面 Z=+1.65 はピット開口を見せる低壁）
        root.add(makeBox(72, 4.1, 0.25, mats.darkSteel, 9.0, -2.1, -1.65));
        root.add(makeBox(72, 4.1, 0.25, mats.darkSteel, 9.0, -2.1, 1.65));

        // 1F床（ピット開口部を避けた分割プレート。floor1Meshesに登録し透過トグル連動）
        const floor1Mat = (mats.floorMat && mats.floorMat.clone) ? mats.floorMat.clone() : new THREE.MeshStandardMaterial({
            map: mats.floorTex.map,
            roughnessMap: mats.floorTex.roughnessMap,
            color: 0x86919e,
            metalness: 0.14,
            roughness: 0.85
        });
        function addFloor1Slab(w, d, x, z) {
            const m = makeBox(w, 0.22, d, floor1Mat, x, -0.11, z);
            m.receiveShadow = true;
            root.add(m);
            floor1Meshes.push(m);
        }
        // 入側ソリッド1F（X = -52 .. -22）
        addFloor1Slab(30, 26, -37.0, 0);
        // ピット横の背面側1F（X = -22 .. +42, Z = -13 .. -1.65）
        addFloor1Slab(64, 11.35, 10.0, -7.32);
        // ピット横の前面側1F（Z = +1.65 .. +13, クーラントピット開口 Z=1.65..5.6, X=31..41.5 を避ける）
        addFloor1Slab(53, 11.35, 4.5, 7.32);
        addFloor1Slab(10.5, 7.4, 36.25, 9.30);
        // TCM直下1F（X = 30.0 .. 42.5, Z = -1.65 .. +1.65：ミル基礎）
        addFloor1Slab(12.5, 3.3, 36.25, 0);
        // 出側ソリッド1F（X = +42 .. +60）
        addFloor1Slab(18, 26, 51.0, 0);

        // ピット開口部の黄色安全手すり（手前・奥）
        [[-16.2, 9.8], [9.1, 5.2], [22.7, 8.2]].forEach(function (pit) {
            root.add(makeBox(pit[1], 0.08, 0.08, mats.safetyYellow, pit[0], 0.95, 1.62));
            root.add(makeBox(pit[1], 0.08, 0.08, mats.safetyYellow, pit[0], 0.95, -1.62));
        });

        // 建屋鉄骨柱＆天井クレーンランウェイ桁（X = -48 .. +58）
        for (let x = -48; x <= 56; x += 13) {
            const cF = makeIBeam(11.6, 0.44, 0.36, 0.04, 0.03, mats.frameBlue, 'y');
            cF.position.set(x, 5.8, 12.2);
            const cB = makeIBeam(11.6, 0.44, 0.36, 0.04, 0.03, mats.frameBlue, 'y');
            cB.position.set(x, 5.8, -12.2);
            const rafter = makeIBeam(24.6, 0.36, 0.24, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, 11.4, 0);
            root.add(cF, cB, rafter);
        }
        const runwayF = makeIBeam(110, 0.52, 0.36, 0.04, 0.03, mats.safetyYellow, 'x');
        runwayF.position.set(4, 9.2, 11.6);
        const runwayB = makeIBeam(110, 0.52, 0.36, 0.04, 0.03, mats.safetyYellow, 'x');
        runwayB.position.set(4, 9.2, -11.6);
        root.add(runwayF, runwayB);

        // 2F 高架デッキステージ（上段POR1架台・酸洗2Fデッキ・トリマー2Fデッキ）
        function add2FDeck(xStart, xEnd, yDeck, zHalf) {
            const w = xEnd - xStart;
            const cx = (xStart + xEnd) * 0.5;
            root.add(makeBox(w, 0.22, zHalf * 2, mats.darkSteel, cx, yDeck - 0.11, 0));
            // 安全手すり
            root.add(makeBox(w, 0.06, 0.06, mats.safetyYellow, cx, yDeck + 0.95, zHalf - 0.1));
            root.add(makeBox(w, 0.06, 0.06, mats.safetyYellow, cx, yDeck + 0.95, -zHalf + 0.1));
            // 支持柱
            for (let sx = xStart + 0.8; sx <= xEnd - 0.4; sx += Math.max(3.2, w * 0.45)) {
                root.add(makeIBeam(yDeck, 0.26, 0.22, 0.03, 0.02, mats.frameBlue, 'y').translateX(sx).translateY(yDeck * 0.5).translateZ(zHalf - 0.25));
                root.add(makeIBeam(yDeck, 0.26, 0.22, 0.03, 0.02, mats.frameBlue, 'y').translateX(sx).translateY(yDeck * 0.5).translateZ(-zHalf + 0.25));
            }
        }
        add2FDeck(-37.2, -28.6, 2.55, 1.55); // 上段POR1エリア2Fフレーム
        add2FDeck(-11.2, 6.6, 3.85, 2.2);   // 2F 酸洗＆TLデッキ
        add2FDeck(11.6, 18.6, 3.85, 2.0);   // 2F ノッチャー＆トリマーデッキ

        // 動的コイル生成ヘルパー
        function makeDynamicCoil(x, y, z) {
            const g = new THREE.Group();
            g.position.set(x, y, z);
            const cyl = makeZRoll(1, 1.24, mats.coilSteel, 0, 0, 0, 30);
            addMark(cyl, 0.96, 0.62, mats.darkSteel);
            g.add(cyl);
            g.add(makeZRoll(0.28, 1.27, mats.darkSteel, 0, 0, 0, 18));
            root.add(g);
            return {
                group: g,
                setRadius: function (r) {
                    if (r <= 0.30) { g.visible = false; return; }
                    g.visible = true;
                    cyl.scale.set(r, r, 1);
                },
                rotate: function (dA) { cyl.rotation.z += dA; }
            };
        }
        ctx.makeDynamicCoil = makeDynamicCoil;

        // ============================================================
        // 1. 入側クレーン・入側WB(矩形モーション)・バンドカッター・スキッド/トランスファーカー・2台コイルカー
        // ============================================================
        // 1-1. 入側天井クレーン (X = -49 .. -45, Z = +4.8)
        const entryCraneRoot = new THREE.Group();
        const entryBridge = new THREE.Group();
        entryBridge.position.set(-48.5, 9.6, 0);
        entryBridge.add(makeIBeam(23.4, 0.52, 0.42, 0.04, 0.03, mats.safetyOrange, 'z'));
        const entryTrolley = new THREE.Group();
        entryTrolley.position.set(0, -0.4, 4.8);
        entryTrolley.add(makeBox(1.5, 0.65, 1.5, mats.darkSteel, 0, 0, 0));
        const entryHoist = new THREE.Group();
        entryHoist.position.set(0, -3.2, 0);
        entryHoist.add(makeCylinderBetween([0, 3.0, 0], [0, 0.4, 0], 0.03, mats.chromeRoll, 8));
        entryHoist.add(makeBox(0.35, 0.42, 1.35, mats.hazardStripe, 0, 0.25, 0));
        entryHoist.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, -0.68));
        entryHoist.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, 0.68));
        const entryCraneCoil = makeZRoll(0.78, 1.20, mats.coilSteel, 0, -0.55, 0, 24);
        entryHoist.add(entryCraneCoil);
        entryTrolley.add(entryHoist);
        entryBridge.add(entryTrolley);
        entryCraneRoot.add(entryBridge);
        tag(entryCraneRoot, 'pltcm_entry_crane');
        root.add(entryCraneRoot);

        // 1-2. 入側ウォーキングビームコンベヤ (X = -48 .. -40.5, Z = +4.8)
        const entryWbGroup = new THREE.Group();
        entryWbGroup.position.set(-44.2, 0, 4.8);
        entryWbGroup.add(makeBox(8.2, 0.24, 1.85, mats.darkSteel, 0, 0.12, 0));
        for (let sx = -3.0; sx <= 3.0; sx += 2.0) {
            entryWbGroup.add(makeBox(0.68, 0.42, 1.50, mats.frameBlue, sx, 0.44, 0));
        }
        const entryWbBeam = new THREE.Group();
        entryWbBeam.add(makeBox(7.4, 0.22, 0.60, mats.safetyOrange, 0, 0.36, 0));
        entryWbGroup.add(entryWbBeam);
        // 左端受入コイル
        entryWbGroup.add(makeZRoll(0.76, 1.20, mats.coilSteel, -3.5, 1.05, 0, 24));
        tag(entryWbGroup, 'pltcm_entry_wb');
        root.add(entryWbGroup);
        const wbCarryCoil = makeDynamicCoil(-46.5, 1.15, 4.8);

        // 1-3. 自動バンドカッター (X = -44.0, Z = +4.8)
        const bandCutterGroup = new THREE.Group();
        bandCutterGroup.position.set(-44.0, 0, 4.8);
        bandCutterGroup.add(makeBox(0.24, 2.75, 0.24, mats.frameBlue, 0, 1.375, -1.15));
        bandCutterGroup.add(makeBox(0.24, 2.75, 0.24, mats.frameBlue, 0, 1.375, 1.15));
        bandCutterGroup.add(makeBox(0.45, 0.32, 2.60, mats.frameBlue, 0, 2.75, 0));
        const cutterHead = new THREE.Group();
        cutterHead.position.set(0, 2.35, 0);
        cutterHead.add(makeBox(0.55, 0.48, 0.65, mats.safetyOrange, 0, 0, 0));
        const cutterWheel = makeZRoll(0.18, 0.08, mats.brass, 0, -0.32, 0, 16);
        cutterHead.add(cutterWheel);
        bandCutterGroup.add(cutterHead);
        bandCutterGroup.add(makeBox(0.65, 0.65, 0.55, mats.darkSteel, 0.45, 0.325, 1.25)); // 切屑シュート
        tag(bandCutterGroup, 'pltcm_band_cutter');
        root.add(bandCutterGroup);

        // 1-4. スキッド＆トランスファーカー (X = -39.8, Z = +4.8 -> +2.6)
        const skidTransferGroup = new THREE.Group();
        // 定置スキッドサドル（WB終端）
        skidTransferGroup.add(makeBox(1.55, 0.55, 1.65, mats.frameTeal, -39.8, 0.275, 4.8));
        // 横行レール（Z=4.8 .. 1.8）
        skidTransferGroup.add(makeBox(0.12, 0.08, 3.8, mats.darkSteel, -40.4, 0.04, 3.3));
        skidTransferGroup.add(makeBox(0.12, 0.08, 3.8, mats.darkSteel, -39.2, 0.04, 3.3));
        const transferCar = new THREE.Group();
        transferCar.position.set(-39.8, 0.14, 4.8);
        transferCar.add(makeBox(1.40, 0.28, 1.45, mats.safetyYellow, 0, 0.14, 0));
        transferCar.add(makeBox(1.15, 0.24, 1.15, mats.frameBlue, 0, 0.36, 0));
        skidTransferGroup.add(transferCar);
        tag(skidTransferGroup, 'pltcm_skid_transfer');
        root.add(skidTransferGroup);
        const transferCoil = makeDynamicCoil(-39.8, 1.15, 4.8);

        // 1-5. 入側2台昇降式コイルカー (#1 上段X=-35.8用 / #2 下段X=-32.2用)
        const entryCarsRoot = new THREE.Group();
        // 各カー専用レール（Z = +2.8 .. 0.0）
        [-35.8, -32.2].forEach(function (cx) {
            entryCarsRoot.add(makeBox(0.10, 0.08, 3.4, mats.darkSteel, cx - 0.52, 0.04, 1.4));
            entryCarsRoot.add(makeBox(0.10, 0.08, 3.4, mats.darkSteel, cx + 0.52, 0.04, 1.4));
        });
        const car1 = buildElevatingCoilCar(-35.8, 2.6, 1.32);
        const car2 = buildElevatingCoilCar(-32.2, 2.6, 1.32);
        entryCarsRoot.add(car1.group, car2.group);
        tag(entryCarsRoot, 'pltcm_entry_cars');
        root.add(entryCarsRoot);
        const car1Coil = makeDynamicCoil(-35.8, 1.25, 2.6);
        const car2Coil = makeDynamicCoil(-32.2, 1.25, 2.6);

        // ============================================================
        // 2. 上下2段オフセットPOR(先端位置決め/ピラー/ピンチ)・露出プロセッサー・ギロチンシャー・合流後溶接機
        // ============================================================
        function buildPorAssembly(xPos, yPos, eqId) {
            const g = new THREE.Group();
            g.position.set(xPos, yPos, 0);
            // 駆動側ハウジング＆モーター
            g.add(makeBox(1.45, 1.55, 0.90, mats.frameBlue, 0, 0, -1.15));
            const mot = makeCoolingMotor(0.40, 0.92, mats.motorBody, mats.darkSteel);
            mot.position.set(0, 0, -2.05);
            g.add(mot);
            // 拡縮マンドレルドラム
            const drum = makeZRoll(0.28, 1.36, mats.chromeRoll, 0, 0, 0, 24);
            addMark(drum, 0.27, 0.69, mats.safetyOrange);
            g.add(drum);
            entryRolls.push({ mesh: drum, radius: 0.28 });

            // 先端支持アウトボード軸受サポート
            const tipSupport = new THREE.Group();
            tipSupport.position.set(0, 0, 1.05);
            tipSupport.add(makeBox(0.45, 1.15, 0.35, mats.darkSteel, 0, -0.35, 0));
            tipSupport.add(makeZRoll(0.16, 0.24, mats.chromeRoll, 0, 0, -0.15, 14));
            g.add(tipSupport);

            // スナバーロールアーム
            const snubber = new THREE.Group();
            snubber.position.set(-0.55, 0.85, 0);
            snubber.add(makeBox(0.75, 0.16, 1.40, mats.safetyOrange, 0.25, 0, 0));
            snubber.add(makeZRoll(0.14, 1.28, mats.chromeRoll, 0.55, -0.10, 0, 16));
            g.add(snubber);

            // 口出しピラー（スイング＋伸縮スクレーパ刃）
            const peelerArm = new THREE.Group();
            peelerArm.position.set(1.15, 0.88, 0);
            peelerArm.add(makeBox(0.95, 0.16, 1.25, mats.safetyYellow, -0.42, 0, 0));
            const peelerBlade = makeBox(0.45, 0.08, 1.20, mats.chromeRoll, -0.95, -0.06, 0);
            peelerArm.add(peelerBlade);
            g.add(peelerArm);

            // 上下油圧ピンチロール（出口側 X=+1.35）
            g.add(makeBox(0.55, 1.15, 1.65, mats.frameTeal, 1.45, 0.25, 0));
            const pinchU = makeZRoll(0.13, 1.38, mats.chromeRoll, 1.45, 0.68, 0, 16);
            const pinchL = makeZRoll(0.13, 1.38, mats.chromeRoll, 1.45, 0.28, 0, 16);
            g.add(pinchU, pinchL);
            entryRolls.push({ mesh: pinchU, radius: 0.13, inverted: true }, { mesh: pinchL, radius: 0.13 });

            tag(g, eqId);
            root.add(g);
            return {
                drum: drum,
                setPeeler: function (p) {
                    const c = Math.max(0, Math.min(1, p));
                    peelerArm.rotation.z = c * 0.42;
                    peelerBlade.position.x = -0.75 - c * 0.35;
                },
                setPinch: function (p) {
                    const c = Math.max(0, Math.min(1, p));
                    pinchU.position.y = 0.68 - c * 0.16;
                }
            };
        }

        // 上段 POR1 は下段 POR2 より手前（上流 X=-35.8）にオフセット配置
        const por1Ctrl = buildPorAssembly(-35.8, 3.40, 'pltcm_por1');
        const por2Ctrl = buildPorAssembly(-32.2, 1.25, 'pltcm_por2');
        const por1Coil = makeDynamicCoil(-35.8, 3.40, 0);
        const por2Coil = makeDynamicCoil(-32.2, 1.25, 0);

        // 露出ロール式プロセッサー（ベンディング＋5本レベラー）
        function buildExposedProcessor(xPos, yPass, eqId) {
            const g = new THREE.Group();
            g.position.set(xPos, yPass, 0);
            [-0.86, 0.86].forEach(function (fz) {
                g.add(makeBox(2.05, 1.35, 0.14, mats.frameTeal, 0, 0, fz));
            });
            g.add(makeBox(2.15, 0.16, 1.88, mats.darkSteel, 0, -0.68, 0));
            // ベンディング大径ロール + 5本千鳥レベラーロール
            const bendR = makeZRoll(0.18, 1.40, mats.workRoll, -0.72, -0.18, 0, 18);
            g.add(bendR);
            entryRolls.push({ mesh: bendR, radius: 0.18 });
            for (let i = 0; i < 5; i++) {
                const rx = -0.35 + i * 0.28;
                const ry = (i % 2 === 0) ? 0.13 : -0.13;
                const lr = makeZRoll(0.095, 1.40, mats.chromeRoll, rx, ry, 0, 14);
                g.add(lr);
                entryRolls.push({ mesh: lr, radius: 0.095, inverted: ry > 0 });
            }
            tag(g, eqId);
            root.add(g);
        }
        buildExposedProcessor(-32.5, 3.60, 'pltcm_proc1');
        buildExposedProcessor(-29.2, 1.35, 'pltcm_proc2');

        // ギロチンシャー（左右コラム＋上部油圧シリンダー＋斜めレーキ角上刃）
        function buildGuillotineShear(xPos, yPass, eqId) {
            const g = new THREE.Group();
            g.position.set(xPos, yPass, 0);
            [-0.92, 0.92].forEach(function (fz) {
                g.add(makeBox(0.68, 2.25, 0.24, mats.housingSolid, 0, 0.25, fz));
            });
            g.add(makeBox(0.75, 0.38, 2.08, mats.housingSolid, 0, 1.32, 0));
            g.add(makeBox(0.75, 0.42, 1.88, mats.darkSteel, 0, -0.62, 0));
            // 左右油圧シリンダー
            [-0.55, 0.55].forEach(function (cz) {
                const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 14), mats.safetyOrange);
                sc.position.set(0, 1.72, cz);
                g.add(sc);
            });
            // 固定下刃
            g.add(makeBox(0.22, 0.16, 1.48, mats.darkSteel, 0, -0.14, 0));
            // 可動ギロチン上刃ホルダー（レーキ角付）
            const bladeGroup = new THREE.Group();
            bladeGroup.position.set(0, 0.48, 0);
            bladeGroup.add(makeBox(0.24, 0.28, 1.56, mats.safetyOrange, 0, 0.14, 0));
            const rakeKnife = makeBox(0.14, 0.18, 1.48, mats.chromeRoll, 0, -0.05, 0);
            rakeKnife.rotation.x = 0.06;
            bladeGroup.add(rakeKnife);
            g.add(bladeGroup);

            tag(g, eqId);
            root.add(g);
            return {
                setCut: function (cutNorm) {
                    bladeGroup.position.y = 0.48 - Math.max(0, Math.min(1, cutNorm)) * 0.44;
                }
            };
        }
        const shear1 = buildGuillotineShear(-29.8, 3.60, 'pltcm_shear1');
        const shear2 = buildGuillotineShear(-27.0, 1.35, 'pltcm_shear2');

        // 合流点デフレクターロール（上段下降 / 下段上昇 → 溶接機 Y=2.20へ合流）
        root.add(makeZRoll(0.22, 1.42, mats.chromeRoll, -27.2, 3.40, 0, 18));
        root.add(makeZRoll(0.22, 1.42, mats.chromeRoll, -25.8, 2.25, 0, 18));
        root.add(makeZRoll(0.22, 1.42, mats.chromeRoll, -25.8, 1.40, 0, 18));

        // 2-4. 合流後方 溶接機 (X = -24.2, Y = 2.20)
        const welderGroup = new THREE.Group();
        welderGroup.position.set(-24.2, 0, 0);
        // 門形クランプコラム左右
        [-1.08, 1.08].forEach(function (fz) {
            welderGroup.add(makeBox(1.85, 3.65, 0.32, mats.housingSolid, 0, 1.825, fz));
        });
        welderGroup.add(makeBox(1.95, 0.45, 2.50, mats.housingSolid, 0, 3.65, 0));
        // 上下クランプ＆走行レーザー/フラッシュヘッド
        welderGroup.add(makeBox(1.35, 0.38, 1.65, mats.frameBlue, 0, 2.68, 0));
        welderGroup.add(makeBox(1.35, 0.42, 1.65, mats.frameBlue, 0, 1.72, 0));
        welderGroup.add(makeBox(0.55, 0.55, 0.85, mats.safetyOrange, 0, 3.10, 0.25)); // 走行溶接ヘッド
        // 溶接トランス＆銅バスバー
        welderGroup.add(makeBox(1.10, 1.35, 0.75, mats.safetyYellow, 0, 0.85, -1.65));
        welderGroup.add(makeBox(0.25, 0.95, 0.55, mats.brass, 0, 1.75, -1.35));
        const welderSpark = makeBox(0.45, 0.35, 1.40, mats.ledAmber, 0, 2.24, 0);
        welderSpark.visible = false;
        welderGroup.add(welderSpark);
        tag(welderGroup, 'pltcm_welder');
        root.add(welderGroup);
        addContactShadow(root, mats, -24.2, 0, 0, 2.6, 3.0);

        // ============================================================
        // 3. ブライドル(#1-#6)・4/2/4地下ルーパー・2Fテンションレベラー・2F酸洗/ヒューム・2Fノッチャー/トリマー
        // ============================================================
        // #1 ブライドル（溶接機出側 X = -22.2, Y = 2.20）
        buildBridleUnit(-22.2, 2.20, 'pltcm_bridle1');

        // 4ストランド / 2ストランド対応 地下横ルーパービルダー
        function buildMultiStrandLooper(xStart, xEnd, yBottom, yTop, strands, eqId) {
            const g = new THREE.Group();
            const len = xEnd - xStart;
            const midX = (xStart + xEnd) * 0.5;
            // 地下ガイドレール
            g.add(makeBox(len, 0.16, 0.16, mats.darkSteel, midX, yBottom - 0.38, 0.92));
            g.add(makeBox(len, 0.16, 0.16, mats.darkSteel, midX, yBottom - 0.38, -0.92));

            const halfN = strands / 2; // 4ストランドなら2対, 2ストランドなら1対
            const stepY = (yTop - yBottom) / Math.max(1, strands - 1);

            // 出口側固定折返しロール
            for (let k = 0; k < halfN; k++) {
                const ry = yTop - (k * 2 + 0.5) * stepY;
                const fr = makeZRoll(0.24, 1.44, mats.chromeRoll, xEnd - 0.35, ry, 0, 18);
                g.add(fr);
                processRolls.push({ mesh: fr, radius: 0.24 });
            }

            // 可動ルーパーカー（複数段ロール保持）
            const car = new THREE.Group();
            car.position.set(xStart + 1.0, yBottom - 0.28, 0);
            car.add(makeBox(1.15, 0.28, 1.98, mats.safetyYellow, 0, 0, 0));
            car.add(makeBox(0.95, yTop - yBottom + 0.45, 0.14, mats.frameBlue, 0, (yTop - yBottom) * 0.5 + 0.2, 0.92));
            car.add(makeBox(0.95, yTop - yBottom + 0.45, 0.14, mats.frameBlue, 0, (yTop - yBottom) * 0.5 + 0.2, -0.92));
            for (let k = 0; k < halfN; k++) {
                const crY = (yTop - yBottom) - (k * 2 + 1) * stepY + 0.28;
                const cr = makeZRoll(0.22, 1.44, mats.chromeRoll, 0, crY, 0, 18);
                car.add(cr);
                processRolls.push({ mesh: cr, radius: 0.22 });
            }
            g.add(car);

            // ストランド帯鋼（4本または2本）
            const strandMeshes = [];
            for (let s = 0; s < strands; s++) {
                const sy = yTop - s * stepY;
                const sm = makeBox(1, 0.024, 1.24, mats.stripSteel, midX, sy, 0);
                g.add(sm);
                strandMeshes.push(sm);
            }

            tag(g, eqId);
            root.add(g);

            return {
                setPos: function (posNorm) {
                    const p = Math.max(0, Math.min(1, posNorm));
                    const curX = (xEnd - 1.35) - p * (len - 2.35);
                    car.position.x = curX;
                    const span = Math.max(0.45, (xEnd - 0.35) - curX);
                    const cx = (curX + (xEnd - 0.35)) * 0.5;
                    for (let s = 0; s < strandMeshes.length; s++) {
                        strandMeshes[s].scale.x = span;
                        strandMeshes[s].position.x = cx;
                    }
                },
                setWidthScale: function (zScale) {
                    for (let s = 0; s < strandMeshes.length; s++) {
                        strandMeshes[s].scale.z = zScale;
                    }
                }
            };
        }

        // 入側横ルーパー（B1F地下 4ストランド） X = -21.0 .. -11.4
        const looperEntry = buildMultiStrandLooper(-21.0, -11.4, -3.35, -0.85, 4, 'pltcm_looper_entry');
        // 地下出口 → 2Fへ垂直立上りデフロール
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, -11.1, -0.85, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, -11.1, 4.55, 0, 18));

        // 2F #2 ブライドル (X = -10.0, Y = 4.55)
        buildBridleUnit(-10.0, 4.55, 'pltcm_bridle2');

        // 2F テンションレベラー（小径ワーク/バックアップ露出フレーム） X = -8.2, Y = 4.55
        const tlGroup = new THREE.Group();
        tlGroup.position.set(-8.2, 4.55, 0);
        [-0.86, 0.86].forEach(function (fz) {
            tlGroup.add(makeBox(2.25, 1.45, 0.14, mats.frameBlue, 0, 0, fz));
        });
        tlGroup.add(makeBox(2.35, 0.16, 1.88, mats.darkSteel, 0, -0.70, 0));
        tlGroup.add(makeBox(2.35, 0.22, 1.88, mats.housingSolid, 0, 0.80, 0));
        for (let i = -2; i <= 2; i++) {
            const rx = i * 0.38;
            const wr = makeZRoll(0.08, 1.42, mats.chromeRoll, rx, (i % 2 === 0 ? 0.10 : -0.10), 0, 14);
            const br = makeZRoll(0.16, 1.42, mats.bubRoll, rx, (i % 2 === 0 ? 0.36 : -0.36), 0, 16);
            tlGroup.add(wr, br);
            processRolls.push({ mesh: wr, radius: 0.08 });
        }
        tag(tlGroup, 'pltcm_tension_leveler');
        root.add(tlGroup);

        // 2F #3 ブライドル (X = -6.4, Y = 4.55)
        buildBridleUnit(-6.4, 4.55, 'pltcm_bridle3');

        // 2F 酸洗タンク群＆出側熱風ドライヤー (X = -4.8 .. +4.6, Y = 4.55)
        const picklingGroup = new THREE.Group();
        [-3.6, -0.5, 2.6].forEach(function (tx) {
            // 槽本体（2F床Y=3.85上に載る）
            picklingGroup.add(makeBox(2.75, 1.15, 2.05, mats.frameTeal, tx, 4.45, 0));
            // 曲線/アーチ蓋構造
            picklingGroup.add(makeBox(2.80, 0.18, 2.10, mats.darkSteel, tx, 5.12, 0));
            picklingGroup.add(makeBox(2.20, 0.22, 1.65, mats.housingSolid, tx, 5.30, 0));
            // 槽間絞り(スクイーズ)ロール対
            const sqU = makeZRoll(0.14, 1.42, mats.chromeRoll, tx + 1.52, 4.72, 0, 16);
            const sqL = makeZRoll(0.14, 1.42, mats.chromeRoll, tx + 1.52, 4.42, 0, 16);
            picklingGroup.add(sqU, sqL);
            // サイド循環バルブヘッダー
            const pv = makeValveAssembly(0.85, mats.pipeCoolantDrain, mats.safetyOrange);
            pv.position.set(tx, 4.35, 1.25);
            picklingGroup.add(pv);
        });
        // 出側熱風ドライヤー (X = +4.4, Y = 4.55)
        picklingGroup.add(makeBox(1.35, 1.55, 1.95, mats.safetyOrange, 4.4, 4.65, 0));
        picklingGroup.add(makeBox(0.95, 0.35, 1.55, mats.darkSteel, 4.4, 5.55, 0));
        tag(picklingGroup, 'pltcm_pickling');
        root.add(picklingGroup);

        // 酸洗・ドライヤー上部 蒸気＋酸洗ヒュームファン
        const picklingSteam = buildSteamEmitter(1.5, 4.8, 5.45, 0, 9);
        const picklingFumeFan = buildFumeFanUnit(3.4, 6.25, 0, 4.6, 'pltcm_pickling_fume');

        // 2F #4 ブライドル (X = +5.9, Y = 4.55) → B1F中間ルーパーへ下降
        buildBridleUnit(5.9, 4.55, 'pltcm_bridle4');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 6.7, 4.55, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 6.7, -1.0, 0, 18));

        // 中間横ルーパー（B1F地下 2ストランド） X = +6.9 .. +11.6
        const looperMid = buildMultiStrandLooper(6.9, 11.6, -2.55, -1.00, 2, 'pltcm_looper_mid');
        // 地下出口 → 2Fトリマーステージへ上昇
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 11.8, -1.00, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 11.8, 4.55, 0, 18));

        // 2F #5 ブライドル (ノッチャー入側 X = +12.7, Y = 4.55)
        buildBridleUnit(12.7, 4.55, 'pltcm_bridle5');

        // 2F ノッチャー（C型油圧プレス＋パンチダイス＋幅スライド） X = +14.2, Y = 4.55
        const notcherGroup = new THREE.Group();
        notcherGroup.position.set(14.2, 4.55, 0);
        notcherGroup.add(makeBox(1.15, 0.20, 2.05, mats.darkSteel, 0, -0.68, 0));
        [-0.78, 0.78].forEach(function (nz) {
            // C型プレスフレーム + パンチ油圧シリンダー
            notcherGroup.add(makeBox(0.82, 1.25, 0.34, mats.frameBlue, 0, 0, nz));
            const nc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.45, 14), mats.safetyOrange);
            nc.position.set(0, 0.72, nz * 0.85);
            notcherGroup.add(nc);
            notcherGroup.add(makeBox(0.22, 0.24, 0.28, mats.chromeRoll, 0, 0.14, nz * 0.72)); // パンチダイス
        });
        notcherGroup.add(makeZRoll(0.10, 1.40, mats.chromeRoll, -0.45, -0.10, 0, 14));
        notcherGroup.add(makeZRoll(0.10, 1.40, mats.chromeRoll, 0.45, -0.10, 0, 14));
        tag(notcherGroup, 'pltcm_notcher');
        root.add(notcherGroup);

        // 2F サイドトリマー＆スクラップチョッパー（左右アーバー＋上下丸刃＋チョッパー） X = +16.0, Y = 4.55
        const trimGroup = new THREE.Group();
        trimGroup.position.set(16.0, 4.55, 0);
        trimGroup.add(makeBox(1.45, 0.22, 2.15, mats.darkSteel, 0, -0.68, 0));
        // 幅調整クロススクリュー＆ハンドル
        trimGroup.add(makeCylinderBetween([0, 0.58, -1.05], [0, 0.58, 1.05], 0.06, mats.chromeRoll, 12));
        [-0.64, 0.64].forEach(function (tz) {
            // 左右スライドアーバーハウジング
            trimGroup.add(makeBox(0.95, 1.05, 0.28, mats.frameBlue, 0, 0, tz + (tz > 0 ? 0.22 : -0.22)));
            // 上下噛み合い円盤丸刃カッター
            const bladeU = makeZRoll(0.20, 0.06, mats.brass, 0, 0.16, tz, 22);
            const bladeL = makeZRoll(0.20, 0.06, mats.brass, 0, -0.16, tz, 22);
            addMark(bladeU, 0.19, 0.04, mats.safetyOrange);
            trimGroup.add(bladeU, bladeL);
            processRolls.push({ mesh: bladeU, radius: 0.20, inverted: true }, { mesh: bladeL, radius: 0.20 });
            // 耳屑ガイドシュート＆回転スクラップチョッパー
            trimGroup.add(makeBox(0.45, 0.72, 0.28, mats.safetyYellow, 0.25, -0.58, tz * 1.15));
            const chopper = makeZRoll(0.16, 0.34, mats.safetyOrange, 0.25, -0.95, tz * 1.15, 14);
            trimGroup.add(chopper);
            processRolls.push({ mesh: chopper, radius: 0.16 });
        });
        tag(trimGroup, 'pltcm_trimmer');
        root.add(trimGroup);

        // 2F #6 ブライドル (トリマー出側 X = +17.6, Y = 4.55) → B1F出側ルーパーへ下降
        buildBridleUnit(17.6, 4.55, 'pltcm_bridle6');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 18.4, 4.55, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 18.4, -0.85, 0, 18));

        // 出側横ルーパー（TCM前・B1F地下 4ストランド） X = +18.6 .. +26.8
        const looperPreTcm = buildMultiStrandLooper(18.6, 26.8, -3.35, -0.85, 4, 'pltcm_looper_pre_tcm');
        // 地下から1F TCM入側（Y=1.65）へ上昇
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 27.0, -0.85, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 27.0, 1.65, 0, 18));

        // ============================================================
        // 異板幅/異板厚表現用ストリップ群 (上流側・2F酸洗・TCM前・出側)
        // ============================================================
        const stripLane1 = makeBox(8.6, 0.032, 1.24, mats.stripSteel, -31.5, 3.60, 0);
        const stripLane2 = makeBox(6.8, 0.032, 1.24, mats.stripSteel, -28.8, 1.35, 0);
        const stripWeldOut = makeBox(2.8, 0.032, 1.24, mats.stripSteel, -23.0, 2.20, 0);
        const strip2FPickle = makeBox(16.6, 0.032, 1.24, mats.stripSteel, -2.0, 4.55, 0);
        const strip2FTrim = makeBox(6.4, 0.030, 1.24, mats.stripSteel, 15.1, 4.55, 0);
        root.add(stripLane1, stripLane2, stripWeldOut, strip2FPickle, strip2FTrim);

        ctx.buildBridleUnit = buildBridleUnit;
        ctx.buildElevatingCoilCar = buildElevatingCoilCar;

        return {
            entryBridge: entryBridge,
            entryHoist: entryHoist,
            entryCraneCoil: entryCraneCoil,
            entryWbBeam: entryWbBeam,
            wbCarryCoil: wbCarryCoil,
            cutterHead: cutterHead,
            cutterWheel: cutterWheel,
            transferCar: transferCar,
            transferCoil: transferCoil,
            car1: car1,
            car2: car2,
            car1Coil: car1Coil,
            car2Coil: car2Coil,
            por1Ctrl: por1Ctrl,
            por2Ctrl: por2Ctrl,
            por1Coil: por1Coil,
            por2Coil: por2Coil,
            shear1: shear1,
            shear2: shear2,
            welderSpark: welderSpark,
            looperEntry: looperEntry,
            looperMid: looperMid,
            looperPreTcm: looperPreTcm,
            picklingSteam: picklingSteam,
            picklingFumeFan: picklingFumeFan,
            stripsEntryAnd2F: {
                stripLane1: stripLane1,
                stripLane2: stripLane2,
                stripWeldOut: stripWeldOut,
                strip2FPickle: strip2FPickle,
                strip2FTrim: strip2FTrim
            }
        };
    }

    global.ZRM.buildPltcmEntryAndPickling = buildPltcmEntryAndPickling;
})(window);
