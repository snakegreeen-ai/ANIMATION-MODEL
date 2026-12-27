/**
 * V11 製銑・製鋼：高炉ビルダー（約1/3縮尺）
 * 炉体は正面を切り欠き、鉱石とコークスの層・融着帯・羽口・湯だまりを見せる。
 * 原料庫・スキップ・炉頂装置・熱風炉・ガス清浄・出銑場・溶銑台車を含む
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const CUT = 0.78;               // 切欠きの角度の半分

    /** 鉱石とコークスの層の絵（上下がつながる） */
    function layerTexture() {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#8a4a34';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#2e2f31';
        g.fillRect(0, 0, 128, 58);
        let s = 7;
        const rnd = function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
        for (let i = 0; i < 620; i++) {
            const x = rnd() * 128;
            const y = rnd() * 128;
            const coke = y < 58;
            g.fillStyle = coke ? ['#3f4144', '#1f2022', '#56585b'][Math.floor(rnd() * 3)] : ['#a55f45', '#6d3524', '#b8755a'][Math.floor(rnd() * 3)];
            g.beginPath();
            g.arc(x, y, coke ? 2.6 + rnd() * 2 : 1.4 + rnd() * 1.4, 0, Math.PI * 2);
            g.fill();
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.encoding = THREE.sRGBEncoding;
        return t;
    }

    /** 切欠きの両側の切断面に、輪郭 pts（[r, y]）の面を張る。eps は手前への浮かせ量 */
    function capPair(parent, pts, mat, eps) {
        const s = new THREE.Shape();
        pts.forEach(function (p, i) { if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); });
        s.closePath();
        [1, -1].forEach(function (k) {
            const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
            m.rotation.y = k * CUT - Math.PI / 2;
            m.position.set(-k * Math.cos(CUT) * eps, 0, Math.sin(CUT) * eps);
            parent.add(m);
        });
    }

    function buildSteelBlastFurnace(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.STEEL_LAYOUT;
        const F = L.BF;
        const box = Z.makeBox;
        const clamp01 = Z.clamp01;
        const at = function (g) { g.position.set(F.x, 0, F.z); return g; };
        const ring = function (r, tube, mat, y, gap) {
            const arc = Math.PI * 2 - gap * 2;
            const geo = new THREE.TorusGeometry(r, tube, 12, 60, arc);
            geo.rotateZ(Math.PI / 2 + gap);
            geo.rotateX(Math.PI / 2);
            const m = new THREE.Mesh(geo, mat);
            m.position.y = y;
            m.castShadow = true;
            return m;
        };
        const polar = function (r, phi, y) { return [r * Math.sin(phi), y, r * Math.cos(phi)]; };

        // ============================================================
        // 1. 炉体・炉内
        // ============================================================
        const s = F.shell;
        const R = F.r;
        const inner = [[R.hearth, F.hearthY], [R.hearth, F.tuyereY], [R.belly, F.bellY], [R.belly, F.bellyY], [R.throat, 11.6], [R.throat, F.topY]];
        const outer = inner.map(function (p) { return [p[0] + s, p[1]]; });
        outer[0][1] = 1.10;
        const sh = at(new THREE.Group());
        sh.add(Z.makeRevolved(Z.shellProfile(outer, 0.06), mats.furnacePaint, CUT, mats.vesselShell, 56));
        for (let i = 0; i < 6; i++) { const y = 6.8 + i * 0.8; const r = R.belly + s - (y - F.bellyY) / (11.6 - F.bellyY) * (R.belly - R.throat); sh.add(ring(r + 0.03, 0.045, mats.waterPipe, y, CUT + 0.03)); }
        [2.3, 3.3, 5.0].forEach(function (y) { sh.add(ring(y < 4 ? R.hearth + s + 0.03 : R.belly + s - 0.05, 0.05, mats.waterPipe, y, CUT + 0.03)); });
        Z.finishDetail(root, sh, 'steel_bf_shell');
        const li = at(new THREE.Group());
        const lin = outer.map(function (p) { return [p[0] - 0.06, p[1]]; });
        li.add(Z.makeRevolved(Z.shellProfile(lin, s - 0.06), mats.liningBrick, CUT, mats.liningCut, 56));
        li.add(Z.makeRevolved([[0, 1.10], [R.hearth, 1.10], [R.hearth, F.hearthY], [0, F.hearthY]], mats.liningCut, 0, null, 40));
        Z.finishDetail(root, li, 'steel_bf_lining');
        const base = at(new THREE.Group());
        base.add(Z.makePost(2.3, 1.1, mats.concreteMat, 0, 0.55, 0, 40));
        Z.finishDetail(root, base, 'steel_bf_shell');

        const tex = layerTexture();
        const PITCH = 1.12;
        tex.repeat.set(1, 1 / PITCH);
        const burden = at(new THREE.Group());
        const lm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
        const e = 0.012;
        capPair(burden, [[0, 6.1], [0.55, 5.9], [1.25, 5.05], [R.belly - e, 5.45], [R.belly - e, F.bellyY], [R.throat + 0.05, 11.2], [0, 10.75]], lm, 0.002);
        const topCone = Z.makeRevolved([[0, 10.75], [R.throat + 0.04, 11.2], [R.throat + 0.04, 11.14], [0, 10.69]], mats.ore, CUT, mats.ore, 40);
        burden.add(topCone);
        Z.tagEquipment(burden, 'steel_bf_burden');
        burden.traverse(function (o) { if (o.isMesh) o.userData.noShadow = true; });
        root.add(burden);
        // 融着帯（鉱石がやわらかくなり溶け落ちる帯）と、炉芯のコークス
        const melt = at(new THREE.Group());
        const mm = Z.makeHotMaterial(1230);
        mm.side = THREE.DoubleSide;
        capPair(melt, [[0, 6.95], [0.30, 6.80], [0.95, 5.55], [R.belly - e, 5.35], [R.belly - e, 5.05], [0.95, 4.95], [0.30, 6.0], [0, 6.25]], mm, 0.010);
        const dead = Z.makeHotMaterial(980);
        dead.side = THREE.DoubleSide;
        dead.map = dead.emissiveMap = mats.coke.map || tex;
        dead.needsUpdate = true;
        capPair(melt, [[0, 3.12], [R.hearth - e, 3.12], [R.hearth - e, F.tuyereY], [R.belly - 0.16, 5.10], [0.95, 5.05], [0.30, 6.1], [0, 6.30]], dead, 0.004);
        melt.traverse(function (o) { if (o.isMesh) { o.userData.selfLit = true; o.userData.noShadow = true; } });
        Z.tagEquipment(melt, 'steel_bf_burden');
        root.add(melt);
        // 滴り落ちる溶銑
        const drip = Z.createPlume({ n: 18, rise: 0.05, fall: 2.4, spread: 1.5, size0: 0.16, size1: 0.09, life: 1.3, color: 0xffa040, glow: true, opacity: 0.95 });
        drip.group.position.set(F.x, 5.0, F.z + 0.5);
        root.add(drip.group);
        // 湯だまり（溶銑の上に溶融スラグが浮く）
        const hi = [[0, F.hearthY + 0.005], [R.hearth - 0.01, F.hearthY + 0.005], [R.hearth - 0.01, F.tuyereY]];
        const iron = Z.createBath(hi, mats.moltenIron, 0.50);
        const slag = Z.createBath(hi, mats.moltenSlag, 0.48);
        [iron, slag].forEach(function (b) { b.mesh.position.set(F.x, 0, F.z); b.mesh.userData.selfLit = true; Z.tagEquipment(b.mesh, 'steel_bf_hearth'); root.add(b.mesh); });

        // 羽口・環状管
        const ty = at(new THREE.Group());
        ty.add(ring(3.0, 0.26, mats.airPipe, 5.05, CUT + 0.16));
        ty.add(Z.buildTuyereStocks(mats, { n: 18, gap: CUT + 0.22, rMain: 3.0, yMain: 5.05, rNeck: 2.70, yTuyere: F.tuyereY, rShell: R.hearth + s, rInner: R.hearth }));
        // 炉体と羽口を冷やす水の環状管（送り・戻り）
        [[2.44, 4.80, mats.coolGreen], [2.44, 4.68, mats.coolGreen], [2.42, 4.56, mats.waterPipe], [2.46, 4.92, mats.galvSteel]].forEach(function (p) { ty.add(ring(p[0], 0.040, p[2], p[1], CUT + 0.16)); });
        Z.finishDetail(root, ty, 'steel_bf_tuyere');
        const race = [CUT + 0.10, -CUT - 0.10, CUT + 0.6, -CUT - 0.6].map(function (phi, i) {
            const p = Z.createPlume({ n: 6, rise: 0.75, spread: 0.35, size0: 0.55, size1: 0.35, life: 0.55, color: 0xffd08a, glow: true, opacity: 0.9, dir: [-Math.sin(phi), 0.25, -Math.cos(phi)] });
            p.group.position.set(F.x + (R.hearth - 0.1) * Math.sin(phi), F.tuyereY - 0.08, F.z + (R.hearth - 0.1) * Math.cos(phi) + (i < 2 ? 0.14 : 0));
            root.add(p.group);
            return p;
        });

        // ============================================================
        // 2. 炉頂・足場・ガス配管
        // ============================================================
        const tp = at(new THREE.Group());
        tp.add(Z.makeRevolved([[0, 12.6], [1.52, 12.6], [1.52, 12.75], [0.62, 13.35], [0, 13.35]], mats.furnacePaint, 0, null, 40));
        [-0.72, 0.72].forEach(function (x) { tp.add(Z.makeRevolved([[0.16, 13.45], [0.62, 14.1], [0.62, 15.1], [0.42, 15.45], [0, 15.45]], mats.safetyOrange, 0, null, 26).translateX(x), Z.makePost(0.15, 0.5, mats.darkSteel, x * 0.6, 13.45, 0, 18)); });
        tp.add(Z.makeRevolved([[0.35, 15.55], [0.85, 16.1], [0.80, 16.1], [0.30, 15.55]], mats.plantSteel, 0, null, 26), box(2.6, 0.14, 1.5, mats.galvSteel, 0, 15.5, 0));
        Z.finishDetail(root, tp, 'steel_bf_top');
        const chute = new THREE.Group();
        const cc = new THREE.Group();
        cc.add(box(0.34, 0.95, 0.10, mats.castIron, 0, -0.48, 0.16), box(0.06, 0.95, 0.26, mats.castIron, -0.17, -0.48, 0.05), box(0.06, 0.95, 0.26, mats.castIron, 0.17, -0.48, 0.05));
        Z.compactGroup(cc);
        cc.rotation.x = -0.62;
        chute.add(cc);
        chute.position.set(F.x, 12.55, F.z);
        Z.tagEquipment(chute, 'steel_bf_top');
        root.add(chute);
        const feed = Z.createPlume({ n: 16, rise: 0.75, fall: 1.0, spread: 0.35, size0: 0.22, size1: 0.26, life: 0.55, color: 0x5a3c2e, opacity: 1.0, dir: [0, 0, 1] });
        feed.group.position.set(0, -0.8, 0.5);
        chute.add(feed.group);

        const pf = at(new THREE.Group());
        [[7.4, 2.95], [9.9, 2.6], [12.45, 2.1]].forEach(function (p) {
            const ri = p[1] - 1.0;
            pf.add(Z.makeRevolved([[ri, p[0]], [p[1], p[0]], [p[1], p[0] + 0.07], [ri, p[0] + 0.07]], mats.galvSteel, CUT + 0.12, mats.galvSteel, 44));
            [0.5, 1.0].forEach(function (h) { pf.add(ring(p[1] - 0.05, 0.022, mats.safetyYellow, p[0] + h, CUT + 0.14)); });
            for (let i = 0; i <= 10; i++) { const q = polar(p[1] - 0.05, CUT + 0.14 + (Math.PI * 2 - (CUT + 0.14) * 2) * i / 10, p[0] + 0.52); pf.add(Z.makePost(0.022, 1.0, mats.safetyYellow, q[0], q[1], q[2], 8)); }
        });
        [[-3.3, -3.1], [3.3, -3.1], [-3.3, 3.1], [3.3, 3.1]].forEach(function (p) {
            const back = p[1] < 0;
            pf.add(box(0.36, back ? 15.6 : 12.4, 0.36, mats.plantSteel, p[0], back ? 7.8 : 6.2, p[1]));
        });
        [7.3, 12.3].forEach(function (y) { [-3.1, 3.1].forEach(function (z) { if (z < 0 || y > 9) pf.add(box(6.9, 0.26, 0.22, mats.plantSteel, 0, y, z)); }); [-3.3, 3.3].forEach(function (x) { pf.add(box(0.22, 0.26, 6.4, mats.plantSteel, x, x < 0 && y > 9 ? 9.3 : y, 0)); }); });
        const ld = Z.makeLadder(10.0, mats.safetyYellow, true);
        ld.position.set(-2.9, 2.4, -3.35);
        pf.add(ld);
        Z.finishDetail(root, pf, 'steel_bf_platform');

        const up = new THREE.Group();
        const dcx = F.x + 8.0;
        const dcz = -9.2;
        [-1, 1].forEach(function (k) { up.add(Z.makePipeRun([[F.x + k * 1.0, 12.9, F.z - 0.7], [F.x + k * 1.6, 14.2, F.z - 1.6], [F.x + k * 1.6, 17.0, F.z - 1.6], [F.x, 18.2, F.z - 1.8]], 0.30, mats.gasPipe)); });
        up.add(Z.makePipeRun([[F.x, 18.2, F.z - 1.8], [F.x + 1.0, 18.2, F.z - 2.4], [dcx, 10.6, dcz], [dcx, 9.4, dcz]], 0.42, mats.gasPipe), Z.makePost(0.24, 0.8, mats.safetyOrange, F.x, 18.8, F.z - 1.8, 20));
        const dc = Z.makeRevolved([[0.16, 2.4], [1.45, 4.6], [1.45, 8.2], [0.5, 9.5], [0, 9.5]], mats.vesselShell, 0, null, 34);
        dc.position.set(dcx, 0, dcz);
        up.add(dc);
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; up.add(box(0.22, 4.9, 0.22, mats.plantSteel, dcx + Math.cos(a) * 1.35, 2.45, dcz + Math.sin(a) * 1.35)); }
        const sc = Z.makeVerticalTank(0.95, 6.6, mats.frameTeal, mats);
        sc.position.set(dcx + 4.0, 0.4, dcz);
        up.add(sc, Z.makePipeRun([[dcx + 1.3, 7.6, dcz], [dcx + 2.4, 7.6, dcz], [dcx + 2.4, 8.4, dcz], [dcx + 4.0, 8.4, dcz], [dcx + 4.0, 7.2, dcz]], 0.32, mats.gasPipe), box(2.2, 0.4, 2.2, mats.concreteMat, dcx + 4.0, 0.2, dcz));
        Z.finishDetail(root, up, 'steel_gas_cleaning');

        // ============================================================
        // 3. 原料庫・スキップ
        // ============================================================
        const K = L.SKIP;
        const st = new THREE.Group();
        const bx = K.x0 - 2.6;
        for (let i = 0; i < 4; i++) {
            const z = -5.6 + i * 2.35;
            st.add(Z.makePlate([[-1.35, 2.7], [1.35, 2.7], [1.35, 1.1], [0.42, 0], [-0.42, 0], [-1.35, 1.1]], 2.2, mats.plantSteel, bx, 3.6, z), box(2.4, 0.16, 1.95, i % 2 ? mats.ore : mats.coke, bx, 6.24, z), box(0.7, 0.35, 0.8, mats.frameBlue, bx, 3.42, z));
        }
        [-1.45, 1.45].forEach(function (x) { [-6.9, -3.25, 0.45, 2.75].forEach(function (z) { st.add(box(0.26, 5.0, 0.26, mats.plantSteel, bx + x, 2.5, z)); }); });
        // 秤量ベルトとシュート
        st.add(box(0.85, 0.12, 8.6, mats.rubberBelt, bx, 2.55, -1.9), box(1.05, 0.2, 8.6, mats.frameBlue, bx, 2.42, -1.9), Z.makeCylinderBetween([bx + 0.3, 2.3, K.z], [K.x0 - 0.7, 0.7, K.z], 0.28, mats.darkSteel));
        Z.finishDetail(root, st, 'steel_stockhouse');
        const sb = new THREE.Group();
        const dir = new THREE.Vector3(K.x1 - K.x0, K.y1 - K.y0, 0).normalize();
        const nrm = [-dir.y, dir.x];
        const off = function (d, z) { return [[K.x0 - dir.x * 1.2 - nrm[0] * d, K.y0 - dir.y * 1.2 - nrm[1] * d, K.z + z], [K.x1 + dir.x * 1.2 - nrm[0] * d, K.y1 + dir.y * 1.2 - nrm[1] * d, K.z + z]]; };
        [-1.12, -0.12, 0.12, 1.12].forEach(function (z) { const p = off(0.53, z); sb.add(Z.makeCylinderBetween(p[0], p[1], 0.05, mats.galvSteel)); });
        [-1.25, 1.25].forEach(function (z) { [0.6, 1.5].forEach(function (d) { const p = off(d, z); sb.add(Z.makeCylinderBetween(p[0], p[1], 0.09, mats.plantSteel)); }); });
        for (let i = 0; i <= 14; i++) {
            const k = i / 14;
            const x = K.x0 + (K.x1 - K.x0) * k;
            const y = K.y0 + (K.y1 - K.y0) * k;
            if (y < 0.4) continue;
            [-1.25, 1.25].forEach(function (z) { sb.add(Z.makeCylinderBetween([x - nrm[0] * 0.6, y - nrm[1] * 0.6, K.z + z], [x - nrm[0] * 1.5 + dir.x * (i % 2 ? 0.6 : -0.6), y - nrm[1] * 1.5 + dir.y * (i % 2 ? 0.6 : -0.6), K.z + z], 0.05, mats.plantSteel)); });
            sb.add(Z.makeCylinderBetween([x - nrm[0] * 1.5, y - nrm[1] * 1.5, K.z - 1.25], [x - nrm[0] * 1.5, y - nrm[1] * 1.5, K.z + 1.25], 0.05, mats.plantSteel));
        }
        [-1, 1].forEach(function (z) { sb.add(box(0.30, 9.0, 0.30, mats.plantSteel, K.x0 + 6.2, 4.5, K.z + z * 1.25)); });
        // 頂部のシーブと巻上機
        [-0.62, 0.62].forEach(function (z) { sb.add(Z.makeZRoll(0.42, 0.12, mats.castIron, K.x1 + 1.3, K.y1 + 1.9, K.z + z, 28)); });
        sb.add(box(0.2, 1.8, 1.6, mats.plantSteel, K.x1 + 1.3, K.y1 + 1.0, K.z));
        Z.finishDetail(root, sb, 'steel_skip_bridge');
        const hoist = new THREE.Group();
        hoist.add(box(3.4, 0.3, 3.0, mats.concreteMat, K.x0 + 4.4, 0.15, K.z - 6.0), Z.makeXRoll(0.55, 1.5, mats.castIron, K.x0 + 4.0, 1.0, K.z - 6.0, 34), Z.makeXRoll(0.68, 0.08, mats.safetyOrange, K.x0 + 3.2, 1.0, K.z - 6.0, 34), Z.makeXRoll(0.68, 0.08, mats.safetyOrange, K.x0 + 4.8, 1.0, K.z - 6.0, 34), box(0.6, 0.9, 0.9, mats.frameTeal, K.x0 + 5.3, 0.75, K.z - 6.0));
        Z.finishDetail(root, hoist, 'steel_skip_bridge');
        const pitG = new THREE.Group();
        pitG.add(box(3.6, 0.2, 3.4, mats.concreteMat, K.x0, -2.4, K.z));
        Z.finishDetail(root, pitG, 'steel_skip_bridge');

        const slope = Math.atan2(K.y1 - K.y0, K.x1 - K.x0);
        const skips = [-0.62, 0.62].map(function (dz, i) {
            const g = new THREE.Group();
            const b = new THREE.Group();
            b.add(box(1.35, 0.07, 0.86, mats.vesselRed, 0, -0.30, 0), box(0.07, 0.72, 0.86, mats.vesselRed, -0.66, 0.02, 0));
            [-0.42, 0.42].forEach(function (z) { b.add(box(1.35, 0.72, 0.06, mats.vesselRed, 0, 0.02, z), Z.makeZRoll(0.12, 0.09, mats.galvSteel, -0.45, -0.36, z * 1.18, 18), Z.makeZRoll(0.12, 0.09, mats.galvSteel, 0.45, -0.36, z * 1.18, 18)); });
            Z.compactGroup(b);
            g.add(b);
            const ld2 = box(1.18, 0.34, 0.74, i ? mats.ore : mats.coke, -0.02, 0.10, 0);
            g.add(ld2);
            Z.tagEquipment(g, 'steel_skip');
            root.add(g);
            const rope = Z.makeCylinderBetween([0, 0, 0], [0, 1, 0], 0.018, mats.darkSteel);
            rope.userData.noCull = true;
            const rg = new THREE.Group();
            rg.add(rope);
            Z.tagEquipment(rg, 'steel_skip');
            root.add(rg);
            return { g: g, load: ld2, z: K.z + dz, rg: rg };
        });
        const ropeTop = [K.x1 + 0.95, K.y1 + 1.75];
        function setSkip(i, k, loaded) {
            const u = skips[i];
            const q = clamp01(k);
            const x = K.x0 + (K.x1 - K.x0) * q;
            const y = K.y0 + (K.y1 - K.y0) * q;
            u.g.position.set(x, y, u.z);
            u.g.rotation.z = slope - 0.95 * clamp01((q - 0.93) / 0.07);       // 上端で前へ傾けて空ける
            u.load.visible = Boolean(loaded);
            const dx = ropeTop[0] - x;
            const dy = ropeTop[1] - y;
            u.rg.position.set(x, y, u.z);
            u.rg.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
            u.rg.scale.y = Math.max(0.05, Math.hypot(dx, dy));
        }

        // ============================================================
        // 4. 熱風炉・送風
        // ============================================================
        const checker = mats.liningHot;
        L.STOVES.x.forEach(function (x, i) {
            const r = L.STOVES.r;
            const h = L.STOVES.h;
            const g = new THREE.Group();
            const prof = [[r, 0.5], [r, h - 1.1]];
            for (let k = 1; k <= 6; k++) prof.push([r * Math.cos(k / 6 * 1.5) + 0.001, h - 1.1 + Math.sin(k / 6 * 1.5) * 1.1]);
            g.add(Z.makeRevolved(Z.shellProfile(prof, 0.05), mats.stackPaint, 0.62, mats.vesselShell, 44), Z.makeRevolved(Z.shellProfile(prof.slice(0, 2).map(function (p) { return [p[0] - 0.05, p[1]]; }), 0.16), mats.liningBrick, 0.62, mats.liningCut, 44));
            g.add(Z.makePost(r + 0.25, 0.5, mats.concreteMat, 0, 0.25, 0, 36));
            // 格子れんが（熱をためる）と燃焼室
            const ck = box(1.05, h - 2.6, 0.9, i === 0 ? checker : mats.liningBrick, 0.24, (h - 1.6) / 2 + 0.55, -0.15);
            g.add(ck, box(0.10, h - 1.8, 1.5, mats.liningCut, -0.38, (h - 1.8) / 2 + 0.5, -0.15));
            for (let j = 0; j < 15; j++) g.add(box(1.06, 0.03, 0.02, mats.darkSteel, 0.24, 0.9 + j * 0.44, 0.31));
            for (let j = 0; j < 5; j++) g.add(box(0.03, h - 2.7, 0.02, mats.darkSteel, -0.18 + j * 0.21, (h - 1.6) / 2 + 0.55, 0.312));
            // 弁と管
            g.add(Z.makeCylinderBetween([-0.5, 2.0, -r], [-0.5, 2.0, -r - 1.1], 0.22, mats.gasPipe), Z.makeZRoll(0.34, 0.16, mats.safetyOrange, -0.5, 2.0, -r - 0.55, 24), Z.makeCylinderBetween([0, 4.6, r * 0.82], [0, 4.6, r + 1.0], 0.20, mats.airPipe), Z.makeZRoll(0.33, 0.18, mats.frameBlue, 0, 4.6, r + 0.45, 24), box(0.22, 0.75, 0.22, mats.frameBlue, 0, 5.1, r + 0.45));
            [5.0, 7.7].forEach(function (y) { g.add(Z.makeRevolved([[r, y], [r + 0.7, y], [r + 0.7, y + 0.06], [r, y + 0.06]], mats.galvSteel, 0.95, mats.galvSteel, 36), ring(r + 0.66, 0.02, mats.safetyYellow, y + 0.95, 0.97), ring(r + 0.66, 0.014, mats.safetyYellow, y + 0.50, 0.97));
                // 手すりの支柱と、床を胴から支える持送り
                for (let k = 0; k <= 9; k++) { const a = 0.99 + (Math.PI * 2 - 1.98) * k / 9; const p = polar(r + 0.66, a, y + 0.48); const u = polar(r + 0.60, a, y); const w = polar(r, a, y - 0.55); g.add(Z.makePost(0.018, 0.96, mats.safetyYellow, p[0], p[1], p[2], 8), Z.makeCylinderBetween(w, u, 0.028, mats.galvSteel, 8)); } });
            g.position.set(x, 0, L.STOVES.z);
            Z.finishDetail(root, g, 'steel_hot_stove');
        });
        const hb = new THREE.Group();
        const hz = L.STOVES.z + L.STOVES.r + 1.1;
        hb.add(Z.makePipeRun([[L.STOVES.x[0] - 0.4, 4.6, hz], [F.x - 4.6, 4.6, hz], [F.x - 4.6, 5.05, F.z - 2.4], [F.x - 2.4, 5.05, F.z - 1.8]], 0.30, mats.airPipe));
        [-50.3, -46.9, -42.0].forEach(function (x) { hb.add(box(0.20, 4.3, 0.20, mats.plantSteel, x, 2.15, hz), box(0.9, 0.12, 0.5, mats.plantSteel, x, 4.26, hz)); });
        Z.finishDetail(root, hb, 'steel_hot_blast_main');
        const bl = new THREE.Group();
        const bzx = L.STOVES.x[2] + 5.0;
        const bm = Z.makeCoolingMotor(0.55, 1.5, mats.motorBody, mats.darkSteel);
        bm.position.set(bzx, 1.15, -12.0);
        bl.add(box(3.0, 0.4, 5.4, mats.concreteMat, bzx, 0.2, -11.4), bm, Z.makeZRoll(0.95, 0.9, mats.frameBlue, bzx, 1.35, -10.2, 34), Z.makePipeRun([[bzx, 2.1, -10.2], [bzx, 3.0, -10.2], [bzx, 3.0, -12.4], [L.STOVES.x[0] - 0.5, 3.0, -12.4], [L.STOVES.x[0] - 0.5, 2.0, -11.9]], 0.24, mats.airPipe));
        Z.finishDetail(root, bl, 'steel_blower');

        // ============================================================
        // 5. 出銑場（桶・出銑機・閉塞機・集じんフード）
        // ============================================================
        const cy = F.castY;
        const ch = new THREE.Group();
        const slabP = function (x0, x1, z0, z1) { ch.add(box(x1 - x0, 0.28, z1 - z0, mats.concreteMat, (x0 + x1) / 2, cy - 0.14, (z0 + z1) / 2), box(x1 - x0 - 0.06, 0.03, z1 - z0 - 0.06, mats.castSand, (x0 + x1) / 2, cy + 0.005, (z0 + z1) / 2)); };
        slabP(F.x - 4.4, F.x - 2.3, -6.4, 2.2);
        slabP(F.x - 2.3, F.x + 2.3, -6.4, F.z - 2.3);
        slabP(F.x - 2.3, F.x + 2.3, F.z + 2.3, 2.2);
        slabP(F.x + 2.3, F.x + 9.2, -6.4, 2.2);
        [F.x - 4.1, F.x + 3.4, F.x + 8.9].forEach(function (x) { [-6.1, 1.9].forEach(function (z) { ch.add(box(0.42, cy - 0.28, 0.42, mats.concreteMat, x, (cy - 0.28) / 2, z)); }); });
        ch.add(Z.makeHandrail([F.x - 4.3, cy, 2.12], [F.x + 1.9, cy, 2.12], 1.0, mats.safetyYellow), Z.makeHandrail([F.x + 8.0, cy, 2.12], [F.x + 9.1, cy, 2.12], 1.0, mats.safetyYellow), Z.makeHandrail([F.x + 9.1, cy, -6.3], [F.x + 9.1, cy, 2.1], 1.0, mats.safetyYellow));
        const stp = Z.makeLadder(cy + 0.2, mats.safetyYellow, false);
        stp.position.set(F.x - 4.45, 0, 0.5);
        stp.rotation.y = -Math.PI / 2;
        ch.add(stp);
        Z.finishDetail(root, ch, 'steel_casthouse');

        const IX = L.TORPEDO_BF_X;
        const TX = F.x + R.hearth + s;              // 出銑口
        const SX = F.x + 3.05;                      // スラグ桶の分かれ目
        const rn = new THREE.Group();
        const trough = function (x0, x1, z0, z1, w, mat) {
            const alongX = x1 - x0 > z1 - z0;
            const lx = x1 - x0;
            const lz = z1 - z0;
            const mx = (x0 + x1) / 2;
            const mz = (z0 + z1) / 2;
            if (alongX) [-1, 1].forEach(function (k) { rn.add(box(lx, 0.30, 0.17, mat, mx, cy + 0.15, mz + k * (w / 2 + 0.085))); });
            else [-1, 1].forEach(function (k) { rn.add(box(0.17, 0.30, lz, mat, mx + k * (w / 2 + 0.085), cy + 0.15, mz)); });
            rn.add(box(alongX ? lx : w, 0.10, alongX ? w : lz, mats.liningCut, mx, cy + 0.06, mz));
        };
        trough(TX + 0.05, IX - 0.17, F.z - 0.17, F.z + 0.17, 0.34, mats.castIron);
        trough(IX - 0.17, IX + 0.17, F.z - 0.34, 2.72, 0.34, mats.castIron);
        trough(SX - 0.14, SX + 0.14, F.z + 0.35, 2.78, 0.28, mats.castIron);
        rn.add(box(0.12, 0.5, 0.5, mats.liningCut, SX + 0.45, cy + 0.36, F.z));       // スキンマー（スラグをせき止める堰）
        // 樋の両脇に盛った砂（こぼれた湯を止める土手）
        const bank = function (x0, x1, z, side) { const p = Z.makePlate([[0, 0], [0.55, 0], [0.10, 0.26], [0, 0.26]], x1 - x0, mats.sand, 0, 0, 0); p.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; p.position.set((x0 + x1) / 2, cy + 0.02, z); rn.add(p); };
        bank(TX + 0.4, SX - 0.35, F.z + 0.35, 1);
        bank(SX + 0.7, IX - 0.45, F.z + 0.35, 1);
        bank(TX + 0.4, IX + 0.10, F.z - 0.35, -1);
        Z.finishDetail(root, rn, 'steel_iron_runner');
        const flowMat = function (t) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), Z.makeHotMaterial(t)); m.userData.selfLit = m.userData.noShadow = m.userData.noCull = true; Z.tagEquipment(m, 'steel_iron_runner'); root.add(m); return m; };
        const f1 = flowMat(1330);
        const f2 = flowMat(1310);
        const f3 = flowMat(1220);
        const tapS = Z.createStream(mats.moltenIron);
        const fallS = Z.createStream(mats.moltenIron);
        const slagS = Z.createStream(mats.moltenSlag);
        [tapS, fallS, slagS].forEach(function (q) { q.mesh.userData.selfLit = true; Z.tagEquipment(q.mesh, 'steel_iron_runner'); root.add(q.mesh); });
        const spark = Z.createPlume({ n: 20, rise: 1.5, fall: 0.9, spread: 1.0, size0: 0.10, size1: 0.05, life: 0.7, color: 0xffb050, glow: true, opacity: 1, dir: [0.8, 0.7, 0] });
        spark.group.position.set(TX + 0.2, F.tapY + 0.05, F.z);
        const fume = Z.createPlume({ n: 12, rise: 3.0, spread: 1.0, size0: 0.5, size1: 1.9, life: 2.6, color: 0xb9a48c, opacity: 0.32 });
        fume.group.position.set(IX, 2.6, 2.9);
        root.add(spark.group, fume.group);

        // 出銑機（穴あけ）と閉塞機（マッドガン）。どちらも柱を中心に旋回する
        const machine = function (px, pz, len, id, head) {
            const post = new THREE.Group();
            post.add(Z.makePost(0.34, 0.86, mats.heavyGrey, px, cy + 0.43, pz, 26), Z.makePost(0.42, 0.12, mats.darkSteel, px, cy + 0.07, pz, 26));
            Z.finishDetail(root, post, id);
            const g = new THREE.Group();
            const b = new THREE.Group();
            // 厚い腕・根元の大きな軸受・腕の上の油圧シリンダーとホース
            b.add(Z.makePlate([[-0.62, -0.20], [0.20, -0.24], [len, -0.13], [len, 0.13], [0.30, 0.30], [-0.62, 0.26]], 0.36, mats.heavyGrey, 0, 0, 0), Z.makePost(0.38, 0.62, mats.heavyGrey, 0, 0.02, 0, 28), Z.makePost(0.24, 0.72, mats.darkSteel, 0, 0.04, 0, 24));
            b.add(Z.makeCylinderBetween([0.30, 0.40, 0], [len * 0.62, 0.30, 0], 0.085, mats.darkSteel, 16), Z.makeCylinderBetween([len * 0.62, 0.30, 0], [len * 0.88, 0.22, 0], 0.045, mats.galvSteel, 14), box(0.12, 0.22, 0.16, mats.darkSteel, len * 0.88, 0.18, 0));
            [-0.07, 0.07].forEach(function (z) { b.add(Z.makeHose([[-0.40, 0.26, z], [0.10, 0.62, z * 1.6], [len * 0.45, 0.46, z * 1.4], [len * 0.70, 0.20, z * 2]], 0.022, mats.hoseRubber, 14)); });
            head(b, len);
            Z.compactGroup(b);
            g.add(b);
            g.position.set(px, cy + 1.15, pz);
            Z.tagEquipment(g, id);
            root.add(g);
            return g;
        };
        // 先端が出銑口の前へ来る旋回角
        const aim = function (px, pz) { return Math.atan2(-(F.z - pz), TX + 0.5 - px); };
        const tpx = F.x + 5.0;
        const tpz = F.z - 2.4;
        const mpz = F.z + 2.4;
        const reach = Math.hypot(TX + 0.5 - tpx, F.z - tpz);
        const tapM = machine(tpx, tpz, reach, 'steel_tap_machine', function (b, n) { b.add(box(0.16, 0.6, 0.16, mats.darkSteel, n, -0.30, 0), box(0.24, 0.20, 0.5, mats.safetyOrange, n, -0.55, 0)); });
        const mudM = machine(tpx, mpz, reach, 'steel_mud_gun', function (b, n) { b.add(box(0.18, 0.6, 0.18, mats.darkSteel, n, -0.30, 0), Z.makeXRoll(0.20, 0.9, mats.heavyGrey, n + 0.1, -0.55, 0, 24), Z.makeXRoll(0.215, 0.10, mats.safetyYellow, n + 0.42, -0.55, 0, 24), Z.makeXRoll(0.215, 0.08, mats.darkSteel, n - 0.28, -0.55, 0, 24)); });
        const REST = 2.2;               // 待機位置は炉から離れた側。炉の羽口に触れない向きへ回す
        const drill = new THREE.Group();
        drill.add(Z.makeXRoll(0.035, 1.9, mats.galvSteel, 0, 0, 0, 12), box(0.34, 0.24, 0.24, mats.safetyOrange, 0.8, 0, 0));
        Z.tagEquipment(drill, 'steel_tap_machine');
        root.add(drill);
        const gun = new THREE.Group();
        gun.add(Z.makeXRoll(0.09, 0.8, mats.castIron, 0, 0, 0, 20));
        Z.tagEquipment(gun, 'steel_mud_gun');
        root.add(gun);

        const hd = new THREE.Group();
        hd.add(Z.makePlate([[-1.1, 0], [1.1, 0], [0.4, 0.8], [-0.4, 0.8]], 1.3, mats.galvSteel, TX + 2.5, cy + 2.6, F.z), Z.makePipeRun([[TX + 2.5, cy + 3.3, F.z], [TX + 2.5, cy + 4.2, F.z], [TX + 2.5, cy + 4.2, -7.4], [F.x + 6.6, cy + 4.2, -7.4], [F.x + 6.6, 1.4, -7.4]], 0.28, mats.galvSteel), box(1.6, 1.6, 1.0, mats.stackPaint, F.x + 6.6, 0.8, -7.6));
        Z.finishDetail(root, hd, 'steel_casthouse_fume');

        // ============================================================
        // 6. 溶銑台車（トーピードカー）・軌道・スラグ鍋
        // ============================================================
        const rl = new THREE.Group();
        const zt = L.TRACK_Z;
        const xT0 = SX - 1.6;
        const xT1 = L.TORPEDO_BOF_X + 3.6;
        [-0.5, 0.5].forEach(function (d) { rl.add(box(xT1 - xT0, 0.12, 0.08, mats.galvSteel, (xT0 + xT1) / 2, 0.11, zt + d)); });
        for (let x = xT0 + 0.2; x < xT1; x += 0.55) rl.add(box(0.20, 0.05, 1.7, mats.concreteMat, x, 0.025, zt));
        Z.finishDetail(root, rl, 'steel_torpedo_track');
        const tc = new THREE.Group();
        const tf = new THREE.Group();
        [-2.1, 2.1].forEach(function (x) {
            tf.add(box(1.5, 0.22, 1.0, mats.darkSteel, x, 0.52, 0), box(0.40, 0.95, 1.1, mats.heavyGrey, x * 1.10, 1.05, 0));
            // 重い湯を分けて支える多軸の台車（片側4軸）と軸箱
            [-0.60, -0.20, 0.20, 0.60].forEach(function (d) { [-0.5, 0.5].forEach(function (z) { tf.add(Z.makeZRoll(0.18, 0.11, mats.galvSteel, x + d, 0.35, z, 20), box(0.15, 0.15, 0.08, mats.plantSteel, x + d, 0.37, z * 1.20)); }); });
            [-0.62, 0.62].forEach(function (z) { tf.add(box(1.62, 0.11, 0.06, mats.plantSteel, x, 0.50, z)); });
        });
        tf.add(box(0.6, 0.8, 0.9, mats.torpedoShell, -2.75, 1.2, 0));
        Z.compactGroup(tf);
        tc.add(tf);
        const barrel = new THREE.Group();
        const bb = new THREE.Group();
        const body = Z.makeRevolved([[0, -2.05], [0.28, -2.05], [0.30, -1.85], [0.52, -1.35], [0.76, -0.85], [0.76, 0.85], [0.52, 1.35], [0.30, 1.85], [0.28, 2.05], [0, 2.05]], mats.torpedoShell, 0, null, 40);
        body.rotation.z = Math.PI / 2;
        bb.add(body, Z.makeRevolved([[0.26, 0.62], [0.40, 0.62], [0.40, 0.90], [0.26, 0.90]], mats.vesselShell, 0, null, 26));
        [-0.82, -0.42, 0.42, 0.82].forEach(function (x) { bb.add(Z.makeXRoll(0.785, 0.06, mats.vesselShell, x, 0, 0, 40)); });
        [-1.36, 1.36].forEach(function (x) { bb.add(Z.makeXRoll(0.545, 0.05, mats.vesselShell, x, 0, 0, 36)); });
        for (let i = 0; i < 9; i++) { const a = i * 0.7; const k = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07 + (i % 3) * 0.025, 0), mats.skull); k.position.set(Math.cos(a) * 0.40, 0.80 + (i % 2) * 0.05, Math.sin(a) * 0.40); bb.add(k); }
        Z.compactGroup(bb);
        barrel.add(bb);
        const glow = new THREE.Mesh(new THREE.CircleGeometry(0.255, 24), Z.makeHotMaterial(1420));
        glow.rotation.x = -Math.PI / 2;
        glow.position.y = 0.86;
        glow.userData.selfLit = true;
        barrel.add(glow);
        barrel.position.y = 1.35;
        tc.add(barrel);
        tc.position.z = zt;
        Z.tagEquipment(tc, 'steel_torpedo');
        root.add(tc);
        const sp = new THREE.Group();
        sp.add(Z.makeRevolved([[0.42, 0.55], [0.68, 1.75], [0.62, 1.75], [0.36, 0.62], [0, 0.62], [0, 0.55]], mats.castIron, 0, null, 30), box(1.5, 0.2, 1.1, mats.darkSteel, 0, 0.42, 0), Z.makeXRoll(0.10, 1.7, mats.galvSteel, 0, 1.25, 0, 18));
        [-0.5, 0.5].forEach(function (x) { [-0.5, 0.5].forEach(function (z) { sp.add(Z.makeZRoll(0.18, 0.12, mats.galvSteel, x, 0.33, z, 20)); }); });
        sp.position.set(SX - 0.02, 0, zt + 0.08);
        Z.finishDetail(root, sp, 'steel_slag_pot');
        const spTop = new THREE.Mesh(new THREE.CircleGeometry(0.60, 28), Z.makeHotMaterial(1250));
        spTop.rotation.x = -Math.PI / 2;
        spTop.position.set(SX - 0.02, 1.5, zt + 0.08);
        spTop.userData.selfLit = true;
        Z.tagEquipment(spTop, 'steel_slag_pot');
        root.add(spTop);

        const zone = function (m, x0, x1, z0, z1, on, y) { m.visible = on && x1 - x0 > 0.02 && z1 - z0 > 0.02; if (m.visible) { m.scale.set(x1 - x0, 0.10, z1 - z0); m.position.set((x0 + x1) / 2, y || cy + 0.23, (z0 + z1) / 2); } };
        return {
            tapX: TX, runnerEnd: [IX, 2.72],
            setSkip: setSkip,
            /** 炉頂の旋回シュート */
            setTop: function (ang, on, clock) { chute.rotation.y = ang; feed.set(on, clock); },
            /** 装入物の沈み（層1組分を 0〜1 とする周回量） */
            setBurden: function (k) { tex.offset.y = k - Math.floor(k); },
            setHearth: function (level, clock) {
                iron.set(level, 0);
                slag.set(level + 0.17, 0);
                drip.set(1, clock);
                race.forEach(function (p, i) { p.set(1, clock + i * 0.13); });
            },
            /** k: 0=待機 1=出銑口の前、dig: ドリルの進み */
            setTapMachine: function (k, dig) {
                const a = aim(tpx, tpz);
                tapM.rotation.y = a + (1 - clamp01(k)) * REST;
                const near = k > 0.98;
                const r = reach;
                drill.position.set(tpx + Math.cos(tapM.rotation.y) * r, cy + 0.42 + 0.02, tpz - Math.sin(tapM.rotation.y) * r);
                drill.rotation.y = near ? 0 : tapM.rotation.y - a;
                if (near) drill.position.x -= 0.55 * clamp01(dig);
            },
            setMudGun: function (k, push) {
                const a = aim(tpx, mpz);
                mudM.rotation.y = a - (1 - clamp01(k)) * REST;
                gun.position.set(tpx + Math.cos(mudM.rotation.y) * reach - (k > 0.98 ? 0.30 * clamp01(push) : 0), cy + 0.60, mpz - Math.sin(mudM.rotation.y) * reach);
                gun.rotation.y = mudM.rotation.y - a;
            },
            /** 出銑。k: 桶の先端が進んだ割合（0〜1）、cut: 出銑口が止まってから桶が空くまでの割合、slagOn: スラグの流れ */
            setTapping: function (k, cut, slagOn, clock) {
                const xs = TX + 0.05;
                const total = (IX - xs) + (2.72 - F.z);
                const h = clamp01(k) * total;
                const t = clamp01(cut) * total;
                const l1 = IX - xs;
                zone(f1, xs + Math.min(l1, t), xs + Math.min(l1, h), F.z - 0.165, F.z + 0.165, k > 0 && t < l1);
                zone(f2, IX - 0.165, IX + 0.165, F.z + Math.max(0, t - l1) - (t < l1 ? 0.165 : 0), F.z + Math.max(0, h - l1), h > l1 && t < total);
                zone(f3, SX - 0.135, SX + 0.135, F.z + 0.10, F.z + 0.10 + 4.15 * clamp01(slagOn), slagOn > 0.01, cy + 0.22);
                const on = k > 0 && !(cut > 0);
                tapS.set([TX - 0.05, F.tapY + 0.04, F.z], [TX + 0.42, cy + 0.24, F.z], 0.055, on);
                spark.set(on ? 1 : 0, clock);
                const fall = h >= total - 0.01 && t < total;
                fallS.set([IX, cy + 0.24, 2.70], [IX, 1.75, zt], 0.075, fall);
                fume.set(fall ? 1 : 0, clock);
                slagS.set([SX, cy + 0.22, 2.80], [SX, 1.45, zt + 0.06], 0.06, slagOn > 0.98);
            },
            setTorpedo: function (x, roll, heat) { tc.position.x = x; barrel.rotation.x = roll; Z.setHeat(glow.material, heat); },
            torpedoLip: function (x, roll) { return [x, 1.35 + 0.90 * Math.cos(roll) - 0.24 * Math.sin(roll), zt + 0.90 * Math.sin(roll) + 0.24 * Math.cos(roll) * (roll > 1.2 ? 0 : 1)]; }
        };
    }

    global.ZRM.buildSteelBlastFurnace = buildSteelBlastFurnace;
})(window);
