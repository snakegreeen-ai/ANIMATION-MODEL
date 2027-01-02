/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）3Dモデル統合ビルダー（V6）
 * ・入側／酸洗／圧延／出側の各ビルダーを組み立て、アニメーション制御用の関数群を公開する
 * ・すべての入力値は範囲制限・有限値確認を行い、機械同士が当たる指令はインターロックで抑止する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmLine(scene, sharedMats) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const clamp01 = Z.clamp01;
        const stripLine = Z.createStripLineMaterial(sharedMats.stripSteel);
        const mats = Object.assign({}, sharedMats, { stripLine: stripLine.material });
        const root = new THREE.Group();
        root.name = 'PLTCM_Root';
        root.visible = false;
        scene.add(root);

        const ctx = {
            floor1Meshes: [],
            housingMeshes: [],
            entryRolls: [],
            processRolls: [],
            bridles: [],
            tcmRolls: []
        };

        const ep = Z.buildPltcmEntryAndPickling(root, mats, ctx);
        const md = Z.buildPltcmMillAndDelivery(root, mats, ctx);

        Z.buildPltcmTcmDetails(root, mats, md);
        md.guards = Z.buildPltcmTcmGuards(root, mats, md);
        const fluid = Z.buildPltcmFluidPower(root, mats, md);
        Z.buildPltcmMotorLube(root, mats);
        const pd = Z.buildPltcmProcessDetails(root, mats);
        const weldTreat = Z.buildWeldTreatment(root, mats, pd.weldHead, L.WELDER_X, L.WELD_Y);
        const exitCover = Z.buildPltcmExitCover(root, mats, ctx.housingMeshes);
        const guides = Z.buildPltcmStripGuides(root, mats, ctx.processRolls);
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
                const own = Z.privateMaterial(m);
                own.transparent = on;
                own.opacity = on ? opacity : 1.0;
                own.depthWrite = !on;
                own.needsUpdate = true;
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

        /** 溶接ヘッドとレーザーの光・火花。k<=0 で駆動側の待機位置。dt は火花を進める秒数 */
        let weldClock = 0;
        function setWeldPose(k, sparkOn, dt) {
            const c = clamp01(k);
            // 溶接を終えた後も、後ろの加熱コイルとカメラが板幅を抜けるまで進む
            const z = c > 0 ? -0.60 + 1.70 * c : -0.75;
            const busy = Boolean(sparkOn) && c > 0;
            const on = busy && z <= 0.605;
            weldTreat.set(busy, z);
            pd.weldHead.position.z = z;
            tracker.mark.setHidden(on);
            weldClock += dt > 0 && isFinite(dt) ? dt : 0;
            ep.weldArc.update(on, z, dt, -0.60);
            ep.weldFume.group.position.set(L.WELDER_X, L.WELD_Y + 0.12, z);
            ep.weldFume.set(on ? 1 : 0, weldClock);
        }
        /** 溶接を中断する（帯鋼とヘッドの姿勢は変えない） */
        function stopWeldArc(dt) { weldTreat.set(false); ep.weldArc.update(false, 0, dt); ep.weldFume.set(0, weldClock); }
        /** 溶接の光を周囲へ当てる。見ている場所が溶接機から遠い時は使わない */
        function getGlow(x) {
            const g = ep.weldArc.getLight();
            return g && Math.abs(x - L.WELDER_X) < 22 ? g.concat('arc') : null;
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

        // ------------------------------------------------------------
        // 溶接点の追跡（weldMarkKit.js）。位置は「帯鋼区間の番号 + その区間の中の割合」（0〜10）で表す
        // ------------------------------------------------------------
        const tracker = Z.createStripTracker(root, { name: 'pltcm_weld_mark', order: order, upstream: ctx.upstreamStrips, home: [L.WELDER_X, L.WELD_Y] });
        const DY = L.DECK_PASS_Y;
        const weldStations = Object.freeze({
            welder: tracker.stationAt(0, L.WELDER_X, L.WELD_Y), leveler: tracker.stationAt(4, L.LEVELER_X, DY),
            notcher: tracker.stationAt(6, L.NOTCHER_X, DY), trimmer: tracker.stationAt(6, L.TRIMMER_X, DY),
            tcmIn: tracker.stationAt(8, L.STAND_X[0], L.PASS_Y), tcmOut: tracker.stationAt(8, L.STAND_X[4], L.PASS_Y), shear: tracker.stationAt(8, L.SHEAR_X, L.PASS_Y)
        });
        const flowInfo = Z.measureStripFlow(tracker, { 3: ep.looperEntry, 5: ep.looperMid, 7: ep.looperPreTcm });
        function setWeldPosition(u, up, down, showMark, feed) {
            const p = tracker.setWeldPosition(u, up, down, showMark, u > weldStations.notcher + 1e-6 && u < weldStations.shear, feed);
            // 溶接点が通る間だけ、出側のスプラッシュガードを上げて段差を逃がす
            const far = p && Math.floor(u) === 8 ? Math.abs(p[0] - md.guards.splashX) : 9;
            md.guards.set({ splash: clamp01((1.9 - far) / 0.9) });
            // 溶接点が検出器の下を通る前後だけ、表示灯が赤に変わる
            guides.wpd.forEach(function (d) { d.setDetect(Boolean(p) && Math.abs(p[0] - d.x) < 0.55 && Math.abs(p[1] - d.y) < 0.20); });
        }
        /** 板のずれを直す操舵ロールの動き。time は経過時間(秒) */
        function updateGuides(time, on) {
            guides.cpc.forEach(function (c, i) { c.setSteer(on ? 0.6 * Math.sin(time * 0.9 + i * 2.1) + 0.3 * Math.sin(time * 2.3 + i) : c.getSteer() / 0.030); });
        }
        function setStripEmphasis(on) {
            stripLine.setEmphasis(on);
            tracker.setEmphasis(on);
        }

        // 区間ごとに速度が違うため、ロールがどの区間にあるかを決めておく
        root.updateMatrixWorld(true);
        const wp = new THREE.Vector3();
        ctx.processRolls.forEach(function (r) {
            const x = r.mesh.getWorldPosition(wp).x;
            r.section = r.looper || (x < L.LOOPERS.entry.x0 + 0.6 ? 'feed' : x < L.LOOPERS.mid.x0 + 0.6 ? 'proc' : (x < L.LOOPERS.pre.x0 + 0.6 ? 'trim' : (x < L.STAND_X[4] ? 'mill' : 'out')));
        });
        ctx.bridles.forEach(function (b) { b.zone = b.x < L.LOOPERS.entry.x0 ? 'entry' : (b.x < L.LOOPERS.mid.x0 ? 'proc' : (b.x < L.LOOPERS.pre.x0 ? 'trim' : 'mill')); });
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
        /** シャトル台車。i=0:入側 1:出側、away 0=受渡し位置〜1=建屋外（建屋外では表示しない） */
        function setCarrierPose(i, away, hasCoil, width, coilR) {
            const c = i === 1 ? md.carrier : ep.carrier;
            const k = clamp01(safeNum(away, 0));
            const x0 = i === 1 ? L.CARRIER_OUT_X : L.CARRIER_IN_X;
            const x1 = i === 1 ? L.BUILDING.xMax + 1.6 : L.BUILDING.xMin - 1.6;
            c.setPose(x0 + (x1 - x0) * k, hasCoil, Math.max(0.3, Math.min(1.2, safeNum(width, 1))), coilR);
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
            // release: 0=圧延中 / 1=ロール組替（コブルガードを退避し、クランプを開く）
            const free = clamp01(safeNum(o.release, 0));
            md.guards.set({
                cobble: safeNum(o.cobbleGuard, free), clamp: safeNum(o.rollClamp, free),
                balance: safeNum(o.burBalance, 1), splash: o.splashGuard
            });
            md.standList.forEach(function (st) {
                const f = st.offsets;
                // 組替の時は、フックと受けレールが入るように、ロールを上下へ離す
                st.wrU.position.y = L.PASS_Y + f.wr + f.open.wrU * free;
                st.imrU.position.y = L.PASS_Y + f.imr + f.open.imrU * free;
                st.buU.position.y = L.PASS_Y + f.bur + f.open.buU * free;
                st.wrL.position.y = L.PASS_Y - f.wr - gap - f.open.wrL * free;
                st.imrL.position.y = L.PASS_Y - f.imr - gap - f.open.imrL * free;
                st.buL.position.y = L.PASS_Y - f.bur - gap - f.open.buL * free;
                st.hydGroup.position.y = -gap - f.open.buL * free;
                st.imrU.position.z = imrSh;
                st.imrL.position.z = -imrSh;
                st.wrU.position.z = wrSh;
                st.wrL.position.z = -wrSh;
                st.imrShiftRod.position.z = st.shiftRodZ + imrSh;
                st.wrShiftRod.position.z = st.shiftRodZ + wrSh;
                st.imrShiftRodL.position.set(st.imrShiftRodL.position.x, L.PASS_Y - f.imr - gap, st.shiftRodZ - imrSh);
                st.wrShiftRodL.position.set(st.wrShiftRodL.position.x, L.PASS_Y - f.wr - gap, st.shiftRodZ - wrSh);
                st.wedgeBlock.position.x = (wedge - 0.4) * 0.10;
                st.rockerPlate.rotation.z = (wedge - 0.4) * 0.012;
                st.benderBlocks.forEach(function (b) { b.scale.y = 1.0 + bend * 0.16; });
                if (st.syncDetails) st.syncDetails();
            });
        }

        /**
         * ロール組替の状態。s: { stroke, ext, shift, plate:フロアプレート(0=床の高さ/1=下げた), mill:ミル内ロールの有無, oldOn, newOn }
         * シャッターが開いていないときは、プッシュプラーをカバー手前で止める（インターロック）。
         * 台車が少しでも前に出ている間は、フロアプレートを必ず下げておく（台車の下から床板が上がらないようにする）
         */
        const rc = { stroke: 0, ext: 0, shift: 0, limited: false, plate: 0 };
        function setRollChangerState(state) {
            const s = state || {};
            const stroke = clamp01(s.stroke);
            const carZ = L.RC_WAIT_Z + (L.RC_WORK_Z - L.RC_WAIT_Z) * stroke;
            const max = shutterOpen > 0.98 ? 1 : clamp01((carZ + 1.65 - (L.ENCLOSURE.z + 0.25)) / L.RC_WORK_Z);
            const ext = Math.min(clamp01(s.ext), max);
            rc.stroke = stroke; rc.ext = ext; rc.shift = clamp01(s.shift); rc.limited = ext < clamp01(s.ext) - 1e-6;
            rc.plate = stroke > 0 ? 1 : clamp01(s.plate);
            md.floorPlates.set(rc.plate);
            md.rollChangerUnits.forEach(function (u) {
                u.setState({ stroke: stroke, ext: ext, hook: s.hook, shift: rc.shift, oldOn: s.oldOn || 'none', newOn: s.newOn || 'none' });
            });
            md.standList.forEach(function (st) { st.setRollsVisible(s.mill !== false); });
            return rc;
        }
        function setRollChangerPose(strokeNorm, extNorm, plateNorm) {
            return setRollChangerState({ stroke: strokeNorm, ext: extNorm, plate: plateNorm, shift: 0, mill: true, oldOn: 'none', newOn: 'table' });
        }

        // ------------------------------------------------------------
        // 連続運動（ロール・リール回転、クーラント）
        // ------------------------------------------------------------
        function updateCoolantAndFume(dt, active) {
            const on = Boolean(active);
            steamTime += safeNum(dt, 0);
            if (on) updateGuides(steamTime, true);
            md.sprayConeMeshes.forEach(function (m) { m.visible = on; });
            ep.picklingSteam.update(steamTime, on);
            ep.picklingFumeFan.rotate(dt, on);
            md.tcmSteam.update(steamTime, on);
            md.tcmFumeFan.rotate(dt, on);
        }

        /**
         * lanes: {1:bool,2:bool} で運転中のレーンだけリールとレベラーを回す。
         * trimSpeed / millSpeed: トリマー部・圧延部の速度（省略時は処理部と同じ）
         */
        /** v: { entry, proc, trim, mill, out: 圧延機の出側, stand: [各スタンドの出側] }（m/s） */
        function rotateContinuousRolls(dt, speeds, lanes) {
            const q = speeds && typeof speeds === 'object' ? speeds : {};
            const d = safeNum(dt, 0);
            const es = safeNum(q.entry, 0);
            const ps = Math.max(0, safeNum(q.proc, 0));
            const live = function (n) { return lanes && (lanes[n] === true || safeNum(lanes[n], 0) !== 0); };
            if (es > 0 || live(1) || live(2)) {
                ctx.entryRolls.forEach(function (r) {
                    if (r.lane && lanes && !lanes[r.lane]) return;
                    // 順番待ちの板を送るレーンは、入側とは別の速さ（数値）で回す
                    const v = r.lane && lanes && typeof lanes[r.lane] === 'number' ? safeNum(lanes[r.lane], 0) : es;
                    const rad = r.coil ? Math.max(r.radius, r.coil.getRadius()) : r.radius;
                    r.mesh.rotation.z += (r.inverted ? 1 : -1) * v / rad * d;
                });
            }
            const ts = Math.max(0, safeNum(q.trim, ps));
            const ms = Math.max(0, safeNum(q.mill, ps));
            // ルーパーのロールは、前後の区間の平均の速さで回る
            const v = { feed: Math.max(0, es), proc: ps, trim: ts, mill: ms, out: Math.max(0, safeNum(q.out, ms)), entry: (es + ps) / 2, mid: (ps + ts) / 2, pre: (ts + ms) / 2 };
            ctx.processRolls.forEach(function (r) { const s = v[r.section]; if (s > 0) r.mesh.rotation.z += (r.inverted ? 1 : -1) * s / r.radius * d; });
            // 後段ほど板が薄くなるため、体積一定則に従って速くなる
            if (ms > 0) ctx.tcmRolls.forEach(function (r) { r.mesh.rotation.z += r.sign * safeNum(q.stand && q.stand[r.stand], ms) / r.radius * d; });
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

        Z.operatorRooms.addFiberRoutes(root, L, 'pltcm');
        Z.addFieldPanels(root, L, 'pltcm');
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
            weldArc: ep.weldArc,
            weldTreat: weldTreat,
            setTankCover: ep.setTankCover,
            tankCovers: ep.tankCovers,
            exitCover: exitCover,
            setExitCoverVisible: exitCover.setVisible,
            getExitCoverVisible: exitCover.getVisible,
            stopWeldArc: stopWeldArc,
            getGlow: getGlow,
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
            exitLiftFor: md.exitLiftFor, exitCar: md.exitCar, exitCrane: md.exitCrane, carrier: md.carrier,
            inspPorCoil: md.inspPorCoil,
            exitWbCoils: md.exitWbCoils,
            rollChangerUnits: md.rollChangerUnits,
            floorPlates: md.floorPlates,
            standList: md.standList,
            setHousingTransparent: setHousingTransparent,
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: elec.setWallTransparent,
            elec: elec,
            setEntryCranePose: setEntryCranePose,
            setLaneScale: function (i, w, t, c) { ep.lanes[i ? 1 : 0].setScale(w, t, c); },
            setLevelerMesh: ep.setLevelerMesh,
            getLevelerMesh: ep.getLevelerMesh,
            setNotcher: ep.setNotcher,
            trimmer: ep.trimmer,
            weldStations: weldStations,
            guides: guides, guards: md.guards, fluid: fluid,
            flowInfo: flowInfo,
            setAheadWeld: tracker.setAheadWeld,
            aheadWeldMark: tracker.aheadMark.group,
            weldTravel: tracker.weldTravel,
            setWeldPosition: setWeldPosition,
            getWeldPosition: tracker.getWeldPosition,
            /** 追従する視点の行き先。圧延機の中では、ハウジングを透かす */
            getWeldPoint: function () {
                const p = tracker.getWeldPoint();
                p.xray = p.live && p.x > L.STAND_X[0] - 1.5 && p.x < exitCover.x1 + 0.4;
                return p;
            },
            weldMark: tracker.mark.group,
            laneMarks: ep.laneMarks,
            weldGap: ep.weldGap,
            photoCells: ep.photoCells,
            entryTables: ep.entryTables,
            wrapper: md.wrapper,
            setEntryGap: ep.setEntryGap,
            setStripEmphasis: setStripEmphasis,
            getStripEmphasis: tracker.getEmphasis,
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
            setExitTip: md.setExitTip,
            tipSupports: Object.freeze({ wind: md.support, exit: md.exitSupport }),
            setCarouselDoors: md.setCarouselDoors,
            sleeveUnit: md.sleeveUnit,
            setSleevePose: md.setSleevePose,
            setTrSleeves: md.setTrSleeves,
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
            stripBreak: md.stripBreak, hideMillStrip: md.hideMillStrip, getTrLine: md.getTrLine, getBreakPath: md.getBreakPath,
            setRollChangerPose: setRollChangerPose,
            setRollChangerState: setRollChangerState,
            setStripGeometryByWeld: setStripGeometryByWeld,
            setStripVisibility: setStripVisibility,
            setPorTangents: setPorTangents,
            setTrTangent: setTrTangent,
            updateCoolantAndFume: updateCoolantAndFume,
            rotateContinuousRolls: rotateContinuousRolls,
            bridles: ctx.bridles,
            setBridleSnubs: function (v) { Z.sequenceKit.setBridleSnubs(ctx.bridles, v); },
            rotateTr: rotateTr
        };
    }

    global.ZRM.buildPltcmLine = buildPltcmLine;
})(window);
