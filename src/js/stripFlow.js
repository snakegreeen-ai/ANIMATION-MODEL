/**
 * V18 帯鋼の流れ（PLTCM / CGL 共用）
 * 区間ごとの板の速さ（m/s = m/min ÷ 60）を時間で積み上げ、溶接点の位置・ルーパーの貯蔵量・コイルの残量を求める。
 * ・模型は 1 単位 = 1 m のため、ここで求めた速さがそのまま、画面で見える板の速さになる
 * ・溶接点を「決まった時刻に決まった場所へ動かす」ことはしない。必ず、その場所の板の速さで進める
 * ・始めに全工程を計算して表にするので、同じ工程・同じ時刻なら必ず同じ姿勢になる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const DT = 0.04;               // 計算の刻みの上限（秒）。工程の長さがちょうど割り切れるように、工程ごとに少し縮める
    const GAIN = 1.5;              // ルーパーの満・空が近づいた時に、前後の速度をそろえる強さ（1/秒）
    const LO = 0.03;               // ルーパー台車を使う範囲（0〜1）
    const HI = 0.97;

    const clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
    /** 残り距離 d で v まで落とせる速さ。a: 減速度（m/s²） */
    const brake = function (d, v, a) { return d > 0 ? Math.sqrt(v * v + 2 * a * d) : v; };

    /** 台車の位置（0〜1）と貯蔵長さ（m）の換算。list は位置を等分した時の長さ */
    function createStore(list) {
        const n = list.length - 1;
        return {
            cap: list[n] - list[0],
            len: function (p) {
                const u = clamp(p, 0, 1) * n;
                const k = Math.min(n - 1, Math.floor(u));
                return list[k] + (list[k + 1] - list[k]) * (u - k);
            },
            pos: function (len) {
                let k = 0;
                while (k < n - 1 && len > list[k + 1]) k++;
                return clamp((k + (len - list[k]) / (list[k + 1] - list[k])) / n, 0, 1);
            }
        };
    }

    /**
     * o.sections : 通板順の区間 [{ key: 出口側の速度の名前, len: 長さ m } または { key, loop: ルーパーの番号 }]
     * o.loopers  : [{ from: 入側の速度の名前, to: 出側の速度の名前, len: 位置ごとの長さ }]
     * o.start    : { pos: ルーパーの初めの位置 }
     * o.parts    : 計算する工程の並び [{ cyc, type, from: 始まりの秒, dur }]
     * o.rate     : function(区間, 入口からの距離) 区間の中で速さが変わる時の倍率（省略時 1）
     * o.wind     : 巻取りの速さの名前
     * o.control  : function(s) 次の速度を返す。s は下の state
     * o.columns  : control が s.out に書く、記録したい値の名前
     */
    function createStripFlow(o) {
        const SEC = o.sections;
        const stores = o.loopers.map(function (q) { return createStore(q.len); });
        const keys = Object.keys(SEC.reduce(function (m, q) { m[q.key] = 1; return m; }, {}));
        const stored = o.loopers.map(function (q, i) { return stores[i].len(o.start.pos[i]); });
        const lenOf = function (i) { return SEC[i].loop === undefined ? SEC[i].len : stored[SEC[i].loop]; };
        const s = {
            cyc: 0, type: '', sec: 0, time: 0, dt: DT, v: {}, out: {}, mem: {}, welds: [], cuts: [], fed: 0, wound: 0,
            pos: o.start.pos.slice(),
            /** 溶接点を位置 u に作る */
            join: function (kind, u) {
                const i = Math.floor(u);
                const w = { kind: kind, i: i, z: (1 - (u - i)) * lenOf(i), fed: s.fed, cyc: s.cyc };
                s.welds.push(w);
                return w;
            },
            drop: function (w) { s.welds.splice(s.welds.indexOf(w), 1); },
            /** 溶接点 w から場所 u までの、板に沿った残り距離（m）。通り過ぎた後は負 */
            dist: function (w, u) {
                const i = Math.floor(u);
                const z = (1 - (u - i)) * lenOf(i);
                if (w.i === i) return w.z - z;
                if (w.i > i) return -1e3;
                let d = w.z + lenOf(i) - z;
                for (let k = w.i + 1; k < i; k++) d += lenOf(k);
                return d;
            },
            /** 速度 key を目標へ近づける。加速度の上限 a（m/s²） */
            ramp: function (key, to, a) { const v = s.v[key]; return v + clamp(to - v, -a * s.dt, a * s.dt); },
            /** ルーパー i の容量（m） */
            cap: function (i) { return stores[i].cap; },
            /** ルーパー i が空・満に近い時の、出側・入側の速度の上限 */
            outLimit: function (i) { return Math.max(0, s.v[o.loopers[i].from] + GAIN * (s.pos[i] - LO) * stores[i].cap); },
            inLimit: function (i) { return Math.max(0, s.v[o.loopers[i].to] + GAIN * (HI - s.pos[i]) * stores[i].cap); }
        };
        keys.forEach(function (k) { s.v[k] = 0; });

        const at = function (w) { return w ? w.i + clamp(1 - w.z / lenOf(w.i), 0, 0.99999) : NaN; };
        const cols = keys.concat(['weld', 'ahead', 'fed', 'wound'], o.loopers.map(function (q, i) { return 'pos' + i; }), o.columns || []);
        const table = {};
        const ends = {};
        o.parts.forEach(function (part) {
            const n = Math.max(1, Math.ceil((part.dur - part.from) / DT - 1e-6));
            const h = (part.dur - part.from) / n;
            const rec = { from: part.from, n: n, h: h, col: {} };
            s.dt = h;
            cols.forEach(function (c) { rec.col[c] = new Float32Array(n + 1); });
            table[part.cyc + part.type] = rec;
            s.type = part.type;
            if (s.cyc !== part.cyc) { s.cyc = part.cyc; s.mem = Object.assign({}, s.mem, o.reset); }
            for (let k = 0; k <= n; k++) {
                s.sec = part.from + k * h;
                // 次の工程の最初の値は、この工程の最後の値と同じ時刻なので、進めない
                if (k > 0 || part === o.parts[0]) {
                    const moving = k > 0;
                    if (moving) {
                        s.time += h;
                        s.welds.slice().forEach(function (w) {
                            let left = h;
                            while (left > 1e-9 && w) {
                                const v = s.v[SEC[w.i].key] * (o.rate ? o.rate(w.i, lenOf(w.i) - w.z) : 1);
                                if (v * left < w.z) { w.z -= v * left; break; }
                                left -= w.z / v;
                                w.i += 1;
                                if (w.i >= SEC.length) { s.drop(w); w = null; } else w.z = lenOf(w.i);
                            }
                        });
                        o.loopers.forEach(function (q, i) {
                            stored[i] = clamp(stored[i] + (s.v[q.from] - s.v[q.to]) * h, stores[i].len(0), stores[i].len(1));
                            s.pos[i] = stores[i].pos(stored[i]);
                        });
                        s.fed += s.v.entry * h;
                        s.wound += (s.out[o.wind] === undefined ? s.v[o.wind] : s.out[o.wind]) * h;
                    }
                    const next = o.control(s);
                    keys.forEach(function (q) { s.v[q] = Math.max(0, next[q]); });
                } else o.control(s, true);
                const main = s.welds.length ? s.welds[s.welds.length - 1] : null;
                cols.forEach(function (c) {
                    rec.col[c][k] = c === 'weld' ? at(main) : c === 'ahead' ? at(s.welds.length > 1 ? s.welds[0] : null) : c === 'fed' ? s.fed : c === 'wound' ? s.wound
                        : /^pos\d$/.test(c) ? s.pos[Number(c[3])] : s.v[c] !== undefined ? s.v[c] : s.out[c] || 0;
                });
            }
            ends[part.cyc + part.type] = { fed: s.fed, wound: s.wound };
        });
        const last = o.parts[o.parts.length - 1].cyc;
        /** 3周目からは、2台のリールの組合せ（2周分）を繰り返す */
        const cycleOf = function (cyc) { return cyc <= last ? cyc : last - 1 + (cyc - last + 1) % 2; };

        return {
            cuts: s.cuts,
            ends: ends,
            cycleOf: cycleOf,
            last: last,
            /** 工程 type の sec 秒後の状態。溶接点が無い時は weld / ahead が null */
            at: function (cyc, type, sec) {
                const rec = table[cycleOf(cyc) + type];
                if (!rec) return null;
                const u = clamp(((isFinite(sec) ? Number(sec) : rec.from) - rec.from) / rec.h, 0, rec.n);
                const k = Math.min(rec.n - 1, Math.floor(u));
                const f = u - k;
                const r = {};
                cols.forEach(function (c) {
                    const a = rec.col[c][k];
                    const b = rec.col[c][k + 1];
                    const v = a !== a ? (f > 0.999 ? b : a) : (b !== b ? (f > 0.999 ? b : a) : a + (b - a) * f);
                    r[c] = v;
                });
                // 溶接点が消えた・替わった瞬間は、間の値を作らない
                ['weld', 'ahead'].forEach(function (c) {
                    const a = rec.col[c][k];
                    const b = rec.col[c][k + 1];
                    if (Math.abs(a - b) > 1.5) r[c] = f < 0.999 ? a : b;
                    if (r[c] !== r[c]) r[c] = null;
                });
                return r;
            }
        };
    }

    /**
     * 巻取り・払出しの残量。積み上げた長さ（fed / wound）を、コイル1本分の長さで割って 0〜1 にする
     * marks[k]: k 本目のコイルが始まった時の積算長さ。最後の1本は、2本前と同じ長さとみなす
     */
    function createCoilCounter(marks) {
        const M = marks.slice();
        const n = M.length;
        M.push(M[n - 1] + M[n - 2] - M[n - 3]);
        return function (k, x) { return clamp((x - M[k]) / (M[k + 1] - M[k]), 0, 1); };
    }

    global.ZRM.createStripFlow = createStripFlow;
    global.ZRM.createCoilCounter = createCoilCounter;
    global.ZRM.flowBrake = brake;
})(window);
