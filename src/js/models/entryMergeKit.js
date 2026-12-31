/**
 * V14 入側の合流部（PLTCM / CGL 共用）
 * 上段・下段のペイオフリールから来る帯鋼を、溶接機の手前で1本のパスラインへまとめる。
 * ・下段（#2）のパスラインは溶接機と同じ高さで、まっすぐ溶接機へ入る
 * ・上段（#1）は下りロールで折れ、案内板に沿って下りて合流する
 * ・溶接機の入側と出側に、上向きのループを作る場所と、板を固定するクランプロールを置く
 * ・板を下から支える通板テーブルと、ループを押し上げるロールは entryTableKit.js（V29）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /**
     * o: { prefix: 帯鋼の名前の頭, por: [上段, 下段], rolls: 回転させるロールの一覧, cellId: PHOTO CELLの機器ID, tableId: 通板テーブルの機器ID, lifterId: ループ押上げロールの機器ID, bridleX: #1ブライドルの芯, group, fixed, clampMat: 上側クランプロールの材質 }
     * レーンの終わり（合流部）は、入側ループの始まり L.LOOP_IN[0]
     */
    function buildEntryMerge(root, mats, U, L, o) {
        const Z = global.ZRM;
        const E = L.ENTRY_LINE;
        const WY = L.WELD_Y;
        const join = L.LOOP_IN[0];
        const box = Z.makeBox;
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const f = o.fixed;
        const TOP = E.TOP_ROLL_X;
        const MX = E.MERGE_X;
        const HOLD = E.HOLD_X;

        [[TOP, E.PASS1 - 0.217, 0.21, false, 1], [MX, WY + 0.217, 0.21, true, 0], [HOLD, E.PASS2 + 0.187, 0.18, true, 2], [HOLD, E.PASS2 - 0.187, 0.18, false, 2], [MX, WY - 0.217, 0.21, false, 0]].forEach(function (r) {
            const m = Z.addLineRoll(o.group, f, mats, r[0], r[1], r[2], { len: 1.42 });
            o.rolls.push({ mesh: m, radius: r[2], inverted: r[3], lane: r[4] || undefined });
        });
        const px = TOP + 0.28;
        [-0.92, 0.92].forEach(function (z) {
            f.add(box(0.16, WY + 0.75, 0.12, mats.frameBlue, MX, (WY + 0.75) / 2, z), box(0.42, 0.04, 0.34, mats.darkSteel, MX, 0.02, z));
            f.add(box(0.14, E.PASS1 - 0.40, 0.12, mats.frameBlue, px, (E.PASS1 - 0.40) / 2, z), box(0.40, 0.10, 0.10, mats.frameBlue, px - 0.16, E.PASS1 - 0.44, z), box(0.36, 0.04, 0.34, mats.darkSteel, px, 0.02, z));
            f.add(box(0.12, E.PASS2 + 0.42, 0.12, mats.frameBlue, HOLD, (E.PASS2 + 0.42) / 2, z));
        });
        f.add(box(0.12, 0.12, 1.86, mats.frameBlue, MX, WY + 0.66, 0), box(0.12, 0.12, 1.86, mats.frameBlue, px, E.PASS1 - 0.95, 0));

        // 上段のプロセッサーからシャーまで、板を支えるテーブルロール（床の上の架台に載せる）
        const dy = E.DECK.y;
        E.TABLE_X.forEach(function (x) {
            o.rolls.push({ mesh: Z.addLineRoll(o.group, f, mats, x, E.PASS1 - 0.107, 0.10, { len: 1.42 }), radius: 0.10, inverted: false, lane: 1 });
            [-0.86, 0.86].forEach(function (z) { f.add(box(0.12, E.PASS1 - 0.20 - dy, 0.10, mats.frameTeal, x, (E.PASS1 - 0.20 + dy) / 2, z)); });
        });
        const tx = [E.TABLE_X[0] - 0.10, E.TABLE_X[E.TABLE_X.length - 1] + 0.10];
        [-0.86, 0.86].forEach(function (z) { f.add(box(tx[1] - tx[0], 0.10, 0.08, mats.frameTeal, (tx[0] + tx[1]) / 2, E.PASS1 - 0.34, z)); });

        // ループの支持門形・光電センサー・頂部ロール
        const rise = L.LOOP_RISE;
        [L.LOOP_IN, L.LOOP_OUT].forEach(function (s) {
            const x = (s[0] + s[1]) / 2;
            const top = WY + rise;
            [-0.95, 0.95].forEach(function (z) {
                f.add(box(0.18, top + 0.50, 0.18, mats.frameBlue, x, (top + 0.50) / 2, z), box(0.42, 0.04, 0.42, mats.darkSteel, x, 0.02, z));
                [0.36, 0.68, 0.97].forEach(function (k) {
                    const y = WY + rise * k;
                    f.add(box(0.09, 0.09, 0.10, mats.hoseRubber, x - 0.13, y, z), Z.makeZRoll(0.016, 0.02, mats.ledGreen, x - 0.13, y, z - Math.sign(z) * 0.06, 10));
                });
            });
            f.add(box(0.20, 0.20, 2.10, mats.frameBlue, x, top + 0.55, 0));
            o.rolls.push({ mesh: Z.addLineRoll(o.group, f, mats, x, top + 0.16, 0.11, { len: 1.42 }), radius: 0.11, inverted: true });
        });
        // 溶接機の前後で板を固定するクランプロール
        [L.LOOP_IN[1], L.LOOP_OUT[0]].forEach(function (x) {
            [[-0.137, false], [0.137, true]].forEach(function (r) {
                o.rolls.push({ mesh: Z.addLineRoll(o.group, f, mats, x, WY + r[0], 0.13, { len: 1.42, mat: r[1] && o.clampMat || mats.chromeRoll }), radius: 0.13, inverted: r[1] });
            });
            [-0.90, 0.90].forEach(function (z) { f.add(box(0.30, WY + 0.35, 0.10, mats.frameBlue, x, (WY + 0.35) / 2, z), box(0.46, 0.04, 0.32, mats.darkSteel, x, 0.02, z), Z.makePost(0.05, 0.26, mats.safetyOrange, x, WY + 0.54, z * 0.88, 16)); });
            f.add(box(0.22, 0.12, 1.90, mats.frameBlue, x, WY + 0.40, 0));
        });

        const strips = { loopIn: Z.createStrip(mats, 26), weld: Z.createStrip(mats, 10), loopOut: Z.createStrip(mats, 32) };
        Object.keys(strips).forEach(function (k) { strips[k].mesh.name = o.prefix + k; root.add(strips[k].mesh); });
        ['lane1Reel', 'lane1', 'lane2Reel', 'lane2'].forEach(function (k) {
            strips[k] = Z.createStrip(mats, 44);
            strips[k].mesh.name = o.prefix + k;
            root.add(strips[k].mesh);
        });
        const paths = [
            Z.solveStripPath([P(o.por[0].exit[0], E.PASS1), RL(TOP, E.PASS1 - 0.217, 0.217, -1), RL(MX, WY + 0.217, 0.217, 1), P(join, WY)]),
            [[o.por[1].exit[0], E.PASS2], [join, WY]]
        ];
        strips.lane1.setPoints(paths[0]);
        strips.lane2.setPoints(paths[1]);

        // 上段の帯鋼が下りる区間の案内板（通板中の先端を下から受ける。下端は PHOTO CELL の光を通すため空ける）
        let a = null;
        for (let i = 1; i < paths[0].length; i++) {
            const p = paths[0][i - 1];
            const q = paths[0][i];
            if (p[1] - q[1] > 0.5) a = [p, q];
        }
        if (a) {
            const n = Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]);
            const t = [(a[1][0] - a[0][0]) / n, (a[1][1] - a[0][1]) / n];
            const apron = new THREE.Group();
            apron.position.set(a[0][0] + t[0] * n * 0.46 + t[1] * 0.050, a[0][1] + t[1] * n * 0.46 - t[0] * 0.050, 0);
            apron.rotation.z = Math.atan2(t[1], t[0]);
            apron.add(box(n * 0.60, 0.020, 1.34, mats.galvSteel, 0, 0, 0));
            [-0.69, 0.69].forEach(function (z) { apron.add(box(n * 0.62, 0.10, 0.05, mats.frameBlue, 0, 0.01, z)); });
            [-0.21, 0.21].forEach(function (k) { apron.add(box(0.06, 0.08, 1.72, mats.frameBlue, n * k, -0.055, 0)); });
            f.add(apron);
        }

        const nips = [[o.por[0].exit[0], MX], [o.por[1].exit[0], HOLD, MX]];
        const lanes = [Z.createPayoffLane(strips.lane1Reel, strips.lane1, nips[0]), Z.createPayoffLane(strips.lane2Reel, strips.lane2, nips[1])];
        const PR = [L.POR1, L.POR2];
        const EMPTY_R = 0.285;       // 使い切ったリールの半径
        const reelPath = function (i, r) { return U.reelStripPoints(PR[i], r > EMPTY_R ? r : EMPTY_R, o.por[i].exit); };
        /** コイル外周から口出しピンチまでの接線。使い切った後も、マンドレルから出る形を保つ */
        function setReelStrip(i, r) {
            const n = i ? 1 : 0;
            const has = typeof r === 'number' && isFinite(r) && r > 0.28;
            lanes[n].setReel(reelPath(n, has ? r : 0));
            return has;
        }
        // 帯鋼上の目印（合流部の終わりから上流へ測った長さ）
        const len = Z.stripPathLength;
        const marks = [0, 1].map(function (i) {
            const n = len(paths[i]);
            return Object.freeze({
                full: n + len(reelPath(i, L.COIL_R)), empty: n + len(reelPath(i, 0)),
                shear: n - Z.stripDistanceAtX(paths[i], E.SHEAR_X, i ? E.PASS2 : E.PASS1, 0.12),
                wait: join - MX + E.WAIT_GAP
            });
        });
        setReelStrip(0, L.COIL_R);
        setReelStrip(1, L.COIL_R);
        // 先端と尾端を見つける PHOTO CELL。帯鋼を動かすたびに、同じ範囲を渡して検出を更新する
        const cells = Z.createEntryPhotoCells(root, mats, { L: L, paths: paths, join: join, id: o.cellId });
        lanes.forEach(function (l, i) {
            const set = l.setRange;
            l.setRange = function (r) { set(r); cells.setLane(i, r); };
            l.setRange(null);
        });

        const tables = Z.buildEntryTables(root, mats, { L: L, path1: paths[0], bridleX: o.bridleX, rolls: o.rolls, tableId: o.tableId, lifterId: o.lifterId });

        /**
         * ループの高さ（m）。v=0〜1 の始めの ASSIST_PART で、押上げロールが板を少し持ち上げて向きを決め、
         * 残りで、送り込まれた板が自分でふくらむ
         */
        const ASSIST_PART = 0.35;
        const smooth = function (t) { const k = Z.clamp01(t); return k * k * (3 - 2 * k); };
        function loopHeight(v) {
            const k = Z.clamp01(v);
            return L.LOOP_ASSIST * smooth(k / ASSIST_PART) + (rise - L.LOOP_ASSIST) * smooth((k - ASSIST_PART) / (1 - ASSIST_PART));
        }
        /** 上向きループ（端部は水平につながる余弦形） */
        function loopPoints(span, depth) {
            const d = loopHeight(depth);
            const list = [];
            for (let i = 0; i <= 25; i++) {
                const t = i / 25;
                list.push([span[0] + (span[1] - span[0]) * t, WY + d * (1 - Math.cos(t * Math.PI * 2)) / 2]);
            }
            return list;
        }
        const WELD_FULL = [[L.LOOP_IN[1], WY], [L.LOOP_OUT[0], WY]];
        let gap = null;
        let last = '';
        /** 溶接機の入側・出側のループの高さ（0〜1）。切替え中（切れ目がある間）は、入側のループを作れない */
        function setWeldLoops(a, b) {
            const key = [gap ? gap.tail + '/' + gap.head : '-', a, b].join();
            if (key === last) return;
            last = key;
            strips.loopOut.setPoints(loopPoints(L.LOOP_OUT, b));
            tables.setLift(1, loopHeight(b));
            tables.setLift(0, gap ? 0 : loopHeight(a));
            if (!gap) { strips.weld.setPoints(WELD_FULL); strips.loopIn.setPoints(loopPoints(L.LOOP_IN, a)); return; }
            strips.weld.setPoints([[join + gap.tail, WY], WELD_FULL[1]]);
            if (gap.head > 0.02) strips.loopIn.setPoints([[join, WY], [join + gap.head, WY]]);
        }
        /**
         * 切替え中の、合流部から溶接機までの帯鋼の切れ目。null=つながっている
         * g = { tail: 先に行く尾端, head: 後を追う先端 }（合流部からの距離 m）。setWeldLoops の前に呼ぶ
         */
        function setEntryGap(g) {
            const max = L.WELDER_X - join;
            const val = function (v) { return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; };
            gap = g ? { tail: val(g.tail), head: val(g.head) } : null;
            strips.loopIn.mesh.visible = !gap || gap.head > 0.02;
            cells.setGap(gap);
        }
        setWeldLoops(0, 0);
        return { strips: strips, lanes: lanes, marks: marks, gap: L.WELDER_X - join, photoCells: cells, tables: tables, setReelStrip: setReelStrip, setEntryGap: setEntryGap, setWeldLoops: setWeldLoops };
    }

    global.ZRM.buildEntryMerge = buildEntryMerge;
})(window);
