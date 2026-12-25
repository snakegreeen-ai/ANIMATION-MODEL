/**
 * V12 TCM の追加機構
 * ・コブルガード：板が破れた時に、ロールへ巻き付くのを防ぐ出側の上下の板（油圧で前後に動く）
 * ・ロールクランプ：駆動側はWR・IMRのシフト軸とチョックをつかみ、操作側はBURチョックを押さえる
 * ・BURバランス：上バックアップロールを油圧で持ち上げ、ウェッジ側へ押し付けてすき間をなくす
 * ・スプラッシュガード：最終スタンドの出側で、クーラントの飛び散りを止める仕切り（空圧で昇降）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const SPLASH_DX = 2.55;         // 最終スタンドからスプラッシュガードまで

    function buildPltcmTcmGuards(root, mats, md) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const FP = Z.fluidPower;
        const S = FP.sensors;
        const PASS = L.PASS_Y;
        const box = Z.makeBox;
        const clamp01 = Z.clamp01;
        const finish = Z.finishDetail;
        const GUARD_ID = 'pltcm_tcm_cobble_guard';
        const CLAMP_ID = 'pltcm_tcm_roll_clamp';
        const BAL_ID = 'pltcm_tcm_bur_balance';

        const units = md.standList.map(function (st) {
            const g = st.group;
            const f = st.offsets;

            // --------------------------------------------------------
            // 1. コブルガード（出側・上下）
            // --------------------------------------------------------
            const gFix = new THREE.Group();
            const gMove = [1, -1].map(function (s) {
                const mv = new THREE.Group();
                // 先端をワークロールのすぐ出側へ寄せた斜めの板と、裏の補強
                const a = [0.300, PASS + s * 0.062];
                const b = [0.920, PASS + s * 0.460];
                const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                const plate = box(len, 0.022, 1.30, mats.safetyYellow, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
                plate.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
                mv.add(plate, box(0.07, 0.030, 1.30, mats.brass, a[0] + 0.050, a[1] + s * 0.034, 0));
                [-0.50, 0, 0.50].forEach(function (z) {
                    const rib = box(len * 0.72, 0.075, 0.018, mats.safetyOrange, (a[0] + b[0]) / 2 + 0.03, (a[1] + b[1]) / 2 + s * 0.055, z);
                    rib.rotation.z = plate.rotation.z;
                    mv.add(rib);
                });
                mv.add(box(0.06, 0.06, 1.82, mats.safetyOrange, 0.930, PASS + s * 0.480, 0));
                [-0.88, 0.88].forEach(function (z) {
                    mv.add(box(0.05, 0.32, 0.05, mats.safetyOrange, 0.945, PASS + s * 0.62, z));
                    FP.addCylinder(gFix, mv, mats, { at: [1.36, PASS + s * 0.74, z], dir: [-1, 0, 0], r: 0.034, len: 0.24, out: 0.17, type: 'low' });
                    gFix.add(box(0.05, 0.12, 0.10, mats.darkSteel, 1.375, PASS + s * 0.74, z + Math.sign(z) * 0.05));
                });
                S.prox(gFix, mats, [1.05, PASS + s * 0.80, 0.90], [0, -s, 0], true);
                S.prox(gFix, mats, [1.25, PASS + s * 0.80, 0.90], [0, -s, 0], false);
                finish(g, mv, GUARD_ID);
                return mv;
            });
            finish(g, gFix, GUARD_ID);

            // --------------------------------------------------------
            // 2. ロールクランプ
            // --------------------------------------------------------
            const cFix = new THREE.Group();
            const heads = [];
            // 駆動側：シフト軸の先でチョックのみぞをつかむ爪（シフトと一緒に動く）
            const jaws = [[st.imrShiftRod, 0.105], [st.wrShiftRod, 0.085], [st.imrShiftRodL, 0.105], [st.wrShiftRodL, 0.085]].map(function (r) {
                const h = new THREE.Group();
                h.add(box(0.13, 0.13, 0.075, mats.darkSteel, 0, 0, 0.215));
                finish(r[0], h, CLAMP_ID);
                heads.push(h);
                const j = new THREE.Group();
                [-1, 1].forEach(function (s) { j.add(box(0.075, 0.034, 0.115, mats.safetyYellow, 0, s * r[1], 0.262), box(0.075, 0.040, 0.030, mats.safetyYellow, 0, s * (r[1] - 0.020), 0.306)); });
                finish(r[0], j, CLAMP_ID);
                return j;
            });
            // 操作側：BURチョックの前を押さえる板（左右から差し込む）
            const keepers = [-1, 1].map(function (s) {
                const mv = new THREE.Group();
                [PASS + f.bur, PASS - f.bur].forEach(function (y) {
                    mv.add(box(0.20, 0.30, 0.045, mats.safetyOrange, s * 0.74, y, 1.635), box(0.05, 0.09, 0.055, mats.darkSteel, s * 0.835, y, 1.650));
                    FP.addCylinder(cFix, mv, mats, { at: [s * 1.19, y, 1.690], dir: [-s, 0, 0], r: 0.036, len: 0.23, out: 0.12, type: 'low' });
                    cFix.add(box(0.07, 0.14, 0.09, mats.darkSteel, s * 1.18, y, 1.635), box(0.30, 0.030, 0.035, mats.galvSteel, s * 0.79, y + 0.170, 1.612), box(0.30, 0.030, 0.035, mats.galvSteel, s * 0.79, y - 0.170, 1.612));
                    S.prox(cFix, mats, [s * 0.83, y + 0.215, 1.640], [0, -1, 0], true);
                    S.prox(cFix, mats, [s * 0.99, y + 0.215, 1.640], [0, -1, 0], false);
                });
                finish(g, mv, CLAMP_ID);
                return mv;
            });
            finish(g, cFix, CLAMP_ID);

            // --------------------------------------------------------
            // 3. BURバランス（上から吊る油圧シリンダーと、軸受箱を持ち上げる受け桁）
            // --------------------------------------------------------
            const bFix = new THREE.Group();
            const bMove = new THREE.Group();
            [-1, 1].forEach(function (z) {
                bMove.add(box(1.64, 0.13, 0.085, mats.safetyYellow, 0, 2.660, z * 0.900));
                [-0.36, 0.36].forEach(function (x) { bMove.add(box(0.24, 0.045, 0.24, mats.safetyYellow, x, 2.588, z * 1.020)); });
                [-1, 1].forEach(function (x) {
                    FP.addCylinder(bFix, bMove, mats, { at: [x * 0.78, 3.98, z * 0.900], dir: [0, -1, 0], r: 0.052, len: 0.50, out: 0.76, type: 'low' });
                    bFix.add(box(0.16, 0.12, 0.14, mats.darkSteel, x * 0.84, 4.02, z * 0.900));
                });
                S.linear(bFix, mats, [z * 0.86, 3.90, z * 0.800], [0, -1, 0], 0.52);
            });
            S.pressure(bFix, mats, [0.93, 3.98, 0.72]);
            finish(g, bFix, BAL_ID);
            finish(g, bMove, BAL_ID);

            return { guard: gMove, jaws: jaws, keepers: keepers, balance: bMove, parts: [gFix, gMove[0], gMove[1], cFix, keepers[0], keepers[1], bFix, bMove].concat(heads, jaws) };
        });
        // 全スタンド同時に同じ量だけ動くので、1組にまとめて描く
        units[0].parts.forEach(function (p, k) { Z.mergeParallelGroups(units.map(function (u) { return u.parts[k]; })); });

        // ------------------------------------------------------------
        // 4. スプラッシュガード（最終スタンド出側）
        // ------------------------------------------------------------
        const SP_ID = 'pltcm_tcm_splash_guard';
        const sx = L.STAND_X[4] + SPLASH_DX;
        const sFix = new THREE.Group();
        const H1 = 3.70;
        [-1, 1].forEach(function (s) {
            const z = s * 1.20;
            sFix.add(box(0.14, H1, 0.12, mats.frameTeal, sx, H1 / 2, z), box(0.34, 0.05, 0.30, mats.darkSteel, sx, 0.025, z), box(0.05, H1 - 0.3, 0.05, mats.galvSteel, sx, H1 / 2, z - s * 0.085));
            // 側面の飛散防止板（最終スタンド側へ延ばす）
            sFix.add(box(0.62, 1.05, 0.020, mats.glassPanel, sx - 0.38, 2.30, z), box(0.62, 0.05, 0.05, mats.safetyYellow, sx - 0.38, 1.76, z), box(0.62, 0.05, 0.05, mats.safetyYellow, sx - 0.38, 2.84, z));
        });
        sFix.add(box(0.18, 0.16, 2.52, mats.frameTeal, sx, H1, 0));
        // 下側の仕切り（パスラインのすぐ下まで）と受け樋
        sFix.add(box(0.035, 1.18, 2.20, mats.frameTeal, sx, PASS - 0.050 - 0.59, 0), box(0.06, 0.05, 1.50, mats.rubberBelt, sx, PASS - 0.052, 0), box(0.30, 0.04, 2.20, mats.galvSteel, sx - 0.16, 0.42, 0), box(0.03, 0.12, 2.20, mats.galvSteel, sx - 0.30, 0.47, 0));
        // 上側の仕切り（窓付き・空圧シリンダーで昇降）
        const sMove = new THREE.Group();
        const y0 = PASS + 0.055;
        sMove.add(box(0.045, 0.10, 2.16, mats.safetyYellow, sx, y0 + 0.09, 0), box(0.055, 0.07, 1.50, mats.rubberBelt, sx, y0 + 0.030, 0), box(0.045, 0.08, 2.16, mats.safetyYellow, sx, y0 + 1.16, 0));
        [-1.05, -0.36, 0.36, 1.05].forEach(function (z) { sMove.add(box(0.045, 1.10, 0.07, mats.safetyYellow, sx, y0 + 0.63, z)); });
        [-0.705, 0, 0.705].forEach(function (z) { sMove.add(box(0.012, 0.98, 0.63, mats.glassPanel, sx, y0 + 0.63, z)); });
        [-0.72, 0.72].forEach(function (z) {
            FP.addCylinder(sFix, sMove, mats, { at: [sx, H1 - 0.10, z], dir: [0, -1, 0], r: 0.045, len: 0.56, out: 0.145, type: 'air' });
        });
        S.prox(sFix, mats, [sx + 0.09, 2.95, 1.13], [-1, 0, 0], true);
        S.prox(sFix, mats, [sx + 0.09, 2.45, 1.13], [-1, 0, 0], false);
        // 板の表と裏に残った油を吹き飛ばすノズル
        [1, -1].forEach(function (s) {
            const y = PASS + s * 0.20;
            const x = sx - 0.24;
            sFix.add(Z.makeZRoll(0.032, 2.30, mats.airPipe, x, y, 0, 12));
            for (let z = -0.60; z <= 0.61; z += 0.12) {
                const n = Z.makePost(0.010, 0.08, mats.brass, x - 0.028, y - s * 0.05, z, 6);
                n.rotation.z = -s * 0.55;
                sFix.add(n);
            }
        });
        finish(root, sFix, SP_ID);
        finish(root, sMove, SP_ID);

        // ------------------------------------------------------------
        // 動き（0=圧延中の位置、1=ロール組替の位置。バランスは 1=持ち上げ）
        // ------------------------------------------------------------
        const state = { cobble: 0, clamp: 0, balance: 1, splash: 0 };
        const num = function (v, d) { return typeof v === 'number' && isFinite(v) ? clamp01(v) : d; };
        /** o = { cobble:0〜1 退避量, clamp:0〜1 開き, balance:0〜1 持上げ, splash:0〜1 上昇 }。省略した項目は変えない */
        function set(o) {
            const q = o || {};
            state.cobble = num(q.cobble, state.cobble);
            state.clamp = num(q.clamp, state.clamp);
            state.balance = num(q.balance, state.balance);
            state.splash = num(q.splash, state.splash);
            units.forEach(function (u) {
                u.guard.forEach(function (m, i) { m.position.set(0.20 * state.cobble, (i ? -1 : 1) * 0.02 * state.cobble, 0); });
                u.jaws.forEach(function (j) { j.scale.y = 1 + 0.55 * state.clamp; });
                u.keepers.forEach(function (m, i) { m.position.x = (i ? 1 : -1) * 0.12 * state.clamp; });
                u.balance.position.y = -0.030 * (1 - state.balance);
            });
            sMove.position.y = 0.42 * state.splash;
            return state;
        }
        set({});
        return { set: set, state: state, splashX: sx };
    }

    global.ZRM.buildPltcmTcmGuards = buildPltcmTcmGuards;
})(window);
