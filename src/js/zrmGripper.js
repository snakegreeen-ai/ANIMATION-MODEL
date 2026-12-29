/**
 * V24 ZRM グリッパー方式の巻付け（左右のテンションリール共用）
 * 1) ドラムの上側で待つ溝へ、板の先端を奥までしっかり差し込む
 * 2) グリッパーで把持する
 * 3) リールを止めたまま板を少し送り、デフロールとリールの間を上へたわませる
 * 4) 正寸：リールを巻き取る向き（下巻き）へ少し回す
 * 5) 逆寸：同じだけ戻す。先端が抜けたり、滑ったりしないことを確かめる
 * 6) 溝を下側へ回してたわみを取り、板をリールの下から巻き取る（下巻き）
 * 上でつかんで下へ巻くため、板は溝の口で折れ曲がる。その上に次の層が重なり、コイルに段差ができる。
 * 板の形・たわみ・リールの角度は、すべて「溝の位置までの張った時の長さ」から求めるため、互いに食い違わない。
 * 計算は右リールの座標で行い、左リールは左右を反転して使う。角度は、リールの芯から見た反時計回り（rad）。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const SLACK = 0.050;            // わざと送って、たわませる長さ（m）
    const JOG = 0.047;              // 正寸・逆寸で回す長さ（ドラム表面で m）
    const START = 112 * Math.PI / 180;      // 差し込む時の溝の角度。真上より少し手前（デフロール側）で、板がまっすぐ入る
    const SEAT = 0.006;             // ドラムの表面から、板の厚みの中心まで（m）
    const COVER = Object.freeze([1.08, 1.60]);      // 巻き始めが隠れ始める所と、隠れ終える所（周）
    // 溝：差し込む長さ（m）、ドラムの内向きの線からの傾き（rad）、折れ曲がりの丸み（m）
    const SLOT = Object.freeze({ LEN: 0.068, TILT: 40 * Math.PI / 180, BEND_R: 0.012 });
    const STEP = Object.freeze({ IN: 0.022, OUT: 0.010, RISE: 0.16 });     // 段差の高さ（内側・最大径の時 m）と、板が段差を乗り越える角度（rad）
    const T = Object.freeze({ push: 1.0, clamp0: 1.0, clamp1: 1.6, slack0: 1.8, slack1: 2.6, fwd0: 2.9, fwd1: 3.7, rev0: 4.0, rev1: 4.8, check: 5.5, pull: 6.9, end: 8.5 });
    const TEXT = Object.freeze({
        push: 'ドラムの上側の溝へ、板の先端を奥までしっかり差し込み中',
        clamp: 'グリッパーを閉じて、板の先端を把持',
        slack: 'リールを止めたまま板を少し送り、わざと上へたわませる',
        fwd: '正寸：リールを巻き取る向きへ少し回し、先端が抜けないか確認',
        rev: '逆寸：リールを少し戻し、先端が滑っていないか確認',
        check: 'グリッパーの確認よし。巻き取りへ移る',
        tight: '溝を下側へ回してたわみを取り、リールの下から巻き取る（下巻き）'
    });

    const TWO_PI = Math.PI * 2;
    const seg = function (t, a, b) { const c = (t - a) / (b - a); return c > 0 ? (c < 1 ? c : 1) : 0; };
    const ease = function (t, a, b) { const c = seg(t, a, b); return c * c * (3 - 2 * c); };
    const rate = function (t, a, b, d) { const c = seg(t, a, b); return d * 6 * c * (1 - c) / (b - a); };       // ease で d だけ進む時の速さ
    const num = function (v) { return typeof v === 'number' && isFinite(v) ? v : 0; };

    /** 右リールの寸法。at(角度): デフロールの頂点から、その角度の溝の口まで板を張った時の点列 */
    let cached = null;
    function geometry() {
        if (cached) return cached;
        const L = Z.ZRM_LAYOUT;
        const rd = L.DEFLECTOR_R + L.STRIP_HT;
        const R = L.MANDREL_R + SEAT;
        const c = [L.RTR_X, L.TR_Y];
        const top = Z.stripPoint(L.DEFLECTOR_X, L.PASS_Y);
        const def = Z.stripRoll(L.DEFLECTOR_X, L.PASS_Y - rd, rd, -1);
        const q = Z.circleTangent(def, Z.stripRoll(c[0], c[1], R, 1)).q;
        const low = (Math.atan2(q[1] - c[1], q[0] - c[0]) + TWO_PI) % TWO_PI;       // 下巻きの板が、ドラムに触れ始める角度
        const at = function (a) { return Z.solveStripPath([top, def, Z.stripPoint(c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R)]); };
        const len = function (a) { return Z.stripPathLength(at(Math.min(a, low))) + Math.max(0, a - low) * R; };
        cached = { L: L, R: R, c: c, low: low, at: at, len: len, back: low - START, len0: len(START), len1: len(low) };
        return cached;
    }

    /**
     * 先端が溝の入口へ届いてからの秒 sec での姿勢。
     * insert: 差し込んだ割合、clamp: 把持の割合、slack: たわみの長さ(m)、wound: リールの表面が巻き取る向きへ進んだ長さ(m)、
     * feed: 板を送る速さ(m/s)、reel: リール表面の速さ(m/s、逆寸は負)
     */
    function gripPose(sec) {
        const G = geometry();
        const s = Math.max(0, Math.min(T.end, num(sec)));
        const around = G.back * G.R;
        const pull = G.len1 - G.len0 - SLACK;           // たわみを使い切った後、溝が下側へ着くまでに引き込む長さ
        const wound = JOG * (ease(s, T.fwd0, T.fwd1) - ease(s, T.rev0, T.rev1)) + around * ease(s, T.check, T.end);
        const fed = SLACK * ease(s, T.slack0, T.slack1) + pull * ease(s, T.pull, T.end);
        return {
            insert: ease(s, 0, T.push), clamp: ease(s, T.clamp0, T.clamp1),
            slack: s <= T.slack0 ? 0 : Math.max(0, G.len0 + fed - G.len(START + wound / G.R)), wound: wound,
            feed: rate(s, 0, T.push, SLOT.LEN) + rate(s, T.slack0, T.slack1, SLACK) + rate(s, T.pull, T.end, pull),
            reel: rate(s, T.fwd0, T.fwd1, JOG) - rate(s, T.rev0, T.rev1, JOG) + rate(s, T.check, T.end, around),
            text: s < T.clamp0 ? TEXT.push : (s < T.slack0 ? TEXT.clamp : (s < T.fwd0 ? TEXT.slack : (s < T.rev0 ? TEXT.fwd : (s < T.rev1 ? TEXT.rev : (s < T.check ? TEXT.check : TEXT.tight)))))
        };
    }

    /**
     * 工程の経過秒を、グリッパーの作業を除いた秒へ直す。
     * step.gripAt: 先端がリールへ届く時刻、step.gripSec: グリッパーの作業の長さ（無い工程は、そのまま返す）
     * 戻り値 { sec, dur, grip: 作業中・作業後の経過秒（まだなら null）, busy: 作業中か }
     */
    function splitTime(step, elapsed) {
        const e = Math.max(0, num(elapsed));
        const len = step.gripSec > 0 ? step.gripSec : 0;
        if (!len) return { sec: e, dur: step.durationSec, grip: null, busy: false };
        const g = e - step.gripAt;
        return { sec: g <= 0 ? e : (g < len ? step.gripAt : e - len), dur: step.durationSec - len, grip: g < 0 ? null : g, busy: g >= 0 && g < len };
    }

    /** 溝の向き（ドラムの回転角）。wound: 差し込んだ時から、リールの表面が巻き取る向きへ進んだ長さ(m)、sg: 右=1、左=-1 */
    function drumAngle(wound, sg) {
        return (sg < 0 ? -1 : 1) * (START + num(wound) / geometry().R - Math.PI / 2);
    }

    /** 差し込んだ板の、デフロールから溝の口までの傾き（rad、下りが負）。溝が下側へ着いた後は null */
    function stripAngle(wound) {
        const G = geometry();
        const a = START + num(wound) / G.R;
        if (a >= G.low) return null;
        const list = G.at(a);
        const q = list[list.length - 1];
        const p = list[list.length - 2];
        return Math.atan2(q[1] - p[1], q[0] - p[0]);
    }

    /** 先端が溝の口へ届くまでの、デフロールから先の経路（エンジンの trRun と同じ形） */
    function leadRun(sg) {
        const G = geometry();
        const s = sg < 0 ? -1 : 1;
        const pts = G.at(START).map(function (p) { return [s * p[0], p[1]]; });
        const len = Z.stripPathLength(pts);
        return { sg: s, pts: pts, len: len, s: s * (G.L.DEFLECTOR_X + len), end: pts[pts.length - 1] };
    }

    /** 溝の口で、板の終わり（向き u）を溝の向き d へ丸く折り曲げ、長さ ins だけ差し込む */
    function foldInto(pts, d, ins) {
        const m = pts[pts.length - 1];
        const b = pts[pts.length - 2];
        const n = Math.hypot(m[0] - b[0], m[1] - b[1]) || 1;
        const u = [(m[0] - b[0]) / n, (m[1] - b[1]) / n];
        const turn = Math.atan2(u[0] * d[1] - u[1] * d[0], u[0] * d[0] + u[1] * d[1]);
        const w = Math.abs(turn);
        if (w > 0.15 && w < 2.9) {
            const cut = SLOT.BEND_R * Math.tan(w / 2);
            if (cut < ins) {
                while (pts.length > 2 && Math.hypot(pts[pts.length - 2][0] - m[0], pts[pts.length - 2][1] - m[1]) < cut) pts.splice(pts.length - 2, 1);
                const s = turn < 0 ? -1 : 1;
                const p0 = [m[0] - u[0] * cut, m[1] - u[1] * cut];
                const c = [p0[0] - u[1] * s * SLOT.BEND_R, p0[1] + u[0] * s * SLOT.BEND_R];
                const a0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]);
                pts.pop();
                for (let k = 0; k <= 8; k++) { const a = a0 + turn * k / 8; pts.push([c[0] + Math.cos(a) * SLOT.BEND_R, c[1] + Math.sin(a) * SLOT.BEND_R]); }
            }
        }
        pts.push([m[0] + d[0] * ins, m[1] + d[1] * ins]);
    }

    /**
     * グリッパーへ差し込んだ帯鋼の形。run: trRun() の戻り値（下巻きで巻き取っている時の、デフロール → リールの接点）
     * o: { insert, slack, turned: 差し込んだ時から、リールの表面が巻き取る向きへ進んだ長さ(m) }
     */
    function gripRun(run, o) {
        const G = geometry();
        const s = run.sg < 0 ? -1 : 1;
        const flip = function (p) { return [s * p[0], p[1]]; };
        const turned = num(o.turned);
        const a = START + turned / G.R;
        let hidden = 0;
        let pts;
        let mouth = a;                      // 溝の口の角度
        if (a < G.low) {
            // 溝が下側へ着くまで：デフロールから溝の口までの、まっすぐな部分を上へたわませる
            const list = G.at(a);
            const q = list[list.length - 1];
            const p = list[list.length - 2];
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
            const h = 2 / Math.PI * Math.sqrt(Math.max(0, num(o.slack)) * len);
            const nx = -(q[1] - p[1]) / len;
            const ny = (q[0] - p[0]) / len;
            const n = h > 0.004 ? 20 : 1;
            pts = list.slice(0, -1);
            for (let k = 1; k <= n; k++) {
                const w = h * Math.pow(Math.sin(Math.PI * k / n), 2);
                pts.push([p[0] + (q[0] - p[0]) * k / n + nx * w, p[1] + (q[1] - p[1]) * k / n + ny * w]);
            }
        } else {
            // 下側へ着いた後：リールの下から巻き付く。1周巻き終えると巻き始めは次の層に隠れるので、描かずに、巻取り中と同じ形へ少しずつ戻す
            pts = run.pts.map(flip);
            const e = pts[pts.length - 1];
            const R = Math.hypot(e[0] - G.c[0], e[1] - G.c[1]);
            const a0 = Math.atan2(e[1] - G.c[1], e[0] - G.c[0]);
            const lap = Math.PI * 1.96;
            hidden = ease(a - G.low, lap * COVER[0], lap * COVER[1]);
            const over = Math.min(lap, a - G.low) * (1 - hidden);
            const m = Math.ceil(over / 0.16);
            for (let k = 1; k <= m; k++) { const b = a0 + over * k / m; pts.push([G.c[0] + Math.cos(b) * R, G.c[1] + Math.sin(b) * R]); }
            mouth = a0 + over;
        }
        const ins = SLOT.LEN * Math.max(0, Math.min(1, num(o.insert)));
        if (ins > 0.002 && !hidden) foldInto(pts, [Math.cos(mouth + Math.PI + SLOT.TILT), Math.sin(mouth + Math.PI + SLOT.TILT)], ins);
        pts = pts.map(flip);
        return { sg: s, pts: pts, len: Z.stripPathLength(pts), s: run.s, end: run.end };
    }

    // ------------------------------------------------------------
    // コイルの段差：つかんだ先端の上に次の層が重なる所で、板1枚分だけ外周が高くなる
    // ------------------------------------------------------------
    /** 半径 r のコイルの段差の高さ（m）。外側ほど、層にならされて低くなる。巻き始めは巻いた厚みを超えない */
    function stepHeight(r) {
        const L = Z.ZRM_LAYOUT;
        const v = num(r);
        const k = seg(v, L.MANDREL_R, L.COIL_R);
        return Math.max(0, Math.min(STEP.IN + (STEP.OUT - STEP.IN) * k, (v - L.MANDREL_R - SEAT) * 0.8));
    }

    /** コイルに板が触れる所の、いちばん高い所からの下がり（m）。angle: ドラムの回転角、contact: 触れる角度、sg: 右=1、左=-1 */
    function stepDrop(r, angle, contact, sg) {
        const s = sg < 0 ? -1 : 1;
        const d = (((num(angle) + Math.PI / 2 - num(contact)) * s) % TWO_PI + TWO_PI) % TWO_PI;     // 溝の口から、巻いた順にたどった角度
        const k = d < TWO_PI - STEP.RISE ? d / (TWO_PI - STEP.RISE) : (TWO_PI - d) / STEP.RISE;
        return stepHeight(r) * k;
    }

    Z.ZRM_GRIP = Object.freeze({
        SEC: T.end, SLOT: SLOT, SLACK: SLACK, JOG: JOG, TIMES: T, START: START, STEP: STEP, SEAT: SEAT,
        /** 巻き始めが隠れるまでに、リールの表面が進む長さ（m）。それまでは、板と溝の角度をぴったり合わせる */
        coverLength: function () { const G = geometry(); return G.R * (G.back + Math.PI * 1.96 * COVER[1]); },
        lowAngle: function () { return geometry().low; }
    });
    Z.zrmGripPose = gripPose;
    Z.zrmGripTime = splitTime;
    Z.zrmGripRun = gripRun;
    Z.zrmGripLead = leadRun;
    Z.zrmGripAngle = drumAngle;
    Z.zrmGripStripAngle = stripAngle;
    Z.coilStepHeight = stepHeight;
    Z.coilStepDrop = stepDrop;
})(window);
