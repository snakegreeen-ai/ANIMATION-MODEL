/**
 * V22 入側の前詰め（PLTCM / CGL 共用）
 * 尾端の切断が終わったリールへ、すぐに次のコイルを入れて口出しし、先端を合流部（DEFロール）の手前で待たせる。
 * 片方のリールが払い出している間、もう片方はいつも「装入済み・先端が待機」、2台のコイルカーもコイルを載せて待つ。
 * 姿勢は、尾端の切断が終わった時刻からの経過秒 tau だけで決まる。工程をまたいで続けて呼べる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const K = global.ZRM.sequenceKit;
    const ease = K.ease;

    const LOAD_SEC = 18;        // 装入の時間割（loadReel）の基準の長さ（秒）
    const LOAD = Object.freeze([0.04, 0.59]);
    const GO = 11.2;            // 口出しを始める時刻（秒）
    const CROP_CLEAR = 4.0;     // 前の尾端の切れ端を切り終え、落とし板が閉じるまで（秒）
    const DONE = 1e4;           // 段取りが終わった後の姿勢を求める時の経過秒

    /** o: { pay: entryPayoff, flow: coilBefore を持つ速度の計算, wait: 台車の待機位置 } */
    function createEntryPrep(o) {
        /**
         * リール i へ次のコイルを装入し、口出しして待たせる。cyc: このコイルを「次のコイル」とする周
         * p（姿勢）の car・por・laneStrip・lanes・crop・cut・flap・scrap・peel・pinch・supports・expands・magnetPor を書く
         */
        function run(p, i, tau, cyc) {
            const t = isFinite(tau) ? tau : 0;
            if (t < 0) { p.car[i] = [o.wait, 1, true]; return null; }
            const h = o.pay.prepare(i, t, GO);
            const r = K.loadReel(t / LOAD_SEC, LOAD[0], LOAD[1], o.wait);
            const open = LOAD[0] * LOAD_SEC;
            p.car[i] = r.car;
            p.por[i] = r.reel ? o.flow.coilBefore(cyc, h.on ? h.fed : 0, true) : 0;
            p.expands[i] = Math.max(r.expand, 1 - ease(t, 0, open));
            p.supports[i] = t < open ? 1 - ease(t, 0, open) : r.support;
            p.peel[i] = K.pulse(t, 9.4, 11.1, 14.6, 16.2);
            if (p.magnetPor) p.magnetPor[i] = K.pulse(t, 9.0, 10.9, 15.4, 17.0);          // マグネットガイドがあるライン（CGL）だけ
            p.pinch[i] = Math.max(p.pinch[i], ease(t, 13.6, 14.4));
            if (t >= CROP_CLEAR) { p.cut[i] = h.cut; p.flap[i] = h.flap; }
            if (h.scrap.length) p.scrap[i] = h.scrap;
            if (h.on) { p.laneStrip[i] = { tail: null, head: h.e }; p.lanes[i + 1] = h.v; }
            return { waiting: t >= h.arrive, loading: t < LOAD[1] * LOAD_SEC, note: r.note, arrive: h.arrive };
        }
        /** 装入が済み、先端が合流部の手前で待っている姿勢。台車も次のコイルを載せて待つ */
        function ready(p, i, cyc) {
            run(p, i, DONE, cyc);
            p.car[i] = [o.wait, 1, true];
        }
        return { run: run, ready: ready };
    }

    global.ZRM.entryPrep = Object.freeze({ create: createEntryPrep });
})(window);
