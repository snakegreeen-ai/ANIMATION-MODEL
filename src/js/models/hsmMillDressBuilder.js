/**
 * V16 熱延圧延機の外まわり（公開されている実物写真と見比べて作り込んだもの）
 * 仕上圧延機：操作側に張り出す歩廊、ハウジング前面の縦配管・端子箱・弁、溝付きの鋼板の床
 * 粗圧延機：操作側の歩廊と階段、頂部の点検床、機側の盤と柵
 * 寸法は写真からの目測によるモデル値
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const FINISH = Object.freeze({ y: 3.42, z0: 1.80, z1: 2.66, half: 1.90 });      // 歩廊の高さ・奥行・スタンド中心からの片側の長さ
    const ROUGH = Object.freeze({ y1: 2.75, y2: 3.00, z0: 1.93, z1: 2.78, xa: -1.55, xb: 2.20 });
    // ハウジング前面の縦配管：[中心からの距離, 半径, 材質の名前]。歩廊の腕（1.03）を避けて並べる
    const RISERS = Object.freeze([[0.79, 0.024, 'galvSteel'], [0.86, 0.030, 'darkSteel'], [0.94, 0.024, 'galvSteel'], [1.12, 0.034, 'galvSteel'], [1.20, 0.022, 'waterPipe']]);

    /** 透過の切替を、この設備だけに効かせるための材質の写し */
    function ownMaterials(mats) {
        const out = Object.assign({}, mats);
        ['safetyYellow', 'checkerPlate', 'galvSteel', 'darkSteel', 'waterPipe', 'panelPaint', 'plantSteel'].forEach(function (k) { if (mats[k]) out[k] = mats[k].clone(); });
        return out;
    }

    /** 圧延機前の床：継ぎ目のある厚鋼板と、台車のレールを通す溝 */
    function platedFloor(g, mats, x0, x1, z0, z1, slots) {
        const n = Math.max(1, Math.round((x1 - x0) / 2.75));
        const w = (x1 - x0) / n;
        const m = Math.max(1, Math.round((z1 - z0) / 1.9));
        const d = (z1 - z0) / m;
        g.add(Z.makeBox(x1 - x0, 0.008, z1 - z0, mats.darkSteel, (x0 + x1) / 2, 0.005, (z0 + z1) / 2));
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
            g.add(Z.makeBox(w - 0.03, 0.010, d - 0.03, (i * 3 + j * 5) % 4 === 1 ? mats.millPlateDark : mats.millPlate, x0 + w * (i + 0.5), 0.010, z0 + d * (j + 0.5)));
        }
        slots.forEach(function (x) { g.add(Z.makeBox(0.09, 0.006, z1 - z0 - 0.3, mats.darkSteel, x, 0.017, (z0 + z1) / 2)); });
        [z0, z1].forEach(function (z) { g.add(Z.makeBox(x1 - x0, 0.012, 0.09, mats.safetyYellow, (x0 + x1) / 2, 0.013, z)); });
    }

    // 粗圧延機は 0.92 m の位置を冷却水の管が横切るため、その2本を省く
    const ROUGH_RISERS = RISERS.filter(function (r) { return r[0] < 0.82 || r[0] > 1.0; });

    /** ハウジング前面を埋める縦配管・押え金具・端子箱・弁（スタンド1基分） */
    function dressFront(g, m, x, zf, y1, risers) {
        [-1, 1].forEach(function (s) {
            (risers || RISERS).forEach(function (r, i) { g.add(Z.makeCylinderBetween([x + s * r[0], 0.10 + (i % 3) * 0.16, zf + 0.055], [x + s * r[0], y1 - (i % 2) * 0.22, zf + 0.055], r[1], m[r[2]], 8)); });
            for (let y = 0.62; y < y1 - 0.2; y += 0.68) g.add(Z.makeBox(0.50, 0.045, 0.03, m.darkSteel, x + s * 1.0, y, zf + 0.10));
            g.add(Z.makeBox(0.26, 0.36, 0.14, m.panelPaint, x + s * 1.03, 2.25, zf + 0.17), Z.makeBox(0.18, 0.24, 0.12, m.panelPaint, x + s * 0.90, 1.62, zf + 0.16));
            // 足元の弁（青い丸ハンドル）と床へ下りる管
            g.add(Z.makeZRoll(0.105, 0.05, m.waterPipe, x + s * 0.98, 0.40, zf + 0.24, 18), Z.makeZRoll(0.030, 0.18, m.galvSteel, x + s * 0.98, 0.40, zf + 0.15, 10));
        });
    }

    function buildHsmMillDress(root, mats, ctx, rough, finish) {
        const L = Z.HSM_LAYOUT;
        const S = L.STAND_X;
        const box = Z.makeBox;
        mats.millPlate = mats.plantSteel.clone();
        mats.millPlate.color.set('#6d665c');
        mats.millPlateDark = mats.plantSteel.clone();
        mats.millPlateDark.color.set('#595349');

        // ============================================================
        // 1. 仕上圧延機
        // ============================================================
        const m = ownMaterials(mats);
        const F = FINISH;
        const g = new THREE.Group();
        const plate = m.checkerPlate || m.galvSteel;
        const deck = function (x0, x1, z0, z1, y, rails) { g.add(Z.makeAccessDeck(m, { x0: x0, x1: x1, z0: z0, z1: z1, y: y, rails: rails, beam: m.safetyYellow, plate: plate })); };
        S.forEach(function (x, i) {
            const st = finish.stands[i];
            const zf = st.zc + 0.30;                     // ハウジング前面
            dressFront(g, m, x, zf, Math.min(F.y - 0.30, st.yTop - 0.5));
            const next = i + 1 < S.length;
            deck(x - F.half, x + F.half, F.z0, F.z1, F.y, next ? ['z1', 'z0'] : ['z1', 'z0', 'x1']);
            // スタンドの間は、幅を狭めた渡り通路でつなぐ
            if (next) deck(x + F.half, S[i + 1] - F.half, F.z0, F.z0 + 0.62, F.y, ['z0', 'z1']);
            // 歩廊を支える腕と斜めの控え（ハウジングから持ち出す）
            [-1.03, 1.03].forEach(function (d) {
                g.add(box(0.09, 0.14, F.z1 - zf, m.safetyYellow, x + d, F.y - 0.28, (zf + F.z1) / 2));
                g.add(Z.makeCylinderBetween([x + d, F.y - 1.15, zf + 0.02], [x + d, F.y - 0.33, F.z1 - 0.12], 0.045, m.safetyYellow, 8));
            });
        });
        // 入側の端は、床から上る階段につなぐ
        const xs = S[0] - F.half;
        g.add(Z.makeStairFlight(m, [xs - 3.15, 0, (F.z0 + F.z1) / 2], [xs, F.y, (F.z0 + F.z1) / 2], 0.74));
        Z.finishDetail(root, g, 'hsm_mill_gallery');
        g.traverse(function (o) { if (o.isMesh) ctx.housingMeshes.push(o); });

        // ============================================================
        // 2. 粗圧延機
        // ============================================================
        const q = new THREE.Group();
        const R = ROUGH;
        const blue = Object.assign({}, mats, { panelPaint: mats.frameBlue });
        [[rough.r1, L.R1_X, R.y1], [rough.r2, L.R2_X, R.y2]].forEach(function (d) {
            const st = d[0];
            const x = d[1];
            const y = d[2];
            const zf = st.zc + 0.30;
            const zm = (R.z0 + R.z1) / 2;
            const four = st.yTop - y > 1.2;                 // R2（4段式）は背が高く、頂部へははしごで上る
            const own = { x0: x + R.xa, x1: x + R.xb, z0: R.z0, z1: R.z1, y: y, rails: four ? ['z1', 'z0', 'x0'] : ['z1', 'x0'], beam: mats.structureSteel };
            q.add(Z.makeAccessDeck(mats, own), Z.makeStairFlight(mats, [x + R.xb + y * 0.92, 0, zm + 0.06], [x + R.xb, y, zm + 0.06], 0.70));
            [R.xa + 0.10, R.xb - 0.10].forEach(function (dx) { [R.z0 + 0.13, R.z1 - 0.08].forEach(function (z) { q.add(box(0.13, y - 0.21, 0.13, mats.structureSteel, x + dx, (y - 0.21) / 2, z), box(0.28, 0.02, 0.28, mats.darkSteel, x + dx, 0.012, z)); }); });
            // 頂部の点検床（入側へ張り出す）と、そこへ上るはしご。R1 は頂部が歩廊とほぼ同じ高さで、入側に竪ロールの駆動機があるため付けない
            if (four) {
                const xo = x - 1.34;
                q.add(Z.makeAccessDeck(mats, { x0: xo - 0.80, x1: xo, z0: -1.75, z1: R.z0 - 0.02, y: st.yTop, rails: ['x0', 'z0'], beam: mats.structureSteel }));
                const up = Z.makeLadder(st.yTop - y, mats.safetyYellow, false);
                up.position.set(x + R.xa + 0.34, y, R.z0 + 0.06);
                q.add(up);
            }
            dressFront(q, mats, x, zf, y - 0.25, ROUGH_RISERS);
            // 機側の盤と、通路との間の柵
            [-1.15, -0.20].forEach(function (dx) { q.add(Z.makeControlBox(0.86, 1.75, 0.46, blue, x + dx, 0.885, 3.06)); });
        });
        [[L.R1_X, 8.4], [L.R2_X - 3.2, 3.6]].forEach(function (f) { const e = Z.facilityKit.makeFence(f[1], mats); e.position.set(f[0], 0, 3.42); q.add(e); });
        Z.finishDetail(root, q, 'hsm_rough_gallery');

        // ============================================================
        // 3. 圧延機前の床
        // ============================================================
        const fl = new THREE.Group();
        const slots = [];
        S.forEach(function (x) { slots.push(x - 1.02, x + 1.02); });
        platedFloor(fl, mats, S[0] - 2.6, S[6] + 2.6, 1.98, 9.75, slots);
        [L.R1_X, L.R2_X].forEach(function (x) { platedFloor(fl, mats, x - 2.75, x + 2.75, 3.60, 7.30, []); });
        Z.compactGroup(fl);
        fl.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; ctx.floor1Meshes.push(o); } });
        root.add(fl);
        return { finish: FINISH, rough: ROUGH };
    }

    Z.HSM_MILL_DRESS = Object.freeze({ finish: FINISH, rough: ROUGH });
    Z.buildHsmMillDress = buildHsmMillDress;
})(window);
