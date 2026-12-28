/**
 * V22 昇降式ベルトラッパー（PLTCM カローゼルTR用）
 * マンドレルの真下のピットから昇降台が上がり、左右のアームがベルトごとマンドレルを抱き込む。
 * ・昇降台（四隅の縦レールを滑る、昇降シリンダー2本）／左アーム・右アーム（油圧）／テンションロール
 * ・ベルトの経路は beltWrapperKit.js と同じ計算を使う。計算は「マンドレルから下向きの距離 a、左向きの距離 b」で行い、
 *   置く時に (x, y) = (-b, -a) へ写す
 * 帯鋼は左上から来て、マンドレルの上を越えて時計回りに巻き付く。ベルトの口は左上に開く
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const K = Z.beltWrapperParts;
    const RAD = Math.PI / 180;

    const C = Object.freeze({
        left: [0.95, 0.30], right: [0.95, -0.55],            // 左右のアームの支点
        tipL: [0.36, 108], tipR: [0.39, 205],                // 先端ロールの位置（極座標。抱き込んだ時）
        armL: [[0.42, 0.47]], armR: [[0.35, -0.61], [-0.10, -0.52], [-0.40, -0.37]],
        openL: -20, openR: 22, travel: 1.75,                 // 開く角度（度）、昇降の量（m）
        r1: [1.28, 0.34], r2: [1.28, -0.62], ty: -0.14,      // ガイドロール、テンションロール
        bottom: 2.52
    });
    const RR = 0.075;
    const NR = 0.082;
    const T_MIN = 1.29;          // テンションロールが動ける範囲
    const T_MAX = 2.38;
    const T_HOME = 1.56;         // ベルトの長さを決めた時の、テンションロールの位置
    const PIT_OPEN = 0.40;       // ピットの中での、アームの開き（旋回する空マンドレルに当たらない範囲）

    /** @param {object} o { reelY: マンドレル芯の高さ, mandrelR, floorY: ピットの底, railTop: 縦レールの上端 }。group はマンドレル芯のX・床面を原点に置く */
    function createLiftBeltWrapper(mats, o) {
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const Y = o.reelY;
        const rm = o.mandrelR + 0.006;
        const M = function (p) { return [-p[1], -p[0]]; };
        const root = new THREE.Group();

        // --- 固定側：縦レール4本、つなぎ梁、昇降シリンダーの受け ---
        const base = new THREE.Group();
        const railX = [-0.62, 0.86];
        const h = o.railTop - o.floorY;
        railX.forEach(function (x, i) {
            [-0.80, 0.80].forEach(function (z) {
                base.add(box(0.14, h, 0.20, mats.darkSteel, x, o.floorY + h / 2, z), box(0.05, h - 0.10, 0.10, mats.galvSteel, x + (i ? -0.09 : 0.09), o.floorY + h / 2, z), box(0.36, 0.05, 0.40, mats.darkSteel, x, o.floorY + 0.025, z));
            });
            base.add(box(0.12, 0.14, 1.60, mats.darkSteel, x, o.floorY + 0.42, 0));
        });
        [-0.68, 0.68].forEach(function (z) { base.add(box(0.34, 0.16, 0.22, mats.frameTeal, 0.12, o.floorY + 0.08, z)); });
        Z.compactGroup(base);
        root.add(base);

        // --- 昇降台 ---
        const car = new THREE.Group();
        root.add(car);
        const frame = new THREE.Group();
        [-0.80, 0.80].forEach(function (z) {
            const s = Math.sign(z);
            frame.add(Z.makePlate([[-0.43, -0.80], [0.68, -0.80], [0.68, -C.bottom], [-0.47, -C.bottom]], 0.055, mats.frameTeal, 0, Y, z));
            [-0.90, -1.90].forEach(function (y) {
                frame.add(box(0.10, 0.22, 0.16, mats.brass, -0.50, Y + y, z), box(0.14, 0.22, 0.16, mats.brass, 0.73, Y + y, z));      // レールを滑るライナー
                frame.add(box(1.10, 0.05, 0.09, mats.frameTeal, 0.11, Y + y, z + s * 0.06));
            });
            [C.left, C.right].forEach(function (p) {
                const q = M(p);
                const f = Z.makeBoltedFlange(0.115, 0.05, 8, mats.galvSteel, mats.darkSteel);
                f.position.set(q[0], Y + q[1], z + s * 0.05);
                frame.add(f);
            });
            [-0.10, 0.10].forEach(function (d) { frame.add(box(0.03, 1.16, 0.05, mats.galvSteel, -C.ty + d, Y - 1.86, z * 0.94)); });   // テンションロールの案内
            frame.add(box(0.20, 0.14, 0.14, mats.darkSteel, 0.12, Y - 1.12, s * 0.70));                                               // 昇降シリンダーの取付け
        });
        [C.left, C.right].forEach(function (p) { const q = M(p); frame.add(zroll(0.055, 1.66, mats.galvSteel, q[0], Y + q[1], 0, 22)); });
        [-0.40, 0.60].forEach(function (x) { frame.add(box(0.12, 0.14, 1.56, mats.frameTeal, x, Y - C.bottom + 0.08, 0)); });
        frame.add(box(0.30, 0.18, 0.10, mats.galvSteel, 0.12, Y - 1.75, 0.89));
        for (let i = 0; i < 3; i++) {
            frame.add(box(0.075, 0.10, 0.09, mats.waterPipe, 0.02 + i * 0.10, Y - 1.62, 0.89));
            base.add(Z.makeHose([[0.02 + i * 0.10, Y - 1.95 - C.travel, 0.93], [0.10 + i * 0.05, Y - 2.6 - C.travel * 0.6, 0.98], [0.30 + i * 0.06, o.floorY + 0.30, 0.95]], 0.014, mats.hoseRubber, 14));
        }
        Z.compactGroup(frame);
        car.add(frame);
        const guide = new THREE.Group();
        [C.r1, C.r2].forEach(function (p) { const q = M(p); guide.add(zroll(RR, 1.16, mats.galvSteel, q[0], Y + q[1], 0, 24), zroll(0.032, 1.62, mats.darkSteel, q[0], Y + q[1], 0, 14)); });
        Z.compactGroup(guide);
        car.add(guide);

        // --- 左右のアーム（2枚板＋先端ロール） ---
        const tL = K.polar(C.tipL);
        const tR = K.polar(C.tipR);
        function buildArm(pivot, mid, tip, w0, w1) {
            const g = new THREE.Group();
            const c = M(pivot);
            g.position.set(c[0], Y + c[1], 0);
            const path = [pivot].concat(mid, [tip]).map(function (p) { const q = M(p); return [q[0] - c[0], q[1] - c[1]]; });
            const e = path[path.length - 1];
            [-0.655, 0.655].forEach(function (z) {
                g.add(Z.makeArmPlate(path, w0, w1, 0.05, mats.safetyYellow, z));
                g.add(zroll(0.062, 0.07, mats.darkSteel, e[0], e[1], z, 20), zroll(0.10, 0.09, mats.safetyYellow, 0, 0, z, 24));
            });
            g.add(zroll(NR, 1.14, mats.workRoll, e[0], e[1], 0, 26));
            const q = path[1];
            g.add(zroll(0.034, 1.30, mats.safetyYellow, q[0] + (q[0] > 0 ? 0.03 : -0.03), q[1], 0, 16));
            Z.compactGroup(g);
            car.add(g);
            return g;
        }
        const armL = buildArm(C.left, C.armL, tL, 0.17, 0.12);
        const armR = buildArm(C.right, C.armR, tR, 0.19, 0.12);

        const take = new THREE.Group();
        take.add(zroll(RR, 1.16, mats.workRoll, 0, 0, 0, 24));
        [-0.70, 0.70].forEach(function (z) { take.add(box(0.16, 0.18, 0.10, mats.safetyOrange, 0, 0, z)); });
        Z.compactGroup(take);
        car.add(take);

        const cylL = Z.createActuator(mats, 0.045, 0.36, mats.safetyOrange);
        const cylR = Z.createActuator(mats, 0.052, 0.42, mats.safetyOrange);
        const cylT = Z.createActuator(mats, 0.040, 0.36, mats.safetyOrange);
        car.add(cylL.group, cylR.group, cylT.group);
        const lift = [-0.68, 0.68].map(function (z) { const c = Z.createActuator(mats, 0.070, 1.72, mats.safetyOrange); root.add(c.group); return { z: z, cyl: c }; });

        const beltMat = mats.rubberBelt.clone();
        beltMat.side = THREE.DoubleSide;
        const ribbon = K.createRibbon(beltMat, 1.08);
        ribbon.mesh.position.y = Y;
        car.add(ribbon.mesh);
        const splice = box(0.05, K.BELT_T * 1.5, 1.06, mats.galvSteel, 0, 0, 0);     // ベルトの継目（動きの目印）
        car.add(splice);

        const hb = K.BELT_T / 2;
        const circle = function (p, r) { return { x: p[0], y: p[1], r: r + hb, s: 1 }; };
        /** ベルトが掛かるロールの並び。above: 昇降台から見たマンドレルの位置（上が負） */
        function pulleys(aL, aR, xT, above, coreR) {
            const l = circle(K.rot(tL, C.left, aL), NR);
            const r = circle(K.rot(tR, C.right, aR), NR);
            const list = [circle(C.r1, RR), l];
            const t = Z.circleTangent(l, r);
            const rc = Math.max(rm, coreR || 0);
            if (Math.abs(above) < 1.0 && (above - t.p[0]) * t.nx - t.p[1] * t.ny < rc + hb) list.push({ x: above, y: 0, r: rc + hb, s: -1, mandrel: true });
            return list.concat([r, circle(C.r2, RR), circle([xT, C.ty], RR)]);
        }
        const beltLen = Z.solveBeltPath(pulleys(0, 0, T_HOME, 0), null);

        const st = { key: '', wrap: 0, length: beltLen, line: null, phase: 0, takeup: 0, rise: 0, spread: 0 };
        function placeSplice() {
            if (!st.line) return;
            const i = Math.min(K.SAMPLES - 1, Math.floor(((st.phase % 1) + 1) % 1 * K.SAMPLES));
            const a = st.line[i];
            const b = st.line[i + 1];
            splice.position.set(a[0], Y + a[1], 0);
            splice.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
        }
        /** コイルが太った分だけアームを開く */
        function openFor(tip, pivot, from, dir, coreR) {
            let a = from;
            for (let i = 0; i < 60; i++) {
                const p = K.rot(tip, pivot, a);
                if (Math.hypot(p[0], p[1]) >= coreR + K.BELT_T + NR + 0.004) break;
                a += dir;
            }
            return a;
        }
        /** rise: 0=ピットの中 / 1=上昇端、arms: 0=左右へ開く / 1=抱込み、coilR: 巻き始めたコイルの半径 */
        function setPose(rise, arms, tension, coilR) {
            const e = Z.clamp01(rise);
            const a = Z.clamp01(arms);
            const cr = e > 0.98 && isFinite(coilR) && coilR > 0 ? Math.max(rm, coilR + 0.004) : rm;
            const key = e.toFixed(4) + a.toFixed(4) + cr.toFixed(4);
            if (key === st.key) return st;
            st.key = key;
            // ピットの中ではアームを半分ほど畳み、上がりながら左右へ開く
            const open = (1 - a) * (PIT_OPEN + (1 - PIT_OPEN) * Math.min(1, Math.max(0, (e - 0.05) / 0.35)));
            const aL = openFor(tL, C.left, C.openL * open, -1, cr);
            const aR = openFor(tR, C.right, C.openR * open, 1, cr);
            const off = C.travel * (1 - e);
            car.position.y = -off;
            // 左右を入れ替えて写しているため、回る向きは逆になる
            armL.rotation.z = -aL * RAD;
            armR.rotation.z = -aR * RAD;
            let lo = T_MIN;
            let hi = T_MAX;
            for (let i = 0; i < 20; i++) {
                const m = (lo + hi) / 2;
                if (Z.solveBeltPath(pulleys(aL, aR, m, -off, cr), null) < beltLen) lo = m; else hi = m;
            }
            const xT = (lo + hi) / 2;
            const list = pulleys(aL, aR, xT, -off, cr);
            const points = [];
            st.length = Z.solveBeltPath(list, points);
            const mr = list.find(function (p) { return p.mandrel; });
            st.wrap = mr ? mr.wrap : 0;
            st.takeup = xT;
            st.rise = e;
            st.spread = open;
            st.line = ribbon.update(points.map(M).reverse(), 1, 1);
            placeSplice();
            const q = M([xT, C.ty]);
            take.position.set(q[0], Y + q[1], 0);
            const at = function (p, z) { const v = M(p); return [v[0], Y + v[1], z]; };
            cylL.set(at([1.60, C.left[1] - 0.26], -0.745), at(K.rot([C.left[0] - 0.02, C.left[1] - 0.20], C.left, aL), -0.745));
            cylR.set(at([1.62, C.right[1] + 0.12], -0.745), at(K.rot([C.right[0] - 0.04, C.right[1] + 0.17], C.right, aR), -0.745));
            cylT.set(at([0.94, C.ty], 0.745), at([xT, C.ty], 0.745));
            lift.forEach(function (c) { c.cyl.set([0.12, o.floorY + 0.12, c.z], [0.12, Y - 1.12 - off, c.z]); });
            return st;
        }
        setPose(0, 0, 0);
        return {
            group: root,
            setPose: setPose,
            /** ベルト走行（周速m/s×時間）で継目を進める */
            advance: function (ds) {
                if (!isFinite(ds) || !ds) return;
                st.phase += ds / beltLen;
                placeSplice();
            },
            getState: function () { return { wrapDeg: st.wrap / RAD, beltLength: st.length, nominalLength: beltLen, takeup: st.takeup, rise: st.rise, spread: st.spread }; },
            parts: { car: car, armLeft: armL, armRight: armR }
        };
    }

    Z.createLiftBeltWrapper = createLiftBeltWrapper;
})(window);
