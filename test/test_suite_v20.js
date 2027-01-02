/**
 * V20 追加テスト：理論式、制御のしくみ、全体の流れ、見学モード、学習モード、用語集、単位の変換、やさしい説明、安全の説明
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV20Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const near = function (a, b, rate, name) { assert(Math.abs(a - b) <= Math.abs(b) * rate + 1e-9, name + '：' + a + '（期待 ' + b + '）'); };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = line === 'zrm' ? c.app.simEngine : c.app[line + 'Engine'];
            e.reset();
            e.setPlaying(false);
            return { win: c.win, doc: c.win.document, Z: c.win.ZRM, app: c.app, ui: c.app.uiCtrl, L: c.app.uiCtrl.learn, e: e, sm: c.app.sceneMgr, im: c.app.interactionMgr };
        }
        function close(c) {
            c.doc.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
            c.L.tour.setAuto(false);
            c.L.tour.stop();
            c.L.setMode('visit');
            c.L.setLevel('easy');
            setHazard(c, false);
            c.im.selectEquipment(null, false);
            c.ui.setPanelVisible('right', false);
            c.e.reset();
            c.app.switchLine('zrm');
            c.ui.goView('overview');
            c.sm.update(5);
        }
        function setHazard(c, on) { const t = c.doc.getElementById('toggle-hazard'); t.checked = on; t.dispatchEvent(new c.win.Event('change')); }
        function page(c, id) { return c.Z.theory.PAGES.find(function (p) { return p.id === id; }); }
        const key = function (c, k) { c.doc.dispatchEvent(new c.win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); };
        function runCaseOn(id, cat, title, line, fn) { runCase(id, cat, title, function () { const c = open(line); try { fn(c); } finally { close(c); } }); }
        /** 荷重が出る場面まで進める */
        function toRolling(c, line) {
            const type = { zrm: 'rolling', pltcm: 'steady_and_prep2', hsm: 'coil' }[line];
            c.e.jumpToStep(c.e.state.steps.findIndex(function (s) { return s.type === type; }));
            c.e.setPlaying(true);
            for (let i = 0; i < 400 && !c.Z.theory.liveStands(line, c.e.state).length; i++) c.e.update(0.05);
            c.e.setPlaying(false);
        }

        // ============================================================
        // 正常系
        // ============================================================
        runCaseOn('N-156', '正常系(V20 理論式)', '圧延の式：体積一定・ゲージメータ・動力が成り立ち、荷重が、別の式（摩擦丘の積分）で求めた値とも合うこと', 'zrm', function (c) {
            const K = c.Z.theory;
            const P = page(c, 'rolling');
            [{}, { h1: 1.38, red: 35, D: 80, k: 1000, mu: 0.05 }, { mode: 'hot', h1: 20, red: 35, D: 760, k: 150, mu: 0.3, sb: 3, sf: 5 }].forEach(function (raw, n) {
                const x = K.clean(P, raw);
                const o = P.calc(x);
                near(x.h1 * o.v1, o.h2 * o.v2, 1e-9, n + ' 体積一定');
                near(o.S + o.P / x.M, o.h2, 1e-9, n + ' ゲージメータ');
                near(o.G * (x.vR / 60) / (x.D / 2000), o.kW, 1e-9, n + ' 動力');
                near(Math.sqrt(o.Rf * o.dh), o.Ld, 1e-5, n + ' 接触弧長');
                assert(o.Rf > x.D / 2 && o.f > 0 && o.warn.every(function (w) { return typeof w === 'string'; }), n + ' 偏平か先進率が正しくありません');
                if (x.mode === 'hot') return;
                const p = K.pressure(x, o, 400);
                let sum = 0;
                for (let i = 1; i < p.length; i++) sum += (p[i][1] + p[i - 1][1]) / 2 * (p[i][0] - p[i - 1][0]);
                near(sum * x.w / 1000, o.P, 0.12, n + ' 摩擦丘の積分');
            });
            // 傾向：張力を上げると荷重が下がり、圧下・摩擦・ロール径を上げると荷重が上がる
            const base = P.calc(K.clean(P, {})).P;
            const at = function (o) { return P.calc(K.clean(P, o)).P; };
            assert(at({ sb: 150 }) < base && at({ sf: 200 }) < base && at({ red: 35 }) > base && at({ mu: 0.1 }) > base && at({ D: 600 }) > base, '荷重の増減の向きが違います');
        });

        runCaseOn('N-157', '正常系(V20 理論式)', '張力の式：0.1 %の速度差で206 MPa、張力・張力比・コイル長・動力が手計算と合うこと', 'zrm', function (c) {
            const P = page(c, 'tension');
            const x = c.Z.theory.clean(P, { w: 1000, h: 1, s: 100, v: 600, L: 5, dv: 0.1, mu: 0.2, th: 180, n: 2, Dc: 1508 });
            const o = P.calc(x);
            near(o.sdv, 206, 1e-9, '速度差の応力');
            near(o.T, 100, 1e-9, '張力');
            near(o.tau, 0.5, 1e-9, '時定数');
            near(o.ratio, Math.exp(0.4 * Math.PI), 1e-9, 'オイラーの式');
            near(o.Gr, 75.4, 1e-9, 'リールのトルク');
            near(o.kW, 1000, 1e-9, '動力');
            near(o.len, Math.PI / 4 * (1508 * 1508 - 508 * 508) / 1000, 1e-9, 'コイル長');
        });

        runCaseOn('N-158', '正常系(V20 理論式)', '電動機の式：三相とd-q軸が行き来でき、トルクから張力、張力からiqが、互いに元へ戻ること', 'zrm', function (c) {
            const K = c.Z.theory;
            const P = page(c, 'motor');
            ['im', 'pm'].forEach(function (type) {
                const x = K.clean(P, { type: type, acc: 20 });
                const o = P.calc(x);
                for (let i = 0; i < 12; i++) {
                    const th = i * 0.7;
                    const i3 = K.phases(o, th);
                    const dq = K.park(i3, th);
                    near(i3[0] + i3[1] + i3[2] + 1, 1, 1e-6, '三相の和');
                    near(dq[0], type === 'pm' ? -x.id : x.id, 1e-6, type + ' id');
                    near(dq[1], x.iq, 1e-6, type + ' iq');
                }
                near(K.iqFor(x, o.T, x.Dc), x.iq, 1e-9, type + ' 張力から戻した iq');
                const thick = K.clean(P, Object.assign({}, x, { Dc: 2000 }));
                thick.iq = K.iqFor(x, o.T, 2000);
                near(P.calc(thick).T, o.T, 1e-9, type + ' コイルが太った時の張力');
                near(o.kW, o.Te * o.rpm * Math.PI / 30, 1e-9, type + ' 出力');
            });
            const im = P.calc(K.clean(P, {}));
            near(im.Te * 1000, 1.5 * 3 * 6 / 6.2 * 2.4 * 1200, 1e-9, '誘導機のトルク');
            const pm = P.calc(K.clean(P, { type: 'pm' }));
            near(pm.Te * 1000, 1.5 * 3 * (2.2 + 0.001 * 400) * 1200, 1e-9, '同期機のトルク');
        });

        runCaseOn('N-159', '正常系(V20 理論式)', '理論式の画面：3ページとも結果・全グラフ・関係表・式が出て、つまみを動かすと結果が変わること', 'zrm', function (c) {
            ['rolling', 'tension', 'motor'].forEach(function (id) {
                assert(c.L.theory.open(id) && c.L.theory.getPage() === id, id + ' を開けません');
                const d = c.doc.getElementById('theory-dialog');
                const p = page(c, id);
                const cards = function () { return Array.from(d.querySelectorAll('.theory-card strong')).map(function (e) { return e.textContent; }); };
                assert(cards().length === p.outputs.length && cards().every(function (t) { return t && t.indexOf('NaN') === -1 && t[0] !== '-' || /^-?[\d.,]+/.test(t); }), id + ' の結果が出ていません：' + cards().join(' / '));
                const fx = Array.from(d.querySelectorAll('.fx'));
                assert(fx.length > 10 && fx.every(function (e) { return !/[\\{}_^]/.test(e.textContent); }), id + ' に、組めていない式があります');
                assert(d.querySelectorAll('.theory-table tr').length > 5, id + ' の関係表がありません');
                const sel = d.querySelector('.theory-axis select');
                Array.from(sel.options).forEach(function (o) {
                    sel.value = o.value;
                    sel.dispatchEvent(new c.win.Event('change'));
                    const cv = d.querySelector('canvas');
                    const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
                    const seen = new Set();
                    for (let i = 0; i < px.length; i += 44) seen.add(px[i] << 16 | px[i + 1] << 8 | px[i + 2]);
                    assert(seen.size > 4, id + ' のグラフ「' + o.textContent + '」が描かれていません');
                });
                const before = cards().join();
                const bar = d.querySelector('.theory-input input[type=range]');
                bar.value = String(Number(bar.max) * 0.8);
                bar.dispatchEvent(new c.win.Event('input'));
                assert(cards().join() !== before, id + ' の結果が、つまみで変わりません');
            });
        });

        runCase('N-160', '正常系(V20 理論式)', '圧延中の値を、ZRM・PLTCM・熱延から取り込めること', function () {
            [['zrm', 1], ['pltcm', 5], ['hsm', 5]].forEach(function (q) {
                const c = open(q[0]);
                try {
                    toRolling(c, q[0]);
                    const s = c.Z.theory.liveStands(q[0], c.e.state);
                    assert(s.length >= q[1], q[0] + ' で取り込めるスタンドが少なすぎます：' + s.length);
                    s.forEach(function (d) {
                        const o = page(c, 'rolling').calc(d.input);
                        assert(isFinite(o.P) && o.P > 300 && o.P < 60000, q[0] + ' ' + d.name + ' の荷重が現実の範囲にありません：' + o.P);
                    });
                    c.L.theory.open('rolling');
                    const b = Array.from(c.doc.querySelectorAll('.theory-actions button')).find(function (e) { return e.textContent.indexOf('取り込む') !== -1; });
                    b.click();
                    near(c.L.theory.getInput().h1, s[0].input.h1, 1e-9, q[0] + ' 取り込んだ板厚');
                } finally { close(c); }
            });
        });

        runCaseOn('N-161', '正常系(V20 地図)', '全体の流れ：5ラインが流れの順に並び、起動時に出すかを選べ、「見学する」「3Dで見る」「学習する」で移れること', 'zrm', function (c) {
            const store = c.win.localStorage;
            LINES.forEach(function (l) { c.app.switchLine(l); });
            c.app.switchLine('zrm');
            store.setItem('zrm.startMap', 'off');
            assert(c.L.showStart() === false, '「出さない」を選んでも出ます');
            store.removeItem('zrm.startMap');
            assert(c.L.showStart() === true && c.doc.getElementById('map-dialog').open, '初めての時に出ません');
            const box = c.doc.getElementById('map-start');
            box.checked = false;
            box.dispatchEvent(new c.win.Event('change'));
            assert(store.getItem('zrm.startMap') === 'off', '選んだ設定が残りません');
            const cards = Array.from(c.doc.querySelectorAll('.map-stage'));
            assert(cards.map(function (e) { return e.dataset.line; }).join() === 'steel,hsm,pltcm,zrm,cgl', '並びが違います');
            assert(c.doc.querySelector('.map-stage.is-current').dataset.line === 'zrm', '今のラインの印がありません');
            cards[2].querySelectorAll('button')[1].click();
            assert(c.app.getActiveLineId() === 'pltcm' && !c.doc.getElementById('map-dialog').open && !c.L.tour.isOn(), '「3Dで見る」で移りません');
            c.L.openMap();
            cards[1].querySelector('button').click();
            assert(c.app.getActiveLineId() === 'hsm' && c.L.tour.getState().line === 'hsm', '「見学する」で始まりません');
            c.L.openMap();
            cards[3].querySelectorAll('button')[2].click();
            assert(c.app.getActiveLineId() === 'zrm' && c.L.tour.getState().mode === 'study' && c.L.getMode() === 'study', '「学習する」で始まりません');
            c.L.setMode('visit');
        });

        runCase('N-162', '正常系(V20 データ)', 'ツアー・やさしい説明・安全の説明が、実在する機器・視点・工程だけを指し、全工程にやさしい説明があること', function () {
            const known = new Set();
            const bad = [];
            let Z = null;
            LINES.forEach(function (line) {
                const c = open(line);
                Z = c.Z;
                try {
                    const views = Array.from(c.doc.querySelectorAll('[data-view]')).map(function (b) { return b.dataset.view; });
                    const ids = new Set((line === 'zrm' ? Z.EQUIPMENT_LIST : Z[line.toUpperCase() + '_EQUIPMENT_LIST']).map(function (e) { known.add(e.id); return e.id; }));
                    const types = c.e.state.steps.map(function (s) { return s.type; });
                    assert(Z.TOURS[line].length >= 8 && Z.TOURS[line].length <= 10, line + ' のツアーが8〜10か所ではありません');
                    Z.TOURS[line].forEach(function (s, i) {
                        if (c.ui.goView(s.view) === false || views.length && views.indexOf(s.view) === -1) bad.push(line + i + ' 視点 ' + s.view);
                        if (s.step && types.indexOf(s.step) === -1) bad.push(line + i + ' 工程 ' + s.step);
                        s.eq.forEach(function (id) { if (!ids.has(id)) bad.push(line + i + ' 機器 ' + id); });
                    });
                    types.forEach(function (t) { if (!Z.easyText.step(line, t, 'rolling')) bad.push(line + ' 工程の説明 ' + t); });
                } finally { close(c); }
            });
            Object.keys(Z.easyText.EQUIPMENT).forEach(function (id) { if (!known.has(id)) bad.push('やさしい説明 ' + id); });
            Object.keys(Z.safety.MAP).forEach(function (id) {
                if (!known.has(id)) bad.push('安全 ' + id);
                Z.safety.MAP[id].split(' ').forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(Z.safety.HAZARDS, k)) bad.push('危険の種類 ' + id + ' ' + k); });
            });
            const words = Z.GLOSSARY.map(function (g) { return g.term; });
            if (new Set(words).size !== words.length) bad.push('用語の重複');
            Z.GLOSSARY.forEach(function (g) { if (!/^[ぁ-ゖー・]+$/.test(g.read) || g.text.length < 8) bad.push('用語 ' + g.term); });
            assert(!bad.length, bad.slice(0, 8).join(' / '));
        });

        runCase('N-163', '正常系(V20 ツアー)', '解説ツアー：5ラインとも、最後まで進め、視点と工程が合い、説明中の工程が終わったら止まること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                try {
                    c.L.tour.start(line);
                    const stops = c.Z.TOURS[line];
                    const card = c.doc.getElementById('tour-card');
                    stops.forEach(function (s, i) {
                        if (i) Array.from(card.querySelectorAll('.tour-nav button')).pop().click();
                        assert(c.L.tour.getState().index === i && card.querySelector('h2').textContent === s.title, line + ' の' + (i + 1) + 'か所目へ進めません');
                        if (s.step) assert(c.e.state.steps[c.e.state.stepIndex].type === s.step, line + ' の' + (i + 1) + 'か所目の工程が違います');
                    });
                    assert(c.L.tour.next() === false && c.L.tour.back() === true, line + ' の端の扱いが違います');
                    // 説明中の工程が終わったら、頭へ戻らず、終わりの姿勢で止まる
                    const at = stops.findIndex(function (s) { return s.step; });
                    c.L.tour.start(line);
                    for (let k = 0; k < at; k++) c.L.tour.next();
                    const own = c.e.state.stepIndex;
                    for (let n = 0; n < 4000 && c.e.state.isPlaying; n++) c.e.update(0.1);
                    c.ui.updateUI();
                    const last = c.e.state.steps[c.e.state.stepIndex];
                    assert(!c.e.state.isPlaying && last.type === stops[at].step && Math.abs(c.e.state.stepElapsed - last.durationSec) < 1e-6, line + ' で、説明中の工程の終わりで止まりません');
                    // 利用者が工程を選んだら、そこから動く
                    c.ui.goStep(own + 1, false);
                    c.ui.updateUI();
                    assert(c.e.state.stepIndex === own + 1, line + ' で、利用者が選んだ工程が戻されます');
                } finally { close(c); }
            });
        });

        runCaseOn('N-164', '正常系(V20 説明)', '「やさしい」と「専門」で、工程と機器の説明が切り替わり、用語・危険・理論式の入口が出ること', 'pltcm', function (c) {
            const cap = c.doc.getElementById('stage-label');
            c.L.setLevel('easy');
            c.ui.updateUI();
            const easy = cap.textContent;
            assert(easy.indexOf(c.Z.easyText.step('pltcm', c.e.state.steps[c.e.state.stepIndex].type, 'rolling')) !== -1, 'やさしい工程の説明が出ません：' + easy);
            c.im.selectEquipment('pltcm_tcm_hagc', false);
            const box = function () { return c.doc.querySelector('.detail-text'); };
            assert(box().querySelector('.detail-easy').textContent === c.Z.easyText.equipment('pltcm_tcm_hagc') && box().querySelector('details .detail-desc'), '機器のやさしい説明が出ません');
            assert(box().querySelector('.chip') && box().querySelector('.detail-safety'), '用語か危険が出ません');
            c.L.setLevel('expert');
            assert(!box().querySelector('.detail-easy') && box().querySelector('.detail-desc').textContent.length > 10 && cap.textContent !== easy, '専門の説明へ切り替わりません');
            assert(c.win.localStorage.getItem('zrm.textLevel') === 'expert', '選んだ文が残りません');
            box().querySelector('.detail-theory').click();
            assert(c.doc.getElementById('theory-dialog').open && c.L.theory.getPage() === 'rolling', '理論式の圧延のページが開きません');
        });

        runCaseOn('N-165', '正常系(V20 用語集)', '用語集：カタカナ・ひらがな・全角英字・略語・意味のどれでも探せ、文の中の用語を正しく拾うこと', 'zrm', function (c) {
            c.L.openGlossary();
            const s = c.doc.getElementById('glossary-search');
            const find = function (q) { s.value = q; s.dispatchEvent(new c.win.Event('input')); return Array.from(c.doc.querySelectorAll('.glossary-item')).map(function (e) { return e.dataset.term; }); };
            assert(find('').length === c.Z.GLOSSARY.length && c.Z.GLOSSARY.length >= 70, '全部は出ていません');
            [['るーぱー', 'ルーパー'], ['ルーパー', 'ルーパー'], ['ＡＧＣ', 'AGC'], ['agc', 'AGC'], ['bur', 'バックアップロール'], ['麺棒', '圧延']].forEach(function (q) { assert(find(q[0]).indexOf(q[1]) !== -1, q[0] + ' で見つかりません'); });
            const t = function (x) { return c.Z.findTerms(x, 9).map(function (g) { return g.term; }).join(); };
            assert(t('バックアップロールを、ＡＢでなくWRと組む') === 'バックアップロール,ワークロール', '用語の拾い方が違います：' + t('バックアップロールを、ＡＢでなくWRと組む'));
            assert(t('HMIとTRACE') === 'HMI', '英単語の一部を略語と数えています：' + t('HMIとTRACE'));
        });

        runCase('N-166', '正常系(V20 安全)', '危険の札：5ラインとも出て、重ならず、14枚以内で、消すと無くなること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                try {
                    const view = { zrm: 'front', pltcm: 'delivery_car', cgl: 'pot', steel: 'bof', hsm: 'finishing' }[line];
                    c.ui.goView(view);
                    for (let i = 0; i < 90; i++) c.sm.update(0.1);
                    c.sm.camera.updateMatrixWorld();
                    setHazard(c, true);
                    c.L.marks.update();
                    const pins = function () { return Array.from(c.doc.querySelectorAll('.hazard-pin')).filter(function (e) { return e.style.display !== 'none'; }); };
                    const list = pins().map(function (e) { return { r: e.getBoundingClientRect(), t: e.textContent }; });
                    assert(list.length >= 2 && list.length <= 14, line + ' の札の数が違います：' + list.length);
                    list.forEach(function (a, i) {
                        list.slice(i + 1).forEach(function (b) { assert(a.r.right <= b.r.left + 1 || b.r.right <= a.r.left + 1 || a.r.bottom <= b.r.top + 1 || b.r.bottom <= a.r.top + 1, line + ' で札が重なっています：' + a.t + ' と ' + b.t); });
                    });
                    const want = pins()[0].dataset.eqId;
                    pins()[0].click();
                    assert(c.im.getSelectedId() === want, line + ' で札から機器を選べません');
                    setHazard(c, false);
                    assert(!pins().length, line + ' で札が消えません');
                } finally { close(c); }
            });
        });

        runCaseOn('N-167', '正常系(V20 単位)', '単位の変換：15種類の量が定義どおりの値になり、往復で元に戻り、物理の関係とも合うこと', 'zrm', function (c) {
            const U = c.Z.units;
            [['force', 1, 'ton', 'kN', 9.80665], ['force', 9806.65, 'kN', 'ton', 1000], ['line', 1, 'ton/mm', 'kN/mm', 9.80665], ['tension', 10, 'ton', 'kN', 98.0665], ['pressure', 1, 'MPa', 'kg/cm2', 10.197162],
                ['pressure', 210, 'kg/cm2', 'MPa', 20.593965], ['stress', 10, 'kg/mm2', 'N/mm2', 98.0665], ['speed', 600, 'mpm', 'm/s', 10], ['speed', 60, 'mpm', 'mm/s', 1000], ['speed', 1000, 'mpm', 'km/h', 60], ['speed', 36, 'km/h', 'm/s', 10],
                ['flatness', 1, 'steep', 'I', 24.674011], ['flatness', 98.696044, 'I', 'steep', 2], ['flatness', 30, 'I', 'strain', 30], ['coating', 10, 'um', 'g/m2', 71.4], ['torque', 1, 'ton·m', 'kg·m', 1000], ['torque', 1, 'ton·m', 'kN·m', 9.80665],
                ['power', 100, 'PS', 'kW', 73.549875], ['power', 1, 'HP', 'kW', 0.7456999], ['length', 1, 'inch', 'um', 25400], ['rotation', 60, 'rpm', 'rad/s', 2 * Math.PI], ['flow', 1000, 'L/min', 'm3/h', 60], ['gas', 101.325, 'kPa', 'Torr', 760],
                ['gas', 1, 'mbar', 'mmAq', 10.197162], ['temperature', 100, 'C', 'F', 212], ['temperature', 0, 'K', 'C', -273.15], ['temperature', 32, 'F', 'K', 273.15]
            ].forEach(function (t) { near(U.convert(t[0], t[1], t[2], t[3]), t[4], 1e-7, t.slice(0, 4).join(' ')); });
            U.LIST.forEach(function (q) {
                q.units.forEach(function (a) { q.units.forEach(function (b) { near(U.convert(q.id, U.convert(q.id, 123.4, a.id, b.id), b.id, a.id), 123.4, 1e-12, q.name + ' の往復'); }); });
            });
            // 正弦波の長さを細かく足し合わせた伸びとも合う（急峻度 2 %）
            let len = 0;
            const N = 20000;
            for (let i = 0; i < N; i++) { const s = 0.01 * 2 * Math.PI * Math.cos(2 * Math.PI * (i + 0.5) / N); len += Math.sqrt(1 + s * s) / N; }
            near((len - 1) * 1e5, U.convert('flatness', 2, 'steep', 'I'), 0.002, '正弦波の伸び');
            // 1,240 ton を幅 1,240 mm で割ると 1 ton/mm、9.80665 kN/mm
            near(U.convert('force', 1240, 'ton', 'kN') / 1240, U.convert('line', 1, 'ton/mm', 'kN/mm'), 1e-12, '荷重と線荷重');
        });

        runCaseOn('N-168', '正常系(V20 単位)', '単位の変換の画面：メニューから開け、どの欄に入れてもほかの欄が変わり、早見表の値が正しいこと', 'zrm', function (c) {
            c.doc.getElementById('btn-learn').click();
            c.doc.getElementById('learn-units').click();
            assert(c.doc.getElementById('units-dialog').open, '単位の変換が開きません');
            const cards = Array.from(c.doc.querySelectorAll('.unit-card'));
            assert(cards.map(function (e) { return e.dataset.quantity; }).join() === 'force,line,tension,stress,pressure,speed,flatness,coating,torque,power,length,rotation,flow,gas,temperature', '量が足りません');
            cards.forEach(function (card) {
                const q = c.Z.units.LIST.find(function (x) { return x.id === card.dataset.quantity; });
                const inputs = Array.from(card.querySelectorAll('input'));
                assert(inputs.length === q.units.length && inputs.every(function (i) { return i.value !== ''; }), q.name + ' の欄が空です');
                inputs.forEach(function (from) {
                    from.value = '25';
                    from.dispatchEvent(new c.win.Event('input'));
                    inputs.forEach(function (to) { near(Number(to.value), c.Z.units.convert(q.id, 25, from.dataset.unit, to.dataset.unit), 1e-6, q.name + ' ' + from.dataset.unit + '→' + to.dataset.unit); });
                });
                assert(card.querySelectorAll('tr').length === q.rows.length + 1, q.name + ' の早見表の行が足りません');
            });
            const row = function (k, n) { return Array.from(cards[k].querySelectorAll('tr')[n].children).map(function (e) { return e.textContent; }).join('|'); };
            assert(row(0, 1) === '1|9.8067|1|0.10197', '荷重の早見表が違います：' + row(0, 1));
            assert(row(5, 6) === '600|10|10,000|36', '速度の早見表が違います：' + row(5, 6));
        });

        // ------------------------------------------------------------
        // 見学モード・学習モード・制御のしくみ
        // ------------------------------------------------------------
        const ctl = function (c, id) { return c.Z.control.PAGES.find(function (p) { return p.id === id; }); };
        const run = function (c, id, raw) { const p = ctl(c, id); return p.calc(c.Z.theory.clean(p, raw)); };
        const last = function (a) { return a[a.length - 1]; };

        runCaseOn('N-169', '正常系(V20 制御)', '張力・板厚の制御：制御しない時の値が理論式と一致し、制御を入れると目標へ戻り、AGCの各方式が説明どおりに効くこと', 'zrm', function (c) {
            const t = run(c, 'c_tension', {});
            near(100 - last(t.y0), 206000 * 0.0003, 0.01, '制御しない時の張力のずれ');
            assert(t.ok && Math.abs(t.rest) < 0.1 && Math.abs(t.max) < 20, '張力が戻りません：' + t.max + ' / ' + t.rest);
            near(t.uEnd, 0.03, 0.01, '張力を戻した時の速度補正は、速度差と同じ');
            near(t.tau, 5 / (400 / 60), 1e-9, '張力の時定数');
            const p0 = run(c, 'c_tension', { kp: 0 });
            assert(!p0.ok && Math.abs(p0.rest + 61.8) < 0.5, '制御しない時に、ずれが残りません');

            const raw = 4000 / 9000 * 60;
            const off = run(c, 'c_gauge', { mon: 'off', c: 0, ff: 0 });
            near(off.rest, raw, 1e-6, '制御しない時の板厚のずれ');
            // ゲージメータAGCだけの残り：Q/(Me+Q)·ΔH（見かけの剛性 Me = M/(1−C)）
            const gm = run(c, 'c_gauge', { mon: 'off', c: 0.7 });
            near(gm.rest, 4000 / (5000 / 0.3 + 4000) * 60, 1e-3, 'ゲージメータAGCで残るずれ');
            assert(gm.warn.length > 0, '残ったずれの案内が出ません');
            const mon = run(c, 'c_gauge', {});
            assert(mon.ok && Math.abs(mon.rest) < 0.1 && mon.max < raw, 'モニターAGCで0へ戻りません');
            near(last(mon.u), -4000 / 5000 * 60, 0.01, 'ずれを消すのに要るすき間');
            const ff = run(c, 'c_gauge', { ff: 1, mon: 'off', c: 0 });
            assert(Math.abs(ff.rest) < 1e-3 && ff.max < mon.max, 'フィードフォワードで打ち消せません');
            assert(!run(c, 'c_gauge', { ti: 0.05 }).ok, '強すぎるモニターAGCが、振れません');
        });

        runCaseOn('N-170', '正常系(V20 制御)', '形状・めっき付着量・流量・温度の制御：目標へ戻り、上限・先行制御・むだ時間の効き方が説明どおりであること', 'zrm', function (c) {
            const s = run(c, 'c_shape', {});
            assert(s.ok && Math.abs(s.rest) < 0.5 && Math.abs(s.restB) < 0.5, '形状が平らになりません');
            near(s.act + s.move, 35, 0.02, 'ベンダーとシフトの合計');
            const cap = run(c, 'c_shape', { cap: 20, shift: 'off' });
            near(cap.rest, 15, 0.01, 'ベンダーの上限で残る形状');
            assert(cap.warn.length && Math.abs(run(c, 'c_shape', { cap: 20 }).rest) < 0.5, 'シフトが肩代わりしません');
            near(run(c, 'c_shape', { kc: 0 }).restB, 15, 0.01, 'クーラントを使わない時の局部の伸び');
            near(cap.steep, c.Z.units.convert('flatness', cap.rest, 'I', 'steep'), 0.01, '急峻度と I-unit');

            const w = run(c, 'c_coating', { err: 0 });
            near(w.P0, 50, 1e-9, '始めの圧力');
            near(w.P, 62.5, 1e-3, '速さに比例した圧力');
            assert(Math.abs(w.max) < 0.01, '先行制御が正しい時に、付着量がずれます：' + w.max);
            const nf = run(c, 'c_coating', { err: 0, ff: 0 });
            near(nf.wait, 100 / (250 / 60), 1e-9, 'むだ時間');
            assert(nf.ok && nf.max > 6 && Math.abs(nf.rest) < 0.5, '付着量計だけでも、最後は目標へ戻ること');
            assert(!run(c, 'c_coating', { ti: 10 }).ok, '強すぎる積分が、振れません');

            const f = run(c, 'c_flow', {});
            near(last(f.y0), 1000 * Math.sqrt(0.6), 1e-6, '圧力が下がった時の流量');
            near(f.uEnd, 50 / Math.sqrt(0.6), 0.005, '流量を戻す弁の開度');
            const full = run(c, 'c_flow', { x0: 90 });
            assert(full.uEnd > 99 && full.uEnd <= 100 && full.warn.length, '弁の全開の扱いが違います');

            const h = run(c, 'c_heat', {});
            near(h.F0, 900, 0.002, '始めの炉の温度');
            assert(h.ok && Math.abs(h.rest) < 1 && h.F1 > h.F0, '板の温度が戻りません');
            near(h.F, h.F1, 0.002, '最後の炉の温度');
            assert(run(c, 'c_heat', { ff: 0 }).off > h.off, '先行制御で、外れる長さが減りません');
            assert(run(c, 'c_heat', { h1: 2, v: 330 }).warn[0].indexOf('上限') !== -1, '炉の上限の案内が出ません');
        });

        runCaseOn('N-171', '正常系(V20 制御)', '制御の画面：6種類とも、制御の輪・結果・全グラフ・仕組み・注意点・式が出て、「3Dで見る」でほかのラインの機器へ移れること', 'zrm', function (c) {
            LINES.forEach(function (l) { c.app.switchLine(l); });
            c.app.switchLine('zrm');
            const d = c.doc.getElementById('control-dialog');
            assert(c.Z.control.PAGES.length === 6, '6種類ではありません');
            c.Z.control.PAGES.forEach(function (p) {
                assert(c.L.control.open(p.id) && d.open && c.L.control.getPage() === p.id, p.id + ' を開けません');
                assert(d.querySelectorAll('.loop-box').length === 5 && d.querySelectorAll('.advice li').length === p.how.length + p.care.length, p.id + ' の輪か説明が足りません');
                assert(d.querySelectorAll('.advice .chip').length === p.where.length, p.id + ' の「3Dで見る」が足りません');
                assert(d.querySelectorAll('.theory-formula').length === p.formulas.length && Array.from(d.querySelectorAll('.fx')).every(function (e) { return !/[\\{}_^]/.test(e.textContent); }), p.id + ' に、組めていない式があります');
                const cards = Array.from(d.querySelectorAll('.theory-card strong')).map(function (e) { return e.textContent; });
                assert(cards.length === p.outputs.length && cards.every(function (t) { return t && t.indexOf('NaN') === -1 && !/^-0(\.0+)?\s/.test(t); }), p.id + ' の結果が違います：' + cards.join(' / '));
                const sel = d.querySelector('.theory-axis select');
                Array.from(sel.options).forEach(function (o) {
                    sel.value = o.value;
                    sel.dispatchEvent(new c.win.Event('change'));
                    const cv = d.querySelector('canvas');
                    const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
                    const seen = new Set();
                    for (let i = 0; i < px.length; i += 44) seen.add(px[i] << 16 | px[i + 1] << 8 | px[i + 2]);
                    assert(seen.size > 4, p.id + ' のグラフ「' + o.textContent + '」が描かれていません');
                });
            });
            // 落ち着かない条件では、時間の代わりにそう書く
            c.L.control.open('c_tension');
            const kp = d.querySelector('#control-kp');
            kp.value = '0';
            kp.dispatchEvent(new c.win.Event('input'));
            assert(d.querySelector('.theory-cards').textContent.indexOf('落ち着かない') !== -1, '落ち着かないことが分かりません');
            c.L.control.open('c_coating');
            d.querySelector('.advice .chip').click();
            assert(!d.open && c.app.getActiveLineId() === 'cgl' && c.im.getSelectedId() === 'cgl_air_knife', '「3Dで見る」で移れません：' + c.im.getSelectedId());
            // 機器詳細からも、関係する制御を開ける
            const b = Array.from(c.doc.querySelectorAll('.detail-text button')).find(function (e) { return e.textContent.indexOf('制御を学ぶ') !== -1; });
            b.click();
            assert(d.open && c.L.control.getPage() === 'c_coating', '機器詳細から制御を開けません');
        });

        runCase('N-172', '正常系(V20 データ)', '学習モードの教材と通し見学が、実在する機器・視点・工程・理論式・制御だけを指し、5ラインと6つの制御をすべて扱うこと', function () {
            const bad = [];
            const used = new Set();
            LINES.forEach(function (line) {
                const c = open(line);
                try {
                    const Z = c.Z;
                    const list = Z.LESSONS[line];
                    const types = c.e.state.steps.map(function (s) { return s.type; });
                    if (list.length < 7) bad.push(line + ' の授業が少なすぎます');
                    list.forEach(function (s, i) {
                        const at = line + ' ' + (i + 1) + ' ';
                        if (c.ui.goView(s.view) === false) bad.push(at + '視点 ' + s.view);
                        if (s.step && types.indexOf(s.step) === -1) bad.push(at + '工程 ' + s.step);
                        if (s.eq.length < 2) bad.push(at + '機器が少ない');
                        s.eq.forEach(function (id) { c.im.selectEquipment(id, false); if (c.im.getSelectedId() !== id) bad.push(at + '機器 ' + id); });
                        if (!s.care.length || s.text.length < 20) bad.push(at + '注意点か説明が無い');
                        if (s.theory && !page(c, s.theory)) bad.push(at + '理論式 ' + s.theory);
                        s.control.forEach(function (id) { used.add(id); if (!ctl(c, id)) bad.push(at + '制御 ' + id); });
                        s.fx.forEach(function (f) { const el = Z.uiTheory.renderFormula(f[0]); if (/[\\{}_^]/.test(el.textContent) || !f[1]) bad.push(at + '式 ' + f[0]); });
                    });
                    Z.control.PAGES.forEach(function (p) { p.where.filter(function (w) { return w[0] === line; }).forEach(function (w) { c.im.selectEquipment(w[1], false); if (c.im.getSelectedId() !== w[1]) bad.push(p.id + ' ' + w[1]); }); });
                    const course = Z.COURSE.find(function (q) { return q.line === line; });
                    if (!course || course.stops.length < 3 || !course.stops.every(function (n) { return Z.TOURS[line][n]; })) bad.push(line + ' の通し見学');
                } finally { close(c); }
            });
            assert(!bad.length, bad.slice(0, 8).join(' / '));
            assert(used.size === 6, '授業から入れない制御があります：' + Array.from(used).join());
        });

        runCase('N-173', '正常系(V20 学習)', '学習モード：5ラインとも最後まで進め、機器の用途・注意点・理論式・制御が出て、その画面へ移れること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                try {
                    const card = c.doc.getElementById('tour-card');
                    assert(c.L.tour.startStudy(line) === true, line + ' の学習が始まりません');
                    c.Z.LESSONS[line].forEach(function (s, i) {
                        if (i) Array.from(card.querySelectorAll('.tour-nav button')).pop().click();
                        assert(c.L.tour.getState().index === i && card.querySelector('h2').textContent === s.title, line + ' の' + (i + 1) + 'か所目へ進めません');
                        const eq = Array.from(card.querySelectorAll('.study-eq'));
                        assert(eq.length === s.eq.length && eq.every(function (e) { return e.querySelector('p').textContent.length > 10; }), s.title + ' に、機器の用途がありません');
                        assert(card.querySelectorAll('.detail-safety li').length === s.care.length && card.querySelectorAll('.theory-fx').length === s.fx.length, s.title + ' に、注意点か式がありません');
                        if (s.step) assert(c.e.state.steps[c.e.state.stepIndex].type === s.step, s.title + ' の工程が違います');
                        if (s.theory) { card.querySelector('.study-link').click(); assert(c.L.theory.getPage() === s.theory, s.title + ' から理論式を開けません'); c.doc.getElementById('theory-dialog').close(); }
                        if (s.control.length) {
                            const name = ctl(c, s.control[0]).title + 'の制御';
                            Array.from(card.querySelectorAll('.chip')).find(function (e) { return e.textContent === name; }).click();
                            assert(c.doc.getElementById('control-dialog').open && c.L.control.getPage() === s.control[0], s.title + ' から制御を開けません');
                            c.doc.getElementById('control-dialog').close();
                        }
                        assert(!card.querySelector('.tour-auto'), '学習モードに、自動で進む欄が出ています');
                    });
                } finally { close(c); }
            });
        });

        runCaseOn('N-174', '正常系(V20 見学)', '通し見学：主要設備を工程の順に5ライン回り、自動送りで進み、最後で止まって全体の流れへ戻れること', 'zrm', function (c) {
            LINES.forEach(function (l) { c.app.switchLine(l); });
            c.app.switchLine('zrm');
            const card = c.doc.getElementById('tour-card');
            c.doc.getElementById('btn-learn').click();
            c.doc.getElementById('learn-course').click();
            const total = c.L.tour.getState().total;
            const seen = [];
            assert(total >= 15 && total <= 25 && c.app.getActiveLineId() === 'steel', '通し見学が、製銑から始まりません');
            c.L.tour.setAuto(true);
            let now = 100;
            const st = function () { const id = c.app.getActiveLineId(); return (id === 'zrm' ? c.app.simEngine : c.app[id + 'Engine']).state; };
            const wait = function (sec) { for (let i = 0; i < sec * 2; i++) { now += 0.5; c.L.tour.tick(st(), now); } };
            for (let n = 0; n < total; n++) {
                const s = c.L.tour.getState();
                assert(s.index === n && c.app.getActiveLineId() === s.line, (n + 1) + 'か所目で、ラインが合いません');
                if (seen.indexOf(s.line) === -1) { seen.push(s.line); assert(card.querySelector('.tour-say'), s.line + ' の始めの一言がありません'); }
                wait(6);
                assert(c.L.tour.getState().index === n, '読む間もなく進みます');
                for (let k = 0; k < 80 && c.L.tour.getState().index === n; k++) wait(0.5);
            }
            assert(seen.join() === 'steel,hsm,pltcm,cgl,zrm', '回る順が違います：' + seen.join());
            assert(c.L.tour.getState().index === total - 1, '最後で止まりません');
            Array.from(card.querySelectorAll('.tour-nav button')).pop().click();
            assert(!c.L.tour.isOn() && c.doc.getElementById('map-dialog').open, '全体の流れへ戻れません');
        });

        runCaseOn('N-175', '正常系(V20 モード)', '「見学モード」と「学習モード」でメニューと説明の文が切り替わり、選んだモードが残ること', 'zrm', function (c) {
            const shown = function (id) { let e = c.doc.getElementById(id); while (e && e.id !== 'learn-popover') { if (e.hidden) return false; e = e.parentElement; } return true; };
            const press = function (m) { c.doc.querySelector('[data-learn-mode="' + m + '"]').click(); };
            c.doc.getElementById('btn-learn').click();
            press('study');
            assert(shown('learn-study') && shown('learn-control') && shown('learn-theory') && shown('learn-units') && !shown('learn-course') && !shown('learn-map') && shown('learn-glossary'), '学習モードの項目が違います');
            assert(c.L.getLevel() === 'expert' && c.win.localStorage.getItem('zrm.learnMode') === 'study', '学習モードで、文か保存が変わりません');
            c.L.setLevel('easy');
            press('study');
            assert(c.L.getLevel() === 'easy', '同じモードを押し直すと、選んだ文が戻されます');
            press('visit');
            assert(!shown('learn-study') && shown('learn-course') && shown('learn-map') && shown('learn-tour') && c.L.getLevel() === 'easy', '見学モードの項目が違います');
            c.L.tour.start('zrm');
            c.sm.update(0.1);
            const card = c.doc.getElementById('tour-card').getBoundingClientRect();
            c.ui.updateUI();
            const foot = c.doc.querySelector('.viewport-foot').getBoundingClientRect();
            assert(card.height > 100 && (card.bottom <= foot.top + 1 || card.height <= 201), '札が、下の説明に重なります');
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCaseOn('E-110', '想定外(V20 理論式)', '数値でない値・範囲外・極端な組合せを入れても、結果が必ず数値になり、範囲へ収まること', 'zrm', function (c) {
            const K = c.Z.theory;
            const junk = [null, undefined, 'abc', NaN, Infinity, -Infinity, -1e9, 1e9, {}, [], true, '5'];
            K.PAGES.forEach(function (p) {
                [null, 5, 'x', []].forEach(function (raw) { assert(JSON.stringify(K.clean(p, raw)) === JSON.stringify(K.clean(p, {})), p.id + ' が、入力でない物を初期値にしません'); });
                const check = function (raw, why) {
                    const x = K.clean(p, raw);
                    p.inputs.forEach(function (f) { if (!f.options) assert(isFinite(x[f.key]) && x[f.key] >= f.min && x[f.key] <= f.max, p.id + ' ' + f.key + ' が範囲外です：' + why); });
                    const o = p.calc(x);
                    p.outputs.forEach(function (f) { assert(typeof o[f.key] === 'number' && isFinite(o[f.key]), p.id + ' ' + f.key + ' が数値になりません：' + why); });
                    K.influence(p, x, 0.1).forEach(function (r) { assert(r.change.every(isFinite), p.id + ' の関係表が数値になりません：' + why); });
                };
                p.inputs.forEach(function (f) { junk.forEach(function (v) { const raw = {}; raw[f.key] = v; check(raw, f.key + '=' + String(v)); }); });
                // すべての入力を、最小か最大のどちらかにした組合せ
                let seed = 7;
                for (let n = 0; n < 300; n++) {
                    const raw = {};
                    p.inputs.forEach(function (f) { seed = seed * 48271 % 2147483647; raw[f.key] = f.options ? f.options[seed % f.options.length].value : seed % 2 ? f.min : f.max; });
                    check(raw, JSON.stringify(raw));
                }
            });
            c.L.theory.open('rolling');
            const num = c.doc.querySelector('.theory-num');
            const was = c.L.theory.getInput().h1;
            num.value = '';
            num.dispatchEvent(new c.win.Event('input'));
            assert(c.L.theory.getInput().h1 === was, '空欄で値が変わります');
            num.value = '99999';
            num.dispatchEvent(new c.win.Event('input'));
            num.dispatchEvent(new c.win.Event('change'));
            assert(c.L.theory.getInput().h1 === 60 && Number(num.value) === 60, '範囲外の入力が上限に収まりません');
        });

        runCaseOn('E-111', '想定外(V20 保存値)', '説明のやさしさ・起動時の画面の保存値が壊れていても、既定の動きになること', 'zrm', function (c) {
            const store = c.win.localStorage;
            ['', '__proto__', '<b>', 'EASY'].forEach(function (v) {
                store.setItem('zrm.startMap', v);
                assert(c.L.showStart() === true, '壊れた値「' + v + '」で全体の流れが出ません');
                c.doc.getElementById('map-dialog').close();
                assert(c.L.setLevel(v) === false && c.L.getLevel() === 'easy', '知らない値を受け付けています：' + v);
            });
            [null, undefined, 1, {}, ['easy']].forEach(function (v) { assert(c.L.setLevel(v) === false, '文字でない値を受け付けています'); });
            store.setItem('zrm.startMap', 'off');
        });

        runCaseOn('E-112', '想定外(V20 参照)', '存在しない名前や、オブジェクトが元から持つ名前を渡しても、止まらず何も起きないこと', 'zrm', function (c) {
            const Z = c.Z;
            ['__proto__', 'constructor', 'toString', '', 'xxx', null, undefined, 3, {}].forEach(function (v) {
                assert(c.L.tour.start(v) === false && !c.L.tour.isOn(), 'ツアーが始まります：' + String(v));
                assert(Z.easyText.equipment(v) === null && Z.easyText.step(v, v, 'rolling') === null && Z.easyText.step('zrm', v, 'rolling') === null, 'やさしい説明が返ります：' + String(v));
                assert(Z.safety.hazardsFor({ id: v }).length === 0 && Z.safety.hazardsFor(v).length === 0, '危険が返ります：' + String(v));
                assert(Array.isArray(Z.findTerms(v)), '用語の検索が止まります');
                assert(Z.theory.liveStands(v, c.e.state).length === 0, '取り込みが返ります：' + String(v));
                if (v !== undefined) assert(c.L.theory.open(v) === false, '理論式が開きます：' + String(v));
            });
            assert(c.L.tour.next() === false && c.L.tour.back() === false, '始めていないツアーが進みます');
        });

        runCase('E-113', '想定外(V20 理論式)', '圧延していない時や、圧延機の無いラインでは、取り込みボタンを押せず、理由が出ること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                try {
                    assert(c.Z.theory.liveStands(line, c.e.state).length === 0, line + ' で、圧延していない値が返ります');
                    c.L.theory.open('rolling');
                    const b = Array.from(c.doc.querySelectorAll('.theory-actions button')).find(function (e) { return e.textContent.indexOf('取り込む') !== -1; });
                    assert(b.disabled && c.doc.querySelector('.theory-live').textContent.length > 10, line + ' で、理由が出ません');
                } finally { close(c); }
            });
            // 開いた後に圧延が終わった場合：押しても古い値を入れない
            const c = open('zrm');
            try {
                toRolling(c, 'zrm');
                c.L.theory.open('rolling');
                const before = JSON.stringify(c.L.theory.getInput());
                c.e.reset();
                Array.from(c.doc.querySelectorAll('.theory-actions button')).find(function (e) { return e.textContent.indexOf('取り込む') !== -1; }).click();
                assert(JSON.stringify(c.L.theory.getInput()) === before, '終わった圧延の値を取り込んでいます');
            } finally { close(c); }
        });

        runCaseOn('E-114', '想定外(V20 ツアー)', 'ツアー中のライン切替で終わり、Escは選択の解除→ツアーの終了の順に効き、画面を開いている間はキー操作が裏で動かないこと', 'zrm', function (c) {
            c.app.switchLine('pltcm');
            c.app.switchLine('zrm');
            c.L.tour.start('zrm');
            c.app.switchLine('pltcm');
            assert(!c.L.tour.isOn() && c.doc.getElementById('tour-card').hidden, 'ラインを替えてもツアーが残ります');
            c.app.switchLine('zrm');
            c.L.tour.start('zrm');
            c.im.selectEquipment('wr_rolls', false);
            key(c, 'Escape');
            assert(!c.im.getSelectedId() && c.L.tour.isOn(), 'Escの1回目で、選択だけが解けません');
            key(c, 'Escape');
            assert(!c.L.tour.isOn(), 'Escの2回目でツアーが終わりません');
            c.e.setPlaying(false);
            ['openMap', 'openGlossary', 'openSafety', 'openUnits'].forEach(function (f) {
                c.L[f]();
                const v = c.ui.viewTools;
                key(c, ' ');
                key(c, 'Escape');
                assert(c.e.state.isPlaying === false && v, f + ' を開いている間に、裏の運転が動きます');
                c.doc.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
            });
            // 組替の途中でも、通常の運転へ戻して始まる
            c.e.startRollChange();
            c.L.tour.start('zrm');
            c.L.tour.next();
            assert(c.e.state.mode === 'rolling' && c.e.state.steps[c.e.state.stepIndex].type === 'loading', '組替の途中からツアーの場面へ移れません');
        });

        runCaseOn('E-115', '想定外(V20 用語集)', '検索欄にタグや正規表現の記号、長い文字を入れても、部品が増えたり止まったりしないこと', 'zrm', function (c) {
            c.L.openGlossary('<img src=x onerror=alert(1)>');
            const s = c.doc.getElementById('glossary-search');
            const list = c.doc.getElementById('glossary-list');
            ['<img src=x onerror=1>', '<script>', '.*', '[', '(((', '\\', '　', 'あ'.repeat(5000), '\u0000'].forEach(function (q) {
                s.value = q;
                s.dispatchEvent(new c.win.Event('input'));
                assert(!list.querySelector('img, script, iframe') && list.childElementCount > 0, '検索語で表示が壊れます：' + q.slice(0, 10));
            });
            const bad = '<img src=x onerror=1>';
            ['easy', 'expert'].forEach(function (v) {
                c.L.setLevel(v);
                const box = c.L.renderText({ id: 'x', name: bad, description: bad + 'コイル' });
                assert(!box.querySelector('img') && box.textContent.indexOf(bad) !== -1, '機器の説明に混じったタグが、部品になります');
            });
            const f = c.Z.uiTheory.renderFormula('\\frac{a}{<b>x</b>');
            assert(!f.querySelector('b') && c.Z.uiTheory.renderFormula('}}}{{_^').textContent !== undefined, '壊れた式で、タグが入るか止まります');
        });

        runCaseOn('E-117', '想定外(V20 単位)', '単位の変換に、空欄・文字・極端な値・知らない単位・別の量の単位を渡しても、間違った結果を出さないこと', 'zrm', function (c) {
            const U = c.Z.units;
            [NaN, Infinity, null, undefined, '5', {}, true].forEach(function (v) { assert(isNaN(U.convert('force', v, 'ton', 'kN')), '数値でない値を変換しています：' + String(v)); });
            [['__proto__', 'ton', 'kN'], ['force', 'constructor', 'kN'], ['force', 'ton', 'MPa'], ['speed', 'kN', 'ton'], [null, null, null]].forEach(function (q) { assert(isNaN(U.convert(q[0], 1, q[1], q[2])), '知らない単位を変換しています：' + q.join()); });
            [['flatness', -1, 'steep', 'I'], ['flatness', -5, 'I', 'steep'], ['temperature', -300, 'C', 'K'], ['temperature', -1, 'K', 'F'], ['temperature', -500, 'F', 'C']].forEach(function (q) { assert(isNaN(U.convert(q[0], q[1], q[2], q[3])), 'あり得ない値を変換しています：' + q.join()); });
            c.L.openUnits();
            const inputs = Array.from(c.doc.querySelectorAll('.unit-card[data-quantity="speed"] input'));
            const put = function (v) { inputs[0].value = '100'; inputs[0].dispatchEvent(new c.win.Event('input')); inputs[0].value = v; inputs[0].dispatchEvent(new c.win.Event('input')); return inputs.slice(1).map(function (i) { return i.value; }); };
            ['', 'abc', '1e999', '<b>'].forEach(function (v) { assert(put(v).every(function (x) { return x === ''; }), '前の結果が残ります：' + v); });
            assert(put('0').every(function (x) { return Number(x) === 0 && x !== ''; }), '0 を変換できません');
            assert(Number(put('-60')[0]) === -1, '負の値（逆向きの速度）を変換できません');
            put('1e308');
            assert(inputs.every(function (i) { return i.value === '' || isFinite(Number(i.value)); }), '極端な値で壊れます');
        });

        runCaseOn('E-118', '想定外(V20 制御)', '制御の計算に、数値でない値・範囲外・極端な組合せを入れても、結果とグラフが必ず数値になり、操作量が範囲を超えないこと', 'zrm', function (c) {
            const K = c.Z.theory;
            const LIMIT = { c_tension: [-0.5, 0.5], c_shape: [-80, 80], c_coating: [3, 100], c_flow: [0, 100], c_heat: [400, 1100] };
            c.Z.control.PAGES.forEach(function (p) {
                const check = function (raw, why) {
                    const x = K.clean(p, raw);
                    const o = p.calc(x);
                    p.outputs.forEach(function (f) { assert(typeof o[f.key] === 'number' && isFinite(o[f.key]), p.id + ' ' + f.key + ' が数値になりません：' + why); });
                    assert([o.t, o.y, o.y0, o.u].every(function (a) { return a.length >= 1200 && a.length <= 2500 && a.every(isFinite); }), p.id + ' のグラフの値が数値になりません：' + why);
                    const r = LIMIT[p.id];
                    if (r) assert(o.u.every(function (v) { return v >= r[0] - 1e-9 && v <= r[1] + 1e-9; }), p.id + ' の操作量が範囲を超えます：' + why);
                    assert(o.settle >= 0, p.id + ' の時間が負になります：' + why);
                };
                p.inputs.forEach(function (f) { [null, 'abc', NaN, Infinity, -1e9, 1e9, {}, '5'].forEach(function (v) { const raw = {}; raw[f.key] = v; check(raw, f.key + '=' + String(v)); }); });
                let seed = 11;
                for (let n = 0; n < 60; n++) {
                    const raw = {};
                    p.inputs.forEach(function (f) { seed = seed * 48271 % 2147483647; raw[f.key] = f.options ? f.options[seed % f.options.length].value : seed % 2 ? f.min : f.max; });
                    check(raw, JSON.stringify(raw));
                    if (n < 6) K.influence(p, K.clean(p, raw), 0.1).forEach(function (r) { assert(r.diff.every(isFinite) && r.change.every(isFinite), p.id + ' の関係表が数値になりません'); });
                }
            });
        });

        runCaseOn('E-119', '想定外(V20 モード)', '保存したモードが壊れていても見学モードで始まり、知らないモード・ライン・ページを渡しても何も起きないこと', 'zrm', function (c) {
            ['__proto__', 'constructor', 'VISIT', '', '<b>', null, undefined, 1, {}, ['visit']].forEach(function (v) {
                assert(c.L.setMode(v) === false && c.L.getMode() === 'visit', '知らないモードを受け付けています：' + String(v));
                assert(c.L.tour.startStudy(v) === false && !c.L.tour.isOn(), '知らないラインの学習が始まります：' + String(v));
                if (v !== undefined) assert(c.L.control.open(v) === false, '知らない制御が開きます：' + String(v));
                assert(c.Z.control.forEquipment(v).length === 0, '制御が返ります：' + String(v));
            });
            ['__proto__', 'toString', 'x', '', '<b>'].forEach(function (v) {
                c.win.localStorage.setItem('zrm.learnMode', v);
                assert(c.L.savedMode() === 'visit', '壊れた保存値「' + v + '」を使っています');
            });
            c.win.localStorage.setItem('zrm.learnMode', 'study');
            assert(c.L.savedMode() === 'study', '正しい保存値を読めません');
            c.win.localStorage.removeItem('zrm.learnMode');
            c.L.tour.setAuto('yes');
            c.L.tour.start('zrm');
            assert(!c.doc.querySelector('.tour-auto input').checked, '真偽でない値で、自動送りが始まります');
        });

        runCaseOn('E-120', '想定外(V20 見学)', '通し見学の移動の途中で、終了・別のラインの選択・行き来をしても、場面が後から戻ったり別のラインで始まったりしないこと', 'zrm', function (c) {
            LINES.forEach(function (l) { c.app.switchLine(l); });
            c.app.switchLine('zrm');
            c.L.tour.startCourse();
            assert(c.app.getActiveLineId() === 'steel', '製銑へ移りません');
            c.app.switchLine('cgl');
            assert(!c.L.tour.isOn(), '利用者がラインを替えても、通し見学が残ります');
            c.L.tour.startCourse();
            const n = c.Z.COURSE[0].stops.length;
            for (let i = 0; i < n; i++) c.L.tour.next();
            assert(c.app.getActiveLineId() === 'hsm' && c.L.tour.isOn(), '次のラインへ移りません');
            c.L.tour.back();
            assert(c.app.getActiveLineId() === 'steel' && c.L.tour.getState().index === n - 1, '前のラインへ戻れません');
            // 組み立て中は、前後へ動かさない
            c.doc.body.classList.add('is-building');
            assert(c.L.tour.next() === false && c.L.tour.back() === false, '組み立て中に動きます');
            c.doc.body.classList.remove('is-building');
            c.L.tour.stop();
            c.L.tour.tick(c.app.steelEngine.state, 5);
            assert(c.L.tour.next() === false && c.doc.getElementById('tour-card').hidden, '終わった後に進みます');
        });

        runCaseOn('E-121', '想定外(V20 見学)', '自動送りが、画面を開いている間・時計が飛んだ時・時刻が壊れた時に、勝手に先へ進まないこと', 'zrm', function (c) {
            c.L.tour.start('zrm');
            c.L.tour.setAuto(true);
            const at = function () { return c.L.tour.getState().index; };
            let now = 10;
            const wait = function (sec, step) { for (let t = 0; t < sec; t += step) { now += step; c.L.tour.tick(c.e.state, now); } };
            c.L.openGlossary();
            wait(120, 0.5);
            assert(at() === 0, '用語集を読んでいる間に進みます');
            c.doc.getElementById('glossary-dialog').close();
            now += 1e6;
            c.L.tour.tick(c.e.state, now);
            now += 1e6;
            c.L.tour.tick(c.e.state, now);
            assert(at() === 0, '時計が飛ぶと、一気に進みます');
            [NaN, Infinity, 'x', null].forEach(function (v) { c.L.tour.tick(c.e.state, v); });
            now = 1;
            c.L.tour.tick(c.e.state, now);
            assert(at() === 0, '壊れた時刻で進みます');
            wait(60, 0.5);
            assert(at() >= 1, '元に戻った後に、進みません');
            c.L.tour.setAuto(false);
            const i = at();
            wait(120, 0.5);
            assert(at() === i, '自動送りを切っても進みます');
        });

        runCaseOn('E-116', '想定外(V20 操作)', 'ツアーの開始・前後・終了、画面の開閉、札の切替を続けて行っても、部品が増え続けず、見失わないこと', 'pltcm', function (c) {
            const count = function () { return c.doc.querySelectorAll('*').length; };
            const run = function () {
                for (let i = 0; i < 12; i++) {
                    c.L.tour.start(i % 2 ? 'zrm' : 'pltcm');
                    c.L.tour.next(); c.L.tour.next(); c.L.tour.back();
                    c.L.tour.startStudy(i % 2 ? 'zrm' : 'pltcm');
                    c.L.control.open(c.Z.control.PAGES[i % 6].id);
                    c.L.theory.open(['rolling', 'tension', 'motor'][i % 3]);
                    c.L.openMap(); c.L.openGlossary('コイル'); c.L.openSafety();
                    setHazard(c, i % 2 === 0);
                    c.L.marks.update();
                    c.doc.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
                    c.L.tour.stop();
                }
                c.app.switchLine('pltcm');
                c.sm.update(5);
            };
            run();
            const first = count();
            run();
            assert(count() - first < 40, '部品が増え続けています：' + first + ' → ' + count());
            assert(c.sm.camera.position.toArray().concat(c.sm.controls.target.toArray()).every(isFinite), '視点が数値でなくなりました');
        });
    };
})(window);
