/**
 * 鉄鋼ライン 3Dシミュレーター（製銑・製鋼／熱延／PLTCM／ZRM／CGL） エントリーポイント
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function showFatalError(message) {
        const viewport = document.getElementById('viewport-container');
        if (!viewport) return;
        viewport.innerHTML =
            '<div class="webgl-fallback">' +
            '  <h2>3Dビューを初期化できませんでした</h2>' +
            '  <p class="webgl-fallback-detail"></p>' +
            '  <p>WebGL対応ブラウザ（Chrome / Edge / Firefox等）で開いているかご確認ください。直前まで動いていた場合は、少し待ってから再読込すると続きから再開します。</p>' +
            '</div>';
        // 詳細はHTMLとして解釈させず、文字としてだけ表示する
        viewport.querySelector('.webgl-fallback-detail').textContent = String(message);
    }

    /** 表示中のラインを、このタブの間だけ覚えておく（端末には残さない・ライン名以外は保存しない） */
    const KEY = 'steelLineSim.line';
    const LINE_IDS = Object.freeze(['zrm', 'pltcm', 'cgl', 'steel', 'hsm']);
    global.ZRM.lineMemory = Object.freeze({
        load: function () {
            try {
                const v = global.sessionStorage.getItem(KEY);
                return LINE_IDS.indexOf(v) !== -1 ? v : null;
            } catch (e) { return null; }
        },
        save: function (id) {
            try { global.sessionStorage.setItem(KEY, id); } catch (e) { /* 保存できない環境でも動作は続ける */ }
        }
    });

    /**
     * ラインの表示・非表示。隠したラインは位置の計算も止める
     * （V28 5ラインを開いた後は、1コマのCPU時間の大半を占めていた。シーンの matrixAutoUpdate を切っていないと効かない）。
     * 表示する時は、続けて呼ぶ setCullingScope が全部品の位置を計算し直す
     */
    function showRoot(root, flag) {
        root.visible = flag;
        root.matrixWorldAutoUpdate = flag;
    }

    function bootApp() {
        const container = document.getElementById('viewport-container');
        const labelLayer = document.getElementById('label-3d-layer');

        let sceneMgr;
        try {
            sceneMgr = global.ZRM.createSceneManager(container);
        } catch (err) {
            showFatalError(err.message);
            return;
        }

        const Z = global.ZRM;
        // 前に止まっていたら、部品を送り込む前に画質を下げる（後から下げると、描画の準備が二度手間になる）
        const R = Z.sessionResume;
        const run = R.createRunGuard();
        const saved = R.load();
        const away = Z.stopLog.createAwayWatch();
        const trace = Z.reloadTrace.take();                 // 前のページが閉じる直前の操作
        const inputs = Z.reloadTrace.createWatch(window);
        const place = function () { return saved ? { line: saved.line, step: saved.step } : {}; };
        const discarded = document.wasDiscarded === true;
        if (discarded) Z.stopLog.add(Object.assign({ kind: 'discard' }, place()));
        else if (run.crashed) Z.stopLog.add(Object.assign({ kind: 'crash' }, place()));
        else if (saved) {
            const nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
            Z.stopLog.add(Object.assign({ kind: 'reopen', how: nav ? nav.type : null, tour: Boolean(saved.learn && saved.learn.tour), by: trace.by, idle: trace.idle }, place()));
        }
        if (saved && saved.quality) sceneMgr.pipeline.setQuality(saved.quality, true);
        const lowered = run.crashed && sceneMgr.pipeline.lowerQuality();
        const sharedMats = Z.createMaterials();
        const mats = Z.createLinePaints(sharedMats, 'zrm');     // ここから先は ZRM の塗装色
        // ラインごとに1つの親へまとめる。工程側が部品の表示・非表示を変えても、他ラインの画面には現れない
        const zrmRoot = new THREE.Group();
        zrmRoot.name = 'ZRM_Root';
        sceneMgr.scene.add(zrmRoot);
        const buildingModel = Z.buildBuildingAndFloors(zrmRoot, mats);
        const millModel = Z.buildMillStand(zrmRoot, mats);
        const models = {
            root: zrmRoot,
            building: buildingModel,
            mill: millModel,
            entryAndReels: Z.buildEntryAndReels(zrmRoot, mats),
            rollChanger: Z.buildRollChanger(zrmRoot, mats),
            drive: Z.buildDriveSystem(zrmRoot, mats),
            utility: Z.buildUtilitySystems(zrmRoot, mats),
            coilAndStrip: Z.buildCoilAndStrip(zrmRoot, mats),
            logistics: Z.buildZrmLogistics(zrmRoot, mats),
            details: Z.buildZrmDetails(zrmRoot, mats, millModel),
            fluid: Z.buildZrmFluidPower(zrmRoot, mats),
            motorLube: Z.buildZrmMotorLube(zrmRoot, mats),
            facility: Z.buildZrmFacility(zrmRoot, mats),
            interleave: Z.buildZrmInterleave(zrmRoot, mats),
            signal: Z.buildZrmSignalLamps(zrmRoot, mats),
            pendants: Z.buildZrmPendants(zrmRoot, mats),
            porPanel: Z.buildZrmPorPanel(zrmRoot, mats),
            elec: Z.buildElecRooms(zrmRoot, mats, 'zrm', Z.ZRM_LAYOUT)
        };
        models.reelPhoto = Z.createReelPhotoCells(zrmRoot, mats, {
            id: 'zrm_por_photo', x: Z.ZRM_LAYOUT.POR_X, reelY: Z.ZRM_LAYOUT.REEL_Y, r: Z.ZRM_LAYOUT.COIL_R, width: 1.24,
            zHeight: Z.ZRM_LAYOUT.REEL_PHOTO.height, zWidth: Z.ZRM_LAYOUT.REEL_PHOTO.width, coil: models.coilAndStrip.entryTransferCoil
        });
        models.stripBreak = Z.createStripBreak(zrmRoot, mats, {
            line: 'zrm', thick: Z.ZRM_LAYOUT.STRIP_HT * 2, mirror: true, path: [[0, Z.ZRM_LAYOUT.PASS_Y], [Z.ZRM_LAYOUT.DEFLECTOR_X, Z.ZRM_LAYOUT.PASS_Y]]
        });
        Z.operatorRooms.addFiberRoutes(zrmRoot, Z.ZRM_LAYOUT, 'zrm');
        Z.addFieldPanels(zrmRoot, Z.ZRM_LAYOUT, 'zrm');
        buildingModel.setElecWallTransparent = models.elec.setWallTransparent;

        const pltcmModel = Z.buildPltcmLine(sceneMgr.scene, Z.createLinePaints(sharedMats, 'pltcm'));
        showRoot(pltcmModel.root, false);
        Z.trimShadowCasters(sceneMgr.scene, 0.07);

        const simEngine = Z.createSimulationEngine(models);
        const pltcmEngine = Z.createPltcmEngine(pltcmModel);
        pltcmEngine.setPlaying(false);
        const interactionMgr = Z.createInteractionManager(sceneMgr, millModel, buildingModel, labelLayer);
        interactionMgr.addLineModel(pltcmModel);
        interactionMgr.setElecRooms(models.elec);
        const uiCtrl = Z.createUIController(sceneMgr, simEngine, interactionMgr);

        // ------------------------------------------------------------
        // ライン定義（表示名・機器データ・3Dモデル・エンジン）
        // ------------------------------------------------------------
        /** 初めて選ばれた時に構築するライン（起動時間を延ばさない）。names は [モデル, エンジン] の公開名 */
        function lazyLine(def, buildLine, createEngine, names) {
            return Object.assign({ root: null, engine: null, facility: null, elec: null, enclosure: null }, def, {
                build: function () {
                    const model = buildLine(sceneMgr.scene, Z.createLinePaints(sharedMats, this.id));
                    Z.trimShadowCasters(model.root, 0.07);
                    this.root = model.root;
                    this.facility = model.facility;
                    this.elec = model.elec;
                    this.getGlow = model.getGlow;
                    interactionMgr.addLineModel(model);
                    this.engine = createEngine(model);
                    Z.app[names[0]] = model;
                    Z.app[names[1]] = this.engine;
                }
            });
        }
        const LINES = {
            zrm: {
                title: '冷間圧延 20段リバースミル（ZRM）', root: zrmRoot, engine: simEngine,
                facility: { updateView: function (camera) { models.facility.updateView(camera); buildingModel.updateView(camera); } }, elec: models.elec, enclosure: null,
                areas: Z.EQUIPMENT_AREAS, list: Z.EQUIPMENT_LIST, map: Z.EQUIPMENT_MAP, cameras: Z.CAMERA_PRESETS
            },
            pltcm: {
                title: '酸洗・タンデム冷間圧延ライン（PLTCM）', root: pltcmModel.root, engine: pltcmEngine, facility: pltcmModel.facility, elec: pltcmModel.elec, getGlow: pltcmModel.getGlow, enclosure: pltcmModel.getClosedEnclosure,
                areas: Z.PLTCM_AREAS, list: Z.PLTCM_EQUIPMENT_LIST, map: Z.PLTCM_EQUIPMENT_MAP, cameras: Z.PLTCM_CAMERA_PRESETS
            },
            cgl: lazyLine({
                id: 'cgl',
                title: '連続溶融亜鉛めっきライン（CGL）', areas: Z.CGL_AREAS, list: Z.CGL_EQUIPMENT_LIST, map: Z.CGL_EQUIPMENT_MAP, cameras: Z.CGL_CAMERA_PRESETS
            }, Z.buildCglLine, Z.createCglEngine, ['cglModel', 'cglEngine']),
            steel: lazyLine({
                id: 'steel',
                title: '製銑・製鋼ライン（コークス炉〜連続鋳造）', areas: Z.STEEL_AREAS, list: Z.STEEL_EQUIPMENT_LIST, map: Z.STEEL_EQUIPMENT_MAP, cameras: Z.STEEL_CAMERA_PRESETS
            }, Z.buildSteelLine, Z.createSteelEngine, ['steelModel', 'steelEngine']),
            hsm: lazyLine({
                id: 'hsm',
                title: '熱間圧延ライン（熱延）', areas: Z.HSM_AREAS, list: Z.HSM_EQUIPMENT_LIST, map: Z.HSM_EQUIPMENT_MAP, cameras: Z.HSM_CAMERA_PRESETS
            }, Z.buildHsmLine, Z.createHsmEngine, ['hsmModel', 'hsmEngine'])
        };
        let activeLineId = 'zrm';
        let active = LINES.zrm;
        const reopened = Boolean(saved) && !discarded && !run.crashed;      // 止まった記録が無いのに、ページが読み直された
        let prepareKnown = true;            // 次の描画の準備が、起動・ラインの切替・描画装置の復帰によるものか
        let previousId = null;              // すぐ戻ることが多い、1つ前のライン

        function switchLine(lineId) {
            if (typeof lineId !== 'string' || !Object.prototype.hasOwnProperty.call(LINES, lineId)) return false;
            const next = LINES[lineId];
            if (!next.engine) next.build();
            Object.keys(LINES).forEach(function (k) {
                if (LINES[k].engine) LINES[k].engine.setPlaying(false);
                if (LINES[k].root) showRoot(LINES[k].root, k === lineId);
            });
            if (lineId !== activeLineId) {
                previousId = activeLineId;
                // 今と1つ前のラインだけを描画装置に残す。ほかのラインの分は手放し、戻った時に送り直す
                const keep = [next.root, LINES[previousId].root];
                const away = Object.keys(LINES).map(function (k) { return LINES[k].root; }).filter(function (r) { return r && keep.indexOf(r) === -1; });
                sceneMgr.preparer.release(Z.listGpu(away, keep));
                sceneMgr.preparer.forget(away);
            }
            activeLineId = lineId;
            active = next;
            sceneMgr.setLineLighting(lineId);
            document.querySelectorAll('.btn-line').forEach(function (btn) {
                const on = btn.dataset.line === lineId;
                btn.classList.toggle('is-active', on);
                btn.setAttribute('aria-pressed', String(on));
            });
            const mainTitleEl = document.getElementById('app-main-title');
            if (mainTitleEl) mainTitleEl.textContent = next.title;
            document.title = next.title + ' 3Dシミュレーター';
            interactionMgr.setElecRooms(next.elec);
            interactionMgr.setLineCatalog(next.list, next.map);
            uiCtrl.setLineContext({ id: lineId, areas: next.areas, equipmentList: next.list, equipmentMap: next.map, cameraPresets: next.cameras, engine: next.engine });
            next.engine.setPlaying(true);
            sceneMgr.setCullingScope(next.enclosure);
            prepareKnown = true;
            sceneMgr.preparer.start();
            uiCtrl.updateUI();
            Z.lineMemory.save(lineId);
            return true;
        }
        sceneMgr.setCullingScope(null);
        sceneMgr.preparer.start();

        document.querySelectorAll('.btn-line').forEach(function (btn) {
            btn.addEventListener('click', function () {
                if (btn.disabled || btn.dataset.line === activeLineId) return;
                const line = LINES[btn.dataset.line];
                if (!line) return;
                if (line.engine) { switchLine(btn.dataset.line); return; }
                // 初回の構築中は画面が止まるため、案内を先に描いてから始める
                document.body.classList.add('is-building');
                requestAnimationFrame(function () {
                    setTimeout(function () {
                        try { switchLine(btn.dataset.line); } finally { document.body.classList.remove('is-building'); }
                    }, 30);
                });
            });
        });

        Z.app = {
            sceneMgr: sceneMgr,
            models: models,
            pltcmModel: pltcmModel,
            cglModel: null, steelModel: null, hsmModel: null,
            simEngine: simEngine,
            pltcmEngine: pltcmEngine,
            cglEngine: null, steelEngine: null, hsmEngine: null,
            interactionMgr: interactionMgr,
            uiCtrl: uiCtrl,
            switchLine: switchLine,
            getActiveLineId: function () { return activeLineId; }
        };

        // ------------------------------------------------------------
        // 止まった時の備え：続きからの再開と、描画装置（GPU）の復帰
        // ------------------------------------------------------------
        let record = null;
        let gpu = null;
        function saveRecord() {
            record = Object.assign(R.capture(activeLineId, active.engine.state, record), uiCtrl.getViewState(),
                { learn: uiCtrl.learn.capture(), quality: sceneMgr.pipeline.isTemporary() ? sceneMgr.pipeline.getQuality() : null });
            R.save(record);
        }
        window.addEventListener('pagehide', function () {
            inputs.save();
            saveRecord();
            if (!gpu || !gpu.isLost()) run.close();         // 描画が止まったままの読み直しは、正常な終了に数えない
        });
        window.addEventListener('pageshow', function (e) { if (e.persisted) run.reopen(); });

        /** 前の続きから始める。始められなければ false */
        function resume(rec) {
            try {
                switchLine(rec.line);
                const ok = R.applyToEngine(active.engine, rec);
                switchLine(rec.line);                       // 画面の選択欄を、戻した運転条件に合わせる
                active.engine.setPlaying(rec.playing);
                uiCtrl.restoreViewState(rec);
                uiCtrl.learn.restore(rec.learn);
                uiCtrl.restoreFollow(rec.follow);
                record = rec;
                return ok;
            } catch (err) {
                console.error('続きから再開できませんでした', err);
                R.clear();
                return false;
            }
        }
        const loweredText = '負荷を下げるため、画質を1段軽くしました（「表示設定」で戻せます）。';
        if (saved && !run.giveUp()) {
            if (resume(saved) && discarded) uiCtrl.showNotice('ブラウザがメモリーの節約のために休ませていた画面を読み直し、続きから再開しました。');
            else if (reopened && saved.learn && saved.learn.tour) uiCtrl.showNotice('ページが読み直されたため、続きから再開しました。' + (uiCtrl.learn.tour.isOn() ? '見学・学習も同じ場所から続きます。' : ''));
            else if (run.crashed) uiCtrl.showNotice('画面が止まったため、続きから再開しました。' + (uiCtrl.learn.tour.isOn() ? '見学・学習も同じ場所から続きます。' : '') + (lowered ? loweredText : ''));
        } else {
            const last = Z.lineMemory.load();               // 工程の記録が無い時は、ラインだけを引き継ぐ
            if (run.giveUp()) uiCtrl.showNotice('続けて止まったため、最初から始めました。' + (uiCtrl.learn.lastPlace() ? '見学・学習の続きは「学ぶ」の「前回の続きから」で見られます。' : '') + (lowered ? loweredText : ''));
            else if (last && last !== 'zrm') switchLine(last);
            if (saved && saved.follow === 'step') uiCtrl.restoreFollow('step');
            if (!run.crashed) uiCtrl.learn.showStart();     // 初めて開いた時の入口。続きからの再開では出さない
        }

        if (!run.crashed && !saved && sceneMgr.pipeline.isTemporary()) {
            const tell = function () { uiCtrl.showNotice('前に画面が止まったため、画質を「' + sceneMgr.pipeline.getPreset().label + '」にしています（「表示設定」で戻せます）。'); };
            const front = document.querySelector('dialog[open]');        // 入口の画面が前にある間は隠れてしまうため、閉じた後に知らせる
            if (front) front.addEventListener('close', tell, { once: true });
            else tell();
        }

        const reload = function () {
            saveRecord();
            logStop('reload');
            if (lostAway) run.close();                      // 離れている間の停止は、異常終了に数えない
            window.location.reload();
        };
        let lostAway = false;
        let lostAt = 0;
        let lastLost = -Infinity;
        /** 止まった時の記録。後から「表示設定」の「停止の記録」で確かめられる */
        function logStop(kind, sec) {
            const st = active.engine.state;
            return Z.stopLog.add({ kind: kind, line: activeLineId, step: st.mode === 'rolling' ? st.stepIndex : null, away: away.seconds(), sec: sec === undefined ? null : sec, tour: uiCtrl.learn.tour.isOn() });
        }
        away.onBack(function () { sceneMgr.wake(); });
        gpu = Z.createGpuGuard(sceneMgr.renderer.domElement, {
            onLost: function () {
                lostAway = away.isAway();
                lostAt = Date.now();
                logStop('lost');
                saveRecord();
                uiCtrl.hideNotice();
                document.body.classList.add('is-gpu-lost');
            },
            onRestored: function () {
                prepareKnown = true;
                sceneMgr.restoreGpu();
                logStop('restored', (Date.now() - lostAt) / 1000);
                // 離れている間の停止（スリープや画面の消灯）は、描画の重さが原因ではない。画質を下げても防げないので、そのまま続ける
                lostAway = lostAway || away.isAway();
                const low = !lostAway && sceneMgr.pipeline.lowerQuality();
                lastLost = Date.now();
                document.body.classList.remove('is-gpu-lost');
                uiCtrl.showNotice(lostAway ? '画面を離れている間に描画が止まったため、描き直しました。続きから再開します。' : '描画装置が一度止まりましたが、復帰しました。' + (low ? loweredText : ''));
            },
            canReload: function () { return run.getFails() < 2; },   // 読み直しの繰り返しを防ぐ
            reload: reload
        });
        const reloadBtn = document.getElementById('btn-gpu-reload');
        if (reloadBtn) reloadBtn.addEventListener('click', reload);
        Z.app.gpuGuard = gpu;
        Z.createStopLogView(document.getElementById('btn-stop-log'), document.getElementById('stoplog-dialog'), document.getElementById('stoplog-body'), function () { return Z.renderInfoOf(sceneMgr); });
        Z.app.away = away;
        Z.app.saveRecord = saveRecord;
        Z.app.resume = resume;

        const SLOW_MS = 2000;               // 1コマがこれより長くかかったら記録する
        let prevTime = performance.now();
        let uiAccum = 0;
        let saveAccum = 0;
        let frameErrors = 0;
        const prepareText = document.getElementById('prepare-text');
        let preparing = false;
        /** 描画の準備中の案内。準備の後の最初の1コマを描き終えたら消す */
        function showPreparing(flag) {
            if (flag && prepareText) prepareText.textContent = '画面を準備しています… ' + Math.floor(sceneMgr.preparer.getProgress() * 100) + '%';
            if (flag === preparing) return;
            preparing = flag;
            if (flag && !prepareKnown) logStop('prepare');
            document.body.classList.toggle('is-preparing', flag);
        }

        let pumping = false;
        /** 準備を少し進めて、一度手を離す。窓がほかの窓の後ろに隠れ、画面の更新が間引かれている間も進む */
        function pump() {
            pumping = !gpu.isLost() && sceneMgr.preparer.step();
            if (pumping) setTimeout(pump, sceneMgr.preparer.isWaiting() ? 30 : 0);
        }

        function getActiveState() { return active.engine.state; }

        function animate(now) {
            requestAnimationFrame(animate);
            if (!gpu.isLost() && sceneMgr.preparer.isActive()) {
                // 小分けの準備中は、前の絵を残したまま工程を進めずに待つ
                showPreparing(true);
                if (!pumping) { pumping = true; pump(); }
                prevTime = performance.now();
                return;
            }
            // コマ数に上限のある画質では、間のコマを描かずに描画装置を休ませる（4ms は画面の更新間隔のばらつき分）
            // 視点を動かしている間は、滑らかさを優先して制限を外す
            const maxFps = sceneMgr.controls.isMoving() ? 0 : sceneMgr.pipeline.getPreset().maxFps;
            if (maxFps && now - prevTime < 1000 / maxFps - 4 && !preparing && !sceneMgr.isDirty()) return;
            const dt = Math.min(0.1, Math.max(0, (now - prevTime) / 1000));
            if (now - prevTime > SLOW_MS && !gpu.isLost() && !away.isAway() && Date.now() - lastLost > SLOW_MS) logStop('slow', (now - prevTime) / 1000);
            prevTime = now;
            if (gpu.isLost()) return;                       // 画面が出ない間は工程を進めない
            try {
                frame(dt);
                frameErrors = 0;
            } catch (err) {
                // 1コマの失敗で画面を止めない。続く時は、今の工程の頭から組み直す
                frameErrors += 1;
                if (frameErrors === 1) console.error('描画の途中で問題が起きました', err);
                if (frameErrors === 30) active.engine.jumpToStep(active.engine.state.stepIndex);
            }
            showPreparing(false);
            prepareKnown = false;
            run.tick(dt);
            saveAccum += dt;
            if (saveAccum >= 1) { saveAccum = 0; saveRecord(); }
        }

        function frame(dt) {
            active.engine.update(dt);
            uiCtrl.updateFollow(dt);
            sceneMgr.update(dt);
            interactionMgr.updateLabels();
            uiCtrl.learn.marks.update();
            active.facility.updateView(sceneMgr.camera);
            active.elec.update(dt, sceneMgr.camera, getActiveState);
            sceneMgr.setRoomLamps(active.elec.getLamps());
            sceneMgr.setHotGlow(active.getGlow ? active.getGlow(sceneMgr.controls.target.x) : null);
            Z.fluidPower.update(dt, getActiveState());
            Z.updateReelPhotoCells();
            if (activeLineId === 'zrm') models.porPanel.update(simEngine.state, models.reelPhoto.getState(), sceneMgr.camera);
            Z.millMonitor.update(dt, sceneMgr.camera, activeLineId, getActiveState());
            sceneMgr.render();

            uiAccum += dt;
            if (uiAccum >= 0.1) {
                uiAccum = 0;
                uiCtrl.updateUI();
            }
        }

        requestAnimationFrame(animate);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootApp);
    } else {
        bootApp();
    }
})(window);
