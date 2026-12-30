/**
 * V30 理論式：三相交流モーターの加減速トルクと、トルク電流
 * theoryModels.js より先に読み込み、理論式の画面の1ページとして使う。単位は、トルク kN·m、慣性 kg·m²、回転数 回転/分
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const RAD = Math.PI / 30;         // 回転/分 → rad/s
    const fmt = function (v, d) { return global.ZRM.theory.fmt(v, d); };

    /** 回転数 n での磁束の割合。定格の回転数を超えると、電圧の上限のため磁束を弱める */
    const fluxAt = function (x, n) { return n > x.nb ? x.nb / n : 1; };

    function accel(x) {
        const J = x.Jm + x.JL / (x.i * x.i);                        // モーター軸に換算した慣性
        const dn = Math.max(0, x.n2 - x.n1);
        const alpha = dn * RAD / x.ta;
        const beta = dn * RAD / x.td;
        const Tn = x.P / (x.nb * RAD);                              // 定格トルク
        const Tf = Tn * x.loss / 100;
        const Ta = J * alpha / 1000;
        const Td = J * beta / 1000;
        const run = x.TL + Tf;                                      // 一定の速さで回す時のトルク
        const Te = run + Ta;
        const Tb = run - Td;
        const Kt0 = Tn * 1000 / x.iqn;                              // N·m/A
        const k = fluxAt(x, x.n2);
        const Kt = Kt0 * k;
        const iq = Te * 1000 / Kt;                                  // 最も大きくなるのは、加速の終わり
        const iqRun = run * 1000 / Kt;
        const iqB = Tb * 1000 / Kt;
        const id = x.id * k;
        const w2 = x.n2 * RAD;
        const spare = Tn * x.over / 100 * k - run;                  // 加速に使える余り
        const warn = [];
        if (!(dn > 0)) warn.push('到達する回転数が、始めの回転数以下です。加速も減速もしないものとして計算しています。');
        if (Math.abs(iq) > x.iqn * x.over / 100) warn.push('加速の終わりのトルク電流が、過負荷の上限（定格の ' + fmt(x.over, 0) + ' %）を超えます。加速時間を延ばすか、慣性を小さくします。');
        if (Math.abs(iqB) > x.iqn * x.over / 100) warn.push('減速の始めのトルク電流が、過負荷の上限を超えます。減速時間を延ばします。');
        if (spare <= 0) warn.push('一定の速さで回すだけで上限に達するため、この回転数までは加速できません。');
        if (x.n2 > x.nb) warn.push('定格の回転数を超えるため、磁束を ' + fmt(k * 100, 0) + ' % に弱めています。同じトルクでも、トルク電流は ' + fmt(1 / k, 2) + ' 倍要ります。');
        return {
            J: J, GD2: 4 * J, alpha: alpha, beta: beta, Tn: Tn, Tf: Tf, Ta: Ta, Td: Td, run: run, Te: Te, Tb: Tb, Kt0: Kt0, Kt: Kt, k: k, iq: iq, iqRun: iqRun, iqB: iqB,
            rate: iq / x.iqn * 100, rms: Math.sqrt(iq * iq + id * id) / Math.SQRT2, kW: Te * w2, kWB: Tb * w2,
            psi: Kt / (1.5 * x.p), f: x.p * x.n2 / 60, E: 0.5 * J * (w2 * w2 - Math.pow(Math.min(x.n1, x.n2) * RAD, 2)) / 1e6,
            tMin: spare > 0 ? J * dn * RAD / 1000 / spare : 0, canAccel: spare > 0, warn: warn
        };
    }

    /** 加速・一定・減速の時刻 t での [回転数, トルク, iq] */
    function profileAt(x, o, t) {
        const hold = Math.max(1, (x.ta + x.td) * 0.35);
        const dn = Math.max(0, x.n2 - x.n1);
        const n = t < x.ta ? x.n1 + dn * t / x.ta : t < x.ta + hold ? x.n1 + dn : Math.max(x.n1, x.n1 + dn * (1 - (t - x.ta - hold) / x.td));
        const T = o.run + (t < x.ta ? o.Ta : t < x.ta + hold ? 0 : -o.Td);
        return [n, T, T * 1000 / (o.Kt0 * fluxAt(x, n)), x.ta + hold + x.td];
    }

    const PAGE = {
        id: 'accel', title: 'モーターの加減速', lead: '圧延機やリールの三相交流モーターを、決めた時間で加速・減速する時に要るトルクと、そのトルクを作る電流（トルク電流 iq）を調べます。',
        inputs: [
            { key: 'n1', label: '始めの回転数', symbol: 'n_{1}', unit: '回転/分', min: 0, max: 1500, step: 10, digits: 0, def: 0 },
            { key: 'n2', label: '到達する回転数', symbol: 'n_{2}', unit: '回転/分', min: 10, max: 2000, step: 10, digits: 0, def: 500 },
            { key: 'ta', label: '加速時間', symbol: 't_{a}', unit: '秒', min: 0.5, max: 60, step: 0.1, digits: 1, def: 6, log: true },
            { key: 'td', label: '減速時間', symbol: 't_{d}', unit: '秒', min: 0.5, max: 60, step: 0.1, digits: 1, def: 5, log: true },
            { key: 'TL', label: '負荷のトルク（圧延・張力。モーター軸）', symbol: 'T_{L}', unit: 'kN·m', min: 0, max: 400, step: 1, digits: 0, def: 40 },
            { key: 'JL', label: '機械側の慣性モーメント（ロール・コイルなど）', symbol: 'J_{L}', unit: 'kg·m²', min: 0, max: 60000, step: 100, digits: 0, def: 8000 },
            { key: 'i', label: '減速比（モーター ÷ 機械の回転数）', symbol: 'i', unit: '', min: 0.3, max: 12, step: 0.1, digits: 1, def: 2 },
            { key: 'P', label: '定格出力', symbol: 'P_{n}', unit: 'kW', min: 50, max: 12000, step: 50, digits: 0, def: 5000 },
            { key: 'nb', label: '定格の回転数', symbol: 'n_{b}', unit: '回転/分', min: 50, max: 1800, step: 10, digits: 0, def: 500 },
            { key: 'over', label: '過負荷の上限（定格に対して）', symbol: 'k', unit: '%', min: 100, max: 250, step: 5, digits: 0, def: 175 },
            { key: 'Jm', label: 'モーターの慣性モーメント', symbol: 'J_{m}', unit: 'kg·m²', min: 1, max: 20000, step: 10, digits: 0, def: 3000, adv: true },
            { key: 'iqn', label: '定格のトルク電流（波高値）', symbol: 'i_{qn}', unit: 'A', min: 50, max: 6000, step: 10, digits: 0, def: 1400, adv: true },
            { key: 'id', label: '磁束を作る電流（波高値）', symbol: 'i_{d}', unit: 'A', min: 0, max: 2000, step: 10, digits: 0, def: 450, adv: true },
            { key: 'p', label: '極対数', symbol: 'p', unit: '', min: 1, max: 12, step: 1, digits: 0, def: 3, adv: true },
            { key: 'loss', label: '軸受・風損のトルク（定格に対して）', symbol: 'T_{f}/T_{n}', unit: '%', min: 0, max: 15, step: 0.5, digits: 1, def: 3, adv: true }
        ],
        outputs: [
            { key: 'Ta', label: '加速トルク', symbol: 'T_{a}', unit: 'kN·m', digits: 1, main: true },
            { key: 'Te', label: '加速中のモーターのトルク', symbol: 'T_{e}', unit: 'kN·m', digits: 1, main: true },
            { key: 'iq', label: '加速中のトルク電流（最大）', symbol: 'i_{q}', unit: 'A', digits: 0, main: true },
            { key: 'tMin', label: '上限で加速した時の最短時間', symbol: 't_{min}', unit: '秒', digits: 2, main: true },
            { key: 'rate', label: '定格のトルク電流に対する割合', symbol: 'i_{q}/i_{qn}', unit: '%', digits: 0 },
            { key: 'rms', label: '相電流（実効値）', symbol: 'I', unit: 'A', digits: 0 },
            { key: 'iqRun', label: '一定の速さで回る時のトルク電流', symbol: 'i_{q0}', unit: 'A', digits: 0 },
            { key: 'Tb', label: '減速中のモーターのトルク', symbol: 'T_{e}′', unit: 'kN·m', digits: 1 },
            { key: 'iqB', label: '減速中のトルク電流（始め）', symbol: 'i_{q}′', unit: 'A', digits: 0 },
            { key: 'Tn', label: '定格トルク', symbol: 'T_{n}', unit: 'kN·m', digits: 1 },
            { key: 'J', label: 'モーター軸に換算した慣性', symbol: 'J', unit: 'kg·m²', digits: 0 },
            { key: 'GD2', label: 'はずみ車効果', symbol: 'GD^{2}', unit: 'kg·m²', digits: 0 },
            { key: 'kW', label: '加速の終わりの出力', symbol: 'N', unit: 'kW', digits: 0 },
            { key: 'E', label: '加速で蓄えるエネルギー', symbol: 'E', unit: 'MJ', digits: 2 }
        ],
        calc: accel,
        axis: { x: 'ta', y: 'iq' },
        charts: [
            {
                id: 'profile', name: '加速・一定・減速の時間の動き',
                draw: function (x, o) {
                    const end = profileAt(x, o, 0)[3];
                    const s = [{ name: '回転数', points: [] }, { name: 'トルク', points: [] }, { name: 'iq', dash: true, points: [] }];
                    for (let i = 0; i <= 240; i++) {
                        const t = end * i / 240;
                        const p = profileAt(x, o, t);
                        s[0].points.push([t, p[0] / x.nb * 100]);
                        s[1].points.push([t, p[1] / o.Tn * 100]);
                        s[2].points.push([t, p[2] / x.iqn * 100]);
                    }
                    return {
                        xName: '時間（秒）', yName: '定格に対する割合（%）', series: s,
                        note: '加速の間だけ、慣性を加速する分のトルクが上乗せされます。速さが一定になると負荷の分だけに戻り、減速の間は逆に慣性が機械を回すので、モーターのトルクは小さくなります。0 % を下回る所は、モーターが発電機になって電気を戻しています（回生）。'
                    };
                }
            },
            {
                id: 'time', name: '加速時間とトルク電流',
                draw: function (x, o) {
                    const list = [];
                    const hi = Math.max(x.ta * 2.5, 10);
                    for (let i = 0; i <= 100; i++) { const t = 0.5 + (hi - 0.5) * i / 100; list.push([t, accel(Object.assign({}, x, { ta: t })).iq]); }
                    const lim = x.iqn * x.over / 100;
                    return {
                        xName: '加速時間（秒）', yName: 'トルク電流 iq（A）', y1: Math.max(lim * 1.6, o.iq * 1.2), series: [{ name: '必要な iq', points: list }, { name: '過負荷の上限', dash: true, points: [[0.5, lim], [hi, lim]] }],
                        marks: [{ x: x.ta, y: o.iq, name: '今の値 ' + fmt(o.iq, 0) + ' A' }],
                        note: '加速時間を半分にすると、加速トルクは2倍になります。破線より上は、ドライブ装置の上限を超えて使えません。'
                    };
                }
            }
        ],
        formulas: [
            { title: '慣性モーメントをモーター軸にまとめる', tex: 'J = J_{m} + \\frac{J_{L}}{i^{2}}　　GD^{2} = 4·J', say: '減速機の先にある機械の慣性は、減速比の2乗で割ると、モーター軸で感じる大きさになります。古い資料では、4倍した GD²（はずみ車効果）で書かれています。',
                sub: function (x, o) { return 'J = ' + fmt(x.Jm, 0) + ' + ' + fmt(x.JL, 0) + ' ÷ ' + fmt(x.i, 1) + '² = ' + fmt(o.J, 0) + ' kg·m²'; } },
            { title: '角加速度', tex: 'α = \\frac{2π}{60}·\\frac{n_{2} − n_{1}}{t_{a}}', say: '1秒の間に、回る速さをどれだけ変えるかです。',
                sub: function (x, o) { return 'α =（' + fmt(x.n2, 0) + ' − ' + fmt(x.n1, 0) + '）÷ 9.55 ÷ ' + fmt(x.ta, 1) + ' = ' + fmt(o.alpha, 2) + ' rad/s²'; } },
            { title: '加速トルク', tex: 'T_{a} = J·α', say: '重い物ほど、また短い時間で速くするほど、大きなトルクが要ります。',
                sub: function (x, o) { return 'T_a = ' + fmt(o.J, 0) + ' × ' + fmt(o.alpha, 2) + ' ÷ 1,000 = ' + fmt(o.Ta, 1) + ' kN·m'; } },
            { title: '加速中と減速中のモーターのトルク', tex: 'T_{e} = T_{L} + T_{f} + J·α　　T_{e}′ = T_{L} + T_{f} − J·α′', say: '加速の時は、負荷のトルクに加速の分を足します。減速の時は、慣性が負荷を助けるので引きます。負になった分は、モーターがブレーキになって電気を電源へ戻します（回生）。',
                sub: function (x, o) { return '加速 ' + fmt(x.TL, 0) + ' + ' + fmt(o.Tf, 1) + ' + ' + fmt(o.Ta, 1) + ' = ' + fmt(o.Te, 1) + ' kN·m　減速 ' + fmt(x.TL, 0) + ' + ' + fmt(o.Tf, 1) + ' − ' + fmt(o.Td, 1) + ' = ' + fmt(o.Tb, 1) + ' kN·m' + (o.Tb < 0 ? '（回生）' : ''); } },
            { title: '定格トルク', tex: 'T_{n} = \\frac{60}{2π}·\\frac{P_{n}}{n_{b}} ≈ 9.55·\\frac{P_{n}}{n_{b}}', say: '同じ出力でも、ゆっくり回るモーターほどトルクは大きく、体も大きくなります。',
                sub: function (x, o) { return 'T_n = 9.55 × ' + fmt(x.P, 0) + ' ÷ ' + fmt(x.nb, 0) + ' = ' + fmt(o.Tn, 1) + ' kN·m'; } },
            { title: 'トルク電流', tex: 'i_{q} = \\frac{T_{e}}{K_{t}}　　K_{t} = \\frac{3}{2}·p·ψ', say: '磁束が一定なら、トルクはトルク電流に比例します。ドライブ装置は、速さの指令から加速トルクを先に計算し、その分の iq を前もって足します（加減速補償）。速さがずれてから直すより、遅れが小さくなります。',
                sub: function (x, o) { return 'K_t = 1.5 × ' + fmt(x.p, 0) + ' × ' + fmt(o.psi, 2) + ' Wb = ' + fmt(o.Kt, 1) + ' N·m/A　i_q = ' + fmt(o.Te * 1000, 0) + ' ÷ ' + fmt(o.Kt, 1) + ' = ' + fmt(o.iq, 0) + ' A'; } },
            { title: '三相の相電流', tex: 'I = \\frac{\\sqrt{i_{d}^{2} + i_{q}^{2}}}{\\sqrt{2}}', say: '電流計に出る実効値です。磁束を作る電流 id と、トルクを作る電流 iq は直角の関係なので、2乗して足します。',
                sub: function (x, o) { return 'I = ' + fmt(o.rms, 0) + ' A'; } },
            { title: '弱め磁束（定格の回転数を超える時）', tex: 'ψ = ψ_{n}·\\frac{n_{b}}{n}　　n > n_{b}', say: '速く回すほどモーターの中に生まれる電圧が上がり、ドライブ装置の出せる電圧に届いてしまいます。そこで磁束を弱めて電圧を抑えます。その代わり、同じトルクに要る iq が増えます。',
                sub: function (x, o) { return '磁束の割合 ' + fmt(o.k * 100, 0) + ' %'; } },
            { title: '最も短い加速時間', tex: 't_{min} = \\frac{J·(ω_{2} − ω_{1})}{k·T_{n}·\\frac{ψ}{ψ_{n}} − T_{L} − T_{f}}', say: '出せる上限のトルクから、負荷の分を引いた残りが加速に使えます。負荷が大きいほど、加速は遅くなります。',
                sub: function (x, o) { return o.canAccel ? 't_min = ' + fmt(o.tMin, 2) + ' 秒' : '加速に使えるトルクが残りません'; } }
        ],
        note: 'トルク電流は、d-q 軸で電流の振幅が変わらない変換（相対変換）を使う時の波高値です。定格出力・慣性・電流は、大形の圧延機用モーターを想定した説明用の例で、特定の機械の値ではありません。電流が増える所では、到達する回転数での磁束を使って最も大きい値を出しています。'
    };

    global.ZRM.theoryDrive = Object.freeze({ PAGE: PAGE, accel: accel, profileAt: profileAt });
})(window);
