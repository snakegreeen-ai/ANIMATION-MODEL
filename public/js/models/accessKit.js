/**
 * V15 歩廊・階段・多層架台の共通部品
 * すべて単位はメートル。戻り値はGroupで、呼び出し側が Z.finishDetail でまとめる
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    /** 階段1連。a（下）から b（上）まで、XまたはZ方向へ上る。w=踏板の幅 */
    function makeStairFlight(mats, a, b, w) {
        const g = new THREE.Group();
        const alongX = Math.abs(b[0] - a[0]) >= Math.abs(b[2] - a[2]);
        const h = b[1] - a[1];
        const n = Math.max(2, Math.round(h / 0.21));
        const plate = mats.checkerPlate || mats.galvSteel;
        for (let i = 1; i < n; i++) {
            const k = i / n;
            const x = a[0] + (b[0] - a[0]) * k;
            const z = a[2] + (b[2] - a[2]) * k;
            g.add(Z.makeBox(alongX ? 0.27 : w, 0.035, alongX ? w : 0.27, plate, x, a[1] + h * k, z));
        }
        [-1, 1].forEach(function (s) {
            const o = s * (w / 2 + 0.03);
            const ox = alongX ? 0 : o;
            const oz = alongX ? o : 0;
            g.add(Z.makeCylinderBetween([a[0] + ox, a[1] + 0.05, a[2] + oz], [b[0] + ox, b[1] - 0.03, b[2] + oz], 0.055, mats.safetyYellow, 8));
            g.add(Z.makeHandrail([a[0] + ox, a[1], a[2] + oz], [b[0] + ox, b[1], b[2] + oz], 0.95, mats.safetyYellow));
        });
        return g;
    }

    /**
     * 歩廊1枚。o: { x0, x1, z0, z1, y, rails:['x0','x1','z0','z1'], beam:梁の材質, plate:床の材質 }
     * rails に書いた縁だけに手すりとつま先板を付ける
     */
    function makeDeck(mats, o) {
        const g = new THREE.Group();
        const cx = (o.x0 + o.x1) / 2;
        const cz = (o.z0 + o.z1) / 2;
        const lx = o.x1 - o.x0;
        const lz = o.z1 - o.z0;
        const beam = o.beam || mats.frameBlue;
        g.add(Z.makeBox(lx, 0.05, lz, o.plate || mats.checkerPlate || mats.galvSteel, cx, o.y - 0.025, cz));
        if (lx >= lz) [o.z0 + 0.05, o.z1 - 0.05].forEach(function (z) { g.add(Z.makeBox(lx, 0.16, 0.08, beam, cx, o.y - 0.13, z)); });
        else [o.x0 + 0.05, o.x1 - 0.05].forEach(function (x) { g.add(Z.makeBox(0.08, 0.16, lz, beam, x, o.y - 0.13, cz)); });
        const edge = { x0: [[o.x0, o.z0], [o.x0, o.z1]], x1: [[o.x1, o.z0], [o.x1, o.z1]], z0: [[o.x0, o.z0], [o.x1, o.z0]], z1: [[o.x0, o.z1], [o.x1, o.z1]] };
        (o.rails || []).forEach(function (k) {
            const e = edge[k];
            if (!e) return;
            g.add(Z.makeHandrail([e[0][0], o.y, e[0][1]], [e[1][0], o.y, e[1][1]], 1.05, mats.safetyYellow));
            const dx = e[1][0] - e[0][0];
            const dz = e[1][1] - e[0][1];
            g.add(Z.makeBox(Math.max(0.012, dx), 0.09, Math.max(0.012, dz), mats.safetyYellow, (e[0][0] + e[1][0]) / 2, o.y + 0.045, (e[0][1] + e[1][1]) / 2));
        });
        return g;
    }

    /** 折り返し階段。levels=[0, y1, y2, …] の各階を、X方向の往復2連でつなぐ。o: { x0, x1, z(手前側の列), dz(列の間隔、符号つき), w, levels } */
    function makeStairTower(mats, o) {
        const g = new THREE.Group();
        const run = o.x1 - o.x0;
        const land = 0.85;
        for (let i = 1; i < o.levels.length; i++) {
            const a = o.levels[i - 1];
            const b = o.levels[i];
            const m = (a + b) / 2;
            g.add(makeStairFlight(mats, [o.x0 + land, a, o.z + o.dz], [o.x1 - land, m, o.z + o.dz], o.w));
            g.add(makeStairFlight(mats, [o.x1 - land, m, o.z], [o.x0 + land, b, o.z], o.w));
            const z0 = Math.min(o.z, o.z + o.dz) - o.w / 2 - 0.05;
            const z1 = Math.max(o.z, o.z + o.dz) + o.w / 2 + 0.05;
            const outer = o.dz < 0 ? 'z0' : 'z1';
            g.add(makeDeck(mats, { x0: o.x1 - land, x1: o.x1, z0: z0, z1: z1, y: m, rails: o.midOpen ? ['x1', outer] : ['x1', 'z0', 'z1'], beam: o.beam }));     // midOpen: 踊り場から歩廊へ出られる
            g.add(makeDeck(mats, { x0: o.x0, x1: o.x0 + land, z0: z0, z1: z1, y: b, rails: ['x0', outer], beam: o.beam }));
        }
        const top = o.levels[o.levels.length - 1];
        const zs = [Math.min(o.z, o.z + o.dz) - o.w / 2 - 0.12, Math.max(o.z, o.z + o.dz) + o.w / 2 + 0.12];
        [o.x0, o.x1].forEach(function (x) { zs.forEach(function (z) { g.add(Z.makeBox(0.14, top, 0.14, o.beam || mats.frameBlue, x, top / 2, z), Z.makeBox(0.34, 0.03, 0.34, mats.darkSteel, x, 0.015, z)); }); });
        return { group: g, run: run };
    }

    Z.makeStairFlight = makeStairFlight;
    Z.makeAccessDeck = makeDeck;
    Z.makeStairTower = makeStairTower;
})(window);
