/**
 * V30 現場の盤：機側操作盤（機械のそばで1台ずつ動かす）と、リモートI/O盤（近くのセンサーや電磁弁の信号を集める）
 * 置き場所は lineLayout.js の FIELD_PANELS。ZRM は、専用の盤（zrmPendantBuilder.js・zrmPorPanelBuilder.js）を使う
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const THREE = global.THREE;
    const TILT = 0.62;           // 操作面の傾き（垂直から奥へ倒す量、ラジアン）
    const W = 0.60;
    const H = 0.40;
    let face = null;

    /** 操作面の文字。全部の盤で1枚を共用する */
    function faceMaterial() {
        if (face) return face;
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = Math.round(1024 * H / W);
        const g = c.getContext('2d');
        const s = 1024 / W;
        g.fillStyle = '#c9ced0';
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = '#25506f';
        g.fillRect(0, 0, c.width, 0.050 * s);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const T = function (t, x, y, px, col) { g.font = 'bold ' + px + 'px "Yu Gothic UI","Meiryo",sans-serif'; g.fillStyle = col || '#1a2126'; g.fillText(t, (x + W / 2) * s, (H / 2 - y) * s); };
        T('機側操作盤', 0, 0.176, 52, '#ffffff');
        PARTS.forEach(function (p) { T(p.label, p.x, p.y - p.r - 0.024, 36); });
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        face = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.1 });
        return face;
    }
    // 操作面の部品。x・y は面の中心から（m）
    const PARTS = Object.freeze([
        { label: '電源', x: -0.24, y: 0.108, r: 0.013, kind: 'lamp', color: '#f2f4ee' }, { label: '運転', x: -0.12, y: 0.108, r: 0.013, kind: 'lamp', color: '#35d46a' }, { label: '故障', x: 0.0, y: 0.108, r: 0.013, kind: 'lamp', color: '#f0a030' },
        { label: '中央／機側', x: -0.215, y: 0.0, r: 0.022, kind: 'switch', color: '#22272b' }, { label: '起動', x: -0.08, y: 0.0, r: 0.017, kind: 'button', color: '#2f9e57' }, { label: '停止', x: 0.03, y: 0.0, r: 0.017, kind: 'button', color: '#c8342c' },
        { label: '前進', x: -0.215, y: -0.110, r: 0.017, kind: 'button', color: '#e9ecec' }, { label: '後退', x: -0.10, y: -0.110, r: 0.017, kind: 'button', color: '#e9ecec' }, { label: '低速', x: 0.015, y: -0.110, r: 0.017, kind: 'button', color: '#e8b92c' },
        { label: '非常停止', x: 0.185, y: -0.020, r: 0.045, kind: 'estop', color: '#d3281f' }
    ].map(Object.freeze));
    const mark = function (m) { m.userData.noTint = true; return m; };

    function buildOperatorPanel(e) {
        const g = new THREE.Group();
        const b = Z.createPartBatch();
        b.box(0.44, 0.02, 0.36, '#5b6468', 0, 0.01, 0);
        b.box(0.20, 0.86, 0.16, '#b9bfc0', 0, 0.45, -0.02);
        b.tube([[0.05, 0.02, -0.12], [0.05, 0.60, -0.12], [0.05, 0.74, -0.06]], 0.016, '#70787c', 0.06, 10);
        g.add(mark(new THREE.Mesh(b.build(), e.matte)));
        const head = new THREE.Group();
        head.position.set(0, 1.03, 0);
        head.rotation.x = -TILT;
        const d = Z.createPartBatch();
        const ring = '#9aa2a6';
        d.box(W + 0.03, H + 0.03, 0.17, '#c3c8c9', 0, 0, -0.087);
        PARTS.forEach(function (p) {
            if (p.kind === 'estop') { d.cyl(p.r * 1.35, 0.008, '#f0c419', p.x, p.y, 0.004, 'z', 28); d.cyl(p.r * 0.55, 0.030, p.color, p.x, p.y, 0.020, 'z', 20); d.cyl(p.r, 0.022, p.color, p.x, p.y, 0.044, 'z', 26); return; }
            d.cyl(p.r * 1.3, 0.008, ring, p.x, p.y, 0.004, 'z', 22);
            if (p.kind !== 'lamp') d.cyl(p.r, 0.018, p.color, p.x, p.y, 0.012, 'z', 20);
            if (p.kind === 'switch') d.box(0.010, p.r * 1.8, 0.014, '#e9ecec', p.x, p.y, 0.027);
        });
        const lamp = Z.createPartBatch();
        PARTS.forEach(function (p) { if (p.kind === 'lamp') lamp.cyl(p.r, 0.016, p.color, p.x, p.y, 0.012, 'z', 18); });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(W, H), faceMaterial());
        plate.position.z = 0.0005;
        head.add(mark(new THREE.Mesh(d.build(), e.matte)), mark(new THREE.Mesh(lamp.build(), e.ledA)), mark(plate));
        g.add(head);
        return g;
    }

    /** 扉を開いて中の部品が見えるリモートI/O盤 */
    function buildRemoteIo(e) {
        const g = new THREE.Group();
        const b = Z.createPartBatch();
        const w = 0.80;
        const h = 1.50;
        const d = 0.34;
        const y0 = 0.10;
        const cy = y0 + h / 2;
        const grey = '#c6cbcb';
        b.box(w, y0, d, '#596166', 0, y0 / 2, 0);
        b.box(w, h, 0.02, grey, 0, cy, -d / 2 + 0.01);
        [-1, 1].forEach(function (s) { b.box(0.02, h, d, grey, s * (w / 2 - 0.01), cy, 0); });
        [y0 + 0.01, y0 + h - 0.01].forEach(function (y) { b.box(w, 0.02, d, grey, 0, y, 0); });
        b.box(0.02, h, w - 0.04, grey, -w / 2 - 0.012, cy, d / 2 + w / 2 - 0.02);         // 開いた扉
        b.box(w - 0.08, h - 0.10, 0.012, '#e6e3d6', 0, cy, -d / 2 + 0.03);                // 取付板
        const back = -d / 2 + 0.036;
        // 上の段：光成端箱・光変換器・スイッチ、中の段：リモートI/O、下の段：端子台
        b.box(0.54, 0.070, 0.10, '#2b3035', 0, y0 + 1.33, back + 0.05); b.face('fpatch', 0.53, 0.066, 0, y0 + 1.33, back + 0.1006);
        b.box(0.075, 0.13, 0.08, '#46525a', -0.24, y0 + 1.18, back + 0.04); b.face('mconv', 0.073, 0.128, -0.24, y0 + 1.18, back + 0.0806);
        b.box(0.36, 0.070, 0.10, '#2b3035', 0.06, y0 + 1.18, back + 0.05); b.face('sw24', 0.35, 0.068, 0.06, y0 + 1.18, back + 0.1006);
        const row = function (list, y) {
            const pitch = 0.062;
            const x0 = -(list.length - 1) * pitch / 2;
            b.box(list.length * pitch + 0.05, 0.03, 0.012, '#9aa2a6', 0, y, back + 0.006);
            list.forEach(function (k, i) { b.box(0.059, 0.165, 0.10, '#2d3236', x0 + i * pitch, y, back + 0.06); b.face(k, 0.058, 0.162, x0 + i * pitch, y, back + 0.1106); });
        };
        row(['plc_ps', 'plc_net', 'plc_ditb', 'plc_ditb', 'plc_ditb', 'plc_ditb', 'plc_dotb', 'plc_dotb', 'plc_ai', 'plc_ao'], y0 + 0.94);
        row(['plc_ps', 'plc_net', 'plc_ditb', 'plc_ditb', 'plc_dotb', 'plc_dotb', 'plc_dotb', 'plc_ai', 'plc_ai', 'plc_ao'], y0 + 0.66);
        [0.40, 0.24].forEach(function (dy) {
            b.box(0.62, 0.05, 0.05, '#d9d2b4', 0, y0 + dy, back + 0.03);
            for (let i = 0; i < 20; i++) b.box(0.004, 0.052, 0.052, '#6b6a5c', -0.295 + i * 0.031, y0 + dy, back + 0.03);
        });
        [0.80, 0.52, 0.32].forEach(function (dy) { b.box(0.64, 0.045, 0.05, '#aeb5b8', 0, y0 + dy, back + 0.03); });       // 配線ダクト
        for (let i = 0; i < 8; i++) b.tube([[-0.26 + i * 0.075, y0 + 0.22, back + 0.05], [-0.26 + i * 0.075, y0 + 0.10, back + 0.07], [-0.26 + i * 0.075, 0.03, back + 0.08]], 0.008, i % 2 ? '#3c4246' : '#45ad70', 0.02, 6);
        b.tube([[-0.33, 0.03, back + 0.05], [-0.33, y0 + 1.33, back + 0.05], [-0.26, y0 + 1.33, back + 0.05]], 0.009, '#e2cb22', 0.05, 8);      // 電気室からの光ケーブル
        g.add(mark(new THREE.Mesh(b.build(), e.matte)));
        const l = Z.createPartBatch();
        for (let i = 0; i < 10; i++) l.box(0.006, 0.006, 0.001, '#54ff92', -0.09 + i * 0.032, y0 + 1.202, back + 0.1012);
        g.add(mark(new THREE.Mesh(l.build(), e.ledA)));
        const sign = Z.makeBox(0.46, 0.085, 0.008, signMaterial(), 0, y0 + h - 0.075, d / 2 - 0.004);
        g.add(sign);
        return g;
    }
    let sign = null;
    const signMaterial = function () { if (!sign) sign = Z.makeSignMaterial(['リモートI/O盤（RIO）'], '#1c4a78', '#ffffff', 0.46, 0.085); return sign; };

    /** 1台分の部品を、置く場所の数だけ並べた1つの形状にする（色と絵柄の情報も写す。描画の数を増やさないため） */
    function repeatPart(mesh, places) {
        const src = mesh.geometry;
        const n = src.attributes.position.count;
        const out = new THREE.BufferGeometry();
        const mats = places.map(function (p) { return new THREE.Matrix4().makeTranslation(p[0], 0, p[1]).multiply(mesh.matrixWorld); });
        Object.keys(src.attributes).forEach(function (k) {
            const a = src.attributes[k];
            const arr = new a.array.constructor(a.array.length * places.length);
            mats.forEach(function (m, i) {
                const c = a.clone();
                if (k === 'position') c.applyMatrix4(m); else if (k === 'normal') c.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(m));
                arr.set(c.array, i * a.array.length);
            });
            out.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
        });
        const index = [];
        for (let i = 0; i < places.length; i++) for (let j = 0; j < (src.index ? src.index.count : n); j++) index.push(i * n + (src.index ? src.index.getX(j) : j));
        out.setIndex(index);
        src.dispose();
        const r = new THREE.Mesh(out, mesh.material);
        Object.assign(r.userData, mesh.userData);
        r.castShadow = mesh.castShadow;
        r.receiveShadow = mesh.receiveShadow;
        return r;
    }

    function addFieldPanels(root, layout, line) {
        const e = Z.getElecMaterials();
        const put = function (list, id, build) {
            if (!list.length) return null;
            const g = new THREE.Group();
            g.name = id;
            const one = build(e);
            one.updateMatrixWorld(true);
            const parts = [];
            one.traverse(function (m) { if (m.isMesh) parts.push(m); });
            parts.forEach(function (m) { g.add(repeatPart(m, list)); });
            Z.tagEquipment(g, id);
            root.add(g);
            return g;
        };
        return { op: put(layout.FIELD_PANELS.op, line + '_local_panel', buildOperatorPanel), rio: put(layout.FIELD_PANELS.rio, line + '_rio', buildRemoteIo) };
    }
    Z.addFieldPanels = addFieldPanels;
})(window);
