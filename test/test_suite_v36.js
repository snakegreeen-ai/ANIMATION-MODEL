/**
 * V36 追加テスト：場所ごとのねらい、確認問題、講師モード
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV36Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        const withApp = function (fn) {
            const a = getApp();
            const c = { win: a.win, doc: a.win.document, Z: a.win.ZRM, T: a.win.THREE, app: a.app, tour: a.app.uiCtrl.learn.tour, sm: a.app.sceneMgr };
            c.card = function () { return c.doc.getElementById('tour-card'); };
            const learn = a.app.uiCtrl.learn;
            const keep = { AIMS: c.Z.AIMS, TEACH: c.Z.TEACH };
            learn.setTeacher(false);
            learn.quiz.reset();
            try { fn(c); } finally {
                Object.assign(c.Z, keep);
                learn.setTeacher(false);
                learn.quiz.reset();
                c.tour.stop();
                c.app.uiCtrl.focus.stop();
                Array.from(c.doc.querySelectorAll('dialog[open]')).forEach(function (d) { d.close(); });
                LINES.forEach(function (l) { const e = engineOf(c.app, l); e.reset(); e.setPlaying(false); });
                c.app.switchLine('zrm');
                c.app.uiCtrl.goView('overview');
                c.sm.update(5);
            }
        };
        const nextButton = function (c) { return Array.from(c.card().querySelectorAll('button')).find(function (b) { return /^次へ/.test(b.textContent); }); };
        const quizBox = function (c) { return c.doc.getElementById('quiz-dialog'); };
        const pick = function (c, n) { quizBox(c).querySelector('.quiz-option[data-option="' + n + '"]').click(); };
        const goNext = function (c) { quizBox(c).querySelector('.quiz-nav .btn-primary').click(); };
        const goStop = function (c, line, n) { c.app.switchLine(line); assert(c.tour.resume({ kind: 'visit', line: line, index: n }, false), line + n + ' を開けません'); };
        const keyOf = function (c, key) { const e = new c.win.KeyboardEvent('keydown', { key: key, bubbles: true, cancelable: true }); c.doc.body.dispatchEvent(e); return e.defaultPrevented; };

        runCase('N-286', '正常系(V36 ねらい)', '見学・学習・電気学習のすべての場所に、その場所のねらいが出ること', function () {
            withApp(function (c) {
                LINES.forEach(function (line) {
                    c.app.switchLine(line);
                    [['visit', c.Z.TOURS[line], c.Z.AIMS.visit[line]], ['study', c.Z.LESSONS[line], c.Z.AIMS.study[line]], ['elec', c.Z.ELEC_LESSONS[line], c.Z.AIMS.elec]].forEach(function (q) {
                        assert(q[1].length === q[2].length, line + ' ' + q[0] + ' の数が合いません：' + q[1].length + ' と ' + q[2].length);
                        q[1].forEach(function (s, i) {
                            assert(c.tour.resume({ kind: q[0], line: line, index: i }, false), line + q[0] + i + ' を開けません');
                            const el = c.card().querySelector('.tour-aim');
                            const a = q[2][i];
                            if (q[0] === 'visit' && i === 0) assert(a.length === 3 && el.querySelectorAll('li').length === 3 && a.every(function (t, k) { return el.querySelectorAll('li')[k].textContent === t; }), line + ' のわかること3つが出ません');
                            else assert(typeof a === 'string' && a.length >= 8 && a.length <= 45 && el.textContent === 'ねらい' + a, line + q[0] + i + ' のねらいが合いません');
                        });
                    });
                });
                c.tour.startCourse();
                assert(c.card().querySelector('.tour-aim').textContent === 'ねらい' + c.Z.AIMS.visit.steel[c.Z.COURSE[0].stops[0]], '通し見学のねらいが合いません');
            });
        });

        runCase('N-287', '正常系(V36 確認問題のデータ)', '5ラインに5問ずつあり、選択肢が重ならず、見直す場所が実在すること', function () {
            withApp(function (c) {
                const asks = [];
                assert(Object.keys(c.Z.QUIZ).length === 5, 'ラインの数が違います');
                LINES.forEach(function (line) {
                    assert(c.Z.QUIZ[line].length === 5, line + ' が5問ではありません');
                    c.Z.QUIZ[line].forEach(function (q) {
                        asks.push(q.ask);
                        assert(q.options.length === 3 && new Set(q.options).size === 3 && q.options.every(function (t) { return t.length >= 1 && t.length <= 30; }), q.ask + ' の選択肢が合いません');
                        assert(q.stop > 0 && c.Z.TOURS[line][q.stop] && q.why.length >= 15, q.ask + ' の見直す場所か説明が合いません');
                    });
                });
                assert(new Set(asks).size === 25, '同じ問題があります');
            });
        });

        runCase('N-288', '正常系(V36 確認問題の進み方)', '全問を答え、正誤・説明・点数が正しく出て、間違えた所だけ3Dへ戻れること', function () {
            withApp(function (c) {
                const learn = c.app.uiCtrl.learn;
                LINES.forEach(function (line) {
                    const list = c.Z.QUIZ[line];
                    learn.quiz.open(line);
                    list.forEach(function (q, i) {
                        const box = quizBox(c);
                        assert(box.querySelector('h3').textContent === q.ask && !box.querySelector('.quiz-why'), line + i + ' の問題が合わないか、答えが先に見えています');
                        pick(c, i === 1 ? 2 : 0);
                        assert(box.querySelector('.is-right').textContent === '○' + q.options[0], '正しい答えの印が合いません');
                        assert(Boolean(box.querySelector('.is-wrong')) === (i === 1) && box.querySelector('.quiz-why').textContent.indexOf(q.why) > 0, '正誤か説明が合いません');
                        assert(c.doc.activeElement === box.querySelector('.quiz-nav .btn-primary'), '次へ進むボタンに移りません');
                        goNext(c);
                    });
                    assert(quizBox(c).querySelector('.quiz-score').textContent === '5問中 4問 正解' && learn.quiz.getState().score === 4, line + ' の点数が合いません');
                    const back = Array.from(quizBox(c).querySelectorAll('.quiz-list button'));
                    assert(back.length === 1, '見直すボタンの数が合いません');
                    c.app.switchLine(line);
                    back[0].click();
                    assert(!quizBox(c).open && c.card().querySelector('h2').textContent === c.Z.TOURS[line][list[1].stop].title, line + ' の見直す場所が合いません');
                });
            });
        });

        runCase('N-289', '正常系(V36 確認問題への入口)', 'メニューと、見学・学習の最後の札から、そのラインの問題を開けること', function () {
            withApp(function (c) {
                const learn = c.app.uiCtrl.learn;
                const link = function () { return Array.from(c.card().querySelectorAll('button')).find(function (b) { return /確認問題/.test(b.textContent); }); };
                c.app.switchLine('hsm');
                c.doc.getElementById('learn-quiz').click();
                assert(quizBox(c).open && learn.quiz.getState().line === 'hsm', 'メニューから、今のラインの問題が出ません');
                quizBox(c).close();
                [['visit', c.Z.TOURS.hsm], ['study', c.Z.LESSONS.hsm]].forEach(function (q) {
                    learn.quiz.open('zrm');
                    quizBox(c).close();
                    c.tour.resume({ kind: q[0], line: 'hsm', index: 1 }, false);
                    assert(!link(), '途中の札に出ています');
                    c.tour.resume({ kind: q[0], line: 'hsm', index: q[1].length - 1 }, false);
                    link().click();
                    assert(quizBox(c).open && learn.quiz.getState().line === 'hsm', q[0] + ' の最後から開けません');
                    quizBox(c).close();
                });
            });
        });

        runCase('N-290', '正常系(V36 講師モード)', '全部の見学場所に話すポイント2つと問いかけが出て、答えは閉じていること。文字が大きくなり、設定が残ること', function () {
            withApp(function (c) {
                const learn = c.app.uiCtrl.learn;
                goStop(c, 'steel', 1);
                const size = function () { return parseFloat(c.win.getComputedStyle(c.card().querySelector('h2')).fontSize); };
                const small = size();
                assert(!c.card().querySelector('.tour-teach') && c.card().querySelector('.tour-auto'), 'ふだんの札に講師メモが出ています');
                const t = c.doc.getElementById('toggle-teacher');
                t.click();
                assert(learn.isTeacher() && size() > small * 1.2 && c.win.localStorage.getItem('zrm.teacher') === 'on', '講師モードになりません');
                assert(!c.card().querySelector('.tour-auto'), '講師モードで、自動で進む欄が出ています');
                const asks = [];
                LINES.forEach(function (line) {
                    assert(c.Z.TEACH[line].length === c.Z.TOURS[line].length, line + ' の数が合いません');
                    c.Z.TEACH[line].forEach(function (q, i) {
                        goStop(c, line, i);
                        const box = c.card().querySelector('.tour-teach');
                        assert(box && box.open && box.querySelectorAll('li').length === 2 && box.querySelector('li').textContent === q.points[0], line + i + ' の話すポイントが合いません');
                        assert(box.textContent.indexOf(q.ask) > 0 && !box.querySelector('details').open && box.querySelector(':scope details p').textContent === q.answer, line + i + ' の問いかけが合いません');
                        asks.push(q.ask);
                    });
                });
                assert(new Set(asks).size === 48, '同じ問いかけがあります');
                t.click();
                assert(!learn.isTeacher() && !c.card().querySelector('.tour-teach') && size() === small, '元へ戻りません');
            });
        });

        runCase('N-291', '正常系(V36 講師の操作)', '講師モードでは PageDown・PageUp で送れ、自動では進まないこと。ふだんは、そのキーを使わないこと', function () {
            withApp(function (c) {
                const learn = c.app.uiCtrl.learn;
                goStop(c, 'hsm', 1);
                assert(!keyOf(c, 'PageDown') && c.tour.getState().index === 1, 'ふだんの画面の送りを横取りしています');
                learn.setTeacher(true);
                assert(keyOf(c, 'PageDown') && c.tour.getState().index === 2, '次へ進みません');
                assert(keyOf(c, 'PageUp') && c.tour.getState().index === 1, '前へ戻りません');
                c.tour.setAuto(true);
                for (let t = 0; t < 200; t++) c.tour.tick(c.app.hsmEngine.state, t);
                assert(c.tour.getState().index === 1, '話している間に、勝手に進みました');
                c.tour.setAuto(false);
                learn.quiz.open('hsm');
                assert(!keyOf(c, 'PageDown') && c.tour.getState().index === 1, '画面を開いている間に、後ろの見学が進みました');
            });
        });

        runCase('E-191', '想定外(V36 知らないライン)', '確認問題に知らないラインや壊れた値を渡しても、前の続きのまま開くこと', function () {
            withApp(function (c) {
                const q = c.app.uiCtrl.learn.quiz;
                q.open('cgl');
                pick(c, 0);
                [null, undefined, '', 'x', 3, {}, [], ['zrm'], '__proto__', 'constructor'].forEach(function (v) {
                    assert(q.open(v) && q.getState().line === 'cgl' && q.getState().score === 1, '変わりました：' + String(v));
                });
            });
        });

        runCase('E-192', '想定外(V36 答えの連打)', '答えた後にほかの選択肢を押しても答えが変わらず、ラインを行き来しても続きが残ること', function () {
            withApp(function (c) {
                const q = c.app.uiCtrl.learn.quiz;
                q.open('steel');
                const wrong = quizBox(c).querySelector('.quiz-option[data-option="1"]');
                const right = quizBox(c).querySelector('.quiz-option[data-option="0"]');
                wrong.click();
                right.click();
                pick(c, 0);
                assert(q.getState().score === 0 && quizBox(c).querySelector('.is-wrong'), '後から答えを変えられます');
                goNext(c);
                const order = quizBox(c).querySelector('.quiz-options').textContent;
                for (let i = 0; i < 10; i++) Array.from(quizBox(c).querySelectorAll('.tab-btn')).forEach(function (b) { b.click(); });
                q.open('steel');
                assert(q.getState().at === 1 && quizBox(c).querySelector('.quiz-options').textContent === order, '続きか、選択肢の並びが変わりました');
                assert(quizBox(c).querySelectorAll('.tab-btn').length === 5 && quizBox(c).querySelectorAll('.quiz').length === 1, '部品が増えています');
            });
        });

        runCase('E-193', '想定外(V36 データが無い)', 'ねらいや講師メモのデータが無い・壊れている時も、見学を続けられること', function () {
            withApp(function (c) {
                c.app.uiCtrl.learn.setTeacher(true);
                [undefined, null, {}, { hsm: null }, { hsm: [] }, { hsm: [null, 5] }, { hsm: [null, {}] }, Object.create({ hsm: ['a', 'b'] })].forEach(function (v) {
                    c.Z.AIMS = v && Object.keys(v).length ? { visit: v } : v;
                    c.Z.TEACH = v || {};
                    goStop(c, 'hsm', 1);
                    assert(!c.card().querySelector('.tour-aim') && !c.card().querySelector('.tour-teach') && c.card().querySelector('.tour-change'), '札が壊れました');
                    nextButton(c).click();
                    assert(c.tour.getState().index === 2, '次へ進めません');
                });
            });
        });

        runCase('E-194', '想定外(V36 文章に混ざったタグ)', 'ねらいと講師メモにHTMLが混ざっていても、文字のまま出ること', function () {
            withApp(function (c) {
                const t = '<img src=x onerror="window.__v36=1"><b>x</b>';
                c.app.uiCtrl.learn.setTeacher(true);
                c.Z.AIMS = { visit: { hsm: [[t, t], t] } };
                c.Z.TEACH = { hsm: [null, { points: [t, t], ask: t, answer: t }] };
                [0, 1].forEach(function (i) {
                    goStop(c, 'hsm', i);
                    assert(c.card().querySelector('.tour-aim').textContent.indexOf(t) >= 0 && !c.card().querySelector('.tour-aim img, .tour-teach img'), 'タグが部品になりました');
                });
                assert(c.card().querySelector('.tour-teach').textContent.indexOf(t) > 0 && !c.win.__v36, '講師メモが出ないか、処理が動きました');
            });
        });

        runCase('E-195', '想定外(V36 講師モードの壊れた値)', '講師モードに真偽値以外を渡すと切になり、端の場所や見学の外でキーを押しても壊れないこと', function () {
            withApp(function (c) {
                const learn = c.app.uiCtrl.learn;
                [1, 'on', {}, [], null, undefined, NaN].forEach(function (v) { learn.setTeacher(v); assert(!learn.isTeacher() && !c.doc.body.classList.contains('is-teacher'), '入になりました：' + String(v)); });
                learn.setTeacher(true);
                assert(!keyOf(c, 'PageDown') && !keyOf(c, 'PageUp'), '見学の外でキーを横取りしています');
                goStop(c, 'hsm', 0);
                for (let i = 0; i < 5; i++) keyOf(c, 'PageUp');
                assert(c.tour.getState().index === 0, '最初より前へ進みました');
                for (let i = 0; i < 30; i++) keyOf(c, 'PageDown');
                assert(c.tour.getState().index === c.Z.TOURS.hsm.length - 1, '最後で止まりません');
            });
        });
    };
})(window);
