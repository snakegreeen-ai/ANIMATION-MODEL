/**
 * V11 製銑・製鋼：連続鋳造機・スラブ切断・搬出ビルダー（鋳型とロール帯の断面は実寸、曲げ半径は約1/2）
 * 取鍋旋回台 → タンディッシュ → 鋳型 → ロール帯（二次冷却） → 切断機 → 搬出テーブル
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildSteelCaster(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.STEEL_LAYOUT;
        const C = L.CC;
        const box = Z.makeBox;
        const clamp01 = Z.clamp01;
        const T = C.slabT;
        const W = C.slabW;
        const TY = C.axisY - T / 2;             // テーブルローラー上面
        const CY = C.axisY + C.r;               // 曲げの中心の高さ
        const CX = C.x + C.r;
        const MB = C.moldTop - 0.90;            // 鋳型の下端
        const V1 = MB - CY;                     // 鋳型を出てから曲がり始めるまで
        const ARC = C.r * Math.PI / 2;
        const PATH = V1 + ARC + (C.castEndX - C.straightX);

        /** 鋳型の下端から s 進んだ点 [x, y, 進行方向の角度] */
        function pathAt(s) {
            if (s < V1) return [C.x, MB - s, -Math.PI / 2];
            const a = (s - V1) / C.r;
            if (a < Math.PI / 2) return [CX - C.r * Math.cos(a), CY - C.r * Math.sin(a), a - Math.PI / 2];
            return [C.straightX + (s - V1 - ARC), C.axisY, 0];
        }

        // ============================================================
        // 1. 鋳造床・旋回台
        // ============================================================
        const FY = C.floorY;
        const fl = new THREE.Group();
        const tile = function (x0, x1, z0, z1) { fl.add(box(x1 - x0, 0.24, z1 - z0, mats.checkerPlate || mats.galvSteel, (x0 + x1) / 2, FY - 0.12, (z0 + z1) / 2)); };
        tile(24.2, C.x - 0.75, -4.4, 3.2);
        tile(C.x + 0.75, 33.6, -4.4, 3.2);
        tile(C.x - 0.75, C.x + 0.75, 1.15, 3.2);
        tile(C.x - 0.75, C.x + 0.75, -4.4, -1.15);
        [24.5, 28.6, 33.3].forEach(function (x) { [-4.1, 2.9].forEach(function (z) { fl.add(box(0.40, FY - 0.24, 0.40, mats.plantSteel, x, (FY - 0.24) / 2, z)); }); fl.add(box(0.26, 0.34, 7.2, mats.plantSteel, x, FY - 0.40, -0.6)); });
        fl.add(Z.makeHandrail([24.3, FY, 3.1], [27.6, FY, 3.1], 1.0, mats.safetyYellow), Z.makeHandrail([33.5, FY, -4.3], [33.5, FY, 3.1], 1.0, mats.safetyYellow), Z.makeHandrail([24.3, FY, -4.3], [33.5, FY, -4.3], 1.0, mats.safetyYellow));
        const ld = Z.makeLadder(FY + 0.3, mats.safetyYellow, true);
        ld.position.set(33.8, 0, -2.80);
        ld.rotation.y = Math.PI / 2;
        fl.add(ld);
        Z.finishDetail(root, fl, 'steel_cast_floor');

        const tb = new THREE.Group();
        tb.add(Z.makePost(0.95, C.turretY - 1.25, mats.concreteMat, C.turretX, (C.turretY - 1.25) / 2, 0, 40), Z.makePost(1.12, 0.30, mats.darkSteel, C.turretX, C.turretY - 1.12, 0, 44));
        Z.finishDetail(root, tb, 'steel_turret');
        const turret = new THREE.Group();
        const tu = new THREE.Group();
        tu.add(Z.makePost(0.85, 0.9, mats.frameTeal, 0, -0.55, 0, 40), box(1.7, 0.45, 2.5, mats.frameTeal, 0, 0.05, 0));
        const saddle = 1.20 - 0.50;             // 鍋の底から受け金物の下面まで
        [-1, 1].forEach(function (z) {
            tu.add(box(C.arm * 2 + 1.0, 0.44, 0.24, mats.frameTeal, 0, 0.12, z * 1.22));
            [-1, 1].forEach(function (x) { [-0.36, 0.36].forEach(function (d) { tu.add(box(0.26, saddle - 0.34, 0.24, mats.safetyOrange, x * C.arm + d, 0.34 + (saddle - 0.34) / 2, z * 1.10)); }); tu.add(box(0.8, 0.30, 0.12, mats.darkSteel, x * 1.35, 0.42, z * 1.22)); });
        });
        Z.compactGroup(tu);
        turret.add(tu);
        turret.position.set(C.turretX, C.turretY, 0);
        Z.tagEquipment(turret, 'steel_turret');
        root.add(turret);

        // ============================================================
        // 2. タンディッシュ・注入
        // ============================================================
        const TD = C.tundishY;
        const td = new THREE.Group();
        const x0 = C.x - 1.95;
        const x1 = C.x + 0.55;
        const tl = x1 - x0;
        const tm = (x0 + x1) / 2;
        td.add(box(tl, 0.12, 1.16, mats.vesselRed, tm, TD + 0.06, 0), box(tl, 0.78, 0.10, mats.vesselRed, tm, TD + 0.42, -0.58), box(0.10, 0.78, 1.16, mats.vesselRed, x0 + 0.05, TD + 0.42, 0), box(0.10, 0.78, 1.16, mats.vesselRed, x1 - 0.05, TD + 0.42, 0));
        td.add(box(tl - 0.2, 0.10, 1.0, mats.liningCut, tm, TD + 0.17, 0), box(tl - 0.2, 0.60, 0.10, mats.liningCut, tm, TD + 0.42, -0.48));
        // 手前は切り欠いて湯面を見せる（下側だけ残す）
        td.add(box(tl, 0.26, 0.10, mats.vesselRed, tm, TD + 0.16, 0.58), box(0.10, 0.42, 0.9, mats.liningCut, tm + 0.15, TD + 0.36, -0.02));
        td.add(Z.makePost(0.075, 1.16, mats.liningCut, C.x, TD - 0.52, 0, 18), Z.makePost(0.13, 0.14, mats.darkSteel, C.x, TD - 0.05, 0, 20));
        Z.finishDetail(root, td, 'steel_tundish');
        const tc = new THREE.Group();
        [-1, 1].forEach(function (z) {
            tc.add(box(tl + 1.0, 0.24, 0.22, mats.safetyOrange, tm, TD - 0.14, z * 0.90), box(6.4, 0.10, 0.10, mats.galvSteel, C.x + 1.2, FY + 0.05, z * 1.02));
            [x0 - 0.2, x1 + 0.2].forEach(function (x) { tc.add(box(0.20, 0.62, 0.20, mats.safetyOrange, x, FY + 0.60, z * 1.02), Z.makeZRoll(0.16, 0.12, mats.galvSteel, x, FY + 0.24, z * 1.02, 20)); });
        });
        Z.finishDetail(root, tc, 'steel_tundish_car');
        const steelT = box(tl - 0.24, 0.42, 1.0, Z.makeHotMaterial(1540), tm, TD + 0.43, 0.06);
        steelT.userData.selfLit = steelT.userData.noShadow = steelT.userData.noCull = true;
        Z.tagEquipment(steelT, 'steel_tundish');
        root.add(steelT);
        const shroud = new THREE.Group();
        shroud.add(Z.makePost(0.07, 0.62, mats.liningCut, 0, 0, 0, 18), box(0.9, 0.08, 0.08, mats.darkSteel, -0.45, 0.24, 0));
        shroud.position.set(C.turretX + C.arm + 0.28, C.turretY - 0.36, 0);
        Z.tagEquipment(shroud, 'steel_tundish');
        root.add(shroud);

        // ============================================================
        // 3. 鋳型・振動装置
        // ============================================================
        const mold = new THREE.Group();
        const mb = new THREE.Group();
        const mh = 0.90;
        const my = MB + mh / 2;
        [-1, 1].forEach(function (s) { mb.add(box(0.045, mh, W + 0.05, mats.brass, C.x + s * (T / 2 + 0.024), my, 0), box(0.24, mh * 0.94, W + 0.7, mats.frameBlue, C.x + s * (T / 2 + 0.17), my, 0)); });
        mb.add(box(T, mh, 0.05, mats.brass, C.x, my, -W / 2 - 0.03), box(0.30, mh * 0.94, 0.24, mats.frameBlue, C.x, my, -W / 2 - 0.18));
        [-0.28, 0.28].forEach(function (y) { mb.add(Z.makeZRoll(0.07, 0.6, mats.galvSteel, C.x, my + y, -W / 2 - 0.55, 16)); [-1, 1].forEach(function (s) { mb.add(Z.makeZRoll(0.06, W + 0.6, mats.waterPipe, C.x + s * (T / 2 + 0.33), my + y, 0, 16)); }); });
        Z.compactGroup(mb);
        mold.add(mb);
        Z.tagEquipment(mold, 'steel_mold');
        root.add(mold);
        const os = new THREE.Group();
        [-1, 1].forEach(function (s) { os.add(box(0.46, 0.22, 2.4, mats.frameTeal, C.x + s * 0.72, MB - 0.02, 0), Z.makePost(0.10, 0.5, mats.galvSteel, C.x + s * 0.72, MB - 0.36, 1.0, 18), Z.makePost(0.10, 0.5, mats.galvSteel, C.x + s * 0.72, MB - 0.36, -1.0, 18)); });
        os.add(box(2.2, 0.20, 0.3, mats.plantSteel, C.x, MB - 0.70, -1.15));
        Z.finishDetail(root, os, 'steel_oscillator');

        // ============================================================
        // 4. 鋳片（曲がった部分は固定形状、先端だけ伸び縮みする）
        // ============================================================
        const temps = [1420, 1380, 1330, 1280, 1230, 1180, 1140, 1100, 1070, 1045];
        const strand = new THREE.Group();
        const s0 = -0.62;                       // 鋳型内の湯面
        temps.forEach(function (t, k) {
            const a = s0 + (PATH - s0) * k / temps.length;
            const b = s0 + (PATH - s0) * (k + 1) / temps.length;
            const n = 9;
            const pos = [];
            const idx = [];
            for (let i = 0; i <= n; i++) {
                const p = pathAt(a + (b - a) * i / n);
                const nx = -Math.sin(p[2]) * T / 2;
                const ny = Math.cos(p[2]) * T / 2;
                [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(function (q) { pos.push(p[0] + nx * q[0], p[1] + ny * q[0], q[1] * W / 2); });
            }
            for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const u = i * 4 + j; const v = i * 4 + (j + 1) % 4; idx.push(u, v, u + 4, v, v + 4, u + 4); }
            if (k === 0) idx.push(0, 2, 1, 0, 3, 2);
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setIndex(idx);
            const geo = g.toNonIndexed();
            geo.computeVertexNormals();
            const m = Z.makeHotMaterial(t);
            m.side = THREE.DoubleSide;
            const mesh = new THREE.Mesh(geo, m);
            mesh.userData.selfLit = true;
            mesh.castShadow = true;
            strand.add(mesh);
        });
        // 手前の側面に、まだ固まっていない芯（溶鋼）を断面として描く
        const core = [];
        const M1 = PATH * 0.86;                 // 完全に固まる位置
        for (let i = 0; i <= 46; i++) core.push(s0 + (M1 - s0) * i / 46);
        const cpos = [];
        core.forEach(function (s) {
            const p = pathAt(s);
            const h = (T / 2 - 0.010) * Math.sqrt(Math.max(0, 1 - (s - s0) / (M1 - s0)));
            const nx = -Math.sin(p[2]) * h;
            const ny = Math.cos(p[2]) * h;
            cpos.push(p[0] + nx, p[1] + ny, W / 2 + 0.004, p[0] - nx, p[1] - ny, W / 2 + 0.004);
        });
        const cidx = [];
        for (let i = 0; i < core.length - 1; i++) cidx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        const cg = new THREE.BufferGeometry();
        cg.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
        cg.setIndex(cidx);
        cg.computeVertexNormals();
        const cm = Z.makeHotMaterial(1560);
        cm.side = THREE.DoubleSide;
        const cmesh = new THREE.Mesh(cg, cm);
        cmesh.userData.selfLit = cmesh.userData.noShadow = true;
        strand.add(cmesh);
        Z.tagEquipment(strand, 'steel_strand');
        root.add(strand);
        const tip = Z.createHotBar(1030);
        Z.tagEquipment(tip.mesh, 'steel_strand');
        root.add(tip.mesh);
        const slabs = [0, 1, 2].map(function () { const b = Z.createHotBar(980); Z.tagEquipment(b.mesh, 'steel_slab'); root.add(b.mesh); return b; });

        // ============================================================
        // 5. ロール帯・二次冷却
        // ============================================================
        const RR = 0.115;
        const pitch = 0.33;
        const nR = Math.floor((PATH - 0.2) / pitch);
        const rolls = new THREE.Group();
        const frames = new THREE.Group();
        mats.segmentSteel = mats.heavyGrey.clone();          // 水あかと油で黒ずんだセグメント枠
        mats.segmentSteel.color.set('#575b59');
        const sprays = new THREE.Group();
        const spots = [];
        for (let i = 0; i < nR; i++) {
            const p = pathAt(0.18 + i * pitch);
            const nx = -Math.sin(p[2]);
            const ny = Math.cos(p[2]);
            const drive = i % 5 === 3 && i > 18;
            [1, -1].forEach(function (k) {
                const d = T / 2 + RR + 0.003;
                const x = p[0] + nx * d * k;
                const y = p[1] + ny * d * k;
                if (y - RR < 0.05) return;
                rolls.add(Z.makeZRoll(RR, W + 0.12, drive ? mats.workRoll : mats.castIron, x, y, 0, 18), Z.makeZRoll(0.055, W + 0.42, mats.galvSteel, x, y, 0, 12));
                spots.push([x, y, k]);
                if (drive && k > 0) rolls.add(Z.makeZRoll(0.05, 1.5, mats.darkSteel, x, y, -1.5, 12), box(0.36, 0.36, 0.5, mats.frameTeal, x, y, -2.4), Z.makeZRoll(0.17, 0.55, mats.motorBody, x, y, -2.95, 20));
            });
            // 冷却水の霧
            if (i < nR - 6) {
                const q = pathAt(0.18 + (i + 0.5) * pitch);
                [1, -1].forEach(function (k) {
                    const w = box(0.004, 0.30, W * 0.9, mats.waterMist, 0, 0, 0);
                    w.position.set(q[0] - Math.sin(q[2]) * k * (T / 2 + 0.15), q[1] + Math.cos(q[2]) * k * (T / 2 + 0.15), 0);
                    w.rotation.z = q[2];
                    sprays.add(w);
                });
            }
        }
        Z.finishDetail(root, rolls, 'steel_strand_guide');
        // セグメント枠（5本ごと）
        const nSeg = Math.floor(nR / 5);
        for (let j = 0; j < nSeg; j++) {
            const a = 0.18 + (j * 5 - 0.35) * pitch;
            const b = 0.18 + (j * 5 + 4.35) * pitch;
            [1, -1].forEach(function (k) {
                [-1, 1].forEach(function (z) {
                    const pts = [0, 0.5, 1].map(function (t) { const p = pathAt(a + (b - a) * t); const d = T / 2 + RR + 0.02; return [p[0] - Math.sin(p[2]) * d * k, p[1] + Math.cos(p[2]) * d * k]; });
                    for (let i = 0; i < 2; i++) {
                        const m = box(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) + 0.04, 0.27, 0.10, j % 2 ? mats.segmentSteel : mats.heavyGrey, (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2, z * (W / 2 + 0.23));
                        m.rotation.z = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
                        frames.add(m);
                    }
                });
                // 駆動側の背骨と油圧
                const c = pathAt((a + b) / 2);
                const d = T / 2 + 0.46;
                const bm = box((b - a) * 0.8, 0.26, W + 0.4, j % 2 ? mats.segmentSteel : mats.heavyGrey, c[0] - Math.sin(c[2]) * d * k, c[1] + Math.cos(c[2]) * d * k, 0);
                bm.rotation.z = c[2];
                if (bm.position.y > 0.16) frames.add(bm);
            });
        }
        Z.buildCastingChamber(root, mats, L);
        // 支持架台
        [[C.x + 0.35, 4.4], [C.x + 1.4, 2.6], [C.x + 3.0, 1.3]].forEach(function (p) { [-1, 1].forEach(function (z) { frames.add(Z.makeCylinderBetween([p[0] + 0.15, p[1], z * 1.02], [p[0] - 0.9, 0, z * 1.35], 0.13, mats.plantSteel)); }); });
        for (let x = C.straightX + 0.5; x < C.castEndX; x += 1.7) [-1, 1].forEach(function (z) { frames.add(box(0.24, 0.8, 0.22, mats.plantSteel, x, 0.40, z * (W / 2 + 0.23))); });
        Z.finishDetail(root, frames, 'steel_strand_guide');
        const sprayG = Z.compactGroup(sprays);
        Z.tagEquipment(sprayG, 'steel_secondary_cooling');
        root.add(sprayG);
        const pp = new THREE.Group();
        const pr = [];
        for (let i = 0; i <= 14; i++) { const p = pathAt(0.4 + (PATH * 0.8) * i / 14); pr.push([p[0] + Math.sin(p[2]) * 0.72, Math.max(0.18, p[1] - Math.cos(p[2]) * 0.72), -1.15]); }
        pp.add(Z.makePipeRun(pr, 0.085, mats.waterPipe), Z.makePipeRun([[C.x - 0.9, MB, -1.15], [C.x - 0.9, MB, -3.12], [C.x - 0.9, 0.7, -3.12], [C.x + 2.6, 0.7, -5.2]], 0.12, mats.waterPipe));
        [0, 1.7].forEach(function (d) { const m = Z.makePumpSet(1.2, mats, mats.waterPipe); m.position.set(C.x + 2.2 + d, 0, -5.8); pp.add(m); });
        Z.finishDetail(root, pp, 'steel_secondary_cooling');
        const steam = Z.createPlume({ n: 14, rise: 3.2, spread: 1.8, size0: 0.5, size1: 2.0, life: 3.0, opacity: 0.26 });
        steam.group.position.set(C.x + 2.4, 1.8, 0.2);
        root.add(steam.group);

        // ロールの回転の目印
        const mark = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 0.022, 0.012), mats.safetyOrange, spots.length);
        mark.frustumCulled = false;
        mark.userData.noShadow = mark.userData.noPick = mark.userData.noDim = mark.userData.noTint = true;
        Z.tagEquipment(mark, 'steel_strand_guide');
        root.add(mark);
        const M = new THREE.Matrix4();
        let ang = 0;
        const spin = function () { spots.forEach(function (p, i) { M.makeRotationZ(p[2] * ang + i * 0.7); M.setPosition(p[0], p[1], W / 2 + 0.217); mark.setMatrixAt(i, M); }); mark.instanceMatrix.needsUpdate = true; };
        spin();

        // ============================================================
        // 6. 切断機・搬出テーブル・横送り台車
        // ============================================================
        const R0 = L.RUNOUT[0];
        const TX = L.TRANSFER_X;
        // 切断機が走る範囲は、門形の脚に当たらないようローラーの電動機を付けない
        const cutArea = Z.addRollerTable(root, mats, { x0: R0, x1: R0 + 6.2, y: TY, pitch: 0.62, motors: false, margin: 0.2, id: 'steel_runout_table' });
        const after = Z.addRollerTable(root, mats, { x0: R0 + 6.82, x1: TX - 2.95, y: TY, pitch: 0.62, margin: 0.2, id: 'steel_runout_table' });
        const tables = [
            { roll: function (dx) { cutArea.roll(dx); after.roll(dx); } },
            Z.addRollerTable(root, mats, { x0: TX + 2.95, x1: L.OUT_X + 5.4, y: TY, pitch: 0.66, z: L.YARD_Z, id: 'steel_runout_table' })
        ];
        const tr = new THREE.Group();
        const trav = Z.addRollerTable(tr, mats, { x0: TX - 2.35, x1: TX + 2.35, y: TY, pitch: 0.59, legs: false, margin: 0.12, id: 'steel_transfer_car' });
        const tcb = new THREE.Group();
        [-1.6, 1.6].forEach(function (x) { tcb.add(box(0.5, 0.16, 2.3, mats.safetyOrange, TX + x, 0.40, -0.1)); [-0.8, 0.8].forEach(function (z) { tcb.add(Z.makeXRoll(0.17, 0.12, mats.galvSteel, TX + x, 0.26, z, 20)); }); });
        Z.finishDetail(tr, tcb, 'steel_transfer_car');
        root.add(tr);
        const rl = new THREE.Group();
        [-1.6, 1.6].forEach(function (x) { rl.add(box(0.10, 0.09, L.YARD_Z + 3.4, mats.galvSteel, TX + x, 0.045, L.YARD_Z / 2)); });
        [-1.55, L.YARD_Z + 1.55].forEach(function (z) { rl.add(box(4.0, 0.36, 0.20, mats.hazardStripe, TX, 0.18, z)); });
        Z.finishDetail(root, rl, 'steel_transfer_car');

        const tg = new THREE.Group();
        const tq = new THREE.Group();
        [-1.45, 1.45].forEach(function (z) { tq.add(box(0.9, 0.24, 0.34, mats.safetyYellow, 0, 0.42, z), box(0.30, 2.0, 0.30, mats.safetyYellow, 0, 1.5, z), Z.makeZRoll(0.14, 0.12, mats.galvSteel, -0.3, 0.28, z, 18), Z.makeZRoll(0.14, 0.12, mats.galvSteel, 0.3, 0.28, z, 18)); });
        tq.add(box(0.40, 0.40, 3.2, mats.safetyYellow, 0, 2.55, 0), box(0.10, 0.08, 2.8, mats.galvSteel, 0.24, 2.45, 0));
        Z.compactGroup(tq);
        tg.add(tq);
        const heads = [-1, 1].map(function (s) {
            const h = new THREE.Group();
            h.add(box(0.30, 0.36, 0.24, mats.frameBlue, 0.22, 2.3, 0), Z.makePost(0.030, 0.82, mats.brass, 0, 1.78, 0, 14), box(0.24, 0.06, 0.06, mats.brass, 0.10, 2.12, 0));
            Z.compactGroup(h);
            tg.add(h);
            const f = Z.createPlume({ n: 12, rise: 0.65, fall: 0.5, spread: 0.45, size0: 0.22, size1: 0.09, life: 0.4, color: 0xffd9a0, glow: true, opacity: 1, dir: [0.4, -0.6, 0] });
            f.group.position.set(0, 1.28, 0);
            h.add(f.group);
            return { g: h, s: s, f: f };
        });
        Z.tagEquipment(tg, 'steel_torch');
        root.add(tg);
        const kerf = box(0.014, T + 0.006, 1, Z.makeHotMaterial(1500), 0, C.axisY, 0);
        kerf.userData.selfLit = kerf.userData.noShadow = kerf.userData.noCull = true;
        const kg = new THREE.Group();
        const kerf2 = kerf.clone();
        kg.add(kerf, kerf2);
        Z.tagEquipment(kg, 'steel_torch');
        root.add(kg);
        const tr2 = new THREE.Group();
        [-1.45, 1.45].forEach(function (z) { tr2.add(box(5.6, 0.14, 0.12, mats.galvSteel, C.cutX + 1.5, 0.07, z)); });
        tr2.add(box(3.2, 0.5, 1.5, mats.darkSteel, C.cutX + 1.6, 0.26, 0));
        Z.finishDetail(root, tr2, 'steel_torch');

        // マーキング・ばり取り
        const mk = new THREE.Group();
        mk.add(box(0.34, 2.3, 0.34, mats.safetyOrange, 50.4, 1.15, 1.75), box(0.30, 0.30, 1.6, mats.safetyOrange, 50.4, 2.3, 1.05), Z.makeControlBox(0.36, 0.5, 0.36, mats, 50.4, 1.95, 0.4), Z.makeControlBox(0.7, 1.4, 0.5, mats, 51.6, 0.7, 2.2));
        Z.finishDetail(root, mk, 'steel_marker');
        // 冷却ヤードに積んだスラブ
        const yd = new THREE.Group();
        for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) {
            const z = -6.0 - i * 2.2;
            yd.add(box(C.slabL, T, W, mats.scaleFloor, 58.6 + (j % 2) * 0.05, 0.30 + T / 2 + j * (T + 0.06), z));
            [-1.5, 1.5].forEach(function (x) { yd.add(box(0.14, 0.06, W, mats.darkSteel, 58.6 + x, 0.27 + j * (T + 0.06), z)); if (!j) yd.add(box(0.26, 0.24, W + 0.3, mats.concreteMat, 58.6 + x, 0.12, z)); });
        }
        Z.finishDetail(root, yd, 'steel_slab_yard');

        return {
            pathLength: PATH, tableY: TY, rollR: RR,
            setTurret: function (a) { turret.rotation.y = -a; },
            /** 旋回台の腕の位置。a=0 で side=1 が鋳造側（+X） */
            armPos: function (a, side) { return [C.turretX + Math.cos(a) * C.arm * side, Math.sin(a) * C.arm * side]; },
            setTundish: function (k, shroudOn) { const h = 0.12 + 0.38 * clamp01(k); steelT.scale.y = h / 0.42; steelT.position.y = TD + 0.22 + h / 2; shroud.position.y = C.turretY - 0.36 - (shroudOn ? 0 : 0.10); },
            setMold: function (clock) { mold.position.y = 0.012 * Math.sin(clock * 9.0); steam.set(1, clock); },
            /** 切り離していない鋳片の先端 */
            setTip: function (x) { tip.set(C.castEndX, x, TY, T, W, 0); },
            /** 切断機の位置と切込み（0〜1） */
            setTorch: function (x, k, burn, clock) {
                tg.position.x = x;
                const q = clamp01(k);
                const on = Boolean(burn) && q > 0.001 && q < 0.999;
                heads.forEach(function (h) { h.g.position.z = h.s * (W / 2 + 0.10) * (1 - q) + h.s * 0.02; h.f.set(on ? 1 : 0, clock); });
                const w = W / 2 * q;
                kg.visible = on;
                if (on) { kerf.scale.z = kerf2.scale.z = Math.max(0.01, w); kerf.position.z = W / 2 - w / 2; kerf2.position.z = -W / 2 + w / 2; kg.position.x = x; }
            },
            /** スラブ i を中心 (x, z) に置く。null で隠す */
            setSlab: function (i, p) { if (!p) { slabs[i].hide(); return; } slabs[i].set(p.x - C.slabL / 2, p.x + C.slabL / 2, TY, T, W, p.z); slabs[i].setTemp(p.temp); },
            setTransfer: function (z) { tr.position.z = z; },
            rollStrand: function (ds) { if (!ds || !isFinite(ds)) return; ang = (ang - ds / RR) % (Math.PI * 2); spin(); },
            rollTable: function (i, dx) { (i === 2 ? trav : tables[i]).roll(dx); }
        };
    }

    global.ZRM.buildSteelCaster = buildSteelCaster;
})(window);
