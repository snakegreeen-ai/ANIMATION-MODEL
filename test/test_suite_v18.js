/**
 * V18 追加テスト：板の実速度と縮尺、溶接後のループ吸収と張力、レベラーの減速通過、防音カバーの表示切替、
 * 4段レールの組替台車とチョックのすき間
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV18Tests = function (runCase, assert, getApp, meshesOf) {
        const DEFS = {
            pltcm: { engine: 'pltcmEngine', model: 'pltcmModel', thread: 'por_peeler_thread', weld: 'weld_with_looper', speed: 'PLTCM_SPEED' },
            cgl: { engine: 'cglEngine', model: 'cglModel', thread: 'thread_first', weld: 'weld', speed: 'CGL_SPEED' }
        };
        const BAD = [NaN, Infinity, -Infinity, -9, 1e9, 'abc', null, undefined, {}, []];
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const d = DEFS[line];
            const e = c.app[d.engine];
            e.reset();
            e.setPlaying(false);
            e.setSpeedMultiplier(1);
            return { win: c.win, doc: c.win.document, app: c.app, Z: c.win.ZRM, T: c.win.THREE, d: d, e: e, m: c.app[d.model], line: line };
        }
        function close(c) { c.e.reset(); c.e.setSpeedMultiplier(1); c.app.interactionMgr.selectEquipment(null, false); c.app.switchLine('zrm'); }
        const durOf = function (c, type) { return c.e.state.steps.find(function (s) { return s.type === type; }).durationSec; };
        function pose(c, type, sec, cyc) {
            const s = c.e.state;
            s.cycleCount = cyc || 0;
            s.stepIndex = s.steps.findIndex(function (q) { return q.type === type; });
            assert(s.stepIndex >= 0, '工程がありません: ' + type);
            s.stepElapsed = Math.min(sec, s.steps[s.stepIndex].durationSec - 1e-4);
            c.e.clearManualOverrides();
            return s.telemetry;
        }
        const entry = function (c, t) { return c.line === 'cgl' ? t.entrySpeedMpm : t.sectionMpm[0]; };
        const boxOf = function (c, o) { o.updateWorldMatrix(true, true); return new c.T.Box3().setFromObject(o); };
        function finite(c, when) {
            c.m.root.updateMatrixWorld(true);
            c.m.root.traverse(function (o) { assert(o.matrixWorld.elements.every(isFinite), when + ' 不正な姿勢: ' + (o.userData.equipmentId || o.name || o.type)); });
        }
        /** 溶接点が画面の中で実際に動いた速さ（m/s）と、運転モニタの値の差を調べる */
        function trackWeld(c, type, cyc, from, to, mpmOf) {
            let n = 0;
            let prev = null;
            const sum = [0, 0];
            const DT = 0.1;
            for (let s = 0; s < durOf(c, type); s += DT) {
                const t = pose(c, type, s, cyc);
                const p = c.m.getWeldPoint();
                const inside = t.weldPos !== null && t.weldPos > from && t.weldPos < to;
                const v = mpmOf(t) / 60;
                if (inside && prev) {
                    const seen = Math.hypot(p.x - prev.x, p.y - prev.y) / DT;
                    const hi = Math.max(v, prev.v);
                    const lo = Math.min(v, prev.v);
                    // ロールに巻き付く所は、2点を結ぶ直線が板に沿った長さより短くなる
                    assert(seen <= hi * 1.03 + 0.05 && seen >= lo * 0.80 - 0.05, c.line + ' ' + type + ' ' + s.toFixed(1) + '秒: 見た目 ' + (seen * 60).toFixed(0) + ' / 表示 ' + (lo * 60).toFixed(0) + '〜' + (hi * 60).toFixed(0) + ' m/min');
                    n += 1;
                    sum[0] += seen;
                    sum[1] += (v + prev.v) / 2;
                }
                prev = inside ? { x: p.x, y: p.y, v: v } : null;
            }
            assert(n && sum[0] > sum[1] * 0.96, c.line + ' ' + type + ': 画面の中の進みが、表示の速さより遅すぎます ' + (sum[0] / sum[1]).toFixed(3));
            return n;
        }
        /** 時刻 sec の組替の姿勢にする */
        function change(c, sec) {
            c.e.reset();
            c.e.startRollChange();
            c.e.setPlaying(true);
            for (let i = 0; i < Math.round(sec / 0.05); i++) c.e.update(0.05);
            c.e.setPlaying(false);
        }

        // ============================================================
        // 正常系
        // ============================================================
        runCase('N-141', '正常系(V18 PLTCMの速度)', '入側600・酸洗300・トリマー450 m/min を超えず、溶接点が表示どおりの速さで画面の中を進むこと', function () {
            const c = open('pltcm');
            const max = [0, 0, 0, 0];
            const types = c.e.state.steps.slice(1).map(function (s) { return s.type; });
            [0, 1, 2].forEach(function (cyc) {
                types.slice(cyc ? 1 : 0).forEach(function (type) {
                    for (let s = 0; s < durOf(c, type); s += 0.25) pose(c, type, s, cyc).sectionMpm.forEach(function (v, i) { max[i] = Math.max(max[i], v); });
                });
            });
            assert(max[0] <= 600 && max[1] <= 300 && max[2] <= 450 && max[3] <= 300, '速度の上限を超えました: ' + max.join());
            assert(max[0] > 550 && max[1] > 290 && max[2] > 400, '定常の速度に届きません: ' + max.join());
            const n = trackWeld(c, 'leveler_change', 1, 4.05, 4.99, function (t) { return t.sectionMpm[1]; }) + trackWeld(c, 'trimmer_width', 1, 6.05, 6.95, function (t) { return t.sectionMpm[2]; });
            assert(n > 60, '溶接点を追えていません: ' + n);
            close(c);
        });

        runCase('N-142', '正常系(V18 CGLの速度)', 'めっきラインの板が150 m/minで一定に進み、溶接点が炉の中を表示どおりの速さで進むこと', function () {
            const c = open('cgl');
            ['weld', 'refill', 'traverse', 'exit_change', 'deliver'].forEach(function (type) {
                for (let s = 0; s < durOf(c, type); s += 0.5) {
                    const t = pose(c, type, s, 1);
                    assert(t.lineSpeedMpm === 150, type + ' めっきの速度が変わりました: ' + t.lineSpeedMpm);
                    assert(t.entrySpeedMpm <= 240 && t.exitSpeedMpm <= 240, type + ' 入側・出側が速すぎます: ' + t.entrySpeedMpm + ' / ' + t.exitSpeedMpm);
                }
            });
            const n = trackWeld(c, 'traverse', 1, 5.05, 44.9, function (t) { return t.lineSpeedMpm; });
            assert(n > 600, '炉の中の溶接点を追えていません: ' + n);
            close(c);
        });

        runCase('N-143', '正常系(V18 溶接後の発進)', 'PLTCM・CGLとも、溶接→ループ吸収→PORの張力→発進の順に進み、張るまで入側が動かないこと', function () {
            Object.keys(DEFS).forEach(function (line) {
                const c = open(line);
                [[c.d.thread, 0], [c.d.weld, 0], [c.d.weld, 1], [c.d.weld, 2]].forEach(function (q) {
                    const tag = line + ' ' + q[0] + ' ' + (q[1] + 1) + '周目: ';
                    const real = c.m.setWeldLoops;
                    let loop = 0;
                    const at = { full: -1, empty: -1, tight: -1, go: -1 };
                    let full = 0;
                    c.m.setWeldLoops = function (a, b) { loop = Math.max(a, b); return real.apply(null, arguments); };
                    try {
                        pose(c, 'steady' === c.d.steady ? 'steady' : c.e.state.steps[2].type, 5, 1);
                        full = c.e.state.telemetry.entryTensionKn;
                        for (let s = 0; s < durOf(c, q[0]); s += 0.05) {
                            const t = pose(c, q[0], s, q[1]);
                            if (loop > 0.9 && at.empty < 0) at.full = s;                       // ループが満ちている最後の時刻
                            if (at.full >= 0 && at.empty < 0 && loop < 0.1) at.empty = s;
                            if (at.empty >= 0 && at.tight < 0 && t.entryTensionKn > 10) at.tight = s;
                            if (at.full >= 0 && at.go < 0 && s > at.full && entry(c, t) > 0) {
                                at.go = s;
                                assert(loop < 0.01 && t.entryTensionKn > 10, tag + '張る前に発進しました ループ' + loop + ' 張力' + t.entryTensionKn);
                            }
                            if (at.full >= 0 && at.go < 0 && at.empty < 0) assert(t.entryTensionKn < 2, tag + 'ループが残っているのに張力が入りました');
                        }
                    } finally { c.m.setWeldLoops = real; }
                    assert(full > 10, tag + '運転中の張力が表示されません: ' + full);
                    assert(at.full > 0 && at.empty > at.full + 0.5 && at.tight > at.empty - 0.01 && at.go > at.tight, tag + '順序が違います: ' + JSON.stringify(at));
                });
                close(c);
            });
        });

        runCase('N-144', '正常系(V18 レベラー通過)', '溶接点がレベラーを通る間、酸洗は止まらずに減速し、ロールを開放して、通過後に閉じて再加速すること', function () {
            const c = open('pltcm');
            const at = c.m.weldStations.leveler;
            [0, 1, 2].forEach(function (cyc) {
                let min = 1e9;
                let openAt = -1;
                let closed = -1;
                let fast = -1;
                let time = 0;
                let passed = false;
                (cyc ? [] : ['steady_and_prep2']).concat(['looper_refill', 'leveler_change']).forEach(function (type) {
                    for (let s = 0; s < durOf(c, type); s += 0.05) {
                        time += 0.05;
                        const t = pose(c, type, s, cyc);
                        const u = t.weldPos;
                        if (u === null || u < 4 || u > 5) continue;
                        min = Math.min(min, t.sectionMpm[1]);
                        if (t.levelerMeshMm === -1 && !passed) openAt = time;
                        if (Math.abs(u - at) < 0.012) { passed = true; assert(t.levelerMeshMm === -1, cyc + '周目: 閉じたまま溶接点が通りました ' + t.levelerMeshMm); assert(t.sectionMpm[1] <= 160, cyc + '周目: 減速せずに通りました ' + t.sectionMpm[1]); }
                        if (passed && closed < 0 && t.levelerMeshMm > 1) closed = time;
                        if (closed > 0 && fast < 0 && t.sectionMpm[1] > 290) fast = time;
                    }
                });
                assert(min >= 140, cyc + '周目: 酸洗が止まりかけました ' + min + ' m/min');
                assert(passed && openAt > 0 && closed > openAt && fast > closed, cyc + '周目: 順序が違います ' + [openAt, closed, fast].join());
            });
            close(c);
        });

        runCase('N-145', '正常系(V18 防音カバー)', '圧延機出側の防音カバーを表示設定で隠して戻せ、一覧から選ぶと出ること', function () {
            const c = open('pltcm');
            const box = c.doc.getElementById('toggle-exit-cover');
            const im = c.app.interactionMgr;
            const seen = function () {
                return meshesOf(c.m.root, 'pltcm_exit_cover').filter(function (m) { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; }).length;
            };
            assert(box && box.checked && !box.closest('[data-for-line]').hidden && seen() > 0, '始めから出ていません');
            box.click();
            assert(seen() === 0 && c.m.getExitCoverVisible() === false, '隠れません');
            c.e.setPlaying(true);
            for (let i = 0; i < 20; i++) c.e.update(0.1);
            c.e.setPlaying(false);
            assert(seen() === 0, '運転を続けると戻ってしまいます');
            im.setHousingTransparent(true);
            im.setHousingTransparent(false);
            assert(seen() === 0, '透過の切替で戻ってしまいます');
            im.selectEquipment('pltcm_exit_cover', false);
            assert(seen() > 0 && box.checked, '一覧から選んでも出ません');
            box.click();
            assert(im.getSelectedId() === null && seen() === 0, '隠した機器が選ばれたままです');
            box.click();
            assert(seen() > 0, '戻りません');
            c.app.switchLine('cgl');
            assert(box.closest('[data-for-line]').hidden, '他のラインでも切替が出ています');
            c.app.switchLine('pltcm');
            close(c);
        });

        runCase('N-146', '正常系(V18 組替台車)', '4段のレールにロールが1段ずつ載り、プッシュプラーがフックを掛けて引き戻し、低い位置で横へずれること', function () {
            const c = open('pltcm');
            const L = c.m.layout;
            const u = c.m.rollChangerUnits[0];
            assert(u.levels.length === 4 && u.levels.every(function (y, i) { return !i || u.levels[i - 1] - y > 0.35; }), '4段のレールになっていません: ' + u.levels.join());
            // 引き戻しの間、プッシュプラーと旧ロールは同じ量だけ動く
            const RC2 = 16;
            const RC3 = 19;
            change(c, 5 + RC2 * 0.72);
            const a = [u.pp.position.z, u.oldSet.position.z];
            change(c, 5 + RC2 * 0.82);
            const b = [u.pp.position.z, u.oldSet.position.z];
            assert(u.oldSet.visible && b[0] > a[0] + 0.3 && Math.abs((b[0] - a[0]) - (b[1] - a[1])) < 1e-6 && u.hooks.position.y < 1e-6, 'フックで引き戻していません: ' + a.join() + ' → ' + b.join());
            assert(Math.abs(u.axles[0].rotation.x - u.pp.position.z / 0.08) < 1e-6, '車輪が走った距離だけ回っていません');
            // 引き戻した後は、フックを上げてサイドシフトの邪魔にならない所まで下がる
            change(c, 5 + RC2 + RC3 * 0.07);
            assert(u.pp.position.z > 0.2 && u.hooks.position.y > 0.05, 'サイドシフトの前に離れていません');
            const pp = boxOf(c, u.pp);
            const tbl = boxOf(c, u.table);
            const old = boxOf(c, u.oldSet);
            assert(pp.min.z > old.max.z && pp.min.z > tbl.max.z, 'サイドシフト中に、プッシュプラーがロールや台と重なります: ' + [pp.min.z, old.max.z, tbl.max.z].map(function (v) { return v.toFixed(3); }).join());
            // サイドシフトの横レールは、プッシュプラーの車輪より低い
            assert(Math.abs(u.table.position.x) < L.RC_SLOT, '横へずれる途中ではありません');
            // プッシュプラーは床の高さ、本体台車の車輪は床より低いピットの中を走る
            assert(Math.abs(boxOf(c, u.axles[0]).min.y - 0.12) < 0.01, 'プッシュプラーの車輪が床の高さにありません');
            const car = boxOf(c, u.carGrp);
            assert(car.min.y < -0.4 && car.min.y > -L.RC_PIT.depth, '本体台車の車輪がピットの中にありません: ' + car.min.y);
            assert(tbl.min.y > 0 && tbl.min.y < 0.05, 'サイドシフトの台が床すれすれの高さにありません: ' + tbl.min.y);
            // 組替が終わると、台車も戻る
            change(c, 5 + RC2 + RC3 + 0.2);
            assert(c.e.state.mode === 'rolling' && Math.abs(u.carGrp.position.z - L.RC_WAIT_Z) < 0.01 && c.m.standList[0].wrU.visible, '組替の後に元へ戻りません');
            close(c);
        });

        runCase('N-147', '正常系(V18 チョックのすき間)', 'チョックはロール中央の胴より小さく短く、圧延中・開放中・組替中のどれでも、上下のチョックの間に15cm以上空くこと', function () {
            const c = open('pltcm');
            const L = c.m.layout;
            const spec = c.Z.TCM_CHOCK;
            const mats = {};
            [['wr', L.WR_R], ['imr', L.IMR_R], ['bur', L.BUR_R]].forEach(function (q) {
                const k = spec[q[0]](mats);
                assert(k.h < q[1] * 2 - 0.12, q[0] + ' のチョックが胴の直径に近すぎます: ' + k.h);
                if (q[0] !== 'bur') assert(k.d * 3 < 1.60, q[0] + ' のチョックが長すぎます: ' + k.d);
            });
            const ORDER = ['buU', 'imrU', 'wrU', 'wrL', 'imrL', 'buL'];
            const check = function (when) {
                c.m.standList.forEach(function (st, n) {
                    const b = ORDER.map(function (k) { return boxOf(c, st.chocks[k]); });
                    for (let i = 1; i < b.length; i++) assert(b[i - 1].min.y - b[i].max.y > 0.15, when + ' F' + (n + 1) + ' ' + ORDER[i - 1] + ' と ' + ORDER[i] + ' のすき間が狭すぎます: ' + (b[i - 1].min.y - b[i].max.y).toFixed(3));
                    assert(b[0].max.y < boxOf(c, st.rockerPlate).min.y, when + ' 上のバックアップロールのチョックがロッカープレートに当たります');
                });
            };
            pose(c, 'steady_and_prep2', 5, 1); check('圧延中');
            c.m.setTcmActuators({ hydRollGap: 0 }); check('開放中');
            [2.5, 6, 14].forEach(function (s) { change(c, s); check('組替 ' + s + '秒'); });
            // 台車のレールの上でも同じ
            const u = c.m.rollChangerUnits[0];
            for (let i = 1; i < 4; i++) {
                const h = spec[i === 1 || i === 2 ? 'wr' : 'imr'](mats).h;
                assert(u.levels[i - 1] - (u.levels[i] + h) > 0.15, '台車の上の ' + i + '段目と' + (i + 1) + '段目が近すぎます');
            }
            close(c);
        });

        runCase('N-149', '正常系(V18 フロアプレート)', '圧延中は床と平らにピットをふさぎ、台車が動く前に下がり切り、台車が待機位置へ戻ってから上がること', function () {
            const c = open('pltcm');
            const L = c.m.layout;
            const fp = c.m.floorPlates;
            const u = c.m.rollChangerUnits[0];
            pose(c, 'steady_and_prep2', 5, 1);
            const up = boxOf(c, fp.group);
            assert(fp.getDown() === 0 && Math.abs(up.max.y) < 0.006, '圧延中に床と平らになっていません: ' + up.max.y);
            assert(up.min.x < L.STAND_X[0] - 0.95 && up.max.x > L.STAND_X[4] + 0.95 && up.max.z < boxOf(c, u.carGrp).min.z, 'ピットをふさいでいないか、待機中の台車と重なっています');
            c.e.startRollChange();
            c.e.setPlaying(true);
            let moved = 0;
            let prev = fp.getDown();
            let low = false;
            let raised = false;
            for (let i = 0; i < 1100 && c.e.state.mode === 'roll_change'; i++) {
                c.e.update(0.04);
                const d = fp.getDown();
                const out = Math.abs(u.carGrp.position.z - L.RC_WAIT_Z) > 1e-6;
                assert(!out || d === 1, (i * 0.04).toFixed(1) + '秒: 床板が下がり切る前に台車が動きました ' + d);
                assert(Math.abs(d - prev) < 0.06, '床板が跳びました: ' + prev + '→' + d);
                if (out) { moved += 1; assert(!raised, '床板が上がり始めた後に台車が動きました'); }
                if (d === 1) low = true;
                if (moved && d < 1) raised = true;
                // 押上げ腕の先が、床板の裏から離れない
                const g = fp.links[0];
                const tip = g.position.y + 0.62 * Math.sin(-g.rotation.x) + 0.03;
                assert(Math.abs(tip - (fp.group.position.y - 0.02)) < 0.002, '押上げ腕が床板から離れています: ' + tip + ' / ' + fp.group.position.y);
                prev = d;
            }
            assert(low && raised && moved > 100 && c.e.state.mode === 'rolling' && fp.getDown() < 1e-3, '下がる→台車が往復→上がる、の順になりません');
            // 下がった時は、埋め込みレールの上面が台車のレールの上面とそろう
            c.m.setRollChangerPose(1, 0);
            const wheel = boxOf(c, u.carGrp).min.y;
            assert(fp.getDown() === 1 && Math.abs(fp.group.position.y - (-L.RC_PIT.depth + 0.09)) < 1e-9 && wheel < fp.group.position.y + 0.001, '台車の車輪がレールに載っていません');
            // 操作欄：台車だけ動かしても、床板は自動で下がる
            c.e.reset();
            assert(c.e.setManualOverride('tcmFloorPlate', 1) && fp.getDown() === 1, '操作欄で下がりません');
            c.e.setManualOverride('tcmFloorPlate', 0);
            assert(fp.getDown() === 0, '操作欄で上がりません');
            c.e.setManualOverride('rollChangerStroke', 0.5);
            assert(fp.getDown() === 1, '台車を前に出したのに、床板が下がりません');
            close(c);
        });

        runCase('N-148', '正常系(V18 組替の連続性)', '2回続けて組み替えても、台車・プッシュプラー・ロールが瞬間移動しないこと', function () {
            const c = open('pltcm');
            const u = c.m.rollChangerUnits[0];
            for (let k = 0; k < 2; k++) {
                c.e.startRollChange();
                c.e.setPlaying(true);
                let prev = null;
                for (let i = 0; i < 1100 && c.e.state.mode === 'roll_change'; i++) {
                    c.e.update(0.04);
                    const now = { car: u.carGrp.position.z, pp: u.pp.position.z, hook: u.hooks.position.y, tx: u.table.position.x, wr: c.m.standList[0].wrU.position.y };
                    if (prev) Object.keys(now).forEach(function (q) { assert(Math.abs(now[q] - prev[q]) < 0.10, (k + 1) + '回目 ' + (i * 0.04).toFixed(1) + '秒: ' + q + ' が跳びました ' + prev[q] + '→' + now[q]); });
                    prev = now;
                }
                assert(c.e.state.mode === 'rolling', '組替が終わりません');
            }
            close(c);
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-97', '想定外(V18 速度の表)', '時刻・周回・工程に不正な値を渡しても、有限の値かnullを返すこと', function () {
            const Z = getApp().win.ZRM;
            const dur = {};
            Z.buildPltcmFlowSteps().forEach(function (s) { dur[s.type] = s.durationSec; });
            const marks = [{ full: 13.0, empty: 12.7, shear: 5.6, wait: 1.5 }, { full: 7.6, empty: 7.3, shear: 2.6, wait: 1.5 }];
            const pay = Z.entryPayoff.create({ marks: marks, gap: 4, endSpeed: Z.PLTCM_SPEED.END_V, settle: 1 });
            const f = Z.createPltcmFlow({ pay: pay, marks: marks, gap: 4, dur: dur, ratio: [4.5, 4.8] });
            BAD.forEach(function (v) {
                const r = f.at(1, 'tcm_decel', v);
                Object.keys(r).forEach(function (k) { assert(r[k] === null || isFinite(r[k]), String(v) + ' ' + k + ' が不正です: ' + r[k]); });
                const q = f.at(v, 'tcm_decel', 1);
                assert(q === null || Object.keys(q).every(function (k) { return q[k] === null || isFinite(q[k]); }), '周回 ' + String(v) + ' で不正な値');
                assert(f.at(0, v, 1) === null, '工程 ' + String(v) + ' を受理しました');
            });
        });

        runCase('E-98', '想定外(V18 切断の進み)', '切断が極端に早い・遅い場合も、進みが0〜1に収まり、切断の時刻で必ず同じ値になること', function () {
            const K = getApp().win.ZRM.sequenceKit;
            [0, 0.01, 1, 2.82, 4.8, 13, 100].forEach(function (cut) {
                let last = -1;
                for (let s = 0; s <= 14; s += 0.05) {
                    const q = K.cutProgress(s, cut, 0.235, 12);
                    assert(q >= 0 && q <= 1 && q >= last - 1e-9, '進みが不正です: ' + cut + ' / ' + s + ' → ' + q);
                    last = q;
                }
                assert(Math.abs(K.cutProgress(cut, cut, 0.235, 12) - 0.235) < 1e-9, '切断の時刻の値が違います: ' + cut);
                if (cut > 0) assert(K.cutProgress(0, cut, 0.235, 12) < 1e-9, '工程の始まりが0ではありません: ' + cut);
            });
        });

        runCase('E-99', '想定外(V18 組替台車)', 'フックや前進量に不正な値を渡しても姿勢が壊れず、シャッターが閉じていれば手前で止まること', function () {
            const c = open('pltcm');
            c.m.setTcmShutters(1);
            BAD.forEach(function (v) {
                c.m.setRollChangerState({ stroke: v, ext: v, hook: v, shift: v, oldOn: 'table', newOn: 'head', mill: true });
                finite(c, '組替台車 ' + String(v));
                const u = c.m.rollChangerUnits[0];
                assert(u.hooks.position.y >= 0 && u.hooks.position.y <= 0.081 && Math.abs(u.table.position.x) <= c.m.layout.RC_SLOT + 1e-9, '動く範囲を超えました: ' + String(v));
            });
            c.m.setTcmShutters(0);
            const r = c.m.setRollChangerState({ stroke: 1, ext: 1, hook: 1, shift: 0, oldOn: 'none', newOn: 'table', mill: true });
            assert(r.limited === true && boxOf(c, c.m.rollChangerUnits[0].pp).min.z > c.m.layout.ENCLOSURE.z, 'シャッターが閉じているのに防音カバーへ入りました');
            close(c);
        });

        runCase('E-103', '想定外(V18 フロアプレート)', '不正な値でも床板が範囲内に収まり、台車が前に出ている間は上げられないこと', function () {
            const c = open('pltcm');
            const fp = c.m.floorPlates;
            BAD.concat([-0.5, 1.5]).forEach(function (v) {
                fp.set(v);
                assert(fp.getDown() >= 0 && fp.getDown() <= 1 && fp.links.every(function (g) { return isFinite(g.rotation.x); }), '範囲を超えました: ' + String(v));
                c.m.setRollChangerPose(0, 0, v);
                finite(c, 'フロアプレート ' + String(v));
                c.m.setRollChangerPose(0.3, 0, 0);
                assert(fp.getDown() === 1, '台車の下で床板が上がりました');
            });
            c.e.reset();
            ['abc', NaN, null, undefined, {}].forEach(function (v) { assert(c.e.setManualOverride('tcmFloorPlate', v) === false && fp.getDown() === 0, '不正な操作値を受理しました: ' + String(v)); });
            close(c);
        });

        runCase('E-100', '想定外(V18 防音カバー)', '表示の切替に不正な値を渡しても例外にならず、必ず表示か非表示のどちらかになること', function () {
            const c = open('pltcm');
            BAD.forEach(function (v) {
                c.m.setExitCoverVisible(v);
                assert(c.m.getExitCoverVisible() === Boolean(v), '状態が不正です: ' + String(v));
                finite(c, 'カバー ' + String(v));
            });
            c.m.setExitCoverVisible(true);
            close(c);
        });

        runCase('E-101', '想定外(V18 先を行く溶接点)', '先を行く溶接点の位置や板幅に不正な値を渡しても、不正な座標にならないこと', function () {
            Object.keys(DEFS).forEach(function (line) {
                const c = open(line);
                BAD.forEach(function (v) {
                    c.m.setAheadWeld(v, 1, 1);
                    c.m.setAheadWeld(5.5, v, v);
                    finite(c, line + ' ' + String(v));
                });
                c.m.setAheadWeld(null, 1, 1);
                assert(!c.m.aheadWeldMark.visible, line + ' 溶接点が無いのに目印が残っています');
                close(c);
            });
        });

        runCase('E-102', '想定外(V18 長時間の早送り)', '早送りで12周続けても、速度・ルーパー量・溶接点が範囲内に収まり、酸洗が止まらないこと', function () {
            const c = open('pltcm');
            c.e.setPlaying(true);
            const sp = c.e.setSpeedMultiplier(10) === false ? 1 : 10;
            let n = 0;
            for (; c.e.state.cycleCount < 12 && n < 60000; n++) {
                c.e.update(0.05);
                const st = c.e.state;
                const t = st.telemetry;
                assert(t.sectionMpm.every(function (v) { return isFinite(v) && v >= 0 && v <= 600; }), '速度が不正です: ' + t.sectionMpm.join());
                assert(t.looperPct.every(function (v) { return v >= 0 && v <= 100; }), 'ルーパー量が不正です: ' + t.looperPct.join());
                if (st.stepIndex > 1) assert(t.sectionMpm[1] >= 60 && t.sectionMpm[3] >= 60, st.steps[st.stepIndex].type + ': 酸洗か圧延機が止まりました ' + t.sectionMpm.join());
            }
            assert(c.e.state.cycleCount === 12, '12周できません: ' + c.e.state.cycleCount + '周 / 倍率' + sp);
            close(c);
        });
    };
})(window);
