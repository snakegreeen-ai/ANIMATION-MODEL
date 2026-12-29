/**
 * V7 追加テスト：CGL（連続溶融亜鉛めっきライン）、工程の推移、ライン切替、画面操作
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV7Tests = function (runCase, assert, getApp, meshesOf) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const RC_LINES = LINES.filter(function (l) { return l !== 'steel'; });     // 製銑・製鋼にはロール組替がない

        function engineOf(app, line) { return { zrm: app.simEngine, pltcm: app.pltcmEngine, cgl: app.cglEngine, steel: app.steelEngine, hsm: app.hsmEngine }[line]; }
        function rootOf(app, line) { return (line === 'zrm' ? app.models : app[line + 'Model'] || {}).root; }
        function open(line) {
            const ctx = getApp();
            ctx.app.switchLine(line);
            const e = engineOf(ctx.app, line);
            e.reset();
            e.setPlaying(false);
            return { win: ctx.win, app: ctx.app, engine: e, root: rootOf(ctx.app, line), doc: ctx.win.document };
        }
        function close(c) {
            c.engine.reset();
            c.app.interactionMgr.selectEquipment(null, false);
            c.app.switchLine('zrm');
        }
        /** 工程 step の進み t（0〜1）、cyc 周目の姿勢にする */
        function pose(e, step, t, cyc) {
            e.state.cycleCount = cyc;
            e.state.stepIndex = step;
            e.state.stepElapsed = e.state.steps[step].durationSec * t;
            e.clearManualOverrides();
        }
        /** 見えている全部品の位置（ワールド座標の外接箱）を記録する */
        function snapshot(c) {
            const T = c.win.THREE;
            const out = new Map();
            c.root.updateMatrixWorld(true);
            const visit = function (o, id) {
                if (!o.visible) return;
                const tag = o.userData.equipmentId || o.name || id;
                if (o.isMesh && !(o.material && o.material.opacity === 0)) {
                    const g = o.geometry;
                    if (!g.boundingBox || g.attributes.position.version > 0) g.computeBoundingBox();
                    const a = g.boundingBox.min.clone().applyMatrix4(o.matrixWorld);
                    const b = g.boundingBox.max.clone().applyMatrix4(o.matrixWorld);
                    out.set(o.uuid, { id: tag || o.geometry.type, v: new T.Box3().setFromPoints([a, b]) });
                }
                o.children.forEach(function (ch) { visit(ch, tag); });
            };
            visit(c.root, '');
            return out;
        }
        /** 2つの記録の差（出現・消失・limit以上の移動）を、部品名の一覧で返す */
        function differences(a, b, limit, ignore) {
            const bad = new Set();
            const add = function (id, what) { if (!ignore || !ignore.test(id)) bad.add(id + what); };
            a.forEach(function (p, k) {
                const q = b.get(k);
                if (!q) add(p.id, '消失');
                else if (Math.max(p.v.min.distanceTo(q.v.min), p.v.max.distanceTo(q.v.max)) > limit) add(p.id, '移動');
            });
            b.forEach(function (q, k) { if (!a.has(k)) add(q.id, '出現'); });
            return Array.from(bad);
        }
        /** 全工程の継ぎ目を2周分調べる。back は2周目以降に戻る工程 */
        function seamErrors(c, back, ignore) {
            const n = c.engine.state.steps.length;
            const errs = [];
            for (let cyc = 0; cyc < 2; cyc++) {
                for (let i = cyc ? back : 0; i < n; i++) {
                    const last = i === n - 1;
                    pose(c.engine, i, 0.99999, cyc);
                    const a = snapshot(c);
                    pose(c.engine, last ? back : i + 1, 0, last ? cyc + 1 : cyc);
                    const d = differences(a, snapshot(c), 0.05, ignore);
                    if (d.length) errs.push(cyc + '周目 工程' + (i + 1) + '→: ' + d.slice(0, 5).join(','));
                }
            }
            return errs;
        }
        function runUntil(e, done, maxSec) {
            for (let s = 0; s < maxSec && !done(); s += 0.1) e.update(0.1);
            return done();
        }
        function key(c, k, target) {
            (target || c.doc.body).dispatchEvent(new c.win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        }
        const shown = function (c, el) { return Boolean(el) && c.win.getComputedStyle(el).display !== 'none' && !el.closest('[hidden]'); };

        // ============================================================
        // CGL
        // ============================================================
        runCase('N-31', '正常系(CGL構成)', 'CGL 226機器の3Dモデル1対1対応と、指定された設備・並び順がそろっていること', function () {
            const c = open('cgl');
            const Z = c.win.ZRM;
            const L = Z.CGL_LAYOUT;
            assert(Z.CGL_EQUIPMENT_LIST.length === 226 && Object.keys(Z.CGL_EQUIPMENT_MAP).length === 226, '機器数が226ではありません: ' + Z.CGL_EQUIPMENT_LIST.length);
            const none = Z.CGL_EQUIPMENT_LIST.filter(function (eq) { return !meshesOf(c.root, eq.id).length || eq.description.length < 20 || !eq.specs.length; });
            assert(!none.length, 'モデルまたは解説がありません: ' + none.map(function (e) { return e.id; }).join(','));
            c.root.traverse(function (o) { assert(!o.isMesh || !o.userData.equipmentId || Z.CGL_EQUIPMENT_MAP[o.userData.equipmentId], '未登録の機器ID: ' + o.userData.equipmentId); });
            const order = [L.POR1.x, L.POR2.x, L.WELDER_X, L.LOOPERS.entry.x0, L.DIP_X, L.CELL_X, L.RINSE_X, L.FURNACE_ZONES[0].x0 !== undefined ? L.FURNACE_ZONES[0].x0 : L.TURN_X - 1,
                L.POT_X, L.COOL_X, L.LOOPERS.mid.x0, L.SPM_X, L.TL_X, L.COATER_X, L.LOOPERS.exit.x0, L.TRIMMER_X, L.INSPECT_X, L.OILER_X, L.SHEAR_X, L.TR1.x, L.TR2.x];
            order.forEach(function (x, i) { assert(isFinite(x) && (!i || x > order[i - 1]), '設備の並び順が不正です: ' + i + '番目 ' + order[i - 1] + '→' + x); });
            assert(L.LOOPERS.entry.yHigh - L.LOOPERS.entry.yLow > 4 && L.LOOPERS.mid.yHigh - L.LOOPERS.mid.yLow > 4 && L.LOOPERS.exit.yHigh - L.LOOPERS.exit.yLow > 4, 'ルーパーが縦型になっていません');
            close(c);
        });

        runCase('N-32', '正常系(CGL連続運転)', '3周の連続運転で、溶接中も巻取切替中もめっき速度が落ちず、巻取リールは固定位置のままであること', function () {
            const c = open('cgl');
            const e = c.engine;
            const v = new c.win.THREE.Vector3();
            const at = function (i) { c.root.updateMatrixWorld(true); return c.app.cglModel.reels[i].coil.group.getWorldPosition(v).clone(); };
            const home = [at(0), at(1)];
            const seen = new Set();
            const speeds = {};
            e.setPlaying(true);
            for (let s = 0; e.state.cycleCount < 3 && s < 9500; s++) {
                e.update(0.1);
                const type = e.state.steps[e.state.stepIndex].type;
                const t = e.state.telemetry;
                seen.add(type);
                if (e.state.stepIndex >= 2) speeds[type] = Math.min(speeds[type] === undefined ? 1e9 : speeds[type], t.lineSpeedMpm);
                [t.entryLooperPct, t.exitLooperPct].forEach(function (p) { assert(p >= 0 && p <= 100, 'ルーパー量が範囲外です: ' + p); });
                if (s % 40 === 0) [0, 1].forEach(function (i) { assert(at(i).distanceTo(home[i]) < 0.01, '巻取リールの位置が動きました（カローゼルになっています）'); });
            }
            assert(e.state.cycleCount === 3 && seen.size === 8, '3周できません: ' + e.state.cycleCount + '周 / ' + seen.size + '工程');
            const vals = Object.keys(speeds).map(function (k) { return speeds[k]; });
            assert(Math.min.apply(null, vals) > 0 && Math.max.apply(null, vals) === Math.min.apply(null, vals), 'めっき速度が一定ではありません: ' + JSON.stringify(speeds));
            close(c);
        });

        runCase('N-33', '正常系(CGL製品切替)', 'GI⇔GAの切替で合金化炉と移動冷却器が入れ替わり、停止中でも最後まで動くこと', function () {
            const c = open('cgl');
            const e = c.engine;
            const read = function () { const p = c.app.cglModel.getProductPose(); return JSON.stringify([p.furnaceZ, p.coolerZ, p.gate].map(function (x) { return Math.round(x * 1000) / 1000 + 0; })); };
            const before = read();
            assert(e.setProductMode('GA') === true, 'GAへ切り替わりません');
            assert(runUntil(e, function () { return e.state.gaPos === 1; }, 60), '停止中に切替が終わりません');
            assert(read() !== before, '合金化炉が動いていません');
            e.setPlaying(true);
            e.update(0.1);
            assert(e.state.telemetry.gaTempC > 0 && e.state.telemetry.coatingGsm < 90, 'GAの運転条件になっていません');
            e.setProductMode('GI');
            assert(runUntil(e, function () { return e.state.gaPos === 0; }, 60), 'GIへ戻りません');
            assert(read() === before, '元の位置へ戻っていません');
            close(c);
        });

        // ============================================================
        // 工程の推移・ライン切替
        // ============================================================
        runCase('N-34', '正常系(推移 CGL)', 'CGLの全工程の切替わりで、全部品が出現・消失・瞬間移動しないこと（2周）', function () {
            const c = open('cgl');
            const errs = seamErrors(c, 2);
            close(c);
            assert(!errs.length, errs.join(' / '));
        });

        runCase('N-35', '正常系(推移 PLTCM)', 'PLTCMの全工程の切替わりで、全部品が出現・消失・瞬間移動しないこと（2周）', function () {
            const c = open('pltcm');
            // カローゼルは半周ごとに2本のマンドレルの役割が入れ替わる（見た目は同じ）。コイルの連続性はN-25で確認する
            const errs = seamErrors(c, 2, /^pltcm_carousel_tr$/);
            close(c);
            assert(!errs.length, errs.join(' / '));
        });

        runCase('N-36', '正常系(推移 ZRM)', 'ZRMの全工程の切替わりで、全部品が出現・消失・瞬間移動しないこと（2周）', function () {
            const c = open('zrm');
            const errs = seamErrors(c, 0, /^zrm_flow_arrows$/);
            close(c);
            assert(!errs.length, errs.join(' / '));
        });

        runCase('N-37', '正常系(払出し帯鋼)', '通板の先端・尾端が少しずつ進み、帯鋼が一瞬で全長現れないこと', function () {
            const K = getApp().win.ZRM.sequenceKit;
            const len = function (r) { return r ? r[1] - r[0] : 0; };
            const order = ['load', 'thread', 'steady', 'weld', 'run'];
            let prev = null;
            order.forEach(function (ph) {
                for (let i = 0; i <= 400; i++) {
                    const p = K.payoffStrip(ph, i / 400);
                    if (prev) ['lead', 'fol'].forEach(function (k) { assert(Math.abs(len(p[k]) - len(prev[k])) < 0.06, ph + ' t=' + i / 400 + ' で帯鋼が急に変わりました: ' + k); });
                    prev = p;
                }
            });
        });

        runCase('N-38', '正常系(ロール組替)', '組替のある4ラインとも、組替の後は中断した工程・時刻から運転を再開すること（2回連続）', function () {
            RC_LINES.forEach(function (line) {
                const c = open(line);
                const e = c.engine;
                for (let k = 1; k <= 2; k++) {
                    pose(e, 3, 0.4, 0);
                    const at = e.state.stepElapsed;
                    e.startRollChange();
                    assert(e.state.mode === 'roll_change', line + ': 組替に入りません');
                    assert(runUntil(e, function () { return e.state.mode === 'rolling'; }, 200), line + ': 組替が終わりません');
                    assert(e.state.stepIndex === 3 && Math.abs(e.state.stepElapsed - at) < 0.3, line + ': 中断位置へ戻りません（工程' + e.state.stepIndex + ' ' + e.state.stepElapsed.toFixed(2) + '秒）');
                    assert(e.state.isPlaying && e.state.rollChangeCompletedCount === k, line + ': 組替後に運転を再開していません');
                }
                close(c);
            });
        });

        runCase('N-39', '正常系(ライン切替)', '長時間運転・組替・操作をしても別のラインへ勝手に切り替わらず、表示は常に1ラインだけであること', function () {
            const c0 = getApp();
            LINES.concat(LINES).forEach(function (line) {
                const c = open(line);
                c.engine.setSpeedMultiplier(10);
                c.engine.setPlaying(true);
                const check = function (when) {
                    assert(c.app.getActiveLineId() === line, line + ' から勝手に切り替わりました: ' + when);
                    LINES.forEach(function (o) {
                        if (!rootOf(c.app, o)) return;      // まだ組み立てていないライン
                        assert(rootOf(c.app, o).visible === (o === line), line + ' 表示中に ' + o + ' の表示が不正です: ' + when);
                        assert(o === line || !engineOf(c.app, o).state.isPlaying, line + ' 表示中に ' + o + ' が動いています');
                    });
                };
                for (let s = 0; s < 300; s++) c.engine.update(0.1);
                check('300秒運転後');
                if (c.engine.startRollChange) c.engine.startRollChange();
                for (let s = 0; s < 80; s++) c.engine.update(0.1);
                check('組替後');
                c.engine.setSpeedMultiplier(1);
                const pressed = c.doc.querySelectorAll('.btn-line[aria-pressed="true"]');
                assert(pressed.length === 1 && pressed[0].dataset.line === line, 'ライン選択の表示が一致しません');
            });
            c0.app.switchLine('zrm');
        });

        runCase('N-40', '正常系(再読込)', '直前に見ていたラインを覚え、再読込後にそこから始められること', function () {
            const c = open('pltcm');
            const mem = c.win.ZRM.lineMemory;
            assert(mem.load() === 'pltcm', 'PLTCMを覚えていません: ' + mem.load());
            c.app.switchLine('zrm');
            assert(mem.load() === 'zrm', 'ZRMへ更新されていません');
        });

        // ============================================================
        // 画面
        // ============================================================
        runCase('N-41', '正常系(UI ライン別項目)', 'ラインごとに必要な操作だけが出て、工程と視点の名前が画面幅に収まること', function () {
            const want = { zrm: ['pass-count-select'], pltcm: ['toggle-inspection', 'toggle-repeat'], cgl: ['toggle-repeat', '[data-product]'], steel: ['toggle-repeat'], hsm: ['toggle-repeat', 'btn-roll-change'] };
            ['zrm', 'pltcm', 'cgl'].forEach(function (l) { want[l].push('btn-roll-change'); });
            const all = ['pass-count-select', 'toggle-inspection', 'toggle-repeat', '[data-product]', 'btn-roll-change'];
            LINES.forEach(function (line) {
                const c = open(line);
                all.forEach(function (id) {
                    const el = id[0] === '[' ? c.doc.querySelector(id) : c.doc.getElementById(id);
                    assert(shown(c, el) === (want[line].indexOf(id) !== -1), line + ': 操作の表示が不正です ' + id);
                });
                const pills = c.doc.getElementById('step-pills');
                assert(pills.children.length === c.engine.state.steps.length, line + ': 工程ボタンの数が違います');
                assert(pills.scrollWidth <= pills.clientWidth + 1, line + ': 工程が横にはみ出しています');
                const keys = Object.keys({ zrm: c.win.ZRM.CAMERA_PRESETS, pltcm: c.win.ZRM.PLTCM_CAMERA_PRESETS, cgl: c.win.ZRM.CGL_CAMERA_PRESETS, steel: c.win.ZRM.STEEL_CAMERA_PRESETS, hsm: c.win.ZRM.HSM_CAMERA_PRESETS }[line]);
                assert(c.doc.querySelectorAll('#camera-presets .btn-view').length === keys.length, line + ': 視点ボタンの数が違います');
                c.engine.state.steps.forEach(function (st) {
                    const task = c.win.ZRM.UI_PROFILES[line].task[st.type];
                    assert(task && keys.indexOf(task.view) !== -1, line + ': 工程の視点がありません ' + st.type);
                });
                const box = c.doc.querySelector('.view-bar').getBoundingClientRect();
                Array.from(c.doc.querySelectorAll('.btn-view')).forEach(function (b) { assert(b.getBoundingClientRect().right <= box.right + 1, line + ': 視点ボタンがはみ出しています'); });
                Array.from(c.doc.querySelectorAll('.metric-value')).forEach(function (v) { assert(v.textContent && v.textContent.indexOf('undefined') === -1 && v.textContent.indexOf('NaN') === -1, line + ': モニタの値が不正です'); });
                close(c);
            });
        });

        runCase('N-42', '正常系(UI 配色)', '黒基調・白基調の両方で、文字と背景の明暗比が読みやすい値（4.5以上）であること', function () {
            const c = open('zrm');
            const theme = c.app.uiCtrl.theme;
            const before = theme.getTheme();
            const lum = function (rgb) {
                const p = rgb.map(function (x) { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
                return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
            };
            const color = function (name) {
                const h = c.win.getComputedStyle(c.doc.documentElement).getPropertyValue(name).trim();
                return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); });
            };
            const ratio = function (a, b) { const x = lum(color(a)); const y = lum(color(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
            const bgs = {};
            ['dark', 'light'].forEach(function (name) {
                assert(theme.setTheme(name) === true, '配色が切り替わりません');
                [['--text', '--bg-panel'], ['--text', '--bg-raised'], ['--text-muted', '--bg-panel'], ['--text-muted', '--bg-bar'], ['--text-muted', '--bg-raised'], ['--on-accent', '--accent'], ['--accent', '--bg-panel'], ['--info', '--bg-panel']].forEach(function (p) {
                    assert(ratio(p[0], p[1]) >= 4.5, name + ': ' + p.join(' と ') + ' の明暗比が不足 ' + ratio(p[0], p[1]).toFixed(2));
                });
                bgs[name] = lum(color('--bg-panel'));
            });
            assert(bgs.dark < 0.1 && bgs.light > 0.8, '黒基調・白基調になっていません');
            theme.setTheme(before);
            close(c);
        });

        runCase('N-43', '正常系(UI キー操作)', '再生・工程移動・視点・検索・解除をキーボードだけで行えること', function () {
            const c = open('cgl');
            const e = c.engine;
            key(c, ' ');
            assert(e.state.isPlaying === true, 'スペースで再生しません');
            key(c, ' ');
            assert(e.state.isPlaying === false, 'スペースで停止しません');
            key(c, 'ArrowRight');
            assert(e.state.stepIndex === 1, '→で次の工程へ進みません');
            key(c, 'ArrowLeft');
            assert(e.state.stepIndex === 0, '←で前の工程へ戻りません');
            key(c, '3');
            assert(c.doc.querySelector('.btn-view.is-active').dataset.view === Object.keys(c.win.ZRM.CGL_CAMERA_PRESETS)[2], '数字キーで視点が変わりません');
            const search = c.doc.getElementById('equipment-search');
            key(c, '/');
            assert(c.app.uiCtrl && !c.doc.getElementById('panel-left').classList.contains('is-hidden'), '検索で機器一覧が開きません');
            search.value = 'エアナイフ';
            search.dispatchEvent(new c.win.Event('input'));
            const playing = e.state.isPlaying;
            key(c, ' ', search);
            assert(e.state.isPlaying === playing, '文字入力中にスペースで再生が切り替わりました');
            key(c, 'Enter', search);
            assert(c.app.interactionMgr.getSelectedId() === 'cgl_air_knife', 'Enterで先頭の候補が選ばれません: ' + c.app.interactionMgr.getSelectedId());
            assert(shown(c, c.doc.getElementById('selection-chip')), '選択中の機器名が出ません');
            key(c, 'Escape');
            assert(c.app.interactionMgr.getSelectedId() === null, 'Escで選択が解除されません');
            search.value = '';
            search.dispatchEvent(new c.win.Event('input'));
            close(c);
        });

        runCase('N-44', '正常系(UI 透過の自動復帰)', '地下・電気室の視点で自動的に透けた床や壁が、他の視点で元へ戻り、手動の設定は残ること', function () {
            const views = { zrm: ['basement', 'electrical'], pltcm: ['basement_coolant', 'electrical'], cgl: ['basement', 'electrical'], hsm: ['coiler', 'electrical'] };
            Object.keys(views).forEach(function (line) {
                const c = open(line);
                const im = c.app.interactionMgr;
                const ui = c.app.uiCtrl;
                im.setFloor1Transparent(false);
                im.setElecWallTransparent(false);
                ui.goView('overview');
                ui.goView(views[line][0]);
                assert(im.getFloor1Transparent() === true, line + ': 地下の視点で床が透けません');
                ui.goView(views[line][1]);
                assert(im.getElecWallTransparent() === true && im.getFloor1Transparent() === false, line + ': 電気室の視点で透過が入れ替わりません');
                ui.goView('overview');
                assert(im.getElecWallTransparent() === false, line + ': 全体へ戻っても壁が透けたままです');
                const box = c.doc.getElementById('toggle-floor1');
                box.click();
                ui.goView('entry');
                assert(im.getFloor1Transparent() === true && box.checked, line + ': 手動で透かした床が勝手に戻りました');
                box.click();
                assert(im.getFloor1Transparent() === false, line + ': 手動で戻せません');
                close(c);
            });
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-29', '想定外(CGL入力)', 'CGLエンジンへの不正な速度・製品・工程・単独操作の拒否', function () {
            const e = getApp().win.ZRM.createCglEngine(null);
            [NaN, Infinity, 0, -1, '2', null, true].forEach(function (v) { assert(e.setSpeedMultiplier(v) === false, '不正な速度を受理: ' + v); });
            ['gi', '', null, undefined, 1, {}, '__proto__'].forEach(function (v) { assert(e.setProductMode(v) === false, '不正な製品を受理: ' + v); });
            [-1, e.state.steps.length, 1.5, NaN, '1', null].forEach(function (v) { assert(e.jumpToStep(v) === false, '不正な工程を受理: ' + v); });
            ['', '__proto__', 'constructor', null, 5].forEach(function (k) { assert(e.setManualOverride(k, 1) === false, '不正な操作名を受理: ' + k); });
            [NaN, Infinity, 'abc', undefined].forEach(function (v) { assert(e.setManualOverride('gaPosition', v) === false, '不正な操作量を受理: ' + v); });
            [NaN, -1, 0, null, 'x'].forEach(function (v) { e.update(v); });
            assert(e.state.stepElapsed === 0 && e.state.productMode === 'GI', '不正入力で状態が変わりました');
        });

        runCase('E-30', '想定外(CGL可動部)', 'CGLの全単独操作を範囲外の値で動かしても、姿勢が壊れないこと', function () {
            const c = open('cgl');
            c.engine.manualKeys.forEach(function (k) {
                [-1e6, -1, 0.5, 2, 1e6].forEach(function (v) { assert(c.engine.setManualOverride(k, v) === true, '操作できません: ' + k); });
                c.engine.clearManualOverrides();
            });
            c.root.updateMatrixWorld(true);
            c.root.traverse(function (o) { assert(o.matrixWorld.elements.every(function (x) { return isFinite(x) && Math.abs(x) < 1e4; }), '姿勢が壊れました: ' + (o.userData.equipmentId || o.name || o.type)); });
            close(c);
        });

        runCase('E-31', '想定外(CGL割込み)', '組替・製品切替・工程移動・単独操作を無作為に割り込ませても壊れないこと', function () {
            const c = open('cgl');
            const e = c.engine;
            let seed = 20261224;
            const rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
            for (let i = 0; i < 160; i++) {
                const k = Math.floor(rnd() * 7);
                if (k === 0) e.startRollChange();
                else if (k === 1) e.reset();
                else if (k === 2) e.jumpToStep(Math.floor(rnd() * 12) - 1);
                else if (k === 3) e.setProductMode(rnd() > 0.5 ? 'GA' : 'GI');
                else if (k === 4) e.setContinuousRepeat(rnd() > 0.5);
                else if (k === 5) e.setManualOverride(e.manualKeys[Math.floor(rnd() * e.manualKeys.length)], rnd() * 3 - 1);
                else e.setPlaying(true);
                for (let j = 0; j < 4; j++) e.update(rnd() * 0.2);
            }
            c.root.updateMatrixWorld(true);
            c.root.traverse(function (o) { assert(o.matrixWorld.elements.every(isFinite), '非有限の姿勢: ' + (o.userData.equipmentId || o.type)); });
            e.setContinuousRepeat(true);
            e.setProductMode('GI');
            e.reset();
            pose(e, 2, 0.5, 0);
            const a = snapshot(c);
            e.reset();
            pose(e, 2, 0.5, 0);
            // 回転体は向きが違ってもよいので、外接箱の中心で比べる。付着量計は時間で往復するため除く
            const b = snapshot(c);
            const T = c.win.THREE;
            const moved = new Set();
            a.forEach(function (p, k) {
                const q = b.get(k);
                if (p.id === 'cgl_coating_gauge') return;
                if (!q || p.v.getCenter(new T.Vector3()).distanceTo(q.v.getCenter(new T.Vector3())) > 0.05) moved.add(p.id);
            });
            assert(!moved.size && a.size === b.size, '割込みの後、同じ工程が同じ姿勢になりません: ' + Array.from(moved).join(','));
            close(c);
        });

        runCase('E-32', '想定外(保存値の改ざん)', '保存されたライン名・配色が壊れていても、無視して既定で動くこと', function () {
            const c = getApp();
            const mem = c.win.ZRM.lineMemory;
            const ss = c.win.sessionStorage;
            const saved = ss.getItem('steelLineSim.line');
            ['<img src=x onerror=alert(1)>', '__proto__', '', 'ZRM', '{"a":1}'].forEach(function (v) {
                ss.setItem('steelLineSim.line', v);
                assert(mem.load() === null, '不正な保存値を採用しました: ' + v);
            });
            if (saved) ss.setItem('steelLineSim.line', saved); else ss.removeItem('steelLineSim.line');
            const theme = c.app.uiCtrl.theme;
            const now = theme.getTheme();
            ['red', '', null, undefined, {}, 'dark"><script>', '__proto__'].forEach(function (v) { assert(theme.setTheme(v) === false, '不正な配色を受理: ' + v); });
            assert(theme.getTheme() === now && c.win.document.documentElement.dataset.theme === now, '配色が変わりました');
        });

        runCase('E-33', '想定外(UI 不正な移動先)', '存在しない視点・工程の指定、他ラインにない操作で例外が出ないこと', function () {
            const c = open('pltcm');
            const ui = c.app.uiCtrl;
            [null, undefined, '', '__proto__', 'constructor', 'zzz', 5].forEach(function (v) { assert(ui.goView(v) === false, '不正な視点を受理: ' + v); });
            [-1, c.engine.state.steps.length, 99, NaN].forEach(function (v) { assert(ui.goStep(v, true) === false, '不正な工程を受理: ' + v); });
            const split = c.doc.getElementById('toggle-split-housing');
            split.checked = true;
            split.dispatchEvent(new c.win.Event('change')); // V6では例外になっていた
            assert(split.checked === false && c.app.simEngine.state.housingType === 0, 'PLTCM表示中にZRMのハウジングが変わりました');
            c.doc.querySelector('[data-product="GA"]').click();
            c.doc.getElementById('btn-roll-change').click();
            assert(c.engine.state.mode === 'roll_change', '組替に入りません');
            assert(ui.goStep(0, false) === false, '組替中に工程を移動できてしまいます');
            assert(c.doc.querySelector('.btn-view.is-active').dataset.view === 'roll_change', '組替の視点へ移りません');
            close(c);
        });

        runCase('E-34', '想定外(UI 裏のライン)', '表示していないラインの変化が、表示中のラインの画面を書き換えないこと', function () {
            const c = open('pltcm');
            c.app.uiCtrl.updateUI();
            const read = function () { return ['stage-label', 'caption-step', 'monitor-grid', 'step-pills', 'mon-coils'].map(function (id) { return c.doc.getElementById(id).textContent; }).join('|'); };
            const before = read();
            c.app.simEngine.jumpToStep(4);
            c.app.simEngine.setPassCount(7);
            assert(read() === before, 'ZRMの変化でPLTCMの画面が変わりました');
            c.app.simEngine.setPassCount(5);
            c.app.simEngine.reset();
            close(c);
        });

        runCase('E-35', '想定外(UI 文字の埋込み)', '機器名・解説・操作名にHTMLが混ざっても、文字としてだけ表示されること', function () {
            const c = open('zrm');
            const evil = '<img src=x onerror="window.__xss=1">';
            const eq = c.win.ZRM.EQUIPMENT_MAP.por_peeler;
            const keep = { name: eq.name, enName: eq.enName, description: eq.description, specs: eq.specs, label: eq.actions[0].label };
            try {
                eq.name = eq.enName = eq.description = evil;
                eq.specs = [{ label: evil, value: evil }];
                eq.actions[0].label = evil;
                c.app.interactionMgr.selectEquipment('por_peeler', false);
                c.app.uiCtrl.renderEquipmentTree('');
                ['detail-content', 'equipment-tree', 'selection-chip'].forEach(function (id) { assert(!c.doc.getElementById(id).querySelector('img'), id + ' にHTMLが埋め込まれました'); });
                assert(c.win.__xss === undefined, '埋め込まれた処理が実行されました');
            } finally {
                eq.name = keep.name;
                eq.enName = keep.enName;
                eq.description = keep.description;
                eq.specs = keep.specs;
                eq.actions[0].label = keep.label;
                c.app.uiCtrl.renderEquipmentTree('');
            }
            close(c);
        });

        runCase('E-36', '想定外(払出し帯鋼)', '範囲が逆・範囲外・NaN・空の帯鋼でも形状が壊れないこと', function () {
            const c = getApp();
            const Z = c.win.ZRM;
            const T = c.win.THREE;
            const mats = { stripSteel: new T.MeshStandardMaterial() };
            const a = Z.createStrip(mats, 32);
            const b = Z.createStrip(mats, 32);
            a.setPoints([[0, 0], [1, 0], [2, 1]]);
            b.setPoints([[2, 1], [4, 1], [6, 2]]);
            const lane = Z.createPayoffLane(a, b);
            [null, undefined, true, [0, 0], [1, 0], [0.5, 0.2], [-3, 9], [NaN, 1], [0, NaN], [0.3, 0.6], [0.99, 1], 'x', {}].forEach(function (r) {
                lane.setRange(r);
                [a, b].forEach(function (s) { assert(Array.prototype.every.call(s.mesh.geometry.attributes.position.array, isFinite), '非有限の頂点: ' + JSON.stringify(r)); });
            });
            lane.setRange([0.8, 1]);
            assert(!a.mesh.visible && b.mesh.visible, '尾端抜けの範囲が不正です');
            assert(Z.cutStripPath([], 0, 1) === null && Z.cutStripPath([[0, 0]], 0, 1) === null, '空の点列を処理しました');
        });
    };
})(window);
