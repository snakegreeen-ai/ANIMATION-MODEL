/**
 * V9 電気室：電力系の盤の中身（高高圧・高圧・変圧器・ドライブ・低圧）
 * 1種類につき1つの関数。K は elecPartsKit.js の道具一式、v は中身の型（同じ種類でも構成を変える）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const PH = ['#b5332c', '#e9e9e4', '#2b5fa8'];          // 三相の色（赤・白・青）
    const three = function (fn) { [-1, 0, 1].forEach(fn); };

    /** 上部の低圧制御室（継電器・端子台・操作用遮断器） */
    function controlBox(K, y0, y1, items) {
        K.m.box(K.half * 2, 0.02, K.d * 0.62, '#aeb3b1', 0, y0, K.d * 0.12);
        K.plate(y0 + 0.02, y1);
        const x = K.half - 0.03;
        K.vduct(-x, y0 + 0.04, y1 - 0.02);
        K.vduct(x, y0 + 0.04, y1 - 0.02);
        const n = items.length;
        for (let i = 0; i <= n; i++) K.hduct(-x + 0.0225, x - 0.0225, y1 - 0.045 - (y1 - y0 - 0.11) * i / n);
        items.forEach(function (it, i) {
            const a = y1 - 0.045 - (y1 - y0 - 0.11) * i / n - 0.0225;
            const b = y1 - 0.045 - (y1 - y0 - 0.11) * (i + 1) / n + 0.0225;
            K.row(-x + 0.03, x - 0.03, (a + b) / 2, it, a, b);
        });
    }
    /** ケーブル端末（円すい形の端末処理）と、下から来る3本のケーブル */
    function terminations(K, y, z, pitch, r, hex, top) {
        three(function (i) {
            const x = i * pitch;
            K.m.tube([[x * 0.72, 0.10, z], [x * 0.72, y * 0.45, z], [x, y * 0.72, z], [x, y - 0.10, z]], r, hex, 0.08, 10);
            K.m.cyl(r * 1.25, 0.11, '#7c2f22', x, y - 0.06, z, 'y', 14);
            [0, 0.035, 0.07].forEach(function (k) { K.m.cyl(r * 2.1, 0.008, '#8a4630', x, y - 0.10 + k, z, 'y', 16); });
            K.m.box(r * 2.4, 0.03, 0.006, PH[i + 1], x, y - 0.17, z + r);
            K.s.box(0.034, top - y + 0.02, 0.010, '#cf8d58', x, (top + y) / 2, z);
        });
        K.mark('term', 0, y - 0.05, z, pitch * 2 + r * 4, 0.26, r * 4.4);
    }
    /** 計器用変流器（樹脂の輪） */
    function currentTransformers(K, y, z, pitch, r) {
        three(function (i) { K.m.box(r * 2.3, 0.10, r * 2.3, '#9c3f2c', i * pitch, y, z); K.m.cyl(r * 0.72, 0.13, '#2a2e32', i * pitch, y, z, 'y', 16); K.m.box(r * 1.2, 0.03, 0.02, '#e9e7dc', i * pitch, y - 0.02, z + r * 1.16); });
        K.mark('ct', 0, y, z, pitch * 2 + r * 2.4, 0.13, r * 2.4);
    }
    /** 引出形の真空遮断器。台車・真空バルブ・前面の操作部 */
    function vcbTruck(K, y, w, h, faceName, key, big) {
        const z = K.d / 2 - 0.20;
        K.s.box(w * 1.06, 0.05, 0.62, '#8b9297', 0, y - h / 2 - 0.025, z - 0.24);
        [-1, 1].forEach(function (s) { K.s.cyl(0.032, 0.03, '#5a6166', s * w * 0.46, y - h / 2 - 0.055, z - 0.02, 'x', 12); K.s.cyl(0.032, 0.03, '#5a6166', s * w * 0.46, y - h / 2 - 0.055, z - 0.44, 'x', 12); });
        K.unitBox(key, faceName, 0, y, z - 0.16, w, h, 0.16, '#8d969b');
        [-1, 1].forEach(function (s) { K.s.box(0.018, 0.10, 0.03, '#2a2e32', s * w * 0.40, y - h * 0.36, z + 0.018); });
        three(function (i) {
            const x = i * w * 0.31;
            const r = big ? 0.066 : 0.048;
            K.m.cyl(r, h * 0.86, '#a34a34', x, y, z - 0.30, 'y', 18);
            [-0.3, 0, 0.3].forEach(function (k) { K.m.cyl(r * 1.22, 0.016, '#8a3a28', x, y + h * k, z - 0.30, 'y', 18); });
            [-0.36, 0.36].forEach(function (k) { K.s.cyl(r * 0.42, 0.18, '#cf8d58', x, y + h * k, z - 0.42, 'z', 12); });
        });
        K.mark('vi', 0, y, z - 0.30, w * 0.86, h * 0.9, 0.18);
    }
    function sidePlates(K, y0, y1) {
        // 高圧の区画を仕切る金属板
        K.m.box(0.006, y1 - y0, K.d * 0.80, '#b6bbb9', -K.half + 0.004, (y0 + y1) / 2, 0);
        K.m.box(0.006, y1 - y0, K.d * 0.80, '#b6bbb9', K.half - 0.004, (y0 + y1) / 2, 0);
        K.m.box(K.half * 2, y1 - y0, 0.006, '#c3c7c4', 0, (y0 + y1) / 2, K.zp - 0.05);
    }
    const PROT = [['cp2', 3], ['ry', 5], 'timer'];

    const P = {
        // ==== 22 kV ====
        hhv_in: function (K) {
            sidePlates(K, 0.15, 1.70);
            K.busbar(false, -K.half + 0.02, K.half - 0.02, 1.54, K.zp + 0.05, 0.085, 0.050);
            three(function (i) { K.s.box(0.045, 0.28, 0.010, '#cf8d58', i * 0.24, 1.37, K.zp + 0.05); });
            vcbTruck(K, 1.02, 0.78, 0.52, 'vcb', 'vcb', true);
            currentTransformers(K, 0.62, -0.08, 0.27, 0.075);
            terminations(K, 0.52, 0.10, 0.27, 0.030, '#c8322b', 0.60);
            K.earth(0.20);
            controlBox(K, 1.72, 2.30, [[['cp2', 3], ['ry', 6], 'fuseh'], [['tbac', 2], ['tb', 2], 'tbe']]);
            K.light();
        },
        hhv_vt: function (K) {
            sidePlates(K, 0.15, 1.70);
            K.busbar(false, -K.half + 0.02, K.half - 0.02, 1.54, K.zp + 0.05, 0.085, 0.050);
            // 計器用変圧器（樹脂モールド）と一次側の限流ヒューズ
            three(function (i) {
                const x = i * 0.27;
                K.m.box(0.20, 0.26, 0.26, '#9c3f2c', x, 0.92, -0.02);
                K.m.box(0.17, 0.10, 0.20, '#8a3626', x, 1.10, -0.02);
                K.m.face('ctr', 0.12, 0.08, x, 0.92, 0.1115);
                K.unitBox('fuse', 'pfuse', x, 1.32, -0.06, 0.055, 0.24, 0.055, '#efeee8');
                K.s.box(0.03, 0.06, 0.010, '#cf8d58', x, 1.47, -0.03);
            });
            K.mark('vt', 0, 0.97, -0.02, 0.76, 0.36, 0.28);
            // 避雷器
            three(function (i) { K.insulator(i * 0.27, 0.48, 0.12, 0.060, 0.34, '#6f7d86'); K.s.cyl(0.03, 0.03, '#c9ced1', i * 0.27, 0.67, 0.12, 'y', 12); K.m.tube([[i * 0.27, 0.68, 0.12], [i * 0.27, 0.76, 0.12], [i * 0.27, 0.80, 0.0]], 0.009, '#2a2e32', 0.04, 8); });
            K.mark('la', 0, 0.48, 0.12, 0.68, 0.40, 0.13);
            K.earth(0.20);
            controlBox(K, 1.72, 2.30, [[['cp2', 3], 'fuseg', 'fuseh', 'rybig'], [['tbac', 3], 'tbe']]);
            K.light();
        },
        prot: function (K) {
            K.grid([2.16, 1.88, 1.60, 1.32, 1.04, 0.76, 0.48], [
                [['cp2', 4], 'avr5', 'fuseh'], [['rybig', 7]], [['ry', 10]], [['ry', 6], ['timer', 3]], [['iso', 8], 'spd'], [['tbac', 2], ['tbsig', 1], 'tbe']]);
            K.gland([['#3a3f44', 0.010, 6, 0.44], ['#8f979c', 0.007, 8, 0.44]]);
            K.earth(0.19);
            K.light();
        },
        // ==== 3.3 kV ====
        hv_in: function (K) {
            sidePlates(K, 0.15, 1.66);
            K.busbar(false, -K.half + 0.02, K.half - 0.02, 1.50, K.zp + 0.05, 0.075, 0.060);
            vcbTruck(K, 1.02, 0.66, 0.46, 'vcb', 'vcb', false);
            currentTransformers(K, 0.62, -0.06, 0.22, 0.060);
            terminations(K, 0.50, 0.10, 0.22, 0.026, '#e07b1f', 0.60);
            // 零相変流器（3本のケーブルを通す輪）
            K.m.cyl(0.21, 0.05, '#2f5f8f', 0, 0.26, 0.10, 'y', 28);
            K.mark('zct', 0, 0.26, 0.10, 0.42, 0.06, 0.42);
            controlBox(K, 1.68, 2.28, [[['cp2', 3], ['ry', 5]], [['tbac', 2], 'tbsig', 'tbe']]);
            K.light();
        },
        hv_fd: function (K) {
            // 2段積み：上下に1台ずつ遮断器を収める
            sidePlates(K, 0.15, 2.28);
            K.m.box(K.half * 2, 0.02, K.d * 0.8, '#aeb3b1', 0, 1.20, 0);
            K.busbar(true, 0.30, 2.20, 0, K.zp + 0.04, 0.10, 0.045);
            [0, 1].forEach(function (i) {
                const y = 0.50 + i * 1.06;
                vcbTruck(K, y, 0.58, 0.36, 'vcs', i ? 'vcs' : 'vcs', false);
                three(function (k) { K.unitBox('fuse', 'pfuse', k * 0.17, y + 0.33, 0.02, 0.060, 0.20, 0.060, '#efeee8'); });
                K.row(-K.half + 0.05, K.half - 0.05, y + 0.52, [['cp2', 2], ['ry', 4], 'tbac'], NaN, NaN);
                currentTransformers(K, y - 0.26, 0.24, 0.17, 0.040);
            });
            K.light();
        },
        hv_st: function (K) {
            // 高圧電動機盤：限流ヒューズ＋真空電磁接触器＋保護継電器
            sidePlates(K, 0.15, 1.66);
            K.busbar(false, -K.half + 0.02, K.half - 0.02, 1.52, K.zp + 0.05, 0.070, 0.045);
            three(function (k) { K.unitBox('fuse', 'pfuse', k * 0.20, 1.26, 0.0, 0.075, 0.26, 0.075, '#efeee8'); K.s.box(0.03, 0.10, 0.010, '#cf8d58', k * 0.20, 1.43, -0.05); });
            vcbTruck(K, 0.84, 0.58, 0.36, 'vcs', 'vcs', false);
            currentTransformers(K, 0.56, 0.06, 0.20, 0.050);
            terminations(K, 0.46, 0.10, 0.20, 0.022, '#e07b1f', 0.54);
            K.unitBox('spd', 'spd', 0.34, 0.34, 0.12, 0.10, 0.20, 0.10, '#d5d8d6');
            controlBox(K, 1.68, 2.28, [[['cp2', 2], ['ry', 4], 'timer'], ['tbac', 'tbsig', 'tbe']]);
            K.light();
        },
        hv_sc: function (K) {
            // 進相コンデンサ3台と直列リアクトル
            sidePlates(K, 0.15, 2.26);
            three(function (i) {
                const x = i * 0.27;
                K.m.box(0.20, 0.52, 0.46, '#8e979b', x, 0.62, 0);
                K.m.face('np_hv_sc', 0.17, 0.05, x, 0.72, 0.2315);
                [-0.05, 0.05].forEach(function (k) { K.insulator(x + k, 0.95, 0.05, 0.026, 0.13); });
                K.m.box(0.24, 0.40, 0.30, '#9c3f2c', x, 1.60, 0);
                K.m.box(0.26, 0.05, 0.36, '#4d5356', x, 1.83, 0);
                K.m.box(0.26, 0.05, 0.36, '#4d5356', x, 1.37, 0);
                K.unitBox('fuse', 'pfuse', x, 1.17, 0.10, 0.060, 0.22, 0.060, '#efeee8');
            });
            K.mark('cap', 0, 0.68, 0, 0.76, 0.66, 0.46);
            K.mark('react', 0, 1.60, 0, 0.80, 0.52, 0.36);
            K.busbar(false, -K.half + 0.02, K.half - 0.02, 2.08, K.zp + 0.05, 0.070, 0.045);
            K.earth(0.20);
            K.light();
        },
        tr: function (K) {
            // モールド変圧器：鉄心・3相の樹脂コイル・冷却ファン・温度計
            const p = K.w * 0.27;
            [0.30, 1.86].forEach(function (y) { K.m.box(K.w * 0.86, 0.20, 0.34, '#4a5055', 0, y, -0.02); K.s.box(K.w * 0.90, 0.07, 0.06, '#8b9297', 0, y, 0.20); K.s.box(K.w * 0.90, 0.07, 0.06, '#8b9297', 0, y, -0.24); });
            K.mark('core', 0, 1.86, -0.02, K.w * 0.9, 0.22, 0.5);
            three(function (i) {
                const x = i * p;
                K.m.cyl(p * 0.34, 1.36, '#4a5055', x, 1.08, -0.02, 'y', 18);
                K.m.cyl(p * 0.46, 1.10, '#a34634', x, 1.08, -0.02, 'y', 30);
                [-0.42, -0.14, 0.14, 0.42].forEach(function (k) { K.m.cyl(p * 0.47, 0.018, '#8a3626', x, 1.08 + k, -0.02, 'y', 30); });
                K.m.box(0.09, 0.62, 0.05, '#8a3626', x, 1.08, p * 0.45 - 0.01);
                [-0.24, -0.08, 0.08, 0.24].forEach(function (k) { K.s.cyl(0.014, 0.03, '#d7b25a', x, 1.08 + k, p * 0.45 + 0.03, 'z', 8); });
                K.insulator(x, 2.05, 0.05, 0.038, 0.16);
                K.s.box(0.045, 0.30, 0.012, '#cf8d58', x, 2.06, -0.26);
                K.m.box(0.05, 0.05, 0.016, PH[i + 1], x, 2.18, -0.26);
                K.fan(x, 0.52, 0.32, 0.085);
            });
            K.mark('coil', 0, 1.08, -0.02, p * 2.94, 1.12, p * 0.94);
            K.unitBox('tempc', 'mmeter', K.w * 0.40, 1.30, 0.36, 0.12, 0.12, 0.08, '#25292d');
            K.unitBox('tb', 'tb', K.w * 0.36, 0.76, 0.38, 0.16, 0.06, 0.04, '#d8d4c4');
            K.earth(0.16);
            K.light();
        },
        // ==== 主機ドライブ ====
        drv_conv: function (K, v) {
            // 相ごとの電力変換ユニット（半導体スタック）を3段×2列に積む
            sidePlates(K, 0.15, 2.28);
            K.busbar(false, -K.half + 0.02, K.half - 0.02, 2.14, K.zp + 0.05, 0.060, 0.050);
            three(function (i) {
                const y = 0.62 + (i + 1) * 0.54;
                [-1, 1].forEach(function (s) {
                    const x = s * K.half * 0.48;
                    K.m.box(K.half * 0.88, 0.46, 0.44, '#3a4147', x, y, -0.02);
                    K.s.box(K.half * 0.84, 0.15, 0.02, '#aab1b5', x, y - 0.125, 0.212);
                    for (let k = 0; k < 9; k++) K.m.box(0.006, 0.14, 0.012, '#5b6369', x + K.half * 0.80 * (k / 8 - 0.5), y - 0.125, 0.224);
                    K.mark('fin', x, y - 0.125, 0.21, K.half * 0.84, 0.15, 0.04);
                    K.unitBox('igbt', 'igbt', x - K.half * 0.21, y + 0.03, 0.20, 0.17, 0.10, 0.045, '#1b1d20');
                    K.unitBox('igbt', 'igbt', x + K.half * 0.21, y + 0.03, 0.20, 0.17, 0.10, 0.045, '#1b1d20');
                    K.unitBox('gate', 'gate', x, y + 0.155, 0.20, 0.22, 0.085, 0.020, '#26507e');
                    for (let k = 0; k < 4; k++) K.blink(x - 0.0815 + k * 0.0242, y + 0.131, 0.2225, 0.004);
                    [-1, 1].forEach(function (q) { K.s.box(0.022, 0.09, 0.03, '#c9ced1', x + q * K.half * 0.38, y + 0.16, 0.225); });
                });
                K.unitBox('fuse', 'pfuse', 0, y, 0.12, 0.070, 0.19, 0.080, '#efeee8');
            });
            // 冷却水の配管（青:給水・赤:戻り）
            [[-1, '#2f6db5'], [1, '#b5462f']].forEach(function (c) {
                const x = c[0] * (K.half - 0.03);
                K.m.cyl(0.020, 1.90, c[1], x, 1.18, 0.30, 'y', 12);
                three(function (i) { K.m.tube([[x, 0.62 + (i + 1) * 0.54, 0.30], [x - c[0] * 0.05, 0.62 + (i + 1) * 0.54, 0.31], [x - c[0] * 0.10, 0.60 + (i + 1) * 0.54, 0.24]], 0.010, '#20252a', 0.03, 8); });
            });
            K.mark('water', -K.half + 0.03, 1.18, 0.30, 0.05, 1.90, 0.05);
            K.mark('water', K.half - 0.03, 1.18, 0.30, 0.05, 1.90, 0.05);
            if (v) K.unitBox('board', 'pcb', 0, 0.28, 0.20, 0.26, 0.17, 0.02, '#1f6b46');
            K.light();
        },
        drv_cap: function (K) {
            sidePlates(K, 0.15, 2.28);
            // 直流の銅帯（正・負）と平滑コンデンサ群
            [[-1, '#b5332c'], [1, '#2b5fa8']].forEach(function (c) { K.s.box(0.07, 1.90, 0.014, '#cf8d58', c[0] * 0.05, 1.20, 0.02); K.m.box(0.075, 0.06, 0.018, c[1], c[0] * 0.05, 2.08, 0.02); });
            K.mark('bus', 0, 1.20, 0.02, 0.18, 1.90, 0.03);
            for (let r = 0; r < 5; r++) {
                [-1, 1].forEach(function (s) {
                    for (let k = 0; k < 2; k++) {
                        const x = s * (0.17 + k * 0.155);
                        const y = 0.36 + r * 0.31;
                        K.m.cyl(0.066, 0.24, '#2d4a6e', x, y, 0.06, 'y', 20);
                        K.s.cyl(0.067, 0.012, '#c9ced1', x, y + 0.125, 0.06, 'y', 20);
                        [-0.022, 0.022].forEach(function (q) { K.s.cyl(0.009, 0.024, '#d7b25a', x + q, y + 0.142, 0.06, 'y', 8); });
                        K.m.box(0.05, 0.09, 0.003, '#e9e7dc', x, y, 0.1265);
                    }
                    K.m.box(0.33, 0.010, 0.24, '#8f979c', s * 0.25, 0.23 + r * 0.31, 0.06);
                });
            }
            K.mark('cap', -0.25, 1.0, 0.06, 0.32, 1.60, 0.14);
            K.mark('cap', 0.25, 1.0, 0.06, 0.32, 1.60, 0.14);
            three(function (i) { K.unitBox('fuse', 'pfuse', i * 0.16, 2.02, 0.10, 0.065, 0.19, 0.070, '#efeee8'); });
            K.unitBox('resist', 'warnlv', 0, 0.20, 0.10, 0.20, 0.08, 0.10, '#8a7a5a');
            K.light();
        },
        drv_ctl: function (K) {
            const z = K.zp + 0.02;
            K.grid([2.16, 1.62, 1.30, 1.00, 0.72, 0.46], [
                null, [{ plc: ['ps', 'cpu', 'net', 'cnt', 'ai', 'ao', 'di', 'do'] }], [['avr10', 2], ['cp1', 6], 'mconv'], [['ry', 8], 'hub'], [['tbsig', 2], ['tb', 1], 'tbe']]);
            // 上段：ドライブ制御基板（主演算・速度・電流）
            [-1, 1].forEach(function (s) { K.unitBox('board', 'pcb', s * 0.15, 2.00, z, 0.25, 0.19, 0.018, '#1f6b46'); K.unitBox('board', 'pcb', s * 0.15, 1.78, z, 0.25, 0.19, 0.018, '#1f6b46'); });
            for (let i = 0; i < 8; i++) K.blink(-0.255 + (i % 2) * 0.30, 1.72 + (i >> 1) * 0.10, z + 0.0195, 0.004);
            K.gland([['#d9c21f', 0.006, 6, 0.42], ['#8f979c', 0.008, 8, 0.42], ['#3a3f44', 0.010, 4, 0.42]]);
            K.earth(0.19);
            K.light();
        },
        vvvf: function (K, v) {
            const type = v % 3;
            if (type === 0) {
                // 小容量4台：上段に遮断器、各インバータに電磁接触器とフィルタ
                K.grid([2.18, 1.90, 1.52, 1.24, 0.86, 0.58, 0.38], [
                    [['ffb30', 4]], [['inv_s', 4]], [['mc', 4]], [['inv_s', 4]], [['nfil', 3], ['cp2', 2]], [['tbp', 2], 'tbsig', 'tbe']]);
            } else if (type === 1) {
                K.grid([2.18, 1.88, 1.42, 1.14, 0.68, 0.40], [
                    [['ffb100', 2], ['cp2', 2], 'ctr'], [['inv_m', 2]], [['mc', 3], 'nfil', 'thr'], [['inv_m', 2]], [['tbp', 2], 'tbsig', 'tbe']]);
            } else {
                K.grid([2.18, 1.86, 1.16, 0.88, 0.60, 0.38], [
                    ['ffb225', 'ffb100', 'spd'], ['inv_l', 'inv_m'], [['mc', 3], ['cp2', 3]], [['ry', 6], 'avr5', 'timer'], [['tbp', 2], 'tbsig', 'tbe']]);
            }
            [-1, 0, 1].forEach(function (i) { K.fan(i * K.half * 0.55, 2.245, K.zp + 0.10, 0.034); });
            K.gland([[PH[0], 0.012, 2, 0.42], [PH[1], 0.012, 2, 0.42], [PH[2], 0.012, 2, 0.42], ['#8f979c', 0.007, 5, 0.42]]);
            K.earth(0.19);
            K.light();
        },
        drv_aux: function (K) {
            K.plate(0.15, 2.26);
            // 交流リアクトル2台と制動抵抗器
            [0.46, 1.02].forEach(function (y) {
                [y - 0.19, y + 0.19].forEach(function (q) { K.m.box(0.56, 0.06, 0.20, '#4a5055', 0, q, -0.02); });
                three(function (i) { K.m.box(0.055, 0.34, 0.18, '#4a5055', i * 0.19, y, -0.02); K.m.box(0.135, 0.25, 0.26, '#b5703a', i * 0.19, y, -0.02); K.m.box(0.137, 0.02, 0.262, '#e9e7dc', i * 0.19, y + 0.07, -0.02); K.m.box(0.137, 0.02, 0.262, '#e9e7dc', i * 0.19, y - 0.07, -0.02); });
                K.mark('react', 0, y, -0.02, 0.58, 0.44, 0.28);
            });
            for (let i = 0; i < 8; i++) { const y = 1.36 + i * 0.055; K.m.cyl(0.018, 0.56, '#8c8371', 0, y, 0.02, 'x', 12); for (let k = 0; k < 10; k++) K.s.cyl(0.0205, 0.012, '#6b6457', -0.25 + k * 0.055, y, 0.02, 'x', 10); }
            K.mark('resist', 0, 1.55, 0.02, 0.58, 0.46, 0.06);
            K.row(-K.half + 0.05, K.half - 0.05, 2.02, ['ffb100', ['mc', 2], 'thr'], NaN, NaN);
            [-1, 1].forEach(function (s) { K.fan(s * 0.18, 2.20, K.zp + 0.08, 0.045); });
            K.earth(0.19);
            K.light();
        },
        drv_wcu: function (K) {
            // 純水冷却装置：ポンプ2台・板式熱交換器・イオン交換樹脂塔・補給タンク・計器
            K.m.box(K.half * 2, 0.04, K.d * 0.80, '#4d5356', 0, 0.16, 0);
            [-0.52, -0.16].forEach(function (x) {
                K.s.cyl(0.105, 0.30, '#8b9297', x, 0.62, 0.10, 'y', 22);
                K.m.cyl(0.115, 0.04, '#2f5f8f', x, 0.79, 0.10, 'y', 22);
                K.s.cyl(0.125, 0.14, '#c9ced1', x, 0.40, 0.10, 'y', 22);
                K.s.cyl(0.055, 0.12, '#c9ced1', x, 0.40, 0.26, 'z', 16);
                K.m.box(0.30, 0.12, 0.34, '#4a5055', x, 0.24, 0.08);
                K.m.tube([[x, 0.40, 0.32], [x, 0.40, 0.36], [x, 1.02, 0.36], [-0.34, 1.10, 0.30]], 0.022, '#2f6db5', 0.05, 10);
                K.s.box(0.09, 0.03, 0.05, '#c9a23a', x, 0.72, 0.39);
                K.mark('wpump', x, 0.52, 0.12, 0.28, 0.58, 0.36);
            });
            // 熱交換器（重ねた薄板を太い棒で締める）
            [0.13, 0.55].forEach(function (x) { K.m.box(0.035, 0.86, 0.34, '#2f5f8f', x, 0.64, 0.02); });
            for (let i = 0; i < 15; i++) K.s.box(0.012, 0.78, 0.28, i % 2 ? '#c9ced1' : '#9aa3a8', 0.17 + i * 0.024, 0.64, 0.02);
            [0.26, 1.02].forEach(function (y) { [-0.14, 0.18].forEach(function (z) { K.s.cyl(0.012, 0.52, '#8f969a', 0.34, y, z, 'x', 8); }); });
            K.mark('hex', 0.34, 0.64, 0.02, 0.46, 0.88, 0.36);
            // 補給タンク・樹脂塔
            K.s.cyl(0.15, 0.52, '#d3d7d9', -0.52, 1.62, -0.10, 'y', 26);
            K.m.box(0.02, 0.38, 0.012, '#7fc4e8', -0.40, 1.62, 0.02);
            K.mark('xtank', -0.52, 1.62, -0.10, 0.32, 0.54, 0.32);
            K.m.cyl(0.095, 0.62, '#e4dcc0', -0.12, 1.60, -0.10, 'y', 24);
            [1.27, 1.93].forEach(function (y) { K.m.cyl(0.105, 0.05, '#2b3034', -0.12, y, -0.10, 'y', 24); });
            K.mark('ionex', -0.12, 1.60, -0.10, 0.22, 0.70, 0.22);
            K.m.tube([[-0.12, 1.24, -0.10], [-0.12, 1.14, -0.02], [-0.34, 1.10, 0.10]], 0.014, '#2f6db5', 0.04, 8);
            // 盤の上へ出る給水（青）と戻り（赤）
            K.m.tube([[0.34, 1.10, 0.22], [-0.36, 1.10, 0.22], [-0.36, 2.06, 0.0]], 0.034, '#2f6db5', 0.10, 12);
            K.m.tube([[0.36, 2.06, 0.0], [0.36, 1.24, 0.06], [0.52, 1.10, 0.10]], 0.034, '#b5462f', 0.10, 12);
            K.mark('water', -0.36, 1.58, 0.10, 0.08, 0.90, 0.10);
            K.mark('water', 0.36, 1.60, 0.03, 0.08, 0.86, 0.10);
            // 計器と制御部
            K.unitBox('condm', 'mmeter', 0.16, 1.62, 0.14, 0.13, 0.13, 0.06, '#25292d');
            K.unitBox('tempc', 'mmeter', 0.16, 1.44, 0.14, 0.13, 0.13, 0.06, '#25292d');
            K.unitBox('board', 'pcb', 0.58, 1.62, 0.02, 0.20, 0.30, 0.02, '#1f6b46');
            K.unitBox('tb', 'tb', 0.58, 1.38, 0.02, 0.18, 0.06, 0.04, '#d8d4c4');
            K.light();
        },
        // ==== 低圧 ====
        lv_in: function (K) {
            sidePlates(K, 0.15, 2.28);
            K.busbar(true, 0.30, 2.20, 0, K.zp + 0.03, 0.20, 0.080);
            K.unitBox('acb', 'acb', 0, 1.42, -0.02, 0.42, 0.46, 0.26, '#3d434a');
            K.s.box(0.52, 0.04, 0.34, '#8b9297', 0, 1.17, 0.04);
            currentTransformers(K, 1.02, K.zp + 0.05, 0.20, 0.060);
            K.row(-K.half + 0.05, K.half - 0.05, 0.72, [['ffb225', 3], 'ffb100'], NaN, NaN);
            K.row(-K.half + 0.05, K.half - 0.05, 0.40, [['cp2', 3], ['tbac', 2], 'spd'], NaN, NaN);
            K.row(-K.half + 0.05, K.half - 0.05, 1.92, [['cp2', 3], ['ry', 5], 'ctr'], NaN, NaN);
            K.gland([[PH[0], 0.022, 2, 0.60], [PH[1], 0.022, 2, 0.60], [PH[2], 0.022, 2, 0.60]]);
            K.light();
        },
        mcc: function (K, v) {
            // 5段の引出しユニット。上から順に、遮断器・電磁接触器・サーマルリレー・補助継電器
            const n = 5;
            const uh = 0.415;
            K.busbar(true, 0.20, 2.26, 0, K.zp - 0.02, 0.10, 0.030);
            for (let i = 0; i < n; i++) {
                const y0 = 0.165 + i * uh;
                K.m.box(K.half * 2, 0.012, K.d * 0.72, '#b6bbb9', 0, y0, 0.02);
                K.m.box(K.half * 1.92, uh - 0.03, 0.006, '#ddd8c8', 0, y0 + uh / 2, K.zp + 0.002);
                const yc = y0 + uh * 0.66;
                const yl = y0 + uh * 0.22;
                const sets = [[['ffb30', 1], ['mc', 1], ['thr', 1]], [['ffb100', 1], ['mc', 2]], [['elb', 1], ['mc', 1], ['thr', 1]], [['ffb30', 2], ['mc', 2]], [['ffb225', 1], ['mc', 1], ['thr', 1]]][(i + v) % 5];
                K.row(-K.half + 0.05, K.half - 0.16, yc, sets, y0 + uh - 0.02, y0 + uh * 0.40);
                K.row(-K.half + 0.05, K.half - 0.16, yl, [['cp2', 2], ['ry', 3], 'tbac'], y0 + uh * 0.38, y0 + 0.012);
                K.device('fuseh', K.half - 0.10, yc, NaN, NaN);
                // ユニットの出力ケーブル
                PH.forEach(function (c, k) { K.m.tube([[K.half - 0.03 - k * 0.012, 0.10, 0.16], [K.half - 0.03 - k * 0.012, y0 + 0.05, 0.16], [K.half - 0.12, y0 + 0.07, 0.02]], 0.0045, c, 0.03, 6); });
            }
            K.earth(0.13);
        },
        dist: function (K) {
            // 主幹と分岐。中央の銅帯から左右へ分ける
            K.plate(0.16, 2.24);
            K.unitBox('ffb', 'ffb400', 0, 1.98, K.zp + 0.01, 0.16, 0.28, 0.13, '#2b2f33');
            K.busbar(true, 0.52, 1.84, 0, K.zp + 0.03, 0.036, 0.020);
            for (let i = 0; i < 9; i++) {
                const y = 1.76 - i * 0.145;
                [-1, 1].forEach(function (s) {
                    const elb = i % 4 === 3;
                    const x = s * 0.20;
                    K.m.box(0.10, 0.075, 0.075, elb ? '#33434a' : '#2b2f33', x, y, K.zp + 0.045);
                    K.m.face(elb ? 'elb' : 'ffb100', 0.075, 0.074, x, y, K.zp + 0.0832);
                    K.mark(elb ? 'elb' : 'ffb', x, y, K.zp + 0.045, 0.10, 0.075, 0.08);
                    PH.forEach(function (c, k) { K.m.box(0.055, 0.005, 0.005, c, s * 0.115, y + (k - 1) * 0.02, K.zp + 0.052); K.m.box(0.045, 0.005, 0.005, c, s * 0.272, y + (k - 1) * 0.02, K.zp + 0.052); });
                });
            }
            [-1, 1].forEach(function (s) { K.vduct(s * (K.half - 0.03), 0.40, 2.16); });
            K.row(-K.half + 0.08, K.half - 0.08, 0.36, [['tbp', 2], 'tbe', 'spd'], NaN, 0.24);
            K.earth(0.21);
            K.light();
        },
        dist100: function (K) {
            K.grid([2.16, 1.84, 1.56, 1.28, 1.00, 0.72, 0.46], [
                [['ffb100', 2], ['ctr', 2]], [['ffb2p', 7]], [['ffb2p', 7]], [['cp2', 9]], [['cp2', 6], ['cp1', 6]], [['tbac', 2], 'tb', 'tbe']]);
            K.gland([['#d8b02c', 0.008, 8, 0.42], [PH[0], 0.012, 1, 0.42], [PH[2], 0.012, 1, 0.42]]);
            K.earth(0.19);
            K.light();
        }
    };
    P.hhv_fd = P.hhv_in;
    P.drv_inv = P.drv_conv;

    Z.ELEC_POWER_PATTERNS = Object.freeze(P);
})(window);
