/**
 * V13 追加テスト：止まった時の備え（続きからの再開、描画装置の復帰、読み直しの繰り返し防止）、極低画質、ZRMの口出し
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV13Tests = function (runCase, assert, getApp, meshesOf) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        const rootOf = function (app, line) { return line === 'zrm' ? app.models.root : app[line + 'Model'].root; };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = engineOf(c.app, line);
            e.reset();
            return { win: c.win, doc: c.win.document, app: c.app, Z: c.win.ZRM, R: c.win.ZRM.sessionResume, T: c.win.THREE, engine: e, line: line };
        }
        function close(c) {
            LINES.forEach(function (l) { const e = engineOf(c.app, l); if (e) { e.reset(); e.setSpeedMultiplier(1); } });
            c.app.switchLine('zrm');
        }
        /** 保存領域を退避し、終わったら必ず戻す */
        function withStorage(c, fn) {
            const ss = c.win.sessionStorage;
            const keys = [c.R.KEY, c.R.RUN_KEY];
            const old = keys.map(function (k) { return ss.getItem(k); });
            try { fn(ss); } finally { keys.forEach(function (k, i) { if (old[i] === null) ss.removeItem(k); else ss.setItem(k, old[i]); }); }
        }
        /** 機器ごとの位置（回転体の向きと、時間で往復する付着量計は比べない） */
        function places(c) {
            const root = rootOf(c.app, c.line);
            root.updateMatrixWorld(true);
            const m = new Map();
            root.traverse(function (o) {
                const id = o.userData && o.userData.equipmentId;
                if (!id || id === 'cgl_coating_gauge' || !o.isMesh || !o.visible) return;
                if (!m.has(id)) m.set(id, new c.T.Vector3().setFromMatrixPosition(o.matrixWorld));
            });
            return m;
        }

        runCase('N-93', '正常系(V13続きから再開)', '5ラインとも、保存した工程・経過時間・視点・速度から再開できること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                withStorage(c, function () {
                    const e = c.engine;
                    const step = Math.min(3, e.state.steps.length - 1);
                    e.jumpToStep(step);
                    e.setPlaying(true);
                    for (let i = 0; i < 25; i++) e.update(0.1);
                    e.setSpeedMultiplier(2);
                    e.setPlaying(false);
                    c.app.sceneMgr.camera.position.set(3, 7, 12);
                    c.app.sceneMgr.controls.target.set(1, 2, 0);
                    const before = places(c);
                    const at = e.state.stepElapsed;
                    c.app.saveRecord();
                    e.reset();
                    e.setSpeedMultiplier(1);
                    c.app.switchLine(line === 'zrm' ? 'pltcm' : 'zrm');
                    const rec = c.R.load();
                    assert(rec && rec.line === line && rec.step === step, line + ' 記録が正しくありません: ' + JSON.stringify(rec));
                    assert(c.app.resume(rec) === true && c.app.getActiveLineId() === line, line + ' 再開できません');
                    c.app.sceneMgr.update(0.1);
                    assert(e.state.stepIndex === step && Math.abs(e.state.stepElapsed - at) <= 0.15, line + ' 工程の位置が違います: ' + e.state.stepIndex + ' / ' + e.state.stepElapsed);
                    assert(e.state.speedMultiplier === 2 && c.doc.getElementById('speed-select').value === '2' && e.state.isPlaying === false, line + ' 運転条件が戻りません');
                    assert(c.app.sceneMgr.camera.position.distanceTo(new c.T.Vector3(3, 7, 12)) < 0.2, line + ' 視点が戻りません');
                    assert(c.doc.getElementById('pass-count-select').value !== '', line + ' パス数の選択欄が空になりました');
                    const moved = [];
                    places(c).forEach(function (p, id) { const q = before.get(id); if (q && p.distanceTo(q) > 0.25) moved.push(id); });
                    assert(moved.length === 0, line + ' 再開後の姿勢が違います: ' + moved.slice(0, 5).join(','));
                });
                close(c);
            });
        });

        runCase('N-94', '正常系(V13条件の引継ぎ)', 'パス数・巻付け方式・めっき製品・検査・透過の設定も再開時に戻ること', function () {
            let c = open('zrm');
            withStorage(c, function () {
                c.engine.setPassCount(3);
                c.engine.setReelWinding('ltr', 'gripper');
                c.engine.jumpToStep(2);
                c.app.saveRecord();
                c.engine.setPassCount(5);
                c.engine.setReelWinding('ltr', 'sleeve');
                c.app.resume(c.R.load());
                assert(c.engine.state.passCount === 3 && c.engine.state.winding.ltr === 'gripper' && c.engine.state.stepIndex === 2, 'ZRMの条件が戻りません');
                assert(c.doc.getElementById('pass-count-select').value === '3', 'パス数の選択欄が合いません');
                c.engine.setPassCount(5);
                c.engine.setReelWinding('ltr', 'sleeve');
            });
            close(c);
            c = open('cgl');
            withStorage(c, function () {
                const was = c.engine.state.productMode;
                const other = was === 'GA' ? 'GI' : 'GA';
                c.engine.setProductMode(other);
                c.app.uiCtrl.goView('overview');
                c.app.interactionMgr.setFloor1Transparent(true);
                c.app.saveRecord();
                c.engine.setProductMode(was);
                c.app.interactionMgr.setFloor1Transparent(false);
                c.app.resume(c.R.load());
                assert(c.engine.state.productMode === other && c.engine.state.gaPos === (other === 'GA' ? 1 : 0), 'めっき製品が戻りません');
                assert(c.app.interactionMgr.getFloor1Transparent() === true && c.doc.getElementById('toggle-floor1').checked, '床の透過が戻りません');
                c.app.interactionMgr.setFloor1Transparent(false);
                c.engine.setProductMode(was);
                c.app.uiCtrl.goView('overview');
            });
            c.engine.state.gaPos = c.engine.state.productMode === 'GA' ? 1 : 0;
            c.doc.getElementById('toggle-floor1').checked = false;
            close(c);
        });

        runCase('N-95', '正常系(V13描画装置の復帰)', '描画装置が止まると運転が待ち、復帰すると反射を作り直し、保存した画質は変えずに負荷を下げること', function () {
            const c = open('pltcm');
            const pl = c.app.sceneMgr.pipeline;
            const saved = c.win.localStorage.getItem('zrm.renderQuality');
            const before = pl.getQuality();
            const cv = c.app.sceneMgr.renderer.domElement;
            const env = c.app.sceneMgr.scene.environment;
            const guard = c.app.gpuGuard;
            let restoreAway = function () {};
            withStorage(c, function () {
                pl.setQuality('standard');
                // 試験の重い処理で時計が飛び「離れていた」と扱われるのを防ぐ（離れていた時の扱いは N-267 で確かめる）
                const isAway = c.app.away.isAway;
                c.app.away.isAway = function () { return false; };
                restoreAway = function () { c.app.away.isAway = isAway; };
                // 描画ライブラリには伝えず、アプリの見張りだけを動かす
                const fire = function (type) {
                    const ev = new c.win.Event(type, { cancelable: true });
                    c.app.sceneMgr.renderer.domElement.dispatchEvent(ev);
                    return ev;
                };
                const ev = fire('webglcontextlost');
                assert(ev.defaultPrevented, '復帰を求めていません');
                assert(guard.isLost() && c.doc.body.classList.contains('is-gpu-lost'), '停止中の案内が出ません');
                fire('webglcontextrestored');
                assert(!guard.isLost() && !c.doc.body.classList.contains('is-gpu-lost'), '案内が消えません');
                assert(!env || c.app.sceneMgr.scene.environment !== env, '反射を作り直していません');
                assert(pl.getQuality() === 'low' && pl.isTemporary(), '負荷を下げていません');
                assert(c.win.localStorage.getItem('zrm.renderQuality') === 'standard', '利用者の画質の設定を書き換えました');
                assert(!c.doc.getElementById('app-notice').hidden && c.doc.getElementById('quality-select').value === 'low', '知らせが出ません');
            });
            restoreAway();
            assert(cv.isConnected, '描画先が失われました');
            pl.setQuality(before);
            if (saved === null) c.win.localStorage.removeItem('zrm.renderQuality'); else c.win.localStorage.setItem('zrm.renderQuality', saved);
            c.doc.getElementById('quality-select').value = before;
            c.doc.getElementById('app-notice').hidden = true;
            close(c);
        });

        runCase('N-96', '正常系(V13極低画質)', '極低画質では影を描かず、解像度と描く部品を減らし、コマ数を抑え、他の画質へ戻すと影も戻ること', function () {
            const c = open('pltcm');
            const s = c.app.sceneMgr;
            const pl = s.pipeline;
            const before = pl.getQuality();
            const P = c.Z.RENDER_QUALITY_PRESETS;
            const calls = function () { s.render(); return s.renderer.info.render.calls; };
            try {
                pl.setQuality('low');
                c.app.uiCtrl.goView('overview');
                s.update(5);
                calls();
                const low = calls();
                const lowRatio = s.renderer.getPixelRatio();
                assert(pl.setQuality('minimal') && c.win.localStorage.getItem('zrm.renderQuality') === 'minimal', '極低画質を選べません');
                const min = calls();
                assert(!s.mainLight.castShadow && s.renderer.getPixelRatio() < lowRatio, '負荷が下がっていません');
                assert(min <= low, '描く部品が増えました: ' + low + '→' + min);
                assert(P.minimal.maxFps > 0 && P.low.maxFps === 0 && P.minimal.minPartPx > P.low.minPartPx, '極低画質の設定が違います');
                pl.setQuality('standard');
                assert(s.mainLight.castShadow, '標準へ戻しても影が戻りません');
            } finally { pl.setQuality(before); }
            close(c);
        });

        runCase('E-72', '想定外(V13画質を下げ続ける)', '自動で下げ続けても極低画質で止まり、利用者の設定を書き換えず、不正な画質を受け付けないこと', function () {
            const c = open('zrm');
            const pl = c.app.sceneMgr.pipeline;
            const before = pl.getQuality();
            try {
                pl.setQuality('high');
                const seen = [];
                for (let i = 0; i < 6 && pl.lowerQuality(); i++) seen.push(pl.getQuality());
                assert(seen.join() === 'standard,low,minimal', '下げる順番が違います: ' + seen.join());
                assert(pl.lowerQuality() === false && pl.getQuality() === 'minimal', '最も軽い画質で止まりません');
                assert(c.win.localStorage.getItem('zrm.renderQuality') === 'high', '利用者の設定を書き換えました');
                ['MINIMAL', 'minimal ', '__proto__', null, 0].forEach(function (q) { assert(pl.setQuality(q) === false, '不正な画質を受理しました: ' + q); });
                assert(pl.getQuality() === 'minimal' && pl.isTemporary(), '不正な指定で状態が変わりました');
            } finally { pl.setQuality(before); }
            close(c);
        });

        runCase('N-97', '正常系(V13隠したラインの計算)', '表示していないラインは位置の計算をせず、表示に戻すと正しい位置で描かれること', function () {
            LINES.forEach(function (l) { getApp().app.switchLine(l); });
            LINES.forEach(function (line) {
                const c = open(line);
                LINES.forEach(function (l) {
                    const r = rootOf(c.app, l);
                    assert(r.visible === (l === line) && r.matrixWorldAutoUpdate === (l === line), line + ' 表示中に ' + l + ' の計算が続いています');
                });
                // 隠れている間に動かしても、表示した時には正しい位置になる
                const other = line === 'zrm' ? 'pltcm' : 'zrm';
                c.app.switchLine(other);
                c.engine.jumpToStep(2);
                c.app.switchLine(line);
                const shown = [];
                rootOf(c.app, line).traverse(function (o) { if (o.isMesh) shown.push([o, o.matrixWorld.clone()]); });
                rootOf(c.app, line).updateMatrixWorld(true);
                const bad = shown.filter(function (p) { return p[1].elements.some(function (v, i) { return Math.abs(v - p[0].matrixWorld.elements[i]) > 1e-3; }); });
                assert(bad.length === 0, line + ' 位置が古いままの部品があります: ' + bad.length);
                close(c);
            });
        });

        /** 通板工程の経過時間 sec の姿勢にして、時間割・板の先端・テーブルの範囲を返す */
        function threadAt(c, sec) {
            const s = c.engine.state;
            s.stepIndex = 1;
            s.stepElapsed = sec;
            c.engine.clearManualOverrides();
            const root = rootOf(c.app, 'zrm');
            root.updateMatrixWorld(true);
            const L = c.Z.ZRM_LAYOUT;
            const start = c.Z.upperTangent(L.POR_X, L.REEL_Y, L.COIL_R, L.PINCH_X, L.PASS_Y)[0];
            return c.Z.zrmThreadingPose(s.steps[1], sec, { start: start, reel: L.RTR_X });
        }
        /** 口出しテーブルのローラー上面と、その真上の板の下面との隙間を、テーブルの範囲で調べる */
        function tableOf(c) {
            const b = new c.T.Box3();
            const v = new c.T.Vector3();
            const pts = [];
            meshesOf(rootOf(c.app, 'zrm'), 'por_peeler').forEach(function (m) {
                const p = m.geometry.attributes.position;
                for (let i = 0; i < p.count; i++) {
                    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
                    if (Math.abs(v.z) > 0.62) continue;      // 左右の支柱を除き、テーブルだけを見る
                    pts.push([v.x, v.y]);
                    b.expandByPoint(v);
                }
            });
            return { box: b, pts: pts };
        }

        runCase('N-98', '正常系(V13 ZRM口出し)', '口出しテーブルが先に構え、先端と同じ速さで前進して板を支え、ピンチロールがつかんでから下がること', function () {
            const c = open('zrm');
            const L = c.Z.ZRM_LAYOUT;
            const step = c.engine.state.steps[1];
            const start = c.Z.upperTangent(L.POR_X, L.REEL_Y, L.COIL_R, L.PINCH_X, L.PASS_Y);
            const slope = (L.PASS_Y - start[1]) / (L.PINCH_X - start[0]);
            const stripY = function (x) { return start[1] + slope * (x - start[0]) - L.STRIP_HT; };
            let prev = null;
            let ride = 0;
            let follow = 0;
            let bent = 0;
            for (let sec = 0; sec <= step.durationSec; sec += 0.1) {
                const p = threadAt(c, sec);
                if (prev) {
                    assert(p.headX >= prev.headX - 1e-6, '先端が戻りました: ' + sec.toFixed(1));
                    // 表示する速さと、先端の実際の進みが合う
                    if (sec < step.reachSec - 0.05) assert(Math.abs((p.headX - prev.headX) / 0.1 - (p.speed + prev.speed) / 2) < 0.05, '板の進みと速さが合いません: ' + sec.toFixed(1));
                }
                if (p.headX > start[0] + 0.001 && !p.gripped) assert(p.table.lift === 1 && p.table.swing === 1, 'テーブルが構える前に板が動きました: ' + sec.toFixed(1));
                if (!p.gripped && p.headX > L.PEELER_X - 0.7) {
                    const t = tableOf(c);
                    const x1 = t.box.max.x;
                    if (p.headX < L.BEND_X - L.BEND_PITCH - 0.17) assert(x1 >= p.headX - 0.01, '先端がテーブルより先へ出ました: ' + sec.toFixed(1) + ' / ' + p.headX.toFixed(2) + ' > ' + x1.toFixed(2));
                    // 上面と板の隙間：食い込まず、離れすぎない
                    let gap = Infinity;
                    t.pts.forEach(function (q) { gap = Math.min(gap, stripY(q[0]) - q[1]); });
                    assert(gap > -0.002 && gap < 0.02, 'テーブルが板を支えていません: ' + sec.toFixed(1) + ' 隙間 ' + gap.toFixed(3));
                    ride += 1;
                }
                if (prev && !p.gripped && p.table.slide > prev.table.slide + 0.04) follow += 1;
                if (p.headX < L.BEND_X + L.BEND_PITCH) assert(p.bend === 0, '先端が通る前に曲げロールが下りました');
                if (p.bending && p.speed > 0) { bent += 1; assert(p.bend > 0.99, '曲げロールを押し込む前に送っています'); }
                prev = p;
            }
            assert(ride > 30 && follow >= 8, 'テーブルが先端に付いて動いていません: ' + ride + ' / ' + follow);
            assert(bent > 5, 'ベンディングロールで先端を曲げ直していません');
            const end = threadAt(c, step.reachSec - 1);
            assert(end.table.lift === 0 && end.table.swing === 0 && end.table.slide === 0 && end.bend === 0, 'つかんだ後にテーブルと曲げロールが待避しません');
            close(c);
        });

        runCase('N-99', '正常系(V13 ZRM口出しの干渉)', '口出しテーブルが、動いている間ずっとコイルとベンディングロールに当たらないこと', function () {
            const c = open('zrm');
            const L = c.Z.ZRM_LAYOUT;
            for (let sec = 0; sec <= 15; sec += 0.2) {
                threadAt(c, sec);
                const t = tableOf(c);
                t.pts.forEach(function (q) {
                    assert(Math.hypot(q[0] - L.POR_X, q[1] - L.REEL_Y) > L.COIL_R, 'コイルに当たります: ' + sec.toFixed(1) + '秒');
                    assert(Math.hypot(q[0] - (L.BEND_X - L.BEND_PITCH), q[1] - (L.PASS_Y - L.BEND_R - L.STRIP_HT)) > L.BEND_R, 'ベンディングロールに当たります: ' + sec.toFixed(1) + '秒');
                });
            }
            close(c);
        });

        runCase('E-73', '想定外(V13 ZRM口出しの範囲外)', '範囲外の時間・操作量を与えても、テーブルの姿勢が範囲に収まり不正な値にならないこと', function () {
            const c = open('zrm');
            const step = c.engine.state.steps[1];
            [-5, 0, step.reachSec, step.reachSec - 1e-9, step.durationSec, 1e6].forEach(function (sec) {
                const p = c.Z.zrmThreadingPose(step, sec, { start: -14.66, reel: 6.4 });
                [p.headX, p.speed, p.q, p.bend, p.fed, p.table.lift, p.table.swing, p.table.slide].forEach(function (v) { assert(isFinite(v), sec + '秒で不正な値'); });
                assert(p.headX >= -14.67 && p.headX <= 6.41 && p.table.slide >= -0.25 && p.table.slide <= 0.30, sec + '秒で範囲外');
            });
            const er = c.app.models.entryAndReels;
            [NaN, Infinity, -9, 9, 'x', null, undefined, {}].forEach(function (v) {
                er.setPorPeeler(v, v, v);
                rootOf(c.app, 'zrm').updateMatrixWorld(true);
                const b = tableOf(c).box;
                assert(isFinite(b.min.x) && b.min.x > -14.6 && b.max.x < -12.6 && b.min.y > 0 && b.max.y < 2.3, 'テーブルが範囲外です: ' + String(v));
            });
            ['porPeelerPillar', 'porPeelerSwing', 'porPeelerSlide'].forEach(function (k) {
                assert(c.engine.setManualOverride(k, NaN) === false && c.engine.setManualOverride(k, 99) === true, k + ' の検査が違います');
            });
            c.engine.clearManualOverrides();
            close(c);
        });

        runCase('E-67', '想定外(V13記録の改ざん)', '保存した記録が壊れていても、無視するか安全な値へ直すこと', function () {
            const c = open('zrm');
            withStorage(c, function (ss) {
                const ok = { line: 'pltcm', step: 2, elapsed: 1 };
                ['', '{', 'null', '[]', '"x"', '5', JSON.stringify({ line: '__proto__', step: 0, elapsed: 0 }), JSON.stringify({ line: 'zrm', step: -1, elapsed: 0 }),
                    JSON.stringify({ line: 'zrm', step: 1.5, elapsed: 0 }), JSON.stringify({ line: 'zrm', step: 0, elapsed: 1e9 }), JSON.stringify({ line: 'zrm', step: 0, elapsed: 'a' }),
                    JSON.stringify(Object.assign({ pad: new Array(5000).join('x') }, ok))].forEach(function (s) {
                    ss.setItem(c.R.KEY, s);
                    assert(c.R.load() === null, '不正な記録を採用しました: ' + s.slice(0, 60));
                });
                ss.setItem(c.R.KEY, JSON.stringify(Object.assign({ speed: 1e9, cycle: -5, pos: [1, 2, 'x'], target: [1e9, 0, 0], see: 'x', winding: { ltr: 1 }, product: '<b>', passCount: 99, view: {}, quality: 7, evil: 1 }, ok)));
                const r = c.R.load();
                assert(r.speed === 1 && r.cycle === 0 && r.pos === null && r.target === null && r.winding === null && r.product === null && r.passCount === null && r.view === null && r.quality === null && !('evil' in r), '不正な項目が残りました: ' + JSON.stringify(r));
                ss.setItem(c.R.KEY, JSON.stringify(Object.assign({ view: '__proto__', quality: 'constructor', winding: { ltr: '__proto__', rtr: 'x' } }, ok)));
                assert(c.app.resume(c.R.load()) === true && c.app.getActiveLineId() === 'pltcm', '安全な項目だけで再開できません');
                assert(c.app.sceneMgr.pipeline.setQuality('constructor', true) === false, '不正な画質を受理しました');
            });
            close(c);
        });

        runCase('E-68', '想定外(V13存在しない工程)', '工程数より大きい番号の記録でも止まらず、最初の工程から動くこと', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                withStorage(c, function () {
                    c.app.saveRecord();
                    const rec = c.R.load();
                    rec.step = 99;
                    assert(c.app.resume(rec) === false && c.engine.state.stepIndex === 0, line + ' 存在しない工程を受理しました');
                    // 工程の長さを超える経過時間は、その工程の終わりで止める
                    rec.step = 1;
                    rec.elapsed = 3600;
                    assert(c.app.resume(rec) === true && c.engine.state.stepIndex === 1, line + ' 工程を飛び越えました: ' + c.engine.state.stepIndex);
                });
                close(c);
            });
        });

        runCase('E-69', '想定外(V13続けて落ちる)', '落ちた回数を数え、3回続いたら再開をやめ、安定して動けば0へ戻ること', function () {
            const c = open('zrm');
            withStorage(c, function (ss) {
                ss.removeItem(c.R.RUN_KEY);
                assert(!c.R.createRunGuard().crashed, '初回を異常終了と判断しました');
                let g = null;
                for (let i = 1; i <= 3; i++) {
                    g = c.R.createRunGuard();
                    assert(g.crashed && g.getFails() === i && g.giveUp() === (i >= 3), i + '回目の判断が違います');
                }
                g.tick(NaN); g.tick(-1); g.tick(1e9);
                assert(g.getFails() === 3, '不正な時間で回数が消えました');
                for (let i = 0; i < 61; i++) g.tick(1);
                assert(g.getFails() === 0, '安定しても回数が戻りません');
                g.close();
                assert(!c.R.createRunGuard().crashed, '正常に閉じたのに異常終了と判断しました');
                ss.setItem(c.R.RUN_KEY, '{"alive":true,"fails":"x"}');
                assert(c.R.createRunGuard().getFails() === 1, '壊れた回数を採用しました');
            });
            close(c);
        });

        runCase('E-70', '想定外(V13組替・単独操作の途中)', '組替中に落ちても、中断した工程から再開できること', function () {
            ['pltcm', 'cgl', 'hsm', 'zrm'].forEach(function (line) {
                const c = open(line);
                withStorage(c, function () {
                    const e = c.engine;
                    e.jumpToStep(3);
                    e.setPlaying(true);
                    for (let i = 0; i < 15; i++) e.update(0.1);
                    c.app.saveRecord();
                    const at = e.state.stepElapsed;
                    e.startRollChange();
                    for (let i = 0; i < 40; i++) e.update(0.1);
                    assert(e.state.mode === 'roll_change', line + ' 組替になっていません');
                    c.app.saveRecord();
                    c.app.resume(c.R.load());
                    assert(e.state.mode === 'rolling' && e.state.stepIndex === 3 && Math.abs(e.state.stepElapsed - at) <= 0.15, line + ' 中断した工程へ戻りません: ' + e.state.stepIndex + ' / ' + e.state.stepElapsed);
                });
                close(c);
            });
        });

        runCase('E-71', '想定外(V13保存領域が使えない)', '保存に失敗しても例外を出さず、不正な記録は保存しないこと', function () {
            const c = open('zrm');
            withStorage(c, function (ss) {
                const P = c.win.Storage.prototype;
                const set = P.setItem;
                try {
                    P.setItem = function () { throw new Error('容量不足'); };
                    c.app.saveRecord();
                    assert(c.R.createRunGuard().giveUp() === false, '保存できない時の判断が違います');
                } finally { P.setItem = set; }
                ss.removeItem(c.R.KEY);
                [null, undefined, 5, 'x', {}, { line: 'zrm', step: NaN, elapsed: 0 }].forEach(function (v) { assert(c.R.save(v) === false, '不正な記録を保存しました'); });
                assert(ss.getItem(c.R.KEY) === null, '不正な記録が残りました');
            });
            close(c);
        });
    };
})(window);
