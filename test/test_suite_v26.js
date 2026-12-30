/**
 * V26 追加テスト：3Dの画面が止まる・黒くなることへの対策
 *   描画装置への送り込みと手放しの小分け、描画先を作り直さないこと、止まった後の軽い画質の引き継ぎ、案内の札
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV26Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const BAD = [NaN, Infinity, -Infinity, -9, 0, 'x', null, undefined, {}, []];
        const QUALITY_KEY = 'zrm.renderQuality';
        const SAFE_KEY = 'zrm.renderQuality.safe';
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        function drain(c) {
            let n = 0;
            const until = Date.now() + 20000;
            // 描画プログラムを並列に作っている間は待つだけなので、回数に数えない
            while (c.pre.step()) { if (!c.pre.isWaiting()) n += 1; assert(n < 5000 && Date.now() < until, '準備が終わりません'); }
            return n;
        }
        function go(c, line) {
            c.app.switchLine(line);
            const e = engineOf(c.app, line);
            e.reset();
            e.setPlaying(false);
        }
        /** 画質の設定を退避し、終わったら必ず戻す */
        function runCaseOn(id, cat, title, line, fn) {
            runCase(id, cat, title, function () {
                const a = getApp();
                const sm = a.app.sceneMgr;
                const c = { win: a.win, doc: a.win.document, Z: a.win.ZRM, T: a.win.THREE, app: a.app, ui: a.app.uiCtrl, im: a.app.interactionMgr, sm: sm, pre: sm.preparer, pl: sm.pipeline, S: a.win.localStorage };
                const keep = [QUALITY_KEY, SAFE_KEY].map(function (k) { return [k, c.S.getItem(k)]; });
                const was = c.pl.getQuality();
                go(c, line);
                try { fn(c); } finally {
                    c.im.selectEquipment(null, false);
                    c.pl.setQuality(was);
                    go(c, 'zrm');
                    drain(c);
                    c.ui.goView('overview');
                    sm.update(5);
                    keep.forEach(function (k) { if (k[1] === null) c.S.removeItem(k[0]); else c.S.setItem(k[0], k[1]); });
                }
            });
        }
        const programs = function (c) { return c.sm.renderer.info.programs.length; };
        function shot(c) { for (let i = 0; i < 3; i++) { c.sm.update(0.05); c.sm.render(); } }
        const newPipeline = function (c) { return c.Z.createRenderPipeline(c.sm.renderer, c.sm.scene, c.sm.camera, null); };

        // ============================================================
        // 正常系
        // ============================================================
        runCaseOn('N-229', '正常系(V26 描画の準備)', '5ラインとも、準備の後は、描いても機器を選んでも、描画プログラムが増えないこと', 'zrm', function (c) {
            c.pl.setQuality('standard');
            shot(c);
            LINES.concat(['pltcm']).forEach(function (line) {
                go(c, line);
                assert(c.pre.isActive(), line + ' 準備が始まりません');
                drain(c);
                assert(c.pre.getProgress() === 1 && !c.pre.isActive(), line + ' 準備が終わっていません');
                c.ui.goView('overview');
                c.sm.update(5);
                const n = programs(c);
                shot(c);
                assert(programs(c) - n <= 1, line + ' 描いた時に作られました：' + (programs(c) - n));     // 影の描画用だけは許す
                const m = programs(c);
                c.im.selectEquipment(c.im.getIndexedEquipmentIds()[5], false);
                shot(c);
                c.im.selectEquipment(null, false);
                assert(programs(c) === m, line + ' 機器を選んだ時に作られました：' + (programs(c) - m));
            });
        });

        runCaseOn('N-230', '正常系(V26 画質の変更)', '画質を変えても先に準備し、影の種類を変えず、一度使った画質へ戻る時は作り直さないこと', 'pltcm', function (c) {
            c.pl.setQuality('standard');
            drain(c);
            shot(c);
            const type = c.sm.renderer.shadowMap.type;
            ['high', 'low', 'minimal', 'standard'].forEach(function (q) {
                assert(c.pl.setQuality(q), q + ' へ変えられません');
                drain(c);
                const n = programs(c);
                shot(c);
                // 高画質の合成の2つと、影の描画用は、準備の後に作られてもよい
                assert(programs(c) - n <= (q === 'high' ? 3 : 1), q + ' 描いた時に作られました：' + (programs(c) - n));
                assert(c.sm.renderer.shadowMap.type === type, q + ' で影の種類が変わりました');
            });
            const all = programs(c);
            ['high', 'low', 'standard'].forEach(function (q) {
                c.pl.setQuality(q);
                assert(!c.pre.isActive(), q + ' へ戻る時に、また準備をしています');
                shot(c);
            });
            assert(programs(c) === all, '戻るたびに作り直しています');
        });

        runCaseOn('N-231', '正常系(V26 移動中の描画先)', '視点を動かし始める時・止める時に、描画先の大きさを変えないこと', 'hsm', function (c) {
            c.pl.setQuality('standard');
            const r = c.sm.renderer;
            const own = r.setPixelRatio;
            let calls = 0;
            r.setPixelRatio = function (v) { calls += 1; return own.call(r, v); };
            try {
                for (let k = 0; k < 5; k++) {
                    for (let i = 0; i < 12; i++) c.pl.trackMotion(0.05, true);
                    assert(c.pl.isLite() && c.pl.getMinPartPx() > 3, '重い時に軽くなりません');
                    assert(c.pl.trackMotion(0.05, false) === true && !c.pl.isLite(), '止めた時に戻りません');
                }
                c.pl.applyQuality();
                assert(calls === 0, '描画先を作り直しました：' + calls);
            } finally { delete r.setPixelRatio; if (r.setPixelRatio !== own) r.setPixelRatio = own; }
        });

        runCaseOn('N-232', '正常系(V26 軽い画質の引き継ぎ)', '止まった後に下げた画質を次に開いた時も使い、利用者が選び直したら元へ戻ること', 'zrm', function (c) {
            c.pl.setQuality('high');
            assert(c.S.getItem(SAFE_KEY) === null, '選んだだけで記録が残りました');
            assert(c.pl.lowerQuality() && c.pl.getQuality() === 'standard', '1段下がりません');
            assert(c.S.getItem(QUALITY_KEY) === 'high' && c.S.getItem(SAFE_KEY) === 'standard', '記録が違います');
            const next = newPipeline(c);
            assert(next.getQuality() === 'standard' && next.isTemporary(), '次に開いた時に引き継がれません');
            c.pl.setQuality('low', true);
            assert(c.S.getItem(SAFE_KEY) === 'standard', '再開時の一時的な変更で記録が変わりました');
            c.pl.setQuality('high');
            assert(c.S.getItem(SAFE_KEY) === null && newPipeline(c).getQuality() === 'high' && !newPipeline(c).isTemporary(), '選び直しても元へ戻りません');
        });

        runCaseOn('N-233', '正常系(V26 黒くしない)', '描画先の大きさを変えた直後も黒くならず、案内の札が3Dの画面全体を覆わないこと', 'zrm', function (c) {
            const gl = c.sm.renderer.getContext();
            const px = new Uint8Array(4);
            const bright = function () { gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px[0] + px[1] + px[2]; };
            drain(c);
            c.sm.resize();
            assert(c.sm.isDirty() && bright() > 90, '大きさを変えた直後に黒くなります：' + bright());
            c.sm.render();
            assert(!c.sm.isDirty(), '描いた後も、描き直し待ちのままです');
            ['minimal', 'standard'].forEach(function (q) { c.pl.setQuality(q); assert(bright() > 90, q + ' へ変えた直後に黒くなります'); });
            const cls = c.doc.body.classList;
            [['is-building', 'overlay-building'], ['is-preparing', 'overlay-prepare'], ['is-gpu-lost', 'overlay-gpu']].forEach(function (k) {
                const el = c.doc.querySelector('.' + k[1]);
                cls.add(k[0]);
                const st = c.win.getComputedStyle(el);
                const card = el.querySelector('.stage-card');
                const full = card.offsetWidth * card.offsetHeight / (el.offsetWidth * el.offsetHeight);
                const shown = st.display;
                const bg = st.backgroundColor;
                cls.remove(k[0]);
                assert(shown === 'flex' && /rgba\(0, 0, 0, 0\)|transparent/.test(bg), k[1] + ' が画面全体を塗っています：' + bg);
                assert(full > 0 && full < 0.5, k[1] + ' の札が大きすぎます：' + full.toFixed(2));
                assert(c.win.getComputedStyle(el).display === 'none', k[1] + ' が消えません');
            });
            assert(c.win.getComputedStyle(c.doc.getElementById('viewport-container')).backgroundColor === 'rgb(195, 204, 210)', '絵が出ない間の地の色が違います');
        });

        runCaseOn('N-234', '正常系(V26 部品に触れない)', '準備の前後で、部品の表示・親子・材質・影の描き直しの予約が変わらないこと', 'cgl', function (c) {
            const list = [];
            c.app.cglModel.root.traverse(function (o) { list.push(o); });
            const look = function () { return list.map(function (o) { return [o.visible, o.frustumCulled, o.layers.mask, o.children.length, o.parent ? o.parent.id : 0, o.material && !Array.isArray(o.material) ? [o.material.id, o.material.transparent, o.material.opacity, o.material.side].join('/') : ''].join(); }); };
            c.pre.reset();
            assert(c.pre.start(), '準備が始まりません');
            const before = look();
            const r = c.sm.renderer;
            r.shadowMap.needsUpdate = true;
            const tone = r.toneMapping;
            let last = 0;
            while (c.pre.step(1)) { const p = c.pre.getProgress(); assert(p >= last && p <= 1, '進みが戻りました'); last = p; }
            assert(r.shadowMap.needsUpdate === true && r.toneMapping === tone && r.getRenderTarget() === null, '描画の設定が変わりました');
            const after = look();
            assert(after.every(function (s, i) { return s === before[i]; }), '部品の状態が変わりました');
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCaseOn('E-155', '想定外(V26 不正な値)', '不正な時間・一覧を渡しても例外を出さず、準備が最後まで終わること', 'pltcm', function (c) {
            c.pre.reset();
            c.pre.start();
            BAD.forEach(function (v) { c.pre.step(v); });
            [null, undefined, 'x', 5, [null, {}, 'x', 3]].forEach(function (v) { c.pre.release(v); c.pre.forget(v); });
            drain(c);
            assert(!c.pre.isActive() && c.pre.step() === false && c.pre.getProgress() === 1, '終わっていません');
            assert(Array.isArray(c.Z.listGpu([], [])) && c.Z.listGpu([], []).length === 0, '空の一覧で数が違います');
        });

        runCaseOn('E-156', '想定外(V26 準備の失敗)', '準備の途中で失敗しても画面を止めず、手放す物は手放し、次の描画で絵が出ること', 'zrm', function (c) {
            const r = c.sm.renderer;
            const own = r.compile;
            const err = c.win.console.error;
            const gone = [];
            const junk = [1, 2, 3].map(function (i) { return { dispose: function () { if (i === 2) throw new Error('試験用'); gone.push(i); } }; });
            c.pre.reset();
            c.win.console.error = function () {};
            r.compile = function () { throw new Error('試験用'); };
            try {
                c.pre.start();
                assert(c.pre.step() === false && !c.pre.isActive(), '失敗した後も準備を続けています');
                c.pre.release(junk);
                c.pre.step();
                assert(!c.pre.isActive(), '手放しの失敗で止まりました');
            } finally { delete r.compile; if (r.compile !== own) r.compile = own; c.win.console.error = err; }
            assert(gone.indexOf(1) !== -1 || gone.indexOf(3) !== -1, '残りを手放していません');
            assert(r.getRenderTarget() === null, '描画先が戻っていません');
            const n = r.info.render.frame;
            c.sm.render();
            assert(r.info.render.frame > n && r.info.render.calls > 100, '絵が出ません');
        });

        runCaseOn('E-157', '想定外(V26 記録の書き換え)', '引き継ぐ画質の記録が不正な時・選んだ画質より重い時は使わず、保存できない環境でも動くこと', 'zrm', function (c) {
            c.pl.setQuality('low');
            ['high', 'standard', 'low', '__proto__', 'MINIMAL', '', '<b>', 'x'.repeat(5000)].forEach(function (v) {
                c.S.setItem(SAFE_KEY, v);
                const p = newPipeline(c);
                assert(p.getQuality() === 'low' && !p.isTemporary(), '不正な記録を使いました：' + v.slice(0, 20));
            });
            const P = c.win.Storage.prototype;
            const own = [P.getItem, P.setItem, P.removeItem];
            P.getItem = P.setItem = P.removeItem = function () { throw new Error('試験用'); };
            try {
                assert(newPipeline(c).getQuality() === 'standard', '保存領域が使えない時の画質が違います');
                assert(c.pl.setQuality('standard') && c.pl.lowerQuality() && c.pl.getQuality() === 'low', '保存できないと画質を変えられません');
            } finally { P.getItem = own[0]; P.setItem = own[1]; P.removeItem = own[2]; }
        });

        runCaseOn('E-158', '想定外(V26 連続の切替)', '準備や手放しの途中で次々にラインを替えても、表示中のラインの部品を手放さず、絵が出ること', 'zrm', function (c) {
            for (let i = 0; i < 12; i++) {
                go(c, LINES[(i * 2 + 1) % 5]);
                for (let k = 0; k < i % 4; k++) c.pre.step(1);
            }
            go(c, 'cgl');
            go(c, 'hsm');
            c.pre.step(1);
            go(c, 'cgl');
            drain(c);
            c.ui.goView('overview');
            c.sm.update(5);
            shot(c);
            const info = c.sm.renderer.info;
            const g = info.memory.geometries;
            assert(info.render.calls > 100, '描く部品が足りません：' + info.render.calls);
            c.sm.render();
            assert(info.memory.geometries === g, '表示中の部品を手放していました');
        });

        runCaseOn('E-159', '想定外(V26 準備中の停止)', '準備の途中で描画装置が止まっても、戻った後に最初から準備し直して絵が出ること', 'cgl', function (c) {
            c.pre.reset();
            c.pre.start();
            c.pre.step(1);
            const mid = c.pre.getProgress();
            assert(mid > 0 && mid < 1, '途中の状態を作れません');
            c.sm.restoreGpu();
            assert(c.pre.isActive() && c.pre.getProgress() === 0, '最初からやり直していません');
            drain(c);
            shot(c);
            assert(c.sm.renderer.info.render.calls > 100, '戻った後に絵が出ません');
        });
    };
})(window);
