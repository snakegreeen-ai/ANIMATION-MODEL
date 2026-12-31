/**
 * V37 追加テスト：リール装入用 PHOTO CELL の並びと、一時停止 → 外径の測定 → 高さ合わせ → 挿入の流れ
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV37Tests = function (runCase, assert, getApp) {
        const TARGETS = [
            { line: 'zrm', engine: 'simEngine', id: 'zrm_por_photo', type: 'loading', which: 0 },
            { line: 'pltcm', engine: 'pltcmEngine', id: 'pltcm_por_photo', type: 'entry_wb_transfer_load1', which: 0 },
            { line: 'cgl', engine: 'cglEngine', id: 'cgl_por_photo', type: 'load_first', which: 0 }
        ];
        const withApp = function (fn) {
            const a = getApp();
            try { fn({ Z: a.win.ZRM, app: a.app }); } finally {
                TARGETS.forEach(function (t) { const e = a.app[t.engine]; e.reset(); e.setPlaying(false); });
                a.app.switchLine('zrm');
                a.app.uiCtrl.goView('overview');
            }
        };
        const layoutOf = function (c, t) { return c.Z[t.line.toUpperCase() + '_LAYOUT']; };
        const reelY = function (c, t) { const L = layoutOf(c, t); return t.line === 'zrm' ? L.REEL_Y : L['POR' + (t.which + 1)].y; };
        /** 装入の工程を細かく進め、コイルの位置と検出を記録する */
        const record = function (c, t, dt, speed) {
            c.app.switchLine(t.line);
            const e = c.app[t.engine];
            const set = c.Z.findReelPhotoCells(t.id)[t.which];
            e.reset();
            e.setPlaying(true);
            const back = e.state.speedMultiplier;
            if (speed) e.setSpeedMultiplier(speed);
            const rows = [];
            for (let i = 0; i < 40 / dt && e.state.steps[e.state.stepIndex].type === t.type; i++) {
                e.update(dt);
                set.api.refresh();
                const p = set.coil.group.position;
                const s = set.api.getState();
                rows.push({ t: e.state.stepElapsed, y: p.y, z: p.z, r: set.coil.group.visible ? set.coil.getRadius() : 0, h: s.height, w: s.width, dia: s.diameter, wide: s.measured });
            }
            e.setSpeedMultiplier(back);
            return { rows: rows.filter(function (q) { return q.r > 0; }), set: set };
        };

        runCase('N-292', '正常系(V37 PHOTO CELLの並び)', 'ZRM・PLTCM・CGL とも、手前（操作側）が高さ用、奥（リール側）が幅用であること', function () {
            withApp(function (c) {
                TARGETS.forEach(function (t) {
                    const sets = c.Z.findReelPhotoCells(t.id);
                    assert(sets.length === (t.line === 'zrm' ? 1 : 2), t.line + ' の組の数が違います：' + sets.length);
                    sets.forEach(function (q) { const s = q.api.getState(); assert(s.zHeight > s.zWidth + 0.62 && s.zWidth > 0.62, t.line + ' の並びが逆か、近すぎます：' + s.zHeight + ' / ' + s.zWidth); });
                });
            });
        });

        runCase('N-293', '正常系(V37 装入の流れ)', '高さ用で一時停止 → 低い所から上げ、頂点が光をさえぎって外径を測る → 芯の高さで止まる → 幅を測りながら水平に挿入、の順であること', function () {
            withApp(function (c) {
                TARGETS.forEach(function (t) {
                    const rec = record(c, t, 0.02);
                    const rows = rec.rows;
                    const s = rec.set.api.getState();
                    const target = reelY(c, t);
                    const stop = rows.filter(function (q) { return Math.abs(q.z - s.zHeight) < 0.005; });
                    assert(stop.length > 50, t.line + ' で、高さ用の所に止まっていません');
                    assert(!stop[0].h && Math.abs(stop[0].y - (target + c.Z.REEL_PHOTO_SCAN)) < 0.005 && stop[0].y < target - 0.1 && !stop[0].w, t.line + ' で、光より低く構えて止まっていません：' + stop[0].y);
                    const cut = stop.findIndex(function (q) { return q.h; });
                    assert(cut > 0 && stop[0].dia === null && Math.abs(stop[cut].dia - 2 * stop[cut].r) < 0.002, t.line + ' の外径が合いません：' + (stop[cut] && stop[cut].dia));
                    assert(stop.every(function (q, i) { return !i || q.y >= stop[i - 1].y - 1e-9; }), t.line + ' で、測る間に上下しています');
                    assert(Math.abs(stop[stop.length - 1].y - target) < 0.003, t.line + ' で、ドラムの高さに合う前に動き出しました：' + stop[stop.length - 1].y);
                    const go = rows.filter(function (q) { return q.t > stop[stop.length - 1].t; });
                    assert(go.length > 50 && go.every(function (q) { return Math.abs(q.y - target) < 0.003; }), t.line + ' で、挿入中に高さが変わりました');
                    assert(go.some(function (q) { return q.w; }) && Math.abs(go[go.length - 1].z) < 0.02, t.line + ' で、幅用を通っていないか、リールへ届いていません');
                    const coilW = 1.24 * rec.set.coil.group.scale.z;
                    assert(Math.abs(go[go.length - 1].wide - coilW) < 0.12, t.line + ' の幅が合いません：' + go[go.length - 1].wide + ' と ' + coilW);
                });
            });
        });

        runCase('N-297', '正常系(V37 低く構えた時のすき間)', '測り始めの低い位置でも、上下段ともコイルがピットの縁や横行台車のレールに当たらず、受け台が下がりきること', function () {
            withApp(function (c) {
                const SCAN = c.Z.REEL_PHOTO_SCAN;
                const chord = function (r, y) { return Math.abs(y) < r ? Math.sqrt(r * r - y * y) : 0; };
                [['pltcm', c.app.pltcmModel], ['cgl', c.app.cglModel]].forEach(function (k) {
                    const L = c.Z[k[0].toUpperCase() + '_LAYOUT'];
                    [L.POR1, L.POR2].forEach(function (reel, i) {
                        const p = k[1].setCarPose(i, L.CAR_WAIT_NORM, 1, 0);
                        assert(Math.abs(p.y - (reel.y + SCAN)) < 0.002, k[0] + (i + 1) + ' で、測り始めの高さまで下がりません：' + p.y);
                        for (let z = 0; z <= 1.0001; z += 0.005) {
                            const q = k[1].setCarPose(i, z, 1);
                            assert(chord(L.COIL_R, q.y) < L.PIT_HALF_W - 0.02 || q.z > L.TRENCH.z0, k[0] + (i + 1) + ' で、ピットの縁に当たります：' + q.z.toFixed(2));
                            if (q.y - L.COIL_R < L.TRENCH.railTop) assert(q.z + 0.62 < L.TRENCH.z0 + 0.1, k[0] + (i + 1) + ' で、横行台車のレールに当たります：' + q.z.toFixed(2) + ' ' + q.y.toFixed(2));
                        }
                    });
                });
                const L = c.Z.ZRM_LAYOUT;
                record(c, TARGETS[0], 0.05).rows.forEach(function (q) {
                    assert(chord(L.COIL_R, q.y) < L.PIT_HALF_W - 0.02, 'ZRM で、ピットの縁に当たります：' + q.y);
                    if (q.z > 5 && q.z < L.SKID_Z - 0.05) assert(q.y > L.SKID_CY, 'ZRM で、スキッドを越える前に下がりました：' + q.z.toFixed(2) + ' ' + q.y.toFixed(2));
                });
            });
        });

        runCase('N-294', '正常系(V37 運転中の装入)', '空いたリールへの次のコイルの装入でも、待機位置で測ってから挿入し、説明が順に変わること', function () {
            withApp(function (c) {
                const K = c.Z.sequenceKit;
                [[0.4, undefined], [0, 0.4]].forEach(function (q) {
                    const notes = [];
                    let last = null;
                    for (let k = 0; k <= 0.5; k += 0.002) {
                        const r = K.loadReel(k, 0, 1, q[0], q[1], 0.3);
                        if (r.note && notes[notes.length - 1] !== r.note) notes.push(r.note);
                        if (r.car[0] > 0.401) assert(r.car[3] > 0.999, '高さが合う前に前進しました：' + k.toFixed(3));
                        if (r.car[3] > 0.001 && r.car[3] < 0.999) assert(Math.abs(r.car[0] - 0.4) < 1e-6, '止まらずに測っています：' + k.toFixed(3));
                        if (last !== null) assert(Math.abs(r.car[0] - last) < 0.03, '台車が飛びました');
                        last = r.car[0];
                    }
                    assert(/一時停止/.test(notes[0]) && /外径/.test(notes[1]) && /中心の高さ/.test(notes[2]) && /幅用/.test(notes[3]), '説明の順番が違います：' + notes.join(' / '));
                });
            });
        });

        /** 機器IDの部品だけの箱（操作盤1面ごと） */
        const boxesOf = function (c, objs) { const T = getApp().win.THREE; return objs.map(function (o) { o.updateWorldMatrix(true, true); return new T.Box3().setFromObject(o); }); };
        /** ほかの機器の頂点が、箱の中へ入っていれば、その機器IDを返す */
        const hitOf = function (c, boxes, own) {
            const T = getApp().win.THREE;
            const v = new T.Vector3();
            let hit = null;
            const all = new T.Box3();
            boxes.forEach(function (b) { all.union(b); });
            let root = c.app.models.porPanel.root;
            while (root.parent && !root.parent.isScene) root = root.parent;
            root.updateMatrixWorld(true);
            const one = new T.Box3();
            root.traverseVisible(function (m) {
                if (hit || !m.isMesh || !m.geometry.attributes.position || own.indexOf(m.userData.equipmentId) >= 0) return;
                if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
                if (!one.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).intersectsBox(all)) return;
                const p = m.geometry.attributes.position;
                for (let i = 0; i < p.count && !hit; i++) {
                    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
                    if (v.y > 0.05 && boxes.some(function (b) { return b.containsPoint(v); })) hit = (m.userData.equipmentId || m.name || '名前なし') + ' ' + v.toArray().map(function (n) { return n.toFixed(2); });
                }
            });
            return hit;
        };

        runCase('N-295', '正常系(V37 アーム式操作盤の復活)', 'ミル正面の左右に操作盤があり、ロール組替の扉が動く間は振り分けられ、ほかの設備と重ならないこと', function () {
            withApp(function (c) {
                const m = c.app.models;
                const e = c.app.simEngine;
                assert(m.pendants.arms.length === 2 && c.Z.EQUIPMENT_MAP.zrm_pendant, '操作盤がありません');
                const panels = m.pendants.arms.map(function (a) { return a.c; });
                const check = function (say) { const h = hitOf(c, boxesOf(c, panels), ['zrm_pendant']); assert(!h, say + ' で操作盤が重なっています：' + h); };
                e.reset();
                assert(m.pendants.getSwing() === 0, 'ふだんの位置にありません');
                check('運転中');
                const door = m.mill.setDoorOpenRatio;
                let ratio = 0;
                let opened = 0;
                m.mill.setDoorOpenRatio = function (v) { ratio = v; return door.apply(m.mill, arguments); };
                try {
                    e.startRollChange();
                    for (let p = 0; p <= 1; p += 0.005) {
                        e.state.rollChangeElapsed = e.state.rollChangeDuration * Math.min(p, 0.999);
                        e.update(0);
                        if (ratio > 0.02) { opened += 1; assert(m.pendants.getSwing() > 0.97, '扉が動いている間に操作盤が戻っています：' + p.toFixed(3)); }
                        if (Math.round(p * 200) % 20 === 0) check('ロール組替 ' + p.toFixed(2));
                    }
                } finally { m.mill.setDoorOpenRatio = door; }
                assert(opened > 50, '組替の動きを確認できません');
                e.reset();
                assert(e.setManualOverride('zrmPendantSwing', 1) === true && m.pendants.getSwing() === 1, '手動で振り分けられません');
            });
        });

        runCase('N-296', '正常系(V37 PORの自立操作盤)', 'PORの近くの床に立ち、装入中もほかの設備やコイルと重ならず、画面が装入の段階・外径・幅に合わせて変わること', function () {
            withApp(function (c) {
                const P = c.app.models.porPanel;
                const L = c.Z.ZRM_LAYOUT;
                const e = c.app.simEngine;
                const set = c.Z.findReelPhotoCells('zrm_por_photo')[0];
                const b = boxesOf(c, [P.root])[0];
                assert(Math.abs(b.min.y) < 0.02 && b.max.y > 1.3 && b.max.y < 1.8, '床に立っていません：' + b.min.y + '〜' + b.max.y);
                assert(Math.hypot(L.POR_PANEL[0] - L.POR_X, L.POR_PANEL[1]) < 6 && c.Z.EQUIPMENT_MAP.zrm_por_panel, 'PORの近くにありません');
                assert(b.min.x > L.POR_X + L.COIL_R + 0.3, 'コイルの通り道に入っています');
                e.reset();
                e.setPlaying(true);
                const seen = [];
                for (let i = 0; i < 540; i++) {
                    e.update(0.05);
                    set.api.refresh();
                    P.update(e.state, set.api.getState());
                    const s = Number(P.getKey().split('|')[0]);
                    if (seen[seen.length - 1] !== s) seen.push(s);
                    if (i % 60 === 0) { const h = hitOf(c, [b], ['zrm_por_panel']); assert(!h, '重なっています：' + h); }
                }
                assert(seen.join() === '0,1,2,3,4,5', '段階の順番が違います：' + seen.join());
                assert(/1,760 mm/.test(P.getKey()), '外径が画面に出ません：' + P.getKey());
            });
        });

        runCase('E-201', '想定外(V37 操作盤の画面)', '壊れた運転の状態や測定値を渡しても止まらず、同じ内容では描き直さないこと', function () {
            withApp(function (c) {
                const P = c.app.models.porPanel;
                [undefined, null, {}, { steps: null }, { steps: [], stepIndex: 5 }, { steps: [{ type: 'loading', durationSec: 0 }], stepIndex: 0, stepElapsed: NaN, mode: 'rolling' }].forEach(function (s) { assert(c.Z.zrmLoadStage(s) === 0, '段階が0になりません'); P.update(s, { diameter: NaN, measured: '<b>' }); });
                assert(P.getKey().indexOf('―|―') > 0, '壊れた値が画面に出ました：' + P.getKey());
                const n = P.getDrawCount();
                for (let i = 0; i < 50; i++) P.update(null, null);
                assert(P.getDrawCount() === n, '同じ内容を描き直しています');
                [NaN, undefined, 'x', -3, 9].forEach(function (v) { c.app.models.pendants.setSwing(v); const s = c.app.models.pendants.getSwing(); assert(s >= 0 && s <= 1, String(v) + ' で範囲を外れました：' + s); });
            });
        });

        runCase('E-196', '想定外(V37 不正な台車の位置)', '台車へ数でない値や範囲外を渡しても、コイルの位置が数のままで、高さが飛ばないこと', function () {
            withApp(function (c) {
                const m = c.app.pltcmModel;
                [NaN, undefined, null, 'x', Infinity, -5, 9, {}].forEach(function (v) {
                    [0, 1].forEach(function (i) { const p = m.setCarPose(i, 0.4, 1, v); assert(isFinite(p.y) && isFinite(p.z) && p.y > 0 && p.y < 4, String(v) + ' で壊れました：' + p.y); });
                });
                [0, 1].forEach(function (i) {
                    let last = null;
                    for (let z = 0; z <= 1.0001; z += 0.002) { const y = m.setCarPose(i, z, 1).y; if (last !== null) assert(Math.abs(y - last) < 0.03, '手動の前後進で高さが飛びました：' + z.toFixed(3)); last = y; }
                });
            });
        });

        runCase('E-197', '想定外(V37 コイルが消えた時)', '測っている途中でコイルが消えたり、半径が壊れたりしても、誤った外径を出さないこと', function () {
            withApp(function (c) {
                const set = c.Z.findReelPhotoCells('zrm_por_photo')[0];
                const g = set.coil.group.position;
                const s0 = set.api.getState();
                const put = function (y, r) { g.set(-1e9, y, s0.zHeight); g.x = c.Z.ZRM_LAYOUT.POR_X; set.coil.setRadius(r); set.api.refresh(); };
                const low = c.Z.ZRM_LAYOUT.REEL_Y - 0.20;
                put(low, 0);
                put(low, 0.88);
                assert(!set.api.getState().height && set.api.getState().diameter === null, '前の測定が残っています');
                put(low, 0);
                put(low + 0.3, 0.88);
                assert(set.api.getState().height && set.api.getState().diameter === null, '急に現れたコイルで、外径が出ました');
                put(low + 0.3, 0);
                put(low + 0.3, 0.88);
                g.z = 0;
                set.api.refresh();
                g.z = s0.zHeight;
                set.api.refresh();
                assert(set.api.getState().height && set.api.getState().diameter === null, '前後に動いて光をさえぎっただけで、外径が出ました');
                set.coil.setRadius(0);
                set.api.refresh();
            });
        });

        runCase('E-198', '想定外(V37 知らない機器ID)', '知らない機器IDでは空の一覧を返すこと', function () {
            withApp(function (c) { [undefined, null, '', 'x', {}, 5].forEach(function (v) { assert(c.Z.findReelPhotoCells(v).length === 0, String(v)); }); });
        });

        runCase('E-199', '想定外(V37 速い再生)', '1コマの時間が長くても（8倍速・0.4秒ごと）、外径が合い、装入の終わりでコイルがドラムの高さにあること', function () {
            withApp(function (c) {
                TARGETS.forEach(function (t) {
                    const rows = record(c, t, 0.05, 8).rows;
                    const dia = rows.filter(function (q) { return q.dia; })[0];
                    assert(dia && Math.abs(dia.dia - 2 * dia.r) < 0.01, t.line + ' の外径が合いません：' + (dia && dia.dia));
                    assert(Math.abs(rows[rows.length - 1].y - reelY(c, t)) < 0.01, t.line + ' の高さが合いません');
                });
            });
        });

        runCase('E-200', '想定外(V37 装入の途中のやり直し)', '測定の途中で「最初から」や工程の移動をしても、同じ流れで装入し直せること', function () {
            withApp(function (c) {
                TARGETS.forEach(function (t) {
                    const e = c.app[t.engine];
                    c.app.switchLine(t.line);
                    e.reset();
                    e.setPlaying(true);
                    for (let i = 0; i < 200; i++) e.update(0.05);
                    const rows = record(c, t, 0.05).rows;
                    assert(Math.abs(rows[rows.length - 1].y - reelY(c, t)) < 0.003 && Math.abs(rows[rows.length - 1].z) < 0.05, t.line + ' でやり直せません');
                });
            });
        });
    };
})(window);
