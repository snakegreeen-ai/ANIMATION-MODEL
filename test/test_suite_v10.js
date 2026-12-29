/**
 * V10 追加テスト：カローゼルの高さと安全ドア、ウェッジ、ルーパーの視点、
 *                 ZRMの分割・小コイル払出し・リワインド・巻付け方式の選択
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV10Tests = function (runCase, assert, getApp, meshesOf) {
        const METHODS = [['sleeve', 'gripper'], ['sleeve', 'sleeve'], ['gripper', 'gripper'], ['gripper', 'sleeve']];
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = { zrm: c.app.simEngine, pltcm: c.app.pltcmEngine, cgl: c.app.cglEngine }[line];
            e.reset();
            e.setPlaying(false);
            if (line === 'zrm') winding(e, METHODS[0]);
            const model = { zrm: c.app.models, pltcm: c.app.pltcmModel, cgl: c.app.cglModel }[line];
            return { win: c.win, doc: c.win.document, app: c.app, Z: c.win.ZRM, T: c.win.THREE, engine: e, model: model, root: model.root };
        }
        function winding(e, m) { e.setReelWinding('ltr', m[0]); e.setReelWinding('rtr', m[1]); }
        function close(c) {
            if (c.engine === c.app.simEngine) winding(c.engine, METHODS[0]);
            c.engine.reset();
            c.app.switchLine('zrm');
        }
        function pose(c, step, t, cycle) {
            const s = c.engine.state;
            s.stepIndex = step;
            s.cycleCount = cycle || 0;
            s.stepElapsed = s.steps[step].durationSec * t;
            c.engine.clearManualOverrides();
            c.root.updateMatrixWorld(true);
        }
        function stepOf(c, type) {
            const i = c.engine.state.steps.findIndex(function (s) { return s.type === type; });
            assert(i >= 0, '工程がありません: ' + type);
            return i;
        }
        function visible(o) {
            for (let p = o; p; p = p.parent) if (!p.visible) return false;
            return true;
        }
        /** 機器の外形（表示中の部品だけ） */
        function boxOf(c, id) {
            const b = new c.T.Box3();
            meshesOf(c.root, id).forEach(function (m) {
                if (!visible(m)) return;
                m.geometry.computeBoundingBox();
                b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
            });
            return b;
        }
        const shownCoil = function (h) { return visible(h.group) && h.getRadius() > 0; };

        // ============================================================
        // ① カローゼル・安全ドア
        // ============================================================
        runCase('N-63', '正常系(V10カローゼル)', '停止中は払出側のマンドレルが巻取側より高く、帯鋼がデフロールから平行または下りで巻き付くこと', function () {
            const c = open('pltcm');
            const L = c.Z.PLTCM_LAYOUT;
            const i = stepOf(c, 'rotary_shear_carousel');
            assert(L.EXIT_Y - L.WIND_Y > 0.3, '高さの差が足りません: ' + (L.EXIT_Y - L.WIND_Y));
            pose(c, i, 0.45);
            const ys = c.model.mandrels.map(function (m) { return (m.group || m).getWorldPosition(new c.T.Vector3()); }).sort(function (a, b) { return a.x - b.x; });
            assert(ys.length === 2 && ys[1].y - ys[0].y > 0.3, 'コイルカー側のマンドレルが高くなっていません: ' + ys.map(function (v) { return v.y.toFixed(2); }).join(','));
            let strip = null;
            c.root.traverse(function (o) { if (o.name === 'pltcm_strip_tr') strip = o; });
            // 巻取り中：デフロールより下流の帯鋼は、上へ向かわない
            pose(c, stepOf(c, 'steady_and_prep2'), 0.5);
            const a = strip.geometry.attributes.position;
            const n = a.count / 8;
            let checked = 0;
            for (let k = 1; k < n; k++) {
                if (a.getX(k - 1) < L.DEFLECTOR.x || a.getX(k) <= a.getX(k - 1)) continue;
                checked++;
                assert(a.getY(k) <= a.getY(k - 1) + 0.002, '帯鋼が上がっています x=' + a.getX(k).toFixed(2));
            }
            assert(checked > 0 && visible(strip), '巻取部の帯鋼を確認できません');
            close(c);
        });

        runCase('N-64', '正常系(V10安全ドア)', '旋回中は両方のドアが閉じ、ラッパーが上がっている間はラッパー側を閉じたまま、抜出しの間だけコイルカー側が開くこと', function () {
            const c = open('pltcm');
            const i = stepOf(c, 'rotary_shear_carousel');
            const j = stepOf(c, 'inspect_wb_exit_crane');
            const d = c.model.carouselDoors.state;
            // V11：旋回は、製品を払い出した後の工程で行う
            for (let k = 0; k <= 28; k++) {
                pose(c, j, k / 100);
                assert(d.wrapper < 0.002 && d.car < 0.002, '旋回中にドアが開いています t=' + k / 100);
            }
            // V18：切断の時刻は板の速さで決まる。切断からの秒数で確かめる
            const D = c.engine.state.steps[i].durationSec;
            let cut = -1;
            for (let s = 0; s < D && cut < 0; s += 0.05) { pose(c, i, s / D); if (c.engine.state.telemetry.weldPos >= 9) cut = s; }
            assert(cut > 1 && cut < 6, '切断の時刻が不正です: ' + cut);
            const after = function (sec) { pose(c, i, (cut + sec) / D); };
            // V22：ラッパーは下から昇るため、ラッパー側のドアは自動運転では開けない。抜出し中はコイルカー側だけ開く
            [-1, 0, 2, 4.4].forEach(function (t) { after(t); assert(d.wrapper < 0.002, 'ラッパーが上がっているのに、ラッパー側ドアが開いています 切断から ' + t + '秒'); });
            [3.8, 5.6, 7.4].forEach(function (t) { after(t); assert(d.car === 1, 'コイルカー側ドアが開いていません 切断から ' + t + '秒'); });
            after(6.8);
            assert(d.wrapper === 0, 'ラッパー側ドアが閉まりません');
            pose(c, i, 0.999);
            assert(d.wrapper === 0 && d.car === 0, '抜出し後にコイルカー側ドアが閉まりません');
            // 旋回の後はスリーブを差し込み（V27）、次の切断より前に、ベルトがその上を抱き込んでいる
            const ready = function (n, t) { pose(c, n, t); const s = c.model.getCarouselState(); return s.angle === 1 && s.belt > 0.99 && s.wrapDeg > 120; };
            assert(!ready(j, 0.28) && !ready(j, 0.60) && ready(j, 0.9999) && ready(i, 0), '旋回の後にベルトラッパーが準備状態になりません: ' + JSON.stringify(c.model.getCarouselState()));
            assert(c.Z.PLTCM_EQUIPMENT_MAP.pltcm_carousel_doors && meshesOf(c.root, 'pltcm_carousel_doors').length > 5, '安全ドアが機器として登録されていません');
            close(c);
        });

        // ============================================================
        // ② ウェッジ
        // ============================================================
        runCase('N-65', '正常系(V10ウェッジ)', 'ウェッジとロッカープレートが全スタンドの上バックアップロールより上にあり、解説と視点を持つこと', function () {
            const c = open('pltcm');
            const L = c.Z.PLTCM_LAYOUT;
            const eq = c.Z.PLTCM_EQUIPMENT_MAP.pltcm_tcm_wedge;
            assert(eq && /ウェッジ/.test(eq.name) && /ロッカープレート/.test(eq.name + eq.description), 'ウェッジの解説がありません');
            const b = boxOf(c, 'pltcm_tcm_wedge');
            assert(!b.isEmpty() && b.min.y > L.PASS_Y + 1.2, 'ウェッジがミルの上部にありません: ' + b.min.y);
            const xs = new Set();
            meshesOf(c.root, 'pltcm_tcm_wedge').forEach(function (m) { const g = new c.T.Box3().setFromObject(m); xs.add(Math.round((g.min.x + g.max.x) / 2)); });
            assert(xs.size >= 5, '5スタンド分のウェッジがありません: ' + xs.size);
            assert(c.Z.PLTCM_CAMERA_PRESETS.tcm_wedge, 'ウェッジの視点がありません');
            close(c);
        });

        // ============================================================
        // ③ ルーパーの視点
        // ============================================================
        runCase('N-66', '正常系(V10ルーパー視点)', 'ルーパーが動く工程のボタンを押すと、視点の中心がルーパーの範囲に入ること', function () {
            [['pltcm', 'looper_refill'], ['pltcm', 'weld_with_looper'], ['cgl', 'refill']].forEach(function (d) {
                const c = open(d[0]);
                const L = d[0] === 'cgl' ? c.Z.CGL_LAYOUT : c.Z.PLTCM_LAYOUT;
                const E = L.LOOPERS.entry;
                const i = stepOf(c, d[1]);
                c.doc.querySelectorAll('#step-pills button')[i].click();
                c.engine.setPlaying(false);
                for (let k = 0; k < 80; k++) c.app.sceneMgr.update(0.05);
                const t = c.app.sceneMgr.controls.target;
                assert(t.x > E.x0 - 6 && t.x < E.x1 + 1, d[0] + ' ' + d[1] + ': 視点がルーパーを向いていません x=' + t.x.toFixed(1) + '（ルーパー ' + E.x0 + '〜' + E.x1 + '）');
                if (d[1] === 'looper_refill') assert(t.y < 0, '地下のルーパーを向いていません');
                close(c);
            });
        });

        // ============================================================
        // ④ ZRM 分割・払出し・リワインド
        // ============================================================
        runCase('N-67', '正常系(V10分割)', '最終パスで左に小コイルが残り、ミルを開けて止めた後に右シャーで切れ、左右のリールへ分かれること', function () {
            const c = open('zrm');
            const L = c.Z.ZRM_LAYOUT;
            const cs = c.model.coilAndStrip;
            const i = stepOf(c, 'dividing');
            assert(c.engine.state.steps[i - 1].type === 'rolling', '分割が最終パスの直後にありません');
            pose(c, i - 1, 0.9999);
            const rl = cs.ltrCoil.getRadius();
            const rr = cs.rtrCoil.getRadius();
            assert(rl > L.MANDREL_R + 0.05 && rl < rr * 0.6, '左リールに小コイルが残っていません: ' + rl.toFixed(3) + ' / ' + rr.toFixed(3));
            pose(c, i, 0.12);
            assert(c.engine.state.telemetry.lineSpeedMpm === 0, '帯鋼を止めずに切っています');
            pose(c, i, 0.16);
            const span = function () {
                const list = [];
                [cs.segLtrToDefL, cs.segDefLToMill, cs.segMillToDefR, cs.segShearToDefR, cs.segDefRToRtr].forEach(function (s) {
                    if (!s.mesh.visible) return;
                    s.mesh.geometry.computeBoundingBox();
                    const b = s.mesh.geometry.boundingBox.clone().applyMatrix4(s.mesh.matrixWorld);
                    list.push([b.min.x, b.max.x]);
                });
                return list.sort(function (p, q) { return p[0] - q[0]; });
            };
            const gapAt = function () { const s = span(); for (let k = 1; k < s.length; k++) if (s[k][0] - s[k - 1][1] > 0.01) return [s[k - 1][1], s[k][0]]; return null; };
            const g = gapAt();
            assert(g && g[0] <= L.SHEAR_X && g[1] >= L.SHEAR_X && g[1] - g[0] < 0.06, '右シャーの位置で分かれていません: ' + JSON.stringify(g));
            pose(c, i, 0.9999);
            const s = span();
            assert(s.length && s[0][0] > L.SHEAR_X, '左側の端が小コイルに巻き取られていません');
            assert(cs.ltrCoil.getRadius() > rl && shownCoil(cs.rtrCoil), '分割後のコイルが左右にありません');
            close(c);
        });

        runCase('N-68', '正常系(V10払出しとリワインド)', '標準では小コイルをスリーブごと左から出し、右の製品を左へ巻き直して、製品はスリーブごと左から、残したオフゲージ材は右から払い出すこと', function () {
            const c = open('zrm');
            const cs = c.model.coilAndStrip;
            const L = c.Z.ZRM_LAYOUT;
            const types = c.engine.state.steps.map(function (s) { return s.type; });
            assert(types.slice(-4).join() === 'dividing,unload_small,rewind,unload_left', '工程の並びが違います: ' + types.join());
            const sleeveShown = function (h) { let n = 0; h.group.traverse(function (o) { if (o.name === 'coil_sleeve' && visible(o)) n++; }); return n > 0; };
            pose(c, stepOf(c, 'unload_small'), 0.9999);
            assert(shownCoil(cs.smallTransferCoil) && sleeveShown(cs.smallTransferCoil) && !shownCoil(cs.ltrCoil), '小コイルがスリーブごと抜けていません');
            assert(cs.smallTransferCoil.group.position.z > L.SKID_Z - 0.05 && shownCoil(cs.rtrCoil), '小コイルの位置または右の製品が不正です');
            const small = cs.smallTransferCoil.getRadius();
            const r = stepOf(c, 'rewind');
            let l0 = 0;
            for (let k = 45; k <= 86; k++) {
                pose(c, r, k / 100);
                const l = cs.ltrCoil.getRadius();
                assert(l >= l0 - 1e-6, 'リワインド中に左コイルが細りました t=' + k / 100);
                l0 = l;
            }
            pose(c, r, 0.70);
            assert(/リワインド/.test(c.engine.state.telemetry.directionText) && c.engine.state.telemetry.lineSpeedMpm > 60 && c.engine.state.telemetry.rollingForceKn === 0, 'リワインドの運転表示が不正です');
            pose(c, r, 0.9999);
            assert(shownCoil(cs.rtrCoil) && cs.rtrCoil.getRadius() < cs.ltrCoil.getRadius() * 0.6 && cs.ltrCoil.getRadius() > small * 1.8, '製品が左へ移り、右に少し残る形になっていません');
            pose(c, stepOf(c, 'unload_left'), 0.9999);
            assert(shownCoil(cs.leftTransferCoil) && sleeveShown(cs.leftTransferCoil) && !shownCoil(cs.ltrCoil), '製品がスリーブごと払い出されていません');
            assert(!shownCoil(cs.rtrCoil), '右のスクラップコイルが残っています');
            close(c);
        });

        runCase('N-69', '正常系(V10巻付け方式)', '左右それぞれの方式で、スリーブ・ベルトラッパー・リワインドの有無が変わり、画面の選択欄とも一致すること', function () {
            const c = open('zrm');
            const seen = [];
            METHODS.forEach(function (m) {
                winding(c.engine, METHODS[0]);
                m.forEach(function (v, k) {
                    const s = c.doc.getElementById(k ? 'winding-rtr-select' : 'winding-ltr-select');
                    s.value = v;
                    s.dispatchEvent(new c.win.Event('change', { bubbles: true }));
                });
                const w = c.engine.state.winding;
                assert(w.ltr === m[0] && w.rtr === m[1] && c.engine.state.stepIndex === 0, '選択がエンジンへ伝わりません: ' + m.join('/'));
                const steps = c.engine.state.steps;
                assert(steps.some(function (s) { return s.type === 'rewind'; }) === (m[1] === 'gripper'), 'リワインドの有無が違います: ' + m.join('/'));
                assert(steps[steps.length - 1].type === (m[1] === 'gripper' ? 'unload_left' : 'unloading'), '払出し側が違います: ' + m.join('/'));
                assert(c.doc.querySelectorAll('#step-pills button').length === steps.length, '工程ボタンの数が違います');
                steps.forEach(function (s) { s.activeEquipment.forEach(function (id) { assert(c.Z.EQUIPMENT_MAP[id], '未登録の機器: ' + id); }); });
                // 通板のとき、右のベルトラッパーが動くのはスリーブ方式だけ
                pose(c, stepOf(c, 'threading'), 0);
                const a = boxOf(c, 'right_belt_wrapper');
                pose(c, stepOf(c, 'threading'), 0.80);
                const moved = a.min.distanceTo(boxOf(c, 'right_belt_wrapper').min) > 0.05;
                assert(moved === (m[1] === 'sleeve'), '右ベルトラッパーの動きが方式と合いません: ' + m.join('/'));
                seen.push(steps.length);
            });
            assert(seen.join() === '12,11,12,11', '工程数が違います: ' + seen.join());
            close(c);
        });

        runCase('N-70', '正常系(V10工程の継ぎ目)', '4通りの方式とも、2周分の全工程の境目でコイルが飛んだり消えたりしないこと', function () {
            const c = open('zrm');
            const cs = c.model.coilAndStrip;
            const list = function () {
                const out = [];
                const v = new c.T.Vector3();
                const add = function (h) { if (shownCoil(h)) { h.group.getWorldPosition(v); out.push([v.x, v.y, v.z, h.getRadius()]); } };
                ['entryTransferCoil', 'porCoil', 'ltrCoil', 'rtrCoil', 'exitTransferCoil', 'leftTransferCoil', 'smallTransferCoil'].forEach(function (k) { add(cs[k]); });
                return out;
            };
            METHODS.forEach(function (m) {
                winding(c.engine, m);
                const n = c.engine.state.steps.length;
                for (let cyc = 0; cyc < 2; cyc++) {
                    for (let i = 0; i < n; i++) {
                        pose(c, i, 0.99999, cyc);
                        const a = list();
                        pose(c, (i + 1) % n, 0, i === n - 1 ? cyc + 1 : cyc);
                        const b = list();
                        const same = a.length === b.length && a.every(function (p) { return b.some(function (q) { return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.05 && Math.abs(p[3] - q[3]) < 0.03; }); });
                        assert(same, m.join('/') + ' ' + cyc + '周目 工程' + (i + 1) + 'の後: ' + JSON.stringify(a) + ' → ' + JSON.stringify(b));
                    }
                }
            });
            close(c);
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-48', '想定外(V10方式の不正値)', '無いリール・無い方式・型の違う値を断り、状態と工程が変わらないこと', function () {
            const c = open('zrm');
            const steps = c.engine.state.steps;
            [['ltr', 'glue'], ['por', 'sleeve'], ['__proto__', 'sleeve'], ['constructor', 'gripper'], [null, null], [undefined, 'sleeve'], ['ltr', NaN], ['rtr', {}], [['ltr'], 'gripper'], ['ltr', ['gripper']], ['rtr', '']].forEach(function (a) {
                assert(c.engine.setReelWinding(a[0], a[1]) === false, '不正値を受け付けました: ' + String(a[0]) + '/' + String(a[1]));
            });
            const w = c.engine.state.winding;
            assert(Object.keys(w).join() === 'ltr,rtr' && w.ltr === 'sleeve' && w.rtr === 'gripper' && c.engine.state.steps === steps, '状態が変わりました');
            assert(({}).sleeve === undefined, 'プロトタイプが汚染されました');
            close(c);
        });

        runCase('E-49', '想定外(V10運転中の切替)', 'リワインドの途中・ロール組替の途中・連打で方式を変えても、最初の工程から矛盾なく動くこと', function () {
            const c = open('zrm');
            const e = c.engine;
            pose(c, stepOf(c, 'rewind'), 0.6, 2);
            assert(e.setReelWinding('rtr', 'sleeve') === true && e.state.stepIndex === 0 && e.state.stepElapsed === 0 && e.state.cycleCount === 0, '途中の切替で最初へ戻りません');
            e.startRollChange();
            for (let i = 0; i < 20; i++) e.update(0.2);
            assert(e.setReelWinding('rtr', 'gripper') === true && e.state.mode === 'rolling', '組替中の切替で圧延へ戻りません');
            for (let i = 0; i < 60; i++) e.setReelWinding(i % 2 ? 'ltr' : 'rtr', i % 3 ? 'sleeve' : 'gripper');
            [3, 5, 7].forEach(function (n) {
                assert(e.setPassCount(n) === true, 'パス数を変えられません');
                const w = e.state.winding;
                assert(e.state.steps.some(function (s) { return s.type === 'rewind'; }) === (w.rtr === 'gripper'), 'パス数を変えると方式が失われました');
            });
            e.setPassCount(5);
            close(c);
        });

        runCase('E-50', '想定外(V10長時間)', '全方式を連続で回しても（粗い刻みで2周、細かい刻みで1周）、姿勢に不正な数値が出ないこと', function () {
            const c = open('zrm');
            METHODS.forEach(function (m, k) {
                winding(c.engine, m);
                c.engine.setPlaying(true);
                let n = 0;
                const goal = k % 2 ? 1 : 2;
                while (c.engine.state.cycleCount < goal && n < 9000) {
                    c.engine.update(k % 2 ? 0.1 : 0.25);
                    if (n % 100 === 0) c.root.traverse(function (o) { assert(isFinite(o.position.x + o.position.y + o.position.z + o.rotation.z + o.scale.x), '不正な姿勢: ' + (o.name || o.userData.equipmentId)); });
                    n++;
                }
                assert(c.engine.state.cycleCount === goal, m.join('/') + ': ' + goal + '周できません');
                c.engine.setPlaying(false);
            });
            close(c);
        });

        runCase('E-51', '想定外(V10ドアの単独操作)', '安全ドアへ範囲外・不正な値を与えても0〜1に収まり、旋回中は手動でも開かないこと', function () {
            const c = open('pltcm');
            const e = c.engine;
            const d = c.model.carouselDoors.state;
            pose(c, stepOf(c, 'steady_and_prep2'), 0.5);
            [5, -3, 1e9].forEach(function (v) {
                e.setManualOverride('trCarDoor', v);
                e.setManualOverride('trWrapperDoor', v);
                assert(d.car >= 0 && d.car <= 1 && d.wrapper >= 0 && d.wrapper <= 1, 'ドア開度が範囲外です: ' + d.car + ',' + d.wrapper);
            });
            [NaN, Infinity, 'abc', {}, undefined].forEach(function (v) {
                e.setManualOverride('trCarDoor', v);
                assert(isFinite(d.car) && isFinite(d.wrapper), 'ドア開度が数値ではありません');
            });
            pose(c, stepOf(c, 'inspect_wb_exit_crane'), 0.16);
            e.setManualOverride('trCarDoor', 1);
            e.setManualOverride('trWrapperDoor', 1);
            assert(d.car < 0.002 && d.wrapper < 0.002, '旋回中にドアが開きました: ' + d.car + ',' + d.wrapper);
            e.clearManualOverrides();
            close(c);
        });

        runCase('E-52', '想定外(V10小径コイルの台車)', '左コイルカーへ0・負・巨大・不正な半径を渡しても、コイル芯が床下や無限大にならないこと', function () {
            const c = open('zrm');
            const car = c.model.entryAndReels.leftCoilCar;
            const L = c.Z.ZRM_LAYOUT;
            [0, -1, NaN, Infinity, 99, 'x', null, undefined, 0.35, L.COIL_R].forEach(function (r) {
                [[0, 0], [1, 1], [-5, 9], [NaN, NaN]].forEach(function (p) {
                    const q = car.setPose(p[0], p[1], r, false);
                    assert(isFinite(q.x + q.coilY + q.z) && q.coilY > -1 && q.coilY < 2, '台車の姿勢が不正です r=' + String(r) + ' ' + JSON.stringify(q));
                });
            });
            const q = car.setPose(1, 1, 0.38, false);
            assert(Math.abs(q.coilY - L.TR_Y) < 0.01, '小コイルの芯がリールの高さに合いません: ' + q.coilY);
            close(c);
        });
    };
})(window);
