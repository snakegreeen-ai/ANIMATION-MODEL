/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）連続アニメーション・ロール組替・カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_CAMERA_PRESETS = {
        overview: { short: '全体', name: 'PLTCM全体', pos: [-60, 25, 40], target: [-4, 0, -2] },
        entry: { short: '入側', name: '入側WB・POR2段', pos: [-52.5, 7.6, 14.5], target: [-42, 1.8, 1.4] },
        welder_loops: { short: '溶接', name: '溶接上向きループ・ブライドル', pos: [-20, 6, 11.5], target: [-25.8, 2.2, 0] },
        weld_looper: { short: '溶接+ルーパー', name: '溶接機と、払い出し中の地下ルーパー', pos: [-26.6, 4.3, 12.6], target: [-20.2, 0.1, 0], floor: true },
        entry_looper: { short: 'ルーパー', name: '入側ルーパー（地下4層）', pos: [-15.2, -1.4, 8.4], target: [-15.2, -1.9, 0], floor: true },
        pickling_trim: { short: '酸洗', name: '2F iBox酸洗・トリマー水平', pos: [-11.5, 10, 14], target: [6, 4.2, 0] },
        tcm_6hi: { short: '圧延機', name: 'TCM防音カバー/5シャッター', pos: [50.6, 5.2, 15], target: [60.5, 1.8, 2.4] },
        tcm_wedge: { short: 'ウェッジ', name: 'パスライン調整ウェッジ・ロッカープレート（ミル上部）', pos: [57.1, 3.75, 5.6], target: [55.6, 3.75, 1.2], xray: true },
        roll_change: { short: 'ロール組替', name: 'ロール組替台車', pos: [50.5, 6.8, 15.5], target: [59.5, 1.6, 4.4] },
        tcm_pulpit: { short: '運転室', name: 'TCM手前運転室視点', pos: [65.4, 7.25, 14.75], target: [62.6, 2.2, 1] },
        delivery_car: { short: '巻取・搬出', name: 'カローゼル・WS検査・右流WB', pos: [92.5, 8.2, 14.5], target: [83.6, 1.2, 2.6] },
        basement_coolant: { short: '地下', name: '地下(ルーパー/クーラント)', pos: [74, -0.6, 10.4], target: [61, -3, 3.4], floor: true }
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
                    'pltcm_notcher', 'pltcm_trimmer', 'pltcm_bridle5',
                    'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6', 'pltcm_tcm',
                    'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_3',
                type: 'steady_and_prep2',
                shortLabel: '3.連続圧延＆後続コイル装入',
                label: '2F酸洗/トリマー＋6Hi TCM連続圧延中（並行してWBの1区画送りと、空いているPORへの後続コイル装入・口出し）',
                durationSec: 16.0,
                isCycleStart: true,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_por2', 'pltcm_entry_crane', 'pltcm_entry_wb',
                    'pltcm_band_cutter', 'pltcm_skid_transfer', 'pltcm_entry_cars',
                    'pltcm_bridle1', 'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler',
                    'pltcm_bridle3', 'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4',
                    'pltcm_looper_mid', 'pltcm_notcher', 'pltcm_trimmer',
                    'pltcm_bridle5', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6',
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
                    'pltcm_looper_mid', 'pltcm_notcher', 'pltcm_trimmer',
                    'pltcm_bridle5', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6',
                    'pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume',
                    'pltcm_carousel_tr', 'pltcm_pulpit_entry'
                ]
            },
            {
                id: 'pltcm_step_5',
                type: 'looper_refill',
                shortLabel: '5.ループ張戻→ルーパー再充填(幅厚通過)',
                label: '溶接完了 → 前後ループ張戻＆後続POR高速追従・4層ルーパー再充填（異幅厚溶接点がノッチャー/TCMへ進行）',
                durationSec: 12.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_proc2', 'pltcm_welder', 'pltcm_skid_transfer', 'pltcm_entry_cars', 'pltcm_bridle1', 'pltcm_looper_entry',
                    'pltcm_bridle2', 'pltcm_tension_leveler', 'pltcm_bridle3',
                    'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4', 'pltcm_looper_mid',
                    'pltcm_notcher', 'pltcm_trimmer', 'pltcm_bridle5',
                    'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6', 'pltcm_tcm',
                    'pltcm_tcm_drives', 'pltcm_thickness_gauges', 'pltcm_tension_meters',
                    'pltcm_shape_rolls', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_6',
                type: 'rotary_shear_carousel',
                shortLabel: '6.切断→巻付→満巻コイル払出し',
                label: 'シャー前ピンチロールで挟んで走間切断 → 待機中のベルトラッパーが新先端を巻付 → 満巻コイルをコイルカーで払出し → 安全ドア閉',
                durationSec: 12.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_looper_entry', 'pltcm_pickling', 'pltcm_tcm',
                    'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume',
                    'pltcm_shear_pinch', 'pltcm_flying_shear', 'pltcm_carousel_tr', 'pltcm_carousel_doors', 'pltcm_exit_coil_car'
                ]
            },
            {
                id: 'pltcm_step_7',
                type: 'inspect_wb_exit_crane',
                shortLabel: '7.カローゼル自動公転＆製品搬出(抜取検査分岐)',
                label: 'コイルカーが干渉しない位置へ離れるとカローゼルが自動で180°公転し、ラッパーが次の先端を待つ／製品は、通常は出側WBで右側(+X)へ搬送／抜取検査時はさらにWS手前の検査POR＆検査台点検後にWBへ載せクレーン搬出',
                durationSec: 16.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_tcm', 'pltcm_tcm_coolant_sys', 'pltcm_carousel_tr', 'pltcm_carousel_doors',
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
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_changer', 'pltcm_mill_pinch', 'pltcm_shear_pinch', 'pltcm_pulpit']
            },
            {
                id: 'pltcm_rc_2',
                type: 'rc_extract',
                shortLabel: 'RC2.組替台車前進＆旧ロール引抜',
                label: '各スタンドの組替台車がミル前まで前進し、伸縮プッシュプラーで旧WR/IMRをチョックごと引き抜き',
                durationSec: 8.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_changer']
            },
            {
                id: 'pltcm_rc_3',
                type: 'rc_insert',
                shortLabel: 'RC3.新ロール挿入＆縦型シャッター閉止',
                label: 'テーブル横移動で新ロールを芯合せ → 押込み → 離脱・台車後退 → 全縦型シャッター閉止（組替完了）',
                durationSec: 7.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_changer', 'pltcm_pulpit']
            }
        ];
    }

    global.ZRM.PLTCM_CAMERA_PRESETS = PLTCM_CAMERA_PRESETS;
    global.ZRM.buildPltcmFlowSteps = buildPltcmFlowSteps;
    global.ZRM.buildPltcmRollChangeSteps = buildPltcmRollChangeSteps;
})(window);
