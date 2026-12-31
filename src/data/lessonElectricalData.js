/**
 * V30 電気学習コース（5ライン）：電気メーカーが主に受け持つ機器だけを、信号と電力の流れに沿って学ぶ
 * 考え方はどのラインも同じなので、文章を共用し、ラインごとの機器と一言（LINES）を足す
 * 視点は、機器データと電気室の案内バーの視点を使う。ここに座標は書かない（運転室だけは lineLayout.js の位置から決める）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const freeze = Object.freeze;

    const FX = freeze({
        power3: ['I = \\frac{P}{\\sqrt{3}·V·cosφ}', '同じ電力なら、電圧 V が高いほど電流 I が小さくなり、電線の損失が減ります。大きな電力を高い電圧で受ける理由です。'],
        speed: ['n ≈ \\frac{120·f}{p}', 'モーターの回転数 n は、周波数 f と極の数 p で決まります。ドライブ装置は、周波数と電圧を変えて速さを変えます。'],
        accel: ['T_{e} = T_{L} + J·\\frac{dω}{dt}', '速さを変える時は、負荷のトルク T_L に、慣性 J を加速する分が上乗せされます。'],
        iq: ['i_{q} = \\frac{T_{e}}{K_{t}}', '磁束が一定なら、トルク電流 i_q はトルクに比例します。電流を見れば、機械に掛かる力が分かります。'],
        cool: ['Q = c·m·ΔT', '流す水の量 m と、水の温度上昇 ΔT から、運び出す熱 Q が分かります。'],
        push: ['F = p·A', '圧力 p に、シリンダーの面積 A を掛けると、押す力になります。'],
        pulse: ['v = π·D·\\frac{N}{P_{r}·t}', '1回転で P_r 回の信号を出すエンコーダなら、時間 t の間に数えた N 回から、直径 D のロールの速さ v が分かります。'],
        loop: ['I = 4 + 16·\\frac{x}{x_{max}}', '計測器の値 x は、4〜20 mA の電流で送ります。0 の時も 4 mA を流すので、電線が切れた（0 mA）ことに気付けます。']
    });

    /** ラインごとの機器と一言。pulpit は通信箱のある運転室、side は運転室の背中の向き（+1: +Z 側） */
    const LINES = freeze({
        zrm: {
            layout: Z.ZRM_LAYOUT, pulpit: [2.0, 3.6, 9.5], side: 1, main: 'zrm_er',
            rooms: ['operator_pulpit'], roomText: '運転員は、2階の運転室から圧延機と左右のリールを見下ろして操作します。圧延の操作は、すべてこの運転室で行い、現場には操作用の画面を置きません。',
            driveText: '往復して圧延するため、主電動機と左右のリールは、回る向きと働きを毎回入れ替えます。引っ張られる側のリールは発電機になり、作った電気を直流の母線で引っ張る側へ分けます。',
            motors: ['main_motor', 'ltr_drive', 'rtr_drive', 'por_drive', 'main_motor_ventilation', 'reel_brake_encoder', 'zrm_motor_lube'],
            motorText: '主電動機は、圧延機のモーター側（駆動側）に並びます。左右のテンションリールの電動機は、板の張力を決める大事な機械です。',
            valves: ['servo_valve_stand', 'aux_valve_stand', 'screwdown_asu', 'zrm_hpu_low', 'zrm_air_unit'],
            valveText: '高圧のサーボ弁台は圧下に、低圧の電磁弁台はコイルカーや扉などに使います。どちらも地下にあります。',
            sensors: ['zrm_position_sensors', 'line_sensors', 'zrm_por_photo', 'left_xray', 'left_shape_roll'],
            sensorText: '圧延機の左右に、板厚計と形状計が1組ずつあります。往復のたびに、入側と出側の役目が入れ替わるためです。',
            panels: ['zrm_pendant', 'zrm_por_panel', 'zrm_estop', 'zrm_signal_lamp', 'zrm_rio'], panelText: 'ミルの正面にはアーム式の操作盤、ペイオフリールの近くにはタッチパネル付きの自立操作盤があり、通板やコイルの装入を、動きを見ながら操作する時に使います。ほかに、非常停止ボタンと、運転の状態を知らせる信号灯があります。', control: ['c_gauge', 'c_shape', 'c_tension']
        },
        pltcm: {
            layout: Z.PLTCM_LAYOUT, pulpit: Z.PLTCM_LAYOUT.PULPIT, side: 1, main: 'pltcm_er2',
            rooms: ['pltcm_pulpit', 'pltcm_pulpit_entry', 'pltcm_pulpit_trim'], roomText: '長いラインなので、入側・トリマー・圧延機の3か所に運転室があります。それぞれが受持ちの範囲を見張り、電話と画面で連絡を取り合います。',
            driveText: '5台の圧延機は、板でつながったまま回ります。1台の速さがずれると、板が切れたり、たるんだりします。このため、5台のドライブ装置は同じ速さの指令を受けて、そろって動きます。',
            motors: ['pltcm_tcm_drives', 'pltcm_tcm_gearbox', 'pltcm_tcm_motor_cooling', 'pltcm_motor_lube', 'pltcm_looper_winch'],
            motorText: '1STDから5STDまで、後ろの圧延機ほど板が速く流れるので、モーターも速く回します。張力リール（TR）の電動機も大形です。',
            valves: ['pltcm_hpu_high', 'pltcm_tcm_hagc', 'pltcm_hpu_low', 'pltcm_tcm_air'],
            valveText: '圧下やベンディングに使う高圧側と、クランプや扉に使う低圧側を、ポンプから分けています。',
            sensors: ['pltcm_entry_pc', 'pltcm_por_photo', 'pltcm_wpd', 'pltcm_cpc_units', 'pltcm_thickness_gauges', 'pltcm_tension_meters', 'pltcm_shape_rolls', 'pltcm_tcm_sensors'],
            sensorText: '入側の光電センサーは板の先端と尾端を、WPDは溶接点を見つけます。圧延機の前後には、板厚計・張力計・形状計が並びます。',
            panels: ['pltcm_local_panel', 'pltcm_rio'], panelText: '溶接機のそば、トリマーのそば、出側のシャーのそばに置いています。', control: ['c_gauge', 'c_tension', 'c_shape']
        },
        cgl: {
            layout: Z.CGL_LAYOUT, pulpit: Z.CGL_LAYOUT.PULPITS.process, side: 1, main: 'cgl_er2',
            rooms: ['cgl_pulpit_process', 'cgl_pulpit_entry', 'cgl_pulpit_exit'], roomText: '入側・中央（めっき）・出側の3か所に運転室があります。炉とめっきは止められないので、中央の運転室が、ライン全体の速さと温度を見張ります。',
            driveText: 'たくさんの小形モーターを、板の速さに合わせてそろえて回します。炉の中のロールは1本ずつインバータで動かし、熱で直径が変わった分も直します。',
            motors: ['cgl_spm_drive', 'cgl_por1', 'cgl_tr1', 'cgl_pot_power'],
            motorText: '最も大きいのは調質圧延機とリールの電動機です。ほかに、亜鉛の槽を温める誘導加熱の電源もあります。',
            valves: ['cgl_hpu_high', 'cgl_hydraulic_unit', 'cgl_spm_balance'],
            valveText: '調質圧延機の圧下には高圧の油、レベラーやルーパーなどには低圧の油を使います。',
            sensors: ['cgl_entry_pc', 'cgl_por_photo', 'cgl_wpd', 'cgl_cpc', 'cgl_coating_gauge', 'cgl_elongation_meter', 'cgl_spm_sensors'],
            sensorText: 'めっきの厚さは、付着量計で板に触れずに測ります。溶接点を見つけるWPDは、溶接点が通る時に機械を逃がすために使います。',
            panels: ['cgl_local_panel', 'cgl_rio'], panelText: '溶接機のそば、めっき槽のそば、出側に置いています。', control: ['c_coating', 'c_heat', 'c_tension']
        },
        steel: {
            layout: Z.STEEL_LAYOUT, pulpit: Z.STEEL_LAYOUT.PULPITS.cc, side: -1, main: 'steel_er2',
            rooms: ['steel_pulpit_cc', 'steel_pulpit_bof'], roomText: '転炉と連続鋳造に、それぞれ運転室があります。溶けた鉄の飛び散りと熱を避け、離れた所から画面とカメラで見張ります。',
            driveText: '転炉を傾ける電動機や、鋳片を引き抜くロールの電動機を動かします。転炉の途中で電気が切れても、炉が危ない向きへ回らないように、ブレーキと非常用の電源を備えます。',
            motors: ['steel_bof_tilt', 'steel_blower', 'steel_skip_bridge', 'steel_strand_guide', 'steel_gas_recovery'],
            motorText: '転炉の傾動、高炉のスキップの巻上げ、送風機など、止まると危ない機械が多いラインです。',
            valves: ['steel_hydraulic_unit', 'steel_oscillator', 'steel_mud_gun', 'steel_tap_machine'],
            valveText: '溶けた鉄の近くでは、油が漏れると火災になるため、燃えにくい作動油を使います。出銑口の開け閉めにも、油圧や空気の力を使います。',
            sensors: ['steel_stockhouse', 'steel_mold', 'steel_lance', 'steel_er2_inst1', 'steel_er2_inst2'],
            sensorText: '原料の重さ、溶けた鉄の温度、鋳型の湯面の高さなどを測ります。高温で近づけないため、触れずに測る計測器が中心です。',
            panels: ['steel_local_panel', 'steel_rio'], panelText: '取鍋の台車のそばと、連続鋳造機のそばに置いています。', control: ['c_heat', 'c_flow']
        },
        hsm: {
            layout: Z.HSM_LAYOUT, pulpit: Z.HSM_LAYOUT.PULPITS.finish, side: 1, main: 'hsm_er2',
            rooms: ['hsm_pulpit_finish', 'hsm_pulpit_rough'], roomText: '粗圧延と仕上圧延に、それぞれ運転室があります。板は短い時間で通り過ぎるので、設定は計算機が出し、人は外れを見張ります。',
            driveText: '粗圧延は回る向きを何度も変え、仕上圧延は7台の速さをそろえます。板をかみ込む瞬間に、負荷が急に増えるので、速さが落ちないようにトルク電流をすばやく増やします。',
            motors: ['hsm_r1_drive', 'hsm_r2_drive', 'hsm_finish_drive', 'hsm_dc_drive', 'hsm_lube_unit'],
            motorText: '粗圧延機と仕上圧延機の主電動機は、どちらも数千kW級の大形です（代表的な大きさ）。巻取機の電動機は張力も受け持ちます。',
            valves: ['hsm_hydraulic_unit', 'hsm_finish_agc', 'hsm_hpu_low', 'hsm_looper'],
            valveText: '高圧側は圧下とロールシフトに、低圧側はルーパーやサイドガイドに使います。',
            sensors: ['hsm_gauge', 'hsm_mill_sensors', 'hsm_looper', 'hsm_er2_inst1'],
            sensorText: '赤く熱い板が出す光を見て、先端の位置と温度を測ります。ルーパーの角度からは、板のたるみが分かります。',
            panels: ['hsm_local_panel', 'hsm_rough_gallery', 'hsm_rio'], panelText: '粗圧延機2台のそばと、クロップシャーのそばに置いています。', control: ['c_gauge', 'c_tension', 'c_heat']
        }
    });

    const LISTS = { zrm: Z.EQUIPMENT_MAP, pltcm: Z.PLTCM_EQUIPMENT_MAP, cgl: Z.CGL_EQUIPMENT_MAP, steel: Z.STEEL_EQUIPMENT_MAP, hsm: Z.HSM_EQUIPMENT_MAP };
    /** 電気室の案内バーの視点 */
    const elecView = function (bd, key) { return Z.ELEC_BUILDING_DATA[bd].views.find(function (v) { return v.key === key; }); };
    /** 機器データの視点。地下の機器なら、床も透かす */
    const equipView = function (line, id) { const e = LISTS[line][id]; return freeze({ pos: e.cameraPos, target: e.cameraTarget, floor: e.floorContext === 'basement', elec: e.floorContext === 'electrical' }); };

    function courseOf(line) {
        const c = LINES[line];
        const er = function (k) { return c.main + '_' + k; };
        const p = Array.isArray(c.pulpit) ? { x: c.pulpit[0], y: c.pulpit[1], z: c.pulpit[2] } : c.pulpit;
        const roomView = freeze({ pos: freeze([p.x + 3.6, p.y + 3.9, p.z + 5.2 * c.side]), target: freeze([p.x, p.y + 1.0, p.z - 0.6 * c.side]), room: true });
        const S = function (title, text, view, eq, care, o) {
            const m = o || {};
            return { view: view, step: null, title: title, text: text, eq: freeze(eq), care: freeze(care), fx: freeze(m.fx || []), theory: m.theory || null, control: freeze(m.control || []), follow: 'eq', system: Boolean(m.system) };
        };
        const list = [
            S('電気設備の全体と、4つの段', '電気の仕事は、大きく2つに分かれます。機械を動かす「力（電力）」と、動かし方を決める「信号（制御）」です。信号の側は、製造管理（LEVEL 3）、プロセスコンピュータ（LEVEL 2）、PLCとHMI（LEVEL 1）、ドライブ装置や電磁弁（LEVEL 0）の4つの段でできています。まず、電気室棟の全体を見ます。地下がケーブル室、1階が電力、2階が制御です。',
                elecView(c.main, 'all'), [er('building'), er('srv1'), er('plc_cpu1'), er('drv_inv1'), er('hhv_in1')],
                ['電気室には、許可された人だけが入ります。扉を開けたままにすると、ほこりと湿気で機器が傷みます。', '盤の中には、電源を切っても電気の残る部品があります。検電してから触れます。'], { system: true }),
            S('運転室：操作デスクとHMI', c.roomText + '画面（HMI）には、機械の状態・設定値・警報が出ます。デスクのボタンは、画面が使えない時でも確実に働かせたい操作（始動・停止・速さ・非常停止）に使います。', roomView, c.rooms,
                ['非常停止は、迷ったら押します。押した後は、原因を確かめるまで戻しません。', '警報が一度にたくさん出た時は、最初に出た警報から調べます。後の警報は、そのあおりのことが多いためです。'], { system: true }),
            S('光ケーブルと、光変換器・HUB', '運転室の画面は、離れた電気室のPLCと、光ケーブルでつながっています。電気室側の光変換器が電気の信号を光に直し、運転室側の光変換器が光を電気に戻します。そこからHUBで、各画面へ分けます。大きなモーターのノイズや、2つの部屋の間の電位差の影響を受けないことが、光を使う理由です。', equipView(line, line + '_room_net'),
                [line + '_room_net', line + '_fiber', er('net1'), er('cable_com')],
                ['光ケーブルを小さく曲げたり、踏んだりしません。中のガラスが傷むと、信号が弱くなります。', '通信中の光コネクターの先を、のぞき込んではいけません。目に見えない光が出ていることがあります。', '通信が切れると、画面の値が古いまま止まることがあります。時刻や通信の表示も確かめます。'], { system: true }),
            S('電気室2階：PLC・プロコン・計装', 'PLC室のCPU盤が、センサーの状態を見て、機械への指令を決めます。入出力盤（PIO）は、その信号の出入り口です。プロコン室の計算機は、1本ごとの設定値を計算してPLCへ渡します。特殊計装室には、板厚計などの計測器の盤が集まります。停電しても、無停電電源装置（UPS）が制御の電気を保ちます。', elecView(c.main, 'plc'),
                [er('plc_cpu1'), er('plc_hs1'), er('plc_io1'), er('safety1'), er('srv1'), er('inst1'), er('ups1'), er('hmi_plc')],
                ['運転中にプログラムを書き換えたり、信号を強制的に入れたりすると、機械が思わぬ動きをします。手順と許可が必要です。', '安全の信号は、ふつうの制御と別の盤で受けます。インターロックを外したまま運転しません。'], { fx: [FX.loop], control: c.control, system: true }),
            S('電気室1階：受配電と変圧', '工場へ届いた22 kVの電気を、変圧器で3.3 kVや440 Vに下げて配ります。大きなポンプやファンは3.3 kV、小さなモーターはMCC（低圧の電動機盤）から動かします。保護継電器は、漏電やショートを見つけると、その回路だけを切り離します。', elecView(c.main, 'hv'),
                [er('hhv_in1'), er('prot1'), er('tr1'), er('hv_st1'), er('hv_sc1'), er('lv_in1'), er('mcc1')],
                ['高圧の充電部は、触れなくても、近づくだけで感電します。決めた距離より内側へ入りません。', '点検の前に、遮断器を切って引き出し、鍵と札を掛けます。検電し、接地してから作業します。'], { fx: [FX.power3] }),
            S('ドライブ装置と純水冷却', '交流をいったん直流に直し（コンバータ）、好きな周波数の交流に作り直して（インバータ）、モーターの速さとトルクを変えます。' + c.driveText + '大きな電流を流す半導体は熱くなるため、容量の大きいドライブは水で冷やします。電気の通る部品のそばを流すので、不純物を取り除いて電気を通しにくくした純水を使います。', elecView(c.main, 'drive'),
                [er('drv_ctl1'), er('drv_conv1'), er('drv_cap1'), er('drv_inv1'), er('drv_wcu1'), er('vvvf1')],
                ['直流平滑のコンデンサには、電源を切った後も電気が残ります。放電の時間を待ち、検電してから触れます。', '純水の導電率が上がると、水を通して電気が漏れます。イオン交換樹脂で取り除き、上限を超えたら止めます。', '水が止まると、半導体は数秒で熱くなります。流量が下がれば、すぐにドライブを止めます。'], { fx: [FX.speed, FX.cool], theory: 'accel', system: true }),
            S('ケーブル室：電圧ごとに分ける', '盤と機械をつなぐケーブルは、地下と中間階のケーブル室に集まります。22 kV・3.3 kV・低圧・信号・通信を、別の段に分けて置きます。電力のケーブルから出るノイズが、弱い信号に入るのを防ぐためです。1本ずつに行き先の札を付け、壁を通る穴は、火が広がらないように燃えない材料でふさぎます。', elecView(c.main, 'b1'),
                [er('cable_hhv'), er('cable_hv'), er('cable_lv'), er('cable_elv'), er('cable_com')],
                ['信号線のシールドは、決めた側で接地します。接地の仕方を間違えると、かえってノイズが入ります。', '使わなくなったケーブルを残すと、燃える物が増え、熱もこもります。取り除いた記録を残します。', '地下は水や酸素不足の危険があります。換気を確かめ、1人では入りません。']),
            S('モーターと軸受の給油', c.motorText + '速さを変える時は、負荷を回す力のほかに、重い回転体を加速する力が要ります。ドライブ装置は、その分のトルク電流を先に計算して流します。軸の回る速さは、エンコーダで測って制御へ返します。', equipView(line, c.motors[0]), c.motors,
                ['点検の前に、電源を切って鍵を掛け、軸が動かないことを確かめます。張力の残った板が、モーターを回すことがあります。', '軸受の温度と振動、巻線の温度を見張ります。いつもと違う音やにおいも、大事な知らせです。', '冷やす風や油が止まると、短い時間で焼けます。ファンとポンプの異常でも、モーターを止めます。'], { fx: [FX.accel, FX.iq], theory: 'accel', control: c.control.filter(function (k) { return k === 'c_tension'; }) }),
            S('バルブスタンドと油圧', '電磁弁は、電気の入り切りで油の通り道を切り替え、シリンダーを動かしたり止めたりします。サーボ弁は、電流の大きさに合わせて油の量を細かく変え、位置や力をぴたりと合わせます。弁を1か所に集めた台が、バルブスタンドです。' + c.valveText, equipView(line, c.valves[0]), c.valves,
                ['ポンプを止めても、配管と蓄圧器には圧力が残ります。圧力を抜いたことを圧力計で確かめてから、配管を外します。', 'サーボ弁は、油の中の細かいごみで詰まります。油の清浄度を定期的に調べます。', '電磁弁を手で押すと、機械が急に動きます。まわりに人がいないことを確かめ、許可を得てから行います。'], { fx: [FX.push], system: true }),
            S('センサーと計測器', c.sensorText + '近づいたことを知る近接スイッチ、光をさえぎったことを知る光電センサー、回転を数えるエンコーダなど、目的に合わせて使い分けます。ON／OFFの信号はリモートI/O盤へ、細かな値は計装盤へ送ります。', equipView(line, c.sensors[0]), c.sensors,
                ['レンズの汚れや位置のずれで、板が無いのに「ある」と判断することがあります。定期的に掃除し、動きを確かめます。', 'センサーを仮に短絡して運転すると、保護が働かず事故になります。必ず直してから運転します。', 'X線の計測器のまわりは管理区域です。表示灯が点いている間は近づきません。'], { fx: [FX.pulse, FX.loop], control: c.control, system: true }),
            S('現場の盤：操作盤とリモートI/O', (c.panels.indexOf(line + '_local_panel') === -1 ? 'ふだんの操作は、運転室から行います。' : '機側操作盤は、機械の動きを目で見ながら、1台ずつゆっくり動かすための盤です。点検や調整の時に使います。') + c.panelText + 'リモートI/O盤は、まわりのセンサーや電磁弁の信号を集め、1本の通信線で電気室へ送ります。現場から電気室まで引く電線を、大きく減らせます。', equipView(line, c.panels[0]), c.panels,
                ['「機側」に切り替えている間は、運転室から動かせません。作業が終わったら、人がいないことを確かめて「中央」へ戻します。', '非常停止ボタンの前に物を置きません。押して止まることを、決めた周期で確かめます。', '盤の扉は閉めて使います。水や粉じん、油の霧が入ると、端子がさびて誤動作します。'], { system: true })
        ];
        return freeze(list.map(function (s, i) { return freeze(Object.assign(s, { title: (i + 1) + '. ' + s.title })); }));
    }

    const all = {};
    Object.keys(LINES).forEach(function (k) { all[k] = courseOf(k); });
    Z.ELEC_LESSONS = freeze(all);
})(window);
