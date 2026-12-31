/**
 * V20 学習モードの授業。ラインごとに、流れに沿って機器の用途・動作の注意点・理論式・制御を学ぶ
 * 機器の細かい説明は、各ラインの機器データの文章をそのまま出す（ここには書き写さない）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** more = { fx: [[式, 説明]], theory: 理論式のページ, control: [制御のページ], follow: 視点の追い方（tourData.js と同じ） } */
    const L = function (view, step, title, text, eq, care, more) {
        const m = more || {};
        return Object.freeze({ view: view, step: step, title: title, text: text, eq: Object.freeze(eq), care: Object.freeze(care), fx: Object.freeze(m.fx || []), theory: m.theory || null, control: Object.freeze(m.control || []), follow: m.follow || null });
    };

    const LESSONS = Object.freeze({
        zrm: Object.freeze([
            L('entry', 'loading', '1. コイルの装入', 'コイルカーは、手前のPHOTO CELLで一時停止します。コイルを上げ、頂点が光をさえぎった高さから外径を測って、中心をドラムの中心の高さに合わせてから差し込みます。続いて、軸の先端を軸受（先端支持）で支え、それからリールを油圧で太くして、内側からつかみます。', ['entry_skid_scale', 'entry_coil_car', 'por', 'por_outboard'],
                ['コイルの中心と軸の高さがずれたまま差し込むと、内側の板を傷付けます。', '先端支持を閉じる → ドラムを広げる → コイルカーを下げる、の順です。支える前に重さを掛けると、軸が曲がります。広げる前に下げると、コイルが落ちます。']),
            L('entry', 'threading', '2. 口出しと通板', 'スナバーでほどけるのを押さえながら、口出し装置が先端をはがします。曲げ直した先端を、ピンチロールとテーブルで反対側のリールまで送ります。先端はリールの上側の溝へ奥まで差し込み、グリッパーでつかみます。上へたわませて確かめてから、下巻きで巻き取ります。', ['por_snubber', 'por_peeler', 'por_bender', 'pinch_roll', 'mill_strip_guide'],
                ['押さえを外す前に帯を切ると、先端が跳ね上がります。', 'つかんだら板を少したわませ、リールを正寸（巻き取る向き）と逆寸（戻す向き）へ少しずつ回して、抜けや滑りが無いことを確かめてから巻き取ります。', '通板の間はロールを開けておきます。先端を自分の摩擦だけで引き込める圧下には、限りがあります。'],
                { fx: [['tan α ≤ μ', '先端が、摩擦だけでロールの間へ入る条件です。']], theory: 'rolling' }),
            L('mill_cluster', 'rolling', '3. 20本のロールの役目', 'ワークロール2本を、中間ロール10本とバックアップ軸受8組が支えます。細いロールは板と触れる長さが短く、同じ荷重でより薄くできます。', ['wr_rolls', 'imr1_rolls', 'imr2_rolls', 'bub_rolls', 'mill_housing'],
                ['ロールの組合せは、径の差を決めた範囲に収めます。差が大きいと、すべりや焼付きの原因になります。', 'ロールの間のすき間は狭く、手や道具を入れてはいけません。'],
                { fx: [['L_{d} = \\sqrt{R′·Δh}', 'ロールが細いほど、板と触れる長さが短くなります。'], ['P = w·L_{d}·k_{m}·Q_{p}', '触れる長さが短いほど、荷重も小さくなります。']], theory: 'rolling' }),
            L('front', 'rolling', '4. 圧下と板厚制御', '圧下装置がバックアップ軸受を押し込み、ロールのすき間を変えます。前後のX線板厚計の値を見て、板厚のずれを自動で直します。', ['screwdown_asu', 'left_xray', 'right_xray', 'servo_valve_stand', 'passline_adjust'],
                ['板厚計はロールから離れているため、測った値で直すと遅れが出ます。', 'X線板厚計は、動作中の表示がある時に囲いを開けません。'],
                { fx: [['h_{2} = S + \\frac{P}{M}', '荷重で圧延機が伸びる分だけ、すき間より板は厚くなります。']], theory: 'rolling', control: ['c_gauge'] }),
            L('both_reels', 'rolling', '5. 張力とリール', '前後のリールが板を強く引き、圧延の荷重を下げます。巻き取る側のモーターは板を引き、巻き出す側は発電しながらブレーキを掛けます。', ['ltr', 'rtr', 'ltr_drive', 'rtr_drive', 'left_deflector'],
                ['コイルが太るほど、同じ張力に大きなトルクが要ります。径の計算がずれると、張力もずれます。', '加速と減速の間は、重いコイルを回す分のトルクを足し引きします。', '張った板の横や延長線上に立ってはいけません。切れると激しく跳ねます。'],
                { fx: [['T = \\frac{i·η·T_{e} − J·α}{r}', 'モーターのトルクが、減速機とコイルの半径を通って張力になります。']], theory: 'motor', control: ['c_tension'] }),
            L('left_reel', 'rolling', '6. 形状制御と冷却', '形状計ロールで板の張りの分布を測り、バックアップ軸受の押し込みと中間ロールのシフトで平らに直します。圧延油はロールと板を冷やし、すべりも良くします。', ['left_shape_roll', 'imr_shift_mech', 'spray_strip_coolant', 'spray_wr_coolant', 'left_finish_wiper'],
                ['圧延油が板に残ると、巻いた時に層がすべったり、しみになったりします。ワイパーでしっかり取り除きます。', '油の霧は燃えます。排気が止まったまま圧延してはいけません。'],
                { fx: [['I = \\frac{ΔL}{L}×10^{5}', '伸びの差を表す I-unit です。']], control: ['c_shape', 'c_flow'] }),
            L('both_reels', 'tail_transfer', '7. 往復のしかた', '1回通すごとに止め、すき間と張力を設定し直して逆へ動かします。圧延するほど板は硬くなるため、後のパスほど1回に薄くできる量が減ります。', ['left_belt_wrapper', 'ltr_sleeve_inserter', 'pinion_stand', 'spindles', 'main_motor'],
                ['板の端の数 mは張力が掛からず、厚さが外れます。製品に入れないように切り離します。', '止める時は、張力を残したまま順に速度を下げます。急に緩めると板がたるみます。'],
                { fx: [['h_{1}·v_{1} = h_{2}·v_{2}', '薄くなった分だけ、出側の板は速くなります。']], theory: 'rolling' }),
            L('roll_change', null, '8. ロール組替', '傷んだり、すり減ったりしたロールを台車で引き抜き、磨いたロールを入れます。', ['roll_changer_carriage', 'roll_rack', 'mill_front_door', 'roll_change_rails'],
                ['始める前に、油圧を抜き、駆動が動かないことを確かめます。', '入れた後は、すき間の0点を合わせ直します。忘れると板厚がすべて外れます。'])
        ]),
        pltcm: Object.freeze([
            L('entry', 'por_peeler_thread', '1. 入側の準備と口出し', '2台のリールを交互に使います。口出しした先端を平らに直し、形の悪い部分をギロチンシャーで2回に分けて切り落とします。切れ端はベルトコンベヤでスクラップバケットへ運びます。', ['pltcm_por1', 'pltcm_proc1', 'pltcm_shear1', 'pltcm_entry_scrap', 'pltcm_por_brake', 'pltcm_entry_cars'],
                ['先端と尾端は、厚さや形が外れています。切る量が足りないと、溶接の不良や板切れにつながります。', 'リールは止まって見えても、張力を保つために力が掛かっています。']),
            L('weld_looper', 'weld_with_looper', '2. 溶接とルーパー', '入側を止めて溶接する間、ルーパーが台車を動かして板を送り出します。溶接の後は入側を速く回して、ためた量を戻します。', ['pltcm_welder', 'pltcm_weld_treatment', 'pltcm_looper_entry', 'pltcm_looper_winch', 'pltcm_cpc_units'],
                ['溶接に使える時間は、ルーパーにためた長さで決まります。', '前後の板の厚さや材質が違いすぎると、溶接できても圧延で切れます。', 'レーザーの囲いは、動作中に開けません。'],
                { fx: [['t = \\frac{L}{v}', 'ためた板の長さ L を、酸洗の速さ v で割った時間だけ、入側を止められます。']], control: ['c_tension'] }),
            L('leveler', 'leveler_change', '3. ブライドルとテンションレベラー', '前後のブライドルが張力の差を作り、その高い張力の下で細いロールが板を曲げて伸ばします。平らになり、スケールにもひびが入ります。', ['pltcm_bridle2', 'pltcm_tension_leveler', 'pltcm_bridle3'],
                ['ブライドルは摩擦で張力を作ります。油や水で滑ると、張力が急に抜けます。', '溶接点は、ロールを開いてよけます。'],
                { fx: [['\\frac{T_{1}}{T_{2}} ≤ e^{μ·n·θ}', '巻き付ける本数と角度で、付けられる張力の差が決まります。']], theory: 'tension', control: ['c_tension'] }),
            L('pickling_trim', null, '4. 酸洗', '温めた塩酸でスケールを溶かします。濃さと温度と、浸かっている時間で落ち方が決まります。後の水洗いで酸を残さず流し、すぐに乾かします。', ['pltcm_pickling', 'pltcm_acid_circulation', 'pltcm_rinse_dryer', 'pltcm_fume_scrubber', 'pltcm_pickling_cover'],
                ['止まったまま長く浸けると、鋼まで溶けて表面が荒れます。', '酸は皮膚と目を傷めます。シャワーと洗眼器の場所を、先に確かめます。'],
                { fx: [['t = \\frac{L}{v}', '槽の長さ L を速さ v で割った時間だけ、酸に浸かります。']], control: ['c_flow', 'c_heat'] }),
            L('trimmer', 'trimmer_width', '5. ノッチャーとトリマー', '溶接部の端を丸く切り欠いてから、丸い刃で両端を切りそろえます。上下の刃の重なりとすき間を、板厚に合わせて変えます。', ['pltcm_notcher', 'pltcm_trimmer', 'pltcm_scrap_conveyor'],
                ['刃のすき間が合わないと、端にばりやひびができ、圧延の時に板が切れるもとになります。', '切りくずは鋭く、走っています。素手で取り除いてはいけません。']),
            L('tcm_entry', 'steady_and_prep2', '6. 圧延：荷重とマスフロー', '5台の圧延機が、1枚の板を同時につぶします。各スタンドの出口で「板厚 × 速さ」が同じになるように、速さを配分します。', ['pltcm_tcm', 'pltcm_tcm_drives', 'pltcm_tcm_gearbox', 'pltcm_tcm_chocks', 'pltcm_tcm_cobble_guard'],
                ['1台の速さを変えると、前後の張力がすべて変わります。上流や下流のスタンドも、合わせて動かします。', '板が切れると、後ろから来る板が折り重なります。すぐに止め、圧力を抜いてから片付けます。'],
                { fx: [['h_{1}·v_{1} = h_{2}·v_{2}', 'どのスタンドでも、板厚と速さを掛けた値は同じです。'], ['P = w·L_{d}·k_{m}·Q_{p}·(1 − \\frac{0.7σ_{b} + 0.3σ_{f}}{k_{m}})', '張力を掛けると、荷重が下がります。']], theory: 'rolling', control: ['c_tension'] }),
            L('tcm_wedge', 'steady_and_prep2', '7. 圧延：板厚制御', '油圧圧下のシリンダーが、数百トンの荷重を掛けたままμm単位で動きます。板厚計・荷重計・速さの値を組み合わせて直します。', ['pltcm_tcm_hagc', 'pltcm_thickness_gauges', 'pltcm_hpu_high', 'pltcm_tcm_wedge'],
                ['油の汚れは、サーボ弁の詰まりや動きの遅れにつながります。油の清浄度を守ります。', 'ロールを替えた後は、すき間の0点とパスラインを合わせ直します。'],
                { fx: [['Δh = \\frac{Q}{M + Q}·ΔH', '制御しなければ、入側の板厚のずれがこの割合で出側へ残ります。']], theory: 'rolling', control: ['c_gauge'] }),
            L('delivery_car', 'steady_and_prep2', '8. 圧延：形状制御とクーラント', '最後のスタンドを出た所で、形状計が板の張りの分布を測ります。ベンディング・中間ロールのシフト・クーラントを使い分けて直します。', ['pltcm_shape_rolls', 'pltcm_tcm_bending', 'pltcm_tcm_coolant_header', 'pltcm_tcm_coolant_sys', 'pltcm_tcm_filter'],
                ['クーラントのノズルが詰まると、そこだけロールが太り、板に細かい伸びが出ます。', '濃さや温度が外れると、すべりやしみの原因になります。'],
                { fx: [['λ = \\frac{2}{π}·\\sqrt{\\frac{ΔL}{L}}', '伸びの差から、波の急峻度を求めます。']], control: ['c_shape', 'c_flow'] }),
            L('tcm_6hi', 'tcm_decel', '9. 走りながらの設定替え', '溶接点が各スタンドへ来た瞬間に、次の板の板厚・すき間・速さへ順に切り替えます。その間は速度を落とします。', ['pltcm_wpd', 'pltcm_tension_meters', 'pltcm_tcm_interstand', 'pltcm_pulpit'],
                ['溶接点の位置がずれると、切替の時刻もずれ、板厚の外れや板切れが起きます。', '溶接点は弱く硬い所です。張力の急な変化を避けます。'],
                { fx: [['σ ≈ E·\\frac{v_{2} − v_{1}}{v_{1}}', 'わずかな速さのずれが、大きな張力の変化になります。']], theory: 'tension', control: ['c_tension'], follow: 'step' }),
            L('delivery_car', 'rotary_shear_carousel', '10. 切断と巻替え', '走る板と同じ速さで刃を回して切り、カローゼルのもう一方の軸へ巻き替えます。', ['pltcm_shear_pinch', 'pltcm_flying_shear', 'pltcm_carousel_tr', 'pltcm_sleeve_car', 'pltcm_carousel_doors', 'pltcm_exit_coil_car'],
                ['空いた軸へは、次を巻く前にスリーブ（筒）を差し込みます。筒が、薄い板のコイルを内側から支え、つぶれるのを防ぎます。', '刃の速さが板より遅いと、板が詰まります。', 'カローゼルの回る範囲は、安全ドアの中です。止まっていても入ってはいけません。'],
                { fx: [['G_{r} = T·r', '巻き始めは径が小さく、太るにつれて大きなトルクが要ります。']], theory: 'motor', control: ['c_tension'] })
        ]),
        cgl: Object.freeze([
            L('welder', 'weld', '1. 入側と溶接', '冷延で硬くなったコイルをほどき、前の板と溶接します。溶接中は、入側ルーパーの板で炉へ送り続けます。', ['cgl_por1', 'cgl_entry_shear', 'cgl_entry_scrap', 'cgl_welder', 'cgl_entry_looper'],
                ['炉の中で板が止まると、熱くなりすぎて切れます。ルーパーの残りを必ず見ながら溶接します。', '溶接の良し悪しは、炉へ入る前に確かめます。炉の中で切れると、復旧に長い時間がかかります。'],
                { fx: [['t = \\frac{L}{v}', 'ためた長さ L と炉の中の速さ v から、入側を止められる時間が決まります。']], control: ['c_tension'] }),
            L('cleaning', 'steady', '2. 洗浄', 'アルカリの液・ブラシ・電解の順で、圧延油と細かい鉄粉を落とします。電解では、板の表面から出る泡が汚れを持ち上げます。', ['cgl_alkali_dip', 'cgl_brush', 'cgl_electrolytic', 'cgl_rinse', 'cgl_alkali_circulation'],
                ['汚れが残ると、めっきが付かない所（不めっき）ができます。', '電解では水素が出ます。排気を止めてはいけません。', '液の温度・濃さ・流量のどれが外れても、落ち方が変わります。'], { control: ['c_flow', 'c_heat'] }),
            L('furnace', 'steady', '3. 焼鈍炉', '水素と窒素のガスの中で板を加熱し、硬くなった組織を作り直します。加熱・均熱・冷却の温度と時間で、板の軟らかさと強さが決まります。', ['cgl_preheat', 'cgl_radiant', 'cgl_soaking', 'cgl_jet_cooling', 'cgl_atmosphere_gas', 'cgl_combustion'],
                ['炉の中は薄い板が高温で走っています。張力は低く保ち、伸びや破断を防ぎます。', '空気が入ると水素が爆発するおそれがあり、板もさびます。炉の圧力を、外より少し高く保ちます。', '板厚が変わる時は、炉の温度を前もって変え始めます。'],
                { fx: [['T_{s} = T_{F} − (T_{F} − T_{in})·e^{−a/(v·h)}', '厚い板、速い板ほど温まりにくくなります。']], control: ['c_heat', 'c_tension', 'c_flow'] }),
            L('pot', 'steady', '4. 亜鉛ポット', '溶けた亜鉛の中でシンクロールが板の向きを上へ変えます。板の温度と亜鉛の温度をそろえ、少し加えたアルミで付き方を整えます。', ['cgl_snout', 'cgl_zinc_pot', 'cgl_pot_power', 'cgl_ingot_charger', 'cgl_dross_robot'],
                ['温度や成分が動くと、不純物のかたまり（ドロス）ができ、板に付いて傷になります。', 'ぬれた亜鉛の塊や道具を入れると、水蒸気が爆発して溶けた亜鉛が飛び散ります。'], { follow: 'eq', control: ['c_heat'] }),
            L('pot', 'steady', '5. エアナイフと付着量制御', '板の両側から気体を薄く吹き付け、余分な亜鉛を落とします。圧力・ノズルの距離・板の速さで付着量が決まります。', ['cgl_air_knife', 'cgl_coating_gauge', 'cgl_pulpit_process'],
                ['付着量計は離れた所にあり、結果が分かるまで数十秒かかります。速さを変える時は、圧力も同時に変えます。', '板の反りや揺れで、表と裏、中央と端の付着量に差が出ます。'],
                { fx: [['W ≈ K·D·\\sqrt{\\frac{v}{P}}', '付着量の目安の式です。係数は設備ごとの実績から決めます。']], follow: 'eq', control: ['c_coating'] }),
            L('tower', 'steady', '6. 合金化と冷却', 'GAでは、めっきの直後に約500 ℃へ加熱し、鉄を亜鉛の膜へ広げます。その後、固まるまで塔の上へ送りながら冷やします。', ['cgl_ga_furnace', 'cgl_mobile_cooler', 'cgl_after_cooler', 'cgl_top_roll', 'cgl_quench'],
                ['合金化が足りないと表面にむらが出て、進みすぎると加工の時に粉のようにはがれます。', '固まる前にロールへ触れると、跡が付きます。'], { control: ['c_heat', 'c_flow'] }),
            L('finishing', 'steady', '7. 調質圧延とレベラー', '1 %ほどの伸びを与えて、曲げた時のしわを防ぎ、表面のざらつきを写します。伸び率は、前後のロールの速さの差から求めます。溶接点が来るとSPMだけを自動で減速し、中間ルーパーで差を吸収します。製品によっては、SPMやレベラーを使いません。', ['cgl_mid_looper', 'cgl_spm', 'cgl_elongation_meter', 'cgl_spm_balance', 'cgl_tension_leveler', 'cgl_bridle5'],
                ['ロールに付いた亜鉛の粉は、同じ間隔のくぼみ傷になります。ロールの表面をこまめに調べます。', '溶接点ではロールを開くか荷重を下げます。'],
                { fx: [['e = \\frac{v_{2} − v_{1}}{v_{1}}×100', '前後の板の速さから求める、伸び率（%）です。']], theory: 'tension', control: ['c_tension', 'c_shape'] }),
            L('coater', 'steady', '8. 後処理の塗布', 'ロールで薄い膜を塗り、乾燥炉で固めます。膜の厚さは、ロールの押付けと回る速さで決まります。', ['cgl_roll_coater', 'cgl_coater_oven', 'cgl_exit_looper'],
                ['溶接点ではロールを逃がします。当たるとゴムのロールが切れます。', '処理液は皮膚に触れさせません。'], { control: ['c_heat'] }),
            L('reels', 'exit_change', '9. 検査と巻取り', '表面を調べ、溶接点の所で3種類のカットをしてから、2台のリールへ交互に巻きます。分割カットは製品の切離し、オフゲージカットは外れた部分の切捨て、サンプルカットは検査用の板の切出しです。その間、板は出側ルーパーにためます。', ['cgl_trimmer', 'cgl_inspection', 'cgl_exit_shear', 'cgl_sample_table', 'cgl_tr1', 'cgl_magnet_tr', 'cgl_belt_wrapper', 'cgl_tr_snubber'],
                ['薄い板は、支えの無い所でたるみます。上のマグネットガイドで吸い上げ、下の通板テーブルで支えて、リールまで送ります。', '出側ルーパーがいっぱいになる前に、巻替えを終えます。', '巻く張力が弱いと層がずれ、強すぎると内側がつぶれます。'],
                { fx: [['L_{c} = \\frac{π·(D^{2} − d^{2})}{4·h}', 'コイルの外径から、巻いた長さを求めます。']], theory: 'tension', control: ['c_tension'] })
        ]),
        steel: Object.freeze([
            L('coke', 'coking', '1. コークス炉', '石炭を細長い部屋に入れ、両側の壁から約1,100 ℃で十数時間以上蒸し焼きにします。出てくるガスは、ほかの工場の燃料に使います。', ['steel_charging_car', 'steel_coke_battery', 'steel_coke_chamber', 'steel_coke_gas_main', 'steel_coke_door'],
                ['コークス炉のガスは、一酸化炭素と水素を含みます。漏れると中毒と爆発の危険があります。', '炉は冷やすと、れんがが割れます。止めずに使い続けます。'], { control: ['c_heat'] }),
            L('coke_push', 'push', '2. 押出しと消火', '焼き上がったコークスを押出機が押し、ガイド車を通して消火電車で受けます。', ['steel_pusher', 'steel_guide_car', 'steel_quench_car', 'steel_quench_tower'],
                ['押出機・ガイド車・消火電車の位置がそろってから押します。ずれると、赤熱したコークスがこぼれます。', '押す力が急に上がったら、中で詰まっているしるしです。無理に押しません。']),
            L('bf', 'bf_charge', '3. 高炉', '上から入れた鉱石とコークスが数時間かけて下り、下から昇る熱いガスが鉱石の酸素を奪います。溶けた鉄とスラグは底にたまります。', ['steel_bf_top', 'steel_bf_burden', 'steel_bf_tuyere', 'steel_hot_stove', 'steel_blower', 'steel_bf_hearth'],
                ['鉱石とコークスの層の作り方で、ガスの通り道が変わります。偏ると炉の調子が崩れます。', '炉体の冷却水が漏れて溶けた鉄に触れると、爆発します。流量と温度をいつも見張ります。'],
                { fx: [['Fe_{2}O_{3} + 3CO → 2Fe + 3CO_{2}', '一酸化炭素が、鉄鉱石の酸素を奪う反応です。']], control: ['c_flow', 'c_heat'] }),
            L('casthouse', 'tap', '4. 出銑', '出銑機で穴を開け、溶けた鉄を流し出します。終わったら、閉塞機が粘土のような材料で穴をふさぎます。', ['steel_tap_machine', 'steel_mud_gun', 'steel_iron_runner', 'steel_torpedo', 'steel_casthouse_fume'],
                ['樋がぬれていると、溶けた鉄が爆発的に飛び散ります。流す前に、必ず乾いていることを確かめます。', '出銑中は、樋をまたいだり、近くを横切ったりしてはいけません。']),
            L('bof', 'blow', '5. 溶銑の処理と転炉', '脱硫した溶銑とスクラップを転炉へ入れ、上から酸素を吹きます。炭素が燃える熱で温度が上がるので、スクラップの量で終わりの温度を合わせます。', ['steel_desulf', 'steel_scrap_car', 'steel_bof', 'steel_lance', 'steel_bof_hood', 'steel_gas_recovery'],
                ['ぬれたスクラップを入れてはいけません。溶銑と触れて爆発します。', '終わりの炭素と温度が両方とも目標に入る所で、酸素を止めます。'],
                { fx: [['2C + O_{2} → 2CO', '酸素が、鉄の中の炭素を燃やす反応です。']], control: ['c_heat', 'c_flow'] }),
            L('secondary', 'bof_tap', '6. 二次精錬', '取鍋で合金を加えて成分を整え、真空脱ガスで水素や窒素を抜きます。', ['steel_ladle', 'steel_alloy_hopper', 'steel_rh', 'steel_ladle_heater'],
                ['処理の間にも温度は下がります。鋳造に要る温度から逆算して進めます。', '真空の圧力は、大気圧との差ではなく、真空を0とする値で見ます。「単位の変換」の「ガス圧・真空」も参考にしてください。'], { control: ['c_heat'] }),
            L('caster', 'cast', '7. 連続鋳造', '水で冷やした鋳型で外側の殻を作り、下のロール帯で水を掛けながら中まで固めます。鋳型を細かく上下に動かし、焼付きを防ぎます。', ['steel_turret', 'steel_tundish', 'steel_mold', 'steel_oscillator', 'steel_strand_guide', 'steel_secondary_cooling'],
                ['殻が破れると、溶けた鋼が流れ出ます（ブレークアウト）。鋳型の温度と冷却水を見張ります。', '鋳型の湯面の高さを一定に保ちます。揺れると、表面に傷やかすが入ります。'],
                { fx: [['s = k·\\sqrt{t}', '固まった殻の厚さ s は、時間 t の平方根に比例して増えます。k は冷え方で決まる係数です。']], control: ['c_flow', 'c_heat'] }),
            L('cutting', 'slab', '8. 切断とスラブ', '鋳片と一緒に動きながら、ガスの炎で切ります。番号を付けて置場で冷ますか、熱いまま熱延へ送ります。', ['steel_torch', 'steel_marker', 'steel_transfer_car', 'steel_slab_yard'],
                ['黒く見えるスラブも、数百℃あることがあります。', '燃料と酸素の配管では、漏れと逆火に注意します。'])
        ]),
        hsm: Object.freeze([
            L('furnace', 'rough1', '1. 加熱炉', '移動梁がスラブを少しずつ送りながら、約1,200 ℃まで中心まで温めます。後のスラブの圧延の速さに合わせて、炉の温度を決めます。', ['hsm_furnace', 'hsm_walking_beam', 'hsm_burner', 'hsm_recuperator', 'hsm_furnace_door'],
                ['温めすぎるとスケールが増え、燃料もむだになります。足りないと、荷重が上がって圧延できません。', '燃料と空気の割合が崩れると、一酸化炭素が出たり、炉の中で爆発したりします。'], { control: ['c_heat', 'c_flow'] }),
            L('r1', 'extract', '2. 抽出とデスケーリング', '炉から出たスラブに高圧の水を当て、スケールをはがします。', ['hsm_extractor', 'hsm_descaler1', 'hsm_descale_pump', 'hsm_furnace_table'],
                ['水が足りないと、スケールがロールで押し込まれて傷になります。', '高圧の水は、人の体を傷付ける力があります。運転中に近づいてはいけません。'], { control: ['c_flow'] }),
            L('roughing', 'rough1', '3. 粗圧延', '往復させながら、250 mmほどのスラブを数十 mmの粗バーにします。縦のロール（エッジャー）で幅も整えます。', ['hsm_e1', 'hsm_r1', 'hsm_r1_drive', 'hsm_r_screwdown', 'hsm_side_guide'],
                ['1回に薄くする量を増やしすぎると、かみ込めずにすべります。', '時間をかけすぎると温度が下がり、仕上圧延の荷重が上がります。'],
                { fx: [['tan α ≤ μ　　α ≈ \\sqrt{\\frac{Δh}{R}}', '太いロールほど、大きな圧下でもかみ込めます。']], theory: 'rolling' }),
            L('crop', 'thread', '4. 先端の切断と保温', '先端と尾端の形の悪い部分を切り、仕上圧延の前にもう一度スケールを落とします。保熱カバーで、尾端が冷えるのを防ぎます。', ['hsm_heat_cover', 'hsm_crop_shear', 'hsm_descaler2', 'hsm_finish_entry'],
                ['切る量が少ないと、仕上圧延機で引っ掛かります。多いと、製品になる量が減ります。', '板が待つ間に温度が下がります。先端と尾端の温度の差に注意します。'], { control: ['c_heat'] }),
            L('finishing', 'coil', '5. 仕上圧延と板厚制御', '7台で同時に圧延します。熱い板は軟らかく、温度で硬さが変わります。温度の低い所は硬く、厚くなりやすいので、油圧圧下が直します。', ['hsm_f1', 'hsm_f4', 'hsm_f7', 'hsm_finish_agc', 'hsm_gauge', 'hsm_finish_drive'],
                ['先端が通る間は、板厚計の値がまだ使えません。計算で決めたすき間で通します。', '速さを上げると温度は下がりにくくなります。板厚と温度を一緒に考えます。'],
                { fx: [['h_{1}·v_{1} = h_{2}·v_{2}', '薄くなるほど速くなり、F7の出口では F1 の何倍もの速さになります。'], ['Q_{p} = 0.8 + (0.45·r + 0.04)·\\sqrt{\\frac{R′}{h_{1}} − 0.5}', '熱い板の荷重を求める時の、摩擦の影響です。']], theory: 'rolling', control: ['c_gauge'], follow: 'eq' }),
            L('looper', 'coil', '6. ルーパーと張力', 'スタンドの間でルーパーが板を持ち上げ、角度で板のたまりを測ります。たまりが増えれば前のスタンドを遅く、減れば速くします。', ['hsm_looper', 'hsm_finish_guide', 'hsm_finish_shift', 'hsm_roll_cooling'],
                ['熱い板は軟らかいため、引きすぎると幅が縮みます。張力は、冷間よりずっと小さく保ちます。', 'ルーパーが急に上がると、板が跳ねて重なります。'], { theory: 'tension', control: ['c_tension', 'c_shape'] }),
            L('cooling', 'coil', '7. 水冷と巻取り温度', '仕上圧延を出た板へ水を掛け、巻き取る温度を合わせます。板の温度・厚さ・速さから、開ける弁の数を計算します。', ['hsm_laminar', 'hsm_head_tank', 'hsm_runout_table', 'hsm_gauge'],
                ['巻取り温度が外れると、同じ成分でも強さが変わります。', '板の上に水が残ると、そこだけ冷えすぎます。横から水を吹いて流します。'],
                { fx: [['q = C_{v}·x·\\sqrt{Δp}', '弁の開度と圧力から、流量が決まります。']], control: ['c_heat', 'c_flow'] }),
            L('coiler', 'coil', '8. 巻取機', 'ピンチロールが板を下へ曲げ、ラッパーロールが芯へ巻き付けます。巻き付いたら芯を広げて張力を掛けます。', ['hsm_pinch_roll', 'hsm_dc_gate', 'hsm_mandrel', 'hsm_wrapper', 'hsm_dc_drive', 'hsm_coil_car'],
                ['巻き始めは、芯とロールを板より少し速く回し、たるませないようにします。', '巻取機は床下にあります。開口部からの墜落と、熱いコイルに注意します。'],
                { fx: [['G_{r} = T·r', 'コイルが太るほど、大きなトルクが要ります。']], theory: 'motor', control: ['c_tension'] })
        ])
    });

    // 通し見学：主要設備だけを、ものの流れの順に回る。stops は TOURS の番号（0から）
    const COURSE = Object.freeze([
        { line: 'steel', say: '始まりは、鉄鉱石と石炭です。', stops: [1, 3, 6, 8] },
        { line: 'hsm', say: 'できたスラブを、熱いうちに薄く延ばします。', stops: [1, 2, 4, 6, 7] },
        { line: 'pltcm', say: '熱延コイルのさびを落とし、常温でさらに薄くします。', stops: [2, 5, 7, 8] },
        { line: 'cgl', say: '冷延コイルを軟らかくし、亜鉛をめっきします。', stops: [4, 5, 6, 9] },
        { line: 'zrm', say: '最後は、ステンレスの道です。熱延コイルを焼鈍・酸洗した後（このソフトには無い工程です）、20段圧延機で薄くします。', stops: [3, 4, 5] }
    ].map(function (c) { return Object.freeze({ line: c.line, say: c.say, stops: Object.freeze(c.stops) }); }));

    global.ZRM.LESSONS = LESSONS;
    global.ZRM.COURSE = COURSE;
})(window);
