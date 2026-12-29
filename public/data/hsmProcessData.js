/**
 * 熱延（熱間圧延ライン）工程・ロール組替・カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const HSM_CAMERA_PRESETS = {
        overview: { short: '全体', name: '熱延ライン全体', pos: [-46, 26, 52], target: [-8, 0, -4] },
        entry: { short: 'ヤード', name: 'スラブヤード・装入', pos: [-74.0, 9.0, 8.4], target: [-83.0, 1.6, -8.4] },
        furnace: { short: '加熱炉', name: '加熱炉（炉内）', pos: [-56.4, 6.2, 0.8], target: [-67.6, 1.2, -8.2] },
        roughing: { short: '粗圧延', name: '粗圧延機 R1・R2', pos: [-16.5, 8.5, 14.5], target: [-35.0, 0.8, -1.0] },
        r1: { short: 'R1', name: '粗圧延機 R1', pos: [-43.6, 4.4, 7.6], target: [-50.8, 1.4, 0] },
        r2: { short: 'R2', name: '粗圧延機 R2', pos: [-19.2, 4.4, 7.6], target: [-26.8, 1.4, 0] },
        crop: { short: 'クロップ', name: 'クロップシャー・2次デスケーラー', pos: [2.0, 4.2, 7.0], target: [7.6, 1.0, 0] },
        finishing: { short: '仕上圧延', name: '仕上圧延機 F1〜F7', pos: [20.7, 5.6, 10.6], target: [29.0, 1.7, 0], xray: true },
        looper: { short: 'ルーパー', name: 'スタンド間・ルーパー', pos: [19.8, 2.5, 5.0], target: [16.8, 1.0, 0], xray: true },
        roll_change: { short: 'ロール組替', name: '仕上ロール組替', pos: [45.0, 9.4, 20.0], target: [31.0, 0.9, 4.6] },
        cooling: { short: '水冷', name: 'ランアウトテーブル・水冷', pos: [52.4, 5.2, 10.4], target: [62.4, 1.4, 0] },
        coiler: { short: '巻取機', name: '地下巻取機（床を透かす）', pos: [86.6, 2.6, 5.6], target: [81.8, -0.5, 0.0], floor: true },
        monitor: { short: '圧延モニター', name: '仕上運転室のHMI（圧延モニター）', pos: [8.6, 6.24, 12.12], target: [8.6, 5.80, 10.90] },
        exit: { short: '搬出', name: 'コイル搬出・結束', pos: [78.6, 5.6, 15.4], target: [86.6, 0.6, 5.4] }
    };

    const FURNACE = ['hsm_furnace', 'hsm_slab', 'hsm_burner', 'hsm_recuperator'];
    const TABLE = ['hsm_strip', 'hsm_pulpit_rough', 'hsm_side_guide', 'hsm_rough_table'];
    const FINISH = ['hsm_f1', 'hsm_f2', 'hsm_f3', 'hsm_f4', 'hsm_f5', 'hsm_f6', 'hsm_f7', 'hsm_finish_wr', 'hsm_finish_bur', 'hsm_finish_agc', 'hsm_finish_shift', 'hsm_finish_drive', 'hsm_looper',
        'hsm_finish_guide', 'hsm_roll_cooling', 'hsm_fume', 'hsm_gauge', 'hsm_pulpit_finish', 'hsm_hydraulic_unit', 'hsm_hpu_low', 'hsm_mill_sensors', 'hsm_lube_unit', 'hsm_strip', 'hsm_descaler2', 'hsm_descale_pump', 'hsm_scale_pit'];
    const COOL = ['hsm_runout_table', 'hsm_laminar', 'hsm_head_tank'];
    const COILER = ['hsm_pinch_roll', 'hsm_dc_gate', 'hsm_mandrel', 'hsm_wrapper', 'hsm_dc_support', 'hsm_dc_drive'];

    function step(id, type, shortLabel, label, durationSec, extra) {
        return { id: id, type: type, shortLabel: shortLabel, label: label, durationSec: durationSec, activeEquipment: Array.from(new Set([].concat.apply([], extra))) };
    }

    function buildHsmFlowSteps() {
        const s = [
            step('hsm_step_1', 'charge', '1.スラブ装入', 'スラブヤードからクレーンでスラブを取り出し → 装入テーブル → プッシャーで加熱炉へ装入', 14, [['hsm_slab_yard', 'hsm_slab_crane', 'hsm_charge_table', 'hsm_pusher', 'hsm_furnace_door', 'hsm_coil_conveyor'], FURNACE]),
            step('hsm_step_2', 'extract', '2.抽出・1次デスケーリング', '約1,200℃に加熱したスラブを抽出機で取り出し → 高圧水で酸化膜をはがしながら粗圧延機へ', 14, [['hsm_extractor', 'hsm_furnace_door', 'hsm_furnace_table', 'hsm_descaler1', 'hsm_descale_pump', 'hsm_slab_carrier', 'hsm_strip'], FURNACE]),
            step('hsm_step_3', 'rough1', '3.粗圧延 R1（3パス）', '粗圧延機R1を往復して 250 → 205 → 160 → 120 mm。炉内では移動梁がスラブを1枚分ずつ送る', 17, [TABLE, ['hsm_e1', 'hsm_r1', 'hsm_r1_roll', 'hsm_r1_drive', 'hsm_r_screwdown', 'hsm_r_cooling', 'hsm_walking_beam', 'hsm_slab_crane', 'hsm_slab_carrier'], FURNACE]),
            step('hsm_step_4', 'rough2', '4.粗圧延 R2（3パス）', '粗圧延機R2を往復して 120 → 80 → 55 → 38 mm。長さ約30 mのバーになる', 20, [TABLE, ['hsm_e2', 'hsm_r2', 'hsm_r2_roll', 'hsm_r2_drive', 'hsm_r_screwdown', 'hsm_r_cooling', 'hsm_delay_table', 'hsm_heat_cover', 'hsm_slab_crane'], FURNACE]),
            step('hsm_step_5', 'thread', '5.先端切断・仕上通板', 'クロップシャーで先端を切り落とし → 2次デスケーリング → F1〜F7が順番に板をかみ込む', 20, [['hsm_crop_shear', 'hsm_crop_scrap', 'hsm_finish_entry', 'hsm_delay_table', 'hsm_heat_cover'], FINISH, FURNACE]),
            step('hsm_step_6', 'coil', '6.仕上圧延・水冷・巻取り', 'F1〜F7の7台が同時に圧下し、38 → 3.0 mm まで薄くする。その後、約600℃まで水冷し、地下巻取機で巻き取る', 30, [FINISH, COOL, COILER, FURNACE]),
            step('hsm_step_7', 'deliver', '7.コイル抜出し・搬出', 'コイルカーがコイルを軸から抜き出し → コンベヤ → 結束・マーキング → コイルヤードへ', 20, [['hsm_coil_car', 'hsm_coil_conveyor', 'hsm_binder', 'hsm_marker', 'hsm_hot_coil', 'hsm_mandrel', 'hsm_dc_support', 'hsm_wrapper'], FURNACE])
        ];
        s[0].isCycleStart = true;
        return s;
    }

    function buildHsmRollChangeSteps() {
        const eq = ['hsm_roll_changer', 'hsm_finish_wr', 'hsm_finish_agc', 'hsm_hydraulic_unit'];
        return [
            step('hsm_rc_1', 'rc_open', 'RC1.圧下開放', '仕上圧延機に鋼がないことを確かめて止め、F1〜F7の圧下を開放', 5, [eq]),
            step('hsm_rc_2', 'rc_extract', 'RC2.使用済みロール引抜き', 'プッシュプラーが前進し、7スタンドの使用済みワークロールを軸受箱ごと引き抜く', 8, [eq]),
            step('hsm_rc_3', 'rc_insert', 'RC3.新ロール挿入', 'テーブルを横へ送って新しいロールを芯合せ → 押込み → プッシュプラー後退 → 圧下を戻す', 8, [eq])
        ];
    }

    global.ZRM.HSM_CAMERA_PRESETS = HSM_CAMERA_PRESETS;
    global.ZRM.buildHsmFlowSteps = buildHsmFlowSteps;
    global.ZRM.buildHsmRollChangeSteps = buildHsmRollChangeSteps;
})(window);
