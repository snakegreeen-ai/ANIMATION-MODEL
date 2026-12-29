/**
 * V21 追加テスト：止まった後に、見学・学習を前回の場所から続けること、使わないラインを描画装置から手放すこと
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV21Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const PLACE_KEY = 'zrm.learnPlace';
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = engineOf(c.app, line);
            e.reset();
            e.setPlaying(false);
            return { win: c.win, doc: c.win.document, Z: c.win.ZRM, R: c.win.ZRM.sessionResume, app: c.app, ui: c.app.uiCtrl, L: c.app.uiCtrl.learn, sm: c.app.sceneMgr };
        }
        function closeDialogs(c) { c.doc.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); }); }
        /** 保存領域を退避し、終わったら必ず戻す */
        function runCaseOn(id, cat, title, line, fn) {
            runCase(id, cat, title, function () {
                const c = open(line);
                const keep = [[c.win.sessionStorage, c.R.KEY], [c.win.sessionStorage, c.R.RUN_KEY], [c.win.localStorage, PLACE_KEY]].map(function (k) { return [k[0], k[1], k[0].getItem(k[1])]; });
                try { fn(c); } finally {
                    closeDialogs(c);
                    c.L.tour.setAuto(false);
                    c.L.tour.stop();
                    c.L.setMode('visit');
                    LINES.forEach(function (l) { const e = engineOf(c.app, l); if (e) { e.reset(); e.setPlaying(false); } });
                    c.app.switchLine('zrm');
                    c.ui.goView('overview');
                    c.sm.update(5);
                    keep.forEach(function (k) { if (k[2] === null) k[0].removeItem(k[1]); else k[0].setItem(k[1], k[2]); });
                }
            });
        }
        /** 止まった後の読み直しと同じ状態にする：札・画面を消し、別のラインの最初の工程へ移す */
        function forget(c, line) {
            closeDialogs(c);
            c.L.tour.setAuto(false);
            c.L.tour.stop();
            engineOf(c.app, line).reset();
            c.app.switchLine(line === 'zrm' ? 'pltcm' : 'zrm');
        }
        const card = function (c) { return c.doc.getElementById('tour-card'); };

        // ============================================================
        // 正常系
        // ============================================================
        runCaseOn('N-176', '正常系(V21 学ぶの続き)', '見学・学習とも、5ラインで、止まった場所・工程の途中・視点から続くこと', 'zrm', function (c) {
            LINES.forEach(function (line) {
                c.app.switchLine(line);
                [['visit', 'start', c.Z.TOURS], ['study', 'startStudy', c.Z.LESSONS]].forEach(function (k) {
                    const name = line + ' ' + k[0];
                    const e = engineOf(c.app, line);
                    assert(c.L.tour[k[1]](line) === true, name + ' 始められません');
                    // 工程を伴う場所まで進める
                    let i = 0;
                    while (i < k[2][line].length - 1 && (i < 2 || !k[2][line][i].step)) { c.L.tour.next(); i += 1; }
                    e.setPlaying(true);
                    for (let n = 0; n < 15; n++) e.update(0.1);
                    c.sm.camera.position.set(3, 7, 12);
                    c.sm.controls.target.set(1, 2, 0);
                    const title = card(c).querySelector('h2, h3').textContent;
                    const step = e.state.stepIndex;
                    const at = e.state.stepElapsed;
                    c.app.saveRecord();
                    forget(c, line);
                    assert(card(c).hidden, name + ' 札が消えていません');
                    assert(c.app.resume(c.R.load()) === true, name + ' 再開できません');
                    c.sm.update(0.1);
                    const s = c.L.tour.getState();
                    assert(s.line === line && s.index === i && s.mode === k[0] && !card(c).hidden, name + ' 場所が違います：' + JSON.stringify(s) + '（期待 ' + i + '）');
                    assert(card(c).querySelector('h2, h3').textContent === title, name + ' 札の中身が違います');
                    assert(e.state.stepIndex === step && Math.abs(e.state.stepElapsed - at) <= 0.15, name + ' 工程の途中へ戻りません：' + e.state.stepIndex + ' / ' + e.state.stepElapsed);
                    assert(c.sm.camera.position.distanceTo(new c.win.THREE.Vector3(3, 7, 12)) < 0.2, name + ' 視点が戻りません');
                    c.L.tour.stop();
                });
            });
        });

        runCaseOn('N-177', '正常系(V21 学ぶの続き)', '通し見学は、ラインをまたいだ番号と「自動で進む」のまま続き、そのまま次へ進めること', 'zrm', function (c) {
            assert(c.L.tour.startCourse() === true, '通し見学を始められません');
            for (let i = 0; i < 10; i++) c.L.tour.next();
            c.L.tour.setAuto(true);
            const before = c.L.tour.getState();
            c.app.saveRecord();
            forget(c, before.line);
            c.app.resume(c.R.load());
            assert(JSON.stringify(c.L.tour.getState()) === JSON.stringify(before) && before.index === 10, '場所が違います：' + JSON.stringify(c.L.tour.getState()));
            assert(card(c).querySelector('.tour-auto input').checked, '「自動で進む」が戻りません');
            assert(c.L.tour.next() === true && c.L.tour.getState().index === 11, '次へ進めません');
        });

        runCaseOn('N-178', '正常系(V21 学ぶの続き)', '理論式・制御の画面も、開いていたページと入れた値のまま戻ること', 'hsm', function (c) {
            c.L.tour.startStudy('hsm');
            c.L.tour.next();
            [['control', 'c_gauge', 'c', 0.3], ['theory', 'tension', 'mu', 0.31]].forEach(function (k) {
                const panel = c.L[k[0]];
                const raw = {};
                raw[k[2]] = k[3];
                assert(panel.restore(k[1], raw) === true && panel.getInput()[k[2]] === k[3], k[0] + ' 値を入れられません');
                c.app.saveRecord();
                const rec = c.R.load();
                raw[k[2]] = 0.1;
                panel.restore(k[1], raw);
                forget(c, 'hsm');
                c.app.resume(rec);
                assert(panel.isOpen() && panel.getPage() === k[1] && panel.getInput()[k[2]] === k[3], k[0] + ' 画面が戻りません：' + panel.getPage() + ' ' + JSON.stringify(panel.getInput()));
                assert(c.L.tour.getState().index === 1 && c.L.tour.getState().mode === 'study', k[0] + ' 札が戻りません');
                closeDialogs(c);
            });
        });

        runCaseOn('N-179', '正常系(V21 前回の続きから)', 'ブラウザを閉じた後でも、メニューと全体の流れの「前回の続きから」で続けられ、最後まで見終えたら消えること', 'zrm', function (c) {
            const menu = c.doc.getElementById('learn-continue');
            const openMenu = function () { c.doc.getElementById('btn-learn').click(); const hidden = menu.hidden; c.L.closeMenu(); return !hidden; };
            c.win.localStorage.removeItem(PLACE_KEY);
            assert(!openMenu(), '続きが無いのにボタンが出ます');
            c.L.tour.startStudy('zrm');
            c.L.tour.next();
            c.L.tour.next();
            assert(!openMenu(), '案内の最中にもボタンが出ます');
            c.L.tour.stop();
            c.R.clear();                                      // タブを閉じると、こちらは消える
            assert(openMenu() && /学習.*3 \/ /.test(menu.textContent), 'ボタンが出ないか、場所の名前が違います：' + menu.textContent);
            menu.click();
            assert(c.L.tour.getState().index === 2 && c.L.tour.getState().mode === 'study' && c.L.getMode() === 'study', 'メニューから続けられません');
            c.L.tour.stop();
            c.L.openMap();
            const inMap = c.doc.getElementById('map-continue');
            assert(!inMap.hidden, '全体の流れにボタンがありません');
            inMap.querySelector('button').click();
            assert(c.L.tour.getState().index === 2 && !c.doc.querySelector('dialog[open]'), '全体の流れから続けられません');
            c.L.tour.stop();
            // 通し見学を最後まで見終える
            c.L.tour.startCourse();
            while (c.L.tour.next()) { /* 最後の場所まで */ }
            Array.from(card(c).querySelectorAll('button')).find(function (b) { return b.textContent === '全体の流れへ戻る'; }).click();
            assert(c.L.lastPlace() === null && inMap.hidden, '見終えた後も続きが残っています');
        });

        runCaseOn('N-180', '正常系(V21 描画装置の負荷)', '5ラインを順に開いても、描画装置に載る形状が増え続けず、戻ったラインの絵が変わらないこと', 'zrm', function (c) {
            const info = c.sm.renderer.info.memory;
            const draw = function (line) {
                c.app.switchLine(line);
                const e = engineOf(c.app, line);
                e.reset();
                e.setPlaying(false);
                while (c.sm.preparer.step()) { /* V26：送り込みと手放しは小分けなので、終わるまで進める */ }
                c.ui.goView('overview');
                for (let i = 0; i < 4; i++) { c.sm.update(5); c.sm.render(); }
                const to = c.doc.createElement('canvas');
                to.width = 80; to.height = 50;
                const x = to.getContext('2d');
                x.drawImage(c.sm.renderer.domElement, 0, 0, 80, 50);
                return x.getImageData(0, 0, 80, 50).data;
            };
            const first = {};
            LINES.forEach(function (l) { first[l] = draw(l); });
            LINES.forEach(draw);
            const second = info.geometries;
            LINES.forEach(function (l) {
                const now = draw(l);
                let sum = 0, min = 255, max = 0;
                for (let i = 0; i < now.length; i += 4) { sum += Math.abs(now[i] - first[l][i]); min = Math.min(min, now[i]); max = Math.max(max, now[i]); }
                assert(max - min > 30, l + ' 何も描かれていません');
                assert(sum / (now.length / 4) < 2, l + ' 戻った時の絵が変わりました：' + (sum / (now.length / 4)).toFixed(2));
            });
            assert(Math.abs(info.geometries - second) < 60, '形状が増え続けています：' + second + ' → ' + info.geometries);
            // 今と1つ前のラインの分だけが載っている
            const all = new Set();
            c.sm.scene.traverse(function (o) { if (o.geometry) all.add(o.geometry); });
            assert(info.geometries < all.size * 0.6, '手放していません：' + info.geometries + ' / ' + all.size);
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCaseOn('E-122', '想定外(V21 記録の改ざん)', '続きの記録が書き換えられていても、無視して、工程の再開は続けること', 'zrm', function (c) {
            c.app.saveRecord();
            const base = JSON.parse(c.win.sessionStorage.getItem(c.R.KEY));
            const bad = [5, 'x', [], {}, { tour: 'x' }, { tour: { kind: '__proto__', line: 'zrm', index: 0 } }, { tour: { kind: 'visit', line: '__proto__', index: 0 } }, { tour: { kind: 'visit', line: 'constructor', index: 0 } },
                { tour: { kind: 'visit', line: 'zrm', index: -1 } }, { tour: { kind: 'visit', line: 'zrm', index: 1.5 } }, { tour: { kind: 'visit', line: 'zrm', index: 150 } }, { tour: { kind: 'visit', line: 'zrm', index: '1' } },
                { tour: { kind: 'course', index: 199 } }, { tour: { kind: 'visit', line: '<img src=x onerror=alert(1)>', index: 0 } }, { page: { dialog: 'theory', id: 'none' } }, { page: { dialog: 'toString', id: 'rolling' } }, { page: 'x' }];
            bad.forEach(function (b) {
                const name = JSON.stringify(b);
                c.win.sessionStorage.setItem(c.R.KEY, JSON.stringify(Object.assign({}, base, { learn: b })));
                const rec = c.R.load();
                assert(rec && rec.line === 'zrm', name + ' 工程の記録まで捨てました');
                assert(c.app.resume(rec) === true, name + ' 工程を再開できません');
                assert(!c.L.tour.isOn() && !c.doc.querySelector('dialog[open]'), name + ' 不正な続きを受理しました');
            });
        });

        runCaseOn('E-123', '想定外(V21 記録の改ざん)', '理論式の値が範囲外・文字・多すぎる記録でも、範囲内の値へ直して開くこと', 'zrm', function (c) {
            c.app.saveRecord();
            const base = JSON.parse(c.win.sessionStorage.getItem(c.R.KEY));
            const P = c.Z.theory.PAGES.find(function (p) { return p.id === 'tension'; });
            const many = {};
            for (let i = 0; i < 100; i++) many['k' + i] = i;
            [{ w: 1e9, h: -5, mu: 'x' }, { w: null, h: [], mu: {} }, many, 'x'].forEach(function (input) {
                c.win.sessionStorage.setItem(c.R.KEY, JSON.stringify(Object.assign({}, base, { learn: { page: { dialog: 'theory', id: 'tension', input: input } } })));
                const rec = c.R.load();
                assert(Object.keys(rec.learn.page.input).length <= 30, '項目が多すぎます');
                c.app.resume(rec);
                const now = c.L.theory.getInput();
                assert(c.L.theory.isOpen() && JSON.stringify(now) === JSON.stringify(c.Z.theory.clean(P, now)), '範囲外の値が残りました：' + JSON.stringify(now));
                closeDialogs(c);
            });
            const evil = '{"line":"zrm","step":0,"elapsed":0,"learn":{"page":{"dialog":"theory","id":"tension","input":{"__proto__":{"bad":1}}}}}';
            c.win.sessionStorage.setItem(c.R.KEY, evil);
            assert(c.R.load().learn.page.input.bad === undefined && c.win.Object.prototype.bad === undefined, '原型を書き換えられます');
        });

        runCaseOn('E-124', '想定外(V21 移動中の停止)', '通し見学で次のラインを組み立てている間に止まっても、行き先の場所から続くこと', 'steel', function (c) {
            c.L.tour.startCourse();
            const total = c.Z.COURSE[0].stops.length;
            for (let i = 0; i < total - 1; i++) c.L.tour.next();
            c.app.saveRecord();
            const rec = c.R.load();
            assert(rec.line === 'steel', '元のラインが違います');
            rec.learn.tour.index = total;                     // 行き先を決めた直後。ラインはまだ元のまま
            forget(c, 'steel');
            c.app.resume(rec);
            const s = c.L.tour.getState();
            assert(s.index === total && s.line === c.Z.COURSE[1].line && c.app.getActiveLineId() === s.line, '行き先から続きません：' + JSON.stringify(s) + ' ' + c.app.getActiveLineId());
        });

        runCaseOn('E-125', '想定外(V21 続けて止まる)', '再開をあきらめて最初から始めた後も、「前回の続きから」で戻れること', 'zrm', function (c) {
            c.L.tour.start('zrm');
            c.L.tour.next();
            forget(c, 'zrm');
            c.app.switchLine('zrm');
            c.app.saveRecord();                               // 最初から動き出した後の記録
            assert(c.R.load().learn === null, '終わった案内が記録に残っています');
            assert(c.L.lastPlace() && c.L.continueLast() === true && c.L.tour.getState().index === 1, '続けられません');
        });

        runCaseOn('E-126', '想定外(V21 前回の場所の改ざん)', '保存した場所が壊れている・長すぎる・今は無い時は、ボタンを出さず、例外も出さないこと', 'zrm', function (c) {
            ['', '{', 'null', '5', '[]', '"x"', '{"kind":"visit"}', '{"kind":"visit","line":"zrm","index":999}', '{"kind":"visit","line":"zrm","index":-1}', '{"kind":"study","line":"toString","index":0}',
                '{"kind":"course","index":null}', JSON.stringify({ kind: 'visit', line: 'zrm', index: 0, pad: new Array(300).join('x') })].forEach(function (s) {
                c.win.localStorage.setItem(PLACE_KEY, s);
                assert(c.L.lastPlace() === null && c.L.continueLast() === false && !c.L.tour.isOn(), '不正な場所を受理しました：' + s.slice(0, 60));
                c.doc.getElementById('btn-learn').click();
                assert(c.doc.getElementById('learn-continue').hidden, '不正な場所でボタンが出ます：' + s.slice(0, 60));
                c.L.closeMenu();
            });
        });

        runCaseOn('E-127', '想定外(V21 記録の長さ)', 'どの場所・どの画面を開いていても、記録が上限の長さに収まり、読み戻せること', 'zrm', function (c) {
            let longest = 0;
            c.L.tour.startCourse();
            [['theory', c.Z.theory.PAGES], ['control', c.Z.control.PAGES]].forEach(function (k) {
                k[1].forEach(function (p) {
                    c.L[k[0]].open(p.id);
                    c.app.saveRecord();
                    longest = Math.max(longest, c.win.sessionStorage.getItem(c.R.KEY).length);
                    const rec = c.R.load();
                    assert(rec && rec.learn.page.id === p.id && rec.learn.tour.kind === 'course', p.id + ' 読み戻せません');
                    assert(Object.keys(rec.learn.page.input).length === Object.keys(c.L[k[0]].getInput()).length, p.id + ' 値が欠けました');
                    closeDialogs(c);
                });
            });
            assert(longest < 2000, '記録が長すぎます：' + longest);
        });

        runCaseOn('E-128', '想定外(V21 描画装置の負荷)', '残すラインでも使っている形状は手放さず、空の一覧でも例外を出さないこと', 'zrm', function (c) {
            const T = c.win.THREE;
            const mesh = function (g, m) { const r = new T.Group(); r.add(new T.Mesh(g, m)); return r; };
            const shared = new T.BoxGeometry(1, 1, 1);
            const only = new T.BoxGeometry(1, 1, 1);
            const map = new T.Texture();
            const gone = [];
            [['shared', shared], ['only', only], ['map', map]].forEach(function (k) { k[1].addEventListener('dispose', function () { gone.push(k[0]); }); });
            const mat = new T.MeshBasicMaterial({ map: map });
            const away = mesh(shared, mat);
            away.add(new T.Mesh(only, [mat, null]));
            away.add(new T.Mesh(only, mat));
            assert(c.Z.releaseGpu([away], [mesh(shared, mat)]) === 1 && gone.join() === 'only', '残す物まで手放しました：' + gone.join());
            assert(c.Z.releaseGpu([], []) === 0, '空の一覧で数が違います');
        });
    };
})(window);
