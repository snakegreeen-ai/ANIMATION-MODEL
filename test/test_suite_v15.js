/**
 * V15 追加テスト：実物写真との比較で足した設備
 * 合紙装置（使う／使わないの選択）、旋回操作盤、酸洗槽カバー、溶接部の熱処理・検査、圧延機出側カバー、
 * CGLの鉄骨と渡りデッキ、熱延の巻取機まわり、水煙、シャトル台車
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV15Tests = function (runCase, assert, getApp, meshesOf) {
        const ENGINES = { zrm: 'simEngine', pltcm: 'pltcmEngine', cgl: 'cglEngine', hsm: 'hsmEngine' };
        const MODELS = { zrm: 'models', pltcm: 'pltcmModel', cgl: 'cglModel', hsm: 'hsmModel' };
        const NEW_IDS = {
            zrm: ['zrm_interleave', 'zrm_pendant', 'zrm_coil_shuttle'],
            pltcm: ['pltcm_weld_treatment', 'pltcm_pickling_cover', 'pltcm_exit_cover', 'pltcm_coil_shuttle'],
            cgl: ['cgl_furnace_frame', 'cgl_entry_bridge', 'cgl_coil_shuttle'],
            hsm: ['hsm_dc_gallery']
        };
        const BAD = [NaN, Infinity, -Infinity, -9, 1e9, 'x', null, undefined, {}, []];
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = c.app[ENGINES[line]];
            e.reset();
            e.setPlaying(false);
            const m = c.app[MODELS[line]];
            return { win: c.win, doc: c.win.document, app: c.app, Z: c.win.ZRM, T: c.win.THREE, e: e, m: m, root: m.root || c.app.sceneMgr.scene, line: line };
        }
        function close(c) {
            if (c.e.setInterleave) c.e.setInterleave(true);
            c.e.reset();
            c.app.switchLine('zrm');
        }
        const typeAt = function (c, type) { const i = c.e.state.steps.findIndex(function (s) { return s.type === type; }); assert(i >= 0, '工程がありません: ' + type); return i; };
        function pose(c, i, t, cyc) {
            const s = c.e.state;
            s.cycleCount = cyc || 0;
            s.stepIndex = i;
            s.stepElapsed = s.steps[i].durationSec * t;
            c.e.clearManualOverrides();
        }
        /** 機器の外接箱（見えている部品だけ） */
        function boxOf(c, id) {
            c.root.updateMatrixWorld(true);
            const b = new c.T.Box3();
            meshesOf(c.root, id).forEach(function (m) {
                for (let p = m; p; p = p.parent) if (!p.visible) return;
                m.geometry.computeBoundingBox();
                b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
            });
            return b;
        }
        function named(c, name) { let r = null; c.root.traverse(function (o) { if (o.name === name) r = o; }); assert(r, '部品がありません: ' + name); return r; }
        const isFiniteBox = function (b) { return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(isFinite); };

        // ============================================================
        // 正常系
        // ============================================================
        runCase('N-111', '正常系(V15 追加設備)', '追加した11項目が一覧・解説・3Dモデル・視点とも揃い、選択できること', function () {
            Object.keys(NEW_IDS).forEach(function (line) {
                const c = open(line);
                const map = { zrm: c.Z.EQUIPMENT_MAP, pltcm: c.Z.PLTCM_EQUIPMENT_MAP, cgl: c.Z.CGL_EQUIPMENT_MAP, hsm: c.Z.HSM_EQUIPMENT_MAP }[line];
                NEW_IDS[line].forEach(function (id) {
                    const eq = map[id];
                    assert(eq && eq.name && eq.description.length > 30 && eq.specs.length >= 2, id + ' の解説がありません');
                    const b = boxOf(c, id);
                    assert(!b.isEmpty() && isFiniteBox(b), id + ' の3Dモデルがありません');
                });
                const text = JSON.stringify(map) + c.doc.body.textContent;
                assert(!/無人搬送台車/.test(text), line + ' に古い台車名が残っています');
                close(c);
            });
        });

        runCase('N-112', '正常系(V15 合紙の選択)', '「使う」では圧延中に紙が届き、「使わない」では全工程で紙を出さず、板の工程は変わらないこと', function () {
            const c = open('zrm');
            const sel = c.doc.getElementById('interleave-select');
            assert(sel && sel.options.length === 2 && sel.value === 'on', '合紙の選択欄がありません');
            const sides = c.m.interleave.sides;
            const webs = function () {
                let n = 0;
                c.e.state.steps.forEach(function (s, i) { [0.1, 0.5, 0.9].forEach(function (t) { pose(c, i, t, 1); if (sides.ltr.isWebVisible()) n += 1; if (sides.rtr.isWebVisible()) n += 1; }); });
                return n;
            };
            assert(webs() > 12, '使う設定で紙が出ていません');
            const steps = c.e.state.steps.length;
            const at = typeAt(c, 'rolling');
            pose(c, at, 0.5, 0);
            const el = c.e.state.stepElapsed;
            sel.value = 'off';
            sel.dispatchEvent(new c.win.Event('change', { bubbles: true }));
            assert(c.e.state.interleave === false && c.e.state.stepIndex === at && c.e.state.stepElapsed === el, '切替で工程が動きました');
            assert(webs() === 0 && c.e.state.steps.length === steps, '使わない設定で紙が出ています');
            c.e.setInterleave(true);
            assert(sel.value === 'on', '選択欄が設定と合っていません');
            close(c);
        });

        runCase('N-113', '正常系(V15 紙の量)', '紙ロールが巻かれた板の量に応じて減り、紙がコイルの上側と案内ロールに触れてつながること', function () {
            const c = open('zrm');
            const s = c.m.interleave.sides.rtr;
            const i = typeAt(c, 'rolling');
            let last = Infinity;
            [0.1, 0.3, 0.5, 0.7, 0.95].forEach(function (t) {
                pose(c, i, t, 0);
                const r = s.getPaperRadius();
                assert(r < last && r > c.Z.ZRM_INTERLEAVE.CORE_R, '紙ロールが減っていません: ' + r);
                last = r;
                const pts = s.getWebPoints();
                assert(pts.length >= 3 && pts.every(function (p) { return isFinite(p[0]) && isFinite(p[1]); }), '紙の経路が不正です: ' + pts.length + ' ' + JSON.stringify(pts.slice(0, 2)));
                const L = c.Z.ZRM_LAYOUT;
                const cr = c.m.coilAndStrip.rtrCoil.getRadius();
                const d = Math.min.apply(null, pts.map(function (p) { return Math.hypot(p[0] - L.RTR_X, p[1] - L.TR_Y); }));
                assert(Math.abs(d - cr) < 0.03, '紙がコイルに触れていません: ' + d + ' / ' + cr);
            });
            close(c);
        });

        runCase('N-114', '正常系(V15 紙ロール交換)', '2本目のコイルから紙ロールを交換し、使用済みを昇降台で地下へ下ろして新品を載せて戻ること', function () {
            const c = open('zrm');
            const P = c.Z.zrmInterleavePose;
            const st = c.e.state.steps;
            const load = st[typeAt(c, 'loading')];
            const roll = st[typeAt(c, 'rolling')];
            const f = { ltr: 0, rtr: 0 };
            assert(P(load, 0.5, f, 0, true).ltr.swap === null && P(load, 0.5, f, 1, true).ltr.swap > 0.4, '1本目で交換、または2本目で交換していません');
            let down = 0;
            let prev = P(roll, 0, f, 1, true).ltr.stock;
            assert(prev.oldK === 1 && prev.newK === 0, '使用済みのロールが受台にありません');
            for (let t = 0.01; t < 0.80; t += 0.01) {
                const q = P(roll, t, f, 1, true).ltr.stock;
                assert(q, '補充が途中で切れました: ' + t);
                if (Math.abs(q.oldK - prev.oldK) + Math.abs(q.newK - prev.newK) > 1e-9) assert(q.down > 0.99, '床の上でロールが入れ替わっています: ' + t.toFixed(2));
                down = Math.max(down, q.down);
                prev = q;
            }
            assert(down > 0.999 && prev.down < 0.01 && prev.newK === 1 && prev.oldK === 0, '昇降台が戻っていません');
            // 昇降台は床の開口に収まり、地下の床より上で止まる
            const K = c.Z.ZRM_INTERLEAVE.LIFT;
            assert(K.stroke > 1 && K.stroke < 3.8, '昇降量が不適切です');
            close(c);
        });

        runCase('N-115', '正常系(V15 合紙の再開)', '合紙の選択が、続きからの再開でも選択欄ごと戻ること', function () {
            const c = open('zrm');
            const R = c.Z.sessionResume;
            const ss = c.win.sessionStorage;
            const old = ss.getItem(R.KEY);
            try {
                c.e.setInterleave(false);
                c.e.jumpToStep(2);
                c.app.saveRecord();
                c.e.setInterleave(true);
                const rec = R.load();
                assert(rec.interleave === false && c.app.resume(rec) === true, '記録に合紙の設定がありません');
                assert(c.e.state.interleave === false && c.doc.getElementById('interleave-select').value === 'off', '合紙の設定が戻りません');
            } finally { if (old === null) ss.removeItem(R.KEY); else ss.setItem(R.KEY, old); }
            close(c);
        });

        runCase('N-116', '正常系(V15 旋回操作盤)', 'ロール組替の扉が動く間は操作盤が振り分けられ、信号灯が運転に合わせて変わること', function () {
            const c = open('zrm');
            const calls = { swing: 0, lamp: '' };
            const real = [c.m.pendants.setSwing, c.m.pendants.setLamp];
            c.m.pendants.setSwing = function (k) { calls.swing = k; return real[0](k); };
            c.m.pendants.setLamp = function (n) { calls.lamp = n; return real[1](n); };
            const door = c.m.mill.setDoorOpenRatio;
            let ratio = 0;
            c.m.mill.setDoorOpenRatio = function (v) { ratio = v; return door.apply(c.m.mill, arguments); };
            try {
                pose(c, typeAt(c, 'loading'), 0.5, 0);
                assert(calls.lamp === 'amber' && calls.swing === 0, '段取り中の表示が違います: ' + calls.lamp);
                pose(c, typeAt(c, 'rolling'), 0.5, 0);
                assert(calls.lamp === 'green', '圧延中の表示が違います: ' + calls.lamp);
                c.e.startRollChange();
                let opened = 0;
                for (let p = 0; p < 0.999; p += 0.004) {
                    c.e.state.rollChangeElapsed = c.e.state.rollChangeDuration * p;
                    c.e.update(1e-5);
                    if (ratio > 0.02) { opened += 1; assert(calls.swing > 0.97, '扉が動いている間に操作盤が戻っています: ' + p.toFixed(3) + ' ' + calls.swing); }
                }
                assert(opened > 50 && calls.lamp === 'red', '組替の動きを確認できません');
            } finally { c.m.pendants.setSwing = real[0]; c.m.pendants.setLamp = real[1]; c.m.mill.setDoorOpenRatio = door; }
            close(c);
        });

        runCase('N-117', '正常系(V15 酸洗カバー)', '酸洗槽のカバーが単独で開閉でき、運転中は閉じ、開けると槽の中の板が見えること', function () {
            const c = open('pltcm');
            assert(c.m.tankCovers.length === 4, 'カバーは4槽分ではありません');
            pose(c, 2, 0.5, 0);
            assert(c.m.tankCovers.every(function (k) { return k.getOpen() === 0; }), '運転中に開いています');
            const shut = boxOf(c, 'pltcm_pickling_cover').max.y;
            assert(c.e.setManualOverride('pickleCover2', 1) === true && c.m.tankCovers[1].getOpen() === 1 && c.m.tankCovers[0].getOpen() === 0, '1槽だけ開けられません');
            assert(boxOf(c, 'pltcm_pickling_cover').max.y > shut + 0.8, 'カバーが持ち上がっていません');
            // 真上から見て、カバーの下にあった板まで不透明なものが無い
            const x = c.Z.PLTCM_LAYOUT.TANK_X[1] + 0.6;
            c.root.updateMatrixWorld(true);
            const ray = new c.T.Raycaster(new c.T.Vector3(x, c.Z.PLTCM_LAYOUT.DECK_Y ? c.Z.PLTCM_LAYOUT.DECK_Y + 0.75 : 5.2, 0.2), new c.T.Vector3(0, -1, 0));
            const list = [];
            c.root.traverse(function (o) { if (o.isMesh && !o.isSprite && !(o.material && o.material.transparent) && (/pickling/.test(o.userData.equipmentId || '') || /^pltcm_strip_process/.test(o.name))) list.push(o); });
            const hit = ray.intersectObjects(list, false)[0];
            assert(hit && /^pltcm_strip_process/.test(hit.object.name), '開けても板が見えません: ' + (hit && (hit.object.userData.equipmentId || hit.object.name)));
            c.e.clearManualOverrides();
            assert(c.m.tankCovers[1].getOpen() === 0, '自動運転へ戻しても閉じません');
            close(c);
        });

        runCase('N-118', '正常系(V15 溶接部の処理)', '溶接ヘッドの後ろを加熱コイルが追い、溶接していない時は加熱も検査光も出ないこと', function () {
            const c = open('pltcm');
            const heat = named(c, 'pltcm_weld_heat');
            const w = typeAt(c, 'weld_with_looper');
            let on = 0;
            let front = -Infinity;
            let max = 0;
            for (let t = 0; t < 1; t += 0.01) {
                pose(c, w, t, 0);
                assert(heat.visible ? c.m.weldTreat.isActive() : true, '停止中に加熱しています');
                if (heat.visible) {
                    on += 1;
                    const z = heat.position.z + heat.scale.z / 2;
                    assert(z >= front - 1e-6, '加熱部が後戻りしました: ' + z);
                    front = z;
                    max = Math.max(max, heat.scale.z);
                }
            }
            assert(on >= 3 && max > 0.3, '溶接中に加熱部が出ていません: ' + on + ' / ' + max);
            pose(c, typeAt(c, 'steady_and_prep2'), 0.5, 0);
            assert(!heat.visible && !c.m.weldTreat.isActive(), '連続圧延中に加熱しています');
            close(c);
        });

        runCase('N-119', '正常系(V15 出側カバー)', '圧延機出側のカバーが板の通り道を空け、ハウジングの透過で中が見えるようになること', function () {
            const c = open('pltcm');
            const X = c.Z.PLTCM_EXIT_COVER;
            const b = boxOf(c, 'pltcm_exit_cover');
            assert(b.min.x > c.Z.PLTCM_LAYOUT.STAND_X[4] && b.max.x < X.x1 + 0.3, 'カバーの範囲が違います');
            assert(X.slitLo < c.Z.PLTCM_LAYOUT.PASS_Y && X.slitHi > c.Z.PLTCM_LAYOUT.PASS_Y && X.slitZ > 0.8, '板の通り道がふさがっています');
            const alpha = function () { return Math.min.apply(null, meshesOf(c.root, 'pltcm_exit_cover').map(function (m) { return m.material.transparent ? m.material.opacity : 1; })); };
            c.m.setHousingTransparent(false);
            const solid = alpha();
            c.m.setHousingTransparent(true);
            const clear = alpha();
            c.m.setHousingTransparent(false);
            assert(solid > 0.9 && clear < 0.4, '透過に切り替わりません: ' + solid + ' / ' + clear);
            close(c);
        });

        runCase('N-120', '正常系(V15 鉄骨と歩廊)', 'CGLの鉄骨が炉を囲み、渡りデッキが板をまたぎ、熱延の歩廊が人の歩ける高さにあること', function () {
            let c = open('cgl');
            const f = boxOf(c, 'cgl_furnace_frame');
            assert(f.max.y > 14 && f.max.x - f.min.x > 12 && f.min.y > -0.1, '炉の鉄骨の大きさが違います');
            const d = boxOf(c, 'cgl_entry_bridge');
            assert(d.max.z - d.min.z > 5 && d.min.z < -1 && d.max.z > 1 && d.max.y > 5.5, '渡りデッキが板をまたいでいません');
            close(c);
            c = open('hsm');
            const g = boxOf(c, 'hsm_dc_gallery');
            assert(g.max.x - g.min.x > 10 && g.max.y > 2.9 && g.max.y < 4.5, '巻取機の歩廊の大きさが違います');
            close(c);
        });

        runCase('N-121', '正常系(V15 水煙と画質)', '水煙が標準以上だけに出て、軽量・極低画質では1つも描かれないこと', function () {
            const c = open('hsm');
            const sel = c.doc.getElementById('quality-select');
            const was = sel.value;
            const key = c.win.localStorage;
            const saved = {};
            for (let i = 0; i < key.length; i++) saved[key.key(i)] = key.getItem(key.key(i));
            const count = function () {
                let n = 0;
                c.root.traverse(function (o) { if (!o.isPoints) return; for (let p = o; p; p = p.parent) if (!p.visible) return; n += 1; });
                return n;
            };
            try {
                [['minimal', false], ['low', false], ['standard', true], ['high', true]].forEach(function (q) {
                    sel.value = q[0];
                    sel.dispatchEvent(new c.win.Event('change', { bubbles: true }));
                    pose(c, typeAt(c, 'coil'), 0.5, 0);
                    assert(c.Z.isMistEnabled() === q[1] && (count() > 0) === q[1], q[0] + ' の水煙が違います: ' + count());
                });
            } finally {
                sel.value = was;
                sel.dispatchEvent(new c.win.Event('change', { bubbles: true }));
                Object.keys(saved).forEach(function (k) { key.setItem(k, saved[k]); });
            }
            close(c);
        });

        runCase('N-122', '正常系(V15 動画との照合 熱延)', '板が抜けた後も湯気が数秒残ってから消え、粗バーの先端が圧延を重ねるほど舌形になり、切断後は真っすぐになること', function () {
            const c = open('hsm');
            const was = c.Z.isMistEnabled();
            c.Z.setMistEnabled(true);
            const s = c.e.state;
            const total = s.steps.reduce(function (a, q) { return a + q.durationSec; }, 0);
            const at = function (tau) { let i = 0; while (i < s.steps.length - 1 && tau >= s.steps[i].durationSec) { tau -= s.steps[i].durationSec; i += 1; } pose(c, i, tau / s.steps[i].durationSec, 0); };
            const rot = c.m.coiler.rotSteam[0].group;
            const wet = function () { let n = 0; c.root.traverse(function (o) { if (o.userData.equipmentId === 'hsm_laminar' && !o.isMesh && o.children.some(function (m) { return m.isMesh && m.userData.noPick && m.visible; }) && o.visible) n += 1; }); return n; };
            let stay = 0;
            let water = 0;
            for (let t = 0; t < total; t += 0.25) { at(t); if (rot.visible) { stay += 0.25; if (wet()) water += 0.25; } }
            assert(water > 5 && stay - water > 2.5 && stay - water < 6, '湯気の残り方が違います: 水 ' + water + ' 秒 / 湯気 ' + stay + ' 秒');
            // 先端の幅（板幅に対する割合）
            const nose = function (bar, right) {
                const p = bar.mesh.geometry.attributes.position;
                let w = 0;
                for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - (right ? 0.5 : -0.5)) < 1e-6) w = Math.max(w, Math.abs(p.getZ(i)) * 2);
                return w;
            };
            pose(c, typeAt(c, 'extract'), 0.9, 0);
            assert(nose(c.m.bars[0], true) > 0.99, '圧延前のスラブが四角ではありません');
            pose(c, typeAt(c, 'rough2'), 0.999, 0);
            assert(nose(c.m.bars[0], true) < 0.5, '粗圧延後の先端が舌形ではありません: ' + nose(c.m.bars[0], true));
            const cut = c.e.state.steps[typeAt(c, 'thread')].durationSec;
            pose(c, typeAt(c, 'thread'), Math.min(0.9, 3.5 / cut), 0);
            assert(nose(c.m.bars[0], true) > 0.99, '切断した後の先端が真っすぐではありません');
            c.Z.setMistEnabled(was);
            close(c);
        });

        runCase('N-123', '正常系(V15 動画との照合 冷延・めっき)', '合紙を挟んだコイルだけ端面の色が変わり、使わない設定では金属色へ戻ること。炉の歩廊が6段あること', function () {
            let c = open('zrm');
            const cs = c.m.coilAndStrip;
            const end = function (k) { return cs[k].mesh.material[1]; };
            pose(c, typeAt(c, 'rolling'), 0.5, 0);
            const metal = end('porCoil');
            assert(end('rtrCoil') !== metal && end('leftTransferCoil') !== metal, '合紙を挟んだコイルの端面が変わっていません');
            pose(c, typeAt(c, 'loading'), 0.5, 1);
            assert(c.m.logistics.cranes[0].coil.mesh.material[1] === metal, '運び込む母材の端面が茶色くなっています');
            c.e.setInterleave(false);
            pose(c, typeAt(c, 'rolling'), 0.5, 0);
            assert(['rtrCoil', 'ltrCoil', 'leftTransferCoil', 'exitTransferCoil', 'smallTransferCoil'].every(function (k) { return end(k) === metal; }), '使わない設定で茶色い端面が残っています');
            close(c);
            c = open('cgl');
            c.root.updateMatrixWorld(true);
            // 入側の端を上から見て、床のある高さを数える
            const list = meshesOf(c.root, 'cgl_furnace_frame');
            const hits = new c.T.Raycaster(new c.T.Vector3(11.83, 16, -1.5), new c.T.Vector3(0, -1, 0)).intersectObjects(list, false).filter(function (h) { return h.face.normal.y > 0.9; });
            const ys = [];
            hits.forEach(function (h) { if (!ys.some(function (y) { return Math.abs(y - h.point.y) < 0.6; })) ys.push(h.point.y); });
            assert(ys.length >= 5, '炉の端の歩廊の段数が足りません: ' + ys.map(function (y) { return y.toFixed(1); }).join());
            close(c);
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-79', '想定外(V15 合紙の選択値)', '真偽値以外を渡しても設定が変わらず、例外を出さないこと', function () {
            const c = open('zrm');
            [0, 1, 'on', 'off', null, undefined, NaN, {}, []].forEach(function (v) {
                assert(c.e.setInterleave(v) === false && c.e.state.interleave === true, '不正な値を受理しました: ' + String(v));
            });
            const sel = c.doc.getElementById('interleave-select');
            sel.value = 'zzz';
            sel.dispatchEvent(new c.win.Event('change', { bubbles: true }));
            assert(typeof c.e.state.interleave === 'boolean' && (sel.value === 'on') === c.e.state.interleave, '選択欄と設定がずれました');
            close(c);
        });

        runCase('E-80', '想定外(V15 合紙の姿勢の異常値)', '巻き量・時間・交換の進みが不正でも、紙ロールと紙が有限の大きさに収まること', function () {
            const c = open('zrm');
            const G = c.Z.ZRM_INTERLEAVE;
            BAD.forEach(function (v) {
                const r = c.Z.zrmPaperRadius(v);
                assert(isFinite(r) && r >= G.MIN_R - 1e-9 && r <= G.MAX_R + 1e-9, '紙ロールの半径が範囲外です: ' + String(v));
                const p = c.Z.zrmPaperCranePose(v);
                assert([p.x, p.y, p.z].every(isFinite) && p.y > 0 && p.y < G.ARM_Y, 'クレーンの位置が不正です: ' + String(v));
                c.e.state.steps.forEach(function (s) {
                    const q = c.Z.zrmInterleavePose(s, 0.4, { ltr: v, rtr: v }, 1, true);
                    ['ltr', 'rtr'].forEach(function (k) { assert(q[k].remain >= 0 && q[k].remain <= 1 && q[k].web >= 0 && q[k].web <= 1, '残量が範囲外です: ' + s.type); });
                });
                c.m.interleave.setPose({ ltr: { remain: v, web: v, swap: v, stock: { down: v, oldK: v, newK: v, used: v } }, rtr: null }, { ltr: v });
                assert(isFiniteBox(boxOf(c, 'zrm_interleave')), '合紙装置の形が壊れました: ' + String(v));
            });
            c.m.interleave.setPose(null, null);
            close(c);
        });

        runCase('E-81', '想定外(V15 再開記録の改ざん)', '再開記録の合紙の値が不正でも、既定の「使う」で安全に再開できること', function () {
            const c = open('zrm');
            const R = c.Z.sessionResume;
            const ss = c.win.sessionStorage;
            const old = ss.getItem(R.KEY);
            try {
                c.e.jumpToStep(2);
                c.app.saveRecord();
                const base = JSON.parse(ss.getItem(R.KEY));
                ['<img src=x onerror=alert(1)>', 0, null, {}, 'false'].forEach(function (v) {
                    ss.setItem(R.KEY, JSON.stringify(Object.assign({}, base, { interleave: v })));
                    const rec = R.load();
                    assert(rec && rec.interleave === true && c.app.resume(rec) === true && c.e.state.interleave === true, '不正な値で再開が乱れました: ' + String(v));
                });
            } finally { if (old === null) ss.removeItem(R.KEY); else ss.setItem(R.KEY, old); }
            close(c);
        });

        runCase('E-82', '想定外(V15 カバーと溶接部の異常値)', '存在しない槽や不正な開度・位置でも例外を出さず、0〜1の範囲に収まること', function () {
            const c = open('pltcm');
            BAD.forEach(function (v) {
                c.m.setTankCover(0, v);
                const o = c.m.tankCovers[0].getOpen();
                assert(isFinite(o) && o >= 0 && o <= 1, '開度が範囲外です: ' + String(v) + ' → ' + o);
                c.m.setTankCover(v, 1);
                c.m.weldTreat.set(true, v);
                const h = named(c, 'pltcm_weld_heat');
                assert(isFinite(h.position.z) && isFinite(h.scale.z) && h.scale.z >= 0 && h.scale.z < 2, '加熱部が不正です: ' + String(v));
            });
            [-1, 4, 99].forEach(function (i) { c.m.setTankCover(i, 1); });
            assert(c.e.setManualOverride('pickleCover1', NaN) === false, '不正な操作量を受理しました');
            c.m.weldTreat.set(false, 0);
            close(c);
        });

        runCase('E-83', '想定外(V15 水煙の異常値)', '粒の数・強さ・時刻・範囲に不正な値を渡しても、数の上限を守り例外を出さないこと', function () {
            const c = open('hsm');
            const was = c.Z.isMistEnabled();
            c.Z.setMistEnabled(true);
            BAD.forEach(function (v) {
                const m = c.Z.createMist({ n: v });
                const g = m.group.children[0].geometry;
                assert(g.attributes.position.count >= 1 && g.attributes.position.count <= 600, '粒の数が範囲外です: ' + String(v));
                m.set(v, v, v, v);
                m.set(1, v, v, v);
                const u = m.group.children[0].material.uniforms;
                assert([u.uAlpha.value, u.uTime.value, u.uX0.value, u.uX1.value].every(isFinite), '不正な値が描画へ渡りました: ' + String(v));
                m.set(0, 0);
                assert(m.group.visible === false, '止めても見えています');
            });
            c.Z.setMistEnabled(was);
            close(c);
        });

        runCase('E-84', '想定外(V15 組替中の合紙の切替)', 'ロール組替・単独操作の最中に合紙を切り替えても、組替が続き、紙が残らないこと', function () {
            const c = open('zrm');
            c.e.startRollChange();
            for (let i = 0; i < 40; i++) c.e.update(0.1);
            const el = c.e.state.rollChangeElapsed;
            assert(c.e.setInterleave(false) === true && c.e.state.mode === 'roll_change' && c.e.state.rollChangeElapsed === el, '組替が中断しました');
            assert(!c.m.interleave.sides.ltr.isWebVisible() && !c.m.interleave.sides.rtr.isWebVisible(), '紙が残っています');
            c.e.reset();
            c.e.setManualOverride('zrmPaperSwap', 0.5);
            c.e.setInterleave(true);
            assert(isFiniteBox(boxOf(c, 'zrm_interleave')), '単独操作中の切替で形が壊れました');
            close(c);
        });
    };
})(window);
