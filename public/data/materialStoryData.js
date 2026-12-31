/**
 * V34 材料の変化の説明（絵の指定と文章）。絵は materialArt.js が描く
 *  MATERIAL_STORY   … 変身絵巻（鉄鉱石から製品まで）。「全体の流れ」の一番上に出す
 *  MATERIAL_CHANGES … 見学の場所ごとの「入る前 → 出た後」。並びは TOURS（tourData.js）と同じ
 * 厚さ・温度・炭素は、3Dの運転モニタに出る値と合わせる（N-277・N-278 で照合）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const S = function (art, by, name, fact, say) { return Object.freeze({ art: art, by: by, name: name, fact: fact, say: say }); };
    const MATERIAL_STORY = Object.freeze({
        title: '材料の変身：石が、車や家電になるまで',
        note: '厚さと温度は代表的な値です。絵の大きさの比率は、実物どおりではありません。ステンレスは、熱延コイルの後に焼鈍と酸洗をしてから、ZRMで薄くします。',
        steps: Object.freeze([
            S('ore', '', '鉄鉱石と石炭', '地面から掘った石', '鉱石の中の鉄は、酸素と結び付いた「さび」の仲間です。石炭は、蒸し焼きにしてコークスにします。'),
            S('iron', '高炉', '溶けた鉄（溶銑）', '約1,500 ℃・炭素 4.5 %', '酸素が取れて、鉄になります。炭素が多いので、固まるともろい鉄です。'),
            S('steel', '転炉', '溶けた鋼（溶鋼）', '約1,600 ℃・炭素 0.04 %', '酸素を吹き付けて炭素を燃やすと、粘り強い鋼になります。'),
            S('slab', '連続鋳造', 'スラブ', '厚さ 250 mm', '水で冷やして固めた、長い鋼のかたまりです。'),
            S('hot', '熱間圧延', '熱延コイル', '厚さ 3.0 mm・表面は黒い', '赤く熱して延ばし、巻き取ります。表面は黒いさびで覆われます。'),
            S('cold', '酸洗・冷間圧延', '冷延コイル', '厚さ 0.8 mm・光る', '黒いさびを酸で落とし、常温のまま、さらに薄くします。'),
            S('zinc', '焼鈍・めっき', 'めっき鋼板', '亜鉛の膜でさびを防ぐ', '炉で軟らかくしてから、溶けた亜鉛にくぐらせます。'),
            S('goods', '加工', '身近な製品', '車・家電・屋根', '曲げたり、型で押したりして、使う形に仕上げます。')
        ])
    });

    const A = function (kind, more) { return Object.freeze(Object.assign({ kind: kind }, more || {})); };
    const plate = function (skin, t, mark) { return A('plate', { skin: skin, t: t, mark: mark || '' }); };
    const coil = function (fill, mark) { return A('coil', { fill: fill, mark: mark || '' }); };
    const pot = function (n, mark) { return A('pot', { n: n, mark: mark || '' }); };
    /** 1か所の前後。[前の絵, 前の説明, 後の絵, 後の説明] */
    const D = function (a, ta, b, tb) { return Object.freeze({ from: Object.freeze({ art: a, text: ta }), to: Object.freeze({ art: b, text: tb }) }); };

    const MATERIAL_CHANGES = Object.freeze({
        steel: Object.freeze([
            D(A('heap', { of: 'orecoal' }), '鉄鉱石と石炭', plate('hot', 30), '鋼のスラブ（厚さ 250 mm）'),
            D(A('heap', { of: 'coal' }), '石炭：そのままでは崩れやすい', A('heap', { of: 'coke' }), 'コークス：固くて、すき間が多い'),
            D(A('heap', { of: 'hotcoke' }), '赤く焼けたコークス 約1,000 ℃', A('heap', { of: 'coke' }), '水で冷やしたコークス'),
            D(A('heap', { of: 'orecoke' }), '鉄鉱石とコークス', pot(0), '溶けた鉄（溶銑）'),
            D(pot(0, 'slag'), '炉の底：鉄の上にスラグが浮く', pot(0), 'スラグを分けた鉄 約1,500 ℃'),
            D(pot(22), '硫黄が多い：もろくなる', pot(3), '硫黄を減らした鉄'),
            D(pot(34), '炭素 4.5 %：もろい鉄', pot(1), '炭素 0.04 %：粘り強い鋼'),
            D(pot(18, 'gas'), 'ガスが溶け込んだ鋼', pot(0), 'ガスを抜き、成分をそろえた鋼'),
            D(pot(0), '溶けた鋼 約1,550 ℃', A('strand'), '固まって、長くつながった鋼'),
            D(A('strand'), '長くつながった鋼', A('strand', { mark: 'cut' }), '長さ 4.6 mのスラブ')
        ]),
        hsm: Object.freeze([
            D(plate('hot', 30), 'スラブ：厚さ 250 mm', coil('dark'), '熱延コイル：厚さ 3.0 mm'),
            D(plate('cold', 30), '冷えたスラブ：硬い', plate('hot', 30), '約1,200 ℃：軟らかい'),
            D(plate('hot', 30), '厚さ 250 mm', plate('hot', 12), '粗圧延2台の後：厚さ 38 mm'),
            D(plate('hot', 12, 'tongue'), '先端が舌のように伸びた板', plate('hot', 12), '先端がまっすぐな板'),
            D(plate('hot', 12), '厚さ 38 mm', plate('hot', 4), '7台を通った後：厚さ 3.0 mm'),
            D(A('span', { mark: 'slack' }), 'たるんだ板', A('span', { mark: 'tight' }), '軽く押し上げて、張った板'),
            D(plate('hot', 4), '圧延の直後 約880 ℃', plate('red', 4), '水で冷やした後 約600 ℃'),
            D(plate('red', 4), '長く延びた熱い帯', coil('hot'), '巻いて、運びやすくしたコイル'),
            D(coil('hot'), '巻いたばかりの熱いコイル', coil('dark', 'band'), '帯で縛り、冷ましたコイル')
        ]),
        pltcm: Object.freeze([
            D(coil('dark'), '熱延コイル：厚さ 3.0 mm、黒い', coil('shine'), '冷延コイル：厚さ 0.8 mm、光る'),
            D(coil('dark'), '巻かれたコイル', coil('dark', 'tail'), '先端から、ほどいた板'),
            D(plate('scale', 6, 'gap'), '前のコイルと次のコイル', plate('scale', 6, 'joined'), '溶接して、1本につながった板'),
            D(A('loop', { n: 5 }), '溶接の前：板をためておく', A('loop', { n: 2 }), '溶接の間：ためた板を送り出す'),
            D(plate('scale', 6, 'wave'), '波打った板', plate('scale', 6, 'cracks'), '平らで、さびにひびの入った板'),
            D(plate('scale', 6, 'cracks'), '黒いさびの付いた板', plate('silver', 6), 'さびを落とした、銀色の板'),
            D(plate('silver', 6, 'ragged'), '両端が不ぞろいな板', plate('silver', 6), '注文の幅にそろえた板'),
            D(plate('silver', 9), '厚さ 3.0 mm', plate('silver', 3, 'shine'), '厚さ 0.8 mm：薄く、長くなる'),
            D(coil('shine', 'tail'), '1本につながった板', coil('shine', 'two'), '注文ごとに分けたコイル'),
            D(coil('shine'), '巻き終えたコイル', coil('shine', 'check'), '表面を確かめたコイル')
        ]),
        zrm: Object.freeze([
            D(plate('silver', 10), 'ステンレスの板：厚さ 3.0 mm', plate('silver', 2, 'shine'), '薄い板：厚さ 0.4 mm'),
            D(coil('shine', 'floor'), '床に置かれたコイル', coil('shine', 'reel'), 'リールに差し込んだコイル'),
            D(coil('shine'), '巻かれたコイル', coil('shine', 'tail'), '先端をはがして、送り出した板'),
            D(A('rolls', { mark: 'bent' }), '細いロールだけ：曲がってしまう', A('rolls', { mark: 'held' }), '18本で支える：まっすぐ押せる'),
            D(plate('silver', 10), '1回目の前：厚さ 3.0 mm', plate('silver', 7), '1回目の後：厚さ 2.05 mm'),
            D(plate('silver', 7), '1回目の後：厚さ 2.05 mm', plate('silver', 2, 'shine'), '5回目の後：厚さ 0.4 mm'),
            D(plate('silver', 4, 'wave'), '形が乱れると、波打つ', plate('silver', 4), '形を直した、平らな板'),
            D(A('rolls', { mark: 'worn' }), '傷んだロール', A('rolls', { mark: 'new' }), '磨いたロール'),
            D(coil('shine', 'reel'), 'リールに巻いたコイル', coil('shine', 'floor'), '外して、重さを量ったコイル')
        ]),
        cgl: Object.freeze([
            D(coil('shine'), '冷延コイル：硬くて、さびやすい', coil('zinc'), 'めっきコイル：軟らかく、さびにくい'),
            D(plate('silver', 4, 'gap'), '前のコイルと次のコイル', plate('silver', 4, 'joined'), '溶接して、1本につながった板'),
            D(A('loop', { n: 2 }), '溶接の後：板が減っている', A('loop', { n: 5 }), '速く送って、ため直した板'),
            D(plate('silver', 4, 'oil'), '圧延の油が残った板', plate('silver', 4, 'shine'), '油を落とした、きれいな板'),
            D(A('bend', { mark: 'hard' }), '硬い板：曲げると割れやすい', A('bend', { mark: 'soft' }), '約800 ℃に加熱した後：曲げやすい'),
            D(A('section', { coat: '' }), '断面：鋼だけの板', A('section', { coat: 'zinc' }), '断面：両面に亜鉛の膜'),
            D(A('section', { coat: 'zinc' }), 'GI：亜鉛の膜', A('section', { coat: 'alloy' }), 'GA：亜鉛と鉄が混ざった膜'),
            D(plate('zinc', 4, 'wave'), '少し波のある板', plate('zinc', 4), '平らで、肌のそろった板'),
            D(A('section', { coat: 'zinc' }), '断面：亜鉛の膜', A('section', { coat: 'film' }), '断面：外側に薄い保護膜（緑）'),
            D(coil('zinc', 'tail'), '1本につながった板', coil('zinc', 'two'), '調べて、切り分けたコイル')
        ])
    });

    global.ZRM.MATERIAL_STORY = MATERIAL_STORY;
    global.ZRM.MATERIAL_CHANGES = MATERIAL_CHANGES;
})(window);
