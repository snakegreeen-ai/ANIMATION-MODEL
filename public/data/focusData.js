/**
 * V22 動作箇所を追う視点のカット割り（ライン × 工程の種類）
 * C(進み具合, 注目する物, 細かな指定)
 *   進み具合  … 工程の始めを0、終わりを1とした、このカットへ移る時
 *   注目する物 … 機器ID（動く部品があれば、その部品に付いていく）、または 'weld'（溶接点）
 *                リールが交互に替わる工程は [1・3本目…, 2・4本目…] の2つを書く
 *   細かな指定 … off: 注目点から見たカメラの位置 / at3: 注目点 / up: 部品の中心から、どれだけ上を見るか（台車なら、載せたコイルの高さ） / xray・floor: 透かす物 / fixed: 部品を追わない
 *                ghost: 手前をふさぐため、薄く見せる機器
 *                x・y: 溶接点がここまで進んだら、このカットへ移る / cut: 出側で切ってから、この秒数がたったら移る（どちらも、進み具合の条件と両方がそろった時）
 *                level: 溶接点の高さを追わず、この高さで横へだけ追う / name・say: 画面の下に出す、設備の名前と説明
 *                省くと、機器データの視点（cameraPos・cameraTarget）の向きと距離を使う
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const C = function (at, id, more) { return Object.freeze(Object.assign({ at: at, id: id }, more || {})); };
    /** 注目点から見たカメラの位置。d: 距離(m) / az: 操作側の正面から出側へ回る角度(°) / el: 見下ろす角度(°)。遮る物が少ない向きを、全工程で測って決めた */
    const V = function (d, az, el) {
        const a = az * Math.PI / 180;
        const e = el * Math.PI / 180;
        return { off: Object.freeze([d * Math.cos(e) * Math.sin(a), d * Math.sin(e), d * Math.cos(e) * Math.cos(a)].map(function (v) { return Math.round(v * 100) / 100; })) };
    };
    /** 台車：車体ではなく、載せたコイルを追う（focusCoils.js）。コイルの場所が分からない時は、車体の1.2m上を見る */
    const CAR = function (d, az, el) { return Object.assign(V(d, az, el), { up: 1.2 }); };
    /** 入側の屑の搬出：駆動側の下流から、ガイド → ベルトコンベヤ → バケットの流れを見る */
    const SCRAP = Object.assign(V(6.6, 124, 24), { at3: Object.freeze([-32.7, 1.6, -2.4]) });
    /** 説明の付いたカット。name: 設備の名前、say: やさしい説明（画面の下に出す）。live: 説明を、今の動きの文章（cglExitCut.js）で出す */
    const G = function (at, id, view, name, say, more) { return C(at, id, Object.assign({}, view || {}, { name: name, say: say }, more || {})); };
    /** 出側シャーと、操作側のサンプル検査台が、いっしょに収まる注目点 */
    const AT_CUT = Object.freeze([89.0, 3.5, 0.35]);
    /** めっきポットの中の、沈んでいるロールとエアナイフの間 */
    const POT = Object.freeze([35.3, 1.6, 0]);
    /** グリッパーへの差し込み：リールの端から見る。手前の先端支持は薄くする。side: 1=右リール、-1=左リール */
    const GRIP = function (side) {
        return { off: Object.freeze([-0.30 * side, 0.16, 3.30]), at3: Object.freeze([6.05 * side, 0.98, 0]), ghost: Object.freeze([side > 0 ? 'rtr_outboard' : 'ltr_outboard']) };
    };
    const steps = function (o) { Object.keys(o).forEach(function (k) { Object.freeze(o[k]); }); return Object.freeze(o); };

    const FOCUS_SHOTS = Object.freeze({
        zrm: steps({
            loading: [C(0, 'entry_coil_car', CAR(7, 0, 20)), C(0.70, 'por_outboard')],
            threading: [C(0, 'por_peeler'), C(0.232, 'por_bender'), C(0.36, 'pinch_roll'), C(0.50, 'mill_strip_guide', V(5, 0, 20)), C(0.66, 'rtr', GRIP(1)), C(0.86, 'rtr')],
            rolling: [C(0, 'mill_housing', Object.assign(V(7.4, 14, 14), { at3: [0, 1.6, 1.4] })), C(0.26, 'wr_rolls', V(2.6, 40, 8)), C(0.52, 'ltr'), C(0.76, 'rtr')],
            tail_transfer: [C(0, 'ltr'), C(0.36, 'ltr_sleeve_inserter'), C(0.66, 'left_belt_wrapper')],
            dividing: [C(0, 'right_shear'), C(0.40, 'ltr'), C(0.70, 'rtr')],
            unload_small: [C(0, 'left_coil_car', CAR(7, -20, 26)), C(0.34, 'ltr_stripper'), C(0.56, 'left_coil_car', CAR(7, -20, 32))],
            rewind: [C(0, 'ltr_sleeve_inserter'), C(0.32, 'left_belt_wrapper'), C(0.54, 'rtr'), C(0.76, 'ltr')],
            unload_left: [C(0, 'left_coil_car', CAR(8, -14, 30)), C(0.42, 'right_coil_car', CAR(7, 20, 32))],
            unloading: [C(0, 'right_coil_car', CAR(7, 20, 32))],
            roll_change: [C(0, 'roll_changer_carriage')]
        }),
        pltcm: steps({
            entry_wb_transfer_load1: [C(0, 'pltcm_skid_transfer', CAR(8, 20, 32)), C(0.16, 'pltcm_entry_cars', CAR(8, -10, 32)), C(0.56, 'pltcm_band_cutter'), C(0.72, 'pltcm_skid_transfer', CAR(8, 20, 32))],
            por_peeler_thread: [C(0, 'pltcm_por1'), C(0.17, 'pltcm_entry_pc'), C(0.26, 'pltcm_shear1', V(6.5, 58, 16)), C(0.36, 'pltcm_entry_scrap', SCRAP), C(0.50, 'pltcm_welder'), C(0.82, 'weld', V(8, 0, 20))],
            steady_and_prep2: [C(0, 'pltcm_carousel_tr'), C(0.15, 'pltcm_belt_wrapper', V(6, 60, 20)), C(0.36, 'pltcm_tcm'), C(0.62, 'pltcm_flying_shear'), C(0.82, 'pltcm_por1')],
            weld_with_looper: [C(0, ['pltcm_shear1', 'pltcm_shear2']), C(0.30, 'pltcm_entry_cars', CAR(8, 14, 20)), C(0.50, 'pltcm_welder'), C(0.80, 'pltcm_looper_entry', V(9, 20, 20))],
            looper_refill: [C(0, 'weld', V(8, -20, 14)), C(0.36, 'pltcm_entry_cars', CAR(8, -20, 32)), C(0.80, 'pltcm_looper_entry', V(9, 0, 20))],
            leveler_change: [C(0, 'weld', V(8, 20, 56)), C(0.18, 'pltcm_tension_leveler'), C(0.72, 'weld', V(8, 40, 46))],
            trimmer_width: [C(0, 'pltcm_looper_mid'), C(0.28, 'pltcm_notcher'), C(0.50, 'pltcm_trimmer'), C(0.76, 'weld', V(8, 20, 8))],
            tcm_decel: [C(0, 'weld', V(8, 0, 32))],
            rotary_shear_carousel: [C(0, 'pltcm_flying_shear'), C(0.34, 'pltcm_exit_coil_car', CAR(9, 0, 32))],
            inspect_wb_exit_crane: [C(0, 'pltcm_carousel_tr', V(8, 60, 32)), C(0.34, 'pltcm_belt_wrapper', V(6, 60, 32)), C(0.54, 'pltcm_exit_crane')],
            rc_shutter_open: [C(0, 'pltcm_tcm_floor_plate')],
            rc_extract: [C(0, 'pltcm_tcm_roll_changer')],
            rc_insert: [C(0, 'pltcm_tcm_roll_changer')]
        }),
        /*
         * CGL は、入側から出側へ設備を順に進み、溶接点（赤い線）が通る所を追いながら説明する。前へ戻らない
         * 入側 → クリーニング → 炉 → めっきポット → 冷却塔 → SPM → テンションレベラー → コーター・出側ルーパー → トリマー → 検査台 → カット → TRへの巻付け
         */
        cgl: steps({
            load_first: [
                G(0, 'cgl_entry_transfer', CAR(8, 20, 32), '横行台車', '次のコイルを、リールの正面まで運びます。'),
                G(0.16, 'cgl_entry_cars', CAR(8, -10, 32), 'コイルカー', 'コイルを持ち上げて前へ進み、中心をリールの軸に合わせて差し込みます。'),
                G(0.56, 'cgl_band_cutter', null, 'バンドカッター', 'コイルをしばっている帯を切ります。切ると先端がはねるので、押さえてから切ります。'),
                G(0.72, 'cgl_entry_transfer', CAR(8, 20, 32), '横行台車', '空いた台車へ、その次のコイルを送って待たせます。')],
            thread_first: [
                G(0, 'cgl_por1', null, 'ペイオフリールの口出し', 'コイルの先端を、下から支えるテーブル（ピラー）に乗せ、右斜め上へ送ります。'),
                G(0.17, 'cgl_entry_pc', null, 'PHOTO CELL', '光で板の先端を見つけ、切る位置で止める合図を出します。'),
                G(0.27, 'cgl_entry_shear', V(7, 58, 16), '入側シャー', '形の悪い先端を、2回に分けて切り落とします。'),
                G(0.37, 'cgl_entry_scrap', SCRAP, 'スクラップコンベヤ', '切れ端は、ガイドからベルトコンベヤへ落ち、バケットに集まります。'),
                G(0.51, 'cgl_welder', null, '溶接機', '前の板の終わりと、次の板の始まりを重ねて溶接します。つないだ所が「溶接点」です。'),
                G(0.80, 'weld', Object.assign(V(9, -18, 16), { x: -26.7 }), '溶接点の出発', '赤い線が溶接点です。ここから、溶接点といっしょに入側から順に見ていきます。')],
            steady: [
                G(0, ['cgl_por1', 'cgl_por2'], V(4.6, -34, 24), 'ペイオフリール', 'コイルをほどいて、板を送り出しています。もう1台のリールでは、次のコイルが出番を待っています。'),
                G(0.34, 'cgl_entry_leveler', null, '入側レベラー', '巻きぐせの付いた板を、ロールの間で何度も曲げて平らにします。'),
                G(0.66, 'cgl_entry_looper', null, '入側ルーパー', '溶接の間は入側が止まります。その間も炉へ送れるように、ここに板をためておきます。')],
            weld: [
                G(0, 'cgl_entry_shear', V(7, 10, 20), '入側シャー', '前のコイルの終わりを止めて切り、形の悪い所を落とします。'),
                G(0.30, 'cgl_welder', null, '溶接機', '前の板の終わりと、次の板の始まりを重ねて溶接します。つないだ所が「溶接点」です。'),
                G(0.60, 'weld', Object.assign(V(9, -18, 16), { x: -26.7 }), '溶接点の出発', '赤い線が溶接点です。ここから、溶接点といっしょに入側から順に見ていきます。')],
            refill: [
                G(0, 'weld', Object.assign(V(12.5, -14, 4), { level: 5.4 }), '入側ルーパー', '溶接点が、縦に並んだロールを上下に回りながら進みます。溶接の間に減った板を、速く送ってため直しています。'),
                G(0.20, 'weld', Object.assign(V(10, -16, 18), { x: -15.2, level: 3.0 }), 'クリーニング（浸漬・ブラシ）', 'アルカリの液に浸して油を浮かせ、ブラシでこすり落とします。汚れが残ると、めっきが付きません。')],
            traverse: [
                G(0, 'weld', Object.assign(V(10, -16, 18), { level: 3.0 }), 'クリーニング（電解洗浄）', '液の中で電気を流し、出てくる泡の力で、細かい鉄粉まで落とします。'),
                G(0.01, 'weld', Object.assign(V(9, 8, 20), { x: 1.4, level: 4.4 }), 'クリーニング（リンス・乾燥）', '温かい水で液を洗い流し、熱い風で乾かします。きれいになった板が炉へ入ります。'),
                G(0.02, 'weld', Object.assign(V(13, -10, 5), { x: 12.6, level: 6.2 }), '炉（予熱帯・加熱帯）', '板を約800 ℃まで温めます。圧延で硬くなった板を、軟らかくするためです。炉の中は水素と窒素で満たし、さびを防ぎます。'),
                G(0.03, 'weld', Object.assign(V(13, 2, 5), { x: 22.3, level: 6.2 }), '炉（均熱帯）', '同じ温度に保ち、板の中まで軟らかくします。'),
                G(0.04, 'weld', Object.assign(V(13, 12, 5), { x: 26.4, level: 6.2 }), '炉（冷却帯）', 'ガスを吹き付けて、亜鉛に入れるのにちょうどよい約460 ℃まで冷やします。'),
                G(0.05, 'cgl_zinc_pot', Object.assign(V(6.5, -14, 16), { at3: POT }), 'めっきポット・エアナイフ', '約460 ℃の溶けた亜鉛にくぐらせます。出た所で気体を吹き付け、余分な亜鉛を落として厚さを決めます。', { x: 31.0, fixed: true, floor: true, ghost: Object.freeze(['cgl_zinc_pot', 'cgl_cooling_tower', 'cgl_mobile_cooler']) }),
                G(0.06, 'weld', Object.assign(V(13, -12, 6), { x: 35.4, y: 4.4 }), '冷却塔', '亜鉛が固まるまで、どこにも触れずに高い所まで上げて冷やします。固まる前にロールへ触れると、跡が付きます。'),
                G(0.07, 'weld', Object.assign(V(9, 14, 12), { x: 42.0 }), '冷却塔の下り・水冷', '下りながらさらに冷やし、最後に水で常温近くまで下げます。'),
                G(0.08, 'weld', Object.assign(V(7.5, -6, 15), { x: 45.8 }), 'SPM（調質圧延機）', '1 %ほどの軽い圧延で、表面のざらつきと平らさを整えます。溶接点が通る間だけロールを開き、ロールの傷を防ぎます。'),
                G(0.09, 'weld', Object.assign(V(7.5, -4, 15), { x: 53.6 }), 'テンションレベラー', '強く引っ張りながら細いロールで曲げて、板の波や反りを取ります。'),
                G(0.10, 'weld', Object.assign(V(13, -16, 12), { x: 60.8, level: 4.6 }), 'ロールコーター・乾燥炉', '白いさびを防ぐ薄い膜をロールで塗り、上の炉で乾かします。'),
                G(0.11, 'weld', Object.assign(V(16, 10, 10), { x: 66.9, level: 5.4 }), '出側ルーパー', 'この先で板を切る間は出側が止まります。その間も、めっきを止めないように板をためる所です。'),
                G(0.12, 'weld', Object.assign(V(7.5, -8, 24), { x: 75.4, level: 3.5 }), 'トリマー', '板の両端を丸い刃で切り落とし、注文の幅にそろえます。'),
                G(0.13, 'weld', Object.assign(V(9, -16, 14), { x: 80.9, level: 5.0 }), '検査台', '板を縦に立て、検査員が正面から表と裏を見て、きずやめっきのむらを探します。')],
            exit_change: [
                G(0, 'cgl_exit_shear', { off: Object.freeze([1.60, 3.40, -2.95]), at3: AT_CUT }, '出側シャー', '', { fixed: true, live: true }),
                G(0.01, ['cgl_tr2', 'cgl_tr1'], null, 'TRへの巻付け', '新しい先端を、空いているテンションリール（TR）へ送り、ベルトラッパーで押さえながら巻き付けます。', { cut: 7.7 }),
                G(0.02, 'cgl_sample_table', Object.assign(V(3.0, -40, 30), { at3: Object.freeze([89.3, 3.7, 1.7]) }), 'サンプルの検査', 'サンプルカットした板にライトを当て、検査員がきず・めっきのむら・はがれを目で確かめています。', { cut: 12.6, fixed: true }),
                G(0.03, 'cgl_exit_cars', CAR(9, -20, 32), '出側コイルカー', '巻き終わったコイルを受けて、リールから抜き出します。', { cut: 17.0 })],
            deliver: [
                G(0, 'cgl_exit_transfer', CAR(8, 20, 32), '横行台車', 'できあがったコイルを、コンベヤまで運びます。'),
                G(0.28, 'cgl_exit_wb', null, '出側コンベヤ', 'コイルを1つずつ送り、帯でしばって、名札を貼ります。'),
                G(0.58, 'cgl_exit_crane', V(11, 0, 20), '出側クレーン', '検査に合格したコイルを、クレーンで出荷へ回します。')],
            rc_open: [C(0, 'cgl_spm')],
            rc_extract: [C(0, 'cgl_roll_changer')],
            rc_insert: [C(0, 'cgl_roll_changer')]
        }),
        steel: steps({
            coking: [C(0, 'steel_charging_car')],
            push: [C(0, 'steel_pusher', V(9, 180, 26)), C(0.34, 'steel_quench_car', V(10, 0, 12))],
            bf_charge: [C(0, 'steel_skip'), C(0.40, 'steel_bf_top'), C(0.68, 'steel_bf_tuyere')],
            tap: [C(0, 'steel_tap_machine'), C(0.28, 'steel_iron_runner', V(7, -40, 34)), C(0.56, 'steel_torpedo'), C(0.76, 'steel_mud_gun')],
            hotmetal: [C(0, 'steel_torpedo'), C(0.44, 'steel_hotmetal_pit'), C(0.64, 'steel_desulf')],
            bof_charge: [C(0, 'steel_scrap_car'), C(0.34, 'steel_hotmetal_ladle')],
            blow: [C(0, 'steel_lance'), C(0.34, 'steel_bof')],
            bof_tap: [C(0, 'steel_bof'), C(0.40, 'steel_ladle'), C(0.62, 'steel_rh')],
            cast: [C(0, 'steel_ladle'), C(0.46, 'steel_mold', V(5, 60, 30)), C(0.72, 'steel_strand_guide')],
            slab: [C(0, 'steel_slab'), C(0.24, 'steel_torch'), C(0.62, 'steel_slab')]
        }),
        hsm: steps({
            charge: [C(0, 'hsm_slab_crane'), C(0.50, 'hsm_slab', V(10, -20, 46)), C(0.70, 'hsm_pusher', V(8, 80, 24))],
            extract: [C(0, 'hsm_extractor'), C(0.58, 'hsm_strip', V(8, -20, 32))],
            rough1: [C(0, 'hsm_r1', Object.assign(V(8, 76, 10), { at3: [-50, 1.4, 0.8] })), C(0.30, 'hsm_walking_beam', V(7, 40, 10)), C(0.60, 'hsm_r1', Object.assign(V(8, -76, 18), { at3: [-50, 1.4, 0.8] }))],
            rough2: [C(0, 'hsm_r2', Object.assign(V(7, 78, 10), { at3: [-26, 1.4, 0.8] })), C(0.50, 'hsm_r2_roll'), C(0.76, 'hsm_strip', V(8, -76, 32))],
            thread: [C(0, 'hsm_crop_shear'), C(0.32, 'hsm_descaler2'), C(0.48, 'hsm_looper', V(3.6, 38, 58)), C(0.72, 'hsm_wrapper', V(6, 0, 10))],
            coil: [C(0, 'hsm_f1', Object.assign(V(8, -20, 18), { at3: [14, 1.6, 1.4] })), C(0.22, 'hsm_laminar'), C(0.48, 'hsm_wrapper', V(6, -40, 32)), C(0.78, 'hsm_f7', Object.assign(V(8, 20, 18), { at3: [47, 1.6, 1.4] }))],
            deliver: [C(0, 'hsm_coil_car', CAR(9, 20, 46))],
            rc_open: [C(0, 'hsm_roll_changer')],
            rc_extract: [C(0, 'hsm_roll_changer')],
            rc_insert: [C(0, 'hsm_roll_changer')]
        })
    });

    /** 左リールがグリッパー方式の時のカット割り（スリーブの装入とベルトラッパーを使わない） */
    const GRIP_SHOTS = Object.freeze({
        tail_transfer: Object.freeze([C(0, 'por'), C(0.22, 'left_shear'), C(0.42, 'ltr', GRIP(-1)), C(0.80, 'ltr')]),
        rewind: Object.freeze([C(0, 'rtr'), C(0.24, 'ltr', GRIP(-1)), C(0.43, 'ltr'), C(0.62, 'rtr'), C(0.80, 'ltr')])
    });

    /** 見学・学習で機器を順に見せる時の向き。機器データの視点では、手前の物や地下の壁に隠れる機器だけを書く */
    const EQ_LOOK = Object.freeze({
        coolant_pump: V(4, -90, 34), spray_strip_coolant: V(4.5, -8, 20),
        pltcm_tcm_hagc: Object.assign(V(2.4, -90, 10), { at3: [55.5, -0.6, 1.7], floor: true }), pltcm_hpu_high: V(8, 80, 22), pltcm_hpu_low: V(8, 80, 22),
        pltcm_wpd: V(4.5, 24, 48), pltcm_tension_meters: V(4, 6, 34), pltcm_shape_rolls: V(4, -10, 34),
        cgl_atmosphere_gas: V(8, 110, 24),
        steel_coke_chamber: V(10, 24, 24), steel_hot_stove: V(15, -56, 22), steel_iron_runner: V(9, -38, 32),
        steel_oscillator: V(7, -30, 2), steel_secondary_cooling: V(9, 160, 20),
        hsm_finish_entry: V(8, 0, 24), hsm_hydraulic_unit: V(7.5, 10, 14), hsm_hpu_low: V(8, -100, 20),
        hsm_dc_gate: V(7, 16, 8), hsm_mandrel: V(6, -20, 30), hsm_wrapper: V(6, -40, 32), hsm_coil_car: CAR(9, 20, 46), hsm_r1: V(10, 62, 32)
    });

    /** 回る機器。映している間はカメラを完全に止める（回る部品を追うと、視点も一緒に回って酔う） */
    const FOCUS_SPIN = Object.freeze([
        'por', 'ltr', 'rtr', 'por_outboard',
        'pltcm_por1', 'pltcm_por2', 'pltcm_carousel_tr',
        'cgl_por1', 'cgl_por2', 'cgl_tr1', 'cgl_tr2',
        'hsm_mandrel'
    ]);

    const PLACE_VIEW_SEC = 4.5;      // 見学・学習で、最初に場所全体を見せる秒数
    const PLACE_EQ_SEC = 8;          // 機器1つを見せる秒数

    /** 工程のカット割り。cycle: 何周目か（0から）、gripper: ZRMの左リールがグリッパー方式か */
    function stepShots(line, type, cycle, gripper) {
        const own = function (o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); };
        if (!own(FOCUS_SHOTS, line) || !own(FOCUS_SHOTS[line], type)) return [];
        if (gripper === true && line === 'zrm' && own(GRIP_SHOTS, type)) return GRIP_SHOTS[type].slice();
        const n = Number.isInteger(cycle) && cycle > 0 ? cycle % 2 : 0;
        return FOCUS_SHOTS[line][type].map(function (s) { return Array.isArray(s.id) ? Object.assign({}, s, { id: s.id[n] }) : s; });
    }
    /** 見学・学習の1か所のカット割り。場所全体 → 見どころの機器を順に回る */
    function placeShots(s) {
        const list = [{ view: s.view, sec: PLACE_VIEW_SEC }];
        s.eq.forEach(function (id) { list.push(Object.assign({ id: id, sec: PLACE_EQ_SEC }, Object.prototype.hasOwnProperty.call(EQ_LOOK, id) ? EQ_LOOK[id] : null)); });
        return list;
    }

    global.ZRM.FOCUS_SHOTS = FOCUS_SHOTS;
    global.ZRM.FOCUS_EQ_LOOK = EQ_LOOK;
    global.ZRM.FOCUS_SPIN = FOCUS_SPIN;
    global.ZRM.focusShots = Object.freeze({ step: stepShots, place: placeShots });
})(window);
