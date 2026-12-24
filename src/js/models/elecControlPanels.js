/**
 * V9 電気室：制御・計算機・計装・電源系の盤の中身
 * 1種類につき1つの関数。K は elecPartsKit.js の道具一式、v は中身の型（同じ種類でも構成を変える）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const CTRL = [['#8f979c', 0.007, 8, 0.42], ['#3a3f44', 0.010, 4, 0.42]];

    function base(K, cables) {
        K.gland(cables || CTRL);
        K.earth(0.19);
        K.light();
    }
    /** 19インチラックの機器を下から順に積む。items = [段数, 絵柄, 部品の種類] */
    function rackStack(K, items) {
        const rails = K.d / 2 - 0.10;
        [-1, 1].forEach(function (s) { [rails, -rails + 0.05].forEach(function (z) { K.s.box(0.030, K.h - 0.30, 0.030, '#6d757a', s * 0.262, (K.h + 0.10) / 2, z); }); });
        let y = 0.20;
        items.forEach(function (it) {
            if (it[1]) K.rack(y, it[0], it[1], it[2]);
            else for (let i = 0; i < it[0]; i++) K.m.box(0.482, 0.042, 0.004, '#3b4247', 0, y + 0.0444 * (i + 0.5), rails + 0.001);
            y += 0.0444 * it[0];
        });
        // 背面側のケーブル（青:通信、黒:電源）
        for (let i = 0; i < 6; i++) { const x = -0.20 + i * 0.012; K.m.tube([[x, 0.10, -K.d / 2 + 0.10], [x, y - 0.2 - i * 0.12, -K.d / 2 + 0.08]], 0.004, i % 2 ? '#2f6db5' : '#d9c21f', 0.02, 6); }
        return y;
    }

    const P = {
        plc_cpu: function (K, v) {
            K.grid([2.18, 1.90, 1.60, 1.32, 1.04, 0.76, 0.48], [
                ['ffb2p', ['avr20', 2], 'diode', ['cp1', 8], 'spd'],
                [{ plc: ['ps', 'cpu', 'red', 'net', 'net', 'net', 'cnt', 'di', 'di', 'do', 'do', 'ai', 'ao', 'no'] }],
                [{ plc: ['ps', 'cpu', 'red', 'net', 'net', 'net', 'cnt', 'di', 'di', 'do', 'do', 'ai', 'ao', 'no'] }],
                v ? [['ry', 12], ['timer', 2]] : [['hub', 2], ['mconv', 3], ['cp1', 6]],
                [['ry', 14], 'fuseg'],
                [['tb', 2], 'tbsig', 'tbe']]);
            base(K, [['#d9c21f', 0.006, 5, 0.42], ['#8f979c', 0.007, 9, 0.42], ['#3a3f44', 0.010, 3, 0.42]]);
        },
        plc_io: function (K, v) {
            const type = v % 3;
            if (type === 0) {
                // デジタル入出力：モジュール＋中継リレー＋端子台
                K.grid([2.18, 1.90, 1.60, 1.32, 1.06, 0.80, 0.48], [
                    ['ffb2p', ['avr10', 2], 'diode', ['cp1', 7]],
                    [{ plc: ['ps', 'net', 'di', 'di', 'di', 'di', 'di', 'di', 'di', 'di', 'do', 'do'] }],
                    [{ plc: ['ps', 'net', 'do', 'do', 'do', 'do', 'do', 'do', 'dit', 'dit', 'dot', 'no'] }],
                    [['ry', 16]], [['ry', 16]], [['tb', 3], 'tbe']]);
            } else if (type === 1) {
                // アナログ入出力：モジュール＋信号変換器＋信号用端子台
                K.grid([2.18, 1.90, 1.60, 1.32, 1.04, 0.76, 0.48], [
                    ['ffb2p', ['avr10', 2], ['cp1', 8], 'spd'],
                    [{ plc: ['ps', 'net', 'ai', 'ai', 'ai', 'ai', 'ai', 'ai', 'ao', 'ao', 'ao', 'no'] }],
                    [['iso', 19]], [['iso', 19]], [['fuseg', 2], ['spd', 5]], [['tbsig', 3], 'tbe']]);
            } else {
                // 分散入出力：薄形モジュールを多数並べる
                K.grid([2.18, 1.90, 1.62, 1.34, 1.06, 0.78, 0.48], [
                    ['ffb2p', ['avr20', 2], ['cp2', 5]],
                    ['rio_com', ['rio_di', 9], ['rio_do', 6]], ['rio_com', ['rio_di', 6], ['rio_do', 6], ['rio_ai', 4]],
                    ['rio_com', ['rio_ai', 12]], [['ry', 12], 'safety'], [['tb', 3], 'tbe']]);
            }
            base(K, [['#8f979c', 0.007, 12, 0.42], ['#d9c21f', 0.006, 2, 0.42], ['#3a3f44', 0.010, 2, 0.42]]);
        },
        plc_hs: function (K) {
            // 高速制御：同期用の高速通信と多数のアナログ入出力
            K.grid([2.18, 1.90, 1.60, 1.30, 1.02, 0.74, 0.48], [
                ['ffb2p', ['avr20', 2], 'diode', ['cp1', 5]],
                [{ plc: ['ps', 'cpu', 'cpu', 'cpu', 'net', 'net', 'cnt', 'cnt', 'ai', 'ai', 'ao', 'ao'] }],
                [{ plc: ['ps', 'cpu', 'net', 'cnt', 'cnt', 'cnt', 'ai', 'ai', 'ai', 'ao', 'ao', 'no'] }],
                [['iso', 14], ['mconv', 2]], [['ry', 9], ['spd', 3]], [['tbsig', 2], 'tb', 'tbe']]);
            base(K, [['#d9c21f', 0.006, 6, 0.42], ['#8f979c', 0.007, 10, 0.42]]);
        },
        ry: function (K) {
            K.grid([2.18, 1.94, 1.70, 1.46, 1.22, 0.98, 0.74, 0.48], [
                [['cp2', 6], 'ctr', 'avr5', 'fuseh'], [['ryac', 18]], [['ryac', 18]], [['ry', 18]], [['rybig', 10]], [['timer', 8], ['ryac', 7]], [['tbac', 2], 'tbsig', 'tbe']]);
            base(K, [['#d8b02c', 0.008, 8, 0.42], ['#3a3f44', 0.010, 6, 0.42]]);
        },
        safety: function (K) {
            K.grid([2.16, 1.88, 1.56, 1.26, 0.98, 0.72, 0.46], [
                [['cp2', 4], ['avr10', 2], 'diode'], [['safety', 9]], [{ plc: ['ps', 'cpu', 'red', 'net', 'dit', 'dit', 'dot', 'dot', 'no'] }], [['mc', 6]], [['rybig', 7]], [['tb', 3], 'tbe']]);
            base(K);
        },
        net: function (K) {
            K.grid([2.16, 1.88, 1.62, 1.36], [[['cp2', 4], ['avr10', 2], 'diode'], [['hub', 4]], [['mconv', 8]]]);
            const z = K.zp + 0.02;
            // 下段：19インチ機器（光成端・スイッチ）と黄色い光ケーブル
            [[1.16, 'fpatch', 'fpatch'], [1.09, 'fpatch', 'fpatch'], [0.99, 'sw24', 'sw'], [0.92, 'sw24', 'sw'], [0.82, 'sw24', 'sw'], [0.72, 'upsr', 'upsr']].forEach(function (r, i) {
                const big = r[1] === 'upsr';
                K.unitBox(r[2], r[1], 0, r[0] - (big ? 0.03 : 0), z, 0.50, big ? 0.090 : 0.046, 0.22, '#2b3035');
                if (i < 5) K.blink(0.14, r[0] - 0.008, z + 0.2214, 0.004);
            });
            for (let i = 0; i < 10; i++) { const x = -0.19 + i * 0.040; K.m.tube([[x, 1.15, z + 0.225], [x, 1.12, z + 0.27], [x + 0.03, 1.02, z + 0.27], [x + 0.03, 0.99, z + 0.225]], 0.0022, i % 3 ? '#d9c21f' : '#2f6db5', 0.02, 5); }
            base(K, [['#d9c21f', 0.006, 12, 0.60], ['#2f6db5', 0.005, 8, 0.60]]);
        },
        // ==== プロコン室 ====
        srv: function (K, v) {
            rackStack(K, v % 2 ? [[2, 'upsr', 'upsr'], [1, 'pdu', 'pdu'], [1, null], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [1, null], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [2, null], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [1, null], [3, 'stor', 'stor'], [3, 'stor', 'stor'], [2, null], [1, 'pdu', 'pdu'], [1, 'sw24', 'sw'], [1, 'sw24', 'sw'], [1, 'fpatch', 'fpatch'], [1, null]]
                : [[2, 'upsr', 'upsr'], [2, 'upsr', 'upsr'], [1, 'pdu', 'pdu'], [1, null], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [1, null], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [2, null], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [2, null], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [2, null], [2, 'tape', 'tape'], [1, null], [1, 'pdu', 'pdu'], [1, 'sw24', 'sw'], [1, 'sw24', 'sw'], [1, 'fpatch', 'fpatch'], [1, null]]);
            // 引出し式の画面と鍵盤
            const z = K.d / 2 - 0.09;
            K.m.box(0.44, 0.022, 0.24, '#30363b', 0, 0.985 + (v % 2 ? 0 : 0.045), z - 0.06);
            K.m.face('keyb', 0.36, 0.13, 0, 0.997 + (v % 2 ? 0 : 0.045), z - 0.03, 'y');
            K.mark('kvm', 0, 0.99 + (v % 2 ? 0 : 0.045), z - 0.06, 0.44, 0.04, 0.24);
        },
        sto: function (K) { rackStack(K, [[2, 'upsr', 'upsr'], [2, 'upsr', 'upsr'], [1, 'pdu', 'pdu'], [1, null], [3, 'stor', 'stor'], [3, 'stor', 'stor'], [3, 'stor', 'stor'], [3, 'stor', 'stor'], [1, null], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [2, null], [2, 'tape', 'tape'], [2, 'tape', 'tape'], [1, null], [3, 'stor', 'stor'], [3, 'stor', 'stor'], [3, 'stor', 'stor'], [2, null], [1, 'pdu', 'pdu'], [1, 'sw24', 'sw'], [1, 'fpatch', 'fpatch'], [1, null]]); },
        rnet: function (K) {
            rackStack(K, [[2, 'upsr', 'upsr'], [1, 'pdu', 'pdu'], [1, 'pdu', 'pdu'], [4, null], [1, 'srv1u', 'srv'], [1, 'srv1u', 'srv'], [3, null], [1, 'sw24', 'sw'], [1, 'sw24', 'sw'], [1, null], [1, 'fpatch', 'fpatch'], [1, 'fpatch', 'fpatch'], [1, null], [1, 'sw24', 'sw'], [1, 'sw24', 'sw'], [1, null], [1, 'fpatch', 'fpatch'], [1, 'fpatch', 'fpatch'], [2, null], [1, 'sw24', 'sw'], [1, 'fpatch', 'fpatch'], [2, null], [1, 'sw24', 'sw'], [1, 'fpatch', 'fpatch'], [2, null], [2, 'srv2u', 'srv'], [2, 'srv2u', 'srv'], [3, null]]);
            const z = K.d / 2 - 0.095;
            const cols = ['#2f6db5', '#d9c21f', '#2f9457', '#c65a26'];
            for (let i = 0; i < 16; i++) { const x = -0.17 + i * 0.021; const y = 0.93 + (i % 2) * 0.40; K.m.tube([[x, y, z], [x, y + 0.02, z + 0.04], [x + 0.02, y + 0.09, z + 0.045], [x + 0.02, y + 0.115, z]], 0.0026, cols[i % 4], 0.02, 5); }
        },
        // ==== 特殊計装 ====
        inst: function (K, v) {
            const type = v % 5;
            const z = K.zp + 0.02;
            // 上段：計測器の画面と信号処理ラック（基板を差し並べた棚）
            const scr = ['scr_xray', 'scr_shape', 'scr_temp', 'scr_wave', 'scr_kvm'][type];
            K.plate(0.42, 2.24);
            K.unitBox('proc', scr, -0.11, 2.02, z, 0.30, 0.21, 0.16, '#22262a');
            K.unitBox('tempc', 'mmeter', 0.15, 2.07, z, 0.11, 0.11, 0.12, '#25292d');
            K.unitBox('iso', 'lamps', 0.15, 1.945, z, 0.15, 0.05, 0.05, '#cfc9b8');
            K.unitBox('crate', 'crate', 0, 1.77, z, 0.50, 0.18, 0.22, '#b9bec1');
            if (type !== 2) K.unitBox('crate', 'crate', 0, 1.565, z, 0.50, 0.18, 0.22, '#b9bec1');
            for (let i = 0; i < 6; i++) K.blink(-0.21 + i * 0.069, 1.835, z + 0.2212, 0.004);
            if (type === 0) {
                // X線の高電圧発生器
                K.m.box(0.50, 0.24, 0.24, '#6b7479', 0, 1.33, z + 0.12);
                K.m.face('warnhv', 0.10, 0.11, -0.16, 1.33, z + 0.2408);
                [0.02, 0.14].forEach(function (x) { K.m.cyl(0.030, 0.05, '#e9e7dc', x, 1.33, z + 0.265, 'z', 16); K.m.tube([[x, 1.33, z + 0.28], [x, 1.33, z + 0.33], [x + 0.07, 1.22, z + 0.33], [x + 0.10, 1.10, z + 0.10]], 0.011, '#c8322b', 0.05, 8); });
                K.mark('xhv', 0, 1.33, z + 0.12, 0.50, 0.24, 0.24);
            } else if (type === 1) {
                K.unitBox('crate', 'crate', 0, 1.345, z, 0.50, 0.18, 0.22, '#b9bec1');
            } else if (type === 2) {
                for (let i = 0; i < 6; i++) K.unitBox('tempc', 'mmeter', -0.17 + (i % 3) * 0.17, 1.54 - Math.floor(i / 3) * 0.17, z, 0.13, 0.13, 0.12, '#25292d');
            } else if (type === 4) {
                // 荷重計・張力計・板位置検出の増幅器
                [-0.165, 0, 0.165].forEach(function (x) { K.unitBox('proc', 'mmeter', x, 1.36, z, 0.145, 0.13, 0.16, '#30363b'); K.unitBox('iso', 'lamps', x, 1.255, z, 0.12, 0.04, 0.05, '#cfc9b8'); });
            } else {
                K.unitBox('board', 'pcb', -0.13, 1.33, z, 0.24, 0.19, 0.018, '#1f6b46');
                K.unitBox('board', 'pcb', 0.13, 1.33, z, 0.24, 0.19, 0.018, '#1f6b46');
            }
            const xv = K.half - 0.03;
            [1.16, 0.90, 0.68, 0.46].forEach(function (y) { K.hduct(-xv + 0.0225, xv - 0.0225, y); });
            K.vduct(-xv, 0.44, 2.18);
            K.vduct(xv, 0.44, 2.18);
            K.row(-xv + 0.03, xv - 0.03, 1.03, ['avr10', 'avr5', ['cp1', 5], ['fuseh', 1]], 1.1375, 0.9225);
            K.row(-xv + 0.03, xv - 0.03, 0.79, [['iso', 7], ['ry', 4]], 0.8775, 0.7025);
            K.row(-xv + 0.03, xv - 0.03, 0.57, [['tbsig', 2], 'tb'], 0.6575, 0.4825);
            base(K, [['#8f979c', 0.007, 10, 0.42], ['#d9c21f', 0.006, 3, 0.42]]);
        },
        // ==== 電源 ====
        ups: function (K) {
            K.plate(0.16, 2.26);
            const z = K.zp + 0.02;
            [0, 1, 2].forEach(function (i) {
                const y = 1.90 - i * 0.34;
                K.unitBox('upsm', 'upsf', -0.16, y, z, 0.36, 0.30, 0.34, '#2b3035');
                K.unitBox('board', 'gate', 0.20, y + 0.07, z, 0.24, 0.10, 0.03, '#26507e');
                K.unitBox('igbt', 'igbt', 0.20, y - 0.07, z, 0.20, 0.11, 0.06, '#1b1d20');
                K.blink(-0.05, y + 0.02, z + 0.3414, 0.006);
            });
            K.row(-K.half + 0.05, K.half - 0.05, 0.86, [['ffb225', 3], 'ffb100'], NaN, NaN);
            K.row(-K.half + 0.05, K.half - 0.05, 0.56, [['mc', 3], ['cp2', 3], 'spd'], NaN, NaN);
            K.row(-K.half + 0.05, K.half - 0.05, 0.36, [['tbp', 3], 'tbe'], NaN, NaN);
            [-1, 1].forEach(function (s) { K.fan(s * 0.20, 2.17, K.zp + 0.08, 0.050); });
            base(K, [['#b5332c', 0.016, 2, 0.32], ['#e9e9e4', 0.016, 2, 0.32], ['#2b5fa8', 0.016, 2, 0.32]]);
        },
        batt: function (K) {
            // 蓄電池を5段の棚に並べ、直列につなぐ
            for (let r = 0; r < 5; r++) {
                const y = 0.24 + r * 0.40;
                K.m.box(K.half * 1.96, 0.02, 0.54, '#8b9297', 0, y - 0.012, 0.02);
                for (let i = 0; i < 4; i++) {
                    const x = (i - 1.5) * 0.20;
                    K.m.box(0.165, 0.21, 0.36, '#4a5157', x, y + 0.105, 0.04);
                    K.m.face('batf', 0.158, 0.13, x, y + 0.11, 0.2206);
                    [-0.05, 0.05].forEach(function (q, k) { K.s.cyl(0.011, 0.03, '#b9bfc3', x + q, y + 0.225, 0.15, 'y', 8); K.m.cyl(0.015, 0.014, k ? '#22262a' : '#c0392b', x + q, y + 0.217, 0.15, 'y', 10); });
                    if (i < 3) K.m.tube([[x + 0.05, y + 0.235, 0.15], [x + 0.10, y + 0.265, 0.15], [x + 0.15, y + 0.235, 0.15]], 0.007, '#c0392b', 0.02, 6);
                }
                K.mark('batt', 0, y + 0.12, 0.04, 0.80, 0.25, 0.36);
            }
            K.unitBox('ffb', 'ffb225', 0, 2.19, 0.06, 0.12, 0.12, 0.09, '#2b2f33');
        },
        dcps: function (K) {
            K.grid([2.16, 1.90, 1.60, 1.32, 1.04, 0.76, 0.48], [
                ['ffb100', 'ffb2p', 'spd', ['cp2', 3]], [['avr20', 4]], [['avr20', 4]], [['diode', 4], ['fuseh', 2]], [['cp1', 20]], [['tb', 3], 'tbe']]);
            base(K, [['#3f7fcf', 0.009, 10, 0.42], ['#b5332c', 0.012, 2, 0.42]]);
        }
    };

    Z.ELEC_CONTROL_PATTERNS = Object.freeze(P);
})(window);
