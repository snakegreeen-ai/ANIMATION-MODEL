/**
 * V39 追加テスト：見学・学習で、説明中の工程が終わったら、頭へ戻さずに終わりの姿勢で止める
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV39Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        /** ラインの見学を、工程のある最初の場所（last なら最後）まで進めて渡す */
        const withTour = function (line, last, fn) {
            const a = getApp();
            const Z = a.win.ZRM;
            a.app.switchLine(line);
            const e = a.app[line === 'zrm' ? 'simEngine' : line + 'Engine'];
            const T = a.app.uiCtrl.learn.tour;
            try {
                e.reset();
                T.start(line);
                const has = Z.TOURS[line].map(function (s) { return Boolean(s.step); });
                const at = last ? has.lastIndexOf(true) : has.indexOf(true);
                for (let k = 0; k < at; k++) T.next();
                const row = function () { return a.win.document.querySelector('#tour-card .tour-end'); };
                const run = function () { for (let n = 0; n < 6000 && e.state.isPlaying; n++) e.update(0.1); a.app.uiCtrl.updateUI(); };
                fn({ win: a.win, Z: Z, app: a.app, e: e, T: T, stop: Z.TOURS[line][at], at: at, row: row, run: run, type: function () { return e.state.steps[e.state.stepIndex].type; } });
            } finally {
                T.stop();
                e.reset();
                e.setPlaying(false);
                a.app.switchLine('zrm');
            }
        };

        runCase('N-307', '正常系(V39 工程の終わり)', '5ラインとも、見学の最後の工程でも終わりで1回だけ止まり、知らせが出て、時間がたっても頭へ戻らないこと', function () {
            LINES.forEach(function (line) {
                withTour(line, true, function (c) {
                    assert(c.row().hidden, line + '：始めから知らせが出ています');
                    const cycle = c.e.state.cycleCount;
                    c.run();
                    const d = c.e.state.steps[c.e.state.stepIndex].durationSec;
                    assert(!c.e.state.isPlaying && c.type() === c.stop.step && Math.abs(c.e.state.stepElapsed - d) < 1e-6, line + '：工程の終わりで止まりません');
                    assert(!c.row().hidden && c.T.isOn(), line + '：知らせか、見学の札がありません');
                    for (let n = 0; n < 50; n++) c.e.update(0.1);
                    c.app.uiCtrl.updateUI();
                    assert(c.e.state.stepElapsed === d && c.e.state.cycleCount === cycle, line + '：止まった後に動いています');
                });
            });
        });

        runCase('N-308', '正常系(V39 工程の終わり)', '止まった後、「再生」で次の工程へ、「もう一度見る」で同じ工程の頭へ、「次へ」で次の場所へ進むこと', function () {
            LINES.forEach(function (line) {
                withTour(line, false, function (c) {
                    c.run();
                    c.row().querySelector('button').click();
                    assert(c.e.state.isPlaying && c.type() === c.stop.step && c.e.state.stepElapsed < 0.5 && c.row().hidden, line + '：「もう一度見る」で頭から動きません');
                    c.run();
                    assert(!c.e.state.isPlaying && !c.row().hidden, line + '：見直した後に止まりません');
                    const from = c.e.state.stepIndex;
                    const cycle = c.e.state.cycleCount;
                    c.e.setPlaying(true);
                    c.e.update(0.1);
                    c.app.uiCtrl.updateUI();
                    assert(c.e.state.isPlaying && (c.e.state.stepIndex !== from || c.e.state.cycleCount !== cycle) && c.row().hidden, line + '：「再生」で続きへ進みません');
                    c.T.back();
                    c.T.start(line);
                    for (let k = 0; k < c.at; k++) c.T.next();
                    c.run();
                    if (c.T.next()) assert(c.e.state.isPlaying && c.row().hidden, line + '：次の場所で止まったままです');
                });
            });
        });

        runCase('N-309', '正常系(V39 工程の終わり)', '見学を終えた後と、利用者が工程を選んだ後は、止まらずに続くこと', function () {
            withTour('pltcm', false, function (c) {
                const go = function (name) {
                    const i = c.e.state.stepIndex;
                    for (let n = 0; n < 600 && c.e.state.stepIndex === i; n++) c.e.update(0.1);
                    assert(c.e.state.isPlaying && c.e.state.stepIndex !== i, name + '：工程の終わりで止まりました');
                };
                c.app.uiCtrl.goStep(c.e.state.stepIndex, false);
                go('工程を選んだ後');
                c.T.start('pltcm');
                for (let k = 0; k < c.at; k++) c.T.next();
                c.T.stop();
                go('見学を終えた後');
                assert(c.Z.stepStop.getType() === null, '止める指定が残っています');
            });
        });

        runCase('E-209', '想定外(V39 工程の終わり)', '不正な指定・未登録の種類・組替中でも、運転が止まらず、止める指定も壊れないこと', function () {
            withTour('pltcm', false, function (c) {
                const S = c.Z.stepStop;
                [NaN, 5, '', null, undefined, {}, [], '__proto__', 'no_such_step'].forEach(function (v) {
                    S.set(v, 'x');
                    assert(S.check(c.e.state) === false && c.e.state.isPlaying, '不正な指定で止まりました：' + String(v));
                });
                const type = c.type();
                S.set(type);
                assert(S.check({ mode: 'roll_change', steps: c.e.state.steps, stepIndex: c.e.state.stepIndex, isPlaying: true }) === false, '組替中に止めました');
                assert(S.check({ mode: 'rolling', steps: [], stepIndex: 3 }) === false, '工程が無いのに止めました');
                S.set(null);
            });
        });

        runCase('E-210', '想定外(V39 工程の終わり)', '10倍速・大きな時間・「もう一度見る」の連打・終わりでの開き直しでも、終わりで止まり、知らせが合うこと', function () {
            withTour('hsm', false, function (c) {
                c.e.setSpeedMultiplier(10);
                for (let n = 0; n < 2000 && c.e.state.isPlaying; n++) c.e.update(99);
                c.app.uiCtrl.updateUI();
                assert(c.type() === c.stop.step && !c.row().hidden, '10倍速で行き過ぎました');
                const p = c.T.getPlace();
                assert(c.T.resume(p, true) && !c.row().hidden && !c.e.state.isPlaying, '開き直した後に、知らせが出ません');
                for (let n = 0; n < 5; n++) c.row().querySelector('button').click();
                assert(c.e.state.isPlaying && c.type() === c.stop.step, '連打で壊れました');
                c.e.setSpeedMultiplier(1);
            });
        });

        runCase('E-211', '想定外(V39 工程の終わり)', '終わりで止まったまま、見学を終える・ラインを替える・「最初から」を押しても、知らせと止める指定が残らず、運転できること', function () {
            const idle = function (c, name) {
                assert(c.Z.stepStop.getType() === null && !c.T.isEnded(), name + '：止める指定か、止めた印が残っています');
            };
            withTour('cgl', false, function (c) {
                c.run();
                assert(c.T.isEnded(), '止まっていません');
                c.T.stop();
                idle(c, '見学を終えた後');
                c.e.setPlaying(true);
                c.e.update(0.1);
                assert(c.e.state.isPlaying, '見学を終えた後に再生できません');
            });
            withTour('cgl', false, function (c) {
                c.run();
                c.win.document.getElementById('btn-reset').click();
                idle(c, '「最初から」の後');
                assert(c.row().hidden, '「最初から」の後に、知らせが残っています');
            });
            withTour('cgl', false, function (c) {
                c.run();
                c.app.switchLine('zrm');
                const z = c.app.simEngine;
                z.reset();
                z.setPlaying(true);
                const i = z.state.stepIndex;
                for (let n = 0; n < 3000 && z.state.stepIndex === i; n++) z.update(0.1);
                assert(z.state.isPlaying && z.state.stepIndex !== i, '別のラインが、前の見学の指定で止まりました');
            });
        });

        runCase('E-212', '想定外(V39 工程の終わり)', '説明中と、終わりで止めた後にロール組替を始めても、組替が最後まで進むこと', function () {
            ['説明中', '止めた後'].forEach(function (when, k) {
                withTour('pltcm', false, function (c) {
                    if (k) c.run();
                    const count = c.e.state.rollChangeCompletedCount;
                    c.win.document.getElementById('btn-roll-change').click();
                    assert(c.e.state.mode === 'roll_change', when + '：組替が始まりません');
                    c.e.setPlaying(true);
                    for (let n = 0; n < 6000 && c.e.state.mode === 'roll_change'; n++) c.e.update(0.1);
                    assert(c.e.state.mode === 'rolling' && c.e.state.rollChangeCompletedCount === count + 1, when + '：組替が終わりません');
                });
            });
        });

        runCase('E-213', '想定外(V39 工程の終わり)', '保存された見学の記録の ended が文字・数・欠けでも、止めた扱いにせず、見学を開き直せること', function () {
            withTour('pltcm', false, function (c) {
                const p = c.T.getPlace();
                ['true', 1, {}, [], null, undefined, NaN].forEach(function (v) {
                    assert(c.T.resume(Object.assign({}, p, { ended: v }), true) && !c.T.isEnded() && c.row().hidden, '不正な記録で、止めた扱いになりました：' + String(v));
                });
            });
        });
    };
})(window);
