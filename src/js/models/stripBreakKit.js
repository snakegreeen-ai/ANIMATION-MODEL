/**
 * V30 板破断の造形：圧延機の出口に残る板、折れ重なったかたまり、切れてリール側に残る板、屑箱
 * o: { line, y: パスラインの高さ, path: 板の通り道の点列（上流→下流）, thick }。流れの向きが変わるラインは setPath() で差し替える
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const clamp01 = function (v) { return v > 0 ? (v < 1 ? v : 1) : 0; };

    /** 通り道の上で、X が x になる所までの長さ（X が一方向へ進む範囲で使う） */
    function lengthAt(path, x, dir) {
        let s = 0;
        for (let i = 1; i < path.length; i++) {
            const a = path[i - 1];
            const b = path[i];
            const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if ((b[0] - x) * dir >= 0 && (a[0] - x) * dir <= 0 && Math.abs(b[0] - a[0]) > 1e-9) return s + d * (x - a[0]) / (b[0] - a[0]);
            s += d;
        }
        return s;
    }
    /** 折れ重なった板。k: 0〜1 で大きくなる。[流れ方向, 高さ] の点列 */
    function tangle(w, h, k, n) {
        const out = [];
        const loops = 5.5;
        for (let i = 0; i <= n; i++) {
            const u = i / n;
            const a = u * loops * Math.PI * 2;
            const env = Math.min(1, u * 5) * k;
            out.push([w * u * (1 - 0.35 * k) + 0.20 * env * Math.sin(a + 0.5 * Math.sin(u * 9)), 0.02 + env * (h * Math.sin(Math.PI * Math.min(1, u * 1.05)) * 0.55 + 0.17 * (1 - Math.cos(a * 0.92)) + 0.05 * Math.sin(u * 31))]);
        }
        return out;
    }
    /** ちぎれた端のぎざぎざ */
    function tornEdge(mats, width) {
        const s = new THREE.Shape();
        const cut = [0.05, 0.13, 0.03, 0.17, 0.09, 0.20, 0.06, 0.12, 0.02, 0.15, 0.07];
        s.moveTo(-0.01, -width / 2);
        cut.forEach(function (v, i) { s.lineTo(v, -width / 2 + width * i / (cut.length - 1)); });
        s.lineTo(-0.01, width / 2);
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
        g.rotateX(Math.PI / 2);
        g.translate(0, 0.006, 0);
        const m = new THREE.Mesh(g, mats.stripSteel);
        m.castShadow = true;
        const u = new THREE.Group();
        u.add(m);
        return u;
    }

    function createStripBreak(root, mats, o) {
        const D = Z.STRIP_BREAK.LINES[o.line];
        const W = o.width || 1.24;
        const plain = Object.assign({}, mats, { stripLine: null });
        const g = new THREE.Group();
        g.name = 'broken_strip_' + o.line;
        g.visible = false;
        root.add(g);
        const up = Z.createStrip(plain, 160, o.thick, W);
        const tail = Z.createStrip(plain, 160, o.thick, W);
        const heap = Z.createStrip(plain, 130, o.thick, W);
        const heapG = new THREE.Group();
        heapG.add(heap.mesh);
        const edges = [tornEdge(mats, W), tornEdge(mats, W)];
        g.add(up.mesh, tail.mesh, heapG, edges[0], edges[1]);
        // 屑箱（操作側の床）
        const box = new THREE.Group();
        const paint = mats.safetyOrange;
        box.add(Z.makeBox(1.7, 0.05, 1.5, mats.darkSteel, 0, 0.09, 0));
        [-1, 1].forEach(function (s) { box.add(Z.makeBox(0.05, 0.72, 1.5, paint, s * 0.85, 0.45, 0), Z.makeBox(1.75, 0.72, 0.05, paint, 0, 0.45, s * 0.75), Z.makeBox(0.14, 0.07, 1.4, mats.darkSteel, s * 0.55, 0.035, 0)); });
        Z.compactGroup(box);
        const scrap = Z.createStrip(plain, 100, o.thick, 1.15);
        scrap.setPoints(tangle(1.35, 0.35, 1, 90).map(function (p) { return [p[0] - 0.42, p[1] * 0.75]; }));
        scrap.mesh.position.y = 0.13;
        box.add(scrap.mesh);
        box.position.set(D.box[0], 0, D.box[1]);
        g.add(box);

        let path = o.path;
        let dir = 1;
        /** 流れの向き dir（+1 / -1）と通り道を差し替える */
        function setPath(p, d) { path = p; dir = d < 0 ? -1 : 1; box.position.x = D.box[0] * (o.mirror ? dir : 1); }
        const at = function (x) { return lengthAt(path, o.mirror ? x * dir : x, dir); };
        const total = function () { return Z.stripPathLength(path); };
        const place = function (u, p, q, flip) {
            const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
            u.position.set(p[0], p[1], 0);
            u.rotation.set(0, 0, flip ? a : a + Math.PI);
        };

        /**
         * q: { up: 圧延機から出ている板の長さの進み（0=折れ重なりの始まり、1=リール側の端まで）, pile: 折れ重なり 0〜1,
         *      tail: 切れた端の後退 0〜1（1で巻き取り終わり）, whip: 跳ね, lift: 搬出の進み 0〜1, time }
         */
        function setPose(q) {
            const s0 = at(D.x[1]);
            const s1 = at(D.x[2]);
            const end = total();
            const sUp = s0 + (end - s0) * clamp01(q.up);
            const upPts = Z.cutStripPath(path, 0, sUp);
            up.mesh.visible = Boolean(upPts);
            if (upPts) up.setPoints(upPts);
            const head = upPts ? upPts[upPts.length - 1] : path[0];
            // 折れ重なり。搬出の時は、持ち上げて操作側へ引き出し、屑箱の中身へ替える
            const lift = clamp01(q.lift);
            const k = clamp01(q.pile);
            heapG.visible = k > 0.01 && lift < 0.97;
            if (heapG.visible) {
                heap.setPoints(tangle(D.pile, 0.75, k, 110).map(function (p) { return [p[0] * dir, p[1]]; }));
                heapG.position.set(head[0], head[1] + 0.55 * clamp01(lift / 0.35), 2.3 * clamp01((lift - 0.3) / 0.6));
                heapG.scale.setScalar(1 - 0.45 * clamp01((lift - 0.55) / 0.4));
            }
            scrap.mesh.visible = lift > 0.9;
            // 切れてリール側に残った板。張力が抜けて、端が垂れて跳ねる
            const sT = q.tail < 0.25 ? s0 + (s1 - s0) * clamp01(q.tail / 0.25) : s1 + (end - s1) * clamp01((q.tail - 0.25) / 0.75);
            const raw = q.tail < 0.999 ? Z.cutStripPath(path, sT, end) : null;
            tail.mesh.visible = Boolean(raw);
            let free = null;
            if (raw) {
                const R = Math.min(1.1, end - sT);
                const n = 26;
                const pts = [];
                for (let i = 0; i < n; i++) {
                    const c = Z.cutStripPath(path, sT + R * i / n, end);
                    if (!c) break;
                    const f = 1 - i / n;
                    pts.push([c[0][0], c[0][1] + f * f * (Number(q.whip) || 0) * 0.55 * Math.sin((q.time || 0) * 17 - f * 2.5) - D.droop * f * f]);
                }
                const rest = Z.cutStripPath(path, sT + R, end);
                free = rest ? pts.concat(rest) : pts;
                if (free.length > 1) tail.setPoints(free); else { tail.mesh.visible = false; free = null; }
            }
            edges[0].visible = Boolean(upPts) && k < 0.3 && q.torn !== false;
            if (edges[0].visible) place(edges[0], head, upPts[upPts.length - 2], false);
            edges[1].visible = Boolean(free) && q.torn !== false;
            if (free) place(edges[1], free[0], free[1], false);
        }
        setPose({ up: 0, pile: 0.5, tail: 0.2, whip: 0, lift: 0, time: 0 });
        return {
            group: g, setPath: setPath, setPose: setPose,
            show: function (flag) { g.visible = Boolean(flag); },
            getState: function () { return { shown: g.visible, heap: heapG.visible, tail: tail.mesh.visible, scrap: scrap.mesh.visible, up: up.mesh.visible }; }
        };
    }

    Z.createStripBreak = createStripBreak;
})(window);
