/**
 * V7 CGL（連続溶融亜鉛めっきライン）3Dモデル統合ビルダー
 * ・入側／洗浄／焼鈍炉／めっき／後処理／出側／付帯設備／建屋の各ビルダーを組み立て、動作制御用の関数群を公開する
 * ・すべての入力値は範囲制限・有限値確認を行い、機械同士が当たる指令はインターロックで抑止する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildCglLine(scene, sharedMats) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const clamp01 = Z.clamp01;
        const CM = Z.conveyorMotion;
        Z.addCglMaterials(sharedMats);
        const stripLine = Z.createStripLineMaterial(sharedMats.stripSteel);
        const mats = Object.assign({}, sharedMats, { stripLine: stripLine.material });       // 帯鋼を色で見分ける材質（weldMarkKit.js）
        const root = new THREE.Group();
        root.name = 'CGL_Root';
        root.visible = false;
        scene.add(root);

        // 製品（GI/GA）で外観が変わる材質は、ライン内で1組だけ持つ
        const coat = { strip: mats.stripZinc.clone(), zone: mats.stripZinc.clone(), coil: mats.coilZinc.clone() };
        const exitMats = Object.assign({}, mats, { coilSteel: coat.coil });
        const ctx = {
            floor1Meshes: [], housingMeshes: [],
            entryRolls: [], processRolls: [], midRolls: [], spmRolls: [], tlRolls: [], exitRolls: [], loopRolls: [], bridles: [],
            mainStrips: [], upstreamStrips: [], coatMats: coat
        };
        const units = function (m, rolls, zone) { return Z.createLineUnits(root, m, { entryRolls: rolls, processRolls: rolls, bridles: ctx.bridles, zone: zone }); };
        ctx.unitsEntry = units(mats, ctx.entryRolls, 'entry');
        ctx.units = units(mats, ctx.processRolls, 'proc');
        ctx.unitsMid = units(mats, ctx.midRolls, 'mid');
        ctx.unitsExit = units(exitMats, ctx.exitRolls, 'exit');

        Z.buildCglFloor(root, mats, ctx);
        const ep = Z.buildCglEntry(root, mats, ctx);
        const cl = Z.buildCglCleaning(root, mats, ctx);
        const fu = Z.buildCglFurnace(root, mats, ctx);
        Z.buildCglFurnaceFrame(root, mats);
        Z.buildCglEntryBridge(root, mats);
        const ct = Z.buildCglCoating(root, mats, ctx);
        const fi = Z.buildCglFinishing(root, mats, ctx);
        const de = Z.buildCglDelivery(root, exitMats, ctx);
        Z.buildCglUtilities(root, mats, ctx);
        const guides = Z.buildCglStripGuides(root, mats, { proc: ctx.processRolls, mid: ctx.midRolls, exit: ctx.exitRolls });
        const fluid = Z.buildCglFluidPower(root, mats, fi.spmRolls.buU);
        const facility = Z.buildCglFacility(root, mats);
        const elec = Z.buildElecRooms(root, mats, 'cgl', L);
        const coilMeshes = [];
        root.traverse(function (o) { if (o.isMesh && o.material === coat.coil) coilMeshes.push(o); });

        function num(v, d) { const n = Number(v); return isFinite(n) ? n : d; }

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

        // ------------------------------------------------------------
        // コイル搬送
        // ------------------------------------------------------------
        const ES = L.ENTRY_STATIONS;
        const XS = L.OUT_STATIONS;
        const width = function (w) { return Math.max(0.3, Math.min(1.2, num(w, 1))); };
        const slideOf = function (s) { return Math.max(0, Math.min(1.8, num(s, 0))); };
        function setEntryCranePose(x, hoist, hasCoil, slide, w) {
            ep.crane.setPose(L.CARRIER_IN_X + (ES[0] - L.CARRIER_IN_X) * clamp01(x), clamp01(hoist), hasCoil, slideOf(slide));
            ep.crane.coil.group.scale.z = width(w);
        }
        function setExitCranePose(x, hoist, hasCoil, slide, w) {
            de.exitCrane.setPose(XS[3] + (L.CARRIER_OUT_X - XS[3]) * clamp01(x), clamp01(hoist), hasCoil, slideOf(slide));
            de.exitCrane.coil.group.scale.z = width(w);
        }
        function setEntryConveyor(phase, present, widths) {
            const f = CM.entryPhase(phase);
            CM.placeCoils(ep.wbCoils, ES, L.CONVEYOR_CY, L.COIL_R, ep.wb.pitch, ep.wb.set(f.lift, f.adv), f, present, widths, 0);
        }
        function setExitConveyor(phase, present, widths) {
            const f = CM.exitPhase(phase);
            CM.placeCoils(de.exitWbCoils, XS, L.CONVEYOR_CY, L.COIL_R, de.exitWb.pitch, de.exitWb.set(f.lift, f.adv), f, present, widths, 0);
        }
        /** シャトル台車。i=0:入側 1:出側、away 0=受渡し位置〜1=建屋外（建屋外では表示しない） */
        function setCarrierPose(i, away, hasCoil, w) {
            const c = i === 1 ? de.exitCarrier : ep.carrier;
            const k = clamp01(num(away, 0));
            const x0 = i === 1 ? L.CARRIER_OUT_X : L.CARRIER_IN_X;
            const x1 = i === 1 ? L.BUILDING.xMax + 1.6 : L.BUILDING.xMin - 1.6;
            c.setPose(x0 + (x1 - x0) * k, hasCoil, width(w));
            c.group.visible = k < 0.995;
        }
        function setBandCutterPose(act) {
            const c = clamp01(act);
            ep.cutterHead.position.y = ep.cutterHomeY - c * (ep.cutterHomeY - (L.CONVEYOR_CY + L.COIL_R + 0.44));
            ep.cutterWheel.rotation.z += c * 0.25;
        }

        // ------------------------------------------------------------
        // 帯鋼（板幅・板厚は溶接点の位置で切り替わる）
        // ------------------------------------------------------------
        const order = ctx.mainStrips;
        const indexOf = function (n) { return order.findIndex(function (s) { return s.mesh.name === n; }); };
        const tracker = Z.createStripTracker(root, { name: 'cgl_weld_mark', order: order, upstream: ctx.upstreamStrips, home: [L.WELDER_X, L.WELD_Y] });
        const iF = indexOf('cgl_strip_finish');
        const iD = indexOf('cgl_strip_delivery');
        // 溶接点の通過位置（帯鋼区間の番号＋割合）
        const weldStations = Object.freeze({
            welder: tracker.stationAt(0, L.WELDER_X, L.WELD_Y), looper: indexOf('cgl_strip_entry_looper') + 0.5, cleaning: indexOf('cgl_strip_cleaning') + 0.5,
            furnace: (indexOf('cgl_strip_furnace_1') + indexOf('cgl_strip_wet')) / 2, pot: indexOf('cgl_strip_wet') + 0.2, tower: indexOf('cgl_strip_tower') + 0.5,
            midLooper: indexOf('cgl_strip_mid_looper') + 0.5, spm: tracker.stationAt(iF, L.SPM_X, L.PASS_Y), leveler: tracker.stationAt(iF, L.TL_X, L.PASS_Y), exitLooper: indexOf('cgl_strip_exit_looper') + 0.5,
            trimmer: tracker.stationAt(iD, L.TRIMMER_X, L.EXIT_PASS_Y), inspect: iD + 0.55, shear: iD + 0.9995
        });
        const flowInfo = Object.assign({ reel: de.reelLengths }, Z.measureStripFlow(tracker, (function (m) { m[indexOf('cgl_strip_entry_looper')] = ep.entryLooper; m[indexOf('cgl_strip_mid_looper')] = fi.midLooper; m[indexOf('cgl_strip_exit_looper')] = fi.exitLooper; return m; })({})));
        /** u: 溶接点の位置（null=ライン内に無い）。up / down = { w, t, c } */
        function setWeldPosition(u, up, down, showMark, feed) {
            const p = tracker.setWeldPosition(u, up, down, showMark, false, feed);
            // 溶接点がその検出器の区間を通る間、表示灯が赤に変わる
            guides.wpd.forEach(function (d, i) { d.setDetect(Boolean(p) && Math.abs(u - guideAt[i][0]) < guideAt[i][1]); });
        }
        const WPD_NEAR = 1.6;                // 検出器の前後、この長さ(m)を溶接点が通る間、表示灯を赤にする
        const guideAt = guides.wpd.map(function (d) { const i = indexOf(d.stripName); return [tracker.stationAt(i, d.x, d.y), WPD_NEAR / tracker.lengthOf(i)]; });
        /** 帯鋼の色分けと溶接点の目印。めっき後の材質も、同じ頂点色で見分ける */
        const tintMats = [];
        root.traverse(function (o) { if (o.isMesh && o.geometry.attributes.color && /^cgl_strip_/.test(o.name) && o.material !== stripLine.material && tintMats.indexOf(o.material) < 0) tintMats.push(o.material); });
        function setStripEmphasis(on) {
            stripLine.setEmphasis(on);
            de.sampleTable.setColored(on);
            tracker.setEmphasis(on);
            tintMats.forEach(function (m) { m.vertexColors = Boolean(on); m.needsUpdate = true; });
            const p = product;
            product = -1;
            if (p >= 0) setProduct(p);
        }

        // ------------------------------------------------------------
        // 製品切替（GI/GA）
        // ------------------------------------------------------------
        const LOOK = {
            strip: [{ c: new THREE.Color(0xe9eef2), m: 0.90, r: 0.24 }, { c: new THREE.Color(0x7f8589), m: 0.38, r: 0.72 }],
            coil: [{ c: new THREE.Color(0xc9d0d6), m: 0.92, r: 0.20 }, { c: new THREE.Color(0x777c80), m: 0.42, r: 0.66 }]
        };
        function look(m, pair, k) {
            m.color.copy(pair[0].c).lerp(pair[1].c, k);
            m.metalness = pair[0].m + (pair[1].m - pair[0].m) * k;
            m.roughness = pair[0].r + (pair[1].r - pair[0].r) * k;
        }
        let product = -1;
        const TINT_BASE = new THREE.Color(0xffffff);
        /** 0=GI / 1=GA。合金化炉・移動冷却器の入替えと、めっき面の外観を同時に進める */
        function setProduct(p) {
            const v = clamp01(num(p, 0));
            ct.setProduct(v);
            if (Math.abs(v - product) < 1e-4) return;
            product = v;
            const k = clamp01((v - 0.85) / 0.15);
            look(coat.strip, LOOK.strip, k);
            look(coat.zone, LOOK.strip, k * 0.55);
            // 色分け中は、金属の映り込みを抑えて色を見やすくする
            if (tracker.getEmphasis()) [coat.strip, coat.zone].forEach(function (m) { m.color.lerp(TINT_BASE, 0.55); m.metalness = Math.min(m.metalness, 0.35); m.roughness = Math.max(m.roughness, 0.36); });
            coat.zone.emissive.setHex(0xff5a18);
            coat.zone.emissiveIntensity = 0.10 * k;
            coilMeshes.forEach(function (o) { look(Z.privateMaterial(o), LOOK.coil, k); });
        }

        // ------------------------------------------------------------
        // 連続運動（ロール回転・電解の泡・エアナイフ）
        // ------------------------------------------------------------
        let clock = 0;
        const dir = function (r) { return r.inverted ? 1 : -1; };
        /**
         * v: { entry, proc, mid, spm, tl, exit, post, belt2, snub1, snub2, lanes } いずれも周速(m/s)。
         * ルーパーのロールは、入側と出側の速度を位置に応じて按分した速度で回す。
         */
        function rotateRolls(dt, v) {
            const d = num(dt, 0);
            if (!(d > 0)) return;
            const s = { entry: num(v.entry, 0), proc: num(v.proc, 0), mid: num(v.mid, num(v.proc, 0)), exit: num(v.exit, 0) };
            const live = function (n) { return v.lanes && (v.lanes[n] === true || num(v.lanes[n], 0) !== 0); };
            if (s.entry || live(1) || live(2)) {
                ctx.entryRolls.forEach(function (r) {
                    if (r.lane && v.lanes && !v.lanes[r.lane]) return;
                    // 順番待ちの板を送るレーンは、入側とは別の速さ（数値）で回す
                    const own = r.lane && v.lanes && typeof v.lanes[r.lane] === 'number' ? num(v.lanes[r.lane], 0) : s.entry;
                    r.mesh.rotation.z += dir(r) * own / (r.coil ? Math.max(r.radius, r.coil.getRadius()) : r.radius) * d;
                });
            }
            if (s.proc) ctx.processRolls.forEach(function (r) { r.mesh.rotation.z += dir(r) * s.proc / r.radius * d; });
            // SPMとレベラーのロールは、使わない時は板に触れないので回らない
            [[ctx.midRolls, s.mid], [ctx.spmRolls, num(v.spm, s.mid)], [ctx.tlRolls, num(v.tl, s.mid)]].forEach(function (q) { if (q[1]) q[0].forEach(function (r) { r.mesh.rotation.z += dir(r) * q[1] / r.radius * d; }); });
            ctx.exitRolls.forEach(function (r) {
                const q = r.zone ? num(v[r.zone], 0) : s.exit;
                if (q) r.mesh.rotation.z += dir(r) * q / r.radius * d;
            });
            ctx.loopRolls.forEach(function (r) {
                const q = s[r.from] + (s[r.to] - s[r.from]) * r.k;
                if (q) r.mesh.rotation.z += dir(r) * q / r.radius * d;
            });
        }
        /** テンションリール i を周速 v で回す */
        function rotateReel(dt, i, v) {
            const s = num(v, 0) * num(dt, 0);
            if (!s) return;
            const u = de.reels[i ? 1 : 0];
            const r = Math.max(L.MANDREL_R, u.coil.getRadius());
            u.mandrel.group.rotation.z -= s / r;
            u.coil.mesh.rotation.z -= s / r;
            if (u.belt > 0.5) u.wrapper.advance(s);
        }
        /** active: 板が流れているか、spm: 調質圧延機が板を圧下しているか（省略時は、流れていれば圧下中） */
        function updateProcess(dt, active, spm) {
            const on = Boolean(active);
            clock += num(dt, 0);
            if (on) guides.cpc.forEach(function (c, i) { c.setSteer(0.6 * Math.sin(clock * 0.8 + i * 2.1) + 0.3 * Math.sin(clock * 2.1 + i)); });
            cl.updateBubbles(dt, on);
            cl.cleanFume.rotate(num(dt, 0), on);
            ct.knifeJets.forEach(function (j) { j.visible = on; });
            fi.spmSpray.forEach(function (j) { j.visible = on && spm !== false; });
            if (on) ct.gaugeHead.position.z = Math.sin(clock * 0.55) * 0.52;
        }

        setEntryCranePose(0, 1, false, 0);
        setExitCranePose(0, 1, false, 0);
        setEntryConveyor(0, [true, true, true]);
        setExitConveyor(1, [false, true, true, false]);
        setProduct(0);
        setStripEmphasis(true);
        updateProcess(0, false);

        Z.operatorRooms.addFiberRoutes(root, L, 'cgl');
        Z.addFieldPanels(root, L, 'cgl');
        return {
            fluid: fluid,
            root: root,
            facility: { roofGroup: facility.roofGroup, updateView: function (camera) { facility.updateView(camera); ctx.steelFrame.updateView(camera); } },
            layout: L,
            por1Ctrl: ep.por1Ctrl,
            porMagnets: ep.porMagnets,
            setPorMagnet: ep.setPorMagnet,
            por2Ctrl: ep.por2Ctrl,
            shear1: ep.shear1,
            shear2: ep.shear2,
            transferCoil: ep.transferCoil,
            transferNorm: ep.reelNorm,
            carCoils: ep.carCoils,
            carTouch: ep.carTouch,
            wbCoils: ep.wbCoils,
            setEntryCranePose: setEntryCranePose,
            setEntryConveyor: setEntryConveyor,
            setBandCutterPose: setBandCutterPose,
            setTransferPose: ep.setTransfer,
            setCarPose: ep.setCarPose,
            setReelStrip: ep.setReelStrip,
            setLaneStrips: ep.setLaneStrips,
            setLaneScale: ep.setLaneScale,
            setWelder: ep.setWelder,
            entryLooper: ep.entryLooper,
            midLooper: fi.midLooper,
            exitLooper: fi.exitLooper,
            setLeveler: fi.setLeveler, getLeveler: fi.getLeveler,
            setProduct: setProduct,
            getProductPose: ct.getProductPose,
            setSpmGap: fi.setSpmGap,
            setRollChanger: fi.setRollChanger,
            setRollChangerMirrored: fi.setRollChangerMirrored,
            spmRolls: fi.spmRolls,
            flowInfo: flowInfo, setAheadWeld: tracker.setAheadWeld, aheadWeldMark: tracker.aheadMark.group,
            weldStations: weldStations, weldTravel: tracker.weldTravel, setWeldPosition: setWeldPosition, getWeldPosition: tracker.getWeldPosition,
            getWeldPoint: tracker.getWeldPoint, weldMark: tracker.mark.group,
            setStripEmphasis: setStripEmphasis, getStripEmphasis: tracker.getEmphasis,
            laneMarks: ep.laneMarks, weldGap: ep.weldGap, photoCells: ep.photoCells, entryTables: ep.entryTables, setEntryGap: ep.setEntryGap, setWeldLoops: ep.setWeldLoops,
            guides: guides,
            exitShear: de.exitShear,
            sampleTable: de.sampleTable,
            setGate: de.setGate,
            setExitPinch: de.setExitPinch,
            reels: de.reels,
            setReelLine: de.setReelLine,
            setTailLook: de.setTailLook,
            exitTransfer: de.exitTransfer,
            exitWbCoils: de.exitWbCoils,
            setExitConveyor: setExitConveyor,
            setExitCranePose: setExitCranePose,
            setCarrierPose: setCarrierPose,
            carriers: [ep.carrier, de.exitCarrier],
            cranes: [ep.crane, de.exitCrane],
            rotateRolls: rotateRolls,
            bridles: ctx.bridles,
            setBridleSnubs: function (v) { Z.sequenceKit.setBridleSnubs(ctx.bridles, v); },
            rotateReel: rotateReel,
            updateProcess: updateProcess,
            furnaceTempAt: fu.furnaceTempAt,
            setHousingTransparent: function (flag) { setTransparent(ctx.housingMeshes, flag, 0.20); },
            setFloor1Transparent: function (flag) { setTransparent(ctx.floor1Meshes, flag, 0.22); },
            setElecWallTransparent: elec.setWallTransparent,
            elec: elec
        };
    }

    global.ZRM.buildCglLine = buildCglLine;
})(window);
