/**
 * V7 CGL めっき・冷却塔ビルダー
 * スナウト → 亜鉛ポット（シンクロール・浴中サポートロール） → エアナイフ → 合金化炉（GA）／移動冷却器（GI）
 * → 上昇側冷却 → トップロール → 下降側冷却 → 付着量計 → 水冷槽 → エアドライヤー
 * 合金化炉は駆動側、移動冷却器は操作側へ退避し、片方だけがラインに入る（両方が重なる指令は作れない）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildCglCoating(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const between = Z.makeCylinderBetween;
        const clamp01 = Z.clamp01;
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const HT = L.HT;
        const SX = L.SINK_X;
        const XV = L.POT_X;
        const XD = L.COOL_X;
        const BY = L.BATH_Y;
        const reg = ctx.processRolls;
        const plate = mats.checkerPlate || mats.galvSteel;

        /** 図形をまとめて機器へ登録する */
        function done(g, f, id) {
            Z.compactGroup(f);
            g.add(f);
            Z.tagEquipment(g, id);
            root.add(g);
        }

        // ============================================================
        // 1. スナウト（炉出口から浴面下まで帯鋼を大気から遮断する）
        // ============================================================
        const tr = { x: L.TURN_X + L.HEARTH_R + HT, y: L.TURN_Y };
        const c = L.HEARTH_R + HT;
        const sl = Z.solveStripPath([P(tr.x - 1, tr.y + 0.2), RL(tr.x, tr.y, c, -1), RL(SX, L.SINK_Y, c, 1), P(XV, 1.5)]);
        let best = [sl[0], sl[1]];
        for (let i = 1; i < sl.length; i++) {
            if (Math.hypot(sl[i][0] - sl[i - 1][0], sl[i][1] - sl[i - 1][1]) > Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1])) best = [sl[i - 1], sl[i]];
        }
        const sd = Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]);
        const ux = (best[1][0] - best[0][0]) / sd;
        const uy = (best[1][1] - best[0][1]) / sd;
        const at = function (y) { const k = (y - best[0][1]) / uy; return [best[0][0] + ux * k, y]; };
        const wallX = L.TURN_X + c * 2 + 0.24;
        const s0 = at(best[0][1] + (wallX + 0.10 - best[0][0]) / ux * uy);
        const s1 = at(BY - 0.16);
        const slen = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]);
        const sn = new THREE.Group();
        const snf = new THREE.Group();
        const ang = Math.atan2(uy, ux);
        // ローカルX=進行方向、Y=板厚方向
        const duct = new THREE.Group();
        duct.position.set((s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2, 0);
        duct.rotation.z = ang;
        const top = new THREE.Group();
        [-1, 1].forEach(function (s) {
            top.add(box(slen, 0.06, 1.86, mats.furnaceShell, 0, s * 0.27, 0), box(slen, 0.50, 0.06, mats.furnaceShell, 0, 0, s * 0.90));
            for (let i = 1; i < 7; i++) top.add(box(0.07, 0.05, 1.98, mats.furnaceFrame, -slen / 2 + slen / 7 * i, s * 0.325, 0), box(0.07, 0.70, 0.05, mats.furnaceFrame, -slen / 2 + slen / 7 * i, 0, s * 0.955));
        });
        // 先端の昇降部・蛇腹・のぞき窓
        for (let i = 0; i < 6; i++) top.add(box(0.03, 0.74, 2.02, mats.hoseRubber, slen * 0.08 + i * 0.07, 0, 0));
        top.add(zroll(0.09, 0.10, mats.brass, -slen * 0.22, 0, 0.95, 20), zroll(0.065, 0.02, mats.glassPanel, -slen * 0.22, 0, 1.01, 18));
        [0.62, -0.62].forEach(function (z) { top.add(xroll(0.045, slen * 0.36, mats.safetyOrange, slen * 0.10, 0.40, z, 14), xroll(0.022, slen * 0.30, mats.workRoll, slen * 0.30, 0.40, z, 12)); });
        Z.compactGroup(top);
        duct.add(top);
        sn.add(duct);
        snf.add(box(0.26, 0.20, 2.30, mats.furnaceFrame, wallX + 0.16, 4.72, 0));
        [-1.05, 1.05].forEach(function (z) { snf.add(between([wallX + 0.16, 4.62, z], [wallX + 0.9, 3.9, z], 0.05, mats.furnaceFrame, 10)); });
        done(sn, snf, 'cgl_snout');

        // ============================================================
        // 2. 亜鉛ポット・浴中ロール
        // ============================================================
        const pg = new THREE.Group();
        const pf = new THREE.Group();
        const px0 = SX - 1.50;
        const px1 = SX + 1.80;
        const pcx = (px0 + px1) / 2;
        const pw = px1 - px0;
        const yb = -1.35;
        const RIM = 1.05;
        const shellMat = mats.frameTeal.clone();
        const wall = new THREE.Group();
        const ph = RIM - yb;
        [-1, 1].forEach(function (s) {
            wall.add(box(pw, ph, 0.18, shellMat, pcx, yb + ph / 2, s * 1.61), box(0.18, ph, 3.04, shellMat, s < 0 ? px0 + 0.09 : px1 - 0.09, yb + ph / 2, 0));
        });
        wall.add(box(pw, 0.20, 3.40, shellMat, pcx, yb - 0.10, 0));
        Z.compactGroup(wall);
        wall.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });
        // 浴（操作側から透視したときも中のロールが見えるよう、ハウジング透過の対象にする）
        const zincMat = mats.moltenZinc.clone();
        const bath = box(pw - 0.37, BY - yb - 0.02, 3.03, zincMat, pcx, (BY + yb) / 2, 0);
        ctx.housingMeshes.push(bath);
        pg.add(wall, bath);
        // 縁の補強・内張り・外周リブ・誘導加熱装置（溝形インダクター）
        [-1, 1].forEach(function (s) {
            pf.add(box(pw + 0.16, 0.10, 0.34, mats.darkSteel, pcx, RIM + 0.05, s * 1.60), box(0.34, 0.10, 2.90, mats.darkSteel, s < 0 ? px0 + 0.08 : px1 - 0.08, RIM + 0.05, 0));
            pf.add(box(pw - 0.40, 0.16, 0.05, mats.refractory, pcx, BY + 0.06, s * 1.50));
            for (let i = 0; i < 6; i++) pf.add(box(0.09, 1.0, 0.09, mats.darkSteel, px0 + 0.25 + (pw - 0.5) / 5 * i, 0.52, s * 1.74));
        });
        const ind = box(0.34, 0.70, 1.10, mats.frameBlue, px1 + 0.12, -0.78, 0);
        pf.add(ind, zroll(0.24, 1.0, mats.copper, px1 + 0.12, -0.78, 0, 26), box(0.24, 0.70, 1.10, mats.frameBlue, px0 - 0.10, -0.78, 0));
        // ドロス（浴面の酸化物）と酸化膜の筋
        [[-1.05, 0.95, 0.42, 0.30], [-0.98, -0.85, 0.50, 0.26], [1.18, 0.75, 0.55, 0.34], [1.30, -0.62, 0.40, 0.52], [1.02, -1.20, 0.60, 0.24]].forEach(function (d, i) {
            const m = post(0.5, 0.012, mats.zincDross, SX + d[0], BY + 0.004, d[1], 11);
            m.scale.set(d[2], 1, d[3]);
            m.rotation.y = i * 0.7;
            pf.add(m);
        });
        // 浴中機器の吊り腕（ポット縁の架台から吊る）
        const cr = { x: XV + 0.125 + HT, y: 0.36, r: 0.125 };
        const st = { x: XV - 0.125 - HT, y: 0.60, r: 0.125 };
        [-1, 1].forEach(function (s) {
            const z = s * 1.02;
            pf.add(box(2.10, 0.16, 0.14, mats.galvSteel, SX + 0.20, RIM + 0.30, s * 1.36), box(0.16, 0.22, 0.46, mats.galvSteel, SX - 0.80, RIM + 0.20, s * 1.50), box(0.16, 0.22, 0.46, mats.galvSteel, SX + 1.20, RIM + 0.20, s * 1.50));
            pf.add(Z.makePlate([[SX - 0.16, L.SINK_Y - 0.18], [SX + 0.10, L.SINK_Y - 0.18], [SX + 0.16, RIM + 0.36], [SX - 0.22, RIM + 0.36]], 0.09, mats.galvSteel, 0, 0, z));
            pf.add(zroll(0.15, 0.12, mats.darkSteel, SX, L.SINK_Y, z, 24), box(0.30, 0.14, 0.40, mats.galvSteel, SX, RIM + 0.30, s * 1.18));
            pf.add(box(0.11, RIM + 0.36 - cr.y, 0.07, mats.galvSteel, cr.x + 0.06, (RIM + 0.36 + cr.y) / 2, z), box(0.11, RIM + 0.36 - st.y, 0.07, mats.galvSteel, st.x - 0.08, (RIM + 0.36 + st.y) / 2, z));
            pf.add(zroll(0.075, 0.10, mats.darkSteel, cr.x, cr.y, z, 18), zroll(0.075, 0.10, mats.darkSteel, st.x, st.y, z, 18));
            pf.add(box(0.66, 0.12, 0.40, mats.galvSteel, XV, RIM + 0.30, s * 1.18));
            // 押込み量調整のねじジャッキ
            pf.add(xroll(0.05, 0.34, mats.brass, cr.x + 0.42, RIM + 0.40, s * 1.10, 14), zroll(0.10, 0.03, mats.safetyYellow, cr.x + 0.60, RIM + 0.40, s * 1.10, 18));
        });
        [{ x: SX, y: L.SINK_Y, r: L.HEARTH_R, inv: true, m: mats.hearthRoll }, { x: cr.x, y: cr.y, r: cr.r, inv: true, m: mats.hearthRoll }, { x: st.x, y: st.y, r: st.r, inv: false, m: mats.hearthRoll }].forEach(function (r) {
            const m = zroll(r.r, 1.66, r.m, r.x, r.y, 0, r.r > 0.2 ? 40 : 26);
            // シンクロールのガス抜き溝
            if (r.r > 0.2) for (let i = -5; i <= 5; i++) m.add(zroll(r.r + 0.003, 0.02, mats.darkSteel, 0, 0, i * 0.14, 36));
            Z.addRollRotationMark(m, r.r * 0.9, 0.84, mats.safetyOrange);
            pg.add(m);
            reg.push({ mesh: m, radius: r.r, inverted: r.inv });
        });
        done(pg, pf, 'cgl_zinc_pot');
        Z.addContactShadow(root, mats, pcx, 0, 0, pw + 1.4, 5.2);

        // 亜鉛インゴット投入装置・ドロス除去ロボット・温度計
        const ig = new THREE.Group();
        const ibx = px1 + 0.50;
        for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) ig.add(box(0.30, 0.16, 0.86, mats.zincIngot, ibx + 0.55 + i * 0.34 + k * 1.3, 0.24 + j * 0.19, -3.2));
        [0, 1].forEach(function (k) { ig.add(box(0.95, 0.12, 1.10, mats.darkSteel, ibx + 0.72 + k * 1.3, 0.06, -3.2)); });
        ig.add(box(0.18, 2.04, 0.18, mats.safetyYellow, ibx + 0.15, 1.02, -2.55), box(2.4, 0.18, 0.16, mats.safetyYellow, ibx - 0.55, 2.10, -2.55), box(0.42, 0.05, 0.42, mats.darkSteel, ibx + 0.15, 0.03, -2.55));
        ig.add(box(0.34, 0.20, 0.30, mats.safetyOrange, ibx - 1.05, 1.93, -2.55), box(0.30, 0.86, 0.16, mats.zincIngot, ibx - 1.05, 1.36, -2.55), box(0.40, 0.08, 0.22, mats.safetyYellow, ibx - 1.05, 1.80, -2.55));
        Z.finishDetail(root, ig, 'cgl_ingot_charger');

        const rb = new THREE.Group();
        const rbx = px1 + 0.12;
        const rbz = 2.75;
        rb.add(box(0.90, 0.10, 0.90, mats.darkSteel, rbx, 0.05, rbz), post(0.28, 0.55, mats.safetyYellow, rbx, 0.38, rbz, 30), post(0.24, 0.30, mats.darkSteel, rbx, 0.80, rbz, 28), box(0.36, 0.34, 0.42, mats.safetyYellow, rbx, 1.10, rbz));
        rb.add(between([rbx, 1.15, rbz], [rbx + 0.1, 2.05, rbz + 0.18], 0.13, mats.safetyYellow, 20), zroll(0.17, 0.36, mats.darkSteel, rbx + 0.1, 2.05, rbz + 0.18, 24));
        rb.add(between([rbx + 0.1, 2.05, rbz + 0.18], [rbx + 0.05, 2.02, rbz - 0.72], 0.10, mats.safetyYellow, 18), post(0.12, 0.20, mats.darkSteel, rbx + 0.05, 1.96, rbz - 0.76, 20));
        rb.add(between([rbx + 0.05, 1.9, rbz - 0.76], [rbx - 0.05, 1.18, rbz - 1.25], 0.035, mats.galvSteel, 12), box(0.42, 0.22, 0.03, mats.galvSteel, rbx - 0.05, 1.12, rbz - 1.28));
        const rc = Z.makeControlBox(0.6, 1.4, 0.4, mats, mats.ledGreen);
        rc.position.set(rbx + 1.3, 0, rbz + 0.6);
        rb.add(rc);
        Z.finishDetail(root, rb, 'cgl_dross_robot');

        // ============================================================
        // 3. エアナイフ
        // ============================================================
        const kg = new THREE.Group();
        const kf = new THREE.Group();
        const KY = L.KNIFE_Y;
        [-1, 1].forEach(function (s) {
            // 分割ヘッダー＋先細りリップ
            const hx = XV + s * 0.33;
            kf.add(zroll(0.115, 1.90, mats.galvSteel, hx, KY + 0.10, 0, 28));
            kf.add(Z.makePlate(s > 0 ? [[0.018, -0.012], [0.05, -0.035], [0.30, 0.02], [0.33, 0.16], [0.22, 0.15], [0.05, 0.028], [0.018, 0.010]] : [[-0.018, -0.012], [-0.018, 0.010], [-0.05, 0.028], [-0.22, 0.15], [-0.33, 0.16], [-0.30, 0.02], [-0.05, -0.035]], 1.72, mats.chromeRoll, XV, KY, 0));
            for (let i = -5; i <= 5; i++) kf.add(post(0.012, 0.03, mats.darkSteel, XV + s * 0.20, KY + 0.115, i * 0.15, 8));
            [-1, 1].forEach(function (q) {
                kf.add(box(0.26, 0.30, 0.10, mats.frameBlue, hx, KY + 0.10, q * 1.00), xroll(0.045, 0.40, mats.safetyOrange, hx + s * 0.32, KY + 0.10, q * 1.12, 16));
                // 送風ホース
                kf.add(Z.makeHose([[hx, KY + 0.10, q * 1.06], [hx + s * 0.05, KY + 0.12, q * 1.45], [hx + s * 0.50, KY + 0.55, q * 1.85], [hx + s * 0.62, KY + 0.86, q * 2.02]], 0.075, mats.exhaustDuct, 22));
            });
        });
        // 昇降台車（四隅のねじジャッキ柱）と端部の遮蔽板
        [-1, 1].forEach(function (q) {
            kf.add(box(2.10, 0.18, 0.18, mats.frameBlue, XV, KY + 0.10, q * 1.32));
            [-1, 1].forEach(function (s) {
                kf.add(box(0.20, 2.22, 0.20, mats.frameBlue, XV + s * 1.05, 1.13, q * 2.14), box(0.40, 0.05, 0.40, mats.darkSteel, XV + s * 1.05, 0.025, q * 2.14), box(0.18, 0.16, 0.92, mats.frameBlue, XV + s * 1.05, KY + 0.10, q * 1.76), post(0.04, 1.2, mats.galvSteel, XV + s * 1.05, 1.62, q * 1.98, 12));
            });
            kf.add(box(0.05, 0.22, 0.05, mats.galvSteel, XV, KY + 0.02, q * 0.665), box(0.10, 0.04, 0.42, mats.galvSteel, XV, KY + 0.17, q * 0.86));
            kf.add(xroll(0.13, 1.60, mats.exhaustDuct, XV, KY + 0.92, q * 2.04, 22));
        });
        // 送風機（駆動側）
        kf.add(Z.makePipeRun([[XV + 0.70, KY + 0.92, -2.04], [XV + 0.70, KY + 0.92, -3.0], [XV + 0.70, 1.95, -3.0], [XV + 2.1, 1.95, -3.0], [XV + 2.1, 1.95, -5.6], [XV + 2.1, 1.45, -5.6]], 0.14, mats.exhaustDuct));
        kf.add(zroll(0.55, 0.42, mats.frameTeal, XV + 2.1, 0.92, -5.75, 34), box(0.36, 0.5, 0.36, mats.frameTeal, XV + 2.1, 1.40, -5.75), box(1.3, 0.14, 1.9, mats.darkSteel, XV + 2.1, 0.07, -6.1), box(0.8, 0.32, 0.4, mats.darkSteel, XV + 2.1, 0.28, -5.75));
        const km = Z.makeCoolingMotor(0.26, 0.60, mats.motorBody, mats.darkSteel);
        km.position.set(XV + 2.1, 0.92, -6.55);
        kf.add(km, box(0.44, 0.56, 0.5, mats.darkSteel, XV + 2.1, 0.40, -6.55));
        const jets = [-1, 1].map(function (s) {
            const j = box(0.012, 0.34, 1.28, mats.airJet, XV + s * 0.05, KY - 0.17, 0);
            j.rotation.z = -s * 0.10;
            j.userData.noShadow = j.userData.noPick = true;
            kg.add(j);
            return j;
        });
        done(kg, kf, 'cgl_air_knife');

        // ============================================================
        // 4. 冷却塔の鉄骨・歩廊
        // ============================================================
        const TW = new THREE.Group();
        const cols = [[XV - 1.75, 2.30], [XV + 1.85, 2.30], [XD - 1.45, 2.0], [XD + 1.55, 2.0]];
        const TH = 18.35;
        cols.forEach(function (k) {
            [-1, 1].forEach(function (s) {
                const b = Z.makeIBeam(TH, 0.34, 0.30, 0.032, 0.022, mats.frameBlue, 'y');
                b.position.set(k[0], TH / 2, s * k[1]);
                TW.add(b, box(0.62, 0.05, 0.62, mats.darkSteel, k[0], 0.025, s * k[1]));
            });
        });
        const LV = [2.52, 8.75, 12.2, 15.4, TH - 0.12];
        LV.forEach(function (y, li) {
            [[cols[0], cols[1]], [cols[2], cols[3]]].forEach(function (pr) {
                // ポット側の最下段は、合金化炉の走行とエアナイフの見通しのため梁を入れない
                [-1, 1].forEach(function (s) { if (li || pr[0][0] > XV + 2) TW.add(box(pr[1][0] - pr[0][0], 0.24, 0.18, mats.frameBlue, (pr[0][0] + pr[1][0]) / 2, y, s * pr[0][1])); });
                pr.forEach(function (k) { if (li || k[0] > 40 || k[0] > XV) TW.add(box(0.18, 0.24, k[1] * 2, mats.frameBlue, k[0], y, 0)); });
            });
            if (y > 12) [-1, 1].forEach(function (s) { TW.add(box(cols[2][0] - cols[1][0], 0.24, 0.18, mats.frameBlue, (cols[2][0] + cols[1][0]) / 2, y, s * 2.1)); });
        });
        // 筋交い（駆動側）
        [[0, 1], [2, 3]].forEach(function (pr) {
            for (let i = 0; i < 3; i++) TW.add(between([cols[pr[i % 2]][0], LV[i + 1] + 0.1, -cols[pr[0]][1]], [cols[pr[(i + 1) % 2]][0], LV[i + 2] - 0.1, -cols[pr[0]][1]], 0.05, mats.frameBlue, 10));
        });
        // 各階の歩廊（駆動側）と塔頂の歩廊、昇降はしご
        [8.87, 12.32, 15.52].forEach(function (y) {
            const xa = cols[0][0] - 0.2;
            const xb = y > 12 ? cols[3][0] + 0.2 : cols[1][0] + 0.2;
            TW.add(box(xb - xa, 0.05, 1.10, plate, (xa + xb) / 2, y, -2.95), Z.makeHandrail([xa, y, -3.46], [xb, y, -3.46], 1.05, mats.safetyYellow));
            for (let x = xa + 0.4; x < xb; x += 2.2) TW.add(box(0.10, 0.14, 1.10, mats.frameBlue, x, y - 0.10, -2.95));
        });
        [-1, 1].forEach(function (s) {
            TW.add(box(cols[3][0] - cols[0][0] + 0.4, 0.05, 0.90, plate, (cols[0][0] + cols[3][0]) / 2, TH + 0.03, s * 1.90), Z.makeHandrail([cols[0][0] - 0.1, TH + 0.05, s * 2.32], [cols[3][0] + 0.1, TH + 0.05, s * 2.32], 1.05, mats.safetyYellow));
        });
        const ld = Z.makeLadder(TH, mats.safetyYellow, true);
        ld.position.set(cols[1][0] + 0.75, 0, -2.75);
        TW.add(ld);
        // 合金化炉・移動冷却器の走行架台（ライン両側へ張り出す）
        const RAILY = L.GA_Y0 - 0.12;
        [-1, 1].forEach(function (s) {
            [-0.95, 0.95].forEach(function (dx) {
                TW.add(box(0.16, 0.22, 3.75, mats.frameTeal, XV + dx, RAILY - 0.17, s * 4.05), box(0.07, 0.06, 3.70, mats.galvSteel, XV + dx, RAILY - 0.03, s * 4.05));
                [3.55, 5.75].forEach(function (z) { TW.add(box(0.18, RAILY - 0.28, 0.18, mats.frameTeal, XV + dx, (RAILY - 0.28) / 2, s * z), box(0.40, 0.04, 0.40, mats.darkSteel, XV + dx, 0.02, s * z)); });
            });
            [3.55, 5.75].forEach(function (z) { TW.add(box(2.05, 0.16, 0.16, mats.frameTeal, XV, RAILY - 0.20, s * z)); });
            [-0.95, 0.95].forEach(function (dx) { TW.add(box(0.16, 0.22, 4.40, mats.frameTeal, XV + dx, RAILY - 0.17, 0), box(0.07, 0.06, 4.40, mats.galvSteel, XV + dx, RAILY - 0.03, 0)); });
        });
        Z.finishDetail(root, TW, 'cgl_cooling_tower');

        // ============================================================
        // 5. 合金化炉（誘導加熱部＋保熱部）
        // ============================================================
        const GY0 = L.GA_Y0;
        const GY1 = L.GA_Y1;
        function railCar(f, w) {
            [-0.95, 0.95].forEach(function (dx) {
                f.add(box(0.16, 0.18, 2.10, mats.safetyYellow, dx, GY0 + 0.10, 0));
                [-0.8, 0.8].forEach(function (z) { f.add(xroll(0.09, 0.09, mats.darkSteel, dx, GY0 - 0.03, z, 22)); });
            });
            [-0.98, 0.98].forEach(function (z) { if (z * w > 0) f.add(box(2.05, 0.18, 0.16, mats.safetyYellow, 0, GY0 + 0.10, z)); });
        }
        const ga = new THREE.Group();
        const gf = new THREE.Group();
        ga.position.set(XV, 0, 0);
        railCar(gf, -1);
        const IH0 = GY0 + 0.25;
        const IH1 = IH0 + 1.25;
        // 誘導加熱コイル（帯鋼を囲む水冷銅コイル。操作側はゲート導体で閉じる）
        [-1, 1].forEach(function (s) {
            gf.add(box(0.12, 1.25, 1.90, mats.lineWhite, s * 0.24, (IH0 + IH1) / 2, 0), box(0.16, 1.35, 2.02, mats.frameBlue, s * 0.46, (IH0 + IH1) / 2, 0));
            for (let i = 0; i < 6; i++) gf.add(box(0.05, 0.11, 1.90, mats.copper, s * 0.335, IH0 + 0.12 + i * 0.20, 0));
        });
        for (let i = 0; i < 6; i++) gf.add(box(0.72, 0.11, 0.05, mats.copper, 0, IH0 + 0.12 + i * 0.20, -0.96));
        gf.add(box(1.10, 1.35, 0.14, mats.frameBlue, 0, (IH0 + IH1) / 2, -1.08), box(0.9, 1.1, 0.55, mats.panelPaint, 0, (IH0 + IH1) / 2, -1.42));
        // 保熱部（断熱箱＋電熱）
        const HY0 = IH1 + 0.18;
        [-1, 1].forEach(function (s) {
            gf.add(box(0.20, GY1 - HY0, 1.96, mats.furnaceShell, s * 0.36, (HY0 + GY1) / 2, 0), box(0.04, GY1 - HY0 - 0.1, 1.80, mats.refractoryHot, s * 0.24, (HY0 + GY1) / 2, 0));
            for (let y = HY0 + 0.4; y < GY1; y += 0.85) gf.add(box(0.07, 0.10, 2.02, mats.furnaceFrame, s * 0.50, y, 0));
        });
        gf.add(box(0.92, GY1 - HY0, 0.14, mats.furnaceShell, 0, (HY0 + GY1) / 2, -1.05), box(0.9, 0.12, 0.24, mats.furnaceFrame, 0, GY1 + 0.06, -1.02));
        for (let k = 0; k < 3; k++) gf.add(box(0.44, 0.30, 0.26, mats.panelPaint, 0, HY0 + 0.7 + k * 1.3, -1.25));
        gf.add(box(1.0, 0.26, 0.02, Z.makeSignMaterial(['合金化炉'], '#c9302c', '#ffffff', 1.0, 0.26), 0, GY1 + 0.16, 0.98)); // 上面は帯鋼が抜けるよう左右の板だけにする
        [-1, 1].forEach(function (s) { gf.add(box(0.30, 0.05, 1.96, mats.furnaceFrame, s * 0.33, GY1 + 0.06, 0)); });
        [-0.45, 0.45].forEach(function (dx) { gf.add(box(0.05, 0.22, 0.05, mats.furnaceFrame, dx, GY1 + 0.17, 0.95)); });
        Z.compactGroup(gf);
        ga.add(gf);
        // 操作側ゲート（観音開き。開くと帯鋼の外側へ逃げる）
        const gates = [-1, 1].map(function (s) {
            const d = new THREE.Group();
            d.position.set(s * 0.50, 0, 1.03);
            const e = new THREE.Group();
            e.add(box(0.49, IH1 - IH0 + 0.10, 0.10, mats.frameBlue, -s * 0.25, (IH0 + IH1) / 2, 0), box(0.49, GY1 - HY0, 0.12, mats.furnaceShell, -s * 0.25, (HY0 + GY1) / 2, 0));
            for (let i = 0; i < 6; i++) e.add(box(0.36, 0.11, 0.05, mats.copper, -s * 0.18, IH0 + 0.12 + i * 0.20, -0.08));
            [HY0 + 0.5, (HY0 + GY1) / 2, GY1 - 0.5].forEach(function (y) { e.add(box(0.40, 0.09, 0.05, mats.furnaceFrame, -s * 0.25, y, 0.08), box(0.05, 0.16, 0.06, mats.darkSteel, -s * 0.42, y - 0.2, 0.09)); });
            Z.compactGroup(e);
            d.add(e);
            ga.add(d);
            return { g: d, s: s };
        });
        Z.tagEquipment(ga, 'cgl_ga_furnace');
        root.add(ga);

        // 移動冷却器（GI時にラインへ入る）
        const mc = new THREE.Group();
        const mf = new THREE.Group();
        mc.position.set(XV, 0, 0);
        railCar(mf, 1);
        [-1, 1].forEach(function (s) {
            mf.add(box(0.36, GY1 - GY0 - 0.5, 1.80, mats.galvSteel, s * 0.46, (GY0 + GY1) / 2 + 0.15, 0));
            for (let y = GY0 + 0.6; y < GY1 - 0.1; y += 0.24) mf.add(box(0.08, 0.05, 1.66, mats.frameBlue, s * 0.25, y, 0));
            for (let y = GY0 + 1.0; y < GY1; y += 1.4) mf.add(box(0.40, 0.08, 1.88, mats.frameTeal, s * 0.46, y, 0));
        });
        mf.add(xroll(0.20, 1.30, mats.exhaustDuct, 0, GY0 + 1.2, 1.12, 24), xroll(0.20, 1.30, mats.exhaustDuct, 0, GY0 + 3.8, 1.12, 24), box(0.24, GY1 - GY0 - 0.6, 0.20, mats.exhaustDuct, 0, (GY0 + GY1) / 2 + 0.1, 1.20));
        mf.add(box(1.3, 0.26, 0.02, Z.makeSignMaterial(['移動冷却器'], '#1f3a5a', '#ffffff', 1.3, 0.26), 0, GY1 - 0.35, 1.32), box(1.3, 0.28, 0.06, mats.frameTeal, 0, GY1 - 0.35, 1.27));
        Z.compactGroup(mf);
        mc.add(mf);
        Z.tagEquipment(mc, 'cgl_mobile_cooler');
        root.add(mc);

        // ============================================================
        // 6. 合金化後の冷却・トップロール
        // ============================================================
        /** 帯鋼両面の冷却箱（ノズル・枝ダクト・ファン） */
        function cooler(id, x, y0, y1, fanZ) {
            const g = new THREE.Group();
            const f = new THREE.Group();
            const h = y1 - y0;
            [-1, 1].forEach(function (s) {
                f.add(box(0.34, h, 1.74, mats.galvSteel, x + s * 0.42, (y0 + y1) / 2, 0));
                for (let y = y0 + 0.16; y < y1 - 0.05; y += 0.26) f.add(box(0.07, 0.05, 1.62, mats.frameBlue, x + s * 0.225, y, 0));
                [y0 + 0.1, y1 - 0.1].forEach(function (y) { f.add(box(0.40, 0.08, 1.84, mats.frameTeal, x + s * 0.42, y, 0)); });
                f.add(box(0.40, 0.42, 0.30, mats.exhaustDuct, x + s * 0.42, (y0 + y1) / 2, -1.02));
                [-0.8, 0.8].forEach(function (z) { f.add(box(0.95, 0.10, 0.10, mats.frameTeal, x + s * 1.05, y0 + 0.25, z)); });
            });
            f.add(xroll(0.22, 1.35, mats.exhaustDuct, x, (y0 + y1) / 2, -1.26, 24), Z.makePipeRun([[x, (y0 + y1) / 2, -1.26], [x, (y0 + y1) / 2, fanZ + 0.2]], 0.22, mats.exhaustDuct));
            f.add(zroll(0.46, 0.36, mats.frameTeal, x, (y0 + y1) / 2, fanZ, 32), box(0.34, 0.5, 0.30, mats.frameTeal, x + 0.3, (y0 + y1) / 2 + 0.34, fanZ));
            const m = Z.makeCoolingMotor(0.19, 0.42, mats.motorBody, mats.darkSteel);
            m.position.set(x, (y0 + y1) / 2, fanZ - 0.50);
            f.add(m, box(0.9, 0.10, 1.3, mats.darkSteel, x, (y0 + y1) / 2 - 0.52, fanZ - 0.25), box(0.12, 0.12, Math.abs(fanZ) - 1.9, mats.frameBlue, x - 0.4, (y0 + y1) / 2 - 0.60, (fanZ - 2.2) / 2 - 0.1));
            done(g, f, id);
        }
        cooler('cgl_after_cooler', XV, 9.15, 11.75, -3.0);
        cooler('cgl_after_cooler', XV, 12.55, 15.10, -3.0);
        cooler('cgl_down_cooler', XD, 12.55, 15.10, -3.0);
        cooler('cgl_down_cooler', XD, 8.90, 11.75, -3.0);
        cooler('cgl_down_cooler', XD, 5.40, 8.20, -3.0);

        const tg = new THREE.Group();
        const tf = new THREE.Group();
        const TR = L.TOP_R;
        const TY = L.TOWER_TOP_Y;
        const tops = [XV + TR + HT, XD - TR - HT];
        tops.forEach(function (x) {
            const m = Z.addLineRoll(tg, tf, mats, x, TY, TR, { len: 1.56, bearingZ: 1.02 });
            reg.push({ mesh: m, radius: TR });
            const mt = Z.makeCoolingMotor(0.20, 0.46, mats.motorBody, mats.darkSteel);
            mt.position.set(x, TY, -1.92);
            tf.add(mt, box(0.42, 0.46, 0.30, mats.frameBlue, x, TY, -1.42), box(0.70, 0.12, 1.20, mats.frameBlue, x, TY - 0.32, -1.70));
            [-1.02, 1.02].forEach(function (z) { tf.add(box(0.60, 0.80, 0.22, mats.frameBlue, x, TY - 0.60, z), box(0.80, 0.10, 0.36, mats.darkSteel, x, TY - 1.02, z)); });
            [-1, 1].forEach(function (s) { tf.add(box(2.2, 0.22, 0.20, mats.frameBlue, x, TY - 1.16, s * 1.02), box(0.2, 0.22, 1.2, mats.frameBlue, x - 0.9, TY - 1.16, s * 1.6), box(0.2, 0.22, 1.2, mats.frameBlue, x + 0.9, TY - 1.16, s * 1.6)); });
        });
        done(tg, tf, 'cgl_top_roll');

        // ============================================================
        // 7. 付着量計・水冷槽・エアドライヤー
        // ============================================================
        const wg = new THREE.Group();
        const wf = new THREE.Group();
        const GY = 3.7;
        [-1, 1].forEach(function (s) { wf.add(box(0.14, 0.16, 3.0, mats.frameTeal, XD + s * 0.52, GY, -0.25)); });
        [-1.72, 1.20].forEach(function (z) { wf.add(box(1.20, 0.18, 0.14, mats.frameTeal, XD, GY, z), box(0.14, GY, 0.14, mats.frameTeal, XD - 0.60, GY / 2, z), box(0.14, GY - 0.95, 0.14, mats.frameTeal, XD + 0.60, (GY + 0.95) / 2, z)); });
        const head = new THREE.Group();
        const hf = new THREE.Group();
        [-1, 1].forEach(function (s) { hf.add(box(0.30, 0.42, 0.40, mats.safetyYellow, XD + s * 0.34, GY + 0.04, 0), box(0.03, 0.14, 0.14, mats.brass, XD + s * 0.18, GY + 0.04, 0)); });
        hf.add(box(0.12, 0.05, 0.12, mats.ledRed, XD + 0.34, GY + 0.28, 0));
        Z.compactGroup(hf);
        head.add(hf);
        wg.add(head);
        done(wg, wf, 'cgl_coating_gauge');

        const qg = new THREE.Group();
        const qf = new THREE.Group();
        const QX = XD + L.QUENCH_R + HT;
        const XU = XD + (L.QUENCH_R + HT) * 2;
        const qx0 = XD - 0.48;
        const qx1 = XU + 0.48;
        const qcx = (qx0 + qx1) / 2;
        const qt = 0.85;
        const qb = -1.22;
        const qWall = new THREE.Group();
        const qMat = mats.frpTank.clone();
        [-1, 1].forEach(function (s) { qWall.add(box(qx1 - qx0, qt - qb, 0.09, qMat, qcx, (qt + qb) / 2, s * 1.08), box(0.09, qt - qb, 2.07, qMat, s < 0 ? qx0 + 0.045 : qx1 - 0.045, (qt + qb) / 2, 0)); });
        qWall.add(box(qx1 - qx0, 0.09, 2.2, qMat, qcx, qb, 0));
        Z.compactGroup(qWall);
        qWall.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });
        qf.add(box(qx1 - qx0 + 0.10, 0.08, 0.16, mats.industrialGreenSteel, qcx, qt + 0.02, 1.08), box(qx1 - qx0 + 0.10, 0.08, 0.16, mats.industrialGreenSteel, qcx, qt + 0.02, -1.08));
        const qs = Z.addLineRoll(qg, qf, mats, QX, L.QUENCH_Y, L.QUENCH_R, { len: 1.50, mat: mats.rubberBelt, bearingZ: 0.88 });
        reg.push({ mesh: qs, radius: L.QUENCH_R, inverted: true });
        [-0.88, 0.88].forEach(function (z) { qf.add(box(0.16, qt - L.QUENCH_Y - 0.15, 0.10, mats.galvSteel, QX, (qt + L.QUENCH_Y + 0.15) / 2, z), box(0.20, 0.12, 0.40, mats.galvSteel, QX, qt - 0.02, z * 1.12)); });
        // 出側の絞りロール
        [[-0.137, false], [0.137, true]].forEach(function (r) {
            const m = zroll(0.13, 1.46, mats.rubberBelt, XU + r[0], 0.98, 0, 26);
            qg.add(m);
            reg.push({ mesh: m, radius: 0.13, inverted: r[1] });
        });
        [-0.86, 0.86].forEach(function (z) { qf.add(box(0.62, 0.18, 0.12, mats.frameBlue, XU, 0.98, z)); });
        const water = box(qx1 - qx0 - 0.18, 0.45 - qb - 0.06, 2.05, mats.liquidWater, qcx, (0.45 + qb) / 2, 0);
        water.userData.noShadow = true;
        qg.add(qWall, water);
        // 循環冷却ポンプ・配管
        const pump = Z.makePumpSet(0.9, mats, mats.frameBlue);
        pump.position.set(qcx, 0, -2.6);
        qf.add(pump, Z.makePipeRun([[qcx - 0.3, 0.5, -2.4], [qcx - 0.3, 0.5, -1.14]], 0.07, mats.waterPipe));
        done(qg, qf, 'cgl_quench');

        const corners = Z.createCornerSet(root, mats, reg, 'cgl_coat_corners');
        const up = corners.add('ur', XU, L.PASS_Y, 0);
        corners.finish();
        const ag = new THREE.Group();
        const af = new THREE.Group();
        const AX = L.AIR_DRYER_X;
        [-1, 1].forEach(function (s) {
            af.add(box(1.10, 0.34, 1.70, mats.galvSteel, AX, L.PASS_Y + s * 0.31, 0), box(1.16, 0.05, 1.76, mats.frameTeal, AX, L.PASS_Y + s * 0.50, 0));
            for (let i = -2; i <= 2; i++) af.add(box(0.05, 0.06, 1.56, mats.frameBlue, AX + i * 0.22, L.PASS_Y + s * 0.125, 0));
        });
        [-0.48, 0.48].forEach(function (dx) { [-0.94, 0.94].forEach(function (z) { af.add(box(0.12, L.PASS_Y + 0.55, 0.12, mats.frameTeal, AX + dx, (L.PASS_Y + 0.55) / 2, z), box(0.28, 0.04, 0.28, mats.darkSteel, AX + dx, 0.02, z)); }); });
        af.add(Z.makePipeRun([[AX, L.PASS_Y + 0.50, -0.5], [AX, 2.75, -0.5], [AX, 2.75, -2.6], [AX, 1.2, -2.6]], 0.15, mats.exhaustDuct), zroll(0.42, 0.34, mats.frameTeal, AX, 0.78, -2.6, 30), box(0.8, 0.36, 0.8, mats.darkSteel, AX, 0.18, -2.75));
        const am = Z.makeCoolingMotor(0.18, 0.40, mats.motorBody, mats.darkSteel);
        am.position.set(AX, 0.78, -3.15);
        af.add(am);
        done(ag, af, 'cgl_air_dryer');

        // ============================================================
        // 8. めっき後の帯鋼（製品により外観が変わる区間）
        // ============================================================
        // 浴上〜合金化炉出口：GIでもGAでもこの区間は溶融亜鉛の光沢を持つ
        const wet = Z.createStrip(mats, 24);
        wet.mesh.name = 'cgl_strip_wet';
        wet.mesh.material = mats.stripZinc.clone();
        wet.setPoints([[XV, 0.5], [XV, 1.6], [XV, 2.8], [XV, 3.4], [XV, 4.0]]);
        // 合金化炉内：GA時は下から上へ光沢が消える
        const inGa = Z.createStrip(mats, 12);
        inGa.mesh.name = 'cgl_strip_ga_zone';
        inGa.mesh.material = ctx.coatMats.zone;
        inGa.setPoints([[XV, 4.0], [XV, 5.4], [XV, 6.8], [XV, 8.4]]);
        const tower = Z.createStrip(mats, 200);
        tower.mesh.name = 'cgl_strip_tower';
        tower.mesh.material = ctx.coatMats.strip;
        tower.setPoints(Z.solveStripPath([P(XV, 8.4), RL(tops[0], TY, TR + HT, -1), RL(tops[1], TY, TR + HT, -1), RL(QX, L.QUENCH_Y, L.QUENCH_R + HT, 1), up, P(L.BRIDLES.b4 - 0.95, L.PASS_Y)]));
        [wet, inGa, tower].forEach(function (s) { root.add(s.mesh); ctx.mainStrips.push(s); });

        // ============================================================
        // 9. 合金化炉と移動冷却器の入替え
        // ============================================================
        const seg = Z.sequenceKit ? Z.sequenceKit.seg : function (t, a, b) { return clamp01((t - a) / (b - a)); };
        const ease = function (v) { return v * v * (3 - 2 * v); };
        const pose = { p: -1, furnaceZ: 0, coolerZ: 0, gate: 0 };
        /** p: 0=GI（移動冷却器がライン内） / 1=GA（合金化炉がライン内）。必ず一方が退避してから他方が入る */
        function setProduct(p) {
            const n = Number(p);
            const v = isFinite(n) ? clamp01(n) : 0;
            if (Math.abs(v - pose.p) < 1e-5) return pose;
            pose.p = v;
            pose.coolerZ = L.GA_STROKE * ease(seg(v, 0, 0.44));
            pose.furnaceZ = -L.GA_STROKE * (1 - ease(seg(v, 0.46, 0.90)));
            pose.gate = 1 - seg(v, 0.90, 1.0);           // 1=開
            mc.position.z = pose.coolerZ;
            ga.position.z = pose.furnaceZ;
            gates.forEach(function (q) { q.g.rotation.y = q.s * pose.gate * 1.62; });
            return pose;
        }
        setProduct(0);

        return {
            setProduct: setProduct,
            getProductPose: function () { return Object.assign({}, pose); },
            knifeJets: jets,
            gaugeHead: head
        };
    }

    global.ZRM.buildCglCoating = buildCglCoating;
})(window);
