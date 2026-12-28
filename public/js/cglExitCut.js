/**
 * V24 CGL 出側シャーの3種類のカットの時間割（V25 で、板を止めない走間カットに変更）
 * 出側を 60 m/min まで落とし、板を止めずに、刃を板と同じ速さで動かしながら次の順に切る。目的も、切った物の行き先も違うので、混同しないこと
 *   1. 分割カット       … できあがった製品コイルを、後ろの板から切り離す（切れ端は出ない。尾端はリールへ巻き取る）
 *   2. オフゲージカット … 溶接点と、その前後の寸法や付着量が外れた部分を、短く切って捨てる（案内板で下の回収箱へ落とす）
 *   3. サンプルカット   … 溶接点の近くの良い部分から、検査用の板を取る（吸着搬送機で持ち上げ、操作側のサンプル検査台へ運ぶ）
 * その後に、新しい先端を次のリールへ通板する。時刻は、ここだけで決める
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const V = 60 / 60;                      // 切っている間の板の速さ（m/s = 60 m/min）
    const LEN = Object.freeze({ off: 1.2, pieces: 2, sample: 0.60 });      // オフゲージの1枚の長さ（m）と枚数、サンプルの長さ（m）
    const OFF = LEN.off * LEN.pieces;       // 捨てる長さの合計（m）
    // 溶接点が刃に届いてからの、切る時刻（秒）。板の速さが一定なので、切る長さだけで決まる
    const CUTS = Object.freeze([0].concat(Array.from({ length: LEN.pieces }, function (_, i) { return LEN.off * (i + 1) / V; }), [(OFF + LEN.sample) / V]));
    const LAST = CUTS[CUTS.length - 1];
    // 刃の台を前後に動かすクランク。1回転の間に、刃が1回下りる。刃が下りた時の速さが、板の速さと同じになる
    const TURN = 0.60;
    const RADIUS = V * TURN / (2 * Math.PI);
    // サンプルを取ってからの秒数。持ち上げ → 操作側へ横送り → 検査台へ下ろす → 搬送機が戻る
    const PICK = Object.freeze({ lift: Object.freeze([0, 0.35]), slide: Object.freeze([0.7, 2.5]), down: Object.freeze([2.5, 3.0]), back: Object.freeze([3.4, 5.0]) });
    const LIFT = 0.16;                      // 持ち上げる高さ（m）。この下を、次の板が通る
    const GRAV = 3.0;                       // 切れ端が案内板を滑り落ちる加速（m/s²）
    const CHUTE = 3.95;                     // 刃から回収箱までの、案内板に沿った長さ（m）
    const PULL = 0.47;                      // サンプルが、切られた後に進んで止まるまでの長さ（m）

    const seg = function (t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); };
    const ease = function (t, a, b) { const k = seg(t, a, b); return k * k * (3 - 2 * k); };

    const TEXT = Object.freeze({
        near: '溶接点が出側シャーへ近づく → 60 m/min まで減速。板は止めずに、走りながら切る（走間カット）',
        divide: '【分割カット】溶接点で切り、できあがった製品コイルを後ろの板から切り離す（60 m/min の走間カット）',
        off: '【オフゲージカット】溶接点のまわりの、寸法や付着量が外れた部分を切り捨てる → 案内板で下の回収箱へ',
        sample: '【サンプルカット】溶接点の近くの良い部分から検査用の板を切り出す → 吸着して持ち上げ、サンプル検査台へ',
        thread: '新しい先端を空いているリールへ通板 → ベルトラッパーで巻き付け。検査台では、検査員がサンプルの表面を調べる'
    });

    /**
     * 溶接点が刃に届いてから sec 秒後の姿。不正な値は「切る前」として扱う
     * 戻り値 { kind, cut:刃の下り 0〜1, dx:刃の台の前後(m), chute:案内板 0=水平 1=下向き, feed:刃から先へ水平に出ている、サンプルになる板の長さ(m),
     *          off:[切れ端ごとの、先端が案内板を進んだ長さ(m)|null], sample:{pull, lift, slide, arm}|null, text }
     */
    function at(sec) {
        const s = typeof sec === 'number' && !isNaN(sec) ? Math.max(-1e6, Math.min(1e6, sec)) : -1e6;
        const cutS = CUTS[CUTS.length - 2];
        const kind = s < 0 ? 'near' : (s < 0.7 ? 'divide' : (s < cutS + 0.1 ? 'off' : (s < LAST + PICK.slide[1] ? 'sample' : 'thread')));
        const cut = CUTS.reduce(function (m, c) { const d = Math.abs(s - c); return d < TURN / 2 ? Math.max(m, Math.pow(Math.cos(Math.PI * d / TURN), 2)) : m; }, 0);
        const q = s - LAST;
        const pullSec = 2 * PULL / V;
        const tau = Math.max(0, Math.min(pullSec, q));
        return {
            kind: kind,
            cut: cut,
            dx: RADIUS * ease(s, -TURN * 2, -TURN) * (1 - ease(s, LAST + TURN * 0.5, LAST + TURN * 1.5)) * Math.sin(2 * Math.PI * s / TURN),
            chute: ease(s, 0.02, 0.16) * (1 - ease(s, cutS, cutS + 0.14)),
            feed: s > cutS && s < LAST ? (s - cutS) * V : 0,
            off: Array.from({ length: LEN.pieces }, function (_, i) {
                const d = s - CUTS[i];
                const free = Math.max(0, d - LEN.off / V);          // 切り離された後は、滑り落ちて速くなる
                const go = d * V + GRAV * free * free;
                return d > 0 && go < CHUTE + 1.5 ? Math.min(CHUTE, go) : null;
            }),
            sample: q >= 0 ? {
                pull: (V * tau - V * V * tau * tau / (4 * PULL)) / PULL,        // 板と同じ速さで離れ、だんだん止まる
                lift: ease(q, PICK.lift[0], PICK.lift[1]) * (1 - ease(q, PICK.down[0], PICK.down[1])),
                slide: ease(q, PICK.slide[0], PICK.slide[1]), arm: ease(q, PICK.back[0], PICK.back[1])
            } : null,
            text: TEXT[kind]
        };
    }

    Z.cglExitCut = Object.freeze({ V: V, LEN: LEN, OFF: OFF, HEAD: OFF + LEN.sample, CUTS: CUTS, LAST: LAST, DONE: LAST + PICK.down[1], LIFT: LIFT, CHUTE: CHUTE, PULL: PULL, RADIUS: RADIUS, at: at });
})(window);
