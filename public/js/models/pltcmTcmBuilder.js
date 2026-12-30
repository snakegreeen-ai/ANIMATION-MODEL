/**
 * V6 PLTCM 圧延部ビルダー（IH・#6ブライドル・6Hi 5スタンド）
 * ・実寸ロール径（WR φ425 / IMR φ490 / BUR φ1250）と、それに見合うハウジング・チョック窓
 * ・防音カバー・縦型シャッター・主機駆動（ピニオンスタンド・スピンドル・電動機）
 * ・ロール組替台車5基（4段レールの置き場＋低い位置のサイドシフト台＋車輪で走るプッシュプラー。pushPullerCarKit.js）
 * ・板厚計・張力計・形状計、地下クーラント設備、ヒュームファン
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PASS = 1.65;
    const BARREL = 1.60;          // WR・IMR の胴の長さ（板幅1240mm＋シフトの余裕）
    const NECK_END = 1.47;        // ネックの先端（ロール中心から）
    /** ロール組替の時に、圧延中の位置からロールを上下へ離す量。下側は圧下シリンダーを縮めた分だけ大きく下がる */
    const OPEN = Object.freeze({ wrU: 0.015, wrL: 0.030, imrU: 0.030, imrL: 0.060, buU: 0.040, buL: 0.080 });
    const SHIFT_ROD_Z = -1.84;    // シフトシリンダーロッドの中立位置
    const GAP = 0.006;            // 圧延中のロール表面とパスラインの距離

    /** ロール配列の中心距離（パスライン基準） */
    function tcmRollOffsets(L) {
        const wr = L.WR_R + GAP;
        const imr = L.WR_R * 2 + L.IMR_R + GAP;
        const bur = L.WR_R * 2 + L.IMR_R * 2 + L.BUR_R + GAP;
        return { wr: wr, imr: imr, bur: bur, open: OPEN };
    }

    /** ロール組（上下WR＋上下IMR＋チョック）。mode 'set' は組替台車に載せる固定表示用 */
    function buildRollSet(mats, L, fresh) {
        const Z = global.ZRM;
        const off = tcmRollOffsets(L);
        const g = new THREE.Group();
        const body = fresh ? mats.chromeRoll : mats.workRoll;
        [1, -1].forEach(function (s) {
            const wrAt = off.wr + (s > 0 ? OPEN.wrU : OPEN.wrL);
            const imrAt = off.imr + (s > 0 ? OPEN.imrU : OPEN.imrL);
            [[wrAt, L.WR_R, 0.105, true], [imrAt, L.IMR_R, 0.125, false]].forEach(function (r) {
                const y = PASS + s * r[0];
                g.add(Z.makeZRoll(r[1], BARREL, body, 0, y, 0, 40));
                [1, -1].forEach(function (e) { g.add(Z.makeZRoll(r[2], NECK_END - BARREL / 2, mats.galvSteel, 0, y, e * (BARREL / 2 + NECK_END) / 2, 24)); });
                if (r[3]) g.add(Z.makeBox(r[2] * 1.9, r[2] * 1.1, 0.40, mats.darkSteel, 0, y, -1.745));
            });
            const w = Z.makeChockPair(mats, CHOCK.wr(mats));
            w.position.y = PASS + s * wrAt;
            const i = Z.makeChockPair(mats, CHOCK.imr(mats));
            i.position.y = PASS + s * imrAt;
            g.add(w, i);
        });
        // 新ロールは緑、旧ロールは橙の識別札
        const tagMat = fresh ? mats.ledGreen : mats.safetyOrange;
        const top = PASS + off.imr + OPEN.imrU;
        g.add(Z.makeBox(0.12, 0.07, 0.012, tagMat, 0.37, top - 0.095, 1.456), Z.makeBox(0.30, 0.012, 0.14, tagMat, 0, top + 0.156, 1.30));
        return Z.compactGroup(g);
    }

    // チョックの高さは、ロール中央の胴の直径よりはっきり小さくする（WR 270 < 425、IMR 300 < 490、BUR 1040 < 1250 mm）。
    // 胴どうしが接していても、チョックどうしの間には必ず 15 cm 以上のすき間が残る
    const CHOCK = {
        wr: function (m) { return { w: 0.96, h: 0.270, d: 0.34, z: 1.28, capR: 0.130, hook: true, mat: m.frameBlue }; },
        imr: function (m) { return { w: 0.96, h: 0.300, d: 0.34, z: 1.28, capR: 0.145, ear: true, hook: true, mat: m.frameTeal }; },
        bur: function (m) { return { w: 1.34, h: 1.04, dy: 0.06, d: 0.58, z: 1.28, capR: 0.430, mat: m.safetyOrange }; }
    };

    function buildPltcmTcm(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const housingMeshes = ctx.housingMeshes;
        const processRolls = ctx.processRolls;
        const tcmRolls = ctx.tcmRolls;
        const off = tcmRollOffsets(L);
        const E = L.ENCLOSURE;

        function regHousing(group) {
            Z.compactGroup(group);
            group.traverse(function (m) { if (m.isMesh) housingMeshes.push(m); });
            return group;
        }

        // ============================================================
        // 1. IH 誘導加熱・#6ブライドル
        // ============================================================
        const ih = new THREE.Group();
        const ix = L.IH_X;
        ih.add(box(1.50, 0.12, 2.30, mats.darkSteel, ix, 0.06, -0.10));
        [-0.84, 0.84].forEach(function (z) { [-0.60, 0.60].forEach(function (dx) { ih.add(box(0.14, 1.16, 0.14, mats.frameBlue, ix + dx, 0.68, z)); }); });
        // コイル枠（上下割り・耐火断熱）と水冷銅コイル
        [-1, 1].forEach(function (s) { ih.add(box(1.34, 0.14, 1.76, mats.lineWhite, ix, PASS + s * 0.27, 0), box(1.40, 0.10, 1.86, mats.frameBlue, ix, PASS + s * 0.40, 0)); });
        for (let i = 0; i < 9; i++) {
            const x = ix - 0.56 + i * 0.14;
            ih.add(box(0.052, 0.050, 1.60, mats.brass, x, PASS + 0.155, 0), box(0.052, 0.050, 1.60, mats.brass, x, PASS - 0.155, 0));
            [-0.80, 0.80].forEach(function (z) { ih.add(box(0.052, 0.36, 0.050, mats.brass, x, PASS, z)); });
        }
        ih.add(box(1.20, 1.55, 0.80, mats.panelPaint, ix, 0.90, -1.70), box(1.10, 1.40, 0.02, mats.panelPaint, ix, 0.92, -2.11));
        [-0.25, 0.25].forEach(function (dx) { ih.add(box(0.10, 0.05, 0.62, mats.brass, ix + dx, PASS + 0.02, -1.10), Z.makeHose([[ix + dx, 0.5, -1.28], [ix + dx * 1.6, 0.35, -1.1], [ix + dx * 1.8, 1.1, -0.96], [ix + dx * 1.8, 1.42, -0.86]], 0.026, mats.waterPipe, 16)); });
        Z.compactGroup(ih);
        tag(ih, 'pltcm_ih');
        root.add(ih);
        const br6 = ctx.units.buildBridleUnit(L.BRIDLES[5], PASS, 0, 'pltcm_bridle6');

        // ============================================================
        // 2. 防音カバー（パネル目地・点検窓・縦型シャッター間口）
        // ============================================================
        const hMat = mats.housingSolid.clone();
        const eMat = mats.tcmEnclosureMat.clone();
        const sMat = mats.tcmShutterMat.clone();
        const tcm = new THREE.Group();
        const enc = new THREE.Group();
        const cx = (E.x0 + E.x1) / 2;
        const len = E.x1 - E.x0;
        const hw = 1.22;                                // シャッター間口の半幅
        const headY = 4.42;
        enc.add(box(len, 0.16, E.z * 2 - 0.3, eMat, cx, E.top - 0.08, 0));
        enc.add(box(len - 0.4, E.top - headY - 0.26, 0.14, eMat, cx, (E.top + headY) / 2 - 0.13, E.z));
        const edge = xroll(0.26, len - 0.4, eMat, cx, E.top - 0.26, E.z - 0.19, 20);
        const edgeB = xroll(0.26, len - 0.4, eMat, cx, E.top - 0.26, -E.z + 0.19, 20);
        enc.add(edge, edgeB);
        [E.x0, E.x1].forEach(function (x) {
            // 端壁は通板スリットを残して上下に分割
            enc.add(box(0.14, E.top - 2.35, E.z * 2 - 0.3, eMat, x, (E.top + 2.35) / 2, 0));
            [-1, 1].forEach(function (s) { enc.add(box(0.14, 2.35, E.z - 0.98, eMat, x, 1.175, s * (E.z + 0.98) / 2 - s * 0.07), post(0.24, E.top - 0.2, eMat, x, (E.top - 0.2) / 2, s * (E.z - 0.17), 20)); });
        });
        // 正面柱パネル
        const edges = [E.x0 + 0.1];
        L.STAND_X.forEach(function (x) { edges.push(x - hw, x + hw); });
        edges.push(E.x1 - 0.1);
        const trim = new THREE.Group();
        for (let i = 0; i < edges.length; i += 2) {
            const w = edges[i + 1] - edges[i];
            const px = (edges[i] + edges[i + 1]) / 2;
            enc.add(box(w, headY, 0.14, eMat, px, headY / 2, E.z));
            // 目地・点検扉・視き窓
            trim.add(box(0.014, headY, 0.012, mats.darkSteel, px - w * 0.36, headY / 2, E.z + 0.074), box(0.014, headY, 0.012, mats.darkSteel, px + w * 0.36, headY / 2, E.z + 0.074));
            if (w > 1.5) {
                trim.add(box(0.86, 2.02, 0.03, mats.panelPaint, px, 1.06, E.z + 0.080), box(0.42, 0.42, 0.012, mats.glassPanel, px, 1.62, E.z + 0.100), box(0.03, 0.16, 0.05, mats.darkSteel, px + 0.34, 1.02, E.z + 0.11));
                trim.add(box(0.95, 0.05, 0.42, mats.checkerPlate || mats.galvSteel, px, 0.18, E.z + 0.30));
            }
        }
        // 背面壁（スピンドル貫通部を開口）
        enc.add(box(len, E.top - 2.45 - 0.26, 0.14, eMat, cx, (E.top + 2.45) / 2 - 0.13, -E.z));
        const bEdges = [E.x0 + 0.1];
        L.STAND_X.forEach(function (x) { bEdges.push(x - 0.70, x + 0.70); });
        bEdges.push(E.x1 - 0.1);
        for (let i = 0; i < bEdges.length; i += 2) enc.add(box(bEdges[i + 1] - bEdges[i], 2.45, 0.14, eMat, (bEdges[i] + bEdges[i + 1]) / 2, 1.225, -E.z));
        for (let x = E.x0 + 1.5; x < E.x1; x += 2.25) trim.add(box(0.014, E.top - headY - 0.5, 0.012, mats.darkSteel, x, (E.top + headY) / 2, E.z + 0.074));
        // 屋根点検歩廊の手すり
        trim.add(Z.makeHandrail([E.x0 + 0.2, E.top, E.z - 0.35], [E.x1 - 0.2, E.top, E.z - 0.35], 1.0, mats.safetyYellow));
        const lad = Z.makeLadder(E.top, mats.safetyYellow, true);
        lad.rotation.y = -Math.PI / 2;
        lad.position.set(E.x0 - 0.22, 0, 2.2);
        trim.add(lad);
        regHousing(enc);
        Z.compactGroup(trim);
        tcm.add(enc, trim);

        // ============================================================
        // 3. スタンド本体
        // ============================================================
        const drives = new THREE.Group();
        const rcRoot = new THREE.Group();
        const standList = [];
        const frames = [];
        const rollChangerUnits = [];
        const spray = [];
        const jetMat = new THREE.MeshBasicMaterial({ color: 0x8ed8f5, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
        // 組替の棚の高さ。軸受箱の底が載る（上IMR・上WR・下WR・下IMR）
        const rollAxes = [off.imr + OPEN.imrU, off.wr + OPEN.wrU, -off.wr - OPEN.wrL, -off.imr - OPEN.imrL].map(function (d) { return PASS + d; });
        const chockH = [CHOCK.imr(mats).h, CHOCK.wr(mats).h, CHOCK.wr(mats).h, CHOCK.imr(mats).h];
        const rackLevels = rollAxes.map(function (y, i) { return y - chockH[i] / 2; });
        const oldProto = buildRollSet(mats, L, false);
        const newProto = buildRollSet(mats, L, true);

        const wedgeSigns = [['ウェッジ', '#facc15', '#111827'], ['ロッカープレート', '#ea580c', '#ffffff']].map(function (s) { return Z.makeSignMaterial([s[0]], s[1], s[2], 0.50, 0.125); });

        function buildStand(st) {
            const sx = L.STAND_X[st];
            const g = new THREE.Group();
            g.position.set(sx, 0, 0);

            // --- ハウジング（窓付き一体鋳鋼フレーム2枚＋上下セパレーター） ---
            const hs = new THREE.Group();
            [1.28, -1.28].forEach(function (z) {
                hs.add(Z.makeFramePlate(
                    [[-1.42, -1.60], [1.42, -1.60], [1.42, -1.18], [1.26, -1.05], [1.26, 4.55], [0.98, 5.22], [-0.98, 5.22], [-1.26, 4.55], [-1.26, -1.05], [-1.42, -1.18]],
                    [[[-0.69, -1.02], [0.69, -1.02], [0.69, 4.28], [-0.69, 4.28]]], 0.62, hMat, 0, 0, z));
                // 加工座・銘板座
                [-0.975, 0.975].forEach(function (x) { hs.add(box(0.30, 1.9, 0.05, hMat, x, PASS, z + Math.sign(z) * 0.325)); });
            });
            hs.add(box(1.90, 0.52, 1.96, hMat, 0, 4.86, 0), box(2.30, 0.36, 1.96, hMat, 0, -1.40, 0));
            [-1.02, 1.02].forEach(function (x) { hs.add(box(0.26, 0.34, 1.96, hMat, x, 4.20, 0)); });
            regHousing(hs);
            g.add(hs);

            const f = new THREE.Group();
            // 窓ライナー・アンカーボルト
            [1.28, -1.28].forEach(function (z) {
                [-1, 1].forEach(function (s) {
                    f.add(box(0.024, 1.40, 0.60, mats.brass, s * 0.683, 3.30, z), box(0.024, 1.40, 0.60, mats.brass, s * 0.683, 0.02, z));
                    f.add(post(0.055, 0.34, mats.galvSteel, s * 1.34, -1.08, z, 14), post(0.09, 0.07, mats.galvSteel, s * 1.34, -1.06, z, 6));
                });
            });
            // 上部パスライン調整（ロッカープレート・段付きウェッジ・シリンダー）
            // 上から 受け座（固定）→ 段付きウェッジ（移動）→ ロッカープレート → 上BURチョック の順に重なる。
            // 操作側の端はハウジング面より張り出し、シャッターを開けると正面から見える
            const wedgeUnit = new THREE.Group();
            const seat = Z.makePlate([[-0.67, 4.28], [-0.67, 4.075], [-0.27, 4.075], [-0.27, 4.115], [0.155, 4.115], [0.155, 4.155], [0.67, 4.155], [0.67, 4.28]], 3.26, mats.galvSteel, 0, 0, 0);
            const rockerPlate = new THREE.Group();
            // ロッカープレート：下面が緩い円弧で、チョックの傾きに合わせて揺動する
            rockerPlate.add(Z.makePlate([[-0.55, 0.055], [-0.55, -0.045], [-0.30, -0.060], [0, -0.066], [0.30, -0.060], [0.55, -0.045], [0.55, 0.055]], 3.40, mats.safetyOrange, 0, 0, 0));
            [-0.42, 0.42].forEach(function (x) { rockerPlate.add(zroll(0.022, 0.03, mats.darkSteel, x, 0.004, 1.715, 6)); });
            Z.compactGroup(rockerPlate);
            rockerPlate.position.set(0, 3.888, 0);
            const wedgeBlock = new THREE.Group();
            wedgeBlock.add(Z.makePlate([[-0.61, 0], [0.61, 0.0], [0.61, 0.19], [0.21, 0.19], [0.21, 0.15], [-0.21, 0.15], [-0.21, 0.11], [-0.61, 0.11]], 3.46, mats.safetyYellow, 0, 0, 0));
            // 移動シリンダーのロッドと継手（入側のセパレーターを貫通する）
            [-0.55, 0.55].forEach(function (z) { wedgeBlock.add(xroll(0.045, 0.72, mats.workRoll, -0.95, 0.055, z, 18), xroll(0.075, 0.05, mats.darkSteel, -0.635, 0.055, z, 18)); });
            wedgeBlock.add(box(0.05, 0.05, 0.20, mats.brass, -0.62, 0.055, 0));
            Z.compactGroup(wedgeBlock);
            wedgeBlock.position.set(0, 3.957, 0);
            const wFix = new THREE.Group();
            [-0.55, 0.55].forEach(function (z) {
                wFix.add(xroll(0.105, 0.50, mats.waterPipe, -1.47, 4.012, z, 24), box(0.05, 0.30, 0.30, mats.darkSteel, -1.185, 4.012, z), xroll(0.122, 0.05, mats.darkSteel, -1.72, 4.012, z, 24));
                wFix.add(Z.makeHose([[-1.62, 4.10, z], [-1.66, 4.30, z], [-1.40, 4.44, z], [-1.27, 4.50, z]], 0.016, mats.hoseRubber, 12));
            });
            // 位置検出器（ウェッジの移動量）と、正面の名札
            wFix.add(xroll(0.030, 0.42, mats.galvSteel, -1.36, 4.012, 0, 14), box(0.10, 0.09, 0.09, mats.ledAmber, -1.60, 4.012, 0));
            wFix.add(box(0.50, 0.125, 0.02, wedgeSigns[0], 0.98, 4.06, 1.612), box(0.50, 0.125, 0.02, wedgeSigns[1], 0.98, 3.89, 1.612));
            wFix.add(seat);
            Z.compactGroup(wFix);
            wedgeUnit.add(wFix, rockerPlate, wedgeBlock);
            g.add(wedgeUnit);

            // 下部油圧圧下シリンダー（HAGC）
            const hydGroup = new THREE.Group();
            const ram = new THREE.Group();
            [-1.28, 1.28].forEach(function (z) {
                f.add(post(0.43, 0.30, mats.safetyOrange, 0, -0.86, z, 40), post(0.46, 0.05, mats.darkSteel, 0, -0.72, z, 40));
                ram.add(post(0.36, 0.26, mats.workRoll, 0, -0.62, z, 40), post(0.30, 0.03, mats.brass, 0, -0.49, z, 32));
            });
            Z.compactGroup(ram);
            hydGroup.add(ram);
            g.add(hydGroup);

            // --- ロール（胴・ネック・駆動端） ---
            const wrU = Z.makeMillRoll(mats, L.WR_R, mats.workRoll, { neck: 0.105, drive: true, barrel: BARREL, end: NECK_END });
            const wrL = Z.makeMillRoll(mats, L.WR_R, mats.workRoll, { neck: 0.105, drive: true, barrel: BARREL, end: NECK_END });
            const imrU = Z.makeMillRoll(mats, L.IMR_R, mats.chromeRoll, { neck: 0.125, barrel: BARREL, end: NECK_END });
            const imrL = Z.makeMillRoll(mats, L.IMR_R, mats.chromeRoll, { neck: 0.125, barrel: BARREL, end: NECK_END });
            const buU = Z.makeMillRoll(mats, L.BUR_R, mats.bubRoll, { neck: 0.34 });
            const buL = Z.makeMillRoll(mats, L.BUR_R, mats.bubRoll, { neck: 0.34 });
            wrU.position.y = PASS + off.wr; wrL.position.y = PASS - off.wr;
            imrU.position.y = PASS + off.imr; imrL.position.y = PASS - off.imr;
            buU.position.y = PASS + off.bur; buL.position.y = PASS - off.bur;
            g.add(wrU, wrL, imrU, imrL, buU, buL);
            [[wrU, L.WR_R, -1], [wrL, L.WR_R, 1], [imrU, L.IMR_R, 1], [imrL, L.IMR_R, -1], [buU, L.BUR_R, -1], [buL, L.BUR_R, 1]].forEach(function (r) {
                // 上WRは帯鋼(+X)を送るため反時計回り、以降は接触ごとに反転
                tcmRolls.push({ mesh: r[0], radius: r[1], stand: st, sign: -r[2] });
            });

            // --- シフト装置（駆動側・IMR/WR） ---
            function shifter(x, y, mat) {
                // シリンダーはハウジング背面から張り出したブラケットに固定し、ロッドでチョック端面を押し引きする
                const e = Math.sign(x);
                f.add(zroll(0.070, 0.62, mat, x, y, -2.22, 20), zroll(0.085, 0.05, mats.darkSteel, x, y, -1.90, 20));
                f.add(box(0.52, 0.16, 0.06, mats.frameTeal, x + e * 0.17, y, -1.85), box(0.12, 0.16, 0.28, mats.frameTeal, x + e * 0.37, y, -1.70));
                const rod = new THREE.Group();
                rod.add(zroll(0.038, 0.68, mats.workRoll, 0, 0, 0.05, 16));       // 先端がチョックの端面に届く長さ
                rod.position.set(x, y, SHIFT_ROD_Z);
                g.add(rod);
                return rod;
            }
            const imrShiftRod = shifter(-0.38, PASS + off.imr, mats.safetyYellow);
            const imrShiftRodL = shifter(0.38, PASS - off.imr, mats.safetyYellow);
            const wrShiftRod = shifter(0.38, PASS + off.wr, mats.safetyOrange);
            const wrShiftRodL = shifter(-0.38, PASS - off.wr, mats.safetyOrange);

            // --- ベンディングシリンダーの可動ラム ---
            const benderBlocks = [];
            [1, -1].forEach(function (s) {
                const b = new THREE.Group();
                [-1.28, 1.28].forEach(function (z) { [-0.530, 0.530].forEach(function (x) { b.add(post(0.028, 0.20, mats.workRoll, x, 0, z, 16)); }); });
                Z.compactGroup(b);
                b.position.y = PASS + s * 0.44;
                g.add(b);
                benderBlocks.push(b);
            });

            // --- 組替時にチョックが滑るレール（ミル窓の中は下段だけ、窓の手前〜シャッターは台車と同じ4段） ---
            Z.addMillFrontRails(f, mats, rackLevels);
            [-0.40, 0.40].forEach(function (x) {
                f.add(box(0.10, 0.09, 0.62, mats.galvSteel, x, 0.685, 1.28));
            });

            // --- ロールバイト・ロール冷却スプレー（入側） ---
            [1, -1].forEach(function (s) {
                f.add(zroll(0.055, 1.62, mats.pipeCoolantSupply, -0.66, PASS + s * 0.62, 0, 20), zroll(0.045, 1.62, mats.pipeCoolantSupply, -0.70, PASS + s * 0.24, 0, 18));
                f.add(zroll(0.045, 1.62, mats.pipeCoolantSupply, 0.66, PASS + s * 0.66, 0, 18));
                for (let z = -0.63; z <= 0.64; z += 0.14) {
                    const n = post(0.013, 0.07, mats.brass, -0.66, PASS + s * 0.23, z, 8);
                    n.rotation.z = -s * 1.35;
                    f.add(n);
                }
                const a = box(0.44, 0.014, 1.26, jetMat, -0.45, PASS + s * 0.135, 0);
                a.rotation.z = -s * 0.42;
                const b = box(0.36, 0.014, 1.26, jetMat, -0.46, PASS + s * 0.50, 0);
                b.rotation.z = -s * 0.55;
                g.add(a, b);
                spray.push(a, b);
            });

            // --- シャッター（ガイド枠・巻取りシリンダー・警告灯） ---
            [-1, 1].forEach(function (s) {
                f.add(box(0.09, headY, 0.20, mats.darkSteel, s * (hw - 0.03), headY / 2, E.z - 0.02));
                f.add(box(0.11, 0.16, 0.10, mats.ledRed, s * (hw + 0.10), 3.62, E.z + 0.13));
            });
            f.add(box(hw * 2, 0.09, 0.16, mats.hazardStripe, 0, headY, E.z + 0.02));
            const shutterDoor = box(hw * 2 - 0.12, L.SHUTTER_H, 0.07, sMat, 0, L.SHUTTER_CLOSED_Y, E.z);
            g.add(shutterDoor);
            housingMeshes.push(shutterDoor);
            f.add(post(0.06, 1.25, mats.safetyOrange, hw - 0.20, 5.40, E.z - 0.20, 18));
            f.add(box(0.60, 0.40, 0.02, Z.makeSignMaterial([(st + 1) + 'STD'], '#1f3a5a', '#ffffff', 0.60, 0.40), 0, 5.35, E.z + 0.085));
            Z.compactGroup(f);
            g.add(f);
            frames.push(f);
            tcm.add(g);

            // --- 主機駆動（ピニオンスタンド・自在継手スピンドル・主電動機） ---
            const gz = -4.90;
            const gc = Z.buildGearcase(mats, { w: 1.55, h: 2.55, d: 1.25, shaftY: PASS, mat: mats.frameBlue });
            gc.position.set(sx, 0, gz);
            drives.add(gc);
            [1, -1].forEach(function (s) {
                const y0 = PASS + s * off.wr;
                const y1 = PASS + s * 0.30;
                drives.add(zroll(0.235 - (s > 0 ? 0 : 0.0), 0.16, mats.frameBlue, sx, y1, gz + 0.66, 30), zroll(0.13, 0.30, mats.galvSteel, sx, y1, gz + 0.86, 24));
                drives.add(Z.makeCylinderBetween([sx, y1, -3.98], [sx, y0, -2.22], 0.105, mats.galvSteel, 24));
                [[y1, -3.92], [y0, -2.28]].forEach(function (c) { drives.add(zroll(0.185, 0.34, mats.darkSteel, sx, c[0], c[1], 28), zroll(0.195, 0.05, mats.safetyYellow, sx, c[0], c[1] - 0.12, 28)); });
            });
            // スピンドル受け架台
            drives.add(box(0.72, 0.10, 0.22, mats.safetyYellow, sx, 1.10, -3.15), box(0.14, 1.10, 0.20, mats.safetyYellow, sx - 0.32, 0.55, -3.15), box(0.14, 1.10, 0.20, mats.safetyYellow, sx + 0.32, 0.55, -3.15));
            const mt = Z.makeCoolingMotor(0.66, 1.70, mats.motorBody, mats.darkSteel);
            mt.position.set(sx, 1.25, -7.45);
            drives.add(mt, box(1.70, 0.14, 2.60, mats.darkSteel, sx, 0.07, -7.35));
            [-0.52, 0.52].forEach(function (dx) { drives.add(box(0.30, 0.66, 1.70, mats.darkSteel, sx + dx, 0.46, -7.45)); });
            drives.add(zroll(0.14, 0.95, mats.galvSteel, sx, 1.25, -6.05, 26), zroll(0.27, 0.36, mats.darkSteel, sx, 1.25, -5.98, 32), zroll(0.29, 0.06, mats.safetyYellow, sx, 1.25, -5.98, 32));

            const rec = {
                group: g, x: sx, shutterDoor: shutterDoor,
                wrU: wrU, wrL: wrL, imrU: imrU, imrL: imrL, buU: buU, buL: buL,
                imrShiftRod: imrShiftRod, wrShiftRod: wrShiftRod, imrShiftRodL: imrShiftRodL, wrShiftRodL: wrShiftRodL, shiftRodZ: SHIFT_ROD_Z, wedgeFixed: wFix, wedgeUnit: wedgeUnit, wedgeBlock: wedgeBlock, rockerPlate: rockerPlate,
                hydGroup: hydGroup, benderBlocks: benderBlocks, offsets: off, chocks: null
            };
            rec.setRollsVisible = function (v) {
                const on = Boolean(v);
                [wrU, wrL, imrU, imrL].forEach(function (m) { m.visible = on; });
                if (rec.chocks) ['wrU', 'wrL', 'imrU', 'imrL'].forEach(function (k) { rec.chocks[k].visible = on; });
                benderBlocks.forEach(function (b) { b.visible = on; });
            };
            standList.push(rec);
        }

        // ============================================================
        // 4. ロール組替台車
        // ============================================================
        const rcRails = new THREE.Group();
        function buildRollChangerCar(st) {
            rollChangerUnits.push(Z.createPushPullerCar(rcRoot, rcRails, mats, {
                x: L.STAND_X[st], waitZ: L.RC_WAIT_Z, workZ: L.RC_WORK_Z, slot: L.RC_SLOT, pit: L.RC_PIT, railZ: L.FLOOR_PLATE.z1,
                levels: rackLevels, axes: rollAxes, chockH: chockH, oldSet: oldProto.clone(), newSet: newProto.clone()
            }));
        }
        for (let i = 0; i < 5; i++) { buildStand(i); buildRollChangerCar(i); }
        Z.compactGroup(rcRails);
        rcRoot.add(rcRails);
        // 5スタンドで同時に同じ量だけ動くものは1組にまとめて描く
        tcm.updateMatrixWorld(true);
        rollChangerUnits[0].sliding.forEach(function (g, k) { Z.mergeParallelGroups(rollChangerUnits.map(function (u) { return u.sliding[k]; })); });
        // ミル前のフロアプレート（圧延中は床と同じ高さ、台車が前進する前に下がる）
        const plateRoot = new THREE.Group();
        const floorPlates = Z.createFloorPlates(plateRoot, mats, { xs: L.STAND_X, z0: L.FLOOR_PLATE.z0, z1: L.FLOOR_PLATE.z1, half: L.RC_PIT.half, depth: L.RC_PIT.depth, lineZ: L.FLOOR_PLATE.lineZ });
        // 冷却液の噴流は全スタンド同時に出すので、1つにまとめる
        const jets = new THREE.Group();
        tcm.add(jets);
        spray.splice(0).forEach(function (m) { jets.attach(m); });
        Z.compactGroup(jets);
        jets.children.forEach(function (m) { m.castShadow = m.receiveShadow = false; });
        spray.push(jets);
        Z.mergeParallelGroups(frames);      // 動かない付属品は、5スタンド分を1組にまとめて描く
        ['wedgeBlock', 'wedgeFixed'].forEach(function (k) { Z.mergeParallelGroups(standList.map(function (st) { return st[k]; })); });
        Z.compactGroup(drives);
        tag(tcm, 'pltcm_tcm');
        standList.forEach(function (st) { tag(st.wedgeUnit, 'pltcm_tcm_wedge'); });
        tag(drives, 'pltcm_tcm_drives');
        tag(rcRoot, 'pltcm_tcm_roll_changer');
        tag(plateRoot, 'pltcm_tcm_floor_plate');
        root.add(tcm, drives, rcRoot, plateRoot);
        ctx.units.addLocalHmiStand(L.TCM_CX + 2.25, 0, 7.4);

        // ============================================================
        // 5. 板厚計・張力計・形状計
        // ============================================================
        const F = L.STAND_X;
        const tk = new THREE.Group();
        [F[0] - 1.75, F[0] + 1.75, F[3] + 1.75, F[4] + 1.62].forEach(function (x) {
            // 操作側へ退避できるC形フレーム（線源・検出器一体）
            tk.add(Z.makePlate([[-1.55, -0.62], [0.35, -0.62], [0.35, -0.40], [-1.00, -0.34], [-1.00, 0.34], [0.35, 0.40], [0.35, 0.62], [-1.55, 0.62]], 0.24, mats.safetyYellow, 0, 0, 0));
            const c = tk.children[tk.children.length - 1];
            c.rotation.y = Math.PI / 2;
            c.position.set(x, PASS, 0);
            [-1, 1].forEach(function (s) { tk.add(post(0.10, 0.20, mats.galvSteel, x, PASS + s * 0.32, -0.05, 24), post(0.045, 0.03, mats.darkSteel, x, PASS + s * 0.205, -0.05, 18)); });
            tk.add(box(0.30, 0.08, 1.75, mats.darkSteel, x, 0.76, 1.60), box(0.22, 0.72, 0.18, mats.frameBlue, x, 0.36, 2.25), box(0.05, 0.05, 1.70, mats.galvSteel, x, 0.83, 1.60), box(0.22, 0.24, 0.40, mats.frameBlue, x, 0.94, 1.32));
            tk.add(box(0.10, 0.10, 0.10, mats.ledRed, x, PASS + 0.70, 1.30));
        });
        Z.compactGroup(tk);
        tag(tk, 'pltcm_thickness_gauges');
        root.add(tk);

        const tn = new THREE.Group();
        const tnF = new THREE.Group();
        [F[0] - 3.25, F[0] + 2.35, F[1] + 2.0, F[2] + 2.0, F[3] + 2.35, F[4] + 3.90].forEach(function (x, i) {
            const r = 0.12;
            const y = PASS - r - 0.007;
            const m = Z.addLineRoll(tn, tnF, mats, x, y, r, { len: 1.44, mat: mats.workRoll, bearingZ: 0.84 });
            processRolls.push({ mesh: m, radius: r });
            [-0.84, 0.84].forEach(function (z) {
                // ロードセルと受け桁
                tnF.add(box(0.20, 0.055, 0.16, mats.brass, x, y - 0.115, z), box(0.34, 0.10, 0.24, mats.frameTeal, x, y - 0.19, z));
                const fl = i === 0 || i === 5 ? 0 : -1.0;
                tnF.add(box(0.24, y - 0.24 - fl, 0.16, mats.frameTeal, x, (y - 0.24 + fl) / 2, z));
            });
        });
        Z.compactGroup(tnF);
        tn.add(tnF);
        tag(tn, 'pltcm_tension_meters');
        root.add(tn);

        const shp = new THREE.Group();
        const shF = new THREE.Group();
        [F[0] + 2.85, F[4] + 1.95].forEach(function (x) {
            const r = 0.155;
            const y = PASS - r - 0.007;
            const m = Z.addLineRoll(shp, shF, mats, x, y, r, { len: 1.46, bearingZ: 0.88 });
            const seg = new THREE.Group();
            for (let z = -0.65; z <= 0.66; z += 0.052) seg.add(zroll(r + 0.0015, 0.006, mats.darkSteel, 0, 0, z, 36));
            Z.compactGroup(seg);
            m.add(seg);
            processRolls.push({ mesh: m, radius: r });
            shF.add(zroll(0.09, 0.26, mats.safetyOrange, x, y, 1.12, 24), Z.makeHose([[x, y - 0.05, 1.24], [x + 0.1, 0.9, 1.35], [x + 0.15, 0.2, 1.7]], 0.014, mats.cableJacket, 16));
            [-0.88, 0.88].forEach(function (z) { shF.add(box(0.24, y + 0.85, 0.18, mats.frameTeal, x, (y - 0.15 - 1.0) / 2, z)); });
        });
        Z.compactGroup(shF);
        shp.add(shF);
        tag(shp, 'pltcm_shape_rolls');
        root.add(shp);

        // ============================================================
        // 6. 地下クーラント設備
        // ============================================================
        const cs = new THREE.Group();
        const by = -4.12;
        [[52.0, 4.4, mats.darkSteel, 'リターンタンク'], [58.4, 4.8, mats.frameBlue, 'S1 タンク'], [65.0, 4.8, mats.frameTeal, 'S2 タンク']].forEach(function (t, k) {
            const x = t[0];
            const w = t[1];
            cs.add(box(w, 1.90, 2.60, t[2], x, by + 1.10, 4.30), box(w + 0.1, 0.07, 2.70, mats.galvSteel, x, by + 2.08, 4.30), box(w + 0.2, 0.15, 2.8, mats.concreteMat, x, by + 0.075, 4.30));
            for (let i = 0; i <= 6; i++) [-1, 1].forEach(function (s) { cs.add(box(0.07, 1.86, 0.09, t[2], x - w / 2 + 0.06 + (w - 0.12) / 6 * i, by + 1.10, 4.30 + s * 1.34)); });
            cs.add(box(1.0, 0.40, 0.02, Z.makeSignMaterial([t[3]], '#f4f6f8', '#1f3a5a', 1.0, 0.40), x, by + 1.35, 2.94), Z.makeHandrail([x - w / 2, by + 2.12, 3.02], [x + w / 2, by + 2.12, 3.02], 0.9, mats.safetyYellow));
            [-1, 1].forEach(function (s) {
                const p = Z.makePumpSet(1.25, mats, k ? mats.pipeCoolantSupply : mats.pipeCoolantDrain);
                p.position.set(x + s * 1.25, by, 2.36);
                cs.add(p);
                const px = x + s * 1.25 + 0.41;
                if (k) cs.add(Z.makePipeRun([[px, by + 0.88, 2.46], [px, by + 2.7, 2.46], [px, by + 2.7, 2.30]], 0.11, mats.pipeCoolantSupply));
            });
            const pg = Z.makePressureGauge(0.11, mats);
            pg.position.set(x, by + 1.0, 2.30);
            cs.add(pg);
        });
        cs.add(xroll(0.17, 16.5, mats.pipeCoolantSupply, 60.0, by + 2.75, 2.30, 26), xroll(0.20, 18.0, mats.pipeCoolantDrain, 60.0, -2.55, 0, 26));
        L.STAND_X.forEach(function (x) { cs.add(post(0.15, 0.62, mats.pipeCoolantDrain, x + 2.25, -2.12, 0, 22)); });
        Z.compactGroup(cs);
        tag(cs, 'pltcm_tcm_coolant_sys');
        root.add(cs);

        const fanX = F[3] - 0.44;
        const steam = ctx.units.buildSteamEmitter(F[0] - 0.5, F[4] + 0.5, 4.4, 0, 12);
        const fumeFan = ctx.units.buildFumeFanUnit({
            x0: F[0] - 0.8, x1: F[4] + 0.8, y: 6.98, z: -1.2, fanX: fanX, id: 'pltcm_tcm_fume',
            branches: F.map(function (x) { return [x + 0.6, E.top + 0.02, -0.3]; }),
            out: [[fanX + 0.44, 9.02, -3.4], [fanX + 0.44, 8.45, -5.0], [fanX + 0.44, 8.45, -15.8]]
        });

        return {
            standList: standList,
            rollChangerUnits: rollChangerUnits,
            floorPlates: floorPlates,
            sprayConeMeshes: spray,
            tcmSteam: steam,
            tcmFumeFan: fumeFan,
            br6: br6
        };
    }

    global.ZRM.tcmRollOffsets = tcmRollOffsets;
    global.ZRM.TCM_CHOCK = CHOCK;
    global.ZRM.buildPltcmTcm = buildPltcmTcm;
})(window);
