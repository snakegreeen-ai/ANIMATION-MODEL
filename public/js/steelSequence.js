/**
 * V11 製銑・製鋼 工程の動き
 * 1周の通し時刻から、コークス・溶銑・溶鋼・鋳片と全機械の姿勢を決める（同じ時刻なら必ず同じ姿勢になる）。
 * 高炉の装入物・連続鋳造の鋳片は1周を通して止まらずに動く。取鍋は2個を1周ごとに交代で使う
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function createSteelSequence(model, buildSteps) {
        const Z = global.ZRM;
        const L = Z.STEEL_LAYOUT;
        const KT = Z.keyTrack;
        const steps = buildSteps();
        const TL = KT.timeline(steps);
        const at = TL.at;
        const C = TL.total;
        const PI = Math.PI;
        const clamp01 = KT.clamp01;
        const ramp = function (t, a, b) { return KT.smooth(clamp01((t - a) / (b - a))); };
        const line = function (t, a, b) { return clamp01((t - a) / (b - a)); };
        /** [工程, 工程内の割合, 値, 'l'] の表から時間軸を作る */
        const keys = function (list) { return KT.track(list.map(function (q) { return q[3] ? [at(q[0], q[1]), q[2], q[3]] : [at(q[0], q[1]), q[2]]; })); };
        const S0 = steps[0].type;
        const SE = steps[steps.length - 1].type;

        // ------------------------------------------------------------
        // 1. コークス炉
        // ------------------------------------------------------------
        const K = model.coke;
        const H = L.COKE.half;
        const HOME = -3.1;
        const FAR = H + 1.33;
        const carX = keys([[S0, 0.10, K.towerX], [S0, 0.36, K.chargeX], [S0, 0.74, K.chargeX], [S0, 1, K.towerX]]);
        const coal = keys([[S0, 0.42, 1], [S0, 0.70, 0], ['cast', 0.2, 0], ['cast', 0.9, 1, 'l']]);
        const showT = keys([[S0, 0, 1040], [S0, 0.42, 1040], [S0, 0.72, 420], [SE, 1, 1040, 'l']]);
        const door = keys([['push', 0.05, 0], ['push', 0.15, 1], ['push', 0.83, 1], ['push', 0.95, 0]]);
        const ram = keys([['push', 0.18, HOME], ['push', 0.55, FAR, 'l'], ['push', 0.60, FAR], ['push', 0.80, HOME]]);
        const qcX = keys([['push', 0.16, K.pushX + 1.1], ['push', 0.55, K.pushX - 1.1, 'l'], ['push', 0.72, K.quenchX], ['bf_charge', 0.15, K.quenchX], ['bf_charge', 0.40, K.wharfX], ['bf_charge', 0.72, K.wharfX], ['bf_charge', 0.95, K.pushX + 1.1]]);
        const qcK = keys([['push', 0.24, 0], ['push', 0.56, 1, 'l'], ['bf_charge', 0.44, 1], ['bf_charge', 0.60, 0, 'l']]);
        const qcT = keys([['push', 0.60, 1020], ['push', 0.76, 980], ['bf_charge', 0.12, 160, 'l'], ['bf_charge', 0.70, 160], ['bf_charge', 0.98, 1020]]);
        const qcGate = keys([['bf_charge', 0.41, 0], ['bf_charge', 0.46, 1], ['bf_charge', 0.62, 1], ['bf_charge', 0.70, 0]]);
        const W1 = at('bf_charge', 0.60);
        const W0 = at('bf_charge', 0.45);
        /** ワーフに残るコークス。次の排出までにベルトコンベヤへ少しずつ送り出す */
        const wharf = function (t) { return t >= W0 && t <= W1 ? 0.04 + 0.96 * line(t, W0, W1) : 1 - 0.96 * ((t > W1 ? t - W1 : t + C - W1) / (C - (W1 - W0))); };

        // ------------------------------------------------------------
        // 2. 高炉
        // ------------------------------------------------------------
        const B = model.bf;
        const LAYERS = 6;                       // 1周で沈む層の数（整数にして継ぎ目をなくす）
        const skip = [
            keys([['bf_charge', 0.05, 0], ['bf_charge', 0.42, 1], ['bf_charge', 0.54, 1], ['bf_charge', 0.90, 0]]),
            keys([['bf_charge', 0.05, 1], ['bf_charge', 0.42, 0], ['bf_charge', 0.54, 0], ['bf_charge', 0.90, 1]])
        ];
        const skipOn = [
            function (t) { return t < at('bf_charge', 0.44) || t > at('cast', 0.5); },
            function (t) { return t > at('bf_charge', 0.48) && t < at('bf_charge', 0.93); }
        ];
        const feed = function (t) { return Math.max(ramp(t, at('bf_charge', 0.43), at('bf_charge', 0.47)) - ramp(t, at('bf_charge', 0.62), at('bf_charge', 0.66)), ramp(t, at('bf_charge', 0.92), at('bf_charge', 0.96)) - ramp(t, at('tap', 0.08), at('tap', 0.12))); };
        const TAP_ON = at('tap', 0.18);
        const TAP_OFF = at('tap', 0.89);
        const hearth = function (t) { return t >= TAP_ON && t <= TAP_OFF ? 3.0 - 0.9 * line(t, TAP_ON, TAP_OFF) : 2.1 + 0.9 * ((t > TAP_OFF ? t - TAP_OFF : t + C - TAP_OFF) / (C - (TAP_OFF - TAP_ON))); };
        const tapM = keys([['bf_charge', 0.90, 0], ['tap', 0.07, 1], ['tap', 0.19, 1], ['tap', 0.30, 0]]);
        const dig = keys([['tap', 0.07, 0], ['tap', 0.17, 1, 'l'], ['tap', 0.19, 0]]);
        const mud = keys([['tap', 0.74, 0], ['tap', 0.86, 1], ['hotmetal', 0.06, 1], ['hotmetal', 0.20, 0]]);
        const mudPush = keys([['tap', 0.86, 0], ['tap', 0.92, 1], ['tap', 0.97, 1], ['hotmetal', 0.03, 0]]);
        const flowK = keys([['tap', 0.18, 0], ['tap', 0.28, 1, 'l']]);
        const flowCut = keys([['tap', 0.89, 0], ['tap', 0.99, 1, 'l']]);
        const slagRun = keys([['tap', 0.36, 0], ['tap', 0.46, 1], ['tap', 0.80, 1], ['tap', 0.88, 0]]);
        const torX = keys([['hotmetal', 0.02, L.TORPEDO_BF_X], ['hotmetal', 0.26, L.TORPEDO_BOF_X], ['hotmetal', 0.74, L.TORPEDO_BOF_X], ['bof_charge', 0.30, L.TORPEDO_BF_X]]);
        const torR = keys([['hotmetal', 0.28, 0], ['hotmetal', 0.38, 1.45], ['hotmetal', 0.60, 1.72, 'l'], ['hotmetal', 0.72, 0]]);
        const torT = keys([['tap', 0.28, 950], ['tap', 0.42, 1430], ['hotmetal', 0.58, 1400], ['hotmetal', 0.80, 950]]);

        // ------------------------------------------------------------
        // 3. 溶銑鍋・脱硫・転炉への装入
        // ------------------------------------------------------------
        const V = model.bof;
        const P = L.PIT;
        const BT = V.ladleBottom;
        const pit = [P.x, -P.depth + 0.25 + BT, P.z];
        const POUR_ON = at('hotmetal', 0.375);
        const POUR_OFF = at('hotmetal', 0.605);
        const krK = keys([['hotmetal', 0.63, 0], ['hotmetal', 0.73, 1], ['bof_charge', 0.01, 1], ['bof_charge', 0.13, 0]]);
        const krD = keys([['hotmetal', 0.74, 0], ['hotmetal', 0.81, 1], ['hotmetal', 0.94, 1], ['bof_charge', 0.01, 0]]);
        const krS = keys([['hotmetal', 0.79, 0], ['hotmetal', 0.96, PI * 16]]);
        const HOOK = [0.45, -0.20];             // 吊り具を鍋の軸の下へ差し込む時のずれ
        const LIP = [-0.05, 7.78];              // 溶銑を注ぐ間、鍋の口を保つ位置
        const hmTilt = keys([['bof_charge', 0.50, 0], ['bof_charge', 0.55, 0.45], ['bof_charge', 0.78, 1.60, 'l'], ['bof_charge', 0.90, 0]]);
        const HM_END = at('bof_charge', 0.78);
        const HM_LIFT = at('bof_charge', 0.25);
        const HM_SET = at('blow', 0.40);
        const REST1 = [P.x, 9.6, P.z];
        const via = [-2.0, 8.6, P.z];
        const near = [-1.75, 8.35, 0];
        /** 口の位置を固定して傾けた時の、鍋の吊り軸の位置 */
        const lipPose = function (a) { const c = Math.cos(-a); const s = Math.sin(-a); return [LIP[0] - (1.06 * c - 0.80 * s), LIP[1] - (1.06 * s + 0.80 * c), 0]; };
        const add = function (p, d) { return [p[0] + d[0], p[1] + d[1], p[2]]; };
        const crane1 = keys([
            ['bof_charge', 0.05, REST1], ['bof_charge', 0.17, add(pit, HOOK)], ['bof_charge', 0.20, add(pit, [0, HOOK[1]])], ['bof_charge', 0.22, pit], ['bof_charge', 0.25, pit],
            ['bof_charge', 0.32, [P.x, 6.4, P.z]], ['bof_charge', 0.42, via], ['bof_charge', 0.495, near],
            ['bof_charge', 0.90, near], ['bof_charge', 0.97, via], ['blow', 0.20, [P.x, 6.4, P.z]], ['blow', 0.34, pit], ['blow', 0.40, pit],
            ['blow', 0.44, add(pit, [0, HOOK[1]])], ['blow', 0.48, add(pit, HOOK)], ['blow', 0.64, REST1]
        ]);
        const hmPose = function (t) {
            const a = hmTilt(t);
            const p = crane1(t);
            if (t < at('bof_charge', 0.495) || t > at('bof_charge', 0.90)) return p;
            // 近づきながら傾け、注ぐ間は口の位置を保つ
            const k = Math.min(ramp(t, at('bof_charge', 0.50), at('bof_charge', 0.55)), 1 - ramp(t, at('bof_charge', 0.79), at('bof_charge', 0.89)));
            const q = lipPose(a);
            return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, 0];
        };
        /** 傾けた鍋に残れる湯の量（0〜1）。口の高さで決まる */
        const hold = function (a) { if (a >= 1.55) return 0; const g = Math.tan(Math.max(0, a)); return Math.min(0.95, (g < 1.175 ? 1.81 - 0.77 * g : 1.064 / g) / 1.6); };
        const hmLevel = function (t) {
            if (t < POUR_ON) return 0;
            if (t < POUR_OFF) return 0.95 * line(t, POUR_ON, POUR_OFF);
            return t < HM_END ? hold(hmTilt(t)) : 0;
        };
        const scK = keys([['bof_charge', 0.06, 0], ['bof_charge', 0.15, 1], ['bof_charge', 0.33, 1], ['bof_charge', 0.42, 0]]);
        const scT = keys([['bof_charge', 0.15, 0], ['bof_charge', 0.25, 0.78], ['bof_charge', 0.29, 0.78], ['bof_charge', 0.34, 0]]);
        const scL = keys([['bof_charge', 0.18, 1], ['bof_charge', 0.28, 0, 'l'], ['cast', 0.3, 0], ['cast', 0.8, 1, 'l']]);

        // ------------------------------------------------------------
        // 4. 転炉・出鋼・二次精錬
        // ------------------------------------------------------------
        const tilt = keys([
            ['bof_charge', 0.01, 0], ['bof_charge', 0.12, 0.80], ['bof_charge', 0.34, 0.80], ['bof_charge', 0.44, 0.70], ['bof_charge', 0.82, 0.70], ['bof_charge', 0.97, 0],
            ['bof_tap', 0.0, 0], ['bof_tap', 0.09, -1.28], ['bof_tap', 0.41, -1.66, 'l'], ['bof_tap', 0.53, 0],
            ['cast', 0.02, 0], ['cast', 0.13, 1.88], ['cast', 0.30, 1.92], ['cast', 0.44, 0]
        ]);
        const TP0 = at('bof_tap', 0.09);
        const TP1 = at('bof_tap', 0.41);
        const steelV = function (t) {
            const sc = 0.12 * line(t, at('bof_charge', 0.20), at('bof_charge', 0.30));
            if (t < at('bof_charge', 0.55)) return sc;
            if (t < TP0) return 0.12 + 0.86 * (1 - hold(hmTilt(Math.min(t, HM_END))) / 0.95);
            return 0.98 * (1 - line(t, TP0, TP1));
        };
        const slagV = keys([['blow', 0.15, 0], ['blow', 0.65, 1, 'l'], ['cast', 0.11, 1], ['cast', 0.29, 0, 'l']]);
        const vesselT = keys([['bof_charge', 0.2, 1150], ['bof_charge', 0.6, 1340], ['blow', 0.14, 1340], ['blow', 0.92, 1660, 'l'], ['cast', 0.4, 1660], [SE, 1, 1150, 'l']]);
        const LANCE_UP = L.BOF.y + L.BOF.above + 0.86;
        const LANCE_ON = L.BOF.y - 0.02;
        const lance = keys([['blow', 0.02, LANCE_UP], ['blow', 0.15, LANCE_ON], ['blow', 0.88, LANCE_ON - 0.08], ['blow', 0.99, LANCE_UP]]);
        const skirt = keys([['blow', 0.03, 0], ['blow', 0.12, 1], ['blow', 0.90, 1], ['blow', 0.99, 0]]);
        const blow = keys([['blow', 0.15, 0], ['blow', 0.21, 1], ['blow', 0.82, 1], ['blow', 0.89, 0]]);
        const car = keys([['bof_tap', 0.46, L.TAP_X], ['bof_tap', 0.60, L.RH_X], ['bof_tap', 0.97, L.RH_X], ['cast', 0.12, L.LIFT_X], ['slab', 0.62, L.LIFT_X], ['slab', 0.97, L.TAP_X]]);
        const rhDip = keys([['bof_tap', 0.60, 0], ['bof_tap', 0.69, 1], ['bof_tap', 0.88, 1], ['bof_tap', 0.96, 0]]);
        const rhOn = keys([['bof_tap', 0.67, 0], ['bof_tap', 0.73, 1], ['bof_tap', 0.84, 1], ['bof_tap', 0.89, 0]]);

        // ------------------------------------------------------------
        // 5. 取鍋の受け渡し・旋回台
        // ------------------------------------------------------------
        const T = model.cc;
        const CC = L.CC;
        const CAR_Y = V.carTop + BT;
        const TUR_Y = CC.turretY + BT;
        const RX = CC.turretX - CC.arm;
        const onCar = [L.LIFT_X, CAR_Y, 0];
        const onTur = [RX, TUR_Y, 0];
        const REST2 = [L.LIFT_X, 13.0, 0];
        const crane2 = keys([
            ['cast', 0.04, REST2], ['cast', 0.13, add(onCar, HOOK)], ['cast', 0.155, add(onCar, [0, HOOK[1]])], ['cast', 0.17, onCar], ['cast', 0.18, onCar],
            ['cast', 0.31, [L.LIFT_X, TUR_Y + 0.6, 0]], ['cast', 0.38, add(onTur, [0, 0.6])], ['cast', 0.42, onTur], ['cast', 0.425, onTur],
            ['cast', 0.44, add(onTur, [0, HOOK[1]])], ['cast', 0.46, add(onTur, HOOK)], ['cast', 0.50, [RX + 0.45, 13.0, 0]], ['cast', 0.74, [RX + 0.45, 13.0, 0]],
            ['slab', 0.02, [RX + 0.45, 13.0, 0]], ['slab', 0.12, add(onTur, HOOK)], ['slab', 0.145, add(onTur, [0, HOOK[1]])], ['slab', 0.16, onTur], ['slab', 0.17, onTur],
            ['slab', 0.22, add(onTur, [0, 0.6])], ['slab', 0.31, [L.LIFT_X, TUR_Y + 0.6, 0]], ['slab', 0.46, onCar], ['slab', 0.47, onCar],
            ['slab', 0.49, add(onCar, [0, HOOK[1]])], ['slab', 0.52, add(onCar, HOOK)], ['slab', 0.70, REST2]
        ]);
        const UP0 = at('cast', 0.18);
        const UP1 = at('cast', 0.42);
        const TN0 = at('cast', 0.50);
        const TN1 = at('cast', 0.70);
        const DN0 = at('slab', 0.17);
        const DN1 = at('slab', 0.465);
        const turn = function (cyc, t) { return PI * ((cyc % 2) + ramp(t, TN0, TN1)); };
        /** 取鍋の位置と残量。u は2周を通した時刻（0 = 出鋼を受ける周の始まり） */
        function ladleState(u, cyc, t) {
            const first = u < C;
            const a = turn(cyc, t);
            let p;
            if (first) p = t < UP0 ? [car(t), CAR_Y, 0] : (t < UP1 ? crane2(t) : null);
            else p = t < DN0 ? null : (t < DN1 ? crane2(t) : [car(t), CAR_Y, 0]);
            if (!p) {
                // 旋回台の上。受け側（-X）に載せてから半周で鋳造側へ回る
                const w = first ? PI + PI * ramp(t, TN0, TN1) : PI * ramp(t, TN0, TN1);
                p = [CC.turretX + CC.arm * Math.cos(w), TUR_Y, CC.arm * Math.sin(w)];
            }
            const full = 0.97 * line(t, TP0, TP1);
            const lv = first ? (t < TN1 ? full : 0.97 * (1 - (t - TN1) / (C - TN1 + TN0))) : 0.97 * Math.max(0, 1 - (t + C - TN1) / (C - TN1 + TN0));
            return { p: p, level: lv, a: a };
        }

        // ------------------------------------------------------------
        // 6. 鋳片の切断・搬出
        // ------------------------------------------------------------
        const NS = 3;                           // 1周で切るスラブの枚数
        const PER = C / NS;
        const SV = CC.slabL / PER;              // 鋳片の進む速さ
        const CUT0 = 20;                        // 1枚目を切り終える時刻
        const XC = CC.cutX + CC.cutRun;         // 切り終える位置
        const CUT_T = CC.cutRun / SV;           // 切断にかかる時間
        const TX = L.TRANSFER_X;
        const HALF = CC.slabL / 2;
        // 切ってからの時間 → スラブの中心
        const slabX = KT.track([[0, XC + HALF], [1.0, XC + HALF + SV, 'l'], [13, TX], [25, TX], [43, L.OUT_X + 4.0]]);
        const slabZ = KT.track([[14, 0], [23, L.YARD_Z]]);
        const carZ = KT.track([[14, 0], [23, L.YARD_Z], [33, L.YARD_Z], [41, 0]]);
        const phaseOf = function (t) { const n = Math.floor((t - CUT0) / PER); return { n: ((n % NS) + NS) % NS, u: t - CUT0 - n * PER }; };

        const last = {};
        function pose(tau, cyc, prev) {
            const clock = cyc * C + tau;
            // コークス炉
            K.setChargingCar(carX(tau), coal(tau), ramp(tau, at(S0, 0.40), at(S0, 0.45)) - ramp(tau, at(S0, 0.70), at(S0, 0.78)), clock);
            K.setShowTemp(showT(tau));
            const head = ram(tau);
            K.setPusher(door(tau), head);
            const pushing = tau >= at('push', 0.18) && tau <= at('push', 0.55);
            const out = tau > at('push', 0.55) && tau < at('bf_charge', 0.30);
            const z0 = Math.max(-H + 0.06, head + 0.02);
            const z1 = Math.min(FAR, H - 0.10 + Math.max(0, head + H));
            if (out) K.setCake(0, 0, false, clock); else K.setCake(z0, z1, pushing && z1 >= FAR - 0.02 && head < FAR - 0.15, clock);
            K.setQuenchCar(qcX(tau), qcK(tau), qcT(tau), qcGate(tau));
            K.setQuench(ramp(tau, at('push', 0.75), at('push', 0.80)) - ramp(tau, at('bf_charge', 0.06), at('bf_charge', 0.14)), clock);
            K.setWharf(wharf(tau));

            // 高炉
            skip.forEach(function (s, i) { B.setSkip(i, s(tau), skipOn[i](tau)); });
            B.setTop(tau / C * PI * 2 * 24, feed(tau), clock);
            B.setBurden(tau / C * LAYERS);
            B.setHearth(hearth(tau), clock);
            B.setTapMachine(tapM(tau), dig(tau));
            B.setMudGun(mud(tau), mudPush(tau));
            const fk = tau <= TAP_ON || tau >= at('tap', 0.99) ? 0 : flowK(tau);
            B.setTapping(fk, fk > 0 ? flowCut(tau) : 0, slagRun(tau), clock);
            const roll = torR(tau);
            B.setTorpedo(torX(tau), roll, torT(tau));

            // 溶銑鍋・脱硫
            const pouring = tau > POUR_ON - 0.2 && tau < POUR_OFF;
            const hl = hmLevel(tau);
            V.setPour(pouring, B.torpedoLip(torX(tau), roll), pit[1] - 1.07 + 1.6 * hl, clock);
            V.setDesulf(krK(tau), krD(tau), krS(tau));
            const lifted = tau >= HM_LIFT && tau <= HM_SET;
            const hp = lifted ? hmPose(tau) : pit;
            const ha = hmTilt(tau);
            V.hmLadle.set(hp[0], hp[1], hp[2], -ha, hl);
            const c1 = lifted ? hp : crane1(tau);
            V.cranes[0].setPose(c1[0], c1[1], c1[2]);

            // 転炉
            const a = tilt(tau);
            const sv = steelV(tau);
            const sg = slagV(tau);
            V.setVessel(a, sv, sg, vesselT(tau));
            V.setLance(lance(tau));
            V.setSkirt(skirt(tau));
            V.setBlow(blow(tau), clock);
            V.setScrap(scK(tau), scT(tau), scL(tau));
            const hmOn = tau > at('bof_charge', 0.545) && tau < HM_END && hl > 0.01;
            V.setHmPour(hmOn, [LIP[0] + 0.02, LIP[1] - 0.06, 0], [L.BOF.x - 0.15, L.BOF.y - 0.55 + 0.4 * sv, 0.1]);
            V.setChargeFire(Math.max(hmOn ? 1 : 0, 0.6 * (ramp(tau, at('bof_charge', 0.18), at('bof_charge', 0.22)) - ramp(tau, at('bof_charge', 0.30), at('bof_charge', 0.36)))), clock);
            const tapping = tau > TP0 && tau < TP1;
            const lv = 0.97 * line(tau, TP0, TP1);
            V.setTap(tapping, a, CAR_Y - 1.05 + 1.6 * lv, clock);
            const slagK = tau < at('cast', 0.13) ? (tau < at('blow', 0) ? 0.9 - 0.8 * line(tau, 0, at('blow', 0)) : 0.1) : 0.1 + 0.8 * line(tau, at('cast', 0.13), at('cast', 0.29));
            V.setSlagPour(tau > at('cast', 0.13) && tau < at('cast', 0.29), a, slagK);
            V.setLadleCar(car(tau));
            V.setRh(rhDip(tau), rhOn(tau), clock);

            // 取鍋・旋回台・クレーン
            const states = V.ladles.map(function (u, i) {
                const s = ladleState(tau + C * ((cyc + i) % 2), cyc, tau);
                u.set(s.p[0], s.p[1], s.p[2], 0, s.level);
                return s;
            });
            const ta = turn(cyc, tau);
            T.setTurret(ta);
            const c2 = crane2(tau);
            V.cranes[1].setPose(c2[0], c2[1], c2[2]);
            const swap = ramp(tau, at('cast', 0.47), at('cast', 0.49)) - ramp(tau, at('cast', 0.71), at('cast', 0.73));
            T.setTundish(1 - 0.30 * line(tau, TN0, TN1) + 0.30 * line(tau, TN1, at('slab', 0.4)), swap < 0.5);
            T.setMold(clock);

            // 鋳片
            const ph = phaseOf(tau);
            T.setTip(XC + SV * ph.u);
            const toCut = PER - ph.u;                       // 次に切り終えるまで
            if (toCut <= CUT_T) T.setTorch(XC - SV * toCut, 1 - toCut / CUT_T, true, clock);
            else { const r = ramp(ph.u, 0.4, 5.0); T.setTorch(XC - CC.cutRun * r, 1 - ramp(ph.u, 0.1, 1.4), false, clock); }
            const sx = slabX(ph.u);
            const sz = slabZ(ph.u);
            const gone = ph.u >= 43;
            for (let i = 0; i < NS; i++) T.setSlab(i, i === ph.n && !gone ? { x: sx, z: sz, temp: 1020 - 3.2 * ph.u } : null);
            T.setTransfer(carZ(ph.u));

            if (prev !== null && tau > prev) {
                const dt = tau - prev;
                T.rollStrand(SV * dt);
                const q = Math.max(0, ph.u - dt);
                const dx = ph.u < 43 ? sx - slabX(q) : 0;
                T.rollTable(0, ph.u < 13 ? dx : SV * dt);
                T.rollTable(2, dx);
                T.rollTable(1, ph.u > 23 ? dx : 0);
            }
            Object.assign(last, { tau: tau, cyc: cyc, clock: clock, tilt: a, level: sv, slag: sg, temp: vesselT(tau), states: states, turret: ta, slab: gone ? null : { i: ph.n, x: sx, z: sz, temp: 1020 - 3.2 * ph.u }, carZ: carZ(ph.u), hearth: hearth(tau), blow: blow(tau), torpedoT: torT(tau), hm: hl });
            return last;
        }

        const TEXT = {
            coking: '石炭塔で積んだ石炭を、装炭車が炉頂から炉室へ落とす。炉室では1,000℃以上で蒸し焼き',
            push: '炉蓋を外し、押出機のラムで赤熱コークスを押し出す → 消火電車で受けて消火塔へ',
            bf_charge: '鉱石とコークスをスキップで炉頂へ運び、交互に層にして装入。羽口から約1,150℃の熱風',
            tap: '出銑機で出銑口を開け、溶けた鉄（溶銑）を樋から溶銑台車へ。スラグは手前の堰で分ける',
            hotmetal: '溶銑台車から溶銑鍋へ移し、撹拌しながら石灰系の粉で硫黄を取り除く',
            bof_charge: '転炉を傾け、鉄スクラップ → 溶銑の順に装入',
            blow: '酸素ランスを下ろし、高圧の酸素を吹き付けて炭素を燃やす（吹錬）',
            bof_tap: '転炉を反対へ傾けて取鍋へ出鋼 → 真空脱ガスで水素などを除き、成分を仕上げる',
            cast: '取鍋を旋回台へ載せて交換 → タンディッシュ → 鋳型で表面を固めながら連続して引き抜く',
            slab: '固まった鋳片をガス切断し、長さ4.6 mのスラブにして熱延工場へ送る'
        };
        function bofText(tau, a, b) {
            if (b > 0.05) return '吹錬中';
            if (tau >= TP0 && tau < at('bof_tap', 0.53)) return '出鋼中';
            if (tau >= at('bof_charge', 0) && tau < at('blow', 0)) return '装入中';
            if (a > 1) return '排滓中';
            return tau >= at('blow', 0) && tau < TP0 ? '吹錬の準備・測定' : '待機';
        }

        function apply(st, step, t, dt) {
            const tel = st.telemetry;
            const tau = TL.time(st.stepIndex, t);
            const r = pose(tau, st.cycleCount, dt > 0 ? Math.max(0, tau - dt) : null);
            tel.directionText = TEXT[step.type];
            tel.blastTempC = 1150;
            tel.hearthPct = Math.round((r.hearth - 2.1) / 0.9 * 100);
            tel.hotMetalTempC = tau >= at('tap', 0.42) && tau < at('hotmetal', 0.6) ? Math.round(r.torpedoT + 60) : (r.hm > 0.01 ? 1390 : 0);
            tel.bofText = bofText(tau, r.tilt, r.blow);
            const k = line(tau, at('blow', 0.18), at('blow', 0.85));
            tel.carbonPct = tau < at('blow', 0) ? 4.5 : Math.round((0.04 + 4.46 * Math.pow(1 - k, 1.3)) * 100) / 100;
            tel.steelTempC = tau >= at('bof_charge', 0.6) && tau < TN1 ? Math.round(tau < at('blow', 0.92) ? r.temp : 1660 - 95 * line(tau, at('bof_tap', 0), TN1)) : 1550;
            tel.oxygenNm3 = Math.round(r.blow * 900);
            tel.castSpeedMpm = 1.2;
            const onCaster = r.states.reduce(function (m, s) { return s.p[0] > m.p[0] ? s : m; });
            tel.ladlePct = Math.round(onCaster.level / 0.97 * 100);
        }

        return { apply: apply, total: C, last: last, state: { at: at, ladleState: ladleState, slabSpeed: SV, period: PER, cutTime: CUT0, wharf: wharf, hearth: hearth, hmLevel: hmLevel, tilt: tilt, lance: lance, crane1: crane1, crane2: crane2 } };
    }

    /** 単独操作 */
    function steelManual(model, seq) {
        return function (ov) {
            const Z = global.ZRM;
            const L = Z.STEEL_LAYOUT;
            const C = L.COKE;
            const K = model.coke;
            const B = model.bf;
            const V = model.bof;
            const T = model.cc;
            const last = seq.last;
            const mix = function (a, b, k) { return a + (b - a) * k; };
            // 押出しラムは、炉蓋を外してからでないと入らない
            const pusher = function () { const d = ov('cokeDoorOpen', 0); const k = d >= 0.95 ? ov('cokePusher', 0) : 0; K.setPusher(d, mix(-3.1, C.half + 0.2, k)); if (k > 0.02) K.setCake(0, 0, false, last.clock); };
            const qcar = function () { K.setQuenchCar(mix(K.pushX, K.quenchX, ov('quenchCarPos', 0)), 1, 700, ov('quenchCarGate', 0)); };
            const torpedo = function () {
                // 傾けられるのは、溶銑鍋ピットの前に着いている時だけ
                const p = ov('torpedoPos', 0);
                B.setTorpedo(mix(L.TORPEDO_BF_X, L.TORPEDO_BOF_X, p), p >= 0.98 ? 1.72 * ov('torpedoTilt', 0) : 0, 1000);
                V.setPour(false, [0, 0, 0], 0, last.clock);
            };
            const kr = function () { const k = ov('desulfPos', 0); V.setDesulf(k, k >= 0.98 ? ov('desulfDip', 0) : 0, 0); V.setPour(false, [0, 0, 0], 0, last.clock); };
            const angle = function () { const k = ov('bofTilt', 0.5); return k < 0.5 ? mix(1.9, 0, k * 2) : mix(0, -1.66, k * 2 - 1); };
            const vessel = function () {
                const a = angle();
                const up = Math.abs(a) < 0.03;
                const keep = Math.max(0, 1 - Math.abs(a) / 1.1);          // 傾けた分はこぼれないように減らして見せる
                V.setVessel(a, last.level * keep, last.slag * keep, last.temp);
                // 炉が直立していない時は、ランスとスカートを上で待たせる
                const k = up ? ov('lanceDown', 0) : 0;
                V.setLance(mix(L.BOF.y + L.BOF.above + 0.86, L.BOF.y - 0.02, k));
                V.setSkirt(k);
                V.setBlow(0, last.clock);
                V.setTap(false, a, 0, last.clock);
                V.setSlagPour(false, a, 0.1);
                V.setHmPour(false, [0, 0, 0], [0, 0, 0]);
            };
            const scrap = function () { const k = ov('scrapPos', 0); V.setScrap(k, k >= 0.98 ? 0.78 * ov('scrapTilt', 0) : 0, 1); };
            const ladleCar = function () {
                const x = mix(L.TAP_X, L.LIFT_X, ov('ladleCarPos', 0));
                V.setLadleCar(x);
                V.ladles.forEach(function (u, i) { const s = last.states[i]; if (Math.abs(s.p[1] - V.carTop - V.ladleBottom) < 0.01) u.set(x, s.p[1], 0, 0, s.level); });
                const near = Math.abs(x - L.RH_X) < 0.25;
                V.setRh(near ? ov('rhDip', 0) : 0, 0, last.clock);
                V.setTap(false, 0, 0, last.clock);
            };
            const turret = function (v) {
                const d = Math.PI * v;
                T.setTurret(last.turret + d);
                V.ladles.forEach(function (u, i) {
                    const s = last.states[i];
                    if (Math.abs(s.p[1] - L.CC.turretY - V.ladleBottom) > 0.01) return;
                    const x = s.p[0] - L.CC.turretX;
                    u.set(L.CC.turretX + x * Math.cos(d) - s.p[2] * Math.sin(d), s.p[1], x * Math.sin(d) + s.p[2] * Math.cos(d), 0, s.level);
                });
                V.cranes[1].setPose(L.LIFT_X, 13.0, 0);
                T.setTundish(1, v < 0.02);
            };
            return {
                chargingCarPos: function (v) { K.setChargingCar(mix(K.towerX, K.chargeX, v), 1, 0, last.clock); },
                cokeDoorOpen: pusher, cokePusher: pusher, quenchCarPos: qcar, quenchCarGate: qcar,
                quenchWater: function (v) { K.setQuench(v, last.clock); },
                skipPos: function (v) { B.setSkip(0, v, v < 0.95); B.setSkip(1, 1 - v, v > 0.05); },
                chuteTurn: function (v) { B.setTop(Math.PI * 2 * v, 0, last.clock); },
                tapMachine: function (v) { B.setTapMachine(v, 0); if (v > 0.05) B.setMudGun(0, 0); },
                mudGun: function (v) { const k = ov('tapMachine', 0) > 0.05 ? 0 : v; B.setMudGun(k, 0); },
                torpedoPos: torpedo, torpedoTilt: torpedo, desulfPos: kr, desulfDip: kr,
                bofTilt: vessel, lanceDown: vessel, scrapPos: scrap, scrapTilt: scrap,
                ladleCarPos: ladleCar, rhDip: ladleCar, turretTurn: turret,
                torchPos: function (v) { T.setTorch(L.CC.cutX + L.CC.cutRun * v, 0, false, last.clock); },
                transferPos: function (v) {
                    const s = last.slab;
                    const z = L.YARD_Z * v;
                    T.setTransfer(z);
                    if (s && Math.abs(s.x - L.TRANSFER_X) < 0.05) T.setSlab(s.i, { x: s.x, z: z, temp: s.temp });
                }
            };
        };
    }

    global.ZRM.createSteelSequence = createSteelSequence;
    global.ZRM.createSteelEngine = function (model) {
        const Z = global.ZRM;
        const seq = createSteelSequence(model, Z.buildSteelFlowSteps);
        return Z.createHotLineEngine({ buildSteps: Z.buildSteelFlowSteps, sequence: seq, manual: steelManual(model, seq) });
    };
})(window);
