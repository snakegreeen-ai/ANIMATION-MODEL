/**
 * V30 で加えた機器の解説（主電動機の軸受給油装置、ペイオフリール装入用の PHOTO CELL、運転室の通信箱、光ケーブル、機側操作盤、リモートI/O盤）
 * 圧力や位置は、この種の設備で一般的な代表値・モデル値。特定の実機の値ではない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    function eq(id, areaId, name, enName, shortName, floor, description, specs, cam) {
        return {
            id: id, areaId: areaId, name: name, enName: enName, shortName: shortName, floorContext: floor, description: description,
            specs: specs.map(function (s) { return { label: s[0], value: s[1] }; }),
            cameraPos: cam[0], cameraTarget: cam[1], labelPos: cam[2], insideMill: false
        };
    }
    const lube = function (id, areaId, L, target, count) {
        const u = L.MOTOR_LUBE;
        return eq(id, areaId, '主電動機 軸受給油装置（' + target + '）', 'Motor Bearing Lubrication Unit', '軸受給油装置', 'basement',
            target + 'の大形電動機は、回転子が重く、軸を油の膜で浮かせる「すべり軸受」を使います。この装置は、こして温度を整えた油を軸受へ送り続け、摩擦の熱も一緒に運び去ります。戻り油は自分の重さで流れ落ちるため、軸受より低い地下に置きます。油の流れが止まると軸受がすぐに焼き付くため、流量・圧力・油温がそろうまで電動機を起動できず、運転中に油が切れると電動機を止めます。',
            [['給油先', count], ['構成', '油タンク・ポンプ2台（常用・予備）・ろ過器・オイルクーラー・ヒーター'], ['給油圧力', '約0.2 MPa（代表値）'], ['起動の条件', '油圧・流量・油温が正常'], ['色の見方', '黄緑＝給油／青＝戻り']],
            [[u.x + 4.4, u.y + 2.45, u.z + 4.6], [u.x + 0.2, u.y + 0.85, u.z + 0.4], [u.x, u.y + 1.95, u.z + 0.4]]);
    };
    const photo = function (id, areaId, reel, x, y, zMid, note) {
        return eq(id, areaId, 'リール装入用 PHOTO CELL（高さ・幅・奥行き）', 'Coil Loading Photo Cells', '装入用PHOTO CELL', '1f',
            reel + 'へコイルを差し込む前に、コイルの大きさと位置を測る光電センサーです。手前（操作側）にあるのが高さ用です。台車はここで一時停止し、コイルを低い所から上げて、いちばん高い所（頂点）が光をさえぎった時の高さから外径を求めます。続けて、穴の中心をドラムの中心の高さに合わせてから挿入します。奥の幅・奥行き用は、台車が進んでコイルが光をさえぎり始めてから光が戻るまでの移動量で幅を測り、残りの距離を決めてコイルの幅の中央をラインの中心線に合わせます。' + note,
            [['高さ調整用（手前）', '1組。台車が一時停止して外径を測り、高さを合わせる所'], ['幅測定・奥行き位置調整用（奥）', '1組。高さ用とリールの間'], ['移動量の測り方', 'コイルカーの走行・昇降のパルス発信器（PG）'], ['表示灯', '緑＝光が通っている／橙＝コイルを検出中'], ['合わない時', '中心がずれたまま差し込むと、コイルの内側やリールを傷めるため、台車を止めます']],
            [[x + 3.4, y + 1.7, zMid + 3.6], [x, y + 0.45, zMid - 0.2], [x + 1.3, y + 1.35, zMid]]);
    };
    /** 運転室の通信箱・光ケーブル・現場の盤。どのラインも同じ考え方なので、文章を共用する */
    const network = function (line, areaId, L, note) {
        const n = L.ROOM_NET;
        const f = [n[0] + 0.06, n[2] + 0.25];              // 光ケーブルが床から立ち上がる所
        const F = L.FIELD_PANELS;
        const at = function (p, y, z, dx) { return [[p[0] + dx, y + 0.45, p[1] + z], [p[0], y, p[1]], [p[0], y + 0.75, p[1]]]; };
        const list = [
            eq(line + '_room_net', areaId, '運転室の通信箱（光変換器・HUB）', 'Pulpit Network Box (Media Converter & Hub)', '光変換器・HUB', 'pulpit',
                '電気室から届いた光ケーブルを受け、運転室のHMI（操作用の画面）へ分ける箱です。光ケーブルは、まず光成端箱で1本ずつのコードに分かれます。光変換器（メディアコンバーター）が光の信号を電気の信号へ直し、HUBが青いLANケーブルで各画面へ配ります。電気室のネットワーク盤にも、向かい合わせの光変換器とHUBがあります。',
                [['中の機器', '光成端箱・光変換器 3台・HUB 1台'], ['色の見方', '黄＝光ケーブル／青＝LANケーブル'], ['系統の分け方', 'HMI・圧延や計測の画面・予備（モデル）'], ['故障の見分け方', '光変換器の表示灯で、光側と電気側のどちらが切れたかを見る']],
                [[n[0] + 1.55, n[1] + 0.22, n[2] - 0.55], [n[0] + 0.1, n[1], n[2]], [n[0] + 0.15, n[1] + 0.62, n[2]]]),
            eq(line + '_fiber', areaId, '光ケーブル（電気室〜運転室）', 'Fiber Optic Cable (Electrical Room to Pulpit)', '光ケーブル', 'basement',
                '電気室と運転室の間の通信線です。電気室のネットワーク盤から地下ケーブル室へ下り、床下を通って、保護管の中を運転室まで上がります。LANケーブルで送れるのは約100 mまでで、大きなモーターやインバータの近くではノイズも受けます。光ケーブルは電気を通さないため、長い距離を送れて、ノイズや落雷、2つの部屋の間の電位差の影響を受けません。' + note,
                [['経路', '電気室2F → 地下ケーブル室 → 床下 → 運転室の通信箱'], ['保護', '床から高さ約1.8 mまで保護管'], ['扱いの注意', '小さく曲げると光が漏れて信号が弱くなる。端面の汚れも厳禁'], ['表示色', '黄（見分けるための色）']],
                [[f[0] + 3.8, 2.5, f[1] + 3.6], [f[0], 0.7, f[1]], [f[0], 2.0, f[1]]]),
            eq(line + '_rio', areaId, 'リモートI/O盤（RIO）', 'Remote I/O Panel', 'リモートI/O盤', '1f',
                '機械の近くのセンサーや電磁弁の信号を集め、1本の通信線で電気室のPLCへ送る盤です。信号を1本ずつ電気室まで引くと、何百本もの長いケーブルが要ります。現場に入出力の部品だけを置くと、ケーブルと工事が減り、故障した所も近くで調べられます。計算はせず、判断は電気室のPLCがします。',
                [['中の機器', '電源・通信・デジタル入力／出力・アナログ入力／出力'], ['つなぐ相手', '光電センサー・リミットスイッチ・電磁弁・圧力計など'], ['電気室との間', '光ケーブル（通信）と制御電源'], ['台数', F.rio.length + '面（モデル）'], ['PIOとの違い', 'PIO＝電気室のPLCのそばの入出力／RIO＝現場に離して置いた入出力']],
                at(F.rio[0], 1.0, 2.1, 0.35))
        ];
        if (F.op.length) list.push(eq(line + '_local_panel', areaId, '機側操作盤', 'Local Operation Panel', '機側操作盤', '1f',
            '機械のそばに立ち、動きを目で見ながら1台ずつ動かす盤です。ふだんの運転は運転室から行い、点検・調整・段取りの時だけ使います。「中央／機側」の切替スイッチを機側にすると、運転室からは動かせなくなります。2か所から同時に動かして人がけがをするのを防ぐためです。',
            [['操作部', '切替スイッチ・起動・停止・前進・後退・低速'], ['非常停止', '赤い大きなボタン。どちらの切替位置でも効く'], ['表示灯', '電源・運転・故障'], ['面数', F.op.length + '面（モデル）'], ['信号の行き先', '近くのリモートI/O盤']],
            at(F.op[0], 0.95, 1.5, 0.35)));
        return list;
    };
    const ZL = Z.ZRM_LAYOUT;
    const HL = Z.HSM_LAYOUT;
    const SL = Z.STEEL_LAYOUT;
    const PL = Z.PLTCM_LAYOUT;
    const CL = Z.CGL_LAYOUT;
    const BOTH = '上段・下段のリールに1式ずつあります。';
    const ITEMS = {
        zrm: [
            lube('zrm_motor_lube', 'hydraulic', ZL, 'ミル・テンションリール', '主電動機2台、左右テンションリール電動機'),
            photo('zrm_por_photo', 'entry', 'ペイオフリール（POR）', ZL.POR_X, ZL.REEL_Y, 2.65, '')
        ].concat(network('zrm', 'rollchange', ZL, '')),
        pltcm: [
            lube('pltcm_motor_lube', 'pltcm_tcm_area', PL, 'TCM・張力リール（TR）', '1STD〜5STDの主電動機、カローゼルの張力リール電動機2台'),
            photo('pltcm_por_photo', 'pltcm_entry_area', 'ペイオフリール（POR）', PL.POR2.x, PL.POR2.y, 2.4, BOTH)
        ].concat(network('pltcm', 'pltcm_control_area', PL, '3つの運転室へ、近いほうの電気室から1本ずつ引いています。')),
        cgl: [photo('cgl_por_photo', 'cgl_entry_area', 'ペイオフリール（POR）', CL.POR2.x, CL.POR2.y, 2.4, BOTH)].concat(network('cgl', 'cgl_utility_area', CL, '3つの運転室へ、近いほうの電気室から1本ずつ引いています。')),
        steel: network('steel', 'steel_utility_area', SL, '転炉と連続鋳造の運転室へ、製鋼電気室から引いています。'),
        hsm: network('hsm', 'hsm_utility_area', HL, '粗圧延と仕上の運転室へ、それぞれの電気室から引いています。')
    };
    const add = function (areas, list, map, items) {
        items.forEach(function (it) {
            const a = (areas || []).filter(function (q) { return q.id === it.areaId; })[0];
            if (a) Z.appendDetailEquipment(areas, a, list, map, [it]);
        });
    };
    add(Z.EQUIPMENT_AREAS, Z.EQUIPMENT_LIST, Z.EQUIPMENT_MAP, ITEMS.zrm);
    add(Z.PLTCM_AREAS, Z.PLTCM_EQUIPMENT_LIST, Z.PLTCM_EQUIPMENT_MAP, ITEMS.pltcm);
    add(Z.CGL_AREAS, Z.CGL_EQUIPMENT_LIST, Z.CGL_EQUIPMENT_MAP, ITEMS.cgl);
    add(Z.STEEL_AREAS, Z.STEEL_EQUIPMENT_LIST, Z.STEEL_EQUIPMENT_MAP, ITEMS.steel);
    add(Z.HSM_AREAS, Z.HSM_EQUIPMENT_LIST, Z.HSM_EQUIPMENT_MAP, ITEMS.hsm);
    const ids = {};
    Object.keys(ITEMS).forEach(function (k) { ids[k] = Object.freeze(ITEMS[k].map(function (e) { return e.id; })); });
    Z.V30_EQUIPMENT_IDS = Object.freeze(ids);
})(window);
