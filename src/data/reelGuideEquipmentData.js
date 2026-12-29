/**
 * V27 リールまわりの装置の解説（通板テーブル・スナバーロール・マグネットガイド・スリーブ挿入装置）
 * 寸法・角度・時間はモデル値または一般的な代表値。特定の実機の値ではない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    function eq(id, areaId, name, enName, shortName, description, specs, cam, actions) {
        return {
            id: id, areaId: areaId, name: name, enName: enName, shortName: shortName, floorContext: '1f', description: description,
            specs: specs.map(function (s) { return { label: s[0], value: s[1] }; }),
            cameraPos: cam[0], cameraTarget: cam[1], labelPos: cam[2], insideMill: false, actions: actions
        };
    }
    const slide = function (key, label, a, b) { return { key: key, label: label, min: 0, max: 1, step: 0.05, presets: [{ name: a, value: 0 }, { name: b, value: 1 }] }; };

    // ZRM：左右のリールで同じ作り。side: -1=左、1=右
    const zrmReel = function (side) {
        const k = side < 0 ? 'ltr' : 'rtr';
        const jp = side < 0 ? '左' : '右';
        const en = side < 0 ? 'Left' : 'Right';
        const area = side < 0 ? 'left' : 'right';
        return [
            eq(k + '_thread_table', area, jp + '通板テーブル（巻付けガイド）', en + ' Threading Table', jp + '通板テーブル',
                '板の先端を、デフレクターロールからリールの巻付き口まで、下から支えて導くテーブルです。支えが無いと、先端が垂れてリールの下へもぐり込みます。通板の時だけ起き上がり、櫛形の案内を伸ばします。先端が巻き付いたら、太っていくコイルに当たらないよう、縮めて下げます。',
                [['動き', '起こす → 先端を伸ばす → 巻付け後に縮めて下げる'], ['支点', 'デフレクターロールと同じ軸（どの角度でも板の線に沿う）'], ['案内面', '櫛形の案内＋小さなころ'], ['板の向き', 'リールの下側へ入れる（下巻き）']],
                [[side * 7.55, 1.95, 1.05], [side * 5.3, 1.2, 0], [side * 5.0, 1.75, 0.6]], [slide(k + 'Table', 'テーブル', '退避', '通板')]),
            eq(k + '_snubber', area, jp + 'スナバーロール（下側から押さえる）', en + ' Snubber Roll (Under-coil)', jp + 'スナバー',
                'コイルの外側を、下から押さえるゴム巻きのロールです。ZRMは下巻きなので、板の端はコイルの下側にあります。張力が抜けた時に巻きがゆるんだり、尾端が跳ねたりしないよう、コイルを抜き出すまで押さえておきます。コイルの太さに合わせて、腕の角度が変わります。',
                [['当てる場所', 'コイルの下側'], ['ロール', 'ゴム巻き'], ['駆動', '腕を回す揺動モーター'], ['連動', 'コイルカーとベルトラッパーが離れている時だけ上がる']],
                [[side * 4.95, 1.05, 2.4], [side * 5.8, 0.3, 0], [side * 5.7, 0.55, 0.9]], [slide(k + 'Snubber', 'スナバーロール', '退避', '押さえ')])
        ];
    };

    const ITEMS = {
        zrm: [].concat(zrmReel(-1), zrmReel(1)),
        cgl: [
            eq('cgl_magnet_por', 'cgl_entry_area', '入側マグネットガイド（リール2基）', 'Entry Magnetic Strip Guides', '入側磁石ガイド',
                '薄い板は、支えが無い所で自分の重さに負けてたるみます。このガイドは、磁石を並べたベルトコンベヤを板のすぐ上へ下ろし、板を上へ吸い付けたまま送ります。口出しした先端が、垂れずにピンチロールまで届きます。先端がピンチロールに挟まれたら、持ち上げて待ちます。',
                [['台数', '上段・下段のリールに各1台'], ['吸い付ける仕組み', '磁石の箱のまわりをベルトが回る'], ['使う時', '口出しの時だけ下ろす'], ['表示灯', '緑：磁石が効いている']],
                [[-44.2, 5.5, 2.3], [-42.5, 3.7, 0], [-42.5, 4.35, 0]], [slide('por1Magnet', '上段 #1', '退避', '吸着'), slide('por2Magnet', '下段 #2', '退避', '吸着')]),
            eq('cgl_magnet_tr', 'cgl_exit_area', '出側マグネットガイド（リール2基）', 'Exit Magnetic Strip Guides', '出側磁石ガイド',
                '走りながら切った先端を、空いているリールまで送る時に使う、磁石入りのベルトコンベヤです。上から板を吸い付け、下の通板テーブルと合わせて、薄い板をたるませずにリールへ渡します。先端が巻き付いたら、コイルに当たらないよう持ち上げます。',
                [['台数', '#1・#2リールに各1台'], ['組み合わせ', '下：通板テーブル／上：マグネットガイド'], ['使う時', 'リールを切り替える時だけ下ろす'], ['表示灯', '緑：磁石が効いている']],
                [[109.3, 4.6, 2.6], [107.2, 3.1, 0], [107.3, 4.0, 0]], [slide('tr1Magnet', '#1 リール側', '退避', '吸着'), slide('tr2Magnet', '#2 リール側', '退避', '吸着')]),
            eq('cgl_thread_table', 'cgl_exit_area', '通板テーブル（リール2基）', 'Threading Tables', '通板テーブル',
                '新しい先端を、デフレクターロールからリールの上側まで、下から支えて導くテーブルです。起き上がって櫛形の案内を伸ばし、ベルトラッパーの入口まで先端を届けます。巻き付いた後は、縮めて下げます。',
                [['台数', '#1・#2リールに各1台'], ['動き', '起こす → 先端を伸ばす → 巻付け後に縮めて下げる'], ['板の向き', 'リールの上側へ載せる（上巻き）']],
                [[99.2, 2.02, 1.45], [101.7, 2.8, 0], [101.4, 2.2, 0.9]], [slide('tr1Table', '#1 リール側', '退避', '通板'), slide('tr2Table', '#2 リール側', '退避', '通板')]),
            eq('cgl_tr_snubber', 'cgl_exit_area', 'スナバーロール（各リール3個）', 'Snubber Rolls (Three per Reel)', 'スナバー（3個）',
                '巻き終わりのコイルを、上・横・下の3か所から押さえるロールです。切り離した尾端は、張力が無くなって跳ねやすくなります。3個で囲んで押さえるので、薄い板でも巻きがゆるまず、きれいに巻き終わります。',
                [['個数', '1基に3個（上・横・下）'], ['ロール', 'ゴム巻き'], ['使う時', '尾端の巻取り〜コイルの抜出し'], ['駆動', '腕を回す揺動モーター']],
                [[106.4, 3.9, 4.9], [104.0, 1.6, 0], [104.6, 3.3, 0]], [slide('tr1Snub', '#1 リール側', '退避', '押さえ'), slide('tr2Snub', '#2 リール側', '退避', '押さえ')])
        ],
        pltcm: [
            eq('pltcm_sleeve_rack', 'pltcm_delivery_area', 'スリーブラック（貯蔵棚）', 'Sleeve Storage Rack', 'スリーブラック',
                '巻取りに使う筒（スリーブ）を、横向きに並べて待たせる棚です。棚は出口へ向かって下っているので、1本使うと、残りが自分の重さで転がって前へ詰まります。奥の箱から、次の筒を補充します。',
                [['並べる数', '5本（モデル値）'], ['送り方', '傾けた棚を、自分の重さで転がる'], ['スリーブの内側', 'φ508 mm（リールの軸に合わせる）'], ['補充', '奥の補充箱から']],
                [[76.1, 3.06, 5.6], [78.4, 1.0, 4.0], [78.4, 2.3, 4.0]]),
            eq('pltcm_sleeve_feeder', 'pltcm_delivery_area', 'スリーブフィーダー（1本ずつの送り出し）', 'Sleeve Feeder (Escapement & Transfer Arm)', 'スリーブフィーダー',
                '棚の先頭の1本だけを切り出して、供給台車へ渡す装置です。切り出しレバーが次の1本を止めている間に、電磁石の付いた腕が先頭の筒を受け取り、旋回して台車のV形の受け台へ置きます。',
                [['切り出し', 'レバーで1本ずつ分ける'], ['持ち方', '電磁石で吸い付ける'], ['渡す先', 'スリーブ供給台車のV形の受け台']],
                [[82.35, 1.7, 6.3], [80.15, 0.6, 4.1], [80.1, 1.3, 4.1]], [slide('sleeveFeed', '1本の受渡し', '棚', '台車')]),
            eq('pltcm_sleeve_car', 'pltcm_delivery_area', 'スリーブ供給台車', 'Sleeve Supply Car', 'スリーブ供給台車',
                '受け取ったスリーブを、カローゼルの巻取側（ベルトラッパー側）の軸の正面まで運ぶ台車です。安全柵の前で待ち、カローゼルの公転が終わると、専用の小さな引き戸を通って入ります。押し込みが終わって外へ戻るまで、カローゼル・先端支持・ラッパーは動きません。',
                [['走る向き', 'リールの軸と同じ向き（操作側 ⇔ 巻取側）'], ['止まる位置', '受取り／柵の前で待機／リールの正面'], ['載せ方', 'V形の受け台'], ['連動', '公転が止まり、軸が空で、扉が開いている時だけ中へ入る']],
                [[83.0, 2.5, 5.1], [80.75, 0.6, 3.0], [80.7, 1.4, 3.4]], [
                    { key: 'sleeveCarPos', label: '台車の位置', min: 0, max: 1, step: 0.02, presets: [{ name: '受取り', value: 0 }, { name: 'リール正面', value: 1 }] },
                    slide('trSleeveDoor', 'スリーブ用の扉', '閉', '開')]),
            eq('pltcm_sleeve_clamp', 'pltcm_delivery_area', 'スリーブクランプ', 'Sleeve Clamp', 'スリーブクランプ',
                '供給台車の先頭で、スリーブを左右からつかむ爪です。走る間に筒が転がったり、ずれたりするのを防ぎ、中心をリールの軸に合わせます。筒の先が軸に入り、押し込む直前に開きます。',
                [['形', '左右から挟む2本の爪'], ['役目', 'ずれ止めと芯合わせ'], ['開く時', '軸の正面に着いて、押し込む直前']],
                [[81.73, 2.05, 4.7], [80.75, 0.65, 2.2], [80.75, 1.15, 2.4]], [slide('sleeveClamp', '爪', '開', '把持')]),
            eq('pltcm_sleeve_pusher', 'pltcm_delivery_area', 'スリーブプッシャー', 'Sleeve Pusher', 'スリーブプッシャー',
                'スリーブの端を押して、縮めた軸へ根元まで差し込む装置です。3段に伸びる押し棒の先に、筒の端に当たる広い押し板が付いています。差し込んだら軸が太くなって、内側から筒を固定します。その後、押し棒を縮めて台車ごと戻ります。',
                [['押し棒', '3段に伸びる（テレスコピック）'], ['手順', '軸を縮める → 差し込む → 軸を広げて固定 → 戻る'], ['相手の軸', '拡縮マンドレル φ508 mm']],
                [[83.05, 2.86, 3.9], [80.75, 0.8, 3.0], [80.75, 1.4, 4.4]], [slide('sleevePush', '押し込み', '戻り', '差込み')])
        ]
    };

    /** 機器を各ラインの区分へ加える。区分が無い項目は加えない */
    function add(areas, list, map, items) {
        if (!areas || !list || !map) return;
        items.forEach(function (it) {
            const a = areas.filter(function (q) { return q.id === it.areaId; })[0];
            if (a) Z.appendDetailEquipment(areas, a, list, map, [it]);
        });
    }
    add(Z.EQUIPMENT_AREAS, Z.EQUIPMENT_LIST, Z.EQUIPMENT_MAP, ITEMS.zrm);
    add(Z.PLTCM_AREAS, Z.PLTCM_EQUIPMENT_LIST, Z.PLTCM_EQUIPMENT_MAP, ITEMS.pltcm);
    add(Z.CGL_AREAS, Z.CGL_EQUIPMENT_LIST, Z.CGL_EQUIPMENT_MAP, ITEMS.cgl);

    const ids = {};
    Object.keys(ITEMS).forEach(function (k) { ids[k] = Object.freeze(ITEMS[k].map(function (e) { return e.id; })); });
    Z.V27_EQUIPMENT_IDS = Object.freeze(ids);
})(window);
