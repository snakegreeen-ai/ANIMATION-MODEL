/**
 * V34 追加テスト：変身絵巻、見学の「入る前 → 出た後」の絵、ライン間の板厚の統一、見学の視点の見直し
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV34Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const DT = 1 / 30;
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        const withApp = function (fn) {
            const a = getApp();
            const c = { win: a.win, doc: a.win.document, Z: a.win.ZRM, T: a.win.THREE, app: a.app, tour: a.app.uiCtrl.learn.tour, sm: a.app.sceneMgr };
            c.card = function () { return c.doc.getElementById('tour-card'); };
            c.tick = function (line, sec) { const e = engineOf(c.app, line); for (let t = 0; t < sec; t += DT) { e.update(DT); c.app.uiCtrl.updateFollow(DT); c.sm.update(DT); } };
            const changes = c.Z.MATERIAL_CHANGES;
            try { fn(c); } finally {
                c.Z.MATERIAL_CHANGES = changes;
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

        runCase('N-276', '正常系(V34 変身絵巻)', '「全体の流れ」に、鉄鉱石から製品までの8枚の絵と説明が順に出て、見学のボタンが絵より先にあること', function () {
            withApp(function (c) {
                c.app.uiCtrl.learn.openMap();
                const cards = Array.from(c.doc.querySelectorAll('#map-body .story-card'));
                assert(cards.length === 8 && c.Z.MATERIAL_STORY.steps.length === 8, '絵巻が8枚ではありません：' + cards.length);
                cards.forEach(function (el, i) {
                    const s = c.Z.MATERIAL_STORY.steps[i];
                    const svg = el.querySelector('svg');
                    assert(svg && svg.querySelectorAll('path,rect,circle,ellipse,polygon').length > 3, s.name + ' の絵がありません');
                    assert(!lostRefs(svg).length, s.name + ' の色の指定が切れています：' + lostRefs(svg));
                    assert(el.textContent.indexOf(s.name) >= 0 && el.textContent.indexOf(s.fact) >= 0 && el.textContent.indexOf(s.say) >= 0, s.name + ' の説明がありません');
                    assert(i === 0 || el.querySelector('.story-by').textContent.indexOf(s.by) >= 0, s.name + ' の工程名がありません');
                });
                const story = c.doc.querySelector('#map-body .story');
                const go = Array.from(c.doc.querySelectorAll('#map-body button')).find(function (b) { return b.textContent === '通しで見学する'; });
                assert(go.compareDocumentPosition(story) & 4, '「通しで見学する」が絵巻より下にあります');
            });
        });

        runCase('N-277', '正常系(V34 板厚の統一)', '前のラインの出口と次のラインの入口で板厚が同じで、絵巻の数値とも合うこと', function () {
            withApp(function (c) {
                const f = c.Z.HSM_LAYOUT.PASSES.f;
                const hot = Math.round(f[f.length - 1] * 100000) / 100;
                const seen = function (line) {
                    c.app.switchLine(line);
                    const e = engineOf(c.app, line);
                    e.reset(); e.setPlaying(true);
                    const got = [];
                    for (let t = 0; t < 8000 && e.state.cycleCount < 2; t++) { e.update(0.25); const q = e.state.telemetry; const k = [q.hInMm, q.hOutMm].join(); if (got.indexOf(k) < 0) got.push(k); }
                    return got.map(function (k) { return k.split(',').map(Number); });
                };
                const cold = seen('pltcm');
                const zinc = seen('cgl').map(function (q) { return q[0]; });
                const zrm = c.Z.COIL_SPEC.entryThicknessMm;
                assert(cold.some(function (q) { return q[0] === hot && q[1] === 0.8; }), '熱延の出口 ' + hot + ' mm が、PLTCMの入口にありません：' + JSON.stringify(cold));
                assert(zrm === hot, 'ZRMの入口が熱延の出口と違います：' + zrm);
                const outs = cold.map(function (q) { return q[1]; });
                assert(new Set(zinc).size === 2 && zinc.every(function (h) { return outs.indexOf(h) >= 0; }), 'CGLの入口が、PLTCMの出口と違います：' + zinc + ' / ' + outs);
                const s = c.Z.MATERIAL_STORY.steps;
                assert(s[4].fact.indexOf(hot.toFixed(1) + ' mm') >= 0 && s[5].fact.indexOf('0.8 mm') >= 0 && s[3].fact.indexOf(String(Math.round(c.Z.HSM_LAYOUT.SLAB_T * 1000)) + ' mm') >= 0, '絵巻の厚さが、3Dの値と違います');
            });
        });

        runCase('N-278', '正常系(V34 前後の絵のデータ)', '5ラインの見学場所すべてに前後の絵と短い説明があり、厚さが圧延の計算と合うこと', function () {
            withApp(function (c) {
                const bad = [];
                LINES.forEach(function (line) {
                    const list = c.Z.MATERIAL_CHANGES[line];
                    if (list.length !== c.Z.TOURS[line].length) bad.push(line + ' の数');
                    list.forEach(function (d, i) {
                        [d.from, d.to].forEach(function (q) {
                            const svg = c.Z.materialArt.small(q.art);
                            if (!svg || svg.namespaceURI !== c.doc.querySelector('svg').namespaceURI) bad.push(line + i + ' の絵');
                            else if (lostRefs(svg).length || /NaN|undefined/.test(svg.outerHTML)) bad.push(line + i + ' の絵が壊れている');
                            if (!(q.text.length >= 4 && q.text.length <= 24)) bad.push(line + i + ' の説明の長さ ' + q.text);
                        });
                        if (d.from.text === d.to.text) bad.push(line + i + ' の前後が同じ');
                    });
                });
                const has = function (line, i, side, t) { if (c.Z.MATERIAL_CHANGES[line][i][side].text.indexOf(t) < 0) bad.push(line + i + side + ' に ' + t + ' が無い'); };
                has('hsm', 4, 'from', '38 mm'); has('hsm', 4, 'to', '3.0 mm'); has('pltcm', 7, 'from', '3.0 mm'); has('pltcm', 7, 'to', '0.8 mm');
                has('zrm', 4, 'from', '3.0 mm'); has('zrm', 4, 'to', '2.05 mm'); has('zrm', 5, 'to', '0.4 mm');
                assert(!bad.length, bad.slice(0, 8).join(' / '));
            });
        });

        runCase('N-279', '正常系(V34 見学の札)', '見学と通し見学のどの場所でも、その場所の前後の絵が札に出て、学習の札には出ないこと', function () {
            withApp(function (c) {
                const check = function (name) {
                    const p = c.card().querySelectorAll('.tour-change figure');
                    const cap = Array.from(c.card().querySelectorAll('.tour-change figcaption')).map(function (n) { return n.textContent; });
                    const h = c.card().querySelector('h2').textContent;
                    let want = null;
                    LINES.forEach(function (l) { c.Z.TOURS[l].forEach(function (s, i) { if (s.title === h) want = c.Z.MATERIAL_CHANGES[l][i]; }); });
                    assert(p.length === 2 && p[0].querySelector('svg') && p[1].querySelector('svg'), name + ' ' + h + ': 絵がありません');
                    assert(cap[0] === '前' + want.from.text && cap[1] === '後' + want.to.text, name + ' ' + h + ': 別の場所の説明です');
                };
                LINES.forEach(function (line) {
                    c.app.switchLine(line);
                    c.tour.start(line);
                    for (let i = 0; i < c.Z.TOURS[line].length; i++) { check(line); if (i < c.Z.TOURS[line].length - 1) nextButton(c).click(); }
                });
                c.tour.startCourse();
                const total = c.Z.COURSE.reduce(function (n, q) { return n + q.stops.length; }, 0);
                for (let i = 0; i < total; i++) { check('通し'); if (i < total - 1) nextButton(c).click(); }
                c.tour.startStudy('hsm');
                c.app.switchLine('hsm');
                assert(!c.card().querySelector('.tour-change'), '学習の札に、見学の絵が出ています');
            });
        });

        runCase('N-280', '正常系(V34 見学の視点)', '全部の見学場所で、視点が落ち着いた時に、目の前（1.2 m以内）を物がふさがないこと', function () {
            withApp(function (c) {
                const ray = new c.T.Raycaster();
                ray.far = 1.2;
                const bad = [];
                LINES.forEach(function (line) {
                    c.app.switchLine(line);
                    c.tour.start(line);
                    c.Z.TOURS[line].forEach(function (s, i) {
                        if (i) nextButton(c).click();
                        engineOf(c.app, line).setPlaying(true);
                        c.tick(line, 3.9);
                        c.sm.scene.updateMatrixWorld(true);
                        const hits = {};
                        [[0.1, 0], [0.5, 0], [0.3, 0.3], [0.3, -0.3], [0.6, 0.3]].forEach(function (p) {
                            ray.setFromCamera(new c.T.Vector2(p[0], p[1]), c.sm.camera);
                            const h = ray.intersectObjects(c.sm.scene.children, true).find(function (q) {
                                for (let o = q.object; o; o = o.parent) if (!o.visible) return false;
                                const m = Array.isArray(q.object.material) ? q.object.material[0] : q.object.material;
                                return q.object.isMesh && !m.transparent;
                            });
                            if (h) { let o = h.object; while (o && !o.userData.equipmentId) o = o.parent; const k = o ? o.userData.equipmentId : '?'; hits[k] = (hits[k] || 0) + 1; }
                        });
                        Object.keys(hits).forEach(function (k) { if (hits[k] >= 2) bad.push(line + i + ' を ' + k + ' がふさぐ'); });
                    });
                });
                assert(!bad.length, bad.join(' / '));
                const first = function (l, t) { return c.Z.focusShots.step(l, t, 0)[0].id; };
                assert(first('steel', 'bf_charge') === 'steel_bf_shell' && first('steel', 'cast') === 'steel_tundish' && first('steel', 'push') === 'steel_hot_coke', '主役から始まっていません');
            });
        });

        runCase('E-181', '想定外(V34 知らない絵)', '知らない種類・壊れた指定では null を返し、エラーにならないこと', function () {
            withApp(function (c) {
                [null, undefined, 5, 'plate', [], {}, { kind: 'x' }, { kind: '__proto__' }, { kind: 'constructor' }, { kind: null }].forEach(function (v) { assert(c.Z.materialArt.small(v) === null, '受け付けました：' + JSON.stringify(v)); });
                ['x', '', null, undefined, 3, {}, '__proto__', 'toString'].forEach(function (k) { assert(c.Z.materialArt.story(k) === null, '受け付けました：' + String(k)); });
            });
        });

        runCase('E-182', '想定外(V34 壊れた厚さや数)', '厚さや数に NaN・負の値・無限大・文字・巨大な値を渡しても、絵が壊れないこと', function () {
            withApp(function (c) {
                [NaN, -5, 0, Infinity, 1e12, 'x', '"><img src=x>', null, undefined, {}].forEach(function (v) {
                    ['plate', 'coil', 'pot', 'heap', 'loop', 'section', 'span', 'bend', 'rolls', 'strand'].forEach(function (k) {
                        const svg = c.Z.materialArt.small({ kind: k, t: v, n: v, mark: v, skin: v, fill: v, of: v, coat: v });
                        assert(svg && !/NaN|Infinity|undefined|<img/.test(svg.outerHTML), k + ' が壊れました：' + String(v));
                        assert(svg.querySelectorAll('*').length < 400, k + ' の部品が多すぎます：' + String(v));
                    });
                });
            });
        });

        runCase('E-183', '想定外(V34 絵のデータが無い)', '前後のデータが無い・足りない時も、見学は文章だけで続けられること', function () {
            withApp(function (c) {
                [{}, { hsm: [] }, { hsm: null }, Object.create({ hsm: [1] })].forEach(function (v) {
                    c.Z.MATERIAL_CHANGES = v;
                    c.app.switchLine('hsm');
                    assert(c.tour.start('hsm') && !c.card().querySelector('.tour-change') && c.card().querySelector('h2').textContent.length > 3, '見学が始まりません');
                    nextButton(c).click();
                    c.tour.setAuto(true);
                    for (let t = 0; t < 5; t++) c.tour.tick(c.app.hsmEngine.state, t);
                    c.tour.setAuto(false);
                    c.tour.stop();
                });
            });
        });

        runCase('E-184', '想定外(V34 説明に混ざったタグ)', '説明の文にHTMLが混ざっていても、文字のまま出し、部品や処理として動かないこと', function () {
            withApp(function (c) {
                const t = '<img src=x onerror="window.__v34=1"><b>x</b>';
                const one = { from: { art: { kind: 'x' }, text: t }, to: { art: { kind: 'plate', skin: 'hot', t: 5 }, text: t } };
                c.Z.MATERIAL_CHANGES = { hsm: [one] };
                c.app.switchLine('hsm');
                c.tour.start('hsm');
                const box = c.card().querySelector('.tour-change');
                assert(box && box.textContent.indexOf(t) >= 0 && !box.querySelector('img') && !c.win.__v34, 'タグが部品になりました');
                assert(box.querySelectorAll('svg').length === 1, '知らない絵の時に、文字だけになっていません');
            });
        });

        runCase('E-185', '想定外(V34 繰り返し)', '「全体の流れ」と見学を何度開いても、絵が増え続けず、色の定義の名前が重ならないこと', function () {
            withApp(function (c) {
                for (let i = 0; i < 12; i++) {
                    c.app.uiCtrl.learn.openMap();
                    c.doc.getElementById('map-dialog').close();
                    c.app.switchLine('cgl');
                    c.tour.start('cgl');
                }
                assert(c.doc.querySelectorAll('.story-card').length === 8 && c.doc.querySelectorAll('.tour-change svg').length === 2, '絵が残っています');
                const ids = Array.from(c.doc.querySelectorAll('.material-art [id]')).map(function (n) { return n.id; });
                assert(ids.length > 50 && new Set(ids).size === ids.length, '色の定義の名前が重なっています');
                c.tour.stop();
                assert(!c.doc.querySelector('.tour-change'), '見学を終えても、絵が残っています');
            });
        });
    };
})(window);
