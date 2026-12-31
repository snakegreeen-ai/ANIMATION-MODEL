/**
 * V20 安全の説明。危険の種類と、機器ごとの危険
 * 内容は一般的な注意であり、事業所の規則や作業手順の代わりにはならない
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const HAZARDS = Object.freeze({
        roll: { name: '巻き込まれ', risk: '回るロールや板に、手や服が引き込まれます。人の力では抜け出せません。', guard: '回っている物に手を出さない。止めて、動かないようにしてから触る。袖や裾のゆるい服、軍手での作業を避ける。' },
        pinch: { name: 'はさまれ・激突', risk: '台車・シリンダー・開閉する扉は、合図なしに自動で動くことがあります。', guard: '柵の中や、動く範囲に入らない。止まって見えても「動く」と考える。' },
        load: { name: 'つり荷・転がり', risk: 'コイルは10〜30トンあります。落ちたり転がったりすると、避けられません。', guard: 'つり荷の下と、コイルの転がる向きに立たない。クレーンの警報が鳴ったら離れる。' },
        cut: { name: '切れ・はね返り', risk: '板の端は刃物のように鋭く、張った板が切れると激しく跳ねます。', guard: '素手で板に触らない。運転中は、張った板の横や延長線上に立たない。' },
        heat: { name: '高温・やけど', risk: '赤く見えない物でも数百℃あります。溶けた金属が水に触れると、爆発します。', guard: '見た目で判断せず、近づかない。耐熱の保護具を使う。溶けた金属の近くに水を持ち込まない。' },
        oil: { name: '高圧の油・水', risk: '細い穴から噴き出した油や水は、皮膚を突き破ります。霧になった油は火が付きます。', guard: '漏れを手で探さない。配管を外す前に、圧力を抜いて圧力計で確かめる。' },
        gas: { name: '有毒ガス・酸欠', risk: '一酸化炭素や窒素はにおいがなく、気付かないうちに倒れます。水素は爆発します。', guard: 'ガス検知器を持ち、決められた区域へ1人で入らない。倒れた人を見ても、すぐに飛び込まず通報する。' },
        acid: { name: '薬液', risk: '酸やアルカリは、皮膚や目を傷付けます。蒸気も有害です。', guard: '保護メガネ・耐薬品の手袋と服を使う。シャワーと洗眼器の場所を先に確かめる。' },
        elec: { name: '感電', risk: '高い電圧では、触れなくても近づくだけで感電します。電源を切っても電気が残ることがあります。', guard: '資格のある人だけが扱う。電源を切り、施錠と札掛けをして、電気がないことを検電器で確かめる。' },
        fall: { name: '墜落・つまずき', risk: '床の開口部やピット、高い歩廊から落ちます。床の油ですべります。', guard: '手すりから身を乗り出さない。床が開いている時は近づかない。高所では墜落制止用器具を使う。' },
        ray: { name: 'レーザー・放射線', risk: 'レーザーの反射光は目を傷めます。X線の板厚計は、放射線を出します。通信用の光も、目に見えないまま目を傷めることがあります。', guard: '動作中の表示がある時は、囲いを開けない。管理区域の決まりを守る。' }
    });

    // 機器ID → 危険の種類
    const MAP = Object.freeze({
        // 5ライン共通の電気の機器（V30）
        zrm_fiber: 'ray', pltcm_fiber: 'ray', cgl_fiber: 'ray', steel_fiber: 'ray', hsm_fiber: 'ray',
        zrm_room_net: 'ray elec', pltcm_room_net: 'ray elec', cgl_room_net: 'ray elec', steel_room_net: 'ray elec', hsm_room_net: 'ray elec', zrm_rio: 'elec', zrm_pendant: 'pinch', zrm_por_panel: 'pinch load', pltcm_rio: 'elec', cgl_rio: 'elec', steel_rio: 'elec', hsm_rio: 'elec',
        pltcm_local_panel: 'pinch', cgl_local_panel: 'pinch', steel_local_panel: 'pinch', hsm_local_panel: 'pinch', zrm_motor_lube: 'oil roll', pltcm_motor_lube: 'oil roll', zrm_por_photo: 'load pinch', pltcm_por_photo: 'load pinch', cgl_por_photo: 'load pinch',
        // ZRM
        entry_coil_car: 'load pinch', por: 'roll load', por_peeler: 'cut pinch', por_bender: 'roll', pinch_roll: 'roll', ltr: 'roll cut', rtr: 'roll cut', left_belt_wrapper: 'pinch roll', right_belt_wrapper: 'pinch roll', ltr_thread_table: 'pinch cut', rtr_thread_table: 'pinch cut', ltr_snubber: 'roll pinch', rtr_snubber: 'roll pinch',
        left_coil_car: 'load pinch', right_coil_car: 'load pinch', left_shear: 'cut pinch', right_shear: 'cut pinch', left_deflector: 'roll', right_deflector: 'roll', left_xray: 'ray', right_xray: 'ray',
        mill_housing: 'roll cut oil', mill_front_door: 'pinch', wr_rolls: 'roll', screwdown_asu: 'oil pinch', roll_changer_carriage: 'pinch load', spindles: 'roll', main_motor: 'elec roll', hpu_unit: 'oil', servo_valve_stand: 'oil', hydraulic_piping: 'oil',
        coolant_tank: 'fall', fume_exhaust: 'gas', zrm_overhead_crane: 'load', zrm_coil_yard: 'load', zrm_interleave: 'roll', mill_top_platform: 'fall', zrm_coil_shuttle: 'pinch load',
        // PLTCM
        pltcm_entry_crane: 'load', pltcm_entry_table: 'pinch cut', pltcm_loop_lifter: 'pinch roll', pltcm_entry_wb: 'load pinch', pltcm_band_cutter: 'cut', pltcm_entry_cars: 'load pinch', pltcm_por1: 'roll load', pltcm_por2: 'roll load', pltcm_shear1: 'cut pinch', pltcm_shear2: 'cut pinch', pltcm_entry_scrap: 'cut roll', pltcm_welder: 'ray pinch heat',
        pltcm_laser_unit: 'ray elec', pltcm_bridle1: 'roll', pltcm_looper_entry: 'pinch fall', pltcm_looper_mid: 'pinch', pltcm_looper_pre_tcm: 'pinch fall', pltcm_looper_winch: 'roll', pltcm_tension_leveler: 'roll cut', pltcm_pickling: 'acid', pltcm_acid_circulation: 'acid', pltcm_acid_storage: 'acid',
        pltcm_pickling_fume: 'acid', pltcm_fume_scrubber: 'acid', pltcm_notcher: 'cut pinch', pltcm_trimmer: 'cut roll', pltcm_scrap_conveyor: 'cut roll', pltcm_ih: 'elec heat', pltcm_mill_shear: 'cut pinch', pltcm_tcm: 'roll cut', pltcm_tcm_drives: 'roll elec', pltcm_tcm_roll_changer: 'pinch load',
        pltcm_tcm_floor_plate: 'fall pinch', pltcm_thickness_gauges: 'ray', pltcm_flying_shear: 'cut pinch', pltcm_carousel_tr: 'roll pinch', pltcm_carousel_doors: 'pinch', pltcm_sleeve_rack: 'load pinch', pltcm_sleeve_feeder: 'pinch', pltcm_sleeve_car: 'pinch load', pltcm_sleeve_clamp: 'pinch', pltcm_sleeve_pusher: 'pinch', pltcm_exit_coil_car: 'load pinch', pltcm_exit_wb: 'load pinch', pltcm_exit_crane: 'load', pltcm_inspection_table: 'cut roll', pltcm_coil_yard: 'load',
        pltcm_hpu_high: 'oil', pltcm_hpu_low: 'oil', pltcm_tcm_hagc: 'oil', pltcm_tcm_drive_platform: 'fall', pltcm_banding_machine: 'pinch', pltcm_coil_shuttle: 'pinch load',
        // CGL
        cgl_entry_crane: 'load', cgl_entry_table: 'pinch cut', cgl_loop_lifter: 'pinch roll', cgl_entry_wb: 'load pinch', cgl_entry_cars: 'load pinch', cgl_por1: 'roll load', cgl_por2: 'roll load', cgl_entry_shear: 'cut pinch', cgl_entry_scrap: 'cut roll', cgl_welder: 'pinch heat', cgl_bridle1: 'roll', cgl_entry_looper: 'pinch fall', cgl_alkali_dip: 'acid', cgl_electrolytic: 'acid elec', cgl_brush: 'roll',
        cgl_radiant: 'heat gas', cgl_soaking: 'heat gas', cgl_atmosphere_gas: 'gas', cgl_combustion: 'gas heat', cgl_furnace_platform: 'fall gas', cgl_snout: 'gas heat', cgl_zinc_pot: 'heat', cgl_ingot_charger: 'heat load', cgl_dross_robot: 'heat pinch', cgl_air_knife: 'heat', cgl_ga_furnace: 'heat elec', cgl_top_roll: 'roll fall',
        cgl_coating_gauge: 'ray', cgl_spm: 'roll', cgl_roll_changer: 'pinch load', cgl_roll_coater: 'roll acid', cgl_coater_oven: 'heat', cgl_mid_looper: 'pinch fall', cgl_exit_looper: 'pinch fall', cgl_trimmer: 'cut roll', cgl_exit_shear: 'cut pinch', cgl_sample_table: 'cut', cgl_tr1: 'roll', cgl_tr2: 'roll', cgl_thread_table: 'pinch cut', cgl_tr_snubber: 'roll pinch', cgl_magnet_por: 'roll pinch', cgl_magnet_tr: 'roll pinch', cgl_exit_cars: 'load pinch', cgl_exit_crane: 'load', cgl_coil_yard: 'load', cgl_hydraulic_unit: 'oil', cgl_hpu_high: 'oil', cgl_pot_power: 'elec', cgl_coil_shuttle: 'pinch load',
        // 製銑・製鋼
        steel_charging_car: 'pinch gas', steel_coke_battery: 'heat gas', steel_coke_gas_main: 'gas', steel_pusher: 'pinch heat', steel_guide_car: 'pinch heat', steel_quench_car: 'pinch heat', steel_skip: 'pinch load', steel_bf_shell: 'heat gas', steel_bf_top: 'gas fall', steel_bf_tuyere: 'heat gas', steel_hot_stove: 'heat gas', steel_gas_cleaning: 'gas', steel_casthouse: 'heat gas',
        steel_iron_runner: 'heat', steel_tap_machine: 'heat pinch', steel_mud_gun: 'heat pinch', steel_torpedo: 'heat pinch', steel_hotmetal_ladle: 'heat load', steel_desulf: 'heat', steel_charging_crane: 'load heat', steel_bof: 'heat pinch', steel_lance: 'heat', steel_gas_recovery: 'gas', steel_ladle: 'heat load', steel_ladle_car: 'heat pinch', steel_rh: 'heat gas',
        steel_teeming_crane: 'load heat', steel_turret: 'heat pinch', steel_tundish: 'heat', steel_mold: 'heat', steel_strand_guide: 'heat pinch', steel_cast_floor: 'heat fall', steel_torch: 'heat gas', steel_runout_table: 'roll heat', steel_transfer_car: 'pinch heat', steel_slab_yard: 'heat load', steel_gas_tank: 'gas', steel_hydraulic_unit: 'oil',
        // 熱延
        hsm_slab_carrier: 'pinch load', hsm_slab_crane: 'load', hsm_pusher: 'pinch', hsm_furnace: 'heat gas', hsm_burner: 'heat gas', hsm_furnace_door: 'heat pinch', hsm_extractor: 'heat pinch', hsm_descaler1: 'oil heat', hsm_descaler2: 'oil heat', hsm_descale_pump: 'oil', hsm_rough_table: 'roll heat', hsm_r1: 'roll heat', hsm_r2: 'roll heat', hsm_e1: 'roll heat', hsm_crop_shear: 'cut heat', hsm_crop_scrap: 'heat fall',
        hsm_f1: 'roll heat', hsm_f7: 'roll heat cut', hsm_finish_drive: 'roll elec', hsm_looper: 'pinch heat', hsm_roll_changer: 'pinch load', hsm_gauge: 'ray', hsm_runout_table: 'roll heat', hsm_pinch_roll: 'roll heat', hsm_mandrel: 'roll heat fall', hsm_wrapper: 'roll pinch', hsm_coil_car: 'load heat', hsm_coil_conveyor: 'load heat', hsm_binder: 'pinch', hsm_hot_coil: 'heat load', hsm_hydraulic_unit: 'oil', hsm_scale_pit: 'fall', hsm_mill_crane: 'load'
    });

    const BASICS = Object.freeze([
        ['止める・切る・札を掛ける', '機械に触る前に、運転を止め、電源と油圧・空圧を切り、鍵と札を掛けます。自分の札は、自分で外します。'],
        ['「止まっている」と「動かない」は違う', '自動の設備は、次の合図を待って止まっているだけのことがあります。'],
        ['立ち入る場所を守る', '柵や安全ドアの中へは、許可なく入りません。ドアを開けると設備が止まる仕組みを、無効にしてはいけません。'],
        ['指差呼称をする', '対象を指でさし、声に出して確かめます。思い込みによる間違いが減ります。'],
        ['保護具を着ける', 'ヘルメット、安全靴、保護メガネが基本です。場所によって、耳栓・耐熱服・マスク・ガス検知器を加えます。'],
        ['1人で判断しない', '異常を見つけたら、「止める・呼ぶ・待つ」。直そうとして手を出す前に、周りへ知らせます。']
    ]);

    /** 機器の危険の一覧。無ければ空 */
    function hazardsOf(id) {
        if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(MAP, id)) return [];
        return MAP[id].split(' ').map(function (k) { return Object.assign({ key: k }, HAZARDS[k]); });
    }
    /** 電気室の盤は、決まった一覧が無くても感電の危険がある */
    function hazardsForEquipment(eq) {
        if (!eq || typeof eq !== 'object') return [];
        const list = hazardsOf(eq.id);
        return list.length || eq.alwaysOn !== true ? list : [Object.assign({ key: 'elec' }, HAZARDS.elec)];
    }

    global.ZRM.safety = Object.freeze({
        HAZARDS: HAZARDS, MAP: MAP, BASICS: BASICS, hazardsFor: hazardsForEquipment,
        NOTE: 'ここに書いたのは一般的な注意です。実際の作業では、必ず事業所の規則・作業手順書・責任者の指示に従ってください。'
    });
})(window);
