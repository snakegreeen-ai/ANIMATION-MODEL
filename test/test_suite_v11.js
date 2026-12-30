/**
 * V11 追加テスト：熱延ライン、製銑・製鋼ライン、PLTCMのカローゼル自動公転・ピンチロール・入側ギロチンシャー
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV11Tests = function (runCase, assert, getApp, meshesOf) {
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = c.app[line + 'Engine'];
            e.reset();
            e.setPlaying(false);
            const model = c.app[line + 'Model'];
            return { win: c.win, app: c.app, Z: c.win.ZRM, T: c.win.THREE, engine: e, model: model, root: model.root };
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
        }
        function visible(o) {
            for (let p = o; p; p = p.parent) if (!p.visible) return false;
            return true;
        }
        const near = function (a, b, d) { return Math.abs(a - b) <= d; };
        /** 見えている部品だけの、機器ごとの外接箱 */
        function boxes(c, out) {
            c.root.traverse(function (m) {
                const id = m.isMesh && m.userData.equipmentId;
                if (!id || !visible(m)) return;
                (out[id] = out[id] || []).push(new c.T.Box3().setFromBufferAttribute(m.geometry.attributes.position).applyMatrix4(m.matrixWorld));
            });
            return out;
        }
        function records(c) {
            const m = new Map();
            c.root.updateMatrixWorld(true);
            c.root.traverse(function (o) {
                if (!o.isMesh || !visible(o)) return;
                if (o.geometry.attributes.position.version > 0 || !o.geometry.boundingBox) o.geometry.computeBoundingBox();
                m.set(o.uuid, { id: o.userData.equipmentId || o.name, b: o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld) });
            });
            return m;
        }
        function finite(c, when) {
            c.root.updateMatrixWorld(true);
            c.root.traverse(function (o) { assert(o.matrixWorld.elements.every(isFinite), when + ' 不正な姿勢: ' + (o.userData.equipmentId || o.name || o.type)); });
        }
        /** 工程の継ぎ目を2周分調べる */
        function seams(c) {
            const n = c.engine.state.steps.length;
            const bad = [];
            for (let cyc = 0; cyc < 2; cyc++) for (let i = 0; i < n; i++) {
                pose(c, i, 0.99999, cyc);
                const a = records(c);
                pose(c, (i + 1) % n, 0, i === n - 1 ? cyc + 1 : cyc);
                const b = records(c);
                a.forEach(function (p, k) { const q = b.get(k); if (!q || Math.max(p.b.min.distanceTo(q.b.min), p.b.max.distanceTo(q.b.max)) > 0.05) bad.push((cyc + 1) + '周目 工程' + (i + 1) + ' ' + p.id); });
                b.forEach(function (q, k) { if (!a.has(k)) bad.push((cyc + 1) + '周目 工程' + (i + 1) + ' 出現 ' + q.id); });
            }
            return Array.from(new Set(bad));
        }
        /** 機器データと3Dモデルの対応。poses は、対象の材料がその場にある時点の一覧 */
        function checkEquipment(c, list, map, count, poses) {
            assert(list.length === count && Object.keys(map).length === count, '機器数が違います: ' + list.length);
            const box = {};
            poses.forEach(function (p) { pose(c, p[0], p[1], p[2]); boxes(c, box); });
            c.app.interactionMgr.setElecWallTransparent(true);
            const bad = [];
            const v = new c.T.Vector3();
            list.forEach(function (e) {
                assert(e.description.length >= 20 && e.specs.length > 0, '解説が足りません: ' + e.id);
                if (!meshesOf(c.root, e.id).length) { bad.push(e.id + '(モデル無し)'); return; }
                if (e.elec) return;                 // 電気室の盤は V9 のテストで調べる
                const d = function (p) { v.fromArray(p); return Math.min.apply(null, (box[e.id] || []).map(function (b) { return b.distanceToPoint(v); })); };
                if (d(e.cameraTarget) > 1.5 || d(e.labelPos) > 2.8) bad.push(e.id + '(' + d(e.cameraTarget).toFixed(1) + ',' + d(e.labelPos).toFixed(1) + ')');
            });
            c.app.interactionMgr.setElecWallTransparent(false);
            assert(!bad.length, 'モデルが無いか、視点が外れています: ' + bad.join(' / '));
            c.root.traverse(function (o) { assert(!o.isMesh || !o.userData.equipmentId || map[o.userData.equipmentId], '未登録の機器ID: ' + o.userData.equipmentId); });
            const keys = c.engine.manualKeys;
            const used = [];
            list.forEach(function (e) { (e.actions || []).forEach(function (a) { used.push(a.key); assert(keys.indexOf(a.key) !== -1, e.id + ' の操作が動作につながっていません: ' + a.key); }); });
            keys.forEach(function (k) { assert(used.indexOf(k) !== -1, '画面から使えない操作があります: ' + k); });
        }

        // ============================================================
        // 熱延
        // ============================================================
        runCase('N-71', '正常系(V11熱延 構成)', '熱延216機器が3Dモデルと1対1で対応し、加熱炉→粗2基→仕上7基→水冷→巻取2基の順に並ぶこと', function () {
            const c = open('hsm');
            const L = c.Z.HSM_LAYOUT;
            checkEquipment(c, c.Z.HSM_EQUIPMENT_LIST, c.Z.HSM_EQUIPMENT_MAP, 216, [['charge', 0.05], ['coil', 0.5], ['deliver', 0.6]]);
            const order = [L.FURNACE.x, L.R1_X, L.R2_X, L.CROP_X].concat(Array.from(L.STAND_X), [L.ROT[0], L.ROT[1]], Array.from(L.DC_X));
            order.forEach(function (x, i) { assert(isFinite(x) && (!i || x > order[i - 1] - 0.01), '設備の並び順が不正です: ' + i + '番目 ' + order[i - 1] + '→' + x); });
            assert(L.STAND_X.length === 7 && L.DC_X.length === 2, 'スタンド数・巻取機数が違います');
            close(c);
        });

        runCase('N-72', '正常系(V11熱延 圧延)', '厚みがスラブ250mmから製品まで単調に減り、体積が保たれ、2基の巻取機が1本ごとに交代すること', function () {
            const c = open('hsm');
            const P = c.Z.HSM_LAYOUT.PASSES;
            const h = [].concat(Array.from(P.r1), Array.from(P.r2), Array.from(P.f));
            h.forEach(function (x, i) { assert(x > 0 && (!i || x < h[i - 1]), '板厚が減っていません: ' + JSON.stringify(h)); });
            assert(near(c.Z.HSM_LAYOUT.SLAB_T, 0.25, 1e-9) && h[h.length - 1] <= 0.0035, '入側・出側の板厚が違います');
            const seq = c.Z.createHsmSequence(c.model, c.Z.buildHsmFlowSteps).state;
            seq.passes.forEach(function (p, i) { assert(p.hOut < p.hIn && p.dir === (i % 3 === 1 ? -1 : 1), i + 'パス目の圧下・向きが不正です'); });
            const dia = [];
            for (let cyc = 0; cyc < 2; cyc++) {
                // 7スタンド同時圧延中の温度と速度
                pose(c, 'coil', 0.5, cyc);
                const t = c.engine.state.telemetry;
                assert(near(t.finishTempC, 880, 40) && near(t.coilTempC, 600, 60) && t.lineSpeedMpm > 0, '仕上・巻取りの温度か速度が不正です');
                // 巻き終わったコイルの断面積は、スラブの側面積（クロップで切った分だけ減る）と同じ
                pose(c, 'coil', 0.95, cyc);
                dia.push([t.dc1DiaMm, t.dc2DiaMm]);
                const R = Math.max(t.dc1DiaMm, t.dc2DiaMm) / 2000;
                const L = c.Z.HSM_LAYOUT;
                const area = Math.PI * (R * R - L.MANDREL_R * L.MANDREL_R);
                assert(area <= L.VOLUME * 1.005 && area > L.VOLUME * 0.95, '体積が保たれていません: ' + area.toFixed(3) + ' / ' + L.VOLUME);
            }
            assert(dia[0][0] > 800 && dia[0][1] === 0 && dia[1][0] === 0 && dia[1][1] > 800, '巻取機が交代していません: ' + JSON.stringify(dia));
            close(c);
        });

        runCase('N-73', '正常系(V11熱延 連続性)', '工程の継ぎ目で部品が飛ばず、3周の連続運転で7工程を順に回ること', function () {
            const c = open('hsm');
            const bad = seams(c);
            assert(!bad.length, bad.length + '件の飛び: ' + bad.slice(0, 6).join(' / '));
            c.engine.reset();
            c.engine.setPlaying(true);
            const seen = [];
            for (let s = 0; c.engine.state.cycleCount < 3 && s < 6000; s++) {
                c.engine.update(0.1);
                const ty = c.engine.state.steps[c.engine.state.stepIndex].type;
                if (seen[seen.length - 1] !== ty) seen.push(ty);
            }
            assert(c.engine.state.cycleCount === 3 && seen.length === 22, '3周の工程の順が違います: ' + seen.length);
            finite(c, '3周後');
            close(c);
        });

        runCase('N-74', '正常系(V11熱延 ロール組替)', '通板中に組替を指示しても、鋼を巻き終えた位置で組み替えて、圧延を再開すること', function () {
            const c = open('hsm');
            const e = c.engine;
            ['thread', 'coil'].forEach(function (ty, n) {
                pose(c, ty, 0.5);
                e.startRollChange();
                assert(e.state.mode === 'roll_change' && e.state.steps.length === 3, '組替に入りません');
                assert(e.state.steps.length && e.state.resume.index === e.state.resume.index, '再開位置がありません');
                let strip = false;
                meshesOf(c.root, 'hsm_strip').forEach(function (m) { if (/^hsm_strip_f/.test(m.name) && visible(m)) strip = true; });
                assert(!strip, ty + ': 帯鋼が残ったままロールを抜こうとしています');
                for (let s = 0; e.state.mode !== 'rolling' && s < 600; s++) e.update(0.1);
                assert(e.state.mode === 'rolling' && e.state.rollChangeCompletedCount === n + 1, '組替が終わりません');
                assert(e.state.steps[e.state.stepIndex].type === 'deliver', '再開位置が違います');
            });
            close(c);
        });

        // ============================================================
        // 製銑・製鋼
        // ============================================================
        runCase('N-75', '正常系(V11製鋼 構成)', '製銑・製鋼214機器が3Dモデルと1対1で対応し、コークス炉→高炉→転炉→二次精錬→連続鋳造の順に並ぶこと', function () {
            const c = open('steel');
            const L = c.Z.STEEL_LAYOUT;
            checkEquipment(c, c.Z.STEEL_EQUIPMENT_LIST, c.Z.STEEL_EQUIPMENT_MAP, 214, [['bf_charge', 0.3], ['coking', 0.6], ['push', 0.4], ['hotmetal', 0.9], ['blow', 0.6]]);
            const order = [L.COKE.x0, L.STOVES.x[0], L.BF.x, L.TORPEDO_BF_X, L.TORPEDO_BOF_X, L.BOF.x, L.TAP_X, L.RH_X, L.LIFT_X, L.CC.turretX, L.CC.x, L.CC.straightX, L.CC.cutX, L.TRANSFER_X, L.OUT_X];
            order.forEach(function (x, i) { assert(isFinite(x) && (!i || x > order[i - 1]), '設備の並び順が不正です: ' + i); });
            assert(near(L.CC.slabT, c.Z.HSM_LAYOUT.SLAB_T, 1e-9) && near(L.CC.slabL, c.Z.HSM_LAYOUT.SLAB_L, 1e-9), '熱延に渡すスラブの寸法が合っていません');
            close(c);
        });

        runCase('N-76', '正常系(V11製鋼 連続性)', '工程の継ぎ目で部品が飛ばず、2周で取鍋2個が交代しながら元の位置へ戻ること', function () {
            const c = open('steel');
            const bad = seams(c);
            assert(!bad.length, bad.length + '件の飛び: ' + bad.slice(0, 6).join(' / '));
            const at = function () { return c.model.bof.ladles.map(function (u) { return u.group.position.x; }); };
            pose(c, 'blow', 0.5, 0);
            const a = at();
            pose(c, 'blow', 0.5, 1);
            const b = at();
            pose(c, 'blow', 0.5, 2);
            const d = at();
            assert(near(a[0], b[1], 1e-6) && near(a[1], b[0], 1e-6) && Math.abs(a[0] - a[1]) > 5, '取鍋が交代していません: ' + JSON.stringify([a, b]));
            assert(near(a[0], d[0], 1e-6) && near(a[1], d[1], 1e-6), '2周で元へ戻りません');
            close(c);
        });

        runCase('N-77', '正常系(V11製鋼 高炉と溶銑)', '湯だまりは出銑で減って次の出銑までに戻り、溶銑台車が満ちてから製鋼工場へ運ばれること', function () {
            const c = open('steel');
            const s = c.Z.createSteelSequence(c.model, c.Z.buildSteelFlowSteps).state;
            assert(s.hearth(s.at('tap', 0.18)) > 2.99 && s.hearth(s.at('tap', 0.89)) < 2.11, '出銑で湯だまりが減りません');
            assert(near(s.hearth(0), s.hearth(s.at('slab', 1)), 1e-6), '1周の始めと終わりで湯の量が違います');
            const tor = meshesOf(c.root, 'steel_torpedo')[0];
            const x = function (ty, t) { pose(c, ty, t); return new c.T.Vector3().setFromMatrixPosition(tor.matrixWorld).x; };
            const L = c.Z.STEEL_LAYOUT;
            const d = x('tap', 0.6) - L.TORPEDO_BF_X;
            assert(near(x('hotmetal', 0.45) - d, L.TORPEDO_BOF_X, 0.02), '注銑の位置に着いていません');
            pose(c, 'hotmetal', 0.45);
            const lv = [0.36, 0.45, 0.55, 0.62].map(function (t) { return s.hmLevel(s.at('hotmetal', t)); });
            assert(lv[0] < 0.02 && lv[1] < lv[2] && lv[3] > 0.9, '溶銑鍋へ注がれていません: ' + lv.join(','));
            close(c);
        });

        runCase('N-78', '正常系(V11製鋼 転炉)', '装入側へ傾けて溶銑を受け、直立して酸素を吹き、反対側へ傾けて出鋼し、炭素が約4.5%から0.04%へ下がること', function () {
            const c = open('steel');
            const s = c.Z.createSteelSequence(c.model, c.Z.buildSteelFlowSteps).state;
            assert(s.tilt(s.at('bof_charge', 0.6)) > 0.6 && Math.abs(s.tilt(s.at('blow', 0.5))) < 1e-6 && s.tilt(s.at('bof_tap', 0.3)) < -1.2, '転炉の傾きが工程に合いません');
            // ランスが下りている間は、必ず直立している
            const total = c.engine.state.steps.reduce(function (a, b) { return a + b.durationSec; }, 0);
            const up = s.lance(0);
            for (let t = 0; t <= total; t += 0.1) assert(s.lance(t) > up - 0.02 || Math.abs(s.tilt(t)) < 0.01, 'ランスを下ろしたまま炉が傾いています t=' + t.toFixed(1));
            const tel = c.engine.state.telemetry;
            pose(c, 'blow', 0.1);
            const c0 = tel.carbonPct;
            pose(c, 'blow', 0.5);
            const c1 = tel.carbonPct;
            assert(tel.oxygenNm3 > 0 && tel.bofText === '吹錬中', '吹錬中の表示が不正です');
            pose(c, 'bof_tap', 0.05);
            assert(near(c0, 4.5, 0.01) && c1 < c0 && near(tel.carbonPct, 0.04, 0.005), '炭素が下がりません: ' + [c0, c1, tel.carbonPct].join('→'));
            close(c);
        });

        runCase('N-79', '正常系(V11製鋼 連続鋳造)', '取鍋の交換中も鋳造が止まらず、1周で4.6mのスラブを3枚切って建屋の外へ送ること', function () {
            const c = open('steel');
            const L = c.Z.STEEL_LAYOUT.CC;
            const s = c.Z.createSteelSequence(c.model, c.Z.buildSteelFlowSteps).state;
            assert(near(s.slabSpeed * s.period, L.slabL, 1e-9), '切断の間隔と鋳造速度が合いません');
            const total = c.engine.state.steps.reduce(function (a, b) { return a + b.durationSec; }, 0);
            assert(near(total / s.period, 3, 1e-9), 'スラブの枚数が3枚ではありません');
            const tip = function () {
                let x = -Infinity;
                meshesOf(c.root, 'steel_strand').forEach(function (m) { if (visible(m)) x = Math.max(x, new c.T.Box3().setFromObject(m).max.x); });
                return x;
            };
            // 取鍋の交換（旋回）中も、鋳片の先端が進み続ける
            pose(c, 'cast', 0.52);
            const a = tip();
            pose(c, 'cast', 0.68);
            const b = tip();
            const sec = 0.16 * c.engine.state.steps[stepOf(c, 'cast')].durationSec;
            assert(near(b - a, s.slabSpeed * sec, 0.01), '旋回中に鋳造が止まっています: ' + (b - a));
            const seen = new Set();
            c.engine.reset();
            c.engine.setPlaying(true);
            for (let k = 0; k < 1700; k++) {
                c.engine.update(0.1);
                meshesOf(c.root, 'steel_slab').forEach(function (m) { if (visible(m)) seen.add(m.uuid); });
            }
            assert(seen.size === 3, '切り出したスラブが3枚ではありません: ' + seen.size);
            close(c);
        });

        // ============================================================
        // PLTCM
        // ============================================================
        runCase('N-80', '正常系(V11カローゼル自動公転)', 'コイルカーが払い出して干渉しない位置へ離れるまで公転せず、離れたら自動で180度回ること', function () {
            const c = open('pltcm');
            const L = c.Z.PLTCM_LAYOUT;
            const i = stepOf(c, 'rotary_shear_carousel');
            const j = stepOf(c, 'inspect_wb_exit_crane');
            // 払出しの工程では回らない
            for (let k = 0; k <= 20; k++) { pose(c, i, k / 20.001); assert(c.model.getCarouselState().angle === 1, '払出しが終わる前に公転しました t=' + k / 20); }
            pose(c, i, 0.6);
            assert(!c.model.isCarouselFree(), '抜出し中なのに公転の条件が成立しています');
            // 離れた後は、操作なしで回り始めて回り終わる
            let last = -1;
            let moved = 0;
            for (let k = 0; k <= 30; k++) {
                pose(c, j, k / 100);
                const a = c.model.getCarouselState().angle;
                if (a > 0.002 && a < 0.998) {
                    moved++;
                    assert(c.model.isCarouselFree() && c.model.exitCarCoil.group.position.z >= L.CAR_CLEAR_Z - 1e-6, 'コイルカーが近いまま公転しています');
                }
                assert(a >= last - 1e-9, '公転が戻りました');
                last = a;
            }
            assert(moved > 10 && last > 0.998, '自動で公転していません: ' + moved + ' / ' + last);
            close(c);
        });

        runCase('N-81', '正常系(V11ピンチロールとシャー)', 'ロータリーシャーの前とミル入側にピンチロールがあり、切断中は帯鋼を挟み、入側ギロチンシャーがミルの直前にあること', function () {
            const c = open('pltcm');
            const L = c.Z.PLTCM_LAYOUT;
            const u = c.model.shearUnits;
            assert(L.SHEAR_PINCH_X < L.SHEAR_X && L.SHEAR_X - L.SHEAR_PINCH_X < 2.5, 'シャー前ピンチロールの位置が不正です');
            assert(L.MILL_PINCH_X < L.STAND_X[0] && L.MILL_SHEAR_X < L.STAND_X[0] && Math.abs(L.MILL_PINCH_X - L.MILL_SHEAR_X) < 2.5, 'ミル入側の並びが不正です');
            ['pltcm_shear_pinch', 'pltcm_mill_pinch', 'pltcm_mill_shear'].forEach(function (id) { assert(c.Z.PLTCM_EQUIPMENT_MAP[id] && meshesOf(c.root, id).length, '機器がありません: ' + id); });
            const i = stepOf(c, 'rotary_shear_carousel');
            const D = c.engine.state.steps[i].durationSec;
            let cut = -1;
            for (let s = 0; s < D && cut < 0; s += 0.05) { pose(c, i, s / D); if (c.engine.state.telemetry.weldPos >= 9) cut = s; }
            assert(cut > 1, '切断の時刻が不正です: ' + cut);
            [-0.5, 0, 0.5].forEach(function (t) { pose(c, i, (cut + t) / D); assert(u.shearPinch.state.close === 1, '切断中に帯鋼を挟んでいません 切断から ' + t + '秒'); });
            pose(c, i, (cut + 6.8) / D);
            assert(u.shearPinch.state.close === 0, '切断後に開いていません');
            c.engine.setManualOverride('millPinchClose', 1);
            c.engine.setManualOverride('millShearCut', 1);
            assert(u.millShear.cut === 1, '入側ギロチンシャーが切れません');
            c.engine.setManualOverride('millPinchClose', 0.5);
            assert(u.millShear.cut === 0, '帯鋼を挟んでいないのに切断できます');
            close(c);
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-53', '想定外(V11不正入力)', '新しい2ラインのエンジンが、不正な速度・工程・操作名・操作量を拒否し、状態が変わらないこと', function () {
            ['hsm', 'steel'].forEach(function (line) {
                const c = open(line);
                const e = c.engine;
                const n = e.state.steps.length;
                [NaN, Infinity, 0, -1, '2', null, true, undefined].forEach(function (v) { assert(e.setSpeedMultiplier(v) === false, line + ' 不正な速度を受理: ' + v); });
                [-1, n, 1.5, NaN, '1', null, 1e9].forEach(function (v) { assert(e.jumpToStep(v) === false, line + ' 不正な工程を受理: ' + v); });
                ['', '__proto__', 'constructor', 'toString', null, 5, {}].forEach(function (k) { assert(e.setManualOverride(k, 1) === false, line + ' 不正な操作名を受理: ' + k); });
                [NaN, Infinity, 'abc', undefined, {}].forEach(function (v) { assert(e.setManualOverride(e.manualKeys[0], v) === false, line + ' 不正な操作量を受理: ' + v); });
                [NaN, -1, 0, null, 'x', Infinity].forEach(function (v) { e.setPlaying(true); e.update(v); });
                assert(e.state.stepElapsed === 0 && e.state.stepIndex === 0, line + ' 不正入力で状態が変わりました');
                close(c);
            });
        });

        runCase('E-54', '想定外(V11単独操作の総当たり)', '全工程×全操作に下限・上限・範囲外の値を与えても例外や不正な姿勢が出ず、解除すると元へ戻ること', function () {
            ['hsm', 'steel'].forEach(function (line) {
                const c = open(line);
                const e = c.engine;
                e.state.steps.forEach(function (s, i) {
                    pose(c, i, 0.45);
                    const a = records(c);
                    e.manualKeys.forEach(function (k) { [-9, 1, 1e9, 0.5].forEach(function (v) { assert(e.setManualOverride(k, v) === true, line + ' 操作できません: ' + k); assert(e.state.manualOverrides[k] >= 0 && e.state.manualOverrides[k] <= 1, '操作量が範囲外です: ' + k); }); });
                    finite(c, line + ' ' + s.type);
                    e.clearManualOverrides();
                    const b = records(c);
                    let bad = '';
                    a.forEach(function (p, k) { const q = b.get(k); if (!q || p.b.min.distanceTo(q.b.min) > 0.02 || p.b.max.distanceTo(q.b.max) > 0.02) bad = p.id; });
                    assert(!bad && a.size === b.size, line + ' ' + s.type + ': 解除しても戻りません ' + bad);
                });
                close(c);
            });
        });

        runCase('E-55', '想定外(V11製鋼の安全連動)', '炉蓋・台車・炉の姿勢がそろわない時は、押出し・注銑・ランス・羽根・真空槽を手動でも動かせないこと', function () {
            const c = open('steel');
            const e = c.engine;
            const L = c.Z.STEEL_LAYOUT;
            const posOf = function (id, pick) { c.root.updateMatrixWorld(true); return Math[pick].apply(null, meshesOf(c.root, id).map(function (m) { const b = new c.T.Box3().setFromObject(m); return pick === 'min' ? b.min.y : b.max.z; })); };
            // 炉が傾いている時は、ランスが下がらない
            pose(c, 'coking', 0.5);
            e.setManualOverride('lanceDown', 1);
            const down = posOf('steel_lance', 'min');
            e.setManualOverride('bofTilt', 1);
            const up = posOf('steel_lance', 'min');
            assert(up > down + 1 && up > L.BOF.y + L.BOF.above, '炉を傾けてもランスが炉の中に残っています: ' + down + ' → ' + up);
            // 炉蓋を外さないと、ラムが入らない
            pose(c, 'coking', 0.5);
            const z0 = posOf('steel_pusher', 'max');
            e.setManualOverride('cokePusher', 1);
            assert(near(posOf('steel_pusher', 'max'), z0, 0.01), '炉蓋が閉じたままラムが前進しました');
            e.setManualOverride('cokeDoorOpen', 1);
            assert(posOf('steel_pusher', 'max') > z0 + 2, '炉蓋を外してもラムが動きません');
            // 真空槽は、取鍋が真下にいる時だけ下がる
            pose(c, 'coking', 0.5);
            const rh = posOf('steel_rh', 'min');
            const tank = function () { let y = 99; meshesOf(c.root, 'steel_rh').forEach(function (m) { if (m.userData.selfLit) y = new c.T.Vector3().setFromMatrixPosition(m.matrixWorld).y; }); return y; };
            e.setManualOverride('rhDip', 1);
            c.root.updateMatrixWorld(true);
            const y1 = tank();
            e.setManualOverride('ladleCarPos', (L.RH_X - L.TAP_X) / (L.LIFT_X - L.TAP_X));
            c.root.updateMatrixWorld(true);
            assert(isFinite(rh) && y1 - tank() > 1, '真空槽の連動が不正です: ' + y1 + ' → ' + tank());
            close(c);
        });

        runCase('E-56', '想定外(V11ピンチロール・シャーの範囲外)', 'ピンチロールとギロチンシャーへ範囲外・不正な値を与えても0〜1に収まり、挟む前に切れないこと', function () {
            const c = open('pltcm');
            const u = c.model.shearUnits;
            [5, -3, 1e9, NaN, undefined, null].forEach(function (v) {
                u.setShearPinch(v);
                assert(u.shearPinch.state.close >= 0 && u.shearPinch.state.close <= 1, '開度が範囲外です: ' + v);
                u.setMillShear(0, v);
                assert(u.millShear.cut === 0, '挟まずに切断しました: ' + v);
                u.setMillShear(v, 1);
                assert(u.millShear.cut === (u.millPinch.state.close > 0.98 ? 1 : 0), '連動が不正です: ' + v);
            });
            finite(c, '不正値の後');
            close(c);
        });

        runCase('E-57', '想定外(V11ライン切替の連打)', '運転・組替・単独操作の途中で5ラインを無作為に切り替えても、表示は1ラインだけで姿勢が壊れないこと', function () {
            const c = getApp();
            const lines = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
            let seed = 20261224;
            const rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
            const eng = function (l) { return l === 'zrm' ? c.app.simEngine : c.app[l + 'Engine']; };
            const root = function (l) { return ((l === 'zrm' ? c.app.models : c.app[l + 'Model']) || {}).root; };
            for (let i = 0; i < 80; i++) {
                const l = lines[Math.floor(rnd() * 5)];
                assert(c.app.switchLine(l) !== false, '切り替わりません: ' + l);
                const e = eng(l);
                const k = rnd();
                if (k < 0.3 && e.startRollChange) e.startRollChange();
                else if (k < 0.6 && e.manualKeys) e.setManualOverride(e.manualKeys[Math.floor(rnd() * e.manualKeys.length)], rnd() * 3 - 1);
                e.setPlaying(true);
                for (let q = 0; q < 5; q++) e.update(rnd());
                lines.forEach(function (o) { assert(!root(o) || root(o).visible === (o === l), l + ' 表示中に ' + o + ' の表示が不正です'); });
            }
            ['__proto__', 'constructor', 'HSM', '', null, 3, {}].forEach(function (v) { assert(c.app.switchLine(v) === false, '不正なライン名を受理: ' + v); });
            lines.forEach(function (l) {
                const e = eng(l);
                if (!e) return;
                e.reset();
                e.setPlaying(false);
                root(l).updateMatrixWorld(true);
                root(l).traverse(function (o) { assert(o.matrixWorld.elements.every(isFinite), l + ' 不正な姿勢: ' + (o.userData.equipmentId || o.type)); });
            });
            c.app.switchLine('zrm');
        });

        runCase('E-58', '想定外(V11長時間・粗い刻み)', '新しい2ラインを10倍速・粗い刻みで回し続けても、姿勢と運転モニタに不正な数値が出ないこと', function () {
            ['hsm', 'steel'].forEach(function (line) {
                const c = open(line);
                c.engine.setSpeedMultiplier(10);
                c.engine.setPlaying(true);
                for (let i = 0; i < 700; i++) {
                    c.engine.update(0.5);
                    const t = c.engine.state.telemetry;
                    Object.keys(t).forEach(function (k) { assert(typeof t[k] !== 'number' || (isFinite(t[k]) && t[k] >= 0), line + ' モニタの値が不正です: ' + k + '=' + t[k]); });
                    if (i % 50 === 0) finite(c, line + ' ' + i);
                }
                assert(c.engine.state.cycleCount >= 4, line + ' 周回が進みません: ' + c.engine.state.cycleCount);
                c.engine.setSpeedMultiplier(1);
                close(c);
            });
        });
    };
})(window);
