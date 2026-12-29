/**
 * V28 追加テスト：隠したラインの計算を止めること、熱延の仕上圧延機を主役にした視点
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV28Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];
        const MILL = ['hsm_f1', 'hsm_f4', 'hsm_f7', 'hsm_finish_wr', 'hsm_finish_agc'];

        runCase('N-250', '正常系(V28 隠したラインの計算)', '1コマの位置の計算が、表示中のラインだけで行われること（設定値ではなく、実際の呼び出しを数える）', function () {
            const app = getApp().app;
            const T = getApp().win.THREE;
            const scene = app.sceneMgr.scene;
            LINES.forEach(function (l) { app.switchLine(l); });
            try {
                LINES.forEach(function (line) {
                    app.switchLine(line);
                    const roots = scene.children.filter(function (c) { return /_Root$/.test(c.name); });
                    assert(roots.length === LINES.length, 'ラインの数が違います：' + roots.length);
                    const count = {};
                    roots.forEach(function (r) {
                        count[r.name] = 0;
                        r.updateMatrixWorld = function (f) { count[r.name] += 1; return T.Group.prototype.updateMatrixWorld.call(r, f); };
                    });
                    try { for (let i = 0; i < 3; i++) scene.updateMatrixWorld(); } finally { roots.forEach(function (r) { delete r.updateMatrixWorld; }); }
                    roots.forEach(function (r) { assert(count[r.name] === (r.visible ? 3 : 0), line + ' 表示中に、' + r.name + ' を' + count[r.name] + '回計算しました'); });
                });
            } finally { app.switchLine('zrm'); app.simEngine.setPlaying(false); }
        });

        runCase('N-251', '正常系(V28 仕上圧延機の視点)', '仕上圧延の間は圧延機を主役に映し、どの場面にも説明があり、カメラが設備に埋まらないこと', function () {
            const a = getApp();
            const app = a.app;
            const Z = a.win.ZRM;
            const T = a.win.THREE;
            app.switchLine('hsm');
            const e = app.hsmEngine;
            const box = a.win.document.getElementById('toggle-follow');
            try {
                e.reset();
                ['thread', 'coil'].forEach(function (t) {
                    Z.focusShots.step('hsm', t, 0).forEach(function (s) { assert(s.name && s.say && s.say.length > 8, t + ' に、説明の無い場面があります：' + s.id); });
                });
                e.jumpToStep(e.state.steps.findIndex(function (s) { return s.type === 'thread'; }));
                if (!box.checked) box.click();
                e.setPlaying(true);
                const ray = new T.Raycaster();
                const cam = app.sceneMgr.camera.position;
                const target = app.sceneMgr.controls.target;
                let rolling = 0;
                let onMill = 0;
                let was = null;
                for (let i = 0; i < 4000 && ['thread', 'coil'].indexOf(e.state.steps[e.state.stepIndex].type) >= 0; i++) {
                    e.update(0.05);
                    app.uiCtrl.updateFollow(0.05);
                    app.sceneMgr.update(0.05);
                    if (i % 4 === 0) app.uiCtrl.updateUI();
                    const f = app.uiCtrl.focus.getState();
                    const mill = MILL.indexOf(f.id) >= 0;
                    if (app.hsmModel.finish.sprays.some(function (s) { return s.visible; })) { rolling += 1; if (mill) onMill += 1; }
                    if (!mill || !f.settled || f.id === was) continue;
                    was = f.id;
                    assert(f.see && f.see.xray, f.id + ' で、ハウジングを透かしていません');
                    assert(target.y >= 1.5, f.id + ' で、板の高さを見ています：' + target.y);
                    // 目の前（1.5 m以内）を、透けない物がふさいでいない
                    app.sceneMgr.scene.updateMatrixWorld();
                    ray.set(cam.clone(), target.clone().sub(cam).normalize());
                    ray.near = 0;
                    ray.far = 1.5;
                    const list = [];
                    app.hsmModel.root.traverseVisible(function (m) { if (m.isMesh && !m.isInstancedMesh && !Array.isArray(m.material) && !m.material.transparent) list.push(m); });
                    const hit = ray.intersectObjects(list, false)[0];
                    assert(!hit, f.id + ' の目の前を、' + (hit && (hit.object.userData.equipmentId || hit.object.name)) + ' がふさいでいます');
                }
                assert(rolling > 0 && onMill / rolling > 0.6, '圧延中に圧延機を映す割合が足りません：' + (onMill / rolling).toFixed(2));
            } finally {
                if (box.checked) box.click();
                app.uiCtrl.focus.stop();
                e.reset();
                e.setPlaying(false);
                app.switchLine('zrm');
                app.simEngine.setPlaying(false);
                app.uiCtrl.goView('overview');
                app.sceneMgr.update(5);
            }
        });
    };
})(window);
