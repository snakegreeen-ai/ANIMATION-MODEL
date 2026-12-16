/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）シミュレーションエンジン
 * ・クレーン搬入 → 入側WB → #1/#2 POR交互装入 → 溶接中の入側横ルーパー吐出による連続圧延維持
 * ・フライングシャー走間切断 → カローゼル180°旋回 → 出側WB → 検査台払出
 * ・単独動作確認 (manualOverrides) 対応
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function smoothLerp(a, b, t) {
        const c = Math.max(0, Math.min(1, t));
        const s = c * c * (3 - 2 * c);
        return a + (b - a) * s;
    }

    function createPltcmEngine(model) {
        const buildSteps = global.ZRM.buildPltcmFlowSteps;
        const calcR = global.ZRM.calcCoilRadius;
        const computeShape = global.ZRM.computeShapeProfile;

        const state = {
            mode: 'rolling',
            isPlaying: true,
            speedMultiplier: 1.0,
            passCount: 5,
            steps: buildSteps(),
            stepIndex: 0,
            stepElapsed: 0,
            cycleCount: 0,
            manualOverrides: {},
            telemetry: {
                stageLabel: '',
                stepShortLabel: '',
                progressPct: 0,
                currentPass: 0,
                totalPasses: 5,
                directionText: '連続運転待機',
                lineSpeedMpm: 0,
                hInMm: 3.20,
                hOutMm: 0.45,
                reductionPct: 85.9,
                tensionInKn: 0,
                tensionOutKn: 0,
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

        const listeners = [];
        function onStateChange(fn) {
            if (typeof fn === 'function') listeners.push(fn);
        }
        function emitChange() {
            for (let i = 0; i < listeners.length; i++) {
                try { listeners[i](state); } catch (e) {}
            }
        }

        function setPlaying(flag) {
            state.isPlaying = Boolean(flag);
            emitChange();
        }
        function togglePlay() {
            setPlaying(!state.isPlaying);
        }
        function setSpeedMultiplier(val) {
            if (typeof val !== 'number' || !isFinite(val) || val <= 0) return false;
            state.speedMultiplier = Math.max(0.25, Math.min(10.0, val));
            emitChange();
            return true;
        }
        function setPassCount() {
            return false; // PLTCMは固定5スタンドタンデム
        }
        function jumpToStep(index) {
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= state.steps.length) {
                return false;
            }
            state.stepIndex = index;
            state.stepElapsed = 0;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
            return true;
        }
        function setManualOverride(key, value) {
            if (typeof key !== 'string' || !key) return false;
            const num = Number(value);
            if (!isFinite(num)) return false;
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
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.isPlaying = false;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
        }

        function update(rawDt) {
            if (typeof rawDt !== 'number' || !isFinite(rawDt) || rawDt < 0) return;
            const clampedDt = Math.min(rawDt, 0.1);
            const simDt = state.isPlaying ? clampedDt * state.speedMultiplier : 0;

            const step = state.steps[state.stepIndex];
            if (!step) return;

            state.stepElapsed += simDt;
            if (state.stepElapsed >= step.durationSec) {
                state.stepElapsed = 0;
                state.stepIndex += 1;
                if (state.stepIndex >= state.steps.length) {
                    state.stepIndex = 0;
                    state.cycleCount += 1;
                }
                emitChange();
            }
            applyVisualState(simDt);
        }

        function applyManualOverrides() {
            const ov = state.manualOverrides;
            if (!model) return;
            if (ov.craneX !== undefined || ov.craneHoist !== undefined) {
                model.setCranePose(ov.craneX || 0, ov.craneHoist || 0, true);
            }
            if (ov.wbLift !== undefined || ov.wbAdv !== undefined) {
                model.setEntryWbPose(ov.wbLift || 0, ov.wbAdv || 0);
            }
            if (ov.car1Pos !== undefined || ov.car2Pos !== undefined) {
                model.setEntryCarsPose(ov.car1Pos || 0, ov.car2Pos || 0);
            }
            if (ov.shear1Cut !== undefined) model.shear1.setCut(ov.shear1Cut);
            if (ov.shear2Cut !== undefined) model.shear2.setCut(ov.shear2Cut);
            if (ov.welderActive !== undefined) model.welderSpark.visible = ov.welderActive >= 0.5;
            if (ov.looperEntryPos !== undefined) model.looperEntry.setPos(ov.looperEntryPos);
            if (ov.looperMidPos !== undefined) model.looperMid.setPos(ov.looperMidPos);
            if (ov.looperPreTcmPos !== undefined) model.looperPreTcm.setPos(ov.looperPreTcmPos);
            if (ov.flyingShearCut !== undefined) {
                model.fsDrumU.rotation.z = ov.flyingShearCut * Math.PI * 2;
                model.fsDrumL.rotation.z = -ov.flyingShearCut * Math.PI * 2;
            }
            if (ov.carouselAngle !== undefined) model.setCarouselAngle(ov.carouselAngle);
        }

        function applyVisualState(simDt) {
            const step = state.steps[state.stepIndex];
            const t = Math.max(0, Math.min(1, state.stepElapsed / step.durationSec));
            const tel = state.telemetry;

            tel.stageLabel = step.label;
            tel.stepShortLabel = step.shortLabel;
            tel.progressPct = Math.round(t * 100);
            tel.activeEquipment = step.activeEquipment.slice();

            let entrySpeed = 0;
            let procSpeed = 0;
            let por1Frac = 0;
            let por2Frac = 0;
            let trAFrac = 0;
            let trBFrac = 0;

            if (model) {
                model.welderSpark.visible = false;
                model.shear1.setCut(0);
                model.shear2.setCut(0);
                model.wbCarryCoil.setRadius(0);
                model.car1Coil.setRadius(0);
                model.car2Coil.setRadius(0);
                model.exitWbCoil.setRadius(0);
                model.inspCoil.setRadius(0);
            }

            if (step.type === 'crane_loading') {
                tel.directionText = '入側クレーン＆WB → #1 POR装入';
                tel.lineSpeedMpm = 0;
                tel.rollingForceKn = 0;
                tel.coolantLpm = 0;
                if (model) {
                    model.setStripVisibility(false, false, false);
                    model.looperEntry.setPos(0.15);
                    model.looperMid.setPos(0.5);
                    model.looperPreTcm.setPos(0.5);
                    model.setCarouselAngle(0);
                }

                if (t < 0.35) {
                    const p = t / 0.35;
                    if (model) {
                        model.setCranePose(p, Math.sin(p * Math.PI), true);
                        model.setEntryWbPose(0, 0);
                        model.setEntryCarsPose(0, 0);
                    }
                } else if (t < 0.65) {
                    const p = (t - 0.35) / 0.30;
                    if (model) {
                        model.setCranePose(1, 1, false);
                        model.setEntryWbPose(Math.sin(p * Math.PI), p);
                        model.wbCarryCoil.group.position.x = smoothLerp(-36.5, -31.0, p);
                        model.wbCarryCoil.setRadius(0.84);
                        model.setEntryCarsPose(0, 0);
                    }
                } else {
                    const p = (t - 0.65) / 0.35;
                    if (model) {
                        model.setCranePose(0, 1, false);
                        model.setEntryWbPose(0, 0);
                        model.setEntryCarsPose(p < 0.7 ? p / 0.7 : 1 - (p - 0.7) / 0.3, 0);
                    }
                    if (p < 0.6) {
                        if (model) {
                            model.car1Coil.group.position.z = smoothLerp(3.6, -1.85, p / 0.6);
                            model.car1Coil.setRadius(0.84);
                        }
                    } else {
                        por1Frac = 1.0;
                    }
                }
            } else if (step.type === 'initial_threading') {
                tel.directionText = '#1 POR口出し → ルーパー貯蔵・通板';
                tel.lineSpeedMpm = 180;
                tel.rollingForceKn = 4500;
                tel.coolantLpm = 1800;
                entrySpeed = 3.0;
                procSpeed = 2.0;
                por1Frac = smoothLerp(1.0, 0.88, t);
                trAFrac = smoothLerp(0.05, 0.20, t);
                if (model) {
                    model.setCranePose(0, 1, false);
                    model.setEntryCarsPose(0, 0);
                    model.setStripVisibility(true, false, true);
                    model.looperEntry.setPos(smoothLerp(0.15, 0.90, t));
                    model.looperMid.setPos(0.55);
                    model.looperPreTcm.setPos(0.55);
                    model.shear1.setCut(t < 0.15 ? Math.sin((t / 0.15) * Math.PI) : 0);
                }
            } else if (step.type === 'steady_and_prep2') {
                tel.directionText = '連続酸洗・TCM圧延中（#2 PORへ次コイル装入）';
                tel.lineSpeedMpm = 850;
                tel.rollingForceKn = 12800;
                tel.coolantLpm = 4200;
                entrySpeed = 5.5;
                procSpeed = 8.0;
                por1Frac = smoothLerp(0.88, 0.25, t);
                trAFrac = smoothLerp(0.20, 0.75, t);
                if (model) {
                    model.setStripVisibility(true, false, true);
                    model.looperEntry.setPos(0.90);
                    model.looperMid.setPos(0.60);
                    model.looperPreTcm.setPos(0.60);
                }

                // 並行してクレーン＆WBで #2 POR へ次コイル装入
                if (t < 0.40) {
                    const p = t / 0.40;
                    if (model) model.setCranePose(p, Math.sin(p * Math.PI), true);
                } else if (t < 0.70) {
                    const p = (t - 0.40) / 0.30;
                    if (model) {
                        model.setCranePose(1, 1, false);
                        model.setEntryWbPose(Math.sin(p * Math.PI), p);
                        model.wbCarryCoil.group.position.x = smoothLerp(-36.5, -31.0, p);
                        model.wbCarryCoil.setRadius(0.84);
                    }
                } else {
                    const p = (t - 0.70) / 0.30;
                    if (model) model.setEntryCarsPose(0, p < 0.7 ? p / 0.7 : 1 - (p - 0.7) / 0.3);
                    if (p < 0.6) {
                        if (model) {
                            model.car2Coil.group.position.z = smoothLerp(3.6, 1.85, p / 0.6);
                            model.car2Coil.setRadius(0.84);
                        }
                    } else {
                        por2Frac = 1.0;
                    }
                }
            } else if (step.type === 'weld_with_looper') {
                tel.directionText = '入側溶接停止中（横ルーパー吐出でTCM連続維持！）';
                tel.lineSpeedMpm = 850;
                tel.rollingForceKn = 12800;
                tel.coolantLpm = 4200;
                entrySpeed = 0; // 入側は溶接停止！
                procSpeed = 8.0; // 中央・TCMは定常連続稼働！
                por1Frac = 0.08;
                por2Frac = 1.0;
                trAFrac = smoothLerp(0.75, 0.92, t);
                if (model) {
                    model.setStripVisibility(true, true, true);
                    model.shear1.setCut(t < 0.2 ? Math.sin((t / 0.2) * Math.PI) : 0);
                    model.shear2.setCut(t < 0.2 ? Math.sin((t / 0.2) * Math.PI) : 0);
                    model.welderSpark.visible = (t > 0.25 && t < 0.85) && (Math.floor(t * 40) % 2 === 0);
                    // 入側横ルーパーが縮んで帯鋼を吐き出す！
                    model.looperEntry.setPos(smoothLerp(0.90, 0.12, t));
                    model.looperMid.setPos(0.55);
                    model.looperPreTcm.setPos(0.55);
                }
            } else if (step.type === 'looper_refill') {
                tel.directionText = '溶接完了 → #2 POR高速追従・横ルーパー再充填';
                tel.lineSpeedMpm = 920;
                tel.rollingForceKn = 13100;
                tel.coolantLpm = 4400;
                entrySpeed = 10.5;
                procSpeed = 8.0;
                por2Frac = smoothLerp(1.0, 0.68, t);
                trAFrac = smoothLerp(0.92, 1.0, t);
                if (model) {
                    model.setStripVisibility(false, true, true);
                    model.looperEntry.setPos(smoothLerp(0.12, 0.88, t));
                    model.looperMid.setPos(0.60);
                    model.looperPreTcm.setPos(0.60);
                }
            } else if (step.type === 'flying_shear_carousel') {
                tel.directionText = 'フライングシャー走間切断 → カローゼル180°旋回切替';
                tel.lineSpeedMpm = 900;
                tel.rollingForceKn = 12900;
                tel.coolantLpm = 4300;
                entrySpeed = 8.0;
                procSpeed = 8.0;
                por2Frac = smoothLerp(0.68, 0.45, t);
                trAFrac = 1.0;
                trBFrac = t > 0.55 ? smoothLerp(0.05, 0.25, (t - 0.55) / 0.45) : 0;
                if (model) {
                    model.setStripVisibility(false, true, true);
                    model.looperEntry.setPos(0.88);
                    model.fsDrumU.rotation.z = t * Math.PI * 4;
                    model.fsDrumL.rotation.z = -t * Math.PI * 4;
                    model.setCarouselAngle(t < 0.25 ? 0 : (t < 0.75 ? (t - 0.25) / 0.50 : 1));
                }
            } else if (step.type === 'exit_wb_inspect') {
                tel.directionText = '出側WBコンベヤ搬送 → 検査台払出（連続圧延中）';
                tel.lineSpeedMpm = 900;
                tel.rollingForceKn = 12900;
                tel.coolantLpm = 4300;
                entrySpeed = 8.0;
                procSpeed = 8.0;
                por2Frac = smoothLerp(0.45, 0.20, t);
                trBFrac = smoothLerp(0.25, 0.55, t);
                if (model) {
                    model.setStripVisibility(false, true, true);
                    model.setCarouselAngle(1);
                    model.setExitWbPose(Math.sin(t * Math.PI * 2) * 0.5 + 0.5, t < 0.75 ? t / 0.75 : 1);
                    if (t < 0.75) {
                        model.exitWbCoil.group.position.x = smoothLerp(35.2, 41.2, t / 0.75);
                        model.exitWbCoil.setRadius(0.84);
                    } else {
                        model.inspCoil.setRadius(0.84);
                    }
                }
            }

            // コイル径反映・板形状プロファイル更新
            const r1 = por1Frac > 0 ? calcR(por1Frac, 0.28, 0.86) : 0;
            const r2 = por2Frac > 0 ? calcR(por2Frac, 0.28, 0.86) : 0;
            const rA = trAFrac > 0 ? calcR(trAFrac, 0.28, 0.84) : 0;
            const rB = trBFrac > 0 ? calcR(trBFrac, 0.28, 0.84) : 0;
            if (model) {
                model.por1Coil.setRadius(r1);
                model.por2Coil.setRadius(r2);
                model.trACoil.visible = rA > 0.30;
                if (model.trACoil.visible) model.trACoil.scale.set(rA, rA, 1);
                model.trBCoil.visible = rB > 0.30;
                if (model.trBCoil.visible) model.trBCoil.scale.set(rB, rB, 1);
            }

            tel.porRadiusMm = Math.round(Math.max(r1, r2) * 2000);
            tel.ltrRadiusMm = Math.round(rA * 2000);
            tel.rtrRadiusMm = Math.round(rB * 2000);
            tel.flatnessIUnit = procSpeed > 0 ? 3.2 : 0;
            tel.flatnessLabel = procSpeed > 0 ? '平坦制御中 (+3.2 I)' : '待機';
            tel.shapeProfile = computeShape(tel.flatnessIUnit);

            if (model) {
                model.rotateContinuousRolls(simDt, entrySpeed, procSpeed);
                applyManualOverrides();
            }
        }

        applyVisualState(0);

        return {
            state: state,
            update: update,
            setPlaying: setPlaying,
            togglePlay: togglePlay,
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
