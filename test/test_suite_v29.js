/**
 * V29 追加テスト：PLTCM・CGLの入側の通板テーブルと、溶接ループの押上げロール、熱延の抽出の視点
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV29Tests = function (runCase, assert, getApp) {
        const LINES = ['pltcm', 'cgl'];
        const each = function (fn) {
            const a = getApp();
            const Z = a.win.ZRM;
            try {
                LINES.forEach(function (line) {
                    a.app.switchLine(line);
                    const e = a.app[line + 'Engine'];
                    e.reset();
                    e.setPlaying(false);
                    const c = { win: a.win, Z: Z, T: a.win.THREE, line: line, e: e, m: a.app[line + 'Model'], L: line === 'cgl' ? Z.CGL_LAYOUT : Z.PLTCM_LAYOUT };
                    c.at = function (type, sec) {
                        const s = e.state;
                        const i = s.steps.findIndex(function (q) { return q.type === type; });
                        assert(i >= 0, type + ' という工程がありません');
                        if (s.stepIndex !== i) e.jumpToStep(i);
                        s.stepElapsed = sec;
                        s.isPlaying = false;
                        e.clearManualOverrides();
                        e.update(0);
                    };
                    c.dur = function (type) { return e.state.steps.filter(function (q) { return q.type === type; })[0].durationSec; };
                    try { fn(c); } finally { e.clearManualOverrides(); e.reset(); }
                });
            } finally { a.app.switchLine('zrm'); a.app.simEngine.setPlaying(false); }
        };
        /** 帯鋼 name の、いちばん高い所 { x, y } */
        const crest = function (c, name) {
            let best = null;
            c.m.root.updateMatrixWorld(true);
            c.m.root.traverse(function (o) {
                if (!o.isMesh || o.name !== name || !o.visible) return;
                const p = o.geometry.attributes.position;
                const v = new c.T.Vector3();
                for (let i = 0; i < p.count; i++) {
                    v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
                    if (!best || v.y > best.y) best = { x: v.x, y: v.y };
                }
            });
            return best;
        };

        runCase('N-252', '正常系(V29 機器の登録)', 'PLTCM・CGLの通板テーブルとループ押上げロールが、一覧・3D・英語名・やさしい説明・安全・手動操作にそろっていること', function () {
            each(function (c) {
                const map = c.line === 'cgl' ? c.Z.CGL_EQUIPMENT_MAP : c.Z.PLTCM_EQUIPMENT_MAP;
                const seen = new Set(getApp().app.interactionMgr.getIndexedEquipmentIds());
                assert(c.Z.V29_EQUIPMENT_IDS[c.line].length === 2, '加えた数が違います');
                c.Z.V29_EQUIPMENT_IDS[c.line].forEach(function (id) {
                    const q = map[id];
                    assert(q && seen.has(id), id + ' が、一覧か3Dにありません');
                    assert(/^[\x20-\x7e]{6,}$/.test(q.enName) && q.description.length > 40, id + ' の英語名か説明が足りません');
                    assert(String(c.Z.easyText.equipment(id) || '').length > 8 && c.Z.safety.hazardsFor(q).length > 0, id + ' に、やさしい説明か安全の注意がありません');
                });
                [['weldLoopIn', 0], ['weldLoopOut', 1]].forEach(function (q) {
                    c.at(c.line === 'cgl' ? 'steady' : 'steady_and_prep2', 1);
                    c.e.setManualOverride(q[0], 1);
                    c.e.update(0);
                    const s = c.m.entryTables.getState();
                    assert(Math.abs(s[q[1]].lift - c.L.LOOP_ASSIST) < 1e-6 && s[1 - q[1]].lift === 0, c.line + ' ' + q[0] + ' で、押上げロールが手動で動きません：' + JSON.stringify(s));
                });
            });
        });

        runCase('N-253', '正常系(V29 通板テーブル)', 'リールの出口から#1ブライドルまで、板の下に、センサーの光の通り道と溶接する所を除いて支えの無い区間が残っていないこと（実際の形を測る）', function () {
            each(function (c) {
                const T = c.T;
                const E = c.L.ENTRY_LINE;
                const WY = c.L.WELD_Y;
                const X0 = -44;
                const DX = 0.05;
                const N = 480;
                const bins = [];
                for (let i = 0; i < N; i++) bins.push([]);
                c.m.root.updateMatrixWorld(true);
                const v = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
                const bb = new T.Box3();
                c.m.root.traverseVisible(function (o) {
                    if (!o.isMesh || /strip/.test(o.name) || !o.geometry.attributes.position || (o.material && o.material.transparent)) return;
                    bb.setFromObject(o);
                    if (bb.max.x < X0 || bb.min.x > -20 || bb.min.z > 0 || bb.max.z < -0.5) return;
                    const p = o.geometry.attributes.position;
                    const ix = o.geometry.index;
                    const n = ix ? ix.count : p.count;
                    for (let i = 0; i < n; i += 3) {
                        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld);
                        [0.013, -0.413].forEach(function (z) {
                            const pt = [];
                            for (let k = 0; k < 3; k++) {
                                const a = v[k];
                                const b = v[(k + 1) % 3];
                                if ((a.z - z) * (b.z - z) < 0) { const t = (z - a.z) / (b.z - a.z); pt.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]); }
                            }
                            if (pt.length < 2) return;
                            pt.sort(function (a, b) { return a[0] - b[0]; });
                            const w = pt[1][0] - pt[0][0];
                            for (let q = Math.max(0, Math.ceil((pt[0][0] - X0) / DX)); q < N && X0 + q * DX <= pt[1][0]; q++) bins[q].push(pt[0][1] + (w > 1e-9 ? (pt[1][1] - pt[0][1]) * (X0 + q * DX - pt[0][0]) / w : 0));
                        });
                    }
                });
                const bridle = c.line === 'cgl' ? c.L.BRIDLES.b1 : c.L.BRIDLES[0];
                [['上段', c.L.POR1.x + 1.72, E.TOP_ROLL_X, E.PASS1], ['下段', c.L.POR2.x + 1.72, c.L.LOOP_IN[0], WY], ['溶接機の前後', c.L.LOOP_IN[0], bridle - 0.34, WY]].forEach(function (q) {
                    let from = null;
                    for (let i = 0; i < N; i++) {
                        const x = X0 + i * DX;
                        if (x < q[1] || x > q[2]) continue;
                        const held = bins[i].some(function (y) { return q[3] - y >= -0.02 && q[3] - y < 0.12; }) || Math.abs(x - c.L.WELDER_X) < 0.30;
                        if (held) { from = null; continue; }
                        if (from === null) from = x;
                        assert(x - from < 0.20, c.line + ' ' + q[0] + ' の X=' + from.toFixed(2) + ' から先で、板が宙に浮いています');
                    }
                });
            });
        });

        runCase('N-254', '正常系(V29 センサーの光の通り道)', '通板テーブルが、PHOTO CELL と WPD の光をさえぎらないこと', function () {
            each(function (c) {
                const cells = c.m.photoCells.getState().filter(function (p) { return p.lane !== 1 || p.y > c.L.ENTRY_LINE.PASS1 - 0.01; }).map(function (p) { return [p.x, p.y]; });
                if (c.L.WELD_WPD_X) cells.push([c.L.WELD_WPD_X, c.L.WELD_Y]);
                assert(cells.length >= 8 && c.m.entryTables.spans.length >= 15, '調べる数が足りません');
                cells.forEach(function (p) {
                    c.m.entryTables.spans.forEach(function (s) {
                        assert(Math.abs(s.y - p[1]) > 0.2 || p[0] < s.x0 - 0.04 || p[0] > s.x1 + 0.04, c.line + ' X=' + p[0].toFixed(2) + ' の光を、テーブルがさえぎっています');
                    });
                });
            });
        });

        runCase('N-255', '正常系(V29 ループの押上げロール)', '溶接の間、押上げロールは少しだけ上がって板の向きを決め、その先は板だけがふくらみ、通板中と運転中は下がっていること', function () {
            each(function (c) {
                const pre = c.line + '_strip_';
                const types = c.line === 'cgl' ? ['thread_first', 'weld'] : ['por_peeler_thread', 'weld_with_looper'];
                types.forEach(function (type) {
                    let up = 0;
                    const free = [0, 0];
                    let last = null;
                    for (let sec = 0; sec < c.dur(type); sec += 0.25) {
                        c.at(type, sec);
                        const s = c.m.entryTables.getState();
                        [[pre + 'loopIn', 0], [pre + 'loopOut', 1]].forEach(function (q) {
                            const r = s[q[1]];
                            if (r.lift < 0.05) return;
                            const top = crest(c, q[0]);
                            assert(top && Math.abs(top.x - r.x) < 0.08, type + ' ' + sec + '秒：ロールが、ループの頂点の真下にありません');
                            const gap = top.y - r.top;
                            assert(gap > 0, type + ' ' + sec + '秒：ロールが板を突き抜けています ' + gap.toFixed(3));
                            if (r.lift < c.L.LOOP_ASSIST - 1e-6) assert(gap < 0.04, type + ' ' + sec + '秒：板とロールの間が ' + gap.toFixed(3) + ' m です');
                            assert(r.lift <= c.L.LOOP_RISE * 0.25, type + ' ' + sec + '秒：ロールが上がりすぎです ' + r.lift);
                            free[q[1]] = Math.max(free[q[1]], top.y - c.L.WELD_Y);
                        });
                        if (s[0].lift > c.L.LOOP_ASSIST * 0.99 && s[1].lift > c.L.LOOP_ASSIST * 0.99) up += 1;
                        if (last !== null) assert(Math.abs(s[0].lift - last) < c.L.LOOP_ASSIST, type + ' ' + sec + '秒：ロールの高さが急に変わりました');
                        last = s[0].lift;
                    }
                    assert(free.every(function (v) { return v > c.L.LOOP_RISE * 0.9 && v < c.L.LOOP_RISE + 0.03; }), type + ' で、ループの高さが違います：' + free);
                    assert(up >= 20, type + ' で、上がり切っている時間が足りません：' + up);
                    assert(last < 0.05, type + ' の終わりに、ロールが下がっていません');
                });
                c.at(c.line === 'cgl' ? 'steady' : 'steady_and_prep2', 5);
                assert(c.m.entryTables.getState().every(function (s) { return s.lift === 0 && Math.abs(s.top - (c.L.WELD_Y - 0.007)) < 1e-6; }), '運転中に、ロールが板の下面の高さにありません');
            });
        });

        runCase('E-168', '異常系(V29 押上げロールの値)', '数でない値・範囲外の高さを渡しても、例外を出さず、上げられる範囲に収まること', function () {
            each(function (c) {
                [NaN, Infinity, -Infinity, -9, 99, 'x', null, undefined, {}, []].forEach(function (v) {
                    [v, 0, 1].forEach(function (i) { c.m.entryTables.setLift(i, v); });
                    c.m.setWeldLoops(v, v);
                    c.m.entryTables.getState().forEach(function (s) { assert(isFinite(s.top) && s.lift >= 0 && s.lift <= c.L.LOOP_ASSIST, String(v) + ' で、高さが範囲を外れました：' + s.lift); });
                });
                ['weldLoopIn', 'weldLoopOut'].forEach(function (k) {
                    c.e.setManualOverride(k, 'x');
                    assert(c.e.state.manualOverrides[k] === undefined, k + ' が、数でない値を受け付けました');
                    c.e.setManualOverride(k, 50);
                    assert(c.e.state.manualOverrides[k] === 1, k + ' が、範囲に収まっていません');
                });
            });
        });

        runCase('N-256', '正常系(V29 抽出の視点)', '熱延の抽出・脱スケールで、視点が炉の中のスラブから粗圧延機の手前まで板を追い続け、関係の無い機器へ飛ばないこと', function () {
            const a = getApp();
            const app = a.app;
            const Z = a.win.ZRM;
            const F = Z.HSM_LAYOUT.FURNACE;
            const box = a.win.document.getElementById('toggle-follow');
            app.switchLine('hsm');
            const e = app.hsmEngine;
            try {
                e.reset();
                const list = Z.focusShots.step('hsm', 'extract', 0);
                list.forEach(function (s) { assert(s.stock && s.name && s.say && s.say.length > 8, '板を追わない、または説明の無い場面があります：' + s.id); });
                e.jumpToStep(e.state.steps.findIndex(function (s) { return s.type === 'extract'; }));
                if (!box.checked) box.click();
                e.setPlaying(true);
                const target = app.sceneMgr.controls.target;
                const cam = app.sceneMgr.camera.position;
                let n = 0;
                let first = null;
                let last = null;
                let was = null;
                for (let i = 0; i < 2000 && e.state.steps[e.state.stepIndex].type === 'extract'; i++) {
                    e.update(0.05);
                    app.uiCtrl.updateFollow(0.05);
                    app.sceneMgr.update(0.05);
                    if (i % 4 === 0) app.uiCtrl.updateUI();
                    if (e.state.steps[e.state.stepIndex].type !== 'extract') break;
                    const p = app.hsmModel.getStock();
                    assert(p && p.every(isFinite), '板の位置が分かりません');
                    if (was) assert(Math.hypot(p[0] - was[0], p[2] - was[2]) < 0.6, '板の位置が飛びました：' + was + ' → ' + p);
                    was = p;
                    if (!first) first = p;
                    last = p;
                    const f = app.uiCtrl.focus.getState();
                    if (e.state.stepElapsed < 4 || !f.settled) continue;
                    n += 1;
                    assert(Math.hypot(target.x - p[0], target.z - p[2]) < 2.6, '視点が板から離れました：' + target.toArray().map(function (v) { return v.toFixed(1); }) + ' / ' + p);
                    assert(cam.distanceTo(target) < 14, '板から遠すぎます：' + cam.distanceTo(target).toFixed(1));
                }
                assert(n > 60, '板を追った時間が足りません：' + n);
                assert(first[2] < F.z1 && Math.abs(last[2]) < 0.01 && last[0] > Z.HSM_LAYOUT.HSB_X, '炉の中から、デスケーラーの先まで追っていません：' + first + ' → ' + last);
                e.jumpToStep(e.state.steps.findIndex(function (s) { return s.type === 'coil'; }));
                e.update(0);
                assert(app.hsmModel.getStock() === null, '仕上圧延の間も、粗バーの位置が残っています');
                [[NaN, 0, 0], ['x', 0, 0], [undefined, 0, 0], [0, Infinity, 0]].forEach(function (v) { app.hsmModel.setStock(v[0], v[1], v[2]); assert(app.hsmModel.getStock() === null, '壊れた位置を受け付けました：' + v); });
            } finally {
                if (box.checked) box.click();
                app.uiCtrl.focus.stop();
                e.reset();
                e.setPlaying(false);
                app.switchLine('zrm');
                app.simEngine.setPlaying(false);
                app.uiCtrl.goView('overview');
                app.sceneMgr.update(5);
            }
        });
    };
})(window);
