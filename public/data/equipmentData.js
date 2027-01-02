/**
 * 20段リバースミル（ZRM）V2 全機器マスターデータ（8エリア・69機器）
 * 実設備スケール・階層配置（1F/B1F/電気室/2F運転室）・単独動作確認定義を含む。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const AREAS = [
        { id: 'entry', name: '1. 入側設備（POR・正面台車・重量計）', color: '#38bdf8' },
        { id: 'left', name: '2. 左テンションリール側（LTR・計測・水切り）', color: '#60a5fa' },
        { id: 'mill', name: '3. 20段ミル本体（2種ハウジング・機構・スプレー）', color: '#f59e0b' },
        { id: 'right', name: '4. 右テンションリール側（RTR・計測・水切り）', color: '#34d399' },
        { id: 'rollchange', name: '5. ロール組替・2F運転室・センサー', color: '#f472b6' },
        { id: 'drive', name: '6. 主電動機・駆動装置', color: '#a78bfa' },
        { id: 'hydraulic', name: '7. 地下B1F 油圧装置（HPU・弁台・配管）', color: '#fb7185' },
        { id: 'coolant', name: '8. 地下B1F クーラント・排気装置', color: '#2dd4bf' }
    ];

    const EQUIPMENT_LIST = [
        // ============================================================
        // 1. 入側設備 (Entry)
        // ============================================================
        {
            id: 'entry_skid_scale',
            areaId: 'entry',
            name: '入側コイルスキッド＆ロードセル重量計',
            enName: 'Entry Coil Skid & Load-Cell Weighing Scale',
            shortName: '入側スキッド/重量計',
            floorContext: '1f',
            description: 'POR正面（操作側 +Z）に設置された母材コイル待機スキッド。4点式ロードセルを内蔵し、コイル装入前に実質量（ton）を自動計量してライン計算機へ伝送します。',
            specs: [
                { label: '秤量 / 精度', value: '最大 30 ton / ±0.1% FS' },
                { label: '計量方式', value: '4点圧縮ロードセル＋デジタル指示計' },
                { label: '配置', value: 'POR正面 Z = +6.4m' }
            ],
            cameraPos: [-17.05, 3.2, 8.8],
            cameraTarget: [-14.75, 0.8, 6.2],
            labelPos: [-14.75, 1.8, 6.4],
            insideMill: false
        },
        {
            id: 'entry_coil_car',
            areaId: 'entry',
            name: '入側正面挿入コイルカー（高さ調整機構付）',
            enName: 'Entry Front-Loading Coil Car with Lift',
            shortName: '入側コイルカー',
            floorContext: '1f',
            description: 'スキッドから母材コイルを油圧シザー/シリンダー高さ調整機構で持ち上げ、POR正面（+Z）からZ軸ピットレールに沿って水平挿入する台車です。手前の高さ用PHOTO CELLで一時停止し、コイルを上げて外径を測り、中心をドラムの高さに合わせてから挿入します。',
            specs: [
                { label: '挿入方式', value: '正面（操作側 +Z）Z軸走行挿入' },
                { label: '高さ調整機構', value: '油圧リフトシリンダー＋ガイド（ストローク 750mm）' },
                { label: '最大積載能力', value: '25 ton' }
            ],
            actions: [
                { key: 'entryCarZ', label: '正面挿入位置 (Z走行)', min: 0, max: 1, step: 0.02, unit: '位置', presets: [{ name: 'スキッド側', value: 0 }, { name: 'POR挿入', value: 1 }] },
                { key: 'entryCarLift', label: 'クレードル高さ調整', min: 0, max: 1, step: 0.02, unit: '高さ', presets: [{ name: '下限', value: 0 }, { name: '軸心一致', value: 0.7 }] }
            ],
            cameraPos: [-13.25, 4.4, 5.6],
            cameraTarget: [-14.75, -0.8, 3.2],
            labelPos: [-14.75, 0.6, 3.6],
            insideMill: false
        },
        {
            id: 'por',
            areaId: 'entry',
            name: 'ペイオフリール（POR・ドラム拡縮機構）',
            enName: 'Pay-Off Reel (Expandable Mandrel)',
            shortName: 'POR本体',
            floorContext: '1f',
            description: '4分割ウェッジセグメントを油圧シリンダーで拡縮し、コイル内径（φ508mm）を強固にチャックして後方張力を与えながら巻き戻す巻戻機です。',
            specs: [
                { label: 'ドラム径（拡縮範囲）', value: 'φ485 ～ φ520 mm（定格 φ508）' },
                { label: '最大コイル外径', value: 'φ1,850 mm / 25 ton' },
                { label: '最大後方張力', value: '120 kN' }
            ],
            actions: [
                { key: 'porExpand', label: 'ドラム拡縮（ウェッジ）', min: 0, max: 1, step: 0.05, unit: '拡張率', presets: [{ name: '縮径(着脱)', value: 0 }, { name: '拡径(把持)', value: 1 }] }
            ],
            cameraPos: [-16.75, 3.0, 3.6],
            cameraTarget: [-14.75, 1.1, 0],
            labelPos: [-14.75, 2.25, 0],
            insideMill: false
        },
        {
            id: 'por_snubber',
            areaId: 'entry',
            name: 'POR スナバーロール',
            enName: 'POR Snubber Roll',
            shortName: 'PORスナバー',
            floorContext: '1f',
            description: 'コイル結束バンド切断時や口出し時にコイル外周を上方から油圧押し付けし、スプリングバックによる巻き緩みを防止する押えロール装置です。',
            specs: [
                { label: 'ロール材質', value: '高耐摩耗ウレタンライニング' },
                { label: '駆動', value: '油圧スイングアーム圧下' }
            ],
            actions: [
                { key: 'porSnubber', label: 'スナバー押え開閉', min: 0, max: 1, step: 0.05, unit: '押付', presets: [{ name: '開放待機', value: 0 }, { name: 'コイル押付', value: 1 }] }
            ],
            cameraPos: [-16.65, 3.1, 3.0],
            cameraTarget: [-14.75, 1.75, 0],
            labelPos: [-15.05, 2.45, 0.3],
            insideMill: false
        },
        {
            id: 'por_outboard',
            areaId: 'entry',
            name: 'POR 先端支持（アウトボード軸受）',
            enName: 'POR Outboard Support Bearing',
            shortName: 'POR先端支持',
            floorContext: '1f',
            description: '片持ちドラムの操作側（+Z）の先端を支える装置です。重いコイルを載せても、ドラムが垂れるのを防ぎます。腕は水平に動き、リールの正面へ張り出してから、軸の向きにはめ込みます。最後に、スリーブと呼ばれるクランプの爪が軸をつかみ、ドラムと一緒に回ります。コイルを出し入れする時は、爪を開き、軸から抜いて、横へ水平に退きます。コイルを、差し込んだ後は、ドラムを拡げる前に閉じてコイルの重さに備えます。',
            specs: [
                { label: '開閉方式', value: '水平に張り出し、軸へはめ込んで、スリーブ（爪）で固定' },
                { label: '支持荷重', value: '125 kN' }
            ],
            actions: [
                { key: 'porOutboard', label: '先端支持の着脱', min: 0, max: 1, step: 0.05, unit: '状態', presets: [{ name: '支持閉(圧延)', value: 0 }, { name: '退避開(搬入)', value: 1 }] }
            ],
            cameraPos: [-16.25, 2.2, 3.2],
            cameraTarget: [-14.75, 1.0, 1.0],
            labelPos: [-14.75, 1.6, 1.25],
            insideMill: false
        },
        {
            id: 'por_peeler',
            areaId: 'entry',
            name: 'POR 先端口出し装置（スイング＆ピラー）',
            enName: 'POR Peeler Opener (Swing Arm & Pillar)',
            shortName: 'POR口出し装置',
            floorContext: '1f',
            description: '昇降ピラー上に搭載された油圧スイング式ピーラーナイフ。母材コイルの外周先端を剥離し、先端をテーブルに乗せ、右斜め上へ向けて先端と同じ速さで前進して、ベンディングロールとピンチロールへ渡します。ピンチロールがつかむと下がって待避します。',
            specs: [
                { label: '構造', value: '昇降ガイドピラー＋旋回スイングアーム＋チゼル刃' },
                { label: '動作', value: 'ピラー昇降 約700mm / スイング角度 約60° / テーブル前後 550mm' }
            ],
            actions: [
                { key: 'porPeelerPillar', label: 'ピラー高さ昇降', min: 0, max: 1, step: 0.05, unit: '昇降', presets: [{ name: '下限待機', value: 0 }, { name: '口出し高さ', value: 1 }] },
                { key: 'porPeelerSwing', label: 'スイング刃進退', min: 0, max: 1, step: 0.05, unit: 'スイング', presets: [{ name: '退避', value: 0 }, { name: '先端剥離', value: 1 }] },
                { key: 'porPeelerSlide', label: 'テーブル前後', min: 0, max: 1, step: 0.05, unit: '前進', presets: [{ name: 'コイル側', value: 0 }, { name: 'ベンディングロール側', value: 1 }] }
            ],
            cameraPos: [-14.2, 2.8, 3.2],
            cameraTarget: [-13.2, 1.45, 0],
            labelPos: [-13.2, 2.25, 0.5],
            insideMill: false
        },
        {
            id: 'por_bender',
            areaId: 'entry',
            name: 'ベンディングロール（POR出口・3本ロール）',
            enName: 'Bending Roll (3-Roll Straightener at POR Exit)',
            shortName: 'ベンディングロール',
            floorContext: '1f',
            description: 'ペイオフリールの出口で、下2本のロールの間へ上ロールを油圧で押し下げ、下向きに曲がっている先端（コイルの巻きぐせ）を、上向きの反りへ曲げ直します。先端がロールやテーブルに引っ掛からず、下巻きのリールにも沿いやすくなります。先端が抜けると上ロールは開いて待機します。',
            specs: [
                { label: '構成', value: '下ロール2本（駆動）＋上ロール1本（油圧昇降）' },
                { label: 'ロール径', value: 'φ200 mm × 3本' }
            ],
            actions: [
                { key: 'porBender', label: '上ロール押し下げ', min: 0, max: 1, step: 0.05, unit: '押込', presets: [{ name: '開放待機', value: 0 }, { name: '曲げ', value: 1 }] }
            ],
            cameraPos: [-13.6, 2.9, 3.4],
            cameraTarget: [-12.42, 1.65, 0],
            labelPos: [-12.42, 2.6, 0],
            insideMill: false
        },
        {
            id: 'pinch_roll',
            areaId: 'entry',
            name: 'ピンチロール＆通板テーブルガイド',
            enName: 'Pinch Roll & Entry Threading Guide',
            shortName: 'ピンチロール',
            floorContext: '1f',
            description: 'ピーラーで口出しされた帯鋼先端を上下ロールで挟持・送り出しし、昇降式通板テーブルを経由して空LTR上を通過させミルへ導きます。',
            specs: [
                { label: 'ロール径', value: 'φ260 mm × 2本（電動駆動付）' },
                { label: '圧下方式', value: '油圧シリンダー押付' }
            ],
            cameraPos: [-12.4, 2.8, 3.6],
            cameraTarget: [-11.6, 1.65, 0],
            labelPos: [-11.6, 2.4, 0],
            insideMill: false
        },

        // ============================================================
        // 2. 左テンションリール側 (LTR)
        // ============================================================
        {
            id: 'ltr',
            areaId: 'left',
            name: '左テンションリール（LTR・拡縮＆グリッパー）',
            enName: 'Left Tension Reel (Mandrel & Gripper)',
            shortName: 'LTR本体',
            floorContext: '1f',
            description: '油圧拡縮ドラムと内蔵スロットグリッパーを備え、偶数パスの巻取りと奇数パスの巻戻しを行う主要リールです。帯鋼はデフレクターロールから下り、リールの下側へ入って巻き付きます（下巻き）。スリーブに巻く方式と、グリッパーで板端をつかんで巻く方式を選べます。グリッパー方式では、つかんだ後に板をたわませ、正寸・逆寸で確かめてから巻き始めます。最終パスでは小コイルが残り、リワインドでは製品を巻き取ります。',
            specs: [
                { label: 'ドラム径', value: 'φ508 mm（油圧ウェッジ拡縮）' },
                { label: 'グリッパー', value: 'くさび式油圧クランプ内蔵' },
                { label: '最大張力', value: '350 kN' }
            ],
            actions: [
                { key: 'ltrExpand', label: 'ドラム拡縮', min: 0, max: 1, step: 0.05, unit: '拡張', presets: [{ name: '縮径', value: 0 }, { name: '拡径', value: 1 }] },
                { key: 'ltrGripper', label: 'グリッパー開閉', min: 0, max: 1, step: 0.05, unit: 'クランプ', presets: [{ name: '開放', value: 0 }, { name: '板端把持', value: 1 }] }
            ],
            cameraPos: [-8.2, 2.8, 3.8],
            cameraTarget: [-6.6, 1.1, 0],
            labelPos: [-6.6, 2.25, 0],
            insideMill: false
        },
        {
            id: 'ltr_stripper',
            areaId: 'left',
            name: 'LTR ストリッパープレート装置',
            enName: 'LTR Coil Stripper Plate',
            shortName: 'LTRストリッパー',
            floorContext: '1f',
            description: 'LTR上でコイルを払い出す際、リール背面（-Z側）からリング状の油圧プレートを操作側（+Z）へ押し出し、コイルをドラムから確実に抜き取ります。',
            specs: [
                { label: '押出ストローク', value: '1,450 mm（油圧ツインシリンダー）' },
                { label: '推力', value: '180 kN' }
            ],
            actions: [
                { key: 'ltrStripper', label: 'ストリッパー押出位置', min: 0, max: 1, step: 0.05, unit: '押出', presets: [{ name: '背面待機', value: 0 }, { name: '前方押出', value: 1 }] }
            ],
            cameraPos: [-8.5, 2.4, 2.8],
            cameraTarget: [-6.6, 1.1, -0.5],
            labelPos: [-6.6, 1.95, -0.8],
            insideMill: false
        },
        {
            id: 'ltr_outboard',
            areaId: 'left',
            name: 'LTR 先端支持（アウトボード軸受）',
            enName: 'LTR Outboard Support Bearing',
            shortName: 'LTR先端支持',
            floorContext: '1f',
            description: 'LTRのドラムの先の軸を支え、大きな張力でも曲がらないようにします。腕は水平に動き、リールの正面へ張り出してから、軸の向きにはめ込みます。最後に、スリーブと呼ばれるクランプの爪が軸をつかみ、ドラムと一緒に回ります。スリーブ（紙管）の挿入やコイル抜取の時は、爪を開き、軸から抜いて、横へ水平に退きます。',
            specs: [
                { label: '開閉方式', value: '水平に張り出し、軸へはめ込んで、スリーブ（爪）で固定' },
                { label: '許容ラジアル荷重', value: '380 kN' }
            ],
            actions: [
                { key: 'ltrOutboard', label: '先端支持の着脱', min: 0, max: 1, step: 0.05, unit: '状態', presets: [{ name: '支持閉', value: 0 }, { name: '開放', value: 1 }] }
            ],
            cameraPos: [-8.0, 2.2, 3.0],
            cameraTarget: [-6.6, 1.0, 1.0],
            labelPos: [-6.6, 1.6, 1.25],
            insideMill: false
        },
        {
            id: 'ltr_sleeve_inserter',
            areaId: 'left',
            name: 'LTR スリーブ挿入装置',
            enName: 'LTR Sleeve Insertion System',
            shortName: 'LTRスリーブ挿入',
            floorContext: '1f',
            description: '薄板・高級表面材の巻き疵（グリッパー段差疵）を防ぐため、鋼製または紙製スリーブを待機台からLTRドラムへ自動旋回・挿入する装置です。リワインドの前にも新しいスリーブを装着します。',
            specs: [
                { label: '動作軸', value: '旋回スイング＋Z軸油圧プッシャー' },
                { label: '適用スリーブ', value: 'スチール / ペーパースリーブ φ508mm' }
            ],
            actions: [
                { key: 'ltrSleeveSwing', label: 'スリーブ旋回位置', min: 0, max: 1, step: 0.05, unit: '旋回', presets: [{ name: '待機位置', value: 0 }, { name: 'リール軸心', value: 1 }] },
                { key: 'ltrSleevePush', label: 'スリーブ挿入ストローク', min: 0, max: 1, step: 0.05, unit: '挿入', presets: [{ name: '引込', value: 0 }, { name: '装着完了', value: 1 }] }
            ],
            cameraPos: [-9.2, 2.5, 4.2],
            cameraTarget: [-7.4, 1.2, 1.2],
            labelPos: [-7.9, 2.0, 1.6],
            insideMill: false
        },
        {
            id: 'left_belt_wrapper',
            areaId: 'left',
            name: '左ベルトラッパー（スイング・上下アーム・張力）',
            enName: 'Left Belt Wrapper (Swing / Arms / Tensioner)',
            shortName: '左ベルトラッパー',
            floorContext: '1f',
            description: 'スイングフレーム、独立開閉する上下抱込アーム、および油圧ベルト張力調整シリンダーを備え、帯鋼端部をLTRへ確実に巻き付けます。',
            specs: [
                { label: '機構', value: '台車進退＋スイング＋上下アーム開閉＋ベルト張力シリンダー' },
                { label: 'ベルト条数', value: '高耐久無端ベルト × 2条' }
            ],
            actions: [
                { key: 'leftBwEngage', label: '台車進退・スイング抱込', min: 0, max: 1, step: 0.05, unit: '進退', presets: [{ name: '待機位置', value: 0 }, { name: '巻付位置', value: 1 }] },
                { key: 'leftBwArms', label: '上下アーム開閉', min: 0, max: 1, step: 0.05, unit: '閉合', presets: [{ name: '開放', value: 0 }, { name: '抱込締付', value: 1 }] },
                { key: 'leftBwTension', label: 'ベルト張力シリンダー', min: 0, max: 1, step: 0.05, unit: '張力', presets: [{ name: '弛緩', value: 0 }, { name: '高張力', value: 1 }] }
            ],
            cameraPos: [-8.8, 2.8, 3.8],
            cameraTarget: [-7.0, 1.15, 0],
            labelPos: [-7.6, 2.25, 0.7],
            insideMill: false
        },
        {
            id: 'left_coil_car',
            areaId: 'left',
            name: '左正面挿入コイルカー＆重量計付スキッド',
            enName: 'Left Front Coil Car & Scale Skid',
            shortName: '左コイルカー/計量台',
            floorContext: '1f',
            description: 'LTR正面（+Z）ピット上をZ軸走行し、昇降テーブルで分割後の小コイルや、リワインド後の製品コイルをスリーブごと受け取って搬出・計量する正面挿入式コイルカーとロードセルスキッドです。',
            specs: [
                { label: '挿入方式', value: '正面（+Z）Z軸走行＋油圧高さ調整' },
                { label: 'スキッド重量計', value: 'ロードセル内蔵 30 ton' }
            ],
            actions: [
                { key: 'leftCarZ', label: '正面挿入位置 (Z走行)', min: 0, max: 1, step: 0.02, unit: '位置', presets: [{ name: 'スキッド側', value: 0 }, { name: 'LTR下', value: 1 }] },
                { key: 'leftCarLift', label: 'クレードル高さ調整', min: 0, max: 1, step: 0.02, unit: '高さ', presets: [{ name: '下限', value: 0 }, { name: '上限', value: 1 }] }
            ],
            cameraPos: [-8.5, 4.2, 8.4],
            cameraTarget: [-6.6, -0.6, 5.4],
            labelPos: [-6.6, 0.6, 3.6],
            insideMill: false
        },
        {
            id: 'left_shear',
            areaId: 'left',
            name: '左シャー（ミル入側）',
            enName: 'Left Shear (Mill Entry Side)',
            shortName: '左シャー',
            floorContext: '1f',
            description: 'ペイオフリール側のミル入口にあるシャーです。1パス目の後に、ペイオフリールから抜けた尾端の不良部を切り落とし、左リールへ安定してかみ込ませます。通板の先端は切りません。',
            specs: [
                { label: '方式', value: '油圧ギロチン式（固定下刃＋傾斜上刃）' },
                { label: '切り端の処理', value: '刃の下の回収箱へ落下' }
            ],
            actions: [
                { key: 'leftShearCut', label: '上刃の下降', min: 0, max: 1, step: 0.05, unit: '下降', presets: [{ name: '開放待機', value: 0 }, { name: '切断', value: 1 }] }
            ],
            cameraPos: [-5.58, 3.0, 4.2],
            cameraTarget: [-4.13, 1.6, 0],
            labelPos: [-4.13, 3.2, 0],
            insideMill: false
        },
        {
            id: 'left_deflector',
            areaId: 'left',
            name: '左デフレクターロール（小型駆動モーター付）',
            enName: 'Left Deflector Roll with Auxiliary Drive Motor',
            shortName: '左デフレクター',
            floorContext: '1f',
            description: '水平パスラインとLTR間の帯鋼角度を変換する大径ロール。スリップ疵防止のため、駆動側軸端に小型補助駆動ギアードモーターを備えています。',
            specs: [
                { label: 'ロール径 / 胴長', value: 'φ580 mm / 1,450 mm' },
                { label: '補助駆動', value: 'ACインバータ駆動ギアードモーター 15 kW' }
            ],
            cameraPos: [-5.88, 2.5, 3.5],
            cameraTarget: [-4.88, 1.4, 0],
            labelPos: [-4.88, 2.15, 0],
            insideMill: false
        },
        {
            id: 'left_shape_roll',
            areaId: 'left',
            name: '左形状計ロール（小型駆動モーター付）',
            enName: 'Left Shape Meter Roll with Drive Motor',
            shortName: '左形状計ロール',
            floorContext: '1f',
            description: '幅方向に多分割されたピエゾ/圧電式センサーローターにより帯鋼の張力分布（板形状・耳波・中伸び）を計測。小径同期駆動モーターを搭載しています。',
            specs: [
                { label: '測定ゾーン数', value: '25 mmピッチ × 52ゾーン' },
                { label: '補助駆動', value: '同期駆動モーター 11 kW＋ロータリーエンコーダ' }
            ],
            cameraPos: [-4.2, 2.4, 3.2],
            cameraTarget: [-3.4, 1.55, 0],
            labelPos: [-3.4, 2.15, 0],
            insideMill: false
        },
        {
            id: 'left_xray',
            areaId: 'left',
            name: '左X線板厚計',
            enName: 'Left X-Ray Thickness Gauge',
            shortName: '左X線板厚計',
            floorContext: '1f',
            description: '非接触X線吸収方式で圧延板厚を連続測定し、AGC自動板厚制御系へリアルタイム信号を送ります。',
            specs: [
                { label: '測定範囲 / 精度', value: '0.05 ～ 6.00 mm / ±0.1%' }
            ],
            cameraPos: [-3.4, 2.6, 3.2],
            cameraTarget: [-2.7, 1.75, 0],
            labelPos: [-2.7, 2.4, 0],
            insideMill: false
        },
        {
            id: 'left_finish_wiper',
            areaId: 'left',
            name: '左フィニッシュワイパーロール＆エアナイフ',
            enName: 'Left Finish Wiper Roll & Air Knife',
            shortName: '左フィニッシュワイパー',
            floorContext: '1f',
            description: 'ミル出側の最終水切り・脱油を行う精密ゴムロール対と高圧エアナイフノズル。仕上げパス後の表面オイル残りを極小化します。',
            specs: [
                { label: '構成', value: '上下精密ニトリルゴムロール＋スリットエアナイフ' }
            ],
            actions: [
                { key: 'leftWiperGap', label: 'ワイパーロール圧下開閉', min: 0, max: 1, step: 0.05, unit: '開閉', presets: [{ name: '開放', value: 0 }, { name: '挟持水切', value: 1 }] }
            ],
            cameraPos: [-2.8, 2.4, 2.8],
            cameraTarget: [-2.1, 1.65, 0],
            labelPos: [-2.1, 2.2, 0],
            insideMill: false
        },
        {
            id: 'left_rough_wiper',
            areaId: 'left',
            name: '左ラフワイパーロール（粗水切り）',
            enName: 'Left Rough Wiper Roll',
            shortName: '左ラフワイパー',
            floorContext: '1f',
            description: 'ミル直近で大量の圧延油クーラントを一次掻き取りし、ミル内ドレンパンへ回収する粗水切りロール対です。',
            specs: [
                { label: '構成', value: '上下粗水切りゴムロール＋油切りプレート' }
            ],
            actions: [
                { key: 'leftWiperGap', label: 'ラフワイパー圧下開閉', min: 0, max: 1, step: 0.05, unit: '開閉', presets: [{ name: '開放', value: 0 }, { name: '押付水切', value: 1 }] }
            ],
            cameraPos: [-2.2, 2.4, 2.6],
            cameraTarget: [-1.65, 1.65, 0],
            labelPos: [-1.65, 2.05, 0.45],
            insideMill: false
        },

        // ============================================================
        // 3. 20段ミル本体 (20-High Mill Stand)
        // ============================================================
        {
            id: 'mill_housing',
            areaId: 'mill',
            name: 'ミルハウジング（モノブロック / 分割 2パターン）',
            enName: 'Mill Housing (Monoblock / Split Pattern)',
            shortName: 'ミルハウジング',
            floorContext: '1f',
            description: '一体鋳鋼製の「モノブロック型」と、タイロッドで締結し上部が昇降分離できる「分割ハウジング型」の2パターンを切り替えられます。',
            specs: [
                { label: 'パターンA', value: 'モノブロック一体型ハウジング（超高剛性）' },
                { label: 'パターンB', value: '上下分割型ハウジング（油圧タイロッド・昇降分離）' },
                { label: '質量', value: '約 88 ton' }
            ],
            actions: [
                { key: 'housingType', label: 'ハウジング形式切替 (0:モノブロック / 1:分割)', min: 0, max: 1, step: 1, unit: '形式', presets: [{ name: 'モノブロック', value: 0 }, { name: '分割ハウジング', value: 1 }] },
                { key: 'splitHousingLift', label: '分割ハウジング上部昇降（※分割時）', min: 0, max: 1, step: 0.05, unit: '開放', presets: [{ name: '締結閉', value: 0 }, { name: '上部上昇開放', value: 1 }] }
            ],
            cameraPos: [3.6, 3.2, 5.4],
            cameraTarget: [0, 1.85, 0],
            labelPos: [0, 4.2, 0],
            insideMill: false
        },
        {
            id: 'mill_front_door',
            areaId: 'mill',
            name: 'ミル前面ドア',
            enName: 'Mill Front Door',
            shortName: '前面ドア',
            floorContext: '1f',
            description: '圧延油飛散防止とバックアップ軸の前面支持を兼ねる油圧スイングドア。単独操作またはロール組替時に自動開閉します。',
            specs: [
                { label: '開閉方式', value: '油圧スイング＋ロックシリンダー' }
            ],
            actions: [
                { key: 'millDoorOpen', label: '前面ドア開閉角度', min: 0, max: 1, step: 0.05, unit: '開度', presets: [{ name: '全閉ロック', value: 0 }, { name: '全開', value: 1 }] }
            ],
            cameraPos: [1.8, 2.3, 4.4],
            cameraTarget: [0, 1.65, 1.2],
            labelPos: [0, 2.65, 1.6],
            insideMill: false
        },
        {
            id: 'passline_adjust',
            areaId: 'mill',
            name: 'パスライン調整機構（下部ウェッジ＆ジャッキ）',
            enName: 'Passline Height Adjustment Mechanism',
            shortName: 'パスライン調整',
            floorContext: '1f',
            description: 'ワークロール研削後の径変化（例：φ85→φ72mm）に合わせて下側ロールクラスター全体の高さを微調整し、基準パスライン（1,650mm）を一定に保つウェッジ＋油圧ジャッキ機構です。',
            specs: [
                { label: '調整方式', value: '電動ウォームジャッキ＋テーパーウェッジ' },
                { label: '調整ストローク', value: '±25 mm（精度 0.02 mm）' }
            ],
            actions: [
                { key: 'passlineOffset', label: 'パスライン高さ調整量', min: -1, max: 1, step: 0.05, unit: '変位', presets: [{ name: '下限(-25mm)', value: -1 }, { name: '基準(0)', value: 0 }, { name: '上限(+25mm)', value: 1 }] }
            ],
            cameraPos: [1.9, 1.1, 3.2],
            cameraTarget: [0, 0.72, 0],
            labelPos: [0.85, 0.75, 1.1],
            insideMill: true
        },
        {
            id: 'wr_rolls',
            areaId: 'mill',
            name: 'ワークロール（WR・上下2本）',
            enName: 'Work Rolls (Upper & Lower)',
            shortName: 'ワークロール(WR)',
            floorContext: '1f',
            description: '帯鋼に直接接触して圧延する小径ロール。高圧下圧延が可能で、ロール組替台車により前面から迅速交換されます。',
            specs: [
                { label: 'ロール径 / 胴長', value: 'φ75 mm × 1,450 mm' }
            ],
            cameraPos: [1.3, 1.85, 2.4],
            cameraTarget: [0, 1.65, 0],
            labelPos: [0.35, 1.65, 0.9],
            insideMill: true
        },
        {
            id: 'imr1_rolls',
            areaId: 'mill',
            name: '第1中間ロール（1st IMR・上下計4本）',
            enName: '1st Intermediate Rolls (4 Rolls)',
            shortName: '第1中間ロール',
            floorContext: '1f',
            description: 'テーパー部を軸方向にシフトすることで板幅端部のエッジドロップ・耳伸びを抑制する中間ロール（上下各2本）です。',
            specs: [
                { label: 'ロール径 / 本数', value: 'φ140 mm × 4本' }
            ],
            cameraPos: [1.5, 2.05, 2.6],
            cameraTarget: [0, 1.65, 0],
            labelPos: [-0.45, 1.9, 0.9],
            insideMill: true
        },
        {
            id: 'imr_shift_mech',
            areaId: 'mill',
            name: '第1中間ロール 軸方向シフト機構',
            enName: '1st IMR Axial Shifting Mechanism',
            shortName: 'IMRシフト機構',
            floorContext: '1f',
            description: '上下4本の第1中間ロールをZ軸方向（前後方向）に逆位相でシフト駆動し、有効支持幅を変化させる油圧シフトシリンダー＆クロスヘッド機構です。',
            specs: [
                { label: 'シフトストローク', value: '±150 mm（油圧サーボ位置制御）' },
                { label: '制御連動', value: '形状計フィードバック自動シフト' }
            ],
            actions: [
                { key: 'imrShift', label: '1st IMR 軸方向シフト量', min: -1, max: 1, step: 0.05, unit: 'シフト', presets: [{ name: '-150mm', value: -1 }, { name: '中立(0)', value: 0 }, { name: '+150mm', value: 1 }] }
            ],
            cameraPos: [1.7, 2.0, 2.8],
            cameraTarget: [0, 1.65, 0.85],
            labelPos: [-0.8, 1.85, 1.15],
            insideMill: true
        },
        {
            id: 'imr2_rolls',
            areaId: 'mill',
            name: '第2中間ロール（2nd IMR・上下計6本）',
            enName: '2nd Intermediate Rolls (6 Rolls / 4 Driven)',
            shortName: '第2中間ロール',
            floorContext: '1f',
            description: '上下各3本・計6本。外側4本が4軸ユニバーサルスピンドルから駆動力を受ける駆動ロールです。',
            specs: [
                { label: 'ロール径 / 構成', value: 'φ230 mm × 6本（駆動4＋アイドル2）' }
            ],
            cameraPos: [1.7, 2.25, 2.8],
            cameraTarget: [0, 1.65, 0],
            labelPos: [0.55, 2.05, 0.9],
            insideMill: true
        },
        {
            id: 'bub_rolls',
            areaId: 'mill',
            name: 'バックアップベアリング（BUB・A〜H 8軸）',
            enName: 'Back-Up Bearings (Shafts A-H)',
            shortName: 'バックアップ(BUB)',
            floorContext: '1f',
            description: '最外周8軸に並ぶ偏心サドル付き分割ベアリング群。圧延反力をハウジングへ伝達し、クラウン形状を支えます。',
            specs: [
                { label: '軸数 / 外径', value: 'A〜H 8軸 / φ380 mm' }
            ],
            cameraPos: [1.9, 2.45, 3.0],
            cameraTarget: [0, 1.65, 0],
            labelPos: [-0.6, 2.45, 0.85],
            insideMill: true
        },
        {
            id: 'screwdown_asu',
            areaId: 'mill',
            name: '圧下装置＆AS-Uクラウン調整装置',
            enName: 'Hydraulic Screwdown & AS-U Crown Control',
            shortName: '圧下・AS-U装置',
            floorContext: '1f',
            description: '油圧圧下シリンダーによる板厚制御（AGC）と、7ゾーン独立AS-Uアクチュエータによるロールベンディング／クラウン制御を行います。',
            specs: [
                { label: '最大圧延荷重', value: '6,000 kN' },
                { label: '形状制御', value: 'AS-U 7ゾーン（耳波・中伸び補正）' }
            ],
            actions: [
                { key: 'asuCrown', label: 'AS-U クラウン補正量', min: -1, max: 1, step: 0.05, unit: 'クラウン', presets: [{ name: '凹(中伸び抑制)', value: -1 }, { name: 'フラット', value: 0 }, { name: '凸(耳波抑制)', value: 1 }] }
            ],
            cameraPos: [2.2, 4.4, 3.8],
            cameraTarget: [0, 3.4, 0],
            labelPos: [0, 4.0, 0.5],
            insideMill: false
        },
        {
            id: 'spray_strip_coolant',
            areaId: 'mill',
            name: 'ストリップクーラント噴射ヘッダー',
            enName: 'Strip Cooling Spray Headers',
            shortName: 'ストリップ冷却',
            floorContext: '1f',
            description: 'ミル入側・出側の帯鋼上面・下面へ大流量の圧延油を直接噴射し、板温上昇を抑える専用ストリップクーラントヘッダーです。',
            specs: [
                { label: '噴射対象', value: '帯鋼上下面（入側・出側）' },
                { label: '系統圧力', value: '0.4 MPa / 大流量ノズル' }
            ],
            cameraPos: [2.2, 2.2, 3.2],
            cameraTarget: [0.9, 1.65, 0],
            labelPos: [1.1, 2.05, 0.45],
            insideMill: true
        },
        {
            id: 'spray_wr_coolant',
            areaId: 'mill',
            name: '上下入出側ワークロール（WR）クーラントスプレー',
            enName: 'Upper/Lower Entry/Exit WR Coolant Sprays',
            shortName: 'WRクーラント',
            floorContext: '1f',
            description: '上下ワークロールの入側・出側バイト部（計4系統）をピンポイント冷却・潤滑し、ヒートスクラッチやサーマルクラウンを防止する高圧ゾーンノズル群です。',
            specs: [
                { label: '噴射系統', value: '上入側WR・上出側WR・下入側WR・下出側WR（4系統）' },
                { label: '噴射圧力', value: '0.8 MPa（ゾーン別流量制御）' }
            ],
            cameraPos: [1.6, 2.0, 2.6],
            cameraTarget: [0, 1.65, 0],
            labelPos: [-0.95, 1.65, 0.5],
            insideMill: true
        },
        {
            id: 'spray_imr_coolant',
            areaId: 'mill',
            name: '上下中間ロール（IMR）冷却潤滑スプレー',
            enName: 'Upper/Lower IMR Cooling & Lubrication Sprays',
            shortName: 'IMRクーラント',
            floorContext: '1f',
            description: '第1・第2中間ロールの接触面および軸方向シフト摺動部を冷却・潤滑する専用スプレーヘッダー（上下2系統）です。',
            specs: [
                { label: '噴射対象', value: '上下 1st IMR / 2nd IMR 接触面' },
                { label: '噴射圧力', value: '0.5 MPa' }
            ],
            cameraPos: [1.8, 2.3, 2.8],
            cameraTarget: [0, 1.9, 0],
            labelPos: [0.95, 2.35, 0.45],
            insideMill: true
        },

        // ============================================================
        // 4. 右テンションリール側 (RTR)
        // ============================================================
        {
            id: 'right_rough_wiper',
            areaId: 'right',
            name: '右ラフワイパーロール（粗水切り）',
            enName: 'Right Rough Wiper Roll',
            shortName: '右ラフワイパー',
            floorContext: '1f',
            description: 'ミル右側出側の一次粗水切り用ゴムロール対です。',
            specs: [{ label: '構成', value: '上下粗水切りゴムロール' }],
            actions: [
                { key: 'rightWiperGap', label: 'ラフワイパー圧下開閉', min: 0, max: 1, step: 0.05, unit: '開閉', presets: [{ name: '開放', value: 0 }, { name: '押付水切', value: 1 }] }
            ],
            cameraPos: [2.2, 2.4, 2.6],
            cameraTarget: [1.65, 1.65, 0],
            labelPos: [1.65, 2.05, 0.45],
            insideMill: false
        },
        {
            id: 'right_finish_wiper',
            areaId: 'right',
            name: '右フィニッシュワイパーロール＆エアナイフ',
            enName: 'Right Finish Wiper Roll & Air Knife',
            shortName: '右フィニッシュワイパー',
            floorContext: '1f',
            description: '製品巻取前の最終脱油水切りロールとエアナイフ装置です。',
            specs: [{ label: '構成', value: '上下精密ゴムロール＋高圧エアナイフ' }],
            actions: [
                { key: 'rightWiperGap', label: 'フィニッシュワイパー開閉', min: 0, max: 1, step: 0.05, unit: '開閉', presets: [{ name: '開放', value: 0 }, { name: '挟持水切', value: 1 }] }
            ],
            cameraPos: [2.8, 2.4, 2.8],
            cameraTarget: [2.1, 1.65, 0],
            labelPos: [2.1, 2.2, 0],
            insideMill: false
        },
        {
            id: 'right_xray',
            areaId: 'right',
            name: '右X線板厚計',
            enName: 'Right X-Ray Thickness Gauge',
            shortName: '右X線板厚計',
            floorContext: '1f',
            description: '奇数パス時の出側製品板厚をリアルタイム高精度測定するX線板厚計です。',
            specs: [{ label: '測定範囲 / 精度', value: '0.05 ～ 6.00 mm / ±0.1%' }],
            cameraPos: [3.4, 2.6, 3.2],
            cameraTarget: [2.7, 1.75, 0],
            labelPos: [2.7, 2.4, 0],
            insideMill: false
        },
        {
            id: 'right_shape_roll',
            areaId: 'right',
            name: '右形状計ロール（小型駆動モーター付）',
            enName: 'Right Shape Meter Roll with Drive Motor',
            shortName: '右形状計ロール',
            floorContext: '1f',
            description: '最終製品を含む奇数パス側の帯鋼フラットネス分布を計測する分割形状計ロール。同期駆動用小型モーターを内蔵しています。',
            specs: [
                { label: '測定ゾーン数', value: '25 mmピッチ × 52ゾーン' },
                { label: '補助駆動', value: '同期駆動ギアードモーター 11 kW' }
            ],
            cameraPos: [4.2, 2.4, 3.2],
            cameraTarget: [3.4, 1.55, 0],
            labelPos: [3.4, 2.15, 0],
            insideMill: false
        },
        {
            id: 'right_shear',
            areaId: 'right',
            name: '右シャー（ミル出側）',
            enName: 'Right Shear (Mill Exit Side)',
            shortName: '右シャー',
            floorContext: '1f',
            description: '右テンションリール側のミル出口にあるシャーです。最終パスの後にミルを開いて止め、帯鋼を左の小コイル側と右の製品コイル側に分割します。リワインドの終わりには、板厚が外れた部分（オフゲージ材）を右リールに残すために切断します。',
            specs: [
                { label: '方式', value: '油圧ギロチン式（固定下刃＋傾斜上刃）' },
                { label: '切り端の処理', value: '刃の下の回収箱へ落下' }
            ],
            actions: [
                { key: 'rightShearCut', label: '上刃の下降', min: 0, max: 1, step: 0.05, unit: '下降', presets: [{ name: '開放待機', value: 0 }, { name: '切断', value: 1 }] }
            ],
            cameraPos: [5.58, 3.0, 4.2],
            cameraTarget: [4.13, 1.6, 0],
            labelPos: [4.13, 3.2, 0],
            insideMill: false
        },
        {
            id: 'right_deflector',
            areaId: 'right',
            name: '右デフレクターロール（小型駆動モーター付）',
            enName: 'Right Deflector Roll with Auxiliary Drive Motor',
            shortName: '右デフレクター',
            floorContext: '1f',
            description: '右テンションリールへのパス角度を案内する大径ロール。軸端にスリップ防止用の小型駆動ギアードモーターを装備しています。',
            specs: [
                { label: 'ロール径 / 胴長', value: 'φ580 mm / 1,450 mm' },
                { label: '補助駆動', value: 'ACインバータ駆動ギアードモーター 15 kW' }
            ],
            cameraPos: [5.88, 2.5, 3.5],
            cameraTarget: [4.88, 1.4, 0],
            labelPos: [4.88, 2.15, 0],
            insideMill: false
        },
        {
            id: 'rtr',
            areaId: 'right',
            name: '右テンションリール（RTR・拡縮＆グリッパー）',
            enName: 'Right Tension Reel (Mandrel & Gripper)',
            shortName: 'RTR本体',
            floorContext: '1f',
            description: '奇数パスおよび最終製品コイルの巻取を行う右側テンションリール。左リールと同じく下巻きです。標準ではグリッパーで先端をつかんで直接巻きます。グリッパーの溝はドラムの上側で待ちます。先端を溝の奥まで差し込んでつかみ、板を上へたわませてから正寸・逆寸で確かめ、溝を下へ回して下巻きで巻き始めます。つかんだ先端の上に板が重なるので、コイルには段差ができます。最後に左リールのスリーブへ巻き直します。このときオフゲージ材を少し残し、スクラップコイルとして右から払い出します。スリーブ方式も選べ、その場合は右からスリーブごと払い出します。',
            specs: [
                { label: 'ドラム径', value: 'φ508 mm（油圧ウェッジ拡縮）' },
                { label: '最大張力', value: '350 kN' }
            ],
            actions: [
                { key: 'rtrExpand', label: 'ドラム拡縮', min: 0, max: 1, step: 0.05, unit: '拡張', presets: [{ name: '縮径', value: 0 }, { name: '拡径', value: 1 }] },
                { key: 'rtrGripper', label: 'グリッパー開閉', min: 0, max: 1, step: 0.05, unit: 'クランプ', presets: [{ name: '開放', value: 0 }, { name: '板端把持', value: 1 }] }
            ],
            cameraPos: [8.2, 2.8, 3.8],
            cameraTarget: [6.6, 1.1, 0],
            labelPos: [6.6, 2.25, 0],
            insideMill: false
        },
        {
            id: 'rtr_stripper',
            areaId: 'right',
            name: 'RTR ストリッパープレート装置',
            enName: 'RTR Coil Stripper Plate',
            shortName: 'RTRストリッパー',
            floorContext: '1f',
            description: '最終製品コイル払出時にリール背面（-Z側）からコイルを前方へ押し出し、右コイルカーへ安全に移載する油圧プッシャープレートです。',
            specs: [
                { label: '押出ストローク', value: '1,450 mm / 推力 180 kN' }
            ],
            actions: [
                { key: 'rtrStripper', label: 'ストリッパー押出位置', min: 0, max: 1, step: 0.05, unit: '押出', presets: [{ name: '背面待機', value: 0 }, { name: '前方押出', value: 1 }] }
            ],
            cameraPos: [8.5, 2.4, 2.8],
            cameraTarget: [6.6, 1.1, -0.5],
            labelPos: [6.6, 1.95, -0.8],
            insideMill: false
        },
        {
            id: 'rtr_outboard',
            areaId: 'right',
            name: 'RTR 先端支持（アウトボード軸受）',
            enName: 'RTR Outboard Support Bearing',
            shortName: 'RTR先端支持',
            floorContext: '1f',
            description: 'RTRのドラムの先の軸を支え、大きな張力でも曲がらないようにします。腕は水平に動き、リールの正面へ張り出してから、軸の向きにはめ込みます。最後に、スリーブと呼ばれるクランプの爪が軸をつかみ、ドラムと一緒に回ります。スリーブ（紙管）の挿入や製品コイル搬出の時は、爪を開き、軸から抜いて、横へ水平に退きます。',
            specs: [{ label: '開閉方式', value: '水平に張り出し、軸へはめ込んで、スリーブ（爪）で固定' }],
            actions: [
                { key: 'rtrOutboard', label: '先端支持の着脱', min: 0, max: 1, step: 0.05, unit: '状態', presets: [{ name: '支持閉', value: 0 }, { name: '開放', value: 1 }] }
            ],
            cameraPos: [8.0, 2.2, 3.0],
            cameraTarget: [6.6, 1.0, 1.0],
            labelPos: [6.6, 1.6, 1.25],
            insideMill: false
        },
        {
            id: 'rtr_sleeve_inserter',
            areaId: 'right',
            name: 'RTR スリーブ挿入装置',
            enName: 'RTR Sleeve Insertion System',
            shortName: 'RTRスリーブ挿入',
            floorContext: '1f',
            description: '製品巻取前にRTRドラムへ保護スリーブを自動装着する旋回＋油圧プッシャー式スリーブ挿入装置です。右リールをスリーブ方式にしたときに使います。',
            specs: [{ label: '動作軸', value: '旋回スイング＋Z軸油圧プッシャー' }],
            actions: [
                { key: 'rtrSleeveSwing', label: 'スリーブ旋回位置', min: 0, max: 1, step: 0.05, unit: '旋回', presets: [{ name: '待機位置', value: 0 }, { name: 'リール軸心', value: 1 }] },
                { key: 'rtrSleevePush', label: 'スリーブ挿入ストローク', min: 0, max: 1, step: 0.05, unit: '挿入', presets: [{ name: '引込', value: 0 }, { name: '装着完了', value: 1 }] }
            ],
            cameraPos: [9.2, 2.5, 4.2],
            cameraTarget: [7.4, 1.2, 1.2],
            labelPos: [7.9, 2.0, 1.6],
            insideMill: false
        },
        {
            id: 'right_belt_wrapper',
            areaId: 'right',
            name: '右ベルトラッパー（スイング・上下アーム・張力）',
            enName: 'Right Belt Wrapper (Swing / Arms / Tensioner)',
            shortName: '右ベルトラッパー',
            floorContext: '1f',
            description: 'スイング動作・上下アーム独立開閉・ベルト張力調整シリンダーを備え、第1パス通板時の先端をRTRへ確実に巻き付けます。右リールをスリーブ方式にしたときに使います。',
            specs: [
                { label: '機構', value: '台車進退＋スイング＋上下アーム開閉＋ベルト張力シリンダー' }
            ],
            actions: [
                { key: 'rightBwEngage', label: '台車進退・スイング抱込', min: 0, max: 1, step: 0.05, unit: '進退', presets: [{ name: '待機位置', value: 0 }, { name: '巻付位置', value: 1 }] },
                { key: 'rightBwArms', label: '上下アーム開閉', min: 0, max: 1, step: 0.05, unit: '閉合', presets: [{ name: '開放', value: 0 }, { name: '抱込締付', value: 1 }] },
                { key: 'rightBwTension', label: 'ベルト張力シリンダー', min: 0, max: 1, step: 0.05, unit: '張力', presets: [{ name: '弛緩', value: 0 }, { name: '高張力', value: 1 }] }
            ],
            cameraPos: [8.8, 2.8, 3.8],
            cameraTarget: [7.0, 1.15, 0],
            labelPos: [7.6, 2.25, 0.7],
            insideMill: false
        },
        {
            id: 'right_coil_car',
            areaId: 'right',
            name: '右正面挿入コイルカー（高さ調整機構付）',
            enName: 'Right Front-Unloading Coil Car with Lift',
            shortName: '右コイルカー',
            floorContext: '1f',
            description: 'RTR正面（+Z）ピット上をZ軸走行し、ストリッパーから押し出された製品コイルを油圧リフトで受け取り、出側計量スキッドへ搬出します。リワインドの後は、右リールに残したオフゲージ材のスクラップコイルを受け、クレーンへ渡します。',
            specs: [
                { label: '挿入方式', value: '正面（+Z）Z軸走行＋油圧高さ調整機構' }
            ],
            actions: [
                { key: 'rightCarZ', label: '正面走行位置 (Z走行)', min: 0, max: 1, step: 0.02, unit: '位置', presets: [{ name: '出側スキッド', value: 0 }, { name: 'RTR下', value: 1 }] },
                { key: 'rightCarLift', label: 'クレードル高さ調整', min: 0, max: 1, step: 0.02, unit: '高さ', presets: [{ name: '下限', value: 0 }, { name: '受取高さ', value: 0.7 }] }
            ],
            cameraPos: [8.5, 4.2, 8.4],
            cameraTarget: [6.6, -0.6, 5.4],
            labelPos: [6.6, 0.6, 3.6],
            insideMill: false
        },
        {
            id: 'exit_skid_scale',
            areaId: 'right',
            name: '出側コイルスキッド＆ロードセル重量計',
            enName: 'Exit Coil Skid & Load-Cell Weighing Scale',
            shortName: '出側スキッド/重量計',
            floorContext: '1f',
            description: 'RTR正面のZ軸終端に配置された製品コイル搬出スキッド。4点ロードセルにより製品コイル質量を最終計量します。',
            specs: [
                { label: '秤量 / 精度', value: '最大 30 ton / ±0.1% FS' },
                { label: '配置', value: 'RTR正面 Z = +6.4m' }
            ],
            cameraPos: [9.2, 3.2, 8.8],
            cameraTarget: [6.6, 0.8, 6.2],
            labelPos: [6.6, 1.8, 6.4],
            insideMill: false
        },

        // ============================================================
        // 5. ロール組替・2F運転室・センサー (Roll Change / Pulpit / Sensors)
        // ============================================================
        {
            id: 'roll_change_rails',
            areaId: 'rollchange',
            name: 'ロール組替走行レール',
            enName: 'Roll Change Rails',
            shortName: '組替レール',
            floorContext: '1f',
            description: 'ミル前面（X = 0, Z = +1.5〜+7.5m）に敷設された精密リニアガイドレール。',
            specs: [{ label: 'レール長', value: '6,000 mm（Z軸）＋ クロスシフトレール' }],
            cameraPos: [2.8, 2.5, 7.2],
            cameraTarget: [0, 0.3, 4.5],
            labelPos: [0, 0.55, 4.5],
            insideMill: false
        },
        {
            id: 'roll_changer_carriage',
            areaId: 'rollchange',
            name: 'ワークロール組替台車',
            enName: 'Work Roll Changing Carriage',
            shortName: 'ロール組替台車',
            floorContext: '1f',
            description: 'ミル前面から上下2本のワークロールを油圧クランプで同時抽出・新ロール挿入する専用交換台車です。',
            specs: [{ label: '交換対象', value: 'ワークロール上下2本同時（自動交換 約3分）' }],
            actions: [
                { key: 'rcCarriageZ', label: '台車Z走行（ミル接近）', min: 0, max: 1, step: 0.05, unit: '接近', presets: [{ name: '待機位置', value: 0 }, { name: 'ミル前位置', value: 1 }] },
                { key: 'rcArmExtend', label: '抽出フォーク進退', min: 0, max: 1, step: 0.05, unit: '伸縮', presets: [{ name: '引込', value: 0 }, { name: 'ミル内把持', value: 1 }] }
            ],
            cameraPos: [3.2, 3.0, 8.2],
            cameraTarget: [0.4, 1.4, 5.2],
            labelPos: [0, 2.35, 5.6],
            insideMill: false
        },
        {
            id: 'roll_rack',
            areaId: 'rollchange',
            name: '新旧ワークロール待機ラック',
            enName: 'New / Used Work Roll Rack',
            shortName: 'ロール待機ラック',
            floorContext: '1f',
            description: '研磨済みの新ワークロールと抜取後の使用済ワークロールを仮置きする2連待機ラックです。',
            specs: [{ label: '収容能力', value: '上下2本 × 2セット' }],
            cameraPos: [4.4, 2.6, 8.0],
            cameraTarget: [2.2, 1.2, 5.6],
            labelPos: [2.2, 2.1, 5.6],
            insideMill: false
        },
        {
            id: 'operator_pulpit',
            areaId: 'rollchange',
            name: '2F 運転室（オペレーターパルピット）',
            enName: '2F Elevated Operator Pulpit',
            shortName: '2F運転室',
            floorContext: 'pulpit',
            description: 'ロール組替台車の手前（FL +3.6m, Z = +9.5m）に配置された高架式ガラス張り運転室。傾斜フロントガラス越しにミル・各リール・組替作業を一望しながら操作卓・多連HMIで運転監視を行います。',
            specs: [
                { label: '床レベル / 配置', value: '2F (FL +3.6m) / 操作側 Z = +9.5m' },
                { label: '内部設備', value: '操作デスク・運転と連動する圧延モニター3画面・運転椅子×2・階段' }
            ],
            cameraPos: [6.5, 6.2, 14.5],
            cameraTarget: [1.5, 4.4, 7.5],
            labelPos: [2.0, 6.4, 9.5],
            insideMill: false
        },
        {
            id: 'line_sensors',
            areaId: 'rollchange',
            name: 'ライン一般センサー群（光電・近接・エンコーダ）',
            enName: 'Line Sensors (Photoelectric / Proximity / Encoders)',
            shortName: '一般センサー群',
            floorContext: '1f',
            description: '通板先端検出用の光電センサー、ロールエンド・ドア閉鎖確認用リミット/近接スイッチ、リール・デフレクター速度同期用ロータリーエンコーダー群です。',
            specs: [
                { label: '光電センサー', value: '入出側通板・破断検知 × 6箇所' },
                { label: '近接/リミットSW', value: 'ドア・コイルカー・先端支持位置検出' },
                { label: 'エンコーダ', value: 'POR/LTR/RTR/デフレクタ 高分解能パルス出力' }
            ],
            cameraPos: [-3.5, 3.4, 5.8],
            cameraTarget: [-2.0, 1.5, 0.5],
            labelPos: [-5.4, 1.9, 0.9],
            insideMill: false
        },

        // ============================================================
        // 6. 主電動機・駆動装置（電気室棟は electricalData.js）
        // ============================================================
        {
            id: 'spindles',
            areaId: 'drive',
            name: '4軸ユニバーサルスピンドル',
            enName: '4-Axis Universal Spindles',
            shortName: '4軸スピンドル',
            floorContext: '1f',
            description: 'ピニオンスタンドと第2中間ロール4本を連結し大トルクを伝達するユニバーサルジョイント軸です。',
            specs: [{ label: '構成', value: '4軸（上下各2軸）ギア/クロス継手' }],
            cameraPos: [3.4, 2.8, -1.8],
            cameraTarget: [0, 1.65, -2.5],
            labelPos: [0, 2.35, -2.5],
            insideMill: false
        },
        {
            id: 'pinion_stand',
            areaId: 'drive',
            name: 'ピニオンスタンド＆減速機',
            enName: 'Pinion Stand & Reduction Gearbox',
            shortName: 'ピニオンスタンド',
            floorContext: '1f',
            description: '主電動機からの動力を4軸へ均等分配する高精度ヘリカルギアボックスです。',
            specs: [{ label: '出力軸', value: '4軸均等分配・強制潤滑' }],
            cameraPos: [3.6, 3.0, -4.2],
            cameraTarget: [0, 1.65, -4.8],
            labelPos: [0, 2.85, -4.8],
            insideMill: false
        },
        {
            id: 'main_motor',
            areaId: 'drive',
            name: 'ミル主電動機（タンデムメインモーター）',
            enName: 'Main Mill Drive Motor',
            shortName: '主電動機',
            floorContext: '1f',
            description: '20段ミル圧延動力を供給する大容量可変速ACベクトルモーターです。',
            specs: [{ label: '定格出力', value: '3,500 kW（タンデム2連）' }],
            cameraPos: [4.2, 3.2, -6.5],
            cameraTarget: [0, 1.6, -7.2],
            labelPos: [0, 2.9, -7.2],
            insideMill: false
        },
        {
            id: 'ltr_drive',
            areaId: 'drive',
            name: 'LTR駆動モーター＆減速機',
            enName: 'LTR Drive Motor & Gearbox',
            shortName: 'LTR駆動装置',
            floorContext: '1f',
            description: '左テンションリールの張力制御用ベクトルモーター＆減速機です。',
            specs: [{ label: '定格出力', value: '1,800 kW' }],
            cameraPos: [-4.6, 3.0, -5.2],
            cameraTarget: [-6.6, 1.2, -3.0],
            labelPos: [-6.6, 2.4, -3.0],
            insideMill: false
        },
        {
            id: 'rtr_drive',
            areaId: 'drive',
            name: 'RTR駆動モーター＆減速機',
            enName: 'RTR Drive Motor & Gearbox',
            shortName: 'RTR駆動装置',
            floorContext: '1f',
            description: '右テンションリールの張力制御用ベクトルモーター＆減速機です。',
            specs: [{ label: '定格出力', value: '1,800 kW' }],
            cameraPos: [8.4, 3.0, -5.2],
            cameraTarget: [6.6, 1.2, -3.0],
            labelPos: [6.6, 2.4, -3.0],
            insideMill: false
        },
        {
            id: 'por_drive',
            areaId: 'drive',
            name: 'POR駆動モーター＆減速機',
            enName: 'POR Drive Motor & Gearbox',
            shortName: 'POR駆動装置',
            floorContext: '1f',
            description: 'PORへ回生ブレーキによる後方張力および通板駆動力を与えるユニットです。',
            specs: [{ label: '定格出力', value: '450 kW' }],
            cameraPos: [-12, 2.8, -5.4],
            cameraTarget: [-14, 1, -3.1],
            labelPos: [-14, 2.1, -3],
            insideMill: false
        },

        // ============================================================
        // 7. 地下B1F 油圧装置 (Basement Hydraulic)
        // ============================================================
        {
            id: 'hpu_unit',
            areaId: 'hydraulic',
            name: '地下B1F：メイン油圧ユニット（HPU）',
            enName: 'Basement B1F: Main Hydraulic Power Unit',
            shortName: '地下HPUユニット',
            floorContext: 'basement',
            description: '地下に置いた高圧側の油圧ユニットです。ミルの圧下とクラウン調整（AS-U）へ、素早く動かせる高圧の油を送ります。リールやコイルカーなどへ送る低圧側は、別のユニットに分けています。',
            specs: [
                { label: '設置階層', value: '地下 B1F (FL -4.0m)' },
                { label: '供給圧力', value: '約28 MPa（高圧側・代表値）' }
            ],
            cameraPos: [-9.5, -0.5, -9.8],
            cameraTarget: [-6.5, -2.5, -6.2],
            labelPos: [-6.5, -1.0, -6.2],
            insideMill: false
        },
        {
            id: 'servo_valve_stand',
            areaId: 'hydraulic',
            name: '地下B1F：高圧圧下サーボバルブスタンド',
            enName: 'Basement B1F: AGC / AS-U Servo Valve Stand',
            shortName: '地下サーボ弁台',
            floorContext: 'basement',
            description: '地下B1Fから1Fミル圧下シリンダー・AS-Uクラウン調整へ高応答油圧を供給するサーボバルブマニホールド台です。',
            specs: [
                { label: '設置階層', value: '地下 B1F (FL -4.0m)' },
                { label: '搭載弁', value: '高応答サーボバルブ × 9系統' }
            ],
            cameraPos: [-4.2, -0.8, -7.8],
            cameraTarget: [-2.6, -2.7, -4.5],
            labelPos: [-2.6, -1.6, -4.5],
            insideMill: false
        },
        {
            id: 'aux_valve_stand',
            areaId: 'hydraulic',
            name: '地下B1F：補助油圧バルブスタンド',
            enName: 'Basement B1F: Auxiliary Hydraulic Valve Stand',
            shortName: '地下補助油圧弁台',
            floorContext: 'basement',
            description: '地下B1Fに配置され、コイルカー・先端支持・ピーラー・ベルトラッパー・ドア・スリーブ挿入装置等の補機油圧を制御する電磁弁マニホールドです。',
            specs: [
                { label: '設置階層', value: '地下 B1F (FL -4.0m)' },
                { label: '制御系統', value: '16連電磁切換弁マニホールド' }
            ],
            cameraPos: [-6.2, -0.8, -7.8],
            cameraTarget: [-4.4, -2.7, -4.5],
            labelPos: [-4.4, -1.6, -4.5],
            insideMill: false
        },
        {
            id: 'hydraulic_piping',
            areaId: 'hydraulic',
            name: '高圧油圧ライザー配管系統（B1F→1F）',
            enName: 'High-Pressure Hydraulic Riser Piping',
            shortName: '油圧ライザー配管',
            floorContext: 'basement',
            description: '地下B1FのHPU・各弁台から床スラブを貫通して1Fミル・リール補機へ高圧作動油を立ち上げるシームレス高圧配管です。',
            specs: [{ label: '配管系統', value: '高圧供給：オレンジ / 戻り：濃赤' }],
            cameraPos: [-5.0, 0.4, -6.8],
            cameraTarget: [-3.0, -1.2, -2.8],
            labelPos: [-3.2, -0.5, -2.5],
            insideMill: false
        },

        // ============================================================
        // 8. 地下B1F クーラント・排気装置 (Basement Coolant & Exhaust)
        // ============================================================
        {
            id: 'coolant_tank',
            areaId: 'coolant',
            name: '地下B1F：圧延油クーラントタンク',
            enName: 'Basement B1F: Rolling Oil Coolant Tank',
            shortName: '地下クーラントタンク',
            floorContext: 'basement',
            description: '1Fミルからの自然流下ドレンを受け入れるため地下B1Fに設置された45,000Lの二槽式圧延油タンク（ダーティ槽・クリーン槽）です。',
            specs: [
                { label: '設置階層 / 容量', value: '地下 B1F (FL -4.0m) / 45,000 L' }
            ],
            cameraPos: [9.8, -0.5, -10.2],
            cameraTarget: [6.8, -2.4, -6.8],
            labelPos: [6.8, -0.9, -6.8],
            insideMill: false
        },
        {
            id: 'coolant_pump',
            areaId: 'coolant',
            name: '地下B1F：クーラント供給ポンプユニット',
            enName: 'Basement B1F: Coolant Supply Pump Unit',
            shortName: '地下クーラントポンプ',
            floorContext: 'basement',
            description: '地下B1Fタンクから清浄圧延油を吸い上げ、1Fミルのストリップ・WR・IMR各系統ヘッダーへ圧送する3連多段遠心ポンプです。',
            specs: [
                { label: '設置階層 / 吐出', value: '地下 B1F / 2,400 L/min (0.8 MPa)' }
            ],
            cameraPos: [5.8, -0.8, -8.2],
            cameraTarget: [4.0, -2.8, -5.8],
            labelPos: [4.0, -1.7, -5.8],
            insideMill: false
        },
        {
            id: 'coolant_filter',
            areaId: 'coolant',
            name: '地下B1F：クーラント濾過装置',
            enName: 'Basement B1F: Precoat Filter & Magnetic Separator',
            shortName: '地下濾過装置',
            floorContext: 'basement',
            description: '地下B1Fに配置されたマグネットセパレーター＋2連プレコート圧力濾過塔。圧延油中の摩耗鉄粉を1〜3μmまで除去します。',
            specs: [{ label: '濾過精度', value: '1 ～ 3 μm' }],
            cameraPos: [8.4, -0.6, -7.2],
            cameraTarget: [6.6, -2.4, -4.4],
            labelPos: [6.6, -1.2, -4.4],
            insideMill: false
        },
        {
            id: 'coolant_cooler',
            areaId: 'coolant',
            name: '地下B1F：プレート式熱交換器（クーラー）',
            enName: 'Basement B1F: Plate Heat Exchanger',
            shortName: '地下熱交換器',
            floorContext: 'basement',
            description: '地下B1Fで圧延油を設定温度（45℃±1℃）へ冷却するステンレス製プレート熱交換器です。',
            specs: [{ label: '温度制御精度', value: '45.0 ± 1.0 ℃' }],
            cameraPos: [11.0, -0.8, -8.2],
            cameraTarget: [9.0, -2.6, -5.6],
            labelPos: [9.0, -1.5, -5.6],
            insideMill: false
        },
        {
            id: 'coolant_piping',
            areaId: 'coolant',
            name: 'クーラント供給ライザー＆ドレン配管',
            enName: 'Coolant Supply Riser & Drain Piping',
            shortName: 'クーラント配管',
            floorContext: 'basement',
            description: '地下B1Fポンプ・クーラーから1Fミルの分離ヘッダー（ストリップ/WR/IMR）へ立ち上がる供給管と、ミル下部ピットからタンクへ戻る太径ドレン管です。',
            specs: [{ label: '識別色', value: '供給：シアン / 回収ドレン：ダークティール' }],
            cameraPos: [4.8, 0.4, -4.8],
            cameraTarget: [2.4, -1.0, -2.5],
            labelPos: [2.6, -0.4, -2.5],
            insideMill: false
        },
        {
            id: 'fume_exhaust',
            areaId: 'coolant',
            name: 'ヒューム排気フード＆ダクト・ミストコレクター',
            enName: 'Fume Exhaust Hood, Duct & Mist Collector',
            shortName: 'ヒューム排気設備',
            floorContext: '1f',
            description: 'ミル上部から圧延油ミストを吸引し、背面ダクト経由でミストコレクターへ送る排気設備です。',
            specs: [{ label: '排気風量', value: '350 m³/min（CO2自動消火連動）' }],
            cameraPos: [4.5, 5.8, 3.5],
            cameraTarget: [0, 4.4, -3.5],
            labelPos: [0, 5.0, -2.2],
            insideMill: false
        }
    ];

    const EQUIPMENT_MAP = {};
    EQUIPMENT_LIST.forEach(function (eq) {
        EQUIPMENT_MAP[eq.id] = eq;
    });

    global.ZRM.EQUIPMENT_AREAS = AREAS;
    global.ZRM.EQUIPMENT_LIST = EQUIPMENT_LIST;
    global.ZRM.EQUIPMENT_MAP = EQUIPMENT_MAP;
})(window);
