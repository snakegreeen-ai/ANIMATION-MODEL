/**
 * V12 ZRM・CGL調質圧延機・熱延（粗・仕上）の油圧・空圧系統
 * 高圧（圧下・ベンディング・シフト）と低圧（バランス・ルーパー・リール・ガイド）を別のポンプで送る。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    // ------------------------------------------------------------
    // ZRM（20段リバースミル）
    // ------------------------------------------------------------
    function buildZrmFluidPower(root, mats) {
        const FP = Z.fluidPower;
        const S = FP.sensors;
        const L = Z.ZRM_LAYOUT;
        const PASS = L.PASS_Y;
        const B1 = -4.0;
        const hi = FP.createPiping();
        const lo = FP.createPiping();
        const ai = FP.createPiping();

        // --- 高圧：既存の油圧ユニット（28 MPa）→ サーボ弁台 → 圧下・操作側マニホールド ---
        hi.pipe('high', [[-5.2, B1 + 1.5, -6.0], [-3.4, B1 + 1.5, -6.0], [-3.4, B1 + 1.5, -4.95], [-2.6, B1 + 1.5, -4.95], [-2.6, B1 + 1.32, -4.66]], 0.055);
        hi.pipe('high', [[-2.6, B1 + 1.55, -4.3], [-2.6, B1 + 2.6, -4.3], [-2.6, B1 + 2.6, -2.78], [-2.6, 3.46, -2.78], [-0.55, 3.46, -2.78], [-0.55, 3.46, -0.88]], 0.050);
        hi.pipe('ret', [[-0.30, 3.46, -0.88], [-0.30, 3.46, -2.62], [-2.35, 3.46, -2.62], [-2.35, B1 + 2.4, -2.62], [-2.35, B1 + 2.4, -4.3], [-2.35, B1 + 1.55, -4.3]], 0.045);
        hi.pipe('ret', [[-2.35, B1 + 1.0, -4.62], [-2.35, B1 + 1.0, -5.3], [-5.0, B1 + 1.0, -5.3], [-5.0, B1 + 1.0, -5.9], [-5.3, B1 + 1.0, -6.1]], 0.050);
        const TX = -2.95;                       // 操作側へ渡る管の位置
        const UY = -0.62;
        hi.pipe('high', [[-2.9, B1 + 1.45, -4.3], [-2.9, UY, -4.3], [TX, UY, -3.9], [TX, UY, 1.95], [-1.74, UY, 1.95], [-1.74, 0.06, 1.62], [-1.74, 2.94, 1.44], [-1.50, 2.94, 1.44]], 0.030);
        hi.pipe('high', [[-1.74, UY, 1.95], [1.74, UY, 1.95], [1.74, 0.06, 1.62], [1.74, 2.94, 1.44], [1.50, 2.94, 1.44]], 0.030);
        [-1, 1].forEach(function (s) {
            hi.pipe('ret', [[s * 1.50, 2.84, 1.44], [s * 1.84, 2.84, 1.44], [s * 1.84, 0.06, 1.62], [s * 1.84, UY - 0.12, 2.05]].concat(s > 0 ? [[-1.84, UY - 0.12, 2.05]] : [[TX - 0.10, UY - 0.12, 2.05], [TX - 0.10, UY - 0.12, -4.0], [TX - 0.10, B1 + 1.45, -4.2]]), 0.030);
        });

        // --- 低圧ユニット（14 MPa）→ 補助弁台 → リール・コイルカー・ガイド ---
        const loG = new THREE.Group();
        const u = FP.addPumpUnit(loG, lo, mats, { kind: 'low', x: -12.0, y: B1, z: -7.1, front: 1, pumps: 3, accs: 3, label: '低圧ユニット 14 MPa' });
        lo.pipe('low', [u.supply, [u.supply[0], -1.55, u.supply[2]], [u.supply[0], -1.55, -4.95], [-4.75, -1.55, -4.95], [-4.75, B1 + 1.35, -4.95], [-4.75, B1 + 1.25, -4.70]], 0.045);
        lo.pipe('ret', [[-4.95, B1 + 1.0, -4.70], [-4.95, B1 + 1.0, -5.05], [-5.15, -1.80, -5.05], [u.ret[0], -1.80, -5.05], [u.ret[0], -1.80, u.ret[2]], u.ret], 0.045);
        const FY = 0.10;                        // 1階の床を這わせる高さ
        lo.pipe('low', [[-4.4, B1 + 1.4, -4.3], [-4.4, B1 + 2.8, -2.2], [-4.4, FY, -2.2], [-4.4, FY, -5.2], [L.POR_X, FY, -5.2], [L.POR_X, FY, -4.75]], 0.036);
        lo.pipe('low', [[-4.4, B1 + 1.4, -4.3], [-4.15, UY - 0.25, -4.1], [L.RTR_X - 1.2, UY - 0.25, -4.1], [L.RTR_X - 1.2, FY, -4.1], [L.RTR_X - 1.2, FY, -3.3]], 0.030);
        // 左右リールの先端支持・ベルトラッパーへ
        const seG = new THREE.Group();
        [L.LTR_X, L.RTR_X].forEach(function (x) {
            const s = x < 0 ? -1 : 1;
            S.encoder(seG, mats, [x + s * (L.TR_DRIVE_DX - 0.62), 0.42, -3.55], [0, 0, -1]);
            S.pressure(seG, mats, [x - s * 1.2, FY + 0.03, -3.5]);
        });

        // --- 空圧（板押さえ・ワイパー） ---
        const aiG = new THREE.Group();
        const a = FP.addAirUnit(aiG, ai, mats, { x: -13.4, y: B1, z: -3.6, front: 1 });
        ai.pipe('air', [a, [a[0] + 0.3, a[1], a[2]], [a[0] + 0.3, -1.25, a[2]], [-2.10, -1.25, a[2]], [-2.10, -1.25, -1.95], [-2.10, 2.08, -1.95], [-2.30, 2.08, -0.76], [-2.30, 2.50, -0.76], [-2.12, 2.50, -0.60], [-2.12, 2.50, 0.45]], 0.018);
        ai.pipe('air', [[-2.10, -1.25, a[2]], [2.10, -1.25, a[2]], [2.10, -1.25, -1.95], [2.10, 2.08, -1.95], [2.30, 2.08, -0.76], [2.30, 2.50, -0.76], [2.12, 2.50, -0.60], [2.12, 2.50, 0.45]], 0.018);
        // ワイパー（板の表面の油をぬぐう）を押し付ける空圧シリンダー
        const clG = new THREE.Group();
        [-1, 1].forEach(function (s) {
            [-0.45, 0.45].forEach(function (z) { FP.addCylinder(clG, clG, mats, { at: [s * 2.05, 2.50, z], dir: [0, -1, 0], r: 0.034, len: 0.24, out: 0.12, type: 'air' }); });
            clG.add(Z.makeBox(0.10, 0.05, 1.42, mats.frameTeal, s * 2.05, 2.53, 0));
            [-0.68, 0.68].forEach(function (z) { clG.add(Z.makeBox(0.44, 0.05, 0.05, mats.frameTeal, s * 1.83, 2.53, z)); });
            S.prox(clG, mats, [s * 1.96, 2.30, 0.45], [s, 0, 0], true);
        });
        // --- 位置センサー ---
        [-1, 1].forEach(function (s) {
            S.photo(seG, mats, [s * 2.55, PASS + 0.30, 0.82], [s * 2.55, PASS - 0.30, 0.82]);          // 板端の検出
            [-0.55, 0.55].forEach(function (z) { S.linear(seG, mats, [s * 0.94, 3.44, z], [0, 1, 0], 0.30); });      // 圧下位置
            S.prox(seG, mats, [s * 1.10, 0.72, 1.44], [0, 0, -1], true);                                    // 下ウェッジの限界
            S.prox(seG, mats, [s * 0.92, 2.62, 1.42], [0, 0, -1], s > 0);                                   // 前扉の閉じ確認
        });
        Z.finishDetail(root, loG, 'zrm_hpu_low');
        Z.finishDetail(root, aiG, 'zrm_air_unit');
        Z.finishDetail(root, clG, 'zrm_air_unit');
        Z.finishDetail(root, seG, 'zrm_position_sensors');
        return { high: hi.build(root, 'hydraulic_piping'), low: lo.build(root, 'zrm_hpu_low'), air: ai.build(root, 'zrm_air_unit') };
    }

    // ------------------------------------------------------------
    // CGL 調質圧延機
    // ------------------------------------------------------------
    /** upperBur は上BURと一緒に動くグループ（バランスの受け桁を載せる） */
    function buildCglFluidPower(root, mats, upperBur) {
        const FP = Z.fluidPower;
        const S = FP.sensors;
        const L = Z.CGL_LAYOUT;
        const PASS = L.PASS_Y;
        const B1 = -4.12;
        const x = L.SPM_X;
        const box = Z.makeBox;
        const hi = FP.createPiping();
        const lo = FP.createPiping();

        const hiG = new THREE.Group();
        const u = FP.addPumpUnit(hiG, hi, mats, { kind: 'high', x: x - 1.4, y: B1, z: -9.0, front: 1, pumps: 3, accs: 4, label: '高圧ユニット 28 MPa' });
        const VZ = -6.0;
        const hv = FP.addValveStand(hiG, hi, mats, { kind: 'high', x: x - 1.0, y: B1, z: VZ, front: -1, n: 6, label: '調質圧延機 高圧' });
        const hl = hv.in[0] - 0.18;
        hi.pipe('high', [u.supply, [u.supply[0], -2.05, u.supply[2]], [u.supply[0], -2.05, -7.2], [hl, -2.05, -7.2], [hl, -2.05, VZ], [hl, hv.in[1], VZ], hv.in], 0.042);
        hi.pipe('ret', [hv.ret, [hl - 0.14, hv.ret[1], VZ], [hl - 0.14, -2.35, VZ], [hl - 0.14, -2.35, -7.35], [u.ret[0], -2.35, -7.35], [u.ret[0], -2.35, u.ret[2]], u.ret], 0.042);
        const loG = new THREE.Group();
        const lv = FP.addValveStand(loG, lo, mats, { kind: 'low', x: x + 0.9, y: B1, z: VZ, front: -1, n: 5, label: '調質圧延機 低圧' });
        // 既存の油圧ユニットは低圧側として使う
        const hx = x + 4.2;
        const lr = lv.in[0] + lv.width + 0.18;
        lo.pipe('low', [[hx - 3.8, B1 + 1.75, -2.7], [hx - 3.8, -1.75, -2.7], [hx - 3.8, -1.75, -5.2], [lr, -1.75, -5.2], [lr, -1.75, VZ], [lr, lv.in[1], VZ], [lr - 0.18, lv.in[1], VZ]], 0.036);
        lo.pipe('ret', [[lr - 0.18, lv.ret[1], VZ], [lr + 0.12, lv.ret[1], VZ], [lr + 0.12, -1.98, VZ], [lr + 0.12, -1.98, -4.95], [hx - 1.6, -1.98, -4.95], [hx - 1.6, B1 + 1.40, -3.9]], 0.036);

        const RZ = -2.45;
        const fix = new THREE.Group();
        const mov = new THREE.Group();
        const seG = new THREE.Group();
        [-1, 1].forEach(function (s) {
            const X = x + s * 1.40;
            // 高圧：圧下シリンダー（上部）と操作側のベンディングブロック
            const o = hv.out[s < 0 ? 1 : 4];
            const y1 = s < 0 ? -1.10 : -1.22;
            const z1 = s < 0 ? -0.80 : 0.80;
            hi.pipe('high', [o, [o[0], o[1], -5.6], [o[0], y1, -5.6], [X, y1, -5.6], [X, y1, RZ], [X, 3.31, RZ], [X, 3.31, z1], [x + s * 0.22, 3.31, z1], [x + s * 0.22, 3.50, z1], [x + s * 0.22, 3.50, z1 * 1.19]], 0.024);
            hi.pipe('high', [[X, 3.31, z1], [X, 3.31, 1.74], [X, PASS + 0.12, 1.74], [x + s * 0.56, PASS + 0.12, 1.74], [x + s * 0.56, PASS + 0.12, 1.55]], 0.018);
            hi.pipe('ret', [[x + s * 0.56, PASS - 0.12, 1.55], [x + s * 0.56, PASS - 0.12, 1.80], [X + s * 0.08, PASS - 0.12, 1.80], [X + s * 0.08, 3.22, 1.80], [X + s * 0.08, 3.22, RZ], [X + s * 0.08, y1 - 0.10, RZ], [X + s * 0.08, y1 - 0.10, -5.85], [X + s * 0.08, -2.35, -5.85], [X + s * 0.08, -2.35, -7.35]], 0.022);
            [-1, 1].forEach(function (z) {
                // 低圧：BURバランス
                FP.addCylinder(fix, mov, mats, { at: [x + s * 0.71, 3.36, z * 0.90], dir: [0, -1, 0], r: 0.048, len: 0.44, out: 0.64, type: 'low' });
                fix.add(box(0.14, 0.10, 0.13, mats.darkSteel, x + s * 0.78, 3.38, z * 0.90));
            });
            const q = lv.out[s < 0 ? 0 : 4];
            const W = x + s * 1.24;
            lo.pipe('low', [q, [q[0], q[1], -5.5], [q[0], -1.42 - (s < 0 ? 0 : 0.10), -5.5], [W, -1.42 - (s < 0 ? 0 : 0.10), -5.5], [W, -1.42 - (s < 0 ? 0 : 0.10), RZ + 0.22], [W, 3.10, RZ + 0.22], [W, 3.10, 0.90], [x + s * 0.80, 3.10, 0.90]], 0.018);
            lo.pipe('low', [[W, 3.10, -0.90], [x + s * 0.80, 3.10, -0.90]], 0.018);
            // 位置センサー
            S.linear(seG, mats, [x + s * 0.40, 3.40, -0.93], [0, 1, 0], 0.26);
            S.prox(seG, mats, [x + s * 0.50, 2.32, 1.66], [-s, 0, 0], true);
            S.photo(seG, mats, [x + s * 1.98, PASS + 0.32, 1.02], [x + s * 1.98, PASS - 0.30, 1.02]);
            S.pressure(seG, mats, [X, 3.33, 1.40]);
        });
        [-1, 1].forEach(function (z) {
            mov.add(box(1.50, 0.12, 0.08, mats.safetyYellow, x, 2.235, z * 0.90));
            [-0.32, 0.32].forEach(function (dx) { mov.add(box(0.22, 0.036, 0.22, mats.safetyYellow, x + dx, 2.140, z * 1.03)); });
        });
        S.encoder(seG, mats, [x, 1.15, -7.42], [0, 0, -1]);
        Z.finishDetail(root, hiG, 'cgl_hpu_high');
        Z.finishDetail(root, loG, 'cgl_hydraulic_unit');
        Z.finishDetail(root, fix, 'cgl_spm_balance');
        Z.finishDetail(root, seG, 'cgl_spm_sensors');
        // 受け桁とロッドは、上BURの上下に合わせて動く
        mov.position.set(-x, -upperBur.position.y, 0);
        const carrier = new THREE.Group();
        carrier.add(mov);
        Z.compactGroup(carrier);
        Z.tagEquipment(carrier, 'cgl_spm_balance');
        upperBur.add(carrier);
        return { high: hi.build(root, 'cgl_hpu_high'), low: lo.build(root, 'cgl_hydraulic_unit') };
    }

    // ------------------------------------------------------------
    // 熱延（粗圧延・仕上圧延）
    // ------------------------------------------------------------
    /** rough, finish は圧延機ビルダーの戻り値 */
    function buildHsmFluidPower(root, mats, rough, finish) {
        const FP = Z.fluidPower;
        const S = FP.sensors;
        const L = Z.HSM_LAYOUT;
        const T = L.TABLE_Y;
        const F = L.STAND_X;
        const box = Z.makeBox;
        const hi = FP.createPiping();
        const lo = FP.createPiping();
        const hiG = new THREE.Group();
        const loG = new THREE.Group();
        const seG = new THREE.Group();
        const HY = { high: 3.45, low: 3.20, ret: 2.95 };
        const HZ = -12.55;

        /** 送り管3本（高圧・低圧・戻り）を x0〜x1 に通し、柱で支える */
        function header(x0, x1, uh, ul) {
            [[hi, 'high', uh.supply, HY.high], [lo, 'low', ul.supply, HY.low]].forEach(function (d) {
                const c = [d[2][0], d[3], HZ];
                d[0].pipe(d[1], [d[2], [d[2][0], d[3], d[2][2]], c, [x0, d[3], HZ]], 0.055);
                d[0].pipe(d[1], [c, [x1, d[3], HZ]], 0.055);
            });
            [uh, ul].forEach(function (d, i) {
                const y = HY.ret - i * 0.22;
                const pip = i ? lo : hi;
                const c = [d.ret[0], y, HZ];
                pip.pipe('ret', [[x0, y, HZ], c, [d.ret[0], y, d.ret[2]], d.ret], 0.055);
                pip.pipe('ret', [[x1, y, HZ], c], 0.055);
            });
            const n = Math.max(2, Math.round((x1 - x0) / 5.5));
            for (let i = 0; i <= n; i++) {
                const x = x0 + (x1 - x0) * i / n;
                hiG.add(box(0.14, 3.60, 0.14, mats.structureSteel, x, 1.80, HZ - 0.30), box(0.34, 0.04, 0.34, mats.darkSteel, x, 0.02, HZ - 0.30));
                [HY.high, HY.low, HY.ret, HY.ret - 0.22].forEach(function (y) { hiG.add(box(0.07, 0.05, 0.46, mats.structureSteel, x, y - 0.085, HZ - 0.12)); });
            }
        }
        /** 送り管から弁台まで（圧延機と圧延機の間を通す）。戻り値は高圧・低圧の弁台 */
        function branch(xh, xl, z, label) {
            const hv = FP.addValveStand(hiG, hi, mats, { kind: 'high', x: xh, y: 0, z: z, front: -1, n: 4, label: label + ' 高圧' });
            const lv = FP.addValveStand(loG, lo, mats, { kind: 'low', x: xl, y: 0, z: z, front: -1, n: 4, label: label + ' 低圧' });
            [[hi, 'high', hv, xh - 0.12, HY.high, HY.ret], [lo, 'low', lv, xl - 0.12, HY.low, HY.ret - 0.22]].forEach(function (d) {
                const v = d[2];
                d[0].pipe(d[1], [[d[3], d[4], HZ], [d[3], d[4], z - 0.30], [d[3], 1.85, z - 0.30], [v.in[0] - 0.12, 1.85, z - 0.30], [v.in[0] - 0.12, v.in[1], z - 0.10], [v.in[0], v.in[1], z]], 0.036);
                d[0].pipe('ret', [[v.ret[0], v.ret[1], z], [v.ret[0] - 0.12, v.ret[1], z + 0.16], [v.ret[0] - 0.12, 1.70, z + 0.16], [d[3] + 0.24, 1.70, z + 0.16], [d[3] + 0.24, d[5], z - 0.16], [d[3] + 0.24, d[5], HZ]], 0.036);
            });
            return { hv: hv, lv: lv };
        }

        // --- 仕上圧延機 ---
        const uh = FP.addPumpUnit(hiG, hi, mats, { kind: 'high', x: 21.6, y: 0, z: -15.9, front: 1, pumps: 4, accs: 6, label: '高圧ユニット 28 MPa' });
        const ul = FP.addPumpUnit(loG, lo, mats, { kind: 'low', x: 29.6, y: 0, z: -15.9, front: 1, pumps: 3, accs: 3, label: '低圧ユニット 14 MPa' });
        header(F[0] - 1.6, F[6] + 3.4, uh, ul);
        const cranks = [];
        finish.stands.forEach(function (st, i) {
            const x = F[i];
            const zc = st.zc;
            const top = st.yTop + 0.16;
            const v = branch(x + 2.12, x + 3.12, -3.35, 'F' + (i + 1));
            const X = x + 1.56;
            const o = v.hv.out;
            // 圧下（AGC）シリンダー：ミルの上で駆動側・操作側へ
            hi.pipe('high', [o[1], [o[1][0], o[1][1], -3.02], [X, o[1][1], -3.02], [X, top, -3.02], [X, top, -zc], [x + 0.62, top, -zc]], 0.030);
            hi.pipe('high', [[X, top, -zc], [X, top, zc], [x + 0.62, top, zc]], 0.030);
            // ワークロールのベンディング（操作側）
            hi.pipe('high', [[X, top, zc], [X, top, zc + 0.52], [X, T + 0.10, zc + 0.52], [x + 0.70, T + 0.10, zc + 0.52], [x + 0.66, T + 0.10, zc + 0.36]], 0.020);
            // ロールシフト（駆動側・左右）
            const sz = -(1.10 + (zc - 0.46));
            hi.pipe('high', [o[2], [o[2][0], o[2][1], -2.90], [x + 1.12, o[2][1], -2.90], [x + 1.12, T + 0.40, sz], [x + 0.95, T + 0.40, sz]], 0.018);
            S.linear(seG, mats, [x + 0.86, T + 0.54, sz - 0.26], [0, 0, 1], 0.50);
            S.linear(seG, mats, [x - 0.86, T + 0.54, sz - 0.26], [0, 0, 1], 0.50);
            S.pressure(seG, mats, [X, top + 0.03, 0]);
            S.encoder(seG, mats, [x, T + 0.10, -(zc - 0.46 + 1.36 + 2.0 + 5.1) - 1.42], [0, 0, -1]);
            if (i > 5) return;
            // ルーパーの油圧シリンダー（操作側）
            const bx = x + 3.26;
            const cy = Z.createActuator(mats, 0.048, 0.50, mats.safetyYellow);
            const cg = new THREE.Group();
            cg.add(cy.group);
            Z.tagEquipment(cg, 'hsm_looper');
            root.add(cg);
            const crank = new THREE.Group();
            crank.add(Z.makeArmPlate([[0, 0], [0.36, 0]], 0.20, 0.13, 0.05, mats.safetyYellow, 1.19));
            Z.compactGroup(crank);
            Z.tagEquipment(crank, 'hsm_looper');
            finish.loopers[i].add(crank);
            loG.add(box(0.24, 0.14, 0.22, mats.darkSteel, bx, 0.07, 1.19));
            cranks.push({ x: x, set: function (a) { cy.set([bx, 0.19, 1.19], [x + 2.25 + 0.36 * Math.cos(a), 0.55 + 0.36 * Math.sin(a), 1.19]); } });
            const q = v.lv.out[2];
            lo.pipe('low', [q, [q[0], q[1], -3.02], [bx + 0.24, q[1], -3.02], [bx + 0.24, -0.45, -3.02], [bx + 0.24, -0.45, 1.42], [bx + 0.24, 0.24, 1.42], [bx + 0.05, 0.26, 1.27]], 0.020);
            S.encoder(seG, mats, [x + 2.25, 0.55, 1.11], [0, 0, 1]);
            S.photo(seG, mats, [x + 4.45, T + 0.55, 1.10], [x + 4.45, T - 0.45, 1.10]);
        });
        finish.setLooperCylinders(cranks.map(function (c) { return c.set; }));

        // --- 粗圧延機 ---
        const RX = (L.R1_X + L.R2_X) / 2;
        const rh = FP.addPumpUnit(hiG, hi, mats, { kind: 'high', x: RX - 2.6, y: 0, z: -15.9, front: 1, pumps: 3, accs: 4, label: '粗 高圧 28 MPa' });
        const rl = FP.addPumpUnit(loG, lo, mats, { kind: 'low', x: RX + 3.4, y: 0, z: -15.9, front: 1, pumps: 2, accs: 2, label: '粗 低圧 14 MPa' });
        header(L.R1_X + 2.4, L.R2_X + 4.2, rh, rl);
        [[rough.r1, L.R1_X, 'R1', L.E1_X], [rough.r2, L.R2_X, 'R2', L.E2_X]].forEach(function (d) {
            const x = d[1];
            const zc = d[0].zc;
            const top = d[0].yTop + 0.14;
            const v = branch(x + 2.62, x + 3.62, -3.60, d[2]);
            const X = x + 1.62;
            const o = v.hv.out;
            hi.pipe('high', [o[1], [o[1][0], o[1][1], -3.24], [X, o[1][1], -3.24], [X, top, -3.24], [X, top, -zc], [x + 0.50, top, -zc]], 0.032);
            hi.pipe('high', [[X, top, -zc], [X, top, zc], [x + 0.50, top, zc]], 0.032);
            // エッジャー（板幅を決める竪ロール）の押し込みシリンダー
            const ex = d[3];
            [-1, 1].forEach(function (s) { FP.addCylinder(loG, new THREE.Group(), mats, { at: [ex, T + 0.10, s * 2.30], dir: [0, 0, s], r: 0.15, len: 0.62, out: 0.1, type: 'high' }); S.linear(seG, mats, [ex + 0.24, T + 0.10, s * 2.30], [0, 0, s], 0.50); });
            hi.pipe('high', [[X, top, -3.24], [X, top + 0.02, -3.40], [ex, top + 0.02, -3.40], [ex, T + 0.42, -3.40], [ex, T + 0.30, -2.82]], 0.024);
            // サイドガイドの開閉（低圧）
            const gx = x + 3.6;
            const q = v.lv.out[1];
            lo.pipe('low', [q, [q[0], q[1], -3.30], [q[0], T + 0.15, -3.10], [gx, T + 0.15, -2.70], [gx, T + 0.15, -2.35]], 0.022);
            S.photo(seG, mats, [x + 2.05, T + 0.60, 1.60], [x + 2.05, T - 0.50, 1.60]);
            S.pressure(seG, mats, [X, top + 0.03, 0]);
        });
        Z.finishDetail(root, hiG, 'hsm_hydraulic_unit');
        Z.finishDetail(root, loG, 'hsm_hpu_low');
        Z.finishDetail(root, seG, 'hsm_mill_sensors');
        return { high: hi.build(root, 'hsm_hydraulic_unit'), low: lo.build(root, 'hsm_hpu_low') };
    }

    global.ZRM.buildZrmFluidPower = buildZrmFluidPower;
    global.ZRM.buildCglFluidPower = buildCglFluidPower;
    global.ZRM.buildHsmFluidPower = buildHsmFluidPower;
})(window);
