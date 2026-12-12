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
        const buildingModel = global.ZRM.buildBuildingAndFloors(sceneMgr.scene, mats);
        const millModel = global.ZRM.buildMillStand(sceneMgr.scene, mats);
        const entryAndReels = global.ZRM.buildEntryAndReels(sceneMgr.scene, mats);
        const rollChanger = global.ZRM.buildRollChanger(sceneMgr.scene, mats);
        const drive = global.ZRM.buildDriveSystem(sceneMgr.scene, mats);
        const utility = global.ZRM.buildUtilitySystems(sceneMgr.scene, mats);
        const coilAndStrip = global.ZRM.buildCoilAndStrip(sceneMgr.scene, mats);

        const models = {
            building: buildingModel,
            mill: millModel,
            entryAndReels: entryAndReels,
            rollChanger: rollChanger,
            drive: drive,
            utility: utility,
            coilAndStrip: coilAndStrip
        };

        const simEngine = global.ZRM.createSimulationEngine(models);
        const interactionMgr = global.ZRM.createInteractionManager(sceneMgr, millModel, buildingModel, labelLayer);
        const uiCtrl = global.ZRM.createUIController(sceneMgr, simEngine, interactionMgr);

        global.ZRM.app = {
            sceneMgr: sceneMgr,
            models: models,
            simEngine: simEngine,
            interactionMgr: interactionMgr,
            uiCtrl: uiCtrl
        };

        let prevTime = performance.now();
        let uiAccum = 0;

        function animate(now) {
            requestAnimationFrame(animate);
            const dt = Math.min(0.1, Math.max(0, (now - prevTime) / 1000));
            prevTime = now;

            simEngine.update(dt);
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
