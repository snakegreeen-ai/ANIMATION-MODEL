/**
 * V33 板破断の後の、カローゼルまわりの動き（PLTCM）
 * コイルカー側の途中まで巻いたコイルを払い出す → ベルトラッパー側の空のリールへ新しい先端を巻き付ける → 公転して、元の太さまで巻く
 * 止めた工程の姿勢 p の、出側の部分だけを書き換える。破断は必ず「コイルカー側で巻き取り中、ラッパー側は空で待機」の姿勢から始まる
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    /** o: { revolve, refill: pltcmSequence.js の公転とスリーブ補充, CORE: 巻き始めの大きさ, WAIT: スリーブ台車の待機位置, radius(frac), model } */
    function createPltcmBreakReel(o) {
        const K = Z.sequenceKit;
        const ease = K.ease;
        const mix = K.mix;
        const L = Z.PLTCM_LAYOUT;
        const OUT = L.EXIT_WB_Z / L.INSPECTION_Z;       // コンベヤの前（クレーンが受け取る所）
        const SMALL = 0.03;                             // 低速の巻き付けを終えた時の大きさ
        const SLIDE = 1.55;                             // Cフックを抜いておく距離（m）

        /** コイルカー：受ける → 抜き出す → クレーンへ渡す → 戻る。s: 払い出しを始めてからの秒 */
        function eject(p, s, r, w) {
            const m = o.model;
            const has = s >= 3.0 && s < 9.6;
            const cy = mix(L.EXIT_Y, L.CONVEYOR_CY, ease(s, 5.6, 6.8));
            const lift = s < 10 ? ease(s, 0.2, 2.2) * (m ? m.exitLiftFor(cy, r) : 1) : (m ? m.exitLiftFor(L.CONVEYOR_CY, r) : 1) * (1 - ease(s, 10, 11.5));
            p.exitCar = [OUT * (ease(s, 3.2, 6.6) - ease(s, 11.5, 14.5)), lift, has];
            p.exitCarR = r;
            p.exitCarW = w;
            p.doors = [0, K.pulse(s, 1.2, 2.6, 6.8, 8.0), 0];
            // 出側クレーン：コイルカーから受け取り、シャトル台車へ載せる
            const ST3 = L.EXIT_STATIONS[3];
            const onCar = m ? L.CONVEYOR_CY - m.carrier.centerY(r) : 0;       // 台車の上では、細いコイルほど芯が低い
            p.craneAt = {
                x: s < 11 ? mix(ST3, L.EXIT_X, ease(s, 0, 5)) : (s < 20.5 ? mix(L.EXIT_X, L.CARRIER_OUT_X, ease(s, 11.6, 16)) : mix(L.CARRIER_OUT_X, ST3, ease(s, 21, 25))),
                lift: s < 9 ? 1 - ease(s, 6.8, 8.6) : (s < 14 ? ease(s, 9.6, 11.6) : (s < 18.5 ? 1 - ease(s, 16, 18) : ease(s, 19, 21))),
                slide: SLIDE * (s < 14 ? ease(s, 3, 5) - ease(s, 8.6, 9.6) : ease(s, 18, 19) - ease(s, 21, 23)),
                down: onCar * (ease(s, 16, 18) - ease(s, 19, 21)), has: s >= 9.6 && s < 18, r: r, w: w
            };
            const away = p.agvOut[0];
            p.agvOut = [s < 19 ? mix(away, 0, ease(s, 8, 13)) : (s < 23.8 ? ease(s, 19.2, 23.5) : mix(1, away, ease(s, 24, 28))), s >= 18 && s < 23.8];
            p.craneW = w;
            p.agvOutR = r;
        }

        /** b: { key: 段階, k: その中の進み, s: 払い出しを始めてからの秒, t・dur: 公転の段階に入ってからの秒と長さ } */
        return function (p, b) {
            const c = p.tr;
            const full = c.frac[0];
            const w = p.trW || 1;
            const loaded = p.sleeve.loaded;             // 止めた工程で、次のスリーブを持っていたか
            const s = Math.max(0, Number(b.s) || 0);
            eject(p, s, o.radius(full), w);
            p.trB = w;
            c.snub = 0;
            if (b.key !== 'turn') {
                const free = s >= 3.0;                  // コイルはコイルカーの上に移った
                const n = b.key === 'resume' ? b.k : 0;
                c.angle = 1; c.tip = 1; c.exitTip = 1 - ease(s, 2.2, 2.7); c.line = 1; c.head = 1; c.tail = 0;
                c.frac = [free ? 0 : full, b.key === 'resume' ? mix(o.CORE, SMALL, n) : 0];
                c.expand = [1 - ease(s, 2.6, 3.0), 1];
                c.sleeve = [!free, true];
                c.belt = 0.5 * (1 - ease(n, 0.35, 0.60)) + 0.5 * (1 - ease(n, 0.60, 0.90));
                if (!loaded) { if (s > 3 && s < 13) o.refill(p, (s - 3) / 10); else if (s >= 13) p.sleeve = { car: o.WAIT, clamp: 1, push: 0, feed: 0, loaded: true }; }
                return;
            }
            // 巻き始めた方を0番として数え直す（2本のマンドレルは同じ形なので、見た目は変わらない）
            const D = b.dur;
            c.line = 0; c.head = 1; c.tail = 0;
            c.expand = [1, 0];
            c.sleeve = [true, false];
            c.frac = [mix(SMALL, full, b.t / D), 0];
            const door = p.doors[1];
            o.revolve(p, b.t / D, 1 / D, 5 / D, D);
            p.doors[1] = door;
            if (loaded && b.t > 14.2) o.refill(p, (b.t - 14.2) / (D - 14.2));
        };
    }

    Z.createPltcmBreakReel = createPltcmBreakReel;
})(window);
