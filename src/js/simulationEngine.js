/**
 * 20段リバースミル（ZRM）V2 シミュレーションエンジン
 * ・正面(+Z)搬入・ピーラー口出し・スリーブ装着・多パス正逆圧延・ストリッパー搬出
 * ・板形状(I-unit)リアルタイム計算＆AS-U/IMRシフト連動補正
 * ・対象機器単独動作確認（manualOverrides）サポート
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const PASSLINE_Y = 1.65;
    const REEL_Y = 1.10;
    const INNER_R = 0.254;
    const MAX_OUTER_R = 0.88;

    function calcCoilRadius(volumeFraction, innerR, maxOuterR) {
        const rIn = (typeof innerR === 'number' && isFinite(innerR) && innerR > 0) ? innerR : INNER_R;
        const rMax = (typeof maxOuterR === 'number' && isFinite(maxOuterR) && maxOuterR > rIn) ? maxOuterR : MAX_OUTER_R;
        if (typeof volumeFraction !== 'number' || !isFinite(volumeFraction) || volumeFraction <= 0) {
            return rIn;
        }
        const f = Math.max(0, Math.min(1, volumeFraction));
        return Math.sqrt(rIn * rIn + f * (rMax * rMax - rIn * rIn));
    }

    function thicknessToVisual(hMm) {
        const h = Math.max(0.1, Math.min(6.0, Number(hMm) || 1.0));
        return 0.012 + (h / 3.0) * 0.042;
    }

    function lerp(a, b, t) {
        const c = Math.max(0, Math.min(1, t));
        // S字加減速クッション補間（油圧・機械動作の現実感向上）
        const s = c * c * (3 - 2 * c);
        return a + (b - a) * s;
    }

    /**
     * 52ゾーン板形状(I-unit)プロファイル算出
     * @param {number} flatnessIndex >0: 耳波, <0: 中伸び, 0: 平坦
     * @returns {Array<number>} 長さ21の配列 (-1..+1 幅方向)
     */
    function computeShapeProfile(flatnessIndex) {
        const profile = [];
        const f = Number(flatnessIndex) || 0;
        for (let i = 0; i <= 20; i++) {
            const w = (i / 20) * 2 - 1; // -1 .. +1
            // 正値: 伸び過大（圧縮残留応力/波打ち）
            const val = f >= 0 ? f * (w * w - 0.35) : (-f) * ((1 - w * w) - 0.65);
            profile.push(Number(val.toFixed(2)));
        }
        return profile;
    }

    function createSimulationEngine(models) {
        const buildSteps = global.ZRM.buildRollingFlowSteps;
        const RC_PHASES = global.ZRM.ROLL_CHANGE_PHASES;

        const state = {
            mode: 'rolling',
            isPlaying: true,
            speedMultiplier: 1.0,
            passCount: 5,
            steps: buildSteps(5),
            stepIndex: 0,
            stepElapsed: 0,
            rollChangeElapsed: 0,
            rollChangeDuration: 36.0,
            rollChangeCompletedCount: 0,
            cycleCount: 0,
            housingType: 0, // 0: モノブロック, 1: 分割ハウジング
            manualOverrides: {},
            telemetry: {
                stageLabel: '',
                stepShortLabel: '',
                progressPct: 0,
                currentPass: 0,
                totalPasses: 5,
                directionText: '待機中',
                lineSpeedMpm: 0,
                hInMm: 3.00,
                hOutMm: 3.00,
                reductionPct: 0,
                tensionInKn: 0,
                tensionOutKn: 0,
                rollingForceKn: 0,
                hydraulicMpa: 14.0,
                coolantLpm: 0,
                flatnessIUnit: 0,
                flatnessLabel: '平坦 (±0 I)',
                shapeProfile: computeShapeProfile(0),
                porRadiusMm: 0,
                ltrRadiusMm: 0,
                rtrRadiusMm: 0,
                coilWeightTon: 18.0,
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

        function setPassCount(count) {
            if (typeof count !== 'number' || !Number.isInteger(count)) return false;
            const newSteps = buildSteps(count);
            if (!newSteps) return false;
            state.passCount = count;
            state.steps = newSteps;
            state.mode = 'rolling';
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.telemetry.totalPasses = count;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
            return true;
        }

        function jumpToStep(index) {
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= state.steps.length) {
                return false;
            }
            state.mode = 'rolling';
            state.stepIndex = index;
            state.stepElapsed = 0;
            state.manualOverrides = {};
            resetRollChangeVisuals();
            applyVisualState(0);
            emitChange();
            return true;
        }

        function startRollChange() {
            state.mode = 'roll_change';
            state.rollChangeElapsed = 0;
            state.isPlaying = true;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
            return true;
        }

        function setHousingType(isSplit) {
            state.housingType = isSplit ? 1 : 0;
            if (models && models.mill && models.mill.setHousingType) {
                models.mill.setHousingType(Boolean(isSplit));
            }
            emitChange();
        }

        /**
         * 対象機器の単独動作確認オーバーライド設定
         * 操作時は安全のため自動フローを一時停止する
         */
        function setManualOverride(key, value) {
            if (typeof key !== 'string' || !key) return false;
            const num = Number(value);
            if (!isFinite(num)) return false;

            if (key === 'housingType') {
                setHousingType(num >= 0.5);
                return true;
            }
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
            state.mode = 'rolling';
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.rollChangeElapsed = 0;
            state.isPlaying = false;
            state.manualOverrides = {};
            resetRollChangeVisuals();
            applyVisualState(0);
            emitChange();
        }

        function resetRollChangeVisuals() {
            if (!models) return;
            if (models.mill) {
                models.mill.setDoorOpenRatio(0);
                models.mill.setRollGapOffset(0);
                models.mill.setSplitHousingLift(0);
                if (models.mill.rollAnimRefs.wrUpperGroup) {
                    models.mill.rollAnimRefs.wrUpperGroup.position.z = 0;
                    models.mill.rollAnimRefs.wrLowerGroup.position.z = 0;
                    models.mill.rollAnimRefs.wrUpperGroup.visible = true;
                    models.mill.rollAnimRefs.wrLowerGroup.visible = true;
                }
            }
            if (models.rollChanger) {
                models.rollChanger.setCarriagePose(0, 5.6, 0);
                models.rollChanger.spareNewWrGroup.visible = true;
                models.rollChanger.carriedOldWrGroup.visible = false;
            }
        }

        function update(rawDt) {
            if (typeof rawDt !== 'number' || !isFinite(rawDt) || rawDt < 0) return;
            const clampedDt = Math.min(rawDt, 0.1);
            const simDt = state.isPlaying ? clampedDt * state.speedMultiplier : 0;

            if (state.mode === 'roll_change') {
                state.rollChangeElapsed += simDt;
                if (state.rollChangeElapsed >= state.rollChangeDuration) {
                    state.rollChangeElapsed = state.rollChangeDuration;
                    state.rollChangeCompletedCount += 1;
                    applyRollChangeVisuals(1.0);
                    state.isPlaying = false;
                    emitChange();
                    return;
                }
                applyVisualState(simDt);
                return;
            }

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

        function applyVisualState(simDt) {
            if (state.mode === 'roll_change') {
                const progress = Math.max(0, Math.min(1, state.rollChangeElapsed / state.rollChangeDuration));
                applyRollChangeVisuals(progress);
            } else {
                applyRollingVisuals(simDt);
            }
            applyManualOverrides();
        }

        function applyManualOverrides() {
            const ov = state.manualOverrides;
            if (!models) return;
            const mill = models.mill;
            const er = models.entryAndReels;
            const rc = models.rollChanger;

            if (mill) {
                if (ov.splitHousingLift !== undefined) mill.setSplitHousingLift(ov.splitHousingLift);
                if (ov.millDoorOpen !== undefined) mill.setDoorOpenRatio(ov.millDoorOpen);
                if (ov.passlineOffset !== undefined) mill.setPasslineOffset(ov.passlineOffset);
                if (ov.imrShift !== undefined) mill.setImrShift(ov.imrShift);
                if (ov.asuCrown !== undefined) mill.setAsuCrown(ov.asuCrown);
            }
            if (er) {
                if (ov.entryCarZ !== undefined || ov.entryCarLift !== undefined) {
                    er.entryCoilCar.setPose(ov.entryCarZ !== undefined ? ov.entryCarZ : 0, ov.entryCarLift !== undefined ? ov.entryCarLift : 0);
                }
                if (ov.leftCarZ !== undefined || ov.leftCarLift !== undefined) {
                    er.leftCoilCar.setPose(ov.leftCarZ !== undefined ? ov.leftCarZ : 0, ov.leftCarLift !== undefined ? ov.leftCarLift : 0);
                }
                if (ov.rightCarZ !== undefined || ov.rightCarLift !== undefined) {
                    er.rightCoilCar.setPose(ov.rightCarZ !== undefined ? ov.rightCarZ : 0, ov.rightCarLift !== undefined ? ov.rightCarLift : 0);
                }
                if (ov.porExpand !== undefined) er.porReel.setExpand(ov.porExpand);
                if (ov.porOutboard !== undefined) er.porReel.setOutboardOpen(ov.porOutboard);
                if (ov.porSnubber !== undefined) er.setPorSnubber(ov.porSnubber);
                if (ov.porPeelerPillar !== undefined || ov.porPeelerSwing !== undefined) {
                    er.setPorPeeler(ov.porPeelerPillar !== undefined ? ov.porPeelerPillar : 0, ov.porPeelerSwing !== undefined ? ov.porPeelerSwing : 0);
                }
                if (ov.ltrExpand !== undefined) er.ltrReel.setExpand(ov.ltrExpand);
                if (ov.ltrGripper !== undefined) er.ltrReel.setGripper(ov.ltrGripper);
                if (ov.ltrOutboard !== undefined) er.ltrReel.setOutboardOpen(ov.ltrOutboard);
                if (ov.ltrStripper !== undefined) er.ltrReel.setStripper(ov.ltrStripper);
                if (ov.ltrSleeveSwing !== undefined || ov.ltrSleevePush !== undefined) {
                    er.ltrSleeveInserter.setPose(ov.ltrSleeveSwing !== undefined ? ov.ltrSleeveSwing : 0, ov.ltrSleevePush !== undefined ? ov.ltrSleevePush : 0);
                }
                if (ov.leftBwEngage !== undefined || ov.leftBwArms !== undefined || ov.leftBwTension !== undefined) {
                    er.leftBeltWrapper.setPose(ov.leftBwEngage || 0, ov.leftBwArms || 0, ov.leftBwTension || 0);
                }
                if (ov.leftWiperGap !== undefined) er.leftSideUnits.setWiperGap(ov.leftWiperGap);

                if (ov.rtrExpand !== undefined) er.rtrReel.setExpand(ov.rtrExpand);
                if (ov.rtrGripper !== undefined) er.rtrReel.setGripper(ov.rtrGripper);
                if (ov.rtrOutboard !== undefined) er.rtrReel.setOutboardOpen(ov.rtrOutboard);
                if (ov.rtrStripper !== undefined) er.rtrReel.setStripper(ov.rtrStripper);
                if (ov.rtrSleeveSwing !== undefined || ov.rtrSleevePush !== undefined) {
                    er.rtrSleeveInserter.setPose(ov.rtrSleeveSwing !== undefined ? ov.rtrSleeveSwing : 0, ov.rtrSleevePush !== undefined ? ov.rtrSleevePush : 0);
                }
                if (ov.rightBwEngage !== undefined || ov.rightBwArms !== undefined || ov.rightBwTension !== undefined) {
                    er.rightBeltWrapper.setPose(ov.rightBwEngage || 0, ov.rightBwArms || 0, ov.rightBwTension || 0);
                }
                if (ov.rightWiperGap !== undefined) er.rightSideUnits.setWiperGap(ov.rightWiperGap);
            }
            if (rc && (ov.rcCarriageZ !== undefined || ov.rcArmExtend !== undefined)) {
                rc.setCarriagePose(0, lerp(5.6, 2.25, ov.rcCarriageZ || 0), lerp(0, 0.85, ov.rcArmExtend || 0));
            }
        }

        function applyRollingVisuals(simDt) {
            const step = state.steps[state.stepIndex];
            const t = Math.max(0, Math.min(1, state.stepElapsed / step.durationSec));
            const tel = state.telemetry;

            tel.stageLabel = step.label;
            tel.stepShortLabel = step.shortLabel;
            tel.progressPct = Math.round(t * 100);
            tel.activeEquipment = step.activeEquipment.slice();

            const cs = models ? models.coilAndStrip : null;
            const er = models ? models.entryAndReels : null;
            const mill = models ? models.mill : null;
            const drv = models ? models.drive : null;

            if (mill) {
                mill.setDoorOpenRatio(0);
                mill.setRollGapOffset(0);
                mill.setCoolantSpraysVisible(false);
            }

            let porFrac = 0;
            let ltrFrac = 0;
            let rtrFrac = 0;
            let flatnessI = 0;

            if (step.type === 'loading') {
                tel.currentPass = 0;
                tel.directionText = '正面搬入＆RTRスリーブ装着';
                tel.lineSpeedMpm = 0;
                tel.hInMm = 3.00;
                tel.hOutMm = 3.00;
                tel.reductionPct = 0;
                tel.tensionInKn = 0;
                tel.tensionOutKn = 0;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 14.5;
                tel.coolantLpm = 0;

                if (cs) cs.hideAllStrips();
                if (er) {
                    er.leftBeltWrapper.setPose(0, 0, 0);
                    er.rightBeltWrapper.setPose(0, 0, 0);
                    er.rightCoilCar.setPose(0, 0);
                    er.leftCoilCar.setPose(0, 0);
                    er.ltrReel.setStripper(0);
                    er.rtrReel.setStripper(0);
                    er.ltrSleeveInserter.setPose(0, 0);
                    er.setPorPeeler(0, 0);

                    // RTRへ並行してスリーブ装着
                    const slvSw = t < 0.25 ? t / 0.25 : (t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
                    const slvPu = t < 0.25 ? 0 : (t < 0.55 ? (t - 0.25) / 0.3 : (t < 0.7 ? 1 - (t - 0.55) / 0.15 : 0));
                    er.rtrReel.setOutboardOpen(slvSw);
                    er.rtrSleeveInserter.setPose(slvSw, slvPu);

                    // POR正面挿入シーケンス
                    if (t < 0.25) {
                        const p = t / 0.25;
                        er.porReel.setOutboardOpen(p);
                        er.porReel.setExpand(0);
                        er.setPorSnubber(0);
                        const pose = er.entryCoilCar.setPose(0, lerp(0, 0.75, p));
                        if (cs) {
                            cs.entryTransferCoil.group.position.set(pose.x, 1.10 + pose.liftY, pose.z);
                            cs.entryTransferCoil.setRadius(MAX_OUTER_R);
                            cs.exitTransferCoil.setRadius(0);
                        }
                    } else if (t < 0.65) {
                        const p = (t - 0.25) / 0.40;
                        er.porReel.setOutboardOpen(1);
                        const pose = er.entryCoilCar.setPose(p, 0.75);
                        if (cs) {
                            cs.entryTransferCoil.group.position.set(pose.x, 1.10 + pose.liftY, pose.z);
                            cs.entryTransferCoil.setRadius(MAX_OUTER_R);
                        }
                    } else if (t < 0.82) {
                        const p = (t - 0.65) / 0.17;
                        porFrac = 1.0;
                        er.porReel.setExpand(p);
                        er.setPorSnubber(p);
                        er.porReel.setOutboardOpen(1 - p);
                        er.entryCoilCar.setPose(1, lerp(0.75, 0, p));
                        if (cs) cs.entryTransferCoil.setRadius(0);
                    } else {
                        const p = (t - 0.82) / 0.18;
                        porFrac = 1.0;
                        er.porReel.setExpand(1);
                        er.setPorSnubber(1);
                        er.porReel.setOutboardOpen(0);
                        er.entryCoilCar.setPose(1 - p, 0);
                        if (cs) cs.entryTransferCoil.setRadius(0);
                    }
                }
            } else if (step.type === 'threading') {
                tel.currentPass = 1;
                tel.directionText = '口出し・通板中（POR → RTR）';
                tel.lineSpeedMpm = 30;
                tel.hInMm = 3.00;
                tel.hOutMm = 3.00;
                tel.reductionPct = 0;
                tel.tensionInKn = 15;
                tel.tensionOutKn = 15;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 16.0;
                tel.coolantLpm = 300;
                porFrac = 1.0 - t * 0.04;
                rtrFrac = Math.max(0, (t - 0.72) / 0.28) * 0.04;

                if (er) {
                    er.entryCoilCar.setPose(0, 0);
                    er.porReel.setExpand(1);
                    er.porReel.setOutboardOpen(0);
                    er.rtrReel.setOutboardOpen(0);
                    er.rtrSleeveInserter.setPose(0, 0);
                    er.setPorSnubber(t < 0.4 ? 1 : Math.max(0.2, 1 - (t - 0.4) * 1.5));
                    // ピーラー昇降＆スイング口出し
                    const peelP = t < 0.2 ? t / 0.2 : (t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45);
                    const peelS = t < 0.15 ? 0 : (t < 0.35 ? (t - 0.15) / 0.2 : (t < 0.55 ? 1 - (t - 0.35) / 0.2 : 0));
                    er.setPorPeeler(peelP, peelS);

                    // 右ベルトラッパー（スイング進入・上下アーム抱込・ベルト張力）
                    const bwEng = t < 0.50 ? 0 : (t < 0.65 ? (t - 0.50) / 0.15 : (t < 0.88 ? 1 : 1 - (t - 0.88) / 0.12));
                    const bwArm = t < 0.60 ? 0 : (t < 0.85 ? 1 : 1 - (t - 0.85) / 0.15);
                    er.rightBeltWrapper.setPose(bwEng, bwArm, bwArm);
                    er.rtrReel.setGripper(t > 0.78 ? 1 : 0);
                    er.rtrReel.setExpand(t > 0.78 ? 1 : 0.4);
                    er.leftSideUnits.setWiperGap(0);
                    er.rightSideUnits.setWiperGap(0);
                    // 低速通板 30 m/min = 0.50 m/s（実周速準拠）
                    er.rotateLineRolls(simDt, 0.50, 1);
                }
                if (mill) mill.rotateRolls(simDt, 0.50, 1);
                if (drv) drv.rotateDrives(simDt, 0.50, 1);

                if (cs) {
                    cs.entryTransferCoil.setRadius(0);
                    cs.exitTransferCoil.setRadius(0);
                    const headX = lerp(-11.5, 6.6, Math.min(1, t / 0.78));
                    const vThick = thicknessToVisual(3.0);
                    const rPor = calcCoilRadius(porFrac);
                    const rRtr = calcCoilRadius(rtrFrac);

                    cs.segLtrToDefL.hide();
                    if (headX > -11.5) {
                        const xEnd1 = Math.min(headX, -9.0);
                        const ratio1 = (xEnd1 - (-11.5)) / (-9.0 - (-11.5));
                        cs.segPorToPinch.setBetween(-11.5, REEL_Y + rPor, xEnd1, lerp(REEL_Y + rPor, PASSLINE_Y, ratio1), vThick);
                    }
                    if (headX > -9.0) {
                        cs.segPinchToDefL.setBetween(-9.0, PASSLINE_Y, Math.min(headX, -4.2), PASSLINE_Y, vThick);
                    } else cs.segPinchToDefL.hide();

                    if (headX > -4.2) {
                        cs.segDefLToMill.setBetween(-4.2, PASSLINE_Y, Math.min(headX, 0), PASSLINE_Y, vThick, 0, 0);
                    } else cs.segDefLToMill.hide();

                    if (headX > 0) {
                        cs.segMillToDefR.setBetween(0, PASSLINE_Y, Math.min(headX, 4.2), PASSLINE_Y, vThick, 0, 0);
                    } else cs.segMillToDefR.hide();

                    if (headX > 4.2) {
                        const xEnd5 = Math.min(headX, 6.6);
                        const ratio5 = (xEnd5 - 4.2) / (6.6 - 4.2);
                        cs.segDefRToRtr.setBetween(4.2, PASSLINE_Y, xEnd5, lerp(PASSLINE_Y, REEL_Y + rRtr, ratio5), vThick);
                    } else cs.segDefRToRtr.hide();

                    cs.updateFlowArrows(simDt, 1, 0.25, -8.8, Math.max(-7.5, Math.min(headX, 4.0)));
                }
            } else if (step.type === 'tail_transfer') {
                const pass1 = state.steps.find(function (s) { return s.id === 'pass_1'; }).passInfo;
                tel.currentPass = 1;
                tel.directionText = 'LTRスリーブ＆尻端巻付中';
                tel.lineSpeedMpm = 25;
                tel.hInMm = pass1.hOut;
                tel.hOutMm = pass1.hOut;
                tel.reductionPct = 0;
                tel.tensionInKn = 20;
                tel.tensionOutKn = 25;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 15.5;
                tel.coolantLpm = 200;

                porFrac = Math.max(0, 0.05 * (1 - t * 2));
                ltrFrac = 0.04 + t * 0.03;
                rtrFrac = 0.96 - t * 0.03;

                if (er) {
                    er.rightBeltWrapper.setPose(0, 0, 0);
                    const slvSw = t < 0.35 ? t / 0.35 : (t < 0.55 ? 1 - (t - 0.35) / 0.2 : 0);
                    er.ltrReel.setOutboardOpen(slvSw > 0.2 ? 1 : 0);
                    er.ltrSleeveInserter.setPose(slvSw, t < 0.45 ? Math.sin(t * Math.PI * 2) : 0);
                    const bwL = t < 0.4 ? 0 : (t < 0.85 ? 1 : 1 - (t - 0.85) / 0.15);
                    er.leftBeltWrapper.setPose(bwL, bwL, bwL);
                    er.ltrReel.setGripper(t > 0.7 ? 1 : 0);
                    er.ltrReel.setExpand(1);
                    er.rotateLineRolls(simDt, 0.6, -1);
                }
                if (mill) mill.rotateRolls(simDt, 0.6, -1);

                if (cs) {
                    const vThick = thicknessToVisual(pass1.hOut);
                    const rLtr = calcCoilRadius(ltrFrac);
                    const rRtr = calcCoilRadius(rtrFrac);
                    cs.segPorToPinch.hide();
                    cs.segPinchToDefL.hide();
                    cs.segLtrToDefL.setBetween(-6.6, REEL_Y + rLtr, -4.2, PASSLINE_Y, vThick);
                    cs.segDefLToMill.setBetween(-4.2, PASSLINE_Y, 0, PASSLINE_Y, vThick, 0, 0);
                    cs.segMillToDefR.setBetween(0, PASSLINE_Y, 4.2, PASSLINE_Y, vThick, 0, 0);
                    cs.segDefRToRtr.setBetween(4.2, PASSLINE_Y, 6.6, REEL_Y + rRtr, vThick);
                    cs.updateFlowArrows(simDt, -1, 0.2, -4.0, 4.0);
                }
            } else if (step.type === 'rolling') {
                const p = step.passInfo;
                const speedFactor = t < 0.12 ? (0.15 + 0.85 * (t / 0.12)) : (t > 0.88 ? (0.15 + 0.85 * ((1 - t) / 0.12)) : 1.0);
                const liveSpeed = p.speedMpm * speedFactor;

                tel.currentPass = p.pass;
                tel.directionText = p.dir > 0
                    ? ('正転圧延（' + p.from.toUpperCase() + ' → ' + p.to.toUpperCase() + '）')
                    : ('逆転圧延（' + p.from.toUpperCase() + ' → ' + p.to.toUpperCase() + '）');
                tel.lineSpeedMpm = Math.round(liveSpeed);
                tel.hInMm = p.hIn;
                tel.hOutMm = p.hOut;
                tel.reductionPct = Number((((p.hIn - p.hOut) / p.hIn) * 100).toFixed(1));
                tel.tensionInKn = Math.round(p.tensionInKn * (0.4 + 0.6 * speedFactor));
                tel.tensionOutKn = Math.round(p.tensionOutKn * (0.4 + 0.6 * speedFactor));
                tel.rollingForceKn = Math.round(p.forceKn * (0.65 + 0.35 * speedFactor));
                tel.hydraulicMpa = 21.0;
                tel.coolantLpm = Math.round(1600 + (liveSpeed / 600) * 800);

                // 板形状（AS-UとIMRシフトの自動制御で後半ほど平坦化していく様子を再現）
                const autoShift = Math.sin(t * Math.PI) * 0.45 * p.dir;
                const autoCrown = -Math.sign(p.rawFlatness) * Math.min(1, t * 1.4) * 0.55;
                flatnessI = p.rawFlatness * (1 - 0.65 * Math.min(1, t * 1.3)) + Math.sin(t * 10) * 1.5;

                if (p.from === 'por' && p.to === 'rtr') {
                    porFrac = lerp(0.96, 0.05, t);
                    rtrFrac = lerp(0.04, 0.96, t);
                    ltrFrac = 0;
                } else if (p.from === 'rtr' && p.to === 'ltr') {
                    rtrFrac = lerp(0.93, 0.06, t);
                    ltrFrac = lerp(0.07, 0.94, t);
                    porFrac = 0;
                } else {
                    ltrFrac = lerp(0.94, 0.06, t);
                    rtrFrac = lerp(0.06, 0.95, t);
                    porFrac = 0;
                }

                // 実設備準拠の実周速（m/min → m/s）でロール・コイルを駆動
                const visualSpeed = liveSpeed / 60;
                if (mill) {
                    mill.setCoolantSpraysVisible(speedFactor > 0.25);
                    mill.setImrShift(autoShift);
                    mill.setAsuCrown(autoCrown);
                    mill.rotateRolls(simDt, visualSpeed, p.dir);
                }
                if (er) {
                    er.leftBeltWrapper.setPose(0, 0, 0);
                    er.rightBeltWrapper.setPose(0, 0, 0);
                    er.leftSideUnits.setWiperGap(1);
                    er.rightSideUnits.setWiperGap(1);
                    er.porReel.setOutboardOpen(0);
                    er.ltrReel.setOutboardOpen(0);
                    er.rtrReel.setOutboardOpen(0);
                    er.rotateLineRolls(simDt, visualSpeed, p.dir);
                }
                if (drv) drv.rotateDrives(simDt, visualSpeed, p.dir);

                if (cs) {
                    cs.entryTransferCoil.setRadius(0);
                    cs.exitTransferCoil.setRadius(0);

                    const rPor = calcCoilRadius(porFrac);
                    const rLtr = calcCoilRadius(ltrFrac);
                    const rRtr = calcCoilRadius(rtrFrac);

                    const thickLeft = thicknessToVisual(p.dir > 0 ? p.hIn : p.hOut);
                    const thickRight = thicknessToVisual(p.dir > 0 ? p.hOut : p.hIn);
                    const flatEntry = p.dir > 0 ? flatnessI * 0.35 : flatnessI;
                    const flatExit = p.dir > 0 ? flatnessI : flatnessI * 0.35;
                    const ph = cs.getWavePhase();

                    if (p.from === 'por') {
                        cs.segPorToPinch.setBetween(-11.5, REEL_Y + rPor, -9.0, PASSLINE_Y, thickLeft);
                        cs.segPinchToDefL.setBetween(-9.0, PASSLINE_Y, -4.2, PASSLINE_Y, thickLeft);
                        cs.segLtrToDefL.hide();
                    } else {
                        cs.segPorToPinch.hide();
                        cs.segPinchToDefL.hide();
                        cs.segLtrToDefL.setBetween(-6.6, REEL_Y + rLtr, -4.2, PASSLINE_Y, thickLeft);
                    }
                    cs.segDefLToMill.setBetween(-4.2, PASSLINE_Y, 0, PASSLINE_Y, thickLeft, flatEntry, ph);
                    cs.segMillToDefR.setBetween(0, PASSLINE_Y, 4.2, PASSLINE_Y, thickRight, flatExit, ph);
                    cs.segDefRToRtr.setBetween(4.2, PASSLINE_Y, 6.6, REEL_Y + rRtr, thickRight);

                    cs.updateFlowArrows(simDt, p.dir, liveSpeed / 600, p.from === 'por' ? -8.8 : -4.0, 4.0);

                    if (porFrac > 0) {
                        const dA = -(visualSpeed * p.dir / rPor) * simDt;
                        cs.porCoil.rotate(dA);
                        if (er) er.porReel.drumGroup.rotation.z += dA;
                    }
                    if (ltrFrac > 0) {
                        const dA = -(visualSpeed * p.dir / rLtr) * simDt;
                        cs.ltrCoil.rotate(dA);
                        if (er) er.ltrReel.drumGroup.rotation.z += dA;
                    }
                    if (rtrFrac > 0) {
                        const dA = -(visualSpeed * p.dir / rRtr) * simDt;
                        cs.rtrCoil.rotate(dA);
                        if (er) er.rtrReel.drumGroup.rotation.z += dA;
                    }
                }
            } else if (step.type === 'unloading') {
                tel.currentPass = state.passCount;
                tel.directionText = 'ストリッパー押出＆正面搬出中';
                tel.lineSpeedMpm = 0;
                tel.hInMm = 0.40;
                tel.hOutMm = 0.40;
                tel.reductionPct = 86.7;
                tel.tensionInKn = 0;
                tel.tensionOutKn = 0;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 14.5;
                tel.coolantLpm = 0;

                if (cs) cs.hideAllStrips();
                if (er) {
                    er.leftBeltWrapper.setPose(0, 0, 0);
                    er.rightBeltWrapper.setPose(0, 0, 0);
                    er.leftSideUnits.setWiperGap(0);
                    er.rightSideUnits.setWiperGap(0);

                    // 0.0-0.25: 右コイルカー正面(+Z)からRTR下へ進入・上昇、RTR先端支持開放
                    if (t < 0.25) {
                        const p = t / 0.25;
                        rtrFrac = 1.0;
                        er.rtrReel.setOutboardOpen(p);
                        er.rtrReel.setExpand(1 - p * 0.8);
                        er.rtrReel.setGripper(0);
                        er.rtrReel.setStripper(0);
                        er.rightCoilCar.setPose(p, p * 0.72);
                        if (cs) cs.exitTransferCoil.setRadius(0);
                    } else if (t < 0.50) {
                        // 0.25-0.50: ストリッパープレートが背面(-Z)からコイルを前方押し出し
                        const p = (t - 0.25) / 0.25;
                        rtrFrac = p < 0.6 ? 1.0 : 0;
                        er.rtrReel.setOutboardOpen(1);
                        er.rtrReel.setExpand(0);
                        er.rtrReel.setStripper(p);
                        const pose = er.rightCoilCar.setPose(1, 0.72);
                        if (cs) {
                            if (p >= 0.45) {
                                cs.exitTransferCoil.group.position.set(pose.x, 1.10 + pose.liftY, lerp(0, 0.65, (p - 0.45) / 0.55));
                                cs.exitTransferCoil.setRadius(MAX_OUTER_R);
                            } else {
                                cs.exitTransferCoil.setRadius(0);
                            }
                        }
                    } else if (t < 0.82) {
                        // 0.50-0.82: コイルカーが出側重量計スキッド(+Z)へ後退搬出
                        const p = (t - 0.50) / 0.32;
                        er.rtrReel.setOutboardOpen(1);
                        er.rtrReel.setStripper(1 - p);
                        const pose = er.rightCoilCar.setPose(1 - p, 0.72);
                        if (cs) {
                            cs.exitTransferCoil.group.position.set(pose.x, 1.10 + pose.liftY, pose.z);
                            cs.exitTransferCoil.setRadius(MAX_OUTER_R);
                        }
                    } else {
                        // 0.82-1.0: 重量計スキッドへ降下着座
                        const p = (t - 0.82) / 0.18;
                        er.rtrReel.setOutboardOpen(1 - p);
                        er.rtrReel.setStripper(0);
                        er.rightCoilCar.setPose(0, lerp(0.72, 0, p));
                        if (cs) {
                            cs.exitTransferCoil.group.position.set(6.6, 1.10, 6.4);
                            cs.exitTransferCoil.setRadius(MAX_OUTER_R);
                        }
                    }
                }
            }

            // テレメトリ板形状反映
            tel.flatnessIUnit = Number(flatnessI.toFixed(1));
            tel.flatnessLabel = Math.abs(flatnessI) < 4
                ? ('平坦 (' + flatnessI.toFixed(1) + ' I)')
                : (flatnessI > 0 ? ('耳波 +' + flatnessI.toFixed(1) + ' I') : ('中伸び ' + flatnessI.toFixed(1) + ' I'));
            tel.shapeProfile = computeShapeProfile(flatnessI);

            const rPorFinal = porFrac > 0 ? calcCoilRadius(porFrac) : 0;
            const rLtrFinal = ltrFrac > 0 ? calcCoilRadius(ltrFrac) : 0;
            const rRtrFinal = rtrFrac > 0 ? calcCoilRadius(rtrFrac) : 0;

            tel.porRadiusMm = Math.round(rPorFinal * 2000);
            tel.ltrRadiusMm = Math.round(rLtrFinal * 2000);
            tel.rtrRadiusMm = Math.round(rRtrFinal * 2000);

            if (cs) {
                cs.porCoil.setRadius(rPorFinal);
                cs.ltrCoil.setRadius(rLtrFinal);
                cs.rtrCoil.setRadius(rRtrFinal);
            }
        }

        function applyRollChangeVisuals(progress) {
            const p = Math.max(0, Math.min(1, progress));
            const tel = state.telemetry;

            let currentPhase = RC_PHASES[RC_PHASES.length - 1];
            for (let i = 0; i < RC_PHASES.length; i++) {
                if (p >= RC_PHASES[i].start && p < RC_PHASES[i].end) {
                    currentPhase = RC_PHASES[i];
                    break;
                }
            }

            tel.stageLabel = currentPhase.label;
            tel.stepShortLabel = 'ロール組替中';
            tel.progressPct = Math.round(p * 100);
            tel.directionText = 'ロール自動組替シーケンス';
            tel.lineSpeedMpm = 0;
            tel.tensionInKn = 0;
            tel.tensionOutKn = 0;
            tel.rollingForceKn = 0;
            tel.hydraulicMpa = 14.0;
            tel.coolantLpm = 0;
            tel.activeEquipment = currentPhase.activeEquipment.slice();

            if (!models) return;
            const mill = models.mill;
            const rc = models.rollChanger;
            const cs = models.coilAndStrip;

            if (cs) cs.hideAllStrips();
            if (mill) mill.setCoolantSpraysVisible(false);

            const wrU = mill.rollAnimRefs.wrUpperGroup;
            const wrL = mill.rollAnimRefs.wrLowerGroup;

            if (p < 0.14) {
                mill.setRollGapOffset(lerp(0, 0.055, p / 0.14));
                mill.setDoorOpenRatio(0);
                rc.setCarriagePose(0, 5.6, 0);
                rc.spareNewWrGroup.visible = true;
                rc.carriedOldWrGroup.visible = false;
                wrU.position.z = 0;
                wrL.position.z = 0;
            } else if (p < 0.28) {
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio((p - 0.14) / 0.14);
                rc.setCarriagePose(0, 5.6, 0);
            } else if (p < 0.44) {
                const localT = (p - 0.28) / 0.16;
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio(1);
                rc.setCarriagePose(0, lerp(5.6, 2.25, Math.min(1, localT * 1.25)), lerp(0, 0.85, Math.max(0, (localT - 0.5) * 2)));
            } else if (p < 0.64) {
                const localT = (p - 0.44) / 0.20;
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio(1);
                const zPull = lerp(0, 2.25, localT);
                wrU.position.z = zPull;
                wrL.position.z = zPull;
                rc.setCarriagePose(0, 2.25, lerp(0.85, -0.35, localT));
                rc.spareNewWrGroup.visible = true;
                rc.carriedOldWrGroup.visible = localT > 0.92;
            } else if (p < 0.84) {
                const localT = (p - 0.64) / 0.20;
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio(1);
                if (localT < 0.35) {
                    rc.setCarriagePose(lerp(0, -0.32, localT / 0.35), 2.25, -0.35);
                    rc.carriedOldWrGroup.visible = true;
                    rc.spareNewWrGroup.visible = true;
                    wrU.visible = false;
                    wrL.visible = false;
                } else {
                    const pushT = (localT - 0.35) / 0.65;
                    rc.setCarriagePose(-0.32, 2.25, lerp(-0.35, 0.85, pushT));
                    rc.carriedOldWrGroup.visible = true;
                    rc.spareNewWrGroup.visible = false;
                    wrU.visible = true;
                    wrL.visible = true;
                    const zPush = lerp(2.25, 0, pushT);
                    wrU.position.z = zPush;
                    wrL.position.z = zPush;
                }
            } else {
                const localT = (p - 0.84) / 0.16;
                wrU.visible = true;
                wrL.visible = true;
                wrU.position.z = 0;
                wrL.position.z = 0;
                const retractT = Math.min(1, localT * 1.6);
                rc.setCarriagePose(lerp(-0.32, 0, retractT), lerp(2.25, 5.6, retractT), lerp(0.85, 0, retractT));
                rc.carriedOldWrGroup.visible = true;
                rc.spareNewWrGroup.visible = false;
                const doorCloseT = Math.max(0, (localT - 0.35) / 0.65);
                mill.setDoorOpenRatio(1 - doorCloseT);
                mill.setRollGapOffset(lerp(0.055, 0, doorCloseT));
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
            startRollChange: startRollChange,
            setHousingType: setHousingType,
            setManualOverride: setManualOverride,
            clearManualOverrides: clearManualOverrides,
            reset: reset,
            onStateChange: onStateChange
        };
    }

    global.ZRM.calcCoilRadius = calcCoilRadius;
    global.ZRM.thicknessToVisual = thicknessToVisual;
    global.ZRM.computeShapeProfile = computeShapeProfile;
    global.ZRM.createSimulationEngine = createSimulationEngine;
})(window);
