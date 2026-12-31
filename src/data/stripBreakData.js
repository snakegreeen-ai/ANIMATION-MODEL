/**
 * V31 板破断の進み方と説明（ZRM・PLTCM の圧延機）。高速破断と低速破断の2種類
 * 秒数と動きは見やすさのためのモデル値。実際の復旧は、傷み方により数十分から数時間かかる。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const F = Object.freeze;
    /** key: 動きの種類、sec: 秒、name: 画面に出す短い名前、text: 説明 */
    const P = function (key, sec, name, text) { return F({ key: key, sec: sec, name: name, text: text }); };
    const CHECK = P('check', 6, '安全の確認と点検', '電源と油圧を切って鍵を掛け、残っている張力や圧力が無いことを確かめてから近づきます。切れた板の端は鋭く、急に跳ねることもあります。');
    const THREAD = P('thread', 8, '通板のやり直し', '残った板の先端を平らに切りそろえ、圧延機を開けたまま、低速で出側のリールまで通します。');
    const RESUME = P('resume', 5, '低速で再開', '圧下を戻し、張力を少しずつ掛けて低速で動かします。異常が無ければ、中断した所から運転を続けます。');

    const HIGH = F([
        P('snap', 2, '板破断の発生と圧下の開放', '圧延機のロールの真下で板が切れました。張力計の値が一瞬で落ちるので、制御装置は板破断と判断し、すぐに圧下を開けます。先に進んでいた板（先行材）は、リールに引かれて飛ぶように後ろへ抜けます。'),
        P('stop', 7, 'リールの巻き取りと急停止', 'リールは重く、高速で回っているため、すぐには止まりません。先行材を端まで巻き取り、切れた端を振り回しながら回り続けます。後から来る板（後行材）は次の設備の手前でつかえ、大きく折れ重なります。'),
        P('hold', 3, '停止と保持', '全部の駆動が止まりました。圧下は開けたまま、クーラントを止め、リールはブレーキで押さえます。'),
        CHECK,
        P('cut', 5, '折れ重なった板の切断', '後行材のかたまりを切り離します。先行材はもう巻き取られているので、リールをゆっくり回し、はね出した端をコイルへ押さえます。'),
        P('clear', 8, '屑板の搬出', '高速で切れた時は、かたまりが大きくなります。何回かに分けて切り、取り出して屑箱へ入れます。小さな破片が残ると、次の板やロールを傷付けるため、受け皿まで調べます。'),
        P('roll', 5, 'ロールと計器の点検', 'ロールに傷や焼き付きが無いかを見ます。高速で切れた時は傷みやすく、ここでロール組替をすることが多くあります。板厚計や形状計、光電センサーに板の端が当たっていないかも確かめます。'),
        THREAD, RESUME
    ]);
    const LOW = F([
        P('snap', 2.5, '板破断の発生と圧下の開放', '低い速度で動かしている時に、圧延機のロールの真下で板が切れました。張力が抜けたことを見つけ、すぐに圧下を開けます。先行材は、リールに引かれてゆっくり後ろへ離れます。'),
        P('stop', 3.5, '停止', '速度が低いので、短い距離で止まります。先行材の端は、リールへ届く前に、パスラインの上で止まります。後行材の折れ重なりも小さくて済みます。'),
        P('hold', 3, '停止と保持', '全部の駆動が止まりました。圧下は開けたまま、クーラントを止め、リールはブレーキで押さえます。'),
        CHECK,
        P('cut', 6, '切断と、先行材の巻き取り', '折れ重なった所を切り離します。途中に残った先行材は、低速でリールへ巻き取ります。'),
        P('clear', 5, '屑板の搬出', 'かたまりが小さいので、短い時間で取り出せます。小さな破片が残っていないか、受け皿まで調べます。'),
        P('roll', 4, 'ロールと計器の点検', 'ロールの表面に傷や焼き付きが無いかを見ます。低速でも、板の端がロールに押し付けられると傷が付くことがあります。'),
        THREAD, RESUME
    ]);
    const total = function (list) { return list.reduce(function (a, p) { return a + p.sec; }, 0); };
    /** PLTCM だけの段階（V33）。before: この段階の前に入れる（null は最後）、same: 同じ種類の段階と入れ替える */
    const PLTCM_EXTRA = F([
        F({ before: 'thread', phase: P('eject', 10, '途中のコイルの払い出し', '先行材を巻き取ったコイルは、コイルカー側（払出側）のリールにあります。板が切れて続きを巻けないので、次の板を通す前に、コイルカーで受けて抜き出します。') }),
        F({ same: 'thread', phase: P('thread', 8, '通板とラッパーでの巻き付け', '残った板の先端を平らに切りそろえ、圧延機を開けたまま低速で送ります。先端は、ベルトラッパー側の空いたリールへ入れ、ラッパーのベルトで抱え込んで巻き付けます。') }),
        F({ same: 'resume', phase: P('resume', 5, '低速で再開', 'ラッパー側のリールに数回巻き付いて張力が掛かったら、圧下を戻し、ラッパーを開いてピットへ下げます。') }),
        F({ before: null, phase: P('turn', 20, '公転と加速', 'カローゼルを180°回し、巻き始めたコイルをコイルカー側へ移します。空いたリールには次のスリーブを入れます。ここは時間を縮め、破断の前と同じ太さまで巻いた所から運転を続けます。') })
    ]);
    /**
     * mpm: 破断した時の速さの上限（null は、その工程の圧延速度のまま）
     * reel: 先行材の動き。reach=端がリールへ届くまでの秒数、または metres=止まるまでに動く長さ。hold=速さを保つ秒数、stop=リールが止まる秒数
     * heap: 後行材の折れ重なり { fill:空いた場所の幅のうち使う割合, h:高さ, loop:1つの輪の大きさ, n:輪の数, slack:圧延機の手前のたるみ }（m）
     * whip: 切れた端の跳ね（m）、flap: 巻き取った後、コイルから飛び出す端の高さ（m）
     */
    const KINDS = F({
        high: F({
            key: 'high', name: '高速破断', PHASES: HIGH, TOTAL: total(HIGH), mpm: null,
            reel: F({ reach: 2.0, hold: 3.6, stop: 8.4 }), heap: F({ fill: 1, h: 1.55, loop: 0.27, n: 11.5, slack: 0.20 }), whip: 0.5, flap: 0.55
        }),
        low: F({
            key: 'low', name: '低速破断', PHASES: LOW, TOTAL: total(LOW), mpm: 60,
            reel: F({ metres: 4.35, hold: 1.5, stop: 5 }), heap: F({ fill: 0.72, h: 0.8, loop: 0.17, n: 5.5, slack: 0.08 }), whip: 0.10, flap: 0.10
        })
    });
    const LINES = F({
        // step: 圧延していない時に押された場合に移る工程、bite: 破断する位置（ロールの真下）、heap: 折れ重なりの始まり、
        // slack: 圧延機の手前でたるむ範囲、box: 屑箱 [x, z]（流れ方向のX。ZRMの逆転圧延では左右を反対にする）
        // room: 折れ重なってよい場所 [高さY, 上流側X, 下流側X]。コブルガード・計測器・水切り・シャー・次の圧延機に当たらない範囲（高さの間は直線でつなぐ）
        // free: 先行材の端がはね上がってよい場所 [上流側X, 下流側X, 高さ]。ほかの所では、設備のすき間を平らに通る
        // reelRoom: リールの芯から、端がはね出してよい半径、press: 案内ロールなどに押し付けられる向き [中心の角度, 片側の幅]（度。0=下流、90=上）
        // reels: 巻き取り側のリールの機器ID [正転, 逆転]
        // extra: そのラインだけの段階
        // wind: 払い出しと公転（コイルカー側に寄る）、wrap: 巻き付け（ベルトラッパー側に寄る）。extra がある時だけ
        // view: 破断から停止まで（圧延機からリールまで入る）、near: 点検から後（折れ重なりに寄る）
        zrm: F({
            step: 'rolling', at: 0.5, bite: 0, heap: 2.98, slack: F([-3.83, -2.98]), droop: 0.03, reelRoom: 1.05, press: F([F([-90, 45]), F([145, 40])]),
            room: F([F([1.65, 2.98, 3.82]), F([2.34, 2.98, 3.82]), F([2.50, 2.55, 3.82])]),
            free: F([F([2.98, 3.85, 0.35]), F([4.22, 4.52, 0.25]), F([5.35, 6.1, 0.20])]), box: F([2.2, 3.5]),
            view: F({ pos: F([8.4, 3.7, 7.9]), target: F([4.4, 1.2, 0]), xray: true }),
            near: F({ pos: F([6.1, 3.6, 3.9]), target: F([3.0, 1.85, 0.1]), xray: true }),
            ids: F(['mill_housing', 'wr_rolls', 'line_sensors', 'zrm_estop', 'operator_pulpit']), reels: F(['rtr', 'ltr']),
            place: 'ミルのロール直下'
        }),
        pltcm: F({
            step: 'steady_and_prep2', at: 0.62, extra: PLTCM_EXTRA, bite: 69, heap: 66.62, slack: F([62.15, 63.6]), droop: 0.03, reelRoom: 0.98, press: F([F([-90, 45])]),
            room: F([F([1.65, 66.62, 68.12])]),
            free: F([F([76.9, 77.4, 0.15]), F([78.0, 80.2, 0.45])]), box: F([66.75, 4.2]),
            view: F({ pos: F([89, 7.0, 8.0]), target: F([78.6, 1.2, 0]), xray: true }),
            near: F({ pos: F([66.6, 3.5, 4.4]), target: F([67.2, 2.0, 0]), xray: true }),
            wind: F({ pos: F([85.6, 6.4, 10.4]), target: F([83.0, 1.2, 1.5]), xray: true }),
            wrap: F({ pos: F([78.2, 4.4, 3.4]), target: F([80.9, 0.9, 0]), xray: true }),
            ids: F(['pltcm_tcm', 'pltcm_tcm_cobble_guard', 'pltcm_pulpit']), reels: F(['pltcm_carousel_tr', 'pltcm_carousel_tr']),
            place: '5STDのロール直下'
        })
    });
    const PLANS = {};
    Object.keys(LINES).forEach(function (l) {
        Object.keys(KINDS).forEach(function (k) {
            const list = KINDS[k].PHASES.slice();
            (LINES[l].extra || []).forEach(function (x) {
                const i = list.findIndex(function (p) { return p.key === (x.same || x.before); });
                list.splice(i < 0 ? list.length : i, x.same ? 1 : 0, x.phase);
            });
            PLANS[l + ' ' + k] = F({ PHASES: F(list), TOTAL: total(list) });
        });
    });
    global.ZRM.STRIP_BREAK = F({
        /** そのラインでの段階の並びと、合計の秒数 */
        planOf: function (line, key) { return PLANS[line + ' ' + global.ZRM.STRIP_BREAK.kindOf(key).key]; },
        KINDS: KINDS, DEFAULT: 'high', LINES: LINES,
        /** 知らない種類を渡された時は、既定（高速）を返す */
        kindOf: function (key) { return typeof key === 'string' && Object.prototype.hasOwnProperty.call(KINDS, key) ? KINDS[key] : KINDS.high; }
    });
})(window);
