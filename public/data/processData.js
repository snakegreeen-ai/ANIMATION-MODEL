/**
 * 20段リバースミル（ZRM）V2 圧延工程・拡張フロー・板形状パラメータ・ロール組替シーケンス定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const COIL_SPEC = {
        material: 'SUS304 冷延帯鋼',
        widthMm: 1250,
        entryThicknessMm: 3.00,
        finalThicknessMm: 0.40,
        coilMassTon: 18.0,
        innerRadiusM: 0.254,      // φ508mm 実寸準拠
        entryOuterRadiusM: 0.88   // φ1,760mm 実寸準拠
    };

    function buildPassSchedules(passCount) {
        const schedules = {
            3: [
                { pass: 1, dir: 1, from: 'por', to: 'rtr', hIn: 3.00, hOut: 1.65, speedMpm: 240, tensionInKn: 85, tensionOutKn: 145, forceKn: 4200, durationSec: 22.0, rawFlatness: 18 },
                { pass: 2, dir: -1, from: 'rtr', to: 'ltr', hIn: 1.65, hOut: 0.85, speedMpm: 360, tensionInKn: 135, tensionOutKn: 165, forceKn: 4850, durationSec: 24.0, rawFlatness: -14 },
                { pass: 3, dir: 1, from: 'ltr', to: 'rtr', hIn: 0.85, hOut: 0.40, speedMpm: 480, tensionInKn: 140, tensionOutKn: 120, forceKn: 4400, durationSec: 26.0, rawFlatness: 6 }
            ],
            5: [
                { pass: 1, dir: 1, from: 'por', to: 'rtr', hIn: 3.00, hOut: 2.05, speedMpm: 220, tensionInKn: 85, tensionOutKn: 140, forceKn: 3800, durationSec: 20.0, rawFlatness: 16 },
                { pass: 2, dir: -1, from: 'rtr', to: 'ltr', hIn: 2.05, hOut: 1.38, speedMpm: 320, tensionInKn: 135, tensionOutKn: 165, forceKn: 4300, durationSec: 22.0, rawFlatness: -15 },
                { pass: 3, dir: 1, from: 'ltr', to: 'rtr', hIn: 1.38, hOut: 0.90, speedMpm: 420, tensionInKn: 145, tensionOutKn: 170, forceKn: 4700, durationSec: 24.0, rawFlatness: 12 },
                { pass: 4, dir: -1, from: 'rtr', to: 'ltr', hIn: 0.90, hOut: 0.58, speedMpm: 500, tensionInKn: 150, tensionOutKn: 155, forceKn: 4550, durationSec: 25.0, rawFlatness: -8 },
                { pass: 5, dir: 1, from: 'ltr', to: 'rtr', hIn: 0.58, hOut: 0.40, speedMpm: 560, tensionInKn: 130, tensionOutKn: 115, forceKn: 4100, durationSec: 27.0, rawFlatness: 4 }
            ],
            7: [
                { pass: 1, dir: 1, from: 'por', to: 'rtr', hIn: 3.00, hOut: 2.25, speedMpm: 200, tensionInKn: 80, tensionOutKn: 135, forceKn: 3600, durationSec: 18.0, rawFlatness: 15 },
                { pass: 2, dir: -1, from: 'rtr', to: 'ltr', hIn: 2.25, hOut: 1.68, speedMpm: 290, tensionInKn: 130, tensionOutKn: 155, forceKn: 4050, durationSec: 20.0, rawFlatness: -14 },
                { pass: 3, dir: 1, from: 'ltr', to: 'rtr', hIn: 1.68, hOut: 1.24, speedMpm: 370, tensionInKn: 140, tensionOutKn: 165, forceKn: 4450, durationSec: 21.0, rawFlatness: 11 },
                { pass: 4, dir: -1, from: 'rtr', to: 'ltr', hIn: 1.24, hOut: 0.90, speedMpm: 440, tensionInKn: 145, tensionOutKn: 168, forceKn: 4700, durationSec: 22.0, rawFlatness: -10 },
                { pass: 5, dir: 1, from: 'ltr', to: 'rtr', hIn: 0.90, hOut: 0.65, speedMpm: 510, tensionInKn: 145, tensionOutKn: 155, forceKn: 4500, durationSec: 23.0, rawFlatness: 7 },
                { pass: 6, dir: -1, from: 'rtr', to: 'ltr', hIn: 0.65, hOut: 0.49, speedMpm: 560, tensionInKn: 135, tensionOutKn: 135, forceKn: 4250, durationSec: 24.0, rawFlatness: -5 },
                { pass: 7, dir: 1, from: 'ltr', to: 'rtr', hIn: 0.49, hOut: 0.40, speedMpm: 600, tensionInKn: 120, tensionOutKn: 110, forceKn: 3900, durationSec: 25.0, rawFlatness: 3 }
            ]
        };
        return schedules[passCount] || null;
    }

    /** winding: 左右リールの巻付け方式 { ltr, rtr }（'sleeve' | 'gripper'）。右がグリッパーのとき、最後にリワインドを行う */
    function buildRollingFlowSteps(passCount, winding) {
        const sleeveL = !winding || winding.ltr !== 'gripper';
        const sleeveR = Boolean(winding) && winding.rtr === 'sleeve';
        const passes = buildPassSchedules(passCount);
        if (!passes) return null;
        // グリッパー方式の時だけ、差し込み・把持・正寸逆寸の確認の時間を足す（zrmGripper.js）。gripAt: 先端がリールへ届く時刻
        const GRIP = global.ZRM.ZRM_GRIP.SEC;

        const steps = [
            {
                id: 'sleeve_and_loading',
                type: 'loading',
                label: sleeveR ? '1. スリーブ装着＆正面コイル搬入（計量スキッド → 正面コイルカー → POR）' : '1. 正面コイル搬入（計量スキッド → 正面コイルカー → POR）',
                shortLabel: sleeveR ? 'スリーブ/正面搬入' : '正面搬入',
                durationSec: 28.0,
                activeEquipment: [
                    'entry_skid_scale', 'entry_coil_car', 'por', 'por_outboard', 'por_snubber',
                    'aux_valve_stand', 'hpu_unit', 'zrm_er_mcc1', 'zrm_overhead_crane'
                ].concat(sleeveR ? ['rtr_sleeve_inserter', 'rtr_outboard', 'exit_skid_scale'] : ['left_coil_car'])
            },
            {
                id: 'peeler_and_threading',
                type: 'threading',
                label: '2. ピーラー口出し＆通板（テーブルが構える → 板をはがして載せる → ベンディングロールで先端を曲げ直す → ピンチ → 開いたミル → ' + (sleeveR ? '右ベルトラッパー' : '右グリッパーへ差し込み・把持 → 正寸・逆寸で確認') + ' → RTR）',
                shortLabel: '口出し・通板',
                durationSec: 38.0 + (sleeveR ? 0 : GRIP),
                reachSec: 31.0,     // 先端が右リールへ届くまで（zrmThreading.js）
                gripAt: 31.0,
                gripSec: sleeveR ? 0 : GRIP,
                activeEquipment: [
                    'por', 'por_drive', 'por_snubber', 'por_peeler', 'por_bender', 'pinch_roll', 'line_sensors',
                    'left_deflector', 'mill_housing', 'wr_rolls', 'right_deflector',
                    'rtr', 'rtr_drive', 'rtr_thread_table', 'aux_valve_stand'
                ].concat(sleeveR ? ['right_belt_wrapper'] : [])
            }
        ];

        passes.forEach(function (p) {
            const isForward = p.dir === 1;
            const fromLabel = p.from.toUpperCase();
            const toLabel = p.to.toUpperCase();
            const active = [
                'mill_housing', 'wr_rolls', 'imr1_rolls', 'imr_shift_mech', 'imr2_rolls', 'bub_rolls',
                'screwdown_asu', 'passline_adjust',
                'spray_strip_coolant', 'spray_wr_coolant', 'spray_imr_coolant',
                'left_rough_wiper', 'left_finish_wiper', 'left_xray', 'left_shape_roll', 'left_deflector',
                'right_rough_wiper', 'right_finish_wiper', 'right_xray', 'right_shape_roll', 'right_deflector',
                'spindles', 'pinion_stand', 'main_motor', 'rtr', 'rtr_drive', 'line_sensors', 'operator_pulpit',
                'zrm_er_drv_conv1', 'zrm_er_drv_inv1', 'zrm_er_plc_hs1', 'zrm_er_inst1', 'zrm_er_inst2',
                'hpu_unit', 'servo_valve_stand', 'hydraulic_piping',
                'coolant_tank', 'coolant_pump', 'coolant_filter', 'coolant_cooler', 'coolant_piping', 'fume_exhaust'
            ];
            if (p.from === 'por') {
                active.push('por', 'por_drive', 'pinch_roll', 'por_outboard');
            } else {
                active.push('ltr', 'ltr_drive', 'ltr_outboard');
            }
            if (p.pass === 1) {
                active.push('zrm_overhead_crane');
            }

            steps.push({
                id: 'pass_' + p.pass,
                type: 'rolling',
                passInfo: p,
                label: (steps.length + 1) + '. Pass ' + p.pass + ' 圧延（' + fromLabel + (isForward ? ' → ' : ' ← ') + toLabel + ' | ' + p.hIn.toFixed(2) + '→' + p.hOut.toFixed(2) + 'mm）',
                shortLabel: 'Pass ' + p.pass + ' (' + fromLabel + '→' + toLabel + ')',
                durationSec: p.durationSec,
                activeEquipment: active
            });

            if (p.pass === 1) {
                steps.push({
                    id: 'tail_transfer_ltr',
                    type: 'tail_transfer',
                    label: (steps.length + 1) + '. 尾端抜け＆LTR巻付（POR尾端抜け → 左シャーで尾端切断 → ' + (sleeveL ? 'スリーブ装着 → 左ベルトラッパー巻付け' : '左グリッパーへ差し込み・把持 → 正寸・逆寸で確認 → 巻付け') + '）',
                    shortLabel: 'LTR巻付',
                    durationSec: 22.0 + (sleeveL ? 0 : GRIP),          // 先頭6秒: ペイオフリールから尾端が抜けて左シャーで停止
                    tailOutSec: 6.0,
                    gripAt: 15.92,              // 6 + 16×0.62
                    gripSec: sleeveL ? 0 : GRIP,
                    activeEquipment: ['por', 'pinch_roll', 'left_shear', 'left_deflector', 'ltr_thread_table', 'ltr', 'ltr_drive', 'aux_valve_stand', 'zrm_overhead_crane', 'entry_skid_scale'].concat(sleeveL ? ['left_belt_wrapper', 'ltr_sleeve_inserter'] : [])
                });
            }
        });

        const add = function (id, type, text, shortLabel, sec, active, extra) {
            steps.push(Object.assign({ id: id, type: type, label: (steps.length + 1) + '. ' + text, shortLabel: shortLabel, durationSec: sec, activeEquipment: active }, extra || {}));
        };
        const bySleeve = sleeveL ? 'スリーブごと' : 'コイルだけを';
        add('strip_dividing', 'dividing', '帯鋼の分割（ミル開放 → 右シャーで切断 → 未圧延部を含む端は左の小コイルへ、製品は右リールへ）', '分割', 22.0,
            ['mill_housing', 'right_shear', 'ltr', 'ltr_drive', 'rtr', 'rtr_drive', 'ltr_snubber', 'rtr_snubber', 'left_deflector', 'right_deflector', 'aux_valve_stand']);
        add('small_coil_unloading', 'unload_small', '小コイル払出し（左リールに残った小コイルを' + bySleeve + '抜き出し → 左コイルカー）', '小コイル払出し', 22.0,
            ['ltr', 'ltr_outboard', 'ltr_stripper', 'ltr_snubber', 'left_coil_car', 'aux_valve_stand', 'hpu_unit']);
        if (sleeveR) {
            // 右がスリーブ方式なら、製品は右リールからスリーブごと直接抜ける
            add('coil_unloading', 'unloading', '製品払出し（右リール → ストリッパー押出 → スリーブごと右コイルカー → 出側重量計スキッド）', '製品払出し・計量', 26.0,
                ['rtr', 'rtr_outboard', 'rtr_stripper', 'rtr_snubber', 'right_coil_car', 'exit_skid_scale', 'left_coil_car', 'zrm_overhead_crane', 'aux_valve_stand', 'hpu_unit'], { side: 'rtr' });
        } else {
            add('rewinding', 'rewind', 'リワインド運転（' + (sleeveL ? '左リールへ新しいスリーブ装着 → ' : '左グリッパーで把持して正寸・逆寸で確認 → ') + '右の製品コイルを、開いたミルを通して左リールへ巻き直し → オフゲージ材を右に残して右シャーで切断）', 'リワインド', 50.0 + (sleeveL ? 0 : GRIP),
                ['ltr', 'ltr_drive', 'rtr', 'rtr_drive', 'ltr_thread_table', 'ltr_snubber', 'rtr_snubber', 'mill_housing', 'right_shear', 'left_deflector', 'right_deflector', 'left_coil_car', 'zrm_overhead_crane', 'aux_valve_stand'].concat(sleeveL ? ['ltr_sleeve_inserter', 'left_belt_wrapper', 'ltr_outboard'] : []), { gripAt: 17.22, gripSec: sleeveL ? 0 : GRIP });
            add('coil_unloading', 'unload_left', '左右払出し（左：製品を' + bySleeve + '左スキッドへ／右：オフゲージ材のスクラップコイル → クレーンで搬出）', '左右払出し', 48.0,
                ['ltr', 'ltr_outboard', 'ltr_stripper', 'ltr_snubber', 'rtr_snubber', 'left_coil_car', 'rtr', 'rtr_outboard', 'rtr_stripper', 'right_coil_car', 'zrm_overhead_crane', 'aux_valve_stand', 'hpu_unit'], { side: 'ltr' });
        }

        return steps;
    }

    const ROLL_CHANGE_PHASES = [
        {
            id: 'rc_prep',
            start: 0.0,
            end: 0.14,
            label: 'RC-1. ミル停止・圧下開放・クーラント停止',
            activeEquipment: ['mill_housing', 'screwdown_asu', 'servo_valve_stand', 'spray_wr_coolant', 'spray_strip_coolant']
        },
        {
            id: 'rc_door_open',
            start: 0.14,
            end: 0.28,
            label: 'RC-2. ミル前面ドア 油圧開放',
            activeEquipment: ['mill_front_door', 'aux_valve_stand', 'hpu_unit', 'operator_pulpit']
        },
        {
            id: 'rc_approach',
            start: 0.28,
            end: 0.44,
            label: 'RC-3. ロール組替台車 ミル前面へ進入',
            activeEquipment: ['roll_change_rails', 'roll_changer_carriage', 'mill_front_door']
        },
        {
            id: 'rc_extract',
            start: 0.44,
            end: 0.64,
            label: 'RC-4. 使用済ワークロール（上下2本）クランプ・引抜き',
            activeEquipment: ['roll_changer_carriage', 'wr_rolls', 'roll_rack', 'mill_housing']
        },
        {
            id: 'rc_insert',
            start: 0.64,
            end: 0.84,
            label: 'RC-5. 台車横シフト＆新ワークロール挿入',
            activeEquipment: ['roll_changer_carriage', 'wr_rolls', 'roll_rack', 'roll_change_rails']
        },
        {
            id: 'rc_close',
            start: 0.84,
            end: 1.01,
            label: 'RC-6. 台車退避・前面ドア閉鎖・圧下プリセット復帰',
            activeEquipment: ['roll_changer_carriage', 'mill_front_door', 'screwdown_asu', 'roll_change_rails']
        }
    ];

    const CAMERA_PRESETS = {
        overview: { short: '全体', name: '全体ビュー', pos: [14.5, 14.0, 21.5], target: [-1.2, 0.6, -0.6] },
        entry: { short: '入側', name: '入側・ペイオフリール', pos: [-20.5, 5.2, 11.5], target: [-13.4, 1.5, 1.0] },
        left_reel: { short: '左リール', name: '左テンションリール', pos: [-9.6, 4.2, 8.4], target: [-6.0, 1.5, 0.4] },
        exit: { short: '出側', name: '右テンションリール・製品搬出', pos: [13.5, 5.2, 12.0], target: [7.2, 1.4, 1.6] },
        pulpit_view: { short: '運転室', name: '2F運転室視点', pos: [2.0, 4.85, 7.95], target: [-0.8, 1.45, 0.0] },
        pulpit_monitor: { short: '圧延モニター', name: '2F運転室のHMI（圧延モニター）', pos: [2.0, 5.10, 9.90], target: [2.0, 4.76, 8.66] },
        mill_cluster: { short: 'ロール', name: '20段ロール拡大', pos: [1.9, 2.9, -2.0], target: [0, 1.6, 0], xray: true },
        front: { short: 'ミル正面', name: '正面（操作側）', pos: [0, 3.0, 8.0], target: [0, 1.7, 0] },
        basement: { short: '地下', name: '地下B1F(油圧/油)', pos: [-10.5, -0.7, -10.4], target: [0.5, -3.0, -5.2], floor: true },
        roll_change: { short: 'ロール組替', name: 'ロール組替装置', pos: [-4.2, 3.8, 7.6], target: [1.2, 1.0, 3.8], xray: true },
        left_exit: { short: '左払出し', name: '左リール・小コイルと製品の払出し', pos: [-10.5, 5.0, 9.5], target: [-6.6, 1.1, 2.5] },
        both_reels: { short: '左右リール', name: '左右リールとミル（分割・リワインド）', pos: [0, 11.6, 9.6], target: [0, 0.8, -0.4] },
        both_exits: { short: '左右払出し', name: '左右の払出し（製品・スクラップコイル）', pos: [1.2, 16.5, 8.6], target: [1.2, 0.2, 3.6] }
    };

    global.ZRM.COIL_SPEC = COIL_SPEC;
    global.ZRM.buildPassSchedules = buildPassSchedules;
    global.ZRM.buildRollingFlowSteps = buildRollingFlowSteps;
    global.ZRM.ROLL_CHANGE_PHASES = ROLL_CHANGE_PHASES;
    global.ZRM.CAMERA_PRESETS = CAMERA_PRESETS;
})(window);
