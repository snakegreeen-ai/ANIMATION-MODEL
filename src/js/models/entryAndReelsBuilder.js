/**
 * V6 ZRM 入側・リール設備ビルダー
 * ・コイルカー（ピット走行・多段昇降）／計量器付きスキッド
 * ・リール（4分割拡縮マンドレル・溶接減速機・スイング式先端支持・押出しプレート）
 * ・ベルトラッパー（無端ベルト式）／スリーブ挿入装置／スナバーロール／口出し装置
 * ライン計測・ロール類は zrmLineUnitsBuilder.js が担当する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildEntryAndReels(scene, mats) {
        const Z = global.ZRM;
        const L = Z.ZRM_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const REEL_Y = L.REEL_Y;            // ペイオフリール
        const TR_Y = L.TR_Y;                // 左右テンションリール（下巻き）
        const BARREL = 1.45;
        const lineUnits = Z.buildZrmLineUnits(scene, mats);

        function addStatic(group, id) {
            Z.compactGroup(group);
            tag(group, id);
            scene.add(group);
            return group;
        }

        // ------------------------------------------------------------
        // 1. コイルスキッド（ロードセル計量）とコイルカー
        // ------------------------------------------------------------
        function createScaleSkid(x, id) {
            return addStatic(Z.buildScaleSkid(mats, x, L.SKID_Z, L.SKID_CY, L.COIL_R, true), id);
        }

        /** minR: 受け取るコイルの最小半径（小さいほどサドルを高く上げる） */
        function createReelCar(x, id, reelY, minR, low) {
            const root = new THREE.Group();
            const pit = new THREE.Group();
            Z.addCarPit(pit, mats, x, L.PIT_Z0, L.PIT_Z1, L.PIT_DEPTH, L.PIT_HALF_W);
            Z.compactGroup(pit);
            root.add(pit);
            const car = Z.createCoilCar(mats, { pit: L.PIT_DEPTH, saddleLen: 1.02, reach: Z.saddleApexFor(L.LIFT_Y, minR || L.COIL_R), low: low });     // 低いリールの台車も、スキッドを越える高さまで上げる
            car.group.position.x = x;
            root.add(car.group);
            tag(root, id);
            scene.add(root);
            return {
                root: root,
                car: car,
                atReel: 0,              // リール側へ寄った割合（0=スキッド、1=リール）。スナバーロールとの連動に使う
                /**
                 * zNorm 0=スキッド / 1=リール、liftNorm 0=最下降 / 1=リール芯高さ
                 * coilR: 載せるコイルの半径（省略時は最大径）、onSkid=false: スキッドに載らず台車の上に残る
                 * raise: リール芯高さから、スキッドを越える高さまで上げる割合（0〜1）。負の値は、リール芯より下げる
                 */
                setPose: function (zNorm, liftNorm, coilR, onSkid, raise) {
                    const r = isFinite(coilR) && coilR > 0 ? Math.min(L.COIL_R, coilR) : L.COIL_R;
                    const rest = Z.skidRestY(L.SKID_CY, L.COIL_R, r);
                    const zn = clamp01(zNorm);
                    this.atReel = zn;
                    const ln = clamp01(liftNorm);
                    const z = L.SKID_Z * (1 - zn);
                    car.setZ(z);
                    const table = car.setTable(car.low + (Z.saddleApexFor(reelY, r) - car.low) * ln + (L.LIFT_Y - reelY) * Math.max(-1, Math.min(1, raise || 0)));
                    const carried = table + r / Math.cos(Z.SADDLE_ANGLE);
                    // スキッド上では、サドルが接触するまでコイルはスキッドに載ったまま
                    const coilY = zn < 0.02 && onSkid !== false ? Math.max(rest, carried) : carried;
                    return { x: x, z: z, liftY: table - car.low, coilY: coilY, onSaddle: carried >= coilY - 1e-6 };
                }
            };
        }

        // ------------------------------------------------------------
        // 2. リール（マンドレル・減速機・先端支持・押出しプレート）
        // ------------------------------------------------------------
        function createReel(x, id, opts) {
            const reelY = opts.reelY;
            const caseH = reelY + 0.64;
            const g = new THREE.Group();
            g.position.x = x;
            const body = new THREE.Group();
            const gc = Z.buildGearcase(mats, { w: 1.24, h: caseH, d: 1.0, shaftY: reelY, bearingR: 0.33, mat: mats.frameBlue });
            gc.position.z = -1.65;
            body.add(gc);
            // 前面の軸受張出し（片持ちマンドレルの根元を支える）
            body.add(zroll(0.30, 0.10, mats.frameBlue, 0, reelY, -1.12, 40));
            // 拡縮用ロータリー油圧シリンダー＋回転継手＋ホース
            body.add(zroll(0.20, 0.34, mats.safetyOrange, 0, reelY, -2.40, 32), zroll(0.225, 0.04, mats.darkSteel, 0, reelY, -2.24, 32), zroll(0.075, 0.18, mats.brass, 0, reelY, -2.62, 20));
            [-1, 1].forEach(function (s) {
                body.add(Z.makeHose([[s * 0.07, reelY, -2.66], [s * 0.34, reelY + 0.10, -2.70], [s * 0.60, 0.70, -2.50], [s * 0.66, 0.10, -2.36]], 0.017, mats.hoseRubber, 20));
            });
            // 潤滑油配管とオイルゲージ
            body.add(Z.makePipeRun([[0.30, caseH + 0.04, -1.40], [0.30, caseH + 0.18, -1.40], [0.78, caseH + 0.18, -1.40], [0.78, 0.10, -1.40]], 0.020, mats.airPipe));
            Z.compactGroup(body);
            g.add(body);

            const mandrel = Z.createMandrel(mats, { radius: L.MANDREL_R, length: BARREL, backLen: 0.62, gripper: opts.gripper, gripDir: opts.gripDir });
            const drumGroup = mandrel.group;
            drumGroup.position.set(0, reelY, 0);
            let reelSleeve = null;
            if (opts.gripper) {
                reelSleeve = new THREE.Mesh(new THREE.CylinderGeometry(L.SLEEVE_R, L.SLEEVE_R, 1.27, 48, 1, true), mats.sleeveSkin);
                reelSleeve.rotation.x = Math.PI / 2;
                reelSleeve.visible = false;
                drumGroup.add(reelSleeve);
            }
            g.add(drumGroup);
            tag(g, id);
            scene.add(g);

            const support = Z.createOutboardSupport(mats, reelY, opts.supportDir, opts.supportReach, opts.supportOpen, opts.supportPivot);
            support.group.position.set(x, 0, 0.90);
            tag(support.group, opts.outboardId);
            scene.add(support.group);

            let pusher = null;
            if (opts.stripperId) {
                const sg = new THREE.Group();
                sg.position.set(x, reelY, -0.96);
                const fixed = new THREE.Group();
                [-1, 1].forEach(function (s) {
                    fixed.add(zroll(0.072, 1.52, mats.safetyOrange, s * 0.86, 0, -0.86, 24), zroll(0.088, 0.06, mats.darkSteel, s * 0.86, 0, -0.12, 24), zroll(0.088, 0.06, mats.darkSteel, s * 0.86, 0, -1.60, 24));
                    [-0.40, -1.10].forEach(function (z) { fixed.add(box(0.26, 0.10, 0.12, mats.frameBlue, s * 0.72, 0, z)); });
                });
                Z.compactGroup(fixed);
                pusher = new THREE.Group();
                const ring = new THREE.Shape();
                ring.absarc(0, 0, 0.50, 0, Math.PI * 2, false);
                const hole = new THREE.Path();
                hole.absarc(0, 0, 0.300, 0, Math.PI * 2, true);
                ring.holes.push(hole);
                const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.05, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelOffset: -0.006, bevelSegments: 1, curveSegments: 40 });
                rg.translate(0, 0, -0.025);
                pusher.add(new THREE.Mesh(rg, mats.safetyYellow));
                [-1, 1].forEach(function (s) {
                    pusher.add(Z.makePlate([[s * 0.40, -0.20], [s * 0.40, 0.20], [s * 0.94, 0.09], [s * 0.94, -0.09]], 0.05, mats.safetyYellow, 0, 0, 0));
                    pusher.add(zroll(0.040, 1.50, mats.workRoll, s * 0.86, 0, -0.76, 20), zroll(0.062, 0.05, mats.darkSteel, s * 0.86, 0, 0.045, 18));
                    [35, 90, 145].forEach(function (a) {
                        const r = a * Math.PI / 180 * s;
                        pusher.add(box(0.11, 0.05, 0.046, mats.urethane, Math.cos(r) * 0.40, Math.sin(r) * 0.40, 0.050));
                    });
                });
                Z.compactGroup(pusher);
                sg.add(fixed, pusher);
                tag(sg, opts.stripperId);
                scene.add(sg);
            }
            return {
                drumGroup: drumGroup,
                setExpand: mandrel.setExpand,
                setGripper: mandrel.setGripper,
                setOutboardOpen: support.setOpen,
                /** 0=後退限 / 1=前進限（ストローク1.45m） */
                setStripper: function (v) { if (pusher) pusher.position.z = clamp01(v) * 1.45; },
                /** 押出しプレート前面のZ（コイル後端が当たる位置） */
                stripperFaceZ: function () { return pusher ? -0.96 + pusher.position.z + 0.05 : NaN; },
                /** スリーブ（紙管・鋼製筒）が装着済みか */
                setSleeve: function (on) { if (reelSleeve) reelSleeve.visible = Boolean(on); },
                hasSleeve: function () { return Boolean(reelSleeve && reelSleeve.visible); }
            };
        }

        // ------------------------------------------------------------
        // 3. スリーブ挿入装置（旋回コラム＋多段プッシャー）
        // ------------------------------------------------------------
        function createSleeveInserter(reelX, side, id) {
            const root = new THREE.Group();
            const ax = 1.75;
            const az = 2.05;
            root.position.set(reelX + side * ax, 0, az);
            const base = new THREE.Group();
            base.add(box(0.72, 0.08, 0.72, mats.darkSteel, 0, 0.04, 0), post(0.19, 0.62, mats.frameTeal, 0, 0.38, 0, 28), post(0.25, 0.07, mats.galvSteel, 0, 0.70, 0, 32));
            for (let i = 0; i < 4; i++) {
                const a = Math.PI / 4 + i * Math.PI / 2;
                const rib = Z.makePlate([[0.17, 0.08], [0.33, 0.08], [0.17, 0.46]], 0.025, mats.frameTeal);
                rib.rotation.y = a;
                base.add(rib, post(0.022, 0.06, mats.galvSteel, Math.cos(a) * 0.43, 0.10, Math.sin(a) * 0.43, 8));
            }
            const mt = Z.makeCoolingMotor(0.075, 0.22, mats.motorBody, mats.darkSteel);
            mt.position.set(side * 0.27, 0.58, 0.05);
            base.add(mt);
            Z.compactGroup(base);
            root.add(base);

            const turret = new THREE.Group();
            root.add(turret);
            const arm = new THREE.Group();
            const s = -side;                       // 旋回中心からリールへ向かう向き
            arm.add(post(0.16, 0.10, mats.safetyYellow, 0, 0.78, 0, 28));
            [-0.13, 0.13].forEach(function (z) {
                arm.add(Z.makePlate([[-s * 0.20, 0.72], [s * 0.35, 0.72], [s * (ax + 0.10), TR_Y - 0.42], [s * (ax + 0.10), TR_Y - 0.30], [s * 0.10, 0.98], [-s * 0.20, 0.98]], 0.035, mats.safetyYellow, 0, 0, z));
            });
            // リール芯上のV受け（スリーブの下を支えるローラー台）と案内梁
            arm.add(box(0.20, 0.10, 1.30, mats.safetyYellow, s * ax, TR_Y - 0.40, 0.02));
            [-0.40, 0.40].forEach(function (z) {
                [-1, 1].forEach(function (k) {
                    arm.add(zroll(0.035, 0.09, mats.urethane, s * ax + k * 0.13, TR_Y - 0.285, z, 18));
                    arm.add(box(0.05, 0.10, 0.06, mats.darkSteel, s * ax + k * 0.12, TR_Y - 0.34, z));
                });
            });
            // 多段プッシャーの本体（マンドレルと干渉しないよう芯から横へずらして配置）
            const cx = s * (ax + 0.46);
            arm.add(zroll(0.095, 0.92, mats.safetyOrange, cx, TR_Y, 1.24, 28), zroll(0.115, 0.06, mats.darkSteel, cx, TR_Y, 0.81, 28));
            arm.add(box(0.12, 0.12, 0.86, mats.safetyYellow, s * ax, TR_Y - 0.41, 1.06));
            [0.98, 1.46].forEach(function (z) {
                arm.add(box(0.60, 0.09, 0.08, mats.safetyYellow, s * (ax + 0.23), TR_Y - 0.41, z), box(0.10, 0.36, 0.06, mats.safetyYellow, cx, TR_Y - 0.24, z));
            });
            arm.add(Z.makeHose([[cx, TR_Y - 0.10, 1.62], [s * (ax + 0.1), 0.80, 1.40], [s * 1.0, 0.70, 0.5], [s * 0.2, 0.80, 0.16]], 0.016, mats.hoseRubber, 20));
            Z.compactGroup(arm);
            turret.add(arm);
            const stages = [0.078, 0.060, 0.043].map(function (r) {
                const st = zroll(r, 0.90, mats.workRoll, cx, TR_Y, 1.23, 22);
                turret.add(st);
                return st;
            });
            const head = new THREE.Group();
            // スリーブ端面を押す環状プレート（中央はマンドレル先端が通る）
            const ringShape = new THREE.Shape();
            ringShape.absarc(0, 0, 0.345, 0, Math.PI * 2, false);
            const ringHole = new THREE.Path();
            ringHole.absarc(0, 0, 0.262, 0, Math.PI * 2, true);
            ringShape.holes.push(ringHole);
            const ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.045, bevelEnabled: false, curveSegments: 40 });
            const ringMesh = new THREE.Mesh(ringGeo, mats.safetyYellow);
            ringMesh.position.z = 0.638;
            head.add(ringMesh, box(0.20, 0.16, 0.045, mats.safetyYellow, s * 0.42, 0, 0.660), zroll(0.055, 0.12, mats.darkSteel, s * 0.46, 0, 0.72, 18));
            // スリーブ（内径508mmの薄肉円筒）
            const sleeve = new THREE.Group();
            const tube = new THREE.Mesh(new THREE.CylinderGeometry(L.SLEEVE_R, L.SLEEVE_R, 1.27, 48, 1, true), mats.sleeveSkin || mats.lineWhite);
            tube.rotation.x = Math.PI / 2;
            const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.257, 0.257, 1.27, 48, 1, true), mats.sleeveInner || mats.lineWhite);
            inner.rotation.x = Math.PI / 2;
            const lip = [-0.635, 0.635].map(function (z) {
                const m = new THREE.Mesh(new THREE.RingGeometry(0.257, L.SLEEVE_R, 48), mats.sleeveInner || mats.lineWhite);
                m.position.z = z;
                return m;
            });
            sleeve.add(tube, inner, lip[0], lip[1]);
            head.add(sleeve);
            head.position.set(s * ax, TR_Y, 0);
            turret.add(head);
            tag(root, id);
            scene.add(root);
            function setPose(swingNorm, pushNorm) {
                const sw = clamp01(swingNorm);
                const pu = clamp01(pushNorm);
                turret.rotation.y = side * (1 - sw) * 1.50;
                head.position.z = -pu * az;
                stages.forEach(function (st, i) { st.position.z = 1.23 - pu * az * (i + 1) / 3; });
                // 差し込んだスリーブはマンドレルに残るため、後退時は搬送側を消す
                return { swing: sw, push: pu };
            }
            setPose(0, 0);
            return {
                setPose: setPose,
                /** スリーブを搬送側が持っているか（装着後はリール側で表示） */
                setLoaded: function (on) { sleeve.visible = Boolean(on); }
            };
        }

        // ------------------------------------------------------------
        // 4. POR スナバーロール（コイル径に追従）
        // ------------------------------------------------------------
        const snG = new THREE.Group();
        snG.position.x = L.POR_X;
        const snP = [-1.18, REEL_Y + 0.92];
        const snArmL = 1.12;
        const snR = 0.11;
        const snCol = new THREE.Group();
        snCol.add(box(0.56, 0.07, 0.56, mats.darkSteel, snP[0], 0.035, -1.26));
        snCol.add(Z.makePlate([[-0.22, 0], [0.22, 0], [0.14, snP[1] + 0.18], [-0.14, snP[1] + 0.18]], 0.24, mats.frameTeal, snP[0], 0.06, -1.26));
        snCol.add(zroll(0.13, 0.20, mats.frameTeal, snP[0], snP[1], -1.06, 28));
        snCol.add(box(0.36, 0.10, 0.10, mats.frameTeal, snP[0] - 0.24, snP[1] - 0.92, -1.26));
        Z.compactGroup(snCol);
        const snArm = new THREE.Group();
        snArm.position.set(snP[0], snP[1], 0);
        snArm.add(zroll(0.070, 1.74, mats.safetyYellow, 0, 0, -0.13, 24));
        [-0.68, 0.68].forEach(function (z) {
            snArm.add(Z.makeArmPlate([[0, 0], [snArmL * 0.5, 0.05], [snArmL, 0]], 0.18, 0.11, 0.045, mats.safetyYellow, z));
            snArm.add(zroll(0.055, 0.07, mats.darkSteel, snArmL, 0, z, 18));
        });
        snArm.add(zroll(0.045, 1.32, mats.safetyYellow, snArmL * 0.52, 0.05, 0, 16));
        snArm.add(Z.makeArmPlate([[0, 0], [-0.32, -0.10]], 0.16, 0.10, 0.05, mats.safetyYellow, -0.90));
        Z.compactGroup(snArm);
        const snRoll = zroll(snR, 1.24, mats.rubberBelt, snArmL, 0, 0, 28);
        snArm.add(snRoll);
        const snCyl = Z.createActuator(mats, 0.055, 0.62, mats.safetyOrange);
        snG.add(snCol, snArm, snCyl.group);
        tag(snG, 'por_snubber');
        scene.add(snG);
        function setPorSnubber(engage, coilR) {
            const e = clamp01(engage);
            const r = isFinite(coilR) && coilR > 0 ? Math.min(L.COIL_R, coilR) : L.COIL_R;
            const dx = -snP[0];
            const dy = REEL_Y - snP[1];
            const d = Math.hypot(dx, dy);
            const k = (snArmL * snArmL + d * d - Math.pow(r + snR, 2)) / (2 * snArmL * d);
            const touch = Math.atan2(dy, dx) + Math.acos(Math.max(-1, Math.min(1, k)));
            const a = touch + (1.02 - touch) * (1 - e);
            snArm.rotation.z = a;
            const c = Math.cos(a);
            const n = Math.sin(a);
            snCyl.set([snP[0] - 0.40, snP[1] - 0.92, -0.90], [snP[0] - 0.32 * c + 0.10 * n, snP[1] - 0.32 * n - 0.10 * c, -0.90]);
            return { angle: a, gap: Math.hypot(snP[0] + snArmL * c, snP[1] + snArmL * n - REEL_Y) - r - snR };
        }

        // ------------------------------------------------------------
        // 5. 口出し装置（昇降ガイド＋旋回ナイフテーブル）
        // ------------------------------------------------------------
        const plG = new THREE.Group();
        plG.position.x = L.PEELER_X;
        const plFix = new THREE.Group();
        plFix.add(box(0.66, 0.08, 2.0, mats.darkSteel, 0, 0.04, 0));
        [-0.86, 0.86].forEach(function (z) {
            [-0.10, 0.10].forEach(function (x) { plFix.add(box(0.06, 1.88, 0.16, mats.frameBlue, x, 1.02, z)); });
            plFix.add(box(0.30, 0.06, 0.20, mats.frameBlue, 0, 1.98, z), post(0.038, 1.0, mats.safetyOrange, 0, 0.58, z, 18));
            plFix.add(Z.makePlate([[0.12, 0.08], [0.30, 0.08], [0.12, 0.70]], 0.04, mats.frameBlue, 0, 0, z));
        });
        Z.compactGroup(plFix);
        const peelerPillar = new THREE.Group();
        [-0.86, 0.86].forEach(function (z) {
            peelerPillar.add(box(0.13, 0.26, 0.13, mats.safetyYellow, 0, 0, z), post(0.022, 0.60, mats.workRoll, 0, -0.38, z, 14));
        });
        peelerPillar.add(zroll(0.055, 1.72, mats.galvSteel, 0, 0, 0, 22));
        Z.compactGroup(peelerPillar);
        const peelerSwing = new THREE.Group();
        [-0.55, 0, 0.55].forEach(function (z) {
            peelerSwing.add(Z.makePlate([[0.12, 0.05], [0.12, -0.07], [-0.20, -0.13], [-0.74, 0.005], [-0.74, 0.035]], 0.04, mats.safetyYellow, 0, 0, z));
        });
        peelerSwing.add(box(0.72, 0.018, 1.22, mats.galvSteel, -0.30, 0.052, 0));
        peelerSwing.add(Z.makePlate([[-0.62, 0.058], [-0.62, 0.020], [-0.82, 0.026]], 1.20, mats.workRoll, 0, 0, 0));
        for (let i = 0; i < 3; i++) peelerSwing.add(zroll(0.028, 1.16, mats.galvSteel, -0.50 + i * 0.24, 0.045, 0, 16));
        Z.compactGroup(peelerSwing);
        const peelerTable = peelerSwing;
        const peelerPivot = new THREE.Group();
        peelerPivot.add(peelerTable);
        const plMove = new THREE.Group();
        plMove.add(peelerPillar, peelerPivot);
        const plCyl = Z.createActuator(mats, 0.036, 0.34, mats.safetyOrange);
        plMove.add(plCyl.group);
        plG.add(plFix, plMove);
        tag(plG, 'por_peeler');
        scene.add(plG);
        // 作業位置：満巻コイルの上から、右斜め上のピンチロールへ向かう板の線に合わせて傾け、板の下面すれすれまで上げる
        const lineFrom = Z.upperTangent(L.POR_X, REEL_Y, L.COIL_R, L.PINCH_X, L.PASS_Y);
        const lineTan = (L.PASS_Y - lineFrom[1]) / (L.PINCH_X - lineFrom[0]);
        const WORK_A = Math.atan(lineTan);
        const TABLE_TOP = 0.073;                                    // 旋回軸からローラー上面まで
        const WORK_Y = lineFrom[1] + lineTan * (L.PEELER_X - lineFrom[0]) - (TABLE_TOP + L.STRIP_HT + 0.004) / Math.cos(WORK_A);
        const REST_Y = 1.04;
        const FOLD_A = 0.95;
        /** pillarNorm: 昇降、swingNorm: 旋回（1=板の線に沿う）、slideM: テーブルの前後（m・省略時は待避の動き） */
        function setPorPeeler(pillarNorm, swingNorm, slideM) {
            plMove.position.y = REST_Y + clamp01(pillarNorm) * (WORK_Y - REST_Y);
            const sw = clamp01(swingNorm);
            const a = FOLD_A + (WORK_A - FOLD_A) * sw;
            peelerPivot.rotation.z = a;
            // 指定が無い時は、旋回中にコイル外周へ当たらないようテーブルを手前へ引き込む
            const S = Z.ZRM_TABLE_SLIDE;
            const s = typeof slideM === 'number' && isFinite(slideM) ? Math.max(S.coil, Math.min(S.bender, slideM)) :
                S.fold * Math.min(1, (1 - sw) / 0.12) * Math.min(1, sw / 0.3);
            peelerTable.position.x = s;
            const ax = -0.22 + s;
            plCyl.set([0.10, -0.42, 0.30], [ax * Math.cos(a) + 0.12 * Math.sin(a), ax * Math.sin(a) - 0.12 * Math.cos(a), 0.30]);
        }

        // ------------------------------------------------------------
        // 6. 生成
        // ------------------------------------------------------------
        const entryScaleSkid = createScaleSkid(L.POR_X, 'entry_skid_scale');
        const exitScaleSkid = createScaleSkid(L.RTR_X, 'exit_skid_scale');
        const entryCoilCar = createReelCar(L.POR_X, 'entry_coil_car', REEL_Y, undefined, -0.60);      // 外径を測るため、リールの芯より低い所まで下げる
        const leftCoilCar = createReelCar(L.LTR_X, 'left_coil_car', TR_Y, 0.32);     // 分割後の小コイルも受ける
        const rightCoilCar = createReelCar(L.RTR_X, 'right_coil_car', TR_Y, 0.32);
        const leftSkid = Z.compactGroup(Z.buildScaleSkid(mats, L.LTR_X, L.SKID_Z, L.SKID_CY, L.COIL_R, false));
        tag(leftSkid, 'left_coil_car');
        leftCoilCar.root.add(leftSkid);

        const porReel = createReel(L.POR_X, 'por', { reelY: REEL_Y, outboardId: 'por_outboard', supportDir: -1, supportOpen: 1.50, supportPivot: 1.10, gripper: false });
        const ltrReel = createReel(L.LTR_X, 'ltr', { gripDir: -1, reelY: TR_Y, outboardId: 'ltr_outboard', supportDir: 1, supportReach: L.SUPPORT_REACH, supportOpen: L.SUPPORT_OPEN, stripperId: 'ltr_stripper', gripper: true });
        const rtrReel = createReel(L.RTR_X, 'rtr', { gripDir: 1, reelY: TR_Y, outboardId: 'rtr_outboard', supportDir: -1, supportReach: L.SUPPORT_REACH, supportOpen: L.SUPPORT_OPEN, stripperId: 'rtr_stripper', gripper: true });

        // ------------------------------------------------------------
        // 7. 通板テーブルと、コイルを下から押さえるスナバーロール（V27。左右のテンションリール）
        // ------------------------------------------------------------
        function createReelGuide(side, prefix) {
            const reelX = side * L.RTR_X;
            const defX = side * L.DEFLECTOR_X;
            const defY = L.PASS_Y - L.STRIP_HT - L.DEFLECTOR_R;
            const drive = -side;                    // 左側は180度回して置くので、駆動側（-Z）の指定を裏返す
            const table = Z.createThreadTable(mats, {
                pivot: [defX, defY], side: side, top: L.DEFLECTOR_R - 0.005, s0: 0.21, s1: 0.93, reach: 1.55,
                rest: -76 * Math.PI / 180, armZ: 0.76, base: [0.14, 0.62 - defY], cylZ: 0.815 * drive, cylLen: 0.40
            });
            const tg = new THREE.Group();
            const tb = new THREE.Group();
            tb.add(box(0.16, 0.14, 0.05, mats.darkSteel, defX + side * 0.14, 0.62, -0.875), zroll(0.020, 0.12, mats.darkSteel, defX + side * 0.14, 0.62, -0.83, 12));
            Z.compactGroup(tb);
            tg.add(tb, table.group);
            tag(tg, prefix + '_thread_table');
            scene.add(tg);

            const pivot = [reelX - side * 0.74, 0.10];           // ピットのふちの床の上。下げた時も、コイルカーの車体より上に収まる
            const snub = Z.createSnubArm(mats, { pivot: pivot, reel: [reelX, TR_Y], len: 0.68, r: 0.10, rest: -Math.PI / 2, halfW: 0.60, driveZ: -0.90, minR: L.MANDREL_R });
            const sg = new THREE.Group();
            const sb = new THREE.Group();
            // ピットのふちに付けた軸受と、腕を回す揺動モーター
            [-0.77, 0.77].forEach(function (z) {
                sb.add(Z.makePlate([[side * 0.055, 0.155], [side * 0.055, 0.045], [-side * 0.12, 0.005], [-side * 0.26, 0.005], [-side * 0.26, 0.035], [-side * 0.055, 0.155]], 0.06, mats.darkSteel, pivot[0], 0, z));
            });
            sb.add(zroll(0.085, 0.18, mats.safetyOrange, pivot[0], pivot[1], -0.92, 26), box(0.24, 0.025, 0.16, mats.darkSteel, pivot[0] - side * 0.12, 0.018, -0.92));
            Z.compactGroup(sb);
            sg.add(sb, snub.group);
            tag(sg, prefix + '_snubber');
            scene.add(sg);

            const dx = L.RTR_X - L.DEFLECTOR_X;
            const dy = TR_Y - defY;
            const rd = L.DEFLECTOR_R + L.STRIP_HT;
            return {
                table: table, snubber: snub,
                /**
                 * o: { table: 0〜1, snub: 0〜1, coilR: コイル（無い時はドラム・スリーブ）の半径, step: 段差で低くなっている量,
                 *      turned: グリッパーへ差し込んだ後にリールが巻き取った長さ（差し込む前は 0、使わない時は null） }
                 */
                setPose: function (o) {
                    const r = isFinite(o.coilR) && o.coilR > 0 ? o.coilR : L.MANDREL_R;
                    let a = o.turned === null || o.turned === undefined ? null : Z.zrmGripStripAngle(o.turned);
                    if (a === null) a = Z.reelStripAngle(dx, dy, rd, r + 0.006, true);
                    table.set(o.table, a);
                    const lap = o.turned === null || o.turned === undefined ? 0.002 : 0.012;      // 巻き始めは、描いている板の厚みの分だけ外で受ける
                    const st = snub.set(o.snub, r + lap);
                    if (o.dropAt && st.engage > 0) {
                        const c = snub.center();
                        snub.set(o.snub, r + lap - o.dropAt(Math.atan2(c[1] - TR_Y, c[0] - reelX)));
                    }
                }
            };
        }
        const ltrGuide = createReelGuide(-1, 'ltr');
        const rtrGuide = createReelGuide(1, 'rtr');

        function createWrapper(x, side, id) {
            const w = Z.createBeltWrapper(mats, { type: 'lower', side: side, reelY: TR_Y, mandrelR: L.SLEEVE_R });
            w.group.position.x = x;
            tag(w.group, id);
            scene.add(w.group);
            const setPose = w.setPose;
            w.engaged = 0;                          // 前進の割合。スナバーロールとの連動に使う
            w.setPose = function (engage) { w.engaged = clamp01(engage); return setPose.apply(w, arguments); };
            return w;
        }
        const leftBeltWrapper = createWrapper(L.LTR_X, -1, 'left_belt_wrapper');
        const rightBeltWrapper = createWrapper(L.RTR_X, 1, 'right_belt_wrapper');
        const ltrSleeveInserter = createSleeveInserter(L.LTR_X, -1, 'ltr_sleeve_inserter');
        const rtrSleeveInserter = createSleeveInserter(L.RTR_X, 1, 'rtr_sleeve_inserter');

        entryCoilCar.setPose(0, 0);
        leftCoilCar.setPose(0, 0);
        rightCoilCar.setPose(0, 0);
        setPorSnubber(0);
        setPorPeeler(0, 0);

        return {
            entryScaleSkid: entryScaleSkid,
            exitScaleSkid: exitScaleSkid,
            porReel: porReel,
            ltrReel: ltrReel,
            rtrReel: rtrReel,
            entryCoilCar: entryCoilCar,
            leftCoilCar: leftCoilCar,
            rightCoilCar: rightCoilCar,
            ltrGuide: ltrGuide,
            rtrGuide: rtrGuide,
            leftBeltWrapper: leftBeltWrapper,
            rightBeltWrapper: rightBeltWrapper,
            ltrSleeveInserter: ltrSleeveInserter,
            rtrSleeveInserter: rtrSleeveInserter,
            leftSideUnits: lineUnits.leftSideUnits,
            rightSideUnits: lineUnits.rightSideUnits,
            setPorSnubber: setPorSnubber,
            setPorPeeler: setPorPeeler,
            setPorBender: lineUnits.setPorBender,
            leftShear: lineUnits.leftShear,
            rightShear: lineUnits.rightShear,
            rotateLineRolls: lineUnits.rotateLineRolls
        };
    }

    global.ZRM.buildEntryAndReels = buildEntryAndReels;
})(window);
