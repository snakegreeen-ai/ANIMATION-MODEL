/**
 * V7 コイル搬送システムキット（PLTCM入側 / CGL入側・出側 共用）
 * ・横行トランスファーカー（浅いピット・跳上げレール橋）とピット走行コイルカー2台
 * ・入側一式：クレーン／シャトル台車／ウォーキングビーム／自動バンドカッター
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    /**
     * リール2基とコンベヤ端をつなぐ搬送装置。
     * o: { reels:[{x,y},{x,y}], stationX:コンベヤとの受渡し位置, wbSide:コンベヤの向き(-1上流/+1下流),
     *      trench, z, cy, r, half, pitDepth, ids:{transfer,cars} }
     */
    function createTransferSystem(root, mats, U, o) {
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const coilAt = U.coilAt;
        const WZ = o.z;
        const CY = o.cy;
        const R = o.r;
        const T = o.trench;
        const RZ = [WZ - 0.80, WZ + 0.80];
        const half = o.half;
        const porX = o.reels.map(function (r) { return r.x; });
        const open1 = o.wbSide > 0;                          // コンベヤが下流端(+X)につながる場合
        const trRoot = new THREE.Group();
        const trS = new THREE.Group();
        const pitHoles = porX.map(function (x) { return { x0: x - half - 0.18, x1: x + half + 0.18, z0: T.z0 - 1, z1: T.z1 + 1 }; });
        Z.tileFloor(T.x0 - 0.2, T.x1 + 0.2, T.z0 - 0.15, T.z1 + 0.15, pitHoles, function (w, d, x, z) { trS.add(box(w, 0.10, d, mats.concreteMat, x, -T.depth - 0.05, z)); });
        Z.tileFloor(T.x0 - 0.2, T.x1 + 0.2, T.z0, T.z0 + 1, pitHoles, function (w, d, x) {
            [T.z0 - 0.075, T.z1 + 0.075].forEach(function (z) {
                trS.add(box(w, T.depth, 0.15, mats.concreteMat, x, -T.depth / 2 - 0.02, z), box(w, 0.02, 0.08, mats.hazardStripe, x, 0.006, z));
            });
        });
        trS.add(box(0.15, T.depth, T.z1 - T.z0 + 0.3, mats.concreteMat, open1 ? T.x0 - 0.075 : T.x1 + 0.075, -T.depth / 2 - 0.02, (T.z0 + T.z1) / 2));
        [[T.z0 - 0.05, WZ - 0.66], [WZ + 0.66, T.z1 + 0.05]].forEach(function (s) {
            trS.add(box(0.15, T.depth, s[1] - s[0], mats.concreteMat, open1 ? T.x1 + 0.075 : T.x0 - 0.075, -T.depth / 2 - 0.02, (s[0] + s[1]) / 2));
        });
        function rail(x0, x1, z) {
            const w = x1 - x0;
            const c = (x0 + x1) / 2;
            trS.add(box(w, 0.045, 0.060, mats.galvSteel, c, T.railTop - 0.0225, z), box(w, 0.05, 0.13, mats.darkSteel, c, T.railTop - 0.07, z));
        }
        const gap = 0.44;
        rail(T.x0 + 0.1, porX[0] - gap, RZ[0]);
        rail(porX[0] + gap, porX[1] - gap, RZ[0]);
        rail(porX[1] + gap, T.x1 - 0.1, RZ[0]);
        rail(T.x0 + 0.1, T.x1 - 0.1, RZ[1]);
        porX.forEach(function (x) { trS.add(box(half * 2 + 0.2, 0.16, 0.12, mats.structureSteel, x, T.railTop - 0.17, RZ[1])); });
        // 走行給電レールと停止位置検出器
        trS.add(box(T.x1 - T.x0 - 0.6, 0.06, 0.04, mats.safetyOrange, (T.x0 + T.x1) / 2, -0.16, T.z1 - 0.04));
        [o.stationX, porX[0], porX[1]].forEach(function (x) { trS.add(box(0.10, 0.12, 0.08, mats.hoseRubber, x + 1.25, -0.40, T.z1 - 0.10)); });
        Z.compactGroup(trS);
        trRoot.add(trS);
        // 跳上げレール橋（左右2枚・小型油圧で起立）
        const leaves = porX.map(function (x) {
            return [-1, 1].map(function (s) {
                const g = new THREE.Group();
                g.position.set(x + s * gap, T.railTop - 0.06, RZ[0]);
                g.add(box(gap - 0.012, 0.045, 0.060, mats.galvSteel, -s * gap / 2, 0.0375, 0), box(gap - 0.012, 0.05, 0.13, mats.safetyYellow, -s * gap / 2, -0.01, 0));
                g.add(zroll(0.030, 0.20, mats.darkSteel, 0, 0, 0, 16));
                Z.compactGroup(g);
                trRoot.add(g);
                return { g: g, s: s };
            });
        });
        const transferCar = new THREE.Group();
        transferCar.add(Z.createTransferCar(mats, WZ, CY, R, T.railTop));
        transferCar.position.x = o.stationX;
        trRoot.add(transferCar);
        tag(trRoot, o.ids.transfer);
        root.add(trRoot);
        const transferCoil = coilAt(o.stationX, CY, WZ);

        const carsRoot = new THREE.Group();
        const carPits = new THREE.Group();
        const reach = o.reels.map(function (r) { return Z.saddleApexFor(r.y, R); });
        const smooth = function (k) { return k * k * (3 - 2 * k); };
        const scan = o.ids.reelPhoto ? Z.REEL_PHOTO_SCAN : 0;       // 高さ用の PHOTO CELL で測り始める高さ（入側だけ）
        const waitAt = o.ids.reelPhoto ? 1 - o.photoZ.height / WZ : 0;
        const clear = reach.map(function (v) { return Math.max(v, v + scan, Z.saddleApexFor(CY, R) + 0.08); });       // 横行台車の受け台を越える高さ
        /**
         * 上げきった時の受け台の高さ。横行台車から離れた後に、前進しながら測り始めの高さまで下ろす。
         * align: 測りながらリールの芯まで上げた割合（0〜1）。省略時は、一時停止する位置より先で合わせる
         */
        const topAt = function (i, zn, align) {
            const a = isFinite(align) ? clamp01(align) : (scan ? smooth(clamp01((zn - waitAt - 0.01) / 0.08)) : 1);
            return clear[i] + (reach[i] + scan * (1 - a) - clear[i]) * smooth(clamp01((zn - 0.26) / 0.13));
        };
        const cars = porX.map(function (x, i) {
            Z.addCarPit(carPits, mats, x, -1.05, T.z1, o.pitDepth, half, { z0: T.z0, z1: T.z1, y: -T.depth });
            const car = Z.createCoilCar(mats, { pit: o.pitDepth, saddleLen: 1.0, reach: clear[i], low: scan < 0 ? -0.76 : -0.68 });
            car.group.position.x = x;
            carsRoot.add(car.group);
            return car;
        });
        Z.compactGroup(carPits);
        carsRoot.add(carPits);
        tag(carsRoot, o.ids.cars);
        root.add(carsRoot);
        const carCoils = porX.map(function (x) { return coilAt(x, CY, WZ); });
        // リールへ差し込む時の高さ・幅・奥行きを測る PHOTO CELL（入側だけ）
        const reelPhoto = o.ids.reelPhoto ? o.reels.map(function (r, i) {
            return Z.createReelPhotoCells(root, mats, { id: o.ids.reelPhoto, x: r.x, reelY: r.y, r: R, zHeight: o.photoZ.height, zWidth: o.photoZ.width, coil: carCoils[i], width: 1.24 });
        }) : [];
        Z.mergeParallelGroups(reelPhoto.map(function (p) { return p.fixed; }));      // 動かない支柱は1組にまとめて描く

        /** 横行台車上のコイルに受け台が触れる昇降量（0〜1） */
        const carTouch = cars.map(function (c, i) { return (Z.saddleApexFor(CY, R) - c.low) / (clear[i] - c.low); });
        /** 0=受取位置(コンベヤ列) / 1=リール芯。lift 0=最下降 / 1=上げきり。align は topAt を参照 */
        function setCarPose(i, zNorm, liftNorm, align) {
            const zn = clamp01(zNorm);
            const ln = clamp01(liftNorm);
            const car = cars[i];
            const z = WZ * (1 - zn);
            car.setZ(z);
            const table = car.setTable(car.low + (topAt(i, zn, align) - car.low) * ln);
            const carried = table + R / Math.cos(Z.SADDLE_ANGLE);
            const y = zn < 0.01 ? Math.max(CY, carried) : carried;
            carCoils[i].group.position.set(porX[i], y, z);
            // マストが横行レールを横切る区間だけレール橋を起立させる
            const open = clamp01((WZ - z) / 0.16) * clamp01((z - (RZ[0] - 0.80)) / 0.16);
            leaves[i].forEach(function (lf) { lf.g.rotation.z = -lf.s * open * Math.PI / 2; });
            return { z: z, y: y, onSaddle: carried >= y - 1e-6, bridgeOpen: open };
        }

        // 行程の終端は、コンベヤ端から遠い方のリール正面
        const span = [o.reels[0].x - o.stationX, o.reels[1].x - o.stationX].reduce(function (a, b) { return Math.abs(b) > Math.abs(a) ? b : a; });
        return {
            transferCar: transferCar,
            transferCoil: transferCoil,
            carCoils: carCoils,
            reelPhoto: reelPhoto,
            cars: cars,
            carTouch: carTouch,
            setCarPose: setCarPose,
            /** コイル芯高さcyに対応する昇降量 */
            liftFor: function (i, cy) { return clamp01((Z.saddleApexFor(cy, R) - cars[i].low) / (clear[i] - cars[i].low)); },
            /** 横行位置 0=コンベヤ端 / 1=遠い方のリール前。reelNorm はリール1・2の正面に当たる値 */
            reelNorm: porX.map(function (x) { return (x - o.stationX) / span; }),
            setTransfer: function (norm) {
                const x = o.stationX + span * clamp01(norm);
                transferCar.position.x = x;
                transferCoil.group.position.x = x;
                return x;
            }
        };
    }

    /** 入側のコイル搬送一式。L は座標定義（PLTCM_LAYOUT / CGL_LAYOUT）、ids は機器ID */
    function buildEntryHandling(root, mats, U, L, ids) {
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const tag = Z.tagEquipment;
        const coilAt = U.coilAt;
        const ST = L.ENTRY_STATIONS;
        const WZ = L.ENTRY_WB_Z;
        const CY = L.CONVEYOR_CY;
        const R = L.COIL_R;

        const crane = Z.createCoilCrane(mats, { x: L.CARRIER_IN_X, z: WZ, yLow: CY, yHigh: 5.6, railY: 9.72, z0: -13.2, z1: 14.2 });
        tag(crane.group, ids.crane);
        root.add(crane.group);
        const carrier = Z.createCoilCarrier(mats, L.CONVEYOR_CY, L.COIL_R);
        carrier.group.position.set(L.CARRIER_IN_X, 0, WZ);
        const shuttleId = ids.yard.replace('_coil_yard', '_coil_shuttle');
        tag(carrier.group, shuttleId);
        root.add(carrier.group);
        Z.addShuttleTrack(root, mats, { x0: L.BUILDING.xMin + 0.25, x1: L.CARRIER_IN_X + 1.04, z: WZ, id: shuttleId });

        const wb = Z.createWalkingBeam(mats, {
            stations: ST, z: WZ, cy: CY, r: R, pitX0: ST[0] - 1.4, pitX1: L.TRENCH.x0, openStations: [3], crankEnd: -0.52
        });
        tag(wb.root, ids.wb);
        root.add(wb.root);
        const wbCoils = [0, 1, 2, 3].map(function (i) { return coilAt(ST[i], CY, WZ); });

        // 自動バンドカッター（第3ステーション上の門形・走行横行ヘッド）
        const BX = ST[2];
        const CUT_HOME = 2.76;      // 送り中のコイル上端(2.25)に当たらない待機高さ
        const bc = new THREE.Group();
        const bcF = new THREE.Group();
        [-1.32, 1.32].forEach(function (dz) {
            [-0.42, 0.42].forEach(function (dx) {
                bcF.add(box(0.16, 3.05, 0.16, mats.frameBlue, BX + dx, 1.525, WZ + dz), box(0.34, 0.03, 0.34, mats.darkSteel, BX + dx, 0.015, WZ + dz));
            });
            bcF.add(box(1.00, 0.14, 0.14, mats.frameBlue, BX, 1.9, WZ + dz), box(1.00, 0.20, 0.18, mats.frameBlue, BX, 3.02, WZ + dz));
        });
        [-0.30, 0.30].forEach(function (dx) { bcF.add(box(0.14, 0.24, 2.80, mats.frameBlue, BX + dx, 3.20, WZ), box(0.05, 0.05, 2.60, mats.galvSteel, BX + dx, 3.345, WZ)); });
        bcF.add(box(0.75, 0.62, 0.65, mats.darkSteel, BX + 0.72, 0.31, WZ + 1.62), box(0.72, 0.04, 0.62, mats.galvSteel, BX + 0.72, 0.63, WZ + 1.62)); // 切断バンド回収箱
        const bcp = Z.makeControlBox(0.6, 1.3, 0.35, mats, mats.ledGreen);
        bcp.position.set(BX - 0.85, 0, WZ + 1.75);
        bcF.add(bcp);
        const cutterHead = new THREE.Group();
        const ch = new THREE.Group();
        ch.add(box(0.20, 1.50, 0.18, mats.safetyOrange, 0, 0.52, 0), box(0.06, 1.44, 0.03, mats.galvSteel, 0, 0.52, 0.105));
        const cm = Z.makeCoolingMotor(0.085, 0.22, mats.motorBody, mats.darkSteel);
        cm.position.set(BX + 0.27, 3.60, WZ);
        // 走行台（門形の案内レール上）と昇降用減速機
        [-0.13, 0.13].forEach(function (dz) { bcF.add(box(0.80, 0.14, 0.05, mats.safetyOrange, BX, 3.44, WZ + dz)); });
        [-0.30, 0.30].forEach(function (dx) { bcF.add(box(0.20, 0.14, 0.40, mats.safetyOrange, BX + dx, 3.44, WZ)); });
        bcF.add(cm, box(0.14, 0.20, 0.24, mats.frameBlue, BX - 0.24, 3.61, WZ));
        // バンド押え爪・せん断刃・巻取リール
        [-0.13, 0.13].forEach(function (x) { ch.add(box(0.05, 0.20, 0.16, mats.galvSteel, x, -0.32, 0), box(0.10, 0.05, 0.18, mats.brass, x, -0.42, 0)); });
        ch.add(box(0.34, 0.14, 0.22, mats.safetyOrange, 0, -0.18, 0), box(0.03, 0.18, 0.14, mats.chromeRoll, 0, -0.33, 0));
        ch.add(zroll(0.11, 0.05, mats.galvSteel, -0.24, 0.10, 0.02, 24), zroll(0.13, 0.012, mats.safetyYellow, -0.24, 0.10, 0.052, 24));
        Z.compactGroup(ch);
        Z.compactGroup(bcF);
        cutterHead.add(ch);
        cutterHead.position.set(BX, CUT_HOME, WZ);
        const cutterWheel = zroll(0.05, 0.10, mats.brass, 0.24, -0.20, 0, 16);
        cutterHead.add(cutterWheel);
        bc.add(bcF, cutterHead);
        tag(bc, ids.cutter);
        root.add(bc);

        const ts = createTransferSystem(root, mats, U, {
            reels: [L.POR1, L.POR2], stationX: ST[3], wbSide: -1, trench: L.TRENCH, z: WZ, cy: CY, r: R,
            half: L.PIT_HALF_W, pitDepth: L.ENTRY_PIT_DEPTH, ids: ids, photoZ: L.ENTRY_LINE.REEL_PHOTO
        });
        return Object.assign(ts, {
            crane: crane,
            carrier: carrier,
            wb: wb,
            wbCoils: wbCoils,
            cutterHead: cutterHead,
            cutterWheel: cutterWheel,
            cutterHomeY: CUT_HOME
        });
    }

    // ------------------------------------------------------------
    // ウォーキングビームの1サイクルとコイル位置（入側・出側共通）
    // ------------------------------------------------------------
    /** 入側。上昇(〜.20)→前進(〜.55)→下降(〜.75)→後退(〜1) */
    function entryPhase(p) {
        const c = Z.clamp01(p);
        if (c < 0.20) return { lift: c / 0.20, adv: 0, carry: 0 };
        if (c < 0.55) return { lift: 1, adv: (c - 0.20) / 0.35, carry: (c - 0.20) / 0.35 };
        if (c < 0.75) return { lift: 1 - (c - 0.55) / 0.20, adv: 1, carry: 1 };
        return { lift: 0, adv: 1 - (c - 0.75) / 0.25, carry: 1 };
    }
    /** 出側。待機時は前進側。後退→上昇→前進→下降。1=待機（送り終えたコイルは次の受台の番号で扱う） */
    function exitPhase(p) {
        const c = Z.clamp01(p);
        if (c >= 1) return { lift: 0, adv: 1, carry: 0 };
        if (c < 0.25) return { lift: 0, adv: 1 - c / 0.25, carry: 0 };
        if (c < 0.45) return { lift: (c - 0.25) / 0.20, adv: 0, carry: 0 };
        if (c < 0.80) return { lift: 1, adv: (c - 0.45) / 0.35, carry: (c - 0.45) / 0.35 };
        return { lift: 1 - (c - 0.80) / 0.20, adv: 1, carry: 1 };
    }
    /** 受台上のコイルを配置する。first 以降（最終受台を除く）がビームと一緒に動く */
    function placeCoils(coils, st, cy, coilR, pitch, r, phase, present, widths, first) {
        for (let i = 0; i < coils.length; i++) {
            const on = Boolean(present && present[i]);
            coils[i].setRadius(on ? coilR : 0);
            if (!on) continue;
            const moving = i >= first && i < st.length - 1;
            coils[i].group.position.set(st[i] + (moving ? phase.carry * pitch : 0), cy + (moving ? r.lift : 0), coils[i].group.position.z);
            if (widths && isFinite(widths[i])) coils[i].group.scale.z = widths[i];
        }
    }

    Z.conveyorMotion = Object.freeze({ entryPhase: entryPhase, exitPhase: exitPhase, placeCoils: placeCoils });
    Z.createTransferSystem = createTransferSystem;
    Z.buildEntryHandling = buildEntryHandling;
})(window);
