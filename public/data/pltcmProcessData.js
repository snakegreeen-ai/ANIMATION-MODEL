/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）連続アニメーション工程＆カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmFlowSteps() {
        return [
            {
                id: 'pltcm_step_1_crane_wb',
                type: 'crane_loading',
                label: '1. クレーン搬入 → 入側ウォーキングビーム → #1 POR装入',
                shortLabel: '1.クレーン/WB→POR1',
                durationSec: 22.0,
                activeEquipment: ['pltcm_entry_crane', 'pltcm_entry_wb', 'pltcm_entry_cars', 'pltcm_por1']
            },
            {
                id: 'pltcm_step_2_thread',
                type: 'initial_threading',
                label: '2. #1 POR口出し → シャー → 入側横ルーパー貯蔵 → 連続通板',
                shortLabel: '2.口出し・通板',
                durationSec: 20.0,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_proc1', 'pltcm_shear1', 'pltcm_welder', 'pltcm_looper_entry',
                    'pltcm_tension_leveler', 'pltcm_pickling', 'pltcm_looper_mid', 'pltcm_notcher_trimmer',
                    'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_flying_shear', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_3_steady_and_prep2',
                type: 'steady_and_prep2',
                label: '3. 連続酸洗・TCM 5スタンド圧延（並行してクレーン/WBで #2 POR へ次コイル装入）',
                shortLabel: '3.連続圧延＆POR2準備',
                durationSec: 24.0,
                activeEquipment: [
                    'pltcm_entry_crane', 'pltcm_entry_wb', 'pltcm_entry_cars', 'pltcm_por2',
                    'pltcm_por1', 'pltcm_proc1', 'pltcm_looper_entry', 'pltcm_tension_leveler',
                    'pltcm_pickling', 'pltcm_looper_mid', 'pltcm_notcher_trimmer', 'pltcm_looper_pre_tcm',
                    'pltcm_ih', 'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_4_weld_looper',
                type: 'weld_with_looper',
                label: '4. #1/#2切替・溶接停止（入側横ルーパー吐出により酸洗・TCM圧延は連続維持！）',
                shortLabel: '4.溶接＆ルーパー維持',
                durationSec: 20.0,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_por2', 'pltcm_proc2', 'pltcm_shear1', 'pltcm_shear2', 'pltcm_welder',
                    'pltcm_looper_entry', 'pltcm_tension_leveler', 'pltcm_pickling', 'pltcm_looper_mid',
                    'pltcm_notcher_trimmer', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_5_looper_refill',
                type: 'looper_refill',
                label: '5. 溶接完了 → #2 POR高速追従・入側横ルーパー再充填',
                shortLabel: '5.ルーパー再充填',
                durationSec: 18.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_proc2', 'pltcm_looper_entry', 'pltcm_tension_leveler',
                    'pltcm_pickling', 'pltcm_looper_mid', 'pltcm_notcher_trimmer', 'pltcm_looper_pre_tcm',
                    'pltcm_ih', 'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_6_carousel_switch',
                type: 'flying_shear_carousel',
                label: '6. フライングシャー走間切断 → カローゼルTR 180°旋回連続切替',
                shortLabel: '6.走間切断＆カローゼル',
                durationSec: 18.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_looper_entry', 'pltcm_pickling', 'pltcm_tcm', 'pltcm_tcm_drives',
                    'pltcm_flying_shear', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_7_exit_wb',
                type: 'exit_wb_inspect',
                label: '7. 出側WBコンベヤステップ搬送 → 検査台へ製品コイル払出（連続圧延継続）',
                shortLabel: '7.出側WB→検査台',
                durationSec: 20.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_pickling', 'pltcm_tcm', 'pltcm_tcm_drives',
                    'pltcm_carousel_tr', 'pltcm_exit_wb', 'pltcm_inspection_table'
                ]
            }
        ];
    }

    const PLTCM_CAMERA_PRESETS = {
        overview: { name: 'PLTCM全体', pos: [4.0, 26.0, 48.0], target: [2.0, 1.5, 0] },
        entry_crane: { name: '入側クレーン/WB/POR', pos: [-38.5, 8.8, 14.5], target: [-31.0, 2.0, 0.8] },
        welder_looper: { name: '溶接機・横ルーパー', pos: [-22.0, 7.2, 13.5], target: [-17.5, 1.5, 0] },
        pickling: { name: '酸洗・トリマー', pos: [3.5, 7.5, 15.0], target: [3.5, 1.5, 0] },
        tcm_mill: { name: 'IH・TCM 5スタンド', pos: [26.2, 5.5, 11.5], target: [26.0, 1.8, 0] },
        delivery_carousel: { name: 'カローゼル・出側WB', pos: [38.5, 6.5, 12.5], target: [36.5, 1.5, 1.2] }
    };

    global.ZRM.buildPltcmFlowSteps = buildPltcmFlowSteps;
    global.ZRM.PLTCM_CAMERA_PRESETS = PLTCM_CAMERA_PRESETS;
})(window);
