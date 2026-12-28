/**
 * V7 CGL 後処理ビルダー
 * #4ブライドル → 中間ルーパー（縦型） → SPM入側ブライドル → 4Hi調質圧延機（スキンパス） → #5ブライドル → テンションレベラー → #6ブライドル
 * → 縦型ロールコーター（化成処理） → 乾燥炉 → 冷却 → 出側縦型ルーパー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const GAP = 0.007;

    function buildCglFinishing(root, mats, ctx) {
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
        const PASS = L.PASS_Y;
        const HT = L.HT;
        const U = ctx.unitsMid;             // 中間ルーパーから先は、めっきとは別の速さで回る
        const reg = ctx.midRolls;
        const plate = mats.checkerPlate || mats.galvSteel;

        function done(g, f, id) {
            Z.compactGroup(f);
            g.add(f);
            Z.tagEquipment(g, id);
            root.add(g);
        }

        const br4 = ctx.units.buildBridleUnit(L.BRIDLES.b4, PASS, 0, 'cgl_bridle4');
        const br4b = U.buildBridleUnit(L.BRIDLES.b4b, PASS, 0, 'cgl_bridle4b');
        const br5 = U.buildBridleUnit(L.BRIDLES.b5, PASS, 0, 'cgl_bridle5');
        const br6 = U.buildBridleUnit(L.BRIDLES.b6, PASS, 0, 'cgl_bridle6');

        // ============================================================
        // 1. 調質圧延機（4Hi・1スタンド）
        // ============================================================
        const mx = L.SPM_X;
        const WR = L.SPM_WR_R;
        const BR = L.SPM_BUR_R;
        const oW = WR + GAP;
        const oB = WR * 2 + BR + GAP;
        const wrChock = { w: 0.90, h: 0.41, d: 0.52, z: 1.28, capR: 0.16, mat: mats.frameBlue };
        const burChock = { w: 1.16, h: 0.99, d: 0.56, z: 1.28, capR: 0.36, mat: mats.safetyOrange };
        const sg = new THREE.Group();
        sg.position.x = mx;
        const hs = new THREE.Group();
        const hMat = mats.housingSolid.clone();
        [1.28, -1.28].forEach(function (z) {
            hs.add(Z.makeFramePlate([[-1.28, -0.98], [1.28, -0.98], [1.28, -0.62], [1.12, -0.50], [1.12, 3.95], [0.86, 4.45], [-0.86, 4.45], [-1.12, 3.95], [-1.12, -0.50], [-1.28, -0.62]],
                [[[-0.62, -0.46], [0.62, -0.46], [0.62, 3.70], [-0.62, 3.70]]], 0.58, hMat, 0, 0, z));
            [-0.87, 0.87].forEach(function (x) { hs.add(box(0.28, 1.7, 0.05, hMat, x, PASS, z + Math.sign(z) * 0.305)); });
        });
        hs.add(box(1.65, 0.42, 1.98, hMat, 0, 4.12, 0), box(2.05, 0.30, 1.98, hMat, 0, -0.80, 0));
        [-0.90, 0.90].forEach(function (x) { hs.add(box(0.24, 0.30, 1.98, hMat, x, 3.55, 0)); });
        Z.compactGroup(hs);
        hs.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });
        sg.add(hs);

        const sf = new THREE.Group();
        [1.28, -1.28].forEach(function (z) {
            // 油圧圧下シリンダー（上部）・ロードセル・段付きパスライン調整ライナー（下部）
            sf.add(post(0.34, 0.30, mats.safetyOrange, 0, 3.53, z, 40), post(0.37, 0.05, mats.darkSteel, 0, 3.66, z, 40));
            sf.add(Z.makePlate([[-0.50, -0.46], [0.50, -0.46], [0.50, 0.02], [0.17, 0.02], [0.17, -0.02], [-0.17, -0.02], [-0.17, -0.06], [-0.50, -0.06]], 0.50, mats.safetyYellow, 0, 0, z), box(0.90, 0.10, 0.48, mats.darkSteel, 0, 0.08, z));
            [-1, 1].forEach(function (s) {
                sf.add(box(0.022, 1.0, 0.54, mats.brass, s * 0.610, 2.66, z), box(0.022, 1.0, 0.54, mats.brass, s * 0.610, 0.64, z));
                // ベンディングブロック（WRチョックを上下に押し広げる）
                sf.add(box(0.13, 0.50, 0.50, mats.frameTeal, s * 0.548, PASS, z));
                [-0.12, 0.12].forEach(function (dz) { sf.add(post(0.028, 0.10, mats.workRoll, s * 0.40, PASS, z + dz, 14)); });
                sf.add(post(0.05, 0.30, mats.galvSteel, s * 1.20, -0.50, z, 14));
            });
        });
        const hyd = new THREE.Group();
        [1.28, -1.28].forEach(function (z) { hyd.add(post(0.27, 0.22, mats.workRoll, 0, 3.30, z, 36), post(0.22, 0.03, mats.brass, 0, 3.18, z, 28)); });
        Z.compactGroup(hyd);
        sg.add(hyd);
        /** 転がり部とチョックを1組にして上下へ動かせるようにする */
        function rollUnit(r, y, body, neck, drive, chock, sign) {
            const u = new THREE.Group();
            u.position.y = y;
            const m = Z.makeMillRoll(mats, r, body, { neck: neck, drive: drive });
            u.add(m, Z.compactGroup(Z.makeChockPair(mats, chock)));
            sg.add(u);
            ctx.spmRolls.push({ mesh: m, radius: r, inverted: sign > 0 });
            return u;
        }
        const wrU = rollUnit(WR, PASS + oW, mats.workRoll, 0.115, true, wrChock, 1);
        const wrL = rollUnit(WR, PASS - oW, mats.workRoll, 0.115, true, wrChock, -1);
        const buU = rollUnit(BR, PASS + oB, mats.bubRoll, 0.27, false, burChock, -1);
        const buL = rollUnit(BR, PASS - oB, mats.bubRoll, 0.27, false, burChock, 1);
        const jetMat = new THREE.MeshBasicMaterial({ color: 0x8ed8f5, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
        const spray = [];
        [1, -1].forEach(function (s) {
            // 湿式調質液スプレー（入側）と水切りエア（出側）
            sf.add(zroll(0.040, 1.62, mats.pipeCoolantSupply, -0.62, PASS + s * 0.30, 0, 18), zroll(0.032, 1.62, mats.airPipe, 0.60, PASS + s * 0.26, 0, 16));
            for (let z = -0.63; z <= 0.64; z += 0.18) {
                const n = post(0.012, 0.06, mats.brass, -0.59, PASS + s * 0.275, z, 8);
                n.rotation.z = -s * 1.1;
                sf.add(n);
            }
            const a = box(0.36, 0.012, 1.24, jetMat, -0.41, PASS + s * 0.17, 0);
            a.rotation.z = -s * 0.58;
            a.userData.noShadow = a.userData.noPick = true;
            sg.add(a);
            spray.push(a);
        });
        // ロール組替レール（操作側）
        [-0.40, 0.40].forEach(function (x) {
            sf.add(box(0.10, 0.055, 2.25, mats.galvSteel, x, 1.155, 2.70), box(0.08, 1.12, 0.10, mats.structureSteel, x, 0.56, 3.62), box(0.08, 1.12, 0.10, mats.structureSteel, x, 0.56, 2.35), box(0.10, 0.055, 0.60, mats.galvSteel, x, 1.155, 1.28));
        });
        sf.add(box(0.90, 0.08, 0.08, mats.structureSteel, 0, 0.60, 3.62), box(1.5, 0.36, 0.03, Z.makeSignMaterial(['調質圧延機'], '#1f3a5a', '#ffffff', 1.5, 0.36), 0, 4.15, 1.02 + 0.58));
        [-0.55, 0.55].forEach(function (x) { sf.add(box(0.05, 0.20, 0.55, mats.darkSteel, x, 4.15, 1.30)); });
        Z.compactGroup(sf);
        sg.add(sf);
        Z.tagEquipment(sg, 'cgl_spm');
        root.add(sg);
        Z.addContactShadow(root, mats, mx, 0, 0, 3.2, 4.4);

        // 主機駆動（ピニオンスタンド・自在継手・電動機）
        const dg = new THREE.Group();
        const gc = Z.buildGearcase(mats, { w: 1.35, h: 2.35, d: 1.05, shaftY: PASS, mat: mats.frameBlue });
        gc.position.set(mx, 0, -4.55);
        dg.add(gc);
        [1, -1].forEach(function (s) {
            const y0 = PASS + s * oW;
            const y1 = PASS + s * 0.30;
            dg.add(zroll(0.20, 0.14, mats.frameBlue, mx, y1, -3.98, 28), zroll(0.11, 0.26, mats.galvSteel, mx, y1, -3.82, 22), between([mx, y1, -3.72], [mx, y0, -2.24], 0.085, mats.galvSteel, 22));
            [[y1, -3.66], [y0, -2.26]].forEach(function (c) { dg.add(zroll(0.155, 0.28, mats.darkSteel, mx, c[0], c[1], 26), zroll(0.165, 0.04, mats.safetyYellow, mx, c[0], c[1] - 0.10, 26)); });
        });
        dg.add(box(0.62, 0.10, 0.20, mats.safetyYellow, mx, 1.10, -3.0), box(0.12, 1.10, 0.18, mats.safetyYellow, mx - 0.27, 0.55, -3.0), box(0.12, 1.10, 0.18, mats.safetyYellow, mx + 0.27, 0.55, -3.0));
        const mt = Z.makeCoolingMotor(0.50, 1.35, mats.motorBody, mats.darkSteel);
        mt.position.set(mx, 1.15, -6.65);
        dg.add(mt, box(1.35, 0.14, 2.2, mats.darkSteel, mx, 0.07, -6.55), zroll(0.11, 0.80, mats.galvSteel, mx, 1.15, -5.40, 24), zroll(0.21, 0.28, mats.darkSteel, mx, 1.15, -5.36, 28));
        [-0.38, 0.38].forEach(function (dx) { dg.add(box(0.24, 0.58, 1.35, mats.darkSteel, mx + dx, 0.42, -6.65)); });
        Z.finishDetail(root, dg, 'cgl_spm_drive');

        // 入出側の張力計ロール・伸び率計・しわ防止ロール
        const tm = new THREE.Group();
        const tmf = new THREE.Group();
        [mx - 1.72, mx + 1.72].forEach(function (x, i) {
            const m = Z.addLineRoll(tm, tmf, mats, x, PASS - 0.11 - HT, 0.11, { len: 1.46, bearingZ: 0.88 });
            reg.push({ mesh: m, radius: 0.11 });
            [-0.88, 0.88].forEach(function (z) { tmf.add(box(0.24, PASS - 0.24, 0.16, mats.industrialGreenSteel, x, (PASS - 0.24) / 2, z), box(0.30, 0.05, 0.22, mats.brass, x, PASS - 0.24, z), box(0.42, 0.04, 0.34, mats.darkSteel, x, 0.02, z)); });
            tmf.add(box(0.10, 0.10, 1.6, mats.industrialGreenSteel, x, 0.55, 0), box(0.20, 0.26, 0.14, mats.panelPaint, x, 1.0, 1.05));
            if (i) { const w = Z.addLineRoll(tm, tmf, mats, x + 0.42, PASS + 0.09 + HT, 0.09, { len: 1.46, mat: mats.rubberBelt, bearingZ: 0.88 }); reg.push({ mesh: w, radius: 0.09, inverted: true }); [-0.88, 0.88].forEach(function (z) { tmf.add(box(0.14, PASS + 0.30, 0.10, mats.industrialGreenSteel, x + 0.42, (PASS + 0.30) / 2, z * 1.10)); }); }
        });
        done(tm, tmf, 'cgl_elongation_meter');

        // ワークロール組替台車
        function rollSet(fresh) {
            const g = new THREE.Group();
            [1, -1].forEach(function (s) {
                const y = PASS + s * oW;
                g.add(zroll(WR, 1.45, fresh ? mats.chromeRoll : mats.workRoll, 0, y, 0, 40));
                [1, -1].forEach(function (e) { g.add(zroll(0.115, 0.86, mats.galvSteel, 0, y, e * (0.725 + 0.43), 24)); });
                g.add(box(0.22, 0.13, 0.40, mats.darkSteel, 0, y, -(0.725 + 1.02)));
                const c = Z.makeChockPair(mats, wrChock);
                c.position.y = y;
                g.add(c);
            });
            g.add(box(0.16, 0.10, 0.012, fresh ? mats.ledGreen : mats.safetyOrange, 0.30, PASS + oW + 0.10, 1.55));
            return Z.compactGroup(g);
        }
        const rg = new THREE.Group();
        const rails = new THREE.Group();
        const oldSet = rollSet(false);
        const newSet = rollSet(true);
        const changer = Z.createRollChangerCar(rg, rails, mats, {
            x: mx, waitZ: L.RC_WAIT_Z, workZ: L.RC_WORK_Z, slot: L.RC_SLOT, passY: PASS, railY: 1.155, pusherH: 0.80, grips: [oW, -oW], oldSet: oldSet, newSet: newSet
        });
        done(rg, rails, 'cgl_roll_changer');

        /** ロール開度 0=圧延（接触） / 1=全開（組替・溶接点通過） */
        function setSpmGap(open) {
            const o = clamp01(open);
            wrU.position.y = PASS + oW + 0.030 * o;
            buU.position.y = PASS + oB + 0.055 * o;
            wrL.position.y = PASS - oW - 0.004 * o;
            hyd.position.y = 0.055 * o;
        }
        setSpmGap(0);
        const rcState = { limited: false };
        /** 組替台車。s: { stroke, ext, shift, mill, oldOn, newOn }。ロールが開いていない間は押込みをミル手前で止める */
        let gapOpen = 0;
        function setRollChanger(s) {
            const q = s || {};
            const stroke = clamp01(q.stroke);
            const carZ = L.RC_WAIT_Z + (L.RC_WORK_Z - L.RC_WAIT_Z) * stroke;
            const max = gapOpen > 0.98 ? 1 : clamp01((carZ - 3.70) / L.RC_WORK_Z);
            const ext = Math.min(clamp01(q.ext), max);
            rcState.limited = ext < clamp01(q.ext) - 1e-6;
            changer.setState({ stroke: stroke, ext: ext, shift: clamp01(q.shift), oldOn: q.oldOn || 'none', newOn: q.newOn || 'none' });
            wrU.visible = wrL.visible = q.mill !== false;
            return { stroke: stroke, ext: ext, limited: rcState.limited };
        }

        // ============================================================
        // 2. テンションレベラー（伸長ユニット2組＋反り矯正ユニット1組）
        // ============================================================
        const tx = L.TL_X;
        const tg = new THREE.Group();
        const tf = new THREE.Group();
        const tlRolls = [];
        // 板より上の部品と下の部品を別の組にし、使わない時は上下へ離して、板に触れないようにする
        const jaw = { up: new THREE.Group(), low: new THREE.Group() };
        const side = function (y) { return y > PASS ? jaw.up : jaw.low; };
        [-0.92, 0.92].forEach(function (z) {
            tf.add(box(2.90, 0.26, 0.18, mats.frameTeal, tx, 0.95, z), box(2.90, 0.26, 0.18, mats.frameTeal, tx, 2.72, z));
            [-1.36, -0.46, 0.46, 1.36].forEach(function (dx) { tf.add(box(0.18, 2.85, 0.18, mats.frameTeal, tx + dx, 1.425, z), box(0.42, 0.05, 0.40, mats.darkSteel, tx + dx, 0.025, z)); });
        });
        [-1.36, 1.36].forEach(function (dx) { tf.add(box(0.16, 0.20, 1.84, mats.frameTeal, tx + dx, 2.72, 0), box(0.16, 0.20, 1.84, mats.frameTeal, tx + dx, 0.95, 0)); });
        const jf = { up: new THREE.Group(), low: new THREE.Group() };       // 上下の組の、回らない部品
        const fixed = function (y) { return y > PASS ? jf.up : jf.low; };
        [[-0.90, 1], [0.0, -1], [0.90, 1]].forEach(function (u, k) {
            const x = tx + u[0];
            const s = u[1];                               // 1=下側ロールが押し上げる
            const r = k === 2 ? 0.060 : 0.036;
            const push = k === 2 ? 0.018 : 0.030;
            const y = PASS - s * (r + HT) + s * push;
            tlRolls.push({ x: x, y: y, r: r + HT, s: s, push: push });
            const w = zroll(r, 1.44, mats.workRoll, x, y, 0, 22);
            side(y).add(w);
            ctx.tlRolls.push({ mesh: w, radius: r, inverted: s < 0 });
            // 中間ロール2本・分割バックアップローラー・カセット
            [-1, 1].forEach(function (e) {
                const ix = x + e * 0.058;
                const iy = y - s * Math.sqrt(Math.max(0.0001, Math.pow(r + 0.048, 2) - 0.058 * 0.058));
                const im = zroll(0.048, 1.42, mats.chromeRoll, ix, iy, 0, 22);
                side(iy).add(im);
                ctx.tlRolls.push({ mesh: im, radius: 0.048, inverted: s > 0 });
                for (let i = -2; i <= 2; i++) fixed(iy).add(zroll(0.062, 0.13, mats.galvSteel, x + e * 0.080, iy - s * 0.108, i * 0.28, 20));
            });
            const by = y - s * (0.40);
            fixed(by).add(box(0.46, 0.22, 1.62, mats.frameBlue, x, by, 0), box(0.38, 0.06, 1.70, mats.safetyYellow, x, by - s * 0.14, 0));
            // 反対側の押えロール（帯鋼の巻付け角を決める）
            [-1, 1].forEach(function (e) {
                const px = x + e * 0.25;
                const hr = 0.055;
                const py = PASS + s * (hr + HT) ;
                const h = zroll(hr, 1.44, mats.chromeRoll, px, py, 0, 22);
                side(py).add(h);
                ctx.tlRolls.push({ mesh: h, radius: hr, inverted: s > 0 });
                [-0.80, 0.80].forEach(function (z) { fixed(py).add(box(0.12, 0.26, 0.10, mats.frameBlue, px, py + s * 0.14, z)); });
            });
            fixed(PASS + s * 0.36).add(box(0.72, 0.18, 1.70, mats.frameBlue, x, PASS + s * 0.36, 0));
            // 昇降ジャッキ
            [-0.60, 0.60].forEach(function (z) { tf.add(post(0.055, 0.44, mats.safetyOrange, x, s > 0 ? 1.02 : 2.44, z, 18), post(0.032, 0.36, mats.workRoll, x, s > 0 ? 2.28 : 1.12, z, 14)); });
        });
        const tcm = Z.makeCoolingMotor(0.13, 0.30, mats.motorBody, mats.darkSteel);
        tcm.position.set(tx, 2.92, -0.60);
        tf.add(tcm, xroll(0.04, 2.6, mats.galvSteel, tx, 2.92, -0.15, 14), box(1.4, 0.30, 0.02, Z.makeSignMaterial(['テンションレベラー'], '#1f3a5a', '#ffffff', 1.4, 0.30), tx, 2.72, 1.02));
        [jaw.up, jaw.low].forEach(function (j, i) { const q = i ? jf.low : jf.up; Z.compactGroup(q); j.add(q); tg.add(j); });
        done(tg, tf, 'cgl_tension_leveler');
        U.addLocalHmiStand(tx + 1.4, 0, 2.0);

        // ============================================================
        // 3. 縦型ロールコーター・乾燥炉・冷却
        // ============================================================
        const cx = L.COATER_X;
        const cd = L.COATER_DOWN_X;
        const corners = Z.createCornerSet(root, mats, reg, 'cgl_finish_corners');
        const cUp = corners.add('ru', cx, PASS, 0);
        const cDn = corners.add('dr', cd, PASS, 0);
        corners.finish();
        const cg = new THREE.Group();
        const cf = new THREE.Group();
        const CY = 3.05;
        [-1, 1].forEach(function (s) {
            const ax = cx + s * (0.14 + HT);
            const ay = CY + (s > 0 ? 0.17 : -0.17);
            const app = zroll(0.14, 1.52, mats.rubberBelt, ax, ay, 0, 32);
            const pick = zroll(0.115, 1.50, mats.chromeRoll, ax + s * 0.245, ay - 0.075, 0, 30);
            const film = zroll(0.142, 1.24, mats.coatLiquid, ax, ay, 0, 32);
            app.add(film);
            film.position.set(0, 0, 0);
            Z.addRollRotationMark(app, 0.12, 0.77, mats.safetyOrange);
            Z.addRollRotationMark(pick, 0.10, 0.76, mats.safetyOrange);
            cg.add(app, pick);
            // アプリケーターロールは帯鋼と逆向きに回して均一に塗る（リバースコート）
            reg.push({ mesh: app, radius: 0.14, inverted: s > 0 }, { mesh: pick, radius: 0.115, inverted: s < 0 });
            cf.add(box(0.36, 0.03, 1.56, mats.galvSteel, ax + s * 0.25, ay - 0.25, 0), box(0.03, 0.16, 1.56, mats.galvSteel, ax + s * 0.42, ay - 0.18, 0), box(0.03, 0.10, 1.56, mats.galvSteel, ax + s * 0.08, ay - 0.21, 0), box(0.30, 0.06, 1.46, mats.coatLiquid, ax + s * 0.25, ay - 0.205, 0));
            [-0.86, 0.86].forEach(function (z) {
                cf.add(box(0.66, 0.42, 0.10, mats.frameTeal, ax + s * 0.20, ay - 0.05, z), box(0.95, 0.10, 0.16, mats.galvSteel, ax + s * 0.36, ay - 0.31, z), xroll(0.045, 0.36, mats.safetyOrange, ax + s * 0.78, ay - 0.05, z, 16));
                cf.add(zroll(0.055, 0.10, mats.brass, ax, ay, z * 1.05, 18), zroll(0.05, 0.10, mats.brass, ax + s * 0.245, ay - 0.075, z * 1.05, 18));
            });
            const m = Z.makeCoolingMotor(0.10, 0.26, mats.motorBody, mats.darkSteel);
            m.position.set(ax, ay, -1.24);
            cf.add(m, box(0.22, 0.24, 0.14, mats.frameBlue, ax, ay, -1.02));
        });
        // コーター床・薬液タンク
        const FY = 2.30;
        [[-1.38, 0], [1.38, 0]].forEach(function (z) { cf.add(box(4.9, 0.05, 1.05, plate, cx + 1.45, FY, z[0] * 1.10)); });
        [[-1.05, 0.92], [0.55, 0.9]].forEach(function (p) { cf.add(box(p[1], 0.05, 2.0, plate, cx + p[0] + (p[0] > 0 ? 0.35 : 0.12), FY, 0)); });
        cf.add(Z.makeHandrail([cx - 0.95, FY, 2.02], [cx + 3.85, FY, 2.02], 1.05, mats.safetyYellow), Z.makeHandrail([cx - 0.95, FY, -2.02], [cx + 3.85, FY, -2.02], 1.05, mats.safetyYellow));
        [0, 1].forEach(function (i) {
            const t = Z.makeVerticalTank(0.36, 1.05, i ? mats.frpTank : mats.stackPaint, mats);
            t.position.set(cx - 0.1 + i * 1.1, 0, -3.1);
            cf.add(t, Z.makePipeRun([[cx - 0.1 + i * 1.1, 0.9, -2.75], [cx - 0.1 + i * 1.1, 0.9, -2.3], [cx - 0.1 + i * 1.1, 2.72, -2.3], [cx + (i ? 0.4 : -0.4), 2.72, -0.95]], 0.03, mats.airPipe));
        });
        // 塔の柱と梁
        const colX = [cx - 1.05, cx + 1.35, cd + 1.0];
        const cH = L.COATER_TOP_Y - 0.62;
        colX.forEach(function (x) {
            [-1.52, 1.52].forEach(function (z) { const b = Z.makeIBeam(cH, 0.26, 0.24, 0.026, 0.018, mats.frameTeal, 'y'); b.position.set(x, cH / 2, z); cf.add(b, box(0.50, 0.04, 0.50, mats.darkSteel, x, 0.02, z)); });
            [FY - 0.14, 5.6, cH - 0.1].forEach(function (y) { cf.add(box(0.14, 0.20, 3.04, mats.frameTeal, x, y, 0)); });
        });
        [-1.52, 1.52].forEach(function (z) { [FY - 0.14, 5.6, cH - 0.1].forEach(function (y) { if (y > 6 || z < 0 || y < 3) cf.add(box(colX[2] - colX[0], 0.20, 0.14, mats.frameTeal, (colX[0] + colX[2]) / 2, y, z)); }); });
        cf.add(between([colX[0], FY, -1.52], [colX[1], 5.5, -1.52], 0.04, mats.frameTeal, 10), between([colX[2], FY, -1.52], [colX[1], 5.5, -1.52], 0.04, mats.frameTeal, 10));
        cf.add(box(1.5, 0.32, 0.03, Z.makeSignMaterial(['ロールコーター'], '#1f3a5a', '#ffffff', 1.5, 0.32), cx + 0.15, FY - 0.14, 1.62));
        done(cg, cf, 'cgl_roll_coater');

        const og = new THREE.Group();
        const of = new THREE.Group();
        const oy0 = 4.10;
        const oy1 = 7.75;
        [-1, 1].forEach(function (s) {
            of.add(box(0.34, oy1 - oy0, 1.86, mats.safetyOrange, cx + s * 0.34, (oy0 + oy1) / 2, 0), box(0.03, oy1 - oy0 - 0.1, 1.60, mats.refractoryHot, cx + s * 0.155, (oy0 + oy1) / 2, 0));
            for (let y = oy0 + 0.4; y < oy1; y += 0.72) of.add(box(0.06, 0.08, 1.92, mats.darkSteel, cx + s * 0.53, y, 0));
            [-1.2, 1.2].forEach(function (dy) { of.add(box(0.42, 0.12, 0.12, mats.frameTeal, cx + s * 0.72, (oy0 + oy1) / 2 + dy, -0.6)); });
        });
        of.add(box(1.02, oy1 - oy0, 0.10, mats.safetyOrange, cx, (oy0 + oy1) / 2, -0.94), box(1.02, 0.30, 0.10, mats.safetyOrange, cx, oy1 - 0.15, 0.94), box(1.02, 0.30, 0.10, mats.safetyOrange, cx, oy0 + 0.15, 0.94));
        const og1 = box(0.98, oy1 - oy0 - 0.6, 0.03, mats.furnaceGlass, cx, (oy0 + oy1) / 2, 0.94);
        og1.userData.noShadow = true;
        og.add(og1);
        of.add(Z.makePipeRun([[cx, 6.9, -0.98], [cx, 6.9, -2.35], [cx, 9.9, -2.35], [cx, 9.9, -4.2]], 0.17, mats.exhaustDuct), box(1.0, 0.28, 0.02, Z.makeSignMaterial(['乾燥炉'], '#c9302c', '#ffffff', 1.0, 0.28), cx, oy1 - 0.15, 1.005));
        // 下降側の冷却箱
        [-1, 1].forEach(function (s) {
            of.add(box(0.30, 3.6, 1.72, mats.galvSteel, cd + s * 0.40, 5.6, 0));
            for (let y = 4.0; y < 7.3; y += 0.26) of.add(box(0.06, 0.05, 1.60, mats.frameBlue, cd + s * 0.225, y, 0));
            [3.9, 7.3].forEach(function (y) { of.add(box(0.36, 0.08, 1.80, mats.frameTeal, cd + s * 0.40, y, 0)); });
        });
        of.add(xroll(0.17, 1.15, mats.exhaustDuct, cd, 5.8, -1.0, 22), Z.makePipeRun([[cd, 5.8, -1.0], [cd, 5.8, -2.4], [cd, 1.3, -2.4]], 0.17, mats.exhaustDuct), zroll(0.45, 0.36, mats.frameTeal, cd, 0.85, -2.4, 32), box(0.85, 0.38, 1.3, mats.darkSteel, cd, 0.19, -2.7));
        const fm = Z.makeCoolingMotor(0.20, 0.44, mats.motorBody, mats.darkSteel);
        fm.position.set(cd, 0.85, -2.95);
        of.add(fm);
        // 塔頂ロール2本
        const TY = L.COATER_TOP_Y;
        const tr = 0.40;
        const tc = tr + HT;
        const topX = [cx + tc, cd - tc];
        topX.forEach(function (x) {
            const m = Z.addLineRoll(og, of, mats, x, TY, tr, { len: 1.50, bearingZ: 0.96 });
            reg.push({ mesh: m, radius: tr });
            [-0.96, 0.96].forEach(function (z) { of.add(box(0.44, 0.52, 0.20, mats.frameTeal, x, TY - 0.38, z)); });
        });
        [-1.05, 1.05].forEach(function (z) { of.add(box(colX[2] - colX[0], 0.16, 0.26, mats.frameTeal, (colX[0] + colX[2]) / 2, cH + 0.06, z)); });
        [-1.62, 1.62].forEach(function (z) { of.add(box(colX[2] - colX[0] + 0.3, 0.05, 0.70, plate, (colX[0] + colX[2]) / 2, cH + 0.12, z), Z.makeHandrail([colX[0] - 0.1, cH + 0.14, z + Math.sign(z) * 0.32], [colX[2] + 0.1, cH + 0.14, z + Math.sign(z) * 0.32], 1.0, mats.safetyYellow)); });
        const ld = Z.makeLadder(cH + 0.1, mats.safetyYellow, true);
        ld.position.set(cx + 0.6, 0, -2.15);
        of.add(ld);
        done(og, of, 'cgl_coater_oven');

        // ============================================================
        // 4. 中間ルーパー（SPMの手前）と出側ルーパー。どちらも縦型
        // ============================================================
        const loopers = [['mid', '中間ルーパー', 'proc', 'mid'], ['exit', '出側ルーパー', 'mid', 'exit']].map(function (q) {
            const E = L.LOOPERS[q[0]];
            const u = Z.createVerticalLooper(root, mats, {
                x0: E.x0, n: E.n, pitch: E.pitch, r: E.r, y: E.y, yLow: E.yLow, yHigh: E.yHigh, top: E.top, id: 'cgl_' + q[0] + '_looper', name: q[1],
                onRoll: function (r) { ctx.loopRolls.push(Object.assign(r, { from: q[2], to: q[3] })); }
            });
            u.strip.mesh.material = ctx.coatMats.strip;
            u.strip.mesh.name = 'cgl_strip_' + q[0] + '_looper';
            return u;
        });
        const midLooper = loopers[0];
        const looper = loopers[1];

        const lead = Z.createStrip(mats, 90);
        lead.mesh.name = 'cgl_strip_mid';
        lead.mesh.material = ctx.coatMats.strip;
        lead.setPoints(Z.solveStripPath([P(L.BRIDLES.b4 - 0.95, PASS)].concat(br4, [P(midLooper.xa - 0.35, PASS)])));
        root.add(lead.mesh);

        const strip = Z.createStrip(mats, 460);
        strip.mesh.name = 'cgl_strip_finish';
        strip.mesh.material = ctx.coatMats.strip;
        const TL_OPEN = 0.07;                // 使わない時に、上下のロールを板から離す量（m）
        let tlUse = null;
        /** テンションレベラー。1=使う（ロールを板に押し込む） / 0=使わない（上下へ離し、板はまっすぐ通る） */
        function setLeveler(v) {
            const k = typeof v === 'number' && isFinite(v) ? clamp01(v) : 1;
            if (tlUse !== null && Math.abs(k - tlUse) < 1e-4) return tlUse;
            tlUse = k;
            const d = TL_OPEN * (1 - k);
            jaw.up.position.y = d;
            jaw.low.position.y = -d;
            // 押込みより大きく離れたロールは、もう板に触れていない
            const touch = tlRolls.filter(function (r) { return d < r.push; }).map(function (r) { return RL(r.x, r.y - r.s * d, r.r, r.s > 0 ? -1 : 1); });
            strip.setPoints(Z.solveStripPath([P(midLooper.xb + 0.35, PASS)].concat(br4b, br5, touch, br6, [cUp, RL(topX[0], TY, tc, -1), RL(topX[1], TY, tc, -1), cDn, P(looper.xa - 0.35, PASS)])));
            return tlUse;
        }
        setLeveler(1);
        root.add(strip.mesh);
        ctx.mainStrips.push(lead, midLooper.strip, strip, looper.strip);

        return {
            midLooper: midLooper,
            exitLooper: looper,
            setLeveler: setLeveler, getLeveler: function () { return tlUse; },
            setSpmGap: function (v) { gapOpen = clamp01(v); setSpmGap(gapOpen); },
            setRollChangerMirrored: changer.setMirrored, setRollChanger: setRollChanger,
            rollChanger: changer,
            spmSpray: spray,
            spmRolls: { wrU: wrU, wrL: wrL, buU: buU, buL: buL }
        };
    }

    global.ZRM.buildCglFinishing = buildCglFinishing;
})(window);
