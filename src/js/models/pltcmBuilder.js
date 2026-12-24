/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）3Dモデル統合ビルダー（V6）
 * ・入側／酸洗／圧延／出側の各ビルダーを組み立て、アニメーション制御用の関数群を公開する
 * ・すべての入力値は範囲制限・有限値確認を行い、機械同士が当たる指令はインターロックで抑止する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmLine(scene, mats) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const clamp01 = Z.clamp01;
        const root = new THREE.Group();
        root.name = 'PLTCM_Root';
        root.visible = false;
        scene.add(root);

        const ctx = {
            floor1Meshes: [],
            housingMeshes: [],
            entryRolls: [],
            processRolls: [],
            tcmRolls: []
        };

        const ep = Z.buildPltcmEntryAndPickling(root, mats, ctx);
        const md = Z.buildPltcmMillAndDelivery(root, mats, ctx);

        Z.buildPltcmTcmDetails(root, mats, md);
        const pd = Z.buildPltcmProcessDetails(root, mats);
        const facility = Z.buildPltcmFacility(root, mats);
        const elec = Z.buildElecRooms(root, mats, 'pltcm', L);

        let steamTime = 0;

        function safeNum(val, fallback) {
            const n = Number(val);
            return isFinite(n) ? n : fallback;
        }

        // ------------------------------------------------------------
        // 透過制御
        // ------------------------------------------------------------
        function setTransparent(meshes, flag, opacity) {
            const on = Boolean(flag);
            meshes.forEach(function (m) {
                if (!m.material) return;
                m.material.transparent = on;
                m.material.opacity = on ? opacity : 1.0;
                m.material.depthWrite = !on;
                m.material.needsUpdate = true;
            });
        }
        let housingClear = false;
        let floorClear = false;
        function setHousingTransparent(flag) { housingClear = Boolean(flag); setTransparent(ctx.housingMeshes, flag, 0.20); }
        function setFloor1Transparent(flag) { floorClear = Boolean(flag); setTransparent(ctx.floor1Meshes, flag, 0.22); }

        // ------------------------------------------------------------
        // 入側搬送
        // ------------------------------------------------------------
        const ES = L.ENTRY_STATIONS;
        const XS = L.EXIT_STATIONS;

        /** 走行0〜1（ヤード側→受台上）、巻上0〜1（受渡し高さ→走行高さ）、slide=Cフックの抜き差し(m) */
        function setEntryCranePose(xNorm, hoistNorm, hasCoil, slide, width) {
            const x0 = L.CARRIER_IN_X;
            ep.crane.setPose(x0 + (ES[0] - x0) * clamp01(xNorm), clamp01(hoistNorm), hasCoil, Math.max(0, Math.min(1.8, safeNum(slide, 0))));
            ep.crane.coil.group.scale.z = Math.max(0.3, Math.min(1.2, safeNum(width, 1)));
        }

        const CM = Z.conveyorMotion;
        function placeCoils(coils, st, w, r, phase, present, widths, first) { CM.placeCoils(coils, st, L.CONVEYOR_CY, L.COIL_R, w.pitch, r, phase, present, widths, first); }
        /** 入側コンベヤ。phase 0〜1、present=[受台1,2,3にコイルがあるか] */
        function setEntryConveyor(phase, present, widths) {
            const f = CM.entryPhase(phase);
            const r = ep.wb.set(f.lift, f.adv);
            placeCoils(ep.wbCoils, ES, ep.wb, r, f, present, widths, 0);
        }
        function setEntryWbPose(liftNorm, advNorm) {
            const r = ep.wb.set(clamp01(liftNorm), clamp01(advNorm));
            ep.wbCoils.forEach(function (c, i) {
                if (c.getRadius() > 0 && i < 3) c.group.position.set(ES[i] + (r.lift > 0 ? r.adv : 0), L.CONVEYOR_CY + r.lift, L.ENTRY_WB_Z);
            });
        }

        /** 溶接ヘッドと溶接点。k<=0 で駆動側の待機位置 */
        function setWeldPose(k, sparkOn) {
            const c = clamp01(k);
            const z = c > 0 ? -0.60 + 1.20 * c : -0.75;
            pd.weldHead.position.z = z;
            ep.welderSpark.position.z = z;
            ep.welderSpark.visible = Boolean(sparkOn) && c > 0;
        }

        function setBandCutterPose(actNorm) {
            const c = clamp01(actNorm);
            // 下降端で押え爪がコイル外周に触れる高さ
            const touch = L.CONVEYOR_CY + L.COIL_R + 0.44;
            ep.cutterHead.position.y = ep.cutterHomeY - c * (ep.cutterHomeY - touch);
            ep.cutterWheel.rotation.z += c * 0.25;
        }

        /** トランスファーカーのX位置。0=コンベヤ終端 / 1=#2リール前。戻り値はX座標 */
        function setTransferPose(norm) {
            return ep.setTransfer(norm);
        }
        const transferNorm = ep.reelNorm;

        function setEntryCarsPose(c1Norm, c1LiftNorm, c2Norm, c2LiftNorm) {
            ep.setCarPose(0, c1Norm, c1LiftNorm);
            ep.setCarPose(1, c2Norm, c2LiftNorm);
        }

        // ------------------------------------------------------------
        // 溶接ループ・帯鋼
        // ------------------------------------------------------------
        function setWeldLoops(inDepth, outDepth) { ep.setWeldLoops(clamp01(inDepth), clamp01(outDepth)); }

        // 通板順（上流→下流）に並べた帯鋼区間。溶接点の通過に合わせて板幅・板厚を切り替える
        const byName = {};
        ctx.mainStrips.forEach(function (s) { byName[s.mesh.name] = s; });
        const order = ['pltcm_strip_weld', 'pltcm_strip_loopOut', 'pltcm_strip_process_1', 'pltcm_strip_looper_entry', 'pltcm_strip_process_2',
            'pltcm_strip_looper_mid', 'pltcm_strip_process_3', 'pltcm_strip_looper_pre', 'pltcm_strip_mill', 'pltcm_strip_tr']
            .map(function (n) { return byName[n]; }).filter(Boolean);

        /** progress 0〜1: 溶接点がライン下流へ進んだ割合（省略時は全区間が下流側の寸法） */
        function setStripGeometryByWeld(wu, tu, wd, td, progress) {
            const w1 = safeNum(wu, 1); const t1 = safeNum(tu, 1);
            const w2 = safeNum(wd, 1); const t2 = safeNum(td, 1);
            ctx.upstreamStrips.forEach(function (s) { s.setScale(w1, t1); });
            const k = clamp01(progress) * order.length;
            order.forEach(function (s, i) { if (i < k - 0.5) s.setScale(w1, t1); else s.setScale(w2, t2); });
        }
        /** lane1/lane2: 払出しレーンの帯鋼 [尾端, 先端]（0〜1）。true=全長、なし=null */
        function setStripVisibility(lane1, lane2, mainLine) { ep.setEntryLineStrips(lane1, lane2, mainLine); }
        function setPorTangents(r1, r2) {
            const a = ep.setReelStrip(0, r1);
            const b = ep.setReelStrip(1, r2);
            return [a, b];
        }

        // ------------------------------------------------------------
        // カローゼル・出側
        // ------------------------------------------------------------
        function setTrTangent(r) { return md.setTrLine({ mandrel: md.getCarouselState().angle > 0.5 ? 1 : 0, radius: safeNum(r, 0.27), angle: md.getCarouselState().angle, head: 1 }); }

        /** 出側コンベヤ（待機時のビームは前進側） */
        function setExitConveyor(phase, present, widths) {
            const f = CM.exitPhase(phase);
            const r = md.exitWb.set(f.lift, f.adv);
            placeCoils(md.exitWbCoils, XS, md.exitWb, r, f, present, widths, 0);
        }
        function setExitWbPose(liftNorm, advNorm) {
            const r = md.exitWb.set(clamp01(liftNorm), clamp01(advNorm));
            md.exitWbCoils.forEach(function (c, i) {
                if (c.getRadius() > 0 && i < 3) c.group.position.set(XS[i] + (r.lift > 0 ? r.adv : 0), L.CONVEYOR_CY + r.lift, L.EXIT_WB_Z);
            });
        }
        function setExitCranePose(xNorm, hoistNorm, hasCoil, slide, width) {
            md.exitCrane.setPose(XS[3] + (L.CARRIER_OUT_X - XS[3]) * clamp01(xNorm), clamp01(hoistNorm), hasCoil, Math.max(0, Math.min(1.8, safeNum(slide, 0))));
            md.exitCrane.coil.group.scale.z = Math.max(0.3, Math.min(1.2, safeNum(width, 1)));
        }
        /** 無人搬送台車。i=0:入側 1:出側、away 0=受渡し位置〜1=建屋外（建屋外では表示しない） */
        function setCarrierPose(i, away, hasCoil, width) {
            const c = i === 1 ? md.carrier : ep.carrier;
            const k = clamp01(safeNum(away, 0));
            const x0 = i === 1 ? L.CARRIER_OUT_X : L.CARRIER_IN_X;
            const x1 = i === 1 ? L.BUILDING.xMax + 1.6 : L.BUILDING.xMin - 1.6;
            c.setPose(x0 + (x1 - x0) * k, hasCoil, Math.max(0.3, Math.min(1.2, safeNum(width, 1))));
            c.group.visible = k < 0.995;
        }

        // ------------------------------------------------------------
        // TCM（シャッター・圧下・シフト・ベンディング・組替台車）
        // ------------------------------------------------------------
        let shutterOpen = 0;
        function setTcmShutters(openNorm) {
            shutterOpen = clamp01(openNorm);
            md.standList.forEach(function (st) {
                // 扉は上方へ巻き上げ、防音カバー上部の収納代に収まる高さまで短くなる
                const k = 1 - shutterOpen * 0.60;
                st.shutterDoor.scale.y = k;
                const bottom = (L.SHUTTER_CLOSED_Y - L.SHUTTER_H / 2) + shutterOpen * (L.SHUTTER_OPEN_Y - L.SHUTTER_H * 0.4 / 2 - (L.SHUTTER_CLOSED_Y - L.SHUTTER_H / 2));
                st.shutterDoor.position.y = bottom + L.SHUTTER_H * k / 2;
            });
        }

        /** 防音カバーが不透明で全シャッターが閉じている間だけ、その範囲を返す（内側の描画省略用） */
        const enclosure = Object.assign({ skip: new Set(ctx.housingMeshes) }, L.ENCLOSURE);
        function getClosedEnclosure() {
            // 他機器の選択による減光でカバーが透けている場合も含めて判定する
            const cover = ctx.housingMeshes[0];
            const clear = housingClear || floorClear || (cover && cover.material && cover.material.transparent);
            return clear || shutterOpen > 0.001 ? null : enclosure;
        }

        function setTcmActuators(opts) {
            const o = opts || {};
            // 圧下0.5以上でロール同士が接触、0で約4.5cmのロール開度
            const gap = Math.max(0, 0.5 - clamp01(safeNum(o.hydRollGap, 0.5))) * 0.09;
            const lim = function (v) { return Math.max(-1, Math.min(1, safeNum(v, 0))); };
            const imrSh = lim(o.imrShift) * 0.22;
            const wrSh = lim(o.wrShift) * 0.10;
            const bend = lim(o.bender);
            const wedge = clamp01(safeNum(o.passlineWedge, 0.4));
            if (o.shutterOpen !== undefined) setTcmShutters(o.shutterOpen);
            md.standList.forEach(function (st) {
                const f = st.offsets;
                st.wrL.position.y = L.PASS_Y - f.wr - gap;
                st.imrL.position.y = L.PASS_Y - f.imr - gap;
                st.buL.position.y = L.PASS_Y - f.bur - gap;
                st.hydGroup.position.y = -gap;
                st.imrU.position.z = imrSh;
                st.imrL.position.z = -imrSh;
                st.wrU.position.z = wrSh;
                st.wrL.position.z = -wrSh;
                st.imrShiftRod.position.z = st.shiftRodZ + imrSh;
                st.wrShiftRod.position.z = st.shiftRodZ + wrSh;
                st.imrShiftRodL.position.set(st.imrShiftRodL.position.x, st.imrL.position.y, st.shiftRodZ - imrSh);
                st.wrShiftRodL.position.set(st.wrShiftRodL.position.x, st.wrL.position.y, st.shiftRodZ - wrSh);
                st.wedgeBlock.position.x = (wedge - 0.4) * 0.10;
                st.rockerPlate.rotation.z = (wedge - 0.4) * 0.012;
                st.benderBlocks.forEach(function (b) { b.scale.y = 1.0 + bend * 0.16; });
                if (st.syncDetails) st.syncDetails();
            });
        }

        /**
         * ロール組替の状態。s: { stroke, ext, shift, mill:ミル内ロールの有無, oldOn, newOn }
         * シャッターが開いていないときは、プッシュプラーをカバー手前で止める（インターロック）
         */
        const rc = { stroke: 0, ext: 0, shift: 0, limited: false };
        function setRollChangerState(state) {
            const s = state || {};
            const stroke = clamp01(s.stroke);
            const carZ = L.RC_WAIT_Z + (L.RC_WORK_Z - L.RC_WAIT_Z) * stroke;
            const max = shutterOpen > 0.98 ? 1 : clamp01((carZ + 1.65 - (L.ENCLOSURE.z + 0.25)) / L.RC_WORK_Z);
            const ext = Math.min(clamp01(s.ext), max);
            rc.stroke = stroke; rc.ext = ext; rc.shift = clamp01(s.shift); rc.limited = ext < clamp01(s.ext) - 1e-6;
            md.rollChangerUnits.forEach(function (u) {
                u.setState({ stroke: stroke, ext: ext, shift: rc.shift, oldOn: s.oldOn || 'none', newOn: s.newOn || 'none' });
            });
            md.standList.forEach(function (st) { st.setRollsVisible(s.mill !== false); });
            return rc;
        }
        function setRollChangerPose(strokeNorm, extNorm) {
            return setRollChangerState({ stroke: strokeNorm, ext: extNorm, shift: 0, mill: true, oldOn: 'none', newOn: 'table' });
        }

        // ------------------------------------------------------------
        // 連続運動（ロール・リール回転、クーラント）
        // ------------------------------------------------------------
        function updateCoolantAndFume(dt, active) {
            const on = Boolean(active);
            steamTime += safeNum(dt, 0);
            md.sprayConeMeshes.forEach(function (m) { m.visible = on; });
            ep.picklingSteam.update(steamTime, on);
            ep.picklingFumeFan.rotate(dt, on);
            md.tcmSteam.update(steamTime, on);
            md.tcmFumeFan.rotate(dt, on);
        }

        /** lanes: {1:bool,2:bool} で運転中のレーンだけリールとレベラーを回す */
        function rotateContinuousRolls(dt, entrySpeed, procSpeed, lanes) {
            const d = safeNum(dt, 0);
            const es = safeNum(entrySpeed, 0);
            const ps = safeNum(procSpeed, 0);
            if (es > 0) {
                ctx.entryRolls.forEach(function (r) {
                    if (r.lane && lanes && !lanes[r.lane]) return;
                    const rad = r.coil ? Math.max(r.radius, r.coil.getRadius()) : r.radius;
                    r.mesh.rotation.z += (r.inverted ? 1 : -1) * es / rad * d;
                });
            }
            if (ps > 0) {
                ctx.processRolls.forEach(function (r) { r.mesh.rotation.z += (r.inverted ? 1 : -1) * ps / r.radius * d; });
                // 後段ほど板が薄くなるため、体積一定則に従って速くなる
                ctx.tcmRolls.forEach(function (r) { r.mesh.rotation.z += r.sign * ps * (1 + r.stand * 0.55) / r.radius * d; });
            }
        }
        /** カローゼルのマンドレル回転。i=0/1、v=周速(m/s) */
        function rotateTr(dt, i, v) {
            const s = safeNum(v, 0) * safeNum(dt, 0);
            if (!s) return;
            const rad = Math.max(L.MANDREL_R, md.trCoils[i].getRadius());
            md.mandrels[i].group.rotation.z -= s / rad;
            md.trCoils[i].mesh.rotation.z -= s / rad;
            if (!i === (md.getCarouselState().angle < 0.5)) md.wrapper.advance(s);
        }

        setEntryCranePose(0, 1, false, 0);
        setEntryConveyor(0, [true, true, true]);
        setExitConveyor(1, [false, true, true, false]);
        setTcmShutters(0);
        setTcmActuators({ hydRollGap: 0.55 });

        return {
            root: root,
            facility: { roofGroup: facility.roofGroup, updateView: function (camera) { facility.updateView(camera); ctx.steelFrame.updateView(camera); } },
            layout: L,
            wbCoils: ep.wbCoils,
            transferCoil: ep.transferCoil,
            transferNorm: transferNorm,
            carCoils: ep.carCoils,
            car1Coil: ep.carCoils[0],
            car2Coil: ep.carCoils[1],
            por1Coil: ep.por1Ctrl.coil,
            por2Coil: ep.por2Ctrl.coil,
            por1Ctrl: ep.por1Ctrl,
            por2Ctrl: ep.por2Ctrl,
            shear1: ep.shear1,
            shear2: ep.shear2,
            welderSpark: ep.welderSpark,
            setWeldPose: setWeldPose,
            carTouch: ep.carTouch,
            looperEntry: ep.looperEntry,
            looperMid: ep.looperMid,
            looperPreTcm: ep.looperPreTcm,
            fsDrumU: md.fsDrumU,
            fsDrumL: md.fsDrumL,
            trCoils: md.trCoils,
            mandrels: md.mandrels,
            mandrelCenter: md.mandrelCenter,
            exitCarCoil: md.exitCarCoil,
            exitLiftFor: md.exitLiftFor,
            inspPorCoil: md.inspPorCoil,
            exitWbCoils: md.exitWbCoils,
            rollChangerUnits: md.rollChangerUnits,
            standList: md.standList,
            setHousingTransparent: setHousingTransparent,
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: elec.setWallTransparent,
            elec: elec,
            setEntryCranePose: setEntryCranePose,
            setLaneScale: function (i, w, t) { ep.lanes[i ? 1 : 0].setScale(w, t); },
            /** 組替の回数に応じて新旧ロール受台の左右を入れ替える */
            setRollChangerMirrored: function (flag) { md.rollChangerUnits.forEach(function (u) { u.setMirrored(flag); }); },
            setEntryConveyor: setEntryConveyor,
            setEntryWbPose: setEntryWbPose,
            setBandCutterPose: setBandCutterPose,
            setTransferPose: setTransferPose,
            setEntryCarsPose: setEntryCarsPose,
            setCarPose: ep.setCarPose,
            setWeldLoops: setWeldLoops,
            setCarouselPose: md.setCarouselPose,
            setCarouselDoors: md.setCarouselDoors,
            carouselDoors: md.carouselDoors,
            isCarouselFree: md.isCarouselFree,
            shearUnits: md.shearUnits,
            getCarouselState: md.getCarouselState,
            setTrSnubber: md.setSnubber,
            setTrLine: md.setTrLine,
            setTailVisible: md.setTailVisible,
            setExitCarPose: md.setExitCarPose,
            setInspectionPose: md.setInspectionPose,
            setExitConveyor: setExitConveyor,
            setExitWbPose: setExitWbPose,
            setExitCranePose: setExitCranePose,
            setCarrierPose: setCarrierPose,
            carriers: [ep.carrier, md.carrier],
            setTcmShutters: setTcmShutters,
            getClosedEnclosure: getClosedEnclosure,
            setTcmActuators: setTcmActuators,
            setRollChangerPose: setRollChangerPose,
            setRollChangerState: setRollChangerState,
            setStripGeometryByWeld: setStripGeometryByWeld,
            setStripVisibility: setStripVisibility,
            setPorTangents: setPorTangents,
            setTrTangent: setTrTangent,
            updateCoolantAndFume: updateCoolantAndFume,
            rotateContinuousRolls: rotateContinuousRolls,
            rotateTr: rotateTr
        };
    }

    global.ZRM.buildPltcmLine = buildPltcmLine;
})(window);
