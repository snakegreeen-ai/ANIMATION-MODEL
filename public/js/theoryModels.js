/**
 * V20 理論式の計算（圧延・張力・電動機）。画面は持たず、入力の一覧・計算・式の説明だけを置く
 * ・長さは mm、応力は MPa(=N/mm²)、荷重は kN、張力は kN を基本にし、式の中で換算する
 * ・式の書き方：_{下付き} ^{上付き} \frac{分子}{分母} \sqrt{中身}（uiTheory.js が組む）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const E = 206000;                 // 鋼のヤング率（MPa）
    const NU = 0.3;                   // ポアソン比
    const HITCHCOCK = 16 * (1 - NU * NU) / (Math.PI * E);     // ロール偏平の係数（mm²/N）
    const RHO = 7850;                 // 鋼の密度（kg/m³）
    const CORE_D = 508;               // コイル内径（mm）
    const BACK = 0.7;                 // 荷重への張力の効き方。後方張力の重み（前方は 1 - BACK）
    const FLAT_MAX = 10;              // 偏平半径の上限（元の半径の倍率）。超えたら適用範囲の外

    const fmt = function (v, d) { return isFinite(v) ? v.toLocaleString('ja-JP', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).replace(/^-(?=[0.,]*$)/, '') : '-'; };       // 丸めて0になる負の値に、マイナスを付けない

    /** 入力を、決めた範囲の数値にそろえる。数値でない値は初期値にする */
    function clean(page, raw) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const out = {};
        page.inputs.forEach(function (f) {
            const has = Object.prototype.hasOwnProperty.call(src, f.key);
            const v = has ? src[f.key] : f.def;
            if (f.options) { out[f.key] = f.options.some(function (o) { return o.value === v; }) ? v : f.def; return; }
            out[f.key] = typeof v === 'number' && isFinite(v) ? Math.max(f.min, Math.min(f.max, v)) : f.def;
        });
        return out;
    }

    // ============================================================
    // 1. 圧延
    // ============================================================
    /** 圧下力関数。冷間は Hill の近似式、熱間は Sims の理論を簡単にした志田の近似式 */
    function forceFactor(x, r, Rf) {
        if (x.mode === 'hot') return 0.8 + (0.45 * r + 0.04) * Math.sqrt(Math.max(0, Rf / x.h1 - 0.5));
        return 1.08 + 1.79 * x.mu * r * Math.sqrt(1 - r) * Math.sqrt(Rf / x.h1) - 1.02 * r;
    }
    /** 荷重とロール偏平を、互いにつり合うまで繰り返して求める */
    function solveForce(x) {
        const r = x.red / 100;
        const R = x.D / 2;
        const h2 = x.h1 * (1 - r);
        const dh = x.h1 - h2;
        const relief = 1 - (BACK * x.sb + (1 - BACK) * x.sf) / x.k;
        let Rf = R;
        let q = 1;
        let Ld = 0;
        let P = 0;
        let over = false;
        for (let i = 0; i < 200; i++) {
            Ld = Math.sqrt(Rf * dh);
            q = forceFactor(x, r, Rf);
            P = Math.max(0, x.w * Ld * x.k * q * relief);
            let next = R * (1 + HITCHCOCK * P / (x.w * dh));
            over = next > R * FLAT_MAX;
            if (over) next = R * FLAT_MAX;
            if (Math.abs(next - Rf) < 1e-7 * R) break;
            Rf += (next - Rf) * 0.6;
        }
        return { r: r, R: R, h2: h2, dh: dh, Rf: Rf, Ld: Ld, Qp: q, P: P / 1000, over: over };
    }
    /** 中立点の角度（rad）。ロールと板の速さが同じになる所。見つからなければ 0（スリップ） */
    function neutralAngle(x, s) {
        const c = Math.sqrt(s.Rf / s.h2);
        const whole = Math.atan(Math.sqrt(s.r / (1 - s.r)));
        if (x.mode === 'hot') return Math.max(0, Math.tan(whole / 2 + Math.PI / 8 / c * Math.log(1 - s.r)) / c);
        const H1 = 2 * c * whole;
        const Hn = H1 / 2 - Math.log(x.h1 / s.h2 * (1 - x.sf / x.k) / (1 - x.sb / x.k)) / (2 * x.mu);
        return Hn > 0 ? Math.min(Math.sqrt(s.dh / s.Rf), Math.tan(Hn / (2 * c)) / c) : 0;
    }
    function rolling(x) {
        const s = solveForce(x);
        const phi = neutralAngle(x, s);
        const f = s.Rf / s.h2 * phi * phi;
        const v2 = x.vR * (1 + f);
        const lever = x.mode === 'hot' ? 0.5 : 0.4;
        const Tb = x.sb * x.w * x.h1 / 1000;
        const Tf = x.sf * x.w * s.h2 / 1000;
        const G = 2 * lever * s.P * s.Ld / 1000 + s.R / 1000 * (Tb - Tf);
        // 塑性係数：出側の板厚を1 mm薄くするために増える荷重
        const dr = 0.05;
        const more = solveForce(Object.assign({}, x, { red: x.red + dr }));
        const Q = (more.P - s.P) / (s.h2 - more.h2);
        const angle = Math.sqrt(s.dh / s.R);
        const warn = [];
        if (s.over) warn.push('ロールの偏平が大きすぎ、式の範囲を超えています。ロール径を小さくするか、圧下率を下げてください。');
        if (phi === 0) warn.push('中立点がありません。板がロールの上ですべる条件です。摩擦を上げるか、圧下率や後方張力を下げてください。');
        if (Math.tan(angle) > x.mu) warn.push('先端は自力ではかみ込めません（tan α ＞ μ）。通板の時は、ロールを開くか、圧下を小さくして始めます。');
        return {
            h2: s.h2, dh: s.dh, strain: Math.log(x.h1 / s.h2), Rf: s.Rf, Ld: s.Ld, Qp: s.Qp, P: s.P,
            f: f * 100, v2: v2, v1: v2 * s.h2 / x.h1, G: G, kW: G * (x.vR / 60) / (s.R / 1000), S: s.h2 - s.P / x.M, stretch: s.P / x.M,
            Q: Q, bite: angle * 180 / Math.PI, phi: phi, Tb: Tb, Tf: Tf, lever: lever, warn: warn
        };
    }
    /** ロールと板の間の圧力の分布（冷間。Bland と Ford の式）。x は出口からの距離（mm） */
    function pressure(x, o, n) {
        const c = Math.sqrt(o.Rf / o.h2);
        const H = function (a) { return 2 * c * Math.atan(c * a); };
        const end = Math.sqrt(o.dh / o.Rf);
        const list = [];
        for (let i = 0; i <= n; i++) {
            const a = end * i / n;
            const h = o.h2 + o.Rf * a * a;
            const front = h / o.h2 * (1 - x.sf / x.k) * Math.exp(x.mu * H(a));
            const back = h / x.h1 * (1 - x.sb / x.k) * Math.exp(x.mu * (H(end) - H(a)));
            list.push([a * o.Rf, x.k * Math.min(front, back)]);
        }
        return list;
    }

    const isMode = function (m) { return function (x) { return x.mode === m; }; };
    const ROLLING = {
        id: 'rolling', title: '圧延', lead: '板厚・圧下率・ロール径・摩擦・張力が、荷重と動力をどう決めるかを調べます。',
        inputs: [
            { key: 'mode', label: '圧延の種類', def: 'cold', options: [{ value: 'cold', label: '冷間（常温）' }, { value: 'hot', label: '熱間（約800〜1,200℃）' }] },
            { key: 'h1', label: '入側の板厚', symbol: 'h_{1}', unit: 'mm', min: 0.2, max: 60, step: 0.01, digits: 2, def: 3.0, log: true },
            { key: 'red', label: '圧下率', symbol: 'r', unit: '%', min: 3, max: 55, step: 0.5, digits: 1, def: 30 },
            { key: 'w', label: '板幅', symbol: 'w', unit: 'mm', min: 600, max: 2000, step: 10, digits: 0, def: 1240 },
            { key: 'D', label: 'ワークロールの直径', symbol: 'D=2R', unit: 'mm', min: 50, max: 1200, step: 1, digits: 0, def: 425, log: true },
            { key: 'k', label: '平均変形抵抗（材料の硬さ）', symbol: 'k_{m}', unit: 'MPa', min: 60, max: 1600, step: 10, digits: 0, def: 720 },
            { key: 'mu', label: '摩擦係数', symbol: 'μ', unit: '', min: 0.02, max: 0.4, step: 0.005, digits: 3, def: 0.06 },
            { key: 'sb', label: '後方張力（入側の応力）', symbol: 'σ_{b}', unit: 'MPa', min: 0, max: 300, step: 1, digits: 0, def: 100 },
            { key: 'sf', label: '前方張力（出側の応力）', symbol: 'σ_{f}', unit: 'MPa', min: 0, max: 300, step: 1, digits: 0, def: 140 },
            { key: 'vR', label: 'ロールの周速', symbol: 'v_{R}', unit: 'm/min', min: 10, max: 1500, step: 5, digits: 0, def: 400 },
            { key: 'M', label: 'ミル剛性（圧延機の伸びにくさ）', symbol: 'M', unit: 'kN/mm', min: 2000, max: 9000, step: 100, digits: 0, def: 5000 }
        ],
        outputs: [
            { key: 'P', label: '圧延荷重', symbol: 'P', unit: 'kN', digits: 0, main: true },
            { key: 'h2', label: '出側の板厚', symbol: 'h_{2}', unit: 'mm', digits: 3, main: true },
            { key: 'G', label: '圧延トルク（上下合計）', symbol: 'G', unit: 'kN·m', digits: 1, main: true },
            { key: 'kW', label: '圧延動力', symbol: 'N', unit: 'kW', digits: 0, main: true },
            { key: 'f', label: '先進率', symbol: 'f', unit: '%', digits: 2 },
            { key: 'v1', label: '入側の板の速さ', symbol: 'v_{1}', unit: 'm/min', digits: 0 },
            { key: 'v2', label: '出側の板の速さ', symbol: 'v_{2}', unit: 'm/min', digits: 0 },
            { key: 'Ld', label: '接触弧長', symbol: 'L_{d}', unit: 'mm', digits: 2 },
            { key: 'Rf', label: '偏平したロール半径', symbol: 'R′', unit: 'mm', digits: 1 },
            { key: 'Qp', label: '圧下力関数', symbol: 'Q_{p}', unit: '', digits: 3 },
            { key: 'S', label: '無負荷の時のロールのすき間', symbol: 'S', unit: 'mm', digits: 3 },
            { key: 'Q', label: '塑性係数（板の硬さ）', symbol: 'Q', unit: 'kN/mm', digits: 0 },
            { key: 'bite', label: 'かみ込み角', symbol: 'α', unit: '°', digits: 2 }
        ],
        calc: rolling,
        axis: { x: 'red', y: 'P' },
        charts: [{ id: 'gauge', name: '弾塑性曲線（板厚が決まる仕組み）' }, { id: 'hill', name: '摩擦丘（接触している所の圧力）', when: isMode('cold') }],
        formulas: [
            { title: '圧下率', tex: 'r = \\frac{h_{1} − h_{2}}{h_{1}}', say: '板をどれだけ薄くするかの割合です。',
                sub: function (x, o) { return 'h₂ = ' + fmt(x.h1, 2) + ' ×（1 − ' + fmt(x.red / 100, 3) + '）= ' + fmt(o.h2, 3) + ' mm'; } },
            { title: '体積一定（マスフロー一定）', tex: 'h_{1}·v_{1} = h_{2}·v_{2}', say: '幅がほとんど変わらないため、薄くなった分だけ板は速く出ます。タンデム圧延で後ろのスタンドほど速いのはこのためです。',
                sub: function (x, o) { return fmt(x.h1, 2) + ' × ' + fmt(o.v1, 0) + ' = ' + fmt(o.h2, 3) + ' × ' + fmt(o.v2, 0) + ' mm·m/min'; } },
            { title: '接触弧長', tex: 'L_{d} = \\sqrt{R′·Δh}', say: 'ロールと板が触れている長さです。ロールが太いほど、薄くする量が多いほど長くなり、荷重が増えます。',
                sub: function (x, o) { return 'L_d = √（' + fmt(o.Rf, 1) + ' × ' + fmt(o.dh, 3) + '）= ' + fmt(o.Ld, 2) + ' mm'; } },
            { title: 'ロールの偏平（Hitchcock の式）', tex: 'R′ = R·(1 + \\frac{C·P}{w·Δh})　　C = \\frac{16(1 − ν^{2})}{π·E}', say: '荷重でロール自身も少しつぶれ、触れる長さが伸びます。薄く硬い板ほど影響が大きく、細いロールが要る理由になります。',
                sub: function (x, o) { return 'R = ' + fmt(x.D / 2, 1) + ' mm → R′ = ' + fmt(o.Rf, 1) + ' mm（' + fmt(o.Rf / (x.D / 2), 2) + '倍）'; } },
            { title: '圧延荷重', tex: 'P = w·L_{d}·k_{m}·Q_{p}·(1 − \\frac{0.7σ_{b} + 0.3σ_{f}}{k_{m}})', say: '荷重は「幅 × 触れる長さ × 材料の硬さ × 摩擦の影響」です。張力で板を引くと、小さな荷重でつぶせます。入側の張力の方がよく効きます（0.7と0.3は目安の重みです）。',
                sub: function (x, o) { return 'P = ' + fmt(x.w, 0) + ' × ' + fmt(o.Ld, 2) + ' × ' + fmt(x.k, 0) + ' × ' + fmt(o.Qp, 3) + ' × ' + fmt(1 - (BACK * x.sb + (1 - BACK) * x.sf) / x.k, 3) + ' ÷ 1,000 = ' + fmt(o.P, 0) + ' kN（約 ' + fmt(o.P / 9.80665, 0) + ' トン）'; } },
            { title: '圧下力関数（冷間：Hill の近似式）', tex: 'Q_{p} = 1.08 + 1.79·μ·r·\\sqrt{1 − r}·\\sqrt{\\frac{R′}{h_{1}}} − 1.02·r', say: '摩擦によって荷重が何倍になるかを表します。', when: isMode('cold'),
                sub: function (x, o) { return 'Q_p = ' + fmt(o.Qp, 3); } },
            { title: '圧下力関数（熱間：Sims の理論を簡単にした志田の近似式）', tex: 'Q_{p} = 0.8 + (0.45·r + 0.04)·\\sqrt{\\frac{R′}{h_{1}} − 0.5}', say: '熱い板はロールに粘り付くため、冷間とは別の式を使います。', when: isMode('hot'),
                sub: function (x, o) { return 'Q_p = ' + fmt(o.Qp, 3); } },
            { title: '先進率', tex: 'f = \\frac{v_{2} − v_{R}}{v_{R}} ≈ \\frac{R′}{h_{2}}·φ_{n}^{2}', say: '板はロールより少し速く出ます。その割合です。φn は、ロールと板が同じ速さになる「中立点」の角度です。前方張力を上げると増えます。',
                sub: function (x, o) { return 'φn = ' + fmt(o.phi * 1000, 2) + ' ×10⁻³ rad　f = ' + fmt(o.f, 2) + ' %'; } },
            { title: '圧延トルクと動力', tex: 'G = 2·λ·P·L_{d} + R·(T_{b} − T_{f})　　N = \\frac{G·v_{R}}{R}', say: 'ロールを回す力です。前方張力が板を引くと、その分だけ軽くなります。λ は力の掛かる位置の目安で、冷間0.4・熱間0.5としています。モーターと減速機の損失は含みません。',
                sub: function (x, o) { return 'T_b = ' + fmt(o.Tb, 0) + ' kN　T_f = ' + fmt(o.Tf, 0) + ' kN　G = ' + fmt(o.G, 1) + ' kN·m　N = ' + fmt(o.kW, 0) + ' kW'; } },
            { title: 'ゲージメータ式', tex: 'h_{2} = S + \\frac{P}{M}', say: '荷重が掛かると圧延機が伸び、すき間が広がります。そのため、欲しい板厚よりロールを狭くしておきます。すき間がマイナスになるのは、板の無い時にロール同士を押し付けておく必要があるという意味です。',
                sub: function (x, o) { return fmt(o.h2, 3) + ' = ' + fmt(o.S, 3) + ' + ' + fmt(o.P, 0) + ' ÷ ' + fmt(x.M, 0) + '（伸び ' + fmt(o.stretch, 3) + ' mm）'; } },
            { title: '板厚の変化（自動板厚制御の基本）', tex: 'Δh_{2} = \\frac{M}{M + Q}·ΔS', say: '硬い板ほど（Q が大きいほど）、ロールのすき間を変えても板厚は変わりにくくなります。',
                sub: function (x, o) { return 'すき間を 0.1 mm 狭めると、板厚は ' + fmt(0.1 * x.M / (x.M + o.Q), 3) + ' mm 薄くなる'; } },
            { title: 'かみ込みの条件', tex: 'tan α ≤ μ　　α ≈ \\sqrt{\\frac{Δh}{R}}', say: '板の先端を、摩擦だけでロールの間へ引き込める条件です。',
                sub: function (x, o) { return 'tan α = ' + fmt(Math.tan(o.bite * Math.PI / 180), 3) + (Math.tan(o.bite * Math.PI / 180) <= x.mu ? ' ≤ ' : ' ＞ ') + 'μ = ' + fmt(x.mu, 3); } }
        ]
    };

    // ============================================================
    // 2. 張力
    // ============================================================
    function tension(x) {
        const area = x.w * x.h;
        const T = x.s * area / 1000;
        const ratio = Math.exp(x.mu * x.n * x.th * Math.PI / 180);
        const v = x.v / 60;
        const sdv = E * x.dv / 100;
        const warn = [];
        if (sdv > 400) warn.push('この速度差が続くと、軟らかい鋼板は伸び切るか、破断する大きさの応力になります。実際の設備は張力制御で防ぎます。');
        return {
            A: area, T: T, need: x.s / E * 100, sdv: sdv, Tdv: sdv * area / 1000, tau: x.L / v, ratio: ratio, Tlow: T / ratio,
            Gr: T * x.Dc / 2000, kW: T * v, len: Math.PI * (x.Dc * x.Dc - CORE_D * CORE_D) / (4 * x.h) / 1000, warn: warn
        };
    }
    const TENSION = {
        id: 'tension', title: '張力', lead: '板を引く力が、応力・速度差・ブライドルロール・コイル径とどうつながるかを調べます。',
        inputs: [
            { key: 'w', label: '板幅', symbol: 'w', unit: 'mm', min: 600, max: 2000, step: 10, digits: 0, def: 1240 },
            { key: 'h', label: '板厚', symbol: 'h', unit: 'mm', min: 0.2, max: 6, step: 0.01, digits: 2, def: 0.8, log: true },
            { key: 's', label: '張力の応力（ユニット張力）', symbol: 'σ', unit: 'MPa', min: 1, max: 250, step: 1, digits: 0, def: 60 },
            { key: 'v', label: '板の速さ', symbol: 'v', unit: 'm/min', min: 10, max: 1500, step: 5, digits: 0, def: 400 },
            { key: 'L', label: 'ロール間の距離', symbol: 'L', unit: 'm', min: 1, max: 100, step: 0.5, digits: 1, def: 5 },
            { key: 'dv', label: '出側と入側の速度差', symbol: 'Δv/v', unit: '%', min: 0, max: 0.2, step: 0.001, digits: 3, def: 0.03 },
            { key: 'mu', label: 'ブライドルの摩擦係数', symbol: 'μ', unit: '', min: 0.05, max: 0.4, step: 0.01, digits: 2, def: 0.18 },
            { key: 'th', label: '1本あたりの巻付け角', symbol: 'θ', unit: '°', min: 60, max: 240, step: 5, digits: 0, def: 210 },
            { key: 'n', label: 'ブライドルの本数', symbol: 'n', unit: '本', min: 1, max: 6, step: 1, digits: 0, def: 4 },
            { key: 'Dc', label: 'コイルの外径', symbol: 'D=2r', unit: 'mm', min: 520, max: 2200, step: 10, digits: 0, def: 1600 }
        ],
        outputs: [
            { key: 'T', label: '張力', symbol: 'T', unit: 'kN', digits: 1, main: true },
            { key: 'need', label: 'この張力に必要な速度差', symbol: 'ε', unit: '%', digits: 4, main: true },
            { key: 'sdv', label: '速度差で生まれる応力', symbol: 'σ_{Δv}', unit: 'MPa', digits: 1, main: true },
            { key: 'Gr', label: 'リールのトルク', symbol: 'G_{r}', unit: 'kN·m', digits: 1, main: true },
            { key: 'Tdv', label: '速度差で生まれる張力', symbol: 'T_{Δv}', unit: 'kN', digits: 1 },
            { key: 'tau', label: '張力が落ち着くまでの時定数', symbol: 'τ', unit: '秒', digits: 2 },
            { key: 'ratio', label: 'ブライドルの張力比（上限）', symbol: 'T_{1}/T_{2}', unit: '倍', digits: 2 },
            { key: 'Tlow', label: 'ブライドル反対側の最小の張力', symbol: 'T_{2}', unit: 'kN', digits: 1 },
            { key: 'kW', label: '張力の動力', symbol: 'N', unit: 'kW', digits: 0 },
            { key: 'A', label: '板の断面積', symbol: 'A', unit: 'mm²', digits: 0 },
            { key: 'len', label: 'コイルの板の長さ', symbol: 'L_{c}', unit: 'm', digits: 0 }
        ],
        calc: tension,
        axis: { x: 'dv', y: 'sdv' },
        charts: [{ id: 'step', name: '速度差を付けた後の張力の立上り' }],
        formulas: [
            { title: '張力と応力', tex: 'T = σ·w·h', say: '同じ応力でも、板が厚く幅が広いほど大きな力で引く必要があります。応力で表すと、板の寸法が違っても比べられます。',
                sub: function (x, o) { return 'T = ' + fmt(x.s, 0) + ' × ' + fmt(x.w, 0) + ' × ' + fmt(x.h, 2) + ' ÷ 1,000 = ' + fmt(o.T, 1) + ' kN'; } },
            { title: '伸びと応力（フックの法則）', tex: 'σ = E·ε　　E ≈ 206,000 MPa', say: '鋼はとても伸びにくいため、わずか0.1 %伸ばすだけで約206 MPaの応力になります。弾性の範囲（力を抜くと元に戻る範囲）で成り立ちます。',
                sub: function (x, o) { return 'ε = ' + fmt(x.s, 0) + ' ÷ 206,000 = ' + fmt(o.need, 4) + ' %'; } },
            { title: '速度差と張力（落ち着いた後）', tex: 'σ ≈ E·\\frac{v_{2} − v_{1}}{v_{1}}', say: '張力は、出側のロールを入側よりほんの少し速く回すと生まれます。速さのずれに敏感なので、速度だけでなく張力計やモーターの電流でも制御します。',
                sub: function (x, o) { return 'σ = 206,000 × ' + fmt(x.dv, 3) + ' % = ' + fmt(o.sdv, 1) + ' MPa'; } },
            { title: '張力の動き（微分方程式）', tex: '\\frac{dσ}{dt} = \\frac{E}{L}·(v_{2} − v_{1}) − \\frac{v}{L}·σ　　τ = \\frac{L}{v}', say: 'ロール間が短く、板が速いほど、張力は早く変わります。τ 秒たつと、変化の約63 %まで進みます。',
                sub: function (x, o) { return 'τ = ' + fmt(x.L, 1) + ' ÷ ' + fmt(x.v / 60, 2) + ' = ' + fmt(o.tau, 2) + ' 秒'; } },
            { title: 'ブライドルロール（オイラーのベルトの式）', tex: '\\frac{T_{1}}{T_{2}} ≤ e^{μ·n·θ}', say: 'ロールに巻き付けた板は、摩擦によって前後の張力に差を付けられます。本数と巻付け角を増やすほど、大きな差を付けてもすべりません。θ はラジアンで計算します。',
                sub: function (x, o) { return 'e^(' + fmt(x.mu, 2) + ' × ' + fmt(x.n, 0) + ' × ' + fmt(x.th * Math.PI / 180, 2) + ') = ' + fmt(o.ratio, 2) + ' 倍'; } },
            { title: 'リールのトルク', tex: 'G_{r} = T·r', say: '同じ張力でも、コイルが太るほど大きなトルクが要ります。モーター側の話は「電動機」のページへ続きます。',
                sub: function (x, o) { return 'G_r = ' + fmt(o.T, 1) + ' × ' + fmt(x.Dc / 2000, 3) + ' = ' + fmt(o.Gr, 1) + ' kN·m'; } },
            { title: 'コイルの径と板の長さ', tex: 'L_{c} = \\frac{π·(D^{2} − d^{2})}{4·h}', say: '巻いた断面の面積は、板の長さ × 板厚と同じです。内径 d は508 mmとしています。',
                sub: function (x, o) { return 'L_c = ' + fmt(o.len, 0) + ' m'; } },
            { title: '張力の動力', tex: 'N = T·v', say: '巻取側のモーターが板へ与える動力です。巻き出し側では逆に、モーターが発電しながらブレーキを掛けます（回生）。',
                sub: function (x, o) { return 'N = ' + fmt(o.T, 1) + ' × ' + fmt(x.v / 60, 2) + ' = ' + fmt(o.kW, 0) + ' kW'; } }
        ]
    };

    // ============================================================
    // 3. 電動機（d-q 軸）
    // ============================================================
    function motor(x) {
        const im = x.type === 'im';
        const psi = im ? x.Lm * x.id / 1000 : x.psi;                          // Wb。誘導機は落ち着いた後の二次磁束
        const flux = im ? x.Lm / x.L2 * psi : psi - (x.Ld - x.Lq) / 1000 * x.id;       // トルクに効く磁束。同期機の id は負の向きに流す
        const Kt = 1.5 * x.p * flux;                                          // N·m/A
        const Te = Kt * x.iq;
        const r = x.Dc / 2000;
        const v = x.v / 60;
        const wm = x.i * v / r;
        const r0 = CORE_D / 2000;
        const J = 0.5 * Math.PI * RHO * x.w / 1000 * (Math.pow(r, 4) - Math.pow(r0, 4)) + x.i * x.i * x.Jm;     // リール軸に換算した慣性
        const Ga = J * (x.acc / 60) / r / 1000;                               // 加速に使うトルク（kN·m）
        const Gr = x.i * x.eta * Te / 1000;
        const T = (Gr - Ga) / r;
        const slip = im && psi > 0 ? x.R2 * x.Lm / x.L2 * x.iq / psi : 0;     // すべりの角周波数（rad/s）
        const we = x.p * wm + slip;
        const amp = Math.sqrt(x.id * x.id + x.iq * x.iq);
        const warn = [];
        if (T < 0) warn.push('加速に要るトルクがモーターのトルクを上回り、板を引けません。');
        if (wm * 30 / Math.PI > 1500) warn.push('モーターの回転数が1,500回転/分を超えます。コイルが細い時は、減速比を下げるか、磁束（id）を弱めて使います。');
        return {
            psi: psi, Kt: Kt, Te: Te / 1000, T: T, s: T * 1000 / (x.w * x.h), Gr: Gr, Ga: Ga, J: J, rpm: wm * 30 / Math.PI, fe: we / (2 * Math.PI), slip: slip / (2 * Math.PI),
            amp: amp, rms: amp / Math.SQRT2, beta: Math.atan2(x.iq, im ? x.id : -x.id), kW: Te * wm / 1000, warn: warn
        };
    }
    /** 今の張力を保つために要る iq（コイルの外径を変えた時） */
    function iqFor(x, T, Dc) {
        const o = motor(Object.assign({}, x, { Dc: Dc }));
        return (T * Dc / 2000 + o.Ga) * 1000 / (x.i * x.eta) / o.Kt;
    }
    /** 三相の電流（A）。th は電気角（rad） */
    function phases(o, th) {
        return [0, 1, 2].map(function (k) { return o.amp * Math.cos(th + o.beta - k * 2 * Math.PI / 3); });
    }
    /** 三相 → d-q（振幅が変わらない変換）。戻り値は [id, iq] */
    function park(i3, th) {
        const a = 2 * Math.PI / 3;
        return [
            2 / 3 * (i3[0] * Math.cos(th) + i3[1] * Math.cos(th - a) + i3[2] * Math.cos(th + a)),
            -2 / 3 * (i3[0] * Math.sin(th) + i3[1] * Math.sin(th - a) + i3[2] * Math.sin(th + a))
        ];
    }
    const only = function (t) { return function (x) { return x.type === t; }; };
    const MOTOR = {
        id: 'motor', title: '電動機（d-q軸）', lead: '三相交流モーターの電流を、磁束を作る d 軸とトルクを作る q 軸に分け、そのトルクが減速機とリールを通って張力になるまでを調べます。',
        inputs: [
            { key: 'type', label: 'モーターの種類', def: 'im', options: [{ value: 'im', label: '誘導電動機' }, { value: 'pm', label: '永久磁石同期電動機' }] },
            { key: 'iq', label: 'q軸電流（トルクを作る）', symbol: 'i_{q}', unit: 'A', min: 0, max: 3000, step: 10, digits: 0, def: 1200 },
            { key: 'id', label: 'd軸電流の大きさ（磁束を作る・弱める）', symbol: '|i_{d}|', unit: 'A', min: 50, max: 800, step: 5, digits: 0, def: 400 },
            { key: 'i', label: '減速比（モーター ÷ リールの回転数）', symbol: 'i', unit: '', min: 1, max: 12, step: 0.1, digits: 1, def: 4 },
            { key: 'Dc', label: 'コイルの外径', symbol: 'D=2r', unit: 'mm', min: 520, max: 2200, step: 10, digits: 0, def: 1600 },
            { key: 'v', label: '板の速さ', symbol: 'v', unit: 'm/min', min: 10, max: 1500, step: 5, digits: 0, def: 400 },
            { key: 'acc', label: '板の加速度', symbol: 'a', unit: 'm/min/秒', min: -60, max: 60, step: 1, digits: 0, def: 0 },
            { key: 'w', label: '板幅', symbol: 'w', unit: 'mm', min: 600, max: 2000, step: 10, digits: 0, def: 1240 },
            { key: 'h', label: '板厚', symbol: 'h', unit: 'mm', min: 0.2, max: 6, step: 0.01, digits: 2, def: 0.8, log: true },
            { key: 'eta', label: '減速機の効率', symbol: 'η', unit: '', min: 0.8, max: 1, step: 0.01, digits: 2, def: 0.95, adv: true },
            { key: 'p', label: '極対数', symbol: 'P_{n}', unit: '', min: 1, max: 12, step: 1, digits: 0, def: 3, adv: true },
            { key: 'Jm', label: 'モーターの慣性モーメント', symbol: 'J_{m}', unit: 'kg·m²', min: 5, max: 400, step: 5, digits: 0, def: 60, adv: true },
            { key: 'Lm', label: '相互インダクタンス', symbol: 'M', unit: 'mH', min: 1, max: 20, step: 0.1, digits: 1, def: 6, adv: true, when: only('im') },
            { key: 'L2', label: '二次自己インダクタンス', symbol: 'L_{2}', unit: 'mH', min: 1, max: 21, step: 0.1, digits: 1, def: 6.2, adv: true, when: only('im') },
            { key: 'R2', label: '二次抵抗', symbol: 'R_{2}', unit: 'Ω', min: 0.001, max: 0.05, step: 0.001, digits: 3, def: 0.01, adv: true, when: only('im') },
            { key: 'psi', label: '永久磁石の磁束', symbol: 'ψ_{a}', unit: 'Wb', min: 0.2, max: 4, step: 0.05, digits: 2, def: 2.2, adv: true, when: only('pm') },
            { key: 'Ld', label: 'd軸インダクタンス', symbol: 'L_{d}', unit: 'mH', min: 0.2, max: 10, step: 0.1, digits: 1, def: 2, adv: true, when: only('pm') },
            { key: 'Lq', label: 'q軸インダクタンス', symbol: 'L_{q}', unit: 'mH', min: 0.2, max: 10, step: 0.1, digits: 1, def: 3, adv: true, when: only('pm') }
        ],
        outputs: [
            { key: 'Te', label: 'モーターのトルク', symbol: 'T_{e}', unit: 'kN·m', digits: 2, main: true },
            { key: 'T', label: '板の張力', symbol: 'T', unit: 'kN', digits: 1, main: true },
            { key: 's', label: '張力の応力', symbol: 'σ', unit: 'MPa', digits: 1, main: true },
            { key: 'kW', label: 'モーターの出力', symbol: 'N', unit: 'kW', digits: 0, main: true },
            { key: 'Kt', label: 'トルク定数（1 Aあたり）', symbol: 'K_{t}', unit: 'N·m/A', digits: 2 },
            { key: 'psi', label: 'トルクの元になる磁束', symbol: 'ψ', unit: 'Wb', digits: 2 },
            { key: 'rms', label: '相電流（実効値）', symbol: 'I', unit: 'A', digits: 0 },
            { key: 'rpm', label: 'モーターの回転数', symbol: 'n', unit: '回転/分', digits: 0 },
            { key: 'fe', label: '電源の周波数', symbol: 'f', unit: 'Hz', digits: 1 },
            { key: 'slip', label: 'すべり周波数', symbol: 'f_{s}', unit: 'Hz', digits: 2 },
            { key: 'Gr', label: 'リール軸のトルク', symbol: 'G_{r}', unit: 'kN·m', digits: 1 },
            { key: 'Ga', label: '加速に使うトルク', symbol: 'J·α', unit: 'kN·m', digits: 1 }
        ],
        calc: motor,
        axis: { x: 'iq', y: 'T' },
        charts: [{ id: 'wave', name: '三相の電流と、d-q軸の電流' }, { id: 'taper', name: '張力を一定に保つための iq（コイル径との関係）' }],
        formulas: [
            { title: '三相から d-q 軸への変換（Park 変換）', tex: 'i_{d} = \\frac{2}{3}·[i_{u}·cosθ + i_{v}·cos(θ − \\frac{2π}{3}) + i_{w}·cos(θ + \\frac{2π}{3})]　　i_{q} = −\\frac{2}{3}·[i_{u}·sinθ + i_{v}·sin(θ − \\frac{2π}{3}) + i_{w}·sin(θ + \\frac{2π}{3})]', say: '回っている磁束の上に乗って三相の電流を見ると、波が止まって2つの直流に見えます。d 軸は磁束の向き、q 軸はそれと直角の向きです。これで交流モーターを直流モーターのように扱えます（ベクトル制御）。',
                sub: function (x, o) { return '相電流の波高値 ' + fmt(o.amp, 0) + ' A →（id, iq）=（' + (x.type === 'pm' ? '−' : '') + fmt(x.id, 0) + ', ' + fmt(x.iq, 0) + '）A'; } },
            { title: '誘導電動機のトルク', tex: 'T_{e} = \\frac{3}{2}·P_{n}·\\frac{M}{L_{2}}·ψ_{2}·i_{q}　　ψ_{2} = M·i_{d}', say: 'd 軸電流で回転子の磁束 ψ₂ を作って一定に保ち、q 軸電流だけでトルクを変えます。磁束はゆっくりしか変わらないので、すばやく変えたい張力は iq で制御します。', when: only('im'),
                sub: function (x, o) { return 'T_e = 1.5 × ' + fmt(x.p, 0) + ' × ' + fmt(x.Lm / x.L2, 3) + ' × ' + fmt(o.psi, 2) + ' × ' + fmt(x.iq, 0) + ' = ' + fmt(o.Te * 1000, 0) + ' N·m'; } },
            { title: 'すべり周波数', tex: 'ω_{s} = \\frac{R_{2}·M}{L_{2}·ψ_{2}}·i_{q}', say: '誘導電動機は、回転子が磁束より少し遅れて回ることでトルクを出します。遅れは iq に比例します。', when: only('im'),
                sub: function (x, o) { return 'f_s = ' + fmt(o.slip, 2) + ' Hz'; } },
            { title: '永久磁石同期電動機のトルク', tex: 'T_{e} = \\frac{3}{2}·P_{n}·[ψ_{a} + (L_{d} − L_{q})·i_{d}]·i_{q}', say: '磁束は永久磁石が作ります。L_q が L_d より大きいモーターでは、d 軸に負の電流を流すとトルクが増えます（リラクタンストルク）。この画面では id を負の向きに流しています。', when: only('pm'),
                sub: function (x, o) { return 'T_e = 1.5 × ' + fmt(x.p, 0) + ' × ［' + fmt(x.psi, 2) + ' +（' + fmt(x.Ld, 1) + ' − ' + fmt(x.Lq, 1) + '）× 10⁻³ ×（−' + fmt(x.id, 0) + '）］ × ' + fmt(x.iq, 0) + ' = ' + fmt(o.Te * 1000, 0) + ' N·m'; } },
            { title: '電圧の式（同期電動機の例）', tex: 'v_{d} = R·i_{d} + L_{d}·\\frac{di_{d}}{dt} − ω·L_{q}·i_{q}　　v_{q} = R·i_{q} + L_{q}·\\frac{di_{q}}{dt} + ω·(L_{d}·i_{d} + ψ_{a})', say: 'd 軸と q 軸は、ω の付いた項で互いに影響し合います。制御装置はこの分を先に打ち消し（非干渉制御）、id と iq を別々に操ります。', when: only('pm'),
                sub: function (x, o) { return 'ω = 2π × ' + fmt(o.fe, 1) + ' = ' + fmt(o.fe * 2 * Math.PI, 0) + ' rad/s'; } },
            { title: 'トルクから張力へ', tex: 'T = \\frac{i·η·T_{e} − J·α}{r}　　α = \\frac{a}{r}', say: 'モーターのトルクは、減速機で i 倍になり、コイルの半径で割ると板の張力になります。加速している間は、重いコイルを回す分（J·α）だけ張力が減るので、その分を iq に足します（慣性補償）。',
                sub: function (x, o) { return 'T =（' + fmt(x.i, 1) + ' × ' + fmt(x.eta, 2) + ' × ' + fmt(o.Te, 2) + ' − ' + fmt(o.Ga, 1) + '）÷ ' + fmt(x.Dc / 2000, 3) + ' = ' + fmt(o.T, 1) + ' kN'; } },
            { title: '張力を一定に保つ iq', tex: 'i_{q} = \\frac{T·r + J·α}{i·η·K_{t}}', say: '磁束が一定なら、iq はコイルの半径に比例して増やします。巻き太りの計算を間違えると、張力がずれて巻き姿が崩れます。',
                sub: function (x, o) { return '今の張力 ' + fmt(o.T, 1) + ' kN を保つ iq：細い時（600 mm）' + fmt(iqFor(x, o.T, 600), 0) + ' A → 太い時（2,000 mm）' + fmt(iqFor(x, o.T, 2000), 0) + ' A'; } },
            { title: '回転数と出力', tex: 'ω_{m} = \\frac{i·v}{r}　　N = T_{e}·ω_{m}', say: 'コイルが細いほど、同じ板の速さでもモーターは速く回ります。',
                sub: function (x, o) { return 'n = ' + fmt(o.rpm, 0) + ' 回転/分　N = ' + fmt(o.kW, 0) + ' kW'; } }
        ],
        note: 'トルクの係数 3/2 は、電流の振幅が変わらない変換（相対変換）を使う時の値です。電力が変わらない変換（絶対変換）では係数が1になり、id・iq の大きさが √(3/2) 倍になります。モーターの定数は説明用の例です。'
    };

    // ============================================================
    // 今の運転からの取り込み
    // ============================================================
    // D: ワークロールの直径（mm） / mu: 摩擦係数の目安
    const MILL_SETS = Object.freeze({
        zrm: Object.freeze({ mode: 'cold', D: [80], mu: 0.05 }),
        pltcm: Object.freeze({ mode: 'cold', D: [425, 425, 425, 425, 425], mu: 0.05 }),
        hsm: Object.freeze({ mode: 'hot', D: [1120, 1120, 760, 760, 760, 760, 660, 660, 660], mu: 0.3 })
    });
    /** 圧延中のスタンドの一覧。取り込めないライン・圧延していない時は空 */
    function liveStands(lineId, state) {
        const Z = global.ZRM;
        if (typeof lineId !== 'string' || !Object.prototype.hasOwnProperty.call(MILL_SETS, lineId)) return [];
        const s = Z.millMonitor.snapshot(lineId, state);
        const set = MILL_SETS[lineId];
        const M = Z.millMonitor.MILLS[lineId];
        if (!s || !s.rolling) return [];
        return s.stands.map(function (d, i) {
            const width = s.width;
            const first = i === 0;
            const last = i === s.stands.length - 1;
            const mid = set.mode === 'hot' ? 5 : 120;                       // スタンド間の張力の目安（MPa）
            return {
                on: d.on && d.reduction >= 3, name: d.name, force: d.force,
                input: clean(ROLLING, {
                    mode: set.mode, h1: d.hIn, red: d.reduction, w: width, D: set.D[i], k: M.kf, mu: set.mu, M: M.stiff,
                    sb: first ? s.tensionIn * 1000 / (width * d.hIn) : mid, sf: last ? s.tensionOut * 1000 / (width * d.hOut) : mid, vR: d.speed
                })
            };
        }).filter(function (d) { return d.on; });
    }

    /** 1つの入力を少し増やした時、各結果が何%変わるか（関係表）。step は増やす割合 */
    function influence(page, x, step) {
        const base = page.calc(x);
        const mains = page.outputs.filter(function (o) { return o.main; });
        return page.inputs.filter(function (f) { return !f.options && !f.adv && (!f.when || f.when(x)); }).map(function (f) {
            const next = Object.assign({}, x);
            const whole = f.step === 1 && f.max <= 12;                       // 本数は1つ増やす
            next[f.key] = whole ? x[f.key] + 1 : x[f.key] * (1 + step);
            const o = x[f.key] === 0 ? null : page.calc(next);
            return {
                input: f, whole: whole,
                change: mains.map(function (m) { return o && Math.abs(base[m.key]) > 1e-9 ? (o[m.key] - base[m.key]) / Math.abs(base[m.key]) * 100 : 0; }),
                diff: mains.map(function (m) { return o ? o[m.key] - base[m.key] : 0; }),
                zero: !o
            };
        });
    }

    global.ZRM.theory = Object.freeze({
        PAGES: Object.freeze([ROLLING, TENSION, MOTOR, global.ZRM.theoryDrive.PAGE]), clean: clean, fmt: fmt, influence: influence, liveStands: liveStands,
        pressure: pressure, solveForce: solveForce, phases: phases, park: park, iqFor: iqFor, E: E
    });
})(window);
