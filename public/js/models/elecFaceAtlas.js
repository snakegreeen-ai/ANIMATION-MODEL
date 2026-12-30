/**
 * V9 電気室：部品前面の絵柄帳（アトラス）
 * ・PLC、リレー、遮断器、計器、銘板などの前面を1枚の画像へまとめて描き、全部の盤で共有する
 * ・表示灯と画面だけを別の画像（発光用）へも描く
 * 特定の製造者の製品・商標は写さず、一般的な形だけを表す
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const SIZE = 2048;
    const PAD = 3;
    const FONT = '"Yu Gothic UI","Meiryo",sans-serif';

    /** 盤の銘板（種類ごとに1枚） */
    const PLATES = {
        hhv_in: '22kV 受電盤', hhv_vt: '22kV 計器用変圧器・避雷器盤', hhv_fd: '22kV 変圧器一次盤', prot: '保護継電器盤',
        hv_in: '3.3kV 受電盤', hv_fd: '3.3kV フィーダ盤', hv_st: '3.3kV 電動機盤', hv_sc: '進相コンデンサ盤', tr: '変圧器盤',
        drv_conv: 'コンバータ盤', drv_inv: 'インバータ盤', drv_cap: '直流平滑・フィルタ盤', drv_ctl: 'ドライブ制御盤', vvvf: 'VVVF盤', drv_aux: 'リアクトル・制動盤', drv_wcu: '純水冷却装置',
        lv_in: '低圧受電盤', mcc: 'MCC', dist: '動力分電盤', dist100: '制御電源分電盤',
        plc_cpu: 'PLC CPU盤', plc_io: 'PLC I/O盤', plc_hs: '高速制御PLC盤', ry: '継電器盤', safety: '安全制御盤', net: 'ネットワーク盤',
        srv: 'プロセス計算機', sto: 'データ保存装置', rnet: '計算機ネットワーク', inst: '特殊計装盤', ups: '無停電電源装置', batt: '蓄電池盤', dcps: '直流電源盤'
    };
    const SIGNS = {
        cable_b1: '地下ケーブル室', hv: '高圧室', tr: '変圧器室', drive: 'ドライブ室', lv: '低圧・MCC室',
        cable_mid: '中間ケーブル室', plc: 'PLC室', pcs: 'プロコン室', inst: '特殊計装室', ups: '無停電電源室'
    };
    /** ケーブルの区分。色は見分けるための表示色（実機のケーブルは黒や灰色が多い） */
    const CLASSES = {
        hhv: { name: '高高圧 22 kV', color: '#c8322b' },
        hv: { name: '高圧 3.3 kV', color: '#f0a040' },
        lv: { name: '低圧 440/220/100 V', color: '#4f93d8' },
        elv: { name: '極低圧 DC24 V・4-20 mA', color: '#45ad70' },
        com: { name: '極低圧 通信・光', color: '#e6d640' }
    };

    function buildAtlas() {
        const cv = document.createElement('canvas');
        const ev = document.createElement('canvas');
        cv.width = cv.height = SIZE;
        ev.width = ev.height = SIZE / 2;
        const g = cv.getContext('2d');
        const e = ev.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, SIZE, SIZE);
        e.fillStyle = '#000';
        e.fillRect(0, 0, SIZE, SIZE);
        e.scale(0.5, 0.5);
        const cells = {};
        const queue = [];
        let seed = 7;
        const rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

        // ---- 描画の部品 ----
        const R = function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); };
        const E = function (x, y, w, h, c) { R(x, y, w, h, c); e.fillStyle = c; e.fillRect(x, y, w, h); };
        const B = function (x, y, w, h, c, lw) { g.strokeStyle = c; g.lineWidth = lw || 1; g.strokeRect(x, y, w, h); };
        const dot = function (ctx, x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
        const O = function (x, y, r, c) { dot(g, x, y, r, c); };
        const T = function (s, x, y, px, c, al, lit) {
            [g, lit ? e : null].forEach(function (k) {
                if (!k) return;
                k.fillStyle = c || '#222';
                k.font = 'bold ' + px + 'px ' + FONT;
                k.textAlign = al || 'left';
                k.textBaseline = 'middle';
                k.fillText(s, x, y);
            });
        };
        const lamp = function (x, y, r, c, on) { O(x, y, r + 1, '#15181b'); O(x, y, r, on === false ? '#4a4f52' : c); if (on !== false) dot(e, x, y, r, c); };
        const screw = function (x, y, r) { O(x, y, r, '#8d9296'); O(x, y, r * 0.8, '#c9ccce'); g.strokeStyle = '#4c5154'; g.lineWidth = Math.max(1, r * 0.3); g.beginPath(); g.moveTo(x - r * 0.6, y); g.lineTo(x + r * 0.6, y); g.moveTo(x, y - r * 0.6); g.lineTo(x, y + r * 0.6); g.stroke(); };
        const terms = function (x, y, w, n, r) { for (let i = 0; i < n; i++) screw(x + w * (i + 0.5) / n, y, r); };
        const port = function (x, y, w, h, on) { R(x, y, w, h, '#9aa0a4'); R(x + 2, y + 2, w - 4, h - 3, '#101214'); if (on) { E(x + 1, y - 4, 4, 3, '#37e36a'); E(x + w - 5, y - 4, 4, 3, '#ffb52e'); } };
        const vents = function (x, y, w, h, n, c) { for (let i = 0; i < n; i++) R(x, y + h * i / n, w, h / n * 0.45, c || '#1b1e21'); };
        const plot = function (x, y, w, h, c, f) { [g, e].forEach(function (k) { k.strokeStyle = c; k.lineWidth = 2; k.beginPath(); for (let i = 0; i <= 40; i++) { const v = f(i / 40); k[i ? 'lineTo' : 'moveTo'](x + w * i / 40, y + h * (1 - v)); } k.stroke(); }); };
        const face = function (name, w, h, draw) { queue.push({ name: name, w: w, h: h, draw: draw }); };

        // ---- PLC ----
        const plcBody = function (w, h, label, bar) { R(0, 0, w, h, '#454b51'); R(2, 2, w - 4, 18, bar || '#30353a'); T(label, w / 2, 11, 13, '#f2f4f5', 'center'); B(0.5, 0.5, w - 1, h - 1, '#23272b'); };
        const ioLeds = function (w, on) { R(6, 24, w - 12, 46, '#1d2124'); for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const x = 11 + c * (w - 22) / 7; const y = 30 + r * 11; if (rnd() < on) E(x - 2.4, y - 2.4, 5, 5, '#38e070'); else R(x - 2.4, y - 2.4, 5, 5, '#3c4246'); } };
        const conn40 = function (w, y) { R(w / 2 - 15, y, 30, 74, '#1a1c1e'); for (let i = 0; i < 10; i++) R(w / 2 - 10, y + 5 + i * 6.7, 20, 3, '#c9b469'); };
        const tb18 = function (w) { R(8, 80, w - 16, 168, '#22262a'); for (let i = 0; i < 9; i++) { screw(w * 0.32, 91 + i * 18, 6); screw(w * 0.68, 91 + i * 18, 6); } };
        face('plc_ps', 92, 256, function (w, h) { plcBody(w, h, '電源'); lamp(18, 34, 5, '#38e070'); T('POWER', 30, 34, 11, '#dfe4e7'); R(8, 130, w - 16, 114, '#22262a'); for (let i = 0; i < 6; i++) screw(w / 2, 141 + i * 18, 7); vents(12, 56, w - 24, 58, 7); });
        face('plc_cpu', 92, 256, function (w, h) { plcBody(w, h, 'CPU', '#1f5f8b'); ['MODE', 'RUN', 'ERR', 'USER', 'BAT'].forEach(function (s, i) { lamp(16, 34 + i * 13, 4, i < 2 ? '#38e070' : '#ff4a3d', i < 2); T(s, 26, 34 + i * 13, 10, '#e5e9eb'); }); R(16, 108, 60, 34, '#2b3034'); O(46, 125, 12, '#14171a'); R(43, 113, 6, 20, '#c5c9cc'); T('RUN', 24, 150, 9, '#cfd4d7'); T('STOP', 54, 150, 9, '#cfd4d7'); port(14, 166, 28, 26, true); port(50, 166, 28, 26, true); R(20, 208, 22, 12, '#14171a'); R(14, 230, 64, 14, '#e8e4d2'); });
        face('plc_red', 92, 256, function (w, h) { plcBody(w, h, '二重化', '#7a3f7a'); ['ACT', 'SYNC', 'SBY'].forEach(function (s, i) { lamp(16, 36 + i * 15, 4, '#38e070', i < 2); T(s, 26, 36 + i * 15, 10, '#e5e9eb'); }); [104, 160].forEach(function (y) { R(20, y, 52, 34, '#1b6ea8'); O(34, y + 17, 9, '#0f1316'); O(58, y + 17, 9, '#0f1316'); }); });
        face('plc_net', 92, 256, function (w, h) { plcBody(w, h, 'NET', '#256b52'); for (let i = 0; i < 6; i++) lamp(16 + (i % 2) * 38, 34 + Math.floor(i / 2) * 13, 4, i === 5 ? '#ff4a3d' : '#38e070', i !== 5); [92, 140].forEach(function (y) { port(26, y, 40, 34, true); }); T('P1', 14, 109, 11, '#dfe4e7'); T('P2', 14, 157, 11, '#dfe4e7'); R(14, 200, 64, 30, '#30353a'); T('光/LAN', w / 2, 215, 12, '#dfe4e7', 'center'); });
        face('plc_di', 92, 256, function (w, h) { plcBody(w, h, 'DI 32', '#2f7a45'); ioLeds(w, 0.45); conn40(w, 86); conn40(w, 170); });
        face('plc_do', 92, 256, function (w, h) { plcBody(w, h, 'DO 32', '#a0402f'); ioLeds(w, 0.32); conn40(w, 86); conn40(w, 170); });
        face('plc_ditb', 92, 256, function (w, h) { plcBody(w, h, 'DI 16', '#2f7a45'); ioLeds(w, 0.5); tb18(w); });
        face('plc_dotb', 92, 256, function (w, h) { plcBody(w, h, 'DO 16', '#a0402f'); ioLeds(w, 0.4); tb18(w); });
        face('plc_ai', 92, 256, function (w, h) { plcBody(w, h, 'AI 8', '#2d5da1'); lamp(18, 34, 4, '#38e070'); T('RUN', 28, 34, 10, '#e5e9eb'); lamp(18, 48, 4, '#ff4a3d', false); T('ERR', 28, 48, 10, '#e5e9eb'); T('4-20mA', w / 2, 66, 13, '#cfe0f5', 'center'); tb18(w); });
        face('plc_ao', 92, 256, function (w, h) { plcBody(w, h, 'AO 4', '#8a6a1e'); lamp(18, 34, 4, '#38e070'); T('RUN', 28, 34, 10, '#e5e9eb'); T('±10V', w / 2, 60, 14, '#f2e4bd', 'center'); tb18(w); });
        face('plc_cnt', 92, 256, function (w, h) { plcBody(w, h, 'PG計数', '#5a4a8a'); for (let i = 0; i < 6; i++) lamp(18 + (i % 2) * 34, 34 + Math.floor(i / 2) * 14, 4, '#38e070', i % 3 !== 2); conn40(w, 86); R(14, 176, 64, 62, '#30353a'); T('CH1', 20, 192, 12, '#dfe4e7'); T('CH2', 20, 216, 12, '#dfe4e7'); });
        face('plc_blank', 92, 256, function (w, h) { plcBody(w, h, '空き'); B(12, 34, w - 24, h - 50, '#363b40', 2); });
        face('rio_com', 100, 220, function (w, h) { R(0, 0, w, h, '#e7e8e4'); R(0, 0, w, 20, '#256b52'); T('リモート', w / 2, 10, 13, '#fff', 'center'); ['PW', 'RUN', 'LINK', 'ERR'].forEach(function (s, i) { lamp(16, 36 + i * 15, 4, i === 3 ? '#ff4a3d' : '#22c65a', i !== 3); T(s, 27, 36 + i * 15, 11, '#30353a'); }); port(28, 108, 44, 32, true); port(28, 156, 44, 32, true); });
        [['rio_di', 'DI', '#2f7a45'], ['rio_do', 'DO', '#a0402f'], ['rio_ai', 'AI', '#2d5da1']].forEach(function (d) {
            face(d[0], 52, 220, function (w, h) { R(0, 0, w, h, '#e7e8e4'); R(0, 0, w, 20, d[2]); T(d[1], w / 2, 10, 13, '#fff', 'center'); for (let i = 0; i < 8; i++) { const y = 32 + i * 8; if (rnd() < 0.5) E(w / 2 - 14, y, 10, 5, '#22c65a'); else R(w / 2 - 14, y, 10, 5, '#a9aeac'); if (rnd() < 0.5) E(w / 2 + 4, y, 10, 5, '#22c65a'); else R(w / 2 + 4, y, 10, 5, '#a9aeac'); } for (let i = 0; i < 8; i++) { R(6, 104 + i * 14, 16, 9, '#2b2f33'); R(30, 104 + i * 14, 16, 9, '#2b2f33'); O(26, 108 + i * 14, 2, '#c96a2a'); } B(0.5, 0.5, w - 1, h - 1, '#9ca19e'); });
        });

        // ---- リレー・タイマー・信号機器 ----
        const socket = function (w, h, c) { R(0, 0, w, h, c || '#2a2e32'); terms(2, 11, w - 4, 4, 5); terms(2, h - 11, w - 4, 4, 5); };
        const ryDraw = function (c, on) { return function (w, h) { socket(w, h); R(5, 24, w - 10, h - 48, '#d9e2e4'); R(9, 30, w - 18, 26, c); R(11, 60, w - 22, 12, '#b98a4a'); R(11, 76, w - 22, 5, '#c9ced0'); lamp(w / 2, h - 32, 4, '#38e070', on); T('RY', w / 2, 43, 13, '#fff', 'center'); B(5, 24, w - 10, h - 48, '#7d8a8e', 1.5); }; };
        face('ry_on', 56, 128, ryDraw('#2d6ea8', true));
        face('ry_off', 56, 128, ryDraw('#2d6ea8', false));
        face('ry_ac', 56, 128, ryDraw('#b0412f', true));
        face('ry_big', 90, 150, function (w, h) { socket(w, h); R(6, 26, w - 12, h - 52, '#d9e2e4'); [16, 52].forEach(function (x) { R(x, 36, 24, 34, '#b9652c'); R(x + 3, 76, 18, 8, '#c9b469'); }); T('補助継電器', w / 2, 96, 13, '#30353a', 'center'); B(6, 26, w - 12, h - 52, '#7d8a8e', 1.5); });
        face('timer', 72, 128, function (w, h) { socket(w, h); R(4, 22, w - 8, h - 44, '#3a3f44'); O(w / 2, 62, 22, '#e6e3d6'); g.strokeStyle = '#c0392b'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, 62); g.lineTo(w / 2 + 14, 48); g.stroke(); lamp(14, 32, 4, '#38e070'); lamp(w - 14, 32, 4, '#ff9d2e'); T('TIMER', w / 2, 95, 11, '#f1f3f4', 'center'); });
        face('safety', 60, 220, function (w, h) { R(0, 0, w, h, '#d8b41c'); terms(2, 12, w - 4, 4, 5); terms(2, 30, w - 4, 4, 5); terms(2, h - 12, w - 4, 4, 5); terms(2, h - 30, w - 4, 4, 5); R(6, 46, w - 12, h - 92, '#2c3034'); T('SAFETY', w / 2, 60, 12, '#ffd84a', 'center'); ['PWR', 'CH1', 'CH2', 'OUT'].forEach(function (s, i) { lamp(17, 80 + i * 20, 5, '#38e070'); T(s, 27, 80 + i * 20, 11, '#eef1f2'); }); });
        face('iso', 46, 150, function (w, h) { R(0, 0, w, h, '#2f5f8f'); terms(2, 12, w - 4, 3, 5); terms(2, h - 12, w - 4, 3, 5); R(5, 26, w - 10, h - 52, '#f0f1ee'); lamp(w / 2, 38, 4, '#38e070'); T('変換器', w / 2, 58, 12, '#2a2e32', 'center'); T('4-20', w / 2, 78, 12, '#2a2e32', 'center'); T('1-5V', w / 2, 94, 12, '#2a2e32', 'center'); });
        face('spd', 60, 130, function (w, h) { R(0, 0, w, h, '#d5d8d6'); terms(4, 12, w - 8, 3, 6); R(6, 28, w - 12, 62, '#2f7a45'); T('SPD', w / 2, 48, 15, '#fff', 'center'); R(16, 66, w - 32, 12, '#6fe08d'); terms(4, h - 12, w - 8, 3, 6); });

        // ---- 遮断器・ヒューズ・開閉器 ----
        for (let p = 1; p <= 3; p++) {
            face('cp' + p, 40 * p, 150, function (w, h) {
                R(0, 0, w, h, '#26292c');
                for (let i = 0; i < p; i++) { screw(20 + i * 40, 14, 8); screw(20 + i * 40, h - 14, 8); if (i) R(i * 40 - 1, 0, 2, h, '#0f1112'); }
                R(6, 32, w - 12, 84, '#34383c');
                R(w / 2 - 12, 46, 24, 44, '#0e1011');
                R(w / 2 - 10, 48, 20, 20, '#f3f4f2');
                T('I', w / 2, 58, 13, '#2a2e32', 'center');
                T('CP', 10, 40, 10, '#e9ecee');
                T((p === 1 ? '3A' : p === 2 ? '5A' : '10A'), w / 2, 104, 14, '#ffd84a', 'center');
            });
        }
        const mccb = function (label, amp, n, col, elb) {
            return function (w, h) {
                R(0, 0, w, h, col || '#2b2f33');
                terms(4, h * 0.075, w - 8, n, w / n * 0.26);
                terms(4, h * 0.925, w - 8, n, w / n * 0.26);
                for (let i = 1; i < n; i++) { R(w * i / n - 2, 0, 4, h * 0.15, '#101214'); R(w * i / n - 2, h * 0.85, 4, h * 0.15, '#101214'); }
                R(w * 0.06, h * 0.17, w * 0.88, h * 0.66, '#373c41');
                R(w * 0.10, h * 0.20, w * 0.80, h * 0.20, '#e9e7dc');
                T(label, w / 2, h * 0.255, h * 0.075, '#1e2225', 'center');
                T(amp, w / 2, h * 0.345, h * 0.085, '#a52a22', 'center');
                R(w * 0.33, h * 0.44, w * 0.34, h * 0.30, '#0d0f10');
                R(w * 0.37, h * 0.455, w * 0.26, h * 0.13, '#5b6167');
                T('ON', w * 0.20, h * 0.50, h * 0.055, '#fff', 'center');
                T('OFF', w * 0.20, h * 0.68, h * 0.055, '#fff', 'center');
                if (elb) { R(w * 0.72, h * 0.48, w * 0.16, h * 0.08, '#f1c21b'); T('TEST', w * 0.80, h * 0.60, h * 0.04, '#fff', 'center'); lamp(w * 0.80, h * 0.70, w * 0.03, '#ff4a3d', false); } else O(w * 0.80, h * 0.62, w * 0.04, '#c0392b');
            };
        };
        face('ffb30', 110, 170, mccb('FFB 3P', '30A', 3));
        face('ffb100', 120, 200, mccb('FFB 3P', '100A', 3));
        face('ffb225', 130, 230, mccb('FFB 3P', '225A', 3));
        face('ffb400', 150, 260, mccb('FFB 3P', '400A', 3));
        face('ffb2p', 76, 160, mccb('FFB 2P', '20A', 2));
        face('elb', 120, 200, mccb('ELB 3P', '30A', 3, '#33434a', true));
        face('acb', 230, 260, function (w, h) { R(0, 0, w, h, '#3d434a'); B(3, 3, w - 6, h - 6, '#17191c', 4); T('ACB 1600A', w / 2, 24, 19, '#fff', 'center'); R(18, 46, 110, 74, '#151719'); E(22, 50, 102, 38, '#8fd6c0'); T('612 A', 73, 70, 24, '#0c3a2c', 'center', true); terms(22, 104, 100, 5, 6); R(146, 50, 64, 32, '#45ad70'); T('入', 178, 66, 22, '#fff', 'center'); R(146, 92, 64, 32, '#c0392b'); T('切', 178, 108, 22, '#fff', 'center'); R(18, 138, 90, 28, '#e9e7dc'); T('蓄勢 済', 63, 152, 17, '#a56a12', 'center'); R(146, 138, 64, 28, '#c0392b'); T('ON', 178, 152, 18, '#fff', 'center'); R(30, 186, w - 60, 46, '#22262a'); R(44, 196, w - 88, 14, '#8b9196'); });
        face('mc', 110, 150, function (w, h) { R(0, 0, w, h, '#33383d'); terms(4, 13, w - 8, 4, 8); terms(4, h - 13, w - 8, 4, 8); R(8, 32, w - 16, 84, '#e6e4d9'); R(20, 48, w - 40, 30, '#33383d'); T('MC', w / 2, 63, 18, '#fff', 'center'); T('AC220V', w / 2, 96, 14, '#30353a', 'center'); });
        face('thr', 110, 90, function (w, h) { R(0, 0, w, h, '#2a2e32'); R(6, 8, w - 12, 46, '#e6e4d9'); O(30, 31, 14, '#3a3f44'); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 31); g.lineTo(38, 22); g.stroke(); R(56, 16, 18, 14, '#4f93d8'); R(80, 16, 18, 14, '#c0392b'); T('THR', 76, 43, 12, '#30353a', 'center'); terms(4, h - 14, w - 8, 5, 7); });
        face('fuseh', 100, 150, function (w, h) { R(0, 0, w, h, '#e4e2d7'); for (let i = 0; i < 3; i++) { const x = 4 + i * 32; R(x, 26, 28, h - 52, '#f4f3ec'); B(x, 26, 28, h - 52, '#a9a79b', 1.5); R(x + 6, 36, 16, 34, '#cfcabb'); lamp(x + 14, 84, 4, '#ff7a2e', false); T('10A', x + 14, 102, 11, '#a52a22', 'center'); screw(x + 14, 13, 8); screw(x + 14, h - 13, 8); } });
        face('fuseg', 130, 70, function (w, h) { R(0, 0, w, h, '#1f2326'); for (let i = 0; i < 5; i++) { const x = 6 + i * 25; R(x, 8, 18, h - 16, '#dfe9ea'); R(x, 8, 18, 12, '#c4c8ca'); R(x, h - 20, 18, 12, '#c4c8ca'); R(x + 8, 20, 2, h - 40, '#8a6a3a'); } });
        face('pfuse', 80, 190, function (w, h) { R(0, 0, w, h, '#efeee8'); R(0, 0, w, 16, '#b9bdbf'); R(0, h - 16, w, 16, '#b9bdbf'); T('速断', w / 2, 58, 20, '#a52a22', 'center'); T('ヒューズ', w / 2, 84, 17, '#a52a22', 'center'); T('aR 800A', w / 2, 114, 16, '#2a2e32', 'center'); R(w / 2 - 8, 136, 16, 10, '#45ad70'); });

        // ---- 電源・端子台・通信 ----
        const avr = function (amp) { return function (w, h) { R(0, 0, w, h, '#c3c8ca'); R(0, 0, w, 34, '#2a2e32'); terms(4, 17, w - 8, Math.max(3, Math.round(w / 26)), 9); R(0, h - 34, w, 34, '#2a2e32'); terms(4, h - 17, w - 8, Math.max(3, Math.round(w / 26)), 9); T('AVR', w / 2, 56, 20, '#1e2225', 'center'); T('DC24V', w / 2, 80, 16, '#a52a22', 'center'); T(amp, w / 2, 100, 16, '#a52a22', 'center'); lamp(w / 2, 122, 6, '#38e070'); T('DC OK', w / 2, 138, 11, '#1e2225', 'center'); for (let y = 0; y < 4; y++) for (let x = 0; x < Math.floor(w / 14); x++) O(10 + x * 14, 156 + y * 11, 3.4, '#4d5356'); }; };
        face('avr5', 80, 240, avr('5A'));
        face('avr10', 104, 240, avr('10A'));
        face('avr20', 150, 240, avr('20A'));
        face('diode', 90, 150, function (w, h) { R(0, 0, w, h, '#24282c'); terms(4, 14, w - 8, 3, 9); terms(4, h - 14, w - 8, 3, 9); T('冗長', w / 2, 52, 18, '#fff', 'center'); T('ダイオード', w / 2, 74, 14, '#fff', 'center'); lamp(28, 100, 5, '#38e070'); lamp(62, 100, 5, '#38e070'); });
        const tbDraw = function (c, n) { return function (w, h) { R(0, 0, w, h, c); for (let i = 0; i < n; i++) { const x = w * i / n; R(x, 0, 2, h, 'rgba(0,0,0,0.35)'); screw(x + w / n / 2, h * 0.24, w / n * 0.30); screw(x + w / n / 2, h * 0.76, w / n * 0.30); R(x + 3, h * 0.42, w / n - 5, h * 0.16, '#f4f4ef'); g.fillStyle = '#30353a'; g.font = '9px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x + w / n / 2, h * 0.5); } }; };
        face('tb', 240, 90, tbDraw('#d8d4c4', 12));
        face('tbk', 240, 90, tbDraw('#3a3f44', 12));
        face('tbe', 120, 90, tbDraw('#4aa35c', 6));
        face('tbp', 200, 120, tbDraw('#2a2e32', 4));
        face('hub', 170, 90, function (w, h) { R(0, 0, w, h, '#2f3a40'); T('HUB', 24, 16, 13, '#fff', 'center'); for (let i = 0; i < 8; i++) port(8 + (i % 4) * 39, 32 + Math.floor(i / 4) * 30, 30, 22, i % 3 !== 1); });
        face('mconv', 80, 120, function (w, h) { R(0, 0, w, h, '#46525a'); T('光変換', w / 2, 16, 14, '#fff', 'center'); for (let i = 0; i < 4; i++) lamp(16 + i * 16, 36, 4, '#38e070', i !== 2); R(14, 54, 52, 22, '#1b6ea8'); port(22, 86, 36, 26, true); });
        face('sw24', 480, 46, function (w, h) { R(0, 0, w, h, '#30373c'); T('L2 SW', 8, 12, 11, '#dfe4e7'); for (let i = 0; i < 24; i++) port(60 + (i % 12) * 28, 7 + Math.floor(i / 12) * 20, 22, 15, rnd() < 0.7); for (let i = 0; i < 4; i++) R(412 + i * 16, 12, 12, 22, '#14171a'); });
        face('fpatch', 480, 46, function (w, h) { R(0, 0, w, h, '#1e2225'); for (let i = 0; i < 24; i++) { const x = 40 + (i % 12) * 34; const y = 6 + Math.floor(i / 12) * 19; R(x, y, 24, 15, '#1fa3b8'); O(x + 7, y + 7, 3, '#0c1113'); O(x + 17, y + 7, 3, '#0c1113'); } T('光', 18, 23, 16, '#fff', 'center'); });
        face('srv1u', 480, 46, function (w, h) { R(0, 0, w, h, '#1c1f23'); R(0, 0, 14, h, '#4a5056'); R(w - 14, 0, 14, h, '#4a5056'); for (let i = 0; i < 4; i++) { R(30 + i * 82, 8, 76, 30, '#2d3237'); vents(36 + i * 82, 12, 44, 22, 5, '#14171a'); E(92 + i * 82, 14, 5, 5, '#38e070'); } lamp(w - 40, 15, 5, '#3aa0ff'); lamp(w - 40, 32, 4, '#38e070'); });
        face('srv2u', 480, 92, function (w, h) { R(0, 0, w, h, '#1c1f23'); R(0, 0, 14, h, '#4a5056'); R(w - 14, 0, 14, h, '#4a5056'); for (let i = 0; i < 12; i++) { const x = 28 + (i % 4) * 88; const y = 7 + Math.floor(i / 4) * 27; R(x, y, 82, 24, '#2d3237'); vents(x + 5, y + 4, 50, 16, 4, '#14171a'); E(x + 66, y + 5, 5, 5, '#38e070'); if (rnd() < 0.6) E(x + 73, y + 5, 5, 5, '#3aa0ff'); } lamp(w - 42, 20, 6, '#3aa0ff'); T('SERVER', w - 46, 72, 12, '#c5cbd0', 'center'); });
        face('stor', 480, 130, function (w, h) { R(0, 0, w, h, '#24282c'); for (let i = 0; i < 24; i++) { R(16 + i * 18.7, 10, 16, h - 34, '#3a4046'); vents(18 + i * 18.7, 26, 12, 44, 6, '#17191c'); E(21 + i * 18.7, 84, 6, 5, rnd() < 0.8 ? '#38e070' : '#3aa0ff'); } T('ディスク装置', w / 2, h - 12, 13, '#c5cbd0', 'center'); });
        face('tape', 480, 92, function (w, h) { R(0, 0, w, h, '#2b3035'); E(40, 18, 120, 40, '#7fc9e8'); T('BACKUP OK', 100, 38, 17, '#083049', 'center', true); R(200, 24, 230, 14, '#101214'); R(200, 52, 230, 14, '#101214'); T('テープ装置', 100, 74, 13, '#c5cbd0', 'center'); });
        face('pdu', 480, 46, function (w, h) { R(0, 0, w, h, '#17191c'); for (let i = 0; i < 9; i++) { R(24 + i * 44, 8, 34, 30, '#2d3237'); R(33 + i * 44, 14, 4, 11, '#000'); R(45 + i * 44, 14, 4, 11, '#000'); O(41 + i * 44, 31, 3, '#000'); } E(430, 14, 28, 18, '#ff6a2e'); });
        face('upsr', 480, 92, function (w, h) { R(0, 0, w, h, '#1e2225'); vents(20, 14, 150, 64, 8, '#0f1113'); E(200, 16, 120, 46, '#8fd6c0'); T('給電中 62%', 260, 39, 19, '#0c3a2c', 'center', true); lamp(350, 24, 6, '#38e070'); lamp(372, 24, 6, '#ffb52e', false); vents(400, 14, 60, 64, 8, '#0f1113'); });
        face('crate', 480, 140, function (w, h) { R(0, 0, w, h, '#b9bec1'); const cols = ['#e4e6e4', '#cfd8dd', '#e4e6e4', '#d8d2be']; for (let i = 0; i < 14; i++) { const x = 8 + i * 33.2; R(x, 6, 30, h - 12, cols[i % 4]); B(x, 6, 30, h - 12, '#8a8f92'); screw(x + 15, 12, 3); screw(x + 15, h - 12, 3); lamp(x + 15, 26, 4, i % 5 === 3 ? '#ffb52e' : '#27c65e', i % 7 !== 6); if (i % 3 === 0) { O(x + 15, 52, 8, '#30353a'); O(x + 15, 80, 8, '#30353a'); } else if (i % 3 === 1) { R(x + 7, 42, 16, 56, '#26292c'); } else { [46, 62, 78, 94].forEach(function (y) { O(x + 15, y, 4, '#c9a53a'); }); } T(['AMP', 'ISO', 'A/D', 'CPU', 'PWR'][i % 5], x + 15, 114, 10, '#30353a', 'center'); } });
        face('pcb', 256, 200, function (w, h) { R(0, 0, w, h, '#1f6b46'); g.strokeStyle = '#3f9a6c'; g.lineWidth = 1.5; for (let i = 0; i < 26; i++) { const x = rnd() * w; const y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 * (rnd() - 0.5), y); g.lineTo(x + 40 * (rnd() - 0.5), y + 60 * (rnd() - 0.5)); g.stroke(); } [[30, 26, 54, 54], [110, 34, 36, 60], [166, 24, 66, 34], [36, 112, 40, 26], [96, 116, 70, 22], [186, 84, 36, 50], [30, 158, 200, 22]].forEach(function (r) { R(r[0], r[1], r[2], r[3], '#15181a'); }); for (let i = 0; i < 12; i++) R(104 + (i % 6) * 20, 152 - Math.floor(i / 6) * 10, 9, 5, '#c9b469'); for (let i = 0; i < 5; i++) lamp(20, 100 + i * 14, 3.5, i === 3 ? '#ff4a3d' : '#38e070', i !== 3); });
        face('igbt', 200, 120, function (w, h) { R(0, 0, w, h, '#1b1d20'); [30, 100, 170].forEach(function (x) { screw(x, 24, 13); }); T('IGBT', w / 2, 62, 24, '#e9ecee', 'center'); T('3300V 1500A', w / 2, 86, 15, '#e9ecee', 'center'); [40, 70, 130, 160].forEach(function (x) { screw(x, 107, 6); }); });
        face('gate', 200, 90, function (w, h) { R(0, 0, w, h, '#26507e'); [[14, 14, 44, 30], [74, 12, 24, 40], [116, 16, 60, 24]].forEach(function (r) { R(r[0], r[1], r[2], r[3], '#14171a'); }); for (let i = 0; i < 4; i++) lamp(26 + i * 22, 70, 4.5, i === 3 ? '#ff9d2e' : '#38e070'); T('GATE', 160, 70, 14, '#fff', 'center'); });

        // ---- 高圧機器・インバータ ----
        face('vcb', 260, 260, function (w, h) { R(0, 0, w, h, '#8d969b'); B(4, 4, w - 8, h - 8, '#30353a', 4); T('真空遮断器 VCB', w / 2, 26, 21, '#15181b', 'center'); R(26, 50, 90, 44, '#fff'); R(30, 54, 82, 36, '#c0392b'); T('ON', 71, 72, 25, '#fff', 'center'); R(140, 50, 94, 44, '#fff'); T('蓄勢', 187, 72, 23, '#a56a12', 'center'); O(60, 132, 20, '#45ad70'); T('入', 60, 132, 20, '#fff', 'center'); O(120, 132, 20, '#c0392b'); T('切', 120, 132, 20, '#fff', 'center'); R(160, 116, 70, 32, '#17191c'); T('00384', 195, 132, 19, '#fff', 'center'); R(30, 178, w - 60, 50, '#3a4046'); R(46, 192, w - 92, 20, '#c5c9cc'); });
        face('vcs', 200, 170, function (w, h) { R(0, 0, w, h, '#7d878c'); B(4, 4, w - 8, h - 8, '#30353a', 3); T('真空電磁接触器', w / 2, 24, 18, '#15181b', 'center'); R(24, 44, 68, 34, '#c0392b'); T('ON', 58, 61, 20, '#fff', 'center'); R(108, 44, 68, 34, '#17191c'); T('01276', 142, 61, 17, '#fff', 'center'); terms(20, 104, w - 40, 8, 8); R(30, 126, w - 60, 28, '#3a4046'); });
        face('prelay', 200, 240, function (w, h) { R(0, 0, w, h, '#dfe1dc'); R(14, 14, w - 28, 72, '#17191c'); E(20, 20, w - 40, 60, '#9cd9b9'); T('I  = 312 A', 30, 36, 17, '#0c3a2c', 'left', true); T('V = 22.1 kV', 30, 60, 17, '#0c3a2c', 'left', true); ['運転', '過電流', '地絡', '不足電圧'].forEach(function (s, i) { lamp(28, 106 + i * 21, 6, i ? '#ff4a3d' : '#22c65a', i === 0); T(s, 42, 106 + i * 21, 14, '#22262a'); }); for (let i = 0; i < 9; i++) R(124 + (i % 3) * 21, 100 + Math.floor(i / 3) * 21, 16, 16, '#5b6167'); R(60, 198, 80, 26, '#17191c'); terms(66, 211, 68, 5, 6); });
        face('mmeter', 130, 130, function (w, h) { R(0, 0, w, h, '#25292d'); E(10, 10, w - 20, 78, '#0b1a12'); [['A', '418'], ['V', '441'], ['kW', '286']].forEach(function (s, i) { T(s[1], 92, 24 + i * 25, 23, '#4dff88', 'right', true); T(s[0], 114, 26 + i * 25, 12, '#4dff88', 'right', true); }); for (let i = 0; i < 4; i++) R(14 + i * 27, 100, 20, 16, '#8b9196'); });
        const meter = function (u, max, a) { return function (w, h) { R(0, 0, w, h, '#1b1e21'); R(6, 6, w - 12, h - 12, '#f6f5ee'); g.strokeStyle = '#22262a'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h * 0.86, w * 0.58, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); for (let i = 0; i <= 10; i++) { const t = Math.PI * (1.22 + 0.056 * i); g.beginPath(); g.moveTo(w / 2 + Math.cos(t) * w * 0.52, h * 0.86 + Math.sin(t) * w * 0.52); g.lineTo(w / 2 + Math.cos(t) * w * 0.58, h * 0.86 + Math.sin(t) * w * 0.58); g.stroke(); } T(u, w / 2, h * 0.62, 24, '#22262a', 'center'); T(max, w * 0.80, h * 0.26, 11, '#22262a', 'center'); g.strokeStyle = '#c0392b'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h * 0.86); const t = Math.PI * (1.22 + 0.56 * a); g.lineTo(w / 2 + Math.cos(t) * w * 0.54, h * 0.86 + Math.sin(t) * w * 0.54); g.stroke(); R(6, h * 0.82, w - 12, h * 0.18 - 6, '#2a2e32'); }; };
        face('vm', 120, 120, meter('V', '600', 0.72));
        face('am', 120, 120, meter('A', '1000', 0.42));
        const inv = function (kw) { return function (w, h) { R(0, 0, w, h, '#4c5359'); R(w * 0.05, h * 0.03, w * 0.90, h * 0.62, '#3a4046'); R(w * 0.22, h * 0.08, w * 0.56, h * 0.26, '#22262a'); E(w * 0.27, h * 0.10, w * 0.46, h * 0.085, '#0b1a12'); T('48.20', w * 0.71, h * 0.145, h * 0.075, '#ff5a3a', 'right', true); for (let i = 0; i < 6; i++) R(w * (0.29 + (i % 3) * 0.155), h * (0.21 + Math.floor(i / 3) * 0.055), w * 0.11, h * 0.035, i === 0 ? '#45ad70' : i === 1 ? '#c0392b' : '#8b9196'); lamp(w * 0.30, h * 0.40, w * 0.022, '#38e070'); lamp(w * 0.42, h * 0.40, w * 0.022, '#ff4a3d', false); T('INVERTER', w / 2, h * 0.48, h * 0.05, '#fff', 'center'); T(kw, w / 2, h * 0.56, h * 0.065, '#ffd84a', 'center'); vents(w * 0.10, h * 0.68, w * 0.80, h * 0.10, 4, '#1b1e21'); R(0, h * 0.82, w, h * 0.18, '#22262a'); terms(w * 0.04, h * 0.91, w * 0.92, 6, h * 0.035); }; };
        face('inv_s', 120, 190, inv('3.7 kW'));
        face('inv_m', 170, 270, inv('37 kW'));
        face('inv_l', 230, 380, inv('160 kW'));
        face('nfil', 130, 100, function (w, h) { R(0, 0, w, h, '#b9bfc2'); terms(4, 14, w - 8, 3, 9); terms(4, h - 14, w - 8, 3, 9); T('ノイズ', w / 2, 40, 17, '#1e2225', 'center'); T('フィルタ', w / 2, 60, 17, '#1e2225', 'center'); });
        face('ctr', 150, 110, function (w, h) { R(0, 0, w, h, '#54402e'); R(0, 0, w, 22, '#2a2e32'); terms(4, 11, w - 8, 6, 7); R(20, 34, w - 40, 60, '#e9e7dc'); T('変圧器', w / 2, 52, 16, '#1e2225', 'center'); T('440/220V', w / 2, 74, 15, '#1e2225', 'center'); });

        // ---- 盤の扉まわり ----
        const lampBtn = function (list) { return function (w, h) { R(0, 0, w, h, '#cfc9b8'); list.forEach(function (d, i) { const x = w * (i + 0.5) / list.length; O(x, h * 0.42, h * 0.27, '#8b9196'); lamp(x, h * 0.42, h * 0.20, d[1], d[2]); R(x - h * 0.34, h * 0.78, h * 0.68, h * 0.18, '#f6f5ee'); T(d[0], x, h * 0.87, h * 0.13, '#22262a', 'center'); }); }; };
        face('lamps', 240, 80, lampBtn([['電源', '#f4f7f8'], ['運転', '#ff4a3d'], ['停止', '#27c65e', false], ['故障', '#ffb52e', false]]));
        face('btns', 180, 80, function (w, h) { R(0, 0, w, h, '#cfc9b8'); [['入', '#c0392b'], ['切', '#45ad70']].forEach(function (d, i) { O(34 + i * 56, 32, 21, '#6d7377'); O(34 + i * 56, 32, 16, d[1]); T(d[0], 34 + i * 56, 32, 16, '#fff', 'center'); }); O(146, 32, 22, '#22262a'); R(142, 12, 8, 36, '#4d5356'); R(116, 60, 60, 14, '#f6f5ee'); T('自動 切 手動', 146, 67, 9, '#22262a', 'center'); });
        face('estop', 90, 90, function (w, h) { R(0, 0, w, h, '#e6c21f'); O(45, 45, 32, '#8f1f18'); O(45, 45, 27, '#d6352a'); T('非常停止', 45, 83, 11, '#22262a', 'center'); });
        face('tpanel', 240, 170, function (w, h) { R(0, 0, w, h, '#22262a'); E(12, 12, w - 24, h - 24, '#0d2233'); T('設備状態', 22, 26, 14, '#dff2ff', 'left', true); [['P-101', '#2fd06a'], ['P-102', '#2fd06a'], ['F-201', '#ffb52e'], ['M-301', '#2fd06a'], ['V-110', '#5f7f93'], ['V-111', '#2fd06a']].forEach(function (d, i) { const x = 22 + (i % 3) * 66; const y = 44 + Math.floor(i / 3) * 50; E(x, y, 58, 40, d[1]); T(d[0], x + 29, y + 20, 14, '#04131f', 'center', true); }); });
        face('mccu', 240, 110, function (w, h) { R(0, 0, w, h, '#d6d1c1'); B(2, 2, w - 4, h - 4, '#6d6a5e', 3); R(14, 12, 116, 22, '#f8f7f1'); T('補機 ユニット', 72, 23, 14, '#22262a', 'center'); [['#ff4a3d', true], ['#27c65e', false], ['#ffb52e', false]].forEach(function (d, i) { O(30 + i * 34, 58, 12, '#8b9196'); lamp(30 + i * 34, 58, 9, d[0], d[1]); }); O(30, 90, 9, '#c0392b'); O(64, 90, 9, '#45ad70'); O(186, 56, 32, '#22262a'); R(180, 28, 12, 56, '#c0392b'); T('ON', 186, 18, 11, '#22262a', 'center'); });
        face('louver', 128, 96, function (w, h) { R(0, 0, w, h, '#cfc9b8'); for (let i = 0; i < 8; i++) { R(6, 6 + i * 11, w - 12, 5, '#8f8b7e'); R(6, 11 + i * 11, w - 12, 2, '#efebdf'); } });
        face('mesh', 128, 128, function (w, h) { R(0, 0, w, h, '#2b3035'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) O(4 + x * 8 + (y % 2) * 4, 4 + y * 8, 2.6, '#0c0e10'); });
        face('slots', 256, 32, function (w, h) { R(0, 0, w, h, '#c4cbce'); for (let i = 0; i < 20; i++) { R(3 + i * 12.8, 0, 6, 9, '#7b8488'); R(3 + i * 12.8, h - 9, 6, 9, '#7b8488'); } R(0, 11, w, 10, '#d8dddf'); });
        face('perf', 128, 64, function (w, h) { R(0, 0, w, h, '#a9b0b3'); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) R(6 + i * 21, 6 + j * 20, 12, 7, '#4c5457'); });
        face('afloor', 128, 128, function (w, h) { R(0, 0, w, h, '#9fa8aa'); for (let i = 0; i < 300; i++) R(rnd() * w, rnd() * h, 2, 2, rnd() < 0.5 ? '#8b9497' : '#b1babc'); B(1, 1, w - 2, h - 2, '#6d7679', 2); });
        face('sheet', 200, 140, function (w, h) { R(0, 0, w, h, '#fbfaf4'); B(6, 6, w - 12, h - 12, '#22262a'); for (let i = 0; i < 6; i++) { const y = 22 + i * 17; R(18, y, 160, 1.5, '#22262a'); R(40 + (i % 3) * 30, y - 5, 12, 10, '#fbfaf4'); B(40 + (i % 3) * 30, y - 5, 12, 10, '#22262a'); O(148, y, 5, '#22262a'); O(148, y, 3.6, '#fbfaf4'); } T('展開接続図', 150, 127, 11, '#22262a', 'center'); });
        face('warnhv', 120, 130, function (w, h) { R(0, 0, w, h, '#f1c21b'); g.fillStyle = '#17191c'; g.beginPath(); g.moveTo(66, 12); g.lineTo(40, 52); g.lineTo(56, 52); g.lineTo(50, 84); g.lineTo(82, 40); g.lineTo(64, 40); g.closePath(); g.fill(); T('高電圧危険', w / 2, 108, 19, '#17191c', 'center'); B(3, 3, w - 6, h - 6, '#17191c', 4); });
        face('warnlv', 120, 60, function (w, h) { R(0, 0, w, h, '#f1c21b'); T('感電注意', w / 2, 32, 24, '#17191c', 'center'); B(2, 2, w - 4, h - 4, '#17191c', 3); });
        face('light', 64, 16, function (w, h) { E(0, 0, w, h, '#ffffff'); });
        face('exit', 128, 60, function (w, h) { E(0, 0, w, h, '#1fa35a'); T('非常口', w / 2, 31, 28, '#fff', 'center', true); });

        // ---- 計器・画面 ----
        const screen = function (w, h, title) { R(0, 0, w, h, '#17191c'); E(8, 8, w - 16, h - 16, '#081a28'); T(title, 18, 24, 15, '#dff2ff', 'left', true); };
        face('scr_xray', 240, 170, function (w, h) { screen(w, h, 'X線板厚計'); T('1.203', 190, 66, 46, '#5dffa0', 'right', true); T('mm', 224, 76, 16, '#5dffa0', 'right', true); plot(18, 100, w - 36, 48, '#ffd84a', function (t) { return 0.5 + 0.25 * Math.sin(t * 19) * Math.sin(t * 5); }); });
        face('scr_shape', 240, 170, function (w, h) { screen(w, h, '板形状'); for (let i = 0; i < 26; i++) { const v = 0.42 + 0.28 * Math.pow((i - 12.5) / 12.5, 2) + rnd() * 0.12; E(18 + i * 7.9, 150 - 104 * v, 6, 104 * v, v > 0.66 ? '#ff9d2e' : '#36b5f0'); } });
        face('scr_wave', 240, 170, function (w, h) { screen(w, h, '信号波形'); plot(18, 40, w - 36, 50, '#5dffa0', function (t) { return 0.5 + 0.4 * Math.sin(t * 25); }); plot(18, 98, w - 36, 50, '#ff8a5a', function (t) { return 0.5 + 0.35 * Math.sin(t * 25 + 2) * (1 - t * 0.5); }); });
        face('scr_temp', 240, 170, function (w, h) { screen(w, h, '放射温度計'); [['均熱', '801'], ['ポット', '460'], ['合金化', '518']].forEach(function (d, i) { T(d[0], 22, 58 + i * 38, 18, '#bfe2f7', 'left', true); T(d[1] + ' ℃', 220, 58 + i * 38, 28, '#ffcf5a', 'right', true); }); });
        face('scr_kvm', 240, 170, function (w, h) { screen(w, h, '> system monitor'); for (let i = 0; i < 9; i++) { E(18, 42 + i * 13, 40 + rnd() * 120, 4, '#5dffa0'); E(186, 42 + i * 13, 34 * rnd() + 4, 4, '#36b5f0'); } });
        face('keyb', 240, 80, function (w, h) { R(0, 0, w, h, '#26292d'); for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) R(6 + c * 15.4, 5 + r * 14.6, 12.6, 11.6, '#4b5157'); });
        face('upsf', 240, 200, function (w, h) { R(0, 0, w, h, '#2b3035'); E(30, 18, 180, 90, '#0d2233'); T('無停電電源', 42, 34, 15, '#dff2ff', 'left', true); E(44, 56, 34, 20, '#2fd06a'); E(104, 56, 34, 20, '#2fd06a'); E(164, 56, 34, 20, '#2fd06a'); E(78, 64, 26, 4, '#5dffa0'); E(138, 64, 26, 4, '#5dffa0'); T('負荷 58%  充電 100%', 120, 94, 14, '#dff2ff', 'center', true); vents(20, 124, 200, 60, 7, '#14171a'); });
        face('batf', 128, 90, function (w, h) { R(0, 0, w, h, '#5a6268'); R(8, 26, w - 16, 38, '#e9e7dc'); T('蓄電池', w / 2, 38, 15, '#22262a', 'center'); T('12V 100Ah', w / 2, 55, 13, '#22262a', 'center'); O(20, 13, 8, '#c0392b'); O(w - 20, 13, 8, '#22262a'); });
        face('acunit', 200, 260, function (w, h) { R(0, 0, w, h, '#e3e5e2'); for (let i = 0; i < 14; i++) R(20, 20 + i * 7, w - 40, 3, '#8b9396'); E(66, 134, 68, 26, '#0b1a12'); T('24 ℃', 100, 147, 19, '#5dffa0', 'center', true); for (let i = 0; i < 12; i++) R(20, 176 + i * 6, w - 40, 3, '#aeb5b7'); });
        face('co2', 100, 60, function (w, h) { R(0, 0, w, h, '#c0392b'); T('ガス消火', w / 2, 31, 20, '#fff', 'center'); });

        // ---- 文字の板 ----
        Object.keys(PLATES).forEach(function (k) { face('np_' + k, 250, 40, function (w, h) { R(0, 0, w, h, '#fbfaf5'); B(2, 2, w - 4, h - 4, '#22262a', 2); g.font = 'bold 22px ' + FONT; T(PLATES[k], w / 2, h / 2 + 1, Math.min(22, 22 * 232 / g.measureText(PLATES[k]).width), '#15181b', 'center'); }); });
        Object.keys(SIGNS).forEach(function (k) { face('sg_' + k, 250, 52, function (w, h) { R(0, 0, w, h, '#1c4a78'); B(3, 3, w - 6, h - 6, '#fff', 2); T(SIGNS[k], w / 2, h / 2 + 1, 28, '#fff', 'center'); }); });
        Object.keys(CLASSES).forEach(function (k) { face('cl_' + k, 330, 52, function (w, h) { const c = CLASSES[k]; R(0, 0, w, h, '#fbfaf5'); R(0, 0, 30, h, c.color); B(1.5, 1.5, w - 3, h - 3, '#22262a', 3); T(c.name, 180, h / 2 + 1, c.name.length > 15 ? 21 : 26, '#15181b', 'center'); }); });

        // ---- 棚詰め（高い順） ----
        queue.sort(function (a, b) { return b.h - a.h || b.w - a.w; });
        let x = 16;
        let y = 0;
        let rowH = 16;
        queue.forEach(function (q) {
            if (x + q.w + PAD * 2 > SIZE) { x = 0; y += rowH; rowH = 0; }
            rowH = Math.max(rowH, q.h + PAD * 2);
            if (y + rowH > SIZE) throw new Error('部品の絵柄が1枚に収まりません: ' + q.name);
            const ox = x + PAD;
            const oy = y + PAD;
            [g, e].forEach(function (k) { k.save(); k.translate(ox, oy); k.beginPath(); k.rect(-1, -1, q.w + 2, q.h + 2); k.clip(); });
            q.draw(q.w, q.h);
            [g, e].forEach(function (k) { k.restore(); });
            cells[q.name] = Object.freeze([(ox + 0.5) / SIZE, 1 - (oy + q.h - 0.5) / SIZE, (ox + q.w - 0.5) / SIZE, 1 - (oy + 0.5) / SIZE]);
            x += q.w + PAD * 2;
        });

        const tex = function (canvas) {
            const t = new THREE.CanvasTexture(canvas);
            t.encoding = THREE.sRGBEncoding;
            t.anisotropy = 8;
            return t;
        };
        return { map: tex(cv), emissiveMap: tex(ev), cells: cells, usedHeight: (y + rowH) / SIZE };
    }

    let cache = null;
    /** 絵柄帳は1度だけ作り、3ラインで共有する */
    global.ZRM.getElecAtlas = function () {
        if (!cache) cache = Object.freeze(buildAtlas());
        return cache;
    };
    global.ZRM.ELEC_PLATES = Object.freeze(PLATES);
    global.ZRM.ELEC_SIGNS = Object.freeze(SIGNS);
    global.ZRM.ELEC_CABLE_CLASSES = Object.freeze(CLASSES);
})(window);
