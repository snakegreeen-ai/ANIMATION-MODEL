/**
 * V12 運転室の圧延モニター
 * 運転室のHMI画面へ、いまの運転と連動する圧延画面を約1秒ごとに描く。
 * 1ライン分の4画面（圧延・形状と板厚・傾向・追跡）を1枚の画像にまとめ、運転室の近くを見ている間だけ描き直す。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const FONT = '"Yu Gothic UI","Meiryo",sans-serif';
    const W = 768;                          // 1画面の大きさ（画素）
    const H = 480;
    const NEAR = 32;                        // この距離(m)より近い時だけ描き直す
    const HISTORY = 120;
    const PAGE = Object.freeze({ mill: 0, shape: 1, trend: 2, track: 3 });
    const C = Object.freeze({ bg: '#08141d', panel: '#0f2433', bar: '#143a56', line: '#2c5673', text: '#e4f0f8', sub: '#8fb3c9', on: '#35d07f', off: '#50687a', warn: '#ffb43a', bad: '#ff5a4d', cyan: '#4fc3f7', hot: '#ff8a3c' });

    // kf: 変形抵抗(MPa) / stiff: ミル剛性(kN/mm) / share: 荷重の割合 / draft: 圧下の割合（板厚が決まっていない時）
    const MILLS = Object.freeze({
        zrm: Object.freeze({ title: 'ZRM 20段ミル リバース圧延', names: ['20段ミル'], high: [20], kf: 950, stiff: 5200, share: [1], width: 1240 }),
        pltcm: Object.freeze({ title: 'PLTCM 5スタンド タンデム圧延', names: ['1STD', '2STD', '3STD', '4STD', '5STD'], high: [6, 6, 6, 6, 6], kf: 720, stiff: 5000, share: [0.94, 1, 0.97, 0.95, 0.90], draft: Z.PLTCM_DRAFT, width: 1240 }),
        cgl: Object.freeze({ title: 'CGL 調質圧延', names: ['SPM'], high: [4], kf: 420, stiff: 4500, share: [1], width: 1240 }),
        hsm: Object.freeze({ title: '熱延 粗・仕上圧延', names: ['R1', 'R2', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7'], high: [2, 4, 4, 4, 4, 4, 4, 4, 4], hot: true, kf: 150, stiff: 6000, share: [1, 1, 1, 0.98, 0.92, 0.80, 0.72, 0.60, 0.50], width: 1240 })
    });

    const own = function (o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); };
    const num = function (v, d) { const n = Number(v); return v !== null && v !== '' && isFinite(n) ? n : (d || 0); };
    const fmt = function (v, d) { return isFinite(v) ? Number(v).toLocaleString('ja-JP', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) : '-'; };

    /**
     * 運転状態から、画面へ出すスタンド別の値を求める。
     * 板厚・速度は「どのスタンドでも単位時間に通る量は同じ」という関係から、動力とギャップは荷重と板厚から計算する。
     */
    function snapshot(lineId, state) {
        if (!own(MILLS, lineId)) return null;
        const M = MILLS[lineId];
        const st = state && typeof state === 'object' ? state : {};
        const t = st.telemetry && typeof st.telemetry === 'object' ? st.telemetry : {};
        const speed = Math.max(0, num(t.lineSpeedMpm));
        const force = Math.max(0, num(t.rollingForceKn));
        const hIn = Math.max(0.01, num(t.hInMm, 1));
        const hOut = Math.max(0.01, num(t.hOutMm, hIn));
        const width = Math.max(100, num(t.trimWidthMm) || num(t.widthMm) || M.width);
        const tIn = num(t.tensionInKn);
        const tOut = num(t.tensionOutKn);
        const rolling = speed > 0 && force > 0;
        const n = M.names.length;
        // 各スタンドの入側・出側の板厚
        let pairs;
        let act = M.names.map(function () { return rolling; });
        if (lineId === 'pltcm') {
            let h = hIn;
            const total = M.draft.reduce(function (a, b) { return a + b; }, 0);
            pairs = M.draft.map(function (d) { const a = h; h = h * Math.pow(hOut / hIn, d / total); return [a, h]; });
        } else if (lineId === 'hsm') {
            const P = Z.HSM_LAYOUT.PASSES;
            const f = P.f.map(function (v) { return v * 1000; });
            const e = P.r2[P.r2.length - 1] * 1000;
            const rough = hOut > e - 0.01;
            const r1 = rough && hOut >= P.r1[P.r1.length - 1] * 1000 - 0.01;
            pairs = [r1 ? [hIn, hOut] : [Z.HSM_LAYOUT.SLAB_T * 1000, P.r1[P.r1.length - 1] * 1000], rough && !r1 ? [hIn, hOut] : [P.r1[P.r1.length - 1] * 1000, e]]
                .concat(f.map(function (v, i) { return [i ? f[i - 1] : e, v]; }));
            act = M.names.map(function (x, i) { return rolling && (rough ? i === (r1 ? 0 : 1) : i > 1); });
        } else {
            pairs = [[hIn, hOut]];
        }
        const stands = pairs.map(function (p, i) {
            const on = act[i];
            const v = on ? speed * hOut / p[1] : 0;
            const f = on ? force * M.share[i] : 0;
            const kw = width / 1000 * p[1] / 1000 * v / 60 * M.kf * 1000 * Math.log(p[0] / p[1]) / 0.85;
            return {
                name: M.names[i], high: M.high[i], on: on, hIn: p[0], hOut: p[1], reduction: (1 - p[1] / p[0]) * 100,
                speed: v, force: f, gap: p[1] - f / M.stiff, power: on ? Math.max(0, kw) : 0, tension: tIn + (tOut - tIn) * (i + 1) / n
            };
        });
        return {
            lineId: lineId, title: M.title, rolling: rolling, playing: Boolean(st.isPlaying), rollChange: st.mode === 'roll_change',
            speed: speed, force: force, hIn: hIn, hOut: hOut, width: width, tensionIn: tIn, tensionOut: tOut, stands: stands,
            hot: Boolean(M.hot), tempIn: num(t.barTempC), tempOut: num(t.finishTempC),
            shape: Array.isArray(t.shapeProfile) ? t.shapeProfile.slice(0, 41).map(function (v) { return num(v); }) : [],
            text: String(t.directionText || ''), hydraulic: num(t.hydraulicMpa), telemetry: t, state: st
        };
    }

    /** 上半分のロールの並び [x, 板からの高さ, 半径]。high は段数 */
    function rollStack(high, k) {
        const q = high === 20 ? [[0, 4, 4], [-5, 13, 5.5], [5, 13, 5.5], [-12, 25, 7.5], [0, 26, 6.5], [12, 25, 7.5], [-24, 38, 9], [-8.5, 42, 9], [8.5, 42, 9], [24, 38, 9]]
            : high === 6 ? [[0, 8, 8], [0, 26, 10], [0, 52, 16]]
            : high === 2 ? [[0, 21, 21]]
            : [[0, 9, 9], [0, 37, 19]];
        return q.map(function (c) { return [c[0] * k, c[1] * k, c[2] * k]; });
    }

    const kits = {};

    function createKit(lineId) {
        const canvas = document.createElement('canvas');
        canvas.width = W * 2;
        canvas.height = H * 2;
        const g = canvas.getContext('2d');
        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.anisotropy = 8;
        const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
        const history = [];
        const places = [];
        let drawn = 0;

        const rect = function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); };
        const text = function (s, x, y, px, color, align, maxW) {
            g.fillStyle = color || C.text;
            g.font = 'bold ' + px + 'px ' + FONT;
            g.textAlign = align || 'left';
            g.textBaseline = 'middle';
            if (maxW) g.fillText(String(s), x, y, maxW); else g.fillText(String(s), x, y);
        };
        const line = function (a, color, w) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); a.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); };
        // 運転中のわずかなゆらぎ（画面が生きていることを示す。±0.4%）
        const live = function (v, k) { return v * (1 + 0.004 * Math.sin(drawn * 1.7 + k * 2.1)); };

        function frame(page, s) {
            rect(0, 0, W, H, C.bg);
            rect(0, 0, W, 44, C.bar);
            text(s.title, 14, 23, 22, C.text, 'left', 400);
            const mode = s.rollChange ? ['ロール組替中', C.warn] : !s.playing ? ['一時停止', C.off] : s.rolling ? ['圧延中', C.on] : ['待機', C.cyan];
            rect(W - 146, 8, 134, 28, mode[1]);
            text(mode[0], W - 79, 23, 18, '#07131b', 'center');
            text(page, W - 160, 23, 18, C.sub, 'right');
            rect(0, H - 34, W, 34, C.bar);
            text(s.text, 14, H - 16, 17, C.text, 'left', W - 28);
        }
        function tile(x, y, w, label, value, unit, color) {
            rect(x, y, w, 58, C.panel);
            text(label, x + 10, y + 15, 15, C.sub);
            text(value, x + w - 10 - (unit ? 14 * unit.length * 0.62 + 6 : 0), y + 39, 27, color || C.on, 'right', w - 30);
            if (unit) text(unit, x + w - 8, y + 43, 14, C.sub, 'right');
        }

        /** 圧延機の並びと、スタンド別の表 */
        function drawMill(s) {
            frame('圧延モニター', s);
            const tw = (W - 28 - 24) / 4;
            tile(14, 52, tw, '圧延速度', fmt(live(s.speed, 1)), 'm/min', C.warn);
            tile(14 + (tw + 8), 52, tw, '板厚 入側→出側', fmt(s.hIn, s.hIn < 10 ? 2 : 0) + '→' + fmt(s.hOut, s.hOut < 10 ? 2 : 0), 'mm');
            tile(14 + (tw + 8) * 2, 52, tw, '荷重（最大）', fmt(live(s.force, 2)), 'kN');
            if (s.hot) tile(14 + (tw + 8) * 3, 52, tw, '温度 材料／仕上出側', (s.tempIn ? fmt(s.tempIn) : '-') + '/' + (s.tempOut ? fmt(s.tempOut) : '-'), '℃', C.hot);
            else tile(14 + (tw + 8) * 3, 52, tw, '張力 入側／出側', fmt(s.tensionIn) + '/' + fmt(s.tensionOut), 'kN', C.cyan);
            // 圧延機の絵
            const n = s.stands.length;
            const lx = 118;
            const cw = (W - lx - 14) / n;
            const y0 = 177;
            for (let i = 0; i <= n; i++) {
                const a = i ? lx + cw * (i - 0.5) : 14;
                const b = i < n ? lx + cw * (i + 0.5) : W - 14;
                const h = i ? s.stands[i - 1].hOut : s.stands[0].hIn;
                const th = 1.5 + 7 * Math.sqrt(h / s.stands[0].hIn);
                const on = i ? s.stands[i - 1].on : s.stands[0].on;
                rect(a, y0 - th / 2, b - a, th, on ? (s.hot ? C.hot : C.cyan) : C.off);
            }
            s.stands.forEach(function (d, i) {
                const x = lx + cw * (i + 0.5);
                g.lineWidth = 2;
                g.strokeStyle = d.on ? C.on : C.off;
                g.fillStyle = d.on ? '#12412d' : '#1b2b37';
                rollStack(d.high, Math.min(1, cw / 74)).forEach(function (q) {
                    [-1, 1].forEach(function (k) { g.beginPath(); g.arc(x + q[0], y0 + k * (3 + q[1]), q[2], 0, Math.PI * 2); g.fill(); g.stroke(); });
                });
            });
            // スタンド別の値
            const rows = [
                ['スタンド', function (d) { return d.name; }, C.text],
                ['速度 m/min', function (d, i) { return fmt(live(d.speed, i)); }, C.warn],
                ['荷重 kN', function (d, i) { return fmt(live(d.force, i + 3)); }, C.on],
                ['出側板厚 mm', function (d) { return fmt(d.hOut, d.hOut < 10 ? 3 : 1); }, C.text],
                ['圧下率 %', function (d) { return d.on ? fmt(d.reduction, 1) : '-'; }, C.text],
                ['ギャップ mm', function (d) { return d.on ? fmt(d.gap, 2) : '-'; }, C.cyan],
                ['動力 kW', function (d, i) { return fmt(live(d.power, i + 7)); }, C.text]
            ];
            const top = 242;
            const rh = 28;
            rows.forEach(function (r, k) {
                rect(14, top + k * rh, W - 28, rh - 2, k ? (k % 2 ? C.panel : '#0b1c29') : C.bar);
                text(r[0], 20, top + k * rh + 14, 15, C.sub, 'left', 94);
                s.stands.forEach(function (d, i) { text(r[1](d, i), lx + cw * (i + 1) - 8, top + k * rh + 14, n > 6 ? 16 : 20, d.on || !k ? r[2] : C.off, 'right', cw - 10); });
            });
        }

        /** 板の幅方向の伸びと、板厚の偏差 */
        function drawShape(s) {
            frame('形状・板厚制御', s);
            text('形状（幅方向の伸び I-unit）', 16, 62, 17, C.sub);
            rect(14, 76, W - 28, 190, C.panel);
            const mid = 171;
            line([[14, mid], [W - 14, mid]], C.line, 1.5);
            const p = s.shape.length ? s.shape : [0];
            const bw = (W - 60) / p.length;
            const max = Math.max(6, Math.max.apply(null, p.map(Math.abs)));
            p.forEach(function (v, i) {
                const q = s.rolling ? v + 0.25 * Math.sin(drawn * 0.9 + i * 1.3) : 0;
                const h = q / max * 82;
                rect(30 + i * bw, h > 0 ? mid - h : mid, bw - 4, Math.max(2, Math.abs(h)), Math.abs(q) > 10 ? C.bad : Math.abs(q) > 5 ? C.warn : C.on);
            });
            text('操作側', 22, 256, 14, C.sub);
            text('駆動側', W - 22, 256, 14, C.sub, 'right');
            text('+' + fmt(max), W - 20, 88, 14, C.sub, 'right');
            text('出側板厚の偏差（µm）', 16, 284, 17, C.sub);
            rect(14, 296, W - 28, 92, C.panel);
            line([[14, 342], [W - 14, 342]], C.line, 1.5);
            [306, 378].forEach(function (y) { g.setLineDash([6, 6]); line([[14, y], [W - 14, y]], C.bad, 1); g.setLineDash([]); });
            const pts = history.map(function (h, i) { return [14 + (W - 28) * i / (HISTORY - 1), 342 - h.dev * 7]; });
            if (pts.length > 1) line(pts, C.cyan, 2);
            const w = (W - 28 - 16) / 3;
            const f = s.stands.filter(function (d) { return d.on; });
            const b = s.rolling ? 1 : 0;
            [['自動板厚制御（AGC）', b ? '入' : '待機'], ['ベンディング力', fmt(b * live(s.lineId === 'cgl' ? 320 : 780, 4)) + ' kN'], ['動作中のスタンド', f.length + ' / ' + s.stands.length]].forEach(function (d, i) {
                rect(14 + i * (w + 8), 398, w, 40, C.panel);
                text(d[0], 24 + i * (w + 8), 418, 15, C.sub);
                text(d[1], 4 + (i + 1) * (w + 8), 418, 19, b ? C.on : C.off, 'right');
            });
        }

        function drawTrend(s) {
            frame('傾向（直近' + HISTORY + '秒）', s);
            [['圧延速度', 'speed', 'm/min', C.warn], ['圧延荷重', 'force', 'kN', C.on], s.hot ? ['仕上出側温度', 'temp', '℃', C.hot] : ['出側張力', 'tension', 'kN', C.cyan]].forEach(function (d, k) {
                const y = 54 + k * 130;
                rect(14, y, W - 28, 122, C.panel);
                for (let i = 1; i < 8; i++) line([[14 + i * (W - 28) / 8, y + 30], [14 + i * (W - 28) / 8, y + 118]], '#17364a', 1);
                let max = 1;
                history.forEach(function (h) { max = Math.max(max, h[d[1]]); });
                text(d[0], 24, y + 16, 17, d[3]);
                text('最大 ' + fmt(max), W - 250, y + 16, 15, C.sub, 'right');
                text(fmt(live(num(history.length ? history[history.length - 1][d[1]] : 0), k)) + ' ' + d[2], W - 24, y + 16, 20, C.text, 'right');
                const pts = history.map(function (h, i) { return [14 + (W - 28) * i / (HISTORY - 1), y + 116 - 80 * h[d[1]] / max]; });
                if (pts.length > 1) line(pts, d[3], 2.5);
            });
        }

        function bars(list, y) {
            list.forEach(function (d, i) {
                const yy = y + i * 44;
                rect(14, yy, W - 28, 38, C.panel);
                text(d[0], 26, yy + 20, 17, C.sub, 'left', 210);
                rect(250, yy + 10, 330, 18, '#071420');
                rect(250, yy + 10, 330 * Math.max(0, Math.min(1, num(d[1]))), 18, d[3] || C.cyan);
                text(d[2], W - 24, yy + 20, 19, C.text, 'right', 150);
            });
        }
        /** 溶接点の現在地（PLTCM / CGL 共用） */
        function drawWeldRail(t) {
            const S = Z.weldTracker.stationsOf(t);
            const r = Z.weldTracker.toRatio(t.weldPos === undefined ? null : t.weldPos, S);
            const x = function (k) { return 52 + (W - 104) * k; };
            line([[x(0), 106], [x(1), 106]], C.line, 8);
            if (r !== null) line([[x(0), 106], [x(r), 106]], C.cyan, 8);
            S.forEach(function (q, i) { const k = i / (S.length - 1); rect(x(k) - 7, 99, 14, 14, r !== null && k <= r ? C.cyan : C.off); text(q[0], x(k), i % 2 ? 140 : 76, 14, C.text, 'center', 84); });
            if (r !== null) { g.fillStyle = drawn % 2 ? C.bad : '#ffd0ca'; g.beginPath(); g.arc(x(r), 106, 12, 0, Math.PI * 2); g.fill(); }
        }
        /** ライン全体の追跡。ラインごとに見るものが違う */
        function drawTrack(s) {
            const t = s.telemetry;
            if (s.lineId === 'pltcm') {
                frame('溶接点追跡', s);
                drawWeldRail(t);
                const lp = Array.isArray(t.looperPct) ? t.looperPct : [0, 0, 0];
                const v = Array.isArray(t.sectionMpm) ? t.sectionMpm : [0, 0, 0, 0];
                bars([['入側ルーパー', lp[0] / 100, fmt(num(lp[0])) + ' %'], ['中間ルーパー', lp[1] / 100, fmt(num(lp[1])) + ' %'], ['圧延前ルーパー', lp[2] / 100, fmt(num(lp[2])) + ' %'],
                    ['入側速度', v[0] / 600, fmt(num(v[0])) + ' m/min', C.warn], ['酸洗速度', v[1] / 300, fmt(num(v[1])) + ' m/min', C.warn], ['トリマー速度', v[2] / 450, fmt(num(v[2])) + ' m/min', C.warn], ['圧延機入側速度', v[3] / 300, fmt(num(v[3])) + ' m/min', C.warn]], 168);
            } else if (s.lineId === 'hsm') {
                frame('温度・材料追跡', s);
                const T = function (name, v) { return [name, num(v) / 1300, num(v) ? fmt(num(v)) + ' ℃' : '-', C.hot]; };
                bars([T('加熱炉', t.furnaceTempC), T('圧延材', t.barTempC), T('仕上出側', t.finishTempC), T('巻取り', t.coilTempC), ['巻取機1 コイル径', num(t.dc1DiaMm) / 2000, fmt(num(t.dc1DiaMm)) + ' mm'], ['巻取機2 コイル径', num(t.dc2DiaMm) / 2000, fmt(num(t.dc2DiaMm)) + ' mm'],
                    ['冷却水', num(t.coolantLpm) / 100000, fmt(num(t.coolantLpm)) + ' L/min', C.cyan]], 62);
            } else if (s.lineId === 'cgl') {
                frame('ライン監視', s);
                drawWeldRail(t);
                bars([['入側ルーパー', num(t.entryLooperPct) / 100, fmt(num(t.entryLooperPct)) + ' %'], ['中間ルーパー', num(t.midLooperPct) / 100, fmt(num(t.midLooperPct)) + ' %'], ['出側ルーパー', num(t.exitLooperPct) / 100, fmt(num(t.exitLooperPct)) + ' %'],
                    ['めっき速度', num(t.lineSpeedMpm) / 400, fmt(num(t.lineSpeedMpm)) + ' m/min', C.warn], ['SPM速度', num(t.midSpeedMpm) / 400, fmt(num(t.midSpeedMpm)) + ' m/min', C.warn],
                    ['均熱温度', num(t.soakTempC) / 1000, fmt(num(t.soakTempC)) + ' ℃', C.hot], ['亜鉛ポット温度', num(t.potTempC) / 1000, fmt(num(t.potTempC)) + ' ℃', C.hot]], 168);
            } else {
                frame('パススケジュール', s);
                const n = [3, 5, 7].indexOf(s.state.passCount) >= 0 ? s.state.passCount : 5;
                const cols = [['パス', 70], ['方向', 170], ['入側 mm', 300], ['出側 mm', 420], ['速度 m/min', 560], ['荷重 kN', 700]];
                rect(14, 54, W - 28, 32, C.bar);
                cols.forEach(function (c) { text(c[0], c[1], 71, 16, C.sub, 'center'); });
                Z.buildPassSchedules(n).forEach(function (p, i) {
                    const now = num(t.currentPass) === p.pass;
                    rect(14, 88 + i * 34, W - 28, 32, now ? '#1c5b3e' : i % 2 ? C.panel : '#0b1c29');
                    [p.pass, p.dir > 0 ? '右 →' : '← 左', fmt(p.hIn, 2), fmt(p.hOut, 2), fmt(p.speedMpm), fmt(p.forceKn)].forEach(function (v, k) { text(v, cols[k][1], 105 + i * 34, 18, now ? '#ffffff' : C.text, 'center'); });
                });
                bars([['左リール', num(t.ltrRadiusMm) / 900, fmt(num(t.ltrRadiusMm)) + ' mm'], ['右リール', num(t.rtrRadiusMm) / 900, fmt(num(t.rtrRadiusMm)) + ' mm']], 344);
            }
        }

        const pages = [drawMill, drawShape, drawTrend, drawTrack];
        return {
            material: material,
            places: places,
            sample: function (s) {
                history.push({ speed: s.speed, force: s.force, tension: Math.max(0, s.tensionOut), temp: s.tempOut, dev: s.rolling ? 1.6 * Math.sin(history.length * 0.7 + drawn * 0.31) + 0.9 * Math.sin(drawn * 1.9) : 0 });
                while (history.length > HISTORY) history.shift();
            },
            draw: function (s) {
                drawn += 1;
                pages.forEach(function (fn, i) {
                    g.save();
                    g.translate((i % 2) * W, (i >> 1) * H);
                    g.beginPath();
                    g.rect(0, 0, W, H);
                    g.clip();
                    try { fn(s); } finally { g.restore(); }
                });
                texture.needsUpdate = true;
            },
            canvas: canvas,
            getDrawCount: function () { return drawn; }
        };
    }
    function kitOf(lineId) {
        if (!own(MILLS, lineId)) return null;
        kits[lineId] = kits[lineId] || createKit(lineId);
        return kits[lineId];
    }

    /**
     * 画面を1枚付ける。o = { line, page:'mill'|'shape'|'trend'|'track', w, h, at:[x,y,z], ry, rx, id }
     * 画面は、回さない時に +Z を向く。黒い縁も一緒に作る。
     */
    function addPanel(parent, mats, o) {
        const kit = kitOf(o.line);
        if (!kit) return null;
        const i = own(PAGE, o.page) ? PAGE[o.page] : 0;
        const u = new THREE.Group();
        u.position.set(o.at[0], o.at[1], o.at[2]);
        u.rotation.set(o.rx || 0, o.ry || 0, 0, 'YXZ');
        const geo = new THREE.PlaneGeometry(o.w, o.h);
        const uv = geo.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 2) + 0.002 + uv.getX(k) * 0.996) / 2, (1 - (i >> 1) + 0.002 + uv.getY(k) * 0.996) / 2);
        const face = new THREE.Mesh(geo, kit.material);
        face.position.z = 0.004;
        face.name = 'mill_monitor';
        ['noTint', 'noDim', 'noShadow', 'selfLit'].forEach(function (f) { face.userData[f] = true; });
        face.castShadow = face.receiveShadow = false;
        u.add(Z.makeBox(o.w + 0.05, o.h + 0.05, 0.035, mats.hoseRubber, 0, 0, -0.016), face);
        if (o.id) Z.tagEquipment(u, o.id);
        parent.add(u);
        kit.places.push(u);
        return u;
    }

    const at = new THREE.Vector3();
    let time = 0;
    let nextAt = 0;
    let lastKey = '';
    /** 毎フレーム呼ぶ。約1秒ごとに記録し、画面の近くを見ている時だけ描く */
    function update(dt, camera, lineId, state) {
        const kit = own(kits, lineId) ? kits[lineId] : null;
        if (!kit || !kit.places.length || !camera) return false;
        time += dt > 0 && isFinite(dt) ? dt : 0;
        // ライン・工程・運転モードが変わった時は、1秒を待たずに描き直す
        const st = state || {};
        const key = [lineId, st.stepIndex, st.mode, st.isPlaying].join('|');
        const changed = key !== lastKey;
        if (!changed && time < nextAt) return false;
        lastKey = key;
        nextAt = time + 1.0;
        const s = snapshot(lineId, state);
        if (s.playing || changed) kit.sample(s);
        const near = kit.places.some(function (p) { return p.getWorldPosition(at).distanceTo(camera.position) < NEAR; });
        if (!near && kit.getDrawCount()) return false;
        kit.draw(s);
        return true;
    }

    Z.millMonitor = Object.freeze({
        PAGE: PAGE, MILLS: MILLS, snapshot: snapshot, addPanel: addPanel, update: update,
        getKit: function (lineId) { return own(kits, lineId) ? kits[lineId] : null; }
    });
})(window);
