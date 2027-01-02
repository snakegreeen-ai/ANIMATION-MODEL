/**
 * V38 追加テスト：マンドレルの先を下から支える先端支持（くぼみ）、カローゼルのコイルカー側の先端支持、ページの読み直しの記録
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV38Tests = function (runCase, assert, getApp) {
        const ENGINES = { zrm: 'simEngine', pltcm: 'pltcmEngine', cgl: 'cglEngine' };
        const withLine = function (line, fn) {
            const a = getApp();
            a.app.switchLine(line);
            const e = a.app[ENGINES[line]];
            try { e.reset(); e.setPlaying(false); fn({ win: a.win, Z: a.win.ZRM, app: a.app, e: e }); } finally {
                e.clearManualOverrides();
                e.reset();
                e.setPlaying(false);
                a.app.switchLine('zrm');
            }
        };
        /** 先端支持の部品 node の全頂点を、reel の軸からの距離 d と、world 座標で渡す */
        const eachVertex = function (win, node, fn) {
            const v = new win.THREE.Vector3();
            node.updateWorldMatrix(true, true);
            node.traverse(function (o) {
                if (!o.isMesh) return;
                const p = o.geometry.attributes.position;
                for (let i = 0; i < p.count; i++) fn(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
            });
        };
        /** ライン内の先端支持：[名前, 支持, 芯のx, 芯のy, コイル半径] */
        const supportsOf = function (c, line) {
            const L = c.Z[line.toUpperCase() + '_LAYOUT'];
            const m = c.app.models;
            if (line === 'zrm') {
                // ZRM は水平に装着する形（zrmOutboardBuilder.js）
                return [['POR', m.entryAndReels.porReel, L.POR_X], ['LTR', m.entryAndReels.ltrReel, L.LTR_X], ['RTR', m.entryAndReels.rtrReel, L.RTR_X]]
                    .map(function (r) { return { name: 'ZRM ' + r[0], s: r[1].outboard, x: r[2], y: r[0] === 'POR' ? L.REEL_Y : L.TR_Y || L.REEL_Y }; });
            }
            const t = c.app.pltcmModel;
            return t ? [{ name: '巻取側', s: t.tipSupports.wind, x: L.WIND_X, y: L.WIND_Y }, { name: 'コイルカー側', s: t.tipSupports.exit, x: L.EXIT_X, y: L.EXIT_Y }] : [];
        };

        runCase('N-298', '正常系(V38 先端支持)', '先端支持のくぼみが、閉じると軸の下側に触れて上は開き、開閉の途中で軸に食い込まないこと', function () {
            const a = getApp();
            const Z = a.win.ZRM;
            const mats = Z.createMaterials();
            [[1.05, -1, 0, undefined, undefined], [1.05, 1, 0, 1.0, undefined], [2.61, -1, 0, undefined, undefined], [0.36, -1, 0, 1.55, 1.10], [0.80, -1, 0.45, undefined, undefined], [1.25, 1, 0, 1.55, 1.26]].forEach(function (q) {
                const R = 0.107;
                const s = Z.createOutboardSupport(mats, q[0], q[1], q[2], q[3], q[4], R);
                const name = '高さ' + q[0] + ' 向き' + q[1];
                for (let k = 0; k <= 40; k++) {
                    s.setOpen(k / 40);
                    let near = Infinity;
                    let top = -Infinity;
                    let low = Infinity;
                    eachVertex(a.win, s.ram, function (v) {
                        if (v.z > 0.05) return;                 // 軸のある所（受けの幅）だけを見る
                        const d = Math.hypot(v.x, v.y - q[0]);
                        near = Math.min(near, d);
                        if (d < R + 0.03) { top = Math.max(top, v.y - q[0]); low = Math.min(low, v.y - q[0]); }
                    });
                    assert(near > R, name + '：開度' + (k / 40) + ' で受けが軸に食い込みます（' + near.toFixed(3) + '）');
                    if (k === 0) {
                        assert(near < R + 0.012, name + '：閉じても軸に触れません（' + near.toFixed(3) + '）');
                        assert(low < -R * 0.95, name + '：軸の真下を受けていません');
                        assert(top < 0, name + '：軸の芯より上までおおっています（上が開いた形ではない）：' + top.toFixed(3));
                    }
                }
                s.setOpen(1);
                let far = Infinity;
                eachVertex(a.win, s.ram, function (v) { far = Math.min(far, Math.hypot(v.x, v.y - q[0])); });
                assert(far > R + 0.3, name + '：開いても、受けがリールの正面に残ります：' + far.toFixed(2));
            });
        });

        runCase('N-299', '正常系(V38 先端支持)', 'PLTCM カローゼルの両側で、受けが軸の先と同じ場所・同じ太さで合うこと', function () {
            ['pltcm'].forEach(function (line) {
                withLine(line, function (c) {
                    const list = supportsOf(c, line);
                    assert(list.length === 2, line + ' の先端支持が見つかりません');
                    list.forEach(function (t) {
                        t.s.setOpen(0);
                        let near = Infinity;
                        eachVertex(c.win, t.s.ram, function (v) { if (v.z < 0.95) near = Math.min(near, Math.hypot(v.x - t.x, v.y - t.y)); });
                        assert(Math.abs(near - t.s.cup.r) < 0.004, t.name + '：受けの芯が軸の芯と違います：' + near.toFixed(3));
                    });
                });
            });
        });

        /** PLTCM の切断〜公転を細かく進め、毎回の姿勢を渡す */
        const watchExit = function (c, fn) {
            const e = c.e;
            const m = c.app.pltcmModel;
            e.jumpToStep(e.state.steps.findIndex(function (s) { return s.type === 'rotary_shear_carousel'; }));
            e.setPlaying(true);
            for (let i = 0; i < 900; i++) {
                e.update(0.05);
                const type = e.state.steps[e.state.stepIndex].type;
                if (type !== 'rotary_shear_carousel' && type !== 'inspect_wb_exit_crane') break;
                fn(m, m.getCarouselState(), type);
            }
        };

        runCase('N-300', '正常系(V38 先端支持)', 'コイルカー側の先端支持が、巻取り中は支え、コイルカーが受けた後に開いてから軸を縮め、公転の後に新しい側を支えること', function () {
            withLine('pltcm', function (c) {
                let first = null;
                let opened = false;
                let again = false;
                let moved = false;
                watchExit(c, function (m, s, type) {
                    const carCoil = m.exitCarCoil;
                    if (first === null) first = s.exitTip;
                    if (type === 'rotary_shear_carousel') {
                        if (s.exitTip < 0.999) opened = true;
                        else assert(!carCoil.getRadius() || carCoil.group.position.z < 0.01, '支えたままコイルを抜いています');
                        if (carCoil.getRadius() > 0 && carCoil.group.position.z > 0.02) assert(s.exitTip === 0, '先端支持が開ききる前にコイルが動きました：' + s.exitTip);
                    } else {
                        if (s.angle > 0.002 && s.angle < 0.998) { moved = true; assert(s.exitTip === 0 && s.tip === 0, '公転中に先端支持が残っています'); }
                        if (moved && s.exitTip > 0.999) again = true;
                    }
                });
                assert(first > 0.999, '巻取り中に支えていません：' + first);
                assert(opened && moved && again, '開く・公転・支え直しの流れになりません：' + [opened, moved, again].join());
            });
        });

        runCase('N-301', '正常系(V38 先端支持)', 'コイルを抜き出す時と公転する時に、コイルカー側の先端支持がコイルと軸に当たらないこと', function () {
            withLine('pltcm', function (c) {
                const L = c.Z.PLTCM_LAYOUT;
                const s = supportsOf(c, 'pltcm')[1].s;
                s.setOpen(1);
                let coil = Infinity;
                eachVertex(c.win, s.group, function (v) { coil = Math.min(coil, Math.hypot(v.x - L.EXIT_X, v.y - L.EXIT_Y)); });
                assert(coil > L.COIL_R + 0.01, '抜き出すコイルに当たります：すき間 ' + (coil - L.COIL_R).toFixed(3));
                // 公転する軸の先と、その上の満巻コイルが通る円
                let orbit = Infinity;
                eachVertex(c.win, s.group, function (v) { orbit = Math.min(orbit, Math.hypot(v.x - L.CAROUSEL_X, v.y - L.CAROUSEL_Y)); });
                assert(orbit > L.MANDREL_ORBIT + 0.15, '公転する軸の先に当たります：' + (orbit - L.MANDREL_ORBIT).toFixed(3));
            });
        });

        runCase('N-302', '正常系(V38 読み直しの記録)', '止まった記録の無い読み直しが、きっかけと見学の途中かどうかを付けて「停止の記録」に残ること', function () {
            const a = getApp();
            const S = a.win.ZRM.stopLog;
            const ls = a.win.localStorage;
            const old = ls.getItem(S.KEY);
            try {
                S.clear();
                S.add({ kind: 'reopen', how: 'reload', tour: true, line: 'pltcm', step: 3, away: 0, sec: null });
                const e = S.load()[0];
                const t = JSON.stringify(S.textOf(e));
                assert(e.kind === 'reopen' && e.how === 'reload' && e.tour === true, '記録が欠けています');
                assert(t.indexOf('再読み込み') >= 0 && t.indexOf('見学') >= 0, '表示文に出ません：' + t);
                a.win.document.getElementById('btn-stop-log').click();
                const d = a.win.document.getElementById('stoplog-dialog');
                assert(d.open && d.textContent.indexOf('止まった記録の無い読み直し') >= 0, '画面に説明がありません');
                d.close();
            } finally { if (old === null) ls.removeItem(S.KEY); else ls.setItem(S.KEY, old); }
        });

        const BAD = [NaN, Infinity, -Infinity, -5, 9, 'x', null, undefined, {}];

        runCase('N-303', '正常系(V38 先端支持)', '受けが軸の真下から、横へずれずに垂直に上がってはまること', function () {
            const a = getApp();
            const mats = a.win.ZRM.createMaterials();
            const v = new a.win.THREE.Vector3();
            [[1.05, -1, 0.76], [2.61, -1, 0.76], [0.36, -1, 1.10], [0.80, -1, 0.76], [1.25, 1, 1.26]].forEach(function (q) {
                const s = a.win.ZRM.createOutboardSupport(mats, q[0], q[1], 0, undefined, q[2], 0.107);
                const pos = function (k) { s.setOpen(k); s.group.updateMatrixWorld(true); return s.cupGroup.getWorldPosition(v).clone(); };
                const end = pos(0);
                let before = end.y;
                for (let i = 1; i <= 10; i++) {
                    const p = pos(s.part.drop * i / 10);
                    assert(Math.abs(p.x - end.x) < 1e-6 && s.arm.rotation.z === 0, '高さ' + q[0] + '：はまる時に横へずれています');
                    assert(p.y < before - 1e-4, '高さ' + q[0] + '：真下から上がっていません');
                    before = p.y;
                }
                assert(end.y - before >= 0.06 - 1e-6, '高さ' + q[0] + '：上がる量が足りません');
                // 受けの形は左右対称で、軸の真下にある
                s.setOpen(0);
                let l = 0;
                let r = 0;
                eachVertex(a.win, s.cupGroup, function (w) { l = Math.min(l, w.x); r = Math.max(r, w.x); });
                assert(Math.abs(l + r) < 0.004, '高さ' + q[0] + '：受けが軸の真下からずれています');
                eachVertex(a.win, s.group, function (w) { assert(w.y > -0.02, '高さ' + q[0] + '：部品が床にめり込みます'); });
            });
        });

        runCase('N-304', '正常系(V38 ZRMの先端支持)', '高さを変えずに水平に動き、爪を開く → 軸の向きに抜く → 横へ退く の順で、3つのリールとも軸に食い込まないこと', function () {
            withLine('zrm', function (c) {
                const JR = c.Z.createMandrel(c.Z.createMaterials(), { radius: c.Z.ZRM_LAYOUT.MANDREL_R, length: 1.45, backLen: 0.62 }).journalR;
                const v = new c.win.THREE.Vector3();
                supportsOf(c, 'zrm').forEach(function (t) {
                    const s = t.s;
                    const end = 0.725 + 0.25;                   // 軸の先のZ
                    const at = function (k) { s.setOpen(k); s.group.updateMatrixWorld(true); return s.sleeve.getWorldPosition(v).clone(); };
                    const home = at(0);
                    assert(Math.abs(home.x - t.x) < 1e-6 && Math.abs(home.y - t.y) < 1e-6, t.name + '：軸の芯と合いません');
                    for (let i = 0; i <= 50; i++) {
                        const k = i / 50;
                        const p = at(k);
                        assert(Math.abs(p.y - home.y) < 1e-9, t.name + '：上下に動いています');
                        if (k <= s.part.clamp) assert(p.distanceTo(home) < 1e-6, t.name + '：爪が開く前に抜いています');
                        if (k <= s.part.pull) assert(Math.abs(p.x - home.x) < 1e-6, t.name + '：抜き終わる前に横へ動いています');
                        else assert(s.state.pull > 0.3, t.name + '：抜き終わっていません');
                        let near = Infinity;
                        s.jaws.forEach(function (j) { eachVertex(c.win, j, function (w) { if (w.z < end) near = Math.min(near, Math.hypot(w.x - t.x, w.y - t.y)); }); });
                        assert(near > JR - 1e-4, t.name + '：開度' + k + ' で軸に食い込みます：' + near.toFixed(3));
                        if (k === 0) assert(near < JR + 0.012, t.name + '：爪が軸をつかんでいません：' + near.toFixed(3));
                    }
                });
            });
        });

        runCase('N-305', '正常系(V38 ZRMの先端支持)', '退いた時に、満巻コイルの通り道とデフレクター・PHOTO CELL・スナバーに当たらないこと', function () {
            withLine('zrm', function (c) {
                const L = c.Z.ZRM_LAYOUT;
                const B = c.win.THREE.Box3;
                // 軸受箱・架台・腕を1つずつの箱として、ほかの機器の部品の箱と重なりを調べる
                const boxes = function (node, skip) {
                    const out = [];
                    node.updateWorldMatrix(true, true);
                    node.traverse(function (o) { if (o.isMesh && !(skip && skip(o))) out.push(new B().setFromObject(o).expandByScalar(-0.004)); });
                    return out;
                };
                const other = [];
                c.app.models.root.updateMatrixWorld(true);
                c.app.models.root.traverse(function (o) { if (o.userData && /_deflector$|_snubber$|_por_photo$/.test(o.userData.equipmentId || '') && o.isMesh) other.push(o); });
                assert(other.length > 4, '比べる機器が見つかりません');
                supportsOf(c, 'zrm').forEach(function (t) {
                    t.s.setOpen(1);
                    let coil = Infinity;
                    eachVertex(c.win, t.s.group, function (w) { coil = Math.min(coil, Math.abs(w.x - t.x)); });
                    assert(coil > L.COIL_R + 0.01, t.name + '：コイルの通り道に残ります：' + coil.toFixed(3));
                    const v = new c.win.THREE.Vector3();
                    [0, 0.3, 0.6, 1].forEach(function (k) {
                        t.s.setOpen(k);
                        const mine = boxes(t.s.group);
                        other.forEach(function (o) {
                            const p = o.geometry.attributes.position;
                            for (let i = 0; i < p.count; i++) {
                                v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
                                if (v.z < 1.12) continue;           // 架台は z=1.20 より手前にある。軸のまわりの細い部分は、上の試験で見る
                                assert(!mine.some(function (b) { return b.containsPoint(v); }), t.name + '：開度' + k + ' で ' + o.userData.equipmentId + ' に当たります');
                            }
                        });
                    });
                });
            });
        });

        runCase('N-306', '正常系(V38 ZRMの先端支持)', 'スリーブが、つかんでいる間はマンドレルと一緒に回り、開いている間は回らないこと', function () {
            withLine('zrm', function (c) {
                const r = c.app.models.entryAndReels.ltrReel;
                const s = r.outboard;
                // 最初のパスは左リールが空なので、2回目の圧延で見る
                c.e.jumpToStep(c.e.state.steps.map(function (x) { return x.type; }).indexOf('rolling', c.e.state.steps.findIndex(function (x) { return x.type === 'rolling'; }) + 1));
                c.e.setPlaying(true);
                const from = r.drumGroup.rotation.z;
                for (let i = 0; i < 400 && Math.abs(r.drumGroup.rotation.z - from) <= 0.2; i++) c.e.update(0.05);
                assert(Math.abs(r.drumGroup.rotation.z - from) > 0.2, 'リールが回っていません');
                assert(Math.abs(s.sleeve.rotation.z - r.drumGroup.rotation.z) < 1e-6, 'スリーブがマンドレルと一緒に回っていません');
                c.e.setPlaying(false);
                s.setOpen(1);
                const stop = s.sleeve.rotation.z;
                r.drumGroup.rotation.z += 1;
                s.syncSpin();
                assert(s.sleeve.rotation.z === stop, '開いているのに回りました');
            });
        });

        runCase('E-207', '想定外(V38 ZRMの先端支持)', '寸法・開度・回転角に不正な値を渡しても、形と姿勢が壊れないこと', function () {
            const a = getApp();
            const Z = a.win.ZRM;
            const mats = Z.createMaterials();
            BAD.forEach(function (b) {
                const s = Z.createZrmOutboard(mats, b, b, b, typeof b === 'number' ? function () { return b; } : b);
                BAD.forEach(function (v) {
                    s.setOpen(v);
                    assert(s.state.open >= 0 && s.state.open <= 1 && isFinite(s.sleeve.rotation.z), '姿勢が壊れました：' + b + ' / ' + v);
                });
                eachVertex(a.win, s.group, function (v) { assert(isFinite(v.x + v.y + v.z), '形が壊れました：' + b); });
            });
        });

        runCase('E-208', '想定外(V38 ZRMの先端支持)', '手動操作へ不正な値を渡しても、3つのリールの先端支持が範囲に収まり、解除で閉じること', function () {
            withLine('zrm', function (c) {
                BAD.forEach(function (v) {
                    ['porOutboard', 'ltrOutboard', 'rtrOutboard'].forEach(function (k) { c.e.setManualOverride(k, v); });
                    c.e.update(0.05);
                    supportsOf(c, 'zrm').forEach(function (t) { assert(t.s.state.open >= 0 && t.s.state.open <= 1 && isFinite(t.s.head.position.x), t.name + ' が範囲を外れました：' + v); });
                });
                c.e.clearManualOverrides();
                c.e.jumpToStep(4);
                c.e.update(0.05);
                supportsOf(c, 'zrm').forEach(function (t) { assert(t.s.state.open === 0, t.name + ' が閉じません'); });
            });
        });

        runCase('E-202', '想定外(V38 先端支持)', '開度と軸の太さに不正な値を渡しても、先端支持の姿勢と形が壊れないこと', function () {
            const a = getApp();
            const Z = a.win.ZRM;
            const mats = Z.createMaterials();
            BAD.forEach(function (b) {
                const s = Z.createOutboardSupport(mats, 1.05, b, b, b, b, b);
                BAD.forEach(function (v) {
                    s.setOpen(v);
                    assert(isFinite(s.state.pull) && isFinite(s.state.angle) && s.state.open >= 0 && s.state.open <= 1, '姿勢が壊れました：' + b + ' / ' + v);
                });
                eachVertex(a.win, s.group, function (v) { assert(isFinite(v.x + v.y + v.z), '形が壊れました：' + b); });
            });
        });

        runCase('E-203', '想定外(V38 先端支持)', 'コイルカー側の先端支持へ不正な値を渡しても、0〜1に収まること', function () {
            withLine('pltcm', function (c) {
                BAD.forEach(function (v) {
                    c.e.setManualOverride('trExitTipSupport', v);
                    c.e.update(0.05);
                    const s = c.app.pltcmModel.getCarouselState();
                    const k = supportsOf(c, 'pltcm')[1].s.state.open;
                    assert(k >= 0 && k <= 1 && isFinite(s.exitTip), '範囲を外れました：' + v);
                });
            });
        });

        runCase('E-204', '想定外(V38 先端支持)', '手動で公転の途中に止めても、コイルカー側の先端支持は閉じないこと', function () {
            withLine('pltcm', function (c) {
                [0.2, 0.5, 0.8].forEach(function (angle) {
                    c.e.setManualOverride('trExitTipSupport', 1);
                    c.e.setManualOverride('carouselAngle', angle);
                    c.e.update(0.05);
                    assert(supportsOf(c, 'pltcm')[1].s.state.open === 1, '公転の途中（' + angle + '）で閉じました');
                });
            });
        });

        runCase('E-205', '想定外(V38 先端支持)', '手動でコイルカーがコイルを抜き出している時は、コイルカー側の先端支持が閉じないこと', function () {
            withLine('pltcm', function (c) {
                c.e.setManualOverride('trExitTipSupport', 1);
                c.e.setManualOverride('exitCarLift', 1);
                c.e.setManualOverride('exitCarZ', 0.2);
                c.e.update(0.05);
                assert(supportsOf(c, 'pltcm')[1].s.state.open === 1, '抜き出し中に閉じました');
            });
        });

        runCase('E-206', '想定外(V38 読み直しの記録)', '保存された記録のきっかけが不正でも、画面に出さず、記録の画面も壊れないこと', function () {
            const a = getApp();
            const S = a.win.ZRM.stopLog;
            const ls = a.win.localStorage;
            const old = ls.getItem(S.KEY);
            try {
                ['<img src=x>', '__proto__', 'constructor', 'toString', 5, null, {}, []].forEach(function (how) {
                    S.clear();
                    S.add({ kind: 'reopen', how: how, tour: 'yes', line: 'hsm', step: 1, away: 0, sec: null });
                    const e = S.load()[0];
                    assert(e && e.how === null && e.tour === false, '不正なきっかけを受け付けました：' + String(how));
                    assert(JSON.stringify(S.textOf(e)).indexOf('undefined') < 0, '表示文が壊れました：' + String(how));
                });
            } finally { if (old === null) ls.removeItem(S.KEY); else ls.setItem(S.KEY, old); }
        });
    };
})(window);
