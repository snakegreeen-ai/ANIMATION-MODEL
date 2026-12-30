/**
 * V9 電気室：ケーブルトレイと配線
 * ・電圧の区分（高高圧・高圧・低圧・極低圧・通信）ごとに、専用の段のトレイへ分けて通す
 * ・電力のラックと信号のラックを離し、信号側へノイズが乗らない配置にする
 * ・ケーブルは盤から床の開口を通り、最上段より上（または最下段より下）を横切ってから、段の横からトレイへ入る
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    const W = 0.70;                 // トレイの幅
    /** 段の配置。side はラックの外側で縦に下ろす位置の順番 */
    const TRAYS = Object.freeze({
        b1: {
            hhv: { z: 3.2, y: -0.95, x0: -10.35, x1: 1.0, side: 0 },
            hv: { z: 3.2, y: -1.45, x0: -10.35, x1: 7.9, side: 1 },
            lv: { z: 3.2, y: -1.95, x0: -6.6, x1: 14.5, side: 2 },
            elv: { z: 7.4, y: -0.95, x0: -11.65, x1: 14.75, side: 0 },
            com: { z: 7.4, y: -1.45, x0: -11.65, x1: 14.75, side: 1 }
        },
        mid: {
            lv: { z: 3.4, y: 5.18, x0: -10.9, x1: 14.2, side: 0 },
            elv: { z: 3.4, y: 4.78, x0: -10.9, x1: 14.75, side: 1 },
            com: { z: 3.4, y: 4.36, x0: -10.9, x1: 14.75, side: 2 }
        }
    });
    const RADIUS = { hhv: 0.026, hv: 0.021, lv: 0.0125, elv: 0.0072, com: 0.0052 };
    const SHADES = {
        hhv: ['#c8322b', '#b52a24', '#d23c33'], hv: ['#f0a040', '#e59535', '#f5ad55'], lv: ['#4f93d8', '#4585c6', '#62a2e2'],
        elv: ['#45ad70', '#3b9c63', '#56bb80'], com: ['#e6d640', '#d8c734', '#eee05a']
    };
    const EXIT = { hv: -1.7, lv: 9.0 };         // 工場側の壁を抜ける位置
    const SIGNAL_EXIT_X = -11.3;

    /** 同じ段の中で、X の範囲が重ならない並び（列と層）を選ぶ */
    function createLanes(radius) {
        const pitch = radius * 2.25;
        const n = Math.max(1, Math.floor((W - 0.08) / pitch));
        const used = [];
        return {
            take: function (a, b) {
                const lo = Math.min(a, b) - 0.12;
                const hi = Math.max(a, b) + 0.12;
                for (let i = 0; i < 400; i++) {
                    if (!used[i]) used[i] = [];
                    if (used[i].every(function (s) { return hi < s[0] || lo > s[1]; })) {
                        used[i].push([lo, hi]);
                        return { dz: ((i % n) - (n - 1) / 2) * pitch, dy: 0.028 + radius + Math.floor(i / n) * radius * 1.9 };
                    }
                }
                return { dz: 0, dy: 0.03 + radius };
            }
        };
    }

    /**
     * 棟1つ分のケーブルを作る。
     * panels : electricalData.js の盤データ
     * 戻り値 : 区分 → { matte, metal } の形と、共通の架台・防火処理材
     */
    function buildCables(panels) {
        const cls = {};
        Object.keys(RADIUS).forEach(function (k) { cls[k] = { cable: Z.createPartBatch(), tray: Z.createPartBatch(), count: 0 }; });
        const common = Z.createPartBatch();
        const steel = Z.createPartBatch();
        const lanes = {};
        Object.keys(TRAYS).forEach(function (f) { lanes[f] = {}; Object.keys(TRAYS[f]).forEach(function (k) { lanes[f][k] = createLanes(RADIUS[k]); }); });
        const E = Z.ELEC_LAYOUT;

        const find = function (type, no) { return panels.filter(function (p) { return p.type === type; })[(no || 1) - 1] || null; };
        const slots = {};
        /** 盤の床（または天井）を抜ける位置。1面の中で横に並べる */
        function slotX(p, key) {
            const id = p.id + key;
            const i = slots[id] = (slots[id] === undefined ? 0 : slots[id] + 1);
            const half = p.sizeW / 2 - 0.16;
            const n = Math.max(1, Math.floor(half * 2 / 0.052));
            const order = i % n;                        // 中央から左右へ振り分ける
            return p.x + (order % 2 ? 1 : -1) * Math.ceil(order / 2) * 0.052 + Math.floor(i / n) * 0.013;
        }

        /** 盤から段へ入る折れ線。from は 'down'(盤の下へ) か 'up'(盤の上へ) */
        function dropPoints(p, floor, k, x, lane) {
            const t = TRAYS[floor][k];
            const up = floor === 'mid' && p.floor === 1;        // 1Fの盤から中間階へ上げる
            const y0 = up ? p.y + p.sizeH - 0.02 : p.y + 0.12;
            const cross = floor === 'b1' ? -0.52 - t.side * 0.05 : up ? 4.10 - t.side * 0.05 : 5.50 - t.side * 0.04;
            const s = p.z < t.z ? -1 : 1;
            const zs = t.z + s * (W / 2 + 0.07 + t.side * 0.07);
            const zp = p.z + (up ? -0.10 : 0.02) + t.side * 0.05;
            const yIn = t.y + 0.15;
            return [[x, y0, zp], [x, cross, zp], [x, cross, zs], [x, yIn, zs], [x, yIn, t.z + lane.dz], [x, t.y + lane.dy, t.z + lane.dz]];
        }
        function draw(k, pts, bend) {
            const c = cls[k];
            const r = RADIUS[k];
            c.cable.tube(pts, r, SHADES[k][c.count % 3], bend || Math.max(0.05, r * 5), k === 'hhv' || k === 'hv' ? 8 : 6);
            c.count += 1;
        }
        /** 盤 → 盤（同じ階のトレイを通る） */
        function link(floor, k, a, b, n) {
            if (!a || !b) return;
            for (let i = 0; i < n; i++) {
                const xa = slotX(a, floor);
                const xb = slotX(b, floor);
                const lane = lanes[floor][k].take(xa, xb);
                const pa = dropPoints(a, floor, k, xa, lane);
                const pb = dropPoints(b, floor, k, xb, lane).reverse();
                draw(k, pa.concat(pb));
            }
        }
        /** 盤 → 工場側の壁 */
        function toWall(k, a, n, ex) {
            if (!a) return;
            const t = TRAYS.b1[k];
            for (let i = 0; i < n; i++) {
                const xa = slotX(a, 'b1');
                const lane = lanes.b1[k].take(xa, ex);
                const y = t.y + lane.dy;
                const x = ex + lane.dz * 0.8;
                draw(k, dropPoints(a, 'b1', k, xa, lane).concat([[x, y, t.z + lane.dz], [x, y, -0.15]]));
            }
        }
        /** 2Fの盤 → 中間階 → 立坑 → 地下の信号ラック → 工場側の壁（現場の配線） */
        function toField(k, a, n) {
            if (!a) return;
            const t = TRAYS.mid[k];
            const u = TRAYS.b1[k];
            const S = E.SHAFT;
            for (let i = 0; i < n; i++) {
                const xa = slotX(a, 'mid');
                const lane = lanes.mid[k].take(xa, 14.5);
                const low = lanes.b1[k].take(-11.5, 14.6);
                const sx = S.x + lane.dz * 0.75;
                const sz = S.z + (k === 'com' ? 0.14 : -0.02) + (lane.dy - 0.03);
                draw(k, dropPoints(a, 'mid', k, xa, lane).concat([
                    [sx, t.y + lane.dy, t.z + lane.dz], [sx, t.y + lane.dy, sz], [sx, u.y + low.dy, sz], [sx - 0.02, u.y + low.dy, u.z + low.dz],
                    [SIGNAL_EXIT_X + low.dz * 0.8, u.y + low.dy, u.z + low.dz], [SIGNAL_EXIT_X + low.dz * 0.8, u.y + low.dy, -0.15]]));
            }
        }

        // ------------------------------------------------------------
        // 1. 配線
        // ------------------------------------------------------------
        const T = Z.ELEC_PANEL_TYPES;
        const all = function (type) { return panels.filter(function (p) { return p.type === type; }); };
        const tr1 = find('tr', 1);
        const tr2 = find('tr', 2);
        // 22 kV：構外 → 受電盤、変圧器一次盤 → 主変圧器
        const inc = find('hhv_in');
        if (inc) {
            for (let i = 0; i < 3; i++) {
                const xa = slotX(inc, 'b1');
                const t = TRAYS.b1.hhv;
                const ex = -10.05 - i * 0.075;
                const lane = lanes.b1.hhv.take(ex, xa);
                draw('hhv', [[ex, t.y + lane.dy, -0.15], [ex, t.y + lane.dy, t.z + lane.dz]].concat(dropPoints(inc, 'b1', 'hhv', xa, lane).reverse()));
            }
        }
        link('b1', 'hhv', find('hhv_fd'), tr1, 3);
        // 3.3 kV
        const hvIn = find('hv_in');
        link('b1', 'hv', tr1, hvIn, 3);
        link('b1', 'hv', find('hv_fd'), tr2, 3);
        link('b1', 'hv', hvIn, find('hv_sc'), 3);
        link('b1', 'hv', hvIn, find('drv_conv'), 3);
        all('hv_st').concat(all('drv_inv')).forEach(function (p) { toWall('hv', p, 3, EXIT.hv); });
        // 低圧：動力は現場へ、制御電源は制御電源分電盤から
        const ctlPower = find('dist100');
        link('b1', 'lv', tr2, find('lv_in'), 4);
        ['vvvf', 'mcc', 'dist', 'drv_aux'].forEach(function (type) { all(type).forEach(function (p) { toWall('lv', p, T[type].b1.lv, EXIT.lv); }); });
        ['prot', 'drv_ctl'].forEach(function (type) { all(type).forEach(function (p) { link('b1', 'lv', ctlPower, p, 1); }); });
        all('drv_wcu').forEach(function (p) { link('b1', 'lv', find('dist'), p, 2); });
        // 中間階：制御電源・制御信号・通信
        const net = find('net');
        const receivers = all('plc_io').concat(all('ry'));
        let turn = 0;
        panels.forEach(function (p) {
            const m = T[p.type].mid;
            if (m.lv && p !== ctlPower) link('mid', 'lv', ctlPower, p, Math.min(2, m.lv));
            if (m.com && p !== net) link('mid', 'com', p, net, Math.min(3, m.com));
            if (!m.elv) return;
            if (p.floor === 1 || p.type === 'plc_cpu' || p.type === 'plc_hs' || p.type === 'dcps') { for (let i = 0; i < Math.min(3, m.elv); i++) { const q = receivers[turn++ % Math.max(1, receivers.length)]; if (q) link('mid', 'elv', p, q, 1); } } else toField('elv', p, m.elv);
        });
        toField('com', net, 6);
        toField('com', find('rnet'), 2);

        // ------------------------------------------------------------
        // 2. トレイ（はしご形）と区分の表示
        // ------------------------------------------------------------
        const H = 0.10;
        function trayX(k, t, face) {
            const b = cls[k].tray;
            const len = t.x1 - t.x0;
            const mx = (t.x0 + t.x1) / 2;
            [-1, 1].forEach(function (s) { b.box(len, H, 0.012, '#b9c0c4', mx, t.y + H / 2, t.z + s * W / 2); b.box(len, 0.010, 0.030, '#b9c0c4', mx, t.y + H, t.z + s * (W / 2 - 0.010)); });
            for (let x = t.x0 + 0.1; x < t.x1; x += 0.30) b.box(0.030, 0.020, W, '#aab2b6', x, t.y + 0.012, t.z);
            // 区分の色の帯と表示板
            cls[k].cable.box(len, 0.030, 0.004, Z.ELEC_CABLE_CLASSES[k].color, mx, t.y + 0.05, t.z + W / 2 + 0.008);
            for (let x = Math.ceil(t.x0) + 1.0; x < t.x1 - 0.8; x += face) cls[k].cable.face('cl_' + k, 0.89, 0.14, x, t.y + 0.05, t.z + W / 2 + 0.013);
        }
        function trayZ(k, x, y, z0, z1, w) {
            const b = cls[k].tray;
            [-1, 1].forEach(function (s) { b.box(0.012, H, z1 - z0, '#b9c0c4', x + s * w / 2, y + H / 2, (z0 + z1) / 2); });
            for (let z = z0 + 0.1; z < z1; z += 0.30) b.box(w, 0.020, 0.030, '#aab2b6', x, y + 0.012, z);
        }
        Object.keys(TRAYS.b1).forEach(function (k) { trayX(k, TRAYS.b1[k], 4.8); });
        Object.keys(TRAYS.mid).forEach(function (k) { trayX(k, TRAYS.mid[k], 4.8); });
        trayZ('hhv', -10.12, TRAYS.b1.hhv.y, 0, 2.85, 0.40);
        trayZ('hv', EXIT.hv, TRAYS.b1.hv.y, 0, 2.85, 0.62);
        trayZ('lv', EXIT.lv, TRAYS.b1.lv.y, 0, 2.85, 0.62);
        ['elv', 'com'].forEach(function (k) { trayZ(k, SIGNAL_EXIT_X, TRAYS.b1[k].y, 0, 7.05, 0.62); trayZ(k, E.SHAFT.x, TRAYS.mid[k].y, 3.75, 7.2, 0.60); });
        // 立坑のはしご（1Fを貫いて地下へ）
        [-0.31, 0.31].forEach(function (dx) { steel.box(0.03, 6.6, 0.05, '#aab2b6', E.SHAFT.x + dx, 1.60, E.SHAFT.z - 0.10); });
        for (let y = -1.6; y < 4.9; y += 0.32) steel.box(0.62, 0.025, 0.025, '#aab2b6', E.SHAFT.x, y, E.SHAFT.z - 0.10);

        // ------------------------------------------------------------
        // 3. 架台（床から立てる支柱と腕）
        // ------------------------------------------------------------
        function rack(z, x0, x1, floorY, ceilY, levels) {
            const n = Math.max(1, Math.round((x1 - x0) / 2.4));
            for (let i = 0; i <= n; i++) {
                const x = x0 + (x1 - x0) * i / n;
                [-1, 1].forEach(function (s) { steel.box(0.05, ceilY - floorY, 0.05, '#a9b1b5', x, (ceilY + floorY) / 2, z + s * (W / 2 + 0.035)); });
                levels.forEach(function (t) { if (x >= t.x0 - 0.05 && x <= t.x1 + 0.05) steel.box(0.05, 0.05, W + 0.10, '#a9b1b5', x, t.y - 0.028, z); });
            }
        }
        const tb = TRAYS.b1;
        const tm = TRAYS.mid;
        rack(3.2, -10.2, 14.4, E.B1_Y, -E.SLAB, [tb.hhv, tb.hv, tb.lv]);
        rack(7.4, -10.6, 13.7, E.B1_Y, -E.SLAB, [tb.elv, tb.com]);
        rack(3.4, -10.75, 13.9, E.MID_Y, E.F2_Y - E.SLAB, [tm.lv, tm.elv, tm.com]);

        // ------------------------------------------------------------
        // 4. 床と壁の開口（防火処理材）
        // ------------------------------------------------------------
        const seal = function (w, h, d, x, y, z) { common.box(w, h, d, '#a4553a', x, y, z); };
        panels.forEach(function (p) {
            const t = T[p.type];
            const w = Math.min(0.62, p.sizeW - 0.14);
            const hasB1 = Object.keys(t.b1).length > 0;
            const hasMid = Object.keys(t.mid).length > 0;
            if (p.floor === 1 && hasB1) seal(w, 0.03, 0.34, p.x, -E.SLAB - 0.012, p.z + 0.06);
            if (p.floor === 1 && hasMid) { seal(w, 0.03, 0.30, p.x, E.MID_Y + 0.012, p.z - 0.04); seal(w, 0.03, 0.30, p.x, E.MID_Y - E.SLAB - 0.012, p.z - 0.04); }
            if (p.floor === 2 && hasMid) seal(w, 0.03, 0.34, p.x, E.F2_Y - E.SLAB - 0.012, p.z + 0.06);
        });
        [[-10.12, tb.hhv.y, 0.62], [EXIT.hv, tb.hv.y, 0.84], [EXIT.lv, tb.lv.y, 0.84], [SIGNAL_EXIT_X, tb.elv.y, 0.84], [SIGNAL_EXIT_X, tb.com.y, 0.84]].forEach(function (q) { seal(q[2], 0.30, 0.03, q[0], q[1] + 0.07, 0.012); });
        seal(0.80, 0.03, 0.46, E.SHAFT.x - 0.02, E.MID_Y + 0.012, E.SHAFT.z);
        seal(0.80, 0.03, 0.46, E.SHAFT.x - 0.02, 0.012, E.SHAFT.z);
        seal(0.80, 0.03, 0.46, E.SHAFT.x - 0.02, -E.SLAB - 0.012, E.SHAFT.z);

        const out = {};
        Object.keys(cls).forEach(function (k) { out[k] = { matte: cls[k].cable.build(), metal: cls[k].tray.build(), count: cls[k].count }; });
        return { classes: out, common: common.build(), steel: steel.build() };
    }

    Z.elecCableKit = Object.freeze({ buildCables: buildCables, TRAYS: TRAYS, WIDTH: W, RADIUS: RADIUS });
})(window);
