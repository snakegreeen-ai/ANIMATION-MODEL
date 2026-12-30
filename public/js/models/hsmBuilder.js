/**
 * V11 熱延ライン 3Dモデル統合ビルダー
 * 床・加熱炉・粗圧延・仕上圧延・冷却と巻取り・建屋・電気室を組み立て、動作制御用の関数を公開する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildHsmLine(scene, mats) {
        const Z = global.ZRM;
        const L = Z.HSM_LAYOUT;
        Z.addHotMaterials(mats);
        const root = new THREE.Group();
        root.name = 'HSM_Root';
        root.visible = false;
        scene.add(root);
        const ctx = { floor1Meshes: [], housingMeshes: [] };

        Z.buildHsmFloor(root, mats, ctx);
        const furnace = Z.buildHsmFurnace(root, mats, ctx);
        const rough = Z.buildHsmRoughing(root, mats, ctx);
        const finish = Z.buildHsmFinishing(root, mats, ctx);
        const coiler = Z.buildHsmCoilers(root, mats, ctx);
        Z.buildHsmCoilerGallery(root, mats);
        Z.buildHsmMillDress(root, mats, ctx, rough, finish);
        const fluid = Z.buildHsmFluidPower(root, mats, rough, finish);
        const facility = Z.buildHsmFacility(root, mats);
        const elec = Z.buildElecRooms(root, mats, 'hsm', L);

        // ------------------------------------------------------------
        // 圧延中の鋼（粗バー2本・スタンド間の帯鋼・冷却テーブル上の帯鋼）
        // ------------------------------------------------------------
        const T = L.TABLE_Y;
        const GLOW = 1.55;                                  // 板の光の強調
        const shownT = Z.shownThickness;                    // 見た目の板厚（薄い板ほど厚めに描く）
        const ZONE_TEMP = [890, 880, 850, 800, 750, 700, 650, 620, 600];
        const RUN_T = shownT(L.PASSES.f[6]);
        const halo = function () { const q = Z.createHeatHalo(); root.add(q.group); return q; };
        const hot = function (t, shaped) { const b = Z.createHotBar(t, GLOW, shaped); Z.tagEquipment(b.mesh, 'hsm_strip'); root.add(b.mesh); return b; };
        const bars = [hot(1200, true), hot(1150, true)];
        const zones = [47.0, 50.4, 53.4, 58.0, 62.7, 67.3, 72.0, 76.6, 100].map(function (x, i) { return { x0: x, bar: hot(ZONE_TEMP[i]), halo: halo() }; });
        const barHalos = [halo(), halo()];
        const gaps = L.PASSES.f.slice(0, 6).map(function (h, i) {
            const shown = shownT(h);
            const s = Z.createStrip(Object.assign({}, mats, { stripSteel: Z.makeHotMaterial(1010 - i * 20, GLOW) }), 40, shown, L.SLAB_W);
            s.mesh.userData.selfLit = s.mesh.userData.noCull = true;
            s.mesh.name = 'hsm_strip_f' + (i + 1);
            s.mesh.visible = false;
            Z.tagEquipment(s.mesh, 'hsm_strip');
            root.add(s.mesh);
            return { s: s, h: shown, halo: halo(), temp: 1010 - i * 20 };
        });
        /** スタンド i と i+1 の間の帯鋼。a〜b（0〜1）の範囲だけを表示、k はルーパーの上げ量 */
        function setGapStrip(i, a, b, k) {
            const g = gaps[i];
            const on = b - a > 0.01;
            const lp = finish.setLooper(i, k);
            g.s.mesh.visible = on;
            if (!on) { g.halo.hide(); return; }
            const y = T + g.h / 2;
            const x0 = L.STAND_X[i];
            const x1 = L.STAND_X[i + 1];
            const list = [Z.stripPoint(x0, y)];
            if (lp[1] + 0.095 > T + 0.002) list.push(Z.stripRoll(lp[0], lp[1], 0.095 + g.h / 2, -1));
            list.push(Z.stripPoint(x1, y));
            let path = Z.solveStripPath(list);
            if (b < 0.999) path = Z.trimStripPath(path, b);
            else if (a > 0.001) path = Z.trimStripPath(path.slice().reverse(), 1 - a).reverse();
            g.s.setPoints(path);
            g.halo.set(x0 + (x1 - x0) * a, x0 + (x1 - x0) * b, y + 0.04 * k, g.h, L.SLAB_W, g.temp);
        }
        /** 仕上圧延機を出てからピンチロール xe までの帯鋼 */
        function setRunout(x0, x1, xe) {
            zones.forEach(function (z, i) {
                const end = i + 1 < zones.length ? zones[i + 1].x0 : z.x0;
                const a = Math.max(z.x0, x0);
                const b = Math.min(end, x1, xe);
                if (b - a > 0.01) { z.bar.set(a, b, T, RUN_T, L.SLAB_W, 0); z.halo.set(a, b, T + RUN_T / 2, RUN_T, L.SLAB_W, ZONE_TEMP[i]); } else { z.bar.hide(); z.halo.hide(); }
            });
        }

        /** 圧延材 i（粗バー）を x0〜x1 に置く。h は実際の板厚、描く厚さは shownThickness で決める。n0・n1 は両端の舌形の長さ */
        function setBar(i, x0, x1, h, temp, n0, n1) {
            const s = shownT(h);
            bars[i].set(x0, x1, T, s, L.SLAB_W, 0, n0, n1);
            bars[i].setTemp(temp);
            barHalos[i].set(x0, x1, T + s / 2, s, L.SLAB_W, temp);
        }
        function hideBar(i) { bars[i].hide(); barHalos[i].hide(); }
        // 板が周りの機械を赤く照らす光。画面の注視点にいちばん近い所へ置く
        const glow = { spans: [], at: [0, 0, 0, 0] };
        /** spans=[[x0, x1, 温度], …] */
        function setGlow(spans) { glow.spans = spans; }
        function getGlow(x) {
            let best = null;
            glow.spans.forEach(function (s) {
                const q = Math.max(s[0], Math.min(s[1], x));
                const d = Math.abs(q - x);
                if (!best || d < best[1]) best = [q, d, s[2]];
            });
            const power = best ? Math.max(0, Math.min(1, (best[2] - 520) / 600)) : 0;
            glow.at = [best ? best[0] : 0, T + 0.75, 0, power * 3.2];
            return glow.at;
        }

        // 今圧延している1本（炉から出すスラブ〜粗バー）の中心。「工程を追う」で、板そのものを追うために使う
        let stock = null;
        function setStock(x, y, z) { stock = isFinite(x + y + z) ? [x, y, z] : null; }

        const transparent = Z.setMeshesTransparent;
        Z.operatorRooms.addFiberRoutes(root, L, 'hsm');
        Z.addFieldPanels(root, L, 'hsm');
        return {
            setStock: setStock, getStock: function () { return stock; },
            fluid: fluid,
            root: root,
            layout: L,
            facility: { updateView: function (camera) { facility.updateView(camera); ctx.steelFrame.updateView(camera); } },
            furnace: furnace, rough: rough, finish: finish, coiler: coiler,
            bars: bars, setBar: setBar, hideBar: hideBar, setGlow: setGlow, getGlow: getGlow, setGapStrip: setGapStrip, setRunout: setRunout,
            setHousingTransparent: function (flag) { transparent(ctx.housingMeshes, flag, 0.20); },
            setFloor1Transparent: function (flag) { transparent(ctx.floor1Meshes, flag, 0.22); },
            setElecWallTransparent: elec.setWallTransparent,
            elec: elec
        };
    }

    global.ZRM.buildHsmLine = buildHsmLine;
})(window);
