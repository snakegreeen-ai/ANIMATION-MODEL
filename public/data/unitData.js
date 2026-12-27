/**
 * V20 単位の変換
 * 単位は [id, 表示, k]。k は、その単位の1が、先頭の単位でいくつになるか。
 * 倍率だけで表せない単位（急峻度・温度）は、k の代わりに { to: 先頭の単位へ, from: 先頭の単位から } を置く
 * ton は重量トン（1,000 kgf）、kg は重量キログラム（kgf）。1 kgf = 9.80665 N（標準重力加速度による定義値）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const G = 9.80665;
    const ZINC = 7.14;                            // 亜鉛の密度（g/cm³）。厚さ1 μm が片面 7.14 g/m² になる
    const WAVE = Math.PI * Math.PI / 4 * 10;      // 急峻度 1 % の正弦波の伸び差率（I-unit）。ΔL/L = (π·λ/2)²

    const Q = function (id, group, name, units, rows, say) {
        return Object.freeze({
            id: id, group: group, name: name, say: say, rows: Object.freeze(rows),
            units: Object.freeze(units.map(function (u) {
                const k = u[2];
                const own = typeof k === 'object';
                return Object.freeze({ id: u[0], label: u[1], to: own ? k.to : function (v) { return v * k; }, from: own ? k.from : function (v) { return v / k; } });
            }))
        });
    };
    // 波の高さに負の値は無い。絶対零度より低い温度も無い。どちらも NaN にして、結果を出さない
    const steep = { to: function (v) { return v >= 0 ? WAVE * v * v : NaN; }, from: function (v) { return Math.sqrt(v / WAVE); } };
    const warm = function (v) { return v >= -273.15 - 1e-9 ? v : NaN; };
    const fahrenheit = { to: function (v) { return warm((v - 32) / 1.8); }, from: function (v) { return warm(v) * 1.8 + 32; } };
    const kelvin = { to: function (v) { return warm(v - 273.15); }, from: function (v) { return warm(v) + 273.15; } };

    const BASIC = '力・張力・圧力・速度';
    const MORE = '鉄鋼設備で使う、ほかの単位';
    // rows は早見表に出す値。単位が2つの量は両方の向きに使い、3つ以上の量は先頭の単位の値
    const UNITS = Object.freeze([
        Q('force', BASIC, '荷重', [['kN', 'kN', 1], ['ton', 'ton', G]], [1, 10, 100, 500, 1000, 2000], 'ロールが板を押しつぶす力などに使います。'),
        Q('line', BASIC, '線荷重', [['kN/mm', 'kN/mm', 1], ['ton/mm', 'ton/mm', G]], [0.1, 0.5, 1, 2, 5, 10], '線荷重 = 荷重 ÷ 板幅。幅の違う板でも、つぶす力の強さを比べられます。ミル剛性（ton/mm）の換算も同じです。'),
        Q('tension', BASIC, '張力', [['kN', 'kN', 1], ['ton', 'ton', G]], [1, 5, 10, 20, 50, 100], '板全体を引っ張る力です。'),
        Q('stress', BASIC, '単位張力（ユニット張力）', [['N/mm2', 'N/mm²', 1], ['kg/mm2', 'kg/mm²', G]], [1, 5, 10, 20, 50, 100], '単位張力 = 張力 ÷（板幅 × 板厚）。1 N/mm² は 1 MPa と同じです。材料の強さや変形抵抗の換算も同じです。'),
        Q('pressure', BASIC, '圧力', [['MPa', 'MPa', 1], ['kg/cm2', 'kg/cm²', G / 100]], [1, 5, 10, 50, 100, 300], '油圧・空気圧・水圧に使います。1 MPa は約 10 kg/cm² です。'),
        Q('speed', BASIC, '速度', [['mpm', 'mpm（m/min）', 1], ['m/s', 'm/s', 60], ['mm/s', 'mm/s', 0.06], ['km/h', 'km/h', 1000 / 60]], [1, 10, 60, 100, 300, 600, 1000, 1500], 'mpm は1分間に進むメートル数です。60 mpm で、1秒に1 m 進みます。'),
        Q('flatness', MORE, '平坦度（I-unit）', [['I', 'I-unit', 1], ['steep', '急峻度 %', steep], ['strain', '伸び差率 ×10⁻⁵', 1]], [1, 5, 10, 20, 50, 100, 200], '1 I-unit は、板の幅方向で長さが10万分の1だけ違うことです。急峻度は「波の高さ ÷ 波の長さ」。波をきれいな正弦波とみなした換算で、I-unit は急峻度の2乗に比例します。'),
        Q('coating', MORE, 'めっき付着量（亜鉛・片面）', [['um', 'μm（厚さ）', 1], ['g/m2', 'g/m²', 1 / ZINC]], [5, 10, 20, 45, 60, 100], '密度を純亜鉛の 7.14 g/cm³ とした換算です。両面の合計で書かれた付着量は、先に片面の値へ直してください。GA は合金の密度が違うため、目安です。'),
        Q('torque', MORE, 'トルク', [['kN·m', 'kN·m', 1], ['ton·m', 'ton·m', G], ['kg·m', 'kg·m', G / 1000]], [0.1, 1, 10, 50, 100, 500], '圧延機やリールを回す力です。'),
        Q('power', MORE, '動力', [['kW', 'kW', 1], ['PS', 'PS（仏馬力）', 0.73549875], ['HP', 'HP（英馬力）', 0.745699872]], [1, 10, 100, 500, 1000, 5000], 'モーターの出力に使います。古い銘板には馬力で書かれていることがあります。'),
        Q('length', MORE, '板厚・長さ', [['mm', 'mm', 1], ['um', 'μm', 0.001], ['inch', 'インチ', 25.4]], [0.001, 0.01, 0.1, 0.5, 1, 3, 25.4], '1 μm は 0.001 mm で、現場では「ミクロン」とも呼びます。'),
        Q('rotation', MORE, '回転速度', [['rpm', '回転/分（rpm）', 1], ['rps', '回転/秒', 60], ['rad/s', 'rad/s', 30 / Math.PI]], [1, 10, 60, 100, 500, 1000, 1500], 'モーターやロールの回る速さです。rad/s は、トルクと掛けて動力を求める時に使います。'),
        Q('flow', MORE, '流量', [['L/min', 'L/min', 1], ['m3/h', 'm³/h', 1000 / 60], ['L/s', 'L/s', 60]], [1, 10, 60, 100, 1000, 5000], 'クーラント・冷却水・作動油の量に使います。'),
        Q('gas', MORE, 'ガス圧・真空', [['kPa', 'kPa', 1], ['mmAq', 'mmAq（mmH₂O）', G / 1000], ['Torr', 'Torr（mmHg）', 101.325 / 760], ['mbar', 'mbar', 0.1]], [0.01, 0.1, 1, 5, 10, 101.325], '炉の圧力、燃料ガス、真空脱ガスに使います。101.325 kPa が標準の大気圧です。大気圧との差（ゲージ圧）と、真空を0とする値（絶対圧）を混ぜないでください。'),
        Q('temperature', MORE, '温度', [['C', '℃', { to: warm, from: warm }], ['F', '℉', fahrenheit], ['K', 'K', kelvin]], [0, 20, 100, 460, 800, 1200, 1500], '460 ℃は亜鉛ポット、1,200 ℃は加熱炉、1,500 ℃は溶鋼のおおよその温度です。')
    ]);
    const find = function (list, id) { return list.find(function (x) { return x.id === id; }); };

    /** 変換する。知らない量・単位や、数値でない値、あり得ない値は NaN */
    function convert(quantity, value, from, to) {
        const q = find(UNITS, quantity);
        const a = q && find(q.units, from);
        const b = q && find(q.units, to);
        return a && b && typeof value === 'number' && isFinite(value) ? b.from(a.to(value)) : NaN;
    }

    global.ZRM.units = Object.freeze({
        LIST: UNITS, convert: convert,
        NOTE: 'ton は 1,000 kg の物に掛かる重力（重量トン）、kg は重量キログラム（kgf）です。1 ton = 9.80665 kN、1 kg = 9.80665 N で計算します。早見表は有効数字5桁です。'
    });
})(window);
