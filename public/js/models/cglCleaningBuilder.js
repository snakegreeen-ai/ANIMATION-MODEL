/**
 * V7 CGL 洗浄部ビルダー（炉の前処理）
 * アルカリ浸漬槽 → #1ブラシスクラバー → アルカリ電解槽（2往復・電極板） → #2ブラシスクラバー → リンス槽 → 熱風ドライヤー
 * 槽の操作側はのぞき窓とし、槽内のロール・電極・帯鋼が見える。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 2段階で向きを変える方向転換ロール。kind: 'rd'右→下 / 'ur'上→右 / 'ru'右→上 / 'dr'下→右 */
    function createCornerSet(root, mats, registry, name) {
        const Z = global.ZRM;
        const HT = Z.CGL_LAYOUT.HT;
        const g = new THREE.Group();
        const f = new THREE.Group();
        g.name = name;
        return {
            add: function (kind, x, y, floorY, radius) {
                const r = radius || 0.24;
                const c = r + HT;
                const cx = (kind === 'rd' || kind === 'ru') ? x - c : x + c;
                const up = kind === 'rd' || kind === 'ur';
                const cy = up ? y - c : y + c;
                registry.push({ mesh: Z.addLineRoll(g, f, mats, cx, cy, r, { len: 1.44, bearingZ: 0.86 }), radius: r, inverted: !up });
                if (isFinite(floorY)) {
                    const h = Math.max(0.08, cy - 0.12 - floorY);
                    [-0.86, 0.86].forEach(function (z) { f.add(Z.makeBox(0.24, h, 0.12, mats.industrialGreenSteel, cx, floorY + h / 2, z), Z.makeBox(0.42, 0.05, 0.30, mats.darkSteel, cx, floorY + 0.025, z)); });
                }
                return Z.stripRoll(cx, cy, c, up ? -1 : 1);
            },
            finish: function (id) {
                Z.compactGroup(f);
                g.add(f);
                if (id) Z.tagEquipment(g, id);
                root.add(g);
            }
        };
    }

    function buildCglCleaning(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const U = ctx.units;
        const HT = L.HT;
        const HD = L.HEARTH_PITCH;
        const DY = L.DECK_PASS_Y;
        const DF = L.DECK_Y;
        const reg = ctx.processRolls;
        const SR = L.HEARTH_R;

        const br2 = U.buildBridleUnit(L.BRIDLES.b2, L.WELD_Y, 0, 'cgl_bridle2');
        const br3 = U.buildBridleUnit(L.BRIDLES.b3, DY, DF, 'cgl_bridle3');
        const corners = createCornerSet(root, mats, reg, 'cgl_clean_corners');
        const items = [P(L.LOOPERS.entry.x1 + 1.35, L.WELD_Y)].concat(br2, [corners.add('ru', L.RISER1_X, L.WELD_Y, 0), corners.add('ur', L.RISER1_X, DY, DF)]);

        /** 絞りロール対（ゴム）と昇降架台 */
        function wringer(g, f, x) {
            [[-0.137, false], [0.137, true]].forEach(function (r) {
                const m = zroll(0.13, 1.46, mats.rubberBelt, x, DY + r[0], 0, 26);
                g.add(m);
                reg.push({ mesh: m, radius: 0.13, inverted: r[1] });
            });
            [-0.90, 0.90].forEach(function (z) {
                f.add(box(0.22, 1.30, 0.13, mats.frpTank, x, DF + 0.68, z), box(0.15, 0.36, 0.16, mats.darkSteel, x, DY, z * 0.985), post(0.055, 0.26, mats.safetyOrange, x, DF + 1.46, z, 18), post(0.03, 0.16, mats.galvSteel, x, DF + 1.28, z, 12));
            });
        }

        /**
         * 縦型の浸漬槽。xs: 最初の下降ストランド、passes: 往復数。
         * 下部シンクロール・上部折返しロール・液面・のぞき窓を持つ。
         */
        function verticalTank(id, label, xs, passes, liquid) {
            const g = new THREE.Group();
            const f = new THREE.Group();
            const xe = xs + HD * (passes * 2 - 1);
            const x0 = xs - 0.50;
            const x1 = xe + 0.50;
            const cx = (x0 + x1) / 2;
            const w = x1 - x0;
            const yb = 0.42;
            const top = DF - 0.10;
            const h = top - yb;
            const sinkY = yb + 0.72;
            items.push(corners.add('rd', xs, DY, DF));
            for (let k = 0; k < passes; k++) {
                const sx = xs + HD * (2 * k + 0.5);
                const s = Z.addLineRoll(g, f, mats, sx, sinkY, SR, { len: 1.46, mat: mats.rubberBelt, bearingZ: 0.86 });
                reg.push({ mesh: s, radius: SR, inverted: true });
                items.push(RL(sx, sinkY, SR + HT, 1));
                if (k < passes - 1) {
                    const tx = sx + HD;
                    const t = Z.addLineRoll(g, f, mats, tx, DY - SR - HT, SR, { len: 1.46, bearingZ: 0.86 });
                    reg.push({ mesh: t, radius: SR });
                    items.push(RL(tx, DY - SR - HT, SR + HT, -1));
                    [-0.86, 0.86].forEach(function (z) { f.add(box(0.26, DY - SR - 0.15 - top, 0.14, mats.industrialGreenSteel, tx, (DY - SR - 0.15 + top) / 2, z)); });
                }
            }
            items.push(corners.add('ur', xe, DY, DF));
            // 槽体：底・背面・両側面・操作側の枠（のぞき窓付き）
            f.add(box(w, 0.10, 2.02, mats.frpTank, cx, yb - 0.05, 0), box(w, h, 0.08, mats.frpTank, cx, yb + h / 2, -0.99));
            [x0 + 0.04, x1 - 0.04].forEach(function (x) { f.add(box(0.08, h, 1.94, mats.frpTank, x, yb + h / 2, 0)); });
            f.add(box(w, 0.42, 0.08, mats.frpTank, cx, yb + 0.21, 0.99), box(w, 0.22, 0.08, mats.frpTank, cx, top - 0.11, 0.99));
            const nW = Math.max(1, Math.round(w / 1.3));
            for (let i = 0; i <= nW; i++) f.add(box(0.12, h, 0.10, mats.frpTank, x0 + 0.06 + (w - 0.12) / nW * i, yb + h / 2, 0.99));
            // 外周補強・脚・縁の幕板
            [yb + 0.9, yb + 2.0].forEach(function (y) { f.add(box(w + 0.10, 0.10, 0.09, mats.industrialGreenSteel, cx, y, -1.07)); [x0 - 0.04, x1 + 0.04].forEach(function (x) { f.add(box(0.08, 0.10, 2.10, mats.industrialGreenSteel, x, y, 0)); }); });
            [x0 + 0.18, x1 - 0.18].forEach(function (x) { [-0.80, 0.80].forEach(function (z) { f.add(box(0.20, yb - 0.10, 0.20, mats.darkSteel, x, (yb - 0.10) / 2, z)); }); });
            // 循環配管（操作側下部）・弁・レベル計
            f.add(xroll(0.07, w + 0.5, mats.waterPipe, cx, 0.30, 1.32, 18));
            [x0 + 0.4, x1 - 0.4].forEach(function (x) { f.add(Z.makeCylinderBetween([x, 0.30, 1.32], [x, yb + 0.22, 1.04], 0.045, mats.waterPipe, 12)); });
            const v = Z.makeValveAssembly(0.62, mats.waterPipe, mats.ledRed);
            v.position.set(cx, 0.34, 1.32);
            f.add(v, post(0.022, h - 0.7, mats.glassPanel, x1 - 0.12, yb + h / 2, 1.08, 10));
            f.add(box(Math.min(1.5, w - 0.3), 0.26, 0.015, Z.makeSignMaterial([label], '#f4f6f8', '#1f3a5a', 1.5, 0.26), cx, top - 0.11, 1.04));
            const glass = box(w - 0.24, h - 0.64, 0.03, mats.furnaceGlass, cx, yb + 0.42 + (h - 0.64) / 2, 0.985);
            const lq = box(w - 0.18, 2.55, 1.88, liquid, cx, yb + 0.02 + 1.275, 0);
            lq.userData.noShadow = glass.userData.noShadow = true;
            g.add(glass, lq);
            return { g: g, f: f, x0: x0, x1: x1, cx: cx, yb: yb, top: top, sinkY: sinkY, done: function () { Z.compactGroup(f); g.add(f); Z.tagEquipment(g, id); root.add(g); } };
        }

        /** ブラシスクラバー（上下ブラシ＋受けロール2組・スプレー管・のぞき窓） */
        function brushUnit(cx, label) {
            const g = new THREE.Group();
            const f = new THREE.Group();
            [-1.10, 1.10].forEach(function (d) { wringer(g, f, cx + d); });
            [[-0.42, 1], [0.42, -1]].forEach(function (u) {
                const x = cx + u[0];
                const s = u[1];
                const b = zroll(0.165, 1.40, mats.brushRoll, x, DY + s * 0.170, 0, 30);
                const k = zroll(0.115, 1.42, mats.chromeRoll, x, DY - s * 0.122, 0, 26);
                Z.addRollRotationMark(b, 0.14, 0.71, mats.safetyOrange);
                g.add(b, k);
                // ブラシは帯鋼に逆らって速く回る
                reg.push({ mesh: b, radius: -0.045, inverted: s > 0 }, { mesh: k, radius: 0.115, inverted: s < 0 });
                f.add(zroll(0.05, 1.72, mats.galvSteel, x, DY + s * 0.170, 0, 14));
                const m = Z.makeCoolingMotor(0.13, 0.34, mats.motorBody, mats.darkSteel);
                m.position.set(x, DY + s * 0.170, -1.36);
                f.add(m, box(0.28, 0.30, 0.12, mats.frameBlue, x, DY + s * 0.170, -1.12));
                [-0.26, 0.26].forEach(function (dx) {
                    f.add(zroll(0.028, 1.50, mats.waterPipe, x + dx, DY + s * 0.27, 0, 12));
                    for (let z = -0.55; z <= 0.56; z += 0.22) f.add(post(0.010, 0.05, mats.brass, x + dx * 0.9, DY + s * 0.235, z, 8));
                });
            });
            // 筐体（背面・天井・枠）と受け皿
            f.add(box(1.74, 1.10, 0.06, mats.frpTank, cx, DY + 0.02, -0.96), box(1.74, 0.06, 1.94, mats.frpTank, cx, DY + 0.60, 0), box(1.80, 0.20, 1.96, mats.frpTank, cx, DF + 0.12, 0));
            [-0.84, 0.84].forEach(function (d) { f.add(box(0.06, 0.34, 1.94, mats.frpTank, cx + d, DY + 0.42, 0), box(0.06, 0.30, 1.94, mats.frpTank, cx + d, DF + 0.33, 0), box(0.10, 1.20, 0.10, mats.frpTank, cx + d, DY + 0.02, 0.95)); });
            f.add(box(1.74, 0.10, 0.10, mats.frpTank, cx, DY + 0.58, 0.95), box(0.9, 0.18, 0.015, Z.makeSignMaterial([label], '#f4f6f8', '#1f3a5a', 0.9, 0.18), cx, DY + 0.70, 0.97), box(0.9, 0.10, 0.02, mats.frpTank, cx, DY + 0.66, 0.955));
            const gl = box(1.60, 1.02, 0.025, mats.furnaceGlass, cx, DY + 0.02, 0.95);
            gl.userData.noShadow = true;
            Z.compactGroup(f);
            g.add(f, gl);
            Z.tagEquipment(g, 'cgl_brush');
            root.add(g);
        }

        // ------------------------------------------------------------
        // アルカリ浸漬槽
        // ------------------------------------------------------------
        const dip = verticalTank('cgl_alkali_dip', 'アルカリ浸漬槽', L.DIP_X, 1, mats.liquidAlkali);
        dip.done();
        brushUnit(L.BRUSH_X[0], '#1 ブラシスクラバー');

        // ------------------------------------------------------------
        // アルカリ電解槽（帯鋼を挟む電極板・導電母線・整流器）
        // ------------------------------------------------------------
        const cell = verticalTank('cgl_electrolytic', 'アルカリ電解槽', L.CELL_X, 2, mats.liquidAlkali);
        const bubbles = [];
        for (let k = 0; k < 4; k++) {
            const x = L.CELL_X + HD * k;
            const ey = cell.yb + 1.95;
            [-0.15, 0.15].forEach(function (dx) {
                cell.f.add(box(0.028, 1.45, 1.36, mats.darkSteel, x + dx, ey, 0));
                for (let i = -2; i <= 2; i++) cell.f.add(box(0.012, 1.45, 0.02, mats.galvSteel, x + dx + Math.sign(dx) * 0.018, ey, i * 0.30));
                [-0.60, 0.60].forEach(function (z) { cell.f.add(box(0.04, 0.10, 0.10, mats.lineWhite, x + dx, ey - 0.76, z)); });   // 絶縁支持
                cell.f.add(box(0.035, 0.06, 0.55, mats.copper, x + dx, ey + 0.55, -0.92));
            });
        }
        [0.36, 0.50].forEach(function (d, i) { cell.f.add(box(HD * 3 + 1.0, 0.12, 0.03, mats.copper, cell.cx, cell.yb + 2.50, -1.12 - d * 0.35 + (i ? 0.02 : 0))); });
        for (let i = 0; i < 2; i++) {
            const c = Z.makeControlBox(1.35, 2.0, 0.9, mats, mats.ledGreen);
            c.position.set(cell.cx - 0.75 + i * 1.5, 0, -3.9);
            c.rotation.y = Math.PI;
            cell.f.add(c, Z.makeCylinderBetween([cell.cx - 0.75 + i * 1.5, 2.05, -3.8], [cell.cx - 0.75 + i * 1.5, cell.yb + 2.50, -1.30], 0.05, mats.copper, 12));
        }
        cell.f.add(box(1.1, 0.40, 0.02, Z.makeSignMaterial(['高電流注意'], '#f2c21a', '#1a1a1a', 1.1, 0.40), cell.cx, 1.5, -4.37));
        // 電解で生じる水素の細かい泡
        const bGeo = new THREE.SphereGeometry(0.016, 6, 5);
        const bMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
        for (let k = 0; k < 4; k++) {
            const im = new THREE.InstancedMesh(bGeo, bMat, 26);
            im.frustumCulled = false;
            im.userData.noShadow = true;
            cell.g.add(im);
            bubbles.push({ im: im, x: L.CELL_X + HD * k });
        }
        cell.done();
        const m4 = new THREE.Matrix4();
        let bubbleT = 0;
        function updateBubbles(dt, on) {
            bubbles.forEach(function (b, k) {
                b.im.visible = Boolean(on);
                if (!on) return;
                for (let i = 0; i < 26; i++) {
                    const ph = (bubbleT * 0.55 + i * 0.618 + k * 0.13) % 1;
                    m4.makeTranslation(b.x + (i % 2 ? 0.075 : -0.075), cell.yb + 1.25 + ph * 1.35, -0.60 + ((i * 7) % 26) / 26 * 1.2);
                    b.im.setMatrixAt(i, m4);
                }
                b.im.instanceMatrix.needsUpdate = true;
            });
            if (on) bubbleT += Math.min(0.2, dt || 0);
        }
        updateBubbles(0, false);

        brushUnit(L.BRUSH_X[1], '#2 ブラシスクラバー');

        // ------------------------------------------------------------
        // リンス槽（向流3段スプレー）・熱風ドライヤー
        // ------------------------------------------------------------
        const rg = new THREE.Group();
        const rf = new THREE.Group();
        const rx = L.RINSE_X;
        const rl = 2.90;
        rf.add(box(rl, 0.62, 1.94, mats.frpTank, rx, DF + 0.33, 0), box(rl + 0.06, 0.06, 2.04, mats.industrialGreenSteel, rx, DF + 0.64, 0));
        for (let k = 0; k < 3; k++) {
            const x = rx - rl / 2 + rl / 6 * (2 * k + 1);
            const lid = Z.makePlate([[-0.96, 0], [0.96, 0], [0.78, 0.26], [-0.78, 0.26]], rl / 3 - 0.05, mats.frpTank, 0, 0, 0);
            lid.rotation.y = Math.PI / 2;
            lid.position.set(x, DY + 0.24, 0);
            rf.add(lid, box(0.05, 0.05, 1.3, mats.galvSteel, x, DY + 0.52, 0));
            [-0.94, 0.94].forEach(function (z) { rf.add(box(rl / 3 - 0.05, 0.30, 0.05, z > 0 ? mats.glassPanel : mats.frpTank, x, DY + 0.09, z)); });
            [1, -1].forEach(function (s) { rf.add(zroll(0.030, 1.86, mats.waterPipe, x, DY + s * 0.17, 0, 12)); for (let z = -0.55; z <= 0.56; z += 0.22) rf.add(post(0.010, 0.05, mats.brass, x, DY + s * 0.13, z, 8)); });
            rf.add(Z.makeCylinderBetween([x, DY + 0.17, -0.93], [x, DY + 0.17, -1.30], 0.03, mats.waterPipe, 10));
        }
        rf.add(xroll(0.06, rl, mats.waterPipe, rx, DY + 0.17, -1.32, 18), box(1.2, 0.24, 0.015, Z.makeSignMaterial(['リンス槽 (3段)'], '#f4f6f8', '#1f3a5a', 1.2, 0.24), rx, DF + 0.33, 0.98));
        [rx - rl / 2 - 0.20, rx + rl / 2 + 0.20].forEach(function (x) { wringer(rg, rf, x); });
        Z.compactGroup(rf);
        rg.add(rf);
        Z.tagEquipment(rg, 'cgl_rinse');
        root.add(rg);

        const dg = new THREE.Group();
        const dx = L.DRYER_X;
        [-1, 1].forEach(function (s) { dg.add(box(1.60, 0.42, 1.86, mats.safetyOrange, dx, DY + s * 0.35, 0), box(1.64, 0.05, 1.90, mats.galvSteel, dx, DY + s * 0.58, 0), box(1.50, 0.10, 0.14, mats.darkSteel, dx, DY, s * 0.88)); });
        [-0.70, 0.70].forEach(function (d) { [-0.85, 0.85].forEach(function (z) { dg.add(box(0.12, 0.20, 0.12, mats.darkSteel, dx + d, DF + 0.06, z)); }); });
        dg.add(Z.makePipeRun([[dx, DY + 0.58, -0.5], [dx, DY + 1.25, -0.5], [dx, DY + 1.25, -2.0], [dx, DF + 0.85, -2.0]], 0.17, mats.exhaustDuct), box(0.9, 0.8, 0.8, mats.frameTeal, dx, DF + 0.45, -2.0), zroll(0.30, 0.14, mats.frameTeal, dx, DF + 0.45, -1.54, 30));
        const dm = Z.makeCoolingMotor(0.16, 0.34, mats.motorBody, mats.darkSteel);
        dm.rotation.y = Math.PI / 2;
        dm.position.set(dx + 0.72, DF + 0.45, -2.0);
        dg.add(dm);
        Z.compactGroup(dg);
        Z.tagEquipment(dg, 'cgl_dryer');
        root.add(dg);

        // 槽上の排気（ミスト）
        const fume = U.buildFumeFanUnit({
            x0: L.DIP_X - 0.6, x1: L.RINSE_X + 1.6, y: 6.5, z: -2.05, fanX: -1.2, id: 'cgl_clean_fume',
            branches: [[L.DIP_X + 0.4, DF + 0.10, -1.35], [L.BRUSH_X[0], DY + 0.62, -0.60], [L.CELL_X + 1.22, DF + 0.10, -1.35], [L.BRUSH_X[1], DY + 0.62, -0.60], [L.RINSE_X, DY + 0.50, -0.55]],
            out: [[-0.76, 8.9, -2.05], [-0.76, 8.9, -10.4], [-0.76, 6.6, -10.4]]
        });
        const hs = new THREE.Group();
        [-9.6, -5.2, 0.2, 5.6].forEach(function (x) { hs.add(box(0.14, 6.12 - DF, 0.14, mats.structureSteel, x, (6.12 + DF) / 2, -2.42), box(0.12, 0.12, 0.80, mats.structureSteel, x, 6.08, -2.08)); });
        [-2.2, -0.2].forEach(function (x) { hs.add(box(0.12, 0.9, 0.12, mats.structureSteel, x, 6.60, -2.42)); });
        Z.finishDetail(root, hs, 'cgl_clean_fume');

        corners.finish();
        const xFur = L.FURNACE_ZONES[0].x0 - 0.95;
        const strip = Z.createStrip(mats, 420);
        strip.mesh.name = 'cgl_strip_cleaning';
        strip.setPoints(Z.solveStripPath(items.concat(br3, [P(xFur, DY)])));
        root.add(strip.mesh);
        ctx.mainStrips.push(strip);

        return { updateBubbles: updateBubbles, cleanFume: fume };
    }

    global.ZRM.createCornerSet = createCornerSet;
    global.ZRM.buildCglCleaning = buildCglCleaning;
})(window);
