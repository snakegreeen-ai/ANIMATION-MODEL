/**
 * V22 入側の PHOTO CELL（光電センサー。PLTCM / CGL 共用）
 * 板の上の投光器から出した光を、板の下の受光器で受ける。板が光をさえぎると「板あり」になり、先端と尾端の通過が分かる。
 * 取付け位置（各レーン）：プロセッサーの前・後、シャーを出た所、DEFロール（合流ロール）の手前。ほかに溶接機の手前に1か所
 * 検出は、板の先端・尾端の位置から計算する。帯鋼上の位置は、合流部の終わりから上流へ測った長さ e（m）で表す（entryPayoff.js と同じ）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const UP = 0.27;            // 板から投光器まで（m）
    const DOWN = 0.23;          // 板から受光器まで（m）
    const Z_HEAD = 0.30;        // 光が通る位置（板幅の中央からの距離）。いちばん狭い板でも必ずかかる
    const Z_POST = 0.98;
    const PLACE = Object.freeze(['プロセッサーの前', 'プロセッサーの後', 'シャーの出側', 'DEFロールの手前']);

    /** 折れ線 path の、終わりから e（m）だけ上流の点 */
    function pointFromEnd(path, e) {
        let rest = Math.max(0, e);
        for (let i = path.length - 1; i > 0; i--) {
            const a = path[i];
            const b = path[i - 1];
            const n = Math.hypot(a[0] - b[0], a[1] - b[1]);
            if (rest <= n && n > 0) return [a[0] + (b[0] - a[0]) * rest / n, a[1] + (b[1] - a[1]) * rest / n];
            rest -= n;
        }
        return path[0].slice(0, 2);
    }

    /**
     * o: { L: 配置, paths: [上段, 下段]の帯鋼の経路, join: 合流部の終わりのX, id: 機器ID }
     * 戻り値 { setLane(i, range), setGap(gap), getState() }
     */
    function createEntryPhotoCells(root, mats, o) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const E = o.L.ENTRY_LINE;
        const PC = E.PHOTO_CELLS;
        const len = Z.stripPathLength;
        const cells = [];
        [0, 1].forEach(function (i) {
            const path = o.paths[i];
            const total = len(path);
            const pass = i ? E.PASS2 : E.PASS1;
            PC.lanes[i].forEach(function (x, k) {
                cells.push({ lane: i, place: PLACE[k], x: x, y: pass, floor: !i && x < E.DECK.x1 ? E.DECK.y : 0, e: total - Z.stripDistanceAtX(path, x, pass, 0.12) });
            });
            const p = pointFromEnd(path, PC.stopE);
            cells.push({ lane: i, place: PLACE[3], x: p[0], y: p[1], floor: 0, e: PC.stopE });
        });
        cells.push({ lane: 2, place: '溶接機の手前', x: o.L.WELD_CELL_X, y: o.L.WELD_Y, floor: 0, e: o.L.WELD_CELL_X - o.join });

        const g = new THREE.Group();
        const f = new THREE.Group();
        const sign = Z.makeSignMaterial(['PHOTO CELL'], '#123a63', '#ffffff', 0.34, 0.09);
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xff3a2c, transparent: true, opacity: 0.85 });
        const beamGeo = new THREE.CylinderGeometry(0.007, 0.007, 1, 8);
        beamGeo.translate(0, -0.5, 0);              // 上端（投光器）を原点にして、長さだけを変える
        cells.forEach(function (c) {
            const top = c.y + UP;
            const low = c.y - DOWN;
            const h = top + 0.20 - c.floor;
            f.add(box(0.06, h, 0.06, mats.frameBlue, c.x, c.floor + h / 2, Z_POST), box(0.20, 0.02, 0.20, mats.darkSteel, c.x, c.floor + 0.01, Z_POST));
            [top + 0.05, low - 0.05].forEach(function (y) { f.add(box(0.04, 0.04, Z_POST - Z_HEAD, mats.galvSteel, c.x, y, (Z_POST + Z_HEAD) / 2)); });
            [[top + 0.045, -1], [low - 0.045, 1]].forEach(function (q) {
                f.add(box(0.075, 0.09, 0.085, mats.safetyYellow, c.x, q[0], Z_HEAD), Z.makePost(0.022, 0.014, mats.darkSteel, c.x, q[0] + q[1] * 0.05, Z_HEAD, 14));
            });
            f.add(box(0.05, 0.14, 0.10, mats.panelPaint || mats.darkSteel, c.x, c.y - 0.42, Z_POST + 0.07), box(0.34, 0.09, 0.012, sign, c.x, top + 0.13, Z_POST + 0.04));
            const beam = new THREE.Mesh(beamGeo, beamMat);
            beam.position.set(c.x, top, Z_HEAD);
            const lamp = Z.makePost(0.036, 0.075, mats.ledGreen, c.x, top + 0.245, Z_POST, 16);
            lamp.castShadow = false;
            g.add(beam, lamp);
            c.beam = beam; c.lamp = lamp; c.on = null;
        });
        Z.compactGroup(f);
        g.add(f);
        Z.tagEquipment(g, o.id);
        root.add(g);

        const ranges = [null, null];
        let gap = null;
        const covers = function (c) {
            // 溶接機の手前：合流部から溶接機までの切れ目の中だけ「板なし」
            if (c.lane === 2) return !gap || c.e <= gap.head || c.e >= gap.tail;
            const r = ranges[c.lane];
            if (!r) return false;
            if (r === true) return true;
            const tail = r.tail === null || r.tail === undefined ? Infinity : Number(r.tail);
            return c.e >= Number(r.head) && c.e <= tail;
        };
        function refresh() {
            cells.forEach(function (c) {
                const on = covers(c);
                if (on === c.on) return;
                c.on = on;
                c.beam.scale.y = on ? UP : UP + DOWN;       // 板があると、光は板の上面で止まる
                c.lamp.material = on ? mats.ledAmber : mats.ledGreen;
            });
        }
        refresh();
        return {
            /** range: null=板なし / true=全長 / { tail, head }（m） */
            setLane: function (i, range) {
                ranges[i ? 1 : 0] = range === true || (range && typeof range === 'object' && !Array.isArray(range)) ? range : (Array.isArray(range) ? true : null);
                refresh();
            },
            setGap: function (v) { gap = v || null; refresh(); },
            /** [{ lane: 1|2|0（溶接機の手前）, place, x, y, e, on }] */
            getState: function () { return cells.map(function (c) { return { lane: c.lane === 2 ? 0 : c.lane + 1, place: c.place, x: c.x, y: c.y, e: c.e, on: c.on }; }); }
        };
    }

    global.ZRM.createEntryPhotoCells = createEntryPhotoCells;
    global.ZRM.entryPhotoPoint = pointFromEnd;
})(window);
