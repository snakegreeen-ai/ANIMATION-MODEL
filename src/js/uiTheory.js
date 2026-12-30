/**
 * V20 理論式の画面：入力のつまみ、計算結果、関係グラフ、関係表、式の一覧
 * 計算は theoryModels.js。文字はすべて textContent で入れる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const LINE_COLORS = ['#e0803a', '#3a9ad9', '#3fae72'];      // 黒基調・白基調のどちらでも見える色

    /** 式の文字列を、分数・根号・添字の付いた要素に組む */
    function renderFormula(tex) {
        const make = global.ZRM.uiKit.make;
        const src = String(tex);
        let i = 0;
        function group() {
            if (src[i] !== '{') return make('span', '', src[i] === undefined ? '' : src[i++]);
            i += 1;
            const box = parse('}');
            i += 1;
            return box;
        }
        function parse(stop) {
            const box = make('span', 'fx-row');
            let text = '';
            const flush = function () { if (text) { box.appendChild(make('span', '', text)); text = ''; } };
            while (i < src.length && src[i] !== stop) {
                const c = src[i];
                if (c === '_' || c === '^') { flush(); i += 1; const el = make(c === '_' ? 'sub' : 'sup'); el.appendChild(group()); box.appendChild(el); }
                else if (src.startsWith('\\frac', i)) {
                    flush(); i += 5;
                    const el = make('span', 'fx-frac');
                    const a = group();
                    const b = group();
                    a.classList.add('fx-num'); b.classList.add('fx-den');
                    el.appendChild(a); el.appendChild(b); box.appendChild(el);
                } else if (src.startsWith('\\sqrt', i)) {
                    flush(); i += 5;
                    const el = make('span', 'fx-sqrt');
                    el.appendChild(make('span', 'fx-root', '√'));
                    const b = group();
                    b.classList.add('fx-body');
                    el.appendChild(b); box.appendChild(el);
                } else { text += c; i += 1; }
            }
            flush();
            return box;
        }
        const root = make('span', 'fx');
        while (i < src.length) { const at = i; root.appendChild(parse('\u0000')); if (i === at) break; }
        return root;
    }

    /** 折れ線グラフ。series: [{ name, points: [[x,y]], dash }]、marks: [{ x, y, name }] */
    function drawChart(canvas, opt) {
        const css = getComputedStyle(document.documentElement);
        const col = function (n) { return css.getPropertyValue(n).trim() || '#888'; };
        const ratio = Math.min(2, global.devicePixelRatio || 1);
        const W = Math.max(280, canvas.clientWidth || 560);
        const H = Math.max(180, canvas.clientHeight || 270);
        canvas.width = Math.round(W * ratio);
        canvas.height = Math.round(H * ratio);
        const g = canvas.getContext('2d');
        if (!g) return;
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        g.fillStyle = col('--bg-inset');
        g.fillRect(0, 0, W, H);
        const pts = [].concat.apply([], opt.series.map(function (s) { return s.points; })).filter(function (p) { return isFinite(p[0]) && isFinite(p[1]); });
        if (!pts.length) return;
        const lo = function (k) { return Math.min.apply(null, pts.map(function (p) { return p[k]; })); };
        const hi = function (k) { return Math.max.apply(null, pts.map(function (p) { return p[k]; })); };
        let x0 = opt.x0 === undefined ? lo(0) : opt.x0;
        let x1 = hi(0);
        let y0 = Math.min(opt.y0 === undefined ? 0 : opt.y0, lo(1));
        let y1 = opt.y1 === undefined ? hi(1) : opt.y1;
        if (!(x1 > x0)) x1 = x0 + 1;
        if (!(y1 > y0)) y1 = y0 + 1;
        y1 += (y1 - y0) * 0.08;
        const L = 66, R = 18, T = 30, B = 44;
        const X = function (v) { return L + (v - x0) / (x1 - x0) * (W - L - R); };
        const Y = function (v) { return H - B - (v - y0) / (y1 - y0) * (H - T - B); };
        const tick = function (a, b) { const raw = (b - a) / 5; const p = Math.pow(10, Math.floor(Math.log10(raw))); const n = raw / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; };
        const label = function (v, st) { return global.ZRM.theory.fmt(Math.abs(v) < st / 1e6 ? 0 : v, Math.max(0, Math.min(5, -Math.floor(Math.log10(st) + 1e-9)))); };
        g.font = '12px "Yu Gothic UI","Meiryo",sans-serif';
        g.lineWidth = 1;
        const sx = tick(x0, x1);
        const sy = tick(y0, y1);
        g.strokeStyle = col('--border');
        g.fillStyle = col('--text-muted');
        g.textAlign = 'center';
        g.textBaseline = 'top';
        for (let v = Math.ceil(x0 / sx - 1e-9) * sx; v <= x1 + sx * 1e-6; v += sx) { g.beginPath(); g.moveTo(X(v), T); g.lineTo(X(v), H - B); g.stroke(); g.fillText(label(v, sx), X(v), H - B + 5); }
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        for (let v = Math.ceil(y0 / sy - 1e-9) * sy; v <= y1 + sy * 1e-6; v += sy) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke(); g.fillText(label(v, sy), L - 7, Y(v)); }
        g.fillStyle = col('--text');
        g.textAlign = 'right';
        g.fillText(opt.xName, W - R, H - 11);
        g.textAlign = 'left';
        g.fillText(opt.yName, 8, 13);
        opt.series.forEach(function (s, k) {
            g.strokeStyle = LINE_COLORS[(s.color === undefined ? k : s.color) % 3];
            g.lineWidth = 2.5;
            g.setLineDash(s.dash ? [7, 5] : []);
            g.beginPath();
            let pen = false;
            s.points.forEach(function (p) {
                if (!isFinite(p[1])) { pen = false; return; }
                const y = Math.max(T, Math.min(H - B, Y(p[1])));
                if (pen) g.lineTo(X(p[0]), y); else g.moveTo(X(p[0]), y);
                pen = true;
            });
            g.stroke();
        });
        g.setLineDash([]);
        // 線の名前は右上に並べ、色だけに頼らず線の種類も示す
        if (opt.series.length > 1) {
            let x = W - R;
            opt.series.slice().reverse().forEach(function (s, q) {
                const k = opt.series.length - 1 - q;
                x -= g.measureText(s.name).width;
                g.fillStyle = col('--text');
                g.fillText(s.name, x, 13);
                g.strokeStyle = LINE_COLORS[(s.color === undefined ? k : s.color) % 3];
                g.setLineDash(s.dash ? [5, 3] : []);
                g.beginPath(); g.moveTo(x - 24, 13); g.lineTo(x - 5, 13); g.stroke();
                x -= 36;
            });
            g.setLineDash([]);
        }
        (opt.marks || []).forEach(function (m) {
            if (!isFinite(m.x) || !isFinite(m.y)) return;
            const px = X(Math.max(x0, Math.min(x1, m.x)));
            const py = Math.max(T, Math.min(H - B, Y(m.y)));
            g.fillStyle = col('--accent');
            g.strokeStyle = col('--bg-inset');
            g.lineWidth = 2;
            g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fill(); g.stroke();
            if (!m.name) return;
            const w = g.measureText(m.name).width;
            g.fillStyle = col('--text');
            g.textAlign = 'left';
            g.fillText(m.name, px + 10 + w > W - R ? px - 10 - w : px + 10, Math.max(T + 8, py - 12));
        });
    }

    /**
     * @param {Object} opt { getLine(): { id, state }, pages（省くと理論式）, name（要素のIDの頭）, onWhere(line, id), nameOf(line, id) }
     */
    function createTheoryView(dialog, opt) {
        const Z = global.ZRM;
        const K = Z.theory;
        const PAGES = opt.pages || K.PAGES;
        const NS = opt.name || 'theory';
        const make = Z.uiKit.make;
        const setText = Z.uiKit.setText;
        const root = dialog ? dialog.querySelector('.theory-body') : null;
        const tabsEl = dialog ? dialog.querySelector('.theory-tabs') : null;
        const inputs = {};
        const axis = {};
        // 制御のページ（simple）は、時間の動きの図から見せる
        PAGES.forEach(function (p) { inputs[p.id] = K.clean(p, null); axis[p.id] = { x: p.axis.x, y: p.axis.y, chart: p.simple ? p.charts[0].id : p.id === 'motor' ? 'wave' : p.id === 'accel' ? 'profile' : '' }; });
        let page = PAGES[0];
        let ui = null;
        let stands = [];

        function button(cls, text, fn) { const b = make('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
        const symbol = function (s) { const el = renderFormula(s || ''); el.classList.add('fx-inline'); return el; };
        const visible = function (list) { return list.filter(function (f) { return !f.when || f.when(inputs[page.id]); }); };
        // 幅の広い量は、つまみを対数の目盛りにする（小さい値も合わせやすい）
        const toPos = function (f, v) { return f.log ? Math.log(v / f.min) / Math.log(f.max / f.min) * 1000 : v; };
        const fromPos = function (f, p) { const v = f.log ? f.min * Math.pow(f.max / f.min, p / 1000) : p; return Math.round(v / f.step) * f.step; };

        function setInput(key, v) {
            const next = Object.assign({}, inputs[page.id]);
            next[key] = v;
            inputs[page.id] = K.clean(page, next);
        }

        function inputRow(f) {
            const row = make('div', 'theory-input');
            const head = make('div', 'theory-input-head');
            const name = make('label', '', f.label);
            head.appendChild(name);
            if (f.options) {
                const sel = make('select');
                f.options.forEach(function (o) { const e = make('option', '', o.label); e.value = o.value; sel.appendChild(e); });
                sel.value = inputs[page.id][f.key];
                sel.id = NS + '-' + f.key;
                name.htmlFor = sel.id;
                sel.addEventListener('change', function () {
                    setInput(f.key, sel.value);
                    // 熱間と冷間では、板厚・硬さ・摩擦の大きさがまるで違うため、代表の値に入れ替える
                    if (f.key === 'mode') Object.assign(inputs.rolling, K.clean(page, sel.value === 'hot' ? { mode: 'hot', h1: 20, red: 35, D: 760, k: 150, mu: 0.3, sb: 3, sf: 5, vR: 200, M: 6000 } : null));
                    build();
                });
                row.appendChild(head);
                row.appendChild(sel);
                return row;
            }
            if (f.symbol) head.appendChild(symbol(f.symbol));
            const num = make('input', 'theory-num');
            num.type = 'number';
            num.min = String(f.min); num.max = String(f.max); num.step = 'any';
            num.id = NS + '-' + f.key;
            name.htmlFor = num.id;
            const box = make('span', 'theory-num-wrap');
            box.appendChild(num);
            box.appendChild(make('span', 'theory-unit', f.unit));
            const bar = make('input', 'standalone-slider');
            bar.type = 'range';
            bar.min = String(f.log ? 0 : f.min); bar.max = String(f.log ? 1000 : f.max); bar.step = String(f.log ? 1 : f.step);
            bar.setAttribute('aria-label', f.label);
            const show = function (except) {
                const v = inputs[page.id][f.key];
                if (except !== num) num.value = String(Number(v.toFixed(f.digits + (f.log ? 1 : 0))));
                if (except !== bar) bar.value = String(toPos(f, v));
            };
            bar.addEventListener('input', function () { setInput(f.key, Math.max(f.min, fromPos(f, Number(bar.value)))); show(bar); refresh(); });
            num.addEventListener('input', function () {
                if (num.value.trim() === '' || !isFinite(Number(num.value))) return;      // 入力の途中は計算しない
                setInput(f.key, Number(num.value)); show(num); refresh();
            });
            num.addEventListener('change', function () { show(); });
            show();
            row.appendChild(head);
            row.appendChild(box);
            row.appendChild(bar);
            return row;
        }

        function build() {
            if (!root) return;
            ui = { out: {}, subs: [] };
            root.textContent = '';
            Array.from(tabsEl.children).forEach(function (b) { const on = b.dataset.page === page.id; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });

            // 左：入力
            const left = make('section', 'theory-left');
            left.appendChild(make('p', 'theory-lead', page.lead));
            const act = make('div', 'theory-actions');
            if (page.id === 'rolling') {
                const pick = make('select', 'theory-stand');
                pick.setAttribute('aria-label', '取り込むスタンド');
                ui.pick = pick;
                act.appendChild(pick);
                ui.load = button('btn-secondary', '今の運転を取り込む', function () {
                    const name = stands[Number(pick.value)] && stands[Number(pick.value)].name;
                    refreshStands();                                        // 画面を開いた後も運転は進むため、押した時の値を使う
                    const s = stands.find(function (d) { return d.name === name; });
                    if (!s) return;
                    inputs.rolling = Object.assign({}, s.input);
                    ui = null;
                    build();
                    setText(ui.live, s.name + ' の値を取り込みました。シミュレーターが表示している荷重は ' + K.fmt(s.force, 0) + ' kN です。この値は見せるための設定値なので、式の結果とは一致しません。');
                });
                act.appendChild(ui.load);
            }
            act.appendChild(button('btn-ghost-sm', '初期値に戻す', function () { inputs[page.id] = K.clean(page, null); build(); }));
            left.appendChild(act);
            ui.live = make('p', 'theory-live');
            left.appendChild(ui.live);
            const main = visible(page.inputs);
            main.filter(function (f) { return !f.adv; }).forEach(function (f) { left.appendChild(inputRow(f)); });
            const adv = main.filter(function (f) { return f.adv; });
            if (adv.length) {
                const more = make('details', 'theory-more');
                more.appendChild(make('summary', '', 'モーターと減速機の定数'));
                adv.forEach(function (f) { more.appendChild(inputRow(f)); });
                left.appendChild(more);
            }
            root.appendChild(left);

            // 右：結果・グラフ・関係表・式
            const right = make('section', 'theory-right');
            ui.warn = make('div', 'theory-warn');
            ui.warn.setAttribute('role', 'status');
            if (page.loop) right.appendChild(loopView(page));
            const cards = make('div', 'theory-cards');
            page.outputs.forEach(function (o) {
                const c = make('div', 'theory-card' + (o.main ? ' is-main' : ''));
                const t = make('span', 'metric-label', o.label + ' ');
                t.appendChild(symbol(o.symbol));
                const v = make('strong');
                c.appendChild(t); c.appendChild(v);
                cards.appendChild(c);
                ui.out[o.key] = v;
            });
            right.appendChild(cards);
            right.appendChild(ui.warn);

            const bar = make('div', 'theory-axis');
            const select = function (label, list, value, fn) {
                const w = make('label', 'select-wrap');
                w.appendChild(make('span', '', label));
                const s = make('select');
                list.forEach(function (o) { const e = make('option', '', o[1]); e.value = o[0]; s.appendChild(e); });
                s.value = value;
                s.addEventListener('change', function () { fn(s.value); });
                w.appendChild(s);
                bar.appendChild(w);
                return w;
            };
            const ax = axis[page.id];
            const charts = visible(page.charts);
            if (ax.chart && !charts.some(function (c) { return c.id === ax.chart; })) ax.chart = '';
            select('グラフ', [['', '2つの量の関係']].concat(charts.map(function (c) { return [c.id, c.name]; })), ax.chart, function (v) { ax.chart = v; axisX.hidden = axisY.hidden = Boolean(v); refresh(); });
            const nums = main.filter(function (f) { return !f.options; });
            if (!nums.some(function (f) { return f.key === ax.x; })) ax.x = page.axis.x;
            const axisX = select('横軸', nums.map(function (f) { return [f.key, f.label]; }), ax.x, function (v) { ax.x = v; refresh(); });
            const axisY = select('縦軸', page.outputs.map(function (f) { return [f.key, f.label]; }), ax.y, function (v) { ax.y = v; refresh(); });
            axisX.hidden = axisY.hidden = Boolean(ax.chart);
            right.appendChild(bar);
            ui.canvas = make('canvas', 'theory-canvas');
            ui.canvas.setAttribute('role', 'img');
            right.appendChild(ui.canvas);
            ui.note = make('p', 'theory-note');
            right.appendChild(ui.note);

            if (page.how) right.appendChild(adviceView(page));
            right.appendChild(make('h3', '', 'パラメータの関係：1つの値を10 %増やすと、結果はどれだけ変わるか'));
            ui.table = make('table', 'theory-table');
            const wrap = make('div', 'theory-scroll');
            wrap.appendChild(ui.table);
            right.appendChild(wrap);

            right.appendChild(make('h3', '', '理論式'));
            if (page.note) right.appendChild(make('p', 'theory-note', page.note));
            visible(page.formulas).forEach(function (f) {
                const box = make('article', 'theory-formula');
                box.appendChild(make('h4', '', f.title));
                const fx = make('div', 'theory-scroll theory-fx');
                f.tex.split('　　').forEach(function (part) { fx.appendChild(renderFormula(part)); });
                box.appendChild(fx);
                box.appendChild(make('p', '', f.say));
                const sub = make('p', 'theory-sub');
                box.appendChild(sub);
                ui.subs.push([sub, f]);
                right.appendChild(box);
            });
            root.appendChild(right);
            refresh();
            refreshStands();
        }

        /** 制御の輪。目標 → 調節器 → 動かす物 → 設備 → 測る物 → 調節器へ戻る */
        function loopView(p) {
            const box = make('div', 'loop');
            box.setAttribute('role', 'img');
            box.setAttribute('aria-label', '制御の輪：' + p.loop.join(' から ') + ' へ進み、測った値を調節器へ戻す');
            ['目標値', '調節器', '動かす物', '設備', '測る物'].forEach(function (role, i) {
                if (i) box.appendChild(make('b', 'loop-arrow', '→'));
                const b = make('div', 'loop-box' + (i === 1 ? ' is-brain' : ''));
                b.appendChild(make('small', '', role));
                b.appendChild(make('span', '', p.loop[i]));
                box.appendChild(b);
            });
            box.appendChild(make('div', 'loop-back', '↑ 測った値を調節器へ戻し、目標との差を直し続ける（フィードバック）'));
            return box;
        }
        /** 仕組み・注意点・使われている所 */
        function adviceView(p) {
            const box = make('div', 'advice');
            const list = function (title, items, cls) { const s = make('section', cls); s.appendChild(make('h3', '', title)); const ul = make('ul'); items.forEach(function (t) { ul.appendChild(make('li', '', t)); }); s.appendChild(ul); box.appendChild(s); };
            list('仕組み', p.how, '');
            list('注意点', p.care, 'is-care');
            const w = make('div', 'tour-chips');
            w.appendChild(make('span', '', '3Dで見る'));
            p.where.forEach(function (q) {
                const name = opt.nameOf ? opt.nameOf(q[0], q[1]) : '';
                if (name) w.appendChild(button('chip', name, function () { dialog.close(); opt.onWhere(q[0], q[1]); }));
            });
            box.appendChild(w);
            return box;
        }

        function chartOf(x, o) {
            const ax = axis[page.id];
            const own = page.charts.find(function (c) { return c.id === ax.chart; });
            if (own && own.draw) return own.draw(x, o);
            const out = function (k) { return page.outputs.find(function (f) { return f.key === k; }); };
            const N = 70;
            const list = [];
            if (ax.chart === 'gauge') {
                for (let i = 0; i <= N; i++) { const red = 1 + 54 * i / N; const s = K.solveForce(Object.assign({}, x, { red: red })); list.push([s.h2, s.P]); }
                const top = Math.min(o.P * 2, Math.max.apply(null, list.map(function (p) { return p[1]; })));
                const h0 = Math.max(0, o.S);
                return {
                    xName: '板厚・ロールのすき間（mm）', yName: '荷重（kN）', x0: Math.min(o.h2 * 0.6, h0 * 0.95), y1: top,
                    series: [{ name: '板をつぶす荷重', points: list.concat([[x.h1, 0]]).sort(function (a, b) { return a[0] - b[0]; }) }, { name: '圧延機の伸び', dash: true, points: [[h0, (h0 - o.S) * x.M], [o.S + top / x.M, top]] }],
                    marks: [{ x: o.h2, y: o.P, name: '交点 = 出側の板厚 ' + K.fmt(o.h2, 3) + ' mm' }],
                    note: '板をつぶすのに要る荷重と、圧延機が伸びて出せる荷重がつり合う交点で、出側の板厚が決まります。破線を左へ動かす（すき間を狭める）と、板は薄くなります。'
                };
            }
            if (ax.chart === 'hill') {
                const p = K.pressure(x, o, 120);
                const peak = p.reduce(function (a, b) { return b[1] > a[1] ? b : a; });
                return { xName: '出口からの距離（mm）', yName: '圧力（MPa）', series: [{ name: '圧力', points: p }], marks: [{ x: peak[0], y: peak[1], name: '中立点' }], note: '左端が板の出口、右端が入口です。摩擦があると中央の圧力が高くなり、丘のような形になります。張力を上げると両端が下がり、丘全体が低くなります。' };
            }
            if (ax.chart === 'step') {
                const T = Math.max(0.05, o.tau * 5);
                for (let i = 0; i <= N; i++) { const t = T * i / N; list.push([t, o.sdv * (1 - Math.exp(-t / o.tau))]); }
                return { xName: '時間（秒）', yName: '応力（MPa）', series: [{ name: '応力', points: list }], marks: [{ x: o.tau, y: o.sdv * (1 - Math.exp(-1)), name: '時定数 τ（約63 %）' }], note: '速度差を急に付けても、張力はすぐには落ち着きません。ロール間が短く、板が速いほど早く立ち上がります。' };
            }
            if (ax.chart === 'wave') {
                const names = ['u相', 'v相', 'w相'];
                const s = names.map(function (n) { return { name: n, points: [] }; });
                for (let i = 0; i <= 120; i++) { const th = 4 * Math.PI * i / 120; K.phases(o, th).forEach(function (v, k) { s[k].points.push([th * 180 / Math.PI, v]); }); }
                const d = x.type === 'pm' ? -x.id : x.id;
                s.push({ name: 'id', color: 1, dash: true, points: [[0, d], [720, d]] }, { name: 'iq', color: 0, dash: true, points: [[0, x.iq], [720, x.iq]] });
                return { xName: '電気角（度）', yName: '電流（A）', y0: -o.amp, series: s, note: '実線は三相の電流（波）、破線は同じ電流を d-q 軸で見たものです。波だった電流が、止まった2つの値になります。' };
            }
            if (ax.chart === 'taper') {
                const id = [];
                for (let i = 0; i <= N; i++) { const D = 520 + 1680 * i / N; list.push([D, K.iqFor(x, o.T, D)]); id.push([D, page.calc(Object.assign({}, x, { Dc: D })).T]); }
                return { xName: 'コイルの外径（mm）', yName: 'iq（A）', series: [{ name: '必要な iq', points: list }], marks: [{ x: x.Dc, y: x.iq, name: '今の値' }], note: '張力 ' + K.fmt(o.T, 1) + ' kN を保つには、コイルが太るのに合わせて iq を増やします。iq を今の値のまま変えないと、張力は外径520 mmで ' + K.fmt(id[0][1], 1) + ' kN、2,200 mmで ' + K.fmt(id[N][1], 1) + ' kN になります。' };
            }
            const fx = page.inputs.find(function (f) { return f.key === ax.x; });
            const fy = out(ax.y);
            for (let i = 0; i <= N; i++) { const v = fx.min + (fx.max - fx.min) * i / N; list.push([v, page.calc(Object.assign({}, x, { [ax.x]: v }))[ax.y]]); }
            const unit = function (f) { return f.label + (f.unit ? '（' + f.unit + '）' : ''); };
            return { xName: unit(fx), yName: unit(fy), series: [{ name: fy.label, points: list }], marks: [{ x: x[ax.x], y: o[ax.y], name: '今の値 ' + K.fmt(o[ax.y], fy.digits) + (fy.unit ? ' ' + fy.unit : '') }], note: 'ほかの値を今のまま固定し、' + fx.label + 'だけを変えた時の' + fy.label + 'です。' };
        }

        function refresh() {
            if (!ui) return;
            const x = inputs[page.id];
            const o = page.calc(x);
            page.outputs.forEach(function (f) { setText(ui.out[f.key], f.key === 'settle' && o.ok === false ? '落ち着かない' : f.key === 'tMin' && o.canAccel === false ? '加速できない' : K.fmt(o[f.key], f.digits) + (f.unit ? ' ' + f.unit : '')); });
            ui.warn.textContent = '';
            o.warn.forEach(function (w) { ui.warn.appendChild(make('p', '', w)); });
            ui.subs.forEach(function (s) { setText(s[0], '今の値：' + s[1].sub(x, o)); });
            const c = chartOf(x, o);
            setText(ui.note, c.note);
            ui.canvas.setAttribute('aria-label', c.yName + 'と' + c.xName + 'のグラフ。' + c.note);
            drawChart(ui.canvas, c);

            const mains = page.outputs.filter(function (f) { return f.main; });
            ui.table.textContent = '';
            const head = make('tr');
            head.appendChild(make('th', '', '増やす値'));
            mains.forEach(function (m) { head.appendChild(make('th', '', m.label)); });
            ui.table.appendChild(head);
            K.influence(page, x, 0.1).forEach(function (r) {
                const tr = make('tr');
                const th = make('th', '', r.input.label + (r.zero ? '（今は0）' : r.whole ? '（1つ増）' : ''));
                th.scope = 'row';
                tr.appendChild(th);
                // 制御のページは、ずれが0に近いと割合が意味を持たないため、変わった量をそのまま出す
                (page.simple ? r.diff : r.change).forEach(function (v, i) {
                    const digits = page.simple ? mains[i].digits : 1;
                    const none = r.zero || Math.abs(v) < 0.5 * Math.pow(10, -digits);
                    tr.appendChild(make('td', none ? 'is-none' : v > 0 ? 'is-up' : 'is-down', r.zero ? '−' : none ? '変わらない' : (v > 0 ? '↑ +' : '↓ −') + K.fmt(Math.abs(v), digits) + ' ' + (page.simple ? mains[i].unit : '%')));
                });
                ui.table.appendChild(tr);
            });
        }

        /** 取り込めるスタンドの一覧を、今の運転に合わせる */
        function refreshStands() {
            if (!ui || !ui.pick) return;
            const line = opt.getLine();
            stands = K.liveStands(line.id, line.state);
            ui.pick.textContent = '';
            stands.forEach(function (s, i) { const e = make('option', '', s.name); e.value = String(i); ui.pick.appendChild(e); });
            ui.pick.hidden = stands.length < 2;
            ui.load.disabled = !stands.length;
            ui.load.title = stands.length ? '' : '圧延している時だけ取り込めます';
            if (!stands.length) setText(ui.live, ['zrm', 'pltcm', 'hsm'].indexOf(line.id) === -1 ? 'このラインには、取り込める圧延の値がありません。' : '今は圧延していないため、運転の値は取り込めません。');
        }

        function open(id) {
            const usable = Boolean(dialog && typeof dialog.showModal === 'function');
            const p = PAGES.find(function (q) { return q.id === id; });
            if (id !== undefined && !p) return false;
            if (!usable) return false;
            if (p) page = p;
            if (!dialog.open) dialog.showModal();
            build();
            return true;
        }
        if (tabsEl) PAGES.forEach(function (p) {
            const b = button('tab-btn', p.title, function () { page = p; build(); root.scrollTop = 0; });
            b.dataset.page = p.id;
            b.setAttribute('role', 'tab');
            tabsEl.appendChild(b);
        });
        if (dialog) dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
        global.addEventListener('resize', function () { if (dialog && dialog.open) refresh(); });
        /** 続きからの再開。値は、画面で入れた時と同じ検査を通す */
        function restore(id, raw) {
            const p = PAGES.find(function (q) { return q.id === id; });
            if (!p) return false;
            inputs[p.id] = K.clean(p, raw);
            return open(p.id);
        }
        return { open: open, restore: restore, isOpen: function () { return Boolean(dialog && dialog.open); }, getInput: function () { return Object.assign({}, inputs[page.id]); }, getPage: function () { return page.id; } };
    }

    global.ZRM.uiTheory = Object.freeze({ create: createTheoryView, renderFormula: renderFormula, drawChart: drawChart });
})(window);
