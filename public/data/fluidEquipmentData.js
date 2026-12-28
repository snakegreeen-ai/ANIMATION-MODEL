/**
 * V12 で加えた機器の解説（油圧・空圧系統、位置センサー、TCMの保護装置、溶接点検出器）
 * 圧力や本数は、この種の設備で一般的な代表値・モデル値。特定の実機の値ではない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    function eq(id, areaId, name, enName, shortName, description, specs, cam, opt) {
        const o = opt || {};
        const d = {
            id: id, areaId: areaId, name: name, enName: enName, shortName: shortName, floorContext: o.floor || '1f', description: description,
            specs: specs.map(function (s) { return { label: s[0], value: s[1] }; }),
            cameraPos: cam[0], cameraTarget: cam[1], labelPos: cam[2], insideMill: Boolean(o.inside)
        };
        if (o.actions) d.actions = o.actions;
        return d;
    }
    const onOff = function (key, label, a, b) { return { key: key, label: label, min: 0, max: 1, step: 0.05, presets: [{ name: a, value: 0 }, { name: b, value: 1 }] }; };
    const SHUTTER = onOff('tcmShutterOpen', '全STD 縦型シャッター開閉', '閉止', '全開');
    const FLOW = ['色の見方', '赤＝高圧／黄＝低圧／青＝戻り／水色＝空気'];
    const HIGH = '圧下・ベンディング・ロールシフト';

    const ZRM_ITEMS = [
        eq('zrm_hpu_low', 'hydraulic', '低圧油圧ユニット（地下）', 'Low-pressure Hydraulic Unit', '低圧ユニット',
            'リール、先端支持、コイルカー、パスライン調整など、素早い応答より大きな動きが必要なシリンダーへ油を送ります。圧下に使う高圧側とポンプを分けることで、ほかの機器が動いた時の圧力変動が板厚制御に伝わりにくくなります。',
            [['圧力', '約14 MPa（代表値）'], ['構成', '油タンク・ポンプ3台・蓄圧器3本'], FLOW], [[-8.4, -1.6, -1.2], [-11.6, -3.1, -6.6], [-12.0, -1.9, -6.6]], { floor: 'basement' }),
        eq('zrm_air_unit', 'hydraulic', '空圧源・ワイパー押付けシリンダー', 'Pneumatic Unit & Wiper Cylinders', '空圧装置',
            '圧縮空気をためて水分を取り、圧力を整えてから送ります。ミル前後では、板の表面の圧延油をぬぐうワイパーを空圧シリンダーで軽く押し付けます。',
            [['圧力', '約0.5 MPa（代表値）'], ['ワイパー用シリンダー', '前後各2本'], FLOW], [[4.6, 3.6, 2.6], [2.05, 2.3, 0], [2.05, 2.9, 0]]),
        eq('zrm_position_sensors', 'hydraulic', '位置センサー群（圧下・扉・板端）', 'Position Sensors', '位置センサー',
            '圧下シリンダーの伸びをリニアセンサーで細かく測り、ロールの隙間を決めます。扉の閉じ確認やウェッジの限界位置は近接スイッチ、板の端は光電センサー、リールの回転角はエンコーダーで調べます。',
            [['リニアセンサー', '圧下位置 4本'], ['近接スイッチ', '前扉・ウェッジ'], ['光電センサー', 'ミル前後の板端'], ['エンコーダー', '左右リール']], [[2.7, 4.4, 2.8], [0.94, 3.4, 0.4], [0.94, 3.9, 0.55]])
    ];

    const T = 'pltcm_tcm_area';
    const PLTCM_ITEMS = [
        eq('pltcm_tcm_cobble_guard', T, 'コブルガード（5スタンド）', 'Cobble Guards', 'コブルガード',
            '板が破断したり引っ掛かったりした時に、折れ重なった板（コブル）がロールへ巻き付いたり、上下へ飛び出したりするのを防ぐ案内板です。圧延中はロールのすぐ出側に寄せ、ロール組替の時は当たらない位置まで下げます。',
            [['設置', '各スタンドの出側・上下'], ['先端', 'ロールを傷つけにくい真鍮'], ['駆動', '低圧の油圧シリンダー']], [[57.9, 2.9, 3.0], [56.0, 1.65, 0], [56.2, 2.4, 0.3]],
            { inside: true, actions: [onOff('tcmCobbleGuard', 'ガードの退避', '圧延位置', '退避'), SHUTTER] }),
        eq('pltcm_tcm_roll_clamp', T, 'ロールクランプ（チョック押え）', 'Roll Chock Clamps', 'ロールクランプ',
            'ロールを支えるチョック（軸受箱）を、操作側でハウジングに固定する押え金具です。圧延中にロールが軸方向へ動くのを防ぎます。ロール組替の時は油圧で開き、チョックを引き出せるようにします。',
            [['設置', '各スタンドの操作側'], ['対象', 'ワーク・中間・バックアップロールのチョック'], ['駆動', '低圧の油圧シリンダー']], [[57.4, 3.0, 4.6], [55.5, 1.8, 1.6], [55.5, 3.5, 1.7]],
            { inside: true, actions: [onOff('tcmRollClamp', 'クランプの開閉', '固定', '開放'), SHUTTER] }),
        eq('pltcm_tcm_bur_balance', T, 'BURバランス（上バックアップロール釣合い装置）', 'Top Backup Roll Balance', 'BURバランス',
            '重い上バックアップロールとチョックを油圧シリンダーで持ち上げ、圧下装置とのすき間をなくします。すき間が残ると、板がかみ込む瞬間に衝撃が出て、板厚が乱れます。',
            [['設置', '各スタンド4本（入側・出側 × 操作側・駆動側）'], ['受け方', 'チョックの下面を受け桁で支える'], ['圧力', '低圧系統 約14 MPa（代表値）']], [[58.0, 4.5, 2.6], [55.5, 3.2, 0.4], [55.5, 4.3, 0.6]],
            { inside: true, actions: [onOff('tcmBurBalance', '上BURの持上げ', '解放', '保持'), SHUTTER] }),
        eq('pltcm_tcm_splash_guard', T, 'スプラッシュガード（TCM出側）', 'Exit Splash Guard', 'スプラッシュガード',
            '最終スタンドで使うクーラントのしぶきが、板厚計や巻取機の側へ飛び散るのを防ぐ囲いです。板の上下をゴム板と空気の吹付けで仕切ります。溶接点が通る間だけ、段差に当たらないように上側が開きます。',
            [['設置', '5号スタンドの出側'], ['仕切り', '上下のゴム板＋空気の吹付け'], ['溶接点の通過時', '自動で上昇']], [[74.6, 3.4, 3.6], [71.5, 1.8, 0], [71.5, 3.0, 0]],
            { inside: true, actions: [onOff('tcmSplashGuard', '上側ガードの開閉', '閉', '開'), SHUTTER] }),
        eq('pltcm_hpu_high', T, '高圧油圧ユニット・サーボ弁台', 'High-pressure Hydraulic Unit', '高圧ユニット',
            '圧下（AGC）、ベンディング、ロールシフトへ高圧の油を送ります。地下のポンプから各スタンドのサーボ弁へ送り、ミリ秒単位で油の量を変えて板厚と形状を整えます。蓄圧器は、急な動きで足りなくなる油を補います。',
            [['圧力', '約28 MPa（代表値）'], ['送り先', HIGH], ['構成', 'ポンプ4台・蓄圧器6本・サーボ弁台5面'], FLOW], [[58.6, -1.3, -2.2], [54.8, -3.2, -7.0], [54.4, -1.9, -7.2]], { floor: 'basement' }),
        eq('pltcm_hpu_low', T, '低圧油圧ユニット・電磁弁台', 'Low-pressure Hydraulic Unit', '低圧ユニット',
            'BURバランス、ロールクランプ、コブルガード、ウェッジ、組替台車など、開閉や保持をするシリンダーへ油を送ります。高圧側とポンプもタンクも分けています。',
            [['圧力', '約14 MPa（代表値）'], ['送り先', 'バランス・クランプ・ガード・ウェッジ・出側設備'], ['構成', 'ポンプ3台・電磁弁台6面'], FLOW], [[70.0, -1.3, -2.2], [66.4, -3.2, -7.0], [66.2, -1.9, -7.2]], { floor: 'basement' }),
        eq('pltcm_tcm_air', T, '空圧装置（TCM）', 'Pneumatic System for TCM', '空圧装置',
            '水切りの空気、センサーの窓を曇らせないための空気、軽い力で動く空圧シリンダーへ送ります。',
            [['圧力', '約0.5 MPa（代表値）'], ['構成', '受圧タンク・フィルター・減圧弁・電磁弁'], FLOW], [[51.6, -1.9, -0.6], [48.6, -3.4, -3.7], [48.6, -2.6, -3.7]], { floor: 'basement' }),
        eq('pltcm_tcm_sensors', T, '位置センサー群（TCM）', 'Position Sensors for TCM', '位置センサー',
            'ロールシフトの移動量はリニアセンサー、チョックやガードの位置は近接スイッチ、板の有無は光電センサー、ロールの回転はエンコーダーで調べます。実機では、必要なセンサーがそろうまで次の動作へ進まないように制御します。',
            [['リニアセンサー', 'ロールシフトの移動量'], ['近接スイッチ', 'クランプ・チョックの位置'], ['光電センサー', 'スタンド間の板の有無'], ['圧力センサー', '高圧・低圧の各配管']], [[58.4, 3.4, 3.4], [56.6, 1.9, 0.9], [57.1, 2.5, 0.9]],
            { inside: true, actions: [SHUTTER] }),
        eq('pltcm_wpd', 'pltcm_control_area', 'WPD 溶接点検出器（7か所）', 'Weld Point Detectors', '溶接点検出器',
            '溶接の時に板へあけた小さな穴を、板の上下に置いた投光器と受光器で見つけます。溶接点がレベラー、トリマー、圧延機、シャーへ近づいたことを知らせ、自動の減速や設定の変更を始めるきっかけにします。溶接点が通ると表示灯が赤に変わります。',
            [['設置数', '7か所'], ['検出', '溶接点の穴を通る光（代表構成）'], ['使い道', '自動減速・設定変更・切断位置の決定']], [[50.6, 3.4, 4.0], [47.2, 1.8, 0], [47.2, 2.8, 0.6]])
    ];

    const CGL_ITEMS = [
        eq('cgl_wpd', 'cgl_utility_area', 'WPD 溶接点検出器（5か所）', 'Weld Point Detectors', '溶接点検出器',
            '溶接点の穴を光で見つけ、溶接点が調質圧延機や出側シャーへ近づいたことを知らせます。調質圧延機は、溶接点が近づくと自動で減速し、通る間だけロールを開きます。出側では切断する位置を決めます。',
            [['設置数', '5か所'], ['検出', '溶接点の穴を通る光（代表構成）'], ['使い道', '自動減速・ロールの開放・切断位置の決定']], [[45.2, 3.4, 4.4], [47.4, 1.8, 0], [47.4, 2.8, 0.6]]),
        eq('cgl_hpu_high', 'cgl_utility_area', '高圧油圧ユニット（調質圧延機）', 'High-pressure Hydraulic Unit for SPM', '高圧ユニット',
            '調質圧延機の圧下とベンディングへ高圧の油を送ります。レベラーなどへ送る低圧側の油圧ユニットとは、ポンプもタンクも分けています。',
            [['圧力', '約28 MPa（代表値）'], ['送り先', '圧下・ベンディング'], ['構成', 'ポンプ3台・蓄圧器4本・サーボ弁台'], FLOW], [[62.6, -1.2, -3.4], [58.4, -3.2, -8.4], [58.4, -1.9, -8.6]], { floor: 'basement' }),
        eq('cgl_spm_balance', 'cgl_finishing_area', 'BURバランス（調質圧延機）', 'Top Backup Roll Balance', 'BURバランス',
            '上バックアップロールとチョックを下から支え、圧下装置とのすき間をなくします。溶接点が通る時に、ロールを素早く開く役目もあります。',
            [['構成', '油圧シリンダー4本・受け桁2本'], ['圧力', '低圧系統 約14 MPa（代表値）']], [[57, 3.9, 2.9], [59.5, 2.8, 0.6], [59.5, 3.6, 0.9]]),
        eq('cgl_spm_sensors', 'cgl_finishing_area', '位置センサー群（調質圧延機）', 'Position Sensors for SPM', '位置センサー',
            '圧下シリンダーの伸び、チョックの位置、板の有無、配管の圧力を調べます。',
            [['リニアセンサー', '圧下位置'], ['近接スイッチ', 'チョックの位置'], ['光電センサー', '入側・出側の板の有無']], [[62.2, 3, 3.6], [60.4, 2.2, 1.3], [60.2, 2.9, 1.6]])
    ];

    const HSM_ITEMS = [
        eq('hsm_hpu_low', 'hsm_utility_area', '低圧油圧ユニット・電磁弁台', 'Low-pressure Hydraulic Unit', '低圧ユニット',
            'スタンド間のルーパー、サイドガイド、ロール組替装置などのシリンダーへ油を送ります。圧下に使う高圧側とポンプを分けています。',
            [['圧力', '約14 MPa（代表値）'], ['構成', '粗・仕上に1組ずつ、圧延機ごとに電磁弁台'], FLOW], [[35.0, 4.2, -10.8], [30.0, 1.0, -15.6], [30.0, 2.4, -15.6]]),
        eq('hsm_mill_sensors', 'hsm_utility_area', '位置センサー群（粗・仕上圧延機）', 'Position Sensors for Mills', '位置センサー',
            'ロールシフトとエッジャーの移動量はリニアセンサー、ルーパーの角度と主機の回転はエンコーダー、赤熱した板の通過は光電センサーで調べます。',
            [['リニアセンサー', 'ロールシフト・エッジャー'], ['エンコーダー', 'ルーパー・主機'], ['光電センサー', '板の通過'], ['圧力センサー', '高圧配管']], [[20.6, 2.6, 4.4], [18.4, 1.2, 1.1], [18.4, 2.0, 1.1]])
    ];

    function add(prefix, items) {
        const areas = Z[prefix + 'AREAS'];
        if (!areas || !Z[prefix + 'EQUIPMENT_LIST']) return;
        items.forEach(function (it) {
            const a = areas.filter(function (q) { return q.id === it.areaId; })[0];
            if (!a) return;
            Z.appendDetailEquipment(areas, a, Z[prefix + 'EQUIPMENT_LIST'], Z[prefix + 'EQUIPMENT_MAP'], [it]);
        });
    }
    // ZRM だけは接頭辞のない名前で公開されている
    ZRM_ITEMS.forEach(function (it) {
        const a = Z.EQUIPMENT_AREAS.filter(function (q) { return q.id === it.areaId; })[0];
        if (a) Z.appendDetailEquipment(Z.EQUIPMENT_AREAS, a, Z.EQUIPMENT_LIST, Z.EQUIPMENT_MAP, [it]);
    });
    add('PLTCM_', PLTCM_ITEMS);
    add('CGL_', CGL_ITEMS);
    add('HSM_', HSM_ITEMS);

    Z.V12_EQUIPMENT_IDS = Object.freeze({
        zrm: ZRM_ITEMS.map(function (e) { return e.id; }), pltcm: PLTCM_ITEMS.map(function (e) { return e.id; }),
        cgl: CGL_ITEMS.map(function (e) { return e.id; }), hsm: HSM_ITEMS.map(function (e) { return e.id; })
    });
})(window);
