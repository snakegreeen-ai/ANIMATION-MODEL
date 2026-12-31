/**
 * V37 ZRM ペイオフリール（POR）付近の、タッチパネル付き自立操作盤
 * コイルカーの動きが見える所に立ち、装入の段階・外径・幅・PHOTO CELL の状態を画面に出す。
 * 画面は、表示する内容が変わった時だけ描き直す。置き場所は lineLayout.js の POR_PANEL
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const ID = 'zrm_por_panel';
    const FONT = '"Yu Gothic UI","Meiryo",sans-serif';
    const CW = 1024;
    const CH = 640;
    const SW = 0.48;                // タッチパネルの表示部（m）
    const SH = 0.30;
    const TILT = 0.30;              // 画面の傾き（垂直から奥へ倒す量、ラジアン）
    const NEAR = 32;                // この距離(m)より近い時だけ描き直す
    const STAGES = Object.freeze(['待機', '一時停止', '外径の測定', '高さ合わせ', '挿入', 'リールへ受渡し']);
    const C = Object.freeze({ bg: '#0c1a24', panel: '#14303f', on: '#35d07f', off: '#4a6272', warn: '#ffb43a', text: '#eef6fa', sub: '#9dbccd' });
    // 画面の下の押しボタン・表示灯。x・y は操作面の中心から（m）
    const PARTS = Object.freeze([
        { label: '電源', x: -0.25, y: 0.055, r: 0.013, kind: 'lamp', color: '#f2f4ee' }, { label: '運転', x: -0.17, y: 0.055, r: 0.013, kind: 'lamp', color: '#35d46a' }, { label: '異常', x: -0.09, y: 0.055, r: 0.013, kind: 'lamp', color: '#f0a030' },
        { label: '中央／機側', x: -0.23, y: -0.035, r: 0.021, kind: 'switch', color: '#22272b' }, { label: '起動', x: -0.11, y: -0.035, r: 0.017, kind: 'button', color: '#2f9e57' }, { label: '停止', x: -0.02, y: -0.035, r: 0.017, kind: 'button', color: '#c8342c' },
        { label: '非常停止', x: 0.19, y: 0.005, r: 0.042, kind: 'estop', color: '#d3281f' }
    ].map(Object.freeze));

    /** 装入の段階。0〜5。装入していない時は 0 */
    function stageOf(state) {
        const s = state || {};
        const step = Array.isArray(s.steps) ? s.steps[s.stepIndex] : null;
        if (!step || step.type !== 'loading' || s.mode !== 'rolling') return 0;
        const t = s.stepElapsed / step.durationSec;
        if (!isFinite(t) || t < Z.ZRM_LOAD.STOP) return 0;
        if (t < Z.ZRM_LOAD.SCAN[0]) return 1;
        if (t < Z.ZRM_LOAD.SCAN[1]) return 2;
        if (t < Z.ZRM_LOAD.GO[0]) return 3;
        return t < 0.60 ? 4 : 5;
    }

    function plateMaterial(w, h) {
        const c = document.createElement('canvas');
        const s = 1024 / w;
        c.width = 1024;
        c.height = Math.round(h * s);
        const g = c.getContext('2d');
        g.fillStyle = '#c9ced0';
        g.fillRect(0, 0, c.width, c.height);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#1a2126';
        PARTS.forEach(function (p) { g.font = 'bold 30px ' + FONT; g.fillText(p.label, (p.x + w / 2) * s, (h / 2 - p.y + p.r + 0.020) * s); });
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.1 });
    }

    function buildZrmPorPanel(scene, mats) {
        const at = Z.ZRM_LAYOUT.POR_PANEL;
        const e = Z.getElecMaterials();
        const root = new THREE.Group();
        root.position.set(at[0], 0, at[1]);
        const mark = function (m) { m.userData.noTint = true; return m; };
        const b = Z.createPartBatch();
        const grey = '#c3c8c9';
        // 台座・箱・扉（取っ手と鍵、通気口）・ケーブルの立上がり
        b.box(0.70, 0.10, 0.42, '#596166', 0, 0.05, 0);
        b.box(0.70, 0.78, 0.40, grey, 0, 0.49, 0);
        b.box(0.62, 0.68, 0.012, '#d2d6d6', 0, 0.49, 0.205);
        b.box(0.022, 0.13, 0.022, '#3a4146', 0.26, 0.52, 0.222);
        for (let i = 0; i < 5; i++) b.box(0.24, 0.010, 0.006, '#7b8488', -0.10, 0.22 + i * 0.026, 0.213);
        b.box(0.70, 0.52, 0.16, grey, 0, 1.14, -0.12);          // 画面の後ろの支え
        root.add(mark(new THREE.Mesh(b.build(), e.matte)));

        // 押しボタンの面（ゆるい傾き）
        const desk = new THREE.Group();
        desk.position.set(0, 0.955, 0.10);
        desk.rotation.x = -1.05;
        const PW = 0.66;
        const PH = 0.20;
        const d = Z.createPartBatch();
        d.box(0.70, 0.23, 0.10, grey, 0, 0, -0.052);
        const lamp = Z.createPartBatch();
        PARTS.forEach(function (p) {
            if (p.kind === 'estop') { d.cyl(p.r * 1.35, 0.008, '#f0c419', p.x, p.y, 0.004, 'z', 28); d.cyl(p.r * 0.55, 0.030, p.color, p.x, p.y, 0.020, 'z', 20); d.cyl(p.r, 0.022, p.color, p.x, p.y, 0.044, 'z', 26); return; }
            d.cyl(p.r * 1.3, 0.008, '#9aa2a6', p.x, p.y, 0.004, 'z', 22);
            if (p.kind === 'lamp') { lamp.cyl(p.r, 0.016, p.color, p.x, p.y, 0.012, 'z', 18); return; }
            d.cyl(p.r, 0.018, p.color, p.x, p.y, 0.012, 'z', 20);
            if (p.kind === 'switch') d.box(0.010, p.r * 1.8, 0.014, '#e9ecec', p.x, p.y, 0.027);
        });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), plateMaterial(PW, PH));
        plate.position.z = 0.0005;
        desk.add(mark(new THREE.Mesh(d.build(), e.matte)), mark(new THREE.Mesh(lamp.build(), e.ledA)), mark(plate));
        root.add(desk);

        // タッチパネル
        const head = new THREE.Group();
        head.position.set(0, 1.27, 0.03);
        head.rotation.x = -TILT;
        const h = Z.createPartBatch();
        h.box(0.70, 0.44, 0.10, grey, 0, 0, -0.056);
        h.box(SW + 0.05, SH + 0.05, 0.014, '#23282c', 0, 0, 0);
        head.add(mark(new THREE.Mesh(h.build(), e.matte)));
        const canvas = document.createElement('canvas');
        canvas.width = CW;
        canvas.height = CH;
        const g = canvas.getContext('2d');
        const tex = new THREE.CanvasTexture(canvas);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 4;
        const face = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
        face.position.z = 0.0085;
        face.name = 'por_touch_panel';
        ['noTint', 'noDim', 'noShadow', 'selfLit'].forEach(function (f) { face.userData[f] = true; });
        head.add(face);
        root.add(head);
        Z.tagEquipment(root, ID);
        scene.add(root);

        const rect = function (x, y, w, hh, col) { g.fillStyle = col; g.fillRect(x, y, w, hh); };
        const text = function (t, x, y, px, col, align) { g.font = 'bold ' + px + 'px ' + FONT; g.textAlign = align || 'left'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, x, y, CW - 40); };
        const mm = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v * 1000).toLocaleString('ja-JP') + ' mm' : '―'; };
        let key = '';
        let drawn = 0;
        function draw(q) {
            drawn += 1;
            rect(0, 0, CW, CH, C.bg);
            rect(0, 0, CW, 80, '#1b4a68');
            text('コイル装入（POR）', 28, 42, 42, C.text);
            text(q.playing ? '運転中' : '停止中', CW - 28, 42, 34, q.playing ? C.on : C.warn, 'right');
            STAGES.forEach(function (s, i) {
                const x = 24 + (i % 3) * 328;
                const y = 100 + (i > 2 ? 84 : 0);
                rect(x, y, 316, 72, i === q.stage ? '#1f7a4d' : C.panel);
                text(s, x + 158, y + 38, 34, i === q.stage ? '#ffffff' : C.sub, 'center');
            });
            [['高さ用', q.height], ['幅用', q.width]].forEach(function (p, i) {
                const x = 24 + i * 492;
                rect(x, 280, 484, 76, C.panel);
                g.fillStyle = p[1] ? C.warn : C.on;
                g.beginPath(); g.arc(x + 44, 318, 18, 0, Math.PI * 2); g.fill();
                text(p[0] + 'PHOTO CELL ' + (p[1] ? '検出' : '通光'), x + 82, 320, 32, C.text);
            });
            [['外径', mm(q.dia)], ['幅', mm(q.wide)]].forEach(function (p, i) {
                const x = 24 + i * 492;
                rect(x, 368, 484, 100, C.panel);
                text(p[0], x + 24, 420, 36, C.sub);
                text(p[1], x + 460, 420, 52, C.text, 'right');
            });
            [['前進', '#3a5568'], ['後退', '#3a5568'], ['上昇', '#3a5568'], ['下降', '#3a5568']].forEach(function (p, i) {
                const x = 24 + i * 246;
                rect(x, 490, 236, 124, p[1]);
                rect(x, 490, 236, 6, '#7fa0b3');
                text(p[0], x + 118, 554, 44, C.text, 'center');
            });
            tex.needsUpdate = true;
        }
        const pos = new THREE.Vector3();
        /** 毎コマ呼ぶ。cell は PHOTO CELL の状態、camera は省略可（省略時は距離を見ない） */
        function update(state, cell, camera) {
            const c = cell || {};
            const q = { stage: stageOf(state), playing: Boolean(state && state.isPlaying), height: Boolean(c.height), width: Boolean(c.width), dia: c.diameter, wide: c.measured };
            const k = [q.stage, q.playing, q.height, q.width, mm(q.dia), mm(q.wide)].join('|');
            if (k === key) return false;
            if (camera && drawn && root.getWorldPosition(pos).distanceTo(camera.position) > NEAR) return false;
            key = k;
            draw(q);
            return true;
        }
        update(null, null);
        return { root: root, update: update, getDrawCount: function () { return drawn; }, getKey: function () { return key; } };
    }

    Z.zrmLoadStage = stageOf;
    Z.buildZrmPorPanel = buildZrmPorPanel;
})(window);
