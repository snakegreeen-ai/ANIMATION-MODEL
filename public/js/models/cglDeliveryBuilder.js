/**
 * V7 CGL 出側ビルダー（出側ルーパー以降）
 * #7ブライドル → サイドトリマー → 検査台 → 静電オイラー → クロップシャー → 振分けゲート → 固定テンションリール2基
 * リールは旋回しない固定式。2基を交互に使い、満巻コイルは床下レールの横行台車で搬出する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildCglDelivery(root, mats, ctx) {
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
        const RB = L.MANDREL_R;
        const DY = L.EXIT_PASS_Y;
        const DF = L.EXIT_DECK_Y;
        const U = ctx.unitsExit;
        const reg = ctx.exitRolls;
        const plate = mats.checkerPlate || mats.galvSteel;
        const coat = ctx.coatMats;

        function done(g, f, id) {
            Z.compactGroup(f);
            g.add(f);
            Z.tagEquipment(g, id);
            root.add(g);
        }

        const br7 = U.buildBridleUnit(L.BRIDLES.b7, L.PASS_Y, 0, 'cgl_bridle7');
        const corners = Z.createCornerSet(root, mats, reg, 'cgl_exit_corners');
        const cA = corners.add('ru', L.RISER2_X, L.PASS_Y, 0);
        const cB = corners.add('ur', L.RISER2_X, DY, DF);
        corners.finish();
        U.buildTrimmer(L.TRIMMER_X, DY, DF, 'cgl_trimmer');

        // ============================================================
        // 1. 検査台（通板したまま表裏を目視・カメラで検査する）
        // ============================================================
        const ix = L.INSPECT_X;
        const ig = new THREE.Group();
        const f = new THREE.Group();
        const x0 = ix - 1.55;
        const x1 = ix + 1.55;
        [-0.80, 0.80].forEach(function (z) {
            f.add(box(x1 - x0, 0.14, 0.09, mats.industrialGreenSteel, ix, DY - 0.17, z));
            [x0 + 0.1, ix, x1 - 0.1].forEach(function (x) { f.add(box(0.11, DY - 0.24 - DF, 0.11, mats.industrialGreenSteel, x, (DY - 0.24 + DF) / 2, z)); });
        });
        for (let x = x0 + 0.15; x < x1; x += 0.40) {
            const r = zroll(0.050, 1.46, mats.chromeRoll, x, DY - 0.050 - HT, 0, 18);
            ig.add(r);
            reg.push({ mesh: r, radius: 0.050 });
        }
        f.add(box(x1 - x0 - 0.3, 0.015, 1.42, mats.lineWhite, ix, DY - 0.115, 0));
        // 検査ブース（門形・線状照明・ゼブラ板・鏡・カメラ）
        [x0 + 0.05, x1 - 0.05].forEach(function (x) { [-1.02, 1.02].forEach(function (z) { f.add(box(0.09, 2.35, 0.09, mats.frameBlue, x, DF + 1.175, z)); }); f.add(box(0.10, 0.10, 2.14, mats.frameBlue, x, DF + 2.36, 0)); });
        [-0.42, 0.42].forEach(function (z) { f.add(box(x1 - x0 - 0.2, 0.08, 0.14, mats.frameBlue, ix, DF + 2.34, z), box(x1 - x0 - 0.5, 0.04, 0.22, mats.windowGlow || mats.lineWhite, ix, DF + 2.27, z)); });
        for (let i = 0; i < 9; i++) f.add(box(0.04, 0.62, 0.02, i % 2 ? mats.hoseRubber : mats.lineWhite, ix - 0.16 + i * 0.04, DF + 1.62, -0.98));
        f.add(box(0.60, 0.10, 0.10, mats.frameBlue, ix, DF + 1.98, -0.99));
        f.add(box(0.34, 0.22, 1.24, mats.darkSteel, x1 - 0.42, DF + 2.12, 0), box(0.05, 0.03, 1.10, mats.glassPanel, x1 - 0.42, DF + 2.0, 0));
        [-0.35, 0, 0.35].forEach(function (z) { f.add(post(0.05, 0.10, mats.hoseRubber, x1 - 0.42, DF + 1.97, z, 16)); });
        const pn = Z.makeControlBox(0.55, 1.15, 0.32, mats, mats.ledGreen);
        pn.position.set(ix - 0.5, DF, 2.12);
        pn.rotation.y = Math.PI;
        f.add(pn);
        f.add(box(1.0, 0.26, 0.02, Z.makeSignMaterial(['検査台'], '#1f3a5a', '#ffffff', 1.0, 0.26), ix, DF + 2.36, 1.08), box(1.1, 0.06, 0.05, mats.frameBlue, ix, DF + 2.36, 1.04));
        done(ig, f, 'cgl_inspection');

        // ============================================================
        // 2. 静電オイラー
        // ============================================================
        const ox = L.OILER_X;
        const og = new THREE.Group();
        const of = new THREE.Group();
        [-1, 1].forEach(function (s) {
            const shell = Z.makePlate(s > 0 ? [[-0.62, 0.20], [0.62, 0.20], [0.40, 0.62], [-0.40, 0.62]] : [[-0.62, -0.20], [-0.40, -0.60], [0.40, -0.60], [0.62, -0.20]], 1.80, mats.frameTeal, ox, DY, 0);
            of.add(shell, box(0.05, 0.16, 1.40, mats.brass, ox, DY + s * 0.22, 0), box(0.10, 0.05, 1.50, mats.lineWhite, ox, DY + s * 0.31, 0));
            const m = Z.makePlate(s > 0 ? [[0, 0.14], [0.30, 0.012], [-0.30, 0.012]] : [[0, -0.14], [-0.30, -0.012], [0.30, -0.012]], 1.26, mats.oilMist, ox, DY, 0);
            m.userData.noShadow = m.userData.noPick = true;
            og.add(m);
        });
        [-0.52, 0.52].forEach(function (dx) { [-0.96, 0.96].forEach(function (z) { of.add(box(0.11, DY + 0.60 - DF, 0.11, mats.industrialGreenSteel, ox + dx, (DY + 0.60 + DF) / 2, z)); }); });
        [-0.96, 0.96].forEach(function (z) { of.add(box(1.15, 0.10, 0.10, mats.industrialGreenSteel, ox, DY + 0.55, z), box(1.15, 0.10, 0.10, mats.industrialGreenSteel, ox, DY - 0.52, z)); });
        const hv = Z.makeControlBox(0.8, 1.5, 0.45, mats, mats.ledAmber);
        hv.position.set(ox + 0.1, DF, -2.0);
        hv.rotation.y = Math.PI;
        const ot = Z.makeVerticalTank(0.24, 0.62, mats.frameTeal, mats);
        ot.position.set(ox - 0.75, DF, -2.0);
        of.add(hv, ot, Z.makeHose([[ox - 0.7, DF + 0.7, -1.9], [ox - 0.5, DF + 1.4, -1.5], [ox - 0.1, DY + 0.66, -0.9]], 0.022, mats.hoseRubber, 16));
        of.add(box(0.9, 0.22, 0.02, Z.makeSignMaterial(['静電オイラー'], '#1f3a5a', '#ffffff', 0.9, 0.22), ox, DY + 0.42, 1.03), box(0.95, 0.06, 0.06, mats.frameTeal, ox, DY + 0.42, 0.98));
        done(og, of, 'cgl_oiler');

        const shear = U.buildShear(L.SHEAR_X, DY, DF, 'cgl_exit_shear');
        // クロップ（切り端）回収箱：デッキ開口の下
        const bx = new THREE.Group();
        const bcx = L.SHEAR_X + 0.42;
        bx.add(box(1.30, 0.06, 1.70, mats.darkSteel, bcx, 0.18, 0), box(1.30, 0.80, 0.05, mats.safetyYellow, bcx, 0.58, 0.83), box(1.30, 0.80, 0.05, mats.safetyYellow, bcx, 0.58, -0.83));
        [-0.63, 0.63].forEach(function (d) { bx.add(box(0.05, 0.80, 1.70, mats.safetyYellow, bcx + d, 0.58, 0)); });
        [[-0.2, 0.30, 0.2], [0.1, 0.34, -0.3], [0.05, 0.42, 0.1]].forEach(function (c, i) { const q = box(0.62, 0.012, 1.18, mats.stripZinc, bcx + c[0], c[1], c[2] * 0.3); q.rotation.set(0.05 * i, 0.12 * i - 0.1, 0.10 - 0.08 * i); bx.add(q); });
        const dirS = Z.makePlate([[-0.05, 0], [0, 0], [0.24, -1.35], [0.19, -1.35]], 1.34, mats.galvSteel, bcx + 0.02, DF - 0.12, 0);
        bx.add(dirS);
        Z.finishDetail(root, bx, 'cgl_exit_shear');

        // ============================================================
        // 3. 振分けゲート・デフレクターロール・搬送テーブル
        // ============================================================
        const pg = new THREE.Group();
        const pf = new THREE.Group();
        const px = L.PINCH_X;
        const PR = 0.12;
        const pinch = [-1, 1].map(function (s) {
            const m = Z.addLineRoll(pg, null, mats, px, DY + s * (PR + HT), PR, { len: 1.46, mat: s > 0 ? mats.rubberBelt : mats.chromeRoll });
            reg.push({ mesh: m, radius: PR, inverted: s > 0, zone: 'post' });
            return m;
        });
        [-0.90, 0.90].forEach(function (z) {
            pf.add(Z.makePlate([[-0.28, DF + 0.02], [0.28, DF + 0.02], [0.22, DY + 0.55], [-0.22, DY + 0.55]], 0.09, mats.industrialGreenSteel, px, 0, z), post(0.055, 0.26, mats.safetyOrange, px, DY + 0.68, z * 0.86, 18));
            pf.add(zroll(0.07, 0.10, mats.brass, px, DY - PR - HT, z * 1.07, 18));
        });
        pf.add(box(0.28, 0.12, 1.86, mats.industrialGreenSteel, px, DY + 0.52, 0));
        const pm = Z.makeCoolingMotor(0.13, 0.32, mats.motorBody, mats.darkSteel);
        pm.position.set(px, DY - PR - HT, -1.35);
        pf.add(pm, zroll(0.045, 0.40, mats.galvSteel, px, DY - PR - HT, -1.05, 14));

        const DR = 0.18;
        const DC = DY - DR - HT;
        const dX = [L.TR1.x + L.TR_DEFLECT_DX, L.TR2.x + L.TR_DEFLECT_DX];
        dX.forEach(function (x) {
            const m = Z.addLineRoll(pg, pf, mats, x, DC, DR, { len: 1.46, bearingZ: 0.98 });
            reg.push({ mesh: m, radius: DR, zone: x === dX[1] ? 'belt2' : 'post' });
            [-1, 1].forEach(function (s) {
                pf.add(box(0.26, DC - 0.14, 0.20, mats.industrialGreenSteel, x, (DC - 0.14) / 2, s * 1.18), box(0.56, 0.05, 0.46, mats.darkSteel, x, 0.025, s * 1.18), box(0.36, 0.12, 0.42, mats.industrialGreenSteel, x, DC - 0.17, s * 1.05));
            });
            pf.add(box(0.18, 0.18, 2.36, mats.industrialGreenSteel, x, DC - 0.42, 0));
            const m2 = Z.makeCoolingMotor(0.15, 0.34, mats.motorBody, mats.darkSteel);
            m2.position.set(x, DC, -1.52);
            pf.add(m2, box(0.32, 0.08, 0.60, mats.industrialGreenSteel, x, DC - 0.19, -1.42));
        });
        // ピンチロール〜#1デフロールの案内板、#1〜#2の搬送テーブル（TR1の上を渡す）
        pf.add(box(dX[0] - px - 0.55, 0.025, 1.36, mats.galvSteel, (dX[0] + px) / 2, DY - 0.05, 0), box(dX[0] - px - 0.50, 0.12, 0.08, mats.industrialGreenSteel, (dX[0] + px) / 2 + 0.05, DY - 0.13, 0.74), box(dX[0] - px - 0.50, 0.12, 0.08, mats.industrialGreenSteel, (dX[0] + px) / 2 + 0.05, DY - 0.13, -0.74));
        const ta = dX[0] + 0.42;
        const tb = dX[1] - 0.26;
        [-0.98, 0.98].forEach(function (z) { const b = Z.makeIBeam(dX[1] - dX[0], 0.30, 0.16, 0.024, 0.016, mats.industrialGreenSteel, 'x'); b.position.set((dX[0] + dX[1]) / 2, DY - 0.36, z); pf.add(b); });
        for (let x = ta + 0.1; x < tb; x += 0.34) {
            const r = zroll(0.050, 1.50, mats.galvSteel, x, DY - 0.050 - HT, 0, 16);
            pg.add(r);
            reg.push({ mesh: r, radius: 0.050, zone: 'belt2' });
        }
        [-0.80, 0.80].forEach(function (z) { pf.add(box(tb - ta, 0.13, 0.07, mats.industrialGreenSteel, (ta + tb) / 2, DY - 0.075, z)); });
        for (let x = ta + 0.6; x < tb; x += 1.3) pf.add(box(0.08, 0.10, 2.0, mats.industrialGreenSteel, x, DY - 0.18, 0));
        // 点検歩廊（駆動側）
        pf.add(box(dX[1] - dX[0], 0.05, 0.62, plate, (dX[0] + dX[1]) / 2, DY - 0.18, -1.42), Z.makeHandrail([dX[0] + 0.5, DY - 0.16, -1.70], [dX[1] - 0.5, DY - 0.16, -1.70], 1.0, mats.safetyYellow));
        Z.compactGroup(pf);
        pg.add(pf);
        // 振分けゲート（先端をTR1へ下向きに導く湾曲ガイド。通板時だけ下ろす）
        const gate = new THREE.Group();
        gate.position.set(dX[0] + 0.34, DY + 0.36, 0);
        const gf = new THREE.Group();
        gf.add(zroll(0.05, 1.86, mats.safetyYellow, 0, 0, 0, 18));
        [-0.55, 0, 0.55].forEach(function (z) { gf.add(Z.makeArmPlate([[0, 0], [0.34, -0.10], [0.72, -0.42]], 0.12, 0.05, 0.03, mats.safetyYellow, z)); });
        const gp = Z.makePlate([[-0.10, -0.075], [0.32, -0.170], [0.74, -0.490], [0.76, -0.470], [0.33, -0.145], [-0.10, -0.050]], 1.34, mats.galvSteel, 0, 0, 0);
        gf.add(gp);
        Z.compactGroup(gf);
        gate.add(gf);
        const gcyl = Z.createActuator(mats, 0.036, 0.34, mats.safetyOrange);
        pg.add(gate, gcyl.group);
        const gs = new THREE.Group();
        [-0.98, 0.98].forEach(function (z) { gs.add(box(0.12, 0.62, 0.10, mats.industrialGreenSteel, dX[0] + 0.34, DY + 0.06, z)); });
        gs.add(box(0.12, 0.10, 1.86, mats.industrialGreenSteel, dX[0] - 0.12, DY + 0.72, 0), box(0.56, 0.10, 0.10, mats.industrialGreenSteel, dX[0] + 0.10, DY + 0.72, 0.98), box(0.56, 0.10, 0.10, mats.industrialGreenSteel, dX[0] + 0.10, DY + 0.72, -0.98), box(0.12, 0.40, 0.10, mats.industrialGreenSteel, dX[0] + 0.34, DY + 0.55, 0.98), box(0.12, 0.40, 0.10, mats.industrialGreenSteel, dX[0] + 0.34, DY + 0.55, -0.98));
        Z.compactGroup(gs);
        pg.add(gs);
        /** 0=水平に退避（TR2行き・巻取中） / 1=下げてTR1へ案内 */
        function setGate(v) {
            const a = 0.62 * (1 - clamp01(v));
            gate.rotation.z = a;
            const c = Math.cos(a);
            const s = Math.sin(a);
            gcyl.set([dX[0] - 0.12, DY + 0.78, 0.30], [gate.position.x + 0.30 * c + 0.03 * s, gate.position.y + 0.30 * s - 0.03 * c, 0.30]);
        }
        setGate(0);
        Z.tagEquipment(pg, 'cgl_exit_gate');
        root.add(pg);

        // ============================================================
        // 4. 固定テンションリール2基・ベルトラッパー・尾端押え
        // ============================================================
        const reels = [L.TR1, L.TR2].map(function (R, i) {
            const g = new THREE.Group();
            const cf = new THREE.Group();
            const X = R.x;
            const Y = R.y;
            const gcase = Z.buildGearcase(mats, { w: 1.62, h: 2.30, d: 1.15, shaftY: Y, bearingR: 0.38, mat: mats.frameBlue });
            gcase.position.set(X, 0, -1.78);
            cf.add(gcase, zroll(0.34, 0.12, mats.frameBlue, X, Y, -1.16, 40));
            cf.add(zroll(0.21, 0.36, mats.safetyOrange, X, Y, -2.58, 32), zroll(0.235, 0.04, mats.darkSteel, X, Y, -2.42, 32), zroll(0.08, 0.20, mats.brass, X, Y, -2.84, 20));
            [-1, 1].forEach(function (s) { cf.add(Z.makeHose([[X + s * 0.07, Y, -2.88], [X + s * 0.34, Y + 0.08, -2.95], [X + s * 0.62, 0.85, -2.70], [X + s * 0.68, 0.14, -2.52]], 0.018, mats.hoseRubber, 18)); });
            const m = Z.makeCoolingMotor(0.46, 1.25, mats.motorBody, mats.darkSteel);
            m.position.set(X, 0.72, -4.55);
            cf.add(m, box(1.10, 0.14, 1.95, mats.darkSteel, X, 0.07, -4.50), zroll(0.085, 1.30, mats.galvSteel, X, 0.72, -3.20, 22), zroll(0.19, 0.28, mats.safetyYellow, X, 0.72, -3.55, 28));
            [-0.34, 0.34].forEach(function (dx) { cf.add(box(0.22, 0.24, 1.2, mats.darkSteel, X + dx, 0.24, -4.55)); });
            // コイル押出し板（マンドレル根元）
            cf.add(Z.makeFramePlate({ r: 0.46 }, [{ x: 0, y: 0, r: 0.29 }], 0.05, mats.galvSteel, X, Y, -0.80));
            [-0.36, 0.36].forEach(function (dx) { cf.add(zroll(0.035, 0.44, mats.workRoll, X + dx, Y + 0.22, -1.02, 14)); });
            const mandrel = Z.createMandrel(mats, { radius: RB, length: 1.36, backLen: 0.62, gripper: true });
            mandrel.group.position.set(X, Y, 0);
            const support = Z.createOutboardSupport(mats, Y, -1, 0.45);
            support.group.position.set(X, 0, 0.90);
            g.add(mandrel.group, support.group);
            const snub = U.buildTailSnubber(g, cf, X, Y, 2.62);
            done(g, cf, i ? 'cgl_tr2' : 'cgl_tr1');
            Z.addContactShadow(root, mats, X, 0, -1.8, 2.4, 5.6);
            const wrapper = Z.createBeltWrapper(mats, { type: 'under', side: -1, reelY: Y, mandrelR: RB });
            wrapper.group.position.set(X, 0, 0);
            Z.tagEquipment(wrapper.group, 'cgl_belt_wrapper');
            root.add(wrapper.group);
            const coil = U.coilAt(X, Y, 0);
            reg.push({ mesh: snub.roll, radius: 0.11, inverted: true, zone: 'snub' + (i + 1) });
            const unit = { x: X, y: Y, mandrel: mandrel, coil: coil, wrapper: wrapper, support: 1, belt: 0, allowed: true };
            /** belt 0〜0.5:前進 0.5〜1:抱込み、tip 1:先端支持閉。太いコイルがある間はラッパーを前進させない */
            unit.setPose = function (belt, tip) {
                const r = coil.getRadius();
                unit.allowed = r < 0.42;
                const b = unit.allowed ? clamp01(belt) : 0;
                unit.belt = b;
                unit.support = clamp01(tip === undefined ? 1 : tip);
                support.setOpen(1 - unit.support);
                wrapper.setPose(Math.min(1, b * 2), Math.max(0, b * 2 - 1), b, r);
                return b;
            };
            unit.setSnubber = snub.set;
            unit.setExpand = mandrel.setExpand;
            unit.setPose(0, 1);
            snub.set(0, L.COIL_R);
            return unit;
        });

        // ============================================================
        // 5. 搬出（横行台車・ウォーキングビーム・クレーン・無人搬送台車）
        // ============================================================
        const ST = L.OUT_STATIONS;
        const WZ = L.OUT_WB_Z;
        const ts = Z.createTransferSystem(root, mats, U, {
            reels: [L.TR1, L.TR2], stationX: ST[0], wbSide: 1, trench: L.OUT_TRENCH, z: WZ, cy: L.CONVEYOR_CY, r: L.COIL_R,
            half: L.PIT_HALF_W, pitDepth: L.ENTRY_PIT_DEPTH, ids: { transfer: 'cgl_exit_transfer', cars: 'cgl_exit_cars' }
        });
        const wb = Z.createWalkingBeam(mats, {
            stations: ST, z: WZ, cy: L.CONVEYOR_CY, r: L.COIL_R, pitX0: L.OUT_TRENCH.x1, pitX1: ST[3] + 0.60, openStations: [0], parkAdvanced: true, advPin: ST[0] + 4.75
        });
        Z.tagEquipment(wb.root, 'cgl_exit_wb');
        root.add(wb.root);
        const wbCoils = ST.map(function (x) { return U.coilAt(x, L.CONVEYOR_CY, WZ); });
        // 自動秤量・結束機（第3受台）
        const bg = new THREE.Group();
        const bxs = ST[2];
        [-1.30, 1.30].forEach(function (dz) { bg.add(box(0.20, 2.95, 0.20, mats.frameBlue, bxs, 1.475, WZ + dz), box(0.50, 0.04, 0.42, mats.darkSteel, bxs, 0.02, WZ + dz)); });
        bg.add(box(0.26, 0.22, 2.80, mats.frameBlue, bxs, 3.02, WZ), box(0.40, 0.34, 0.50, mats.safetyOrange, bxs, 2.74, WZ), box(0.16, 0.24, 0.30, mats.galvSteel, bxs, 2.46, WZ));
        [-1, 1].forEach(function (s) { bg.add(zroll(0.26, 0.10, mats.galvSteel, bxs + 0.35, 3.32, WZ + s * 0.95, 30), zroll(0.30, 0.015, mats.safetyYellow, bxs + 0.35, 3.32, WZ + s * 1.01, 30)); });
        bg.add(box(0.5, 0.06, 2.1, mats.frameBlue, bxs + 0.35, 3.05, WZ));
        const bp = Z.makeControlBox(0.6, 1.4, 0.4, mats, mats.ledGreen);
        bp.position.set(bxs + 0.8, 0, WZ + 1.85);
        bg.add(bp);
        Z.finishDetail(root, bg, 'cgl_strapper');

        const crane = Z.createCoilCrane(mats, { x: ST[3], z: WZ, yLow: L.CONVEYOR_CY, yHigh: 5.4, railY: 9.72, z0: -13.2, z1: 14.2 });
        Z.tagEquipment(crane.group, 'cgl_exit_crane');
        root.add(crane.group);
        const carrier = Z.createCoilCarrier(mats, L.CONVEYOR_CY, L.COIL_R);
        carrier.group.position.set(L.CARRIER_OUT_X, 0, WZ);
        Z.tagEquipment(carrier.group, 'cgl_coil_yard');
        root.add(carrier.group);
        U.buildOperatorPulpit(L.PULPITS.exit.x, L.PULPITS.exit.y, L.PULPITS.exit.z, 5.0, 3.0, -1, 'cgl_pulpit_exit');

        // ============================================================
        // 6. 出側の帯鋼
        // ============================================================
        const cut = L.SHEAR_X + 0.05;
        const main = Z.createStrip(mats, 130);
        main.mesh.name = 'cgl_strip_delivery';
        main.mesh.material = coat.strip;
        main.setPoints(Z.solveStripPath([P(L.LOOPERS.exit.x1 + 1.35, L.PASS_Y)].concat(br7, [cA, cB, P(cut, DY)])));
        root.add(main.mesh);
        ctx.mainStrips.push(main);
        const lines = [0, 1].map(function (i) {
            const s = Z.createStrip(mats, 90);
            s.mesh.name = 'cgl_strip_tr' + (i + 1);
            s.mesh.material = coat.strip;
            root.add(s.mesh);
            ctx.mainStrips.push(s);
            return s;
        });
        /**
         * シャー〜リール i の帯鋼。o: { radius, head, tail, on }
         * head(0〜1)=先端の通板割合（1=巻付き済み）、tail(0〜1)=切断した尾端が抜けた割合
         */
        function setReelLine(i, o) {
            const q = o || {};
            const k = i ? 1 : 0;
            const s = lines[k];
            const R = k ? L.TR2 : L.TR1;
            s.mesh.visible = q.on !== false;
            if (q.on === false) return null;
            const n = Number(q.radius);
            const r = (isFinite(n) ? Math.max(RB, Math.min(0.88, n)) : RB) + 0.004;
            const list = Z.solveStripPath([P(cut, DY), RL(dX[k], DC, DR + HT, -1), RL(R.x, R.y, r, -1), P(R.x + 0.30, R.y - 3)]);
            // 最後の仮想点への接線を除き、コイル外周へ少し巻き付けたところで止める
            const a0 = list.findIndex(function (p) { return Math.abs(Math.hypot(p[0] - R.x, p[1] - R.y) - r) < 1e-4; });
            const full = a0 >= 0 ? list.slice(0, Math.min(list.length - 1, a0 + 4)) : list;
            const t = Number(q.tail);
            const h = Number(q.head);
            if (t > 0) s.setPoints(Z.trimStripPath(full.slice().reverse(), 1 - clamp01(t)).reverse());
            else s.setPoints(Z.trimStripPath(full, isFinite(h) ? h : 1));
            if (t >= 0.999 || h <= 0.001) s.mesh.visible = false;
            return full;
        }
        setReelLine(0, { radius: RB });
        setReelLine(1, { on: false });
        ts.setCarPose(0, 0, 0);
        ts.setCarPose(1, 0, 0);

        return {
            exitShear: shear,
            setGate: setGate,
            reels: reels,
            exitTransfer: ts,
            exitWb: wb,
            exitWbCoils: wbCoils,
            exitCrane: crane,
            exitCarrier: carrier,
            setReelLine: setReelLine,
            setExitPinch: function (v) { pinch[1].position.y = DY + PR + HT + (1 - clamp01(v)) * 0.10; }
        };
    }

    global.ZRM.buildCglDelivery = buildCglDelivery;
})(window);
