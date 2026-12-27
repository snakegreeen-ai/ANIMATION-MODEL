/**
 * V15 PLTCM の追加設備（公開されている実物写真・動画と見比べて追加したもの）
 * ・溶接部の熱処理・検査装置：レーザー溶接ヘッドの後ろに付き、溶接した直後の部分を加熱して品質を測る
 * ・酸洗槽とリンス槽の開閉カバー：駆動側の縁を軸に、油圧で斜めに開く
 * ・圧延機出側の防音カバー：最終スタンドの出側からカローゼルの手前まで、シャーを含めて覆う
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    // 溶接ヘッドの中心から後ろ（駆動側）へずらす量
    const TREAT = Object.freeze({ COIL_DZ: -0.26, EYE_DZ: -0.48, HALF: 0.62 });
    const COVER_ANGLE = 62 * Math.PI / 180;       // 酸洗槽のカバーが開く角度
    const COVER = Object.freeze({ x0: 72.44, x1: 76.72, z: 2.05, top: 3.62, slitLo: 1.36, slitHi: 2.02, slitZ: 1.18 });

    /** 溶接部の熱処理・検査装置。head は溶接ヘッドの組（z=0 が溶接点） */
    function buildWeldTreatment(root, mats, head, wx, wy) {
        const box = Z.makeBox;
        const g = new THREE.Group();
        const f = new THREE.Group();
        // ヘッドどうしをつなぐ梁
        f.add(box(0.07, 0.07, 0.62, mats.panelPaint, 0, wy + 0.53, -0.34));
        // 誘導加熱コイル（板の上に浮かせた銅の輪）と、整合トランス
        f.add(box(0.13, 0.17, 0.15, mats.panelPaint, 0, wy + 0.40, TREAT.COIL_DZ));
        [-1, 1].forEach(function (s) {
            f.add(box(0.022, 0.022, 0.14, mats.brass, s * 0.055, wy + 0.055, TREAT.COIL_DZ), box(0.022, 0.26, 0.022, mats.brass, s * 0.055, wy + 0.185, TREAT.COIL_DZ + 0.05));
        });
        f.add(box(0.13, 0.022, 0.022, mats.brass, 0, wy + 0.055, TREAT.COIL_DZ - 0.06));
        // 溶接部を見るカメラ（表面の形を測る光を当てる）
        f.add(box(0.12, 0.18, 0.11, mats.panelPaint, 0, wy + 0.40, TREAT.EYE_DZ), Z.makePost(0.030, 0.05, mats.cableJacket, 0, wy + 0.285, TREAT.EYE_DZ, 16));
        f.add(Z.makeHose([[0.05, wy + 0.44, TREAT.COIL_DZ], [0.10, wy + 0.47, -0.16], [0.045, wy + 0.44, -0.06]], 0.012, mats.cableJacket, 12));
        Z.compactGroup(f);
        g.add(f);
        const ok = Z.makePost(0.018, 0.02, mats.ledGreen, 0, wy + 0.50, TREAT.EYE_DZ, 12);
        const beamMat = new THREE.MeshBasicMaterial({ color: 0x59c8ff, transparent: true, opacity: 0.40, depthWrite: false, side: THREE.DoubleSide });
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.255), beamMat);
        beam.position.set(0, wy + 0.135, TREAT.EYE_DZ);
        beam.userData.noShadow = true;
        g.add(ok, beam);
        Z.tagEquipment(g, 'pltcm_weld_treatment');
        head.add(g);
        // 加熱された溶接部（コイルが通った所だけ赤くなり、後ろほど冷めて暗い）
        const LEN = 0.54;
        const geo = new THREE.PlaneGeometry(0.030, 1, 1, 6);
        geo.rotateX(-Math.PI / 2);
        const col = new Float32Array(geo.attributes.position.count * 4);
        for (let i = 0; i < geo.attributes.position.count; i++) {
            const k = geo.attributes.position.getZ(i) + 0.5;     // 1=コイルの真下、0=冷めた側
            col.set([1.0, 0.16 + 0.32 * k, 0.03 + 0.10 * k, 0.85 * k], i * 4);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
        const heat = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
        heat.position.set(wx, wy + 0.012, 0);
        heat.userData.noShadow = true;
        heat.name = 'pltcm_weld_heat';
        heat.visible = false;
        Z.tagEquipment(heat, 'pltcm_weld_treatment');
        root.add(heat);
        let on = false;
        return {
            /** active: 加熱・検査中か、headZ: 溶接ヘッドの位置 */
            set: function (active, headZ) {
                const z = typeof headZ === 'number' && isFinite(headZ) ? headZ : -0.75;
                on = Boolean(active);
                const coil = z + TREAT.COIL_DZ;
                const eye = z + TREAT.EYE_DZ;
                beam.visible = ok.visible = on && eye > -TREAT.HALF && eye < TREAT.HALF;
                const hi = Math.min(TREAT.HALF, coil);
                const lo = Math.max(-TREAT.HALF, coil - LEN);
                heat.visible = on && hi - lo > 0.005;
                if (heat.visible) { heat.scale.z = hi - lo; heat.position.z = (hi + lo) / 2; }
            },
            isActive: function () { return on; }
        };
    }

    /**
     * 槽の開閉カバー。駆動側の縁を軸に、油圧シリンダーで斜めに開く。1槽分は同じ角度で動くため、同じ材質を1つにまとめる
     * o: { x, len, lids:枚数, floorY, id }
     */
    function buildTankCover(parent, mats, o) {
        const box = Z.makeBox;
        const tube = Z.makeCylinderBetween;
        const HZ = -0.98;                        // 開閉の軸（駆動側の縁）
        const HY = o.floorY + 0.83;
        const lw = o.len / o.lids;
        const lid = new THREE.Group();
        const fix = o.fixed || new THREE.Group();        // 動かない台座は槽の固定部品とまとめる
        const xs = [];
        for (let k = 0; k < o.lids; k++) {
            const lx = o.x - o.len / 2 + lw * (k + 0.5);
            // カバーの断面（山形）。原点を軸に置く
            const p = Z.makePlate([[0.98, 0], [-0.98, 0], [-0.80, 0.24], [0.80, 0.24]], lw - 0.06, mats.frpTank, 0, 0, 0);
            p.rotation.y = Math.PI / 2;
            p.position.set(lx, 0, 0.98);
            lid.add(p);
            for (let i = 0; i <= 4; i++) lid.add(box(0.045, 0.045, 1.52, mats.frpTank, lx - lw * 0.42 + lw * 0.21 * i, 0.258, 0.98));
            lid.add(box(lw * 0.86, 0.05, 0.05, mats.frameTeal, lx, 0.27, 0.42), box(lw * 0.86, 0.05, 0.05, mats.frameTeal, lx, 0.27, 1.54));
            lid.add(box(0.34, 0.035, 0.035, mats.frameTeal, lx, 0.12, 1.96), box(0.03, 0.035, 0.07, mats.frameTeal, lx - 0.15, 0.12, 1.93), box(0.03, 0.035, 0.07, mats.frameTeal, lx + 0.15, 0.12, 1.93));
            [-0.30, 0.30].forEach(function (q) {
                const ax = lx + lw * q;
                lid.add(box(0.09, 0.09, 0.88, mats.frameTeal, ax, 0.315, 0.17), box(0.07, 0.30, 0.10, mats.frameTeal, ax, 0.20, -0.22));
                fix.add(box(0.16, 0.76, 0.14, mats.frameTeal, ax - 0.13, o.floorY + 0.45, HZ - 0.20), box(0.24, 0.05, 0.24, mats.darkSteel, ax, o.floorY + 0.10, HZ - 0.24));
                xs.push(ax);
            });
        }
        Z.compactGroup(lid);
        if (!o.fixed) Z.compactGroup(fix);
        const pivot = new THREE.Group();
        pivot.position.set(0, HY, HZ);
        pivot.add(lid);
        // シリンダー（ロッドを引くと、軸の後ろに出た腕が下がってカバーが開く）
        const P1 = { y: o.floorY + 0.16, z: HZ - 0.24 };
        const ARM = { y: 0.10, z: -0.22 };
        const body = new THREE.Group();
        const rod = new THREE.Group();
        xs.forEach(function (x) {
            body.add(tube([x, 0, 0], [x, 0.42, 0], 0.045, mats.safetyOrange, 14), tube([x, 0.39, 0], [x, 0.44, 0], 0.055, mats.safetyOrange, 14));
            rod.add(tube([x, -0.50, 0], [x, 0, 0], 0.022, mats.workRoll, 12));
        });
        Z.compactGroup(body);
        Z.compactGroup(rod);
        const all = new THREE.Group();
        all.add(pivot, body, rod);
        if (!o.fixed) all.add(fix);
        Z.tagEquipment(all, o.id);
        parent.add(all);
        let open = -1;
        function setOpen(v) {
            const k = Z.clamp01(typeof v === 'number' && isFinite(v) ? v : 0);
            if (k === open) return;
            open = k;
            const a = -k * COVER_ANGLE;          // 操作側の縁が持ち上がる向き
            pivot.rotation.x = a;
            const c = Math.cos(a);
            const n = Math.sin(a);
            const y = HY + ARM.y * c - ARM.z * n;
            const z = HZ + ARM.y * n + ARM.z * c;
            const t = Math.atan2(z - P1.z, y - P1.y);
            body.position.set(0, P1.y, P1.z);
            body.rotation.x = t;
            rod.position.set(0, y, z);
            rod.rotation.x = t;
        }
        setOpen(0);
        return { group: all, setOpen: setOpen, getOpen: function () { return open; } };
    }

    /** 圧延機出側の防音カバー。操作側の壁に点検扉と窓、駆動側は電動機の軸が通る部分を開けておく */
    function buildExitCover(root, mats, housingMeshes) {
        const box = Z.makeBox;
        const C = COVER;
        const m = mats.tcmEnclosureMat.clone();
        const len = C.x1 - C.x0;
        const cx = (C.x0 + C.x1) / 2;
        const shell = new THREE.Group();
        const T = 0.10;
        // 天井と、丸みのある肩
        shell.add(box(len, T, C.z * 2 - 0.30, m, cx, C.top - T / 2, 0));
        [-1, 1].forEach(function (s) { shell.add(Z.makeXRoll(0.18, len, m, cx, C.top - 0.18, s * (C.z - 0.13), 20)); });
        // 操作側の壁。扉2枚の間口を残す
        const doors = [73.55, 75.95];
        const DW = 0.92;
        const DH = 2.10;
        const edges = [C.x0, doors[0] - DW / 2, doors[0] + DW / 2, doors[1] - DW / 2, doors[1] + DW / 2, C.x1];
        for (let i = 0; i < edges.length; i += 2) shell.add(box(edges[i + 1] - edges[i], DH, T, m, (edges[i] + edges[i + 1]) / 2, DH / 2, C.z));
        shell.add(box(len, C.top - 0.20 - DH, T, m, cx, (C.top - 0.20 + DH) / 2, C.z));
        // 駆動側の壁。シャーとピンチロールの電動機が通る所は上だけ
        shell.add(box(1.25, C.top - 0.20, T, m, C.x1 - 0.625, (C.top - 0.20) / 2, -C.z), box(len - 1.25, C.top - 0.20 - 2.75, T, m, C.x0 + (len - 1.25) / 2, (C.top - 0.20 + 2.75) / 2, -C.z));
        // 出側の端壁（板が通るすき間を残す）
        shell.add(box(T, C.top - 0.10 - C.slitHi, C.z * 2 - 0.1, m, C.x1 - T / 2, (C.top - 0.10 + C.slitHi) / 2, 0));
        [-1, 1].forEach(function (s) { shell.add(box(T, C.slitHi, C.z - C.slitZ, m, C.x1 - T / 2, C.slitHi / 2, s * (C.z + C.slitZ) / 2)); });
        shell.add(box(T, C.slitLo - 0.55, C.slitZ * 2, m, C.x1 - T / 2, (C.slitLo - 0.55) / 2, 0));
        Z.finishDetail(root, shell, 'pltcm_exit_cover');
        shell.traverse(function (o) { if (o.isMesh) housingMeshes.push(o); });
        // 扉・窓・取っ手・注意色の帯・目地（カバーと一緒に透ける）
        const trim = new THREE.Group();
        const own = {};
        const mat = function (key) { return own[key] || (own[key] = mats[key].clone()); };
        doors.forEach(function (x) {
            trim.add(box(DW - 0.03, DH - 0.03, 0.05, mat('panelPaint'), x, DH / 2, C.z), box(0.44, 0.52, 0.012, mat('frameBlue'), x, 1.55, C.z + 0.032));
            trim.add(box(0.03, 0.18, 0.05, mat('darkSteel'), x + 0.36, 1.02, C.z + 0.05), box(DW + 0.10, 0.05, 0.36, mat('darkSteel'), x, 0.10, C.z + 0.26));
        });
        trim.add(box(len, 0.13, 0.015, mat('safetyYellow'), cx, 2.92, C.z + 0.058));
        [73.0, 74.82, 76.62].forEach(function (x) { trim.add(box(0.012, C.top - 0.35, 0.012, mat('darkSteel'), x, (C.top - 0.35) / 2, C.z + 0.056)); });
        trim.add(box(1.10, 0.50, 0.012, mat('frameBlue'), 74.82, 2.45, C.z + 0.056));
        Z.finishDetail(root, trim, 'pltcm_exit_cover');
        trim.traverse(function (o) { if (o.isMesh) housingMeshes.push(o); });
        /** 表示・非表示の切替。隠している間は、クリックの対象にも影にもならない */
        let shown = true;
        const setVisible = function (flag) { shown = Boolean(flag); shell.visible = trim.visible = shown; return shown; };
        return Object.assign({ setVisible: setVisible, getVisible: function () { return shown; } }, COVER);
    }

    Z.PLTCM_EXIT_COVER = COVER;
    Z.buildTankCover = buildTankCover;
    Z.buildWeldTreatment = buildWeldTreatment;
    Z.buildPltcmExitCover = buildExitCover;
})(window);
