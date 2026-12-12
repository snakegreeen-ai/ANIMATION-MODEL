/**
 * V2 入側・左右テンションリール側設備ビルダー
 * ・POR詳細（拡縮ドラム/スナバー/先端支持/口出しスイング＆ピラー分離）
 * ・TR詳細（拡縮ドラム/グリッパー/ストリッパープレート/先端支持/スリーブ挿入装置）
 * ・正面(+Z)挿入式コイルカー（Z走行＋シザー高さ調整）＆ロードセル重量計付スキッド
 * ・ベルトラッパー（スイング・上下アーム独立開閉・ベルト張力シリンダー）
 * ・ラフ＆フィニッシュワイパーロール、形状計ロール＆デフレクター小型駆動モーター、一般センサー群
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildEntryAndReels(scene, mats) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const makeBoltedFlange = global.ZRM.makeBoltedFlange;
        const makePillowBlock = global.ZRM.makePillowBlock;
        const makeCoolingMotor = global.ZRM.makeCoolingMotor;
        const tag = global.ZRM.tagEquipment;
        const addMark = global.ZRM.addRollRotationMark;

        const PASSLINE_Y = 1.65;
        const REEL_Y = 1.10;
        const ROLL_LEN = 1.45;
        const rotatingRolls = [];

        // ------------------------------------------------------------
        // 1. ロードセル重量計付コイルスキッド（Z = +6.4 正面挿入終端）
        // ------------------------------------------------------------
        function createScaleSkid(xPos, eqId) {
            const g = new THREE.Group();
            g.position.set(xPos, 0, 6.4);
            // 下部ベースフレーム
            g.add(makeBox(1.85, 0.14, 1.55, mats.darkSteel, 0, 0.07, 0));
            // 4点ロードセル（黄銅色計量センサー柱）
            [[-0.72, -0.58], [0.72, -0.58], [-0.72, 0.58], [0.72, 0.58]].forEach(function (lc) {
                const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 14), mats.brass);
                cell.position.set(lc[0], 0.22, lc[1]);
                g.add(cell);
            });
            // 計量上部フレーム＆Vサドル
            g.add(makeBox(1.75, 0.12, 1.45, mats.frameTeal, 0, 0.36, 0));
            const s1 = makeBox(0.65, 0.24, 1.32, mats.safetyYellow, -0.45, 0.52, 0);
            s1.rotation.z = -0.36;
            const s2 = makeBox(0.65, 0.24, 1.32, mats.safetyYellow, 0.45, 0.52, 0);
            s2.rotation.z = 0.36;
            g.add(s1, s2);
            // 重量指示計ポスト（デジタル電光重量表示器付）
            g.add(makeBox(0.08, 1.25, 0.08, mats.darkSteel, 1.05, 0.625, 0.55));
            g.add(makeBox(0.42, 0.28, 0.12, mats.darkSteel, 1.05, 1.32, 0.55));
            g.add(makeBox(0.36, 0.20, 0.13, mats.scaleReadoutMat, 1.05, 1.32, 0.56));

            if (eqId) tag(g, eqId);
            scene.add(g);
            return g;
        }

        // ------------------------------------------------------------
        // 2. 正面(+Z)挿入式コイルカー（Z走行＋シザー高さ調整機構）
        // ------------------------------------------------------------
        function createFrontCoilCar(xPos, zSkid, zReel, eqId, attachScaleSkid) {
            const root = new THREE.Group();

            // 正面(+Z)ピットレール（Z = zReel ～ zSkid）
            const railLen = Math.abs(zSkid - zReel) + 1.4;
            const railMidZ = (zSkid + zReel) * 0.5;
            root.add(makeBox(0.08, 0.07, railLen, mats.darkSteel, xPos - 0.62, 0.035, railMidZ));
            root.add(makeBox(0.08, 0.07, railLen, mats.darkSteel, xPos + 0.62, 0.035, railMidZ));
            // 可動ケーブルベア（エナジーチェーン）レール側ガイド
            root.add(makeBox(0.10, 0.09, railLen * 0.85, mats.hazardStripe, xPos - 0.84, 0.05, railMidZ));

            // 走行台車本体
            const carBody = new THREE.Group();
            carBody.position.set(xPos, 0.07, zSkid);
            carBody.add(makeBox(1.48, 0.20, 1.45, mats.safetyYellow, 0, 0.16, 0));
            // 4車輪（Z方向走行用：X軸回転）
            [[-0.62, -0.52], [0.62, -0.52], [-0.62, 0.52], [0.62, 0.52]].forEach(function (w) {
                const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.08, 16), mats.darkSteel);
                wh.rotation.z = Math.PI / 2;
                wh.position.set(w[0], 0.10, w[1]);
                carBody.add(wh);
            });

            // シザー式油圧高さ調整リンク＋リフト柱
            const liftLink1 = makeBox(0.10, 0.55, 0.85, mats.safetyOrange, -0.42, 0.38, 0);
            const liftLink2 = makeBox(0.10, 0.55, 0.85, mats.safetyOrange, 0.42, 0.38, 0);
            carBody.add(liftLink1, liftLink2);

            const cradle = new THREE.Group();
            cradle.position.set(0, 0.36, 0);
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 16), mats.chromeRoll);
            cyl.position.set(0, -0.10, 0);
            cradle.add(cyl);
            cradle.add(makeBox(1.26, 0.12, 1.24, mats.darkSteel, 0, 0.10, 0));
            const vL = makeBox(0.55, 0.15, 1.20, mats.frameBlue, -0.38, 0.24, 0);
            vL.rotation.z = -0.38;
            const vR = makeBox(0.55, 0.15, 1.20, mats.frameBlue, 0.38, 0.24, 0);
            vR.rotation.z = 0.38;
            cradle.add(vL, vR);
            carBody.add(cradle);

            root.add(carBody);
            if (attachScaleSkid) {
                const skidSub = createScaleSkid(xPos, null);
                root.add(skidSub);
            }

            tag(root, eqId);
            scene.add(root);

            return {
                root: root,
                setPose: function (zNorm, liftNorm) {
                    const zn = Math.max(0, Math.min(1, zNorm));
                    const ln = Math.max(0, Math.min(1, liftNorm));
                    const curZ = zSkid + (zReel - zSkid) * zn;
                    carBody.position.z = curZ;
                    cradle.position.y = 0.36 + ln * 0.44;
                    liftLink1.scale.y = 0.7 + ln * 0.7;
                    liftLink2.scale.y = 0.7 + ln * 0.7;
                    return { x: xPos, z: curZ, liftY: ln * 0.44 };
                }
            };
        }

        // ------------------------------------------------------------
        // 3. 共通ビルダー: 分解構造リール（拡縮セグメント・グリッパー・ストリッパー・先端支持）
        // ------------------------------------------------------------
        function createDetailedReel(xPos, eqId, opts) {
            // メインペデスタル＋拡縮ドラム
            const reelGroup = new THREE.Group();
            reelGroup.position.set(xPos, 0, 0);
            reelGroup.add(makeBox(1.50, 1.75, 0.96, mats.frameBlue, 0, 0.875, -1.30));
            reelGroup.add(makeBox(1.70, 0.22, 1.28, mats.darkSteel, 0, 0.11, -1.30));
            // 減速ハウジング側面ボルト点検蓋＆後端ロータリー油圧シリンダー
            const reelCov = makeBoltedFlange(0.34, 0.06, 8, mats.darkSteel, mats.chromeRoll);
            reelCov.rotation.y = Math.PI / 2;
            reelCov.position.set(0.76, REEL_Y, -1.30);
            const rotHyd = makeZRoll(0.20, 0.36, mats.safetyOrange, 0, REEL_Y, -1.94, 18);
            reelGroup.add(reelCov, rotHyd);

            const drumGroup = new THREE.Group();
            drumGroup.position.set(0, REEL_Y, 0);
            // 中心マンドレルシャフト＋先端テーパーノーズコーン
            drumGroup.add(makeZRoll(0.14, ROLL_LEN + 0.36, mats.darkSteel, 0, 0, -0.05, 20));
            const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 20), mats.chromeRoll);
            noseCone.rotation.x = Math.PI / 2;
            noseCone.position.set(0, 0, ROLL_LEN * 0.5 + 0.18);
            drumGroup.add(noseCone);

            // 4分割拡縮ウェッジセグメント
            const segments = [];
            for (let i = 0; i < 4; i++) {
                const angle = (Math.PI / 2) * i + Math.PI / 4;
                const segPivot = new THREE.Group();
                segPivot.rotation.z = angle;
                const segArc = makeBox(0.32, 0.11, ROLL_LEN, mats.chromeRoll, 0, 0.20, 0);
                segPivot.add(segArc);
                drumGroup.add(segPivot);
                segments.push(segArc);
            }

            // グリッパー爪（TR用）
            let gripperJaw = null;
            if (opts.hasGripper) {
                gripperJaw = makeBox(0.08, 0.06, ROLL_LEN * 0.94, mats.safetyOrange, 0, 0.255, 0);
                drumGroup.add(gripperJaw);
            }

            reelGroup.add(drumGroup);
            tag(reelGroup, eqId);
            scene.add(reelGroup);

            // 先端支持（アウトボード軸受：スイング開閉）
            const outboardGroup = new THREE.Group();
            outboardGroup.position.set(xPos, 0, 1.02);
            // ベースピボット
            outboardGroup.add(makeBox(0.55, 0.22, 0.45, mats.darkSteel, 0, 0.11, 0));
            const obPivot = new THREE.Group();
            obPivot.position.set(0, 0.22, 0);
            obPivot.add(makeBox(0.38, 0.92, 0.28, mats.frameTeal, 0, 0.46, 0));
            obPivot.add(makeZRoll(0.18, 0.30, mats.brass, 0, 0.88, -0.04, 18));
            outboardGroup.add(obPivot);
            tag(outboardGroup, opts.outboardId);
            scene.add(outboardGroup);

            // ストリッパープレート（TR用：背面からコイルを押出すリングプレート）
            let stripperPusher = null;
            if (opts.stripperId) {
                const stripG = new THREE.Group();
                stripG.position.set(xPos, REEL_Y, -0.78);
                stripperPusher = new THREE.Group();
                // 環状プレート（4辺フレーム）
                stripperPusher.add(makeBox(1.15, 0.18, 0.08, mats.safetyOrange, 0, 0.45, 0));
                stripperPusher.add(makeBox(1.15, 0.18, 0.08, mats.safetyOrange, 0, -0.45, 0));
                stripperPusher.add(makeBox(0.18, 1.05, 0.08, mats.safetyOrange, -0.48, 0, 0));
                stripperPusher.add(makeBox(0.18, 1.05, 0.08, mats.safetyOrange, 0.48, 0, 0));
                // 押出し油圧ロッド
                stripperPusher.add(makeZRoll(0.05, 1.4, mats.chromeRoll, -0.48, 0, -0.72, 12));
                stripperPusher.add(makeZRoll(0.05, 1.4, mats.chromeRoll, 0.48, 0, -0.72, 12));
                stripG.add(stripperPusher);
                tag(stripG, opts.stripperId);
                scene.add(stripG);
            }

            return {
                drumGroup: drumGroup,
                setExpand: function (ratio) {
                    const r = Math.max(0, Math.min(1, ratio));
                    segments.forEach(function (seg) {
                        seg.position.y = 0.18 + r * 0.032;
                    });
                },
                setGripper: function (ratio) {
                    if (!gripperJaw) return;
                    const r = Math.max(0, Math.min(1, ratio));
                    gripperJaw.position.y = 0.255 + (1 - r) * 0.055;
                },
                setOutboardOpen: function (ratio) {
                    const r = Math.max(0, Math.min(1, ratio));
                    obPivot.rotation.z = (opts.outboardDir || 1) * r * 1.15;
                },
                setStripper: function (ratio) {
                    if (!stripperPusher) return;
                    const r = Math.max(0, Math.min(1, ratio));
                    stripperPusher.position.z = r * 1.35;
                }
            };
        }

        // ------------------------------------------------------------
        // 4. 詳細ベルトラッパー（スイング・上下アーム独立開閉・ベルト張力シリンダー）
        // ------------------------------------------------------------
        function createDetailedBeltWrapper(reelX, sideSign, eqId) {
            const root = new THREE.Group();
            const engagedX = reelX;
            const retractedX = reelX + sideSign * 1.55;

            root.add(makeBox(2.4, 0.08, 1.55, mats.darkSteel, reelX + sideSign * 1.25, 0.04, 0));

            const carriage = new THREE.Group();
            carriage.position.set(retractedX, 0, 0);
            carriage.add(makeBox(0.95, 0.58, 1.50, mats.frameTeal, sideSign * 0.55, 0.34, 0));

            // スイングフレーム
            const swingBody = new THREE.Group();
            swingBody.position.set(sideSign * 0.42, REEL_Y, 0);
            swingBody.add(makeBox(0.22, 0.92, 1.46, mats.frameBlue, 0, 0, 0));

            // 上アーム（独立旋回）
            const upperArmPivot = new THREE.Group();
            upperArmPivot.position.set(0, 0.42, 0);
            upperArmPivot.add(makeBox(0.98, 0.14, 1.44, mats.safetyYellow, -sideSign * 0.45, 0, 0));
            upperArmPivot.add(makeZRoll(0.08, 1.24, mats.chromeRoll, -sideSign * 0.85, -0.06, 0, 14));
            swingBody.add(upperArmPivot);

            // 下アーム（独立旋回）
            const lowerArmPivot = new THREE.Group();
            lowerArmPivot.position.set(0, -0.42, 0);
            lowerArmPivot.add(makeBox(0.98, 0.14, 1.44, mats.safetyYellow, -sideSign * 0.45, 0, 0));
            lowerArmPivot.add(makeZRoll(0.08, 1.24, mats.chromeRoll, -sideSign * 0.85, 0.06, 0, 14));
            swingBody.add(lowerArmPivot);

            // ベルト張力調整シリンダー＆テンションプーリー
            const tensionCyl = makeBox(0.32, 0.14, 0.14, mats.safetyOrange, sideSign * 0.18, 0, 0.55);
            const tensionPulley = makeZRoll(0.09, 1.20, mats.brass, sideSign * 0.24, 0, 0, 14);
            const beltMesh = makeBox(0.045, 0.72, 1.14, mats.rubberBelt, -sideSign * 0.76, 0, 0);
            swingBody.add(tensionCyl, tensionPulley, beltMesh);

            carriage.add(swingBody);
            root.add(carriage);
            tag(root, eqId);
            scene.add(root);

            return {
                setPose: function (engageRatio, armsRatio, tensionRatio) {
                    const e = Math.max(0, Math.min(1, engageRatio));
                    const a = Math.max(0, Math.min(1, armsRatio));
                    const t = Math.max(0, Math.min(1, tensionRatio));
                    carriage.position.x = retractedX + (engagedX - retractedX) * e;
                    // アーム開閉（0で開、1で閉抱込）
                    upperArmPivot.rotation.z = sideSign * (1 - a) * 0.48;
                    lowerArmPivot.rotation.z = -sideSign * (1 - a) * 0.48;
                    // 張力プーリー変位
                    tensionPulley.position.x = sideSign * (0.18 + t * 0.22);
                    beltMesh.scale.y = 0.88 + a * 0.14;
                }
            };
        }

        // ------------------------------------------------------------
        // 5. スリーブ挿入装置（LTR / RTR 外側横から旋回＋Z軸油圧プッシャー）
        // ------------------------------------------------------------
        function createSleeveInserter(reelX, sideSign, eqId) {
            const root = new THREE.Group();
            // 台座はリール斜め前横（X = reelX + sideSign*1.3, Z = +1.85）
            const pivot = new THREE.Group();
            pivot.position.set(reelX + sideSign * 1.25, 0, 1.85);
            root.add(makeBox(0.55, 0.25, 0.55, mats.darkSteel, reelX + sideSign * 1.25, 0.125, 1.85));

            // 旋回アーム（待機時は斜め外向き、挿入時はリール軸心 X=reelX へ旋回）
            const armGroup = new THREE.Group();
            armGroup.position.set(-sideSign * 1.25, REEL_Y, 0);
            armGroup.add(makeBox(1.45, 0.18, 0.24, mats.frameTeal, sideSign * 0.62, -0.35, 0));
            armGroup.add(makeBox(0.24, 0.55, 0.24, mats.frameTeal, sideSign * 1.25, -0.58, 0));

            // プッシャーヘッド＆装着スリーブ
            const pusherHead = new THREE.Group();
            pusherHead.position.set(0, 0, 0);
            pusherHead.add(makeZRoll(0.18, 0.28, mats.safetyOrange, 0, 0, 0.25, 18));
            const sleeveMesh = new THREE.Mesh(
                new THREE.CylinderGeometry(0.275, 0.275, 1.28, 24, 1, true),
                new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide })
            );
            sleeveMesh.rotation.x = Math.PI / 2;
            sleeveMesh.position.set(0, 0, -0.52);
            pusherHead.add(sleeveMesh);
            armGroup.add(pusherHead);

            pivot.add(armGroup);
            root.add(pivot);
            tag(root, eqId);
            scene.add(root);

            return {
                setPose: function (swingNorm, pushNorm) {
                    const sw = Math.max(0, Math.min(1, swingNorm));
                    const pu = Math.max(0, Math.min(1, pushNorm));
                    // sw=0: 外側退避回転 / sw=1: リール軸心一致
                    pivot.rotation.y = sideSign * (1 - sw) * 0.85;
                    pusherHead.position.z = -pu * 1.25;
                }
            };
        }

        // ------------------------------------------------------------
        // 6. POR スナバーロール ＆ 先端口出し装置（スイング＋昇降ピラー分離）
        // ------------------------------------------------------------
        const porSnubberG = new THREE.Group();
        porSnubberG.position.set(-11.5, 0, 0);
        porSnubberG.add(makeBox(0.35, 1.65, 0.28, mats.darkSteel, -0.85, 0.825, -0.85));
        const snubberArm = new THREE.Group();
        snubberArm.position.set(-0.85, 1.65, 0);
        snubberArm.add(makeBox(0.95, 0.16, 0.22, mats.safetyOrange, 0.45, 0.25, -0.65));
        snubberArm.add(makeZRoll(0.11, 1.22, mats.rubberBelt, 0.85, 0.35, 0, 18));
        porSnubberG.add(snubberArm);
        tag(porSnubberG, 'por_snubber');
        scene.add(porSnubberG);

        const porPeelerG = new THREE.Group();
        porPeelerG.position.set(-10.25, 0, 0);
        // ベース＆ガイドピラー
        porPeelerG.add(makeBox(0.42, 0.16, 1.2, mats.darkSteel, 0, 0.08, 0));
        const peelerPillar = new THREE.Group();
        peelerPillar.position.set(0, 0.16, 0);
        peelerPillar.add(makeBox(0.24, 1.25, 0.24, mats.frameBlue, 0, 0.625, 0.58));
        peelerPillar.add(makeBox(0.24, 1.25, 0.24, mats.frameBlue, 0, 0.625, -0.58));
        // ピラー上スイングナイフアーム
        const peelerSwing = new THREE.Group();
        peelerSwing.position.set(0, 1.22, 0);
        peelerSwing.add(makeBox(0.75, 0.12, 1.05, mats.safetyYellow, -0.35, 0, 0));
        peelerSwing.add(makeBox(0.25, 0.05, 0.96, mats.chromeRoll, -0.78, -0.02, 0));
        peelerPillar.add(peelerSwing);
        porPeelerG.add(peelerPillar);
        tag(porPeelerG, 'por_peeler');
        scene.add(porPeelerG);

        // ------------------------------------------------------------
        // 7. 左右機器（ラフ/フィニッシュワイパー・X線・形状ロール+モーター・デフレクター+モーター）
        // ------------------------------------------------------------
        function createSideLineUnits(sideSign) {
            const prefix = sideSign < 0 ? 'left_' : 'right_';

            // 7-1. ラフワイパーロール (X = ±1.65)
            const roughG = new THREE.Group();
            roughG.position.set(sideSign * 1.65, 0, 0);
            roughG.add(makeBox(0.26, 1.65, 0.16, mats.darkSteel, 0, 0.825, 0.82));
            roughG.add(makeBox(0.26, 1.65, 0.16, mats.darkSteel, 0, 0.825, -0.82));
            const rTop = makeZRoll(0.085, ROLL_LEN, mats.rubberBelt, 0, PASSLINE_Y + 0.095, 0, 18);
            const rBot = makeZRoll(0.085, ROLL_LEN, mats.rubberBelt, 0, PASSLINE_Y - 0.095, 0, 18);
            roughG.add(rTop, rBot);
            rotatingRolls.push({ mesh: rTop, radius: 0.085, inverted: true }, { mesh: rBot, radius: 0.085 });
            tag(roughG, prefix + 'rough_wiper');
            scene.add(roughG);

            // 7-2. フィニッシュワイパーロール＆エアナイフ (X = ±2.10)
            const finishG = new THREE.Group();
            finishG.position.set(sideSign * 2.10, 0, 0);
            finishG.add(makeBox(0.28, 1.72, 0.18, mats.frameBlue, 0, 0.86, 0.84));
            finishG.add(makeBox(0.28, 1.72, 0.18, mats.frameBlue, 0, 0.86, -0.84));
            const fTop = makeZRoll(0.075, ROLL_LEN, mats.imr1Roll, 0, PASSLINE_Y + 0.085, 0, 18);
            const fBot = makeZRoll(0.075, ROLL_LEN, mats.imr1Roll, 0, PASSLINE_Y - 0.085, 0, 18);
            finishG.add(fTop, fBot);
            // 高圧エアナイフノズル上下
            finishG.add(makeBox(0.12, 0.08, 1.48, mats.pipeCoolantSupply, sideSign * 0.16, PASSLINE_Y + 0.16, 0));
            finishG.add(makeBox(0.12, 0.08, 1.48, mats.pipeCoolantSupply, sideSign * 0.16, PASSLINE_Y - 0.16, 0));
            rotatingRolls.push({ mesh: fTop, radius: 0.075, inverted: true }, { mesh: fBot, radius: 0.075 });
            tag(finishG, prefix + 'finish_wiper');
            scene.add(finishG);

            // 7-3. X線板厚計 (X = ±2.70)
            const xrayG = new THREE.Group();
            xrayG.position.set(sideSign * 2.70, 0, 0);
            xrayG.add(makeBox(0.45, 2.25, 0.42, mats.safetyYellow, 0, 1.125, -1.18));
            xrayG.add(makeBox(0.38, 0.22, 1.58, mats.safetyYellow, 0, PASSLINE_Y + 0.48, -0.45));
            xrayG.add(makeBox(0.38, 0.22, 1.58, mats.safetyYellow, 0, PASSLINE_Y - 0.48, -0.45));
            xrayG.add(makeBox(0.24, 0.24, 0.28, mats.darkSteel, 0, PASSLINE_Y + 0.30, 0));
            xrayG.add(makeBox(0.24, 0.24, 0.28, mats.darkSteel, 0, PASSLINE_Y - 0.30, 0));
            xrayG.add(makeBox(0.08, 0.08, 0.08, mats.ledAmber, 0, PASSLINE_Y + 0.62, -0.2));
            tag(xrayG, prefix + 'xray');
            scene.add(xrayG);

            // 7-4. 形状計ロール（多分割センサーローター＋小型駆動モーター: X = ±3.40）
            const shapeG = new THREE.Group();
            shapeG.position.set(sideSign * 3.40, 0, 0);
            shapeG.add(makeBox(0.38, 1.54, 0.22, mats.frameTeal, 0, 0.77, 0.88));
            shapeG.add(makeBox(0.38, 1.54, 0.22, mats.frameTeal, 0, 0.77, -0.88));
            const shapeRoll = makeZRoll(0.145, ROLL_LEN, mats.chromeRoll, 0, PASSLINE_Y - 0.145, 0, 24);
            addMark(shapeRoll, 0.14, ROLL_LEN * 0.505, mats.safetyOrange);
            // 分割ゾーンリング表現
            for (let z = -0.60; z <= 0.60; z += 0.15) {
                shapeRoll.add(makeZRoll(0.148, 0.025, mats.brass, 0, 0, z, 18));
            }
            shapeG.add(shapeRoll);
            rotatingRolls.push({ mesh: shapeRoll, radius: 0.145 });
            // 形状計ロール両端ピローブロック軸受＋冷却フィン付小型補助駆動モーター
            const pbS1 = makePillowBlock(0.08, mats.darkSteel, mats.brass);
            pbS1.position.set(0, PASSLINE_Y - 0.145, 0.88);
            const pbS2 = makePillowBlock(0.08, mats.darkSteel, mats.brass);
            pbS2.position.set(0, PASSLINE_Y - 0.145, -0.88);
            shapeG.add(pbS1, pbS2);
            shapeG.add(makeBoltedFlange(0.09, 0.22, 6, mats.brass, mats.darkSteel));
            shapeG.children[shapeG.children.length - 1].position.set(0, PASSLINE_Y - 0.145, -1.08);
            const sMot = makeCoolingMotor(0.15, 0.44, mats.motorBody, mats.darkSteel);
            sMot.position.set(0, PASSLINE_Y - 0.145, -1.40);
            shapeG.add(sMot);
            shapeG.add(makeBox(0.34, 0.95, 0.34, mats.darkSteel, 0, 0.475, -1.40));
            tag(shapeG, prefix + 'shape_roll');
            scene.add(shapeG);

            // 7-5. デフレクターロール＆ビリーロール（ピローブロック軸受＋冷却フィン付小型駆動モーター: X = ±4.20）
            const defG = new THREE.Group();
            defG.position.set(sideSign * 4.20, 0, 0);
            defG.add(makeBox(0.68, 1.58, 0.26, mats.frameBlue, 0, 0.79, 0.90));
            defG.add(makeBox(0.68, 1.58, 0.26, mats.frameBlue, 0, 0.79, -0.90));
            const pbD1 = makePillowBlock(0.11, mats.darkSteel, mats.brass);
            pbD1.position.set(0, PASSLINE_Y - 0.28, 0.90);
            const pbD2 = makePillowBlock(0.11, mats.darkSteel, mats.brass);
            pbD2.position.set(0, PASSLINE_Y - 0.28, -0.90);
            defG.add(pbD1, pbD2);
            const defRoll = makeZRoll(0.28, ROLL_LEN, mats.chromeRoll, 0, PASSLINE_Y - 0.28, 0, 26);
            addMark(defRoll, 0.27, ROLL_LEN * 0.505, mats.darkSteel);
            defG.add(defRoll);
            rotatingRolls.push({ mesh: defRoll, radius: 0.28 });
            const billyRoll = makeZRoll(0.11, ROLL_LEN * 0.94, mats.imr1Roll, -sideSign * 0.18, PASSLINE_Y + 0.13, 0, 18);
            defG.add(billyRoll);
            rotatingRolls.push({ mesh: billyRoll, radius: 0.11, inverted: true });
            const dCoup = makeBoltedFlange(0.11, 0.26, 6, mats.brass, mats.darkSteel);
            dCoup.position.set(0, PASSLINE_Y - 0.28, -1.14);
            const dMot = makeCoolingMotor(0.20, 0.54, mats.motorBody, mats.darkSteel);
            dMot.position.set(0, PASSLINE_Y - 0.28, -1.54);
            defG.add(dCoup, dMot);
            defG.add(makeBox(0.42, 0.92, 0.48, mats.darkSteel, 0, 0.46, -1.54));
            tag(defG, prefix + 'deflector');
            scene.add(defG);

            return {
                setWiperGap: function (closedRatio) {
                    const g = (1 - Math.max(0, Math.min(1, closedRatio))) * 0.07;
                    rTop.position.y = PASSLINE_Y + 0.095 + g;
                    rBot.position.y = PASSLINE_Y - 0.095 - g;
                    fTop.position.y = PASSLINE_Y + 0.085 + g;
                    fBot.position.y = PASSLINE_Y - 0.085 - g;
                }
            };
        }

        // ------------------------------------------------------------
        // 8. 一般センサー群（光電・近接・リミットSW・エンコーダ）
        // ------------------------------------------------------------
        const sensorGroup = new THREE.Group();
        // 通板光電センサーポスト（各所）
        [-9.6, -5.2, -1.4, 1.4, 5.2].forEach(function (sx) {
            sensorGroup.add(makeBox(0.08, 1.85, 0.08, mats.darkSteel, sx, 0.925, 0.88));
            sensorGroup.add(makeBox(0.12, 0.12, 0.12, mats.ledAmber, sx, PASSLINE_Y + 0.15, 0.88));
        });
        // コイルカー近接リミットスイッチ（正面ピット沿い）
        [-11.5, -6.6, 6.6].forEach(function (rx) {
            sensorGroup.add(makeBox(0.10, 0.16, 0.14, mats.ledGreen, rx + 0.72, 0.14, 1.4));
            sensorGroup.add(makeBox(0.10, 0.16, 0.14, mats.ledGreen, rx + 0.72, 0.14, 6.1));
        });
        tag(sensorGroup, 'line_sensors');
        scene.add(sensorGroup);

        // ============================================================
        // 全インスタンス生成
        // ============================================================
        const entryScaleSkid = createScaleSkid(-11.5, 'entry_skid_scale');
        const entryCoilCar = createFrontCoilCar(-11.5, 6.4, 0, 'entry_coil_car', false);
        const porReel = createDetailedReel(-11.5, 'por', { outboardId: 'por_outboard', outboardDir: -1, hasGripper: false });

        // ピンチロール＆通板ガイド (X = -9.0)
        const pinchGroup = new THREE.Group();
        pinchGroup.position.set(-9.0, 0, 0);
        pinchGroup.add(makeBox(0.62, 2.05, 0.24, mats.frameBlue, 0, 1.025, 0.88));
        pinchGroup.add(makeBox(0.62, 2.05, 0.24, mats.frameBlue, 0, 1.025, -0.88));
        const pinchUpper = makeZRoll(0.13, ROLL_LEN, mats.chromeRoll, 0, PASSLINE_Y + 0.14, 0, 20);
        const pinchLower = makeZRoll(0.13, ROLL_LEN, mats.chromeRoll, 0, PASSLINE_Y - 0.14, 0, 20);
        addMark(pinchUpper, 0.125, ROLL_LEN * 0.505, mats.darkSteel);
        addMark(pinchLower, 0.125, ROLL_LEN * 0.505, mats.darkSteel);
        pinchGroup.add(pinchUpper, pinchLower);
        pinchGroup.add(makeBox(2.4, 0.06, 1.38, mats.darkSteel, 1.25, PASSLINE_Y - 0.06, 0));
        tag(pinchGroup, 'pinch_roll');
        scene.add(pinchGroup);
        rotatingRolls.push({ mesh: pinchUpper, radius: 0.13, inverted: true }, { mesh: pinchLower, radius: 0.13 });

        // LTR 側
        const ltrReel = createDetailedReel(-6.6, 'ltr', {
            outboardId: 'ltr_outboard',
            outboardDir: -1,
            stripperId: 'ltr_stripper',
            hasGripper: true
        });
        const leftBeltWrapper = createDetailedBeltWrapper(-6.6, -1, 'left_belt_wrapper');
        const leftCoilCar = createFrontCoilCar(-6.6, 6.4, 0, 'left_coil_car', true);
        const ltrSleeveInserter = createSleeveInserter(-6.6, -1, 'ltr_sleeve_inserter');
        const leftSideUnits = createSideLineUnits(-1);

        // RTR 側
        const rightSideUnits = createSideLineUnits(1);
        const rtrReel = createDetailedReel(6.6, 'rtr', {
            outboardId: 'rtr_outboard',
            outboardDir: 1,
            stripperId: 'rtr_stripper',
            hasGripper: true
        });
        const rightBeltWrapper = createDetailedBeltWrapper(6.6, 1, 'right_belt_wrapper');
        const rightCoilCar = createFrontCoilCar(6.6, 6.4, 0, 'right_coil_car', false);
        const exitScaleSkid = createScaleSkid(6.6, 'exit_skid_scale');
        const rtrSleeveInserter = createSleeveInserter(6.6, 1, 'rtr_sleeve_inserter');

        function setPorSnubber(engageNorm) {
            const r = Math.max(0, Math.min(1, engageNorm));
            snubberArm.rotation.z = (1 - r) * 0.55;
        }

        function setPorPeeler(pillarNorm, swingNorm) {
            const p = Math.max(0, Math.min(1, pillarNorm));
            const s = Math.max(0, Math.min(1, swingNorm));
            peelerPillar.position.y = 0.16 + p * 0.55;
            peelerSwing.rotation.z = (1 - s) * -0.55;
        }

        function rotateLineRolls(dt, surfaceSpeed, dir) {
            if (!surfaceSpeed || !dir) return;
            const v = surfaceSpeed * dir;
            rotatingRolls.forEach(function (r) {
                const a = (v / r.radius) * dt;
                r.mesh.rotation.z += r.inverted ? a : -a;
            });
        }

        return {
            entryScaleSkid: entryScaleSkid,
            exitScaleSkid: exitScaleSkid,
            porReel: porReel,
            ltrReel: ltrReel,
            rtrReel: rtrReel,
            entryCoilCar: entryCoilCar,
            leftCoilCar: leftCoilCar,
            rightCoilCar: rightCoilCar,
            leftBeltWrapper: leftBeltWrapper,
            rightBeltWrapper: rightBeltWrapper,
            ltrSleeveInserter: ltrSleeveInserter,
            rtrSleeveInserter: rtrSleeveInserter,
            leftSideUnits: leftSideUnits,
            rightSideUnits: rightSideUnits,
            setPorSnubber: setPorSnubber,
            setPorPeeler: setPorPeeler,
            rotateLineRolls: rotateLineRolls
        };
    }

    global.ZRM.buildEntryAndReels = buildEntryAndReels;
})(window);
