/**
 * V23 追加テスト：回るリールの視点固定、コイルの追尾、支持 → 拡の順、入側の2段シャーと屑の搬出、
 *                グリッパーの差し込みと正寸・逆寸、合紙の可動ガイド、止まった後の「追う」の復活
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV23Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const ENTRY = [
            { line: 'pltcm', load: 'entry_wb_transfer_load1', thread: 'por_peeler_thread', weld: 'weld_with_looper', refill: 'looper_refill' },
            { line: 'cgl', load: 'load_first', thread: 'thread_first', weld: 'weld', refill: 'refill' }
        ];
        const DT = 1 / 30;
        const BAD = [NaN, Infinity, -Infinity, -9, 1e9, 'x', null, undefined, {}, []];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        const listOf = function (Z, line) { return Z[line === 'zrm' ? 'EQUIPMENT_LIST' : line.toUpperCase() + '_EQUIPMENT_LIST']; };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = engineOf(c.app, line);
            e.reset();
            e.setPlaying(false);
            return { win: c.win, doc: c.win.document, Z: c.win.ZRM, T: c.win.THREE, R: c.win.ZRM.sessionResume, app: c.app, e: e, ui: c.app.uiCtrl, F: c.app.uiCtrl.focus, sm: c.app.sceneMgr, im: c.app.interactionMgr, line: line, m: line === 'zrm' ? c.app.models : c.app[line + 'Model'] };
        }
        const stepBox = function (c) { return c.doc.getElementById('toggle-follow'); };
        const weldBox = function (c) { return c.doc.getElementById('toggle-weld-follow'); };
        function setStepFollow(c, flag) { if (stepBox(c).checked !== flag) stepBox(c).click(); }
        function runCaseOn(id, cat, title, line, fn) {
            runCase(id, cat, title, function () {
                const c = open(line);
                const keep = c.win.sessionStorage.getItem(c.R.KEY);
                try { fn(c); } finally {
                    c.ui.learn.tour.stop();
                    c.ui.setWeldFollow(false);
                    setStepFollow(c, false);
                    c.F.stop();
                    c.app.simEngine.setReelWinding('ltr', 'sleeve');
                    c.app.simEngine.setReelWinding('rtr', 'gripper');
                    c.app.simEngine.setInterleave(true);
                    LINES.forEach(function (l) { const e = engineOf(c.app, l); if (e) { e.reset(); e.setPlaying(false); } });
                    c.app.switchLine('zrm');
                    c.ui.goView('overview');
                    c.sm.update(5);
                    if (keep === null) c.win.sessionStorage.removeItem(c.R.KEY); else c.win.sessionStorage.setItem(c.R.KEY, keep);
                }
            });
        }
        /** アプリの1コマ分（描画だけを除く） */
        function tick(c, sec) {
            for (let t = 0; t < sec - 1e-9; t += DT) { c.e.update(DT); c.ui.updateFollow(DT); c.sm.update(DT); }
        }
        const stepOf = function (c, type) { return c.e.state.steps.find(function (q) { return q.type === type; }); };
        function pose(c, type, sec, cyc) {
            const s = c.e.state;
            s.cycleCount = cyc || 0;
            s.stepIndex = s.steps.findIndex(function (q) { return q.type === type; });
            assert(s.stepIndex >= 0, '工程がありません: ' + type);
            s.stepElapsed = Math.min(sec, s.steps[s.stepIndex].durationSec - 1e-4);
            c.e.clearManualOverrides();
        }
        /** 関数の呼び出しを記録しながら fn を行い、必ず元へ戻す */
        function spy(o, name, seen, fn) {
            const real = o[name];
            o[name] = function () { seen.apply(null, arguments); return real.apply(o, arguments); };
            try { fn(); } finally { o[name] = real; }
        }
        const firstAt = function (rows, ok) { const r = rows.find(ok); return r ? r.t : -1; };

        // ============================================================
        // 正常系：追う視点
        // ============================================================
        runCaseOn('N-195', '正常系(V23 追う視点)', '回るリールを映している間は、運転中でもカメラが完全に止まっていること', 'zrm', function (c0) {
            let n = 0;
            const left = new Set(c0.Z.FOCUS_SPIN);
            ['zrm', 'pltcm', 'cgl', 'hsm'].forEach(function (line) {
                const c = open(line);
                const ids = listOf(c.Z, line).map(function (q) { return q.id; }).filter(function (id) { return c.Z.FOCUS_SPIN.indexOf(id) >= 0; });
                assert(ids.length > 0, line + ' に回る機器の指定がありません');
                pose(c, { zrm: 'rolling', pltcm: 'steady_and_prep2', cgl: 'steady', hsm: 'coil' }[line], 6, 1);
                c.e.setPlaying(true);
                ids.forEach(function (id) {
                    left.delete(id);
                    assert(c.F.play([{ id: id, at: 0 }], true) === true, id + ' を映せません');
                    for (let i = 0; i < 300 && !(c.F.getState().settled && c.F.getState().id === id); i++) tick(c, DT);
                    assert(c.F.getState().settled, id + ' への移動が終わりません');
                    tick(c, 0.2);
                    const p = c.sm.camera.position.clone();
                    const g = c.sm.controls.target.clone();
                    for (let i = 0; i < 90; i++) {
                        tick(c, DT);
                        assert(c.sm.camera.position.distanceTo(p) < 1e-6 && c.sm.controls.target.distanceTo(g) < 1e-6, id + ' で視点が動きました');
                    }
                    c.F.stop();
                    n++;
                });
            });
            assert(left.size === 0 && n === c0.Z.FOCUS_SPIN.length, 'どのラインにも無い機器が指定されています：' + Array.from(left).join());
        });

        runCaseOn('N-196', '正常系(V23 追う視点)', 'PORへの装入で、上がったコイルに注目点の高さが合い、渡した後は空の台車に釣られないこと', 'pltcm', function (c0) {
            [['pltcm', 'entry_wb_transfer_load1', 'pltcm_entry_cars'], ['cgl', 'load_first', 'cgl_entry_cars'], ['zrm', 'loading', 'entry_coil_car']].forEach(function (k) {
                const c = open(k[0]);
                const D = stepOf(c, k[1]).durationSec;
                pose(c, k[1], 0, 0);
                c.e.setPlaying(true);
                assert(c.F.play([{ id: k[2], at: 0, up: 1.2 }], true) === true, k[2] + ' を追えません');
                let seen = 0;
                let worst = 0;
                let high = 0;
                const p = new c.T.Vector3();
                for (let t = 0; t < D - 0.5; t += DT) {
                    tick(c, DT);
                    const s = c.F.getState();
                    const q = c.Z.focusCoils(k[0], k[2], c.m).filter(function (o) { return o.loaded; });
                    if (!s.coil || !q.length) continue;
                    // リールへ挿入している間（上がり終えて、横へ動いている間）の、追っているコイルとの差
                    const near = q.map(function (o) { return o.mesh.getWorldPosition(new c.T.Vector3()); }).sort(function (a, b) { return p.fromArray(s.spot).distanceTo(a) - p.distanceTo(b); })[0];
                    high = Math.max(high, near.y);
                    if (Math.abs(near.z) > 2.5) continue;
                    seen++;
                    worst = Math.max(worst, Math.abs(near.y - s.spot[1]));
                }
                assert(seen > 40, k[0] + ' コイルを追っていません：' + seen);
                assert(worst < 0.25, k[0] + ' 注目点の高さがコイルとずれています：' + worst.toFixed(2) + ' m（コイルの最高 ' + high.toFixed(2) + '）');
                c.F.stop();
            });
        });

        // ============================================================
        // 正常系：リールへの装入
        // ============================================================
        runCaseOn('N-197', '正常系(V23 装入)', '先端支持が閉じてからドラムを拡げ、拡げ終えてから受け台を下げ、下げ終えてから台車が戻ること', 'zrm', function (c0) {
            const kit = c0.Z.sequenceKit;
            const rows = [];
            for (let t = 0; t <= 1.00001; t += 0.005) { const r = kit.loadReel(t, 0, 1, 0.4); rows.push({ t: t, s: r.support, e: r.expand, lift: r.car[1], pos: r.car[0], on: r.reel }); }
            const on = firstAt(rows, function (r) { return r.on; });
            const s1 = firstAt(rows, function (r) { return r.on && r.s >= 1; });
            const e0 = firstAt(rows, function (r) { return r.e > 0; });
            const e1 = firstAt(rows, function (r) { return r.e >= 1; });
            const d0 = firstAt(rows, function (r) { return r.t > on && r.lift < 0.999; });
            const b0 = firstAt(rows, function (r) { return r.t > on && r.pos < 0.999; });
            assert(on < s1 && s1 <= e0 && e0 < e1 && e1 <= d0 && d0 < b0, '順番が違います：' + [on, s1, e0, e1, d0, b0].map(function (v) { return v.toFixed(3); }).join(' → '));
            // 実際のモデルへ渡る値
            ENTRY.forEach(function (k) {
                const c = open(k.line);
                const D = stepOf(c, k.load).durationSec;
                const log = [];
                let sup = 0;
                spy(c.m.por1Ctrl, 'setSupport', function (v) { sup = v; }, function () {
                    spy(c.m.por1Ctrl, 'setExpand', function (v) { log.push({ s: sup, e: v }); }, function () { for (let t = 0; t < D; t += 0.1) pose(c, k.load, t, 0); });
                });
                assert(log.some(function (r) { return r.e > 0.99; }) && log.some(function (r) { return r.s < 0.01; }), k.line + ' 動いていません');
                assert(log.every(function (r) { return !(r.e > 0.01) || r.s > 0.99; }), k.line + ' 先端支持が閉じる前に、ドラムを拡げています');
            });
            const z = open('zrm');
            const por = z.m.entryAndReels.porReel;
            const D = stepOf(z, 'loading').durationSec;
            const log = [];
            let gate = 1;
            spy(por, 'setOutboardOpen', function (v) { gate = v; }, function () {
                spy(por, 'setExpand', function (v) { log.push({ g: gate, e: v }); }, function () { for (let t = 0; t < D; t += 0.1) pose(z, 'loading', t, 0); });
            });
            assert(log.some(function (r) { return r.e > 0.99; }) && log.some(function (r) { return r.g > 0.99; }), 'ZRM が動いていません');
            assert(log.every(function (r) { return !(r.e > 0.01) || r.g < 0.01; }), 'ZRM 先端支持が閉じる前に、ドラムを拡げています');
        });

        // ============================================================
        // 正常系：入側の2段シャー
        // ============================================================
        runCaseOn('N-198', '正常系(V23 2段シャー)', '上下のシャーが同じ位置に縦に並び、上パスはPORが上流にあって、プロセッサーからシャーまでが長いこと', 'pltcm', function (c0) {
            const X = new c0.T.Box3();
            ENTRY.forEach(function (k) {
                const c = open(k.line);
                const L = c.Z[k.line.toUpperCase() + '_LAYOUT'];
                const E = L.ENTRY_LINE;
                assert(Math.abs(c.m.shear1.x - c.m.shear2.x) < 1e-9, k.line + ' シャーが流れ方向にずれています');
                assert(c.m.shear1.pass - c.m.shear2.pass > 1.5, k.line + ' シャーが縦に重なっていません');
                assert(L.POR2.x - L.POR1.x > 4, k.line + ' 上パスのPORが十分に上流にありません');
                const up = E.SHEAR_X - E.LEVELER1_X;
                const low = E.SHEAR_X - E.LEVELER2_X;
                assert(up > low * 2 && low > 0, k.line + ' プロセッサーからシャーまで、上パスが長くありません：' + up + ' / ' + low);
                // 実際の部品：上下のどちらも、刃の位置の近くにある
                const ids = listOf(c.Z, k.line).map(function (q) { return q.id; }).filter(function (id) { return id === 'cgl_entry_shear' || /^pltcm_shear[12]$/.test(id); });
                assert(ids.length === (k.line === 'cgl' ? 1 : 2), k.line + ' 入側シャーの機器がありません：' + ids.join());
                ids.forEach(function (id) {
                    X.makeEmpty();
                    c.im.getMeshes(id).forEach(function (m) { X.expandByObject(m); });
                    assert(X.min.x > E.SHEAR_X - 1.6 && X.max.x < E.SHEAR_X + 1.8, k.line + ' ' + id + ' が刃の位置から離れています：' + X.min.x.toFixed(2) + '〜' + X.max.x.toFixed(2));
                });
            });
        });

        runCaseOn('N-199', '正常系(V23 2段シャー)', '先端・尾端とも、1本ごとに2回以上切り、切る間は板が止まっていること', 'pltcm', function (c0) {
            const P = c0.Z.entryPayoff;
            assert(P.CUTS >= 2 && Math.abs(P.CROP - P.CUTS * P.PIECE) < 1e-9, '切る回数と長さが合いません');
            ENTRY.forEach(function (k) {
                const c = open(k.line);
                /** 刃が下りきった回数を、レーンごとに数える */
                const count = function (type, cyc, from) {
                    const n = [0, 0];
                    const was = [0, 0];
                    const D = stepOf(c, type).durationSec;
                    [0, 1].forEach(function (i) {
                        spy(c.m[i ? 'shear2' : 'shear1'], 'setCut', function (v) { if (v > 0.9 && was[i] <= 0.9) n[i]++; was[i] = v; }, function () {
                            for (let t = from || 0; t < D; t += 0.05) pose(c, type, t, cyc);
                        });
                    });
                    return n;
                };
                assert(count(k.thread, 0)[0] === 2, k.line + ' 初回の先端を2回切っていません：' + count(k.thread, 0)[0]);
                [0, 1].forEach(function (cyc) {
                    const w = count(k.weld, cyc)[cyc];
                    const r = count(k.refill, cyc)[cyc];
                    assert(w + r === 4 && w >= 2, k.line + ' ' + (cyc + 1) + '本目の尾端と、次の先端を2回ずつ切っていません：' + w + ' + ' + r);
                });
            });
        });

        runCaseOn('N-200', '正常系(V23 屑の搬出)', '切れ端が、落とし板 → ガイド → ベルトコンベヤ → スクラップバケットの順に、飛ばずに運ばれること', 'pltcm', function (c0) {
            const Z = c0.Z;
            [[3.60, true, ['fall', 'guide', 'belt', 'bucket']], [1.35, false, ['fall', 'belt', 'bucket']]].forEach(function (q) {
                const order = [];
                let was = null;
                let s = 0;
                for (; s < 12; s += 0.01) {
                    const p = Z.entryScrapPose(s, q[0], q[1]);
                    if (!p) break;
                    if (order[order.length - 1] !== p.where) order.push(p.where);
                    if (was) assert(Math.hypot(p.y - was.y, p.z - was.z) < 0.09, '切れ端が飛びました：' + s.toFixed(2) + '秒 ' + p.where);
                    assert(p.z <= (was ? was.z : 0) + 1e-9, '切れ端が操作側へ戻っています');
                    was = p;
                }
                assert(order.join() === q[2].join(), '運ばれる順が違います：' + order.join());
                assert(s < 7 && Math.abs(was.z - Z.ENTRY_SCRAP.BUCKET_Z) < 0.1, 'バケットまで届いていません：' + s.toFixed(2) + '秒 z=' + was.z.toFixed(2));
            });
            ENTRY.forEach(function (k) {
                const c = open(k.line);
                const got = new Set();
                let most = 0;
                for (let t = 0; t < stepOf(c, k.thread).durationSec; t += 0.1) {
                    pose(c, k.thread, t, 0);
                    const list = c.m.shear1.getScrap();
                    most = Math.max(most, list.length);
                    list.forEach(function (p) { got.add(p.where); });
                    if (list.some(function (p) { return p.where === 'fall'; })) assert(c.m.shear1.getFlap() > 0.6, k.line + ' 落とし板が閉じたまま、切れ端が落ちています');
                }
                assert(['fall', 'guide', 'belt', 'bucket'].every(function (w) { return got.has(w); }) && most >= 2, k.line + ' 2枚の切れ端が流れません：' + Array.from(got).join() + ' / ' + most);
            });
        });

        // ============================================================
        // 正常系：グリッパー
        // ============================================================
        runCaseOn('N-201', '正常系(V23 グリッパー)', '差し込み → 把持 → たわみ → 正寸 → 逆寸 → 巻取りの順で、板の長さとリールの回転が食い違わないこと', 'zrm', function (c) {
            const Z = c.Z;
            const G = Z.ZRM_GRIP;
            const h = 0.001;
            let fed = 0;
            let reel = 0;
            let fwd = 0;
            let rev = 0;
            const words = [];
            for (let s = 0; s <= G.SEC; s += h) {
                const p = Z.zrmGripPose(s + h / 2);
                fed += p.feed * h;
                reel += p.reel * h;
                if (p.clamp > 0) assert(p.insert > 0.999, '差し込みきる前に、つかんでいます');
                if (p.slack > 1e-6 || Math.abs(p.reel) > 1e-9) assert(p.clamp > 0.999, 'つかむ前に、たわませたり回したりしています');
                if (p.reel < -1e-9) { rev++; assert(fwd > 0, '正寸より先に逆寸をしています'); } else if (p.reel > 1e-9 && !rev) fwd++;
                assert(Math.abs(p.wound - reel) < 5e-4, 'リールの回転と巻き取った長さが違います');
                // V24 溝は上側から下側へ回るので、「デフロールから溝の口まで張った長さ＋たわみ」が、送った長さだけ増える
                if (p.clamp > 0.999 && p.slack > 1e-6) {
                    const run = Z.zrmGripRun(Z.zrmGripLead(1), { insert: 0, slack: 0, turned: p.wound });
                    assert(Math.abs(fed - G.SLOT.LEN - (run.len - Z.zrmGripLead(1).len) - p.slack) < 2e-3, '送った長さ＝溝までの長さの増えた分＋たわみ になっていません：' + s.toFixed(2));
                }
                if (words[words.length - 1] !== p.text) words.push(p.text);
            }
            assert(fwd > 100 && rev > 100 && words.length === 7, '正寸・逆寸がありません：' + words.length);
            assert(Math.abs(reel - (G.lowAngle() - G.START) * (c.Z.ZRM_LAYOUT.MANDREL_R + G.SEAT)) < 1e-3 && Z.zrmGripPose(G.SEC).slack < 1e-6, '巻き始める時に、たわみが残っています');
        });

        runCaseOn('N-202', '正常系(V23 グリッパー)', '左右の方式のどの組合せでも、グリッパー方式の側だけに確認の動きがあり、説明文に正寸・逆寸が出ること', 'zrm', function (c) {
            const SEC = c.Z.ZRM_GRIP.SEC;
            const er = c.m.entryAndReels;
            const text = c.doc.getElementById('stage-label');
            const base = {};
            [['sleeve', 'sleeve'], ['sleeve', 'gripper'], ['gripper', 'sleeve'], ['gripper', 'gripper']].forEach(function (w) {
                c.e.setReelWinding('ltr', w[0]);
                c.e.setReelWinding('rtr', w[1]);
                [['threading', 'rtr', w[1]], ['tail_transfer', 'ltr', w[0]], ['rewind', 'ltr', w[0]]].forEach(function (k) {
                    const at = w.join('/') + ' ' + k[0] + ' ';
                    const step = stepOf(c, k[0]);
                    if (!step) { assert(k[0] === 'rewind' && w[1] === 'sleeve', at + '工程がありません'); return; }      // 右がスリーブなら、リワインドはしない
                    const grip = k[2] === 'gripper';
                    if (!grip) base[k[0]] = step.durationSec;
                    assert((step.gripSec || 0) === (grip ? SEC : 0), at + '確認の時間が違います：' + step.gripSec);
                    if (grip && base[k[0]]) assert(Math.abs(step.durationSec - base[k[0]] - SEC) < 4, at + '工程の長さが違います：' + step.durationSec + ' / ' + base[k[0]]);
                    const drum = er[k[1] + 'Reel'].drumGroup.rotation;
                    const say = [];
                    let turn = [9, -9];
                    let was = null;
                    for (let t = step.gripAt - 0.5; t < step.gripAt + SEC + 0.5; t += 0.05) {
                        pose(c, k[0], t, 0);
                        c.ui.updateUI();
                        const note = c.e.state.telemetry.note;
                        if (note) assert(text.textContent === note, at + '説明文に出ていません');
                        if (note && say[say.length - 1] !== note) say.push(note);
                        if (/寸：/.test(note)) { if (was !== null) turn = [Math.min(turn[0], drum.z - was), Math.max(turn[1], drum.z - was)]; was = drum.z; } else was = null;
                    }
                    if (grip) {
                        assert(say.length === 7 && /正寸/.test(say[3]) && /逆寸/.test(say[4]), at + '確認の順が違います：' + say.join(' / '));
                        assert(turn[0] < -1e-4 && turn[1] > 1e-4, at + 'リールが両方向へ回っていません');
                    } else assert(!say.length, at + 'スリーブ方式なのに、グリッパーの確認が出ています');
                });
            });
        });

        runCaseOn('N-207', '正常系(V23 グリッパー)', '巻き始めの1周は次の層に隠れてから消え、グリッパー方式のどの工程の終わりでも、次の工程で板の形が飛ばないこと', 'zrm', function (c) {
            const cs = c.m.coilAndStrip;
            c.e.setReelWinding('ltr', 'gripper');
            [['threading', 'segDefRToRtr', 'rtrCoil'], ['tail_transfer', 'segLtrToDefL', 'ltrCoil'], ['rewind', 'segLtrToDefL', 'ltrCoil']].forEach(function (k) {
                const step = stepOf(c, k[0]);
                const box = function () { return new c.T.Box3().setFromObject(cs[k[1]].mesh); };
                const gap = function (a, b) { return Math.max(a.min.distanceTo(b.min), a.max.distanceTo(b.max)); };
                let was = null;
                for (let t = step.gripAt; t < step.gripAt + c.Z.ZRM_GRIP.SEC + 6; t += 0.05) {
                    pose(c, k[0], t, 0);
                    const b = box();
                    if (was) assert(gap(b, was) < 0.12, k[0] + ' ' + t.toFixed(2) + '秒で、板の形が飛びました：' + gap(b, was).toFixed(3));
                    was = b;
                }
                if (k[0] === 'rewind') return;
                pose(c, k[0], 1e3, 0);
                const end = box();
                c.e.state.stepIndex += 1;
                c.e.state.stepElapsed = 0;
                c.e.clearManualOverrides();
                assert(gap(end, box()) < 0.05 && cs[k[2]].getRadius() > 0.26, k[0] + ' の終わりで、板の形が飛びました：' + gap(end, box()).toFixed(3));
            });
        });

        // ============================================================
        // 正常系：合紙の可動ガイド
        // ============================================================
        runCaseOn('N-203', '正常系(V23 合紙ガイド)', '紙が、可動ガイドのロールを通って、板とコイルのすき間へ入り、コイルにも板にも食い込まないこと', 'zrm', function (c) {
            const Z = c.Z;
            const L = Z.ZRM_LAYOUT;
            const N = Z.ZRM_PAPER_NOSE;
            const d = L.DEFLECTOR_R + L.STRIP_HT;
            ['ltr', 'rtr'].forEach(function (side) {
                const s = c.m.interleave.sides[side];
                const sx = side === 'ltr' ? -1 : 1;
                for (let r = 0.265; r <= L.COIL_R + 0.001; r += 0.041) {
                    const at = side + ' コイル半径 ' + r.toFixed(2) + ' ';
                    const run = Z.circleTangent(Z.stripRoll(L.DEFLECTOR_X, L.PASS_Y - d, d, -1), Z.stripRoll(L.RTR_X, L.TR_Y, r, 1));
                    const dx = run.q[0] - run.p[0];
                    const dy = run.q[1] - run.p[1];
                    const over = function (p) { return (dx * (p[1] - run.p[1]) - dy * (p[0] - run.p[0])) / Math.hypot(dx, dy); };       // 板からコイル側への距離
                    s.setPose({ remain: 0.8, web: 1, swap: null }, r);
                    assert(s.isWebVisible() && s.getNose().k === 1, at + '紙かガイドが出ていません');
                    const pts = s.getWebPoints().map(function (p) { return [sx * p[0], p[1]]; });
                    const tip = s.getNose().tip;
                    const nip = pts.reduce(function (a, p) { return Math.min(a, Math.hypot(p[0] - run.q[0], p[1] - run.q[1])); }, 9);
                    assert(nip < 0.12, at + '紙が、板とコイルのすき間へ届いていません：' + nip.toFixed(3));
                    assert(pts.every(function (p) { return Math.hypot(p[0] - L.RTR_X, p[1] - L.TR_Y) > r - 0.002; }), at + '紙がコイルに食い込んでいます');
                    assert(Math.min.apply(null, pts.map(function (p) { return Math.abs(Math.hypot(p[0] - sx * tip[0], p[1] - tip[1]) - N.ROLL_R); })) < 0.01, at + '紙がガイドのロールを通っていません');
                    assert(pts.every(function (p) { return p[1] > run.p[1] || over(p) > -0.004; }), at + '紙が板を突き抜けています');
                    // 案内板：待機位置から下りる間も、コイルと板に触れない
                    for (let k = 0; k <= 1.001; k += 0.1) {
                        s.setPose({ remain: 0.8, web: k * 0.4, swap: null }, r);
                        const n = s.getNose();
                        const a = sx * n.turn - Math.PI / 2;
                        for (let i = 0; i <= 10; i++) {
                            const p = [sx * n.tip[0] + Math.cos(a) * N.PLATE * i / 10, n.tip[1] + Math.sin(a) * N.PLATE * i / 10];
                            assert(Math.hypot(p[0] - L.RTR_X, p[1] - L.TR_Y) > r && over(p) > 0.05, at + '案内板が触れています：' + k.toFixed(1));
                        }
                    }
                }
            });
        });

        runCaseOn('N-204', '正常系(V23 合紙ガイド)', '圧延中は両側で紙を渡し、通板中と、合紙を使わない設定では、ガイドが待機していること', 'zrm', function (c) {
            const S = c.m.interleave.sides;
            pose(c, 'rolling', 8, 0);
            assert(S.rtr.getNose().k === 1 && S.rtr.isWebVisible(), '巻き取る側のガイドが下りていません');
            pose(c, 'threading', 20, 0);
            assert(S.rtr.getNose().k === 0 && !S.rtr.isWebVisible(), '通板中に、ガイドが待機していません');
            c.e.setInterleave(false);
            c.e.state.steps.forEach(function (st, i) {
                c.e.state.stepIndex = i;
                [0.1, 0.5, 0.9].forEach(function (k) {
                    c.e.state.stepElapsed = st.durationSec * k;
                    c.e.clearManualOverrides();
                    ['ltr', 'rtr'].forEach(function (q) { assert(S[q].getNose().k === 0 && !S[q].isWebVisible(), '使わない設定で、ガイドか紙が出ています：' + st.type); });
                });
            });
        });

        // ============================================================
        // 正常系：止まった後の再開・薄く見せる機器
        // ============================================================
        runCaseOn('N-205', '正常系(V23 追うの復活)', '止まった後の再開で、「工程を追う」「溶接点を追う」のチェックと視点の追従が、元どおりに続くこと', 'zrm', function (c0) {
            [['zrm', 'step', 'loading'], ['pltcm', 'step', 'looper_refill'], ['pltcm', 'weld', 'leveler_change'], ['cgl', 'weld', 'traverse'], ['hsm', 'step', 'extract'], ['cgl', null, 'steady']].forEach(function (k) {
                const c = open(k[0]);
                const at = k.join(' ') + '：';
                pose(c, k[2], 1, 1);
                c.ui.setWeldFollow(k[1] === 'weld');
                setStepFollow(c, k[1] === 'step');
                c.e.setPlaying(true);
                tick(c, 1);
                c.app.saveRecord();
                assert(c.R.load().follow === k[1], at + '記録が違います：' + c.R.load().follow);
                // 読み直した直後と同じ状態
                c.ui.setWeldFollow(false);
                setStepFollow(c, false);
                c.F.stop();
                c.e.reset();
                c.app.switchLine(k[0] === 'zrm' ? 'pltcm' : 'zrm');
                assert(c.app.resume(c.R.load()) === true && c.app.getActiveLineId() === k[0], at + '再開できません');
                assert(stepBox(c).checked === (k[1] === 'step') && weldBox(c).checked === (k[1] === 'weld'), at + 'チェックが戻りません');
                assert(c.ui.isWeldFollow() === (k[1] === 'weld') && c.F.isOn() === (k[1] === 'step'), at + '追従が戻りません');
                if (k[1]) {
                    const p = c.sm.camera.position.clone();
                    c.e.setPlaying(true);
                    tick(c, 6);
                    assert(c.sm.camera.position.distanceTo(p) > 0.05, at + '視点が付いていきません');
                }
            });
        });

        runCaseOn('N-206', '正常系(V23 追う視点)', 'グリッパーを見せる間だけ先端支持を薄くし、次の場面・手動操作・停止で元へ戻すこと', 'zrm', function (c) {
            const look = function (id) { return c.im.getMeshes(id).map(function (m) { return m.material.uuid; }).join(); };
            const run = function (type, id, winding) {
                c.e.setReelWinding('ltr', winding);
                const solid = look(id);
                const list = c.Z.focusShots.step('zrm', type, 0, winding === 'gripper');
                const i = list.findIndex(function (s) { return s.ghost; });
                assert(i > 0 && i < list.length - 1 && list[i].ghost.join() === id, type + ' に、薄く見せる場面がありません');
                assert(c.F.play(list, true) === true, type + ' を追えません');
                const go = function (p) { for (let n = 0; n < 150; n++) { c.F.update(DT, p, true); c.sm.update(DT); } };
                go(list[i].at + 0.01);
                assert(c.F.getState().index === i && look(id) !== solid, type + ' で、先端支持が薄くなりません');
                go(list[i + 1].at + 0.01);
                assert(look(id) === solid, type + ' の次の場面で、元へ戻りません');
                c.F.play(list, true);
                go(list[i].at + 0.01);
                c.F.stop();
                assert(look(id) === solid, type + ' で追うのをやめても、薄いままです');
            };
            run('threading', 'rtr_outboard', 'sleeve');
            run('tail_transfer', 'ltr_outboard', 'gripper');
            run('rewind', 'ltr_outboard', 'gripper');
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCaseOn('E-137', '想定外(V23 グリッパー)', '不正な時刻・長さを渡しても、姿勢と板の形が数のままで、範囲を出ないこと', 'zrm', function (c) {
            const Z = c.Z;
            BAD.concat(['3', true]).forEach(function (v) {
                const p = Z.zrmGripPose(v);
                assert([p.insert, p.clamp, p.slack, p.wound, p.feed, p.reel].every(isFinite) && p.insert >= 0 && p.insert <= 1 && p.slack >= 0 && p.slack <= 0.13, '姿勢が壊れました：' + String(v));
                [{ durationSec: 20 }, { durationSec: 20, gripAt: 5, gripSec: 6.3 }, { durationSec: 20, gripAt: 5, gripSec: v }].forEach(function (s) {
                    const t = Z.zrmGripTime(s, v);
                    assert(isFinite(t.sec) && t.sec >= 0 && (t.grip === null || isFinite(t.grip)), '時間割が壊れました：' + String(v));
                });
            });
            [BAD[0], -1, 0, 0.05, 1e6].forEach(function (v) {
                const run = { pts: [[4, 2], [5, 2], [6.4, 0.5]], len: 1 + Math.hypot(1.4, 1.5), sg: 1, s: 8, end: [6.4, 0.5] };
                const r = Z.zrmGripRun(run, { insert: 1, slack: 0.02, turned: v });
                assert(r.pts.length > 2 && r.pts.length < 90 && r.pts.every(function (p) { return isFinite(p[0]) && isFinite(p[1]); }) && isFinite(r.len), '板の形が壊れました：' + v);
            });
        });

        runCaseOn('E-138', '想定外(V23 2段シャー)', '切れ端・刃・落とし板へ不正な値を渡しても、例外を出さず、描かないか範囲内に収まること', 'pltcm', function (c0) {
            BAD.forEach(function (v) { const p = c0.Z.entryScrapPose(v, 3.6, true); assert(p === null || (isFinite(p.y) && isFinite(p.z)), '場所が壊れました：' + String(v)); });
            ENTRY.forEach(function (k) {
                const c = open(k.line);
                [c.m.shear1, c.m.shear2].forEach(function (s) {
                    BAD.forEach(function (v) {
                        s.setScrap(v);
                        s.setScrap([v, { c: v, len: v, s: v }, { c: 0, len: 0.3, s: v }, { c: 0, len: v, s: 1 }]);
                        s.getScrap().forEach(function (p) { assert([p.x, p.y, p.z, p.len].every(function (q) { return typeof q === 'number' && isFinite(q); }), k.line + ' 切れ端が壊れました：' + String(v)); });
                        s.setCut(v);
                        s.setFlap(v);
                        assert(s.getFlap() >= 0 && s.getFlap() <= 1, k.line + ' 落とし板が範囲を出ました：' + String(v));
                    });
                    s.setScrap(Array(200).fill({ c: 0, len: 0.3, s: 1 }));
                    assert(s.getScrap().length <= 6, k.line + ' 切れ端が増えすぎます');
                    s.setScrap([]);
                });
            });
        });

        runCaseOn('E-139', '想定外(V23 追うの復活)', '記録の「追う」が書き換えられていても無視し、溶接点の無いラインでは追い始めないこと', 'steel', function (c) {
            const good = function () { c.app.saveRecord(); return JSON.parse(c.win.sessionStorage.getItem(c.R.KEY)); };
            BAD.concat(['STEP', '__proto__', '<img src=x>', ['step'], { toString: function () { return 'step'; } }]).forEach(function (v) {
                const r = good();
                r.follow = v;
                c.win.sessionStorage.setItem(c.R.KEY, JSON.stringify(r));
                const q = c.R.load();
                assert(q && q.follow === null, '不正な「追う」を受け付けました：' + String(v));
                assert(c.ui.restoreFollow(v) === false && !c.F.isOn() && !stepBox(c).checked, '不正な値で追い始めました：' + String(v));
            });
            assert(c.ui.restoreFollow('weld') === false && !c.ui.isWeldFollow() && !weldBox(c).checked, '溶接点の無いラインで、溶接点を追い始めました');
            // 見学の途中では、見学の視点を優先する
            c.ui.learn.tour.start('steel');
            assert(c.ui.restoreFollow('step') === false && !stepBox(c).checked, '見学の視点を横取りしました');
        });

        runCaseOn('E-140', '想定外(V23 追う視点)', '薄く見せる機器の指定が不正でも、例外を出さず、ほかの機器の見え方を変えないこと', 'zrm', function (c) {
            const look = function () { return c.im.getMeshes('rtr_outboard').concat(c.im.getMeshes('por')).map(function (m) { return m.material.uuid; }).join(); };
            const solid = look();
            BAD.concat([['__proto__', 'constructor', 'toString', null, 3, {}], ['無い機器']]).forEach(function (v) { c.im.setGhost(v); assert(look() === solid, '見え方が変わりました：' + String(v)); });
            c.im.setGhost(['rtr_outboard']);
            c.im.selectEquipment('por', false);
            c.im.selectEquipment(null, false);
            c.im.setGhost(null);
            assert(look() === solid, '機器を選んだ後に、元へ戻りません');
        });

        runCaseOn('E-141', '想定外(V23 追う視点)', '無いライン・機器・模型でコイルを探しても空が返り、追っているコイルが急に消えても視点が飛ばないこと', 'pltcm', function (c) {
            const Z = c.Z;
            BAD.concat(['__proto__', 'constructor', 'zrm']).forEach(function (v) {
                assert(Z.focusCoils(v, 'pltcm_entry_cars', c.m).length === 0 && Z.focusCoils('pltcm', v, c.m).length === 0, '無い物でコイルが返りました：' + String(v));
            });
            assert(Z.focusCoils('pltcm', 'pltcm_entry_cars', null).length === 0, '模型が無いのに、コイルが返りました');
            pose(c, 'entry_wb_transfer_load1', 0, 0);
            c.e.setPlaying(true);
            c.F.play([{ id: 'pltcm_entry_cars', at: 0, up: 1.2 }], true);
            for (let i = 0; i < 900 && !(c.F.getState().coil && c.F.getState().settled); i++) tick(c, DT);
            assert(c.F.getState().coil, 'コイルを追い始めません');
            c.e.setPlaying(false);
            c.m.carCoils.forEach(function (q) { q.setRadius(0); });
            for (let i = 0; i < 90; i++) {
                const p = c.sm.camera.position.clone();
                c.F.update(DT, 0, true);
                assert(c.sm.camera.position.distanceTo(p) < 0.6 && isFinite(c.sm.camera.position.x), 'コイルが消えた時に視点が飛びました');
            }
        });

        runCaseOn('E-142', '想定外(V23 合紙ガイド)', '不正なコイル径・残量・進みを渡しても、ガイドと紙が数のままであること', 'zrm', function (c) {
            ['ltr', 'rtr'].forEach(function (side) {
                const s = c.m.interleave.sides[side];
                BAD.concat([0, 0.2, 0.201, 5]).forEach(function (v) {
                    [[{ remain: 0.5, web: 1, swap: null }, v], [{ remain: v, web: v, swap: v }, 0.6], [v, v]].forEach(function (q) {
                        s.setPose(q[0], q[1]);
                        const n = s.getNose();
                        assert(isFinite(n.k) && n.tip.every(isFinite) && isFinite(n.turn), side + ' ガイドが壊れました：' + String(v));
                        if (s.isWebVisible()) assert(s.getWebPoints().every(function (p) { return isFinite(p[0]) && isFinite(p[1]); }), side + ' 紙が壊れました：' + String(v));
                    });
                });
            });
        });

        runCaseOn('E-143', '想定外(V23 装入)', '装入の区間が0秒・逆向き・範囲外でも、支える前に拡げたり、受け台を下げたりしないこと', 'zrm', function (c) {
            const f = c.Z.sequenceKit.loadReel;
            [[0, 1], [0.2, 0.2], [0.8, 0.2], [-1, 3]].forEach(function (q) {
                for (let t = -0.5; t <= 1.5; t += 0.01) {
                    const r = f(t, q[0], q[1], 0);
                    if (isNaN(r.expand)) continue;
                    assert(r.expand <= 0.001 || r.support > 0.999, '支える前に拡げています：' + q.join() + ' ' + t.toFixed(2));
                    assert(!r.reel || r.car[1] > 0.999 || r.expand > 0.999, '拡げる前に、受け台を下げています：' + q.join() + ' ' + t.toFixed(2));
                }
            });
        });
    };
})(window);
