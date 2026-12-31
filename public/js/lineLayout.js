/**
 * V11 ライン配置定義（ZRM / PLTCM / CGL / 製銑・製鋼 / 熱延 共通の座標の唯一の定義元）
 * 3Dモデル・アニメーション制御・テストは、ここで定義した値を参照する。
 * 単位は m。床面 Y=0、通板中心 Z=0、操作側 +Z、駆動側 -Z、通板方向 +X。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PASS_Y = 1.65;
    // ペイオフリール（上巻き）の満巻コイルの上端を、パスラインより下げる量。板がピラーに乗って、右斜め上へ進む（3ライン共通）
    const POR_DROP = 0.15;

    // ------------------------------------------------------------
    // ZRM（20段リバースミル）
    // ------------------------------------------------------------
    /** 現場の盤の置き場所。op: 機側操作盤、rio: リモートI/O盤。どちらも操作側（+Z）を向く */
    const panels = function (op, rio) { return Object.freeze({ op: Object.freeze(op.map(Object.freeze)), rio: Object.freeze(rio.map(Object.freeze)) }); };
    const ZRM_LAYOUT = Object.freeze({
        PASS_Y: PASS_Y,
        REEL_Y: PASS_Y - POR_DROP - 0.88,       // ペイオフリールの芯（上巻き）。満巻コイルの上端が、パスラインの少し下になる高さ
        REEL_PHOTO: Object.freeze({ height: 3.40, width: 1.90 }),        // リール装入用 PHOTO CELL の光を通すZ。手前（操作側）が高さ用で、台車はここで一時停止する。奥が幅・奥行き用
        POR_PANEL: Object.freeze([-12.60, 4.20]),     // PORのタッチパネル付き自立操作盤 [x, z]。操作側（+Z）を向く
        LIFT_Y: 1.10,           // コイルカーが、スキッドを越える時のコイル芯の高さ
        POR_DRIVE_DX: 0.45,     // ペイオフリールの電動機を、リール芯から上流へずらす量（軸後端の油圧シリンダーを避ける）
        TR_Y: 0.75,             // 左右テンションリールの芯（下巻き。デフロールの芯より約0.6 m低い）
        TR_DRIVE_DX: 0.45,      // テンションリールの電動機を、リール芯からミルと反対側へずらす量（軸後端の油圧シリンダーを避ける）
        MANDREL_R: 0.254,       // φ508mm
        SLEEVE_R: 0.268,        // スリーブ外半径
        COIL_R: 0.88,           // 最大コイル半径（φ1760mm）
        POR_X: -14.75,          // ペイオフリール（ベンディングロールと、LTRベルトラッパーの退避代を確保する）
        PEELER_X: -13.2,        // 口出し装置
        BEND_X: -12.42,         // ベンディングロール（3本ロール）の中心
        BEND_PITCH: 0.20,       // 下ロールから上ロールまでの距離
        BEND_R: 0.10,
        BEND_OPEN: 0.22,        // 上ロールの待機時の開き（パスラインからの隙間）
        BEND_DEPTH: 0.05,       // 曲げ時に上ロールを押し込む深さ
        STRIP_HT: 0.011,        // 帯鋼の表示板厚の半分（3 mm材）
        CROP_LEN: 0.35,         // シャーで切り落とす先端・尾端の長さ
        PINCH_X: -11.6,         // ピンチロール
        LTR_X: -6.6,
        RTR_X: 6.6,
        DEFLECTOR_X: 4.88,
        DEFLECTOR_R: 0.278,
        SUPPORT_REACH: 0.50,    // 左右リールの先端支持：架台をデフレクターの手前（操作側）へ離す量
        SUPPORT_OPEN: 1.138,    // 同：全開時の倒れ角（デフレクター架台に当たらない範囲）
        SHEAR_X: 4.13,          // ミル前後のシャー（形状計とデフレクターの間、左右対称）
        SENSOR_X: 3.80,         // 板端を検出する光電センサー（シャーのミル側）
        SKID_Z: 6.4,            // コイルスキッド（コイルカー受渡し位置）
        SKID_CY: 1.02,          // スキッド上のコイル中心高さ
        PIT_DEPTH: 1.65,        // コイルカー走行ピット深さ
        PIT_HALF_W: 0.86,
        PIT_Z0: -1.05,          // コイルカー車体がリール真下まで入れる長さ
        PIT_Z1: 7.55,
        // 建屋・コイル搬送（天井クレーンとシャトル台車）
        BUILDING: Object.freeze({ xMin: -23, xMax: 23, zMin: -15.15, zMax: 12.25, eave: 12.2, ridgeY: 14.1, ridgeZ: -1.5 }),
        ELEC_BUILDINGS: Object.freeze([Object.freeze({ id: 'zrm_er', name: '電気室', cx: 0 })]),   // 電気室棟（駆動側の屋外）
        CRANE_RAIL_Y: 8.68,     // クレーンレール上面
        CARRIER_IN_X: -18.35,   // シャトル台車の受渡し位置（入側・出側）
        CARRIER_OUT_X: 10.0,
        CARRIER_CY: 1.19,       // シャトル台車上のコイル中心高さ
        MOTOR_LUBE: Object.freeze({ x: -1.6, y: -4.0, z: -12.3 }),      // 主電動機の軸受給油装置（地下）
        ROOM_NET: Object.freeze([-0.17, 5.00, 10.05]),                  // 運転室の通信箱（光変換器・HUB）。+X を向く
        FIELD_PANELS: panels([], [[-9.4, 9.6], [6.3, 9.5]])             // 現場の機側操作盤とリモートI/O盤の [x, z]
    });

    // ------------------------------------------------------------
    // PLTCM（酸洗・タンデム冷間圧延）
    // ------------------------------------------------------------
    const PROCESS_SHIFT = 16.0; // 酸洗槽を実機に近い長さへ延長した分、#4ブライドル以降を下流へ移動
    const STAND_X0 = 51.0;
    const STAND_PITCH = 4.5;    // 6Hiタンデムの一般的なスタンド間隔
    const standX = [0, 1, 2, 3, 4].map(function (i) { return STAND_X0 + STAND_PITCH * i; });
    const CAROUSEL_X = 82.0;
    const MANDREL_OFFSET = 1.25;            // 旋回中心から停止位置のマンドレルまでの水平距離
    // カローゼルの高さ。巻取側は、満巻でも帯鋼がパスラインより上がらない高さ（空の時は少し下がりながら巻き付く）
    const WIND_Y = 0.80;
    const EXIT_Y = 1.25;                    // コイルカー側は巻取側より高い
    const EXIT_X = CAROUSEL_X + MANDREL_OFFSET;
    const EXIT_PITCH = 2.4;
    const ENTRY_S0 = -53.5;
    const ENTRY_PITCH = 7 / 3;

    // 入側（PLTCM / CGL 共用）。両リールとも上巻きで、満巻コイルの上端をパスラインより POR_DROP だけ下げ、板をピラーに乗せて右斜め上へ送る。下段#2リールのパスラインは溶接機と同じ高さ、上段#1は合流部へ下りる
    // 上段と下段のシャーは、流れ方向の同じ位置に縦に並ぶ。上段はリールもプロセッサーも上流にあり、プロセッサーからシャーまでが長い
    const ENTRY_LINE = Object.freeze({
        PASS1: 3.60, PASS2: 1.35, LEVELER1_X: -39.5, LEVELER2_X: -34.5, SHEAR_X: -32.9,
        TOP_ROLL_X: -31.72, MERGE_X: -30.35, HOLD_X: -31.80,
        TABLE_X: Object.freeze([-37.45, -36.35, -35.25, -34.15]),       // 上段のプロセッサーからシャーまで、板を支えるテーブルロール
        DECK: Object.freeze({ x0: -42.45, x1: -33.55, y: 2.55, half: 1.62, cols: Object.freeze([-41.90, -40.05, -36.05, -33.95]) }),     // 上段の床
        REEL_PHOTO: Object.freeze({ height: 2.88, width: 1.95 }),        // リール装入用 PHOTO CELL の光を通すZ（手前が高さ用＝台車が一時停止する待機位置、奥が幅・奥行き用）
        WAIT_GAP: 0.57,         // 次のコイルの先端が待つ位置（合流ロール=DEFロールの芯から上流へ m）
        // PHOTO CELL。lanes: 各レーンの [プロセッサーの前, 後, シャーの出側] のX、stopE: DEFロールの手前（合流部の終わりから上流へ m。待つ先端が光を0.13 mさえぎる）
        PHOTO_CELLS: Object.freeze({ lanes: Object.freeze([Object.freeze([-40.80, -38.00, -32.06]), Object.freeze([-35.60, -33.42, -32.08])]), stopE: 1.05 })
    });

    const ENTRY_COIL_R = 0.84;
    const porY = function (pass) { return Math.round((pass - POR_DROP - ENTRY_COIL_R) * 1000) / 1000; };

    const PLTCM_LAYOUT = Object.freeze({
        PASS_Y: PASS_Y,
        MOTOR_LUBE: Object.freeze({ x: 75.0, y: -4.12, z: -9.6 }),       // 主電動機・張力リールの軸受給油装置（地下）
        ROOM_NET: Object.freeze([62.94, 6.82, 14.84]),                   // TCM手前の運転室の通信箱。+X を向く
        FIELD_PANELS: panels([[-23.1, 3.5], [31.0, 3.7], [74.9, 4.7]], [[-21.8, 3.5], [32.4, 3.7]]),
        BUILDING: Object.freeze({ xMin: -59, xMax: 100, zMin: -16, zMax: 16 }),
        COIL_R: ENTRY_COIL_R,
        MANDREL_R: 0.254,
        PIT_DEPTH: 1.65,
        PIT_HALF_W: 0.86,
        // 入側コイル搬送
        CARRIER_IN_X: -56.0,    // シャトル台車の受渡し位置（入側・出側クレーンの端）
        CARRIER_OUT_X: 95.45,
        CONVEYOR_CY: 1.15,      // コンベヤ上のコイル中心高さ
        ENTRY_WB_Z: 4.8,
        ENTRY_PIT_DEPTH: 1.90,  // 横行台車の下をくぐるため、出側より深くする
        ENTRY_STATIONS: Object.freeze([0, 1, 2, 3].map(function (i) { return ENTRY_S0 + ENTRY_PITCH * i; })),
        ENTRY_PITCH: ENTRY_PITCH,
        // base: 据付面の高さ、driveDx: 電動機を芯からずらす量（低い#2は、軸後端の油圧シリンダーを避けて上流へ寄せる）
        POR1: Object.freeze({ x: -43.5, y: porY(ENTRY_LINE.PASS1), base: porY(ENTRY_LINE.PASS1) - 1.10, driveDx: 0 }),
        POR2: Object.freeze({ x: -37.5, y: porY(ENTRY_LINE.PASS2), base: 0, driveDx: -0.45 }),
        CAR_WAIT_NORM: 0.40,    // コイルカー待機位置（0=受取 / 1=リール）
        TRENCH: Object.freeze({ x0: -47.68, x1: -36.15, z0: 3.80, z1: 6.05, depth: 0.64, railTop: -0.545 }),
        WELDER_X: -26.0,
        WELD_CELL_X: -27.0,     // 溶接機の手前の PHOTO CELL（板押さえロールと溶接機の間）
        ENTRY_LINE: ENTRY_LINE,
        WELD_Y: ENTRY_LINE.PASS2,
        LOOP_IN: Object.freeze([-30.0, -27.3]),
        LOOP_OUT: Object.freeze([-24.7, -21.95]),
        LOOP_RISE: 0.78,        // ループの高さ（V37 利用者の指定で、1.55 の半分）
        LOOP_ASSIST: 0.15,      // 押上げロールが上がる高さ。板が上へふくらむ向きを決めるだけ
        WELD_WPD_X: -22.04,     // #1ブライドルの手前の WPD（溶接点検出器）。通板テーブルは、ここだけ切り欠く
        DECK_PASS_Y: 4.55,      // 2F酸洗デッキのパスライン
        // 地下ルーパー（x0:下降位置 / x1:上昇位置 / x2:台車の走行路の下流端 / n:貯蔵ストランド数）
        // 台車は最上段の帯鋼の下をくぐり、上昇位置 x1 より下流まで走る
        LOOPERS: Object.freeze({
            entry: Object.freeze({ x0: -19.2, x1: -11.2, x2: 14.0, yTop: -0.85, yBot: -3.35, n: 4 }),
            mid: Object.freeze({ x0: 6.75 + PROCESS_SHIFT, x1: 11.8 + PROCESS_SHIFT, x2: 16.0 + PROCESS_SHIFT, yTop: -1.00, yBot: -2.55, n: 2 }),
            pre: Object.freeze({ x0: 18.75 + PROCESS_SHIFT, x1: 25.25 + PROCESS_SHIFT, x2: 32.2 + PROCESS_SHIFT, yTop: -0.85, yBot: -3.35, n: 4 })
        }),
        // #1溶接機出側 #2・#3レベラー前後 #4酸洗出側 #5トリマー出側 #6圧延機入側（ノッチャー入側には置かない）
        BRIDLES: Object.freeze([-20.9, -9.68, -5.84, 5.15 + PROCESS_SHIFT, 17.2 + PROCESS_SHIFT, 44.80]),
        LEVELER_X: -7.76,
        TRIM_PULPIT: Object.freeze({ x: 35.6, y: 6.50, w: 3.0, d: 3.8, legZ: 2.62, stairDir: 1 }),   // トリマー運転室（ライン真上）
        TL_MESH_MAX: 0.034,     // テンションレベラーのロールの最大かみ合い量
        NOTCHER_X: 13.2 + PROCESS_SHIFT,
        TRIMMER_X: 15.0 + PROCESS_SHIFT,
        // 酸洗
        PROCESS_SHIFT: PROCESS_SHIFT,
        TANK_LEN: 5.9,
        TANK_X: Object.freeze([-1.55, 4.75, 11.05]),
        RINSE_X: 16.15,
        DRYER_X: 19.15,
        // 圧延部
        IH_X: 42.85,
        MILL_PINCH_X: 46.10,    // ミル入側シャーの手前のピンチロール
        MILL_SHEAR_X: 46.95,    // ミル入側ギロチンシャー（#6ブライドルと圧延機の間）
        STAND_X: Object.freeze(standX),
        STAND_PITCH: STAND_PITCH,
        TCM_CX: standX[2],
        ENCLOSURE: Object.freeze({ x0: 48.45, x1: 72.35, z: 2.95, top: 6.35 }),
        SHUTTER_H: 4.30,
        SHUTTER_CLOSED_Y: 2.20,
        SHUTTER_OPEN_Y: 5.10,
        WR_R: 0.2125,           // φ425
        IMR_R: 0.245,           // φ490
        BUR_R: 0.625,           // φ1250
        MILL_PIT: Object.freeze({ x0: 49.2, x1: 70.8, z: 2.06 }),
        RC_WAIT_Z: 9.3,         // ロール組替台車 待機位置
        RC_WORK_Z: 5.25,        // 同 ミル前面位置
        RC_SLOT: 0.66,          // 新旧ロール段取り位置（台車中心からの距離。4段の棚の柱が間に入る）
        // 組替台車の本体が走る、床より低いピット（スタンドの芯からの幅の半分・前後の範囲・深さ）。
        // プッシュプラーを床の高さで走らせるため、本体の車輪は床下へ下げる
        RC_PIT: Object.freeze({ half: 1.02, z0: 3.00, z1: 13.95, depth: 0.58 }),
        FLOOR_PLATE: Object.freeze({ z0: 3.02, z1: 7.02, lineZ: Object.freeze([3.75, 6.45]) }),     // ピットをふさぐ昇降式の床板（待機中の台車の手前まで）
        // 出側
        SHEAR_PINCH_X: 73.50,   // ロータリーシャー前のピンチロール
        SHEAR_X: 74.6,
        HOLDDOWN_X: 76.05,
        DEFLECTOR: Object.freeze({ x: 77.6, y: PASS_Y - 0.187, r: 0.18 }),  // 帯鋼を持ち上げず、パスラインの高さで受ける
        CAROUSEL_X: CAROUSEL_X,
        CAROUSEL_Y: (WIND_Y + EXIT_Y) / 2,
        WIND_Y: WIND_Y,
        EXIT_Y: EXIT_Y,
        MANDREL_ORBIT: Math.hypot(MANDREL_OFFSET, (EXIT_Y - WIND_Y) / 2),       // マンドレルの公転半径
        CAROUSEL_TILT: Math.atan2((EXIT_Y - WIND_Y) / 2, MANDREL_OFFSET),       // 停止時の円板の傾き
        // 旋回ピット（円板の下端と、下を通る空マンドレルの逃げ）と、巻取側の真下からベルトラッパーが上がる縦のピット
        TURRET_PIT: Object.freeze({ x0: 80.54, x1: 83.55, z0: -2.95, z1: -1.23, depth: 0.95 }),
        MANDREL_PIT: Object.freeze({ x0: 80.80, x1: CAROUSEL_X + 0.21, z0: -1.23, z1: 1.0, depth: 0.80 }),
        WRAPPER_PIT: Object.freeze({ x0: 79.90, x1: 82.05, z: 1.0, depth: 4.0, railTop: -0.80 }),
        // 安全ドア。wrapper=ベルトラッパーと巻取リールの間（帯鋼の下）、car=コイルカーの抜出し口（操作側）
        SAFETY_DOOR: Object.freeze({
            wrapper: Object.freeze({ x: 79.74, half: 1.02, y0: 0.05, y1: 1.12, notchY: 0.86, notchZ: 0.78, travel: 2.08 }),
            car: Object.freeze({ x0: EXIT_X - 0.96, x1: EXIT_X + 0.96, y0: 0.05, y1: 2.30, z: 2.0, travel: 1.98, fenceX0: 78.85 }),
            sleeve: Object.freeze({ x0: 80.10, x1: 81.40, y1: 1.45, dz: 0.07, travel: 1.28 })        // スリーブの台車が通る小さな扉（上流側へ開く）
        }),
        // スリーブ挿入装置。R=スリーブの外半径、LEN=長さ、Z_TAKE=ラック側の受取り位置、Z_WAIT=扉の外の待機位置、Z_PUSH=リール正面の押込み位置（スリーブの中心）
        SLEEVE: Object.freeze({ R: 0.268, LEN: 1.27, Z_TAKE: 4.0, Z_WAIT: 2.80, Z_PUSH: 1.435 }),
        TURRET_R: 1.62,         // タレットドラム半径（φ3240）
        MANDREL_OFFSET: MANDREL_OFFSET,
        WIND_X: CAROUSEL_X - MANDREL_OFFSET,
        EXIT_X: EXIT_X,
        EXIT_WB_Z: 3.6,
        EXIT_PITCH: EXIT_PITCH,
        EXIT_STATIONS: Object.freeze([0, 1, 2, 3].map(function (i) { return EXIT_X + EXIT_PITCH * i; })),
        INSPECTION_Z: 7.8,
        INSPECTION_Y: 0.95,
        CAR_CLEAR_Z: 2.75,      // コイルカーがこれより操作側へ出れば、カローゼルは公転できる（安全ドア＋コイル半幅＋余裕）
        EXIT_PIT_Z1: 8.95,      // 出側コイルカーピットの操作側端
        EXIT_WB_X1: EXIT_X + EXIT_PITCH * 3 + 0.60,
        INSPECTION_TABLE_X: EXIT_X + 3.75,
        // 運転室・電気室
        PULPIT: Object.freeze({ x: standX[2] + 5.4, y: 5.4, z: 14.22 }),
        // 電気室棟（駆動側の屋外）。cx は棟の中心X
        ELEC_BUILDINGS: Object.freeze([Object.freeze({ id: 'pltcm_er1', name: '入側電気室', cx: -24 }), Object.freeze({ id: 'pltcm_er2', name: '出側電気室', cx: 62 })])
    });

    // ------------------------------------------------------------
    // CGL（連続溶融亜鉛めっき）  機械は実寸、炉・ルーパー・冷却塔の長さと高さだけを短縮
    // ------------------------------------------------------------
    const HT = 0.007;                                   // 帯鋼の半厚（表示用）
    const HEARTH_R = 0.40;                              // ハースロール φ800
    const HD = (HEARTH_R + HT) * 2;                     // 炉内ストランド間隔
    const THROAT = 0.90;                                // 炉帯間のスロート長さ
    const furnaceZones = [];
    (function () {
        let x = 13.0;
        [['ph', 4], ['rth', 6], ['soak', 4], ['cool', 4]].forEach(function (z) {
            furnaceZones.push(Object.freeze({ key: z[0], x0: x, n: z[1], x1: x + HD * (z[1] - 1) }));
            x += HD * z[1] + THROAT;
        });
    })();
    const TURN_X = furnaceZones[3].x1 + HD + THROAT;    // 均圧帯の上昇ストランド
    const SINK_X = TURN_X + 4.05;
    const POT_X = SINK_X + HEARTH_R + HT;               // めっき後の垂直パス
    const COOL_X = POT_X + 7.0;                         // 冷却塔 下降側
    const LOOP_R = 0.30;
    const LD = (LOOP_R + HT) * 2;
    const CGL_MID = 8.6;                                // SPMの手前に中間ルーパーを置いた分、SPM以降を下流へ移動
    const dn = function (x) { return Math.round((x + CGL_MID) * 1000) / 1000; };
    const LD10 = 0.50;                                  // 入側ルーパーのストランド間隔（10本を同じ場所に収める）
    const CGL_TR = [dn(94.6), dn(100.4)];
    const CGL_OUT0 = CGL_TR[1] + 3.0;
    const CGL_OUT_PITCH = 2.4;

    const CGL_LAYOUT = Object.freeze({
        PASS_Y: PASS_Y,
        ROOM_NET: Object.freeze([37.64, 4.82, 9.22]),                    // 中央運転室の通信箱。+X を向く
        FIELD_PANELS: panels([[-24.0, 3.5], [32.4, 4.4], [84.0, 4.3]], [[-22.7, 3.5], [31.0, 4.4], [82.6, 4.3]]),
        HT: HT,
        BUILDING: Object.freeze({ xMin: -59, xMax: dn(117), zMin: -16, zMax: 16, highX0: 11.4, highX1: 46.0, eave: 12.4, ridgeY: 14.6, highEave: 21.0, highRidgeY: 23.2 }),
        COIL_R: 0.84,
        MANDREL_R: 0.254,
        PIT_HALF_W: 0.86,
        // 入側コイル搬送（PLTCM と同じ機械構成）
        CARRIER_IN_X: -56.0,
        CONVEYOR_CY: 1.15,
        ENTRY_WB_Z: 4.8,
        ENTRY_PIT_DEPTH: 1.90,
        ENTRY_STATIONS: PLTCM_LAYOUT.ENTRY_STATIONS,
        ENTRY_PITCH: ENTRY_PITCH,
        POR1: PLTCM_LAYOUT.POR1,
        POR2: PLTCM_LAYOUT.POR2,
        CAR_WAIT_NORM: 0.40,
        TRENCH: PLTCM_LAYOUT.TRENCH,
        ENTRY_LINE: ENTRY_LINE,
        WELDER_X: -27.0,
        WELD_CELL_X: -27.62,    // 溶接機の手前の PHOTO CELL（板押さえロールと溶接機の間）
        WELD_Y: ENTRY_LINE.PASS2,
        LOOP_IN: Object.freeze([-30.0, -28.0]),     // 溶接機の入側・出側のループ
        LOOP_OUT: Object.freeze([-26.0, -23.92]),
        LOOP_RISE: 0.45,        // ループの高さ（V37 利用者の指定で、0.90 の半分）
        LOOP_ASSIST: 0.10,      // 押上げロールが上がる高さ。板が上へふくらむ向きを決めるだけ
        SPM_SHIFT: CGL_MID,     // 中間ルーパーの分だけ、SPM以降を下流へずらした長さ
        // 縦型ルーパー（x0:最初の上昇ストランド / n:ストランド数 / pitch:間隔 / r:ロール半径 / y:入出側パスライン）
        LOOPERS: Object.freeze({
            entry: Object.freeze({ x0: -20.45, n: 10, pitch: LD10, r: LD10 / 2 - HT, x1: -20.45 + LD10 * 9, y: ENTRY_LINE.PASS2, yLow: 3.0, yHigh: 10.7, top: 11.6 }),
            mid: Object.freeze({ x0: 50.6, n: 6, pitch: LD, r: LOOP_R, x1: 50.6 + LD * 5, y: PASS_Y, yLow: 4.0, yHigh: 9.8, top: 10.8 }),     // 溶接点がSPMを低速で通る間、めっきからの板をためる
            exit: Object.freeze({ x0: dn(68.8), n: 8, pitch: LD, r: LOOP_R, x1: dn(68.8) + LD * 7, y: PASS_Y, yLow: 4.0, yHigh: 9.8, top: 10.8 })
        }),
        // 洗浄部（2Fデッキ）
        DECK_Y: 3.85,
        DECK_PASS_Y: 4.55,
        RISER1_X: -11.2,
        DIP_X: -9.35,           // アルカリ浸漬槽 下降ストランド
        BRUSH_X: Object.freeze([-6.35, 1.35]),
        CELL_X: -4.15,          // アルカリ電解槽 最初の下降ストランド（2往復）
        RINSE_X: 4.35,
        DRYER_X: 7.05,
        // 縦型焼鈍炉
        HEARTH_R: HEARTH_R,
        HEARTH_PITCH: HD,
        THROAT: THROAT,
        FURNACE_BOT: 1.75,      // 下部ハースロール中心
        FURNACE_TOP: 11.0,      // 上部ハースロール中心
        FURNACE_ZONES: Object.freeze(furnaceZones),
        TURN_X: TURN_X,
        TURN_Y: 6.40,
        // めっき
        SINK_X: SINK_X,
        SINK_Y: -0.10,
        BATH_Y: 0.90,           // 亜鉛浴面
        POT_X: POT_X,
        KNIFE_Y: 1.42,          // エアナイフ高さ
        GA_Y0: 2.70,            // 合金化炉・移動冷却器の下端／上端
        GA_Y1: 8.30,
        GA_STROKE: 3.70,        // 退避距離
        TOWER_TOP_Y: 17.0,      // 冷却塔トップロール中心
        TOP_R: 0.55,
        COOL_X: COOL_X,
        QUENCH_R: 0.35,
        QUENCH_Y: -0.40,
        // 後処理
        AIR_DRYER_X: COOL_X + 2.75,
        BRIDLES: Object.freeze({ b1: -22.78, b2: -13.3, b3: 9.55, b4: 47.6, b4b: dn(47.6), b5: dn(54.2), b6: dn(60.6), b7: dn(75.595) }),
        SPM_X: dn(50.9),
        SPM_WR_R: 0.25,         // φ500
        SPM_BUR_R: 0.50,        // φ1000
        RC_WAIT_Z: 9.3,
        RC_WORK_Z: 5.25,
        RC_SLOT: 0.62,
        TL_X: dn(57.4),
        COATER_X: dn(63.0),
        COATER_DOWN_X: dn(66.0),
        COATER_TOP_Y: 9.3,
        // 出側デッキ
        EXIT_DECK_Y: 2.85,
        EXIT_PASS_Y: 3.60,
        RISER2_X: dn(77.0),
        TRIMMER_X: dn(79.6),
        INSPECT_X: dn(83.95),       // 縦型検査台の中央
        INSPECT_UP_X: dn(82.75),    // 上昇する帯鋼（表面を上流側から見る）
        INSPECT_DOWN_X: dn(85.15),  // 下降する帯鋼
        INSPECT_TOP_Y: 6.90,    // 頂部の帯鋼高さ
        INSPECT_BRIDGE: Object.freeze({ x0: dn(81.05), x1: dn(82.10), y: 3.82 }), // 表面検査用の足場（帯鋼をまたぐ）
        OILER_X: dn(86.6),
        SHEAR_X: dn(88.5),
        PINCH_X: dn(90.0),
        // テンションリール（固定2基）
        TR1: Object.freeze({ x: CGL_TR[0], y: 1.45 }),
        TR2: Object.freeze({ x: CGL_TR[1], y: 1.45 }),
        TR_DEFLECT_DX: -2.5,    // リール中心から見たデフレクターロール位置
        OUT_WB_Z: 4.8,
        OUT_STATIONS: Object.freeze([0, 1, 2, 3].map(function (i) { return CGL_OUT0 + CGL_OUT_PITCH * i; })),
        OUT_TRENCH: Object.freeze({ x0: CGL_TR[0] - 1.35, x1: CGL_OUT0 + 1.18, z0: 3.80, z1: 6.05, depth: 0.64, railTop: -0.545 }),
        CARRIER_OUT_X: dn(113.2),
        // 運転室・電気室
        PULPITS: Object.freeze({
            entry: Object.freeze({ x: -31.0, y: 3.8, z: 7.9 }), process: Object.freeze({ x: 40.0, y: 3.4, z: 8.6 }), exit: Object.freeze({ x: dn(86.4), y: 4.4, z: 7.4 })
        }),
        // 電気室棟（駆動側の屋外）。cx は棟の中心X
        ELEC_BUILDINGS: Object.freeze([Object.freeze({ id: 'cgl_er1', name: '入側電気室', cx: -24 }), Object.freeze({ id: 'cgl_er2', name: '出側電気室', cx: dn(85) })])
    });

    // ------------------------------------------------------------
    // 熱延（加熱炉〜粗圧延〜仕上圧延〜巻取り）  圧延機・巻取機は実寸、炉の奥行きとテーブル長さは短縮
    // 板厚・板長は体積一定で計算する（スラブの側面積 = 厚さ×長さ が、圧延中もコイルになっても変わらない）
    // ------------------------------------------------------------
    const HSM_F1 = 14.0;
    const HSM_PITCH = 5.5;                              // 仕上スタンド間隔
    const HSM_SLAB_T = 0.25;
    const HSM_SLAB_L = 4.6;                             // 実機（8〜12 m）の約半分
    const hsmStands = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return HSM_F1 + HSM_PITCH * i; });

    const HSM_LAYOUT = Object.freeze({
        TABLE_Y: 0.95,          // テーブルローラー上面（帯鋼の下面）
        ROOM_NET: Object.freeze([6.14, 6.02, 12.22]),                   // 仕上運転室の通信箱。+X を向く
        FIELD_PANELS: panels([[-46.9, 4.2], [-22.3, 4.2], [2.4, 4.2]], [[-45.5, 4.2], [-20.9, 4.2], [1.0, 4.2]]),
        TABLE_R: 0.16,
        BUILDING: Object.freeze({ xMin: -97, xMax: 100, zMin: -22, zMax: 16, eave: 12.6, ridgeY: 15.0, ridgeZ: -3 }),
        SLAB_T: HSM_SLAB_T, SLAB_L: HSM_SLAB_L, SLAB_W: 1.24,
        VOLUME: HSM_SLAB_T * HSM_SLAB_L,                // 側面積(m2)
        // スラブヤード・装入テーブル・加熱炉（炉の中はZ方向に進む）
        YARD: Object.freeze({ x: -86.5, z: Object.freeze([-9.6, -5.6, -1.6]), layers: 5 }),
        CRANE_RAIL_Y: 9.2,
        CHARGE_Z: -17.6,        // 装入テーブルの中心
        FURNACE: Object.freeze({ x: -69.0, half: 3.25, z0: -15.6, z1: -3.1, sill: 0.66, roof: 3.05, pitch: 1.62, n: 7, firstZ: -14.3 }),
        EXTRACTOR_Z: 6.4,
        HSB_X: -60.5,           // 1次デスケーラー
        E1_X: -52.9, R1_X: -50.0,
        E2_X: -28.9, R2_X: -26.0,
        R1_WR_R: 0.60,          // 粗1（2段式）φ1200
        R2_WR_R: 0.56, R2_BUR_R: 0.76,
        COVER: Object.freeze([-17.0, 1.0]),             // 保熱カバー
        CROP_X: 5.6, FSB_X: 9.4,
        STAND_X: Object.freeze(hsmStands),
        WR_R: Object.freeze([0.38, 0.38, 0.38, 0.38, 0.33, 0.33, 0.33]),
        BUR_R: 0.76,
        GAUGE_X: 50.4,
        ROT: Object.freeze([53.4, 76.6]),
        PINCH_DX: -1.55,        // 巻取機のピンチロール（マンドレル中心から）
        DC_X: Object.freeze([81.6, 88.6]),
        DC_Y: -1.05,            // マンドレル中心（床下）
        MANDREL_R: 0.381,       // φ762
        STRIPPER_Z: 3.6,        // 抜き出したコイルの中心
        CONVEYOR_Z: 7.6,        // コイルコンベヤの中心
        CONVEYOR_CY: 1.30,      // コンベヤ上のコイル中心高さ
        OUT_X: 103.0,
        // 圧下スケジュール [出側板厚(m)]
        PASSES: Object.freeze({ r1: Object.freeze([0.205, 0.160, 0.120]), r2: Object.freeze([0.080, 0.055, 0.038]), f: Object.freeze([0.0220, 0.0135, 0.0088, 0.0062, 0.0046, 0.0036, 0.0030]) }),
        PULPITS: Object.freeze({ rough: Object.freeze({ x: -57.6, y: 4.2, z: 8.6 }), finish: Object.freeze({ x: 8.6, y: 4.6, z: 11.6 }) }),
        ELEC_BUILDINGS: Object.freeze([Object.freeze({ id: 'hsm_er1', name: '粗圧延電気室', cx: -36 }), Object.freeze({ id: 'hsm_er2', name: '仕上電気室', cx: 32 })])
    });

    // ------------------------------------------------------------
    // 製銑・製鋼（コークス炉〜高炉〜転炉〜連続鋳造）  炉と容器は約1/3、鋳型とロール帯の断面は実寸
    // ------------------------------------------------------------
    const CC_X = 27.0;                                  // 鋳型中心
    const CC_R = 5.0;                                   // ロール帯の曲げ半径（実機は約10 m）
    const STEEL_LAYOUT = Object.freeze({
        BUILDING: Object.freeze({ xMin: -76, xMax: 78, zMin: -17, zMax: 16, shopX0: -17, eave: 19.0, ridgeY: 21.4, ridgeZ: -0.5 }),
        // コークス炉（装入は炉頂から、押出しは -Z → +Z）
        COKE: Object.freeze({ x0: -69.5, pitch: 0.50, n: 14, half: 2.6, sill: 1.75, top: 4.25, w: 0.21, pushIndex: 8, chargeIndex: 3, pusherZ: -5.0, quenchZ: 5.0, quenchX: -58.2, towerX: -56.6, coalTowerX: -72.6, wharfZ: 8.4 }),
        // 高炉（Y は床からの高さ、r は内面の半径）
        BF: Object.freeze({
            x: -34.0, z: -1.5, hearthY: 1.95, tapY: 2.75, tuyereY: 3.95, topY: 12.6, r: Object.freeze({ hearth: 1.62, belly: 1.95, throat: 1.20 }),
            shell: 0.30, castY: 2.35, bellY: 5.4, bellyY: 6.3
        }),
        STOVES: Object.freeze({ x: Object.freeze([-52.0, -48.6, -45.2]), z: -9.4, r: 1.15, h: 9.2 }),
        SKIP: Object.freeze({ x0: -45.0, y0: -1.1, x1: -35.6, y1: 16.6, z: -1.5 }),
        ROOM_NET: Object.freeze([36.64, 5.72, -8.02]),      // 連続鋳造運転室の通信箱。+X を向く
        FIELD_PANELS: panels([[14.0, 4.7], [40.0, 5.2]], [[15.4, 4.7], [41.4, 5.2]]),
        TRACK_Z: 3.2,           // 溶銑台車の軌道
        TORPEDO_BF_X: -27.0,    // 出銑を受ける位置
        TORPEDO_BOF_X: -11.4,   // 注銑位置
        PIT: Object.freeze({ x: -11.4, z: 6.6, depth: 2.3 }),   // 溶銑鍋ピット
        BOF: Object.freeze({ x: 1.5, y: 5.6, r: 1.45, below: 1.75, above: 2.10, floorY: 3.7 }),
        LADLE: Object.freeze({ r: 0.92, h: 1.95 }),
        TAP_X: 3.75,            // 出鋼位置（受鋼台車）
        RH_X: 11.6,             // 二次精錬（真空脱ガス）
        LIFT_X: 17.2,           // 取鍋の吊上げ位置
        CRANE_Y: 16.6,
        CC: Object.freeze({
            x: CC_X, r: CC_R, turretX: 23.0, arm: 2.55, turretY: 9.1, tundishY: 8.15, moldTop: 7.45, bendY: 6.0,
            floorY: 7.1,        // 鋳造床
            axisY: 1.075,       // 水平部の鋳片中心
            slabT: HSM_SLAB_T, slabW: 1.24, slabL: HSM_SLAB_L,
            straightX: CC_X + CC_R, castEndX: 39.4, cutX: 41.2, cutRun: 2.9
        }),
        RUNOUT: Object.freeze([40.2, 62.0]),
        TRANSFER_X: 58.0,       // スラブを横へ送る位置
        YARD_Z: 5.2,
        OUT_X: 80.0,
        PULPITS: Object.freeze({ bof: Object.freeze({ x: 12.5, y: 4.3, z: -11.8 }), cc: Object.freeze({ x: 38.6, y: 4.3, z: -7.4 }) }),
        ELEC_BUILDINGS: Object.freeze([Object.freeze({ id: 'steel_er1', name: '製銑電気室', cx: -36 }), Object.freeze({ id: 'steel_er2', name: '製鋼電気室', cx: 34 })])
    });

    /**
     * 床板を穴（ピット）を避けて矩形分割する。
     * holes: [{x0,x1,z0,z1}]、add(幅, 奥行, 中心X, 中心Z) を矩形ごとに呼ぶ。
     */
    function tileFloor(x0, x1, z0, z1, holes, add) {
        const list = (holes || []).filter(function (h) {
            return h.x1 > x0 && h.x0 < x1 && h.z1 > z0 && h.z0 < z1;
        });
        const cuts = [x0, x1];
        list.forEach(function (h) { cuts.push(Math.max(x0, h.x0), Math.min(x1, h.x1)); });
        cuts.sort(function (a, b) { return a - b; });
        for (let i = 0; i < cuts.length - 1; i++) {
            const a = cuts[i];
            const b = cuts[i + 1];
            if (b - a < 1e-4) continue;
            const mid = (a + b) / 2;
            const spans = list.filter(function (h) { return h.x0 < mid && h.x1 > mid; })
                .map(function (h) { return [Math.max(z0, h.z0), Math.min(z1, h.z1)]; })
                .sort(function (p, q) { return p[0] - q[0]; });
            let cur = z0;
            spans.forEach(function (s) {
                if (s[0] - cur > 1e-4) add(b - a, s[0] - cur, mid, (cur + s[0]) / 2);
                cur = Math.max(cur, s[1]);
            });
            if (z1 - cur > 1e-4) add(b - a, z1 - cur, mid, (cur + z1) / 2);
        }
    }

    // ------------------------------------------------------------
    // 電気室棟（全ライン共通の寸法）
    // 棟の中の座標は、正面（見る側）を +Z、工場側の壁を z=0 とする。棟は工場の駆動側へ180度回して置く。
    // ------------------------------------------------------------
    const ELEC_LAYOUT = Object.freeze({
        W: 30.0,                // 間口（X −15〜+15）
        D: 10.5,                // 奥行き
        GAP: 0.35,              // 工場の壁との離れ
        WALL: 0.20,
        SLAB: 0.25,             // 床の厚さ（床面から下へ）
        B1_Y: -3.30,            // 地下ケーブル室の床
        F1_Y: 0.0,              // 1F 電力室の床
        MID_Y: 3.65,            // 1Fと2Fの間のケーブル室の床
        F2_Y: 5.90,             // 2F 制御室の床
        ROOF_Y: 8.95,           // 屋根スラブの上面
        ROW1_Z: 1.3,            // 盤の1列目（工場側）の中心
        ROW2_Z: 5.9,            // 盤の2列目の中心
        STAIR_X: -12.0,         // 階段室と各部屋の境
        ROOMS: Object.freeze({  // 各部屋の範囲（X）
            hv: [-12, -4], tr: [-4, 0.6], drive: [0.6, 8.8], lv: [8.8, 15],
            plc: [-12, -1], pcs: [-1, 5], inst: [5, 11], ups: [11, 15]
        }),
        SHAFT: Object.freeze({ x: 14.45, z: 7.4 })      // 中間階と地下をつなぐケーブル立坑
    });

    /** 棟の中の座標を、ラインの座標へ直す */
    function elecToWorld(building, zMin, p) {
        return [building.cx - p[0], p[1], zMin - ELEC_LAYOUT.GAP - p[2]];
    }

    /** 点Pから円(中心C, 半径r)へ引いた接線の、上側の接点を返す（帯鋼がコイルへ食い込まないようにする） */
    function upperTangent(cx, cy, r, px, py) {
        const d = Math.hypot(px - cx, py - cy);
        if (!isFinite(d) || !isFinite(r) || r <= 0 || d <= r) return [cx, cy + (r > 0 ? r : 0)];
        const a = Math.atan2(py - cy, px - cx);
        const b = Math.acos(r / d);
        const p = [cx + r * Math.cos(a + b), cy + r * Math.sin(a + b)];
        const q = [cx + r * Math.cos(a - b), cy + r * Math.sin(a - b)];
        return p[1] >= q[1] ? p : q;
    }

    global.ZRM.upperTangent = upperTangent;
    global.ZRM.ZRM_LAYOUT = ZRM_LAYOUT;
    global.ZRM.PLTCM_LAYOUT = PLTCM_LAYOUT;
    global.ZRM.CGL_LAYOUT = CGL_LAYOUT;
    global.ZRM.HSM_LAYOUT = HSM_LAYOUT;
    global.ZRM.STEEL_LAYOUT = STEEL_LAYOUT;
    global.ZRM.ELEC_LAYOUT = ELEC_LAYOUT;
    global.ZRM.elecToWorld = elecToWorld;
    global.ZRM.tileFloor = tileFloor;
})(window);
