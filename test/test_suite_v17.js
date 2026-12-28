/**
 * V17 追加テスト：視点の操作（拡大・回転・移動・歩く・戻る）、速い当たり判定、材質の共有、操作中の軽量化、
 * カローゼルの割込みと単独動作の入力検査
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    const LINES = ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'];

    global.runV17Tests = function (runCase, assert, getApp, meshesOf) {
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const e = line === 'zrm' ? c.app.simEngine : c.app[line + 'Engine'];
            e.reset();
            e.setPlaying(false);
            const sm = c.app.sceneMgr;
            sm.update(5);
            const el = sm.renderer.domElement;
            return { win: c.win, doc: c.win.document, app: c.app, Z: c.win.ZRM, T: c.win.THREE, e: e, sm: sm, el: el, ctl: sm.controls, cam: sm.camera, im: c.app.interactionMgr, tools: c.app.uiCtrl.viewTools, rect: el.getBoundingClientRect() };
        }
        function close(c) { c.tools.setWalk(false); c.im.selectEquipment(null, false); c.e.reset(); c.app.uiCtrl.goView('overview'); c.sm.update(5); settle(c); c.app.switchLine('zrm'); c.sm.update(5); }
        function run(c, sec, fps) { const n = Math.round(sec * (fps || 60)); for (let i = 0; i < n; i++) c.sm.update(1 / (fps || 60)); }
        function settle(c) { run(c, 1.5); }
        function send(c, type, x, y, o) {
            const Ev = type === 'wheel' ? c.win.WheelEvent : c.win.PointerEvent;
            c.el.dispatchEvent(new Ev(type, Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, pointerId: 1 }, o || {})));
        }
        const at = function (c, fx, fy) { return [c.rect.left + c.rect.width * fx, c.rect.top + c.rect.height * fy]; };
        function screen(c, p) {
            c.cam.updateMatrixWorld(true);
            const v = p.clone().project(c.cam);
            return [c.rect.left + (v.x + 1) / 2 * c.rect.width, c.rect.top + (1 - v.y) / 2 * c.rect.height];
        }
        const px = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
        /** 機器のある画面上の位置と、その場所の座標を探す */
        function grab(c) {
            for (let i = 0; i < 81; i++) {
                const q = at(c, 0.3 + 0.05 * (i % 9), 0.3 + 0.05 * Math.floor(i / 9));
                const h = c.im.hitAt(q[0], q[1]);
                if (!h || h.object.userData.pickBlock) continue;
                const r = new c.T.Raycaster();
                r.setFromCamera({ x: (q[0] - c.rect.left) / c.rect.width * 2 - 1, y: 1 - (q[1] - c.rect.top) / c.rect.height * 2 }, c.cam);
                return { x: q[0], y: q[1], id: h.object.userData.equipmentId, point: r.ray.at(h.distance, new c.T.Vector3()), distance: h.distance };
            }
            throw new Error('画面に機器がありません');
        }
        function drag(c, x0, y0, dx, dy, o) {
            send(c, 'pointerdown', x0, y0, o);
            for (let i = 1; i <= 20; i++) { send(c, 'pointermove', x0 + dx * i / 20, y0 + dy * i / 20, o); c.sm.update(1 / 60); }
            send(c, 'pointerup', x0 + dx, y0 + dy, o);
        }
        const finite = function (c) { return c.cam.position.toArray().concat(c.ctl.target.toArray(), c.cam.quaternion.toArray()).every(isFinite); };

        // ============================================================
        // 正常系
        // ============================================================
        runCase('N-131', '正常系(V17 拡大)', 'ホイールで、カーソルの指す場所を画面の同じ位置に保ったまま、なめらかに近づくこと', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                const g = grab(c);
                const d0 = c.cam.position.distanceTo(g.point);
                for (let i = 0; i < 4; i++) send(c, 'wheel', g.x, g.y, { deltaY: -100 });
                c.sm.update(1 / 60);
                const first = d0 - c.cam.position.distanceTo(g.point);
                settle(c);
                const all = d0 - c.cam.position.distanceTo(g.point);
                assert(all > d0 * 0.2, line + ' で近づきません: ' + d0.toFixed(1) + ' → ' + (d0 - all).toFixed(1));
                assert(first > 0 && first < all * 0.4, line + ' の拡大が1コマで飛びます: ' + (first / all).toFixed(2));
                assert(px(screen(c, g.point), [g.x, g.y]) < 2, line + ' でカーソルの場所がずれます: ' + px(screen(c, g.point), [g.x, g.y]).toFixed(1) + 'px');
                close(c);
            });
        });

        runCase('N-132', '正常系(V17 コマ数)', '毎秒60コマでも20コマでも、同じ操作で同じ視点に、同じ速さで着くこと', function () {
            const c = open('pltcm');
            const pos = c.cam.position.toArray();
            const tgt = c.ctl.target.toArray();
            const one = function (fps, sec) {
                c.cam.position.fromArray(pos); c.ctl.target.fromArray(tgt); c.ctl.stop(); c.sm.update(0);
                const q = at(c, 0.5, 0.5);
                send(c, 'pointerdown', q[0], q[1]);
                send(c, 'pointermove', q[0] + 5, q[1]);
                send(c, 'pointermove', q[0] + 125, q[1] - 20);
                run(c, sec, fps);
                const p = c.cam.position.clone();
                send(c, 'pointerup', q[0] + 125, q[1] - 20);
                settle(c);
                return [p, c.cam.position.clone()];
            };
            const a = one(60, 0.1);
            const b = one(20, 0.1);
            const moved = a[1].distanceTo(new c.T.Vector3().fromArray(pos));
            assert(moved > 1, '回りません');
            assert(a[0].distanceTo(b[0]) < moved * 0.03 && a[1].distanceTo(b[1]) < moved * 0.01, 'コマ数で動きが変わります: ' + a[0].distanceTo(b[0]).toFixed(3));
            assert(a[0].distanceTo(a[1]) < moved * 0.25, '0.1秒たっても追いつきません');
            close(c);
        });

        runCase('N-133', '正常系(V17 回転)', '左ドラッグで、つかんだ場所を画面の同じ位置に保って回り、床の下へ潜らないこと', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                const g = grab(c);
                const before = c.cam.position.clone();
                drag(c, g.x, g.y, 140, 0);
                settle(c);
                assert(before.distanceTo(c.cam.position) > 2, line + ' で回りません');
                assert(px(screen(c, g.point), [g.x, g.y]) < 2, line + ' で回転の中心がずれます: ' + px(screen(c, g.point), [g.x, g.y]).toFixed(1) + 'px');
                assert(Math.abs(c.cam.position.distanceTo(g.point) - g.distance) < 0.02, line + ' で距離が変わりました');
                drag(c, g.x, g.y, 0, -1200);
                settle(c);
                assert(c.cam.position.y > 0.2 && finite(c), line + ' で床の下へ潜りました: ' + c.cam.position.y.toFixed(2));
                close(c);
            });
        });

        runCase('N-134', '正常系(V17 移動)', '右ドラッグ・中ボタン・Shift＋左ドラッグで、カーソルと同じ向きへ、つかんだ物の遠近によらず同じ量だけ動くこと', function () {
            const c = open('hsm');
            const got = [];
            [{ button: 2 }, { button: 1 }, { button: 0, shiftKey: true }].forEach(function (o) {
                c.app.uiCtrl.goView('overview'); c.sm.update(5);
                const g = grab(c);
                drag(c, g.x, g.y, 90, 40, o);
                settle(c);
                const s = screen(c, g.point);
                assert(s[0] - g.x > 40 && s[1] - g.y > 15, 'カーソルと同じ向きに動きません: ' + s.join() + ' / ボタン' + o.button);
                got.push(c.cam.position.clone());
            });
            assert(got[0].distanceTo(got[1]) < 1e-6 && got[0].distanceTo(got[2]) < 1e-6, 'ボタンによって動く量が違います');
            close(c);
        });

        runCase('N-135', '正常系(V17 クリック)', 'クリックは選択だけ、ダブルクリックで近づき、ドラッグでは選ばないこと', function () {
            const c = open('pltcm');
            const g = grab(c);
            const p0 = c.cam.position.clone();
            const click = function () { send(c, 'pointerdown', g.x, g.y); send(c, 'pointerup', g.x, g.y); };
            click();
            c.sm.update(5); settle(c);
            assert(c.im.getSelectedId() === g.id, '選ばれません: ' + g.id);
            assert(p0.distanceTo(c.cam.position) < 1e-6, 'クリックだけで視点が動きました');
            click();                                    // 1回目と合わせてダブルクリックになる
            const eq = c.Z.PLTCM_EQUIPMENT_MAP[g.id];
            c.sm.update(5);
            assert(new c.T.Vector3().fromArray(eq.cameraPos).distanceTo(c.cam.position) < 0.01, 'ダブルクリックで近づきません');
            c.im.selectEquipment(null, false);
            c.app.uiCtrl.goView('overview'); c.sm.update(5);
            // 出て戻るドラッグ（最後の位置だけ見るとクリックに見える）
            send(c, 'pointerdown', g.x, g.y);
            send(c, 'pointermove', g.x + 40, g.y);
            send(c, 'pointermove', g.x, g.y);
            send(c, 'pointerup', g.x, g.y);
            assert(c.im.getSelectedId() === null, 'ドラッグで機器を選びました');
            send(c, 'pointerdown', g.x, g.y, { button: 2 });
            send(c, 'pointerup', g.x, g.y, { button: 2 });
            assert(c.im.getSelectedId() === null, '右クリックで機器を選びました');
            close(c);
        });

        runCase('N-136', '正常系(V17 前の視点)', '視点を続けて移した後、1つずつ前の視点と透過の状態へ戻ること', function () {
            const c = open('pltcm');
            const V = c.Z.PLTCM_CAMERA_PRESETS;
            const back = c.doc.getElementById('btn-view-back');
            assert(back.disabled && c.tools.depth() === 0, 'ラインを開いた直後から戻れます');
            c.app.uiCtrl.goView('entry_looper');         // 床が透ける視点
            c.app.uiCtrl.goView('tcm_6hi');              // 移動の途中で次へ移る
            c.sm.update(5);
            assert(!back.disabled && !c.im.getFloor1Transparent(), '戻るボタンが使えません');
            back.click(); c.sm.update(5);
            assert(new c.T.Vector3().fromArray(V.entry_looper.pos).distanceTo(c.cam.position) < 0.01, '1つ前へ戻りません');
            assert(c.im.getFloor1Transparent(), '床の透過が戻りません');
            back.click(); c.sm.update(5);
            assert(new c.T.Vector3().fromArray(V.overview.pos).distanceTo(c.cam.position) < 0.01 && !c.im.getFloor1Transparent(), '2つ前へ戻りません');
            close(c);
        });

        runCase('N-137', '正常系(V17 歩く視点)', '目の高さに立ち、WASDキーで床に沿って歩き、Escで終わること', function () {
            const c = open('pltcm');
            const key = function (type, code, k, o) { c.doc.body.dispatchEvent(new c.win.KeyboardEvent(type, Object.assign({ code: code, key: k, bubbles: true, cancelable: true }, o || {}))); };
            c.doc.getElementById('btn-walk').click();
            c.sm.update(5); settle(c);
            assert(c.tools.isWalking() && Math.abs(c.cam.position.y - c.ctl.EYE) < 0.01, '目の高さに立ちません: ' + c.cam.position.y);
            const p = c.cam.position.clone();
            const f = c.ctl.target.clone().sub(p).setY(0).normalize();
            key('keydown', 'KeyW', 'w'); run(c, 1); key('keyup', 'KeyW', 'w'); settle(c);
            const d = c.cam.position.clone().sub(p);
            assert(d.dot(f) > 1.5 && d.dot(f) < 4 && Math.abs(d.y) < 1e-6, '前へ歩きません: ' + d.dot(f).toFixed(2));
            assert(!c.app.uiCtrl.isWeldFollow(), 'Wキーで溶接点の追従が始まりました');
            const q = at(c, 0.5, 0.5);
            const s = c.cam.position.clone();
            const y = c.ctl.target.y;
            drag(c, q[0], q[1], 80, 60); settle(c);
            assert(s.distanceTo(c.cam.position) < 1e-6 && Math.abs(c.ctl.target.y - y) > 0.1, '見回す間に立つ位置が動きました');
            key('keydown', 'Escape', 'Escape');
            assert(!c.tools.isWalking(), 'Escで終わりません');
            const e = c.cam.position.clone();
            key('keydown', 'KeyD', 'd'); run(c, 0.5); key('keyup', 'KeyD', 'd');
            assert(e.distanceTo(c.cam.position) < 1e-6, '終わった後も歩きます');
            // キーでも、歩く視点・戻る・拡大縮小ができる
            key('keydown', 'KeyV', 'v'); c.sm.update(5);
            assert(c.tools.isWalking(), 'Vキーで歩けません');
            key('keydown', 'KeyV', 'v');
            const n = c.tools.depth();
            key('keydown', 'KeyB', 'b'); c.sm.update(5); settle(c);
            assert(!c.tools.isWalking() && c.tools.depth() < n, 'Bキーで戻りません');
            // 目の前に機械が無い所で確かめる（近い物の手前では、近づく側だけが止まるため）
            c.app.uiCtrl.goView('overview'); c.sm.update(5); settle(c);
            const from = c.cam.position.clone();
            const f0 = c.cam.getWorldDirection(new c.T.Vector3());
            key('keydown', 'Semicolon', '+', { shiftKey: true }); settle(c);
            const go = c.cam.position.clone().sub(from);
            key('keydown', 'Minus', '-'); settle(c);
            assert(go.dot(f0) > 0.5 && c.cam.position.distanceTo(from) < go.length() * 0.05, '＋－キーで拡大・縮小できません: ' + [go.dot(f0), c.cam.position.distanceTo(from)].map(function (v) { return v.toFixed(2); }));
            close(c);
        });

        runCase('N-138', '正常系(V17 当たり判定)', '速い当たり判定が、Three.js の判定と5ラインすべてで一致すること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                const list = [];
                c.sm.scene.traverseVisible(function (o) { if (o.isMesh && o.userData.equipmentId && !o.userData.noPick) list.push(o); });
                c.sm.scene.updateMatrixWorld(true);
                c.cam.updateMatrixWorld(true);
                const r = new c.T.Raycaster();
                let hits = 0;
                for (let i = 0; i < 25; i++) {
                    r.setFromCamera({ x: -0.6 + 0.3 * (i % 5), y: -0.6 + 0.3 * Math.floor(i / 5) }, c.cam);
                    const want = r.intersectObjects(list, false)[0];
                    const got = c.Z.pickNearest(r, list, function () { return true; });
                    assert(Boolean(want) === Boolean(got), line + ' で当たりの有無が違います #' + i);
                    if (!want) continue;
                    hits++;
                    assert(Math.abs(want.distance - got.distance) < 2e-3, line + ' で距離が違います #' + i + ': ' + want.distance.toFixed(4) + ' / ' + got.distance.toFixed(4));
                }
                assert(hits >= 3, line + ' で当たりが少なすぎます: ' + hits);
                close(c);
            });
        });

        runCase('N-139', '正常系(V17 材質の共有)', '材質の数を抑え、機器を選んで解除すると全部品の見た目が元へ戻ること', function () {
            LINES.forEach(function (line) {
                const c = open(line);
                c.im.setHousingTransparent(false);
                const list = [];
                c.sm.scene.traverseVisible(function (o) { if (o.isMesh && o.userData.equipmentId && !Array.isArray(o.material)) list.push(o); });
                const look = function () { return list.map(function (o) { const m = o.material; return [m.color ? m.color.getHex() : 0, m.emissive ? m.emissive.getHex() : 0, m.emissiveIntensity, m.opacity, m.transparent, m.depthWrite].join(); }); };
                const kinds = new Set(list.map(function (o) { return o.material; })).size;
                assert(kinds < list.length * 0.45, line + ' の材質が多すぎます: ' + kinds + ' / ' + list.length);
                const before = look();
                const id = c.im.getIndexedEquipmentIds().filter(function (k) { return list.some(function (o) { return o.userData.equipmentId === k && o.material.emissive && !o.userData.noTint && !o.userData.selfLit && k !== 'mill_housing'; }); })[3];
                c.im.selectEquipment(id, false);
                const own = list.filter(function (o) { return o.userData.equipmentId === id && o.material.emissive && !o.userData.noTint && !o.userData.selfLit; });
                const rest = list.filter(function (o) { return o.userData.equipmentId !== id && !o.userData.noDim && o.userData.equipmentId !== 'mill_housing'; });
                assert(own.every(function (o) { return o.material.emissive.getHex() === 0x0ea5e9; }), line + ' で選んだ機器が強調されません');
                assert(rest.filter(function (o) { return o.material.opacity < 0.5; }).length > rest.length * 0.95, line + ' でほかの機器が薄くなりません');
                c.im.selectEquipment(null, false);
                c.im.setHousingTransparent(false);      // ミル内の機器を選ぶと自動で透けるため、試験の前の状態へ戻す
                const bad = look().filter(function (s, i) { return s !== before[i]; }).length;
                assert(bad === 0, line + ' で元へ戻らない部品があります: ' + bad);
                close(c);
            });
        });

        runCase('N-140', '正常系(V17 操作中の軽量化)', '視点を動かす間だけ、コマ数が足りない時に軽くし、止めると選んだ画質へ戻ること', function () {
            const c = open('hsm');
            const p = c.sm.pipeline;
            const was = p.getQuality();
            p.setQuality('standard', true);
            const ratio = c.sm.renderer.getPixelRatio();
            for (let i = 0; i < 40; i++) p.trackMotion(0.012, true);
            assert(!p.isLite(), 'コマ数が足りているのに軽くしました');
            for (let i = 0; i < 40; i++) p.trackMotion(0.034, false);
            assert(!p.isLite(), '止まっているのに軽くしました');
            for (let i = 0; i < 10; i++) p.trackMotion(0.034, true);
            assert(p.isLite() && c.sm.renderer.getPixelRatio() <= ratio && p.getMinPartPx() > 3, '軽くなりません');
            assert(p.trackMotion(0.034, false) === true && !p.isLite() && c.sm.renderer.getPixelRatio() === ratio, '元の画質へ戻りません');
            assert(p.getQuality() === 'standard', '選んだ画質が変わりました');
            p.setQuality(was, true);
            close(c);
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-91', '想定外(V17 不正な操作量)', '極端な値・不正な値のホイールやドラッグでも、視点が壊れず工場の範囲に収まること', function () {
            const c = open('steel');
            [NaN, Infinity, -Infinity, 'x', null, undefined, {}].forEach(function (v) { assert(c.ctl.zoomBy(v) === false, '不正な拡大量を受理しました'); });
            const q = at(c, 0.5, 0.5);
            [1e9, -1e9, 0].forEach(function (v) { for (let i = 0; i < 30; i++) { send(c, 'wheel', q[0], q[1], { deltaY: v }); c.sm.update(0.05); } settle(c); assert(finite(c), '視点の値が不正です'); });
            for (let i = 0; i < 12; i++) drag(c, q[0], q[1], (i % 2 ? 1 : -1) * 9000, 7000, { button: 2 });
            settle(c);
            const t = c.ctl.target;
            assert(finite(c) && Math.abs(t.x) <= 140.01 && t.y >= -9.01 && t.y <= 45.01 && Math.abs(t.z) <= 75.01, '工場から離れすぎました: ' + t.toArray().map(function (v) { return v.toFixed(0); }));
            assert(c.cam.position.distanceTo(t) <= c.ctl.maxDistance * 1.6, '遠ざかりすぎました');
            [NaN, -1, Infinity, null].forEach(function (dt) { c.ctl.update(dt); });
            assert(finite(c), '不正な時間で壊れました');
            close(c);
        });

        runCase('E-92', '想定外(V17 操作の中断)', 'ドラッグの途中で中断・視点の切替・2本目の指が入っても、動き続けたり固まったりしないこと', function () {
            const c = open('zrm');
            const q = at(c, 0.5, 0.5);
            send(c, 'pointerdown', q[0], q[1]);
            send(c, 'pointermove', q[0] + 60, q[1]);
            send(c, 'pointercancel', q[0] + 60, q[1]);
            settle(c);
            const p = c.cam.position.clone();
            send(c, 'pointermove', q[0] + 300, q[1]);
            settle(c);
            assert(p.distanceTo(c.cam.position) < 1e-6 && !c.ctl.isMoving(), '中断後も動きます');
            send(c, 'pointerdown', q[0], q[1]);
            send(c, 'pointermove', q[0] + 60, q[1]);
            c.app.uiCtrl.goView('front');
            send(c, 'pointerup', q[0] + 60, q[1]);
            c.sm.update(5); settle(c);
            assert(new c.T.Vector3().fromArray(c.Z.CAMERA_PRESETS.front.pos).distanceTo(c.cam.position) < 0.01, '選んだ視点へ着きません');
            // 2本指：広げると近づく
            const d = c.cam.position.distanceTo(c.ctl.target);
            send(c, 'pointerdown', q[0] - 40, q[1], { pointerId: 11, pointerType: 'touch' });
            send(c, 'pointerdown', q[0] + 40, q[1], { pointerId: 12, pointerType: 'touch' });
            const d1 = c.cam.position.distanceTo(c.ctl.target);
            for (let i = 1; i <= 10; i++) { send(c, 'pointermove', q[0] - 40 - i * 4, q[1], { pointerId: 11 }); send(c, 'pointermove', q[0] + 40 + i * 4, q[1], { pointerId: 12 }); c.sm.update(1 / 60); }
            send(c, 'pointerup', q[0] - 80, q[1], { pointerId: 11 });
            send(c, 'pointerup', q[0] + 80, q[1], { pointerId: 12 });
            settle(c);
            assert(isFinite(d) && c.cam.position.distanceTo(c.ctl.target) < d1 * 0.8 && !c.ctl.isMoving(), '2本指で近づきません');
            assert(c.im.getSelectedId() === null, '2本指の操作で機器を選びました');
            close(c);
        });

        runCase('E-93', '想定外(V17 単独動作の入力)', '存在しない項目・数値でない値を断り、範囲外の値は範囲に収めること', function () {
            ['zrm', 'pltcm'].forEach(function (line) {
                const c = open(line);
                ['nonexistentKey', '__proto__', 'constructor', 'toString', '', null, 5, {}].forEach(function (k) { assert(c.e.setManualOverride(k, 1) === false, line + ' で受け付けました: ' + String(k)); });
                const list = line === 'zrm' ? c.Z.EQUIPMENT_LIST : c.Z.PLTCM_EQUIPMENT_LIST;
                list.forEach(function (q) {
                    (q.actions || []).forEach(function (a) {
                        [NaN, Infinity, 'x', null, '', true].forEach(function (v) { assert(c.e.setManualOverride(a.key, v) === false, a.key + ' が不正な値を受け付けました: ' + String(v)); });
                        if (a.key === 'housingType') return;
                        assert(c.e.setManualOverride(a.key, 1e6) === true && c.e.state.manualOverrides[a.key] >= a.max && c.e.state.manualOverrides[a.key] < 1e5, a.key + ' が範囲に収まりません');
                        c.e.clearManualOverrides();
                    });
                });
                close(c);
            });
        });

        runCase('E-94', '想定外(V17 カローゼルの割込み)', 'コイルカーが塞いでいる間は手動で回らず、下げると回り、途中で塞がれてもその場で止まること', function () {
            const c = open('pltcm');
            const m = c.app.pltcmModel;
            const angle = function () { return m.getCarouselState().angle; };
            const a0 = angle();
            c.e.setManualOverride('exitCarLift', 1);
            [0.2, 0.4, 0.6, 0.8, 1].forEach(function (v) { c.e.setManualOverride('carouselAngle', v); assert(angle() === a0, '塞がれたまま回りました: 指令' + v + ' → ' + angle()); });
            c.e.setManualOverride('carouselAngle', 0.5);
            c.e.setManualOverride('exitCarLift', 0);
            assert(Math.abs(angle() - 0.5) < 1e-9, '下げても回りません: ' + angle());
            c.e.setManualOverride('exitCarLift', 1);
            c.e.setManualOverride('carouselAngle', 0.9);
            assert(Math.abs(angle() - 0.5) < 1e-9, '途中で塞がれた時に動きました: ' + angle());
            c.e.clearManualOverrides();
            assert(angle() === a0, '自動運転の姿勢へ戻りません');
            close(c);
        });

        runCase('E-95', '想定外(V17 戻る操作の限界)', '戻る先が無い時・ラインを替えた後・何度も移した後でも、別のラインの視点へ飛ばないこと', function () {
            const c = open('hsm');
            const p = c.cam.position.clone();
            assert(c.tools.back() === false, '戻る先が無いのに戻りました');
            c.sm.update(5);
            assert(p.distanceTo(c.cam.position) < 1e-6, '視点が動きました');
            const keys = Object.keys(c.Z.HSM_CAMERA_PRESETS);
            for (let i = 0; i < 100; i++) c.app.uiCtrl.goView(keys[i % keys.length]);
            assert(c.tools.depth() <= 30, '記録が増え続けます: ' + c.tools.depth());
            c.app.switchLine('steel');
            assert(c.tools.depth() === 0 && c.tools.back() === false, '別のラインの視点が残りました');
            close(c);
        });

        runCase('E-96', '想定外(V17 当たり判定の異常な部品)', '空の部品・大きさ0の部品・隠した部品が混ざっても、判定が止まらないこと', function () {
            const c = open('zrm');
            const T = c.T;
            const mat = new T.MeshBasicMaterial();
            const mk = function (geo, z) { const m = new T.Mesh(geo, mat); m.position.z = z; m.updateMatrixWorld(true); return m; };
            const empty = mk(new T.BufferGeometry(), -1);
            const zero = mk(new T.BoxGeometry(1, 1, 1), -2); zero.scale.set(0, 0, 0); zero.updateMatrixWorld(true);
            const hidden = mk(new T.BoxGeometry(1, 1, 1), -3); hidden.visible = false;
            const back = mk(new T.PlaneGeometry(2, 2), -4); back.rotation.y = Math.PI; back.updateMatrixWorld(true);   // 裏向き
            const flip = mk(new T.BoxGeometry(1, 1, 1), -6); flip.scale.set(-1, 1, 1); flip.updateMatrixWorld(true);
            const ok = mk(new T.SphereGeometry(1, 32, 24), -9);
            const r = new T.Raycaster(new T.Vector3(0.1, 0.1, 0), new T.Vector3(0, 0, -1));
            const yes = function () { return true; };
            assert(c.Z.pickNearest(r, [], yes) === null, '空の一覧で当たりました');
            const all = [empty, zero, hidden, back, ok];
            const h = c.Z.pickNearest(r, all, yes);
            assert(h && h.object === ok && Math.abs(h.distance - r.intersectObject(ok)[0].distance) < 1e-4, '正しい部品に当たりません');
            const f = c.Z.pickNearest(r, all.concat(flip), yes);
            assert(f && f.object === flip && Math.abs(f.distance - r.intersectObject(flip)[0].distance) < 1e-4, '反転した部品の判定が違います');
            // 形を変えた後は、新しい形で判定する
            const g = ok.geometry.attributes.position;
            for (let i = 0; i < g.count; i++) g.setX(i, g.getX(i) + 50);
            g.needsUpdate = true;
            ok.geometry.computeBoundingSphere();
            assert(c.Z.pickNearest(r, [ok], yes) === null, '古い形のまま判定しました');
            assert(c.im.hitAt(NaN, 1) === null, '不正な位置で当たりました');
            close(c);
        });
    };
})(window);
