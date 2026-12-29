/**
 * V27 リールまわりの通板装置（ZRM・CGL 共用）
 * ・通板テーブル：デフロールの軸を中心に振れる腕に、櫛形の案内（固定側と伸びる側）を載せる。
 *   板はデフロールから接線で離れるので、軸を中心に振れば、どの角度でも案内の面が板の下面に沿う
 * ・スナバーロール：コイルの外周を押さえるロール。揺動モーターで腕を回し、コイルの太さに合わせて当たる角度を求める
 * ・マグネットガイド：上から磁石で板を吸い上げ、たるませずに送るベルトコンベヤ
 * どれも、ロールの軸やリール芯を原点とした寸法で作り、向きが逆の所では縦の軸まわりに180度回して置く。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    const num = function (v, d) { return typeof v === 'number' && isFinite(v) ? v : d; };
    const clampAbs = function (v) { return Math.max(-1, Math.min(1, v)); };

    /**
     * デフロールからリールへ下りる板の傾き（rad、下りが負）。
     * dx, dy: デフロールの芯から見たリールの芯、rd: デフロール、rc: コイル（どちらも板の厚みの中心まで）
     * under: true=下巻き（板がコイルの下へ入る）/ false=上巻き（コイルの上へ載る）
     */
    function reelStripAngle(dx, dy, rd, rc, under) {
        const d = Math.hypot(dx, dy) || 1;
        const base = Math.atan2(dy, Math.abs(dx));
        return under ? base - Math.asin(clampAbs((rd + rc) / d)) : base + Math.asin(clampAbs((rc - rd) / d));
    }

    /** 部品数の少ない油圧シリンダー（胴とロッドの2部品）。set(p1, p2) で両端のピンに合わせる */
    function createSlimActuator(mats, r, len) {
        const g = new THREE.Group();
        const body = new THREE.Group();
        body.add(Z.makePost(r, len, mats.safetyOrange, 0, len / 2, 0, 18), Z.makePost(r * 1.2, r * 0.6, mats.safetyOrange, 0, len * 0.94, 0, 18), Z.makeZRoll(r * 0.8, r * 2, mats.safetyOrange, 0, 0, 0, 14));
        const rod = new THREE.Group();
        rod.add(Z.makePost(r * 0.55, len * 0.98, mats.workRoll, 0, -len * 0.49, 0, 14), Z.makeZRoll(r * 0.8, r * 1.8, mats.workRoll, 0, 0, 0, 14));
        Z.compactGroup(body);
        Z.compactGroup(rod);
        g.add(body, rod);
        const up = new THREE.Vector3(0, 1, 0);
        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        return {
            group: g,
            set: function (p1, p2) {
                a.set(p1[0], p1[1], p1[2]);
                b.set(p2[0], p2[1], p2[2]).sub(a);
                const d = Math.max(0.01, b.length());
                g.position.copy(a);
                g.quaternion.setFromUnitVectors(up, b.divideScalar(d));
                rod.position.y = d;
                return d;
            }
        };
    }

    // ------------------------------------------------------------
    // 1. 通板テーブル
    // ------------------------------------------------------------
    /**
     * @param {object} o
     *   pivot: デフロールの芯 [x, y]、side: リールのある側（+1 / -1）、top: 軸から案内の面までの距離
     *   s0, s1: 固定側の櫛の始めと終わり、reach: 伸ばし切った時の先端（すべて軸から板に沿って測った長さ m）
     *   rest: 退避の角度（rad）、armZ: 腕の位置、width: 案内の幅、base: 振るシリンダーの根元 [軸からのx, 軸からのy]、cylZ: シリンダーの位置
     */
    function createThreadTable(mats, o) {
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const T = o.top;
        const W = o.width || 1.20;
        const NOSE = 0.12;
        const stroke = Math.max(0, o.reach - o.s1 - NOSE);
        const root = new THREE.Group();
        root.position.set(o.pivot[0], o.pivot[1], 0);
        if (o.side < 0) root.rotation.y = Math.PI;
        const swing = new THREE.Group();
        root.add(swing);
        const mid = (o.s0 + o.s1) / 2;

        // 腕（左右2枚）・つなぎ梁・固定側の櫛
        const f = new THREE.Group();
        [-1, 1].forEach(function (s) {
            f.add(zroll(o.boss || 0.12, 0.045, mats.safetyYellow, 0, 0, s * o.armZ, 26));
            f.add(Z.makeArmPlate([[0, 0], [o.s0 + 0.10, T - 0.115], [o.s1, T - 0.095]], 0.13, 0.075, 0.034, mats.safetyYellow, s * o.armZ));
        });
        [o.s0 + 0.10, mid, o.s1 - 0.04].forEach(function (x) { f.add(box(0.06, 0.05, o.armZ * 2, mats.safetyYellow, x, T - 0.100, 0)); });
        const fixedZ = [-0.60, -0.30, 0, 0.30, 0.60].map(function (z) { return z * W / 1.24; });
        const slideZ = [-0.45, -0.15, 0.15, 0.45].map(function (z) { return z * W / 1.24; });
        fixedZ.forEach(function (z) {
            f.add(box(o.s1 - o.s0, 0.036, 0.050, mats.galvSteel, mid, T - 0.052, z));
            for (let x = o.s0 + 0.06; x < o.s1; x += 0.20) f.add(zroll(0.020, 0.060, mats.galvSteel, x, T - 0.020, z, 12));      // 板を滑らせるころ
        });
        // 櫛を伸ばすシリンダーの胴
        const xroll = Z.makeXRoll;
        f.add(xroll(0.030, (o.s1 - o.s0) * 0.80, mats.safetyYellow, mid, T - 0.150, 0, 16));
        Z.compactGroup(f);
        swing.add(f);

        // 伸びる側の櫛と、先端の薄い板
        const m = new THREE.Group();
        const len = o.s1 - o.s0 - 0.02;
        slideZ.forEach(function (z) { m.add(box(len, 0.034, 0.050, mats.galvSteel, o.s1 - len / 2 + 0.02, T - 0.022, z)); });
        m.add(Z.makePlate([[o.s1 + 0.005, T - 0.058], [o.s1 + 0.005, T - 0.004], [o.s1 + NOSE, T - 0.010], [o.s1 + NOSE, T - 0.020]], W, mats.galvSteel, 0, 0, 0));
        m.add(xroll(0.014, len - 0.14, mats.workRoll, o.s1 - (len - 0.14) / 2, T - 0.150, 0, 12), box(0.05, 0.11, 0.07, mats.workRoll, o.s1 + 0.02, T - 0.110, 0));
        Z.compactGroup(m);
        swing.add(m);

        const cyl = createSlimActuator(mats, 0.036, o.cylLen || 0.40);
        root.add(cyl.group);
        const LV = [o.s0 + 0.12, T - 0.150];             // シリンダーが腕を押す点
        const st = { engage: 0, angle: o.rest, reach: o.s1 + NOSE };
        /** engage: 0=下げて縮める / 1=板の線に沿わせて先端を伸ばす、angle: 板の傾き（rad、下りが負） */
        function set(engage, angle) {
            const e = Z.clamp01(num(engage, 0));
            const work = Math.max(-1.45, Math.min(0.4, num(angle, st.work === undefined ? o.rest : st.work)));
            st.work = work;
            const sw = Math.min(1, e / 0.6);                // 先に起こし、その後で先端を伸ばす
            const a = o.rest + (work - o.rest) * sw * sw * (3 - 2 * sw);
            const x = stroke * Math.max(0, (e - 0.5) / 0.5);
            swing.rotation.z = a;
            m.position.x = x;
            const c = Math.cos(a);
            const s = Math.sin(a);
            cyl.set([o.base[0], o.base[1], o.cylZ], [LV[0] * c - LV[1] * s, LV[0] * s + LV[1] * c, o.cylZ]);
            st.engage = e; st.angle = a; st.reach = o.s1 + NOSE + x;
            return st;
        }
        set(0, o.rest);
        /** 案内の面の先端（ライン座標） */
        function tip() {
            const c = Math.cos(st.angle);
            const s = Math.sin(st.angle);
            return [o.pivot[0] + (o.side < 0 ? -1 : 1) * (st.reach * c - T * s), o.pivot[1] + st.reach * s + T * c];
        }
        return { group: root, set: set, tip: tip, state: st };
    }

    // ------------------------------------------------------------
    // 2. スナバーロール（腕1本・ロール1本）
    // ------------------------------------------------------------
    /**
     * @param {object} o
     *   pivot: 腕の支点 [x, y]、reel: リールの芯 [x, y]、len: 腕の長さ、r: ロール半径、rest: 退避の角度（リールの側を0とする rad）
     *   driveZ: 揺動モーターの位置、halfW: ロールの半幅
     */
    function createSnubArm(mats, o) {
        const zroll = Z.makeZRoll;
        const side = o.reel[0] >= o.pivot[0] ? 1 : -1;
        const cx = Math.abs(o.reel[0] - o.pivot[0]);
        const cy = o.reel[1] - o.pivot[1];
        const d = Math.hypot(cx, cy);
        const w = o.halfW || 0.62;
        const root = new THREE.Group();
        root.position.set(o.pivot[0], o.pivot[1], 0);
        if (side < 0) root.rotation.y = Math.PI;
        const dz = o.driveZ * side;                     // 180度回して置く時は、手前と奥が入れ替わる
        const arm = new THREE.Group();
        const f = new THREE.Group();
        const zEnd = w + 0.075;
        const shaft = [Math.min(-zEnd, dz), Math.max(zEnd, dz)];
        f.add(zroll(0.046, shaft[1] - shaft[0], mats.safetyYellow, 0, 0, (shaft[0] + shaft[1]) / 2, 20));
        [-1, 1].forEach(function (s) { f.add(Z.makeArmPlate([[0, 0], [o.len * 0.5, (o.bow || 0)], [o.len, 0]], 0.13, 0.09, 0.040, mats.safetyYellow, s * (w + 0.045))); });
        f.add(zroll(0.030, w * 2, mats.safetyYellow, o.len * 0.42, (o.bow || 0) * 0.85, 0, 14));
        Z.compactGroup(f);
        const roll = zroll(o.r, w * 2, mats.rubberBelt, o.len, 0, 0, 26);
        arm.add(f, roll);
        root.add(arm);
        const st = { engage: 0, angle: o.rest, gap: 0 };
        /** engage: 0=退避 / 1=コイルの外周に当てる、coilR: コイルの半径。戻り値の gap はロールとコイルのすき間（m） */
        function set(engage, coilR) {
            const e = Z.clamp01(num(engage, 0));
            const c = Math.max(o.minR || 0.254, Math.min(0.90, num(coilR, 0.88)));
            const R = c + o.r;
            const k = (o.len * o.len + d * d - R * R) / (2 * o.len * d);
            const on = Math.atan2(cy, cx) - Math.acos(clampAbs(k));
            const a = o.rest + (on - o.rest) * e;
            arm.rotation.z = a;
            st.engage = e; st.angle = a;
            st.gap = Math.hypot(o.len * Math.cos(a) - cx, o.len * Math.sin(a) - cy) - R;
            return st;
        }
        set(0);
        return {
            group: root, roll: roll, set: set, state: st,
            /** ロールの芯（ライン座標） */
            center: function () { return [o.pivot[0] + side * o.len * Math.cos(st.angle), o.pivot[1] + o.len * Math.sin(st.angle)]; }
        };
    }

    // ------------------------------------------------------------
    // 3. マグネットガイド（磁石入りベルトコンベヤ）
    // ------------------------------------------------------------
    /**
     * 本体だけを作る。下面（板を吸い付ける面）が y=0、x は 0〜len。
     * 戻り値 setOn(true) で、磁石が効いていることを示す緑の表示灯に替わる
     */
    function createMagnetBody(mats, len, width) {
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const W = width || 1.0;
        const g = new THREE.Group();
        const H = 0.112;                    // ベルトの下面から上面まで
        const r = H / 2;
        [-1, 1].forEach(function (s) { g.add(box(len - 0.04, 0.10, 0.030, mats.frameBlue, len / 2, H / 2 + 0.004, s * (W / 2 + 0.018))); });
        g.add(box(len - 0.16, 0.055, W, mats.frameBlue, len / 2, H / 2, 0));                 // 磁石の箱
        [-0.36, 0, 0.36].forEach(function (k) {
            const z = k * W;
            [0.004, H - 0.004].forEach(function (y) { g.add(box(len - H, 0.008, W * 0.20, mats.rubberBelt, len / 2, y, z)); });
            [r, len - r].forEach(function (x) { g.add(zroll(r, W * 0.20, mats.rubberBelt, x, H / 2, z, 20)); });
        });
        // 磁石の並びを表す、赤と白の帯（側板の外）
        const n = Math.max(3, Math.round(len / 0.16));
        for (let i = 0; i < n; i++) g.add(box((len - 0.20) / n * 0.86, 0.034, 0.008, i % 2 ? mats.lineWhite : mats.safetyOrange, 0.10 + (len - 0.20) * (i + 0.5) / n, H / 2, W / 2 + 0.036));
        const lampAt = [len * 0.5, H + 0.030, W / 2 + 0.010];
        Z.compactGroup(g);
        const on = zroll(0.024, 0.05, mats.ledGreen, lampAt[0], lampAt[1], lampAt[2], 12);
        const off = zroll(0.024, 0.05, mats.darkSteel, lampAt[0], lampAt[1], lampAt[2], 12);
        const root = new THREE.Group();
        root.add(g, on, off);
        const st = { on: false };
        function setOn(v) { st.on = Boolean(v); on.visible = st.on; off.visible = !st.on; }
        setOn(false);
        return { group: root, height: H, setOn: setOn, state: st };
    }

    /**
     * 腕で振るマグネットガイド。
     * o: { pivot:[x,y], side:+1/-1（ガイドの伸びる向き）, s0: 支点から本体の始まりまで, len, off: 支点から見た吸着面の高さ（上が正）,
     *      armZ, rest: 退避で持ち上げる角度（rad）, width, tail: 腕を支点の反対側へ延ばす長さ（無ければ 0） }
     */
    function createMagnetArm(mats, o) {
        const box = Z.makeBox;
        const root = new THREE.Group();
        root.position.set(o.pivot[0], o.pivot[1], 0);
        if (o.side < 0) root.rotation.y = Math.PI;
        const swing = new THREE.Group();
        root.add(swing);
        const body = createMagnetBody(mats, o.len, o.width);
        body.group.position.set(o.s0, o.off, 0);
        swing.add(body.group);
        const f = new THREE.Group();
        const top = o.off + body.height;
        [-1, 1].forEach(function (s) {
            f.add(Z.makeZRoll(o.boss || 0.075, 0.045, mats.frameBlue, 0, 0, s * o.armZ, 22));
            f.add(Z.makeArmPlate([[-(o.tail || 0), 0], [0, 0], [o.s0 + 0.10, top + 0.010], [o.s0 + o.len - 0.12, top + 0.010]], 0.11, 0.06, 0.030, mats.frameBlue, s * o.armZ));
        });
        [o.s0 + 0.14, o.s0 + o.len - 0.16].forEach(function (x) { f.add(box(0.06, 0.045, o.armZ * 2, mats.frameBlue, x, top + 0.018, 0)); });
        if (o.shaft) f.add(Z.makeZRoll(0.034, o.armZ * 2, mats.frameBlue, 0, 0, 0, 16));
        Z.compactGroup(f);
        swing.add(f);
        let cyl = null;
        if (o.tail && o.cyl) {
            cyl = createSlimActuator(mats, 0.030, o.cyl.len);
            root.add(cyl.group);
        }
        const st = { engage: 0, angle: 0, on: false };
        /** engage: 0=持ち上げて退避 / 1=板のすぐ上へ下ろす、angle: 板の傾き（rad） */
        function set(engage, angle, restAngle) {
            const e = Z.clamp01(num(engage, 0));
            const work = num(angle, o.work || 0);
            const rest = num(restAngle, o.rest);
            const k = e * e * (3 - 2 * e);
            const a = rest + (work - rest) * k;
            swing.rotation.z = a;
            if (cyl) cyl.set([o.cyl.base[0], o.cyl.base[1], o.cyl.z], [-o.tail * Math.cos(a), -o.tail * Math.sin(a), o.cyl.z]);
            body.setOn(e > 0.95);
            st.engage = e; st.angle = a; st.on = body.state.on;
            return st;
        }
        set(0);
        return {
            group: root, set: set, state: st,
            /** 吸着面の両端（ライン座標） */
            face: function () {
                const c = Math.cos(st.angle);
                const s = Math.sin(st.angle);
                const sx = o.side < 0 ? -1 : 1;
                return [o.s0, o.s0 + o.len].map(function (x) { return [o.pivot[0] + sx * (x * c - o.off * s), o.pivot[1] + x * s + o.off * c]; });
            }
        };
    }

    Z.reelStripAngle = reelStripAngle;
    Z.createSlimActuator = createSlimActuator;
    Z.createThreadTable = createThreadTable;
    Z.createSnubArm = createSnubArm;
    Z.createMagnetBody = createMagnetBody;
    Z.createMagnetArm = createMagnetArm;
})(window);
