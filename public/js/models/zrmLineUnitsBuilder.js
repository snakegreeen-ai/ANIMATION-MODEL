/**
 * V6 ZRM ライン機器ビルダー（リールとミルの間に並ぶロール・計測機器）
 * ピンチロール／ラフ・フィニッシュワイパー／X線板厚計／形状計ロール／デフレクターロール／センサー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildZrmLineUnits(scene, mats) {
        const Z = global.ZRM;
        const L = Z.ZRM_LAYOUT;
        const PASS = L.PASS_Y;
        const BARREL = 1.45;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const addMark = Z.addRollRotationMark;
        const rotatingRolls = [];

        /** 静止部を結合し、可動ロールだけを残して登録 */
        function finish(g, keep, id) {
            const fixed = new THREE.Group();
            g.children.slice().forEach(function (o) { if (keep.indexOf(o) < 0) fixed.add(o); });
            g.add(fixed);
            Z.compactGroup(fixed);
            Z.tagEquipment(g, id);
            scene.add(g);
        }

        /** 溶接スタンド（台形側板・台座・アンカー・つなぎ梁） */
        function addStand(g, w, h, zo, mat, d) {
            const t = d || 0.10;
            [-1, 1].forEach(function (s) {
                g.add(Z.makePlate([[-w / 2 - 0.08, 0.05], [w / 2 + 0.08, 0.05], [w / 2, 0.42], [w / 2, h], [-w / 2, h], [-w / 2, 0.42]], t, mat, 0, 0, s * zo));
                g.add(box(w + 0.30, 0.05, t + 0.20, mats.darkSteel, 0, 0.025, s * zo));
                [-1, 1].forEach(function (k) {
                    g.add(post(0.018, 0.05, mats.galvSteel, k * (w / 2 + 0.11), 0.075, s * (zo + t / 2 + 0.05), 8));
                });
            });
            g.add(box(w * 0.55, 0.14, zo * 2, mat, 0, 0.36, 0));
        }
        function addBearing(g, r, x, y, z) {
            const p = Z.makePillowBlock(r, mats.darkSteel, mats.brass);
            p.position.set(x, y, z);
            g.add(p);
        }
        function addDrive(g, y, r, len, z0) {
            const c = Z.makeBoltedFlange(r * 0.55, 0.22, 6, mats.galvSteel, mats.darkSteel);
            c.position.set(0, y, z0 - 0.10);
            const m = Z.makeCoolingMotor(r, len, mats.motorBody, mats.darkSteel);
            m.position.set(0, y, z0 - 0.24 - len / 2);
            g.add(c, m, box(r * 2.0, y - r * 0.9, len * 0.8, mats.frameBlue, 0, (y - r * 0.9) / 2, z0 - 0.24 - len / 2));
            g.add(box(r * 2.0 + 0.16, 0.05, len + 0.10, mats.darkSteel, 0, 0.025, z0 - 0.24 - len / 2));
        }

        function createSideUnits(side) {
            const pre = side < 0 ? 'left_' : 'right_';

            // --- ラフワイパー（ゴムロール＋上下シリンダー） ---
            const rough = new THREE.Group();
            rough.position.x = side * 1.65;
            addStand(rough, 0.24, 2.02, 0.84, mats.frameTeal);
            rough.add(box(0.22, 0.14, 1.78, mats.frameTeal, 0, 2.05, 0));
            [-0.84, 0.84].forEach(function (z) {
                rough.add(post(0.042, 0.24, mats.safetyOrange, 0, 2.24, z, 18), box(0.15, 0.15, 0.13, mats.darkSteel, 0, PASS + 0.095, z), box(0.15, 0.15, 0.13, mats.darkSteel, 0, PASS - 0.095, z));
            });
            const rTop = zroll(0.085, BARREL, mats.rubberBelt, 0, PASS + 0.095, 0, 24);
            const rBot = zroll(0.085, BARREL, mats.rubberBelt, 0, PASS - 0.095, 0, 24);
            rough.add(rTop, rBot, box(0.30, 0.03, 1.50, mats.galvSteel, 0, 1.36, 0));
            rotatingRolls.push({ mesh: rTop, radius: 0.085, inverted: true }, { mesh: rBot, radius: 0.085 });
            finish(rough, [rTop, rBot], pre + 'rough_wiper');

            // --- フィニッシュワイパー＋エアナイフ ---
            const fin = new THREE.Group();
            fin.position.x = side * 2.10;
            addStand(fin, 0.26, 2.02, 0.84, mats.frameBlue);
            fin.add(box(0.24, 0.14, 1.78, mats.frameBlue, 0, 2.05, 0));
            [-0.84, 0.84].forEach(function (z) {
                fin.add(post(0.042, 0.24, mats.safetyOrange, 0, 2.24, z, 18), box(0.14, 0.14, 0.13, mats.darkSteel, 0, PASS + 0.085, z), box(0.14, 0.14, 0.13, mats.darkSteel, 0, PASS - 0.085, z));
            });
            const fTop = zroll(0.075, BARREL, mats.imr1Roll, 0, PASS + 0.085, 0, 24);
            const fBot = zroll(0.075, BARREL, mats.imr1Roll, 0, PASS - 0.085, 0, 24);
            fin.add(fTop, fBot);
            [1, -1].forEach(function (k) {
                fin.add(Z.makePlate([[0, 0], [side * 0.09, k * 0.03], [side * 0.09, k * 0.12], [side * 0.03, k * 0.12]], 1.44, mats.galvSteel, side * 0.12, PASS + k * 0.05, 0));
                fin.add(zroll(0.034, 1.66, mats.airPipe, side * 0.20, PASS + k * 0.20, 0, 16));
            });
            rotatingRolls.push({ mesh: fTop, radius: 0.075, inverted: true }, { mesh: fBot, radius: 0.075 });
            finish(fin, [fTop, fBot], pre + 'finish_wiper');

            // --- X線板厚計（C形フレーム・退避レール） ---
            const xr = new THREE.Group();
            xr.position.x = side * 2.70;
            const cf = Z.makePlate([[-0.62, -0.66], [0.98, -0.60], [0.98, -0.30], [-0.24, -0.30], [-0.24, 0.30], [0.98, 0.30], [0.98, 0.60], [-0.62, 0.66]], 0.30, mats.safetyYellow, 0, PASS, -0.72);
            cf.rotation.y = -Math.PI / 2;
            xr.add(cf);
            [1, -1].forEach(function (k) {
                xr.add(post(0.10, 0.20, mats.darkSteel, 0, PASS + k * 0.22, 0, 24), post(0.055, 0.03, mats.brass, 0, PASS + k * 0.112, 0, 20));
            });
            [-0.13, 0.13].forEach(function (x) { xr.add(box(0.06, 0.05, 1.70, mats.galvSteel, x, 0.80, -1.62)); });
            xr.add(box(0.46, 0.72, 1.60, mats.frameTeal, 0, 0.41, -1.62), box(0.60, 0.05, 1.74, mats.darkSteel, 0, 0.025, -1.62), box(0.34, 0.16, 0.60, mats.darkSteel, 0, 0.90, -1.30));
            xr.add(box(0.30, 0.42, 0.22, mats.panelPaint, 0, 1.18, -2.18), post(0.034, 0.08, mats.ledRed, 0, 2.36, -1.20, 18), post(0.034, 0.05, mats.ledAmber, 0, 2.31, -1.20, 18));
            xr.add(Z.makeHose([[0.06, 1.05, -1.5], [0.10, 1.20, -1.9], [0.06, 1.1, -2.1]], 0.018, mats.cableJacket, 12));
            finish(xr, [], pre + 'xray');

            // --- 形状計ロール（分割センサーローター） ---
            const sh = new THREE.Group();
            const sy = PASS - 0.157;           // 帯鋼の板厚分だけ下げる
            sh.position.x = side * 3.40;
            addStand(sh, 0.40, sy - 0.10, 0.92, mats.frameTeal, 0.14);
            const shapeRoll = zroll(0.143, BARREL, mats.chromeRoll, 0, sy, 0, 36);
            addMark(shapeRoll, 0.14, BARREL * 0.505, mats.safetyOrange);
            for (let z = -0.65; z <= 0.66; z += 0.052) shapeRoll.add(zroll(0.1448, 0.046, mats.galvSteel, 0, 0, z, 36));
            Z.mergeDirect(shapeRoll);
            sh.add(shapeRoll, zroll(0.06, 2.0, mats.galvSteel, 0, sy, 0, 20));
            addBearing(sh, 0.08, 0, sy, 0.92);
            addBearing(sh, 0.08, 0, sy, -0.92);
            sh.add(zroll(0.08, 0.16, mats.hoseRubber, 0, sy, 1.12, 24), box(0.14, 0.12, 0.12, mats.panelPaint, 0, sy - 0.16, 1.10));
            addDrive(sh, sy, 0.15, 0.44, -1.04);
            rotatingRolls.push({ mesh: shapeRoll, radius: 0.145 });
            finish(sh, [shapeRoll], pre + 'shape_roll');

            // --- デフレクターロール＋ビリーロール ---
            const df = new THREE.Group();
            const dy = PASS - 0.278 - L.STRIP_HT;    // 帯鋼の板厚分だけ下げる
            df.position.x = side * L.DEFLECTOR_X;
            addStand(df, 0.40, dy - 0.14, 0.94, mats.frameBlue, 0.16);
            const defRoll = zroll(0.278, BARREL, mats.urethaneRed, 0, dy, 0, 40);
            addMark(defRoll, 0.27, BARREL * 0.505, mats.darkSteel);
            df.add(defRoll, zroll(0.095, 2.06, mats.galvSteel, 0, dy, 0, 24));
            addBearing(df, 0.11, 0, dy, 0.94);
            addBearing(df, 0.11, 0, dy, -0.94);
            // ビリーロール（上から板を押さえる小径ロール。油圧アーム支持）
            const billy = zroll(0.11, BARREL * 0.94, mats.imr1Roll, -side * 0.18, PASS + 0.13, 0, 26);
            df.add(billy);
            [-1, 1].forEach(function (s) {
                df.add(Z.makeArmPlate([[-side * 0.18, PASS + 0.13], [side * 0.04, PASS + 0.34], [side * 0.22, PASS + 0.22]], 0.11, 0.15, 0.045, mats.safetyYellow, s * 0.80));
                df.add(box(0.12, 0.92, 0.10, mats.frameBlue, side * 0.22, PASS - 0.16, s * 0.92), post(0.036, 0.34, mats.safetyOrange, side * 0.10, PASS + 0.06, s * 0.90, 16));
            });
            df.add(zroll(0.045, 1.88, mats.galvSteel, side * 0.22, PASS + 0.22, 0, 18));
            addDrive(df, dy, 0.20, 0.54, -1.08);
            rotatingRolls.push({ mesh: defRoll, radius: 0.28 }, { mesh: billy, radius: 0.11, inverted: true });
            finish(df, [defRoll, billy], pre + 'deflector');

            return {
                setWiperGap: function (closed) {
                    const g = (1 - Z.clamp01(closed)) * 0.07;
                    rTop.position.y = PASS + 0.095 + g;
                    rBot.position.y = PASS - 0.095 - g;
                    fTop.position.y = PASS + 0.085 + g;
                    fBot.position.y = PASS - 0.085 - g;
                }
            };
        }

        // --- ピンチロール＋入側通板テーブル ---
        const pn = new THREE.Group();
        pn.position.x = L.PINCH_X;
        addStand(pn, 0.46, 2.12, 0.94, mats.frameBlue, 0.16);
        pn.add(box(0.44, 0.20, 2.04, mats.frameBlue, 0, 2.20, 0));
        const pU = zroll(0.13, BARREL, mats.rubberBelt, 0, PASS + 0.14, 0, 28);
        const pD = zroll(0.13, BARREL, mats.chromeRoll, 0, PASS - 0.14, 0, 28);
        addMark(pU, 0.125, BARREL * 0.505, mats.darkSteel);
        addMark(pD, 0.125, BARREL * 0.505, mats.darkSteel);
        pn.add(pU, pD);
        [-0.94, 0.94].forEach(function (z) {
            pn.add(box(0.24, 0.22, 0.20, mats.darkSteel, 0, PASS + 0.14, z), box(0.24, 0.22, 0.20, mats.darkSteel, 0, PASS - 0.14, z));
            pn.add(post(0.065, 0.42, mats.safetyOrange, 0, 2.52, z, 22), post(0.080, 0.04, mats.darkSteel, 0, 2.74, z, 22));
        });
        addDrive(pn, PASS - 0.14, 0.17, 0.46, -1.10);
        // ローラー付き通板テーブル
        [-0.66, 0.66].forEach(function (z) { pn.add(box(0.90, 0.12, 0.05, mats.frameTeal, 0.72, PASS - 0.11, z)); });
        for (let i = 0; i < 6; i++) pn.add(zroll(0.040, 1.30, mats.galvSteel, 0.36 + i * 0.15, PASS - 0.055, 0, 16));
        [-0.60, 0.60].forEach(function (z) { pn.add(box(0.08, PASS - 0.16, 0.08, mats.frameTeal, 1.08, (PASS - 0.16) / 2, z), box(0.22, 0.03, 0.22, mats.darkSteel, 1.08, 0.015, z)); });
        rotatingRolls.push({ mesh: pU, radius: 0.13, inverted: true }, { mesh: pD, radius: 0.13 });
        finish(pn, [pU, pD], 'pinch_roll');

        const leftSideUnits = createSideUnits(-1);
        const rightSideUnits = createSideUnits(1);
        const setPorBender = Z.buildZrmBender(scene, mats, rotatingRolls);
        const leftShear = Z.buildZrmShear(scene, mats, -1);
        const rightShear = Z.buildZrmShear(scene, mats, 1);

        // --- 一般センサー（板検出の光電管・コイルカー位置検出） ---
        const sens = new THREE.Group();
        [-10.75, -L.SENSOR_X, -2.40, 2.40, L.SENSOR_X].forEach(function (x) {
            [1.46, -1.30].forEach(function (z, i) {
                if (Math.abs(x) < 3 && i) return;
                sens.add(box(0.05, 1.80, 0.05, mats.galvSteel, x, 0.90, z), box(0.16, 0.02, 0.16, mats.darkSteel, x, 0.01, z));
                sens.add(box(0.09, 0.13, 0.08, mats.hoseRubber, x, PASS + 0.15, z), zroll(0.022, 0.03, i ? mats.ledRed : mats.ledAmber, x, PASS + 0.15, z - Math.sign(z) * 0.05, 14));
            });
        });
        [L.POR_X, L.LTR_X, L.RTR_X].forEach(function (x) {
            [1.75, 5.35, 7.35].forEach(function (z) {
                sens.add(box(0.10, 0.05, 0.10, mats.galvSteel, x + 0.74, -0.18, z), box(0.12, 0.05, 0.05, mats.safetyOrange, x + 0.70, -0.14, z));
            });
        });
        Z.compactGroup(sens);
        Z.tagEquipment(sens, 'line_sensors');
        scene.add(sens);

        return {
            leftSideUnits: leftSideUnits,
            rightSideUnits: rightSideUnits,
            setPorBender: setPorBender,
            leftShear: leftShear,
            rightShear: rightShear,
            rotateLineRolls: function (dt, surfaceSpeed, dir) {
                if (!surfaceSpeed || !dir) return;
                const v = surfaceSpeed * dir;
                rotatingRolls.forEach(function (r) {
                    const a = (v / r.radius) * dt;
                    r.mesh.rotation.z += r.inverted ? a : -a;
                });
            }
        };
    }

    global.ZRM.buildZrmLineUnits = buildZrmLineUnits;
})(window);
