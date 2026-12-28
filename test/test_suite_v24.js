/**
 * V24 追加テスト：ZRMのグリッパー（上側の溝・上へのたわみ・下巻き・コイルの段差）、口出しの向き（右斜め上）、
 *                CGLの3種類のカット（分割・オフゲージ・サンプル）とサンプル検査台、入側から順に追う「工程を追う」
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV24Tests = function (runCase, assert, getApp) {
        const DT = 1 / 30;
        const BAD = [NaN, Infinity, -Infinity, -9, 1e9, 'x', null, undefined, {}, []];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = engineOf(c.app, line);
            e.reset();
            e.setPlaying(false);
            return { win: c.win, doc: c.win.document, Z: c.win.ZRM, T: c.win.THREE, app: c.app, e: e, ui: c.app.uiCtrl, F: c.app.uiCtrl.focus, sm: c.app.sceneMgr, im: c.app.interactionMgr, line: line, m: line === 'zrm' ? c.app.models : c.app[line + 'Model'] };
        }
        const followBox = function (c) { return c.doc.getElementById('toggle-follow'); };
        function setFollow(c, flag) { if (followBox(c).checked !== flag) followBox(c).click(); }
        function runCaseOn(id, cat, title, line, fn) {
            runCase(id, cat, title, function () {
                const c = open(line);
                const keep = c.win.sessionStorage.getItem(c.win.ZRM.sessionResume.KEY);
                try { fn(c); } finally {
                    setFollow(c, false);
                    c.F.stop();
                    c.app.simEngine.setReelWinding('ltr', 'sleeve');
                    c.app.simEngine.setReelWinding('rtr', 'gripper');
                    ['zrm', 'pltcm', 'cgl'].forEach(function (l) { const e = engineOf(c.app, l); if (e) { e.reset(); e.setPlaying(false); } });
                    c.app.switchLine('zrm');
                    c.ui.goView('overview');
                    c.sm.update(5);
                    if (keep === null) c.win.sessionStorage.removeItem(c.win.ZRM.sessionResume.KEY); else c.win.sessionStorage.setItem(c.win.ZRM.sessionResume.KEY, keep);
                }
            });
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
        /** アプリの1コマ分（描画だけを除く） */
        function tick(c, sec) { for (let t = 0; t < sec - 1e-9; t += DT) { c.e.update(DT); c.ui.updateFollow(DT); c.sm.update(DT); } }
        const rootOf = function (c) { return c.line === 'zrm' ? c.m.coilAndStrip.segPorToPinch.mesh.parent : c.m.root; };
        function find(c, name) { let r = null; rootOf(c).traverse(function (o) { if (o.name === name) r = o; }); assert(r, '見つかりません: ' + name); return r; }
        /** 帯鋼の点（世界座標の [x, y]） */
        function points(mesh, T) {
            mesh.updateWorldMatrix(true, false);
            const a = mesh.geometry.attributes.position;
            const out = [];
            const v = new T.Vector3();
            for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld); out.push([v.x, v.y]); }
            return out;
        }

        // ============================================================
        // 正常系：グリッパーと段差
        // ============================================================
        runCaseOn('N-208', '正常系(V24 グリッパー)', '溝がドラムの上側で待ち、板が上へたわみ、最後は溝が下側へ回って下巻きになること。左右は鏡の形', 'zrm', function (c) {
            const Z = c.Z;
            const G = Z.ZRM_GRIP;
            const L = Z.ZRM_LAYOUT;
            const R = L.MANDREL_R + G.SEAT;
            assert(Math.sin(G.START) > 0.85, '溝が上側にありません');
            assert(Math.sin(G.lowAngle()) < -0.3, '巻き始めの向きが下側ではありません');
            const lead = Z.zrmGripLead(1);
            assert(Math.abs(lead.end[1] - (L.TR_Y + Math.sin(G.START) * R)) < 1e-6 && lead.end[1] > L.TR_Y, '先端が、ドラムの上側へ届いていません');
            const shape = function (sg, slack, turned) { return Z.zrmGripRun(Z.zrmGripLead(sg), { insert: 0, slack: slack, turned: turned }).pts; };
            const top = function (pts) { return pts.reduce(function (a, p) { return Math.max(a, p[1]); }, -Infinity); };
            // たわみは、張った線（両端を結ぶ線）より必ず上へ出る
            const flat = shape(1, 0, 0);
            const bow = shape(1, G.SLACK, 0);
            const p = flat[flat.length - 2];
            const q = flat[flat.length - 1];
            let rise = 0;
            bow.forEach(function (a) {
                if (a[0] <= p[0] || a[0] >= q[0]) return;
                const d = a[1] - (p[1] + (q[1] - p[1]) * (a[0] - p[0]) / (q[0] - p[0]));
                assert(d > -1e-6, '板が下へたわんでいます：' + d.toFixed(3));
                rise = Math.max(rise, d);
            });
            assert(rise > 0.08 && rise < 0.5, 'たわみが見えない、または大きすぎます：' + rise.toFixed(3));
            assert(top(bow) < L.PASS_Y + 0.4, 'たわみがパスラインから離れすぎです');
            const left = shape(-1, G.SLACK, 0);
            assert(left.length === bow.length && left.every(function (a, i) { return Math.abs(a[0] + bow[i][0]) < 1e-9 && Math.abs(a[1] - bow[i][1]) < 1e-9; }), '左リールが鏡の形ではありません');
            // 実際の工程でも、たわませている間に板が上へふくらみ、終わりには下側から入る
            const step = stepOf(c, 'threading');
            const seg = c.m.coilAndStrip.segDefRToRtr.mesh;
            const at = function (s) { pose(c, 'threading', step.gripAt + s, 0); return points(seg, c.T); };
            const max = function (l) { return l.reduce(function (a, v) { return v[0] > L.DEFLECTOR_X + 0.35 ? Math.max(a, v[1]) : a; }, -9); };
            assert(max(at(G.TIMES.slack1 + 0.1)) > max(at(G.TIMES.slack0 - 0.05)) + 0.05, '画面の板が上へたわんでいません');
            const low = at(G.SEC + 1.5).reduce(function (a, v) { return Math.min(a, v[1]); }, 9);
            assert(low < L.TR_Y - L.MANDREL_R * 0.9, '巻き始めの板が、リールの下側へ入っていません：' + low.toFixed(2));
        });

        runCaseOn('N-209', '正常系(V24 コイルの段差)', 'グリッパーで巻いたコイルだけに段差があり、内側ほど大きく、板が触れる所と食い違わず、払出しまで残ること', 'zrm', function (c) {
            const Z = c.Z;
            const L = Z.ZRM_LAYOUT;
            const cs = c.m.coilAndStrip;
            let was = Infinity;
            for (let r = L.MANDREL_R + 0.06; r <= L.COIL_R; r += 0.02) { const h = Z.coilStepHeight(r); assert(h > 0.005 && h <= was + 1e-9, '段差の高さが、外側ほど低くなっていません：' + r.toFixed(2)); was = h; }
            assert(Z.coilStepHeight(L.MANDREL_R) === 0, '巻く前から段差があります');
            // 一周のうち、段は1か所だけ。ほかの所はなめらかに変わる
            let jump = 0;
            for (let a = 0; a < Math.PI * 2; a += 0.02) if (Math.abs(Z.coilStepDrop(0.6, a, 0, 1) - Z.coilStepDrop(0.6, a + 0.02, 0, 1)) > Z.coilStepHeight(0.6) * 0.05) jump++;
            assert(jump > 0 && jump * 0.02 < 0.3, '段が1か所にまとまっていません：' + jump);
            pose(c, 'rolling', 12, 0);
            assert(cs.rtrCoil.getStep() > 0.005, '右（グリッパー）のコイルに段差がありません');
            pose(c, 'tail_transfer', 30, 0);
            assert(cs.ltrCoil.getStep() === 0, '左（スリーブ）のコイルに段差があります');
            c.e.setReelWinding('ltr', 'gripper');
            c.e.setReelWinding('rtr', 'sleeve');
            pose(c, 'rolling', 12, 0);
            assert(cs.rtrCoil.getStep() === 0, '方式を変えても、右の段差が残っています');
            pose(c, 'tail_transfer', 30, 0);
            assert(cs.ltrCoil.getStep() > 0.005, '左をグリッパーにしても、段差がありません');
            // 払い出す時も残る（両方グリッパーなら、製品はリワインドで左へ巻き直して払い出す）
            c.e.setReelWinding('rtr', 'gripper');
            const list = c.e.state.steps;
            const last = list[list.length - 1];
            assert(/^unload/.test(last.type), '最後の工程が払出しではありません：' + last.type);
            pose(c, last.type, 2, 0);
            assert(cs.ltrCoil.getStep() > 0.005, '払い出すコイルの段差が消えています');
        });

        // ============================================================
        // 正常系：口出し
        // ============================================================
        runCaseOn('N-210', '正常系(V24 口出しの向き)', '3ラインの全ペイオフリールで、コイルの上端がパスラインの少し下にあり、残量が変わっても板が右斜め上へ進むこと', 'zrm', function (c0) {
            /** 板が、コイルを離れる点と、最初に触れるロール（またはピンチロール）の高さを、実際の板の形から調べる */
            const rises = function (pts, t, x1, at) {
                const near = function (x, w) { const l = pts.filter(function (p) { return Math.abs(p[0] - x) < w; }); assert(l.length > 0, at + 'に板がありません：x=' + x.toFixed(2)); return l.reduce(function (a, p) { return a + p[1] / l.length; }, 0); };
                const a = near(t[0], 0.06);
                const b = near(x1, 0.06);
                assert(Math.abs(a - t[1]) < 0.03 && b - a > 0.03, at + 'で、板が右上がりではありません：' + a.toFixed(2) + ' → ' + b.toFixed(2));
            };
            const Lz = c0.Z.ZRM_LAYOUT;
            const gap = Lz.PASS_Y - (Lz.REEL_Y + Lz.COIL_R);
            assert(gap > 0.05 && gap <= 0.2, 'ZRMのコイル上端の下がりが違います：' + gap.toFixed(3));
            [['threading', 14], ['rolling', 4], ['rolling', 16]].forEach(function (k) {
                pose(c0, k[0], k[1], 0);
                const t = c0.Z.upperTangent(Lz.POR_X, Lz.REEL_Y, c0.m.coilAndStrip.porCoil.getRadius(), Lz.PINCH_X, Lz.PASS_Y);
                rises(points(c0.m.coilAndStrip.segPorToPinch.mesh, c0.T), t, Lz.BEND_X - Lz.BEND_PITCH, 'ZRM ' + k.join() + ' ');
            });
            [['pltcm', 'PLTCM_LAYOUT', 'steady_and_prep2'], ['cgl', 'CGL_LAYOUT', 'steady']].forEach(function (k) {
                const c = open(k[0]);
                const L = c.Z[k[1]];
                [0, 1].forEach(function (i) {
                    const ctrl = c.m[i ? 'por2Ctrl' : 'por1Ctrl'];
                    const P = i ? L.POR2 : L.POR1;
                    const drop = ctrl.exit[1] - (P.y + 0.84);
                    assert(drop > 0.05 && drop <= 0.2, k[0] + ' #' + (i + 1) + ' のコイル上端の下がりが違います：' + drop.toFixed(3));
                    assert(P.y - 0.84 > P.base - 1.2 && P.base >= 0, k[0] + ' のリールの台が違います');
                    [2, 12, 22].forEach(function (s) {
                        pose(c, k[2], s, i);
                        const r = ctrl.coil.getRadius();
                        if (r < 0.3) return;
                        const t = c.Z.upperTangent(P.x, P.y, r, ctrl.exit[0], ctrl.exit[1]);
                        assert(t[1] < ctrl.exit[1] - 0.05 && t[0] < P.x, k[0] + ' #' + (i + 1) + ' で、板がコイルの上から右上がりに出ていません');
                    });
                });
            });
        });

        runCaseOn('N-211', '正常系(V24 口出しテーブル)', 'PLTCM・CGLの口出しで、テーブルが板のすぐ下にあり、下から支えていること', 'pltcm', function () {
            [['pltcm', 'PLTCM_LAYOUT', 'por_peeler_thread'], ['cgl', 'CGL_LAYOUT', 'thread_first']].forEach(function (k) {
                const c = open(k[0]);
                const L = c.Z[k[1]];
                const ray = new c.T.Raycaster();
                [0, 1].forEach(function (i) {
                    pose(c, k[2], 6, 0);
                    const P = i ? L.POR2 : L.POR1;
                    const ctrl = c.m[i ? 'por2Ctrl' : 'por1Ctrl'];
                    const t = c.Z.upperTangent(P.x, P.y, 0.84, ctrl.exit[0], ctrl.exit[1]);
                    const y = function (x) { return t[1] + (ctrl.exit[1] - t[1]) * (x - t[0]) / (ctrl.exit[0] - t[0]); };
                    const list = c.im.getMeshes(k[0] + '_por' + (i + 1));
                    const below = function () {
                        c.m.root.updateMatrixWorld(true);
                        // 板の線の少し上から真下へ調べ、最初に当たる物までの距離を返す（スナバーやコイルの無い所）
                        return [P.x + 1.10, P.x + 1.25, P.x + 1.40].map(function (x) {
                            ray.set(new c.T.Vector3(x, y(x) + 0.03, 0.30), new c.T.Vector3(0, -1, 0));
                            const h = ray.intersectObjects(list, false)[0];
                            return h ? h.distance - 0.03 : Infinity;
                        });
                    };
                    ctrl.setPeeler(0.5);
                    below().forEach(function (d) { assert(d > -0.005 && d < 0.05, k[0] + ' #' + (i + 1) + ' のテーブルが板を下から支えていません：' + d.toFixed(3)); });
                    ctrl.setPeeler(0);
                    below().forEach(function (d) { assert(d > 0.15, k[0] + ' #' + (i + 1) + ' のテーブルが、待機中も板の近くにあります：' + d.toFixed(3)); });
                });
            });
        });

        runCaseOn('N-212', '正常系(V24 コイルの装入)', '低くした下段のリールへも、コイルが床や受け台に埋まらず、飛ばずに、リールの芯へ入ること', 'pltcm', function () {
            [['pltcm', 'PLTCM_LAYOUT', 'entry_wb_transfer_load1', 'pltcm_entry_cars'], ['cgl', 'CGL_LAYOUT', 'load_first', 'cgl_entry_cars']].forEach(function (k) {
                const c = open(k[0]);
                const L = c.Z[k[1]];
                const D = stepOf(c, k[2]).durationSec;
                const last = [null, null];
                const v = new c.T.Vector3();
                for (let t = 0; t < D; t += DT) {
                    pose(c, k[2], t, 0);
                    c.m.root.updateMatrixWorld(true);
                    c.m.carCoils.forEach(function (o, i) {
                        const mesh = o.mesh || o;
                        const r = o.getRadius ? o.getRadius() : 0;
                        if (!r) { last[i] = null; return; }
                        const p = mesh.getWorldPosition(v).clone();
                        assert(p.y - r > -L.ENTRY_PIT_DEPTH, k[0] + ' コイルがピットの底へ埋まりました：' + t.toFixed(1));
                        if (last[i]) assert(p.distanceTo(last[i]) < 0.12, k[0] + ' コイルが飛びました：' + t.toFixed(1) + ' ' + p.distanceTo(last[i]).toFixed(2));
                        last[i] = p;
                    });
                }
                [0, 1].forEach(function (i) {
                    const P = i ? L.POR2 : L.POR1;
                    if (last[i]) assert(Math.abs(last[i].x - P.x) < 0.02, k[0] + ' コイルの位置がリールと違います');
                });
            });
        });

        // ============================================================
        // 正常系：CGL の3種類のカット
        // ============================================================
        runCaseOn('N-213', '正常系(V24 3種類のカット)', '分割 → オフゲージ → サンプルの順に切り、切れ端は下の回収箱へ、サンプルは検査台へ行くこと（V25：板を止めない走間カット）', 'cgl', function (c) {
            const X = c.Z.cglExitCut;
            const table = c.m.sampleTable;
            [0, 1, 2].forEach(function (cyc) {
                const D = stepOf(c, 'exit_change').durationSec;
                const kinds = [];
                const cuts = [];
                const says = [];
                let down = false;
                let fall = null;
                let begin = null;
                let bottom = 9;
                for (let t = 0; t < D; t += 0.02) {
                    pose(c, 'exit_change', t, cyc);
                    const ago = c.e.state.telemetry.exitCutAgo;
                    const text = c.e.state.telemetry.directionText;
                    if (says[says.length - 1] !== text) says.push(text);
                    if (ago === null) { assert(!table.pieces.some(function (m) { return m.visible; }), '切る前から切れ端があります'); continue; }
                    if (begin === null) begin = t;
                    const p = X.at(ago);
                    if (kinds[kinds.length - 1] !== p.kind) kinds.push(p.kind);
                    if (p.cut > 0.95 && !down) { cuts.push(X.CUTS.findIndex(function (t0) { return Math.abs(t0 - ago) < 0.1; })); down = true; } else if (p.cut < 0.5) down = false;
                    table.pieces.forEach(function (m, i) { if (m.visible) { fall = fall === null ? ago : fall; bottom = Math.min.apply(null, points(m, c.T).map(function (q) { return q[1]; }).concat(bottom)); assert(p.off[i] > 0, '切っていない切れ端が出ています：' + i); } });
                    if (ago > X.LAST + 0.05) assert(table.sheet.visible, 'サンプルが見えません：' + ago.toFixed(1));
                    if (ago > X.DONE + 0.05) assert(Math.abs(table.sheet.position.z - table.at.z) < 0.01 && Math.abs(table.sheet.position.x - table.at.x) < 0.01, 'サンプルが検査台に載っていません');
                    // 切っている間も、板は 60 m/min で流れ続ける
                    if (ago > 0.05 && ago < X.LAST) assert(Math.abs(c.e.state.telemetry.exitSpeedMpm - 60) <= 1, '切っている間の速さが違います：' + ago.toFixed(2) + ' ' + c.e.state.telemetry.exitSpeedMpm);
                }
                assert(begin !== null && begin + X.DONE < D, '工程の中で、カットが終わりません：' + cyc);
                assert(kinds.join() === 'divide,off,sample,thread' && cuts.join() === X.CUTS.map(function (t, i) { return i; }).join(), 'カットの順が違います：' + kinds.join() + ' / ' + cuts.join());
                assert(fall !== null && bottom < 0.8, '切れ端が回収箱まで落ちません：' + bottom.toFixed(2));
                ['【分割カット】', '【オフゲージカット】', '【サンプルカット】'].reduce(function (n, w) { const i = says.findIndex(function (s) { return s.indexOf(w) === 0; }); assert(i > n, '説明の順が違います：' + w); return i; }, -1);
            });
        });

        runCaseOn('N-214', '正常系(V24 サンプルの行き先)', 'サンプルは、溶接点が切れた後の板から取り、搬出の間も検査台にあり、次の周で保管台へ移って片付くこと。人が2人いること', 'cgl', function (c) {
            const table = c.m.sampleTable;
            const D = stepOf(c, 'exit_change').durationSec;
            pose(c, 'exit_change', D, 0);
            const x = table.sheet.position.x;
            assert(table.sheet.visible, '工程の終わりでサンプルが消えています');
            [0, 5, 15].forEach(function (t) { pose(c, 'deliver', t, 0); assert(table.sheet.visible && Math.abs(table.sheet.position.x - x) < 0.01, '搬出中にサンプルが動いています：' + t); });
            pose(c, 'steady', 0, 1);
            assert(table.sheet.visible && Math.abs(table.sheet.position.x - x) < 0.02, '次の周の始めに、サンプルが飛びました');
            pose(c, 'steady', 3.7, 1);
            assert(Math.abs(table.sheet.position.x - table.at.storeX) < 0.05, '保管台へ移っていません');
            pose(c, 'steady', 6, 1);
            assert(!table.sheet.visible, 'サンプルが残っています');
            pose(c, 'steady', 1, 0);
            assert(!table.sheet.visible, '1周目の始めから、サンプルがあります');
            // 溶接点から近い所を切る：オフゲージとサンプルの長さの合計が、溶接点からの距離になる
            const X = c.Z.cglExitCut;
            assert(X.LEN.off > 0 && X.HEAD < 3.5, 'サンプルが溶接点から離れすぎです');
            const eq = c.Z.CGL_EQUIPMENT_LIST.find(function (q) { return q.id === 'cgl_sample_table'; });
            assert(eq && /検査/.test(eq.name) && c.im.getMeshes('cgl_sample_table').length > 3, 'サンプル検査台がありません');
            // 検査員の体は、検査台の出側（板を挟んで反対側）に立つ
            const box = new c.T.Box3();
            c.im.getMeshes('cgl_sample_table').forEach(function (m) { box.expandByObject(m); });
            assert(box.max.y - box.min.y > 1.6 && box.max.x > table.at.x + 0.6, '検査員がいません');
        });

        runCaseOn('N-215', '正常系(V24 カットの間の流れ)', 'カットを3回にしても、出側ルーパーが満杯や空を超えず、炉の速さが変わらず、工程の境目で飛ばないこと', 'cgl', function (c) {
            let max = 0;
            let min = 200;
            let was = null;
            const seen = {};
            [0, 1, 2].forEach(function (cyc) {
                c.e.state.steps.forEach(function (s) {
                    if (cyc && /first/.test(s.type)) return;
                    for (let t = 0; t < s.durationSec; t += 0.25) {
                        pose(c, s.type, t, cyc);
                        const q = c.e.state.telemetry.exitLooperPct;
                        max = Math.max(max, q);
                        min = Math.min(min, q);
                        if (was !== null) assert(Math.abs(q - was) < 12, '出側ルーパーが飛びました：' + s.type + ' ' + t + ' ' + was + '→' + q);
                        was = q;
                        if (cyc) seen[c.e.state.telemetry.lineSpeedMpm] = true;
                    }
                });
            });
            assert(max <= 100 && min >= 0 && max > 40, '出側ルーパーの範囲が違います：' + min + '〜' + max);
            assert(Object.keys(seen).length === 1, '炉の速さが変わっています：' + Object.keys(seen).join());
        });

        // ============================================================
        // 正常系：入側から順に追う
        // ============================================================
        runCaseOn('N-216', '正常系(V24 工程を追う)', 'CGLの「工程を追う」が、クリーニング → 炉 → ポット → SPM → レベラー → トリマー → 検査台 → カット → 巻付けの順に進み、毎回説明が付くこと', 'cgl', function (c) {
            setFollow(c, true);
            c.e.setPlaying(true);
            pose(c, 'refill', 0, 1);
            const names = [];
            let lost = 0;
            let back = 0;
            let far = -Infinity;
            const total = ['refill', 'traverse', 'exit_change'].reduce(function (a, t) { return a + stepOf(c, t).durationSec; }, 0);
            for (let t = 0; t < total - 1; t += DT) {
                tick(c, DT);
                const g = c.F.getGuide();
                if (!g) { lost += DT; continue; }
                if (names[names.length - 1] !== g.name) names.push(g.name);
                const s = c.F.getState();
                // 切るまでは、注目点が入側へ戻らない
                if (c.e.state.steps[c.e.state.stepIndex].type !== 'exit_change' && s.spot) { far = Math.max(far, s.spot[0]); back = Math.max(back, far - s.spot[0]); }
            }
            assert(lost < 0.5, '説明の無い時間があります：' + lost.toFixed(1) + '秒');
            assert(back < 1.0, '注目点が入側へ戻りました：' + back.toFixed(2) + ' m');
            const order = ['入側ルーパー', 'クリーニング', '炉', 'めっきポット', '冷却塔', '中間ルーパー', 'SPM', 'テンションレベラー', '出側ルーパー', 'トリマー', '検査台', '出側シャー', 'TRへの巻付け', 'サンプルの検査', '出側コイルカー'];
            order.reduce(function (n, w) { const i = names.findIndex(function (q, j) { return j > n && q.indexOf(w) === 0; }); assert(i > n, w + ' が順番どおりに出ません：' + names.join('→')); return i; }, -1);
            assert(new Set(names).size === names.length, '同じ設備へ戻っています：' + names.join('→'));
        });

        runCaseOn('N-217', '正常系(V24 工程を追う)', 'CGLの全工程のカット割りに名前と説明があり、画面の説明欄に出て、手で視点を動かすと元の説明へ戻ること', 'cgl', function (c) {
            c.e.state.steps.forEach(function (s) {
                [0, 1].forEach(function (cyc) {
                    c.Z.focusShots.step('cgl', s.type, cyc, false).forEach(function (q) { assert(q.name && (q.live || (q.say && q.say.length > 8)), s.type + ' に、説明の無いカットがあります：' + q.id); });
                });
            });
            setFollow(c, true);
            c.e.setPlaying(true);
            pose(c, 'traverse', 40, 1);
            tick(c, 4);
            c.ui.updateUI();
            const g = c.F.getGuide();
            assert(g && c.doc.getElementById('stage-label').textContent.indexOf(g.say) >= 0, '説明欄に、設備の説明が出ていません');
            c.F.hold();
            assert(c.F.getGuide() === null, '手動の間も、設備の説明が残っています');
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCaseOn('E-144', '想定外(V24 カットの時間割)', '切ってからの秒数が不正でも、切る前として扱い、刃・板の長さ・落下が範囲を出ないこと', 'cgl', function (c) {
            BAD.concat([-1e-9, 0, true, '3']).forEach(function (v) {
                const p = c.Z.cglExitCut.at(v);
                assert(p.cut >= 0 && p.cut <= 1 && p.feed >= 0 && p.feed <= c.Z.cglExitCut.LEN.sample + 1e-9 && typeof p.text === 'string' && p.text.length > 5, '時間割が壊れました：' + String(v));
                assert(p.off.length === c.Z.cglExitCut.LEN.pieces && p.off.every(function (q) { return q === null || (q >= 0 && q <= c.Z.cglExitCut.CHUTE); }) && Math.abs(p.dx) <= c.Z.cglExitCut.RADIUS + 1e-9, '落下が壊れました：' + String(v));
                if (typeof v !== 'number' || isNaN(v)) assert(p.kind === 'near' && p.sample === null, '不正な値で切っています：' + String(v));
            });
        });

        runCaseOn('E-145', '想定外(V24 サンプル検査台)', '不正な位置・板幅・色を渡しても、板が検査台のまわりから出ず、例外にならないこと', 'cgl', function (c) {
            const t = c.m.sampleTable;
            BAD.forEach(function (v) {
                [[{ pull: v, slide: v, store: v, look: v, lift: v, arm: v, w: v }, v, v, v], [{}, { off: [v, v, v, v], chute: v }, 1, [v, v, v]], [null, { off: v }, v, null]].forEach(function (a) {
                    t.set(a[0], a[1], a[2], a[3]);
                    t.pieces.forEach(function (m) { if (m.visible) assert(points(m, c.T).every(function (q) { return isFinite(q[0]) && q[1] > -0.5; }), '切れ端が壊れました：' + String(v)); });
                    [t.sheet, t.arm].forEach(function (m) {
                        assert(m.position.toArray().every(isFinite) && m.scale.z > 0 && m.scale.z <= 1.2 && isFinite(t.flap.rotation.z), '板が壊れました：' + String(v));
                        assert(Math.abs(m.position.z) < 2.2 && Math.abs(m.position.x - t.at.x) < 2, '板が検査台から離れました：' + String(v));
                    });
                });
            });
            t.set(null, null);
            assert(!t.sheet.visible && !t.pieces.some(function (m) { return m.visible; }), '空にしても板が残っています');
        });

        runCaseOn('E-146', '想定外(V24 出側の板)', 'シャーから先へ出る板の長さが不正でも、例外を出さず、形が壊れないこと', 'cgl', function (c) {
            BAD.concat([0, 0.3, 50]).forEach(function (v) {
                [0, 1].forEach(function (i) {
                    c.m.setReelLine(i, { on: true, feed: v, radius: v });
                    const m = find(c, 'cgl_strip_tr' + (i + 1));
                    if (m.visible) assert(points(m, c.T).every(function (p) { return isFinite(p[0]) && isFinite(p[1]); }), '板が壊れました：' + String(v));
                });
            });
        });

        runCaseOn('E-147', '想定外(V24 グリッパーと段差)', '不正な角度・半径・左右の指定でも、溝の向き・板の形・段差が数のままで、範囲を出ないこと', 'zrm', function (c) {
            const Z = c.Z;
            BAD.forEach(function (v) {
                assert(isFinite(Z.zrmGripAngle(v, 1)) && isFinite(Z.zrmGripAngle(0.1, v)), '溝の向きが壊れました：' + String(v));
                const h = Z.coilStepHeight(v);
                assert(h >= 0 && h <= Z.ZRM_GRIP.STEP.IN + 1e-9, '段差が範囲を出ました：' + String(v));
                const d = Z.coilStepDrop(v, v, v, v);
                assert(isFinite(d) && d >= -1e-9 && d <= Z.ZRM_GRIP.STEP.IN + 1e-9, '段差の下がりが範囲を出ました：' + String(v));
                const r = Z.zrmGripRun(Z.zrmGripLead(v), { insert: v, slack: v, turned: 0 });
                assert(r.pts.length > 1 && r.pts.every(function (p) { return isFinite(p[0]) && isFinite(p[1]); }) && isFinite(r.len), '板の形が壊れました：' + String(v));
                const coil = c.m.coilAndStrip.rtrCoil;
                coil.setRadius(0.6);
                coil.setStep(v, v, v);
                assert(isFinite(coil.getStep()) && coil.getStep() >= 0 && coil.getStep() <= 0.03, 'コイルの段差が壊れました：' + String(v));
            });
        });

        runCaseOn('E-148', '想定外(V24 追う視点の条件)', '溶接点の位置や切断後の秒数が取れない・壊れている時は次のカットへ飛ばず、視点の座標が数のままであること', 'cgl', function (c) {
            const eq = 'cgl_spm';
            c.e.setPlaying(false);
            pose(c, 'steady', 5, 0);              // 1周目の始め：溶接点も、切断後の秒数も無い
            const shots = [{ id: eq, at: 0, name: 'a', say: 'b' }, { id: 'cgl_welder', at: 0.01, cut: 0 }, { id: 'cgl_tr1', at: 0.01, x: NaN }, { id: 'cgl_tr2', at: 0.01, x: 1e9 }, { id: 'cgl_tr2', at: 0.01, cut: 'x' }];
            assert(c.F.play(shots, true) === true, '始められません');
            [0, 0.5, NaN, Infinity, -1, 1].forEach(function (p) {
                for (let n = 0; n < 40; n++) { c.F.update(DT, p, true); c.sm.update(DT); }
                assert(c.F.getState().index === 0, '条件がそろわないのに、次のカットへ移りました：' + p);
                assert(c.sm.camera.position.toArray().concat(c.sm.controls.target.toArray()).every(isFinite), '視点が壊れました：' + p);
            });
            assert(c.F.getGuide().name === 'a', '説明が変わっています');
            // 溶接点の高さの指定が壊れていても、追い続ける
            BAD.forEach(function (v) {
                pose(c, 'traverse', 30, 1);
                c.F.play([{ id: 'weld', at: 0, off: [3, 3, 9], level: v }], true);
                for (let n = 0; n < 20; n++) { c.F.update(DT, 0.2, true); c.sm.update(DT); }
                assert(c.sm.camera.position.toArray().every(isFinite), '高さの指定で視点が壊れました：' + String(v));
            });
        });

        runCaseOn('E-149', '想定外(V24 口出しテーブル)', 'テーブルの操作量が不正・範囲外でも、位置が範囲に収まること', 'pltcm', function (c) {
            [c.m.por1Ctrl, c.m.por2Ctrl].forEach(function (ctrl, i) {
                const list = c.im.getMeshes('pltcm_por' + (i + 1));
                const size = function () { c.m.root.updateMatrixWorld(true); const b = new c.T.Box3(); list.forEach(function (m) { b.expandByObject(m); }); return b; };
                ctrl.setPeeler(0);
                const a = size();
                BAD.concat([0.5, 1, 2]).forEach(function (v) {
                    ctrl.setPeeler(v);
                    const b = size();
                    assert(b.min.toArray().concat(b.max.toArray()).every(isFinite) && a.min.distanceTo(b.min) < 0.6 && a.max.distanceTo(b.max) < 0.6, 'テーブルが範囲を出ました：' + String(v));
                });
            });
        });
    };
})(window);
