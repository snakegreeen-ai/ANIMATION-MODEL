/**
 * V6 PLTCM 入側ビルダー（クレーン〜溶接機）
 * ・Cフッククレーン／WBコンベヤ／自動バンドカッター／横行トランスファーカー（跳上げレール橋付き）
 * ・ピット走行コイルカー2台／上下2段ペイオフリール（拡縮マンドレル・先端支持・押えロール・口出し・ピンチ）
 * ・レベラー／クロップシャー／合流ロール／Cフレーム溶接機
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmEntryUnits(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const R = L.COIL_R;

        const U = ctx.units;

        // ============================================================
        // 1. コイル搬送（クレーン〜コイルカー。coilTransferKit.js の共用機械）
        // ============================================================
        const ch = Z.buildEntryHandling(root, mats, U, L, {
            crane: 'pltcm_entry_crane', yard: 'pltcm_coil_yard', wb: 'pltcm_entry_wb', cutter: 'pltcm_band_cutter',
            transfer: 'pltcm_skid_transfer', cars: 'pltcm_entry_cars'
        });
        const setCarPose = ch.setCarPose;

        // ============================================================
        // 3. ペイオフリール
        // ============================================================
        const por1Ctrl = U.buildPor({ x: L.POR1.x, y: L.POR1.y, passY: 3.60, floorY: 2.55, tower: true, lane: 1, id: 'pltcm_por1' });
        const por2Ctrl = U.buildPor({ x: L.POR2.x, y: L.POR2.y, passY: 1.35, floorY: 0, tower: false, lane: 2, id: 'pltcm_por2' });

        // ============================================================
        // 4. レベラー（プロセッサー）・クロップシャー
        // ============================================================
        U.buildLeveler(-37.5, 3.60, 2.55, 'pltcm_proc1', 1);
        U.buildLeveler(-34.2, 1.35, 0, 'pltcm_proc2', 2);

        const shear1 = U.buildShear(-34.8, 3.60, 2.55, 'pltcm_shear1');
        const shear2 = U.buildShear(-32.0, 1.35, 0, 'pltcm_shear2');

        // ============================================================
        // 5. 合流ロール・上向きループ案内・溶接機
        // ============================================================
        const WY = L.WELD_Y;
        const mg = new THREE.Group();
        const mgF = new THREE.Group();
        const mRolls = [
            [-32.7, 3.60 - 0.217, 0.21, false, 1], [-30.6, WY + 0.217, 0.21, true, 0],
            [-31.35, 1.35 + 0.187, 0.18, true, 2], [-30.6, WY - 0.217, 0.21, false, 0]
        ];
        mRolls.forEach(function (r) {
            const m = Z.addLineRoll(mg, mgF, mats, r[0], r[1], r[2], { len: 1.42 });
            ctx.entryRolls.push({ mesh: m, radius: r[2], inverted: r[3], lane: r[4] || undefined });
        });
        [-0.92, 0.92].forEach(function (z) {
            mgF.add(box(0.16, 2.95, 0.12, mats.frameBlue, -30.6, 1.475, z), box(0.42, 0.04, 0.34, mats.darkSteel, -30.6, 0.02, z));
            mgF.add(box(0.14, 3.20, 0.12, mats.frameBlue, -32.98, 1.60, z), box(0.40, 0.10, 0.10, mats.frameBlue, -32.82, 3.16, z), box(0.42, 0.04, 0.34, mats.darkSteel, -32.98, 0.02, z));
            mgF.add(box(0.12, 1.45, 0.12, mats.frameBlue, -31.35, 0.72, z), box(0.12, 0.12, 0.12, mats.frameBlue, -31.35, 1.50, z));
        });
        [-30.6, -32.98].forEach(function (x) { mgF.add(box(0.12, 0.12, 1.86, mats.frameBlue, x, 2.82, 0)); });

        // ループ支持門形と光電センサー
        [[L.LOOP_IN[0] + L.LOOP_IN[1]] , [L.LOOP_OUT[0] + L.LOOP_OUT[1]]].forEach(function (s) {
            const x = s[0] / 2;
            [-0.95, 0.95].forEach(function (z) {
                mgF.add(box(0.18, 4.25, 0.18, mats.frameBlue, x, 2.125, z), box(0.42, 0.04, 0.42, mats.darkSteel, x, 0.02, z));
                [2.75, 3.25, 3.70].forEach(function (y) { mgF.add(box(0.09, 0.09, 0.10, mats.hoseRubber, x - 0.13, y, z), zroll(0.016, 0.02, mats.ledGreen, x - 0.13, y, z - Math.sign(z) * 0.06, 10)); });
            });
            mgF.add(box(0.20, 0.20, 2.10, mats.frameBlue, x, 4.30, 0));
            const m = Z.addLineRoll(mg, mgF, mats, x, WY + L.LOOP_RISE + 0.16, 0.11, { len: 1.42 });
            ctx.entryRolls.push({ mesh: m, radius: 0.11, inverted: true });
        });
        // 溶接機の前後を固定する入出側クランプロール
        [L.LOOP_IN[1], L.LOOP_OUT[0]].forEach(function (x) {
            [[-0.137, false], [0.137, true]].forEach(function (r) {
                const m = Z.addLineRoll(mg, mgF, mats, x, WY + r[0], 0.13, { len: 1.42 });
                ctx.entryRolls.push({ mesh: m, radius: 0.13, inverted: r[1] });
            });
            [-0.90, 0.90].forEach(function (z) { mgF.add(box(0.30, 2.55, 0.10, mats.frameBlue, x, 1.275, z), box(0.46, 0.04, 0.32, mats.darkSteel, x, 0.02, z)); });
            mgF.add(box(0.22, 0.12, 1.90, mats.frameBlue, x, 2.60, 0));
        });
        Z.compactGroup(mgF);
        mg.add(mgF);

        const wg = new THREE.Group();
        const wf = new THREE.Group();
        const wx = L.WELDER_X;
        U.addWelderFrame(wf, wx, WY);
        Z.compactGroup(wf);
        wg.add(wf);
        tag(mg, 'pltcm_welder');
        tag(wg, 'pltcm_welder');
        // レーザー溶接の光と火花（溶接中だけ見える）
        const weldArc = Z.createLaserWeld({ x: wx, y: WY + 0.008, headY: WY + 0.42, gapX: 0.25, halfW: 0.62, floorY: 0.30 });
        const weldFume = Z.createPlume({ n: 9, rise: 1.5, spread: 0.30, size0: 0.10, size1: 0.75, life: 1.7, opacity: 0.30, color: 0xdfe6ea });
        root.add(mg, wg, weldArc.group, weldFume.group);
        U.addLocalHmiStand(wx + 1.55, 0, 2.15);
        Z.addContactShadow(root, mats, wx, 0, 0, 2.8, 3.6);

        // ============================================================
        // 6. 入側の連続帯鋼（2レーン＋上向きループ）
        // ============================================================
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const strips = {
            lane1Reel: Z.createStrip(mats, 24), lane1: Z.createStrip(mats, 24),
            lane2Reel: Z.createStrip(mats, 24), lane2: Z.createStrip(mats, 24),
            loopIn: Z.createStrip(mats, 26), weld: Z.createStrip(mats, 10), loopOut: Z.createStrip(mats, 32)
        };
        Object.keys(strips).forEach(function (k) { strips[k].mesh.name = 'pltcm_strip_' + k; root.add(strips[k].mesh); });
        strips.lane1.setPoints(Z.solveStripPath([P(por1Ctrl.exit[0], 3.60), RL(-32.7, 3.383, 0.217, -1), RL(-30.6, WY + 0.217, 0.217, 1), P(L.LOOP_IN[0], WY)]));
        strips.lane2.setPoints(Z.solveStripPath([P(por2Ctrl.exit[0], 1.35), RL(-31.35, 1.537, 0.187, 1), RL(-30.6, WY - 0.217, 0.217, -1), P(L.LOOP_IN[0], WY)]));
        strips.weld.setPoints([[L.LOOP_IN[1], WY], [L.LOOP_OUT[0], WY]]);

        const lanes = [Z.createPayoffLane(strips.lane1Reel, strips.lane1), Z.createPayoffLane(strips.lane2Reel, strips.lane2)];

        /** 上向きフリーループ（端部は水平につながる余弦形） */
        function setLoop(strip, span, depth) {
            const d = clamp01(depth) * L.LOOP_RISE;
            const list = [];
            for (let i = 0; i <= 25; i++) {
                const t = i / 25;
                list.push([span[0] + (span[1] - span[0]) * t, WY + d * (1 - Math.cos(t * Math.PI * 2)) / 2]);
            }
            strip.setPoints(list);
        }
        setLoop(strips.loopIn, L.LOOP_IN, 0);
        setLoop(strips.loopOut, L.LOOP_OUT, 0);

        /** コイル外周から口出しピンチまでの接線 */
        function setReelStrip(i, r) {
            const ctrl = i ? por2Ctrl : por1Ctrl;
            const c = i ? L.POR2 : L.POR1;
            const list = U.reelStripPoints(c, r, ctrl.exit);
            if (!list) return false;
            lanes[i ? 1 : 0].setReel(list);
            return true;
        }
        setReelStrip(0, R);
        setReelStrip(1, R);
        lanes.forEach(function (l) { l.setRange(null); });
        setCarPose(0, 0, 0);
        setCarPose(1, 0, 0);

        return Object.assign({}, ch, {
            por1Ctrl: por1Ctrl,
            por2Ctrl: por2Ctrl,
            shear1: shear1,
            shear2: shear2,
            weldArc: weldArc,
            weldFume: weldFume,
            strips: strips,
            lanes: lanes,
            setReelStrip: setReelStrip,
            setWeldLoops: function (a, b) { setLoop(strips.loopIn, L.LOOP_IN, a); setLoop(strips.loopOut, L.LOOP_OUT, b); }
        });
    }

    global.ZRM.buildPltcmEntryUnits = buildPltcmEntryUnits;
})(window);
