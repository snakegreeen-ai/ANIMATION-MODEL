/**
 * V7 CGL（連続溶融亜鉛めっきライン）シミュレーションエンジン
 * 再生・工程送り・製品切替（GI/GA）・手動操作・調質圧延機ロール組替の状態管理を担当する。
 * 各工程の機械の動きは cglSequence.js に定義する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const PRODUCT_CHANGE_SEC = 7.0;      // 合金化炉と移動冷却器の入替え時間
    const USE_CHANGE_SEC = 2.0;          // SPM・レベラーのロールを開く、または閉じる時間
    const USES = Object.freeze([['spmUse', 'spmPos'], ['tlUse', 'tlPos']]);

    function createCglEngine(model) {
        const buildSteps = global.ZRM.buildCglFlowSteps;
        const buildRcSteps = global.ZRM.buildCglRollChangeSteps;
        const sequence = global.ZRM.createCglSequence(model);
        const CYCLE_START = buildSteps().findIndex(function (s) { return s.isCycleStart; });

        const state = {
            mode: 'rolling',             // 'rolling'（連続運転） | 'roll_change'
            isPlaying: false,
            continuousRepeat: true,
            productMode: 'GI',
            gaPos: 0,                    // 0=GI構成 / 1=GA構成（途中は入替え中）
            spmUse: true, tlUse: true,   // 調質圧延機（SPM）・テンションレベラー（TLV）を使うか。製品によっては使わない
            spmPos: 1, tlPos: 1,         // 1=使う / 0=使わない（途中は、ロールを開閉中）
            speedMultiplier: 1.0,
            passCount: 1,
            steps: buildSteps(),
            stepIndex: 0,
            stepElapsed: 0,
            cycleCount: 0,
            rollChangeCompletedCount: 0,
            resume: null,                // 組替前の工程（終わったら同じ場所から続ける）
            manualOverrides: {},
            telemetry: {
                stageLabel: '', stepShortLabel: '', progressPct: 0, currentPass: 0, totalPasses: 1, directionText: '',
                shapeProfile: global.ZRM.computeShapeProfile(0), flatnessIUnit: 0, activeEquipment: []
            }
        };

        const listeners = [];
        function emitChange() {
            for (let i = 0; i < listeners.length; i++) {
                try { listeners[i](state); } catch (e) { /* 表示側の例外で運転を止めない */ }
            }
        }
        let heldAtEnd = false;           // 単発運転の終端で停止中か

        function refresh() { applyVisualState(0); emitChange(); }
        function setPlaying(flag) { state.isPlaying = Boolean(flag); emitChange(); }
        function setSpeedMultiplier(val) {
            if (typeof val !== 'number' || !isFinite(val) || val <= 0) return false;
            state.speedMultiplier = Math.max(0.25, Math.min(10.0, val));
            emitChange();
            return true;
        }
        /** 製品切替。'GI'（溶融亜鉛めっき）/'GA'（合金化溶融亜鉛めっき）以外は受け付けない */
        function setProductMode(mode) {
            if (mode !== 'GI' && mode !== 'GA') return false;
            state.productMode = mode;
            refresh();
            return true;
        }
        /** SPM・レベラーを使うかどうか。true / false 以外は受け付けない */
        function setUse(key, flag) {
            if (typeof flag !== 'boolean') return false;
            state[key] = flag;
            refresh();
            return true;
        }
        /** 設定に合わせて、ロールをすぐに開いた（閉じた）姿勢にする */
        function settleUse() { USES.forEach(function (u) { state[u[1]] = state[u[0]] ? 1 : 0; }); }
        /** 組替の実施回数。回数の偶奇で組替台車の新旧受台の左右が入れ替わる */
        function setRollChangeCount(n) {
            state.rollChangeCompletedCount = n;
            if (model) model.setRollChangerMirrored(n % 2 === 1);
        }
        function leaveRollChange() {
            state.mode = 'rolling';
            state.steps = buildSteps();
            state.resume = null;
        }
        function jumpToStep(index) {
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0) return false;
            if (state.mode === 'roll_change') leaveRollChange();
            if (index >= state.steps.length) return false;
            state.stepIndex = index;
            state.stepElapsed = 0;
            heldAtEnd = false;
            // 立上げ工程は上段#1リールから始まるため、リールの順番を最初に戻す
            if (index < CYCLE_START) state.cycleCount = 0;
            state.manualOverrides = {};
            refresh();
            return true;
        }
        function startRollChange() {
            if (state.mode !== 'roll_change') {
                const s = state.steps[state.stepIndex];
                // 停止中・立上げ中に押された場合は、定常めっきの姿勢で組替を見せる
                state.resume = state.stepIndex < CYCLE_START ? { index: CYCLE_START, elapsed: 0, type: state.steps[CYCLE_START].type, t: 0 } :
                    { index: state.stepIndex, elapsed: state.stepElapsed, type: s.type, t: Math.min(1, state.stepElapsed / s.durationSec) };
            }
            state.mode = 'roll_change';
            state.steps = buildRcSteps();
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.isPlaying = true;
            state.manualOverrides = {};
            refresh();
        }
        const checkManual = global.ZRM.createManualCheck(global.ZRM.CGL_EQUIPMENT_LIST);      // 範囲外・数でない値を受け付けない
        function setManualOverride(key, value) {
            if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(MANUAL, key)) return false;
            const num = checkManual(key, value);
            if (num === null) return false;
            state.isPlaying = false;
            state.manualOverrides[key] = num;
            applyManualOverrides();
            emitChange();
            return true;
        }
        function clearManualOverrides() { state.manualOverrides = {}; refresh(); }
        function reset() {
            leaveRollChange();
            state.isPlaying = false;
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.cycleCount = 0;
            setRollChangeCount(0);
            heldAtEnd = false;
            state.manualOverrides = {};
            state.gaPos = state.productMode === 'GA' ? 1 : 0;
            settleUse();
            refresh();
        }

        // ------------------------------------------------------------
        // 単独動作（機器の個別操作）
        // ------------------------------------------------------------
        const ov = function (k, d) { const v = state.manualOverrides[k]; return v === undefined ? d : v; };
        const reelPose = function (i) {
            const u = model.reels[i];
            u.coil.setRadius(0);
            model.setReelLine(i, { on: false });
            u.setPose(ov('tr' + (i + 1) + 'Belt', 0), ov('tr' + (i + 1) + 'Tip', 1));
            u.setExpand(ov('tr' + (i + 1) + 'Expand', 1));
            u.setGuide(ov('tr' + (i + 1) + 'Table', 0), ov('tr' + (i + 1) + 'Magnet', 0));
        };
        const snubPose = function (i, v) { const u = model.reels[i]; u.setSnubber(v, u.coil.getRadius() || global.ZRM.CGL_LAYOUT.COIL_R); };
        const MANUAL = {
            entryCraneX: function () { model.setEntryCranePose(ov('entryCraneX', 0), ov('entryCraneHoist', 1), true, 0); },
            entryCraneHoist: function () { MANUAL.entryCraneX(); },
            entryWbPhase: function (v) { model.setEntryConveyor(v, [true, true, false]); },
            bandCutterAct: function (v) { model.setBandCutterPose(v); },
            transferCarPos: function (v) { model.setTransferPose(v); },
            car1Pos: function () { model.setCarPose(0, ov('car1Pos', 0), ov('car1Lift', 0)); },
            car1Lift: function () { MANUAL.car1Pos(); },
            car2Pos: function () { model.setCarPose(1, ov('car2Pos', 0), ov('car2Lift', 0)); },
            car2Lift: function () { MANUAL.car2Pos(); },
            por1Peeler: function (v) { model.por1Ctrl.setPeeler(v); },
            por1Pinch: function (v) { model.por1Ctrl.setPinch(v); },
            por2Peeler: function (v) { model.por2Ctrl.setPeeler(v); },
            por2Pinch: function (v) { model.por2Ctrl.setPinch(v); },
            por1Magnet: function (v) { model.setPorMagnet(0, v); },
            por2Magnet: function (v) { model.setPorMagnet(1, v); },
            shear1Cut: function (v) { model.shear1.setCut(v); },
            shear2Cut: function (v) { model.shear2.setCut(v); },
            welderPos: function (v) { model.setWelder(v, v > 0 && v < 1); },
            weldLoopIn: function () { model.setWeldLoops(ov('weldLoopIn', 0), ov('weldLoopOut', 0)); },
            weldLoopOut: function () { MANUAL.weldLoopIn(); },
            entryLooperPos: function (v) { model.entryLooper.setPos(v); },
            midLooperPos: function (v) { model.midLooper.setPos(v); },
            exitLooperPos: function (v) { model.exitLooper.setPos(v); },
            levelerOpen: function (v) { model.setLeveler(1 - Math.max(0, Math.min(1, v))); },
            gaPosition: function (v) { model.setProduct(v); },
            spmGap: function (v) { model.setSpmGap(v); },
            rollChangerStroke: function () { model.setRollChanger({ stroke: ov('rollChangerStroke', 0), ext: ov('pushPullerExt', 0), newOn: 'table' }); },
            pushPullerExt: function () { MANUAL.rollChangerStroke(); },
            exitShearCut: function (v) { model.exitShear.setCut(v); },
            gatePos: function (v) { model.setGate(v); },
            tr1Belt: function () { reelPose(0); }, tr1Tip: function () { reelPose(0); }, tr1Expand: function () { reelPose(0); },
            tr2Belt: function () { reelPose(1); }, tr2Tip: function () { reelPose(1); }, tr2Expand: function () { reelPose(1); },
            tr1Table: function () { reelPose(0); }, tr1Magnet: function () { reelPose(0); }, tr1Snub: function (v) { snubPose(0, v); },
            tr2Table: function () { reelPose(1); }, tr2Magnet: function () { reelPose(1); }, tr2Snub: function (v) { snubPose(1, v); },
            exitTransferPos: function (v) { model.exitTransfer.setTransfer(v); },
            exitCar1Pos: function () { model.exitTransfer.setCarPose(0, ov('exitCar1Pos', L_WAIT), ov('exitCar1Lift', 0)); },
            exitCar1Lift: function () { MANUAL.exitCar1Pos(); },
            exitCar2Pos: function () { model.exitTransfer.setCarPose(1, ov('exitCar2Pos', L_WAIT), ov('exitCar2Lift', 0)); },
            exitCar2Lift: function () { MANUAL.exitCar2Pos(); },
            exitWbPhase: function (v) { model.setExitConveyor(v, [false, true, true, false]); },
            exitCraneX: function () { model.setExitCranePose(ov('exitCraneX', 0), ov('exitCraneHoist', 1), true, 0); },
            exitCraneHoist: function () { MANUAL.exitCraneX(); }
        };
        const L_WAIT = global.ZRM.CGL_LAYOUT.CAR_WAIT_NORM;

        function applyManualOverrides() {
            if (!model) return;
            Object.keys(state.manualOverrides).forEach(function (k) { MANUAL[k](state.manualOverrides[k]); });
        }

        function applyVisualState(simDt) {
            const step = state.steps[state.stepIndex];
            const t = Math.max(0, Math.min(1, state.stepElapsed / step.durationSec));
            const tel = state.telemetry;
            tel.stageLabel = step.label;
            tel.stepShortLabel = step.shortLabel;
            tel.progressPct = Math.round(t * 100);
            tel.activeEquipment = step.activeEquipment.slice();
            sequence.apply(state, step, t, simDt);
            if (model) {
                model.setProduct(state.gaPos);
                applyManualOverrides();
            }
        }

        function update(dt) {
            if (typeof dt !== 'number' || !isFinite(dt) || dt <= 0) return;
            const safeDt = Math.min(0.1, dt);
            // 製品切替は、再生を止めていても最後まで動かす
            const target = state.productMode === 'GA' ? 1 : 0;
            if (state.gaPos !== target) {
                const d = safeDt / PRODUCT_CHANGE_SEC * Math.max(1, state.speedMultiplier);
                state.gaPos = target > state.gaPos ? Math.min(1, state.gaPos + d) : Math.max(0, state.gaPos - d);
                if (model && state.manualOverrides.gaPosition === undefined) model.setProduct(state.gaPos);
                if (state.gaPos === target) emitChange();
            }
            // SPM・レベラーの開閉も、止めている間に動かす
            const rate = safeDt / USE_CHANGE_SEC * Math.max(1, state.speedMultiplier);
            let moved = false;
            USES.forEach(function (u) {
                const to = state[u[0]] ? 1 : 0;
                if (state[u[1]] === to) return;
                state[u[1]] = to > state[u[1]] ? Math.min(1, state[u[1]] + rate) : Math.max(0, state[u[1]] - rate);
                moved = true;
            });
            if (!state.isPlaying) {
                if (moved) refresh();
                return;
            }

            const simDt = safeDt * state.speedMultiplier;
            state.stepElapsed += simDt;
            const cur = state.steps[state.stepIndex];
            if (state.stepElapsed >= cur.durationSec && global.ZRM.stepStop.check(state)) emitChange();      // 見学で説明中の工程は、終わりの姿勢で止める
            else if (state.stepElapsed >= cur.durationSec) {
                state.stepElapsed -= cur.durationSec;
                if (state.stepIndex + 1 < state.steps.length) state.stepIndex += 1;
                else if (state.mode === 'roll_change') {
                    // 組替完了 → 中断した場所から連続運転を続ける
                    const back = state.resume;
                    setRollChangeCount(state.rollChangeCompletedCount + 1);
                    leaveRollChange();
                    state.stepIndex = back.index;
                    state.stepElapsed = back.elapsed;
                } else if (state.continuousRepeat || heldAtEnd) {
                    heldAtEnd = false;
                    state.cycleCount += 1;
                    state.stepIndex = CYCLE_START;
                } else {
                    // 単発運転：最終姿勢のまま停止する
                    heldAtEnd = true;
                    state.stepElapsed = cur.durationSec;
                    state.isPlaying = false;
                }
                emitChange();
            }
            applyVisualState(simDt);
        }

        applyVisualState(0);

        return {
            state: state,
            update: update,
            setPlaying: setPlaying,
            togglePlay: function () { setPlaying(!state.isPlaying); },
            setContinuousRepeat: function (flag) { state.continuousRepeat = Boolean(flag); emitChange(); },
            setProductMode: setProductMode,
            setSpmUse: function (flag) { return setUse('spmUse', flag); },
            setLevelerUse: function (flag) { return setUse('tlUse', flag); },
            settleUse: settleUse,
            startRollChange: startRollChange,
            setSpeedMultiplier: setSpeedMultiplier,
            setPassCount: function () { return false; },
            jumpToStep: jumpToStep,
            setManualOverride: setManualOverride,
            clearManualOverrides: clearManualOverrides,
            manualKeys: Object.freeze(Object.keys(MANUAL)),
            reset: reset,
            onStateChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
        };
    }

    global.ZRM.createCglEngine = createCglEngine;
})(window);
