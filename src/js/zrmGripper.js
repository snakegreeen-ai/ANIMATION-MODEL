/**
 * V23 ZRM グリッパー方式の巻付け（左右のテンションリール共用）
 * 1) 板の先端を、ドラムの溝へ奥までしっかり差し込む
 * 2) グリッパーで把持する
 * 3) リールを止めたまま板を少し送り、デフロールとリールの間をたわませる
 * 4) 正寸：リールを巻き取る向きへ少し回す（たわみが減る）
 * 5) 逆寸：同じだけ戻す（たわみが元へ戻る）。先端が抜けたり、滑ったりしないことを確かめる
 * 6) たわみを巻き取って張力を入れ、巻取りを始める
 * リールの回転角と、たわみの長さは同じ値から求めるため、板の長さとリールの動きが食い違わない。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const SLACK = 0.050;            // たわませる長さ（m）
    const KEEP = 0.003;             // 正寸で残すたわみ（m）
    const COVER = Object.freeze([1.08, 1.60]);      // 巻き始めが隠れ始める所と、隠れ終える所（周）
    // ドラムの溝：入口は把持する所より上流、奥はドラムの表面より内側（m）
    const SLOT = Object.freeze({ IN: 0.050, OVER: 0.004, DEPTH: 0.042 });
    const T = Object.freeze({ push: 1.0, clamp0: 1.0, clamp1: 1.6, slack0: 1.8, slack1: 2.6, fwd0: 2.9, fwd1: 3.7, rev0: 4.0, rev1: 4.8, check: 5.5, end: 6.3 });
    const TEXT = Object.freeze({
        push: '板の先端を、グリッパーの溝の奥までしっかり差し込み中',
        clamp: 'グリッパーを閉じて、板の先端を把持',
        slack: 'リールを止めたまま板を少し送り、わざとたわませる',
        fwd: '正寸：リールを巻き取る向きへ少し回し、先端が抜けないか確認',
        rev: '逆寸：リールを少し戻し、先端が滑っていないか確認',
        check: 'グリッパーの確認よし。巻き取りへ移る',
        tight: 'たわみを巻き取り、張力を入れてから巻取り開始'
    });

    const seg = function (t, a, b) { const c = (t - a) / (b - a); return c > 0 ? (c < 1 ? c : 1) : 0; };
    const ease = function (t, a, b) { const c = seg(t, a, b); return c * c * (3 - 2 * c); };
    const rate = function (t, a, b, d) { const c = seg(t, a, b); return d * 6 * c * (1 - c) / (b - a); };       // ease で d だけ進む時の速さ

    /**
     * 先端が溝の入口へ届いてからの秒 sec での姿勢。
     * insert: 差し込んだ割合、clamp: 把持の割合、slack: たわみの長さ(m)、wound: リールが巻き取った長さ(m)、
     * feed: 板を送る速さ(m/s)、reel: リール表面の速さ(m/s、逆寸は負)
     */
    function gripPose(sec) {
        const s = typeof sec === 'number' && isFinite(sec) ? Math.max(0, Math.min(T.end, sec)) : 0;
        const jog = SLACK - KEEP;
        const wound = jog * (ease(s, T.fwd0, T.fwd1) - ease(s, T.rev0, T.rev1)) + SLACK * ease(s, T.check, T.end);
        const depth = SLOT.IN + SLOT.DEPTH;
        return {
            insert: ease(s, 0, T.push), clamp: ease(s, T.clamp0, T.clamp1),
            slack: Math.max(0, SLACK * ease(s, T.slack0, T.slack1) - wound), wound: wound,
            feed: rate(s, 0, T.push, depth) + rate(s, T.slack0, T.slack1, SLACK),
            reel: rate(s, T.fwd0, T.fwd1, jog) - rate(s, T.rev0, T.rev1, jog) + rate(s, T.check, T.end, SLACK),
            text: s < T.clamp0 ? TEXT.push : (s < T.slack0 ? TEXT.clamp : (s < T.fwd0 ? TEXT.slack : (s < T.rev0 ? TEXT.fwd : (s < T.rev1 ? TEXT.rev : (s < T.check ? TEXT.check : TEXT.tight)))))
        };
    }

    /**
     * 工程の経過秒を、グリッパーの作業を除いた秒へ直す。
     * step.gripAt: 先端がリールへ届く時刻、step.gripSec: グリッパーの作業の長さ（無い工程は、そのまま返す）
     * 戻り値 { sec, dur, grip: 作業中・作業後の経過秒（まだなら null）, busy: 作業中か }
     */
    function splitTime(step, elapsed) {
        const e = typeof elapsed === 'number' && isFinite(elapsed) ? Math.max(0, elapsed) : 0;
        const len = step.gripSec > 0 ? step.gripSec : 0;
        if (!len) return { sec: e, dur: step.durationSec, grip: null, busy: false };
        const g = e - step.gripAt;
        return { sec: g <= 0 ? e : (g < len ? step.gripAt : e - len), dur: step.durationSec - len, grip: g < 0 ? null : g, busy: g >= 0 && g < len };
    }

    /**
     * グリッパーへ差し込んだ帯鋼の形。run: trRun() の戻り値（デフロール → リールの接点）、c: リールの中心 [x, y]、drumR: ドラムの半径
     * o: { insert, slack, turned: 把持してからリールが巻き取った長さ(m) }
     */
    function gripRun(run, c, drumR, o) {
        const e = run.end;
        const R = Math.hypot(e[0] - c[0], e[1] - c[1]);
        const a0 = Math.atan2(e[1] - c[1], e[0] - c[0]);
        const s = run.sg;
        const lap = Math.PI * 1.96 * R;
        const wound = o.turned > 0 ? o.turned : 0;
        const turned = Math.min(lap, wound);
        // 1周巻き終えると、巻き始めは次の層に隠れる。隠れた分は描かず、巻取り中と同じ形へ少しずつ戻す
        const hidden = ease(wound, lap * COVER[0], lap * COVER[1]);
        const list = Z.cutStripPath(run.pts, 0, run.len - Math.max(0.0005, SLOT.IN - turned)) || run.pts.slice();
        // デフロールを離れてからリールまでの、まっすぐな部分をたわませる
        const q = list[list.length - 1];
        const p = list[list.length - 2];
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const pts = list.slice(0, -1);
        const h = 2 / Math.PI * Math.sqrt(Math.max(0, o.slack || 0) * len);
        let nx = -(q[1] - p[1]) / len;
        let ny = (q[0] - p[0]) / len;
        if (ny > 0) { nx = -nx; ny = -ny; }             // 自重で下へたわむ
        const n = h > 0.004 ? 16 : 1;
        for (let k = 1; k <= n; k++) {
            const u = k / n;
            const w = h * Math.pow(Math.sin(Math.PI * u), 2);
            pts.push([p[0] + (q[0] - p[0]) * u + nx * w, p[1] + (q[1] - p[1]) * u + ny * w]);
        }
        // 把持した後は、溝の入口までドラムに沿う
        const over = (turned - SLOT.IN) / R * (1 - hidden);
        const m = Math.ceil(over / 0.16);
        for (let k = 1; k <= m; k++) { const a = a0 + s * over * k / m; pts.push([c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R]); }
        // 溝の中：斜めに奥へ入る
        if (o.insert > 0.02 && !hidden) {
            const from = pts[pts.length - 1];
            const a = a0 + s * (turned + SLOT.OVER) / R;
            const r = drumR - SLOT.DEPTH;
            const to = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
            pts.push([from[0] + (to[0] - from[0]) * o.insert, from[1] + (to[1] - from[1]) * o.insert]);
        }
        return { sg: s, pts: pts, len: Z.stripPathLength(pts), s: run.s, end: e };
    }

    Z.ZRM_GRIP = Object.freeze({ SEC: T.end, SLOT: SLOT, SLACK: SLACK, KEEP: KEEP, TIMES: T });
    Z.zrmGripPose = gripPose;
    Z.zrmGripTime = splitTime;
    Z.zrmGripRun = gripRun;
})(window);
