/**
 * 製銑・製鋼（コークス炉 → 高炉 → 転炉 → 連続鋳造）工程・カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const STEEL_CAMERA_PRESETS = {
        overview: { short: '全体', name: '製銑・製鋼 全体', pos: [-20, 33, 57], target: [-14, 1, -3] },
        coke: { short: 'コークス炉', name: 'コークス炉・装炭車', pos: [-53.4, 9.4, 1.2], target: [-65.6, 3.2, 0.8] },
        coke_push: { short: '押出し', name: 'コークス押出し・消火', pos: [-60.6, 6.6, 17.2], target: [-62.4, 2.4, 3.6] },
        bf: { short: '高炉', name: '高炉（炉内）', pos: [-29.6, 8.8, 17.2], target: [-34.4, 7.4, -1.5] },
        stove: { short: '熱風炉', name: '熱風炉・原料搬送', pos: [-56.0, 8.0, 2.4], target: [-48.0, 4.4, -9.4] },
        casthouse: { short: '出銑場', name: '出銑場・溶銑台車', pos: [-21.4, 6.4, 9.2], target: [-29.0, 2.3, 0] },
        hotmetal: { short: '予備処理', name: '注銑・溶銑予備処理', pos: [-4.6, 5.8, 13.8], target: [-11.4, 1.0, 5.6] },
        bof: { short: '転炉', name: '転炉（炉内）', pos: [0.4, 8.6, 15.2], target: [0.2, 6.6, 0] },
        secondary: { short: '出鋼・精錬', name: '出鋼・真空脱ガス', pos: [9.4, 5.6, 14.0], target: [7.6, 3.4, 0] },
        caster: { short: '連続鋳造', name: '連続鋳造機', pos: [27.0, 8.2, 17.6], target: [28.0, 5.2, 0], xray: true },
        cutting: { short: 'スラブ切断', name: 'スラブ切断・搬出', pos: [50.8, 5.6, 10.8], target: [47.6, 1.0, 0.4] },
        exit: { short: '搬出', name: 'スラブの横送り・搬出', pos: [69.4, 6.8, 14.6], target: [61.4, 0.8, 3.0] }
    };

    const COKE = ['steel_coke_battery', 'steel_coke_chamber', 'steel_coke_gas_main', 'steel_coke_chimney', 'steel_coke_wharf', 'steel_coke_conveyor'];
    const BF = ['steel_bf_shell', 'steel_bf_lining', 'steel_bf_burden', 'steel_bf_hearth', 'steel_bf_tuyere', 'steel_hot_stove', 'steel_hot_blast_main', 'steel_blower', 'steel_gas_cleaning'];
    const CAST = ['steel_tundish', 'steel_mold', 'steel_oscillator', 'steel_strand', 'steel_strand_guide', 'steel_secondary_cooling', 'steel_turret', 'steel_ladle', 'steel_pulpit_cc', 'steel_cooling_tower'];
    const BOF = ['steel_bof', 'steel_bof_bath', 'steel_bof_tilt', 'steel_pulpit_bof'];

    function step(id, type, shortLabel, label, durationSec, extra) {
        return { id: id, type: type, shortLabel: shortLabel, label: label, durationSec: durationSec, activeEquipment: Array.from(new Set([].concat.apply([], extra))) };
    }

    function buildSteelFlowSteps() {
        const s = [
            step('steel_step_1', 'coking', '1.石炭の装入・乾留', '石炭塔 → 装炭車 → 炉室。空気を断って蒸し焼きにし、高炉で使うコークスを作る', 12, [['steel_coal_tower', 'steel_charging_car'], COKE, BF, CAST]),
            step('steel_step_2', 'push', '2.コークス押出し・消火', '押出機が約1,000℃の赤熱コークスを押し出す → 消火電車 → 消火塔で水をかけて冷ます', 16, [['steel_pusher', 'steel_guide_car', 'steel_coke_door', 'steel_hot_coke', 'steel_quench_car', 'steel_quench_tower'], COKE, BF, CAST]),
            step('steel_step_3', 'bf_charge', '3.高炉へ原料装入・送風', '鉄鉱石とコークスを炉頂から交互に装入し、羽口から約1,150℃の熱風を吹き込んで鉄を溶かし出す', 14, [['steel_stockhouse', 'steel_skip', 'steel_skip_bridge', 'steel_bf_top', 'steel_bf_platform', 'steel_quench_car'], COKE, BF, CAST]),
            step('steel_step_4', 'tap', '4.出銑', '出銑口を開けて約1,500℃の溶銑を取り出す → 樋でスラグと分け、溶銑台車へ流し込む', 16, [['steel_tap_machine', 'steel_mud_gun', 'steel_casthouse', 'steel_iron_runner', 'steel_casthouse_fume', 'steel_slag_pot', 'steel_torpedo'], BF, CAST]),
            step('steel_step_5', 'hotmetal', '5.溶銑輸送・脱硫', '溶銑台車で製鋼工場へ → 溶銑鍋へ移す → 撹拌しながら硫黄を取り除く', 14, [['steel_torpedo', 'steel_torpedo_track', 'steel_hotmetal_pit', 'steel_hotmetal_ladle', 'steel_desulf'], BF, CAST]),
            step('steel_step_6', 'bof_charge', '6.転炉へスクラップ・溶銑装入', '転炉を装入側へ傾け、鉄スクラップを入れてから溶銑を注ぐ', 14, [['steel_scrap_car', 'steel_charging_crane', 'steel_hotmetal_ladle', 'steel_bof_deck'], BOF, BF, CAST]),
            step('steel_step_7', 'blow', '7.吹錬（酸素の吹付け）', '酸素ランスから高圧の酸素を吹き付け、溶銑の炭素を約4.5%から0.04%まで減らす', 12, [['steel_lance', 'steel_bof_hood', 'steel_gas_recovery', 'steel_flux_bin', 'steel_gas_tank'], BOF, BF, CAST]),
            step('steel_step_8', 'bof_tap', '8.出鋼・二次精錬', '転炉を反対側へ傾けて取鍋へ溶鋼を移す → 真空脱ガス装置で水素や炭素をさらに減らす', 18, [['steel_alloy_hopper', 'steel_ladle_car', 'steel_rh', 'steel_ladle_heater'], BOF, BF, CAST]),
            step('steel_step_9', 'cast', '9.連続鋳造', '取鍋を旋回台で切り替えながら、溶鋼を鋳型へ注ぎ続けて厚さ250 mmの鋳片にする', 18, [['steel_teeming_crane', 'steel_ladle_car', 'steel_bof_slag', 'steel_tundish_car', 'steel_cast_floor'], CAST, BF]),
            step('steel_step_10', 'slab', '10.スラブ切断・搬出', '固まった鋳片を長さ4.6 mに切断 → マーキング → 横送り台車 → 熱延工場のスラブヤードへ', 14, [['steel_torch', 'steel_slab', 'steel_runout_table', 'steel_marker', 'steel_transfer_car', 'steel_slab_yard', 'steel_teeming_crane', 'steel_hydraulic_unit'], CAST, BF])
        ];
        s[0].isCycleStart = true;
        return s;
    }

    global.ZRM.STEEL_CAMERA_PRESETS = STEEL_CAMERA_PRESETS;
    global.ZRM.buildSteelFlowSteps = buildSteelFlowSteps;
})(window);
