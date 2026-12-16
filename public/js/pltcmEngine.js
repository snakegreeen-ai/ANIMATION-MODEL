/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）シミュレーションエンジン
 * ・WB縦横4相矩形モーション、バンドカッター、スキッド＆トランスファーカー、2台昇降コイルカー待機
 * ・POR先端回転位置決め → 口出しピラー進入 → ピンチロール送板 → ギロチンシャー切断
 * ・溶接機での異板幅/異板厚接合、地下4/2/4ストランドルーパー吐出維持、6Hi TCM(ベンダー/シフト/上下圧下/クーラント/蒸気排煙)
 * ・ロータリーシャー走間切断 → 反転カローゼル旋回 → 出側昇降カー抜取 → 検査POR板送り/巻戻し → 出側WB → 出側クレーン搬出
 * ・連続圧延リピートモード (continuousRepeat) 対応
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function smoothLerp(a, b, t) {
        const c = Math.max(0, Math.min(1, t));
        const s = c * c * (3 - 2 * c);
        return a + (b - a) * s;
    }

    // 4相矩形モーション (0..1 の cycle を受け取り {lift, adv} を返す: 上昇→前進→下降→後退)
    function evalWbRectMotion(cyc) {
        const p = ((cyc % 1) + 1) % 1;
        if (p < 0.25) {
            return { lift: p / 0.25, adv: 0 };
        } else if (p < 0.50) {
            return { lift: 1, adv: (p - 0.25) / 0.25 };
        } else if (p < 0.75) {
            return { lift: 1 - (p - 0.50) / 0.25, adv: 1 };
        }
        return { lift: 0, adv: 1 - (p - 0.75) / 0.25 };
    }

    function createPltcmEngine(model) {
        const buildSteps = global.ZRM.buildPltcmFlowSteps;
        const calcR = global.ZRM.calcCoilRadius;
        const computeShape = global.ZRM.computeShapeProfile;

        const state = {
            mode: 'rolling',
            isPlaying: true,
            continuousRepeat: true, // 連続圧延繰り返しモード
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
                hInMm: 3.60,
                hOutMm: 0.45,
                reductionPct: 87.5,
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
        function setContinuousRepeat(flag) {
            state.continuousRepeat = Boolean(flag);
            emitChange();
        }
        function setSpeedMultiplier(val) {
            if (typeof val !== 'number' || !isFinite(val) || val <= 0) return false;
            state.speedMultiplier = Math.max(0.25, Math.min(10.0, val));
            emitChange();
            return true;
        }
        function setPassCount() {
            return false; // PLTCMは6Hi 5スタンド固定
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
            state.isPlaying = false;
            state.stepIndex = 0;
            state.stepElapsed = 0;
            state.cycleCount = 0;
            state.manualOverrides = {};
            applyVisualState(0);
            emitChange();
        }

        function applyManualOverrides() {
            if (!model) return;
            const ov = state.manualOverrides;
            if (ov.entryCraneX !== undefined || ov.entryCraneHoist !== undefined) {
                model.setEntryCranePose(ov.entryCraneX || 0, ov.entryCraneHoist || 0, true);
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
            if (ov.welderActive !== undefined) model.welderSpark.visible = ov.welderActive >= 0.5;
            if (ov.looperEntryPos !== undefined) model.looperEntry.setPos(ov.looperEntryPos);
            if (ov.looperMidPos !== undefined) model.looperMid.setPos(ov.looperMidPos);
            if (ov.looperPreTcmPos !== undefined) model.looperPreTcm.setPos(ov.looperPreTcmPos);
            if (
                ov.tcmHydRollGap !== undefined || ov.tcmImrShift !== undefined ||
                ov.tcmWrShift !== undefined || ov.tcmBender !== undefined ||
                ov.tcmPasslineWedge !== undefined
            ) {
                model.setTcmActuators({
                    hydRollGap: ov.tcmHydRollGap,
                    imrShift: ov.tcmImrShift,
                    wrShift: ov.tcmWrShift,
                    bender: ov.tcmBender,
                    passlineWedge: ov.tcmPasslineWedge
                });
            }
            if (ov.rollChangerStand !== undefined || ov.pushPullerExt !== undefined) {
                model.setRollChangerPose(ov.rollChangerStand || 0, ov.pushPullerExt || 0);
            }
            if (ov.flyingShearCut !== undefined) {
                model.fsDrumU.rotation.z = ov.flyingShearCut * Math.PI * 2;
                model.fsDrumL.rotation.z = -ov.flyingShearCut * Math.PI * 2;
            }
            if (ov.carouselAngle !== undefined || ov.trBeltWrap !== undefined || ov.trTipSupport !== undefined) {
                model.setCarouselPose(ov.carouselAngle || 0, ov.trBeltWrap, ov.trTipSupport);
            }
            if (ov.exitCarPos !== undefined || ov.exitCarLift !== undefined) {
                model.setExitCarPose(ov.exitCarPos || 0, ov.exitCarLift || 0);
            }
            if (ov.exitWbLift !== undefined || ov.exitWbAdv !== undefined) {
                model.setExitWbPose(ov.exitWbLift || 0, ov.exitWbAdv || 0);
            }
            if (ov.exitCraneX !== undefined || ov.exitCraneHoist !== undefined) {
                model.setExitCranePose(ov.exitCraneX || 0, ov.exitCraneHoist || 0, true);
            }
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
            let coolantAndFumeActive = false;

            // 異板幅・異板厚の交代表現（偶数サイクル=広幅厚板→狭幅薄板、奇数サイクル=逆）
            const isEvenCycle = (state.cycleCount % 2) === 0;
            const prevW = isEvenCycle ? 1.12 : 0.80;
            const prevT = isEvenCycle ? 1.25 : 0.85;
            const nextW = isEvenCycle ? 0.80 : 1.12;
            const nextT = isEvenCycle ? 0.85 : 1.25;

            if (model) {
                model.welderSpark.visible = false;
                model.shear1.setCut(0);
                model.shear2.setCut(0);
                model.por1Ctrl.setPeeler(0);
                model.por1Ctrl.setPinch(0);
                model.por2Ctrl.setPeeler(0);
                model.por2Ctrl.setPinch(0);
                model.setBandCutterPose(0);
                model.wbCarryCoil.setRadius(0);
                model.transferCoil.setRadius(0);
                model.car1Coil.setRadius(0);
                model.car2Coil.setRadius(0);
                model.exitCarCoil.setRadius(0);
                model.inspPorCoil.setRadius(0);
                model.exitWbCoil.setRadius(0);
                model.setInspectionPose(0, 0);
                model.setRollChangerPose(0.25, 0);
                model.setExitCranePose(0, 1, false);
            }

            if (step.type === 'entry_wb_transfer_load1') {
                tel.directionText = '入側WB矩形搬送＆バンド切断 → トランスファー → 上段#1POR挿入(#2待機)';
                tel.lineSpeedMpm = 0;
                tel.rollingForceKn = 0;
                tel.coolantLpm = 0;
                tel.hInMm = isEvenCycle ? 3.60 : 2.40;
                tel.hOutMm = 0.45;
                if (model) {
                    model.setStripVisibility(false, false, false);
                    model.looperEntry.setPos(0.15);
                    model.looperMid.setPos(0.5);
                    model.looperPreTcm.setPos(0.5);
                    model.setCarouselPose(0, 0, 1);

                    // #2コイルカーは次コイルを乗せて下段POR2手前で高さ調整待機
                    model.car2Coil.setRadius(0.84);
                    model.setEntryCarsPose(0, 0, 0, 0.95);

                    if (t < 0.25) {
                        const p = t / 0.25;
                        model.setEntryCranePose(p, Math.sin(p * Math.PI), true);
                        model.setEntryWbPose(0, 0);
                        model.setTransferPose(0);
                    } else if (t < 0.55) {
                        // WB矩形4相ステップ + バンドカッター切断
                        const p = (t - 0.25) / 0.30;
                        const wb = evalWbRectMotion(p * 2.0);
                        model.setEntryCranePose(0, 1, false);
                        model.setEntryWbPose(wb.lift, wb.adv);
                        model.wbCarryCoil.group.position.set(smoothLerp(-46.5, -39.8, p), 1.15 + wb.lift * 0.36, 4.8);
                        model.wbCarryCoil.setRadius(0.84);
                        model.setBandCutterPose(p > 0.35 && p < 0.70 ? Math.sin(((p - 0.35) / 0.35) * Math.PI) : 0);
                    } else if (t < 0.75) {
                        // トランスファーカーでスキッドからコイルカーラインへ移載
                        const p = (t - 0.55) / 0.20;
                        model.setTransferPose(p);
                        model.transferCoil.group.position.set(-39.8, 1.15, smoothLerp(4.8, 2.6, p));
                        model.transferCoil.setRadius(0.84);
                    } else {
                        // #1コイルカーが油圧シザー昇降で上段#1POR (Y=3.4) へ挿入
                        const p = (t - 0.75) / 0.25;
                        const liftN = Math.min(1, p * 1.4);
                        const moveN = p < 0.75 ? p / 0.75 : 1 - (p - 0.75) / 0.25;
                        model.setEntryCarsPose(moveN, liftN, 0, 0.95);
                        if (p < 0.65) {
                            model.car1Coil.setRadius(0.84);
                        } else {
                            por1Frac = 1.0;
                        }
                    }
                }
            } else if (step.type === 'por_peeler_thread') {
                tel.directionText = '#1POR 先端回転調整 → ピラー口出し → ピンチ送板 → 地下4層貯蔵';
                tel.lineSpeedMpm = 220;
                tel.rollingForceKn = 4800;
                tel.coolantLpm = 1800;
                entrySpeed = 3.0;
                procSpeed = 2.2;
                coolantAndFumeActive = true;
                por1Frac = smoothLerp(1.0, 0.88, t);
                trAFrac = smoothLerp(0.05, 0.20, t);
                if (model) {
                    model.setEntryCarsPose(0, 0, 0, 0.95);
                    model.car2Coil.setRadius(0.84);
                    model.setStripVisibility(true, false, true);
                    model.setStripGeometryByWeld(prevW, prevT, prevW, prevT);
                    // ①先端回転位置決め(0..0.3) → ②口出しピラー(0.25..0.65) → ③ピンチロール挟み込み(0.55..1.0)
                    if (t < 0.30) {
                        model.por1Ctrl.drum.rotation.z = t * 4.5;
                    }
                    model.por1Ctrl.setPeeler(t > 0.20 && t < 0.70 ? Math.sin(((t - 0.20) / 0.50) * Math.PI) : 0);
                    model.por1Ctrl.setPinch(t > 0.50 ? Math.min(1, (t - 0.50) / 0.25) : 0);
                    model.shear1.setCut(t > 0.68 && t < 0.85 ? Math.sin(((t - 0.68) / 0.17) * Math.PI) : 0);
                    model.looperEntry.setPos(smoothLerp(0.15, 0.90, t));
                    model.looperMid.setPos(0.55);
                    model.looperPreTcm.setPos(0.55);
                    model.setTcmActuators({ hydRollGap: 0.4, imrShift: 0.3, wrShift: -0.2, bender: 0.35, passlineWedge: 0.5 });
                }
            } else if (step.type === 'steady_and_prep2') {
                tel.directionText = '2F酸洗＋6Hi TCM連続圧延（並行して下段#2コイルカー高さ調整・挿入）';
                tel.lineSpeedMpm = 860;
                tel.rollingForceKn = 13200;
                tel.coolantLpm = 4400;
                tel.hInMm = isEvenCycle ? 3.60 : 2.40;
                tel.hOutMm = 0.45;
                entrySpeed = 5.5;
                procSpeed = 8.2;
                coolantAndFumeActive = true;
                por1Frac = smoothLerp(0.88, 0.25, t);
                trAFrac = smoothLerp(0.20, 0.75, t);
                if (model) {
                    model.setStripVisibility(true, false, true);
                    model.setStripGeometryByWeld(prevW, prevT, prevW, prevT);
                    model.looperEntry.setPos(0.90);
                    model.looperMid.setPos(0.60);
                    model.looperPreTcm.setPos(0.60);
                    model.setTcmActuators({ hydRollGap: 0.55, imrShift: 0.45, wrShift: -0.25, bender: 0.5, passlineWedge: 0.55 });

                    if (t < 0.35) {
                        const p = t / 0.35;
                        const wb = evalWbRectMotion(p * 1.5);
                        model.setEntryWbPose(wb.lift, wb.adv);
                        model.wbCarryCoil.group.position.set(smoothLerp(-46.5, -39.8, p), 1.15 + wb.lift * 0.36, 4.8);
                        model.wbCarryCoil.setRadius(0.84);
                        model.setBandCutterPose(p > 0.4 && p < 0.7 ? 0.8 : 0);
                        model.setEntryCarsPose(0, 0, 0, 0.95);
                        model.car2Coil.setRadius(0.84);
                    } else if (t < 0.65) {
                        const p = (t - 0.35) / 0.30;
                        model.setTransferPose(p);
                        model.transferCoil.group.position.set(-39.8, 1.15, smoothLerp(4.8, 2.6, p));
                        model.transferCoil.setRadius(0.84);
                        model.setEntryCarsPose(0, 0, 0, 0.95);
                        model.car2Coil.setRadius(0.84);
                    } else {
                        // #2コイルカーが下段POR2へ挿入、直後に#1カーも高さを調整して次コイル待機
                        const p = (t - 0.65) / 0.35;
                        const move2 = p < 0.7 ? p / 0.7 : 1 - (p - 0.7) / 0.3;
                        model.setEntryCarsPose(0, 0.95, move2, 1.0);
                        model.car1Coil.setRadius(0.84);
                        if (p < 0.60) {
                            model.car2Coil.setRadius(0.84);
                        } else {
                            por2Frac = 1.0;
                        }
                    }
                }
            } else if (step.type === 'weld_with_looper') {
                tel.directionText = '入側停止・異幅厚溶接中（地下4層ルーパー吐出でTCM連続維持！）';
                tel.lineSpeedMpm = 850;
                tel.rollingForceKn = 12900;
                tel.coolantLpm = 4200;
                tel.hInMm = isEvenCycle ? 2.40 : 3.60;
                entrySpeed = 0; // 入側は溶接停止
                procSpeed = 8.2; // 2F・TCM連続稼働維持
                coolantAndFumeActive = true;
                por1Frac = 0.08;
                por2Frac = 1.0;
                trAFrac = smoothLerp(0.75, 0.92, t);
                if (model) {
                    model.setEntryCarsPose(0, 0.95, 0, 0);
                    model.car1Coil.setRadius(0.84);
                    model.setStripVisibility(true, true, true);
                    // 溶接点上流は後行材幅厚(nextW/nextT)、下流は先行材幅厚(prevW/prevT)の明確な段差！
                    model.setStripGeometryByWeld(nextW, nextT, prevW, prevT);
                    model.por2Ctrl.setPeeler(t < 0.25 ? Math.sin((t / 0.25) * Math.PI) : 0);
                    model.por2Ctrl.setPinch(t > 0.15 ? 0.9 : 0);
                    model.shear1.setCut(t < 0.22 ? Math.sin((t / 0.22) * Math.PI) : 0);
                    model.shear2.setCut(t < 0.22 ? Math.sin((t / 0.22) * Math.PI) : 0);
                    model.welderSpark.visible = (t > 0.28 && t < 0.85) && (Math.floor(t * 40) % 2 === 0);
                    model.looperEntry.setPos(smoothLerp(0.90, 0.12, t));
                    model.looperMid.setPos(0.55);
                    model.looperPreTcm.setPos(0.55);
                }
            } else if (step.type === 'looper_refill') {
                tel.directionText = '溶接完了 → #2POR高速追従・4層ルーパー再充填（異幅厚溶接点通過中）';
                tel.lineSpeedMpm = 920;
                tel.rollingForceKn = 13300;
                tel.coolantLpm = 4500;
                entrySpeed = 11.0;
                procSpeed = 8.2;
                coolantAndFumeActive = true;
                por2Frac = smoothLerp(1.0, 0.65, t);
                trAFrac = smoothLerp(0.92, 1.0, t);
                if (model) {
                    model.setEntryCarsPose(0, 0.95, 0, 0);
                    model.car1Coil.setRadius(0.84);
                    model.setStripVisibility(false, true, true);
                    // 溶接点がラインを通り過ぎ、下流側も後行材の幅・板厚へ切り替わる
                    model.setStripGeometryByWeld(nextW, nextT, t > 0.45 ? nextW : prevW, t > 0.45 ? nextT : prevT);
                    model.looperEntry.setPos(smoothLerp(0.12, 0.88, t));
                    model.looperMid.setPos(0.62);
                    model.looperPreTcm.setPos(0.62);
                }
            } else if (step.type === 'rotary_shear_carousel') {
                tel.directionText = 'ロータリーシャー走間切断 → カローゼル反転180°旋回 → 出側昇降カー抜取';
                tel.lineSpeedMpm = 900;
                tel.rollingForceKn = 13000;
                tel.coolantLpm = 4300;
                entrySpeed = 8.2;
                procSpeed = 8.2;
                coolantAndFumeActive = true;
                por2Frac = smoothLerp(0.65, 0.42, t);
                trAFrac = 1.0;
                trBFrac = t > 0.45 ? smoothLerp(0.05, 0.25, (t - 0.45) / 0.55) : 0;
                if (model) {
                    model.setStripVisibility(false, true, true);
                    model.setStripGeometryByWeld(nextW, nextT, nextW, nextT);
                    model.looperEntry.setPos(0.88);
                    model.fsDrumU.rotation.z = t * Math.PI * 4;
                    model.fsDrumL.rotation.z = -t * Math.PI * 4;
                    // カローゼル反転180°旋回（ベルトラッパ側→コイルカー側）＆出側カー高さ合わせ抜取
                    const carAng = t < 0.20 ? 0 : (t < 0.65 ? (t - 0.20) / 0.45 : 1);
                    const beltW = t > 0.60 ? Math.sin(((t - 0.60) / 0.40) * Math.PI) : 0;
                    model.setCarouselPose(carAng, beltW, t > 0.2 && t < 0.65 ? 0 : 1);
                    if (t > 0.65) {
                        const ep = (t - 0.65) / 0.35;
                        model.setExitCarPose(ep * 0.25, Math.sin(ep * Math.PI) * 0.8 + 0.2);
                        model.exitCarCoil.setRadius(0.84);
                    }
                }
            } else if (step.type === 'inspect_wb_exit_crane') {
                tel.directionText = '検査POR→検査台板送り点検・巻戻し → 出側WB矩形搬送 → 出側クレーン搬出';
                tel.lineSpeedMpm = 900;
                tel.rollingForceKn = 13000;
                tel.coolantLpm = 4300;
                entrySpeed = 8.2;
                procSpeed = 8.2;
                coolantAndFumeActive = true;
                por2Frac = smoothLerp(0.42, 0.18, t);
                trBFrac = smoothLerp(0.25, 0.60, t);
                if (model) {
                    model.setStripVisibility(false, true, true);
                    model.setStripGeometryByWeld(nextW, nextT, nextW, nextT);
                    model.setCarouselPose(1, 0, 1);

                    if (t < 0.22) {
                        // 出側コイルカーで検査用PORへ搬送・装着
                        const p = t / 0.22;
                        model.setExitCarPose(smoothLerp(0.25, 1.0, p), 0.75);
                        model.exitCarCoil.setRadius(0.84);
                    } else if (t < 0.55) {
                        // 検査用POR正転→検査台へ板送り点検→逆転巻戻し！
                        const p = (t - 0.22) / 0.33;
                        const span = p < 0.5 ? (p / 0.5) : (1 - (p - 0.5) / 0.5);
                        model.inspPorCoil.setRadius(0.84);
                        model.setInspectionPose(span, (p < 0.5 ? p : 1 - p) * Math.PI * 3);
                        model.setExitCarPose(1.0, 0.2);
                    } else if (t < 0.80) {
                        // 点検済コイルを出側WBへ載せ、矩形ステップ搬送
                        const p = (t - 0.55) / 0.25;
                        const wb = evalWbRectMotion(p * 2.0);
                        model.setExitWbPose(wb.lift, wb.adv);
                        model.exitWbCoil.group.position.set(smoothLerp(49.6, 54.8, p), 1.15 + wb.lift * 0.36, 3.6);
                        model.exitWbCoil.setRadius(0.84);
                    } else {
                        // 出側天井クレーンがWB終端からコイルを吊り上げて搬出
                        const p = (t - 0.80) / 0.20;
                        model.setExitCranePose(p * 0.85, p < 0.35 ? 1 - p / 0.35 : (p - 0.35) / 0.65, p >= 0.35);
                        if (p < 0.35) {
                            model.exitWbCoil.group.position.set(54.8, 1.15, 3.6);
                            model.exitWbCoil.setRadius(0.84);
                        }
                    }
                }
            }

            // コイル径反映・板形状更新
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
            tel.flatnessIUnit = procSpeed > 0 ? 2.8 : 0;
            tel.flatnessLabel = procSpeed > 0 ? '形状制御中 (+2.8 I)' : '待機';
            tel.shapeProfile = computeShape(tel.flatnessIUnit);

            if (model) {
                model.updateCoolantAndFume(simDt, coolantAndFumeActive);
                model.rotateContinuousRolls(simDt, entrySpeed, procSpeed);
                applyManualOverrides();
            }
        }

        function update(dt) {
            if (!isFinite(dt) || dt <= 0) return;
            const safeDt = Math.min(0.1, dt);
            if (!state.isPlaying) {
                if (model && Object.keys(state.manualOverrides).length === 0 && state.telemetry.coolantLpm > 0) {
                    model.updateCoolantAndFume(safeDt, true);
                }
                return;
            }

            const simDt = safeDt * state.speedMultiplier;
            state.stepElapsed += simDt;
            const curStep = state.steps[state.stepIndex];
            if (state.stepElapsed >= curStep.durationSec) {
                state.stepElapsed -= curStep.durationSec;
                if (state.stepIndex + 1 < state.steps.length) {
                    state.stepIndex += 1;
                } else {
                    state.cycleCount += 1;
                    if (state.continuousRepeat) {
                        // 連続圧延繰り返しモード：定常連続サイクル開始ステップ(Step 3 = index 2)へシームレスに循環！
                        state.stepIndex = 2;
                    } else {
                        state.stepElapsed = curStep.durationSec;
                        state.isPlaying = false;
                    }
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
