/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）3Dモデル統合ビルダー
 * ・溶接前後ループ・全ライン/全ルーパー連続帯鋼・F1〜F5縦シャッター＆長ストローク組替台車5基・対面検査/直交出側WB制御を統合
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

        function safeNum(val, fallback) {
            const n = Number(val);
            return isFinite(n) ? n : fallback;
        }

        // 透過制御
        function setHousingTransparent(flag) {
            const on = Boolean(flag);
            ctx.housingMeshes.forEach(function (m) {
                if (!m.material) return;
                m.material.transparent = on;
                m.material.opacity = on ? 0.20 : 1.0;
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

        // 入側・搬送制御
        function setEntryCranePose(xNorm, hoistNorm, hasCoil) {
            const xn = clamp01(xNorm);
            const hn = clamp01(hoistNorm);
            ep.entryBridge.position.x = -54.0 + xn * 3.0;
            ep.entryHoist.position.y = -4.2 + hn * 2.5;
            ep.entryCraneCoil.visible = Boolean(hasCoil);
        }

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

        function setEntryCarsPose(c1Norm, c1LiftNorm, c2Norm, c2LiftNorm) {
            const p1 = clamp01(c1Norm);
            const l1 = clamp01(c1LiftNorm);
            const p2 = clamp01(c2Norm);
            const l2 = clamp01(c2LiftNorm);

            ep.car1.group.position.z = 2.6 - p1 * 2.6;
            ep.car1.setLiftY(0.45 + l1 * 2.15);
            ep.car1Coil.group.position.set(-41.5, 1.25 + l1 * 2.15, 2.6 - p1 * 2.6);

            ep.car2.group.position.z = 2.6 - p2 * 2.6;
            ep.car2.setLiftY(0.45 + l2 * 0.25);
            ep.car2Coil.group.position.set(-37.2, 1.25 + l2 * 0.25, 2.6 - p2 * 2.6);
        }

        // 溶接前後入出ループ形成制御
        function setWeldLoops(inDepth, outDepth, wUp, tUp, wDown, tDown) {
            ep.weldLoopInStrip.setDepth(clamp01(inDepth), safeNum(wUp, 1), safeNum(tUp, 1));
            ep.weldLoopOutStrip.setDepth(clamp01(outDepth), safeNum(wDown, 1), safeNum(tDown, 1));
        }

        // カローゼル反転＆出側WS方向(Z=0→3.6右流WB／7.8WS検査POR)・右流出側WB・出側クレーン
        function setCarouselPose(angleNorm, beltWrapNorm, tipSupportNorm) {
            const a = clamp01(angleNorm);
            md.turretPivot.rotation.z = -a * Math.PI; // 反転回転
            const bw = clamp01(beltWrapNorm || 0);
            const ts = clamp01(tipSupportNorm === undefined ? 1 : tipSupportNorm);
            md.trBeltWrapper.position.x = -2.95 + bw * 0.80; // 待機(-2.95)でrMax=0.84非干渉、巻付時(-2.15)で空ドラム抱込
            md.trSnubber.rotation.z = -bw * 0.18;
            md.trTipSupport.position.z = 1.25 - ts * 0.36;
        }

        function setExitCarPose(xNorm, zNorm, liftNorm) {
            const zn = clamp01(zNorm);
            const ln = clamp01(liftNorm);
            const curX = 49.88;
            const curZ = zn * 7.8; // Z=0(TR払出) → Z=3.6(右流WB乗継) → Z=7.8(WS前面検査POR)
            md.exitCar.group.position.set(curX, 0.08, curZ);
            md.exitCar.setLiftY(0.42 + ln * 0.45);
            md.exitCarCoil.group.position.set(curX, 1.25 + ln * 0.45, curZ);
        }

        function setInspectionPose(stripSpanNorm, porAngle) {
            const p = clamp01(stripSpanNorm);
            if (p <= 0.02) {
                md.stripInspect.visible = false;
            } else {
                md.stripInspect.visible = true;
                const span = p * 5.2;
                md.stripInspect.scale.x = span;
                md.stripInspect.position.x = 49.88 + span * 0.5;
            }
            md.inspDrum.rotation.z = safeNum(porAngle, 0);
        }

        function setExitWbPose(liftNorm, advNorm) {
            md.exitWbBeam.position.y = clamp01(liftNorm) * 0.36;
            md.exitWbBeam.position.x = clamp01(advNorm) * 2.2; // 右側(+X下流方向)へ流れるWB矩形運動
        }

        function setExitCranePose(xNorm, hoistNorm, hasCoil) {
            const xn = clamp01(xNorm);
            const hn = clamp01(hoistNorm);
            md.exitBridge.position.x = 57.6 + xn * 3.5;
            md.exitHoist.position.y = -4.2 + hn * 2.5;
            md.exitCraneCoil.visible = Boolean(hasCoil);
        }

        // TCM 6Hi 内部機構＆縦型シャッター開閉制御
        function setTcmShutters(openNorm) {
            const op = clamp01(openNorm);
            for (let i = 0; i < md.standList.length; i++) {
                // ロールアップ蛇腹シャッター：閉(Y=1.78, scale=1) → 全開(上方収納)
                const door = md.standList[i].shutterDoor;
                door.position.y = 1.78 + op * 1.95;
                door.scale.y = 1.0 - op * 0.72;
            }
        }

        function setTcmActuators(opts) {
            const o = opts || {};
            const gap = safeNum(o.hydRollGap, 0) * 0.14;
            const imrSh = safeNum(o.imrShift, 0) * 0.22;
            const wrSh = safeNum(o.wrShift, 0) * 0.16;
            const bend = safeNum(o.bender, 0) * 0.06;
            const wedge = safeNum(o.passlineWedge, 0.4) * 0.12;
            if (o.shutterOpen !== undefined) setTcmShutters(o.shutterOpen);

            for (let i = 0; i < md.standList.length; i++) {
                const st = md.standList[i];
                st.buL.position.y = 1.65 - 0.80 - gap * 0.5;
                st.hydGroup.position.y = -gap * 0.5;
                st.imrU.position.z = imrSh;
                st.imrL.position.z = -imrSh;
                st.imrShiftRod.position.z = 1.32 + imrSh * 0.6;
                st.wrU.position.z = wrSh;
                st.wrL.position.z = -wrSh;
                st.wrShiftRod.position.z = 1.32 + wrSh * 0.6;
                st.wedgeBlock.position.x = wedge - 0.06;
                st.rockerPlate.rotation.z = bend * 0.35;
                st.benderBlocks.forEach(function (b) {
                    b.scale.y = Math.max(0.4, 1.0 + bend * 2.5);
                });
            }
        }

        // 全5STD 長ストロークロール組替台車 (Z=9.4待機 → Z=3.2ミル前面接近)＋プッシュプラー押出/引抜
        function setRollChangerPose(strokeNorm, extNorm) {
            const sn = clamp01(strokeNorm);
            const en = clamp01(extNorm);
            for (let i = 0; i < md.rollChangerUnits.length; i++) {
                const u = md.rollChangerUnits[i];
                u.carGrp.position.z = 9.4 - sn * 5.8; // 5.8m + プッシュプラー伸縮で計9m超の抜換
                u.pp.position.z = -1.15 - en * 2.15;
            }
        }

        // 異板幅/異板厚段差反映
        function setStripGeometryByWeld(upstreamWidthScale, upstreamThickScale, downstreamWidthScale, downstreamThickScale) {
            const wu = safeNum(upstreamWidthScale, 1);
            const tu = safeNum(upstreamThickScale, 1);
            const wd = safeNum(downstreamWidthScale, 1);
            const td = safeNum(downstreamThickScale, 1);
            if (ctx.upstreamSegs) {
                ctx.upstreamSegs.forEach(function (s) {
                    s.scale.z = wu;
                    s.scale.y = tu;
                });
            }
            if (ctx.mainSegs) {
                ctx.mainSegs.forEach(function (s) {
                    s.scale.z = wd;
                    s.scale.y = td;
                });
            }
            if (ctx.dynamicWidthStrips) {
                ctx.dynamicWidthStrips.forEach(function (s) {
                    s.scale.z = wd;
                });
            }
        }

        function setStripVisibility(lane1, lane2, mainLine) {
            ep.setEntryLineStrips(lane1, lane2, mainLine);
            md.setMillLineStrip(mainLine);
        }

        function updateCoolantAndFume(dt, active) {
            const on = Boolean(active);
            steamTime += safeNum(dt, 0);
            md.sprayConeMeshes.forEach(function (m) { m.visible = on; });
            ep.picklingSteam.update(steamTime, on);
            ep.picklingFumeFan.rotate(dt, on);
            md.tcmSteam.update(steamTime, on);
            md.tcmFumeFan.rotate(dt, on);
        }

        function rotateContinuousRolls(dt, entrySpeed, procSpeed) {
            const d = safeNum(dt, 0);
            if (entrySpeed > 0) {
                ctx.entryRolls.forEach(function (r) {
                    const a = (entrySpeed / r.radius) * d;
                    r.mesh.rotation.z += r.inverted ? a : -a;
                });
            }
            if (procSpeed > 0) {
                ctx.processRolls.forEach(function (r) {
                    const a = (procSpeed / r.radius) * d;
                    r.mesh.rotation.z += r.inverted ? a : -a;
                });
                ctx.tcmRolls.forEach(function (r) {
                    const standSpeed = procSpeed * (1 + r.stand * 0.55);
                    r.mesh.rotation.z += r.sign * (standSpeed / r.radius) * d;
                });
            }
        }

        return {
            root: root,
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
            rollChangerUnits: md.rollChangerUnits,
            standList: md.standList,
            setHousingTransparent: setHousingTransparent,
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: setElecWallTransparent,
            setEntryCranePose: setEntryCranePose,
            setEntryWbPose: setEntryWbPose,
            setBandCutterPose: setBandCutterPose,
            setTransferPose: setTransferPose,
            setEntryCarsPose: setEntryCarsPose,
            setWeldLoops: setWeldLoops,
            setCarouselPose: setCarouselPose,
            setExitCarPose: setExitCarPose,
            setInspectionPose: setInspectionPose,
            setExitWbPose: setExitWbPose,
            setExitCranePose: setExitCranePose,
            setTcmShutters: setTcmShutters,
            setTcmActuators: setTcmActuators,
            setRollChangerPose: setRollChangerPose,
            setStripGeometryByWeld: setStripGeometryByWeld,
            setStripVisibility: setStripVisibility,
            setPorTangents: ep.setPorTangents,
            setTrTangent: md.setTrTangent,
            updateCoolantAndFume: updateCoolantAndFume,
            rotateContinuousRolls: rotateContinuousRolls
        };
    }

    global.ZRM.buildPltcmLine = buildPltcmLine;
})(window);
