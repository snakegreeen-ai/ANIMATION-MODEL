/**
 * V20 制御系の学習。張力・板厚・形状・めっき付着量・流量・温度の、簡単にした応答計算と説明
 * 画面は持たない。ページの形は theoryModels.js と同じで、uiTheory.js が表示する
 * ・どれも「外乱が入った時に、制御が値をどう戻すか」を、時間の順に計算する
 * ・遅れの計算は指数関数の厳密な形を使い、つまみをどの値にしても発散しないようにする
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const E = 206000;                     // 鋼のヤング率（MPa）
    const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    const fmt = function (v, d) { return global.ZRM.theory.fmt(v, d); };

    /** 一次遅れの1刻み。T 秒の遅れで、y が u へ近づく */
    const lag = function (y, u, T, dt) { return T > 0 ? u + (y - u) * Math.exp(-dt / T) : u; };
    /**
     * 計算の刻み。いちばん速い遅れ（fast 秒）より細かく刻み、グラフに残す点は間引く
     * 返り値：n = 刻みの数、dt = 1刻みの秒、every = 何刻みごとに記録するか
     */
    function grid(end, fast) {
        const n = Math.max(1200, Math.min(24000, Math.ceil(end / Math.max(1e-3, fast / 5))));
        return { n: n, dt: end / n, every: Math.max(1, Math.floor(n / 1200)) };
    }
    /** 外乱の入り方。t0 から ramp 秒かけて 0 → 1 */
    const rise = function (t, t0, ramp) { return clamp((t - t0) / ramp, 0, 1); };
    /** むだ時間。入れた値が sec 秒後に出てくる */
    function delayLine(sec, dt, first) {
        const n = Math.round(sec / dt);
        const buf = new Array(n + 1).fill(first);
        let i = 0;
        return function (v) { buf[i] = v; i = (i + 1) % (n + 1); return buf[i]; };
    }
    /**
     * 応答のまとめ。e は目標との差、band は「落ち着いた」とみなす幅、t0 は外乱が入った時刻
     * settle は落ち着くまでの秒。落ち着かない時は、計算した時間いっぱいの値
     */
    function measure(t, e, band, t0) {
        let max = 0;
        let last = t0;
        e.forEach(function (v, i) { if (Math.abs(v) > Math.abs(max)) max = v; if (Math.abs(v) > band) last = t[i]; });
        const end = t[t.length - 1];
        const ok = last < end - (end - t0) * 0.03;
        return { max: max, rest: e[e.length - 1], settle: ok ? Math.max(0, last - t0) : end - t0, ok: ok };
    }
    const pair = function (t, y) { return t.map(function (v, i) { return [v, y[i]]; }); };
    const LATE = '計算した時間の中では落ち着きません。応答が振れ続けるか、戻す力が足りない条件です。';
    /** 「制御あり」と「制御なし」を重ねる図 */
    function respond(name, unit, note, target) {
        return { id: 'resp', name: name + 'の動き（制御あり・なし）', draw: function (x, o) {
            const goal = target(x);
            const all = o.y.concat(o.y0, [goal]);
            const lo = Math.min.apply(null, all);
            const hi = Math.max.apply(null, all);
            return { xName: '時間（秒）', yName: name + '（' + unit + '）', y0: lo - (hi - lo) * 0.1, marks: [], note: note,
                series: [{ name: '制御あり', points: pair(o.t, o.y) }, { name: '制御なし', points: pair(o.t, o.y0), dash: true }, { name: '目標', points: [[0, goal], [o.t[o.t.length - 1], goal]], dash: true }] };
        } };
    }
    function operate(name, unit, note) {
        return { id: 'oper', name: '操作量の動き（' + name + '）', draw: function (x, o) {
            const lo = Math.min.apply(null, o.u);
            const hi = Math.max.apply(null, o.u);
            return { xName: '時間（秒）', yName: name + '（' + unit + '）', y0: lo - (hi - lo || 1) * 0.1, marks: [], note: note, series: [{ name: name, points: pair(o.t, o.u) }] };
        } };
    }
    const KP = function (def, max) { return { key: 'kp', label: '比例ゲイン（ずれに応じて動かす強さ）', symbol: 'K_{p}', unit: '', min: 0, max: max, step: 0.05, digits: 2, def: def }; };
    const TI = function (def, min, max) { return { key: 'ti', label: '積分時間（短いほど早く直す）', symbol: 'T_{i}', unit: '秒', min: min, max: max, step: min, digits: min < 1 ? 2 : 0, def: def, log: true }; };
    const SETTLE = { key: 'settle', label: '落ち着くまでの時間', symbol: 't_{s}', unit: '秒', digits: 2, main: true };
    const PI = { title: 'PI制御', tex: 'u = K_{p}·(e + \\frac{1}{T_{i}}·∫ e dt)　　e = 目標値 − 測定値', say: '比例（P）は今のずれに応じて動かし、積分（I）はずれが残る間、動かし続けて0にします。強すぎると行き過ぎて振れ、弱すぎると戻るのが遅くなります。', sub: function (x) { return '比例ゲイン ' + fmt(x.kp, 2) + '　積分時間 ' + fmt(x.ti, 2) + ' 秒'; } };

    // ============================================================
    // 1. 張力制御
    // ============================================================
    function tension(x) {
        const v = x.v / 60;
        const tau = x.L / v;
        const end = clamp(6 * (tau + x.ta) + 4 * x.ti, 4, 240);
        const G = grid(end, Math.min(tau, x.ta));
        const dt = G.dt;
        const t0 = end * 0.1;
        const o = { t: [], y: [], y0: [], u: [], warn: [] };
        let s = 0, free = 0, sum = 0, u = 0;
        for (let i = 0; i < G.n; i++) {
            const t = i * dt;
            const d = t >= t0 ? -x.dv / 100 : 0;                                // 入側が速くなり、引く分が減る
            const e = -s / E;                                                   // 伸びに直したずれ
            const want = x.kp * (e + sum / x.ti);
            const out = clamp(want, -0.005, 0.005);
            if (out === want) sum += e * dt;                                    // 出力が上限の間は積分を止める
            u = lag(u, out, x.ta, dt);
            s = lag(s, E * (d + u), tau, dt);
            free = lag(free, E * d, tau, dt);
            if (i % G.every) continue;
            o.t.push(t); o.y.push(Math.max(0, x.s + s)); o.y0.push(Math.max(0, x.s + free)); o.u.push(u * 100);
        }
        const m = measure(o.t, o.y.map(function (y) { return y - x.s; }), Math.max(0.5, x.s * 0.02), t0);
        if (Math.min.apply(null, o.y) <= 0) o.warn.push('張力が0になり、板がたるみます。ルーパーや張力計の無い所で起きると、板が重なって噛み込みます。');
        if (Math.max.apply(null, o.y) > 400) o.warn.push('張力が400 MPaを超えます。軟らかい鋼なら伸びてしまい、溶接点や端の傷から切れるおそれがあります。');
        if (!m.ok) o.warn.push(LATE);
        return Object.assign(o, { max: m.max, rest: m.rest, settle: m.settle, ok: m.ok, tau: tau, uEnd: o.u[o.u.length - 1] });
    }
    const TENSION = {
        id: 'c_tension', title: '張力', lead: '入側の板が少し速く来て張力が下がった時、ロールの速さを直して張力を戻す制御です。',
        loop: ['目標の張力', '張力の調節器', 'モーターの速さ', 'ロール間の板', '張力計'],
        how: [
            '張力計のロールで板が押す力を測り、目標との差だけ、ロールの速さを補正します。スタンド間では、速さの代わりにロールのすき間を動かす方法もあります。',
            'リールでは、張力計だけに頼らず、コイル径と慣性からモーターのトルクを計算して出します（トルク制御）。くわしくは理論式の「電動機」にあります。',
            '熱延の仕上圧延機ではルーパーの角度を、縦型や横型の板ためでは台車の引く力を、同じ考え方で保ちます。'
        ],
        care: ['張力が高すぎると、板の幅が縮んだり、溶接点から切れたりします。低すぎると、蛇行やたるみが起きます。', '張力を急に変えると板厚も変わります。板厚制御と互いに影響するため、張力側の応答を合わせて決めます。', '通板や加減速の時は、値が大きく動きます。張った板の横や延長線上に立ってはいけません。'],
        where: [['pltcm', 'pltcm_tension_meters'], ['pltcm', 'pltcm_looper_winch'], ['pltcm', 'pltcm_carousel_tr'], ['hsm', 'hsm_looper'], ['zrm', 'ltr_drive'], ['cgl', 'cgl_bridle3']],
        inputs: [
            { key: 's', label: '目標の張力（応力）', symbol: 'σ', unit: 'MPa', min: 10, max: 200, step: 5, digits: 0, def: 100 },
            { key: 'dv', label: '外乱：入側が速くなる量', symbol: 'Δv/v', unit: '%', min: 0.005, max: 0.1, step: 0.005, digits: 3, def: 0.03 },
            KP(3, 15), TI(0.3, 0.05, 10),
            { key: 'ta', label: 'モーターの応答の遅れ', symbol: 'T_{a}', unit: '秒', min: 0.02, max: 1, step: 0.02, digits: 2, def: 0.1 },
            { key: 'L', label: 'ロール間の距離', symbol: 'L', unit: 'm', min: 1, max: 50, step: 0.5, digits: 1, def: 5 },
            { key: 'v', label: '板の速さ', symbol: 'v', unit: 'm/min', min: 50, max: 1500, step: 10, digits: 0, def: 400 }
        ],
        outputs: [
            { key: 'max', label: '最大のずれ', symbol: 'e_{max}', unit: 'MPa', digits: 1, main: true }, SETTLE,
            { key: 'rest', label: '最後に残るずれ', symbol: 'e_{∞}', unit: 'MPa', digits: 2, main: true },
            { key: 'uEnd', label: '最後の速度補正', symbol: 'u', unit: '%', digits: 3 },
            { key: 'tau', label: '張力の時定数', symbol: 'τ', unit: '秒', digits: 2 }
        ],
        calc: tension, axis: { x: 'kp', y: 'max' },
        charts: [respond('張力の応力', 'MPa', '破線の「制御なし」では、速度差が残る限り張力も戻りません。比例ゲインを上げるとずれは小さくなりますが、モーターの遅れが大きいと振れ始めます。', function (x) { return x.s; }), operate('速度の補正', '%', '速さの補正は、0.1 %かそれより小さい、わずかな量です。鋼は伸びにくいため、これだけで張力が大きく変わります。')],
        formulas: [
            { title: '張力の動き', tex: '\\frac{dσ}{dt} = \\frac{E}{L}·(Δv + u) − \\frac{v}{L}·σ', say: 'Δv は外乱の速度差、u は制御で足す速度差です。σ はここでは目標からのずれを表します。', sub: function (x, o) { return 'τ = L/v = ' + fmt(o.tau, 2) + ' 秒'; } }, PI,
            { title: '制御しない時に残るずれ', tex: 'e = E·\\frac{Δv}{v}', say: '速さがわずかにずれただけで、張力は大きく変わります。', sub: function (x) { return '206,000 × ' + fmt(x.dv, 3) + ' % = ' + fmt(E * x.dv / 100, 1) + ' MPa'; } }
        ]
    };

    // ============================================================
    // 2. 板厚制御（AGC）。値は μm
    // ============================================================
    function gauge(x) {
        const end = clamp(8 * (x.Lx / (x.v / 60)) + (x.mon === 'on' ? 7 * x.ti : 1), 3, 90);
        const G = grid(end, x.ta);
        const dt = G.dt;
        const t0 = end * 0.1;
        const late = delayLine(x.Lx / (x.v / 60), dt, 0);
        const o = { t: [], y: [], y0: [], u: [], warn: [] };
        const share = x.M / (x.M + (1 - x.c) * x.Q);                            // すき間を1動かした時に、板厚が動く量
        const most = 1.5 * x.Q * x.dH / x.M;                                    // モニターが動かせる範囲（ずれを消すのに要る量の1.5倍まで）
        let S = 0, mon = 0;
        for (let i = 0; i < G.n; i++) {
            const t = i * dt;
            const dH = x.dH * rise(t, t0, 0.2);                                 // 板の厚みは、少しずつ変わっていく
            const h = (x.M * S + x.Q * dH) / (x.M + x.Q);
            const dP = x.Q * (dH - h);                                          // kN/mm × μm（比だけを使う）
            const seen = late(h);
            if (x.mon === 'on') mon = clamp(mon - seen * dt / x.ti / share, -most, most);
            const cmd = -x.ff * x.Q / x.M * dH - x.c * (dP - x.ff * x.Q * dH) / x.M + mon;
            S = lag(S, cmd, x.ta, dt);
            if (i % G.every) continue;
            o.t.push(t); o.y.push(h); o.y0.push(x.Q * dH / (x.M + x.Q)); o.u.push(S);
        }
        const m = measure(o.t, o.y, Math.max(0.5, x.dH * 0.03), t0);
        if (!m.ok) o.warn.push(x.mon === 'on' ? LATE : 'ずれが残っています。ゲージメータAGCだけでは0になりません。モニターAGCを入れると、板厚計の値を見て残りを直します。');
        return Object.assign(o, { max: m.max, rest: m.rest, settle: m.settle, ok: m.ok, raw: x.Q * x.dH / (x.M + x.Q), wait: x.Lx / (x.v / 60), Me: x.M / Math.max(1e-6, 1 - x.c) });
    }
    const GAUGE = {
        id: 'c_gauge', title: '板厚（AGC）', lead: '入側の板が厚くなった時、ロールのすき間を直して、出側の板厚を一定に保つ制御です。',
        loop: ['目標の板厚', 'AGC（自動板厚制御）', '油圧圧下・サーボ弁', 'ロールと板', '荷重計・板厚計'],
        how: [
            'ゲージメータAGC：荷重から圧延機の伸びを計算し、ロールの真下の板厚を推定します。すぐに直せますが、推定なので少しずれが残ります。',
            'モニターAGC：出側の板厚計で測った本当の値を使い、残ったずれを0にします。板厚計はロールから離れているため、板が届くまでの遅れ（むだ時間）があります。',
            'フィードフォワードAGC：入側の板厚計で厚くなった所を先に見つけ、その所がロールに来た時に合わせてすき間を狭めます。',
            'タンデム圧延機では、入側と出側の速さから板厚を求める方法（マスフローAGC）も使います。'
        ],
        care: ['ロールの偏心（わずかな曲がりや片減り）で荷重が増えた時、ゲージメータAGCは板が厚いと勘違いし、逆にずれを広げます。偏心を取り除く処理と組み合わせます。', 'モニターAGCを強くしすぎると、遅れのために行き過ぎをくり返します。', '圧下は大きな力ですき間を動かします。保守の時は、圧力を抜いて機械的に止めてから近づきます。'],
        where: [['pltcm', 'pltcm_tcm_hagc'], ['pltcm', 'pltcm_thickness_gauges'], ['zrm', 'screwdown_asu'], ['zrm', 'left_xray'], ['hsm', 'hsm_finish_agc'], ['hsm', 'hsm_gauge']],
        inputs: [
            { key: 'dH', label: '外乱：入側の板が厚くなる量', symbol: 'ΔH', unit: 'μm', min: 5, max: 200, step: 5, digits: 0, def: 60 },
            { key: 'c', label: 'ゲージメータAGCの強さ', symbol: 'C', unit: '', min: 0, max: 0.95, step: 0.05, digits: 2, def: 0.7 },
            { key: 'ff', label: 'フィードフォワードの強さ', symbol: 'K_{ff}', unit: '', min: 0, max: 1.2, step: 0.1, digits: 1, def: 0 },
            { key: 'mon', label: 'モニターAGC', def: 'on', options: [{ value: 'on', label: '使う' }, { value: 'off', label: '使わない' }] },
            TI(1, 0.05, 10),
            { key: 'Lx', label: 'ロールから板厚計までの距離', symbol: 'L_{x}', unit: 'm', min: 0.5, max: 10, step: 0.1, digits: 1, def: 2 },
            { key: 'v', label: '出側の板の速さ', symbol: 'v', unit: 'm/min', min: 50, max: 1500, step: 10, digits: 0, def: 400 },
            { key: 'M', label: 'ミル剛性', symbol: 'M', unit: 'kN/mm', min: 2000, max: 9000, step: 100, digits: 0, def: 5000 },
            { key: 'Q', label: '塑性係数（板の硬さ）', symbol: 'Q', unit: 'kN/mm', min: 500, max: 30000, step: 100, digits: 0, def: 4000, log: true },
            { key: 'ta', label: '油圧圧下の応答の遅れ', symbol: 'T_{a}', unit: '秒', min: 0.01, max: 0.5, step: 0.01, digits: 2, def: 0.03 }
        ],
        outputs: [
            { key: 'max', label: '最大の板厚のずれ', symbol: 'e_{max}', unit: 'μm', digits: 1, main: true }, SETTLE,
            { key: 'rest', label: '最後に残るずれ', symbol: 'e_{∞}', unit: 'μm', digits: 2, main: true },
            { key: 'raw', label: '制御しない時のずれ', symbol: 'Δh_{0}', unit: 'μm', digits: 1 },
            { key: 'wait', label: '板厚計までのむだ時間', symbol: 'T_{d}', unit: '秒', digits: 2 },
            { key: 'Me', label: '見かけのミル剛性', symbol: 'M_{e}', unit: 'kN/mm', digits: 0 }
        ],
        calc: gauge, axis: { x: 'c', y: 'max' },
        charts: [respond('板厚のずれ', 'μm', 'まずゲージメータAGCがすぐにずれを小さくし、残りをモニターAGCがゆっくり0へ戻します。', function () { return 0; }), operate('ロールのすき間の補正', 'μm', 'マイナスは、すき間を狭める向きです。板厚のずれよりも大きく動かす必要があります。')],
        formulas: [
            { title: 'ゲージメータ式', tex: 'h = S + \\frac{P}{M}', say: '荷重 P とすき間 S から、板厚計を待たずにロールの真下の板厚を求めます。', sub: function (x) { return 'M = ' + fmt(x.M, 0) + ' kN/mm'; } },
            { title: '制御しない時の板厚のずれ', tex: 'Δh = \\frac{Q}{M + Q}·ΔH', say: '圧延機が硬い（M が大きい）ほど、入側のずれが出側へ伝わりにくくなります。', sub: function (x, o) { return fmt(x.Q, 0) + ' ÷（' + fmt(x.M, 0) + ' + ' + fmt(x.Q, 0) + '）× ' + fmt(x.dH, 0) + ' = ' + fmt(o.raw, 1) + ' μm'; } },
            { title: 'ゲージメータAGCの効果', tex: 'ΔS = −C·\\frac{ΔP}{M}　　M_{e} = \\frac{M}{1 − C}', say: '荷重が増えた分だけすき間を狭めると、圧延機が C に応じて硬くなったように働きます。', sub: function (x, o) { return '見かけの剛性 ' + fmt(o.Me, 0) + ' kN/mm（' + fmt(o.Me / x.M, 1) + '倍）'; } },
            { title: 'フィードフォワード', tex: 'ΔS = −K_{ff}·\\frac{Q}{M}·ΔH', say: '硬さ Q が正しければ、強さ1.0でずれをちょうど打ち消せます。', sub: function (x) { return 'ΔS = −' + fmt(x.ff, 1) + ' × ' + fmt(x.Q / x.M, 2) + ' × ' + fmt(x.dH, 0) + ' = ' + fmt(-x.ff * x.Q / x.M * x.dH, 1) + ' μm'; } },
            { title: 'むだ時間', tex: 'T_{d} = \\frac{L_{x}}{v}', say: 'モニターAGCの積分時間は、この時間より長めに取ります。', sub: function (x, o) { return 'むだ時間 = ' + fmt(o.wait, 2) + ' 秒'; } }
        ]
    };

    // ============================================================
    // 3. 形状制御（ASC）。値は I-unit
    // ============================================================
    const BUMP = 0.45;                    // 局部の伸びがある位置（板の中央0・端1）
    const shapeAt = function (w, a, b) { return a * w * w + b * Math.exp(-Math.pow((w - BUMP) / 0.12, 2)); };
    function shape(x) {
        const wait = x.Lx / (x.v / 60);
        const end = clamp(8 * wait + 6 * x.ti + (x.kc > 0 ? 40 : 5) + (x.shift === 'on' ? 25 : 0), 10, 240);
        const G = grid(end, 0.1);
        const dt = G.dt;
        const t0 = end * 0.08;
        const lateA = delayLine(wait, dt, 0);
        const lateB = delayLine(wait, dt, 0);
        const o = { t: [], y: [], y0: [], u: [], b: [], warn: [] };
        let bend = 0, move = 0, cool = 0, ref = 0, a = 0, b = 0, act = 0;
        for (let i = 0; i < G.n; i++) {
            const t = i * dt;
            const on = rise(t, t0, 0.5);
            a = on * x.a - act - move;
            b = on * x.b - cool;
            const ma = lateA(a);
            const mb = lateB(b);
            ref = clamp(ref + ma * dt / x.ti, -x.cap, x.cap);
            act = lag(act, ref, 0.1, dt);
            // ベンダーが上限の半分を超えたら、中間ロールのシフトがゆっくり肩代わりする
            if (x.shift === 'on') { const extra = act - clamp(act, -x.cap / 2, x.cap / 2); move = clamp(move + extra * dt / 3, -150, 150); }
            bend = clamp(bend + x.kc * mb * dt / 20, 0, 60);
            cool = lag(cool, bend, 4, dt);                                      // ロールの温度は、ゆっくりしか変わらない
            if (i % G.every) continue;
            o.t.push(t); o.y.push(a); o.y0.push(on * x.a); o.u.push(act); o.b.push(b);
        }
        const m = measure(o.t, o.y, 2, t0);
        const mb = measure(o.t, o.b, 2, t0);
        if (Math.abs(act) > x.cap * 0.98) o.warn.push('ベンダーが上限まで動いています。残りは直せません。中間ロールのシフトを使うか、圧下の配分を見直します。');
        if (!m.ok || x.kc > 0 && !mb.ok) o.warn.push(LATE);
        else if (Math.abs(b) > 2) o.warn.push('板の途中の伸びが残っています。ベンダーでは直せない形です。クーラントの強さを上げてみてください。');
        return Object.assign(o, { max: m.max, rest: a, restB: b, settle: m.settle, ok: m.ok, steep: Math.sqrt(Math.max(Math.abs(a), Math.abs(b)) / (Math.PI * Math.PI / 4 * 10)), act: act, move: move, wait: wait });
    }
    const SHAPE = {
        id: 'c_shape', title: '形状（ASC）', lead: '板の端や途中だけが余計に伸びて波打つのを、ロールの曲げ・シフト・冷却で平らに直す制御です。',
        loop: ['目標の形状', 'ASC（自動形状制御）', 'ベンダー・シフト・クーラント', 'ロールのたわみと板', '形状計ロール'],
        how: [
            '形状計ロールは、幅方向に並んだセンサーで板の張りの分布を測ります。よく伸びた所は張りが弱く出ます。',
            '端が伸びる「耳波」と中央が伸びる「中伸び」は、ベンダーがロールを反らせてすぐに直します。',
            'ベンダーの余裕が減ると、中間ロールのシフトがゆっくり肩代わりします。',
            '途中だけの細かい伸びは、その場所のクーラントを増やしてロールを冷やし、径をわずかに小さくして直します。冷えるまで時間がかかります。',
            '20段圧延機では、バックアップ軸受の押し込み（AS-U）と第1中間ロールのシフトが、この役をします。'
        ],
        care: ['ベンダーや冷却を変えると、荷重と板厚も少し変わります。板厚制御と一緒に調整します。', '平らに見えても、張力を抜くと波が出ることがあります。測った値で判断します。', '耳波や中伸びがひどいと、蛇行や板切れにつながります。'],
        where: [['pltcm', 'pltcm_shape_rolls'], ['pltcm', 'pltcm_tcm_bending'], ['pltcm', 'pltcm_tcm_coolant_header'], ['zrm', 'left_shape_roll'], ['zrm', 'imr_shift_mech'], ['hsm', 'hsm_finish_shift']],
        inputs: [
            { key: 'a', label: '外乱：端の伸び（＋耳波、−中伸び）', symbol: 'a', unit: 'I-unit', min: -80, max: 80, step: 1, digits: 0, def: 35 },
            { key: 'b', label: '外乱：途中だけの伸び', symbol: 'b', unit: 'I-unit', min: 0, max: 40, step: 1, digits: 0, def: 15 },
            { key: 'ti', label: 'ベンダーの積分時間（短いほど早く直す）', symbol: 'T_{i}', unit: '秒', min: 0.1, max: 20, step: 0.1, digits: 1, def: 2, log: true },
            { key: 'cap', label: 'ベンダーで直せる量', symbol: 'B_{max}', unit: 'I-unit', min: 5, max: 80, step: 1, digits: 0, def: 40 },
            { key: 'shift', label: '中間ロールのシフト', def: 'on', options: [{ value: 'on', label: '使う' }, { value: 'off', label: '使わない' }] },
            { key: 'kc', label: 'クーラント制御の強さ', symbol: 'K_{c}', unit: '', min: 0, max: 5, step: 0.1, digits: 1, def: 2 },
            { key: 'Lx', label: 'ロールから形状計までの距離', symbol: 'L_{x}', unit: 'm', min: 1, max: 10, step: 0.5, digits: 1, def: 3 },
            { key: 'v', label: '板の速さ', symbol: 'v', unit: 'm/min', min: 50, max: 1500, step: 10, digits: 0, def: 400 }
        ],
        outputs: [
            { key: 'rest', label: '最後に残る端の伸び', symbol: 'a_{∞}', unit: 'I-unit', digits: 1, main: true },
            { key: 'restB', label: '最後に残る途中の伸び', symbol: 'b_{∞}', unit: 'I-unit', digits: 1, main: true }, SETTLE,
            { key: 'steep', label: '残った波の急峻度', symbol: 'λ', unit: '%', digits: 2, main: true },
            { key: 'act', label: 'ベンダーが直した量', symbol: 'B', unit: 'I-unit', digits: 1 },
            { key: 'move', label: 'シフトが直した量', symbol: 'S_{I}', unit: 'I-unit', digits: 1 },
            { key: 'wait', label: '形状計までのむだ時間', symbol: 'T_{d}', unit: '秒', digits: 2 }
        ],
        calc: shape, axis: { x: 'cap', y: 'rest' },
        charts: [
            { id: 'width', name: '板幅方向の形状（制御の前と後）', draw: function (x, o) {
                const line = function (a, b) { const p = []; for (let i = -40; i <= 40; i++) p.push([i / 40 * 100, shapeAt(Math.abs(i / 40), a, b)]); return p; };
                const before = line(x.a, x.b);
                const all = before.map(function (p) { return p[1]; });
                return { xName: '板幅方向の位置（中央0・端±100 %）', yName: '伸び（I-unit）', x0: -100, y0: Math.min(0, Math.min.apply(null, all)), marks: [], series: [{ name: '制御の後', points: line(o.rest, o.restB) }, { name: '制御の前', points: before, dash: true }],
                    note: '上に出ている所ほど板がよく伸び、波になります。端が上がれば耳波、下がれば（中央が高ければ）中伸びです。' };
            } },
            { id: 'resp', name: '時間の動き（端の伸び・途中の伸び）', draw: function (x, o) { return { xName: '時間（秒）', yName: '伸び（I-unit）', y0: Math.min(0, Math.min.apply(null, o.y)), marks: [], series: [{ name: '端の伸び', points: pair(o.t, o.y) }, { name: '途中の伸び', points: pair(o.t, o.b), dash: true }], note: 'ベンダーで直す端の伸びは早く、クーラントで直す途中の伸びはゆっくり戻ります。' }; } }
        ],
        formulas: [
            { title: 'I-unit と急峻度', tex: 'I = \\frac{ΔL}{L}×10^{5}　　λ = \\frac{2}{π}·\\sqrt{\\frac{ΔL}{L}}', say: '伸びの差を10万分の1の単位で表します。1 %の急峻度は約24.7 I-unitです。「単位の変換」でも換算できます。', sub: function (x, o) { return '残った波の急峻度 = ' + fmt(o.steep, 2) + ' %'; } },
            { title: '形状の分け方', tex: 'f(x) = a·x^{2} + b·g(x)', say: '測った分布を、ベンダーで直せるなだらかな形（a）と、クーラントで直す細かい形（b）に分けて、別々に直します。実際はもっと細かく分けます。', sub: function (x) { return 'a = ' + fmt(x.a, 0) + '　b = ' + fmt(x.b, 0) + ' I-unit'; } },
            { title: 'ベンダーの制御（積分）', tex: 'B = \\frac{1}{T_{i}}·∫ a dt', say: '伸びが0になるまで、曲げる力を足し続けます。', sub: function (x) { return '積分時間 ' + fmt(x.ti, 1) + ' 秒'; } }
        ]
    };

    // ============================================================
    // 4. めっき付着量制御
    // ============================================================
    const COAT_K = 2.5;                   // W = K·D·√(v/P) の係数。60 g/m²・12 mm・120 m/min・30 kPa に合わせた例
    const P_MIN = 3, P_MAX = 100;         // エアナイフの圧力の範囲（kPa）
    function coating(x) {
        const wait = x.Lx / (x.v1 / 60);
        const end = clamp(6 * wait + 6 * x.ti, 60, 3000);
        const G = grid(end, 5);
        const dt = G.dt;
        const t0 = end * 0.08;
        const ramp = 10;
        const late = delayLine(wait, dt, x.W);
        const need = function (v) { return Math.pow(COAT_K * x.D / x.W, 2) * v; };
        const base = need(x.v0);
        const o = { t: [], y: [], y0: [], u: [], warn: [] };
        let sum = 0;
        let hit = false;
        for (let i = 0; i < G.n; i++) {
            const t = i * dt;
            const v = x.v0 + (x.v1 - x.v0) * rise(t, t0, ramp);
            const err = t >= t0 ? 1 + x.err / 100 : 1;
            const want = Math.log(base) + x.ff * Math.log(v / x.v0) + sum;
            const P = clamp(Math.exp(want), P_MIN, P_MAX);
            const W = COAT_K * x.D * Math.sqrt(v / P) * err;
            const seen = late(W);
            const stuck = P !== Math.exp(want) && Math.abs(P - Math.exp(want)) > 1e-9;
            hit = hit || stuck;
            const e = 2 * Math.log(seen / x.W);
            if (!stuck || e * sum < 0) sum = clamp(sum + e * dt / x.ti, -4, 4);
            if (i % G.every) continue;
            o.t.push(t); o.y.push(W); o.y0.push(COAT_K * x.D * Math.sqrt(v / clamp(base, P_MIN, P_MAX)) * err); o.u.push(P);
        }
        const m = measure(o.t, o.y.map(function (y) { return y - x.W; }), x.W * 0.02, t0);
        let extra = 0;
        o.y.forEach(function (y) { extra += Math.max(0, y - x.W) / o.y.length; });
        if (hit) o.warn.push('エアナイフの圧力が範囲（' + P_MIN + '〜' + P_MAX + ' kPa）の端に達しています。ノズルを板へ近づけるか、板の速さを変えて付着量を合わせます。');
        if (!m.ok) o.warn.push(LATE);
        return Object.assign(o, { max: m.max, rest: m.rest, settle: m.settle, ok: m.ok, wait: wait, P: o.u[o.u.length - 1], P0: clamp(base, P_MIN, P_MAX), extra: extra });
    }
    const COATING = {
        id: 'c_coating', title: 'めっき付着量', lead: '板の速さが変わった時、エアナイフの圧力を直して、付く亜鉛の量を一定に保つ制御です。',
        loop: ['目標の付着量', '付着量の調節器', 'エアナイフの圧力・距離', '亜鉛の膜', '付着量計'],
        how: [
            '亜鉛のポットを出た板には、余分な亜鉛が付いています。エアナイフの気体で吹き落とし、残る量を決めます。',
            '板が速いほど多く残り、圧力が高いほど、またノズルが板に近いほど少なくなります。',
            '付着量計は、亜鉛が固まった後の離れた所にあります。結果が分かるのは数十秒後なので、測ってから直すだけでは間に合いません。',
            'そこで、速さが変わったら式で必要な圧力を計算してすぐに変え（フィードフォワード）、残ったずれだけを付着量計で直します。'
        ],
        care: ['付着量が少ないとさびやすくなり、多いと亜鉛がむだになって、溶接もしにくくなります。', 'ノズルを近づけすぎると、板が揺れて当たったり、亜鉛が飛び散ってノズルが詰まったりします。', 'ポットの周りは、溶けた亜鉛が跳ねます。水やぬれた道具を近づけてはいけません。'],
        where: [['cgl', 'cgl_air_knife'], ['cgl', 'cgl_coating_gauge'], ['cgl', 'cgl_zinc_pot'], ['cgl', 'cgl_pulpit_process']],
        inputs: [
            { key: 'W', label: '目標の付着量（片面）', symbol: 'W', unit: 'g/m²', min: 30, max: 200, step: 5, digits: 0, def: 60 },
            { key: 'v0', label: '始めの板の速さ', symbol: 'v_{0}', unit: 'm/min', min: 40, max: 300, step: 5, digits: 0, def: 200 },
            { key: 'v1', label: '外乱：変わった後の速さ', symbol: 'v_{1}', unit: 'm/min', min: 40, max: 300, step: 5, digits: 0, def: 250 },
            { key: 'err', label: '外乱：ノズルの詰まりなどによる増加', symbol: 'ε', unit: '%', min: 0, max: 20, step: 1, digits: 0, def: 5 },
            { key: 'ff', label: 'フィードフォワードの強さ', symbol: 'K_{ff}', unit: '', min: 0, max: 1.5, step: 0.1, digits: 1, def: 1 },
            TI(120, 5, 600),
            { key: 'D', label: 'ノズルと板の距離', symbol: 'D', unit: 'mm', min: 6, max: 25, step: 0.5, digits: 1, def: 12 },
            { key: 'Lx', label: 'エアナイフから付着量計までの距離', symbol: 'L_{x}', unit: 'm', min: 10, max: 200, step: 5, digits: 0, def: 100 }
        ],
        outputs: [
            { key: 'max', label: '最大のずれ', symbol: 'e_{max}', unit: 'g/m²', digits: 1, main: true }, SETTLE,
            { key: 'P', label: '最後の圧力', symbol: 'P', unit: 'kPa', digits: 1, main: true },
            { key: 'extra', label: 'むだになった亜鉛（平均）', symbol: 'ΔW', unit: 'g/m²', digits: 2, main: true },
            { key: 'rest', label: '最後に残るずれ', symbol: 'e_{∞}', unit: 'g/m²', digits: 2 },
            { key: 'P0', label: '始めの圧力', symbol: 'P_{0}', unit: 'kPa', digits: 1 },
            { key: 'wait', label: '付着量計までのむだ時間', symbol: 'T_{d}', unit: '秒', digits: 1 }
        ],
        calc: coating, axis: { x: 'ff', y: 'max' },
        charts: [respond('付着量', 'g/m²', 'フィードフォワードを0にすると、付着量計に板が届くまで何も直せないことが分かります。積分時間を短くしすぎると、遅れのために振れます。', function (x) { return x.W; }), operate('エアナイフの圧力', 'kPa', '速くなると、同じ付着量にするために高い圧力が要ります。')],
        formulas: [
            { title: '付着量の目安の式', tex: 'W ≈ K·D·\\sqrt{\\frac{v}{P}}', say: '距離・速さ・圧力の効き方を表す、単純な目安です。実際の係数と指数は、設備ごとの実績から決めます。', sub: function (x, o) { return '2.5 × ' + fmt(x.D, 1) + ' × √（' + fmt(x.v0, 0) + ' ÷ ' + fmt(o.P0, 1) + '）= ' + fmt(COAT_K * x.D * Math.sqrt(x.v0 / o.P0), 1) + ' g/m²'; } },
            { title: 'フィードフォワード', tex: 'P = P_{0}·(\\frac{v}{v_{0}})^{K_{ff}}', say: '上の式で W と D を変えないなら、圧力は速さに比例して上げます（強さ1.0）。', sub: function (x, o) { return fmt(o.P0, 1) + ' ×（' + fmt(x.v1, 0) + ' ÷ ' + fmt(x.v0, 0) + '）の ' + fmt(x.ff, 1) + ' 乗 = ' + fmt(o.P0 * Math.pow(x.v1 / x.v0, x.ff), 1) + ' kPa'; } },
            { title: 'むだ時間', tex: 'T_{d} = \\frac{L_{x}}{v_{1}}', say: '積分時間は、この時間より十分長くします。', sub: function (x, o) { return 'むだ時間 = ' + fmt(o.wait, 1) + ' 秒'; } },
            { title: '付着量と膜の厚さ', tex: 't = \\frac{W}{7.14}', say: 't は片面の膜の厚さ（μm）、7.14 は亜鉛の密度（g/cm³）です。', sub: function (x) { return fmt(x.W, 0) + ' g/m² = ' + fmt(x.W / 7.14, 1) + ' μm'; } }
        ]
    };

    // ============================================================
    // 5. 流量制御
    // ============================================================
    function flow(x) {
        const end = clamp(8 * x.tv + 8 * x.ti, 5, 200);
        const G = grid(end, Math.min(x.tv, 0.3));
        const dt = G.dt;
        const t0 = end * 0.1;
        const o = { t: [], y: [], y0: [], u: [], warn: [] };
        let open = x.x0, seen = 1, sum = 0;
        for (let i = 0; i < G.n; i++) {
            const t = i * dt;
            const root = Math.sqrt(1 - x.drop / 100 * rise(t, t0, 1));
            const q = open / x.x0 * root;                                        // 目標を1とした流量
            seen = lag(seen, q, 0.3, dt);
            const e = 1 - seen;
            const want = x.x0 * (1 + x.kp * (e + sum / x.ti));
            const cmd = clamp(want, 0, 100);
            if (cmd === want) sum += e * dt;
            open = lag(open, cmd, x.tv, dt);
            if (i % G.every) continue;
            o.t.push(t); o.y.push(q * x.q); o.y0.push(root * x.q); o.u.push(open);
        }
        const m = measure(o.t, o.y.map(function (y) { return y - x.q; }), x.q * 0.02, t0);
        const need = x.x0 / Math.sqrt(1 - x.drop / 100);
        if (need > 100) o.warn.push('弁を全開にしても足りません。ポンプの圧力を上げるか、始めの開度に余裕を持たせます。');
        else if (!m.ok) o.warn.push(LATE);
        return Object.assign(o, { max: m.max / x.q * 100, rest: m.rest / x.q * 100, settle: m.settle, ok: m.ok, uEnd: open, need: need });
    }
    const FLOW = {
        id: 'c_flow', title: '流量', lead: 'ほかで水を使って配管の圧力が下がった時、弁を開いて流量を一定に保つ制御です。',
        loop: ['目標の流量', '流量の調節器', '調節弁・ポンプ', '配管', '流量計'],
        how: [
            '流量計で流れる量を測り、目標より少なければ弁を開き、多ければ閉じます。',
            '冷却水・クーラント・酸・燃料ガス・空気など、多くの設備で使う基本の制御です。',
            '温度や形状の制御の内側で働くことも多く、外側の制御が「必要な流量」を決め、流量制御がそれを守ります（カスケード制御）。',
            '熱延の水冷では、弁を1本ずつ開け閉めして、通る板の速さと温度に合わせて本数を変えます。'
        ],
        care: ['弁は、開度の3〜7割で使うのが目安です。全開や全閉の近くでは、うまく調整できません。', '弁を急に閉じると、水の勢いで配管に大きな衝撃が出ます（水撃）。', '流量計や弁を外す前に、元弁を閉め、圧力を抜いたことを確かめます。酸や蒸気の配管では保護具を着けます。'],
        where: [['hsm', 'hsm_laminar'], ['pltcm', 'pltcm_tcm_coolant_sys'], ['pltcm', 'pltcm_acid_circulation'], ['zrm', 'coolant_pump'], ['cgl', 'cgl_combustion'], ['steel', 'steel_secondary_cooling']],
        inputs: [
            { key: 'q', label: '目標の流量', symbol: 'q', unit: 'L/min', min: 50, max: 10000, step: 50, digits: 0, def: 1000, log: true },
            { key: 'drop', label: '外乱：元の圧力が下がる割合', symbol: 'd', unit: '%', min: 5, max: 80, step: 5, digits: 0, def: 40 },
            { key: 'x0', label: '始めの弁の開度', symbol: 'x_{0}', unit: '%', min: 10, max: 95, step: 5, digits: 0, def: 50 },
            KP(0.8, 6), TI(1, 0.1, 20),
            { key: 'tv', label: '弁の動きの遅れ', symbol: 'T_{v}', unit: '秒', min: 0.1, max: 5, step: 0.1, digits: 1, def: 0.8 }
        ],
        outputs: [
            { key: 'max', label: '最大のずれ', symbol: 'e_{max}', unit: '%', digits: 1, main: true }, SETTLE,
            { key: 'rest', label: '最後に残るずれ', symbol: 'e_{∞}', unit: '%', digits: 2, main: true },
            { key: 'uEnd', label: '最後の弁の開度', symbol: 'x', unit: '%', digits: 1, main: true },
            { key: 'need', label: '必要な弁の開度', symbol: 'x_{n}', unit: '%', digits: 1 }
        ],
        calc: flow, axis: { x: 'drop', y: 'need' },
        charts: [respond('流量', 'L/min', '圧力が下がった瞬間に流量が落ち、弁が開くにつれて戻ります。比例ゲインを上げすぎると、弁の遅れのために振れます。', function (x) { return x.q; }), operate('弁の開度', '%', '圧力が下がった分だけ、弁を余計に開いて補います。100 %で頭打ちになります。')],
        formulas: [
            { title: '弁を通る流量', tex: 'q = C_{v}·x·\\sqrt{Δp}', say: '流量は弁の開度に比例し、圧力差の平方根に比例します。圧力が半分になっても、流量は約7割残ります。', sub: function (x) { return '√（1 − ' + fmt(x.drop / 100, 2) + '）= ' + fmt(Math.sqrt(1 - x.drop / 100), 3) + '（制御しない時の流量の割合）'; } }, PI,
            { title: '流量を保つために要る開度', tex: 'x_{n} = \\frac{x_{0}}{\\sqrt{1 − d}}', say: '100 %を超える時は、弁だけでは直せません。', sub: function (x, o) { return fmt(x.x0, 0) + ' ÷ ' + fmt(Math.sqrt(1 - x.drop / 100), 3) + ' = ' + fmt(o.need, 1) + ' %'; } }
        ]
    };

    // ============================================================
    // 6. 温度制御（焼鈍炉の板温）
    // ============================================================
    const HEAT = 389.2;                   // 板への熱の伝わりやすさ（m/min·mm）。0.8 mm・250 m/min・炉温900℃で、200℃の板が800℃になる例
    const T_IN = 200;                     // 炉へ入る板の温度（℃）
    const F_MIN = 400, F_MAX = 1100;      // 炉温の範囲（℃）
    function heat(x) {
        const pass = function (h) { return Math.exp(-HEAT / (x.v * h)); };     // 炉温との差が残る割合
        const need = function (h) { return (x.T - T_IN * pass(h)) / (1 - pass(h)); };
        const F0 = clamp(need(x.h0), F_MIN, F_MAX);
        const F1 = need(x.h1);
        const end = clamp(8 * x.tf + 3 * x.ti, 300, 9000) + x.lead;
        const G = grid(end, 5);
        const dt = G.dt;
        const t0 = Math.max(end * 0.1, x.lead + 2 * dt);
        const o = { t: [], y: [], y0: [], u: [], warn: [] };
        const strip = function (F, h) { return F - (F - T_IN) * pass(h); };
        let F = F0, seen = strip(F0, x.h0), sum = 0, bad = 0;
        for (let i = 0; i < G.n; i++) {
            const t = i * dt;
            const h = t >= t0 ? x.h1 : x.h0;
            const T = strip(F, h);
            seen = lag(seen, T, 5, dt);
            const e = x.T - seen;
            const plan = t >= t0 - x.lead ? x.ff * (clamp(F1, F_MIN, F_MAX) - F0) : 0;
            const want = F0 + plan + x.kp * (e + sum / x.ti);
            const cmd = clamp(want, F_MIN, F_MAX);
            if (cmd === want) sum += e * dt;
            F = lag(F, cmd, x.tf, dt);
            if (Math.abs(T - x.T) > 10) bad += dt;
            if (i % G.every) continue;
            o.t.push(t); o.y.push(T); o.y0.push(strip(F0, h)); o.u.push(F);
        }
        const m = measure(o.t, o.y.map(function (y) { return y - x.T; }), 5, t0);
        if (F1 > F_MAX || need(x.h0) > F_MAX) o.warn.push('必要な炉温が上限（' + F_MAX + ' ℃）を超えます。板の速さを下げて、温める時間を延ばします。');
        else if (!m.ok) o.warn.push(LATE);
        return Object.assign(o, { max: m.max, rest: m.rest, settle: m.settle, ok: m.ok, F: F, F1: F1, F0: F0, off: bad * x.v / 60 });
    }
    const HEATING = {
        id: 'c_heat', title: '温度', lead: '焼鈍炉に厚い板が入って温まりにくくなった時、炉の温度を直して板の温度を保つ制御です。',
        loop: ['目標の板の温度', '温度の調節器', '燃料と空気の量', '炉と板', '放射温度計'],
        how: [
            '板の温度を放射温度計で測り、目標より低ければ燃料を増やして炉を熱くします。燃料と空気の量は、内側の流量制御が合わせます。',
            '炉はれんがや鉄でできていて、温度がゆっくりしか変わりません。板が変わってから直すと、長い間、温度が外れます。',
            'そこで、溶接点の位置から次の板が来る時刻を予測し、前もって炉の温度を変え始めます（先行制御）。',
            '炉の温度を変えにくい時は、すばやく変えられる板の速さの方を調整します。',
            '熱延の加熱炉と水冷、亜鉛ポット、合金化炉でも、同じ考え方で温度を保ちます。'
        ],
        care: ['温度が低いと板が硬いまま残り、高すぎると強さが落ちたり、板が伸びて切れたりします。', '放射温度計は、表面の状態や煙で値がずれます。異常な値をそのまま信じず、ほかの計器と比べます。', '炉の中は可燃性の水素を含むガスです。空気を入れない手順と、ガス検知器を必ず守ります。'],
        where: [['cgl', 'cgl_radiant'], ['cgl', 'cgl_soaking'], ['cgl', 'cgl_ga_furnace'], ['hsm', 'hsm_furnace'], ['hsm', 'hsm_laminar'], ['pltcm', 'pltcm_ih']],
        inputs: [
            { key: 'T', label: '目標の板の温度', symbol: 'T_{s}', unit: '℃', min: 650, max: 880, step: 10, digits: 0, def: 800 },
            { key: 'h0', label: '始めの板厚', symbol: 'h_{0}', unit: 'mm', min: 0.4, max: 2, step: 0.05, digits: 2, def: 0.8 },
            { key: 'h1', label: '外乱：次の板の厚さ', symbol: 'h_{1}', unit: 'mm', min: 0.4, max: 2, step: 0.05, digits: 2, def: 1 },
            { key: 'v', label: '板の速さ', symbol: 'v', unit: 'm/min', min: 60, max: 330, step: 5, digits: 0, def: 250 },
            { key: 'ff', label: '先行制御の強さ', symbol: 'K_{ff}', unit: '', min: 0, max: 1.5, step: 0.1, digits: 1, def: 1 },
            { key: 'lead', label: '先行制御を始める早さ', symbol: 'T_{L}', unit: '秒前', min: 0, max: 600, step: 10, digits: 0, def: 60 },
            KP(2, 10), TI(200, 20, 2000),
            { key: 'tf', label: '炉の温度の遅れ', symbol: 'T_{f}', unit: '秒', min: 30, max: 900, step: 10, digits: 0, def: 180 }
        ],
        outputs: [
            { key: 'max', label: '最大のずれ', symbol: 'e_{max}', unit: '℃', digits: 1, main: true }, Object.assign({}, SETTLE, { digits: 0 }),
            { key: 'off', label: '±10 ℃を外れた板の長さ', symbol: 'L_{off}', unit: 'm', digits: 0, main: true },
            { key: 'F', label: '最後の炉の温度', symbol: 'T_{F}', unit: '℃', digits: 0, main: true },
            { key: 'rest', label: '最後に残るずれ', symbol: 'e_{∞}', unit: '℃', digits: 1 },
            { key: 'F0', label: '始めの炉の温度', symbol: 'T_{F0}', unit: '℃', digits: 0 },
            { key: 'F1', label: '次の板に要る炉の温度', symbol: 'T_{F1}', unit: '℃', digits: 0 }
        ],
        calc: heat, axis: { x: 'lead', y: 'off' },
        charts: [respond('板の温度', '℃', '先行制御を早く始めると、次の板のずれは減りますが、前の板が熱くなりすぎます。両方がいちばん小さくなる早さを探してみてください。', function (x) { return x.T; }), operate('炉の温度', '℃', '炉の温度はゆっくりしか変わりません。')],
        formulas: [
            { title: '板の温まり方', tex: 'T_{s} = T_{F} − (T_{F} − T_{in})·e^{−a/(v·h)}', say: '板が厚いほど、また速いほど、炉の温度に近づけません。a は熱の伝わりやすさをまとめた、説明用の値です。', sub: function (x, o) { return '厚さ ' + fmt(x.h1, 2) + ' mm・速さ ' + fmt(x.v, 0) + ' m/min → 必要な炉温 ' + fmt(o.F1, 0) + ' ℃'; } }, PI,
            { title: '先行制御', tex: 'ΔT_{F} = K_{ff}·(T_{F1} − T_{F0})', say: '次の板に要る炉の温度を先に計算し、溶接点が来る前（始める早さの秒数）から変え始めます。', sub: function (x, o) { return fmt(x.ff, 1) + ' ×（' + fmt(o.F1, 0) + ' − ' + fmt(o.F0, 0) + '）= ' + fmt(x.ff * (o.F1 - o.F0), 0) + ' ℃' ; } }
        ]
    };

    const PAGES = Object.freeze([TENSION, GAUGE, SHAPE, COATING, FLOW, HEATING]);
    PAGES.forEach(function (p) {
        p.simple = true;
        p.note = '仕組みを学ぶための、簡単にしたモデルです。値の大きさは代表例で、実機の調整にはそのまま使えません。';
    });
    /** その機器が関わる制御のページ */
    function forEquipment(id) { return PAGES.filter(function (p) { return p.where.some(function (w) { return w[1] === id; }); }); }

    global.ZRM.control = Object.freeze({ PAGES: PAGES, forEquipment: forEquipment, delayLine: delayLine, lag: lag });
})(window);
