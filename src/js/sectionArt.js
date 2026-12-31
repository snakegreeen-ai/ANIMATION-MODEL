/**
 * V35 工程の断面図と、大きさ比べの絵（自作の線画）。色の定義と svg への変換は materialArt.js と共用する
 * 絵の中には番号だけを置き、説明の文は src/data/sectionFigureData.js に書く（狭い画面でも文が読めるように）
 * 各関数は { box: [x, y, 幅, 高さ], body: 絵の文字列 } を返す
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const dice = global.ZRM.materialArt.dice;
    const FLOW = '#5fbcf0';
    const HOT = '#ffb02e';
    const box = function (x, y, w, h, fill, r) { return '<rect class="art-o" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) + '" fill="' + fill + '"/>'; };
    const shape = function (d, fill) { return '<path class="art-o" d="' + d + '" fill="' + fill + '"/>'; };
    const line = function (d, color, w, dash) { return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'; };
    const ball = function (x, y, r, fill) { return '<circle class="art-o" cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>'; };
    const word = function (x, y, s, cls, anchor) { return '<text x="' + x + '" y="' + y + '" class="' + (cls || 'fig-word') + '" text-anchor="' + (anchor || 'middle') + '">' + s + '</text>'; };
    /** 矢印。a: 進む向き（度。右が0、下が90） */
    const arrow = function (x, y, len, a, color, w) { return '<g transform="translate(' + x + ' ' + y + ') rotate(' + a + ')">' + line('M0 0H' + len + 'M' + (len - 11) + ' -9L' + len + ' 0L' + (len - 11) + ' 9', color, w || 5) + '</g>'; };
    /** ロール。回る向きの矢印付き。cw: 右回り */
    const roll = function (x, y, r, cw) {
        const k = r * 0.62;
        const e = cw ? 1 : -1;
        return ball(x, y, r, '#a9b6c2') + ball(x, y, r * 0.2, '#5d6b79') + line('M' + -k * 0.7 * e + ' ' + -k * 0.7 + 'A' + k + ' ' + k + ' 0 0 ' + (cw ? 1 : 0) + ' ' + k * 0.7 * e + ' ' + -k * 0.7, '#33404c', Math.max(3, r * 0.05)).replace('<path', '<path transform="translate(' + x + ' ' + y + ')"') +
            '<g transform="translate(' + (x + k * 0.7 * e) + ' ' + (y - k * 0.7) + ') rotate(' + (cw ? 45 : 135) + ')">' + line('M-10 -9L0 0L-10 9', '#33404c', Math.max(3, r * 0.05)) + '</g>';
    };

    /** 高炉 */
    function bf() {
        const C = 620;
        // 内側の形 [高さ, 半幅]
        const IN = [[150, 118], [215, 118], [560, 205], [640, 205], [715, 172], [900, 172]];
        const half = function (y) { for (let i = 1; i < IN.length; i++) if (y <= IN[i][0]) { const a = IN[i - 1]; const b = IN[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); } return 172; };
        const shape = function (g) { return 'M' + IN.map(function (p) { return (C - p[1] - g) + ' ' + p[0]; }).join('L') + 'L' + (C - 172 - g) + ' ' + (900 + g) + 'L' + (C + 172 + g) + ' ' + (900 + g) + 'L' + IN.slice().reverse().map(function (p) { return (C + p[1] + g) + ' ' + p[0]; }).join('L') + 'z'; };
        const rnd = dice(23);
        let s = '<clipPath id="@bf"><path d="' + shape(0) + '"/></clipPath>';
        s += '<path class="art-o" d="' + shape(40) + '" fill="#6b7987"/><path class="art-o" d="' + shape(30) + '" fill="#9a6a52"/><path d="' + shape(0) + '" fill="#241d1c"/><g clip-path="url(#@bf)">';
        // 鉱石とコークスの層（中央が低い）。下ほど薄くなり、温まって赤みを帯びる
        let y = 210;
        let ore = true;
        const N = 13;
        for (let i = 0; i < N; i++) {
            const h = ore ? 25 : 21;
            const heat = i / N;
            const fill = ore ? 'rgb(' + Math.round(150 + 70 * heat) + ',' + Math.round(62 + 20 * heat) + ',' + Math.round(44 - 10 * heat) + ')' : 'rgb(' + Math.round(48 + 52 * heat) + ',' + Math.round(52 - 6 * heat) + ',' + Math.round(60 - 28 * heat) + ')';
            s += '<path d="M380 ' + y + 'L' + C + ' ' + (y + 26) + 'L860 ' + y + 'V' + (y + h + 2) + 'L' + C + ' ' + (y + h + 28) + 'L380 ' + (y + h + 2) + 'z" fill="' + fill + '"/>';
            for (let j = 0; j < 17; j++) { const x = C - 200 + j * 25 + rnd() * 8; const yy = y + h / 2 + 26 * (1 - Math.abs(x - C) / 240) + rnd() * 5 - 2; s += '<circle cx="' + x.toFixed(0) + '" cy="' + yy.toFixed(0) + '" r="' + (ore ? 5 : 7) + '" fill="' + (ore ? '#e08a63' : '#8c95a0') + '" fill-opacity=".38"/>'; }
            y += h;
            ore = !ore;
        }
        // 下部：残ったコークスのすき間を、溶けた鉄が滴り落ちる
        s += '<path d="M380 640V545L' + C + ' 420L860 545V900H380z" fill="#4a2c22"/>';
        for (let j = 0; j < 150; j++) { const x = C - 200 + rnd() * 400; const yy = 470 + rnd() * 345; if (yy > 480 + Math.abs(x - C) * 0.52) s += '<circle cx="' + x.toFixed(0) + '" cy="' + yy.toFixed(0) + '" r="' + (8 + rnd() * 5).toFixed(1) + '" fill="#2b2523" stroke="#a5532c" stroke-width="1.5"/>'; }
        // 軟らかくなって溶け始める帯（山形）
        s += '<path d="M400 562L' + C + ' 432L840 562" fill="none" stroke="#ff9d3c" stroke-width="30" stroke-linejoin="round" stroke-opacity=".92"/><path d="M400 562L' + C + ' 432L840 562" fill="none" stroke="#ffe08a" stroke-width="7" stroke-linejoin="round" stroke-dasharray="18 12"/>';
        for (let j = 0; j < 34; j++) { const x = C - 165 + rnd() * 330; const yy = 530 + Math.abs(x - C) * 0.4 + rnd() * 215; if (yy < 800) s += '<path d="M' + x.toFixed(0) + ' ' + yy.toFixed(0) + 'q7 12 0 17q-7 -5 0 -17" fill="#ffcf4d"/>'; }
        s += '<circle cx="' + (C - 150) + '" cy="708" r="62" fill="url(#@race)"/><circle cx="' + (C + 150) + '" cy="708" r="62" fill="url(#@race)"/>';
        // 炉底：スラグ（軽い）と溶けた鉄（重い）
        s += '<rect x="400" y="800" width="440" height="34" fill="#c9782f"/><rect x="400" y="834" width="440" height="70" fill="url(#@hot)"/></g><path class="art-o" d="' + shape(0) + '" fill="none"/>';
        // 炉頂：入れる物
        s += '<path class="art-o" fill="#6b7987" d="M' + (C - 72) + ' 28h144l-34 70v32h-76v-32z"/><path fill="#a4472f" d="M' + (C - 58) + ' 40h58v56h-30z"/><path fill="#3b434c" d="M' + C + ' 40h58l-28 56h-30z"/><path fill="none" stroke="#f2a93b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" d="M' + C + ' 140v42m-11 -11l11 11l11 -11"/>';
        // ガス抜き
        s += '<path class="art-o" fill="#6b7987" d="M' + (C - 128) + ' 152l-62 -60h-64v26h52l50 52z"/>';
        // 羽口と熱風
        [-1, 1].forEach(function (d) {
            const x = C + d * 172;
            s += '<path class="art-o" fill="#8fa0af" d="M' + x + ' 700l' + d * 92 + ' -8v32l' + -d * 92 + ' -8z"/><path d="M' + (C + d * 330) + ' 708h' + -d * 52 + 'm' + d * 12 + ' -11l' + -d * 12 + ' 11l' + d * 12 + ' 11" fill="none" stroke="#ff6a4d" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>';
        });
        // 上へ抜けるガス
        [[-105, 640], [105, 640], [-88, 410], [88, 410]].forEach(function (p) { s += '<path d="M' + (C + p[0]) + ' ' + p[1] + 'q14 -18 0 -36t0 -36m-10 12l10 -12l10 12" fill="none" stroke="#9fdcff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'; });
        // 出銑口
        s += '<path class="art-o" fill="url(#@hot)" d="M' + (C + 168) + ' 862h62l40 34v66h-26v-54l-24 -20h-52z"/><path class="art-o" fill="url(#@pot)" d="M' + (C + 214) + ' 944h88l-10 42h-68z"/><ellipse class="art-o" cx="' + (C + 258) + '" cy="944" rx="44" ry="8" fill="url(#@hot)"/>';
        return { box: [270, 10, 690, 990], body: s };
    }

    /** 転炉 */
    function bof() {
        const rnd = dice(31);
        let s = shape('M196 20h208l-18 74h-172z', '#6b7987') + arrow(300, 88, 48, -90, FLOW, 6).replace('translate(300 88)', 'translate(250 88)') + arrow(350, 88, 48, -90, FLOW, 6);
        s += shape('M222 118L118 232V470Q118 560 220 572H380Q482 560 482 470V232L378 118z', '#6b7987') + shape('M232 128L130 238V468Q130 550 224 560H376Q470 550 470 468V238L368 128z', '#9a6a52');
        s += shape('M244 146L164 246V460Q164 524 236 530H364Q436 524 436 460V246L356 146z', '#2a211f');
        s += '<clipPath id="@bof"><path d="M244 146L164 246V460Q164 524 236 530H364Q436 524 436 460V246L356 146z"/></clipPath><g clip-path="url(#@bof)">';
        s += '<path d="M150 372Q230 344 262 366Q300 424 338 366Q370 344 450 372V540H150z" fill="url(#@hot)"/><path d="M150 346Q220 318 256 340Q300 410 344 340Q380 318 450 346V374Q370 346 338 368Q300 426 262 368Q230 346 150 374z" fill="#c9782f"/><circle cx="300" cy="392" r="70" fill="url(#@race)"/>';
        for (let i = 0; i < 42; i++) s += '<circle cx="' + (175 + rnd() * 250).toFixed(0) + '" cy="' + (386 + rnd() * 130).toFixed(0) + '" r="' + (3 + rnd() * 5).toFixed(1) + '" fill="#fff6d0" fill-opacity=".75"/>';
        [[205, 300], [395, 300], [232, 220], [368, 220]].forEach(function (p) { s += arrow(p[0], p[1], 46, -90, FLOW, 5); });
        s += '</g>' + box(290, 4, 20, 316, '#c9d4de') + line('M300 12V310', '#4aa3df', 5) + line('M300 326V372M288 326L272 366M312 326L328 366', '#8fd0ff', 6);
        [230, 300, 370].forEach(function (x) { s += box(x - 7, 530, 14, 44, '#8fa0af') + arrow(x, 526, 34, -90, '#d9f2ff', 4); });
        return { box: [80, 0, 440, 590], body: s };
    }

    /** 連続鋳造 */
    function caster() {
        let s = shape('M150 6l10 96h120l10 -96z', '#6b7987') + '<path d="M163 24l8 68h98l8 -68z" fill="url(#@hot)"/>' + box(212, 100, 16, 42, '#c9d4de');
        s += shape('M96 128h250l-16 72h-218z', '#9a6a52') + '<path d="M112 146h218l-9 42h-200z" fill="url(#@hot)"/>' + box(214, 196, 14, 52, '#c9d4de');
        // 鋳片：外側（固まった殻）と、まだ溶けている芯
        const R = 'M221 236V330Q221 500 400 506H630';
        s += line(R, '#0c1015', 62).replace(/round/g, 'butt') + line(R, '#d9541f', 57).replace(/round/g, 'butt');
        s += '<path d="M197 236V330Q203 484 400 502L540 506L400 510Q239 506 245 330V236z" fill="#ffe07a"/>';
        s += box(166, 232, 26, 78, '#c77b45', 3) + box(250, 232, 26, 78, '#c77b45', 3) + line('M179 242V300M263 242V300', '#4aa3df', 7);
        // 支えるロールと水
        [[183, 340], [190, 388], [211, 434], [246, 474], [294, 503], [350, 519]].forEach(function (p) { s += ball(p[0] - 2, p[1] + 14, 11, '#a9b6c2'); });
        [[260, 336], [267, 376], [288, 414], [322, 442], [366, 462]].forEach(function (p) { s += ball(p[0] + 4, p[1], 11, '#a9b6c2'); });
        [420, 470, 520, 590].forEach(function (x) { s += ball(x, 464, 11, '#a9b6c2') + ball(x, 548, 11, '#a9b6c2'); });
        [[150, 372, 0], [164, 426, -20], [196, 482, -45], [310, 356, 170], [336, 398, 150], [384, 424, 125]].forEach(function (p) { s += arrow(p[0], p[1], 24, p[2], '#6cc3f5', 4); });
        s += line('M556 440V474', '#8fd0ff', 9) + line('M556 474V538', '#fff3b0', 5) + box(540, 404, 32, 38, '#e0b13a', 3) + arrow(590, 506, 40, 0, '#ffffff', 5);
        return { box: [80, 0, 560, 580], body: s };
    }

    /** 圧延（4段式） */
    function rolling() {
        const Y = 290;
        let s = roll(320, Y - 252, 118, true) + roll(320, Y + 252, 118, false);
        s += '<path class="art-o" d="M20 ' + (Y - 40) + 'H262Q300 ' + (Y - 30) + ' 320 ' + (Y - 14) + 'H620V' + (Y + 14) + 'H320Q300 ' + (Y + 30) + ' 262 ' + (Y + 40) + 'H20z" fill="url(#@slab)"/>';
        s += roll(320, Y - 74, 60, false) + roll(320, Y + 74, 60, true);
        // 縦のしま：同じ重さの区切りが、出側では長くなる
        [60, 110, 160, 210, 260].forEach(function (x) { s += line('M' + x + ' ' + (Y - 37) + 'V' + (Y + 37), '#7c2c10', 2.5); });
        [390, 533].forEach(function (x) { s += line('M' + x + ' ' + (Y - 13) + 'V' + (Y + 13), '#7c2c10', 2.5); });
        s += arrow(70, Y - 64, 46, 0, FLOW, 6) + arrow(440, Y - 40, 130, 0, FLOW, 6) + arrow(320, -136, 48, 90, '#ff6a4d', 8) + arrow(320, 716, 48, -90, '#ff6a4d', 8);
        return { box: [0, -146, 640, 872], body: s };
    }

    /** 酸洗 */
    function pickling() {
        const rnd = dice(17);
        let s = '';
        [[20, 250], [290, 250]].forEach(function (q) { s += shape('M' + q[0] + ' 60h' + q[1] + 'l-18 120h' + (36 - q[1]) + 'z', '#6b7987') + '<path d="M' + (q[0] + 14) + ' 84h' + (q[1] - 28) + 'l-12 84h' + (52 - q[1]) + 'z" fill="' + (q[0] < 100 ? '#d6b84a' : '#6cc3f5') + '" fill-opacity=".8"/>'; });
        s += line('M0 48H30Q145 210 270 48', '#8d9aa4', 13) + line('M0 48H30Q145 210 270 48H290Q415 210 540 48H640', '#2d343c', 9) + line('M150 129Q215 126 270 48H290Q415 210 540 48H640', '#c3ced8', 9);
        [[30, 60], [278, 60], [540, 60]].forEach(function (p) { s += ball(p[0], p[1], 13, '#a9b6c2'); });
        s += line('M578 14V36M596 14V36M614 14V36M578 82V60M596 82V60M614 82V60', '#ff9d3c', 5);
        // 表面の拡大
        s += line('M120 128L36 226M160 128L604 226', '#8d9aa4', 2.5, '7 6') + '<clipPath id="@zoom"><rect x="30" y="226" width="580" height="334" rx="14"/></clipPath><g clip-path="url(#@zoom)"><rect x="30" y="226" width="580" height="150" fill="#d6b84a"/><rect x="30" y="376" width="580" height="190" fill="#8b99a7"/>';
        s += '<path d="M30 326H126L118 350L132 376H30zM144 326H236L228 352L240 376H146L134 350zM254 328H318L312 376H252L242 352zM352 344l44 -6l-6 34l-36 -6zM436 300l38 8l-10 22l-30 -8z" fill="#2d343c" stroke="#0c1015" stroke-width="2"/>';
        for (let i = 0; i < 34; i++) s += '<circle cx="' + (330 + rnd() * 270).toFixed(0) + '" cy="' + (240 + rnd() * 122).toFixed(0) + '" r="' + (3 + rnd() * 5).toFixed(1) + '" fill="#ffffff" fill-opacity=".7"/>';
        s += arrow(130, 262, 78, 88, '#ffffff', 6) + arrow(246, 262, 78, 92, '#ffffff', 6) + arrow(520, 262, 88, 90, '#ffffff', 6) + '</g><rect x="30" y="226" width="580" height="334" rx="14" fill="none" stroke="#8d9aa4" stroke-width="3"/>';
        return { box: [0, 0, 640, 570], body: s };
    }

    /** 焼鈍：炉の中の温度と、鋼の粒 */
    function annealing() {
        let s = box(16, 20, 608, 236, '#6b7987', 8);
        [[28, 260, '#7a2f1c'], [292, 130, '#93401f'], [426, 186, '#28465c']].forEach(function (q) { s += '<rect x="' + q[0] + '" y="32" width="' + q[1] + '" height="212" fill="' + q[2] + '"/>'; });
        const xs = [50, 98, 146, 194, 242, 290, 338, 386, 434, 482, 530, 578];
        const heat = ['#8b99a7', '#a0706a', '#c05b3e', '#e0662c', '#f58a2c', '#ffa63a', '#ffb545', '#ffb545', '#e0862c', '#b5694a', '#9a7a70', '#8b99a7'];
        xs.forEach(function (x, i) { s += line('M' + x + ' 66V212', heat[i], 8); if (i < 11) { const up = i % 2 === 0; s += line(up ? 'M' + x + ' 66a24 24 0 0 1 48 0' : 'M' + x + ' 212a24 24 0 0 0 48 0', heat[i], 8) + ball(x + 24, up ? 66 : 212, 18, '#a9b6c2'); } });
        s += line('M50 212V252M578 212V252', '#8b99a7', 8);
        // 粒の拡大。左から、圧延されたまま → 新しい粒が生まれる → 大きさがそろう
        const lens = [[112, 'a'], [320, 'b'], [528, 'c']];
        lens.forEach(function (q) {
            s += '<clipPath id="@g' + q[1] + '"><circle cx="' + q[0] + '" cy="424" r="92"/></clipPath><g clip-path="url(#@g' + q[1] + ')"><rect x="' + (q[0] - 95) + '" y="326" width="190" height="196" fill="' + (q[1] === 'a' ? '#8b99a7' : q[1] === 'b' ? '#e39a5c' : '#c3ced8') + '"/>';
            if (q[1] !== 'c') for (let r = 0; r < 11; r++) s += line('M' + (q[0] - 120 + r % 2 * 40) + ' ' + (332 + r * 18) + 'q40 -14 80 0t80 0t80 0', '#33404c', 2.5);
            if (q[1] === 'b') { const rnd = dice(5); for (let i = 0; i < 20; i++) { const x = q[0] - 80 + rnd() * 160; const y = 346 + rnd() * 156; s += shape('M' + x.toFixed(0) + ' ' + (y - 13).toFixed(0) + 'l12 6v13l-12 7l-12 -7v-13z', '#ffe0a8'); } }
            if (q[1] === 'c') for (let r = 0; r < 6; r++) for (let k = 0; k < 6; k++) s += '<path d="M' + (q[0] - 105 + k * 42 + r % 2 * 21) + ' ' + (318 + r * 36) + 'l21 12v24l-21 12l-21 -12v-24z" fill="' + ['#c3ced8', '#dbe3ea', '#aebac5'][(r + k * 2) % 3] + '" stroke="#33404c" stroke-width="2.5"/>';
            s += '</g><circle cx="' + q[0] + '" cy="424" r="92" fill="none" stroke="#8d9aa4" stroke-width="4"/>';
        });
        s += arrow(208, 424, 18, 0, '#f2a93b', 6) + arrow(416, 424, 18, 0, '#f2a93b', 6) + line('M74 262L100 326M340 262L326 326M560 262L536 326', '#8d9aa4', 2.5, '7 6');
        return { box: [0, 6, 640, 520], body: s };
    }

    /** 溶融亜鉛めっき */
    function coating() {
        let s = shape('M60 330H580L556 560H84z', '#6b7987') + shape('M80 330H560L540 542H100z', '#9a6a52') + '<path d="M86 356H554L537 534H103z" fill="#b9d3e0"/><path d="M86 356H554" stroke="#eef8fd" stroke-width="5"/>';
        s += line('M96 20L262 462', '#8b99a7', 9) + shape('M52 0H120L236 372H172z', '#5d6b79').replace('/>', ' fill-opacity=".55"/>');
        s += line('M262 462A74 74 0 0 0 404 442V20', '#0c1015', 13) + line('M262 462A74 74 0 0 0 404 442V250', '#dff1fa', 10) + line('M404 250V20', '#ffffff', 7) + line('M96 20L262 462', '#8b99a7', 8);
        s += roll(332, 442, 66, false) + ball(384, 374, 13, '#a9b6c2') + ball(424, 390, 13, '#a9b6c2');
        // 余分な亜鉛が落ちる
        s += line('M394 300V350M414 300V350', '#9cc6da', 8);
        s += shape('M300 262h66l26 11l-26 11h-66z', '#e0b13a') + shape('M508 262h-66l-26 11l26 11h66z', '#e0b13a') + arrow(250, 273, 40, 0, FLOW, 6) + arrow(558, 273, 40, 180, FLOW, 6);
        [70, 110, 150].forEach(function (y) { s += arrow(340, y, 36, 0, '#6cc3f5', 4) + arrow(468, y, 36, 180, '#6cc3f5', 4); });
        // 断面の拡大
        s += line('M412 196L486 176', '#8d9aa4', 2.5, '7 6') + '<circle cx="548" cy="150" r="66" fill="#33404c"/><clipPath id="@skin"><circle cx="548" cy="150" r="64"/></clipPath><g clip-path="url(#@skin)"><rect x="520" y="80" width="56" height="140" fill="#7d8b98"/><rect x="506" y="80" width="14" height="140" fill="#dff1fa"/><rect x="576" y="80" width="14" height="140" fill="#dff1fa"/></g><circle cx="548" cy="150" r="66" fill="none" stroke="#8d9aa4" stroke-width="4"/>' + word(548, 157, '鋼', 'art-in');
        return { box: [30, 0, 600, 570], body: s };
    }

    // ---- 大きさ比べ。どれも、1枚の中では同じ縮尺で描く ----
    /** 高さ：1 m = 4 px */
    function sizeHeight() {
        const G = 440;
        const h = function (m) { return m * 4; };
        let s = line('M10 ' + G + 'H630', '#8d9aa4', 3);
        [25, 50, 75, 100].forEach(function (m) { s += line('M60 ' + (G - h(m)) + 'H630', '#8d9aa4', 1, '3 7') + word(52, G - h(m) + 6, m + ' m', 'fig-word', 'end'); });
        // 人 1.7 m
        s += '<circle cx="100" cy="' + (G - 6) + '" r="1.4" fill="#f2a93b"/>' + line('M100 ' + (G - 4.6) + 'V' + (G - 1), '#f2a93b', 2.2) + line('M100 ' + (G - 34) + 'v18m-5 -6l5 6l5 -6', '#f2a93b', 3) + word(100, G - 42, '人 1.7 m');
        // 転炉 約10 m
        s += shape('M178 ' + (G - h(10)) + 'h24l10 14v18q0 8 -8 8h-28q-8 0 -8 -8v-18z', '#9a6a52') + word(190, G - 52, '転炉 約10 m');
        // 高炉 全体 約100 m（うち、炉の本体 約40 m）
        s += shape('M352 ' + G + 'V' + (G - h(12)) + 'h96V' + G + 'z', '#5d6b79') + shape('M372 ' + (G - h(12)) + 'v-34l-12 -34l18 -84h44l18 84l-12 34v34z', '#9a6a52');
        s += line('M330 ' + G + 'V' + (G - h(68)) + 'M470 ' + G + 'V' + (G - h(68)) + 'M330 ' + (G - h(34)) + 'H470M330 ' + (G - h(68)) + 'H470', '#8fa0af', 5) + line('M386 ' + (G - h(50)) + 'L372 ' + (G - h(98)) + 'H428L414 ' + (G - h(50)), '#e0b13a', 9) + line('M428 ' + (G - h(98)) + 'L510 ' + (G - h(38)) + 'V' + G, '#e0b13a', 9) + word(400, G - h(100) - 10, '高炉 全体で約100 m');
        // 30階建てのビル
        s += box(556, G - h(100), 56, h(100), '#4b5662');
        for (let f = 0; f < 30; f++) s += '<path d="M562 ' + (G - 8 - f * 13.2).toFixed(1) + 'h44" stroke="#ffe9a8" stroke-width="4" stroke-dasharray="7 5"/>';
        return { box: [0, 0, 640, 456], body: s + word(584, G - h(100) - 10, '30階のビル') };
    }
    /** 厚さ：1 mm = 1.4 px */
    function sizeThick() {
        const G = 380;
        let s = line('M10 ' + G + 'H630', '#8d9aa4', 3);
        [[20, 250, 'スラブ', 'url(#@slab)'], [180, 38, '粗圧延の後', '#f58a2c'], [340, 3, '熱延コイル', '#4c555f'], [500, 0.8, '冷延コイル', '#c3ced8']].forEach(function (q) {
            const t = q[1] * 1.4;
            s += (t > 10 ? box(q[0], G - t, 120, t, q[3]) : '<rect x="' + q[0] + '" y="' + (G - t) + '" width="120" height="' + t + '" fill="' + q[3] + '"/>');
            const y = q[1] === 250 ? 200 : G - t - 34;
            s += word(q[0] + 60, y, (q[1] === 3 ? '3.0' : q[1]) + ' mm', q[1] === 250 ? 'fig-dark' : 'fig-big') + word(q[0] + 60, y + 24, q[2], q[1] === 250 ? 'fig-dark-s' : 'fig-word');
        });
        return { box: [0, 16, 640, 376], body: s };
    }
    /** 長さ：1 km = 400 px（幅が変わらないとした計算） */
    function sizeLong() {
        const row = function (y, m, name, color) { return '<rect x="20" y="' + y + '" width="' + Math.max(2, m * 0.4) + '" height="16" fill="' + color + '"/>' + word(20, y - 10, name, 'fig-word', 'start'); };
        let s = row(44, 4.6, 'スラブ 4.6 m（厚さ 250 mm）', '#f58a2c') + row(114, 4.6 * 250 / 3, '熱延コイル 約380 m（厚さ 3.0 mm）', '#8b99a7') + row(184, 4.6 * 250 / 0.8, '冷延コイル 約1,440 m（厚さ 0.8 mm）', '#4aa3df');
        [0, 500, 1000, 1500].forEach(function (m) { s += line('M' + (20 + m * 0.4) + ' 214v10', '#8d9aa4', 2) + word(20 + m * 0.4, 246, m === 0 ? '0' : m.toLocaleString('ja-JP') + ' m', 'fig-word', m === 0 ? 'start' : 'middle'); });
        return { box: [0, 10, 660, 246], body: s + line('M20 214H620', '#8d9aa4', 2) };
    }

    const DRAW = Object.freeze({ bf: bf, bof: bof, caster: caster, rolling: rolling, pickling: pickling, annealing: annealing, coating: coating, sizeHeight: sizeHeight, sizeThick: sizeThick, sizeLong: sizeLong });
    /**
     * 断面図の1枚。art: 絵の名前、marks: 番号を置く場所 [[x, y], …]、first: 最初の番号、label: 読み上げ用の説明。知らない名前は null
     */
    global.ZRM.sectionArt = Object.freeze({
        draw: function (art, marks, first, label) {
            if (typeof art !== 'string' || !Object.prototype.hasOwnProperty.call(DRAW, art)) return null;
            const d = DRAW[art]();
            const r = d.box[2] / 38;
            const nums = (Array.isArray(marks) ? marks : []).map(function (p, i) {
                if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return '';
                return '<circle class="fig-no" cx="' + p[0] + '" cy="' + p[1] + '" r="' + r + '" stroke-width="' + r * 0.16 + '"/><text class="fig-num" x="' + p[0] + '" y="' + (p[1] + r * 0.36) + '" text-anchor="middle" style="font-size:' + (r * 1.15).toFixed(1) + 'px">' + (i + (Number.isInteger(first) ? first : 1)) + '</text>';
            }).join('');
            const svg = global.ZRM.materialArt.wrap(d.box, d.body + nums);
            svg.setAttribute('role', 'img');
            svg.removeAttribute('aria-hidden');
            svg.setAttribute('aria-label', String(label || ''));
            return svg;
        }
    });
})(window);
