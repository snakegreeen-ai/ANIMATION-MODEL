/**
 * V33 追加テスト：PLTCMの板破断の後、コイルカー側の途中のコイルを先に払い出し、ベルトラッパー側のリールへ巻き付けること
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV33Tests = function (runCase, assert, getApp) {
        const withLine = function (fn) {
            const a = getApp();
            const c = { win: a.win, app: a.app, Z: a.win.ZRM, T: a.win.THREE, e: a.app.pltcmEngine, m: a.app.pltcmModel, L: a.win.ZRM.PLTCM_LAYOUT };
            c.key = function () { return c.e.state.mode === 'strip_break' ? c.e.stripBreak.phase().key : ''; };
            c.until = function (key, dt) { let n = 0; while (c.e.state.mode === 'strip_break' && c.key() !== key && n++ < 5000) c.e.update(dt || 0.05); assert(c.key() === key || !key, key + ' へ進みません'); };
            c.begin = function (kind, step) { c.e.reset(); c.e.jumpToStep(step); c.e.update(1); assert(c.e.startStripBreak(kind), '始まりません'); };
            const at = function (o) { const v = new c.T.Vector3(); o.updateWorldMatrix(true, false); return v.setFromMatrixPosition(o.matrixWorld); };
            /** 出側の姿勢。比べやすいように数と位置で返す */
            c.pose = function () {
                const m = c.m;
                const s = m.getCarouselState();
                const path = m.getBreakPath();
                return {
                    coil: new c.T.Vector3(path.reel.c[0], path.reel.c[1], path.reel.r), belt: s.belt, tip: s.tip,
                    car: at(m.exitCar.table), carCoil: at(m.exitCarCoil.group), hook: at(m.exitCrane.hook), craneCoil: at(m.exitCrane.coil.group),
                    agv: at(m.carrier.group), agvShown: m.carrier.group.visible, r: m.trCoils.map(function (x) { return x.getRadius(); }),
                    carR: m.exitCarCoil.getRadius(), craneOn: m.exitCrane.coil.group.visible, craneR: m.exitCrane.coil.getRadius(), agvR: m.carrier.coil.getRadius()
                };
            };
            try { a.app.switchLine('pltcm'); fn(c); } finally { c.e.setSpeedMultiplier(1); c.e.reset(); c.e.setPlaying(false); a.app.switchLine('zrm'); a.app.uiCtrl.goView('overview'); a.app.sceneMgr.update(5); }
        };
        const KINDS = ['high', 'low'];

        runCase('N-273', '正常系(V33 途中のコイルの払い出しと、ラッパー側への巻き付け)', '破断の後、コイルカー側のコイルを払い出してから、新しい先端がベルトラッパー側のリールへ届き、ラッパーが抱え込んで巻き付けること', function () {
            withLine(function (c) {
                KINDS.forEach(function (k) {
                    c.begin(k, 4);
                    const r0 = c.pose().r[0];
                    assert(Math.abs(c.pose().coil.x - c.L.EXIT_X) < 0.02 && r0 > 0.4, k + ': コイルカー側で巻き取り中ではありません');
                    c.until('eject');
                    assert(Math.abs(c.pose().r[0] - r0) < 1e-6, k + ': 払い出す前のコイルの太さが変わりました');
                    let out = false;
                    while (c.key() === 'eject') { c.e.update(0.05); const p = c.pose(); if (p.carR > 0 && p.carCoil.z > 3) out = Math.abs(p.carR - r0) < 1e-6; }
                    assert(out, k + ': コイルカーがコイルを抜き出していません');
                    assert(c.key() === 'thread' && c.pose().r[0] === 0 && c.pose().r[1] === 0, k + ': 払い出しが終わる前に通板を始めました');
                    while (c.key() === 'thread') {
                        const p = c.pose();
                        assert(p.r[0] === 0 && Math.abs(p.coil.x - c.L.WIND_X) < 0.02, k + ': 行き先がベルトラッパー側ではありません：' + p.coil.x);
                        assert(p.belt > 0.99, k + ': ラッパーが抱え込んでいません');
                        c.e.update(0.05);
                    }
                    const mesh = c.m.stripBreak.getMeshes().up;
                    const a = mesh.geometry.attributes.position;
                    let far = -Infinity;
                    for (let i = 0; i < a.count; i++) far = Math.max(far, a.getX(i));
                    assert(Math.abs(far - c.L.WIND_X) < 0.45, k + ': 板の先端がラッパー側のリールに届いていません：' + far);
                    c.until('turn');
                    const q = c.pose();
                    assert(q.r[0] + q.r[1] > 0.27 && q.belt < 0.01, k + ': 巻き付いた後に、ラッパーが下がっていません：' + q.belt);
                });
            });
        });

        runCase('N-274', '正常系(V33 動きのつながり)', '払い出しから運転の続きまで、コイル・コイルカー・クレーン・台車が飛ばずに動き、終わりの姿勢が中断した工程とそろうこと', function () {
            withLine(function (c) {
                const LIMIT = { coil: 0.16, car: 0.16, hook: 0.32, belt: 0.16, tip: 0.16 };
                [['high', 3], ['low', 7], ['high', 2]].forEach(function (q) {
                    const name = q.join(' ');
                    c.begin(q[0], q[1]);
                    c.until('eject');
                    let a = c.pose();
                    let n = 0;
                    while (n++ < 3000) {
                        const key = c.key();
                        const on = c.e.state.mode === 'strip_break';
                        c.e.update(0.05);
                        const b = c.pose();
                        // 行き先のリールは、払い出しの始めにラッパー側へ替わる
                        Object.keys(LIMIT).forEach(function (k) {
                            const d = b[k].distanceTo ? b[k].distanceTo(a[k]) : Math.abs(b[k] - a[k]);
                            assert(d <= LIMIT[k] || (k === 'coil' && key === 'eject' && n < 4), name + ': ' + k + ' が飛びました（' + key + '）：' + d.toFixed(3));
                        });
                        if (a.agvShown && b.agvShown) assert(a.agv.distanceTo(b.agv) < 0.6, name + ': 台車が飛びました（' + key + '）');
                        // 受け渡し：コイルカー → クレーン → 台車
                        if (a.carR > 0 && !b.carR) assert(b.craneOn && a.carCoil.distanceTo(b.craneCoil) < 0.06, name + ': クレーンへの受け渡しがずれました：' + a.carCoil.distanceTo(b.craneCoil));
                        if (a.craneOn && !b.craneOn) {
                            const v = new c.T.Vector3();
                            c.m.carrier.coil.group.updateWorldMatrix(true, false);
                            v.setFromMatrixPosition(c.m.carrier.coil.group.matrixWorld);
                            assert(b.agvR > 0 && v.distanceTo(a.craneCoil) < 0.06, name + ': 台車への受け渡しがずれました：' + v.distanceTo(a.craneCoil));
                        }
                        if (!on) break;
                        a = b;
                    }
                    assert(c.e.state.mode === 'rolling' && c.pose().r[0] > 0.4 && c.pose().r[1] === 0, name + ': 元の巻き取りへ戻りません');
                    assert(Math.abs(c.pose().craneR - c.L.COIL_R) < 1e-6, name + ': クレーンのコイルの大きさが戻りません');
                });
            });
        });

        runCase('N-275', '正常系(V33 インターロックと視点)', 'コイルが通る間はコイルカー側の扉が開き、公転はコイルカーが離れてから始まり、段階に合わせて視点が払い出し・巻き付けへ寄ること', function () {
            withLine(function (c) {
                c.begin('high', 4);
                const stages = [];
                let turned = 0;
                while (c.e.state.mode === 'strip_break') {
                    const p = c.pose();
                    const s = c.e.stripBreak.viewStage();
                    if (stages[stages.length - 1] !== s) { stages.push(s); const v = c.e.stripBreak.getView(); assert(v && v.pos.length === 3 && v.target.length === 3, '視点がありません：' + s); }
                    if (p.carR > 0 && Math.abs(p.carCoil.z - 2) < 0.6) assert(c.m.carouselDoors.state.car > 0.99, '扉が閉じたまま、コイルが通りました');
                    const ang = c.m.getCarouselState().angle;
                    if (c.key() === 'turn' && ang > 0.01 && ang < 0.99) { turned += 1; assert(c.m.isCarouselFree() && p.belt === 0 && p.tip === 0, '公転の条件がそろっていません'); }
                    c.e.update(0.1);
                }
                assert(stages.join() === '0,1,2,3,4', '視点の順が違います：' + stages);
                assert(turned > 10, '公転していません');
            });
        });

        runCase('E-176', '想定外(V33 どの工程で押しても)', 'どの工程・2本目のコイル・単発運転で押しても、必ずコイルカー側で巻き取り中、ラッパー側は空で待機の姿勢から始まること', function () {
            withLine(function (c) {
                [0, 1].forEach(function (cyc) {
                    for (let i = 0; i < c.e.state.steps.length; i++) {
                        [0.02, 0.5, 0.95].forEach(function (k) {
                            c.e.reset();
                            c.e.setContinuousRepeat(cyc === 0);
                            if (i > 1) c.e.state.cycleCount = cyc;
                            c.e.jumpToStep(i);
                            c.e.state.stepElapsed = c.e.state.steps[i].durationSec * k;
                            c.e.setPlaying(true);
                            c.e.update(0.01);
                            const name = [cyc, i, k].join(' ');
                            assert(c.e.startStripBreak('high'), name + ': 始まりません');
                            const p = c.pose();
                            const g = c.m.getCarouselState();
                            assert(g.angle === 1 && p.belt === 1 && p.tip === 1 && p.r[0] > 0.3 && p.r[1] === 0 && p.carR === 0 && !p.craneOn, name + ': 始まりの姿勢が違います：' + JSON.stringify([g.angle, p.belt, p.tip, p.r, p.carR, p.craneOn]));
                        });
                    }
                });
                c.e.setContinuousRepeat(true);
            });
        });

        runCase('E-177', '想定外(V33 途中での割込み)', '払い出し・巻き付け・公転の途中で、工程を移る・最初から・ロール組替をしても、細いコイルや造形が残らないこと', function () {
            withLine(function (c) {
                ['eject', 'thread', 'resume', 'turn'].forEach(function (key) {
                    [function () { c.e.jumpToStep(4); }, function () { c.e.reset(); }, function () { c.e.startRollChange(); }].forEach(function (act, n) {
                        c.begin('high', 4);
                        c.until(key);
                        for (let i = 0; i < 70; i++) c.e.update(0.05);
                        act();
                        c.e.setPlaying(true);
                        c.e.update(0.05);
                        const p = c.pose();
                        const name = key + ' ' + n;
                        assert(c.e.state.mode !== 'strip_break' && !c.m.stripBreak.group.visible && !c.e.state.breakReel, name + ': 片付きません');
                        if (n < 2) assert(p.r[0] > 0 && p.r[1] === 0 && !p.craneOn && p.carR === 0 && Math.abs(p.craneR - c.L.COIL_R) < 1e-6, name + ': 姿勢が戻りません');
                    });
                });
            });
        });

        runCase('E-178', '想定外(V33 コイルカーへ壊れた半径)', 'コイルの半径に NaN・負の値・無限大・文字・巨大な値を渡しても、満巻として扱い、位置が壊れないこと', function () {
            withLine(function (c) {
                const y0 = c.m.setExitCarPose(0, 0.5, 1);
                [NaN, -1, 0, Infinity, 'x', null, undefined, {}, 99].forEach(function (r) {
                    const y = c.m.setExitCarPose(0, 0.5, 1, r);
                    assert(Math.abs(y - y0) < 1e-6 && isFinite(c.m.exitLiftFor(1.15, r)), '壊れた半径を受け付けました：' + r);
                    c.m.setCarrierPose(1, 0, true, 1, r);
                    assert(isFinite(c.m.carrier.coil.group.position.y), '台車のコイルの位置が壊れました：' + r);
                    c.m.exitCrane.setPose(83, 0.5, true, 0, r);
                    assert(isFinite(c.m.exitCrane.hook.position.y) && c.m.exitCrane.hook.position.y > 0.5, 'フックの高さが壊れました：' + r);
                });
                const s = c.m.setExitCarPose(0, 0, 1, 0.45);
                assert(Math.abs(s - c.L.EXIT_Y) < 1e-6, '細いコイルの芯が、リールの芯に合いません：' + s);
            });
        });

        runCase('E-179', '想定外(V33 大きな時間・10倍速・連続した破断)', '大きな時間、10倍速、続けて2回の破断でも、すべての段階を終えて運転へ戻ること', function () {
            withLine(function (c) {
                c.begin('high', 4);
                c.e.setSpeedMultiplier(10);
                for (let k = 0; k < 2; k++) {
                    let n = 0;
                    while (c.e.state.mode === 'strip_break' && n++ < 3000) c.e.update(5);
                    assert(c.e.state.mode === 'rolling' && c.pose().r[0] > 0.3, '終わりません：' + k);
                    if (k === 0) assert(c.e.startStripBreak('low'), '2回目が始まりません');
                }
                [NaN, -1, Infinity, 'x'].forEach(function (d) { c.e.startStripBreak('high'); c.e.update(d); assert(isFinite(c.e.state.breakElapsed), '壊れた時間を受け付けました'); });
            });
        });

        runCase('E-180', '想定外(V33 段階の並び)', '知らない種類は高速として、知らないラインは空として返し、ZRMの段階は9つのまま変わらないこと', function () {
            withLine(function (c) {
                const S = c.Z.STRIP_BREAK;
                ['x', '', null, undefined, 5, {}, '__proto__'].forEach(function (k) { assert(S.planOf('pltcm', k) === S.planOf('pltcm', 'high'), '種類の扱いが違います：' + k); });
                ['x', null, undefined, '__proto__'].forEach(function (l) { assert(S.planOf(l, 'high') === undefined, 'ラインの扱いが違います：' + l); });
                KINDS.forEach(function (k) {
                    assert(S.planOf('zrm', k).PHASES.length === 9 && S.planOf('zrm', k).TOTAL === S.KINDS[k].TOTAL, 'ZRMの段階が変わりました');
                    assert(S.planOf('pltcm', k).PHASES.map(function (p) { return p.key; }).join() === 'snap,stop,hold,check,cut,clear,roll,eject,thread,resume,turn', 'PLTCMの順が違います');
                    S.planOf('pltcm', k).PHASES.forEach(function (p) { assert(p.sec > 0 && p.name && p.text.length > 30, '説明が足りません：' + p.key); });
                });
            });
        });
    };
})(window);
