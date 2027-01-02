/**
 * UIコントローラー（画面全体のまとめ役）
 * ・機器一覧と検索、視点、表示設定、工程の操作、ライン切替時の画面の入替え
 * ・運転モニタは uiMonitor.js、機器詳細は uiDetailPanel.js、配色とキー操作は uiPreferences.js
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const TOUR_STEP_SEC = 40;        // 見学の自動送りで、工程を見せ終わるのを待つ上限（秒）

    function createUIController(sceneMgr, initialEngine, interactionMgr) {
        const Z = global.ZRM;
        const make = Z.uiKit.make;
        const setText = Z.uiKit.setText;
        const $ = function (id) { return document.getElementById(id); };
        const on = function (el, type, fn) { if (el) el.addEventListener(type, fn); };

        let AREAS = Z.EQUIPMENT_AREAS;
        let EQUIPMENT_LIST = Z.EQUIPMENT_LIST;
        let EQUIPMENT_MAP = Z.EQUIPMENT_MAP;
        let CAMERA_PRESETS = Z.CAMERA_PRESETS;
        let simEngine = initialEngine;
        let currentLineId = 'zrm';
        let profile = Z.UI_PROFILES.zrm;

        // ------------------------------------------------------------
        // 1. パネルの開閉
        // ------------------------------------------------------------
        const NARROW_PX = 1120; // これ以下の幅では、3D画面を広く保つためパネルを左右どちらか1枚だけ開く
        const panels = {
            left: { el: $('panel-left'), btn: $('btn-toggle-left') },
            right: { el: $('panel-right'), btn: $('btn-toggle-right') }
        };
        const isNarrow = function () { return global.innerWidth <= NARROW_PX; };
        const isPanelOpen = function (side) { return Boolean(panels[side].el) && !panels[side].el.classList.contains('is-hidden'); };

        function setPanelVisible(side, visible) {
            const p = panels[side];
            if (!p.el) return;
            if (visible && isNarrow()) {
                const other = side === 'left' ? 'right' : 'left';
                if (isPanelOpen(other)) setPanelVisible(other, false);
            }
            p.el.classList.toggle('is-hidden', !visible);
            if (p.btn) {
                p.btn.classList.toggle('is-active', visible);
                p.btn.setAttribute('aria-pressed', String(visible));
            }
            sceneMgr.resize();
        }
        ['left', 'right'].forEach(function (side) {
            on(panels[side].btn, 'click', function () { setPanelVisible(side, !isPanelOpen(side)); });
            on($('btn-close-' + side), 'click', function () { setPanelVisible(side, false); });
        });

        // ------------------------------------------------------------
        // 2. 機器一覧と検索
        // ------------------------------------------------------------
        const treeContainer = $('equipment-tree');
        const searchInput = $('equipment-search');
        let itemButtonMap = {};
        let groups = {};
        let openAreas = {};
        let firstMatchId = null;

        function setGroupOpen(areaId, open) {
            const g = groups[areaId];
            if (!g) return;
            g.list.classList.toggle('is-collapsed', !open);
            g.header.setAttribute('aria-expanded', String(open));
        }

        // 検索の索引は、ラインごとに最初の検索で作り、使い回す
        const searchIndexes = new WeakMap();
        function searchEquipment(query) {
            if (!searchIndexes.has(EQUIPMENT_LIST)) {
                searchIndexes.set(EQUIPMENT_LIST, Z.fuzzySearch.createIndex(EQUIPMENT_LIST, function (eq) { return { names: [eq.name, eq.enName, eq.shortName], texts: [eq.description] }; }, Z.glossarySynonyms));
            }
            return searchIndexes.get(EQUIPMENT_LIST).search(query);
        }

        function renderEquipmentTree(filterText) {
            if (!treeContainer) return;
            const query = searchEquipment(filterText);             // 空なら null
            const hits = query ? new Set(query.hits.map(function (h) { return h.item; })) : null;
            const active = simEngine.state.telemetry.activeEquipment || [];
            itemButtonMap = {};
            groups = {};
            firstMatchId = query && query.hits.length ? query.hits[0].item.id : null;      // Enter で選ぶ、最もよく合う機器
            treeContainer.textContent = '';
            if (query && query.near) treeContainer.appendChild(make('p', 'search-note', 'そのままの名前が見つからないため、近い名前を出しています。'));

            AREAS.forEach(function (area) {
                const items = EQUIPMENT_LIST.filter(function (eq) { return eq.areaId === area.id && (!hits || hits.has(eq)); });
                if (!items.length) return;

                const groupEl = make('div', 'tree-group');
                const header = make('button', 'tree-group-header');
                header.type = 'button';
                const dot = make('span', 'area-dot');
                dot.style.background = area.color;
                header.appendChild(dot);
                header.appendChild(make('span', 'area-title', Z.nameLang.areaOf(area)));
                header.appendChild(make('span', 'area-count', String(items.length)));
                const list = make('div', 'tree-group-list');
                groups[area.id] = { header: header, list: list };
                header.addEventListener('click', function () {
                    const open = list.classList.contains('is-collapsed');
                    if (!query) openAreas[area.id] = open;
                    setGroupOpen(area.id, open);
                });

                items.forEach(function (eq) {
                    const btn = make('button', 'tree-item');
                    btn.type = 'button';
                    btn.dataset.eqId = eq.id;
                    btn.classList.toggle('is-selected', interactionMgr.getSelectedId() === eq.id);
                    btn.classList.toggle('is-running', active.indexOf(eq.id) !== -1);
                    btn.appendChild(make('span', 'run-dot'));
                    btn.appendChild(make('span', 'item-name', Z.nameLang.nameOf(eq)));
                    btn.title = Z.nameLang.otherOf(eq);
                    if (eq.actions && eq.actions.length) {
                        const badge = make('span', 'item-act-badge', '動作');
                        badge.title = '単独で動かして確かめられます';
                        btn.appendChild(badge);
                    }
                    btn.addEventListener('click', function () { interactionMgr.selectEquipment(eq.id, true); });
                    list.appendChild(btn);
                    itemButtonMap[eq.id] = btn;
                });
                groupEl.appendChild(header);
                groupEl.appendChild(list);
                treeContainer.appendChild(groupEl);
                setGroupOpen(area.id, Boolean(query) || Boolean(openAreas[area.id]));
            });
            if (query && !query.hits.length) treeContainer.appendChild(make('div', 'tree-empty', '該当する機器が見つかりませんでした。'));
        }

        on(searchInput, 'input', function () { renderEquipmentTree(searchInput.value); });
        on(searchInput, 'keydown', function (e) {
            if (e.key === 'Enter' && !e.isComposing && firstMatchId) interactionMgr.selectEquipment(firstMatchId, true);
        });

        // ------------------------------------------------------------
        // 3. 右パネル（運転モニタ／機器詳細）
        // ------------------------------------------------------------
        const tabs = {
            monitor: { btn: $('tab-btn-monitor'), body: $('tab-monitor') },
            detail: { btn: $('tab-btn-detail'), body: $('tab-detail') }
        };
        function switchRightTab(name) {
            const target = name === 'detail' ? 'detail' : 'monitor';
            Object.keys(tabs).forEach(function (k) {
                const active = k === target;
                if (tabs[k].btn) {
                    tabs[k].btn.classList.toggle('is-active', active);
                    tabs[k].btn.setAttribute('aria-selected', String(active));
                }
                if (tabs[k].body) tabs[k].body.classList.toggle('is-active', active);
            });
        }
        Object.keys(tabs).forEach(function (k) { on(tabs[k].btn, 'click', function () { switchRightTab(k); }); });

        const monitor = Z.createMonitorPanel(function (id) { interactionMgr.selectEquipment(id, true); });
        const toggleSplitHousing = $('toggle-split-housing');
        const detail = Z.createDetailPanel({
            getEngine: function () { return simEngine; },
            getAreas: function () { return AREAS; },
            getElecRooms: interactionMgr.getElecRooms,
            renderText: function (eq) { return learn.renderText(eq); },
            onFocus: function (eq) { flyTo(eq.cameraPos, eq.cameraTarget, 650); },
            onHousingChange: function (isSplit) { if (toggleSplitHousing) toggleSplitHousing.checked = isSplit; }
        });

        // ------------------------------------------------------------
        // 4. 透過の設定。視点や機器選択で自動的に透過した分は、別の視点へ移った時に元へ戻す
        // ------------------------------------------------------------
        const SEE_THROUGH = {
            xray: { box: $('toggle-xray'), set: interactionMgr.setHousingTransparent, get: interactionMgr.getHousingTransparent },
            floor: { box: $('toggle-floor1'), set: interactionMgr.setFloor1Transparent, get: interactionMgr.getFloor1Transparent },
            elec: { box: $('toggle-elec'), set: interactionMgr.setElecWallTransparent, get: interactionMgr.getElecWallTransparent },
            room: { box: $('toggle-room'), set: interactionMgr.setRoomTransparent, get: interactionMgr.getRoomTransparent }
        };
        const autoClear = { xray: false, floor: false, elec: false, room: false };
        /** 視点の補助。視点を移す処理は、移す直前に tools.remember() を呼ぶ */
        const tools = Z.createViewTools(sceneMgr, {
            getSee: function () { const s = {}; Object.keys(SEE_THROUGH).forEach(function (k) { s[k] = { on: SEE_THROUGH[k].get(), auto: autoClear[k] }; }); return s; },
            setSee: function (s) { Object.keys(SEE_THROUGH).forEach(function (k) { if (s[k]) setSeeThrough(k, s[k].on, s[k].auto); else if (autoClear[k]) setSeeThrough(k, false, false); }); },
            onLeave: function () {
                focus.hold();
                if (interactionMgr.getSelectedId()) interactionMgr.selectEquipment(null, false);
                stopWeldFollow();
                markView(null);
                elecBar.clearMark();
            }
        });
        interactionMgr.onBeforeFocus(function () { tools.remember(); tools.leaveWalk(); focus.hold(); });

        function setSeeThrough(key, flag, isAuto) {
            const s = SEE_THROUGH[key];
            if (s.get() !== flag) s.set(flag);
            autoClear[key] = Boolean(isAuto && flag);
            if (s.box) s.box.checked = flag;
        }
        function applySeeThrough(need) {
            Object.keys(SEE_THROUGH).forEach(function (key) {
                if (need[key]) { if (!SEE_THROUGH[key].get()) setSeeThrough(key, true, true); }
                else if (autoClear[key]) setSeeThrough(key, false, false);
            });
        }
        Object.keys(SEE_THROUGH).forEach(function (key) {
            on(SEE_THROUGH[key].box, 'change', function () { setSeeThrough(key, SEE_THROUGH[key].box.checked, false); });
        });

        // ------------------------------------------------------------
        // 5. 視点
        // ------------------------------------------------------------
        const viewBar = $('camera-presets');
        let currentView = null;

        function markView(key) {
            currentView = key;
            if (!viewBar) return;
            Array.from(viewBar.children).forEach(function (b) {
                const active = b.dataset.view === key;
                b.classList.toggle('is-active', active);
                b.setAttribute('aria-pressed', String(active));
            });
        }
        // 電気室の中の移動。視点の切替と同じく、選択を外し、壁を透かしてから移る
        const elecBar = Z.createElecBar($('elec-bar'), {
            doorBox: $('toggle-elec-doors'),
            onGo: function (v) {
                tools.remember();
                tools.leaveWalk();
                if (interactionMgr.getSelectedId()) interactionMgr.selectEquipment(null, false);
                stopWeldFollow();
                applySeeThrough(v);
                sceneMgr.flyTo(v.pos, v.target, 750);
                markView(null);
            }
        });
        interactionMgr.onPart(function (id, index) {
            const cur = detail.getCurrent();
            if (cur && cur.id === id) { detail.showPart(index); switchRightTab('detail'); }
        });
        // 溶接点を追う視点。別の視点・機器・電気室へ移った時は解除する
        const toggleFollow = $('toggle-follow');
        const toggleWeldFollow = $('toggle-weld-follow');
        const follower = Z.createWeldFollower(sceneMgr);
        let followNeed = '';
        /** 視点キー、または { pos, target, xray?, floor?, elec? }（学習のデータにある、ボタンの無い視点）。使えなければ null */
        function viewOf(key) {
            if (typeof key === 'string') return Object.prototype.hasOwnProperty.call(CAMERA_PRESETS, key) ? CAMERA_PRESETS[key] : null;
            const ok = function (p) { return Array.isArray(p) && p.length === 3 && p.every(function (n) { return typeof n === 'number' && isFinite(n); }); };
            return key && ok(key.pos) && ok(key.target) ? key : null;
        }
        // 動作箇所を追う視点。見学・学習と「工程を追う」で共用する
        const captionFocus = $('caption-focus');
        let shownFocus = { id: null, held: false };
        const showFocus = function (id, held) {
            if (learn.tour.isOn()) learn.tour.mark(id, held);
            if (!captionFocus) return;
            const following = !learn.tour.isOn() && Boolean(toggleFollow && toggleFollow.checked);
            shownFocus = { id: id, held: held };
            captionFocus.hidden = !following || !(id || held);
            const eq = id && id !== 'weld' ? EQUIPMENT_MAP[id] : null;
            setText(captionFocus, held ? '視点は手動です（次の工程から、また追います）' : '視点：' + (id === 'weld' ? '溶接点' : eq ? Z.nameLang.shortOf(eq) : '全体'));
        };
        const focus = Z.createFocusFollower(sceneMgr, {
            meshesOf: interactionMgr.getMeshes,
            equipmentOf: function (id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(EQUIPMENT_MAP, id) ? EQUIPMENT_MAP[id] : null; },
            viewOf: viewOf,
            weldPoint: function () { const m = weldModel(); return m ? m.getWeldPoint() : null; },
            weldPos: function () { const p = simEngine.state.telemetry.weldPos; return typeof p === 'number' ? p : null; },
            stockPoint: function () { const m = Z.app && currentLineId === 'hsm' ? Z.app.hsmModel : null; return m ? m.getStock() : null; },
            cutAgo: function () { const c = simEngine.state.telemetry.exitCutAgo; return typeof c === 'number' ? c : null; },
            coilsOf: function (id) { return Z.app ? Z.focusCoils(currentLineId, id, currentLineId === 'zrm' ? Z.app.models : Z.app[currentLineId + 'Model']) : []; },
            setSee: applySeeThrough,
            setGhost: interactionMgr.setGhost,
            onShot: function (id) { showFocus(id, false); },
            onHold: function () { showFocus(focus.getState().id, true); },
            getSide: function () {
                const card = $('tour-card');
                return card && !card.hidden && window.innerWidth > 900 ? card.offsetWidth / Math.max(1, sceneMgr.renderer.domElement.clientWidth) : 0;
            }
        });
        /** 今の工程の進み具合 0〜1 */
        const stepProgress = function (st) {
            if (st.mode === 'roll_change' && st.rollChangeDuration > 0) return st.rollChangeElapsed / st.rollChangeDuration;
            if (st.mode === 'strip_break') return st.breakElapsed / st.breakDuration;
            const step = st.steps[st.stepIndex];
            return step && step.durationSec > 0 ? Math.min(1, st.stepElapsed / step.durationSec) : 0;
        };
        /** 「工程を追う」：今の工程のカット割りで追いかける。無い工程では、その場所へ移すだけにする */
        function followStep() {
            const st = simEngine.state;
            const step = st.steps[st.stepIndex];
            const type = st.mode === 'roll_change' && st.rollChangeDuration > 0 ? 'roll_change' : step ? step.type : null;
            const list = Z.focusShots.step(currentLineId, type, st.cycleCount, Boolean(st.winding && st.winding.ltr === 'gripper'));
            if (!focus.isOn() || focus.isHeld()) tools.remember();
            tools.leaveWalk();
            if (interactionMgr.getSelectedId()) interactionMgr.selectEquipment(null, false);
            follower.setOn(false);
            if (toggleWeldFollow) toggleWeldFollow.checked = false;
            markView(null);
            elecBar.clearMark();
            if (!focus.play(list, true)) goView(taskOf(step).view);
        }
        /** 見学・学習の1か所を追いかける。その工程の場所なら工程のカット割り、そうでなければ見どころの機器を順に回る。戻り値は1巡の秒数 */
        function followPlace(s) {
            const st = simEngine.state;
            const step = s.step ? st.steps.find(function (q) { return q.type === s.step; }) : null;
            const byStep = Boolean(step) && (s.follow ? s.follow === 'step' : taskOf(step).view === s.view);
            const list = byStep ? Z.focusShots.step(currentLineId, s.step, st.cycleCount, Boolean(st.winding && st.winding.ltr === 'gripper')) : Z.focusShots.place(s);
            if (!focus.play(list, byStep)) return 0;
            return byStep ? Math.min(TOUR_STEP_SEC, step.durationSec) : list.reduce(function (a, c) { return a + c.sec; }, 0);
        }
        const weldModel = function () { return Z.app ? { pltcm: Z.app.pltcmModel, cgl: Z.app.cglModel }[currentLineId] || null : null; };
        function stopWeldFollow() {
            focus.hold();
            follower.setOn(false);
            if (toggleWeldFollow) toggleWeldFollow.checked = false;
        }
        function setWeldFollow(flag) {
            if (!flag || !weldModel()) { stopWeldFollow(); applySeeThrough({}); return; }
            if (toggleFollow) toggleFollow.checked = false;      // 「工程を追う」とは同時に使えない
            focus.hold();
            if (!learn.tour.isOn()) { focus.stop(); showFocus(null, false); }
            if (interactionMgr.getSelectedId()) interactionMgr.selectEquipment(null, false);
            applySeeThrough({});
            markView(null);
            elecBar.clearMark();
            followNeed = '';
            tools.remember();
            tools.leaveWalk();
            follower.setOn(true);
        }
        if (toggleWeldFollow) {
            toggleWeldFollow.checked = false;
            on(toggleWeldFollow, 'change', function () { setWeldFollow(toggleWeldFollow.checked); });
        }
        /** 毎コマ呼ぶ。地下では床を、圧延機の中ではハウジングを自動で透かす */
        function updateFollow(dt) {
            if (!follower.isOn()) { focus.update(dt, stepProgress(simEngine.state), simEngine.state.isPlaying || learn.tour.isEnded()); return; }      // 工程の終わりで止めた後も、見どころは順に見せる
            const m = weldModel();
            const p = m ? m.getWeldPoint() : null;
            if (!p) return;
            follower.update(dt, p);
            const need = { floor: p.y < -0.3, xray: Boolean(p.xray) };
            const key = need.floor + '/' + need.xray;
            if (key !== followNeed) { followNeed = key; applySeeThrough(need); }
        }
        function flyTo(pos, target, ms) {
            tools.remember();
            tools.leaveWalk();
            stopWeldFollow();
            markView(null);
            elecBar.clearMark();
            sceneMgr.flyTo(pos, target, ms);
        }
        function goView(key) {
            const v = viewOf(key);
            if (!v) return false;
            tools.remember();
            tools.leaveWalk();
            // 機器を選んだままだと、行き先の設備が薄く表示されて見えないため解除する
            if (interactionMgr.getSelectedId()) interactionMgr.selectEquipment(null, false);
            stopWeldFollow();
            applySeeThrough(v);
            sceneMgr.flyTo(v.pos, v.target, 750);
            markView(typeof key === 'string' ? key : null);
            elecBar.mark(v.building, v.building ? 'all' : null);
            return true;
        }
        function renderViews() {
            if (!viewBar) return;
            viewBar.textContent = '';
            Object.keys(CAMERA_PRESETS).forEach(function (key, i) {
                const v = CAMERA_PRESETS[key];
                const btn = make('button', 'btn-view', v.short || v.name);
                btn.type = 'button';
                btn.dataset.view = key;
                btn.title = v.name + (i < 9 ? '（キー ' + (i + 1) + '）' : '');
                btn.addEventListener('click', function () { goView(key); });
                viewBar.appendChild(btn);
            });
            markView(currentView);
        }
        sceneMgr.controls.addEventListener('start', function () { markView(null); elecBar.clearMark(); });

        // ------------------------------------------------------------
        // 6. 機器の選択
        // ------------------------------------------------------------
        const selectionChip = $('selection-chip');
        const clearSelection = function () { interactionMgr.selectEquipment(null, false); };
        on($('btn-clear-selection'), 'click', clearSelection);

        interactionMgr.onSelect(function (eq, flags) {
            Object.keys(itemButtonMap).forEach(function (id) { itemButtonMap[id].classList.toggle('is-selected', Boolean(eq && eq.id === id)); });
            if (selectionChip) {
                selectionChip.hidden = !eq;
                setText($('selection-name'), eq ? Z.nameLang.nameOf(eq) : '');
            }
            // 機器に合わせて自動で透過した分を、表示設定のチェックへ反映する
            [['xray', flags.housingTransparent], ['floor', flags.floor1Transparent], ['elec', flags.elecWallTransparent], ['room', flags.roomTransparent]].forEach(function (f) {
                const s = SEE_THROUGH[f[0]];
                if (f[1] && s.box && !s.box.checked) autoClear[f[0]] = true;
                if (s.box) s.box.checked = Boolean(f[1]);
            });
            detail.render(eq);
            if (!eq) return;
            markView(null);
            elecBar.clearMark();
            setGroupOpen(eq.areaId, true);
            if (itemButtonMap[eq.id]) itemButtonMap[eq.id].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            switchRightTab('detail');
        });
        on($('btn-open-detail'), 'click', function () {
            setPanelVisible('right', true);
            switchRightTab('detail');
        });

        // ------------------------------------------------------------
        // 7. 表示設定・配色・操作方法
        // ------------------------------------------------------------
        const popover = Z.uiPreferences.createPopover($('btn-display'), $('display-popover'));
        const help = Z.uiPreferences.createHelpDialog($('btn-help'), $('help-dialog'));
        const theme = Z.uiPreferences.createThemeSwitch(function () { monitor.refreshColors(); });

        Z.uiPreferences.createViewSpeedSwitch($('view-speed-select'), sceneMgr.controls.setSpeed);

        const toggleDim = $('toggle-dim');
        const toggleLabels = $('toggle-labels');
        const toggleFocus = $('toggle-focus');
        const qualitySelect = $('quality-select');
        on(toggleDim, 'change', function () { interactionMgr.setDimOthers(toggleDim.checked); });
        on(toggleLabels, 'change', function () { interactionMgr.setShowLabels(toggleLabels.checked); });
        on(toggleFocus, 'change', function () { interactionMgr.setFocusOnPick(toggleFocus.checked); });
        if (toggleDim) toggleDim.checked = true;
        if (toggleFocus) toggleFocus.checked = false;
        if (toggleLabels) toggleLabels.checked = false;
        const weldTracker = Z.weldTracker.create($('weld-tracker'));
        const toggleStripColor = $('toggle-strip-color');
        const toggleFlow = $('toggle-flow');
        const toggleDimPlant = $('toggle-dim-plant');
        /** 板の色分け。CGL は初めて選ばれた時に作るため、ラインを替えた時にも合わせる */
        function applyStripColor() {
            const m = weldModel();
            const flag = Boolean(toggleStripColor && toggleStripColor.checked);
            if (m && m.getStripEmphasis() !== flag) m.setStripEmphasis(flag);
        }
        const toggleExitCover = $('toggle-exit-cover');
        /** PLTCM の圧延機出側の防音カバーを出す・隠す */
        function setExitCover(flag) {
            const m = Z.app ? Z.app.pltcmModel : null;
            if (m) m.setExitCoverVisible(flag);
            if (toggleExitCover) toggleExitCover.checked = flag;
        }
        on(toggleExitCover, 'change', function () {
            setExitCover(toggleExitCover.checked);
            // 隠した機器を選んだままにしない
            if (!toggleExitCover.checked && interactionMgr.getSelectedId() === 'pltcm_exit_cover') interactionMgr.selectEquipment(null, false);
        });
        interactionMgr.onSelect(function (eq) { if (eq && eq.id === 'pltcm_exit_cover') setExitCover(true); });     // 一覧から選んだ時は、隠していても出す
        on(toggleStripColor, 'change', function () { applyStripColor(); updateUI(); });
        on(toggleFlow, 'change', function () { Z.fluidPower.setFlowVisible(toggleFlow.checked); });
        on(toggleDimPlant, 'change', function () { sceneMgr.setPlantDim(toggleDimPlant.checked); });
        [toggleStripColor, toggleFlow, toggleDimPlant, toggleExitCover].forEach(function (b) { if (b) b.checked = true; });
        on(toggleSplitHousing, 'change', function () {
            // ハウジングの型を選べるのはZRMだけ
            if (typeof simEngine.setHousingType !== 'function') { toggleSplitHousing.checked = false; return; }
            simEngine.setHousingType(toggleSplitHousing.checked);
            if (interactionMgr.getSelectedId() === 'mill_housing') detail.render(EQUIPMENT_MAP.mill_housing);
        });
        if (qualitySelect && sceneMgr.pipeline) {
            qualitySelect.value = sceneMgr.pipeline.getQuality();
            on(qualitySelect, 'change', function () {
                if (!sceneMgr.pipeline.setQuality(qualitySelect.value)) qualitySelect.value = sceneMgr.pipeline.getQuality();
                sceneMgr.resize();
            });
        }

        // ------------------------------------------------------------
        // 8. 工程の操作
        // ------------------------------------------------------------
        const btnPlay = $('btn-play-pause');
        const btnRollChange = $('btn-roll-change');
        const breakButtons = [[$('btn-strip-break'), 'high'], [$('btn-strip-break-low'), 'low']].filter(function (b) { return b[0]; });
        let breakView = null;           // 板破断を始めた時の視点
        let breakStage = 0;             // 板破断の視点の番号（stripBreak.js の viewStage）
        const speedSelect = $('speed-select');
        const passCountSelect = $('pass-count-select');
        const toggleRepeat = $('toggle-repeat');
        const toggleInspect = $('toggle-inspection');
        const productButtons = Array.from(document.querySelectorAll('[data-product]'));
        const stepPillsEl = $('step-pills');
        let pills = [];
        let pillSteps = null;       // 工程ボタンを作った時の工程一覧（差し替わったら作り直す）
        let followedStep = null;

        const taskOf = function (step) { return step && profile.task[step.type] || { name: null, view: null }; };

        /** 工程ボタンと運転モニタに出す短い名前 */
        const nameOf = function (step) {
            return taskOf(step).name || (step.passInfo ? 'パス' + step.passInfo.pass : step.shortLabel);
        };

        function renderStepPills() {
            if (!stepPillsEl) return;
            pillSteps = simEngine.state.steps;
            stepPillsEl.textContent = '';
            pills = pillSteps.map(function (step, i) {
                const pill = make('button', 'step-pill');
                pill.type = 'button';
                pill.title = step.label;
                pill.dataset.stepIndex = String(i);
                pill.appendChild(make('b', '', String(i + 1)));
                pill.appendChild(make('span', '', nameOf(step)));
                pill.addEventListener('click', function () { goStep(i, true); });
                stepPillsEl.appendChild(pill);
                return pill;
            });
        }

        /** 工程へ移動する。showPlace なら、その工程を行う場所へ視点も移す */
        function goStep(index, showPlace) {
            const st = simEngine.state;
            if (st.mode !== 'rolling' || !Number.isInteger(index) || index < 0 || index >= st.steps.length) return false;
            learn.tour.release();       // 利用者が工程を選んだら、ツアーの場面に戻さない
            simEngine.jumpToStep(index);
            simEngine.setPlaying(true);
            followedStep = simEngine.state.steps[index];
            if (toggleFollow && toggleFollow.checked) followStep();
            else if (showPlace) goView(taskOf(followedStep).view);
            updateUI();
            return true;
        }
        function togglePlay() {
            if (!simEngine.state.isPlaying && Object.keys(simEngine.state.manualOverrides).length) {
                simEngine.clearManualOverrides();
                if (detail.getCurrent()) detail.render(detail.getCurrent());
            }
            simEngine.togglePlay();
            updateUI();
        }

        on(btnPlay, 'click', togglePlay);
        on($('btn-prev'), 'click', function () { goStep(simEngine.state.stepIndex - 1, false); });
        on($('btn-next'), 'click', function () { goStep(simEngine.state.stepIndex + 1, false); });
        // 運転室の操作デスクのボタン。画面の下の操作ボタンと同じ処理を呼ぶ
        interactionMgr.onDesk(function (key) {
            const info = Object.prototype.hasOwnProperty.call(Z.operatorRooms.KEY_INFO, key) ? Z.operatorRooms.KEY_INFO[key] : null;
            if (!info) return;
            const st = simEngine.state;
            const press = function (id) { const b = $(id); if (!b || b.disabled || b.hidden) return false; b.click(); return true; };
            const shift = function (d) {
                const i = speedSelect ? speedSelect.selectedIndex + d : -1;
                if (i < 0 || i >= speedSelect.options.length) return false;
                speedSelect.selectedIndex = i;
                speedSelect.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            };
            const done = {
                start: function () { if (st.isPlaying) return false; togglePlay(); return true; },
                stop: function () { if (!st.isPlaying) return false; togglePlay(); return true; },
                prev: function () { return press('btn-prev'); }, next: function () { return press('btn-next'); },
                slow: function () { return shift(-1); }, fast: function () { return shift(1); },
                roll: function () { return press('btn-roll-change'); }, brk: function () { return press('btn-strip-break'); },
                brkLow: function () { return press('btn-strip-break-low'); },
                reset: function () { return press('btn-reset'); },
                estop: function () { simEngine.setPlaying(false); updateUI(); return true; }
            }[key]();
            showNotice('操作デスク「' + info.label + '」：' + (done ? info.role : 'いまは働きません') + '。');
        });
        on($('btn-reset'), 'click', function () {
            learn.tour.release();
            simEngine.reset();
            updateUI();
        });
        breakButtons.forEach(function (b) {
            on(b[0], 'click', function () {
                if (typeof simEngine.startStripBreak !== 'function') return;
                learn.tour.release();
                if (!simEngine.startStripBreak(b[1])) return;
                followedStep = simEngine.state.steps[simEngine.state.stepIndex];
                breakStage = 0;
                breakView = simEngine.stripBreak.getView();
                goView(breakView);
                switchRightTab('monitor');
                updateUI();
            });
        });
        on(btnRollChange, 'click', function () {
            if (typeof simEngine.startRollChange !== 'function') return;
            simEngine.startRollChange();
            followedStep = simEngine.state.steps[simEngine.state.stepIndex];
            if (toggleFollow && toggleFollow.checked) followStep();
            else goView(Object.prototype.hasOwnProperty.call(CAMERA_PRESETS, 'roll_change') ? 'roll_change' : taskOf(followedStep).view);
            switchRightTab('monitor');
            updateUI();
        });
        on(speedSelect, 'change', function () {
            if (!simEngine.setSpeedMultiplier(Number(speedSelect.value))) speedSelect.value = String(simEngine.state.speedMultiplier);
        });
        on(passCountSelect, 'change', function () {
            simEngine.setPassCount(Number(passCountSelect.value));
            updateUI();
        });
        /** リールの巻付け方式の選択欄を、エンジンの状態に合わせる */
        const windingSelects = Array.from(document.querySelectorAll('select[data-winding]'));
        const syncWinding = function () {
            const w = simEngine.state.winding;
            if (w) windingSelects.forEach(function (s) { if (s.value !== w[s.dataset.winding]) s.value = w[s.dataset.winding]; });
        };
        windingSelects.forEach(function (s) {
            on(s, 'change', function () {
                if (simEngine.setReelWinding) simEngine.setReelWinding(s.dataset.winding, s.value);
                syncWinding();
                updateUI();
            });
        });
        /** 合紙装置を使うか。使わない時は紙を出さず、装置は待機する */
        const interleaveSelect = document.getElementById('interleave-select');
        const syncInterleave = function () {
            const v = simEngine.state.interleave;
            if (interleaveSelect && typeof v === 'boolean') interleaveSelect.value = v ? 'on' : 'off';
        };
        on(interleaveSelect, 'change', function () {
            if (simEngine.setInterleave) simEngine.setInterleave(interleaveSelect.value === 'on');
            syncInterleave();
            updateUI();
        });
        /** CGL：調質圧延機（SPM）とテンションレベラー（TLV）を使うか */
        const useToggles = [['toggle-spm', 'spmUse', 'setSpmUse'], ['toggle-tlv', 'tlUse', 'setLevelerUse']].map(function (u) { return { el: document.getElementById(u[0]), key: u[1], set: u[2] }; });
        const syncUse = function () { useToggles.forEach(function (u) { const v = simEngine.state[u.key]; if (u.el && typeof v === 'boolean') u.el.checked = v; }); };
        useToggles.forEach(function (u) {
            on(u.el, 'change', function () {
                if (simEngine[u.set]) simEngine[u.set](u.el.checked);
                syncUse();
                updateUI();
            });
        });
        on(toggleRepeat, 'change', function () { if (simEngine.setContinuousRepeat) simEngine.setContinuousRepeat(toggleRepeat.checked); });
        on(toggleInspect, 'change', function () { if (simEngine.setSamplingInspectionMode) simEngine.setSamplingInspectionMode(toggleInspect.checked); });
        productButtons.forEach(function (b) {
            on(b, 'click', function () { if (simEngine.setProductMode) { simEngine.setProductMode(b.dataset.product); updateUI(); } });
        });
        if (toggleFollow) {
            toggleFollow.checked = false;
            on(toggleFollow, 'change', function () {
                if (toggleFollow.checked) followStep();
                else { focus.stop(); showFocus(null, false); }
            });
        }

        /** 見学と学習が場面を合わせる。その種類の工程が無ければ false */
        function goStepType(type) {
            if (simEngine.state.mode !== 'rolling') simEngine.reset();      // ロール組替の途中なら、通常の運転へ戻す
            const i = simEngine.state.steps.findIndex(function (s) { return s.type === type; });
            return i >= 0 && goStep(i, false);
        }
        const learn = Z.createLearnCenter({
            sceneMgr: sceneMgr, interactionMgr: interactionMgr, goStepType: goStepType,
            getLine: function () { return { id: currentLineId, state: simEngine.state, list: EQUIPMENT_LIST, map: EQUIPMENT_MAP }; },
            goView: function (key) {
                if (toggleFollow) toggleFollow.checked = false;             // ツアーの視点を、工程に合わせて動かさない
                return goView(key);
            },
            play: function () { simEngine.setPlaying(true); },
            follow: { start: followPlace, stop: focus.stop, go: function () { if (interactionMgr.getSelectedId()) interactionMgr.selectEquipment(null, false); return focus.go(); } },
            onTourStart: function () {
                setPanelVisible('left', false);
                if (toggleFollow) toggleFollow.checked = false;
                focus.stop();
                showFocus(null, false);
            },
            select: function (id) { interactionMgr.selectEquipment(id, true); },
            onLevel: function () { if (detail.getCurrent()) detail.render(detail.getCurrent()); updateUI(); }
        });

        // 機器名と用語の言語。説明の文は日本語のまま
        Z.nameLang.wireButtons();
        Z.nameLang.onChange(function () {
            renderEquipmentTree(searchInput ? searchInput.value : '');
            interactionMgr.refreshNames();
            const cur = detail.getCurrent();
            if (cur) { detail.render(cur); setText($('selection-name'), Z.nameLang.nameOf(cur)); }
            showFocus(shownFocus.id, shownFocus.held);
            lastActiveKey = null;                                    // 動いている機器の札を書き直す
            updateUI();
        });

        // ------------------------------------------------------------
        // 9. 画面の更新（毎秒10回）
        // ------------------------------------------------------------
        const captionStep = $('caption-step');
        const captionText = $('stage-label');
        let lastActiveKey = null;

        function updateSteps(st) {
            if (pillSteps !== st.steps) renderStepPills();
            pills.forEach(function (p, i) {
                const active = i === st.stepIndex;
                p.classList.toggle('is-active', active);
                p.classList.toggle('is-done', i < st.stepIndex);
                p.disabled = st.mode !== 'rolling';
                // 組替中のZRMは中断した工程の進み具合を示したままにする（組替の進み具合とは別）
                p.style.setProperty('--p', active ? Math.min(100, Math.round(st.stepElapsed / st.steps[i].durationSec * 100)) + '%' : '0%');
                if (active) p.setAttribute('aria-current', 'step');
                else p.removeAttribute('aria-current');
            });
            const cur = st.steps[st.stepIndex];
            if (cur !== followedStep) {
                followedStep = cur;
                if (toggleFollow && toggleFollow.checked && st.isPlaying && !interactionMgr.getSelectedId()) {
                    followStep();
                }
            }
        }

        function updateUI() {
            elecBar.update();
            syncWinding();          // 続きからの再開で条件が戻った時も、選択欄を実際の設定に合わせる
            syncInterleave();
            syncUse();
            const st = simEngine.state;
            const tel = st.telemetry;
            const manual = Object.keys(st.manualOverrides).length > 0;
            if (btnPlay) {
                btnPlay.classList.toggle('is-playing', st.isPlaying);
                setText($('play-label'), st.isPlaying ? '一時停止' : '再生');
            }
            if (btnRollChange) {
                const changing = st.mode === 'roll_change';
                btnRollChange.classList.toggle('is-active', changing);
                btnRollChange.disabled = changing;
                setText(btnRollChange, changing ? 'ロール組替中' : 'ロール組替');
            }
            const broken = st.mode === 'strip_break';
            breakButtons.forEach(function (b) {
                const on1 = broken && st.breakKind === b[1];
                b[0].classList.toggle('is-active', on1);
                b[0].disabled = st.mode !== 'rolling';
                setText(b[0], simEngine.stripBreak ? Z.STRIP_BREAK.kindOf(b[1]).name + (on1 ? '中' : '') : b[0].textContent);
            });
            // 機械が止まって点検に入ったら折れ重なりの所へ、途中のコイルを払い出す時はカローゼルへ寄る。利用者が視点を動かしていた時と、機器を選んでいる時は動かさない
            const stage = broken ? simEngine.stripBreak.viewStage() : 0;
            if (stage > breakStage && breakView && st.isPlaying && !interactionMgr.getSelectedId()) {
                const c = sceneMgr.camera.position;
                if (Math.hypot(c.x - breakView.pos[0], c.y - breakView.pos[1], c.z - breakView.pos[2]) < 0.25) { breakView = simEngine.stripBreak.getView(); goView(breakView); }
            }
            if (!broken) breakView = null;
            breakStage = stage;
            updateSteps(st);
            if ($('btn-prev')) $('btn-prev').disabled = st.mode !== 'rolling' || st.stepIndex === 0;
            if ($('btn-next')) $('btn-next').disabled = st.mode !== 'rolling' || st.stepIndex >= st.steps.length - 1;
            setText(captionStep, manual ? '単独動作' : (st.mode === 'roll_change' ? 'ロール組替' : broken ? '板破断' : '工程 ' + (st.stepIndex + 1) + '/' + st.steps.length));
            const step = st.steps[st.stepIndex];
            const easy = step ? learn.stepText(currentLineId, step.type, st.mode) : null;
            const guide = !manual && st.mode === 'rolling' && !learn.tour.isOn() && toggleFollow && toggleFollow.checked ? focus.getGuide() : null;     // 「工程を追う」の、映している設備の説明
            const note = st.mode === 'rolling' && tel.note;         // 今の動きの説明（グリッパーの確認など）
            setText(captionText, manual ? '機器を手で動かしています。再生を押すと自動運転に戻ります。'
                : broken ? tel.stepShortLabel + '：' + tel.note
                : guide ? guide.name + '：' + (guide.say || String(tel.directionText || '')) : note ? note : easy ? (step.passInfo && st.mode === 'rolling' ? nameOf(step) + '：' : '') + easy : String(tel.stageLabel).replace(/^\s*(RC-)?\d+\.\s*/, ''));
            learn.tour.tick(st);
            weldTracker.update(tel, Boolean(weldModel()) && st.mode === 'rolling' && !manual && toggleStripColor && toggleStripColor.checked);
            productButtons.forEach(function (b) {
                const active = b.dataset.product === st.productMode;
                b.classList.toggle('is-active', active);
                b.setAttribute('aria-pressed', String(active));
            });
            monitor.update(st, st.mode === 'roll_change' ? 'ロール組替' : broken ? '板破断' : nameOf(st.steps[st.stepIndex]));

            const active = tel.activeEquipment || [];
            const key = active.join(',');
            if (key !== lastActiveKey) {
                lastActiveKey = key;
                Object.keys(itemButtonMap).forEach(function (id) { itemButtonMap[id].classList.toggle('is-running', active.indexOf(id) !== -1); });
                monitor.setActiveEquipment(active, EQUIPMENT_MAP);
                detail.updateStatus();
            }
        }

        // ------------------------------------------------------------
        // 10. ラインの切替
        // ------------------------------------------------------------
        const wired = new Set();
        function wireEngine(engine) {
            if (wired.has(engine)) return;
            wired.add(engine);
            // 非表示ラインのエンジンからの通知で、表示中のラインの画面を書き換えない
            engine.onStateChange(function () { if (engine === simEngine) updateUI(); });
        }

        function setLineContext(ctx) {
            const speed = simEngine.state.speedMultiplier;
            currentLineId = ctx.id;
            profile = Z.UI_PROFILES[ctx.id];
            AREAS = ctx.areas;
            EQUIPMENT_LIST = ctx.equipmentList;
            EQUIPMENT_MAP = ctx.equipmentMap;
            CAMERA_PRESETS = ctx.cameraPresets;
            simEngine = ctx.engine;
            wireEngine(simEngine);
            simEngine.setSpeedMultiplier(speed); // 選んだ再生速度は、ラインを替えても引き継ぐ
            if (speedSelect) speedSelect.value = String(speed);

            setText($('left-panel-title'), '機器一覧（' + EQUIPMENT_LIST.length + '機器）');
            document.querySelectorAll('[data-for-line]').forEach(function (el) {
                el.hidden = el.dataset.forLine.split(' ').indexOf(currentLineId) === -1;
            });
            if (toggleRepeat && simEngine.setContinuousRepeat) toggleRepeat.checked = Boolean(simEngine.state.continuousRepeat);
            if (toggleInspect && simEngine.setSamplingInspectionMode) toggleInspect.checked = Boolean(simEngine.state.forceSamplingInspection);

            applyStripColor();
            if (searchInput) searchInput.value = '';
            openAreas = {};
            lastActiveKey = null;
            pillSteps = null;
            followedStep = null;
            renderEquipmentTree('');
            renderViews();
            elecBar.setRooms(interactionMgr.getElecRooms());
            monitor.setProfile(profile);
            learn.setLine({ id: currentLineId, list: EQUIPMENT_LIST });
            detail.render(null);
            switchRightTab('monitor');
            focus.stop();
            showFocus(null, false);
            updateUI();
            goView('overview');
            if (toggleFollow && toggleFollow.checked) followStep();
            tools.clear();              // 別のラインの視点へは戻さない
        }

        // ------------------------------------------------------------
        // 11. キーボード操作
        // ------------------------------------------------------------
        const flip = function (box) { if (box) box.click(); };
        Z.uiPreferences.bindShortcuts({
            ' ': togglePlay,
            ArrowLeft: function () { goStep(simEngine.state.stepIndex - 1, false); },
            ArrowRight: function () { goStep(simEngine.state.stepIndex + 1, false); },
            digit: function (i) { goView(Object.keys(CAMERA_PRESETS)[i - 1]); },
            f: function () { flip(toggleFollow); },
            w: function () { if (weldModel()) flip(toggleWeldFollow); },
            l: function () { flip(toggleLabels); },
            x: function () { flip(SEE_THROUGH.xray.box); },
            e: function () { setPanelVisible('left', !isPanelOpen('left')); },
            m: function () { setPanelVisible('right', !isPanelOpen('right')); },
            b: tools.back,
            v: function () { tools.setWalk(!tools.isWalking()); },
            '+': function () { sceneMgr.controls.zoomBy(-2); },
            '-': function () { sceneMgr.controls.zoomBy(2); },
            '/': function () { setPanelVisible('left', true); if (searchInput) searchInput.focus(); },
            PageDown: function () { return learn.turn(1); },
            PageUp: function () { return learn.turn(-1); },
            '?': help.open,
            Escape: function (el) {
                if (popover.close(true) || learn.closeMenu(true)) return;
                if (el === searchInput && searchInput.value) { searchInput.value = ''; renderEquipmentTree(''); return; }
                if (tools.isWalking()) { tools.setWalk(false); return; }
                if (interactionMgr.getSelectedId()) { clearSelection(); return; }
                learn.tour.stop();
            }
        }, function () { return help.isOpen() || Boolean(document.querySelector('dialog[open]')); });

        // 最初に3D画面へ触れたら、操作の案内を消す
        const hint = $('viewport-hint');
        on(sceneMgr.renderer.domElement, 'pointerdown', function () { if (hint && !tools.isWalking()) hint.hidden = true; });

        setPanelVisible('left', !isNarrow());
        setPanelVisible('right', !isNarrow());
        setLineContext({ id: 'zrm', areas: AREAS, equipmentList: EQUIPMENT_LIST, equipmentMap: EQUIPMENT_MAP, cameraPresets: CAMERA_PRESETS, engine: simEngine });

        /** 再開に使う、今の視点と透過の設定 */
        function getViewState() {
            const see = {};
            Object.keys(SEE_THROUGH).forEach(function (k) { see[k] = Boolean(SEE_THROUGH[k].get()); });
            const follow = follower.isOn() ? 'weld' : (toggleFollow && toggleFollow.checked ? 'step' : null);
            return { view: currentView, see: see, follow: follow, pos: sceneMgr.camera.position.toArray(), target: sceneMgr.controls.target.toArray() };
        }
        function restoreViewState(v) {
            const known = goView(v.view);
            Object.keys(SEE_THROUGH).forEach(function (k) { if (SEE_THROUGH[k].get() !== v.see[k]) setSeeThrough(k, v.see[k], known); });
            if (v.pos && v.target) {
                if (known) sceneMgr.flyTo(v.pos, v.target, 1);
                else flyTo(v.pos, v.target, 1);
            }
            tools.clear();
            // パス数を選べるのはZRMだけ。ほかのラインの値を入れると欄が空になる
            if (passCountSelect && currentLineId === 'zrm') passCountSelect.value = String(simEngine.state.passCount);
            if (qualitySelect) qualitySelect.value = sceneMgr.pipeline.getQuality();
            updateUI();
        }
        /** 止まる前の「工程を追う」「溶接点を追う」を戻す。見学・学習の途中では、そちらの視点を使う */
        function restoreFollow(kind) {
            if (learn.tour.isOn()) return false;
            if (kind === 'weld') {
                setWeldFollow(true);
                if (toggleWeldFollow) toggleWeldFollow.checked = follower.isOn();
                return follower.isOn();
            }
            if (kind !== 'step' || !toggleFollow) return false;
            toggleFollow.checked = true;
            followStep();
            return true;
        }
        /** 画面上端の短い知らせ。文字として表示し、少したつと消える */
        const noticeEl = $('app-notice');
        let noticeTimer = 0;
        function showNotice(text) {
            if (!noticeEl) return;
            setText(noticeEl, String(text));
            noticeEl.hidden = false;
            clearTimeout(noticeTimer);
            noticeTimer = setTimeout(function () { noticeEl.hidden = true; }, 9000);
            if (qualitySelect) qualitySelect.value = sceneMgr.pipeline.getQuality();
        }

        function hideNotice() {
            clearTimeout(noticeTimer);
            if (noticeEl) noticeEl.hidden = true;
        }

        return {
            updateUI: updateUI,
            updateFollow: updateFollow,
            setWeldFollow: function (flag) { setWeldFollow(Boolean(flag)); if (toggleWeldFollow) toggleWeldFollow.checked = follower.isOn(); },
            isWeldFollow: follower.isOn,
            focus: focus,
            getViewState: getViewState,
            restoreViewState: restoreViewState,
            restoreFollow: restoreFollow,
            showNotice: showNotice,
            hideNotice: hideNotice,
            renderEquipmentTree: renderEquipmentTree,
            switchRightTab: switchRightTab,
            setLineContext: setLineContext,
            goView: goView,
            goElecRoom: elecBar.go,
            goStep: goStep,
            setPanelVisible: function (side, visible) { if (side === 'left' || side === 'right') setPanelVisible(side, Boolean(visible)); },
            viewTools: tools,
            learn: learn,
            theme: theme
        };
    }

    global.ZRM.createUIController = createUIController;
})(window);
