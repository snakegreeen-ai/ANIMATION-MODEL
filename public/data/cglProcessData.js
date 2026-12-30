/**
 * CGL（連続溶融亜鉛めっきライン）工程・ロール組替・カメラプリセット定義
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const CGL_CAMERA_PRESETS = {
        overview: { short: '全体', name: 'CGL全体', pos: [-17, 32, 68], target: [35, 1, -2] },
        entry: { short: '入側', name: '入側・リール2段', pos: [-53.8, 7.8, 15.0], target: [-43, 1.8, 1.4] },
        welder: { short: '溶接', name: '入側シャー・溶接機と前後のループ', pos: [-23.6, 5.2, 10.8], target: [-28.6, 1.7, 0] },
        entry_looper: { short: '入側ルーパー', name: '溶接機・入側ルーパー', pos: [-20.5, 6.0, 17.0], target: [-20.0, 5.2, 0] },
        cleaning: { short: '洗浄', name: 'クリーニング・電解', pos: [-12.5, 9.4, 13.5], target: [-1.5, 3.4, 0] },
        furnace: { short: '焼鈍炉', name: '縦型焼鈍炉', pos: [11.5, 12, 24], target: [21.5, 6.4, 0] },
        pot: { short: 'めっき', name: '亜鉛ポット・エアナイフ', pos: [35.3, 1.95, 5.4], target: [35.7, 1.0, 0], xray: true, floor: true },
        tower: { short: '冷却塔', name: '合金化炉・冷却塔', pos: [27.5, 16.5, 23], target: [39, 9.4, 0] },
        mid_looper: { short: '中間ルーパー', name: '中間ルーパー（SPMの手前）', pos: [44.6, 6.6, 15.5], target: [52.6, 5, 0] },
        finishing: { short: '調質圧延', name: '調質圧延・レベラー', pos: [56.2, 5.4, 12.5], target: [62.2, 1.7, 0] },
        monitor: { short: '運転モニター', name: '中央運転室のHMI', pos: [40.0, 5.04, 9.12], target: [40.0, 4.60, 7.90] },
        coater: { short: 'コーター', name: 'ロールコーター・出側ルーパー', pos: [66.1, 6.6, 16.5], target: [76.2, 5, 0] },
        exit: { short: '検査・切断', name: 'トリマー・検査・シャー', pos: [85, 9.4, 12.2], target: [93, 4.2, 0] },
        reels: { short: '巻取・搬出', name: '固定リール2基・搬出', pos: [99.2, 8.4, 14.2], target: [107.8, 1.4, 1.6] },
        basement: { short: '地下', name: '地下(循環装置・油圧)', pos: [2, -1.2, 10.5], target: [-3, -3, -2], floor: true }
    };

    const PROCESS = [
        'cgl_bridle2', 'cgl_alkali_dip', 'cgl_brush', 'cgl_electrolytic', 'cgl_rinse', 'cgl_dryer', 'cgl_clean_fume', 'cgl_bridle3',
        'cgl_alkali_circulation', 'cgl_preheat', 'cgl_radiant', 'cgl_soaking', 'cgl_jet_cooling', 'cgl_equalizing', 'cgl_combustion',
        'cgl_atmosphere_gas', 'cgl_snout', 'cgl_zinc_pot', 'cgl_pot_power', 'cgl_air_knife', 'cgl_cooling_tower', 'cgl_top_roll',
        'cgl_after_cooler', 'cgl_down_cooler', 'cgl_coating_gauge', 'cgl_quench', 'cgl_air_dryer', 'cgl_cooling_water', 'cgl_bridle4', 'cgl_mid_looper', 'cgl_bridle4b',
        'cgl_spm', 'cgl_spm_drive', 'cgl_hydraulic_unit', 'cgl_bridle5', 'cgl_tension_leveler', 'cgl_elongation_meter', 'cgl_bridle6',
        'cgl_roll_coater', 'cgl_coater_oven', 'cgl_entry_looper', 'cgl_exit_looper', 'cgl_cpc'
    ];
    const EXIT = ['cgl_bridle7', 'cgl_trimmer', 'cgl_trimmer_scrap', 'cgl_inspection', 'cgl_oiler', 'cgl_exit_gate'];
    const ENTRY = ['cgl_entry_leveler', 'cgl_bridle1', 'cgl_pulpit_entry'];
    const LOAD = ['cgl_entry_crane', 'cgl_entry_wb', 'cgl_band_cutter', 'cgl_entry_transfer', 'cgl_entry_cars', 'cgl_por1', 'cgl_por2', 'cgl_entry_pc'];
    const REELS = ['cgl_tr1', 'cgl_tr2'];

    function step(id, type, shortLabel, label, durationSec, extra) {
        return { id: id, type: type, shortLabel: shortLabel, label: label, durationSec: durationSec, activeEquipment: Array.from(new Set([].concat.apply([], extra))) };
    }

    function buildCglFlowSteps() {
        const s = [
            step('cgl_step_1', 'load_first', '1.コイル搬入・装入', '横行台車のコイルを上段#1リールへ装入（下段#2は装入済みで、先端がDEFロールの手前で待機）。同時にクレーン搬入・バンド切断・コンベヤ送りで、次のコイルを前へ詰める', 18, [LOAD]),
            step('cgl_step_2', 'thread_first', '2.口出し・溶接・立上げ', '口出し → 先端をシャーで2回に分けて切断 → 溶接機の入側と出側にループを作り、ライン内に残る帯鋼と溶接 → ループを吸収し、リールで張力を入れてから立ち上げる', 32, [['cgl_por1', 'cgl_magnet_por', 'cgl_entry_shear', 'cgl_entry_scrap', 'cgl_entry_pc', 'cgl_entry_table', 'cgl_loop_lifter', 'cgl_welder', 'cgl_entry_crane', 'cgl_entry_cars', 'cgl_entry_transfer'], ENTRY, PROCESS]),
            step('cgl_step_3', 'steady', '3.連続めっき（次コイルは先端待機）', '洗浄 → 焼鈍 → めっき → 冷却 → 調質圧延を連続運転。払い出していないリールは装入済みで、先端がDEFロールの手前で待機', 26, [PROCESS, ENTRY, LOAD, EXIT, REELS]),
            step('cgl_step_4', 'weld', '4.尾端切断・溶接＋次コイル装入', '先行材の尾端をシャーで切断（2カット）して溶接機へ通板 → 後続材の先端が後を追う → 入側と出側にループを作って溶接 → ループを吸収し、リールで張力を入れてから入側を動かす。空いたリールへは、尾端の切断が終わるとすぐに次のコイルを入れて口出しする。その間は入側ルーパーが帯鋼を払い出し、炉とめっきは止めない', 22, [['cgl_entry_table', 'cgl_loop_lifter', 'cgl_welder', 'cgl_entry_shear', 'cgl_entry_scrap', 'cgl_entry_pc', 'cgl_entry_cars', 'cgl_entry_leveler', 'cgl_por1', 'cgl_por2', 'cgl_magnet_por', 'cgl_pulpit_entry'], PROCESS, EXIT, REELS]),
            step('cgl_step_5', 'refill', '5.入側ルーパー再充填', '入側を増速してルーパー台車を上げ、次の溶接に備える。溶接点はルーパーを抜けて洗浄へ進む。空いたリールでは口出しを終え、台車が次のコイルを受け取る', 26, [ENTRY, ['cgl_por1', 'cgl_por2', 'cgl_entry_transfer', 'cgl_entry_cars'], PROCESS, EXIT, REELS]),
            step('cgl_step_6', 'traverse', '6.溶接点の炉・めっき通過', '溶接点が洗浄 → 焼鈍炉 → めっき → 冷却塔 → 中間ルーパー → 調質圧延機 → 出側ルーパーを、250 m/min の実際の速さで通り抜ける。溶接点が調質圧延機を通る間だけ、調質圧延機を 100 m/min まで自動で減速し、差の板は中間ルーパーへためる', 88, [PROCESS, ENTRY, EXIT, REELS]),
            step('cgl_step_7', 'exit_change', '7.走間カット3種類・リール切替（出側ルーパー貯蔵）', '出側を 60 m/min まで落とし、板を止めずに、溶接点の所で3種類の走間カットをする。分割カット（製品コイルを切り離す）→ オフゲージカット（寸法や付着量が外れた部分を捨てる）→ サンプルカット（検査用の板を取り、検査員が調べる）→ 空いている固定リールへ、通板テーブルとマグネットガイドで導いてベルトラッパーで巻付け。巻き終わりの尾端は、3個のスナバーロールで押さえる。その間の帯鋼は出側ルーパーが貯める', 30, [PROCESS, ENTRY, ['cgl_exit_shear', 'cgl_sample_table', 'cgl_exit_gate', 'cgl_thread_table', 'cgl_magnet_tr', 'cgl_belt_wrapper', 'cgl_tr_snubber', 'cgl_exit_cars', 'cgl_exit_transfer', 'cgl_pulpit_exit'], REELS]),
            step('cgl_step_8', 'deliver', '8.製品コイル搬出', '満巻コイルを横行台車 → コンベヤ → 結束・ラベル → クレーンで搬出。出側を増速してルーパーを空に戻す', 16, [PROCESS, ENTRY, EXIT, REELS, ['cgl_sample_table', 'cgl_exit_transfer', 'cgl_exit_wb', 'cgl_strapper', 'cgl_labeling_robot', 'cgl_exit_crane']])
        ];
        s[2].isCycleStart = true;
        return s;
    }

    function buildCglRollChangeSteps() {
        const eq = ['cgl_spm', 'cgl_roll_changer', 'cgl_hydraulic_unit'];
        return [
            step('cgl_rc_1', 'rc_open', 'RC1.圧下開放', '調質圧延機の圧下を開放（帯鋼は通したまま、めっきは続ける）', 5, [eq]),
            step('cgl_rc_2', 'rc_extract', 'RC2.使用済みロール引抜き', '組替台車が前進し、使用済みのワークロールを軸受箱ごと引き抜く', 8, [eq]),
            step('cgl_rc_3', 'rc_insert', 'RC3.新ロール挿入', 'テーブルを横へ送って新しいロールを芯合せ → 押込み → 台車後退 → 圧下を再開', 7, [eq])
        ];
    }

    global.ZRM.CGL_CAMERA_PRESETS = CGL_CAMERA_PRESETS;
    global.ZRM.buildCglFlowSteps = buildCglFlowSteps;
    global.ZRM.buildCglRollChangeSteps = buildCglRollChangeSteps;
})(window);
