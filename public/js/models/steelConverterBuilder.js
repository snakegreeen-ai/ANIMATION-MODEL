/**
 * V11 製銑・製鋼：溶銑予備処理・転炉・二次精錬ビルダー（容器は約1/3縮尺）
 * 転炉は正面を切り欠き、傾けても水平を保つ湯面を見せる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const CUT = 0.80;

    // 鍋：原点は吊り軸（トラニオン）の中心。底は LADLE_BOTTOM 下
    const LADLE_BOTTOM = 1.20;
    const CAR_TOP = 0.83;           // 受鋼台車の受け台の高さ（鍋底の弁が車体に当たらない高さ）
    const LADLE_IN = [[0, -1.07], [0.70, -1.07], [0.79, 0.74]];

    function createLadle(mats, id, paint, material) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const g = new THREE.Group();
        const body = new THREE.Group();
        const b = new THREE.Group();
        b.add(Z.makeRevolved([[0, -1.20], [0.80, -1.20], [0.92, 0.75], [0.80, 0.75], [0.71, -1.07], [0, -1.07]], paint, 0, null, 40));
        [-0.75, -0.10, 0.45].forEach(function (y) { const r = 0.80 + 0.12 * (y + 1.2) / 1.95; b.add(Z.makeRevolved([[r, y], [r + 0.06, y], [r + 0.06, y + 0.10], [r, y + 0.10]], mats.darkSteel, 0, null, 40)); });
        [-1, 1].forEach(function (s) { b.add(box(0.44, 0.44, 0.16, mats.darkSteel, 0, 0, s * 0.92), Z.makeZRoll(0.105, 0.40, mats.galvSteel, 0, 0, s * 1.12, 22), box(0.30, 0.16, 0.30, mats.darkSteel, 0.36, -0.42, s * 0.96), box(0.30, 0.16, 0.30, mats.darkSteel, -0.36, -0.42, s * 0.96)); });
        // 注ぎ口
        b.add(Z.makePlate([[0.80, 0.56], [1.06, 0.80], [1.06, 0.72], [0.86, 0.46]], 0.36, paint, 0, 0, 0), box(0.26, 0.14, 0.26, mats.darkSteel, 0.28, -1.24, 0));
        Z.compactGroup(b);
        body.add(b);
        g.add(body);
        const bath = Z.createBath(LADLE_IN, material);
        bath.mesh.userData.selfLit = true;
        g.add(bath.mesh);
        Z.tagEquipment(g, id);
        return {
            group: g, body: body, bath: bath,
            /** 吊り軸の位置、傾き（正で口が -X へ）、湯の量（0〜1） */
            set: function (x, y, z, tilt, level) {
                g.position.set(x, y, z);
                body.rotation.z = tilt || 0;
                bath.set(-1.07 + 1.60 * Z.clamp01(level), tilt || 0);
            }
        };
    }

    /** 鍋を吊る横はり（原点＝鍋の吊り軸） */
    function ladleBeam(mats) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const t = new THREE.Group();
        t.add(box(0.42, 0.52, 2.75, mats.safetyYellow, 0, 2.25, 0), box(0.8, 0.40, 0.8, mats.darkSteel, 0, 2.70, 0), Z.makeXRoll(0.28, 0.7, mats.darkSteel, 0, 3.0, 0, 28));
        [-1, 1].forEach(function (s) {
            const h = Z.makePlate([[-0.17, 2.0], [0.17, 2.0], [0.17, 0.15], [0.12, -0.20], [-0.05, -0.28], [-0.26, -0.20], [-0.30, 0.02], [-0.19, 0.06], [-0.135, -0.08], [0.0, -0.125], [0.02, 0.15], [-0.17, 0.5]], 0.10, mats.darkSteel, 0, 0, s * 1.24);
            t.add(h);
        });
        return Z.compactGroup(t);
    }

    function buildSteelConverter(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.STEEL_LAYOUT;
        const V = L.BOF;
        const box = Z.makeBox;
        const clamp01 = Z.clamp01;
        const plume = function (o, x, y, z) { const p = Z.createPlume(o); p.group.position.set(x, y, z); root.add(p.group); return p; };

        // ============================================================
        // 1. 注銑ピット・機械撹拌式の予備処理
        // ============================================================
        const P = L.PIT;
        const tr = new THREE.Group();
        const gut = box(0.62, 0.10, 1.13, mats.liningCut, P.x, 0.73, 4.70);
        gut.rotation.x = 0.36;
        tr.add(gut);
        [-1, 1].forEach(function (s) { const w = box(0.10, 0.40, 1.13, mats.castIron, P.x + s * 0.35, 0.87, 4.70); w.rotation.x = 0.36; tr.add(w, box(0.14, 0.85, 0.14, mats.plantSteel, P.x + s * 0.47, 0.425, 4.45), box(0.14, 0.6, 0.14, mats.plantSteel, P.x + s * 0.47, 0.30, 4.95)); });
        tr.add(box(1.6, 0.10, 1.6, mats.concreteMat, P.x, -P.depth + 0.06, P.z));
        [[-1.5, -1.45, 1.5, -1.45], [1.5, -1.45, 1.5, 1.45], [-1.5, -1.45, -1.5, 1.45]].forEach(function (e, i) { if (i) tr.add(Z.makeHandrail([P.x + e[0], 0, P.z + e[1]], [P.x + e[2], 0, P.z + e[3]], 1.0, mats.safetyYellow)); });
        Z.finishDetail(root, tr, 'steel_hotmetal_pit');
        const gutFlow = box(0.46, 0.06, 1.11, Z.makeHotMaterial(1420), P.x, 0.805, 4.72);
        gutFlow.rotation.x = 0.36;
        gutFlow.userData.selfLit = true;
        gutFlow.visible = false;
        Z.tagEquipment(gutFlow, 'steel_hotmetal_pit');
        root.add(gutFlow);
        const pour1 = Z.createStream(mats.moltenIron);
        const pour2 = Z.createStream(mats.moltenIron);
        [pour1, pour2].forEach(function (s) { s.mesh.userData.selfLit = true; Z.tagEquipment(s.mesh, 'steel_hotmetal_pit'); root.add(s.mesh); });
        const pitFume = plume({ n: 12, rise: 3.2, spread: 1.2, size0: 0.6, size1: 2.0, life: 2.4, color: 0xb9a48c, opacity: 0.32 }, P.x, 0.4, P.z);

        const dr = new THREE.Group();
        [-1.0, 1.0].forEach(function (d) { dr.add(box(0.10, 0.12, 5.4, mats.galvSteel, P.x + d, 0.06, 11.0)); });
        Z.finishDetail(root, dr, 'steel_desulf');
        // 撹拌機：台車ごと前後に動き、羽根を上下させる（原点＝羽根の真下の床）
        const kr = new THREE.Group();
        const kb = new THREE.Group();
        kb.add(box(2.6, 0.36, 1.8, mats.frameBlue, 0, 0.42, 2.9));
        [-1.0, 1.0].forEach(function (x) { [2.2, 3.6].forEach(function (z) { kb.add(Z.makeZRoll(0.18, 0.12, mats.galvSteel, x, 0.30, z, 20)); }); kb.add(box(0.26, 5.6, 0.30, mats.frameBlue, x * 0.85, 3.3, 2.5)); });
        kb.add(box(2.1, 0.30, 0.5, mats.frameBlue, 0, 6.1, 2.5), Z.makeControlBox(1.0, 1.4, 0.7, mats, 0.7, 1.3, 3.3), Z.makeRevolved([[0.10, 3.9], [0.55, 4.5], [0.55, 5.6], [0, 5.6]], mats.frameTeal, 0, null, 24).translateZ(3.3).translateX(-0.4));
        Z.compactGroup(kb);
        kr.add(kb);
        const kl = new THREE.Group();
        const kf = new THREE.Group();
        kf.add(box(0.75, 0.55, 2.7, mats.safetyOrange, 0, 3.0, 1.25), box(1.6, 0.8, 0.24, mats.safetyOrange, 0, 3.0, 2.28), Z.makeVerticalTank(0.26, 0.8, mats.motorBody, mats).translateY(3.3));
        const lidR = Z.makeRevolved([[0.16, 0.62], [1.0, 0.45], [1.0, 0.36], [0.16, 0.50]], mats.vesselShell, 0, null, 34);
        kf.add(lidR);
        Z.compactGroup(kf);
        kl.add(kf);
        const imp = new THREE.Group();
        const ib = new THREE.Group();
        ib.add(Z.makePost(0.085, 3.9, mats.liningCut, 0, 0.85, 0, 18));
        for (let i = 0; i < 4; i++) { const q = box(0.30, 0.34, 0.13, mats.liningCut, 0.20, -0.95, 0); const w = new THREE.Group(); w.add(q); w.rotation.y = i * Math.PI / 2; ib.add(w); }
        Z.compactGroup(ib);
        imp.add(ib);
        kl.add(imp);
        kr.add(kl);
        kr.position.x = P.x;
        Z.tagEquipment(kr, 'steel_desulf');
        root.add(kr);

        // ============================================================
        // 2. 転炉本体
        // ============================================================
        const outer = [[0, -V.below], [0.78, -1.70], [1.22, -1.42], [V.r, -0.95], [V.r, 0.80], [0.90, V.above]];
        const vs = new THREE.Group();
        const vb = new THREE.Group();
        const shellP = outer.concat(outer.slice().reverse().map(function (p) { return [Math.max(0, p[0] - 0.07), p[1] + (p[1] < -1 ? 0.07 : 0)]; }));
        const inn = [[0, -1.42], [0.62, -1.40], [0.95, -1.18], [1.15, -0.85], [1.15, 0.72], [0.64, V.above - 0.02]];
        const shellG = Z.makeRevolved(shellP, mats.converterShell, CUT, mats.vesselShell, 56);
        vb.add(shellG);
        vb.add(Z.makeRevolved(outer.map(function (p) { return [Math.max(0, p[0] - 0.075), p[1] + (p[1] < -1 ? 0.075 : 0)]; }).concat(inn.slice().reverse()), mats.liningBrick, CUT, mats.liningCut, 56));
        vb.add(Z.makeRevolved([[0.90, V.above - 0.16], [1.02, V.above - 0.16], [1.02, V.above + 0.03], [0.62, V.above + 0.03], [0.62, V.above - 0.05]], mats.castIron, CUT, mats.castIron, 44));
        // 肩の補強輪・胴の継ぎ目と、炉口に付いた地金
        [[V.r + 0.02, 0.74, 0.05], [V.r + 0.02, -0.90, 0.05]].forEach(function (q) { vb.add(Z.makeRevolved([[q[0] - 0.02, q[1]], [q[0] + 0.05, q[1]], [q[0] + 0.05, q[1] + 0.07], [q[0] - 0.02, q[1] + 0.07]], mats.vesselShell, CUT, mats.vesselShell, 48)); });
        Z.addMouthSkull(vb, mats, V.r, 0.80, 0.90, V.above, CUT + 0.10);
        // 出鋼口（+X側の肩）
        vb.add(Z.makeCylinderBetween([1.02, 1.05, 0], [1.44, 1.26, 0], 0.15, mats.castIron));
        Z.compactGroup(vb);
        vs.add(vb);
        const ringG = new THREE.Group();
        ringG.add(Z.makeRevolved([[V.r + 0.05, -0.30], [V.r + 0.32, -0.30], [V.r + 0.32, 0.30], [V.r + 0.05, 0.30]], mats.darkSteel, CUT + 0.06, mats.darkSteel, 56));
        [-1, 1].forEach(function (s) { ringG.add(box(0.16, 0.5, 0.5, mats.darkSteel, s * (V.r + 0.06), 0.42, -0.4)); });
        Z.compactGroup(ringG);
        vs.add(ringG);
        vs.position.set(V.x, V.y, 0);
        Z.tagEquipment(vs, 'steel_bof');
        root.add(vs);
        vb.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });
        const bath = Z.createBath(inn, mats.moltenIron, 0.42);
        bath.mesh.position.set(V.x, V.y, 0);
        bath.mesh.userData.selfLit = true;
        Z.tagEquipment(bath.mesh, 'steel_bof_bath');
        root.add(bath.mesh);
        const slagB = Z.createBath(inn, mats.moltenSlag, 0.40);
        slagB.mesh.position.set(V.x, V.y, 0);
        slagB.mesh.userData.selfLit = true;
        Z.tagEquipment(slagB.mesh, 'steel_bof_bath');
        root.add(slagB.mesh);

        // 傾動軸は奥行き方向。軸受台と駆動装置（駆動側）、操作側は低い受け台で支える
        const td = new THREE.Group();
        td.add(Z.makeZRoll(0.30, 0.9, mats.galvSteel, V.x, V.y, -2.15, 30), box(1.1, 1.0, 0.7, mats.frameTeal, V.x, V.y, -2.35), box(1.0, V.y - 0.5, 0.8, mats.concreteMat, V.x, (V.y - 0.5) / 2, -2.35), Z.makeZRoll(0.95, 0.50, mats.frameTeal, V.x, V.y, -3.27, 40), Z.makeZRoll(0.32, 0.7, mats.darkSteel, V.x, V.y, -3.2, 26));
        [[-0.8, 0.75], [0.8, 0.75], [-0.8, -0.75], [0.8, -0.75]].forEach(function (p) { const m = Z.makeCoolingMotor(0.24, 0.7, mats.motorBody, mats.darkSteel); m.position.set(V.x + p[0], V.y + p[1], -3.95); td.add(m, Z.makeZRoll(0.20, 0.3, mats.safetyOrange, V.x + p[0], V.y + p[1], -3.5, 22)); });
        td.add(box(2.4, V.y - 1.0, 0.6, mats.concreteMat, V.x, (V.y - 1.0) / 2, -3.3));
        Z.finishDetail(root, td, 'steel_bof_tilt');

        // ============================================================
        // 3. 酸素ランス・フード・ガス回収・副原料
        // ============================================================
        const HY = V.y + V.above + 0.42;
        const hd = new THREE.Group();
        hd.add(Z.makeRevolved([[0.98, HY + 0.62], [1.06, HY + 0.62], [0.86, HY + 1.7], [0.86, HY + 3.4], [0.78, HY + 3.4], [0.78, HY + 1.7]], mats.vesselShell, 0, null, 40).translateX(V.x));
        hd.add(Z.makePipeRun([[V.x, HY + 3.1, 0], [V.x, HY + 4.3, -0.4], [V.x, HY + 5.0, -2.2], [V.x, HY + 5.0, -5.0]], 0.80, mats.vesselShell));
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; hd.add(Z.makePost(0.035, 1.7, mats.waterPipe, V.x + Math.cos(a) * 0.90, HY + 2.55, Math.sin(a) * 0.90, 10)); }
        hd.add(Z.makePost(0.26, 0.9, mats.darkSteel, V.x, HY + 4.75, 0, 24));
        Z.finishDetail(root, hd, 'steel_bof_hood');
        Z.buildConverterEnclosure(root, mats, V, HY);
        const skirt = new THREE.Group();
        skirt.add(Z.makeRevolved([[1.12, 0], [1.20, 0], [1.14, 0.75], [1.06, 0.75]], mats.frameTeal, 0, null, 40));
        skirt.position.set(V.x, HY, 0);
        Z.tagEquipment(skirt, 'steel_bof_hood');
        root.add(skirt);
        const gr = new THREE.Group();
        const s1 = Z.makeVerticalTank(0.95, 5.6, mats.frameTeal, mats);
        s1.position.set(V.x, 6.4, -6.4);
        gr.add(s1, Z.makePipeRun([[V.x, 7.2, -6.4], [V.x + 1.4, 6.2, -7.2], [V.x + 3.2, 6.2, -8.4], [V.x + 3.2, 3.2, -8.4]], 0.42, mats.gasPipe), Z.makeXRoll(0.85, 0.8, mats.frameBlue, V.x + 3.2, 2.3, -8.8, 32));
        const fm = Z.makeCoolingMotor(0.42, 1.1, mats.motorBody, mats.darkSteel);
        fm.rotation.y = Math.PI / 2;
        fm.position.set(V.x + 4.7, 2.3, -8.8);
        gr.add(fm, box(3.6, 1.3, 1.6, mats.concreteMat, V.x + 3.9, 0.65, -8.8), Z.makePipeRun([[V.x + 3.2, 3.0, -9.3], [V.x + 3.2, 4.2, -10.6], [V.x + 3.2, 13.2, -10.6]], 0.36, mats.gasPipe));
        [[-0.9, -5.6], [0.9, -5.6], [-0.9, -7.2], [0.9, -7.2]].forEach(function (p) { gr.add(box(0.28, 6.4, 0.28, mats.plantSteel, V.x + p[0], 3.2, p[1])); });
        Z.finishDetail(root, gr, 'steel_gas_recovery');

        const lance = new THREE.Group();
        const lb = new THREE.Group();
        lb.add(Z.makePost(0.085, 7.4, mats.galvSteel, 0, 3.75, 0, 18), Z.makeRevolved([[0, 0], [0.07, 0], [0.105, 0.10], [0.105, 0.42], [0, 0.42]], mats.brass, 0, null, 18), box(0.42, 0.5, 0.5, mats.safetyOrange, 0, 7.4, 0));
        Z.compactGroup(lb);
        lance.add(lb);
        lance.position.set(V.x, V.y, 0);
        Z.tagEquipment(lance, 'steel_lance');
        root.add(lance);
        const lg = new THREE.Group();
        lg.add(box(0.30, 6.4, 0.30, mats.safetyYellow, V.x + 1.5, HY + 5.2, -0.5), box(0.8, 0.8, 0.8, mats.frameBlue, V.x + 1.6, HY + 8.0, -0.5));
        Z.finishDetail(root, lg, 'steel_lance');
        const arm = box(1.5, 0.18, 0.18, mats.safetyOrange, 0.75, 7.4, -0.3);
        lance.add(arm);
        Z.tagEquipment(arm, 'steel_lance');

        const fb = new THREE.Group();
        for (let i = 0; i < 4; i++) {
            const x = V.x - 4.6 + i * 1.25;
            const hp = Z.makeRevolved([[0.10, 0], [0.52, 0.75], [0.52, 2.0], [0, 2.0]], i % 2 ? mats.stackPaint : mats.frameTeal, 0, null, 24);
            hp.position.set(x, 11.2, -4.6);
            fb.add(hp, Z.makeCylinderBetween([x, 11.2, -4.6], [V.x - 1.7, 10.1, -3.0], 0.10, mats.darkSteel));
        }
        fb.add(box(5.6, 0.16, 1.8, mats.galvSteel, V.x - 2.7, 11.1, -4.6), Z.makeCylinderBetween([V.x - 1.7, 10.1, -3.0], [V.x - 0.75, HY + 1.7, -0.6], 0.13, mats.darkSteel));
        [[-5.3, -5.3], [-0.1, -5.3], [-5.3, -3.9]].forEach(function (p) { fb.add(box(0.26, 11.1, 0.26, mats.plantSteel, V.x + p[0], 5.55, p[1])); });
        Z.finishDetail(root, fb, 'steel_flux_bin');

        // 炎・火花・煙
        const fire = plume({ n: 18, rise: 2.0, spread: 0.55, size0: 0.9, size1: 0.45, life: 0.6, color: 0xffa347, glow: true, opacity: 0.85 }, V.x, V.y + V.above - 0.2, 0.1);
        const jet = plume({ n: 14, rise: 0.9, fall: 0.5, spread: 1.4, size0: 0.35, size1: 0.12, life: 0.5, color: 0xffe0a0, glow: true, opacity: 1 }, V.x, V.y - 0.60, 0.28);
        const o2 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe8c0, transparent: true, opacity: 0.55, depthWrite: false }));
        o2.position.set(V.x, V.y - 0.30, 0);
        o2.visible = false;
        o2.userData.noShadow = o2.userData.noPick = true;
        root.add(o2);
        const chargeFire = plume({ n: 14, rise: 2.4, spread: 1.1, size0: 0.8, size1: 1.7, life: 0.9, color: 0xff8a30, glow: true, opacity: 0.55 }, V.x - 1.4, V.y + 1.9, 0.1);

        // ============================================================
        // 4. 作業床・スクラップ装入機
        // ============================================================
        const D = V.floorY;
        const dk = new THREE.Group();
        const deck = function (x0, x1, z0, z1) { dk.add(box(x1 - x0, 0.22, z1 - z0, mats.concreteMat, (x0 + x1) / 2, D - 0.11, (z0 + z1) / 2)); };
        deck(-8.0, -1.7, -4.4, 3.4);
        deck(-1.7, 0.4, -4.4, -2.0);
        [-7.7, -4.8, -2.0].forEach(function (x) { [-4.1, 3.1].forEach(function (z) { dk.add(box(0.36, D - 0.22, 0.36, mats.plantSteel, x, (D - 0.22) / 2, z)); }); });
        dk.add(Z.makeHandrail([-7.9, D, 3.3], [-1.8, D, 3.3], 1.0, mats.safetyYellow), Z.makeHandrail([-7.9, D, -4.3], [-7.9, D, 3.3], 1.0, mats.safetyYellow), box(6.2, 0.06, 0.08, mats.galvSteel, -4.9, D + 0.03, -0.75), box(6.2, 0.06, 0.08, mats.galvSteel, -4.9, D + 0.03, 0.75));
        const ds = Z.makeLadder(D + 0.3, mats.safetyYellow, false);
        ds.position.set(-6.4, 0, 3.55);
        dk.add(ds);
        // 炉前の防護扉（開いた状態）
        dk.add(box(0.16, 3.2, 1.6, mats.frameTeal, -1.86, D + 1.7, -3.2));
        Z.finishDetail(root, dk, 'steel_bof_deck');
        const scCar = new THREE.Group();
        const sb = new THREE.Group();
        sb.add(box(2.4, 0.30, 1.7, mats.frameBlue, -1.4, D + 0.38, 0));
        [-2.3, -0.5].forEach(function (x) { [-0.75, 0.75].forEach(function (z) { sb.add(Z.makeZRoll(0.17, 0.12, mats.galvSteel, x, D + 0.22, z, 20)); }); });
        [-0.55, 0.55].forEach(function (z) { sb.add(box(0.22, 1.5, 0.14, mats.frameBlue, -0.6, D + 1.2, z)); });
        Z.compactGroup(sb);
        scCar.add(sb);
        const cyl = Z.createActuator(mats, 0.12, 1.3, mats.safetyOrange);
        scCar.add(cyl.group);
        const chute = new THREE.Group();                        // 原点＝先端の下縁
        const cb = new THREE.Group();
        cb.add(box(3.1, 0.08, 1.0, mats.castIron, -1.55, 0.04, 0), box(0.08, 0.75, 1.0, mats.castIron, -3.08, 0.40, 0));
        [-0.5, 0.5].forEach(function (z) { cb.add(Z.makePlate([[0, 0], [-3.1, 0], [-3.1, 0.75], [-0.9, 0.72], [0, 0.30]], 0.07, mats.castIron, 0, 0, z)); });
        Z.compactGroup(cb);
        chute.add(cb);
        const junk = new THREE.Group();
        for (let i = 0; i < 34; i++) { const a = (i * 0.618) % 1; const m = box(0.16 + a * 0.22, 0.10 + ((i * 7) % 5) * 0.03, 0.14 + ((i * 3) % 4) * 0.05, i % 3 ? mats.vesselShell : mats.vesselRed, -0.55 - (i % 11) * 0.22, 0.17 + Math.floor(i / 11) * 0.13, -0.32 + ((i * 5) % 7) * 0.107); m.rotation.set(a * 3, i, a * 2); junk.add(m); }
        Z.compactGroup(junk);
        chute.add(junk);
        scCar.add(chute);
        Z.tagEquipment(scCar, 'steel_scrap_car');
        root.add(scCar);

        // ============================================================
        // 5. 鍋・受鋼台車・合金投入・スラグ鍋
        // ============================================================
        const hmLadle = createLadle(mats, 'steel_hotmetal_ladle', mats.vesselShell, mats.moltenIron);
        root.add(hmLadle.group);
        const ladles = [0, 1].map(function () { const u = createLadle(mats, 'steel_ladle', mats.vesselRed, mats.moltenSteel); root.add(u.group); return u; });
        const x0 = V.x - 1.6;
        const x1 = L.LIFT_X + 1.7;
        const lr = new THREE.Group();
        [-0.75, 0.75].forEach(function (z) { lr.add(box(x1 - x0, 0.12, 0.10, mats.galvSteel, (x0 + x1) / 2, 0.06, z)); });
        [-1, 1].forEach(function (s) { lr.add(box(x1 - x0, 0.012, 0.08, mats.lineYellow || mats.safetyYellow, (x0 + x1) / 2, 0.008, s * 1.5)); });
        Z.finishDetail(root, lr, 'steel_ladle_car');
        const lcar = new THREE.Group();
        const cg = new THREE.Group();
        cg.add(box(2.7, 0.34, 1.9, mats.frameBlue, 0, 0.52, 0), Z.makeControlBox(0.8, 0.7, 1.2, mats, 1.65, 0.85, 0));
        [-0.95, 0.95].forEach(function (x) { [-0.75, 0.75].forEach(function (z) { cg.add(Z.makeZRoll(0.22, 0.14, mats.galvSteel, x, 0.34, z, 22)); }); cg.add(box(0.16, 0.7, 1.4, mats.darkSteel, x * 1.08, 0.95, 0)); });
        [-0.52, 0.52].forEach(function (z) { cg.add(box(1.5, CAR_TOP - 0.69, 0.34, mats.liningCut, 0, (CAR_TOP + 0.69) / 2, z)); });
        Z.compactGroup(cg);
        lcar.add(cg);
        Z.tagEquipment(lcar, 'steel_ladle_car');
        root.add(lcar);
        const al = new THREE.Group();
        [0, 1].forEach(function (i) { const hp = Z.makeRevolved([[0.09, 0], [0.42, 0.6], [0.42, 1.5], [0, 1.5]], mats.safetyOrange, 0, null, 22); hp.position.set(5.6 + i * 1.05, 5.0, -3.1); al.add(hp, Z.makeCylinderBetween([5.6 + i * 1.05, 5.0, -3.1], [5.7, 4.3, -2.5], 0.08, mats.darkSteel)); });
        al.add(Z.makeCylinderBetween([5.7, 4.3, -2.5], [4.6, 3.15, -0.75], 0.10, mats.darkSteel), box(2.6, 0.12, 1.3, mats.galvSteel, 6.1, 4.9, -3.1));
        [[5.0, -3.6], [7.2, -3.6], [5.0, -2.6], [7.2, -2.6]].forEach(function (p) { al.add(box(0.18, 4.9, 0.18, mats.plantSteel, p[0], 2.45, p[1])); });
        Z.finishDetail(root, al, 'steel_alloy_hopper');
        const tap = Z.createStream(mats.moltenSteel);
        tap.mesh.userData.selfLit = true;
        Z.tagEquipment(tap.mesh, 'steel_bof');
        const hmPour = Z.createStream(mats.moltenIron);
        hmPour.mesh.userData.selfLit = true;
        Z.tagEquipment(hmPour.mesh, 'steel_hotmetal_ladle');
        const slagPour = Z.createStream(mats.moltenSlag);
        slagPour.mesh.userData.selfLit = true;
        Z.tagEquipment(slagPour.mesh, 'steel_bof_slag');
        root.add(tap.mesh, hmPour.mesh, slagPour.mesh);
        const tapFume = plume({ n: 14, rise: 3.0, spread: 1.4, size0: 0.6, size1: 2.0, life: 1.8, color: 0xd9b48c, opacity: 0.35 }, L.TAP_X, 2.9, 0);
        const sx = V.x - 2.05;
        const sg = new THREE.Group();
        sg.add(Z.makeRevolved([[0.45, 0.52], [0.78, 1.75], [0.72, 1.75], [0.40, 0.60], [0, 0.60], [0, 0.52]], mats.castIron, 0, null, 30), box(1.9, 0.24, 1.3, mats.darkSteel, 0, 0.40, 0));
        [-0.6, 0.6].forEach(function (x) { [-0.55, 0.55].forEach(function (z) { sg.add(Z.makeZRoll(0.17, 0.12, mats.galvSteel, x, 0.20, z, 20)); }); });
        sg.position.set(sx, 0, 0);
        Z.finishDetail(root, sg, 'steel_bof_slag');
        const sTop = new THREE.Mesh(new THREE.CircleGeometry(0.64, 28), Z.makeHotMaterial(1200));
        sTop.rotation.x = -Math.PI / 2;
        sTop.position.set(sx, 1.0, 0);
        sTop.userData.selfLit = true;
        Z.tagEquipment(sTop, 'steel_bof_slag');
        root.add(sTop);

        // ============================================================
        // 6. 真空脱ガス装置
        // ============================================================
        const rx = L.RH_X;
        const rf = new THREE.Group();
        [-1.5, 1.5].forEach(function (x) { [-2.1, 2.1].forEach(function (z) { rf.add(box(0.34, 9.6, 0.34, mats.plantSteel, rx + x, 4.8, z)); }); });
        rf.add(box(3.4, 0.36, 0.34, mats.plantSteel, rx, 9.5, -2.1), box(3.4, 0.36, 0.34, mats.plantSteel, rx, 9.5, 2.1), box(0.34, 0.36, 4.5, mats.plantSteel, rx - 1.5, 9.5, 0), box(0.34, 0.36, 4.5, mats.plantSteel, rx + 1.5, 9.5, 0), box(1.0, 0.7, 0.8, mats.frameBlue, rx - 1.0, 10.0, 1.4), box(1.5, 0.12, 4.0, mats.galvSteel, rx + 1.4, 5.0, 0).translateX(0.9), Z.makeHandrail([rx + 3.0, 5.0, -2.0], [rx + 3.0, 5.0, 2.0], 1.0, mats.safetyYellow));
        [-1.9, 1.9].forEach(function (z) { rf.add(box(0.16, 5.0, 0.16, mats.plantSteel, rx + 2.95, 2.5, z)); });
        // 真空ポンプ（蒸気エゼクター）
        rf.add(Z.makePipeRun([[rx, 8.9, -2.6], [rx, 8.9, -5.4], [rx + 0.9, 7.6, -6.2], [rx + 0.9, 3.0, -6.2]], 0.34, mats.gasPipe), Z.makePipeRun([[rx + 0.9, 3.0, -6.2], [rx + 2.2, 2.2, -6.2], [rx + 2.2, 6.0, -6.2], [rx + 3.3, 6.0, -6.2], [rx + 3.3, 1.2, -6.2]], 0.24, mats.gasPipe));
        const cd = Z.makeVerticalTank(0.55, 2.4, mats.frameTeal, mats);
        cd.position.set(rx + 3.3, 0, -6.2);
        rf.add(cd);
        Z.finishDetail(root, rf, 'steel_rh');
        const rv = new THREE.Group();
        const rb = new THREE.Group();
        rb.add(Z.makeRevolved([[0.68, 0], [0.68, 3.4], [0.42, 3.9], [0, 3.9], [0, 3.75], [0.34, 3.75], [0.55, 3.32], [0.55, 0.12], [0, 0.12], [0, 0]], mats.vesselRed, CUT, mats.liningCut, 44));
        [-0.32, 0.32].forEach(function (x) { rb.add(Z.makePost(0.20, 1.15, mats.liningCut, x, -0.55, 0, 24)); });
        [0.9, 2.4].forEach(function (y) { rb.add(Z.makeRevolved([[0.68, y], [0.78, y], [0.78, y + 0.12], [0.68, y + 0.12]], mats.darkSteel, CUT + 0.02, mats.darkSteel, 44)); });
        rb.add(box(0.22, 0.4, 4.0, mats.darkSteel, -0.82, 2.0, 0), box(0.22, 0.4, 4.0, mats.darkSteel, 0.82, 2.0, 0), Z.makePipeRun([[0, 3.6, 0], [0, 4.6, -0.3], [0, 5.0, -1.2], [0, 5.0, -2.6]], 0.32, mats.gasPipe));
        Z.compactGroup(rb);
        rv.add(rb);
        const rs = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.45, 34), Z.makeHotMaterial(1560));
        rs.position.y = 0.36;
        rs.userData.selfLit = true;
        rv.add(rs);
        rv.position.set(rx, 3.9, 0);
        Z.tagEquipment(rv, 'steel_rh');
        root.add(rv);
        const boil = Z.createPlume({ n: 10, rise: 1.0, fall: 0.6, spread: 0.7, size0: 0.22, size1: 0.10, life: 0.6, color: 0xffd8a0, glow: true, opacity: 0.9 });
        boil.group.position.set(0, 0.6, 0.15);
        rv.add(boil.group);

        // ============================================================
        // 7. 天井クレーン2台（装入用・鋳造用）
        // ============================================================
        const crane = function (id, x, y, z) {
            const tool = ladleBeam(mats);
            const c = Z.createOverheadCrane(mats, { railY: L.CRANE_Y, z0: -15.2, z1: 14.2, rope: 3.1, tool: tool, heavy: true, paint: mats.safetyYellow, x: x, y: y, z: z });
            Z.tagEquipment(c.group, id);
            root.add(c.group);
            return c;
        };
        const cranes = [crane('steel_charging_crane', -5, 9, 6.6), crane('steel_teeming_crane', L.LIFT_X, 11, 0)];

        const mouth = function (a) { return [V.x - V.above * Math.sin(a), V.y + V.above * Math.cos(a)]; };
        return {
            ladleBottom: LADLE_BOTTOM, carTop: CAR_TOP, mouth: mouth, cranes: cranes, hmLadle: hmLadle, ladles: ladles, slagX: sx,
            /** 注銑：溶銑台車の口 lip から樋・鍋へ。on: 流れているか、ladleY: 鍋の湯面の高さ */
            setPour: function (on, lip, ladleY, clock) {
                gutFlow.visible = Boolean(on);
                pour1.set(lip, [P.x, 0.90, 4.42], 0.075, on);
                pour2.set([P.x, 0.60, 5.24], [P.x, Math.min(0.3, ladleY), 6.12], 0.085, on);
                pitFume.set(on ? 1 : 0, clock);
            },
            /** 撹拌機：k 0=待機 1=鍋の上、dip: 羽根の沈み、spin: 回転角 */
            setDesulf: function (k, dip, spin) {
                kr.position.z = P.z + 2.6 * (1 - clamp01(k));
                kl.position.y = 1.75 - 2.15 * clamp01(dip);
                imp.rotation.y = spin;
            },
            /** 転炉：傾き（正で -X の装入側）、湯の量、スラグ、温度 */
            setVessel: function (a, level, slag, temp) {
                vs.rotation.z = a;
                const lv = -1.42 + 1.05 * clamp01(level);
                bath.set(level > 0.004 ? lv : -2, a);
                slagB.set(slag > 0.01 ? lv + 0.16 * slag : -2, a);
                Z.setHeat(bath.mesh.material, temp);
            },
            getBath: function () { return bath.getSurface(); },
            setLance: function (tipY) { lance.position.y = tipY; },
            setSkirt: function (k) { skirt.position.y = HY - 0.36 * clamp01(k); },
            setBlow: function (k, clock) { fire.set(k, clock); jet.set(k, clock); o2.visible = k > 0.1; },
            setChargeFire: function (k, clock) { chargeFire.set(k, clock); },
            /** スクラップ装入：車の前進 k、傾き tilt(rad)、積荷 load */
            setScrap: function (k, tilt, load) {
                const x = -3.55 + 3.10 * clamp01(k);
                const y = D + 1.95 + 1.62 * clamp01(k);
                scCar.position.x = x;
                chute.position.set(0, y, 0);
                chute.rotation.z = -tilt;
                junk.visible = load > 0.02;
                junk.position.set(1.5 * (1 - clamp01(load)), 0, 0);
                junk.scale.x = Math.max(0.05, clamp01(load));
                const c = Math.cos(tilt);
                const s = Math.sin(tilt);
                cyl.set([-2.3, D + 0.5, 0], [-2.2 * c, y + 2.2 * s, 0]);
            },
            /** 溶銑の装入（鍋の口 → 転炉の口） */
            setHmPour: function (on, from, to) { hmPour.set(from, to, 0.10, on); },
            /** 出鋼：転炉の傾き a、受ける湯面 y */
            setTap: function (on, a, y, clock) {
                const px = V.x + 1.44 * Math.cos(a) - 1.26 * Math.sin(a);
                const py = V.y + 1.44 * Math.sin(a) + 1.26 * Math.cos(a);
                tap.set([px, py, 0], [Math.max(L.TAP_X - 0.55, px + 0.25), y, 0], 0.075, on);
                tapFume.set(on ? 1 : 0, clock);
            },
            setSlagPour: function (on, a, level) {
                const m = mouth(a);
                slagPour.set([m[0] - 0.10, m[1] - 0.60, 0], [sx, 1.0 + 0.6 * level, 0], 0.09, on);
                sTop.position.y = 0.75 + 0.75 * clamp01(level);
            },
            setLadleCar: function (x) { lcar.position.x = x; },
            setRh: function (dip, on, clock) { rv.position.y = 4.0 - 1.44 * clamp01(dip); rs.visible = on > 0.02; if (rs.visible) { rs.scale.y = Math.max(0.05, on); rs.position.y = 0.13 + 0.225 * on; } boil.set(on, clock); }
        };
    }

    global.ZRM.createSteelLadle = createLadle;
    global.ZRM.buildSteelConverter = buildSteelConverter;
})(window);
