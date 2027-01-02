/**
 * V20 見学と学習の進行役。決めた順に、視点と工程を合わせながら札で説明する
 *  visit  … 見学（TOURS）。1つのライン、または主要設備の通し（COURSE）。概要だけを短く
 *  study  … 学習（LESSONS）。1つのライン。機器の用途・注意点・理論式・制御まで
 *  elec   … 電気学習コース（ELEC_LESSONS）。1つのライン。札の作りは学習と同じ
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const READ_BASE = 9;             // 自動で進む時の、1か所の最短の秒数
    const READ_RATE = 7;             // 1秒に読む文字数の目安（3D画面も見るため、遅めに取る）

    /**
     * @param {HTMLElement} root 案内の札を出す場所
     * @param {Object} opt { getLine(), goLine(id, then), goView(key), goStep(type), play(), follow: { start(s)→1巡の秒数, stop(), go() }（動作箇所を追う視点）, getEquipment(id), onPick(id), onTerm(g), onMap(), onStart(), onTheory(id), onControl(id), isBusy(), isMoving(), getFloor()（札の下端の限り。画面上のpx）, onMove(place)（場所が変わった。最後まで見終えたら null） }
     */
    function createTour(root, opt) {
        const Z = global.ZRM;
        const make = Z.uiKit.make;
        const own = function (o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); };
        let mode = null;
        let route = [];              // [{ line, s: 説明する場所, say: ラインの始めの一言 }]
        let whole = false;           // 通し見学
        let kind = null;             // 'visit'（1つのライン）・'course'（通し見学）・'study'（学習）・'elec'（電気学習）
        let line = null;             // 今いる（移動中なら、これから行く）ライン
        let index = -1;
        let hold = null;             // 説明している工程の種類。終わったら、その姿勢で止める
        let ended = null;            // 終わって止めた工程の種類。「もう一度見る」で使う
        let endRow = null;
        let auto = false;            // 自動で進む
        let chase = true;            // 動作箇所を追う視点を使う
        let around = 0;              // 今の場所の見どころを、ひととおり見せるのにかかる秒数
        let now = { id: null, held: false };     // 今見せている機器と、利用者が視点を動かして止めたか
        let marks = {};              // 機器ID → 札の中の、その機器の表示
        let notes = true;            // 講師モードの話すポイントを開いておくか
        let chaseBox = null;
        let chaseText = null;
        let shownAt = 0;
        let last = 0;
        let spent = 0;               // 今の場所を見せている秒数（画面を開いている間は数えない）

        const button = function (cls, text, fn) { const b = make('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
        const isOn = function () { return index >= 0; };
        const nameOf = function (id) { return Z.UI_PROFILES[id].shortName; };

        /** 説明中の工程を決める。終わったら、頭へは戻さずに止める */
        function setHold(type) {
            hold = type || null;
            ended = null;
            Z.stepStop.set(hold, function () { ended = hold; hold = null; showEnd(); });
            showEnd();
        }
        function showEnd() { if (endRow) endRow.hidden = !ended; }
        function again() {
            const s = ended;
            if (!isOn() || !s || !opt.goStep(s)) return;
            setHold(s);
            follow();
        }
        function stop() {
            setHold(null);
            index = -1;
            shownAt += 1;                                         // ラインの移動を待っている間なら、着いても何もしない
            mode = line = kind = null;
            route = [];
            whole = false;
            opt.follow.stop();
            if (!root) return;
            root.hidden = true;
            root.textContent = '';
        }
        function show(i) {
            if (!Number.isInteger(i) || i < 0 || i >= route.length || opt.isMoving()) return false;
            index = i;
            const halted = Boolean(ended);                        // 前の場所の工程を、終わりで止めてある
            setHold(null);
            spent = 0;
            last = 0;
            shownAt += 1;
            const at = shownAt;
            const stop1 = route[i];
            opt.onMove(getPlace());
            line = stop1.line;                                    // ライン切替の通知より先に決め、自分の移動では終わらないようにする
            const arrive = function () {
                if (at !== shownAt || !isOn()) return;            // 移動を待つ間に、ほかの場所へ進んだか終わった
                if (stop1.s.step && opt.goStep(stop1.s.step)) setHold(stop1.s.step);
                else if (halted) opt.play();
                opt.goView(stop1.s.view);
                spent = 0;
                render(stop1);                                    // 機器の一覧がそろってから出す
                follow();
            };
            if (opt.getLine() === line) arrive(); else { render(stop1); opt.goLine(line, arrive); }
            return true;
        }
        /** 動作箇所を追う視点を、今の場所のカット割りで始める */
        function follow() {
            around = 0;
            if (chase && isOn()) around = opt.follow.start(route[index].s) || 0;
            mark(now.id, now.held);
        }
        /** 今どこを見せているかを、札に表す */
        function mark(id, held) {
            now = { id: id || null, held: Boolean(held) };
            Object.keys(marks).forEach(function (k) { marks[k].classList.toggle('is-now', chase && !now.held && k === now.id); });
            if (chaseBox) chaseBox.checked = chase && !now.held;
            if (!chaseText) return;
            const eq = now.id && now.id !== 'weld' ? opt.getEquipment(now.id) : null;
            chaseText.textContent = !chase ? '視点は止めたままです' : now.held ? '視点を手で動かしました' : now.id === 'weld' ? '今：溶接点' : eq ? '今：' + Z.nameLang.shortOf(eq) : '今：場所の全体';
        }
        function setChase(flag) {
            chase = Boolean(flag);
            if (chase && now.held && opt.follow.go()) mark(now.id, false);
            else if (chase) follow();
            else { opt.follow.stop(); mark(null, false); }
            opt.onMove(getPlace());
        }
        /** 回る場所の一覧。知らない種類やラインは null */
        function routeOf(k, id) {
            if (k === 'course') {
                const list = [];
                Z.COURSE.forEach(function (c) { c.stops.forEach(function (n, i) { list.push({ line: c.line, s: Z.TOURS[c.line][n], say: i ? '' : c.say }); }); });
                return list;
            }
            const all = k === 'visit' ? Z.TOURS : k === 'study' ? Z.LESSONS : k === 'elec' ? Z.ELEC_LESSONS : null;
            return all && own(all, id) ? all[id].map(function (s) { return { line: id, s: s, say: '' }; }) : null;
        }
        /** 用意だけして、まだ動かさない */
        function prepare(k, id) {
            const list = routeOf(k, id);
            if (!list) return false;
            stop();
            kind = k;
            mode = k === 'study' || k === 'elec' ? 'study' : 'visit';
            route = list;
            whole = k === 'course';
            opt.onStart();
            return true;
        }
        const begin = function (k, id) { return prepare(k, id) && show(0); };
        /** 今の場所。ここから続きを始められる */
        const getPlace = function () { return isOn() ? { kind: kind, line: whole ? null : route[index].line, index: index, auto: auto, hold: Boolean(hold), ended: Boolean(ended), chase: chase } : null; };
        /** 保存した場所が実在するか確かめ、画面に出す名前を返す。無ければ null */
        function describe(p) {
            const list = p && typeof p === 'object' ? routeOf(p.kind, p.line) : null;
            if (!list || !Number.isInteger(p.index) || p.index < 0 || p.index >= list.length) return null;
            const at = list[p.index];
            return (p.kind === 'study' ? '学習 ' : p.kind === 'elec' ? '電気学習 ' : p.kind === 'course' ? '通し見学 ' : '見学 ') + nameOf(at.line) + '　' + (p.index + 1) + ' / ' + list.length + '　' + at.s.title.replace(/^\d+\.\s*/, '');
        }
        /**
         * 続きから始める。inPlace は、視点と工程がもう戻してある時（ページの読み直しの後）で、札だけを出す
         */
        function resume(p, inPlace) {
            if (!describe(p) || !prepare(p.kind, p.line)) return false;
            auto = p.auto === true;
            chase = p.chase !== false;
            if (!inPlace || opt.getLine() !== route[p.index].line) return show(p.index);
            index = p.index;
            line = route[index].line;
            setHold(p.hold === true && route[index].s.step ? route[index].s.step : null);
            spent = 0;
            last = 0;
            if (p.ended === true && !hold) ended = route[index].s.step || null;      // 終わりで止めた所を開き直した
            render(route[index]);
            follow();
            return true;
        }

        // ------------------------------------------------------------
        // 札
        // ------------------------------------------------------------
        function chips(title, list) {
            if (!list.length) return null;
            const box = make('div', 'tour-chips');
            if (title) box.appendChild(make('span', '', title));
            list.forEach(function (c) {
                const b = button('chip', c[0], c[1]);
                if (c[2]) marks[c[2]] = b;
                box.appendChild(b);
            });
            return box;
        }
        function render(at) {
            if (!root) return;
            const s = at.s;
            const total = route.length;
            marks = {};
            root.textContent = '';
            root.scrollTop = 0;
            root.classList.toggle('is-study', mode === 'study');
            const add = function (el) { if (el) root.appendChild(el); };
            const head = make('div', 'tour-head');
            head.appendChild(make('span', 'tour-count', (kind === 'elec' ? '電気学習' : mode === 'study' ? '学習' : whole ? '通し見学' : '見学') + '　' + (index + 1) + ' / ' + total));
            if (whole) head.appendChild(make('span', 'tour-line', nameOf(at.line)));
            head.appendChild(button('btn-ghost-sm', '終わる', stop));
            add(head);
            endRow = make('div', 'tour-say tour-end');
            endRow.setAttribute('role', 'status');
            endRow.appendChild(make('span', '', 'この工程はここまでです。「再生」で続きへ進みます。'));
            endRow.appendChild(button('chip', 'もう一度見る', again));
            add(endRow);
            showEnd();
            if (at.say) add(make('p', 'tour-say', at.say));
            add(make('h2', '', s.title));
            add(aimBox(at));
            add(make('p', '', s.text));
            add(teachBox(at));
            add(changeRow(at));
            add(figureButton(at));
            add(whatIf(at));
            add(followRow());
            const map = opt.getLine() === at.line ? opt.getEquipment : function () { return null; };
            const items = s.eq.map(map).filter(Boolean);
            if (mode === 'study') renderStudy(s, items, add);
            else add(chips('見どころ', items.map(function (eq) { return [Z.nameLang.shortOf(eq), function () { opt.onPick(eq.id); }, eq.id]; })));
            add(chips('用語', Z.findTerms(s.title + '。' + s.text, 5).map(function (g) { return [Z.nameLang.termOf(g), function () { opt.onTerm(g); }]; })));
            if (index === total - 1 && kind !== 'elec') add(button('btn-secondary tour-figure', whole ? '確認問題で振り返る' : '確認問題で振り返る（' + nameOf(at.line) + '）', function () { opt.onQuiz(whole ? route[0].line : at.line); }));
            add(navigation(total));
            root.hidden = false;
            fit();
        }
        /** 見学の場所の「入る前 → 出た後」。無い場所と、学習の時は null */
        function changeOf(at) {
            const list = mode === 'visit' && own(Z.MATERIAL_CHANGES, at.line) ? Z.MATERIAL_CHANGES[at.line] : null;
            return list && list[Z.TOURS[at.line].indexOf(at.s)] || null;
        }
        /** 材料が、ここを通る前と後でどう変わるかの絵 */
        function changeRow(at) {
            const c = changeOf(at);
            if (!c) return null;
            const box = make('div', 'tour-change');
            [['前', c.from], ['後', c.to]].forEach(function (q, i) {
                if (i) box.appendChild(make('b', 'tour-change-arrow', '→')).setAttribute('aria-hidden', 'true');
                const f = make('figure', '');
                const pic = Z.materialArt.small(q[1].art);
                if (pic) f.appendChild(pic);
                const cap = make('figcaption', '');
                cap.appendChild(make('b', '', q[0]));
                cap.appendChild(make('span', '', q[1].text));
                f.appendChild(cap);
                box.appendChild(f);
            });
            return box;
        }
        /** 今の場所のねらい。文字列か、ラインの紹介では3つの配列。無ければ null */
        function aimOf(at) {
            if (!Z.AIMS) return null;
            if (kind === 'elec') return (Z.AIMS.elec || [])[index] || null;
            const all = Z.AIMS[mode];
            const list = all && own(all, at.line) ? all[at.line] : null;
            return list && list[(mode === 'study' ? Z.LESSONS : Z.TOURS)[at.line].indexOf(at.s)] || null;
        }
        function aimBox(at) {
            const a = aimOf(at);
            const many = Array.isArray(a);
            if (!many && typeof a !== 'string') return null;
            const box = make('div', 'tour-aim');
            box.appendChild(make('b', '', many ? 'このラインでわかること' : 'ねらい'));
            if (!many) { box.appendChild(make('span', '', a)); return box; }
            const ul = make('ul');
            a.forEach(function (t) { ul.appendChild(make('li', '', t)); });
            box.appendChild(ul);
            return box;
        }
        /** 講師モードの、話すポイントと問いかけ。答えは閉じておく */
        function teachBox(at) {
            const list = mode === 'visit' && opt.isTeacher() && own(Z.TEACH, at.line) ? Z.TEACH[at.line] : null;
            const t = list && list[Z.TOURS[at.line].indexOf(at.s)];
            if (!t || !Array.isArray(t.points)) return null;
            const box = make('details', 'tour-teach');
            box.open = notes;
            box.addEventListener('toggle', function () { if (box.isConnected) notes = box.open; });
            box.appendChild(make('summary', '', '講師メモ'));
            const w = make('div', '');
            w.appendChild(make('h3', '', '話すポイント'));
            const ul = make('ul');
            t.points.forEach(function (p) { ul.appendChild(make('li', '', p)); });
            w.appendChild(ul);
            w.appendChild(make('h3', '', '問いかけ'));
            w.appendChild(make('p', '', t.ask));
            const d = make('details', '');
            d.appendChild(make('summary', '', '答えの例'));
            d.appendChild(make('p', '', t.answer));
            w.appendChild(d);
            box.appendChild(w);
            return box;
        }
        /** 中の様子が見える断面図を開くボタン。図の無い場所と、学習の時は null */
        function figureButton(at) {
            const f = mode === 'visit' ? opt.figureFor(at.line, Z.TOURS[at.line].indexOf(at.s)) : null;
            return f ? button('btn-secondary tour-figure', '断面図で中を見る（' + f.name + '）', function () { opt.onFigure(f.id); }) : null;
        }
        /** 「もし無かったら？」。先に考えてもらうため、答えは閉じておく */
        function whatIf(at) {
            const list = mode === 'visit' && own(Z.WHAT_IF, at.line) ? Z.WHAT_IF[at.line] : null;
            const text = list ? list[Z.TOURS[at.line].indexOf(at.s)] : null;
            if (typeof text !== 'string' || !text) return null;
            const box = make('details', 'tour-if');
            box.appendChild(make('summary', '', '考えてみよう：もし無かったら？'));
            box.appendChild(make('p', '', text));
            return box;
        }
        /** 動きを追うかの切替と、今見せている所 */
        function followRow() {
            const row = make('div', 'tour-follow');
            const w = make('label', 'tour-chase');
            w.title = '動いている機器や溶接点へ、視点が自動で寄って付いていきます。自分で視点を動かすと止まります';
            chaseBox = make('input');
            chaseBox.type = 'checkbox';
            chaseBox.checked = chase && !now.held;
            chaseBox.addEventListener('change', function () { setChase(chaseBox.checked); });
            w.appendChild(chaseBox);
            w.appendChild(make('span', '', '動きを追う'));
            row.appendChild(w);
            chaseText = make('span', '');
            row.appendChild(chaseText);
            return row;
        }
        /** 下の説明や溶接点の表示に重ならない高さへ収める（それらの高さは、文の長さで変わる） */
        function fit() {
            const floor = opt.getFloor();
            if (!root || !isFinite(floor)) return;
            // 画面の幅が狭い時は、札で3D画面がすべて隠れないように、高さを4割までにする
            const room = global.innerWidth <= 900 ? Math.min(floor - root.getBoundingClientRect().top - 8, global.innerHeight * 0.4) : floor - root.getBoundingClientRect().top - 8;
            const h = Math.max(200, Math.floor(room)) + 'px';
            if (root.style.maxHeight !== h) root.style.maxHeight = h;
        }
        function renderStudy(s, items, add) {
            if (items.length) {
                add(make('h3', '', '機器の用途'));
                items.forEach(function (eq, i) {
                    const d = make('details', 'study-eq');
                    marks[eq.id] = d;
                    d.open = i === 0;
                    d.appendChild(make('summary', '', Z.nameLang.nameOf(eq)));
                    d.appendChild(make('p', '', eq.description));
                    d.appendChild(button('chip', '3Dで見る', function () { opt.onPick(eq.id); }));
                    add(d);
                });
            }
            const care = make('div', 'detail-safety');
            care.appendChild(make('div', 'detail-safety-title', '動作の注意点'));
            const ul = make('ul');
            s.care.forEach(function (t) { ul.appendChild(make('li', '', t)); });
            care.appendChild(ul);
            add(care);
            if (s.fx.length || s.theory) {
                add(make('h3', '', '理論式'));
                s.fx.forEach(function (f) {
                    const box = make('div', 'theory-scroll theory-fx');
                    f[0].split('　　').forEach(function (part) { box.appendChild(Z.uiTheory.renderFormula(part)); });
                    add(box);
                    add(make('p', 'theory-note', f[1]));
                });
                const page = Z.theory.PAGES.find(function (p) { return p.id === s.theory; });
                if (page) add(button('btn-secondary study-link', '値を変えて確かめる（' + page.title + '）', function () { opt.onTheory(page.id); }));
            }
            if (s.system) add(button('btn-secondary study-link', 'システム構成図で位置を見る（LEVEL 3〜0）', opt.onSystem));
            const ctl = s.control.map(function (id) { return Z.control.PAGES.find(function (p) { return p.id === id; }); }).filter(Boolean);
            if (ctl.length) {
                add(make('h3', '', '関係する制御'));
                add(chips('', ctl.map(function (p) { return [p.title + 'の制御', function () { opt.onControl(p.id); }]; })));
            }
        }
        function navigation(total) {
            const nav = make('div', 'tour-nav');
            const back = button('btn-secondary', '前へ', function () { show(index - 1); });
            back.disabled = index === 0;
            nav.appendChild(back);
            if (mode === 'visit' && !opt.isTeacher()) {               // 講師モードでは、話の長さに合わせて講師が送る
                const w = make('label', 'tour-auto');
                const c = make('input');
                c.type = 'checkbox';
                c.checked = auto;
                c.addEventListener('change', function () { auto = c.checked; spent = 0; opt.onMove(getPlace()); });
                w.appendChild(c);
                w.appendChild(make('span', '', '自動で進む'));
                nav.appendChild(w);
            }
            const id = route[index].line;
            const next = whole ? null : Z.TOUR_NEXT[id];
            if (index < total - 1) {
                const n = route[index + 1].line;
                nav.appendChild(button('btn-primary', n === id ? '次へ' : '次へ（' + nameOf(n) + '）', function () { show(index + 1); }));
            } else if (next) nav.appendChild(button('btn-primary', '次のラインへ（' + nameOf(next) + '）', function () { begin(kind, next); }));
            else nav.appendChild(button('btn-primary', '全体の流れへ戻る', function () { stop(); opt.onMove(null); opt.onMap(); }));
            return nav;
        }

        /** 毎秒10回ほど呼ばれる。clock は秒 */
        function tick(st, clock) {
            if (!isOn() || opt.getLine() !== line) return;
            fit();
            if (ended && st.isPlaying) { ended = null; showEnd(); }        // 利用者が「再生」で続きへ進めた
            const t = typeof clock === 'number' && isFinite(clock) ? clock : performance.now() / 1000;
            const dt = last ? Math.max(0, Math.min(1, t - last)) : 0;      // 画面が隠れていた間の分は、まとめて数えない
            last = t;
            if (!auto || mode !== 'visit' || opt.isTeacher() || opt.isBusy()) return;
            spent += dt;
            const s = route[index].s;
            // 見どころをひととおり見せ終えてから進む（読む時間の方が長ければ、そちらに合わせる）
            if (spent < (chase && !now.held ? around : 0)) return;
            const c = changeOf(route[index]);
            const words = s.text.length + route[index].say.length + (c ? c.from.text.length + c.to.text.length : 0) + String(aimOf(route[index]) || '').length;
            if (index < route.length - 1 && spent > READ_BASE + words / READ_RATE) show(index + 1);
        }
        return {
            /** 見学（1つのライン） */
            start: function (id) { return begin('visit', id); },
            /** 学習（1つのライン） */
            startStudy: function (id) { return begin('study', id); },
            /** 電気学習コース（1つのライン） */
            startElec: function (id) { return begin('elec', id); },
            /** 見学（主要設備の通し） */
            startCourse: function () { return begin('course', null); },
            resume: resume, describe: describe, getPlace: getPlace, stop: stop, isOn: isOn, isEnded: function () { return ended !== null; }, tick: tick,
            release: function () { setHold(null); },
            /** 視点がカットを替えた・利用者の操作で止まった */
            mark: mark, setChase: setChase,
            setAuto: function (v) { auto = v === true; spent = 0; if (isOn()) render(route[index]); },
            /** 名前の言語が替わった時に、今の札を書き直す */
            refresh: function () { if (isOn()) { render(route[index]); mark(now.id, now.held); } },
            next: function () { return isOn() && show(index + 1); },
            back: function () { return isOn() && show(index - 1); },
            getState: function () { return { line: line, index: index, mode: mode, total: route.length, ended: ended }; }
        };
    }

    global.ZRM.createTour = createTour;
})(window);
