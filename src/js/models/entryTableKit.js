/**
 * V29 入側の通板テーブルと、溶接ループの押上げロール（PLTCM / CGL 共用）
 * ・リールの出口から#1ブライドルまで、ロールとロールの間の板を、下からテーブルで支える（両側に、板の横ずれを止めるサイドガイド）
 *   PHOTO CELL の光が通る所だけは、テーブルを切り欠く
 * ・溶接機の入側と出側では、ループの真ん中のロールを油圧で上げ、板を下から押し上げてループを作る
 *   ロールの高さは、板のループの頂点（entryMergeKit.js の loopPoints）と同じ値から決める
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const HT = 0.007;               // 帯鋼の半厚（表示用）
    const T = Object.freeze({
        TOP: 0.014,                 // 板の中心から、テーブルの上面まで
        W: 1.34, GUIDE_Z: 0.690, FRAME_Z: 0.710,
        SLOT: 0.055,                // PHOTO CELL・WPD の光の通り道（片側）
        R: 0.050,                   // テーブルの中のフリーロール
        MIN: 0.09                   // これより短い所は、前後のロールだけで足りる
    });
    const LR = 0.14;                // 押上げロールの半径。ループの頂点の曲がり（半径0.22 m以上）より小さくする
    const CYL = Object.freeze({ z: 0.34, y0: 0.04, top: 0.82 });       // 2段に伸びるシリンダーの筒

    /** 区間 [x0, x1] から、cuts（X）の光の通り道を抜いた残り */
    function split(x0, x1, cuts) {
        let list = [[x0, x1]];
        cuts.forEach(function (c) {
            const next = [];
            list.forEach(function (s) {
                if (c + T.SLOT <= s[0] || c - T.SLOT >= s[1]) { next.push(s); return; }
                next.push([s[0], c - T.SLOT], [c + T.SLOT, s[1]]);
            });
            list = next;
        });
        return list.filter(function (s) { return s[1] - s[0] >= T.MIN; });
    }

    /** テーブルを置く区間の一覧 { x0, x1, y, floor, lane, legs: 脚を置くXの範囲 | null } */
    function tableSpans(L, bridleX) {
        const E = L.ENTRY_LINE;
        const PC = E.PHOTO_CELLS;
        const WY = L.WELD_Y;
        const SH = Z.ENTRY_SCRAP;
        const out = [];
        const add = function (x0, x1, y, floor, lane, cuts, legs) {
            split(x0, x1, cuts || []).forEach(function (s) {
                const a = legs === null ? null : [Math.max(s[0] + 0.07, legs ? legs[0] : -Infinity), Math.min(s[1] - 0.07, legs ? legs[1] : Infinity)];
                out.push({ x0: s[0], x1: s[1], y: y, floor: floor, lane: lane, legs: a && a[1] >= a[0] && s[1] - s[0] >= 0.20 ? a : null });
            });
        };
        const LV = [-0.90, 0.795];                          // プロセッサーの、最初のロールの手前と最後のロールの後
        const feed = E.SHEAR_X + SH.FEED - 0.07;            // シャーの送りロールの手前
        const hinge = E.SHEAR_X + SH.FLAP.x + 0.115;        // 落とし板の丁番の後
        // 上段（床の上）
        const p1 = E.PASS1;
        const d = E.DECK.y;
        const tb = E.TABLE_X;
        add(L.POR1.x + 1.72 + 0.14, E.LEVELER1_X + LV[0], p1, d, 1, PC.lanes[0]);
        add(E.LEVELER1_X + LV[1], tb[0] - 0.12, p1, d, 1, PC.lanes[0], [E.LEVELER1_X + 1.03, Infinity]);
        for (let i = 1; i < tb.length; i++) add(tb[i - 1] + 0.12, tb[i] - 0.12, p1, d, 1);
        add(tb[tb.length - 1] + 0.12, feed, p1, d, 1, [], [-Infinity, E.DECK.x1 - 0.12]);
        add(hinge, E.TOP_ROLL_X - 0.21, p1, 0, 1, PC.lanes[0], null);
        // 下段
        const p2 = E.PASS2;
        add(L.POR2.x + 1.72 + 0.14, E.LEVELER2_X + LV[0], p2, 0, 2, PC.lanes[1], null);
        add(E.LEVELER2_X + LV[1], feed, p2, 0, 2, PC.lanes[1], null);
        add(hinge, E.HOLD_X - 0.18, p2, 0, 2, PC.lanes[1], null);
        add(E.HOLD_X + 0.20, E.MERGE_X - 0.23, p2, 0, 2, [L.LOOP_IN[0] - PC.stopE]);
        // 合流 → 入側ループ → 溶接機 → 出側ループ → #1ブライドル
        const c0 = (L.LOOP_IN[0] + L.LOOP_IN[1]) / 2;
        const c1 = (L.LOOP_OUT[0] + L.LOOP_OUT[1]) / 2;
        const g = LR + 0.03;
        add(E.MERGE_X + 0.23, c0 - g, WY, 0, 0);
        add(c0 + g, L.LOOP_IN[1] - 0.15, WY, 0, 0);
        add(L.LOOP_IN[1] + 0.15, L.WELDER_X - 0.61, WY, 0, 0, [L.WELD_CELL_X], null);
        add(L.WELDER_X + 0.61, L.LOOP_OUT[0] - 0.15, WY, 0, 0, [], null);
        add(L.LOOP_OUT[0] + 0.15, c1 - g, WY, 0, 0);
        add(c1 + g, bridleX - 0.62, WY, 0, 0, isFinite(L.WELD_WPD_X) ? [L.WELD_WPD_X] : [], [-Infinity, bridleX - 1.20]);     // 端は、ブライドルの下段ロールの上へ張り出す
        return out;
    }

    /**
     * o: { L: 配置, path1: 上段の帯鋼の経路, bridleX: #1ブライドルの芯, rolls: 回転させるロールの一覧, tableId, lifterId: 機器ID }
     * 戻り値 { setLift(i, d), getState(), spans }
     */
    function buildEntryTables(root, mats, o) {
        const box = Z.makeBox;
        const post = Z.makePost;
        const zroll = Z.makeZRoll;
        const L = o.L;
        const E = L.ENTRY_LINE;
        const WY = L.WELD_Y;
        const both = function (fn) { [-1, 1].forEach(fn); };

        // ---- 通板テーブル ----
        const g = new THREE.Group();
        const f = new THREE.Group();
        const spans = tableSpans(L, o.bridleX);
        spans.forEach(function (s) {
            const n = s.x1 - s.x0;
            const x = (s.x0 + s.x1) / 2;
            const roll = n > 0.72;                          // 長い所は、真ん中にフリーロールを入れる
            const plates = roll ? [[s.x0, x - T.R - 0.012], [x + T.R + 0.012, s.x1]] : [[s.x0, s.x1]];
            plates.forEach(function (p) { f.add(box(p[1] - p[0], 0.014, T.W, mats.galvSteel, (p[0] + p[1]) / 2, s.y - T.TOP - 0.007, 0)); });
            both(function (k) {
                f.add(box(n, 0.10, 0.05, mats.frameTeal, x, s.y - 0.080, k * T.FRAME_Z));
                f.add(box(n, 0.10, 0.018, mats.safetyYellow, x, s.y + 0.020, k * T.GUIDE_Z));        // 板の横ずれを止めるサイドガイド
            });
            (n > 0.45 ? [s.x0 + 0.05, s.x1 - 0.05] : [x]).forEach(function (q) { f.add(box(0.05, 0.06, T.FRAME_Z * 2, mats.frameTeal, q, s.y - 0.066, 0)); });
            if (roll) {
                // 細くて目印も無いロールは、回しても見分けがつかない。架台と1つにまとめ、描画部品を増やさない
                f.add(zroll(T.R, 1.30, mats.galvSteel, x, s.y - HT - T.R, 0, 20), zroll(0.020, 1.50, mats.galvSteel, x, s.y - HT - T.R, 0, 12));
                both(function (k) { f.add(box(0.12, 0.12, 0.05, mats.darkSteel, x, s.y - HT - T.R - 0.015, k * 0.760)); });
            }
            if (!s.legs) return;
            const a = s.legs[1] - s.legs[0] > 0.30 ? s.legs : [(s.legs[0] + s.legs[1]) / 2];
            const top = s.y - 0.125;
            a.forEach(function (q) {
                both(function (k) { f.add(box(0.07, top - s.floor, 0.07, mats.frameTeal, q, (top + s.floor) / 2, k * T.FRAME_Z), box(0.18, 0.02, 0.18, mats.darkSteel, q, s.floor + 0.01, k * T.FRAME_Z)); });
                f.add(box(0.05, 0.06, T.FRAME_Z * 2, mats.frameTeal, q, s.floor + (top - s.floor) * 0.30, 0));
            });
        });
        // 脚を置けない最後の区間は、ブライドルの架台から腕で支える
        const end = spans[spans.length - 1];
        if (!end.legs) both(function (k) { f.add(box(0.05, 0.06, 0.20, mats.frameTeal, end.x1 - 0.04, end.y - 0.10, k * 0.80), box(o.bridleX - 0.30 - end.x1, 0.06, 0.05, mats.frameTeal, (end.x1 + o.bridleX - 0.38) / 2, end.y - 0.10, k * 0.885)); });
        // 上段から下りてくる板を、PHOTO CELL の下から合流ロールの直前まで受ける案内板（柱から腕で支える）
        let steep = null;
        for (let i = 1; i < o.path1.length; i++) if (o.path1[i - 1][1] - o.path1[i][1] > 0.5) steep = [o.path1[i - 1], o.path1[i]];
        if (steep) {
            const at = function (y) { const k = (steep[0][1] - y) / (steep[0][1] - steep[1][1]); return [steep[0][0] + (steep[1][0] - steep[0][0]) * k, y]; };
            const n = Math.hypot(steep[1][0] - steep[0][0], steep[1][1] - steep[0][1]);
            const t = [(steep[1][0] - steep[0][0]) / n, (steep[1][1] - steep[0][1]) / n];
            const cell = Z.entryPhotoPoint(o.path1, E.PHOTO_CELLS.stopE);
            const a = [cell[0] + T.SLOT * 1.3, 0];
            a[1] = steep[0][1] + (a[0] - steep[0][0]) * t[1] / t[0];
            const b = at(WY + 0.15);
            const m = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (a[1] > b[1] && m > 0.08) {
                const p = new THREE.Group();
                p.position.set((a[0] + b[0]) / 2 + t[1] * 0.026, (a[1] + b[1]) / 2 - t[0] * 0.026, 0);
                p.rotation.z = Math.atan2(t[1], t[0]);
                p.add(box(m, 0.016, T.W, mats.galvSteel, 0, 0, 0));
                both(function (k) { p.add(box(m, 0.09, 0.04, mats.frameTeal, 0, 0.01, k * T.GUIDE_Z)); });
                f.add(p);
                both(function (k) { f.add(box(E.MERGE_X - p.position.x + 0.06, 0.06, 0.05, mats.frameTeal, (E.MERGE_X + p.position.x) / 2, p.position.y, k * 0.835), box(0.05, 0.06, 0.18, mats.frameTeal, p.position.x, p.position.y, k * 0.77)); });
            }
        }
        Z.compactGroup(f);
        g.add(f);
        Z.tagEquipment(g, o.tableId);
        root.add(g);

        // ---- 溶接ループの押上げロール ----
        const lg = new THREE.Group();
        const lf = new THREE.Group();
        const LOW = WY - HT - LR;                           // 下げた時のロールの芯。板の下面にちょうど触れ、通板の支えも兼ねる
        const BEAM = 0.26;                                  // ロールの芯から、受けばりまで
        const lifters = [L.LOOP_IN, L.LOOP_OUT].map(function (s) {
            const x = (s[0] + s[1]) / 2;
            const lift = new THREE.Group();                 // 昇降する枠（受けばり・軸受・案内シュー）
            const h = new THREE.Group();
            h.add(box(0.16, 0.12, 1.62, mats.safetyYellow, 0, -BEAM, 0), zroll(0.045, 1.60, mats.safetyYellow, 0, 0, 0, 16));
            both(function (k) {
                h.add(Z.makePlate([[-0.08, -BEAM], [0.08, -BEAM], [0.065, 0.075], [-0.065, 0.075]], 0.06, mats.safetyYellow, 0, 0, k * 0.765));
                h.add(box(0.11, 0.42, 0.022, mats.safetyYellow, 0, -0.13, k * 0.813));
            });
            Z.compactGroup(h);
            const r = Z.addLineRoll(lift, null, mats, 0, 0, LR, { len: 1.42, mat: mats.rubberBelt });
            lift.add(h);
            lift.position.set(x, LOW, 0);
            const mid = new THREE.Group();                  // シリンダーの中段
            const rod = new THREE.Group();                  // シリンダーの棒（受けばりに付く）
            both(function (k) {
                const z = k * CYL.z;
                lf.add(post(0.080, CYL.top - CYL.y0, mats.safetyOrange, x, (CYL.top + CYL.y0) / 2, z, 22), post(0.092, 0.05, mats.darkSteel, x, CYL.top - 0.025, z, 22), box(0.30, 0.04, 0.30, mats.darkSteel, x, 0.02, z));
                mid.add(post(0.058, 0.80, mats.galvSteel, x, CYL.top + 0.01 - 0.40, z, 20), post(0.066, 0.03, mats.galvSteel, x, CYL.top - 0.002, z, 20));
                rod.add(post(0.036, 0.85, mats.chromeRoll, x, LOW - BEAM - 0.06 - 0.425, z, 18));
                // 門形の柱の内側に付けた、昇降の案内レール
                lf.add(box(0.13, WY + L.LOOP_RISE - 0.60, 0.030, mats.darkSteel, x, (WY + L.LOOP_RISE + 0.60) / 2, k * 0.843));
                lf.add(Z.makeHose([[x + 0.08, 0.16, z], [x + 0.22, 0.10, z - 0.10], [x + 0.24, 0.10, -0.90], [x + 0.24, 0.30, -1.20]], 0.016, mats.darkSteel, 18));
            });
            lf.add(box(0.34, 0.30, 0.20, mats.safetyOrange, x + 0.24, 0.35, -1.24), box(0.10, 0.20, 0.10, mats.darkSteel, x + 0.24, 0.10, -1.24));       // 油圧の切替弁
            both(function (k) { lf.add(box(0.07, 0.07, 0.14, mats.darkSteel, x + 0.24 + k * 0.09, 0.53, -1.24)); });
            Z.compactGroup(mid);
            Z.compactGroup(rod);
            lg.add(lift, mid, rod);
            o.rolls.push({ mesh: r, radius: LR, inverted: false });
            return { x: x, lift: lift, mid: mid, rod: rod, d: 0 };
        });
        Z.compactGroup(lf);
        lg.add(lf);
        Z.tagEquipment(lg, o.lifterId);
        root.add(lg);

        return {
            spans: spans,
            /** i: 0=入側 / 1=出側、d: ループの高さ（m）。ロールの上端を、板の頂点の下面に合わせる */
            setLift: function (i, d) {
                const q = lifters[i ? 1 : 0];
                q.d = typeof d === 'number' && isFinite(d) ? Math.max(0, Math.min(L.LOOP_RISE, d)) : 0;
                q.lift.position.y = LOW + q.d;
                q.mid.position.y = q.d / 2;
                q.rod.position.y = q.d;
            },
            /** [{ x: ロールの芯, top: ロールの上端の高さ, lift: 上げた量 }] */
            getState: function () { return lifters.map(function (q) { return { x: q.x, top: q.lift.position.y + LR, lift: q.d }; }); }
        };
    }

    Z.entryTableSpans = tableSpans;
    Z.buildEntryTables = buildEntryTables;
})(window);
