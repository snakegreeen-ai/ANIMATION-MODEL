/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）全機器マスターデータ
 * 5エリア・24主要機器の名称・解説・諸元・カメラ座標・単独動作確認定義を管理する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_AREAS = [
        { id: 'pltcm_entry_trans', name: '1. 入側搬入・ウォーキングビーム', color: '#38bdf8' },
        { id: 'pltcm_dual_entry', name: '2. デュアル入側(2ライン)・溶接機', color: '#60a5fa' },
        { id: 'pltcm_pickling', name: '3. 横ルーパー×3・酸洗・トリマー', color: '#2dd4bf' },
        { id: 'pltcm_tcm', name: '4. IH・TCM 5スタンド連続圧延', color: '#f59e0b' },
        { id: 'pltcm_delivery', name: '5. フライングシャー・カローゼル・検査台', color: '#34d399' }
    ];

    const PLTCM_EQUIPMENT_LIST = [
        // ============================================================
        // 1. 入側搬入・ウォーキングビーム
        // ============================================================
        {
            id: 'pltcm_entry_crane',
            areaId: 'pltcm_entry_trans',
            name: '入側天井クレーン（Cフック/トング付）',
            enName: 'Entry Overhead Coil Crane',
            shortName: '入側クレーン',
            description: 'コイル置場から熱延母材コイルを吊り上げ、入側ウォーキングビームコンベヤの受入サドルへ自動/半自動載置します。',
            specs: [
                { label: '定格吊上荷重', value: '35 ton（電動コイルトング式）' },
                { label: '走行スパン', value: '建屋スパン 22m' }
            ],
            actions: [
                { key: 'craneX', label: 'クレーン横行位置', min: 0, max: 1, step: 0.05, presets: [{ name: '置場側', value: 0 }, { name: 'WB上', value: 1 }] },
                { key: 'craneHoist', label: 'トング巻上高さ', min: 0, max: 1, step: 0.05, presets: [{ name: '下降載置', value: 0 }, { name: '巻上移動', value: 1 }] }
            ],
            cameraPos: [-40.0, 8.5, 11.5],
            cameraTarget: [-35.5, 3.2, 3.0],
            labelPos: [-35.5, 7.0, 2.5]
        },
        {
            id: 'pltcm_entry_wb',
            areaId: 'pltcm_entry_trans',
            name: '入側ウォーキングビームコンベヤ',
            enName: 'Entry Walking Beam Conveyor',
            shortName: '入側WBコンベヤ',
            description: 'クレーンから受け取った母材コイルを油圧昇降・前進ビームによって1ピッチずつ間欠搬送し、#1/#2コイルカー待機位置へ供給します。',
            specs: [
                { label: '搬送能力', value: '最大 30 ton × 4コイル待機' },
                { label: '駆動方式', value: '油圧昇降＋油圧水平トラバース' }
            ],
            actions: [
                { key: 'wbLift', label: 'WB昇降ストローク', min: 0, max: 1, step: 0.05, presets: [{ name: '下降', value: 0 }, { name: '上昇', value: 1 }] },
                { key: 'wbAdv', label: 'WB前進ステップ', min: 0, max: 1, step: 0.05, presets: [{ name: '後端', value: 0 }, { name: '前進端', value: 1 }] }
            ],
            cameraPos: [-39.0, 4.5, 9.5],
            cameraTarget: [-34.5, 1.0, 2.2],
            labelPos: [-34.8, 2.2, 3.8]
        },
        {
            id: 'pltcm_entry_cars',
            areaId: 'pltcm_entry_trans',
            name: '入側コイルカー（#1 / #2 POR装入台車）',
            enName: 'Entry Coil Cars (#1 & #2)',
            shortName: '入側コイルカー×2',
            description: '入側ウォーキングビーム先端からコイルを受け取り、#1 POR および #2 POR の拡張ドラム軸心へ高さを合わせて挿入します。',
            specs: [
                { label: '構成', value: '2台（#1ライン用 / #2ライン用）' },
                { label: '機構', value: 'ピットレール走行＋油圧昇降クレードル' }
            ],
            actions: [
                { key: 'car1Pos', label: '#1 コイルカー挿入', min: 0, max: 1, step: 0.05, presets: [{ name: 'WB側', value: 0 }, { name: 'POR#1装入', value: 1 }] },
                { key: 'car2Pos', label: '#2 コイルカー挿入', min: 0, max: 1, step: 0.05, presets: [{ name: 'WB側', value: 0 }, { name: 'POR#2装入', value: 1 }] }
            ],
            cameraPos: [-34.5, 3.8, 7.5],
            cameraTarget: [-31.5, 0.9, 1.0],
            labelPos: [-31.5, 1.4, 3.4]
        },

        // ============================================================
        // 2. デュアル入側(2ライン)・溶接機
        // ============================================================
        {
            id: 'pltcm_por1',
            areaId: 'pltcm_dual_entry',
            name: '#1 ペイオフリール（POR #1）',
            enName: '#1 Pay-Off Reel (Line 1)',
            shortName: '#1 POR',
            description: '2ライン入側構成の第1巻戻機。一方が連続通板している間に、待機側へ次コイルを装入して切替準備を行います。',
            specs: [{ label: 'ドラム径 / 最大質量', value: 'φ610 mm / 30 ton' }],
            cameraPos: [-33.5, 3.4, -5.2],
            cameraTarget: [-31.0, 1.2, -1.85],
            labelPos: [-31.0, 2.5, -1.85]
        },
        {
            id: 'pltcm_por2',
            areaId: 'pltcm_dual_entry',
            name: '#2 ペイオフリール（POR #2）',
            enName: '#2 Pay-Off Reel (Line 2)',
            shortName: '#2 POR',
            description: '2ライン入側構成の第2巻戻機。#1 PORと交互にコイルを供給し、ダウンタイムを最小化します。',
            specs: [{ label: 'ドラム径 / 最大質量', value: 'φ610 mm / 30 ton' }],
            cameraPos: [-33.5, 3.4, 5.2],
            cameraTarget: [-31.0, 1.2, 1.85],
            labelPos: [-31.0, 2.5, 1.85]
        },
        {
            id: 'pltcm_proc1',
            areaId: 'pltcm_dual_entry',
            name: '#1 プロセッサー（口出し・レベラー）',
            enName: '#1 Entry Coil Processor',
            shortName: '#1 プロセッサー',
            description: '#1 PORからコイル先端を剥離し、曲げ癖を矯正してシャーへ送り込む口出し・レベラーユニットです。',
            specs: [{ label: '機能', value: 'ピーラー＋ピンチロール＋5本矯正ロール' }],
            cameraPos: [-29.8, 3.2, -4.8],
            cameraTarget: [-28.0, 1.5, -1.85],
            labelPos: [-28.0, 2.4, -1.85]
        },
        {
            id: 'pltcm_proc2',
            areaId: 'pltcm_dual_entry',
            name: '#2 プロセッサー（口出し・レベラー）',
            enName: '#2 Entry Coil Processor',
            shortName: '#2 プロセッサー',
            description: '#2 POR側のコイル先端剥離・曲げ癖矯正を行う口出しユニットです。',
            specs: [{ label: '機能', value: 'ピーラー＋ピンチロール＋5本矯正ロール' }],
            cameraPos: [-29.8, 3.2, 4.8],
            cameraTarget: [-28.0, 1.5, 1.85],
            labelPos: [-28.0, 2.4, 1.85]
        },
        {
            id: 'pltcm_shear1',
            areaId: 'pltcm_dual_entry',
            name: '#1 入側クロップシャー',
            enName: '#1 Entry Crop Shear',
            shortName: '#1 入側シャー',
            description: '#1 ラインの先行コイル尻端・後行コイル先端を溶接に適した直角断面へ切断する油圧ギロチンシャーです。',
            specs: [{ label: '切断板厚', value: '1.6 ～ 6.0 mm（熱延材）' }],
            actions: [
                { key: 'shear1Cut', label: 'シャー刃上下ストローク', min: 0, max: 1, step: 0.05, presets: [{ name: '上端開放', value: 0 }, { name: '切断', value: 1 }] }
            ],
            cameraPos: [-26.8, 3.2, -4.6],
            cameraTarget: [-25.2, 1.5, -1.85],
            labelPos: [-25.2, 2.5, -1.85]
        },
        {
            id: 'pltcm_shear2',
            areaId: 'pltcm_dual_entry',
            name: '#2 入側クロップシャー',
            enName: '#2 入側クロップシャー',
            shortName: '#2 入側シャー',
            description: '#2 ライン側のコイル先後端を直角切断する油圧クロップシャーです。',
            specs: [{ label: '切断板厚', value: '1.6 ～ 6.0 mm（熱延材）' }],
            actions: [
                { key: 'shear2Cut', label: 'シャー刃上下ストローク', min: 0, max: 1, step: 0.05, presets: [{ name: '上端開放', value: 0 }, { name: '切断', value: 1 }] }
            ],
            cameraPos: [-26.8, 3.2, 4.6],
            cameraTarget: [-25.2, 1.5, 1.85],
            labelPos: [-25.2, 2.5, 1.85]
        },
        {
            id: 'pltcm_welder',
            areaId: 'pltcm_dual_entry',
            name: 'レーザー／フラッシュバット溶接機',
            enName: 'Flash-Butt / Laser Strip Welder',
            shortName: '溶接機',
            description: '#1/#2の合流点に配置され、先行コイル尻端と後行コイル先端を突き合わせて高強度溶接し、連続ラインとして繋ぎます。',
            specs: [
                { label: '溶接方式', value: '高出力レーザー / フラッシュバット溶接' },
                { label: '溶接サイクル', value: '約 45 秒（クランプ〜溶接〜ビード削り）' }
            ],
            actions: [
                { key: 'welderActive', label: '溶接クランプ＆アークテスト', min: 0, max: 1, step: 1, presets: [{ name: '待機', value: 0 }, { name: 'クランプ溶接', value: 1 }] }
            ],
            cameraPos: [-24.5, 3.6, 5.2],
            cameraTarget: [-22.5, 1.6, 0],
            labelPos: [-22.5, 3.1, 0]
        },

        // ============================================================
        // 3. 横ルーパー×3・酸洗・トリマー
        // ============================================================
        {
            id: 'pltcm_looper_entry',
            areaId: 'pltcm_pickling',
            name: '入側横ルーパー（水平多段アキュムレータ）',
            enName: 'Entry Horizontal Strip Looper',
            shortName: '入側横ルーパー',
            description: '水平レール上を移動するルーパーカーにより帯鋼を多段貯蔵。溶接機停止中もルーパーカーが前進して帯鋼を吐き出し、酸洗・TCMの連続運転を維持します。',
            specs: [
                { label: '貯蔵長', value: '最大 350 m（溶接停止 60秒以上吸収可能）' }
            ],
            actions: [
                { key: 'looperEntryPos', label: '入側ルーパーカー位置 (0:吐出端 ～ 1:満貯蔵)', min: 0, max: 1, step: 0.02, presets: [{ name: '吐出(縮)', value: 0 }, { name: '満貯蔵(伸)', value: 1 }] }
            ],
            cameraPos: [-16.0, 5.2, 8.8],
            cameraTarget: [-15.5, 1.4, 0],
            labelPos: [-15.5, 2.6, 0]
        },
        {
            id: 'pltcm_tension_leveler',
            areaId: 'pltcm_pickling',
            name: 'テンションレベラー（スケールブレーカー）',
            enName: 'Tension Leveller / Scale Breaker',
            shortName: 'テンションレベラー',
            description: '酸洗前に高張力と繰り返し曲げを与え、熱延黒皮（酸化スケール）に微細クラックを入れて酸洗効率を大幅に向上させます。',
            specs: [{ label: '伸び率', value: '0.5 ～ 2.5 %（マルチロール曲げ）' }],
            cameraPos: [-11.2, 3.2, 4.6],
            cameraTarget: [-9.5, 1.6, 0],
            labelPos: [-9.5, 2.7, 0]
        },
        {
            id: 'pltcm_pickling',
            areaId: 'pltcm_pickling',
            name: '酸洗タンク群（塩酸槽#1〜#3＋リンス・ドライヤ）',
            enName: 'Pickling Tanks (#1-#3) & Rinse/Dryer',
            shortName: '酸洗タンク群',
            description: '加熱塩酸を循環させた3槽の密閉式乱流酸洗タンクでスケールを完全溶解し、続く水洗リンス槽と熱風ドライヤで清浄・乾燥します。',
            specs: [
                { label: '構成', value: '酸洗槽3基＋絞液ロール＋多段水洗槽＋熱風ドライヤ' },
                { label: '酸液温度', value: '80 ～ 85 ℃（FRP排気ダクト完備）' }
            ],
            cameraPos: [-1.5, 5.0, 9.8],
            cameraTarget: [-1.5, 1.5, 0],
            labelPos: [-1.5, 3.2, 0]
        },
        {
            id: 'pltcm_looper_mid',
            areaId: 'pltcm_pickling',
            name: '中間横ルーパー',
            enName: 'Center Horizontal Looper',
            shortName: '中間横ルーパー',
            description: '酸洗セクションとトリマー・TCM間の速度差や幅替え待ちを吸収する水平ルーパー装置です。',
            specs: [{ label: '貯蔵長', value: '最大 180 m' }],
            actions: [
                { key: 'looperMidPos', label: '中間ルーパーカー位置', min: 0, max: 1, step: 0.02, presets: [{ name: '縮', value: 0 }, { name: '伸', value: 1 }] }
            ],
            cameraPos: [7.8, 4.4, 7.2],
            cameraTarget: [7.8, 1.4, 0],
            labelPos: [7.8, 2.5, 0]
        },
        {
            id: 'pltcm_notcher_trimmer',
            areaId: 'pltcm_pickling',
            name: 'ノッチャ＋サイドトリマー（スクラップチョッパ付）',
            enName: 'Notcher & Side Trimmer with Scrap Chopper',
            shortName: 'ノッチャ+トリマー',
            description: '溶接部での板幅段差を滑らかに切り欠くノッチャと、円盤刃で両耳を所定製品幅へ連続トリミングするサイドトリマーです。',
            specs: [
                { label: '板幅範囲', value: '600 ～ 1,650 mm' },
                { label: '耳屑処理', value: 'デュアルロータリースクラップチョッパ' }
            ],
            cameraPos: [12.5, 3.4, 4.8],
            cameraTarget: [12.5, 1.6, 0],
            labelPos: [12.5, 2.8, 0]
        },
        {
            id: 'pltcm_looper_pre_tcm',
            areaId: 'pltcm_pickling',
            name: '出側前横ルーパー（TCM直前バッファ）',
            enName: 'Pre-TCM Horizontal Looper',
            shortName: 'TCM前横ルーパー',
            description: 'サイドトリマー通過後、TCM 5スタンド圧延機へ入る直前の張力・速度変動を安定化する水平ルーパーです。',
            specs: [{ label: '貯蔵長', value: '最大 160 m' }],
            actions: [
                { key: 'looperPreTcmPos', label: 'TCM前ルーパーカー位置', min: 0, max: 1, step: 0.02, presets: [{ name: '縮', value: 0 }, { name: '伸', value: 1 }] }
            ],
            cameraPos: [17.0, 4.2, 6.8],
            cameraTarget: [17.0, 1.4, 0],
            labelPos: [17.0, 2.5, 0]
        },

        // ============================================================
        // 4. IH・TCM 5スタンド連続圧延
        // ============================================================
        {
            id: 'pltcm_ih',
            areaId: 'pltcm_tcm',
            name: 'IH 誘導加熱装置（Induction Heater）',
            enName: 'Induction Strip Heater',
            shortName: 'IH誘導加熱',
            description: 'TCM入側で鋼帯を高周波誘導加熱し、変形抵抗低減・エッジ割れ防止・圧延温度均一化を図る加熱装置です。',
            specs: [{ label: '定格出力', value: '2,400 kW（高周波インバーター電源）' }],
            cameraPos: [21.2, 3.0, 4.4],
            cameraTarget: [21.2, 1.6, 0],
            labelPos: [21.2, 2.7, 0]
        },
        {
            id: 'pltcm_tcm',
            areaId: 'pltcm_tcm',
            name: 'TCM 5スタンド連続冷間圧延機（F1〜F5）',
            enName: '5-Stand Tandem Cold Mill (F1-F5)',
            shortName: 'TCM 5スタンドミル',
            description: '5基の圧延スタンド（F1〜F5）が直列に並び、1回の連続通板で板厚 3.20mm から 0.45mm まで一挙に高速圧延する主力タンデムミルです。',
            specs: [
                { label: 'スタンド数', value: '5スタンド連続（F1 / F2 / F3 / F4 / F5）' },
                { label: '最高圧延速度', value: '1,200 m/min（出側）' },
                { label: '板厚減少例', value: '3.20 → 2.15 → 1.40 → 0.90 → 0.60 → 0.45 mm' }
            ],
            cameraPos: [26.2, 4.4, 8.8],
            cameraTarget: [26.2, 1.8, 0],
            labelPos: [26.2, 4.2, 0]
        },
        {
            id: 'pltcm_tcm_drives',
            areaId: 'pltcm_tcm',
            name: 'TCM 主電動機・ピニオン・スピンドル群',
            enName: 'TCM Main Drive Motors & Spindles',
            shortName: 'TCM駆動装置群',
            description: 'F1〜F5各スタンドを独立高精度速度制御で駆動する5基の大容量ACベクトルモーターと減速機・ユニバーサルスピンドル群です。',
            specs: [{ label: '合計出力', value: '22,000 kW（5スタンド合計）' }],
            cameraPos: [26.2, 4.5, -9.2],
            cameraTarget: [26.2, 1.5, -4.0],
            labelPos: [26.2, 2.8, -4.5]
        },

        // ============================================================
        // 5. フライングシャー・カローゼル・搬出
        // ============================================================
        {
            id: 'pltcm_flying_shear',
            areaId: 'pltcm_delivery',
            name: 'フライングシャー（走間回転切断機）',
            enName: 'Rotary Drum Flying Shear',
            shortName: 'フライングシャー',
            description: 'TCMから連続して出てくる高速冷延帯鋼をライン停止させることなく、所定コイル単重到達時に瞬時に走間切断します。',
            specs: [{ label: '切断方式', value: '上下回転ドラム式フライングシャー' }],
            actions: [
                { key: 'flyingShearCut', label: 'ドラム刃回転角', min: 0, max: 1, step: 0.05, presets: [{ name: '待機', value: 0 }, { name: '切断位置', value: 0.5 }] }
            ],
            cameraPos: [31.2, 3.2, 4.6],
            cameraTarget: [31.2, 1.6, 0],
            labelPos: [31.2, 2.7, 0]
        },
        {
            id: 'pltcm_carousel_tr',
            areaId: 'pltcm_delivery',
            name: '出側カローゼルテンションリール（2軸旋回式）',
            enName: 'Delivery Carousel Tension Reel (Dual Turret)',
            shortName: '出側カローゼルTR',
            description: '2本の巻取ドラム（TR-A / TR-B）を回転タレット上に備え、フライングシャー切断と同時に180°旋回して連続巻取とコイル払出を同時並行で行います。',
            specs: [
                { label: '構成', value: '2軸180°旋回カローゼルタレット' },
                { label: '巻取張力', value: '最大 200 kN / ベルトラッパー付' }
            ],
            actions: [
                { key: 'carouselAngle', label: 'カローゼルタレット旋回角', min: 0, max: 1, step: 0.02, presets: [{ name: 'TR-A巻取(0°)', value: 0 }, { name: 'TR-B巻取(180°)', value: 1 }] }
            ],
            cameraPos: [35.5, 4.2, 6.8],
            cameraTarget: [33.8, 1.4, 0],
            labelPos: [33.8, 3.0, 0]
        },
        {
            id: 'pltcm_exit_wb',
            areaId: 'pltcm_delivery',
            name: '出側ウォーキングビームコンベヤ',
            enName: 'Exit Walking Beam Conveyor',
            shortName: '出側WBコンベヤ',
            description: 'カローゼルTRからコイルカーで抜き取られた製品コイルをステップ搬送し、検査台・梱包ラインへ送り出します。',
            specs: [{ label: '搬送能力', value: '最大 30 ton × 3ポジション' }],
            cameraPos: [37.5, 3.8, 8.2],
            cameraTarget: [37.2, 1.0, 2.8],
            labelPos: [37.2, 2.0, 2.8]
        },
        {
            id: 'pltcm_inspection_table',
            areaId: 'pltcm_delivery',
            name: '出側検査台（コイル検査ステーション）',
            enName: 'Delivery Coil Inspection Table',
            shortName: '出側検査台',
            description: '出側WBの終端に配置され、製品コイルの巻姿・エッジ形状・表面欠陥・計量データの最終検査を行う検査台です。',
            specs: [
                { label: '設備', value: '回転サドル＋高照度検査照明フード＋検査盤' }
            ],
            cameraPos: [43.5, 3.8, 7.6],
            cameraTarget: [41.2, 1.4, 2.8],
            labelPos: [41.2, 2.9, 2.8]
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
