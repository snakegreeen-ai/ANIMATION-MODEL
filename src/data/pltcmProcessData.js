/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）連続アニメーション・ロール組替・カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLTCM_CAMERA_PRESETS = {
        overview: { short: '全体', name: 'PLTCM全体', pos: [-60, 25, 40], target: [-4, 0, -2] },
        entry: { short: '入側', name: '入側WB・POR2段', pos: [-53.8, 7.8, 15.0], target: [-43, 1.8, 1.4] },
        welder_loops: { short: '溶接', name: '溶接上向きループ・ブライドル', pos: [-20, 5.4, 11.5], target: [-26.6, 1.7, 0] },
        weld_looper: { short: '溶接+ルーパー', name: '溶接機と、払い出し中の地下ルーパー', pos: [-26.6, 4.3, 12.6], target: [-20.2, 0.1, 0], floor: true },
        entry_looper: { short: 'ルーパー', name: '入側ルーパー（地下4層・スイングアーム）', pos: [-15.4, -0.5, 9.6], target: [-13.2, -2.1, 0], floor: true },
        leveler: { short: 'レベラー', name: 'テンションレベラー（ロールのかみ合い量）', pos: [-9.2, 5.75, 4.3], target: [-7.6, 4.55, 0] },
        pickling_trim: { short: '酸洗', name: '2F iBox酸洗・トリマー水平', pos: [-11.5, 10, 14], target: [6, 4.2, 0] },
        trimmer: { short: 'トリマー', name: 'ノッチャー・トリマー（停止して幅替え）', pos: [27.6, 7.3, 5.2], target: [30.4, 4.5, 0] },
        tcm_entry: { short: '圧延機入側', name: 'TCM入側（溶接点検出・自動減速）', pos: [43.6, 5.6, 9.6], target: [49.4, 1.7, 0], xray: true },
        tcm_6hi: { short: '圧延機', name: 'TCM防音カバー/5シャッター', pos: [50.6, 5.2, 15], target: [60.5, 1.8, 2.4] },
        tcm_wedge: { short: 'ウェッジ', name: 'パスライン調整ウェッジ・ロッカープレート（ミル上部）', pos: [57.1, 3.75, 5.6], target: [55.6, 3.75, 1.2], xray: true },
        roll_change: { short: 'ロール組替', name: 'ロール組替台車', pos: [50.5, 6.8, 15.5], target: [59.5, 1.6, 4.4] },
        tcm_pulpit: { short: '運転室', name: 'TCM手前運転室視点', pos: [65.4, 7.25, 14.75], target: [62.6, 2.2, 1] },
        tcm_monitor: { short: '圧延モニター', name: '運転室のHMI（圧延モニター）', pos: [65.4, 7.02, 14.72], target: [65.4, 6.60, 13.49] },
        delivery_car: { short: '巻取・搬出', name: 'カローゼル・WS検査・右流WB', pos: [92.5, 8.2, 14.5], target: [83.6, 1.2, 2.6] },
        basement_coolant: { short: '地下', name: '地下(ルーパー/クーラント)', pos: [74, -0.6, 10.4], target: [61, -3, 3.4], floor: true }
    };

    function buildPltcmFlowSteps() {
        return [
            {
                id: 'pltcm_step_1',
                type: 'entry_wb_transfer_load1',
                shortLabel: '1.WB矩形・バンド切・上POR装入',
                label: '横行台車のコイルを上段#1PORへ装入（下段#2は装入済みで、先端がDEFロールの手前で待機）。同時にクレーン搬入・バンド切断・WBの1区画送りで、次のコイルを前へ詰める',
                durationSec: 24.0,
                activeEquipment: [
                    'pltcm_entry_crane', 'pltcm_entry_wb', 'pltcm_band_cutter',
                    'pltcm_skid_transfer', 'pltcm_entry_cars', 'pltcm_por1', 'pltcm_por2', 'pltcm_entry_pc', 'pltcm_pulpit_entry'
                ]
            },
            {
                id: 'pltcm_step_2',
                type: 'por_peeler_thread',
                shortLabel: '2.先端位置決め→ピラー口出・通板',
                label: '先端の位置決め → 口出し → 先端をシャーで2回に分けて切断 → 溶接機へ通板・溶接 → ループを吸収し、PORで張力を入れてから立上げ → 地下4層ルーパーへ貯蔵',
                durationSec: 33.0,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_proc1', 'pltcm_shear1', 'pltcm_entry_scrap', 'pltcm_entry_pc', 'pltcm_skid_transfer', 'pltcm_entry_cars', 'pltcm_entry_table', 'pltcm_loop_lifter', 'pltcm_welder', 'pltcm_bridle1',
                    'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler', 'pltcm_bridle3',
                    'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4', 'pltcm_looper_mid',
                    'pltcm_notcher', 'pltcm_trimmer', 'pltcm_bridle5',
                    'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6', 'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors',
                    'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_3',
                type: 'steady_and_prep2',
                shortLabel: '3.連続圧延（次コイルは先端待機）',
                label: '2F酸洗/トリマー＋6Hi TCM連続圧延中。酸洗は 300 m/min。もう片方のPORは装入済みで、先端がDEFロールの手前で待機（並行してWBの1区画送りとクレーン補給）',
                durationSec: 28.0,
                isCycleStart: true,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_por2', 'pltcm_entry_crane', 'pltcm_entry_wb',
                    'pltcm_band_cutter', 'pltcm_skid_transfer', 'pltcm_entry_cars',
                    'pltcm_bridle1', 'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler',
                    'pltcm_bridle3', 'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4',
                    'pltcm_looper_mid', 'pltcm_notcher', 'pltcm_trimmer',
                    'pltcm_bridle5', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6',
                    'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors', 'pltcm_tcm_drives', 'pltcm_thickness_gauges',
                    'pltcm_tension_meters', 'pltcm_shape_rolls', 'pltcm_tcm_coolant_sys',
                    'pltcm_tcm_fume', 'pltcm_carousel_tr', 'pltcm_pulpit_entry', 'pltcm_pulpit_trim', 'pltcm_pulpit'
                ]
            },
            {
                id: 'pltcm_step_4',
                type: 'weld_with_looper',
                shortLabel: '4.尾端切断・溶接＆次コイル装入',
                label: '前のコイルの尾端をシャーで切断（2カット）して溶接機へ通板 → もう一方のPOR（リール）の先端がすぐ後を追う → 溶接機の前後で、押上げロールが板を少し持ち上げて向きを決め、上向きのループを作り、レーザー溶接 → ループを吸収し、PORで張力を入れてから発進。空いたPORへは、尾端の切断が終わるとすぐに次のコイルを入れて口出しする（停止中も地下ルーパーの吐出で圧延は継続）',
                durationSec: 23.0,
                activeEquipment: [
                    'pltcm_por1', 'pltcm_por2', 'pltcm_proc1', 'pltcm_proc2', 'pltcm_shear1', 'pltcm_shear2', 'pltcm_entry_scrap', 'pltcm_entry_pc', 'pltcm_entry_cars', 'pltcm_entry_table', 'pltcm_loop_lifter', 'pltcm_welder',
                    'pltcm_sleeve_rack', 'pltcm_sleeve_feeder', 'pltcm_sleeve_car',
                    'pltcm_bridle1', 'pltcm_looper_entry', 'pltcm_bridle2', 'pltcm_tension_leveler',
                    'pltcm_bridle3', 'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4',
                    'pltcm_looper_mid', 'pltcm_notcher', 'pltcm_trimmer',
                    'pltcm_bridle5', 'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6',
                    'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors', 'pltcm_wpd', 'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume',
                    'pltcm_carousel_tr', 'pltcm_pulpit_entry'
                ]
            },
            {
                id: 'pltcm_step_5',
                type: 'looper_refill',
                shortLabel: '5.ルーパー追込み',
                label: '張力を入れ終えた入側を 600 m/min まで上げ、地下ルーパーを追い込み（空になったルーパーへ板をためる）。溶接点もルーパーへ入る。空いたPORでは口出しを終え、台車が次のコイルを受け取る',
                durationSec: 12.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_proc2', 'pltcm_entry_table', 'pltcm_loop_lifter', 'pltcm_welder', 'pltcm_skid_transfer', 'pltcm_entry_cars', 'pltcm_bridle1', 'pltcm_looper_entry',
                    'pltcm_bridle2', 'pltcm_tension_leveler', 'pltcm_bridle3',
                    'pltcm_pickling', 'pltcm_pickling_fume', 'pltcm_bridle4', 'pltcm_looper_mid',
                    'pltcm_notcher', 'pltcm_trimmer', 'pltcm_bridle5',
                    'pltcm_looper_pre_tcm', 'pltcm_ih', 'pltcm_bridle6', 'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors',
                    'pltcm_tcm_drives', 'pltcm_thickness_gauges', 'pltcm_tension_meters',
                    'pltcm_shape_rolls', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr'
                ]
            },
            {
                id: 'pltcm_step_6',
                type: 'leveler_change',
                shortLabel: '6.テンションレベラーのインターメッシュ変更',
                label: '溶接点がテンションレベラーに近づくと酸洗を減速（止めない） → ロールを開放して溶接点を低速で通過 → 次の板に合わせてインターメッシュ（かみ合い量）を閉じ、再加速',
                durationSec: 12.0,
                activeEquipment: ['pltcm_tension_leveler', 'pltcm_bridle2', 'pltcm_bridle3', 'pltcm_looper_entry', 'pltcm_looper_mid', 'pltcm_pickling', 'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors', 'pltcm_wpd', 'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr']
            },
            {
                id: 'pltcm_step_7',
                type: 'trimmer_width',
                shortLabel: '7.ノッチング・トリマー停止・幅替え',
                label: '溶接点をノッチャーで止めて板端を切り欠き → トリマーで止めて刃の幅を次の板へ変更 → 再起動（停止中も前後のルーパーで酸洗と圧延は継続）',
                durationSec: 20.0,
                activeEquipment: ['pltcm_notcher', 'pltcm_trimmer', 'pltcm_scrap_conveyor', 'pltcm_bridle4', 'pltcm_bridle5', 'pltcm_looper_mid', 'pltcm_looper_pre_tcm', 'pltcm_pulpit_trim', 'pltcm_pickling', 'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors', 'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_carousel_tr']
            },
            {
                id: 'pltcm_step_8',
                type: 'tcm_decel',
                shortLabel: '8.TCM入側で自動減速・溶接点通過',
                label: '圧延機の手前で溶接点を検出 → 圧延速度を自動で減速 → 溶接点を低速で通しながら板厚の設定を変更 → シャーの手前へ',
                durationSec: 13.5,
                activeEquipment: ['pltcm_ih', 'pltcm_bridle6', 'pltcm_mill_pinch', 'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors', 'pltcm_wpd', 'pltcm_tcm_hagc', 'pltcm_tcm_bending', 'pltcm_tcm_drives', 'pltcm_thickness_gauges', 'pltcm_tension_meters', 'pltcm_shape_rolls', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume', 'pltcm_looper_pre_tcm', 'pltcm_carousel_tr', 'pltcm_pulpit']
            },
            {
                id: 'pltcm_step_9',
                type: 'rotary_shear_carousel',
                shortLabel: '9.切断→巻付→満巻コイル払出し',
                label: '溶接点を低速のまま走間切断 → 下から上がって待つベルトラッパーが新先端を巻付 → 満巻コイルをコイルカーで払出し → 安全ドア閉',
                durationSec: 15,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_looper_entry', 'pltcm_pickling', 'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors',
                    'pltcm_tcm_drives', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_fume',
                    'pltcm_shear_pinch', 'pltcm_flying_shear', 'pltcm_belt_wrapper', 'pltcm_carousel_tr', 'pltcm_carousel_doors', 'pltcm_exit_coil_car'
                ]
            },
            {
                id: 'pltcm_step_10',
                type: 'inspect_wb_exit_crane',
                shortLabel: '10.カローゼル自動公転＆製品搬出(抜取検査分岐)',
                label: 'コイルカーが干渉しない位置へ離れるとカローゼルが自動で180°公転 → 空いた軸へ供給台車がスリーブを差し込む → ラッパーが下のピットから上がって次の先端を待つ／製品は、通常は出側WBで右側(+X)へ搬送／抜取検査時はさらにWS手前の検査POR＆検査台点検後にWBへ載せクレーン搬出',
                durationSec: 16.0,
                activeEquipment: [
                    'pltcm_por2', 'pltcm_tcm', 'pltcm_tcm_bur_balance', 'pltcm_tcm_splash_guard', 'pltcm_hpu_high', 'pltcm_hpu_low', 'pltcm_tcm_air', 'pltcm_tcm_sensors', 'pltcm_tcm_coolant_sys', 'pltcm_belt_wrapper', 'pltcm_carousel_tr', 'pltcm_carousel_doors',
                    'pltcm_sleeve_car', 'pltcm_sleeve_clamp', 'pltcm_sleeve_pusher',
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
                shortLabel: 'RC1.ミル停止＆シャッター全開・フロアプレート下降',
                label: '圧延ライン停止・クーラント停止 → 1STD〜5STD の全スタンドの縦型保護シャッターを上方へ全開し、ミル前のフロアプレートをピットの底へ下げる',
                durationSec: 5.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_clamp', 'pltcm_tcm_cobble_guard', 'pltcm_tcm_bur_balance', 'pltcm_hpu_low', 'pltcm_tcm_roll_changer', 'pltcm_tcm_floor_plate', 'pltcm_mill_pinch', 'pltcm_shear_pinch', 'pltcm_pulpit']
            },
            {
                id: 'pltcm_rc_2',
                type: 'rc_extract',
                shortLabel: 'RC2.組替台車前進＆旧ロール引抜',
                label: '各スタンドの組替台車がミル前まで前進し、台車の上を走るプッシュプラーがチョックにフックを掛けて旧WR/IMRを引き戻す',
                durationSec: 16.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_clamp', 'pltcm_tcm_cobble_guard', 'pltcm_tcm_bur_balance', 'pltcm_hpu_low', 'pltcm_tcm_roll_changer']
            },
            {
                id: 'pltcm_rc_3',
                type: 'rc_insert',
                shortLabel: 'RC3.新ロール挿入＆シャッター閉止・フロアプレート上昇',
                label: '低い位置の台が横へずれて（サイドシフト）新ロールを芯合せ → プッシュプラーで押込み → フックを外して台車が後退 → 全縦型シャッター閉止 → フロアプレートを床の高さへ上げる（組替完了）',
                durationSec: 19.0,
                activeEquipment: ['pltcm_tcm', 'pltcm_tcm_roll_clamp', 'pltcm_tcm_cobble_guard', 'pltcm_tcm_bur_balance', 'pltcm_hpu_low', 'pltcm_tcm_roll_changer', 'pltcm_tcm_floor_plate', 'pltcm_pulpit']
            }
        ];
    }

    global.ZRM.PLTCM_CAMERA_PRESETS = PLTCM_CAMERA_PRESETS;
    /** 5スタンドの圧下の割合。圧延機の中の板の速さと、運転室の圧延モニターで同じ値を使う */
    global.ZRM.PLTCM_DRAFT = Object.freeze([0.24, 0.24, 0.22, 0.19, 0.11]);
    global.ZRM.buildPltcmFlowSteps = buildPltcmFlowSteps;
    global.ZRM.buildPltcmRollChangeSteps = buildPltcmRollChangeSteps;
})(window);
