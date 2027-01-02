/**
 * V40 追加テスト：ページが読み直される直前の操作（F5・Ctrl＋R・キー操作なし）と、最後の操作からの秒数の記録
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV40Tests = function (runCase, assert, getApp) {
        /** 試験用の時計と、操作を送る相手を渡す。保存した物は元へ戻す */
        const withWatch = function (fn) {
            const a = getApp();
            const Z = a.win.ZRM;
            const ss = a.win.sessionStorage;
            const ls = a.win.localStorage;
            const R = Z.reloadTrace;
            const oldS = ss.getItem(R.KEY);
            const oldL = ls.getItem(Z.stopLog.KEY);
            const back = function (st, k, v) { if (v === null) st.removeItem(k); else st.setItem(k, v); };
            try {
                let t = 1e6;
                const box = a.win.document.createElement('div');
                const w = R.createWatch(box, function () { return t; });
                fn({
                    R: R, L: Z.stopLog, ss: ss, w: w, win: a.win,
                    key: function (o) { box.dispatchEvent(new a.win.KeyboardEvent('keydown', o)); },
                    fire: function (n) { box.dispatchEvent(new a.win.Event(n)); },
                    pass: function (ms) { t += ms; }
                });
            } finally { back(ss, R.KEY, oldS); back(ls, Z.stopLog.KEY, oldL); }
        };

        runCase('N-310', '正常系(V40 直前の操作)', 'F5・Ctrl＋F5・Ctrl＋R・Ctrl＋Shift＋R・かな入力中のCtrl＋Rを見分け、秒数が合うこと', function () {
            [[{ key: 'F5' }, 'f5'], [{ key: 'F5', ctrlKey: true }, 'f5'], [{ key: 'r', code: 'KeyR', ctrlKey: true }, 'ctrl_r'], [{ key: 'R', code: 'KeyR', ctrlKey: true, shiftKey: true }, 'ctrl_r'], [{ key: 'Process', code: 'KeyR', ctrlKey: true }, 'ctrl_r']].forEach(function (q) {
                withWatch(function (c) {
                    c.key(q[0]);
                    c.pass(200);
                    const g = c.w.get();
                    assert(g.by === q[1] && g.idle === 0.2, JSON.stringify(q[0]) + ' が ' + JSON.stringify(g) + ' になりました');
                });
            });
            withWatch(function (c) {
                assert(c.w.get().by === 'none' && c.w.get().idle === null, '操作の前の値が違います');
                ['pointerdown', 'wheel', 'touchstart'].forEach(function (n) {
                    c.fire(n);
                    c.pass(4300);
                    assert(c.w.get().by === 'none' && c.w.get().idle === 4.3, n + ' からの秒数が違います');
                });
            });
        });

        runCase('N-311', '正常系(V40 直前の操作)', '閉じる時に残した物が、次に開いた時に1回だけ読め、停止の記録の文に出ること', function () {
            withWatch(function (c) {
                c.key({ key: 'F5' });
                c.pass(100);
                assert(c.w.save(), '残せません');
                const t = c.R.take();
                assert(t.by === 'f5' && t.idle === 0.1 && c.ss.getItem(c.R.KEY) === null && c.R.take().by === null, '1回だけ読む扱いになっていません');
                [['f5', 0.1, 'F5キー（最後の操作から 0.1秒）'], ['ctrl_r', 0, 'Ctrl＋R（最後の操作から 0.0秒）'], ['none', 12.5, 'キー操作なし（最後の操作から 12.5秒）'], ['none', null, 'キー操作なし（開いてから操作なし）']].forEach(function (q) {
                    c.L.clear();
                    c.L.add({ kind: 'reopen', how: 'reload', by: q[0], idle: q[1], line: 'hsm', step: 5 });
                    const s = c.L.textOf(c.L.load()[0]);
                    assert(s.indexOf('直前の操作：' + q[2]) >= 0, '文が違います：' + s);
                });
            });
        });

        runCase('E-214', '想定外(V40 直前の操作)', 'ほかのキーや文字を押しても、その中身が残らず、キー操作なしになること', function () {
            withWatch(function (c) {
                ['r', 'R', 'a', '秘', 'F4', 'F6', 'Enter', 'Process'].forEach(function (k) { c.key({ key: k }); });
                c.key({ key: 'r', code: 'KeyR', ctrlKey: true, altKey: true });
                c.key({ key: 'f', code: 'KeyF', ctrlKey: true });
                c.w.save();
                const s = c.ss.getItem(c.R.KEY);
                const v = JSON.parse(s);
                assert(Object.keys(v).sort().join() === 'by,idle' && v.by === 'none' && v.idle === 0, '余分な物が残っています：' + s);
            });
        });

        runCase('E-215', '想定外(V40 直前の操作)', 'F5を押しても読み直されず時間がたった時や、時計が戻った時に、F5のせいにしないこと', function () {
            withWatch(function (c) {
                c.key({ key: 'F5' });
                c.pass(3001);
                assert(c.w.get().by === 'none', '古いF5を、きっかけとみなしました');
                c.key({ key: 'F5' });
                c.pass(-60000);
                const g = c.w.get();
                assert(g.by === 'none' && g.idle === 0, '時計が戻ると値が壊れます：' + JSON.stringify(g));
            });
        });

        runCase('E-216', '想定外(V40 直前の操作)', 'タブに残した値が壊れている・不正・長すぎる時も、例外を出さず、値なしとして扱い、消すこと', function () {
            withWatch(function (c) {
                ['', '{', 'null', '5', '[]', '{"by":"__proto__","idle":1}', '{"by":5}', '{"by":"<img>"}', '{"by":"f5"' + ' '.repeat(300) + '}'].forEach(function (s) {
                    c.ss.setItem(c.R.KEY, s);
                    const t = c.R.take();
                    assert(t.by === null && t.idle === null && c.ss.getItem(c.R.KEY) === null, '不正な値を受け付けました：' + s.slice(0, 40));
                });
                ['-1', '"x"', '1e99', 'null'].forEach(function (n) {
                    c.ss.setItem(c.R.KEY, '{"by":"none","idle":' + n + '}');
                    const t = c.R.take();
                    assert(t.by === 'none' && t.idle === null, '不正な秒数を受け付けました：' + n);
                });
            });
        });

        runCase('E-217', '想定外(V40 直前の操作)', '停止の記録の by・idle が不正でも、文が壊れず、前の版の記録もそのまま読めること', function () {
            withWatch(function (c) {
                [['constructor', 1], ['<b>', 1], [5, 1], [{}, 1], [undefined, undefined]].forEach(function (q) {
                    c.L.clear();
                    c.L.add({ kind: 'reopen', how: 'reload', by: q[0], idle: q[1] });
                    const s = c.L.textOf(c.L.load()[0]);
                    assert(s.indexOf('直前の操作') < 0 && s.indexOf('undefined') < 0, '不正な種類を受け付けました：' + s);
                });
                [NaN, -1, 'x', Infinity, 1e9].forEach(function (n) {
                    c.L.clear();
                    c.L.add({ kind: 'reopen', by: 'f5', idle: n });
                    assert(c.L.load()[0].idle === null, '不正な秒数を受け付けました：' + String(n));
                });
            });
        });

        runCase('E-218', '想定外(V40 直前の操作)', '操作を大量に続けても、残す物が増えず、30件の記録が入りきること', function () {
            withWatch(function (c) {
                for (let i = 0; i < 5000; i++) { c.fire('wheel'); c.key({ key: 'F5', repeat: true }); }
                c.w.save();
                assert(c.ss.getItem(c.R.KEY).length < 60, '残す物が増えています');
                c.L.clear();
                for (let i = 0; i < 40; i++) c.L.add({ kind: 'reopen', how: 'back_forward', tour: true, by: 'ctrl_r', idle: 999999.9, line: 'pltcm', step: 9, away: 123456.789 });
                assert(c.L.load().length === 30, '30件が入りきりません：' + c.L.load().length);
            });
        });
    };
})(window);
