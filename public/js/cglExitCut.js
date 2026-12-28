/**
 * V24 CGL 出側シャーの3種類のカットの時間割
 * 溶接点をシャーで止め、次の順に切る。目的も、切った物の行き先も違うので、混同しないこと
 *   1. 分割カット       … できあがった製品コイルを、後ろの板から切り離す（切れ端は出ない。尾端はリールへ巻き取る）
 *   2. オフゲージカット … 溶接点と、その前後の寸法や付着量が外れた部分を捨てる（シャーの下の回収箱へ落とす）
 *   3. サンプルカット   … 溶接点の近くの良い部分から、検査用の板を取る（操作側のサンプル検査台へ運び、人が調べる）
 * その後に、新しい先端を次のリールへ通板する。時刻は、ここだけで決める
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const LEN = Object.freeze({ off: 0.45, sample: 0.60 });      // 切り取る長さ（m）
    // 溶接点がシャーで止まってからの秒数。blade: [下り始め, 切断, 上がり始め, 上がり終わり]
    const T = Object.freeze({
        divide: Object.freeze([0, 0.40, 0.60, 1.00]),
        offFeed: Object.freeze([2.00, 2.90]), off: Object.freeze([3.05, 3.40, 3.60, 4.05]), offFall: 0.80,
        sampleFeed: Object.freeze([4.50, 5.50]), sample: Object.freeze([5.65, 6.00, 6.20, 6.65]),
        pull: Object.freeze([6.50, 7.00]), slide: Object.freeze([6.90, 8.50]),
        thread: 7.75, run: 10.50
    });
    const SHIFT = T.thread - 3.15;           // 新しい先端の段取りを、2回分のカットだけ遅らせる量（秒）
    const seg = function (t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); };
    const ease = function (t, a, b) { const k = seg(t, a, b); return k * k * (3 - 2 * k); };
    const blade = function (s, q) { return Math.min(ease(s, q[0], q[1]), 1 - ease(s, q[2], q[3])); };

    const TEXT = Object.freeze({
        near: '溶接点が出側シャーへ近づく → 減速して、刃の位置で止める',
        divide: '【分割カット】溶接点で切り、できあがった製品コイルを後ろの板から切り離す',
        off: '【オフゲージカット】溶接点のまわりの、寸法や付着量が外れた部分を切り捨てる → シャーの下の回収箱へ',
        sample: '【サンプルカット】溶接点の近くの良い部分から検査用の板を切り出し、サンプル検査台へ',
        thread: '新しい先端を空いているリールへ通板 → ベルトラッパーで巻き付け。検査台では、検査員がサンプルの表面を調べる'
    });

    /**
     * 溶接点がシャーで止まってから sec 秒後の姿。不正な値は「切る前」として扱う
     * 戻り値 { kind, cut:刃の下り 0〜1, feed:刃から先へ出ている長さ(m), feeding, off:落下 0〜1|null, sample:{pull, slide}|null, text }
     */
    function at(sec) {
        const s = typeof sec === 'number' && !isNaN(sec) ? sec : -Infinity;
        const kind = s < T.divide[0] ? 'near' : (s < T.offFeed[0] ? 'divide' : (s < T.sampleFeed[0] ? 'off' : (s < T.thread ? 'sample' : 'thread')));
        const inOff = s >= T.offFeed[0] && s < T.off[1];
        const inSample = s >= T.sampleFeed[0] && s < T.sample[1];
        return {
            kind: kind,
            cut: Math.max(blade(s, T.divide), blade(s, T.off), blade(s, T.sample)),
            feed: inOff ? LEN.off * ease(s, T.offFeed[0], T.offFeed[1]) : (inSample ? LEN.sample * ease(s, T.sampleFeed[0], T.sampleFeed[1]) : 0),
            feeding: (inOff && s < T.offFeed[1]) || (inSample && s < T.sampleFeed[1]),
            off: s >= T.off[1] && s < T.off[1] + T.offFall ? seg(s, T.off[1], T.off[1] + T.offFall) : null,
            sample: s >= T.sample[1] ? { pull: ease(s, T.pull[0], T.pull[1]), slide: ease(s, T.slide[0], T.slide[1]) } : null,
            text: TEXT[kind]
        };
    }

    Z.cglExitCut = Object.freeze({ T: T, LEN: LEN, SHIFT: SHIFT, RUN: T.run, at: at });
})(window);
