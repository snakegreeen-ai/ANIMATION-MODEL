/**
 * V25 追加テスト：PLTCMの「工程を追う」（入側から順）、CGLの中間ルーパー・速度・SPM/TLVの切替・走間カット、
 *                ブライドルの構成とスナバーロール、ASCの表記、機器名と用語の英語切替、あいまい検索、設備の略称
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV25Tests = function (runCase, assert, getApp) {
        const DT = 1 / 30;
        const BAD = [NaN, Infinity, -Infinity, -9, 1e9, 'x', null, undefined, {}, []];
        const engineOf = function (app, line) { return line === 'zrm' ? app.simEngine : app[line + 'Engine']; };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = engineOf(c.app, line);
            e.reset();
            e.setPlaying(false);
            return { win: c.win, doc: c.win.document, Z: c.win.ZRM, T: c.win.THREE, app: c.app, e: e, ui: c.app.uiCtrl, L: c.app.uiCtrl.learn, F: c.app.uiCtrl.focus, sm: c.app.sceneMgr, im: c.app.interactionMgr, line: line, m: line === 'zrm' ? c.app.models : c.app[line + 'Model'] };
        }
        const followBox = function (c) { return c.doc.getElementById('toggle-follow'); };
        function setFollow(c, flag) { if (followBox(c).checked !== flag) followBox(c).click(); }
        function type(c, id, text) { const el = c.doc.getElementById(id); el.value = text; el.dispatchEvent(new c.win.Event('input')); }
        function runCaseOn(id, cat, title, line, fn) {
            runCase(id, cat, title, function () {
                const c = open(line);
                const S = c.win.sessionStorage;
                const KEY = c.Z.sessionResume.KEY;
                const keep = S.getItem(KEY);
                try { fn(c); } finally {
                    setFollow(c, false);
                    c.F.stop();
                    c.Z.nameLang.set('ja');
                    c.app.cglEngine.setSpmUse(true);
                    c.app.cglEngine.setLevelerUse(true);
                    c.app.cglEngine.setProductMode('GI');
                    c.doc.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
                    type(c, 'equipment-search', '');
                    c.im.selectEquipment(null, false);
                    ['zrm', 'pltcm', 'cgl'].forEach(function (l) { const e = engineOf(c.app, l); if (e) { e.reset(); e.setPlaying(false); } });
                    c.app.switchLine('zrm');
                    c.ui.goView('overview');
                    c.sm.update(5);
                    if (keep === null) S.removeItem(KEY); else S.setItem(KEY, keep);
                }
            });
        }
        const stepOf = function (c, t) { return c.e.state.steps.find(function (q) { return q.type === t; }); };
        function pose(c, t, sec, cyc) {
            const s = c.e.state;
            s.cycleCount = cyc || 0;
            s.stepIndex = s.steps.findIndex(function (q) { return q.type === t; });
            assert(s.stepIndex >= 0, '工程がありません: ' + t);
            s.stepElapsed = Math.min(sec, s.steps[s.stepIndex].durationSec - 1e-4);
            c.e.clearManualOverrides();
            return s.telemetry;
        }
        const CYCLE = ['steady', 'weld', 'refill', 'traverse', 'exit_change', 'deliver'];
        /** CGLの1周を every 秒ごとに見る */
        function scan(c, cyc, every, fn) { CYCLE.forEach(function (t) { const D = stepOf(c, t).durationSec; for (let s = 0; s < D; s += every) fn(t, s, pose(c, t, s, cyc)); }); }
        const SNUB_OPEN = 0.07;
        const pressed = function (b) { return Math.abs(b.group.position.y) < 1e-6; };
        const opened = function (b) { return Math.abs(b.group.position.y + SNUB_OPEN) < 1e-6; };

        // ============================================================
        // 正常系：工程を追う
        // ============================================================
        runCaseOn('N-218', '正常系(V25 工程を追う)', 'PLTCMの「工程を追う」が、入側 → 溶接機 → 酸洗 → トリマー → 圧延機 → シャー → 巻取り → 搬出の順に進み、途中で前へ戻らず、毎回説明が付くこと', 'pltcm', function (c) {
            setFollow(c, true);
            c.e.setPlaying(true);
            pose(c, 'steady_and_prep2', 0, 1);
            c.ui.updateUI();
            const names = [];
            let lost = 0;
            let far = -Infinity;
            let back = 0;
            for (let n = 0; n < 8000 && c.e.state.cycleCount === 1; n++) {
                c.e.update(DT);
                if (c.e.state.cycleCount !== 1) break;                // 次の周の始めは、また入側から見せる
                c.ui.updateFollow(DT); c.sm.update(DT); c.ui.updateUI();
                const g = c.F.getGuide();
                const s = c.F.getState();
                if (!g) { lost += DT; continue; }
                if (names[names.length - 1] !== g.name) names.push(g.name);
                if (s.spot) { far = Math.max(far, s.spot[0]); back = Math.max(back, far - s.spot[0]); }
            }
            assert(lost < 0.5, '説明の無い時間があります：' + lost.toFixed(1) + '秒');
            const order = ['ペイオフリール', 'プロセッサー', 'PHOTO CELL', '入側シャー', '溶接機', '溶接点の出発', '入側ルーパー', 'テンションレベラー', '酸洗', '中間ルーパー', 'ノッチャー', 'トリマー', '圧延前ルーパー', '圧延機の入口', '圧延機（TCM）', 'ロータリーシャー', 'ベルトラッパー', '出側コイルカー', '出側クレーン'];
            order.reduce(function (n, w) { const i = names.findIndex(function (q, j) { return j > n && q.indexOf(w) === 0; }); assert(i > n, w + ' が順番どおりに出ません：' + names.join('→')); return i; }, -1);
            assert(back < 9, '注目点が入側へ大きく戻りました：' + back.toFixed(1) + ' m');
            assert(new Set(names).size === names.length, '同じ設備へ戻っています：' + names.join('→'));
        });

        // ============================================================
        // 正常系：CGLの中間ルーパー・速度
        // ============================================================
        runCaseOn('N-219', '正常系(V25 中間ルーパー)', '縦型の中間ルーパーがSPMの手前にあり、溶接点がSPMを通る間だけ板を100 m/minへ落として、炉は250 m/minのまま、3つのルーパーが範囲内に収まること', 'cgl', function (c) {
            const L = c.m.layout || c.Z.CGL_LAYOUT;
            const M = L.LOOPERS.mid;
            assert(M.x0 > L.COOL_X && M.x0 < L.SPM_X && M.yHigh - M.yLow > 4, '中間ルーパーの場所か形が違います');
            assert(c.im.getMeshes('cgl_mid_looper').length > 3 && c.im.getMeshes('cgl_bridle4b').length > 3, '模型がありません');
            const range = { mid: [100, 0], entry: [100, 0], exit: [100, 0] };
            let top = 0;
            [0, 1].forEach(function (cyc) {
                let near = null;
                let was = null;
                scan(c, cyc, 0.25, function (t, s, q) {
                    const at = t + ' ' + s;
                    assert(q.lineSpeedMpm === 250, at + ' 炉の速さが変わりました：' + q.lineSpeedMpm);
                    [['mid', q.midLooperPct], ['entry', q.entryLooperPct === undefined ? q.looperPct : q.entryLooperPct], ['exit', q.exitLooperPct]].forEach(function (r) {
                        if (typeof r[1] !== 'number') return;
                        range[r[0]][0] = Math.min(range[r[0]][0], r[1]);
                        range[r[0]][1] = Math.max(range[r[0]][1], r[1]);
                    });
                    top = Math.max(top, q.entrySpeedMpm, q.exitSpeedMpm, q.midSpeedMpm);
                    if (was !== null) assert(Math.abs(q.midSpeedMpm - was) < 25, at + ' 調質圧延部の速さが飛びました：' + was + '→' + q.midSpeedMpm);
                    was = q.midSpeedMpm;
                    const w = c.m.getWeldPoint();
                    if (t === 'traverse' && w && Math.abs(w.x - L.SPM_X) < 0.7) { near = near === null ? q.midSpeedMpm : Math.max(near, q.midSpeedMpm); assert(q.spmSlowing === true, at + ' 減速中の表示がありません'); }
                });
                assert(near !== null && near > 90 && near < 110, '溶接点がSPMを通る速さが違います：' + near);
            });
            Object.keys(range).forEach(function (k) { assert(range[k][0] >= 0 && range[k][1] <= 100, k + ' ルーパーが範囲を超えました：' + range[k]); });
            assert(range.mid[1] - range.mid[0] > 30, '中間ルーパーが、速度の差を吸収していません：' + range.mid);
            assert(top <= 400 && top > 380, '入側・出側の最大速度が400 m/min程度ではありません：' + top);
        });

        runCaseOn('N-220', '正常系(V25 SPM・TLVの切替)', 'SPMを使わない時は減速せずロールが開き、レベラーは板から離れ、切替の途中も溶接点の位置が飛ばないこと。設定は再開後も残ること', 'cgl', function (c) {
            const box = function (id) { return c.doc.getElementById(id); };
            assert(box('toggle-spm').checked && box('toggle-tlv').checked, '始めは、両方とも使う設定のはずです');
            const T = 66;
            pose(c, 'traverse', T, 1);
            const roll = function () { c.m.root.updateMatrixWorld(true); const b = new c.T.Box3(); c.im.getMeshes('cgl_tension_leveler').forEach(function (m) { b.expandByObject(m); }); return b.max.y; };
            const slow = c.e.state.telemetry.midSpeedMpm;
            const tl = c.m.setLeveler(1);
            assert(slow < 110 && tl === 1 && isFinite(roll()), '使う時の姿が違います：' + slow);
            box('toggle-spm').click();
            box('toggle-tlv').click();
            assert(c.e.state.spmUse === false && c.e.state.tlUse === false, '設定が変わりません');
            // 切替中：板の流れは毎コマなめらかで、溶接点が飛ばない
            c.e.setPlaying(true);
            let was = c.e.state.telemetry.weldPos;
            for (let n = 0; n < 150; n++) {
                c.e.update(DT);
                const u = c.e.state.telemetry.weldPos;
                if (typeof was === 'number' && typeof u === 'number') assert(Math.abs(u - was) < 0.35, '溶接点が飛びました：' + was.toFixed(2) + '→' + u.toFixed(2));
                was = u;
            }
            c.e.setPlaying(false);
            assert(c.e.state.spmPos === 0 && c.e.state.tlPos === 0, 'ロールが開き切りません');
            let min = 999;
            scan(c, 1, 0.5, function (t, s, q) { if (t === 'traverse') { min = Math.min(min, q.midSpeedMpm); assert(q.spmSlowing === false, 'SPMを使わないのに減速しています：' + s); } });
            assert(min >= 245, 'SPMを使わないのに、板が遅くなりました：' + min);
            assert(!/SPM/.test(String(c.e.state.telemetry.shapeNote || '')) && c.e.state.telemetry.spmUse === false, '表示が違います');
            // 保存と再開
            c.app.saveRecord();
            const rec = c.Z.sessionResume.load();
            assert(rec.spmUse === false && rec.tlUse === false, '記録に残りません');
            c.e.setSpmUse(true); c.e.setLevelerUse(true);
            c.app.switchLine('zrm');
            assert(c.app.resume(rec) === true && c.e.state.spmUse === false && c.e.state.tlUse === false, '再開で設定が戻りません');
            c.ui.updateUI();
            assert(!box('toggle-spm').checked && !box('toggle-tlv').checked, 'チェックが、実際の設定と違います');
        });

        runCaseOn('N-221', '正常系(V25 走間カット)', '出側シャーは板を止めずに60 m/minで切り、刃が下りる瞬間の刃の台の速さが板と同じで、サンプルと次の板が重ならないこと', 'cgl', function (c) {
            const X = c.Z.cglExitCut;
            assert(Math.abs(X.V - 1) < 1e-9, '切る速さが60 m/minではありません');
            X.CUTS.forEach(function (t, i) {
                const p = X.at(t);
                const v = (X.at(t + 1e-4).dx - X.at(t - 1e-4).dx) / 2e-4;
                assert(p.cut > 0.999, i + '回目：刃が下りていません：' + p.cut);
                assert(Math.abs(v - X.V) < 0.02, i + '回目：刃と板の速さが違います：' + v.toFixed(3));
                if (i) assert(Math.abs((t - X.CUTS[i - 1]) * X.V - (i <= X.LEN.pieces ? X.LEN.off : X.LEN.sample)) < 1e-9, i + '回目：切る長さが違います');
            });
            [0, 1].forEach(function (cyc) {
                let slowest = 999;
                for (let s = 0; s < 20; s += 0.05) {
                    const q = pose(c, 'exit_change', s, cyc);
                    slowest = Math.min(slowest, q.exitSpeedMpm);
                    const ago = q.exitCutAgo;
                    if (ago === null || ago < X.LAST) continue;
                    // 次の板の先端が検査台の下へ来る前に、サンプルは持ち上がっているか、横へ出ている
                    const t = c.m.sampleTable;
                    const head = c.Z.CGL_LAYOUT.SHEAR_X + (ago - X.LAST) * X.V;
                    if (head > t.sheet.position.x - X.LEN.sample / 2 && Math.abs(t.sheet.position.z) < 1.2) assert(t.sheet.position.y > c.Z.CGL_LAYOUT.EXIT_PASS_Y + 0.05, 'サンプルと次の板が重なっています：' + ago.toFixed(2));
                }
                assert(slowest >= 58, '出側が止まりかけています：' + slowest);
            });
        });

        runCaseOn('N-222', '正常系(V25 帯鋼)', '3つのルーパーを含むCGLの板がつながっていて、点が欠けず、両方の製品・SPMの使う使わないで変わらないこと', 'cgl', function (c) {
            [['GI', true], ['GA', false]].forEach(function (k) {
                c.e.setProductMode(k[0]);
                c.e.setSpmUse(k[1]);
                c.e.setLevelerUse(k[1]);
                c.e.settleUse();
                scan(c, 1, 3, function (t, s) {
                    c.m.root.traverse(function (o) {
                        if (!/^cgl_strip_/.test(o.name)) return;
                        assert(!(o.userData.stripOverflow > 0), t + ' ' + s + ' 点が足りません：' + o.name + ' ' + o.userData.stripOverflow);
                        if (!o.visible) return;
                        const a = o.geometry.attributes.position.array;
                        for (let i = 0; i < a.length; i += 97) assert(isFinite(a[i]), t + ' ' + s + ' 板が壊れました：' + o.name);
                    });
                });
            });
        });

        // ============================================================
        // 正常系：ブライドルとスナバーロール
        // ============================================================
        runCase('N-223', '正常系(V25 ブライドルの構成)', '4本のブライドルが、内側上段 → 外側下段 → 反対の外側下段 → 内側上段の並びで、板がロールに食い込まず外側に接し、スナバーが下段の外側斜め下にあること', function () {
            ['pltcm', 'cgl'].forEach(function (line) {
                const c = open(line);
                assert(c.m.bridles.length === (line === 'cgl' ? 8 : 6), line + ' の台数が違います：' + c.m.bridles.length);
                c.m.root.updateMatrixWorld(true);
                const pts = [];
                c.m.root.traverse(function (o) {
                    if (!/^(pltcm|cgl)_strip_/.test(o.name)) return;
                    const a = o.geometry.attributes.position;
                    for (let i = 0; i < a.count; i++) pts.push([a.getX(i), a.getY(i)]);
                });
                c.m.bridles.forEach(function (b) {
                    const two = line === 'pltcm' && /[45]$/.test(b.id);
                    const rolls = [];
                    c.im.getMeshes(b.id).forEach(function (m) { if (m.userData.bridleRoll) { const p = m.getWorldPosition(new c.T.Vector3()); rolls.push([p.x - b.x, p.y]); } });
                    assert(rolls.length === (two ? 2 : 4) && b.rolls === rolls.length && b.snubs === (two ? 1 : 2), b.id + ' の本数が違います：' + rolls.length + ' / ' + b.snubs);
                    const top = Math.max.apply(null, rolls.map(function (r) { return r[1]; }));
                    const up = rolls.filter(function (r) { return r[1] > top - 0.05; });
                    const low = rolls.filter(function (r) { return r[1] < top - 0.4; });
                    assert(up.length === low.length && up.length === rolls.length / 2, b.id + ' が上下2段ではありません');
                    if (!two) assert(Math.max.apply(null, up.map(function (r) { return Math.abs(r[0]); })) < Math.min.apply(null, low.map(function (r) { return Math.abs(r[0]); })), b.id + ' の下段が外側にありません');
                    // ロールの中（半径0.26 m）へ、板の点が入っていない。どのロールにも板が接している
                    rolls.forEach(function (r) {
                        let near = 9;
                        pts.forEach(function (p) { const d = Math.hypot(p[0] - b.x - r[0], p[1] - r[1]); if (d < near) near = d; });
                        assert(near > 0.255 && near < 0.30, b.id + ' のロールと板の間が違います：' + near.toFixed(3));
                    });
                    // スナバー：押し付けた時も、ロールに食い込まない
                    const s = new c.T.Box3().setFromObject(b.group);
                    assert(s.max.y < top && s.min.y < Math.min.apply(null, low.map(function (r) { return r[1]; })) - 0.2, b.id + ' のスナバーの高さが違います');
                });
                c.app.switchLine('zrm');
            });
        });

        runCase('N-224', '正常系(V25 スナバーロール)', '運転中は全部のスナバーが開き、溶接の停止中は入側だけが押さえ、発進すると開くこと。止まった区間のロールは回らないこと', function () {
            [['cgl', 'steady', 15, 'weld'], ['pltcm', 'steady_and_prep2', 10, 'weld_with_looper']].forEach(function (k) {
                const c = open(k[0]);
                const real = c.m.setBridleSnubs;
                let mpm = null;                          // 入側の板の速さ（m/min）
                c.m.setBridleSnubs = function (v) { mpm = v.entry * 60; return real(v); };
                try {
                    pose(c, k[1], k[2], 1);
                    c.m.bridles.forEach(function (b) { assert(opened(b), b.id + ' が、運転中に開いていません：' + b.group.position.y); });
                    let stop = 0;
                    const D = stepOf(c, k[3]).durationSec;
                    for (let s = 0; s < D; s += 0.25) {
                        pose(c, k[3], s, 1);
                        const e = c.m.bridles.filter(function (b) { return b.zone === 'entry'; });
                        assert(e.length === 1 && e[0].x < -20, k[0] + ' の入側のブライドルが違います');
                        if (mpm === 0) { stop += 1; assert(pressed(e[0]), k[0] + ' ' + s + ' 入側が止まっているのに、押さえていません'); }
                        if (mpm > 20) assert(opened(e[0]), k[0] + ' ' + s + ' 入側が動いているのに、開いていません');
                        c.m.bridles.forEach(function (b) { if (b.zone === 'proc') assert(opened(b), k[0] + ' ' + s + ' 止まっていない所を押さえています：' + b.id); });
                    }
                    assert(stop > 10, k[0] + ' で、入側の停止がありません');
                    // 停止中は、入側のブライドルのロールが回らない（以前はPLTCMの#1だけが回っていた）
                    let from = null;
                    for (let s = 0; s < D && from === null; s += 0.25) { pose(c, k[3], s, 1); const a = mpm; pose(c, k[3], s + 1.5, 1); if (a === 0 && mpm === 0) from = s; }
                    pose(c, k[3], from, 1);
                    const roll = c.im.getMeshes(k[0] + '_bridle1').find(function (m) { return m.userData.bridleRoll; });
                    const spin = function () { return roll.quaternion.toArray().concat(roll.rotation.toArray().slice(0, 3)).join(); };
                    c.e.setPlaying(true);
                    c.e.update(DT);
                    const a = spin();
                    for (let n = 0; n < 15; n++) c.e.update(DT);
                    assert(spin() === a, k[0] + ' の#1ブライドルが、停止中に回っています');
                // ロール組替の間は、ライン全体が止まるので、全部で押さえる
                    c.e.reset();
                    c.e.startRollChange();
                    const last = c.e.state.steps.length - 1;
                    c.e.state.stepIndex = Math.floor(last / 2) + 1;
                    c.e.state.stepElapsed = 1;
                    c.e.clearManualOverrides();
                    if (c.e.state.telemetry.lineSpeedMpm === 0) c.m.bridles.forEach(function (b) { assert(pressed(b), b.id + ' が、ロール組替の停止中に押さえていません：' + b.group.position.y); });
                } finally { c.m.setBridleSnubs = real; c.e.reset(); c.app.switchLine('zrm'); }
            });
        });

        runCaseOn('N-225', '正常系(V25 ASC)', '形状制御が、画面・モニター・用語・学習のどこでも ASC と書かれ、AFC が残っていないこと', 'pltcm', function (c) {
            const Z = c.Z;
            const texts = [];
            const walk = function (v, depth) {
                if (typeof v === 'string') texts.push(v);
                else if (v && typeof v === 'object' && depth < 7) Object.keys(v).forEach(function (k) { walk(v[k], depth + 1); });
            };
            [Z.control.PAGES, Z.GLOSSARY, Z.PLTCM_EQUIPMENT_LIST, Z.CGL_EQUIPMENT_LIST, Z.EQUIPMENT_LIST, Z.HSM_EQUIPMENT_LIST, Z.TOURS].forEach(function (v) { walk(v, 0); });
            c.L.control.open('c_shape');
            texts.push(c.doc.getElementById('control-dialog').textContent);
            assert(!texts.some(function (t) { return /\bAFC\b/.test(t); }), 'AFC が残っています');
            assert(texts.some(function (t) { return /ASC/.test(t); }), 'ASC がありません');
        });

        // ============================================================
        // 正常系：英語の名前・あいまい検索・設備の略称
        // ============================================================
        runCaseOn('N-226', '正常系(V25 英語の名前)', '英語へ切り替えると、機器一覧・区分・詳細・3D画面の札・運転モニタ・用語集の名前だけが英語になり、説明は日本語のままで、設定が残ること', 'pltcm', function (c) {
            const Z = c.Z;
            const JA = /[぀-ヿ一-鿿]/;
            [Z.EQUIPMENT_LIST, Z.PLTCM_EQUIPMENT_LIST, Z.CGL_EQUIPMENT_LIST, Z.STEEL_EQUIPMENT_LIST, Z.HSM_EQUIPMENT_LIST].forEach(function (l) { l.forEach(function (e) { assert(e.enName && !JA.test(e.enName), '英語名がありません：' + e.id); }); });
            [Z.EQUIPMENT_AREAS, Z.PLTCM_AREAS, Z.CGL_AREAS, Z.STEEL_AREAS, Z.HSM_AREAS].forEach(function (l) { l.forEach(function (a) { assert(Z.AREA_EN[a.id] && !JA.test(Z.AREA_EN[a.id]), '区分の英語名がありません：' + a.id); }); });
            Z.GLOSSARY.forEach(function (g) { assert(g.en && !JA.test(g.en) && g.enAlias.every(function (w) { return !JA.test(w); }), '用語の英語名がありません：' + g.term); });
            const id = 'pltcm_bridle1';
            const eq = Z.PLTCM_EQUIPMENT_MAP[id];
            c.im.selectEquipment(id, false);
            const pick = function (q) { return Array.from(c.doc.querySelectorAll(q)).map(function (e) { return e.textContent; }); };
            const buttons = c.doc.querySelectorAll('[data-name-lang="en"]');
            assert(buttons.length === 3, '切替は、機器一覧・表示設定・用語集の3か所のはずです：' + buttons.length);
            const pills = pick('#step-pills button, .step-pill').join();
            buttons[0].click();
            assert(pick('.item-name').concat(pick('.area-title')).every(function (t) { return !JA.test(t); }), '機器一覧に日本語が残っています');
            assert(pick('.item-name').length === Z.PLTCM_EQUIPMENT_LIST.length, '機器一覧の数が変わりました');
            assert(c.doc.querySelector('.detail-name').textContent === eq.enName && c.doc.querySelector('.detail-en').textContent === eq.name, '詳細の名前が違います');
            assert(JA.test(c.doc.querySelector('.detail-text').textContent), '説明まで変わりました');
            assert(c.doc.getElementById('selection-name').textContent === eq.enName, '選択中の名前が違います');
            assert(pick('.label-3d-pin').every(function (t) { return t.length > 1 && !JA.test(t); }), '3D画面の札に日本語が残っています');
            c.ui.updateUI();
            assert(pick('.active-chip').every(function (t) { return !JA.test(t); }), '運転モニタに日本語が残っています');
            assert(pick('#step-pills button, .step-pill').join() === pills, '工程の名前まで変わりました');
            c.L.openGlossary('ルーパー');
            const it = c.doc.querySelector('.glossary-item.is-target');
            assert(it && it.querySelector('.glossary-term').firstChild.textContent === 'Looper' && /ルーパー/.test(it.textContent) && /板をためて/.test(it.textContent), '用語集の表示が違います');
            assert(c.win.localStorage.getItem('zrm.nameLang') === 'en', '設定が残りません');
            assert(Array.from(buttons).every(function (b) { return b.getAttribute('aria-pressed') === 'true'; }), 'ほかの切替ボタンと合っていません');
            c.doc.querySelector('#glossary-dialog [data-name-lang="ja"]').click();
            assert(c.doc.querySelector('.detail-name').textContent === eq.name && pick('.glossary-term').some(function (t) { return t.indexOf('ルーパー') === 0; }), '日本語へ戻りません');
        });

        runCaseOn('N-227', '正常系(V25 機器の検索)', '機器一覧を、日本語・英語・カナの違い・打ち間違い・用語の言い換えで探せ、よく合う物が先頭になること', 'pltcm', function (c) {
            const found = function (q) { type(c, 'equipment-search', q); return Array.from(c.doc.querySelectorAll('.tree-item')).map(function (e) { return e.dataset.eqId; }); };
            const all = c.Z.PLTCM_EQUIPMENT_LIST.length;
            assert(found('').length === all, '始めの一覧が全部ではありません');
            ['ブライドル', 'ぶらいどる', 'ﾌﾞﾗｲﾄﾞﾙ', 'bridle', 'BRIDLE', 'Bridle Roll', 'bridel', 'briddle', 'プライドル', 'ブライドルロル'].forEach(function (q) {
                const r = found(q);
                assert(r.indexOf('pltcm_bridle1') !== -1 && r.length < 40, q + ' で見つからないか、多すぎます：' + r.length);
            });
            ['por', 'ペイオフリール', 'uncoiler', 'pay off reel', 'payoff'].forEach(function (q) { assert(found(q).indexOf('pltcm_por1') !== -1, q + ' で見つかりません'); });
            ['welder', 'ようせつき', '溶接機', '溶接気'].forEach(function (q) { assert(found(q).indexOf('pltcm_welder') !== -1 || found(q).some(function (id) { return /weld/.test(id); }), q + ' で見つかりません'); });
            // 短い略語は、英単語の途中では当たらない
            assert(found('por').every(function (id) { const e = c.Z.PLTCM_EQUIPMENT_MAP[id]; return /(^|[^a-z])por/i.test([e.name, e.enName, e.shortName, e.description].join(' ').normalize('NFKC')) || /ペイオフ|Pay-Off/i.test(e.name + e.enName); }), 'por で、support などに当たっています');
            assert(found('酸洗 タンク').length >= 1 && found('tank pickling').length >= 1, '2つの言葉で探せません');
            assert(!c.doc.querySelector('.search-note') || found('bridle') && !c.doc.querySelector('#equipment-tree .search-note'), 'そのままの言葉で見つかったのに、近い言葉の案内が出ています');
            found('bridel');
            assert(c.doc.querySelector('#equipment-tree .search-note'), '近い名前を出した案内がありません');
            // Enter は、よく合う物を選ぶ
            type(c, 'equipment-search', 'notcher');
            c.doc.getElementById('equipment-search').dispatchEvent(new c.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            assert(/notch/i.test(c.Z.PLTCM_EQUIPMENT_MAP[c.im.getSelectedId()].enName), 'Enter で選ばれた機器が違います：' + c.im.getSelectedId());
            assert(found('zzzzqqqq').length === 0 && c.doc.querySelector('.tree-empty'), '無い言葉で、何か出ています');
        });

        runCaseOn('N-228', '正常系(V25 設備の略称)', '鉄鋼の設備とラインの略称が用語集にあり、略称・日本語名・英語名のどれでも先頭に出て、会社で違う略称にはその説明があること', 'zrm', function (c) {
            const Z = c.Z;
            const WANT = [['PL-TCM', '酸洗冷延', 'pltcm'], ['CGL', '溶融亜鉛めっきライン', 'continuous galvanizing'], ['CAL', '連続焼鈍ライン', 'continuous annealing line'], ['RCM', '冷間リバースミル', 'reversing cold mill'], ['ZRM', '20段圧延機', '20-high'], ['APL', '焼鈍酸洗ライン', 'annealing and pickling'],
                ['TCM', 'タンデム冷間圧延機', 'tandem cold mill'], ['スキンパスミル', 'SPM', 'skin pass mill'], ['DCR', '二次冷間圧延', 'double cold reduction'], ['CDCM', '連続酸洗冷延設備', 'descaling'], ['CAPL', '冷延APL', 'annealing and processing'], ['CAGL', '連続焼鈍溶融めっき兼用', 'annealing and galvanizing'], ['HAPL', '熱延APL', 'hot annealing'], ['POL', '酸洗・塗油ライン', 'pickling and oiling']];
            WANT.forEach(function (w) {
                w.forEach(function (q) {
                    const r = Z.searchGlossary(q);
                    assert(r && !r.near && r.hits.slice(0, 3).some(function (h) { return h.item.term === w[0]; }), q + ' で ' + w[0] + ' が上位に出ません：' + (r ? r.hits.slice(0, 3).map(function (h) { return h.item.term; }) : ''));
                });
                assert(Z.searchGlossary(w[0]).hits[0].item.term === w[0], w[0] + ' が先頭に出ません');
            });
            const text = function (t) { return Z.GLOSSARY.find(function (g) { return g.term === t; }).text; };
            ['PL-TCM', 'CDCM', 'CAPL', 'CAGL'].forEach(function (t) { assert(/会社/.test(text(t)), t + ' に、会社で呼び方が違う説明がありません'); });
            assert(/ステンレス/.test(text('CAPL')) && /普通鋼/.test(text('CAPL')), 'CAPL の2つの意味がありません');
            // 画面：打ち間違いでも出る。説明の中の略称も、用語として拾える
            c.L.openGlossary();
            type(c, 'glossary-search', 'galvanising line');
            const items = Array.from(c.doc.querySelectorAll('.glossary-item')).map(function (e) { return e.dataset.term; });
            assert(items.indexOf('CGL') !== -1 && c.doc.querySelector('#glossary-list .search-note'), 'つづり違いで見つかりません：' + items);
            assert(Z.findTerms('PL-TCMは、CGLの前の設備', 5).map(function (g) { return g.term; }).join() === 'PL-TCM,CGL', '文の中の略称を正しく拾えません');
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCaseOn('E-150', '想定外(V25 SPM・TLVの切替)', '使う・使わないに真偽以外を渡すと断り、保存データが壊れていても「使う」として扱い、開閉量が範囲を出ないこと', 'cgl', function (c) {
            BAD.concat(['true', 0, 1, 'false']).forEach(function (v) {
                assert(c.e.setSpmUse(v) === false && c.e.setLevelerUse(v) === false && c.e.state.spmUse === true && c.e.state.tlUse === true, '不正な値で変わりました：' + String(v));
                const k = c.m.setLeveler(v);
                assert(k >= 0 && k <= 1, 'レベラーの開きが範囲を出ました：' + String(v));
                c.app.saveRecord();
                const raw = JSON.parse(c.win.sessionStorage.getItem(c.Z.sessionResume.KEY));
                raw.spmUse = v; raw.tlUse = v;
                c.win.sessionStorage.setItem(c.Z.sessionResume.KEY, JSON.stringify(raw));
                const r = c.Z.sessionResume.load();
                assert(r && r.spmUse === true && r.tlUse === true, '記録の読込みが違います：' + String(v));
            });
            // 何度も続けて切り替えても、姿が壊れない
            c.e.setPlaying(true);
            for (let n = 0; n < 60; n++) { c.e.setSpmUse(n % 2 === 0); c.e.setLevelerUse(n % 3 === 0); c.e.update(DT); assert(c.e.state.spmPos >= 0 && c.e.state.spmPos <= 1 && c.e.state.tlPos >= 0 && c.e.state.tlPos <= 1, '開きが範囲を出ました'); }
            ['midLooperPos', 'levelerOpen'].forEach(function (k) {
                assert(c.e.setManualOverride(k, 'x') === false && c.e.setManualOverride(k, NaN) === false, k + ' が文字を受け付けました');
                [-5, 9].forEach(function (v) { c.e.setManualOverride(k, v); assert(c.m.midLooper.getPos() >= 0 && c.m.midLooper.getPos() <= 1, k + ' で範囲を出ました：' + v); });
            });
        });

        runCase('E-151', '想定外(V25 スナバーロール)', '速さが不正・欠けている・逆向きの時に、押さえる側（安全側）か範囲内になり、例外にならないこと', function () {
            ['pltcm', 'cgl'].forEach(function (line) {
                const c = open(line);
                const K = c.Z.sequenceKit;
                [NaN, undefined, {}, 'x'].forEach(function (v) { assert(K.snubPress(v) === 1, '不明な速さで開いています：' + String(v)); });
                BAD.concat([0, 0.1, -3]).forEach(function (v) {
                    const p = K.snubPress(v);
                    assert(p >= 0 && p <= 1, '範囲を出ました：' + String(v));
                    c.m.setBridleSnubs(v);
                    c.m.setBridleSnubs({ entry: v, proc: v, mid: v, exit: v, trim: v, mill: v });
                    c.m.bridles.forEach(function (b) { b.setSnub(v); assert(b.group.position.y <= 0 && b.group.position.y >= -SNUB_OPEN - 1e-9, b.id + ' が範囲を出ました：' + String(v)); });
                });
                assert(K.snubPress(-3) === 0, '戻り向きの運転で押さえています');
                c.e.reset();
                c.app.switchLine('zrm');
            });
        });

        runCaseOn('E-152', '想定外(V25 走間カット)', '刃の台の動き・切った後の板の色へ不正な値を渡しても、例外を出さず、形が数のままであること', 'cgl', function (c) {
            BAD.concat([0.5]).forEach(function (v) {
                c.m.exitShear.setCut(v, v);
                c.m.exitShear.setCut(0.5, v);
                c.m.setTailLook(v, v);
                c.m.setTailLook(0, { c: v, w: v });
                c.m.exitShear.setCut(0, 0);
                let bad = 0;
                c.im.getMeshes('cgl_exit_shear').forEach(function (m) { m.updateWorldMatrix(true, false); if (!m.matrixWorld.elements.every(isFinite)) bad++; });
                assert(bad === 0, '刃の位置が壊れました：' + String(v));
            });
        });

        runCaseOn('E-153', '想定外(V25 検索の言葉)', '長すぎる文・記号だけ・タグ・特別な名前・文字以外を渡しても、止まらず、短い時間で終わり、文字として扱うこと', 'pltcm', function (c) {
            const F = c.Z.fuzzySearch;
            const words = ['a'.repeat(100000), 'あ'.repeat(5000), 'ﷺ'.repeat(200), '<img src=x onerror=alert(1)>', '<script>', '__proto__', 'constructor', 'toString', '.*+?^${}()|[]\\', '###', '　', '\u0000', '\ud83d', '😀', 'ー', '・・', "' OR 1=1 --"];
            words.forEach(function (q) {
                const t0 = c.win.performance.now();
                type(c, 'equipment-search', q);
                c.Z.searchGlossary(q);
                assert(c.win.performance.now() - t0 < 400, '時間が掛かりすぎます：' + q.slice(0, 12) + ' ' + (c.win.performance.now() - t0).toFixed(0) + 'ms');
                assert(!c.doc.querySelector('#equipment-tree img, #equipment-tree script'), '入力がタグとして入りました');
                assert(c.doc.querySelector('#equipment-tree').childElementCount > 0, '一覧が空のままです：' + q.slice(0, 12));
            });
            BAD.concat([true, 5, function () { return 'x'; }]).forEach(function (v) {
                assert(typeof F.normalize(v) === 'string', '文字以外で壊れました：' + String(v));
                const r = c.Z.searchGlossary(v);
                assert(r === null || Array.isArray(r.hits), '用語の検索が壊れました：' + String(v));
                assert(Array.isArray(c.Z.glossarySynonyms(v)), '言い換えが壊れました：' + String(v));
                const ix = F.createIndex(v, function () { return { names: ['a'], texts: [] }; });
                assert(ix.search('a').hits.length >= 0, '索引が壊れました：' + String(v));
            });
            assert(F.distanceIn('', 'abc') === 0 && F.distanceIn('abc', '') === 3, '空の文字で壊れました');
            // 短い言葉は、1文字違いの別の言葉に化けない
            assert(c.Z.searchGlossary('CGX').hits.length === 0, '3文字の略称が、別の略称に当たりました');
        });

        runCaseOn('E-154', '想定外(V25 名前の言語)', '使えない言語・壊れた保存値・英語名の無い機器でも、日本語の名前で出て、例外にならないこと', 'cgl', function (c) {
            const N = c.Z.nameLang;
            BAD.concat(['EN', 'fr', '__proto__', ['en'], { toString: function () { return 'en'; } }]).forEach(function (v) { assert(N.set(v) === false && N.get() === 'ja', '使えない言語を受け付けました：' + String(v)); });
            N.set('en');
            assert(N.nameOf({ name: '名', enName: '' }) === '名' && N.shortOf({ name: '名', shortName: '' }) === '名' && N.areaOf({ id: '__proto__', name: '区' }) === '区' && N.areaOf({ id: undefined, name: '区' }) === '区' && N.termOf({ term: '語' }) === '語', '英語名が無い時に、日本語が出ません');
            assert(N.shortOf({ enName: '(Only)', name: 'a' }) === '(Only)', '短い名前が空になりました');
            let n = 0;
            N.onChange('x');
            N.onChange(function () { n += 1; });
            N.set('en');
            assert(n === 0, '変わっていないのに知らせています');
            N.set('ja');
            assert(n === 1, '変わったのに知らせません');
        });
    };
})(window);
