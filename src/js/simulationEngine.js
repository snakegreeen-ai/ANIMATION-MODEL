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
        // a から b へ張った板が、点 (x, y) の何 m 上を通るか（板に直角に測る）。板は傾いているので、高さだけでは決まらない
        const over = function (a, b, x, y) {
            const t = Z.circleTangent(a, b);
            const dx = t.q[0] - t.p[0];
            const dy = t.q[1] - t.p[1];
            return ((y - t.p[1]) * -dx + (x - t.p[0]) * dy) / Math.hypot(dx, dy);
        };
        const low = function (s) { return Z.stripRoll(BX + s * LAYOUT.BEND_PITCH, PASSLINE_Y - c, c, -1); };
        const lifts = function (a, b, s) { return over(a, b, BX + s * LAYOUT.BEND_PITCH, PASSLINE_Y - c) < c - 1e-5; };      // 下ロールに乗るか
        // コイルから上がってくる板は、先に下ロールで持ち上がる。上ロールに触れるかは、持ち上がった後の板で調べる
        const top = PASSLINE_Y - depth + c;
        const mid = over(lifts(coil, end, -1) ? low(-1) : coil, end, BX, top) > -c ? Z.stripRoll(BX, top, c, 1) : null;
        const items = [coil];
        if (lifts(coil, mid || end, -1)) items.push(low(-1));
        if (mid) {
            items.push(mid);
            if (lifts(mid, end, 1)) items.push(low(1));
        }
        items.push(end);
        return Z.solveStripPath(items);
    }

    /** 区間 [a, b] を 0..1 に正規化（範囲外は端で止める） */
    /** コイル搬入の時間割（工程の長さに対する割合）。STOP: 高さ用 PHOTO CELL で一時停止、SCAN: 上げて外径を測る、GO: 挿入 */
    const LOAD = Object.freeze({ STOP: 0.32, SCAN: Object.freeze([0.35, 0.44]), GO: Object.freeze([0.46, 0.61]) });
    global.ZRM.ZRM_LOAD = LOAD;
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

    const WINDING_METHODS = Object.freeze(['sleeve', 'gripper']);
    /** 左右リールの巻付け方式の既定値。右は製品を強く巻くためグリッパー、左はスリーブ */
    const DEFAULT_WINDING = Object.freeze({ ltr: 'sleeve', rtr: 'gripper' });

    function createSimulationEngine(models) {
        const buildSteps = global.ZRM.buildRollingFlowSteps;
        const RC_PHASES = global.ZRM.ROLL_CHANGE_PHASES;

        const state = {
            mode: 'rolling',
            isPlaying: true,
            speedMultiplier: 1.0,
            passCount: 5,
            winding: { ltr: DEFAULT_WINDING.ltr, rtr: DEFAULT_WINDING.rtr },
            interleave: true,       // 合紙装置を使うか
            steps: buildSteps(5, DEFAULT_WINDING),
            stepIndex: 0,
            stepElapsed: 0,
            rollChangeElapsed: 0,
            rollChangeDuration: 40.0,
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
                note: '',               // 今の動きの説明（ある時だけ、画面下の説明文の代わりに出す）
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
            const newSteps = buildSteps(count, state.winding);
            if (!newSteps) return false;
            state.passCount = count;
            state.telemetry.totalPasses = count;
            restart(newSteps);
            return true;
        }

        function restart(newSteps) {
            if (brk.isOn()) brk.clear();
            state.steps = newSteps;
            state.mode = 'rolling';
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
        }

        /**
         * リールの巻付け方式を選ぶ。side: 'ltr' | 'rtr'、method: 'sleeve' | 'gripper'
         * 途中で変えると帯鋼の状態と合わなくなるため、最初の工程からやり直す
         */
        function setReelWinding(side, method) {
            if ((side !== 'ltr' && side !== 'rtr') || WINDING_METHODS.indexOf(method) < 0) return false;
            if (state.winding[side] === method) return true;
            state.winding[side] = method;
            state.cycleCount = 0;
            resetRollChangeVisuals();
            restart(buildSteps(state.passCount, state.winding));
            return true;
        }

        /** 合紙装置を使うか選ぶ。紙の有無は板の動きに影響しないため、工程はそのまま続ける */
        function setInterleave(flag) {
            if (typeof flag !== 'boolean') return false;
            state.interleave = flag;
            applyVisualState(0);
            if (state.mode !== 'rolling') applyInterleave();
            emitChange();
            return true;
        }

        // 左右のリールの通板テーブル・スナバーロールを、今の工程でどれだけ出すか（applyReelGuides で実際の姿勢にする）
        const guide = { ltr: { table: 0, snub: 0, turned: null }, rtr: { table: 0, snub: 0, turned: null } };
        const reelFrac = { ltr: 0, rtr: 0 };    // 左右のリールに巻かれている板の量（合紙の計算に使う）
        /** 合紙装置と、ミル正面の信号灯を今の工程に合わせる */
        function applyInterleave() {
            const step = state.steps[state.stepIndex];
            if (!step || !models || !models.interleave) return;
            const Z = global.ZRM;
            const pose = state.interleave
                ? Z.zrmInterleavePose(step, Math.max(0, Math.min(1, state.stepElapsed / step.durationSec)), reelFrac, state.cycleCount, state.winding.rtr === 'sleeve')
                : Z.zrmInterleaveIdle();
            models.interleave.setPose(pose, { ltr: reelFrac.ltr > 0 ? calcCoilRadius(reelFrac.ltr) : 0, rtr: reelFrac.rtr > 0 ? calcCoilRadius(reelFrac.rtr) : 0 });
            // 紙を挟んで巻いたコイルは、運び出すまで端面が茶色がかる。母材を運び込む間のクレーンと台車は金属色のまま
            const tint = models.interleave.tintCoil;
            const cs = models.coilAndStrip;
            const lg = models.logistics;
            if (cs) [cs.ltrCoil, cs.rtrCoil, cs.exitTransferCoil, cs.leftTransferCoil, cs.smallTransferCoil].forEach(function (c) { tint(c.mesh, state.interleave); });
            if (lg) lg.cranes.concat(lg.carriers).forEach(function (c) { tint(c.coil.mesh, state.interleave && step.type !== 'loading' && step.type !== 'threading'); });
            const busy = ['ltr', 'rtr'].some(function (k) { return pose[k].web > 0 || pose[k].swap !== null; });
            if (busy && state.mode === 'rolling') state.telemetry.activeEquipment.push('zrm_interleave');
        }

        function jumpToStep(index) {
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= state.steps.length) {
                return false;
            }
            if (brk.isOn()) brk.clear();
            state.mode = 'rolling';
            state.stepIndex = index;
            state.stepElapsed = 0;
            state.manualOverrides = {};
            resetRollChangeVisuals();
            applyVisualState(0);
            emitChange();
            return true;
        }

        /** 今のパスで板が進む向き（板破断で使う） */
        function breakDir() { const s = state.steps[state.stepIndex]; return s && s.passInfo && s.passInfo.dir < 0 ? -1 : 1; }
        const brk = global.ZRM.createStripBreakControl({
            line: 'zrm', state: state,
            kit: function () { return models && models.stripBreak || null; },
            redraw: function (dt) { applyRollingVisuals(dt); },
            prepare: function (kit) {
                // 入側のデフロール → ロールの真下 → 出側のデフロール → 巻き取り側のコイル
                const d = breakDir();
                const r = calcCoilRadius(reelFrac[d < 0 ? 'ltr' : 'rtr']);
                const x = d < 0 ? LTR_X : RTR_X;
                const run = trRun(x, r);
                const c = [x, LAYOUT.TR_Y];
                kit.setPath([[-d * DEF_X, PASSLINE_Y]].concat(run.pts), d, { c: c, r: Math.hypot(run.end[0] - c[0], run.end[1] - c[1]), spin: d });
            },
            fullMpm: function () { const p = state.steps[state.stepIndex].passInfo; return p ? p.speedMpm : 0; },
            spin: function (ds) {
                const cs = models && models.coilAndStrip;
                const er = models && models.entryAndReels;
                const side = breakDir() < 0 ? 'ltr' : 'rtr';
                if (cs && ds > 0) turnReel(cs[side + 'Coil'], er && er[side + 'Reel'], calcCoilRadius(reelFrac[side]), ds, breakDir(), 1);
            },
            hide: function (flag) {
                const cs = models && models.coilAndStrip;
                if (!cs || !flag) return;
                cs.segDefLToMill.hide();
                cs.segMillToDefR.hide();
                (breakDir() < 0 ? cs.segLtrToDefL : cs.segDefRToRtr).hide();
                cs.updateFlowArrows(0, 0, 0, 0, 1);
            },
            setGap: function (k) { if (models && models.mill) models.mill.setRollGapOffset(0.055 * k); },
            setCoolant: function (flag) { if (models && models.mill) models.mill.setCoolantSpraysVisible(flag); },
            isReverse: function () { return breakDir() < 0; },
            done: function () {}
        });
        /** 板破断の模擬を始める。kind: 'high'=高速破断、'low'=低速破断。圧延していない工程からは、圧延している工程へ移ってから始める */
        function startStripBreak(kind) {
            if (state.mode !== 'rolling') return false;
            const d = brk.getInfo();
            if (!(state.steps[state.stepIndex].type === 'rolling')) {
                const i = state.steps.findIndex(function (s) { return s.type === d.step; });
                if (i < 0 || !jumpToStep(i)) return false;
                state.stepElapsed = state.steps[i].durationSec * d.at;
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
        const checkManual = global.ZRM.createManualCheck(global.ZRM.EQUIPMENT_LIST);
        function setManualOverride(key, value) {
            const num = checkManual(key, value);
            if (num === null) return false;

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
            if (brk.isOn()) brk.clear();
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

            if (brk.isOn()) {
                if (simDt > 0 && brk.step(simDt)) { applyVisualState(0); emitChange(); return; }
                if (simDt > 0) { applyManualOverrides(); applyReelGuides(); if (models && models.signal) models.signal.setLamp('red'); }
                return;
            }

            const step = state.steps[state.stepIndex];
            if (!step) return;

            state.stepElapsed += simDt;
            if (!state.isPlaying) { applyVisualState(0); return; }
            if (state.stepElapsed >= step.durationSec && global.ZRM.stepStop.check(state)) emitChange();      // 見学で説明中の工程は、終わりの姿勢で止める
            else if (state.stepElapsed >= step.durationSec) {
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
            } else if (brk.isOn()) {
                brk.draw(0);
                if (models && models.signal) models.signal.setLamp('red');
            } else {
                applyRollingVisuals(simDt);
            }
            applyManualOverrides();
            applyReelGuides();
        }

        /**
         * 左右のテンションリールの通板テーブルと、下側スナバーロール（V27）。
         * 各工程は guide へ「どれだけ出すか」だけを書き、ここで板の角度とコイルの太さに合わせる。
         * コイルカーがリールの下へ来る時と、ベルトラッパーが抱え込む時は、スナバーロールを必ず下げておく（連動）
         */
        function applyReelGuides() {
            const er = models && models.entryAndReels;
            if (!er || !er.ltrGuide) return;
            const ov = state.manualOverrides;
            [['ltr', 'left', -1], ['rtr', 'right', 1]].forEach(function (k) {
                const g = guide[k[0]];
                const sleeve = state.winding[k[0]] === 'sleeve';
                const reel = er[k[0] + 'Reel'];
                const frac = reelFrac[k[0]];
                const r = Math.max(frac > 0 ? calcCoilRadius(frac) : 0, reel.hasSleeve() ? LAYOUT.SLEEVE_R : INNER_R);
                const wrapper = er[k[1] + 'BeltWrapper'].engaged;
                const free = er[k[1] + 'CoilCar'].atReel < 0.3 && wrapper < 0.02;
                const snub = ov[k[0] + 'Snubber'] !== undefined ? ov[k[0] + 'Snubber'] : g.snub;
                er[k[0] + 'Guide'].setPose({
                    table: ov[k[0] + 'Table'] !== undefined ? ov[k[0] + 'Table'] : g.table,
                    turned: sleeve ? null : g.turned, coilR: r, snub: free ? snub : 0,
                    dropAt: !sleeve && frac > 0 ? function (a) { return global.ZRM.coilStepDrop(r, reel.drumGroup.rotation.z, a, k[2]); } : null
                });
            });
        }

        function applyManualOverrides() {
            const ov = state.manualOverrides;
            if (!models) return;
            const mill = models.mill;
            const er = models.entryAndReels;
            const rc = models.rollChanger;

            if (ov.zrmPaperSwap !== undefined && models.interleave) {
                const w = { remain: 0.15, web: 0, swap: Math.max(0, Math.min(1, ov.zrmPaperSwap)) };
                models.interleave.setPose({ ltr: w, rtr: w }, {});
            }
            if (ov.zrmPendantSwing !== undefined && models.pendants) models.pendants.setSwing(ov.zrmPendantSwing);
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
                if (ov.porPeelerPillar !== undefined || ov.porPeelerSwing !== undefined || ov.porPeelerSlide !== undefined) {
                    const S = global.ZRM.ZRM_TABLE_SLIDE;
                    er.setPorPeeler(ov.porPeelerPillar !== undefined ? ov.porPeelerPillar : 0, ov.porPeelerSwing !== undefined ? ov.porPeelerSwing : 0,
                        ov.porPeelerSlide !== undefined ? S.coil + (S.bender - S.coil) * Math.max(0, Math.min(1, ov.porPeelerSlide)) : undefined);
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
            [guide.ltr, guide.rtr].forEach(function (g) { g.table = 0; g.snub = 0; g.turned = null; });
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

        /** 帯鋼の尾端(tailX)より下流側だけを表示する */
        function drawFrom(seg, tailX, x1, y1, x2, y2, thick) {
            if (tailX >= x2 - 0.02) { seg.hide(); return; }
            const xs = Math.max(tailX, x1);
            seg.setBetween(xs, y1 + (y2 - y1) * (xs - x1) / (x2 - x1), x2, y2, thick, 0, 0);
        }

        /** 帯鋼の先端(headX)より上流側だけを表示する */
        function drawUpTo(seg, headX, x1, y1, x2, y2, thick) {
            if (headX <= x1 + 0.02) { seg.hide(); return; }
            const xe = Math.min(headX, x2);
            seg.setBetween(x1, y1, xe, y1 + (y2 - y1) * (xe - x1) / (x2 - x1), thick, 0, 0);
        }

        /**
         * デフロールの頂点から、下巻きのテンションリールへ入る帯鋼の経路。
         * pts: 点列（デフロール側から）、len: 長さ、s: リールへ届く位置（デフロールのXへ、そこからの長さを足した値。左は負）、end: コイルとの接点
         */
        function trRun(reelX, r) {
            const Z = global.ZRM;
            const sg = reelX < 0 ? -1 : 1;
            // スリーブ方式ではスリーブ外径、グリッパー方式ではマンドレル外径より内側には巻かれない
            const sleeve = state.winding[sg < 0 ? 'ltr' : 'rtr'] === 'sleeve';
            const base = Math.max(r - (sleeve ? 0 : stepDropOf(sg, r)), (sleeve ? LAYOUT.SLEEVE_R : INNER_R) + 0.006);
            const c = LAYOUT.DEFLECTOR_R + LAYOUT.STRIP_HT;
            const pts = Z.solveStripPath([Z.stripPoint(DEF_X, PASSLINE_Y), Z.stripRoll(DEF_X, PASSLINE_Y - c, c, -1), Z.stripRoll(Math.abs(reelX), LAYOUT.TR_Y, base, 1)])
                .map(function (p) { return [sg * p[0], p[1]]; });
            const len = Z.stripPathLength(pts);
            return { sg: sg, pts: pts, len: len, s: sg * (DEF_X + len), end: pts[pts.length - 1] };
        }

        /** グリッパーで巻いたコイルの段差で、板の触れる所がどれだけ低いか。速く回る間は、板を揺らさず外周に合わせる */
        function stepDropOf(sg, r) {
            const er = models && models.entryAndReels;
            const fast = span(state.telemetry.lineSpeedMpm || 0, 60, 200);
            if (!er || !(r > INNER_R) || fast >= 1) return 0;
            const Z = global.ZRM;
            const low = Z.ZRM_GRIP.lowAngle();
            return Z.coilStepDrop(r, er[sg < 0 ? 'ltrReel' : 'rtrReel'].drumGroup.rotation.z, sg < 0 ? Math.PI - low : low, sg) * (1 - fast);
        }

        /** デフロール〜リールの帯鋼のうち、位置 a〜b（trRun の s と同じ数え方）だけを表示する */
        function showRun(seg, run, a, b, thick) {
            if (run.sg > 0) seg.setRun(run, a - DEF_X, b - DEF_X, thick);
            else seg.setRun(run, -b - DEF_X, -a - DEF_X, thick);
        }

        /** グリッパーの溝を、板を差し込む位置（ドラムの上側）から、リールの表面が wound だけ巻き取った角度へ回す */
        function seatGripper(reel, reelX, simDt, wound) {
            const target = global.ZRM.zrmGripAngle(wound || 0, reelX);
            const z = reel.drumGroup.rotation;
            const turn = Math.PI * 2;
            const d = ((target - z.z) % turn + turn * 1.5) % turn - Math.PI;
            const lim = simDt > 0 ? 1.2 * simDt : Infinity;
            z.z += Math.max(-lim, Math.min(lim, d));
        }

        /** グリッパーへ差し込んだ帯鋼を描く。g: zrmGripPose の姿勢、turned: 把持してからリールが巻き取った長さ */
        function showGrip(seg, reelX, r, g, turned, thick) {
            const run = global.ZRM.zrmGripRun(trRun(reelX, r), { insert: g.insert, slack: g.slack, turned: turned });
            seg.setRun(run, -Infinity, Infinity, thick);
        }

        /** 先端がリールへ届くまでの経路。グリッパー方式ではドラムの上側の溝へ、スリーブ方式ではリールの下側へ向かう */
        function leadRun(reelX, r) {
            return state.winding[reelX < 0 ? 'ltr' : 'rtr'] === 'gripper' ? global.ZRM.zrmGripLead(reelX) : trRun(reelX, r || 0);
        }
        /** 帯鋼の先端が、リールへ届く位置。グリッパー方式では、溝の入口まで */
        function reachAt(reelX) { return leadRun(reelX, 0).s; }

        /** 巻き始めが次の層に隠れるまでは、溝の角度を、巻き取った長さにぴったり合わせる。合わせた時は true */
        function followGrip(reel, reelX, turned) {
            if (!reel || !(turned < global.ZRM.ZRM_GRIP.coverLength())) return false;
            seatGripper(reel, reelX, 0, turned);
            return true;
        }

        /** グリッパーで巻いたコイルの段差を、溝の向きに合わせる */
        function applyCoilStep(cs, er) {
            [['ltr', cs.ltrCoil, -1], ['rtr', cs.rtrCoil, 1]].forEach(function (k) {
                const grip = state.winding[k[0]] === 'gripper';
                const r = reelFrac[k[0]] > 0 ? calcCoilRadius(reelFrac[k[0]]) : 0;
                k[1].setStep(grip ? r : 0, k[2], grip && er ? er[k[0] + 'Reel'].drumGroup.rotation.z : undefined);
            });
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

        /** 帯鋼の送りに合わせて回るコイルとマンドレル。ペイオフリールは上巻き、テンションリールは下巻きで、回る向きが逆になる */
        function turnReel(coil, reel, r, speed, dir, simDt) {
            const under = !models || !models.coilAndStrip || coil !== models.coilAndStrip.porCoil;
            const dA = (under ? 1 : -1) * (speed * dir / r) * simDt;
            coil.rotate(dA);
            if (reel) { reel.drumGroup.rotation.z += dA; reel.outboard.syncSpin(); }
        }

        function applyRollingVisuals(simDt) {
            const step = state.steps[state.stepIndex];
            const t = Math.max(0, Math.min(1, state.stepElapsed / step.durationSec));
            const tel = state.telemetry;

            tel.stageLabel = step.label;
            tel.stepShortLabel = step.shortLabel;
            tel.progressPct = Math.round(t * 100);
            tel.activeEquipment = step.activeEquipment.slice();
            tel.note = '';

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
            finish.logistics(step, t);
            const slvL = state.winding.ltr === 'sleeve';
            const slvR = state.winding.rtr === 'sleeve';

            if (step.type === 'loading') {
                tel.currentPass = 0;
                tel.directionText = slvR ? '正面搬入＆RTRスリーブ装着' : '正面搬入中';
                tel.note = t >= LOAD.STOP && t < 0.60 ? 'コイルカー：' + (t < LOAD.SCAN[0] ? 'コイルを低く構え、高さ用PHOTO CELLの下で一時停止' : (t < LOAD.SCAN[1] ? 'コイルを上げ、頂点が光をさえぎった高さから外径を測る' :
                    (t < LOAD.GO[0] ? 'コイルの中心を、ドラムの中心の高さに合わせて停止' : '高さを保ったまま前進 → 幅用PHOTO CELLで幅を測りながら挿入'))) : t >= 0.60 && t < 0.92 ? 'ペイオフリール：' + (t < 0.72 ? '先端支持を閉じて、軸の先を支える' : (t < 0.79 ? '先端支持が閉じたので、ドラムを拡げてコイルを内側から押さえる' : 'リールがコイルの重さを受けたので、台車の受け台を下げて戻る')) : '';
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

                    // スリーブ方式のとき、RTRへ並行してスリーブ装着（先端支持を開いてから旋回→挿入→後退→旋回戻り）
                    er.rtrReel.setOutboardOpen(slvR ? lerp(0, 1, span(t, 0, 0.12)) * (1 - lerp(0, 1, span(t, 0.88, 1))) : 0);
                    er.rtrReel.setExpand(span(t, 0.53, 0.56));
                    er.rtrReel.setGripper(0);
                    if (!slvR) seatGripper(er.rtrReel, RTR_X, simDt);     // 溝を通板の位置へ
                    er.ltrReel.setExpand(0);
                    er.ltrReel.setGripper(0);
                    er.rtrReel.setSleeve(slvR && t >= 0.54);
                    er.ltrReel.setSleeve(false);
                    er.rtrSleeveInserter.setLoaded(!slvR || t < 0.54);
                    er.ltrSleeveInserter.setLoaded(true);
                    if (slvR) er.rtrSleeveInserter.setPose(
                        lerp(0, 1, span(t, 0.10, 0.28)) * (1 - lerp(0, 1, span(t, 0.72, 0.88))),
                        lerp(0, 1, span(t, 0.30, 0.52)) * (1 - lerp(0, 1, span(t, 0.56, 0.72)))
                    );

                    // POR装入：サドル上昇でコイルを受け取り→高さ用 PHOTO CELL で一時停止→上げて頂点で光をさえぎり、外径を測る→リール芯高さのまま挿入→先端支持を閉じる→ドラム拡→下降・後退
                    const lift = lerp(0, 1, span(t, 0.04, 0.16)) * (1 - lerp(0, 1, span(t, 0.80, 0.90)));
                    const stopAt = 1 - global.ZRM.ZRM_LAYOUT.REEL_PHOTO.height / global.ZRM.ZRM_LAYOUT.SKID_Z;
                    const travel = (stopAt * lerp(0, 1, span(t, 0.17, LOAD.STOP)) + (1 - stopAt) * lerp(0, 1, span(t, LOAD.GO[0], LOAD.GO[1]))) * (1 - lerp(0, 1, span(t, 0.90, 1)));
                    const seated = t >= 0.62;
                    er.porReel.setOutboardOpen(lerp(0, 1, span(t, 0, 0.14)) * (1 - lerp(0, 1, span(t, 0.62, 0.72))));
                    er.porReel.setExpand(span(t, 0.72, 0.79));
                    er.setPorSnubber(lerp(0, 1, span(t, 0.70, 0.80)), MAX_OUTER_R);
                    // スキッドを越える高さで運び出し、スキッドを離れたら測り始めの高さまで下げる。一時停止した所で、芯の高さまで上げる
                    const ZL = global.ZRM.ZRM_LAYOUT;
                    const down = lerp(0, 1, span(ZL.REEL_PHOTO.height + 1.55 - ZL.SKID_Z * (1 - travel), 0, 0.85));
                    const raise = lerp(lerp(0, 1, span(t, 0.04, 0.16)), global.ZRM.REEL_PHOTO_SCAN / (ZL.LIFT_Y - ZL.REEL_Y), down) * (1 - lerp(0, 1, span(t, LOAD.SCAN[0], LOAD.SCAN[1])));
                    const pose = er.entryCoilCar.setPose(travel, lift, undefined, undefined, raise);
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
                // 時間割は zrmThreading.js。q は巻付けの進み（0.77 で先端が右リールへ届く）
                const pose = global.ZRM.zrmThreadingPose(step, state.stepElapsed, {
                    start: global.ZRM.upperTangent(POR_X, REEL_Y, MAX_OUTER_R, PINCH_X, PASSLINE_Y)[0], reel: reachAt(RTR_X)
                });
                const q = pose.q;
                const feed = pose.speed;
                const bend = pose.bend;
                tel.note = pose.gripping ? '右リール：' + pose.grip.text : '';
                tel.directionText = pose.gripping ? pose.grip.text : pose.bending ? 'ベンディングロールで先端を曲げ直し中（巻きぐせ → 上向き）' :
                    (pose.gripped ? '通板中（ピンチロール → 開いたミル → RTR）' :
                        (pose.speed === 0 ? '口出しテーブルを上げ、刃先をコイルへ寄せて待機' : 'テーブルで先端を支えながら口出し中'));
                tel.lineSpeedMpm = Math.round(feed * 60);
                tel.hInMm = 3.00;
                tel.hOutMm = 3.00;
                tel.reductionPct = 0;
                tel.tensionInKn = 15;
                tel.tensionOutKn = 15;
                tel.rollingForceKn = 0;
                tel.hydraulicMpa = 16.0;
                tel.coolantLpm = 300;
                porFrac = 1.0 - pose.fed * 0.04;
                rtrFrac = Math.max(0, (q - 0.77) / 0.23) * 0.04;

                if (er) {
                    er.porReel.setExpand(1);
                    er.ltrReel.setExpand(0);
                    er.ltrReel.setGripper(0);
                    er.ltrReel.setSleeve(false);
                    er.ltrSleeveInserter.setLoaded(true);
                    er.rtrSleeveInserter.setLoaded(!slvR);
                    er.leftBeltWrapper.setPose(0, 0, 0);
                    er.setPorSnubber(q < 0.4 ? 1 : 1 - lerp(0, 1, span(q, 0.4, 0.75)), calcCoilRadius(porFrac));
                    // 口出しテーブル：先に構え、先端を支えながら前進し、ピンチロールがつかんだら下がる
                    er.setPorPeeler(pose.table.lift, pose.table.swing, pose.table.slide);
                    er.setPorBender(bend);

                    // 右の通板テーブル：先端が来る前に起こして伸ばし、リールに巻き付いたら下げる
                    guide.rtr.table = lerp(0, 1, span(q, 0.46, 0.62)) * (1 - lerp(0, 1, span(q, 0.88, 0.98)));
                    guide.rtr.turned = pose.grip ? pose.turned : (q < 0.77 ? 0 : null);
                    if (!slvR) guide.rtr.snub = lerp(0, 1, span(q, 0.86, 0.92));      // 板が緩まないよう、巻き始めを下から押さえる

                    // 右ベルトラッパー（スイング進入・上下アーム抱込・ベルト張力）
                    const bwEng = lerp(0, 1, span(q, 0.46, 0.62)) * (1 - lerp(0, 1, span(q, 0.90, 1)));
                    const bwArm = lerp(0, 1, span(q, 0.62, 0.74)) * (1 - lerp(0, 1, span(q, 0.84, 0.90)));
                    er.rtrReel.setSleeve(slvR);
                    if (slvR) {
                        er.rightBeltWrapper.setPose(bwEng, bwArm, bwArm, Math.max(LAYOUT.SLEEVE_R + (q > 0.76 ? 0.014 : 0), calcCoilRadius(rtrFrac)));
                        er.rightBeltWrapper.advance(q > 0.76 ? 0.50 * simDt : 0);
                        er.rtrReel.setGripper(0);
                    } else {
                        // グリッパー方式：溝を先端の来る位置へ合わせて待ち、差し込まれた先端を把持してから回る
                        er.rightBeltWrapper.setPose(0, 0, 0);
                        er.rtrReel.setGripper(pose.grip ? pose.grip.clamp : 0);
                        if (!pose.grip) seatGripper(er.rtrReel, RTR_X, simDt);
                        else followGrip(er.rtrReel, RTR_X, pose.turned);
                    }
                    er.rtrReel.setExpand(1);
                    er.rotateLineRolls(simDt, feed, 1);     // 板の進む速さと同じ周速
                }
                if (mill) {
                    mill.setRollGapOffset(0.055 * pose.millOpen);       // 先端が通る間はロールを開けておく
                    mill.rotateRolls(simDt, feed, 1);
                }
                if (drv) drv.rotateDrives(simDt, feed, 1);

                if (cs) {
                    const Z = global.ZRM;
                    const vThick = thicknessToVisual(3.0);
                    const rPor = calcCoilRadius(porFrac);
                    const rRtr = calcCoilRadius(rtrFrac);
                    const run = trRun(RTR_X, rRtr);
                    const landed = q >= 0.77;
                    cs.hideAllStrips();
                    const list = porPath(rPor, bendOf(bend));
                    if (landed) {
                        // 先端がリールへ届いた後は、圧延中と同じ区間に分けて描く
                        cs.segPorToPinch.setPath(list, -Infinity, Infinity, vThick);
                        cs.segPinchToDefL.setBetween(PINCH_X, PASSLINE_Y, -DEF_X, PASSLINE_Y, vThick, 0, 0);
                        cs.segDefLToMill.setBetween(-DEF_X, PASSLINE_Y, 0, PASSLINE_Y, vThick, 0, 0);
                        cs.segMillToDefR.setBetween(0, PASSLINE_Y, DEF_X, PASSLINE_Y, vThick, 0, 0);
                        showRun(cs.segDefRToRtr, run, -Infinity, Infinity, vThick);
                        if (pose.grip) showGrip(cs.segDefRToRtr, RTR_X, rRtr, pose.grip, pose.turned, vThick);
                    } else {
                        // 届くまでは1枚の点列で描き、先端の曲がりを付ける
                        const flatEnd = Math.min(pose.headX, DEF_X);
                        let pts = flatEnd <= PINCH_X ? Z.clipPathX(list, -Infinity, flatEnd) : list.concat([[flatEnd, PASSLINE_Y]]);
                        const past = pose.headX - DEF_X;
                        const tail = past > 0.02 ? Z.cutStripPath(leadRun(RTR_X, rRtr).pts, 0, past) : null;
                        if (tail) pts = pts.concat(tail.slice(1));
                        pts = Z.shapeStripHead(pts, Object.assign({
                            nips: [PINCH_X, 0.18 - DEF_X, 0, DEF_X - 0.18].concat([-1, 0, 1].map(function (s) { return [LAYOUT.BEND_X + s * LAYOUT.BEND_PITCH, span(bend, 0.05, 0.40)]; }))     // 曲げロールが下りてくると、板の持ち上がりを押さえる
                        }, pose.head));
                        cs.segPorToPinch.setPoints(pts, vThick);
                    }
                    turnReel(cs.porCoil, er && er.porReel, rPor, feed, 1, simDt);
                    if (landed && !(pose.grip && pose.turned < Z.ZRM_GRIP.coverLength())) turnReel(cs.rtrCoil, er && er.rtrReel, rRtr, feed, 1, simDt);

                    cs.updateFlowArrows(simDt, feed > 0 ? 1 : 0, 0.25, PINCH_X + 0.2, Math.max(PINCH_X + 1.5, Math.min(pose.headX, 4.0)));
                }
            } else if (step.type === 'tail_transfer') {
                // 前半 k: ペイオフリールから尾端が抜け、左シャーで止まる
                // 後半 u: 尾端の不良部を切り落とし、左リールへスリーブを装着して、逆送りした帯端をベルトラッパーで巻き付ける
                const pass1 = state.steps.find(function (s) { return s.id === 'pass_1'; }).passInfo;
                const time = global.ZRM.zrmGripTime(step, state.stepElapsed);           // グリッパーの作業中は、時間割を止める
                const grip = time.grip === null ? null : global.ZRM.zrmGripPose(time.grip);
                const k = Math.min(1, time.sec / step.tailOutSec);
                const u = Math.max(0, (time.sec - step.tailOutSec) / (time.dur - step.tailOutSec));
                const out = k < 1;
                const move = out ? 2.4 * span(k, 0, 0.15) * (1 - span(k, 0.85, 1)) : (time.busy ? grip.feed : (u > 0.36 ? 0.6 : 0));
                const turned = grip ? grip.wound + (time.busy ? 0 : move * Math.max(0, time.sec - step.gripAt)) : 0;      // 差し込んでから、左リールが巻き取った長さ
                const dir = out ? 1 : -1;
                tel.currentPass = 1;
                tel.directionText = out ? '1パス目の尾端がペイオフリールから抜けて停止' : (u < 0.13 ? '左シャーで尾端の不良部を切断中' : (slvL ? 'LTRスリーブ＆尻端巻付中' : (time.busy ? grip.text : 'LTRグリッパーで尻端を把持・巻付中')));
                tel.note = time.busy ? '左リール：' + grip.text : '';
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
                    er.ltrReel.setOutboardOpen(slvL ? lerp(0, 1, span(u, 0, 0.08)) * (1 - lerp(0, 1, span(u, 0.46, 0.54))) : 0);
                    if (slvL) er.ltrSleeveInserter.setPose(
                        lerp(0, 1, span(u, 0.06, 0.16)) * (1 - lerp(0, 1, span(u, 0.38, 0.48))),
                        lerp(0, 1, span(u, 0.16, 0.26)) * (1 - lerp(0, 1, span(u, 0.28, 0.38)))
                    );
                    const bwL = lerp(0, 1, span(u, 0.44, 0.56)) * (1 - lerp(0, 1, span(u, 0.90, 1)));
                    const bwLArm = lerp(0, 1, span(u, 0.56, 0.66)) * (1 - lerp(0, 1, span(u, 0.84, 0.90)));
                    if (!slvL) er.leftBeltWrapper.setPose(0, 0, 0);
                    else er.leftBeltWrapper.setPose(bwL, bwLArm, bwLArm, Math.max(LAYOUT.SLEEVE_R + (u > 0.58 ? 0.014 : 0), calcCoilRadius(ltrFrac)));
                    er.ltrReel.setSleeve(slvL && u >= 0.27);
                    er.ltrSleeveInserter.setLoaded(!slvL || u < 0.27);
                    er.rtrSleeveInserter.setLoaded(!slvR);
                    er.leftBeltWrapper.advance(slvL && u > 0.64 ? 0.6 * simDt : 0);
                    er.ltrReel.setGripper(grip ? grip.clamp : 0);
                    guide.ltr.table = lerp(0, 1, span(u, 0.28, 0.40)) * (1 - lerp(0, 1, span(u, 0.84, 0.92)));
                    guide.ltr.turned = grip ? turned : (u < 0.62 ? 0 : null);
                    if (!slvL) guide.ltr.snub = lerp(0, 1, span(u, 0.80, 0.86));
                    er.ltrReel.setExpand(span(u, 0.27, 0.34));
                    if (!slvL && !out && !grip) seatGripper(er.ltrReel, LTR_X, simDt);
                    else if (grip) followGrip(er.ltrReel, LTR_X, turned);
                    er.rtrReel.setSleeve(slvR);
                    er.rtrReel.setExpand(1);
                    er.rtrReel.setGripper(slvR ? 0 : 1);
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
                    const pOut = global.ZRM.upperTangent(POR_X, REEL_Y, rPor, PINCH_X, PASSLINE_Y);
                    const runL = grip ? trRun(LTR_X, rLtr) : leadRun(LTR_X, rLtr);
                    // 尾端：シャーで停止 → 切断後は切り口から左リールへ逆送り
                    const reach = span(u, 0.36, 0.62);
                    const tailX = u <= 0.07 ? lerp(pOut[0], -SHEAR_X - CROP, span(k, 0.45, 1)) : -SHEAR_X + (runL.s + SHEAR_X) * reach;
                    if (out) cs.segPorToPinch.setPath(porPath(rPor, bendOf(0)), tailX, Infinity, vThick);
                    else cs.segPorToPinch.hide();
                    if (out) {
                        drawFrom(cs.segPinchToDefL, tailX, PINCH_X, PASSLINE_Y, -DEF_X, PASSLINE_Y, vThick);
                        cs.segLtrToDefL.hide();
                    } else {
                        cs.segPinchToDefL.hide();
                        showRun(cs.segLtrToDefL, runL, tailX, Infinity, vThick);
                        if (grip) showGrip(cs.segLtrToDefL, LTR_X, rLtr, grip, turned, vThick);
                    }
                    drawFrom(cs.segDefLToMill, tailX, -DEF_X, PASSLINE_Y, 0, PASSLINE_Y, vThick);
                    cs.segMillToDefR.setBetween(0, PASSLINE_Y, DEF_X, PASSLINE_Y, vThick, 0, 0);
                    showRun(cs.segDefRToRtr, trRun(RTR_X, rRtr), -Infinity, Infinity, vThick);
                    if (porFrac > 0) turnReel(cs.porCoil, er && er.porReel, rPor, move, dir, simDt);
                    turnReel(cs.rtrCoil, er && er.rtrReel, rRtr, move, dir, simDt);
                    if (ltrFrac > 0 && !(grip && turned < global.ZRM.ZRM_GRIP.coverLength())) turnReel(cs.ltrCoil, er && er.ltrReel, rLtr, move, dir, simDt);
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
                    // 途中のパスは次パスの開始量に合わせる。最終パスは左リールに小コイルを残して止める
                    const isLast = p.pass === state.passCount;
                    const remain = global.ZRM.ZRM_FINISH_VOLUME.REMAIN;
                    ltrFrac = lerp(0.94, isLast ? remain : 0.06, t);
                    rtrFrac = lerp(0.06, isLast ? 1 - remain : 0.93, t);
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
                    // 張力がかかり始めたら、巻き始めを押さえていたスナバーロールを離す
                    if (p.pass === 1 && !slvR) guide.rtr.snub = 1 - lerp(0, 1, span(t, 0, 0.05));
                    if (p.pass === 2 && !slvL) guide.ltr.snub = 1 - lerp(0, 1, span(t, 0, 0.05));
                    const wiper = p.pass <= 2 ? span(t, 0, 0.06) : 1;   // 通板・巻付けの直後だけ閉じ動作を見せる
                    er.leftSideUnits.setWiperGap(wiper);
                    er.rightSideUnits.setWiperGap(wiper);
                    er.rtrReel.setSleeve(slvR);
                    er.rtrReel.setExpand(1);
                    er.rtrReel.setGripper(slvR ? 0 : 1);
                    er.porReel.setExpand(1);
                    er.ltrReel.setSleeve(slvL && p.pass > 1);
                    er.ltrReel.setExpand(p.pass > 1 ? 1 : 0);
                    er.ltrReel.setGripper(!slvL && p.pass > 1 ? 1 : 0);
                    // 使ったスリーブの次の1本を補充（右は次コイル用、左はリワインド用）
                    er.rtrSleeveInserter.setLoaded(!slvR || p.pass > 2 || (p.pass === 2 && t > 0.5));
                    er.ltrSleeveInserter.setLoaded(!slvL || p.pass < 2 || p.pass > 3 || (p.pass === 3 && t > 0.5));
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
                        showRun(cs.segLtrToDefL, trRun(LTR_X, rLtr), -Infinity, Infinity, thickLeft);
                    }
                    cs.segDefLToMill.setBetween(-DEF_X, PASSLINE_Y, 0, PASSLINE_Y, thickLeft, flatEntry, ph);
                    cs.segMillToDefR.setBetween(0, PASSLINE_Y, DEF_X, PASSLINE_Y, thickRight, flatExit, ph);
                    showRun(cs.segDefRToRtr, trRun(RTR_X, rRtr), -Infinity, Infinity, thickRight);

                    cs.updateFlowArrows(simDt, p.dir, liveSpeed / 600, p.from === 'por' ? PINCH_X + 0.2 : -4.0, 4.0);

                    if (porFrac > 0) turnReel(cs.porCoil, er && er.porReel, rPor, visualSpeed, p.dir, simDt);
                    if (ltrFrac > 0) turnReel(cs.ltrCoil, er && er.ltrReel, rLtr, visualSpeed, p.dir, simDt);
                    if (rtrFrac > 0) turnReel(cs.rtrCoil, er && er.rtrReel, rRtr, visualSpeed, p.dir, simDt);
                }
            } else if (finish.handles(step.type)) {
                const f = finish.apply(step, t, simDt);
                porFrac = f.por;
                ltrFrac = f.ltr;
                rtrFrac = f.rtr;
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

            reelFrac.ltr = ltrFrac;
            reelFrac.rtr = rtrFrac;
            if (cs) {
                applyCoilStep(cs, er);
                cs.porCoil.setRadius(rPorFinal);
                cs.ltrCoil.setRadius(rLtrFinal);
                cs.rtrCoil.setRadius(rRtrFinal);
            }
            applyInterleave();
            if (models && models.signal) {
                models.signal.setLamp(tel.lineSpeedMpm >= 100 ? 'green' : 'amber');
            }
            if (models && models.pendants) models.pendants.setSwing(0);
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
            if (models.signal) models.signal.setLamp('red');
            // 扉を開ける前に操作盤を振り分け、扉が閉まってから戻す
            if (models.pendants) models.pendants.setSwing(p > 0.975 ? lerp(1, 0, span(p, 0.975, 1)) : lerp(0, 1, span(p, 0.02, 0.12)));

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
                const doorCloseT = span(localT, 0.60, 0.84);
                mill.setDoorOpenRatio(1 - doorCloseT);
                mill.setRollGapOffset(lerp(0.055, 0, doorCloseT));
            }
        }

        const finish = global.ZRM.createZrmFinishSequence({
            state: state, models: models, guide: guide, lerp: lerp, span: span, calcR: calcCoilRadius, trRun: trRun, showRun: showRun, thick: thicknessToVisual,
            drawFrom: drawFrom, drawUpTo: drawUpTo, showGrip: showGrip, reachAt: reachAt, leadRun: leadRun, followGrip: followGrip, turnReel: turnReel, seatGripper: seatGripper, bladeStroke: bladeStroke
        });
        applyVisualState(0);

        return {
            state: state,
            update: update,
            setPlaying: setPlaying,
            togglePlay: togglePlay,
            setSpeedMultiplier: setSpeedMultiplier,
            setPassCount: setPassCount,
            setReelWinding: setReelWinding,
            setInterleave: setInterleave,
            jumpToStep: jumpToStep,
            startRollChange: startRollChange,
            startStripBreak: startStripBreak,
            stripBreak: brk,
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
