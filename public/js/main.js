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
            '  <p>WebGL対応ブラウザ（Chrome / Edge / Firefox等）で開いているかご確認ください。</p>' +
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
        const mats = Z.createMaterials();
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
            facility: Z.buildZrmFacility(zrmRoot, mats),
            elec: Z.buildElecRooms(zrmRoot, mats, 'zrm', Z.ZRM_LAYOUT)
        };
        buildingModel.setElecWallTransparent = models.elec.setWallTransparent;

        const pltcmModel = Z.buildPltcmLine(sceneMgr.scene, mats);
        pltcmModel.root.visible = false;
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
                    const model = buildLine(sceneMgr.scene, mats);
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
                title: '連続溶融亜鉛めっきライン（CGL）', areas: Z.CGL_AREAS, list: Z.CGL_EQUIPMENT_LIST, map: Z.CGL_EQUIPMENT_MAP, cameras: Z.CGL_CAMERA_PRESETS
            }, Z.buildCglLine, Z.createCglEngine, ['cglModel', 'cglEngine']),
            steel: lazyLine({
                title: '製銑・製鋼ライン（コークス炉〜連続鋳造）', areas: Z.STEEL_AREAS, list: Z.STEEL_EQUIPMENT_LIST, map: Z.STEEL_EQUIPMENT_MAP, cameras: Z.STEEL_CAMERA_PRESETS
            }, Z.buildSteelLine, Z.createSteelEngine, ['steelModel', 'steelEngine']),
            hsm: lazyLine({
                title: '熱間圧延ライン（熱延）', areas: Z.HSM_AREAS, list: Z.HSM_EQUIPMENT_LIST, map: Z.HSM_EQUIPMENT_MAP, cameras: Z.HSM_CAMERA_PRESETS
            }, Z.buildHsmLine, Z.createHsmEngine, ['hsmModel', 'hsmEngine'])
        };
        let activeLineId = 'zrm';
        let active = LINES.zrm;

        function switchLine(lineId) {
            if (typeof lineId !== 'string' || !Object.prototype.hasOwnProperty.call(LINES, lineId)) return false;
            const next = LINES[lineId];
            if (!next.engine) next.build();
            Object.keys(LINES).forEach(function (k) {
                if (LINES[k].engine) LINES[k].engine.setPlaying(false);
                if (LINES[k].root) LINES[k].root.visible = k === lineId;
            });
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
            uiCtrl.updateUI();
            Z.lineMemory.save(lineId);
            return true;
        }
        sceneMgr.setCullingScope(null);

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

        // 描画装置（GPU）が一時的に止まった時は、ページを読み直さずにその場で復帰させる
        const canvas = sceneMgr.renderer.domElement;
        canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); document.body.classList.add('is-gpu-lost'); });
        canvas.addEventListener('webglcontextrestored', function () { document.body.classList.remove('is-gpu-lost'); });

        // 再読込された時は、直前に見ていたラインから再開する
        const last = Z.lineMemory.load();
        if (last && last !== 'zrm' && LINES[last]) switchLine(last);

        let prevTime = performance.now();
        let uiAccum = 0;

        function getActiveState() { return active.engine.state; }

        function animate(now) {
            requestAnimationFrame(animate);
            const dt = Math.min(0.1, Math.max(0, (now - prevTime) / 1000));
            prevTime = now;

            active.engine.update(dt);
            sceneMgr.update(dt);
            interactionMgr.updateLabels();
            active.facility.updateView(sceneMgr.camera);
            active.elec.update(dt, sceneMgr.camera, getActiveState);
            sceneMgr.setRoomLamps(active.elec.getLamps());
            sceneMgr.setHotGlow(active.getGlow ? active.getGlow(sceneMgr.controls.target.x) : null);
            Z.fluidPower.update(dt, getActiveState());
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
