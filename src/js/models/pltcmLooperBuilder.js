/**
 * V12 PLTCM 地下横ルーパー ビルダー
 * ・帯鋼は入口で最下段まで降り、台車と固定ロールの間を往復しながら上の段へ移り、最上段から出口へ立ち上がる。
 *   最上段だけが台車の上を通るので、台車は出口の立上り位置（x1）を越えて下流（x2）まで走れる
 * ・台車が通り過ぎた所は、左右一対のスイングアームが閉じて各段の帯鋼を下から支える（空圧シリンダーで開閉）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const FLOOR_B1 = -4.12;
    const HT = 0.007;               // 帯鋼の半厚（表示用）
    const CR = 0.24;                // 方向転換ロールの半径
    const ARM_Z = 1.26;             // スイングアームの旋回軸
    const ARM_PITCH = 3.0;

    /** 左右一対のスイングアーム。setOpen(0=閉（帯鋼を支える）〜1=開（台車が通れる）) */
    function createSwingArm(mats, fixed, x, levels, ry) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const yT = levels[levels.length - 1];
        const sides = [1, -1].map(function (s) {
            const arm = new THREE.Group();
            const h = yT - ry + 0.02;
            arm.add(Z.makePost(0.050, h, mats.safetyYellow, 0, ry + h / 2, 0, 16));
            levels.forEach(function (y) {
                arm.add(Z.makeZRoll(0.045, 0.98, mats.chromeRoll, 0, y - HT - 0.047, -s * 0.70, 16));
                arm.add(box(0.07, 0.05, 1.10, mats.safetyYellow, 0.075, y - 0.085, -s * 0.62), box(0.10, 0.08, 0.03, mats.safetyYellow, 0.02, y - 0.06, -s * 1.20), box(0.10, 0.08, 0.03, mats.safetyYellow, 0.02, y - 0.06, -s * 0.19));
            });
            arm.add(box(0.05, 0.05, 0.20, mats.safetyYellow, 0, ry + 0.12, s * 0.08));      // シリンダーが押す腕
            Z.compactGroup(arm);
            arm.position.set(x, 0, s * ARM_Z);
            const rod = Z.makeXRoll(0.018, 0.34, mats.workRoll, 0, ry + 0.12, s * (ARM_Z + 0.16), 12);
            // 支柱・軸受・空圧シリンダー（本体は固定）
            fixed.add(box(0.14, -0.22 - FLOOR_B1, 0.14, mats.structureSteel, x + 0.10, (FLOOR_B1 - 0.22) / 2, s * 1.46));
            [ry + 0.05, yT - 0.02].forEach(function (y) { fixed.add(box(0.16, 0.08, 0.24, mats.darkSteel, x + 0.06, y, s * 1.34)); });
            fixed.add(Z.makeXRoll(0.045, 0.40, mats.airPipe, x + 0.52, ry + 0.12, s * (ARM_Z + 0.16), 18), Z.makeXRoll(0.052, 0.03, mats.darkSteel, x + 0.33, ry + 0.12, s * (ARM_Z + 0.16), 18), Z.makeXRoll(0.052, 0.03, mats.darkSteel, x + 0.71, ry + 0.12, s * (ARM_Z + 0.16), 18));
            // シリンダーの両端にある位置検出スイッチ
            [0.40, 0.64].forEach(function (d) { fixed.add(box(0.05, 0.03, 0.04, mats.hoseRubber, x + d, ry + 0.18, s * (ARM_Z + 0.16)), box(0.012, 0.012, 0.012, mats.ledAmber, x + d, ry + 0.20, s * (ARM_Z + 0.16))); });
            return { arm: arm, rod: rod, s: s };
        });
        // 左右のロッドは同じ動きなので1つにまとめる
        const rods = new THREE.Group();
        sides.forEach(function (q) { rods.add(q.rod); });
        Z.compactGroup(rods);
        let last = -1;
        return {
            x: x,
            meshes: sides.map(function (q) { return q.arm; }).concat(rods),
            getOpen: function () { return last; },
            setOpen: function (k) {
                const o = Z.clamp01(k);
                if (Math.abs(o - last) < 1e-3) return;
                last = o;
                sides.forEach(function (q) {
                    q.arm.rotation.y = q.s * o * Math.PI / 2;      // 上流側へ開き、下流から来る台車をよける
                });
                rods.position.x = x + 0.24 - 0.12 * o;
            }
        };
    }

    function buildPltcmLooper(root, mats, ctx, key, id) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const rolls = ctx.processRolls;
        const C = CR + HT;
        const o = L.LOOPERS[key];
        const step = (o.yTop - o.yBot) / o.n;
        const pr = step / 2;                    // 帯鋼中心線の巻付け半径
        const rr = pr - HT;
        const xl = o.x0 + pr + 0.28;            // 固定折返しロール
        const w = pr + 0.34;                    // 台車の寸法の基準
        const xMin = Math.max(xl + pr * 2 + 0.55, o.x0 + C * 2 + w);
        const xMax = o.x2 - pr - 0.95;
        const ry = o.yBot - 0.46;               // レール上面
        const g = new THREE.Group();
        const f = new THREE.Group();
        const reg = function (mesh, radius, inverted) { rolls.push({ mesh: mesh, radius: radius, inverted: inverted, looper: key }); };

        // 走行レールと支持脚
        [-1.0, 1.0].forEach(function (z) {
            const len = o.x2 - o.x0 - 0.6;
            f.add(box(len, 0.05, 0.07, mats.galvSteel, (o.x0 + o.x2) / 2, ry - 0.025, z));
            const b = Z.makeIBeam(len, 0.20, 0.16, 0.02, 0.014, mats.structureSteel, 'x');
            b.position.set((o.x0 + o.x2) / 2, ry - 0.15, z);
            f.add(b);
            const lh = ry - 0.25 - FLOOR_B1;
            for (let x = o.x0 + 0.5; x < o.x2 - 0.2; x += 1.8) if (lh > 0.05) f.add(box(0.16, lh, 0.16, mats.structureSteel, x, FLOOR_B1 + lh / 2, z));
            // 走行端の緩衝器
            [[o.x0 + 0.35, 1], [o.x2 - 0.35, -1]].forEach(function (q) { f.add(box(0.12, 0.34, 0.16, mats.safetyYellow, q[0], ry + 0.14, z), Z.makeXRoll(0.055, 0.16, mats.rubberBelt, q[0] + q[1] * 0.14, ry + 0.22, z, 16)); });
        });

        // 固定折返しロール（上流端）と出入口の方向転換ロール
        const fixedR = [];
        const partY = [];
        for (let k = 0; k < o.n / 2; k++) {
            const y = o.yBot + (2 * k + 1.5) * step;
            reg(Z.addLineRoll(g, f, mats, xl, y, rr, { len: 1.44, bearingZ: 0.86 }), rr, false);
            fixedR.push(RL(xl, y, pr, -1));
            partY.push(o.yBot + (2 * k + 0.5) * step);
        }
        const inR = RL(o.x0 + C, o.yBot + C, C, 1);
        const outR = RL(o.x1 - C, o.yTop + C, C, 1);
        [inR, outR].forEach(function (c) { reg(Z.addLineRoll(g, f, mats, c.x, c.y, CR, { len: 1.44, bearingZ: 0.86 }), CR, true); });
        [-1, 1].forEach(function (s) {
            const h = o.yTop + 0.40 - FLOOR_B1;
            f.add(box(0.30, h, 0.14, mats.frameTeal, xl, FLOOR_B1 + h / 2, s * 0.88), box(0.55, 0.05, 0.40, mats.darkSteel, xl, FLOOR_B1 + 0.025, s * 0.88));
            const h2 = inR.y + 0.20 - FLOOR_B1;
            f.add(box(0.22, h2, 0.14, mats.frameTeal, inR.x, FLOOR_B1 + h2 / 2, s * 0.88), box(0.50, 0.05, 0.40, mats.darkSteel, inR.x, FLOOR_B1 + 0.025, s * 0.88));
            // 出口ロールは台車の通り道の上にあるので、外側の柱から持ち出して支える
            f.add(box(0.18, -0.22 - FLOOR_B1, 0.16, mats.frameTeal, outR.x, (FLOOR_B1 - 0.22) / 2, s * 1.46), box(0.30, 0.18, 0.66, mats.frameTeal, outR.x, outR.y - 0.10, s * 1.15));
            f.add(box(outR.x - xl, 0.12, 0.10, mats.frameTeal, (outR.x + xl) / 2, o.yTop - 0.22, s * 0.93));
        });
        f.add(box(0.16, 0.16, 1.90, mats.frameTeal, xl, o.yTop + 0.42, 0));
        // 最上段の帯鋼を受けるローラー（台車はこの下をくぐる）
        const nTop = Math.max(2, Math.round((outR.x - xl - 1.2) / 1.6));
        for (let i = 0; i < nTop; i++) {
            const x = xl + 0.9 + (outR.x - xl - 1.6) * i / (nTop - 1);
            const m = zroll(0.07, 1.40, mats.chromeRoll, x, o.yTop - 0.078, 0, 20);
            g.add(m);
            reg(m, 0.07, false);
            [-0.80, 0.80].forEach(function (z) { f.add(box(0.12, 0.12, 0.18, mats.darkSteel, x, o.yTop - 0.10, z)); });
        }

        // スイングアーム
        const levels = [];
        for (let j = 0; j < o.n; j++) levels.push(o.yBot + j * step);
        const arms = [];
        for (let x = xl + pr + 1.75; x < xMax - w - 0.4; x += ARM_PITCH) {
            const ax = Math.abs(x - outR.x) < 0.75 ? outR.x + 0.80 : x;      // 出口の柱をよける
            const a = createSwingArm(mats, f, ax, levels, ry);
            a.meshes.forEach(function (m) { g.add(m); });
            arms.push(a);
        }
        Z.compactGroup(f);
        g.add(f);

        // ルーパー台車（側板・走行車輪・ロール・ロープ端金具）
        const car = new THREE.Group();
        const cf = new THREE.Group();
        const top = o.yTop - step + 0.14;
        [-0.86, 0.86].forEach(function (z) {
            cf.add(Z.makePlate([[-w * 0.75, ry + 0.17], [w + 0.18, ry + 0.17], [w + 0.18, top - 0.30], [w - 0.10, top], [-w * 0.55, top], [-w * 0.75, top - 0.30]], 0.08, mats.safetyYellow, 0, 0, z));
            [-w * 0.55, w * 0.95].forEach(function (x) {
                cf.add(zroll(0.13, 0.09, mats.galvSteel, x, ry + 0.13, z + Math.sign(z) * 0.14, 26), zroll(0.155, 0.02, mats.galvSteel, x, ry + 0.13, z + Math.sign(z) * 0.085, 26));
            });
            cf.add(box(0.20, 0.14, 0.10, mats.darkSteel, w + 0.24, ry + 0.30, z * 0.88), box(0.20, 0.14, 0.10, mats.darkSteel, -w * 0.75 - 0.06, ry + 0.30, z * 0.88));
        });
        [top - 0.16, ry + 0.26].forEach(function (y) { cf.add(box(0.14, 0.14, 1.66, mats.safetyYellow, w + 0.06, y, 0)); });
        cf.add(box(0.14, 0.12, 1.66, mats.safetyYellow, -w * 0.62, ry + 0.24, 0));
        partY.forEach(function (y) { reg(Z.addLineRoll(car, cf, mats, 0, y, rr, { len: 1.44, bearingZ: 0.98 }), rr, true); });
        Z.compactGroup(cf);
        car.add(cf);
        g.add(car);
        Z.tagEquipment(g, id);
        root.add(g);

        const strip = Z.createStrip(mats, 160);
        strip.mesh.name = 'pltcm_strip_looper_' + key;
        root.add(strip.mesh);
        let last = null;
        return {
            strip: strip,
            arms: arms,
            car: car,
            travel: [xMin, xMax],
            /** 0=空（貯蔵最小） / 1=満（貯蔵最大）。戻り値は台車の位置X */
            setPos: function (posNorm) {
                const p = Z.clamp01(posNorm);
                if (last !== null && Math.abs(p - last) < 1e-4) return car.position.x;
                last = p;
                const cx = xMin + (xMax - xMin) * p;
                car.position.x = cx;
                const list = [P(o.x0, 0.25), inR];
                partY.forEach(function (y, k) { list.push(RL(cx, y, pr, 1), fixedR[k]); });
                list.push(outR, P(o.x1, 0.25));
                strip.setPoints(Z.solveStripPath(list));
                // 台車の上流端がアームを通り過ぎてから閉じる（上流へ戻る時は、台車が届く前に開き終わる）
                const back = cx - w * 0.75 - 0.20;
                arms.forEach(function (a) { a.setOpen(1 - Z.clamp01((back - a.x) / 0.7)); });
                return cx;
            },
            /** 貯蔵長さ(m)。台車位置から求めた帯鋼の実経路長 */
            getStoredLength: function () { return Z.stripPathLength(strip.getPoints() || []); },
            setVisible: function (vis) { g.visible = Boolean(vis); }
        };
    }

    global.ZRM.buildPltcmLooper = buildPltcmLooper;
})(window);
