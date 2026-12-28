/**
 * V18 CGL の速度の決め方（V25 で、炉 250 m/min・中間ルーパー・走間カットに変更）
 * 炉とめっき（プロセス部）は 250 m/min の一定。次の3か所は、それぞれのルーパーで差を吸収する。
 * ・入側：溶接の間は止まる → 入側ルーパー
 * ・調質圧延（SPM〜コーター）：溶接点がSPMを通る間は 100 m/min まで自動で落とす → 中間ルーパー。SPMを使わない時は落とさない
 * ・出側：カットの間は 60 m/min まで落とす（板は止めない）→ 出側ルーパー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const MPM = 1 / 60;
    const V_PROC = 250 * MPM;                // プロセス速度（m/s）
    const V_MAX = 400 * MPM;                 // 入側・出側がルーパーを戻す時の最大速度
    const V_MID = 320 * MPM;                 // 調質圧延部が中間ルーパーを戻す時の最大速度
    const V_SPM = 100 * MPM;                 // 溶接点がSPMを通る時の速度
    const SPM_NEAR = Object.freeze([4.5, 2.5]);  // この手前(m)までに落とし終え、この先(m)まで抜けたら戻す
    const V_THREAD = 150 * MPM;              // 出側で、切った先端をリールへ通す速度
    const WRAP = 3.0;                        // 先端がリールに着いてから、ベルトラッパーで巻き付けるまでの長さ（m）
    const FULL = Object.freeze([0.95, 0.20, 0.15]);    // 通常運転でのルーパーの位置 [入側, 中間, 出側]
    const RUN0 = 26.6;                       // 初回の口出しから、ライン全体を立ち上げる時刻（秒）
    const DEC = 0.8;                         // 溶接点に合わせて速度を落とす時の減速度（m/s²）

    // 模型が無い時（計算だけの試験）に使う、帯鋼の長さの代表値
    const line = function (a, b) { const r = []; for (let k = 0; k <= 10; k++) r.push(a + (b - a) * k / 10); return r; };
    const INFO = Object.freeze({ len: [2, 2, 5.5, 0, 57.5, 206, 47, 4, 0, 41, 0, 25.3, 7.1], loop: { 3: line(23.5, 92.3), 8: line(20.2, 55.0), 10: line(26.1, 72.5) }, reel: [7.0, 12.8] });
    const STATIONS = Object.freeze({ welder: 0.5, looper: 3.5, cleaning: 4.5, furnace: 5.5, pot: 6.1, tower: 6.5, midLooper: 8.5, spm: 9.2, leveler: 9.4, exitLooper: 10.5, trimmer: 11.25, inspect: 11.55, shear: 11.9995 });

    /** o: { info, stations, pay, marks, gap, dur, slow: 溶接点がSPMを通る時に減速するか（SPMを使う時だけ） } */
    function createCglFlow(o) {
        const Z = global.ZRM;
        const I = o.info || INFO;
        const S = o.stations || STATIONS;
        const D = o.dur;
        const X = Z.cglExitCut;
        const reel = I.reel || INFO.reel;
        const loops = Object.keys(I.loop).map(Number).sort(function (a, b) { return a - b; });
        const cycle = ['steady', 'weld', 'refill', 'traverse', 'exit_change', 'deliver'];
        const parts = [{ cyc: 0, type: 'thread_first', from: RUN0, dur: D.thread_first }];
        [0, 1, 2, 3].forEach(function (cyc) { cycle.forEach(function (type) { parts.push({ cyc: cyc, type: type, from: 0, dur: D[type] }); }); });
        const joins = [];

        function control(s) {
            const m = s.mem;
            const type = s.type;
            if (type === 'thread_first' && !joins.length) { s.join('first', S.welder); joins.push(s.fed); }
            let entryNow = null;
            if (type === 'weld') {
                const ch = o.pay.change(s.cyc % 2, s.sec);
                const rel = o.pay.release(ch.weldTo);
                if (s.sec < ch.arrive) entryNow = ch.v; else if (s.sec < rel.runAt) entryNow = 0;
                if (ch.joined && m.joined !== s.cyc) { m.joined = s.cyc; s.join('change', S.welder); joins.push(s.fed); }
            }
            const v = s.v;
            let exitCap = V_MAX;
            let midCap = V_MID;
            s.welds.slice().forEach(function (w) {
                if (o.slow) {
                    const g = s.dist(w, S.spm);
                    if (g > -SPM_NEAR[1]) midCap = Math.min(midCap, Z.flowBrake(g - SPM_NEAR[0], V_SPM, DEC));
                }
                if (w.kind !== 'change') return;
                const d = s.dist(w, S.shear);
                if (d > v.exit * s.dt) { exitCap = Math.min(exitCap, Z.flowBrake(d - 0.5, X.V, DEC)); return; }
                // 次の刻みまでの間に刃へ届く。届く瞬間の時刻と長さを記録する
                m.cut = { cyc: s.cyc, type: type, sec: s.sec + d / Math.max(0.1, v.exit), wound: s.wound + d, to: 1 - s.cyc % 2 };
                s.cuts.push(m.cut);
                s.drop(w);
            });
            if (m.cut) {
                // 3種類のカットの間は 60 m/min。その後に先端をリールへ通し、巻き付いたら元の速度へ戻す
                const far = s.wound - m.cut.wound - X.HEAD;
                if (far < 0.1) exitCap = Math.min(exitCap, X.V); else if (far < reel[m.cut.to] + WRAP) exitCap = Math.min(exitCap, V_THREAD);
                else { m.cut.run = s.cyc === m.cut.cyc && type === m.cut.type ? s.sec : Infinity; m.cut = null; }
            }
            const n = {};
            n.proc = s.ramp('proc', V_PROC, 0.8);
            n.mid = Math.min(s.ramp('mid', v.proc + 0.3 * (s.pos[1] - FULL[1]) * s.cap(1), 0.8), midCap, s.outLimit(1), s.inLimit(2));
            n.exit = Math.min(s.ramp('exit', v.mid + 0.3 * (s.pos[2] - FULL[2]) * s.cap(2), 0.8), exitCap, s.outLimit(2));
            if (entryNow === null) {
                n.entry = Math.min(s.ramp('entry', v.proc + 0.3 * (FULL[0] - s.pos[0]) * s.cap(0), 1.5), V_MAX, s.inLimit(0));
                if (type === 'steady') n.entry = Math.min(n.entry, V_PROC + 0.8 * (D[type] - s.sec));
            } else n.entry = entryNow;
            return n;
        }

        const flow = Z.createStripFlow({
            sections: I.len.map(function (len, i) {
                const key = i < loops[0] ? 'entry' : (i < loops[1] ? 'proc' : (i < loops[2] ? 'mid' : 'exit'));
                return loops.indexOf(i) < 0 ? { key: key, len: len } : { key: key, loop: loops.indexOf(i) };
            }),
            loopers: [{ from: 'entry', to: 'proc', len: I.loop[loops[0]] }, { from: 'proc', to: 'mid', len: I.loop[loops[1]] }, { from: 'mid', to: 'exit', len: I.loop[loops[2]] }],
            start: { pos: FULL }, parts: parts, control: control, wind: 'exit'
        });
        const wound = Z.createCoilCounter([0].concat(flow.cuts.map(function (c) { return c.wound; })));
        const head = [0, 1].map(function (i) { return o.marks[i].full + o.gap + Z.entryPayoff.CROP; });
        const leftAt = function (k) { return flow.ends[k + 'steady'].fed - joins[k]; };
        const coilLen = function (k) { const q = k > flow.last ? k - 2 : k; return head[q % 2] + leftAt(q); };
        return {
            RUN0: RUN0,
            start: FULL,
            at: flow.at,
            cycleOf: flow.cycleOf,
            cuts: flow.cuts,
            joins: joins,
            ends: flow.ends,
            reel: reel,
            /** cyc 周目のカット { sec: 溶接点が刃に届いた秒, wound: その時までに巻いた長さ, run: 出側を元の速度へ戻し始めた秒 } */
            cut: function (cyc) { return flow.cuts[flow.cycleOf(cyc)]; },
            cutSec: function (cyc) { return flow.cuts[flow.cycleOf(cyc)].sec; },
            /** 溶接点 u から SPM までの距離（m）。同じ帯鋼区間に無い時は null */
            toSpm: function (u) { const i = Math.floor(S.spm); return u !== null && Math.floor(u) === i ? (S.spm - u) * I.len[i] : null; },
            woundPart: function (cyc, f, next) { return wound(flow.cycleOf(cyc) + (next ? 1 : 0), f.wound); },
            coilBefore: function (cyc, fed, next) { return Math.max(0, 1 - fed / coilLen(flow.cycleOf(cyc) + (next ? 1 : 0))); },
            coilAfter: function (cyc, f, next) { const k = flow.cycleOf(cyc) + (next ? 1 : 0); return Math.max(0, 1 - (head[k % 2] + f.fed - joins[k]) / coilLen(k)); }
        };
    }

    global.ZRM.createCglFlow = createCglFlow;
    global.ZRM.CGL_SPEED = Object.freeze({ PROC: V_PROC, MAX: V_MAX, MID: V_MID, SPM: V_SPM, THREAD: V_THREAD, CUT: global.ZRM.cglExitCut.V, RUN0: RUN0, STATIONS: STATIONS });
})(window);
