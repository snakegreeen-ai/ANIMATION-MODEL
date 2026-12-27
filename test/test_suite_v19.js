/**
 * V19 追加テスト：ホイールと平行移動の感度（手前の機器で変わらない・拡大率に比例する・細い物で止まらない）、速さの設定
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV19Tests = function (runCase, assert, getApp) {
        const KEY = 'zrm.viewSpeed';
        function open(line, view) {
            const c = getApp();
            c.app.switchLine(line);
            const e = line === 'zrm' ? c.app.simEngine : c.app[line + 'Engine'];
            e.reset();
            e.setPlaying(false);
            const sm = c.app.sceneMgr;
            c.app.uiCtrl.goView(view || 'overview');
            sm.update(5);
            const el = sm.renderer.domElement;
            const o = { win: c.win, doc: c.win.document, app: c.app, T: c.win.THREE, e: e, sm: sm, el: el, ctl: sm.controls, cam: sm.camera, im: c.app.interactionMgr, rect: el.getBoundingClientRect() };
            settle(o);
            o.pos = o.cam.position.toArray();
            o.tgt = o.ctl.target.toArray();
            return o;
        }
        /** 部品の当たり判定を、始めの状態（実際の部品を調べる）へ戻す */
        function realPicker(c) {
            const r = new c.T.Raycaster();
            c.sm.setPicker(function (x, y) {
                const h = c.im.hitAt(x, y);
                if (!h) return null;
                r.setFromCamera(ndc(c, x, y), c.cam);
                return r.ray.at(h.distance, new c.T.Vector3());
            });
        }
        function close(c) {
            realPicker(c);
            c.ctl.setSpeed('normal');
            c.app.uiCtrl.setWeldFollow(false);
            c.im.selectEquipment(null, false);
            c.e.reset();
            home(c);
            c.app.switchLine('zrm');
            c.sm.update(5);
        }
        function settle(c) { for (let i = 0; i < 90; i++) c.sm.update(1 / 60); }
        function home(c) { c.cam.position.fromArray(c.pos); c.ctl.target.fromArray(c.tgt); c.ctl.stop(); c.sm.update(0); }
        const ndc = function (c, x, y) { return { x: (x - c.rect.left) / c.rect.width * 2 - 1, y: 1 - (y - c.rect.top) / c.rect.height * 2 }; };
        const at = function (c, fx, fy) { return [c.rect.left + c.rect.width * fx, c.rect.top + c.rect.height * fy]; };
        const moved = function (c) { return c.cam.position.distanceTo(new c.T.Vector3().fromArray(c.pos)); };
        const finite = function (c) { return c.cam.position.toArray().concat(c.ctl.target.toArray(), c.cam.quaternion.toArray()).every(isFinite); };
        function send(c, type, x, y, o) {
            const Ev = type === 'wheel' ? c.win.WheelEvent : c.win.PointerEvent;
            c.el.dispatchEvent(new Ev(type, Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, pointerId: 1 }, o || {})));
        }
        /** 決めた視点から、位置 q でホイールを n 目盛り回した時に進む距離 */
        function wheel(c, q, n) {
            home(c);
            for (let i = 0; i < Math.abs(n); i++) send(c, 'wheel', q[0], q[1], { deltaY: n < 0 ? -100 : 100 });
            settle(c);
            return moved(c);
        }
        /** 決めた視点から、位置 q を右ドラッグで dx 画素動かした時の移動距離 */
        function pan(c, q, dx) {
            home(c);
            const o = { button: 2 };
            send(c, 'pointerdown', q[0], q[1], o);
            send(c, 'pointermove', q[0] + 5, q[1], o);
            for (let i = 1; i <= 5; i++) send(c, 'pointermove', q[0] + 5 + dx * i / 5, q[1], o);
            send(c, 'pointerup', q[0] + 5 + dx, q[1], o);
            settle(c);
            return moved(c);
        }
        /** 作り物の場面。奥行き far の壁と、手前 near にある画面の一部だけの物 */
        function scene(c, far, near, inside) {
            const r = new c.T.Raycaster();
            const f = new c.T.Vector3();
            c.sm.setPicker(function (x, y) {
                r.setFromCamera(ndc(c, x, y), c.cam);
                c.cam.getWorldDirection(f);
                const go = c.cam.position.clone().sub(new c.T.Vector3().fromArray(c.pos)).dot(f);     // 近づいた分だけ手前になる
                const k = r.ray.direction.dot(f);
                const p = near && r.ray.at((near - go) / k, new c.T.Vector3());
                if (p && near > go && inside(p.clone().sub(new c.T.Vector3().fromArray(c.pos)))) return p;
                return r.ray.at((far - go) / k, new c.T.Vector3());
            });
            c.ctl.stop();
        }
        const POINTS = [[0.2, 0.3], [0.5, 0.3], [0.8, 0.3], [0.3, 0.55], [0.5, 0.5], [0.7, 0.55], [0.25, 0.75], [0.6, 0.75], [0.85, 0.7]];
        const spread = function (list) { return Math.max.apply(null, list) / Math.min.apply(null, list); };

        // ============================================================
        // 正常系
        // ============================================================
        runCase('N-150', '正常系(V19 感度)', '同じ画面なら、カーソルの下の物が近くても遠くても、ホイールと右ドラッグの移動量が同じになること', function () {
            [['zrm', 'overview'], ['pltcm', 'roll_change'], ['pltcm', 'leveler'], ['cgl', 'overview'], ['hsm', 'overview'], ['steel', 'overview']].forEach(function (v) {
                const c = open(v[0], v[1]);
                const hit = [];
                const w = [];
                const p = [];
                POINTS.forEach(function (f) {
                    const q = at(c, f[0], f[1]);
                    home(c);
                    const h = c.im.hitAt(q[0], q[1]);
                    if (h) hit.push(h.distance);
                    w.push(wheel(c, q, -1));
                    p.push(pan(c, q, 100));
                });
                const tag = v.join(' ') + ': ';
                assert(hit.length > 1 && spread(hit) > 1.1, tag + '物の遠近に差がなく、試験になりません');
                assert(w.every(function (x) { return x > 0.2; }) && spread(w) < 1.01, tag + 'ホイールの量が変わります: ' + w.map(function (x) { return x.toFixed(2); }));
                assert(p.every(function (x) { return x > 0.2; }) && spread(p) < 1.01, tag + '右ドラッグの量が変わります: ' + p.map(function (x) { return x.toFixed(2); }));
                close(c);
            });
        });

        runCase('N-151', '正常系(V19 拡大率)', '引いた画面では大きく、寄った画面では細かく動き、量が画面の奥行きに比例すること', function () {
            const c = open('pltcm');
            const q = at(c, 0.5, 0.5);
            const got = [60, 20, 6].map(function (d) { scene(c, d); return [d, wheel(c, q, -1), pan(c, q, 100), wheel(c, q, 1)]; });
            got.forEach(function (g) {
                assert(Math.abs(g[1] / g[0] - (1 - Math.exp(-0.15))) < 0.003, '近づく量が奥行きに比例しません: ' + g.join());
                assert(Math.abs(g[3] / g[0] - (Math.exp(0.15) - 1)) < 0.003, '離れる量が奥行きに比例しません: ' + g.join());
                assert(Math.abs(g[2] / g[0] - got[0][2] / got[0][0]) < 0.003, '右ドラッグの量が奥行きに比例しません: ' + g.join());
            });
            // つかんだ物がカーソルに付いてくるだけの量（V17）より大きい
            const one = 2 * 60 * Math.tan(c.cam.fov * Math.PI / 360) / c.el.clientHeight * 100;
            assert(got[0][2] > one * 1.4, '右ドラッグの感度が上がっていません: ' + got[0][2].toFixed(2) + ' / ' + one.toFixed(2));
            close(c);
        });

        runCase('N-152', '正常系(V19 手前の機器)', '画面の一部を手前の機器がふさいでも移動量がほぼ変わらず、細い物では止まらず、大きな物の手前では止まること', function () {
            const c = open('pltcm');
            const q = at(c, 0.5, 0.5);
            const f = c.cam.getWorldDirection(new c.T.Vector3());
            const right = f.clone().cross(new c.T.Vector3(0, 1, 0)).normalize();
            scene(c, 30);
            const free = [wheel(c, q, -1), pan(c, q, 100)];
            // 手前8 mに、画面中央の幅1.2 mの柱
            const post = function (half) { return function (v) { return Math.abs(v.dot(right)) < half; }; };
            scene(c, 30, 8, post(0.6));
            const block = [wheel(c, q, -1), pan(c, q, 100)];
            free.forEach(function (v, i) { assert(Math.abs(block[i] / v - 1) < 0.1, (i ? '右ドラッグ' : 'ホイール') + 'の量が、手前の機器で変わります: ' + v.toFixed(2) + ' → ' + block[i].toFixed(2)); });
            // 柱の手前 0.45 m で止まる
            assert(Math.abs(wheel(c, q, -12) - 7.55) < 0.05, '大きな機器の手前で止まりません: ' + moved(c).toFixed(2));
            // 太さ6 cmの手すりは、通り抜けて奥へ進む
            scene(c, 30, 8, post(0.03));
            assert(wheel(c, q, -12) > 15, '細い手すりで止まりました: ' + moved(c).toFixed(2));
            close(c);
        });

        runCase('N-153', '正常系(V19 速さの設定)', '「表示設定」で移動・拡大の速さを選べて、量が変わり、選んだ速さを覚えること', function () {
            const c = open('pltcm');
            const s = c.doc.getElementById('view-speed-select');
            const q = at(c, 0.5, 0.5);
            const before = c.win.localStorage.getItem(KEY);
            const got = {};
            ['slow', 'normal', 'fast'].forEach(function (v) {
                s.value = v;
                s.dispatchEvent(new c.win.Event('change', { bubbles: true }));
                got[v] = [wheel(c, q, -1), pan(c, q, 100)];
                assert(c.win.localStorage.getItem(KEY) === v, '選んだ速さを覚えていません: ' + v);
            });
            [0, 1].forEach(function (i) { assert(got.slow[i] < got.normal[i] * 0.6 && got.fast[i] > got.normal[i] * 1.6, '速さが変わりません: ' + JSON.stringify(got)); });
            s.value = 'normal';
            s.dispatchEvent(new c.win.Event('change', { bubbles: true }));
            if (before === null) c.win.localStorage.removeItem(KEY); else c.win.localStorage.setItem(KEY, before);
            close(c);
        });

        runCase('N-154', '正常系(V19 先測り)', '視点が止まっている間に画面の奥行きを測り終え、操作の始めは5点だけ調べること', function () {
            const c = open('pltcm');
            let n = 0;
            const r = new c.T.Raycaster();
            c.sm.setPicker(function (x, y) { n += 1; r.setFromCamera(ndc(c, x, y), c.cam); return r.ray.at(20, new c.T.Vector3()); });
            home(c);
            for (let i = 0; i < 40; i++) { const k = n; c.sm.update(1 / 60); assert(n - k <= 1, '1コマで何点も測っています: ' + (n - k)); }
            assert(n === 13, '測った点の数が違います: ' + n);
            n = 0;
            const q = at(c, 0.5, 0.5);
            send(c, 'wheel', q[0], q[1], { deltaY: -100 });
            assert(n === 5, '操作の始めに調べる点が多すぎます: ' + n);
            close(c);
        });

        runCase('N-155', '正常系(V19 往復)', 'ホイールで近づいた後に同じだけ離れると、5ラインとも元の位置へ戻ること', function () {
            ['zrm', 'pltcm', 'cgl', 'steel', 'hsm'].forEach(function (line) {
                const c = open(line);
                const q = at(c, 0.4, 0.55);
                home(c);
                for (let i = 0; i < 3; i++) send(c, 'wheel', q[0], q[1], { deltaY: -100 });
                settle(c);
                const m = moved(c);
                for (let i = 0; i < 3; i++) send(c, 'wheel', q[0], q[1], { deltaY: 100 });
                settle(c);
                assert(m > 1 && moved(c) < m * 0.03, line + ' で元の位置へ戻りません: 近づいた量 ' + m.toFixed(2) + ' / ずれ ' + moved(c).toFixed(2));
                close(c);
            });
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-104', '想定外(V19 速さの設定)', '不正な速さの名前や、書き換えられた保存値を受け付けず、標準の速さで動くこと', function () {
            const c = open('pltcm');
            const q = at(c, 0.5, 0.5);
            const base = wheel(c, q, -1);
            ['', 'FAST', '__proto__', 'constructor', 'toString', null, undefined, NaN, 5, {}, ['fast']].forEach(function (v) {
                assert(c.ctl.setSpeed(v) === false, '不正な速さを受理しました: ' + String(v));
            });
            assert(Math.abs(wheel(c, q, -1) - base) < 1e-6, '断った後に速さが変わりました');
            const before = c.win.localStorage.getItem(KEY);
            c.win.localStorage.setItem(KEY, '<img src=x onerror=alert(1)>');
            const s = c.doc.createElement('select');
            ['slow', 'normal', 'fast'].forEach(function (v) { const o = c.doc.createElement('option'); o.value = v; s.appendChild(o); });
            c.win.ZRM.uiPreferences.createViewSpeedSwitch(s, c.ctl.setSpeed);
            assert(s.value === 'normal', '書き換えられた保存値を使いました: ' + s.value);
            c.win.ZRM.uiPreferences.createViewSpeedSwitch(null, c.ctl.setSpeed);
            if (before === null) c.win.localStorage.removeItem(KEY); else c.win.localStorage.setItem(KEY, before);
            close(c);
        });

        runCase('E-105', '想定外(V19 移動の限界)', '回し続け・動かし続けても視点が工場の範囲に収まり、限界からすぐ戻れること', function () {
            const c = open('hsm');
            [[0.5, 0.15], [0.1, 0.5], [0.9, 0.9], [0.5, 0.5]].forEach(function (f) {
                const q = at(c, f[0], f[1]);
                [1, -1].forEach(function (s) {
                    home(c);
                    for (let i = 0; i < 80; i++) { send(c, 'wheel', q[0], q[1], { deltaY: s * 100 }); c.sm.update(1 / 30); }
                    settle(c);
                    const p = c.cam.position;
                    assert(finite(c) && Math.abs(p.x) <= 165.1 && p.y <= 62.1 && p.y >= -9 && Math.abs(p.z) <= 92.1, '範囲を出ました: ' + p.toArray().map(function (v) { return v.toFixed(1); }));
                });
                home(c);
                for (let i = 0; i < 80; i++) { send(c, 'wheel', q[0], q[1], { deltaY: 100 }); c.sm.update(1 / 30); }
                settle(c);
                const far = c.cam.position.clone();
                send(c, 'wheel', q[0], q[1], { deltaY: -100 });
                settle(c);
                assert(far.distanceTo(c.cam.position) > 1, '限界まで離れた後、近づけません');
            });
            close(c);
        });

        runCase('E-106', '想定外(V19 何も無い向き)', '画面に物が1つも無い時や、判定がすべて不正な値を返す時も、止まらず壊れないこと', function () {
            const c = open('pltcm');
            const q = at(c, 0.5, 0.5);
            [function () { return null; }, function () { return new c.T.Vector3(NaN, NaN, NaN); }, function () { return c.cam.position.clone(); }].forEach(function (fn, i) {
                c.sm.setPicker(fn);
                wheel(c, q, -3);
                assert(finite(c), i + ' 近づくと視点が壊れます');
                wheel(c, q, 3);
                assert(finite(c), i + ' 離れると視点が壊れます');
                pan(c, q, 120);
                assert(finite(c), i + ' 動かすと視点が壊れます');
                if (i === 0) assert(moved(c) > 1, '何も無い時に動きません');
            });
            close(c);
        });

        runCase('E-107', '想定外(V19 向きの保持)', 'ホイールと右ドラッグを混ぜて繰り返しても、見ている向きが変わらないこと', function () {
            const c = open('cgl');
            home(c);
            const d0 = c.cam.getWorldDirection(new c.T.Vector3());
            for (let i = 0; i < 30; i++) {
                const q = at(c, 0.15 + 0.1 * (i % 8), 0.2 + 0.1 * (i % 6));
                send(c, 'wheel', q[0], q[1], { deltaY: i % 3 ? -100 : 200 });
                for (let k = 0; k < 4; k++) c.sm.update(1 / 60);
                const o = { button: 2 };
                send(c, 'pointerdown', q[0], q[1], o);
                send(c, 'pointermove', q[0] + 6, q[1], o);
                send(c, 'pointermove', q[0] + (i % 2 ? 60 : -60), q[1] + 20, o);
                send(c, 'pointerup', q[0], q[1], o);
                for (let k = 0; k < 4; k++) c.sm.update(1 / 60);
                const d = c.cam.getWorldDirection(new c.T.Vector3());
                assert(finite(c) && d.dot(d0) > 1 - 1e-6, (i + 1) + '回目に向きが変わりました: ' + d.dot(d0));
            }
            close(c);
        });

        runCase('E-109', '想定外(V19 注視点の保持)', '回転・見回し・右ドラッグだけでは、注視点までの距離が縮まないこと（距離を0と測り、0.8 m まで縮んだ不具合の再発防止）', function () {
            const c = open('pltcm');
            const q = at(c, 0.5, 0.5);
            const dist = function () { return c.cam.position.distanceTo(c.ctl.target); };
            [{ button: 0 }, { button: 2 }].forEach(function (o) {
                home(c);
                const d0 = dist();
                send(c, 'pointerdown', q[0], q[1], o);
                for (let i = 1; i <= 8; i++) { send(c, 'pointermove', q[0] + i * 4, q[1] + i, o); c.sm.update(1 / 60); }
                send(c, 'pointerup', q[0] + 32, q[1] + 8, o);
                settle(c);
                assert(Math.abs(dist() - d0) < 0.01, 'ボタン' + o.button + 'で注視点までの距離が変わりました: ' + d0.toFixed(2) + ' → ' + dist().toFixed(2));
            });
            close(c);
        });

        runCase('E-108', '想定外(V19 溶接点を追う視点)', '溶接点を追っている間のホイールは、溶接点を中心に近づき、離れ、限界を超えないこと', function () {
            const c = open('pltcm');
            c.app.uiCtrl.setWeldFollow(true);
            settle(c);
            const q = at(c, 0.3, 0.4);
            const dist = function () { return c.cam.position.distanceTo(c.ctl.target); };
            const d0 = dist();
            for (let i = 0; i < 3; i++) send(c, 'wheel', q[0], q[1], { deltaY: -100 });
            settle(c);
            const d1 = dist();
            assert(d1 < d0 * 0.75, '近づきません: ' + d0 + ' → ' + d1);
            [1, -1].forEach(function (s) {
                for (let i = 0; i < 60; i++) { send(c, 'wheel', q[0], q[1], { deltaY: s * 300 }); c.sm.update(1 / 30); }
                settle(c);
                assert(finite(c) && dist() >= c.ctl.minDistance - 0.01 && dist() <= c.ctl.maxDistance + 0.01, '限界を超えました: ' + dist());
            });
            close(c);
        });
    };
})(window);
