/**
 * V11 製銑・製鋼：コークス炉ビルダー（約1/3縮尺）
 * 石炭塔 → 装炭車 → 炉室 → 押出機 → ガイド車 → 消火電車 → 消火塔 → ワーフ
 * +X端の炉室は壁を切り欠き、石炭がコークスへ変わる様子を見せる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildSteelCoke(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.STEEL_LAYOUT;
        const C = L.COKE;
        const box = Z.makeBox;
        const clamp01 = Z.clamp01;
        const H = C.half;
        const xOf = function (i) { return C.x0 + i * C.pitch; };
        const xa = C.x0 - C.pitch / 2 - 0.10;
        const xb = xOf(C.n - 1) + C.pitch / 2;
        const xp = xOf(C.pushIndex);
        const topY = C.top + 0.30;

        // ============================================================
        // 1. 炉体
        // ============================================================
        const bat = new THREE.Group();
        const cx = (xa + xb) / 2;
        const len = xb - xa;
        bat.add(box(len + 0.6, 0.30, H * 2 + 1.0, mats.concreteMat, cx, 0.15, 0), box(len, C.sill - 0.30, H * 2, mats.brick, cx, (C.sill + 0.30) / 2, 0));
        // 炉室の段：押出す炉室だけは空洞にし、+X端の炉室は外壁を外して見せる
        const xLast = xOf(C.n - 1);
        [[xa, xp - C.w / 2], [xp + C.w / 2, xLast - C.w / 2]].forEach(function (r) { bat.add(box(r[1] - r[0], C.top - C.sill, H * 2, mats.brick, (r[0] + r[1]) / 2, (C.top + C.sill) / 2, 0)); });
        bat.add(box(len, 0.30, H * 2, mats.brick, cx, C.top + 0.15, 0));
        // 切り欠いた端の額縁
        [-1, 1].forEach(function (s) { bat.add(box(xb - xLast + C.w / 2, C.top - C.sill, 0.26, mats.brick, (xb + xLast - C.w / 2) / 2, (C.top + C.sill) / 2, s * (H - 0.13))); });
        // 蓄熱室の空気口・煙道
        for (let i = 0; i < C.n; i++) [-1, 1].forEach(function (s) { bat.add(box(0.26, 0.42, 0.05, mats.darkSteel, xOf(i), 0.92, s * (H + 0.02)), box(0.12, 0.16, 0.30, mats.vesselShell, xOf(i), 0.52, s * (H + 0.14))); });
        [-1, 1].forEach(function (s) { bat.add(box(len, 0.50, 0.52, mats.concreteMat, cx, 0.42, s * (H + 0.42))); });
        // 炉柱（バックステー）と作業床
        for (let i = 0; i <= C.n; i++) [-1, 1].forEach(function (s) { bat.add(box(0.10, topY - 0.9, 0.16, mats.plantSteel, C.x0 + (i - 0.5) * C.pitch, (topY + 0.9) / 2, s * (H + 0.06))); });
        [-1, 1].forEach(function (s) { bat.add(box(len, 0.08, 0.85, mats.galvSteel, cx, C.sill - 0.12, s * (H + 0.46))); });
        bat.add(Z.makeHandrail([xa, topY, -H + 0.05], [xb, topY, -H + 0.05], 0.9, mats.safetyYellow), Z.makeHandrail([xa, topY, H - 0.05], [xb, topY, H - 0.05], 0.9, mats.safetyYellow));
        Z.finishDetail(root, bat, 'steel_coke_battery');

        // 炉蓋（押出す炉室の2枚だけは動く）
        const doorShape = function (g, x, z, s) {
            g.add(box(0.30, C.top - C.sill - 0.06, 0.13, mats.vesselRed, x, (C.top + C.sill) / 2, z + s * 0.07), box(0.36, 0.09, 0.08, mats.darkSteel, x, C.sill + 0.55, z + s * 0.16), box(0.36, 0.09, 0.08, mats.darkSteel, x, C.top - 0.55, z + s * 0.16), box(0.07, 1.9, 0.06, mats.darkSteel, x, (C.top + C.sill) / 2, z + s * 0.16));
        };
        const doors = new THREE.Group();
        for (let i = 0; i < C.n; i++) if (i !== C.pushIndex) [-1, 1].forEach(function (s) { doorShape(doors, xOf(i), s * H, s); });
        Z.finishDetail(root, doors, 'steel_coke_door');
        const movDoor = [-1, 1].map(function (s) {
            const g = new THREE.Group();
            doorShape(g, 0, 0, s);
            Z.compactGroup(g);
            g.position.set(xp, 0, s * H);
            Z.tagEquipment(g, 'steel_coke_door');
            root.add(g);
            return g;
        });
        // 押出す炉室の内壁（赤熱れんが）
        const inn = new THREE.Group();
        [-1, 1].forEach(function (s) { inn.add(box(0.012, C.top - C.sill - 0.02, H * 2 - 0.04, mats.liningHot, xp + s * (C.w / 2 - 0.008), (C.top + C.sill) / 2, 0)); });
        inn.add(box(C.w, 0.02, H * 2 - 0.04, mats.liningHot, xp, C.sill + 0.012, 0));
        Z.finishDetail(root, inn, 'steel_coke_chamber');

        // 見せる炉室：石炭の層。温度に合わせて赤くなる
        const showMat = Z.makeHotMaterial(300);
        const show = box(0.16, C.top - C.sill - 0.22, H * 2 - 0.60, showMat, xLast + 0.02, (C.top + C.sill) / 2 - 0.08, 0);
        show.userData.selfLit = true;
        const fl = new THREE.Group();
        for (let i = 0; i < 9; i++) fl.add(box(0.03, C.top - C.sill - 0.05, 0.07, mats.liningCut, xb - 0.12, (C.top + C.sill) / 2, -2.05 + i * 0.5125));
        Z.finishDetail(root, fl, 'steel_coke_chamber');
        const sg = new THREE.Group();
        sg.add(show);
        Z.tagEquipment(sg, 'steel_coke_chamber');
        root.add(sg);

        // 上昇管・集気管（発生したガスを集める）
        const gas = new THREE.Group();
        for (let i = 0; i < C.n; i++) gas.add(Z.makePost(0.085, 1.15, mats.vesselShell, xOf(i), topY + 0.55, -H + 0.45, 14), Z.makeCylinderBetween([xOf(i), topY + 1.05, -H + 0.45], [xOf(i), topY + 0.95, -H - 0.30], 0.07, mats.vesselShell));
        gas.add(Z.makeXRoll(0.30, len + 0.5, mats.gasPipe, cx, topY + 0.85, -H - 0.42, 26), Z.makePipeRun([[xb + 0.2, topY + 0.85, -H - 0.42], [xb + 1.4, topY + 0.85, -H - 0.42], [xb + 1.4, topY + 0.85, -10.5], [xb + 9.0, topY + 0.85, -10.5]], 0.24, mats.gasPipe));
        for (let x = xa + 0.5; x < xb; x += 1.6) gas.add(box(0.10, 0.9, 0.10, mats.plantSteel, x, topY + 0.30, -H - 0.42));
        for (let x = xb + 2.6; x < xb + 9; x += 3.0) gas.add(box(0.18, topY + 0.6, 0.18, mats.plantSteel, x, (topY + 0.6) / 2, -10.5));
        Z.finishDetail(root, gas, 'steel_coke_gas_main');

        // 装入口のふた
        const lid = new THREE.Group();
        for (let i = 0; i < C.n; i++) [-1.5, -0.5, 0.5, 1.5].forEach(function (z) { lid.add(Z.makePost(0.085, 0.05, mats.castIron, xOf(i), topY + 0.02, z, 16)); });
        Z.finishDetail(root, lid, 'steel_coke_battery');

        // 煙突
        const ch = new THREE.Group();
        ch.add(Z.makeRevolved([[0, 0], [0.95, 0], [0.62, 17.0], [0, 17.0]], mats.concreteMat, 0, null, 30), Z.makePost(0.70, 0.9, mats.safetyOrange, 0, 13.2, 0, 30), box(2.2, 0.5, 2.2, mats.concreteMat, 0, 0.25, 0));
        ch.position.set(xa - 4.2, 0, -8.6);
        Z.finishDetail(root, ch, 'steel_coke_chimney');

        // ============================================================
        // 2. 石炭塔・装炭車
        // ============================================================
        const ct = new THREE.Group();
        const tx = C.coalTowerX;
        ct.add(box(3.0, 4.2, 4.6, mats.concreteMat, tx, 9.8, 0), box(3.3, 0.25, 4.9, mats.darkSteel, tx, 12.0, 0));
        [-1.3, 1.3].forEach(function (dx) { [-2.95, 2.95].forEach(function (z) { ct.add(box(0.42, 7.7, 0.42, mats.concreteMat, tx + dx, 3.85, z)); }); });
        [-1.5, -0.5, 0.5, 1.5].forEach(function (z) { ct.add(Z.makeRevolved([[0.10, 7.02], [0.16, 7.02], [0.44, 7.72], [0.38, 7.72]], mats.darkSteel, 0, null, 18).translateX(tx).translateZ(z)); });
        ct.add(box(2.6, 0.40, 5.0, mats.concreteMat, tx + 0.9, topY - 0.20, 0));
        ct.add(box(1.0, topY - 0.4, 4.4, mats.concreteMat, tx - 0.2, (topY - 0.4) / 2, 0));
        // 石炭ベルトコンベヤ
        ct.add(Z.makeCylinderBetween([tx - 0.6, 12.8, 0.7], [tx - 12.0, 5.0, 0.7], 0.10, mats.plantSteel), Z.makeCylinderBetween([tx - 0.6, 12.8, -0.7], [tx - 12.0, 5.0, -0.7], 0.10, mats.plantSteel), Z.makeCylinderBetween([tx - 0.6, 13.2, 0], [tx - 12.0, 5.4, 0], 0.42, mats.stackPaint), box(2.2, 1.6, 2.2, mats.stackPaint, tx - 0.2, 12.9, 0), box(0.3, 5.0, 0.3, mats.plantSteel, tx - 11.6, 2.5, 0));
        Z.finishDetail(root, ct, 'steel_coal_tower');

        const rail = new THREE.Group();
        [-1.95, 1.95].forEach(function (z) { rail.add(box(xb - tx + 1.0, 0.10, 0.10, mats.galvSteel, (tx + xb) / 2 - 0.4, topY + 0.05, z)); });
        Z.finishDetail(root, rail, 'steel_charging_car');
        const lc = new THREE.Group();
        const lb = new THREE.Group();
        lb.add(box(1.5, 0.20, 4.2, mats.frameBlue, 0, topY + 0.45, 0));
        [-1.95, 1.95].forEach(function (z) { [-0.5, 0.5].forEach(function (x) { lb.add(Z.makeZRoll(0.15, 0.12, mats.galvSteel, x, topY + 0.25, z, 20)); }); });
        [-1.5, -0.5, 0.5, 1.5].forEach(function (z) {
            const hp = Z.makeRevolved([[0.10, 0], [0.14, 0], [0.42, 0.75], [0.42, 1.35], [0.38, 1.35], [0.38, 0.75]], mats.safetyOrange, 0, null, 20);
            hp.position.set(0, topY + 0.55, z);
            lb.add(hp, Z.makePost(0.10, 0.4, mats.darkSteel, 0, topY + 0.28, z, 14));
        });
        [-0.6, 0.6].forEach(function (x) { lb.add(box(0.08, 1.2, 4.1, mats.frameBlue, x, topY + 1.05, 0).translateY(-0.35)); });
        lb.add(box(0.7, 0.9, 0.7, mats.panelPaint, -0.95, topY + 1.0, 1.6), box(0.72, 0.4, 0.72, mats.glassPanel, -0.95, topY + 1.16, 1.6));
        Z.compactGroup(lb);
        lc.add(lb);
        const load = new THREE.Group();
        [-1.5, -0.5, 0.5, 1.5].forEach(function (z) { load.add(Z.makePost(0.37, 0.10, mats.coal, 0, 0, z, 20)); });
        Z.compactGroup(load);
        lc.add(load);
        Z.tagEquipment(lc, 'steel_charging_car');
        root.add(lc);
        const chargeSmoke = Z.createPlume({ n: 12, rise: 2.8, spread: 1.0, size0: 0.35, size1: 1.7, life: 2.2, color: 0x8a7a5c, opacity: 0.55 });
        chargeSmoke.group.position.set(xOf(C.chargeIndex), topY + 0.1, 0);
        const chargeFire = Z.createPlume({ n: 10, rise: 1.0, spread: 0.9, size0: 0.5, size1: 0.2, life: 0.7, color: 0xff7a22, glow: true, opacity: 0.75 });
        chargeFire.group.position.set(xOf(C.chargeIndex), topY + 0.05, 0);
        root.add(chargeSmoke.group, chargeFire.group);

        // ============================================================
        // 3. 押出機・ガイド車
        // ============================================================
        const pz = C.pusherZ;
        const pr = new THREE.Group();
        [pz - 1.1, pz + 1.1].forEach(function (z) { pr.add(box(len + 5, 0.12, 0.10, mats.galvSteel, cx + 1, 0.06, z)); });
        Z.finishDetail(root, pr, 'steel_pusher');
        const pm = new THREE.Group();
        pm.add(box(2.6, 0.30, 2.9, mats.frameBlue, xp, 0.62, pz), box(2.6, 0.14, 3.6, mats.galvSteel, xp, 1.62, pz - 0.2));
        [-1.05, 1.05].forEach(function (x) { [pz - 1.1, pz + 1.1].forEach(function (z) { pm.add(Z.makeZRoll(0.22, 0.14, mats.galvSteel, xp + x, 0.34, z, 24), box(0.20, 4.6, 0.20, mats.frameBlue, xp + x, 2.9, z)); }); });
        pm.add(box(2.5, 0.20, 2.6, mats.frameBlue, xp, 5.2, pz), box(1.0, 1.1, 1.1, mats.panelPaint, xp + 0.9, 3.0, pz + 0.75), box(1.02, 0.5, 1.12, mats.glassPanel, xp + 0.9, 3.15, pz + 0.75));
        [-0.20, 0.20].forEach(function (x) { pm.add(box(0.10, 0.10, 9.0, mats.plantSteel, xp + x, 2.42, pz - 3.0)); });
        [-6.0, -3.2].forEach(function (z) { pm.add(box(0.7, 2.35, 0.20, mats.frameBlue, xp, 1.18, pz + z)); });
        const pmm = Z.makeCoolingMotor(0.26, 0.7, mats.motorBody, mats.darkSteel);
        pmm.rotation.y = Math.PI / 2;
        pmm.position.set(xp - 0.75, 2.05, pz - 0.2);
        pm.add(pmm, box(0.5, 0.6, 0.6, mats.frameTeal, xp - 0.28, 2.0, pz - 0.2), Z.makeHandrail([xp - 1.2, 1.7, pz - 1.9], [xp + 1.2, 1.7, pz - 1.9], 0.95, mats.safetyYellow));
        Z.finishDetail(root, pm, 'steel_pusher');
        // 押出しラム（原点＝押し面）
        const ram = new THREE.Group();
        const rf = new THREE.Group();
        rf.add(box(0.17, 1.95, 0.14, mats.castIron, 0, 2.95, -0.07), box(0.14, 0.34, 7.0, mats.safetyOrange, 0, 2.68, -3.6), box(0.05, 0.07, 6.6, mats.galvSteel, 0, 2.475, -3.7));
        for (let i = 0; i < 40; i++) rf.add(box(0.08, 0.05, 0.05, mats.darkSteel, 0, 2.87, -0.6 - i * 0.155));
        Z.compactGroup(rf);
        ram.add(rf);
        ram.position.set(xp, 0, -H - 0.5);
        Z.tagEquipment(ram, 'steel_pusher');
        root.add(ram);

        const gc = new THREE.Group();
        const gz = H + 0.85;
        gc.add(box(2.0, 0.16, 1.05, mats.frameTeal, xp, C.sill - 0.02, gz), box(2.0, 0.16, 1.05, mats.frameTeal, xp, C.top + 0.75, gz));
        [-0.92, 0.92].forEach(function (x) { [-0.42, 0.42].forEach(function (z) { gc.add(box(0.12, 3.2, 0.12, mats.frameTeal, xp + x, C.sill + 1.6, gz + z)); }); });
        // コークスを導く格子
        [-0.15, 0.15].forEach(function (x) { for (let j = 0; j < 7; j++) gc.add(box(0.035, 0.07, 1.10, mats.darkSteel, xp + x, C.sill + 0.25 + j * 0.36, gz)); [-0.5, 0, 0.5].forEach(function (z) { gc.add(box(0.05, 2.5, 0.05, mats.darkSteel, xp + x * 1.2, C.sill + 1.3, gz + z)); }); });
        gc.add(Z.makeControlBox(0.7, 0.8, 0.7, mats, xp + 1.3, C.sill + 0.5, gz), box(1.9, 0.10, 0.10, mats.galvSteel, xp, C.sill - 0.15, gz + 0.45));
        Z.finishDetail(root, gc, 'steel_guide_car');

        // ============================================================
        // 4. 赤熱コークス・消火電車・消火塔・ワーフ
        // ============================================================
        const cakeMat = Z.makeHotMaterial(1080);
        const cake = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cakeMat);
        cake.userData.selfLit = cake.userData.noCull = true;
        cake.castShadow = true;
        Z.tagEquipment(cake, 'steel_hot_coke');
        root.add(cake);
        const N = 26;
        const lump = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.11, 0), Z.makeHotMaterial(1050), N);
        lump.userData.selfLit = lump.userData.noShadow = true;
        lump.frustumCulled = false;
        lump.visible = false;
        Z.tagEquipment(lump, 'steel_hot_coke');
        root.add(lump);

        const qz = C.quenchZ;
        const qr = new THREE.Group();
        [-0.62, 0.62].forEach(function (d) { qr.add(box(C.towerX - xa + 6, 0.12, 0.09, mats.galvSteel, (C.towerX + xa) / 2 + 0.6, 0.06, qz + d)); });
        for (let x = xa - 1; x < C.towerX + 3.4; x += 0.62) qr.add(box(0.20, 0.05, 1.7, mats.concreteMat, x, 0.025, qz));
        Z.finishDetail(root, qr, 'steel_quench_car');
        const qc = new THREE.Group();
        const qb = new THREE.Group();
        qb.add(box(4.0, 0.22, 1.5, mats.darkSteel, 0, 0.52, 0));
        [-1.4, 1.4].forEach(function (x) { [-0.62, 0.62].forEach(function (z) { qb.add(Z.makeZRoll(0.20, 0.12, mats.galvSteel, x - 0.25, 0.32, z, 22), Z.makeZRoll(0.20, 0.12, mats.galvSteel, x + 0.25, 0.32, z, 22)); }); });
        // 傾いた荷台（+Z側へ下がる）と前後の壁
        const fl2 = box(4.0, 0.08, 1.60, mats.castIron, 0, 0.95, 0);
        fl2.rotation.x = 0.30;
        qb.add(fl2, box(4.0, 1.15, 0.08, mats.castIron, 0, 1.18, -0.80), box(0.08, 0.95, 1.55, mats.castIron, -1.98, 1.15, 0), box(0.08, 0.95, 1.55, mats.castIron, 1.98, 1.15, 0));
        // 電気機関車
        qb.add(box(1.9, 0.30, 1.5, mats.darkSteel, -3.25, 0.55, 0), box(1.5, 1.7, 1.35, mats.safetyOrange, -3.25, 1.55, 0), box(1.52, 0.50, 1.37, mats.glassPanel, -3.25, 1.95, 0), box(0.4, 0.14, 0.2, mats.darkSteel, -2.2, 0.55, 0));
        [-3.75, -2.75].forEach(function (x) { [-0.62, 0.62].forEach(function (z) { qb.add(Z.makeZRoll(0.22, 0.12, mats.galvSteel, x, 0.34, z, 22)); }); });
        Z.compactGroup(qb);
        qc.add(qb);
        const gate = new THREE.Group();
        gate.add(box(3.9, 0.62, 0.07, mats.vesselRed, 0, -0.31, 0), box(3.9, 0.08, 0.12, mats.darkSteel, 0, 0, 0));
        Z.compactGroup(gate);
        gate.position.set(0, 1.32, 0.80);
        qc.add(gate);
        const pileMat = Z.makeHotMaterial(1050);
        const pile = Z.makePlate([[-0.76, 0], [0.74, -0.44], [0.74, 0.02], [0.2, 0.44], [-0.5, 0.50], [-0.76, 0.32]], 3.86, pileMat, 0, 0, 0);
        pile.rotation.y = -Math.PI / 2;
        const pg = new THREE.Group();
        pg.add(pile);
        pg.position.set(0, 1.16, 0);
        pile.userData.selfLit = pile.userData.noCull = true;
        qc.add(pg);
        Z.tagEquipment(qc, 'steel_quench_car');
        qc.position.z = qz;
        root.add(qc);

        const tw = new THREE.Group();
        const qx = C.towerX;
        [-1, 1].forEach(function (s) { tw.add(box(0.22, 8.4, 3.4, mats.stackPaint, qx + s * 2.5, 7.0, qz), box(5.2, 8.4, 0.22, mats.stackPaint, qx, 7.0, qz + s * 1.65), box(5.4, 0.3, 0.4, mats.darkSteel, qx, 2.8, qz + s * 1.65)); [-2.45, 2.45].forEach(function (x) { tw.add(box(0.34, 2.8, 0.34, mats.concreteMat, qx + x, 1.4, qz + s * 1.65)); }); });
        tw.add(Z.makeXRoll(0.10, 4.6, mats.waterPipe, qx, 3.3, qz - 0.6, 16), Z.makeXRoll(0.10, 4.6, mats.waterPipe, qx, 3.3, qz + 0.6, 16), Z.makePipeRun([[qx + 2.4, 3.3, qz + 0.6], [qx + 3.4, 3.3, qz + 0.6], [qx + 3.4, 8.2, qz + 0.6], [qx + 3.4, 8.2, qz + 2.8]], 0.12, mats.waterPipe));
        const wt = Z.makeVerticalTank(1.0, 2.0, mats.frameTeal, mats);
        wt.position.set(qx + 3.6, 7.2, qz + 3.0);
        tw.add(wt);
        [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(function (p) { tw.add(box(0.18, 7.2, 0.18, mats.plantSteel, qx + 3.6 + p[0], 3.6, qz + 3.0 + p[1])); });
        Z.finishDetail(root, tw, 'steel_quench_tower');
        const steam = Z.createPlume({ n: 22, rise: 9.5, spread: 3.2, size0: 2.0, size1: 5.4, life: 4.2, opacity: 0.62 });
        steam.group.position.set(qx, 10.6, qz);
        const steam2 = Z.createPlume({ n: 14, rise: 3.0, spread: 2.0, size0: 0.8, size1: 2.4, life: 1.6, opacity: 0.5 });
        steam2.group.position.set(qx, 1.4, qz);
        const shower = new THREE.Group();
        [-0.6, 0.6].forEach(function (z) { for (let i = 0; i < 8; i++) shower.add(box(0.05, 1.5, 0.05, mats.waterCurtain, qx - 2.0 + i * 0.56, 2.45, qz + z)); });
        Z.compactGroup(shower);
        shower.visible = false;
        Z.tagEquipment(shower, 'steel_quench_tower');
        root.add(steam.group, steam2.group, shower);

        const wx = C.quenchX - 4.6;                 // コークスを空ける位置
        const wh = new THREE.Group();
        const slope = box(5.0, 0.16, 2.9, mats.castIron, wx, 0.76, 7.5);
        slope.rotation.x = 0.33;
        wh.add(slope, box(5.2, 1.1, 0.2, mats.concreteMat, wx, 0.55, 6.15), box(5.2, 0.34, 0.2, mats.concreteMat, wx, 0.17, 8.95));
        [-2.55, 2.55].forEach(function (d) { wh.add(Z.makePlate([[-6.1, 0], [-6.1, 1.6], [-9.0, 0.75], [-9.0, 0]], 0.14, mats.concreteMat, 0, 0, 0)); const p = wh.children[wh.children.length - 1]; p.rotation.y = Math.PI / 2; p.position.x = wx + d; });
        wh.add(box(9.6, 0.10, 0.62, mats.rubberBelt, wx + 2.0, 0.42, 9.5), box(9.6, 0.18, 0.80, mats.plantSteel, wx + 2.0, 0.30, 9.5));
        Z.finishDetail(root, wh, 'steel_coke_wharf');
        const wp = new THREE.Group();
        const wpile = Z.makePlate([[-1.2, 0.39], [1.3, -0.45], [1.3, -0.15], [0.3, 0.42], [-0.7, 0.72]], 4.6, mats.coke, 0, 0, 0);
        wpile.rotation.y = -Math.PI / 2;
        wp.add(wpile);
        wp.position.set(wx, 0.84, 7.5);
        Z.tagEquipment(wp, 'steel_coke_wharf');
        wpile.userData.noCull = true;
        root.add(wp);

        // コークスベルトコンベヤ（ワーフ → 高炉の原料庫）
        const bc = new THREE.Group();
        const b0 = [wx + 6.6, 0.8, 9.5];
        const b1 = [L.SKIP.x0 - 2.4, 6.9, 2.6];
        bc.add(Z.makeCylinderBetween([b0[0], b0[1] + 0.25, b0[2]], [b1[0], b1[1] + 0.25, b1[2]], 0.40, mats.stackPaint));
        [-0.35, 0.35].forEach(function (d) { bc.add(Z.makeCylinderBetween([b0[0], b0[1] - 0.20, b0[2] + d], [b1[0], b1[1] - 0.20, b1[2] + d], 0.055, mats.plantSteel)); });
        [0.3, 0.62, 0.92].forEach(function (k) { const y = b0[1] + (b1[1] - b0[1]) * k - 0.2; bc.add(box(0.16, y, 0.9, mats.plantSteel, b0[0] + (b1[0] - b0[0]) * k, y / 2, b0[2] + (b1[2] - b0[2]) * k)); });
        bc.add(box(1.3, 1.3, 1.3, mats.stackPaint, b0[0], 0.75, b0[2]));
        Z.finishDetail(root, bc, 'steel_coke_conveyor');

        const M = new THREE.Matrix4();
        let pileK = -1;
        return {
            pushX: xp, chargeX: xOf(C.chargeIndex), towerX: tx + 0.2, wharfX: wx, quenchX: qx,
            /** 装炭車の位置と石炭の量（0〜1） */
            setChargingCar: function (x, k, blow, clock) {
                lc.position.x = x;
                load.visible = k > 0.03;
                load.position.y = topY + 0.95 + 0.85 * clamp01(k);
                chargeSmoke.set(blow, clock);
                chargeFire.set(blow, clock);
            },
            setShowTemp: function (t) { Z.setHeat(show.material, t); },
            /** open: 炉蓋の外れ具合、head: ラム押し面の z */
            setPusher: function (open, head) {
                movDoor.forEach(function (d, i) {
                    const s = i ? 1 : -1;
                    d.position.z = s * (H + 0.34 * clamp01(open * 2));
                    d.position.x = xp + (i ? 0.62 : 0.55) * clamp01(open * 2 - 1);
                });
                ram.position.z = head;
            },
            /** 押し出されるコークス。z0〜z1 が炉室とガイドの中に残る範囲、fall: 落下中か */
            setCake: function (z0, z1, fall, clock, carX) {
                cake.visible = z1 - z0 > 0.02;
                if (cake.visible) { cake.scale.set(C.w - 0.03, C.top - C.sill - 0.34, z1 - z0); cake.position.set(xp, C.sill + 0.07 + cake.scale.y / 2, (z0 + z1) / 2); }
                lump.visible = Boolean(fall);
                if (!fall) return;
                for (let i = 0; i < N; i++) {
                    const p = (clock * 1.5 + i / N) % 1;
                    const a = i * 2.399;
                    M.makeRotationY(a + clock * 3);
                    M.setPosition(xp + Math.sin(a) * 0.13, C.sill + 0.25 + (i % 7) * 0.33 * (1 - p) - p * p * 0.75, H + 1.35 + p * 0.75 + Math.cos(a) * 0.1);
                    lump.setMatrixAt(i, M);
                }
                lump.instanceMatrix.needsUpdate = true;
            },
            /** 消火電車：位置、積荷の量、温度、側板の開き */
            setQuenchCar: function (x, k, temp, open) {
                qc.position.x = x;
                pile.visible = k > 0.03;
                if (k !== pileK) { pg.scale.set(1, Math.max(0.05, clamp01(k)), 1); pileK = k; }
                Z.setHeat(pile.material, temp);
                gate.rotation.x = -clamp01(open) * 0.95;
            },
            setQuench: function (k, clock) { shower.visible = k > 0.05; steam.set(k, clock); steam2.set(k, clock); },
            setWharf: function (k) { wpile.visible = k > 0.03; wp.scale.y = Math.max(0.05, clamp01(k)); }
        };
    }

    global.ZRM.buildSteelCoke = buildSteelCoke;
})(window);
