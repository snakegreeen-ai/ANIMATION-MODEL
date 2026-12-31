/**
 * V30 システム構成図のデータ（LEVEL 3〜0）
 * items の ids はラインごとの機器ID。er は電気室の盤の種類で、そのラインのすべての電気室棟に当てはめる
 * 段の分け方は、鉄鋼の制御でよく使われる呼び方に合わせた。周期は代表的な桁で、特定の実機の値ではない
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const freeze = Object.freeze;
    const same = function (list) { return { zrm: list, pltcm: list, cgl: list, steel: list, hsm: list }; };
    /** ラインの頭の文字を付けたID（どのラインにもある機器） */
    const each = function (name) { const o = {}; ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'].forEach(function (l) { o[l] = [l + '_' + name]; }); return o; };
    const item = function (key, name, text, ids, er) { const o = ids || same([]); Object.keys(o).forEach(function (k) { freeze(o[k]); }); return freeze({ key: key, name: name, text: text, ids: freeze(o), er: freeze(er || []) }); };

    const LEVELS = freeze([
        {
            no: 3, name: '製造管理', role: 'どの製品を、いつ、どの順番で作るかを決める', cycle: '日〜時間',
            down: '製造指示（コイル番号・鋼種・目標の寸法・順番）', up: '生産実績・品質の記録',
            items: [item('mes', '製造管理システム', '受注から製造の順番を決め、工場の各ラインへ指示を出す計算機です。工場全体で共用し、ふつうは別の建物の計算機室にあるため、この3Dには本体がありません。電気室では、上位の計算機とつなぐネットワーク機器が入口になります。', null, ['rnet1'])]
        },
        {
            no: 2, name: 'プロセスコンピュータ', role: '1本ごとに、ロールのすき間・速さ・張力・温度などの設定値を計算する', cycle: '分〜秒',
            down: '設定値（スケジュール計算の結果）', up: '実績値（荷重・板厚・温度・速さ）',
            items: [
                item('pcs', 'プロセス計算機（スケジュール計算）', '寸法と鋼種から、圧延や加熱の設定値を数式モデルで計算します。終わった後に実績と比べ、次の計算のずれを直します（学習計算）。2台で動かし、片方が止まっても続けられます。', null, ['srv1', 'srv2']),
                item('data', 'データ保存装置', '1本ごとの設定値と実績を長くためておき、品質の調査に使います。', null, ['sto1']),
                item('pcsterm', '計算機端末', '計算の結果と実績を人が確かめる画面です。', null, ['hmi_pcs'])
            ]
        },
        {
            no: 1, name: '制御（PLC・HMI・RIO・PIO）', role: '設定値になるように、機械を順番どおりに、すばやく動かし続ける', cycle: '数百〜1ミリ秒',
            down: '速度・トルク・弁の開度の指令', up: '電流・位置・圧力・検出信号',
            items: [
                item('plc', 'PLC（自動運転・順序）', '機械を動かすコンピューターです。センサーの状態を見て、決めた順番と条件で指令を出します。', null, ['plc_cpu1']),
                item('hs', '高速制御PLC（板厚・張力）', '自動板厚制御や張力制御など、1000分の数秒で計算をくり返す制御を受け持ちます。', null, ['plc_hs1']),
                item('hmi', 'HMI（操作デスクと画面）', '人と機械の間をつなぐ画面とボタンです。運転員は、ここで状態を見て、速さや始動・停止を指示します。', {
                    zrm: ['operator_pulpit'], pltcm: ['pltcm_pulpit_entry', 'pltcm_pulpit_trim', 'pltcm_pulpit'], cgl: ['cgl_pulpit_entry', 'cgl_pulpit_process', 'cgl_pulpit_exit'],
                    steel: ['steel_pulpit_bof', 'steel_pulpit_cc'], hsm: ['hsm_pulpit_rough', 'hsm_pulpit_finish']
                }, ['hmi_plc']),
                item('pio', 'PIO（電気室の入出力）', 'PLCのそばに置く入出力の盤です。電気室の近くの信号や、早さの要る信号を直接つなぎます。', null, ['plc_io1']),
                item('rio', 'RIO（現場の入出力）', '機械の近くに置く入出力の盤です。たくさんの信号を1本の通信線にまとめて、電気室へ送ります。', each('rio')),
                item('net', '制御LAN・光ケーブル', '電気室と運転室・現場をつなぐ通信です。両端の光変換器で、光と電気の信号を直します。', (function () { const a = each('room_net'); const b = each('fiber'); Object.keys(a).forEach(function (k) { a[k] = a[k].concat(b[k]); }); return a; })(), ['net1']),
                item('safety', '安全制御盤', '非常停止や扉の信号を、ふつうの制御とは別に受け、確実に機械を止めます。', null, ['safety1'])
            ]
        },
        {
            no: 0, name: 'ドライブ装置・電磁弁・油圧圧下・センサー', role: '電気や油の力で実際に機械を動かし、状態を測る', cycle: '1ミリ秒以下〜',
            down: '', up: '',
            items: [
                item('drive', 'ドライブ装置', '電動機へ送る電気の周波数・電圧・電流を変え、速さとトルクを指令どおりにします。大きな容量のものは純水で冷やします。', null, ['drv_ctl1', 'drv_inv1', 'drv_wcu1', 'vvvf1']),
                item('motor', '電動機', 'ドライブ装置の電気を、回す力に変えます。軸の回転はエンコーダで測り、ドライブ装置へ返します。', {
                    zrm: ['main_motor', 'ltr_drive', 'rtr_drive', 'zrm_motor_lube'], pltcm: ['pltcm_tcm_drives', 'pltcm_carousel_tr', 'pltcm_motor_lube'], cgl: ['cgl_spm_drive', 'cgl_tr1'],
                    steel: ['steel_bof_tilt', 'steel_blower', 'steel_skip_bridge'], hsm: ['hsm_r1_drive', 'hsm_r2_drive', 'hsm_finish_drive', 'hsm_dc_drive']
                }),
                item('valve', '電磁弁・バルブスタンド', '電気の信号で油や空気の通り道を切り替え、シリンダーを動かします。', {
                    zrm: ['aux_valve_stand', 'zrm_hpu_low', 'zrm_air_unit'], pltcm: ['pltcm_hpu_low', 'pltcm_tcm_air'], cgl: ['cgl_hydraulic_unit'], steel: ['steel_hydraulic_unit'], hsm: ['hsm_hpu_low']
                }),
                item('gap', '油圧圧下装置', 'サーボ弁で油の量を細かく変え、ロールのすき間を1000分の1 mmの単位で合わせます。', {
                    zrm: ['screwdown_asu', 'servo_valve_stand'], pltcm: ['pltcm_tcm_hagc', 'pltcm_hpu_high'], cgl: ['cgl_spm', 'cgl_hpu_high'], steel: [], hsm: ['hsm_finish_agc', 'hsm_r_screwdown', 'hsm_hydraulic_unit']
                }),
                item('sensor', 'センサー・計測器', '板の位置・厚さ・張力・温度などを測り、LEVEL 1へ送ります。', {
                    zrm: ['zrm_position_sensors', 'line_sensors', 'left_xray', 'zrm_por_photo'], pltcm: ['pltcm_entry_pc', 'pltcm_wpd', 'pltcm_thickness_gauges', 'pltcm_tension_meters', 'pltcm_tcm_sensors'],
                    cgl: ['cgl_entry_pc', 'cgl_wpd', 'cgl_coating_gauge', 'cgl_elongation_meter', 'cgl_cpc'], steel: ['steel_stockhouse', 'steel_mold'], hsm: ['hsm_gauge', 'hsm_mill_sensors', 'hsm_looper']
                }, ['inst1']),
                item('panel', '機側操作盤・非常停止', '機械のそばで、1台ずつ動かしたり止めたりします。', { zrm: ['zrm_pendant', 'zrm_por_panel', 'zrm_estop'], pltcm: ['pltcm_local_panel'], cgl: ['cgl_local_panel'], steel: ['steel_local_panel'], hsm: ['hsm_local_panel'] })
            ]
        }
    ].map(function (l) { return freeze(Object.assign({}, l, { items: freeze(l.items) })); }));

    /** その装置に当たる、ラインの機器ID（現場の機器 → 電気室の盤の順） */
    function idsOf(it, line) {
        const L = global.ZRM[line.toUpperCase() + '_LAYOUT'];
        const list = it.ids[line].slice();
        it.er.forEach(function (k) { L.ELEC_BUILDINGS.forEach(function (b) { list.push(b.id + '_' + k); }); });
        return list;
    }

    global.ZRM.SYSTEM_MAP = freeze({
        lead: '工場の制御は、役割と速さの違う4つの段に分かれています。上の段が「何を作るか」を決め、下へ行くほど、短い時間で細かく機械を動かします。装置の名前を押すと、その機器の場所へ移動します。',
        note: '段の番号の付け方や範囲は、工場によって少し違います。周期は代表的な桁です。',
        LEVELS: LEVELS, idsOf: idsOf
    });
})(window);
