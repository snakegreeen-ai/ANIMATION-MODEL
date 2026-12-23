/**
 * V7 CGL 工程シーケンス
 * 工程と進捗(0〜1)から、コイル搬送・溶接・縦型ルーパー・テンションリール切替・搬出・ロール組替の姿勢を決める。
 * ・同じ進捗を与えれば常に同じ姿勢になる（回転のみ時間積分）
 * ・プロセス部（洗浄〜後処理）は一定速度を保ち、入側・出側の停止はルーパーの昇降だけで吸収する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const K = global.ZRM.sequenceKit;
    const seg = K.seg;
    const ease = K.ease;
    const mix = K.mix;
    const pulse = K.pulse;

    const WIDE = { w: 1.0, t: 1.0, mm: 1240, h: 0.80 };
    const NARROW = { w: 0.84, t: 0.85, mm: 1040, h: 0.65 };
    const V_PROC = 2.5;            // プロセス速度 150 m/min
    const ENTRY_FULL = 0.90;       // 入側ルーパーの通常位置（満に近い）
    const EXIT_LOW = 0.20;         // 出側ルーパーの通常位置（空に近い）

    /** 工程ごとの入側・出側速度（プロセス速度に対する比） */
    const REFILL_GAIN = 1.0824;    // 溶接中に払い出した長さを、次工程で過不足なく戻す倍率
    const EMPTY_GAIN = 0.6221;     // 出側停止中に貯めた長さを、次工程で過不足なく払い出す倍率
    const SPEED = {
        load_first: { entry: function () { return 0; }, exit: function () { return 0; } },
        thread_first: { entry: function (t) { return ease(t, 0.84, 1); }, exit: function (t) { return ease(t, 0.84, 1); } },
        steady: { entry: function () { return 1; }, exit: function () { return 1; } },
        weld: { entry: function (t) { return 1 - pulse(t, 0, 0.08, 0.92, 1); }, exit: function () { return 1; } },
        refill: { entry: function (t) { return 1 + REFILL_GAIN * pulse(t, 0, 0.15, 0.85, 1); }, exit: function () { return 1; } },
        exit_change: { entry: function () { return 1; }, exit: function (t) { return 1 - pulse(t, 0.04, 0.12, 0.50, 0.60); } },
        deliver: { entry: function () { return 1; }, exit: function (t) { return 1 + EMPTY_GAIN * pulse(t, 0, 0.15, 0.85, 1); } }
    };

    /** 速度比 f(t)−1 を 0〜t で積分（シンプソン則） */
    function integrate(f, t) {
        const n = 40;
        const h = t / n;
        let s = 0;
        for (let i = 0; i <= n; i++) s += (f(h * i) - 1) * (i === 0 || i === n ? 1 : (i % 2 ? 4 : 2));
        return s * h / 3;
    }

    function createCglSequence(model) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const calcR = Z.calcCoilRadius;
        const WAIT = L.CAR_WAIT_NORM;
        const TRN = model ? model.transferNorm : [0, 0];
        const TOUCH = model ? model.carTouch : [0, 0];
        const XRN = model ? model.exitTransfer.reelNorm : [0, 0];
        const XTOUCH = model ? model.exitTransfer.carTouch : [0, 0];
        /** 台車が全行程動いたときに増える貯蔵長(m) */
        const span = function (E) { return E.n * (E.yHigh - E.yLow); };
        const CAP = { entry: span(L.LOOPERS.entry), exit: span(L.LOOPERS.exit) };

        /** ルーパー台車の位置。入る量と出る量の差から求める */
        function looperPos(type, t, dur) {
            const s = SPEED[type];
            if (type === 'load_first' || type === 'thread_first') return [ENTRY_FULL, EXIT_LOW];
            const e0 = type === 'refill' ? ENTRY_FULL + V_PROC * L_DUR.weld * integrate(SPEED.weld.entry, 1) / CAP.entry : ENTRY_FULL;
            const x0 = type === 'deliver' ? EXIT_LOW - V_PROC * L_DUR.exit_change * integrate(SPEED.exit_change.exit, 1) / CAP.exit : EXIT_LOW;
            return [e0 + V_PROC * dur * integrate(s.entry, t) / CAP.entry, x0 - V_PROC * dur * integrate(s.exit, t) / CAP.exit];
        }
        const L_DUR = {};
        global.ZRM.buildCglFlowSteps().forEach(function (s) { L_DUR[s.type] = s.durationSec; });

        function base() {
            return {
                proc: V_PROC, por: [0, 0], lanes: { 1: false, 2: false }, laneStrip: [false, false],
                car: [[0, 0, 0], [0, 0, 0]], transfer: 0, transferCoil: false,
                wb: 0, wbCoils: [true, true, true], cutter: 0, crane: [0, 1, false, 0],
                supports: [1, 1], expands: [1, 1], peel: [0, 0], pinch: [0, 0], cut: [0, 0],
                weldHead: 0, spark: false, snubIn: [1, 1], weld: 0, spm: 0,
                tr: [0, 0], belt: [0, 0], tip: [1, 1], expandTr: [1, 1], snub: [0, 0], line: [{ on: false }, { on: false }], gate: 0, xcut: 0,
                thread: 0, tailV: 0,
                xcar: [[WAIT, 0, false], [WAIT, 0, false]], xtransfer: 0, xtransferCoil: false,
                exitWb: 1, exitCoils: [false, true, true, false], exitCrane: [0, 1, false, 0],
                agvIn: [0, true], agvOut: [0, false]
            };
        }

        /** 電極輪が a〜b で溶接しながら横行し、c までに待機側へ戻る */
        function weldPass(p, t, a, b, c) {
            p.weldHead = t < b ? seg(t, a, b) : 1 - ease(t, b, c);
            p.spark = t > a && t < b;
        }

        /** 入側（コイル搬入・装入・口出し・溶接）。PLTCMと同じ機械構成のため、時間配分も同じ考え方とする */
        function entryPart(p, type, t, first) {
            const lead = p.lead;
            const fol = p.fol;
            const A = p.A;
            const B = p.B;
            const pay = K.payoffStrip({ load_first: 'load', thread_first: 'thread', steady: 'steady', weld: 'weld' }[type] || 'run', t);
            p.laneStrip[lead] = pay.lead;
            p.laneStrip[fol] = pay.fol;
            const lane = function (i, on) { p.lanes[i + 1] = on; };
            p.wbW = [A.w, B.w, A.w];
            p.carW = [];
            p.carW[lead] = A.w;
            p.carW[fol] = B.w;
            p.agvInW = A.w;
            if (type === 'load_first') {
                p.car[1] = [WAIT, 1, true];
                const on = K.craneLoad(p, t, 0, 0.26);
                p.craneInW = B.w;
                if (t < 0.46) { p.wb = seg(t, 0.26, 0.46); p.wbCoils = [on, true, true]; p.wbW = [B.w, A.w, A.w]; } else { p.wbCoils = [false, true, true]; p.wbW = [A.w, B.w, A.w]; }
                p.agvIn = t < 0.5 ? [ease(t, 0, 0.12), false] : [1 - ease(t, 0.5, 0.66), true];
                p.cutter = pulse(t, 0.05, 0.12, 0.18, 0.25);
                p.transferCoil = t >= 0.46 && t < 0.625;
                p.transfer = TRN[0] * (ease(t, 0.47, 0.58) - ease(t, 0.80, 0.94));
                p.transferW = A.w;
                if (t < 0.625) p.car[0] = [0, TOUCH[0] * seg(t, 0.585, 0.625), false];
                else {
                    // 受取位置で十分に上昇してから前進する
                    const r = K.loadReel(t, 0.625, 1, 0);
                    const k = seg(t, 0.625, 1);
                    p.car[0] = [k < 0.62 ? ease(k, 0.16, 0.45) : r.car[0], k < 0.5 ? mix(TOUCH[0], 1, ease(k, 0, 0.16)) : r.car[1], r.car[2]];
                    p.por[0] = r.reel ? 1 : 0;
                    p.expands[0] = r.reel ? r.expand : 0;
                }
                if (t < 0.5) p.expands[0] = 0;
                p.supports[0] = t < 0.50 ? 1 : 1 - ease(t, 0.50, 0.60) + ease(t, 0.94, 1);
            } else if (type === 'thread_first') {
                p.lanes[1] = t > 0.24;
                p.lanes[2] = false;
                p.por[0] = mix(1.0, 0.97, seg(t, 0.3, 1));
                p.peel[0] = pulse(t, 0.12, 0.28, 0.46, 0.60);
                p.pinch[0] = ease(t, 0.34, 0.42);
                p.cut[0] = pulse(t, 0.45, 0.48, 0.49, 0.53);
                p.car[1] = [WAIT, 1, true];
                p.wbCoils = [K.craneLoad(p, t, 0.25, 0.86), true, true];
                p.craneW0 = A.w;
                K.craneGrab(p, t, 0, 0.25, A.w);
                if (t > 0.6) { p.agvIn = [1 - ease(t, 0.70, 0.86), true]; p.agvInW = B.w; }
                weldPass(p, t, 0.60, 0.80, 0.94);
            } else if (type === 'steady') {
                lane(lead, true);
                p.pinch[lead] = 1;
                p.por[lead] = mix(first ? 0.97 : 0.55, 0.10, t);
                const r = K.loadReel(t, 0.04, 0.50, WAIT);
                p.car[fol] = r.car;
                p.por[fol] = r.reel ? 1 : 0;
                p.expands[fol] = r.expand;
                p.supports[fol] = t < 0.04 ? 1 - ease(t, 0, 0.04) : r.support;
                p.peel[fol] = pulse(t, 0.54, 0.66, 0.80, 0.90);
                p.pinch[fol] = ease(t, 0.70, 0.76);
                p.cut[fol] = pulse(t, 0.78, 0.81, 0.82, 0.86);
                const moved = t >= 0.34;
                p.wb = moved ? 0 : seg(t, 0.06, 0.34);
                p.wbW = moved ? [B.w, A.w, B.w] : [A.w, B.w, A.w];
                p.transferCoil = moved;
                p.transferW = A.w;
                p.wbCoils = moved ? [K.craneLoad(p, t, 0.42, 0.98), true, true] : [true, true, true];
                K.craneGrab(p, t, 0, 0.40, B.w);
                p.agvInW = B.w;
                p.cutter = pulse(t, 0.44, 0.52, 0.60, 0.70);
            } else {
                p.wbW = [B.w, A.w, B.w];
                p.transferW = A.w;
                p.pinch[fol] = 1;
                p.up = B;
                if (type === 'weld') {
                    p.por[lead] = t < 0.16 ? mix(0.10, 0.012, seg(t, 0, 0.08)) : 0;
                    p.por[fol] = 1;
                    p.agvIn = [1 - ease(t, 0.30, 0.50), true];
                    p.lanes[(t < 0.25 ? lead : fol) + 1] = true;
                    p.pinch[lead] = 1 - ease(t, 0.22, 0.28);
                    p.cut[lead] = pulse(t, 0.12, 0.14, 0.15, 0.17);
                    weldPass(p, t, 0.38, 0.78, 0.94);
                    p.snubIn[lead] = 1 - ease(t, 0.10, 0.20);
                    p.transferCoil = true;
                    p.up = t > 0.24 ? B : A;
                } else if (type === 'refill') {
                    lane(fol, true);
                    p.por[fol] = mix(1, 0.85, t);
                    const got = t >= 0.38;
                    p.transferCoil = !got;
                    // 台車は、受け台の支柱がレール上から抜けた後に戻る
                    p.transfer = TRN[lead] * (ease(t, 0.03, 0.28) - ease(t, 0.76, 0.97));
                    p.car[lead] = got ? [WAIT * ease(t, 0.55, 0.74), mix(TOUCH[lead], 1, ease(t, 0.38, 0.54)), true] : [0, TOUCH[lead] * seg(t, 0.29, 0.38), false];
                } else {
                    lane(fol, true);
                    p.por[fol] = type === 'exit_change' ? mix(0.85, 0.70, t) : mix(0.70, 0.55, t);
                    p.car[lead] = [WAIT, 1, true];
                }
            }
        }

        /** 出側（リール切替・搬出） */
        function exitPart(p, type, t, first) {
            const w = p.wind;           // このサイクルで満巻になるリール
            const n = 1 - w;            // 次に巻くリール
            const A = p.A;
            const B = p.B;
            p.trW = [A.w, A.w];
            p.trW[n] = B.w;
            p.exitW = [A.w, B.w, A.w, B.w];
            p.line[w] = { on: true, head: 1 };
            if (w === 0) p.gate = 0;
            if (type === 'load_first' || type === 'thread_first') { p.tr[w] = 0.012; return; }
            if (type === 'steady') {
                p.tr[w] = mix(first ? 0.012 : 0.40, 0.66, t);
                if (!first) {
                    // 前サイクルの製品：出側クレーンが無人搬送台車へ降ろし、台車が搬出する
                    const down = t >= 0.20;
                    p.craneOutW = B.w;
                    p.exitCrane = down ? [1 - ease(t, 0.42, 0.62), ease(t, 0.28, 0.42), false, 1.55 * pulse(t, 0.20, 0.27, 0.40, 0.46)] : [1, 1 - ease(t, 0, 0.18), true, 0];
                    p.agvOut = [ease(t, 0.46, 0.62), down];
                }
                return;
            }
            if (type === 'weld') {
                p.agvOut = [first ? 0 : 1 - ease(t, 0.40, 0.60), false];
                p.tr[w] = mix(0.66, 0.82, t);
                return;
            }
            if (type === 'refill') { p.tr[w] = mix(0.82, 0.98, t); return; }
            if (type === 'exit_change') {
                p.tr[w] = t < 0.46 ? mix(0.98, 1, seg(t, 0, 0.32)) : 1;
                p.snub[w] = ease(t, 0.12, 0.18) * (1 - ease(t, 0.44, 0.50));
                p.xcut = pulse(t, 0.17, 0.20, 0.21, 0.25);
                // 尾端が抜ける → ゲート切替 → 新先端がラッパーに案内されて巻き付く
                if (t < 0.22) p.line[w] = { on: true, head: 1 };
                else p.line[w] = { on: t < 0.31, tail: seg(t, 0.22, 0.31) };
                p.tailV = t > 0.22 && t < 0.33 ? 1 : 0;
                p.gate = n === 0 ? pulse(t, 0.24, 0.32, 0.54, 0.62) : 0;
                p.belt[n] = t < 0.60 ? 0.5 * ease(t, 0.18, 0.28) + 0.5 * ease(t, 0.28, 0.34) : 1 - 0.5 * ease(t, 0.70, 0.76) - 0.5 * ease(t, 0.76, 0.86);
                const head = seg(t, 0.35, 0.50);
                p.line[n] = { on: t > 0.35, head: head };
                p.thread = t > 0.33 && t < 0.52 ? 1 : 0;
                p.tr[n] = t < 0.50 ? 0 : (t < 0.72 ? mix(0.004, 0.05, seg(t, 0.50, 0.72)) : mix(0.05, 0.13, seg(t, 0.72, 1)));
                // 満巻コイル：受け台上昇 → 先端支持を開く → マンドレル縮径 → 操作側へ抜出し → 横行台車へ降ろす
                const take = t >= 0.52;
                p.tip[w] = 1 - ease(t, 0.42, 0.50);
                p.expandTr[w] = 1 - ease(t, 0.47, 0.52);
                p.xtransfer = XRN[w] * ease(t, 0.06, 0.36);
                const landed = t >= 0.90;
                if (t < 0.52) p.xcar[w] = [mix(WAIT, 1, ease(t, 0.10, 0.26)), ease(t, 0.28, 0.42), false];
                else if (!landed) p.xcar[w] = [1 - ease(t, 0.53, 0.76), mix(1, XTOUCH[w], ease(t, 0.78, 0.90)), true];
                else p.xcar[w] = [0, XTOUCH[w] * (1 - ease(t, 0.90, 0.98)), false];
                if (take) p.tr[w] = 0;
                p.xtransferCoil = landed;
                p.xcarW = A.w;
                return;
            }
            // deliver: 横行台車 → 出側コンベヤ → 結束 → クレーン
            p.line[w] = { on: false };
            p.line[n] = { on: true, head: 1 };
            p.tr[n] = mix(0.13, 0.40, t);
            p.expandTr[w] = ease(t, 0.10, 0.20);
            p.tip[w] = ease(t, 0.02, 0.10);
            p.xtransfer = XRN[w] * (1 - ease(t, 0.03, 0.27));
            // 空の受け台は、横行台車が離れてからリール下の待機位置へ戻る
            p.xcar[w] = [WAIT * ease(t, 0.32, 0.46), 0, false];
            const w0 = 0.29;
            const w1 = 0.62;
            p.xtransferCoil = t < w0;
            p.xcarW = A.w;
            if (t < w0) { p.exitWb = 1; p.exitCoils = [false, true, true, false]; } else if (t < w1) { p.exitWb = seg(t, w0, w1); p.exitCoils = [true, true, true, false]; } else {
                const k = seg(t, 0.64, 1);
                const held = k >= 0.42;
                p.exitCoils = [false, true, true, !held];
                p.exitW = [B.w, A.w, B.w, A.w];
                p.exitCrane = held ? [ease(k, 0.75, 1), ease(k, 0.42, 0.78), true, 0] : [0, 1 - ease(k, 0, 0.26), false, 1.55 * (1 - ease(k, 0.26, 0.40))];
                p.craneOutW = A.w;
            }
        }

        const TEXT = {
            load_first: ['ライン停止中', 'クレーン搬入 → コンベヤ送り・バンド切断 → 横行台車 → 上段#1リールへ装入'],
            thread_first: ['口出し・先端溶接', '#1リール口出し → 先端をクロップ切断 → ライン内に残る帯鋼へシーム溶接 → 立上げ'],
            steady: ['定常めっき', 'めっきを連続運転（並行して、空いているペイオフリールへ次のコイルを装入）'],
            weld: ['溶接（入側停止）', '入側を停止して先行材と後続材をシーム溶接。入側ルーパーが下がりながら帯鋼を払い出し、炉とめっきは止めない'],
            refill: ['入側ルーパー再充填', '入側を増速してルーパー台車を上昇。溶接点は炉〜めっき〜調質圧延機へ進む'],
            exit_change: ['リール切替（出側停止）', '出側を停止して切断 → 空いている固定リールへ通板・ベルトラッパーで巻付け。その間は出側ルーパーが貯める'],
            deliver: ['製品コイル搬出', '満巻コイルを横行台車 → コンベヤ → 結束・ラベル → クレーンで搬出。出側を増速してルーパーを空に戻す']
        };

        /** 指定した工程・進捗の姿勢を求める */
        function pose(type, t, st) {
            const cyc = st.cycleCount;
            const p = base();
            p.lead = cyc % 2;
            p.fol = 1 - p.lead;
            p.wind = cyc % 2;
            const first = cyc === 0;
            p.A = p.lead ? NARROW : WIDE;
            p.B = p.lead ? WIDE : NARROW;
            p.up = p.A;
            p.down = p.A;
            entryPart(p, type, t, first);
            exitPart(p, type, t, first);
            const sp = SPEED[type];
            const running = type !== 'load_first' && type !== 'thread_first';
            p.proc = running ? V_PROC : V_PROC * (type === 'thread_first' ? ease(t, 0.84, 1) : 0);
            p.entry = V_PROC * sp.entry(t);
            p.exit = V_PROC * sp.exit(t);
            if (type === 'thread_first' && t < 0.60) p.entry = t > 0.24 ? 0.8 : 0;
            p.looper = looperPos(type, t, L_DUR[type]);
            // 溶接点の進み：シャー到達（切断）で1になる
            if (type === 'refill') p.weld = 0.80 * t;
            else if (type === 'exit_change') p.weld = mix(0.80, 1, seg(t, 0, 0.16));
            else if (type === 'deliver') p.weld = 1;
            if (type === 'exit_change' && t > 0.16) p.down = p.B;
            if (type === 'deliver') p.down = p.B;
            // 溶接点が通る間だけ調質圧延機のロールを開く
            const s0 = model ? model.spmPosition : 0.75;
            p.spm = p.weld > 0 ? pulse(p.weld, s0 - 0.05, s0 - 0.02, s0 + 0.04, s0 + 0.07) : 0;
            p.active = p.proc > 0.05;
            p.text = TEXT[type];
            return p;
        }

        function rollChange(type, t) {
            const r = { open: 1, stroke: 1, ext: 0, shift: 0, mill: true, oldOn: 'none', newOn: 'table' };
            if (type === 'rc_open') { r.open = ease(t, 0.10, 0.85); r.stroke = 0; r.text = '調質圧延を中断してロールを開放（帯鋼は通板を続ける）'; } else if (type === 'rc_extract') {
                r.stroke = ease(t, 0, 0.32);
                r.ext = ease(t, 0.34, 0.60) - ease(t, 0.64, 0.94);
                if (t >= 0.62) { r.mill = false; r.oldOn = t < 0.95 ? 'head' : 'table'; }
                r.text = '組替台車が前進し、使用済みワークロールをチョックごと引き抜き';
            } else {
                r.oldOn = 'table';
                r.shift = ease(t, 0, 0.14);
                r.ext = ease(t, 0.16, 0.42) - ease(t, 0.46, 0.62);
                r.mill = t >= 0.44;
                r.newOn = t < 0.16 ? 'table' : (t < 0.44 ? 'head' : 'none');
                r.stroke = 1 - ease(t, 0.63, 0.88);
                r.open = 1 - ease(t, 0.74, 1);
                r.text = 'テーブル横移動で新ロールを芯合せ → 押込み → 台車後退 → 圧下を再開';
            }
            return r;
        }

        // ------------------------------------------------------------
        // モデルへ反映
        // ------------------------------------------------------------
        function draw(p, dt, rc) {
            const m = model;
            const R = L.COIL_R;
            const ctrl = [m.por1Ctrl, m.por2Ctrl];
            const shears = [m.shear1, m.shear2];
            m.setEntryCranePose(p.crane[0], p.crane[1], p.crane[2], p.crane[3], p.craneInW);
            m.setCarrierPose(0, p.agvIn[0], p.agvIn[1], p.agvInW);
            m.setCarrierPose(1, p.agvOut[0], p.agvOut[1], p.craneOutW);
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
                ctrl[i].coil.group.scale.z = i === p.lead ? p.A.w : p.B.w;
                ctrl[i].setPeeler(p.peel[i]);
                ctrl[i].setPinch(p.pinch[i]);
                ctrl[i].setSupport(p.supports[i]);
                ctrl[i].setExpand(p.expands[i]);
                // 押えロールは装入が終わりコイルカーが離れてから下ろす
                ctrl[i].setSnubber(rp[i] > 0 ? p.snubIn[i] * (1 - ease(c[0], 0.40, 0.80)) : 0, rp[i]);
                shears[i].setCut(p.cut[i]);
                m.setReelStrip(i, rp[i]);
            });
            m.setLaneStrips(p.laneStrip[0], p.laneStrip[1]);
            m.setStripGeometryByWeld(p.up.w, p.up.t, p.down.w, p.down.t, p.weld);
            m.setLaneScale(p.lead, p.A.w, p.A.t);
            m.setLaneScale(p.fol, p.B.w, p.B.t);
            m.setWelder(p.weldHead, p.spark && Math.floor(p.weldHead * 60) % 2 === 0);
            m.entryLooper.setPos(p.looper[0]);
            m.exitLooper.setPos(p.looper[1]);

            const rt = [0, 1].map(function (i) { return p.tr[i] > 0 ? calcR(p.tr[i], 0.262, R) : 0; });
            m.setGate(p.gate);
            m.exitShear.setCut(p.xcut);
            m.setExitPinch(1);
            [0, 1].forEach(function (i) {
                const u = m.reels[i];
                u.coil.setRadius(rt[i]);
                u.coil.group.scale.z = p.trW[i];
                u.setExpand(p.expandTr[i]);
                u.setPose(p.belt[i], p.tip[i]);
                u.setSnubber(p.snub[i], rt[i] || R);
                const q = p.line[i];
                m.setReelLine(i, { on: q.on, radius: rt[i] || L.MANDREL_R, head: q.head, tail: q.tail });
                const c = p.xcar[i];
                m.exitTransfer.setCarPose(i, c[0], c[1]);
                m.exitTransfer.carCoils[i].setRadius(c[2] ? R : 0);
                m.exitTransfer.carCoils[i].group.scale.z = p.xcarW || 1;
            });
            m.exitTransfer.setTransfer(p.xtransfer);
            m.exitTransfer.transferCoil.setRadius(p.xtransferCoil ? R : 0);
            m.exitTransfer.transferCoil.group.scale.z = p.xcarW || 1;
            m.setExitConveyor(p.exitWb, p.exitCoils, p.exitW);
            m.setExitCranePose(p.exitCrane[0], p.exitCrane[1], p.exitCrane[2], p.exitCrane[3], p.craneOutW);

            m.setSpmGap(rc ? rc.open : p.spm);
            m.setRollChanger(rc || { newOn: 'table' });

            // 回転
            const V_THREAD = 3.2;
            const post = p.thread ? V_THREAD : (p.tailV ? V_THREAD : p.exit);
            const windNew = p.line[1 - p.wind].on;
            const on2 = p.line[1].on;
            m.updateProcess(dt, p.active);
            m.rotateRolls(dt, { entry: p.entry, proc: p.proc, exit: p.exit, post: post, belt2: on2 ? post : 0, snub1: p.snub[0] > 0.9 ? post : 0, snub2: p.snub[1] > 0.9 ? post : 0, lanes: p.lanes });
            if (p.tailV) m.rotateReel(dt, p.wind, V_THREAD);
            else if (!windNew) m.rotateReel(dt, p.wind, p.exit);
            if (p.thread) m.rotateReel(dt, 1 - p.wind, V_THREAD);
            else if (windNew) m.rotateReel(dt, 1 - p.wind, p.exit);
            return { por: rp, tr: rt };
        }

        const mpm = function (v) { return Math.round(v * 60); };
        function apply(st, step, t, dt) {
            const tel = st.telemetry;
            const rcMode = st.mode === 'roll_change';
            const p = rcMode ? pose(st.resume.type, st.resume.t, st) : pose(step.type, t, st);
            const rc = rcMode ? rollChange(step.type, t) : null;
            const r = model ? draw(p, dt, rc) : { por: [0, 0], tr: [0, 0] };
            const ga = st.productMode === 'GA';
            tel.headline = rcMode ? 'ワークロール組替' : p.text[0];
            tel.directionText = rc ? rc.text : p.text[1];
            tel.lineSpeedMpm = mpm(p.proc);
            tel.entrySpeedMpm = mpm(p.entry);
            tel.exitSpeedMpm = mpm(p.exit);
            tel.entryLooperPct = Math.round(p.looper[0] * 100);
            tel.exitLooperPct = Math.round(p.looper[1] * 100);
            tel.widthMm = p.weld > 0.5 || !model ? p.up.mm : p.A.mm;
            tel.hInMm = p.up.h;
            tel.hOutMm = Math.round(p.up.h * 0.99 * 1000) / 1000;
            tel.reductionPct = p.active && !(rc ? rc.open : p.spm) ? 1.0 : 0;
            tel.soakTempC = 800;
            tel.potTempC = 460;
            tel.gaTempC = ga ? 520 : 0;
            tel.coatingGsm = ga ? 45 : 90;
            tel.rollingForceKn = tel.reductionPct ? 2400 : 0;
            tel.hydraulicMpa = 14.0;
            tel.coolantLpm = p.active ? 1 : 0;
            tel.tensionInKn = p.active ? 14 : 4;
            tel.tensionOutKn = p.active ? 22 : 6;
            tel.flatnessLabel = p.active ? '形状矯正中' : '待機';
            tel.porRadiusMm = Math.round(Math.max(r.por[0], r.por[1]) * 2000);
            tel.ltrRadiusMm = Math.round(r.tr[0] * 2000);
            tel.rtrRadiusMm = Math.round(r.tr[1] * 2000);
            tel.weldPct = Math.round(p.weld * 100);
        }

        return { apply: apply, pose: pose, looperPos: looperPos };
    }

    global.ZRM.createCglSequence = createCglSequence;
})(window);
