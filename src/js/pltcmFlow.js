/**
 * V18 PLTCM の速度の決め方
 * 溶接点までの残り距離と、ルーパーの残量から、入側・酸洗・トリマー・圧延機の速度を決める。
 * 速度の上限は、入側 600 m/min、酸洗 300 m/min、トリマー 450 m/min（停止の後の取り戻し）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const MPM = 1 / 60;
    const LIMIT = Object.freeze({ entry: 600 * MPM, proc: 300 * MPM, trim: 450 * MPM, mill: 300 * MPM });    // m/s
    const SLOW = Object.freeze({ leveler: 150 * MPM, mill: 72 * MPM });      // 溶接点が通る間の速度（mill は圧延機の入口）
    // トリマーを止める間の速度。前後のルーパーが満・空になって酸洗や圧延が止まらないように、先に落としておく
    const PREP = Object.freeze({ proc: 72 * MPM, mill: 204 * MPM });
    const END_V = 150 * MPM;                 // 尾端がコイルを抜ける時の入側速度
    const FULL = Object.freeze([0.95, 0.15, 0.92]);     // 通常運転でのルーパーの位置 [入側, 中間, 圧延前]
    const START = Object.freeze([0.15, 0.15, 0.92]);    // 始業時の位置
    const RUN0 = 27.0;                       // 初回の口出しから、ライン全体を立ち上げる時刻（秒）
    const HOLD = Object.freeze({ notch: 1.8, trimmer: 3.2 });    // ノッチャー・トリマーで止める時間（秒）
    const AFTER_CUT = 2.7;                   // 切断してから、新しい先端が巻き付いて増速を始めるまで（秒）
    const LEVELER = Object.freeze({ open: 3.8, opened: 1.8, close: -0.8, closed: -2.4 });   // レベラーを開閉する時の、溶接点までの距離（m）
    // 溶接点を減速・停止させる時の減速度（m/s²）
    const DEC = Object.freeze({ proc: 1.8, trim: 1.8, mill: 0.6, entry: 1.6 });

    // 模型が無い時（計算だけの試験）に使う、帯鋼の長さの代表値
    const line = function (a, b) { const r = []; for (let k = 0; k <= 10; k++) r.push(a + (b - a) * k / 10); return r; };
    const INFO = Object.freeze({ len: [2.6, 2.7, 7.0, 0, 52.2, 0, 18.6, 0, 38.9, 8.0], loop: { 3: line(21, 142), 5: line(14, 26), 7: line(20, 61) } });
    const STATIONS = Object.freeze({ welder: 0.5, leveler: 4.209, notcher: 6.300, trimmer: 6.397, tcmIn: 8.368, tcmOut: 8.831, shear: 8.974 });

    const clamp01 = function (v) { return v > 0 ? (v < 1 ? v : 1) : 0; };
    const seg = function (t, a, b) { return clamp01((t - a) / (b - a)); };

    /**
     * o: { info: 帯鋼の長さ, stations: 溶接点の通過位置, pay: entryPayoff, dur: { 工程: 秒 }, ratio: [上段の板, 下段の板] の圧下比（入側板厚÷出側板厚）}
     */
    function createPltcmFlow(o) {
        const Z = global.ZRM;
        const I = o.info || INFO;
        const S = o.stations || STATIONS;
        const D = o.dur;
        const KEY = ['entry', 'entry', 'entry', 'proc', 'proc', 'trim', 'trim', 'mill', 'mill', 'mill'];
        const LOOP = { 3: 0, 5: 1, 7: 2 };
        const cum = Z.PLTCM_DRAFT.reduce(function (a, v) { a.push((a[a.length - 1] || 0) + v); return a; }, []);
        const total = cum[cum.length - 1];
        /** スタンド n（1〜5）の出口での速さの倍率。0 は圧延機の入口 */
        const standRate = function (n, ratio) { return n > 0 ? Math.pow(ratio, cum[Math.min(5, n) - 1] / total) : 1; };
        const millLen = I.len[8];
        const x0 = (S.tcmIn - 8) * millLen;
        const pitch = (S.tcmOut - S.tcmIn) * millLen / 4;
        let ratio = o.ratio[0];

        const steady = ['steady_and_prep2', 'weld_with_looper', 'looper_refill', 'leveler_change', 'trimmer_width', 'tcm_decel', 'rotary_shear_carousel', 'inspect_wb_exit_crane'];
        const parts = [{ cyc: 0, type: 'por_peeler_thread', from: RUN0, dur: D.por_peeler_thread }];
        [0, 1, 2, 3].forEach(function (cyc) { steady.forEach(function (type) { parts.push({ cyc: cyc, type: type, from: 0, dur: D[type] }); }); });
        const joins = [];             // コイルごとの、溶接した時の積算払出し長さ

        function control(s) {
            const lead = s.cyc % 2;
            const m = s.mem;
            const out = s.out;
            const brake = Z.flowBrake;
            const type = s.type;
            const thread = type === 'por_peeler_thread';
            if (thread && !s.welds.length && !joins.length) { s.join('first', S.welder); joins.push(s.fed); }
            let run = true;
            let entryNow = null;
            if (type === 'weld_with_looper') {
                const ch = o.pay.change(lead, s.sec);
                const rel = o.pay.release(ch.weldTo);
                if (s.sec < ch.arrive) entryNow = ch.v; else if (s.sec < rel.runAt) entryNow = 0;
                if (ch.joined && m.joined !== s.cyc) { m.joined = s.cyc; s.join('change', S.welder); joins.push(s.fed); }
                run = entryNow === null;
            }

            // ---- 溶接点に合わせた減速・停止 ----
            let procCap = LIMIT.proc;
            let trimCap = LIMIT.trim;
            let millCap = LIMIT.mill;
            let prep = false;             // トリマーの停止に備えて、酸洗を落としているか
            // 圧延前ルーパーを保つため、圧延を落としているか。始業直後は、最初の溶接点が圧延機を抜けるまで落としておく
            let easy = thread || (s.cyc === 0 && type === 'steady_and_prep2');
            let open = 0;
            out.notch = out.knife = 0;
            s.welds.slice().forEach(function (w) {
                const dl = s.dist(w, S.leveler);
                if (dl > LEVELER.closed && dl < 60) {
                    // 止めずに、開放が終わる所までに減速し、閉め終わるまで低速を保つ
                    procCap = Math.min(procCap, brake(dl - LEVELER.open, SLOW.leveler, DEC.proc));
                    open = Math.max(open, dl > 0 ? 1 - seg(dl, LEVELER.opened, LEVELER.open) : seg(dl, LEVELER.closed, LEVELER.close));
                }
                if (w.kind !== 'change') return;
                if (dl < 0) m.levelerDone = 1;
                const dn = s.dist(w, S.notcher);
                const dt = s.dist(w, S.trimmer);
                if (dn < 30 && s.dist(w, S.tcmIn) > 0) easy = true;
                if (dn > 0.003 && !w.notched) { trimCap = Math.min(trimCap, Math.max(0.05, brake(dn, 0, DEC.trim))); m.width = 1 - seg(dn, 1, 8); if (dn < 7) prep = true; } else if (!w.notched) {
                    w.hold = (w.hold || 0) + s.dt;
                    trimCap = 0; m.width = 1; prep = true;
                    out.notch = w.hold;
                    if (w.hold >= HOLD.notch) w.notched = true;
                } else if (!w.trimmed && dt > 0.003) {
                    trimCap = Math.min(trimCap, Math.max(0.05, brake(dt, 0, DEC.trim)));
                    m.width = 1 + clamp01(1 - dt / ((S.trimmer - S.notcher) * I.len[6]));
                    prep = true;
                } else if (!w.trimmed) {
                    w.hold2 = (w.hold2 || 0) + s.dt;
                    trimCap = 0; m.width = 2; prep = true;
                    out.knife = w.hold2;
                    m.blade = seg(w.hold2, 0.6, 2.6);
                    if (w.hold2 >= HOLD.trimmer) w.trimmed = true;
                }
                const di = s.dist(w, S.tcmIn);
                if (w.trimmed) millCap = Math.min(millCap, brake(di - 2, SLOW.mill, DEC.mill));
                if (s.dist(w, S.tcmOut) < 0) ratio = o.ratio[1 - lead];
                if (s.dist(w, S.shear) <= 0) {
                    s.cuts.push({ cyc: s.cyc, type: type, sec: s.sec, wound: s.wound });
                    m.slowTo = s.time + AFTER_CUT;
                    s.drop(w);
                }
            });
            if (m.slowTo !== undefined && s.time < m.slowTo) millCap = Math.min(millCap, SLOW.mill);

            // ---- ルーパーの量に合わせた速度 ----
            const v = s.v;
            const n = {};
            n.mill = Math.min(s.ramp('mill', easy ? PREP.mill : LIMIT.mill, 0.8), millCap, s.outLimit(2));
            const trimTo = v.mill + 0.4 * (FULL[2] - s.pos[2]) * s.cap(2);
            n.trim = Math.min(s.ramp('trim', Math.max(0, trimTo), 2.5), trimCap, s.outLimit(1), s.inLimit(2));
            const procTo = prep ? PREP.proc : Math.max(PREP.proc, v.trim + 0.4 * (FULL[1] - s.pos[1]) * s.cap(1));
            n.proc = Math.min(s.ramp('proc', Math.max(0, procTo), 1.8), procCap, s.outLimit(0), s.inLimit(1));
            if (run) {
                n.entry = Math.min(s.ramp('entry', v.proc + 0.4 * (FULL[0] - s.pos[0]) * s.cap(0), 2.0), LIMIT.entry, s.inLimit(0));
                if (type === 'steady_and_prep2') n.entry = Math.min(n.entry, END_V + DEC.entry * (D[type] - s.sec));
            } else n.entry = entryNow;
            out.out = n.mill * standRate(5, ratio);
            out.ratio = ratio;
            out.open = open;
            out.levelerDone = m.levelerDone || 0;
            out.width = m.width || 0;
            out.blade = m.blade || 0;
            return n;
        }

        const flow = Z.createStripFlow({
            sections: KEY.map(function (k, i) { return LOOP[i] === undefined ? { key: k, len: I.len[i] } : { key: k, loop: LOOP[i] }; }),
            loopers: [{ from: 'entry', to: 'proc', len: I.loop[3] }, { from: 'proc', to: 'trim', len: I.loop[5] }, { from: 'trim', to: 'mill', len: I.loop[7] }],
            start: { pos: START }, parts: parts, control: control, wind: 'out',
            reset: { levelerDone: 0, width: 0, blade: 0 },
            columns: ['out', 'ratio', 'open', 'levelerDone', 'width', 'blade', 'notch', 'knife'],
            /** 圧延機の中は、スタンドを1つ通るたびに板が薄く・速くなる */
            rate: function (i, d) { return i < 8 ? 1 : i > 8 ? standRate(5, ratio) : standRate(d < x0 ? 0 : 1 + Math.floor((d - x0) / pitch + 1e-6), ratio); }
        });
        const wound = Z.createCoilCounter([0].concat(flow.cuts.map(function (c) { return c.wound; })));
        const cutOf = function (cyc) { return flow.cuts[flow.cycleOf(cyc)]; };
        // 払出し：溶接した時までに送った長さ（満巻から溶接機まで）＋ 溶接後に送った長さ
        const head = [0, 1].map(function (i) { return o.marks[i].full + o.gap + Z.entryPayoff.CROP; });
        const leftAt = function (k) { return flow.ends[k + 'steady_and_prep2'].fed - joins[k]; };
        const coilLen = function (k) { const q = k > flow.last ? k - 2 : k; return head[q % 2] + leftAt(q); };

        return {
            RUN0: RUN0,
            at: flow.at,
            cycleOf: flow.cycleOf,
            standRate: standRate,
            cuts: flow.cuts,
            /** その周の切断の時刻（切断の工程の始まりからの秒） */
            cutSec: function (cyc) { return cutOf(cyc).sec; },
            /** 巻き取った割合。next: 切断の後に巻き始めた方のコイル */
            woundPart: function (cyc, f, next) { return wound(flow.cycleOf(cyc) + (next ? 1 : 0), f.wound); },
            /** 溶接する前のコイルの残量。fed: 先端を送り出した長さ。next: 次の周に使うコイル */
            coilBefore: function (cyc, fed, next) { return clamp01(1 - fed / coilLen(flow.cycleOf(cyc) + (next ? 1 : 0))); },
            /** 溶接した後のコイルの残量。f: 今の状態 */
            coilAfter: function (cyc, f, next) { const k = flow.cycleOf(cyc) + (next ? 1 : 0); return clamp01(1 - (head[k % 2] + f.fed - joins[k]) / coilLen(k)); },
            joins: joins,
            ends: flow.ends
        };
    }

    global.ZRM.createPltcmFlow = createPltcmFlow;
    global.ZRM.PLTCM_SPEED = Object.freeze({ LIMIT: LIMIT, SLOW: SLOW, END_V: END_V, RUN0: RUN0, STATIONS: STATIONS });
})(window);
