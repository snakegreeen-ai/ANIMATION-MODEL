/**
 * V8 ZRM ベンディングロール・シャー
 * ・ベンディングロール：ペイオフリール出口の3本ロール。上ロールを押し下げ、先端の巻きぐせを矯正する
 * ・シャー：ミルの入側（左）と出側（右）の油圧ギロチン。帯鋼の先端・尾端の不良部を切り落とす
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    /** 上ロール下端がパスラインより下がる量（負＝開いて待機） */
    function bendDepth(v) {
        const L = Z.ZRM_LAYOUT;
        return -L.BEND_OPEN + Z.clamp01(v) * (L.BEND_OPEN + L.BEND_DEPTH);
    }

    function buildZrmBender(scene, mats, rotatingRolls) {
        const L = Z.ZRM_LAYOUT;
        const box = Z.makeBox;
        const PASS = L.PASS_Y;
        const R = L.BEND_R;
        const HT = L.STRIP_HT;
        const g = new THREE.Group();
        g.position.x = L.BEND_X;
        const f = new THREE.Group();
        const green = mats.frameTeal;
        [-0.94, 0.94].forEach(function (z) {
            f.add(Z.makeFramePlate([[-0.33, 0.05], [0.33, 0.05], [0.33, 2.24], [-0.33, 2.24]],
                [[[-0.13, PASS - 0.02], [0.13, PASS - 0.02], [0.13, 2.10], [-0.13, 2.10]], [[-0.20, 0.30], [0.20, 0.30], [0.20, 1.20], [-0.20, 1.20]]], 0.12, green, 0, 0, z));
            f.add(box(0.82, 0.05, 0.34, mats.darkSteel, 0, 0.025, z));
            [-0.12, 0.12].forEach(function (x) { f.add(box(0.018, 0.46, 0.15, mats.brass, x, PASS + 0.22, z)); });
        });
        f.add(box(0.40, 0.18, 2.02, green, 0, 2.33, 0), box(0.34, 0.14, 1.78, green, 0, 0.36, 0));
        // 下ロール2本（受け側・駆動）
        [-L.BEND_PITCH, L.BEND_PITCH].forEach(function (dx) {
            const y = PASS - R - HT;
            const r = Z.addLineRoll(g, f, mats, dx, y, R, { len: 1.44, bearingZ: 0.80 });
            rotatingRolls.push({ mesh: r, radius: R });
            f.add(Z.makeZRoll(0.05, 0.26, mats.galvSteel, dx, y, -1.10, 14));
        });
        const m = Z.makeCoolingMotor(0.13, 0.36, mats.motorBody, mats.darkSteel);
        m.position.set(0, PASS - 0.16, -1.66);
        f.add(box(0.62, 0.40, 0.26, mats.frameBlue, 0, PASS - 0.14, -1.34), m, box(0.40, PASS - 0.34, 0.62, mats.frameBlue, 0, (PASS - 0.34) / 2, -1.48), box(0.56, 0.05, 0.76, mats.darkSteel, 0, 0.025, -1.48));
        Z.compactGroup(f);
        // 上ロール（油圧で昇降する曲げロール）
        const up = new THREE.Group();
        const upF = new THREE.Group();
        const top = Z.addLineRoll(up, null, mats, 0, 0, R, { len: 1.44, mat: mats.imr1Roll });
        rotatingRolls.push({ mesh: top, radius: R, inverted: true });
        upF.add(Z.makeZRoll(0.045, 1.90, mats.galvSteel, 0, 0, 0, 16), box(0.14, 0.12, 1.66, mats.safetyYellow, 0, 0.20, 0));
        [-0.94, 0.94].forEach(function (z) { upF.add(box(0.20, 0.24, 0.16, mats.darkSteel, 0, 0.02, z)); });
        [-0.78, 0.78].forEach(function (z) { upF.add(box(0.10, 0.26, 0.08, mats.safetyYellow, 0, 0.10, z)); });
        Z.compactGroup(upF);
        up.add(upF);
        const cyls = [-0.94, 0.94].map(function (z) { const a = Z.createActuator(mats, 0.060, 0.40, mats.safetyOrange); g.add(a.group); return { a: a, z: z }; });
        g.add(f, up);
        Z.tagEquipment(g, 'por_bender');
        scene.add(g);
        function setBend(v) {
            const y = PASS + R + HT - bendDepth(v);
            up.position.y = y;
            cyls.forEach(function (c) { c.a.set([0, 2.84, c.z], [0, y + 0.12, c.z]); });
        }
        setBend(0);
        return setBend;
    }

    /** side: -1=左（入側） / +1=右（出側） */
    function buildZrmShear(scene, mats, side) {
        const L = Z.ZRM_LAYOUT;
        const box = Z.makeBox;
        const PASS = L.PASS_Y;
        const CROP = L.CROP_LEN;
        const g = new THREE.Group();
        g.position.x = side * L.SHEAR_X;
        const f = new THREE.Group();
        const frame = mats.housingSolid;
        [-0.92, 0.92].forEach(function (z) {
            f.add(Z.makePlate([[-0.21, 0.05], [0.21, 0.05], [0.17, 0.60], [0.17, 2.62], [-0.17, 2.62], [-0.17, 0.60]], 0.14, frame, 0, 0, z));
            f.add(box(0.52, 0.05, 0.30, mats.darkSteel, 0, 0.025, z));
            [-0.115, 0.115].forEach(function (x) { f.add(box(0.03, 0.86, 0.05, mats.brass, x, PASS + 0.42, z * 0.905)); });
        });
        f.add(box(0.32, 0.26, 1.98, frame, 0, 2.49, 0));
        // 固定下刃と受け梁（切り端が両側へ落ちるよう幅を狭くする）
        f.add(box(0.10, 0.34, 1.74, frame, -0.035, PASS - 0.20, 0), box(0.04, 0.10, 1.42, mats.chromeRoll, -0.022, PASS - 0.067, 0));
        // 切り端の回収箱
        [-0.34, 0.34].forEach(function (x) { f.add(box(0.03, 0.70, 1.48, mats.safetyYellow, x, 0.41, 0)); });
        [-0.725, 0.725].forEach(function (z) { f.add(box(0.68, 0.70, 0.03, mats.safetyYellow, 0, 0.41, z)); });
        f.add(box(0.64, 0.44, 1.42, mats.darkSteel, 0, 0.29, 0));
        for (let i = 0; i < 7; i++) {
            const q = box(0.30 + (i % 3) * 0.03, 0.010, 1.10 + (i % 2) * 0.12, mats.stripSteel, (i % 2 ? 0.10 : -0.10), 0.525 + i * 0.013, ((i * 5) % 7 - 3) * 0.018);
            q.rotation.set(0, ((i * 3) % 7 - 3) * 0.03, ((i * 2) % 5 - 2) * 0.05);
            f.add(q);
        }
        // 油圧弁ブロックと配管
        f.add(box(0.22, 0.30, 0.20, mats.panelPaint, 0, 1.10, -1.12), Z.makeHose([[0, 1.26, -1.12], [0.04, 2.1, -1.16], [0, 3.0, -0.52]], 0.018, mats.hoseRubber, 14));
        Z.compactGroup(f);
        const blade = new THREE.Group();
        blade.add(box(0.16, 0.26, 1.62, mats.safetyOrange, 0.02, 0.30, 0));
        const kn = box(0.04, 0.19, 1.44, mats.chromeRoll, 0.022, 0.105, 0);
        kn.rotation.x = 0.035;
        blade.add(kn);
        Z.compactGroup(blade);
        const cyls = [-0.52, 0.52].map(function (z) { const a = Z.createActuator(mats, 0.075, 0.44, mats.safetyOrange); g.add(a.group); return { a: a, z: z }; });
        const crop = box(CROP, 0.016, 1.24, mats.stripSteel, 0, PASS, 0);
        crop.visible = false;
        g.add(f, blade, crop);
        Z.tagEquipment(g, side < 0 ? 'left_shear' : 'right_shear');
        scene.add(g);

        const ease = function (a, b, q) { const c = Z.clamp01((q - a) / (b - a)); return c * c * (3 - 2 * c); };
        function setCut(v) {
            const y = PASS + 0.14 - Z.clamp01(v) * 0.21;
            blade.position.y = y;
            cyls.forEach(function (c) { c.a.set([0.02, 3.10, c.z], [0.02, y + 0.43, c.z]); });
        }
        /**
         * 切り端の落下。end: +1=下流側（先端くず） / -1=上流側（尾端くず）
         * q: 0=切断直後の帯鋼と同じ位置 → 1=回収箱のくずの中。範囲外・不正値では表示しない
         */
        function setCrop(end, q) {
            const on = isFinite(q) && q > 0 && q < 1;
            crop.visible = on;
            if (!on) return;
            const e = end < 0 ? -1 : 1;
            const tilt = 1.25 * (ease(0.10, 0.45, q) - ease(0.72, 0.95, q));
            const slide = 0.09 * (ease(0, 0.22, q) - ease(0.72, 0.95, q));
            const fall = Math.pow(Z.clamp01((q - 0.12) / 0.62), 2);
            crop.position.set(e * (CROP / 2 * Math.cos(tilt) + slide), PASS - Math.sin(tilt) * CROP / 2 * (1 - fall) - fall * (PASS - 0.36), 0);
            crop.rotation.z = -e * tilt;
        }
        setCut(0);
        return { setCut: setCut, setCrop: setCrop };
    }

    Z.zrmBendDepth = bendDepth;
    Z.buildZrmBender = buildZrmBender;
    Z.buildZrmShear = buildZrmShear;
})(window);
