/**
 * V12 追加テスト：油圧・空圧の配管と流れ、位置センサー、TCMの保護装置、長いルーパーとスイングアーム、
 * 溶接点に合わせた自動行程、CPC/WPD、トリマー運転室、圧延モニター、レーザー火花、熱延の光り方と板厚
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV12Tests = function (runCase, assert, getApp, meshesOf) {
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = c.app[line + 'Engine'] || c.app.simEngine;
            e.reset();
            e.setPlaying(false);
            const model = line === 'zrm' ? c.app.models : c.app[line + 'Model'];
            return { line: line, win: c.win, doc: c.win.document, app: c.app, Z: c.win.ZRM, T: c.win.THREE, engine: e, model: model, root: model.root || c.app.models.root || c.app.sceneMgr.scene };
        }
        function close(c) { c.engine.reset(); c.app.switchLine('zrm'); }
        function stepOf(c, type) {
            const i = c.engine.state.steps.findIndex(function (s) { return s.type === type; });
            assert(i >= 0, '工程がありません: ' + type);
            return i;
        }
        function pose(c, step, t, cycle) {
            const s = c.engine.state;
            s.stepIndex = typeof step === 'string' ? stepOf(c, step) : step;
            s.cycleCount = cycle || 0;
            s.stepElapsed = s.steps[s.stepIndex].durationSec * t;
            c.engine.clearManualOverrides();
            c.root.updateMatrixWorld(true);
            return s.telemetry;
        }
        function visible(o) {
            for (let p = o; p; p = p.parent) if (!p.visible) return false;
            return true;
        }
        function boxOf(c, id, filter) {
            const b = new c.T.Box3();
            meshesOf(c.root, id).forEach(function (m) { if (!filter || filter(m)) b.union(new c.T.Box3().setFromObject(m)); });
            return b;
        }
        function finite(c, when) {
            c.root.updateMatrixWorld(true);
            c.root.traverse(function (o) { assert(o.matrixWorld.elements.every(isFinite), when + ' 不正な姿勢: ' + (o.userData.equipmentId || o.name || o.type)); });
        }
        const BAD = [NaN, Infinity, -Infinity, undefined, null, 'abc', {}, []];

        runCase('N-82', '正常系(V12機器)', '新しい機器18点に、3Dモデル・解説・視点がそろい、エリアへ登録されていること', function () {
            const c = open('zrm');
            const T = { zrm: 'EQUIPMENT', pltcm: 'PLTCM_EQUIPMENT', cgl: 'CGL_EQUIPMENT', hsm: 'HSM_EQUIPMENT' };
            let n = 0;
            Object.keys(T).forEach(function (line) {
                const d = open(line);
                const areas = d.Z[line === 'zrm' ? 'EQUIPMENT_AREAS' : line.toUpperCase() + '_AREAS'];
                d.Z.V12_EQUIPMENT_IDS[line].forEach(function (id) {
                    const eq = d.Z[T[line] + '_MAP'][id];
                    assert(eq && d.Z[T[line] + '_LIST'].indexOf(eq) !== -1, '登録されていません: ' + id);
                    assert(areas.some(function (a) { return a.id === eq.areaId; }), 'エリアが不正です: ' + id);
                    assert(eq.description.length >= 20 && eq.specs.length >= 2, '解説が不足しています: ' + id);
                    assert(meshesOf(d.app.sceneMgr.scene, id).length > 0, '3Dモデルがありません: ' + id);
                    n += 1;
                });
            });
            assert(n === 18, '機器数が違います: ' + n);
            close(c);
        });

        runCase('N-83', '正常系(V12油圧)', 'ミルのある4ラインで、高圧・低圧・空気が別の配管に分かれ、流れの表示を切り替えられること', function () {
            const HI = { zrm: ['hydraulic_piping', 'zrm_hpu_low'], pltcm: ['pltcm_hpu_high', 'pltcm_hpu_low'], cgl: ['cgl_hpu_high', 'cgl_hydraulic_unit'], hsm: ['hsm_hydraulic_unit', 'hsm_hpu_low'] };
            Object.keys(HI).forEach(function (line) {
                const c = open(line);
                const f = c.model.fluid;
                assert(f && f.high.count > 0 && f.low.count > 0, line + ' 高圧か低圧の配管がありません');
                assert(f.high.length > 20 && f.low.length > 20, line + ' 配管が短すぎます');
                const names = function (g) { const s = new Set(); g.traverse(function (m) { if (/^fluid_flow_/.test(m.name)) s.add(m.name.slice(11)); }); return s; };
                HI[line].forEach(function (id) { assert(meshesOf(c.app.sceneMgr.scene, id).length, line + ' 機器がありません: ' + id); });
                const h = names(f.high.group);
                const l = names(f.low.group);
                assert(h.has('high') && !h.has('low'), line + ' 高圧側に低圧の流れが混ざっています: ' + Array.from(h).join(','));
                assert(l.has('low') && !l.has('high'), line + ' 低圧側に高圧の流れが混ざっています: ' + Array.from(l).join(','));
                const flows = [];
                c.app.sceneMgr.scene.traverse(function (o) { if (/^fluid_flow_/.test(o.name)) flows.push(o); });
                const box = c.doc.getElementById('toggle-flow');
                [false, true].forEach(function (on) {
                    box.checked = on;
                    box.dispatchEvent(new c.win.Event('change'));
                    assert(flows.length && flows.every(function (m) { return m.visible === on; }), line + ' 流れの表示が切り替わりません');
                });
                close(c);
            });
        });

        runCase('N-84', '正常系(V12ルーパー)', '横に長いルーパーで、台車がいる所のスイングアームだけが開き、通り過ぎた所は閉じて板を支えること', function () {
            const c = open('pltcm');
            [['looperEntry', 20], ['looperMid', 4], ['looperPreTcm', 8]].forEach(function (q) {
                const lp = c.model[q[0]];
                const len = lp.travel[1] - lp.travel[0];
                assert(len >= q[1], q[0] + ' 台車の移動距離が短すぎます: ' + len.toFixed(1));
                assert(lp.arms.length >= 2, q[0] + ' スイングアームがありません');
                let opened = 0;
                let last = -Infinity;
                for (let k = 0; k <= 50; k++) {
                    const x = lp.setPos(k / 50);
                    assert(x >= last - 1e-9, q[0] + ' 台車が逆に動きました');
                    last = x;
                    c.root.updateMatrixWorld(true);
                    const b = new c.T.Box3().setFromObject(lp.car);
                    lp.arms.forEach(function (a) {
                        if (a.x > b.min.x && a.x < b.max.x) { opened += 1; assert(a.getOpen() > 0.99, q[0] + ' 台車の位置でアームが閉じています x=' + a.x.toFixed(1)); }
                        if (a.x < b.min.x - 1.2) assert(a.getOpen() < 0.01, q[0] + ' 通り過ぎてもアームが閉じません x=' + a.x.toFixed(1));
                    });
                }
                assert(opened > 0, q[0] + ' 台車がアームの所を通りません');
                assert(lp.getStoredLength() > len, q[0] + ' 貯蔵長さが不正です');
            });
            close(c);
        });

        runCase('N-85', '正常系(V12自動行程)', '溶接→リール切替→ルーパー追込み→レベラー変更→トリマー停止・幅替え→TCM減速→切断→公転の順に進むこと', function () {
            const c = open('pltcm');
            const types = c.engine.state.steps.map(function (s) { return s.type; });
            const want = ['weld_with_looper', 'looper_refill', 'leveler_change', 'trimmer_width', 'tcm_decel', 'rotary_shear_carousel', 'inspect_wb_exit_crane'];
            const at = types.indexOf(want[0]);
            assert(types.slice(at, at + want.length).join() === want.join(), '工程の順序が違います: ' + types.join());
            const S = c.model.weldStations;
            let last = -1;
            const seen = {};
            // 1周目は始業の時の溶接点がライン内に残るため、2周目で調べる
            for (let i = at; i < types.length; i++) for (let k = 0; k <= 100; k++) {
                const t = pose(c, i, k / 100 * 0.9999, 1);
                const p = t.weldPos;
                if (p === null) continue;
                assert(p >= last - 1e-6, '溶接点が戻りました: ' + types[i] + ' ' + last + '→' + p);
                last = p;
                const m = seen[types[i]] = seen[types[i]] || { mesh: [], width: [], trim: [], mill: [], line: [], loop: [], pos: [] };
                m.mesh.push(t.levelerMeshMm); m.width.push(t.trimWidthMm); m.trim.push(t.sectionMpm[2]); m.mill.push(t.sectionMpm[3]); m.line.push(t.lineSpeedMpm); m.loop.push(t.looperPct[0]); m.pos.push(p);
            }
            const min = function (a) { return Math.min.apply(null, a); };
            const max = function (a) { return Math.max.apply(null, a); };
            const w = seen.weld_with_looper;
            assert(w && w.loop[0] - w.loop[w.loop.length - 1] > 20 && min(w.line) > 800, '溶接中にルーパーの板を使って圧延を続けていません');
            const r = seen.looper_refill;
            assert(r && r.loop[r.loop.length - 1] - r.loop[0] > 20, 'ルーパーの追込みで貯蔵量が増えません');
            const v = seen.leveler_change;
            assert(v && max(v.mesh) - min(v.mesh) > 3 && min(v.mesh) <= 0.5, 'レベラーのかみ合い量が変わりません');
            const q = seen.trimmer_width;
            assert(q && min(q.trim) === 0 && max(q.width) - min(q.width) > 100, 'トリマーが停止して幅を変えていません');
            for (let i = 1; i < q.width.length; i++) if (q.width[i] !== q.width[i - 1]) assert(q.trim[i] === 0, 'トリマーが動いている間に幅が変わりました');
            assert(min(q.line) > 800, 'トリマーの停止中に圧延まで止まりました');
            const d = seen.tcm_decel;
            assert(d && d.line[0] > 800 && min(d.line) < 400, '圧延機の手前で減速していません');
            d.pos.forEach(function (p, i) { if (p >= S.tcmIn && p <= S.tcmOut) assert(d.line[i] < 400, '溶接点が高速のまま圧延機を通りました: ' + d.line[i]); });
            assert(max(seen.rotary_shear_carousel.pos) >= S.shear, '溶接点がシャーまで届きません');
            close(c);
        });

        runCase('N-86', '正常系(V12 TCM保護装置)', 'コブルガード・ロールクランプ・BURバランスが組替に合わせて動き、溶接点の通過時だけスプラッシュガードが開くこと', function () {
            const c = open('pltcm');
            const g = c.model.guards.state;
            pose(c, 'steady_and_prep2', 0.5);
            assert(g.cobble === 0 && g.clamp === 0 && g.balance === 1 && g.splash === 0, '圧延中の位置が違います: ' + JSON.stringify(g));
            ['pltcm_tcm_cobble_guard', 'pltcm_tcm_roll_clamp', 'pltcm_tcm_bur_balance'].forEach(function (id) {
                const b = boxOf(c, id);
                const X = c.model.layout.STAND_X;
                assert(b.min.x < X[0] + 1 && b.max.x > X[4] - 1, id + ' が5スタンド分ありません');
            });
            const sp = boxOf(c, 'pltcm_tcm_splash_guard');
            assert(sp.min.x > c.model.layout.STAND_X[4], 'スプラッシュガードが最終スタンドの出側にありません');
            let up = 0;
            let shut = 0;
            ['tcm_decel', 'rotary_shear_carousel'].forEach(function (k) {
                for (let i = 0; i <= 200; i++) {
                    const t = pose(c, k, i / 200 * 0.9999);
                    const p = t.weldPos === null ? null : t.weldPos;
                    if (g.splash > 0.99) up += 1;
                    if (g.splash === 0) shut += 1;
                    if (p !== null && p < c.model.weldStations.tcmIn) assert(g.splash === 0, '溶接点が来る前にガードが開きました');
                }
            });
            assert(up > 0 && shut > 0, 'スプラッシュガードが開閉しません: ' + up + '/' + shut);
            c.engine.reset();
            c.engine.startRollChange();
            c.engine.setPlaying(true);
            let open1 = false;
            for (let i = 0; i < 400 && c.engine.state.mode === 'roll_change'; i++) {
                c.engine.update(0.1);
                if (c.engine.state.mode === 'roll_change' && c.engine.state.stepIndex === 1) { open1 = true; assert(g.cobble === 1 && g.clamp === 1, '組替中にガードとクランプが開いていません'); }
            }
            assert(open1, '組替の工程へ進みません');
            c.engine.setPlaying(false);
            assert(g.cobble < 1e-6 && g.clamp < 1e-6, '組替の後に戻りません');
            close(c);
        });

        runCase('N-87', '正常系(V12圧延モニター)', '運転室の画面に、運転と連動した値が表示され、スタンド間で通過量のつじつまが合うこと', function () {
            const Z = getApp().win.ZRM;
            ['zrm', 'pltcm', 'cgl', 'hsm'].forEach(function (line) {
                const c = open(line);
                const kit = Z.millMonitor.getKit(line);
                let faces = 0;
                c.app.sceneMgr.scene.traverse(function (o) { if (o.isMesh && o.material.map && o.material.map === kit.material.map && visible(o)) faces += o.geometry.attributes.position.count / 4; });
                assert(kit && faces >= 3, line + ' 運転室に圧延モニターがありません: ' + faces);
                close(c);
            });
            const c = open('pltcm');
            pose(c, 'steady_and_prep2', 0.5);
            const s = Z.millMonitor.snapshot('pltcm', c.engine.state);
            assert(s.rolling && s.stands.length === 5, '圧延中になっていません');
            assert(Math.abs(s.stands[4].speed - s.speed) < 1e-6 && Math.abs(s.stands[4].hOut - s.hOut) < 1e-6, '最終スタンドの値が運転モニタと違います');
            s.stands.forEach(function (d, i) {
                assert(d.hOut < d.hIn && d.force > 0 && d.power > 0, (i + 1) + '号機の値が不正です');
                assert(Math.abs(d.hOut * d.speed - s.hOut * s.speed) < 1e-3, (i + 1) + '号機の通過量が合いません');
                if (i) assert(Math.abs(d.hIn - s.stands[i - 1].hOut) < 1e-9 && d.speed > s.stands[i - 1].speed, (i + 1) + '号機の入側が前のスタンドとつながりません');
            });
            const kit = Z.millMonitor.getKit('pltcm');
            c.app.sceneMgr.camera.position.set(65.4, 7.0, 14.7);
            const n = kit.getDrawCount();
            assert(Z.millMonitor.update(0.016, c.app.sceneMgr.camera, 'pltcm', Object.assign({}, c.engine.state, { stepIndex: 7 })) === true && kit.getDrawCount() === n + 1, '工程が変わっても描き直しません');
            assert(Z.millMonitor.update(0.016, c.app.sceneMgr.camera, 'pltcm', Object.assign({}, c.engine.state, { stepIndex: 7 })) === false, '毎フレーム描き直しています');
            close(c);
        });

        runCase('N-88', '正常系(V12レーザー火花)', '溶接中だけ多数の火花と強い光が出て、終わると消えること', function () {
            const c = open('pltcm');
            const arc = c.model.weldArc;
            const w = stepOf(c, 'weld_with_looper');
            c.engine.jumpToStep(w);
            c.engine.setPlaying(true);
            let most = 0;
            let lit = 0;
            for (let i = 0; i < 400 && c.engine.state.stepIndex === w; i++) {
                c.engine.update(0.05);
                if (c.engine.state.stepIndex !== w) break;
                most = Math.max(most, arc.getSparkCount());
                if (c.model.getGlow(c.model.layout.WELDER_X)) lit += 1;
            }
            assert(most >= 200, '火花が少なすぎます: ' + most);
            assert(lit > 20, '溶接の光が出ていません');
            assert(c.model.getGlow(c.model.layout.WELDER_X + 60) === null, '遠い場所まで光っています');
            for (let i = 0; i < 60; i++) c.engine.update(0.05);
            assert(arc.getSparkCount() === 0 && !arc.group.visible && !c.model.getGlow(c.model.layout.WELDER_X), '溶接の後も火花が残っています');
            close(c);
        });

        runCase('N-89', '正常系(V12トリマー運転室・CPC/WPD)', 'トリマー運転室が出側のライン真上にあり、溶接点検出器が通過に合わせて反応すること', function () {
            const c = open('pltcm');
            const L = c.model.layout;
            const b = boxOf(c, 'pltcm_pulpit_trim', function (m) { return m.name !== 'mill_monitor'; });
            const p = L.TRIM_PULPIT;
            assert(p.x > L.TRIMMER_X && p.x - L.TRIMMER_X < 8, 'トリマーの出側にありません: ' + p.x);
            assert(b.min.z < -1 && b.max.z > 1 && b.min.x < p.x && b.max.x > p.x, 'ラインをまたいでいません');
            assert(p.y > L.DECK_PASS_Y + 1.5, '板より高い位置にありません: ' + p.y);
            const hit = c.model.guides.wpd.map(function () { return 0; });
            for (let i = stepOf(c, 'weld_with_looper'); i < c.engine.state.steps.length; i++) for (let k = 0; k <= 160; k++) {
                pose(c, i, k / 160 * 0.9999);
                const on = c.model.guides.wpd.filter(function (d) { return d.isDetecting(); });
                assert(on.length <= 1, '離れた検出器が同時に反応しました');
                c.model.guides.wpd.forEach(function (d, j) { if (d.isDetecting()) hit[j] += 1; });
            }
            assert(hit.every(function (n) { return n > 0; }), '反応しない検出器があります: ' + hit.join(','));
            assert(c.model.guides.cpc.length === 3, 'CPCの数が違います');
            close(c);
            const d = open('cgl');
            assert(d.model.guides ? d.model.guides.wpd.length === 4 && d.model.guides.cpc.length === 2 : meshesOf(d.root, 'cgl_wpd').length && meshesOf(d.root, 'cgl_cpc').length, 'CGLにCPCかWPDがありません');
            close(d);
        });

        runCase('N-90', '正常系(V12熱延の光)', '熱延だけ周囲が暗くなって板の光が目立ち、板は実寸より厚く描き、設定で戻せること', function () {
            const Z = getApp().win.ZRM;
            [0.003, 0.012, 0.025].forEach(function (h) { assert(Z.shownThickness(h) > h * 1.5, '薄い板が厚く描かれていません: ' + h); });
            assert(Math.abs(Z.shownThickness(0.25) - 0.25) < 0.02, 'スラブの厚さが実寸と違います');
            for (let h = 0.002, a = 0; h < 0.26; h += 0.002) { const b = Z.shownThickness(h); assert(b >= a, '厚さの順が逆転しました'); a = b; }
            const c = open('hsm');
            const s = c.app.sceneMgr;
            const box = c.doc.getElementById('toggle-dim-plant');
            const set = function (v) { box.checked = v; box.dispatchEvent(new c.win.Event('change')); for (let i = 0; i < 120; i++) s.setHotGlow(null); return s.renderer.toneMappingExposure; };
            const day = set(false);
            const dim = set(true);
            assert(dim < day * 0.8, '熱延の周囲が暗くなりません: ' + dim + '/' + day);
            c.app.switchLine('pltcm');
            for (let i = 0; i < 120; i++) s.setHotGlow(null);
            assert(Math.abs(s.renderer.toneMappingExposure - day) < 1e-6, 'ほかのラインまで暗くなりました');
            c.app.switchLine('hsm');
            close(c);
        });

        runCase('N-91', '正常系(V12操作)', 'かみ合い量・トリマー幅・TCMの保護装置を画面の操作項目から動かせ、対応する動作がそろっていること', function () {
            const c = open('pltcm');
            const e = c.engine;
            const keys = ['levelerMesh', 'trimmerWidthMm', 'tcmCobbleGuard', 'tcmRollClamp', 'tcmBurBalance', 'tcmSplashGuard'];
            const used = {};
            c.Z.PLTCM_EQUIPMENT_LIST.forEach(function (q) { (q.actions || []).forEach(function (a) { used[a.key] = a; }); });
            keys.forEach(function (k) { assert(used[k] && used[k].min < used[k].max, '画面に操作項目がありません: ' + k); });
            e.setManualOverride('levelerMesh', 1);
            assert(Math.abs(c.model.getLevelerMesh() - 1) < 1e-6, 'かみ合い量が変わりません');
            e.setManualOverride('levelerMesh', 0);
            assert(Math.abs(c.model.getLevelerMesh()) < 1e-6, '開放できません');
            e.setManualOverride('tcmCobbleGuard', 0.5);
            e.setManualOverride('tcmRollClamp', 1);
            e.setManualOverride('tcmBurBalance', 0);
            e.setManualOverride('tcmSplashGuard', 1);
            const g = c.model.guards.state;
            assert(g.cobble === 0.5 && g.clamp === 1 && g.balance === 0 && g.splash === 1, '操作が伝わりません: ' + JSON.stringify(g));
            // 左右のヘッド（動くグループ）の位置の差で、刃の開きを調べる
            const head = function () { const z = c.model.trimmer.group.children.map(function (o) { return o.position.z; }); return z[2] - z[0]; };
            e.setManualOverride('trimmerWidthMm', 1240);
            const wide = head();
            e.setManualOverride('trimmerWidthMm', 960);
            const slim = head();
            assert(Math.abs(wide - slim - 0.28) < 0.01, 'トリマーの幅が変わりません');
            close(c);
        });

        runCase('N-92', '正常系(V12描画のまとめ)', '同じ動きの部品を1組にまとめても、位置・三角形数が変わらないこと', function () {
            const c = getApp();
            const T = c.win.THREE;
            const Z = c.win.ZRM;
            const mat = new T.MeshStandardMaterial();
            const make = function (x) { const p = new T.Group(); p.position.x = x; const g = new T.Group(); g.add(Z.makeBox(1, 1, 1, mat, 0.5, 0, 0)); p.add(g); return { p: p, g: g }; };
            const u = [0, 4, 8].map(make);
            const root = new T.Group();
            u.forEach(function (q) { root.add(q.p); });
            const before = new T.Box3().setFromObject(root);
            const tris = function () { let n = 0; root.traverse(function (o) { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return n; };
            const n0 = tris();
            Z.mergeParallelGroups(u.map(function (q) { return q.g; }));
            const after = new T.Box3().setFromObject(root);
            assert(tris() === n0, '三角形数が変わりました');
            assert(before.min.distanceTo(after.min) < 1e-5 && before.max.distanceTo(after.max) < 1e-5, '位置が変わりました');
            let meshes = 0;
            root.traverse(function (o) { if (o.isMesh) meshes += 1; });
            assert(meshes === 1, '1つにまとまっていません: ' + meshes);
            [null, undefined, [], [null], 'x', [{}]].forEach(function (v) { assert(Z.mergeParallelGroups(v) === null, '不正な入力で何かを返しました'); });
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-59', '想定外(V12モニター入力)', '圧延モニターの計算に不正な値・未対応のラインを渡しても止まらず、数値が壊れないこと', function () {
            const M = getApp().win.ZRM.millMonitor;
            [null, undefined, '', 'steel', '__proto__', 'constructor', 'toString', 5, {}].forEach(function (v) {
                assert(M.snapshot(v, {}) === null && M.getKit(v) === null, '未対応のラインを受理: ' + String(v));
                assert(M.update(0.1, {}, v, {}) === false, '未対応のラインを描画: ' + String(v));
            });
            ['zrm', 'pltcm', 'cgl', 'hsm'].forEach(function (line) {
                BAD.concat([{ telemetry: null }, { telemetry: 'x' }]).concat(BAD.map(function (v) {
                    return { telemetry: { lineSpeedMpm: v, rollingForceKn: v, hInMm: v, hOutMm: v, tensionInKn: v, tensionOutKn: v, shapeProfile: v, directionText: v, trimWidthMm: v } };
                })).concat([{ telemetry: { lineSpeedMpm: 900, rollingForceKn: 9000, hInMm: 0, hOutMm: -3 } }, { telemetry: { lineSpeedMpm: -5, rollingForceKn: -1 } }]).forEach(function (st, i) {
                    const s = M.snapshot(line, st);
                    s.stands.forEach(function (d) { ['hIn', 'hOut', 'speed', 'force', 'gap', 'power', 'tension', 'reduction'].forEach(function (k) { assert(isFinite(d[k]), line + ' ' + i + ' ' + k + ' が数値ではありません'); }); });
                    assert(s.shape.every(isFinite) && s.width > 0, line + ' ' + i + ' 形状か板幅が不正です');
                });
            });
        });

        runCase('E-60', '想定外(V12配管)', '不正な点・種類・太さの配管を渡しても、例外も不正な形状も出ないこと', function () {
            const c = getApp();
            const FP = c.win.ZRM.fluidPower;
            const p = FP.createPiping();
            const ok = [[0, 0, 0], [1, 0, 0]];
            [['none', ok], ['__proto__', ok], ['constructor', ok], ['high', null], ['high', []], ['high', [[0, 0, 0]]], ['high', [[0, 0, 0], [NaN, 0, 0]]], ['high', [[0, 0], [1, 1]]], ['high', [[0, 0, 0], null]], ['high', [[1, 1, 1], [1, 1, 1]]]].forEach(function (a) {
                assert(p.pipe(a[0], a[1], 0.03) === 0, '不正な配管を受理: ' + JSON.stringify(a));
            });
            [NaN, -1, 0, 'x', undefined].forEach(function (r) { assert(p.pipe('low', [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], r) > 0, '太さの既定値が使われません'); });
            const g = new c.win.THREE.Group();
            const b = p.build(g);
            g.traverse(function (o) { if (o.isMesh) assert(Array.prototype.every.call(o.geometry.attributes.position.array, isFinite), '不正な頂点があります'); });
            assert(b.count === 5 && isFinite(b.length), '本数が違います: ' + b.count);
            const e = FP.createPiping().build(new c.win.THREE.Group());
            assert(e.count === 0 && e.length === 0, '空の配管で値が出ました');
        });

        runCase('E-61', '想定外(V12流れの更新)', '停止中・不正な経過時間では流れが動かず、数値も壊れないこと', function () {
            const c = open('pltcm');
            const FP = c.Z.fluidPower;
            let m = null;
            c.root.traverse(function (o) { if (o.name === 'fluid_flow_high') m = o; });
            const x = function () { return m.material.map.offset.x; };
            const run = { isPlaying: true, speedMultiplier: 1, telemetry: {} };
            const a = x();
            FP.update(0.1, { isPlaying: false });
            [NaN, Infinity, -1, 0, null, 'x'].forEach(function (d) { FP.update(d, run); });
            [null, undefined, {}].forEach(function (s) { FP.update(0.1, s); });
            assert(x() === a, '停止中か不正な時間で流れが動きました');
            FP.update(0.1, run);
            assert(x() !== a && isFinite(x()), '運転中に流れが動きません');
            BAD.forEach(function (v) { FP.update(0.1, { isPlaying: true, speedMultiplier: v, telemetry: { rollingForceKn: v } }); });
            FP.update(0.1, { isPlaying: true, telemetry: null });
            assert(isFinite(x()) && Math.abs(x()) <= 1, '流れの位置が不正です: ' + x());
            close(c);
        });

        runCase('E-62', '想定外(V12保護装置)', '範囲外・非数の操作でも、ガード類が可動範囲から出ないこと', function () {
            const c = open('pltcm');
            const g = c.model.guards;
            const inRange = function () { Object.keys(g.state).forEach(function (k) { assert(g.state[k] >= 0 && g.state[k] <= 1, k + ' が範囲外です: ' + g.state[k]); }); };
            [9, -9, 1e12].concat(BAD).forEach(function (v) {
                g.set({ cobble: v, clamp: v, balance: v, splash: v });
                inRange();
                ['tcmCobbleGuard', 'tcmRollClamp', 'tcmBurBalance', 'tcmSplashGuard', 'levelerMesh', 'trimmerWidthMm', 'welderActive'].forEach(function (k) { c.engine.setManualOverride(k, v); });
                inRange();
                assert(c.model.getLevelerMesh() >= 0 && c.model.getLevelerMesh() <= 1, 'かみ合い量が範囲外です');
            });
            [null, undefined, 5].forEach(function (v) { g.set(v); inRange(); });
            finite(c, '不正な操作の後');
            close(c);
        });

        runCase('E-63', '想定外(V12溶接点追跡)', '溶接点の位置が無い・範囲外・不正でも、追跡の帯と3Dが壊れないこと', function () {
            const c = open('pltcm');
            const W = c.Z.weldTracker;
            BAD.forEach(function (v) { assert(W.toRatio(v) === null, '不正な位置を受理: ' + String(v)); });
            assert(W.toRatio(-5) === 0 && W.toRatio(99) === 1, '範囲外の位置が端に止まりません');
            for (let p = 0, a = -1; p <= 10; p += 0.05) { const k = W.toRatio(p); assert(k >= a && k <= 1, '帯の上で位置が戻りました: ' + p); a = k; }
            const host = c.doc.createElement('div');
            const w = W.create(host);
            assert(w.update(null, true) === false && host.hidden, '値が無いのに表示しました');
            w.update({ weldPos: null, directionText: '<img src=x onerror=1>' }, true);
            assert(!host.querySelector('img'), 'HTMLが埋め込まれました');
            assert(W.create(null).update({ weldPos: 1 }, true) === false, '置き場所が無いのに表示しました');
            const up = { w: 1.2, t: 1, c: null };
            BAD.concat([-3, 99]).forEach(function (v) { c.model.setWeldPosition(v, up, up, true); finite(c, '溶接点 ' + String(v)); });
            close(c);
        });

        runCase('E-64', '想定外(V12火花)', '火花の計算に不正な位置・極端な経過時間を渡しても、数・座標が壊れないこと', function () {
            const Z = getApp().win.ZRM;
            const a = Z.createLaserWeld({ x: 1, y: 2, headY: 2.5, gapX: 0.1, halfW: 0.6, floorY: 0 });
            BAD.concat([1e9, -1]).forEach(function (v) { a.update(true, v === 1e9 ? 0 : v, v); });
            a.update(true, 0.2, 0.05, NaN);
            const n = a.getSparkCount();
            assert(n > 0 && n <= 2000, '火花の数が不正です: ' + n);
            a.group.traverse(function (o) { const p = o.geometry && o.geometry.attributes.position; if (p) assert(Array.prototype.every.call(p.array, isFinite), '不正な頂点があります'); });
            assert(a.getLight().every(isFinite), '光の位置が不正です');
            for (let i = 0; i < 100; i++) a.update(false, 0, 0.1);
            assert(a.getSparkCount() === 0 && a.getLight() === null && !a.group.visible, '止めても火花が残ります');
        });

        runCase('E-65', '想定外(V12割込み)', '溶接・幅替え・減速の途中で組替やリセットを割り込ませても、火花・ガード・板が正しい状態へ戻ること', function () {
            const c = open('pltcm');
            const e = c.engine;
            [['weld_with_looper', 0.6], ['leveler_change', 0.5], ['trimmer_width', 0.5], ['tcm_decel', 0.6]].forEach(function (q) {
                pose(c, q[0], q[1]);
                const at = e.state.stepElapsed;
                const pos = e.state.telemetry.weldPos;
                e.startRollChange();
                e.setPlaying(true);
                for (let i = 0; i < 30; i++) e.update(0.1);
                assert(c.model.weldArc.getSparkCount() === 0, q[0] + ' 組替中も火花が出ています');
                for (let i = 0; i < 600 && e.state.mode === 'roll_change'; i++) e.update(0.1);
                e.setPlaying(false);
                assert(e.state.steps[e.state.stepIndex].type === q[0] && Math.abs(e.state.stepElapsed - at) < 0.3, q[0] + ' 中断した所へ戻りません');
                assert(Math.abs(e.state.telemetry.weldPos - pos) < 0.2, q[0] + ' 溶接点の位置が変わりました');
                finite(c, q[0]);
                e.reset();
                const g = c.model.guards.state;
                assert(!c.model.weldArc.group.visible && g.cobble === 0 && g.clamp === 0 && g.splash === 0, q[0] + ' リセットで元へ戻りません: ' + JSON.stringify(g));
            });
            close(c);
        });

        runCase('E-66', '想定外(V12長時間・粗い刻み)', '4ラインを10倍速・粗い刻みで回し続けても、姿勢・運転モニタ・配管の流れに不正な数値が出ないこと', function () {
            ['pltcm', 'cgl', 'hsm', 'zrm'].forEach(function (line) {
                const c = open(line);
                c.engine.setSpeedMultiplier(10);
                c.engine.setPlaying(true);
                for (let i = 0; i < 400; i++) {
                    if (!c.engine.state.isPlaying) c.engine.setPlaying(true);
                    c.engine.update(0.5);
                    const s = c.Z.millMonitor.snapshot(line, c.engine.state);
                    s.stands.forEach(function (d) { assert(isFinite(d.gap) && isFinite(d.power) && d.power >= 0, line + ' モニターの値が不正です'); });
                    if (i % 50 === 0) finite(c, line + ' ' + i);
                }
                c.engine.setSpeedMultiplier(1);
                close(c);
            });
        });
    };
})(window);
