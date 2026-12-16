/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）連続アニメーション・ロール組替・カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_CAMERA_PRESETS = {
        overview: { name: 'PLTCM全体', pos: [4.0, 26.0, 52.0], target: [4.0, 1.5, 1.0] },
        entry: { name: '入側WB・POR2段', pos: [-38.5, 7.8, 17.5], target: [-37.5, 2.4, 0.8] },
        welder_loops: { name: '溶接上向きループ・ブライドル', pos: [-23.5, 6.2, 15.5], target: [-25.0, 2.2, 0.0] },
        pickling_trim: { name: '2F iBox酸洗・トリマー水平', pos: [-6.0, 6.8, 7.5], target: [3.5, 4.7, 0.0] },
        tcm_6hi: { name: 'TCM防音カバー/5シャッター', pos: [27.0, 4.0, 10.8], target: [37.5, 2.4, 1.6] },
        tcm_pulpit: { name: 'TCM手前運転室視点', pos: [37.0, 5.4, 12.2], target: [37.0, 1.8, 0.0] },
        delivery_car: { name: 'カローゼル・WS検査・右流WB', pos: [52.0, 8.2, 19.5], target: [51.0, 1.6, 4.5] },
        basement_coolant: { name: '地下(ルーパー/クーラント)', pos: [28.0, 2.2, 14.5], target: [28.0, -2.2, 2.0] },
        electrical: { name: '電気室内部', pos: [37.0, 4.8, -14.8], target: [37.0, 1.8, -9.6] }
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
                    'pltcm_skid_transfer', 'pltcm_entry_cars', 'pltcm_por1', 'pltcm_pulpit_entry'
                ]
            },
            {
                id: 'pltcm_step_2',
                type: 'por_peeler_thread',
                shortLabel: '2.先端位置決め→ピラー口出・通板',
                label: '先端位置調整回転 → 口出しピラー進入＆ピンチロール送板 → ギロチンシャー切断 → 地下4層連続ルーパー貯蔵',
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
                    'pltcm_tcm_fume', 'pltcm_carousel_tr', 'pltcm_pulpit_entry', 'pltcm_pulpit_trim', 'pltcm_pulpit'
                ]
            },
            {
                id: 'pltcm_step_4',
                type: 'weld_with_looper',
                shortLabel: '4.上向き溶接ループ→溶接＆ルーパー吐出',
                label: 'ギロチン切断 → 溶接機前後上方ループ形成＆異幅厚溶接(停止中も地下4層ルーパー吐出でTCM連続稼働)',
                durationSec: 15.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_proc2', 'pltcm_shear1', 'pltcm_shear2', 'pltcm_welder',
                    'pltcm_bridle1', 'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler',
                    'pltcm_bridle3', 'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4',
                    'pltcm_looper_mid', 'pltcm_bridle5', 'pltcm_notcher', 'pltcm_trimmer',
                    'pltcm_bridle6', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle7',
                    'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume',
                    'pltcm_carousel_tr', 'pltcm_pulpit_entry'
                ]
            },
            {
                id: 'pltcm_step_5',
                type: 'looper_refill',
                shortLabel: '5.ループ張戻→ルーパー再充填(幅厚通過)',
                label: '溶接完了 → 前後ループ張戻＆下段#2POR高速追従・4層ルーパー再充填（異幅厚溶接点がノッチャー/TCMへ進行）',
                durationSec: 12.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_proc2', 'pltcm_welder', 'pltcm_bridle1', 'pltcm_looper_entry',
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
                label: 'ロータリーシャー走間切断 → ベルトラッパー巻付＆カローゼル反転180°旋回 → 出側昇降コイルカー抜取',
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
                shortLabel: '7.WS抜取→右流WBコンベヤ(抜取検査分岐)→クレーン',
                label: 'TRからWS側(+Z)抜取：通常は出側WBで右側(+X)へ搬送／抜取検査時はさらにWS手前の検査POR＆検査台点検後にWBへ載せクレーン搬出',
                durationSec: 16.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_tcm', 'pltcm_tcm_coolant_sys', 'pltcm_carousel_tr',
                    'pltcm_exit_coil_car', 'pltcm_inspection_por', 'pltcm_inspection_table',
                    'pltcm_exit_wb', 'pltcm_exit_crane'
                ]
            }
        ];
    }

    function buildPltcmRollChangeSteps() {
        return [
            {
                id: 'pltcm_rc_1',
                type: 'rc_shutter_open',
                shortLabel: 'RC1.ミル停止＆縦型シャッター全開',
                label: '圧延ライン停止・クーラント停止 → F1〜F5 全5STDの縦型保護シャッターを上方へ全開',
                durationSec: 5.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_changer', 'pltcm_pulpit']
            },
            {
                id: 'pltcm_rc_2',
                type: 'rc_extract',
                shortLabel: 'RC2.長ストローク台車＆プッシュプラー抜出',
                label: 'F1〜F5各STD個別の長ストローク組替台車が前進し、プッシュプラーで旧WR/IMRをハウジング外へ長大引抜',
                durationSec: 8.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_changer']
            },
            {
                id: 'pltcm_rc_3',
                type: 'rc_insert',
                shortLabel: 'RC3.新ロール挿入＆縦型シャッター閉止',
                label: '台車サイドシフトで新ロール位置決め → 長ストローク押込挿入 → F1〜F5縦型シャッター閉止（組替完了）',
                durationSec: 7.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_changer', 'pltcm_pulpit']
            }
        ];
    }

    global.ZRM.PLTCM_CAMERA_PRESETS = PLTCM_CAMERA_PRESETS;
    global.ZRM.buildPltcmFlowSteps = buildPltcmFlowSteps;
    global.ZRM.buildPltcmRollChangeSteps = buildPltcmRollChangeSteps;
})(window);
