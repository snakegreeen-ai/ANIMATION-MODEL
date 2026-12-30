/**
 * V9 電気室：盤の外箱・扉・開閉
 * ・外箱と扉の形は、盤の種類ごとに1度だけ作って全部の棟で共有する
 * ・中身は、その盤の扉を初めて開いた時に作る（起動時間と描画負荷を増やさない）
 * 盤の座標は elecPartsKit.js と同じ（正面が +Z、原点は底面中央）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    const COLORS = {
        hv: { body: '#b3b9b5', door: '#bcc2be', inner: '#cdd1cd' },
        ctl: { body: '#cdc6b4', door: '#d4cdbb', inner: '#e6e2d6' },
        drv: { body: '#b9bfc3', door: '#c2c8cc', inner: '#dfe3e5' },
        mcc: { body: '#c3bdab', door: '#cdc6b4', inner: '#e6e2d6' },
        tr: { body: '#b3b9b5', door: '#bcc2be', inner: '#cdd1cd' },
        rack: { body: '#2b3035', door: '#23282c', inner: '#3a4147' },
        ups: { body: '#cfd2d0', door: '#d9dcda', inner: '#e6e8e6' }
    };
    const TH = 0.022;               // 板の厚さ
    const OPEN_WIDE = 1.95;         // 1面だけ開く時の角度（約112度）
    const OPEN_ROW = 1.60;          // 全部を開く時の角度（約92度。隣の扉に当たらない）

    /** 扉の並び。[左端, 右端, 下端, 上端, 蝶番の側(-1:左 +1:右)] */
    function doorLayout(type, w, h) {
        const look = Z.ELEC_PANEL_TYPES[type].look;
        const a = -w / 2 + 0.006;
        const b = w / 2 - 0.006;
        const y0 = 0.10;
        const y1 = h - 0.012;
        if (look === 'mcc') {
            const out = [];
            for (let i = 0; i < 5; i++) out.push([a, b, 0.160 + i * 0.415, 0.160 + (i + 1) * 0.415 - 0.006, -1]);
            return out;
        }
        if (type === 'hv_fd') return [[a, b, y0, 1.20, -1], [a, b, 1.21, y1, -1]];
        // 高圧盤は、主回路の区画と上部の低圧制御室で扉を分ける
        if (look === 'hv' && type !== 'lv_in' && type !== 'hv_sc') {
            const m = type.indexOf('hhv') === 0 ? 1.72 : 1.68;
            return [[a, -0.003, y0, m - 0.004, -1], [0.003, b, y0, m - 0.004, 1], [a, b, m + 0.004, y1, -1]];
        }
        if (w >= 0.88) return [[a, -0.003, y0, y1, -1], [0.003, b, y0, y1, 1]];
        return [[a, b, y0, y1, -1]];
    }

    /** 扉の表面の計器・表示灯・銘板。u,v は扉の中心からの位置 */
    function dressDoor(m, s, type, i, dw, dh, z, hinge) {
        const look = Z.ELEC_PANEL_TYPES[type].look;
        const top = dh / 2;
        const f = function (name, w, h, x, y, depth) {
            const d = depth || 0.012;
            m.box(w, h, d, '#22262a', x, y, z + d / 2);
            m.face(name, w * 0.98, h * 0.98, x, y, z + d + 0.0006);
        };
        const handle = function (y) {
            const x = -hinge * (dw / 2 - 0.045);
            s.box(0.030, 0.17, 0.014, '#8f969a', x, y, z + 0.007);
            s.box(0.018, 0.11, 0.020, '#d3d7d9', x, y - 0.01, z + 0.022);
        };
        const louver = function (y, h) { m.face('louver', dw * 0.56, h, 0, y, z + 0.0008); };
        if (look === 'mcc') { m.face('mccu', Math.min(dw * 0.88, 0.52), 0.24, 0, 0.03, z + 0.0008); s.box(0.03, 0.05, 0.016, '#8f969a', dw / 2 - 0.03, -0.12, z + 0.008); if (i === 4) f('np_mcc', 0.28, 0.045, -0.08, top - 0.030, 0.003); return; }
        if (look === 'rack') {
            const nx = 5;
            const ny = Math.round(dh / (dw / nx));
            for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) m.face('mesh', dw * 0.90 / nx, dh * 0.94 / ny, dw * 0.90 * ((a + 0.5) / nx - 0.5), dh * 0.94 * ((b + 0.5) / ny - 0.5), z + 0.0008);
            f('np_' + type, 0.24, 0.038, 0, top - 0.035, 0.004);
            handle(0);
            return;
        }
        const plateY = top - 0.10;
        const main = i === 0;
        if (look === 'hv') {
            if (type === 'hv_fd' || type === 'lv_in' || type === 'hv_sc') {
                if (type === 'hv_fd' || main) f('np_' + type, Math.min(0.40, dw * 0.82), 0.062, 0, plateY, 0.004);
                f(type === 'lv_in' ? 'mmeter' : 'prelay', type === 'lv_in' ? 0.13 : 0.14, type === 'lv_in' ? 0.13 : 0.17, -0.08, plateY - 0.17);
                f('lamps', 0.18, 0.06, type === 'hv_fd' ? 0.16 : -0.03, plateY - (type === 'hv_fd' ? 0.12 : 0.32));
                f('btns', 0.14, 0.062, type === 'hv_fd' ? 0.16 : -0.03, plateY - (type === 'hv_fd' ? 0.22 : 0.42));
                if (type !== 'lv_in') m.face('warnhv', 0.10, 0.11, 0, -dh * 0.18, z + 0.0008);
                handle(0);
                return;
            }
            if (i === 2) {
                f('np_' + type, 0.42, 0.066, 0, top - 0.065, 0.004);
                f('prelay', 0.155, 0.186, -0.24, top - 0.24, 0.03);
                f('vm', 0.12, 0.12, -0.06, top - 0.21, 0.02);
                f('am', 0.12, 0.12, 0.08, top - 0.21, 0.02);
                f('lamps', 0.22, 0.073, 0.0, top - 0.36);
                f('btns', 0.16, 0.071, 0.23, top - 0.36);
                handle(-0.12);
            } else {
                m.face('warnhv', 0.12, 0.13, 0, dh * 0.24, z + 0.0008);
                if (type === 'hhv_in' || type === 'hhv_fd' || type === 'hv_in' || type === 'hv_st') { m.box(0.24, 0.20, 0.010, '#22262a', 0, 0.12, z + 0.005); m.face('vcb', 0.22, 0.18, 0, 0.12, z + 0.0106); }
                louver(-dh / 2 + 0.16, 0.18);
                handle(-0.10);
            }
            return;
        }
        if (look === 'tr') {
            if (main) f('np_tr', 0.40, 0.064, 0, plateY, 0.004);
            else { f('mmeter', 0.13, 0.13, 0, plateY - 0.06); }
            m.face('warnhv', 0.13, 0.14, 0, 0.42, z + 0.0008);
            [-0.62, -0.30].forEach(function (y) { [-0.24, 0.24].forEach(function (x) { m.face('louver', 0.40, 0.26, x, y, z + 0.0008); }); });
            handle(0.05);
            return;
        }
        if (look === 'ups') {
            if (main) { f('np_' + type, Math.min(0.40, dw * 0.86), 0.060, 0, plateY, 0.004); if (type === 'ups') f('upsf', 0.24, 0.20, 0, plateY - 0.22, 0.016); } else if (type === 'ups') f('lamps', 0.24, 0.08, 0, plateY - 0.14);
            louver(-dh / 2 + 0.30, 0.40);
            louver(0.05, 0.30);
            handle(-0.02);
            return;
        }
        // 制御盤・ドライブ盤
        if (main) f('np_' + type, Math.min(0.42, dw * 0.84), 0.066, 0, plateY, 0.004);
        const cx = 0;
        if (type === 'drv_ctl' || type === 'plc_cpu' || type === 'plc_hs') f('tpanel', 0.30, 0.21, cx, plateY - 0.22, 0.020);
        else if (type === 'inst') f('scr_wave', 0.28, 0.20, cx, plateY - 0.21, 0.020);
        else if (type === 'prot') { f('prelay', 0.155, 0.186, -0.18, plateY - 0.20, 0.03); f('prelay', 0.155, 0.186, 0.02, plateY - 0.20, 0.03); f('mmeter', 0.12, 0.12, 0.20, plateY - 0.17, 0.02); }
        else if (type === 'dist' || type === 'dist100' || type === 'dcps') { f('vm', 0.12, 0.12, -0.08, plateY - 0.16, 0.02); f('am', 0.12, 0.12, 0.08, plateY - 0.16, 0.02); }
        else if (type === 'vvvf') [[-0.16, -0.16], [0.04, -0.16], [-0.16, -0.32], [0.04, -0.32]].forEach(function (p) { f('mmeter', 0.12, 0.12, p[0], plateY + p[1], 0.016); });
        else if ((type === 'drv_conv' || type === 'drv_inv' || type === 'drv_wcu') && main) f('mmeter', 0.13, 0.13, 0, plateY - 0.18, 0.02);
        else if (type === 'safety') { f('estop', 0.12, 0.12, 0, plateY - 0.20, 0.03); }
        f('lamps', 0.21, 0.07, cx, plateY - 0.46);
        if (type.indexOf('drv') === 0 || type === 'vvvf') { m.face('warnlv', 0.12, 0.06, 0, 0.16, z + 0.0008); louver(-dh / 2 + 0.26, 0.34); louver(-0.18, 0.24); } else louver(-dh / 2 + 0.18, 0.18);
        handle(-0.02);
    }

    const shapes = {};
    /** 外箱と扉の形（種類ごとに1度だけ作る） */
    function getShapes(type) {
        if (shapes[type]) return shapes[type];
        const t = Z.ELEC_PANEL_TYPES[type];
        const w = t.size[0];
        const h = t.size[1];
        const d = t.size[2];
        const c = COLORS[t.look];
        const body = Z.createPartBatch();
        const bodyD = d - TH;           // 前面から扉の厚さ分だけ下げる
        const zc = -TH / 2;
        body.box(w - 0.006, 0.10, bodyD - 0.02, '#2b3034', 0, 0.05, zc);                          // 土台
        [-1, 1].forEach(function (s) { body.box(TH, h - 0.10, bodyD, c.body, s * (w / 2 - TH / 2 - 0.003), 0.10 + (h - 0.10) / 2, zc); });
        body.box(w - 0.006, TH, bodyD, c.body, 0, h - TH / 2, zc);
        body.box(w - 0.006, h - 0.10, TH, c.inner, 0, 0.10 + (h - 0.10) / 2, -d / 2 + TH / 2);
        body.box(w - 0.05, 0.012, bodyD - 0.02, c.inner, 0, 0.106, zc);
        // 正面の枠と、上面のつり上げ金具・換気口
        body.box(w - 0.05, 0.05, 0.03, c.body, 0, h - 0.047, d / 2 - TH - 0.016);
        if (t.look !== 'rack') {
            [-1, 1].forEach(function (s) { body.cyl(0.020, 0.030, '#8f969a', s * (w / 2 - 0.08), h + 0.015, 0, 'y', 10); });
            body.box(w * 0.5, 0.06, d * 0.36, c.body, 0, h + 0.03, -d * 0.1);
        }
        const doors = doorLayout(type, w, h).map(function (q, i) {
            const m = Z.createPartBatch();
            const s = Z.createPartBatch();
            const dw = q[1] - q[0];
            const dh = q[3] - q[2];
            const off = -q[4] * dw / 2;                 // 蝶番を原点にした時の、扉の中心
            const shift = function (b) {
                return {
                    box: function (a, e, f, col, x, y, z) { b.box(a, e, f, col, x + off, y, z); },
                    face: function (n, a, e, x, y, z, dir) { b.face(n, a, e, x + off, y, z, dir); }
                };
            };
            const M = shift(m);
            const S = shift(s);
            M.box(dw, dh, TH * 0.8, c.door, 0, 0, TH * 0.5);
            [-1, 1].forEach(function (k) { M.box(0.014, dh - 0.02, 0.022, c.inner, k * (dw / 2 - 0.014), 0, -0.010); M.box(dw - 0.03, 0.014, 0.022, c.inner, 0, k * (dh / 2 - 0.014), -0.010); });
            // 扉の裏：図面入れ・配線・補強
            if (t.look !== 'rack' && t.look !== 'mcc' && dh > 1.0) {
                M.box(Math.min(0.30, dw * 0.7), 0.24, 0.026, '#8f9ba3', 0, -dh * 0.18, -0.014);
                M.face('sheet', Math.min(0.27, dw * 0.62), 0.19, 0, -dh * 0.18 + 0.05, -0.0276, '-z');
                M.box(0.022, dh * 0.42, 0.020, '#c4cbce', q[4] * (dw / 2 - 0.05), dh * 0.22, -0.012);
            }
            if (t.look === 'ctl' && dh > 1.5) { M.box(0.22, 0.10, 0.05, '#d8d4c4', 0, dh * 0.24, -0.028); M.face('tb', 0.20, 0.06, 0, dh * 0.24, -0.0540, '-z'); }
            dressDoor(M, S, type, i, dw, dh, TH * 0.9, q[4]);
            return { matte: m.build(), metal: s.isEmpty() ? null : s.build(), x: q[4] < 0 ? q[0] : q[1], y: (q[2] + q[3]) / 2, z: d / 2 - TH, side: q[4] };
        });
        shapes[type] = { size: t.size, body: body.build(), doors: doors };
        return shapes[type];
    }

    const interiors = {};
    /** 盤の中身（種類と型ごとに1度だけ作る） */
    function getInterior(type, variant) {
        const key = type + ':' + variant;
        if (interiors[key]) return interiors[key];
        const draw = Z.ELEC_POWER_PATTERNS[type] || Z.ELEC_CONTROL_PATTERNS[type];
        const size = Z.ELEC_PANEL_TYPES[type].size;
        const kit = Z.createPanelKit(size[0], size[1], size[2], 11 + variant * 37 + type.length);
        draw(kit, variant);
        interiors[key] = kit.finish();
        return interiors[key];
    }

    const own = function (mesh, noPick) {
        // 盤は選択時に青く光らせず、薄くもしない（枠線と扉の開きで示す）
        mesh.userData.noTint = true;
        mesh.userData.noDim = true;
        if (noPick) mesh.userData.noPick = true;
        return mesh;
    };

    /** 盤1面。def は electricalData.js の盤データ */
    function createPanel(def) {
        const mats = Z.getElecMaterials();
        const sh = getShapes(def.type);
        const group = new THREE.Group();
        group.position.set(def.x, def.y, def.z);
        const body = own(new THREE.Mesh(sh.body, mats.matte));
        body.receiveShadow = true;
        group.add(body);
        const pivots = sh.doors.map(function (dr) {
            const p = new THREE.Group();
            p.position.set(dr.x, dr.y, dr.z);
            p.userData.side = dr.side;
            const a = own(new THREE.Mesh(dr.matte, mats.matte));
            a.receiveShadow = true;
            a.userData.isDoor = true;       // 開いた扉をクリックした時は、奥の部品を選ばない
            p.add(a);
            if (dr.metal) p.add(own(new THREE.Mesh(dr.metal, mats.metal), true));
            group.add(p);
            return p;
        });
        let inner = null;
        let parts = null;
        let open = 0;
        let target = 0;
        let angle = OPEN_WIDE;

        function ensureInner() {
            if (inner) return;
            const g = getInterior(def.type, def.variant);
            parts = g.parts;
            inner = new THREE.Group();
            ['matte', 'metal', 'ledA', 'ledB'].forEach(function (k) {
                if (!g[k]) return;
                const mesh = own(new THREE.Mesh(g[k], mats[k]), true);
                mesh.receiveShadow = k === 'matte' || k === 'metal';
                mesh.name = k;
                inner.add(mesh);
            });
            group.add(inner);
        }
        function apply() {
            const e = open * open * (3 - 2 * open);
            pivots.forEach(function (p) { p.rotation.y = p.userData.side * e * angle; });
            if (inner) inner.visible = open > 0.004;
        }

        return {
            id: def.id, def: def, group: group, size: sh.size,
            /** 扉を開閉する。wide は1面だけを大きく開く時 */
            setOpen: function (flag, wide, now) {
                target = flag ? 1 : 0;
                if (flag) { ensureInner(); angle = wide ? OPEN_WIDE : OPEN_ROW; }
                if (now) open = target;
                apply();
            },
            isOpen: function () { return target === 1; },
            getOpenRatio: function () { return open; },
            /** 動いた時だけ true */
            update: function (dt) {
                if (open === target) return false;
                const step = (typeof dt === 'number' && dt > 0 ? dt : 0) / 0.7;     // NaNや負の時間では動かさない
                open = open < target ? Math.min(target, open + step) : Math.max(target, open - step);
                apply();
                return true;
            },
            blink: function (a, b) {
                if (!inner || !inner.visible) return;
                inner.children.forEach(function (m) { if (m.name === 'ledA') m.visible = a; else if (m.name === 'ledB') m.visible = b; });
            },
            /** 中の部品の一覧（扉をまだ開いていない盤でも使える） */
            getParts: function () { return parts || getInterior(def.type, def.variant).parts; }
        };
    }

    const box3 = new THREE.Box3();
    const hit = new THREE.Vector3();
    /** 盤の座標に直した視線が最初に当たる部品。無ければ -1 */
    function pickPart(parts, ray) {
        let best = -1;
        let bestD = Infinity;
        for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            box3.min.fromArray(p.min);
            box3.max.fromArray(p.max);
            if (!ray.intersectBox(box3, hit)) continue;
            const d = hit.distanceTo(ray.origin);
            // 同じ位置に重なる時は、小さい方（手前に載っている部品）を選ぶ
            if (d < bestD - 0.004) { best = i; bestD = d; }
        }
        return best;
    }

    Z.elecCabinetKit = Object.freeze({ createPanel: createPanel, pickPart: pickPart, getInterior: getInterior, getShapes: getShapes });
})(window);
