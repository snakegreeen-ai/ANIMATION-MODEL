/**
 * PLTCM 入側・酸洗・出側 詳細設備ビルダー（V6配置）
 * ・PORブレーキ架台／レーザー溶接ユニット／ルーパーウインチ／CPC蛇行制御
 * ・酸循環／リンス水／酸貯槽・回収／排ガススクラバー／スクラップ搬出
 * ・静電塗油機／自動結束機／ラベリングロボット
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmProcessDetails(root, mats) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const tube = Z.makeCylinderBetween;
        const hose = Z.makeHose;
        const finish = Z.finishDetail;

        // ------------------------------------------------------------
        // 1. POR ディスクブレーキ＆油圧ユニット（入力軸カップリング部）
        // ------------------------------------------------------------
        const por = new THREE.Group();
        [L.POR1, L.POR2].forEach(function (c) {
            const x = c.x;
            const base = c.y - 1.10;
            const y = base + 0.52;
            const zb = -3.10;
            por.add(zroll(0.36, 0.035, mats.galvSteel, x, y, zb, 44), zroll(0.12, 0.10, mats.darkSteel, x, y, zb, 24));
            [-1, 1].forEach(function (s) {
                por.add(box(0.16, 0.24, 0.17, mats.safetyOrange, x + s * 0.33, y, zb), box(0.12, 0.52, 0.14, mats.darkSteel, x + s * 0.44, base + 0.26, zb));
            });
            // ブレーキ開放用の小型油圧ユニットと配管
            por.add(box(0.46, 0.36, 0.34, mats.galvSteel, x + 0.92, base + 0.20, -2.95), Z.makeCoolingMotor(0.07, 0.16, mats.motorBody, mats.darkSteel).translateX(x + 0.92).translateY(base + 0.46).translateZ(-2.95));
            por.add(hose([[x + 0.72, base + 0.30, -2.98], [x + 0.58, base + 0.62, -3.05], [x + 0.40, y + 0.08, zb + 0.04]], 0.013, mats.hoseRubber, 12));
        });
        finish(root, por, 'pltcm_por_brake');

        // ------------------------------------------------------------
        // 2. レーザー溶接ユニット（走行ヘッド・発振器・チラー・集塵）
        // ------------------------------------------------------------
        const las = new THREE.Group();
        const wx = L.WELDER_X;
        const wy = L.WELD_Y;
        // 幅方向に走行する溶接ヘッド（Cフレーム上アームの案内梁に懸架）
        las.add(box(0.12, 0.16, 2.30, mats.galvSteel, wx, 2.80, 0.05));
        [-0.045, 0.045].forEach(function (dx) { las.add(box(0.025, 0.03, 2.20, mats.chromeRoll, wx + dx, 2.70, 0.05)); });
        const head = new THREE.Group();          // z=0 が板幅中央。溶接点と一緒に走行する
        head.add(box(0.16, 0.20, 0.30, mats.lineWhite, 0, 2.60, 0));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.20, 20), mats.brass);
        cone.rotation.x = Math.PI;
        cone.position.set(0, 2.42, 0);
        head.add(cone, box(0.10, 0.10, 0.12, mats.waterPipe, 0, 2.62, 0.21));
        // 光ファイバーケーブル（ヘッド側は可動ベアへ収まる）
        las.add(box(0.06, 0.05, 1.50, mats.hoseRubber, wx + 0.13, 2.86, 0.30));
        las.add(hose([[wx + 0.13, 2.86, 1.02], [wx + 0.16, 3.05, 1.16], [wx + 0.30, 3.82, 0.95], [wx + 0.45, 3.95, -0.6], [wx + 0.5, 3.4, -2.6], [wx + 0.5, 1.8, -3.4]], 0.026, mats.safetyYellow, 36));
        // 発振器・冷却水チラー・操作盤（駆動側）
        const osc = Z.makeControlBox(1.7, 1.75, 0.85, mats, mats.ledGreen);
        osc.position.set(wx + 0.4, 0, -3.65);
        osc.rotation.y = Math.PI; // 扉は点検通路側（-Z）へ向ける
        const chil = Z.makeControlBox(1.05, 1.45, 0.85, mats, mats.ledGreen);
        chil.position.set(wx - 1.25, 0, -3.65);
        chil.rotation.y = Math.PI;
        las.add(osc, chil);
        las.add(post(0.26, 0.12, mats.darkSteel, wx - 1.25, 1.60, -3.65, 28));
        las.add(box(0.72, 0.34, 0.02, Z.makeSignMaterial(['レーザー光注意'], '#f2c21a', '#1a1a1a', 0.72, 0.34), wx + 0.4, 1.36, -4.10));
        las.add(Z.makePipeRun([[wx - 0.7, 0.5, -3.55], [wx - 0.45, 0.5, -3.55]], 0.03, mats.waterPipe));
        // ヒューム集塵ダクト
        las.add(Z.makePipeRun([[wx - 0.55, 3.0, -1.35], [wx - 0.55, 4.3, -1.35], [wx - 0.55, 4.3, -5.2], [wx - 0.55, 2.4, -5.2]], 0.13, mats.exhaustDuct));
        las.add(box(0.95, 1.7, 0.95, mats.frameTeal, wx - 0.55, 1.50, -5.2));
        [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]].forEach(function (p) {
            las.add(box(0.07, 0.66, 0.07, mats.darkSteel, wx - 0.55 + p[0], 0.33, -5.2 + p[1]));
        });
        finish(root, las, 'pltcm_laser_unit');
        head.position.set(wx, 0, -0.75);
        finish(root, head, 'pltcm_laser_unit');

        // ------------------------------------------------------------
        // 3. ルーパーウインチ＆ワイヤロープ（B1F）
        // ------------------------------------------------------------
        const win = new THREE.Group();
        ['entry', 'mid', 'pre'].forEach(function (k) {
            const o = L.LOOPERS[k];
            const FL = -4.12;
            const x = o.x0 - 1.75;               // 開口の上流側、地下通路に設置
            const ry = o.yBot - 0.46 + 0.30;     // 台車のロープ金具高さ
            const drumY = Math.max(ry - 0.27, FL + 0.45);
            win.add(box(1.30, 0.14, 2.7, mats.darkSteel, x, FL + 0.07, 0));
            [-1.16, 1.16].forEach(function (z) { win.add(box(0.46, drumY - FL + 0.26, 0.14, mats.frameBlue, x, (drumY + FL) / 2 + 0.13, z)); });
            win.add(zroll(0.27, 2.0, mats.galvSteel, x, drumY, 0, 36));
            for (let i = 0; i < 22; i++) {
                const side = i < 11 ? 0.42 : -0.92;
                const ring = new THREE.Mesh(new THREE.TorusGeometry(0.278, 0.012, 6, 32), mats.darkSteel);
                ring.position.set(x, drumY, side + (i % 11) * 0.05);
                win.add(ring);
            }
            const m = Z.makeCoolingMotor(0.20, 0.50, mats.motorBody, mats.darkSteel);
            m.position.set(x - 0.48, FL + 0.42, 0.55);
            win.add(m, box(0.34, 0.42, 0.40, mats.frameBlue, x - 0.48, FL + 0.35, -0.05));
            // 左右ロープは台車側面の外を通り、下流端のシーブで折り返す
            const xe = o.x1 - 0.35;
            [-0.80, 0.80].forEach(function (z) {
                win.add(xroll(0.013, xe - x, mats.darkSteel, (x + xe) / 2, drumY + 0.28, z, 8));
                win.add(zroll(0.15, 0.06, mats.safetyYellow, xe, drumY + 0.13, z, 28));
                win.add(box(0.14, Math.max(0.1, drumY + 0.13 - FL), 0.05, mats.frameBlue, xe, (drumY + 0.13 + FL) / 2, z + Math.sign(z) * 0.07));
            });
        });
        finish(root, win, 'pltcm_looper_winch');

        // ------------------------------------------------------------
        // 4. CPC 蛇行制御装置（ルーパー出口の立上り部）
        // ------------------------------------------------------------
        const cpc = new THREE.Group();
        [[L.LOOPERS.entry.x1, 1.45], [L.LOOPERS.mid.x1, 1.45], [L.LOOPERS.pre.x1, 0.62]].forEach(function (c) {
            const x = c[0];
            const y = c[1];
            [-1.02, 1.02].forEach(function (z) { cpc.add(box(0.12, y + 0.22, 0.12, mats.safetyYellow, x + 0.34, (y + 0.22) / 2, z)); });
            cpc.add(box(0.12, 0.12, 2.16, mats.safetyYellow, x + 0.34, y + 0.22, 0));
            [-0.62, 0.62].forEach(function (z) {
                // 板端を挟む発光部・受光部
                cpc.add(box(0.12, 0.15, 0.17, mats.hoseRubber, x + 0.19, y + 0.10, z));
                cpc.add(box(0.12, 0.15, 0.17, mats.hoseRubber, x - 0.19, y + 0.10, z));
                cpc.add(box(0.50, 0.05, 0.06, mats.galvSteel, x + 0.02, y + 0.20, z + (z > 0 ? 0.13 : -0.13)));
                cpc.add(box(0.01, 0.02, 0.10, mats.ledRed, x + 0.125, y + 0.10, z));
            });
            const cb = Z.makeControlBox(0.5, 0.85, 0.28, mats, mats.ledGreen);
            cb.position.set(x + 0.36, 0, 1.95);
            cpc.add(cb, zroll(0.055, 0.46, mats.safetyOrange, x + 0.34, y + 0.02, 1.32, 18), zroll(0.026, 0.30, mats.chromeRoll, x + 0.34, y + 0.02, 1.02, 14));
        });
        finish(root, cpc, 'pltcm_cpc_units');

        // ------------------------------------------------------------
        // 5. 酸循環装置（循環タンク・ポンプ・黒鉛熱交換器）
        // ------------------------------------------------------------
        const acid = new THREE.Group();
        L.TANK_X.forEach(function (tx, i) {
            const x = tx - 0.55;
            const t = Z.makeVerticalTank(0.82, 2.0, mats.frpTank, mats);
            t.position.set(x, 0, -4.35);
            acid.add(t);
            const p = Z.makePumpSet(1.0, mats, mats.frpTank);
            p.position.set(x - 0.15, 0, -5.85);
            acid.add(p);
            // 黒鉛ブロック熱交換器（蒸気加熱）
            acid.add(post(0.24, 1.35, mats.hoseRubber, x + 1.15, 1.10, -5.35, 28));
            [0.42, 1.78].forEach(function (y) { acid.add(post(0.31, 0.07, mats.galvSteel, x + 1.15, y, -5.35, 28)); });
            [-0.16, 0.16].forEach(function (dx) { acid.add(box(0.06, 0.40, 0.06, mats.darkSteel, x + 1.15 + dx, 0.20, -5.35)); });
            // 供給・戻り配管（槽底部へ接続）
            acid.add(Z.makePipeRun([[x + 0.18, 0.70, -5.77], [x + 0.18, 2.55, -5.77], [x + 1.15, 2.55, -5.35], [x + 1.15, 1.80, -5.35]], 0.065, mats.acidPipe));
            acid.add(Z.makePipeRun([[x + 1.15, 0.42, -5.35], [x + 1.15, 0.24, -4.75], [x + 1.15, 3.05, -2.95], [x + 1.15, 3.05, -0.55], [x + 1.15, 3.88, -0.55]], 0.065, mats.acidPipe));
            acid.add(Z.makePipeRun([[x - 0.6, 3.88, -0.55], [x - 0.6, 3.15, -0.55], [x - 0.6, 3.15, -3.9], [x - 0.4, 2.35, -4.2]], 0.085, mats.acidPipe));
            const v = Z.makeValveAssembly(0.75, mats.acidPipe, mats.ledRed);
            v.position.set(x + 0.18, 1.6, -5.77);
            v.rotation.x = Math.PI / 2;
            acid.add(v);
            acid.add(xroll(0.055, 0.5, mats.steamPipe, x + 1.55, 1.55, -5.35, 16));
            acid.add(post(0.055, 4.4, mats.steamPipe, x + 1.78, 3.70, -5.35, 16));
            acid.add(box(0.56, 0.28, 0.02, Z.makeSignMaterial(['No.' + (i + 1) + ' 酸循環タンク'], '#e07b1f', '#1a1a1a', 0.56, 0.28), x, 1.55, -3.50));
        });
        const ax0 = L.TANK_X[0] - 1.9;
        const ax1 = L.TANK_X[2] + 1.9;
        acid.add(xroll(0.10, ax1 - ax0, mats.steamPipe, (ax0 + ax1) / 2, 5.90, -5.35, 22));
        // 防液堤
        [[(ax0 + ax1) / 2, -3.18, ax1 - ax0 + 0.2, 0.14], [(ax0 + ax1) / 2, -6.52, ax1 - ax0 + 0.2, 0.14], [ax0 - 0.1, -4.85, 0.14, 3.4], [ax1 + 0.1, -4.85, 0.14, 3.4]].forEach(function (b) {
            acid.add(box(b[2], 0.32, b[3], mats.concreteMat, b[0], 0.16, b[1]));
        });
        finish(root, acid, 'pltcm_acid_circulation');

        // ------------------------------------------------------------
        // 6. リンス水循環・熱風ドライヤー送風機
        // ------------------------------------------------------------
        const rin = new THREE.Group();
        const rx0 = L.RINSE_X;       // リンス槽の直下（駆動側）
        const rd = L.DRYER_X + 1.25; // 送風機
        rin.add(box(3.6, 1.35, 1.25, mats.frpTank, rx0, 0.80, -4.1));
        for (let i = 0; i <= 4; i++) rin.add(box(0.06, 1.44, 1.34, mats.galvSteel, rx0 - 1.8 + i * 0.9, 0.82, -4.1));
        rin.add(box(3.7, 0.12, 1.35, mats.concreteMat, rx0, 0.06, -4.1));
        for (let i = 0; i < 4; i++) {
            rin.add(post(0.17, 0.05, mats.galvSteel, rx0 - 1.35 + i * 0.9, 1.50, -4.1, 22));
            const p = Z.makePumpSet(0.62, mats, mats.waterPipe);
            p.rotation.y = Math.PI / 2;
            p.position.set(rx0 - 1.35 + i * 0.9, 0, -5.35);
            rin.add(p);
        }
        rin.add(xroll(0.06, 3.4, mats.waterPipe, rx0, 1.95, -5.0, 18));
        rin.add(Z.makePipeRun([[rx0 - 1.6, 1.95, -5.0], [rx0 - 1.6, 3.15, -5.0], [rx0 - 1.6, 3.15, -0.6], [rx0 - 0.8, 3.15, -0.6], [rx0 - 0.8, 3.88, -0.6]], 0.06, mats.waterPipe));
        // ドライヤー送風機＋蒸気ヒーター
        rin.add(box(1.3, 0.12, 1.2, mats.darkSteel, rd, 0.06, -4.2));
        rin.add(zroll(0.52, 0.46, mats.galvSteel, rd, 0.92, -4.1, 40), zroll(0.26, 0.06, mats.darkSteel, rd, 0.92, -3.84, 28));
        const bm = Z.makeCoolingMotor(0.19, 0.42, mats.motorBody, mats.darkSteel);
        bm.position.set(rd, 0.92, -4.62);
        rin.add(bm, box(0.36, 0.56, 0.34, mats.darkSteel, rd, 0.40, -4.62));
        rin.add(box(0.46, 1.7, 0.42, mats.steamPipe, rd + 0.32, 2.05, -4.1));
        rin.add(box(0.80, 0.62, 0.80, mats.safetyOrange, rd + 0.32, 3.05, -4.1));
        rin.add(Z.makePipeRun([[rd + 0.32, 3.3, -4.1], [rd + 0.32, 5.75, -4.1], [L.DRYER_X, 5.75, -4.1], [L.DRYER_X, 5.75, -0.02], [L.DRYER_X, 5.40, -0.02]], 0.20, mats.steamPipe));
        finish(root, rin, 'pltcm_rinse_dryer');

        // ------------------------------------------------------------
        // 7. 塩酸貯槽・廃酸回収設備
        // ------------------------------------------------------------
        const arp = new THREE.Group();
        [[-14.0, '新酸タンク'], [-11.0, '回収酸タンク'], [-8.0, '廃酸タンク']].forEach(function (t) {
            const tank = Z.makeVerticalTank(1.15, 4.4, mats.frpTank, mats);
            tank.position.set(t[0], 0, -9.6);
            arp.add(tank);
            arp.add(box(1.05, 0.42, 0.02, Z.makeSignMaterial([t[1], 'HCl'], '#ffffff', '#1f3a5a', 1.05, 0.42), t[0], 2.7, -8.40));
            const l = Z.makeLadder(4.5, mats.safetyYellow, true);
            l.rotation.y = Math.PI;
            l.position.set(t[0], 0, -10.92);
            arp.add(l);
            arp.add(Z.makePipeRun([[t[0] + 0.45, 4.75, -9.6], [t[0] + 0.45, 5.15, -9.6], [t[0] + 0.45, 5.15, -7.6]], 0.055, mats.acidPipe));
        });
        arp.add(xroll(0.07, 11.9, mats.acidPipe, -8.2, 5.15, -7.6, 18));
        arp.add(Z.makePipeRun([[-2.3, 5.15, -7.6], [-2.3, 2.95, -7.6], [-2.3, 2.95, -4.5]], 0.06, mats.acidPipe));
        [[-11.0, -8.0, 9.4, 0.16], [-11.0, -11.35, 9.4, 0.16], [-15.7, -9.67, 0.16, 3.5], [-6.3, -9.67, 0.16, 3.5]].forEach(function (b) {
            arp.add(box(b[2], 0.55, b[3], mats.concreteMat, b[0], 0.275, b[1]));
        });
        finish(root, arp, 'pltcm_acid_storage');

        // ------------------------------------------------------------
        // 8. 酸洗排ガススクラバー（充填塔・排風機・煙突）
        // ------------------------------------------------------------
        const scr = new THREE.Group();
        const sx = 8.44;            // 酸洗排気ダクトの落とし位置（排気ファン吐出の真下）
        const sz = -10.2;
        const tower = Z.makeVerticalTank(0.95, 6.2, mats.frpTank, mats);
        tower.position.set(sx, 0, sz);
        scr.add(tower);
        const sp = Z.makePumpSet(0.95, mats, mats.frpTank);
        sp.position.set(sx + 1.9, 0, sz + 0.9);
        scr.add(sp);
        scr.add(Z.makePipeRun([[sx + 2.2, 0.68, sz + 0.97], [sx + 2.2, 5.6, sz + 0.97], [sx + 0.75, 5.6, sz + 0.3]], 0.06, mats.waterPipe));
        scr.add(box(1.4, 0.14, 1.3, mats.darkSteel, sx + 3.2, 0.07, sz - 0.6));
        scr.add(zroll(0.58, 0.50, mats.frpTank, sx + 3.2, 1.02, sz - 0.5, 40));
        const sm = Z.makeCoolingMotor(0.22, 0.50, mats.motorBody, mats.darkSteel);
        sm.position.set(sx + 3.2, 1.02, sz - 1.1);
        scr.add(sm);
        scr.add(Z.makePipeRun([[sx + 0.9, 1.5, sz - 0.1], [sx + 2.0, 1.5, sz - 0.1], [sx + 3.2, 1.02, sz - 0.2]], 0.24, mats.exhaustDuct));
        scr.add(post(0.30, 11.4, mats.frpTank, sx + 3.55, 7.2, sz - 0.5, 28));
        [4.0, 7.5, 11.0].forEach(function (y) { scr.add(post(0.33, 0.07, mats.galvSteel, sx + 3.55, y, sz - 0.5, 28)); });
        finish(root, scr, 'pltcm_fume_scrubber');

        // ------------------------------------------------------------
        // 9. トリマースクラップコンベヤ＆回収バケット
        // ------------------------------------------------------------
        const sc = new THREE.Group();
        const cx = L.TRIMMER_X + 0.98;
        [-0.74, 0.74].forEach(function (z) {
            const ch = box(0.42, 1.55, 0.36, mats.galvSteel, cx, 2.70, z * 0.92);
            ch.rotation.x = z > 0 ? 0.10 : -0.10;
            sc.add(ch, box(0.52, 0.10, 0.46, mats.safetyYellow, cx, 3.44, z));
        });
        const conv = new THREE.Group();
        conv.position.set(cx, 1.55, -2.6);
        conv.rotation.x = 0.035;
        conv.add(box(0.62, 0.035, 7.4, mats.rubberBelt, 0, 0.10, 0), box(0.62, 0.035, 7.4, mats.rubberBelt, 0, -0.14, 0));
        [-0.36, 0.36].forEach(function (x) { conv.add(box(0.06, 0.34, 7.5, mats.frameTeal, x, 0.02, 0)); });
        [-3.7, 3.7].forEach(function (z) { conv.add(xroll(0.13, 0.66, mats.galvSteel, 0, -0.02, z, 24)); });
        for (let z = -3.3; z <= 3.3; z += 0.6) conv.add(xroll(0.04, 0.64, mats.galvSteel, 0, 0.055, z, 14));
        let seed = 97;
        function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
        for (let i = 0; i < 46; i++) {
            const s = box(0.05, 0.006, 0.16 + rnd() * 0.16, mats.scrapSteel, (rnd() - 0.5) * 0.46, 0.13 + rnd() * 0.05, -3.5 + rnd() * 6.9);
            s.rotation.set(rnd() * 0.5, rnd() * 3.1, rnd() * 0.6);
            conv.add(s);
        }
        sc.add(conv);
        [-1.9, -3.6, -5.6].forEach(function (z) {
            [-0.36, 0.36].forEach(function (x) { sc.add(box(0.09, 1.30, 0.09, mats.structureSteel, cx + x, 0.65, z)); });
        });
        const cm = Z.makeCoolingMotor(0.15, 0.34, mats.motorBody, mats.darkSteel);
        cm.rotation.y = Math.PI / 2;
        cm.position.set(cx + 0.66, 1.68, -6.28);
        sc.add(cm);
        // 回収バケット
        const bk = new THREE.Group();
        bk.position.set(cx, 0, -7.35);
        bk.add(box(1.9, 0.08, 1.5, mats.safetyOrange, 0, 0.12, 0));
        [[0, 0.72, 1.9, 0.06], [0, -0.72, 1.9, 0.06]].forEach(function (w) { bk.add(box(w[2], 1.0, w[3], mats.safetyOrange, w[0], 0.62, w[1])); });
        [-0.92, 0.92].forEach(function (x) { bk.add(box(0.06, 1.0, 1.5, mats.safetyOrange, x, 0.62, 0), box(0.10, 0.22, 0.30, mats.darkSteel, x * 1.06, 0.95, 0)); });
        for (let i = 0; i < 120; i++) {
            const r = rnd() * 0.75;
            const a = rnd() * Math.PI * 2;
            const s = box(0.05, 0.006, 0.18 + rnd() * 0.20, mats.scrapSteel, Math.cos(a) * r * 1.1, 0.88 + (0.75 - r) * 0.38 + rnd() * 0.06, Math.sin(a) * r * 0.82);
            s.rotation.set(rnd() * 1.2, rnd() * 3.1, rnd() * 1.2);
            bk.add(s);
        }
        bk.add(box(1.75, 0.70, 1.35, mats.scrapSteel, 0, 0.52, 0));
        sc.add(bk);
        finish(root, sc, 'pltcm_scrap_conveyor');

        // ------------------------------------------------------------
        // 10. 静電塗油機（TR巻取前）
        // ------------------------------------------------------------
        const oil = new THREE.Group();
        const ox = 78.72;            // デフロール〜カローゼル間、通板ガイド上方
        [-1.30, 1.30].forEach(function (z) { oil.add(box(0.16, 4.25, 0.16, mats.structureSteel, ox, 2.125, z), box(0.34, 0.04, 0.34, mats.darkSteel, ox, 0.02, z)); });
        oil.add(box(0.20, 0.20, 2.76, mats.structureSteel, ox, 4.28, 0));
        oil.add(box(0.46, 0.44, 1.62, mats.lineWhite, ox, 3.76, 0), box(0.30, 0.10, 1.50, mats.galvSteel, ox, 3.50, 0), box(0.012, 0.09, 1.36, mats.brass, ox, 3.41, 0));
        [-0.55, 0.55].forEach(function (z) { oil.add(post(0.03, 0.26, mats.galvSteel, ox, 4.08, z, 12)); });
        const hv = Z.makeControlBox(0.7, 1.35, 0.5, mats, mats.ledAmber);
        hv.position.set(ox - 0.2, 0, -3.3);
        oil.add(hv, post(0.24, 0.62, mats.safetyYellow, ox - 1.1, 0.34, -3.3, 28));
        oil.add(hose([[ox - 0.2, 1.4, -3.3], [ox, 2.9, -2.8], [ox, 4.4, -1.6], [ox, 4.0, -0.7]], 0.022, mats.cableJacket, 24));
        oil.add(hose([[ox - 1.1, 0.66, -3.3], [ox - 0.8, 2.6, -2.8], [ox - 0.25, 4.35, -1.6], [ox - 0.1, 4.0, -0.5]], 0.018, mats.airPipe, 24));
        finish(root, oil, 'pltcm_oiler');

        // ------------------------------------------------------------
        // 11. 自動結束機（出側WB上の門形アーチ）
        // ------------------------------------------------------------
        const band = new THREE.Group();
        const bx = L.EXIT_STATIONS[2];
        const bz = L.EXIT_WB_Z;
        [-1.32, 1.32].forEach(function (dz) {
            band.add(box(0.46, 2.55, 0.26, mats.frameBlue, bx, 1.275, bz + dz), box(0.70, 0.06, 0.42, mats.darkSteel, bx, 0.03, bz + dz));
        });
        band.add(box(0.50, 0.32, 2.94, mats.frameBlue, bx, 2.70, bz));
        const arch = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.05, 10, 40, Math.PI), mats.galvSteel);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(bx, 1.35, bz);
        band.add(arch);
        band.add(box(0.34, 0.24, 0.44, mats.safetyOrange, bx, 2.52, bz), box(0.16, 0.10, 0.20, mats.galvSteel, bx, 2.36, bz));
        const reel = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.07, 12, 36), mats.waterPipe);
        reel.position.set(bx + 0.05, 1.55, bz - 1.72);
        band.add(reel, zroll(0.05, 0.42, mats.galvSteel, bx + 0.05, 1.55, bz - 1.62, 14));
        const bc = Z.makeControlBox(0.55, 1.2, 0.35, mats, mats.ledGreen);
        bc.position.set(bx + 0.9, 0, bz - 1.75);
        band.add(bc);
        finish(root, band, 'pltcm_banding_machine');

        // ------------------------------------------------------------
        // 12. ラベリングロボット（多関節アーム）
        // ------------------------------------------------------------
        const rob = new THREE.Group();
        const rx = L.EXIT_STATIONS[2] + 1.35;
        const rz = L.EXIT_WB_Z + 1.80;
        rob.add(post(0.30, 0.10, mats.darkSteel, rx, 0.05, rz, 28), post(0.24, 0.42, mats.safetyOrange, rx, 0.31, rz, 28));
        rob.add(box(0.42, 0.40, 0.40, mats.safetyOrange, rx, 0.70, rz));
        rob.add(zroll(0.17, 0.46, mats.darkSteel, rx, 0.88, rz, 24));
        rob.add(tube([rx, 0.88, rz], [rx - 0.24, 1.75, rz - 0.10], 0.115, mats.safetyOrange, 20));
        rob.add(zroll(0.15, 0.38, mats.darkSteel, rx - 0.24, 1.75, rz - 0.10, 24));
        rob.add(tube([rx - 0.24, 1.75, rz - 0.10], [rx - 0.32, 1.55, rz - 0.78], 0.085, mats.safetyOrange, 20));
        rob.add(box(0.15, 0.15, 0.16, mats.darkSteel, rx - 0.32, 1.53, rz - 0.86), box(0.26, 0.20, 0.03, mats.lineWhite, rx - 0.32, 1.53, rz - 0.955));
        rob.add(hose([[rx + 0.15, 0.55, rz + 0.2], [rx + 0.1, 1.5, rz + 0.25], [rx - 0.2, 1.98, rz], [rx - 0.30, 1.72, rz - 0.6]], 0.022, mats.cableJacket, 24));
        const rc = Z.makeControlBox(0.8, 1.15, 0.45, mats, mats.ledGreen);
        rc.position.set(rx + 1.1, 0, rz + 0.45);
        rob.add(rc);
        finish(root, rob, 'pltcm_labeling_robot');
        return { weldHead: head };
    }

    global.ZRM.buildPltcmProcessDetails = buildPltcmProcessDetails;
})(window);
