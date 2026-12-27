/**
 * V16 製銑・製鋼の外まわり（公開されている実物写真と見比べて作り込んだもの）
 * 高炉：太い送風支管と冷却水の環状管 ／ 転炉：炉のまわりの耐熱壁と、炉口に付いた地金
 * 連続鋳造：二次冷却室のコンクリート壁と、出口の防熱フード
 * 寸法は写真からの目測によるモデル値
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    /**
     * 高炉の送風支管 n 本。環状管から下りる太い管（れんが内張りのため外径が大きい）→ 曲がり → 羽口への水平管。
     * o: { gap: 切欠きの角度, rMain, yMain, rNeck, yTuyere, rShell }
     */
    function buildTuyereStocks(mats, o) {
        const g = new THREE.Group();
        const n = Math.max(2, Math.min(40, Math.floor(isFinite(Number(o.n)) ? Number(o.n) : 18)));     // 本数は2〜40に収める
        const polar = function (r, a, y) { return [r * Math.sin(a), y, r * Math.cos(a)]; };
        const mix = function (a, b, k) { return a.map(function (v, i) { return v + (b[i] - v) * k; }); };
        for (let i = 0; i < n; i++) {
            const phi = o.gap + (Math.PI * 2 - o.gap * 2) * i / (n - 1);
            const top = polar(o.rMain, phi, o.yMain - 0.16);
            const elbow = polar(o.rNeck, phi, o.yTuyere + 0.08);
            const nose = polar(o.rShell, phi, o.yTuyere - 0.06);
            g.add(Z.makeCylinderBetween(top, mix(top, elbow, 0.24), 0.105, mats.airPipe, 16));
            g.add(Z.makeCylinderBetween(mix(top, elbow, 0.24), mix(top, elbow, 0.88), 0.135, mats.airPipe, 18));
            [0.22, 0.50, 0.88].forEach(function (k) { g.add(Z.makeCylinderBetween(mix(top, elbow, k), mix(top, elbow, k + 0.045), 0.175, mats.galvSteel, 18)); });
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.150, 16, 12), mats.airPipe);
            ball.position.set(elbow[0], elbow[1], elbow[2]);
            g.add(ball, Z.makeCylinderBetween(elbow, nose, 0.105, mats.castIron, 16), Z.makeCylinderBetween(mix(elbow, nose, 0.72), mix(elbow, nose, 0.90), 0.165, mats.galvSteel, 18));
            g.add(Z.makeCylinderBetween(polar(o.rShell + 0.05, phi, o.yTuyere - 0.06), polar(o.rInner - 0.12, phi, o.yTuyere - 0.12), 0.060, mats.brass, 14));
            // のぞき窓と、支管を炉体へ引き寄せる2本の引張棒
            g.add(Z.makeCylinderBetween(elbow, polar(o.rNeck + 0.24, phi, o.yTuyere + 0.12), 0.050, mats.darkSteel, 12));
            [-0.055, 0.055].forEach(function (d) { g.add(Z.makeCylinderBetween(polar(o.rNeck + 0.02, phi + d, o.yTuyere + 0.30), polar(o.rShell + 0.02, phi + d, o.yTuyere + 0.62), 0.016, mats.darkSteel, 6)); });
        }
        return g;
    }

    /** 転炉のまわりの耐熱壁。奥の壁は傾動軸を通す穴をあけ、手前は炉内が見えるよう付けない */
    function buildConverterEnclosure(root, mats, V, hoodY) {
        const box = Z.makeBox;
        const g = new THREE.Group();
        const zw = -2.80;
        const x0 = V.x - 2.70;
        const x1 = V.x + 2.70;
        const y0 = V.floorY;
        const y1 = hoodY + 0.95;
        const hole = 0.62;
        // 縦の枠と、その間に並ぶ耐熱板
        const cols = 6;
        const w = (x1 - x0) / cols;
        const rows = 7;
        const h = (y1 - y0) / rows;
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
            const cx = x0 + w * (i + 0.5);
            const cy = y0 + h * (j + 0.5);
            if (Math.abs(cx - V.x) < hole + w * 0.5 && Math.abs(cy - V.y) < hole + h * 0.5) continue;
            g.add(box(w - 0.016, h - 0.016, 0.07, (i * 5 + j * 3) % 7 === 0 ? mats.vesselRed : mats.vesselShell, cx, cy, zw + ((i + j) % 3) * 0.012));
        }
        for (let i = 0; i <= cols; i++) if (Math.abs(x0 + w * i - V.x) > hole * 0.9) g.add(box(0.12, y1 - y0, 0.16, mats.plantSteel, x0 + w * i, (y0 + y1) / 2, zw - 0.10));
        [y0 + 0.1, V.y + 1.35, y1 - 0.08].forEach(function (y) { g.add(box(x1 - x0 + 0.2, 0.18, 0.18, mats.plantSteel, V.x, y, zw - 0.12)); });
        g.add(box(0.12, V.y - 0.95 - y0, 0.16, mats.plantSteel, V.x, (y0 + V.y - 0.95) / 2, zw - 0.10));
        // 傾動軸を囲む水冷の受け輪
        const c = Z.makeBoltedFlange(0.74, 0.10, 14, mats.vesselShell, mats.darkSteel);
        c.position.set(V.x, V.y, zw + 0.06);
        g.add(c);
        [x0 + 0.1, x1 - 0.1].forEach(function (x) { g.add(box(0.30, y1 - 0.1, 0.30, mats.plantSteel, x, (y1 - 0.1) / 2, zw - 0.32)); });
        Z.finishDetail(root, g, 'steel_bof_enclosure');
        return { y1: y1, z: zw };
    }

    /** 炉口のまわりに固まった地金とスラグ（炉と一緒に傾く）。group は炉体の座標 */
    function addMouthSkull(group, mats, r0, y0, r1, y1, gap) {
        const n = 130;
        for (let i = 0; i < n; i++) {
            const k = ((i * 0.618) % 1);
            const a = gap + (Math.PI * 2 - gap * 2) * i / (n - 1);
            const t = 0.25 + 0.72 * ((i * 0.377) % 1);
            const r = r0 + (r1 - r0) * t + 0.02;
            const s = 0.06 + k * 0.09;
            const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), k > 0.94 ? mats.slagCrust : mats.skull);
            m.scale.set(1.7, 1.1, 0.35);
            m.position.set(r * Math.sin(a), y0 + (y1 - y0) * t, r * Math.cos(a));
            m.rotation.set(0, a, 0);
            group.add(m);
        }
    }

    /** 連続鋳造の二次冷却室：奥のコンクリート壁と、鋳片の出口に立つ八角形の防熱フード */
    function buildCastingChamber(root, mats, L) {
        const box = Z.makeBox;
        const C = L.CC;
        const g = new THREE.Group();
        const x0 = C.x - 1.7;
        const x1 = 38.6;
        const zw = -3.56;
        const top = C.floorY - 0.70;
        // 鋳造床の下は床まで届く高い壁。水平部は低くして、奥の運転室から鋳片が見えるようにする
        const xm = 34.2;
        const low = 2.6;
        [[x0, xm, top], [xm, x1, low]].forEach(function (w) {
            g.add(box(w[1] - w[0], w[2], 0.24, mats.concreteMat, (w[0] + w[1]) / 2, w[2] / 2, zw));
            const n = Math.round((w[1] - w[0]) / 2.2);
            for (let i = 0; i <= n; i++) g.add(box(0.30, w[2] - 0.02, 0.14, mats.concreteMat, w[0] + 0.15 + (w[1] - w[0] - 0.3) * i / n, w[2] / 2, zw + 0.17));
            for (let y = 1.6; y < w[2] - 0.4; y += 1.7) g.add(box(w[1] - w[0], 0.03, 0.02, mats.darkSteel, (w[0] + w[1]) / 2, y, zw + 0.125));
        });
        // 出口のフード（内側に断熱板、上に湯気の吸込み管）
        const oct = [[-1.75, 0.02], [1.75, 0.02], [1.75, 2.05], [1.05, 2.85], [-1.05, 2.85], [-1.75, 2.05]];
        const win = [[-1.05, 0.10], [1.05, 0.10], [1.05, 1.42], [0.80, 1.66], [-0.80, 1.66], [-1.05, 1.42]];
        [[39.62, mats.vesselShell, 0.12], [39.50, mats.plantSteel, 0.14]].forEach(function (p) {
            const m = Z.makeFramePlate(oct, [win], p[2], p[1], 0, 0, 0);
            m.rotation.y = Math.PI / 2;
            m.position.x = p[0];
            g.add(m);
        });
        [-0.95, 0, 0.95].forEach(function (z) { g.add(box(0.05, 0.62, 0.07, mats.darkSteel, 39.70, 2.10, z)); });
        g.add(Z.makePipeRun([[39.52, 2.75, -0.7], [39.52, 3.10, -0.7], [39.52, 3.10, zw], [xm - 0.05, 3.10, zw]], 0.24, mats.exhaustDuct || mats.galvSteel));
        [35.6, 37.8].forEach(function (x) { g.add(box(0.12, 0.28, 0.20, mats.plantSteel, x, low + 0.14, zw)); });
        Z.finishDetail(root, g, 'steel_cc_chamber');
        return { z: zw, top: top, hoodX: 39.56 };
    }

    Z.buildTuyereStocks = buildTuyereStocks;
    Z.buildConverterEnclosure = buildConverterEnclosure;
    Z.addMouthSkull = addMouthSkull;
    Z.buildCastingChamber = buildCastingChamber;
})(window);
