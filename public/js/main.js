/**
 * 20段リバースミル（ZRM）V2 3Dシミュレーター エントリーポイント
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
            '  <p>' + String(message) + '</p>' +
            '  <p>WebGL対応ブラウザ（Chrome / Edge / Firefox等）で開いているかご確認ください。</p>' +
            '</div>';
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

        const mats = global.ZRM.createMaterials();
        const zrmStartIdx = sceneMgr.scene.children.length;
        const buildingModel = global.ZRM.buildBuildingAndFloors(sceneMgr.scene, mats);
        const millModel = global.ZRM.buildMillStand(sceneMgr.scene, mats);
        const entryAndReels = global.ZRM.buildEntryAndReels(sceneMgr.scene, mats);
        const rollChanger = global.ZRM.buildRollChanger(sceneMgr.scene, mats);
        const drive = global.ZRM.buildDriveSystem(sceneMgr.scene, mats);
        const utility = global.ZRM.buildUtilitySystems(sceneMgr.scene, mats);
        const coilAndStrip = global.ZRM.buildCoilAndStrip(sceneMgr.scene, mats);
        const zrmObjects = sceneMgr.scene.children.slice(zrmStartIdx);

        const models = {
            building: buildingModel,
            mill: millModel,
            entryAndReels: entryAndReels,
            rollChanger: rollChanger,
            drive: drive,
            utility: utility,
            coilAndStrip: coilAndStrip
        };

        const pltcmModel = global.ZRM.buildPltcmLine(sceneMgr.scene, mats);
        pltcmModel.root.visible = false;

        const simEngine = global.ZRM.createSimulationEngine(models);
        const pltcmEngine = global.ZRM.createPltcmEngine(pltcmModel);
        const interactionMgr = global.ZRM.createInteractionManager(sceneMgr, millModel, buildingModel, labelLayer);
        const uiCtrl = global.ZRM.createUIController(sceneMgr, simEngine, interactionMgr);

        let activeLineId = 'zrm';
        let activeEngine = simEngine;

        function switchLine(lineId) {
            if (lineId !== 'zrm' && lineId !== 'pltcm') return;
            simEngine.setPlaying(false);
            pltcmEngine.setPlaying(false);

            activeLineId = lineId;
            zrmObjects.forEach(function (obj) {
                obj.visible = (lineId === 'zrm');
            });
            pltcmModel.root.visible = (lineId === 'pltcm');

            const lineButtons = document.querySelectorAll('.btn-line');
            lineButtons.forEach(function (btn) {
                btn.classList.toggle('is-active', btn.dataset.line === lineId);
            });

            const mainTitleEl = document.getElementById('app-main-title');
            if (lineId === 'pltcm') {
                if (mainTitleEl) mainTitleEl.textContent = '酸洗・タンデム冷間圧延ライン（PLTCM）3Dシミュレーター';
                document.title = 'PLTCM（酸洗・タンデム冷間圧延）3Dシミュレーター';
                activeEngine = pltcmEngine;
                interactionMgr.setLineCatalog(global.ZRM.PLTCM_EQUIPMENT_LIST, global.ZRM.PLTCM_EQUIPMENT_MAP);
                uiCtrl.setLineContext({
                    id: 'pltcm',
                    areas: global.ZRM.PLTCM_AREAS,
                    equipmentList: global.ZRM.PLTCM_EQUIPMENT_LIST,
                    equipmentMap: global.ZRM.PLTCM_EQUIPMENT_MAP,
                    cameraPresets: global.ZRM.PLTCM_CAMERA_PRESETS,
                    engine: pltcmEngine
                });
                if (global.ZRM.PLTCM_CAMERA_PRESETS && global.ZRM.PLTCM_CAMERA_PRESETS.length > 0) {
                    sceneMgr.applyCameraPreset(global.ZRM.PLTCM_CAMERA_PRESETS[0]);
                }
            } else {
                if (mainTitleEl) mainTitleEl.textContent = '冷間圧延 20段リバースミル（ZRM）3Dシミュレーター';
                document.title = '20段リバースミル（ZRM）V2 実設備準拠 3Dシミュレーター';
                activeEngine = simEngine;
                interactionMgr.setLineCatalog(global.ZRM.EQUIPMENT_LIST, global.ZRM.EQUIPMENT_MAP);
                uiCtrl.setLineContext({
                    id: 'zrm',
                    areas: global.ZRM.EQUIPMENT_AREAS,
                    equipmentList: global.ZRM.EQUIPMENT_LIST,
                    equipmentMap: global.ZRM.EQUIPMENT_MAP,
                    cameraPresets: global.ZRM.CAMERA_PRESETS,
                    engine: simEngine
                });
                if (global.ZRM.CAMERA_PRESETS && global.ZRM.CAMERA_PRESETS.length > 0) {
                    sceneMgr.applyCameraPreset(global.ZRM.CAMERA_PRESETS[0]);
                }
            }
            uiCtrl.updateUI();
        }

        document.querySelectorAll('.btn-line').forEach(function (btn) {
            btn.addEventListener('click', function () {
                if (!btn.disabled && btn.dataset.line) {
                    switchLine(btn.dataset.line);
                }
            });
        });

        global.ZRM.app = {
            sceneMgr: sceneMgr,
            models: models,
            pltcmModel: pltcmModel,
            simEngine: simEngine,
            pltcmEngine: pltcmEngine,
            interactionMgr: interactionMgr,
            uiCtrl: uiCtrl,
            switchLine: switchLine,
            getActiveLineId: function () { return activeLineId; }
        };

        let prevTime = performance.now();
        let uiAccum = 0;

        function animate(now) {
            requestAnimationFrame(animate);
            const dt = Math.min(0.1, Math.max(0, (now - prevTime) / 1000));
            prevTime = now;

            activeEngine.update(dt);
            sceneMgr.update(dt);
            interactionMgr.updateLabels();
            sceneMgr.renderer.render(sceneMgr.scene, sceneMgr.camera);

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
