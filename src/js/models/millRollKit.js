/**
 * V7 圧延機ロール・組替台車キット（ロールと軸受箱は PLTCM・CGL 共用。組替台車は CGL 調質圧延機用。PLTCM 用は pushPullerCarKit.js）
 * ・段付きネック付きロール、左右一組のロールチョック
 * ・2ポジション横移動台＋3段伸縮プッシュプラーのロール組替台車
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const BARREL = 1.45;

    /** 胴・段付きネック・駆動端を持つロール1本（回転グループ）。o: { neck: 半径, drive, barrel: 胴の長さ, end: ネックの先端の位置 } */
    function buildRoll(mats, r, bodyMat, o) {
        const Z = global.ZRM;
        const g = new THREE.Group();
        const fixed = new THREE.Group();
        const len = o.barrel || BARREL;
        const half = len / 2;
        const end = o.end || half + 0.86;
        const cup = BARREL / 2;                     // 駆動端の継手は、胴の長さによらず同じ位置に付く
        fixed.add(Z.makeZRoll(r, len, bodyMat, 0, 0, 0, r > 0.4 ? 64 : 44));
        [1, -1].forEach(function (s) {
            fixed.add(Z.makeZRoll(r * 0.80, 0.07, mats.galvSteel, 0, 0, s * (half + 0.035), 36));
            fixed.add(Z.makeZRoll(o.neck, end - half, mats.galvSteel, 0, 0, s * (half + end) / 2, 32));
        });
        if (o.drive) fixed.add(Z.makeZRoll(o.neck * 0.82, 0.40, mats.galvSteel, 0, 0, -(cup + 1.02), 28), Z.makeBox(o.neck * 1.9, o.neck * 1.1, 0.26, mats.darkSteel, 0, 0, -(cup + 1.10)));
        Z.compactGroup(fixed);
        g.add(fixed);
        Z.addRollRotationMark(g, r * 0.62, half + 0.072, mats.safetyOrange);
        return g;
    }

    /** 左右1組のロールチョック。原点はロール軸芯。o.dy: 軸芯に対する箱の上下のずれ（省略時 0） */
    function buildChockPair(mats, o) {
        const Z = global.ZRM;
        const g = new THREE.Group();
        if (o.hook) Z.addChockCatch(g, mats, o);          // 組替のフックを掛ける耳とピン（操作側）
        [1, -1].forEach(function (s) {
            const w = o.w / 2;
            const h = o.h / 2;
            // 角を落とした鋳鋼ブロック＋中央の軸受ボス
            g.add(Z.makePlate([[-w, -h * 0.72], [-w * 0.86, -h], [w * 0.86, -h], [w, -h * 0.72], [w, h * 0.72], [w * 0.86, h], [-w * 0.86, h], [-w, h * 0.72]], o.d, o.mat, 0, o.dy || 0, s * o.z));
            // 中間ロールチョックの耳（ベンディングシリンダーのラムを受ける）
            if (o.ear) [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sy) { g.add(Z.makeBox(0.085, 0.13, Math.min(0.34, o.d * 0.8), o.mat, sx * (w + 0.030), sy * -0.052, s * o.z)); }); });
            const f = Z.makeBoltedFlange(o.capR, 0.07, 12, mats.galvSteel, mats.darkSteel);
            f.position.set(0, 0, s * (o.z + o.d / 2 + 0.035));
            g.add(f, Z.makeZRoll(o.capR * 0.52, 0.06, s > 0 ? mats.brass : mats.darkSteel, 0, 0, s * (o.z + o.d / 2 + 0.085), 26));
            [-1, 1].forEach(function (sx) {
                // 摺動ライナーと吊り金具、オイルミスト継手
                g.add(Z.makeBox(0.022, o.h * 0.70, o.d * 0.82, mats.brass, sx * (w + 0.008), o.dy || 0, s * o.z));
                g.add(Z.makeZRoll(0.018, 0.07, mats.brass, sx * w * 0.62, h * 0.50, s * (o.z + o.d / 2 + 0.03), 10));
            });
        });
        return g;
    }

    /**
     * ロール組替台車。o: { x, waitZ, workZ, slot, passY, pusherH, grips:[把持高さ], oldSet, newSet }
     * railY: チョックを受けるレールの中心高さ（省略時は 6Hi 用の 0.703）
     * parent へ台車、rails へ走行レールを追加する。
     */
    function createRollChangerCar(parent, rails, mats, o) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const post = Z.makePost;
        const clamp01 = Z.clamp01;
        const sx = o.x;
        const PASS = o.passY;
        const SLOT = o.slot;
        const STROKE = o.workZ;
        const RY = isFinite(o.railY) ? o.railY : 0.703;
        [-0.86, 0.86].forEach(function (dx) {
            rails.add(box(0.24, 0.02, 10.7, mats.darkSteel, sx + dx, 0.012, 8.50), box(0.07, 0.07, 10.7, mats.galvSteel, sx + dx, 0.055, 8.50));
            for (let z = 3.4; z < 13.7; z += 0.7) rails.add(box(0.20, 0.03, 0.10, mats.galvSteel, sx + dx, 0.03, z));
            const s = Z.makePlate([[-0.16, 0], [0.18, 0], [-0.06, 0.36], [-0.16, 0.36]], 0.14, mats.safetyYellow, 0, 0, 0);
            s.rotation.y = Math.PI / 2;
            s.position.set(sx + dx, 0.02, 13.86);
            rails.add(s);
        });
        const car = new THREE.Group();
        car.position.set(sx, 0, o.waitZ);
        const b = new THREE.Group();
        [-0.86, 0.86].forEach(function (x) {
            b.add(box(0.18, 0.26, 6.05, mats.safetyOrange, x, 0.40, 1.27));
            [-1.35, 1.30, 3.80].forEach(function (z) {
                Z.addRailWheel(b, mats, x, 0.09 + 0.125, z, 0.125);
                b.add(box(0.05, 0.24, 0.32, mats.safetyOrange, x + Math.sign(x) * 0.10, 0.28, z));
            });
        });
        [-1.68, -0.60, 0.60, 1.75, 3.0, 4.22].forEach(function (z) { b.add(box(1.60, 0.20, 0.14, mats.safetyOrange, 0, 0.40, z)); });
        // 横移動テーブルの直動レール
        [-1.28, 1.28].forEach(function (z) { b.add(box(2.50, 0.05, 0.16, mats.safetyOrange, 0, 0.545, z), box(2.46, 0.03, 0.06, mats.galvSteel, 0, 0.580, z)); });
        b.add(box(1.50, 0.03, 2.30, mats.checkerPlate || mats.galvSteel, 0, 0.53, 3.05));
        // 伸縮プッシュプラーの外筒架台・駆動装置
        [2.15, 3.90].forEach(function (z) {
            b.add(box(0.12, 1.00, 0.14, mats.frameBlue, -0.24, 1.02, z), box(0.12, 1.00, 0.14, mats.frameBlue, 0.24, 1.02, z), box(0.60, 0.10, 0.18, mats.frameBlue, 0, 1.44, z));
        });
        [-0.155, 0.155].forEach(function (x) { b.add(box(0.035, 0.36, 2.25, mats.safetyYellow, x, PASS + 0.02, 3.08)); });
        [-0.17, 0.21].forEach(function (y) { b.add(box(0.345, 0.03, 2.25, mats.safetyYellow, 0, PASS + y, 3.08)); });
        const m = Z.makeCoolingMotor(0.12, 0.30, mats.motorBody, mats.darkSteel);
        m.rotation.y = Math.PI / 2;
        m.position.set(0.42, PASS + 0.02, 3.95);
        b.add(m, box(0.22, 0.28, 0.24, mats.frameBlue, 0.22, PASS + 0.02, 3.95));
        const m2 = Z.makeCoolingMotor(0.115, 0.30, mats.motorBody, mats.darkSteel);
        m2.rotation.y = Math.PI / 2;
        m2.position.set(0.30, 0.34, 3.55);
        b.add(m2, box(0.20, 0.24, 0.24, mats.frameBlue, 0.02, 0.32, 3.55));
        // 油圧ユニット・操作盤・手すり・回転灯
        b.add(box(0.44, 0.52, 0.80, mats.frameTeal, -0.52, 0.80, 3.65), post(0.07, 0.28, mats.safetyOrange, -0.52, 1.20, 3.90, 18), box(0.30, 0.56, 0.20, mats.panelPaint, 0.56, 1.02, 2.65), box(0.06, 0.26, 0.06, mats.galvSteel, 0.56, 0.64, 2.65));
        b.add(post(0.012, 0.20, mats.galvSteel, 0.56, 1.40, 2.65, 8), post(0.04, 0.08, mats.ledAmber, 0.56, 1.54, 2.65, 16));
        b.add(Z.makeHandrail([-0.86, 0.54, 2.10], [-0.86, 0.54, 4.24], 1.0, mats.safetyYellow));
        Z.compactGroup(b);
        car.add(b);

        // 横移動テーブル（旧ロール受け・新ロール受け）
        const table = new THREE.Group();
        const tf = new THREE.Group();
        [-1.28, 1.28].forEach(function (z) { tf.add(box(2.16, 0.075, 0.46, mats.frameTeal, 0, 0.640, z)); });
        [-SLOT, SLOT].forEach(function (x) {
            [-0.40, 0.40].forEach(function (dx) { tf.add(box(0.10, 0.055, 3.10, mats.galvSteel, x + dx, RY, 0)); if (RY > 0.8) tf.add(box(0.06, RY - 0.70, 2.90, mats.frameTeal, x + dx, (RY + 0.65) / 2, 0)); });
            // 上側チョック用の横倒れ止め
            [-0.505, 0.505].forEach(function (dx) { [-1.28, 1.28].forEach(function (z) { tf.add(box(0.035, 0.62, 0.20, mats.frameTeal, x + dx, 0.98 + RY - 0.703, z)); }); });
        });
        Z.compactGroup(tf);
        table.add(tf);
        car.add(table);
        const oldSet = o.oldSet;
        const newSet = o.newSet;
        car.add(oldSet, newSet);
        const shiftCyl = Z.createActuator(mats, 0.045, 0.72, mats.safetyOrange);
        car.add(shiftCyl.group);

        // 3段伸縮ビーム＋グリッパー
        const stages = [0.260, 0.205, 0.150].map(function (w, k) {
            const s = new THREE.Group();
            s.add(box(w, w * 1.15, 2.20, k === 2 ? mats.workRoll : mats.galvSteel, 0, PASS + 0.02, 3.08));
            if (k === 2) {
                s.add(box(0.44, o.pusherH, 0.10, mats.safetyYellow, 0, PASS, 1.93));
                o.grips.forEach(function (y) { [-0.14, 0.14].forEach(function (x) { s.add(box(0.045, 0.10, 0.20, mats.darkSteel, x, PASS + y, 1.80)); }); });
            }
            Z.compactGroup(s);
            car.add(s);
            return s;
        });
        parent.add(car);
        const u = { carGrp: car, pp: stages[2], table: table, oldSet: oldSet, newSet: newSet, sliding: [b, tf, oldSet, newSet].concat(stages) };
        /** s: { stroke, ext, shift, oldOn:'none'|'head'|'table', newOn:同 } */
        let mirrored = false;
        /** 組替のたびに左右の受台の役割（新ロール側・旧ロール側）を交代する。台車を瞬時に戻さずに次の組替へ続けるため */
        u.setMirrored = function (flag) { mirrored = Boolean(flag); };
        u.setState = function (q) {
            const s = mirrored ? { stroke: q.stroke, ext: q.ext, shift: 1 - clamp01(q.shift), oldOn: q.newOn, newOn: q.oldOn } : q;
            const a = clamp01(s.ext) * STROKE;
            car.position.z = o.waitZ + (o.workZ - o.waitZ) * clamp01(s.stroke);
            const tx = SLOT * (1 - 2 * clamp01(s.shift));
            table.position.x = tx;
            stages.forEach(function (g, k) { g.position.z = -a * (k + 1) / 3; });
            oldSet.visible = s.oldOn !== 'none';
            newSet.visible = s.newOn !== 'none';
            oldSet.position.set(s.oldOn === 'head' ? 0 : tx - SLOT, 0, s.oldOn === 'head' ? -a : 0);
            newSet.position.set(s.newOn === 'head' ? 0 : tx + SLOT, 0, s.newOn === 'head' ? -a : 0);
            shiftCyl.set([-0.86, 0.60, 0.55], [tx - 0.10, 0.60, 0.55]);
        };
        u.setState({ stroke: 0, ext: 0, shift: 0, oldOn: 'none', newOn: 'table' });
        return u;
    }

    global.ZRM.makeMillRoll = buildRoll;
    global.ZRM.makeChockPair = buildChockPair;
    global.ZRM.createRollChangerCar = createRollChangerCar;
})(window);
