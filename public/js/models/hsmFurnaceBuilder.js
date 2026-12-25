/**
 * V11 熱延 スラブヤード・加熱炉ビルダー
 * ・スラブ山、スラブ吊りクレーン、スラブ運搬台車、装入テーブル、プッシャー
 * ・ウォーキングビーム式加熱炉（下流側の側壁を開けて炉内を見せる）、装入扉・抽出扉、抽出機、煙道・煙突
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildHsmFurnace(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.HSM_LAYOUT;
        const F = L.FURNACE;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const pipe = Z.makePipeRun;
        const T = L.TABLE_Y;
        const HL = L.SLAB_L / 2;
        const HW = L.SLAB_W / 2;

        // ============================================================
        // 1. スラブヤード（山）と、出し入れする1枚
        // ============================================================
        const Y = L.YARD;
        const yard = new THREE.Group();
        const baseY = 0.32;
        const layerY = function (k) { return baseY + k * (L.SLAB_T + 0.045); };
        const addSlab = function (g, x, y, z, warm) {
            g.add(box(L.SLAB_L, L.SLAB_T, L.SLAB_W, warm ? mats.slabWarm : mats.slabCold, x, y + L.SLAB_T / 2, z));
            [-1.5, 0, 1.5].forEach(function (dx) { g.add(box(0.14, 0.045, L.SLAB_W * 0.96, mats.darkSteel, x + dx, y - 0.0225, z)); });
        };
        mats.slabCold = new THREE.MeshStandardMaterial({ color: 0x66605c, roughness: 0.86, metalness: 0.25 });
        mats.slabWarm = new THREE.MeshStandardMaterial({ color: 0x6f5d52, roughness: 0.88, metalness: 0.2 });
        Y.z.forEach(function (z, i) {
            [0, -5.4].forEach(function (dx, j) {
                const n = i === 0 && j === 0 ? Y.layers - 1 : [Y.layers, 3, 6][(i + j) % 3];
                [-1.6, 0, 1.6].forEach(function (px) { yard.add(box(0.30, baseY - 0.05, 1.5, mats.concreteMat, Y.x + dx + px, (baseY - 0.05) / 2, z)); });
                for (let k = 0; k < n; k++) addSlab(yard, Y.x + dx, layerY(k), z, k % 2);
                // 番号札
                yard.add(box(0.5, 0.36, 0.03, Z.makeSignMaterial([String.fromCharCode(65 + i) + (j + 1)], '#f2c21a', '#1a1a1a', 0.5, 0.36), Y.x + dx - 1.9, 0.50, z + 0.98));
            });
        });
        Z.finishDetail(root, yard, 'hsm_slab_yard');
        const topY = layerY(Y.layers - 1);
        const pileSlab = Z.createHotBar(20);
        Z.tagEquipment(pileSlab.mesh, 'hsm_slab_yard');
        root.add(pileSlab.mesh);

        // ============================================================
        // 2. スラブ吊りクレーン（トング）
        // ============================================================
        const tool = new THREE.Group();     // 原点＝スラブ上面の中心
        const beam = new THREE.Group();
        beam.add(box(3.5, 0.34, 0.42, mats.safetyYellow, 0, 1.55, 0), box(0.7, 0.5, 0.6, mats.safetyYellow, 0, 1.90, 0), Z.makeXRoll(0.20, 0.5, mats.darkSteel, 0, 2.22, 0, 26));
        [-1.35, 1.35].forEach(function (x) { beam.add(box(0.26, 0.46, 1.7, mats.safetyYellow, x, 1.30, 0), box(0.16, 0.10, 1.0, mats.rubberBelt, x, 0.06, 0), box(0.12, 0.95, 0.14, mats.darkSteel, x, 0.60, 0)); });
        Z.compactGroup(beam);
        tool.add(beam);
        const jaws = [-1, 1].map(function (s) {
            const j = new THREE.Group();
            [-1.35, 1.35].forEach(function (x) {
                const p = Z.makePlate([[-0.10, 0.10], [0.10, 0.10], [0.13, -0.75], [0.10, -1.52], [-0.095, -1.52], [-0.095, -1.38], [-0.05, -1.32], [-0.05, -0.7]], 0.20, mats.darkSteel, 0, 0, 0);
                p.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
                p.position.set(x, 0, 0);
                j.add(p);
            });
            Z.compactGroup(j);
            j.position.set(0, 1.28, s * (HW + 0.10));
            tool.add(j);
            return j;
        });
        const crane = Z.createOverheadCrane(mats, { railY: L.CRANE_RAIL_Y, z0: -20.2, z1: 14.2, rope: 2.30, tool: tool, x: Y.x, y: 5, z: 0 });
        Z.tagEquipment(crane.group, 'hsm_slab_crane');
        root.add(crane.group);
        const craneSlab = Z.createHotBar(20);
        Z.tagEquipment(craneSlab.mesh, 'hsm_slab_crane');
        root.add(craneSlab.mesh);
        /** x,z: スラブ中心、y: スラブ下面、open: 0=つかむ 1=開く */
        function setCrane(x, y, z, open, has) {
            crane.setPose(x, y + L.SLAB_T, z);
            jaws.forEach(function (j, i) { j.rotation.x = (i ? -1 : 1) * Z.clamp01(open) * 0.32; });
            if (has) craneSlab.set(x - HL, x + HL, y, L.SLAB_T, L.SLAB_W, z); else craneSlab.hide();
        }

        // ============================================================
        // 3. スラブ運搬台車（製鋼から受け入れ）
        // ============================================================
        const railG = new THREE.Group();
        const carZ = 3.4;
        const x0 = L.BUILDING.xMin;
        [-0.72, 0.72].forEach(function (dz) { railG.add(box(Y.x + 4.2 - x0, 0.07, 0.07, mats.galvSteel, (Y.x + 4.2 + x0) / 2, 0.035, carZ + dz)); });
        [-0.6, 0.6].forEach(function (dz) { railG.add(box(0.2, 0.5, 0.2, mats.hazardStripe, Y.x + 4.3, 0.25, carZ + dz)); });
        Z.compactGroup(railG);
        const car = new THREE.Group();
        const cf = new THREE.Group();
        cf.add(box(5.4, 0.26, 1.7, mats.safetyOrange, 0, 0.42, 0));
        [-1.7, 0, 1.7].forEach(function (x) { cf.add(box(0.22, 0.16, 1.5, mats.darkSteel, x, 0.63, 0)); });
        [-2.0, -1.2, 1.2, 2.0].forEach(function (x) { [-0.72, 0.72].forEach(function (z) { cf.add(zroll(0.19, 0.12, mats.galvSteel, x, 0.26, z, 24)); }); });
        cf.add(Z.makeControlBox(0.5, 0.44, 1.1, mats, 2.96, 0.60, 0), post(0.04, 0.14, mats.ledAmber, 2.96, 0.90, 0.3, 14));
        Z.compactGroup(cf);
        car.add(cf);
        const carSlab = Z.createHotBar(420);
        car.add(carSlab.mesh);
        carSlab.set(-HL, HL, 0.71, L.SLAB_T, L.SLAB_W, 0);
        const carG = new THREE.Group();
        carG.add(railG, car);
        Z.tagEquipment(carG, 'hsm_slab_carrier');
        root.add(carG);
        /** away: 0=受渡し位置 1=建屋の外 */
        function setCarrier(away, has) {
            const k = Z.clamp01(away);
            car.position.set(Y.x + (x0 - 3.6 - Y.x) * k, 0, carZ);
            car.visible = k < 0.995;
            carSlab.mesh.visible = Boolean(has);
        }

        // ============================================================
        // 4. 装入テーブル・プッシャー
        // ============================================================
        const chargeTable = Z.addRollerTable(root, mats, { x0: Y.x - 3.41, x1: F.x + 3.41, y: T, z: L.CHARGE_Z, pitch: 0.62, id: 'hsm_charge_table' });
        const ps = new THREE.Group();
        [-1.45, 1.45].forEach(function (dx) {
            ps.add(box(0.44, 0.62, 2.0, mats.frameBlue, F.x + dx, 0.62, -20.6), box(0.62, 0.32, 2.2, mats.darkSteel, F.x + dx, 0.16, -20.6));
            const m = Z.makeCoolingMotor(0.17, 0.42, mats.motorBody, mats.darkSteel);
            m.rotation.y = Math.PI / 2;
            m.position.set(F.x + dx * 0.6, 1.18, -20.9);
            ps.add(m);
        });
        ps.add(Z.makeXRoll(0.06, 2.6, mats.galvSteel, F.x, 1.18, -20.6, 16));
        Z.finishDetail(root, ps, 'hsm_pusher');
        const pusher = new THREE.Group();
        [-1.45, 1.45].forEach(function (dx) { pusher.add(box(0.20, 0.20, 3.4, mats.galvSteel, F.x + dx, T + 0.13, -1.75), box(0.9, 0.24, 0.14, mats.safetyYellow, F.x + dx, T + 0.13, -0.07)); });
        pusher.add(box(3.9, 0.14, 0.16, mats.safetyYellow, F.x, T + 0.13, -0.20));
        Z.finishDetail(root, pusher, 'hsm_pusher');
        /** z: 押し面の位置 */
        function setPusher(z) { pusher.position.z = z; }

        // ============================================================
        // 5. 加熱炉（炉体・支柱・側面の窓）
        // ============================================================
        const shell = new THREE.Group();
        const xa = F.x - F.half;
        const xb = F.x + F.half;
        const zl = F.z1 - F.z0;
        const zc = (F.z0 + F.z1) / 2;
        // 屋根は予熱帯・加熱帯・均熱帯で高さを変える
        const zones = [{ z0: F.z0, z1: F.z0 + 3.2, y: 2.35, name: '予熱帯' }, { z0: F.z0 + 3.2, z1: F.z0 + 6.4, y: F.roof, name: '第1加熱帯' }, { z0: F.z0 + 6.4, z1: F.z0 + 9.6, y: F.roof, name: '第2加熱帯' }, { z0: F.z0 + 9.6, z1: F.z1, y: 2.60, name: '均熱帯' }];
        shell.add(box(F.half * 2 + 0.3, 0.16, zl, mats.darkSteel, F.x, 0.08, zc));
        const inner = new THREE.Group();
        inner.add(box(F.half * 2 - 0.5, 0.06, zl - 0.5, mats.refractoryHot, F.x, 0.20, zc));
        // 上流側の側壁（炉内側はれんが）
        shell.add(box(0.12, F.roof + 0.45, zl, mats.furnaceShell, xa, (F.roof + 0.45) / 2 + 0.1, zc));
        inner.add(box(0.30, F.roof - 0.1, zl - 0.3, mats.refractoryHot, xa + 0.21, F.roof / 2 + 0.15, zc));
        zones.forEach(function (zn, i) {
            const d = zn.z1 - zn.z0;
            const m = (zn.z0 + zn.z1) / 2;
            shell.add(box(F.half * 2, 0.12, d, mats.furnaceShell, F.x, zn.y + 0.42, m));
            inner.add(box(F.half * 2 - 0.3, 0.30, d, mats.refractoryHot, F.x, zn.y + 0.19, m));
            if (i && zones[i - 1].y !== zn.y) inner.add(box(F.half * 2 - 0.3, Math.abs(zones[i - 1].y - zn.y) + 0.25, 0.26, mats.refractoryHot, F.x, (zones[i - 1].y + zn.y) / 2 + 0.25, zn.z0));
            // 下流側：柱と耐熱窓（中を見せる）
            shell.add(box(0.05, zn.y - 0.55, d - 0.24, mats.furnaceGlass, xb, zn.y / 2 + 0.55, m), box(0.16, 0.62, d, mats.furnaceShell, xb, 0.40, m), box(0.16, 0.36, d, mats.furnaceShell, xb, zn.y + 0.30, m));
            shell.add(box(0.05, 0.34, 1.7, Z.makeSignMaterial([zn.name], '#31434f', '#ffffff', 1.7, 0.34), xb + 0.09, 0.42, m));
            [0.35, d - 0.35].forEach(function (k) { shell.add(box(0.05, 0.30, 0.05, mats.darkSteel, F.x, zn.y + 0.62, zn.z0 + k)); });
        });
        // 支柱・はり（炉体の外の骨組み）
        for (let i = 0; i <= 8; i++) {
            const z = F.z0 + zl / 8 * i;
            [xa - 0.16, xb + 0.14].forEach(function (x) { shell.add(box(0.16, F.roof + 0.95, 0.20, mats.furnaceFrame, x, (F.roof + 0.95) / 2, z)); });
            shell.add(box(F.half * 2 + 0.6, 0.24, 0.16, mats.furnaceFrame, F.x, F.roof + 0.92, z));
        }
        // 前後の壁（扉の上下を残す）
        [[F.z0, 2.35], [F.z1, 2.60]].forEach(function (w) {
            shell.add(box(F.half * 2, F.sill - 0.1, 0.30, mats.furnaceShell, F.x, F.sill / 2, w[0]), box(F.half * 2, w[1] - 1.52 + 0.4, 0.30, mats.furnaceShell, F.x, (w[1] + 1.52) / 2 + 0.2, w[0]));
            [-1, 1].forEach(function (s) { shell.add(box(0.55, 1.0, 0.30, mats.furnaceShell, F.x + s * (F.half - 0.27), 1.15, w[0])); });
        });
        Z.finishDetail(root, shell, 'hsm_furnace');
        shell.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });
        Z.finishDetail(root, inner, 'hsm_furnace');
        const deck = new THREE.Group();
        deck.add(box(1.0, 0.05, zl, mats.checkerPlate || mats.galvSteel, xa - 0.8, F.roof + 0.95, zc), Z.makeHandrail([xa - 1.25, F.roof + 0.97, F.z0], [xa - 1.25, F.roof + 0.97, F.z1], 1.05, mats.safetyYellow));
        const lad = Z.makeLadder(F.roof + 0.95, mats.safetyYellow, true);
        lad.position.set(xa - 0.8, 0, F.z1 + 0.22);
        deck.add(lad);
        for (let z = F.z0 + 0.4; z <= F.z1; z += 2.9) deck.add(box(0.12, F.roof + 0.9, 0.12, mats.structureSteel, xa - 1.2, (F.roof + 0.9) / 2, z));
        Z.finishDetail(root, deck, 'hsm_furnace');

        // --- バーナー・燃焼空気配管 ---
        const bn = new THREE.Group();
        const flames = new THREE.Group();
        for (let i = 0; i < 9; i++) {
            const z = F.z0 + 3.7 + i * 1.02;
            if (z > F.z1 - 0.5) break;
            [[xa, -1], [xb, 1]].forEach(function (s, k) {
                if (k && i % 2) return;                 // 下流側は窓をふさがない位置だけ
                const y = k ? 0.42 : (i % 2 ? 0.62 : 2.05);
                if (k) return;
                bn.add(Z.makeXRoll(0.17, 0.42, mats.frameBlue, s[0] + s[1] * 0.28, y, z, 24), Z.makeXRoll(0.22, 0.06, mats.galvSteel, s[0] + s[1] * 0.10, y, z, 24), box(0.20, 0.20, 0.20, mats.darkSteel, s[0] + s[1] * 0.56, y, z));
                bn.add(pipe([[s[0] + s[1] * 0.40, y + 0.14, z], [s[0] + s[1] * 0.40, 3.0, z]], 0.06, mats.airPipe), pipe([[s[0] + s[1] * 0.62, y, z], [s[0] + s[1] * 0.62, 2.72, z]], 0.035, mats.gasPipe));
                const f = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.5, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
                f.rotation.z = -Math.PI / 2;
                f.position.set(xa + 1.15, y, z);
                f.userData.noShadow = true;
                flames.add(f);
            });
        }
        bn.add(Z.makeCylinderBetween([xa - 0.40, 3.05, F.z0 + 3.2], [xa - 0.40, 3.05, F.z1], 0.20, mats.airPipe), Z.makeCylinderBetween([xa - 0.62, 2.72, F.z0 + 3.2], [xa - 0.62, 2.72, F.z1], 0.09, mats.gasPipe));
        Z.finishDetail(root, bn, 'hsm_burner');
        flames.children.forEach(function (f, i) { f.renderOrder = i; });
        Z.compactGroup(flames);
        Z.tagEquipment(flames, 'hsm_burner');
        flames.traverse(function (o) { if (o.isMesh) o.castShadow = false; });
        root.add(flames);

        // --- 固定スキッド・ウォーキングビーム ---
        const fixed = new THREE.Group();
        const beamG = new THREE.Group();
        const skid = function (g, x, zA, zB, base) {
            g.add(Z.makeCylinderBetween([x, T - 0.10, zA], [x, T - 0.10, zB], 0.075, mats.refractory, 14), box(0.05, 0.035, zB - zA, mats.hearthRollHot, x, T - 0.018, (zA + zB) / 2));
            for (let z = zA + 0.7; z < zB; z += 1.62) g.add(post(0.085, T - 0.12 - base, mats.refractory, x, (T - 0.12 + base) / 2, z, 14));
        };
        [-1.75, 0, 1.75].forEach(function (dx) { skid(fixed, F.x + dx, F.z0 + 0.35, F.z1 - 0.32, 0.2); });
        Z.finishDetail(root, fixed, 'hsm_walking_beam');
        [-0.86, 0.86].forEach(function (dx) { skid(beamG, F.x + dx, F.z0 + 0.55, F.z1 - 2.65, -1.05); });
        beamG.add(box(2.3, 0.24, zl - 3.9, mats.safetyOrange, F.x, -1.15, zc - 0.85));
        Z.finishDetail(root, beamG, 'hsm_walking_beam');
        const mech = new THREE.Group();
        [-3.6, 0, 2.6].forEach(function (dz) {
            [-0.95, 0.95].forEach(function (dx) { mech.add(Z.makeXRoll(0.19, 0.16, mats.galvSteel, F.x + dx, -1.47, zc + dz, 24), box(0.34, 0.16, 0.5, mats.darkSteel, F.x + dx, -1.64, zc + dz)); });
        });
        const act = Z.createActuator(mats, 0.13, 1.1, mats.frameBlue);
        mech.add(act.group);
        act.set([F.x, -1.35, F.z0 + 0.9], [F.x, -1.35, F.z0 + 2.4]);
        Z.finishDetail(root, mech, 'hsm_walking_beam');
        /** 上昇・前進（0〜1）。1=1ピッチ前進 */
        function setBeam(lift, adv) { beamG.position.set(0, -0.10 + 0.18 * Z.clamp01(lift), F.pitch * Z.clamp01(adv)); }

        // --- 扉 ---
        const doors = [[F.z0 - 0.20, 'c'], [F.z1 + 0.20, 'd']].map(function (d) {
            const g = new THREE.Group();
            const w = F.half * 2 - 1.0;
            g.add(box(w, 1.02, 0.16, mats.furnaceFrame, F.x, 1.10, d[0]), box(w - 0.1, 0.92, 0.10, mats.refractory, F.x, 1.10, d[0] - Math.sign(d[0] - zc) * 0.10));
            for (let x = -2.3; x <= 2.4; x += 0.92) g.add(box(0.07, 1.0, 0.06, mats.darkSteel, F.x + x, 1.10, d[0] + Math.sign(d[0] - zc) * 0.10));
            [-1.9, 1.9].forEach(function (x) { g.add(post(0.02, 1.5, mats.darkSteel, F.x + x, 2.3, d[0], 8)); });
            Z.finishDetail(root, g, 'hsm_furnace_door');
            const fr = new THREE.Group();
            [-1.9, 1.9].forEach(function (x) { fr.add(post(0.09, 0.9, mats.safetyOrange, F.x + x, 3.95, d[0], 20), box(0.16, 0.5, 0.22, mats.furnaceFrame, F.x + x, 3.40, d[0])); });
            Z.finishDetail(root, fr, 'hsm_furnace_door');
            return g;
        });
        function setDoor(i, open) { doors[i].position.y = Z.clamp01(open) * 1.12; }

        // --- 煙道・熱交換器・煙突 ---
        const st = new THREE.Group();
        const sx = xa - 3.1;
        st.add(box(1.7, 2.6, 1.9, mats.furnaceShell, sx, 1.5, F.z0 + 1.6), box(1.9, 0.2, 2.1, mats.darkSteel, sx, 0.10, F.z0 + 1.6));
        for (let i = 0; i < 6; i++) st.add(box(1.76, 0.05, 1.96, mats.furnaceFrame, sx, 0.6 + i * 0.4, F.z0 + 1.6));
        st.add(pipe([[xa, 1.3, F.z0 + 1.6], [sx + 0.85, 1.3, F.z0 + 1.6]], 0.42, mats.furnaceShell), pipe([[sx, 2.8, F.z0 + 1.6], [sx, 3.6, F.z0 + 1.6], [sx - 1.9, 3.6, F.z0 + 1.6]], 0.40, mats.furnaceShell));
        st.add(post(0.62, 15.6, mats.stackPaint, sx - 2.5, 7.8, F.z0 + 1.6, 30));
        [5, 10, 15.2].forEach(function (y) { st.add(post(0.66, 0.14, mats.safetyOrange, sx - 2.5, y, F.z0 + 1.6, 30)); });
        st.add(pipe([[sx, 1.2, F.z0 + 2.6], [sx, 1.2, F.z0 + 3.6], [xa - 0.40, 1.2, F.z0 + 3.6], [xa - 0.40, 3.0, F.z0 + 3.6]], 0.18, mats.airPipe));
        const fan = Z.makePumpSet(1.2, mats, mats.frameBlue);
        fan.position.set(sx - 0.2, 0, F.z0 + 4.4);
        st.add(fan);
        Z.finishDetail(root, st, 'hsm_recuperator');

        // ============================================================
        // 6. 抽出機・炉内スラブ
        // ============================================================
        const er = new THREE.Group();
        [-1.6, 1.6].forEach(function (dx) { er.add(box(0.10, 0.09, 9.4, mats.galvSteel, F.x + dx, 0.05, 6.4), box(0.24, 0.02, 9.4, mats.darkSteel, F.x + dx, 0.012, 6.4)); });
        [-1.6, 1.6].forEach(function (dx) { er.add(box(0.22, 0.42, 0.22, mats.hazardStripe, F.x + dx, 0.21, 11.2)); });
        Z.finishDetail(root, er, 'hsm_extractor');
        const ex = new THREE.Group();
        const exF = new THREE.Group();
        exF.add(box(3.9, 0.34, 1.8, mats.safetyOrange, 0, 0.42, 1.0), box(2.0, 1.0, 1.1, mats.frameBlue, 0, 1.05, 1.30), Z.makeControlBox(1.0, 0.8, 0.5, mats, 1.35, 0.98, 1.55));
        [-1.6, 1.6].forEach(function (x) { [0.4, 1.6].forEach(function (z) { exF.add(Z.makeXRoll(0.18, 0.12, mats.galvSteel, x, 0.27, z, 24)); }); });
        const em = Z.makeCoolingMotor(0.20, 0.5, mats.motorBody, mats.darkSteel);
        em.rotation.y = Math.PI / 2;
        em.position.set(-1.35, 0.85, 1.4);
        exF.add(em);
        Z.compactGroup(exF);
        ex.add(exF);
        const arms = new THREE.Group();
        [-1.24, 1.24].forEach(function (x) { arms.add(box(0.20, 0.18, 6.4, mats.furnaceFrame, x, T - 0.115, -3.2), box(0.22, 0.30, 0.8, mats.darkSteel, x, T - 0.10, 0.35)); });
        Z.compactGroup(arms);
        ex.add(arms);
        ex.position.x = F.x;
        Z.tagEquipment(ex, 'hsm_extractor');
        root.add(ex);
        /** tipZ: 腕先端のZ、lift: 腕の持上げ量(m) */
        function setExtractor(tipZ, lift) { ex.position.z = tipZ + 6.4; arms.position.y = lift; }

        const slabs = [];
        for (let i = 0; i < F.n; i++) {
            const s = Z.createHotBar(600, 1.35);
            Z.tagEquipment(s.mesh, 'hsm_slab');
            root.add(s.mesh);
            slabs.push(s);
        }
        /** 炉内の位置 z での表面温度 */
        function tempAt(z) {
            const k = Z.clamp01((z - F.firstZ) / (F.pitch * (F.n - 1)));
            return 60 + 1180 * (1 - Math.pow(1 - k, 2.0));
        }
        /** q: { x（省略時は炉中心）, z, lift, temp（省略時は炉内位置から） }。null で非表示 */
        function setFurnaceSlab(i, q) {
            if (!q) { slabs[i].hide(); return; }
            const x = q.x === undefined ? F.x : q.x;
            slabs[i].set(x - HL, x + HL, T + (q.lift || 0), L.SLAB_T, L.SLAB_W, q.z);
            slabs[i].setTemp(q.temp === undefined ? tempAt(q.z) : q.temp);
        }

        return {
            chargeTable: chargeTable, pileSlab: pileSlab, pileTopY: topY, setCrane: setCrane, setCarrier: setCarrier, carrierPos: [Y.x, 0.71, carZ],
            setPusher: setPusher, setBeam: setBeam, setDoor: setDoor, setExtractor: setExtractor, setFurnaceSlab: setFurnaceSlab, tempAt: tempAt, flames: flames
        };
    }

    global.ZRM.buildHsmFurnace = buildHsmFurnace;
})(window);
