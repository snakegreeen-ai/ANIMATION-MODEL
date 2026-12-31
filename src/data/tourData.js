/**
 * V20 全体の地図と、見学モードの説明（ラインごと）
 * TOUR の1か所：view = 視点キー / step = その場面の工程の種類（省くと工程は変えない） / eq = 見どころの機器ID
 * follow = 視点の追い方。'step'：工程のカット割り（focusData.js）/ 'eq'：見どころの機器を順に回る / 省くと、その工程の担当場所なら 'step'
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PLANT_MAP = Object.freeze({
        lead: '鉄は、いくつもの工場を順に通って薄い板になります。このソフトでは、5つのラインを3Dで見られます。初めての方は、1番の「製銑・製鋼」の見学から順に見るのがおすすめです。',
        note: '見やすくするため、ラインの長さと運転の時間は実物より短くしています。機械の動きや数値も、説明用の代表例です。',
        stages: Object.freeze([
            { line: 'steel', no: '1', name: '製銑・製鋼', from: '鉄鉱石・石炭', to: 'スラブ（厚い鋼の板）', text: '鉄鉱石を高炉で溶かして鉄にし、転炉で余分な炭素を抜いて鋼にします。最後に、連続鋳造で厚い板に固めます。', temp: '約1,500 ℃' },
            { line: 'hsm', no: '2', name: '熱延（熱間圧延）', from: 'スラブ', to: '熱延コイル', text: 'スラブを赤くなるまで加熱し、軟らかいうちに何台もの圧延機で薄く延ばして、コイルに巻きます。', temp: '約1,200 ℃' },
            { line: 'pltcm', no: '3A', name: 'PLTCM（酸洗・冷間圧延）', from: '熱延コイル', to: '冷延コイル', text: '表面の黒いさびを酸で落とし、常温のまま5台の圧延機で続けて薄くします。自動車や家電の板が主な製品です。', temp: '常温' },
            { line: 'zrm', no: '3B', name: 'ZRM（20段圧延機）', from: '熱延コイル（焼鈍・酸洗済み）', to: '薄いステンレスコイル', text: '硬いステンレスを、細いロールで何度も往復させて薄くします。1台で少しずつ延ばすのが特徴です。', temp: '常温' },
            { line: 'cgl', no: '4', name: 'CGL（溶融亜鉛めっき）', from: '冷延コイル', to: 'めっきコイル', text: '圧延で硬くなった板を炉で軟らかくし、溶けた亜鉛にくぐらせて、さびにくい板にします。', temp: '亜鉛 約460 ℃' }
        ]),
        uses: '製品の行き先：自動車の車体、家電、建物の屋根や壁、台所用品など'
    });

    const T = function (view, step, title, text, eq, follow) { return Object.freeze({ view: view, step: step, title: title, text: text, eq: Object.freeze(eq || []), follow: follow || null }); };

    const TOURS = Object.freeze({
        steel: Object.freeze([
            T('overview', null, '鉄をつくるライン', '鉄鉱石から鋼のスラブを作るまでの流れです。手前左のコークス炉から、高炉、転炉、右の連続鋳造へと進みます。', []),
            T('coke', 'coking', 'コークス炉：石炭を蒸し焼きにする', '石炭を空気に触れさせずに蒸し焼きにして、固くてすき間の多い「コークス」にします。コークスは、高炉で燃料になり、鉄鉱石から酸素を奪う役もします。', ['steel_coke_battery', 'steel_charging_car']),
            T('coke_push', 'push', 'コークスを押し出して冷やす', '赤く焼けたコークスを炉から押し出し、消火塔で一気に冷やします。', ['steel_hot_coke', 'steel_quench_car', 'steel_quench_tower']),
            T('bf', 'bf_charge', '高炉：鉄鉱石を鉄にする', '上から鉄鉱石とコークスを交互に入れ、下から熱風を吹き込みます。鉱石の酸素が取れて溶け、底に鉄がたまります。', ['steel_bf_shell', 'steel_bf_top', 'steel_bf_tuyere']),
            T('casthouse', 'tap', '出銑：溶けた鉄を取り出す', '炉の底に穴を開け、約1,500 ℃の溶けた鉄（溶銑）を流し出します。軽いスラグ（かす）は途中で分けます。', ['steel_tap_machine', 'steel_iron_runner', 'steel_torpedo']),
            T('hotmetal', 'hotmetal', '予備処理：不純物を減らす', '鋼をもろくする硫黄を、転炉へ入れる前に取り除きます。', ['steel_desulf', 'steel_hotmetal_ladle']),
            T('bof', 'blow', '転炉：鉄を鋼にする', '上から酸素を吹き付け、鉄の中の炭素を燃やして減らします。炭素が減ると、もろい「鉄」が、粘り強い「鋼」に変わります。', ['steel_bof', 'steel_lance']),
            T('secondary', 'bof_tap', '出鋼・精錬：成分を仕上げる', '鋼を取鍋へ移し、合金を足します。さらに真空にして、鋼の中のガスを抜きます。', ['steel_ladle', 'steel_rh']),
            T('caster', 'cast', '連続鋳造：鋼を固める', '溶けた鋼を、底の抜けた鋳型へ流し込みます。水で冷やして外側から固めながら、下へ連続して引き出します。', ['steel_tundish', 'steel_mold', 'steel_strand_guide']),
            T('cutting', 'slab', 'スラブに切って次の工場へ', '固まった鋼を決まった長さに切ると、スラブの完成です。次は熱延で薄く延ばします。', ['steel_torch', 'steel_slab'])
        ]),
        hsm: Object.freeze([
            T('overview', null, '熱いうちに延ばすライン', '厚さ約25 cmのスラブを加熱し、数 mmの帯まで一気に延ばします。左の加熱炉から、右奥の巻取機へ進みます。', []),
            T('furnace', 'rough1', '加熱炉：約1,200 ℃まで温める', '鋼は熱いと軟らかくなり、小さな力で延ばせます。炉の中では、スラブを少しずつ持ち上げて前へ送ります。', ['hsm_furnace', 'hsm_walking_beam']),
            T('r1', 'rough1', '粗圧延機：大まかに薄くする', 'まず高圧の水で表面の酸化物（スケール）を吹き飛ばし、行ったり来たりさせながら厚みを落とします。', ['hsm_r1', 'hsm_descaler1', 'hsm_e1']),
            T('crop', 'thread', 'クロップシャー：先端を切りそろえる', '延ばした板の先端は舌のような形になります。次の圧延機で引っ掛からないように切り落とします。', ['hsm_crop_shear', 'hsm_descaler2']),
            T('finishing', 'coil', '仕上圧延機：7台で同時に薄くする', '7台が並び、1枚の板を同時に圧延します。薄くなるほど板は長くなるため、後ろの圧延機ほど速く回ります。「学ぶ」の理論式で、この関係（体積一定）を確かめられます。', ['hsm_f1', 'hsm_finish_wr', 'hsm_finish_agc', 'hsm_f7'], 'eq'),
            T('looper', 'coil', 'ルーパー：板のたるみと張りを整える', '圧延機と圧延機の間で、板を下から軽く押し上げます。速さのわずかなずれを吸収し、板が切れたりたるんだりするのを防ぎます。', ['hsm_looper']),
            T('cooling', 'coil', '水冷：強さを作り込む', '上下から水を掛けて狙いの温度まで冷やします。冷やし方で、鋼の強さやしなやかさが変わります。', ['hsm_laminar', 'hsm_runout_table'], 'eq'),
            T('coiler', 'coil', '巻取機：コイルに巻く', '床の下の巻取機で、熱い帯をコイルに巻きます。', ['hsm_mandrel', 'hsm_wrapper']),
            T('exit', 'deliver', '搬出：冷まして次の工場へ', '帯で縛って番号を付け、冷まします。次はPLTCMやZRMで、さらに薄くします。', ['hsm_binder', 'hsm_hot_coil'])
        ]),
        pltcm: Object.freeze([
            T('overview', null, '酸で洗い、続けて薄くするライン', 'PLTCMは「酸洗」と「冷間圧延」をつないだラインです。前後のコイルを溶接して1本につなぎ、止めずに流し続けます。', []),
            T('entry', 'por_peeler_thread', '入側：コイルをほどく', '2台のリール（POR）を交互に使います。片方をほどいている間に、もう片方へ次のコイルを準備します。', ['pltcm_por1', 'pltcm_por2']),
            T('weld_looper', 'weld_with_looper', '溶接機：コイルをつなぐ', '前のコイルの終わりと次のコイルの始まりをレーザーで溶接します。この間、入側の板は止まっています。', ['pltcm_welder', 'pltcm_looper_entry']),
            T('entry_looper', 'weld_with_looper', 'ルーパー：板をためる倉庫', '入側が止まっても酸洗を止めないために、ためておいた板を送り出します。溶接が終わると、入側を速く動かしてため直します。', ['pltcm_looper_entry', 'pltcm_looper_winch']),
            T('leveler', 'leveler_change', 'テンションレベラー：平らにして、さびを割る', '引っ張りながら細いロールで交互に曲げ、板を平らにします。表面のさびにもひびが入り、酸が効きやすくなります。', ['pltcm_tension_leveler']),
            T('pickling_trim', null, '酸洗：黒いさびを落とす', '温めた塩酸の槽をくぐらせ、熱延で付いた酸化物（スケール）を溶かします。残っていると、圧延で板に傷が付きます。', ['pltcm_pickling', 'pltcm_rinse_dryer']),
            T('trimmer', 'trimmer_width', 'トリマー：幅をそろえる', '丸い刃で板の両端を切り落とし、注文の幅にします。幅を変える時は、溶接点をここで止めて刃を動かします。', ['pltcm_trimmer', 'pltcm_notcher']),
            T('tcm_6hi', 'steady_and_prep2', '圧延機：5台で続けて薄くする', '常温のまま、大きな力と張力で薄くします。1台は6本のロールの組で、中央の細い2本が板に触れ、残りはたわみを防ぐために支えます。', ['pltcm_tcm', 'pltcm_tcm_hagc', 'pltcm_tcm_bending'], 'eq'),
            T('delivery_car', 'rotary_shear_carousel', 'シャーとカローゼル：走りながら切って巻き替える', '板を止めずに切り、180°回る巻取機で次のコイルへ切り替えます。', ['pltcm_flying_shear', 'pltcm_carousel_tr']),
            T('delivery_car', 'inspect_wb_exit_crane', '検査と搬出', '一部のコイルは広げて表面を調べます。圧延で硬くなった板は、次に焼鈍やめっき（CGL）へ進みます。', ['pltcm_inspection_table', 'pltcm_exit_coil_car'])
        ]),
        zrm: Object.freeze([
            T('overview', null, '硬い板を往復で薄くするライン', '中央の圧延機の左右にリールがあり、板を右へ左へと往復させて少しずつ薄くします。', []),
            T('entry', 'loading', '入側：コイルを載せる', 'コイルカーがコイルを運び、リール（POR）へ差し込みます。リールは中から広がって、コイルをつかみます。', ['entry_coil_car', 'por']),
            T('entry', 'threading', '口出しと通板', '巻かれた板の先端をはがし、テーブルで支えながら圧延機の向こう側のリールまで通します。', ['por_peeler', 'por_bender', 'pinch_roll']),
            T('mill_cluster', 'rolling', '20本のロール', '硬い板は、細いロールの方が小さな力で薄くできます。ただし細いロールは曲がりやすいため、残りの18本で支えます。', ['wr_rolls', 'imr1_rolls', 'bub_rolls'], 'eq'),
            T('front', 'rolling', '圧延：張力を掛けながらつぶす', '前後のリールで板を強く引きながら圧延します。引くほど、つぶす力が小さくて済みます。「学ぶ」の理論式で確かめられます。', ['mill_housing', 'screwdown_asu', 'ltr', 'rtr']),
            T('left_reel', 'tail_transfer', '向きを変えて、もう一度', '1回通すごとに向きを変えます。5回なら、3.0 mmの板が0.4 mmになります。', ['ltr', 'left_belt_wrapper']),
            T('pulpit_view', 'rolling', '運転室：形と厚さを見張る', '板厚計と形状計の値を見ながら、板厚と平らさを調整します。', ['operator_pulpit', 'left_xray', 'left_shape_roll']),
            T('roll_change', null, 'ロール組替', '板に触れるロールは傷んだりすり減ったりするため、台車で新しいロールと入れ替え、外したロールは磨き直します。', ['roll_changer_carriage', 'wr_rolls']),
            T('both_exits', 'unload_left', '払出し', '巻き終えたコイルを外して重さを量り、次の工程へ送ります。', ['left_coil_car', 'right_coil_car'])
        ]),
        cgl: Object.freeze([
            T('overview', null, '亜鉛をまとわせるライン', '冷延で硬くなった板を軟らかくし、亜鉛の膜を付けます。左の入側から、右の巻取りまで板は1本につながっています。', []),
            T('welder', 'weld', '溶接：コイルをつなぐ', '前後のコイルをつなぎ、炉とめっきを止めずに流し続けます。', ['cgl_welder', 'cgl_por1']),
            T('entry_looper', 'refill', '入側ルーパー：板をためる', '縦に並んだロールの間隔を広げたり縮めたりして、板をためたり送り出したりします。', ['cgl_entry_looper']),
            T('cleaning', 'steady', '洗浄：油を落とす', '圧延の油が残っていると、めっきがはがれます。アルカリの液とブラシで洗います。', ['cgl_alkali_dip', 'cgl_electrolytic']),
            T('furnace', 'steady', '焼鈍炉：板を軟らかくする', '約800 ℃まで加熱して、硬くなった板を曲げやすい板に戻します。さびないように、水素と窒素の中で加熱します。', ['cgl_radiant', 'cgl_soaking', 'cgl_atmosphere_gas']),
            T('pot', 'steady', '亜鉛ポットとエアナイフ', '約460 ℃で溶けた亜鉛に板をくぐらせ、引き上げた所で気体を吹き付けて余分を落とします。めっきの厚さはここで決まります。', ['cgl_zinc_pot', 'cgl_air_knife', 'cgl_snout'], 'eq'),
            T('tower', 'steady', '合金化炉と冷却塔', 'GAという製品では、もう一度加熱して亜鉛と鉄を混ざり合わせます。塗装しやすく、溶接しやすい板になります。', ['cgl_ga_furnace', 'cgl_cooling_tower']),
            T('finishing', 'steady', '調質圧延：表面と形を整える', 'ごく軽く（1 %ほど）圧延し、表面のざらつきと平らさを整えます。溶接した所が通る間はゆっくり送り、差の板は手前の中間ルーパーにためます。', ['cgl_mid_looper', 'cgl_spm', 'cgl_tension_leveler']),
            T('coater', 'steady', 'コーター：薄い保護膜を塗る', '白さびを防ぐ処理液を薄く塗り、乾かします。', ['cgl_roll_coater', 'cgl_coater_oven']),
            T('reels', 'exit_change', '検査・巻取り', '表面を調べて切り分け、2台のリールへ交互に巻きます。これで、さびにくい鋼板の完成です。', ['cgl_inspection', 'cgl_tr1', 'cgl_tr2'])
        ])
    });
    // 次に見るとよいライン（ものの流れの順）
    const NEXT_LINE = Object.freeze({ steel: 'hsm', hsm: 'pltcm', pltcm: 'cgl', zrm: null, cgl: null });

    global.ZRM.PLANT_MAP = PLANT_MAP;
    global.ZRM.TOURS = TOURS;
    global.ZRM.TOUR_NEXT = NEXT_LINE;
})(window);
