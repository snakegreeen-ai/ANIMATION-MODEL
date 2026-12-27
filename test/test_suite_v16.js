/**
 * V16 追加テスト：熱延・製銑製鋼を実物写真と見比べて作り込んだ部分
 * 圧延機の歩廊・縦配管・床、軸受ふた、送風支管、転炉の耐熱壁、二次冷却室、塗装色
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV16Tests = function (runCase, assert, getApp, meshesOf) {
        const NEW_IDS = { hsm: ['hsm_mill_gallery', 'hsm_rough_gallery'], steel: ['steel_bof_enclosure', 'steel_cc_chamber'] };
        const BAD = [NaN, Infinity, -Infinity, -9, 1e9, 'x', null, undefined, {}, []];
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = c.app[line + 'Engine'];
            e.reset();
            e.setPlaying(false);
            const m = c.app[line + 'Model'];
            return { win: c.win, app: c.app, Z: c.win.ZRM, T: c.win.THREE, e: e, m: m, root: m.root };
        }
        function close(c) { c.e.reset(); c.app.switchLine('zrm'); }
        function pose(c, type, t) {
            const s = c.e.state;
            const i = s.steps.findIndex(function (q) { return q.type === type; });
            assert(i >= 0, '工程がありません: ' + type);
            s.stepIndex = i;
            s.stepElapsed = s.steps[i].durationSec * t;
            c.e.clearManualOverrides();
        }
        const shown = function (m) { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; };
        /** 機器の頂点を1つずつ調べる（見えている部品だけ）。fn(x, y, z) */
        function eachVertex(c, id, fn) {
            c.root.updateMatrixWorld(true);
            const v = new c.T.Vector3();
            meshesOf(c.root, id).filter(shown).forEach(function (m) {
                const p = m.geometry.attributes.position;
                for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); fn(v.x, v.y, v.z); }
            });
        }
        function range(c, id, pick) {
            const r = { n: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
            eachVertex(c, id, function (x, y, z) {
                if (pick && !pick(x, y, z)) return;
                r.n++;
                [x, y, z].forEach(function (q, k) { r.min[k] = Math.min(r.min[k], q); r.max[k] = Math.max(r.max[k], q); });
            });
            return r;
        }
        const meshCount = function (root) { let n = 0; root.traverse(function (o) { if (o.isMesh) n++; }); return n; };

        // ============================================================
        // 正常系
        // ============================================================
        runCase('N-124', '正常系(V16 追加設備)', '追加した4項目に解説・3Dモデル・視点が揃い、位置の値がすべて有限であること', function () {
            Object.keys(NEW_IDS).forEach(function (line) {
                const c = open(line);
                const map = c.Z[line.toUpperCase() + '_EQUIPMENT_MAP'];
                NEW_IDS[line].forEach(function (id) {
                    const q = map[id];
                    assert(q && q.name && q.description.length > 30 && q.specs.length >= 3, id + ' の解説がありません');
                    const r = range(c, id);
                    assert(r.n > 100 && r.min.concat(r.max).every(isFinite), id + ' の3Dモデルがありません');
                });
                assert(NEW_IDS[line].every(function (id) { return c.Z.V16_EQUIPMENT_IDS.indexOf(id) >= 0; }), '追加設備の一覧と合いません');
                close(c);
            });
        });

        runCase('N-125', '正常系(V16 仕上の歩廊)', '歩廊がF1からF7まで続き、階段が床から歩廊まで届くこと', function () {
            const c = open('hsm');
            const F = c.Z.HSM_MILL_DRESS.finish;
            const X = c.Z.HSM_LAYOUT.STAND_X;
            const hit = {};
            const deck = [];
            eachVertex(c, 'hsm_mill_gallery', function (x, y, z) { if (Math.abs(y - F.y) < 0.03 && z > F.z0 - 0.05) { deck.push(x); hit[Math.round(x * 2)] = true; } });
            assert(Math.min.apply(null, deck) <= X[0] - F.half + 0.05 && Math.max.apply(null, deck) >= X[6] + F.half - 0.05, '歩廊が端まで届いていません');
            const xs = deck.sort(function (a, b) { return a - b; });
            for (let i = 1; i < xs.length; i++) assert(xs[i] - xs[i - 1] < F.half * 2 + 0.1, '歩廊が途切れています: ' + xs[i - 1].toFixed(2));
            const foot = range(c, 'hsm_mill_gallery', function (x) { return x < X[0] - F.half - 0.3; });
            assert(foot.n > 0 && foot.min[1] < 0.2 && foot.max[1] > F.y - 0.5, '階段が床と歩廊をつないでいません');
            close(c);
        });

        runCase('N-126', '正常系(V16 組替の通り道)', 'ロール組替の全行程で、組替装置とロールが歩廊・縦配管に触れないこと', function () {
            const c = open('hsm');
            const X = c.Z.HSM_LAYOUT.STAND_X;
            const near = function (x) { return Math.min.apply(null, X.map(function (q) { return Math.abs(x - q); })); };
            // 軸受箱（半幅0.51）が通る幅の中で、歩廊側の最も低い位置
            const low = range(c, 'hsm_mill_gallery', function (x, y, z) { return z > 1.62 && near(x) < 0.60; });
            assert(low.n > 0, '歩廊がありません');
            assert(c.e.startRollChange() !== false, '組替を始められません');
            let top = 0;
            let used = 0;
            for (let i = 0; i < 600 && c.e.state.mode === 'roll_change'; i++) {
                c.e.update(0.4);
                if (i % 8) continue;
                used++;
                const r = range(c, 'hsm_roll_changer', function (x, y, z) { return z > 1.55 && z < 2.75 && near(x) < 0.60; });
                if (r.n) top = Math.max(top, r.max[1]);
            }
            assert(c.e.state.mode !== 'roll_change' && used > 5, '組替が終わりません');
            assert(top > 0.5 && top < low.min[1], '組替のロールが歩廊に当たります: ' + top.toFixed(2) + ' / ' + low.min[1].toFixed(2));
            close(c);
        });

        runCase('N-127', '正常系(V16 送風支管)', '送風支管が18本あり、炉内を見せる正面の切欠きをふさがないこと', function () {
            const c = open('steel');
            const B = c.Z.STEEL_LAYOUT.BF;
            const mats = { airPipe: 1, galvSteel: 1, castIron: 1, brass: 1, darkSteel: 1 };
            Object.keys(mats).forEach(function (k) { mats[k] = new c.T.MeshBasicMaterial(); });
            const g = c.Z.buildTuyereStocks(mats, { n: 18, gap: 1.0, rMain: 3.0, yMain: 5.05, rNeck: 2.7, yTuyere: B.tuyereY, rShell: 1.92, rInner: 1.62 });
            let balls = 0;
            g.traverse(function (o) { if (o.isMesh && o.geometry.type === 'SphereGeometry') balls++; });
            assert(balls === 18, '本数が違います: ' + balls);
            let front = 0;
            eachVertex(c, 'steel_bf_tuyere', function (x, y, z) { const a = Math.atan2(x - B.x, z - B.z); if (Math.abs(a) < 0.72 && Math.hypot(x - B.x, z - B.z) > 1.0) front++; });
            assert(front === 0, '切欠きの正面に管があります: ' + front);
            close(c);
        });

        runCase('N-128', '正常系(V16 転炉の耐熱壁)', '装入・吹錬・出鋼のどの傾きでも、炉体が耐熱壁に触れないこと', function () {
            const c = open('steel');
            const wall = range(c, 'steel_bof_enclosure', function (x, y) { return y > 3.9; });
            [['bof_charge', 0.1], ['bof_charge', 0.4], ['bof_charge', 0.8], ['blow', 0.5], ['bof_tap', 0.2], ['bof_tap', 0.5], ['bof_tap', 0.9]].forEach(function (q) {
                pose(c, q[0], q[1]);
                const r = range(c, 'steel_bof');
                assert(r.n > 0 && r.min[2] > wall.max[2] + 0.3, q[0] + ' で炉体と壁が近すぎます');
            });
            close(c);
        });

        runCase('N-129', '正常系(V16 二次冷却室)', '鋳片が出口フードの開口を通り、水平部の壁が奥の運転室の視界をふさがないこと', function () {
            const c = open('steel');
            const C = c.Z.STEEL_LAYOUT.CC;
            const block = range(c, 'steel_cc_chamber', function (x, y, z) { return x > 39.2 && Math.abs(z) < C.slabW / 2 + 0.1 && y > 0.3 && y < C.axisY + C.slabT / 2 + 0.1; });
            assert(block.n === 0, 'フードが鋳片の通り道をふさいでいます: ' + block.n);
            // 運転室の窓際の目の高さから、鋳片の奥の縁を見る線より、壁も排気管も低いこと
            const P = c.Z.STEEL_LAYOUT.PULPITS.cc;
            const eye = { y: P.y + 1.5, z: P.z + 1.2 };
            const edge = { y: C.axisY + C.slabT / 2, z: -C.slabW / 2 };
            let over = 0;
            let n = 0;
            eachVertex(c, 'steel_cc_chamber', function (x, y, z) {
                if (x < 34.6 || x > 39.0 || z > -3.0) return;
                n++;
                if (y > edge.y + (eye.y - edge.y) * (edge.z - z) / (edge.z - eye.z)) over++;
            });
            assert(n > 50 && over === 0, '運転室から鋳片が見えません: ' + over + ' / ' + n);
            close(c);
        });

        runCase('N-130', '正常系(V16 塗装と描画負荷)', '熱間ラインだけが煤けた色になり、描画部品数が2,300以内に収まること', function () {
            const base = getApp();
            const P = base.win.ZRM.LINE_PAINTS;
            assert(P.steel && P.hsm && P.steel.frameBlue[0] !== P.zrm.frameBlue, '製銑・製鋼の塗装がありません');
            ['hsm', 'steel'].forEach(function (line) {
                const c = open(line);
                const n = meshCount(c.root);
                assert(n <= 2300, line + ' の描画部品数が上限を超えています: ' + n);
                let red = 0;
                c.root.traverse(function (o) { if (o.isMesh && line === 'hsm' && o.material && o.material.color && o.material.color.getHexString() === 'c0694c') red++; });
                assert(red === 0, '赤い床が残っています');
                close(c);
            });
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-85', '想定外(V16 塗装の異常値)', '材質の一覧が無い・欠けている・型が違う場合でも例外を出さないこと', function () {
            const c = open('steel');
            [null, undefined, 0, 'x', NaN].forEach(function (v) { assert(c.Z.applyHotPaints(v) === null, '不正な一覧を受理しました: ' + String(v)); });
            const odd = { plantSteel: {}, castIron: null, vesselRed: new c.T.MeshBasicMaterial() };
            assert(c.Z.applyHotPaints(odd) === odd && c.Z.applyHotPaints({}) !== null, '欠けた一覧で失敗しました');
            close(c);
        });

        runCase('E-86', '想定外(V16 支管の本数)', '送風支管の本数に不正な値を渡しても、2〜40本に収まり位置が有限であること', function () {
            const c = open('steel');
            const mat = new c.T.MeshBasicMaterial();
            const mats = { airPipe: mat, galvSteel: mat, castIron: mat, brass: mat, darkSteel: mat };
            BAD.concat([0, 1, 2.7]).forEach(function (n) {
                const g = c.Z.buildTuyereStocks(mats, { n: n, gap: 1.0, rMain: 3.0, yMain: 5.05, rNeck: 2.7, yTuyere: 3.95, rShell: 1.92, rInner: 1.62 });
                let balls = 0;
                g.updateMatrixWorld(true);
                g.traverse(function (o) { if (!o.isMesh) return; if (o.geometry.type === 'SphereGeometry') balls++; assert(o.matrixWorld.elements.every(isFinite), '位置が不正です: ' + String(n)); });
                assert(balls >= 2 && balls <= 40, '本数が範囲外です: ' + String(n) + ' → ' + balls);
            });
            close(c);
        });

        runCase('E-87', '想定外(V16 透過の連打)', 'ハウジング透過を不正な値も含めて繰り返しても、歩廊が元の濃さへ戻り、ほかの設備を巻き込まないこと', function () {
            const c = open('hsm');
            const own = meshesOf(c.root, 'hsm_mill_gallery');
            const other = meshesOf(c.root, 'hsm_rough_gallery');
            const before = other.map(function (m) { return m.material.opacity; });
            for (let i = 0; i < 6; i++) BAD.forEach(function (v) { c.m.setHousingTransparent(v); });
            c.m.setHousingTransparent(true);
            assert(own.length > 0 && own.every(function (m) { return m.material.opacity < 0.5; }), '歩廊が透けません');
            assert(other.every(function (m, i) { return m.material.opacity === before[i]; }), '粗圧延の歩廊まで変わりました');
            c.m.setHousingTransparent(false);
            assert(own.every(function (m) { return m.material.opacity === 1 && m.material.depthWrite; }), '元に戻りません');
            close(c);
        });

        runCase('E-88', '想定外(V16 ラインの連続切替)', '熱延と製銑・製鋼を素早く切り替えても、部品が増えず色も変わらないこと', function () {
            const c = getApp();
            const state = function () { return ['hsm', 'steel'].map(function (l) { c.app.switchLine(l); return meshCount(c.app[l + 'Model'].root) + ':' + meshesOf(c.app[l + 'Model'].root, NEW_IDS[l][0]).map(function (m) { return m.material.color.getHexString(); }).join(','); }).join('|'); };
            const a = state();
            for (let i = 0; i < 8; i++) c.app.switchLine(['zrm', 'hsm', 'steel', 'cgl', 'no_such_line', 'hsm', 'pltcm', 'steel'][i]);
            assert(state() === a, '切替の繰り返しで部品数か色が変わりました');
            c.app.switchLine('zrm');
        });

        runCase('E-89', '想定外(V16 組替中の割込み)', 'ロール組替の途中で工程を飛ばしても、組替装置が待機位置へ戻り、圧延を続けられること', function () {
            const c = open('hsm');
            c.e.startRollChange();
            for (let i = 0; i < 30; i++) c.e.update(0.5);
            assert(c.e.state.mode === 'roll_change', '組替が始まっていません');
            assert(c.e.jumpToStep(NaN) === false && c.e.jumpToStep(999) === false, '不正な工程番号を受理しました');
            c.e.jumpToStep(5);
            c.e.setPlaying(true);
            for (let i = 0; i < 10; i++) c.e.update(0.1);
            assert(c.e.state.mode !== 'roll_change' && c.e.state.stepIndex === 5, '圧延へ戻りません');
            const r = range(c, 'hsm_roll_changer', function (x, y, z) { return z < 1.4 && y > 0.3; });
            assert(r.n === 0, '組替のロールがスタンドの中に残っています: ' + r.n);
            close(c);
        });

        runCase('E-90', '想定外(V16 画質の切替)', '不正な画質名を含めて切り替えても、追加した設備の形が壊れないこと', function () {
            const c = open('hsm');
            const p = c.app.sceneMgr.pipeline;
            const was = p.getQuality();
            const a = range(c, 'hsm_mill_gallery').n;
            Object.keys(c.Z.RENDER_QUALITY_PRESETS).concat(['', '__proto__', null, 9]).forEach(function (q) { p.setQuality(q, true); });
            assert(c.Z.RENDER_QUALITY_PRESETS[p.getQuality()], '画質が不正な値になりました');
            p.setQuality(was, true);
            assert(range(c, 'hsm_mill_gallery').n === a, '切替で歩廊の形が変わりました');
            close(c);
        });
    };
})(window);
