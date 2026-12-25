/**
 * PLTCM（連続酸洗・冷間タンデム圧延ライン）3Dモデル統合ビルダー（V6）
 * ・入側／酸洗／圧延／出側の各ビルダーを組み立て、アニメーション制御用の関数群を公開する
 * ・すべての入力値は範囲制限・有限値確認を行い、機械同士が当たる指令はインターロックで抑止する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 帯鋼を見分けやすくするための専用材質。setEmphasis で「色分け」と「鋼板そのままの色」を切り替える */
    function createStripLineMaterial(steel) {
        const m = steel.clone();
        m.userData = Object.assign({}, steel.userData, { stripTint: true });
        function set(on) {
            const k = Boolean(on);
            m.vertexColors = k;
            m.metalness = k ? 0.30 : steel.metalness;
            m.roughness = k ? 0.36 : steel.roughness;
            m.color.set(k ? '#ffffff' : '#cfd4d8');
            m.emissive.set(k ? '#50606c' : '#000000');
            m.emissiveIntensity = k ? 0.16 : 0;
            m.needsUpdate = true;
        }
        set(true);
        return { material: m, setEmphasis: set };
    }

    /** 溶接点の目印。板幅いっぱいの光る線と検出穴、遠くからも読める札（地下にあっても見える） */
    function createWeldMark() {
        const g = new THREE.Group();
        g.name = 'pltcm_weld_mark';
        const lineMat = new THREE.MeshBasicMaterial({ color: 0xff3d2e, toneMapped: false });
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.030, 1.24), lineMat);
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.034, 20), new THREE.MeshBasicMaterial({ color: 0x101418 }));
        hole.position.set(0.16, 0, 0);
        const plate = new THREE.Group();
        plate.add(seam, hole);
        const cv = document.createElement('canvas');
        cv.width = 256; cv.height = 128;
        const c = cv.getContext('2d');
        c.fillStyle = '#ff3d2e';
        c.strokeStyle = '#ffffff';
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(12, 8); c.lineTo(244, 8); c.lineTo(244, 82); c.lineTo(152, 82); c.lineTo(128, 120); c.lineTo(104, 82); c.lineTo(12, 82);
        c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#ffffff';
        c.font = 'bold 54px "Yu Gothic UI", "Meiryo", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('溶接点', 128, 47);
        const tex = new THREE.CanvasTexture(cv);
        tex.encoding = THREE.sRGBEncoding;
        const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false }));
        tag.center.set(0.5, 0);
        tag.scale.set(0.085, 0.0425, 1);
        tag.renderOrder = 20;
        g.add(plate, tag);
        g.traverse(function (o) { o.userData.noPick = true; o.userData.noShadow = true; o.userData.noCull = true; o.castShadow = false; });
        g.visible = false;
        return {
            group: g,
            /** 溶接している間は、火花が見えるように目印を隠す */
            setHidden: function (f) { plate.visible = tag.visible = !f; },
            /** at=[x, y, 向きx, 向きy]、w=板幅倍率 */
            place: function (at, w, half) {
                g.position.set(at[0], at[1], 0);
                plate.rotation.z = Math.atan2(at[3], at[2]);
                plate.scale.set(1, Math.max(1, half / 0.012), w);
                tag.position.y = 0.10;
            }
        };
    }

    function buildPltcmLine(scene, sharedMats) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const clamp01 = Z.clamp01;
        const stripLine = createStripLineMaterial(sharedMats.stripSteel);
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
            tcmRolls: []
        };

        const ep = Z.buildPltcmEntryAndPickling(root, mats, ctx);
        const md = Z.buildPltcmMillAndDelivery(root, mats, ctx);

        Z.buildPltcmTcmDetails(root, mats, md);
        md.guards = Z.buildPltcmTcmGuards(root, mats, md);
        const fluid = Z.buildPltcmFluidPower(root, mats, md);
        const pd = Z.buildPltcmProcessDetails(root, mats);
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

        /** 溶接ヘッドとレーザーの光・火花。k<=0 で駆動側の待機位置。dt は火花を進める秒数 */
        let weldClock = 0;
        function setWeldPose(k, sparkOn, dt) {
            const c = clamp01(k);
            const z = c > 0 ? -0.60 + 1.20 * c : -0.75;
            const on = Boolean(sparkOn) && c > 0;
            pd.weldHead.position.z = z;
            mark.setHidden(on);
            weldClock += dt > 0 && isFinite(dt) ? dt : 0;
            ep.weldArc.update(on, z, dt, -0.60);
            ep.weldFume.group.position.set(L.WELDER_X, L.WELD_Y + 0.12, z);
            ep.weldFume.set(on ? 1 : 0, weldClock);
        }
        /** 溶接を中断する（帯鋼とヘッドの姿勢は変えない） */
        function stopWeldArc(dt) { ep.weldArc.update(false, 0, dt); ep.weldFume.set(0, weldClock); }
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
        // 溶接点の追跡。位置は「帯鋼区間の番号 + その区間の中の割合」（0〜10）で表す
        // ------------------------------------------------------------
        const mark = createWeldMark();
        root.add(mark.group);
        const lengthOf = function (i) { return Z.stripPathLength(order[i].getPoints() || []); };
        function stationAt(i, x, y) {
            const list = order[i].getPoints();
            const d = Z.stripDistanceAtX(list, x, y, 0.12);
            return i + (d < 0 ? 0 : Math.min(0.9999, d / Z.stripPathLength(list)));
        }
        const DY = L.DECK_PASS_Y;
        const weldStations = Object.freeze({
            welder: stationAt(0, L.WELDER_X, L.WELD_Y), leveler: stationAt(4, L.LEVELER_X, DY),
            notcher: stationAt(6, L.NOTCHER_X, DY), trimmer: stationAt(6, L.TRIMMER_X, DY),
            tcmIn: stationAt(8, L.STAND_X[0], L.PASS_Y), tcmOut: stationAt(8, L.STAND_X[4], L.PASS_Y), shear: stationAt(8, L.SHEAR_X, L.PASS_Y)
        });
        const total = order.length;
        const cleanPos = function (u) { return Math.max(0, Math.min(total, safeNum(u, 0))); };
        /** 位置 a から b まで、実際の帯鋼の長さに沿って割合 k だけ進んだ位置 */
        function weldTravel(a, b, k) {
            const u0 = cleanPos(a);
            const u1 = Math.max(u0, cleanPos(b));
            let sum = 0;
            const part = [];
            for (let i = Math.floor(u0); i < u1 && i < total; i++) {
                const f0 = Math.max(0, u0 - i);
                const f1 = Math.min(1, u1 - i);
                const len = lengthOf(i) * (f1 - f0);
                part.push([i, f0, f1, len]);
                sum += len;
            }
            let left = sum * clamp01(k);
            for (let n = 0; n < part.length; n++) {
                const q = part[n];
                if (left <= q[3] || n === part.length - 1) return q[0] + q[1] + (q[2] - q[1]) * (q[3] > 1e-9 ? Math.min(1, left / q[3]) : 1);
                left -= q[3];
            }
            return u1;
        }
        const NOTCH = 0.075;        // 切欠きの半分の長さ(m)
        /**
         * 溶接点の位置に合わせて、帯鋼の板幅・板厚・色を切り替える。
         * u=null は溶接点なし（全区間が down の寸法）。up / down = { w, t, c }
         */
        function setWeldPosition(u, up, down, showMark) {
            const none = typeof u !== 'number' || !isFinite(u);
            const pos = none ? -1 : cleanPos(u);
            const at = Math.floor(pos);
            ctx.upstreamStrips.forEach(function (s) { s.setScale(up.w, up.t, up.c); });
            order.forEach(function (s, i) {
                if (i !== at) { const q = i < at ? up : down; s.setScale(q.w, q.t, q.c); return; }
                const d = (pos - at) * lengthOf(i);
                const list = [{ d: 0, w: up.w, t: up.t, c: up.c }];
                if (pos > weldStations.notcher + 1e-6 && pos < weldStations.shear) {
                    const w = Math.min(up.w, down.w) - 0.10;      // ノッチャーで板端を切り欠いた所
                    list.push({ d: Math.max(0, d - NOTCH), w: w, t: up.t, c: up.c }, { d: d + NOTCH, w: down.w, t: down.t, c: down.c });
                } else list.push({ d: d, w: down.w, t: down.t, c: down.c });
                s.setProfile(list);
            });
            const p = none || at >= total ? null : Z.pointAlongStrip(order[at].getPoints(), (pos - at) * lengthOf(at));
            mark.group.visible = Boolean(p && showMark !== false && emphasis);
            if (p) mark.place(p, Math.min(up.w, down.w), 0.007 * Math.max(up.t, down.t) + 0.004);
            weldPos = none ? null : pos;
            // 溶接点が通る間だけ、出側のスプラッシュガードを上げて段差を逃がす
            const far = p && at === 8 ? Math.abs(p[0] - md.guards.splashX) : 9;
            md.guards.set({ splash: clamp01((1.9 - far) / 0.9) });
            // 溶接点が検出器の下を通る前後だけ、表示灯が赤に変わる
            guides.wpd.forEach(function (d) { d.setDetect(Boolean(p) && Math.abs(p[0] - d.x) < 0.55 && Math.abs(p[1] - d.y) < 0.20); });
        }
        /** 板のずれを直す操舵ロールの動き。time は経過時間(秒) */
        function updateGuides(time, on) {
            guides.cpc.forEach(function (c, i) { c.setSteer(on ? 0.6 * Math.sin(time * 0.9 + i * 2.1) + 0.3 * Math.sin(time * 2.3 + i) : c.getSteer() / 0.030); });
        }
        let weldPos = null;
        let emphasis = true;
        function setStripEmphasis(on) {
            emphasis = Boolean(on);
            stripLine.setEmphasis(emphasis);
            if (!emphasis) mark.group.visible = false;
        }

        // 区間ごとに速度が違うため、ロールがどの区間にあるかを決めておく
        root.updateMatrixWorld(true);
        const wp = new THREE.Vector3();
        ctx.processRolls.forEach(function (r) {
            const x = r.mesh.getWorldPosition(wp).x;
            r.section = r.looper || (x < L.LOOPERS.mid.x0 + 0.6 ? 'proc' : (x < L.LOOPERS.pre.x0 + 0.6 ? 'trim' : 'mill'));
        });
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
            // release: 0=圧延中 / 1=ロール組替（コブルガードを退避し、クランプを開く）
            const free = clamp01(safeNum(o.release, 0));
            md.guards.set({
                cobble: safeNum(o.cobbleGuard, free), clamp: safeNum(o.rollClamp, free),
                balance: safeNum(o.burBalance, 1), splash: o.splashGuard
            });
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
        function rotateContinuousRolls(dt, entrySpeed, procSpeed, lanes, trimSpeed, millSpeed) {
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
            const ts = Math.max(0, safeNum(trimSpeed, ps));
            const ms = Math.max(0, safeNum(millSpeed, ps));
            // ルーパーのロールは、前後の区間の平均の速さで回る
            const v = { proc: ps, trim: ts, mill: ms, entry: (es + ps) / 2, mid: (ps + ts) / 2, pre: (ts + ms) / 2 };
            ctx.processRolls.forEach(function (r) { const s = v[r.section]; if (s > 0) r.mesh.rotation.z += (r.inverted ? 1 : -1) * s / r.radius * d; });
            // 後段ほど板が薄くなるため、体積一定則に従って速くなる
            if (ms > 0) ctx.tcmRolls.forEach(function (r) { r.mesh.rotation.z += r.sign * ms * (1 + r.stand * 0.55) / r.radius * d; });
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
            weldArc: ep.weldArc,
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
            setLaneScale: function (i, w, t, c) { ep.lanes[i ? 1 : 0].setScale(w, t, c); },
            setLevelerMesh: ep.setLevelerMesh,
            getLevelerMesh: ep.getLevelerMesh,
            setNotcher: ep.setNotcher,
            trimmer: ep.trimmer,
            weldStations: weldStations,
            guides: guides, guards: md.guards, fluid: fluid,
            weldTravel: weldTravel,
            setWeldPosition: setWeldPosition,
            getWeldPosition: function () { return weldPos; },
            weldMark: mark.group,
            setStripEmphasis: setStripEmphasis,
            getStripEmphasis: function () { return emphasis; },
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
