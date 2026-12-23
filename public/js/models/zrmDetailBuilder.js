/**
 * V5 ZRM（20段リバースミル）詳細設備ビルダー
 * ・ミル本体：偏心リング調整機構／ロールスラスト受け／通板ガイド／油圧マニホールド／点検歩廊／オイルパン
 * ・駆動系：スピンドルサポート／主電動機通風装置／潤滑油ユニット／リールブレーキ
 * ・操作側：現場操作デスク／ロール保管ラック
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PASS = 1.65;

    function buildZrmDetails(scene, mats, millModel) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const tube = Z.makeCylinderBetween;
        const hose = Z.makeHose;
        const finish = Z.finishDetail;
        const clusterParent = (millModel && millModel.rollClusterGroup) || scene;
        const screwParent = (millModel && millModel.screwdownGroup) || scene;

        const bubXY = [];
        [1, -1].forEach(function (s) {
            [[-0.445, 0.475], [-0.155, 0.585], [0.155, 0.585], [0.445, 0.475]].forEach(function (c) {
                bubXY.push({ x: c[0], y: PASS + s * c[1], s: s });
            });
        });

        // ------------------------------------------------------------
        // 1. 偏心リング＆ラック調整機構（BUB軸 A〜H）
        // ------------------------------------------------------------
        const ecc = new THREE.Group();
        bubXY.forEach(function (c) {
            [0.865, -0.865].forEach(function (z) {
                ecc.add(zroll(0.128, 0.045, mats.galvSteel, c.x, c.y, z, 32));
                for (let i = 0; i < 20; i++) {
                    const a = (i / 20) * Math.PI * 2;
                    const tooth = box(0.022, 0.024, 0.045, mats.galvSteel, c.x + Math.cos(a) * 0.136, c.y + Math.sin(a) * 0.136, z);
                    tooth.rotation.z = a;
                    ecc.add(tooth);
                }
                ecc.add(zroll(0.055, 0.07, mats.brass, c.x + 0.012, c.y, z, 18));
            });
        });
        // 中央軸(B/C, F/G)用の圧下ラック
        [1, -1].forEach(function (s) {
            const rack = box(0.045, 0.34, 0.045, mats.brass, 0, PASS + s * 0.60, -0.865);
            ecc.add(rack);
            for (let i = 0; i < 9; i++) {
                ecc.add(box(0.06, 0.014, 0.04, mats.galvSteel, 0, PASS + s * 0.60 - 0.14 + i * 0.035, -0.865));
            }
        });
        // 外側軸(A/D, E/H)の偏心調整ギヤードモーター
        [[-0.52, 0.52], [0.52, 0.52], [-0.52, -0.52], [0.52, -0.52]].forEach(function (p) {
            const m = Z.makeCoolingMotor(0.085, 0.24, mats.motorBody, mats.darkSteel);
            m.position.set(p[0], PASS + p[1], -1.56);
            ecc.add(m, box(0.20, 0.20, 0.12, mats.safetyYellow, p[0], PASS + p[1], -1.385));
        });
        finish(clusterParent, ecc, 'mill_eccentric_rack');

        // ------------------------------------------------------------
        // 2. ロールスラスト受け＆リテーナ（操作側・駆動側）
        // ------------------------------------------------------------
        const thrust = new THREE.Group();
        bubXY.forEach(function (c) {
            const cap = Z.makeBoltedFlange(0.095, 0.04, 6, mats.darkSteel, mats.galvSteel);
            cap.position.set(c.x, c.y, 0.915);
            thrust.add(cap);
        });
        finish(clusterParent, thrust, 'mill_roll_thrust');

        // ワークロール用スラスト受けは扉の内側に付き、扉と一緒に開く（ロール組替時に干渉しない）
        const doorParent = (millModel && millModel.doorPivot) || null;
        if (doorParent) {
            const wrThrust = new THREE.Group();
            const dx = -doorParent.position.x;
            const dy = PASS - doorParent.position.y;
            const dz = -doorParent.position.z;
            wrThrust.add(box(0.30, 0.34, 0.05, mats.darkSteel, dx, dy, -0.025));
            [1, -1].forEach(function (s) {
                wrThrust.add(zroll(0.036, 0.36, mats.galvSteel, dx, dy + s * 0.047, dz + 1.175, 18));
                wrThrust.add(zroll(0.030, 0.05, mats.brass, dx, dy + s * 0.047, dz + 0.97, 18));
            });
            wrThrust.add(box(0.12, 0.20, 0.10, mats.frameTeal, dx, dy, dz + 1.20));
            finish(doorParent, wrThrust, 'mill_roll_thrust');
            doorParent.userData.thrustUnit = wrThrust;
        }

        // ------------------------------------------------------------
        // 3. ミル内通板ガイド＆板押さえ（入出側）
        // ------------------------------------------------------------
        const guide = new THREE.Group();
        [-1, 1].forEach(function (sx) {
            const cx = sx * 1.13; // 外側のワイパーロール（x=±1.48〜）に当たらない位置
            guide.add(box(0.62, 0.035, 1.36, mats.galvSteel, cx, PASS - 0.085, 0));
            for (let z = -0.6; z <= 0.61; z += 0.2) {
                guide.add(xroll(0.018, 0.60, mats.brass, cx, PASS - 0.062, z, 12));
            }
            [-1, 1].forEach(function (sz) {
                guide.add(box(0.62, 0.16, 0.05, mats.galvSteel, cx, PASS, sz * 0.700));
                [-0.24, 0, 0.24].forEach(function (dx) {
                    guide.add(post(0.026, 0.15, mats.workRoll, cx + dx, PASS, sz * 0.660, 16));
                });
            });
            guide.add(box(0.12, 0.05, 1.34, mats.rubberBelt, sx * 1.36, PASS + 0.125, 0));
            guide.add(box(0.16, 0.07, 1.36, mats.safetyOrange, sx * 1.36, PASS + 0.185, 0));
            [-0.45, 0.45].forEach(function (z) {
                guide.add(post(0.035, 0.10, mats.chromeRoll, sx * 1.36, PASS + 0.26, z, 14));
            });
        });
        finish(scene, guide, 'mill_strip_guide');

        // ------------------------------------------------------------
        // 4. 油圧マニホールド・高圧ホース・サーボ弁（ハウジング前面上部）
        // ------------------------------------------------------------
        const man = new THREE.Group();
        [-1, 1].forEach(function (s) {
            const x = s * 1.18;
            man.add(box(0.62, 0.34, 0.14, mats.galvSteel, x, 2.94, 1.40));
            for (let i = 0; i < 4; i++) {
                const vx = x - 0.225 + i * 0.15;
                man.add(box(0.10, 0.12, 0.13, i < 2 ? mats.safetyOrange : mats.waterPipe, vx, 3.02, 1.535));
                man.add(box(0.075, 0.075, 0.07, mats.hoseRubber, vx, 2.90, 1.505));
                man.add(zroll(0.012, 0.02, mats.ledGreen, vx, 3.055, 1.605, 8));
                // 圧下シリンダーへの高圧ホース
                hoseTo(man, [vx, 3.11, 1.42], [s * (0.36 + i * 0.12), 3.62, 0.92], 0.017);
            }
            const g = Z.makePressureGauge(0.055, mats);
            g.position.set(x - s * 0.40, 3.05, 1.42);
            man.add(g);
            man.add(Z.makePipeRun([[x + s * 0.34, 2.94, 1.44], [s * 1.74, 2.94, 1.44], [s * 1.74, 0.12, 1.44]], 0.028, mats.pipeHydraulic));
            man.add(Z.makePipeRun([[x + s * 0.34, 2.84, 1.44], [s * 1.82, 2.84, 1.44], [s * 1.82, 0.12, 1.44]], 0.028, mats.pipeReturn));
            [0.6, 1.4, 2.2].forEach(function (y) { man.add(box(0.24, 0.05, 0.10, mats.galvSteel, s * 1.78, y, 1.44)); });
        });
        function hoseTo(g, a, b, r) {
            g.add(hose([a, [a[0], a[1] + 0.24, a[2] + 0.06], [(a[0] + b[0]) / 2, b[1] + 0.12, (a[2] + b[2]) / 2 + 0.12], b], r, mats.hoseRubber, 20));
            [a, b].forEach(function (p) { g.add(post(r * 1.7, 0.05, mats.brass, p[0], p[1], p[2], 10)); });
        }
        finish(scene, man, 'mill_hydraulic_manifold');

        // 圧下シリンダーの位置検出器・配管ブロック（ハウジング昇降に追従）
        const screwDet = new THREE.Group();
        [-0.55, 0.55].forEach(function (x) {
            const cap = Z.makeBoltedFlange(0.27, 0.06, 12, mats.darkSteel, mats.galvSteel);
            cap.rotation.x = Math.PI / 2;
            cap.position.set(x, 4.20, 0);
            screwDet.add(cap, post(0.055, 0.34, mats.galvSteel, x, 4.40, 0, 16));
            screwDet.add(post(0.275, 0.05, mats.darkSteel, x, 3.66, 0, 28));
            screwDet.add(box(0.15, 0.20, 0.16, mats.galvSteel, x, 3.98, 0.31));
            screwDet.add(box(0.09, 0.09, 0.12, mats.waterPipe, x, 4.12, 0.33));
        });
        finish(screwParent, screwDet, 'screwdown_asu');

        // ------------------------------------------------------------
        // 5. ミル上部点検歩廊・はしご
        // ------------------------------------------------------------
        const plat = new THREE.Group();
        [-1, 1].forEach(function (s) {
            const deck = Z.makeGrating(0.80, 2.5, mats.galvSteel, mats.safetyYellow);
            deck.position.set(s * 2.03, 3.22, 0);
            plat.add(deck);
            [-1.18, 1.18].forEach(function (z) {
                const brace = tube([s * 1.62, 2.72, z], [s * 2.36, 3.18, z], 0.032, mats.safetyYellow, 10);
                plat.add(brace, box(0.80, 0.09, 0.06, mats.safetyYellow, s * 2.03, 3.14, z));
            });
            plat.add(Z.makeHandrail([s * 2.40, 3.26, -1.22], [s * 2.40, 3.26, 1.22], 1.0, mats.safetyYellow));
            plat.add(Z.makeHandrail([s * 1.66, 3.26, -1.22], [s * 2.40, 3.26, -1.22], 1.0, mats.safetyYellow));
            plat.add(box(0.012, 0.12, 2.44, mats.safetyYellow, s * 2.42, 3.32, 0));
        });
        const lad = Z.makeLadder(3.26, mats.safetyYellow, true);
        lad.position.set(2.06, 0, 1.42);
        plat.add(lad);
        finish(scene, plat, 'mill_top_platform');

        // ------------------------------------------------------------
        // 6. ミル下部オイルパン（B1F天井部）
        // ------------------------------------------------------------
        const pan = new THREE.Group();
        const panGeo = new THREE.CylinderGeometry(1.95, 0.42, 1.05, 4, 1, true);
        panGeo.rotateY(Math.PI / 4);
        const funnel = new THREE.Mesh(panGeo, mats.steamPipe);
        funnel.position.set(0, -0.83, 0);
        pan.add(funnel);
        [[0, 1.40, 2.86, 0.09], [0, -1.40, 2.86, 0.09], [1.40, 0, 0.09, 2.86], [-1.40, 0, 0.09, 2.86]].forEach(function (r) {
            pan.add(box(r[2], 0.10, r[3], mats.darkSteel, r[0], -0.32, r[1]));
        });
        [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].forEach(function (p) {
            pan.add(tube([p[0], -0.20, p[1]], [p[0], -0.40, p[1]], 0.03, mats.darkSteel, 8));
            pan.add(tube([p[0], -0.36, p[1]], [p[0] * 0.28, -1.32, p[1] * 0.28], 0.026, mats.darkSteel, 8));
        });
        pan.add(post(0.24, 0.6, mats.pipeCoolantDrain, 0, -1.62, 0, 24));
        const pf = Z.makeBoltedFlange(0.34, 0.06, 12, mats.galvSteel, mats.darkSteel);
        pf.rotation.x = Math.PI / 2;
        pf.position.set(0, -1.38, 0);
        pan.add(pf);
        pan.add(Z.makePipeRun([[0, -1.92, 0], [0, -2.35, 0], [2.9, -2.70, -2.2], [5.4, -2.15, -6.0]], 0.16, mats.pipeCoolantDrain));
        finish(scene, pan, 'mill_oil_pan');

        // ------------------------------------------------------------
        // 7. スピンドルサポート＆防護カバー
        // ------------------------------------------------------------
        const spn = new THREE.Group();
        [-3.35, -1.95].forEach(function (z) {
            spn.add(box(1.30, 0.10, 0.40, mats.darkSteel, 0, 0.05, z));
            [-0.52, 0.52].forEach(function (x) { spn.add(box(0.14, 2.18, 0.20, mats.frameTeal, x, 1.14, z)); });
            spn.add(box(1.18, 0.14, 0.22, mats.frameTeal, 0, 2.26, z));
            [PASS + 0.285, PASS - 0.285].forEach(function (y) {
                spn.add(box(0.92, 0.09, 0.14, mats.safetyYellow, 0, y - 0.17, z));
                [-0.205, 0.205].forEach(function (x) {
                    [-0.075, 0.075].forEach(function (dx) { spn.add(zroll(0.034, 0.12, mats.galvSteel, x + dx, y - 0.105, z, 16)); });
                });
            });
            [-0.36, 0.36].forEach(function (x) { spn.add(post(0.045, 0.62, mats.safetyOrange, x, 0.75, z, 16)); });
        });
        // 防護柵（側面パンチング風パネル）
        [-1, 1].forEach(function (s) {
            const x = s * 0.80;
            [0.12, 2.28].forEach(function (y) { spn.add(box(0.04, 0.05, 2.55, mats.safetyYellow, x, y, -2.68)); });
            for (let i = 0; i <= 28; i++) spn.add(box(0.012, 2.12, 0.012, mats.safetyYellow, x, 1.20, -3.95 + i * 0.0907));
            for (let y = 0.30; y < 2.2; y += 0.22) spn.add(box(0.012, 0.012, 2.52, mats.safetyYellow, x, y, -2.68));
        });
        finish(scene, spn, 'spindle_support');

        // ------------------------------------------------------------
        // 8. 主電動機 強制通風ブロワ
        // ------------------------------------------------------------
        const vent = new THREE.Group();
        [-6.25, -7.75].forEach(function (z) {
            vent.add(box(1.0, 0.12, 0.95, mats.darkSteel, -2.05, 0.06, z));
            const scroll = zroll(0.42, 0.40, mats.galvSteel, -1.95, 0.72, z + 0.12, 36);
            vent.add(scroll, zroll(0.22, 0.06, mats.darkSteel, -1.95, 0.72, z + 0.35, 24));
            const m = Z.makeCoolingMotor(0.17, 0.36, mats.motorBody, mats.darkSteel);
            m.position.set(-1.95, 0.72, z - 0.32);
            vent.add(m, box(0.34, 0.42, 0.30, mats.darkSteel, -1.95, 0.33, z - 0.32));
            vent.add(box(0.36, 1.55, 0.38, mats.galvSteel, -1.71, 1.62, z + 0.12));
            vent.add(box(1.02, 0.36, 0.38, mats.galvSteel, -1.22, 2.45, z + 0.12));
            [1.15, 1.75].forEach(function (y) { vent.add(box(0.42, 0.05, 0.44, mats.darkSteel, -1.71, y, z + 0.12)); });
        });
        vent.add(box(0.55, 0.85, 2.4, mats.exhaustDuct, -2.05, 3.12, -7.0));
        for (let i = 0; i < 10; i++) vent.add(box(0.02, 0.05, 2.2, mats.darkSteel, -2.335, 2.78 + i * 0.075, -7.0));
        vent.add(box(1.2, 0.40, 0.70, mats.exhaustDuct, -1.25, 3.05, -7.0));
        [-6.0, -8.0].forEach(function (z) { vent.add(box(0.07, 2.7, 0.07, mats.darkSteel, -2.28, 1.35, z)); });
        finish(scene, vent, 'main_motor_ventilation');

        // ------------------------------------------------------------
        // 9. ピニオン・減速機 潤滑油ユニット
        // ------------------------------------------------------------
        const lube = new THREE.Group();
        const lx = 2.55;
        const lz = -5.0;
        lube.add(box(1.75, 0.10, 1.35, mats.darkSteel, lx, 0.05, lz));
        lube.add(box(0.95, 0.72, 1.15, mats.frameTeal, lx + 0.32, 0.46, lz));
        lube.add(post(0.10, 0.12, mats.galvSteel, lx + 0.55, 0.88, lz + 0.30, 18));
        [-0.32, 0.32].forEach(function (dz) {
            const pmp = Z.makePumpSet(0.62, mats, mats.airPipe);
            pmp.rotation.y = Math.PI / 2;
            pmp.position.set(lx - 0.55, 0.10, lz + dz);
            lube.add(pmp);
        });
        [-0.16, 0.16].forEach(function (dx) {
            lube.add(post(0.10, 0.44, mats.safetyYellow, lx + 0.28 + dx, 1.08, lz - 0.32, 20));
            lube.add(post(0.115, 0.05, mats.galvSteel, lx + 0.28 + dx, 1.30, lz - 0.32, 20));
        });
        lube.add(xroll(0.13, 0.85, mats.waterPipe, lx + 0.30, 1.02, lz + 0.08, 24));
        const lg = Z.makePressureGauge(0.06, mats);
        lg.position.set(lx + 0.05, 1.12, lz + 0.42);
        lube.add(lg);
        lube.add(Z.makePipeRun([[lx - 0.12, 1.02, lz + 0.08], [1.35, 1.02, lz + 0.08], [1.35, 2.62, lz + 0.08], [0.42, 2.62, lz + 0.08]], 0.032, mats.airPipe));
        lube.add(Z.makePipeRun([[0.84, 0.42, lz + 0.42], [1.45, 0.42, lz + 0.42], [lx - 0.14, 0.42, lz + 0.42]], 0.05, mats.airPipe));
        finish(scene, lube, 'gear_lube_unit');

        // ------------------------------------------------------------
        // 10. リール ディスクブレーキ＆エンコーダ
        // ------------------------------------------------------------
        const brk = new THREE.Group();
        const RL = Z.ZRM_LAYOUT;
        [[RL.LTR_X, 1.0], [RL.RTR_X, 1.0], [RL.POR_X, 0.86]].forEach(function (r) {
            const s = r[1];
            const y = 0.62;
            const z = -2.98 - 1.30 * s - 0.22;
            brk.add(zroll(0.40 * s, 0.035, mats.galvSteel, r[0], y, z, 44));
            brk.add(zroll(0.13 * s, 0.10, mats.darkSteel, r[0], y, z, 24));
            for (let i = 0; i < 12; i++) {
                const a = (i / 12) * Math.PI * 2;
                brk.add(zroll(0.018, 0.045, mats.darkSteel, r[0] + Math.cos(a) * 0.27 * s, y + Math.sin(a) * 0.27 * s, z, 10));
            }
            [-1, 1].forEach(function (sx) {
                brk.add(box(0.17 * s, 0.24 * s, 0.17, mats.safetyOrange, r[0] + sx * 0.36 * s, y, z));
                brk.add(box(0.12 * s, y, 0.14, mats.darkSteel, r[0] + sx * 0.43 * s, y / 2, z));
            });
            brk.add(box(1.05 * s, 0.05, 0.34, mats.darkSteel, r[0], 0.025, z));
            brk.add(zroll(0.055, 0.14, mats.hoseRubber, r[0], y, z - 0.12, 20));
            brk.add(hose([[r[0], y + 0.05, z - 0.14], [r[0] + 0.22, y + 0.10, z - 0.20], [r[0] + 0.52, 0.05, z - 0.10]], 0.011, mats.cableJacket, 12));
        });
        finish(scene, brk, 'reel_brake_encoder');

        // ------------------------------------------------------------
        // 11. ミル前操作デスク・非常停止・回転灯
        // ------------------------------------------------------------
        const desk = new THREE.Group();
        const dg = new THREE.Group();
        dg.position.set(3.55, 0, 2.85);
        dg.add(box(1.35, 0.82, 0.52, mats.panelPaint, 0, 0.45, 0));
        const top = box(1.40, 0.05, 0.62, mats.panelPaint, 0, 0.93, 0.04);
        top.rotation.x = 0.30;
        dg.add(top);
        dg.add(box(1.35, 0.55, 0.10, mats.panelPaint, 0, 1.22, -0.21));
        [-0.36, 0.36].forEach(function (x) {
            dg.add(box(0.50, 0.32, 0.03, mats.hoseRubber, x, 1.26, -0.15));
            dg.add(box(0.46, 0.28, 0.034, mats.screenMat || mats.ledGreen, x, 1.26, -0.147));
        });
        for (let r = 0; r < 3; r++) {
            for (let i = 0; i < 11; i++) {
                const mt = [mats.ledGreen, mats.galvSteel, mats.ledAmber, mats.lineWhite][(i + r) % 4];
                const b = post(0.017, 0.03, mt, -0.55 + i * 0.11, 0.985 - (r - 1) * 0.038, 0.05 + (r - 1) * 0.125, 12);
                b.rotation.x = 0.30;
                dg.add(b);
            }
        }
        const joy = tube([0.60, 0.97, 0.10], [0.60, 1.13, 0.06], 0.012, mats.galvSteel, 10);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), mats.hoseRubber);
        knob.position.set(0.60, 1.14, 0.06);
        dg.add(joy, knob);
        desk.add(dg);
        // 積層表示灯
        [[mats.ledRed, 1.72], [mats.ledAmber, 1.80], [mats.ledGreen, 1.88]].forEach(function (l) { desk.add(post(0.035, 0.075, l[0], 4.12, l[1], 2.66, 18)); });
        desk.add(post(0.014, 0.22, mats.galvSteel, 4.12, 1.60, 2.66, 10));
        // 非常停止ポスト
        [[-3.4, 2.4], [3.0, 7.9], [-10.5, 1.9], [10.5, 1.9]].forEach(function (p) {
            desk.add(post(0.045, 1.05, mats.safetyYellow, p[0], 0.525, p[1], 14));
            desk.add(box(0.20, 0.24, 0.14, mats.safetyYellow, p[0], 1.14, p[1]));
            desk.add(zroll(0.045, 0.05, mats.ledRed, p[0], 1.14, p[1] + 0.09, 20));
            desk.add(box(0.22, 0.02, 0.22, mats.darkSteel, p[0], 0.01, p[1]));
        });
        finish(scene, desk, 'mill_operator_desk');

        // ------------------------------------------------------------
        // 12. ロール保管ラック（WR / 1st IMR / 2nd IMR）
        // ------------------------------------------------------------
        const store = new THREE.Group();
        const sg = new THREE.Group();
        sg.position.set(10.6, 0, 9.9); // 出側クレーンのCフックが通る範囲を避ける
        [-0.62, 0.62].forEach(function (z) {
            [-1.2, 0, 1.2].forEach(function (x) { sg.add(box(0.09, 1.85, 0.09, mats.frameBlue, x, 0.925, z)); });
            [0.42, 0.98, 1.54].forEach(function (y) { sg.add(box(2.5, 0.09, 0.09, mats.frameBlue, 0, y, z)); });
        });
        [[0.42, 0.120, 7, mats.imr2Roll], [0.98, 0.075, 11, mats.imr1Roll], [1.54, 0.045, 16, mats.workRoll]].forEach(function (lv) {
            for (let i = 0; i < lv[2]; i++) {
                const x = -1.08 + (2.16 / (lv[2] - 1)) * i;
                sg.add(zroll(lv[1], 1.45, lv[3], x, lv[0] + 0.05 + lv[1], 0, 24));
                sg.add(zroll(lv[1] * 0.55, 1.68, mats.galvSteel, x, lv[0] + 0.05 + lv[1], 0, 16));
            }
        });
        sg.add(box(0.55, 0.28, 0.02, Z.makeSignMaterial(['ロール保管'], '#245a8c', '#ffffff', 0.55, 0.28), 0, 1.98, 0.62));
        sg.add(box(0.04, 0.30, 0.04, mats.frameBlue, 0, 1.92, 0.60));
        store.add(sg);
        finish(scene, store, 'roll_storage_rack');

        return { eccentricGroup: ecc, platformGroup: plat };
    }

    global.ZRM.buildZrmDetails = buildZrmDetails;
})(window);
