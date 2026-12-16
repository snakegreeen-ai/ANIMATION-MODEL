/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）設備マスターデータ（全5エリア・45機器）
 * B1F地下ピット(4/2/4ストランドルーパー・クーラント)・1F(入出側・TCM 6Hi・カローゼル・検査)・2F(上段POR1・酸洗・トリマー・運転室)・電気室を網羅
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_AREAS = [
        { id: 'pltcm_entry_area', name: '1. 入側搬送・上下2ラインPOR・溶接', color: '#38bdf8' },
        { id: 'pltcm_pickling_area', name: '2. 地下ルーパー(4/2/4)・ブライドル・2F酸洗/トリマー', color: '#10b981' },
        { id: 'pltcm_tcm_area', name: '3. IH・TCM 6Hi(5STD)・ロール交換・計測・クーラント', color: '#f59e0b' },
        { id: 'pltcm_delivery_area', name: '4. ロータリーシャー・カローゼルTR・検査台/POR・出側クレーン', color: '#a855f7' },
        { id: 'pltcm_control_area', name: '5. 2F運転室・電気室制御盤群', color: '#ec4899' }
    ];

    const PLTCM_EQUIPMENT_LIST = [
        // ============================================================
        // 1. 入側搬送・上下2ラインPOR・溶接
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
            cameraPos: [-48.0, 9.5, 13.0],
            cameraTarget: [-45.0, 4.0, 4.8],
            labelPos: [-45.5, 8.6, 4.8]
        },
        {
            id: 'pltcm_entry_wb',
            areaId: 'pltcm_entry_area',
            name: '入側ウォーキングビームコンベヤ（縦横ステップ式）',
            enName: 'Entry Walking Beam Conveyor',
            shortName: '入側WBコンベヤ',
            description: '①縦上昇（持上げ）→ ②横前進 → ③縦下降（着座）→ ④後退の4動作矩形モーションで、重量コイルをスキッド端まで順次ステップ送りします。',
            specs: [{ label: '駆動方式', value: '油圧昇降＋前後進4相矩形モーション' }],
            actions: [
                { key: 'entryWbLift', label: '縦移動（持上げ高さ）', min: 0, max: 1, step: 0.05 },
                { key: 'entryWbAdv', label: '横移動（送りストローク）', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-45.0, 4.2, 11.5],
            cameraTarget: [-44.5, 1.2, 4.8],
            labelPos: [-44.5, 2.5, 4.8]
        },
        {
            id: 'pltcm_band_cutter',
            areaId: 'pltcm_entry_area',
            name: '自動バンドカッター装置（入側コンベヤ上）',
            enName: 'Automatic Coil Band Cutter',
            shortName: 'バンドカッター',
            description: '入側ウォーキングビームコンベヤ上でコイル外周の結束鋼帯（フープバンド）を自動検知・切断し、スクラップシュートへ回収します。',
            specs: [{ label: '切断方式', value: '油圧クランプ＋ロータリーシヤーカッター' }],
            actions: [
                { key: 'bandCutterAct', label: 'カッターヘッド下降・切断', min: 0, max: 1, step: 0.05, presets: [{ name: '待機', value: 0 }, { name: '切断実行', value: 1 }] }
            ],
            cameraPos: [-43.5, 3.8, 9.5],
            cameraTarget: [-44.0, 2.0, 4.8],
            labelPos: [-44.0, 3.3, 4.8]
        },
        {
            id: 'pltcm_skid_transfer',
            areaId: 'pltcm_entry_area',
            name: '入側スキッド＆トランスファーカー',
            enName: 'Entry Coil Skid & Transfer Car',
            shortName: 'スキッド/トランスファーカー',
            description: 'WBコンベヤ終端のスキッドからコイルを受け取り、レール走行式トランスファーカーで各POR前コイルカーへ横行移載します。',
            specs: [{ label: '搬送経路', value: 'WB終端スキッド(Z=+4.8) ⇔ コイルカー待機線(Z=+2.6)' }],
            actions: [
                { key: 'transferCarPos', label: 'トランスファーカー横行位置', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [-39.0, 4.0, 9.2],
            cameraTarget: [-39.8, 1.2, 3.2],
            labelPos: [-39.8, 2.3, 3.2]
        },
        {
            id: 'pltcm_entry_cars',
            areaId: 'pltcm_entry_area',
            name: '#1/#2 昇降式入側コイルカー（次コイル待機）',
            enName: 'Dual Elevating Entry Coil Cars',
            shortName: '#1/#2入側コイルカー',
            description: '上段#1POR用・下段#2POR用の2台独立台車。油圧シザー昇降により各POR高さへ正確に高さ調整し、次コイルを乗せて手前で待機・挿入します。',
            specs: [
                { label: '昇降ストローク', value: '上段用(Y=3.4m対応) / 下段用(Y=1.25m対応)' }
            ],
            actions: [
                { key: 'car1Pos', label: '#1カー挿入進退', min: 0, max: 1, step: 0.02 },
                { key: 'car1Lift', label: '#1カー油圧昇降高さ', min: 0, max: 1, step: 0.02 },
                { key: 'car2Pos', label: '#2カー挿入進退', min: 0, max: 1, step: 0.02 },
                { key: 'car2Lift', label: '#2カー油圧昇降高さ', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [-34.5, 4.5, 8.8],
            cameraTarget: [-34.0, 2.0, 1.2],
            labelPos: [-34.0, 2.6, 2.4]
        },
        {
            id: 'pltcm_por1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 ペイオフリール（手前オフセット・口出しピラー/ピンチ付）',
            enName: 'Upper #1 Pay-Off Reel (Offset Upstream)',
            shortName: '上段 #1 POR',
            description: '下段#2 PORより上流側（手前）にオフセットして2F相当位置へ配置。コイル挿入後に微速回転で先端位置を調整し、口出しピラー進入→ピンチロール挟み込みで通板します。',
            specs: [
                { label: '配置', value: '上段2F側 (X=-35.8m, Y=3.4m) 手前オフセット' },
                { label: '付帯機構', value: '先端支持・スナバー・口出しピラー・上下ピンチロール' }
            ],
            actions: [
                { key: 'por1Peeler', label: '#1 口出しピラー進入', min: 0, max: 1, step: 0.05 },
                { key: 'por1Pinch', label: '#1 ピンチロール圧着', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-34.0, 5.2, 7.2],
            cameraTarget: [-35.8, 3.4, 0],
            labelPos: [-35.8, 4.7, 0]
        },
        {
            id: 'pltcm_proc1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 プロセッサー（ベンディング＆レベラー露出型）',
            enName: 'Upper #1 Entry Processor',
            shortName: '上段 #1 プロセッサー',
            description: 'オープンフレーム構造内に大径デフロール・ベンディングロール・5本組レベラーロールを備え、上段コイル先端の巻き癖を機械的に矯正します。',
            specs: [{ label: '構成', value: 'ベンディング＋5本レベラー＋入出側ピンチロール' }],
            cameraPos: [-31.5, 5.2, 6.6],
            cameraTarget: [-32.5, 3.6, 0],
            labelPos: [-32.5, 4.8, 0]
        },
        {
            id: 'pltcm_shear1',
            areaId: 'pltcm_entry_area',
            name: '上段 #1 ギロチンシャー（クロップせん断）',
            enName: 'Upper #1 Guillotine Crop Shear',
            shortName: '上段 #1 ギロチンシャー',
            description: '斜めレーキ角付き上刃と油圧板押さえビームを備えた門形ギロチンシャー。溶接前にコイル先尾端を直角高精度に切断します。',
            specs: [{ label: '形式', value: '油圧直動式ギロチンシャー（スクラップシュート付）' }],
            actions: [
                { key: 'shear1Cut', label: '#1ギロチン上刃下降', min: 0, max: 1, step: 0.05, presets: [{ name: '上死点', value: 0 }, { name: 'せん断', value: 1 }] }
            ],
            cameraPos: [-29.0, 5.2, 6.2],
            cameraTarget: [-29.8, 3.6, 0],
            labelPos: [-29.8, 4.9, 0]
        },
        {
            id: 'pltcm_por2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 ペイオフリール（先端位置決め/ピラー/ピンチ付）',
            enName: 'Lower #2 Pay-Off Reel',
            shortName: '下段 #2 POR',
            description: '下段1Fラインに配置された第2ペイオフリール。コイル挿入後に先端回転位置決め→口出しピラー剥離→上下ピンチロール送板を行います。',
            specs: [
                { label: '配置', value: '下段1F側 (X=-32.2m, Y=1.25m)' },
                { label: '付帯機構', value: '先端支持・スナバー・口出しピラー・上下ピンチロール' }
            ],
            actions: [
                { key: 'por2Peeler', label: '#2 口出しピラー進入', min: 0, max: 1, step: 0.05 },
                { key: 'por2Pinch', label: '#2 ピンチロール圧着', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [-31.0, 2.8, 6.6],
            cameraTarget: [-32.2, 1.25, 0],
            labelPos: [-32.2, 2.4, 0]
        },
        {
            id: 'pltcm_proc2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 プロセッサー（ベンディング＆レベラー露出型）',
            enName: 'Lower #2 Entry Processor',
            shortName: '下段 #2 プロセッサー',
            description: '下段ラインのコイル先尾端反り矯正および通板ガイドを担当する露出多ロール式プロセッサーです。',
            specs: [{ label: '構成', value: 'オープンサイド5本レベラー＋ピンチロール' }],
            cameraPos: [-28.8, 2.8, 6.2],
            cameraTarget: [-29.8, 1.35, 0],
            labelPos: [-29.8, 2.5, 0]
        },
        {
            id: 'pltcm_shear2',
            areaId: 'pltcm_entry_area',
            name: '下段 #2 ギロチンシャー（クロップせん断）',
            enName: 'Lower #2 Guillotine Crop Shear',
            shortName: '下段 #2 ギロチンシャー',
            description: '下段#2ライン用の油圧直動式ギロチンシャー。上下刃噛み合わせで後行コイル先端を直切します。',
            specs: [{ label: '形式', value: '傾斜上刃ギロチンシャー' }],
            actions: [
                { key: 'shear2Cut', label: '#2ギロチン上刃下降', min: 0, max: 1, step: 0.05, presets: [{ name: '上死点', value: 0 }, { name: 'せん断', value: 1 }] }
            ],
            cameraPos: [-27.0, 2.8, 6.0],
            cameraTarget: [-27.8, 1.35, 0],
            labelPos: [-27.8, 2.6, 0]
        },
        {
            id: 'pltcm_welder',
            areaId: 'pltcm_entry_area',
            name: '合流後方 溶接機（レーザー／フラッシュバットウェルダー）',
            enName: 'Strip Welder (Post-Merge)',
            shortName: '溶接機',
            description: '上下2ライン合流デフレクターの直後に配置。門形油圧クランプ・走行溶接ヘッド・トランスを備え、先行材（例：広幅厚板）と後行材（狭幅薄板）を完全接合します。',
            specs: [
                { label: '接合能力', value: '異板幅(960⇔1300mm)・異板厚(2.4⇔3.6mm)溶接対応' },
                { label: '溶接サイクル', value: '入側停止 約35〜45秒（下流はルーパー吐出で連続運転）' }
            ],
            actions: [
                { key: 'welderActive', label: '溶接火花＆クランプ試験', min: 0, max: 1, step: 0.1, presets: [{ name: '待機', value: 0 }, { name: '溶接アークON', value: 1 }] }
            ],
            cameraPos: [-24.5, 4.2, 6.8],
            cameraTarget: [-24.5, 2.2, 0],
            labelPos: [-24.5, 4.0, 0]
        },

        // ============================================================
        // 2. 地下ルーパー(4/2/4)・ブライドル・2F酸洗/トリマー
        // ============================================================
        {
            id: 'pltcm_bridle1',
            areaId: 'pltcm_pickling_area',
            name: '#1 ブライドルロール（溶接機出側）',
            enName: '#1 Bridle Roll Unit (Welder Exit)',
            shortName: '#1 ブライドル',
            description: '溶接機出側に配置された多連S字巻き付け張力制御ロール。入側地下ルーパーへ安定したバックテンションを与えて引き込みます。',
            specs: [{ label: '配置', value: '溶接機出側 / 3ロールS字構成' }],
            cameraPos: [-22.4, 3.6, 5.8],
            cameraTarget: [-22.4, 2.2, 0],
            labelPos: [-22.4, 3.3, 0]
        },
        {
            id: 'pltcm_looper_entry',
            areaId: 'pltcm_pickling_area',
            name: '入側横ルーパー（B1F地下・4ストランド構成）',
            enName: 'Entry Horizontal Looper (4-Strand Underground)',
            shortName: '入側横ルーパー(4層)',
            description: 'B1F地下ピット内に4ストランド（2連可動キャリッジ往復＝4本の帯鋼パス）で大容量貯蔵し、出口の立上りデフロールを経て2F相当の酸洗ステージへ送ります。',
            specs: [
                { label: '構造/配置', value: 'B1F地下ピット(Y=-3.4〜-0.8m) / 4ストランド' },
                { label: '役割', value: '溶接停止中に帯鋼を払い出し2F酸洗・TCMを無停止維持' }
            ],
            floorContext: 'basement',
            actions: [
                { key: 'looperEntryPos', label: '入側キャリッジ貯蔵位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [-16.0, 2.2, 9.5],
            cameraTarget: [-16.0, -1.8, 0],
            labelPos: [-16.0, -0.5, 0]
        },
        {
            id: 'pltcm_bridle2',
            areaId: 'pltcm_pickling_area',
            name: '#2 ブライドルロール（2F テンションレベラー入側）',
            enName: '#2 Bridle Roll Unit (TL Entry)',
            shortName: '#2 ブライドル',
            description: '地下ルーパー出口から2F高架デッキへ立ち上がった帯鋼を受け、テンションレベラー入側へ高張力を発生させます。',
            specs: [{ label: '配置', value: '2F高架デッキ (Y=4.6m)' }],
            cameraPos: [-10.2, 6.2, 6.0],
            cameraTarget: [-10.2, 4.6, 0],
            labelPos: [-10.2, 5.8, 0]
        },
        {
            id: 'pltcm_tension_leveler',
            areaId: 'pltcm_pickling_area',
            name: 'テンションレベラー（2F・スケールブレーカー）',
            enName: 'Tension Leveler / Scale Breaker (2F)',
            shortName: 'テンションレベラー',
            description: '2F高架上に配置。小径ワークロール＆バックアップロールの交互曲げ延伸により、酸化スケールにクラックを入れて酸洗効率を高めると同時に平坦度を矯正します。',
            specs: [{ label: 'ロール構成', value: '露出フレーム・小径ワークロール＋バックアップロール群' }],
            cameraPos: [-8.4, 6.4, 6.2],
            cameraTarget: [-8.4, 4.6, 0],
            labelPos: [-8.4, 6.0, 0]
        },
        {
            id: 'pltcm_bridle3',
            areaId: 'pltcm_pickling_area',
            name: '#3 ブライドルロール（2F テンションレベラー出側）',
            enName: '#3 Bridle Roll Unit (TL Exit)',
            shortName: '#3 ブライドル',
            description: 'テンションレベラー出側で延伸張力を完結させ、低張力域となる酸洗タンク群へ安定供給します。',
            specs: [{ label: '配置', value: '2F高架デッキ (Y=4.6m)' }],
            cameraPos: [-6.6, 6.2, 6.0],
            cameraTarget: [-6.6, 4.6, 0],
            labelPos: [-6.6, 5.8, 0]
        },
        {
            id: 'pltcm_pickling',
            areaId: 'pltcm_pickling_area',
            name: '酸洗タンク群＆熱風ドライヤー（2F高架）',
            enName: 'Pickling Tanks (#1-#3), Rinse & Dryer (2F)',
            shortName: '酸洗タンク・ドライヤー',
            description: '2F高架デッキ上に配置された#1〜#3塩酸槽・リンスタンク・槽間スクイーズロール・熱風ドライヤー一式。表面の酸化スケールを完全除去・乾燥します。',
            specs: [{ label: '槽構成', value: '2Fデッキ配置 / 塩酸槽3基＋水洗＋熱風ドライヤー' }],
            cameraPos: [-0.5, 7.0, 9.5],
            cameraTarget: [-0.5, 4.8, 0],
            labelPos: [-0.5, 6.3, 0]
        },
        {
            id: 'pltcm_pickling_fume',
            areaId: 'pltcm_pickling_area',
            name: '酸洗・ドライヤー上部 蒸気＆酸洗ヒュームファン',
            enName: 'Pickling Vapor & Fume Exhaust Fan',
            shortName: '酸洗ヒュームファン',
            description: '酸洗槽〜出側熱風ドライヤー上部から立ち昇る酸性蒸気・水蒸気を排気フード・FRPダクトで吸引し、スクラバーへ送る回転インペラ付排風機です。',
            specs: [{ label: '排気系', value: 'FRPフード＋耐酸ダクト＋遠心ヒュームファン' }],
            cameraPos: [3.5, 8.5, 7.5],
            cameraTarget: [3.0, 6.6, 0],
            labelPos: [3.2, 7.8, 0]
        },
        {
            id: 'pltcm_bridle4',
            areaId: 'pltcm_pickling_area',
            name: '#4 ブライドルロール（2F 酸洗タンク出側）',
            enName: '#4 ブライドルロール (Pickling Exit)',
            shortName: '#4 ブライドル',
            description: '酸洗タンク・ドライヤー出側で張力を引き取り、デフロールを介して地下の中間横ルーパーへ導きます。',
            specs: [{ label: '配置', value: '2F高架デッキ終端 (Y=4.6m)' }],
            cameraPos: [5.8, 6.2, 5.8],
            cameraTarget: [5.8, 4.6, 0],
            labelPos: [5.8, 5.8, 0]
        },
        {
            id: 'pltcm_looper_mid',
            areaId: 'pltcm_pickling_area',
            name: '中間横ルーパー（B1F地下・2ストランド構成）',
            enName: 'Center Horizontal Looper (2-Strand Underground)',
            shortName: '中間横ルーパー(2層)',
            description: '2F酸洗出口から地下ピットへ下降し、2ストランド（1往復）で酸洗セクションと2Fトリマー間の微小な速度差を吸収し、出口で再び2Fへ上がります。',
            specs: [{ label: '構造/配置', value: 'B1F地下ピット(Y=-2.6〜-1.0m) / 2ストランド' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperMidPos', label: '中間ルーパー位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [9.0, 1.8, 8.2],
            cameraTarget: [9.0, -1.5, 0],
            labelPos: [9.0, -0.5, 0]
        },
        {
            id: 'pltcm_bridle5',
            areaId: 'pltcm_pickling_area',
            name: '#5 ブライドルロール（2F ノッチャー入側）',
            enName: '#5 Bridle Roll Unit (Notcher Entry)',
            shortName: '#5 ブライドル',
            description: '中間ルーパーから2Fトリマーデッキへ上昇した帯鋼を受け、ノッチャー・トリマー入側のパス張力を一定に保ちます。',
            specs: [{ label: '配置', value: '2Fトリマーデッキ入側 (Y=4.6m)' }],
            cameraPos: [12.4, 6.2, 5.8],
            cameraTarget: [12.4, 4.6, 0],
            labelPos: [12.4, 5.8, 0]
        },
        {
            id: 'pltcm_notcher',
            areaId: 'pltcm_pickling_area',
            name: 'ノッチャー（2F・C型油圧幅段差切欠装置）',
            enName: 'Hydraulic Edge Notcher (2F)',
            shortName: 'ノッチャー',
            description: 'C型油圧プレスフレームと幅方向位置決めボールねじスライド・上下パンチダイスを備え、溶接点前後の板幅段差（広幅→狭幅）を円滑に切り欠きます。',
            specs: [{ label: '構造', value: '左右C型プレスパンチ＋幅調整ボールねじガイド' }],
            cameraPos: [14.0, 6.3, 5.8],
            cameraTarget: [14.0, 4.6, 0],
            labelPos: [14.0, 6.0, 0]
        },
        {
            id: 'pltcm_trimmer',
            areaId: 'pltcm_pickling_area',
            name: 'サイドトリマー＆スクラップチョッパー（2F）',
            enName: 'Side Trimmer & Scrap Chopper (2F)',
            shortName: 'サイドトリマー',
            description: '左右独立スライド式アーバーハウジングに上下噛み合い円盤丸刃を備え、目標製品幅へ両耳切断します。切り落とした耳屑は下部のスクラップチョッパードラムで細断・排出します。',
            specs: [
                { label: '構成', value: '上下噛合回転丸刃アーバー＋スクラップシュート＆チョッパー' }
            ],
            cameraPos: [16.0, 6.3, 6.2],
            cameraTarget: [16.0, 4.6, 0],
            labelPos: [16.0, 6.0, 0]
        },
        {
            id: 'pltcm_bridle6',
            areaId: 'pltcm_pickling_area',
            name: '#6 ブライドルロール（2F トリマー出側）',
            enName: '#6 Bridle Roll Unit (Trimmer Exit)',
            shortName: '#6 ブライドル',
            description: 'トリマー出側で帯鋼を安定引抜きし、デフロールを経由して地下の出側横ルーパー（4ストランド）へ送り込みます。',
            specs: [{ label: '配置', value: '2Fトリマーデッキ出側 (Y=4.6m)' }],
            cameraPos: [17.8, 6.2, 5.8],
            cameraTarget: [17.8, 4.6, 0],
            labelPos: [17.8, 5.8, 0]
        },
        {
            id: 'pltcm_looper_pre_tcm',
            areaId: 'pltcm_pickling_area',
            name: '出側横ルーパー（TCM前・B1F地下・4ストランド構成）',
            enName: 'Delivery / Pre-TCM Horizontal Looper (4-Strand Underground)',
            shortName: '出側横ルーパー(4層)',
            description: '2Fトリマー出口からB1F地下ピットへ下降する4ストランド大容量ルーパー。酸洗・トリマー側とTCM圧延側の速度差を吸収し、出口立上りで1FのTCM入側へ連続供給します。',
            specs: [{ label: '構造/配置', value: 'B1F地下ピット(Y=-3.4〜-0.8m) / 4ストランド' }],
            floorContext: 'basement',
            actions: [
                { key: 'looperPreTcmPos', label: '出側キャリッジ位置', min: 0.05, max: 0.95, step: 0.02 }
            ],
            cameraPos: [22.5, 2.2, 9.5],
            cameraTarget: [22.5, -1.8, 0],
            labelPos: [22.5, -0.5, 0]
        },

        // ============================================================
        // 3. IH・TCM 6Hi 5スタンド・ロール交換・計測・クーラント
        // ============================================================
        {
            id: 'pltcm_ih',
            areaId: 'pltcm_tcm_area',
            name: 'IH 誘導加熱装置（高周波水冷コイル式）',
            enName: 'Induction Heater (IH)',
            shortName: 'IH誘導加熱',
            description: '水冷銅管ヘリカルソレノイドコイルと電磁鋼板コアにより、TCM直前で高強度鋼板を非接触急速予熱し圧延荷重を低減します。',
            specs: [{ label: '構成', value: '水冷銅巻線コイル＋高周波整合盤＋冷却ホース' }],
            cameraPos: [28.0, 3.6, 5.8],
            cameraTarget: [28.0, 1.65, 0],
            labelPos: [28.0, 3.0, 0]
        },
        {
            id: 'pltcm_bridle7',
            areaId: 'pltcm_tcm_area',
            name: '#7 ブライドルロール（TCM入側テンション発生）',
            enName: '#7 Bridle Roll Unit (TCM Entry)',
            shortName: '#7 ブライドル',
            description: 'TCM第1スタンド入側直前に配置された高張力ブライドル。F1バイトに必要な高い入側後方張力を確立します。',
            specs: [{ label: '配置', value: '1F TCM入側 (X=29.6m)' }],
            cameraPos: [29.6, 3.6, 5.8],
            cameraTarget: [29.6, 1.65, 0],
            labelPos: [29.6, 3.0, 0]
        },
        {
            id: 'pltcm_tcm',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 6Hi 5スタンド連続冷間圧延機（ベンダー・シフト・上下圧下）',
            enName: '6-Hi 5-Stand Tandem Cold Mill (F1-F5)',
            shortName: 'TCM 6Hi 5STD',
            description: '上下WR・上下IMR・上下BURの6Hi構成×5スタンド。「ハウジング透過」ONで内部のWR/IMRベンダー、IMR/WRシフト機構、下側油圧圧下シリンダー、上側パスライン調整（ロッカープレート＋ウェッジ）を立体視できます。',
            specs: [
                { label: 'スタンド構成', value: '6Hi × 5スタンド (WR / IMR / BUR)' },
                { label: '内部アクチュエータ', value: 'WR/IMRベンダー・IMR/WRシフト・下側油圧圧下・上側ウェッジ/ロッカー' }
            ],
            insideMill: true,
            actions: [
                { key: 'tcmHydRollGap', label: '下側油圧圧下リフト', min: 0, max: 1, step: 0.05 },
                { key: 'tcmImrShift', label: 'IMR 軸方向シフト量', min: -1, max: 1, step: 0.05 },
                { key: 'tcmWrShift', label: 'WR 軸方向シフト量', min: -1, max: 1, step: 0.05 },
                { key: 'tcmBender', label: 'WR/IMR ベンダー加圧', min: -1, max: 1, step: 0.05 },
                { key: 'tcmPasslineWedge', label: '上側ウェッジ＆ロッカー調整', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [36.4, 3.8, 7.6],
            cameraTarget: [36.4, 1.9, 0],
            labelPos: [36.4, 4.1, 0]
        },
        {
            id: 'pltcm_tcm_drives',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 主機駆動装置群（電動機・ピニオン・スピンドル）',
            enName: 'TCM Main Drive Motors & Spindles',
            shortName: 'TCM駆動装置群',
            description: 'F1〜F5各スタンドを駆動側（Z<0）から高精度同期駆動する冷却フィン付大出力ACモーター・ギヤボックス・自在継手スピンドル群です。',
            specs: [{ label: '総合出力', value: '合計 28,000 kW クラス' }],
            cameraPos: [36.4, 5.2, -9.2],
            cameraTarget: [36.4, 1.5, -3.5],
            labelPos: [36.4, 2.8, -4.4]
        },
        {
            id: 'pltcm_tcm_roll_changer',
            areaId: 'pltcm_tcm_area',
            name: 'TCM ロール交換台車＆プッシュプラー（操作側）',
            enName: 'TCM Roll Changing Car & Push-Puller',
            shortName: 'ロール交換台車/プッシュプラー',
            description: 'TCM前面（Z>0）の軌条上を走行する多段ロール交換台車と、ハウジング内からWR/IMRチョックを押出・引抜する油圧プッシュプラー機構です。',
            specs: [{ label: '機能', value: 'X走行位置決め＋Zプッシュプラー抜換ストローク' }],
            actions: [
                { key: 'rollChangerStand', label: '交換台車スタンド移動(F1-F5)', min: 0, max: 1, step: 0.05 },
                { key: 'pushPullerExt', label: 'プッシュプラー押出/引抜', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [36.4, 3.2, 9.2],
            cameraTarget: [36.4, 1.2, 3.2],
            labelPos: [36.4, 2.2, 3.4]
        },
        {
            id: 'pltcm_thickness_gauges',
            areaId: 'pltcm_tcm_area',
            name: 'TCM X線板厚計群（1STD入側・1STD出側・4STD出側・5STD出側）',
            enName: 'X-Ray Thickness Gauges (F1-In/Out, F4-Out, F5-Out)',
            shortName: '板厚計(4箇所)',
            description: '1STD入側・1STD出側（FF/FB-AGC用）・4STD出側・5STD出側（最終製品厚保証用）の4箇所に配置されたC型フレームX線板厚計群です。',
            specs: [{ label: '設置位置', value: '1STD入側 / 1STD出側 / 4STD出側 / 5STD出側（計4基）' }],
            cameraPos: [36.4, 3.8, 6.2],
            cameraTarget: [36.4, 2.1, 0],
            labelPos: [31.6, 2.9, 0.8]
        },
        {
            id: 'pltcm_tension_meters',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 張力計ロール群（ミル入側・STD間×4・ミル出側）',
            enName: 'Tensiometer Rolls (Mill Entry / Inter-Stand / Exit)',
            shortName: '張力計(6箇所)',
            description: 'ミル入側、各スタンド間（F1-F2 / F2-F3 / F3-F4 / F4-F5）、およびミル出側の計6箇所で帯鋼実張力をロードセル計測します。',
            specs: [{ label: '設置位置', value: 'ミル入側 + STD間4基 + ミル出側（計6基）' }],
            cameraPos: [36.4, 2.8, 5.2],
            cameraTarget: [36.4, 1.4, 0],
            labelPos: [35.4, 1.2, 0.9]
        },
        {
            id: 'pltcm_shape_rolls',
            areaId: 'pltcm_tcm_area',
            name: 'TCM 形状計ロール群（1STD出側・5STD出側）',
            enName: 'Shape Meter Rolls (F1-Exit & F5-Exit)',
            shortName: '形状計ロール(2箇所)',
            description: '多分割ローター内蔵センサーにより板幅方向張力分布（I-unit）を計測する形状計ロール。1STD出側と5STD出側の2箇所に配置しています。',
            specs: [{ label: '設置位置', value: '1STD出側 / 5STD出側（計2基）' }],
            cameraPos: [42.0, 2.8, 5.2],
            cameraTarget: [42.0, 1.6, 0],
            labelPos: [42.2, 2.5, 0.7]
        },
        {
            id: 'pltcm_tcm_coolant_sys',
            areaId: 'pltcm_tcm_area',
            name: 'TCM クーラント装置（S1/S2/リターンタンク・ポンプ・板＆ロール噴射）',
            enName: 'TCM Coolant System (S1/S2/Return Tanks, Pumps & Sprays)',
            shortName: 'クーラント装置',
            description: 'B1F地下ピットにリターンタンク・リターンポンプ・S1タンク（F1-F2系）・S2タンク（F3-F5系）・スプレーポンプを配置し、各スタンドのロールと板表面へ噴射しています。',
            specs: [
                { label: 'タンク/ポンプ', value: 'リターンタンク＋リターンポンプ＋S1/S2タンク＋スプレーポンプ' },
                { label: '噴射対象', value: 'F1〜F5上下ロールバイト ＋ 板（ストリップ）表裏直接噴射' }
            ],
            floorContext: 'basement',
            cameraPos: [36.4, 2.0, 9.5],
            cameraTarget: [36.4, -2.5, 2.5],
            labelPos: [36.4, -2.2, 3.0]
        },
        {
            id: 'pltcm_tcm_fume',
            areaId: 'pltcm_tcm_area',
            name: 'TCM ミル上部 クーラント蒸気＆排煙ヒュームファン',
            enName: 'TCM Overhead Coolant Mist & Fume Fan',
            shortName: 'ミル上部ヒュームファン',
            description: '圧延熱で発生するクーラント蒸気をTCM 5スタンド上部の排気フードから吸引し、回転インペラ付ヒュームファン＆排気スタックで連続排煙します。',
            specs: [{ label: '装置', value: 'F1〜F5連結フード＋集合ダクト＋シロッコヒュームファン' }],
            cameraPos: [36.4, 7.6, 8.8],
            cameraTarget: [36.4, 5.4, 0],
            labelPos: [36.4, 6.4, 0]
        },

        // ============================================================
        // 4. ロータリーシャー・カローゼルTR・検査台/POR・出側クレーン
        // ============================================================
        {
            id: 'pltcm_flying_shear',
            areaId: 'pltcm_delivery_area',
            name: '出側ロータリーシャー（回転ドラム走間切断機）',
            enName: 'Delivery Rotary Drum Flying Shear',
            shortName: '出側ロータリーシャー',
            description: '上下1対の切欠き回転ドラム外周に対向ロータリーナイフ刃とタイミングギアを備え、高速連続通板を止めずに走間切断します。',
            specs: [{ label: '形式', value: '上下対向回転ドラム・ロータリーナイフシャー' }],
            actions: [
                { key: 'flyingShearCut', label: 'ロータリードラム回転位相差', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [43.2, 3.4, 5.8],
            cameraTarget: [43.2, 1.65, 0],
            labelPos: [43.2, 2.9, 0]
        },
        {
            id: 'pltcm_carousel_tr',
            areaId: 'pltcm_delivery_area',
            name: '出側カローゼルテンションリール（先端支持・スナバー・ベルトラッパー付）',
            enName: 'Delivery Carousel TR (Outboard Support, Snubber & Belt Wrapper)',
            shortName: '出側カローゼルTR',
            description: '上流（シャー）側の巻取位置（ベルトラッパー・先端支持・スナバーロール装備）から逆方向へ180°旋回し、下流コイルカー側へ切り替えて無停止連続巻取りを行います。',
            specs: [
                { label: '構成', value: '巻取側(ベルトラッパー/先端支持/スナバー) ⇔ 払出側(コイルカー)' }
            ],
            actions: [
                { key: 'carouselAngle', label: 'カローゼルタレット旋回角', min: 0, max: 1, step: 0.02, presets: [{ name: '位置A(0°)', value: 0 }, { name: '位置B(180°)', value: 1 }] },
                { key: 'trBeltWrap', label: 'ベルトラッパー＆スナバー押付', min: 0, max: 1, step: 0.05 },
                { key: 'trTipSupport', label: 'TR先端支持進退', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [45.8, 4.2, 7.2],
            cameraTarget: [45.6, 1.5, 0],
            labelPos: [45.6, 3.4, 0]
        },
        {
            id: 'pltcm_exit_coil_car',
            areaId: 'pltcm_delivery_area',
            name: '出側昇降式コイルカー（コイルカー側抜取・払出）',
            enName: 'Delivery Elevating Coil Car',
            shortName: '出側コイルカー',
            description: 'カローゼルのコイルカー（払出）側に待機し、油圧シザーでドラム高さに合わせて上昇・抜取り後、検査用PORまたは出側WBコンベヤへ払い出します。',
            specs: [{ label: '機構', value: 'レール走行＋油圧高さ調整サドル' }],
            actions: [
                { key: 'exitCarPos', label: '出側カー横移動位置', min: 0, max: 1, step: 0.02 },
                { key: 'exitCarLift', label: '出側カー油圧昇降高さ', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [47.5, 3.2, 6.8],
            cameraTarget: [47.0, 1.1, 1.2],
            labelPos: [47.0, 2.2, 1.0]
        },
        {
            id: 'pltcm_inspection_por',
            areaId: 'pltcm_delivery_area',
            name: '出側検査用POR（TR反対側・点検払出/巻戻リール）',
            enName: 'Delivery Inspection Pay-Off Reel',
            shortName: '検査用POR',
            description: 'カローゼルTRの反対側（下流端）に配置。検査対象コイルを装着して検査台へ板を送り出し、外観点検完了後に巻き戻して出側WBコンベヤへ渡します。',
            specs: [{ label: '動作', value: '正転板送り点検 → 逆転巻戻し → コイルカー抜取' }],
            cameraPos: [55.0, 3.4, 6.5],
            cameraTarget: [54.2, 1.25, 0],
            labelPos: [54.2, 2.6, 0]
        },
        {
            id: 'pltcm_inspection_table',
            areaId: 'pltcm_delivery_area',
            name: '出側検査台（高照度LED点検テーブル）',
            enName: 'Delivery Strip Inspection Table',
            shortName: '出側検査台',
            description: '検査用PORから引き出された製品帯鋼の表面品質・形状を検査照明下で目視/カメラ点検します。点検後はPORへ戻してコンベヤへ払い出します。',
            specs: [{ label: '構成', value: '検査テーブル＋ピンチ/デフロール＋高照度LEDフード' }],
            cameraPos: [50.8, 3.8, 6.5],
            cameraTarget: [50.8, 1.6, 0],
            labelPos: [50.8, 3.0, 0]
        },
        {
            id: 'pltcm_exit_wb',
            areaId: 'pltcm_delivery_area',
            name: '出側ウォーキングビームコンベヤ（縦横ステップ式）',
            enName: 'Exit Walking Beam Conveyor',
            shortName: '出側WBコンベヤ',
            description: '払い出された製品コイルを載せ、①上昇持上げ → ②前進 → ③下降着座 → ④後退の矩形動作で出側天井クレーンの吊り上げ位置まで搬送します。',
            specs: [{ label: '能力', value: '最大 30 ton / 4相矩形ステップ搬送' }],
            actions: [
                { key: 'exitWbLift', label: '出側WB縦上昇', min: 0, max: 1, step: 0.05 },
                { key: 'exitWbAdv', label: '出側WB横送り', min: 0, max: 1, step: 0.05 }
            ],
            cameraPos: [51.5, 3.8, 8.8],
            cameraTarget: [51.0, 1.0, 3.6],
            labelPos: [51.0, 2.3, 3.6]
        },
        {
            id: 'pltcm_exit_crane',
            areaId: 'pltcm_delivery_area',
            name: '出側天井クレーン（製品コイル払出）',
            enName: 'Exit Overhead Coil Crane',
            shortName: '出側クレーン',
            description: '出側ウォーキングビームコンベヤ終端へ到達した製品コイルを電動Cフックで吊り上げ、次工程／製品置場へ搬出します。',
            specs: [{ label: '定格荷重', value: '40 ton / Cフック吊上搬出' }],
            actions: [
                { key: 'exitCraneX', label: '出側クレーン移動', min: 0, max: 1, step: 0.02 },
                { key: 'exitCraneHoist', label: '出側ホイスト巻上', min: 0, max: 1, step: 0.02 }
            ],
            cameraPos: [54.0, 9.2, 12.5],
            cameraTarget: [53.5, 4.0, 3.6],
            labelPos: [53.5, 8.6, 3.6]
        },

        // ============================================================
        // 5. 2F運転室・電気室制御盤群
        // ============================================================
        {
            id: 'pltcm_pulpit',
            areaId: 'pltcm_control_area',
            name: 'PLTCM 2F中央運転室（パルピット）',
            enName: 'PLTCM 2F Central Operator Pulpit',
            shortName: '2F運転室',
            description: 'TCMおよびライン全体を2階高さから一望できる操作側のガラス張り運転室。マルチ監視モニター・主幹操作デスク・冷房完備。',
            specs: [{ label: '配置', value: '操作側2F高架 (X=35.0m, Y=5.0m, Z=+6.4m)' }],
            cameraPos: [35.0, 5.2, 11.2],
            cameraTarget: [35.0, 2.2, 0.5],
            labelPos: [35.0, 6.2, 6.4]
        },
        {
            id: 'pltcm_elec_room',
            areaId: 'pltcm_control_area',
            name: 'PLTCM 電気室盤群（高圧盤・MCC・PLC・VVVF・計測器盤）',
            enName: 'PLTCM Electrical Room Panels',
            shortName: '電気室盤群',
            description: '駆動側（Z<0）の電気室内に配置された高圧受配電盤・MCC・プロセスPLC・TCM主機VVVF盤・板厚/形状特殊計測器盤です。',
            specs: [{ label: '盤構成', value: '高圧盤・MCC盤・PLC盤・VVVFドライブ盤・計測器盤' }],
            floorContext: 'electrical',
            cameraPos: [35.0, 4.5, -13.5],
            cameraTarget: [35.0, 1.8, -9.2],
            labelPos: [35.0, 3.6, -9.2]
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
