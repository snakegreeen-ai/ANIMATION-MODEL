/**
 * V27 追加テスト：リールまわりの装置
 *   ZRMの通板テーブルと下側スナバーロール、CGLの通板テーブル・スナバーロール3個・マグネットガイド、PLTCMのスリーブ挿入装置
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV27Tests = function (runCase, assert, getApp) {
        const BAD = [NaN, Infinity, -Infinity, -9, 99, 'x', null, undefined, {}, []];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };

        function runCaseOn(id, cat, title, line, fn) {
            runCase(id, cat, title, function () {
                const a = getApp();
                a.app.switchLine(line);
                const e = engineOf(a.app, line);
                e.reset();
                e.setPlaying(false);
                const c = { win: a.win, Z: a.win.ZRM, T: a.win.THREE, app: a.app, e: e, m: a.app[line + 'Model'], er: a.app.models.entryAndReels, im: a.app.interactionMgr };
                /** 工程 type の、進み t（0〜1）・cyc 周目の姿勢にする */
                c.at = function (type, t, cyc) {
                    const s = e.state;
                    const i = s.steps.findIndex(function (q) { return q.type === type; });
                    assert(i >= 0, type + ' という工程がありません');
                    e.jumpToStep(i);
                    if (cyc !== undefined) s.cycleCount = cyc;
                    s.stepElapsed = t * s.steps[i].durationSec;
                    s.isPlaying = false;
                    e.clearManualOverrides();
                    e.update(0);
                };
                c.sec = function (type) { return e.state.steps.filter(function (q) { return q.type === type; })[0].durationSec; };
                try { fn(c); } finally {
                    e.clearManualOverrides();
                    e.reset();
                    a.app.switchLine('zrm');
                    a.app.simEngine.setPlaying(false);
                }
            });
        }
        const finite = function (o) { return Object.keys(o).every(function (k) { return typeof o[k] !== 'number' || isFinite(o[k]); }); };

        // ============================================================
        // 正常系
        // ============================================================
        runCase('N-235', '正常系(V27 機器の登録)', '加えた13の機器が、一覧・3D・英語名・やさしい説明・安全・手動操作にそろっていること', function () {
            const a = getApp();
            const Z = a.win.ZRM;
            const MAPS = { zrm: Z.EQUIPMENT_MAP, pltcm: Z.PLTCM_EQUIPMENT_MAP, cgl: Z.CGL_EQUIPMENT_MAP };
            assert(Z.V27_EQUIPMENT_IDS.zrm.length === 4 && Z.V27_EQUIPMENT_IDS.pltcm.length === 5 && Z.V27_EQUIPMENT_IDS.cgl.length === 4, '加えた数が違います');
            try {
                Object.keys(MAPS).forEach(function (line) {
                    a.app.switchLine(line);
                    const seen = new Set(a.app.interactionMgr.getIndexedEquipmentIds());
                    const e = engineOf(a.app, line);
                    e.setPlaying(false);
                    Z.V27_EQUIPMENT_IDS[line].forEach(function (id) {
                        const q = MAPS[line][id];
                        assert(q && seen.has(id), id + ' が、一覧か3Dにありません');
                        assert(/^[\x20-\x7e]{6,}$/.test(q.enName) && q.description.length > 40, id + ' の英語名か説明が足りません');
                        assert(String(Z.easyText.equipment(id) || "").length > 8, id + ' に、やさしい説明がありません');
                        assert(Z.safety.hazardsFor(q).length > 0, id + ' に、安全の注意がありません');
                        (q.actions || []).forEach(function (act) {
                            act.presets.forEach(function (p) {
                                e.setManualOverride(act.key, p.value);
                                assert(e.state.manualOverrides[act.key] === p.value, act.key + ' を手動で動かせません');
                            });
                        });
                        e.clearManualOverrides();
                    });
                });
            } finally { a.app.switchLine('zrm'); a.app.simEngine.setPlaying(false); }
        });

        runCaseOn('N-236', '正常系(V27 ZRMの通板テーブル・スナバー)', '通板の時だけテーブルが板の線に沿って伸び、スナバーロールがコイルを下側から、すき間なく押さえること', 'zrm', function (c) {
            const R = c.er.rtrGuide;
            const L = c.er.ltrGuide;
            c.at('threading', 0.62);
            assert(R.table.state.engage > 0.95 && L.table.state.engage === 0, '通板の時に、右のテーブルだけが出ていません：' + R.table.state.engage);
            const tip = R.table.tip();
            assert(tip[0] > 5.2 && tip[1] < 1.35, 'テーブルの先端が、リールの下側へ向いていません：' + tip);
            c.at('rolling', 0.5);
            assert(R.table.state.engage === 0 && L.table.state.engage === 0 && R.snubber.state.engage === 0 && L.snubber.state.engage === 0, '圧延中に退避していません');
            c.at('tail_transfer', 0.6);
            assert(L.table.state.engage > 0.95 && R.table.state.engage === 0, '左へ巻き付ける時に、左のテーブルが出ていません');
            c.at('dividing', 0.98);
            [['左', L, c.er.ltrReel], ['右', R, c.er.rtrReel]].forEach(function (k) {
                const s = k[1].snubber;
                assert(s.state.engage > 0.95 && Math.abs(s.state.gap) < 0.02, k[0] + ' のロールがコイルに当たっていません：' + s.state.gap);
                assert(s.center()[1] < 0.75, k[0] + ' のロールが、下側にありません：' + s.center());
            });
        });

        runCaseOn('N-237', '正常系(V27 CGL入側のマグネットガイド)', '口出しの時だけ板のすぐ上へ下り、板が磁石の面を突き抜けず、上段と下段が交互に働くこと', 'cgl', function (c) {
            const M = c.m.porMagnets;
            const D = c.sec('thread_first');
            for (let s = 3.4; s <= 7.6; s += 0.35) {
                c.at('thread_first', s / D, 0);
                assert(M[0].arm.state.on && !M[1].arm.state.on, s.toFixed(1) + ' 秒に、上段だけが効いていません');
                const f = M[0].arm.face();                       // [ピンチロール側, コイル側]
                const strip = c.app.sceneMgr.scene.getObjectByName('cgl_strip_lane1Reel');
                if (!strip.visible) continue;
                const p = strip.geometry.attributes.position;
                for (let i = 0; i < p.count; i++) {
                    const x = p.getX(i);
                    if (x < f[1][0] || x > f[0][0]) continue;
                    const y = f[1][1] + (f[0][1] - f[1][1]) * (x - f[1][0]) / (f[0][0] - f[1][0]);
                    assert(p.getY(i) < y + 0.002, s.toFixed(1) + ' 秒に、板が磁石の面を ' + (p.getY(i) - y).toFixed(3) + ' m 突き抜けています');
                    assert(p.getY(i) > y - 0.08, s.toFixed(1) + ' 秒に、板が磁石から離れてたるんでいます');
                }
            }
            c.at('steady', 0.5, 0);
            assert(M.every(function (m) { return m.arm.state.engage === 0 && !m.arm.state.on; }), '払出し中に退避していません');
            const used = [0, 1].map(function (cyc) {
                const hit = [false, false];
                for (let t = 0.5; t <= 1; t += 0.02) { c.at('weld', t, cyc); M.forEach(function (m, i) { hit[i] = hit[i] || m.arm.state.on; }); }
                return hit.join();
            });
            assert(used[0] !== used[1] && used.every(function (h) { return h === 'true,false' || h === 'false,true'; }), '次のコイルの口出しで、片方ずつ働きません：' + used);
        });

        runCaseOn('N-238', '正常系(V27 CGL出側)', '切替えの時に、空いたリールへテーブルとマグネットガイドが出て、巻き終わりのコイルを3個のスナバーロールが同時に押さえること', 'cgl', function (c) {
            [0, 1].forEach(function (cyc) {
                const seen = [false, false];
                let three = false;
                for (let t = 0.2; t <= 0.8; t += 0.02) {
                    c.at('exit_change', t, cyc);
                    c.m.reels.forEach(function (u, i) {
                        const g = u.guide;
                        const r = u.coil.getRadius();
                        assert(r < 0.42 || (g.table.state.engage === 0 && g.magnet.state.engage === 0), '太いコイルがあるのに、案内が出ています');
                        if (g.table.state.engage > 0.95 && g.magnet.state.on) {
                            seen[i] = true;
                            assert(Math.abs(g.table.state.angle - g.magnet.state.angle) < 0.01, '上下の案内の傾きがそろっていません');
                        }
                        if (g.snubbers.every(function (s) { return s.state.engage > 0.99; })) {
                            three = true;
                            assert(g.snubbers.length === 2 && g.snubbers.every(function (s) { return Math.abs(s.state.gap) < 0.01; }), '横と下のロールがコイルに当たっていません');
                        }
                    });
                }
                assert(seen[0] !== seen[1], cyc + ' 周目に、片方のリールだけへ案内が出ていません：' + seen);
                assert(three, cyc + ' 周目に、スナバーロールが押さえていません');
            });
            // 3個とも、コイルの別々の場所に触れている（上・横・下）
            for (let t = 0.2, done = false; t < 0.8 && !done; t += 0.01) {
                c.at('exit_change', t, 0);
                c.m.reels.forEach(function (u) {
                    if (done || !u.guide.snubbers.every(function (s) { return s.state.engage > 0.99; })) return;
                    done = true;
                    c.app.sceneMgr.scene.updateMatrixWorld(true);
                    const at = u.guide.snubRolls.map(function (m) {
                        const p = new c.T.Box3().setFromObject(m).getCenter(new c.T.Vector3());
                        return { d: Math.hypot(p.x - u.x, p.y - u.y) - 0.11 - u.coil.getRadius(), a: Math.atan2(p.y - u.y, p.x - u.x) * 180 / Math.PI };
                    });
                    assert(at.length === 3 && at.every(function (q) { return Math.abs(q.d) < 0.02; }), '3個のロールがコイルに触れていません：' + JSON.stringify(at));
                    assert(at[0].a > at[1].a + 20 && at[1].a > at[2].a + 20, 'ロールが上・横・下に分かれていません：' + JSON.stringify(at));
                });
            }
        });

        runCaseOn('N-239', '正常系(V27 スリーブの挿入)', '公転が終わってから扉が開いて台車が入り、押し込み・拡張・退出の後でラッパーが上がり、スリーブが軸に残ること', 'pltcm', function (c) {
            const u = c.m.sleeveUnit;
            [0, 1].forEach(function (cyc) {
                let inside = 0;
                let pushed = false;
                let last = null;
                for (let t = 0; t <= 1.0001; t += 0.01) {
                    c.at('inspect_wb_exit_crane', Math.min(t, 0.9999), cyc);
                    const s = u.state;
                    const k = c.m.getCarouselState();
                    const door = c.m.carouselDoors.state.sleeve;
                    if (s.inside) {
                        inside += 1;
                        assert(k.angle < 0.002 || k.angle > 0.998, '公転中に台車が中にいます');
                        assert(k.belt < 0.002 && k.tip < 0.002, 'ラッパーか先端支持が出ているのに、台車が中にいます');
                        assert(door > 0.99, '扉が開ききる前に、台車が通っています：' + door);
                    }
                    if (s.push > 0.99) pushed = true;
                    if (last) assert(Math.abs(s.car - last[0]) < 0.12 && Math.abs(door - last[1]) < 0.35, t.toFixed(2) + ' で、台車か扉が飛んでいます');
                    last = [s.car, door];
                }
                assert(inside > 5 && pushed, '台車が入っていないか、押し込んでいません');
                assert(!u.state.inside && u.state.loaded === false && c.m.getCarouselState().belt > 0.4, '終わりに、台車が空で外へ出て、ラッパーが上がっていません');
            });
        });

        runCaseOn('N-240', '正常系(V27 スリーブの補充)', 'ラックから1本を切り出し、腕で台車へ渡して待機位置へ進むまで、スリーブが途切れずに動くこと', 'pltcm', function (c) {
            const u = c.m.sleeveUnit;
            let last = null;
            let fed = 0;
            for (let t = 0.02; t <= 1; t += 0.004) {
                c.at('weld_with_looper', t, 1);
                const s = u.state;
                fed = Math.max(fed, s.feed);
                if (s.sleeve && last) {
                    const d = Math.hypot(s.sleeve[0] - last[0], s.sleeve[1] - last[1], s.sleeve[2] - last[2]);
                    assert(d < 0.20, t.toFixed(3) + ' で、スリーブが ' + d.toFixed(2) + ' m 飛びました');
                }
                if (s.sleeve) assert(s.sleeve[1] - c.Z.PLTCM_LAYOUT.SLEEVE.R > 0.05, 'スリーブが床に触れています');
                last = s.sleeve;
            }
            assert(fed > 0.9 && u.state.loaded && Math.abs(u.state.car - u.WAIT) < 0.01, '受け取った台車が、扉の外で待っていません');
        });

        runCaseOn('N-241', '正常系(V27 工程のつながり)', '3ラインとも、続けて2周動かしても、加えた装置の姿勢が有限で、台車が急に飛ばないこと', 'pltcm', function (c) {
            const u = c.m.sleeveUnit;
            c.e.setPlaying(true);
            let last = u.state.car;
            let on = 0;
            for (let i = 0; i < 5200; i++) {
                c.e.update(0.1);
                const s = u.state;
                assert(finite(s) && Math.abs(s.car - last) < 0.14, c.e.state.steps[c.e.state.stepIndex].type + ' で台車が飛びました：' + last + '→' + s.car);
                if (s.inside) on += 1;
                last = s.car;
            }
            assert(on > 20, '続けて動かした時に、台車が入っていません');
        });

        // ============================================================
        // 想定外
        // ============================================================
        [['E-160', 'zrm'], ['E-161', 'pltcm'], ['E-162', 'cgl']].forEach(function (k) {
            runCaseOn(k[0], '想定外(V27 手動の値・' + k[1].toUpperCase() + ')', '加えた手動キーへ、数でない値・範囲外・部品を渡しても、例外を出さず、範囲に収まること', k[1], function (c) {
                const map = k[1] === 'zrm' ? c.Z.EQUIPMENT_MAP : c.Z[k[1].toUpperCase() + '_EQUIPMENT_MAP'];
                const keys = [];
                c.Z.V27_EQUIPMENT_IDS[k[1]].forEach(function (id) { (map[id].actions || []).forEach(function (a) { keys.push(a.key); }); });
                assert(keys.length >= 4, '手動キーがありません');
                keys.forEach(function (key) {
                    BAD.forEach(function (v) {
                        c.e.setManualOverride(key, v);
                        const now = c.e.state.manualOverrides[key];
                        assert(now === undefined || (typeof now === 'number' && now >= 0 && now <= 1), key + ' に ' + String(v) + ' が入りました：' + now);
                        c.e.update(0);
                    });
                });
                const states = k[1] === 'zrm' ? [c.er.ltrGuide.table.state, c.er.rtrGuide.snubber.state] : (k[1] === 'pltcm' ? [c.m.sleeveUnit.state] : c.m.porMagnets.map(function (q) { return q.arm.state; }));
                assert(states.every(finite), '姿勢が数でなくなりました');
            });
        });

        runCaseOn('E-163', '想定外(V27 台車とカローゼルの取り合い)', '公転の途中・ラッパー上昇中・コイルがある時は台車が入れず、台車が中にいる間は公転もラッパーも動かないこと', 'pltcm', function (c) {
            const m = c.m;
            const u = m.sleeveUnit;
            const enter = function () { return m.setSleevePose({ car: 1, clamp: 1, push: 1, loaded: true }); };
            c.at('inspect_wb_exit_crane', 0.05, 0);
            enter();
            assert(!u.state.inside && u.state.push === 0, '公転の前後で、条件がそろわないのに入れます');
            c.at('steady_and_prep2', 0.5, 0);
            enter();
            assert(!u.state.inside, '巻取り中に入れます');
            c.at('inspect_wb_exit_crane', 0.45, 0);
            assert(u.state.inside, '準備の姿勢が違います');
            const angle = m.getCarouselState().angle;
            m.setCarouselPose(angle > 0.5 ? 0 : 1, 1, 1);
            const s = m.getCarouselState();
            assert((s.angle < 0.002 || s.angle > 0.998) && Math.abs(s.angle - angle) % 1 < 0.002, '台車が中にいるのに、公転の途中で止まりました：' + s.angle);
            assert(s.belt === 0 && s.tip === 0, '台車が中にいるのに、ラッパーか先端支持が出ました');
            m.setCarouselDoors(0, 0, 0);
            assert(m.carouselDoors.state.sleeve === 1, '台車が中にいるのに、扉が閉まりました');
        });

        runCaseOn('E-164', '想定外(V27 順番違いの操作)', '正面に着く前の押し込みと、受取り位置にいない時の受渡しは、動かないこと', 'pltcm', function (c) {
            const u = c.m.sleeveUnit;
            [0, 0.2, u.WAIT, 0.9].forEach(function (p) {
                u.setPose({ car: p, clamp: 0, push: 1, loaded: true });
                assert(u.state.push === 0, p + ' の位置で押し込めます');
            });
            [0.1, u.WAIT, 1].forEach(function (p) {
                u.setPose({ car: p, feed: 1, loaded: false });
                assert(u.state.feed === 0 && !u.state.loaded, p + ' の位置で受け渡せます');
            });
            u.setPose({ car: 0, feed: 1, loaded: false });
            assert(u.state.loaded, '受取り位置で受け取れません');
            BAD.forEach(function (v) { u.setPose({ car: v, clamp: v, push: v, feed: v, loaded: v }); assert(finite(u.state), String(v) + ' で姿勢が壊れました'); });
        });

        runCaseOn('E-165', '想定外(V27 ZRMのロールとコイルカー)', 'コイルカーがリールの下に来た時と、ベルトラッパーが抱え込む時は、手動で上げてもスナバーロールが上がらないこと', 'zrm', function (c) {
            c.at('dividing', 0.98);
            const g = c.er.rtrGuide.snubber.state;
            assert(g.engage > 0.95, '準備の姿勢が違います');
            let below = 0;
            ['unload_left', 'unload_small', 'unloading'].forEach(function (type) {
                if (!c.e.state.steps.some(function (s) { return s.type === type; })) return;
                for (let t = 0; t < 1; t += 0.02) {
                    c.at(type, t);
                    ['ltr', 'rtr'].forEach(function (k) {
                        c.e.setManualOverride(k + 'Snubber', 1);
                        const car = c.er[(k === 'ltr' ? 'left' : 'right') + 'CoilCar'];
                        if (car.atReel < 0.3) return;
                        below += 1;
                        assert(c.er[k + 'Guide'].snubber.state.engage === 0, type + ' ' + t.toFixed(2) + ' に、コイルカーの上でロールが上がりました');
                    });
                }
            });
            assert(below > 5, 'コイルカーが下に来る場面を調べていません');
        });

        runCaseOn('E-166', '想定外(V27 太いコイル)', 'CGLのリールに太いコイルがある時は、手動で出しても、テーブルとマグネットガイドが退避のままであること', 'cgl', function (c) {
            c.at('steady', 0.5, 0);
            const u = c.m.reels.filter(function (q) { return q.coil.getRadius() > 0.42; })[0] || c.m.reels[0];
            u.coil.setRadius(0.80);
            BAD.concat([1]).forEach(function (v) { u.setGuide(v, v); assert(u.guide.table.state.engage === 0 && u.guide.magnet.state.engage === 0, String(v) + ' で案内が出ました'); });
            u.coil.setRadius(0);
            u.setGuide(1, 1);
            assert(u.guide.table.state.engage === 1 && u.guide.magnet.state.on, '空のリールで出せません');
        });

        runCase('E-167', '想定外(V27 部品の計算)', '通板装置の計算と、板を平らにする指定へ、数でない値を渡しても、例外を出さず有限の値を返すこと', function () {
            const Z = getApp().win.ZRM;
            [[1, 1, 0.2, 0.3], [0, 0, 0.2, 0.3], [0.1, 0, 5, 5]].forEach(function (q) {
                [true, false].forEach(function (under) { assert(isFinite(Z.reelStripAngle(q[0], q[1], q[2], q[3], under)), q + ' で角度が数になりません'); });
            });
            const mats = Z.createMaterials();
            {
                const s = Z.createSnubArm(mats, { pivot: [1.6, 1], reel: [0, 1], len: 0.7, r: 0.11, rest: -1, driveZ: -1 });
                const g = Z.createMagnetArm(mats, { pivot: [0, 0], side: 1, s0: 0.1, len: 0.9, off: -0.3, armZ: 0.7, rest: 0.4, work: 0 });
                BAD.forEach(function (v) { s.set(v, v); g.set(v, v, v); assert(finite(s.state) && finite(g.state) && s.center().every(isFinite) && g.face().every(function (p) { return p.every(isFinite); }), String(v) + ' で姿勢が壊れました'); });
            }
            const list = [[0, 0], [1, 0], [2, 0]];
            const top = function (f) { return Math.max.apply(null, Z.shapeStripHead(list, { hump: 0.045, humpLen: 0.8, flat: f }).map(function (p) { return p[1]; })); };
            const free = top(null);
            assert(free > 0.03 && top([1.1, 2.1, 1]) < 0.002, '磁石の範囲で、板が平らになりません');
            BAD.concat([[1], [1, NaN, 1], ['a', 'b', 'c'], [1, 2, 3, 4]]).forEach(function (v) { assert(Math.abs(top(v) - free) < 1e-9, '使えない指定で、板の形が変わりました'); });
        });
    };
})(window);
