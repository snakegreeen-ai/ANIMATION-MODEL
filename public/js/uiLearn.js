/**
 * V20 学ぶ（教育用の機能の入口）：見学モードと学習モード、全体の流れ、用語集、安全の基本、理論式、制御、説明のやさしさ
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const MAP_KEY = 'zrm.startMap';          // 'off' の時は、起動時に全体の流れを出さない
    const LEVEL_KEY = 'zrm.textLevel';
    const MODE_KEY = 'zrm.learnMode';
    const TEACHER_KEY = 'zrm.teacher';       // 'on' の時は、講師モード
    const PLACE_KEY = 'zrm.learnPlace';      // 見学・学習の最後の場所。ブラウザを閉じても残す
    const MODES = Object.freeze({ visit: 'easy', study: 'expert' });      // モードと、それに合わせる説明の文
    const LEVELS = Object.freeze(['easy', 'expert']);

    function read(key) { try { return global.localStorage.getItem(key); } catch (e) { return null; } }
    function write(key, v) { try { global.localStorage.setItem(key, v); } catch (e) { /* 保存できなくても表示は変わる */ } }

    /**
     * @param {Object} opt { sceneMgr, interactionMgr, getLine(): { id, state, list, map }, goView, goStepType, onTourStart(), onLevel(), select(id) }
     */
    function createLearnCenter(opt) {
        const Z = global.ZRM;
        const make = Z.uiKit.make;
        const setText = Z.uiKit.setText;
        const $ = function (id) { return document.getElementById(id); };
        const on = function (el, type, fn) { if (el) el.addEventListener(type, fn); };
        const button = function (cls, text, fn) { const b = make('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };

        const menu = Z.uiPreferences.createPopover($('btn-learn'), $('learn-popover'));
        const dialogs = { map: $('map-dialog'), glossary: $('glossary-dialog'), safety: $('safety-dialog'), units: $('units-dialog'), figures: $('figure-dialog'), quiz: $('quiz-dialog') };
        const theory = Z.uiTheory.create($('theory-dialog'), { getLine: opt.getLine });
        const LISTS = { zrm: Z.EQUIPMENT_LIST, pltcm: Z.PLTCM_EQUIPMENT_LIST, cgl: Z.CGL_EQUIPMENT_LIST, steel: Z.STEEL_EQUIPMENT_LIST, hsm: Z.HSM_EQUIPMENT_LIST };
        const control = Z.uiTheory.create($('control-dialog'), {
            getLine: opt.getLine, pages: Z.control.PAGES, name: 'control',
            nameOf: function (line, id) { const e = LISTS[line].find(function (q) { return q.id === id; }); return e ? Z.UI_PROFILES[line].shortName + '：' + (e.shortName || e.name) : ''; },
            onWhere: function (line, id) { goEquipment(line, id); }
        });

        const goEquipment = function (line, id) { if (opt.getLine().id === line) opt.select(id); else goLine(line, function () { opt.select(id); }); };
        const system = Z.createSystemMap($('system-dialog'), { getLine: function () { return opt.getLine().id; }, lists: LISTS, onPick: goEquipment });

        function openDialog(d) {
            if (!d || typeof d.showModal !== 'function') return false;
            if (!d.open) d.showModal();
            return true;
        }
        Object.keys(dialogs).forEach(function (k) { on(dialogs[k], 'click', function (e) { if (e.target === dialogs[k]) dialogs[k].close(); }); });

        const visitAt = function (line, index) { setMode('visit'); tour.resume({ kind: 'visit', line: line, index: index }, false); };
        const figures = Z.createFigures(dialogs.figures, { openDialog: openDialog, onVisit: visitAt });
        const quiz = Z.createQuiz(dialogs.quiz, { openDialog: openDialog, onVisit: visitAt });

        // ------------------------------------------------------------
        // 説明のやさしさ
        // ------------------------------------------------------------
        let level = LEVELS.indexOf(read(LEVEL_KEY)) === -1 ? 'easy' : read(LEVEL_KEY);
        const levelButtons = Array.from(document.querySelectorAll('[data-text-level]'));
        function markLevel() { levelButtons.forEach(function (b) { const a = b.dataset.textLevel === level; b.classList.toggle('is-active', a); b.setAttribute('aria-pressed', String(a)); }); }
        function setLevel(v) {
            if (typeof v !== 'string' || LEVELS.indexOf(v) === -1) return false;
            level = v;
            write(LEVEL_KEY, v);
            markLevel();
            opt.onLevel();
            return true;
        }
        levelButtons.forEach(function (b) { on(b, 'click', function () { setLevel(b.dataset.textLevel); }); });
        markLevel();

        // ------------------------------------------------------------
        // 見学モードと学習モード
        // ------------------------------------------------------------
        const modeButtons = Array.from(document.querySelectorAll('[data-learn-mode]'));
        const isMode = function (v) { return typeof v === 'string' && Object.prototype.hasOwnProperty.call(MODES, v); };
        const savedMode = function () { const v = read(MODE_KEY); return isMode(v) ? v : 'visit'; };
        let mode = savedMode();
        function markMode() {
            modeButtons.forEach(function (b) { const a = b.dataset.learnMode === mode; b.classList.toggle('is-active', a); b.setAttribute('aria-pressed', String(a)); });
            Array.from(document.querySelectorAll('[data-learn-for]')).forEach(function (el) { el.hidden = el.dataset.learnFor !== mode; });
        }
        /** 切り替えると、説明の文も合わせる（見学＝やさしい、学習＝専門）。文だけを後から変えてもよい */
        function setMode(v) {
            if (!isMode(v)) return false;
            if (v !== mode) { mode = v; write(MODE_KEY, v); setLevel(MODES[v]); }
            markMode();
            return true;
        }
        modeButtons.forEach(function (b) { on(b, 'click', function () { setMode(b.dataset.learnMode); }); });
        markMode();

        // ------------------------------------------------------------
        // 見学と学習の進行
        // ------------------------------------------------------------
        let teacher = read(TEACHER_KEY) === 'on';
        let pending = 0;
        function goLine(id, then) {
            const btn = document.querySelector('.btn-line[data-line="' + id + '"]');
            if (!btn) return;
            btn.click();                                  // 初回の組立の案内も、ラインのボタンと同じ流れで出す
            const ticket = ++pending;
            let tries = 0;
            const wait = function () {
                if (ticket !== pending) return;           // 待つ間に、別のラインが選ばれた
                if (opt.getLine().id === id) { then(); return; }
                if (++tries < 600) setTimeout(wait, 50);
            };
            wait();
        }
        const tour = Z.createTour($('tour-card'), {
            getLine: function () { return opt.getLine().id; },
            goLine: goLine, goView: opt.goView, goStep: opt.goStepType, play: opt.play, follow: opt.follow,
            getEquipment: function (id) { const m = opt.getLine().map; return Object.prototype.hasOwnProperty.call(m, id) ? m[id] : null; },
            onPick: opt.select, onTerm: function (g) { openGlossary(g.term); }, onMap: openMap, onStart: opt.onTourStart,
            onTheory: function (id) { theory.open(id); }, onControl: function (id) { control.open(id); }, onSystem: function () { system.open(); }, figureFor: figures.forStop, onFigure: figures.open, onQuiz: quiz.open, isTeacher: function () { return teacher; },
            getFloor: function () { const f = document.querySelector('.viewport-foot'); return f ? f.getBoundingClientRect().top : NaN; },
            onMove: function (p) {
                write(PLACE_KEY, p ? JSON.stringify(p) : '');
                if (Z.app && Z.app.saveRecord) Z.app.saveRecord();      // 次のラインの組立で止まっても、ここから始められるように
            },
            isMoving: function () { return document.body.classList.contains('is-building'); },
            isBusy: function () { return document.hidden || Boolean(document.querySelector('dialog[open]')); }
        });

        // ------------------------------------------------------------
        // 講師モード
        // ------------------------------------------------------------
        const teacherBox = $('toggle-teacher');
        function setTeacher(v) {
            teacher = v === true;
            write(TEACHER_KEY, teacher ? 'on' : 'off');
            document.body.classList.toggle('is-teacher', teacher);
            if (teacherBox) teacherBox.checked = teacher;
            tour.refresh();
        }
        on(teacherBox, 'change', function () { setTeacher(teacherBox.checked); });
        setTeacher(teacher);
        /** 講師モードの時だけ、キーやリモコンで見学・学習を送る。使わなかった時は false */
        function turn(d) {
            if (!teacher || !tour.isOn()) return false;
            if (d > 0) tour.next(); else tour.back();
            return true;
        }

        // ------------------------------------------------------------
        // 前回の続き
        // ------------------------------------------------------------
        /** 最後に見ていた場所。壊れた値や、今は無い場所なら null */
        function lastPlace() {
            const s = read(PLACE_KEY);
            if (typeof s !== 'string' || !s || s.length > 200) return null;
            try { const p = JSON.parse(s); return tour.describe(p) ? p : null; } catch (e) { return null; }
        }
        function continueLast() {
            const p = lastPlace();
            if (!p) return false;
            setMode(p.kind === 'study' || p.kind === 'elec' ? 'study' : 'visit');
            return tour.resume(p, false);
        }
        /** 「前回の続きから」のボタンに、場所の名前を入れる。続きが無い時と、案内の最中は出さない */
        function markContinue() {
            const p = tour.isOn() ? null : lastPlace();
            [['learn-continue', 'learn-continue-name'], ['map-continue', 'map-continue-name']].forEach(function (k) {
                const box = $(k[0]);
                if (!box) return;
                box.hidden = !p;
                setText($(k[1]), p ? tour.describe(p) : '');
            });
        }
        on($('btn-learn'), 'click', markContinue);
        /** ページの読み直しに備える記録。何もしていなければ null */
        function capture() {
            const page = control.isOpen() ? ['control', control] : theory.isOpen() ? ['theory', theory] : null;
            const p = tour.getPlace();
            return p || page ? { tour: p, page: page ? { dialog: page[0], id: page[1].getPage(), input: page[1].getInput() } : null } : null;
        }
        /** 読み直しの後に、札と、開いていた理論式・制御の画面を元へ戻す（視点と工程は、先に戻してある） */
        function restore(rec) {
            if (!rec) return false;
            const a = tour.resume(rec.tour, true);
            const b = Boolean(rec.page) && (rec.page.dialog === 'control' ? control : theory).restore(rec.page.id, rec.page.input);
            return a || b;
        }

        // ------------------------------------------------------------
        // 全体の流れ
        // ------------------------------------------------------------
        const startBox = $('map-start');
        const visit = function (line) { setMode('visit'); return tour.start(line); };
        const study = function (line) { setMode('study'); return tour.startStudy(line); };
        const elec = function (line) { setMode('study'); return tour.startElec(line); };
        const course = function () { setMode('visit'); return tour.startCourse(); };
        /** 変身絵巻：鉄鉱石から製品までの、材料の姿と厚さ・温度 */
        function buildStory() {
            const box = make('section', 'story');
            box.appendChild(make('h3', '', Z.MATERIAL_STORY.title));
            const list = make('ol', 'story-flow');
            Z.MATERIAL_STORY.steps.forEach(function (s, i) {
                const li = make('li', 'story-card');
                const head = make('div', 'story-head');
                head.appendChild(make('span', 'map-no', String(i + 1)));
                if (s.by) head.appendChild(make('span', 'story-by', '→ ' + s.by));
                li.appendChild(head);
                const pic = Z.materialArt.story(s.art);
                if (pic) li.appendChild(pic);
                li.appendChild(make('h4', '', s.name));
                li.appendChild(make('p', 'story-fact', s.fact));
                li.appendChild(make('p', '', s.say));
                list.appendChild(li);
            });
            box.appendChild(list);
            box.appendChild(make('p', 'learn-note', Z.MATERIAL_STORY.note));
            return box;
        }
        function buildMap() {
            const box = $('map-body');
            if (!box || box.childElementCount) return;
            box.appendChild(make('p', 'learn-lead', Z.PLANT_MAP.lead));
            const cont = make('div', 'map-course');
            cont.id = 'map-continue';
            cont.appendChild(button('btn-primary', '前回の続きから', function () { dialogs.map.close(); continueLast(); }));
            cont.appendChild(make('span', '')).id = 'map-continue-name';
            box.appendChild(cont);
            const whole = make('div', 'map-course');
            const places = Z.COURSE.reduce(function (n, c) { return n + c.stops.length; }, 0);
            whole.appendChild(button('btn-primary', '通しで見学する', function () { dialogs.map.close(); course(); }));
            whole.appendChild(make('span', '', '5つのラインの主要設備 ' + places + 'か所を、工程の順に回ります。「自動で進む」を選ぶと、見ているだけで先へ進みます。'));
            box.appendChild(whole);
            box.appendChild(buildStory());
            const flow = make('ol', 'map-flow');
            Z.PLANT_MAP.stages.forEach(function (s) {
                const li = make('li', 'map-stage');
                li.dataset.line = s.line;
                const head = make('div', 'map-stage-head');
                head.appendChild(make('span', 'map-no', s.no));
                head.appendChild(make('h3', '', s.name));
                head.appendChild(make('span', 'map-temp', s.temp));
                li.appendChild(head);
                const io = make('p', 'map-io');
                io.appendChild(make('span', '', s.from));
                io.appendChild(make('b', '', '→'));
                io.appendChild(make('span', '', s.to));
                li.appendChild(io);
                li.appendChild(make('p', '', s.text));
                const act = make('div', 'map-actions');
                act.appendChild(button('btn-primary', '見学する', function () { dialogs.map.close(); visit(s.line); }));
                act.appendChild(button('btn-secondary', '3Dで見る', function () { dialogs.map.close(); tour.stop(); if (opt.getLine().id !== s.line) goLine(s.line, function () {}); }));
                act.appendChild(button('btn-secondary', '学習する', function () { dialogs.map.close(); study(s.line); }));
                li.appendChild(act);
                flow.appendChild(li);
            });
            box.appendChild(flow);
            box.appendChild(make('p', '', Z.PLANT_MAP.uses));
            box.appendChild(make('p', 'learn-note', Z.PLANT_MAP.note));
        }
        function openMap() {
            buildMap();
            markContinue();
            if (startBox) startBox.checked = read(MAP_KEY) !== 'off';
            const id = opt.getLine().id;
            Array.from(document.querySelectorAll('.map-stage')).forEach(function (el) { el.classList.toggle('is-current', el.dataset.line === id); });
            return openDialog(dialogs.map);
        }
        on(startBox, 'change', function () { write(MAP_KEY, startBox.checked ? 'on' : 'off'); });

        // ------------------------------------------------------------
        // 用語集
        // ------------------------------------------------------------
        const search = $('glossary-search');
        function renderGlossary(query) {
            const list = $('glossary-list');
            if (!list) return;
            const found = Z.searchGlossary(query);         // 空なら null。言葉があれば、よく合う順に並ぶ
            const en = Z.nameLang.get() === 'en';
            list.textContent = '';
            let group = null;
            if (found && found.near) list.appendChild(make('p', 'search-note', 'そのままの言葉が見つからないため、近い言葉を出しています。'));
            (found ? found.hits.map(function (h) { return h.item; }) : Z.GLOSSARY).forEach(function (g) {
                if (!found && g.group !== group) { group = g.group; list.appendChild(make('h3', '', group)); }
                const item = make('div', 'glossary-item');
                const dt = make('div', 'glossary-term', Z.nameLang.termOf(g));
                dt.appendChild(make('span', '', en ? g.term + '（' + g.read + '）' : g.read + '　' + g.en));
                item.appendChild(dt);
                item.appendChild(make('p', '', g.text));
                const other = g.alias.concat(g.enAlias);
                if (other.length) item.appendChild(make('p', 'glossary-alias', '別の書き方：' + other.join('、')));
                item.dataset.term = g.term;
                list.appendChild(item);
            });
            if (found && !found.hits.length) list.appendChild(make('p', 'tree-empty', '該当する用語が見つかりませんでした。'));
        }
        on(search, 'input', function () { renderGlossary(search.value); });
        Z.nameLang.onChange(function () { if (dialogs.glossary && dialogs.glossary.open) renderGlossary(search ? search.value : ''); tour.refresh(); });
        /** term を渡すと、その用語の所を開く */
        function openGlossary(term) {
            if (!openDialog(dialogs.glossary)) return false;
            if (search) search.value = '';
            renderGlossary('');
            const el = Array.from($('glossary-list').children).find(function (e) { return e.dataset.term === term; });
            if (el) { el.classList.add('is-target'); el.scrollIntoView({ block: 'center' }); } else { $('glossary-list').scrollTop = 0; if (search) search.focus(); }
            return true;
        }

        function openUnits() {
            const box = $('units-body');
            if (box && !box.childElementCount) Z.buildUnits(box);
            return openDialog(dialogs.units);
        }

        // ------------------------------------------------------------
        // 安全
        // ------------------------------------------------------------
        const marks = Z.createHazardMarks($('hazard-layer'), { sceneMgr: opt.sceneMgr, interactionMgr: opt.interactionMgr, onPick: opt.select });
        const toggleHazard = $('toggle-hazard');
        if (toggleHazard) toggleHazard.checked = false;
        on(toggleHazard, 'change', function () { marks.setOn(toggleHazard.checked); });
        function openSafety() {
            const box = $('safety-body');
            if (box && !box.childElementCount) {
                box.appendChild(make('p', 'learn-note', Z.safety.NOTE));
                box.appendChild(make('h3', '', '安全の基本'));
                const base = make('div', 'safety-grid');
                Z.safety.BASICS.forEach(function (b) { const c = make('div', 'safety-card'); c.appendChild(make('h4', '', b[0])); c.appendChild(make('p', '', b[1])); base.appendChild(c); });
                box.appendChild(base);
                box.appendChild(make('h3', '', '工場にある危険'));
                const grid = make('div', 'safety-grid');
                Object.keys(Z.safety.HAZARDS).forEach(function (k) { grid.appendChild(hazardCard(Z.safety.HAZARDS[k])); });
                box.appendChild(grid);
            }
            return openDialog(dialogs.safety);
        }
        function hazardCard(h) {
            const c = make('div', 'safety-card is-hazard');
            c.appendChild(make('h4', '', h.name));
            c.appendChild(make('p', '', h.risk));
            c.appendChild(make('p', 'safety-guard', '防ぐには：' + h.guard));
            return c;
        }

        // ------------------------------------------------------------
        // 機器詳細へ足す部品
        // ------------------------------------------------------------
        function renderText(eq) {
            const box = make('div', 'detail-text');
            const easy = Z.easyText.equipment(eq.id);
            if (level === 'easy' && easy) {
                box.appendChild(make('p', 'detail-easy', easy));
                const more = make('details', 'detail-more');
                more.appendChild(make('summary', '', '専門の説明'));
                more.appendChild(make('p', 'detail-desc', eq.description));
                box.appendChild(more);
            } else box.appendChild(make('p', 'detail-desc', eq.description));
            const terms = Z.findTerms(eq.name + '。' + eq.description, 6);
            if (terms.length) {
                const t = make('div', 'tour-chips');
                t.appendChild(make('span', '', '用語'));
                terms.forEach(function (g) { t.appendChild(button('chip', Z.nameLang.termOf(g), function () { openGlossary(g.term); })); });
                box.appendChild(t);
            }
            const hz = Z.safety.hazardsFor(eq);
            if (hz.length) {
                const s = make('div', 'detail-safety');
                s.appendChild(make('div', 'detail-safety-title', '危険：' + hz.map(function (h) { return h.name; }).join('・')));
                hz.forEach(function (h) { s.appendChild(make('p', '', h.risk + h.guard)); });
                box.appendChild(s);
            }
            const page = theoryFor(eq);
            if (page) box.appendChild(button('btn-secondary detail-theory', '理論式で確かめる（' + page.title + '）', function () { theory.open(page.id); }));
            Z.control.forEquipment(eq.id).forEach(function (p) { box.appendChild(button('btn-secondary detail-theory', '制御を学ぶ（' + p.title + '）', function () { control.open(p.id); })); });
            return box;
        }
        /** 機器に関係する理論式のページ */
        function theoryFor(eq) {
            const P = Z.theory.PAGES;
            if (eq.alwaysOn) return null;
            if (/(^|_)(mill_housing|wr_rolls|screwdown_asu|tcm|tcm_hagc|spm|r1|r2|f[1-7]|finish_agc|finish_wr|r_screwdown)$/.test(eq.id)) return P[0];
            if (/(bridle\d|looper|tension_meters|deflector|tension_leveler)/.test(eq.id)) return P[1];
            if (/(^|_)(ltr|rtr|por\d?|tr\d|carousel_tr|ltr_drive|rtr_drive|por_drive|main_motor|tcm_drives|finish_drive|dc_drive|mandrel)$/.test(eq.id)) return P[2];
            return null;
        }

        // ------------------------------------------------------------
        // メニュー
        // ------------------------------------------------------------
        const go = function (id, fn) { on($(id), 'click', function () { menu.close(); fn(); }); };
        go('learn-map', openMap);
        go('learn-continue', continueLast);
        go('learn-course', course);
        go('learn-tour', function () { visit(opt.getLine().id); });
        go('learn-study', function () { study(opt.getLine().id); });
        go('learn-elec', function () { elec(opt.getLine().id); });
        go('learn-system', system.open);
        go('learn-control', function () { control.open(); });
        go('learn-quiz', function () { quiz.open(quiz.getState().at ? undefined : opt.getLine().id); });
        go('learn-figures', function () { figures.open(figures.getPage() === 'size' ? 'bf' : undefined); });
        go('learn-size', function () { figures.open('size'); });
        go('learn-glossary', function () { openGlossary(); });
        go('learn-theory', function () { theory.open(); });
        go('learn-units', openUnits);
        go('learn-safety', openSafety);

        return {
            openMap: openMap, openGlossary: openGlossary, openSafety: openSafety, openUnits: openUnits, theory: theory, control: control, system: system, figures: figures, quiz: quiz, setTeacher: setTeacher, isTeacher: function () { return teacher; }, turn: turn, tour: tour, marks: marks,
            closeMenu: menu.close, setLevel: setLevel, getLevel: function () { return level; }, setMode: setMode, getMode: function () { return mode; }, savedMode: savedMode, lastPlace: lastPlace, continueLast: continueLast, capture: capture, restore: restore, renderText: renderText,
            /** 起動時に呼ぶ。続きからの再開でなければ、全体の流れを出す */
            showStart: function () { return read(MAP_KEY) === 'off' ? false : openMap(); },
            /** ラインが替わった時に呼ぶ */
            setLine: function (line) {
                const s = tour.getState();
                if (s.line && s.line !== line.id) tour.stop();
                marks.setLine(line.list);
                const name = Z.UI_PROFILES[line.id].shortName;
                setText($('learn-tour-name'), 'このラインを見学する（' + name + '）');
                setText($('learn-study-name'), 'このラインを学習する（' + name + '）');
                setText($('learn-elec-name'), '電気学習コース（' + name + '）');
            },
            /** 工程の説明。やさしい説明が無い時は null */
            stepText: function (lineId, type, mode) { return level === 'easy' ? Z.easyText.step(lineId, type, mode) : null; }
        };
    }

    global.ZRM.createLearnCenter = createLearnCenter;
})(window);
