/**
 * V12 蛇行制御（CPC）・溶接点検出器（WPD）・トリマー運転室
 * ・CPC : 板端検出器（発光部と受光部）で板のずれを測り、操舵ロールの枠を油圧シリンダーで傾けて板を中央へ戻す
 * ・WPD : 溶接部の近くにあけた穴を通る光を受光器で捉え、溶接点が通ったことを知らせる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const HT = 0.007;                       // 帯鋼の半厚（表示用）

    /** 表示灯。on で明るく光る */
    function lampMaterial(color) {
        return new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.25, roughness: 0.4 });
    }

    /**
     * 蛇行制御装置。o: { x, y, floorY, vertical:帯鋼が縦に走るか, r:ロール半径 }
     * 戻り値の rolls は回転登録用。setSteer(-1〜1) で操舵枠が傾き、シリンダーが伸び縮みする
     */
    function createCpc(mats, o) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const r = o.r || 0.10;
        const d = r + HT;
        const g = new THREE.Group();
        const fix = new THREE.Group();
        const pivot = new THREE.Group();        // 帯鋼の中心を軸に、板面に垂直な軸まわりへ傾く
        const pf = new THREE.Group();
        // u=進行方向、v=板面に垂直な方向 として配置し、縦走行と横走行で共用する
        const at = function (u, v) { return o.vertical ? [v, u] : [u, v]; };
        const rolls = [];
        [[-0.17, -1], [0.17, 1]].forEach(function (q) {
            const p = at(q[0], q[1] * d);
            const m = Z.makeZRoll(r, 1.40, mats.chromeRoll, p[0], p[1], 0, 28);
            pivot.add(m);
            rolls.push({ mesh: m, radius: r, inverted: o.vertical ? q[1] < 0 : q[1] > 0 });
            [-1, 1].forEach(function (s) { pf.add(Z.makeZRoll(0.035, 0.16, mats.galvSteel, p[0], p[1], s * 0.76, 14), box(0.12, 0.12, 0.09, mats.darkSteel, p[0], p[1], s * 0.82)); });
        });
        const w = at(0.60, 0.30);
        [-1, 1].forEach(function (s) { pf.add(box(w[0], w[1], 0.05, mats.safetyYellow, 0, 0, s * 0.88)); });
        const arm = at(0, 0.24);
        pf.add(box(0.07, 0.07, 1.80, mats.safetyYellow, arm[0], arm[1], 0));
        Z.compactGroup(pf);
        pivot.add(pf);
        pivot.position.set(o.x, o.y, 0);
        // 固定架台
        const fx = o.x + (o.vertical ? 0.34 : 0.36);
        const top = o.y + (o.vertical ? 0.42 : 0.46);
        [-1.14, 1.14].forEach(function (z) {
            fix.add(box(0.12, top - o.floorY, 0.12, mats.safetyYellow, fx, (top + o.floorY) / 2, z), box(0.30, 0.03, 0.26, mats.darkSteel, fx, o.floorY + 0.015, z));
            fix.add(box(Math.abs(fx - o.x) + 0.06, 0.09, 0.08, mats.safetyYellow, (fx + o.x) / 2, o.y, z), Z.makeZRoll(0.05, 0.14, mats.darkSteel, o.x, o.y, z * 0.89, 16));
        });
        fix.add(box(0.12, 0.12, 2.40, mats.safetyYellow, fx, top, 0));
        // 板端検出器：板の両端を挟む発光部・受光部
        const eu = 0.42;
        [-0.62, 0.62].forEach(function (z) {
            const s = Math.sign(z);
            [-0.19, 0.19].forEach(function (v) { const p = at(eu, v); fix.add(box(0.12, 0.12, 0.20, mats.hoseRubber, o.x + p[0], o.y + p[1], z)); });
            const l = at(eu, 0.127);
            fix.add(box(o.vertical ? 0.006 : 0.05, o.vertical ? 0.05 : 0.006, 0.16, mats.ledRed, o.x + l[0], o.y + l[1], z));
            const c = at(eu, 0);
            const cw = at(0.05, 0.46);
            fix.add(box(cw[0], cw[1], 0.05, mats.galvSteel, o.x + c[0], o.y + c[1], z + s * 0.20));
            const q = at(eu, 0.24);
            fix.add(box(Math.max(0.06, Math.abs(fx - o.x - q[0]) + 0.06), Math.max(0.05, Math.abs(top - o.y - q[1]) + 0.05), 0.05, mats.galvSteel, (fx + o.x + q[0]) / 2, (top + o.y + q[1]) / 2, z + s * 0.20));
        });
        const cb = Z.makeControlBox(0.46, 0.80, 0.26, mats, mats.ledGreen);
        cb.position.set(fx + 0.10, o.floorY, 1.52);
        fix.add(cb);
        // 操舵シリンダー（油圧）と位置検出器。傾ける枠の駆動側の端を押し引きする
        const cyl = Z.createActuator(mats, 0.045, 0.34, mats.safetyOrange);
        const tail = o.vertical ? [o.x + 0.22, o.y - 0.62, -1.02] : [o.x + 0.90, o.y + 0.02, -1.02];
        fix.add(box(0.10, 0.10, 0.22, mats.darkSteel, tail[0], tail[1], -1.10));
        if (o.vertical) fix.add(box(Math.abs(fx - tail[0]) + 0.10, 0.08, 0.08, mats.darkSteel, (fx + tail[0]) / 2, tail[1], -1.14));
        else fix.add(box(0.10, tail[1] - o.floorY, 0.10, mats.darkSteel, tail[0], (tail[1] + o.floorY) / 2, -1.14));
        fix.add(Z.makeHose([[tail[0], tail[1], -1.16], [tail[0] + 0.10, tail[1] - 0.10, -1.34], [tail[0] + 0.12, o.floorY + 0.04, -1.40]], 0.014, mats.hoseRubber, 10));
        Z.compactGroup(fix);
        g.add(fix, pivot, cyl.group);
        let last = null;
        function setSteer(k) {
            const a = isFinite(k) ? Math.max(-1, Math.min(1, k)) * 0.030 : 0;      // 最大約1.7度
            if (last !== null && Math.abs(a - last) < 1e-5) return a;
            last = a;
            if (o.vertical) pivot.rotation.x = a; else pivot.rotation.y = a;
            // 枠の端（z=-1.02）の動きに合わせてシリンダーを伸縮させる
            const tip = o.vertical ? [o.x + 0.22, o.y - 0.12 + 1.02 * Math.sin(a), -1.02] : [o.x + 0.32 - 1.02 * Math.sin(a), o.y + 0.02, -1.02];
            cyl.set(tail, tip);
            return a;
        }
        setSteer(0);
        return { group: g, fixed: fix, rolls: rolls, setSteer: setSteer, getSteer: function () { return last; } };
    }

    /** 溶接点検出器の門。o: { x, y:パスライン, floorY, no } */
    function createWpd(mats, o) {
        const Z = global.ZRM;
        const box = Z.makeBox;
        const g = new THREE.Group();
        const f = new THREE.Group();
        const up = o.y + 0.34;
        [-0.94, 0.94].forEach(function (z) {
            f.add(box(0.07, up + 0.05 - o.floorY, 0.07, mats.frameBlue, o.x, (up + 0.05 + o.floorY) / 2, z), box(0.20, 0.02, 0.18, mats.darkSteel, o.x, o.floorY + 0.01, z));
        });
        // 上：発光部、下：受光部
        f.add(box(0.09, 0.11, 1.95, mats.frameBlue, o.x, up, 0), box(0.09, 0.09, 1.95, mats.frameBlue, o.x, o.y - 0.24, 0));
        f.add(box(0.06, 0.012, 1.30, mats.lineWhite, o.x, up - 0.060, 0), box(0.06, 0.012, 1.30, mats.hoseRubber, o.x, o.y - 0.190, 0));
        f.add(box(0.13, 0.16, 0.10, mats.panelPaint, o.x, up + 0.02, 1.04), box(0.02, 0.10, 0.34, Z.makeSignMaterial(['WPD' + (o.no || '')], '#123a63', '#ffffff', 0.34, 0.10), o.x - 0.056, up, 0.55));
        f.add(Z.makeHose([[o.x, up, 1.10], [o.x + 0.05, up - 0.30, 1.14], [o.x + 0.02, o.floorY + 0.03, 1.08]], 0.010, mats.cableJacket || mats.hoseRubber, 10));
        Z.compactGroup(f);
        const wait = lampMaterial(0x2fbf5a);
        const hit = lampMaterial(0xff3a20);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.05, up - o.y + 0.17, 1.26), new THREE.MeshBasicMaterial({ color: 0xff4a30, transparent: true, opacity: 0.16, depthWrite: false }));
        beam.position.set(o.x, (up + o.y - 0.24) / 2 + 0.02, 0);
        beam.userData.noShadow = beam.userData.noPick = true;
        const lamp = Z.makePost(0.045, 0.10, wait, o.x, up + 0.115, 0.94, 18);
        const alarm = Z.makePost(0.045, 0.10, hit, o.x, up + 0.225, 0.94, 18);
        lamp.userData.selfLit = alarm.userData.selfLit = true;
        g.add(f, lamp, alarm, beam);
        let state = null;
        function setDetect(on) {
            const k = Boolean(on);
            if (k === state) return;
            state = k;
            lamp.material.emissiveIntensity = k ? 0.12 : 1.1;
            alarm.material.emissiveIntensity = k ? 3.2 : 0.06;
            beam.material.opacity = k ? 0.50 : 0.10;
        }
        setDetect(false);
        return { group: g, fixed: f, x: o.x, y: o.y, setDetect: setDetect, isDetecting: function () { return state === true; } };
    }

    /** PLTCM の CPC と WPD。rolls へ操舵ロールを登録する */
    function buildPltcmStripGuides(root, mats, rolls) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const E = L.LOOPERS;
        const cpc = [[E.entry.x1, 1.45], [E.mid.x1, 1.45], [E.pre.x1, 0.80]].map(function (c) {
            const u = createCpc(mats, { x: c[0], y: c[1], floorY: 0, vertical: true });
            Z.tagEquipment(u.group, 'pltcm_cpc_units');
            root.add(u.group);
            u.rolls.forEach(function (r) { rolls.push(r); });
            return u;
        });
        const DF = 3.85;
        const DY = L.DECK_PASS_Y;
        const wpd = [
            [L.WELD_WPD_X, L.WELD_Y, 0], [E.entry.x1 + 0.42, DY, DF], [L.BRIDLES[3] - 0.86, DY, DF], [E.mid.x1 + 0.62, DY, DF],
            [L.BRIDLES[4] - 0.86, DY, DF], [L.ENCLOSURE.x0 - 0.42, L.PASS_Y, 0], [L.SHEAR_PINCH_X - 0.62, L.PASS_Y, 0]
        ].map(function (p, i) {
            const u = createWpd(mats, { x: p[0], y: p[1], floorY: p[2], no: i + 1 });
            Z.tagEquipment(u.group, 'pltcm_wpd');
            root.add(u.group);
            return u;
        });
        [cpc, wpd].forEach(function (l) { Z.mergeParallelGroups(l.map(function (u) { return u.fixed; })); });      // 動かない架台は1組にまとめて描く
        return { cpc: cpc, wpd: wpd };
    }

    /** CGL の CPC と WPD。rolls: { proc, mid, exit } 板の速さが違う所ごとの、回すロールの一覧 */
    function buildCglStripGuides(root, mats, rolls) {
        const Z = global.ZRM;
        const L = Z.CGL_LAYOUT;
        const E = L.LOOPERS;
        const cpc = [[E.entry.x1 + 1.40, L.WELD_Y, rolls.proc], [E.mid.x1 + 1.38, L.PASS_Y, rolls.mid], [E.exit.x1 + 1.38, L.PASS_Y, rolls.exit]].map(function (c) {
            const u = createCpc(mats, { x: c[0], y: c[1], floorY: 0, vertical: false, r: 0.09 });
            Z.tagEquipment(u.group, 'cgl_cpc');
            root.add(u.group);
            u.rolls.forEach(function (r) { c[2].push(r); });
            return u;
        });
        const wpd = [
            [L.BRIDLES.b1 + 1.16, L.WELD_Y, 0, 'cgl_strip_bridle1'], [L.BRIDLES.b2 - 1.16, L.WELD_Y, 0, 'cgl_strip_cleaning'],
            [L.BRIDLES.b4 + 1.16, L.PASS_Y, 0, 'cgl_strip_mid'], [L.BRIDLES.b4b + 1.16, L.PASS_Y, 0, 'cgl_strip_finish'], [L.SHEAR_X - 1.02, L.EXIT_PASS_Y, L.EXIT_DECK_Y, 'cgl_strip_delivery']
        ].map(function (p, i) {
            const u = createWpd(mats, { x: p[0], y: p[1], floorY: p[2], no: i + 1 });
            u.stripName = p[3];
            Z.tagEquipment(u.group, 'cgl_wpd');
            root.add(u.group);
            return u;
        });
        [cpc, wpd].forEach(function (l) { Z.mergeParallelGroups(l.map(function (u) { return u.fixed; })); });      // 動かない架台は1組にまとめて描く
        return { cpc: cpc, wpd: wpd };
    }

    /**
     * トリマー運転室。トリマー出側のライン真上に、帯鋼をまたぐ門形の架台で支える。
     * 窓は上流側（-X）と床の手前にあり、トリマーとノッチャーを上から見下ろす
     */
    function buildPltcmTrimmerPulpit(root, mats) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const box = Z.makeBox;
        const T = L.TRIM_PULPIT;
        const id = 'pltcm_pulpit_trim';
        const g = new THREE.Group();
        const y = T.y;
        const w = T.w;
        const d = T.d;
        g.position.set(T.x, 0, 0);
        // 門形架台（デッキとルーパー開口の外側に立てる）
        [-1, 1].forEach(function (s) {
            [-w / 2 + 0.25, w / 2 - 0.25].forEach(function (x) {
                const c = Z.makeIBeam(y - 0.35, 0.26, 0.24, 0.03, 0.02, mats.frameBlue, 'y');
                c.position.set(x, (y - 0.35) / 2, s * T.legZ);
                g.add(c, box(0.46, 0.04, 0.46, mats.darkSteel, x, 0.02, s * T.legZ));
            });
            g.add(Z.makeCylinderBetween([-w / 2 + 0.25, 0.4, s * T.legZ], [w / 2 - 0.25, y - 0.7, s * T.legZ], 0.045, mats.frameBlue, 10));
        });
        [-w / 2 + 0.25, w / 2 - 0.25].forEach(function (x) { const b = Z.makeIBeam(T.legZ * 2 + 0.3, 0.34, 0.24, 0.03, 0.02, mats.frameBlue, 'z'); b.position.set(x, y - 0.18, 0); g.add(b); });
        // 床・屋根・側壁（上流側は床近くまでガラス）
        const shell = new THREE.Group();
        g.add(box(w, 0.14, d, mats.darkSteel, 0, y + 0.07, 0));
        shell.add(box(w + 0.5, 0.22, d + 0.3, mats.darkSteel, -0.10, y + 2.62, 0));
        shell.add(box(0.14, 2.38, d, mats.frameTeal, w / 2 - 0.07, y + 1.32, 0));
        [-1, 1].forEach(function (s) {
            shell.add(box(w, 0.80, 0.14, mats.frameTeal, 0, y + 0.54, s * (d / 2 - 0.07)), box(w, 0.30, 0.14, mats.frameTeal, 0, y + 2.36, s * (d / 2 - 0.07)));
            [-w / 2 + 0.07, 0.35].forEach(function (x) { shell.add(box(0.12, 2.38, 0.14, mats.frameTeal, x, y + 1.32, s * (d / 2 - 0.07))); });
        });
        shell.add(box(0.12, 0.22, d, mats.frameTeal, -w / 2 + 0.06, y + 0.24, 0), box(0.10, 0.10, d, mats.frameTeal, -w / 2 + 0.05, y + 1.02, 0));
        const glass = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.12 });
        shell.add(box(0.04, 2.10, d - 0.30, glass, -w / 2 + 0.06, y + 1.42, 0));
        [-1, 1].forEach(function (s) { shell.add(box(w - 0.5, 1.30, 0.04, glass, -0.1, y + 1.58, s * (d / 2 - 0.07))); });
        // 操作卓・椅子（運転者は上流側を向く）
        const k = -w / 2 + 0.86;
        g.add(box(0.56, 0.70, d * 0.70, mats.panelCabinet, k, y + 0.49, 0), box(0.62, 0.05, d * 0.72, mats.darkSteel, k, y + 0.86, 0));
        [-0.7, 0.7].forEach(function (z) { g.add(Z.makePost(0.22, 0.06, mats.hoseRubber, k + 0.85, y + 0.60, z, 20), Z.makePost(0.04, 0.46, mats.galvSteel, k + 0.85, y + 0.36, z, 12), box(0.06, 0.50, 0.40, mats.hoseRubber, k + 1.08, y + 0.92, z)); });
        // 階段（操作側の柱の外から上がり、下流側の踊り場で扉へ入る）
        const lx = w / 2 + 0.55;
        const sz = T.legZ + 0.75;
        g.add(box(1.0, 0.07, sz + 0.45, mats.galvSteel, lx, y + 0.10, (sz + 0.45) / 2), box(0.05, 1.98, 0.82, mats.panelPaint, w / 2 + 0.02, y + 1.14, 0.75));
        g.add(Z.makeHandrail([lx + 0.46, y + 0.12, 0], [lx + 0.46, y + 0.12, sz - 0.45], 1.0, mats.safetyYellow), Z.makeHandrail([lx - 0.4, y + 0.12, 0], [lx + 0.46, y + 0.12, 0], 1.0, mats.safetyYellow));
        const n = Math.round(y / 0.21);
        const dir = T.stairDir;
        const x0 = lx + (dir > 0 ? 0.5 : -0.5);
        for (let i = 1; i < n; i++) g.add(box(0.25, 0.04, 0.80, mats.galvSteel, x0 + dir * 0.21 * (n - i - 0.5), y / n * i + 0.10 * i / n, sz));
        [-0.44, 0.44].forEach(function (q) {
            const a = [x0 + dir * 0.21 * n, 0.04, sz + q];
            const b = [x0, y + 0.08, sz + q];
            g.add(Z.makeCylinderBetween(a, b, 0.06, mats.safetyYellow, 10), Z.makeHandrail(a, b, 0.95, mats.safetyYellow));
        });
        Z.compactGroup(g);
        Z.tagEquipment(g, id);
        root.add(g);
        Z.operatorRooms.addShell(g, shell, id);
        Z.operatorRooms.addDeskPanel(g, mats, { line: 'pltcm', id: id, w: 2.0, at: [k + 0.12, y + 0.99, 0], ry: Math.PI / 2 });
        // 通信箱は下流側の壁。光ケーブルは、板の通り道を避けて駆動側の柱に沿って上げる
        Z.operatorRooms.addRoomNet(root, mats, { line: 'pltcm', at: [T.x + w / 2 - 0.14, y + 1.42, -0.85], ry: -Math.PI / 2, down: [T.x + w / 2 - 0.45, -T.legZ - 0.2] });
        // 溶接点の接近と板の速度を見る画面（運転者は上流側を向く）
        ['track', 'trend'].forEach(function (page, q) { Z.millMonitor.addPanel(root, mats, { line: 'pltcm', page: page, w: 0.72, h: 0.45, at: [T.x + k - 0.16, y + 1.22, (q ? -1 : 1) * 0.42], ry: Math.PI / 2, id: id }); });
        return g;
    }

    global.ZRM.stripGuideKit = Object.freeze({ createCpc: createCpc, createWpd: createWpd });
    global.ZRM.buildPltcmStripGuides = buildPltcmStripGuides;
    global.ZRM.buildCglStripGuides = buildCglStripGuides;
    global.ZRM.buildPltcmTrimmerPulpit = buildPltcmTrimmerPulpit;
})(window);
