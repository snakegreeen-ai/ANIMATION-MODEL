/**
 * V15 で加えた機器の解説（公開されている実物写真・動画と見比べて追加した設備）
 * 寸法・本数・時間は、見た目から推定したモデル値または一般的な代表値。特定の実機の値ではない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    function eq(id, areaId, name, enName, shortName, description, specs, cam, actions) {
        const d = {
            id: id, areaId: areaId, name: name, enName: enName, shortName: shortName, floorContext: '1f', description: description,
            specs: specs.map(function (s) { return { label: s[0], value: s[1] }; }),
            cameraPos: cam[0], cameraTarget: cam[1], labelPos: cam[2], insideMill: false
        };
        if (actions) d.actions = actions;
        return d;
    }
    const slide = function (key, label, a, b) { return { key: key, label: label, min: 0, max: 1, step: 0.05, presets: [{ name: a, value: 0 }, { name: b, value: 1 }] }; };

    /** シャトル台車は3ラインで同じ作りのため、解説を共有する */
    const shuttle = function (line, area, cam) {
        return eq(line + '_coil_shuttle', area, 'シャトル式コイル台車', 'Rail-guided Coil Shuttle Cars', 'シャトル台車',
            '床のレールの上だけを往復する、黄色い無人の台車です。建屋の外と天井クレーンの受渡し位置の間でコイルを運びます。コイルは、両側から支えるV形の受け台に載せるので転がりません。レールの間の溝から電気を受け取ります。',
            [['台数', '入側・出側 各1台'], ['走り方', '青い受け梁に載せたレール上を往復'], ['受け台', 'V形（樹脂の当て板付き）'], ['止まる位置', '天井クレーンの真下']], cam);
    };
    const ITEMS = {
        zrm: [
            eq('zrm_interleave', 'right', '合紙装置（左右の紙ロール・旋回クレーン）', 'Interleaving Paper Winders & Jib Cranes', '合紙装置',
                'ステンレスの板どうしが擦れて傷つくのを防ぐ紙を、コイルに挟み込む装置です。コイルに巻く側では紙を送り出し、ほどく側では紙を巻き取るため、圧延の向きが変わるたびに左右の役目が入れ替わります。払い出すコイルは紙を挟んだまま出ていくので、次のコイルが来る前に、旋回クレーンで新しい紙ロールへ交換します。操作欄の「合紙」で、使うかどうかを選べます。',
                [['紙ロール', '左右各1本・最大外径 約760 mm（モデル値）'], ['紙の幅', '約1,220 mm（板幅に合わせる）'], ['交換', '旋回クレーンで使用後・使用前の2本を扱う'], ['使わない時', '紙を出さず待機']],
                [[12.4, 4.6, 6.4], [8.9, 1.9, 0.6], [8.7, 3.35, 0]], [slide('zrmPaperSwap', '紙ロールの交換', '開始', '完了')]),
            eq('zrm_pendant', 'rollchange', '旋回アーム式操作盤・信号灯', 'Swing-arm Operator Panels & Signal Lamps', '旋回操作盤',
                'ミル正面の左右で、アームから吊った操作盤です。運転する人の手元へ寄せて使い、ロール組替の時は手前へ振って、扉と組替台車の通り道を空けます。支柱の上の信号灯は、緑が圧延中、黄が段取り中、赤がロール組替中です。',
                [['設置', 'ミル正面の左右各1台'], ['信号灯', '緑：圧延中／黄：段取り中／赤：ロール組替中'], ['ロール組替の時', 'アームを手前へ振り分ける']],
                [[0.4, 2.9, 6.6], [0, 1.9, 2.0], [-2.45, 3.4, 2.0]], [slide('zrmPendantSwing', 'アームの旋回', '使用位置', '振り分け')]),
            shuttle('zrm', 'facility', [[-13.6, 3.6, 11.4], [-19.4, 0.6, 6.4], [-18.35, 2.6, 6.4]])
        ],
        pltcm: [
            eq('pltcm_weld_treatment', 'pltcm_entry_area', '溶接部の熱処理・検査装置', 'Weld Seam Annealing & Inspection Unit', '溶接部の処理',
                'レーザー溶接ヘッドのすぐ後ろを一緒に走り、溶接した直後の部分を誘導加熱コイルで温め直します。急に冷えて硬くなるのを防ぎ、圧延中に溶接点から板が切れにくくなります。続くカメラが溶接した跡の形を測り、幅の端まで合格なら次の工程へ進みます。',
                [['加熱', '誘導加熱コイル（溶接点の約0.26 m後ろ。モデル値）'], ['検査', '光を当ててカメラで溶接部の形を測る'], ['動き', '溶接ヘッドと一体で板幅を横断']],
                [[-24.2, 2.55, 2.6], [-26.0, 1.45, 0], [-26.0, 2.6, -0.4]], [slide('welderActive', '溶接・加熱・検査の試験', '待機', '終端')]),
            eq('pltcm_pickling_cover', 'pltcm_pickling_area', '酸洗槽の開閉カバー', 'Pickling Tank Covers', '酸洗カバー',
                '酸の蒸気が漏れないように槽をふさぐ樹脂製のカバーです。運転中は閉じたまま、点検や通板の時だけ、駆動側の縁を軸にして油圧シリンダーで斜めに開きます。槽の中の蒸気は、側面の排気口から吸い出します。',
                [['枚数', '酸洗槽3槽 × 2枚、リンス槽 1枚'], ['開く角度', '約62°（モデル値）'], ['駆動', '油圧シリンダー（1枚に2本）'], ['運転中', '閉じたまま（単独動作で開閉できる）']],
                [[-5.6, 7.6, 6.6], [1.6, 4.9, 0], [1.6, 5.4, 0.4]], [slide('pickleCover1', 'No.1 酸洗槽', '閉', '開'), slide('pickleCover2', 'No.2 酸洗槽', '閉', '開'), slide('pickleCover3', 'No.3 酸洗槽', '閉', '開'), slide('pickleCoverRinse', 'リンス槽', '閉', '開')]),
            eq('pltcm_exit_cover', 'pltcm_delivery_area', '圧延機出側の防音カバー', 'Mill Exit Acoustic Enclosure', '出側カバー',
                '最終スタンドの出側からカローゼルの手前までを覆うカバーです。高速で走る板とロータリーシャーの音、圧延油の霧を外へ出さず、板が切れた時の破片も受け止めます。中のシャーや板厚計を見る時は「ハウジング透過」を使います。',
                [['範囲', '最終スタンド出側〜押さえロール（約4.3 m。モデル値）'], ['点検扉', '操作側に2枚'], ['板の通り道', '端の壁にすき間を設ける'], ['中にある機器', '張力計・板厚計・ピンチロール・ロータリーシャー']],
                [[78.6, 4.6, 9.4], [74.6, 1.8, 1.6], [74.8, 3.9, 0]]),
            shuttle('pltcm', 'pltcm_facility_area', [[-49.4, 3.8, 10.2], [-54.6, 0.6, 4.8], [-54.0, 2.6, 4.8]])
        ],
        cgl: [
            eq('cgl_furnace_frame', 'cgl_furnace_area', '焼鈍炉の鉄骨・歩廊・階段', 'Furnace Support Structure & Galleries', '炉の鉄骨・歩廊',
                '背の高い焼鈍炉を囲む鉄骨の架台です。各階の歩廊から、炉内ロールの軸受・バーナー・冷却ファンを点検します。階段は奥の入側寄りにあり、炉の上には冷却用のダクトと電線の棚が通ります。このモデルでは、炉の中が見えるように手前側の歩廊を省いています。',
                [['階の高さ', '床上 3.6 / 5.5 / 7.4 / 9.3 / 11.2 / 14.2 m の6段（モデル値）'], ['階段', '折り返し階段（最上階へははしご）'], ['手前側', '炉の中を見せるため、柱と細い桁だけ']],
                [[5.4, 14.6, 20.5], [20.6, 8.0, -1.0], [14.0, 15.2, 2.85]]),
            eq('cgl_entry_bridge', 'cgl_entry_area', '入側の渡りデッキ・位置センサー', 'Entry Crossover Bridge & Position Sensors', '渡りデッキ',
                '2基のペイオフリールの間をまたぎ、操作側と駆動側を行き来する通路です。コイルが横から入る場所を避けて柱を立てています。溶接機の横の床は緑の鋼板を敷いた通路で、溶接機の前後には、ループの深さを測る黄色いセンサーを縦に並べた支柱があります。',
                [['デッキの高さ', '床上 約5.25 m（モデル値）'], ['階段', '操作側と駆動側に各1'], ['位置センサー', '溶接機の入側・出側に各2本、1本に6点']],
                [[-48.5, 8.6, 13.0], [-37.0, 2.8, 1.0], [-39.55, 6.6, 0]]),
            shuttle('cgl', 'cgl_facility_area', [[-49.4, 3.8, 10.2], [-54.6, 0.6, 4.8], [-54.0, 2.6, 4.8]])
        ],
        hsm: [
            eq('hsm_dc_gallery', 'hsm_coiler_area', '巻取機まわりの歩廊・駆動機', 'Down Coiler Galleries & Pinch Roll Drives', '巻取機の歩廊・駆動',
                '地下巻取機の点検に使う歩廊と、ピンチロールを回す駆動機です。歩廊はテーブルの両側を通り、2基の間の橋で行き来できます。大型電動機の回転を減速機で落とし、長い軸で上ロールへ伝えます。門形の上の大きなシリンダーは、先端を地下へ曲げ込む時に上ロールを板へ押し付けます。',
                [['歩廊の高さ', '床上 約1.95 m（モデル値）'], ['渡り橋', '2基の巻取機の間に1か所'], ['駆動', '電動機 → 減速機 → スピンドル → 上ロール'], ['押付けシリンダー', '1基に2本']],
                [[93.6, 5.6, 8.2], [84.6, 1.2, -0.8], [84.7, 3.4, 2.4]])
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
    ['pltcm', 'cgl', 'hsm'].forEach(function (k) {
        const p = k.toUpperCase() + '_';
        add(Z[p + 'AREAS'], Z[p + 'EQUIPMENT_LIST'], Z[p + 'EQUIPMENT_MAP'], ITEMS[k]);
    });

    const ids = {};
    Object.keys(ITEMS).forEach(function (k) { ids[k] = Object.freeze(ITEMS[k].map(function (e) { return e.id; })); });
    Z.V15_EQUIPMENT_IDS = Object.freeze(ids);
})(window);
