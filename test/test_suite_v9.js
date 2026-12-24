/**
 * V9 追加テスト：電気室棟（ケーブル室2層・電力室・制御室）、盤の中身、ケーブル、HMI端末
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV9Tests = function (runCase, assert, getApp, meshesOf) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const BUILDINGS = { zrm: ['zrm_er'], pltcm: ['pltcm_er1', 'pltcm_er2'], cgl: ['cgl_er1', 'cgl_er2'], steel: ['steel_er1', 'steel_er2'], hsm: ['hsm_er1', 'hsm_er2'] };
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = { zrm: c.app.simEngine, pltcm: c.app.pltcmEngine, cgl: c.app.cglEngine, steel: c.app.steelEngine, hsm: c.app.hsmEngine }[line];
            e.setPlaying(false);
            c.app.interactionMgr.setElecWallTransparent(false);
            const root = (line === 'zrm' ? c.app.models : c.app[line + 'Model']).root;
            return { win: c.win, app: c.app, doc: c.win.document, Z: c.win.ZRM, T: c.win.THREE, engine: e, root: root, rooms: c.app.interactionMgr.getElecRooms(), im: c.app.interactionMgr, sm: c.app.sceneMgr };
        }
        function close(c) {
            c.rooms.setAllOpen(false, true);
            c.im.selectEquipment(null, false);
            c.im.setElecWallTransparent(false);
            c.app.switchLine('zrm');
        }
        /** カメラを置いて、電気室の表示を合わせる */
        function look(c, pos, target) {
            c.sm.flyTo(pos, target, 1);
            c.sm.update(5);
            c.rooms.update(0.01, c.sm.camera, function () { return c.engine.state; });
            c.root.updateMatrixWorld(true);
            c.sm.camera.updateMatrixWorld(true);
        }
        function step(c, sec) { for (let t = 0; t < sec; t += 0.1) c.rooms.update(0.1, c.sm.camera, function () { return c.engine.state; }); }
        const shown = function (c, el) { return Boolean(el) && !el.hidden && c.win.getComputedStyle(el).display !== 'none'; };
        /** 3D座標の位置を、実際のマウス操作と同じ事象でクリックする */
        function click3d(c, world) {
            const el = c.sm.renderer.domElement;
            c.root.updateMatrixWorld(true);     // 実際の画面では、描画のたびに更新される
            const r = el.getBoundingClientRect();
            const v = world.clone().project(c.sm.camera);
            const p = { clientX: r.left + (v.x + 1) / 2 * r.width, clientY: r.top + (1 - v.y) / 2 * r.height, bubbles: true, button: 0, pointerId: 1 };
            el.dispatchEvent(new c.win.PointerEvent('pointerdown', p));
            el.dispatchEvent(new c.win.PointerEvent('pointerup', p));
        }
        function partCenter(c, id, i) {
            const p = c.rooms.getPanel(id);
            const q = p.getParts()[i];
            p.group.updateWorldMatrix(true, false);
            return new c.T.Vector3((q.min[0] + q.max[0]) / 2, (q.min[1] + q.max[1]) / 2, q.max[2]).applyMatrix4(p.group.matrixWorld);
        }

        // ============================================================
        // 正常系
        // ============================================================
        runCase('N-54', '正常系(V9棟構成)', '電気室がZRM 1棟、ほかの4ラインは2棟ずつで、地下・中間のケーブル室と8つの部屋を持つこと', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                const L = { zrm: c.Z.ZRM_LAYOUT, pltcm: c.Z.PLTCM_LAYOUT, cgl: c.Z.CGL_LAYOUT, steel: c.Z.STEEL_LAYOUT, hsm: c.Z.HSM_LAYOUT }[line];
                const E = c.Z.ELEC_LAYOUT;
                assert(c.rooms.buildings.map(function (b) { return b.id; }).join() === BUILDINGS[line].join(), line + ' の棟が違います');
                assert(E.B1_Y < 0 && E.F1_Y === 0 && E.MID_Y > 2.5 && E.F2_Y - E.MID_Y > 1.8 && E.ROOF_Y - E.F2_Y > 2.6, '階の高さが不正です');
                let prev = -Infinity;
                c.rooms.buildings.forEach(function (b) {
                    const rooms = new Set(b.data.panels.map(function (p) { return p.room; }));
                    ['hv', 'tr', 'drive', 'lv', 'plc', 'pcs', 'inst', 'ups'].forEach(function (r) { assert(rooms.has(r), b.id + ' に盤の無い部屋: ' + r); });
                    b.data.panels.forEach(function (p) {
                        const w = c.Z.ELEC_PANEL_TYPES[p.type].size;
                        const R = E.ROOMS[p.room];
                        assert(p.x - w[0] / 2 >= R[0] - 0.01 && p.x + w[0] / 2 <= R[1] + 0.01, p.id + ' が部屋からはみ出しています');
                        assert(p.y === (p.floor === 1 ? E.F1_Y : E.F2_Y) && p.y + w[1] < (p.floor === 1 ? E.MID_Y : E.ROOF_Y) - E.SLAB, p.id + ' の高さが階に合いません');
                    });
                    b.data.panels.forEach(function (p, i) {
                        b.data.panels.slice(i + 1).forEach(function (q) {
                            if (p.floor !== q.floor || p.room !== q.room) return;
                            const a = c.Z.ELEC_PANEL_TYPES[p.type].size;
                            const d = c.Z.ELEC_PANEL_TYPES[q.type].size;
                            const over = Math.abs(p.x - q.x) < (a[0] + d[0]) / 2 - 0.005 && Math.abs(p.z - q.z) < (a[2] + d[2]) / 2 - 0.005;
                            assert(!over, p.id + ' と ' + q.id + ' が重なっています');
                        });
                    });
                    const box = new c.T.Box3().setFromObject(b.clearMesh);
                    assert(box.max.z < L.BUILDING.zMin, b.id + ' が工場建屋と重なっています');
                    assert(box.min.x > prev, '棟どうしが重なっています');
                    prev = box.max.x;
                });
                close(c);
            });
        });

        runCase('N-55', '正常系(V9盤の扉)', '盤を選ぶと1面だけ扉が開き、選択を外すと閉じ、一括開閉が全部の盤に効くこと', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                const id = BUILDINGS[line][0] + '_plc_cpu1';
                const all = [];
                c.rooms.buildings.forEach(function (b) { Object.keys(b.panels).forEach(function (k) { all.push(b.panels[k]); }); });
                const n = function () { return all.filter(function (p) { return p.isOpen(); }).length; };
                assert(n() === 0, line + ' はじめから開いた盤があります');
                assert(c.im.selectEquipment(id, false), '選べません: ' + id);
                step(c, 1);
                assert(n() === 1 && c.rooms.getPanel(id).getOpenRatio() === 1, line + ' 選んだ盤だけが開いていません: ' + n());
                assert(c.im.getElecWallTransparent(), '壁が透けていません');
                c.rooms.setDoor(id, false);
                step(c, 1);
                assert(c.rooms.getPanel(id).getOpenRatio() === 0, '手動で閉まりません');
                c.rooms.setAllOpen(true, false);
                step(c, 1);
                assert(n() === all.length - 1, '一括で開いていない盤があります（手で閉じた1面を除く）: ' + n() + '/' + all.length);
                c.im.selectEquipment(null, false);
                assert(n() === all.length, '選択を外した後に、一括開の状態へ戻りません');
                c.rooms.setAllOpen(false, false);
                step(c, 1);
                assert(all.every(function (p) { return p.getOpenRatio() === 0; }), '一括で閉まりません');
                close(c);
            });
        });

        runCase('N-56', '正常系(V9盤の中身)', '全種類の盤で部品が箱の中に収まり、解説を持ち、PLC・I/O・RY・AVR・FFB・C.PRO・ヒューズがそろうこと', function () {
            const c = open('zrm');
            const kit = c.Z.elecCabinetKit;
            const all = new Set();
            const looks = {};
            const used = {};
            Object.keys(c.Z.ELEC_BUILDING_DATA).forEach(function (b) { c.Z.ELEC_BUILDING_DATA[b].panels.forEach(function (p) { used[p.type + ':' + (p.variant || 0)] = p; }); });
            Object.keys(used).forEach(function (k) {
                const p = used[k];
                const g = kit.getInterior(p.type, p.variant);
                const s = c.Z.ELEC_PANEL_TYPES[p.type].size;
                assert(g.parts.length >= 5, k + ' の部品が少なすぎます: ' + g.parts.length);
                g.parts.forEach(function (q) {
                    const d = c.Z.ELEC_PARTS[q.key];
                    assert(d && d.name && d.role.length >= 10, k + ' に解説の無い部品: ' + q.key);
                    all.add(q.key);
                    assert(q.min[0] >= -s[0] / 2 - 0.01 && q.max[0] <= s[0] / 2 + 0.01 && q.min[1] >= -0.01 && q.max[1] <= s[1] + 0.01 && q.min[2] >= -s[2] / 2 - 0.01 && q.max[2] <= s[2] / 2 + 0.02, k + ' の部品が箱からはみ出しています: ' + q.key);
                });
                looks[p.type] = looks[p.type] || {};
                looks[p.type][g.parts.map(function (q) { return q.key; }).join()] = 1;
            });
            ['plc_cpu', 'plc_di', 'plc_do', 'plc_ai', 'plc_ao', 'plc_base', 'avr', 'ffb', 'cp'].forEach(function (k) { assert(all.has(k), '部品がありません: ' + k); });
            const names = Array.from(all).map(function (k) { return c.Z.ELEC_PARTS[k].name; }).join(' ');
            ['リレー', 'ヒューズ', '端子台', '遮断器', '電磁接触器'].forEach(function (w) { assert(names.indexOf(w) !== -1, '部品がありません: ' + w); });
            assert(Object.keys(used).length >= 35, '盤の型の数が足りません: ' + Object.keys(used).length);
            assert(Object.keys(looks.plc_io).length === 3 && Object.keys(looks.inst).length === 5 && Object.keys(looks.vvvf).length >= 2, '同じ盤種の型に違いがありません');
            close(c);
        });

        runCase('N-57', '正常系(V9ケーブル)', '5区分のケーブルが自分の区分のトレイだけに載り、棟の外へはみ出さず、ほかの区分の色と混ざらないこと', function () {
            const c = open('pltcm');
            const E = c.Z.ELEC_LAYOUT;
            const kit = c.Z.elecCableKit;
            const colors = Object.keys(c.Z.ELEC_CABLE_CLASSES).map(function (k) { return c.Z.ELEC_CABLE_CLASSES[k].color; });
            assert(new Set(colors).size === 5, '区分の色が重複しています');
            ['b1', 'mid'].forEach(function (f) {
                const t = Object.keys(kit.TRAYS[f]).map(function (k) { return kit.TRAYS[f][k]; });
                t.forEach(function (a, i) { t.slice(i + 1).forEach(function (b) { assert(a.z !== b.z || Math.abs(a.y - b.y) >= 0.35, f + ' のトレイの段が近すぎます'); }); });
            });
            c.rooms.buildings.forEach(function (b) {
                Object.keys(b.cables).forEach(function (k) {
                    const cab = b.cables[k];
                    assert(cab.count >= 5, b.id + ' ' + k + ' のケーブルが少なすぎます: ' + cab.count);
                    const p = cab.matte.attributes.position;
                    let bad = '';
                    for (let i = 0; i < p.count; i++) {
                        const x = p.getX(i);
                        const y = p.getY(i);
                        const z = p.getZ(i);
                        if (!(Math.abs(x) <= E.W / 2 && z >= -E.WALL - 0.05 && z <= E.D && y >= E.B1_Y && y <= E.F2_Y + 0.35)) bad = '棟の外 ';
                        ['b1', 'mid'].forEach(function (f) {
                            Object.keys(kit.TRAYS[f]).forEach(function (o) {
                                const t = kit.TRAYS[f][o];
                                if (o === k || x < t.x0 || x > t.x1 || Math.abs(z - t.z) > kit.WIDTH / 2 - 0.02 || y < t.y + 0.005 || y > t.y + 0.095) return;
                                bad = o + 'のトレイの中 ';
                            });
                        });
                        if (bad) { bad += [x, y, z].map(function (v) { return v.toFixed(2); }).join(','); break; }
                    }
                    assert(!bad, b.id + ' ' + k + ' のケーブルが ' + bad);
                });
            });
            close(c);
        });

        runCase('N-58', '正常系(V9部品のクリック)', '開いた盤の部品をクリックすると、視点を動かさずに名前と役割が出ること', function () {
            const c = open('zrm');
            const id = 'zrm_er_plc_io1';
            const eq = c.Z.EQUIPMENT_MAP[id];
            c.im.selectEquipment(id, false);
            look(c, eq.cameraPos, eq.cameraTarget);
            step(c, 1);
            const parts = c.rooms.getParts(id);
            ['plc_di', 'avr', 'cp'].forEach(function (key) {
                const i = parts.findIndex(function (p) { return p.key === key; });
                assert(i >= 0, '部品がありません: ' + key);
                const before = c.sm.camera.position.clone();
                click3d(c, partCenter(c, id, i));
                c.sm.update(0.5);
                assert(c.im.getSelectedId() === id, 'クリックで選択が変わりました');
                assert(before.distanceTo(c.sm.camera.position) < 0.01, '部品のクリックで視点が動きました');
                const info = c.doc.querySelector('.part-info');
                assert(shown(c, info) && info.querySelector('strong').textContent === c.Z.ELEC_PARTS[key].name, key + ' の名前が出ません: ' + (info && info.textContent));
                assert(info.querySelector('p').textContent === c.Z.ELEC_PARTS[key].role, key + ' の役割が出ません');
            });
            close(c);
        });

        runCase('N-59', '正常系(V9案内バー)', '電気室を見る間だけ案内バーが出て、全部の部屋・両方の棟へ移れ、扉の一括ボタンと表示設定が連動すること', function () {
            const c = open('pltcm');
            const bar = c.doc.getElementById('elec-bar');
            const ui = c.app.uiCtrl;
            const settle = function () { c.sm.update(5); step(c, 0.1); ui.updateUI(); };
            ui.goView('overview');
            settle();
            assert(!shown(c, bar), '全体の視点で案内バーが出ています');
            ui.goView('electrical_exit');
            settle();
            assert(shown(c, bar) && c.rooms.getView().building === 'pltcm_er2', '出側電気室が見えていません');
            const buttons = Array.from(bar.querySelectorAll('button'));
            assert(buttons.length === 13, 'ボタンの数が違います: ' + buttons.length);
            const area = bar.getBoundingClientRect();
            buttons.forEach(function (b) { const r = b.getBoundingClientRect(); assert(r.width > 0 && r.right <= area.right + 1 && r.bottom <= area.bottom + 1, 'ボタンがはみ出しています: ' + b.textContent); });
            const want = { 'PLC室': 0, '中間ケーブル室': 1.5, '地下ケーブル室': -1 };
            buttons.slice(2, 12).forEach(function (b) {
                b.click();
                settle();
                const v = c.rooms.getView();
                assert(v && v.building === 'pltcm_er2' && c.rooms.buildings[1].contents.visible, b.textContent + ' で電気室が見えません');
                if (want[b.textContent] !== undefined) assert(v.level === want[b.textContent], b.textContent + ' の階が違います: ' + v.level);
                assert(b.getAttribute('aria-pressed') === 'true', b.textContent + ' が選択中の表示になりません');
            });
            buttons[0].click();
            settle();
            assert(c.rooms.getView().building === 'pltcm_er1', '入側の棟へ移れません');
            const box = c.doc.getElementById('toggle-elec-doors');
            buttons[12].click();
            assert(c.rooms.getAllOpen() && box.checked && buttons[12].textContent.indexOf('閉じる') !== -1, '一括ボタンが効きません');
            box.click();
            assert(!c.rooms.getAllOpen() && buttons[12].textContent.indexOf('開く') !== -1, '表示設定と連動しません');
            ui.goView('overview');
            settle();
            assert(!shown(c, bar) && !c.im.getElecWallTransparent(), '電気室を離れても表示が戻りません');
            close(c);
        });

        runCase('N-60', '正常系(V9描画負荷)', '電気室を見ていない時は中身を描かず、中にいる時はその階だけを描き、照明が元へ戻ること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                c.app.uiCtrl.goView('overview');
                c.sm.update(5);
                step(c, 0.1);
                assert(c.rooms.buildings.every(function (b) { return !b.contents.visible; }), line + ' 見ていない電気室の中身を描いています');
                assert(c.rooms.getLamps() === null, '見ていないのに室内照明が入っています');
                const b = c.rooms.buildings[0];
                let n = 0;
                (function walk(o) {
                    if (!o.visible && o !== b.contents) return;     // 閉じた盤の中身は描かないので数えない
                    if (o.isMesh) n += 1;
                    o.children.forEach(walk);
                })(b.group);
                assert(n < 420, b.id + ' の部品が多すぎます: ' + n);
                const E = c.Z.ELEC_LAYOUT;
                const at = function (p) { return c.Z.elecToWorld(b.data, b.data.zMin, p); };
                [[E.F1_Y + 1.6, 1], [E.F2_Y + 1.6, 2], [E.B1_Y + 1.6, -1], [E.MID_Y + 1.2, 1.5]].forEach(function (q) {
                    look(c, at([3, q[0], 7.0]), at([3, q[0], 3]));
                    const v = c.rooms.getView();
                    assert(v && v.level === q[1], line + ' 階の判定が違います: ' + JSON.stringify(v));
                    assert(b.floors[1].visible === (q[1] === 1) && b.floors[2].visible === (q[1] === 2), 'ほかの階の盤を描いています');
                    assert(c.rooms.getLamps().every(function (l) { return l.every(isFinite); }), '照明の位置が不正です');
                });
                close(c);
            });
        });

        runCase('N-61', '正常系(V9 HMI端末)', '各棟の4か所にHMI端末があり、画面が運転状態に合わせて描き替わること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                const map = { zrm: c.Z.EQUIPMENT_MAP, pltcm: c.Z.PLTCM_EQUIPMENT_MAP, cgl: c.Z.CGL_EQUIPMENT_MAP, steel: c.Z.STEEL_EQUIPMENT_MAP, hsm: c.Z.HSM_EQUIPMENT_MAP }[line];
                BUILDINGS[line].forEach(function (b) {
                    ['plc', 'pcs', 'inst', 'drive'].forEach(function (k) { const id = b + '_hmi_' + k; assert(map[id] && meshesOf(c.root, id).length, 'HMI端末がありません: ' + id); });
                });
                c.app.uiCtrl.goView('electrical');
                c.sm.update(5);
                const n = c.rooms.screens.getDrawCount();
                step(c, 3.2);
                const d = c.rooms.screens.getDrawCount() - n;
                assert(d >= 3 && d <= 5, line + ' 画面の描き替えが約1秒ごとになっていません: ' + d);
                c.app.uiCtrl.goView('overview');
                c.sm.update(5);
                step(c, 0.1);
                const m = c.rooms.screens.getDrawCount();
                step(c, 3);
                assert(c.rooms.screens.getDrawCount() === m, '見ていない画面を描き続けています');
                close(c);
            });
        });

        runCase('N-62', '正常系(V9旧電気室)', '建屋内の旧電気室が残っておらず、地面のふたが壁の透過と一緒に開閉すること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                const map = { zrm: c.Z.EQUIPMENT_MAP, pltcm: c.Z.PLTCM_EQUIPMENT_MAP, cgl: c.Z.CGL_EQUIPMENT_MAP, steel: c.Z.STEEL_EQUIPMENT_MAP, hsm: c.Z.HSM_EQUIPMENT_MAP }[line];
                ['elec_mcc_panel', 'elec_room', 'pltcm_elec_room', 'cgl_elec_room'].forEach(function (id) { assert(!map[id] && !meshesOf(c.root, id).length, '旧電気室が残っています: ' + id); });
                const b = c.rooms.buildings[0];
                const lids = meshesOf(c.root, b.id + '_building').filter(function (m) { return m.geometry.type === 'ShapeGeometry'; });
                assert(lids.length === 1, '地面のふたが1枚ではありません');
                const v = b.data.views[0];
                look(c, v.pos, v.target);
                assert(lids[0].visible && !b.contents.visible, '壁を透かす前から地下が見えています');
                c.im.setElecWallTransparent(true);
                step(c, 0.1);
                assert(!lids[0].visible && b.contents.visible, '壁を透かしても中が見えません');
                close(c);
            });
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-42', '想定外(V9盤API)', '無い盤・型の違う値・危険な名前を渡しても例外にならず、何も変わらないこと', function () {
            const c = open('zrm');
            const r = c.rooms;
            [null, undefined, 0, NaN, '', {}, [], '__proto__', 'constructor', 'toString', 'zrm_er_plc_cpu99', 'pltcm_er1_plc_cpu1'].forEach(function (v) {
                r.setSelected(v);
                assert(r.setDoor(v, true) === false && r.isOpen(v) === false && r.getPanel(v) === null && r.getParts(v).length === 0, '不正な盤を受け付けました: ' + String(v));
                assert(r.pickPart(v, null) === -1 && r.highlightPart(v, 'avr') === 0, '不正な盤の部品を返しました: ' + String(v));
            });
            const id = 'zrm_er_ry1';
            c.im.selectEquipment(id, false);
            assert(r.pickPart(id, null) === -1, '視線なしで部品を返しました');
            [[null, null], ['__proto__', -1], ['avr', 1e9], ['avr', NaN], ['nothing', 1.5]].forEach(function (q) { r.highlightPart(id, q[0], q[1]); });
            assert(r.highlightPart(id, 'nothing') === 0, '無い部品を強調しました');
            close(c);
        });

        runCase('E-43', '想定外(V9時間とカメラ)', '負・NaN・巨大な経過時間や、不正なカメラ位置で表示が壊れないこと', function () {
            const c = open('cgl');
            const id = 'cgl_er1_mcc1';
            c.im.selectEquipment(id, false);
            [-5, NaN, 0, 1e9, undefined].forEach(function (dt) { c.rooms.update(dt, c.sm.camera, function () { return c.engine.state; }); });
            const o = c.rooms.getPanel(id).getOpenRatio();
            assert(isFinite(o) && o >= 0 && o <= 1, '扉の開き具合が不正です: ' + o);
            const cam = c.sm.camera.clone();
            [NaN, Infinity, 1e12].forEach(function (v) {
                cam.position.set(v, v, v);
                c.rooms.update(0.1, cam, null);
                assert(c.rooms.getView() === null && c.rooms.getLamps() === null, '不正な位置で中身を描きました: ' + v);
            });
            [null, undefined, {}, { telemetry: null }, { telemetry: { speed: NaN }, steps: null }].forEach(function (s) { c.rooms.screens.draw(s); });
            step(c, 1);
            close(c);
        });

        runCase('E-44', '想定外(V9連打)', '扉の一括開閉・盤の選択・ライン切替を素早く繰り返しても、開いたままや形状データの増加が残らないこと', function () {
            const c = open('zrm');
            const ids = Object.keys(c.rooms.buildings[0].panels);
            const cycle = function () {
                for (let i = 0; i < 12; i++) {
                    c.rooms.setAllOpen(i % 2 === 0, false);
                    c.im.selectEquipment(ids[(i * 7) % ids.length], false);
                    c.rooms.highlightPart(ids[(i * 7) % ids.length], 'duct');
                    step(c, 0.1);
                }
                c.rooms.setAllOpen(false, false);
                c.app.switchLine('pltcm');
                c.app.switchLine('zrm');
                c.app.interactionMgr.getElecRooms().setAllOpen(false, true);
                c.sm.render();
            };
            cycle();
            const g = c.sm.renderer.info.memory.geometries;
            cycle();
            cycle();
            assert(c.sm.renderer.info.memory.geometries <= g + 2, '形状データが増え続けています: ' + g + '→' + c.sm.renderer.info.memory.geometries);
            assert(ids.every(function (id) { return !c.rooms.isOpen(id); }), '扉が開いたままの盤があります');
            assert(c.im.getSelectedId() === null, '選択が残っています');
            close(c);
        });

        runCase('E-45', '想定外(V9案内バー)', '無い棟・無い部屋への移動を拒み、視点を動かさないこと', function () {
            const c = open('zrm');
            c.app.uiCtrl.goView('overview');
            c.sm.update(5);
            const p = c.sm.camera.position.clone();
            [[null, null], ['zrm_er', 'nothing'], ['zrm_er', '__proto__'], ['pltcm_er1', 'plc'], ['__proto__', 'all'], [{}, []], ['zrm_er', undefined]].forEach(function (q) {
                assert(c.app.uiCtrl.goElecRoom(q[0], q[1]) === false, '不正な行き先を受け付けました: ' + String(q));
            });
            c.sm.update(5);
            assert(p.distanceTo(c.sm.camera.position) < 1e-6, '視点が動きました');
            close(c);
        });

        runCase('E-46', '想定外(V9クリック)', '閉じた盤・扉・床や間仕切りをクリックしても、奥の部品や別の階の盤を選ばないこと', function () {
            const c = open('zrm');
            const id = 'zrm_er_plc_io1';
            const eq = c.Z.EQUIPMENT_MAP[id];
            c.im.setElecWallTransparent(true);
            c.im.setFocusOnPick(false);
            look(c, eq.cameraPos, eq.cameraTarget);
            const ray = new c.T.Raycaster();
            const at = partCenter(c, id, 3);
            ray.set(c.sm.camera.position, at.clone().sub(c.sm.camera.position).normalize());
            assert(c.rooms.pickPart(id, ray.ray) === -1, '閉じた盤の中の部品を選びました');
            click3d(c, at);
            assert(c.im.getSelectedId() === id && c.rooms.isOpen(id), '閉じた盤のクリックで開きません');
            assert(!shown(c, c.doc.querySelector('.part-info')), '開く前から部品の説明が出ています');
            // 2Fの床を真上から見下ろしてクリックしても、下の階の盤は選ばれない
            c.im.selectEquipment(null, false);
            const E = c.Z.ELEC_LAYOUT;
            const b = c.rooms.buildings[0];
            const w = function (p) { return c.Z.elecToWorld(b.data, b.data.zMin, p); };
            look(c, w([-9.0, E.F2_Y + 2.4, 6.9]), w([-9.0, E.F2_Y, 6.6]));
            click3d(c, new c.T.Vector3().fromArray(w([-9.0, E.F2_Y, 6.6])));
            assert(c.im.getSelectedId() === null, '床の下の設備を選びました: ' + c.im.getSelectedId());
            c.im.setFocusOnPick(true);
            close(c);
        });

        runCase('E-47', '想定外(V9文字の扱い)', '盤の名前や部品の解説にHTMLが混じっても、文字として表示すること', function () {
            const c = open('zrm');
            const real = c.Z.EQUIPMENT_MAP.zrm_er_ry1;
            const evil = Object.assign({}, real, { name: '<img src=x onerror="window.__v9=1">', description: '<b>x</b>' });
            const root = c.doc.getElementById('detail-content');
            const panel = c.Z.createDetailPanel({ getEngine: function () { return c.engine; }, getAreas: function () { return []; }, getElecRooms: c.im.getElecRooms, onFocus: function () {}, onHousingChange: function () {} });
            panel.render(evil);
            assert(!root.querySelector('img') && !root.querySelector('b') && root.textContent.indexOf('<img') !== -1, 'HTMLとして解釈されました');
            assert(c.win.__v9 === undefined, 'スクリプトが動きました');
            [null, -1, 1e6, 'a', 1.5].forEach(function (i) { assert(panel.showPart(i) === false, '不正な部品番号を受け付けました: ' + i); });
            [null, {}, { elecKind: 'panel', id: '__proto__' }, { elecKind: 'panel', id: 5 }].forEach(function (e) { assert(c.Z.createElecInterior(e, c.rooms) === null, '不正な機器で欄を作りました'); });
            panel.render(null);
            close(c);
        });
    };
})(window);
