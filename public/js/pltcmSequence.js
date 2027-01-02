/**
 * PLTCM 工程シーケンス（V12で連続運転の流れを、V14で入側の払出し・尾端切断を作り直し）
 * 溶接・POR切替 → ルーパー追込み → テンションレベラーのかみ合い変更 → トリマー停止・幅替え
 * → TCM入側の自動減速 → 溶接点で切断 → 新しい先端の巻付け → カローゼル公転 → 空のマンドレルへスリーブを挿入
 * 工程と進捗(0〜1)から、コイル搬送・リール・溶接・ルーパー・カローゼル・検査・ロール組替の姿勢を決める。
 * ・入側は上段#1／下段#2リールをサイクルごとに交互に使用（先行＝払出し中、後続＝次コイル装入）
 *   帯鋼の先端・尾端の位置とコイルの残量は entryPayoff.js で求める
 * ・板の速さ・溶接点・ルーパー・コイル径は pltcmFlow.js（V18）が、実際の速度を積み上げて求める。ここでは決め打ちしない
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

    // w,t: 板幅・板厚の倍率 / mm: 入側の板厚 / out: 圧延後の板厚 / mesh: テンションレベラーのかみ合い量（薄い板ほど深く曲げる） / c: 色分けの色
    const WIDE = Object.freeze({ w: 1.0, t: 1.25, mm: 3.00, out: 0.80, mesh: 0.50, c: Object.freeze([0.10, 0.50, 0.88]) });      // 板幅1240mm
    const NARROW = Object.freeze({ w: 0.78, t: 0.85, mm: 2.40, out: 0.50, mesh: 0.82, c: Object.freeze([0.98, 0.50, 0.05]) });   // 板幅967mm
    const trimHalf = function (q) { return 0.62 * q.w - 0.02; };   // 刃の位置（板中心からの距離）。片側20mmを切り落とす

    const EMPTY = 0.0008;                 // これ以下の残量は、使い切ったリールとして扱う
    const MPM = 60;                       // m/s → m/min
    const DUR = {};
    global.ZRM.buildPltcmFlowSteps().forEach(function (s) { DUR[s.type] = s.durationSec; });
    const THREAD = Object.freeze({ GO: 3.6, SETTLE: 1.0 });       // 初回の口出し（秒）
    const PREP_SEC = 18;                  // コンベヤ送りとクレーン補給の長さ（秒）
    const FULL_FORCE = 13200;             // 圧延荷重（kN）
    const ENTRY_TENSION = 28;             // ペイオフリールが板に与える張力（kN、板幅1240mm）
    const FULL_COOLANT = 4400;            // クーラント流量（L/min）
    // カローゼルの公転が終わってからの秒：スリーブの挿入 → 先端支持 → ラッパーの抱込み
    const SLEEVE_IN = Object.freeze({
        door: [0, 1.2], go: [0.9, 2.6], unclamp: [2.5, 2.8], push: [2.7, 4.6], expand: [4.7, 5.4], pull: [5.3, 6.6], back: [6.4, 8.0], shut: [7.8, 9.0],
        exitTip: [0.2, 1.2],              // 公転で払出側へ来た、巻取り中の軸を支える
        tip: [8.2, 9.2], rise: [8.9, 10.2], hug: [10.2, 11.4]
    });
    const RETURN_SEC = 13;                // 横行台車からコイルカーへ渡し、待機位置へ進むまで（秒）
    // 模型が無い時（計算だけの試験）に使う、帯鋼の長さの代表値
    const MARKS = [{ full: 14.96, empty: 14.94, shear: 4.25, wait: 0.92 }, { full: 7.62, empty: 7.59, shear: 2.90, wait: 0.92 }];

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
        const PAY = Z.entryPayoff.create({ marks: marks, gap: gapLen, endSpeed: Z.PLTCM_SPEED.END_V, settle: THREAD.SETTLE });
        const SLEEVE_WAIT = Z.PLTCM_LAYOUT ? (L.SLEEVE.Z_TAKE - L.SLEEVE.Z_WAIT) / (L.SLEEVE.Z_TAKE - L.SLEEVE.Z_PUSH) : 0.47;
        const TR_CORE = L.SLEEVE.R + 0.006;     // スリーブに巻き始めた時の半径
        const FULL_LANE = Object.freeze({ tail: null, head: 0 });
        // 溶接点の通過位置（モデルが無い時は代表値）
        const S = model && model.weldStations ? model.weldStations : Z.PLTCM_SPEED.STATIONS;
        const LIMIT = Z.PLTCM_SPEED.LIMIT;
        const FLOW = Z.createPltcmFlow({ info: model && model.flowInfo, stations: S, pay: PAY, marks: marks, gap: gapLen, dur: DUR, ratio: [WIDE.mm / WIDE.out, NARROW.mm / NARROW.out] });
        const RUN0 = FLOW.RUN0;
        const PREP = Z.entryPrep.create({ pay: PAY, flow: FLOW, wait: WAIT });     // 空いたリールへの前詰め
        const CORE = 0.002;                   // 巻き始めの残り（空のマンドレルに見えない程度の薄さ）
        /** 巻取り中のコイルの大きさ（0〜1）。next: 切断の後に巻き始めた方 */
        const woundPart = function (cyc, f, next) { return CORE + (1 - CORE) * FLOW.woundPart(cyc, f, next); };
        /** 速度の計算結果を、姿勢へ写す */
        function useFlow(p, f, A, B) {
            const mesh = (f.levelerDone > 0.5 ? B : A).mesh;
            const thin = Math.min(A.w, B.w);
            p.entry = f.entry; p.proc = f.proc; p.trimSec = f.trim; p.mill = f.mill; p.out = f.out; p.ratio = f.ratio;
            p.active = f.proc > 0.05;
            p.looper = [f.pos0, f.pos1, f.pos2];
            p.weld = f.weld;
            p.ahead = f.ahead;
            p.mesh = mix(mesh, -1, f.open);
            p.half = mix(trimHalf(A), trimHalf(B), f.blade);
            p.notchHalf = 0.62 * (f.width < 1 ? mix(A.w, thin, f.width) : mix(thin, B.w, f.width - 1));
            p.notch = pulse(f.notch, 0.3, 0.7, 0.9, 1.4);
            p.knife = pulse(f.knife, 0, 0.5, 2.7, 3.2);
        }
        /** レベラーの前後で何をしているか */
        function levelerText(f) {
            if (f.open > 0) return 'テンションレベラーのロールを開放。止めずに ' + Math.round(f.proc * MPM) + ' m/min の低速で溶接点を通す';
            if (f.levelerDone < 0.5) return '溶接点がレベラーに接近 → 酸洗を止めずに減速';
            return f.proc < LIMIT.proc - 0.1 ? 'インターメッシュ（ロールのかみ合い量）を次の板に合わせて閉じ、再加速中' : 'レベラーの変更完了。溶接点は ' + Math.round(f.proc * MPM) + ' m/min で酸洗槽を進む';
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
                entry: 0, proc: 0, active: false, out: 0, ratio: 1, tension: 0, ahead: null, feed: null,
                por: [0, 0], lanes: { 1: false, 2: false }, laneStrip: [null, null], gap: null, scrap: [null, null], flap: [0, 0], main: true,
                car: [[0, 0, 0], [0, 0, 0]],          // [位置, 昇降, コイル有無]
                transfer: 0, transferCoil: false,
                wb: 0, wbCoils: [true, true, true], cutter: 0,
                crane: [0, 1, false, 0],
                loops: [0, 0], looper: [0.15, 0.15, 0.92],
                weld: null, mark: true,               // 溶接点の位置（null=ライン内に無い）、目印を出すか
                trimSec: null, mill: null,            // トリマー部・圧延部の速度（null=処理部と同じ）
                notch: 0, knife: 0,                   // ノッチャーの打抜き、トリマー刃の開き 0〜1
                tr: { angle: 0, belt: 0, tip: 1, exitTip: 0, frac: [0, 0], expand: [1, 0], sleeve: [true, false], line: 0, head: 1, snub: 0, spin: false },
                doors: [0, 0, 0],                     // カローゼルの安全ドア [ラッパー側, コイルカー側, スリーブ用]
                sleeve: { car: SLEEVE_WAIT, clamp: 1, push: 0, feed: 0, loaded: true },     // スリーブ挿入装置。扉の外で、次の1本を持って待つ
                shear: 0, shearPinch: 0,
                exitCar: [0, 0, false], exitWb: 1, exitCoils: [false, true, true, false], exitCrane: [0, 1, false, 0],
                agvIn: [0, true], agvOut: [0, false],      // シャトル台車 [離れ量, コイル有無]
                insp: [false, 0, 0], actuators: ROLLING
            };
        }

        /**
         * カローゼルの公転。t0 に始めて t1 に終わる。
         * 先端支持を外す → 180°公転 → 縮めたマンドレルへスリーブを挿入 → 先端支持 → ラッパーがピットから上がり、下から抱き込んで切断を待つ
         * dur: t の 0〜1 が何秒か。戻り値は、挿入中の説明（していない時は空）
         */
        function revolve(p, t, t0, t1, dur) {
            const c = p.tr;
            const s = (t - t1) * dur;
            const k = function (n) { return ease(s, SLEEVE_IN[n][0], SLEEVE_IN[n][1]); };
            c.angle = ease(t, t0, t1);
            c.tip = t < t0 ? 1 - ease(t, t0 - 0.03, t0) : k('tip');
            c.exitTip = s > 0 ? k('exitTip') : 0;
            c.belt = 0.5 * k('rise') + 0.5 * k('hug');
            c.expand[1] = k('expand');
            const put = s >= SLEEVE_IN.push[1];                     // 押し切ったスリーブは、マンドレルに残る
            c.sleeve[1] = put;
            p.doors[2] = k('door') - k('shut');
            p.sleeve = { car: SLEEVE_WAIT + (1 - SLEEVE_WAIT) * (k('go') - k('back')), clamp: 1 - k('unclamp') + ease(s, SLEEVE_IN.back[0], SLEEVE_IN.back[0] + 0.5), push: k('push') - k('pull'), feed: 0, loaded: !put };
            if (s < 0 || s > SLEEVE_IN.hug[1]) return '';
            return s < SLEEVE_IN.go[1] ? '小さな扉を開け、スリーブの供給台車を空のリールの正面へ' : (s < SLEEVE_IN.push[1] ? 'クランプを開き、プッシャーでスリーブを縮めたマンドレルへ押し込む' :
                (s < SLEEVE_IN.pull[1] ? 'マンドレルを広げてスリーブを内側から固定 → プッシャーを引く' : (s < SLEEVE_IN.tip[1] ? '供給台車が扉の外へ戻り、扉を閉める → 先端支持で軸の先を支える' : 'ベルトラッパーがピットから上がり、スリーブを抱き込んで次の先端を待つ')));
        }
        /** ラックから次のスリーブを1本取り、扉の外の待機位置へ戻る。t: 0〜1 */
        function refillSleeve(p, t) {
            const feed = seg(t, 0.14, 0.78);
            const got = t >= 0.78;
            p.sleeve = { car: SLEEVE_WAIT * (1 - ease(t, 0.02, 0.12) + ease(t, 0.80, 0.94)), clamp: got ? 1 : 1 - ease(t, 0.09, 0.13), push: 0, feed: got ? 0 : feed, loaded: got };
        }
        /** 挿入を終え、次の補充を待っている供給台車（空） */
        function emptySleeveCar(p) { p.sleeve.loaded = false; }
        /** 公転を終え、払出側で巻き取りながらラッパーが次の先端を待っている姿勢 */
        function standby(p) {
            p.tr.angle = 1; p.tr.belt = 1; p.tr.tip = 1; p.tr.exitTip = 1; p.tr.expand = [1, 1]; p.tr.sleeve = [true, true];
        }

        /** 板破断の後の、途中のコイルの払い出しと、ラッパー側への巻き付け */
        const breakReel = Z.createPltcmBreakReel({ revolve: revolve, refill: refillSleeve, CORE: CORE, WAIT: SLEEVE_WAIT, model: model, radius: function (v) { return calcR(v, TR_CORE, L.COIL_R); } });

        /** 溶接を終えてから発進するまでの説明。reel: 払出し中のリール */
        function releaseText(rel, reel) {
            return rel.absorbing ? '溶接完了 → 入側と出側のループを吸収（' + reel + 'PORを巻き戻す向きに回し、たるみを取る）' : reel + 'PORに張力を入れ、板がぴんと張るのを確かめる（張るまで発進しない）';
        }

        /** 横行台車のコイルを、コイルカー i が受け取って待機位置まで進む。q: 0〜1 */
        function receive(p, i, q, width) {
            const r = K.receiveCoil(q, TRN[i], TOUCH[i], WAIT);
            p.transferCoil = !r.got; p.transferW = width;
            p.transfer = r.transfer;
            p.car[i] = r.car;
        }
        /** 空いたリールの段取りの説明 */
        function nextText(pr, i) {
            if (!pr) return '';
            const name = i ? '下段#2' : '上段#1';
            return pr.waiting ? '。' + name + 'は、DEFロール手前のPHOTO CELLが先端を見つけて停止・待機' : (pr.loading ? '。空いた' + name + 'へ、すぐに次のコイルを装入中' + (pr.note ? '（' + pr.note + '）' : '') : '。' + name + 'は次のコイルを口出し中');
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
            const f = FLOW.at(cyc, step.type, sec);
            const running = Boolean(f) && (step.type !== 'por_peeler_thread' || sec >= RUN0);
            /** リール i から合流部まで帯鋼が通り、入側速度で送っている */
            const lane = function (i, on) { p.lanes[i + 1] = on; if (on) p.laneStrip[i] = FULL_LANE; };
            p.agvInW = step.type === 'entry_wb_transfer_load1' || (step.type === 'por_peeler_thread' && t < 0.5) ? A.w : (step.type === 'steady_and_prep2' || step.type === 'por_peeler_thread' ? B.w : A.w);
            p.up = A; p.down = A; p.wA = A; p.wB = B; p.lead = lead; p.fol = fol;
            p.supports = [1, 1]; p.expands = [1, 1]; p.peel = [0, 0]; p.pinch = [0, 0]; p.cut = [0, 0];
            p.pinch[lead] = step.type === 'por_peeler_thread' || step.type === 'steady_and_prep2' || step.type === 'weld_with_looper' ? 1 : 0;
            // 今、板を払い出しているリール
            p.reel = first && !running || step.type === 'steady_and_prep2' || step.type === 'por_peeler_thread' ? lead : fol;
            const afterCut = function (s0) { return PREP.run(p, lead, s0 - PAY.change(lead, 0).go, cyc + 1); };
            p.mesh = A.mesh; p.half = trimHalf(A); p.notchHalf = 0.62 * A.w;
            if (running) { useFlow(p, f, A, B); p.tension = 1; }
            const wn = [A.w, B.w, A.w];         // コンベヤ上のコイル幅（下流ほど先に使う）
            p.wbW = wn; p.exitW = [A.w, B.w, A.w, B.w]; p.trW = A.w; p.carW = [0, 0]; p.carW[fol] = B.w; p.carW[lead] = A.w;

            if (step.type === 'entry_wb_transfer_load1') {
                // ライン内には前回運転の帯鋼が通ったまま停止している
                p.gap = { tail: gapLen, head: 0 };       // ライン内の帯鋼は、溶接機の所で終わっている
                // 下段#2は装入済みで、先端が合流ロールの手前で待っている
                PREP.ready(p, 1, 0);
                const on = craneLoad(p, t, 0, 0.26);
                p.craneInW = B.w;
                const fedOne = t >= 0.74;
                p.wb = fedOne ? 0 : seg(t, 0.52, 0.74);
                p.wbCoils = fedOne ? [false, true, true] : [on, true, true];
                p.wbW = fedOne ? [A.w, B.w, A.w] : [B.w, A.w, A.w];
                p.agvIn = t < 0.5 ? [ease(t, 0, 0.12), false] : [1 - ease(t, 0.5, 0.66), true];
                p.cutter = pulse(t, 0.28, 0.35, 0.41, 0.48);
                // 横行台車のコイルを台車が受け取り、上段#1へ。空いた横行台車へは、コンベヤがすぐ次のコイルを送る
                p.transferCoil = t < 0.175 || fedOne;
                p.transferW = A.w;
                p.transfer = TRN[0] * (ease(t, 0.02, 0.13) - ease(t, 0.38, 0.51));
                p.expands[0] = 0;
                p.supports[0] = 1 - ease(t, 0.04, 0.13);
                if (t < 0.175) p.car[0] = [0, TOUCH[0] * seg(t, 0.135, 0.175), false];
                else {
                    // 受取位置で十分に上昇してから前進し、高さ用の PHOTO CELL で一時停止する
                    const r = loadReel(t, 0.175, 0.92, 0, WAIT, TOUCH[0]);
                    p.car[0] = r.car;
                    p.por[0] = r.reel ? 1 : 0;
                    p.expands[0] = r.expand;
                    p.supports[0] = r.support;
                    if (r.note) p.say = '上段#1リール：' + r.note;
                }
                p.tr.frac = [CORE, 0];
                p.text = p.say || 'コイルを横行台車で運び、上段#1リール（POR）へ装入。下段#2は装入済みで、先端が合流ロール（DEFロール）の手前で待機';
            } else if (step.type === 'por_peeler_thread') {
                // 先端位置決め(低速) → 口出し → 先端を切断 → 溶接機へ送り、溶接後にライン全体を立ち上げる
                const h = PAY.thread(0, sec, THREAD.GO);
                const w0 = h.arrive + THREAD.SETTLE;
                const w1 = RUN0 - Z.entryPayoff.RELEASE.run;
                const rel = PAY.release(w1).at(sec);
                p.spark = sec > w0 && sec < w1 ? seg(sec, w0, w1) : 0;
                if (!running) p.weld = h.joined ? S.welder : null;
                p.mark = sec > w1;
                p.tension = rel.tension;
                p.gap = h.gap;
                // 最初の溶接でも、溶接機の入側と出側にループを作ってから溶接する
                const up = ease(sec, h.arrive, w0) * rel.loop;
                p.loops = [0.95 * up, 0.90 * up];
                p.lanes[1] = running ? true : (h.v || rel.back || 0.35 * pulse(sec, 1.2, 1.6, 3.0, 3.4));
                p.laneStrip[0] = h.on ? { tail: null, head: Math.max(0, h.e) } : null;
                p.scrap[0] = h.scrap;
                p.flap[0] = h.flap;
                p.por[0] = running ? FLOW.coilAfter(0, f) : FLOW.coilBefore(0, h.on ? h.fed : 0);
                p.text = sec < THREAD.GO ? '#1POR 先端の位置決め → 口出し' : (sec < h.cutAt ? '口出しした先端（巻きぐせで少し曲がっている）をシャーへ送り中' : (h.cutting ? '先端を2回に分けて切断。切れ端は、シャーの下のガイド → ベルトコンベヤ → スクラップバケットへ' : (!h.joined ? '切った先端を溶接機へ通板' :
                    (sec < w1 ? '押上げロールで板を少し持ち上げて向きを決め、溶接機の入側と出側に上向きのループを作って、ライン内の帯鋼と溶接中' : (running ? '板が張った → 立上げ。地下ルーパーへ貯蔵しながら連続運転へ' : releaseText(rel, '上段#1'))))));
                p.peel[0] = pulse(sec, 1.6, 3.5, 7.0, 8.6);
                p.pinch[0] = ease(sec, 6.0, 6.8);
                p.cut[0] = h.cut;
                PREP.ready(p, 1, 0);
                // 空いた台車0へ、すぐに次のコイルを渡しておく
                receive(p, 0, seg(sec, 0.4, 0.4 + RETURN_SEC), A.w);
                p.wbCoils = [craneLoad(p, t, 0.25, 0.86), true, true];
                craneGrab(p, t, 0, 0.25, A.w);
                if (t > 0.6) p.agvIn = [1 - ease(t, 0.70, 0.86), true];
                p.tr.frac = [running ? woundPart(0, f) : CORE, 0];
            } else if (step.type === 'steady_and_prep2') {
                const q = Math.min(1, sec / PREP_SEC);         // コイルの段取りの進み
                lane(lead, true);
                p.por[lead] = FLOW.coilAfter(cyc, f);
                p.tr.frac = [woundPart(cyc, f), 0];
                // 始業直後は払出し側が空なので、巻付きが安定したらすぐ公転する
                let sleeveText = '';
                if (first) sleeveText = revolve(p, q, 0.05, 0.27, PREP_SEC); else { standby(p); emptySleeveCar(p); }
                // もう片方のリールは装入済み。先端を合流ロールの手前で待たせ、2台の台車も次のコイルを載せて待つ
                PREP.ready(p, fol, cyc);
                p.car[lead] = [WAIT, 1, true];
                // コンベヤ1ピッチ送り → クレーン補給
                const moved = q >= 0.34;
                p.wb = moved ? 0 : seg(q, 0.06, 0.34);
                p.wbW = moved ? [B.w, A.w, B.w] : [A.w, B.w, A.w];
                p.transferCoil = moved;
                p.transferW = A.w;
                p.wbCoils = moved ? [craneLoad(p, q, 0.42, 0.98), true, true] : [true, true, true];
                craneGrab(p, q, 0, 0.40, B.w);
                p.cutter = pulse(q, 0.44, 0.52, 0.60, 0.70);
                // 前サイクルの製品：出側クレーンがシャトル台車へ降ろし、台車が搬出する
                if (!first) {
                    const down = q >= 0.20;
                    p.craneW = B.w;
                    p.exitCrane = down ? [1 - ease(q, 0.42, 0.62), ease(q, 0.28, 0.42), false, 1.55 * pulse(q, 0.20, 0.27, 0.40, 0.46)] : [1, 1 - ease(q, 0, 0.18), true, 0];
                    p.agvOut = [ease(q, 0.46, 0.62), down];
                }
                p.text = (first && f.weld !== null && f.weld > 3 && f.weld < 5 && f.proc < LIMIT.proc - 0.1 ? levelerText(f) : '酸洗 ' + Math.round(f.proc * MPM) + ' m/min、圧延機出側 ' + Math.round(f.out * MPM) + ' m/min で連続圧延中') + '。' + (fol ? '下段#2' : '上段#1') + 'リール（POR）は装入済みで、先端が合流ロール（DEFロール）の手前で待機';
                if (sleeveText) p.text = '【スリーブ挿入】' + sleeveText;
            } else if (step.type === 'weld_with_looper') {
                // 尾端がコイルを抜ける → シャーで停止・切断 → 溶接機まで通板。次のコイルの先端が後を追い、突き合わせて溶接する
                const ch = PAY.change(lead, sec);
                const w1 = ch.weldTo;
                const rl = PAY.release(w1);
                const rel = rl.at(sec);
                const go = sec >= rl.runAt;
                p.tension = rel.tension;
                p.agvIn = [1 - ease(t, 0.30, 0.50), true];
                p.agvOut = [first ? 0 : 1 - ease(t, 0.40, 0.60), false];
                p.por[fol] = ch.joined ? FLOW.coilAfter(cyc, f, true) : FLOW.coilBefore(cyc, ch.fed, true);
                p.laneStrip[lead] = ch.tail > 0 ? { tail: ch.tail, head: 0 } : null;
                p.laneStrip[fol] = { tail: null, head: Math.max(0, ch.head) };
                p.gap = ch.gap;
                p.lanes[lead + 1] = ch.tail > 0;
                p.lanes[fol + 1] = go ? true : ch.headV || rel.back;
                p.pinch[lead] = 1 - ease(sec, ch.go + 0.6, ch.go + 1.4);
                p.pinch[fol] = 1;
                p.cut[lead] = ch.cut;
                p.scrap[lead] = ch.scrap;
                p.flap[lead] = ch.flap;
                const d = ease(sec, ch.arrive, ch.weldFrom) * rel.loop;
                p.loops = [0.95 * d, 0.90 * d];
                p.spark = sec > ch.weldFrom && sec < w1 ? seg(sec, ch.weldFrom, w1) : 0;
                p.feed = sec >= ch.headGo ? B : A;
                if (ch.joined) { p.up = B; p.mark = sec > w1; }
                p.tr.frac = [woundPart(cyc, f), 0];
                standby(p);
                refillSleeve(p, t);
                p.transferCoil = true; p.transferW = A.w;
                p.wbW = [B.w, A.w, B.w];
                p.car[fol] = [WAIT, 1, true];
                // 尾端の切断が終わったら、空いたリールへすぐに次のコイルを入れて口出しする
                const pr = PREP.run(p, lead, sec - ch.go, cyc + 1);
                p.reel = sec >= ch.headGo ? fol : lead;
                p.text = sec < ch.go ? '前のコイルの尾端をPHOTO CELLが見つけて減速 → シャーの位置で止めて切断' : (!ch.joined ? '切った尾端を溶接機へ通板。' + (fol ? '下段#2' : '上段#1') + 'リール（POR）の先端がすぐ後を追う' :
                    (sec < w1 ? '押上げロールで板の向きを決め、溶接機の入側と出側にループを作り、レーザー溶接中。入側は停止、ルーパー吐出で圧延は継続' : (go ? '板が張った → 入側を発進' : releaseText(rel, fol ? '下段#2' : '上段#1'))));
                if (pr) p.text += nextText(pr, lead);
            } else if (step.type === 'looper_refill') {
                lane(fol, true);
                p.por[fol] = FLOW.coilAfter(cyc, f, true);
                p.pinch[fol] = 1;
                p.car[fol] = [WAIT, 1, true];
                p.up = B;
                p.tr.frac = [woundPart(cyc, f), 0];
                standby(p);
                const pr = afterCut(sec + DUR.weld_with_looper);
                // 空いた台車へ、横行台車からその次のコイルを渡す
                receive(p, lead, t, A.w);
                p.wbW = [B.w, A.w, B.w];
                p.text = f.weld !== null && f.weld > 3 && f.proc < LIMIT.proc - 0.1 ? levelerText(f) : '入側を ' + Math.round(f.entry * MPM) + ' m/min にしてルーパーを追い込み（空になったルーパーへ板をためる）';
                p.text += nextText(pr, lead);
            } else if (step.type === 'leveler_change' || step.type === 'trimmer_width' || step.type === 'tcm_decel') {
                p.por[fol] = FLOW.coilAfter(cyc, f, true);
                lane(fol, true);
                p.pinch[fol] = 1;
                PREP.ready(p, lead, cyc + 1);
                p.car[fol] = [WAIT, 1, true];
                p.up = B; p.wbW = [B.w, A.w, B.w];
                standby(p);
                p.tr.frac = [woundPart(cyc, f), 0];
                const u = f.weld;
                if (step.type === 'leveler_change') p.text = levelerText(f);
                else if (step.type === 'trimmer_width') {
                    // 溶接点をノッチャーで止めて切り欠き、トリマーで止めて刃の幅を替える
                    const at = u < S.notcher - 1e-3 ? 0 : (u < S.notcher + 1e-3 ? 1 : (u < S.trimmer - 1e-3 ? 2 : (u < S.trimmer + 1e-3 ? 3 : 4)));
                    p.text = ['溶接点が接近 → トリマー部を減速・停止（圧延はルーパーで継続）', 'ノッチャーで停止し、溶接部の板端を切り欠き', '溶接点をトリマーまで低速で送り',
                        'トリマーで停止し、刃の幅を ' + Math.round(trimHalf(A) * 2000) + ' → ' + Math.round(trimHalf(B) * 2000) + ' mm へ変更',
                        '幅替え完了 → トリマー部を ' + Math.round(f.trim * MPM) + ' m/min で再起動してルーパーを戻す'][at];
                } else {
                    // 圧延機の手前の検出器が溶接点を見つけると、自動で減速して圧延機の中を低速で通す
                    p.text = f.mill > Z.PLTCM_SPEED.SLOW.mill + 0.05 ? (u < 8 ? '溶接点が圧延前ルーパーを通過中。圧延機の手前の検出器（WPD）で位置を確かめる' : 'TCM入側で自動減速中（圧延機入側 ' + Math.round(f.mill * MPM) + ' m/min）')
                        : (u < S.tcmOut ? '低速で溶接点を圧延機に通し、板厚の設定を走りながら変更' : '溶接点が圧延機を通過 → シャーで切断の準備');
                }
            } else if (step.type === 'rotary_shear_carousel') {
                // 低速のまま溶接点で切断し、新しい先端が巻き付いてから全体を増速する
                // q: 溶接点がシャーに届いた時刻を 0.235 とした、切断〜払出しの進み
                const cut = FLOW.cutSec(cyc);
                const q = K.cutProgress(sec, cut, 0.235, 12);
                lane(fol, true);
                p.por[fol] = FLOW.coilAfter(cyc, f, true);
                p.pinch[fol] = 1;
                PREP.ready(p, lead, cyc + 1);
                p.car[fol] = [WAIT, 1, true];
                p.up = B;
                if (sec >= cut) { p.weld = q < 0.30 ? 9 : 10; p.mark = false; p.cutAgo = sec - cut; }
                p.wbW = [B.w, A.w, B.w];
                // 公転は前の製品の払出し直後に済んでいる。満巻コイルは払出側、空マンドレルはラッパーが抱き込んで待機中
                standby(p);
                const c = p.tr;
                c.spin = q > 0.04;                      // 切断の前に、空マンドレルをライン速度へ合わせる
                p.shearPinch = pulse(q, 0.04, 0.12, 0.44, 0.52);
                c.snub = ease(q, 0.06, 0.14) * (1 - ease(q, 0.42, 0.50));
                p.shear = seg(q, 0.20, 0.28);
                // 尾端が抜ける → 新先端がラッパーに案内されて巻き付く
                if (q < 0.24) { c.line = 0; c.head = 1; }
                else if (q < 0.30) { c.line = 0; c.head = 1; c.tail = seg(q, 0.24, 0.30); }
                else { c.line = 1; c.head = seg(q, 0.30, 0.40); }
                if (q > 0.40) c.belt = 0.5 * (1 - ease(q, 0.55, 0.60)) + 0.5 * (1 - ease(q, 0.60, 0.68));
                c.frac = [sec < cut ? woundPart(cyc, f) : 1, q < 0.40 ? 0 : woundPart(cyc, f, true)];
                p.trB = B.w;
                // 出側コイルカー：受け → コイルカー側の先端支持を開く → マンドレル縮径 → 操作側へ抜き出し、安全ドアの外まで離れる
                const take = q >= 0.42;
                c.exitTip = 1 - ease(q, 0.42, 0.48);
                c.expand[0] = 1 - ease(q, 0.47, 0.53);
                if (take) { c.frac[0] = 0; c.sleeve[0] = false; }        // スリーブは、コイルと一緒に抜ける
                p.exitCar = [0.36 * ease(q, 0.54, 0.86), q < 0.42 ? ease(q, 0.26, 0.42) : 1, take];
                p.exitCarW = A.w;
                // 安全ドア：コイルを抜き出すコイルカー側だけを開け、公転を始める前に閉める
                p.doors = [0, pulse(q, 0.45, 0.53, 0.89, 0.97), 0];
                p.text = q < 0.28 ? 'シャー前ピンチロールで挟み、溶接点を低速のまま切断' : (q < 0.46 ? '待機中のベルトラッパーが新しい先端を巻付け' : 'ラインを増速 → 満巻コイルをコイルカーで受ける → 先端支持を開いて払出し → 安全ドア閉');
            } else if (step.type === 'inspect_wb_exit_crane') {
                lane(fol, true);
                p.por[fol] = FLOW.coilAfter(cyc, f, true);
                p.pinch[fol] = 1;
                PREP.ready(p, lead, cyc + 1);
                p.car[fol] = [WAIT, 1, true];
                p.up = B; p.down = B; p.trB = B.w; p.exitCarW = A.w;
                p.wbW = [B.w, A.w, B.w];
                // 巻取中のマンドレルを0番として数え直す（2本は同じ形なので見た目は変わらない）
                p.trW = B.w;
                p.tr.frac = [woundPart(cyc, f, true), 0];
                p.doors = [0, 0, 0];
                // コイルカーが干渉しない位置まで離れたことを条件に、自動で公転を始める
                const sleeveText = revolve(p, t, 0.05, 0.28, step.durationSec);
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
                if (sleeveText) p.text = '【スリーブ挿入】' + sleeveText + (doInspect ? '（払い出したコイルは抜取検査中）' : '（払い出したコイルはコンベヤへ）');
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
            }
            if (running) {
                // 溶接点が圧延機を通る間だけ圧下とベンディングをゆるめ、板厚の設定を走りながら切り替える
                const soft = p.up !== p.down && p.weld !== null ? pulse(p.weld, S.tcmIn - 0.06, S.tcmIn - 0.01, S.tcmOut, S.tcmOut + 0.03) : 0;
                p.actuators = Object.assign({}, ROLLING, { hydRollGap: ROLLING.hydRollGap - 0.08 * soft, bender: ROLLING.bender - 0.35 * soft });
                const k = Math.min(1, p.mill / 1.2);
                p.force = Math.round((FULL_FORCE - 3200 * soft) * k);
                p.coolant = Math.round(FULL_COOLANT * (0.5 + 0.5 * Math.min(1, p.mill / LIMIT.mill)) * k);
            }
            return p;
        }

        // ------------------------------------------------------------
        // ロール組替
        // ------------------------------------------------------------
        function rollChange(step, t) {
            const r = { shutter: 1, plate: 1, stroke: 1, ext: 0, hook: 0, shift: 0, mill: true, oldOn: 'none', newOn: 'table' };
            if (step.type === 'rc_shutter_open') {
                r.shutter = ease(t, 0.10, 0.85); r.stroke = 0;
                r.plate = ease(t, 0.20, 0.90);
                r.text = t < 0.20 ? '全5STD 縦型保護シャッター開放中' : 'シャッターを開けながら、ミルの前のフロアプレート（通行用の床板）をピットの底へ下げる';
            } else if (step.type === 'rc_extract') {
                r.stroke = ease(t, 0, 0.26);
                r.ext = ease(t, 0.27, 0.55) - ease(t, 0.63, 0.92);
                r.hook = seg(t, 0.55, 0.62) - seg(t, 0.93, 1);
                if (t >= 0.625) { r.mill = false; r.oldOn = t < 0.925 ? 'head' : 'table'; }
                r.text = t < 0.265 ? '組替台車がミルの前まで前進' : (t < 0.55 ? '台車の上のプッシュプラー（小台車）が、4段レールの間を車輪で走ってミルへ' :
                    (t < 0.625 ? '旧ロールのチョックのピンに、プッシュプラーのフックを掛ける' : (t < 0.925 ? 'フックで引き戻し、旧WR・IMRを4段レールの上へ' : 'フックを外し、サイドシフトの邪魔にならない位置まで後退')));
            } else {
                r.oldOn = 'table';
                r.shift = ease(t, 0, 0.125);
                r.hook = seg(t, 0.134, 0.188) - seg(t, 0.430, 0.483);
                r.ext = ease(t, 0.197, 0.412) - ease(t, 0.483, 0.662);
                r.mill = t >= 0.42;
                r.newOn = t < 0.192 ? 'table' : (t < 0.42 ? 'head' : 'none');
                r.stroke = 1 - ease(t, 0.671, 0.841);
                r.plate = 1 - ease(t, 0.845, 0.99);
                r.shutter = 1 - ease(t, 0.76, 0.90);
                r.text = t < 0.13 ? 'プッシュプラーより低い位置の台が横へずれ（サイドシフト）、新ロールをミルの芯に合わせる' : (t < 0.192 ? '新ロールのチョックにフックを掛ける' :
                    (t < 0.42 ? 'プッシュプラーが車輪で走り、新ロールをミルへ押し込む' : (t < 0.667 ? 'フックを外して、プッシュプラーだけ戻る' :
                        (t < 0.845 ? '台車が後退 → 縦型シャッターを閉める' : '台車が戻ったので、フロアプレートを床の高さまで上げる（ミルの前を歩けるようになる）'))));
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
            m.setCarrierPose(1, p.agvOut[0], p.agvOut[1], p.craneW, p.agvOutR);
            m.setEntryConveyor(p.wb, p.wbCoils, p.wbW);
            m.setBandCutterPose(p.cutter);
            m.setTransferPose(p.transfer);
            m.transferCoil.setRadius(p.transferCoil ? R : 0);
            m.transferCoil.group.scale.z = p.transferW || 1;
            const rp = [0, 1].map(function (i) { return p.por[i] > EMPTY ? calcR(p.por[i], 0.28, R) : 0; });
            [0, 1].forEach(function (i) {
                const c = p.car[i];
                m.setCarPose(i, c[0], c[1], c[3]);
                m.carCoils[i].setRadius(c[2] ? R : 0);
                m.carCoils[i].group.scale.z = p.carW[i];
                ctrl[i].coil.setRadius(rp[i]);
                ctrl[i].coil.group.scale.z = i === p.lead ? p.wA.w : p.wB.w;
                ctrl[i].setPeeler(p.peel[i]);
                ctrl[i].setPinch(p.pinch[i]);
                ctrl[i].setSupport(p.supports[i]);
                ctrl[i].setExpand(p.expands[i]);
                // 押えロールは装入が終わりコイルカーが離れてから下ろす
                ctrl[i].setSnubber(rp[i] > 0 && (c[0] < 0.7 || c[1] < 0.6) ? 1 : 0, rp[i]);
                shears[i].setCut(p.cut[i]);
                shears[i].setScrap(p.scrap[i]);
                shears[i].setFlap(p.flap[i]);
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
            const rt = [0, 1].map(function (i) { return c.frac[i] > 0 ? calcR(c.frac[i], TR_CORE, R) : 0; });
            m.trCoils.forEach(function (h, i) {
                h.setRadius(rt[i]);
                h.group.scale.z = i ? (p.trB || 1) : p.trW;
                m.mandrels[i].setExpand(c.expand[i]);
            });
            m.setExitCarPose(0, p.exitCar[0], p.exitCar[1], p.exitCarR);     // 先に台車を動かし、公転できる位置かを判定する
            m.setTrSleeves(c.sleeve);
            m.setCarouselDoors(p.doors[0], p.doors[1], p.doors[2]);
            // スリーブの台車を扉の外へ出した状態で公転の姿勢を決め、その後で台車を進める
            m.setSleevePose({ car: SLEEVE_WAIT, loaded: false });
            m.setCarouselPose(c.angle, c.belt, c.tip);
            m.setExitTip(c.exitTip);
            m.setSleevePose(p.sleeve);
            m.setTrSnubber(c.snub, rt[0] || R);
            m.setTrLine({ mandrel: c.line, radius: rt[c.line] || TR_CORE, angle: c.angle, head: c.head, tail: c.tail });
            m.setTailVisible(p.main);
            // 帯鋼の形が決まってから、溶接点の位置に合わせて板幅・板厚・色を切り替える
            m.setWeldPosition(p.weld, p.up, p.down, p.mark, p.feed);
            m.setAheadWeld(p.ahead, p.down.w, p.down.t);
            const sa = p.shear * Math.PI * 2;
            m.fsDrumU.rotation.z = sa;
            m.fsDrumL.rotation.z = -sa;
            m.shearUnits.setShearPinch(p.shearPinch);
            m.shearUnits.setMillShear(0, 0);

            m.exitCarCoil.setRadius(p.exitCar[2] ? p.exitCarR || R : 0);
            m.exitCarCoil.group.scale.z = p.exitCarW || 1;
            m.setExitConveyor(p.exitWb, p.exitCoils, p.exitW);
            const ca = p.craneAt;
            m.exitCrane.coil.setRadius(ca ? ca.r : R);
            if (ca) { m.exitCrane.setPose(ca.x, ca.lift, ca.has, ca.slide, ca.down); m.exitCrane.coil.group.scale.z = ca.w; }
            else m.setExitCranePose(p.exitCrane[0], p.exitCrane[1], p.exitCrane[2], p.exitCrane[3], p.craneW);
            m.inspPorCoil.setRadius(p.insp[0] ? R * Math.sqrt(1 - 0.02 * p.insp[1]) : 0);
            m.inspPorCoil.group.scale.z = p.exitCarW || 1;
            m.setInspectionPose(p.insp[1], p.insp[2]);

            m.updateCoolantAndFume(dt, p.active);
            const mill = p.mill === null ? p.proc : p.mill;
            const out = p.out;
            m.setBridleSnubs({ entry: p.entry, proc: p.proc, trim: p.trimSec === null ? p.proc : p.trimSec, mill: mill });
            m.rotateContinuousRolls(dt, { entry: p.entry, proc: p.proc, trim: p.trimSec === null ? p.proc : p.trimSec, mill: mill, out: out, stand: [1, 2, 3, 4, 5].map(function (n) { return mill * FLOW.standRate(n, p.ratio); }) }, p.lanes);
            if (out > 0) {
                const wind = c.line;
                // 抱き込んで待つ間も、空マンドレルをライン速度に合わせて回しておく
                if (c.spin && c.belt > 0.4 && !wind) m.rotateTr(dt, 1, out);
                if (c.head >= 1 && !c.tail) m.rotateTr(dt, wind, out);
                else if (c.belt > 0.4 && wind) m.rotateTr(dt, 1, out);
            }
            return { por: rp, tr: rt };
        }

        function apply(st, step, t, dt, doInspect) {
            const tel = st.telemetry;
            if (st.mode === 'roll_change') {
                const r = rollChange(step, t);
                tel.exitCutAgo = null;
                tel.directionText = r.text;
                tel.lineSpeedMpm = 0;
                tel.rollingForceKn = 0;
                tel.coolantLpm = 0;
                if (model) {
                    model.setTcmShutters(r.shutter);
                    // 組替中はWRを開き、シフトを中立へ戻す（開始時と終了時はなめらかにつなぐ）
                    const z = step.type === 'rc_shutter_open' ? ease(t, 0, 0.40) : (step.type === 'rc_insert' ? 1 - ease(t, 0.671, 0.90) : 1);
                    const gap = r.mill && step.type !== 'rc_insert' ? 0.45 : 0.5;
                    model.setTcmActuators({
                        hydRollGap: ROLLING.hydRollGap + (gap - ROLLING.hydRollGap) * z,
                        imrShift: ROLLING.imrShift * (1 - z), wrShift: ROLLING.wrShift * (1 - z), bender: ROLLING.bender * (1 - z),
                        passlineWedge: ROLLING.passlineWedge + (0.4 - ROLLING.passlineWedge) * z,
                        release: z
                    });
                    model.setRollChangerState(r);
                    // 組替中はラインが止まるので、全部のブライドルのスナバーロールで板を押さえる（始めと終わりはなめらかに）
                    const creep = 0.25 * (1 - z);
                    model.setBridleSnubs({ entry: creep, proc: creep, trim: creep, mill: creep });
                    // 組替中は、ミルの前後のピンチロールで帯鋼を挟んで動かないようにする
                    model.shearUnits.setMillShear(z, 0);
                    model.shearUnits.setShearPinch(z);
                    model.stopWeldArc(dt); // 溶接中に中断した場合、帯鋼の姿勢はそのまま保つ
                    model.updateCoolantAndFume(dt, false);
                }
                return;
            }
            const p = rolling(step, t, st, doInspect);
            if (st.mode === 'strip_break' && st.breakReel) breakReel(p, st.breakReel);
            tel.directionText = p.text;
            tel.lineSpeedMpm = Math.round(p.out * MPM);
            tel.rollingForceKn = p.force || 0;
            tel.coolantLpm = p.coolant || 0;
            tel.looperPct = p.looper.map(function (v) { return Math.round(v * 100); });
            // 圧延機に入っている板の厚さ（溶接点が圧延機に入ると次の板へ切り替わる）
            tel.hInMm = (p.weld !== null && p.weld >= S.tcmIn ? p.up : p.down).mm;
            tel.weldPos = p.weld;
            tel.weldPosAhead = p.ahead;
            tel.exitCutAgo = typeof p.cutAgo === 'number' ? p.cutAgo : null;     // シャーで切ってからの秒数（切った工程の間だけ）
            tel.entryTensionKn = Math.round(ENTRY_TENSION * p.wA.w * p.tension);
            tel.weldPlace = p.weld === null ? 'ライン内になし（次の溶接待ち）' : weldPlace(p.weld);
            tel.levelerMeshMm = p.mesh < 0 ? -1 : Math.round(p.mesh * L.TL_MESH_MAX * 10000) / 10;
            tel.trimWidthMm = Math.round(p.half * 2000);
            const mpm = function (v) { return Math.round(v * MPM); };
            tel.sectionMpm = [mpm(p.entry), mpm(p.proc), mpm(p.trimSec === null ? p.proc : p.trimSec), mpm(p.mill === null ? p.proc : p.mill)];
            tel.hOutMm = (p.weld !== null && p.weld >= S.tcmOut ? p.up : p.down).out;
            tel.reductionPct = Math.round((1 - tel.hOutMm / tel.hInMm) * 1000) / 10;
            tel.flatnessIUnit = p.proc > 0 ? 2.8 : 0;
            tel.flatnessLabel = p.proc > 0 ? '形状制御中 (+2.8 I)' : '待機';
            tel.shapeProfile = computeShape(tel.flatnessIUnit);
            const r = model ? draw(p, st, dt) : { por: [0, 0], tr: [0, 0] };
            tel.porRadiusMm = Math.round(r.por[p.reel] * 2000);      // 払出し中のリール
            tel.ltrRadiusMm = Math.round(r.tr[0] * 2000);
            tel.rtrRadiusMm = Math.round(r.tr[1] * 2000);
        }

        return { apply: apply };
    }

    global.ZRM.createPltcmSequence = createPltcmSequence;
})(window);
