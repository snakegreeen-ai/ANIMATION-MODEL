/**
 * V18 CGL の速度の決め方
 * 炉とめっき（プロセス部）は 150 m/min の一定。溶接の間は入側だけ、リール切替の間は出側だけを止め、ルーパーで吸収する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const MPM = 1 / 60;
    const V_PROC = 150 * MPM;                // プロセス速度（m/s）
    const V_MAX = 240 * MPM;                 // 入側・出側がルーパーを戻す時の最大速度
    const FULL = Object.freeze([0.95, 0.20]);    // 通常運転でのルーパーの位置 [入側, 出側]
    const RUN0 = 26.6;                       // 初回の口出しから、ライン全体を立ち上げる時刻（秒）
    const AFTER_CUT = global.ZRM.cglExitCut.RUN;     // 溶接点がシャーで止まってから、3種類のカットを終え、新しい先端が巻き付いて出側を動かすまで（秒）
    const DEC = 0.8;                         // 出側を止める時の減速度（m/s²）

    // 模型が無い時（計算だけの試験）に使う、帯鋼の長さの代表値
    const line = function (a, b) { const r = []; for (let k = 0; k <= 10; k++) r.push(a + (b - a) * k / 10); return r; };
    const INFO = Object.freeze({ len: [2, 2, 5.5, 0, 57.5, 206, 47, 46, 0, 25.3, 7.1], loop: { 3: line(31.7, 74.9), 8: line(26.1, 72.5) } });
    const STATIONS = Object.freeze({ welder: 0.5, looper: 3.5, cleaning: 4.5, furnace: 5.5, pot: 6.1, tower: 6.5, spm: 7.2, leveler: 7.45, exitLooper: 8.5, trimmer: 9.25, inspect: 9.55, shear: 9.9995 });

    /** o: { info, stations, pay, marks, gap, dur } */
    function createCglFlow(o) {
        const Z = global.ZRM;
        const I = o.info || INFO;
        const S = o.stations || STATIONS;
        const D = o.dur;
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
            let exitCap = V_MAX;
            s.welds.slice().forEach(function (w) {
                if (w.kind !== 'change') return;
                const d = s.dist(w, S.shear);
                if (d > 0.003) { exitCap = Math.min(exitCap, Math.max(0.05, Z.flowBrake(d, 0, DEC))); return; }
                s.cuts.push({ cyc: s.cyc, type: type, sec: s.sec, wound: s.wound });
                m.stopTo = s.time + AFTER_CUT;
                s.drop(w);
            });
            if (m.stopTo !== undefined && s.time < m.stopTo) exitCap = 0;
            const v = s.v;
            const n = {};
            n.proc = s.ramp('proc', V_PROC, 0.8);
            n.exit = Math.min(s.ramp('exit', v.proc + 0.3 * (s.pos[1] - FULL[1]) * s.cap(1), 0.8), exitCap, s.outLimit(1));
            if (entryNow === null) {
                n.entry = Math.min(s.ramp('entry', v.proc + 0.3 * (FULL[0] - s.pos[0]) * s.cap(0), 1.5), V_MAX, s.inLimit(0));
                if (type === 'steady') n.entry = Math.min(n.entry, V_PROC + 0.8 * (D[type] - s.sec));
            } else n.entry = entryNow;
            return n;
        }

        const flow = Z.createStripFlow({
            sections: I.len.map(function (len, i) {
                const key = i < loops[0] ? 'entry' : (i < loops[1] ? 'proc' : 'exit');
                return loops.indexOf(i) < 0 ? { key: key, len: len } : { key: key, loop: loops.indexOf(i) };
            }),
            loopers: [{ from: 'entry', to: 'proc', len: I.loop[loops[0]] }, { from: 'proc', to: 'exit', len: I.loop[loops[1]] }],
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
            cutSec: function (cyc) { return flow.cuts[flow.cycleOf(cyc)].sec; },
            woundPart: function (cyc, f, next) { return wound(flow.cycleOf(cyc) + (next ? 1 : 0), f.wound); },
            coilBefore: function (cyc, fed, next) { return Math.max(0, 1 - fed / coilLen(flow.cycleOf(cyc) + (next ? 1 : 0))); },
            coilAfter: function (cyc, f, next) { const k = flow.cycleOf(cyc) + (next ? 1 : 0); return Math.max(0, 1 - (head[k % 2] + f.fed - joins[k]) / coilLen(k)); }
        };
    }

    global.ZRM.createCglFlow = createCglFlow;
    global.ZRM.CGL_SPEED = Object.freeze({ PROC: V_PROC, MAX: V_MAX, RUN0: RUN0, STATIONS: STATIONS });
})(window);
