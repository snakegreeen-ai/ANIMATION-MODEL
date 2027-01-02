/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）シミュレーションエンジン
 * 再生・工程送り・手動操作・検査モード・ロール組替の状態管理を担当する。
 * 各工程の機械の動きは pltcmSequence.js に定義する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const COVER_KEYS = Object.freeze(['pickleCover1', 'pickleCover2', 'pickleCover3', 'pickleCoverRinse']);
    const SLEEVE_KEYS = Object.freeze(['sleeveCarPos', 'sleeveClamp', 'sleevePush', 'sleeveFeed']);

    function createPltcmEngine(model) {
        const buildSteps = global.ZRM.buildPltcmFlowSteps;
        const buildRcSteps = global.ZRM.buildPltcmRollChangeSteps;
        const computeShape = global.ZRM.computeShapeProfile;
        const sequence = global.ZRM.createPltcmSequence(model);

        const state = {
            mode: 'rolling', // 'rolling' | 'roll_change'
            isPlaying: true,
            continuousRepeat: true,
            forceSamplingInspection: false, // false=通常直行と抜取検査(cycleCount%2===1)の自動間欠運用, true=強制抜取検査
            speedMultiplier: 1.0,
            passCount: 5,
            steps: buildSteps(),
            stepIndex: 0,
            stepElapsed: 0,
            cycleCount: 0,
            rollChangeCompletedCount: 0,
            manualOverrides: {},
            telemetry: {
                stageLabel: '',
                stepShortLabel: '',
                progressPct: 0,
                currentPass: 0,
                totalPasses: 5,
                directionText: '連続運転待機',
                lineSpeedMpm: 0,
                hInMm: 3.00,
                hOutMm: 0.80,
                reductionPct: 73.3,
                tensionInKn: 85,
                tensionOutKn: 165,
                rollingForceKn: 0,
                hydraulicMpa: 16.0,
                coolantLpm: 0,
                flatnessIUnit: 0,
                flatnessLabel: '平坦 (±0 I)',
                shapeProfile: computeShape(0),
                porRadiusMm: 0,
                ltrRadiusMm: 0,
                rtrRadiusMm: 0,
                activeEquipment: []
            }
        };

        const checkManual = global.ZRM.createManualCheck(global.ZRM.PLTCM_EQUIPMENT_LIST);
        const listeners = [];
        function onStateChange(fn) {
            if (typeof fn === 'function') listeners.push(fn);
        }
        function emitChange() {
            for (let i = 0; i < listeners.length; i++) {
                try { listeners[i](state); } catch (e) {}
            }
        }

        let heldAtEnd = false;       // 単発運転の終端で停止中か
        let resumeAt = null;         // ロール組替で中断した工程の位置
        /** 組替の実施回数。回数の偶奇で組替台車の新旧受台の左右が入れ替わる */
        function setRollChangeCount(n) {
            state.rollChangeCompletedCount = n;
            if (model && model.setRollChangerMirrored) model.setRollChangerMirrored(n % 2 === 1);
        }

        function setPlaying(flag) {
            state.isPlaying = Boolean(flag);
            emitChange();
        }
        function togglePlay() {
            setPlaying(!state.isPlaying);
        }
        function setContinuousRepeat(flag) {
            state.continuousRepeat = Boolean(flag);
            emitChange();
        }
        function setSamplingInspectionMode(flag) {
            state.forceSamplingInspection = Boolean(flag);
            applyVisualState(0);
            emitChange();
        }
        function setSpeedMultiplier(val) {
            if (typeof val !== 'number' || !isFinite(val) || val <= 0) return false;
            state.speedMultiplier = Math.max(0.25, Math.min(10.0, val));
            emitChange();
            return true;
        }
        function setPassCount() {
            return false;
        }
        function jumpToStep(index) {
            // 組替中は工程一覧が組替用（3工程）に替わっているため、必ず運転の工程数で調べる
            const steps = state.mode === 'roll_change' ? buildSteps() : state.steps;
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= steps.length) {
                return false;
            }
            if (brk.isOn()) { brk.clear(); state.mode = 'rolling'; }
            if (state.mode === 'roll_change') {
                state.mode = 'rolling';
                state.steps = steps;
            }
            state.stepIndex = index;
            state.stepElapsed = 0;
            heldAtEnd = false;
            // 立上げ工程は上段#1リールから始まるため、リールの順番を合わせる
            if (index < 2 && state.cycleCount % 2 === 1) state.cycleCount += 1;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
            return true;
        }
        const brk = global.ZRM.createStripBreakControl({
            line: 'pltcm', state: state,
            kit: function () { return model && model.stripBreak || null; },
            redraw: function (dt, reel) { state.breakReel = reel; drawStep(dt); state.breakReel = null; },
            prepare: function (kit) {
                const p = model.getBreakPath();
                kit.setPath(p.points, 1, p.reel);
            },
            fullMpm: function () { 
                // 圧延機の入側の速さを、薄くなった分だけ速くした出側の速さ
                const t = state.telemetry;
                return global.ZRM.PLTCM_SPEED.LIMIT.mill * 60 * (t.hInMm > 0 && t.hOutMm > 0 ? t.hInMm / t.hOutMm : 1);
            },
            spin: function (ds) { if (model && ds > 0) model.rotateTr(1, model.getTrLine().mandrel, ds); },
            hide: function (flag) { if (model) model.hideMillStrip(flag); },
            // 開ける時は、ロール組替と同じように上下のロールを離す
            setGap: function (k) { if (model && k > 0) model.setTcmActuators({ hydRollGap: 0.6 - 0.15 * k, passlineWedge: 0.55, release: k }); },
            setCoolant: function (flag) { if (model) model.updateCoolantAndFume(0, flag); },
            done: function () {}
        });
        /**
         * 板破断の模擬を始める。kind: 'high'=高速破断、'low'=低速破断。
         * 始める姿勢は、必ず「コイルカー側で巻き取り中、ラッパー側は空で待機」にそろえる。
         * そうでない時（圧延の前、切断・公転・スリーブの挿入・前の製品の搬出の途中）は、その段取りが済んだ所へ移ってから始める
         */
        function startStripBreak(kind) {
            if (state.mode !== 'rolling') return false;
            const d = brk.getInfo();
            const i = state.steps.findIndex(function (s) { return s.type === d.step; });
            if (i < 0) return false;
            const cut = state.steps.findIndex(function (s) { return s.type === 'rotary_shear_carousel'; });
            const ready = state.steps[i].durationSec * d.at;
            if (state.stepIndex < i || state.stepIndex >= cut || (state.stepIndex === i && state.stepElapsed < ready)) {
                if (state.stepIndex >= cut) state.cycleCount += 1;      // 切断した後は、次のコイルを巻いている
                jumpToStep(i);
                state.stepElapsed = ready;
            }
            state.manualOverrides = {};
            applyVisualState(0);
            brk.begin(kind);
            applyVisualState(0);
            emitChange();
            return true;
        }

        function startRollChange() {
            if (brk.isOn()) brk.clear();
            if (state.mode !== 'roll_change') resumeAt = { index: state.stepIndex, elapsed: state.stepElapsed, held: heldAtEnd };
            state.mode = 'roll_change';
            state.steps = buildRcSteps();
            state.stepIndex = 0;
            state.stepElapsed = 0;
            heldAtEnd = false;
            state.isPlaying = true;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
        }
        function setManualOverride(key, value) {
            const num = checkManual(key, value);
            if (num === null) return false;
            state.isPlaying = false;
            state.manualOverrides[key] = num;
            applyManualOverrides();
            emitChange();
            return true;
        }
        function clearManualOverrides() {
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
        }
        function reset() {
            if (brk.isOn()) brk.clear();
            state.mode = 'rolling';
            state.steps = buildSteps();
            state.isPlaying = false;
            state.stepIndex = 0;
            state.stepElapsed = 0;
            heldAtEnd = false;
            resumeAt = null;
            state.cycleCount = 0;
            setRollChangeCount(0);
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
        }

        function isSamplingInspectionCycle() {
            return state.forceSamplingInspection || (state.cycleCount % 2 === 1);
        }

        function applyManualOverrides() {
            if (!model) return;
            const ov = state.manualOverrides;
            if (ov.entryCraneX !== undefined || ov.entryCraneHoist !== undefined) {
                model.setEntryCranePose(ov.entryCraneX || 0, ov.entryCraneHoist === undefined ? 1 : ov.entryCraneHoist, true);
            }
            if (ov.entryWbLift !== undefined || ov.entryWbAdv !== undefined) {
                model.setEntryWbPose(ov.entryWbLift || 0, ov.entryWbAdv || 0);
            }
            if (ov.bandCutterAct !== undefined) model.setBandCutterPose(ov.bandCutterAct);
            if (ov.transferCarPos !== undefined) model.setTransferPose(ov.transferCarPos);
            if (ov.car1Pos !== undefined || ov.car1Lift !== undefined || ov.car2Pos !== undefined || ov.car2Lift !== undefined) {
                model.setEntryCarsPose(ov.car1Pos || 0, ov.car1Lift || 0, ov.car2Pos || 0, ov.car2Lift || 0);
            }
            if (ov.por1Peeler !== undefined) model.por1Ctrl.setPeeler(ov.por1Peeler);
            if (ov.por1Pinch !== undefined) model.por1Ctrl.setPinch(ov.por1Pinch);
            if (ov.por2Peeler !== undefined) model.por2Ctrl.setPeeler(ov.por2Peeler);
            if (ov.por2Pinch !== undefined) model.por2Ctrl.setPinch(ov.por2Pinch);
            if (ov.shear1Cut !== undefined) model.shear1.setCut(ov.shear1Cut);
            if (ov.shear2Cut !== undefined) model.shear2.setCut(ov.shear2Cut);
            if (ov.welderActive !== undefined) model.setWeldPose(ov.welderActive >= 0.5 ? 0.5 : 0, ov.welderActive >= 0.5);
            if (ov.weldLoopIn !== undefined || ov.weldLoopOut !== undefined) {
                model.setWeldLoops(ov.weldLoopIn || 0, ov.weldLoopOut || 0);
            }
            COVER_KEYS.forEach(function (key, i) { if (ov[key] !== undefined) model.setTankCover(i, ov[key]); });
            if (ov.levelerMesh !== undefined) model.setLevelerMesh(Math.max(0, Math.min(1, ov.levelerMesh)));
            if (ov.trimmerWidthMm !== undefined) model.trimmer.setHalfWidth(Math.max(960, Math.min(1240, ov.trimmerWidthMm)) / 2000);
            if (ov.looperEntryPos !== undefined) model.looperEntry.setPos(ov.looperEntryPos);
            if (ov.looperMidPos !== undefined) model.looperMid.setPos(ov.looperMidPos);
            if (ov.looperPreTcmPos !== undefined) model.looperPreTcm.setPos(ov.looperPreTcmPos);
            if (
                ov.tcmHydRollGap !== undefined || ov.tcmImrShift !== undefined ||
                ov.tcmWrShift !== undefined || ov.tcmBender !== undefined ||
                ov.tcmPasslineWedge !== undefined || ov.tcmShutterOpen !== undefined ||
                ov.tcmCobbleGuard !== undefined || ov.tcmRollClamp !== undefined ||
                ov.tcmBurBalance !== undefined || ov.tcmSplashGuard !== undefined
            ) {
                model.setTcmActuators({
                    hydRollGap: ov.tcmHydRollGap,
                    imrShift: ov.tcmImrShift,
                    wrShift: ov.tcmWrShift,
                    bender: ov.tcmBender,
                    passlineWedge: ov.tcmPasslineWedge,
                    shutterOpen: ov.tcmShutterOpen,
                    cobbleGuard: ov.tcmCobbleGuard, rollClamp: ov.tcmRollClamp,
                    burBalance: ov.tcmBurBalance, splashGuard: ov.tcmSplashGuard
                });
            }
            if (ov.rollChangerStroke !== undefined || ov.pushPullerExt !== undefined || ov.tcmFloorPlate !== undefined) {
                model.setRollChangerPose(ov.rollChangerStroke || 0, ov.pushPullerExt || 0, ov.tcmFloorPlate || 0);
            }
            if (ov.flyingShearCut !== undefined) {
                model.fsDrumU.rotation.z = ov.flyingShearCut * Math.PI * 2;
                model.fsDrumL.rotation.z = -ov.flyingShearCut * Math.PI * 2;
            }
            if (ov.shearPinchClose !== undefined) model.shearUnits.setShearPinch(ov.shearPinchClose);
            if (ov.millPinchClose !== undefined || ov.millShearCut !== undefined) {
                // 刃だけを動かした時は、先にピンチロールが帯鋼を挟む
                model.shearUnits.setMillShear(ov.millPinchClose === undefined ? (ov.millShearCut > 0 ? 1 : 0) : ov.millPinchClose, ov.millShearCut || 0);
            }
            // 台車の位置を先に決め、カローゼルが旋回できるかを判定する
            if (ov.exitCarZ !== undefined || ov.exitCarLift !== undefined) {
                model.setExitCarPose(0, ov.exitCarZ || 0, ov.exitCarLift || 0);
            }
            if (ov.carouselAngle !== undefined || ov.trBeltWrap !== undefined || ov.trTipSupport !== undefined) {
                model.setCarouselPose(ov.carouselAngle === undefined ? model.getCarouselState().angle : ov.carouselAngle, ov.trBeltWrap, ov.trTipSupport, true);
            }
            if (ov.trExitTipSupport !== undefined) model.setExitTip(ov.trExitTipSupport);
            // スリーブ挿入装置。リールの正面へ進める時は、巻取側を空にし、先端支持とラッパーを先に退避させる
            if (SLEEVE_KEYS.some(function (key) { return ov[key] !== undefined; })) {
                const wait = model.sleeveUnit.WAIT;
                const feed = ov.sleeveFeed || 0;
                const pos = ov.sleeveCarPos !== undefined ? ov.sleeveCarPos : (ov.sleevePush > 0 ? 1 : (feed > 0 ? 0 : wait));
                const c = model.getCarouselState();
                if (pos > wait + 0.002 && (c.angle < 0.002 || c.angle > 0.998)) {
                    const i = c.angle > 0.5 ? 1 : 0;
                    model.trCoils[i].setRadius(0);
                    model.setTailVisible(false);
                    model.setTrSleeves([i ? model.trCoils[0].getRadius() > 0 : false, i ? false : model.trCoils[1].getRadius() > 0]);
                    model.setSleevePose({ car: wait });
                    model.setCarouselPose(c.angle, 0, 0, true);
                    model.mandrels[i].setExpand(0);
                }
                model.setSleevePose({ car: pos, clamp: ov.sleeveClamp !== undefined ? ov.sleeveClamp : (ov.sleevePush > 0 ? 0 : 1), push: ov.sleevePush || 0, feed: feed, loaded: feed === 0 });
            }
            if (ov.trWrapperDoor !== undefined || ov.trCarDoor !== undefined || ov.trSleeveDoor !== undefined) model.setCarouselDoors(ov.trWrapperDoor, ov.trCarDoor, ov.trSleeveDoor);
            if (ov.exitWbLift !== undefined || ov.exitWbAdv !== undefined) {
                model.setExitWbPose(ov.exitWbLift || 0, ov.exitWbAdv || 0);
            }
            if (ov.exitCraneX !== undefined || ov.exitCraneHoist !== undefined) {
                model.setExitCranePose(ov.exitCraneX || 0, ov.exitCraneHoist === undefined ? 1 : ov.exitCraneHoist, true);
            }
        }

        function applyVisualState(simDt) {
            if (brk.isOn()) { brk.draw(simDt); if (model) applyManualOverrides(); return; }
            drawStep(simDt);
            if (model) applyManualOverrides();
        }
        /** 今の工程を描く（手動操作の上書きは含まない） */
        function drawStep(simDt) {
            const step = state.steps[state.stepIndex];
            const t = Math.max(0, Math.min(1, state.stepElapsed / step.durationSec));
            const tel = state.telemetry;
            // 酸洗槽のカバーは、単独で開けている間のほかは閉じておく
            if (model) COVER_KEYS.forEach(function (key, i) { if (state.manualOverrides[key] === undefined) model.setTankCover(i, 0); });
            tel.stageLabel = step.label;
            tel.stepShortLabel = step.shortLabel;
            tel.progressPct = Math.round(t * 100);
            tel.activeEquipment = step.activeEquipment.slice();
            sequence.apply(state, step, t, simDt, isSamplingInspectionCycle());
        }

        function update(dt) {
            if (!isFinite(dt) || dt <= 0) return;
            const safeDt = Math.min(0.1, dt);
            if (!state.isPlaying) {
                // 溶接の点灯試験の間は、停止中でも火花を動かす
                if (model && state.manualOverrides.welderActive >= 0.5) model.setWeldPose(0.5, true, safeDt);
                if (model && Object.keys(state.manualOverrides).length === 0 && state.telemetry.coolantLpm > 0) {
                    model.updateCoolantAndFume(safeDt, true);
                }
                return;
            }

            const simDt = safeDt * state.speedMultiplier;
            if (brk.isOn()) {
                if (brk.step(simDt)) { applyVisualState(0); emitChange(); } else if (model) applyManualOverrides();
                return;
            }
            state.stepElapsed += simDt;
            const curStep = state.steps[state.stepIndex];
            if (state.stepElapsed >= curStep.durationSec && global.ZRM.stepStop.check(state)) emitChange();      // 見学で説明中の工程は、終わりの姿勢で止める
            else if (state.stepElapsed >= curStep.durationSec) {
                state.stepElapsed -= curStep.durationSec;
                if (state.stepIndex + 1 < state.steps.length) {
                    state.stepIndex += 1;
                } else if (state.mode === 'roll_change') {
                    // ロール組替完了 → 中断した場所から連続運転を続ける
                    setRollChangeCount(state.rollChangeCompletedCount + 1);
                    state.mode = 'rolling';
                    state.steps = buildSteps();
                    state.stepIndex = resumeAt ? resumeAt.index : 2;
                    state.stepElapsed = resumeAt ? resumeAt.elapsed : 0;
                    heldAtEnd = Boolean(resumeAt && resumeAt.held);
                    resumeAt = null;
                    emitChange();
                } else if (state.continuousRepeat || heldAtEnd) {
                    // 次サイクルへ（単発運転では、停止後にもう一度再生が押された時）
                    heldAtEnd = false;
                    state.cycleCount += 1;
                    state.stepIndex = 2;
                    emitChange();
                } else {
                    // 単発運転：最終姿勢のまま停止する（リールの役割はまだ入れ替えない）
                    heldAtEnd = true;
                    state.stepElapsed = curStep.durationSec;
                    state.isPlaying = false;
                    emitChange();
                }
            }
            applyVisualState(simDt);
        }

        applyVisualState(0);

        return {
            state: state,
            update: update,
            setPlaying: setPlaying,
            togglePlay: togglePlay,
            setContinuousRepeat: setContinuousRepeat,
            setSamplingInspectionMode: setSamplingInspectionMode,
            isSamplingInspectionCycle: isSamplingInspectionCycle,
            startRollChange: startRollChange,
            startStripBreak: startStripBreak,
            stripBreak: brk,
            setSpeedMultiplier: setSpeedMultiplier,
            setPassCount: setPassCount,
            jumpToStep: jumpToStep,
            setManualOverride: setManualOverride,
            clearManualOverrides: clearManualOverrides,
            reset: reset,
            onStateChange: onStateChange
        };
    }

    global.ZRM.createPltcmEngine = createPltcmEngine;
})(window);
