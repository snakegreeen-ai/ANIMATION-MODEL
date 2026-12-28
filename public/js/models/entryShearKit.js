/**
 * V23 入側の2段クロップシャーと屑の搬出（PLTCM / CGL 共用）
 * ・上段と下段のギロチンシャーを、1つのフレームに縦に重ねる（流れ方向の位置は同じ）
 * ・切れ端は、開いた落とし板 → シャーの下のガイド → ベルトコンベヤ → スクラップバケットの順に落ちて運ばれる
 * ・上段の切れ端は、下段の板をよけて、駆動側（−Z）へ滑らせてからコンベヤへ落とす
 * 切断の回数と時刻は entryPayoff.js が決める。ここでは、切れ端の経過秒から場所だけを求める
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    // シャーの刃の位置からのずれ（m）
    const G = Object.freeze({
        COL: Object.freeze([-0.42, 0.62]), COL_Z: 1.00,             // フレームの柱
        FEED: -0.27,                                                // 切断前の送りロール（切り残しを刃へ送る）
        FLAP: Object.freeze({ x: 0.52, len: 0.42, open: 1.12 }),    // 落とし板の丁番と長さ・開く角度
        BELT_X: 0.22, BELT_W: 0.54,
        BELT: Object.freeze({ z0: 0.80, y0: 0.38, z1: -4.75, y1: 1.30 }),
        SPEED: 1.0,                                                 // コンベヤの速さ（m/s）
        CHUTE: Object.freeze({ z0: 0.68, y0: 3.05, z1: -1.55, y1: 2.29 }),      // 上段の切れ端を駆動側へ流すガイド
        STOP_Z: -2.15,                                              // 上段の切れ端が当て板で止まり、落ちる所
        BUCKET_Z: -5.60, PIECE_W: 1.20
    });
    const mix = function (a, b, k) { return a + (b - a) * k; };
    const beltY = function (z) { return mix(G.BELT.y0, G.BELT.y1, (G.BELT.z0 - z) / (G.BELT.z0 - G.BELT.z1)); };
    const chuteY = function (z) { return mix(G.CHUTE.y0, G.CHUTE.y1, (G.CHUTE.z0 - z) / (G.CHUTE.z0 - G.CHUTE.z1)); };
    const BELT_TILT = Math.atan2(G.BELT.y1 - G.BELT.y0, G.BELT.z0 - G.BELT.z1);
    const CHUTE_TILT = -Math.atan2(G.CHUTE.y0 - G.CHUTE.y1, G.CHUTE.z0 - G.CHUTE.z1);

    /**
     * 切り離されてから s 秒後の、切れ端の場所。pass: パスラインの高さ、upper: 上段か
     * 戻り値 { y, z, tilt, where: 'fall'|'guide'|'belt'|'bucket' }。バケットへ入り終えたら null
     */
    function scrapPose(s, pass, upper) {
        if (!(s >= 0)) return null;
        let t = s;
        let z = 0;
        const drop = function (from, to, sec) { const k = Math.min(1, t / sec); return mix(from, to, k * k); };
        if (upper) {
            if (t < 0.40) return { y: drop(pass, chuteY(0) + 0.02, 0.40), z: 0, tilt: CHUTE_TILT * t / 0.40, where: 'fall' };
            t -= 0.40;
            if (t < 1.10) { const k = t / 1.10; z = G.STOP_Z * k * k; return { y: chuteY(z) + 0.02, z: z, tilt: CHUTE_TILT * (1 - Math.max(0, k - 0.8) / 0.2), where: 'guide' }; }
            t -= 1.10;
            z = G.STOP_Z;
            if (t < 0.50) return { y: drop(chuteY(z) + 0.02, beltY(z) + 0.02, 0.50), z: z, tilt: BELT_TILT * t / 0.50, where: 'guide' };
            t -= 0.50;
        } else {
            if (t < 0.45) return { y: drop(pass, beltY(0) + 0.02, 0.45), z: 0, tilt: BELT_TILT * t / 0.45, where: 'fall' };
            t -= 0.45;
        }
        const ride = (z - G.BELT.z1) / G.SPEED;
        if (t < ride) { const q = z - t * G.SPEED; return { y: beltY(q) + 0.02, z: q, tilt: BELT_TILT, where: 'belt' }; }
        t -= ride;
        if (t > 0.55) return null;
        const k = t / 0.55;
        return { y: mix(beltY(G.BELT.z1), 0.95, k * k), z: mix(G.BELT.z1, G.BUCKET_Z, k), tilt: mix(BELT_TILT, -0.5, k), where: 'bucket' };
    }

    /**
     * o: { x: 刃の位置, pass: [上段, 下段], ids: [上段, 下段] の機器ID, scrapId: 屑の搬出の機器ID }
     * 戻り値 { shears: [上段, 下段]（setCut・setScrap・setFlap・getScrap） }
     */
    function buildEntryShears(root, mats, o) {
        const box = Z.makeBox;
        const post = Z.makePost;
        const zroll = Z.makeZRoll;
        const X = o.x;
        const TOP = o.pass[0] + 1.02;
        const steel = mats.housingSolid;
        const near = function (list, f) { list.forEach(f); };

        // ---- 上下で1つのフレーム（柱・つなぎ・頂部の梁） ----
        const fr = new THREE.Group();
        near([-1, 1], function (s) {
            const z = s * G.COL_Z;
            G.COL.forEach(function (dx) { fr.add(box(0.15, TOP + 0.10, 0.15, steel, X + dx, (TOP + 0.10) / 2, z), box(0.36, 0.05, 0.36, mats.darkSteel, X + dx, 0.025, z)); });
            [2.10, 3.06, TOP].forEach(function (y) { fr.add(box(G.COL[1] - G.COL[0], 0.13, 0.13, steel, X + 0.10, y, z)); });
        });
        G.COL.forEach(function (dx) { fr.add(box(0.13, 0.14, G.COL_Z * 2, steel, X + dx, TOP, 0)); });
        fr.add(box(0.40, 0.24, G.COL_Z * 2, steel, X, TOP + 0.04, 0));
        Z.compactGroup(fr);
        const top = new THREE.Group();
        top.add(fr);
        Z.tagEquipment(top, o.ids[0]);
        root.add(top);

        const cleats = new THREE.Group();
        const active = [0, 0];
        function moveBelt() {
            const s = Math.max(active[0], active[1]);
            cleats.position.z = -((s * G.SPEED) % 0.62);
        }

        function unit(i) {
            const y = o.pass[i];
            const upper = i === 0;
            const g = new THREE.Group();
            const f = new THREE.Group();
            near([-1, 1], function (s) {
                const z = s * 0.92;
                // 刃の案内。柱へ腕でつなぐ
                [-0.17, 0.17].forEach(function (dx) { f.add(box(0.08, 1.02, 0.11, steel, X + dx, y + 0.33, z), box(0.012, 0.92, 0.07, mats.brass, X + dx - Math.sign(dx) * 0.046, y + 0.34, z)); });
                f.add(box(0.26, 0.13, 0.10, steel, X - 0.29, y + 0.30, z), box(0.42, 0.13, 0.10, steel, X + 0.40, y + 0.30, z));
            });
            f.add(box(0.30, 0.26, 1.86, steel, X - 0.10, y - 0.31, 0), box(0.06, 0.17, 1.44, mats.chromeRoll, X + 0.02, y - 0.095, 0));       // 下刃の台と、固定の下刃
            f.add(box(0.13, 0.022, 1.30, mats.galvSteel, X - 0.12, y - 0.032, 0));
            // 送りロール：板を刃へまっすぐ送り、切り残しも刃へ送り込む
            [[-0.062, mats.chromeRoll], [0.062, mats.rubberBelt]].forEach(function (r) { f.add(zroll(0.054, 1.40, r[1], X + G.FEED, y + r[0], 0, 22), zroll(0.026, 1.84, mats.galvSteel, X + G.FEED, y + r[0], 0, 12)); });
            [-0.90, 0.90].forEach(function (z) { f.add(box(0.13, 0.30, 0.07, mats.darkSteel, X + G.FEED, y, z)); });
            f.add(box(0.07, 0.10, G.COL_Z * 2, steel, X + G.FLAP.x + 0.07, y - 0.09, 0));       // 落とし板の丁番の受け
            const blade = new THREE.Group();
            const bl = new THREE.Group();
            bl.add(box(0.15, 0.40, 1.60, mats.safetyOrange, 0, 0.36, 0), box(0.18, 0.12, upper ? 1.62 : 2.44, mats.safetyOrange, 0, 0.55, 0));
            const kn = box(0.05, 0.20, 1.46, mats.chromeRoll, 0, 0.115, 0);
            kn.rotation.x = 0.045;                  // 傾いた上刃（端から順に切れる）
            bl.add(kn);
            // 刃を動かすシリンダー。縦にだけ動くので、筒はフレーム、棒は刃と一緒の部品にまとめる（描画部品を増やさない）
            const cr = upper ? 0.085 : 0.070;
            const cl = upper ? 0.40 : 0.56;
            const dir = upper ? -1 : 1;                             // 筒から棒が出る向き（上段は下へ、下段は上へ）
            const from = upper ? TOP - 0.06 : y - 0.62;
            const end = upper ? 0.60 : 0.50;                        // 棒の先が刃に付く高さ（刃の原点から）
            near(upper ? [-0.52, 0.52] : [-1.16, 1.16], function (z) {
                f.add(post(cr, cl, mats.safetyOrange, X, from + dir * cl / 2, z, 22), zroll(cr * 0.75, cr * 1.9, mats.darkSteel, X, from, z, 16));
                [0.06, 0.94].forEach(function (k) { f.add(post(cr * 1.22, cr * 0.55, mats.darkSteel, X, from + dir * cl * k, z, 22)); });
                bl.add(post(cr * 0.55, cl * 0.96, mats.chromeRoll, 0, end - dir * cl * 0.48, z, 18), zroll(cr * 0.72, cr * 1.7, mats.chromeRoll, 0, end, z, 16));
                if (!upper) f.add(box(0.26, 0.05, 0.26, mats.darkSteel, X, y - 0.66, z), box(0.12, y - 0.68, 0.12, steel, X, (y - 0.68) / 2, z));
            });
            Z.compactGroup(f);
            Z.compactGroup(bl);
            blade.add(bl);
            // 落とし板：板を通す時は水平、切る時は下へ開く
            const flap = new THREE.Group();
            const fl = new THREE.Group();
            fl.add(box(G.FLAP.len, 0.022, 1.30, mats.galvSteel, -G.FLAP.len / 2, 0, 0), zroll(0.022, 1.50, mats.darkSteel, 0, 0, 0, 14));
            [-0.45, 0.45].forEach(function (z) { fl.add(box(G.FLAP.len * 0.9, 0.035, 0.04, mats.darkSteel, -G.FLAP.len / 2, -0.026, z)); });
            Z.compactGroup(fl);
            flap.add(fl);
            flap.position.set(X + G.FLAP.x, y - 0.045, 0);
            g.add(f, blade, flap);
            Z.tagEquipment(g, o.ids[i]);
            root.add(g);

            const pieces = [0, 1, 2].map(function () {
                const m = box(1, 0.012, G.PIECE_W, mats.scrapSteel || mats.galvSteel, 0, 0, 0);
                m.visible = false;
                g.add(m);
                return m;
            });
            let state = [];
            function setCut(v) {
                const by = y + 0.19 - Z.clamp01(v) * 0.27;
                blade.position.set(X, by, 0);
            }
            /** list: [{ c: 中心の、刃からのずれ（+が下流）, len: 長さ, s: 切り離されてからの秒（切れ端がまだ板の高さにある間は負） }] */
            function setScrap(list) {
                const src = Array.isArray(list) ? list : [];
                state = [];
                active[i] = 0;
                pieces.forEach(function (m, n) {
                    const q = src[n];
                    const ok = q && isFinite(q.c) && q.len > 0 && isFinite(q.s);
                    const p = ok ? (q.s < 0 ? { y: y, z: 0, tilt: 0, where: 'table' } : scrapPose(q.s, y, upper)) : null;
                    m.visible = Boolean(p);
                    if (!p) return;
                    const w = Math.min(1, Math.max(0, q.s) / 0.45);
                    m.scale.x = q.len - 0.012;
                    m.position.set(X + mix(q.c, G.BELT_X, w), p.y, p.z);
                    m.rotation.x = p.tilt;
                    if (q.s > 0) active[i] = Math.max(active[i], q.s);
                    state.push({ where: p.where, x: m.position.x, y: p.y, z: p.z, len: q.len });
                });
                moveBelt();
            }
            function setFlap(v) { flap.rotation.z = Z.clamp01(v) * G.FLAP.open; }
            setCut(0);
            return { setCut: setCut, setScrap: setScrap, setFlap: setFlap, x: X, pass: y, getScrap: function () { return state.slice(); }, getFlap: function () { return flap.rotation.z / G.FLAP.open; } };
        }
        const shears = [unit(0), unit(1)];

        // ---- 屑の搬出：ガイド・ベルトコンベヤ・スクラップバケット ----
        const sc = new THREE.Group();
        const bx = X + G.BELT_X;
        const hw = G.BELT_W / 2;
        // 上段のガイド（駆動側へ傾いた樋）と、その先の当て板・落とし口
        const C = G.CHUTE;
        const cl = Math.hypot(C.z0 - C.z1, C.y0 - C.y1);
        const tray = new THREE.Group();
        tray.position.set(bx, (C.y0 + C.y1) / 2, (C.z0 + C.z1) / 2);
        tray.rotation.x = CHUTE_TILT;
        tray.add(box(0.46, 0.020, cl, mats.galvSteel, 0, 0, 0));
        [-0.24, 0.24].forEach(function (x) { tray.add(box(0.022, 0.13, cl, mats.safetyYellow, x, 0.055, 0)); });
        [-0.40, 0.05, 0.42].forEach(function (k) { tray.add(box(0.54, 0.05, 0.05, mats.darkSteel, 0, -0.035, cl * k)); });
        sc.add(tray);
        const endZ = G.STOP_Z - G.PIECE_W / 2 - 0.06;
        const y1 = beltY(G.STOP_Z) + 0.16;
        const y2 = chuteY(C.z1) + 0.34;
        sc.add(box(0.52, y2 - y1, 0.025, mats.galvSteel, bx, (y1 + y2) / 2, endZ), box(0.022, y2 - y1, 1.16, mats.galvSteel, bx - 0.26, (y1 + y2) / 2, endZ + 0.60));      // 下流側は棒だけにして、落ちる切れ端を見せる
        [y1 + 0.04, (y1 + y2) / 2, y2 - 0.12].forEach(function (y) { sc.add(box(0.035, 0.035, 1.16, mats.safetyYellow, bx + 0.26, y, endZ + 0.60)); });
        [endZ, endZ + 1.18].forEach(function (z) { [-0.31, 0.31].forEach(function (x) { sc.add(box(0.07, y2, 0.07, mats.structureSteel, bx + x, y2 / 2, z), box(0.20, 0.03, 0.20, mats.darkSteel, bx + x, 0.015, z)); }); });
        // 下段のガイド（左右の案内板）
        [[-0.27, 0.16], [0.27, -0.16]].forEach(function (q) { const p = box(0.022, 0.30, 1.34, mats.galvSteel, bx + q[0], 0.74, 0); p.rotation.z = q[1]; sc.add(p); });
        // ベルトコンベヤ
        const B = G.BELT;
        const bn = Math.hypot(B.z0 - B.z1, B.y1 - B.y0);
        const conv = new THREE.Group();
        conv.position.set(bx, (B.y0 + B.y1) / 2, (B.z0 + B.z1) / 2);
        conv.rotation.x = BELT_TILT;
        const cf = new THREE.Group();
        cf.add(box(G.BELT_W, 0.026, bn, mats.rubberBelt, 0, -0.013, 0), box(G.BELT_W, 0.022, bn, mats.rubberBelt, 0, -0.20, 0));
        [-hw - 0.035, hw + 0.035].forEach(function (x) { cf.add(box(0.045, 0.17, bn + 0.10, mats.frameTeal, x, -0.075, 0)); });
        [-bn / 2, bn / 2].forEach(function (z) { cf.add(Z.makeXRoll(0.105, G.BELT_W + 0.04, mats.galvSteel, 0, -0.108, z, 24)); });
        for (let z = -bn / 2 + 0.4; z < bn / 2 - 0.2; z += 0.55) cf.add(Z.makeXRoll(0.035, G.BELT_W, mats.galvSteel, 0, -0.062, z, 12));
        cf.position.copy(conv.position);
        cf.rotation.copy(conv.rotation);
        sc.add(cf);
        conv.add(cleats);
        const bars = new THREE.Group();
        for (let z = -bn / 2 + 0.62; z < bn / 2; z += 0.62) bars.add(box(G.BELT_W - 0.04, 0.014, 0.030, mats.darkSteel, 0, 0.006, z));
        Z.compactGroup(bars);
        cleats.add(bars);
        const scRoot = new THREE.Group();
        [-1.45, -3.10, -4.45].forEach(function (z) {
            const h = beltY(z) - 0.16;
            [-hw - 0.04, hw + 0.04].forEach(function (x) { sc.add(box(0.07, h, 0.07, mats.structureSteel, bx + x, h / 2, z)); });
            sc.add(box(G.BELT_W + 0.14, 0.05, 0.06, mats.structureSteel, bx, h * 0.55, z));
        });
        const mt = Z.makeCoolingMotor(0.11, 0.28, mats.motorBody, mats.darkSteel);
        mt.rotation.y = Math.PI / 2;
        mt.position.set(bx + hw + 0.30, B.y1 - 0.10, B.z1 + 0.04);
        sc.add(mt);
        // スクラップバケット（フォークリフトの爪を差す受け付き）
        const bz = G.BUCKET_Z;
        const bw = 1.50;
        const bd = 1.30;
        sc.add(box(bw, 0.06, bd, mats.safetyOrange, bx, 0.17, bz));
        [-bd / 2, bd / 2].forEach(function (z) { sc.add(box(bw, 0.86, 0.05, mats.safetyOrange, bx, 0.60, bz + z), box(bw + 0.08, 0.07, 0.10, mats.darkSteel, bx, 1.03, bz + z)); });
        [-bw / 2, bw / 2].forEach(function (x) { sc.add(box(0.05, 0.86, bd, mats.safetyOrange, bx + x, 0.60, bz), box(0.10, 0.07, bd, mats.darkSteel, bx + x, 1.03, bz)); });
        [-0.42, 0.42].forEach(function (x) { sc.add(box(0.24, 0.12, bd + 0.04, mats.darkSteel, bx + x, 0.075, bz)); });
        sc.add(box(bw - 0.10, 0.50, bd - 0.10, mats.scrapSteel, bx, 0.45, bz));
        let seed = 61;
        const rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
        for (let i = 0; i < 16; i++) {
            const m = box(0.26 + rnd() * 0.04, 0.012, 1.06, mats.scrapSteel, bx + (rnd() - 0.5) * 0.95, 0.74 + rnd() * 0.17, bz + (rnd() - 0.5) * 0.12);
            m.rotation.set((rnd() - 0.5) * 0.20, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.7);
            sc.add(m);
        }
        const sign = Z.makeSignMaterial(['スクラップ'], '#7a3a10', '#ffffff', 0.70, 0.20);
        sc.add(box(0.70, 0.20, 0.012, sign, bx, 0.66, bz + bd / 2 + 0.032));
        Z.compactGroup(sc);
        scRoot.add(sc, conv);
        Z.tagEquipment(scRoot, o.scrapId);
        root.add(scRoot);
        return { shears: shears, G: G };
    }

    Z.ENTRY_SCRAP = G;
    Z.entryScrapPose = scrapPose;
    Z.buildEntryShears = buildEntryShears;
})(window);
