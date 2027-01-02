/**
 * V6 PLTCM 出側ビルダー（ロータリーシャー〜カローゼル〜検査〜搬出）
 * ・フライングシャー、板押えロール、デフロール、通板ガイド
 * ・カローゼルリール：前後2枚の旋回円板／外周ギア旋回駆動／受けローラー／拡縮マンドレル2軸／主電動機2台
 * ・ベルトラッパー、先端支持（スイング軸受）、尾端押えロール
 * ・ピット走行コイルカー、ウォーキングビーム、抜取検査リール・検査台、出側クレーン
 * 圧延部（TCM）は pltcmTcmBuilder.js が担当し、本ファイルから呼び出す。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmMillAndDelivery(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const PASS = L.PASS_Y;
        const RB = 0.254;
        const R = L.COIL_R;
        const HT = 0.007;
        const U = ctx.units;

        const tcm = Z.buildPltcmTcm(root, mats, ctx);
        const shearUnits = Z.buildPltcmShearUnits(root, mats, ctx);

        function coilAt(parent, x, y, z) {
            const c = Z.createCoilHolder(mats, 1.24, RB);
            c.group.position.set(x, y, z);
            c.setRadius(0);
            parent.add(c.group);
            return c;
        }

        // ============================================================
        // 1. フライング（ロータリー）シャー
        // ============================================================
        const sx = L.SHEAR_X;
        const fs = new THREE.Group();
        const ff = new THREE.Group();
        [-0.96, 0.96].forEach(function (z) {
            // ドラム軸受窓を持つ鋳鋼側板
            ff.add(Z.makeFramePlate([[-0.62, 0.10], [0.62, 0.10], [0.62, 0.42], [0.50, 0.62], [0.50, 2.62], [0.34, 2.86], [-0.34, 2.86], [-0.50, 2.62], [-0.50, 0.62], [-0.62, 0.42]],
                [[[-0.24, 1.00], [0.24, 1.00], [0.24, 2.30], [-0.24, 2.30]]], 0.20, mats.frameBlue, sx, 0, z));
            [0.28, -0.28].forEach(function (dy) {
                ff.add(box(0.47, 0.44, 0.23, mats.darkSteel, sx, PASS + dy, z));
                const f = Z.makeBoltedFlange(0.16, 0.05, 8, mats.galvSteel, mats.darkSteel);
                f.position.set(sx, PASS + dy, z + Math.sign(z) * 0.14);
                ff.add(f);
            });
            ff.add(box(1.40, 0.10, 0.36, mats.darkSteel, sx, 0.05, z), post(0.085, 0.30, mats.safetyOrange, sx, 3.00, z, 24), post(0.10, 0.05, mats.darkSteel, sx, 2.89, z, 24));
        });
        ff.add(box(0.46, 0.26, 1.80, mats.frameBlue, sx, 2.64, 0), box(0.60, 0.24, 1.80, mats.frameBlue, sx, 0.32, 0));
        // 入出側の通板テーブル
        [-1, 1].forEach(function (s) {
            ff.add(box(0.30, 0.03, 1.34, mats.galvSteel, sx + s * 0.47, PASS - 0.05, 0), box(0.06, 0.10, 1.76, mats.frameBlue, sx + s * 0.47, PASS - 0.11, 0));
        });
        // 同調歯車箱・主電動機
        ff.add(box(0.72, 1.30, 0.34, mats.frameBlue, sx, PASS, -1.34), box(0.80, 0.06, 0.40, mats.frameBlue, sx, PASS, -1.34), box(0.60, 0.92, 0.34, mats.darkSteel, sx, 0.52, -1.34));
        const fm = Z.makeCoolingMotor(0.34, 0.92, mats.motorBody, mats.darkSteel);
        fm.position.set(sx, PASS - 0.28, -2.42);
        ff.add(fm, zroll(0.075, 0.50, mats.galvSteel, sx, PASS - 0.28, -1.72, 20), zroll(0.15, 0.20, mats.safetyYellow, sx, PASS - 0.28, -1.74, 26));
        ff.add(box(0.84, 0.95, 1.05, mats.darkSteel, sx, 0.48, -2.42));
        Z.compactGroup(ff);
        fs.add(ff);
        /** 刃を1枚持つドラム。rotation 0 では刃が帯鋼の反対側にある */
        function drum(s) {
            const d = new THREE.Group();
            d.position.set(sx, PASS + s * 0.28, 0);
            const g = new THREE.Group();
            g.add(zroll(0.225, 1.46, mats.chromeRoll, 0, 0, 0, 40), zroll(0.10, 1.90, mats.galvSteel, 0, 0, 0, 24));
            g.add(box(0.11, 0.10, 1.40, mats.safetyOrange, 0, s * 0.205, 0), box(0.030, 0.10, 1.38, mats.workRoll, 0, s * 0.236, 0));
            for (let i = -4; i <= 4; i++) g.add(post(0.014, 0.02, mats.darkSteel, -0.036, s * 0.257, i * 0.15, 8));
            Z.compactGroup(g);
            d.add(g);
            fs.add(d);
            return d;
        }
        const fsDrumU = drum(1);
        const fsDrumL = drum(-1);
        tag(fs, 'pltcm_flying_shear');
        root.add(fs);

        // ============================================================
        // 2. 板押え・デフロール・通板ガイド
        // ============================================================
        const cr = new THREE.Group();
        const cf = new THREE.Group();
        const hx = L.HOLDDOWN_X;
        const D = L.DEFLECTOR;
        const HR = 0.14;
        const DR = D.r;
        const pr = ctx.processRolls;
        const hold = [Z.addLineRoll(cr, cf, mats, hx, PASS + HR + HT, HR, { len: 1.46 }), Z.addLineRoll(cr, cf, mats, hx, PASS - HR - HT, HR, { len: 1.46, mat: mats.rubberBelt })];
        pr.push({ mesh: hold[0], radius: HR, inverted: true }, { mesh: hold[1], radius: HR });
        const defl = Z.addLineRoll(cr, cf, mats, D.x, D.y, DR, { len: 1.46, bearingZ: 1.02 });
        pr.push({ mesh: defl, radius: DR });
        [-1.02, 1.02].forEach(function (z) {
            const s = Math.sign(z);
            cf.add(Z.makePlate([[-0.30, 0.04], [0.30, 0.04], [0.20, 2.10], [-0.20, 2.10]], 0.09, mats.industrialGreenSteel, hx, 0, s * 0.96), box(0.80, 0.05, 0.32, mats.darkSteel, hx, 0.025, s * 0.96));
            cf.add(post(0.05, 0.26, mats.safetyOrange, hx, 2.22, s * 0.87, 18));
            // デフロール支柱（板の両側に立てる）
            cf.add(box(0.24, 2.86, 0.18, mats.industrialGreenSteel, D.x, 1.43, s * 1.13), box(0.52, 0.05, 0.40, mats.darkSteel, D.x, 0.025, s * 1.20));
            cf.add(box(0.34, 0.10, 0.34, mats.industrialGreenSteel, D.x, D.y - 0.17, s * 1.05));
            cf.add(Z.makeCylinderBetween([D.x - 0.02, 1.95, s * 1.13], [hx + 0.14, 1.85, s * 1.00], 0.045, mats.industrialGreenSteel, 12));
            // 通板ガイドの支持腕
            cf.add(Z.makeArmPlate([[D.x, D.y - 0.03], [D.x + 0.85, D.y - 0.13], [D.x + 1.70, D.y - 0.27]], 0.14, 0.08, 0.05, mats.industrialGreenSteel, s * 0.99));
        });
        cf.add(box(0.16, 0.16, 1.82, mats.industrialGreenSteel, hx, 2.02, 0), box(0.16, 0.18, 2.44, mats.industrialGreenSteel, D.x, 2.90, 0));
        // 通板ガイド：デフロールから巻取リールの頂部へ、帯鋼に沿って下がる
        cf.add(Z.makePlate([[0.26, 0.075], [1.70, -0.200], [1.70, -0.222], [0.26, 0.053]], 1.36, mats.galvSteel, D.x, D.y, 0));
        [0.50, 1.10, 1.62].forEach(function (d) { cf.add(box(0.05, 0.05, 1.98, mats.industrialGreenSteel, D.x + d, D.y + 0.053 - (d - 0.26) * 0.191 - 0.030, 0)); });
        const dm = Z.makeCoolingMotor(0.16, 0.36, mats.motorBody, mats.darkSteel);
        dm.position.set(D.x, D.y, -1.55);
        cf.add(dm, box(0.34, 0.08, 0.60, mats.industrialGreenSteel, D.x, D.y - 0.20, -1.48));

        // ============================================================
        // 3. カローゼルリール
        // ============================================================
        const CX = L.CAROUSEL_X;
        const CY = L.CAROUSEL_Y;
        const TR = L.TURRET_R;
        const MO = L.MANDREL_ORBIT;
        const TILT = L.CAROUSEL_TILT;   // 停止時は、コイルカー側のマンドレルが巻取側より高い
        const WY = L.WIND_Y;
        const EY = L.EXIT_Y;
        const ZF = -1.42;            // 前側円板（コイルカーピットの奥の壁より後ろ）
        const ZR = -2.50;            // 後側円板（外周ギア付き）
        const TL = ZF - ZR - 0.13;   // 円板間のつなぎの長さ
        const turretPivot = new THREE.Group();
        turretPivot.position.set(CX, CY, 0);
        const tf = new THREE.Group();
        const bores = [{ x: -MO, y: 0, r: 0.25 }, { x: MO, y: 0, r: 0.25 }];
        const light = [{ x: 0, y: 1.02, r: 0.36 }, { x: 0, y: -1.02, r: 0.36 }, { x: 0.62, y: 0.62, r: 0.16 }, { x: -0.62, y: 0.62, r: 0.16 }, { x: 0.62, y: -0.62, r: 0.16 }, { x: -0.62, y: -0.62, r: 0.16 }];
        [ZF, ZR].forEach(function (z) {
            tf.add(Z.makeFramePlate({ r: TR - 0.02 }, bores.concat(light), 0.13, mats.frameBlue, 0, 0, z));
            // 転動リム（受けローラーの走行面）
            tf.add(Z.makeFramePlate({ r: TR }, [{ x: 0, y: 0, r: TR - 0.11 }], 0.17, mats.galvSteel, 0, 0, z));
            [-MO, MO].forEach(function (x) {
                const f = Z.makeBoltedFlange(0.33, 0.06, 12, mats.galvSteel, mats.darkSteel);
                f.position.set(x, 0, z + 0.075);
                tf.add(f);
            });
            for (let i = 0; i < 24; i++) {
                const a = i / 24 * Math.PI * 2 + 0.06;
                tf.add(zroll(0.020, 0.03, mats.darkSteel, Math.cos(a) * (TR - 0.055), Math.sin(a) * (TR - 0.055), z + 0.095, 8));
            }
        });
        // 円板間のつなぎ筒・マンドレル軸受筒・中心筒・補強箱
        [-MO, MO].forEach(function (x) { tf.add(zroll(0.36, TL, mats.frameTeal, x, 0, (ZF + ZR) / 2, 36)); });
        tf.add(zroll(0.34, TL, mats.frameTeal, 0, 0, (ZF + ZR) / 2, 36), box(1.70, 0.30, TL - 0.03, mats.frameTeal, 0, 0, (ZF + ZR) / 2));
        [[0, 1.45], [0, -1.45], [0.95, 0.98], [-0.95, 0.98], [0.95, -0.98], [-0.95, -0.98]].forEach(function (c) { tf.add(zroll(0.085, TL, mats.galvSteel, c[0], c[1], (ZF + ZR) / 2, 18)); });
        // 旋回リングギヤ
        const gear = Z.makeGear(TR - 0.10, 0.10, 88, mats.darkSteel, mats.darkSteel);
        gear.position.z = ZR - 0.14;
        tf.add(gear);
        Z.compactGroup(tf);
        turretPivot.add(tf);
        const mandrels = [-1, 1].map(function (s) {
            const m = Z.createMandrel(mats, { radius: L.MANDREL_R, length: 1.36, backLen: 0.62, gripper: true });
            m.group.position.set(s * MO, 0, 0);
            turretPivot.add(m.group);
            return m;
        });
        const trCoils = [-1, 1].map(function (s) { return coilAt(turretPivot, s * MO, 0, 0); });
        // マンドレルに差し込んだスリーブ（V27）。コイルはこの上に巻かれ、払出しの時は一緒に抜ける
        const mandrelSleeves = [-1, 1].map(function (s) {
            const sg = new THREE.Group();
            sg.position.x = s * MO;
            turretPivot.add(sg);
            return Z.attachSleeve(mats, sg, L.SLEEVE.R);
        });
        const sleeveOn = [false, false];
        function setTrSleeves(list) {
            mandrelSleeves.forEach(function (show, i) { sleeveOn[i] = Boolean(list && list[i]); show(sleeveOn[i]); });
        }
        cr.add(turretPivot);

        // 固定側：受けローラー、旋回駆動、主減速機、電動機
        const ang = 38 * Math.PI / 180;
        const rr = 0.18;
        const PF = -L.TURRET_PIT.depth;     // 旋回ピットの床
        [ZF, ZR].forEach(function (z) {
            [-1, 1].forEach(function (s) {
                const x = CX + s * Math.sin(ang) * (TR + rr);
                const y = CY - Math.cos(ang) * (TR + rr);
                cf.add(zroll(rr, 0.15, mats.galvSteel, x, y, z, 32), zroll(rr + 0.03, 0.02, mats.galvSteel, x, y, z + 0.095, 32), zroll(0.06, 0.36, mats.darkSteel, x, y, z, 18));
                [-0.155, 0.155].forEach(function (dz) { cf.add(Z.makePlate([[-0.22, PF - y + 0.10], [0.22, PF - y + 0.10], [0.09, 0.11], [-0.09, 0.11]], 0.045, mats.darkSteel, x, y, z + dz)); });
                cf.add(box(0.62, 0.10, 0.36, mats.darkSteel, x, PF + 0.05, z));
            });
        });
        // 旋回ピット・ラッパーの縦ピット
        const pit = new THREE.Group();
        const TP = L.TURRET_PIT;
        const MP = L.MANDREL_PIT;
        const WP = L.WRAPPER_PIT;
        const conc = mats.concreteMat;
        pit.add(box(TP.x1 - TP.x0 + 0.24, 0.12, TP.z1 - TP.z0 + 0.12, conc, (TP.x0 + TP.x1) / 2, PF - 0.06, (TP.z0 + TP.z1) / 2 - 0.06));
        pit.add(box(TP.x1 - TP.x0 + 0.24, TP.depth - 0.02, 0.12, conc, (TP.x0 + TP.x1) / 2, PF / 2 - 0.01, TP.z0 - 0.06));
        [[TP.x0 - 0.06, TP.z1], [TP.x1 + 0.06, TP.z1 + 0.18]].forEach(function (w) { pit.add(box(0.12, TP.depth - 0.02, w[1] - TP.z0, conc, w[0], PF / 2 - 0.01, (TP.z0 + w[1]) / 2)); });
        // 空マンドレルの逃げの底。ラッパーが上がる所は開けておく
        pit.add(box(MP.x1 - WP.x1 + 0.12, 0.12, MP.z1 - MP.z0 + 0.12, conc, (WP.x1 + MP.x1 + 0.12) / 2, -MP.depth - 0.06, (MP.z0 + MP.z1) / 2 + 0.06));
        pit.add(box(WP.x1 - MP.x0, 0.12, -WP.z - MP.z0, conc, (MP.x0 + WP.x1) / 2, -MP.depth - 0.06, (MP.z0 - WP.z) / 2));
        pit.add(box(MP.x1 - MP.x0 + 0.12, MP.depth - 0.02, 0.12, conc, (MP.x0 + MP.x1) / 2 - 0.06, -MP.depth / 2 - 0.01, MP.z1 + 0.06));
        pit.add(box(0.12, MP.depth - 0.02, MP.z0 * -1 - WP.z, conc, MP.x0 - 0.06, -MP.depth / 2 - 0.01, (MP.z0 - WP.z) / 2));
        pit.add(box(MP.x0 - TP.x0, TP.depth - 0.02, 0.10, conc, (MP.x0 + TP.x0) / 2, PF / 2 - 0.01, TP.z1 + 0.05));
        // ラッパーの縦ピット。操作側は柱だけにして、地下から昇降台が見えるようにする
        const wmx = (WP.x0 + WP.x1) / 2;
        const ww = WP.x1 - WP.x0;
        pit.add(box(ww + 0.32, 0.12, WP.z * 2 + 0.32, conc, wmx, -WP.depth - 0.06, 0));
        pit.add(box(0.16, WP.depth, WP.z * 2 + 0.32, conc, WP.x0 - 0.08, -WP.depth / 2 - 0.01, 0));
        pit.add(box(0.16, WP.depth - MP.depth - 0.12, WP.z * 2 + 0.32, conc, WP.x1 + 0.08, -(WP.depth + MP.depth + 0.12) / 2, 0));
        pit.add(box(ww, WP.depth - TP.depth - 0.12, 0.16, conc, wmx, -(WP.depth + TP.depth + 0.12) / 2, -WP.z - 0.08));
        pit.add(box(MP.x0 - WP.x0, 0.70, 0.12, conc, (MP.x0 + WP.x0) / 2, -0.36, WP.z + 0.06), box(MP.x0 - WP.x0, TP.depth, 0.12, conc, (MP.x0 + WP.x0) / 2, PF / 2 - 0.01, -WP.z - 0.06));
        [-1, 1].forEach(function (s) { pit.add(box(MP.x0 - WP.x0, 0.02, 0.06, mats.hazardStripe, (MP.x0 + WP.x0) / 2, 0.006, s * (WP.z + 0.03))); });
        pit.add(box(0.06, 0.02, WP.z * 2 + 0.12, mats.hazardStripe, WP.x0 - 0.03, 0.006, 0));
        pit.add(box(MP.x1 - MP.x0, 0.02, 0.06, mats.hazardStripe, (MP.x0 + MP.x1) / 2, 0.006, MP.z1 + 0.03), box(TP.x1 - TP.x0, 0.02, 0.06, mats.hazardStripe, (TP.x0 + TP.x1) / 2, 0.006, TP.z0 - 0.03));
        Z.compactGroup(pit);
        cr.add(pit);
        const pa = Math.PI + 0.30;
        const px = CX + Math.cos(pa) * (TR + 0.16);
        const py = CY + Math.sin(pa) * (TR + 0.16);
        const pin = Z.makeGear(0.165, 0.12, 13, mats.brass, mats.brass);
        pin.position.set(px, py, ZR - 0.14);
        cf.add(pin, zroll(0.06, 0.50, mats.galvSteel, px, py, ZR - 0.34, 18), box(0.46, 0.50, 0.30, mats.frameBlue, px - 0.04, py, ZR - 0.52));
        const tm = Z.makeCoolingMotor(0.17, 0.42, mats.motorBody, mats.darkSteel);
        tm.position.set(px - 0.04, py, ZR - 0.92);
        cf.add(tm, box(0.52, py - 0.25, 0.86, mats.darkSteel, px - 0.04, (py - 0.25) / 2, ZR - 0.72));
        const gc = Z.buildGearcase(mats, { w: 3.10, h: 2.05, d: 0.95, shaftY: CY, bearingR: 0.42, mat: mats.frameBlue });
        gc.position.set(CX + 0.35, 0, -3.62);
        cf.add(gc, zroll(0.30, 0.62, mats.galvSteel, CX, CY, -2.86, 32), zroll(0.38, 0.16, mats.safetyYellow, CX, CY, -2.86, 36));
        [-0.85, 0.85].forEach(function (d) {
            const x = CX + 0.35 + d;
            const m = Z.makeCoolingMotor(0.50, 1.45, mats.motorBody, mats.darkSteel);
            m.position.set(x, 1.05, -5.60);
            cf.add(m, box(1.26, 0.14, 2.10, mats.darkSteel, x, 0.07, -5.52));
            [-0.38, 0.38].forEach(function (dx) { cf.add(box(0.24, 0.52, 1.40, mats.darkSteel, x + dx, 0.38, -5.60)); });
            cf.add(zroll(0.12, 0.70, mats.galvSteel, x, 1.05, -4.42, 24), zroll(0.23, 0.30, mats.darkSteel, x, 1.05, -4.46, 30), zroll(0.25, 0.05, mats.safetyYellow, x, 1.05, -4.46, 30));
        });
        // 回転継手・油圧集合配管
        cf.add(zroll(0.14, 0.30, mats.brass, CX, CY + 0.62, -4.24, 24));
        [-1, 1].forEach(function (s) { cf.add(Z.makeHose([[CX + s * 0.12, CY + 0.62, -4.34], [CX + s * 0.5, CY + 0.55, -4.50], [CX + s * 0.9, 1.9, -4.28], [CX + s * 0.95, 1.2, -4.16]], 0.022, mats.hoseRubber, 18)); });

        // 先端支持（操作側）。巻取側と、コイルカー側（払出側）に1台ずつ
        const support = Z.createOutboardSupport(mats, WY, -1, 0.45, undefined, undefined, mandrels[0].journalR);
        support.group.position.set(L.WIND_X, 0, 0.90);
        // コイルカー側は、コイルカーのピットと抜き出すコイルをよけて、支点を外へ離す
        const exitSupport = Z.createOutboardSupport(mats, EY, 1, 0, 1.55, 1.26, mandrels[0].journalR);
        exitSupport.group.position.set(L.EXIT_X, 0, 0.90);
        cr.add(support.group, exitSupport.group);

        // ベルトラッパー
        // 巻取側の真下のピットから上がり、左右のアームでマンドレルを抱き込む
        const wrapper = Z.createLiftBeltWrapper(mats, { reelY: WY, mandrelR: L.MANDREL_R, floorY: -L.WRAPPER_PIT.depth, railTop: L.WRAPPER_PIT.railTop });
        wrapper.group.position.set(L.WIND_X, 0, 0);
        tag(wrapper.group, 'pltcm_belt_wrapper');
        root.add(wrapper.group);

        // 尾端押えロール（払出し位置。満巻コイルの旋回範囲の外側から降りる）
        const EX = L.EXIT_X;
        const tailSnub = U.buildTailSnubber(cr, cf, EX, EY);
        const setSnubber = tailSnub.set;
        const snRoll = tailSnub.roll;
        setSnubber(0, R);
        Z.compactGroup(cf);
        cr.add(cf);
        tag(cr, 'pltcm_carousel_tr');
        root.add(cr);

        /**
         * カローゼル姿勢。angle 0〜1 で時計回り180°、belt 0〜0.5:上昇 0.5〜1:抱込、tip 1:巻取側の先端支持閉（コイルカー側は setExitTip）。
         * 旋回中はラッパーを退避・先端支持を開へ、太いコイルが巻取位置にあるときはラッパー上昇を禁止（インターロック）
         * コイルカーが払出し範囲から離れるまでは旋回しない（carBlocks）
         */
        let carBlocks = false;
        let carPulling = false;             // コイルカーが、上げたままリールの下から離れている
        const cpose = { angle: 0, belt: 0, tip: 1, exitTip: 0, wrapperAllowed: true };
        let exitTipWant = 0;
        /** コイルカー側の先端支持。旋回中と、コイルカーがコイルを抜き出している間は、必ず開いておく */
        function updateExitTip() {
            const moving = cpose.angle > 0.002 && cpose.angle < 0.998;
            cpose.exitTip = moving || carPulling ? 0 : exitTipWant;
            exitSupport.setOpen(1 - cpose.exitTip);
        }
        /** コイルカー側の先端支持 0=開（公転・払出し） / 1=閉（軸の先を下から支える） */
        function setExitTip(v) {
            exitTipWant = clamp01(v);
            updateExitTip();
            return cpose.exitTip;
        }
        // 安全ドア。指令 cmd と、動作から決まる条件（旋回中・ラッパー上昇中・コイル通過中）から開度を決める
        const doors = Z.buildPltcmCarouselDoors(root, mats);
        const doorCmd = [0, 0, 0];
        const sleeves = Z.buildPltcmSleeveUnit(root, mats);        // スリーブ挿入装置
        let coilInDoor = false;
        function updateDoors() {
            const moving = cpose.angle > 0.002 && cpose.angle < 0.998;
            doors.setDoors(cpose.belt > 0 || moving ? 0 : doorCmd[0], coilInDoor ? 1 : (moving ? 0 : doorCmd[1]), sleeves.state.inside ? 1 : (moving ? 0 : doorCmd[2]));
        }
        /** 安全ドアの開閉指令（0=閉 / 1=全開）。旋回中とラッパーが動いている間は開かず、コイル通過中は閉まらない */
        function setCarouselDoors(wrapperOpen, carOpen, sleeveOpen) {
            if (isFinite(sleeveOpen)) doorCmd[2] = clamp01(sleeveOpen);
            if (isFinite(wrapperOpen)) doorCmd[0] = clamp01(wrapperOpen);
            if (isFinite(carOpen)) doorCmd[1] = clamp01(carOpen);
            updateDoors();
            return doors.state;
        }
        /** manual=true（単独動作）では、コイルカーが塞いでいる間は今の角度のまま動かさない */
        function setCarouselPose(angle, belt, tip, manual) {
            const want = clamp01(angle);
            const held = carBlocks || sleeves.state.inside;         // コイルカーか、スリーブの供給台車が中にいる間
            const a = !held ? want : (manual ? cpose.angle : Math.round(want));
            const moving = a > 0.002 && a < 0.998;
            const wind = a > 0.5 ? 1 : 0;            // 巻取位置にあるマンドレル
            const rw = Math.max(trCoils[wind].getRadius(), sleeveOn[wind] ? L.SLEEVE.R : 0);
            const allowed = !moving && rw < 0.42 && !sleeves.state.inside;
            const b = allowed ? clamp01(belt === undefined ? 0 : belt) : 0;
            const t = moving || sleeves.state.inside ? 0 : clamp01(tip === undefined ? 1 : tip);
            turretPivot.rotation.z = TILT - a * Math.PI;
            support.setOpen(1 - t);
            wrapper.setPose(Math.min(1, b * 2), Math.max(0, b * 2 - 1), b, rw);
            cpose.angle = a; cpose.belt = b; cpose.tip = t; cpose.wrapperAllowed = allowed;
            updateExitTip();
            updateDoors();
            return cpose;
        }
        /** スリーブの台車を、扉の外の待機位置より先へ進めてよいか（旋回停止・ラッパー下降・先端支持 開・巻取側が空） */
        function sleeveReady(loaded) {
            const wind = cpose.angle > 0.5 ? 1 : 0;
            return (cpose.angle < 0.002 || cpose.angle > 0.998) && cpose.belt < 0.002 && cpose.tip < 0.002 && !trCoils[wind].getRadius() && !(sleeveOn[wind] && loaded);
        }
        /** スリーブ挿入装置の姿勢（pltcmSleeveBuilder.js の setPose と同じ指定） */
        function setSleevePose(o) {
            const r = sleeves.setPose(Object.assign({}, o, { ready: sleeveReady(o && o.loaded === true) }));
            updateDoors();
            return r;
        }
        /** 旋回角に応じたマンドレル中心（i=0:初期巻取側 / 1:初期払出側） */
        function mandrelCenter(i, angle) {
            const a = TILT - clamp01(angle) * Math.PI + (i ? 0 : Math.PI);
            return [CX + Math.cos(a) * MO, CY + Math.sin(a) * MO];
        }

        // ============================================================
        // 4. 出側コイルカー・ウォーキングビーム
        // ============================================================
        const ecRoot = new THREE.Group();
        const ecPit = new THREE.Group();
        Z.addCarPit(ecPit, mats, EX, -1.05, L.EXIT_PIT_Z1, L.PIT_DEPTH, L.PIT_HALF_W, { z0: L.EXIT_WB_Z - 0.62, z1: L.EXIT_WB_Z + 0.62, y: -0.52 }, { side: -1, z1: L.MANDREL_PIT.z1, y: -L.MANDREL_PIT.depth });
        Z.compactGroup(ecPit);
        const reach = Z.saddleApexFor(EY, R);
        const exitCar = Z.createCoilCar(mats, { pit: L.PIT_DEPTH, saddleLen: 1.0, reach: reach, top: Z.saddleApexFor(EY, L.SLEEVE.R), low: -0.55 });   // 旋回する空マンドレルの下で待てる低さ
        exitCar.group.position.x = EX;
        ecRoot.add(ecPit, exitCar.group);
        tag(ecRoot, 'pltcm_exit_coil_car');
        root.add(ecRoot);
        const exitCarCoil = Z.addCoilSleeve(mats, coilAt(root, EX, EY, 0), L.SLEEVE.R);
        /** 扱うコイルの半径。省略時や壊れた値は、満巻の大きさ */
        const carR = function (r) { return r > 0 && r < R ? Math.max(L.SLEEVE.R, r) : R; };
        /** 台車位置(0=巻取機下 / 1=検査リール)と昇降量(0=最下降 / 1=半径 coilR のコイルがリール芯高さ)。戻り値はコイル芯高さ */
        function setExitCarPose(_x, zNorm, liftNorm, coilR) {
            const z = L.INSPECTION_Z * clamp01(zNorm);
            exitCar.setZ(z);
            const table = exitCar.setTable(exitCar.low + (Z.saddleApexFor(EY, carR(coilR)) - exitCar.low) * clamp01(liftNorm));
            const y = table + carR(coilR) / Math.cos(Z.SADDLE_ANGLE);
            exitCarCoil.group.position.set(EX, y, z);
            // コイル（または上げたサドル）が抜出し口を通る間は、安全ドアを閉められない
            carBlocks = table > exitCar.low + 0.05 && z < L.CAR_CLEAR_Z;
            carPulling = carBlocks && z > 0.02;
            updateExitTip();
            coilInDoor = table > -0.25 && Math.abs(z - L.SAFETY_DOOR.car.z) < 0.70;
            updateDoors();
            return y;
        }
        /** コイル芯高さcyに対応する昇降量。coilR: コイルの半径（省略時は満巻） */
        function exitLiftFor(cy, coilR) { return clamp01((Z.saddleApexFor(cy, carR(coilR)) - exitCar.low) / (Z.saddleApexFor(EY, carR(coilR)) - exitCar.low)); }

        const ST = L.EXIT_STATIONS;
        const WZ = L.EXIT_WB_Z;
        const wbX0 = EX + L.PIT_HALF_W + 0.18;
        const wb = Z.createWalkingBeam(mats, {
            stations: ST, z: WZ, cy: L.CONVEYOR_CY, r: R, pitX0: wbX0, pitX1: L.EXIT_WB_X1, openStations: [0], parkAdvanced: true, advPin: 88.0
        });
        // 先頭受台はコイルカーピットをまたぐ片持ち式（サドルとビームが中央を通過できる）
        const st0 = new THREE.Group();
        [-0.50, 0.50].forEach(function (dz) {
            Z.addSkidBlocks(st0, mats, EX, WZ + dz, 0.18, L.CONVEYOR_CY, R, 0.10);
            st0.add(box(0.86, 0.11, 0.18, mats.frameTeal, EX + 0.815, 0.055, WZ + dz), box(0.95, 0.11, 0.18, mats.frameTeal, EX - 0.86, 0.055, WZ + dz));
            st0.add(box(0.34, 0.06, 0.34, mats.darkSteel, EX - 1.20, 0.03, WZ + dz));
        });
        Z.compactGroup(st0);
        wb.root.add(st0);
        tag(wb.root, 'pltcm_exit_wb');
        root.add(wb.root);
        const wbCoils = ST.map(function (x) { return Z.addCoilSleeve(mats, coilAt(root, x, L.CONVEYOR_CY, WZ), L.SLEEVE.R); });

        // ============================================================
        // 5. 抜取検査リール・検査台
        // ============================================================
        const IZ = L.INSPECTION_Z;
        const IY = L.INSPECTION_Y;
        const ip = new THREE.Group();
        const ipf = new THREE.Group();
        const IG = IZ + 0.10;       // 駆動部はコイルカーピット端壁の外側へ置く
        const igc = Z.buildGearcase(mats, { w: 1.06, h: 1.52, d: 0.86, shaftY: IY, bearingR: 0.28, mat: mats.frameBlue });
        igc.position.set(EX, 0, IG + 1.80);
        const im = Z.makeCoolingMotor(0.27, 0.66, mats.motorBody, mats.darkSteel);
        im.position.set(EX, 0.52, IG + 3.02);
        ipf.add(igc, im, box(0.70, 0.22, 0.90, mats.darkSteel, EX, 0.11, IG + 3.02), zroll(0.06, 0.60, mats.galvSteel, EX, 0.52, IG + 2.46, 18), zroll(0.13, 0.18, mats.safetyYellow, EX, 0.52, IG + 2.48, 24));
        ipf.add(zroll(0.16, 0.28, mats.safetyOrange, EX, IY, IG + 2.42, 28), zroll(0.06, 0.12, mats.brass, EX, IY, IG + 2.60, 18));
        Z.compactGroup(ipf);
        ip.add(ipf);
        const inspDrum = new THREE.Group();
        inspDrum.position.set(EX, IY, IZ);
        const im1 = Z.createMandrel(mats, { radius: L.MANDREL_R, length: 1.36, backLen: 0.72, gripper: false });
        im1.group.rotation.y = Math.PI;
        inspDrum.add(im1.group);
        ip.add(inspDrum);
        tag(ip, 'pltcm_inspection_por');
        root.add(ip);
        const inspPorCoil = Z.addCoilSleeve(mats, coilAt(root, EX, IY, IZ), L.SLEEVE.R);

        const tb = new THREE.Group();
        const tbF = new THREE.Group();
        const TX = L.INSPECTION_TABLE_X;
        const TY = 1.02;
        const x0 = TX - 1.95;
        const x1 = TX + 1.95;
        // 口出し兼ピンチロール
        const pinX = x0 - 0.10;
        [-1, 1].forEach(function (s) {
            tb.add(zroll(0.09, 1.40, s > 0 ? mats.rubberBelt : mats.chromeRoll, pinX, TY + s * 0.097, IZ, 24));
            tbF.add(Z.makePlate([[-0.17, 0], [0.17, 0], [0.13, TY + 0.42], [-0.13, TY + 0.42]], 0.07, mats.industrialGreenSteel, pinX, 0, IZ + s * 0.80), post(0.04, 0.22, mats.safetyOrange, pinX, TY + 0.50, IZ + s * 0.76, 16));
        });
        tbF.add(box(0.12, 0.10, 1.60, mats.industrialGreenSteel, pinX, TY + 0.36, IZ));
        // ローラーテーブルと白色検査面
        [-0.76, 0.76].forEach(function (dz) {
            tbF.add(box(x1 - x0 - 0.3, 0.18, 0.09, mats.industrialGreenSteel, TX + 0.15, TY - 0.16, IZ + dz));
            [x0 + 0.42, TX + 0.1, x1 - 0.12].forEach(function (x) { tbF.add(box(0.11, TY - 0.24, 0.11, mats.industrialGreenSteel, x, (TY - 0.24) / 2, IZ + dz), box(0.24, 0.03, 0.24, mats.darkSteel, x, 0.015, IZ + dz)); });
        });
        for (let x = x0 + 0.32; x < x1; x += 0.36) tbF.add(zroll(0.045, 1.44, mats.galvSteel, x, TY - 0.052, IZ, 16));
        tbF.add(box(x1 - x0 - 0.5, 0.015, 1.40, mats.lineWhite, TX + 0.15, TY - 0.12, IZ));
        // 検査照明（門形・線状光源）と作業者ステップ、カメラ走査ヘッド
        [x0 + 0.55, x1 - 0.25].forEach(function (x) { [-0.90, 0.90].forEach(function (dz) { tbF.add(box(0.08, 2.55, 0.08, mats.frameBlue, x, 1.275, IZ + dz)); }); tbF.add(box(0.09, 0.09, 1.90, mats.frameBlue, x, 2.56, IZ)); });
        [-0.42, 0.42].forEach(function (dz) { tbF.add(box(x1 - x0 - 0.6, 0.07, 0.10, mats.frameBlue, TX + 0.15, 2.52, IZ + dz), box(x1 - x0 - 0.9, 0.05, 0.20, mats.lineWhite, TX + 0.15, 2.46, IZ + dz)); });
        tbF.add(box(0.26, 0.20, 1.10, mats.darkSteel, TX + 0.1, 2.36, IZ), box(0.05, 0.05, 1.86, mats.galvSteel, TX + 0.1, 2.50, IZ));
        [-1, 1].forEach(function (s) { tbF.add(box(3.0, 0.05, 0.62, mats.checkerPlate || mats.galvSteel, TX + 0.2, 0.17, IZ + s * 1.22), box(2.9, 0.15, 0.05, mats.safetyYellow, TX + 0.2, 0.08, IZ + s * 1.50)); });
        const pc = Z.makeControlBox(0.62, 1.25, 0.36, mats, mats.ledGreen);
        pc.position.set(x1 + 0.45, 0, IZ + 1.0);
        tbF.add(pc);
        Z.compactGroup(tbF);
        tb.add(tbF);
        tag(tb, 'pltcm_inspection_table');
        root.add(tb);
        const inspStrip = Z.createStrip(mats, 8, 0.010, 1.20);
        inspStrip.mesh.name = 'pltcm_strip_inspection';
        inspStrip.mesh.visible = false;
        inspStrip.mesh.position.z = IZ;
        root.add(inspStrip.mesh);
        /** span 0〜1: 検査台上へ引き出した長さ、angle: 検査リール回転角 */
        function setInspectionPose(span, angle) {
            const p = clamp01(span);
            const a = Number(angle);
            inspDrum.rotation.z = isFinite(a) ? a : 0;
            inspPorCoil.mesh.rotation.z = inspDrum.rotation.z;
            const on = p > 0.02 && inspPorCoil.getRadius() > 0.3;
            inspStrip.mesh.visible = on;
            if (!on) return;
            const t = Z.upperTangent(EX, IY, inspPorCoil.getRadius() + 0.004, pinX, TY);
            const lead = Math.min(1, p / 0.25);
            const list = [t, [t[0] + (pinX - t[0]) * lead, t[1] + (TY - t[1]) * lead]];
            if (p > 0.25) list.push([pinX + (x1 - pinX) * (p - 0.25) / 0.75, TY]);
            inspStrip.setPoints(list);
        }

        // ============================================================
        // 6. 出側天井クレーン・運転室
        // ============================================================
        const crane = Z.createCoilCrane(mats, { x: ST[3], z: WZ, yLow: L.CONVEYOR_CY, yHigh: 5.4, railY: 9.72, z0: -13.2, z1: 14.2 });
        Z.addCoilSleeve(mats, crane.coil, L.SLEEVE.R);
        tag(crane.group, 'pltcm_exit_crane');
        root.add(crane.group);
        const carrier = Z.createCoilCarrier(mats, L.CONVEYOR_CY, L.COIL_R);
        carrier.group.position.set(L.CARRIER_OUT_X, 0, WZ);
        Z.addCoilSleeve(mats, carrier.coil, L.SLEEVE.R);
        tag(carrier.group, 'pltcm_coil_shuttle');
        root.add(carrier.group);
        Z.addShuttleTrack(root, mats, { x0: L.CARRIER_OUT_X - 1.35, x1: L.BUILDING.xMax - 0.25, z: WZ, stop: L.CARRIER_OUT_X, id: 'pltcm_coil_shuttle' });

        U.buildOperatorPulpit(L.PULPIT.x, L.PULPIT.y, L.PULPIT.z, 5.4, 3.0, -1, 'pltcm_pulpit');

        // ============================================================
        // 7. 圧延部〜カローゼルの連続帯鋼
        // ============================================================
        const cut = 75.6;
        const mill = Z.createStrip(mats, 200);
        mill.mesh.name = 'pltcm_strip_mill';
        const millPath = Z.solveStripPath([P(L.LOOPERS.pre.x1, 0.25), ctx.riserCorner].concat(tcm.br6, [P(cut, PASS)]));
        mill.setPoints(millPath);
        const tail = Z.createStrip(mats, 110);
        tail.mesh.name = 'pltcm_strip_tr';
        root.add(mill.mesh, tail.mesh);
        ctx.mainStrips.push(mill, tail);
        const holdRoll = RL(hx, PASS + HR + HT, HR + HT, 1);
        const deflRoll = RL(D.x, D.y, DR + HT, -1);

        const trimPath = Z.trimStripPath;
        let trLine = null;          // 今の、デフロール〜コイルの帯鋼（板破断で使う）
        /**
         * デフロール〜コイルの帯鋼。o: { mandrel:0|1, radius, angle, head }
         * head(0〜1) は新しい先端が通板されている割合（1=巻付き済み）、tail(0〜1) は切断した尾端が抜けた割合
         */
        function setTrLine(o) {
            const q = o || {};
            const i = q.mandrel ? 1 : 0;
            const n = Number(q.radius);
            const r = isFinite(n) ? Math.max(L.MANDREL_R, Math.min(0.88, n)) : L.MANDREL_R;
            const c = mandrelCenter(i, q.angle);
            const coilRoll = RL(c[0], c[1], r + 0.004, -1);
            // 旋回中でコイルが高い間は、帯鋼が押えロールから直接上がり、デフロールから離れる
            const up = Z.circleTangent(holdRoll, coilRoll);
            const yAt = up.p[1] + (up.q[1] - up.p[1]) * (D.x - up.p[0]) / (up.q[0] - up.p[0]);
            const items = [P(cut, PASS), holdRoll].concat(yAt > PASS ? [] : [deflRoll], [coilRoll, P(c[0] + 0.30, c[1] - 3)]);
            const list = Z.solveStripPath(items);
            // 最後の仮想点への接線を除き、コイル外周へ少し巻き付けたところで止める
            const a0 = list.findIndex(function (p) { return Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - r - 0.004) < 1e-4; });
            const cutList = a0 >= 0 ? list.slice(0, Math.min(list.length - 1, a0 + 4)) : list;
            const k = Number(q.tail);
            trLine = { mandrel: i, attached: !(k > 0) && !(Number(q.head) < 0.999), points: cutList, c: c, r: r + 0.004 };
            if (k > 0) tail.setPoints(trimPath(cutList.slice().reverse(), 1 - clamp01(k)).reverse());
            else tail.setPoints(trimPath(cutList, isFinite(q.head) ? q.head : 1));
            return cutList;
        }
        setTrLine({ mandrel: 0, radius: L.MANDREL_R, angle: 0, head: 1 });
        setCarouselPose(0, 0, 1);
        setExitCarPose(0, 0, 0);

        return Object.assign({}, tcm, {
            fsDrumU: fsDrumU,
            fsDrumL: fsDrumL,
            turretPivot: turretPivot,
            mandrels: mandrels,
            trCoils: trCoils,
            support: support,
            exitSupport: exitSupport,
            setExitTip: setExitTip,
            wrapper: wrapper,
            setSnubber: setSnubber,
            snRoll: snRoll,
            setCarouselPose: setCarouselPose,
            setCarouselDoors: setCarouselDoors,
            sleeveUnit: sleeves,
            setSleevePose: setSleevePose,
            setTrSleeves: setTrSleeves,
            carouselDoors: doors,
            isCarouselFree: function () { return !carBlocks; },
            shearUnits: shearUnits,
            getCarouselState: function () { return Object.assign({}, cpose, wrapper.getState()); },
            mandrelCenter: mandrelCenter,
            exitCar: exitCar,
            exitCarCoil: exitCarCoil,
            setExitCarPose: setExitCarPose,
            exitLiftFor: exitLiftFor,
            exitWb: wb,
            exitWbCoils: wbCoils,
            inspDrum: inspDrum,
            inspPorCoil: inspPorCoil,
            setInspectionPose: setInspectionPose,
            exitCrane: crane,
            carrier: carrier,
            setTrLine: setTrLine,
            /** 板破断の造形。kit の表示中は、圧延機の中の元の板を隠す */
            stripBreak: Z.createStripBreak(root, mats, { line: 'pltcm', path: millPath, width: 1.2 }),
            hideMillStrip: function (flag) { mill.mesh.visible = !flag; if (flag) tail.mesh.visible = false; },
            /** 張力リールへ向かう帯鋼。mandrel: 巻き取っている軸、attached: 板がコイルにつながっている時 true */
            getTrLine: function () { return { mandrel: trLine.mandrel, attached: trLine.attached && tail.mesh.visible }; },
            /** 圧延機の手前から、巻き取り中のコイルに触れる所までの通り道と、そのリール */
            getBreakPath: function () {
                return { points: millPath.concat(trLine.points.slice(1)), reel: { c: trLine.c, r: trLine.r, spin: -1 } };
            },
            setTailVisible: function (v) { tail.mesh.visible = Boolean(v); }
        });
    }

    global.ZRM.buildPltcmMillAndDelivery = buildPltcmMillAndDelivery;
})(window);
