/**
 * V7 CGL 工程シーケンス
 * 工程と進捗(0〜1)から、コイル搬送・溶接・縦型ルーパー・テンションリール切替・搬出・ロール組替の姿勢を決める。
 * ・板の速さ・溶接点・ルーパー・コイル径は cglFlow.js（V18）が、実際の速度を積み上げて求める。ここでは決め打ちしない
 * ・同じ進捗を与えれば常に同じ姿勢になる（回転のみ時間積分）
 * ・プロセス部（洗浄〜冷却塔）は一定速度を保ち、入側の停止・SPMの減速・出側の減速は、3か所のルーパーの昇降だけで吸収する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const K = global.ZRM.sequenceKit;
    const seg = K.seg;
    const ease = K.ease;
    const mix = K.mix;
    const pulse = K.pulse;

    // w,t: 板幅・板厚の倍率 / mm: 板幅 / h: 板厚 / c: 色分けの色（PLTCM と同じ組合せ）
    const WIDE = Object.freeze({ w: 1.0, t: 1.0, mm: 1240, h: 0.80, c: Object.freeze([0.10, 0.50, 0.88]) });
    const NARROW = Object.freeze({ w: 0.84, t: 0.85, mm: 1040, h: 0.65, c: Object.freeze([0.98, 0.50, 0.05]) });
    const THREAD_GO = 3.6;         // 初回の口出しを始める時刻（秒）
    const PREP_SEC = 18;           // コンベヤ送りとクレーン補給の長さ（秒）
    const RETURN_SEC = 14;         // 溶接の後に、次のコイルを待機位置へ運ぶ段取りの長さ（秒）
    const WELD_BACK = 1.6;         // 溶接ヘッドが待機側へ戻る時間（秒）
    const V_TAIL = 2.5;            // 切り離した尾端を、リールが引き取る速さ（m/s）。後ろの板から早く離す
    const ENTRY_TENSION = 20;      // ペイオフリールが板に与える張力（kN、板幅1240mm）
    const EMPTY = 0.0008;          // これ以下の残量は、使い切ったリールとして扱う
    const LOOK_SEC = 22;           // 検査員が、サンプルの表面を調べる時間（秒）
    const TAKE_AT = 9.0;           // 出側で切ってから、満巻コイルを抜き出し始めるまで（秒）。先に、新しい先端の巻付けを済ませる
    const LOOP_SEC = 1.0;          // 溶接の前に、溶接機の入側と出側へループを作る時間（秒）
    // 模型が無い時（計算だけの試験）に使う、帯鋼の長さの代表値
    const MARKS = [{ full: 14.96, empty: 14.94, shear: 4.25, wait: 0.92 }, { full: 7.62, empty: 7.59, shear: 2.90, wait: 0.92 }];
    function createCglSequence(model) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const calcR = Z.calcCoilRadius;
        const WAIT = L.CAR_WAIT_NORM;
        const TRN = model ? model.transferNorm : [0, 0];
        const TOUCH = model ? model.carTouch : [0, 0];
        const XRN = model ? model.exitTransfer.reelNorm : [0, 0];
        const XTOUCH = model ? model.exitTransfer.carTouch : [0, 0];
        // 溶接点の通過位置（模型が無い時は代表値）
        const S = model && model.weldStations ? model.weldStations : Z.CGL_SPEED.STATIONS;
        // 溶接点の現在地を示す帯に並べる設備
        const STATIONS = Object.freeze([
            ['溶接機', S.welder], ['入側ルーパー', S.looper], ['洗浄', S.cleaning], ['焼鈍炉', S.furnace], ['めっき', S.pot],
            ['冷却塔', S.tower], ['中間ルーパー', S.midLooper], ['調質圧延', S.spm], ['レベラー', S.leveler], ['出側ルーパー', S.exitLooper], ['トリマー', S.trimmer], ['検査台', S.inspect], ['シャー', S.shear]
        ].map(Object.freeze));
        const weldPlace = function (u) {
            let k = 0;
            while (k < STATIONS.length - 1 && u >= (STATIONS[k][1] + STATIONS[k + 1][1]) / 2) k++;
            return STATIONS[k][0];
        };
        const L_DUR = {};
        Z.buildCglFlowSteps().forEach(function (s) { L_DUR[s.type] = s.durationSec; });
        const marks = model && model.laneMarks ? model.laneMarks : MARKS;
        const gapLen = model && model.weldGap ? model.weldGap : 3.0;
        const PAY = Z.entryPayoff.create({ marks: marks, gap: gapLen, endSpeed: Z.CGL_SPEED.PROC, settle: LOOP_SEC });
        // 溶接点がSPMを通る時に減速する流れ（SPMを使う時）と、しない流れ（使わない時）。入側の動きはどちらも同じ
        const flows = {};
        const flowOf = function (slow) {
            const k = slow ? 'slow' : 'flat';
            if (!flows[k]) flows[k] = Z.createCglFlow({ info: model && model.flowInfo, stations: S, pay: PAY, marks: marks, gap: gapLen, dur: L_DUR, slow: slow });
            return flows[k];
        };
        let FLOW = flowOf(true);
        const RUN0 = FLOW.RUN0;
        const PREP = Z.entryPrep.create({ pay: PAY, flow: FLOW, wait: WAIT });     // 空いたリールへの前詰め
        const mpm = function (v) { return Math.round(v * 60); };
        const FULL_LANE = Object.freeze({ tail: null, head: 0 });
        /** 巻取り中のコイルの大きさ（0〜1）。next: 切断の後に巻き始めた方。始業時のリールには、前回の板が少し残っている */
        const woundPart = function (cyc, f, next) {
            const core = cyc === 0 && !next ? 0.012 : 0.004;
            return core + (1 - core) * FLOW.woundPart(cyc, f, next);
        };
        /** 溶接を終えてから発進するまでの説明 */
        const releaseText = function (rel, reel) {
            return rel.absorbing ? '溶接完了 → 入側と出側のループを吸収（' + reel + 'リールを巻き戻す向きに回し、たるみを取る）' : reel + 'リールに張力を入れ、板がぴんと張るのを確かめる（張るまで発進しない）';
        };

        function base() {
            return {
                proc: 0, por: [0, 0], lanes: { 1: false, 2: false }, laneStrip: [null, null], gap: null, scrap: [null, null], flap: [0, 0], loops: [0, 0], mark: true, tension: 0, ahead: null, feed: null,
                car: [[0, 0, 0], [0, 0, 0]], transfer: 0, transferCoil: false,
                wb: 0, wbCoils: [true, true, true], cutter: 0, crane: [0, 1, false, 0],
                supports: [1, 1], expands: [1, 1], peel: [0, 0], magnetPor: [0, 0], pinch: [0, 0], cut: [0, 0],
                weldHead: 0, spark: false, snubIn: [1, 1], weld: null, spm: 0, mid: 0,
                tr: [0, 0], belt: [0, 0], table: [0, 0], magnetTr: [0, 0], tip: [1, 1], expandTr: [1, 1], snub: [0, 0], line: [{ on: false }, { on: false }], gate: 0, xcut: null, sample: null, cutAgo: null,
                tailV: 0,
                xcar: [[WAIT, 0, false], [WAIT, 0, false]], xtransfer: 0, xtransferCoil: false,
                exitWb: 1, exitCoils: [false, true, true, false], exitCrane: [0, 1, false, 0],
                agvIn: [0, true], agvOut: [0, false]
            };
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
            return pr.waiting ? '。' + name + 'は、DEFロール手前のPHOTO CELLが先端を見つけて停止・待機' : (pr.loading ? '。空いた' + name + 'へ、すぐに次のコイルを装入中' : '。' + name + 'は次のコイルを口出し中');
        }

        /** 電極輪が a〜b で溶接しながら横行し、c までに待機側へ戻る */
        function weldPass(p, t, a, b, c) {
            p.weldHead = t < b ? seg(t, a, b) : 1 - ease(t, b, c);
            p.spark = t > a && t < b;
        }

        /** 入側（コイル搬入・装入・口出し・溶接）。PLTCMと同じ機械構成のため、時間配分も同じ考え方とする */
        function entryPart(p, type, t, cyc, f) {
            const first = cyc === 0;
            const lead = p.lead;
            const fol = p.fol;
            const A = p.A;
            const B = p.B;
            const sec = t * L_DUR[type];
            p.reel = lead;      // 今、板を払い出しているリール
            const lane = function (i, on) { p.lanes[i + 1] = on; if (on) p.laneStrip[i] = FULL_LANE; };
            p.wbW = [A.w, B.w, A.w];
            p.carW = [];
            p.carW[lead] = A.w;
            p.carW[fol] = B.w;
            p.agvInW = A.w;
            if (type === 'load_first') {
                p.gap = { tail: gapLen, head: 0 };       // ライン内の帯鋼は、溶接機の所で終わっている
                // 下段#2は装入済みで、先端が合流ロールの手前で待っている
                PREP.ready(p, 1, 0);
                const on = K.craneLoad(p, t, 0, 0.26);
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
                    // 受取位置で十分に上昇してから前進する
                    const r = K.loadReel(t, 0.175, 0.72, 0);
                    const k = seg(t, 0.175, 0.72);
                    p.car[0] = [k < 0.62 ? ease(k, 0.16, 0.45) : r.car[0], k < 0.5 ? mix(TOUCH[0], 1, ease(k, 0, 0.16)) : r.car[1], r.car[2]];
                    p.por[0] = r.reel ? 1 : 0;
                    p.expands[0] = r.expand;
                    p.supports[0] = r.support;
                    if (r.note) p.say = '上段#1リール：' + r.note;
                }
            } else if (type === 'thread_first') {
                // 口出し → 先端を切断 → 溶接機へ通板 → 入側と出側にループを作って溶接 → 立上げ
                const h = PAY.thread(0, sec, THREAD_GO);
                const w0 = h.arrive + LOOP_SEC;
                const w1 = RUN0 - Z.entryPayoff.RELEASE.run;
                const rel = PAY.release(w1).at(sec);
                const running = sec >= RUN0;
                p.tension = rel.tension;
                p.gap = h.gap;
                p.laneStrip[0] = h.on ? { tail: null, head: Math.max(0, h.e) } : null;
                p.lanes[1] = running ? true : h.v || rel.back;
                p.scrap[0] = h.scrap;
                p.flap[0] = h.flap;
                p.por[0] = running ? FLOW.coilAfter(0, f) : FLOW.coilBefore(0, h.on ? h.fed : 0);
                p.peel[0] = pulse(sec, 1.6, 3.5, 7.0, 8.6);
                p.magnetPor[0] = pulse(sec, 1.2, 3.3, 7.8, 9.4);
                p.pinch[0] = ease(sec, 6.0, 6.8);
                p.cut[0] = h.cut;
                const d = ease(sec, h.arrive, w0) * rel.loop;
                p.loops = [0.95 * d, 0.90 * d];
                if (h.joined) { p.up = A; p.down = A; if (!running) p.weld = S.welder; p.mark = sec > w1; }
                p.say = sec < THREAD_GO ? '#1リール 先端の位置決め → 口出し' : (sec < h.cutAt ? '口出しした先端（巻きぐせで少し曲がっている）をシャーへ送り中' : (h.cutting ? '先端を2回に分けて切断。切れ端は、シャーの下のガイド → ベルトコンベヤ → スクラップバケットへ' : (!h.joined ? '切った先端を溶接機へ通板' :
                    (sec < w1 ? '押上げロールで板を下から押し上げ、溶接機の入側と出側にループを作って、ライン内に残る帯鋼と溶接中' : (running ? '板が張った → 立上げ。めっきの連続運転へ' : releaseText(rel, '上段#1'))))));
                PREP.ready(p, 1, 0);
                // 空いた台車0へ、すぐに次のコイルを渡しておく
                receive(p, 0, seg(sec, 0.4, 0.4 + RETURN_SEC), A.w);
                p.wbCoils = [K.craneLoad(p, t, 0.25, 0.86), true, true];
                p.craneW0 = A.w;
                K.craneGrab(p, t, 0, 0.25, A.w);
                if (t > 0.6) { p.agvIn = [1 - ease(t, 0.70, 0.86), true]; p.agvInW = B.w; }
                weldPass(p, sec, w0, w1, w1 + WELD_BACK);
            } else if (type === 'steady') {
                const q = Math.min(1, sec / PREP_SEC);         // コイルの段取りの進み
                lane(lead, true);
                p.pinch[lead] = 1;
                p.por[lead] = FLOW.coilAfter(cyc, f);
                // もう片方のリールは装入済み。先端を合流ロールの手前で待たせ、2台の台車も次のコイルを載せて待つ
                PREP.ready(p, fol, cyc);
                p.car[lead] = [WAIT, 1, true];
                const moved = q >= 0.34;
                p.wb = moved ? 0 : seg(q, 0.06, 0.34);
                p.wbW = moved ? [B.w, A.w, B.w] : [A.w, B.w, A.w];
                p.transferCoil = moved;
                p.transferW = A.w;
                p.wbCoils = moved ? [K.craneLoad(p, q, 0.42, 0.98), true, true] : [true, true, true];
                K.craneGrab(p, q, 0, 0.40, B.w);
                p.agvInW = B.w;
                p.cutter = pulse(q, 0.44, 0.52, 0.60, 0.70);
            } else {
                p.wbW = [B.w, A.w, B.w];
                p.transferW = A.w;
                p.pinch[fol] = 1;
                p.car[fol] = [WAIT, 1, true];
                p.reel = fol;
                p.up = B;
                if (type === 'weld') {
                    // 尾端がコイルを抜ける → シャーで停止・切断 → 溶接機まで通板。次のコイルの先端が後を追い、ループを作って溶接する
                    const ch = PAY.change(lead, sec);
                    const w1 = ch.weldTo;
                    const rl = PAY.release(w1);
                    const rel = rl.at(sec);
                    const go = sec >= rl.runAt;
                    p.tension = rel.tension;
                    p.gap = ch.gap;
                    p.por[fol] = ch.joined ? FLOW.coilAfter(cyc, f, true) : FLOW.coilBefore(cyc, ch.fed, true);
                    p.agvIn = [1 - ease(t, 0.30, 0.50), true];
                    p.laneStrip[lead] = ch.tail > 0 ? { tail: ch.tail, head: 0 } : null;
                    p.laneStrip[fol] = { tail: null, head: Math.max(0, ch.head) };
                    p.lanes[lead + 1] = ch.tail > 0;
                    p.lanes[fol + 1] = go ? true : ch.headV || rel.back;
                    p.pinch[lead] = 1 - ease(sec, ch.go + 0.6, ch.go + 1.4);
                    p.cut[lead] = ch.cut;
                    p.scrap[lead] = ch.scrap;
                    p.flap[lead] = ch.flap;
                    const d = ease(sec, ch.arrive, ch.weldFrom) * rel.loop;
                    p.loops = [0.95 * d, 0.90 * d];
                    weldPass(p, sec, ch.weldFrom, w1, w1 + WELD_BACK);
                    p.transferCoil = true;
                    // 尾端の切断が終わったら、空いたリールへすぐに次のコイルを入れて口出しする
                    const pr = PREP.run(p, lead, sec - ch.go, cyc + 1);
                    p.reel = sec >= ch.headGo ? fol : lead;
                    p.feed = sec >= ch.headGo ? B : A;
                    p.up = ch.joined ? B : A;
                    if (ch.joined) p.mark = sec > w1;
                    p.say = sec < ch.go ? '前のコイルの尾端をPHOTO CELLが見つけて減速 → シャーの位置で止めて切断' : (!ch.joined ? '切った尾端を溶接機へ通板。' + (fol ? '下段#2' : '上段#1') + 'リールの先端がすぐ後を追う' :
                        (sec < w1 ? '押上げロールで溶接機の入側と出側にループを作り、溶接中。入側ルーパーが帯鋼を払い出し、炉とめっきは止めない' : (go ? '板が張った → 入側を発進' : releaseText(rel, fol ? '下段#2' : '上段#1'))));
                    if (pr) p.say += nextText(pr, lead);
                } else if (type === 'refill') {
                    lane(fol, true);
                    p.por[fol] = FLOW.coilAfter(cyc, f, true);
                    // 口出しの残りを済ませながら、空いた台車へ、横行台車からその次のコイルを渡す
                    const pr = PREP.run(p, lead, sec + L_DUR.weld - PAY.change(lead, 0).go, cyc + 1);
                    receive(p, lead, Math.min(1, sec / RETURN_SEC), A.w);
                    p.say = TEXT.refill[1] + nextText(pr, lead);
                } else {
                    lane(fol, true);
                    p.por[fol] = FLOW.coilAfter(cyc, f, true);
                    PREP.ready(p, lead, cyc + 1);
                }
            }
        }

        // 切り離した尾端の動き：始めは板と同じ速さ、すぐにリールが速く引き取って、後ろの板から離れる
        const TAIL = [0.3, 2.0];                // [引き取り始める時刻（秒）, 加速（m/s²）]
        const TAIL_UP = (V_TAIL - Z.cglExitCut.V) / TAIL[1];
        const tailSpeed = function (s) { return Math.min(V_TAIL, Z.cglExitCut.V + TAIL[1] * Math.max(0, s - TAIL[0])); };
        const tailRun = function (s) {
            const v = Z.cglExitCut.V;
            const a = Math.max(0, Math.min(TAIL_UP, s - TAIL[0]));
            return v * Math.max(0, Math.min(TAIL[0], s)) + v * a + TAIL[1] * a * a / 2 + V_TAIL * Math.max(0, s - TAIL[0] - TAIL_UP);
        };
        const tailSec = function (len) { const s = TAIL[0] + TAIL_UP; return s + Math.max(0, len - tailRun(s)) / V_TAIL; };

        /** 出側（リール切替・搬出） */
        function exitPart(p, type, t, cyc, f) {
            const first = cyc === 0;
            const w = p.wind;           // このサイクルで満巻になるリール
            const n = 1 - w;            // 次に巻くリール
            const A = p.A;
            const B = p.B;
            p.trW = [A.w, A.w];
            p.trW[n] = B.w;
            p.exitW = [A.w, B.w, A.w, B.w];
            p.line[w] = { on: true, head: 1 };
            if (w === 0) p.gate = 0;
            p.tr[w] = f && (type !== 'thread_first' || t * L_DUR[type] >= RUN0) ? woundPart(cyc, f) : 0.012;
            if (type === 'load_first' || type === 'thread_first') return;
            if (type === 'steady') {
                if (!first) {
                    // 前のサイクルで調べ終わったサンプルを、保管台へ移す
                    const store = ease(t * L_DUR.steady, 2.0, 3.8);
                    p.sample = store < 1 ? { pull: 1, lift: 0, slide: 1, arm: 1, look: 1, store: store, w: A.w } : null;
                    const q = Math.min(1, t * L_DUR.steady / PREP_SEC);
                    // 前サイクルの製品：出側クレーンがシャトル台車へ降ろし、台車が搬出する
                    const down = q >= 0.20;
                    p.craneOutW = B.w;
                    p.exitCrane = down ? [1 - ease(q, 0.42, 0.62), ease(q, 0.28, 0.42), false, 1.55 * pulse(q, 0.20, 0.27, 0.40, 0.46)] : [1, 1 - ease(q, 0, 0.18), true, 0];
                    p.agvOut = [ease(q, 0.46, 0.62), down];
                }
                return;
            }
            if (type === 'weld') {
                p.agvOut = [first ? 0 : 1 - ease(t, 0.40, 0.60), false];
                return;
            }
            if (type === 'refill' || type === 'traverse') return;
            if (type === 'exit_change') {
                // 走間カット（cglExitCut.js）：60 m/min で流したまま、分割 → オフゲージ → サンプルの順に切る
                const X = Z.cglExitCut;
                const cut = FLOW.cut(cyc);
                const sec = t * L_DUR.exit_change;
                const ago = sec - cut.sec;
                const x = X.at(ago);
                const run = ago < 0 ? ago : f.wound - cut.wound;       // 溶接点が刃を過ぎてから、板が進んだ長さ（m）
                const far = run - X.HEAD;                               // 新しい先端が、刃から先へ進んだ長さ（m）
                const len = FLOW.reel[n];
                const tail = tailRun(ago);
                const gone = tailSec(FLOW.reel[w]);                     // 尾端が、リールに巻き取られ終わる時刻
                p.cutAgo = ago >= 0 ? ago : null;
                p.xcut = x;
                if (x.sample) p.sample = Object.assign({ look: seg(ago, X.DONE, X.DONE + LOOK_SEC), store: 0, w: B.w }, x.sample);
                p.say = x.text;
                if (ago >= 0) p.tr[w] = 1;
                // q: 満巻コイルの段取りの進み。0.175 = 切断、0.31 = 尾端の巻取り終わり
                const q = ago < 0 ? K.cutProgress(sec, cut.sec, 0.175, 18) : (ago < gone ? mix(0.175, 0.31, ago / gone) : Math.min(1, 0.31 + Math.max(0, ago - TAKE_AT) / 20));
                p.snub[w] = ease(q, 0.12, 0.18) * (1 - ease(q, 0.44, 0.50));
                // 尾端はリールが速く引き取り、後ろの板から離れる。その後にゲートを切り替え、新しい先端を通す
                p.line[w] = ago < 0 ? { on: true, head: 1 } : { on: ago < gone, tail: Math.min(1, tail / FLOW.reel[w]) };
                p.tailV = ago > 0 && ago < gone ? tailSpeed(ago) : 0;
                p.gate = n === 0 ? ease(ago, 2.0, 2.8) * (1 - ease(far, len + 1, len + 3)) : 0;
                p.belt[n] = ago < 1 ? 0.5 * ease(ago, -2.5, -1.0) + 0.5 * ease(ago, -0.6, 0.4) : 1 - 0.5 * ease(far, len + 3, len + 6) - 0.5 * ease(far, len + 6, len + 14);
                // 先端がデフロールへ届く前に、下の通板テーブルと上のマグネットガイドで通り道を作り、巻き付いたら退かす
                p.table[n] = ease(ago, -2.5, -0.2) * (1 - ease(far, len + 2, len + 4.5));
                p.magnetTr[n] = ease(ago, -2.0, 0.2) * (1 - ease(far, len + 1.5, len + 3.5));
                p.line[n] = far > 0 ? { on: true, feed: far } : { on: x.feed > 0, feed: x.feed };
                p.tr[n] = far < len ? 0 : woundPart(cyc, f, true);
                // 満巻コイル：受け台上昇 → 先端支持を開く → マンドレル縮径 → 操作側へ抜出し → 横行台車へ降ろす
                const take = q >= 0.52;
                p.tip[w] = 1 - ease(q, 0.42, 0.50);
                p.expandTr[w] = 1 - ease(q, 0.47, 0.52);
                p.xtransfer = XRN[w] * ease(q, 0.06, 0.36);
                const landed = q >= 0.90;
                if (q < 0.52) p.xcar[w] = [mix(WAIT, 1, ease(q, 0.10, 0.26)), ease(q, 0.28, 0.42), false];
                else if (!landed) p.xcar[w] = [1 - ease(q, 0.53, 0.76), mix(1, XTOUCH[w], ease(q, 0.78, 0.90)), true];
                else p.xcar[w] = [0, XTOUCH[w] * (1 - ease(q, 0.90, 0.98)), false];
                if (take) p.tr[w] = 0;
                p.xtransferCoil = landed;
                p.xcarW = A.w;
                return;
            }
            // deliver: 横行台車 → 出側コンベヤ → 結束 → クレーン
            p.line[w] = { on: false };
            p.line[n] = { on: true, head: 1 };
            p.sample = { pull: 1, lift: 0, slide: 1, arm: 1, look: seg(L_DUR.exit_change - FLOW.cutSec(cyc) + t * L_DUR.deliver, Z.cglExitCut.DONE, Z.cglExitCut.DONE + LOOK_SEC), store: 0, w: B.w };
            p.tr[w] = 0;
            p.tr[n] = woundPart(cyc, f, true);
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
            load_first: ['ライン停止中', 'コイルを横行台車で運び、上段#1リールへ装入。下段#2は装入済みで、先端が合流ロール（DEFロール）の手前で待機'],
            thread_first: ['口出し・先端溶接', '#1リール口出し → 先端をクロップ切断 → ライン内に残る帯鋼へシーム溶接 → 立上げ'],
            steady: ['定常めっき', 'めっきを連続運転。払い出していないリールは装入済みで、先端が合流ロール（DEFロール）の手前で待機'],
            weld: ['溶接（入側停止）', '入側を停止して先行材と後続材をシーム溶接。入側ルーパーが下がりながら帯鋼を払い出し、炉とめっきは止めない'],
            refill: ['入側ルーパー再充填', '入側を増速してルーパー台車を上昇。溶接点は 250 m/min で入側ルーパーから洗浄へ進む'],
            traverse: ['溶接点の通過', 'めっきを連続運転。溶接点は 250 m/min の実際の速さで、炉からめっき、中間ルーパー、調質圧延機へ進む'],
            exit_change: ['走間カット・リール切替', '出側を 60 m/min まで落とし、板を止めずに、溶接点の所で分割・オフゲージ・サンプルの3種類のカット → 空いている固定リールへ通板・ベルトラッパーで巻付け。その間は出側ルーパーが貯める'],
            deliver: ['製品コイル搬出', '満巻コイルを横行台車 → コンベヤ → 結束・ラベル → クレーンで搬出。出側を増速してルーパーを空に戻す']
        };

        /** 溶接点が通っている設備の役目 */
        const PLACE_NOTE = {
            '溶接機': '入側は止めずに送っています', '入側ルーパー': '次の溶接に備えて、ルーパーへ板をためています', '洗浄': '板の油と鉄粉を落とします',
            '焼鈍炉': '約800℃まで加熱して板をやわらかくし、460℃付近まで冷やします', 'めっき': '460℃の溶けた亜鉛に浸け、出口の風で厚みをそろえます',
            '冷却塔': '付いた亜鉛を固めながら、高い所を通して冷やします', '中間ルーパー': 'この先のSPMが減速する間、めっきから来る板をここにためます', '調質圧延': '溶接点が通る間だけロールを開き、傷を防ぎます',
            'レベラー': '引っ張りながら曲げて、板を平らにします', '出側ルーパー': 'カットとリール切替で出側を遅くする間、ここに板をためます', 'トリマー': '両側の端を切り落として、幅をそろえます', '検査台': '板を縦に立てて、表と裏のきずやめっきのむらを見ます', 'シャー': '板を止めずに溶接点で切り、次のリールへ替えます'
        };

        /** 指定した工程・進捗の姿勢を求める */
        function pose(type, t, st) {
            const cyc = st.cycleCount;
            const p = base();
            FLOW = flowOf(st.spmSlow !== false);
            p.lead = cyc % 2;
            p.fol = 1 - p.lead;
            p.wind = cyc % 2;
            p.A = p.lead ? NARROW : WIDE;
            p.B = p.lead ? WIDE : NARROW;
            p.up = p.A;
            p.down = p.A;
            const sec = t * L_DUR[type];
            const f = FLOW.at(cyc, type, sec);
            const running = Boolean(f) && (type !== 'thread_first' || sec >= RUN0);
            p.entry = p.exit = 0;
            p.looper = FLOW.start.slice();
            if (running) {
                p.proc = f.proc; p.entry = f.entry; p.mid = f.mid; p.exit = f.exit;
                p.looper = [f.pos0, f.pos1, f.pos2];
                p.weld = f.weld;
                p.ahead = f.ahead;
                p.tension = 1;
            }
            entryPart(p, type, t, cyc, f);
            exitPart(p, type, t, cyc, f);
            if (type === 'exit_change' && sec >= FLOW.cutSec(cyc)) { p.up = p.B; p.down = p.B; }
            if (type === 'deliver') p.down = p.B;
            // 溶接点が通る間だけ調質圧延機のロールを開く
            const near = function (u) { const d = FLOW.toSpm(u); return d === null ? 0 : pulse(-d, -4.0, -1.2, 0.8, 2.4); };
            p.spm = Math.max(near(p.weld), near(p.ahead));      // 使わない時の開放は、draw の use.spm で行う
            p.slowing = running && p.proc > 1 && p.mid < p.proc - 0.15;        // 溶接点を通すために、SPMを減速している
            p.active = p.proc > 0.05;
            if (type === 'traverse' && p.weld !== null) {
                const at = weldPlace(p.weld);
                const v = p.weld < S.midLooper ? p.proc : (p.weld < S.exitLooper ? p.mid : p.exit);
                const idle = (at === '調質圧延' && st.spmUse === false) || (at === 'レベラー' && st.tlUse === false);
                p.say = p.slowing && (at === '中間ルーパー' || at === '調質圧延') ? '溶接点がSPMを通るため、自動で ' + mpm(Z.CGL_SPEED.SPM) + ' m/min まで減速（今 ' + mpm(p.mid) + ' m/min）。めっきは ' + mpm(p.proc) + ' m/min のまま、差の板は中間ルーパーへためます'
                    : '溶接点は' + at + 'を ' + mpm(v) + ' m/min の実際の速さで通過中。' + (idle ? 'この製品では使わないので、ロールを開いたまま板を通します' : PLACE_NOTE[at]);
            }
            p.text = p.say ? [TEXT[type][0], p.say] : TEXT[type];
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
        /** use: { spm, tl } SPMとレベラーを使う割合 1=使う 0=使わない（途中は切替え中） */
        function draw(p, dt, rc, use) {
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
            const rp = [0, 1].map(function (i) { return p.por[i] > EMPTY ? calcR(p.por[i], 0.28, R) : 0; });
            [0, 1].forEach(function (i) {
                const c = p.car[i];
                m.setCarPose(i, c[0], c[1]);
                m.carCoils[i].setRadius(c[2] ? R : 0);
                m.carCoils[i].group.scale.z = p.carW[i];
                ctrl[i].coil.setRadius(rp[i]);
                ctrl[i].coil.group.scale.z = i === p.lead ? p.A.w : p.B.w;
                ctrl[i].setPeeler(p.peel[i]);
                ctrl[i].setPinch(p.pinch[i]);
                m.setPorMagnet(i, p.magnetPor[i]);
                ctrl[i].setSupport(p.supports[i]);
                ctrl[i].setExpand(p.expands[i]);
                // 押えロールは装入が終わりコイルカーが離れてから下ろす
                ctrl[i].setSnubber(rp[i] > 0 ? p.snubIn[i] * (1 - ease(c[0], 0.40, 0.80)) : 0, rp[i]);
                shears[i].setCut(p.cut[i]);
                shears[i].setScrap(p.scrap[i]);
                shears[i].setFlap(p.flap[i]);
                m.setReelStrip(i, rp[i]);
            });
            m.setLaneStrips(p.laneStrip[0], p.laneStrip[1]);
            m.setLaneScale(p.lead, p.A.w, p.A.t, p.A.c);
            m.setLaneScale(p.fol, p.B.w, p.B.t, p.B.c);
            m.setEntryGap(p.gap);
            m.setWeldLoops(p.loops[0], p.loops[1]);
            m.setWelder(p.weldHead, p.spark && Math.floor(p.weldHead * 60) % 2 === 0);
            m.entryLooper.setPos(p.looper[0]);
            m.midLooper.setPos(p.looper[1]);
            m.exitLooper.setPos(p.looper[2]);

            const rt = [0, 1].map(function (i) { return p.tr[i] > 0 ? calcR(p.tr[i], 0.262, R) : 0; });
            m.setGate(p.gate);
            m.exitShear.setCut(p.xcut ? p.xcut.cut : 0, p.xcut ? p.xcut.dx : 0);
            m.sampleTable.set(p.sample, p.xcut, p.B.w, p.B.c);
            m.setExitPinch(1);
            [0, 1].forEach(function (i) {
                const u = m.reels[i];
                u.coil.setRadius(rt[i]);
                u.coil.group.scale.z = p.trW[i];
                u.setExpand(p.expandTr[i]);
                u.setPose(p.belt[i], p.tip[i]);
                u.setSnubber(p.snub[i], rt[i] || R);
                u.setGuide(p.table[i], p.magnetTr[i]);
                const q = p.line[i];
                m.setReelLine(i, { on: q.on, feed: q.feed, radius: rt[i] || L.MANDREL_R, head: q.head, tail: q.tail });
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

            m.setSpmGap(Math.max(rc ? rc.open : p.spm, 1 - use.spm));
            m.setLeveler(use.tl);
            m.setRollChanger(rc || { newOn: 'table' });

            // 帯鋼の形が決まってから、溶接点の位置に合わせて板幅・板厚・色を切り替える
            m.setWeldPosition(p.weld, p.up, p.down, p.mark && !p.spark, p.feed);
            m.setAheadWeld(p.ahead, p.down.w, p.down.t);
            if (p.cutAgo !== null) m.setTailLook(p.wind, p.A);

            // 回転
            const post = p.exit;
            const windNew = p.line[1 - p.wind].on;
            const on2 = p.line[1].on;
            m.updateProcess(dt, p.active, use.spm > 0.5);
            m.setBridleSnubs({ entry: p.entry, proc: p.proc, mid: p.mid, exit: p.exit });
            m.rotateRolls(dt, { entry: p.entry, proc: p.proc, mid: p.mid, spm: use.spm > 0.02 ? p.mid : 0, tl: use.tl > 0.5 ? p.mid : 0, exit: p.exit, post: post, belt2: on2 ? post : 0, snub1: p.snub[0] > 0.9 ? post : 0, snub2: p.snub[1] > 0.9 ? post : 0, lanes: p.lanes });
            if (p.tailV) m.rotateReel(dt, p.wind, p.tailV);
            else if (!windNew && p.line[p.wind].on) m.rotateReel(dt, p.wind, p.exit);
            if (windNew) m.rotateReel(dt, 1 - p.wind, p.exit);
            return { por: rp, tr: rt };
        }

        const RC_IDLE = { rc_open: 'このまま組替えを始める（帯鋼は通板を続ける）', rc_insert: 'テーブル横移動で新ロールを芯合せ → 押込み → 台車後退' };
        const same = function (a, b) { return (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) < 0.004); };
        /**
         * SPMを使うかどうかで、溶接点の進み方が変わる。運転の途中で切り替えても板や溶接点が飛ばないように、
         * 2つの流れが同じ所にある間だけ乗り換える（溶接点がSPMの手前まで来た後の切替えは、次の溶接点から効く）
         */
        function settleSlow(st, type, t) {
            const want = st.spmUse !== false;
            if (typeof st.spmSlow !== 'boolean') st.spmSlow = want;
            if (st.spmSlow === want) return;
            const sec = t * L_DUR[type];
            const a = flowOf(true).at(st.cycleCount, type, sec);
            const b = flowOf(false).at(st.cycleCount, type, sec);
            if (!a || !b || (same(a.weld, b.weld) && same(a.ahead, b.ahead) && Math.abs(a.pos1 - b.pos1) < 0.01 && Math.abs(a.pos2 - b.pos2) < 0.01)) st.spmSlow = want;
        }
        function apply(st, step, t, dt) {
            const tel = st.telemetry;
            const rcMode = st.mode === 'roll_change';
            settleSlow(st, rcMode ? st.resume.type : step.type, rcMode ? st.resume.t : t);
            const p = rcMode ? pose(st.resume.type, st.resume.t, st) : pose(step.type, t, st);
            const rc = rcMode ? rollChange(step.type, t) : null;
            const use = { spm: typeof st.spmPos === 'number' ? st.spmPos : 1, tl: typeof st.tlPos === 'number' ? st.tlPos : 1 };
            const r = model ? draw(p, dt, rc, use) : { por: [0, 0], tr: [0, 0] };
            const ga = st.productMode === 'GA';
            tel.headline = rcMode ? 'ワークロール組替' : p.text[0];
            tel.directionText = rc ? (st.spmUse === false && step.type !== 'rc_extract' ? 'SPMは使っていないので、ロールは開いたまま。' + RC_IDLE[step.type] : rc.text) : p.text[1];
            tel.lineSpeedMpm = mpm(p.proc);
            tel.entrySpeedMpm = mpm(p.entry);
            tel.exitSpeedMpm = mpm(p.exit);
            tel.entryLooperPct = Math.round(p.looper[0] * 100);
            tel.midLooperPct = Math.round(p.looper[1] * 100);
            tel.exitLooperPct = Math.round(p.looper[2] * 100);
            tel.midSpeedMpm = mpm(p.mid);
            tel.spmSlowing = p.slowing;
            const at = p.weld !== null && p.weld >= S.pot ? p.up : p.down;       // めっき中の板（溶接点がポットを過ぎると次の板へ替わる）
            tel.widthMm = at.mm;
            tel.hInMm = at.h;
            tel.hOutMm = Math.round(at.h * 0.99 * 1000) / 1000;
            tel.weldPos = p.weld;
            tel.weldPosAhead = p.ahead;
            tel.exitCutAgo = rcMode ? null : p.cutAgo;
            tel.entryTensionKn = Math.round(ENTRY_TENSION * p.A.w * p.tension);
            tel.reductionPct = p.active && use.spm >= 1 && !(rc ? rc.open : p.spm) ? 1.0 : 0;
            tel.soakTempC = 800;
            tel.potTempC = 460;
            tel.gaTempC = ga ? 520 : 0;
            tel.coatingGsm = ga ? 45 : 90;
            tel.rollingForceKn = tel.reductionPct ? 2400 : 0;
            tel.hydraulicMpa = 14.0;
            tel.coolantLpm = p.active ? 1 : 0;
            tel.tensionInKn = p.active ? 14 : 4;
            tel.tensionOutKn = p.active ? 22 : 6;
            tel.spmUse = st.spmUse !== false;
            tel.tlUse = st.tlUse !== false;
            tel.flatnessLabel = use.tl < 1 ? '使わない（開放）' : (p.active ? '形状矯正中' : '待機');
            tel.spmLabel = use.spm < 1 ? '使わない（開放）' : (rc || p.spm ? 'ロール開放中' : (p.active ? '圧延中' : '待機'));
            tel.porRadiusMm = Math.round(r.por[p.reel] * 2000);      // 払出し中のリール
            tel.ltrRadiusMm = Math.round(r.tr[0] * 2000);
            tel.rtrRadiusMm = Math.round(r.tr[1] * 2000);
            tel.weldStations = STATIONS;
            tel.weldPlace = p.weld === null ? 'ライン内になし（次の溶接待ち）' : weldPlace(p.weld);
        }

        return { apply: apply, pose: pose };
    }

    global.ZRM.createCglSequence = createCglSequence;
})(window);
