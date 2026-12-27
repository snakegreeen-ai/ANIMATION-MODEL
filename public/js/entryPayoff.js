/**
 * V14 入側の払出し（PLTCM / CGL 共用）
 * 2台のペイオフリールが交互に帯鋼を送り、入側が途切れて見えないようにするための時間割と、残量の計算。
 * ・先端：口出し → シャーで先端を切断 → 溶接の順番待ち
 * ・尾端：コイルから抜ける → シャーの位置で停止 → 尾端を切断 → 溶接機まで通板。次のコイルの先端がすぐ後を追う
 * ・溶接した後：ループを吸収 → リール（POR）を巻き戻す向きに引いて張力を入れる → 板が張ってから入側を動かす
 * コイルの残量は stripFlow.js が、入側の速度を積み上げた長さから求める
 * 帯鋼上の位置は、払出しレーンの終わり（合流部）から上流へ測った距離 e（m）で表す。負の値は、合流部を越えて溶接機側へ入った長さ。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const ACC = 3.0;           // 加速・減速（m/s²）
    const CROP = 0.24;         // 切り落とす長さ（m）
    const CUT_SEC = 1.0;       // 停止してから、切断して動き出すまで（秒）
    const V_THREAD = 2.0;      // 通板の速さ（m/s = 120 m/min）
    const WELD_SEC = 6.0;      // 溶接にかける時間（秒）
    // 溶接を終えてから入側を動かすまで（秒）：ループの吸収が終わる時、張力が立つ時、発進する時
    const RELEASE = Object.freeze({ loop: 1.6, tight: 2.6, run: 2.8 });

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

    /**
     * 溶接を終えた時刻 w1 からの、入側の動き。
     * at(秒) → { loop: 残っているループ 1〜0, tension: PORの張力 0〜1, back: リールを巻き戻す速さ（m/s、負の値） }
     */
    function release(w1) {
        return {
            runAt: w1 + RELEASE.run,
            at: function (sec) {
                const t = sec - w1;
                const a = ease(t, 0, RELEASE.loop);
                const b = ease(t, RELEASE.loop, RELEASE.tight);
                return {
                    loop: 1 - 0.94 * a - 0.06 * b, tension: b, absorbing: t > 0 && t < RELEASE.loop, tightening: t >= RELEASE.loop && t < RELEASE.run,
                    back: t > 0 && t < RELEASE.tight ? -(t < RELEASE.loop ? 0.6 : 0.12) * Math.min(1, t / 0.2, (RELEASE.tight - t) / 0.2) : 0
                };
            }
        };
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
            return { on: sec > t0, e: e, v: sec > t0 ? r[1] : 0, cut: b[0], crop: [1, b[1]], cutAt: t1, arrive: t2 + m2.T, fed: q.full - e + (sec >= t1 + 0.45 ? CROP : 0) };      // fed: コイルから出た長さ（切り落とした先端も含む）
        }
        /** 切替えの時間割（リールごとに1回だけ計算する） */
        const plans = [0, 1].map(function (lead) {
            const q = M[lead];
            const w = M[1 - lead];
            const m1 = motion(q.empty - q.shear - CROP, o.endSpeed, o.endSpeed);
            const t1 = m1.T;
            const t2 = t1 + CUT_SEC;
            const m2 = motion(q.shear + J, 0, V_THREAD);
            // 尾端が合流部を抜けたら、待っていた先端が後を追う
            let t3 = t2;
            while (m2.at(t3 - t2)[0] < q.shear && t3 < t2 + m2.T) t3 += 0.02;
            return { m1: m1, m2: m2, m3: motion(w.wait + J, 0, V_THREAD), t1: t1, t2: t2, t3: t3 };
        });
        /** 尾端の切断と、次のコイルへの切替え */
        function change(lead, sec) {
            const q = M[lead];
            const w = M[1 - lead];
            const g = plans[lead];
            const m1 = g.m1;
            const m2 = g.m2;
            const m3 = g.m3;
            const t1 = g.t1;
            const t2 = g.t2;
            const t3 = g.t3;
            const b = blade(sec, t1);
            const r = sec < t2 ? m1.at(sec) : m2.at(sec - t2);
            const tail = sec < t2 ? q.empty - r[0] - (sec >= t1 + 0.45 ? CROP : 0) : q.shear - r[0];
            const n = m3.at(sec - t3);
            const he = w.wait - n[0];
            const arrive = t3 + m3.T;
            return {
                tail: tail, cropped: sec >= t1 + 0.45, v: r[1], cut: b[0], crop: [-1, b[1]], cutAt: t1, go: t2, tailAtWelder: t2 + m2.T,
                head: he, headV: sec > t3 ? n[1] : 0, headGo: t3, arrive: arrive, joined: sec >= arrive, weldFrom: arrive + o.settle, weldTo: arrive + o.settle + WELD_SEC,
                gap: sec >= arrive || tail >= 0 ? null : { tail: Math.max(0, -tail), head: Math.max(0, -he) }, fed: w.full - he + CROP
            };
        }
        return {
            /** 初回の口出し：先端を溶接機まで送る */
            thread: function (i, sec, t0) { const h = head(i, sec, t0, -J); h.joined = sec >= h.arrive; h.gap = h.joined ? null : { tail: J, head: Math.max(0, -h.e) }; return h; },
            /** 連続運転中の口出し：合流部の手前で順番を待つ */
            prepare: function (i, sec, t0) { return head(i, sec, t0, M[i].wait); },
            change: change,
            release: release
        };
    }

    global.ZRM.entryPayoff = Object.freeze({ create: createEntryPayoff, motion: motion, release: release, CROP: CROP, RELEASE: RELEASE });
})(window);
