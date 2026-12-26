/**
 * V11 熱延 冷却テーブル・巻取機ビルダー
 * 計測装置、ランアウトテーブルと上下の冷却水、地下巻取機2基（ピンチロール・巻付けロール・マンドレル・先端支持）、
 * コイルカー、フォーク形受け台のコイルコンベヤ、結束機・マーキング装置
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const WRAP_ANGLES = [20, 262, 152];         // 巻付けロールの位置（度）
    const WRAP_R = 0.19;
    const PALLET = 3.5;                         // コンベヤの受け台の間隔（巻取機2基の間隔の半分）

    function buildHsmCoilers(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.HSM_LAYOUT;
        const T = L.TABLE_Y;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const clamp01 = Z.clamp01;
        const RM = L.MANDREL_R;
        const rolls = [];

        // ============================================================
        // 1. 計測装置（板厚・板幅・温度・形状）
        // ============================================================
        const gx = L.GAUGE_X;
        const gg = new THREE.Group();
        [-0.75, 0.75].forEach(function (dx) { [-1.5, 1.5].forEach(function (z) { gg.add(box(0.22, 3.0, 0.22, mats.frameBlue, gx + dx, 1.5, z)); }); });
        gg.add(Z.makeControlBox(2.0, 1.0, 3.4, mats, gx, 3.0, 0), box(1.9, 0.10, 0.10, mats.safetyYellow, gx, 3.56, 1.72));
        [-0.55, 0, 0.55].forEach(function (dz) { gg.add(Z.makePost(0.10, 0.24, mats.darkSteel, gx - 0.4, 2.40, dz, 18)); });
        gg.add(box(0.5, 0.26, 1.7, mats.safetyOrange, gx + 0.45, 2.36, 0), box(0.5, 0.20, 1.5, mats.safetyOrange, gx + 0.45, 0.42, 0), box(1.2, 0.34, 0.02, Z.makeSignMaterial(['放射線管理区域'], '#f2c21a', '#1a1a1a', 1.2, 0.34), gx, 3.0, 1.72));
        const lad = Z.makeLadder(3.5, mats.safetyYellow, false);
        lad.position.set(gx + 1.15, 0, -1.4);
        lad.rotation.y = Math.PI / 2;
        gg.add(lad);
        Z.finishDetail(root, gg, 'hsm_gauge');

        // ============================================================
        // 2. ランアウトテーブル・冷却装置
        // ============================================================
        const D = L.DC_X;
        const px = D.map(function (x) { return x + L.PINCH_DX; });
        const tables = [
            Z.addRollerTable(root, mats, { x0: L.STAND_X[6] + 1.55, x1: px[0] - 0.85, y: T, r: 0.13, pitch: 0.46, len: 1.6, id: 'hsm_runout_table' }),
            Z.addRollerTable(root, mats, { x0: D[0] + 1.35, x1: px[1] - 0.85, y: T, r: 0.13, pitch: 0.46, len: 1.6, id: 'hsm_runout_table' })
        ];
        const R = L.ROT;
        const N = 12;
        const zw = (R[1] - R[0]) / N;
        const lam = new THREE.Group();
        const curtains = [];
        const HY = 2.55;                        // 冷却ヘッダー下端
        const jet = new THREE.CylinderGeometry(0.013, 0.019, HY - 0.18 - T, 5, 1, true);     // 下ほど少し広がる水柱
        const jetMat = new THREE.MeshStandardMaterial({ color: 0xdceaf2, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.62, depthWrite: false });
        for (let i = 0; i < N; i++) {
            const x0 = R[0] + zw * i;
            const xc = x0 + zw / 2;
            lam.add(box(0.16, 3.3, 0.16, mats.plantSteel, x0 + 0.08, 1.65, -1.75), box(0.12, 0.16, 3.5, mats.plantSteel, x0 + 0.08, 3.20, 0));
            const cg = new THREE.Group();
            for (let k = 0; k < 4; k++) {
                const x = x0 + zw * (k + 0.5) / 4;
                lam.add(zroll(0.075, 1.7, mats.waterPipe, x, HY + 0.20, 0, 16), box(0.05, 0.14, 1.5, mats.darkSteel, x, HY + 0.07, 0));
                // 逆U字管
                // ヘッダーの両側に1列ずつ。水は膜ではなく、管ごとの細い水柱が並んで落ちる
                [-0.09, 0.09].forEach(function (dx) {
                    for (let j = -4; j <= 4; j++) {
                        const z = j * 0.17 + (dx > 0 ? 0.085 : 0) - 0.04;
                        lam.add(Z.makePost(0.014, 0.34, mats.galvSteel, x + dx, HY - 0.02, z, 6));
                        cg.add(new THREE.Mesh(jet, jetMat).translateX(x + dx).translateY((HY - 0.18 + T) / 2).translateZ(z));
                    }
                });
                const lo = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.34), mats.waterMist);
                lo.rotation.y = Math.PI / 2;
                lo.position.set(x + 0.12, T - 0.19, 0);
                cg.add(lo);
            }
            lam.add(Z.makeCylinderBetween([xc, HY + 0.20, -0.85], [xc, HY + 0.20, -1.95], 0.10, mats.waterPipe), box(0.24, 0.30, 0.24, mats.frameTeal, xc, HY + 0.24, -1.6));
            Z.compactGroup(cg);
            Z.tagEquipment(cg, 'hsm_laminar');
            cg.traverse(function (m) { if (m.isMesh) { m.castShadow = false; m.userData.noPick = true; } });
            root.add(cg);
            curtains.push({ g: cg, x0: x0, x1: x0 + zw });
        }
        lam.add(Z.makeCylinderBetween([R[0] - 0.4, HY + 0.20, -2.05], [R[1] + 0.4, HY + 0.20, -2.05], 0.24, mats.waterPipe));
        [-1, 1].forEach(function (s) { lam.add(box(R[1] - R[0], 0.10, 0.12, mats.plantSteel, (R[0] + R[1]) / 2, 3.18, s * 1.70)); });
        Z.finishDetail(root, lam, 'hsm_laminar');
        // 高架水槽と配管
        const tk = new THREE.Group();
        const tx = (R[0] + R[1]) / 2;
        [-4.4, 4.4].forEach(function (dx) {
            const t = Z.makeVerticalTank(1.7, 3.4, mats.stackPaint, mats);
            t.position.set(tx + dx, 5.6, -9.2);
            tk.add(t);
            [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(function (p) { tk.add(box(0.22, 5.5, 0.22, mats.plantSteel, tx + dx + p[0], 2.75, -9.2 + p[1])); });
            tk.add(box(3.4, 0.16, 3.4, mats.plantSteel, tx + dx, 5.52, -9.2), Z.makePipeRun([[tx + dx, 5.6, -7.6], [tx + dx, 4.4, -7.6], [tx + dx, 4.4, -2.05], [tx + dx, HY + 0.4, -2.05]], 0.22, mats.waterPipe));
        });
        Z.finishDetail(root, tk, 'hsm_head_tank');
        /** 帯鋼が下にある区間だけ冷却水を出す */
        function setCooling(x0, x1, on) { curtains.forEach(function (c) { c.g.visible = Boolean(on) && c.x1 > x0 && c.x0 < x1; }); }
        // 水冷中の湯気：帯鋼の上に低く広がる濃い湯気と、両側へこぼれて昇る湯気。水が出ている区間だけに出す
        const rotSteam = [
            { n: 260, area: [R[1] - R[0], 0.30, 1.5], rise: 1.5, spread: [1.0, 2.4], size0: 0.5, size1: 1.7, life: 2.6, opacity: 0.50, y: T + 0.18 },
            { n: 130, area: [R[1] - R[0], 0.4, 3.0], rise: 4.6, spread: [1.6, 3.0], drift: [0.6, 0, 0.3], size0: 0.9, size1: 3.2, life: 5.2, opacity: 0.20, y: T + 0.6 }
        ].map(function (o) {
            const p = Z.createMist(o);
            p.group.position.set((R[0] + R[1]) / 2, o.y, 0);
            root.add(p.group);
            return p;
        });

        // ============================================================
        // 3. 地下巻取機
        // ============================================================
        const dcs = D.map(function (dx, n) {
            const P = px[n];
            // --- ピンチロール ---
            const pf = new THREE.Group();
            [-1, 1].forEach(function (s) {
                pf.add(Z.makeFramePlate([[-0.62, 0], [0.62, 0], [0.62, 2.55], [0.42, 2.8], [-0.42, 2.8], [-0.62, 2.55]], [[[-0.34, 0.42], [0.34, 0.42], [0.34, 2.25], [-0.34, 2.25]]], 0.36, mats.housingSolid, P, 0, s * 1.22));
                pf.add(Z.makePost(0.11, 0.62, mats.safetyOrange, P + 0.08, 2.62, s * 1.22, 22));
            });
            pf.add(box(0.9, 0.24, 2.1, mats.housingSolid, P, 2.60, 0), zroll(0.12, 1.4, mats.galvSteel, P, T - 0.25, -1.9, 18));
            const pm = Z.makeCoolingMotor(0.36, 0.9, mats.motorBody, mats.darkSteel);
            pm.position.set(P, T - 0.05, -3.2);
            pf.add(pm, box(0.7, 0.55, 0.9, mats.darkSteel, P, 0.27, -3.2));
            Z.finishDetail(root, pf, 'hsm_pinch_roll');
            const mk = function (r, x, y) {
                const g = new THREE.Group();
                g.add(zroll(r, 1.55, mats.workRoll, 0, 0, 0, 40), zroll(r * 0.42, 2.7, mats.galvSteel, 0, 0, 0, 22));
                Z.compactGroup(g);
                Z.addRollRotationMark(g, r * 0.62, 0.79, mats.safetyOrange);
                g.position.set(x, y, 0);
                Z.tagEquipment(g, 'hsm_pinch_roll');
                root.add(g);
                return { mesh: g, r: r };
            };
            const low = mk(0.25, P, T - 0.25);
            const top = mk(0.42, P + 0.10, T + 0.42);
            // --- 通過ゲート（使わない時は水平の橋、巻く時は上へ逃げる） ---
            const gate = new THREE.Group();
            gate.add(box(2.15, 0.07, 1.45, mats.darkSteel, -1.075, -0.045, 0), box(1.8, 0.10, 0.10, mats.safetyYellow, -1.0, 0.03, 0.70), box(1.8, 0.10, 0.10, mats.safetyYellow, -1.0, 0.03, -0.70), zroll(0.08, 2.0, mats.galvSteel, 0, -0.05, 0, 16));
            Z.compactGroup(gate);
            gate.position.set(dx + 1.05, T, 0);
            Z.tagEquipment(gate, 'hsm_dc_gate');
            root.add(gate);
            const gs = new THREE.Group();
            [-1, 1].forEach(function (s) { gs.add(box(0.24, T - 0.1, 0.20, mats.plantSteel, dx + 1.10, (T - 0.1) / 2, s * 0.98)); });
            Z.finishDetail(root, gs, 'hsm_dc_gate');

            // --- マンドレル・駆動 ---
            const md = Z.createMandrel(mats, { radius: RM, length: 1.46, backLen: 1.55 });
            md.group.position.set(dx, L.DC_Y, 0);
            md.group.add(zroll(0.115, 0.62, mats.galvSteel, 0, 0, 1.16, 24));       // 先端支持に入る軸端
            Z.tagEquipment(md.group, 'hsm_mandrel');
            root.add(md.group);
            const dr = new THREE.Group();
            const gc = Z.buildGearcase(mats, { w: 1.7, h: 2.0, d: 1.2, shaftY: 1.05, bearingR: 0.34 });
            gc.position.set(dx, L.DC_Y - 1.05, -3.6);
            const mm = Z.makeCoolingMotor(0.62, 1.7, mats.motorBody, mats.darkSteel);
            mm.position.set(dx, L.DC_Y, -5.9);
            dr.add(gc, mm, box(1.2, 0.55, 1.6, mats.darkSteel, dx, L.DC_Y - 0.80, -5.9), box(2.2, 1.95, 4.4, mats.concreteMat, dx, L.DC_Y - 2.03, -4.9), zroll(0.18, 0.7, mats.galvSteel, dx, L.DC_Y, -4.6, 22), zroll(0.30, 1.0, mats.galvSteel, dx, L.DC_Y, -2.6, 26));
            Z.finishDetail(root, dr, 'hsm_dc_drive');

            // --- 巻付けロール ---
            const wr = WRAP_ANGLES.map(function (deg, k) {
                const a = deg * Math.PI / 180;
                const u = { c: Math.cos(a), s: Math.sin(a) };
                const g = new THREE.Group();
                g.add(zroll(WRAP_R, 1.42, mats.workRoll, 0, 0, 0, 30), zroll(0.075, 1.9, mats.galvSteel, 0, 0, 0, 16));
                [-1, 1].forEach(function (s) { g.add(zroll(0.15, 0.13, mats.safetyOrange, 0, 0, s * 0.86, 20)); });
                Z.compactGroup(g);
                Z.tagEquipment(g, 'hsm_wrapper');
                root.add(g);
                const cyl = [-1, 1].map(function () { const c = Z.createActuator(mats, 0.075, 0.55, mats.safetyOrange); Z.tagEquipment(c.group, 'hsm_wrapper'); root.add(c.group); return c; });
                const anchor = [[dx + 1.80, L.DC_Y + 0.55], [dx - 1.94, L.DC_Y - 1.42], [dx - 1.92, L.DC_Y + 0.62]][k];
                // 退避位置（下のロールは、コイルカーが下に入れるように横へ逃げる）
                const open = [[1.11, 0.40], [-1.32, -1.16], [-1.04, 0.55]][k];
                return { g: g, u: u, cyl: cyl, anchor: anchor, open: open };
            });
            const wf = new THREE.Group();
            [-1, 1].forEach(function (s) {
                wf.add(box(0.12, 1.9, 0.26, mats.frameTeal, dx + 1.88, L.DC_Y + 0.2, s * 0.86), box(0.12, 1.9, 0.26, mats.frameTeal, dx - 1.98, L.DC_Y + 0.2, s * 0.86), box(0.5, 0.14, 0.26, mats.frameTeal, dx - 1.75, L.DC_Y - 1.60, s * 0.86));
            });
            Z.finishDetail(root, wf, 'hsm_wrapper');

            // --- 先端支持（上へ跳ね上げて、コイルの抜出しを妨げない） ---
            const sp = new THREE.Group();
            const ax = 1.50;
            const ay = 0.72;
            sp.add(Z.makeArmPlate([[0, 0], [-0.6, -0.12], [-ax, -ay]], 0.30, 0.36, 0.20, mats.frameTeal, 0), zroll(0.22, 0.26, mats.frameTeal, -ax, -ay, 0, 32), zroll(0.12, 0.27, mats.brass, -ax, -ay, 0, 26), zroll(0.12, 0.34, mats.galvSteel, 0, 0, 0, 22));
            Z.compactGroup(sp);
            sp.position.set(dx + ax, L.DC_Y + ay, 1.36);
            Z.tagEquipment(sp, 'hsm_dc_support');
            root.add(sp);
            const sb = new THREE.Group();
            sb.add(box(0.40, 0.7, 0.5, mats.frameTeal, dx + 1.75, L.DC_Y + 0.66, 1.40));
            Z.finishDetail(root, sb, 'hsm_dc_support');

            // --- コイル ---
            const coil = Z.createHollowCoil(mats, L.SLAB_W, RM);
            Z.heatCoil(coil, 0.9)(640);       // 巻取り温度は約600℃。動画のコイルと同じ、巻き目が見える暗い赤
            const cg = new THREE.Group();
            cg.add(coil.mesh);
            cg.position.set(dx, L.DC_Y, 0);
            Z.tagEquipment(cg, 'hsm_hot_coil');
            root.add(cg);
            coil.setRadius(0);

            // --- コイルカー ---
            const pit = new THREE.Group();
            [-0.62, 0.62].forEach(function (d) { pit.add(box(0.066, 0.045, 10.6, mats.galvSteel, dx + d, -3.0 + 0.138, 3.4), box(0.15, 0.10, 10.6, mats.darkSteel, dx + d, -2.95, 3.4)); });
            Z.finishDetail(root, pit, 'hsm_coil_car');
            const car = Z.createCoilCar(mats, { pit: 3.0, reach: 0.82, low: -2.02, saddleLen: 0.56 });
            car.group.position.x = dx;
            Z.tagEquipment(car.group, 'hsm_coil_car');
            root.add(car.group);

            // --- 帯鋼（ピンチロール → コイル） ---
            const ST = Z.shownThickness(L.PASSES.f[6]);         // 見た目の板厚
            const strip = Z.createStrip(Object.assign({}, mats, { stripSteel: Z.makeHotMaterial(620, 1.7) }), 60, ST, L.SLAB_W);
            strip.mesh.material.side = THREE.DoubleSide;
            strip.mesh.userData.selfLit = true;
            strip.mesh.userData.noCull = true;
            strip.mesh.name = 'hsm_strip_dc' + (n + 1);
            strip.mesh.visible = false;
            Z.tagEquipment(strip.mesh, 'hsm_strip');
            root.add(strip.mesh);

            const steam = Z.createPlume({ n: 8, rise: 2.6, spread: 0.7, size0: 0.4, size1: 1.7, life: 2.4, opacity: 0.30 });
            steam.group.position.set(dx, 0.1, 0.2);
            root.add(steam.group);

            return {
                x: dx, px: P, coil: coil, car: car, mandrel: md, steam: steam, strip: strip,
                /** コイル中心を (y, z) へ。r=0 で非表示 */
                setCoil: function (r, y, z) { coil.setRadius(r > RM + 0.002 ? r : 0); cg.position.set(dx, y, z); },
                setPinch: function (open) { top.mesh.position.y = T + 0.42 + ST + clamp01(open) * 0.30; },
                setGate: function (k) { gate.rotation.z = -clamp01(k) * 0.52; },
                setSupport: function (open) { sp.rotation.z = -clamp01(open) * 1.36; },
                /** close: 1=板に接触 0=全開。r: 現在のコイル半径 */
                setWrapper: function (close, r) {
                    const d = Math.max(RM, r) + WRAP_R + ST;
                    const q = clamp01(close);
                    wr.forEach(function (w) {
                        const x = dx + w.u.c * d * q + w.open[0] * (1 - q);
                        const y = L.DC_Y + w.u.s * d * q + w.open[1] * (1 - q);
                        w.g.position.set(x, y, 0);
                        w.cyl.forEach(function (c, j) { c.set([w.anchor[0], w.anchor[1], j ? 0.86 : -0.86], [x, y, j ? 0.86 : -0.86]); });
                    });
                },
                /** 帯鋼を k（0〜1）まで出す。tail（0〜1）は尾端が抜けた割合 */
                setStrip: function (r, k, tail) {
                    strip.mesh.visible = k > 0.01 && !(tail > 0.97);
                    if (!strip.mesh.visible) return;
                    const c = Z.stripRoll(dx, L.DC_Y, Math.max(RM, r) + ST / 2, -1);
                    const end = c.r;
                    const list = Z.solveStripPath([Z.stripPoint(P - 0.55, T + ST / 2), Z.stripRoll(P + 0.02, T - 0.25, 0.25 + ST / 2, -1), c, Z.stripPoint(dx + 0.1, L.DC_Y - end - 0.004)]);
                    strip.setPoints(tail > 0 ? Z.trimStripPath(list.slice().reverse(), 1 - tail).reverse() : Z.trimStripPath(list, k));
                },
                roll: function (dl, active) {
                    if (!dl || !isFinite(dl)) return;
                    low.mesh.rotation.z -= dl / low.r;
                    top.mesh.rotation.z += dl / top.r;
                    if (!active) return;
                    const r = Math.max(RM, coil.getRadius());
                    md.group.rotation.z = (md.group.rotation.z - dl / r) % (Math.PI * 2);
                    coil.mesh.rotation.z = md.group.rotation.z;
                    wr.forEach(function (w) { w.g.rotation.z = (w.g.rotation.z + dl / WRAP_R) % (Math.PI * 2); });
                }
            };
        });

        // ============================================================
        // 4. コイルコンベヤ（フォーク形の受け台が片側の台車から張り出す）
        // ============================================================
        const zc = L.CONVEYOR_Z;
        const RAIL = 1.05;
        const xe = L.BUILDING.xMax + 4.6;
        const cv = new THREE.Group();
        const xs = D[0] - 2.6;
        // 走行レールは操作側だけに置き、受け台は片持ちのフォーク形にする（コイルカーの支柱が間を通る）
        [RAIL, RAIL + 0.50].forEach(function (dz) {
            cv.add(box(xe - xs, 0.20, 0.12, mats.safetyYellow, (xs + xe) / 2, 0.12, zc + dz), box(xe - xs, 0.05, 0.07, mats.galvSteel, (xs + xe) / 2, 0.245, zc + dz));
        });
        for (let x = xs + 0.4; x < xe; x += 0.12) cv.add(box(0.075, 0.06, 0.06, mats.darkSteel, x, 0.20, zc + RAIL + 0.25));
        const cvm = Z.makeCoolingMotor(0.24, 0.6, mats.motorBody, mats.darkSteel);
        cvm.position.set(xs - 0.4, 0.42, zc + 2.2);
        cv.add(cvm, box(0.6, 0.5, 1.1, mats.frameBlue, xs - 0.35, 0.28, zc + 1.30));
        // 建屋外の搬送トンネル
        [-1, 1].forEach(function (s) { cv.add(box(4.6, 3.0, 0.12, mats.stackPaint, L.BUILDING.xMax + 2.4, 1.5, zc + s * 1.6)); });
        cv.add(box(4.6, 0.12, 3.3, mats.stackPaint, L.BUILDING.xMax + 2.4, 3.05, zc));
        Z.finishDetail(root, cv, 'hsm_coil_conveyor');
        const RC = Math.sqrt(RM * RM + (L.VOLUME - 0.35 * L.PASSES.r2[2]) / Math.PI);
        const pallets = [];
        for (let i = 0; i < 8; i++) {
            const g = new THREE.Group();
            const f = new THREE.Group();
            [-0.36, 0.36].forEach(function (dz) { Z.addSkidBlocks(f, mats, 0, dz, 0.16, L.CONVEYOR_CY, RC, 0.50); });
            [-0.47, 0.47].forEach(function (x) { f.add(box(0.15, 0.16, 1.86, mats.safetyOrange, x, 0.43, 0.42)); });
            f.add(box(1.24, 0.16, 0.72, mats.safetyOrange, 0, 0.43, RAIL + 0.25));
            [-0.46, 0.46].forEach(function (x) { [RAIL, RAIL + 0.50].forEach(function (dz) { f.add(zroll(0.045, 0.10, mats.galvSteel, x, 0.315, dz, 16)); }); });
            Z.compactGroup(f);
            g.add(f);
            Z.tagEquipment(g, 'hsm_coil_conveyor');
            root.add(g);
            pallets.push(g);
        }
        const convCoils = [0, 1, 2, 3].map(function () {
            const c = Z.createHollowCoil(mats, L.SLAB_W, RM);
            const g = new THREE.Group();
            g.add(c.mesh);
            c.setRadius(RC);
            g.userData.setTemp = Z.heatCoil(c);
            Z.tagEquipment(g, 'hsm_hot_coil');
            root.add(g);
            return g;
        });
        /** adv: 進み（ピッチ数、0〜3） */
        function setConveyor(adv) {
            const f = adv - Math.floor(adv + 1e-9);
            pallets.forEach(function (g, i) { g.position.set(D[0] + (i + f) * PALLET, 0, zc); });
        }
        /** list: コンベヤ上のコイル位置（受け台の番号、小数可） */
        function setConveyorCoils(list) {
            convCoils.forEach(function (g, i) {
                const k = list[i];
                g.visible = isFinite(k) && D[0] + k * PALLET < L.BUILDING.xMax + 3.2;
                if (!g.visible) return;
                g.position.set(D[0] + k * PALLET, L.CONVEYOR_CY, zc);
                g.userData.setTemp(Math.round(690 - 26 * k));      // 進むほど冷めて黒っぽくなる
            });
        }

        // --- 結束機・マーキング ---
        const bx = D[0] + PALLET * 3;
        const bd = new THREE.Group();
        [-1, 1].forEach(function (s) { bd.add(box(0.34, 3.4, 0.34, mats.frameBlue, bx + s * 1.25, 1.7, zc + 2.05), box(0.34, 3.4, 0.34, mats.frameBlue, bx + s * 1.25, 1.7, zc - 1.75), box(0.34, 0.34, 4.1, mats.frameBlue, bx + s * 1.25, 3.4, zc + 0.15)); });
        bd.add(box(2.8, 0.34, 0.5, mats.frameBlue, bx, 3.5, zc), Z.makeControlBox(0.9, 1.7, 0.5, mats, bx + 2.2, 0.95, zc + 2.0), zroll(0.42, 0.10, mats.galvSteel, bx - 0.4, 3.95, zc - 1.0, 30));
        Z.finishDetail(root, bd, 'hsm_binder');
        const bh = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.90, 0.055, 10, 44, Math.PI * 1.35), mats.safetyYellow);
        ring.rotation.z = -Math.PI * 0.175;
        bh.add(ring, box(0.5, 0.46, 0.34, mats.safetyOrange, 0, 1.05, 0));
        Z.compactGroup(bh);
        bh.position.set(bx, L.CONVEYOR_CY, zc);
        Z.tagEquipment(bh, 'hsm_binder');
        root.add(bh);
        /** 0=上で待機 1=コイル外周で結束 */
        function setBinder(k) { bh.position.y = L.CONVEYOR_CY + 1.30 * (1 - clamp01(k)); }
        const mkx = D[0] + PALLET * 4;
        const mr = new THREE.Group();
        mr.add(Z.makePost(0.24, 0.7, mats.safetyOrange, mkx, 0.35, zc + 2.5, 26), Z.makeArmPlate([[0, 0], [0.1, 0.9], [-0.3, 1.5]], 0.26, 0.20, 0.22, mats.safetyOrange, 0));
        mr.children[1].position.set(mkx, 0.7, zc + 2.5);
        mr.add(Z.makeCylinderBetween([mkx - 0.3, 2.15, zc + 2.5], [mkx - 0.1, 1.7, zc + 1.1], 0.08, mats.safetyOrange), box(0.22, 0.22, 0.22, mats.darkSteel, mkx - 0.1, 1.66, zc + 1.0), Z.makeControlBox(0.8, 1.6, 0.5, mats, mkx + 1.2, 0.85, zc + 2.7));
        Z.finishDetail(root, mr, 'hsm_marker');

        return {
            tables: tables, setCooling: setCooling, rotSteam: rotSteam, dcs: dcs, setConveyor: setConveyor, setConveyorCoils: setConveyorCoils, setBinder: setBinder,
            coilR: RC, pallet: PALLET, hotCoils: convCoils
        };
    }

    global.ZRM.buildHsmCoilers = buildHsmCoilers;
})(window);
