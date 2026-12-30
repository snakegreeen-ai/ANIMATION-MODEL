/**
 * V12 PLTCM 圧延部の油圧・空圧系統
 * 駆動側の地下に高圧ユニット（圧下・ベンディング・シフト）と低圧ユニット（バランス・クランプ・ウェッジ・ガード・出側）を分けて置き、
 * スタンドごとの弁台を通して各シリンダーへつなぐ。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmFluidPower(root, mats, md) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const FP = Z.fluidPower;
        const S = FP.sensors;
        const PASS = L.PASS_Y;
        const B1 = -4.12;
        const F = L.STAND_X;
        const box = Z.makeBox;
        const HZ = -4.70;                                  // 送り管の列（奥行き位置）
        const HY = { high: -1.55, low: -1.85, ret: -2.15, air: -1.25 };

        // --- ポンプユニット ---
        const hiP = FP.createPiping();
        const loP = FP.createPiping();
        const aiP = FP.createPiping();
        const hiG = new THREE.Group();
        const loG = new THREE.Group();
        const hi = FP.addPumpUnit(hiG, hiP, mats, { kind: 'high', x: 54.2, y: B1, z: -7.7, front: 1, pumps: 4, accs: 6, label: '高圧ユニット 28 MPa' });
        const lo = FP.addPumpUnit(loG, loP, mats, { kind: 'low', x: 66.0, y: B1, z: -7.7, front: 1, pumps: 3, accs: 3, label: '低圧ユニット 14 MPa' });
        const X0 = F[0] - 2.0;
        const X1 = F[4] + 1.6;
        const spread = function (pip, kind, from, y) {
            // ユニットの出口から送り管へ上げ、左右へ分ける
            const up = [from[0], y, from[2]];
            const c = [from[0], y, HZ];
            pip.pipe(kind, [from, up, c, [X0, y, HZ]], 0.050);
            pip.pipe(kind, [c, [X1, y, HZ]], 0.050);
        };
        spread(hiP, 'high', hi.supply, HY.high);
        spread(loP, 'low', lo.supply, HY.low);
        // 戻り管は両端から集めて、それぞれのタンクへ返す
        const retTo = function (pip, u, y, z) {
            const c = [u.ret[0], y, z];
            pip.pipe('ret', [[X0, y, z], c, [u.ret[0], y, u.ret[2]], u.ret], 0.055);
            pip.pipe('ret', [[X1, y, z], c], 0.055);
        };
        retTo(hiP, hi, HY.ret, HZ);
        retTo(loP, lo, HY.ret - 0.28, HZ);
        // 配管を受ける吊り架台
        for (let x = X0 + 0.2; x <= X1; x += 2.95) {
            hiG.add(box(0.06, 1.55, 0.06, mats.structureSteel, x, -0.97, HZ - 0.20), box(0.06, 1.55, 0.06, mats.structureSteel, x, -0.97, HZ + 0.20));
            [HY.air, HY.high, HY.low, HY.ret, HY.ret - 0.28].forEach(function (y) { hiG.add(box(0.05, 0.05, 0.46, mats.structureSteel, x, y - 0.085, HZ)); });
            hiG.add(box(0.05, 0.50, 0.05, mats.structureSteel, x, -1.98, HZ - 0.20), box(0.05, 0.50, 0.05, mats.structureSteel, x, -1.98, HZ + 0.20));
        }

        // --- 空圧源 ---
        const aiG = new THREE.Group();
        const air = FP.addAirUnit(aiG, aiP, mats, { x: 48.4, y: B1, z: -3.7, front: 1 });
        aiP.pipe('air', [air, [air[0] + 0.25, air[1], air[2]], [air[0] + 0.25, HY.air, air[2]], [air[0] + 0.25, HY.air, HZ], [X1 + 1.6, HY.air, HZ]], 0.028);

        // --- スタンドごとの弁台と配管 ---
        const seG = new THREE.Group();
        const collar = function (x, y, z, alongZ) { seG.add(alongZ ? Z.makeZRoll(0.060, 0.05, mats.galvSteel, x, y, z, 14) : Z.makePost(0.060, 0.05, mats.galvSteel, x, y, z, 14)); };
        const VZ = -3.45;
        F.forEach(function (x, i) {
            // 高圧：サーボ弁 → 圧下シリンダー・ベンディング・ロールシフト
            const hv = FP.addValveStand(hiG, hiP, mats, { kind: 'high', x: x - 0.95, y: B1, z: VZ, front: -1, n: 6, label: (i + 1) + 'STD 高圧' });
            hiP.pipe('high', [[hv.in[0] - 0.16, HY.high, HZ], [hv.in[0] - 0.16, HY.high, VZ], [hv.in[0] - 0.16, hv.in[1], VZ], hv.in], 0.032);
            hiP.pipe('ret', [hv.ret, [hv.ret[0] - 0.26, hv.ret[1], VZ], [hv.ret[0] - 0.26, HY.ret, VZ], [hv.ret[0] - 0.26, HY.ret, HZ]], 0.034);
            const U = -1.10;                                // ミルの下を通す高さ
            [-1, 1].forEach(function (s) {
                const o = hv.out[s < 0 ? 1 : 4];
                const X = x + s * 1.62;
                const y1 = -2.55 - (s < 0 ? 0 : 0.10);
                // 圧下シリンダー（駆動側・操作側）
                hiP.pipe('high', [o, [o[0], o[1], -3.05], [o[0], y1, -3.05], [X, y1, -3.05], [X, U, -3.05], [X, U, s < 0 ? -0.72 : 0.72], [x + s * 0.30, U, s < 0 ? -0.72 : 0.72], [x + s * 0.30, -0.90, s < 0 ? -0.72 : 0.72], [x + s * 0.30, -0.90, s < 0 ? -0.90 : 0.90]], 0.026);
                collar(X, U, -2.16, true);
                // 操作側のベンディング弁ブロック
                hiP.pipe('high', [[X, U, s < 0 ? -0.72 : 0.72], [X, U, 1.80], [x + s * 1.13, U, 1.80], [x + s * 1.13, PASS + 0.66, 1.80], [x + s * 0.99, PASS + 0.66, 1.72]], 0.020);
                hiP.pipe('ret', [[x + s * 0.99, PASS + 0.56, 1.72], [x + s * 1.21, PASS + 0.56, 1.80], [x + s * 1.21, U - 0.10, 1.80], [X + s * 0.09, U - 0.10, 1.80], [X + s * 0.09, U - 0.10, -3.12], [X + s * 0.09, HY.ret, -3.12], [X + s * 0.09, HY.ret, HZ]], 0.024);
                S.pressure(seG, mats, [x + s * 1.13, PASS + 0.68, 1.80]);
            });
            // ロールシフト（駆動側）：立上り管から上下のシリンダーへ
            [[-1, st4(x, -0.38, PASS + md.standList[i].offsets.imr), st4(x, -0.38, PASS - md.standList[i].offsets.wr)], [1, st4(x, 0.38, PASS + md.standList[i].offsets.wr), st4(x, 0.38, PASS - md.standList[i].offsets.imr)]].forEach(function (d) {
                const s = d[0];
                const X = x + s * 0.98;
                const top = Math.max(d[1][1], d[2][1]);
                const o = hv.out[s < 0 ? 2 : 3];
                hiP.pipe('high', [o, [o[0], o[1], -2.92], [o[0], -2.78, -2.92], [X, -2.78, -2.92], [X, -2.78, -2.50], [X, top, -2.50], [d[1][0] + s * 0.075, top, -2.50]], 0.020);
                const lowY = Math.min(d[1][1], d[2][1]);
                hiP.pipe('high', [[X, lowY, -2.50], [d[2][0] + s * 0.075, lowY, -2.50]], 0.018);
                collar(X, 0.03, -2.50, false);
                // シフト量のリニアセンサー
                [d[1], d[2]].forEach(function (p) { S.linear(seG, mats, [p[0] + s * 0.02, p[1] + 0.105, -2.46], [0, 0, 1], 0.50); });
            });

            // 低圧：電磁弁 → BURバランス・ロールクランプ・ウェッジ・コブルガード
            const lv = FP.addValveStand(loG, loP, mats, { kind: 'low', x: x + 0.75, y: B1, z: VZ, front: -1, n: 6, label: (i + 1) + 'STD 低圧' });
            const lx = x + 0.75 + lv.width / 2;
            loP.pipe('low', [[lx + 0.16, HY.low, HZ], [lx + 0.16, HY.low, VZ], [lx + 0.16, lv.in[1], VZ], [lx, lv.in[1], VZ]], 0.030);
            loP.pipe('ret', [[lx, lv.ret[1], VZ], [lx + 0.27, lv.ret[1], VZ], [lx + 0.27, HY.ret - 0.28, VZ], [lx + 0.27, HY.ret - 0.28, HZ]], 0.030);
            const TY = 4.42;
            [-1, 1].forEach(function (s) {
                const X = x + s * 1.40;
                const o = lv.out[s < 0 ? 0 : 5];
                const y1 = s < 0 ? -2.35 : -2.45;
                loP.pipe('low', [o, [o[0], o[1], -2.98], [o[0], y1, -2.98], [X, y1, -2.98], [X, y1, -2.62], [X, TY, -2.62], [X, TY, 0.90], [x + s * 0.92, TY, 0.90], [x + s * 0.92, 4.02, 0.90], [x + s * 0.90, 4.02, 0.90]], 0.022);
                loP.pipe('low', [[X, TY, -0.90], [x + s * 0.92, TY, -0.90], [x + s * 0.92, 4.02, -0.90], [x + s * 0.90, 4.02, -0.90]], 0.020);
                collar(X, 0.03, -2.62, false);
                // 操作側のBURチョック押さえ
                const yu = PASS + md.standList[i].offsets.bur;
                const yl = PASS - md.standList[i].offsets.bur;
                loP.pipe('low', [[X, TY, 0.90], [X, TY, 1.82], [X, yu, 1.82], [x + s * 1.20, yu, 1.76]], 0.018);
                loP.pipe('low', [[X, yu, 1.82], [X, yl, 1.82], [x + s * 1.20, yl, 1.76]], 0.018);
                loP.pipe('ret', [[X + s * 0.07, TY - 0.08, 1.74], [X + s * 0.07, TY - 0.08, -2.62], [X + s * 0.07, y1 - 0.08, -2.62], [X + s * 0.07, y1 - 0.08, HZ + 0.05], [X + s * 0.07, HY.ret - 0.28, HZ]], 0.020);
            });
            // コブルガード（出側の立下り）
            [-0.88, 0.88].forEach(function (z) {
                loP.pipe('low', [[x + 1.40, TY, z], [x + 1.40, PASS + 0.79, z], [x + 1.30, PASS + 0.79, z]], 0.015);
                loP.pipe('low', [[x + 1.40, PASS + 0.79, z], [x + 1.46, PASS + 0.30, z], [x + 1.46, PASS - 0.69, z], [x + 1.30, PASS - 0.69, z]], 0.013);
            });
            // ウェッジの移動シリンダー（入側）は、上の低圧管からホースでつながる

            // 空圧：スタンド間の残油除去ブロワー
            if (i < 4) {
                const ax = x + 1.62;
                aiP.pipe('air', [[ax, HY.air, HZ], [ax, HY.air, -2.72], [ax, PASS + 0.62, -2.72], [ax, PASS + 0.62, -0.78], [x + 1.0, PASS + 0.62, -0.78], [x + 1.0, PASS + 0.33, -0.78]], 0.018);
                collar(ax, 0.03, -2.72, false);
                // 板の有無を見る光電センサーと、張力ロールの回転計
                const px = x + (i === 0 || i === 3 ? 1.96 : 1.62);      // 板厚計と張力計をよける
                S.photo(seG, mats, [px, PASS + 0.42, 0.90], [px, PASS - 0.40, 0.90]);
            }
            // 主電動機のエンコーダー（軸端）、シャッターの上下限
            S.encoder(seG, mats, [x, 1.25, -8.34], [0, 0, -1]);
            S.prox(seG, mats, [x + 1.13, 4.62, L.ENCLOSURE.z - 0.22], [0, 0, 1], false);
            S.prox(seG, mats, [x + 1.13, 0.60, L.ENCLOSURE.z - 0.22], [0, 0, 1], true);
        });
        function st4(x, dx, y) { return [x + dx, y, -2.22]; }

        // --- 最終スタンド出側のスプラッシュガード ---
        const sx = md.guards.splashX;
        aiP.pipe('air', [[X1 + 1.6, HY.air, HZ], [sx, HY.air, HZ], [sx, HY.air, -2.62], [sx, 3.88, -2.62], [sx, 3.88, 0.72], [sx, 3.62, 0.72]], 0.020);
        aiP.pipe('air', [[sx, 3.88, -0.72], [sx, 3.62, -0.72]], 0.016);
        aiP.pipe('air', [[sx, 2.30, -2.62], [sx - 0.24, 2.30, -2.62], [sx - 0.24, 2.30, -1.34], [sx - 0.24, PASS + 0.20, -1.34], [sx - 0.24, PASS + 0.20, -1.16]], 0.016);
        aiP.pipe('air', [[sx - 0.24, PASS + 0.20, -1.34], [sx - 0.24, PASS - 0.20, -1.34], [sx - 0.24, PASS - 0.20, -1.16]], 0.016);
        collar(sx, 0.03, -2.62, false);

        // --- 出側設備（カローゼル・コイルカー）へ送る低圧の弁台 ---
        const ev = FP.addValveStand(loG, loP, mats, { kind: 'low', x: 78.4, y: B1, z: VZ, front: -1, n: 8, label: '出側 低圧' });
        const ex = 78.4 - ev.width / 2;
        loP.pipe('low', [[X1, HY.low, HZ], [ex - 0.16, HY.low, HZ], [ex - 0.16, HY.low, VZ], [ex - 0.16, ev.in[1], VZ], ev.in], 0.034);
        loP.pipe('ret', [ev.ret, [ex - 0.27, ev.ret[1], VZ], [ex - 0.27, HY.ret - 0.28, VZ], [ex - 0.27, HY.ret - 0.28, HZ], [X1, HY.ret - 0.28, HZ]], 0.034);
        [0, 3].forEach(function (k, n) {
            const o = ev.out[k];
            loP.pipe('low', [o, [o[0], o[1], -3.05], [o[0], -1.0 - n * 0.12, -3.05], [80.2, -1.0 - n * 0.12, -3.05]], 0.022);
        });

        const HI = 'pltcm_hpu_high';
        const LO = 'pltcm_hpu_low';
        const AI = 'pltcm_tcm_air';
        const SE = 'pltcm_tcm_sensors';
        Z.finishDetail(root, hiG, HI);
        Z.finishDetail(root, loG, LO);
        Z.finishDetail(root, aiG, AI);
        Z.finishDetail(root, seG, SE);
        return { high: hiP.build(root, HI), low: loP.build(root, LO), air: aiP.build(root, AI) };
    }

    global.ZRM.buildPltcmFluidPower = buildPltcmFluidPower;
})(window);
