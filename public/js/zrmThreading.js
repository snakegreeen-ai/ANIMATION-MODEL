/**
 * V13 ZRM 口出し・通板の時間割
 * 1) 口出しテーブルが上昇・旋回し、刃先をコイルへ寄せて構える（板はまだ動かない）
 * 2) 低速で板をはがす。テーブルは先端と同じ速さで前進し、ベンディングロールまで板を支える
 * 3) 先端がベンディングロールを過ぎた所で止め、上ロールを押し込む。そのまま少し送り、下向きの巻きぐせを上向きの反りへ曲げ直す
 * 4) ピンチロールが先端をつかんだら、上ロールとテーブルが戻る。先端は切らずに、開いたミルを通して右リールへ送る
 * 5) 右リール（下巻き）へ巻き付ける
 * 板の速さと先端の位置は同じ式から求めるため、ロールの回転と板の進みが食い違わない。
 * 位置 s は、デフロールまではX座標、その先はデフロールの頂点から板に沿った長さを足した値（m）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PREP = 4.0;          // テーブルが構えるまで（秒）
    const SLOW = 0.50;         // 口出しの速さ（m/s）
    const BEND_V = 0.30;       // 曲げながら送る速さ（m/s）
    const PRESS = 1.4;         // 上ロールを押し込む時間（秒）
    const PAST_BENDER = 0.12;  // 曲げる前に、先端を出側の下ロールより先へ出す長さ（m）
    const GRIP = 0.30;         // ピンチロールを過ぎて「つかんだ」とみなす長さ（m）
    const Q1 = 0.77;           // 先端が右リールへ届いた時点の進み（巻付けの時間割の基準）
    const TABLE_END = 0.12;    // 旋回軸からテーブル出側端まで（m）
    const LEAD_IN = 0.10;      // 先端より先へ出しておくテーブルの長さ（m）
    const UP_BEND = 0.045;     // 曲げロールで付ける上向きの反り（m）
    /** テーブルの前後位置（m）。待避 / コイル側 / ベンディングロール側 */
    const SLIDE = Object.freeze({ fold: 0.20, coil: -0.25, bender: 0.30 });

    const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    const span = function (t, a, b) { return clamp((t - a) / (b - a), 0, 1); };
    const ease = function (t, a, b) { const c = span(t, a, b); return c * c * (3 - 2 * c); };

    /** 速さ v0 → v → v1 と直線で変わる移動（全体 T 秒、加速 up 秒、減速 down 秒）の、b 秒後の [距離, 速さ] */
    function travel(b, v0, v, v1, T, up, down) {
        const t = clamp(b, 0, T);
        const v2 = t < up ? v0 + (v - v0) * t / up : (t > T - down ? v + (v1 - v) * (t - T + down) / down : v);
        if (t <= up) return [(v0 + v2) / 2 * t, v2];
        const d1 = (v0 + v) / 2 * up;
        if (t <= T - down) return [d1 + v * (t - up), v2];
        return [d1 + v * (T - down - up) + (v + v2) / 2 * (t - T + down), v2];
    }

    /**
     * step: 通板工程（durationSec, reachSec）、sec: 工程の経過時間
     * x: { start: コイルから離れる点, reel: 右リールへ届く点 }
     */
    function zrmThreadingPose(step, elapsed, x) {
        const L = global.ZRM.ZRM_LAYOUT;
        // グリッパーの作業中は、先端がリールへ届いた所で時間割を止める（zrmGripper.js）
        const time = global.ZRM.zrmGripTime(step, elapsed);
        const sec = isFinite(elapsed) && elapsed < 0 ? elapsed : time.sec;
        const hold = time.grip === null ? null : global.ZRM.zrmGripPose(time.grip);
        const sB = L.BEND_X + L.BEND_PITCH + PAST_BENDER;
        const sG = L.PINCH_X + GRIP;
        const tA = (sB - x.start) / SLOW + 0.7;                 // はがしてベンディングロールまで（加速0.8秒・減速0.6秒）
        const tC = (sG - sB) / BEND_V + 0.25;                   // 曲げながらピンチロールまで（加速0.5秒）
        const t1 = PREP + tA;
        const t2 = t1 + PRESS;
        const grip = t2 + tC;
        const T = step.reachSec - grip;                         // つかんでから右リールまで（加速1.2秒・減速1.5秒）
        const fast = (x.reel - sG - BEND_V * 0.6) / (T - 1.35);
        const rate = (1 - Q1) / (time.dur - step.reachSec);
        const q = clamp(Q1 + (sec - step.reachSec) * rate, 0, 1);

        let m;
        let from;
        if (sec < t1) { from = x.start; m = travel(sec - PREP, 0, SLOW, 0, tA, 0.8, 0.6); }
        else if (sec < t2) { from = sB; m = [0, 0]; }
        else if (sec < grip) { from = sB; m = travel(sec - t2, 0, BEND_V, BEND_V, tC, 0.5, 0); }
        else { from = sG; m = travel(sec - grip, BEND_V, fast, 0, T, 1.2, 1.5); }
        const headX = from + m[0];
        const speed = time.busy ? hold.feed : (sec < step.reachSec ? m[1] : SLOW * span(q, Q1, Q1 + 0.03));
        const spin = Math.max(0, sec - step.reachSec);          // 巻取りを始めてからの秒
        const up = 0.03 / rate;                                 // 巻取りの加速にかける秒

        const down = ease(sec, grip + 0.2, grip + 2.2);
        const swing = ease(sec, 1.4, 3.0) * (1 - ease(sec, grip + 1.0, grip + 2.8));
        let slide;
        if (sec < 3.0) slide = SLIDE.fold * ease(sec, 0.2, 1.4);
        else if (sec < PREP) slide = SLIDE.fold + (SLIDE.coil - SLIDE.fold) * ease(sec, 3.0, PREP - 0.1);
        else slide = clamp(headX + LEAD_IN - (L.PEELER_X + TABLE_END), SLIDE.coil, SLIDE.bender) * (1 - ease(sec, grip + 0.8, grip + 2.6));

        // 先端の形：曲げロールを通った分だけ、下向きの巻きぐせが上向きの反りへ変わる。巻き付く直前にリールへ沿う
        const bent = ease(sec, t1 + PRESS * 0.5, grip);
        const lay = 1 - ease(headX, x.reel - 1.0, x.reel - 0.1);
        const set = global.ZRM.COIL_SET;
        return {
            q: q,
            headX: headX,
            speed: speed,
            grip: hold,             // グリッパーの姿勢（zrmGripPose）。まだ届いていなければ null
            gripping: time.busy,
            turned: (hold ? hold.wound : 0) + (spin < up ? SLOW * spin * spin / (2 * up) : SLOW * (spin - up / 2)),     // 把持してから、リールが巻き取った長さ（m）
            gripped: sec >= grip,
            bending: sec >= t1 && sec < grip,
            fed: sec < step.reachSec ? Q1 * (headX - x.start) / (x.reel - x.start) : q,     // 払い出した量の目安（0〜1）
            bend: ease(sec, t1, t2) * (1 - ease(sec, grip + 0.3, grip + 1.7)),
            millOpen: ease(sec, 0.5, 3.0) * (1 - ease(q, 0.86, 0.98)),
            head: {
                hump: set.hump * (1 - bent), humpLen: set.len,
                up: UP_BEND * bent * lay, upLen: clamp(headX - L.BEND_X - 0.15, 0.12, 0.60)
            },
            table: { lift: ease(sec, 0.2, 2.2) * (1 - down), swing: swing, slide: slide }
        };
    }

    global.ZRM.zrmThreadingPose = zrmThreadingPose;
    global.ZRM.ZRM_TABLE_SLIDE = SLIDE;
})(window);
