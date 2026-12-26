/**
 * PLTCM 工程シーケンス（V12で連続運転の流れを、V14で入側の払出し・尾端切断を作り直し）
 * 溶接・POR切替 → ルーパー追込み → テンションレベラーのかみ合い変更 → トリマー停止・幅替え
 * → TCM入側の自動減速 → 溶接点で切断 → 新しい先端の巻付け → カローゼル公転
 * 工程と進捗(0〜1)から、コイル搬送・リール・溶接・ルーパー・カローゼル・検査・ロール組替の姿勢を決める。
 * ・入側は上段#1／下段#2リールをサイクルごとに交互に使用（先行＝払出し中、後続＝次コイル装入）
 *   帯鋼の先端・尾端の位置とコイルの残量は entryPayoff.js で求める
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

    // w,t: 板幅・板厚の倍率 / mm: 板厚 / mesh: テンションレベラーのかみ合い量（薄い板ほど深く曲げる） / c: 色分けの色
    const WIDE = Object.freeze({ w: 1.0, t: 1.25, mm: 3.60, mesh: 0.50, c: Object.freeze([0.10, 0.50, 0.88]) });      // 板幅1240mm
    const NARROW = Object.freeze({ w: 0.78, t: 0.85, mm: 2.40, mesh: 0.82, c: Object.freeze([0.98, 0.50, 0.05]) });   // 板幅967mm
    const FULL_V = 8.2;                   // 連続運転の速度（表示用 m/s）
    const SLOW_V = 2.6;                   // 溶接点が圧延機とシャーを通る時の速度
    const trimHalf = function (q) { return 0.62 * q.w - 0.02; };   // 刃の位置（板中心からの距離）。片側20mmを切り落とす

    // ------------------------------------------------------------
    // 速度の時間割（m/s、表示用）。コイルの残量も同じ式から求めるため、板の速さと径の減り方が食い違わない
    // ------------------------------------------------------------
    const EMPTY = 0.0008;                 // これ以下の残量は、使い切ったリールとして扱う
    const END_V = 5.5;                    // 尾端がコイルを抜ける時の入側速度
    /** 処理部（酸洗）の速度 */
    function procSpeed(type, t) {
        if (type === 'leveler_change') return FULL_V - (FULL_V - 2.4) * pulse(t, 0.08, 0.26, 0.66, 0.86);
        if (type === 'trimmer_width') return FULL_V - 3.4 * pulse(t, 0.10, 0.24, 0.66, 0.80);
        if (type === 'tcm_decel') return mix(FULL_V, 5.0, ease(t, 0.16, 0.40));
        if (type === 'rotary_shear_carousel') return mix(5.0, FULL_V, ease(t, 0.46, 0.78));
        return FULL_V;
    }
    /** 入側の速度。ルーパーを追い込む時は処理部より速く、コイルの終わりでは落とす */
    function entrySpeed(type, t) {
        if (type === 'looper_refill') return 11.0 * ease(t, 0, 0.08) - 2.8 * ease(t, 0.92, 1);
        if (type === 'steady_and_prep2') return mix(FULL_V, END_V, ease(t, 0.86, 1));
        return procSpeed(type, t);
    }
    const RUN_ORDER = ['looper_refill', 'leveler_change', 'trimmer_width', 'tcm_decel', 'rotary_shear_carousel', 'inspect_wb_exit_crane', 'steady_and_prep2'];
    const DUR = {};
    global.ZRM.buildPltcmFlowSteps().forEach(function (s) { DUR[s.type] = s.durationSec; });
    // 初回の口出し（秒）。RUN0〜の間に、ライン全体を立ち上げる
    const THREAD = Object.freeze({ GO: 3.6, SETTLE: 1.0, RUN0: 15.8 });
    const PREP_GO = 11.2;                 // 連続運転中に、次のコイルの口出しを始める時刻（秒）
    // 模型が無い時（計算だけの試験）に使う、帯鋼の長さの代表値
    const MARKS = [{ full: 13.0, empty: 12.7, shear: 5.6, wait: 1.5 }, { full: 7.6, empty: 7.3, shear: 2.6, wait: 1.5 }];

    /** 決まった時刻に決まった値を通る動き。keys=[[時刻, 値], …] の間をなめらかにつなぐ */
    function track(t, keys) {
        if (t <= keys[0][0]) return keys[0][1];
        for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], ease(t, keys[i - 1][0], keys[i][0]));
        return keys[keys.length - 1][1];
    }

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

        const marks = model && model.laneMarks ? model.laneMarks : MARKS;
        const gapLen = model && model.weldGap ? model.weldGap : 4.0;
        const PAY = Z.entryPayoff.create({ marks: marks, gap: gapLen, endSpeed: END_V, settle: 1.0 });
        const METER = Z.entryPayoff.meter({ marks: marks, gap: gapLen, order: RUN_ORDER, dur: DUR, speed: entrySpeed });
        const FULL_LANE = Object.freeze({ tail: null, head: 0 });
        /** 最初の溶接点の位置。立上げ(RUN0)から sec 秒後。ライン内の板と同じ寸法のため、止めずに通して巻き取る */
        const FIRST_AT = 3;          // 立上げを終えた時の位置（#1ブライドルの出口）
        const firstWeld = function (sec) {
            const up = DUR.por_peeler_thread - THREAD.RUN0;
            const go = function (a, b, k) { return model && model.weldTravel ? model.weldTravel(a, b, k) : mix(a, b, k); };
            if (sec < up) return go(S.welder, FIRST_AT, Math.pow(sec / up, 2));
            const k = Z.entryPayoff.runUp((sec - up) / (0.9 * DUR.steady_and_prep2));
            return k >= 1 ? null : go(FIRST_AT, 10, k);
        };
        /** 初回に立ち上げる時の入側速度と、その間に送った長さ（m） */
        const firstRun = function (sec) { return 8.2 * ease(sec, THREAD.RUN0, THREAD.RUN0 + 2.4); };
        const firstFed = function (sec) { let s = 0; for (let k = 0; k < 40; k++) s += firstRun(THREAD.RUN0 + (sec - THREAD.RUN0) * (k + 0.5) / 40); return sec > THREAD.RUN0 ? s * (sec - THREAD.RUN0) / 40 : 0; };
        const FIRST_LEFT = METER.byFed(0, marks[0].full + gapLen + firstFed(DUR.por_peeler_thread));

        // 溶接点の通過位置（モデルが無い時は代表値）
        const S = model && model.weldStations ? model.weldStations : { welder: 0.5, leveler: 4.15, notcher: 6.4, trimmer: 6.6, tcmIn: 8.3, tcmOut: 8.8, shear: 8.97 };
        const IN_LOOPER = 3.90;               // 入側ルーパーの出口付近
        const IN_TANK = 4.85;                 // 酸洗槽の後半
        const IN_PRE = 7.60;                  // 圧延前ルーパーの中
        const BEFORE_SHEAR = mix(S.tcmOut, S.shear, 0.55);
        /** 溶接点を keys=[[時刻, 位置], …] の順に、帯鋼の長さに沿って進める */
        function weldTrack(t, keys) {
            if (t <= keys[0][0]) return keys[0][1];
            for (let i = 1; i < keys.length; i++) {
                if (t < keys[i][0]) {
                    const k = ease(t, keys[i - 1][0], keys[i][0]);
                    return model && model.weldTravel ? model.weldTravel(keys[i - 1][1], keys[i][1], k) : mix(keys[i - 1][1], keys[i][1], k);
                }
            }
            return keys[keys.length - 1][1];
        }
        /** 溶接点が今ある場所の名前 */
        function weldPlace(u) {
            if (typeof u !== 'number') return '-';
            if (u <= S.welder + 1e-6) return '溶接機';
            if (u < 3) return '溶接機 → 入側ルーパー';
            if (u < 4) return '入側ルーパー（地下）';
            if (u < S.leveler - 0.03) return 'レベラーの手前';
            if (u < S.leveler + 0.03) return 'テンションレベラー';
            if (u < 5) return '酸洗槽';
            if (u < 6) return '中間ルーパー（地下）';
            if (u < S.notcher - 1e-3) return 'ノッチャーの手前';
            if (u < S.notcher + 1e-3) return 'ノッチャー（停止）';
            if (u < S.trimmer - 1e-3) return 'ノッチャー → トリマー';
            if (u < S.trimmer + 1e-3) return 'トリマー（停止）';
            if (u < 7) return 'トリマー出側';
            if (u < 8) return '圧延前ルーパー（地下）';
            if (u < S.tcmIn - 1e-3) return '圧延機の手前';
            if (u <= S.tcmOut) return '圧延機 ' + Math.min(5, 1 + Math.floor((u - S.tcmIn) / (S.tcmOut - S.tcmIn) * 4 + 1e-6)) + '号機付近';
            if (u < 9) return 'シャーの手前';
            return '切り離し済み';
        }

        /** 1工程分の既定姿勢（各工程で必要な所だけ上書きする） */
        function base() {
            return {
                entry: 0, proc: 0, active: false,
                por: [0, 0], lanes: { 1: false, 2: false }, laneStrip: [null, null], gap: null, crop: [null, null], main: true,
                car: [[0, 0, 0], [0, 0, 0]],          // [位置, 昇降, コイル有無]
                transfer: 0, transferCoil: false,
                wb: 0, wbCoils: [true, true, true], cutter: 0,
                crane: [0, 1, false, 0],
                loops: [0.05, 0.05], looper: [0.6, 0.55, 0.55],
                weld: null, mark: true,               // 溶接点の位置（null=ライン内に無い）、目印を出すか
                trimSec: null, mill: null,            // トリマー部・圧延部の速度（null=処理部と同じ）
                notch: 0, knife: 0,                   // ノッチャーの打抜き、トリマー刃の開き 0〜1
                tr: { angle: 0, belt: 0, tip: 1, frac: [0, 0], expand: [1, 1], line: 0, head: 1, snub: 0, spin: false },
                doors: [0, 0],                        // カローゼルの安全ドア [ラッパー側, コイルカー側]
                shear: 0, shearPinch: 0,
                exitCar: [0, 0, false], exitWb: 1, exitCoils: [false, true, true, false], exitCrane: [0, 1, false, 0],
                agvIn: [0, true], agvOut: [0, false],      // シャトル台車 [離れ量, コイル有無]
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
            const sec = t * step.durationSec;
            if (RUN_ORDER.indexOf(step.type) >= 0) p.entry = entrySpeed(step.type, t);
            /** リール i から合流部まで帯鋼が通り、入側速度で送っている */
            const lane = function (i, on) { p.lanes[i + 1] = on; if (on) p.laneStrip[i] = FULL_LANE; };
            p.agvInW = step.type === 'entry_wb_transfer_load1' || (step.type === 'por_peeler_thread' && t < 0.5) ? A.w : (step.type === 'steady_and_prep2' || step.type === 'por_peeler_thread' ? B.w : A.w);
            p.up = A; p.down = A; p.wA = A; p.wB = B; p.lead = lead; p.fol = fol;
            p.supports = [1, 1]; p.expands = [1, 1]; p.peel = [0, 0]; p.pinch = [0, 0]; p.cut = [0, 0];
            p.pinch[lead] = 1;
            p.supports[fol] = 1;
            p.mesh = A.mesh; p.half = trimHalf(A); p.notchHalf = 0.62 * A.w;
            const wn = [A.w, B.w, A.w];         // コンベヤ上のコイル幅（下流ほど先に使う）
            p.wbW = wn; p.exitW = [A.w, B.w, A.w, B.w]; p.trW = A.w; p.carW = [0, 0]; p.carW[fol] = B.w; p.carW[lead] = A.w;

            if (step.type === 'entry_wb_transfer_load1') {
                // ライン内には前回運転の帯鋼が通ったまま停止している
                p.looper = [0.15, 0.60, 0.60]; p.pinch[lead] = 0;
                p.gap = { tail: gapLen, head: 0 };       // ライン内の帯鋼は、溶接機の所で終わっている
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
                // 先端位置決め(低速) → 口出し → 先端を切断 → 溶接機へ送り、溶接後にライン全体を立ち上げる
                const h = PAY.thread(0, sec, THREAD.GO);
                const w0 = h.arrive + THREAD.SETTLE;
                const w1 = THREAD.RUN0 - 0.3;
                const run = ease(sec, THREAD.RUN0, THREAD.RUN0 + 3.6);
                p.entry = firstRun(sec);
                p.proc = 8.2 * run; p.active = sec > THREAD.RUN0;
                p.spark = sec > w0 && sec < w1 ? seg(sec, w0, w1) : 0;
                p.weld = !h.joined ? null : (sec < THREAD.RUN0 ? S.welder : firstWeld(sec - THREAD.RUN0));
                p.mark = sec > w1;
                p.gap = h.gap;
                // 最初の溶接でも、溶接機の入側と出側にループを作ってから溶接する
                const lp = ease(sec, h.arrive, w0) * (1 - ease(sec, THREAD.RUN0, THREAD.RUN0 + 2.6));
                p.loops = [mix(0.05, 0.95, lp), mix(0.05, 0.90, lp)];
                p.lanes[1] = sec < THREAD.RUN0 ? (h.v || 0.35 * pulse(sec, 1.2, 1.6, 3.0, 3.4)) : true;
                p.laneStrip[0] = h.on ? { tail: null, head: Math.max(0, h.e) } : null;
                p.crop[0] = h.crop;
                p.por[0] = METER.byFed(0, h.on ? h.fed + firstFed(sec) : 0);
                p.text = sec < THREAD.GO ? '#1POR 先端の位置決め → 口出し' : (sec < h.cutAt ? '口出しした先端（巻きぐせで少し曲がっている）をシャーへ送り中' : (!h.joined ? '先端をシャーで切断 → 溶接機へ通板' :
                    (sec < THREAD.RUN0 ? '溶接機の入側と出側にループを作り、ライン内の帯鋼と溶接中' : '立上げ → 地下ルーパーへ貯蔵しながら連続運転へ')));
                p.peel[0] = pulse(sec, 1.6, 3.5, 6.0, 7.6);
                p.pinch[0] = ease(sec, 5.0, 5.8);
                p.cut[0] = h.cut;
                p.car[1] = [WAIT, 1, true];
                p.wbCoils = [craneLoad(p, t, 0.25, 0.86), true, true];
                craneGrab(p, t, 0, 0.25, A.w);
                if (t > 0.6) p.agvIn = [1 - ease(t, 0.70, 0.86), true];
                p.looper = [mix(0.15, 0.90, ease(sec, THREAD.RUN0 + 0.4, step.durationSec)), 0.60, 0.60];
                p.tr.frac = [mix(0.002, 0.20, seg(sec, THREAD.RUN0, step.durationSec)), 0];
                p.speed = [Math.round(860 * run), Math.round(13200 * run), Math.round(4400 * run)];
            } else if (step.type === 'steady_and_prep2') {
                p.proc = 8.2; p.active = true;
                lane(lead, true);
                p.por[lead] = first ? METER.lastFrom(lead, step.type, t, FIRST_LEFT) : METER.at(lead, step.type, t);
                if (first) p.weld = firstWeld(DUR.por_peeler_thread - THREAD.RUN0 + sec);
                p.tr.frac = [mix(first ? 0.20 : 0.60, 0.74, t), 0];
                // 始業直後は払出し側が空なので、巻付きが安定したらすぐ公転する
                if (first) revolve(p, t, 0.05, 0.27); else standby(p);
                p.looper = [0.90, 0.60, 0.60];
                // 後続リールへの装入 → 口出し → 先端を合流部手前まで通板
                const r = loadReel(t, 0.04, 0.50, WAIT);
                p.car[fol] = r.car;
                // 口出し → 先端を切断 → 合流部の手前で、前のコイルが終わるのを待つ
                const h = PAY.prepare(fol, sec, PREP_GO);
                p.laneStrip[fol] = h.on ? { tail: null, head: h.e } : null;
                p.lanes[fol + 1] = h.v;
                p.crop[fol] = h.crop;
                p.por[fol] = r.reel ? METER.byFed(fol, h.on ? h.fed : 0) : 0;
                p.expands[fol] = r.expand;
                p.supports[fol] = t < 0.04 ? 1 - ease(t, 0, 0.04) : r.support;
                p.peel[fol] = pulse(sec, 9.4, 11.1, 13.6, 15.2);
                p.pinch[fol] = ease(sec, 12.6, 13.4);
                p.cut[fol] = h.cut;
                // コンベヤ1ピッチ送り → クレーン補給
                const moved = t >= 0.34;
                p.wb = moved ? 0 : seg(t, 0.06, 0.34);
                p.wbW = moved ? [B.w, A.w, B.w] : [A.w, B.w, A.w];
                p.transferCoil = moved;
                p.transferW = A.w;
                p.wbCoils = moved ? [craneLoad(p, t, 0.42, 0.98), true, true] : [true, true, true];
                craneGrab(p, t, 0, 0.40, B.w);
                p.cutter = pulse(t, 0.44, 0.52, 0.60, 0.70);
                // 前サイクルの製品：出側クレーンがシャトル台車へ降ろし、台車が搬出する
                if (!first) {
                    const down = t >= 0.20;
                    p.craneW = B.w;
                    p.exitCrane = down ? [1 - ease(t, 0.42, 0.62), ease(t, 0.28, 0.42), false, 1.55 * pulse(t, 0.20, 0.27, 0.40, 0.46)] : [1, 1 - ease(t, 0, 0.18), true, 0];
                    p.agvOut = [ease(t, 0.46, 0.62), down];
                }
                p.speed = [860, 13200, 4400];
                p.text = '連続圧延中。並行して、次のコイルを' + (fol ? '下段#2' : '上段#1') + 'リール（POR）へ装入して口出し';
            } else if (step.type === 'weld_with_looper') {
                p.proc = 8.2; p.active = true;
                // 尾端がコイルを抜ける → シャーで停止・切断 → 溶接機まで通板。次のコイルの先端が後を追い、突き合わせて溶接する
                const ch = PAY.change(lead, sec);
                const w1 = step.durationSec - 0.8;
                p.entry = ch.v;
                p.agvIn = [1 - ease(t, 0.30, 0.50), true];
                p.agvOut = [first ? 0 : 1 - ease(t, 0.40, 0.60), false];
                p.por[fol] = METER.byFed(fol, ch.fed);
                p.laneStrip[lead] = ch.tail > 0 ? { tail: ch.tail, head: 0 } : null;
                p.laneStrip[fol] = { tail: null, head: Math.max(0, ch.head) };
                p.gap = ch.gap;
                p.lanes[lead + 1] = ch.tail > 0;
                p.lanes[fol + 1] = ch.headV;
                p.pinch[lead] = 1 - ease(sec, ch.go + 0.6, ch.go + 1.4);
                p.pinch[fol] = 1;
                p.cut[lead] = ch.cut;
                p.crop[lead] = ch.crop;
                const d = ease(sec, ch.arrive, ch.weldFrom);
                const flat = 0.05 * (1 - ease(sec, 0, 0.8));       // 尾端が通る前に、板のたるみを取る
                p.loops = [mix(flat, 0.95, d), mix(flat, 0.90, d)];
                p.spark = sec > ch.weldFrom && sec < w1 ? seg(sec, ch.weldFrom, w1) : 0;
                if (sec >= ch.headGo) p.up = B;
                if (ch.joined) { p.weld = S.welder; p.mark = sec > ch.weldFrom; }
                p.looper = [mix(0.90, 0.12, t), 0.60, 0.60];
                p.tr.frac = [mix(0.74, 0.88, t), 0];
                standby(p);
                p.transferCoil = true; p.transferW = A.w;
                p.wbW = [B.w, A.w, B.w];
                p.speed = [850, 12900, 4200];
                p.text = sec < ch.go ? '前のコイルの尾端をシャーの位置で止めて切断' : (!ch.joined ? '切った尾端を溶接機へ通板。' + (fol ? '下段#2' : '上段#1') + 'リール（POR）の先端がすぐ後を追う' :
                    '溶接機の入側と出側にループを作ってレーザー溶接中。入側は停止、ルーパー吐出で圧延は継続');
            } else if (step.type === 'looper_refill') {
                p.proc = 8.2; p.active = true;
                lane(fol, true);
                p.por[fol] = METER.at(fol, step.type, t);
                p.pinch[lead] = 0; p.pinch[fol] = 1;
                p.up = B;
                p.weld = weldTrack(t, [[0.04, S.welder], [1, IN_LOOPER]]);
                const rel = ease(t, 0, 0.35);
                p.loops = [mix(0.95, 0.05, rel), mix(0.90, 0.05, rel)];
                p.looper = [mix(0.12, 0.90, t), 0.60, 0.60];
                p.tr.frac = [mix(0.88, 0.92, t), 0];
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
                p.text = '溶接完了 → 入側を高速にしてルーパーを追い込み（空になったルーパーへ板をためる）';
            } else if (step.type === 'leveler_change' || step.type === 'trimmer_width' || step.type === 'tcm_decel') {
                p.active = true; p.proc = procSpeed(step.type, t);
                p.por[fol] = METER.at(fol, step.type, t);
                lane(fol, true);
                p.pinch[lead] = 0; p.pinch[fol] = 1;
                p.car[lead] = [WAIT, 1, true];
                p.up = B; p.wbW = [B.w, A.w, B.w];
                standby(p);
                p.speed = [900, 13000, 4300];
                if (step.type === 'leveler_change') {
                    // 処理部を減速 → 溶接点が来る前にロールを開放 → 通過 → 次の板のかみ合い量まで押し込む
                    p.trimSec = FULL_V; p.mill = FULL_V;
                    p.weld = weldTrack(t, [[0, IN_LOOPER], [0.40, S.leveler - 0.012], [0.52, S.leveler + 0.012], [0.68, S.leveler + 0.05], [1, IN_TANK]]);
                    p.mesh = track(t, [[0.24, A.mesh], [0.36, -1], [0.54, -1], [0.68, B.mesh]]);
                    p.looper = [0.90, 0.60 - 0.22 * pulse(t, 0.12, 0.60, 0.70, 1), 0.60];
                    p.tr.frac = [mix(0.92, 0.945, t), 0];
                    p.text = t < 0.24 ? '溶接点がレベラーに接近 → 処理部を減速' : (t < 0.54 ? 'テンションレベラーのロールを開放して溶接点を通す' : 'インターメッシュ（ロールのかみ合い量）を次の板に合わせて変更 → 増速');
                } else if (step.type === 'trimmer_width') {
                    // 溶接点をノッチャーで止めて切り欠き、トリマーで止めて刃の幅を替える
                    p.mill = FULL_V;
                    p.trimSec = t < 0.24 ? FULL_V * (1 - ease(t, 0.06, 0.24)) : (t < 0.46 ? 1.2 * pulse(t, 0.36, 0.39, 0.43, 0.46) : track(t, [[0.68, 0], [0.80, 10.4], [0.90, 10.4], [1, FULL_V]]));
                    p.weld = weldTrack(t, [[0, IN_TANK], [0.24, S.notcher], [0.36, S.notcher], [0.46, S.trimmer], [0.68, S.trimmer], [1, IN_PRE]]);
                    p.notch = pulse(t, 0.26, 0.30, 0.31, 0.35);
                    p.notchHalf = 0.62 * track(t, [[0.14, A.w], [0.24, Math.min(A.w, B.w)], [0.36, Math.min(A.w, B.w)], [0.46, B.w]]);
                    p.knife = pulse(t, 0.46, 0.50, 0.62, 0.66);
                    p.half = track(t, [[0.50, trimHalf(A)], [0.62, trimHalf(B)]]);
                    p.mesh = B.mesh;
                    p.looper = [0.90, track(t, [[0.08, 0.60], [0.68, 0.92], [1, 0.60]]), track(t, [[0.08, 0.60], [0.70, 0.12], [1, 0.52]])];
                    p.tr.frac = [mix(0.945, 0.975, t), 0];
                    p.text = t < 0.24 ? '溶接点が接近 → トリマー部だけを減速・停止（圧延はルーパーで継続）' : (t < 0.36 ? 'ノッチャーで停止し、溶接部の板端を切り欠き' :
                        (t < 0.68 ? 'トリマーで停止し、刃の幅を ' + Math.round(trimHalf(A) * 2000) + ' → ' + Math.round(trimHalf(B) * 2000) + ' mm へ変更' : '幅替え完了 → トリマー部を再起動してルーパーを戻す'));
                } else {
                    // 圧延機の手前の検出器が溶接点を見つけると、自動で減速して圧延機の中を低速で通す
                    p.mill = mix(FULL_V, SLOW_V, ease(t, 0.12, 0.34));
                    p.trimSec = mix(FULL_V, 4.2, ease(t, 0.16, 0.40));
                    p.weld = weldTrack(t, [[0, IN_PRE], [0.38, S.tcmIn - 0.03], [0.90, S.tcmOut], [1, BEFORE_SHEAR]]);
                    p.mesh = B.mesh; p.half = trimHalf(B); p.notchHalf = 0.62 * B.w;
                    p.looper = [0.90, 0.60, mix(0.52, 0.60, ease(t, 0.2, 1))];
                    // 溶接点が通る間だけ圧下とベンディングをゆるめ、板厚の設定を走りながら切り替える
                    const soft = pulse(t, 0.34, 0.42, 0.88, 0.97);
                    p.actuators = Object.assign({}, ROLLING, { hydRollGap: ROLLING.hydRollGap - 0.08 * soft, bender: ROLLING.bender - 0.35 * soft });
                    p.tr.frac = [mix(0.975, 0.99, t), 0];
                    p.speed = [Math.round(900 * p.mill / FULL_V), Math.round(13000 - 3200 * soft), Math.round(mix(4300, 2600, ease(t, 0.12, 0.34)))];
                    p.text = t < 0.12 ? '溶接点検出器（WPD）が圧延機の手前で溶接点を検出' : (t < 0.36 ? 'TCM入側で自動減速中' : (t < 0.90 ? '低速で溶接点を圧延機に通し、板厚の設定を走りながら変更' : '溶接点が圧延機を通過 → シャーで切断の準備'));
                }
            } else if (step.type === 'rotary_shear_carousel') {
                // 低速のまま溶接点で切断し、新しい先端が巻き付いてから全体を増速する
                const up = ease(t, 0.46, 0.78);
                p.mill = mix(SLOW_V, FULL_V, up); p.trimSec = mix(4.2, FULL_V, up); p.proc = procSpeed(step.type, t); p.active = true;
                lane(fol, true);
                p.por[fol] = METER.at(fol, step.type, t);
                p.pinch[lead] = 0; p.pinch[fol] = 1;
                p.car[lead] = [WAIT, 1, true];
                p.up = B; p.mesh = B.mesh; p.half = trimHalf(B); p.notchHalf = 0.62 * B.w;
                p.weld = t < 0.24 ? weldTrack(t, [[0, BEFORE_SHEAR], [0.235, S.shear]]) : (t < 0.30 ? 9 : 10);
                p.mark = t < 0.24;
                p.looper = [0.90, 0.60, 0.60 + 0.10 * pulse(t, 0, 0.35, 0.55, 1)];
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
                p.speed = [Math.round(900 * p.mill / FULL_V), 13000, Math.round(mix(2600, 4300, up))];
                p.text = t < 0.28 ? 'シャー前ピンチロールで挟み、溶接点を低速のまま切断' : (t < 0.46 ? '待機中のベルトラッパーが新しい先端を巻付け' : 'ラインを増速 → 満巻コイルをコイルカーで払出し → 安全ドア閉');
            } else if (step.type === 'inspect_wb_exit_crane') {
                p.proc = 8.2; p.active = true;
                lane(fol, true);
                p.por[fol] = METER.at(fol, step.type, t);
                p.mesh = B.mesh; p.half = trimHalf(B); p.notchHalf = 0.62 * B.w;
                p.pinch[lead] = 0; p.pinch[fol] = 1;
                p.car[lead] = [WAIT, 1, true];
                p.up = B; p.down = B; p.trB = B.w; p.exitCarW = A.w;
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
            const rp = [0, 1].map(function (i) { return p.por[i] > EMPTY ? calcR(p.por[i], 0.28, R) : 0; });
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
                shears[i].setCrop(p.crop[i] ? p.crop[i][0] : 1, p.crop[i] ? p.crop[i][1] : 0);
            });
            m.setPorTangents(rp[0], rp[1]);
            m.setStripVisibility(p.laneStrip[0], p.laneStrip[1], p.main);
            m.setLaneScale(p.lead, p.wA.w, p.wA.t, p.wA.c);
            m.setLaneScale(p.fol, p.wB.w, p.wB.t, p.wB.c);
            m.setEntryGap(p.gap);
            m.setWeldLoops(p.loops[0], p.loops[1]);
            m.setWeldPose(p.spark, p.spark > 0, dt);
            m.looperEntry.setPos(p.looper[0]);
            m.looperMid.setPos(p.looper[1]);
            m.looperPreTcm.setPos(p.looper[2]);
            m.setLevelerMesh(p.mesh);
            m.setNotcher(p.notchHalf, p.notch);
            m.trimmer.setHalfWidth(p.half + 0.03 * p.knife);
            m.trimmer.setTrimming(p.main && p.knife < 0.05);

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
            // 帯鋼の形が決まってから、溶接点の位置に合わせて板幅・板厚・色を切り替える
            m.setWeldPosition(p.weld, p.up, p.down, p.mark);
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
            const mill = p.mill === null ? p.proc : p.mill;
            m.rotateContinuousRolls(dt, p.entry, p.proc, p.lanes, p.trimSec === null ? p.proc : p.trimSec, mill);
            if (mill > 0) {
                const wind = c.line;
                // 抱き込んで待つ間も、空マンドレルをライン速度に合わせて回しておく
                if (c.spin && c.belt > 0.4 && !wind) m.rotateTr(dt, 1, mill);
                if (c.head >= 1 && !c.tail) m.rotateTr(dt, wind, mill);
                else if (c.belt > 0.4 && wind) m.rotateTr(dt, 1, mill);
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
                        passlineWedge: ROLLING.passlineWedge + (0.4 - ROLLING.passlineWedge) * z,
                        release: z
                    });
                    model.setRollChangerState(r);
                    // 組替中は、ミルの前後のピンチロールで帯鋼を挟んで動かないようにする
                    model.shearUnits.setMillShear(z, 0);
                    model.shearUnits.setShearPinch(z);
                    model.stopWeldArc(dt); // 溶接中に中断した場合、帯鋼の姿勢はそのまま保つ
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
            // 圧延機に入っている板の厚さ（溶接点が圧延機に入ると次の板へ切り替わる）
            tel.hInMm = (p.weld !== null && p.weld >= S.tcmIn ? p.up : p.down).mm;
            tel.weldPos = p.weld;
            tel.weldPlace = p.weld === null ? 'ライン内になし（次の溶接待ち）' : weldPlace(p.weld);
            tel.levelerMeshMm = p.mesh < 0 ? -1 : Math.round(p.mesh * L.TL_MESH_MAX * 10000) / 10;
            tel.trimWidthMm = Math.round(p.half * 2000);
            const mpm = function (v) { return Math.round(v / FULL_V * 900); };
            tel.sectionMpm = [mpm(p.entry), mpm(p.proc), mpm(p.trimSec === null ? p.proc : p.trimSec), mpm(p.mill === null ? p.proc : p.mill)];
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
