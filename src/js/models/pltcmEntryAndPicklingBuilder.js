/**
 * PLTCM 入側・地下ルーパー・2F酸洗・トリマー 精密CAD 3Dビルダー
 * ・ZRM同等ディテール（トラス・階段手すり・ローカル操作盤・ピローブロック・配管・接地影）
 * ・溶接機前後3.2m離隔＆動的U字入出ループピット
 * ・全ライン／全ルーパー（4/2/4ストランド折返し・昇降垂直・傾斜合流）途切れゼロ連続帯鋼
 * ・入側運転室(Z=+7.8)＋2Fトリマー運転室(Z=+6.8)
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmEntryAndPickling(root, mats, ctx) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeCylinderBetween = global.ZRM.makeCylinderBetween;
        const makeIBeam = global.ZRM.makeIBeam;
        const makeBoltedFlange = global.ZRM.makeBoltedFlange;
        const makePillowBlock = global.ZRM.makePillowBlock;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
        const makeValveAssembly = global.ZRM.makeValveAssembly;
        const makePressureGauge = global.ZRM.makePressureGauge;
        const addContactShadow = global.ZRM.addContactShadow;
        const addMark = global.ZRM.addRollRotationMark;
        const tag = global.ZRM.tagEquipment;

        const floor1Meshes = ctx.floor1Meshes;
        const entryRolls = ctx.entryRolls;
        const processRolls = ctx.processRolls;
        const dynamicWidthStrips = []; // { mesh, baseThick, isBoxOrMesh }

        // ------------------------------------------------------------
        // 共通CADヘルパー：2点間連続帯鋼セグメント（隙間ゼロ接続用）
        // ------------------------------------------------------------
        function makeContinuousSegment(x1, y1, x2, y2, thick, width, zPos) {
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.max(0.05, Math.hypot(dx, dy));
            const cx = (x1 + x2) * 0.5;
            const cy = (y1 + y2) * 0.5;
            const m = makeBox(len, thick || 0.032, width || 1.24, mats.stripSteel, cx, cy, zPos || 0);
            m.rotation.z = Math.atan2(dy, dx);
            root.add(m);
            dynamicWidthStrips.push(m);
            return m;
        }
        ctx.makeContinuousSegment = makeContinuousSegment;

        // ------------------------------------------------------------
        // 共通CADヘルパー：動的U字ループ帯鋼（溶接前入出ループ用）
        // ------------------------------------------------------------
        function makeDynamicULoop(xStart, xEnd, yPass, segCount) {
            const g = new THREE.Group();
            const count = segCount || 12;
            const segs = [];
            const dx = (xEnd - xStart) / count;
            for (let i = 0; i < count; i++) {
                const s = makeBox(dx * 1.12, 0.032, 1.24, mats.stripSteel, xStart + (i + 0.5) * dx, yPass, 0);
                g.add(s);
                segs.push(s);
                dynamicWidthStrips.push(s);
            }
            root.add(g);
            return {
                group: g,
                setDepth: function (depthNorm, wScale, tScale) {
                    const d = Math.max(0, Math.min(1, isFinite(depthNorm) ? depthNorm : 0)) * 2.15;
                    const ws = wScale || 1;
                    const ts = tScale || 1;
                    for (let i = 0; i < count; i++) {
                        const t0 = i / count;
                        const t1 = (i + 1) / count;
                        // ★上方向へアーチ状に立ち上がる溶接前後上方ループ
                        const y0 = yPass + d * Math.sin(t0 * Math.PI);
                        const y1 = yPass + d * Math.sin(t1 * Math.PI);
                        const x0 = xStart + t0 * (xEnd - xStart);
                        const x1 = xStart + t1 * (xEnd - xStart);
                        const segLen = Math.hypot(x1 - x0, y1 - y0);
                        segs[i].position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0);
                        segs[i].rotation.z = Math.atan2(y1 - y0, x1 - x0);
                        segs[i].scale.set((segLen / (dx * 1.12)) * 1.03, ts, ws);
                    }
                }
            };
        }

        // ------------------------------------------------------------
        // 共通CADヘルパー：現場ローカル操作盤（HMIペデスタル）
        // ------------------------------------------------------------
        function addLocalHmiStand(x, yBase, z) {
            const g = new THREE.Group();
            g.position.set(x, yBase, z);
            g.add(makeBox(0.14, 1.15, 0.14, mats.darkSteel, 0, 0.575, 0));
            const head = makeBox(0.55, 0.42, 0.28, mats.panelCabinet, 0, 1.25, 0);
            head.rotation.x = -0.35;
            g.add(head);
            const scr = makeBox(0.42, 0.28, 0.04, mats.ledGreen, 0, 1.28, 0.14);
            scr.rotation.x = -0.35;
            g.add(scr);
            root.add(g);
        }
        ctx.addLocalHmiStand = addLocalHmiStand;

        // ------------------------------------------------------------
        // 共通CADヘルパー：高架階段・ガラス張り運転室ビルダー（3箇所共用）
        // ------------------------------------------------------------
        function buildOperatorPulpit(x, yDeck, z, w, d, viewDirZ, eqId) {
            const g = new THREE.Group();
            g.position.set(x, 0, z);
            const hw = w * 0.5 - 0.35;
            const hd = d * 0.5 - 0.35;
            [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(function (pt) {
                g.add(makeIBeam(yDeck, 0.24, 0.22, 0.03, 0.02, mats.frameBlue, 'y').translateX(pt[0]).translateY(yDeck * 0.5).translateZ(pt[1]));
            });
            // 斜め筋交いブレース
            g.add(makeCylinderBetween([-hw, 0.3, hd], [hw, yDeck - 0.2, hd], 0.045, mats.frameBlue, 8));
            // キャビン床・腰壁・屋根・柱
            g.add(makeBox(w, 0.22, d, mats.darkSteel, 0, yDeck, 0));
            g.add(makeBox(w, 0.92, 0.24, mats.frameTeal, 0, yDeck + 0.55, (d * 0.5 - 0.12) * -viewDirZ));
            g.add(makeBox(w, 0.92, 0.24, mats.frameTeal, 0, yDeck + 0.55, (d * 0.5 - 0.12) * viewDirZ));
            g.add(makeBox(0.24, 2.35, d, mats.frameTeal, -w * 0.5 + 0.12, yDeck + 1.25, 0));
            g.add(makeBox(0.24, 2.35, d, mats.frameTeal, w * 0.5 - 0.12, yDeck + 1.25, 0));
            g.add(makeBox(w + 0.3, 0.26, d + 0.3, mats.darkSteel, 0, yDeck + 2.55, 0));
            // ガラス窓（ライン向き側 Z = viewDirZ * d*0.5）
            const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.26, depthWrite: false, roughness: 0.12 });
            g.add(makeBox(w - 0.5, 1.48, 0.05, glassMat, 0, yDeck + 1.70, (d * 0.5 - 0.10) * viewDirZ));
            // 内部コンソール＋マルチ監視画面
            g.add(makeBox(w * 0.72, 0.82, 0.68, mats.panelCabinet, 0, yDeck + 0.52, (d * 0.25) * viewDirZ));
            for (let m = -1; m <= 1; m++) {
                g.add(makeBox(0.55, 0.34, 0.06, mats.ledGreen, m * 0.78, yDeck + 1.15, (d * 0.25) * viewDirZ));
            }
            // アクセス階段
            for (let s = 1; s <= 6; s++) {
                const sy = (yDeck / 6) * s - 0.2;
                const sx = -w * 0.5 - 0.6 - (6 - s) * 0.32;
                g.add(makeBox(0.32, 0.08, 0.75, mats.darkSteel, sx, sy, 0));
            }
            tag(g, eqId);
            root.add(g);
            addContactShadow(root, mats, x, 0, z, w * 1.1, d * 1.1);
            return g;
        }
        ctx.buildOperatorPulpit = buildOperatorPulpit;

        // ------------------------------------------------------------
        // 共通CADヘルパー：ブライドルロール（3ロールS字千鳥・S字板巻き付け連続再現）
        // ------------------------------------------------------------
        const bridleStripParts = [];
        function buildBridleUnit(x, y, eqId) {
            const g = new THREE.Group();
            g.position.set(x, y, 0);
            [-0.88, 0.88].forEach(function (fz) {
                g.add(makeBox(1.55, 1.50, 0.16, mats.industrialGreenSteel, 0, -0.05, fz));
                g.add(makeBox(1.65, 0.12, 0.24, mats.darkSteel, 0, -0.76, fz));
            });
            g.add(makeBox(1.68, 0.16, 1.98, mats.darkSteel, 0, -0.80, 0));
            const coords = [[-0.42, 0.28], [0.00, -0.26], [0.42, 0.28]];
            coords.forEach(function (c, idx) {
                const r = makeZRoll(0.20, 1.44, mats.chromeRoll, c[0], c[1], 0, 22);
                addMark(r, 0.19, 0.73, mats.safetyOrange);
                const pbF = makePillowBlock(0.10, mats.darkSteel, mats.brass);
                pbF.position.set(c[0], c[1], 0.88);
                const fl = makeBoltedFlange(0.18, 0.06, 6, mats.darkSteel, mats.chromeRoll);
                fl.position.set(c[0], c[1], 0.96);
                g.add(r, pbF, fl);
                processRolls.push({ mesh: r, radius: 0.20, inverted: idx === 1 });
                if (idx !== 1) {
                    const m = makeCoolingMotor(0.22, 0.58, mats.motorBody, mats.darkSteel);
                    m.position.set(c[0], c[1], -1.28);
                    g.add(m);
                }
            });

            // ★ブライドルS字板巻き付け（入側→ロールA外周上→斜めS字下り→ロールB外周下→斜めS字上り→ロールC外周上→出側）
            function addWrapSeg(x1, y1, x2, y2) {
                const dx = x2 - x1; const dy = y2 - y1;
                const len = Math.max(0.05, Math.hypot(dx, dy));
                const sm = makeBox(len, 0.028, 1.24, mats.stripSteel, (x1 + x2) * 0.5, (y1 + y2) * 0.5, 0);
                sm.rotation.z = Math.atan2(dy, dx);
                g.add(sm);
                bridleStripParts.push(sm);
                dynamicWidthStrips.push(sm);
            }
            // ロール半径 r=0.20 に対して外周 (+0.215 / -0.215) をS字で結ぶ
            addWrapSeg(-0.85, 0.00, -0.62, 0.36);   // 入口→ロールA左側昇り
            addWrapSeg(-0.62, 0.36, -0.32, 0.49);   // ロールA上面巻き付き
            addWrapSeg(-0.32, 0.49, -0.10, -0.45);  // ロールA→ロールBへS字斜め下降
            addWrapSeg(-0.10, -0.45, 0.10, -0.45);  // ロールB下面巻き付き
            addWrapSeg(0.10, -0.45, 0.32, 0.49);    // ロールB→ロールCへS字斜め上昇
            addWrapSeg(0.32, 0.49, 0.62, 0.36);     // ロールC上面巻き付き
            addWrapSeg(0.62, 0.36, 0.85, 0.00);     // ロールC→出口へ降り

            tag(g, eqId);
            root.add(g);
            return g;
        }
        ctx.buildBridleUnit = buildBridleUnit;
        ctx.bridleStripParts = bridleStripParts;

        // ------------------------------------------------------------
        // 共通CADヘルパー：昇降式シザー型コイルカー
        // ------------------------------------------------------------
        function buildElevatingCoilCar(xPos, zInit, saddleWidth) {
            const g = new THREE.Group();
            g.position.set(xPos, 0.08, zInit);
            g.add(makeBox(1.50, 0.22, 1.60, mats.safetyYellow, 0, 0.12, 0));
            [-0.56, 0.56].forEach(function (wx) {
                [-0.68, 0.68].forEach(function (wz) {
                    g.add(makeZRoll(0.12, 0.16, mats.darkSteel, wx, 0.04, wz, 16));
                });
            });
            const scissorL = makeBox(0.16, 1.0, 0.24, mats.frameBlue, -0.36, 0.65, 0);
            const scissorR = makeBox(0.16, 1.0, 0.24, mats.frameBlue, 0.36, 0.65, 0);
            const hydCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.0, 14), mats.safetyOrange);
            hydCyl.position.set(0, 0.65, 0);
            g.add(scissorL, scissorR, hydCyl);

            const saddleGroup = new THREE.Group();
            saddleGroup.position.set(0, 0.38, 0);
            saddleGroup.add(makeBox(1.30, 0.20, saddleWidth || 1.34, mats.frameBlue, 0, 0, 0));
            saddleGroup.add(makeBox(0.34, 0.24, 1.22, mats.darkSteel, -0.40, 0.16, 0));
            saddleGroup.add(makeBox(0.34, 0.24, 1.22, mats.darkSteel, 0.40, 0.16, 0));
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
        ctx.buildElevatingCoilCar = buildElevatingCoilCar;

        // ------------------------------------------------------------
        // 共通CADヘルパー：蒸気・ヒュームファン
        // ------------------------------------------------------------
        function buildSteamEmitter(xStart, xEnd, yBase, zPos, count) {
            const group = new THREE.Group();
            const puffs = [];
            const geo = new THREE.SphereGeometry(0.45, 10, 8);
            const mat = new THREE.MeshStandardMaterial({
                color: 0xe2e8f0, roughness: 0.95, metalness: 0.0,
                transparent: true, opacity: 0.38, depthWrite: false
            });
            for (let i = 0; i < count; i++) {
                const m = new THREE.Mesh(geo, mat);
                const px = xStart + (xEnd - xStart) * ((i * 0.37) % 1);
                const pz = zPos + ((i % 3) - 1) * 0.35;
                m.position.set(px, yBase, pz);
                group.add(m);
                puffs.push({ mesh: m, phase: i / count });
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
            g.add(makeBox(hoodWidth, 0.42, 2.6, mats.exhaustDuct, xCenter, yHood, zPos));
            g.add(makeCylinderBetween([xCenter, yHood + 0.2, zPos], [xCenter, yHood + 1.45, zPos], 0.32, mats.exhaustDuct, 16));
            const fanY = yHood + 1.65;
            g.add(makeZRoll(0.64, 0.54, mats.frameTeal, xCenter, fanY, zPos, 22));
            const impeller = new THREE.Group();
            impeller.position.set(xCenter, fanY, zPos + 0.32);
            for (let b = 0; b < 6; b++) {
                const blade = makeBox(0.86, 0.10, 0.06, mats.safetyOrange, 0, 0, 0);
                blade.rotation.z = (b / 6) * Math.PI;
                impeller.add(blade);
            }
            g.add(impeller);
            const fanMotor = makeCoolingMotor(0.24, 0.58, mats.motorBody, mats.darkSteel);
            fanMotor.position.set(xCenter, fanY, zPos - 0.68);
            g.add(fanMotor);
            g.add(makeCylinderBetween([xCenter, fanY + 0.4, zPos], [xCenter, fanY + 2.3, zPos], 0.26, mats.exhaustDuct, 14));
            tag(g, eqId);
            root.add(g);
            return {
                group: g,
                rotate: function (dt, active) { if (active) impeller.rotation.z += dt * 14.0; }
            };
        }
        ctx.buildFumeFanUnit = buildFumeFanUnit;

        // ============================================================
        // 0. PLTCM 建屋（122m × 32m）・B1Fピット・1F床・2F高架・トラス天井
        // ============================================================
        const b1FloorMat = new THREE.MeshStandardMaterial({
            map: mats.floorTex.map, color: 0x475569, roughness: 0.90, metalness: 0.12
        });
        root.add(makeBox(122, 0.25, 32, b1FloorMat, 4.0, -4.25, 0));
        // ピット側壁（X = -32 .. +42, 溶接ループピット〜出側ルーパーまで）
        root.add(makeBox(74, 4.1, 0.25, mats.darkSteel, 5.0, -2.1, -1.65));
        root.add(makeBox(74, 4.1, 0.25, mats.darkSteel, 5.0, -2.1, 1.65));

        const floor1Mat = (mats.epoxyFloorMat && mats.epoxyFloorMat.clone) ? mats.epoxyFloorMat.clone() : new THREE.MeshStandardMaterial({
            map: mats.floorTex.map, roughnessMap: mats.floorTex.roughnessMap,
            color: 0x7c8791, metalness: 0.22, roughness: 0.24
        });
        function addFloor1Slab(w, d, x, z) {
            const m = makeBox(w, 0.22, d, floor1Mat, x, -0.11, z);
            m.receiveShadow = true;
            root.add(m);
            floor1Meshes.push(m);
        }
        // 入側ソリッド1F (X = -57 .. -31.5)
        addFloor1Slab(25.5, 32, -44.25, 0);
        // ライン背面1F (Z = -16 .. -1.65, X = -31.5 .. +43.0)
        addFloor1Slab(74.5, 14.35, 5.75, -8.82);
        // ライン前面1F (Z = +1.65 .. +16.0, クーラントピット X=31.0..42.5, Z=1.65..6.0 開口回避)
        addFloor1Slab(62.5, 14.35, -0.25, 8.82);
        addFloor1Slab(11.5, 10.0, 36.75, 11.0);
        // TCM直下1F基礎
        addFloor1Slab(13.0, 3.3, 37.0, 0);
        // 出側ソリッド1F (X = +43 .. +64)
        addFloor1Slab(21.0, 32, 53.5, 0);

        // 画像4枚目準拠：1F 作業区画ペイント（赤茶床エリア）＋白枠ライン＋予備ラック
        const redZone1 = makeBox(12.0, 0.015, 5.5, mats.factoryRedFloorMat, -6.0, 0.008, 6.2);
        const redZone2 = makeBox(10.0, 0.015, 5.5, mats.factoryRedFloorMat, 14.0, 0.008, 6.2);
        root.add(redZone1, redZone2);
        floor1Meshes.push(redZone1, redZone2);
        [[-6.0, 6.2, 3.2, 2.2], [14.0, 6.2, 2.8, 2.0]].forEach(function (bz) {
            const bw = bz[2]; const bd = bz[3];
            root.add(makeBox(bw, 0.018, 0.08, mats.chromeRoll, bz[0], 0.014, bz[1] - bd * 0.5));
            root.add(makeBox(bw, 0.018, 0.08, mats.chromeRoll, bz[0], 0.014, bz[1] + bd * 0.5));
            root.add(makeBox(0.08, 0.018, bd, mats.chromeRoll, bz[0] - bw * 0.5, 0.014, bz[1]));
            root.add(makeBox(0.08, 0.018, bd, mats.chromeRoll, bz[0] + bw * 0.5, 0.014, bz[1]));
        });
        // 予備ロール／治具ラック＋黄色防護メッシュケージ
        const spareRack = new THREE.Group();
        spareRack.position.set(8.5, 0, 7.6);
        spareRack.add(makeBox(3.2, 2.2, 1.4, mats.industrialGreenSteel, 0, 1.1, 0));
        [0.45, 1.1, 1.75].forEach(function (ry) {
            spareRack.add(makeBox(3.1, 0.08, 1.3, mats.chromeRoll, 0, ry, 0));
        });
        const yellowCage = makeBox(3.4, 1.4, 2.2, mats.safetyYellow, 4.5, 0.7, 0);
        yellowCage.material = yellowCage.material.clone ? yellowCage.material.clone() : yellowCage.material;
        yellowCage.material.wireframe = true;
        spareRack.add(yellowCage);
        root.add(spareRack);

        // ピット開口手すり（二重黄色手すり）
        [[-26.0, 9.6], [-15.0, 9.2], [9.2, 5.0], [22.6, 8.4]].forEach(function (pit) {
            root.add(makeBox(pit[1], 0.07, 0.07, mats.safetyYellow, pit[0], 1.05, 1.62));
            root.add(makeBox(pit[1], 0.05, 0.05, mats.safetyYellow, pit[0], 0.55, 1.62));
            root.add(makeBox(pit[1], 0.07, 0.07, mats.safetyYellow, pit[0], 1.05, -1.62));
            root.add(makeBox(pit[1], 0.05, 0.05, mats.safetyYellow, pit[0], 0.55, -1.62));
        });

        // 建屋鉄骨（工業グリーンH柱）＋三角屋根トラス＆明るいスカイライト天窓帯 (Z = -14.8 .. +15.2)
        for (let x = -54; x <= 60; x += 14) {
            const cF = makeIBeam(12.2, 0.48, 0.38, 0.04, 0.03, mats.industrialGreenSteel, 'y');
            cF.position.set(x, 6.1, 15.0);
            const cB = makeIBeam(12.2, 0.48, 0.38, 0.04, 0.03, mats.industrialGreenSteel, 'y');
            cB.position.set(x, 6.1, -14.0);
            const rafter = makeIBeam(29.2, 0.40, 0.26, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, 12.1, 0.5);
            const trussPeakL = makeCylinderBetween([x, 12.2, -14.0], [x, 14.2, 0.5], 0.12, mats.darkSteel, 8);
            const trussPeakR = makeCylinderBetween([x, 12.2, 15.0], [x, 14.2, 0.5], 0.12, mats.darkSteel, 8);
            root.add(cF, cB, rafter, trussPeakL, trussPeakR);
        }
        // 長手スカイライト（天窓光帯：画像2・3枚目再現）
        root.add(makeBox(112, 0.08, 1.4, mats.skylightMat, 3, 13.6, -4.5));
        root.add(makeBox(112, 0.08, 1.4, mats.skylightMat, 3, 13.6, 5.5));
        const runwayF = makeIBeam(118, 0.54, 0.36, 0.04, 0.03, mats.safetyYellow, 'x');
        runwayF.position.set(3, 9.4, 14.2);
        const runwayB = makeIBeam(118, 0.54, 0.36, 0.04, 0.03, mats.safetyYellow, 'x');
        runwayB.position.set(3, 9.4, -13.2);
        root.add(runwayF, runwayB);

        // 2F 高架デッキ（画像4枚目準拠：工業グリーン柱＋斜めトラス＋黄色二重手すり）
        function add2FDeck(xStart, xEnd, yDeck, zHalf) {
            const w = xEnd - xStart;
            const cx = (xStart + xEnd) * 0.5;
            root.add(makeBox(w, 0.24, zHalf * 2, mats.darkSteel, cx, yDeck - 0.12, 0));
            [zHalf - 0.1, -zHalf + 0.1].forEach(function (hz) {
                root.add(makeBox(w, 0.06, 0.06, mats.safetyYellow, cx, yDeck + 1.05, hz));
                root.add(makeBox(w, 0.05, 0.05, mats.safetyYellow, cx, yDeck + 0.52, hz));
            });
            for (let sx = xStart + 0.8; sx <= xEnd - 0.4; sx += Math.max(3.2, w * 0.42)) {
                root.add(makeIBeam(yDeck, 0.28, 0.22, 0.03, 0.02, mats.industrialGreenSteel, 'y').translateX(sx).translateY(yDeck * 0.5).translateZ(zHalf - 0.25));
                root.add(makeIBeam(yDeck, 0.28, 0.22, 0.03, 0.02, mats.industrialGreenSteel, 'y').translateX(sx).translateY(yDeck * 0.5).translateZ(-zHalf + 0.25));
                if (sx + 2.8 < xEnd) {
                    root.add(makeCylinderBetween([sx, 0.2, zHalf - 0.25], [sx + 1.6, yDeck - 0.2, zHalf - 0.25], 0.055, mats.industrialGreenSteel, 8));
                }
            }
        }
        add2FDeck(-42.2, -33.6, 2.55, 1.55); // 上段POR1デッキ
        add2FDeck(-10.2, 6.6, 3.85, 2.65);   // 2F 酸洗＆TLデッキ（歩廊用に拡幅）
        add2FDeck(11.6, 18.6, 3.85, 2.35);   // 2F ノッチャー＆トリマーデッキ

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
        // 1. 入側クレーン・WB矩形・バンドカッター・スキッド/トランスファーカー・2台昇降カー
        // ============================================================
        const entryCraneRoot = new THREE.Group();
        const entryBridge = new THREE.Group();
        entryBridge.position.set(-53.0, 9.8, 0);
        entryBridge.add(makeIBeam(27.6, 0.52, 0.42, 0.04, 0.03, mats.safetyOrange, 'z'));
        const entryTrolley = new THREE.Group();
        entryTrolley.position.set(0, -0.4, 4.8);
        entryTrolley.add(makeBox(1.55, 0.68, 1.55, mats.darkSteel, 0, 0, 0));
        entryTrolley.add(makeZRoll(0.24, 0.92, mats.frameBlue, -0.35, 0.42, 0, 16));
        const entryHoistMot = makeCoolingMotor(0.18, 0.48, mats.motorBody, mats.darkSteel);
        entryHoistMot.position.set(0.42, 0.44, 0);
        entryTrolley.add(entryHoistMot);
        const entryHoist = new THREE.Group();
        entryHoist.position.set(0, -3.2, 0);
        entryHoist.add(makeCylinderBetween([0, 3.0, 0], [0, 0.4, 0], 0.03, mats.chromeRoll, 8));
        entryHoist.add(makeBox(0.36, 0.42, 1.38, mats.hazardStripe, 0, 0.25, 0));
        entryHoist.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, -0.68));
        entryHoist.add(makeBox(0.22, 0.95, 0.22, mats.safetyYellow, 0, -0.35, 0.68));
        const entryCraneCoil = makeZRoll(0.78, 1.20, mats.coilSteel, 0, -0.55, 0, 24);
        entryHoist.add(entryCraneCoil);
        entryTrolley.add(entryHoist);
        entryBridge.add(entryTrolley);
        entryCraneRoot.add(entryBridge);
        tag(entryCraneRoot, 'pltcm_entry_crane');
        root.add(entryCraneRoot);

        // 入側WB (X = -53 .. -45.5, Z = +4.8)
        const entryWbGroup = new THREE.Group();
        entryWbGroup.position.set(-49.2, 0, 4.8);
        entryWbGroup.add(makeBox(8.2, 0.24, 1.85, mats.darkSteel, 0, 0.12, 0));
        for (let sx = -3.0; sx <= 3.0; sx += 2.0) {
            entryWbGroup.add(makeBox(0.68, 0.42, 1.50, mats.frameBlue, sx, 0.44, 0));
        }
        const entryWbBeam = new THREE.Group();
        entryWbBeam.add(makeBox(7.4, 0.22, 0.60, mats.safetyOrange, 0, 0.36, 0));
        entryWbGroup.add(entryWbBeam);
        entryWbGroup.add(makeZRoll(0.76, 1.20, mats.coilSteel, -3.5, 1.05, 0, 24));
        tag(entryWbGroup, 'pltcm_entry_wb');
        root.add(entryWbGroup);
        const wbCarryCoil = makeDynamicCoil(-51.5, 1.15, 4.8);

        // バンドカッター (X = -48.5, Z = +4.8)
        const bandCutterGroup = new THREE.Group();
        bandCutterGroup.position.set(-48.5, 0, 4.8);
        bandCutterGroup.add(makeBox(0.24, 2.75, 0.24, mats.frameBlue, 0, 1.375, -1.15));
        bandCutterGroup.add(makeBox(0.24, 2.75, 0.24, mats.frameBlue, 0, 1.375, 1.15));
        bandCutterGroup.add(makeBox(0.45, 0.32, 2.60, mats.frameBlue, 0, 2.75, 0));
        const cutterHead = new THREE.Group();
        cutterHead.position.set(0, 2.35, 0);
        cutterHead.add(makeBox(0.55, 0.48, 0.65, mats.safetyOrange, 0, 0, 0));
        const cutterWheel = makeZRoll(0.18, 0.08, mats.brass, 0, -0.32, 0, 16);
        cutterHead.add(cutterWheel);
        bandCutterGroup.add(cutterHead);
        bandCutterGroup.add(makeBox(0.65, 0.65, 0.55, mats.darkSteel, 0.45, 0.325, 1.25));
        tag(bandCutterGroup, 'pltcm_band_cutter');
        root.add(bandCutterGroup);

        // スキッド＆トランスファーカー (X = -44.5, Z = +4.8 -> +2.6)
        const skidTransferGroup = new THREE.Group();
        skidTransferGroup.add(makeBox(1.55, 0.55, 1.65, mats.frameTeal, -44.5, 0.275, 4.8));
        skidTransferGroup.add(makeBox(0.12, 0.08, 3.8, mats.darkSteel, -45.1, 0.04, 3.3));
        skidTransferGroup.add(makeBox(0.12, 0.08, 3.8, mats.darkSteel, -43.9, 0.04, 3.3));
        const transferCar = new THREE.Group();
        transferCar.position.set(-44.5, 0.14, 4.8);
        transferCar.add(makeBox(1.40, 0.28, 1.45, mats.safetyYellow, 0, 0.14, 0));
        transferCar.add(makeBox(1.15, 0.24, 1.15, mats.frameBlue, 0, 0.36, 0));
        skidTransferGroup.add(transferCar);
        tag(skidTransferGroup, 'pltcm_skid_transfer');
        root.add(skidTransferGroup);
        const transferCoil = makeDynamicCoil(-44.5, 1.15, 4.8);

        // 入側2台昇降式コイルカー (#1 X=-41.5 / #2 X=-37.2)
        const entryCarsRoot = new THREE.Group();
        [-41.5, -37.2].forEach(function (cx) {
            entryCarsRoot.add(makeBox(0.10, 0.08, 3.4, mats.darkSteel, cx - 0.52, 0.04, 1.4));
            entryCarsRoot.add(makeBox(0.10, 0.08, 3.4, mats.darkSteel, cx + 0.52, 0.04, 1.4));
            entryCarsRoot.add(makeBox(1.22, 0.22, 0.16, mats.safetyYellow, cx, 0.14, -0.32));
            entryCarsRoot.add(makeBox(1.22, 0.22, 0.16, mats.safetyYellow, cx, 0.14, 3.12));
        });
        const car1 = buildElevatingCoilCar(-41.5, 2.6, 1.32);
        const car2 = buildElevatingCoilCar(-37.2, 2.6, 1.32);
        entryCarsRoot.add(car1.group, car2.group);
        tag(entryCarsRoot, 'pltcm_entry_cars');
        root.add(entryCarsRoot);
        const car1Coil = makeDynamicCoil(-41.5, 1.25, 2.6);
        const car2Coil = makeDynamicCoil(-37.2, 1.25, 2.6);

        // ============================================================
        // 2. 上下オフセットPOR(非干渉接線追従)・露出プロセッサー・ギロチン・離隔溶接機＆上方ループ
        // ============================================================
        function buildPorAssembly(xPos, yPos, eqId) {
            const g = new THREE.Group();
            g.position.set(xPos, yPos, 0);
            g.add(makeBox(1.50, 1.62, 0.92, mats.frameBlue, 0, 0, -1.16));
            const mot = makeCoolingMotor(0.42, 0.94, mats.motorBody, mats.darkSteel);
            mot.position.set(0, 0, -2.08);
            g.add(mot);
            const drum = makeZRoll(0.28, 1.36, mats.chromeRoll, 0, 0, 0, 24);
            addMark(drum, 0.27, 0.69, mats.safetyOrange);
            g.add(drum);
            entryRolls.push({ mesh: drum, radius: 0.28 });

            const tipSupport = new THREE.Group();
            tipSupport.position.set(0, 0, 1.08);
            tipSupport.add(makeBox(0.45, 1.15, 0.35, mats.darkSteel, 0, -0.35, 0));
            tipSupport.add(makeZRoll(0.16, 0.24, mats.chromeRoll, 0, 0, -0.15, 14));
            g.add(tipSupport);

            // スナバー：半径 rMax=0.84 に対して十分な外側から支える（非干渉）
            const snubber = new THREE.Group();
            snubber.position.set(-0.98, 1.18, 0);
            snubber.add(makeBox(0.88, 0.16, 1.40, mats.safetyOrange, 0.40, 0, 0));
            const snubRoll = makeZRoll(0.13, 1.28, mats.chromeRoll, 0.85, -0.10, 0, 16);
            snubber.add(snubRoll);
            g.add(snubber);

            // 口出しピラー：最大コイル半径 rMax=0.84 の外側(X=+1.05..+1.65)に配置しめり込みゼロ
            const peelerArm = new THREE.Group();
            peelerArm.position.set(1.52, 1.08, 0);
            peelerArm.add(makeBox(0.75, 0.16, 1.25, mats.safetyYellow, -0.32, 0, 0));
            const peelerBlade = makeBox(0.38, 0.08, 1.20, mats.chromeRoll, -0.58, -0.06, 0);
            peelerArm.add(peelerBlade);
            g.add(peelerArm);

            // ピンチロール(出口 X=+1.72m：rMax=0.84 に対して+0.88m余裕)
            g.add(makeBox(0.55, 1.25, 1.65, mats.industrialGreenSteel, 1.72, 0.28, 0));
            const pinchU = makeZRoll(0.13, 1.38, mats.chromeRoll, 1.72, 0.72, 0, 16);
            const pinchL = makeZRoll(0.13, 1.38, mats.chromeRoll, 1.72, 0.30, 0, 16);
            g.add(pinchU, pinchL);
            entryRolls.push({ mesh: pinchU, radius: 0.13, inverted: true }, { mesh: pinchL, radius: 0.13 });

            tag(g, eqId);
            root.add(g);
            return {
                drum: drum,
                setPeeler: function (p) {
                    const c = Math.max(0, Math.min(1, p));
                    peelerArm.rotation.z = c * 0.28;
                    peelerBlade.position.x = -0.52 - c * 0.15;
                },
                setPinch: function (p) {
                    const c = Math.max(0, Math.min(1, p));
                    pinchU.position.y = 0.72 - c * 0.18;
                },
                setSnubberForRadius: function (rCur) {
                    const r = Math.max(0.28, Math.min(0.86, isFinite(rCur) ? rCur : 0.28));
                    snubber.position.y = r + 0.32;
                }
            };
        }

        const por1Ctrl = buildPorAssembly(-41.5, 3.55, 'pltcm_por1');
        const por2Ctrl = buildPorAssembly(-37.2, 1.25, 'pltcm_por2');
        const por1Coil = makeDynamicCoil(-41.5, 3.55, 0);
        const por2Coil = makeDynamicCoil(-37.2, 1.25, 0);

        function buildExposedProcessor(xPos, yPass, eqId) {
            const g = new THREE.Group();
            g.position.set(xPos, yPass, 0);
            [-0.86, 0.86].forEach(function (fz) {
                g.add(makeBox(2.05, 1.35, 0.14, mats.frameTeal, 0, 0, fz));
            });
            g.add(makeBox(2.15, 0.16, 1.88, mats.darkSteel, 0, -0.68, 0));
            const bendR = makeZRoll(0.18, 1.40, mats.workRoll, -0.72, -0.18, 0, 18);
            g.add(bendR);
            entryRolls.push({ mesh: bendR, radius: 0.18 });
            for (let i = 0; i < 5; i++) {
                const rx = -0.35 + i * 0.28;
                const ry = (i % 2 === 0) ? 0.13 : -0.13;
                const lr = makeZRoll(0.095, 1.40, mats.chromeRoll, rx, ry, 0, 14);
                const pb = makePillowBlock(0.06, mats.darkSteel, mats.brass);
                pb.position.set(rx, ry, 0.88);
                g.add(lr, pb);
                entryRolls.push({ mesh: lr, radius: 0.095, inverted: ry > 0 });
            }
            tag(g, eqId);
            root.add(g);
        }
        buildExposedProcessor(-37.5, 3.60, 'pltcm_proc1');
        buildExposedProcessor(-34.2, 1.35, 'pltcm_proc2');

        function buildGuillotineShear(xPos, yPass, eqId) {
            const g = new THREE.Group();
            g.position.set(xPos, yPass, 0);
            [-0.92, 0.92].forEach(function (fz) {
                g.add(makeBox(0.68, 2.25, 0.24, mats.housingSolid, 0, 0.25, fz));
            });
            g.add(makeBox(0.75, 0.38, 2.08, mats.housingSolid, 0, 1.32, 0));
            g.add(makeBox(0.75, 0.42, 1.88, mats.darkSteel, 0, -0.62, 0));
            [-0.55, 0.55].forEach(function (cz) {
                const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 14), mats.safetyOrange);
                sc.position.set(0, 1.72, cz);
                g.add(sc);
            });
            g.add(makeBox(0.22, 0.16, 1.48, mats.darkSteel, 0, -0.14, 0));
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
        const shear1 = buildGuillotineShear(-34.8, 3.60, 'pltcm_shear1');
        const shear2 = buildGuillotineShear(-32.0, 1.35, 'pltcm_shear2');

        // 合流デフロール (X = -32.2 上段 / -30.6 合流)
        root.add(makeZRoll(0.22, 1.42, mats.chromeRoll, -32.2, 3.45, 0, 18));
        root.add(makeZRoll(0.22, 1.42, mats.chromeRoll, -30.6, 2.20, 0, 18));
        root.add(makeZRoll(0.22, 1.42, mats.chromeRoll, -30.6, 1.35, 0, 18));

        // 溶接機 (X = -26.0, Y = 2.20) - 前後各 3.2m 離隔！
        const welderGroup = new THREE.Group();
        welderGroup.position.set(-26.0, 0, 0);
        [-1.12, 1.12].forEach(function (fz) {
            welderGroup.add(makeBox(1.85, 3.70, 0.34, mats.housingSolid, 0, 1.85, fz));
        });
        welderGroup.add(makeBox(1.98, 0.45, 2.58, mats.housingSolid, 0, 3.70, 0));
        welderGroup.add(makeBox(1.38, 0.38, 1.65, mats.frameBlue, 0, 2.70, 0));
        welderGroup.add(makeBox(1.38, 0.42, 1.65, mats.frameBlue, 0, 1.70, 0));
        welderGroup.add(makeBox(0.55, 0.55, 0.85, mats.safetyOrange, 0, 3.12, 0.25));
        welderGroup.add(makeBox(1.15, 1.40, 0.78, mats.safetyYellow, 0, 0.88, -1.72));
        welderGroup.add(makeBox(0.25, 0.95, 0.55, mats.brass, 0, 1.78, -1.42));
        const welderSpark = makeBox(0.45, 0.35, 1.40, mats.ledAmber, 0, 2.24, 0);
        welderSpark.visible = false;
        welderGroup.add(welderSpark);
        tag(welderGroup, 'pltcm_welder');
        root.add(welderGroup);
        addLocalHmiStand(-26.0, 0, 2.15);
        addContactShadow(root, mats, -26.0, 0, 0, 2.8, 3.2);

        // 溶接前後上方フリー・ループ用ロール＆上部ガイド門型架台・光電センサー (入側 -30.5..-27.3 / 出側 -24.7..-21.5)
        root.add(makeZRoll(0.18, 1.42, mats.chromeRoll, -27.3, 2.20, 0, 16));
        root.add(makeZRoll(0.18, 1.42, mats.chromeRoll, -24.7, 2.20, 0, 16));
        [-28.9, -23.1].forEach(function (lx) {
            root.add(makeBox(0.22, 4.15, 0.22, mats.frameBlue, lx, 2.08, -1.15));
            root.add(makeBox(0.22, 4.15, 0.22, mats.frameBlue, lx, 2.08, 1.15));
            root.add(makeBox(0.45, 0.22, 2.55, mats.frameBlue, lx, 4.10, 0));
            root.add(makeZRoll(0.12, 1.44, mats.chromeRoll, lx, 3.92, 0, 14));
            root.add(makeBox(0.14, 0.14, 0.14, mats.ledGreen, lx, 3.65, 1.15));
        });
        const weldLoopInStrip = makeDynamicULoop(-30.5, -27.3, 2.20, 14);
        const weldLoopOutStrip = makeDynamicULoop(-24.7, -21.5, 2.20, 14);

        // ============================================================
        // 3. ブライドル(#1-#6)・4/2/4完全連続地下ルーパー・2F酸洗/ヒューム/トリマー
        // ============================================================
        buildBridleUnit(-20.5, 2.20, 'pltcm_bridle1');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, -19.5, 2.20, 0, 18));

        // 4ストランド / 2ストランド 完全連続ルーパー（折返し垂直つなぎ込み！）
        function buildMultiStrandLooper(xStart, xEnd, yBottom, yTop, strands, eqId) {
            const g = new THREE.Group();
            const len = xEnd - xStart;
            const midX = (xStart + xEnd) * 0.5;
            g.add(makeBox(len, 0.16, 0.16, mats.darkSteel, midX, yBottom - 0.38, 0.92));
            g.add(makeBox(len, 0.16, 0.16, mats.darkSteel, midX, yBottom - 0.38, -0.92));

            const halfN = strands / 2;
            const stepY = (yTop - yBottom) / Math.max(1, strands - 1);

            // 出口側固定折返しロール + 固定側垂直帯鋼折返しつなぎ
            for (let k = 0; k < halfN; k++) {
                const ry = yTop - (k * 2 + 0.5) * stepY;
                const fr = makeZRoll(0.24, 1.44, mats.chromeRoll, xEnd - 0.35, ry, 0, 18);
                g.add(fr);
                processRolls.push({ mesh: fr, radius: 0.24 });
                // 偶数段→奇数段をつなぐ固定端U字垂直帯鋼 (例: s1→s2)
                if (k < halfN - 1) {
                    const yFrom = yTop - (k * 2 + 1) * stepY;
                    const yTo = yTop - (k * 2 + 2) * stepY;
                    const vLink = makeBox(0.032, Math.abs(yFrom - yTo), 1.24, mats.stripSteel, xEnd - 0.35, (yFrom + yTo) * 0.5, 0);
                    g.add(vLink);
                    dynamicWidthStrips.push(vLink);
                }
            }

            // 可動ルーパーカー（複数ロール＋可動側垂直折返し帯鋼一体！）
            const car = new THREE.Group();
            car.position.set(xStart + 1.0, 0, 0);
            car.add(makeBox(1.18, 0.28, 1.98, mats.safetyYellow, 0, yBottom - 0.28, 0));
            car.add(makeBox(0.95, yTop - yBottom + 0.45, 0.14, mats.frameBlue, 0, (yTop + yBottom) * 0.5, 0.92));
            car.add(makeBox(0.95, yTop - yBottom + 0.45, 0.14, mats.frameBlue, 0, (yTop + yBottom) * 0.5, -0.92));
            for (let k = 0; k < halfN; k++) {
                const yA = yTop - (k * 2) * stepY;
                const yB = yTop - (k * 2 + 1) * stepY;
                const cr = makeZRoll(0.22, 1.44, mats.chromeRoll, 0, (yA + yB) * 0.5, 0, 18);
                car.add(cr);
                processRolls.push({ mesh: cr, radius: 0.22 });
                // 可動キャリッジ折返し垂直帯鋼（s0⇔s1, s2⇔s3を切れ目なく直結！）
                const vCarStrip = makeBox(0.032, Math.abs(yA - yB), 1.24, mats.stripSteel, 0, (yA + yB) * 0.5, 0);
                car.add(vCarStrip);
                dynamicWidthStrips.push(vCarStrip);
            }
            g.add(car);

            // 水平ストランド帯鋼 (strands本)
            const strandMeshes = [];
            for (let s = 0; s < strands; s++) {
                const sy = yTop - s * stepY;
                const sm = makeBox(1, 0.028, 1.24, mats.stripSteel, midX, sy, 0);
                g.add(sm);
                strandMeshes.push(sm);
                dynamicWidthStrips.push(sm);
            }

            tag(g, eqId);
            root.add(g);

            return {
                setPos: function (posNorm) {
                    const p = Math.max(0, Math.min(1, posNorm));
                    const curX = (xEnd - 1.35) - p * (len - 2.35);
                    car.position.x = curX;
                    // s=0 (入口側最上段) は xStart 〜 curX まで接続、折り返し後 (s>=1) は curX 〜 (xEnd-0.35) まで接続！
                    // もしくは全段 curX 〜 (xEnd-0.35) を伸縮し、入口垂直側もxStart〜curXのブリッジを張る！
                    const span = Math.max(0.45, (xEnd - 0.35) - curX);
                    const cx = (curX + (xEnd - 0.35)) * 0.5;
                    for (let s = 0; s < strandMeshes.length; s++) {
                        if (s === 0) {
                            const span0 = Math.max(0.45, curX - xStart);
                            strandMeshes[0].scale.x = span0;
                            strandMeshes[0].position.x = (xStart + curX) * 0.5;
                        } else {
                            strandMeshes[s].scale.x = span;
                            strandMeshes[s].position.x = cx;
                        }
                    }
                },
                setVisible: function (vis) { g.visible = Boolean(vis); }
            };
        }

        // 入側横ルーパー (B1F 4ストランド) X = -19.5 .. -10.5
        const looperEntry = buildMultiStrandLooper(-19.5, -10.5, -3.35, -0.85, 4, 'pltcm_looper_entry');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, -19.5, -0.85, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, -10.2, -3.35, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, -10.2, 4.55, 0, 18));

        // 2F #2 ブライドル / テンションレベラー / #3 ブライドル
        buildBridleUnit(-9.2, 4.55, 'pltcm_bridle2');
        const tlGroup = new THREE.Group();
        tlGroup.position.set(-7.4, 4.55, 0);
        [-0.86, 0.86].forEach(function (fz) { tlGroup.add(makeBox(2.25, 1.45, 0.14, mats.frameBlue, 0, 0, fz)); });
        tlGroup.add(makeBox(2.35, 0.16, 1.88, mats.darkSteel, 0, -0.70, 0));
        tlGroup.add(makeBox(2.35, 0.22, 1.88, mats.housingSolid, 0, 0.80, 0));
        [-0.65, 0.65].forEach(function (jx) {
            const screwM = makeCoolingMotor(0.16, 0.42, mats.motorBody, mats.darkSteel);
            screwM.rotation.z = Math.PI / 2;
            screwM.position.set(jx, 1.12, 0);
            tlGroup.add(screwM);
        });
        for (let i = -2; i <= 2; i++) {
            const rx = i * 0.38;
            const wr = makeZRoll(0.08, 1.42, mats.chromeRoll, rx, (i % 2 === 0 ? 0.10 : -0.10), 0, 14);
            const br = makeZRoll(0.16, 1.42, mats.bubRoll, rx, (i % 2 === 0 ? 0.36 : -0.36), 0, 16);
            tlGroup.add(wr, br);
            processRolls.push({ mesh: wr, radius: 0.08 });
        }
        tag(tlGroup, 'pltcm_tension_leveler');
        root.add(tlGroup);
        buildBridleUnit(-5.6, 4.55, 'pltcm_bridle3');

        // 2F iBox 酸洗タンク群＆ドライヤー（画像3枚目準拠：油圧L字蓋開閉リンク＋フランジ配管＋歩廊）
        const picklingGroup = new THREE.Group();
        [-3.6, -0.5, 2.6].forEach(function (tx) {
            // コンパクト浅型 iBox 槽本体（工業グリーン）
            picklingGroup.add(makeBox(2.85, 0.82, 1.95, mats.industrialGreenSteel, tx, 4.30, 0));
            picklingGroup.add(makeBox(2.88, 0.14, 2.00, mats.darkSteel, tx, 4.78, 0));
            picklingGroup.add(makeBox(2.40, 0.16, 1.68, mats.housingSolid, tx, 4.92, 0));
            // 画像3枚目準拠：上部に並ぶ油圧蓋開閉シリンダー＆L字スイングアーム（各槽2対）
            [-0.75, 0.75].forEach(function (ax) {
                const armBase = makeBox(0.22, 0.52, 0.24, mats.industrialGreenSteel, tx + ax, 5.05, -0.95);
                const hydCyl = makeCylinderBetween([tx + ax, 5.15, -0.82], [tx + ax, 5.25, -0.15], 0.075, mats.brass, 10);
                const lArm1 = makeCylinderBetween([tx + ax, 5.25, -0.92], [tx + ax, 5.55, -0.20], 0.06, mats.industrialGreenSteel, 8);
                const lArm2 = makeCylinderBetween([tx + ax, 5.55, -0.20], [tx + ax, 4.96, 0.0], 0.055, mats.darkSteel, 8);
                picklingGroup.add(armBase, hydCyl, lArm1, lArm2);
            });
            // 槽間スクイーズロール
            picklingGroup.add(makeZRoll(0.14, 1.42, mats.chromeRoll, tx + 1.52, 4.65, 0, 16));
            picklingGroup.add(makeZRoll(0.14, 1.42, mats.chromeRoll, tx + 1.52, 4.40, 0, 16));
            // 画像3枚目準拠：側面循環ヘッダー配管・ボルトフランジ・赤ハンドルバルブ・圧力計
            picklingGroup.add(makeCylinderBetween([tx - 1.4, 4.35, 1.18], [tx + 1.4, 4.35, 1.18], 0.09, mats.pipeCoolantDrain, 12));
            const flPipe = makeBoltedFlange(0.15, 0.05, 6, mats.darkSteel, mats.chromeRoll);
            flPipe.rotation.y = Math.PI / 2;
            flPipe.position.set(tx - 0.6, 4.35, 1.18);
            const pv = makeValveAssembly(0.95, mats.pipeCoolantDrain, mats.ledRed);
            pv.position.set(tx, 4.45, 1.25);
            const pg = makePressureGauge(0.12, mats);
            pg.position.set(tx + 0.65, 4.65, 1.25);
            picklingGroup.add(flPipe, pv, pg);
        });
        // 長手点検キャットウォーク黄色内柵 (Z=+1.55)
        picklingGroup.add(makeBox(11.0, 0.06, 0.06, mats.safetyYellow, -0.2, 4.88, 1.48));
        picklingGroup.add(makeBox(11.0, 0.05, 0.05, mats.safetyYellow, -0.2, 4.38, 1.48));
        // 出側熱風ドライヤー (X = +4.4)
        picklingGroup.add(makeBox(1.35, 1.45, 1.95, mats.safetyOrange, 4.4, 4.60, 0));
        picklingGroup.add(makeBox(0.95, 0.35, 1.55, mats.darkSteel, 4.4, 5.45, 0));
        tag(picklingGroup, 'pltcm_pickling');
        root.add(picklingGroup);

        const picklingSteam = buildSteamEmitter(1.5, 4.8, 5.45, 0, 9);
        const picklingFumeFan = buildFumeFanUnit(3.4, 6.25, 0, 4.6, 'pltcm_pickling_fume');

        // 2F #4 ブライドル → 中間2層ルーパー → 2F トリマー → #6 → 出側4層ルーパー
        buildBridleUnit(5.9, 4.55, 'pltcm_bridle4');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 6.7, 4.55, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 6.7, -1.00, 0, 18));

        const looperMid = buildMultiStrandLooper(6.9, 11.6, -2.55, -1.00, 2, 'pltcm_looper_mid');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 11.8, -2.55, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 11.8, 4.55, 0, 18));

        buildBridleUnit(12.7, 4.55, 'pltcm_bridle5');
        const notcherGroup = new THREE.Group();
        notcherGroup.position.set(14.2, 4.55, 0);
        notcherGroup.add(makeBox(1.15, 0.20, 2.05, mats.darkSteel, 0, -0.68, 0));
        [-0.78, 0.78].forEach(function (nz) {
            notcherGroup.add(makeBox(0.82, 1.25, 0.34, mats.frameBlue, 0, 0, nz));
            const nc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.45, 14), mats.safetyOrange);
            nc.position.set(0, 0.72, nz * 0.85);
            notcherGroup.add(nc, makeBox(0.22, 0.24, 0.28, mats.chromeRoll, 0, 0.14, nz * 0.72));
        });
        notcherGroup.add(makeZRoll(0.10, 1.40, mats.chromeRoll, -0.45, -0.10, 0, 14));
        notcherGroup.add(makeZRoll(0.10, 1.40, mats.chromeRoll, 0.45, -0.10, 0, 14));
        tag(notcherGroup, 'pltcm_notcher');
        root.add(notcherGroup);

        const trimGroup = new THREE.Group();
        trimGroup.position.set(16.0, 4.55, 0);
        trimGroup.add(makeBox(1.45, 0.22, 2.15, mats.darkSteel, 0, -0.68, 0));
        trimGroup.add(makeCylinderBetween([0, 0.58, -1.05], [0, 0.58, 1.05], 0.06, mats.chromeRoll, 12));
        const trimDriveMot = makeCoolingMotor(0.24, 0.64, mats.motorBody, mats.darkSteel);
        trimDriveMot.position.set(0, 0.05, -1.42);
        trimGroup.add(trimDriveMot, makeBox(0.32, 0.16, 0.16, mats.ledRed, -0.45, 0.58, 0));
        [-0.64, 0.64].forEach(function (tz) {
            trimGroup.add(makeBox(0.95, 1.05, 0.28, mats.frameBlue, 0, 0, tz + (tz > 0 ? 0.22 : -0.22)));
            const bladeU = makeZRoll(0.20, 0.06, mats.brass, 0, 0.16, tz, 22);
            const bladeL = makeZRoll(0.20, 0.06, mats.brass, 0, -0.16, tz, 22);
            addMark(bladeU, 0.19, 0.04, mats.safetyOrange);
            trimGroup.add(bladeU, bladeL);
            processRolls.push({ mesh: bladeU, radius: 0.20, inverted: true }, { mesh: bladeL, radius: 0.20 });
            trimGroup.add(makeBox(0.45, 0.72, 0.28, mats.safetyYellow, 0.25, -0.58, tz * 1.15));
            const chopper = makeZRoll(0.16, 0.34, mats.safetyOrange, 0.25, -0.95, tz * 1.15, 14);
            trimGroup.add(chopper);
            processRolls.push({ mesh: chopper, radius: 0.16 });
        });
        tag(trimGroup, 'pltcm_trimmer');
        root.add(trimGroup);

        // ★トリマー出口は上に行かず水平のまま #6 ブライドルへ直進接続
        buildBridleUnit(17.6, 4.55, 'pltcm_bridle6');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 18.4, 4.55, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 18.4, -0.85, 0, 18));

        const looperPreTcm = buildMultiStrandLooper(18.6, 26.8, -3.35, -0.85, 4, 'pltcm_looper_pre_tcm');
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 27.0, -3.35, 0, 18));
        root.add(makeZRoll(0.24, 1.42, mats.chromeRoll, 27.0, 1.65, 0, 18));

        // ============================================================
        // 入側運転室(Z=+7.8) & 2Fトリマー運転室(Z=+6.8)
        // ============================================================
        buildOperatorPulpit(-32.0, 3.8, 7.8, 4.8, 3.0, -1, 'pltcm_pulpit_entry');
        buildOperatorPulpit(15.0, 5.2, 6.8, 4.4, 2.8, -1, 'pltcm_pulpit_trim');

        // ============================================================
        // 全ライン完全連続帯鋼セグメント（動的POR外周接線＋水平ブライドルS字連結）
        // ============================================================
        // POR1/POR2 コイル外周接線リアルタイム追従セグメント
        const sPor1Tan = makeContinuousSegment(-41.5, 3.85, -39.78, 3.60, 0.032, 1.24);
        const sPor2Tan = makeContinuousSegment(-37.2, 1.55, -35.48, 1.35, 0.032, 1.24);
        function updateDynamicSegment(mesh, x1, y1, x2, y2, wScale, tScale) {
            const dx = x2 - x1; const dy = y2 - y1;
            const len = Math.max(0.05, Math.hypot(dx, dy));
            const baseLen = mesh.geometry.parameters.width || 1;
            mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, 0);
            mesh.rotation.z = Math.atan2(dy, dx);
            mesh.scale.set(len / baseLen, tScale || 1, wScale || 1);
        }
        ctx.updateDynamicSegment = updateDynamicSegment;

        // 上段POR1ピンチ出口 (-39.78 -> -32.2 -> 合流 -30.5)
        const sLane1a = makeContinuousSegment(-39.78, 3.60, -32.2, 3.60, 0.032, 1.24);
        const sLane1b = makeContinuousSegment(-32.2, 3.60, -30.5, 2.20, 0.032, 1.24);
        // 下段POR2ピンチ出口 (-35.48 -> -30.5)
        const sLane2 = makeContinuousSegment(-35.48, 1.35, -30.5, 2.20, 0.032, 1.24);
        // 溶接機通過板 (-27.3 -> -24.7)
        const sWeldCore = makeContinuousSegment(-27.3, 2.20, -24.7, 2.20, 0.032, 1.24);
        // 溶接出側ループ端 -> #1ブライドル入口(-21.35) / #1ブライドル出口(-19.65) -> 入側地下ルーパー垂直下降
        const sB1In = makeContinuousSegment(-21.5, 2.20, -21.35, 2.20, 0.032, 1.24);
        const sB1Out = makeContinuousSegment(-19.65, 2.20, -19.5, 2.20, 0.032, 1.24);
        const sL1Drop = makeContinuousSegment(-19.5, 2.20, -19.5, -0.85, 0.032, 1.24);
        // 入側地下ルーパー出口 → 2F垂直上昇 (-10.2, -3.35 -> +4.55) → #2ブライドル入口(-10.05)
        const sL1Rise = makeContinuousSegment(-10.2, -3.35, -10.2, 4.55, 0.032, 1.24);
        const sB2In = makeContinuousSegment(-10.2, 4.55, -10.05, 4.55, 0.032, 1.24);
        // #2ブライドル出口(-8.35) → TL → #3ブライドル入口(-6.45)
        const s2FTl = makeContinuousSegment(-8.35, 4.55, -6.45, 4.55, 0.032, 1.24);
        // #3ブライドル出口(-4.75) → iBox酸洗 → #4ブライドル入口(+5.05)
        const s2FPickle = makeContinuousSegment(-4.75, 4.55, 5.05, 4.55, 0.032, 1.24);
        // #4ブライドル出口(+6.75) → 中間地下ルーパー下降 → 上昇 → #5ブライドル入口(11.85)
        const sL2Drop = makeContinuousSegment(6.75, 4.55, 6.75, -1.00, 0.032, 1.24);
        const sL2Rise = makeContinuousSegment(11.8, -2.55, 11.8, 4.55, 0.032, 1.24);
        // #5ブライドル出口(13.55) → ノッチャー → トリマー → そのまま水平で #6ブライドル入口(16.75)へ！
        const s2FTrimHoriz = makeContinuousSegment(13.55, 4.55, 16.75, 4.55, 0.030, 1.24);
        // #6ブライドル出口(18.45) → 出側地下ルーパー下降 → 1F上昇
        const sL3Drop = makeContinuousSegment(18.45, 4.55, 18.45, -0.85, 0.030, 1.24);
        const sL3Rise = makeContinuousSegment(27.0, -3.35, 27.0, 1.65, 0.030, 1.24);

        const upstreamSegs = [sPor1Tan, sLane1a, sLane1b, sPor2Tan, sLane2];
        const mainSegs = [sWeldCore, sB1In, sB1Out, sL1Drop, sL1Rise, sB2In, s2FTl, s2FPickle, sL2Drop, sL2Rise, s2FTrimHoriz, sL3Drop, sL3Rise];

        ctx.dynamicWidthStrips = dynamicWidthStrips;
        ctx.upstreamSegs = upstreamSegs;
        ctx.mainSegs = mainSegs;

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
            weldLoopInStrip: weldLoopInStrip,
            weldLoopOutStrip: weldLoopOutStrip,
            looperEntry: looperEntry,
            looperMid: looperMid,
            looperPreTcm: looperPreTcm,
            picklingSteam: picklingSteam,
            picklingFumeFan: picklingFumeFan,
            setEntryLineStrips: function (lane1, lane2, mainOn) {
                sPor1Tan.visible = Boolean(lane1);
                sLane1a.visible = Boolean(lane1);
                sLane1b.visible = Boolean(lane1);
                sPor2Tan.visible = Boolean(lane2);
                sLane2.visible = Boolean(lane2);
                mainSegs.forEach(function (s) { s.visible = Boolean(mainOn); });
                bridleStripParts.forEach(function (s) { s.visible = Boolean(mainOn); });
                weldLoopInStrip.group.visible = Boolean(mainOn);
                weldLoopOutStrip.group.visible = Boolean(mainOn);
            },
            setPorTangents: function (r1, r2, wUp, tUp) {
                if (r1 > 0.25) {
                    updateDynamicSegment(sPor1Tan, -41.5, 3.55 + r1, -39.78, 3.60, wUp, tUp);
                    por1Ctrl.setSnubberForRadius(r1);
                }
                if (r2 > 0.25) {
                    updateDynamicSegment(sPor2Tan, -37.2, 1.25 + r2, -35.48, 1.35, wUp, tUp);
                    por2Ctrl.setSnubberForRadius(r2);
                }
            }
        };
    }

    global.ZRM.buildPltcmEntryAndPickling = buildPltcmEntryAndPickling;
})(window);
