/**
 * V22 追加テスト：動作箇所を追う視点、裏方の設備の授業、入側の前詰めと PHOTO CELL、昇降式ベルトラッパー
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV22Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const BOTH = ['pltcm', 'cgl'];
        const DT = 1 / 30;
        const BAD = [NaN, Infinity, -9, 1e9, 'x', null, undefined, {}, []];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        const listOf = function (Z, line) { return Z[line === 'zrm' ? 'EQUIPMENT_LIST' : line.toUpperCase() + '_EQUIPMENT_LIST']; };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = engineOf(c.app, line);
            e.reset();
            e.setPlaying(false);
            return { win: c.win, doc: c.win.document, Z: c.win.ZRM, T: c.win.THREE, app: c.app, e: e, ui: c.app.uiCtrl, F: c.app.uiCtrl.focus, tour: c.app.uiCtrl.learn.tour, sm: c.app.sceneMgr, im: c.app.interactionMgr, line: line, m: line === 'zrm' ? c.app.models : c.app[line + 'Model'] };
        }
        const box = function (c) { return c.doc.getElementById('toggle-follow'); };
        function setStepFollow(c, flag) { if (box(c).checked !== flag) box(c).click(); }
        function runCaseOn(id, cat, title, line, fn) {
            runCase(id, cat, title, function () {
                const c = open(line);
                try { fn(c); } finally {
                    c.tour.setAuto(false);
                    c.tour.stop();
                    setStepFollow(c, false);
                    c.F.stop();
                    LINES.forEach(function (l) { const e = engineOf(c.app, l); if (e) { e.reset(); e.setPlaying(false); } });
                    c.app.switchLine('zrm');
                    c.ui.goView('overview');
                    c.sm.update(5);
                }
            });
        }
        /** アプリの1コマ分（描画だけを除く） */
        let frames = 0;
        function tick(c, sec) {
            for (let t = 0; t < sec - 1e-9; t += DT) {
                c.e.update(DT);
                c.ui.updateFollow(DT);
                c.sm.update(DT);
                if (frames++ % 3 === 0) c.ui.updateUI();
            }
        }
        function pose(c, type, sec, cyc) {
            const s = c.e.state;
            s.cycleCount = cyc || 0;
            s.stepIndex = s.steps.findIndex(function (q) { return q.type === type; });
            assert(s.stepIndex >= 0, '工程がありません: ' + type);
            s.stepElapsed = Math.min(sec, s.steps[s.stepIndex].durationSec - 1e-4);
            c.e.clearManualOverrides();
        }
        const finite = function (v) { return isFinite(v.x + v.y + v.z); };
        const radius = function (c, i) { return c.m[i ? 'por2Ctrl' : 'por1Ctrl'].coil.getRadius(); };

        // ============================================================
        // 正常系：動作箇所を追う視点
        // ============================================================
        runCaseOn('N-181', '正常系(V22 追う視点)', 'カット割りが、5ラインの全工程とロール組替にあり、実在する機器だけを、順番どおりに指すこと', 'zrm', function (c) {
            const bad = [];
            LINES.forEach(function (line) {
                c.app.switchLine(line);
                const e = engineOf(c.app, line);
                const ids = new Set(listOf(c.Z, line).map(function (q) { return q.id; }));
                const types = new Set(e.state.steps.map(function (s) { return s.type; }));
                e.startRollChange && e.startRollChange();
                if (line === 'zrm') types.add('roll_change'); else e.state.steps.forEach(function (s) { types.add(s.type); });
                e.reset();
                types.forEach(function (t) {
                    [0, 1, 2, 3].forEach(function (cyc) {
                        const s = c.Z.focusShots.step(line, t, cyc);
                        const at = line + ' ' + t + ' ' + cyc;
                        if (!s.length) { bad.push(at + ' が無い'); return; }
                        if (s[0].at !== 0) bad.push(at + ' が0から始まらない');
                        s.forEach(function (q, i) {
                            if (i && !(q.at > s[i - 1].at && q.at < 1)) bad.push(at + ' の順番');
                            if (q.id !== 'weld' && !ids.has(q.id)) bad.push(at + ' の機器 ' + q.id);
                            if (q.id === 'weld' && BOTH.indexOf(line) < 0) bad.push(at + ' に溶接点は無い');
                        });
                    });
                });
            });
            assert(!bad.length, bad.slice(0, 8).join(' / '));
            // 交互に使うリールは、周ごとに見る側が替わる
            const por = function (n) { return c.Z.focusShots.step('pltcm', 'por_peeler_thread', n).concat(c.Z.focusShots.step('pltcm', 'steady_and_prep2', n), c.Z.focusShots.step('pltcm', 'weld_with_looper', n)).map(function (s) { return s.id; }).join(); };
            assert(por(0) !== por(1) && por(0) === por(2), '2台のリールの切替が、視点に反映されていません');
        });

        LINES.forEach(function (line, n) {
            runCaseOn('N-' + (182 + n), '正常系(V22 追う視点)', '「工程を追う」：' + line.toUpperCase() + ' の1周を通して視点が付いていき、画面が急に振れないこと', line, function (c) {
                const cam = c.sm.camera.position;
                const target = c.sm.controls.target;
                setStepFollow(c, true);
                c.e.setPlaying(true);
                let was = null;
                let turn = 0;
                let speed = 0;
                let where = '';
                const seen = new Set();
                const steps = new Set();
                const total = c.e.state.steps.length;
                for (let i = 0; i < 12000 && c.e.state.cycleCount === 0; i++) {
                    const p = cam.clone();
                    tick(c, DT);
                    const st = c.F.getState();
                    assert(st.on && !st.held, i + 'コマ目で追うのをやめました');
                    assert(finite(cam) && finite(target), '視点が数でなくなりました');
                    const d = target.clone().sub(cam);
                    assert(d.length() > 1 && d.length() < 160, '注目点までの距離が外れました：' + d.length());
                    d.normalize();
                    const type = c.e.state.steps[c.e.state.stepIndex].type;
                    if (was) {
                        const w = d.angleTo(was) / DT * 180 / Math.PI;
                        if (w > turn) { turn = w; where = type; }
                        speed = Math.max(speed, cam.distanceTo(p) / DT);
                    }
                    was = d;
                    seen.add(st.id);
                    steps.add(c.e.state.stepIndex);
                }
                assert(steps.size === total, '全工程を回っていません：' + steps.size + '/' + total);
                assert(seen.size >= 8, '見せた物が少なすぎます：' + seen.size);
                assert(turn < 125, where + ' で向きが毎秒' + turn.toFixed(0) + '度も変わりました');
                assert(speed < 110, '視点の動きが速すぎます：' + speed.toFixed(0) + ' m/s');
            });
        });

        runCaseOn('N-187', '正常系(V22 追う視点)', '溶接点・動いている台車に注目点が付いていき、地下では床が自動で透けること', 'pltcm', function (c) {
            const F = c.F;
            // 溶接点
            assert(F.play([{ id: 'weld', at: 0 }], true) === true, '溶接点を追えません');
            pose(c, 'leveler_change', 1);
            c.e.setPlaying(true);
            tick(c, 6);
            for (let i = 0; i < 60; i++) {
                tick(c, DT);
                const w = c.m.getWeldPoint();
                const s = new c.T.Vector3().fromArray(F.getState().spot);
                assert(Math.hypot(w.x - s.x, w.y - s.y) < 2.5, '溶接点から離れました：' + Math.hypot(w.x - s.x, w.y - s.y).toFixed(2));
            }
            let under = 0;
            for (let i = 0; i < 3000; i++) {
                tick(c, DT);
                const w = c.m.getWeldPoint();
                if (w && w.y < -0.5) { under++; assert(F.getState().see.floor === true, '地下で床が透けません'); }
            }
            assert(under > 60, '地下を通っていません');
            // 台車：車体の動きに付いていく
            F.stop();
            pose(c, 'rotary_shear_carousel', 0);
            assert(F.play([{ id: 'pltcm_exit_coil_car', at: 0 }], true) === true, '台車を追えません');
            let moved = 0;
            const from = F.getState().spot.slice();
            for (let i = 0; i < 900; i++) { tick(c, DT); if (F.getState().moving) moved++; }
            const to = F.getState().spot;
            assert(moved > 60 && Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) > 0.5, '台車の動きに付いていません：' + moved);
        });

        runCaseOn('N-188', '正常系(V22 追う視点)', '見学・学習：場所ごとに動作箇所を見せ、手で動かすと止まり、チェックで続きから追うこと', 'cgl', function (c) {
            [['start', 'visit'], ['startStudy', 'study']].forEach(function (k) {
                assert(c.tour[k[0]]('cgl') === true, k[1] + ' を始められません');
                const chk = function () { return c.doc.querySelector('#tour-card .tour-follow input'); };
                const say = function () { return c.doc.querySelector('#tour-card .tour-follow').textContent; };
                assert(chk() && chk().checked && c.F.isOn(), k[1] + '：始めから追っていません');
                c.tour.next();
                c.e.setPlaying(true);
                tick(c, 8);
                assert(c.F.getState().id && say().indexOf('今：') > 0, k[1] + '：見せている物の名前が出ません：' + say());
                // 利用者が画面をつかんだ
                const el = c.sm.renderer.domElement;
                const at = { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 700, clientY: 400 };
                el.dispatchEvent(new c.win.PointerEvent('pointerdown', at));
                [730, 760].forEach(function (x) { el.dispatchEvent(new c.win.PointerEvent('pointermove', Object.assign({}, at, { clientX: x }))); });       // 1つ目は動き出しの判定に使われる
                el.dispatchEvent(new c.win.PointerEvent('pointerup', Object.assign({}, at, { clientX: 760, buttons: 0 })));
                for (let i = 0; i < 45; i++) c.sm.update(DT);      // 手を離した後の慣性（約0.4秒）が収まるまで待つ
                const p = c.sm.camera.position.clone();
                tick(c, 2);
                assert(c.F.isHeld() && !chk().checked && c.sm.camera.position.distanceTo(p) < 0.05, k[1] + '：手で動かした後も、視点が勝手に動きます');
                assert(say().indexOf('手で動かしました') > 0, k[1] + '：止まったことが分かりません');
                chk().click();
                tick(c, 4);
                assert(!c.F.isHeld() && c.F.getState().id !== undefined && c.sm.camera.position.distanceTo(p) > 0.05, k[1] + '：続きから追いません');
                // 切った後は、次の場所でも止めたまま
                chk().click();
                assert(!c.F.isOn() && c.tour.getPlace().chase === false, k[1] + '：切れません');
                c.tour.next();
                assert(!chk().checked && !c.F.isOn(), k[1] + '：切ったのに、次の場所で追い始めます');
                chk().click();
                c.tour.stop();
                assert(!c.F.isOn(), k[1] + '：終わっても追い続けます');
            });
        });

        runCaseOn('N-189', '正常系(V22 追う視点)', '「追わない」の設定が保存され、読み直した後もそのまま続くこと', 'hsm', function (c) {
            const R = c.Z.sessionResume;
            const keep = [R.KEY, R.RUN_KEY].map(function (k) { return [k, c.win.sessionStorage.getItem(k)]; });
            try {
                [false, true].forEach(function (flag) {
                    c.tour.startStudy('hsm');
                    c.tour.setChase(flag);
                    c.tour.next();
                    c.app.saveRecord();
                    const rec = R.load();
                    assert(rec.learn.tour.chase === flag, '保存されません：' + flag);
                    c.tour.stop();
                    c.tour.setChase(!flag);
                    c.app.switchLine('zrm');
                    assert(c.app.resume(rec) === true && c.tour.getPlace().chase === flag && c.F.isOn() === flag, '戻りません：' + flag);
                    c.tour.setChase(true);
                    c.tour.stop();
                    c.app.switchLine('hsm');
                });
            } finally { keep.forEach(function (k) { if (k[1] === null) c.win.sessionStorage.removeItem(k[0]); else c.win.sessionStorage.setItem(k[0], k[1]); }); }
        });

        // ============================================================
        // 正常系：裏方の設備の授業
        // ============================================================
        runCaseOn('N-190', '正常系(V22 学習)', '5ラインとも、モーター側・油圧と水・電気室の1階と2階・運転室の授業があり、機器を順に大きく見せること', 'zrm', function (c) {
            LINES.forEach(function (line) {
                c.app.switchLine(line);
                const list = c.Z.LESSONS[line];
                const last = list.slice(-5);
                [/モーター側/, /油圧/, /電気室（1階）/, /電気室（2階）/, /運転室/].forEach(function (re, i) { assert(re.test(last[i].title), line + ' に ' + re + ' の授業がありません'); });
                list.forEach(function (s, i) { assert(s.title.indexOf((i + 1) + '. ') === 0, line + ' の番号がずれています：' + s.title); });
                last.forEach(function (s, i) {
                    assert(s.care.length >= 2 && s.text.length > 40, s.title + ' の説明か注意点が足りません');
                    c.tour.startStudy(line);
                    while (c.tour.getState().index < list.length - 5 + i) c.tour.next();
                    c.e = engineOf(c.app, line);
                    c.e.setPlaying(true);
                    const seen = new Set();
                    let elec = false;
                    for (let t = 0; t < 4.5 + 8 * s.eq.length; t += 0.5) {
                        tick(c, 0.5);
                        const st = c.F.getState();
                        if (st.id) seen.add(st.id);
                        elec = elec || st.see.elec;
                    }
                    assert(s.eq.every(function (id) { return seen.has(id); }), line + ' ' + s.title + ' で見せない機器があります：' + s.eq.filter(function (id) { return !seen.has(id); }).join());
                    assert(!/電気室/.test(s.title) || elec, line + ' の電気室で、建屋の断面が見えません');
                    c.tour.stop();
                });
            });
        });

        // ============================================================
        // 正常系：入側の前詰め・PHOTO CELL・ラッパー
        // ============================================================
        runCaseOn('N-191', '正常系(V22 前詰め)', 'PLTCM・CGL とも、尾端の切断が終わるとすぐ次のコイルを入れて口出しし、先端が DEFロールの手前で待つこと', 'pltcm', function (c) {
            [['pltcm', 'steady_and_prep2', 'weld_with_looper', 'looper_refill'], ['cgl', 'steady', 'weld', 'refill']].forEach(function (k) {
                const d = open(k[0]);
                const stop = function (lane) { return d.m.photoCells.getState().find(function (q) { return q.lane === lane + 1 && /DEF/.test(q.place); }).on; };
                [0, 1, 2, 3].forEach(function (cyc) {
                    const lead = cyc % 2;
                    const fol = 1 - lead;
                    const at = k[0] + ' ' + (cyc + 1) + '本目 ';
                    [0.1, 8, 1e3].forEach(function (sec) {
                        pose(d, k[1], sec, cyc);
                        assert(radius(d, fol) > 0.6, at + '払い出していないリールが空です');
                        assert(stop(fol), at + '次のコイルの先端が、合流部の手前で待っていません');
                    });
                    // 溶接の工程の間に、空いたリールへ次のコイルが入る
                    const D = d.e.state.steps.find(function (s) { return s.type === k[2]; }).durationSec;
                    let empty = -1;
                    let load = -1;
                    for (let t = 0; t <= D; t += 0.25) {
                        pose(d, k[2], t, cyc);
                        const r = radius(d, lead);
                        if (empty < 0 && r < 0.45) empty = t;
                        if (empty >= 0 && load < 0 && r > 0.6) load = t;
                    }
                    assert(empty >= 0 && load > empty && load - empty < 14, at + '空いてから装入までが遅すぎます：' + empty + ' → ' + load);
                    pose(d, k[3], 1e3, cyc);
                    assert(radius(d, lead) > 0.6 && stop(lead), at + '次の工程の終わりまでに、先端が待っていません');
                });
            });
        });

        runCaseOn('N-192', '正常系(V22 PHOTO CELL)', 'PLTCM・CGL とも9か所（各レーン4か所と溶接機の手前）にあり、先端と尾端の通過で切り替わること', 'pltcm', function (c) {
            [['pltcm', 'por_peeler_thread', ['steady_and_prep2', 'weld_with_looper', 'looper_refill']], ['cgl', 'thread_first', ['steady', 'weld', 'refill']]].forEach(function (k) {
                const d = open(k[0]);
                const list = d.m.photoCells.getState();
                assert(list.length === 9, k[0] + ' の数が違います：' + list.length);
                [1, 2].forEach(function (lane) {
                    const q = list.filter(function (s) { return s.lane === lane; });
                    assert(q.length === 4 && q.map(function (s) { return s.place; }).join() === 'プロセッサーの前,プロセッサーの後,シャーの出側,DEFロールの手前', k[0] + ' の場所が違います');
                    q.forEach(function (s, i) { assert(!i || (s.x > q[i - 1].x && s.e < q[i - 1].e), k[0] + ' が上流から順に並んでいません'); });
                });
                assert(list.filter(function (s) { return s.lane === 0; }).length === 1, k[0] + ' の溶接機の手前にありません');
                // 初回の口出し：上流のセンサーから順に、先端を見つける
                const first = {};
                for (let t = 0; t < 40; t += 0.1) {
                    pose(d, k[1], t, 0);
                    d.m.photoCells.getState().forEach(function (s, i) { if (s.lane === 1 && s.on && first[i] === undefined) first[i] = t; });
                }
                const times = Object.keys(first).map(function (i) { return first[i]; });
                assert(times.length === 4 && times.every(function (t, i) { return !i || t > times[i - 1]; }), k[0] + ' の先端の検出の順が違います：' + times.join());
                // 尾端：溶接の前後で、レーンの全部と溶接機の手前が「板なし」になる時がある
                const off = new Set();
                k[2].forEach(function (type) {
                    const D = d.e.state.steps.find(function (s) { return s.type === type; }).durationSec;
                    for (let t = 0; t <= D; t += 0.1) { pose(d, type, t, 0); d.m.photoCells.getState().forEach(function (s, i) { if (!s.on && s.lane !== 2) off.add(i); }); }
                });
                assert(off.size === 5, k[0] + ' で尾端を見つけないセンサーがあります：' + Array.from(off).join());
            });
        });

        runCaseOn('N-193', '正常系(V22 ベルトラッパー)', 'PLTCM のラッパーは、真下のピットから縦に昇り、左右のアームで抱き込み、カローゼルの公転中は下にいること', 'pltcm', function (c) {
            const P = c.m.wrapper.parts;
            const st = c.e.state;
            const D = st.steps.find(function (s) { return s.type === 'rotary_shear_carousel'; }).durationSec;
            const x0 = P.car.position.x;
            let low = Infinity;
            let high = -Infinity;
            let turning = 0;
            ['rotary_shear_carousel', 'inspect_wb_exit_crane', 'steady_and_prep2'].forEach(function (type) {
                const d = st.steps.find(function (s) { return s.type === type; }).durationSec;
                for (let t = 0; t <= d; t += 0.2) {
                    pose(c, type, t, 0);
                    assert(P.car.position.x === x0 && P.car.position.z === 0, '横へ動いています');
                    low = Math.min(low, P.car.position.y);
                    high = Math.max(high, P.car.position.y);
                    const q = c.m.getCarouselState();
                    if (q.angle > 0.02 && q.angle < 0.98) { turning++; assert(q.rise < 0.02, type + ' ' + t.toFixed(1) + '秒：公転中に上がっています'); }
                }
            });
            assert(D > 0 && high - low > 1.5 && Math.abs(high) < 0.01, '縦の動きが足りません：' + low + '〜' + high);
            assert(turning > 5, '公転を確かめていません');
            c.m.root.updateMatrixWorld(true);
            const v = function (o) { return new c.T.Vector3().setFromMatrixPosition(o.matrixWorld).x; };
            const X = c.Z.PLTCM_LAYOUT.WIND_X;
            assert(v(P.armLeft) < X && v(P.armRight) > X, 'アームが左右にありません：' + v(P.armLeft) + ' / ' + v(P.armRight) + '（芯 ' + X + '）');
        });

        runCaseOn('N-194', '正常系(V22 追う視点)', '縦長の画面では離れて見て、固定の視点は縦横比で変えないこと', 'hsm', function (c) {
            const cam = c.sm.camera;
            const keep = cam.aspect;
            const far = function (shot, aspect) {
                cam.aspect = aspect;
                c.F.stop();
                assert(c.F.play([shot], false), '始まりません');
                for (let i = 0; i < 300; i++) c.F.update(DT, 0, false);
                return cam.position.distanceTo(c.sm.controls.target);
            };
            try {
                const part = { id: 'hsm_r1', sec: 9 };
                const wide = far(part, 1.8);
                assert(Math.abs(far(part, 1.4) / wide - 1) < 0.02, '横長の画面で距離が変わっています');
                const tall = far(part, 0.7) / wide;
                assert(tall > 1.3 && tall < 1.45, '縦長の画面での距離の比が違います：' + tall.toFixed(2));
                const view = { view: 'overview', sec: 9 };
                assert(Math.abs(far(view, 0.7) / far(view, 1.8) - 1) < 0.02, '固定の視点の距離が変わっています');
            } finally { cam.aspect = keep; cam.updateProjectionMatrix(); }
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCaseOn('E-129', '想定外(V22 追う視点)', '使えないカットの一覧では始まらず、視点も動かさないこと', 'zrm', function (c) {
            c.sm.stopFly();
            const p = c.sm.camera.position.clone();
            [null, undefined, 5, 'x', {}, [], [null], [{}], [{ id: '__proto__', at: 0 }], [{ id: 'constructor', at: 0 }], [{ id: 'no_such', at: 0 }], [{ id: 'weld', at: 0 }], [{ view: 'no_view', at: 0 }], [{ id: 'ltr', at: NaN }], [{ id: 'ltr' }]].forEach(function (v, i) {
                assert(c.F.play(v, true) === false, i + '番目で始まりました');
                assert(c.F.update(DT, 0.5, true) === false && !c.F.isOn(), i + '番目で動きました');
            });
            [[{ id: 'ltr', sec: 0 }], [{ id: 'ltr', sec: -3 }], [{ id: 'ltr', sec: 'x' }], [{ id: 'ltr' }]].forEach(function (v, i) { assert(c.F.play(v, false) === false, '秒数の無いカット' + i + 'で始まりました'); });
            assert(c.sm.camera.position.distanceTo(p) === 0, '視点が動きました');
            // 使える物が混ざっていれば、それだけを使う
            assert(c.F.play([null, { id: 'no_such', at: 0 }, { id: 'ltr', at: 0, off: [NaN, 1, 2], at3: 'x', up: 'y' }], true) === true && c.F.getState().count === 1, '使える物まで捨てました');
            c.F.update(DT, 0, true);
            assert(finite(c.sm.camera.position), '壊れた細かな指定で、視点が数でなくなりました');
        });

        runCaseOn('E-130', '想定外(V22 追う視点)', '不正な経過時間・進み具合が来ても、視点が壊れず、後戻りもしないこと', 'zrm', function (c) {
            c.F.play([{ id: 'ltr', at: 0 }, { id: 'rtr', at: 0.5 }], true);
            c.F.update(DT, 0, true);
            BAD.forEach(function (v) {
                c.F.update(v, 0.1, true);
                c.F.update(DT, v, true);
                assert(finite(c.sm.camera.position) && finite(c.sm.controls.target), String(v) + ' で視点が数でなくなりました');
            });
            for (let i = 0; i < 200; i++) c.F.update(DT, 0.9, true);
            assert(c.F.getState().id === 'rtr', '次のカットへ進みません');
            for (let i = 0; i < 90; i++) c.F.update(DT, 0, true);
            assert(c.F.getState().id === 'rtr', '工程の切替の直後に、前のカットへ戻りました');
        });

        runCaseOn('E-131', '想定外(V22 追う視点)', 'カット割りの問合せに、無いライン・工程・周を渡しても、空か正しい一覧が返ること', 'zrm', function (c) {
            const S = c.Z.focusShots;
            [['__proto__', 'x'], ['constructor', 'name'], ['zrm', '__proto__'], ['zrm', 'toString'], ['zrm', null], [null, null], [5, {}], ['no', 'rolling']].forEach(function (k) {
                const r = S.step(k[0], k[1], 0);
                assert(Array.isArray(r) && r.length === 0, JSON.stringify(k) + ' で中身が返りました');
            });
            BAD.concat([1.5, -1]).forEach(function (v) {
                const r = S.step('pltcm', 'por_peeler_thread', v);
                assert(r.length && r.every(function (s) { return typeof s.id === 'string'; }), String(v) + ' 周目で機器が決まりません');
            });
        });

        runCaseOn('E-132', '想定外(V22 追う視点)', '追っている途中のライン切替・機器の選択・視点ボタン・溶接点を追うで、視点を取り合わないこと', 'pltcm', function (c) {
            c.e.setPlaying(true);
            const still = function (name) {
                c.sm.update(5);
                const p = c.sm.camera.position.clone();
                for (let i = 0; i < 40; i++) c.ui.updateFollow(DT);
                assert(c.sm.camera.position.distanceTo(p) < 1e-6, name + ' の後も、視点が引っぱられます');
            };
            const begin = function () { setStepFollow(c, false); setStepFollow(c, true); tick(c, 1); assert(c.F.isOn() && !c.F.isHeld(), '追い始めません'); };
            begin();
            c.ui.goView('overview');
            still('視点ボタン');
            begin();
            c.ui.setWeldFollow(true);
            assert(!c.F.isOn() || c.F.isHeld(), '溶接点を追う視点と、同時に動いています');
            c.ui.setWeldFollow(false);
            begin();
            c.app.switchLine('steel');
            for (let i = 0; i < 30; i++) c.ui.updateFollow(DT);
            const id = c.F.getState().id;
            assert(!id || id.indexOf('pltcm') < 0, '別のラインの機器を追い続けています：' + id);
            assert(finite(c.sm.camera.position), '視点が壊れました');
        });

        runCaseOn('E-133', '想定外(V22 追う視点)', '追っている部品が急に消えても・飛んでも、視点が一緒に飛ばないこと', 'pltcm', function (c) {
            pose(c, 'rotary_shear_carousel', 0);
            c.e.setPlaying(true);
            c.F.play([{ id: 'pltcm_exit_coil_car', at: 0 }], true);
            for (let i = 0; i < 1200 && !c.F.getState().moving; i++) tick(c, DT);
            assert(c.F.getState().moving, '動いている部品が見つかりません');
            tick(c, 3);
            c.e.setPlaying(false);
            const list = c.im.getMeshes('pltcm_exit_coil_car');
            const was = list.map(function (m) { return [m.visible, m.position.x]; });
            const run = function () {
                let max = 0;
                for (let i = 0; i < 60; i++) { const q = c.sm.camera.position.clone(); c.F.update(DT, 0, true); max = Math.max(max, c.sm.camera.position.distanceTo(q)); assert(finite(c.sm.camera.position), '視点が壊れました'); }
                return max;
            };
            try {
                list.forEach(function (m) { m.visible = false; });
                assert(run() < 1.1, '消えた時に視点が飛びました');
                list.forEach(function (m, i) { m.visible = was[i][0]; });
                run();
                list.forEach(function (m) { m.position.x += 500; });
                run();
                assert(Math.abs(c.F.getState().spot[0]) < 150, '遠くへ飛んだ部品に付いていきました');
            } finally { list.forEach(function (m, i) { m.visible = was[i][0]; m.position.x = was[i][1]; }); }
            assert(c.im.getMeshes('__proto__').length === 0 && c.im.getMeshes(null).length === 0, '無い機器で部品が返りました');
        });

        runCaseOn('E-134', '想定外(V22 学習)', '視点の指定が壊れていても受け付けず、今の視点を保つこと', 'zrm', function (c) {
            c.ui.goView('overview');
            c.sm.update(5);
            const p = c.sm.camera.position.clone();
            [null, undefined, {}, [], 5, '__proto__', 'constructor', { pos: [1, 2], target: [0, 0, 0] }, { pos: [1, 2, NaN], target: [0, 0, 0] }, { pos: '123', target: '456' }, { pos: [1, 2, 3] }, { pos: [1, 2, '3'], target: [0, 0, 0] }].forEach(function (v, i) {
                assert(c.ui.goView(v) === false, i + '番目の視点を受け付けました');
            });
            c.sm.update(1);
            assert(c.sm.camera.position.distanceTo(p) < 1e-6, '視点が動きました');
            assert(c.ui.goView({ pos: [3, 4, 5], target: [0, 1, 0] }) !== false, '正しい座標の視点を受け付けません');
        });

        runCaseOn('E-135', '想定外(V22 学ぶの続き)', '「追う」の記録が無い・壊れている時は、追う設定で続けること', 'hsm', function (c) {
            const R = c.Z.sessionResume;
            const keep = c.win.sessionStorage.getItem(R.KEY);
            try {
                c.tour.start('hsm');
                c.app.saveRecord();
                const raw = JSON.parse(c.win.sessionStorage.getItem(R.KEY));
                [undefined, null, 'x', 0, {}, []].forEach(function (v) {
                    raw.learn.tour.chase = v;
                    c.win.sessionStorage.setItem(R.KEY, JSON.stringify(raw));
                    const rec = R.load();
                    assert(rec && rec.learn.tour.chase === true, String(v) + ' の時の扱いが違います');
                });
            } finally { if (keep === null) c.win.sessionStorage.removeItem(R.KEY); else c.win.sessionStorage.setItem(R.KEY, keep); }
        });

        runCaseOn('E-136', '想定外(V22 前詰め・PHOTO CELL・ラッパー)', '不正な値を渡しても例外を出さず、姿勢が数のままであること', 'pltcm', function (c) {
            const cells = c.m.photoCells;
            BAD.forEach(function (v) {
                [0, 1, 7].forEach(function (i) { cells.setLane(i, v); cells.setLane(i, { tail: v, head: v }); });
                cells.setGap(v);
                assert(cells.getState().length === 9 && cells.getState().every(function (s) { return typeof s.on === 'boolean'; }), String(v) + ' でセンサーの状態が壊れました');
            });
            const W = c.m.wrapper;
            BAD.forEach(function (v) {
                W.setPose(v, v, v, v);
                W.advance(v);
                const s = W.getState();
                assert(finite(W.parts.car.position) && isFinite(s.beltLength + s.takeup + s.rise) && s.rise >= 0 && s.rise <= 1, String(v) + ' でラッパーの姿勢が壊れました');
            });
            c.e.reset();
        });
    };
})(window);
