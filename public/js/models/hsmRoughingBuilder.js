/**
 * V11 熱延 粗圧延ビルダー
 * 1次デスケーラー、エッジャー付き可逆粗圧延機2基（R1 2段式・R2 4段式）、サイドガイド、テーブル、保熱カバー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** デスケーラー（高圧水で酸化膜を吹き飛ばす箱）。上下のノズル列と水しぶき */
    function buildDescaler(root, mats, L, o) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const T = L.TABLE_Y;
        const g = new THREE.Group();
        const w = o.w;
        [-1, 1].forEach(function (s) { g.add(box(w, 1.7, 0.14, mats.stackPaint, 0, 1.15, s * 1.45), box(w + 0.16, 0.12, 0.24, mats.darkSteel, 0, 0.30, s * 1.45)); });
        g.add(box(w, 0.12, 3.0, mats.stackPaint, 0, 2.02, 0), box(w * 0.5, 0.36, 1.6, mats.stackPaint, 0, 2.26, 0));
        [-w / 2, w / 2].forEach(function (x) { g.add(box(0.10, 0.62, 2.9, mats.stackPaint, x, 1.75, 0)); for (let i = -5; i <= 5; i++) g.add(box(0.03, 0.18, 0.05, mats.darkSteel, x, 1.36, i * 0.17)); });
        o.rows.forEach(function (x) {
            [T + 0.46, T - 0.36].forEach(function (y) { g.add(Z.makeZRoll(0.085, 2.3, mats.waterPipe, x, y, 0, 20)); for (let i = -8; i <= 8; i++) g.add(Z.makePost(0.02, 0.08, mats.brass, x, y + (y > T ? -0.10 : 0.10), i * 0.085, 8)); });
            g.add(Z.makePipeRun([[x, T + 0.46, -1.2], [x, T + 0.46, -2.2], [x, 0.3, -2.2], [x, 0.3, -3.2]], 0.075, mats.waterPipe));
        });
        g.add(box(w, 0.30, 0.5, mats.frameBlue, 0, 0.30, -3.2));
        g.position.x = o.x;
        Z.finishDetail(root, g, o.id);
        const sp = new THREE.Group();
        o.rows.forEach(function (x) {
            [[0.30, T + 0.21, 0.36], [-0.28, T - 0.15, 0.30]].forEach(function (q) {
                const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.22, q[2], 12, 1, true), mats.waterCurtain);
                m.scale.set(1, 1, 5.6);
                if (q[0] < 0) m.rotation.x = Math.PI;
                m.position.set(x, q[1], 0);
                sp.add(m);
            });
        });
        sp.position.x = o.x;
        Z.compactGroup(sp);
        Z.tagEquipment(sp, o.id);
        sp.traverse(function (m) { if (m.isMesh) { m.castShadow = false; m.userData.noPick = true; } });
        root.add(sp);
        const mist = [-1, 1].map(function (s) {
            // 高圧水が当たった鋼から、出入口の隙間を通って勢いよく吹き出す水煙
            const p = Z.createMist({ n: 90, area: [0.3, 0.5, 1.7], rise: 1.7, drift: [s * 1.7, 0, 0.1], spread: [0.6, 1.3], size0: 0.35, size1: 1.9, life: 1.7, opacity: 0.42 });
            p.group.position.set(o.x + s * w * 0.5, T + 0.35, 0);
            root.add(p.group);
            return p;
        });
        /** on: 噴射中か、linger: 噴射を止めた後に残る水煙の強さ（省略時は on に合わせる） */
        return { set: function (on, clock, linger) { sp.visible = Boolean(on); mist.forEach(function (p) { p.set(on ? 1 : (linger || 0), clock); }); } };
    }

    function buildHsmRoughing(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.HSM_LAYOUT;
        const T = L.TABLE_Y;
        const F = L.FURNACE;
        const box = Z.makeBox;
        const W = L.SLAB_W;
        const place = function (u, x) { u.group.position.x = x; root.add(u.group); return u; };
        const pull = function (u) { u.housing.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); }); return u; };

        // --- テーブル ---
        const step = 0.62;
        const t0 = F.x - 0.31 - step * 4;
        const e1in = L.E1_X - 0.80;
        const tables = [
            Z.addRollerTable(root, mats, { x0: t0, x1: t0 + step * 17, y: T, pitch: step, id: 'hsm_furnace_table' }),
            Z.addRollerTable(root, mats, { x0: t0 + step * 18.4, x1: e1in, y: T, pitch: 0.62, margin: 0.12, id: 'hsm_rough_table' }),
            Z.addRollerTable(root, mats, { x0: L.R1_X + 1.55, x1: L.E2_X - 0.80, y: T, pitch: 0.66, margin: 0.12, id: 'hsm_rough_table' }),
            Z.addRollerTable(root, mats, { x0: L.R2_X + 1.55, x1: L.CROP_X - 0.95, y: T, pitch: 0.70, id: 'hsm_delay_table' })
        ];
        // 竪ロール圧延機と水平圧延機の間の送りロール
        const feed = [[L.E1_X, L.R1_X], [L.E2_X, L.R2_X]].map(function (p) { return Z.addRollerTable(root, mats, { x0: p[0] + 0.80, x1: p[1] - 1.42, y: T, pitch: 0.60, margin: 0.12, motors: false, legs: false, len: 1.5, r: 0.15, id: 'hsm_rough_table' }); });

        const hsb = buildDescaler(root, mats, L, { x: L.HSB_X, w: 2.3, rows: [-0.42, 0.42], id: 'hsm_descaler1' });

        // --- 高圧水ポンプ ---
        const pm = new THREE.Group();
        [0, 2.3, 4.6].forEach(function (dx) {
            const p = Z.makePumpSet(1.7, mats, mats.waterPipe);
            p.position.set(L.HSB_X - 2.0 + dx, 0, -7.4);
            pm.add(p, Z.makePipeRun([[L.HSB_X - 1.44 + dx, 1.2, -7.26], [L.HSB_X - 1.44 + dx, 2.1, -7.26], [L.HSB_X - 1.44 + dx, 2.1, -5.6]], 0.08, mats.waterPipe));
        });
        pm.add(Z.makeCylinderBetween([L.HSB_X - 1.9, 2.1, -5.6], [L.HSB_X + 3.6, 2.1, -5.6], 0.11, mats.waterPipe), Z.makePipeRun([[L.HSB_X, 2.1, -5.6], [L.HSB_X, 0.35, -5.6], [L.HSB_X, 0.35, -3.4]], 0.11, mats.waterPipe));
        const acc = Z.makeVerticalTank(0.62, 3.4, mats.frameBlue, mats);
        acc.position.set(L.HSB_X + 4.4, 0, -5.8);
        pm.add(acc);
        Z.finishDetail(root, pm, 'hsm_descale_pump');

        // --- R1（2段式・上下別電動機） ---
        const e1 = place(Z.createEdger(mats, { r: 0.46, pass: T, width: W, name: 'E1', id: 'hsm_e1' }), L.E1_X);
        const r1 = pull(place(Z.createHotStand(mats, { wr: L.R1_WR_R, bur: 0, barrel: 1.70, pass: T, gapMax: 0.32, screw: true, name: 'R1', drive: { motorR: 0.92, twin: true }, ids: { housing: 'hsm_r1', wr: 'hsm_r1_roll', bur: 'hsm_r1_roll', agc: 'hsm_r_screwdown', drive: 'hsm_r1_drive' } }), L.R1_X));
        // --- R2（4段式・上下別電動機） ---
        const e2 = place(Z.createEdger(mats, { r: 0.42, pass: T, width: W, name: 'E2', id: 'hsm_e2' }), L.E2_X);
        const r2 = pull(place(Z.createHotStand(mats, { wr: L.R2_WR_R, bur: L.R2_BUR_R, barrel: 1.70, pass: T, gapMax: 0.20, screw: true, name: 'R2', drive: { motorR: 0.92, twin: true }, ids: { housing: 'hsm_r2', wr: 'hsm_r2_roll', bur: 'hsm_r2_roll', agc: 'hsm_r_screwdown', drive: 'hsm_r2_drive' } }), L.R2_X));

        const guides = [[L.E1_X - 3.0, 3.4], [L.R1_X + 3.6, 3.4], [L.E2_X - 3.0, 3.4], [L.R2_X + 3.6, 3.4]].map(function (p) {
            const s = Z.createSideGuide(mats, { len: p[1], pass: T, width: W, id: 'hsm_side_guide' });
            s.group.position.x = p[0];
            root.add(s.group);
            return s;
        });

        // --- 粗圧延機のロール冷却水・デスケーリング ---
        const cool = new THREE.Group();
        const jets = [L.R1_X, L.R2_X].map(function (x) {
            const j = new THREE.Group();
            [-1, 1].forEach(function (s) {
                cool.add(Z.makeZRoll(0.05, 1.7, mats.waterPipe, x + s * 0.92, T + 0.92, 0, 16), Z.makePipeRun([[x + s * 0.92, T + 0.92, 0.85], [x + s * 0.92, T + 0.92, 1.79], [x + s * 1.46, T + 0.92, 1.79], [x + s * 1.46, 3.05, 1.79], [x + s * 1.46, 3.05, -2.2], [x + s * 1.46, 0.2, -2.2]], 0.04, mats.waterPipe));
                const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.5), mats.waterMist);
                m.rotation.set(Math.PI / 2, 0, 0);
                m.position.set(x + s * 0.72, T + 0.88, 0);
                j.add(m);
            });
            Z.compactGroup(j);
            Z.tagEquipment(j, 'hsm_r_cooling');
            j.traverse(function (m) { if (m.isMesh) { m.castShadow = false; m.userData.noPick = true; } });
            root.add(j);
            return j;
        });
        Z.finishDetail(root, cool, 'hsm_r_cooling');
        const steam = [L.R1_X, L.R2_X].map(function (x) {
            const p = Z.createPlume({ n: 9, rise: 2.6, spread: 0.7, size0: 0.4, size1: 1.8, life: 2.2, opacity: 0.30 });
            p.group.position.set(x + 1.0, T + 0.5, 0.2);
            root.add(p.group);
            return p;
        });

        // --- 保熱カバー（上下の断熱板で粗バーの温度低下を抑える） ---
        const cv = new THREE.Group();
        const n = 6;
        const dx = (L.COVER[1] - L.COVER[0]) / n;
        for (let i = 0; i < n; i++) {
            const x = L.COVER[0] + dx * (i + 0.5);
            const w = dx - 0.12;
            const tilt = i % 3 === 1;             // 1枚おきに開けて中を見せる
            const c = new THREE.Group();
            c.add(box(w, 0.10, 2.1, mats.stackPaint, 0, 0, 1.05), box(w - 0.1, 0.09, 1.9, mats.refractory, 0, -0.09, 1.05));
            [-w * 0.35, 0, w * 0.35].forEach(function (k) { c.add(box(0.10, 0.16, 2.1, mats.furnaceFrame, k, 0.12, 1.05)); });
            c.position.set(x, T + 0.52, -1.05);
            c.rotation.x = tilt ? -1.15 : 0;
            cv.add(c, box(w, 0.7, 0.16, mats.plantSteel, x, T + 0.12, -1.28));
            [-w * 0.4, w * 0.4].forEach(function (k) { cv.add(box(0.14, T + 0.5, 0.14, mats.plantSteel, x + k, (T + 0.5) / 2, -1.40), Z.makePost(0.05, 0.7, mats.safetyOrange, x + k, T + 0.6, -1.52, 14)); });
        }
        Z.finishDetail(root, cv, 'hsm_heat_cover');

        return { tables: tables, feed: feed, hsb: hsb, e1: e1, r1: r1, e2: e2, r2: r2, guides: guides, jets: jets, steam: steam };
    }

    global.ZRM.buildHsmDescaler = buildDescaler;
    global.ZRM.buildHsmRoughing = buildHsmRoughing;
})(window);
