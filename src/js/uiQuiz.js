/**
 * V36 確認問題の画面。ラインごとに5問を1問ずつ出し、間違えた所は3Dの見学の場所へ戻って見直せる
 * 結果は画面を閉じても残るが、保存も送信もしない（読み直すと消える）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /**
     * @param {HTMLDialogElement} dialog
     * @param {Object} opt { openDialog(dialog), onVisit(line, index)（見学の場所を開く） }
     */
    function createQuiz(dialog, opt) {
        const Z = global.ZRM;
        const make = Z.uiKit.make;
        const LINES = Object.keys(Z.QUIZ);
        const body = dialog ? dialog.querySelector('.learn-body') : null;
        const tabs = dialog ? dialog.querySelector('.theory-tabs') : null;
        const button = function (cls, text, fn) { const b = make('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
        const has = function (id) { return typeof id === 'string' && LINES.indexOf(id) !== -1; };
        const saved = {};            // ライン → { at: 何問目か（問題数と同じなら結果）, order: 問題ごとの選択肢の並び, picks: 選んだ選択肢（元の番号） }
        let line = LINES[0];

        function shuffled(n) {
            const a = [];
            for (let i = 0; i < n; i++) a.push(i);
            for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
            return a;
        }
        function reset(id) { saved[id] = { at: 0, order: Z.QUIZ[id].map(function (q) { return shuffled(q.options.length); }), picks: [] }; }
        const stateOf = function (id) { if (!saved[id]) reset(id); return saved[id]; };
        const score = function (id) { return stateOf(id).picks.filter(function (p) { return p === 0; }).length; };
        const visitButton = function (q, text) { return button('btn-secondary', text, function () { dialog.close(); opt.onVisit(line, q.stop); }); };

        function buildQuestion(list, st) {
            const q = list[st.at];
            const box = make('div', 'quiz');
            box.appendChild(make('p', 'quiz-count', '問 ' + (st.at + 1) + ' / ' + list.length));
            box.appendChild(make('h3', '', q.ask));
            const pick = st.picks[st.at];
            const done = Number.isInteger(pick);
            const group = make('div', 'quiz-options');
            st.order[st.at].forEach(function (n, i) {
                const b = button('quiz-option', '', function () {
                    if (Number.isInteger(st.picks[st.at])) return;
                    st.picks[st.at] = n;
                    build(true);
                });
                b.appendChild(make('b', '', done && n === 0 ? '○' : done && n === pick ? '×' : 'ABC'.charAt(i)));
                b.appendChild(make('span', '', q.options[n]));
                b.dataset.option = String(n);
                b.disabled = done;
                if (done && n === 0) b.classList.add('is-right');
                else if (done && n === pick) b.classList.add('is-wrong');
                group.appendChild(b);
            });
            box.appendChild(group);
            if (!done) return box;
            const say = make('div', 'quiz-why');
            say.setAttribute('role', 'status');
            say.appendChild(make('b', '', pick === 0 ? '正解です' : '違います。正しい答えは「' + q.options[0] + '」です'));
            say.appendChild(make('p', '', q.why));
            box.appendChild(say);
            const nav = make('div', 'quiz-nav');
            nav.appendChild(visitButton(q, '3Dで見直す'));
            nav.appendChild(button('btn-primary', st.at + 1 < list.length ? '次の問題へ' : '結果を見る', function () { st.at += 1; build(true); }));
            box.appendChild(nav);
            return box;
        }
        function buildResult(list, st) {
            const box = make('div', 'quiz');
            const n = score(line);
            box.appendChild(make('p', 'quiz-score', list.length + '問中 ' + n + '問 正解'));
            box.appendChild(make('p', '', n === list.length ? '全部正解です。次のラインにも進んでみましょう。' : '× の問題は、「3Dで見直す」でその場所へ戻れます。'));
            const ol = make('ol', 'quiz-list');
            list.forEach(function (q, i) {
                const li = make('li', '');
                const ok = st.picks[i] === 0;
                li.appendChild(make('b', ok ? 'is-right' : 'is-wrong', ok ? '○' : '×'));
                const t = make('div', '');
                t.appendChild(make('span', '', q.ask));
                t.appendChild(make('p', '', '答え：' + q.options[0]));
                li.appendChild(t);
                if (!ok) li.appendChild(visitButton(q, '3Dで見直す'));
                ol.appendChild(li);
            });
            box.appendChild(ol);
            const nav = make('div', 'quiz-nav');
            nav.appendChild(button('btn-secondary', 'もう一度', function () { reset(line); build(true); }));
            const next = LINES[LINES.indexOf(line) + 1];
            if (next) nav.appendChild(button('btn-primary', '次のラインの問題へ（' + Z.UI_PROFILES[next].shortName + '）', function () { line = next; build(true); }));
            box.appendChild(nav);
            return box;
        }
        /** 書き直す。refocus: 押したボタンが消えるため、キーボードでも続けられるように次のボタンへ移す */
        function build(refocus) {
            if (!body) return;
            Array.from(tabs.children).forEach(function (b) { const on = b.dataset.quiz === line; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
            const list = Z.QUIZ[line];
            const st = stateOf(line);
            body.textContent = '';
            body.appendChild(st.at < list.length ? buildQuestion(list, st) : buildResult(list, st));
            body.scrollTop = 0;
            const to = refocus && dialog.open ? body.querySelector('.quiz-nav .btn-primary') || body.querySelector('.quiz-option:not(:disabled)') || body.querySelector('.quiz-nav button') : null;
            if (to) to.focus({ preventScroll: true });
        }
        if (tabs) {
            LINES.forEach(function (id) {
                const b = button('tab-btn', Z.UI_PROFILES[id].shortName, function () { line = id; build(false); });
                b.dataset.quiz = id;
                b.setAttribute('role', 'tab');
                tabs.appendChild(b);
            });
        }
        return {
            /** 開く。id が知らないラインなら、前に見ていたラインの続きを出す */
            open: function (id) {
                if (has(id)) line = id;
                build(false);
                return opt.openDialog(dialog);
            },
            /** 今の様子。{ line, at, score, total } */
            getState: function () { return { line: line, at: stateOf(line).at, score: score(line), total: Z.QUIZ[line].length }; },
            reset: function () { LINES.forEach(function (id) { delete saved[id]; }); }
        };
    }

    global.ZRM.createQuiz = createQuiz;
})(window);
