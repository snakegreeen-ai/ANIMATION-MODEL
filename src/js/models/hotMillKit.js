/**
 * V11 熱間圧延機キット
 * 2段式／4段式の圧延スタンド（ハウジング・ロール・軸受箱・圧下シリンダー・駆動）と、竪ロール圧延機（エッジャー）を組み立てる。
 * 寸法は実寸。原点は「スタンド中心・床面」、ロールバイトの下面（板の下面）は o.pass。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    /** 胴・段付き首・駆動端を持つロール（回転グループ） */
    function hotRoll(mats, r, barrel, mat, drive) {
        const g = new THREE.Group();
        const f = new THREE.Group();
        const h = barrel / 2;
        const n = Math.max(0.16, r * 0.55);
        f.add(Z.makeZRoll(r, barrel, mat, 0, 0, 0, r > 0.5 ? 60 : 44));
        [1, -1].forEach(function (s) { f.add(Z.makeZRoll(r * 0.80, 0.08, mats.galvSteel, 0, 0, s * (h + 0.04), 36), Z.makeZRoll(n, 0.90, mats.galvSteel, 0, 0, s * (h + 0.50), 30)); });
        if (drive) f.add(Z.makeZRoll(n * 0.82, 0.44, mats.galvSteel, 0, 0, -(h + 1.10), 26), Z.makeBox(n * 1.7, n * 1.05, 0.28, mats.darkSteel, 0, 0, -(h + 1.20)));
        Z.compactGroup(f);
        g.add(f);
        Z.addRollRotationMark(g, r * 0.60, h + 0.085, mats.safetyOrange);
        return g;
    }

    /** ワークロール1組（上下・軸受箱付き）。組替で引き出す固定表示用 */
    function workRollSet(mats, r, barrel, pass, fresh) {
        const g = new THREE.Group();
        const mat = fresh ? mats.chromeRoll : mats.workRoll;
        [1, -1].forEach(function (s) {
            const y = pass + s * (r + 0.012);
            const roll = hotRoll(mats, r, barrel, mat, true);
            roll.position.y = y;
            const c = Z.makeChockPair(mats, chockOf(mats, r, barrel, 'wr'));
            dressChock(c, mats, r, 'wr', barrel);
            c.position.y = y;
            g.add(roll, c);
        });
        g.add(Z.makeBox(0.20, 0.12, 0.012, fresh ? mats.ledGreen : mats.safetyOrange, 0.30, pass + r + 0.2, barrel / 2 + 0.80));
        return Z.compactGroup(g);
    }
    function chockOf(mats, r, barrel, kind) {
        const z = barrel / 2 + 0.46;
        if (kind === 'bur') return { w: 1.36, h: r * 1.72, d: 0.60, z: z, capR: r * 0.56, mat: mats.chockSteel || mats.darkSteel };
        return { w: 1.02, h: r * 1.72, d: 0.54, z: z, capR: Math.min(0.30, r * 0.52), mat: mats.chockSteel || mats.darkSteel };
    }

    /** 操作側の軸受ふた。補強ロールは大きな丸ふたをボルトで締め、ワークロールは黄色い抜け止めが中央に見える */
    function dressChock(c, mats, r, kind, barrel) {
        const z = barrel / 2 + 0.46 + (kind === 'bur' ? 0.30 : 0.27);
        if (kind === 'bur') {
            const f = Z.makeBoltedFlange(r * 0.66, 0.10, 16, mats.chockSteel || mats.darkSteel, mats.galvSteel);
            f.position.z = z + 0.05;
            c.add(f, Z.makeZRoll(r * 0.40, 0.09, mats.darkSteel, 0, 0, z + 0.135, 36), Z.makeZRoll(r * 0.20, 0.05, mats.galvSteel, 0, 0, z + 0.20, 24));
            [-1, 1].forEach(function (s) { c.add(Z.makeBox(0.10, 0.16, 0.10, mats.brass, s * r * 0.74, -r * 0.62, z + 0.05)); });
        } else {
            const cap = Math.min(0.30, r * 0.52);
            c.add(Z.makeZRoll(cap * 0.46, 0.05, mats.safetyYellow, 0, 0, z + 0.24, 20));
            [-1, 1].forEach(function (s) { c.add(Z.makeZRoll(cap * 0.40, 0.12, mats.galvSteel, s * 0.40, 0, z + 0.06, 18)); });
        }
    }

    /**
     * 圧延スタンド。
     * o: { wr, bur（2段式は 0）, barrel, pass, gapMax, ids:{ housing, wr, bur, agc, drive }, drive:{ motorR, twin }, name, screw（電動圧下） }
     */
    function createHotStand(mats, o) {
        const box = Z.makeBox;
        const P = o.pass;
        const B = o.barrel;
        const four = o.bur > 0;
        const zc = B / 2 + 0.46;                // 軸受箱・ハウジングの中心
        const g = new THREE.Group();
        const yBur = o.wr * 2 + o.bur;
        const topRoll = four ? yBur + o.bur * 0.95 : o.wr * 1.95;    // パスラインから最上部の軸受箱上面まで
        const winTop = P + topRoll + o.gapMax + 0.46;
        const winBot = P - topRoll - 0.10;
        const yTop = winTop + 0.62;
        const yBot = winBot - 0.40;
        const win = four ? 0.73 : 0.80;                              // 窓の半幅
        const W = win + 0.52;

        // --- ハウジング（鋳鋼の額縁形フレーム2枚＋つなぎ梁） ---
        const hs = new THREE.Group();
        [-1, 1].forEach(function (s) {
            hs.add(Z.makeFramePlate([[-W, yBot], [W, yBot], [W, yTop - 0.35], [W - 0.30, yTop], [-W + 0.30, yTop], [-W, yTop - 0.35]],
                [[[-win, winBot], [win, winBot], [win, winTop - 0.12], [win - 0.12, winTop], [-win + 0.12, winTop], [-win, winTop - 0.12]]], 0.60, mats.housingSolid, 0, 0, s * zc));
            hs.add(box(W * 2 + 0.7, 0.22, 0.80, mats.darkSteel, 0, yBot + 0.11, s * zc));
            [-1, 1].forEach(function (k) { hs.add(box(0.05, topRoll * 1.7, 0.50, mats.brass, k * (win - 0.02), P, s * zc)); });
        });
        [-W + 0.22, W - 0.22].forEach(function (x) { hs.add(box(0.30, 0.42, zc * 2 - 0.5, mats.housingSolid, x, yTop - 0.42, 0), box(0.30, 0.34, zc * 2 - 0.5, mats.housingSolid, x, yBot + 0.42, 0)); });
        hs.add(box(1.5, 0.05, zc * 2 + (o.screw ? 1.42 : 0.5), mats.checkerPlate || mats.galvSteel, 0, yTop + 0.03, 0));
        if (o.name) [1].forEach(function (s) { hs.add(box(0.80, 0.42, 0.02, Z.makeSignMaterial([o.name], '#16425b', '#ffffff', 0.80, 0.42), 0, winTop + 0.30, s * (zc + 0.32))); });
        Z.compactGroup(hs);
        Z.tagEquipment(hs, o.ids.housing);
        g.add(hs);
        const rail = new THREE.Group();
        const railZ = zc + (o.screw ? 0.66 : 0.2);
        [-1, 1].forEach(function (s) { rail.add(Z.makeHandrail([-0.72, yTop + 0.05, s * railZ], [0.72, yTop + 0.05, s * railZ], 1.0, mats.safetyYellow)); });
        Z.compactGroup(rail);
        Z.tagEquipment(rail, o.ids.housing);
        g.add(rail);

        // --- ロール ---
        const spin = [];
        const add = function (parent, r, y, mat, id, drive, dir) {
            const roll = hotRoll(mats, r, B, mat, drive);
            roll.position.y = y;
            Z.tagEquipment(roll, id);
            parent.add(roll);
            spin.push({ mesh: roll, r: r, dir: dir });
            return roll;
        };
        const chock = function (parent, r, y, kind, id) {
            const raw = Z.makeChockPair(mats, chockOf(mats, r, B, kind));
            dressChock(raw, mats, r, kind, B);
            const c = Z.compactGroup(raw);
            c.position.y = y;
            Z.tagEquipment(c, id);
            parent.add(c);
            return c;
        };
        const upper = new THREE.Group();        // 圧下で上下する部分
        const lowerWr = new THREE.Group();
        const upperWr = new THREE.Group();
        const wrMat = four ? mats.workRoll : mats.castIron;
        add(lowerWr, o.wr, P - o.wr, wrMat, o.ids.wr, true, 1);
        chock(lowerWr, o.wr, P - o.wr, 'wr', o.ids.wr);
        add(upperWr, o.wr, P + o.wr, wrMat, o.ids.wr, true, -1);
        chock(upperWr, o.wr, P + o.wr, 'wr', o.ids.wr);
        upper.add(upperWr);
        g.add(lowerWr, upper);
        if (four) {
            add(g, o.bur, P - yBur, mats.bubRoll, o.ids.bur, false, -1);
            chock(g, o.bur, P - yBur, 'bur', o.ids.bur);
            add(upper, o.bur, P + yBur, mats.bubRoll, o.ids.bur, false, 1);
            chock(upper, o.bur, P + yBur, 'bur', o.ids.bur);
        }

        // --- 圧下（油圧シリンダー、粗圧延は電動スクリュー併用） ---
        const agcFix = new THREE.Group();
        const agcMove = new THREE.Group();
        const seat = P + topRoll;               // 軸受箱の上面（すき間0の時）
        [-1, 1].forEach(function (s) {
            agcFix.add(Z.makePost(o.screw ? 0.24 : 0.34, winTop - seat - o.gapMax + 0.02, o.screw ? mats.frameBlue : mats.safetyOrange, 0, (winTop + seat + o.gapMax) / 2 + 0.01, s * zc, 30));
            agcMove.add(Z.makePost(o.screw ? 0.16 : 0.26, o.gapMax + 0.14, mats.galvSteel, 0, seat + (o.gapMax + 0.14) / 2, s * zc, 28), Z.makePost(0.32, 0.05, mats.darkSteel, 0, seat + 0.025, s * zc, 28));
            if (o.screw) {
                // 圧下スクリューを回す大きな減速機。操作側から、電動機の丸いふたが縦に2つ見える
                agcFix.add(box(1.16, 0.92, 0.94, mats.panelPaint, 0, yTop + 0.52, s * zc), box(1.28, 0.07, 1.06, mats.panelPaint, 0, yTop + 0.66, s * zc), box(1.24, 0.10, 1.02, mats.darkSteel, 0, yTop + 0.09, s * zc), Z.makePost(0.21, 0.42, mats.galvSteel, 0, yTop + 1.18, s * zc, 24));
                [[-0.24, 0.72], [0.26, 0.34]].forEach(function (p) { const f = Z.makeBoltedFlange(0.20, 0.09, 10, mats.galvSteel, mats.darkSteel); f.position.set(p[0], yTop + p[1], s * (zc + 0.51)); agcFix.add(f, Z.makeZRoll(0.10, 0.06, mats.safetyOrange, p[0], yTop + p[1], s * (zc + 0.58), 18)); });
                [-0.52, 0.52].forEach(function (dx) { agcFix.add(box(0.05, 0.84, 0.05, mats.panelPaint, dx, yTop + 0.52, s * (zc + 0.49))); });
                const m = Z.makeCoolingMotor(0.24, 0.62, mats.motorBody, mats.darkSteel);
                m.rotation.y = Math.PI / 2;
                m.position.set(-0.98, yTop + 0.40, s * (zc - 0.15));
                agcFix.add(m);
            } else {
                agcFix.add(box(0.34, 0.26, 0.40, mats.panelPaint, 0.42, yTop + 0.18, s * zc), Z.makeHose([[0.42, yTop + 0.2, s * zc], [0.6, yTop - 0.1, s * (zc + 0.34)], [0.40, winTop - 0.1, s * (zc + 0.36)], [0.2, winTop - 0.2, s * (zc + 0.30)]], 0.026, mats.hoseRubber, 14));
            }
        });
        if (o.screw) agcFix.add(Z.makeZRoll(0.06, zc * 2, mats.galvSteel, 0.30, yTop + 0.40, 0, 16));
        Z.compactGroup(agcFix);
        Z.compactGroup(agcMove);
        Z.tagEquipment(agcFix, o.ids.agc);
        Z.tagEquipment(agcMove, o.ids.agc);
        g.add(agcFix);
        upper.add(agcMove);

        // --- 駆動（スピンドル → ピニオンスタンド → 減速機 → 主電動機） ---
        const spindles = [];
        if (o.drive) {
            const D = o.drive;
            const dr = new THREE.Group();
            const zs = -(B / 2 + 1.36);
            const zp = zs - 2.0;
            const pinY = [P - o.wr, P + o.wr];
            if (D.twin) {
                // 上下ロールを別々の電動機で回す（粗圧延機）
                pinY.forEach(function (y, i) {
                    const z = zp - 1.5 - (i ? 0 : 3.2);
                    dr.add(Z.makeZRoll(D.motorR, 2.4, mats.motorBody, 0, i ? y + 0.30 : y + 0.10, z - 1.0, 46));
                    dr.add(Z.makeZRoll(D.motorR * 0.55, 3.0, mats.frameBlue, 0, i ? y + 0.30 : y + 0.10, z - 1.0, 36), Z.makeZRoll(0.20, Math.abs(z - zp) + 1.4, mats.galvSteel, 0, i ? y + 0.30 : y + 0.10, (z + zp) / 2 + 0.4, 24));
                    dr.add(box(D.motorR * 1.9, Math.max(0.3, y - D.motorR * 0.4), 2.0, mats.darkSteel, 0, Math.max(0.3, y - D.motorR * 0.4) / 2, z - 1.0));
                });
                dr.add(box(1.5, 0.8, 0.5, mats.frameBlue, 0, 0.4, zp + 0.1));
            } else {
                const pg = Z.buildGearcase(mats, { w: 1.35, h: P + o.wr + 0.62, d: 1.15, shaftY: P, bearingR: 0.26 });
                pg.position.set(0, 0, zp - 0.6);
                const rg = Z.buildGearcase(mats, { w: 2.0, h: 2.1, d: 1.35, shaftY: P, bearingR: 0.30 });
                rg.position.set(0, 0, zp - 2.55);
                dr.add(pg, rg, Z.makeZRoll(0.15, 0.6, mats.galvSteel, 0, P, zp - 1.55, 24), Z.makeZRoll(0.24, 0.5, mats.safetyYellow, 0, P, zp - 3.55, 28));
                dr.add(Z.makeZRoll(D.motorR, 2.3, mats.motorBody, 0, P + 0.10, zp - 5.1, 48), Z.makeZRoll(D.motorR * 0.62, 2.8, mats.frameBlue, 0, P + 0.10, zp - 5.1, 36));
                dr.add(box(D.motorR * 1.8, Math.max(0.2, P + 0.1 - D.motorR * 0.62), 2.1, mats.darkSteel, 0, Math.max(0.2, P + 0.1 - D.motorR * 0.62) / 2, zp - 5.1), Z.makeControlBox(1.1, 0.75, 1.5, mats, 0, P + 0.10 + D.motorR + 0.28, zp - 5.1));
            }
            Z.compactGroup(dr);
            Z.tagEquipment(dr, o.ids.drive);
            g.add(dr);
            pinY.forEach(function (y, i) {
                const s = new THREE.Group();
                const f = new THREE.Group();
                const y1 = D.twin ? (i ? y + 0.30 : y + 0.10) : P + (i ? 0.30 : -0.30);
                const y0 = y;
                f.add(Z.makeCylinderBetween([0, 0, 0], [0, 0, -2.0], 0.115, mats.galvSteel, 22));
                [0, -2.0].forEach(function (z) { f.add(Z.makeZRoll(0.185, 0.36, mats.darkSteel, 0, 0, z, 26)); });
                f.add(box(0.05, 0.30, 0.05, mats.safetyOrange, 0, 0, -0.6));
                Z.compactGroup(f);
                s.add(f);
                Z.tagEquipment(s, o.ids.drive);
                g.add(s);
                spindles.push({ g: s, y0: y0, y1: y1, up: i });
                s.userData.zs = zs;
            });
        }

        let gap = 0;
        const place = function () {
            spindles.forEach(function (s) {
                const a = s.y0 + (s.up ? gap : 0);
                s.g.position.set(0, a, s.g.userData.zs);
                s.g.rotation.x = Math.atan2(a - s.y1, -2.0) + Math.PI;
            });
        };
        place();
        return {
            group: g, upper: upper, wr: [lowerWr, upperWr], yTop: yTop, zc: zc, housing: hs,
            /** 板厚(m)に合わせて上側を動かす */
            setGap: function (h) { gap = Math.max(0, Math.min(o.gapMax, isFinite(h) ? h : 0)); upper.position.y = gap; place(); },
            getGap: function () { return gap; },
            setWorkRollsVisible: function (v) { lowerWr.visible = upperWr.visible = Boolean(v); },
            /** 材料が dx 進んだ分だけロールを回す */
            roll: function (dx) { if (!dx || !isFinite(dx)) return; spin.forEach(function (s) { s.mesh.rotation.z = (s.mesh.rotation.z + s.dir * dx / s.r) % (Math.PI * 2); }); }
        };
    }

    /** 竪ロール圧延機（エッジャー）。板幅の両側から竪ロールで押す */
    function createEdger(mats, o) {
        const box = Z.makeBox;
        const g = new THREE.Group();
        const fr = new THREE.Group();
        const R = o.r;
        [-1, 1].forEach(function (s) {
            [-0.95, 0.95].forEach(function (x) { fr.add(box(0.36, 3.5, 0.62, mats.housingSolid, x, 1.75, s * 2.05)); });
            fr.add(box(2.26, 0.44, 0.62, mats.housingSolid, 0, 3.55, s * 2.05), box(2.26, 0.36, 0.62, mats.housingSolid, 0, 0.20, s * 2.05));
        });
        [-0.95, 0.95].forEach(function (x) { fr.add(box(0.36, 0.40, 3.6, mats.housingSolid, x, 3.55, 0)); });
        fr.add(box(0.80, 0.36, 0.02, Z.makeSignMaterial([o.name], '#16425b', '#ffffff', 0.80, 0.36), 0, 3.55, 2.37));
        [-1, 1].forEach(function (s) {
            const m = Z.makeVerticalTank(0.46, 1.1, mats.motorBody, mats);
            m.position.set(0, 3.86, s * 1.25);
            fr.add(m, box(1.1, 0.34, 1.0, mats.frameBlue, 0, 3.80, s * 1.25));
        });
        Z.compactGroup(fr);
        g.add(fr);
        const sides = [-1, 1].map(function (s) {
            const u = new THREE.Group();
            const y = new THREE.Group();
            y.add(box(1.30, 0.30, 0.95, mats.safetyOrange, 0, o.pass + 0.72, 0), box(1.30, 0.26, 0.95, mats.safetyOrange, 0, o.pass - 0.52, 0), box(0.30, 1.5, 0.30, mats.safetyOrange, 0, o.pass + 0.10, s * 0.62));
            y.add(Z.makePost(0.13, 1.5, mats.galvSteel, 0, o.pass + 1.55, 0, 22), Z.makeZRoll(0.11, 0.7, mats.galvSteel, 0, o.pass + 0.10, s * 1.05, 22));
            Z.compactGroup(y);
            u.add(y);
            const roll = new THREE.Group();
            const rf = new THREE.Group();
            rf.add(Z.makePost(R, 0.62, mats.workRoll, 0, 0, 0, 46), Z.makePost(R * 1.14, 0.12, mats.workRoll, 0, -0.36, 0, 46), Z.makePost(R * 0.45, 1.2, mats.galvSteel, 0, 0, 0, 26));
            [0, 1, 2, 3].forEach(function (k) { rf.add(box(0.10, 0.02, 0.10, mats.safetyOrange, Math.cos(k * 1.571) * R * 0.75, 0.318, Math.sin(k * 1.571) * R * 0.75)); });
            Z.compactGroup(rf);
            roll.add(rf);
            roll.position.y = o.pass + 0.12;
            u.add(roll);
            g.add(u);
            return { g: u, roll: roll, s: s };
        });
        Z.tagEquipment(g, o.id);
        const api = {
            group: g,
            /** 板端からのすき間(m)。0 で接触 */
            setOpen: function (d) { sides.forEach(function (u) { u.g.position.z = u.s * (o.width / 2 + R + Math.max(0, Math.min(0.3, d))); }); },
            roll: function (dx) { if (!dx || !isFinite(dx)) return; sides.forEach(function (u) { u.roll.rotation.y = (u.roll.rotation.y + u.s * dx / R) % (Math.PI * 2); }); }
        };
        api.setOpen(0.1);
        return api;
    }

    /** サイドガイド（板を中央へ寄せる左右の案内板） */
    function createSideGuide(mats, o) {
        const g = new THREE.Group();
        const sides = [-1, 1].map(function (s) {
            const u = new THREE.Group();
            u.add(Z.makeBox(o.len, 0.30, 0.09, mats.darkSteel, 0, o.pass + 0.18, 0), Z.makeBox(o.len, 0.10, 0.20, mats.safetyYellow, 0, o.pass + 0.33, s * 0.10));
            [-o.len * 0.32, o.len * 0.32].forEach(function (x) { u.add(Z.makeZRoll(0.06, 1.0, mats.galvSteel, x, o.pass + 0.15, s * 0.52, 18), Z.makeBox(0.24, 0.30, 0.5, mats.frameBlue, x, o.pass + 0.13, s * 0.62)); });
            Z.compactGroup(u);
            g.add(u);
            return { g: u, s: s };
        });
        const base = new THREE.Group();
        [-1, 1].forEach(function (s) { base.add(Z.makeBox(o.len * 0.9, 0.16, 0.6, mats.frameBlue, 0, o.pass - 0.18, s * 1.62), Z.makeBox(o.len * 0.8, o.pass - 0.26, 0.4, mats.plantSteel, 0, (o.pass - 0.26) / 2, s * 1.62)); });
        Z.compactGroup(base);
        g.add(base);
        Z.tagEquipment(g, o.id);
        const api = { group: g, setOpen: function (d) { sides.forEach(function (u) { u.g.position.z = u.s * (o.width / 2 + 0.05 + Math.max(0, Math.min(0.5, d))); }); } };
        api.setOpen(0.1);
        return api;
    }

    Z.createHotStand = createHotStand;
    Z.createEdger = createEdger;
    Z.createSideGuide = createSideGuide;
    Z.makeWorkRollSet = workRollSet;
})(window);
