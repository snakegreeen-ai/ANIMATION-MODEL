/**
 * V8 追加テスト：4本ブライドルと板の高さ、ZRMのベンディングロール・シャー、CGLの縦型検査台
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV8Tests = function (runCase, assert, getApp, meshesOf) {
        function engineOf(app, line) { return { zrm: app.simEngine, pltcm: app.pltcmEngine, cgl: app.cglEngine }[line]; }
        function open(line) {
            const ctx = getApp();
            ctx.app.switchLine(line);
            const e = engineOf(ctx.app, line);
            e.reset();
            e.setPlaying(false);
            const root = { zrm: ctx.app.models.root, pltcm: ctx.app.pltcmModel.root, cgl: ctx.app.cglModel && ctx.app.cglModel.root }[line];
            return { win: ctx.win, app: ctx.app, engine: e, root: root };
        }
        function close(c) {
            c.engine.reset();
            c.app.switchLine('zrm');
        }
        function pose(e, step, t) {
            e.state.cycleCount = 0;
            e.state.stepIndex = step;
            e.state.stepElapsed = e.state.steps[step].durationSec * t;
            e.clearManualOverrides();
        }
        function named(c, name) {
            let m = null;
            c.root.traverse(function (o) { if (o.name === name) m = o; });
            assert(m, '帯鋼が見つかりません: ' + name);
            return m;
        }
        /** 帯鋼リボンの板厚中心の点列 */
        function centerLine(mesh) {
            const a = mesh.geometry.attributes.position;
            const n = a.count / 8;
            const out = [];
            for (let i = 0; i < n; i++) out.push([(a.getX(i) + a.getX(2 * n + i)) / 2, (a.getY(i) + a.getY(2 * n + i)) / 2]);
            return out;
        }
        /** 位置 x を横切る帯鋼の高さ（すべて） */
        function heights(list, x) {
            const out = [];
            for (let i = 1; i < list.length; i++) {
                const p = list[i - 1];
                const q = list[i];
                if (Math.min(p[0], q[0]) > x || Math.max(p[0], q[0]) <= x || p[0] === q[0]) continue;
                out.push(p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]));
            }
            return out;
        }
        function flat(list, x, y, what, tol) {
            const h = heights(list, x);
            assert(h.length === 1 && Math.abs(h[0] - y) < (tol || 0.004), what + ' の板の高さがパスライン ' + y + ' と違います: ' + h.map(function (v) { return v.toFixed(3); }).join(','));
        }
        const TYPE = { threading: 1, pass1: 2, tail: 3 };

        runCase('N-45', '正常系(V8ブライドル)', 'PLTCM・CGLの全ブライドルが4本（酸洗タンク出側とトリマー出側だけ2本）で、入口と出口の板がパスラインの高さにあること', function () {
            [['pltcm', ['1', '2', '3', '4', '5', '6']], ['cgl', ['1', '2', '3', '4', '4b', '5', '6', '7']]].forEach(function (d) {
                const c = open(d[0]);
                const L = d[0] === 'cgl' ? c.win.ZRM.CGL_LAYOUT : c.win.ZRM.PLTCM_LAYOUT;
                const count = {};
                c.root.traverse(function (o) { const k = o.userData.bridleRoll; if (k) count[k] = (count[k] || 0) + 1; });
                const two = function (i) { return d[0] === 'pltcm' && (d[1][i] === '4' || d[1][i] === '5'); };       // すぐ先がルーパーの下り口になる2台
                d[1].forEach(function (n, i) { assert(count[d[0] + '_bridle' + n] === (two(i) ? 2 : 4), d[0] + ' #' + n + ' のロールの本数が違います: ' + count[d[0] + '_bridle' + n]); });
                assert(Object.keys(count).length === d[1].length, 'ブライドルの台数が不正です: ' + Object.keys(count).join(','));
                const xs = d[0] === 'cgl' ? Object.keys(L.BRIDLES).map(function (k) { return L.BRIDLES[k]; }) : L.BRIDLES;
                const lines = [];
                c.root.traverse(function (o) { if (/^(pltcm|cgl)_strip_/.test(o.name) && !/looper/.test(o.name)) lines.push(centerLine(o)); });
                const pass = d[0] === 'cgl' ? [L.WELD_Y, L.WELD_Y, L.DECK_PASS_Y, L.PASS_Y, L.PASS_Y, L.PASS_Y, L.PASS_Y, L.PASS_Y] : [null, 4.55, 4.55, 4.55, 4.55, 1.65];
                xs.forEach(function (x, i) {
                    if (pass[i] === null) return;       // #1（溶接機ループの直後）は入口側がループ形状のため下で確認する
                    [-0.95, 0.95].forEach(function (dx) {
                        const h = lines.map(function (l) { return heights(l, x + dx); }).filter(function (v) { return v.length; });
                        if (two(i) && dx > 0) { assert(h.length === 1 && h[0].length === 1 && h[0][0] < pass[i] && h[0][0] > pass[i] - 1.3, d[0] + ' #' + (i + 1) + ' の出口の板が、下のロールから上がっていません: ' + JSON.stringify(h)); return; }
                        assert(h.length === 1 && h[0].length === 1 && Math.abs(h[0][0] - pass[i]) < 0.015, d[0] + ' #' + (i + 1) + (dx < 0 ? ' 入口' : ' 出口') + 'の板の高さが違います: ' + JSON.stringify(h));
                    });
                });
                close(c);
            });
        });

        runCase('N-46', '正常系(V8板の高さ)', 'ノッチャー・トリマー・レベラー等を通る板が、浮かずにパスラインの高さで水平に通ること', function () {
            let c = open('pltcm');
            let L = c.win.ZRM.PLTCM_LAYOUT;
            const third = centerLine(named(c, 'pltcm_strip_process_3'));
            [-0.6, 0, 0.6].forEach(function (dx) {
                flat(third, L.NOTCHER_X + dx, 4.55, 'ノッチャー');
                flat(third, L.TRIMMER_X + dx, 4.55, 'トリマー');
            });
            const lines = [];
            c.root.traverse(function (o) { if (/^pltcm_strip_process_/.test(o.name)) lines.push(centerLine(o)); });
            const second0 = function (d, q) { let m = null; d.root.traverse(function (o) { if (/^pltcm_strip_process_/.test(o.name) && heights(centerLine(o), q.LEVELER_X).length) m = o; }); return m; };
            const second = lines.filter(function (l) { return heights(l, L.LEVELER_X).length; });
            assert(second.length === 1, 'レベラーを通る帯鋼が1本ではありません');
            flat(second[0], L.LEVELER_X, 4.55, 'テンションレベラー', L.TL_MESH_MAX + 0.004);      // V12：ロールをかみ合わせて曲げる分
            c.app.pltcmModel.setLevelerMesh(0);
            flat(centerLine(second0(c, L)), L.LEVELER_X, 4.55, 'テンションレベラー（開放）');
            flat(centerLine(named(c, 'pltcm_strip_mill')), L.IH_X, 1.65, '誘導加熱装置');
            close(c);
            c = open('cgl');
            L = c.win.ZRM.CGL_LAYOUT;
            const fin = centerLine(named(c, 'cgl_strip_finish'));
            flat(fin, L.SPM_X, L.PASS_Y, '調質圧延機');
            flat(fin, L.TL_X, L.PASS_Y, 'CGLテンションレベラー', 0.04);   // 曲げロールの間で上下に波打つ分
            const del = centerLine(named(c, 'cgl_strip_delivery'));
            flat(del, L.TRIMMER_X, L.EXIT_PASS_Y, 'CGLトリマー');
            flat(del, L.OILER_X, L.EXIT_PASS_Y, 'オイラー');
            close(c);
        });

        runCase('N-47', '正常系(V8 #5ブライドル)', '#5ブライドルがトリマー出側にあり、ノッチャー入側にブライドルが無いこと', function () {
            const c = open('pltcm');
            const Z = c.win.ZRM;
            const L = Z.PLTCM_LAYOUT;
            assert(L.BRIDLES.length === 6 && L.BRIDLES[4] > L.TRIMMER_X && L.BRIDLES[4] < L.LOOPERS.pre.x0, '#5ブライドルがトリマー出側にありません: ' + L.BRIDLES[4]);
            const between = L.BRIDLES.filter(function (x) { return x > L.LOOPERS.mid.x1 && x < L.NOTCHER_X; });
            assert(between.length === 0, 'ノッチャー入側にブライドルが残っています: ' + between.join(','));
            assert(!Z.PLTCM_EQUIPMENT_MAP.pltcm_bridle7 && !meshesOf(c.root, 'pltcm_bridle7').length, '廃止した#7ブライドルが残っています');
            const box = new c.win.THREE.Box3();
            meshesOf(c.root, 'pltcm_bridle5').forEach(function (m) { box.expandByObject(m); });
            const mid = (box.min.x + box.max.x) / 2;
            assert(Math.abs(mid - L.BRIDLES[4]) < 0.2, '#5ブライドルのモデル位置が配置定義と違います: ' + mid.toFixed(2));
            c.engine.state.steps.forEach(function (s) { s.activeEquipment.forEach(function (id) { assert(Z.PLTCM_EQUIPMENT_MAP[id], '工程に未登録の機器があります: ' + id); }); });
            close(c);
        });

        runCase('N-48', '正常系(V8帯鋼の点数)', '全ラインの全工程で、帯鋼の点が上限を超えて欠けないこと', function () {
            ['zrm', 'pltcm', 'cgl'].forEach(function (line) {
                const c = open(line);
                for (let i = 0; i < c.engine.state.steps.length; i++) {
                    [0, 0.2, 0.4, 0.6, 0.8, 0.999].forEach(function (t) {
                        pose(c.engine, i, t);
                        c.root.traverse(function (o) { assert(!(o.userData.stripOverflow > 0), line + ' 工程' + (i + 1) + ' で帯鋼が欠けています: ' + o.name + ' 超過' + o.userData.stripOverflow); });
                    });
                }
                close(c);
            });
        });

        runCase('N-49', '正常系(V8 ZRM配置)', 'ベンディングロールがPOR出口に、シャーがミルの入側と出側にあること', function () {
            const c = open('zrm');
            const Z = c.win.ZRM;
            const L = Z.ZRM_LAYOUT;
            assert(L.POR_X < L.PEELER_X && L.PEELER_X < L.BEND_X && L.BEND_X < L.PINCH_X, 'ベンディングロールの並び順が不正です');
            const T = c.win.THREE;
            const at = function (id) { const b = new T.Box3(); meshesOf(c.root, id).forEach(function (m) { b.expandByObject(m); }); return b; };
            const l = at('left_shear');
            const r = at('right_shear');
            assert(!l.isEmpty() && !r.isEmpty() && !at('por_bender').isEmpty(), '追加した機器のモデルがありません');
            [[l, -1, 'left'], [r, 1, 'right']].forEach(function (d) {
                const mid = (d[0].min.x + d[0].max.x) / 2;
                assert(Math.abs(mid - d[1] * L.SHEAR_X) < 0.1, 'シャーの位置が配置定義と違います: ' + mid.toFixed(2));
                [d[2] + '_deflector', d[2] + '_shape_roll'].forEach(function (id) {
                    const o = at(id);
                    const gap = Math.max(o.min.x - d[0].max.x, d[0].min.x - o.max.x);
                    assert(gap > -0.001, id + ' とシャーが重なっています: ' + gap.toFixed(3));
                });
            });
            ['por_bender', 'left_shear', 'right_shear'].forEach(function (id) { assert(Z.EQUIPMENT_MAP[id] && Z.EQUIPMENT_MAP[id].actions.length, '解説・単独操作がありません: ' + id); });
            close(c);
        });

        /** ZRMの帯鋼（表示中）の左端・右端 */
        function ends(c) {
            const T = c.win.THREE;
            const cs = c.app.models.coilAndStrip;
            const b = new T.Box3();
            c.root.updateMatrixWorld(true);
            [cs.segPorToPinch, cs.segPinchToDefL, cs.segLtrToDefL, cs.segDefLToMill, cs.segMillToDefR, cs.segDefRToRtr].forEach(function (s) {
                if (!s.mesh.visible) return;
                s.mesh.geometry.computeBoundingBox();
                b.union(s.mesh.geometry.boundingBox.clone().applyMatrix4(s.mesh.matrixWorld));
            });
            return b;
        }
        function cropOf(c, id) {
            const L = c.win.ZRM.ZRM_LAYOUT;
            const hit = [];
            c.root.traverse(function (o) { if (o.isMesh && o.visible && o.userData.equipmentId === id && o.geometry.parameters && Math.abs(o.geometry.parameters.width - L.CROP_LEN) < 1e-6) hit.push(o); });
            return hit[0] || null;
        }

        runCase('N-50', '正常系(V8 シャー動作)', '1パス目の尾端を、左シャーで止めてから切ること。通板の先端は切らないこと（V14で変更。右シャーの分割はV10で確認）', function () {
            const c = open('zrm');
            const e = c.engine;
            const L = c.win.ZRM.ZRM_LAYOUT;
            const cases = [
                { step: TYPE.tail, id: 'left_shear', side: 'min', x: -L.SHEAR_X, end: -1 }
            ];
            for (let i = 0; i <= 200; i++) {
                pose(e, TYPE.threading, i / 200);
                assert(!cropOf(c, 'left_shear') && !cropOf(c, 'right_shear'), '通板の先端を切っています: ' + i / 200);
            }
            cases.forEach(function (k) {
                let cutAt = -1;
                let before = null;
                for (let i = 0; i <= 400 && cutAt < 0; i++) {
                    pose(e, k.step, i / 400);
                    if (cropOf(c, k.id)) cutAt = i / 400;
                    else before = ends(c)[k.side].x;
                }
                const name = k.id + ' 工程' + (k.step + 1);
                assert(cutAt > 0, name + ': 切り端が出ません');
                assert(e.state.telemetry.lineSpeedMpm === 0, name + ': 帯鋼を止めずに切っています');
                assert(Math.abs(before - (k.x + k.end * L.CROP_LEN)) < 0.01, name + ': 停止位置が違います ' + before.toFixed(3));
                assert(Math.abs(ends(c)[k.side].x - k.x) < 0.01, name + ': 切断後の板端が刃の位置にありません');
                const p = cropOf(c, k.id);
                const v = p.getWorldPosition(new c.win.THREE.Vector3());
                assert(Math.abs(v.x - (k.x + k.end * L.CROP_LEN / 2)) < 0.03 && Math.abs(v.y - L.PASS_Y) < 0.03, name + ': 切り端が元の板の位置から始まりません');
                let last = null;
                for (let i = Math.round(cutAt * 400); i <= 400; i++) {
                    pose(e, k.step, i / 400);
                    const q = cropOf(c, k.id);
                    if (!q) break;
                    const y = q.position.y;
                    assert(last === null || y <= last + 0.02, name + ': 切り端が上へ動きました');
                    last = y;
                }
                assert(last < 0.45, name + ': 切り端が回収箱のくずの中へ入る前に消えました: ' + last);
            });
            close(c);
        });

        runCase('N-51', '正常系(V8 曲げ)', '通板中だけ上ロールが下がり、帯鋼がベンディングロールに食い込まないこと', function () {
            const c = open('zrm');
            const L = c.win.ZRM.ZRM_LAYOUT;
            const R = L.BEND_R;
            const rolls = function () { const out = []; c.root.updateMatrixWorld(true); meshesOf(c.root, 'por_bender').forEach(function (m) { const q = m.geometry; if (!q.boundingSphere) q.computeBoundingSphere(); const p = m.getWorldPosition(new c.win.THREE.Vector3()); if (m.parent && m.children.length && Math.abs(p.z) < 0.01) out.push([p.x, p.y]); }); return out; };
            let deepest = 0;
            const strip = c.app.models.coilAndStrip.segPorToPinch.mesh;
            Array.from({ length: 51 }, function (_, i) { return [1, i / 50]; }).concat([[2, 0.02], [2, 0.5], [2, 0.98], [3, 0.05]]).forEach(function (k) {
                pose(c.engine, k[0], k[1]);
                if (!strip.visible) return;
                const line = centerLine(strip);
                const rs = rolls();
                assert(rs.length === 3, 'ベンディングロールが3本ではありません: ' + rs.length);
                rs.forEach(function (r) {
                    for (let i = 1; i < line.length; i++) {
                        const a = line[i - 1];
                        const b = line[i];
                        const d2 = Math.pow(b[0] - a[0], 2) + Math.pow(b[1] - a[1], 2);
                        const u = d2 ? Math.max(0, Math.min(1, ((r[0] - a[0]) * (b[0] - a[0]) + (r[1] - a[1]) * (b[1] - a[1])) / d2)) : 0;
                        const d = Math.hypot(a[0] + (b[0] - a[0]) * u - r[0], a[1] + (b[1] - a[1]) * u - r[1]);
                        assert(d > R + 0.004, '工程' + (k[0] + 1) + ' ' + k[1] + ': 帯鋼がロールへ食い込みました ' + d.toFixed(3));
                    }
                });
                const h = heights(line, L.BEND_X);
                if (h.length) deepest = Math.max(deepest, L.PASS_Y - h[0]);
            });
            assert(Math.abs(deepest - L.BEND_DEPTH) < 0.012, '通板時の曲げ深さが違います: ' + deepest.toFixed(3));
            pose(c.engine, 2, 0.5);
            assert(Math.max.apply(null, rolls().map(function (r) { return r[1]; })) > L.PASS_Y + R + 0.2, '圧延中に上ロールが開いていません');
            close(c);
        });

        runCase('N-52', '正常系(V8 縦型検査台)', 'CGLの検査台で帯鋼が縦に立ち上がり、検査員が板の正面に立っていること', function () {
            const c = open('cgl');
            const L = c.win.ZRM.CGL_LAYOUT;
            const line = centerLine(named(c, 'cgl_strip_delivery'));
            const vertical = function (x) {
                let n = 0;
                for (let i = 1; i < line.length; i++) if (Math.abs(line[i][0] - x) < 0.006 && Math.abs(line[i - 1][0] - x) < 0.006) n += line[i][1] - line[i - 1][1];
                return n;
            };
            assert(vertical(L.INSPECT_UP_X) > 2.4, '上昇する縦パスがありません: ' + vertical(L.INSPECT_UP_X).toFixed(2));
            assert(vertical(L.INSPECT_DOWN_X) < -2.4, '下降する縦パスがありません: ' + vertical(L.INSPECT_DOWN_X).toFixed(2));
            flat(line, L.INSPECT_X, L.INSPECT_TOP_Y, '検査台の頂部');
            flat(line, L.TRIMMER_X + 1.5, L.EXIT_PASS_Y, '検査台の入口');
            flat(line, L.INSPECT_DOWN_X + 0.6, L.EXIT_PASS_Y, '検査台の出口');
            const eye = L.INSPECT_BRIDGE.y + 1.6;
            assert(L.INSPECT_BRIDGE.x1 < L.INSPECT_UP_X && eye > L.EXIT_PASS_Y + 0.6 && eye < L.INSPECT_TOP_Y - 0.4, '足場に立った目の高さが縦の板面から外れています');
            assert(L.INSPECT_BRIDGE.y - 0.15 > L.EXIT_PASS_Y, '足場が水平な帯鋼に当たります');
            close(c);
        });

        runCase('N-53', '正常系(V8 先端支持)', '左右リールの先端支持が全開しても、デフレクターの架台に当たらないこと', function () {
            const c = open('zrm');
            const L = c.win.ZRM.ZRM_LAYOUT;
            const er = c.app.models.entryAndReels;
            const v = new c.win.THREE.Vector3();
            const edge = function (id, inner, pick) {
                let m = pick === Math.min ? Infinity : -Infinity;
                c.root.updateMatrixWorld(true);
                meshesOf(c.root, id).forEach(function (o) {
                    const a = o.geometry.attributes.position;
                    for (let i = 0; i < a.count; i++) {
                        v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
                        if (v.z > 0.70 && v.z < inner && v.y > 0.12) m = pick(m, Math.abs(v.x));
                    }
                });
                return m;
            };
            [['ltr', 'left_deflector'], ['rtr', 'right_deflector']].forEach(function (k) {
                [0.25, 0.5, 0.75, 1].forEach(function (o) {
                    er[k[0] + 'Reel'].setOutboardOpen(o);
                    const gap = edge(k[0] + '_outboard', 1.12, Math.min) - edge(k[1], 1.12, Math.max);
                    assert(gap > 0, k[0] + ' の先端支持（開度' + o + '）がデフレクターに当たります: ' + gap.toFixed(3));
                });
            });
            assert(L.SUPPORT_OPEN > 0.9, '先端支持の開き角が足りません');
            close(c);
        });

        runCase('E-37', '想定外(V8 可動部)', 'ベンディングロール・シャーへのNaN・無限大・範囲外・文字列・nullで姿勢が壊れないこと', function () {
            const c = open('zrm');
            const er = c.app.models.entryAndReels;
            [NaN, Infinity, -Infinity, -5, 9, 'x', null, undefined, {}].forEach(function (v) {
                er.setPorBender(v);
                [er.leftShear, er.rightShear].forEach(function (s) { s.setCut(v); s.setCrop(v, v); s.setCrop(1, v); s.setCrop(-1, 0.5); s.setCrop(v, 0.5); });
                c.root.updateMatrixWorld(true);
                ['por_bender', 'left_shear', 'right_shear'].forEach(function (id) {
                    meshesOf(c.root, id).forEach(function (m) { assert(m.matrixWorld.elements.every(isFinite), id + ' の姿勢が壊れました: ' + String(v)); });
                });
            });
            close(c);
        });

        runCase('E-38', '想定外(V8 単独操作)', '通板の途中でベンディングロールやシャーを単独操作しても、帯鋼が壊れず元に戻ること', function () {
            const c = open('zrm');
            const strip = c.app.models.coilAndStrip.segPorToPinch.mesh;
            pose(c.engine, 1, 0.3);
            const before = centerLine(strip).map(function (p) { return p[1]; });
            [0, 0.37, 1, 99, -99].forEach(function (v) {
                assert(c.engine.setManualOverride('porBender', v), '単独操作が拒否されました: ' + v);
                c.engine.setManualOverride('leftShearCut', v);
                c.engine.setManualOverride('rightShearCut', v);
                c.engine.update(0.016);
                assert(Array.prototype.every.call(strip.geometry.attributes.position.array, isFinite), '帯鋼に非有限の頂点があります: ' + v);
            });
            [NaN, Infinity, 'x', undefined].forEach(function (v) { assert(!c.engine.setManualOverride('porBender', v), '不正な値を受け付けました: ' + String(v)); });
            pose(c.engine, 1, 0.3);
            centerLine(strip).forEach(function (p, i) { assert(Math.abs(p[1] - before[i]) < 1e-5, '単独操作の後に形が戻りません'); });
            close(c);
        });

        runCase('E-39', '想定外(V8 割込み)', '切断の途中で組替・工程移動・リセットをしても、切り端が残らないこと', function () {
            const c = open('zrm');
            const e = c.engine;
            // 切り端が落ちている途中の時刻を探す（工程の時間割が変わっても成り立つように）
            const seen = [];
            for (let i = 0; i <= 200; i++) { pose(e, 3, i / 200); if (cropOf(c, 'left_shear')) seen.push(i / 200); }
            assert(seen.length > 2, '前提：切り端が出ていません');
            const mid = seen[Math.floor(seen.length / 2)];
            pose(e, 3, mid);
            e.jumpToStep(2);
            assert(!cropOf(c, 'left_shear'), '工程移動の後に切り端が残りました');
            pose(e, 3, mid);
            e.reset();
            assert(!cropOf(c, 'left_shear'), 'リセットの後に切り端が残りました');
            pose(e, 3, mid);
            const at = e.state.stepElapsed;
            e.startRollChange();
            for (let i = 0; i < 600 && e.state.mode === 'roll_change'; i++) e.update(0.1);
            e.setPlaying(false);
            assert(e.state.mode === 'rolling' && e.state.stepIndex === 3 && Math.abs(e.state.stepElapsed - at) < 0.3, '組替後に切断の続きへ戻りません');
            assert(cropOf(c, 'left_shear'), '組替後に切り端の続きが表示されません');
            close(c);
        });

        runCase('E-40', '想定外(V8 帯鋼の切出し)', '範囲が逆・範囲外・NaN・空の点列でも、帯鋼の切出しが壊れないこと', function () {
            const Z = getApp().win.ZRM;
            const list = [[0, 0], [1, 1], [1, 2], [3, 2]];
            [[2, 1], [NaN, 1], [0, NaN], [5, 9], [-9, -5], [1, 1.001]].forEach(function (r) { assert(Z.clipPathX(list, r[0], r[1]) === null, '範囲 ' + r + ' を処理しました'); });
            assert(Z.clipPathX([], 0, 1) === null && Z.clipPathX(null, 0, 1) === null && Z.clipPathX([[0, 0]], 0, 1) === null, '空の点列を処理しました');
            const p = Z.clipPathX(list, 0.5, 2);
            assert(p[0][0] === 0.5 && p[0][1] === 0.5 && p[p.length - 1][0] === 2 && p[p.length - 1][1] === 2, '切り口の位置が違います: ' + JSON.stringify(p));
            assert(Z.clipPathX(list, -Infinity, Infinity).length >= 3, '全範囲の指定で点が欠けました');
        });

        runCase('E-41', '想定外(V8 点数超過)', '上限を超える点を渡すと、欠けたことが記録され、頂点は有限値のままであること', function () {
            const c = getApp();
            const s = c.win.ZRM.createStrip({ stripSteel: new c.win.THREE.MeshStandardMaterial() }, 10);
            s.setPoints(Array.from({ length: 25 }, function (_, i) { return [i, 0]; }));
            assert(s.mesh.userData.stripOverflow === 15, '超過数が記録されません: ' + s.mesh.userData.stripOverflow);
            assert(Array.prototype.every.call(s.mesh.geometry.attributes.position.array, isFinite), '非有限の頂点があります');
            s.setPoints([[0, 0], [1, 0]]);
            assert(s.mesh.userData.stripOverflow === 0, '超過の記録が解除されません');
        });
    };
})(window);
