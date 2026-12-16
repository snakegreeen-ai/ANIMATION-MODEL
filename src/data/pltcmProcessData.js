/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）連続アニメーション・カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_CAMERA_PRESETS = {
        overview: { name: 'PLTCM全体', pos: [4.0, 24.0, 46.0], target: [4.0, 1.5, 0.0] },
        entry: { name: '入側WB・POR2段', pos: [-35.5, 7.5, 16.5], target: [-33.5, 2.2, 0.8] },
        looper_weld: { name: '溶接・地下ルーパー', pos: [-16.0, 6.2, 16.5], target: [-17.5, 0.5, 0.0] },
        pickling_trim: { name: '2F酸洗・トリマー', pos: [4.5, 10.5, 16.0], target: [4.5, 4.5, 0.0] },
        tcm_6hi: { name: 'TCM 6Hi(5STD)', pos: [36.4, 4.2, 10.8], target: [36.4, 1.8, 0.0] },
        delivery_car: { name: 'カローゼル・検査・出側', pos: [48.5, 6.2, 14.5], target: [48.5, 1.8, 1.2] },
        pulpit: { name: '2F運転室視点', pos: [35.0, 5.1, 5.6], target: [36.0, 1.8, 0.0] },
        basement_coolant: { name: '地下(ルーパー/クーラント)', pos: [28.0, 2.2, 13.5], target: [28.0, -2.2, 1.5] },
        electrical: { name: '電気室内部', pos: [35.0, 4.5, -13.5], target: [35.0, 1.8, -9.2] }
    };

    function buildPltcmFlowSteps() {
        return [
            {
                id: 'pltcm_step_1',
                type: 'entry_wb_transfer_load1',
                shortLabel: '1.WB矩形・バンド切・上POR装入',
                label: 'クレーン搬入 → WB矩形ステップ＆バンド切断 → トランスファー → 上段#1POR挿入(下段#2待機)',
                durationSec: 18.0,
                activeEquipment: [
                    'pltcm_entry_crane', 'pltcm_entry_wb', 'pltcm_band_cutter',
                    'pltcm_skid_transfer', 'pltcm_entry_cars', 'pltcm_por1'
                ]
            },
            {
                id: 'pltcm_step_2',
                type: 'por_peeler_thread',
                shortLabel: '2.先端位置決め→ピラー口出・通板',
                label: '先端位置調整回転 → 口出しピラー進入＆ピンチロール送板 → ギロチンシャー切断 → 地下4層ルーパー貯蔵',
                durationSec: 14.0,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_proc1', 'pltcm_shear1', 'pltcm_bridle1',
                    'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler', 'pltcm_bridle3',
                    'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4', 'pltcm_looper_mid',
                    'pltcm_bridle5', 'pltcm_notcher', 'pltcm_trimmer', 'pltcm_bridle6',
                    'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle7', 'pltcm_tcm',
                    'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_3',
                type: 'steady_and_prep2',
                shortLabel: '3.連続圧延＆下段POR2待機挿入',
                label: '2F酸洗/トリマー＋6Hi TCM連続圧延中（並行してWB・トランスファー・#2コイルカー高さ調整で下段#2POR挿入）',
                durationSec: 16.0,
                isCycleStart: true,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_por2', 'pltcm_entry_crane', 'pltcm_entry_wb',
                    'pltcm_band_cutter', 'pltcm_skid_transfer', 'pltcm_entry_cars',
                    'pltcm_bridle1', 'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler',
                    'pltcm_bridle3', 'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4',
                    'pltcm_looper_mid', 'pltcm_bridle5', 'pltcm_notcher', 'pltcm_trimmer',
                    'pltcm_bridle6', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle7',
                    'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_thickness_gauges',
                    'pltcm_tension_meters', 'pltcm_shape_rolls', 'pltcm_tcm_coolant_sys',
                    'pltcm_tcm_fume', 'pltcm_carousel_tr', 'pltcm_pulpit'
                ]
            },
            {
                id: 'pltcm_step_4',
                type: 'weld_with_looper',
                shortLabel: '4.ギロチン＆溶接(異幅厚)・ルーパー吐出',
                label: '#2口出しピラー/ピンチ送板 → ギロチン切断 → 溶接機で異幅厚接合(停止中も地下4層ルーパー吐出でTCM連続稼働)',
                durationSec: 14.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_proc2', 'pltcm_shear1', 'pltcm_shear2', 'pltcm_welder',
                    'pltcm_bridle1', 'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler',
                    'pltcm_bridle3', 'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4',
                    'pltcm_looper_mid', 'pltcm_bridle5', 'pltcm_notcher', 'pltcm_trimmer',
                    'pltcm_bridle6', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle7',
                    'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume',
                    'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_5',
                type: 'looper_refill',
                shortLabel: '5.ルーパー再充填＆溶接点幅厚通過',
                label: '溶接完了 → 下段#2POR高速追従・入側4層ルーパー再充填（板幅/板厚段差溶接点がノッチャー・TCMへ進行）',
                durationSec: 12.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_proc2', 'pltcm_bridle1', 'pltcm_looper_entry',
                    'pltcm_bridle2', 'pltcm_tension_leveler', 'pltcm_bridle3',
                    'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4', 'pltcm_looper_mid',
                    'pltcm_bridle5', 'pltcm_notcher', 'pltcm_trimmer', 'pltcm_bridle6',
                    'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle7', 'pltcm_tcm',
                    'pltcm_tcm_drives', 'pltcm_thickness_gauges', 'pltcm_tension_meters',
                    'pltcm_shape_rolls', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_6',
                type: 'rotary_shear_carousel',
                shortLabel: '6.ロータリー切断＆カローゼル反転旋回',
                label: '出側ロータリーシャー走間切断 → ベルトラッパー巻付＆カローゼル逆回転180°旋回 → 昇降式出側コイルカー抜取',
                durationSec: 12.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_looper_entry', 'pltcm_pickling', 'pltcm_tcm',
                    'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume',
                    'pltcm_flying_shear', 'pltcm_carousel_tr', 'pltcm_exit_coil_car'
                ]
            },
            {
                id: 'pltcm_step_7',
                type: 'inspect_wb_exit_crane',
                shortLabel: '7.検査POR往復点検→出側WB→クレーン搬出',
                label: '検査PORから検査台へ板送り点検＆巻戻し → 出側WB矩形ステップ搬送 → 出側天井クレーン吊上げ搬出（次サイクル待機中）',
                durationSec: 16.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_tcm', 'pltcm_tcm_coolant_sys', 'pltcm_carousel_tr',
                    'pltcm_exit_coil_car', 'pltcm_inspection_por', 'pltcm_inspection_table',
                    'pltcm_exit_wb', 'pltcm_exit_crane'
                ]
            }
        ];
    }

    global.ZRM.PLTCM_CAMERA_PRESETS = PLTCM_CAMERA_PRESETS;
    global.ZRM.buildPltcmFlowSteps = buildPltcmFlowSteps;
})(window);
