/**
 * V30 板破断の進み方と説明（ZRM・PLTCM の圧延機）
 * 秒数は見やすさのために縮めたモデル値。実際の復旧は、傷み方により数十分から数時間かかる。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const F = Object.freeze;
    /** key: 動きの種類、sec: 秒、name: 画面に出す短い名前、text: 説明 */
    const PHASES = F([
        F({ key: 'snap', sec: 2.5, name: '板破断の発生', text: '圧延機の出側で板が切れました。引っ張り合っていた力が一瞬で消えるため、張力計の値が急に落ちます。制御装置はこの変化で板破断と判断します。' }),
        F({ key: 'stop', sec: 4.5, name: '急停止', text: '圧延機とリールを同時に急減速します。止まるまでに送り込まれた板は、行き場を失って折れ重なります。止めるのが遅いほど、かたまりは大きくなります。' }),
        F({ key: 'open', sec: 4, name: '圧下を開放', text: '折れ重なった板をかみ込み続けるとロールが傷むため、油圧で圧下を開けます。クーラントと電動機を止め、リールはブレーキで押さえます。' }),
        F({ key: 'check', sec: 6, name: '安全の確認と点検', text: '電源と油圧を切って鍵を掛け、残っている張力や圧力が無いことを確かめてから近づきます。切れた板の端は鋭く、急に跳ねることもあります。' }),
        F({ key: 'cut', sec: 5, name: '折れ重なった板の切断', text: 'かたまりの前後を切り離します。リール側に残った板は、低速で巻き取ります。' }),
        F({ key: 'clear', sec: 7, name: '屑板の搬出', text: 'かたまりを取り出して屑箱へ入れます。小さな破片が残ると、次の板やロールを傷付けるため、受け皿まで調べます。' }),
        F({ key: 'roll', sec: 5, name: 'ロールと計器の点検', text: 'ロールの表面に傷や焼き付きが無いかを見ます。傷があれば、ここでロール組替をします。板厚計や形状計、光電センサーにも板が当たっていないかを確かめます。' }),
        F({ key: 'thread', sec: 8, name: '通板のやり直し', text: '残った板の先端を平らに切りそろえ、圧延機を開けたまま、低速で出側のリールまで通します。' }),
        F({ key: 'resume', sec: 5, name: '低速で再開', text: '圧下を戻し、張力を少しずつ掛けて低速で動かします。異常が無ければ、中断した所から運転を続けます。' })
    ]);
    const LINES = F({
        // step: 圧延していない時に押された場合に移る工程、x: 圧延機の出口・折れ重なりの始まり・切れた端が止まる位置（流れ方向）
        zrm: F({
            step: 'rolling', at: 0.5, x: F([0, 1.72, 3.95]), pile: 0.85, droop: 0.10, box: F([2.2, 3.5]),
            view: F({ pos: F([5.5, 3.5, 3.9]), target: F([2.5, 1.65, 0.1]), xray: true }),
            ids: F(['mill_housing', 'wr_rolls', 'line_sensors', 'zrm_estop', 'operator_pulpit']),
            place: '圧延機の出側'
        }),
        pltcm: F({
            step: 'steady_and_prep2', at: 0.45, x: F([64.5, 65.05, 67.75]), pile: 0.85, droop: 0.12, box: F([66.75, 4.2]),
            view: F({ pos: F([67.1, 3.5, 4.6]), target: F([65.9, 1.75, 0]), xray: true }),
            ids: F(['pltcm_tcm', 'pltcm_tcm_cobble_guard', 'pltcm_pulpit']),
            place: '4STDと5STDの間'
        })
    });
    global.ZRM.STRIP_BREAK = F({ PHASES: PHASES, LINES: LINES, TOTAL: PHASES.reduce(function (a, p) { return a + p.sec; }, 0) });
})(window);
