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

    function buildRollingFlowSteps(passCount) {
        const passes = buildPassSchedules(passCount);
        if (!passes) return null;

        const steps = [
            {
                id: 'sleeve_and_loading',
                type: 'loading',
                label: '1. スリーブ装着＆正面コイル搬入（計量スキッド → 正面コイルカー → POR）',
                shortLabel: 'スリーブ/正面搬入',
                durationSec: 24.0,
                activeEquipment: [
                    'entry_skid_scale', 'entry_coil_car', 'por', 'por_outboard', 'por_snubber',
                    'rtr_sleeve_inserter', 'rtr_outboard', 'aux_valve_stand', 'hpu_unit', 'elec_mcc_panel',
                    'zrm_overhead_crane', 'exit_skid_scale'
                ]
            },
            {
                id: 'peeler_and_threading',
                type: 'threading',
                label: '2. ピーラー口出し＆通板（POR口出し → ベンディングロール → ピンチ → 左シャーで先端切断 → ミル → 右ベルトラッパー → RTR）',
                shortLabel: '口出し・通板',
                durationSec: 26.0,
                activeEquipment: [
                    'por', 'por_drive', 'por_snubber', 'por_peeler', 'por_bender', 'pinch_roll', 'line_sensors',
                    'left_deflector', 'left_shear', 'mill_housing', 'wr_rolls', 'right_deflector',
                    'right_belt_wrapper', 'rtr', 'rtr_drive', 'aux_valve_stand', 'zrm_overhead_crane', 'entry_skid_scale'
                ]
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
                'elec_hv_panel', 'elec_mcc_panel', 'elec_dist_panel', 'elec_plc_panel', 'elec_drive_panels', 'elec_gauge_panel',
                'hpu_unit', 'servo_valve_stand', 'hydraulic_piping',
                'coolant_tank', 'coolant_pump', 'coolant_filter', 'coolant_cooler', 'coolant_piping', 'fume_exhaust'
            ];
            if (p.from === 'por') {
                active.push('por', 'por_drive', 'pinch_roll', 'por_outboard');
            } else {
                active.push('ltr', 'ltr_drive', 'ltr_outboard');
            }
            if (p.pass === 1) {
                active.push('ltr', 'ltr_sleeve_inserter');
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
                    label: (steps.length + 1) + '. 尾端抜け＆LTR巻付（POR尾端抜け → 左シャーで尾端切断 → スリーブ装着 → 左ベルトラッパー抱込 → グリッパー把持）',
                    shortLabel: 'LTR巻付',
                    durationSec: 22.0,          // 先頭6秒: ペイオフリールから尾端が抜けて左シャーで停止
                    tailOutSec: 6.0,
                    activeEquipment: ['por', 'pinch_roll', 'left_shear', 'left_deflector', 'left_belt_wrapper', 'ltr', 'ltr_drive', 'ltr_sleeve_inserter', 'aux_valve_stand']
                });
            }
        });

        steps.push({
            id: 'coil_unloading',
            type: 'unloading',
            label: (steps.length + 1) + '. 巻上げ＆正面搬出（尾端巻取り → 右シャーで尾端切断 → ストリッパー押出 → 右正面コイルカー → 出側重量計スキッド）',
            shortLabel: '正面搬出・計量',
            durationSec: 33.0,          // 先頭9秒: 左リールから尾端が抜け、右シャーで切ってから右リールへ巻き終わる
            tailOutSec: 9.0,
            activeEquipment: ['ltr', 'right_shear', 'ltr_stripper', 'ltr_sleeve_inserter', 'rtr', 'rtr_outboard', 'rtr_stripper', 'right_coil_car', 'exit_skid_scale', 'aux_valve_stand', 'hpu_unit']
        });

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
        mill_cluster: { short: 'ロール', name: '20段ロール拡大', pos: [1.9, 2.9, -2.0], target: [0, 1.6, 0], xray: true },
        front: { short: 'ミル正面', name: '正面（操作側）', pos: [0, 3.0, 8.0], target: [0, 1.7, 0] },
        basement: { short: '地下', name: '地下B1F(油圧/油)', pos: [-10.5, -0.7, -10.4], target: [0.5, -3.0, -5.2], floor: true },
        electrical: { short: '電気室', name: '電気室内部', pos: [4.8, 3.8, -19.2], target: [3.6, 1.2, -11.8], elec: true },
        roll_change: { short: 'ロール組替', name: 'ロール組替装置', pos: [-4.2, 3.8, 7.6], target: [1.2, 1.0, 3.8], xray: true }
    };

    global.ZRM.COIL_SPEC = COIL_SPEC;
    global.ZRM.buildPassSchedules = buildPassSchedules;
    global.ZRM.buildRollingFlowSteps = buildRollingFlowSteps;
    global.ZRM.ROLL_CHANGE_PHASES = ROLL_CHANGE_PHASES;
    global.ZRM.CAMERA_PRESETS = CAMERA_PRESETS;
})(window);
