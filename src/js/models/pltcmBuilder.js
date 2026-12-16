/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）3Dモデル統合ビルダー
 * ・入側/2F/地下ルーパー側 (pltcmEntryAndPicklingBuilder) と
 *   TCM 6Hi/計測/クーラント/カローゼル/検査/運転室/電気室側 (pltcmMillAndDeliveryBuilder) を統合する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmLine(scene, mats) {
        const root = new THREE.Group();
        root.name = 'PLTCM_Root';
        root.visible = false;
        scene.add(root);

        const ctx = {
            floor1Meshes: [],
            housingMeshes: [],
            elecWallMeshes: [],
            entryRolls: [],
            processRolls: [],
            tcmRolls: []
        };

        const ep = global.ZRM.buildPltcmEntryAndPickling(root, mats, ctx);
        const md = global.ZRM.buildPltcmMillAndDelivery(root, mats, ctx);

        let steamTime = 0;

        function clamp01(val) {
            const n = Number(val);
            return isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
        }

        // ------------------------------------------------------------
        // 透過切替制御 (ハウジング / 1F床 / 電気室壁)
        // ------------------------------------------------------------
        function setHousingTransparent(flag) {
            const on = Boolean(flag);
            ctx.housingMeshes.forEach(function (m) {
                if (!m.material) return;
                m.material.transparent = on;
                m.material.opacity = on ? 0.22 : 1.0;
                m.material.depthWrite = !on;
                m.material.needsUpdate = true;
            });
        }

        function setFloor1Transparent(flag) {
            const on = Boolean(flag);
            ctx.floor1Meshes.forEach(function (m) {
                if (!m.material) return;
                m.material.transparent = on;
                m.material.opacity = on ? 0.22 : 1.0;
                m.material.depthWrite = !on;
                m.material.needsUpdate = true;
            });
        }

        function setElecWallTransparent(flag) {
            const on = Boolean(flag);
            ctx.elecWallMeshes.forEach(function (m) {
                if (!m.material) return;
                m.material.transparent = on;
                m.material.opacity = on ? 0.16 : 1.0;
                m.material.depthWrite = !on;
                m.material.needsUpdate = true;
            });
        }

        // ------------------------------------------------------------
        // 機器アニメーション・ポーズ制御群
        // ------------------------------------------------------------
        function setEntryCranePose(xNorm, hoistNorm, hasCoil) {
            const xn = clamp01(xNorm);
            const hn = clamp01(hoistNorm);
            ep.entryBridge.position.x = -49.2 + xn * 3.0;
            ep.entryHoist.position.y = -4.2 + hn * 2.5;
            ep.entryCraneCoil.visible = Boolean(hasCoil);
        }

        // ウォーキングビーム矩形モーション (liftNorm=縦上昇, advNorm=横前進)
        function setEntryWbPose(liftNorm, advNorm) {
            ep.entryWbBeam.position.y = clamp01(liftNorm) * 0.36;
            ep.entryWbBeam.position.x = clamp01(advNorm) * 1.8;
        }

        function setBandCutterPose(actNorm) {
            const c = clamp01(actNorm);
            ep.cutterHead.position.y = 2.35 - c * 0.65;
            ep.cutterWheel.rotation.z += c * 0.25;
        }

        function setTransferPose(zNorm) {
            const c = clamp01(zNorm);
            ep.transferCar.position.z = 4.8 + (2.6 - 4.8) * c;
        }

        // 入側コイルカー2台（Z進退＋油圧シザー昇降高さ調整）
        function setEntryCarsPose(c1Norm, c1LiftNorm, c2Norm, c2LiftNorm) {
            const p1 = clamp01(c1Norm);
            const l1 = clamp01(c1LiftNorm);
            const p2 = clamp01(c2Norm);
            const l2 = clamp01(c2LiftNorm);

            ep.car1.group.position.z = 2.6 - p1 * 2.6;
            ep.car1.setLiftY(0.45 + l1 * 2.15); // 上段POR1 (Y=3.4) 相当まで昇降
            ep.car1Coil.group.position.set(-35.8, 1.25 + l1 * 2.15, 2.6 - p1 * 2.6);

            ep.car2.group.position.z = 2.6 - p2 * 2.6;
            ep.car2.setLiftY(0.45 + l2 * 0.25); // 下段POR2 (Y=1.25) 高さ調整待機
            ep.car2Coil.group.position.set(-32.2, 1.25 + l2 * 0.25, 2.6 - p2 * 2.6);
        }

        function setCarouselPose(angleNorm, beltWrapNorm, tipSupportNorm) {
            // ご指摘通り回転方向を反転（負の角度回転でベルトラッパ側→コイルカー側へ旋回）
            const a = clamp01(angleNorm);
            md.turretPivot.rotation.z = -a * Math.PI;
            const bw = clamp01(beltWrapNorm || 0);
            const ts = clamp01(tipSupportNorm === undefined ? 1 : tipSupportNorm);
            md.trBeltWrapper.position.x = -1.65 + bw * 0.32;
            md.trSnubber.rotation.z = -bw * 0.25;
            md.trTipSupport.position.z = 1.45 - ts * 0.40;
        }

        function setExitCarPose(xNorm, liftNorm) {
            const xn = clamp01(xNorm);
            const ln = clamp01(liftNorm);
            const curX = 46.62 + xn * (54.2 - 46.62);
            md.exitCar.group.position.x = curX;
            md.exitCar.setLiftY(0.42 + ln * 0.45);
            md.exitCarCoil.group.position.set(curX, 1.25 + ln * 0.45, 0);
        }

        function setInspectionPose(stripSpanNorm, porAngle) {
            const p = clamp01(stripSpanNorm);
            if (p <= 0.02) {
                md.stripInspect.visible = false;
            } else {
                md.stripInspect.visible = true;
                const span = p * 4.8;
                md.stripInspect.scale.x = span;
                md.stripInspect.position.x = 54.2 - span * 0.5;
            }
            md.inspDrum.rotation.z = isFinite(porAngle) ? porAngle : 0;
        }

        function setExitWbPose(liftNorm, advNorm) {
            md.exitWbBeam.position.y = clamp01(liftNorm) * 0.36;
            md.exitWbBeam.position.x = clamp01(advNorm) * 1.8;
        }

        function setExitCranePose(xNorm, hoistNorm, hasCoil) {
            const xn = clamp01(xNorm);
            const hn = clamp01(hoistNorm);
            md.exitBridge.position.x = 54.8 + xn * 3.5;
            md.exitHoist.position.y = -4.2 + hn * 2.5;
            md.exitCraneCoil.visible = Boolean(hasCoil);
        }

        // TCM 6Hi 内部機構制御（ベンダー / IMRシフト / WRシフト / 下側油圧圧下 / 上側ウェッジ・ロッカー）
        function setTcmActuators(opts) {
            const o = opts || {};
            const gap = (o.hydRollGap !== undefined ? o.hydRollGap : 0) * 0.14;
            const imrSh = (o.imrShift !== undefined ? o.imrShift : 0) * 0.22;
            const wrSh = (o.wrShift !== undefined ? o.wrShift : 0) * 0.16;
            const bend = (o.bender !== undefined ? o.bender : 0) * 0.06;
            const wedge = (o.passlineWedge !== undefined ? o.passlineWedge : 0.4) * 0.12;

            for (let i = 0; i < md.standList.length; i++) {
                const st = md.standList[i];
                st.buL.position.y = 1.65 - 0.80 - gap * 0.5;
                st.hydGroup.position.y = -gap * 0.5;
                st.imrU.position.z = imrSh;
                st.imrL.position.z = -imrSh;
                st.imrShiftRod.position.z = 1.25 + imrSh * 0.6;
                st.wrU.position.z = wrSh;
                st.wrL.position.z = -wrSh;
                st.wrShiftRod.position.z = 1.25 + wrSh * 0.6;
                st.wedgeBlock.position.x = wedge - 0.06;
                st.rockerPlate.rotation.z = bend * 0.35;
                st.benderBlocks.forEach(function (b) {
                    b.scale.y = 1.0 + bend * 2.5;
                });
            }
        }

        function setRollChangerPose(standNorm, extNorm) {
            const sn = clamp01(standNorm);
            const en = clamp01(extNorm);
            md.rcCar.position.x = 32.4 + sn * 8.0;
            md.pushPuller.position.z = -0.75 - en * 1.45;
        }

        // 溶接点前後の異板幅(Zスケール)・異板厚(Yスケール)反映
        function setStripGeometryByWeld(upstreamWidthScale, upstreamThickScale, downstreamWidthScale, downstreamThickScale) {
            const se = ep.stripsEntryAnd2F;
            const sm = md.stripsMillAndOut;
            // 上流（POR〜溶接機）
            se.stripLane1.scale.z = upstreamWidthScale;
            se.stripLane1.scale.y = upstreamThickScale;
            se.stripLane2.scale.z = upstreamWidthScale;
            se.stripLane2.scale.y = upstreamThickScale;
            // 溶接後〜2F〜TCM入側（下流側先行材または切替後）
            se.stripWeldOut.scale.z = downstreamWidthScale;
            se.stripWeldOut.scale.y = downstreamThickScale;
            se.strip2FPickle.scale.z = downstreamWidthScale;
            se.strip2FPickle.scale.y = downstreamThickScale;
            se.strip2FTrim.scale.z = downstreamWidthScale;
            ep.looperEntry.setWidthScale(downstreamWidthScale);
            ep.looperMid.setWidthScale(downstreamWidthScale);
            ep.looperPreTcm.setWidthScale(downstreamWidthScale);
            sm.stripTcmIn.scale.z = downstreamWidthScale;
            sm.stripTcmBody.scale.z = downstreamWidthScale;
            sm.stripTcmOut.scale.z = downstreamWidthScale;
        }

        function setStripVisibility(lane1, lane2, mainLine) {
            const se = ep.stripsEntryAnd2F;
            const sm = md.stripsMillAndOut;
            se.stripLane1.visible = Boolean(lane1);
            se.stripLane2.visible = Boolean(lane2);
            se.stripWeldOut.visible = Boolean(mainLine);
            se.strip2FPickle.visible = Boolean(mainLine);
            se.strip2FTrim.visible = Boolean(mainLine);
            sm.stripTcmIn.visible = Boolean(mainLine);
            sm.stripTcmBody.visible = Boolean(mainLine);
            sm.stripTcmOut.visible = Boolean(mainLine);
        }

        function updateCoolantAndFume(dt, active) {
            const on = Boolean(active);
            steamTime += dt;
            md.sprayConeMeshes.forEach(function (m) {
                m.visible = on;
            });
            ep.picklingSteam.update(steamTime, on);
            ep.picklingFumeFan.rotate(dt, on);
            md.tcmSteam.update(steamTime, on);
            md.tcmFumeFan.rotate(dt, on);
        }

        function rotateContinuousRolls(dt, entrySpeed, procSpeed) {
            if (entrySpeed > 0) {
                ctx.entryRolls.forEach(function (r) {
                    const a = (entrySpeed / r.radius) * dt;
                    r.mesh.rotation.z += r.inverted ? a : -a;
                });
            }
            if (procSpeed > 0) {
                ctx.processRolls.forEach(function (r) {
                    const a = (procSpeed / r.radius) * dt;
                    r.mesh.rotation.z += r.inverted ? a : -a;
                });
                ctx.tcmRolls.forEach(function (r) {
                    const standSpeed = procSpeed * (1 + r.stand * 0.55);
                    r.mesh.rotation.z += r.sign * (standSpeed / r.radius) * dt;
                });
            }
        }

        return {
            root: root,
            // 動的コイル・主要パーツ
            wbCarryCoil: ep.wbCarryCoil,
            transferCoil: ep.transferCoil,
            car1Coil: ep.car1Coil,
            car2Coil: ep.car2Coil,
            por1Coil: ep.por1Coil,
            por2Coil: ep.por2Coil,
            por1Ctrl: ep.por1Ctrl,
            por2Ctrl: ep.por2Ctrl,
            shear1: ep.shear1,
            shear2: ep.shear2,
            welderSpark: ep.welderSpark,
            looperEntry: ep.looperEntry,
            looperMid: ep.looperMid,
            looperPreTcm: ep.looperPreTcm,
            fsDrumU: md.fsDrumU,
            fsDrumL: md.fsDrumL,
            trACoil: md.trACoil,
            trBCoil: md.trBCoil,
            exitCarCoil: md.exitCarCoil,
            inspPorCoil: md.inspPorCoil,
            exitWbCoil: md.exitWbCoil,
            // 透過制御
            setHousingTransparent: setHousingTransparent,
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: setElecWallTransparent,
            // 制御API
            setEntryCranePose: setEntryCranePose,
            setEntryWbPose: setEntryWbPose,
            setBandCutterPose: setBandCutterPose,
            setTransferPose: setTransferPose,
            setEntryCarsPose: setEntryCarsPose,
            setCarouselPose: setCarouselPose,
            setExitCarPose: setExitCarPose,
            setInspectionPose: setInspectionPose,
            setExitWbPose: setExitWbPose,
            setExitCranePose: setExitCranePose,
            setTcmActuators: setTcmActuators,
            setRollChangerPose: setRollChangerPose,
            setStripGeometryByWeld: setStripGeometryByWeld,
            setStripVisibility: setStripVisibility,
            updateCoolantAndFume: updateCoolantAndFume,
            rotateContinuousRolls: rotateContinuousRolls
        };
    }

    global.ZRM.buildPltcmLine = buildPltcmLine;
})(window);
