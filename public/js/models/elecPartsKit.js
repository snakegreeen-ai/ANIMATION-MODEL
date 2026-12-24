/**
 * V9 電気室：部品キット
 * ・createPartBatch : 箱・円柱・管・絵柄つきの面を1つの形状へまとめる（盤1面を少ない描画回数で描く）
 * ・createPanelKit  : 盤の中に、DINレール・配線ダクト・機器・配線を並べる
 * 盤の座標は、正面から見て右が +X、上が +Y、手前が +Z。原点は盤の底面中央。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    const linearCache = {};
    /** 画面の色（sRGB）を、頂点色として使う線形の値へ直す */
    function linear(hex) {
        if (!linearCache[hex]) {
            const c = new THREE.Color(hex).convertSRGBToLinear();
            linearCache[hex] = [c.r, c.g, c.b];
        }
        return linearCache[hex];
    }
    const WHITE = [1, 1, 1];

    function createPartBatch() {
        const P = [];
        const N = [];
        const U = [];
        const C = [];
        const I = [];
        const plain = 6 / 2048;             // 絵柄帳の白い部分
        let count = 0;

        function vert(x, y, z, nx, ny, nz, u, v, c) {
            P.push(x, y, z);
            N.push(nx, ny, nz);
            U.push(u, v);
            C.push(c[0], c[1], c[2]);
            return count++;
        }
        /** 4点の面。uv=[u0,v0,u1,v1] を省くと無地 */
        function quad(a, b, c, d, n, col, uv) {
            const t = uv || [plain, 1 - plain, plain, 1 - plain];
            const i = vert(a[0], a[1], a[2], n[0], n[1], n[2], t[0], t[1], col);
            vert(b[0], b[1], b[2], n[0], n[1], n[2], t[2], t[1], col);
            vert(c[0], c[1], c[2], n[0], n[1], n[2], t[2], t[3], col);
            vert(d[0], d[1], d[2], n[0], n[1], n[2], t[0], t[3], col);
            I.push(i, i + 1, i + 2, i, i + 2, i + 3);
        }
        function box(w, h, d, hex, x, y, z) {
            const c = linear(hex);
            const x0 = x - w / 2; const x1 = x + w / 2;
            const y0 = y - h / 2; const y1 = y + h / 2;
            const z0 = z - d / 2; const z1 = z + d / 2;
            quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], c);
            quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], c);
            quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], c);
            quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], c);
            quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], c);
            quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], c);
        }
        /** 絵柄つきの面。dir は面の向き（'z' '-z' 'x' '-x' 'y' '-y'） */
        function face(name, w, h, x, y, z, dir) {
            const uv = Z.getElecAtlas().cells[name];
            if (!uv) throw new Error('絵柄がありません: ' + name);
            const a = w / 2;
            const b = h / 2;
            if (!dir || dir === 'z') quad([x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z], [0, 0, 1], WHITE, uv);
            else if (dir === '-z') quad([x + a, y - b, z], [x - a, y - b, z], [x - a, y + b, z], [x + a, y + b, z], [0, 0, -1], WHITE, uv);
            else if (dir === 'x') quad([x, y - b, z + a], [x, y - b, z - a], [x, y + b, z - a], [x, y + b, z + a], [1, 0, 0], WHITE, uv);
            else if (dir === '-x') quad([x, y - b, z - a], [x, y - b, z + a], [x, y + b, z + a], [x, y + b, z - a], [-1, 0, 0], WHITE, uv);
            else if (dir === '-y') quad([x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [0, -1, 0], WHITE, uv);
            else quad([x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [0, 1, 0], WHITE, uv);
        }
        /** 円柱。axis は 'x' 'y' 'z' */
        function cyl(r, len, hex, x, y, z, axis, segs) {
            const c = linear(hex);
            const n = segs || 14;
            const map = axis === 'x' ? function (a, b, t) { return [t, a, b]; } : axis === 'z' ? function (a, b, t) { return [a, b, t]; } : function (a, b, t) { return [b, t, a]; };
            const base = count;
            for (let i = 0; i <= n; i++) {
                const a = i / n * Math.PI * 2;
                const nn = map(Math.cos(a), Math.sin(a), 0);
                [-len / 2, len / 2].forEach(function (t) {
                    const p = map(Math.cos(a) * r, Math.sin(a) * r, t);
                    vert(x + p[0], y + p[1], z + p[2], nn[0], nn[1], nn[2], plain, 1 - plain, c);
                });
            }
            for (let i = 0; i < n; i++) { const k = base + i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
            [-1, 1].forEach(function (s) {
                const nn = map(0, 0, s);
                const o = map(0, 0, s * len / 2);
                const m = vert(x + o[0], y + o[1], z + o[2], nn[0], nn[1], nn[2], plain, 1 - plain, c);
                for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; const p = map(Math.cos(a) * r, Math.sin(a) * r, s * len / 2); vert(x + p[0], y + p[1], z + p[2], nn[0], nn[1], nn[2], plain, 1 - plain, c); }
                for (let i = 0; i < n; i++) { if (s > 0) I.push(m, m + 1 + i, m + 2 + i); else I.push(m, m + 2 + i, m + 1 + i); }
            });
        }
        /** 折れ線に沿う管。角は bend[m] の半径で丸める */
        function tube(points, r, hex, bend, segs) {
            const path = roundCorners(points, bend === undefined ? r * 5 : bend);
            if (path.length < 2) return;
            const c = linear(hex);
            const n = segs || 6;
            let side = null;
            const base = count;
            path.forEach(function (p, i) {
                const a = path[Math.max(0, i - 1)];
                const b = path[Math.min(path.length - 1, i + 1)];
                const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
                if (!side) side = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
                const k = dotp(side, t);
                side = unit([side[0] - t[0] * k, side[1] - t[1] * k, side[2] - t[2] * k]);
                const up = cross(t, side);
                for (let j = 0; j <= n; j++) {
                    const q = j / n * Math.PI * 2;
                    const cs = Math.cos(q);
                    const sn = Math.sin(q);
                    const nx = side[0] * cs + up[0] * sn;
                    const ny = side[1] * cs + up[1] * sn;
                    const nz = side[2] * cs + up[2] * sn;
                    vert(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny, nz, plain, 1 - plain, c);
                }
            });
            for (let i = 0; i < path.length - 1; i++) {
                for (let j = 0; j < n; j++) {
                    const k = base + i * (n + 1) + j;
                    I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
                }
            }
        }
        function build() {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
            g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
            g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
            g.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
            g.computeBoundingSphere();
            return g;
        }
        return { box: box, face: face, cyl: cyl, tube: tube, quad: quad, build: build, isEmpty: function () { return count === 0; }, getCount: function () { return count; } };
    }

    function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function dotp(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function unit(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

    /** 折れ線の角を2次曲線で丸める。重なった点と非有限の点は除く */
    function roundCorners(points, radius) {
        const src = (Array.isArray(points) ? points : []).filter(function (p, i, list) {
            if (!Array.isArray(p) || !isFinite(p[0]) || !isFinite(p[1]) || !isFinite(p[2])) return false;
            const q = i ? list[i - 1] : null;
            return !q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-5;
        });
        if (src.length < 3 || !(radius > 0)) return src;
        const out = [src[0]];
        for (let i = 1; i < src.length - 1; i++) {
            const p = src[i];
            const a = src[i - 1];
            const b = src[i + 1];
            const la = Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
            const lb = Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]);
            const r = Math.min(radius, la * 0.48, lb * 0.48);
            const s = [0, 1, 2].map(function (k) { return p[k] + (a[k] - p[k]) * r / la; });
            const t = [0, 1, 2].map(function (k) { return p[k] + (b[k] - p[k]) * r / lb; });
            for (let j = 0; j <= 4; j++) {
                const u = j / 4;
                out.push([0, 1, 2].map(function (k) { return (1 - u) * (1 - u) * s[k] + 2 * u * (1 - u) * p[k] + u * u * t[k]; }));
            }
        }
        out.push(src[src.length - 1]);
        return out;
    }

    // ------------------------------------------------------------
    // 盤の中へ並べる機器の寸法（m）と絵柄
    // key: 解説用の部品の種類 / wire: 配線の種類と本数 [上側, 下側]
    // ------------------------------------------------------------
    const WIRES = {
        power: { r: 0.0042, colors: ['#b5332c', '#e9e9e4', '#2b5fa8'] },   // 赤・白・青（三相）
        ac: { r: 0.0024, colors: ['#d8b02c'] },                             // 制御用の交流
        dc: { r: 0.0022, colors: ['#3f7fcf'] },                             // 直流24V
        sig: { r: 0.0020, colors: ['#c9ced2', '#8f979c'] }                  // 信号
    };
    const D = function (key, face, w, h, d, body, kind, up, dn) { return Object.freeze({ key: key, face: face, w: w, h: h, d: d, body: body, kind: kind, up: up, dn: dn }); };
    const DEVICES = Object.freeze({
        ry: D('ry', 'ry_off', 0.030, 0.074, 0.070, '#2a2e32', 'dc', 4, 4),
        ryac: D('ry', 'ry_ac', 0.030, 0.074, 0.070, '#2a2e32', 'ac', 4, 4),
        rybig: D('ry', 'ry_big', 0.052, 0.090, 0.095, '#2a2e32', 'ac', 5, 5),
        timer: D('timer', 'timer', 0.040, 0.074, 0.080, '#2a2e32', 'ac', 3, 3),
        safety: D('safety', 'safety', 0.036, 0.130, 0.110, '#d8b41c', 'dc', 5, 5),
        iso: D('iso', 'iso', 0.026, 0.088, 0.085, '#2f5f8f', 'sig', 3, 3),
        spd: D('spd', 'spd', 0.040, 0.088, 0.060, '#d5d8d6', 'power', 3, 1),
        cp1: D('cp', 'cp1', 0.020, 0.084, 0.068, '#26292c', 'dc', 1, 1),
        cp2: D('cp', 'cp2', 0.038, 0.084, 0.068, '#26292c', 'ac', 2, 2),
        cp3: D('cp', 'cp3', 0.056, 0.084, 0.068, '#26292c', 'power', 3, 3),
        ffb30: D('ffb', 'ffb30', 0.075, 0.120, 0.075, '#2b2f33', 'power', 3, 3),
        ffb2p: D('ffb', 'ffb2p', 0.050, 0.105, 0.070, '#2b2f33', 'power', 2, 2),
        ffb100: D('ffb', 'ffb100', 0.090, 0.155, 0.080, '#2b2f33', 'power', 3, 3),
        ffb225: D('ffb', 'ffb225', 0.110, 0.190, 0.100, '#2b2f33', 'power', 3, 3),
        ffb400: D('ffb', 'ffb400', 0.150, 0.260, 0.125, '#2b2f33', 'power', 3, 3),
        elb: D('elb', 'elb', 0.090, 0.150, 0.080, '#33434a', 'power', 3, 3),
        mc: D('mc', 'mc', 0.078, 0.100, 0.100, '#33383d', 'power', 3, 3),
        thr: D('thr', 'thr', 0.078, 0.062, 0.085, '#2a2e32', 'power', 0, 3),
        fuseh: D('fuse', 'fuseh', 0.062, 0.092, 0.070, '#e4e2d7', 'power', 3, 3),
        fuseg: D('fuse', 'fuseg', 0.105, 0.055, 0.040, '#1f2326', 'dc', 5, 5),
        avr5: D('avr', 'avr5', 0.050, 0.140, 0.120, '#aeb4b7', 'dc', 3, 4),
        avr10: D('avr', 'avr10', 0.066, 0.140, 0.130, '#aeb4b7', 'dc', 3, 4),
        avr20: D('avr', 'avr20', 0.095, 0.140, 0.140, '#aeb4b7', 'dc', 3, 6),
        diode: D('diode', 'diode', 0.055, 0.092, 0.080, '#24282c', 'dc', 4, 2),
        tb: D('tb', 'tb', 0.150, 0.055, 0.045, '#d8d4c4', 'dc', 12, 12),
        tbsig: D('tb', 'tbk', 0.150, 0.055, 0.045, '#3a3f44', 'sig', 12, 12),
        tbac: D('tb', 'tb', 0.150, 0.055, 0.045, '#d8d4c4', 'ac', 12, 12),
        tbe: D('tbe', 'tbe', 0.075, 0.055, 0.045, '#4aa35c', 'ac', 0, 5),
        tbp: D('tb', 'tbp', 0.140, 0.080, 0.060, '#2a2e32', 'power', 3, 3),
        hub: D('hub', 'hub', 0.110, 0.060, 0.050, '#2f3a40', 'sig', 0, 6),
        mconv: D('mconv', 'mconv', 0.050, 0.075, 0.060, '#46525a', 'sig', 0, 2),
        nfil: D('nfil', 'nfil', 0.100, 0.078, 0.060, '#b9bfc2', 'power', 3, 3),
        ctr: D('ctr', 'ctr', 0.120, 0.092, 0.100, '#54402e', 'ac', 3, 4),
        inv_s: D('inv', 'inv_s', 0.110, 0.175, 0.140, '#4c5359', 'power', 0, 6),
        inv_m: D('inv', 'inv_m', 0.200, 0.320, 0.200, '#4c5359', 'power', 0, 6),
        inv_l: D('inv', 'inv_l', 0.330, 0.560, 0.260, '#4c5359', 'power', 0, 6),
        rio_com: D('rio', 'rio_com', 0.048, 0.105, 0.075, '#e7e8e4', 'sig', 0, 2),
        rio_di: D('rio', 'rio_di', 0.025, 0.105, 0.075, '#e7e8e4', 'dc', 0, 5),
        rio_do: D('rio', 'rio_do', 0.025, 0.105, 0.075, '#e7e8e4', 'dc', 0, 5),
        rio_ai: D('rio', 'rio_ai', 0.025, 0.105, 0.075, '#e7e8e4', 'sig', 0, 5)
    });
    const MODULES = Object.freeze({ ps: 'plc_ps', cpu: 'plc_cpu', red: 'plc_red', net: 'plc_net', di: 'plc_di', do: 'plc_do', dit: 'plc_ditb', dot: 'plc_dotb', ai: 'plc_ai', ao: 'plc_ao', cnt: 'plc_cnt', no: 'plc_blank' });
    const MODULE_KEY = { ps: 'plc_ps', cpu: 'plc_cpu', red: 'plc_cpu', net: 'plc_net', di: 'plc_di', dit: 'plc_di', do: 'plc_do', dot: 'plc_do', ai: 'plc_ai', ao: 'plc_ao', cnt: 'plc_cnt', no: 'plc_base' };

    const PLATE = '#ddd8c8';        // 盤内の中板（淡い黄色）
    const DUCT = '#c4cbce';

    /** 盤1面分の中身を組み立てる道具一式。w,h,d は盤の外形 */
    function createPanelKit(w, h, d, seedInit) {
        const m = createPartBatch();        // 樹脂・塗装・絵柄
        const s = createPartBatch();        // 金属（銅帯・レールなど）
        const la = createPartBatch();       // 点滅する表示灯（2組）
        const lb = createPartBatch();
        const parts = [];
        const overflow = [];
        let seed = Math.max(1, Math.floor(Number(seedInit) || 1));
        const rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        const zp = -d / 2 + 0.13;           // 中板の表面
        const half = w / 2 - 0.05;          // 中板の半幅

        /** 解説用に、部品の範囲を記録する */
        function mark(key, x, y, z, pw, ph, pd) { parts.push({ key: key, min: [x - pw / 2, y - ph / 2, z - pd / 2], max: [x + pw / 2, y + ph / 2, z + pd / 2] }); }
        /** 前面に絵柄を貼った箱。z0 は背面の位置 */
        function unitBox(key, faceName, x, y, z0, pw, ph, pd, body) {
            m.box(pw, ph, pd, body, x, y, z0 + pd / 2);
            m.face(faceName, pw * 0.985, ph * 0.99, x, y, z0 + pd + 0.0006);
            mark(key, x, y, z0 + pd / 2, pw, ph, pd);
        }
        /** 点滅する小さな表示灯 */
        function blink(x, y, z, size, hex) { (rnd() < 0.5 ? la : lb).box(size, size, 0.0006, hex || '#54ff92', x, y, z); }

        // ---- 中板・レール・ダクト ----
        function plate(y0, y1) {
            m.box(half * 2, y1 - y0, 0.004, PLATE, 0, (y0 + y1) / 2, zp - 0.002);
            [[-1, y0 + 0.03], [1, y0 + 0.03], [-1, y1 - 0.03], [1, y1 - 0.03]].forEach(function (p) { s.cyl(0.008, 0.006, '#a9afb3', p[0] * (half - 0.02), p[1], zp + 0.003, 'z', 8); });
        }
        function rail(x0, x1, y) {
            s.box(x1 - x0, 0.035, 0.0075, '#c9ced1', (x0 + x1) / 2, y, zp + 0.004);
            s.box(x1 - x0, 0.006, 0.004, '#e2e5e7', (x0 + x1) / 2, y + 0.0145, zp + 0.009);
            s.box(x1 - x0, 0.006, 0.004, '#e2e5e7', (x0 + x1) / 2, y - 0.0145, zp + 0.009);
        }
        function hduct(x0, x1, y) {
            m.box(x1 - x0, 0.045, 0.060, DUCT, (x0 + x1) / 2, y, zp + 0.030);
            const n = Math.max(1, Math.round((x1 - x0) / 0.30));
            for (let i = 0; i < n; i++) m.face('slots', (x1 - x0) / n, 0.045, x0 + (x1 - x0) * (i + 0.5) / n, y, zp + 0.0606);
            mark('duct', (x0 + x1) / 2, y, zp + 0.03, x1 - x0, 0.045, 0.06);
        }
        function vduct(x, y0, y1) {
            m.box(0.045, y1 - y0, 0.060, DUCT, x, (y0 + y1) / 2, zp + 0.030);
            m.box(0.014, y1 - y0, 0.002, '#d8dddf', x, (y0 + y1) / 2, zp + 0.061);
            mark('duct', x, (y0 + y1) / 2, zp + 0.03, 0.045, y1 - y0, 0.06);
        }
        /** 機器の端子から配線ダクトまでの線（番号札つき） */
        function leads(x, yEdge, yDuct, n, span, depth, kind) {
            const wr = WIRES[kind];
            if (!n || !wr || Math.abs(yDuct - yEdge) < 0.006) return;
            const z = zp + depth;
            for (let i = 0; i < n; i++) {
                const wx = x + (n > 1 ? span * (i / (n - 1) - 0.5) : 0);
                const c = wr.colors[i % wr.colors.length];
                const mid = (yEdge + yDuct) / 2;
                m.box(wr.r * 2, Math.abs(yDuct - yEdge), wr.r * 2, c, wx, mid, z);
                const dir = Math.sign(yDuct - yEdge);
                if (Math.abs(yDuct - yEdge) > 0.02) m.box(wr.r * 2.6, 0.009, wr.r * 2.6, '#f4f4ee', wx, yEdge + dir * 0.010, z);
            }
        }
        const isDevice = function (k) { return Object.prototype.hasOwnProperty.call(DEVICES, k); };

        /**
         * 横1列の機器。items は 機器名 / [機器名, 個数] / {plc:[モジュール名…]} / {gap:m}
         * yU・yD は上下のダクトの端（配線の行き先）
         */
        function row(x0, x1, y, items, yU, yD) {
            const list = [];
            items.forEach(function (it) {
                if (Array.isArray(it)) { for (let i = 0; i < it[1]; i++) list.push({ dev: it[0], tight: i > 0 }); } else if (typeof it === 'string') list.push({ dev: it }); else list.push(it);
            });
            const widthOf = function (it) { return it.plc ? 0.020 + it.plc.length * 0.0365 : it.gap ? it.gap : DEVICES[it.dev].w; };
            let total = 0;
            let loose = 0;
            list.forEach(function (it, i) { total += widthOf(it); if (i && !it.tight) loose += 1; else if (i) total += 0.0015; });
            const room = x1 - x0;
            if (total > room + 1e-6) overflow.push('列(y=' + y.toFixed(2) + ')が ' + ((total - room) * 1000).toFixed(0) + ' mm はみ出しています');
            const gap = Math.min(0.045, Math.max(0, (room - total) / Math.max(1, loose + 1)));
            let x = x0 + (room - total - gap * loose) / 2;
            rail(x0, x1, y);
            list.forEach(function (it, i) {
                if (i) x += it.tight ? 0.0015 : gap;
                const iw = widthOf(it);
                if (it.plc) plcBase(x + iw / 2, y, it.plc, yD);
                else if (!it.gap && isDevice(it.dev)) device(it.dev, x + iw / 2, y, yU, yD);
                x += iw;
            });
        }
        function device(name, x, y, yU, yD) {
            const t = DEVICES[name];
            const on = name === 'ry' && rnd() < 0.5;
            unitBox(t.key, on ? 'ry_on' : t.face, x, y, zp + 0.008, t.w, t.h, t.d, t.body);
            const zw = t.d * 0.72;
            if (isFinite(yU)) leads(x, y + t.h / 2 - 0.004, yU, t.up, t.w * 0.72, zw, t.kind);
            if (isFinite(yD)) leads(x, y - t.h / 2 + 0.004, yD, t.dn, t.w * 0.72, zw, t.kind);
            if (t.key === 'hub' || t.key === 'rio') for (let i = 0; i < 3; i++) blink(x - t.w * 0.25 + i * t.w * 0.2, y + t.h * 0.28, zp + 0.010 + t.d, 0.0026);
        }
        /** PLCのベース（母線板）と、差し込んだモジュール */
        function plcBase(x, y, mods, yD) {
            const mw = 0.0365;
            const bw = 0.020 + mods.length * mw;
            const mh = 0.112;
            m.box(bw, mh * 0.94, 0.024, '#2c3136', x, y, zp + 0.020);
            mark('plc_base', x, y, zp + 0.020, bw, mh * 0.94, 0.024);
            mods.forEach(function (k, i) {
                const mx = x - bw / 2 + 0.010 + mw * (i + 0.5);
                const depth = k === 'no' ? 0.060 : 0.098;
                const z0 = zp + 0.032;
                m.box(mw * 0.95, mh, depth, '#454b51', mx, y, z0 + depth / 2);
                m.face(MODULES[k] || 'plc_blank', mw * 0.94, mh * 0.99, mx, y, z0 + depth + 0.0006);
                mark(MODULE_KEY[k] || 'plc_base', mx, y, z0 + depth / 2, mw * 0.95, mh, depth);
                const zf = z0 + depth + 0.0012;
                if (k === 'di' || k === 'do' || k === 'dit' || k === 'dot') {
                    for (let j = 0; j < 5; j++) blink(mx + mw * 0.94 * ((11 + Math.floor(rnd() * 8) * 10) / 92 - 0.5), y + mh * (0.5 - (30 + Math.floor(rnd() * 4) * 11) / 256), zf, 0.0021);
                }
                if (k === 'net') blink(mx - 0.012, y + mh * 0.367, zf, 0.0026, '#ffc04a');
                // 入出力モジュールの前面から下のダクトへ下りる線の束
                if (isFinite(yD) && k !== 'no' && k !== 'red') {
                    const flat = k === 'di' || k === 'do' || k === 'cnt';
                    const y1 = y - mh * 0.30;
                    if (flat) {
                        m.box(mw * 0.52, y1 - yD, 0.006, k === 'cnt' ? '#2b2f33' : '#8d979d', mx, (y1 + yD) / 2, zf + 0.010);
                        m.box(mw * 0.42, 0.034, 0.016, '#22262a', mx, y1 + 0.006, zf + 0.008);
                    } else {
                        const c = k === 'net' || k === 'cpu' ? ['#2f6db5', '#d9c21f'] : k === 'ps' ? ['#b5332c', '#e9e9e4', '#3fa05a'] : k === 'ai' || k === 'ao' ? ['#c9ced2', '#8f979c'] : ['#3f7fcf'];
                        const n = k === 'net' || k === 'cpu' ? 2 : k === 'ps' ? 3 : 6;
                        for (let j = 0; j < n; j++) m.box(0.0036, y1 - yD, 0.0036, c[j % c.length], mx + mw * 0.6 * ((j + 0.5) / n - 0.5), (y1 + yD) / 2, zf + 0.004);
                    }
                }
            });
        }

        /**
         * 標準の内部配置。ducts は横ダクトの高さ（上から順）、rows は各段の機器。
         * 左右に縦ダクトを通し、段ごとにレールへ機器を並べる。
         */
        function grid(ducts, rows) {
            const top = ducts[0];
            const bot = ducts[ducts.length - 1];
            plate(bot - 0.06, top + 0.05);
            const xv = half - 0.030;
            vduct(-xv, bot - 0.022, top + 0.022);
            vduct(xv, bot - 0.022, top + 0.022);
            ducts.forEach(function (y) { hduct(-xv + 0.0225, xv - 0.0225, y); });
            rows.forEach(function (items, i) {
                if (!items || i >= ducts.length - 1) return;
                const yU = ducts[i] - 0.0225;
                const yD = ducts[i + 1] + 0.0225;
                row(-xv + 0.030, xv - 0.030, (yU + yD) / 2, items, yU, yD);
            });
        }

        // ---- 盤に共通の付属品 ----
        /** 底のケーブル引込み口（防火処理材・ケーブルの立上り）。cables = [[色, 半径, 本数, 行き先の高さ], …] */
        function gland(cables) {
            m.box(half * 1.8, 0.03, d * 0.55, '#7d8489', 0, 0.115, 0);
            m.box(half * 1.6, 0.03, d * 0.40, '#a4553a', 0, 0.130, 0);          // 耐火シール材
            mark('seal', 0, 0.13, 0, half * 1.6, 0.03, d * 0.40);
            let i = 0;
            const total = cables.reduce(function (a, c) { return a + c[2]; }, 0);
            cables.forEach(function (c) {
                for (let k = 0; k < c[2]; k++) {
                    const x = half * 1.4 * ((i + 0.5) / total - 0.5);
                    i += 1;
                    m.tube([[x, 0.10, 0.02], [x, 0.24, 0.02], [x * 1.05, 0.34, zp + 0.05], [x * 1.05, Math.max(0.36, c[3]), zp + 0.04]], c[1], c[0], 0.05, 6);
                    s.box(c[1] * 3.2, 0.012, 0.014, '#b9bfc3', x * 1.05, 0.40, zp + 0.045);
                }
            });
        }
        function light() {
            m.box(half * 1.2, 0.022, 0.05, '#e8eaec', 0, h - 0.075, d / 2 - 0.10);
            m.face('light', half * 1.1, 0.018, 0, h - 0.075, d / 2 - 0.0745);
            mark('light', 0, h - 0.075, d / 2 - 0.10, half * 1.2, 0.022, 0.05);
        }
        /** 接地母線（銅帯）と緑の接地線 */
        function earth(y) {
            s.box(half * 1.7, 0.028, 0.006, '#c98a55', 0, y, zp + 0.012);
            for (let i = 0; i < 8; i++) s.cyl(0.006, 0.010, '#d7dbde', half * 1.5 * (i / 7 - 0.5), y, zp + 0.020, 'z', 6);
            for (let i = 0; i < 4; i++) m.box(0.006, 0.05, 0.006, '#3fa05a', half * 1.5 * ((i * 2 + 0.5) / 7 - 0.5), y + 0.034, zp + 0.018);
            mark('earth', 0, y, zp + 0.012, half * 1.7, 0.03, 0.02);
        }
        /** 三相の銅帯（縦または横） */
        function busbar(vertical, a0, a1, pos, z, pitch, bw) {
            ['#b5332c', '#e9e9e4', '#2b5fa8'].forEach(function (c, i) {
                const p = pos + (i - 1) * pitch;
                const len = a1 - a0;
                const mid = (a0 + a1) / 2;
                if (vertical) { s.box(bw, len, 0.010, '#cf8d58', p, mid, z); m.box(bw * 1.08, 0.05, 0.013, c, p, a1 - 0.06, z); m.box(bw * 1.08, 0.05, 0.013, c, p, a0 + 0.06, z); } else { s.box(len, bw, 0.010, '#cf8d58', mid, p, z); m.box(0.05, bw * 1.08, 0.013, c, a0 + 0.06, p, z); m.box(0.05, bw * 1.08, 0.013, c, a1 - 0.06, p, z); }
                [0.22, 0.78].forEach(function (k) { const q = a0 + len * k; m.cyl(0.016, 0.05, '#7a3f2a', vertical ? p : q, vertical ? q : p, z - 0.030, 'z', 10); });
            });
            if (vertical) mark('bus', pos, (a0 + a1) / 2, z, pitch * 2 + bw, a1 - a0, 0.03);
            else mark('bus', (a0 + a1) / 2, pos, z, a1 - a0, pitch * 2 + bw, 0.03);
        }
        /** 円形の換気扇 */
        function fan(x, y, z, r) {
            m.box(r * 2.2, r * 2.2, 0.05, '#2a2e32', x, y, z);
            m.cyl(r, 0.004, '#0e1012', x, y, z + 0.026, 'z', 20);
            for (let i = 0; i < 3; i++) s.box(r * 1.9, 0.004, 0.003, '#aeb4b7', x, y + (i - 1) * r * 0.55, z + 0.030);
            m.cyl(r * 0.28, 0.008, '#4a5056', x, y, z + 0.031, 'z', 12);
            mark('fan', x, y, z, r * 2.2, r * 2.2, 0.06);
        }
        /** 碍子（がいし）。沿面のひだ付き */
        function insulator(x, y, z, r, len, hex) {
            const c = hex || '#8a4630';
            m.cyl(r * 0.62, len, c, x, y, z, 'y', 14);
            const n = Math.max(2, Math.round(len / 0.035));
            for (let i = 0; i < n; i++) m.cyl(r, 0.010, c, x, y - len / 2 + len * (i + 0.5) / n, z, 'y', 16);
        }
        /** 19インチラックの機器（前面=枠の面） */
        function rack(y, units, faceName, key, z1) {
            const rh = 0.0444 * units;
            const z = z1 === undefined ? d / 2 - 0.10 : z1;
            unitBox(key, faceName, 0, y + rh / 2, z - 0.55 * d, 0.46, rh - 0.002, 0.55 * d, '#2b3035');
            [-0.236, 0.236].forEach(function (x) { m.box(0.014, rh - 0.003, 0.004, '#4a5056', x, y + rh / 2, z + 0.001); });
            for (let i = 0; i < 2; i++) blink(0.18 + i * 0.014, y + rh * 0.5, z + 0.0014, 0.0034, i ? '#54b8ff' : '#54ff92');
        }

        function finish() {
            const geo = function (b) { return b.isEmpty() ? null : b.build(); };
            return { matte: geo(m), metal: geo(s), ledA: geo(la), ledB: geo(lb), parts: parts, overflow: overflow };
        }
        return {
            w: w, h: h, d: d, half: half, zp: zp, m: m, s: s, rnd: rnd, mark: mark, unitBox: unitBox, blink: blink,
            plate: plate, rail: rail, hduct: hduct, vduct: vduct, leads: leads, row: row, device: device, plcBase: plcBase, grid: grid,
            gland: gland, light: light, earth: earth, busbar: busbar, fan: fan, insulator: insulator, rack: rack, finish: finish
        };
    }

    let shared = null;
    /** 電気室で共有する材質 */
    function getElecMaterials() {
        if (shared) return shared;
        const atlas = Z.getElecAtlas();
        shared = Object.freeze({
            matte: new THREE.MeshStandardMaterial({ map: atlas.map, emissiveMap: atlas.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.15, vertexColors: true, roughness: 0.60, metalness: 0.02 }),
            metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.82 }),
            ledA: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
            ledB: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
        });
        return shared;
    }

    Z.createPartBatch = createPartBatch;
    Z.createPanelKit = createPanelKit;
    Z.roundCorners = roundCorners;
    Z.getElecMaterials = getElecMaterials;
    Z.ELEC_DEVICES = DEVICES;
})(window);
