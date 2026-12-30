/**
 * V30 運転室の共通部品（全ライン共用）
 * ・壁・屋根・窓の透過（表示設定「運転室の壁を透かす」）
 * ・操作デスクのボタン盤。3D画面で押すと、画面下の操作ボタンと同じ働きをする
 * ・通信箱（光成端箱・光変換器・HUB）と、電気室から運転室までの光ケーブル
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    // ------------------------------------------------------------
    // 1. 壁の透過
    // ------------------------------------------------------------
    const shells = [];
    const ids = {};
    const nets = {};
    let clear = false;
    let clearMat = null;
    function clearMaterial() {
        if (!clearMat) clearMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c2, transparent: true, opacity: 0.10, depthWrite: false, roughness: 0.4, metalness: 0 });
        return clearMat;
    }
    /** 透かしている間は材質を差し替え、クリックも素通しにする。元の材質（強調・減光を含む）は覚えておいて戻す */
    function applyShell(s) {
        const on = s.mesh.material === clearMat && Boolean(clearMat);
        if (clear && !on) { s.base = s.mesh.material; s.mesh.material = clearMaterial(); }
        else if (!clear && on) s.mesh.material = s.base;
        s.mesh.userData.passClick = clear;
    }
    /** 壁・屋根・窓を1つの組にして登録する。g には壁だけを入れておくこと */
    function addShell(parent, g, id) {
        Z.compactGroup(g);
        g.traverse(function (m) {
            if (!m.isMesh) return;
            shells.push({ mesh: m, base: m.material });     // 透過中に作られた分は、ラインを登録した時に refresh() で透かす
        });
        Z.tagEquipment(g, id);
        ids[id] = true;
        parent.add(g);
        return g;
    }

    // ------------------------------------------------------------
    // 2. 操作デスクのボタン盤
    // ------------------------------------------------------------
    const KEY_INFO = Object.freeze({
        start: Object.freeze({ label: '自動運転', color: '#2fae62', role: '工程を自動で進めます' }),
        stop: Object.freeze({ label: '停止', color: '#d5dadd', role: 'いまの所で一時停止します' }),
        prev: Object.freeze({ label: '前の工程', color: '#4f93d8', role: '1つ前の工程へ戻ります' }),
        next: Object.freeze({ label: '次の工程', color: '#4f93d8', role: '次の工程へ進みます' }),
        slow: Object.freeze({ label: '速度を下げる', color: '#e2a93b', role: '進む速さを1段下げます' }),
        fast: Object.freeze({ label: '速度を上げる', color: '#e2a93b', role: '進む速さを1段上げます' }),
        roll: Object.freeze({ label: 'ロール組替', color: '#8f7bd6', role: 'ロール組替を始めます' }),
        brk: Object.freeze({ label: '高速破断（模擬）', color: '#e07b1f', role: '高速で圧延中に、板が切れた時の動きを始めます' }),
        brkLow: Object.freeze({ label: '低速破断（模擬）', color: '#e0a21f', role: '低い速度で、板が切れた時の動きを始めます' }),
        reset: Object.freeze({ label: '最初から', color: '#d5dadd', role: '最初の工程へ戻します' }),
        estop: Object.freeze({ label: '非常停止', color: '#c8322b', role: 'ラインをすぐに止めます', big: true })
    });
    const COMMON = ['start', 'stop', 'prev', 'next', 'slow', 'fast', 'reset'];
    const LINE_KEYS = Object.freeze({
        zrm: Object.freeze(['start', 'stop', 'prev', 'next', 'slow', 'fast', 'roll', 'brk', 'brkLow', 'reset', 'estop']),
        pltcm: Object.freeze(['start', 'stop', 'prev', 'next', 'slow', 'fast', 'roll', 'brk', 'brkLow', 'reset', 'estop']),
        cgl: Object.freeze(COMMON.slice(0, 6).concat(['roll', 'reset', 'estop'])),
        hsm: Object.freeze(COMMON.slice(0, 6).concat(['roll', 'reset', 'estop'])),
        steel: Object.freeze(COMMON.concat(['estop']))
    });
    const DEPTH = 0.36;
    const TILT = 0.42;
    const faces = {};
    /** ボタンの位置。盤の中央が原点、x は右、v は奥 */
    function layoutOf(line, w) {
        const keys = LINE_KEYS[line] || LINE_KEYS.steel;
        const n = Math.ceil(keys.length / 2);
        return keys.map(function (k, i) { return { key: k, x: ((i % n) + 0.5) / n * w - w / 2, v: i < n ? 0.095 : -0.075 }; });
    }
    function faceMaterial(line, w) {
        const id = line + '|' + w.toFixed(2);
        if (faces[id]) return faces[id];
        const c = document.createElement('canvas');
        c.width = 2048;
        c.height = Math.max(64, Math.round(2048 * DEPTH / w));
        const s = 2048 / w;
        const g = c.getContext('2d');
        g.fillStyle = '#2f363c';
        g.fillRect(0, 0, c.width, c.height);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        layoutOf(line, w).forEach(function (q) {
            const x = (q.x + w / 2) * s;
            const y = (DEPTH / 2 - q.v) * s;
            g.fillStyle = q.key === 'estop' ? '#e6c21f' : '#1b1f23';
            g.beginPath();
            g.arc(x, y, (q.key === 'estop' ? 0.052 : 0.036) * s, 0, Math.PI * 2);
            g.fill();
            const cell = w / Math.ceil(LINE_KEYS[line].length / 2) * s * 0.94;
            let px = 0.034 * s;
            g.font = 'bold ' + px + 'px "Yu Gothic UI","Meiryo",sans-serif';
            const tw = g.measureText(KEY_INFO[q.key].label).width;
            if (tw > cell) { px *= cell / tw; g.font = 'bold ' + px + 'px "Yu Gothic UI","Meiryo",sans-serif'; }
            g.fillStyle = '#f4f6f7';
            g.fillText(KEY_INFO[q.key].label, x, y + 0.072 * s);
        });
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        faces[id] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.1 });
        return faces[id];
    }
    /** o: { line, id, at:[x,y,z], ry, w }。ry=0 で、+Z 側に座る人へ向く */
    function addDeskPanel(parent, mats, o) {
        const g = new THREE.Group();
        g.position.set(o.at[0], o.at[1], o.at[2]);
        g.rotation.set(TILT, o.ry || 0, 0, 'YXZ');
        const w = o.w;
        const keys = layoutOf(o.line, w);
        const body = Z.makeBox(w + 0.04, 0.09, DEPTH + 0.03, mats.panelCabinet, 0, -0.047, 0);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, DEPTH), faceMaterial(o.line, w));
        plate.rotation.x = -Math.PI / 2;
        const b = Z.createPartBatch();
        keys.forEach(function (q) {
            const k = KEY_INFO[q.key];
            const r = k.big ? 0.036 : 0.024;
            b.cyl(r * 1.25, 0.010, '#aab1b5', q.x, 0.005, -q.v, 'y', 20);
            b.cyl(r, k.big ? 0.045 : 0.024, k.color, q.x, k.big ? 0.030 : 0.018, -q.v, 'y', 20);
            if (k.big) b.cyl(r * 1.25, 0.016, k.color, q.x, 0.052, -q.v, 'y', 22);
        });
        const caps = new THREE.Mesh(b.build(), Z.getElecMaterials().matte);
        const inv = new THREE.Matrix4();
        const p = new THREE.Vector3();
        /** 押した位置（ラインの座標）に近いボタン。ボタンの外なら null */
        const keyAt = function (world) {
            if (!world || !isFinite(world.x + world.y + world.z)) return null;
            g.updateWorldMatrix(true, false);
            p.copy(world).applyMatrix4(inv.copy(g.matrixWorld).invert());
            let best = null;
            let bd = 0.062;
            keys.forEach(function (q) { const d = Math.hypot(p.x - q.x, p.z + q.v); if (d < bd) { bd = d; best = q.key; } });
            return best;
        };
        [plate, caps].forEach(function (m) { ['noTint', 'noDim', 'noShadow'].forEach(function (f) { m.userData[f] = true; }); m.castShadow = false; m.userData.deskKeyAt = keyAt; });
        g.add(body, plate, caps);
        if (o.id) Z.tagEquipment(g, o.id);
        parent.add(g);
        return { group: g, keys: keys, keyAt: keyAt, pointOf: function (key) { const q = keys.filter(function (a) { return a.key === key; })[0]; g.updateWorldMatrix(true, false); return q ? new THREE.Vector3(q.x, 0.02, -q.v).applyMatrix4(g.matrixWorld) : null; } };
    }
    /** 運転員の椅子 */
    function addChair(g, mats, x, y, z, ry) {
        const c = new THREE.Group();
        c.position.set(x, y, z);
        c.rotation.y = ry || 0;
        c.add(Z.makePost(0.22, 0.06, mats.hoseRubber, 0, 0.46, 0, 20), Z.makePost(0.035, 0.40, mats.galvSteel, 0, 0.24, 0, 12), Z.makePost(0.20, 0.035, mats.darkSteel, 0, 0.02, 0, 20), Z.makeBox(0.40, 0.50, 0.06, mats.hoseRubber, 0, 0.78, 0.21));
        g.add(c);
    }

    // ------------------------------------------------------------
    // 3. 通信箱と光ケーブル
    // ------------------------------------------------------------
    const YELLOW = '#e2cb22';
    /** 壁掛けの通信箱。o: { line, at:[箱の背面中央], ry, down }。ry=0 で +Z を向く。down は光ケーブルが床下から立ち上がる [x, z]（省くと箱の真下） */
    function addRoomNet(parent, mats, o) {
        const g = new THREE.Group();
        g.position.set(o.at[0], o.at[1], o.at[2]);
        g.rotation.y = o.ry || 0;
        const m = Z.createPartBatch();
        const W = 0.62;
        const H = 0.84;
        const D = 0.24;
        m.box(W, H, 0.02, '#d9dcda', 0, 0, 0.01);
        [-1, 1].forEach(function (s) { m.box(0.02, H, D, '#cdd1cf', s * W / 2, 0, D / 2); m.box(W, 0.02, D, '#cdd1cf', 0, s * H / 2, D / 2); });
        // 開いた扉（左の蝶番で手前へ開く）
        m.box(0.02, H, 0.56, '#d9dcda', -W / 2 - 0.01, 0, D + 0.28);
        const unit = function (face, y, w, h, d, col) { m.box(w, h, d, col, 0, y, 0.02 + d / 2); m.face(face, w * 0.985, h * 0.98, 0, y, 0.0206 + d); };
        unit('fpatch', 0.30, 0.54, 0.075, 0.13, '#2b3035');
        [-0.17, -0.06, 0.05].forEach(function (x) { m.box(0.075, 0.13, 0.08, '#46525a', x, 0.09, 0.06); m.face('mconv', 0.073, 0.128, x, 0.09, 0.1006); });
        m.box(0.085, 0.15, 0.10, '#aeb4b7', 0.20, 0.09, 0.07);
        m.face('avr5', 0.083, 0.148, 0.20, 0.09, 0.1206);
        unit('sw24', -0.13, 0.54, 0.085, 0.13, '#2b3035');
        // 光（黄）：成端箱 → 変換器、LAN（青）：変換器 → HUB → 操作デスクの端末
        [-0.17, -0.06, 0.05].forEach(function (x, i) {
            m.tube([[x + 0.02, 0.29, 0.152], [x + 0.02, 0.24, 0.20], [x, 0.18, 0.18], [x, 0.155, 0.10]], 0.0035, YELLOW, 0.03, 6);
            m.tube([[x, 0.03, 0.10], [x, -0.03, 0.19], [x + 0.03 * (i - 1), -0.08, 0.20], [x + 0.03 * (i - 1), -0.12, 0.152]], 0.0040, '#3f86d6', 0.03, 6);
        });
        for (let i = 0; i < 8; i++) m.tube([[-0.20 + i * 0.055, -0.14, 0.152], [-0.20 + i * 0.055, -0.20, 0.19], [0.18 + i * 0.008, -0.30, 0.14], [0.18 + i * 0.008, -0.42, 0.12]], 0.0040, '#3f86d6', 0.04, 6);
        // 電気室から来る光ケーブル
        m.tube([[-0.24, -0.42, 0.10], [-0.24, 0.10, 0.10], [-0.24, 0.30, 0.09], [-0.20, 0.30, 0.10]], 0.011, YELLOW, 0.06, 10);
        const e = Z.getElecMaterials();
        const mesh = new THREE.Mesh(m.build(), e.matte);
        const lamp = Z.createPartBatch();
        for (let i = 0; i < 12; i++) lamp.box(0.006, 0.006, 0.001, '#54ff92', -0.20 + i * 0.028, -0.105, 0.1522);
        [-0.17, -0.06, 0.05].forEach(function (x) { lamp.box(0.006, 0.006, 0.001, '#54ff92', x - 0.02, 0.13, 0.1022); });
        const leds = new THREE.Mesh(lamp.build(), e.ledA);
        [mesh, leds].forEach(function (q) { q.userData.noTint = true; q.userData.noDim = true; });
        g.add(mesh, leds);
        const sign = Z.makeBox(0.40, 0.085, 0.008, Z.makeSignMaterial(['光変換器・HUB'], '#1c4a78', '#ffffff', 0.40, 0.085), 0, H / 2 + 0.07, 0.02);
        g.add(sign);
        const id = o.line + '_room_net';
        Z.tagEquipment(g, id);
        ids[id] = true;
        parent.add(g);
        g.updateMatrix();
        const p = new THREE.Vector3(-0.24, -H / 2, 0.10).applyMatrix4(g.matrix);
        (nets[o.line] = nets[o.line] || []).push({ at: [p.x, p.y, p.z], down: o.down || null });
        return g;
    }
    /** 光ケーブルの経路。電気室の地下ケーブル室 → 床下 → 運転室の通信箱。運転室をすべて作った後に、いちばん近い電気室棟へつなぐ */
    function addFiberRoutes(root, layout, line) {
        const rooms = nets[line] || [];
        nets[line] = [];
        const id = line + '_fiber';
        const zMin = layout.BUILDING.zMin;
        const m = Z.createPartBatch();
        const routes = rooms.map(function (q) {
            const r = q.at;
            const d = q.down || [r[0], r[2]];
            const b = layout.ELEC_BUILDINGS.slice().sort(function (p, q) { return Math.abs(p.cx - r[0]) - Math.abs(q.cx - r[0]); })[0];
            const ex = b.cx + 11.3;             // 地下ケーブル室の、信号用トレイ（elecCableKit の SIGNAL_EXIT_X）が壁を抜ける位置
            const y = -0.62;
            const pts = [[ex, -1.42, zMin - 0.60], [ex, -1.42, zMin + 0.35], [ex, y, zMin + 0.35], [d[0], y, zMin + 0.35], [d[0], y, d[1]]];
            if (q.down) pts.push([d[0], q.beam || r[1] - 1.35, d[1]], [d[0], q.beam || r[1] - 1.35, r[2]], [r[0], q.beam || r[1] - 1.35, r[2]]);
            pts.push([r[0], r[1], r[2]]);
            m.tube(pts, 0.030, YELLOW, 0.22, 10);
            const top = Math.max(0.4, Math.min(1.8, r[1] - 0.2));
            // 床から立ち上がる所の保護管
            m.box(0.13, 0.03, 0.13, '#4d5356', d[0], 0.015, d[1]);
            m.cyl(0.042, top, '#8f969a', d[0], top / 2, d[1], 'y', 14);
            return { building: b.id, points: pts };
        });
        const mesh = new THREE.Mesh(m.build(), Z.getElecMaterials().matte);
        mesh.userData.noTint = true;
        mesh.userData.noDim = true;
        const g = new THREE.Group();
        g.name = 'fiber_route';
        g.userData.routes = routes;
        g.add(mesh);
        Z.tagEquipment(g, id);
        root.add(g);
        return g;
    }

    Z.operatorRooms = Object.freeze({
        addShell: addShell,
        setClear: function (flag) { const v = Boolean(flag); if (v === clear) return; clear = v; shells.forEach(applyShell); },
        isClear: function () { return clear; },
        /** 強調・減光で材質を書き換える前に release、書き換えた後に refresh を呼ぶ */
        release: function () { if (clear) { clear = false; shells.forEach(applyShell); clear = true; } },
        refresh: function () { if (clear) shells.forEach(applyShell); },
        hasRoom: function (id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(ids, id); },
        getShells: function () { return shells.slice(); },
        KEY_INFO: KEY_INFO, LINE_KEYS: LINE_KEYS,
        addDeskPanel: addDeskPanel, addChair: addChair, addRoomNet: addRoomNet, addFiberRoutes: addFiberRoutes
    });
})(window);
