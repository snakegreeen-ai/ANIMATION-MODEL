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
 *                stock: 熱延で、今圧延している板そのものを追う（機器の部品は探さない）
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
    /** スリーブの挿入：安全柵の外から、供給台車と、柵の中の巻取り軸をいっしょに見る */
    const SLEEVE = Object.assign(V(5.6, 34, 26), { at3: Object.freeze([80.75, 0.85, 1.9]) });
    /** 説明の付いたカット。name: 設備の名前、say: やさしい説明（画面の下に出す）。live: 説明を、今の動きの文章（cglExitCut.js）で出す */
    const G = function (at, id, view, name, say, more) { return C(at, id, Object.assign({}, view || {}, { name: name, say: say }, more || {})); };
    /** 溶接ループの押上げ：入側のロールを斜め前から見る。奥に溶接機と出側のロールも入る */
    const LOOP_LIFT = function (at, line) { return G(at, line + '_loop_lifter', Object.assign(V(6.4, -38, 16), { at3: Object.freeze(line === 'cgl' ? [-28.6, 1.42, 0] : [-28.2, 1.50, 0]) }), 'ループ押上げロール', '板の端が溶接機に着くと、溶接機の前と後ろのロールが、板を少しだけ持ち上げます。上向きに決まった板が、そのままふくらんで、たるみ（ループ）になります。引っ張る力がかからないので、きれいに溶接できます。', { fixed: true }); };
    /** 出側シャーと、操作側のサンプル検査台が、いっしょに収まる注目点 */
    const AT_CUT = Object.freeze([97.6, 3.5, 0.35]);
    /** めっきポットの中の、沈んでいるロールとエアナイフの間 */
    const POT = Object.freeze([35.3, 1.6, 0]);
    /** グリッパーへの差し込み：リールの端から見る。手前の先端支持は薄くする。side: 1=右リール、-1=左リール */
    const GRIP = function (side) {
        return { off: Object.freeze([-0.30 * side, 0.16, 3.30]), at3: Object.freeze([6.05 * side, 0.98, 0]), ghost: Object.freeze([side > 0 ? 'rtr_outboard' : 'ltr_outboard']) };
    };
    // PLTCM：2つの工程にまたがる場所のカット。同じ向きにしておくと、工程が替わっても視点が動かない
    const IN_LOOPER = function (at, more) { return G(at, 'pltcm_looper_entry', V(11, 4, 12), '入側ルーパー（地下）', '板を何段にも折り返してためる倉庫です。溶接の間に減った板を、速く送ってため直しています。', Object.assign({ fixed: true, floor: true }, more)); };
    const LEVELER = function (at, more) { return G(at, 'pltcm_tension_leveler', null, 'テンションレベラー', '強く引っ張りながら細いロールで曲げて、板を平らにします。表面のさびも割れて、酸が効きやすくなります。溶接点が通る間は、ロールを開いてよけます。', more); };
    const MID_LOOPER = function (at, more) { return G(at, 'pltcm_looper_mid', null, '中間ルーパー（地下）', 'この先のトリマーが止まっても酸洗を止めないように、ここに板をためます。', Object.assign({ fixed: true, floor: true }, more)); };
    const PRE_LOOPER = function (at, more) { return G(at, 'pltcm_looper_pre_tcm', null, '圧延前ルーパー（地下）', 'トリマーが止まっている間も、圧延機へ板を送り続けるための倉庫です。', Object.assign({ fixed: true, floor: true }, more)); };
    const IN_MILL = function (at, more) { return G(at, 'weld', Object.assign(V(9, 6, 14), { level: 1.7, xray: true }), '圧延機（TCM）', '5台の圧延機が、1枚の板を同時につぶして薄くします。溶接点を低速で通しながら、次の板の厚さへ設定を替えます。', more); };
    // CGL：溶接点の通過と走間カットの2つの工程にまたがるカット
    const INSPECT = function (at, more) { return G(at, 'weld', Object.assign(V(9, -16, 14), { level: 5.0 }), '検査台', '板を縦に立て、検査員が正面から表と裏を見て、きずやめっきのむらを探します。', more); };
    // 熱延の仕上圧延：主役は圧延機。ハウジングと歩廊を透かし（xray）、板は圧延機を通るだけに見える向きにする
    const HSM_VIEW = function (view, at3) { return Object.freeze(Object.assign(view, { at3: Object.freeze(at3), xray: true, fixed: true })); };
    const HSM_F1 = HSM_VIEW(V(7, -25, 12), [14, 1.6, 0]);
    const HSM_F4 = HSM_VIEW(V(7, -25, 12), [30.5, 1.6, 0]);
    const HSM_F7 = HSM_VIEW(V(7, 28, 12), [47, 1.7, 0]);
    const HSM_ROLLS = HSM_VIEW(V(5.6, -60, 12), [30.5, 1.7, 0]);
    const HSM_AGC = HSM_VIEW(V(6, -35, 6), [30.5, 3.0, 0.6]);
    const HSM_ALL = HSM_VIEW(V(14, -38, 16), [29, 1.7, 0]);
    // 粗圧延機：出側から、階段を避けて、板がロールから出てくる所を見る
    const HSM_R1 = Object.freeze(Object.assign(V(7, 104, 16), { at3: Object.freeze([-49.5, 1.4, 0]) }));
    // 抽出：主役は板。スラブを炉の中から粗圧延機の手前まで、同じ側から追い続ける
    const HSM_SLAB = Object.freeze(Object.assign(V(9, 36, 8), { stock: true }));
    const HSM_SLAB_RUN = Object.freeze(Object.assign(V(9, 36, 24), { stock: true, ghost: Object.freeze(['hsm_descaler1']) }));
    // 通板と圧延の2つの工程にまたがるカット
    const HSM_TRAIN = function (at, say) { return G(at, 'hsm_f4', HSM_ALL, '仕上圧延機 F1〜F7', say); };
    const steps = function (o) { Object.keys(o).forEach(function (k) { Object.freeze(o[k]); }); return Object.freeze(o); };

    const FOCUS_SHOTS = Object.freeze({
        zrm: steps({
            loading: [C(0, 'entry_coil_car', CAR(6, 32, 24)), C(0.70, 'por_outboard')],
            threading: [C(0, 'por_peeler'), C(0.232, 'por_bender'), C(0.36, 'pinch_roll'), C(0.50, 'mill_strip_guide', V(5, 0, 20)), C(0.58, 'rtr_thread_table'), C(0.66, 'rtr', GRIP(1)), C(0.86, 'rtr')],
            rolling: [C(0, 'mill_housing', Object.assign(V(6.2, 14, 12), { at3: [0, 1.6, 1.2], xray: true })), C(0.26, 'wr_rolls', V(2.6, 40, 8)), C(0.52, 'ltr'), C(0.76, 'rtr')],
            tail_transfer: [C(0, 'ltr'), C(0.36, 'ltr_sleeve_inserter'), C(0.66, 'left_belt_wrapper')],
            dividing: [C(0, 'right_shear'), C(0.40, 'ltr'), C(0.70, 'rtr_snubber')],
            unload_small: [C(0, 'left_coil_car', CAR(7, -20, 26)), C(0.34, 'ltr_stripper'), C(0.56, 'left_coil_car', CAR(7, -20, 32))],
            rewind: [C(0, 'ltr_sleeve_inserter'), C(0.32, 'left_belt_wrapper'), C(0.54, 'rtr'), C(0.76, 'ltr')],
            unload_left: [C(0, 'left_coil_car', CAR(8, -14, 30)), C(0.42, 'right_coil_car', CAR(7, 20, 32))],
            unloading: [C(0, 'right_coil_car', CAR(7, 20, 32))],
            roll_change: [C(0, 'roll_changer_carriage')]
        }),
        /*
         * PLTCM も CGL と同じく、入側から出側へ設備を順に進み、溶接点（赤い線）が着いた所を説明する。前へ戻らない
         * 入側 → 溶接機 → 入側ルーパー → レベラー → 酸洗 → 中間ルーパー → ノッチャー → トリマー → 圧延前ルーパー → 圧延機 → シャー → 巻取り → 搬出
         * 溶接点が無い間（steady_and_prep2）は、圧延機ではなく入側を見せる。隣り合う工程の境目は、周によって溶接点の位置が違うので、前の工程の最後と同じカットから始める
         */
        pltcm: steps({
            entry_wb_transfer_load1: [
                G(0, 'pltcm_skid_transfer', CAR(8, 20, 32), '横行台車', '次のコイルを、リールの正面まで運びます。'),
                G(0.16, 'pltcm_entry_cars', CAR(8, -10, 32), 'コイルカー', '手前のPHOTO CELLで一時停止し、コイルを上げて頂点で光をさえぎり、外径を測ります。中心をドラムの高さに合わせてから差し込みます。'),
                G(0.56, 'pltcm_band_cutter', null, 'バンドカッター', 'コイルをしばっている帯を切ります。切ると先端がはねるので、押さえてから切ります。'),
                G(0.72, 'pltcm_skid_transfer', CAR(8, 20, 32), '横行台車', '空いた台車へ、その次のコイルを送って待たせます。')],
            por_peeler_thread: [
                G(0, 'pltcm_por1', null, 'ペイオフリールの口出し', 'コイルの先端を、下から支えるテーブル（ピラー）に乗せ、右斜め上へ送ります。'),
                G(0.17, 'pltcm_entry_pc', null, 'PHOTO CELL', '光で板の先端を見つけ、切る位置で止める合図を出します。'),
                G(0.26, 'pltcm_shear1', V(6.5, 58, 16), '入側シャー', '形の悪い先端を、2回に分けて切り落とします。'),
                G(0.36, 'pltcm_entry_scrap', SCRAP, 'スクラップコンベヤ', '切れ端は、ガイドからベルトコンベヤへ落ち、バケットに集まります。'),
                LOOP_LIFT(0.50, 'pltcm'),
                G(0.61, 'pltcm_welder', null, '溶接機', '前の板の終わりと、次の板の始まりをレーザーでつなぎます。つないだ所が「溶接点」です。'),
                G(0.82, 'weld', Object.assign(V(8, 0, 20), { x: -25.4 }), '溶接点の出発', '赤い線が溶接点です。板が1本につながり、止めずに流し続けられるようになりました。')],
            steady_and_prep2: [
                G(0, 'pltcm_entry_wb', null, '入側コンベヤ', '順番を待つコイルを、1つずつ前へ送ります。空いた所へは、クレーンが次のコイルを置きます。'),
                G(0.25, ['pltcm_por1', 'pltcm_por2'], V(4.6, -34, 24), 'ペイオフリール', 'コイルをほどいて、板を送り出しています。もう1台のリールでは、次のコイルが出番を待っています。'),
                G(0.50, ['pltcm_proc1', 'pltcm_proc2'], null, 'プロセッサー', '巻きぐせの付いた板を、ロールの間で曲げ直して平らにします。'),
                G(0.75, 'pltcm_entry_pc', null, 'PHOTO CELL', '次のコイルの先端は、合流する所の手前で止まって待っています。今の板の終わりも、ここで見つけます。')],
            weld_with_looper: [
                G(0, ['pltcm_shear1', 'pltcm_shear2'], V(6.5, 10, 20), '入側シャー', '前のコイルの終わりを止めて、2回に分けて切り、形の悪い所を落とします。'),
                LOOP_LIFT(0.30, 'pltcm'),
                G(0.57, 'pltcm_welder', null, '溶接機', '前の板の終わりと、次の板の始まりをレーザーでつなぎます。つないだ所が「溶接点」です。'),
                G(0.60, 'weld', Object.assign(V(8, 0, 20), { x: -25.4 }), '溶接点の出発', '赤い線が溶接点です。ここから、溶接点といっしょに入側から順に見ていきます。')],
            looper_refill: [
                IN_LOOPER(0),
                LEVELER(0.01, { x: -12.5, y: 3 })],
            leveler_change: [
                LEVELER(0),
                G(0.01, 'weld', Object.assign(V(9, 6, 26), { x: -3.4, y: 3, level: 4.5 }), '酸洗・水洗', '温めた塩酸の槽を3つくぐらせ、熱延で付いた黒いさびを溶かします。最後に水で洗い、風で乾かします。'),
                MID_LOOPER(0.02, { x: 22.5 })],
            trimmer_width: [
                MID_LOOPER(0),
                G(0.01, 'pltcm_notcher', null, 'ノッチャー', '溶接点を止めて、板の両端を丸く切り欠きます。次の刃が、つなぎ目に引っ掛からないようにするためです。', { x: 27.5, y: 3 }),
                G(0.02, 'pltcm_trimmer', V(6, -20, 22), 'トリマー', '板の両端を丸い刃で切り落とし、注文の幅にそろえます。溶接点を止めて、次の板の幅へ刃を動かしています。', { x: 30.0, y: 3 }),
                PRE_LOOPER(0.03, { x: 34.6 })],
            tcm_decel: [
                PRE_LOOPER(0),
                G(0.01, 'pltcm_bridle6', Object.assign(V(7, 30, 14), { at3: Object.freeze([44.8, 1.7, 0]) }), '圧延機の入口', '検出器が溶接点を見つけると、圧延機が自動で速さを落として待ち構えます。', { x: 41.5, y: 1, fixed: true }),
                IN_MILL(0.02, { x: 47.0, y: 1 })],
            rotary_shear_carousel: [
                IN_MILL(0),
                G(0.01, 'pltcm_flying_shear', null, 'ロータリーシャー', '板を止めずに、同じ速さで回る刃で溶接点を切り、前のコイルと次のコイルを分けます。', { x: 66.0 }),
                G(0.02, 'pltcm_belt_wrapper', V(5.5, 60, 34), 'ベルトラッパー', '新しい先端をベルトで抱え込み、空いている軸へ巻き付けます。', { cut: 1.6 }),
                G(0.03, 'pltcm_exit_coil_car', CAR(9, 0, 32), '出側コイルカー', '巻き終わったコイルを受けて、軸から抜き出します。', { cut: 4.4 })],
            inspect_wb_exit_crane: [
                G(0, 'pltcm_carousel_tr', V(8, 60, 32), 'カローゼル', '台車が離れると円板が半回転し、巻いている軸と空いた軸を入れ替えます。だから、板を止めずに巻き続けられます。'),
                G(0.30, 'pltcm_sleeve_car', SLEEVE, 'スリーブの挿入', '空いた軸へ、薄い板のコイルを内側から支える筒（スリーブ）を差し込みます。台車で正面へ運び、後ろから押し込みます。', { fixed: true }),
                G(0.68, 'pltcm_exit_wb', null, '出側コンベヤ・検査台', 'できあがったコイルを1つずつ送ります。一部のコイルは、手前の検査台で板を広げて表と裏を調べます。'),
                G(0.84, 'pltcm_exit_crane', null, '出側クレーン', 'コイルをつり上げて運び出します。次は、焼鈍やめっきの設備へ進みます。')],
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
                G(0.16, 'cgl_entry_cars', CAR(8, -10, 32), 'コイルカー', '手前のPHOTO CELLで一時停止し、コイルを上げて頂点で光をさえぎり、外径を測ります。中心をドラムの高さに合わせてから差し込みます。'),
                G(0.56, 'cgl_band_cutter', null, 'バンドカッター', 'コイルをしばっている帯を切ります。切ると先端がはねるので、押さえてから切ります。'),
                G(0.72, 'cgl_entry_transfer', CAR(8, 20, 32), '横行台車', '空いた台車へ、その次のコイルを送って待たせます。')],
            thread_first: [
                G(0, 'cgl_por1', null, 'ペイオフリールの口出し', 'コイルの先端を、下のテーブル（ピラー）に乗せ、上のマグネットガイドで吸い付けて、たるませずに右斜め上へ送ります。'),
                G(0.17, 'cgl_entry_pc', null, 'PHOTO CELL', '光で板の先端を見つけ、切る位置で止める合図を出します。'),
                G(0.27, 'cgl_entry_shear', V(7, 58, 16), '入側シャー', '形の悪い先端を、2回に分けて切り落とします。'),
                G(0.37, 'cgl_entry_scrap', SCRAP, 'スクラップコンベヤ', '切れ端は、ガイドからベルトコンベヤへ落ち、バケットに集まります。'),
                LOOP_LIFT(0.51, 'cgl'),
                G(0.60, 'cgl_welder', null, '溶接機', '前の板の終わりと、次の板の始まりを重ねて溶接します。つないだ所が「溶接点」です。'),
                G(0.80, 'weld', Object.assign(V(9, -18, 16), { x: -26.7 }), '溶接点の出発', '赤い線が溶接点です。ここから、溶接点といっしょに入側から順に見ていきます。')],
            steady: [
                G(0, ['cgl_por1', 'cgl_por2'], V(4.6, -34, 24), 'ペイオフリール', 'コイルをほどいて、板を送り出しています。もう1台のリールでは、次のコイルが出番を待っています。'),
                G(0.34, 'cgl_entry_leveler', null, '入側レベラー', '巻きぐせの付いた板を、ロールの間で何度も曲げて平らにします。'),
                G(0.66, 'cgl_entry_looper', null, '入側ルーパー', '溶接の間は入側が止まります。その間も炉へ送れるように、ここに板をためておきます。')],
            weld: [
                G(0, 'cgl_entry_shear', V(5.2, 24, 14), '入側シャー', '前のコイルの終わりを止めて切り、形の悪い所を落とします。'),
                LOOP_LIFT(0.30, 'cgl'),
                G(0.52, 'cgl_welder', null, '溶接機', '前の板の終わりと、次の板の始まりを重ねて溶接します。つないだ所が「溶接点」です。'),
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
                G(0.08, 'weld', Object.assign(V(13, -12, 8), { x: 46.4, level: 5.2 }), '中間ルーパー', '次のSPMは、溶接点をゆっくり通します。その間もめっきを止めないように、差の板をここにためます。'),
                G(0.09, 'weld', Object.assign(V(7.5, -6, 15), { x: 54.3 }), 'SPM（調質圧延機）', '1 %ほどの軽い圧延で、表面のざらつきと平らさを整えます。溶接点が来ると自動で100 m/minまで減速し、ロールを開いて傷を防ぎます。'),
                G(0.10, 'weld', Object.assign(V(7.5, -4, 15), { x: 62.2 }), 'テンションレベラー', '強く引っ張りながら細いロールで曲げて、板の波や反りを取ります。'),
                G(0.11, 'weld', Object.assign(V(13, -16, 12), { x: 69.4, level: 4.6 }), 'ロールコーター・乾燥炉', '白いさびを防ぐ薄い膜をロールで塗り、上の炉で乾かします。'),
                G(0.12, 'weld', Object.assign(V(16, 10, 10), { x: 75.5, level: 5.4 }), '出側ルーパー', 'この先で板を切る間は、出側をゆっくり流します。その間も、めっきを止めないように板をためる所です。'),
                G(0.13, 'weld', Object.assign(V(7.5, -8, 24), { x: 80.3, level: 3.5 }), 'トリマー', '板の両端を丸い刃で切り落とし、注文の幅にそろえます。'),
                INSPECT(0.14, { x: 86.2 })],
            exit_change: [
                INSPECT(0),
                G(0.005, 'cgl_exit_shear', { off: Object.freeze([1.60, 3.40, -2.95]), at3: AT_CUT }, '出側シャー', '', { x: 90.6, fixed: true, live: true }),
                G(0.01, ['cgl_tr2', 'cgl_tr1'], null, 'TRへの巻付け', '新しい先端を、空いているテンションリール（TR）へ送ります。下の通板テーブルと上のマグネットガイドで支え、ベルトラッパーで押さえて巻き付けます。', { cut: 5.2 }),
                G(0.02, 'cgl_sample_table', Object.assign(V(3.0, -40, 30), { at3: Object.freeze([97.9, 3.7, 1.7]) }), 'サンプルの検査', 'サンプルカットした板にライトを当て、検査員がきず・めっきのむら・はがれを目で確かめています。', { cut: 9.6, fixed: true }),
                G(0.03, 'cgl_exit_cars', CAR(9, -20, 32), '出側コイルカー', '巻き終わったコイルを受けて、リールから抜き出します。', { cut: 14.6 })],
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
            push: [C(0, 'steel_hot_coke', Object.assign(V(8, -30, 16), { fixed: true })), C(0.50, 'steel_quench_car', V(10, 0, 12))],
            bf_charge: [C(0, 'steel_bf_shell'), C(0.52, 'steel_bf_top'), C(0.76, 'steel_bf_tuyere')],
            tap: [C(0, 'steel_tap_machine'), C(0.28, 'steel_iron_runner', V(7, -40, 34)), C(0.56, 'steel_torpedo'), C(0.76, 'steel_mud_gun')],
            hotmetal: [C(0, 'steel_torpedo'), C(0.44, 'steel_hotmetal_pit'), C(0.64, 'steel_desulf')],
            bof_charge: [C(0, 'steel_scrap_car'), C(0.34, 'steel_hotmetal_ladle')],
            blow: [C(0, 'steel_lance'), C(0.34, 'steel_bof')],
            bof_tap: [C(0, 'steel_bof'), C(0.40, 'steel_ladle'), C(0.62, 'steel_rh')],
            cast: [C(0, 'steel_tundish'), C(0.30, 'steel_mold', V(5, 60, 30)), C(0.52, 'steel_strand_guide', V(10, -20, 10))],
            slab: [C(0, 'steel_slab'), C(0.24, 'steel_torch'), C(0.62, 'steel_slab')]
        }),
        hsm: steps({
            charge: [C(0, 'hsm_slab_crane'), C(0.50, 'hsm_slab', V(10, -20, 46)), C(0.70, 'hsm_pusher', V(8, 80, 24))],
            extract: [
                G(0, 'hsm_strip', HSM_SLAB, 'スラブの抽出', '約1,200℃に熱した厚い板（スラブ）を、抽出機の腕ですくい上げて、炉の外のローラーへ降ろします。'),
                G(0.60, 'hsm_strip', HSM_SLAB_RUN, 'スラブと1次デスケーラー', 'スラブがローラーの上を進み、高圧の水をくぐります。表面の黒い酸化物（スケール）をはがしてから、粗圧延機へ向かいます。')],
            rough1: [C(0, 'hsm_r1', HSM_R1)],
            rough2: [C(0, 'hsm_r2', Object.assign(V(7, 78, 10), { at3: [-26, 1.4, 0.8] })), C(0.50, 'hsm_r2_roll'), C(0.76, 'hsm_strip', Object.assign(V(8, -76, 32), { stock: true }))],
            thread: [
                G(0, 'hsm_crop_shear', null, 'クロップシャー', '圧延機へ入れる前に、舌のように伸びた板の先端を、回る刃で切り落とします。'),
                G(0.24, 'hsm_descaler2', null, '2次デスケーラー', '圧延機のすぐ手前で、高圧の水を当て、表面の酸化物をはがします。'),
                G(0.40, 'hsm_f1', HSM_F1, '仕上圧延機 F1', '4段式の圧延機です。細いワークロール2本で板をつぶし、上下の太いバックアップロールが、たわまないように支えます。'),
                HSM_TRAIN(0.66, '同じ形の圧延機が7台並びます。F1から順に板をかみ、最後のF7まで届くと、7台が同時に圧延します。')
            ],
            coil: [
                HSM_TRAIN(0, '7台が同時に圧延しています。後ろの圧延機ほど板が薄く長くなるため、ロールを速く回します。'),
                G(0.10, 'hsm_finish_wr', HSM_ROLLS, 'ワークロールとバックアップロール（F4）', '板に触れるのは、細いワークロールだけです。水で冷やしながら使い、強い力は太いバックアップロールが受けます。'),
                G(0.25, 'hsm_finish_agc', HSM_AGC, '油圧圧下装置（F4）', '上の赤い油圧シリンダーが、軸受箱ごとロールを押し下げます。すき間を細かく直して、板の厚さをそろえます。'),
                G(0.40, 'hsm_f7', HSM_F7, '仕上圧延機 F7', '最後の1台です。ここのロールのすき間で、製品の厚さ（3 mm）が決まります。'),
                G(0.56, 'hsm_laminar', null, '水冷（ランアウトテーブル）', '圧延を終えた板へ水を掛け、狙いの温度まで冷やします。'),
                G(0.78, 'hsm_wrapper', V(6, -40, 32), '巻取機（地下）', '冷やした板を、床の下の軸へ巻き取ります。')
            ],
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
        cgl_zinc_pot: Object.assign(V(6, -4, 4), { at3: Object.freeze([35.3, 1.0, 0]), fixed: true, floor: true, ghost: Object.freeze(['cgl_zinc_pot', 'cgl_cooling_tower', 'cgl_mobile_cooler']) }),
        cgl_air_knife: Object.assign(V(5.4, -4, 10), { at3: Object.freeze([35.3, 2.0, 0]), fixed: true, floor: true, ghost: Object.freeze(['cgl_zinc_pot', 'cgl_cooling_tower', 'cgl_mobile_cooler']) }),
        steel_coke_chamber: V(10, 24, 24), steel_hot_stove: V(15, -56, 22), steel_iron_runner: V(9, -38, 32),
        steel_oscillator: V(7, -30, 2), steel_secondary_cooling: V(9, 160, 20),
        hsm_finish_entry: V(8, 0, 24), hsm_hydraulic_unit: V(7.5, 10, 14), hsm_hpu_low: V(8, -100, 20),
        hsm_dc_gate: V(7, 16, 8), hsm_mandrel: V(6, -20, 30), hsm_wrapper: V(6, -40, 32), hsm_coil_car: CAR(9, 20, 46), hsm_r1: HSM_R1,
        hsm_f1: HSM_F1, hsm_f4: HSM_F4, hsm_f7: HSM_F7, hsm_finish_wr: HSM_ROLLS, hsm_finish_bur: HSM_ROLLS, hsm_finish_agc: HSM_AGC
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
