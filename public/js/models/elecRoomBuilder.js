/**
 * V9 電気室棟（地下ケーブル室／1F電力室／中間ケーブル室／2F制御室）
 * ・建屋、階段、空調・消火、盤、ケーブル、HMI端末をまとめ、扉の開閉と表示の切替を受け持つ
 * ・中身は「壁を透かしている時」か「カメラが棟の中にある時」だけ描く
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const PIT = 14;                 // 断面を見るために、棟の手前で地面を透かす奥行き

    /** 地面をくり抜く範囲（ラインの座標） */
    function groundHoles(layout) {
        const E = Z.ELEC_LAYOUT;
        const zMin = layout.BUILDING.zMin;
        return (layout.ELEC_BUILDINGS || []).map(function (b) {
            return { x0: b.cx - E.W / 2 - 1, x1: b.cx + E.W / 2 + 1, z0: zMin - E.GAP - E.D - PIT, z1: zMin - 0.2 };
        });
    }

    let clearMat = null;
    function getClearMaterial() {
        if (!clearMat) clearMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c2, transparent: true, opacity: 0.07, depthWrite: false, roughness: 0.4, metalness: 0 });
        return clearMat;
    }

    function plain(mesh, opt) {
        const o = opt || {};
        mesh.userData.noTint = true;
        mesh.userData.noDim = true;
        if (o.block) mesh.userData.pickBlock = true;    // 床や壁の向こうの盤を、誤って選ばないようにする
        else mesh.userData.noPick = true;
        mesh.receiveShadow = true;
        mesh.castShadow = Boolean(o.cast);
        return mesh;
    }

    /** 建屋の形。solid はいつも描く部分、clear は透かす部分 */
    function buildShellShapes() {
        const E = Z.ELEC_LAYOUT;
        const hw = E.W / 2;
        const D = E.D;
        const T = E.WALL;
        const solid = Z.createPartBatch();
        const clear = Z.createPartBatch();
        const rooms = Z.createPartBatch();
        const WALL_IN = '#dcdfdd';
        const CONC = '#a5a8a6';
        const FLOOR = '#7f9488';
        const slab = E.SLAB;

        // ---- 床スラブ。階段室は踊り場だけを残す ----
        const sx = E.STAIR_X;
        const mainW = hw - sx;
        const mainX = (hw + sx) / 2;
        solid.box(E.W, 0.30, D, CONC, 0, E.B1_Y - 0.15, D / 2);
        [[E.F1_Y, FLOOR], [E.MID_Y, '#8f9492'], [E.F2_Y, '#a9b0b2']].forEach(function (f) {
            solid.box(mainW, slab - 0.02, D, CONC, mainX, f[0] - slab / 2 - 0.01, D / 2);
            solid.box(mainW, 0.02, D, f[1], mainX, f[0] - 0.01, D / 2);
        });
        const stairW = sx + hw;
        const stairX = (sx - hw) / 2;
        [[E.F1_Y, 6.2, D], [E.MID_Y, 0, 1.7], [E.F2_Y, 4.65, D]].forEach(function (f) { solid.box(stairW, slab, f[2] - f[1], CONC, stairX, f[0] - slab / 2, (f[1] + f[2]) / 2); });
        // 2Fは二重床のタイル
        for (let x = sx + 0.3; x < hw - 0.1; x += 0.6) for (let z = 0.3; z < D; z += 0.6) if (x < hw - 0.29) solid.face('afloor', 0.6, 0.6, x, E.F2_Y + 0.002, z + 0.05, 'y');

        // ---- 工場側の壁・地下の側壁（いつも描く） ----
        solid.box(E.W, E.ROOF_Y - E.B1_Y, T, WALL_IN, 0, (E.ROOF_Y + E.B1_Y) / 2, -T / 2);
        [-1, 1].forEach(function (s) { solid.box(T, -E.B1_Y, D, CONC, s * (hw + T / 2), E.B1_Y / 2, D / 2); });

        // ---- 部屋の間仕切り。通路と正面側に出入口をあける ----
        function partition(x, y0, y1, doors) {
            const cuts = [0].concat.apply([0], doors).concat([D - 0.02]);
            for (let i = 0; i < cuts.length - 1; i += 2) rooms.box(0.12, y1 - y0, cuts[i + 1] - cuts[i], WALL_IN, x, (y0 + y1) / 2, (cuts[i] + cuts[i + 1]) / 2);
            doors.forEach(function (d) {
                const h = 2.05;
                rooms.box(0.12, y1 - y0 - h, d[1] - d[0], WALL_IN, x, (y0 + h + y1) / 2, (d[0] + d[1]) / 2);
                [d[0] + 0.03, d[1] - 0.03].forEach(function (z) { rooms.box(0.16, h, 0.06, '#5f7a8c', x, y0 + h / 2, z); });
                rooms.box(0.16, 0.06, d[1] - d[0], '#5f7a8c', x, y0 + h, (d[0] + d[1]) / 2);
            });
        }
        const aisle = [2.75, 3.85];
        const front = [7.35, 8.55];
        const R = E.ROOMS;
        const c1 = E.MID_Y - slab;
        const c2 = E.ROOF_Y - slab;
        partition(sx, E.F1_Y, c1, [front]);
        partition(sx, E.F2_Y, c2, [front]);
        partition(sx, E.MID_Y, E.F2_Y - slab, [[0.35, 1.45]]);
        partition(sx, E.B1_Y, -slab, [[8.7, 9.8]]);
        [R.tr[0], R.drive[0], R.lv[0]].forEach(function (x) { partition(x, E.F1_Y, c1, [aisle, front]); });
        [R.pcs[0], R.inst[0], R.ups[0]].forEach(function (x) { partition(x, E.F2_Y, c2, [aisle, front]); });

        // ---- 天井照明と部屋の名札 ----
        function lights(y, x0, x1, z, step) {
            for (let x = x0; x <= x1; x += step) { rooms.box(1.22, 0.05, 0.20, '#e9ebeb', x, y - 0.025, z); rooms.face('light', 1.16, 0.15, x, y - 0.0515, z, '-y'); }
        }
        [3.0, 7.9].forEach(function (z) { lights(c1, -10.6, 13.6, z, 2.42); });
        [3.4, 7.9].forEach(function (z) { lights(c2, -10.6, 13.6, z, 2.42); });
        lights(-slab, -9.6, 13.6, 5.4, 3.3);
        lights(E.F2_Y - slab, -9.6, 13.6, 7.2, 3.3);
        [['hv', c1, R.hv], ['tr', c1, R.tr], ['drive', c1, R.drive], ['lv', c1, R.lv], ['plc', c2, R.plc], ['pcs', c2, R.pcs], ['inst', c2, R.inst], ['ups', c2, R.ups],
            ['cable_b1', -slab, [-6, 4]], ['cable_mid', E.F2_Y - slab, [-6, 4]]].forEach(function (q) {
            const x = (q[2][0] + q[2][1]) / 2;
            rooms.box(1.50, 0.32, 0.03, '#1c4a78', x, q[1] - 0.24, D - 0.55);
            rooms.face('sg_' + q[0], 1.48, 0.305, x, q[1] - 0.24, D - 0.534);
            [-0.6, 0.6].forEach(function (d) { rooms.box(0.012, 0.08, 0.012, '#8f969a', x + d, q[1] - 0.04, D - 0.55); });
        });

        // ---- 階段（地下→1F→中間階→2F） ----
        function flight(x, y0, y1, z0, dir) {
            const n = Math.round((y1 - y0) / 0.195);
            const rise = (y1 - y0) / n;
            const run = 0.245;
            const zEnd = z0 + dir * run * n;
            for (let i = 0; i < n; i++) rooms.box(0.92, 0.035, 0.27, '#6d767b', x, y0 + rise * (i + 1) - 0.0175, z0 + dir * run * (i + 0.5));
            [-0.48, 0.48].forEach(function (d) {
                rooms.tube([[x + d, y0 + 0.02, z0], [x + d, y1 - 0.06, zEnd]], 0.05, '#4d6a80', 0, 6);
                rooms.tube([[x + d, y0 + 0.95, z0], [x + d, y1 + 0.90, zEnd]], 0.020, '#e6c21f', 0, 8);
                for (let i = 0; i <= n; i += 4) rooms.box(0.028, 0.92, 0.028, '#e6c21f', x + d, y0 + rise * i + 0.48, z0 + dir * run * i);
            });
        }
        flight(-14.35, E.B1_Y, E.F1_Y, 2.05, 1);
        flight(-13.05, E.F1_Y, E.MID_Y, 6.2, -1);
        flight(-14.35, E.MID_Y, E.F2_Y, 1.7, 1);
        // 踊り場の手すり
        [[E.F1_Y, 6.2, -13.7, 0.35], [E.MID_Y, 1.7, -13.7, 0.35], [E.F2_Y, 4.65, -13.0, 1.7]].forEach(function (q) { [0.5, 0.95].forEach(function (h) { rooms.box(q[3], 0.035, 0.035, '#e6c21f', q[2], q[0] + h, q[1]); }); });

        // ---- 透かす部分：正面（工場と反対側）の壁・妻壁・屋根・地下の正面壁 ----
        const OUT = '#c9cdcb';
        clear.box(E.W + T * 2, E.ROOF_Y, T, OUT, 0, E.ROOF_Y / 2, D + T / 2);
        clear.box(E.W + T * 2, -E.B1_Y, T, CONC, 0, E.B1_Y / 2, D + T / 2);
        [-1, 1].forEach(function (s) { clear.box(T, E.ROOF_Y, D, OUT, s * (hw + T / 2), E.ROOF_Y / 2, D / 2); });
        clear.box(E.W + T * 2, slab, D + T, '#b4b8b6', 0, E.ROOF_Y - slab / 2, D / 2 + T / 2);
        // 外観：腰壁、目地、換気口、出入口、パラペット
        const zf = D + T;
        clear.box(E.W + T * 2 + 0.06, 0.55, 0.03, '#8d9290', 0, 0.275, zf + 0.015);
        for (let x = -hw + 2.5; x < hw; x += 2.5) clear.box(0.03, E.ROOF_Y - 0.6, 0.012, '#a7acaa', x, 0.6 + (E.ROOF_Y - 0.6) / 2, zf + 0.006);
        [E.MID_Y, E.F2_Y].forEach(function (y) { clear.box(E.W + T * 2, 0.05, 0.014, '#a7acaa', 0, y, zf + 0.007); });
        [[-9, 2.4], [-2, 2.4], [4.7, 2.4], [11, 2.4], [-9, 4.8], [4.7, 4.8]].forEach(function (p) { clear.box(1.5, 0.8, 0.05, '#8d9290', p[0], p[1], zf + 0.02); for (let i = 0; i < 7; i++) clear.box(1.4, 0.05, 0.05, '#c9cdcb', p[0], p[1] - 0.33 + i * 0.11, zf + 0.045); });
        [[-13.5, 1.0], [13.4, 1.6]].forEach(function (p) { clear.box(p[1] + 0.12, 2.36, 0.04, '#4d5f6b', p[0], 1.18, zf + 0.02); clear.box(p[1], 2.26, 0.05, '#7d93a1', p[0], 1.15, zf + 0.035); clear.box(p[1] + 0.8, 0.08, 0.9, '#8d9290', p[0], 2.72, zf + 0.45); });
        [[0, D + T / 2, E.W + T * 2, T], [0, -T / 2, E.W + T * 2, T]].forEach(function (q) { clear.box(q[2], 0.45, q[3], OUT, q[0], E.ROOF_Y + 0.225, q[1]); });
        [-1, 1].forEach(function (s) { clear.box(T, 0.45, D, OUT, s * (hw + T / 2), E.ROOF_Y + 0.225, D / 2); });
        // 屋上の空調室外機
        [-8, -4.5, 4.5, 8].forEach(function (x) { clear.box(1.5, 1.3, 0.9, '#d5d8d6', x, E.ROOF_Y + 0.80, 4.2); clear.cyl(0.42, 0.05, '#4d5356', x, E.ROOF_Y + 1.47, 4.2, 'y', 20); clear.box(1.7, 0.15, 1.1, '#8d9290', x, E.ROOF_Y + 0.075, 4.2); });
        return { solid: solid.build(), clear: clear.build(), rooms: rooms.build() };
    }

    /** 空調機・ガス消火・感知器・非常口 */
    function buildAuxShapes() {
        const E = Z.ELEC_LAYOUT;
        const m = Z.createPartBatch();
        const s = Z.createPartBatch();
        // 空調機は間仕切りを背にして、部屋の中へ向ける
        [[-11.66, E.F2_Y, 1], [10.66, E.F2_Y, -1], [8.46, E.F1_Y, -1], [-11.66, E.F1_Y, 1]].forEach(function (p) {
            m.box(0.55, 1.92, 0.95, '#e3e5e2', p[0], p[1] + 0.96, 9.4);
            m.face('acunit', 0.92, 1.20, p[0] + p[2] * 0.2762, p[1] + 1.22, 9.4, p[2] > 0 ? 'x' : '-x');
            m.box(0.57, 0.08, 0.97, '#4d5356', p[0], p[1] + 0.04, 9.4);
            s.cyl(0.020, 0.9, '#b9764a', p[0], p[1] + 2.36, 9.1, 'y', 8);
            s.cyl(0.030, 0.9, '#c9ced1', p[0], p[1] + 2.36, 9.2, 'y', 8);
        });
        for (let i = 0; i < 6; i++) {
            const x = 9.15 + i * 0.30;
            m.cyl(0.125, 1.30, '#b8352c', x, 0.72, 9.95, 'y', 20);
            m.cyl(0.06, 0.14, '#2b2f33', x, 1.44, 9.95, 'y', 12);
            s.tube([[x, 1.50, 9.95], [x, 1.72, 9.95]], 0.014, '#c9ced1', 0, 6);
        }
        s.box(1.9, 0.05, 0.05, '#8f969a', 9.9, 1.05, 10.10);
        m.tube([[9.1, 1.72, 9.95], [10.95, 1.72, 9.95], [10.95, 3.28, 9.95]], 0.030, '#b8352c', 0.08, 8);
        m.face('co2', 0.5, 0.30, 9.9, 2.05, 9.99);
        m.box(0.5, 0.30, 0.02, '#b8352c', 9.9, 2.05, 9.975);
        // 煙感知器と消火ノズル
        [[E.MID_Y - E.SLAB, -10, 14], [E.ROOF_Y - E.SLAB, -10, 14], [-E.SLAB, -9, 14], [E.F2_Y - E.SLAB, -9, 14]].forEach(function (q) {
            for (let x = q[1]; x < q[2]; x += 4.7) { m.cyl(0.055, 0.045, '#f1f1ec', x, q[0] - 0.022, 6.5, 'y', 14); s.cyl(0.018, 0.10, '#d7b25a', x + 1.6, q[0] - 0.05, 6.5, 'y', 8); }
        });
        [[-12.06 + 0.13, E.F1_Y], [-12.06 + 0.13, E.F2_Y]].forEach(function (p) { m.box(0.03, 0.17, 0.36, '#1fa35a', p[0], p[1] + 2.25, 7.95); m.face('exit', 0.35, 0.16, p[0] + 0.0165, p[1] + 2.25, 7.95, 'x'); });
        // 消火器
        [[-11.7, E.F1_Y, 10.2], [-11.7, E.F2_Y, 10.2], [14.7, E.F2_Y, 9.6]].forEach(function (p) { m.cyl(0.07, 0.42, '#c0392b', p[0], p[1] + 0.25, p[2], 'y', 16); m.cyl(0.03, 0.08, '#2b2f33', p[0], p[1] + 0.49, p[2], 'y', 10); });
        return { matte: m.build(), metal: s.build() };
    }

    let shellShapes = null;
    let auxShapes = null;

    /** 1棟を作る。root はラインの親 */
    function createBuilding(root, mats, data, layoutHole, screens) {
        const E = Z.ELEC_LAYOUT;
        const em = Z.getElecMaterials();
        if (!shellShapes) { shellShapes = buildShellShapes(); auxShapes = buildAuxShapes(); }
        const g = new THREE.Group();
        g.name = data.id;
        g.position.set(data.cx, 0, data.zMin - E.GAP);
        g.rotation.y = Math.PI;
        root.add(g);
        g.updateWorldMatrix(true, false);       // 最初の描画の前でも、カメラの位置を棟の座標へ直せるようにする

        // ---- 建屋 ----
        const shell = new THREE.Group();
        const clearMesh = plain(new THREE.Mesh(shellShapes.clear, em.matte), { cast: true, block: true });
        shell.add(clearMesh);
        const solidMesh = plain(new THREE.Mesh(shellShapes.solid, em.matte), { cast: true, block: true });
        shell.add(solidMesh);
        const sign = plain(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), Z.makeSignMaterial([data.name + '棟'], '#e9ecec', '#1c4a78', 4.2, 0.9)));
        sign.position.set(0, 7.6, E.D + E.WALL + 0.04);
        shell.add(sign);
        // 工場側の出入口（扉は工場の壁の内側に見える）
        const gate = new THREE.Group();
        gate.add(Z.makeBox(1.9, 2.5, 0.05, mats.frameBlue, -13.5, 1.25, -E.GAP - 0.05), Z.makeBox(0.84, 2.2, 0.06, mats.panelPaint, -13.93, 1.12, -E.GAP - 0.07), Z.makeBox(0.84, 2.2, 0.06, mats.panelPaint, -13.07, 1.12, -E.GAP - 0.07),
            Z.makeBox(0.04, 0.20, 0.06, mats.darkSteel, -13.60, 1.10, -E.GAP - 0.12), Z.makeBox(0.04, 0.20, 0.06, mats.darkSteel, -13.40, 1.10, -E.GAP - 0.12),
            Z.makeBox(2.0, 0.5, 0.04, Z.makeSignMaterial([data.name + ' 入口'], '#1c4a78', '#ffffff', 2.0, 0.5), -13.5, 2.85, -E.GAP - 0.07));
        Z.compactGroup(gate);
        shell.add(gate);
        Z.tagEquipment(shell, data.id + '_building');
        g.add(shell);

        // ---- 地面のふた（透かすと地下が見える） ----
        const h = layoutHole;
        const shape = new THREE.Shape();
        shape.moveTo(h.x0, -h.z1); shape.lineTo(h.x1, -h.z1); shape.lineTo(h.x1, -h.z0); shape.lineTo(h.x0, -h.z0); shape.closePath();
        const lidGeo = new THREE.ShapeGeometry(shape);
        const uv = lidGeo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 12, uv.getY(i) / 12);
        const lid = plain(new THREE.Mesh(lidGeo, mats.concreteMat));
        lid.rotation.x = -Math.PI / 2;
        lid.position.y = -0.06;
        lid.userData.equipmentId = data.id + '_building';
        root.add(lid);

        // ---- 中身（必要な時だけ描く） ----
        const contents = new THREE.Group();
        g.add(contents);
        const inside = plain(new THREE.Mesh(shellShapes.rooms, em.matte), { block: true });
        inside.userData.equipmentId = data.id + '_building';
        contents.add(inside);
        const soil = Z.createPartBatch();
        const hw = E.W / 2;
        const py = E.B1_Y - 0.30;
        const SOIL = '#75624e';
        soil.box(E.W + 2, 0.1, PIT, SOIL, 0, py - 0.05, E.D + PIT / 2);
        [-1, 1].forEach(function (s) { soil.box(1.0, -py - 0.08, 0.1, SOIL, s * (hw + 0.5 + E.WALL), py / 2 - 0.04, E.D - 0.05); soil.box(0.1, -py - 0.08, PIT, SOIL, s * (hw + 1.05), py / 2 - 0.04, E.D + PIT / 2); });
        const soilMesh = plain(new THREE.Mesh(soil.build(), em.matte));
        soilMesh.userData.equipmentId = data.id + '_building';
        contents.add(soilMesh);

        const floors = { 1: new THREE.Group(), 2: new THREE.Group() };
        contents.add(floors[1], floors[2]);

        const panels = {};
        data.panels.forEach(function (def) {
            const p = Z.elecCabinetKit.createPanel(def);
            Z.tagEquipment(p.group, def.id);
            floors[def.floor].add(p.group);
            panels[def.id] = p;
        });

        Z.ELEC_HMI.forEach(function (w) {
            const ws = Z.elecHmiKit.buildWorkstation(w, w.floor === 1 ? E.F1_Y : E.F2_Y, screens);
            Z.tagEquipment(ws, data.id + '_hmi_' + w.key);
            floors[w.floor].add(ws);
        });

        const wired = data.panels.map(function (p) { const t = Z.ELEC_PANEL_TYPES[p.type]; return Object.assign({ sizeW: t.size[0], sizeH: t.size[1] }, p); });
        const cab = Z.elecCableKit.buildCables(wired);
        const cableMeshes = {};
        Object.keys(cab.classes).forEach(function (k) {
            const cg = new THREE.Group();
            [['matte', em.matte], ['metal', em.metal]].forEach(function (q) {
                const mesh = new THREE.Mesh(cab.classes[k][q[0]], q[1]);
                mesh.userData.noTint = true;        // 区分の色を保ったまま、ほかの区分だけを薄くする
                mesh.receiveShadow = true;
                cg.add(mesh);
            });
            Z.tagEquipment(cg, data.id + '_cable_' + k);
            contents.add(cg);
            cableMeshes[k] = cg;
        });
        const cc = new THREE.Group();
        cc.add(plain(new THREE.Mesh(cab.common, em.matte)), plain(new THREE.Mesh(cab.steel, em.matte)));
        Z.tagEquipment(cc, data.id + '_building');
        contents.add(cc);

        // 純水冷却装置とドライブ盤をつなぐ天井配管（1Fの物なので、1Fの盤と同じ組に入れる）
        const wcu = data.panels.filter(function (p) { return p.type === 'drv_wcu'; })[0];
        const water = Z.elecCoolingKit.buildPipes(data.panels);
        if (water) {
            const wg = new THREE.Group();
            [[water.matte, em.matte], [water.metal, em.metal]].forEach(function (q) { wg.add(plain(new THREE.Mesh(q[0], q[1]))); });
            wg.children.forEach(function (m) { delete m.userData.noPick; });
            Z.tagEquipment(wg, wcu.id);
            floors[1].add(wg);
        }

        const aux = new THREE.Group();
        [[auxShapes.matte, em.matte], [auxShapes.metal, em.metal]].forEach(function (q) { const mesh = plain(new THREE.Mesh(q[0], q[1])); delete mesh.userData.noPick; aux.add(mesh); });
        Z.tagEquipment(aux, data.id + '_aux');
        contents.add(aux);
        contents.visible = false;

        const local = new THREE.Vector3();
        let wallClear = false;
        let shown = null;           // 直前の状態（変わった時だけ材質を替える）

        function apply(clear, visible) {
            const key = (clear ? 1 : 0) + (visible ? 2 : 0);
            if (shown === key) return;
            shown = key;
            clearMesh.material = clear ? getClearMaterial() : em.matte;
            clearMesh.userData.pickBlock = !clear;
            clearMesh.userData.noPick = clear;
            sign.visible = !clear;
            lid.visible = !clear;
            contents.visible = visible;
        }
        apply(false, false);

        return {
            id: data.id, data: data, group: g, contents: contents, panels: panels, cables: cab.classes, cableMeshes: cableMeshes, floors: floors, clearMesh: clearMesh,
            setWallTransparent: function (flag) { wallClear = Boolean(flag); },
            /** カメラの位置から、壁の透過・中身の表示・見る階を決める。中にいる時は階(-1,1,1.5,2)、外は 0、見えない時は null */
            updateView: function (camera) {
                local.copy(camera.position);
                g.worldToLocal(local);
                const inRoom = Math.abs(local.x) < E.W / 2 && local.z > 0 && local.z < E.D && local.y > E.B1_Y && local.y < E.ROOF_Y;
                const near = Math.abs(local.x) < 62 && local.z > -4 && local.z < 72;
                apply(wallClear && !inRoom, inRoom || (wallClear && near));
                const lv = !inRoom ? 0 : local.y < -0.1 ? -1 : local.y < E.MID_Y - 0.1 ? 1 : local.y < E.F2_Y - 0.1 ? 1.5 : 2;
                floors[1].visible = lv === 0 || lv === 1;
                floors[2].visible = lv === 0 || lv === 2;
                return contents.visible ? { level: lv, local: local } : null;
            }
        };
    }

    // ------------------------------------------------------------
    // ライン1本分の電気室（1棟または2棟）と、扉・選択・画面の更新
    // ------------------------------------------------------------
    function buildElecRooms(root, mats, lineId, layout) {
        const E = Z.ELEC_LAYOUT;
        const holes = groundHoles(layout);
        const screens = Z.elecHmiKit.createScreens(lineId);
        const list = layout.ELEC_BUILDINGS.map(function (b, i) { return createBuilding(root, mats, Z.ELEC_BUILDING_DATA[b.id], holes[i], screens); });
        const panelMap = {};
        list.forEach(function (b) { Object.keys(b.panels).forEach(function (id) { panelMap[id] = { panel: b.panels[id], building: b }; }); });
        const has = function (id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(panelMap, id); };

        let allOpen = false;
        let selected = null;
        const forced = {};          // 盤ごとに人が開け閉めした結果（選択中だけ有効）
        let view = null;
        let time = 0;
        let nextDraw = 0;
        let blinkOn = false;

        // 選んだ盤の枠線と、選んだ部品の枠線
        const lineMat = new THREE.LineBasicMaterial({ color: 0x22d3ee, toneMapped: false });
        const partMat = new THREE.LineBasicMaterial({ color: 0xffd23f, toneMapped: false, depthTest: false, transparent: true });
        const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), lineMat);
        frame.visible = false;
        frame.renderOrder = 5;
        const partFrame = new THREE.LineSegments(new THREE.BufferGeometry(), partMat);
        partFrame.visible = false;
        partFrame.renderOrder = 6;
        partFrame.frustumCulled = false;

        function wantOpen(id) {
            if (id === selected && forced[id] !== undefined) return forced[id];
            return allOpen || id === selected;
        }
        function refreshDoors(now) {
            Object.keys(panelMap).forEach(function (id) { panelMap[id].panel.setOpen(wantOpen(id), !allOpen, now); });
        }
        function highlight(boxes, group) {
            partFrame.geometry.dispose();
            const pos = [];
            boxes.forEach(function (b) {
                const lo = b.min.map(function (v) { return v - 0.004; });
                const hi = b.max.map(function (v) { return v + 0.004; });
                const c = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(function (k) { return [k[0] ? hi[0] : lo[0], k[1] ? hi[1] : lo[1], k[2] ? hi[2] : lo[2]]; });
                [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(function (e) { pos.push.apply(pos, c[e[0]]); pos.push.apply(pos, c[e[1]]); });
            });
            partFrame.geometry = new THREE.BufferGeometry();
            partFrame.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            partFrame.visible = boxes.length > 0;
            if (group) group.add(partFrame);
        }
        const inv = new THREE.Matrix4();
        const ray = new THREE.Ray();

        return {
            buildings: list,
            screens: screens,
            hasPanel: has,
            getPanel: function (id) { return has(id) ? panelMap[id].panel : null; },
            setWallTransparent: function (flag) { list.forEach(function (b) { b.setWallTransparent(flag); }); },
            /** 選択が変わった時に呼ぶ */
            setSelected: function (id) {
                Object.keys(forced).forEach(function (k) { delete forced[k]; });
                selected = has(id) ? id : null;
                highlight([], null);
                frame.visible = Boolean(selected);
                if (selected) {
                    const p = panelMap[selected].panel;
                    p.group.add(frame);
                    frame.scale.set(p.size[0] + 0.02, p.size[1] + 0.02, p.size[2] + 0.02);
                    frame.position.set(0, p.size[1] / 2 + 0.005, 0);
                }
                refreshDoors(false);
            },
            setAllOpen: function (flag, now) { allOpen = Boolean(flag); refreshDoors(Boolean(now)); },
            getAllOpen: function () { return allOpen; },
            /** 選択中の盤の扉を開け閉めする */
            setDoor: function (id, flag) {
                if (!has(id) || id !== selected) return false;
                forced[id] = Boolean(flag);
                if (!flag) highlight([], null);
                panelMap[id].panel.setOpen(forced[id], !allOpen, false);
                return true;
            },
            isOpen: function (id) { return has(id) && panelMap[id].panel.isOpen(); },
            getParts: function (id) { return has(id) ? panelMap[id].panel.getParts() : []; },
            /** 視線（ラインの座標）が当たる部品の番号。扉が閉じている時や、当たらない時は -1 */
            pickPart: function (id, worldRay) {
                if (!has(id) || !worldRay) return -1;
                const p = panelMap[id].panel;
                if (p.getOpenRatio() < 0.5) return -1;
                p.group.updateWorldMatrix(true, false);
                inv.copy(p.group.matrixWorld).invert();
                ray.copy(worldRay).applyMatrix4(inv);
                return Z.elecCabinetKit.pickPart(p.getParts(), ray);
            },
            /** 種類(key)が同じ部品を枠で囲む。index を渡すとその1個だけ */
            highlightPart: function (id, key, index) {
                if (!has(id)) return 0;
                const parts = panelMap[id].panel.getParts();
                const pick = Number.isInteger(index) && parts[index] ? [parts[index]] : parts.filter(function (q) { return q.key === key; });
                highlight(pick, panelMap[id].panel.group);
                return pick.length;
            },
            clearPart: function () { highlight([], null); },
            /** 毎フレーム呼ぶ。見えている棟が無ければ、扉の動きだけを進める */
            update: function (dt, camera, getState) {
                view = null;
                list.forEach(function (b) { const v = b.updateView(camera); if (v && (!view || v.level !== 0)) view = { building: b, level: v.level, local: v.local }; });
                Object.keys(panelMap).forEach(function (id) { panelMap[id].panel.update(dt); });
                if (!view) return;
                if (typeof dt === 'number' && dt > 0) time += Math.min(dt, 1);
                const b = Math.floor(time * 2.2) % 2 === 0;
                if (b !== blinkOn) { blinkOn = b; Object.keys(panelMap).forEach(function (id) { panelMap[id].panel.blink(b, !b || Math.floor(time * 2.2) % 3 === 0); }); }
                if (time >= nextDraw) { nextDraw = time + 1.0; screens.draw(getState ? getState() : null); }
            },
            /** 室内照明の位置 [x, y, z, 強さ] を3つ。見えていない時は null */
            getLamps: function () {
                if (!view) return null;
                const at = function (p, i) { return Z.elecToWorld(view.building.data, view.building.data.zMin, p).concat([i]); };
                if (view.level === 0) return [at([-9.5, 3.4, E.D + 3.5], 1.25), at([0, 3.4, E.D + 3.5], 1.25), at([9.5, 3.4, E.D + 3.5], 1.25)];
                const base = view.level === -1 ? E.B1_Y : view.level === 1 ? E.F1_Y : view.level === 1.5 ? E.MID_Y : E.F2_Y;
                const y = base + (view.level === 1.5 ? 0.9 : view.level === -1 ? 1.5 : 2.2);
                const x = Math.max(-9, Math.min(11, view.local.x));
                const z = Math.max(1.5, Math.min(9.6, view.local.z));
                return [at([x - 3.4, y, z], 0.62), at([x, y, z], 0.55), at([x + 3.4, y, z], 0.62)];
            },
            getView: function () { return view ? { building: view.building.id, level: view.level } : null; }
        };
    }

    Z.buildElecRooms = buildElecRooms;
    Z.elecGroundHoles = groundHoles;
})(window);
