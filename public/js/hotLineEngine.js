/**
 * V11 製銑・製鋼／熱延 共用シミュレーションエンジン
 * 再生・工程送り・単独操作・ロール組替の状態管理だけを受け持つ。
 * 機械の動きは steelSequence.js / hsmSequence.js に定義する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /**
     * o.buildSteps()      : 通常工程
     * o.buildRcSteps()    : ロール組替の工程（無いラインでは省略）
     * o.sequence          : { apply(state, step, t, simDt), holdPoint?(index, elapsed) }
     * o.manual(ov, state) : 単独操作の一覧 { キー: function(値) }。ov(キー, 既定値) で他の操作量を読める
     * o.onRollChangeCount : 組替の回数が変わった時に呼ぶ
     */
    function createHotLineEngine(o) {
        const state = {
            mode: 'rolling',             // 'rolling'（連続操業） | 'roll_change'
            isPlaying: false,
            continuousRepeat: true,
            speedMultiplier: 1.0,
            passCount: 1,
            steps: o.buildSteps(),
            stepIndex: 0,
            stepElapsed: 0,
            cycleCount: 0,
            rollChangeCompletedCount: 0,
            resume: null,
            manualOverrides: {},
            telemetry: { stageLabel: '', stepShortLabel: '', progressPct: 0, currentPass: 0, totalPasses: 1, directionText: '', activeEquipment: [] }
        };
        const ov = function (k, d) { const v = state.manualOverrides[k]; return v === undefined ? d : v; };
        const MANUAL = o.manual ? o.manual(ov, state) : {};
        const listeners = [];
        let heldAtEnd = false;           // 単発運転の終端で停止中か

        function emitChange() {
            for (let i = 0; i < listeners.length; i++) {
                try { listeners[i](state); } catch (e) { /* 表示側の例外で運転を止めない */ }
            }
        }
        function applyManualOverrides() { Object.keys(state.manualOverrides).forEach(function (k) { MANUAL[k](state.manualOverrides[k]); }); }
        function applyVisualState(simDt) {
            const step = state.steps[state.stepIndex];
            const t = Math.max(0, Math.min(1, state.stepElapsed / step.durationSec));
            const tel = state.telemetry;
            tel.stageLabel = step.label;
            tel.stepShortLabel = step.shortLabel;
            tel.progressPct = Math.round(t * 100);
            tel.activeEquipment = step.activeEquipment.slice();
            o.sequence.apply(state, step, t, simDt);
            applyManualOverrides();
        }
        function refresh() { applyVisualState(0); emitChange(); }
        function setPlaying(flag) { state.isPlaying = Boolean(flag); emitChange(); }
        function setSpeedMultiplier(val) {
            if (typeof val !== 'number' || !isFinite(val) || val <= 0) return false;
            state.speedMultiplier = Math.max(0.25, Math.min(10.0, val));
            emitChange();
            return true;
        }
        function setRollChangeCount(n) {
            state.rollChangeCompletedCount = n;
            if (o.onRollChangeCount) o.onRollChangeCount(n);
        }
        function leaveRollChange() {
            state.mode = 'rolling';
            state.steps = o.buildSteps();
            state.resume = null;
        }
        function jumpToStep(index) {
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0) return false;
            if (state.mode === 'roll_change') leaveRollChange();
            if (index >= state.steps.length) return false;
            state.stepIndex = index;
            state.stepElapsed = 0;
            heldAtEnd = false;
            state.manualOverrides = {};
            refresh();
            return true;
        }
        function startRollChange() {
            if (!o.buildRcSteps) return false;
            if (state.mode !== 'roll_change') {
                const p = { index: state.stepIndex, elapsed: state.stepElapsed };
                state.resume = o.sequence.holdPoint ? o.sequence.holdPoint(p.index, p.elapsed) : p;
            }
            state.mode = 'roll_change';
            state.steps = o.buildRcSteps();
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.isPlaying = true;
            state.manualOverrides = {};
            refresh();
            return true;
        }
        function setManualOverride(key, value) {
            if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(MANUAL, key)) return false;
            const num = Number(value);
            if (!isFinite(num)) return false;
            state.isPlaying = false;
            state.manualOverrides[key] = Math.max(0, Math.min(1, num));
            applyManualOverrides();
            emitChange();
            return true;
        }
        function reset() {
            leaveRollChange();
            state.isPlaying = false;
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.cycleCount = 0;
            setRollChangeCount(0);
            heldAtEnd = false;
            state.manualOverrides = {};
            refresh();
        }
        function update(dt) {
            if (typeof dt !== 'number' || !isFinite(dt) || dt <= 0 || !state.isPlaying) return;
            const simDt = Math.min(0.1, dt) * state.speedMultiplier;
            state.stepElapsed += simDt;
            const cur = state.steps[state.stepIndex];
            if (state.stepElapsed >= cur.durationSec && global.ZRM.stepStop.check(state)) emitChange();      // 見学で説明中の工程は、終わりの姿勢で止める
            else if (state.stepElapsed >= cur.durationSec) {
                state.stepElapsed -= cur.durationSec;
                if (state.stepIndex + 1 < state.steps.length) state.stepIndex += 1;
                else if (state.mode === 'roll_change') {
                    // 組替完了 → 中断した場所から続ける
                    const back = state.resume;
                    setRollChangeCount(state.rollChangeCompletedCount + 1);
                    leaveRollChange();
                    state.stepIndex = back.index;
                    state.stepElapsed = back.elapsed;
                } else if (state.continuousRepeat || heldAtEnd) {
                    heldAtEnd = false;
                    state.cycleCount += 1;
                    state.stepIndex = 0;
                } else {
                    heldAtEnd = true;
                    state.stepElapsed = cur.durationSec;
                    state.isPlaying = false;
                }
                emitChange();
            }
            applyVisualState(simDt);
        }

        applyVisualState(0);

        const api = {
            state: state,
            update: update,
            setPlaying: setPlaying,
            togglePlay: function () { setPlaying(!state.isPlaying); },
            setContinuousRepeat: function (flag) { state.continuousRepeat = Boolean(flag); emitChange(); },
            setSpeedMultiplier: setSpeedMultiplier,
            setPassCount: function () { return false; },
            jumpToStep: jumpToStep,
            setManualOverride: setManualOverride,
            clearManualOverrides: function () { state.manualOverrides = {}; refresh(); },
            manualKeys: Object.freeze(Object.keys(MANUAL)),
            reset: reset,
            onStateChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
        };
        if (o.buildRcSteps) api.startRollChange = startRollChange;
        return api;
    }

    global.ZRM.createHotLineEngine = createHotLineEngine;
})(window);
