/**
 * V31 板破断の造形：後から来る板（後行材）と折れ重なったかたまり、リールに引かれて抜ける板（先行材）、屑箱
 * o: { line, path: 板の通り道の点列（上流→巻き取り側のコイルに触れる所）, thick, width, mirror }。通り道とリールは setPath() で差し替える
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const clamp01 = function (v) { return v > 0 ? (v < 1 ? v : 1) : 0; };
    /** 壊れた値は 0、大きすぎる値は max までにする */
    const num = function (v, max) { const n = Number(v); return isFinite(n) ? Math.max(0, Math.min(max, n)) : 0; };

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
    /** 折れ重なった板。q: { w: 幅, h: 高さ, loop: 輪の大きさ, n: 輪の数 }、k: 0〜1 で大きくなる。[流れ方向, 高さ] の点列 */
    function tangle(q, k, n) {
        const out = [];
        const w = q.w;
        const h = q.h;
        const loops = q.n;
        for (let i = 0; i <= n; i++) {
            const u = i / n;
            const a = u * loops * Math.PI * 2;
            const env = Math.min(1, u * 5) * k;
            out.push([w * u * (1 - 0.35 * k) + q.loop * env * Math.sin(a + 0.5 * Math.sin(u * 9)), 0.02 + env * (h * Math.sin(Math.PI * Math.min(1, u * 1.05)) * 0.55 + 0.85 * q.loop * (1 - Math.cos(a * 0.92)) + 0.05 * Math.sin(u * 31))]);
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
        const up = Z.createStrip(plain, 260, o.thick, W);
        const tail = Z.createStrip(plain, 160, o.thick, W);
        const heap = Z.createStrip(plain, 230, o.thick, W);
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
        scrap.setPoints(tangle({ w: 1.35, h: 0.35, loop: 0.2, n: 5.5 }, 1, 90).map(function (p) { return [p[0] - 0.42, p[1] * 0.75]; }));
        scrap.mesh.position.y = 0.13;
        box.add(scrap.mesh);
        box.position.set(D.box[0], 0, D.box[1]);
        g.add(box);

        let path = o.path;
        let dir = 1;
        let reel = null;
        /** 通り道、流れの向き d（+1 / -1）、巻き取り側のリール { c: 芯 [x, y], r: コイルの半径, spin: 巻き取る向き（反時計回りが +1） } を差し替える */
        function setPath(p, d, w) {
            path = p;
            dir = d < 0 ? -1 : 1;
            reel = w && w.r > 0 ? w : null;
            box.position.x = D.box[0] * (o.mirror ? dir : 1);
        }
        const at = function (x) { return lengthAt(path, o.mirror ? x * dir : x, dir); };
        const total = function () { return Z.stripPathLength(path); };
        /** ロールの真下（破断した所）から、コイルに触れる所までの長さ */
        const leadLength = function () { return Math.max(0.5, total() - at(D.bite)); };
        /** 圧延機の手前で、張力を失ってたるんだ板。amp: 持ち上がる高さ */
        function slacken(pts, amp) {
            if (!(amp > 0.005)) return pts;
            const a = at(D.slack[0]);
            const b = at(D.slack[1]);
            const s1 = Z.stripPathLength(pts);
            if (!(a > 0.03 && b > a + 0.1 && s1 > b + 0.03)) return pts;
            const out = Z.cutStripPath(pts, 0, a) || [];
            for (let i = 1; i < 48; i++) {
                const c = Z.cutStripPath(pts, a + (b - a) * i / 48, s1);
                const u = i / 48;
                out.push([c[0][0], c[0][1] + amp * Math.pow(Math.sin(Math.PI * u), 2) * (0.62 - 0.38 * Math.cos(u * Math.PI * 6))]);
            }
            return out.concat(Z.cutStripPath(pts, b, s1) || []);
        }
        const place = function (u, p, q, flip) {
            const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
            u.position.set(p[0], p[1], 0);
            u.rotation.set(0, 0, flip ? a : a + Math.PI);
        };

        /** コイルに巻き付いた先行材の端。turned: コイルに届いてから巻き取った長さ */
        function flapPoints(turned, lift, shake, time) {
            const p = path[path.length - 1];
            const r = reel.r + 0.008;
            const a = Math.atan2(p[1] - reel.c[1], p[0] - reel.c[0]) + reel.spin * turned / r;
            const out = [];
            const up1 = lift * clamp01(turned / 0.6) * (0.6 + 0.4 * shake);
            for (let i = 0; i <= 30; i++) {
                const f = 1 - i / 30;
                const q = a + reel.spin * 1.7 * (1 - f);
                const d = r + f * f * (up1 + 0.10 * shake * lift * Math.sin(time * 23 - f * 4));
                out.push([reel.c[0] + d * Math.cos(q), reel.c[1] + d * Math.sin(q)]);
            }
            return out;
        }

        /**
         * q: { up: 後行材の先端の進み（0=折れ重なりの始まり、1=リール側の端まで）, heap: 折れ重なりの大きさ, pile: その進み 0〜1,
         *      run: 先行材の端が、ロールの真下から動いた長さ（m。コイルに届いた後は、巻き付いて回った長さを含む）,
         *      whip: 端の跳ね（m）, flap: コイルから飛び出す端の高さ（m）, shake: 揺れの強さ 0〜1, lift: 搬出の進み 0〜1, time }
         */
        function setPose(q) {
            const s0 = at(D.heap);
            const end = total();
            const sUp = s0 + (end - s0) * clamp01(q.up);
            const upPts = Z.cutStripPath(path, 0, sUp);
            const size = q.heap || Z.STRIP_BREAK.KINDS.high.heap;
            up.mesh.visible = Boolean(upPts);
            if (upPts) up.setPoints(slacken(upPts, size.slack * clamp01(q.pile) * (1 - clamp01(q.lift * 1.5))));
            const head = upPts ? upPts[upPts.length - 1] : path[0];
            // 折れ重なり。搬出の時は、持ち上げて操作側へ引き出し、屑箱の中身へ替える
            const lift = clamp01(q.lift);
            const k = clamp01(q.pile);
            heapG.visible = k > 0.01 && lift < 0.97;
            if (heapG.visible) {
                heap.setPoints(tangle(size, k, Math.min(220, Math.round(size.n * 20))).map(function (p) { return [p[0] * dir, p[1]]; }));
                heapG.position.set(head[0], head[1] + 0.55 * clamp01(lift / 0.35), 2.3 * clamp01((lift - 0.3) / 0.6));
                heapG.scale.setScalar(1 - 0.45 * clamp01((lift - 0.55) / 0.4));
            }
            box.visible = q.box !== false;
            scrap.mesh.visible = lift > 0.9;
            const time = num(q.time, 1e6);
            const whip = num(q.whip, 2);
            // 先行材。リールに引かれて後ろへ抜け、端が垂れて跳ねる。コイルに届いた後は、端がコイルと一緒に回る
            const sT = at(D.bite) + num(q.run, 1e4);
            const raw = q.showTail !== false && sT < end - 0.03 ? Z.cutStripPath(path, sT, end) : null;
            tail.mesh.visible = Boolean(raw);
            let free = null;
            if (raw) {
                const R = Math.min(1.8, end - sT);
                const n = 26;
                const pts = [];
                for (let i = 0; i < n; i++) {
                    const c = Z.cutStripPath(path, sT + R * i / n, end);
                    if (!c) break;
                    const f = 1 - i / n;
                    pts.push([c[0][0], c[0][1] + f * f * whip * Math.sin(time * 17 - f * 2.5) - D.droop * f * f]);
                }
                const rest = Z.cutStripPath(path, sT + R, end);
                free = rest ? pts.concat(rest) : pts;
                if (free.length > 1) tail.setPoints(free); else { tail.mesh.visible = false; free = null; }
            } else if (q.showTail !== false && reel) {
                free = flapPoints(sT - end, num(q.flap, 2), clamp01(q.shake), time);
                tail.mesh.visible = true;
                tail.setPoints(free);
            }
            edges[0].visible = Boolean(upPts) && k < 0.3 && q.torn !== false;
            if (edges[0].visible) place(edges[0], head, upPts[upPts.length - 2], false);
            edges[1].visible = Boolean(free) && q.torn !== false;
            if (free) place(edges[1], free[0], free[1], false);
        }
        setPose({ up: 0, pile: 0.5, run: 1, whip: 0, lift: 0, time: 0 });
        return {
            group: g, setPath: setPath, setPose: setPose, leadLength: leadLength, getReel: function () { return reel; },
            show: function (flag) { g.visible = Boolean(flag); },
            /** head: 先行材の切れた端 [x, y] */
            getState: function () { return { tailHead: tail.mesh.visible ? [edges[1].position.x, edges[1].position.y] : null, heapBox: heapG.visible ? new THREE.Box3().setFromObject(heapG) : null, shown: g.visible, heap: heapG.visible, tail: tail.mesh.visible, scrap: scrap.mesh.visible, up: up.mesh.visible }; }
        };
    }

    Z.createStripBreak = createStripBreak;
})(window);
