/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）設備マスターデータ（全5エリア・48機器）
 * ・3箇所の運転室(入側/トリマー/TCM手前Z=+13.2)・各STD長ストローク組替台車5基＆縦型シャッター
 * ・溶接前後ループピット・4/2/4地下ルーパー・TR対面検査台＆直交出側WB/クレーン対応
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_AREAS = [
        { id: 'pltcm_entry_area', name: '1. 入側搬送・上下2ラインPOR・溶接＆入出ループ', color: '#38bdf8' },
        { id: 'pltcm_pickling_area', name: '2. 地下ルーパー(4/2/4)・ブライドル・2F酸洗/トリマー', color: '#10b981' },
        { id: 'pltcm_tcm_area', name: '3. IH・TCM 6Hi(5STD)・縦シャッター/組替台車5基・計測/クーラント', color: '#f59e0b' },
        { id: 'pltcm_delivery_area', name: '4. ロータリーシャー・カローゼルTR・対面検査台/POR・出側クレーン', color: '#a855f7' },
        { id: 'pltcm_control_area', name: '5. 3箇所運転室（入側/トリマー/TCM手前）・電気室盤群', color: '#ec4899' }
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
            cameraPos: [-52.0, 9.8, 14.0],
            cameraTarget: [-49.5, 4.0, 4.8],
            labelPos: [-50.0, 8.6, 4.8]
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
            cameraPos: [-49.0, 4.4, 12.0],
            cameraTarget: [-49.0, 1.2, 4.8],
            labelPos: [-49.0, 2.5, 4.8]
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
            cameraPos: [-48.0, 3.8, 10.0],
            cameraTarget: [-48.5, 2.0, 4.8],
            labelPos: [-48.5, 3.3, 4.8]
        },
        {
            id: 'pltcm_skid_transfer',
            areaId: 'pltcm_entry_area',
            name: '入側スキッド＆トランスファーカー',
            enName: 'Entry Coil Skid & Transfer Car',
            shortName: 'スキッド/トランスファーカー',
            description: 'WBコンベヤ終端スキッドからコイルを受け取り、レール走行式トランスファーカーでコイルカー待機線へ横行移載します。',
            specs: [{ label: '搬送経路', value: 'WB終端スキッド(Z=+4.8) ⇔ コイルカー待機線(Z=+2.6)' }],
            actions: [
                { key: 'transferCarPos', label: 'トランスファーカー横行位置', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [-43.5, 4.2, 9.8],
            cameraTarget: [-44.5, 1.2, 3.4],
            labelPos: [-44.5, 2.3, 3.4]
        },
        {
            id: 'pltcm_entry_cars',
            areaId: 'pltcm_entry_area',
            name: '#1/#2 昇降式入側コイルカー（次コイル待機）',
            enName: 'Dual Elevating Entry Coil Cars',
            shortName: '#1/#2入側コイルカー',
            description: '上段#1POR用・下段#2POR用の2台独立台車。油圧シザー昇降で各POR高さへ高さ調整し、次コイルを乗せて手前で待機・挿入します。',
            specs: [{ label: '昇降対応', value: '上段用(Y=3.4m) / 下段用(Y=1.25m)' }],
            actions: [
                { key: 'car1Pos', label: '#1カー挿入進退', min: 0, max: 1, step: 0.02 },
                { key: 'car1Lift', label: '#1カー油圧昇降高さ', min: 0, max: 1, step: 0.02 },
                { key: 'car2Pos', label: '#2カー挿入進退', min: 0, max: 1, step: 0.02 },
                { key: 'car2Lift', label: '#2カー油圧昇降高さ', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [-39.0, 4.8, 9.5],
            cameraTarget: [-39.0, 2.0, 1.2],
            labelPos: [-39.0, 2.7, 2.4]
        },
        {
            id: 'pltcm_por1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 ペイオフリール（手前オフセット・口出しピラー/ピンチ付）',
            enName: 'Upper #1 Pay-Off Reel (Offset Upstream)',
            shortName: '上段 #1 POR',
            description: '下段#2 PORより上流側（手前）にオフセットして2F相当へ配置。挿入後、微速回転で先端位置決め→口出しピラー進入→ピンチロール送板を行います。',
            specs: [
                { label: '配置', value: '上段2F側 (X=-40.8m, Y=3.4m) 手前オフセット' },
                { label: '機構', value: '先端支持・スナバー・口出しピラー・上下ピンチロール' }
            ],
            actions: [
                { key: 'por1Peeler', label: '#1 口出しピラー進入', min: 0, max: 1, step: 0.05 },
                { key: 'por1Pinch', label: '#1 ピンチロール圧着', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-39.0, 5.2, 7.6],
            cameraTarget: [-40.8, 3.4, 0],
            labelPos: [-40.8, 4.8, 0]
        },
        {
            id: 'pltcm_proc1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 プロセッサー（ベンディング＆5本レベラー露出型）',
            enName: 'Upper #1 Entry Processor',
            shortName: '上段 #1 プロセッサー',
            description: 'オープンフレーム内にピローブロック支持の大径デフ・ベンディング・5本千鳥レベラーロールを備え、先端反りを矯正します。',
            specs: [{ label: '構成', value: 'ベンディング＋5本レベラー＋入出側ピンチロール' }],
            cameraPos: [-36.5, 5.2, 6.8],
            cameraTarget: [-37.5, 3.6, 0],
            labelPos: [-37.5, 4.8, 0]
        },
        {
            id: 'pltcm_shear1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 ギロチンシャー（クロップせん断）',
            enName: 'Upper #1 Guillotine Crop Shear',
            shortName: '上段 #1 ギロチンシャー',
            description: '斜めレーキ角付き上刃・油圧シリンダー・板押さえビームを備えた門形ギロチンシャーです。',
            specs: [{ label: '形式', value: '油圧直動式ギロチンシャー' }],
            actions: [
                { key: 'shear1Cut', label: '#1ギロチン上刃下降', min: 0, max: 1, step: 0.05, presets: [{ name: '上死点', value: 0 }, { name: 'せん断', value: 1 }] }
            ],
            cameraPos: [-34.0, 5.2, 6.5],
            cameraTarget: [-34.8, 3.6, 0],
            labelPos: [-34.8, 4.9, 0]
        },
        {
            id: 'pltcm_por2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 ペイオフリール（先端位置決め/ピラー/ピンチ付）',
            enName: 'Lower #2 Pay-Off Reel',
            shortName: '下段 #2 POR',
            description: '下段1Fラインに配置された第2ペイオフリール。先端回転位置決め→口出しピラー進入→ピンチロール送板を行います。',
            specs: [{ label: '配置', value: '下段1F側 (X=-37.2m, Y=1.25m)' }],
            actions: [
                { key: 'por2Peeler', label: '#2 口出しピラー進入', min: 0, max: 1, step: 0.05 },
                { key: 'por2Pinch', label: '#2 ピンチロール圧着', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-36.0, 2.8, 6.8],
            cameraTarget: [-37.2, 1.25, 0],
            labelPos: [-37.2, 2.4, 0]
        },
        {
            id: 'pltcm_proc2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 プロセッサー（ベンディング＆5本レベラー露出型）',
            enName: 'Lower #2 Entry Processor',
            shortName: '下段 #2 プロセッサー',
            description: '下段ラインのコイル先端反り矯正および連続ガイドを担当する露出多ロール式プロセッサーです。',
            specs: [{ label: '構成', value: 'オープンサイド5本レベラー＋ピンチロール' }],
            cameraPos: [-33.5, 2.8, 6.5],
            cameraTarget: [-34.2, 1.35, 0],
            labelPos: [-34.2, 2.5, 0]
        },
        {
            id: 'pltcm_shear2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 ギロチンシャー（クロップせん断）',
            enName: 'Lower #2 Guillotine Crop Shear',
            shortName: '下段 #2 ギロチンシャー',
            description: '下段#2ライン用の油圧直動式ギロチンシャーです。',
            specs: [{ label: '形式', value: '傾斜上刃ギロチンシャー' }],
            actions: [
                { key: 'shear2Cut', label: '#2ギロチン上刃下降', min: 0, max: 1, step: 0.05, presets: [{ name: '上死点', value: 0 }, { name: 'せん断', value: 1 }] }
            ],
            cameraPos: [-31.2, 2.8, 6.2],
            cameraTarget: [-32.0, 1.35, 0],
            labelPos: [-32.0, 2.6, 0]
        },
        {
            id: 'pltcm_welder',
            areaId: 'pltcm_entry_area',
            name: '離隔配置 溶接機＆溶接前上向き入出ループ',
            enName: 'Strip Welder with Overhead Entry/Exit Loops',
            shortName: '溶接機＆上向きループ',
            description: '前後機器と十分間隔を空けて配置。溶接前に機前後で板を上方向（アーチ状）へ持ち上げて入側・出側の上方ループを形成し、異板幅/異板厚材を接合します。',
            specs: [
                { label: '前後構成', value: '入側上方ループ(3.2m離隔) ＋ 溶接機 ＋ 出側上方ループ(3.2m離隔)' },
                { label: '接合能力', value: '異板幅(960⇔1300mm)・異板厚(2.4⇔3.6mm)接合' }
            ],
            actions: [
                { key: 'welderActive', label: '溶接アーク点灯試験', min: 0, max: 1, step: 0.1, presets: [{ name: '待機', value: 0 }, { name: '溶接ON', value: 1 }] },
                { key: 'weldLoopIn', label: '溶接前 入側上方ループ高さ', min: 0, max: 1, step: 0.05 },
                { key: 'weldLoopOut', label: '溶接前 出側上方ループ高さ', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-26.0, 4.8, 9.6],
            cameraTarget: [-26.0, 2.4, 0],
            labelPos: [-26.0, 4.4, 0]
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
            description: '溶接機出側ループピットの後方に離隔配置。ピローブロック＆減速モーター付の3連S字張力ロールです。',
            specs: [{ label: '配置', value: '溶接機出側ループ後方 / 3ロールS字' }],
            cameraPos: [-20.5, 3.6, 5.8],
            cameraTarget: [-20.5, 2.2, 0],
            labelPos: [-20.5, 3.3, 0]
        },
        {
            id: 'pltcm_looper_entry',
            areaId: 'pltcm_pickling_area',
            name: '入側横ルーパー（B1F地下・4ストランド完全連続）',
            enName: 'Entry Horizontal Looper (4-Strand Underground)',
            shortName: '入側横ルーパー(4層)',
            description: 'B1F地下ピット内で4ストランドが可動キャリッジ・固定折返しで1本につながり、出口立上りで2F相当の酸洗セクションへ連続送板します。',
            specs: [{ label: '構造/配置', value: 'B1F地下ピット(Y=-3.35〜-0.85m) / 4ストランド連続パス' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperEntryPos', label: '入側キャリッジ貯蔵位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [-15.0, 2.5, 10.5],
            cameraTarget: [-15.0, -1.8, 0],
            labelPos: [-15.0, -0.5, 0]
        },
        {
            id: 'pltcm_bridle2',
            areaId: 'pltcm_pickling_area',
            name: '#2 ブライドルロール（2F テンションレベラー入側）',
            enName: '#2 Bridle Roll Unit (TL Entry)',
            shortName: '#2 ブライドル',
            description: '地下ルーパー出口から2F高架デッキへ立ち上がった帯鋼を受け、テンションレベラー入側張力を確立します。',
            specs: [{ label: '配置', value: '2F高架デッキ (Y=4.55m)' }],
            cameraPos: [-9.2, 6.2, 6.2],
            cameraTarget: [-9.2, 4.55, 0],
            labelPos: [-9.2, 5.8, 0]
        },
        {
            id: 'pltcm_tension_leveler',
            areaId: 'pltcm_pickling_area',
            name: 'テンションレベラー（2F・スケールブレーカー）',
            enName: 'Tension Leveler / Scale Breaker (2F)',
            shortName: 'テンションレベラー',
            description: '2F高架上に配置。小径ワークロール＋バックアップロール群で高張力曲げ延伸を行い、スケールクラック付与＆平坦矯正を行います。',
            specs: [{ label: 'ロール構成', value: '露出フレーム・小径ワーク＋バックアップロール' }],
            cameraPos: [-7.4, 6.4, 6.5],
            cameraTarget: [-7.4, 4.55, 0],
            labelPos: [-7.4, 6.0, 0]
        },
        {
            id: 'pltcm_bridle3',
            areaId: 'pltcm_pickling_area',
            name: '#3 ブライドルロール（2F テンションレベラー出側）',
            enName: '#3 Bridle Roll Unit (TL Exit)',
            shortName: '#3 ブライドル',
            description: 'テンションレベラー出側で高延伸張力を切り離し、2F酸洗タンク群へ安定送板します。',
            specs: [{ label: '配置', value: '2F高架デッキ (Y=4.55m)' }],
            cameraPos: [-5.6, 6.2, 6.2],
            cameraTarget: [-5.6, 4.55, 0],
            labelPos: [-5.6, 5.8, 0]
        },
        {
            id: 'pltcm_pickling',
            areaId: 'pltcm_pickling_area',
            name: '酸洗タンク群＆熱風ドライヤー（2F高架）',
            enName: 'Pickling Tanks (#1-#3), Rinse & Dryer (2F)',
            shortName: '酸洗タンク・ドライヤー',
            description: '2F高架上の#1〜#3塩酸槽・リンスタンク・絞りロール・配管バルブ・熱風ドライヤー。帯鋼は全槽を貫通して連続 acid pickling されます。',
            specs: [{ label: '槽構成', value: '2Fデッキ配置 / 塩酸槽3基＋水洗＋熱風ドライヤー' }],
            cameraPos: [-0.2, 7.2, 10.5],
            cameraTarget: [-0.2, 4.8, 0],
            labelPos: [-0.2, 6.4, 0]
        },
        {
            id: 'pltcm_pickling_fume',
            areaId: 'pltcm_pickling_area',
            name: '酸洗・ドライヤー上部 蒸気＆酸洗ヒュームファン',
            enName: 'Pickling Vapor & Fume Exhaust Fan',
            shortName: '酸洗ヒュームファン',
            description: '酸洗槽〜出側熱風ドライヤー上部に立ち昇る蒸気／酸ミストを排気フード・FRPダクト経由で吸引排気します。',
            specs: [{ label: '排気系', value: 'FRPフード＋耐酸ダクト＋遠心ヒュームファン' }],
            cameraPos: [3.5, 8.5, 8.0],
            cameraTarget: [3.2, 6.6, 0],
            labelPos: [3.2, 7.8, 0]
        },
        {
            id: 'pltcm_bridle4',
            areaId: 'pltcm_pickling_area',
            name: '#4 ブライドルロール（2F 酸洗タンク出側）',
            enName: '#4 Bridle Roll Unit (Pickling Exit)',
            shortName: '#4 ブライドル',
            description: '酸洗ドライヤー出側の張力を引き取り、B1F地下の中間横ルーパーへ送り込みます。',
            specs: [{ label: '配置', value: '2F高架デッキ終端 (Y=4.55m)' }],
            cameraPos: [5.9, 6.2, 6.0],
            cameraTarget: [5.9, 4.55, 0],
            labelPos: [5.9, 5.8, 0]
        },
        {
            id: 'pltcm_looper_mid',
            areaId: 'pltcm_pickling_area',
            name: '中間横ルーパー（B1F地下・2ストランド完全連続）',
            enName: 'Center Horizontal Looper (2-Strand Underground)',
            shortName: '中間横ルーパー(2層)',
            description: '2F酸洗出口から地下ピットへ下降し、2ストランド（1往復）がつながって速度差を吸収し、出口で再び2Fトリマーへ上昇します。',
            specs: [{ label: '構造/配置', value: 'B1F地下ピット(Y=-2.55〜-1.0m) / 2ストランド連続パス' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperMidPos', label: '中間ルーパー位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [9.2, 2.0, 8.8],
            cameraTarget: [9.2, -1.5, 0],
            labelPos: [9.2, -0.5, 0]
        },
        {
            id: 'pltcm_bridle5',
            areaId: 'pltcm_pickling_area',
            name: '#5 ブライドルロール（2F ノッチャー入側）',
            enName: '#5 Bridle Roll Unit (Notcher Entry)',
            shortName: '#5 ブライドル',
            description: '2Fトリマーデッキ入側へ上昇した帯鋼を受け、ノッチャー・トリマー入側張力を安定させます。',
            specs: [{ label: '配置', value: '2Fトリマーデッキ入側 (Y=4.55m)' }],
            cameraPos: [12.7, 6.2, 6.0],
            cameraTarget: [12.7, 4.55, 0],
            labelPos: [12.7, 5.8, 0]
        },
        {
            id: 'pltcm_notcher',
            areaId: 'pltcm_pickling_area',
            name: 'ノッチャー（2F・C型油圧幅段差切欠装置）',
            enName: 'Hydraulic Edge Notcher (2F)',
            shortName: 'ノッチャー',
            description: '左右C型プレスフレーム・幅調整ボールねじスライド・上下パンチダイスにより溶接点前後の幅段差を切り欠きます。',
            specs: [{ label: '構造', value: 'C型プレスパンチ＋幅スライド機構' }],
            cameraPos: [14.2, 6.4, 6.0],
            cameraTarget: [14.2, 4.55, 0],
            labelPos: [14.2, 6.0, 0]
        },
        {
            id: 'pltcm_trimmer',
            areaId: 'pltcm_pickling_area',
            name: 'サイドトリマー＆スクラップチョッパー（2F）',
            enName: 'Side Trimmer & Scrap Chopper (2F)',
            shortName: 'サイドトリマー',
            description: '左右独立アーバーハウジング＋上下噛み合い回転丸刃＋幅調整スクリュー＋下部スクラップチョッパードラム＆シュート構成です。',
            specs: [{ label: '構成', value: '回転丸刃アーバー＋スクラップチョッパー' }],
            cameraPos: [16.0, 6.4, 6.5],
            cameraTarget: [16.0, 4.55, 0],
            labelPos: [16.0, 6.0, 0]
        },
        {
            id: 'pltcm_bridle6',
            areaId: 'pltcm_pickling_area',
            name: '#6 ブライドルロール（2F トリマー出側）',
            enName: '#6 Bridle Roll Unit (Trimmer Exit)',
            shortName: '#6 ブライドル',
            description: 'トリマー出側で帯鋼を引き抜き、B1F地下の出側横ルーパー（4ストランド）へ送り込みます。',
            specs: [{ label: '配置', value: '2Fトリマーデッキ出側 (Y=4.55m)' }],
            cameraPos: [17.6, 6.2, 6.0],
            cameraTarget: [17.6, 4.55, 0],
            labelPos: [17.6, 5.8, 0]
        },
        {
            id: 'pltcm_looper_pre_tcm',
            areaId: 'pltcm_pickling_area',
            name: '出側横ルーパー（TCM前・B1F地下・4ストランド完全連続）',
            enName: 'Delivery / Pre-TCM Horizontal Looper (4-Strand Underground)',
            shortName: '出側横ルーパー(4層)',
            description: '2FトリマーからB1F地下ピットへ下降する4ストランド大容量ルーパー。出口立上りで1FのTCM入側へ連続供給します。',
            specs: [{ label: '構造/配置', value: 'B1F地下ピット(Y=-3.35〜-0.85m) / 4ストランド連続パス' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperPreTcmPos', label: '出側キャリッジ位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [22.6, 2.5, 10.5],
            cameraTarget: [22.6, -1.8, 0],
            labelPos: [22.6, -0.5, 0]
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
            description: '水冷銅管ヘリカルソレノイドコイルと電磁鋼板コアにより、TCM直前で鋼板を非接触急速予熱します。',
            specs: [{ label: '構成', value: '水冷銅巻線コイル＋高周波整合盤＋配管' }],
            cameraPos: [28.2, 3.6, 6.2],
            cameraTarget: [28.2, 1.65, 0],
            labelPos: [28.2, 3.0, 0]
        },
        {
            id: 'pltcm_bridle7',
            areaId: 'pltcm_tcm_area',
            name: '#7 ブライドルロール（TCM入側）',
            enName: '#7 Bridle Roll Unit (TCM Entry)',
            shortName: '#7 ブライドル',
            description: 'TCM F1入側直前に配置された高張力ブライドルです。',
            specs: [{ label: '配置', value: '1F TCM入側 (X=29.8m)' }],
            cameraPos: [29.8, 3.6, 6.2],
            cameraTarget: [29.8, 1.65, 0],
            labelPos: [29.8, 3.0, 0]
        },
        {
            id: 'pltcm_tcm',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 6Hi 5スタンド連続冷間圧延機（縦型シャッター・内部透過）',
            enName: '6-Hi 5-Stand Tandem Cold Mill with Vertical Shutters',
            shortName: 'TCM 6Hi 5STD',
            description: 'F1〜F5各スタンド操作側前面に縦型昇降シャッターを備え、通常時は閉じて飛散防止、「ハウジング透過」ONまたはロール組替時にシャッター開放・内部6Hi（WR/IMR/BUR・ベンダー・IMR/WRシフト・下側油圧圧下・上側ウェッジ/ロッカー）を確認できます。',
            specs: [
                { label: 'スタンド構成', value: '6Hi × 5スタンド＋各STD縦型昇降シャッター' },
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
            cameraPos: [37.0, 4.2, 8.8],
            cameraTarget: [37.0, 1.9, 0],
            labelPos: [37.0, 4.3, 0]
        },
        {
            id: 'pltcm_tcm_drives',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 主機駆動装置群（電動機・ピニオン・スピンドル）',
            enName: 'TCM Main Drive Motors & Spindles',
            shortName: 'TCM駆動装置群',
            description: 'F1〜F5各スタンドを駆動側（Z<0）から高精度同期駆動する冷却フィン付大出力ACモーター・ピニオン・スピンドル群です。',
            specs: [{ label: '総合出力', value: '合計 28,000 kW クラス' }],
            cameraPos: [37.0, 5.2, -9.8],
            cameraTarget: [37.0, 1.5, -3.5],
            labelPos: [37.0, 2.8, -4.5]
        },
        {
            id: 'pltcm_tcm_roll_changer',
            areaId: 'pltcm_tcm_area',
            name: '各STD個別 長ストロークロール組替台車×5基＆プッシュプラー',
            enName: 'Per-Stand Long-Stroke Roll Changing Cars (5 Units) & Push-Pullers',
            shortName: '各STD組替台車(5基)',
            description: 'F1〜F5各スタンドの操作側に1基ずつ配置された長ストローク（Z=+2.2〜+11.2m）ロール組替台車＆油圧プッシュプラー。縦型シャッターが開いたミル内部へ長いストロークで抜き差しします。',
            specs: [{ label: '台車配置', value: 'F1〜F5 全5STD個別専用（各ストローク 約9.0m）' }],
            actions: [
                { key: 'tcmShutterOpen', label: '縦シャッター開度', min: 0, max: 1, step: 0.05 },
                { key: 'rollChangerStroke', label: '全STD組替台車ストローク', min: 0, max: 1, step: 0.02 },
                { key: 'pushPullerExt', label: 'プッシュプラー押出/引抜', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [37.0, 4.5, 13.5],
            cameraTarget: [37.0, 1.4, 5.5],
            labelPos: [37.0, 2.4, 7.2]
        },
        {
            id: 'pltcm_thickness_gauges',
            areaId: 'pltcm_tcm_area',
            name: 'TCM X線板厚計群（1STD入側・1STD出側・4STD出側・5STD出側）',
            enName: 'X-Ray Thickness Gauges (F1-In/Out, F4-Out, F5-Out)',
            shortName: '板厚計(4箇所)',
            description: '1STD入側・1STD出側・4STD出側・5STD出側の4箇所に配置されたC型フレームX線板厚計群です。',
            specs: [{ label: '設置位置', value: '1STD入側 / 1STD出側 / 4STD出側 / 5STD出側（計4基）' }],
            cameraPos: [37.0, 3.8, 6.5],
            cameraTarget: [37.0, 2.1, 0],
            labelPos: [31.6, 2.9, 0.8]
        },
        {
            id: 'pltcm_tension_meters',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 張力計ロール群（ミル入側・STD間×4・ミル出側）',
            enName: 'Tensiometer Rolls (Mill Entry / Inter-Stand / Exit)',
            shortName: '張力計(6箇所)',
            description: 'ミル入側、各スタンド間（F1-F2〜F4-F5）、ミル出側の計6箇所で帯鋼張力をロードセル計測します。',
            specs: [{ label: '設置位置', value: 'ミル入側 + STD間4基 + ミル出側（計6基）' }],
            cameraPos: [37.0, 2.8, 5.8],
            cameraTarget: [37.0, 1.4, 0],
            labelPos: [35.9, 1.2, 0.9]
        },
        {
            id: 'pltcm_shape_rolls',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 形状計ロール群（1STD出側・5STD出側）',
            enName: 'Shape Meter Rolls (F1-Exit & F5-Exit)',
            shortName: '形状計ロール(2箇所)',
            description: '多分割ローター内蔵センサーにより板幅方向張力分布（I-unit）を計測する形状計ロール（1STD出側・5STD出側）。',
            specs: [{ label: '設置位置', value: '1STD出側 / 5STD出側（計2基）' }],
            cameraPos: [43.0, 2.8, 5.8],
            cameraTarget: [43.0, 1.6, 0],
            labelPos: [43.2, 2.5, 0.7]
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
            cameraPos: [37.0, 2.2, 11.5],
            cameraTarget: [37.0, -2.5, 4.0],
            labelPos: [37.0, -2.2, 4.0]
        },
        {
            id: 'pltcm_tcm_fume',
            areaId: 'pltcm_tcm_area',
            name: 'TCM ミル上部 クーラント蒸気＆排煙ヒュームファン',
            enName: 'TCM Overhead Coolant Mist & Fume Fan',
            shortName: 'ミル上部ヒュームファン',
            description: '圧延熱で発生するクーラント蒸気をTCM 5スタンド上部フードから吸引し、回転インペラ付ヒュームファンで連続排煙します。',
            specs: [{ label: '装置', value: 'F1〜F5連結フード＋集合ダクト＋シロッコヒュームファン' }],
            cameraPos: [37.0, 7.8, 9.8],
            cameraTarget: [37.0, 5.5, 0],
            labelPos: [37.0, 6.6, 0]
        },

        // ============================================================
        // 4. ロータリーシャー・カローゼルTR・対面検査台/POR・直交出側WB/クレーン
        // ============================================================
        {
            id: 'pltcm_flying_shear',
            areaId: 'pltcm_delivery_area',
            name: '出側ロータリーシャー（回転ドラム走間切断機）',
            enName: 'Delivery Rotary Drum Flying Shear',
            shortName: '出側ロータリーシャー',
            description: '上下1対の切欠き回転ドラム外周に対向ロータリーナイフ刃とタイミングギアを備え、連続通板を止めずに走間切断します。',
            specs: [{ label: '形式', value: '上下対向回転ドラム・ロータリーナイフシャー' }],
            actions: [
                { key: 'flyingShearCut', label: 'ロータリードラム回転位相差', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [44.2, 3.4, 6.2],
            cameraTarget: [44.2, 1.65, 0],
            labelPos: [44.2, 2.9, 0]
        },
        {
            id: 'pltcm_carousel_tr',
            areaId: 'pltcm_delivery_area',
            name: '出側カローゼルテンションリール（先端支持・スナバー・ベルトラッパー付）',
            enName: 'Delivery Carousel TR (Outboard Support, Snubber & Belt Wrapper)',
            shortName: '出側カローゼルTR',
            description: '2ドラム間隔2.16mの非干渉型カローゼル。上流側＝ベルトラッパー/スナバー/先端支持側の巻取位置から反転180°旋回し、下流コイルカー側でWS手前(+Z)方向へ抜き出します。',
            specs: [{ label: '構成', value: '巻取側(精密ベルトラッパー/先端支持/スナバー) ⇔ 払出側(WS抜取カー)' }],
            actions: [
                { key: 'carouselAngle', label: 'カローゼルタレット旋回角', min: 0, max: 1, step: 0.02, presets: [{ name: '位置A(0°)', value: 0 }, { name: '位置B(180°)', value: 1 }] },
                { key: 'trBeltWrap', label: 'ベルトラッパー＆スナバー押付', min: 0, max: 1, step: 0.05 },
                { key: 'trTipSupport', label: 'TR先端支持進退', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [48.8, 4.4, 8.2],
            cameraTarget: [48.8, 1.6, 0],
            labelPos: [48.8, 3.6, 0]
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
                { key: 'exitCarX', label: '検査/WB微調整X移動', min: 0, max: 1, step: 0.02 },
                { key: 'exitCarLift', label: '出側カー油圧昇降高さ', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [52.0, 4.2, 9.8],
            cameraTarget: [49.8, 1.2, 3.8],
            labelPos: [49.8, 2.4, 2.4]
        },
        {
            id: 'pltcm_inspection_por',
            areaId: 'pltcm_delivery_area',
            name: '出側検査用POR（WS手前方向・抜取検査時のみ使用）',
            enName: 'Delivery Inspection Pay-Off Reel (WS Front Side)',
            shortName: '検査用POR(WS側)',
            description: 'TRから抜き出された正面方向（WS側・奥行手前 Z=+7.8m）に配置。抜取検査対象のコイルのみ装着して隣接の検査台へ送り出し、点検後巻き戻します。',
            specs: [{ label: '配置/動作', value: 'WS側(Z=+7.8m) / 正転点検 → 逆転巻戻し → WB戻し' }],
            cameraPos: [54.5, 4.2, 12.8],
            cameraTarget: [50.0, 1.4, 7.8],
            labelPos: [49.8, 2.8, 7.8]
        },
        {
            id: 'pltcm_inspection_table',
            areaId: 'pltcm_delivery_area',
            name: '出側検査台（WS手前配置・抜取点検テーブル）',
            enName: 'Delivery Strip Inspection Table (WS Front Side)',
            shortName: '出側検査台(WS側)',
            description: 'WS手前側の検査用POR横に配置。抜取検査コイルのみ板を送り出して高照度LED下で点検し、巻戻して右方向WBコンベヤへ戻します。',
            specs: [{ label: '運用', value: '毎回ではなく抜取検査時のみWS手前検査台で点検' }],
            cameraPos: [54.5, 4.4, 13.5],
            cameraTarget: [53.2, 1.6, 7.8],
            labelPos: [53.2, 3.2, 7.8]
        },
        {
            id: 'pltcm_exit_wb',
            areaId: 'pltcm_delivery_area',
            name: '出側ウォーキングビームコンベヤ（右側下流流れ・4相矩形）',
            enName: 'Exit Walking Beam Conveyor (Downstream Rightward)',
            shortName: '出側WB(右流れ)',
            description: 'TR払出前方(Z=+3.6m)からライン右側（下流 +X 方向：X=+50.5〜+58.5m）へコイルを順次送り出す4相矩形モーションコンベヤです。',
            specs: [{ label: '搬送方向', value: '右側(+X下流方向)へ4相矩形ステップ搬送 / 最大30ton' }],
            actions: [
                { key: 'exitWbLift', label: '出側WB縦上昇', min: 0, max: 1, step: 0.05 },
                { key: 'exitWbAdv', label: '出側WB右送りストローク', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [55.0, 4.8, 11.2],
            cameraTarget: [54.0, 1.1, 3.6],
            labelPos: [54.2, 2.3, 3.6]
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
            cameraPos: [58.0, 9.6, 13.5],
            cameraTarget: [57.2, 4.0, 3.6],
            labelPos: [57.2, 8.8, 3.6]
        },

        // ============================================================
        // 5. 3箇所運転室（入側・トリマー・TCM手前）・電気室制御盤群
        // ============================================================
        {
            id: 'pltcm_pulpit_entry',
            areaId: 'pltcm_control_area',
            name: '入側運転室（エントリーパルピット）',
            enName: 'PLTCM Entry Operator Pulpit',
            shortName: '入側運転室',
            description: '上下2段POR・ギロチンシャー・溶接機および溶接前後フリー・ループを操作側（Z=+7.8m）から監視・操作するガラス張り運転室です。',
            specs: [{ label: '配置', value: '操作側高架 (X=-32.0m, Y=3.8m, Z=+7.8m)' }],
            cameraPos: [-32.0, 5.2, 13.5],
            cameraTarget: [-33.0, 2.4, 0.5],
            labelPos: [-32.0, 5.8, 7.8]
        },
        {
            id: 'pltcm_pulpit_trim',
            areaId: 'pltcm_control_area',
            name: 'トリマー運転室（2F中間/トリマーパルピット）',
            enName: 'PLTCM Trimmer & Pickling Operator Pulpit',
            shortName: 'トリマー運転室',
            description: '2F酸洗出側・ノッチャー・サイドトリマー・スクラップチョッパーを操作側（Z=+6.8m）から間近に監視・幅設定操作する2F運転室です。',
            specs: [{ label: '配置', value: '操作側2F高架 (X=15.0m, Y=5.2m, Z=+6.8m)' }],
            cameraPos: [15.0, 6.8, 12.5],
            cameraTarget: [15.0, 4.6, 0.0],
            labelPos: [15.0, 7.2, 6.8]
        },
        {
            id: 'pltcm_pulpit',
            areaId: 'pltcm_control_area',
            name: 'TCM 運転室（長ストローク組替台車手前・Z=+13.2m）',
            enName: 'PLTCM TCM Central Operator Pulpit (Front Side)',
            shortName: 'TCM手前運転室',
            description: '各STDの長ストローク組替台車レール（Z=+11.4m）よりもさらに手前側（Z=+13.2m）へ配置され、5スタンドの圧延・シャッター・組替全体を一望できる中央運転室です。',
            specs: [{ label: '配置', value: '操作側最手前高架 (X=37.0m, Y=5.4m, Z=+13.2m)' }],
            cameraPos: [37.0, 6.5, 18.5],
            cameraTarget: [37.0, 2.2, 2.0],
            labelPos: [37.0, 7.6, 13.2]
        },
        {
            id: 'pltcm_elec_room',
            areaId: 'pltcm_control_area',
            name: 'PLTCM 電気室盤群（高圧盤・MCC・PLC・VVVF・計測器盤）',
            enName: 'PLTCM Electrical Room Panels',
            shortName: '電気室盤群',
            description: '駆動側（Z<0）の電気室内に配置された高圧受配電盤・MCC・PLC・TCM主機VVVF盤・板厚/形状特殊計測器盤です。',
            specs: [{ label: '盤構成', value: '高圧盤・MCC盤・PLC盤・VVVFドライブ盤・計測器盤' }],
            floorContext: 'electrical',
            cameraPos: [37.0, 4.8, -14.8],
            cameraTarget: [37.0, 1.8, -9.6],
            labelPos: [37.0, 3.8, -9.6]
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
