/**
 * V30 追加テスト：停止の記録、軸受給油・純水冷却、装入用 PHOTO CELL、運転室の透過と操作デスク、板破断、
 *                 加減速トルク、通信箱・光ケーブル・現場の盤、システム構成図、電気学習コース
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV30Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const mapOf = function (Z, l) { return { zrm: Z.EQUIPMENT_MAP, pltcm: Z.PLTCM_EQUIPMENT_MAP, cgl: Z.CGL_EQUIPMENT_MAP, steel: Z.STEEL_EQUIPMENT_MAP, hsm: Z.HSM_EQUIPMENT_MAP }[l]; };
        const layoutOf = function (Z, l) { return Z[l.toUpperCase() + '_LAYOUT']; };
        const near = function (a, b, tol) { return Math.abs(a - b) <= tol; };
        const context = function () {
            const a = getApp();
            const c = { win: a.win, app: a.app, Z: a.win.ZRM, T: a.win.THREE, doc: a.win.document, im: a.app.interactionMgr, L: a.app.uiCtrl.learn };
            c.engine = function (l) { return l === 'zrm' ? a.app.simEngine : a.app[l + 'Engine']; };
            c.root = function (l) { return l === 'zrm' ? a.app.zrmRoot || a.app.sceneMgr.scene : a.app[l + 'Model'].root; };
            c.close = function () {
                Array.from(c.doc.querySelectorAll('dialog[open]')).forEach(function (d) { d.close(); });
                if (c.L.tour.isOn()) c.L.tour.stop();
                c.im.selectEquipment(null, false);
                a.app.switchLine('zrm');
                a.app.simEngine.reset();
                a.app.simEngine.setPlaying(false);
                a.app.uiCtrl.goView('overview');
                a.app.sceneMgr.update(5);
            };
            return c;
        };
        const withContext = function (fn) { const c = context(); try { fn(c); } finally { c.close(); } };
        /** 名前か機器IDで、いちばん上の部品を集める */
        const groupsOf = function (root, id) {
            const out = [];
            root.traverse(function (o) { if (o.userData.equipmentId === id && !(o.parent && o.parent.userData.equipmentId === id)) out.push(o); });
            return out;
        };

        runCase('N-257', '正常系(V30 機器の登録)', '加えた機器が、一覧・3D・英語名・やさしい説明・安全の注意・視点にそろい、大容量ドライブの電気室に純水冷却装置があること', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const map = mapOf(c.Z, l);
                    const seen = new Set(c.im.getIndexedEquipmentIds());
                    c.Z.V30_EQUIPMENT_IDS[l].forEach(function (id) {
                        const q = map[id];
                        assert(q && seen.has(id), id + ' が、一覧か3Dにありません');
                        assert(/^[\x20-\x7e]{6,}$/.test(q.enName) && q.description.length > 60 && q.specs.length >= 3, id + ' の英語名か説明が足りません');
                        assert(String(c.Z.easyText.equipment(id) || '').length > 8 && c.Z.safety.hazardsFor(q).length > 0, id + ' に、やさしい説明か安全の注意がありません');
                    });
                    layoutOf(c.Z, l).ELEC_BUILDINGS.forEach(function (b) { assert(map[b.id + '_drv_wcu1'] && seen.has(b.id + '_drv_wcu1'), b.id + ' に純水冷却装置がありません'); });
                });
                ['zrm_motor_lube', 'zrm_por_photo'].concat(['pltcm_motor_lube', 'pltcm_por_photo', 'cgl_por_photo']).forEach(function (id) { assert(c.Z.V30_EQUIPMENT_IDS[id.split('_')[0]].indexOf(id) >= 0, id + ' が一覧にありません'); });
            });
        });

        runCase('N-258', '正常系(V30 STDの表記)', 'PLTCMの圧延機に F1〜F5 や号機の表記が残っておらず、1STD〜5STDで表していること', function () {
            const Z = getApp().win.ZRM;
            const bad = [];
            const text = [];
            Z.PLTCM_EQUIPMENT_LIST.forEach(function (e) { text.push(e.name + e.shortName + e.description + e.specs.map(function (s) { return s.label + s.value; }).join('')); });
            Z.PLTCM_PROCESS_STEPS && Z.PLTCM_PROCESS_STEPS.forEach(function (s) { text.push(JSON.stringify(s)); });
            text.forEach(function (t) { if (/(^|[^A-Za-z0-9])F[1-5]([^0-9]|$)|[1-5]号(機|スタンド)/.test(t)) bad.push(t.slice(0, 60)); });
            assert(bad.length === 0, '古い表記が残っています：' + bad.join(' ／ '));
            assert(text.join('').indexOf('5STD') >= 0, 'STDの表記がありません');
            assert(Z.HSM_EQUIPMENT_MAP.hsm_f1, '熱延の F1 まで変えています');
        });

        runCase('N-259', '正常系(V30 運転室の透過)', '運転室の壁だけを透かして戻せ、強調表示をしても材質が混ざらず、運転室を選ぶと自動で透けること', function () {
            withContext(function (c) {
                const R = c.Z.operatorRooms;
                const box = c.doc.getElementById('toggle-room');
                const was = R.isClear();
                const mats = function () { return R.getShells().map(function (s) { const o = [s.mesh.material.uuid]; return o.join(); }).join('/'); };
                try {
                    R.setClear(false);
                    const before = mats();
                    c.im.selectEquipment('operator_pulpit', false);
                    c.app.uiCtrl.applySeeThrough && c.app.uiCtrl.applySeeThrough({ room: true });
                    c.im.setRoomTransparent(true);
                    assert(R.isClear() && mats() !== before, '運転室が透けません');
                    c.im.selectEquipment('main_motor', false);
                    c.im.selectEquipment(null, false);
                    c.im.setRoomTransparent(false);
                    assert(!R.isClear() && mats() === before, '元の材質に戻りません');
                    assert(R.getShells().length >= 11 && box, '透かせる運転室が足りません：' + R.getShells().length);
                } finally { c.im.setRoomTransparent(was); }
            });
        });

        runCase('N-260', '正常系(V30 操作デスクのボタン)', '運転室の操作デスクのボタンを3D画面で押すと、画面のボタンと同じ動きになること', function () {
            withContext(function (c) {
                c.app.switchLine('zrm');
                const e = c.app.simEngine;
                e.reset();
                e.setPlaying(true);
                c.im.setRoomTransparent(true);
                let cap = null;
                c.app.sceneMgr.scene.traverse(function (o) { if (!cap && o.isMesh && o.userData.deskKeyAt && o.userData.equipmentId === 'operator_pulpit') cap = o; });
                assert(cap, '操作デスクが見つかりません');
                cap.updateWorldMatrix(true, false);
                const at = function (key) {
                    const s = [0, 0, 0];         // ボタンとして働く範囲の中央
                    for (let x = -1.2; x <= 1.2; x += 0.02) for (let z = -0.4; z <= 0.4; z += 0.02) {
                        if (cap.userData.deskKeyAt(cap.parent.localToWorld(new c.T.Vector3(x, 0.03, z))) === key) { s[0] += x; s[1] += z; s[2] += 1; }
                    }
                    return s[2] ? cap.parent.localToWorld(new c.T.Vector3(s[0] / s[2], 0.03, s[1] / s[2])) : null;
                };
                const cam = c.app.sceneMgr.camera;
                const el = c.app.sceneMgr.renderer.domElement;
                const click = function (key) {
                    const p = at(key);
                    assert(p, key + ' のボタンがありません');
                    cam.position.set(p.x + 0.05, p.y + 0.9, p.z + 0.5);
                    cam.lookAt(p);
                    cam.updateMatrixWorld(true);
                    const q = p.clone().project(cam);
                    const r = el.getBoundingClientRect();
                    const o = { clientX: r.left + (q.x + 1) / 2 * r.width, clientY: r.top + (1 - q.y) / 2 * r.height, button: 0, bubbles: true, pointerId: 1 };
                    el.dispatchEvent(new c.win.PointerEvent('pointerdown', o));
                    el.dispatchEvent(new c.win.PointerEvent('pointerup', o));
                };
                try {
                    click('stop');
                    assert(e.state.isPlaying === false, '停止ボタンで止まりません');
                    click('start');
                    assert(e.state.isPlaying === true, '始動ボタンで動きません');
                    const i = e.state.stepIndex;
                    click('next');
                    assert(e.state.stepIndex === i + 1, '次の工程へ進みません');
                    click('brk');
                    assert(e.state.mode === 'strip_break', '板破断ボタンが働きません');
                    click('estop');
                    assert(e.state.isPlaying === false, '非常停止で止まりません');
                    assert(c.im.getSelectedId() !== 'operator_pulpit', 'ボタンを押しただけで、運転室が選ばれました');
                } finally { c.im.setRoomTransparent(false); }
            });
        });

        runCase('N-261', '正常系(V30 板破断)', '板破断が決められた段階（ZRM 9、PLTCM 11）を順に進み、張力がすぐに抜けて速度が0になり、終わると中断した工程の続きへ戻ること', function () {
            withContext(function (c) {
                ['zrm', 'pltcm'].forEach(function (l) {
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    const st = e.state;
                    const S = c.Z.STRIP_BREAK;
                    const K = S.planOf(l, 'high');
                    e.reset();
                    const i = st.steps.findIndex(function (s) { return s.type === S.LINES[l].step; });
                    e.jumpToStep(i);
                    e.update(3);
                    e.startStripBreak();
                    const t0 = st.stepElapsed;          // PLTCMは、カローゼルの段取りが済んだ所へ移ってから始まる
                    assert(st.mode === 'strip_break' && st.breakDuration === K.TOTAL, l + ': 始まりません');
                    const seen = [];
                    let guard = 0;
                    while (st.mode === 'strip_break' && guard++ < 2000) {
                        const k = e.stripBreak.phase().key;
                        if (seen[seen.length - 1] !== k) seen.push(k);
                        e.update(0.1);
                        if (st.mode !== 'strip_break') break;
                        const T = st.telemetry;
                        assert([T.lineSpeedMpm, T.rollingForceKn, T.tensionInKn, T.tensionOutKn].every(function (v) { return isFinite(v) && v >= 0; }), l + ': 値が不正です');
                        if (st.breakElapsed > 1 && ['resume', 'thread', 'turn'].indexOf(k) < 0) assert(T.tensionOutKn === 0, l + ': 切れた後も張力が残っています');
                        if (['check', 'cut', 'clear', 'roll', 'eject'].indexOf(e.stripBreak.phase().key) >= 0) assert(T.lineSpeedMpm === 0, l + ': 人が近づく間に動いています');
                    }
                    assert(seen.join() === K.PHASES.map(function (p) { return p.key; }).join(), l + ': 段階の順が違います：' + seen);
                    assert(st.mode === 'rolling' && st.stepIndex === i && near(st.stepElapsed, t0, 0.3), l + ': 元の工程へ戻りません：' + [st.mode, st.stepIndex, st.stepElapsed, t0]);
                    const kit = l === 'zrm' ? c.app.models.stripBreak : c.app.pltcmModel.stripBreak;
                    assert(kit.group.visible === false && st.telemetry.note === '', l + ': 破断の造形か表示が残っています');
                });
            });
        });

        runCase('E-169', '想定外(V30 板破断中の操作)', '板破断の途中で、もう一度押す・工程を移る・最初から・ロール組替・ラインを替えても、造形が残らず動き続けること', function () {
            withContext(function (c) {
                ['zrm', 'pltcm'].forEach(function (l) {
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    const kit = l === 'zrm' ? c.app.models.stripBreak : c.app.pltcmModel.stripBreak;
                    [function () { e.jumpToStep(1); }, function () { e.reset(); }, function () { e.startRollChange(); }].forEach(function (act, n) {
                        e.reset();
                        e.startStripBreak();
                        e.update(5);
                        const at = e.state.breakElapsed;
                        e.startStripBreak();
                        assert(e.state.mode === 'strip_break' && e.state.breakElapsed <= at, l + ': 二度押しで進み方が壊れました');
                        e.update(8);
                        act();
                        e.update(0.1);
                        assert(e.state.mode !== 'strip_break' && kit.group.visible === false, l + ': 片付きません（' + n + '）');
                    });
                    e.reset();
                    e.startStripBreak();
                    [NaN, -1, Infinity, 'x'].forEach(function (d) { e.update(d); assert(isFinite(e.state.breakElapsed) && e.state.breakElapsed >= 0, l + ': 壊れた時間を受け付けました：' + d); });
                    c.app.switchLine('cgl');
                    c.app.switchLine(l);
                    e.update(0.1);
                    assert(isFinite(e.state.telemetry.lineSpeedMpm), l + ': ライン切替の後に値が壊れました');
                    e.reset();
                });
                c.app.switchLine('hsm');
                const b = c.doc.getElementById('btn-strip-break');
                assert(b.hidden || b.closest('[hidden]') || c.win.getComputedStyle(b).display === 'none', '板破断の無いラインにボタンが出ています');
            });
        });

        runCase('N-262', '正常系(V30 加減速トルクとトルク電流)', '加速トルク・トルク電流・弱め磁束・最短の加速時間が、手計算と合うこと', function () {
            const Z = getApp().win.ZRM;
            const P = Z.theory.PAGES.find(function (p) { return p.id === 'accel'; });
            assert(P, '加減速のページがありません');
            const x = Z.theory.clean(P, null);
            const o = P.calc(x);
            // 定格 5,000 kW・500 rpm、J = 3,000 + 8,000/2² = 5,000 kg·m²、0→500 rpm を 6 秒
            assert(near(o.J, 5000, 1e-6) && near(o.GD2, 20000, 1e-6), '慣性の換算が違います：' + o.J);
            assert(near(o.Ta, 5000 * (500 * Math.PI / 30) / 6 / 1000, 1e-6) && near(o.Tn, 9.549 * 5000 / 500, 0.05), '加速トルクか定格トルクが違います：' + o.Ta + ' ' + o.Tn);
            assert(near(o.Te, 40 + o.Tn * 0.03 + o.Ta, 1e-6) && near(o.iq, o.Te / o.Tn * 1400, 1e-6), 'トルク電流が違います：' + o.iq);
            const half = P.calc(Object.assign({}, x, { ta: 3 }));
            assert(near(half.Ta, o.Ta * 2, 1e-6), '時間を半分にしても、加速トルクが2倍になりません');
            const weak = P.calc(Object.assign({}, x, { n2: 1000, ta: 12 }));
            assert(near(weak.Ta, o.Ta, 1e-6) && near(weak.iq, o.iq * 2, 1e-6), '弱め磁束で、トルク電流が2倍になりません：' + weak.iq);
            const best = P.calc(Object.assign({}, x, { ta: o.tMin }));
            assert(near(best.rate, x.over, 0.01), '最短時間で加速した時に、上限と一致しません：' + best.rate);
            P.charts.forEach(function (ch) { const d = ch.draw(x, o); assert(d.series.every(function (s) { return s.points.length > 1 && s.points.every(function (p) { return p.every(isFinite); }); }) && d.note.length > 30, ch.id + ' のグラフが不正です'); });
            P.formulas.forEach(function (f) { assert(f.sub(x, o).indexOf('NaN') < 0, f.title + ' の代入が不正です：' + f.sub(x, o)); });
        });

        runCase('E-170', '想定外(V30 加減速の入力)', '壊れた値や、減らす向き・余力の無い条件を入れても、数値が壊れず理由が出ること', function () {
            const Z = getApp().win.ZRM;
            const P = Z.theory.PAGES.find(function (p) { return p.id === 'accel'; });
            [null, 'x', [], { n1: NaN, n2: '1', ta: 0, JL: -5, i: Infinity }, { n1: 1500, n2: 10 }, { TL: 400, over: 100 }, { ta: -1, td: 0, P: 1e9 }].forEach(function (raw) {
                const x = Z.theory.clean(P, raw);
                const o = P.calc(x);
                P.outputs.forEach(function (f) { if (f.key !== 'tMin') assert(isFinite(o[f.key]), f.key + ' が有限ではありません：' + JSON.stringify(raw)); });
                assert(o.tMin >= 0 && Array.isArray(o.warn), '最短時間が不正です');
                P.charts.forEach(function (ch) { ch.draw(x, o); });
                P.formulas.forEach(function (f) { assert(typeof f.sub(x, o) === 'string' && f.sub(x, o).indexOf('NaN') < 0, f.title + ' の代入が不正です'); });
            });
            assert(P.calc(Z.theory.clean(P, { n1: 1500, n2: 10 })).warn.length > 0, '加速しない条件の知らせがありません');
            assert(P.calc(Z.theory.clean(P, { TL: 400, over: 100 })).canAccel === false, '余力が無いのに加速できています');
        });

        runCase('N-263', '正常系(V30 光ケーブルと通信箱)', '運転室ごとに通信箱があり、光ケーブルが電気室の地下から途切れず箱までつながり、置き場所の値と合うこと', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const L = layoutOf(c.Z, l);
                    const root = c.root(l);
                    root.updateMatrixWorld(true);
                    const nets = groupsOf(root, l + '_room_net').map(function (g) { return g.getWorldPosition(new c.T.Vector3()); });
                    const fiber = groupsOf(root, l + '_fiber')[0];
                    assert(nets.length === { zrm: 1, pltcm: 3, cgl: 3, steel: 2, hsm: 2 }[l], l + ': 通信箱の数が違います：' + nets.length);
                    assert(fiber && fiber.userData.routes.length === nets.length, l + ': 光ケーブルの数が違います');
                    assert(nets.some(function (p) { return p.distanceTo(new c.T.Vector3(L.ROOM_NET[0], L.ROOM_NET[1], L.ROOM_NET[2])) < 0.06; }), l + ': 通信箱の位置が、置き場所の値と違います');
                    fiber.userData.routes.forEach(function (r) {
                        const a = r.points[0];
                        const z = r.points[r.points.length - 1];
                        const b = L.ELEC_BUILDINGS.find(function (q) { return q.id === r.building; });
                        assert(b && Math.abs(a[0] - b.cx) < 15 && a[2] < L.BUILDING.zMin && a[1] < 0, l + ': 電気室の地下から出ていません');
                        assert(nets.some(function (p) { return Math.hypot(p.x - z[0], p.y - z[1], p.z - z[2]) < 0.7; }), l + ': 通信箱へ届いていません');
                    });
                });
            });
        });

        runCase('N-264', '正常系(V30 現場の盤)', '機側操作盤とリモートI/O盤が、床の上で、ほかの設備と重ならない場所に立っていること', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const F = layoutOf(c.Z, l).FIELD_PANELS;
                    const root = c.root(l);
                    root.updateMatrixWorld(true);
                    const boxes = [];
                    [[l + '_local_panel', F.op], [l + '_rio', F.rio]].forEach(function (k) {
                        const g = groupsOf(root, k[0]);
                        assert(g.length === (k[1].length ? 1 : 0), k[0] + ' の数が違います');
                        const q = new c.T.Vector3();
                        k[1].forEach(function (at) {
                            const b = new c.T.Box3();
                            g[0].traverse(function (m) {
                                if (!m.isMesh) return;
                                const p = m.geometry.attributes.position;
                                for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (Math.abs(q.x - at[0]) < 0.64 && Math.abs(q.z - at[1]) < 1.2) b.expandByPoint(q); }
                            });
                            assert(Math.abs(b.min.y) < 0.02 && b.max.y < 1.8, k[0] + ' が床に立っていません'); boxes.push([k[0], b]); });
                    });
                    const v = new c.T.Vector3();
                    root.traverseVisible(function (m) {
                        if (!m.isMesh || !m.geometry.attributes.position || [l + '_local_panel', l + '_rio'].indexOf(m.userData.equipmentId) >= 0) return;
                        const p = m.geometry.attributes.position;
                        for (let i = 0; i < p.count; i += 3) {
                            v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
                            if (v.y < 0.05 || v.y > 1.7) continue;
                            boxes.forEach(function (b) { assert(!b[1].containsPoint(v), b[0] + ' が ' + m.userData.equipmentId + ' と重なっています：' + v.toArray().map(function (n) { return n.toFixed(2); })); });
                        }
                    });
                });
            });
        });

        runCase('N-265', '正常系(V30 システム構成図)', 'LEVEL 3〜0 が順に並び、示す機器がすべて実在し、押すとその機器が選ばれること', function () {
            withContext(function (c) {
                const S = c.Z.SYSTEM_MAP;
                assert(S.LEVELS.map(function (v) { return v.no; }).join() === '3,2,1,0', '段の順が違います');
                LINES.forEach(function (l) {
                    const map = mapOf(c.Z, l);
                    S.LEVELS.forEach(function (v) {
                        let n = 0;
                        v.items.forEach(function (it) { S.idsOf(it, l).forEach(function (id) { n += 1; assert(map[id], l + ' に ' + id + ' がありません'); }); });
                        assert(n > 0, l + ' の LEVEL ' + v.no + ' に機器がありません');
                    });
                });
                ['plc', 'hmi', 'rio', 'pio'].forEach(function (k) { assert(S.LEVELS[2].items.some(function (i) { return i.key === k; }), 'LEVEL 1 に ' + k + ' がありません'); });
                ['drive', 'valve', 'gap'].forEach(function (k) { assert(S.LEVELS[3].items.some(function (i) { return i.key === k; }), 'LEVEL 0 に ' + k + ' がありません'); });
                assert(c.L.system.open() && c.L.system.getLine() === 'zrm', '開けません');
                const d = c.doc.getElementById('system-dialog');
                assert(d.querySelectorAll('.sys-level').length === 4, '4段が出ていません');
                Array.from(d.querySelectorAll('.sys-item')).forEach(function (it) { const t = Array.from(it.querySelectorAll('.chip')).map(function (b) { return b.textContent; }); assert(new Set(t).size === t.length, '同じ名前のボタンが並んでいます：' + t); });
                d.querySelector('[data-eq="servo_valve_stand"]').click();
                assert(!d.open && c.im.getSelectedId() === 'servo_valve_stand', '押した機器へ移りません：' + c.im.getSelectedId());
                assert(c.L.system.setLine('constructor') === false && c.L.system.setLine(null) === false, '無いラインを受け付けました');
            });
        });

        runCase('N-266', '正常系(V30 電気学習コース)', '5ラインに電気学習コースがあり、機器・視点・理論式・制御がすべて実在し、最初から最後まで進めること', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    const map = mapOf(c.Z, l);
                    const list = c.Z.ELEC_LESSONS[l];
                    const all = list.map(function (s) { return s.title; }).join('');
                    ['運転室', '電気室', 'ケーブル室', 'モーター', 'バルブスタンド', 'センサー', '操作盤', '光ケーブル', '純水'].forEach(function (w) { assert(all.indexOf(w) >= 0, l + ' に「' + w + '」がありません'); });
                    list.forEach(function (s) {
                        assert(s.eq.length >= 1 && s.care.length >= 1 && s.text.length > 60, l + ' ' + s.title + ' の内容が足りません');
                        s.eq.forEach(function (id) { assert(map[id], l + ' に ' + id + ' がありません'); });
                        assert(s.view && s.view.pos.concat(s.view.target).every(isFinite), l + ' ' + s.title + ' の視点が不正です');
                        if (s.theory) assert(c.Z.theory.PAGES.some(function (p) { return p.id === s.theory; }), '理論式がありません：' + s.theory);
                        s.control.forEach(function (k) { assert(c.Z.control.PAGES.some(function (p) { return p.id === k; }), '制御がありません：' + k); });
                    });
                    c.app.switchLine(l);
                    assert(c.L.tour.startElec(l), l + ': 始まりません');
                    const count = c.doc.querySelector('#tour-card .tour-count').textContent;
                    assert(count.indexOf('電気学習') === 0 && count.indexOf('/ ' + list.length) > 0, '札の表示が違います：' + count);
                    for (let i = 1; i < list.length; i++) assert(c.L.tour.next(), l + ': ' + i + ' 番目へ進めません');
                    const place = c.L.tour.getPlace();
                    assert(place.kind === 'elec' && place.index === list.length - 1 && /^電気学習 /.test(c.L.tour.describe(place)), '場所の記録が違います');
                    c.L.tour.stop();
                    assert(c.L.tour.resume(place, true) && c.L.tour.getPlace().index === place.index, l + ': 続きから始められません');
                    c.L.tour.stop();
                });
                [{ kind: 'elec', line: 'x', index: 0 }, { kind: 'elec', line: 'zrm', index: 99 }, { kind: 'elec', line: '__proto__', index: 0 }].forEach(function (p) { assert(c.L.tour.describe(p) === null, '壊れた場所を受け付けました：' + JSON.stringify(p)); });
            });
        });

        runCase('N-267', '正常系(V30 停止の記録)', '画面が止まった記録が新しい順に30件まで残り、壊れた保存でも開け、離れていた時間を数えること', function () {
            const a = getApp();
            const Z = a.win.ZRM;
            const S = Z.stopLog;
            const ls = a.win.localStorage;
            const old = ls.getItem(S.KEY);
            try {
                ['', 'x', '{', '[1,null,{"at":"x"}]', '{"a":1}'].forEach(function (t) { ls.setItem(S.KEY, t); assert(Array.isArray(S.load()) && S.load().length === 0, '壊れた保存を受け付けました：' + t); });
                S.clear();
                const kind = Object.keys(S.KINDS)[0];
                for (let i = 0; i < 40; i++) S.add({ kind: kind, line: 'pltcm', step: i % 10, away: i, sec: 1 });
                const list = S.load();
                assert(list.length === 30, '件数が違います：' + list.length);
                assert(list.every(function (e) { const t = S.textOf(e); return JSON.stringify(t).indexOf('undefined') < 0; }), '表示文が不正です');
                a.win.document.getElementById('btn-stop-log').click();
                const d = a.win.document.getElementById('stoplog-dialog');
                assert(d.open && d.textContent.length > 200, '画面が開きません');
                d.close();
                let now = 1000;
                const w = S.createAwayWatch(function () { return now; });
                let back = -1;
                w.onBack(function (s) { back = s; });
                w.change(true);
                now += 61000;
                w.change(false);
                assert(near(back, 61, 0.1) && w.isAway() && near(w.seconds(), 61, 0.1), '離れていた時間が違います：' + back);
            } finally { if (old === null) ls.removeItem(S.KEY); else ls.setItem(S.KEY, old); }
        });
    };
})(window);
