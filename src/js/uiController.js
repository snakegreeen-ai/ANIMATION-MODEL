/**
 * V2 UIコントローラー
 * ・69機器ツリー検索＆双方向選択
 * ・階層透過（1F床/電気室壁/ハウジング）＆ハウジング2パターン切替
 * ・対象機器の単独動作確認パネル（スライダー・プリセットボタン）
 * ・リアルタイム板形状（I-unit）プロファイルグラフ描画
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function createUIController(sceneMgr, initialEngine, interactionMgr) {
        let AREAS = global.ZRM.EQUIPMENT_AREAS;
        let EQUIPMENT_LIST = global.ZRM.EQUIPMENT_LIST;
        let EQUIPMENT_MAP = global.ZRM.EQUIPMENT_MAP;
        let CAMERA_PRESETS = global.ZRM.CAMERA_PRESETS;
        let simEngine = initialEngine;
        let currentLineId = 'zrm';

        const panelLeft = document.getElementById('panel-left');
        const leftPanelTitle = document.getElementById('left-panel-title');
        const passCountWrap = document.getElementById('pass-count-wrap');
        const zrmTogglesWrap = document.querySelectorAll('.zrm-only-toggle');
        const panelRight = document.getElementById('panel-right');
        const btnToggleLeft = document.getElementById('btn-toggle-left');
        const btnToggleRight = document.getElementById('btn-toggle-right');

        const treeContainer = document.getElementById('equipment-tree');
        const searchInput = document.getElementById('equipment-search');
        const clearSelectBtn = document.getElementById('btn-clear-selection');

        const tabBtnDetail = document.getElementById('tab-btn-detail');
        const tabBtnMonitor = document.getElementById('tab-btn-monitor');
        const tabDetail = document.getElementById('tab-detail');
        const tabMonitor = document.getElementById('tab-monitor');

        const detailContent = document.getElementById('detail-content');
        const btnPlayPause = document.getElementById('btn-play-pause');
        const btnReset = document.getElementById('btn-reset');
        const btnRollChange = document.getElementById('btn-roll-change');
        const speedSelect = document.getElementById('speed-select');
        const passCountSelect = document.getElementById('pass-count-select');
        const stepPillsEl = document.getElementById('step-pills');
        const stageLabelEl = document.getElementById('stage-label');
        const stageProgressBar = document.getElementById('stage-progress-bar');

        const toggleXray = document.getElementById('toggle-xray');
        const toggleFloor1 = document.getElementById('toggle-floor1');
        const toggleElec = document.getElementById('toggle-elec');
        const toggleSplitHousing = document.getElementById('toggle-split-housing');
        const toggleDim = document.getElementById('toggle-dim');
        const toggleLabels = document.getElementById('toggle-labels');
        const cameraPresetsEl = document.getElementById('camera-presets');

        const shapeCanvas = document.getElementById('shape-profile-canvas');
        const shapeCtx = shapeCanvas ? shapeCanvas.getContext('2d') : null;

        const monEls = {
            stage: document.getElementById('mon-stage'),
            pass: document.getElementById('mon-pass'),
            dir: document.getElementById('mon-dir'),
            speed: document.getElementById('mon-speed'),
            thickness: document.getElementById('mon-thickness'),
            reduction: document.getElementById('mon-reduction'),
            tension: document.getElementById('mon-tension'),
            force: document.getElementById('mon-force'),
            hydraulic: document.getElementById('mon-hydraulic'),
            coolant: document.getElementById('mon-coolant'),
            flatness: document.getElementById('mon-flatness'),
            coilPor: document.getElementById('mon-coil-por'),
            coilLtr: document.getElementById('mon-coil-ltr'),
            coilRtr: document.getElementById('mon-coil-rtr'),
            activeList: document.getElementById('mon-active-equipment')
        };

        // ------------------------------------------------------------
        // 1. 機械名称ツリー構築＆検索
        // ------------------------------------------------------------
        let itemButtonMap = {};

        function renderEquipmentTree(filterText) {
            if (!treeContainer) return;
            itemButtonMap = {};
            const query = String(filterText || '').trim().toLowerCase();
            treeContainer.innerHTML = '';
            let totalMatched = 0;

            AREAS.forEach(function (area) {
                const items = EQUIPMENT_LIST.filter(function (eq) {
                    if (eq.areaId !== area.id) return false;
                    if (!query) return true;
                    return (
                        eq.name.toLowerCase().indexOf(query) !== -1 ||
                        eq.enName.toLowerCase().indexOf(query) !== -1 ||
                        eq.shortName.toLowerCase().indexOf(query) !== -1 ||
                        eq.description.toLowerCase().indexOf(query) !== -1
                    );
                });

                if (items.length === 0) return;
                totalMatched += items.length;

                const groupEl = document.createElement('div');
                groupEl.className = 'tree-group';

                const headerEl = document.createElement('button');
                headerEl.type = 'button';
                headerEl.className = 'tree-group-header';
                headerEl.innerHTML =
                    '<span class="area-dot" style="background:' + area.color + '"></span>' +
                    '<span class="area-title">' + escapeHtml(area.name) + '</span>' +
                    '<span class="area-count">' + items.length + '</span>';

                const listEl = document.createElement('div');
                listEl.className = 'tree-group-list';
                headerEl.addEventListener('click', function () {
                    listEl.classList.toggle('is-collapsed');
                });

                items.forEach(function (eq) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'tree-item';
                    btn.dataset.eqId = eq.id;
                    if (interactionMgr.getSelectedId() === eq.id) {
                        btn.classList.add('is-selected');
                    }
                    btn.innerHTML =
                        '<span class="run-dot" title="稼働状態"></span>' +
                        '<span class="item-name">' + escapeHtml(eq.name) + '</span>' +
                        (eq.actions && eq.actions.length ? '<span class="item-act-badge" title="単独動作確認対応">⚙</span>' : '');
                    btn.addEventListener('click', function () {
                        interactionMgr.selectEquipment(eq.id, true);
                    });
                    listEl.appendChild(btn);
                    itemButtonMap[eq.id] = btn;
                });

                groupEl.appendChild(headerEl);
                groupEl.appendChild(listEl);
                treeContainer.appendChild(groupEl);
            });

            if (totalMatched === 0) {
                const empty = document.createElement('div');
                empty.className = 'tree-empty';
                empty.textContent = '該当する機器が見つかりませんでした。';
                treeContainer.appendChild(empty);
            }
        }

        if (searchInput) {
            searchInput.addEventListener('input', function () {
                renderEquipmentTree(searchInput.value);
            });
        }

        if (clearSelectBtn) {
            clearSelectBtn.addEventListener('click', function () {
                interactionMgr.selectEquipment(null, false);
                const ov = CAMERA_PRESETS.overview;
                sceneMgr.flyTo(ov.pos, ov.target, 700);
            });
        }

        // ------------------------------------------------------------
        // 2. 右パネルタブ＆機器詳細＋単独動作確認パネル
        // ------------------------------------------------------------
        function switchRightTab(tabName) {
            const isDetail = tabName === 'detail';
            if (tabBtnDetail) tabBtnDetail.classList.toggle('is-active', isDetail);
            if (tabBtnMonitor) tabBtnMonitor.classList.toggle('is-active', !isDetail);
            if (tabDetail) tabDetail.classList.toggle('is-active', isDetail);
            if (tabMonitor) tabMonitor.classList.toggle('is-active', !isDetail);
        }

        if (tabBtnDetail) tabBtnDetail.addEventListener('click', function () { switchRightTab('detail'); });
        if (tabBtnMonitor) tabBtnMonitor.addEventListener('click', function () { switchRightTab('monitor'); });

        function renderEquipmentDetail(eq) {
            if (!detailContent) return;
            if (!eq) {
                detailContent.innerHTML =
                    '<div class="detail-placeholder">' +
                    '<p class="placeholder-title">機器が未選択です</p>' +
                    '<p>左側の「機械名称一覧」または3Dモデルから機器を選択すると、カメラが自動フォーカスし詳細諸元を表示します。</p>' +
                    '<p class="placeholder-hint">⚙ マーク付きの機器を選択すると、このパネルに「単独動作確認」スライダー＆ボタンが表示され、開閉・進退・拡縮・シフトを個別に確認できます。</p>' +
                    '</div>';
                return;
            }

            const areaObj = AREAS.find(function (a) { return a.id === eq.areaId; });
            const activeList = simEngine.state.telemetry.activeEquipment || [];
            const isRunning = activeList.indexOf(eq.id) !== -1;

            let specsHtml = '';
            (eq.specs || []).forEach(function (sp) {
                specsHtml += '<tr><th>' + escapeHtml(sp.label) + '</th><td>' + escapeHtml(sp.value) + '</td></tr>';
            });

            detailContent.innerHTML =
                '<div class="detail-header">' +
                '  <div class="detail-area-badge" style="border-color:' + (areaObj ? areaObj.color : '#38bdf8') + '">' +
                escapeHtml(areaObj ? areaObj.name : eq.areaId) +
                '  </div>' +
                '  <span class="status-pill ' + (isRunning ? 'is-running' : 'is-standby') + '">' +
                (isRunning ? '● 稼働中' : '○ 待機中') +
                '  </span>' +
                '</div>' +
                '<h2 class="detail-name">' + escapeHtml(eq.name) + '</h2>' +
                '<div class="detail-en">' + escapeHtml(eq.enName) + '</div>' +
                '<p class="detail-desc">' + escapeHtml(eq.description) + '</p>' +
                '<div id="detail-actions-mount"></div>' +
                '<div class="detail-section-title">主要諸元・機能仕様</div>' +
                '<table class="spec-table"><tbody>' + specsHtml + '</tbody></table>' +
                '<div class="detail-actions">' +
                '  <button type="button" id="btn-refocus-eq" class="btn-secondary">この機器へ再フォーカス</button>' +
                '</div>';

            const refocusBtn = document.getElementById('btn-refocus-eq');
            if (refocusBtn) {
                refocusBtn.addEventListener('click', function () {
                    sceneMgr.flyTo(eq.cameraPos, eq.cameraTarget, 650);
                });
            }

            // 単独動作確認コントロール描画
            const actionsMount = document.getElementById('detail-actions-mount');
            if (actionsMount && Array.isArray(eq.actions) && eq.actions.length > 0) {
                const box = document.createElement('div');
                box.className = 'standalone-box';

                const titleRow = document.createElement('div');
                titleRow.className = 'standalone-header';
                titleRow.innerHTML = '<span>⚙ 単独動作確認（操作時は自動停止）</span>';
                const resetOvBtn = document.createElement('button');
                resetOvBtn.type = 'button';
                resetOvBtn.className = 'btn-ghost-sm';
                resetOvBtn.textContent = '単独操作解除';
                resetOvBtn.addEventListener('click', function () {
                    simEngine.clearManualOverrides();
                    renderEquipmentDetail(eq);
                });
                titleRow.appendChild(resetOvBtn);
                box.appendChild(titleRow);

                eq.actions.forEach(function (act) {
                    const row = document.createElement('div');
                    row.className = 'standalone-control-row';

                    const currentVal = act.key === 'housingType'
                        ? simEngine.state.housingType
                        : (simEngine.state.manualOverrides[act.key] !== undefined ? simEngine.state.manualOverrides[act.key] : 0);

                    const labelLine = document.createElement('div');
                    labelLine.className = 'standalone-label-line';
                    const lbl = document.createElement('span');
                    lbl.textContent = act.label;
                    const valDisp = document.createElement('strong');
                    valDisp.textContent = Number(currentVal).toFixed(act.step >= 1 ? 0 : 2);
                    labelLine.appendChild(lbl);
                    labelLine.appendChild(valDisp);
                    row.appendChild(labelLine);

                    const slider = document.createElement('input');
                    slider.type = 'range';
                    slider.className = 'standalone-slider';
                    slider.min = String(act.min);
                    slider.max = String(act.max);
                    slider.step = String(act.step);
                    slider.value = String(currentVal);
                    slider.addEventListener('input', function () {
                        const v = Number(slider.value);
                        valDisp.textContent = v.toFixed(act.step >= 1 ? 0 : 2);
                        simEngine.setManualOverride(act.key, v);
                        if (act.key === 'housingType' && toggleSplitHousing) {
                            toggleSplitHousing.checked = v >= 0.5;
                        }
                    });
                    row.appendChild(slider);

                    if (Array.isArray(act.presets) && act.presets.length > 0) {
                        const presetWrap = document.createElement('div');
                        presetWrap.className = 'standalone-presets';
                        act.presets.forEach(function (pr) {
                            const pBtn = document.createElement('button');
                            pBtn.type = 'button';
                            pBtn.className = 'btn-mini-preset';
                            pBtn.textContent = pr.name;
                            pBtn.addEventListener('click', function () {
                                slider.value = String(pr.value);
                                valDisp.textContent = Number(pr.value).toFixed(act.step >= 1 ? 0 : 2);
                                simEngine.setManualOverride(act.key, pr.value);
                                if (act.key === 'housingType' && toggleSplitHousing) {
                                    toggleSplitHousing.checked = pr.value >= 0.5;
                                }
                            });
                            presetWrap.appendChild(pBtn);
                        });
                        row.appendChild(presetWrap);
                    }

                    box.appendChild(row);
                });

                actionsMount.appendChild(box);
            }
        }

        interactionMgr.onSelect(function (eq, flags) {
            Object.keys(itemButtonMap).forEach(function (id) {
                itemButtonMap[id].classList.toggle('is-selected', Boolean(eq && eq.id === id));
            });
            if (eq && itemButtonMap[eq.id]) {
                itemButtonMap[eq.id].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
            if (flags) {
                if (toggleXray) toggleXray.checked = Boolean(flags.housingTransparent);
                if (toggleFloor1) toggleFloor1.checked = Boolean(flags.floor1Transparent);
                if (toggleElec) toggleElec.checked = Boolean(flags.elecWallTransparent);
            }
            renderEquipmentDetail(eq);
            if (eq) {
                switchRightTab('detail');
                if (window.innerWidth < 1120 && panelRight && panelRight.classList.contains('is-hidden')) {
                    setPanelVisible(panelRight, btnToggleRight, true);
                }
            }
        });

        // ------------------------------------------------------------
        // 3. カメラプリセット＆表示トグル
        // ------------------------------------------------------------
        function renderCameraPresets() {
            if (!cameraPresetsEl) return;
            cameraPresetsEl.innerHTML = '';
            Object.keys(CAMERA_PRESETS).forEach(function (key) {
                const preset = CAMERA_PRESETS[key];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn-preset';
                btn.textContent = preset.name;
                btn.addEventListener('click', function () {
                    if (key === 'mill_cluster' || key === 'tcm_6hi') {
                        interactionMgr.setHousingTransparent(true);
                        if (toggleXray) toggleXray.checked = true;
                    } else if (key === 'basement' || key === 'basement_coolant') {
                        interactionMgr.setFloor1Transparent(true);
                        if (toggleFloor1) toggleFloor1.checked = true;
                    } else if (key === 'electrical') {
                        interactionMgr.setElecWallTransparent(true);
                        if (toggleElec) toggleElec.checked = true;
                    }
                    sceneMgr.flyTo(preset.pos, preset.target, 750);
                });
                cameraPresetsEl.appendChild(btn);
            });
        }
        renderCameraPresets();

        if (toggleXray) {
            toggleXray.addEventListener('change', function () {
                interactionMgr.setHousingTransparent(toggleXray.checked);
            });
        }
        if (toggleFloor1) {
            toggleFloor1.addEventListener('change', function () {
                interactionMgr.setFloor1Transparent(toggleFloor1.checked);
            });
        }
        if (toggleElec) {
            toggleElec.addEventListener('change', function () {
                interactionMgr.setElecWallTransparent(toggleElec.checked);
            });
        }
        if (toggleSplitHousing) {
            toggleSplitHousing.addEventListener('change', function () {
                simEngine.setHousingType(toggleSplitHousing.checked);
                const selId = interactionMgr.getSelectedId();
                if (selId === 'mill_housing') {
                    renderEquipmentDetail(EQUIPMENT_MAP.mill_housing);
                }
            });
        }
        if (toggleDim) {
            toggleDim.checked = true;
            toggleDim.addEventListener('change', function () {
                interactionMgr.setDimOthers(toggleDim.checked);
            });
        }
        if (toggleLabels) {
            toggleLabels.checked = false;
            toggleLabels.addEventListener('change', function () {
                interactionMgr.setShowLabels(toggleLabels.checked);
            });
        }

        // ------------------------------------------------------------
        // 4. 下部フローコントロール
        // ------------------------------------------------------------
        function renderStepPills() {
            if (!stepPillsEl) return;
            stepPillsEl.innerHTML = '';
            const st = simEngine.state;
            st.steps.forEach(function (step, idx) {
                const pill = document.createElement('button');
                pill.type = 'button';
                pill.className = 'step-pill';
                pill.textContent = step.shortLabel;
                pill.title = step.label;
                pill.dataset.stepIndex = String(idx);
                pill.addEventListener('click', function () {
                    simEngine.jumpToStep(idx);
                    simEngine.setPlaying(true);
                    updateUI();
                });
                stepPillsEl.appendChild(pill);
            });
        }

        if (btnPlayPause) {
            btnPlayPause.addEventListener('click', function () {
                if (!simEngine.state.isPlaying && Object.keys(simEngine.state.manualOverrides).length > 0) {
                    simEngine.clearManualOverrides();
                }
                simEngine.togglePlay();
                updateUI();
            });
        }
        if (btnReset) {
            btnReset.addEventListener('click', function () {
                simEngine.reset();
                renderStepPills();
                updateUI();
            });
        }
        if (btnRollChange) {
            btnRollChange.addEventListener('click', function () {
                if (typeof simEngine.startRollChange !== 'function') return;
                simEngine.startRollChange();
                renderStepPills();
                if (currentLineId === 'zrm') {
                    interactionMgr.setHousingTransparent(true);
                    if (toggleXray) toggleXray.checked = true;
                    const rcCam = CAMERA_PRESETS.roll_change;
                    if (rcCam) sceneMgr.flyTo(rcCam.pos, rcCam.target, 800);
                } else {
                    sceneMgr.flyTo([42.5, 5.4, 13.8], [37.0, 1.6, 5.2], 800);
                }
                switchRightTab('monitor');
                updateUI();
            });
        }
        if (speedSelect) {
            speedSelect.addEventListener('change', function () {
                simEngine.setSpeedMultiplier(Number(speedSelect.value));
            });
        }
        const togglePltcmRepeat = document.getElementById('toggle-pltcm-repeat');
        const pltcmRepeatWrap = document.getElementById('pltcm-repeat-wrap');
        const togglePltcmSample = document.getElementById('toggle-pltcm-sample');
        const pltcmSampleWrap = document.getElementById('pltcm-sample-wrap');
        if (togglePltcmRepeat) {
            togglePltcmRepeat.addEventListener('change', function () {
                if (typeof simEngine.setContinuousRepeat === 'function') {
                    simEngine.setContinuousRepeat(togglePltcmRepeat.checked);
                }
            });
        }
        if (togglePltcmSample) {
            togglePltcmSample.addEventListener('change', function () {
                if (typeof simEngine.setSamplingInspectionMode === 'function') {
                    simEngine.setSamplingInspectionMode(togglePltcmSample.checked);
                }
            });
        }
        if (passCountSelect) {
            passCountSelect.addEventListener('change', function () {
                simEngine.setPassCount(Number(passCountSelect.value));
                renderStepPills();
                updateUI();
            });
        }

        function handleEngineStateChange() {
            if (stepPillsEl && simEngine && simEngine.state && stepPillsEl.children.length !== simEngine.state.steps.length) {
                renderStepPills();
            }
            updateUI();
        }
        simEngine.onStateChange(handleEngineStateChange);

        // ------------------------------------------------------------
        // 5. 板形状プロファイル Canvas 描画
        // ------------------------------------------------------------
        function drawShapeChart(profile) {
            if (!shapeCtx || !shapeCanvas || !Array.isArray(profile) || profile.length === 0) return;
            const w = shapeCanvas.width;
            const h = shapeCanvas.height;
            const midY = h * 0.5;

            shapeCtx.clearRect(0, 0, w, h);
            shapeCtx.fillStyle = '#0b111e';
            shapeCtx.fillRect(0, 0, w, h);

            // ゼロ基準線（平坦目標）＆±10 I 許容枠
            shapeCtx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
            shapeCtx.setLineDash([4, 3]);
            shapeCtx.beginPath();
            shapeCtx.moveTo(0, midY);
            shapeCtx.lineTo(w, midY);
            shapeCtx.stroke();
            shapeCtx.setLineDash([]);

            // 波形ライン
            shapeCtx.strokeStyle = '#38bdf8';
            shapeCtx.lineWidth = 2.2;
            shapeCtx.beginPath();
            for (let i = 0; i < profile.length; i++) {
                const x = (i / (profile.length - 1)) * (w - 16) + 8;
                const y = midY - Math.max(-18, Math.min(18, profile[i])) * ((h * 0.42) / 18);
                if (i === 0) shapeCtx.moveTo(x, y);
                else shapeCtx.lineTo(x, y);
            }
            shapeCtx.stroke();

            // 端点ラベル
            shapeCtx.fillStyle = '#64748b';
            shapeCtx.font = '10px sans-serif';
            shapeCtx.fillText('操作側端', 6, 12);
            shapeCtx.fillText('駆動側端', w - 48, 12);
        }

        // ------------------------------------------------------------
        // 6. リアルタイム運転モニタ＆稼働機器ハイライト更新
        // ------------------------------------------------------------
        let lastActiveKey = '';

        function updateUI() {
            const st = simEngine.state;
            const tel = st.telemetry;

            if (btnPlayPause) {
                btnPlayPause.textContent = st.isPlaying ? '⏸ 一時停止' : '▶ 自動再生';
                btnPlayPause.classList.toggle('is-playing', st.isPlaying);
            }
            if (btnRollChange) {
                btnRollChange.classList.toggle('is-active', st.mode === 'roll_change');
            }
            if (stageLabelEl) {
                stageLabelEl.textContent = Object.keys(st.manualOverrides).length > 0
                    ? '⚙ 機器単独動作確認モード（自動フロー一時停止中）'
                    : tel.stageLabel;
            }
            if (stageProgressBar) {
                stageProgressBar.style.width = tel.progressPct + '%';
            }

            if (stepPillsEl) {
                const pills = stepPillsEl.querySelectorAll('.step-pill');
                pills.forEach(function (p, i) {
                    p.classList.toggle('is-active', st.mode === 'rolling' && i === st.stepIndex);
                    p.classList.toggle('is-done', st.mode === 'rolling' && i < st.stepIndex);
                });
            }

            if (monEls.stage) monEls.stage.textContent = tel.stepShortLabel || '-';
            if (monEls.pass) monEls.pass.textContent = tel.currentPass > 0 ? ('Pass ' + tel.currentPass + ' / ' + tel.totalPasses) : '待機 / 搬送';
            if (monEls.dir) monEls.dir.textContent = tel.directionText;
            if (monEls.speed) monEls.speed.textContent = tel.lineSpeedMpm + ' m/min';
            if (monEls.thickness) monEls.thickness.textContent = tel.hInMm.toFixed(2) + ' → ' + tel.hOutMm.toFixed(2) + ' mm';
            if (monEls.reduction) monEls.reduction.textContent = tel.reductionPct.toFixed(1) + ' %';
            if (monEls.tension) monEls.tension.textContent = '入 ' + tel.tensionInKn + ' / 出 ' + tel.tensionOutKn + ' kN';
            if (monEls.force) monEls.force.textContent = tel.rollingForceKn.toLocaleString() + ' kN';
            if (monEls.hydraulic) monEls.hydraulic.textContent = tel.hydraulicMpa.toFixed(1) + ' MPa';
            if (monEls.coolant) monEls.coolant.textContent = tel.coolantLpm.toLocaleString() + ' L/min';
            if (monEls.flatness) monEls.flatness.textContent = tel.flatnessLabel;
            if (monEls.coilPor) monEls.coilPor.textContent = tel.porRadiusMm > 0 ? ('φ' + tel.porRadiusMm + ' mm') : '空';
            if (monEls.coilLtr) monEls.coilLtr.textContent = tel.ltrRadiusMm > 0 ? ('φ' + tel.ltrRadiusMm + ' mm') : '空';
            if (monEls.coilRtr) monEls.coilRtr.textContent = tel.rtrRadiusMm > 0 ? ('φ' + tel.rtrRadiusMm + ' mm') : '空';

            drawShapeChart(tel.shapeProfile);

            const activeKey = (tel.activeEquipment || []).join(',');
            if (activeKey !== lastActiveKey) {
                lastActiveKey = activeKey;
                const activeSet = {};
                (tel.activeEquipment || []).forEach(function (id) { activeSet[id] = true; });

                Object.keys(itemButtonMap).forEach(function (id) {
                    itemButtonMap[id].classList.toggle('is-running', Boolean(activeSet[id]));
                });

                if (monEls.activeList) {
                    monEls.activeList.innerHTML = '';
                    (tel.activeEquipment || []).forEach(function (id) {
                        const eq = EQUIPMENT_MAP[id];
                        if (!eq) return;
                        const chip = document.createElement('button');
                        chip.type = 'button';
                        chip.className = 'active-chip';
                        chip.textContent = eq.shortName;
                        chip.addEventListener('click', function () {
                            interactionMgr.selectEquipment(eq.id, true);
                        });
                        monEls.activeList.appendChild(chip);
                    });
                }
            }
        }

        function escapeHtml(str) {
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        function setPanelVisible(panelEl, btnEl, visible) {
            if (!panelEl || !btnEl) return;
            panelEl.classList.toggle('is-hidden', !visible);
            btnEl.classList.toggle('is-active', visible);
            sceneMgr.resize();
        }

        if (btnToggleLeft && panelLeft) {
            btnToggleLeft.addEventListener('click', function () {
                setPanelVisible(panelLeft, btnToggleLeft, panelLeft.classList.contains('is-hidden'));
            });
        }
        if (btnToggleRight && panelRight) {
            btnToggleRight.addEventListener('click', function () {
                setPanelVisible(panelRight, btnToggleRight, panelRight.classList.contains('is-hidden'));
            });
        }
        if (window.innerWidth < 1050) {
            setPanelVisible(panelLeft, btnToggleLeft, false);
            setPanelVisible(panelRight, btnToggleRight, false);
        }

        function setLineContext(ctx) {
            currentLineId = ctx.id;
            AREAS = ctx.areas;
            EQUIPMENT_LIST = ctx.equipmentList;
            EQUIPMENT_MAP = ctx.equipmentMap;
            CAMERA_PRESETS = ctx.cameraPresets;
            simEngine = ctx.engine;
            if (!simEngine._uiWired) {
                simEngine._uiWired = true;
                simEngine.onStateChange(handleEngineStateChange);
            }

            const isZrm = currentLineId === 'zrm';
            if (leftPanelTitle) {
                leftPanelTitle.textContent = '機械名称一覧（' + EQUIPMENT_LIST.length + '機器）';
            }
            if (btnRollChange) btnRollChange.style.display = (isZrm || currentLineId === 'pltcm') ? '' : 'none';
            if (passCountWrap) passCountWrap.style.display = isZrm ? '' : 'none';
            if (pltcmRepeatWrap) pltcmRepeatWrap.style.display = isZrm ? 'none' : '';
            if (pltcmSampleWrap) pltcmSampleWrap.style.display = isZrm ? 'none' : '';
            if (togglePltcmRepeat && typeof simEngine.setContinuousRepeat === 'function') {
                togglePltcmRepeat.checked = Boolean(simEngine.state.continuousRepeat);
            }
            if (togglePltcmSample && typeof simEngine.setSamplingInspectionMode === 'function') {
                togglePltcmSample.checked = Boolean(simEngine.state.forceSamplingInspection);
            }
            zrmTogglesWrap.forEach(function (el) {
                el.style.display = isZrm ? '' : 'none';
            });

            if (searchInput) searchInput.value = '';
            if (speedSelect) speedSelect.value = String(simEngine.state.speedMultiplier);
            lastActiveKey = '';

            renderEquipmentTree('');
            renderCameraPresets();
            renderStepPills();
            renderEquipmentDetail(null);
            switchRightTab('monitor');
            updateUI();
            if (CAMERA_PRESETS.overview) {
                sceneMgr.flyTo(CAMERA_PRESETS.overview.pos, CAMERA_PRESETS.overview.target, 700);
            }
        }

        renderEquipmentTree('');
        renderStepPills();
        renderEquipmentDetail(null);
        switchRightTab('monitor');
        updateUI();

        return {
            updateUI: updateUI,
            renderEquipmentTree: renderEquipmentTree,
            switchRightTab: switchRightTab,
            setLineContext: setLineContext
        };
    }

    global.ZRM.createUIController = createUIController;
})(window);
