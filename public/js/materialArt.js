/**
 * V34 材料の絵（自作の線画）。変身絵巻の8枚と、見学の「入る前 → 出た後」の小さな絵を描く
 * 画像ファイルは使わない。文字の色と枠は style.css の変数に合わせるので、黒・白のどちらの画面でも見える
 * 絵の指定は src/data/materialStoryData.js にだけ書く。知らない指定は null を返し、画面には文字だけを出す
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // 色の付け方。@ は、絵ごとの通し番号に置き換える（同じ名前が画面に2つあると、隠れた方を見に行って色が消えるため）
    const DEFS = '<defs>' +
        '<linearGradient id="@hot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".45" stop-color="#ffb02e"/><stop offset="1" stop-color="#ee5a1c"/></linearGradient>' +
        '<linearGradient id="@slab" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb545"/><stop offset="1" stop-color="#d9431a"/></linearGradient>' +
        '<linearGradient id="@dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d8792"/><stop offset=".35" stop-color="#4c555f"/><stop offset="1" stop-color="#2d343c"/></linearGradient>' +
        '<linearGradient id="@shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#c3ced8"/><stop offset=".6" stop-color="#8b99a7"/><stop offset="1" stop-color="#66747f"/></linearGradient>' +
        '<linearGradient id="@zinc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#cfe3ee"/><stop offset="1" stop-color="#83a5b8"/></linearGradient>' +
        '<linearGradient id="@pot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4b5662"/><stop offset=".4" stop-color="#8593a1"/><stop offset="1" stop-color="#3e4852"/></linearGradient>' +
        '<radialGradient id="@glow"><stop offset="0" stop-color="#ffd36b" stop-opacity=".85"/><stop offset="1" stop-color="#ff8a1c" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="@race"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#ffe27a"/><stop offset="1" stop-color="#ff8a1c" stop-opacity="0"/></radialGradient></defs>';
    let serial = 0;
    const text = function (x, y, cls, s, anchor) { return '<text x="' + x + '" y="' + y + '" class="' + cls + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + '>' + s + '</text>'; };
    /** 決まった並びの乱数（何度描いても同じ絵にする） */
    const dice = function (seed) { let s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
    const rock = function (x, y, r, color, rnd) {
        const p = [];
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3; const q = r * (0.78 + 0.3 * rnd()); p.push((x + q * Math.cos(a)).toFixed(1) + ',' + (y + q * 0.85 * Math.sin(a)).toFixed(1)); }
        return '<polygon class="art-o" points="' + p.join(' ') + '" fill="' + color + '"/><path d="M' + (x - r * 0.4) + ' ' + (y - r * 0.3) + 'l' + r * 0.5 + ' ' + -r * 0.2 + '" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round"/>';
    };
    const pile = function (cx, base, colors, seed) {
        const rnd = dice(seed);
        let s = '';
        [2, 3, 4].forEach(function (n, row) { for (let i = 0; i < n; i++) s += rock(cx + (i - (n - 1) / 2) * 36, base - (2 - row) * 27, 21, colors[Math.floor(rnd() * colors.length)], rnd); });
        return s;
    };
    /** 横に寝かせたコイル。端面に巻きの線を出す */
    const coil = function (cx, cy, r, fill, len) {
        let s = '<path class="art-o" fill="url(#@' + fill + ')" d="M' + cx + ' ' + (cy - r) + 'h' + len + 'a' + r * 0.42 + ' ' + r + ' 0 0 1 0 ' + r * 2 + 'h' + -len + 'z"/><ellipse class="art-o" cx="' + cx + '" cy="' + cy + '" rx="' + r * 0.42 + '" ry="' + r + '" fill="url(#@' + fill + ')"/>';
        for (let k = 0.88; k > 0.42; k -= 0.11) s += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r * 0.42 * k + '" ry="' + r * k + '" fill="none" stroke="#1a222b" stroke-opacity=".5" stroke-width="1.6"/>';
        return s + '<ellipse class="art-o" cx="' + cx + '" cy="' + cy + '" rx="' + r * 0.15 + '" ry="' + r * 0.36 + '" fill="#12171e"/>';
    };
    const ladle = function (cx, y) {
        return '<circle cx="' + cx + '" cy="' + (y + 8) + '" r="100" fill="url(#@glow)"/><path class="art-o" fill="url(#@pot)" d="M' + (cx - 74) + ' ' + y + 'l12 100q62 20 124 0l12 -100z"/><rect class="art-o" x="' + (cx - 88) + '" y="' + (y + 34) + '" width="176" height="13" rx="5" fill="#59656f"/><ellipse class="art-o" cx="' + cx + '" cy="' + y + '" rx="74" ry="19" fill="url(#@hot)"/>';
    };


    // ---- 変身絵巻の8枚（350 × 244） ----
    const STORY = {
        ore: function () { return pile(100, 190, ['#a4472f', '#b9593b', '#8c3a29'], 7) + pile(252, 190, ['#343a42', '#4a525c', '#272c33'], 11) + text(100, 236, 'art-say', '鉄鉱石', 'middle') + text(252, 236, 'art-say', '石炭', 'middle'); },
        iron: function () { return ladle(212, 112) + '<path class="art-o" fill="url(#@hot)" d="M34 66h72q44 0 60 44l-20 5q-12 -25 -42 -25h-70z"/><path class="art-o" fill="#6a5848" d="M34 90h70q14 0 22 8l-6 12h-86z"/>'; },
        steel: function () { return '<circle cx="175" cy="135" r="112" fill="url(#@glow)"/><path class="art-o" fill="url(#@pot)" d="M130 72l-42 48v78q0 32 44 38h86q44 -6 44 -38v-78l-42 -48z"/><path class="art-o" fill="#8a5a44" d="M140 84l-36 42v70q0 24 34 27h74q34 -3 34 -27v-70l-36 -42z"/><path fill="url(#@hot)" d="M104 158q36 -13 71 0t71 0v38q0 24 -34 27h-74q-34 -3 -34 -27z"/><rect class="art-o" x="168" y="36" width="14" height="88" fill="#c9d4de"/><path d="M175 128v18M165 128l-8 16M185 128l8 16" stroke="#8fd0ff" stroke-width="4" stroke-linecap="round"/><text x="194" y="54" class="art-say">酸素</text>'; },
        slab: function () { return '<ellipse cx="170" cy="150" rx="160" ry="70" fill="url(#@glow)"/><path class="art-o" fill="#ffd27a" d="M34 128l70 -44h212l-70 44z"/><path class="art-o" fill="url(#@slab)" d="M34 128h212v58h-212z"/><path class="art-o" fill="#c23c17" d="M246 128l70 -44v58l-70 44z"/><path d="M22 128v58M16 128h12M16 186h12" class="art-lead"/><text x="60" y="216" class="art-say">辞書を何冊も重ねた厚さ</text>'; },
        hot: function () { return coil(118, 138, 86, 'dark', 132); },
        cold: function () { return coil(118, 138, 86, 'shine', 132); },
        zinc: function () { return '<path class="art-o" fill="url(#@zinc)" d="M30 92l66 -48h224l-66 48z"/><path class="art-o" fill="#e6f4fb" d="M30 92h224v7h-224z"/><circle class="art-o" cx="178" cy="172" r="60" fill="var(--bg-raised)"/><clipPath id="@lens"><circle cx="178" cy="172" r="58"/></clipPath><g clip-path="url(#@lens)"><rect x="110" y="152" width="136" height="42" fill="#7d8b98"/><rect x="110" y="138" width="136" height="14" fill="#cfe9f7"/><rect x="110" y="194" width="136" height="14" fill="#cfe9f7"/></g><path class="art-lead" d="M150 100l10 16"/><text x="178" y="180" text-anchor="middle" style="font-size:18px;font-weight:700;fill:#fff">鋼</text><text x="250" y="150" class="art-say">亜鉛</text><text x="250" y="212" class="art-say">亜鉛</text>'; },
        goods: function () { return '<rect class="art-o" x="190" y="82" width="134" height="112" fill="#d9c9a8"/><path class="art-o" fill="#3d8bd4" d="M28 176q0 -24 30 -28l30 -4 28 -34q8 -8 22 -8h44q14 0 22 10l24 32q22 2 22 32v12h-222z"/><path class="art-o" fill="#d5ecfb" d="M102 142l22 -26q5 -5 13 -5h10v31zM156 111h22q9 0 14 7l16 24h-52z"/><circle class="art-o" cx="80" cy="190" r="22" fill="#262c33"/><circle cx="80" cy="190" r="9" fill="#c3ced8"/><circle class="art-o" cx="202" cy="190" r="22" fill="#262c33"/><circle cx="202" cy="190" r="9" fill="#c3ced8"/><rect class="art-o" x="264" y="100" width="70" height="110" rx="6" fill="url(#@zinc)"/><circle class="art-o" cx="299" cy="162" r="23" fill="#2f3b47"/><circle cx="299" cy="162" r="14" fill="#7fb6da"/><circle cx="279" cy="114" r="4" fill="#33404c"/><path class="art-o" fill="#b4553a" d="M176 84l58 -46 66 0 34 46z"/><path d="M196 84l50 -46M222 84l40 -46M252 84l26 -46M284 84l6 -46" stroke="#0c1015" stroke-opacity=".5" stroke-width="2"/>'; }
    };

    // ---- 入る前 → 出た後の小さな絵（150 × 84） ----
    /** 表面の色 [上の面, 手前の面] */
    const SKIN = Object.freeze({
        scale: ['#4c555f', '#2d343c'], cold: ['#8b949d', '#5d666f'], hot: ['#ffd27a', '#f07a24'], red: ['#d4553a', '#9c3320'],
        silver: ['#dbe3ea', '#8b99a7'], zinc: ['#d8edf8', '#83a5b8'], cracked: ['#4c555f', '#2d343c']
    });
    const poly = function (p, fill) { return '<path class="art-o" fill="' + fill + '" d="' + p + '"/>'; };
    const lines = function (d, color, w) { return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round"/>'; };
    const dots = function (n, seed, x0, x1, y0, y1, r, color) {
        const rnd = dice(seed);
        let s = '';
        for (let i = 0; i < n; i++) s += '<circle cx="' + (x0 + (x1 - x0) * rnd()).toFixed(1) + '" cy="' + (y0 + (y1 - y0) * rnd()).toFixed(1) + '" r="' + r + '" fill="' + color + '"/>';
        return s;
    };
    const skinOf = function (o) { return Object.prototype.hasOwnProperty.call(SKIN, o.skin) ? SKIN[o.skin] : SKIN.silver; };
    const small = function (inner, k, x, y) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' + inner + '</g>'; };
    /** 斜めから見た板。t: 厚さ(px)、mark: 表面や形の様子 */
    const plate = function (o) {
        const c = skinOf(o);
        const t = o.t;
        const y = 58 - t / 2;
        const m = o.mark;
        let s = '';
        if (m === 'wave') {
            const e = function (dx, dy) { return 'M' + (10 + dx) + ' ' + (y + dy) + 'q12 -12 25 0t25 0t25 0t25 0'; };
            return poly(e(0, 0) + 'l28 -28q-12 -12 -25 0t-25 0t-25 0t-25 0z', c[0]) + lines(e(0, t / 2), c[1], t);
        }
        if (m === 'tongue') return poly('M8 ' + y + 'h84q34 -6 30 -16t-4 -12h-82z', c[0]) + poly('M8 ' + y + 'h84q34 -6 31 -20v' + t + 'q2 14 -31 20h-84z', c[1]);
        if (m === 'ragged') return poly('M10 ' + y + 'l9 3l12 -4l11 5l13 -4l12 4l12 -5l13 4l18 -2l28 -28l-10 -4l-13 4l-12 -4l-12 5l-13 -5l-12 4l-28 0z', c[0]) + lines('M16 ' + (y - 5) + 'h98M34 ' + (y - 23) + 'h98', '#ff6a4d', 1.8);
        if (m === 'gap') return poly('M6 ' + y + 'h54l26 -26h-54zM74 ' + y + 'h46l26 -26h-46z', c[0]) + poly('M6 ' + y + 'h54v' + t + 'h-54zM74 ' + y + 'h46v' + t + 'h-46z', c[1]);
        s = poly('M10 ' + y + 'h100l28 -28h-100z', c[0]) + poly('M10 ' + y + 'h100v' + t + 'h-100z', c[1]) + poly('M110 ' + y + 'l28 -28v' + t + 'l-28 28z', c[1]);
        if (m === 'joined') s += lines('M60 ' + (y + t) + 'v' + -t + 'l28 -28', '#ff3b30', 3.5);
        if (m === 'cracks') s += lines('M28 ' + (y - 2) + 'l8 -9l-3 -7l9 -8M52 ' + (y - 2) + 'l6 -10l8 -4l4 -10M80 ' + (y - 2) + 'l9 -8l-1 -8l10 -8M104 ' + (y - 2) + 'l6 -8l10 -6l4 -9', '#dbe3ea', 1.8);
        if (m === 'oil') s += dots(16, 5, 40, 108, y - 24, y - 4, 3, '#c8922e');
        if (m === 'rough') s += dots(44, 9, 38, 110, y - 25, y - 3, 1.5, '#4f6474');
        if (m === 'shine') s += lines('M52 ' + (y - 6) + 'l16 -16M62 ' + (y - 6) + 'l16 -16', '#ffffff', 3);
        if (m === 'cut') s += lines('M42 ' + (y + t + 5) + 'v' + -(t + 5) + 'l28 -28M80 ' + (y + t + 5) + 'v' + -(t + 5) + 'l28 -28', '#ff6a4d', 2.5);
        return s;
    };
    /** コイル。fill: hot | red | dark | shine | zinc、mark: そばに添える物 */
    const roll = function (o) {
        const fill = ['hot', 'dark', 'shine', 'zinc'].indexOf(o.fill) >= 0 ? o.fill : 'dark';
        const c = coil(118, 138, 86, fill, 132);
        const m = o.mark;
        if (m === 'two') return small(c, 0.27, -8, 20) + small(c, 0.27, 66, 20);
        let s = small(c, 0.36, 12, -8);
        if (m === 'tail') s = lines('M56 11H146', '#8b99a7', 5) + s;
        if (m === 'reel') s = '<rect class="art-o" x="104" y="36" width="40" height="13" fill="#4f7fa8"/><rect class="art-o" x="126" y="24" width="20" height="52" fill="#3d647d"/>' + s;
        if (m === 'floor') s += lines('M22 76H132', '#8d9aa4', 3);
        if (m === 'check') s += '<circle class="art-o" cx="122" cy="62" r="14" fill="#1c8a57"/>' + lines('M115 62l5 6l9 -11', '#ffffff', 3);
        if (m === 'band') s += lines('M76 11q14 30 0 62', '#f2a93b', 4);
        return s;
    };
    /** 鍋に入った、溶けた鉄や鋼。n: 不純物の粒の数 */
    const pot = function (o) {
        const n = Math.max(0, Math.min(40, Number(o.n) || 0));
        let s = '<path class="art-o" fill="url(#@pot)" d="M34 12l7 62h68l7 -62z"/><path fill="url(#@hot)" d="M41 24l5 44h58l5 -44z"/>';
        if (o.mark === 'slag') s += '<path fill="#8a5a34" d="M40 16l2 14h66l2 -14z"/>';
        s += dots(n, 7, 50, 100, 32, 63, o.mark === 'gas' ? 3.4 : 2.6, o.mark === 'gas' ? '#ffffff' : '#3b2417');
        return s + '<path class="art-o" fill="none" d="M34 12l7 62h68l7 -62z"/>';
    };
    const heap = function (o) {
        const key = Object.prototype.hasOwnProperty.call(HEAPS, o.of) ? o.of : 'ore';
        return HEAPS[key].map(function (c, i, a) { return small(pile(100, 190, c, 7 + i * 4), a.length > 1 ? 0.5 : 0.66, a.length > 1 ? -12 + i * 74 : 8, a.length > 1 ? -28 : -58); }).join('');
    };
    const HEAPS = Object.freeze({
        ore: [['#a4472f', '#b9593b', '#8c3a29']], coal: [['#343a42', '#4a525c', '#272c33']],
        coke: [['#6d757e', '#838c95', '#59616a']], hotcoke: [['#ff9d3c', '#f07a24', '#ffc65a']],
        orecoal: [['#a4472f', '#b9593b', '#8c3a29'], ['#343a42', '#4a525c', '#272c33']],
        orecoke: [['#a4472f', '#b9593b', '#8c3a29'], ['#6d757e', '#838c95', '#59616a']]
    });
    /** ためた板。n: 折り返しの段数 */
    const loop = function (o) {
        const n = Math.max(1, Math.min(5, Math.round(Number(o.n) || 1)));
        const gap = 13;
        const y0 = 42 - (n - 1) * gap / 2;
        let d = 'M8 ' + y0 + 'H124';
        for (let i = 1; i < n; i++) d += (i % 2 ? 'a6.5 6.5 0 0 1 0 13H26' : 'a6.5 6.5 0 0 0 0 13H124');
        return lines(d, '#4aa3df', 5);
    };
    /** 板の断面を拡大した絵。coat: '' | zinc | alloy | film */
    const section = function (o) {
        const edge = o.coat === 'alloy' ? '#a9a48f' : '#cfe9f7';
        let s = '<rect class="art-o" x="14" y="28" width="122" height="30" fill="#7d8b98"/><text x="75" y="48" text-anchor="middle" class="art-in">鋼</text>';
        if (o.coat) s += '<rect class="art-o" x="14" y="18" width="122" height="10" fill="' + edge + '"/><rect class="art-o" x="14" y="58" width="122" height="10" fill="' + edge + '"/>';
        if (o.coat === 'alloy') s += dots(26, 3, 18, 132, 20, 26, 1.6, '#5d666f') + dots(26, 4, 18, 132, 60, 66, 1.6, '#5d666f');
        if (o.coat === 'film') s += '<rect x="14" y="11" width="122" height="6" fill="#4cc38a"/><rect x="14" y="69" width="122" height="6" fill="#4cc38a"/>';
        return s;
    };
    /** 板の張り。mark: slack | tight */
    const span = function (o) {
        const roller = function (x, y) { return '<circle class="art-o" cx="' + x + '" cy="' + y + '" r="11" fill="#8b99a7"/>'; };
        const slack = o.mark === 'slack';
        return roller(20, 45) + roller(130, 45) + (slack ? '' : roller(75, 41)) + lines(slack ? 'M6 32H26Q75 88 124 32H144' : 'M6 32H26L68 28H82L124 32H144', '#ffb02e', 6);
    };
    /** 曲げてみた板。mark: hard | soft */
    const bend = function (o) {
        return o.mark === 'soft' ? lines('M20 66H60Q82 66 82 44V14', '#c3ced8', 10) + lines('M104 30l10 10l20 -24', '#4cc38a', 5)
            : lines('M20 62L78 50', '#8b99a7', 10) + lines('M84 40L112 14', '#8b99a7', 10) + lines('M76 34l6 8l-4 6l8 5', '#ff6a4d', 3) + lines('M118 44l16 16M134 44l-16 16', '#ff6a4d', 5);
    };
    /** ロール。mark: bent（細いロールだけ）| held（支えあり）| worn | new */
    const rolls = function (o) {
        const bar = function (y, h, fill) { return '<rect class="art-o" x="14" y="' + y + '" width="122" height="' + h + '" rx="3" fill="' + fill + '"/>'; };
        if (o.mark === 'bent') return lines('M12 26Q75 48 138 26', '#8b99a7', 10) + lines('M14 46H136', '#ffb02e', 4) + lines('M12 66Q75 44 138 66', '#8b99a7', 10);
        if (o.mark === 'held') return bar(4, 18, 'url(#@shine)') + bar(23, 10, '#a9b6c2') + bar(34, 6, '#e6edf3') + lines('M8 42H142', '#ffb02e', 3) + bar(44, 6, '#e6edf3') + bar(51, 10, '#a9b6c2') + bar(62, 18, 'url(#@shine)');
        const worn = o.mark === 'worn';
        return bar(26, 32, worn ? '#8b949d' : 'url(#@shine)') + lines('M4 42H14M136 42H146', '#8b99a7', 12) + (worn ? lines('M34 32l10 16M58 30l-5 20M80 34l14 14M112 30l-6 22', '#3b444d', 2.5) : '');
    };
    /** 長くつながった鋳片と、切り分けたスラブ */
    const strand = function (o) {
        const one = function (x, w) { return poly('M' + x + ' 46l16 -14h' + w + 'l-16 14z', '#ffd27a') + poly('M' + x + ' 46h' + w + 'v16h' + -w + 'z', '#f07a24') + poly('M' + (x + w) + ' 46l16 -14v16l-16 14z', '#c23c17'); };
        return o.mark === 'cut' ? one(4, 32) + one(52, 32) + one(100, 32) : one(-20, 150);
    };
    const KINDS = Object.freeze({ plate: plate, coil: roll, pot: pot, heap: heap, loop: loop, section: section, span: span, bend: bend, rolls: rolls, strand: strand });

    /** 絵の文字列を、画面に置ける svg にする。inner は、このファイルの中で組み立てた物だけを渡す */
    function wrap(b, inner) {
        serial += 1;
        const box = document.createElement('template');
        box.innerHTML = '<svg viewBox="' + b.join(' ') + '" class="material-art" aria-hidden="true" focusable="false">' + (DEFS + inner).replace(/@/g, 'art' + serial + '-') + '</svg>';
        return box.content.firstChild;
    }
    const toSvg = function (w, h, inner) { return wrap([0, 0, w, h], inner); };
    const own = function (o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); };
    global.ZRM.materialArt = Object.freeze({
        dice: dice,
        /** 断面図（sectionArt.js）と共用。b: [x, y, 幅, 高さ] */
        wrap: wrap,
        /** 変身絵巻の1枚。知らない名前は null */
        story: function (key) { return own(STORY, key) ? toSvg(350, 244, STORY[key]()) : null; },
        /** 前後の小さな絵の1枚。spec: { kind, … }。知らない種類は null。厚さは 1〜40 px に収める */
        small: function (spec) {
            if (!spec || !own(KINDS, spec.kind)) return null;
            const t = Number(spec.t);
            return toSvg(150, 84, KINDS[spec.kind](Object.assign({}, spec, { t: isFinite(t) && t > 0 ? Math.max(1, Math.min(40, t)) : 6 })));
        }
    });
})(window);
