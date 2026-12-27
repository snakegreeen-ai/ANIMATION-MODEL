/**
 * V18 PLTCM ロール組替台車（4段レール＋車輪で走るプッシュプラー）
 * ・本体台車: 床より低いピットの中のレールを走り、ミルの前まで出る
 * ・サイドシフト台: 床すれすれの低さ（プッシュプラーのレールより下）で、左右2組のロール置き場をずらす
 * ・ロール置き場: 4段のレール棚。上から 上IMR・上WR・下WR・下IMR の軸受箱（チョック）が1段ずつ載る
 * ・プッシュプラー: 床の高さのレールを車輪で走る小さな台車。フックをチョックのピンに掛け、押し込みと引き戻しを行う
 * 部品の座標は台車の中心が原点。ロールの出し入れは -Z 向き。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const CHOCK_FACE = 1.45;      // チョックの手前の面（ロール組の中心からの距離）
    const PIN_Z = 1.515;          // フックを掛けるピンの位置
    const HOOK_X = 0.36;          // フックとピンの左右位置
    const PIN_DOWN = 0.055;       // ピンの高さ（チョックの上端から下）。フックの腕は、上の段とのすき間へ入る
    const HOOK_LIFT = 0.08;       // フックを外すときの持ち上げ量
    const BACK_OFF = 0.25;        // フックを外した後、サイドシフトに備えて下がる距離
    const SHELF = Object.freeze({ x0: 0.35, x1: 0.60, t: 0.036, post: 0.585 });   // 棚の幅・厚さ・柱の位置
    const RAIL_Y = 0.12;          // プッシュプラーが走るレールの上面（ほぼ床の高さ）
    const RAIL_X = 0.27;
    const WHEEL_R = 0.08;
    const DECK = Object.freeze({ front: -2.21, table: 1.60, rear: 3.62 });
    const MILL_RAIL = Object.freeze({ z0: 1.80, z1: 2.86 });   // ミルの中の受けレール（シャッターの内側まで）

    /** チョックの手前の面の上寄りに付ける、フック掛け用の耳とピン。o.h: チョックの高さ */
    function addChockCatch(g, mats, o) {
        const Z = global.ZRM;
        const y = o.h / 2 - PIN_DOWN;
        [-HOOK_X, HOOK_X].forEach(function (x) {
            [-0.030, 0.030].forEach(function (dx) { g.add(Z.makeBox(0.014, 0.070, 0.095, mats.galvSteel, x + dx, y, CHOCK_FACE + 0.0475)); });
            g.add(Z.makeXRoll(0.016, 0.074, mats.brass, x, y, PIN_Z, 14));
        });
    }

    /** 4段の棚と、その間を通るプッシュプラー用レール。cx: 左右の中心、z0〜z1: 前後の範囲、posts: 柱の位置、foot: 柱の下端 */
    function addRailRack(g, mats, levels, cx, z0, z1, posts, foot) {
        const Z = global.ZRM;
        const len = z1 - z0;
        const cz = (z0 + z1) / 2;
        const top = Math.max.apply(null, levels);
        [-1, 1].forEach(function (s) {
            levels.forEach(function (y) {
                // 棚板の上に、チョックの底が滑る磨いたレールを載せる
                g.add(Z.makeBox(SHELF.x1 - SHELF.x0, SHELF.t * 0.6, len, mats.frameTeal, cx + s * (SHELF.x0 + SHELF.x1) / 2, y - SHELF.t * 0.7, cz));
                g.add(Z.makeBox(0.065, SHELF.t * 0.4, len, mats.galvSteel, cx + s * 0.385, y - SHELF.t * 0.2, cz));
            });
            posts.forEach(function (z) { g.add(Z.makeBox(0.05, top + 0.10 - foot, 0.09, mats.frameTeal, cx + s * SHELF.post, (top + 0.10 + foot) / 2, z)); });
            g.add(Z.makeBox(0.055, 0.04, len, mats.galvSteel, cx + s * RAIL_X, RAIL_Y - 0.02, cz));
        });
    }

    /** ミルの中の受けレール。台車の棚と同じ高さで、ロールとプッシュプラーを受け渡す */
    function addMillFrontRails(g, mats, levels) {
        const Z = global.ZRM;
        const m = MILL_RAIL;
        addRailRack(g, mats, levels, 0, m.z0, m.z1, [m.z0 + 0.10, m.z1 - 0.08], 0);
        [m.z0 + 0.10, m.z1 - 0.08].forEach(function (z) { g.add(Z.makeBox(1.22, 0.08, 0.09, mats.frameTeal, 0, 0.04, z)); });
    }

    /**
     * 組替台車1基。o: { x, waitZ, workZ, slot, pit:{z1,depth}: 本体が走るピット, railZ: ピットの固定レールの始まり, levels:[棚の上面の高さ×4], axes:[ロール軸の高さ×4], chockH:[チョックの高さ×4], oldSet, newSet }
     * parent へ台車、rails へピットの中のレールを追加する。
     */
    function createPushPullerCar(parent, rails, mats, o) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const post = Z.makePost;
        const clamp01 = Z.clamp01;
        const SLOT = o.slot;
        const top = Math.max.apply(null, o.axes);

        // --- ピットの中のレールと車止め（ミル寄りの範囲は、フロアプレートに埋め込んだレールが受け持つ） ---
        const base = -o.pit.depth;
        const rl = o.pit.z1 - o.railZ - 0.04;
        const rz = (o.pit.z1 + o.railZ) / 2;
        [-0.86, 0.86].forEach(function (dx) {
            rails.add(box(0.24, 0.02, rl, mats.darkSteel, o.x + dx, base + 0.012, rz), box(0.07, 0.07, rl, mats.galvSteel, o.x + dx, base + 0.055, rz));
            for (let z = o.railZ + 0.3; z < o.pit.z1 - 0.2; z += 0.7) rails.add(box(0.20, 0.03, 0.10, mats.galvSteel, o.x + dx, base + 0.03, z));
            const s = Z.makePlate([[-0.10, 0], [0.18, 0], [-0.02, 0.36], [-0.10, 0.36]], 0.14, mats.safetyYellow, 0, 0, 0);
            s.rotation.y = Math.PI / 2;
            s.position.set(o.x + dx, base + 0.02, o.pit.z1 - 0.12);
            rails.add(s);
        });

        const car = new THREE.Group();
        car.position.set(o.x, 0, o.waitZ);

        // --- 本体台車（車輪と骨組みは床下、上に載るロール置き場とデッキは床の高さから上） ---
        const b = new THREE.Group();
        [-0.86, 0.86].forEach(function (x) {
            b.add(box(0.18, 0.24, 6.05, mats.safetyOrange, x, base + 0.39, 1.27));
            [-1.35, 1.30, 3.80].forEach(function (z) {
                Z.addRailWheel(b, mats, x, base + 0.09 + 0.125, z, 0.125);
                b.add(box(0.05, 0.24, 0.32, mats.safetyOrange, x + Math.sign(x) * 0.10, base + 0.28, z));
            });
        });
        [-1.68, -0.60, 0.60, 1.75, 3.0, 4.22].forEach(function (z) { b.add(box(1.60, 0.18, 0.14, mats.safetyOrange, 0, base + 0.39, z)); });
        // サイドシフト台が載る横向きのレール（床すれすれの低い位置）
        [-1.28, 1.28].forEach(function (z) { b.add(box(1.98, 0.05, 0.16, mats.safetyOrange, 0, -0.045, z), box(1.96, 0.03, 0.06, mats.galvSteel, 0, -0.005, z)); });
        // 前の渡りレール（ミルの受けレールとの間をつなぐ）
        b.add(box(1.24, 0.12, 0.56, mats.safetyOrange, 0, -0.02, DECK.front + 0.28));
        addRailRack(b, mats, o.levels, 0, DECK.front, -DECK.table - 0.02, [DECK.front + 0.10, -DECK.table - 0.10], 0.02);
        // 後ろのデッキ。プッシュプラーの待機場所
        const deck = DECK.rear - DECK.table;
        b.add(box(1.50, 0.03, deck, mats.checkerPlate || mats.galvSteel, 0, -0.045, DECK.table + 0.02 + deck / 2));
        [-RAIL_X, RAIL_X].forEach(function (x) {
            b.add(box(0.09, 0.11, deck - 0.02, mats.safetyOrange, x, 0.025, DECK.table + 0.02 + deck / 2), box(0.055, 0.04, deck - 0.02, mats.galvSteel, x, RAIL_Y - 0.02, DECK.table + 0.02 + deck / 2));
            b.add(box(0.10, 0.20, 0.08, mats.safetyYellow, x, 0.20, DECK.rear));
        });
        // 走行モーター・油圧ユニット・操作盤・手すり・回転灯
        const drive = Z.makeCoolingMotor(0.115, 0.30, mats.motorBody, mats.darkSteel);
        drive.rotation.y = Math.PI / 2;
        drive.position.set(0.30, base + 0.32, 3.55);
        b.add(drive, box(0.20, 0.22, 0.24, mats.frameBlue, 0.02, base + 0.31, 3.55));
        b.add(box(0.36, 0.50, 0.70, mats.frameTeal, -0.60, 0.22, 3.86), post(0.06, 0.26, mats.safetyOrange, -0.60, 0.60, 4.02, 18));
        b.add(box(0.26, 0.52, 0.20, mats.panelPaint, 0.66, 1.02, 3.95), box(0.06, 0.80, 0.06, mats.galvSteel, 0.66, 0.37, 3.95), post(0.012, 0.20, mats.galvSteel, 0.66, 1.38, 3.95, 8), post(0.04, 0.08, mats.ledAmber, 0.66, 1.52, 3.95, 16));
        b.add(Z.makeHandrail([-0.88, -0.03, 1.95], [-0.88, -0.03, 4.24], 1.0, mats.safetyYellow));
        Z.compactGroup(b);
        car.add(b);

        // --- サイドシフト台（旧ロールの置き場・新ロールの置き場） ---
        const table = new THREE.Group();
        const tf = new THREE.Group();
        const half = SLOT + SHELF.x1 + 0.01;
        [-1.28, 0, 1.28].forEach(function (z) { tf.add(box(half * 2, 0.06, z ? 0.40 : 0.24, mats.safetyOrange, 0, 0.045, z)); });
        [-SLOT, SLOT].forEach(function (x) { addRailRack(tf, mats, o.levels, x, -DECK.table, DECK.table, [-1.45, -0.50, 0.50, 1.45], 0.05); });
        Z.compactGroup(tf);
        table.add(tf);
        car.add(table);
        const oldSet = o.oldSet;
        const newSet = o.newSet;
        car.add(oldSet, newSet);
        const shiftCyl = Z.createActuator(mats, 0.030, 0.72, mats.safetyOrange);
        car.add(shiftCyl.group);

        // --- プッシュプラー（車輪で走る小台車）。座標は、フックを掛けてロールを引き戻し終えた時の位置 ---
        const pusher = new THREE.Group();
        const mastTop = top + 0.16;
        const cy = RAIL_Y + 0.19;               // 車体の中心の高さ
        pusher.add(box(0.50, 0.16, 1.22, mats.safetyYellow, 0, cy, 2.45), box(0.52, 0.08, 0.05, mats.hazardStripe || mats.darkSteel, 0, cy, 3.07));
        // 前の立て枠と控え
        [-0.23, 0.23].forEach(function (x) {
            pusher.add(box(0.09, mastTop - cy + 0.08, 0.10, mats.safetyYellow, x, (mastTop + cy - 0.08) / 2, 1.89));
            pusher.add(Z.makeCylinderBetween([x, mastTop - 0.20, 1.94], [x, cy + 0.06, 2.80], 0.032, mats.safetyYellow, 12));
        });
        o.axes.forEach(function (y) {
            pusher.add(box(0.55, 0.08, 0.06, mats.safetyYellow, 0, y - 0.06, 1.88));
            [-0.24, 0.24].forEach(function (x) { pusher.add(box(0.08, 0.10, 0.40, mats.darkSteel, x, y - 0.06, CHOCK_FACE + 0.005 + 0.20)); });     // 押し当て
        });
        [1.95, 2.85].forEach(function (z) { [-0.20, 0.20].forEach(function (x) { pusher.add(box(0.05, 0.14, 0.18, mats.darkSteel, x, RAIL_Y + 0.10, z)); }); });
        // 走行モーター・減速機・電線のドラム・回転灯
        const m = Z.makeCoolingMotor(0.105, 0.26, mats.motorBody, mats.darkSteel);
        m.rotation.y = Math.PI / 2;
        m.position.set(0.10, cy + 0.20, 2.85);
        pusher.add(m, box(0.12, 0.40, 0.22, mats.frameBlue, -0.17, cy + 0.26, 2.85), Z.makeXRoll(0.15, 0.10, mats.cableJacket || mats.darkSteel, 0.12, cy + 0.26, 2.42, 24), Z.makeXRoll(0.17, 0.012, mats.galvSteel, 0.06, cy + 0.26, 2.42, 24), Z.makeXRoll(0.17, 0.012, mats.galvSteel, 0.18, cy + 0.26, 2.42, 24));
        pusher.add(post(0.035, 0.07, mats.ledAmber, -0.17, cy + 0.495, 2.85, 14));
        Z.compactGroup(pusher);
        // フック（4段まとめて上下する）
        const hooks = new THREE.Group();
        const pins = o.axes.map(function (y, i) { return y + o.chockH[i] / 2 - PIN_DOWN; });
        [-HOOK_X, HOOK_X].forEach(function (x) {
            pins.forEach(function (y) {
                hooks.add(box(0.030, 0.050, 0.53, mats.safetyOrange, x, y + 0.055, 1.730), box(0.030, 0.105, 0.030, mats.safetyOrange, x, y + 0.0275, 1.478));
                hooks.add(box(Math.abs(x) - 0.17, 0.045, 0.05, mats.safetyOrange, Math.sign(x) * (Math.abs(x) + 0.17) / 2, y + 0.055, 1.975));
            });
            hooks.add(box(0.045, pins[0] - pins[pins.length - 1] + 0.14, 0.045, mats.safetyOrange, Math.sign(x) * 0.17, (pins[0] + pins[pins.length - 1]) / 2 + 0.055, 1.975));
        });
        hooks.add(post(0.028, 0.50, mats.galvSteel, 0, 1.40, 1.975, 14), box(0.36, 0.05, 0.05, mats.safetyOrange, 0, 1.66, 1.975));
        Z.compactGroup(hooks);
        car.add(pusher, hooks);
        // 車輪（走った距離だけ回る）
        const axles = [1.95, 2.85].map(function (z) {
            const g = new THREE.Group();
            [-RAIL_X, RAIL_X].forEach(function (x) { g.add(Z.makeXRoll(WHEEL_R, 0.045, mats.galvSteel, x, 0, 0, 24), box(0.05, 0.022, 0.12, mats.galvSteel, x, 0, 0)); });
            g.add(Z.makeXRoll(0.024, RAIL_X * 2, mats.galvSteel, 0, 0, 0, 12));
            Z.compactGroup(g);
            g.position.set(0, RAIL_Y + WHEEL_R, z);
            car.add(g);
            return { group: g, z: z };
        });
        parent.add(car);

        const u = {
            carGrp: car, pp: pusher, hooks: hooks, table: table, oldSet: oldSet, newSet: newSet, axles: axles.map(function (a) { return a.group; }),
            levels: o.levels.slice(), sliding: [b, tf, oldSet, newSet, pusher, hooks]
        };
        let mirrored = false;
        /** 組替のたびに左右の置き場の役割（新ロール側・旧ロール側）を交代する。台車を瞬時に戻さずに次の組替へ続けるため */
        u.setMirrored = function (flag) { mirrored = Boolean(flag); };
        /**
         * s: { stroke: 本体の前進, ext: プッシュプラーの前進, hook: フック(0=外して後退 / 1=掛けた状態), shift: サイドシフト,
         *      oldOn:'none'|'head'|'table', newOn:同 }（数値は 0〜1）
         */
        u.setState = function (q) {
            const s = mirrored ? { stroke: q.stroke, ext: q.ext, hook: q.hook, shift: 1 - clamp01(q.shift), oldOn: q.newOn, newOn: q.oldOn } : q;
            const a = clamp01(s.ext) * o.workZ;
            const hook = clamp01(s.hook);
            const near = Math.min(1, hook / 0.6);                    // 先に近づき、
            const down = clamp01((hook - 0.6) / 0.4);                // 着いてからフックを下ろす
            const pz = -a + BACK_OFF * (1 - near);
            car.position.z = o.waitZ + (o.workZ - o.waitZ) * clamp01(s.stroke);
            const tx = SLOT * (1 - 2 * clamp01(s.shift));
            table.position.x = tx;
            pusher.position.z = pz;
            hooks.position.set(0, HOOK_LIFT * (1 - down), pz);
            axles.forEach(function (w) { w.group.position.z = w.z + pz; w.group.rotation.x = pz / WHEEL_R; });
            oldSet.visible = s.oldOn !== 'none';
            newSet.visible = s.newOn !== 'none';
            oldSet.position.set(s.oldOn === 'head' ? 0 : tx - SLOT, 0, s.oldOn === 'head' ? -a : 0);
            newSet.position.set(s.newOn === 'head' ? 0 : tx + SLOT, 0, s.newOn === 'head' ? -a : 0);
            shiftCyl.set([-0.86, 0.04, 0.30], [tx + 0.55, 0.04, 0.30]);
        };
        u.setState({ stroke: 0, ext: 0, hook: 0, shift: 0, oldOn: 'none', newOn: 'table' });
        return u;
    }

    global.ZRM.createPushPullerCar = createPushPullerCar;
    global.ZRM.addChockCatch = addChockCatch;
    global.ZRM.addMillFrontRails = addMillFrontRails;
})(window);
