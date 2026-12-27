/**
 * V18 PLTCM ミル前のフロアプレート（昇降する通行用の床板）
 * ロール組替台車の本体は、床より低いピットの中のレールを走る（プッシュプラーを床の高さで走らせるため）。
 * ・圧延中 : プレートが床と同じ高さまで上がってピットをふさぎ、ミルの前を歩ける
 * ・組替中 : 台車が前進する前にピットの底まで下がる。プレートに埋め込んだレールが、台車のレールにつながる
 * 5スタンド分は同時に同じ量だけ動くので、1組にまとめて描く。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const LINK = Object.freeze({ len: 0.62, x: 0.45, y: 0.045, roller: 0.03 });    // 押上げ腕の長さ・左右位置・支点の高さ（ピットの底から）
    const RAIL_X = 0.86;          // 台車のレールの位置（台車の中心から）
    const TOP_DOWN = 0.09;        // 下がった時の上面の高さ（ピットの底から）。台車のレールの上面と同じ

    /**
     * o: { xs: スタンドの位置, z0, z1: プレートの前後の範囲, half: ピットの幅の半分, depth: ピットの深さ, lineZ: [通路の線の位置] }
     * 戻り値: { group, set(0=床の高さ 〜 1=ピットの底), getDown(), stroke }
     */
    function createFloorPlates(parent, mats, o) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const len = o.z1 - o.z0;
        const cz = (o.z0 + o.z1) / 2;
        const half = o.half - 0.02;             // ピットの壁とのすき間
        const stroke = o.depth - TOP_DOWN;
        const base = -o.depth;
        const mark = 0.12;                      // 前後の端の注意表示
        // 床のコンクリートと見分けられるように、しま鋼板を濃い鋼の色にする
        const checker = (mats.checkerPlate || mats.galvSteel).clone();
        checker.color.setHex(0x74808a);

        // --- 床板（上面が y=0） ---
        const plate = new THREE.Group();
        o.xs.forEach(function (x) {
            const body = len - mark * 2;
            plate.add(box(0.78 * 2, 0.02, body, checker, x, -0.01, cz));
            [-1, 1].forEach(function (s) {
                plate.add(box(half - 0.90, 0.02, body, checker, x + s * (half + 0.90) / 2, -0.01, cz));
                plate.add(box(0.07, 0.05, len, mats.galvSteel, x + s * RAIL_X, -0.025, cz));       // 埋め込みレール（内側の溝を車輪のつばが通る）
                plate.add(box(0.20, 0.02, len, mats.darkSteel, x + s * RAIL_X, -0.06, cz));
                plate.add(box(0.05, 0.06, len, mats.darkSteel, x + s * (half - 0.03), -0.05, cz));
                [o.z0 + mark / 2, o.z1 - mark / 2].forEach(function (z) {
                    plate.add(box(half - 0.90, 0.02, mark, mats.hazardStripe || mats.safetyYellow, x + s * (half + 0.90) / 2, -0.01, z));
                });
                // 裏の補強。押上げ腕とシリンダーが収まる所は空ける
                [0.12, 0.45, 0.68, 0.94].forEach(function (k) { plate.add(box(0.64, 0.05, 0.06, mats.darkSteel, x + s * 0.43, -0.045, o.z0 + len * k)); });
            });
            [o.z0 + mark / 2, o.z1 - mark / 2].forEach(function (z) { plate.add(box(0.78 * 2, 0.02, mark, mats.hazardStripe || mats.safetyYellow, x, -0.01, z)); });
            o.lineZ.forEach(function (z) { [[0, 1.56], [-0.95, 0.09], [0.95, 0.09]].forEach(function (p) { plate.add(box(p[1], 0.004, 0.08, mats.lineWhite || mats.galvSteel, x + p[0], 0.002, z)); }); });      // 通路の線（車輪の通り道は空ける）
        });
        Z.compactGroup(plate);
        parent.add(plate);

        // --- 押上げ腕（前後2列。同じ列は同じ軸のまわりに回る） ---
        const rows = [o.z0 + len * 0.18, o.z0 + len * 0.74].map(function (z) {
            const g = new THREE.Group();
            o.xs.forEach(function (x) {
                [-LINK.x, LINK.x].forEach(function (dx) {
                    g.add(box(0.05, 0.036, LINK.len, mats.safetyOrange, x + dx, 0, LINK.len / 2), Z.makeXRoll(LINK.roller, 0.07, mats.galvSteel, x + dx, 0, LINK.len, 16));
                });
                g.add(Z.makeXRoll(0.018, LINK.x * 2, mats.galvSteel, x, 0, LINK.len / 2, 12), Z.makeXRoll(0.024, LINK.x * 2 + 0.16, mats.darkSteel, x, 0, 0, 12));
            });
            Z.compactGroup(g);
            g.position.set(0, base + LINK.y, z);
            parent.add(g);
            return g;
        });

        // --- 昇降シリンダー（奥の列の腕を引き起こす） ---
        const cyls = o.xs.map(function () {
            const c = Z.createActuator(mats, 0.026, 0.80, mats.safetyOrange);
            parent.add(c.group);
            return c;
        });
        const backZ = rows[1].position.z;
        const anchorZ = backZ - 1.15;
        let down = 0;
        function pose(d) {
            down = Z.clamp01(d);
            const y = -stroke * down;
            plate.position.y = y;
            // 腕の先のころが、床板の裏に触れる角度
            const rise = y - 0.02 - LINK.roller - (base + LINK.y);
            const a = Math.asin(Math.max(-0.05, Math.min(0.95, rise / LINK.len)));
            rows.forEach(function (g) { g.rotation.x = -a; });
            const r = LINK.len / 2;
            const p = [base + LINK.y + r * Math.sin(a), backZ + r * Math.cos(a)];
            cyls.forEach(function (c, i) { c.set([o.xs[i], base + LINK.y, anchorZ], [o.xs[i], p[0], p[1]]); });
        }
        pose(0);
        parent.updateWorldMatrix(true, true);
        [0, 1].forEach(function (k) { Z.mergeParallelGroups(cyls.map(function (c) { return c.group.children[k]; })); });

        return { group: plate, links: rows, set: pose, getDown: function () { return down; }, stroke: stroke };
    }

    global.ZRM.createFloorPlates = createFloorPlates;
})(window);
