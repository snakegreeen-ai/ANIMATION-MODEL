/**
 * 20段リバースミル（ZRM）V2 シミュレーションエンジン
 * ・正面(+Z)搬入・ピーラー口出し・スリーブ装着・多パス正逆圧延・ストリッパー搬出
 * ・板形状(I-unit)リアルタイム計算＆AS-U/IMRシフト連動補正
 * ・対象機器単独動作確認（manualOverrides）サポート
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const LAYOUT = global.ZRM.ZRM_LAYOUT;
    const PASSLINE_Y = LAYOUT.PASS_Y;
    const REEL_Y = LAYOUT.REEL_Y;
    const INNER_R = LAYOUT.MANDREL_R;
    const MAX_OUTER_R = LAYOUT.COIL_R;
    const POR_X = LAYOUT.POR_X;
    const PINCH_X = LAYOUT.PINCH_X;
    const LTR_X = LAYOUT.LTR_X;
    const RTR_X = LAYOUT.RTR_X;
    const DEF_X = LAYOUT.DEFLECTOR_X;
    const SHEAR_X = LAYOUT.SHEAR_X;
    const CROP = LAYOUT.CROP_LEN;

    function calcCoilRadius(volumeFraction, innerR, maxOuterR) {
        const rIn = (typeof innerR === 'number' && isFinite(innerR) && innerR > 0) ? innerR : INNER_R;
        const rMax = (typeof maxOuterR === 'number' && isFinite(maxOuterR) && maxOuterR > rIn) ? maxOuterR : MAX_OUTER_R;
        if (typeof volumeFraction !== 'number' || !isFinite(volumeFraction) || volumeFraction <= 0) {
            return rIn;
        }
        const f = Math.max(0, Math.min(1, volumeFraction));
        return Math.sqrt(rIn * rIn + f * (rMax * rMax - rIn * rIn));
    }

    /** コイル外周の接点（帯鋼がコイルへ食い込まない位置） */
    function reelTangent(reelX, r, toX) {
        // LTR/RTRは装着済みスリーブの外径より内側には巻かれない
        const base = reelX === POR_X ? r : Math.max(r, LAYOUT.SLEEVE_R + 0.006);
        return global.ZRM.upperTangent(reelX, REEL_Y, base, toX, PASSLINE_Y);
    }

    /**
     * ペイオフリール〜ピンチロールの帯鋼経路。ベンディングロールのうち帯鋼に触れるロールだけを通す。
     * depth: 上ロール下端がパスラインより下がる量（負＝開）
     */
    function porPath(r, depth) {
        const Z = global.ZRM;
        const c = LAYOUT.BEND_R + LAYOUT.STRIP_HT;
        const BX = LAYOUT.BEND_X;
        const coil = Z.stripRoll(POR_X, REEL_Y, r, -1);
        const end = Z.stripPoint(PINCH_X, PASSLINE_Y);
        const heightAt = function (a, b, x) {
            const t = Z.circleTangent(a, b);
            return t.p[1] + (t.q[1] - t.p[1]) * (x - t.p[0]) / (t.q[0] - t.p[0]);
        };
        const low = function (s) { return Z.stripRoll(BX + s * LAYOUT.BEND_PITCH, PASSLINE_Y - c, c, -1); };
        const pressed = heightAt(coil, end, BX) > PASSLINE_Y - depth;
        const mid = pressed ? Z.stripRoll(BX, PASSLINE_Y - depth + c, c, 1) : null;
        const items = [coil];
        if (heightAt(coil, mid || end, BX - LAYOUT.BEND_PITCH) < PASSLINE_Y - 1e-4) items.push(low(-1));
        if (mid) {
            items.push(mid);
            if (heightAt(mid, end, BX + LAYOUT.BEND_PITCH) < PASSLINE_Y - 1e-4) items.push(low(1));
        }
        items.push(end);
        return Z.solveStripPath(items);
    }

    /** 区間 [a, b] を 0..1 に正規化（範囲外は端で止める） */
    function span(t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); }

    function thicknessToVisual(hMm) {
        const h = Math.max(0.1, Math.min(6.0, Number(hMm) || 1.0));
        // 板厚は視認できる範囲で実寸に寄せる（ロールやベルトへの食い込みを防ぐ）
        return 0.007 + (h / 3.0) * 0.015;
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
            state.cycleCount = 0;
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
                setCarriage(models.rollChanger, 0, models.rollChanger.WAIT_Z, 0);
                showCarried(models.rollChanger, true, false);
            }
        }

        function update(rawDt) {
            if (typeof rawDt !== 'number' || !isFinite(rawDt) || rawDt < 0) return;
            const clampedDt = Math.min(rawDt, 0.1);
            const simDt = state.isPlaying ? clampedDt * state.speedMultiplier : 0;

            if (state.mode === 'roll_change') {
                state.rollChangeElapsed += simDt;
                if (state.rollChangeElapsed >= state.rollChangeDuration) {
                    // ロール組替完了 → 中断した工程の続きから圧延を再開する
                    state.rollChangeElapsed = 0;
                    state.rollChangeCompletedCount += 1;
                    state.mode = 'rolling';
                    resetRollChangeVisuals();
                    applyVisualState(0);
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
                if (ov.porBender !== undefined) er.setPorBender(ov.porBender);
                if (ov.leftShearCut !== undefined) er.leftShear.setCut(ov.leftShearCut);
                if (ov.rightShearCut !== undefined) er.rightShear.setCut(ov.rightShearCut);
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
                setCarriage(rc, 0, lerp(rc.WAIT_Z, rc.WORK_Z, ov.rcCarriageZ || 0), lerp(0, rc.STROKE, ov.rcArmExtend || 0));
            }
        }

        /** 動かない機器の待機姿勢。各工程はここから必要な機器だけを動かす */
        function restPose(er) {
            [er.entryCoilCar, er.leftCoilCar, er.rightCoilCar].forEach(function (c) { c.setPose(0, 0); });
            [er.porReel, er.ltrReel, er.rtrReel].forEach(function (r) { r.setOutboardOpen(0); });
            er.ltrReel.setStripper(0);
            er.rtrReel.setStripper(0);
            er.ltrSleeveInserter.setPose(0, 0);
            er.rtrSleeveInserter.setPose(0, 0);
            er.setPorPeeler(0, 0);
            er.setPorSnubber(0);
            er.setPorBender(0);
            [er.leftShear, er.rightShear].forEach(function (s) { s.setCut(0); s.setCrop(1, 0); });
            er.leftSideUnits.setWiperGap(0);
            er.rightSideUnits.setWiperGap(0);
        }

        /**
         * 無人搬送台車とクレーンによるコイルの受渡し。圧延と並行して行う。
         * 入側：次のコイルを通板中にスキッドへ補充 ／ 出側：前サイクルの製品を次の搬入中に積み出す
         */
        function applyLogistics(step, t) {
            const lg = models ? models.logistics : null;
            const cs = models ? models.coilAndStrip : null;
            if (!lg || !cs) return;
            const K = global.ZRM.sequenceKit;
            const ease = K.ease;
            const isPass1 = step.type === 'rolling' && step.passInfo.pass === 1;
            const p = { crane: [0, 1, false, 0], agvIn: [0, true] };
            let entrySkid = step.type !== 'loading';
            if (step.type === 'threading') {
                entrySkid = false;
                K.craneGrab(p, t, 0.03, 0.40, 1);
                if (t >= 0.42) entrySkid = K.craneLoad(p, t, 0.42, 0.99);
            } else if (isPass1) {
                p.agvIn = t < 0.5 ? [1, false] : [1 - ease(t, 0.50, 0.75), true];
            }
            lg.setCrane(0, p.crane);
            lg.setCarrier(0, p.agvIn);
            if (step.type !== 'loading') {
                cs.entryTransferCoil.group.position.set(POR_X, LAYOUT.SKID_CY, LAYOUT.SKID_Z);
                cs.entryTransferCoil.setRadius(entrySkid ? MAX_OUTER_R : 0);
            }

            const product = state.cycleCount > 0;       // 前サイクルの製品コイルがあるか
            let crane = [0, 1, false, 0];
            let agvOut = [0, false];
            let exitSkid = false;
            if (step.type === 'loading' && product) {
                const held = t >= 0.41 && t < 0.81;
                exitSkid = t < 0.41;
                crane = [
                    ease(t, 0.04, 0.17) * (1 - ease(t, 0.52, 0.66)),
                    1 - ease(t, 0.15, 0.31) + ease(t, 0.42, 0.54) - ease(t, 0.64, 0.80) + ease(t, 0.89, 1),
                    held,
                    1.55 * (ease(t, 0, 0.06) - ease(t, 0.32, 0.40) + ease(t, 0.82, 0.89) - ease(t, 0.96, 1))
                ];
                agvOut = [0, t >= 0.81];
            } else if (step.type === 'threading' && product) {
                agvOut = [ease(t, 0.05, 0.32), true];
            } else if (isPass1 && product) {
                agvOut = [1 - ease(t, 0.10, 0.40), false];
            }
            lg.setCrane(1, crane);
            lg.setCarrier(1, agvOut);
            if (step.type !== 'unloading') {
                cs.exitTransferCoil.group.position.set(RTR_X, LAYOUT.SKID_CY, LAYOUT.SKID_Z);
                cs.exitTransferCoil.setRadius(exitSkid ? MAX_OUTER_R : 0);
            }
        }

        /** 帯鋼の尾端(tailX)より下流側だけを表示する */
        function drawFrom(seg, tailX, x1, y1, x2, y2, thick) {
            if (tailX >= x2 - 0.02) { seg.hide(); return; }
            const xs = Math.max(tailX, x1);
            seg.setBetween(xs, y1 + (y2 - y1) * (xs - x1) / (x2 - x1), x2, y2, thick, 0, 0);
        }

        /** シャーの刃：区間 [a, b] の中央で下りきり、元へ戻る */
        function bladeStroke(t, a, b) {
            const m = (a + b) / 2;
            return lerp(0, 1, span(t, a, m)) * (1 - lerp(0, 1, span(t, m, b)));
        }

        /** ベンディングロールの曲げ深さ（単独操作中はその値に合わせ、帯鋼とロールを一致させる） */
        function bendOf(v) {
            const o = state.manualOverrides.porBender;
            return global.ZRM.zrmBendDepth(o !== undefined ? o : v);
        }

        /** 帯鋼の送りに合わせて回るコイルとマンドレル */
        function turnReel(coil, reel, r, speed, dir, simDt) {
            const dA = -(speed * dir / r) * simDt;
            coil.rotate(dA);
            if (reel) reel.drumGroup.rotation.z += dA;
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
            if (er) restPose(er);
            applyLogistics(step, t);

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

                    // RTRへ並行してスリーブ装着（先端支持を開いてから旋回→挿入→後退→旋回戻り）
                    er.rtrReel.setOutboardOpen(lerp(0, 1, span(t, 0, 0.12)) * (1 - lerp(0, 1, span(t, 0.88, 1))));
                    er.rtrReel.setExpand(span(t, 0.53, 0.56));
                    er.rtrReel.setGripper(0);
                    er.ltrReel.setExpand(0);
                    er.ltrReel.setGripper(0);
                    er.rtrReel.setSleeve(t >= 0.54);
                    er.ltrReel.setSleeve(false);
                    er.rtrSleeveInserter.setLoaded(t < 0.54);
                    er.ltrSleeveInserter.setLoaded(true);
                    er.rtrSleeveInserter.setPose(
                        lerp(0, 1, span(t, 0.10, 0.28)) * (1 - lerp(0, 1, span(t, 0.72, 0.88))),
                        lerp(0, 1, span(t, 0.30, 0.52)) * (1 - lerp(0, 1, span(t, 0.56, 0.72)))
                    );

                    // POR装入：サドル上昇でコイルを受け取り→リール芯高さのまま挿入→拡張→先端支持→下降・後退
                    const lift = lerp(0, 1, span(t, 0.04, 0.20)) * (1 - lerp(0, 1, span(t, 0.80, 0.90)));
                    const travel = lerp(0, 1, span(t, 0.22, 0.60)) * (1 - lerp(0, 1, span(t, 0.90, 1)));
                    const seated = t >= 0.62;
                    er.porReel.setOutboardOpen(lerp(0, 1, span(t, 0, 0.14)) * (1 - lerp(0, 1, span(t, 0.70, 0.80))));
                    er.porReel.setExpand(span(t, 0.62, 0.70));
                    er.setPorSnubber(lerp(0, 1, span(t, 0.70, 0.80)), MAX_OUTER_R);
                    const pose = er.entryCoilCar.setPose(travel, lift);
                    porFrac = seated ? 1.0 : 0;
                    if (cs) {
                        if (seated) {
                            cs.entryTransferCoil.setRadius(0);
                        } else {
                            cs.entryTransferCoil.group.position.set(pose.x, pose.coilY, pose.z);
                            cs.entryTransferCoil.setRadius(MAX_OUTER_R);
                        }
                    }
                }
            } else if (step.type === 'threading') {
                tel.currentPass = 1;
                // 先端はミル手前の左シャーで一度止まり、不良部を切り落としてから進む
                const cutting = t >= 0.34 && t < 0.46;
                const feed = 0.50 * (t < 0.40 ? 1 - span(t, 0.31, 0.34) : span(t, 0.46, 0.49));
                const cropped = t > 0.39;       // 切り端の表示開始と同時に板端を切り替える
                const bend = lerp(0, 1, span(t, 0.12, 0.18)) * (1 - lerp(0, 1, span(t, 0.52, 0.64)));
                tel.directionText = cutting ? '左シャーで先端の不良部を切断中' : '口出し・通板中（POR → RTR）';
                tel.lineSpeedMpm = Math.round(feed * 60);
                tel.hInMm = 3.00;
                tel.hOutMm = 3.00;
                tel.reductionPct = 0;
                tel.tensionInKn = 15;
                tel.tensionOutKn = 15;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 16.0;
                tel.coolantLpm = 300;
                porFrac = 1.0 - t * 0.04;
                rtrFrac = Math.max(0, (t - 0.76) / 0.24) * 0.04;

                if (er) {
                    er.porReel.setExpand(1);
                    er.ltrReel.setExpand(0);
                    er.ltrReel.setGripper(0);
                    er.ltrReel.setSleeve(false);
                    er.ltrSleeveInserter.setLoaded(true);
                    er.rtrSleeveInserter.setLoaded(false);
                    er.leftBeltWrapper.setPose(0, 0, 0);
                    er.setPorSnubber(t < 0.4 ? 1 : 1 - lerp(0, 1, span(t, 0.4, 0.75)), calcCoilRadius(porFrac));
                    // ピーラー昇降＆スイング口出し
                    const peelP = t < 0.2 ? t / 0.2 : (t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45);
                    const peelS = t < 0.15 ? 0 : (t < 0.35 ? (t - 0.15) / 0.2 : (t < 0.55 ? 1 - (t - 0.35) / 0.2 : 0));
                    er.setPorPeeler(peelP, peelS);
                    er.setPorBender(bend);
                    er.leftShear.setCut(bladeStroke(t, 0.36, 0.42));
                    er.leftShear.setCrop(1, span(t, 0.39, 0.52));

                    // 右ベルトラッパー（スイング進入・上下アーム抱込・ベルト張力）
                    const bwEng = lerp(0, 1, span(t, 0.46, 0.62)) * (1 - lerp(0, 1, span(t, 0.90, 1)));
                    const bwArm = lerp(0, 1, span(t, 0.62, 0.74)) * (1 - lerp(0, 1, span(t, 0.84, 0.90)));
                    er.rightBeltWrapper.setPose(bwEng, bwArm, bwArm, Math.max(LAYOUT.SLEEVE_R + (t > 0.76 ? 0.014 : 0), calcCoilRadius(rtrFrac)));
                    er.rtrReel.setSleeve(true);
                    er.rightBeltWrapper.advance(t > 0.76 ? 0.50 * simDt : 0);
                    er.rtrReel.setGripper(t > 0.78 ? 1 : 0);
                    er.rtrReel.setExpand(1);
                    // 低速通板 30 m/min = 0.50 m/s（実周速準拠）
                    er.rotateLineRolls(simDt, feed, 1);
                }
                if (mill) mill.rotateRolls(simDt, feed, 1);
                if (drv) drv.rotateDrives(simDt, feed, 1);

                if (cs) {
                    const vThick = thicknessToVisual(3.0);
                    const rPor = calcCoilRadius(porFrac);
                    const rRtr = calcCoilRadius(rtrFrac);
                    const pOut = reelTangent(POR_X, rPor, PINCH_X);
                    const pIn = reelTangent(RTR_X, rRtr, DEF_X);
                    const headX = !cropped ? lerp(pOut[0], CROP - SHEAR_X, span(t, 0, 0.34)) : lerp(-SHEAR_X, pIn[0], span(t, 0.46, 0.77));
                    // 板先端(headX)まで、区間[x1,x2]の帯鋼を順に表示する
                    const drawTo = function (seg, x1, y1, x2, y2) {
                        if (headX <= x1 + 0.02) { seg.hide(); return; }
                        const xe = Math.min(headX, x2);
                        seg.setBetween(x1, y1, xe, y1 + (y2 - y1) * (xe - x1) / (x2 - x1), vThick, 0, 0);
                    };
                    cs.segLtrToDefL.hide();
                    cs.segPorToPinch.setPath(porPath(rPor, bendOf(bend)), -Infinity, headX, vThick);
                    drawTo(cs.segPinchToDefL, PINCH_X, PASSLINE_Y, -DEF_X, PASSLINE_Y);
                    drawTo(cs.segDefLToMill, -DEF_X, PASSLINE_Y, 0, PASSLINE_Y);
                    drawTo(cs.segMillToDefR, 0, PASSLINE_Y, DEF_X, PASSLINE_Y);
                    drawTo(cs.segDefRToRtr, DEF_X, PASSLINE_Y, pIn[0], pIn[1]);
                    turnReel(cs.porCoil, er && er.porReel, rPor, feed, 1, simDt);
                    if (t > 0.77) turnReel(cs.rtrCoil, er && er.rtrReel, rRtr, feed, 1, simDt);

                    cs.updateFlowArrows(simDt, feed > 0 ? 1 : 0, 0.25, PINCH_X + 0.2, Math.max(PINCH_X + 1.5, Math.min(headX, 4.0)));
                }
            } else if (step.type === 'tail_transfer') {
                // 前半 k: ペイオフリールから尾端が抜け、左シャーで止まる
                // 後半 u: 尾端の不良部を切り落とし、左リールへスリーブを装着して、逆送りした帯端をベルトラッパーで巻き付ける
                const pass1 = state.steps.find(function (s) { return s.id === 'pass_1'; }).passInfo;
                const k = Math.min(1, state.stepElapsed / step.tailOutSec);
                const u = Math.max(0, (state.stepElapsed - step.tailOutSec) / (step.durationSec - step.tailOutSec));
                const out = k < 1;
                const move = out ? 2.4 * span(k, 0, 0.15) * (1 - span(k, 0.85, 1)) : (u > 0.36 ? 0.6 : 0);
                const dir = out ? 1 : -1;
                tel.currentPass = 1;
                tel.directionText = out ? '1パス目の尾端がペイオフリールから抜けて停止' : (u < 0.13 ? '左シャーで尾端の不良部を切断中' : 'LTRスリーブ＆尻端巻付中');
                tel.lineSpeedMpm = Math.round(move * 60);
                tel.hInMm = pass1.hOut;
                tel.hOutMm = pass1.hOut;
                tel.reductionPct = 0;
                tel.tensionInKn = out ? 0 : 20;
                tel.tensionOutKn = 25;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 15.5;
                tel.coolantLpm = 200;

                porFrac = 0.05 * (1 - span(k, 0, 0.45));
                // 帯端がLTRへ届き、ベルトラッパーが巻き付けてからコイルになる
                ltrFrac = span(u, 0.62, 1) * 0.07;
                rtrFrac = 0.96 - u * 0.03;

                if (er) {
                    er.rightBeltWrapper.setPose(0, 0, 0);
                    er.leftSideUnits.setWiperGap(1 - span(k, 0, 0.3));
                    er.rightSideUnits.setWiperGap(1 - span(k, 0, 0.3));
                    er.ltrReel.setOutboardOpen(lerp(0, 1, span(u, 0, 0.08)) * (1 - lerp(0, 1, span(u, 0.46, 0.54))));
                    er.ltrSleeveInserter.setPose(
                        lerp(0, 1, span(u, 0.06, 0.16)) * (1 - lerp(0, 1, span(u, 0.38, 0.48))),
                        lerp(0, 1, span(u, 0.16, 0.26)) * (1 - lerp(0, 1, span(u, 0.28, 0.38)))
                    );
                    const bwL = lerp(0, 1, span(u, 0.44, 0.56)) * (1 - lerp(0, 1, span(u, 0.90, 1)));
                    const bwLArm = lerp(0, 1, span(u, 0.56, 0.66)) * (1 - lerp(0, 1, span(u, 0.84, 0.90)));
                    er.leftBeltWrapper.setPose(bwL, bwLArm, bwLArm, Math.max(LAYOUT.SLEEVE_R + (u > 0.58 ? 0.014 : 0), calcCoilRadius(ltrFrac)));
                    er.ltrReel.setSleeve(u >= 0.27);
                    er.ltrSleeveInserter.setLoaded(u < 0.27);
                    er.rtrSleeveInserter.setLoaded(false);
                    er.leftBeltWrapper.advance(u > 0.64 ? 0.6 * simDt : 0);
                    er.ltrReel.setGripper(u > 0.7 ? 1 : 0);
                    er.ltrReel.setExpand(span(u, 0.27, 0.34));
                    er.rtrReel.setSleeve(true);
                    er.rtrReel.setExpand(1);
                    er.rtrReel.setGripper(1);
                    er.porReel.setExpand(1);
                    er.leftShear.setCut(bladeStroke(u, 0.02, 0.12));
                    er.leftShear.setCrop(-1, span(u, 0.07, 0.26));
                    er.rotateLineRolls(simDt, move, dir);
                }
                if (mill) mill.rotateRolls(simDt, move, dir);
                if (drv) drv.rotateDrives(simDt, move, dir);

                if (cs) {
                    const vThick = thicknessToVisual(pass1.hOut);
                    const rPor = calcCoilRadius(porFrac);
                    const rLtr = calcCoilRadius(ltrFrac);
                    const rRtr = calcCoilRadius(rtrFrac);
                    const pOut = reelTangent(POR_X, rPor, PINCH_X);
                    const lIn = reelTangent(LTR_X, rLtr, -DEF_X);
                    const rOut = reelTangent(RTR_X, rRtr, DEF_X);
                    // 尾端：シャーで停止 → 切断後は切り口から左リールへ逆送り
                    const reach = span(u, 0.36, 0.62);
                    const tailX = u <= 0.07 ? lerp(pOut[0], -SHEAR_X - CROP, span(k, 0.45, 1)) : -SHEAR_X + (lIn[0] + SHEAR_X) * reach;
                    if (out) cs.segPorToPinch.setPath(porPath(rPor, bendOf(0)), tailX, Infinity, vThick);
                    else cs.segPorToPinch.hide();
                    if (out) {
                        drawFrom(cs.segPinchToDefL, tailX, PINCH_X, PASSLINE_Y, -DEF_X, PASSLINE_Y, vThick);
                        cs.segLtrToDefL.hide();
                    } else {
                        cs.segPinchToDefL.hide();
                        drawFrom(cs.segLtrToDefL, tailX, lIn[0], lIn[1], -DEF_X, PASSLINE_Y, vThick);
                    }
                    drawFrom(cs.segDefLToMill, tailX, -DEF_X, PASSLINE_Y, 0, PASSLINE_Y, vThick);
                    cs.segMillToDefR.setBetween(0, PASSLINE_Y, DEF_X, PASSLINE_Y, vThick, 0, 0);
                    cs.segDefRToRtr.setBetween(DEF_X, PASSLINE_Y, rOut[0], rOut[1], vThick);
                    if (porFrac > 0) turnReel(cs.porCoil, er && er.porReel, rPor, move, dir, simDt);
                    turnReel(cs.rtrCoil, er && er.rtrReel, rRtr, move, dir, simDt);
                    if (ltrFrac > 0) turnReel(cs.ltrCoil, er && er.ltrReel, rLtr, move, dir, simDt);
                    cs.updateFlowArrows(simDt, move > 0 ? dir : 0, 0.2, -4.0, 4.0);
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
                const autoCrown = -Math.sign(p.rawFlatness) * Math.min(1, t * 1.4) * 0.55 * (1 - span(t, 0.92, 1));
                // 加減速の間は張力で波が伸ばされ、パスの継ぎ目で形状が跳ばない
                flatnessI = (p.rawFlatness * (1 - 0.65 * Math.min(1, t * 1.3)) + Math.sin(t * 10) * 1.5) * span(speedFactor, 0.15, 1);

                if (p.from === 'por' && p.to === 'rtr') {
                    porFrac = lerp(0.96, 0.05, t);
                    rtrFrac = lerp(0.04, 0.96, t);
                    ltrFrac = 0;
                } else if (p.from === 'rtr' && p.to === 'ltr') {
                    rtrFrac = lerp(0.93, 0.06, t);
                    ltrFrac = lerp(p.pass === 2 ? 0.07 : 0.06, 0.94, t);
                    porFrac = 0;
                } else {
                    ltrFrac = lerp(0.94, 0.06, t);
                    // 途中のパスは次パスの開始量に、最終パスは巻上げ工程の開始量に合わせる
                    rtrFrac = lerp(0.06, p.pass < state.passCount ? 0.93 : 0.95, t);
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
                    const wiper = p.pass <= 2 ? span(t, 0, 0.06) : 1;   // 通板・巻付けの直後だけ閉じ動作を見せる
                    er.leftSideUnits.setWiperGap(wiper);
                    er.rightSideUnits.setWiperGap(wiper);
                    er.rtrReel.setSleeve(true);
                    er.rtrReel.setExpand(1);
                    er.rtrReel.setGripper(1);
                    er.porReel.setExpand(1);
                    er.ltrReel.setSleeve(p.pass > 1);
                    er.ltrReel.setExpand(p.pass > 1 ? 1 : 0);
                    er.ltrReel.setGripper(p.pass > 1 ? 1 : 0);
                    er.rtrSleeveInserter.setLoaded(p.pass > 2 || (p.pass === 2 && t > 0.5)); // 次コイル用のスリーブを補充
                    er.ltrSleeveInserter.setLoaded(p.pass < 2);
                    er.rotateLineRolls(simDt, visualSpeed, p.dir);
                }
                if (drv) drv.rotateDrives(simDt, visualSpeed, p.dir);

                if (cs) {
                    const rPor = calcCoilRadius(porFrac);
                    const rLtr = calcCoilRadius(ltrFrac);
                    const rRtr = calcCoilRadius(rtrFrac);

                    const thickLeft = thicknessToVisual(p.dir > 0 ? p.hIn : p.hOut);
                    const thickRight = thicknessToVisual(p.dir > 0 ? p.hOut : p.hIn);
                    const flatEntry = p.dir > 0 ? flatnessI * 0.35 : flatnessI;
                    const flatExit = p.dir > 0 ? flatnessI : flatnessI * 0.35;
                    const ph = cs.getWavePhase();

                    if (p.from === 'por') {
                        cs.segPorToPinch.setPath(porPath(rPor, bendOf(0)), -Infinity, Infinity, thickLeft);
                        cs.segPinchToDefL.setBetween(PINCH_X, PASSLINE_Y, -DEF_X, PASSLINE_Y, thickLeft);
                        cs.segLtrToDefL.hide();
                    } else {
                        cs.segPorToPinch.hide();
                        cs.segPinchToDefL.hide();
                        const lOut = reelTangent(LTR_X, rLtr, -DEF_X);
                        cs.segLtrToDefL.setBetween(lOut[0], lOut[1], -DEF_X, PASSLINE_Y, thickLeft);
                    }
                    const rEnd = reelTangent(RTR_X, rRtr, DEF_X);
                    cs.segDefLToMill.setBetween(-DEF_X, PASSLINE_Y, 0, PASSLINE_Y, thickLeft, flatEntry, ph);
                    cs.segMillToDefR.setBetween(0, PASSLINE_Y, DEF_X, PASSLINE_Y, thickRight, flatExit, ph);
                    cs.segDefRToRtr.setBetween(DEF_X, PASSLINE_Y, rEnd[0], rEnd[1], thickRight);

                    cs.updateFlowArrows(simDt, p.dir, liveSpeed / 600, p.from === 'por' ? PINCH_X + 0.2 : -4.0, 4.0);

                    if (porFrac > 0) turnReel(cs.porCoil, er && er.porReel, rPor, visualSpeed, p.dir, simDt);
                    if (ltrFrac > 0) turnReel(cs.ltrCoil, er && er.ltrReel, rLtr, visualSpeed, p.dir, simDt);
                    if (rtrFrac > 0) turnReel(cs.rtrCoil, er && er.rtrReel, rRtr, visualSpeed, p.dir, simDt);
                }
            } else if (step.type === 'unloading') {
                tel.currentPass = state.passCount;
                // 前半 k: 左リールから尾端が抜けて右リールへ巻き終わる ／ 後半 u: 抜出しと搬送
                const k = Math.min(1, state.stepElapsed / step.tailOutSec);
                const u = Math.max(0, (state.stepElapsed - step.tailOutSec) / (step.durationSec - step.tailOutSec));
                // 尾端は右シャーで止まり、不良部を切り落としてから巻き終わる
                const move = k < 0.62 ? 2.6 * span(k, 0, 0.10) * (1 - span(k, 0.54, 0.62)) : (k < 0.80 ? 0 : 1.2 * span(k, 0.80, 0.84) * (1 - span(k, 0.95, 1)));
                const wound = 0.9 * span(k, 0, 0.62) + 0.1 * span(k, 0.80, 1);
                tel.directionText = k >= 0.62 && k < 0.80 ? '右シャーで尾端の不良部を切断中' : k < 1 ? '最終パスの尾端を右リールへ巻取り中' : 'ストリッパー押出＆正面搬出中';
                tel.lineSpeedMpm = Math.round(move * 60);
                tel.hInMm = 0.40;
                tel.hOutMm = 0.40;
                tel.reductionPct = 86.7;
                tel.tensionInKn = 0;
                tel.tensionOutKn = 0;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 14.5;
                tel.coolantLpm = 0;

                ltrFrac = 0.06 * (1 - span(k, 0, 0.28));
                if (cs) {
                    const vThick = thicknessToVisual(0.40);
                    const lOut = reelTangent(LTR_X, calcCoilRadius(ltrFrac), -DEF_X);
                    const rWind = calcCoilRadius(0.95 + 0.05 * wound);
                    const rIn = reelTangent(RTR_X, rWind, DEF_X);
                    const tailX = k <= 0.71 ? lerp(lOut[0], SHEAR_X - CROP, span(k, 0.28, 0.62)) : lerp(SHEAR_X, rIn[0], span(k, 0.80, 1));
                    cs.segPorToPinch.hide();
                    cs.segPinchToDefL.hide();
                    drawFrom(cs.segLtrToDefL, tailX, lOut[0], lOut[1], -DEF_X, PASSLINE_Y, vThick);
                    drawFrom(cs.segDefLToMill, tailX, -DEF_X, PASSLINE_Y, 0, PASSLINE_Y, vThick);
                    drawFrom(cs.segMillToDefR, tailX, 0, PASSLINE_Y, DEF_X, PASSLINE_Y, vThick);
                    drawFrom(cs.segDefRToRtr, tailX, DEF_X, PASSLINE_Y, rIn[0], rIn[1], vThick);
                    if (ltrFrac > 0) turnReel(cs.ltrCoil, er && er.ltrReel, calcCoilRadius(ltrFrac), move, 1, simDt);
                    turnReel(cs.rtrCoil, er && er.rtrReel, rWind, move, 1, simDt);
                    cs.updateFlowArrows(simDt, move > 0 ? 1 : 0, 0.2, Math.max(-4.0, Math.min(tailX, 3.0)), 4.0);
                }
                if (mill) mill.rotateRolls(simDt, move, 1);
                if (drv) drv.rotateDrives(simDt, move, 1);
                if (er) {
                    er.leftBeltWrapper.setPose(0, 0, 0);
                    er.rightBeltWrapper.setPose(0, 0, 0);
                    er.leftSideUnits.setWiperGap(1 - span(k, 0, 0.3));
                    er.rightSideUnits.setWiperGap(1 - span(k, 0, 0.3));
                    er.rotateLineRolls(simDt, move, 1);
                    er.rightShear.setCut(bladeStroke(k, 0.65, 0.77));
                    er.rightShear.setCrop(-1, span(k, 0.71, 0.99));
                    er.porReel.setExpand(0);
                    er.rtrSleeveInserter.setLoaded(true);

                    // 左リールの空スリーブを装着装置で抜き取り、次のコイルで再使用する
                    er.ltrReel.setOutboardOpen(lerp(0, 1, span(u, 0.10, 0.20)) * (1 - lerp(0, 1, span(u, 0.74, 0.86))));
                    er.ltrSleeveInserter.setPose(
                        lerp(0, 1, span(u, 0.18, 0.30)) * (1 - lerp(0, 1, span(u, 0.60, 0.74))),
                        lerp(0, 1, span(u, 0.30, 0.42)) * (1 - lerp(0, 1, span(u, 0.46, 0.60)))
                    );
                    er.ltrReel.setExpand(1 - span(u, 0.42, 0.45));
                    er.ltrReel.setGripper(k < 0.3 ? 1 : 0);
                    er.ltrReel.setSleeve(u < 0.455);
                    er.ltrSleeveInserter.setLoaded(u >= 0.455);

                    // 台車進入(下降位置)→サドル上昇でコイルを支持→先端支持を開放→マンドレル縮小
                    // →押出しプレートと台車が同調して抜出し→計量スキッドへ搬送→下降着座
                    const lift = lerp(0, 1, span(u, 0.14, 0.24)) * (1 - lerp(0, 1, span(u, 0.88, 0.98)));
                    const strip = lerp(0, 1, span(u, 0.34, 0.52));
                    const face = 0.645;                                     // コイル半幅＋当て板厚
                    er.rtrReel.setOutboardOpen(lerp(0, 1, span(u, 0.24, 0.31)) * (1 - lerp(0, 1, span(u, 0.88, 1))));
                    er.rtrReel.setExpand(1 - span(u, 0.30, 0.34));
                    er.rtrReel.setGripper(u < 0.24 ? 1 : 0);
                    er.rtrReel.setSleeve(u < 0.34);
                    er.rtrReel.setStripper(strip * (1 - lerp(0, 1, span(u, 0.56, 0.80))));
                    const pushedZ = u < 0.52 ? Math.max(0, er.rtrReel.stripperFaceZ() + face) : 0;
                    const endZ = Math.max(0, -0.96 + 1.45 + 0.05 + face);   // 押出し完了時のコイル中心Z
                    let carZ;
                    if (u < 0.14) carZ = LAYOUT.SKID_Z * (1 - lerp(0, 1, span(u, 0, 0.14)));
                    else if (u < 0.52) carZ = pushedZ;
                    else carZ = lerp(endZ, LAYOUT.SKID_Z, span(u, 0.52, 0.86));
                    const pose = er.rightCoilCar.setPose(1 - carZ / LAYOUT.SKID_Z, lift);
                    const onMandrel = u < 0.34;
                    rtrFrac = onMandrel ? 0.95 + 0.05 * wound : 0;
                    if (cs) {
                        if (onMandrel) {
                            cs.exitTransferCoil.setRadius(0);
                        } else {
                            cs.exitTransferCoil.group.position.set(pose.x, pose.coilY, pose.z);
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

        /**
         * 組替台車の左右の受台は、組替のたびに「新ロール側」と「旧ロール側」の役割を交代する。
         * （終了後に台車やロールが瞬時に元へ戻らないようにするため）
         */
        function isMirrored() { return state.rollChangeCompletedCount % 2 === 1; }
        function setCarriage(rc, tableX, z, arm) { rc.setCarriagePose(isMirrored() ? -rc.SLOT - tableX : tableX, z, arm); }
        function showCarried(rc, fresh, used) {
            const m = isMirrored();
            rc.spareNewWrGroup.visible = m ? used : fresh;
            rc.carriedOldWrGroup.visible = m ? fresh : used;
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

            // 帯鋼は通板したまま張力をかけて止め、ワークロールだけを入れ替える
            if (cs) cs.updateFlowArrows(0, 0, 0, 0, 1);
            if (mill) mill.setCoolantSpraysVisible(false);

            const wrU = mill.rollAnimRefs.wrUpperGroup;
            const wrL = mill.rollAnimRefs.wrLowerGroup;

            if (p < 0.14) {
                mill.setRollGapOffset(lerp(0, 0.055, p / 0.14));
                mill.setDoorOpenRatio(0);
                setCarriage(rc, 0, rc.WAIT_Z, 0);
                showCarried(rc, true, false);
                wrU.position.z = 0;
                wrL.position.z = 0;
            } else if (p < 0.28) {
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio((p - 0.14) / 0.14);
                setCarriage(rc, 0, rc.WAIT_Z, 0);
            } else if (p < 0.44) {
                const localT = (p - 0.28) / 0.16;
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio(1);
                setCarriage(rc, 0, lerp(rc.WAIT_Z, rc.WORK_Z, span(localT, 0, 0.62)), lerp(0, rc.STROKE, span(localT, 0.64, 1)));
            } else if (p < 0.64) {
                const localT = (p - 0.44) / 0.20;
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio(1);
                // グリッパーが旧ロールのネックを把持し、台車の旧ロール受けまで引き出す
                const zPull = lerp(0, rc.STROKE, localT);
                wrU.position.z = zPull;
                wrL.position.z = zPull;
                setCarriage(rc, 0, rc.WORK_Z, rc.STROKE - zPull);
                showCarried(rc, true, false);
            } else if (p < 0.84) {
                const localT = (p - 0.64) / 0.20;
                mill.setRollGapOffset(0.055);
                mill.setDoorOpenRatio(1);
                if (localT < 0.35) {
                    setCarriage(rc, -lerp(0, rc.SLOT, localT / 0.35), rc.WORK_Z, 0);
                    showCarried(rc, true, true);
                    wrU.visible = false;
                    wrL.visible = false;
                } else {
                    const pushT = (localT - 0.35) / 0.65;
                    showCarried(rc, false, true);
                    wrU.visible = true;
                    wrL.visible = true;
                    const zPush = lerp(rc.STROKE, 0, pushT);
                    setCarriage(rc, -rc.SLOT, rc.WORK_Z, rc.STROKE - zPush);
                    wrU.position.z = zPush;
                    wrL.position.z = zPush;
                }
            } else {
                const localT = (p - 0.84) / 0.16;
                wrU.visible = true;
                wrL.visible = true;
                wrU.position.z = 0;
                wrL.position.z = 0;
                // 押引き装置を戻してから台車を後退させ、台車が離れた後に扉を閉める
                setCarriage(rc, -rc.SLOT, lerp(rc.WORK_Z, rc.WAIT_Z, span(localT, 0.22, 0.62)), lerp(rc.STROKE, 0, span(localT, 0, 0.22)));
                showCarried(rc, false, true);
                const doorCloseT = span(localT, 0.60, 1);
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
