/**
 * V14 入側の払出し（PLTCM / CGL 共用）
 * 2台のペイオフリールが交互に帯鋼を送り、入側が途切れて見えないようにするための時間割と、残量の計算。
 * ・先端：口出し → シャーで先端を切断 → 溶接の順番待ち
 * ・尾端：コイルから抜ける → シャーの位置で停止 → 尾端を切断 → 溶接機まで通板。次のコイルの先端がすぐ後を追う
 * ・コイル径：入側の速度を積算した長さだけ減らす。板が出ている間に径が止まったり、速度と合わなくなったりしない
 * 帯鋼上の位置は、払出しレーンの終わり（合流部）から上流へ測った距離 e（m）で表す。負の値は、合流部を越えて溶接機側へ入った長さ。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const ACC = 3.0;           // 加速・減速（m/s²）
    const CROP = 0.24;         // 切り落とす長さ（m）
    const CUT_SEC = 1.0;       // 停止してから、切断して動き出すまで（秒）
    const V_THREAD = 4.2;      // 通板の速さ（m/s、表示用）

    const clamp01 = function (v) { return v > 0 ? (v < 1 ? v : 1) : 0; };
    const seg = function (t, a, b) { return clamp01((t - a) / (b - a)); };
    const ease = function (t, a, b) { const c = seg(t, a, b); return c * c * (3 - 2 * c); };

    /** dist を、速さ v0 → v → 0 で進む動き。{ T: 所要秒, at(秒) → [進んだ距離, 速さ] } */
    function motion(dist, v0, v) {
        const d = Math.max(1e-6, dist);
        const a = Math.max(ACC, v0 * v0 / (2 * d) * 1.001);
        // 距離が短く v まで上げきれない時は、途中で減速に移る速さまでにする
        const c = v0 < v ? Math.min(v, Math.sqrt(a * d + v0 * v0 / 2)) : v;
        const up = Math.abs(c - v0) / a;
        const dUp = (v0 + c) / 2 * up;
        const down = c / a;
        const dDown = c * down / 2;
        const hold = Math.max(0, d - dUp - dDown) / c;
        const T = up + hold + down;
        return {
            T: T,
            at: function (sec) {
                const t = Math.max(0, Math.min(T, sec));
                if (t <= up) { const k = up > 0 ? t / up : 1; const w = v0 + (c - v0) * k; return [(v0 + w) / 2 * t, t < T ? w : 0]; }
                if (t <= up + hold) return [dUp + c * (t - up), c];
                const r = T - t;
                return [d - a * r * r / 2, a * r];
            }
        };
    }

    /** 立ち上がってから一定の速さになる進み（0〜1）。始業時の溶接点が、溶接機からラインの終わりまで進む時に使う */
    function runUp(x) {
        const a = 0.2;
        const v = clamp01(x);
        return (v < a ? v * v / (2 * a) : v - a / 2) / (1 - a / 2);
    }

    /** 停止した時刻 t0 からの切断。[刃の下がり 0〜1, 切れ端の落下 0〜1] */
    function blade(sec, t0) {
        return [ease(sec, t0 + 0.10, t0 + 0.45) * (1 - ease(sec, t0 + 0.52, t0 + 0.92)), seg(sec, t0 + 0.45, t0 + 1.35)];
    }

    /**
     * o.marks   : [上段, 下段] の { full, empty, shear, wait }（e の値。full/empty は満巻・空のリールから合流部までの長さ）
     * o.gap     : 合流部から溶接機までの長さ（m）
     * o.endSpeed: 尾端がコイルを抜ける時の入側速度（m/s）
     * o.settle  : 先端が溶接機に着いてから溶接を始めるまで（秒）
     */
    function createEntryPayoff(o) {
        const M = o.marks;
        const J = o.gap;
        /** 口出しした先端をシャーで切り、to（e の値）まで送る。t0 秒に動き始める */
        function head(i, sec, t0, to) {
            const q = M[i];
            const m1 = motion(q.full - q.shear + CROP, 0, V_THREAD);
            const t1 = t0 + m1.T;
            const t2 = t1 + CUT_SEC;
            const m2 = motion(q.shear - to, 0, V_THREAD);
            const b = blade(sec, t1);
            const r = sec < t2 ? m1.at(sec - t0) : m2.at(sec - t2);
            const e = sec < t2 ? q.full - r[0] - (sec >= t1 + 0.45 ? -CROP : 0) : q.shear - r[0];
            return { on: sec > t0, e: e, v: sec > t0 ? r[1] : 0, cut: b[0], crop: [1, b[1]], cutAt: t1, arrive: t2 + m2.T, fed: q.full - e };
        }
        /** 尾端の切断と、次のコイルへの切替え */
        function change(lead, sec) {
            const q = M[lead];
            const w = M[1 - lead];
            const m1 = motion(q.empty - q.shear - CROP, o.endSpeed, o.endSpeed);
            const t1 = m1.T;
            const t2 = t1 + CUT_SEC;
            const m2 = motion(q.shear + J, 0, V_THREAD);
            // 尾端が合流部を抜けたら、待っていた先端が後を追う
            let t3 = t2;
            while (m2.at(t3 - t2)[0] < q.shear && t3 < t2 + m2.T) t3 += 0.02;
            const m3 = motion(w.wait + J, 0, V_THREAD);
            const b = blade(sec, t1);
            const r = sec < t2 ? m1.at(sec) : m2.at(sec - t2);
            const tail = sec < t2 ? q.empty - r[0] - (sec >= t1 + 0.45 ? CROP : 0) : q.shear - r[0];
            const n = m3.at(sec - t3);
            const he = w.wait - n[0];
            const arrive = t3 + m3.T;
            return {
                tail: tail, cropped: sec >= t1 + 0.45, v: r[1], cut: b[0], crop: [-1, b[1]], cutAt: t1, go: t2, tailAtWelder: t2 + m2.T,
                head: he, headV: sec > t3 ? n[1] : 0, headGo: t3, arrive: arrive, joined: sec >= arrive, weldFrom: arrive + o.settle,
                gap: sec >= arrive || tail >= 0 ? null : { tail: Math.max(0, -tail), head: Math.max(0, -he) }, fed: w.full - he
            };
        }
        return {
            /** 初回の口出し：先端を溶接機まで送る */
            thread: function (i, sec, t0) { const h = head(i, sec, t0, -J); h.joined = sec >= h.arrive; h.gap = h.joined ? null : { tail: J, head: Math.max(0, -h.e) }; return h; },
            /** 連続運転中の口出し：合流部の手前で順番を待つ */
            prepare: function (i, sec, t0) { return head(i, sec, t0, M[i].wait); },
            change: change,
            /** 停止している間に入側ルーパーから払い出す量の計算に使う、切替え中に入側へ送る長さ */
            changeLength: function (lead) { return M[lead].empty - CROP + J; }
        };
    }

    /**
     * 払出し中のコイルの残量（0〜1）。
     * o.order: 切替え後の工程の並び（最後が、コイルを使い切る工程）、o.dur: { 工程: 秒 }、o.speed(工程, t, リール): 入側速度
     * o.marks, o.gap は createEntryPayoff と同じ
     */
    function createPayoffMeter(o) {
        const N = 80;
        const tables = [0, 1].map(function (i) {
            let sum = 0;
            const t = {};
            o.order.forEach(function (type) {
                const h = o.dur[type] / N;
                const list = [0];
                for (let k = 1; k <= N; k++) list.push(list[k - 1] + h * (o.speed(type, (k - 1) / N, i) + 4 * o.speed(type, (k - 0.5) / N, i) + o.speed(type, k / N, i)) / 6);
                t[type] = { from: sum, list: list };
                sum += list[N];
            });
            return { part: t, sum: sum, fed0: o.marks[i].full + o.gap };
        });
        const partOf = function (q, t) {
            const u = clamp01(t) * N;
            const k = Math.min(N - 1, Math.floor(u));
            return q.list[k] + (q.list[k + 1] - q.list[k]) * (u - k);
        };
        return {
            /** 通板中：先端を送った長さから */
            byFed: function (i, fed) { const a = tables[i]; return clamp01(1 - fed / (a.fed0 + a.sum)); },
            /** 切替え後の運転中 */
            at: function (i, type, t) { const a = tables[i]; const q = a.part[type]; return clamp01(1 - (a.fed0 + q.from + partOf(q, t)) / (a.fed0 + a.sum)); },
            /** 最初の1本目：残量 f0 から、この工程の終わりで使い切る */
            lastFrom: function (i, type, t, f0) { const q = tables[i].part[type]; return clamp01(f0 * (1 - partOf(q, t) / q.list[N])); },
            total: function (i) { return tables[i].fed0 + tables[i].sum; }
        };
    }

    global.ZRM.entryPayoff = Object.freeze({ create: createEntryPayoff, meter: createPayoffMeter, motion: motion, runUp: runUp, CROP: CROP });
})(window);
