/**
 * V6 PLTCM 工程シーケンス
 * 工程と進捗(0〜1)から、コイル搬送・リール・溶接・ルーパー・カローゼル・検査・ロール組替の姿勢を決める。
 * ・入側は上段#1／下段#2リールをサイクルごとに交互に使用（先行＝払出し中、後続＝次コイル装入）
 * ・同じ進捗を与えれば常に同じ姿勢になる（回転のみ時間積分）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const K = global.ZRM.sequenceKit;
    const seg = K.seg;
    const ease = K.ease;
    const mix = K.mix;
    const pulse = K.pulse;

    const WIDE = { w: 1.0, t: 1.25 };     // 板幅約1240mm・板厚3.6mm
    const NARROW = { w: 0.78, t: 0.85 };  // 板幅約960mm・板厚2.4mm

    function createPltcmSequence(model) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const calcR = Z.calcCoilRadius;
        const computeShape = Z.computeShapeProfile;
        const WAIT = L.CAR_WAIT_NORM;
        const N_WB = L.EXIT_WB_Z / L.INSPECTION_Z;
        const lowLift = function (cy) { return model ? model.exitLiftFor(cy) : 0; };
        const ROLLING = { hydRollGap: 0.6, imrShift: 0.45, wrShift: -0.25, bender: 0.5, passlineWedge: 0.55 };

        const TRN = model ? model.transferNorm : [0, 0];
        const TOUCH = model ? model.carTouch : [0, 0];   // 横行台車上のコイルに受け台が触れる昇降量

        /** 1工程分の既定姿勢（各工程で必要な所だけ上書きする） */
        function base() {
            return {
                entry: 0, proc: 0, active: false,
                por: [0, 0], lanes: { 1: false, 2: false }, laneStrip: [false, false], main: true,
                car: [[0, 0, 0], [0, 0, 0]],          // [位置, 昇降, コイル有無]
                transfer: 0, transferCoil: false,
                wb: 0, wbCoils: [true, true, true], cutter: 0,
                crane: [0, 1, false, 0],
                loops: [0.05, 0.05], looper: [0.6, 0.55, 0.55],
                weld: 0,                              // 溶接点の進み
                tr: { angle: 0, belt: 0, tip: 1, frac: [0, 0], expand: [1, 1], line: 0, head: 1, snub: 0, spin: false },
                doors: [0, 0],                        // カローゼルの安全ドア [ラッパー側, コイルカー側]
                shear: 0, shearPinch: 0,
                exitCar: [0, 0, false], exitWb: 1, exitCoils: [false, true, true, false], exitCrane: [0, 1, false, 0],
                agvIn: [0, true], agvOut: [0, false],      // 無人搬送台車 [離れ量, コイル有無]
                insp: [false, 0, 0], actuators: ROLLING
            };
        }

        /**
         * カローゼルの公転。t0 に始めて t1 に終わる。
         * 先端支持を外す → 180°公転 → 先端支持 → ラッパーが空マンドレルを下から抱き込んで切断を待つ
         */
        function revolve(p, t, t0, t1) {
            const c = p.tr;
            c.angle = ease(t, t0, t1);
            c.tip = t < t0 ? 1 - ease(t, t0 - 0.03, t0) : ease(t, t1, t1 + 0.04);
            c.belt = 0.5 * ease(t, t1 + 0.03, t1 + 0.08) + 0.5 * ease(t, t1 + 0.08, t1 + 0.14);
            p.doors[0] = ease(t, t1, t1 + 0.03);
        }
        /** 公転を終え、払出側で巻き取りながらラッパーが次の先端を待っている姿勢 */
        function standby(p) {
            p.tr.angle = 1; p.tr.belt = 1; p.tr.tip = 1;
            p.doors = [1, 0];
        }

        const craneLoad = K.craneLoad;
        const craneGrab = K.craneGrab;
        const loadReel = K.loadReel;

        // ------------------------------------------------------------
        // 圧延工程
        // ------------------------------------------------------------
        function rolling(step, t, st, doInspect) {
            const p = base();
            const cyc = st.cycleCount;
            const lead = cyc % 2;               // 0:上段#1 / 1:下段#2（払出し中のリール）
            const fol = 1 - lead;
            const first = cyc === 0;
            const A = lead ? NARROW : WIDE;
            const B = lead ? WIDE : NARROW;
            const pay = K.payoffStrip({ entry_wb_transfer_load1: 'load', por_peeler_thread: 'thread', steady_and_prep2: 'steady', weld_with_looper: 'weld' }[step.type] || 'run', t);
            p.laneStrip[lead] = pay.lead;
            p.laneStrip[fol] = pay.fol;
            const lane = function (i, on) { p.lanes[i + 1] = on; };
            p.agvInW = step.type === 'entry_wb_transfer_load1' || (step.type === 'por_peeler_thread' && t < 0.5) ? A.w : (step.type === 'steady_and_prep2' || step.type === 'por_peeler_thread' ? B.w : A.w);
            p.up = A; p.down = A; p.wA = A; p.wB = B; p.lead = lead; p.fol = fol;
            p.supports = [1, 1]; p.expands = [1, 1]; p.peel = [0, 0]; p.pinch = [0, 0]; p.cut = [0, 0];
            p.pinch[lead] = 1;
            p.supports[fol] = 1;
            const wn = [A.w, B.w, A.w];         // コンベヤ上のコイル幅（下流ほど先に使う）
            p.wbW = wn; p.exitW = [A.w, B.w, A.w, B.w]; p.trW = A.w; p.carW = [0, 0]; p.carW[fol] = B.w; p.carW[lead] = A.w;

            if (step.type === 'entry_wb_transfer_load1') {
                // ライン内には前回運転の帯鋼が通ったまま停止している
                p.looper = [0.15, 0.60, 0.60]; p.pinch[lead] = 0;
                p.car[1] = [WAIT, 1, true];
                const on = craneLoad(p, t, 0, 0.26);
                p.wb = seg(t, 0.26, 0.46);
                p.wbCoils = [on, true, t < 0.46];
                p.wbW = [B.w, A.w, A.w]; p.craneInW = B.w;
                if (t >= 0.46) { p.wb = 0; p.wbCoils = [false, true, true]; p.wbW = [A.w, B.w, A.w]; }
                p.agvIn = t < 0.5 ? [ease(t, 0, 0.12), false] : [1 - ease(t, 0.5, 0.66), true];
                p.cutter = pulse(t, 0.05, 0.12, 0.18, 0.25);
                const go = ease(t, 0.47, 0.58);
                p.transferCoil = t >= 0.46 && t < 0.625;
                p.transfer = TRN[0] * (go - ease(t, 0.80, 0.94));
                p.transferW = A.w;
                if (t < 0.625) p.car[0] = [0, TOUCH[0] * seg(t, 0.585, 0.625), false];
                else {
                    const r = loadReel(t, 0.625, 1, 0);
                    // 受取位置で十分に上昇してから前進する
                    const k = seg(t, 0.625, 1);
                    const y = k < 0.5 ? mix(TOUCH[0], 1, ease(k, 0, 0.16)) : r.car[1];
                    p.car[0] = [k < 0.62 ? ease(k, 0.16, 0.45) : r.car[0], y, r.car[2]];
                    p.por[0] = r.reel ? 1 : 0;
                    p.expands[0] = r.reel ? r.expand : 0;
                }
                p.supports[0] = t < 0.50 ? 1 : 1 - ease(t, 0.50, 0.60) + ease(t, 0.94, 1);
                p.expands[0] = t < 0.5 ? 0 : p.expands[0];
                p.tr.frac = [0.002, 0];
                p.text = '入側WB矩形搬送＆バンド切断 → トランスファー横行 → 上段#1POR装入(#2待機)';
            } else if (step.type === 'por_peeler_thread') {
                // 先端位置決め(低速) → 口出し → 切断で一旦停止 → 溶接部へ送り、溶接後にライン全体を立ち上げる
                const run = ease(t, 0.76, 1);
                p.entry = 0.35 * pulse(t, 0.10, 0.13, 0.25, 0.28) + 1.8 * (pulse(t, 0.29, 0.32, 0.41, 0.44) + pulse(t, 0.53, 0.54, 0.59, 0.60)) +
                    11.0 * ease(t, 0.76, 0.86) - 5.5 * ease(t, 0.88, 1);
                p.proc = 8.2 * run; p.active = t > 0.76;
                p.spark = t > 0.62 && t < 0.75 ? seg(t, 0.62, 0.75) : 0;
                lane(0, true);
                p.por[0] = mix(1.0, 0.88, seg(t, 0.76, 1));
                p.peel[0] = pulse(t, 0.12, 0.28, 0.52, 0.68);
                p.pinch[0] = ease(t, 0.36, 0.46);
                p.cut[0] = pulse(t, 0.50, 0.55, 0.57, 0.62);
                p.car[1] = [WAIT, 1, true];
                p.wbCoils = [craneLoad(p, t, 0.25, 0.86), true, true];
                craneGrab(p, t, 0, 0.25, A.w);
                if (t > 0.6) p.agvIn = [1 - ease(t, 0.70, 0.86), true];
                p.looper = [mix(0.15, 0.90, seg(t, 0.80, 1)), 0.60, 0.60];
                p.tr.frac = [mix(0.002, 0.20, seg(t, 0.78, 1)), 0];
                p.speed = [Math.round(860 * run), Math.round(13200 * run), Math.round(4400 * run)];
                p.text = '#1POR 先端回転位置決め → ピラー口出し → 切断 → ライン内の帯鋼へ溶接 → 立上げ・地下4層貯蔵';
            } else if (step.type === 'steady_and_prep2') {
                p.entry = first ? 5.5 : mix(8.2, 5.5, ease(t, 0, 0.1)); p.proc = 8.2; p.active = true;
                p.lanes[fol + 1] = (t > 0.64 && t < 0.77) || (t > 0.86 && t < 0.97);
                lane(lead, true);
                p.por[lead] = mix(first ? 0.88 : 0.55, 0.10, t);
                p.tr.frac = [mix(first ? 0.20 : 0.60, 0.75, t), 0];
                // 始業直後は払出し側が空なので、巻付きが安定したらすぐ公転する
                if (first) revolve(p, t, 0.05, 0.27); else standby(p);
                p.looper = [0.90, 0.60, 0.60];
                // 後続リールへの装入 → 口出し → 先端を合流部手前まで通板
                const r = loadReel(t, 0.04, 0.50, WAIT);
                p.car[fol] = r.car;
                p.por[fol] = r.reel ? 1 : 0;
                p.expands[fol] = r.expand;
                p.supports[fol] = t < 0.04 ? 1 - ease(t, 0, 0.04) : r.support;
                p.peel[fol] = pulse(t, 0.54, 0.66, 0.80, 0.90);
                p.pinch[fol] = ease(t, 0.70, 0.76);
                p.cut[fol] = pulse(t, 0.78, 0.81, 0.82, 0.86);
                // コンベヤ1ピッチ送り → クレーン補給
                const moved = t >= 0.34;
                p.wb = moved ? 0 : seg(t, 0.06, 0.34);
                p.wbW = moved ? [B.w, A.w, B.w] : [A.w, B.w, A.w];
                p.transferCoil = moved;
                p.transferW = A.w;
                p.wbCoils = moved ? [craneLoad(p, t, 0.42, 0.98), true, true] : [true, true, true];
                craneGrab(p, t, 0, 0.40, B.w);
                p.cutter = pulse(t, 0.44, 0.52, 0.60, 0.70);
                // 前サイクルの製品：出側クレーンが無人搬送台車へ降ろし、台車が搬出する
                if (!first) {
                    const down = t >= 0.20;
                    p.craneW = B.w;
                    p.exitCrane = down ? [1 - ease(t, 0.42, 0.62), ease(t, 0.28, 0.42), false, 1.55 * pulse(t, 0.20, 0.27, 0.40, 0.46)] : [1, 1 - ease(t, 0, 0.18), true, 0];
                    p.agvOut = [ease(t, 0.46, 0.62), down];
                }
                p.speed = [860, 13200, 4400];
                p.text = '2F酸洗＋6Hi TCM連続圧延（並行して後続コイルを' + (fol ? '下段#2' : '上段#1') + 'PORへ装入・口出し）';
            } else if (step.type === 'weld_with_looper') {
                p.proc = 8.2; p.active = true;
                p.entry = 5.5 * (1 - ease(t, 0, 0.12)) + 1.8 * pulse(t, 0.16, 0.18, 0.31, 0.33);
                p.por[lead] = t < 0.16 ? mix(0.10, 0.012, seg(t, 0, 0.12)) : 0;
                p.agvIn = [1 - ease(t, 0.30, 0.50), true];
                p.agvOut = [first ? 0 : 1 - ease(t, 0.40, 0.60), false];
                p.por[fol] = 1.0;
                p.lanes[lead + 1] = t < 0.25;
                p.lanes[fol + 1] = t >= 0.25;
                p.pinch[lead] = 1 - ease(t, 0.22, 0.28);
                p.pinch[fol] = 1;
                p.cut[lead] = pulse(t, 0.12, 0.14, 0.15, 0.17);
                const d = ease(t, 0.26, 0.42);
                p.loops = [mix(0.05, 0.95, d), mix(0.05, 0.90, d)];
                p.spark = t > 0.45 && t < 0.88 ? seg(t, 0.45, 0.88) : 0;
                p.up = t > 0.24 ? B : A;
                p.looper = [mix(0.90, 0.12, t), 0.60, 0.60];
                p.tr.frac = [mix(0.75, 0.92, t), 0];
                standby(p);
                p.transferCoil = true; p.transferW = A.w;
                p.wbW = [B.w, A.w, B.w];
                p.speed = [850, 12900, 4200];
                p.text = '溶接前入出ループ形成 → 異幅厚溶接中（地下4層ルーパー吐出でTCM連続維持）';
            } else if (step.type === 'looper_refill') {
                p.entry = 11.0 * ease(t, 0, 0.08) - 2.8 * ease(t, 0.92, 1); p.proc = 8.2; p.active = true;
                lane(fol, true);
                p.por[fol] = mix(1, 0.85, t);
                p.pinch[lead] = 0; p.pinch[fol] = 1;
                p.up = B;
                p.weld = 0.70 * t;
                const rel = ease(t, 0, 0.35);
                p.loops = [mix(0.95, 0.05, rel), mix(0.90, 0.05, rel)];
                p.looper = [mix(0.12, 0.90, t), 0.60, 0.60];
                p.tr.frac = [mix(0.92, 0.99, t), 0];
                standby(p);
                // 次コイル：トランスファーカー横行 → コイルカーが受取り → 待機位置へ
                // （台車は、受け台の支柱がレール上から抜けた後に戻る）
                const got = t >= 0.38;
                p.transferCoil = !got; p.transferW = A.w;
                p.transfer = TRN[lead] * (ease(t, 0.03, 0.28) - ease(t, 0.76, 0.97));
                p.car[lead] = got ? [WAIT * ease(t, 0.55, 0.74), mix(TOUCH[lead], 1, ease(t, 0.38, 0.54)), true] : [0, TOUCH[lead] * seg(t, 0.29, 0.38), false];
                p.supports[lead] = 1;
                p.wbW = [B.w, A.w, B.w];
                p.speed = [920, 13300, 4500];
                p.text = '溶接前後ループ張戻 → 後続POR高速追従・4層ルーパー再充填（異幅厚通過）';
            } else if (step.type === 'rotary_shear_carousel') {
                p.entry = 8.2; p.proc = 8.2; p.active = true;
                lane(fol, true);
                p.por[fol] = mix(0.85, 0.70, t);
                p.pinch[lead] = 0; p.pinch[fol] = 1;
                p.car[lead] = [WAIT, 1, true];
                p.up = B; p.weld = mix(0.70, 1, seg(t, 0, 0.34));
                p.looper = [0.90, 0.60, 0.60];
                p.wbW = [B.w, A.w, B.w];
                // 公転は前の製品の払出し直後に済んでいる。満巻コイルは払出側、空マンドレルはラッパーが抱き込んで待機中
                standby(p);
                const c = p.tr;
                c.spin = t > 0.04;                      // 切断の前に、空マンドレルをライン速度へ合わせる
                p.shearPinch = pulse(t, 0.04, 0.12, 0.44, 0.52);
                c.snub = ease(t, 0.06, 0.14) * (1 - ease(t, 0.42, 0.50));
                p.shear = seg(t, 0.20, 0.28);
                // 尾端が抜ける → 新先端がラッパーに案内されて巻き付く
                if (t < 0.24) { c.line = 0; c.head = 1; }
                else if (t < 0.30) { c.line = 0; c.head = 1; c.tail = seg(t, 0.24, 0.30); }
                else { c.line = 1; c.head = seg(t, 0.30, 0.40); }
                if (t > 0.40) c.belt = 0.5 * (1 - ease(t, 0.55, 0.60)) + 0.5 * (1 - ease(t, 0.60, 0.68));
                c.frac = [t < 0.30 ? mix(0.99, 1, seg(t, 0, 0.30)) : 1, t < 0.40 ? 0 : (t < 0.56 ? mix(0.005, 0.075, seg(t, 0.40, 0.56)) : mix(0.075, 0.24, seg(t, 0.56, 1)))];
                p.trB = B.w;
                // 出側コイルカー：受け → マンドレル縮径 → 操作側へ抜き出し、安全ドアの外まで離れる
                const take = t >= 0.42;
                c.expand[0] = 1 - ease(t, 0.44, 0.52);
                if (take) c.frac[0] = 0;
                p.exitCar = [0.36 * ease(t, 0.54, 0.86), t < 0.42 ? ease(t, 0.26, 0.42) : 1, take];
                p.exitCarW = A.w;
                // 安全ドア：使う側だけを開け、公転を始める前に両方閉める
                p.doors = [1 - ease(t, 0.68, 0.74), pulse(t, 0.45, 0.53, 0.89, 0.97)];
                p.speed = [900, 13000, 4300];
                p.text = 'シャー前ピンチロールで挟み走間切断 → 待機中のベルトラッパーが新先端を巻付 → 満巻コイルをコイルカーで払出し → 安全ドア閉';
            } else if (step.type === 'inspect_wb_exit_crane') {
                p.entry = 8.2; p.proc = 8.2; p.active = true;
                lane(fol, true);
                p.por[fol] = mix(0.70, 0.55, t);
                p.pinch[lead] = 0; p.pinch[fol] = 1;
                p.car[lead] = [WAIT, 1, true];
                p.up = B; p.down = B; p.weld = 1; p.trB = B.w; p.exitCarW = A.w;
                p.looper = [0.90, 0.60, 0.60];
                p.wbW = [B.w, A.w, B.w];
                // 巻取中のマンドレルを0番として数え直す（2本は同じ形なので見た目は変わらない）
                p.trW = B.w;
                p.tr.frac = [mix(0.24, 0.60, t), 0];
                p.tr.expand = [1, ease(t, 0.02, 0.10)];
                p.doors = [0, 0];
                // コイルカーが干渉しない位置まで離れたことを条件に、自動で公転を始める
                revolve(p, t, 0.05, 0.28);
                p.exitW = [A.w, B.w, A.w, B.w];
                let w0; let w1; let c0; let c1;     // コンベヤ送り／クレーンの時間帯
                if (doInspect) {
                    const onReel = t >= 0.18 && t < 0.53;
                    let z; let cy;
                    if (t < 0.18) {
                        z = t < 0.11 ? mix(0.36, 0.73, ease(t, 0, 0.09)) : mix(0.73, 1, ease(t, 0.13, 0.17));
                        cy = mix(L.EXIT_Y, L.INSPECTION_Y, ease(t, 0.09, 0.13));
                    } else if (onReel) {
                        z = 1;
                        cy = L.INSPECTION_Y - 0.36 * pulse(t, 0.18, 0.21, 0.49, 0.53);
                    } else {
                        z = t < 0.60 ? mix(1, 0.73, ease(t, 0.53, 0.57)) : mix(0.73, N_WB, ease(t, 0.60, 0.65));
                        cy = t < 0.65 ? mix(L.INSPECTION_Y, 1.45, ease(t, 0.57, 0.60)) : mix(1.45, L.CONVEYOR_CY, ease(t, 0.65, 0.68));
                    }
                    p.exitCar = [z, lowLift(cy), !onReel && t < 0.68];
                    p.insp = [onReel, pulse(t, 0.22, 0.34, 0.38, 0.48), -Math.PI * 4 * pulse(t, 0.22, 0.34, 0.38, 0.48)];
                    if (t >= 0.68) p.exitCar = [N_WB, lowLift(L.CONVEYOR_CY) * (1 - ease(t, 0.68, 0.71)), false];
                    w0 = 0.71; w1 = 0.84; c0 = 0.84; c1 = 1;
                    p.text = '【抜取検査】コイルカー退避 → カローゼル自動公転 ／ WS手前対面検査POR→検査台点検・巻戻し → 右流出側WB(+X) → 出側クレーン搬出';
                } else {
                    const down = t >= 0.18;
                    p.exitCar = [mix(0.36, N_WB, ease(t, 0, 0.10)), down ? lowLift(L.CONVEYOR_CY) * (1 - ease(t, 0.18, 0.24)) : lowLift(mix(L.EXIT_Y, L.CONVEYOR_CY, ease(t, 0.09, 0.18))), !down];
                    w0 = 0.25; w1 = 0.58; c0 = 0.60; c1 = 0.98;
                    p.text = '【通常直行】コイルカー退避 → カローゼル自動公転 ／ WS検査台スキップ → 右流出側WB(+X方向)矩形搬送 → 出側天井クレーン搬出';
                }
                // 空になった台車はリール下の待機位置へ戻る
                if (t > w1) p.exitCar = [N_WB * (1 - ease(t, w1, Math.min(1, w1 + 0.12))), 0, false];
                const landed = t >= (doInspect ? 0.68 : 0.18);
                if (t < w0) { p.exitWb = 1; p.exitCoils = [landed, true, true, false]; } else if (t < w1) { p.exitWb = seg(t, w0, w1); p.exitCoils = [true, true, true, false]; } else {
                    const k = seg(t, c0, c1);
                    const held = k >= 0.42;
                    p.exitWb = 1;
                    p.exitCoils = [false, true, true, !held];
                    p.exitW = [B.w, A.w, B.w, A.w];
                    p.exitCrane = held ? [ease(k, 0.75, 1), ease(k, 0.42, 0.78), true, 0] : [0, 1 - ease(k, 0, 0.26), false, 1.55 * (1 - ease(k, 0.26, 0.40))];
                    p.craneW = A.w;
                }
                p.speed = [900, 13000, 4300];
            }
            return p;
        }

        // ------------------------------------------------------------
        // ロール組替
        // ------------------------------------------------------------
        function rollChange(step, t) {
            const r = { shutter: 1, stroke: 1, ext: 0, shift: 0, mill: true, oldOn: 'none', newOn: 'table' };
            if (step.type === 'rc_shutter_open') {
                r.shutter = ease(t, 0.10, 0.85); r.stroke = 0;
                r.text = '全5STD 縦型保護シャッター開放中';
            } else if (step.type === 'rc_extract') {
                r.stroke = ease(t, 0, 0.32);
                r.ext = ease(t, 0.34, 0.60) - ease(t, 0.64, 0.94);
                if (t >= 0.62) { r.mill = false; r.oldOn = t < 0.95 ? 'head' : 'table'; }
                r.text = '組替台車前進 → プッシュプラー伸長・把持 → 旧WR/IMR引抜き';
            } else {
                r.oldOn = 'table';
                r.shift = ease(t, 0, 0.14);
                r.ext = ease(t, 0.16, 0.42) - ease(t, 0.46, 0.62);
                r.mill = t >= 0.44;
                r.newOn = t < 0.16 ? 'table' : (t < 0.44 ? 'head' : 'none');
                r.stroke = 1 - ease(t, 0.63, 0.88);
                r.shutter = 1 - ease(t, 0.74, 1);
                r.text = '台車横移動で新ロール芯合せ → 押込み → 離脱・後退 → 縦型シャッター閉止';
            }
            return r;
        }

        // ------------------------------------------------------------
        // モデルへ反映
        // ------------------------------------------------------------
        function draw(p, st, dt) {
            const m = model;
            const R = L.COIL_R;
            const ctrl = [m.por1Ctrl, m.por2Ctrl];
            const shears = [m.shear1, m.shear2];
            m.setRollChangerPose(0, 0);
            m.setTcmShutters(0);
            m.setTcmActuators(p.actuators);
            m.setEntryCranePose(p.crane[0], p.crane[1], p.crane[2], p.crane[3], p.craneInW);
            m.setCarrierPose(0, p.agvIn[0], p.agvIn[1], p.agvInW);
            m.setCarrierPose(1, p.agvOut[0], p.agvOut[1], p.craneW);
            m.setEntryConveyor(p.wb, p.wbCoils, p.wbW);
            m.setBandCutterPose(p.cutter);
            m.setTransferPose(p.transfer);
            m.transferCoil.setRadius(p.transferCoil ? R : 0);
            m.transferCoil.group.scale.z = p.transferW || 1;
            const rp = [0, 1].map(function (i) { return p.por[i] > 0 ? calcR(p.por[i], 0.28, R) : 0; });
            [0, 1].forEach(function (i) {
                const c = p.car[i];
                m.setCarPose(i, c[0], c[1]);
                m.carCoils[i].setRadius(c[2] ? R : 0);
                m.carCoils[i].group.scale.z = p.carW[i];
                ctrl[i].coil.setRadius(rp[i]);
                ctrl[i].coil.group.scale.z = i === p.lead ? p.wA.w : p.wB.w;
                ctrl[i].setPeeler(p.peel[i]);
                ctrl[i].setPinch(p.pinch[i]);
                ctrl[i].setSupport(p.supports[i]);
                ctrl[i].setExpand(p.expands[i]);
                // 押えロールは装入が終わりコイルカーが離れてから下ろす
                ctrl[i].setSnubber(rp[i] > 0 && !c[2] && (c[0] < 0.7 || c[1] < 0.6) ? 1 : 0, rp[i]);
                shears[i].setCut(p.cut[i]);
            });
            m.setPorTangents(rp[0], rp[1]);
            m.setStripVisibility(p.laneStrip[0], p.laneStrip[1], p.main);
            m.setStripGeometryByWeld(p.up.w, p.up.t, p.down.w, p.down.t, p.weld);
            m.setLaneScale(p.lead, p.wA.w, p.wA.t);
            m.setLaneScale(p.fol, p.wB.w, p.wB.t);
            m.setWeldLoops(p.loops[0], p.loops[1]);
            m.setWeldPose(p.spark, Math.floor(p.spark * 40) % 2 === 0);
            m.looperEntry.setPos(p.looper[0]);
            m.looperMid.setPos(p.looper[1]);
            m.looperPreTcm.setPos(p.looper[2]);

            const c = p.tr;
            const rt = [0, 1].map(function (i) { return c.frac[i] > 0 ? calcR(c.frac[i], 0.265, R) : 0; });
            m.trCoils.forEach(function (h, i) {
                h.setRadius(rt[i]);
                h.group.scale.z = i ? (p.trB || 1) : p.trW;
                m.mandrels[i].setExpand(c.expand[i]);
            });
            m.setExitCarPose(0, p.exitCar[0], p.exitCar[1]);     // 先に台車を動かし、公転できる位置かを判定する
            m.setCarouselDoors(p.doors[0], p.doors[1]);
            m.setCarouselPose(c.angle, c.belt, c.tip);
            m.setTrSnubber(c.snub, rt[0] || R);
            m.setTrLine({ mandrel: c.line, radius: rt[c.line], angle: c.angle, head: c.head, tail: c.tail });
            m.setTailVisible(p.main);
            const sa = p.shear * Math.PI * 2;
            m.fsDrumU.rotation.z = sa;
            m.fsDrumL.rotation.z = -sa;
            m.shearUnits.setShearPinch(p.shearPinch);
            m.shearUnits.setMillShear(0, 0);

            m.exitCarCoil.setRadius(p.exitCar[2] ? R : 0);
            m.exitCarCoil.group.scale.z = p.exitCarW || 1;
            m.setExitConveyor(p.exitWb, p.exitCoils, p.exitW);
            m.setExitCranePose(p.exitCrane[0], p.exitCrane[1], p.exitCrane[2], p.exitCrane[3], p.craneW);
            m.inspPorCoil.setRadius(p.insp[0] ? R * Math.sqrt(1 - 0.02 * p.insp[1]) : 0);
            m.inspPorCoil.group.scale.z = p.exitCarW || 1;
            m.setInspectionPose(p.insp[1], p.insp[2]);

            m.updateCoolantAndFume(dt, p.active);
            m.rotateContinuousRolls(dt, p.entry, p.proc, p.lanes);
            if (p.proc > 0) {
                const wind = c.line;
                // 抱き込んで待つ間も、空マンドレルをライン速度に合わせて回しておく
                if (c.spin && c.belt > 0.4 && !wind) m.rotateTr(dt, 1, p.proc);
                if (c.head >= 1 && !c.tail) m.rotateTr(dt, wind, p.proc);
                else if (c.belt > 0.4 && wind) m.rotateTr(dt, 1, p.proc);
            }
            return { por: rp, tr: rt };
        }

        function apply(st, step, t, dt, doInspect) {
            const tel = st.telemetry;
            if (st.mode === 'roll_change') {
                const r = rollChange(step, t);
                tel.directionText = r.text;
                tel.lineSpeedMpm = 0;
                tel.rollingForceKn = 0;
                tel.coolantLpm = 0;
                if (model) {
                    model.setTcmShutters(r.shutter);
                    // 組替中はWRを開き、シフトを中立へ戻す（開始時と終了時はなめらかにつなぐ）
                    const z = step.type === 'rc_shutter_open' ? ease(t, 0, 0.10) : (step.type === 'rc_insert' ? 1 - ease(t, 0.90, 1) : 1);
                    const gap = r.mill && step.type !== 'rc_insert' ? 0.45 : 0.5;
                    model.setTcmActuators({
                        hydRollGap: ROLLING.hydRollGap + (gap - ROLLING.hydRollGap) * z,
                        imrShift: ROLLING.imrShift * (1 - z), wrShift: ROLLING.wrShift * (1 - z), bender: ROLLING.bender * (1 - z),
                        passlineWedge: ROLLING.passlineWedge + (0.4 - ROLLING.passlineWedge) * z
                    });
                    model.setRollChangerState(r);
                    // 組替中は、ミルの前後のピンチロールで帯鋼を挟んで動かないようにする
                    model.shearUnits.setMillShear(z, 0);
                    model.shearUnits.setShearPinch(z);
                    model.welderSpark.visible = false; // 溶接中に中断した場合、帯鋼の姿勢はそのまま保つ
                    model.updateCoolantAndFume(dt, false);
                }
                return;
            }
            const p = rolling(step, t, st, doInspect);
            const sp = p.speed || [0, 0, 0];
            tel.directionText = p.text;
            tel.lineSpeedMpm = sp[0];
            tel.rollingForceKn = sp[1];
            tel.coolantLpm = sp[2];
            tel.looperPct = p.looper.map(function (v) { return Math.round(v * 100); });
            tel.hInMm = p.up === WIDE ? 3.60 : 2.40;
            tel.hOutMm = 0.45;
            tel.reductionPct = Math.round((1 - tel.hOutMm / tel.hInMm) * 1000) / 10;
            tel.flatnessIUnit = p.proc > 0 ? 2.8 : 0;
            tel.flatnessLabel = p.proc > 0 ? '形状制御中 (+2.8 I)' : '待機';
            tel.shapeProfile = computeShape(tel.flatnessIUnit);
            const r = model ? draw(p, st, dt) : { por: [0, 0], tr: [0, 0] };
            tel.porRadiusMm = Math.round(Math.max(r.por[0], r.por[1]) * 2000);
            tel.ltrRadiusMm = Math.round(r.tr[0] * 2000);
            tel.rtrRadiusMm = Math.round(r.tr[1] * 2000);
        }

        return { apply: apply };
    }

    global.ZRM.createPltcmSequence = createPltcmSequence;
})(window);
