/**
 * V9 電気室：HMI端末（机・画面・操作器）
 * 画面には、いま表示しているラインの運転状態を約1秒ごとに描く。
 * 4画面を1枚の画像にまとめ、棟が見えている間だけ描き直す。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const FONT = '"Yu Gothic UI","Meiryo",sans-serif';
    const CW = 512;                 // 1画面の大きさ（画素）
    const CH = 304;
    const C = { bg: '#0b1b28', bar: '#143a56', line: '#2c5673', text: '#dcecf6', sub: '#8fb3c9', on: '#35d07f', off: '#5b7282', warn: '#ffb43a', bad: '#ff5a4d', cyan: '#4fc3f7' };

    /** ライン1本分の画面。getProfile は uiProfileData.js の設定 */
    function createScreens(lineId) {
        const canvas = document.createElement('canvas');
        canvas.width = CW * 2;
        canvas.height = CH * 2;
        const g = canvas.getContext('2d');
        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.anisotropy = 4;
        const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
        const history = [];
        let drawn = 0;

        const text = function (s, x, y, px, color, align) {
            g.fillStyle = color || C.text;
            g.font = 'bold ' + px + 'px ' + FONT;
            g.textAlign = align || 'left';
            g.textBaseline = 'middle';
            g.fillText(String(s), x, y);
        };
        const rect = function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); };
        function frame(title, sub) {
            rect(0, 0, CW, CH, C.bg);
            rect(0, 0, CW, 34, C.bar);
            text(title, 12, 18, 19);
            text(sub, CW - 12, 18, 15, C.sub, 'right');
            rect(0, CH - 24, CW, 24, '#0f2a3d');
            ['監視', '傾向', '単線図', '警報', '保守'].forEach(function (s, i) { rect(8 + i * 100, CH - 21, 92, 18, '#1b4a69'); text(s, 54 + i * 100, CH - 12, 13, C.text, 'center'); });
        }
        /** 運転モニタと同じ項目を使う */
        function valuesOf(st) {
            const pf = Z.UI_PROFILES[lineId];
            if (!st || !st.telemetry) return [];
            return pf.monitor.map(function (m) {
                let v = '-';
                try { v = m.text(st.telemetry, st); } catch (e) { v = '-'; }
                return [m.label, String(v)];
            });
        }
        function drawMain(st, blink) {
            frame(Z.UI_PROFILES[lineId].shortName + ' 運転監視', st && st.isPlaying ? '自動運転中' : '停止中');
            const vals = valuesOf(st).slice(0, 10);
            vals.forEach(function (v, i) {
                const x = 10 + (i % 2) * 250;
                const y = 44 + Math.floor(i / 2) * 36;
                rect(x, y, 242, 31, '#10293b');
                text(v[0], x + 7, y + 16, 13, C.sub);
                g.save(); g.beginPath(); g.rect(x + 96, y, 144, 31); g.clip();
                text(v[1], x + 236, y + 16, v[1].length > 14 ? 13 : 17, C.on, 'right');
                g.restore();
            });
            // 設備の並びと、稼働中の印
            const n = 9;
            const active = st && st.telemetry && st.telemetry.activeEquipment ? st.telemetry.activeEquipment.length : 0;
            g.strokeStyle = C.cyan; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 252); g.lineTo(CW - 20, 252); g.stroke();
            for (let i = 0; i < n; i++) {
                const x = 34 + i * 55;
                const on = st && st.isPlaying && i < Math.max(2, Math.min(n, Math.round(active / 2)));
                rect(x - 14, 238, 28, 28, on ? (blink && i % 3 === 0 ? '#6cf0a8' : C.on) : C.off);
                rect(x - 9, 243, 18, 18, C.bg);
            }
        }
        function drawTrend(st) {
            frame('トレンド', '直近 90 秒');
            rect(12, 44, CW - 24, 190, '#071420');
            g.strokeStyle = '#17364a'; g.lineWidth = 1;
            for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(12, 44 + i * 31.7); g.lineTo(CW - 12, 44 + i * 31.7); g.stroke(); }
            for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(12 + i * 54, 44); g.lineTo(12 + i * 54, 234); g.stroke(); }
            [['速度', C.warn, 0], ['荷重', C.on, 1], ['張力', C.cyan, 2]].forEach(function (d) {
                let max = 1;
                history.forEach(function (h) { max = Math.max(max, h[d[2]]); });
                g.strokeStyle = d[1]; g.lineWidth = 2.5; g.beginPath();
                history.forEach(function (h, i) { const x = 12 + (CW - 24) * i / 89; const y = 228 - 172 * h[d[2]] / max * (0.92 - d[2] * 0.12); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
                g.stroke();
                rect(24 + d[2] * 160, 246, 18, 6, d[1]);
                const last = history[history.length - 1];
                text(d[0] + '  ' + (last ? Math.round(last[d[2]]).toLocaleString('ja-JP') : '-'), 50 + d[2] * 160, 250, 15);
            });
        }
        function drawSingleLine(st) {
            frame('受配電 単線図', '22 kV 受電中');
            const cb = function (x, y, on) { rect(x - 9, y - 9, 18, 18, on ? C.bad : C.on); };
            const wire = function (a) { g.beginPath(); a.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); };
            const tr = function (x, y) { g.beginPath(); g.arc(x, y - 6, 11, 0, 7); g.moveTo(x + 11, y + 8); g.arc(x, y + 8, 11, 0, 7); g.stroke(); };
            g.lineWidth = 3;
            g.strokeStyle = '#e8574c'; wire([[60, 42], [60, 78]]); wire([[24, 78], [230, 78]]); wire([[190, 78], [190, 104]]); cb(60, 60, true); cb(190, 92, true);
            text('22 kV', 28, 66, 13, '#ff9a90', 'right'); tr(190, 116);
            g.strokeStyle = '#f0a04a'; wire([[190, 136], [190, 152]]); wire([[24, 152], [488, 152]]);
            text('3.3 kV', 480, 140, 13, '#ffc78a', 'right');
            const run = st && st.isPlaying;
            [['主機', 60, run], ['ポンプ', 140, run], ['ファン', 220, run], ['SC', 300, true]].forEach(function (d) { g.strokeStyle = '#f0a04a'; wire([[d[1], 152], [d[1], 190]]); cb(d[1], 168, d[2]); text(d[0], d[1], 202, 14, C.text, 'center'); });
            g.strokeStyle = '#f0a04a'; wire([[410, 152], [410, 172]]); cb(410, 164, true); tr(410, 184);
            g.strokeStyle = C.cyan; wire([[410, 204], [410, 224]]); wire([[330, 224], [490, 224]]); text('440 V', 486, 212, 13, '#a9dcff', 'right');
            [350, 380, 440, 470].forEach(function (x, i) { g.strokeStyle = C.cyan; wire([[x, 224], [x, 258]]); cb(x, 240, run || i < 2); });
            text('赤：入　緑：切', 16, 252, 14, C.sub);
        }
        function drawAlarm(st, blink) {
            frame('警報・設備状態', '重故障 0　軽故障 0');
            const rows = [['制御LAN（二重化）', '正常'], ['PLC CPU 1系／2系', '制御中／待機'], ['DC 24 V 電源（AVR）', '24.1 V'], ['UPS', '給電中　充電 100 %'], ['電気室 室温', '26 ℃'], ['ケーブル室 火災感知', '異常なし']];
            rows.forEach(function (r, i) { rect(12, 44 + i * 30, CW - 24, 26, i % 2 ? '#10293b' : '#0d2230'); rect(20, 51 + i * 30, 12, 12, C.on); text(r[0], 42, 58 + i * 30, 15); text(r[1], CW - 24, 58 + i * 30, 15, C.on, 'right'); });
            const step = st && st.steps && st.steps[st.stepIndex] ? '工程 ' + (st.stepIndex + 1) + '/' + st.steps.length : '';
            rect(12, 232, CW - 24, 30, st && st.mode === 'roll_change' && blink ? '#6a4a12' : '#143a56');
            text(st && st.mode === 'roll_change' ? 'ロール組替中' : step, 24, 248, 16);
        }
        const num = function (v) { return typeof v === 'number' && isFinite(v) ? Math.max(0, v) : 0; };

        return {
            material: material,
            texture: texture,
            /** 画面 i の範囲（uv） */
            uv: function (i) { const x = i % 2; const y = 1 - (i >> 1); return [x / 2 + 0.001, y / 2 + 0.001, (x + 1) / 2 - 0.001, (y + 1) / 2 - 0.001]; },
            draw: function (st) {
                drawn += 1;
                const t = st && st.telemetry ? st.telemetry : {};
                history.push([num(t.lineSpeedMpm), num(t.rollingForceKn), num(t.tensionInKn) + num(t.tensionOutKn)]);
                while (history.length > 90) history.shift();
                const blink = drawn % 2 === 0;
                [function () { drawMain(st, blink); }, function () { drawTrend(st); }, function () { drawSingleLine(st); }, function () { drawAlarm(st, blink); }].forEach(function (fn, i) {
                    g.save(); g.translate((i % 2) * CW, (i >> 1) * CH); g.beginPath(); g.rect(0, 0, CW, CH); g.clip();
                    fn();
                    g.restore();
                });
                texture.needsUpdate = true;
            },
            getDrawCount: function () { return drawn; }
        };
    }

    /** 端末1組（机・画面・本体・椅子）。画面は +Z（座る側）を向く */
    function buildWorkstation(h, y0, screens) {
        const m = Z.createPartBatch();
        const s = Z.createPartBatch();
        const scr = Z.createPartBatch();
        const n = h.screens;
        const pitch = 0.60;
        const w = n * pitch + 0.30;
        m.box(w, 0.035, 0.80, '#d9d5c8', 0, 0.72, 0);
        [-1, 1].forEach(function (k) { m.box(0.04, 0.70, 0.72, '#8b9297', k * (w / 2 - 0.05), 0.35, 0); });
        m.box(w - 0.12, 0.42, 0.02, '#8b9297', 0, 0.46, -0.34);
        s.box(w - 0.3, 0.030, 0.030, '#aab1b5', 0, 0.98, -0.26);
        for (let i = 0; i < n; i++) {
            const x = (i - (n - 1) / 2) * pitch;
            s.cyl(0.016, 0.26, '#8f969a', x, 0.86, -0.26, 'y', 10);
            m.box(0.565, 0.350, 0.035, '#1b1e21', x, 1.02, -0.20);
            const uv = screens.uv(h.list[i]);
            scr.quad([x - 0.27, 0.858, -0.1818], [x + 0.27, 0.858, -0.1818], [x + 0.27, 1.182, -0.1818], [x - 0.27, 1.182, -0.1818], [0, 0, 1], [1, 1, 1], uv);
            if (i % 2 === 0) { m.box(0.42, 0.018, 0.15, '#26292d', x + 0.05, 0.747, 0.14); m.face('keyb', 0.41, 0.14, x + 0.05, 0.7568, 0.14, 'y'); m.box(0.058, 0.022, 0.095, '#26292d', x + 0.34, 0.748, 0.15); }
            if (i % 2 === 0) { m.box(0.19, 0.42, 0.44, '#2b2f33', x - 0.10, 0.23, -0.06); m.face('pdu', 0.15, 0.03, x - 0.10, 0.38, 0.1606); m.box(0.010, 0.010, 0.002, '#54ff92', x - 0.05, 0.32, 0.161); }
        }
        // 非常停止ボタンと電話機、椅子
        m.box(0.10, 0.06, 0.10, '#e6c21f', w / 2 - 0.12, 0.768, 0.05);
        m.cyl(0.026, 0.03, '#d6352a', w / 2 - 0.12, 0.812, 0.05, 'y', 16);
        m.box(0.16, 0.045, 0.20, '#3a3f44', -w / 2 + 0.13, 0.76, 0.10);
        const chairs = n > 2 ? [-0.62, 0.62] : [0];
        chairs.forEach(function (x) {
            m.box(0.46, 0.07, 0.44, '#2f4a63', x, 0.46, 0.66);
            m.box(0.42, 0.46, 0.06, '#2f4a63', x, 0.76, 0.90);
            s.cyl(0.024, 0.36, '#8f969a', x, 0.26, 0.66, 'y', 10);
            [0, 1, 2, 3, 4].forEach(function (k) { const a = k * Math.PI * 0.4; m.tube([[x, 0.09, 0.66], [x + Math.cos(a) * 0.27, 0.06, 0.66 + Math.sin(a) * 0.27]], 0.017, '#2b2f33', 0, 6); });
        });
        const mats = Z.getElecMaterials();
        const g = new THREE.Group();
        g.position.set(h.x, y0, h.z);
        const a = new THREE.Mesh(m.build(), mats.matte);
        a.receiveShadow = true;
        g.add(a, new THREE.Mesh(s.build(), mats.metal), new THREE.Mesh(scr.build(), screens.material));
        g.children.forEach(function (o) { o.userData.noTint = true; o.userData.noDim = true; });
        return g;
    }

    Z.elecHmiKit = Object.freeze({ createScreens: createScreens, buildWorkstation: buildWorkstation });
})(window);
