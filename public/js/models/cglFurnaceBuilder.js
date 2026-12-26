/**
 * V7 CGL 縦型焼鈍炉ビルダー
 * 予熱帯 → 輻射加熱帯（W形ラジアントチューブ） → 均熱帯 → ジェット冷却帯 → 均圧帯（ターンダウンロール）
 * 操作側の炉壁は透明パネルとし、炉内のロール・チューブ・帯鋼が見える。帯鋼は温度に応じて赤熱する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 炉内の板温(℃)。帯ごとの代表値（一般的なめっき原板の熱サイクル） */
    const ZONE_TEMP = Object.freeze({ ph: [60, 250], rth: [250, 790], soak: [790, 800], cool: [800, 470] });

    function buildCglFurnace(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const xroll = Z.makeXRoll;
        const RL = Z.stripRoll;
        const P = Z.stripPoint;
        const R = L.HEARTH_R;
        const C = R + L.HT;
        const HD = L.HEARTH_PITCH;
        const YB = L.FURNACE_BOT;
        const YT = L.FURNACE_TOP;
        const DY = L.DECK_PASS_Y;
        const zones = L.FURNACE_ZONES;
        const reg = ctx.processRolls;
        const y0 = YB - 0.85;
        const y1 = YT + 0.85;
        const ZW = 1.08;                 // 炉内幅の半分
        const WT = 0.20;                 // 炉壁厚
        const NAMES = { ph: '予熱帯', rth: '加熱帯', soak: '均熱帯', cool: '冷却帯' };
        const IDS = { ph: 'cgl_preheat', rth: 'cgl_radiant', soak: 'cgl_soaking', cool: 'cgl_jet_cooling' };
        const items = [P(zones[0].x0 - 0.95, DY)];

        /** 炉内ロール（貫通軸・軸受・駆動電動機） */
        function hearth(g, f, x, y, hot, s) {
            const m = zroll(R, 1.50, hot ? mats.hearthRollHot : mats.hearthRoll, x, y, 0, 40);
            Z.addRollRotationMark(m, R * 0.92, 0.76, mats.safetyOrange);
            g.add(m);
            reg.push({ mesh: m, radius: R, inverted: s > 0 });
            f.add(zroll(0.085, 2.90, mats.galvSteel, x, y, 0, 18));
            [-1, 1].forEach(function (k) {
                const fl = Z.makeBoltedFlange(0.21, 0.06, 8, mats.furnaceFrame, mats.darkSteel);
                fl.position.set(x, y, k * (ZW + WT + 0.04));
                f.add(fl, box(0.26, 0.24, 0.14, mats.frameBlue, x, y, k * (ZW + WT + 0.16)), zroll(0.09, 0.05, mats.brass, x, y, k * (ZW + WT + 0.25), 18));
            });
            const mt = Z.makeCoolingMotor(0.13, 0.32, mats.motorBody, mats.darkSteel);
            mt.position.set(x, y, -(ZW + WT + 0.78));
            f.add(box(0.26, 0.28, 0.24, mats.frameBlue, x, y, -(ZW + WT + 0.42)), mt);
            items.push(RL(x, y, C, s));
        }

        /** 角形の炉殻。openings: 側壁の開口 [[side(-1/1), yCenter, half]] */
        function casing(f, xa, xb, ya, yb, wall, openings) {
            const w = xb - xa;
            const cx = (xa + xb) / 2;
            const h = yb - ya;
            const shell = new THREE.Group();
            shell.add(box(w, h, WT * 0.5, mats.furnaceShell, cx, ya + h / 2, -(ZW + WT * 0.75)), box(w, WT, ZW * 2 + WT * 2, mats.furnaceShell, cx, yb + WT / 2, 0), box(w, WT, ZW * 2 + WT * 2, mats.furnaceShell, cx, ya - WT / 2, 0));
            shell.add(box(w - 0.12, h, WT * 0.5, wall, cx, ya + h / 2, -(ZW + WT * 0.25)), box(w - 0.12, 0.05, ZW * 2, wall, cx, yb - 0.025, 0), box(w - 0.12, 0.05, ZW * 2, wall, cx, ya + 0.025, 0));
            [[-1, xa], [1, xb]].forEach(function (s) {
                const cuts = openings.filter(function (o) { return o[0] === s[0]; }).map(function (o) { return [o[1] - o[2], o[1] + o[2]]; }).sort(function (a, b) { return a[0] - b[0]; });
                let y = ya;
                cuts.concat([[yb, yb]]).forEach(function (c) {
                    if (c[0] - y > 0.02) {
                        shell.add(box(WT * 0.5, c[0] - y, ZW * 2 + WT, mats.furnaceShell, s[1] - s[0] * WT * 0.25, (y + c[0]) / 2, 0));
                        shell.add(box(WT * 0.4, c[0] - y, ZW * 2, wall, s[1] - s[0] * WT * 0.70, (y + c[0]) / 2, 0));
                    }
                    y = c[1];
                });
            });
            Z.compactGroup(shell);
            // 操作側：上下の帯板と縦枠、間は透明パネル
            const fz = ZW + WT * 0.5;
            f.add(box(w, 0.36, WT, mats.furnaceShell, cx, ya + 0.18, fz), box(w, 0.36, WT, mats.furnaceShell, cx, yb - 0.18, fz));
            [xa + 0.07, xb - 0.07].forEach(function (x) { f.add(box(0.14, h, WT, mats.furnaceShell, x, ya + h / 2, fz)); });
            const glass = box(w - 0.28, h - 0.72, 0.03, mats.furnaceGlass, cx, ya + h / 2, fz);
            glass.userData.noShadow = true;
            // 外周の補強梁（バックステー）
            const nb = Math.max(2, Math.round(h / 2.2));
            for (let i = 1; i < nb; i++) {
                const y = ya + h / nb * i;
                f.add(box(w + 0.10, 0.16, 0.12, mats.furnaceFrame, cx, y, -(ZW + WT + 0.06)));
            }
            const nv = Math.max(1, Math.round(w / 1.7));
            for (let i = 0; i <= nv; i++) f.add(box(0.14, h + 0.4, 0.14, mats.furnaceFrame, xa + 0.09 + (w - 0.18) / nv * i, ya + h / 2, -(ZW + WT + 0.17)));
            return { shell: shell, glass: glass };
        }

        /** W形ラジアントチューブ1本（4脚・Uベンド・操作側のバーナー） */
        function radiantTube(f, x, y) {
            const p = 0.27;
            for (let i = 0; i < 4; i++) f.add(zroll(0.078, 1.72, mats.radiantTube, x, y + (i - 1.5) * p, 0.02, 14));
            [[-1, 0.5], [1, -0.5], [1, 1.5], [1, -1.5]].forEach(function (b, k) {
                if (k > 1) { f.add(zroll(0.082, 0.30, mats.darkSteel, x, y + b[1] * p, ZW - 0.05, 14)); return; }
            });
            [[-0.86, -1], [-0.86, 1], [0.90, 0]].forEach(function (b) {
                const u = new THREE.Mesh(new THREE.TorusGeometry(p / 2, 0.078, 10, 12, Math.PI), mats.radiantTube);
                u.rotation.y = b[0] < 0 ? Math.PI / 2 : -Math.PI / 2;
                u.rotation.order = 'YXZ';
                u.rotation.z = -Math.PI / 2;
                u.position.set(x, y + b[1] * p, b[0]);
                f.add(u);
            });
            // バーナー（燃料ガス・燃焼空気の接続口）
            f.add(box(0.20, 0.20, 0.20, mats.safetyOrange, x, y - 1.5 * p, ZW + WT + 0.12), zroll(0.055, 0.14, mats.gasPipe, x, y - 1.5 * p, ZW + WT + 0.28, 12));
            f.add(box(0.18, 0.18, 0.12, mats.galvSteel, x, y + 1.5 * p, ZW + WT + 0.08));
        }

        zones.forEach(function (zn, zi) {
            const g = new THREE.Group();
            const f = new THREE.Group();
            const hot = zn.key === 'rth' || zn.key === 'soak';
            const wall = hot ? mats.refractoryHot : mats.refractory;
            const xa = zn.x0 - C - 0.28;
            const xb = zn.x1 + C + 0.28;
            const first = zi === 0;
            // ロール列と帯鋼経路
            if (first) hearth(g, f, zn.x0 - C, DY + C, false, 1);
            else hearth(g, f, zn.x0 - C, YB, hot, 1);
            for (let j = 0; j < zn.n / 2; j++) {
                hearth(g, f, zn.x0 + (2 * j + 0.5) * HD, YT, hot, -1);
                if (j < zn.n / 2 - 1) hearth(g, f, zn.x0 + (2 * j + 1.5) * HD, YB, hot, 1);
            }
            hearth(g, f, zn.x1 + C, YB, hot || zn.key === 'ph', 1);
            const open = [[1, YB - C, 0.16]];
            open.push(first ? [-1, DY, 0.16] : [-1, YB - C, 0.16]);
            const cs = casing(f, xa, xb, y0, y1, wall, open);
            g.add(cs.shell);
            cs.shell.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });

            // 炉帯ごとの内部設備
            for (let k = 0; k < zn.n - 1; k++) {
                const x = zn.x0 + (k + 0.5) * HD;
                if (zn.key === 'rth' || (zn.key === 'soak' && k !== 1)) {
                    const ys = zn.key === 'rth' ? [3.55, 5.05, 6.55, 8.05, 9.35] : [4.2, 6.4, 8.6];
                    ys.forEach(function (y) { radiantTube(f, x, y); });
                } else if (zn.key === 'cool' || zn.key === 'ph') {
                    // ジェットノズル箱（両面にスリットノズル）
                    const jy = zn.key === 'cool' ? [4.1, 6.4, 8.7] : [4.6, 8.0];
                    jy.forEach(function (y) {
                        const hh = zn.key === 'cool' ? 1.75 : 2.5;
                        f.add(box(0.34, hh, 1.70, mats.galvSteel, x, y, 0));
                        for (let q = -3; q <= 3; q++) [-1, 1].forEach(function (s) { f.add(box(0.10, 0.035, 1.56, mats.frameBlue, x + s * 0.20, y + q * hh / 7.6, 0)); });
                        f.add(zroll(0.15, 0.34, mats.exhaustDuct, x, y, -(ZW + 0.02), 20));
                    });
                }
            }
            // 冷却帯・予熱帯の循環ファンとダクト（駆動側）
            if (zn.key === 'cool' || zn.key === 'ph') {
                const jy = zn.key === 'cool' ? [4.1, 6.4, 8.7] : [4.6, 8.0];
                const mx = (zn.x0 + zn.x1) / 2;
                jy.forEach(function (y, i) {
                    f.add(xroll(0.24, zn.x1 - zn.x0 + 0.2, mats.exhaustDuct, mx, y, -(ZW + WT + 0.44), 24));
                    const fx = mx + (i % 2 ? 0.8 : -0.8);
                    f.add(Z.makePipeRun([[fx, y, -(ZW + WT + 0.44)], [fx, y, -2.7]], 0.22, mats.exhaustDuct), zroll(0.50, 0.40, mats.frameTeal, fx, y, -2.95, 34), box(0.36, 0.56, 0.34, mats.frameTeal, fx + 0.34, y + 0.36, -2.95));
                    const m = Z.makeCoolingMotor(0.20, 0.44, mats.motorBody, mats.darkSteel);
                    m.position.set(fx, y, -3.48);
                    f.add(m, box(0.40, 0.10, 1.10, mats.darkSteel, fx, y - 0.56, -3.2));
                });
            }
            // 燃料ガス・燃焼空気の主管（操作側下部を横走り）
            if (hot) {
                const gx = (xa + xb) / 2;
                f.add(xroll(0.065, xb - xa - 0.2, mats.gasPipe, gx, y0 + 0.62, ZW + WT + 0.52, 18), xroll(0.11, xb - xa - 0.2, mats.galvSteel, gx, y0 + 0.30, ZW + WT + 0.52, 20));
                for (let k = 0; k < zn.n - 1; k++) {
                    if (zn.key === 'soak' && k === 1) continue;
                    const x = zn.x0 + (k + 0.5) * HD + 0.16;
                    f.add(post(0.026, (zn.key === 'rth' ? 8.9 : 8.2) - y0 - 0.6, mats.gasPipe, x, (y0 + 0.6 + (zn.key === 'rth' ? 8.9 : 8.2)) / 2, ZW + WT + 0.42, 8));
                }
            }
            // 炉名板・のぞき窓・温度計
            f.add(box(1.7, 0.30, 0.02, Z.makeSignMaterial([NAMES[zn.key]], '#1f3a5a', '#ffffff', 1.7, 0.30), (xa + xb) / 2, y1 - 0.18, ZW + WT + 0.015));
            [y0 + 2.2, y1 - 1.6].forEach(function (y) { f.add(Z.makeCylinderBetween([xb - 0.07, y, ZW + WT], [xb - 0.07, y, ZW + WT + 0.16], 0.03, mats.brass, 10), box(0.10, 0.12, 0.08, mats.panelPaint, xb - 0.07, y, ZW + WT + 0.20)); });
            // スロート（次の炉帯との接続・蛇腹）
            const nx = zi < zones.length - 1 ? zones[zi + 1].x0 - C - 0.28 : L.TURN_X - C - 0.28;
            f.add(box(nx - xb, 0.10, ZW * 2, mats.furnaceShell, (xb + nx) / 2, YB - C + 0.21, 0), box(nx - xb, 0.10, ZW * 2, mats.furnaceShell, (xb + nx) / 2, YB - C - 0.21, 0));
            [-1, 1].forEach(function (s) { f.add(box(nx - xb, 0.50, 0.08, mats.furnaceShell, (xb + nx) / 2, YB - C, s * (ZW - 0.02))); });
            for (let i = 1; i < 3; i++) f.add(box(0.035, 0.62, ZW * 2 + 0.16, mats.furnaceFrame, xb + (nx - xb) / 3 * i, YB - C, 0));
            // 炉体の脚
            [xa + 0.3, xb - 0.3].forEach(function (x) { [-0.95, 0.95].forEach(function (z) { f.add(box(0.26, y0 - WT, 0.26, mats.furnaceFrame, x, (y0 - WT) / 2, z), box(0.50, 0.04, 0.50, mats.darkSteel, x, 0.02, z)); }); });
            Z.compactGroup(f);
            g.add(f, cs.glass);
            Z.tagEquipment(g, IDS[zn.key]);
            root.add(g);
        });

        // ------------------------------------------------------------
        // 入口シール・均圧帯（ターンダウンロール）
        // ------------------------------------------------------------
        const eg = new THREE.Group();
        const ef = new THREE.Group();
        const ex = zones[0].x0 - C - 0.62;
        [[-0.117, false], [0.117, true]].forEach(function (r) { reg.push({ mesh: Z.addLineRoll(eg, ef, mats, ex, DY + r[0], 0.11, { len: 1.46 }), radius: 0.11, inverted: r[1] }); });
        ef.add(box(0.56, 0.10, 2.2, mats.furnaceFrame, ex, DY + 0.40, 0), box(0.56, 0.10, 2.2, mats.furnaceFrame, ex, DY - 0.40, 0));
        [-1.0, 1.0].forEach(function (z) { ef.add(box(0.56, 0.86, 0.10, mats.furnaceFrame, ex, DY, z), box(0.24, DY - 0.45, 0.20, mats.furnaceFrame, ex, (DY - 0.45) / 2, z)); });
        Z.compactGroup(ef);
        eg.add(ef);
        Z.tagEquipment(eg, 'cgl_preheat');
        root.add(eg);

        const tg = new THREE.Group();
        const tf = new THREE.Group();
        const TX = L.TURN_X;
        hearth(tg, tf, TX - C, YB, false, 1);
        hearth(tg, tf, TX + C, L.TURN_Y, false, -1);
        const txa = TX - C - 0.28;
        const txb = TX + C * 2 + 0.24;
        const ty1 = L.TURN_Y + 0.85;
        const tc = casing(tf, txa, txb, y0, ty1, mats.refractory, [[-1, YB - C, 0.16], [1, 5.92, 0.76]]);
        tg.add(tc.shell);
        tc.shell.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });
        tf.add(box(1.3, 0.28, 0.02, Z.makeSignMaterial(['均圧帯'], '#1f3a5a', '#ffffff', 1.3, 0.28), (txa + txb) / 2, ty1 - 0.18, ZW + WT + 0.015));
        [txa + 0.2, txb - 0.2].forEach(function (x) { [-0.95, 0.95].forEach(function (z) { tf.add(box(0.22, y0 - WT, 0.22, mats.furnaceFrame, x, (y0 - WT) / 2, z)); }); });
        Z.compactGroup(tf);
        tg.add(tf, tc.glass);
        Z.tagEquipment(tg, 'cgl_equalizing');
        root.add(tg);
        items.push(RL(L.SINK_X, L.SINK_Y, C, 1));

        // ------------------------------------------------------------
        // 炉周り：点検架台・燃焼空気ファン・換熱器・煙突・雰囲気ガス
        // ------------------------------------------------------------
        const sg = new THREE.Group();
        const fx0 = zones[0].x0 - 0.9;
        const fx1 = zones[3].x1 + 0.9;
        const fl = fx1 - fx0;
        const fc = (fx0 + fx1) / 2;
        [3.6, 7.4, 11.2].forEach(function (y) {
            sg.add(box(fl, 0.05, 1.05, mats.checkerPlate || mats.galvSteel, fc, y, -4.45), Z.makeHandrail([fx0, y, -4.95], [fx1, y, -4.95], 1.05, mats.safetyYellow));
            [-4.0, -4.9].forEach(function (z) { const b = Z.makeIBeam(fl, 0.20, 0.12, 0.018, 0.012, mats.furnaceFrame, 'x'); b.position.set(fc, y - 0.13, z); sg.add(b); });
        });
        for (let x = fx0 + 0.2; x <= fx1; x += fl / 5 - 0.08) { const c = Z.makeIBeam(11.1, 0.24, 0.22, 0.024, 0.016, mats.furnaceFrame, 'y'); c.position.set(x, 5.55, -4.9); sg.add(c, box(0.45, 0.04, 0.45, mats.darkSteel, x, 0.02, -4.9)); }
        const ld = Z.makeLadder(11.2, mats.safetyYellow, true);
        ld.rotation.y = Math.PI / 2;
        ld.position.set(fx1 + 0.35, 0, -4.45);
        sg.add(ld);
        // 炉頂の点検歩廊
        const yTop = y1 + 0.24;
        sg.add(Z.makeHandrail([fx0, yTop, 1.25], [fx1, yTop, 1.25], 1.0, mats.safetyYellow), Z.makeHandrail([fx0, yTop, -1.25], [fx1, yTop, -1.25], 1.0, mats.safetyYellow));
        Z.finishDetail(root, sg, 'cgl_furnace_platform');

        const cg = new THREE.Group();
        const cx = (zones[1].x0 + zones[1].x1) / 2;
        // 排ガス集合管 → 換熱器 → 煙突
        cg.add(xroll(0.32, zones[2].x1 - zones[1].x0 + 1.0, mats.exhaustDuct, (zones[1].x0 + zones[2].x1) / 2, 10.2, -1.95, 26));
        for (let x = zones[1].x0 + 0.4; x < zones[2].x1; x += 1.63) cg.add(Z.makeCylinderBetween([x, 9.4, -1.30], [x, 10.2, -1.95], 0.11, mats.exhaustDuct, 14));
        cg.add(Z.makePipeRun([[cx, 10.2, -1.95], [cx, 10.2, -7.2], [cx, 4.4, -7.2]], 0.32, mats.exhaustDuct));
        cg.add(box(2.0, 2.5, 1.7, mats.frameTeal, cx, 3.2, -7.2), box(2.2, 0.12, 1.9, mats.galvSteel, cx, 4.48, -7.2), box(2.2, 0.12, 1.9, mats.galvSteel, cx, 1.95, -7.2));
        [[-0.8, -0.65], [0.8, -0.65], [-0.8, 0.65], [0.8, 0.65]].forEach(function (p) { cg.add(box(0.18, 1.9, 0.18, mats.darkSteel, cx + p[0], 0.95, -7.2 + p[1])); });
        cg.add(Z.makePipeRun([[cx + 1.0, 3.2, -7.2], [cx + 3.3, 3.2, -7.2]], 0.34, mats.exhaustDuct), post(0.52, 19.6, mats.stackPaint, cx + 3.6, 9.8, -7.2, 36), post(0.75, 0.30, mats.concreteMat, cx + 3.6, 0.15, -7.2, 30));
        [5, 10, 15, 19.4].forEach(function (y) { cg.add(post(0.56, 0.08, mats.darkSteel, cx + 3.6, y, -7.2, 32)); });
        cg.add(post(0.53, 0.9, mats.safetyOrange, cx + 3.6, 18.6, -7.2, 32));
        // 燃焼空気ファン2台
        [-1.9, -4.1].forEach(function (d) {
            const x = cx + d;
            cg.add(zroll(0.55, 0.46, mats.frameTeal, x, 0.95, -7.3, 36), box(0.42, 0.75, 0.42, mats.frameTeal, x + 0.36, 1.45, -7.3), box(1.3, 0.12, 1.9, mats.darkSteel, x, 0.06, -7.6), box(0.9, 0.32, 0.40, mats.darkSteel, x, 0.28, -7.3));
            const m = Z.makeCoolingMotor(0.24, 0.55, mats.motorBody, mats.darkSteel);
            m.position.set(x, 0.95, -8.05);
            cg.add(m, box(0.44, 0.60, 0.5, mats.darkSteel, x, 0.42, -8.05));
            cg.add(Z.makePipeRun([[x + 0.36, 1.8, -7.3], [x + 0.36, 5.4, -7.3], [cx - 0.95, 5.4, -7.3]], 0.17, mats.galvSteel));
        });
        cg.add(Z.makePipeRun([[cx - 0.95, 5.4, -7.3], [cx - 0.95, 5.4, -5.64], [cx - 0.95, 0.45, -5.64], [cx - 0.95, 0.45, 1.80]], 0.16, mats.galvSteel));
        Z.finishDetail(root, cg, 'cgl_combustion');

        const ng = new THREE.Group();
        const nx = zones[3].x0 + 1.2;
        // 窒素・水素混合装置と供給管
        [0, 1].forEach(function (i) { const t = Z.makeVerticalTank(0.55, 2.6, i ? mats.frpTank : mats.stackPaint, mats); t.position.set(nx + i * 1.5, 0, -8.2); ng.add(t); });
        const pb = Z.makeControlBox(1.0, 1.7, 0.45, mats, mats.ledGreen);
        pb.position.set(nx + 3.0, 0, -8.2);
        ng.add(pb, box(1.0, 0.45, 0.02, Z.makeSignMaterial(['水素使用', '火気厳禁'], '#c9302c', '#ffffff', 1.0, 0.45), nx + 3.0, 2.1, -7.96), box(0.05, 0.4, 0.05, mats.darkSteel, nx + 3.0, 1.95, -8.0));
        ng.add(Z.makePipeRun([[nx, 3.0, -8.2], [nx, 5.9, -8.2], [nx, 5.9, -1.95], [nx, 5.2, -1.95]], 0.07, mats.nitrogenPipe), Z.makePipeRun([[nx + 1.5, 3.0, -8.2], [nx + 1.5, 5.6, -8.2], [nx + 0.2, 5.6, -8.2]], 0.05, mats.gasPipe), xroll(0.07, zones[3].x1 - zones[1].x0, mats.nitrogenPipe, (zones[1].x0 + zones[3].x1) / 2, 5.2, -1.95, 16));
        Z.finishDetail(root, ng, 'cgl_atmosphere_gas');

        // ------------------------------------------------------------
        // 炉内帯鋼：経路を一定長に分け、位置ごとの板温で色を変える
        // ------------------------------------------------------------
        const path = Z.solveStripPath(items.concat([P(L.POT_X, L.SINK_Y + 0.6)]));
        function tempAt(x) {
            for (let i = 0; i < zones.length; i++) {
                const zn = zones[i];
                const T = ZONE_TEMP[zn.key];
                if (x <= zn.x1 + C) { const k = Z.clamp01((x - zn.x0) / (zn.x1 - zn.x0)); return T[0] + (T[1] - T[0]) * k; }
            }
            return 465;
        }
        const chunks = Z.splitStripPath(path, 5.2);
        const hotMats = {};
        chunks.forEach(function (pts, i) {
            let sx = 0;
            pts.forEach(function (p) { sx += p[0]; });
            const t = Math.round(tempAt(sx / pts.length) / 20) * 20;
            if (!hotMats[t]) hotMats[t] = Z.makeHotStripMaterial(mats, t);
            const s = Z.createStrip(mats, pts.length + 4);
            s.mesh.material = hotMats[t];
            s.mesh.name = 'cgl_strip_furnace_' + (i + 1);
            s.setPoints(pts);
            root.add(s.mesh);
            ctx.mainStrips.push(s);
        });
        return { furnaceTempAt: tempAt, snoutFrom: { x: TX + C, y: L.TURN_Y } };
    }

    global.ZRM.CGL_ZONE_TEMP = ZONE_TEMP;
    global.ZRM.buildCglFurnace = buildCglFurnace;
})(window);
