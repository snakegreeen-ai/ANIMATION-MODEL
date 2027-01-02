/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）設備マスターデータ（全5エリア・48機器）
 * ・3箇所の運転室(入側/トリマー/TCM手前)・各STD個別のロール組替台車5基＆縦型シャッター
 * ・溶接前後の上向きループ・4/2/4地下ルーパー・TR対面検査台＆直交出側WB/クレーン対応
 * ・座標は js/lineLayout.js の PLTCM_LAYOUT に合わせる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_AREAS = [
        { id: 'pltcm_entry_area', name: '1. 入側搬送・上下2ラインPOR・溶接＆入出ループ', color: '#38bdf8' },
        { id: 'pltcm_pickling_area', name: '2. 地下ルーパー(4/2/4)・ブライドル・2F酸洗/トリマー', color: '#10b981' },
        { id: 'pltcm_tcm_area', name: '3. IH・TCM 6Hi(5STD)・縦シャッター/組替台車5基・計測/クーラント', color: '#f59e0b' },
        { id: 'pltcm_delivery_area', name: '4. ロータリーシャー・カローゼルTR・対面検査台/POR・出側クレーン', color: '#a855f7' },
        { id: 'pltcm_control_area', name: '5. 3箇所運転室（入側/トリマー/TCM手前）', color: '#ec4899' }
    ];

    const PLTCM_EQUIPMENT_LIST = [
        // ============================================================
        // 1. 入側搬送・上下2ラインPOR・溶接＆入出ループ
        // ============================================================
        {
            id: 'pltcm_entry_crane',
            areaId: 'pltcm_entry_area',
            name: '入側天井クレーン（電動Cフック／トング）',
            enName: 'Entry Overhead Coil Crane',
            shortName: '入側クレーン',
            description: '入側コイルヤードから母材コイルを吊り上げ、入側ウォーキングビームコンベヤの待機サドルへ搬送・着座させます。',
            specs: [{ label: '定格荷重', value: '45 ton / 自動振れ止め付' }],
            actions: [
                { key: 'entryCraneX', label: 'クレーン走行位置', min: 0, max: 1, step: 0.02 },
                { key: 'entryCraneHoist', label: 'ホイスト巻上高さ', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [-48.5, 8.5, 13.5],
            cameraTarget: [-54, 5.4, 4.8],
            labelPos: [-54.5, 8.4, 4.8]
        },
        {
            id: 'pltcm_entry_wb',
            areaId: 'pltcm_entry_area',
            name: '入側ウォーキングビームコンベヤ（縦横4相矩形ステップ）',
            enName: 'Entry Walking Beam Conveyor',
            shortName: '入側WBコンベヤ',
            description: '①縦上昇（持上げ）→ ②横前進 → ③縦下降（着座）→ ④後退の4動作矩形モーションで、重量コイルをスキッド端までステップ送りします。',
            specs: [{ label: '駆動方式', value: '油圧昇降＋前後進4相矩形モーション' }],
            actions: [
                { key: 'entryWbLift', label: '縦移動（持上げ高さ）', min: 0, max: 1, step: 0.05 },
                { key: 'entryWbAdv', label: '横移動（送りストローク）', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-52.6, 4.6, 11.6],
            cameraTarget: [-50.2, 0.9, 4.8],
            labelPos: [-51.2, 2.6, 4.8]
        },
        {
            id: 'pltcm_band_cutter',
            areaId: 'pltcm_entry_area',
            name: '自動バンドカッター装置（入側コンベヤ上）',
            enName: 'Automatic Coil Band Cutter',
            shortName: 'バンドカッター',
            description: '入側ウォーキングビームコンベヤ上でコイル外周の結束鋼帯（フープバンド）を自動検知・切断し、切屑シュートへ回収します。',
            specs: [{ label: '切断方式', value: '油圧クランプ＋ロータリーシヤーカッター' }],
            actions: [
                { key: 'bandCutterAct', label: 'カッターヘッド下降・切断', min: 0, max: 1, step: 0.05, presets: [{ name: '待機', value: 0 }, { name: '切断実行', value: 1 }] }
            ],
            cameraPos: [-52.2, 4.2, 9.6],
            cameraTarget: [-48.8, 2.2, 4.8],
            labelPos: [-48.83, 4.2, 4.8]
        },
        {
            id: 'pltcm_skid_transfer',
            areaId: 'pltcm_entry_area',
            name: '入側トランスファーカー（浅ピット横行・跳上げレール橋）',
            enName: 'Entry Coil Skid & Transfer Car',
            shortName: 'スキッド/トランスファーカー',
            description: 'ウォーキングビームの終端でコイルを受け取り、浅いピット内のレールを走って#1・#2リールの前まで横行します。コイルカーの支柱が通るときは、交差部のレール橋を跳ね上げて道を空けます。',
            specs: [{ label: '搬送経路', value: 'WB終端(X=-46.5m) → #1前(X=-43.5m) / #2前(X=-37.5m)、Z=+4.8m' }],
            actions: [
                { key: 'transferCarPos', label: 'トランスファーカー横行位置', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [-48.4, 4.6, 10.8],
            cameraTarget: [-43.4, 0.4, 4.6],
            labelPos: [-45.4, 1.4, 4.8]
        },
        {
            id: 'pltcm_entry_cars',
            areaId: 'pltcm_entry_area',
            name: '#1/#2 昇降式入側コイルカー（次コイル待機）',
            enName: 'Dual Elevating Entry Coil Cars',
            shortName: '#1/#2入側コイルカー',
            description: '上段#1POR用・下段#2POR用の2台独立台車。深いピット内のレールを走り、多段伸縮の4本ガイドポストと中央シリンダーでVサドルを昇降します。横行台車から離れて前進し、手前の高さ用PHOTO CELLで一時停止します。コイルを上げて頂点で光をさえぎり、外径を測ってコイル芯をリール芯へ合わせてから、操作側からマンドレルへ装入します。',
            specs: [{ label: '昇降対応', value: '上段用(芯高2.61m) / 下段用(芯高0.36m)' }],
            actions: [
                { key: 'car1Pos', label: '#1カー挿入進退', min: 0, max: 1, step: 0.02 },
                { key: 'car1Lift', label: '#1カー油圧昇降高さ', min: 0, max: 1, step: 0.02 },
                { key: 'car2Pos', label: '#2カー挿入進退', min: 0, max: 1, step: 0.02 },
                { key: 'car2Lift', label: '#2カー油圧昇降高さ', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [-48.2, 4.8, 10.2],
            cameraTarget: [-41.8, 1.2, 2.2],
            labelPos: [-43.5, 2.4, 3.2]
        },
        {
            id: 'pltcm_por1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 ペイオフリール（手前オフセット・口出しピラー/ピンチ付）',
            enName: 'Upper #1 Pay-Off Reel (Offset Upstream)',
            shortName: '上段 #1 POR',
            description: '下段#2 PORよりずっと上流側（手前）の2F相当へ配置します。上段と下段のシャーは縦に並ぶため、上段はプロセッサーを出てからシャーまでの距離が長くなります。コイルの上端はパスラインの少し下にあり、板は口出しテーブル（ピラー）に乗って右斜め上へ進みます。挿入後、微速回転で先端位置決め→口出しピラー進入→ピンチロール送板を行います。',
            specs: [
                { label: '配置', value: '上段架台上 (X=-43.5m, 芯高2.61m) 上流側オフセット' },
                { label: '機構', value: '4分割拡縮マンドレル・旋回式先端支持・押えロール・口出し装置・ピンチロール' }
            ],
            actions: [
                { key: 'por1Peeler', label: '#1 口出しピラー進入', min: 0, max: 1, step: 0.05 },
                { key: 'por1Pinch', label: '#1 ピンチロール圧着', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-47.4, 5.4, 6.4],
            cameraTarget: [-43.2, 3.4, -0.2],
            labelPos: [-43.5, 5, 0]
        },
        {
            id: 'pltcm_proc1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 プロセッサー（ベンディング＆5本レベラー露出型）',
            enName: 'Upper #1 Entry Processor',
            shortName: '上段 #1 プロセッサー',
            description: 'オープンフレーム内にピローブロック支持の大径デフ・ベンディング・5本千鳥レベラーロールを備え、先端反りを矯正します。この先はテーブルロールで板を支え、下段の真上にあるシャーまで長く送ります。',
            specs: [{ label: '構成', value: 'ベンディング＋5本レベラー＋入出側ピンチロール' }],
            cameraPos: [-41.7, 5.9, 6.6],
            cameraTarget: [-39.5, 3.7, 0],
            labelPos: [-39.5, 5.4, 0]
        },
        {
            id: 'pltcm_shear1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 ギロチンシャー（クロップせん断）',
            enName: 'Upper #1 Guillotine Crop Shear',
            shortName: '上段 #1 ギロチンシャー',
            description: '傾いた上刃を油圧シリンダーで下ろして、板の先端と尾端を切り落とします。下段のシャーと同じ位置に縦に並び、1つのフレームに収まっています。切る時は落とし板が開き、切れ端はガイドを滑って、下のベルトコンベヤへ落ちます。',
            specs: [{ label: '形式', value: '油圧直動式ギロチンシャー（上下2段の一体フレーム）' }, { label: '切断', value: '先端・尾端とも2カット（モデル値）' }],
            actions: [
                { key: 'shear1Cut', label: '#1ギロチン上刃下降', min: 0, max: 1, step: 0.05, presets: [{ name: '上死点', value: 0 }, { name: 'せん断', value: 1 }] }
            ],
            cameraPos: [-30.5, 5.4, 5.6],
            cameraTarget: [-32.9, 3.3, 0],
            labelPos: [-32.9, 5.3, 0]
        },
        {
            id: 'pltcm_por2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 ペイオフリール（先端位置決め/ピラー/ピンチ付）',
            enName: 'Lower #2 Pay-Off Reel',
            shortName: '下段 #2 POR',
            description: '下段1Fラインに配置された第2ペイオフリール。コイルの上端はパスラインの少し下にあり、板は口出しテーブル（ピラー）に乗って右斜め上へ進みます。先端回転位置決め→口出しピラー進入→ピンチロール送板を行います。',
            specs: [{ label: '配置', value: '下段1F側 (X=-37.5m, 芯高0.36m)' }],
            actions: [
                { key: 'por2Peeler', label: '#2 口出しピラー進入', min: 0, max: 1, step: 0.05 },
                { key: 'por2Pinch', label: '#2 ピンチロール圧着', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-41.1, 2.5, 5.6],
            cameraTarget: [-37.5, 1.1, 0],
            labelPos: [-37.5, 2.4, 0.4]
        },
        {
            id: 'pltcm_proc2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 プロセッサー（ベンディング＆5本レベラー露出型）',
            enName: 'Lower #2 Entry Processor',
            shortName: '下段 #2 プロセッサー',
            description: '下段ラインのコイル先端反り矯正および連続ガイドを担当する露出多ロール式プロセッサーです。',
            specs: [{ label: '構成', value: 'オープンサイド5本レベラー＋ピンチロール' }],
            cameraPos: [-32, 2.5, 6.4],
            cameraTarget: [-34.5, 1.4, 0],
            labelPos: [-34.5, 2.4, 0.4]
        },
        {
            id: 'pltcm_shear2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 ギロチンシャー（クロップせん断）',
            enName: 'Lower #2 Guillotine Crop Shear',
            shortName: '下段 #2 ギロチンシャー',
            description: '下段#2ライン用のギロチンシャーです。上段のシャーの真下にあります。切れ端は、すぐ下を通るベルトコンベヤへ落ちます。',
            specs: [{ label: '形式', value: '傾斜上刃ギロチンシャー（左右のシリンダーで下ろす）' }, { label: '切断', value: '先端・尾端とも2カット（モデル値）' }],
            actions: [
                { key: 'shear2Cut', label: '#2ギロチン上刃下降', min: 0, max: 1, step: 0.05, presets: [{ name: '上死点', value: 0 }, { name: 'せん断', value: 1 }] }
            ],
            cameraPos: [-30.4, 3, 5],
            cameraTarget: [-32.9, 1.4, 0],
            labelPos: [-32.9, 2.1, 1.1]
        },
        {
            id: 'pltcm_entry_scrap',
            areaId: 'pltcm_entry_area',
            name: '入側スクラップコンベヤ＆バケット（切れ端の搬出）',
            enName: 'Entry Crop Scrap Conveyor & Bucket',
            shortName: '入側スクラップコンベヤ',
            description: 'シャーで切り落とした板の切れ端を、ラインの外へ運び出します。上段の切れ端は、シャーの下のガイドを滑って駆動側へ流れ、下段の板をよけて落ちます。下段の切れ端は、真下へ落ちます。どちらも同じベルトコンベヤに載り、駆動側のスクラップバケットへ入ります。',
            specs: [
                { label: '流れ', value: 'シャー → ガイド → ベルトコンベヤ → バケット' },
                { label: '速さ', value: '約60 m/min（モデル値）' },
                { label: '行き先', value: '鉄スクラップとして再利用' }
            ],
            cameraPos: [-27.6, 4.0, -7.6],
            cameraTarget: [-32.6, 1.2, -2.8],
            labelPos: [-32.7, 1.9, -5.6]
        },
        {
            id: 'pltcm_entry_pc',
            areaId: 'pltcm_entry_area',
            name: 'PHOTO CELL（先端・尾端検出センサー）',
            enName: 'Entry Photo Cells (Strip Head/Tail Detection)',
            shortName: 'PHOTO CELL',
            description: '板の先端と尾端がどこまで来たかを見つける光電センサーです。上の投光器から出した光を、板の下の受光器で受けます。板が光をさえぎると「板あり」になります。プロセッサーの前と後、シャーを出た所、DEFロール（合流ロール）の手前、溶接機の手前にあります。先端がDEFロール手前のセンサーに届くと、そこで止めて順番を待ちます。表示灯は、橙が「板あり」、緑が「板なし」です。',
            specs: [
                { label: '方式', value: '透過形（上：投光器／下：受光器）' },
                { label: '台数', value: '9か所（上段4・下段4・溶接機の手前1）' },
                { label: '使い道', value: '先端の停止位置・尾端の減速と切断の合図・板の有無の確認' }
            ],
            cameraPos: [-31.5, 5.0, 6.0],
            cameraTarget: [-35.0, 2.5, 0.5],
            labelPos: [-31.0, 2.6, 1.0]
        },
        {
            id: 'pltcm_welder',
            areaId: 'pltcm_entry_area',
            name: 'レーザー溶接機＆溶接前後の上向きループ',
            enName: 'Strip Welder with Overhead Entry/Exit Loops',
            shortName: 'レーザー溶接機',
            description: '前のコイルの尾端と次のコイルの先端を突き合わせ、レーザーの光で溶かしてつなぎます。溶接ヘッドが板の幅方向へ動く間、溶けた金属の火花と蒸気が出ます。溶接機の前後では、押上げロールで板を少し持ち上げて向きを決め、上向きにたるませて位置を合わせやすくしています。',
            specs: [
                { label: '前後構成', value: '入側上方ループ ＋ C形フレーム溶接機 ＋ 出側上方ループ' },
                { label: '接合能力', value: '異板幅(960⇔1300mm)・異板厚(2.4⇔3.0mm)接合' }
            ],
            actions: [
                { key: 'welderActive', label: '溶接点灯試験', min: 0, max: 1, step: 0.1, presets: [{ name: '待機', value: 0 }, { name: '溶接ON', value: 1 }] },
                { key: 'weldLoopIn', label: '溶接前 入側上方ループ高さ', min: 0, max: 1, step: 0.05 },
                { key: 'weldLoopOut', label: '溶接前 出側上方ループ高さ', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-21.4, 4.1, 8.6],
            cameraTarget: [-26, 1.6, 0],
            labelPos: [-26, 3.7, 0]
        },

        // ============================================================
        // 2. 地下ルーパー(4/2/4)・ブライドル・2F酸洗/トリマー
        // ============================================================
        {
            id: 'pltcm_bridle1',
            areaId: 'pltcm_pickling_area',
            name: '#1 ブライドルロール（溶接機出側ループ後）',
            enName: '#1 Bridle Roll Unit (Welder Exit)',
            shortName: '#1 ブライドル',
            description: '溶接機出側ループの後方に置く4本ロールのブライドルです。板は内側の上のロール、外側の下のロール、反対側の下、上の順に巻き付き、摩擦でつかまれます。これで入側の張力を切り離します。外側の小さなスナバーロールは、ラインが止まると板をロールへ押さえて滑りと戻りを防ぎ、運転中は離れます。',
            specs: [{ label: '構成', value: '4本ロール（φ520 mm・全数駆動）' }, { label: 'スナバーロール', value: '停止中は押さえる／運転中は開放' }, { label: '配置', value: '溶接機出側ループ後方' }],
            cameraPos: [-18, 4.2, 6],
            cameraTarget: [-20.9, 1.7, 0],
            labelPos: [-20.9, 3.4, 0]
        },
        {
            id: 'pltcm_looper_entry',
            areaId: 'pltcm_pickling_area',
            name: '入側横ルーパー（B1F地下・4ストランド完全連続）',
            enName: 'Entry Horizontal Looper (4-Strand Underground)',
            shortName: '入側横ルーパー(4層)',
            description: '入側が溶接のために止まっている間も酸洗を続けられるように、帯鋼をためる装置です。台車が水平に長く走り、4本の帯鋼を伸び縮みさせます。帯鋼が長くたるまないように、途中のスイングアームが台車の通過に合わせて開き、通り過ぎると閉じてロールで帯鋼を支えます。',
            specs: [{ label: '構造', value: '地下ピット内・4ストランド連続' }, { label: '台車が走る範囲', value: '約25 m（モデル値。実機は100 m以上もある）' }, { label: '帯鋼の支え', value: 'スイングアーム（台車が通る時だけ開く）' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperEntryPos', label: '入側キャリッジ貯蔵位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [-8, -1, 7.4],
            cameraTarget: [-14.6, -2.3, 0],
            labelPos: [-14.7, -0.4, 0]
        },
        {
            id: 'pltcm_bridle2',
            areaId: 'pltcm_pickling_area',
            name: '#2 ブライドルロール（2F テンションレベラー入側）',
            enName: '#2 Bridle Roll Unit (TL Entry)',
            shortName: '#2 ブライドル',
            description: '地下ルーパーから2Fデッキへ上がった帯鋼を4本のロールに巻き付け、テンションレベラーの入側張力を作ります。下のロールは、デッキの開口に吊っています。外側の小さなスナバーロールは、ラインが止まると板をロールへ押さえて滑りと戻りを防ぎ、運転中は離れます。',
            specs: [{ label: '構成', value: '4本ロール（φ520 mm・全数駆動）' }, { label: 'スナバーロール', value: '停止中は押さえる／運転中は開放' }, { label: '配置', value: '2F高架デッキ (Y=4.55m)' }],
            cameraPos: [-12.28, 6.6, 5.6],
            cameraTarget: [-9.68, 4.6, 0],
            labelPos: [-9.68, 5.9, 0]
        },
        {
            id: 'pltcm_tension_leveler',
            areaId: 'pltcm_pickling_area',
            name: 'テンションレベラー（2F・スケールブレーカー）',
            enName: 'Tension Leveler / Scale Breaker (2F)',
            shortName: 'テンションレベラー',
            description: '小径ロールの間で帯鋼を曲げながら引っ張り、平らにして、表面のスケール（酸化膜）に細かいひびを入れます。ひびが入ると酸が染み込みやすくなります。板厚の違うコイルに替わる時は、ロールのかみ合い量（インターメッシュ）を変えます。',
            specs: [{ label: 'ロール構成', value: '小径ワークロール＋バックアップロール' }, { label: 'かみ合い量', value: '0〜34 mm（モデル値）' }, { label: '変更する時', value: '溶接点が通る時' }],
            actions: [
                { key: 'levelerMesh', label: 'かみ合い量（インターメッシュ）', min: 0, max: 1, step: 0.05, presets: [{ name: '開放', value: 0 }, { name: '中間', value: 0.5 }, { name: '最大', value: 1 }] }
            ],
            cameraPos: [-9.76, 6.6, 5.2],
            cameraTarget: [-7.76, 4.6, 0],
            labelPos: [-7.76, 6.3, 0]
        },
        {
            id: 'pltcm_bridle3',
            areaId: 'pltcm_pickling_area',
            name: '#3 ブライドルロール（2F テンションレベラー出側）',
            enName: '#3 Bridle Roll Unit (TL Exit)',
            shortName: '#3 ブライドル',
            description: 'テンションレベラー出側の高い張力を4本のロールで切り離し、酸洗槽へ安定して送ります。外側の小さなスナバーロールは、ラインが止まると板をロールへ押さえて滑りと戻りを防ぎ、運転中は離れます。',
            specs: [{ label: '構成', value: '4本ロール（φ520 mm・全数駆動）' }, { label: 'スナバーロール', value: '停止中は押さえる／運転中は開放' }, { label: '配置', value: '2F高架デッキ (Y=4.55m)' }],
            cameraPos: [-3.44, 6.6, 5.6],
            cameraTarget: [-5.84, 4.6, 0],
            labelPos: [-5.84, 5.9, 0]
        },
        {
            id: 'pltcm_pickling',
            areaId: 'pltcm_pickling_area',
            name: '酸洗タンク群＆熱風ドライヤー（2F高架）',
            enName: 'Pickling Tanks (#1-#3), Rinse & Dryer (2F)',
            shortName: '酸洗タンク・ドライヤー',
            description: '2F高架上の#1〜#3塩酸槽・リンスタンク・絞りロール・配管バルブ・熱風ドライヤー。帯鋼は全槽を連続で通り抜け、表面の酸化スケールを塩酸で除去します。',
            specs: [{ label: '槽構成', value: '2Fデッキ配置 / 塩酸槽3基(各約5.9m)＋水洗＋熱風ドライヤー' }],
            cameraPos: [-7.4, 9.4, 12.4],
            cameraTarget: [4.6, 4.2, 0],
            labelPos: [4.75, 6, 0]
        },
        {
            id: 'pltcm_pickling_fume',
            areaId: 'pltcm_pickling_area',
            name: '酸洗・ドライヤー上部 蒸気＆酸洗ヒュームファン',
            enName: 'Pickling Vapor & Fume Exhaust Fan',
            shortName: '酸洗ヒュームファン',
            description: '酸洗槽〜出側熱風ドライヤー上部に立ち昇る蒸気／酸ミストを排気フード・FRPダクト経由で吸引排気します。',
            specs: [{ label: '排気系', value: 'FRPフード＋耐酸ダクト＋遠心ヒュームファン' }],
            cameraPos: [15, 10.2, 8.4],
            cameraTarget: [7.6, 6.8, -1],
            labelPos: [8, 8.8, -1]
        },
        {
            id: 'pltcm_bridle4',
            areaId: 'pltcm_pickling_area',
            name: '#4 ブライドルロール（2F 酸洗タンク出側）',
            enName: '#4 Bridle Roll Unit (Pickling Exit)',
            shortName: '#4 ブライドル',
            description: '酸洗ドライヤー出側で帯鋼を2本のロールへS字に巻き付けて引き取り、地下の中間ルーパーへ送り込みます。外側の小さなスナバーロールは、ラインが止まると板をロールへ押さえて滑りと戻りを防ぎ、運転中は離れます。',
            specs: [{ label: '構成', value: '2本ロール（φ520 mm・全数駆動）' }, { label: 'スナバーロール', value: '停止中は押さえる／運転中は開放' }, { label: '配置', value: '2F高架デッキ終端 (Y=4.55m)' }],
            cameraPos: [24.05, 6.6, 5.6],
            cameraTarget: [21.15, 4.6, 0],
            labelPos: [21.15, 5.9, 0]
        },
        {
            id: 'pltcm_looper_mid',
            areaId: 'pltcm_pickling_area',
            name: '中間横ルーパー（B1F地下・2ストランド完全連続）',
            enName: 'Center Horizontal Looper (2-Strand Underground)',
            shortName: '中間横ルーパー(2層)',
            description: '酸洗とトリマーの速度差を吸収します。トリマーが幅替えのために止まっている間、酸洗から出てくる帯鋼をためます。台車の通過に合わせてスイングアームが開閉し、帯鋼を支えます。',
            specs: [{ label: '構造', value: '地下ピット内・2ストランド連続' }, { label: '帯鋼の支え', value: 'スイングアーム（台車が通る時だけ開く）' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperMidPos', label: '中間ルーパー位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [31.4, 0.2, 8],
            cameraTarget: [25, -1.9, 0],
            labelPos: [25.2, -0.5, 0]
        },
        {
            id: 'pltcm_notcher',
            areaId: 'pltcm_pickling_area',
            name: 'ノッチャー（2F・C型油圧幅段差切欠装置）',
            enName: 'Hydraulic Edge Notcher (2F)',
            shortName: 'ノッチャー',
            description: '左右C型プレスフレーム・幅調整ボールねじスライド・上下パンチダイスにより溶接点前後の幅段差を切り欠きます。',
            specs: [{ label: '構造', value: 'C型プレスパンチ＋幅スライド機構' }],
            cameraPos: [27.2, 6.5, 4.8],
            cameraTarget: [29.2, 4.6, 0],
            labelPos: [29.2, 6.2, 0]
        },
        {
            id: 'pltcm_trimmer',
            areaId: 'pltcm_pickling_area',
            name: 'サイドトリマー＆スクラップチョッパー（2F）',
            enName: 'Side Trimmer & Scrap Chopper (2F)',
            shortName: 'サイドトリマー',
            description: '回転する丸刃で帯鋼の両端（耳）を切り落とし、幅をそろえます。切った耳は下のチョッパーで細かくします。幅の違うコイルに替わる時は、溶接点をトリマーの位置で止め、刃を開いてから左右のヘッドを動かして幅を変えます。',
            specs: [{ label: '構成', value: '左右の丸刃＋スクラップチョッパー' }, { label: '幅替え', value: '溶接点で停止して左右のヘッドを移動' }],
            actions: [
                { key: 'trimmerWidthMm', label: 'トリマー幅（mm）', min: 960, max: 1240, step: 10, presets: [{ name: '960', value: 960 }, { name: '1100', value: 1100 }, { name: '1240', value: 1240 }] }
            ],
            cameraPos: [33.2, 6.5, 4.8],
            cameraTarget: [31, 4.6, 0],
            labelPos: [31, 6.2, 0]
        },
        {
            id: 'pltcm_bridle5',
            areaId: 'pltcm_pickling_area',
            name: '#5 ブライドルロール（2F トリマー出側）',
            enName: '#5 Bridle Roll Unit (Trimmer Exit)',
            shortName: '#5 ブライドル',
            description: 'サイドトリマーの出側で帯鋼を2本のロールへS字に巻き付けて引き抜き、地下の出側ルーパーへ送り込みます。外側の小さなスナバーロールは、ラインが止まると板をロールへ押さえて滑りと戻りを防ぎ、運転中は離れます。ノッチャーとトリマーの板は、パスラインの高さのまま水平に通ります。',
            specs: [{ label: '構成', value: '2本ロール（φ520 mm・全数駆動）' }, { label: 'スナバーロール', value: '停止中は押さえる／運転中は開放' }, { label: '配置', value: '2Fトリマーデッキ出側 (Y=4.55m)' }],
            cameraPos: [36, 6.6, 5.6],
            cameraTarget: [33.2, 4.6, 0],
            labelPos: [33.2, 5.9, 0]
        },
        {
            id: 'pltcm_looper_pre_tcm',
            areaId: 'pltcm_pickling_area',
            name: '出側横ルーパー（TCM前・B1F地下・4ストランド完全連続）',
            enName: 'Delivery / Pre-TCM Horizontal Looper (4-Strand Underground)',
            shortName: '出側横ルーパー(4層)',
            description: 'トリマーが止まっている間も圧延を続けられるように、圧延機の手前で帯鋼をためます。台車の通過に合わせてスイングアームが開閉し、4本の帯鋼を支えます。',
            specs: [{ label: '構造', value: '地下ピット内・4ストランド連続' }, { label: '帯鋼の支え', value: 'スイングアーム（台車が通る時だけ開く）' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperPreTcmPos', label: '出側キャリッジ位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [45.4, 0.4, 8.6],
            cameraTarget: [38.6, -2.1, 0],
            labelPos: [38.7, -0.4, 0]
        },

        // ============================================================
        // 3. IH・TCM 6Hi(5STD)・縦シャッター/組替台車5基・計測・クーラント
        // ============================================================
        {
            id: 'pltcm_ih',
            areaId: 'pltcm_tcm_area',
            name: 'IH 誘導加熱装置（高周波水冷コイル式）',
            enName: 'Induction Heater (IH)',
            shortName: 'IH誘導加熱',
            description: '水冷銅管コイルを断熱枠で囲んだ構造で、、TCM直前で鋼板を非接触急速予熱します。',
            specs: [{ label: '構成', value: '水冷銅巻線コイル＋高周波整合盤＋配管' }],
            cameraPos: [40.05, 3.6, 5.6],
            cameraTarget: [42.85, 1.4, -0.2],
            labelPos: [42.85, 2.6, 0]
        },
        {
            id: 'pltcm_bridle6',
            areaId: 'pltcm_tcm_area',
            name: '#6 ブライドルロール（TCM入側）',
            enName: '#6 Bridle Roll Unit (TCM Entry)',
            shortName: '#6 ブライドル',
            description: '1STDの入側で帯鋼を4本のロールに巻き付け、圧延に必要な高い張力を作ります。外側の小さなスナバーロールは、ラインが止まると板をロールへ押さえて滑りと戻りを防ぎ、運転中は離れます。',
            specs: [{ label: '構成', value: '4本ロール（φ520 mm・全数駆動）' }, { label: 'スナバーロール', value: '停止中は押さえる／運転中は開放' }, { label: '配置', value: '1F TCM入側' }],
            cameraPos: [46.6, 3.8, 6],
            cameraTarget: [44.8, 1.6, 0],
            labelPos: [44.8, 3.1, 0]
        },
        {
            id: 'pltcm_mill_pinch',
            areaId: 'pltcm_tcm_area',
            name: 'ミル入側 シャーピンチロール',
            enName: 'Mill Entry Shear Pinch Roll',
            shortName: 'ミル入側ピンチロール',
            description: 'ミル入側ギロチンシャーの手前で帯鋼を上下から挟むロールです。切断する時に帯鋼が戻らないように押さえ、切断後の先端を圧延機へ送り込みます。ロール組替でミルを開く間も、帯鋼を挟んで位置を保ちます。連続運転中は上ロールを開いています。',
            specs: [{ label: '構成', value: '上下1対（φ260mm）・上ロール油圧昇降・下ロール電動機駆動' }, { label: '配置', value: '#6ブライドルとミル入側ギロチンシャーの間' }],
            actions: [
                { key: 'millPinchClose', label: '上ロールの下降（挟み込み）', min: 0, max: 1, step: 0.05, presets: [{ name: '開', value: 0 }, { name: '挟む', value: 1 }] }
            ],
            cameraPos: [44.6, 3.2, 4.8],
            cameraTarget: [46.1, 1.6, 0],
            labelPos: [46.1, 2.7, 0]
        },
        {
            id: 'pltcm_mill_shear',
            areaId: 'pltcm_tcm_area',
            name: 'ミル入側 ギロチンシャー',
            enName: 'Mill Entry Guillotine Shear',
            shortName: 'ミル入側ギロチンシャー',
            description: '1STDの入口に置く油圧式のギロチンシャーです。板切れの復旧や通板のやり直しの時に、傷んだ端を切り落として先端をまっすぐに整えます。連続運転中は上刃を上げて待機します。ピンチロールが帯鋼を挟んでいない間は、刃が下りないようにしています。',
            specs: [{ label: '形式', value: '油圧直動式・傾斜上刃' }, { label: 'インターロック', value: '手前のピンチロールが閉じている時だけ切断できる' }, { label: '切れ端', value: 'シュートから受け箱へ落とす' }],
            actions: [
                { key: 'millShearCut', label: '上刃の下降（ピンチロール連動）', min: 0, max: 1, step: 0.05, presets: [{ name: '上死点', value: 0 }, { name: 'せん断', value: 1 }] }
            ],
            cameraPos: [48.7, 3.8, 5.4],
            cameraTarget: [46.95, 1.7, 0],
            labelPos: [46.95, 3.6, 0]
        },
        {
            id: 'pltcm_tcm',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 6Hi 5スタンド連続冷間圧延機（縦型シャッター・内部透過）',
            enName: '6-Hi 5-Stand Tandem Cold Mill with Vertical Shutters',
            shortName: 'TCM 6Hi 5STD',
            description: '1STD〜5STD各スタンド操作側前面に縦型昇降シャッターを備え、通常時は閉じて飛散防止、「ハウジング透過」ONまたはロール組替時にシャッター開放・内部6Hi（WR/IMR/BUR・ベンダー・IMR/WRシフト・下側油圧圧下・上側ウェッジ/ロッカー）を確認できます。',
            specs: [
                { label: 'スタンド構成', value: '6Hi × 5スタンド（中心間隔4.5m）＋各STD縦型昇降シャッター' },
                { label: 'ロール径', value: 'WR φ425 / IMR φ490 / BUR φ1250 mm（公開仕様例を参考）' },
                { label: '内部機構', value: 'WR/IMRベンダー・IMR/WRシフト・下側油圧圧下・上側ウェッジ/ロッカー' }
            ],
            insideMill: true,
            actions: [
                { key: 'tcmShutterOpen', label: '全STD 縦型シャッター開閉', min: 0, max: 1, step: 0.05, presets: [{ name: '閉止', value: 0 }, { name: '全開', value: 1 }] },
                { key: 'tcmHydRollGap', label: '下側油圧圧下リフト', min: 0, max: 1, step: 0.05 },
                { key: 'tcmImrShift', label: 'IMR 軸方向シフト量', min: -1, max: 1, step: 0.05 },
                { key: 'tcmWrShift', label: 'WR 軸方向シフト量', min: -1, max: 1, step: 0.05 },
                { key: 'tcmBender', label: 'WR/IMR ベンダー加圧', min: -1, max: 1, step: 0.05 },
                { key: 'tcmPasslineWedge', label: '上側ウェッジ＆ロッカー調整', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [53, 5, 12.4],
            cameraTarget: [59, 2.2, 0],
            labelPos: [60, 6.9, 2.9]
        },
        {
            id: 'pltcm_tcm_wedge',
            areaId: 'pltcm_tcm_area',
            name: 'パスライン調整装置（上部ウェッジ＆ロッカープレート）',
            enName: 'Pass Line Adjusting Wedge & Rocker Plate (Top of Mill)',
            shortName: 'パスラインウェッジ',
            description: '各スタンドの最上部にあり、ロールの摩耗や研削で変わる径の差を埋めて、パスラインの高さを一定に保ちます。上から順に、ハウジングに固定した受け座、段付きウェッジ（黄）、ロッカープレート（橙）、上バックアップロールのチョックが重なります。シリンダーでウェッジを水平に動かして厚みの違う段を選び、すぐ下のロッカープレートが緩い円弧の面で揺動して、荷重を均等にチョックへ伝えます。',
            specs: [
                { label: '設置', value: '5スタンドのハウジング窓の上端' },
                { label: '重なる順（上から）', value: '受け座 → 段付きウェッジ → ロッカープレート → 上BURチョック' },
                { label: '駆動', value: '油圧シリンダー2本＋位置検出器（代表構成）' }
            ],
            insideMill: true,
            actions: [
                { key: 'tcmPasslineWedge', label: 'ウェッジの移動', min: 0, max: 1, step: 0.05, presets: [{ name: '薄い段', value: 0 }, { name: '中間', value: 0.4 }, { name: '厚い段', value: 1 }] },
                { key: 'tcmShutterOpen', label: '全STD 縦型シャッター開閉', min: 0, max: 1, step: 0.05, presets: [{ name: '閉止', value: 0 }, { name: '全開', value: 1 }] }
            ],
            cameraPos: [57.1, 3.75, 5.6],
            cameraTarget: [55.6, 3.75, 1.2],
            labelPos: [55.4, 4.5, 1.9]
        },
        {
            id: 'pltcm_tcm_drives',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 主機駆動装置群（電動機・ピニオン・スピンドル）',
            enName: 'TCM Main Drive Motors & Spindles',
            shortName: 'TCM駆動装置群',
            description: '1STD〜5STD各スタンドを駆動側（Z<0）から駆動する主電動機・ピニオンスタンド・自在継手スピンドルです。スピンドルは上下に開いて2本のワークロールへ動力を渡します。',
            specs: [{ label: '総合出力', value: '合計 28,000 kW クラス' }],
            cameraPos: [71.8, 6.2, -9.2],
            cameraTarget: [61, 1.4, -5.8],
            labelPos: [62.2, 3, -6.4]
        },
        {
            id: 'pltcm_tcm_roll_changer',
            areaId: 'pltcm_tcm_area',
            name: '各STD個別 ロール組替台車×5基（4段レール＋プッシュプラー）',
            enName: 'Per-Stand Long-Stroke Roll Changing Cars (5 Units) & Push-Pullers',
            shortName: '各STD組替台車(5基)',
            description: '各スタンドの操作側に1基ずつ置いた組替台車です。本体の車輪は、床より低いピットの中のレールを走ります。台車には4段のレールがあり、上下のIMRとWRが1段ずつ、軸受箱（チョック）ごと載ります。床の高さのレールを車輪で走る小さな台車「プッシュプラー」が、チョックのピンにフックを掛けて古いロールを引き戻します。次に、プッシュプラーより低い位置にある台を横へずらし（サイドシフト）、新しいロールを芯に合わせて押し込みます。シャッターが全開でないと、プッシュプラーは防音カバーの手前で止まります。',
            specs: [{ label: '台車配置', value: '1STD〜5STD 個別専用（台車前進4.05m＋プッシュプラー5.25m）' }, { label: 'ロール置き場', value: '4段レール × 2組（旧ロール用・新ロール用）' }, { label: 'プッシュプラー', value: '車輪駆動・フック8本（1チョックに2本）' }],
            actions: [
                { key: 'tcmShutterOpen', label: '縦シャッター開度', min: 0, max: 1, step: 0.05 },
                { key: 'rollChangerStroke', label: '全STD組替台車ストローク', min: 0, max: 1, step: 0.02 },
                { key: 'pushPullerExt', label: 'プッシュプラー押出/引抜', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [54.2, 5.2, 16.4],
            cameraTarget: [60, 1.3, 8.4],
            labelPos: [60, 3.2, 9.3]
        },
        {
            id: 'pltcm_tcm_floor_plate',
            areaId: 'pltcm_tcm_area',
            name: 'ミル前フロアプレート（昇降する通行用の床板）×5',
            enName: 'Retractable Mill-Front Floor Plates (5 Units)',
            shortName: 'フロアプレート',
            description: 'ミルの前を人が歩くための、上げ下げできる床板です。組替台車のプッシュプラーを床の高さで走らせるため、本体の車輪は床より低いピットの中を走ります。圧延中はこの床板が上がってピットをふさぎ、床と平らな通路になります。ロール組替の時は、台車が前進する前にピットの底まで下がって道を空け、台車が後退し終わると再び上がります。',
            specs: [{ label: '枚数', value: '各スタンドに1枚（幅2.0m × 奥行4.0m。モデル値）' }, { label: '昇降量', value: '約0.49m（モデル値）' }, { label: '動く順番', value: '台車の前進前に下降／後退後に上昇' }, { label: 'インターロック', value: '台車が前に出ている間は上がらない' }],
            actions: [{ key: 'tcmFloorPlate', label: 'フロアプレート', min: 0, max: 1, step: 0.05, presets: [{ name: '上（通行できる）', value: 0 }, { name: '下（台車が通れる）', value: 1 }] }],
            cameraPos: [46.9, 2.9, 6.3],
            cameraTarget: [53.6, -0.1, 4.8],
            labelPos: [60, 0.7, 4.9]
        },
        {
            id: 'pltcm_thickness_gauges',
            areaId: 'pltcm_tcm_area',
            name: 'TCM X線板厚計群（1STD入側・1STD出側・4STD出側・5STD出側）',
            enName: 'X-Ray Thickness Gauges (1STD-In/Out, 4STD-Out, 5STD-Out)',
            shortName: '板厚計(4箇所)',
            description: '1STD入側・1STD出側・4STD出側・5STD出側の4箇所に配置されたC型フレームX線板厚計群です。',
            specs: [{ label: '設置位置', value: '1STD入側 / 1STD出側 / 4STD出側 / 5STD出側（計4基）' }],
            insideMill: true,
            cameraPos: [54.6, 2.9, 3.6],
            cameraTarget: [52.75, 1.6, 0.2],
            labelPos: [52.75, 2.8, 0.5]
        },
        {
            id: 'pltcm_tension_meters',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 張力計ロール群（ミル入側・STD間×4・ミル出側）',
            enName: 'Tensiometer Rolls (Mill Entry / Inter-Stand / Exit)',
            shortName: '張力計(6箇所)',
            description: 'ミル入側、各スタンド間（1STD-2STD〜4STD-5STD）、ミル出側の計6箇所で帯鋼張力をロードセル計測します。',
            specs: [{ label: '設置位置', value: 'ミル入側 + STD間4基 + ミル出側（計6基）' }],
            insideMill: true,
            cameraPos: [54.6, 2.4, 2.4],
            cameraTarget: [53.35, 1.4, 0],
            labelPos: [53.35, 2, 0.6]
        },
        {
            id: 'pltcm_shape_rolls',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 形状計ロール群（1STD出側・5STD出側）',
            enName: 'Shape Meter Rolls (1STD-Exit & 5STD-Exit)',
            shortName: '形状計ロール(2箇所)',
            description: '多分割ローター内蔵センサーにより板幅方向張力分布（I-unit）を計測する形状計ロール（1STD出側・5STD出側）。',
            specs: [{ label: '設置位置', value: '1STD出側 / 5STD出側（計2基）' }],
            insideMill: true,
            cameraPos: [52.6, 2.4, 2.4],
            cameraTarget: [53.85, 1.45, 0],
            labelPos: [53.85, 2.1, 0.7]
        },
        {
            id: 'pltcm_tcm_coolant_sys',
            areaId: 'pltcm_tcm_area',
            name: 'TCM クーラント装置（S1/S2/リターンタンク・ポンプ・板＆ロール噴射）',
            enName: 'TCM Coolant System (S1/S2/Return Tanks, Pumps & Sprays)',
            shortName: 'クーラント装置',
            description: 'B1F地下ピットにリターンタンク・リターンポンプ・S1タンク・S2タンク・スプレーポンプを配置し、各スタンドのロールと板表面へ噴射します。',
            specs: [{ label: '構成', value: 'リターンタンク/ポンプ＋S1/S2タンク/スプレーポンプ＋板/ロール噴射' }],
            floorContext: 'basement',
            cameraPos: [70.6, -0.9, 9.4],
            cameraTarget: [61, -3, 4],
            labelPos: [60, -1.6, 4]
        },
        {
            id: 'pltcm_tcm_fume',
            areaId: 'pltcm_tcm_area',
            name: 'TCM ミル上部 クーラント蒸気＆排煙ヒュームファン',
            enName: 'TCM Overhead Coolant Mist & Fume Fan',
            shortName: 'ミル上部ヒュームファン',
            description: '圧延熱で発生するクーラント蒸気をTCM 5スタンド上部フードから吸引し、回転インペラ付ヒュームファンで連続排煙します。',
            specs: [{ label: '装置', value: '1STD〜5STD連結フード＋集合ダクト＋シロッコヒュームファン' }],
            cameraPos: [70.6, 10, 7.6],
            cameraTarget: [62.4, 7.4, -1.2],
            labelPos: [62, 8.6, -1.2]
        },

        // ============================================================
        // 4. ロータリーシャー・カローゼルTR・対面検査台/POR・直交出側WB/クレーン
        // ============================================================
        {
            id: 'pltcm_shear_pinch',
            areaId: 'pltcm_delivery_area',
            name: 'ロータリーシャー前 ピンチロール',
            enName: 'Flying Shear Entry Pinch Roll',
            shortName: 'シャー前ピンチロール',
            description: 'ロータリーシャーの手前で帯鋼を上下から挟むロールです。切断で張力が抜ける間も帯鋼をたるませず、切断後の新しい先端をカローゼルリールへ送り込みます。先端が巻き付いて張力が立つと上ロールを開きます。',
            specs: [{ label: '構成', value: '上下1対（φ260mm）・上ロール油圧昇降・下ロール電動機駆動' }, { label: '動作', value: '切断の前に閉じ、新先端の巻付き後に開く' }],
            insideMill: true,
            actions: [
                { key: 'shearPinchClose', label: '上ロールの下降（挟み込み）', min: 0, max: 1, step: 0.05, presets: [{ name: '開', value: 0 }, { name: '挟む', value: 1 }] }
            ],
            cameraPos: [71.6, 3.4, 5.0],
            cameraTarget: [73.5, 1.6, 0],
            labelPos: [73.5, 2.7, 0]
        },
        {
            id: 'pltcm_flying_shear',
            areaId: 'pltcm_delivery_area',
            name: '出側ロータリーシャー（回転ドラム走間切断機）',
            enName: 'Delivery Rotary Drum Flying Shear',
            shortName: '出側ロータリーシャー',
            description: '上下1対の切欠き回転ドラム外周に対向ロータリーナイフ刃とタイミングギアを備え、連続通板を止めずに走間切断します。',
            specs: [{ label: '形式', value: '上下対向回転ドラム・ロータリーナイフシャー' }],
            insideMill: true,
            actions: [
                { key: 'flyingShearCut', label: 'ロータリードラム回転位相差', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [72.6, 3.6, 5.6],
            cameraTarget: [74.6, 1.6, 0],
            labelPos: [74.6, 3.5, 0]
        },
        {
            id: 'pltcm_carousel_tr',
            areaId: 'pltcm_delivery_area',
            name: '出側カローゼルテンションリール（先端支持・スナバー・ベルトラッパー付）',
            enName: 'Delivery Carousel TR (Outboard Support, Snubber & Belt Wrapper)',
            shortName: '出側カローゼルTR',
            description: '前後2枚の円板に2本のマンドレルを貫通させた回転リールです。円板は受けローラーで支え、外周ギヤで180°旋回します。停止位置では、コイルカー側のマンドレルがベルトラッパー側より高くなります。帯鋼はパスラインと平行か、少し下がりながら巻取側の上へ入ります。軸の先は、どちらの側でも先端支持のくぼみが下からはまって支えます。満巻コイルは払出側でコイルカーが受け、先端支持を開いてから操作側へ抜き出します。コイルカーが干渉しない位置まで離れると、それを条件に自動で180°公転し、巻取り中のコイルを払出側へ移します。公転が終わると、空いたマンドレルへスリーブを差し込み、軸を広げて固定します。その後、ベルトラッパーが真下のピットから上がってマンドレルを左右のアームで抱き込み、次の切断まで待ちます。',
            specs: [
                { label: '構成', value: '円板φ3240mm・マンドレル間隔2.5m / 巻取側：ベルトラッパー・先端支持 / 払出側：先端支持・尾端押えロール・コイルカー' },
                { label: 'マンドレル芯高さ', value: '巻取側 FL+0.80m / 払出側 FL+1.25m（差0.45m・本モデルの設定値）' }
            ],
            actions: [
                { key: 'carouselAngle', label: 'カローゼルタレット旋回角', min: 0, max: 1, step: 0.02, presets: [{ name: '位置A(0°)', value: 0 }, { name: '位置B(180°)', value: 1 }] },
                { key: 'trBeltWrap', label: 'ベルトラッパー上昇・抱込み', min: 0, max: 1, step: 0.05 },
                { key: 'trTipSupport', label: '先端支持（ラッパー側） 0=開 / 1=支持', min: 0, max: 1, step: 0.05 },
                { key: 'trExitTipSupport', label: '先端支持（コイルカー側） 0=開 / 1=支持', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [87.2, 4.2, 8],
            cameraTarget: [81.4, 1.6, -0.4],
            labelPos: [82, 3.8, 0]
        },
        {
            id: 'pltcm_belt_wrapper',
            areaId: 'pltcm_delivery_area',
            name: 'ベルトラッパー（下から上がる昇降式・左右アーム）',
            enName: 'Lift-up Belt Wrapper (Twin Arms)',
            shortName: 'ベルトラッパー',
            description: '新しい板の先端を、空のマンドレルへ巻き付ける装置です。ふだんは巻取側の真下のピットに下がっています。カローゼルの公転が終わると、昇降台がまっすぐ上がり、左右のアームがベルトごとマンドレルを下から抱き込みます。板が数回巻き付いて張力が掛かると、アームを開いてピットへ下がります。',
            specs: [
                { label: '動作', value: '上昇 → 左右のアームを閉じて抱込み → 巻付け → アーム開 → 下降' },
                { label: '昇降量', value: '約1.75 m（本モデルの設定値）' },
                { label: 'インターロック', value: '公転中と、コイルが太っている間は上がらない' }
            ],
            cameraPos: [79.0, 2.9, 5.2],
            cameraTarget: [80.75, 0.5, 0],
            labelPos: [80.75, 1.7, 0.9]
        },
        {
            id: 'pltcm_carousel_doors',
            areaId: 'pltcm_delivery_area',
            name: 'カローゼル安全ドア（ベルトラッパー側・コイルカー側・スリーブ用）',
            enName: 'Carousel Safety Doors (Belt Wrapper Side, Coil Car Side & Sleeve Hatch)',
            shortName: 'カローゼル安全ドア',
            description: '旋回するカローゼルに人や機器が近づけないようにする引き戸です。旋回中はすべて閉じます。ベルトラッパー側は、点検の時だけ開く仕切りです。ラッパーは下のピットから上がるため、このドアを開けずに動けます。運転中は、巻取部へ人が入らないように閉めたままにします。コイルカー側は、満巻コイルを抜き出す間だけ開き、コイルが通り過ぎると閉じます。スリーブ用は、供給台車が筒を差し込みに入る時だけ開く、腰の高さの小さな扉です。表示灯は、緑が閉（旋回できる）、赤が開（旋回できない）です。',
            specs: [
                { label: 'ベルトラッパー側', value: '帯鋼の下を仕切る引き戸（駆動側へ引込み）' },
                { label: 'コイルカー側', value: '操作側の窓付き引き戸（下流側へ引込み）＋固定柵' },
                { label: 'スリーブ用', value: '操作側の低い引き戸（供給台車が通る間だけ開く）' },
                { label: 'インターロック', value: '旋回中とラッパーの動作中は開かない／コイル通過中は閉まらない／コイルカーとスリーブ供給台車が離れるまで旋回しない' }
            ],
            actions: [
                { key: 'trWrapperDoor', label: 'ベルトラッパー側ドア開度', min: 0, max: 1, step: 0.05, presets: [{ name: '閉', value: 0 }, { name: '全開', value: 1 }] },
                { key: 'trCarDoor', label: 'コイルカー側ドア開度', min: 0, max: 1, step: 0.05, presets: [{ name: '閉', value: 0 }, { name: '全開', value: 1 }] }
            ],
            cameraPos: [85.4, 4.4, 8.6],
            cameraTarget: [81.6, 1.1, 0.8],
            labelPos: [82.2, 2.9, 2.0]
        },
        {
            id: 'pltcm_exit_coil_car',
            areaId: 'pltcm_delivery_area',
            name: '出側昇降式コイルカー（WS正面抜取・WB/検査POR移載）',
            enName: 'Delivery Elevating Coil Car (WS Front Extraction)',
            shortName: '出側コイルカー',
            description: 'カローゼルの払出ドラムから正面方向（WS側＋Z手前）へ高さ調整して抜取り。通常はZ=+3.6の右流れ出側WBコンベヤへ載せ、抜取検査時はさらに手前Z=+7.8の検査PORへ送ります。',
            specs: [{ label: '搬送動線', value: 'TR払出(Z=0) → WB乗継(Z=+3.6) ⇔ WS側検査POR(Z=+7.8)' }],
            actions: [
                { key: 'exitCarZ', label: 'WS(手前Z)抜取移動', min: 0, max: 1, step: 0.02 },
                { key: 'exitCarLift', label: '出側カー油圧昇降高さ', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [88.6, 4.4, 8.8],
            cameraTarget: [83.2, 0.6, 2],
            labelPos: [83.25, 2, 1.6]
        },
        {
            id: 'pltcm_inspection_por',
            areaId: 'pltcm_delivery_area',
            name: '出側検査用POR（WS手前方向・抜取検査時のみ使用）',
            enName: 'Delivery Inspection Pay-Off Reel (WS Front Side)',
            shortName: '検査用POR(WS側)',
            description: 'TRから抜き出された正面方向（WS側・奥行手前 Z=+7.8m）に配置。抜取検査対象のコイルのみ装着して隣接の検査台へ送り出し、点検後巻き戻します。',
            specs: [{ label: '配置/動作', value: 'WS側(Z=+7.8m) / 正転点検 → 逆転巻戻し → WB戻し' }],
            cameraPos: [79, 3.6, 12.8],
            cameraTarget: [83.2, 0.9, 8.6],
            labelPos: [83.25, 2.3, 8.6]
        },
        {
            id: 'pltcm_inspection_table',
            areaId: 'pltcm_delivery_area',
            name: '出側検査台（WS手前配置・抜取点検テーブル）',
            enName: 'Delivery Strip Inspection Table (WS Front Side)',
            shortName: '出側検査台(WS側)',
            description: 'WS手前側の検査用POR横に配置。抜取検査コイルのみ板を送り出して高照度LED下で点検し、巻戻して右方向WBコンベヤへ戻します。',
            specs: [{ label: '運用', value: '毎回ではなく抜取検査時のみWS手前検査台で点検' }],
            cameraPos: [91.4, 4.4, 13.2],
            cameraTarget: [86.8, 1.2, 7.8],
            labelPos: [87, 3, 7.8]
        },
        {
            id: 'pltcm_exit_wb',
            areaId: 'pltcm_delivery_area',
            name: '出側ウォーキングビームコンベヤ（右側下流流れ・4相矩形）',
            enName: 'Exit Walking Beam Conveyor (Downstream Rightward)',
            shortName: '出側WB(右流れ)',
            description: 'TR払出前方(Z=+3.6m)からライン右側（下流 +X 方向：X=+83.3〜+90.5m）へコイルを順次送り出す4相矩形モーションコンベヤです。',
            specs: [{ label: '搬送方向', value: '右側(+X下流方向)へ4相矩形ステップ搬送 / 最大30ton' }],
            actions: [
                { key: 'exitWbLift', label: '出側WB縦上昇', min: 0, max: 1, step: 0.05 },
                { key: 'exitWbAdv', label: '出側WB右送りストローク', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [93.8, 5, 9.4],
            cameraTarget: [87, 0.8, 3.6],
            labelPos: [87.2, 2.5, 3.6]
        },
        {
            id: 'pltcm_exit_crane',
            areaId: 'pltcm_delivery_area',
            name: '出側天井クレーン（右端WBから製品コイル吊上搬出）',
            enName: 'Exit Overhead Coil Crane',
            shortName: '出側クレーン',
            description: '右側（+X端）へ流れ着いた出側ウォーキングビーム終端から電動Cフックで製品コイルを吊り上げて搬出します。',
            specs: [{ label: '定格荷重', value: '40 ton / Cフック吊上搬出' }],
            actions: [
                { key: 'exitCraneX', label: '出側クレーン移動', min: 0, max: 1, step: 0.02 },
                { key: 'exitCraneHoist', label: '出側ホイスト巻上', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [97.4, 8.4, 13.2],
            cameraTarget: [90.4, 6, 3.6],
            labelPos: [90.5, 9.4, 3.6]
        },

        // ============================================================
        // 5. 3箇所運転室（入側・トリマー・TCM手前）
        // ============================================================
        {
            id: 'pltcm_pulpit_entry',
            areaId: 'pltcm_control_area',
            name: '入側運転室（エントリーパルピット）',
            enName: 'PLTCM Entry Operator Pulpit',
            shortName: '入側運転室',
            description: '上下2段POR・ギロチンシャー・溶接機および溶接前後フリー・ループを操作側（Z=+7.8m）から監視・操作するガラス張り運転室です。',
            specs: [{ label: '配置', value: '操作側高架 (X=-32.0m, 床高3.8m, Z=+7.8m)' }],
            cameraPos: [-26.4, 7, 14.4],
            cameraTarget: [-32, 4.4, 6.4],
            labelPos: [-32, 6.9, 7.8]
        },
        {
            id: 'pltcm_pulpit_trim',
            areaId: 'pltcm_control_area',
            name: 'トリマー運転室（トリマー出側・ライン真上）',
            enName: 'PLTCM Trimmer & Pickling Operator Pulpit',
            shortName: 'トリマー運転室',
            description: 'サイドトリマーのすぐ出側で、ラインの真上に置いた運転室です。運転者は上流側を向き、ノッチャーとトリマーの刃、切り落とした耳の流れを上から見下ろします。溶接点が近づくと、画面で位置を確かめながら幅の設定を変えます。',
            specs: [{ label: '配置', value: 'ラインの真上（トリマーの出側 X=35.6 m、床高 6.5 m）' }, { label: '見る向き', value: '上流側（ノッチャー・トリマーを見下ろす）' }, { label: '画面', value: '溶接点追跡・傾向' }],
            cameraPos: [42.4, 10.2, 8.6],
            cameraTarget: [35.0, 7.2, 0],
            labelPos: [35.6, 9.6, 0]
        },
        {
            id: 'pltcm_pulpit',
            areaId: 'pltcm_control_area',
            name: 'TCM 運転室（ロール組替台車の手前・高架）',
            enName: 'PLTCM TCM Central Operator Pulpit (Front Side)',
            shortName: 'TCM手前運転室',
            description: '組替台車の手前から、5スタンドの圧延を見渡す中央運転室です。卓上の3画面と側壁の大型画面には、運転と連動する圧延モニター（速度・荷重・板厚・圧下率・ギャップ・動力、形状と板厚の偏差、傾向、溶接点の追跡）を表示します。',
            specs: [{ label: '配置', value: '操作側の高架 (X=65.4 m, 床高 5.4 m, Z=+14.2 m)' }, { label: '卓上の画面', value: '形状・板厚／圧延モニター／傾向' }, { label: '大型画面', value: '溶接点追跡' }],
            cameraPos: [72, 8.4, 6.6],
            cameraTarget: [65.4, 6.4, 14.2],
            labelPos: [65.4, 8.6, 14.22]
        }
    ];

    const PLTCM_EQUIPMENT_MAP = {};
    PLTCM_EQUIPMENT_LIST.forEach(function (eq) {
        PLTCM_EQUIPMENT_MAP[eq.id] = eq;
    });

    global.ZRM.PLTCM_AREAS = PLTCM_AREAS;
    global.ZRM.PLTCM_EQUIPMENT_LIST = PLTCM_EQUIPMENT_LIST;
    global.ZRM.PLTCM_EQUIPMENT_MAP = PLTCM_EQUIPMENT_MAP;
})(window);
