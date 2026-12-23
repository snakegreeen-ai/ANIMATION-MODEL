/**
 * V7 縦型ルーパーキット
 * ・4本柱の鉄塔、固定下部ロール、昇降台車（上部ロール）、ワイヤロープとウインチ
 * ・帯鋼は台車の高さから毎回計算し、台車が上がるほど貯蔵長が増える
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    /**
     * o: { x0:最初の上昇ストランド, n:ストランド数(偶数), pitch, r, y:入出側パスライン, yLow, yHigh, top, id, name,
     *      onRoll(entry): 回転するロールの登録 { mesh, radius, inverted, k:入側0〜出側1 } }
     */
    function createVerticalLooper(root, mats, o) {
        const box = Z.makeBox;
        const post = Z.makePost;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const RL = Z.stripRoll;
        const P = Z.stripPoint;
        const HT = o.pitch / 2 - o.r;
        const c = o.r + HT;
        const x1 = o.x0 + o.pitch * (o.n - 1);
        const xa = o.x0 - 1.0;
        const xb = x1 + 1.0;
        const cx = (xa + xb) / 2;
        const len = xb - xa;
        const CZ = 1.36;
        const nTop = o.n / 2;
        const g = new THREE.Group();
        const f = new THREE.Group();

        // --- 鉄塔 ---
        [xa, xb].forEach(function (x) {
            [-CZ, CZ].forEach(function (z) {
                const b = Z.makeIBeam(o.top, 0.34, 0.30, 0.030, 0.022, mats.frameTeal, 'y');
                b.position.set(x, o.top / 2, z);
                f.add(b, box(0.62, 0.05, 0.62, mats.darkSteel, x, 0.025, z));
                [-0.22, 0.22].forEach(function (d) { f.add(post(0.025, 0.12, mats.galvSteel, x + d, 0.09, z + 0.20, 8), post(0.025, 0.12, mats.galvSteel, x + d, 0.09, z - 0.20, 8)); });
                // 台車の案内レール（柱の内側）
                f.add(box(0.07, o.top - 1.2, 0.10, mats.galvSteel, x + (x < cx ? 0.20 : -0.20), (o.top + 1.2) / 2, z * 0.80));
                f.add(box(0.10, 0.14, 0.16, mats.frameTeal, x + (x < cx ? 0.16 : -0.16), 1.3, z * 0.86), box(0.10, 0.14, 0.16, mats.frameTeal, x + (x < cx ? 0.16 : -0.16), o.top - 0.15, z * 0.86));
            });
            [3.3, 7.0, o.top - 0.15].forEach(function (y) { f.add(box(0.18, 0.20, CZ * 2, mats.frameTeal, x, y + (x < cx ? 0 : 0), 0)); });
        });
        [-CZ, CZ].forEach(function (z) {
            [3.3, 7.0, o.top - 0.15].forEach(function (y) { f.add(box(len, 0.22, 0.16, mats.frameTeal, cx, y, z)); });
            // 筋交い（駆動側だけに配置し、操作側から内部が見えるようにする）
            if (z < 0) [[0.3, 3.2], [3.4, 6.9], [7.1, o.top - 0.3]].forEach(function (s, i) {
                f.add(Z.makeCylinderBetween([i % 2 ? xb : xa, s[0], z], [i % 2 ? xa : xb, s[1], z], 0.05, mats.frameTeal, 10));
            });
        });

        // --- 固定下部ロール（両端は水平パスとの方向転換を兼ねる） ---
        const bottoms = [];
        const by = o.y + c;
        for (let j = 0; j <= nTop; j++) {
            const x = o.x0 + (2 * j - 0.5) * o.pitch;
            const m = Z.addLineRoll(g, f, mats, x, by, o.r, { len: 1.46, bearingZ: 0.90 });
            o.onRoll({ mesh: m, radius: o.r, inverted: true, k: j / nTop });
            bottoms.push(RL(x, by, c, 1));
        }
        [-0.90, 0.90].forEach(function (z) {
            f.add(box(len - 0.5, 0.22, 0.20, mats.frameTeal, cx, by - 0.24, z));
            const legs = Math.max(2, Math.round(len / 1.9));
            for (let i = 0; i <= legs; i++) {
                const x = xa + 0.45 + (len - 0.9) / legs * i;
                f.add(box(0.18, by - 0.35, 0.18, mats.frameTeal, x, (by - 0.35) / 2, z), box(0.40, 0.04, 0.36, mats.darkSteel, x, 0.02, z));
            }
        });

        // --- 上部プラットフォーム・滑車・ウインチ ---
        f.add(box(len + 0.5, 0.06, 0.70, mats.checkerPlate || mats.galvSteel, cx, o.top + 0.03, 1.02), box(len + 0.5, 0.06, 0.70, mats.checkerPlate || mats.galvSteel, cx, o.top + 0.03, -1.02));
        [1.34, -1.34].forEach(function (z) { f.add(Z.makeHandrail([xa - 0.2, o.top + 0.05, z], [xb + 0.2, o.top + 0.05, z], 0.95, mats.safetyYellow)); });
        const ropeX = [xa + 0.62, xb - 0.62];
        const WZ = -2.55;
        ropeX.forEach(function (x) {
            [-1.10, 1.10].forEach(function (z) {
                f.add(xroll(0.20, 0.09, mats.safetyYellow, x, o.top + 0.30, z, 28), xroll(0.05, 0.30, mats.darkSteel, x, o.top + 0.30, z, 12), box(0.05, 0.34, 0.12, mats.darkSteel, x + 0.09, o.top + 0.17, z), box(0.05, 0.34, 0.12, mats.darkSteel, x - 0.09, o.top + 0.17, z));
            });
            // ロープは滑車列を通って駆動側のウインチへ下りる
            f.add(Z.makeCylinderBetween([x, o.top + 0.50, 1.10], [x, o.top + 0.50, WZ + 0.20], 0.014, mats.darkSteel, 6));
            f.add(xroll(0.20, 0.09, mats.safetyYellow, x, o.top + 0.30, WZ + 0.20, 28), box(0.14, 0.14, 1.35, mats.frameTeal, x, o.top + 0.05, WZ + 0.72));
            f.add(Z.makeCylinderBetween([x, o.top + 0.30, WZ], [x, 1.02, WZ], 0.014, mats.darkSteel, 6));
        });
        const drums = new THREE.Group();
        drums.position.set(cx, 0.78, WZ - 0.24);
        const d = new THREE.Group();
        d.add(xroll(0.24, len - 0.8, mats.galvSteel, 0, 0, 0, 30));
        [-1, 1].forEach(function (s) {
            for (let i = 0; i < 8; i++) d.add(xroll(0.252, 0.016, mats.darkSteel, s * (len / 2 - 0.62) - s * i * 0.05, 0, 0, 26));
            d.add(xroll(0.31, 0.03, mats.safetyYellow, s * (len / 2 - 0.46), 0, 0, 30), box(0.02, 0.10, 0.05, mats.safetyOrange, s * (len / 2 - 0.44), 0.20, 0));
        });
        Z.compactGroup(d);
        drums.add(d);
        f.add(box(len + 0.4, 0.14, 0.95, mats.darkSteel, cx, 0.07, WZ - 0.24));
        [xa + 0.22, xb - 0.22].forEach(function (x) { f.add(box(0.14, 0.85, 0.46, mats.frameBlue, x, 0.55, WZ - 0.24)); });
        const mt = Z.makeCoolingMotor(0.24, 0.60, mats.motorBody, mats.darkSteel);
        mt.rotation.y = Math.PI / 2;
        mt.position.set(xb + 0.78, 0.78, WZ - 0.24);
        f.add(mt, box(0.42, 0.62, 0.52, mats.frameBlue, xb + 0.12, 0.66, WZ - 0.24), box(0.62, 0.48, 0.42, mats.darkSteel, xb + 0.78, 0.30, WZ - 0.24));
        // 保守用はしご・銘板
        const ld = Z.makeLadder(o.top, mats.safetyYellow, true);
        ld.rotation.y = -Math.PI / 2;
        ld.position.set(xa - 0.35, 0, -0.95);
        f.add(ld);
        f.add(box(2.4, 0.44, 0.03, Z.makeSignMaterial([o.name], '#1f3a5a', '#ffffff', 2.4, 0.44), cx, o.top - 0.15, CZ + 0.10));
        Z.compactGroup(f);
        g.add(f, drums);

        // --- 昇降台車 ---
        const car = new THREE.Group();
        const cf = new THREE.Group();
        const tops = [];
        for (let j = 0; j < nTop; j++) {
            const x = o.x0 + (2 * j + 0.5) * o.pitch;
            const m = Z.addLineRoll(car, cf, mats, x, 0, o.r, { len: 1.46, bearingZ: 0.90 });
            o.onRoll({ mesh: m, radius: o.r, inverted: false, k: (j + 0.5) / nTop });
            tops.push(x);
        }
        [-0.90, 0.90].forEach(function (z) { cf.add(box(len - 0.72, 0.26, 0.18, mats.safetyYellow, cx, 0.27, z), box(len - 0.72, 0.04, 0.26, mats.safetyYellow, cx, 0.41, z)); });
        [xa + 0.42, xb - 0.42].forEach(function (x) {
            cf.add(box(0.18, 0.26, 2.12, mats.safetyYellow, x, 0.27, 0));
            [-1, 1].forEach(function (s) {
                const e = x < cx ? -1 : 1;
                [0.02, 0.56].forEach(function (y) { cf.add(zroll(0.075, 0.09, mats.galvSteel, x + e * 0.09, y, s * CZ * 0.80, 20)); });
                cf.add(box(0.12, 0.72, 0.05, mats.safetyYellow, x + e * 0.06, 0.29, s * (CZ * 0.80 - 0.09)));
                cf.add(box(0.10, 0.18, 0.10, mats.darkSteel, ropeX[x < cx ? 0 : 1], 0.48, s * 1.02));
            });
        });
        Z.compactGroup(cf);
        car.add(cf);
        const ropes = [];
        ropeX.forEach(function (x) { [-1.10, 1.10].forEach(function (z) { const r = post(0.014, 1, mats.darkSteel, x, 0, z, 6); g.add(r); ropes.push(r); }); });
        g.add(car);
        Z.tagEquipment(g, o.id);
        root.add(g);
        Z.addContactShadow(root, mats, cx, 0, 0, len + 1.2, 4.2);

        const strip = Z.createStrip(mats, 220);
        root.add(strip.mesh);
        let last = null;
        let stored = 0;
        const api = {
            group: g, car: car, strip: strip, xa: xa, xb: xb,
            /** 0=空（台車下降） / 1=満（台車上昇） */
            setPos: function (v) {
                const p = Z.clamp01(v);
                if (last !== null && Math.abs(p - last) < 1e-4) return car.position.y;
                const y = o.yLow + (o.yHigh - o.yLow) * p;
                drums.rotation.x = -(y - o.yLow) / 0.24;
                last = p;
                car.position.y = y;
                ropes.forEach(function (r) { const y0 = y + 0.55; const y1 = o.top + 0.30; r.scale.y = Math.max(0.05, y1 - y0); r.position.y = (y0 + y1) / 2; });
                const list = [P(xa - 0.35, o.y)];
                for (let j = 0; j < nTop; j++) list.push(bottoms[j], RL(tops[j], y, c, -1));
                list.push(bottoms[nTop], P(xb + 0.35, o.y));
                strip.setPoints(Z.solveStripPath(list));
                stored = 0;
                const q = strip.getPoints();
                for (let i = 1; i < q.length; i++) stored += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
                return y;
            },
            getPos: function () { return last; },
            /** 貯蔵長さ(m)。台車位置から求めた帯鋼の実経路長 */
            getStoredLength: function () { return stored; }
        };
        api.setPos(0.5);
        return api;
    }

    Z.createVerticalLooper = createVerticalLooper;
})(window);
