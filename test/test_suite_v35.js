/**
 * V35 追加テスト：工程の断面図、大きさ比べ、「もし無かったら？」、亜鉛ポットの視点
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV35Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        const withApp = function (fn) {
            const a = getApp();
            const c = { win: a.win, doc: a.win.document, Z: a.win.ZRM, T: a.win.THREE, app: a.app, tour: a.app.uiCtrl.learn.tour, sm: a.app.sceneMgr };
            c.card = function () { return c.doc.getElementById('tour-card'); };
            const keep = { WHAT_IF: c.Z.WHAT_IF, SECTION_FIGURES: c.Z.SECTION_FIGURES };
            try { fn(c); } finally {
                Object.assign(c.Z, keep);
                c.tour.stop();
                c.app.uiCtrl.focus.stop();
                Array.from(c.doc.querySelectorAll('dialog[open]')).forEach(function (d) { d.close(); });
                LINES.forEach(function (l) { const e = engineOf(c.app, l); e.reset(); e.setPlaying(false); });
                c.app.switchLine('zrm');
                c.app.uiCtrl.goView('overview');
                c.sm.update(5);
            }
        };
        /** 絵の中の色の指定が、同じ絵の中の定義を指しているか。戻り値は、見つからない名前 */
        const lostRefs = function (svg) {
            const ids = new Set(Array.from(svg.querySelectorAll('[id]')).map(function (n) { return n.id; }));
            return (svg.outerHTML.match(/url\(["']?#[^)"']+/g) || []).map(function (s) { return s.replace(/^url\(["']?#/, ''); }).filter(function (k) { return !ids.has(k); });
        };
        const nextButton = function (c) { return Array.from(c.card().querySelectorAll('button')).find(function (b) { return /^次へ/.test(b.textContent); }); };
        const SHAPES = 'path,rect,circle,ellipse,polygon';
        const dialogOf = function (c) { return c.doc.getElementById('figure-dialog'); };
        /** 見学の n 番目（0から）を開く */
        const goStop = function (c, line, n) { c.app.switchLine(line); assert(c.tour.resume({ kind: 'visit', line: line, index: n }, false), line + n + ' を開けません'); };

        runCase('N-281', '正常系(V35 断面図)', '断面図7枚が、絵・番号・説明・代表的な値を組にして表示され、番号が絵の中に収まること', function () {
            withApp(function (c) {
                const F = c.Z.SECTION_FIGURES;
                assert(F.length === 7, '断面図が7枚ではありません：' + F.length);
                F.forEach(function (f) {
                    assert(c.app.uiCtrl.learn.figures.open(f.id) && dialogOf(c).open, f.name + ' が開きません');
                    const svg = dialogOf(c).querySelector('.fig-pic svg');
                    assert(svg && svg.querySelectorAll(SHAPES).length > 15, f.name + ' の絵がありません');
                    assert(!lostRefs(svg).length, f.name + ' の色の指定が切れています：' + lostRefs(svg));
                    assert(!/NaN|undefined/.test(svg.outerHTML), f.name + ' の座標が壊れています');
                    const b = svg.getAttribute('viewBox').split(' ').map(Number);
                    const no = Array.from(svg.querySelectorAll('.fig-no'));
                    assert(no.length === f.notes.length && dialogOf(c).querySelectorAll('.fig-notes li').length === no.length, f.name + ' の番号と説明の数が合いません');
                    no.forEach(function (n, i) {
                        const x = Number(n.getAttribute('cx')); const y = Number(n.getAttribute('cy')); const r = Number(n.getAttribute('r'));
                        assert(x - r >= b[0] && x + r <= b[0] + b[2] && y - r >= b[1] && y + r <= b[1] + b[3], f.name + ' の番号 ' + (i + 1) + ' が絵からはみ出しています');
                        no.slice(i + 1).forEach(function (m) { assert(Math.hypot(x - Number(m.getAttribute('cx')), y - Number(m.getAttribute('cy'))) > r * 2, f.name + ' の番号が重なっています'); });
                    });
                    const text = dialogOf(c).textContent;
                    f.notes.forEach(function (n) { assert(text.indexOf(n.name) >= 0 && text.indexOf(n.text) >= 0 && svg.getAttribute('aria-label').indexOf(n.name) >= 0, f.name + ' の説明がありません：' + n.name); });
                    assert(dialogOf(c).querySelectorAll('.fig-facts dd').length === f.temps.length && f.temps.length > 0, f.name + ' の値がありません');
                    assert(dialogOf(c).querySelectorAll('.tab-btn.is-active').length === 1 && dialogOf(c).querySelector('.tab-btn.is-active').textContent === f.name, f.name + ' のタブが合いません');
                });
            });
        });

        runCase('N-282', '正常系(V35 見学とのつながり)', '見学の札から合う断面図を開け、断面図から3Dの見学の場所へ移れること。学習の札には出ないこと', function () {
            withApp(function (c) {
                const word = { bf: /高炉|出銑/, bof: /転炉/, caster: /連続鋳造|スラブ/, rolling: /圧延機/, pickling: /酸洗/, annealing: /焼鈍/, coating: /亜鉛/ };
                c.Z.SECTION_FIGURES.forEach(function (f) {
                    f.stops.forEach(function (q, i) {
                        const s = c.Z.TOURS[q[0]][q[1]];
                        assert(s && word[f.id].test(s.title), f.name + ' が別の場所に付いています：' + (s && s.title));
                        c.app.switchLine(q[0]);
                        c.app.uiCtrl.learn.figures.open(f.id);
                        dialogOf(c).querySelectorAll('.fig-go button')[i].click();
                        assert(!dialogOf(c).open && c.card().querySelector('h2').textContent === s.title, f.name + ' から見学へ移れません');
                        c.card().querySelector('.tour-figure').click();
                        assert(dialogOf(c).open && dialogOf(c).querySelector('.tab-btn.is-active').textContent === f.name, s.title + ' から断面図を開けません');
                        dialogOf(c).close();
                    });
                });
                goStop(c, 'steel', 1);
                assert(!c.card().querySelector('.tour-figure'), '図の無い場所にボタンが出ています');
                c.app.switchLine('cgl');
                c.tour.startStudy('cgl');
                assert(!c.card().querySelector('.tour-figure, .tour-if'), '学習の札に、見学用の部品が出ています');
            });
        });

        runCase('N-283', '正常系(V35 もし無かったら？)', '見学の全部の場所（ラインの紹介を除く）に別々の文章があり、札では答えを閉じて出すこと', function () {
            withApp(function (c) {
                const all = [];
                LINES.forEach(function (line) {
                    const W = c.Z.WHAT_IF[line];
                    assert(W.length === c.Z.TOURS[line].length, line + ' の数が見学と合いません');
                    W.forEach(function (t, i) {
                        assert(i === 0 ? t === null : typeof t === 'string' && t.length >= 20 && t.length <= 90, line + i + ' の文章が無いか、長さが合いません');
                        goStop(c, line, i);
                        const d = c.card().querySelector('.tour-if');
                        assert(i === 0 ? !d : d && !d.open && d.querySelector('p').textContent === t, line + i + ' の札が合いません');
                        if (t) all.push(t);
                    });
                });
                assert(all.length === 43 && new Set(all).size === 43, '文章の数が違うか、重なっています：' + all.length);
            });
        });

        runCase('N-284', '正常系(V35 大きさ比べ)', 'メニューから開け、厚さの帯の高さが数値と同じ比になり、長さの数値が計算と合うこと', function () {
            withApp(function (c) {
                c.doc.getElementById('learn-size').click();
                assert(dialogOf(c).open && dialogOf(c).querySelectorAll('.fig-size svg').length === 3, '3枚の絵が出ません');
                const svg = dialogOf(c).querySelectorAll('.fig-size svg')[1];
                const h = Array.from(svg.querySelectorAll('rect')).map(function (r) { return Number(r.getAttribute('height')); });
                const f = c.Z.HSM_LAYOUT.PASSES.f;
                const mm = [250, 38, f[f.length - 1] * 1000, 0.8];
                assert(h.length === 4 && h.every(function (v, i) { return Math.abs(v / h[0] - mm[i] / 250) < 1e-6; }), '厚さの比が合いません：' + h);
                const long = dialogOf(c).querySelectorAll('.fig-size svg')[2].textContent;
                assert(Math.abs(4.6 * 250 / 3 - 380) < 5 && Math.abs(4.6 * 250 / 0.8 - 1440) < 5 && /380 m/.test(long) && /1,440 m/.test(long), '長さの計算が合いません');
                dialogOf(c).close();
                c.doc.getElementById('learn-figures').click();
                assert(dialogOf(c).open && dialogOf(c).querySelector('.fig-pic'), '「工程の断面図」で断面図が出ません');
            });
        });

        runCase('N-285', '正常系(V35 亜鉛ポットの視点)', '「めっき」の視点で、目の前（2 m以内）に柱などが無く、ポットの上が画面に入ること', function () {
            withApp(function (c) {
                c.app.switchLine('cgl');
                goStop(c, 'cgl', 5);
                c.sm.update(5);
                c.sm.scene.updateMatrixWorld(true);
                const ray = new c.T.Raycaster();
                ray.far = 2;
                const bad = [];
                [[0, 0], [0.3, 0.3], [0.3, -0.3], [-0.1, 0.3], [0.5, 0]].forEach(function (p) {
                    ray.setFromCamera(new c.T.Vector2(p[0], p[1]), c.sm.camera);
                    const h = ray.intersectObjects(c.sm.scene.children, true).find(function (q) {
                        for (let o = q.object; o; o = o.parent) if (!o.visible) return false;
                        return q.object.isMesh;
                    });
                    if (h) bad.push(p.join(','));
                });
                assert(!bad.length, 'ふさがれています：' + bad.join(' / '));
                const v = new c.T.Vector3(35.5, 1.2, 0).project(c.sm.camera);
                assert(Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.8 && v.z < 1, 'ポットが画面に入りません');
            });
        });

        runCase('E-186', '想定外(V35 知らない図)', '知らない名前や壊れた指定では null を返し、画面は前の図のまま開くこと', function () {
            withApp(function (c) {
                const bad = ['x', '', null, undefined, 3, {}, [], '__proto__', 'constructor', 'toString'];
                bad.forEach(function (k) { assert(c.Z.sectionArt.draw(k, [], 1, '') === null, '受け付けました：' + String(k)); });
                const g = c.app.uiCtrl.learn.figures;
                g.open('pickling');
                bad.forEach(function (k) { assert(g.open(k) && g.getPage() === 'pickling', '別の図になりました：' + String(k)); });
                assert(g.forStop('nothing', 0) === null && g.forStop(null, null) === null && g.forStop('steel', 99) === null, '無い場所に図が付きました');
            });
        });

        runCase('E-187', '想定外(V35 壊れた番号の場所)', '番号の場所に NaN・文字・null・タグを渡しても、絵が壊れないこと', function () {
            withApp(function (c) {
                [null, undefined, 'abc', 5, {}, [null], [[NaN, 1]], [['"><img src=x>', 2]], [[1]], [[Infinity, 0]], [[1, 2, 3]]].forEach(function (v) {
                    const svg = c.Z.sectionArt.draw('bof', v, 'x', '<img src=x>');
                    assert(svg && !svg.querySelector('img') && !/NaN|Infinity|undefined/.test(svg.outerHTML), '壊れました：' + String(v));
                    assert(svg.querySelectorAll('.fig-no').length <= 1, '壊れた場所に番号が付きました');
                });
            });
        });

        runCase('E-188', '想定外(V35 文章のデータが無い)', '「もし無かったら？」のデータが無い・壊れている時も、見学を続けられること', function () {
            withApp(function (c) {
                [undefined, null, {}, { hsm: null }, { hsm: [] }, { hsm: [1, {}, '', NaN] }, Object.create({ hsm: ['a', 'b'] })].forEach(function (v) {
                    c.Z.WHAT_IF = v === undefined || v === null ? {} : v;
                    goStop(c, 'hsm', 1);
                    assert(!c.card().querySelector('.tour-if') && c.card().querySelector('.tour-change'), '札が壊れました');
                    nextButton(c).click();
                    assert(c.tour.getState().index === 2, '次へ進めません');
                });
            });
        });

        runCase('E-189', '想定外(V35 文章に混ざったタグ)', '文章にHTMLが混ざっていても、文字のまま出ること', function () {
            withApp(function (c) {
                const t = '<img src=x onerror="window.__v35=1"><script>window.__v35=1<' + '/script>';
                c.Z.WHAT_IF = { hsm: [null, t] };
                goStop(c, 'hsm', 1);
                assert(c.card().querySelector('.tour-if p').textContent === t && !c.card().querySelector('.tour-if img, .tour-if script'), '札でタグが部品になりました');
                const f = c.Z.SECTION_FIGURES[0];
                c.Z.SECTION_FIGURES = [Object.assign({}, f, { lead: t, notes: [{ at: [600, 300], name: t, text: t }], temps: [[t, t]] })];
                c.app.uiCtrl.learn.figures.open('bf');
                assert(dialogOf(c).textContent.indexOf(t) >= 0 && !dialogOf(c).querySelector('.learn-body img, .learn-body script') && !c.win.__v35, '断面図でタグが部品になりました');
            });
        });

        runCase('E-190', '想定外(V35 繰り返しと連打)', '図を何度切り替えても絵が増えず、色の定義の名前が重ならないこと。開いている間は見学が自動で進まないこと', function () {
            withApp(function (c) {
                const g = c.app.uiCtrl.learn.figures;
                goStop(c, 'steel', 3);
                c.tour.setAuto(true);
                for (let i = 0; i < 5; i++) Array.from(dialogOf(c).querySelectorAll('.tab-btn')).forEach(function (b) { g.open(); b.click(); b.click(); });
                g.open('coating');
                for (let t = 0; t < 200; t++) c.tour.tick(c.app.steelEngine.state, t);
                assert(c.tour.getState().index === 3, '図を見ている間に、見学が進みました');
                assert(dialogOf(c).querySelectorAll('.material-art').length === 1 && dialogOf(c).querySelectorAll('.tab-btn').length === 8, '絵かタブが増えています');
                const ids = Array.from(c.doc.querySelectorAll('.material-art [id]')).map(function (n) { return n.id; });
                assert(new Set(ids).size === ids.length, '色の定義の名前が重なっています');
            });
        });
    };
})(window);
