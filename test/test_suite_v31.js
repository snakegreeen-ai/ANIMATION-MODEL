/**
 * V31・V32 追加テスト：設備を突き抜けないこと（V32 `N-272`）、板破断の作り直し（ロール直下での破断、圧下の即時開放、先行材のリールへの巻き取り、後行材の折れ重なり、高速・低速の2種類）
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV31Tests = function (runCase, assert, getApp) {
        const LINES = ['zrm', 'pltcm'];
        const context = function () {
            const a = getApp();
            const c = { win: a.win, app: a.app, Z: a.win.ZRM, T: a.win.THREE, doc: a.win.document };
            c.engine = function (l) { return l === 'zrm' ? a.app.simEngine : a.app.pltcmEngine; };
            c.kit = function (l) { return l === 'zrm' ? a.app.models.stripBreak : a.app.pltcmModel.stripBreak; };
            /** 巻き取り側のリールの回転角（巻き取る向きを正とする） */
            c.reelAngle = function (l, dir) {
                if (l === 'zrm') return a.app.models.entryAndReels[dir < 0 ? 'ltrReel' : 'rtrReel'].drumGroup.rotation.z * dir;
                return -a.app.pltcmModel.mandrels[a.app.pltcmModel.getTrLine().mandrel].group.rotation.z;
            };
            c.run = function (e, sec) { for (let i = 0; i < Math.round(sec / 0.05); i++) e.update(0.05); };
            c.close = function () {
                LINES.forEach(function (l) { c.engine(l).reset(); c.engine(l).setPlaying(false); });
                a.app.switchLine('zrm');
                a.app.uiCtrl.goView('overview');
                a.app.sceneMgr.update(5);
            };
            return c;
        };
        const withContext = function (fn) { const c = context(); try { fn(c); } finally { c.close(); } };
        const START = { zrm: 0, pltcm: 69 };

        runCase('N-268', '正常系(V31 板破断の位置と圧下)', 'ロールの真下で切れ、1秒以内に圧下が開ききって荷重と張力が0になり、再開まで閉じないこと', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    ['high', 'low'].forEach(function (k) {
                        e.reset();
                        const target = l === 'zrm' ? c.app.models.mill : c.app.pltcmModel;
                        const key = l === 'zrm' ? 'setRollGapOffset' : 'setTcmActuators';
                        const old = target[key];
                        let gap = 0;
                        target[key] = function (v) { gap = l === 'zrm' ? v / 0.055 : v.release || 0; return old.apply(target, arguments); };
                        try {
                            e.startStripBreak(k);
                            const h = c.kit(l).getState().tailHead;
                            assert(h && Math.abs(h[0] - START[l]) < 0.06, l + ' ' + k + ': 切れる位置がロールの真下ではありません：' + h);
                            c.run(e, 1);
                            assert(gap > 0.99 && e.state.telemetry.rollingForceKn === 0 && e.state.telemetry.tensionInKn === 0 && e.state.telemetry.tensionOutKn === 0, l + ' ' + k + ': すぐに圧下が開きません：' + gap);
                            let guard = 0;
                            while (e.stripBreak.phase().key !== 'resume' && guard++ < 2000) {
                                e.update(0.1);
                                if (e.stripBreak.phase().key !== 'resume') assert(gap > 0.99, l + ' ' + k + ': 復旧の途中で圧下が閉じました：' + e.stripBreak.phase().key);
                            }
                        } finally { target[key] = old; }
                    });
                });
            });
        });

        runCase('N-269', '正常系(V31 先行材の巻き取り)', '高速破断では、先行材の端がリールまで引かれ、リールが2回転以上回り続けて端がコイルの外へはね出すこと。低速破断では、途中で止まり、切断の段階で巻き取ること', function () {
            withContext(function (c) {
                // ZRMは正転（パス1）と逆転（パス2）の両方
                [['zrm', 2, 1], ['zrm', 4, -1], ['pltcm', 2, 1]].forEach(function (q) {
                    const l = q[0];
                    const dir = q[2];
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    const begin = function (k) {
                        e.reset();
                        e.jumpToStep(q[1]);
                        e.update(3);
                        assert(e.startStripBreak(k), l + ': 始まりません');
                    };
                    const name = l + (dir < 0 ? '（逆転）' : '');
                    begin('high');
                    const len = c.kit(l).leadLength();
                    let last = -Infinity;
                    for (let i = 0; i < 20; i++) {
                        const h = c.kit(l).getState().tailHead;
                        assert(h[0] * dir >= last - 0.12, name + ': 先行材が前へ戻りました');
                        last = h[0] * dir;
                        e.update(0.05);
                    }
                    c.run(e, 1.2);
                    const a0 = c.reelAngle(l, dir);
                    const w0 = c.kit(l).getReel();
                    let far = 0;
                    for (let i = 0; i < 130; i++) {
                        e.update(0.05);
                        const h = c.kit(l).getState().tailHead;
                        far = Math.max(far, Math.hypot(h[0] - w0.c[0], h[1] - w0.c[1]) - w0.r);
                    }
                    const turns = (c.reelAngle(l, dir) - a0) / Math.PI / 2;
                    assert(len > 4 && turns > 2, name + ': リールが回り続けません：' + turns.toFixed(2));
                    assert(far > 0.25, name + ': 端がコイルの外へはね出しません：' + far);
                    while (e.stripBreak.phase().key === 'stop') e.update(0.05);
                    const a1 = c.reelAngle(l, dir);
                    c.run(e, 2);
                    assert(Math.abs(c.reelAngle(l, dir) - a1) < 1e-6, name + ': 止まった後もリールが回っています');

                    begin('low');
                    c.run(e, 7);
                    const h1 = c.kit(l).getState().tailHead;
                    assert(Math.abs(h1[0] - START[l]) > 2 && Math.abs(h1[0] - START[l]) < len - 1.5, name + ': 低速破断の端が途中で止まりません：' + h1);
                    let guard = 0;
                    while (e.stripBreak.phase().key !== 'clear' && guard++ < 1000) e.update(0.05);
                    const w = c.kit(l).getReel();
                    const h2 = c.kit(l).getState().tailHead;
                    assert(Math.abs(Math.hypot(h2[0] - w.c[0], h2[1] - w.c[1]) - w.r) < 0.05, name + ': 低速破断の先行材が、コイルへ巻き取られていません：' + h2);
                });
            });
        });

        runCase('N-270', '正常系(V31 後行材の折れ重なり)', '高速破断の折れ重なりが、V30（高さ約0.75 m）より大きく、低速破断より大きいこと。帯鋼の点が上限を超えないこと', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    const size = {};
                    ['high', 'low'].forEach(function (k) {
                        e.reset();
                        e.startStripBreak(k);
                        let guard = 0;
                        while (e.stripBreak.phase().key !== 'check' && guard++ < 1000) e.update(0.05);
                        c.kit(l).group.updateMatrixWorld(true);
                        const b = c.kit(l).getState().heapBox;
                        size[k] = [b.max.x - b.min.x, b.max.y - b.min.y];
                        c.kit(l).group.traverse(function (o) { assert(!(o.userData.stripOverflow > 0), l + ': 帯鋼の点が足りません'); });
                    });
                    assert(size.high[1] > 1.2 && size.high[0] > 1.0, l + ': 高速破断のたくれが小さいままです：' + size.high);
                    assert(size.high[0] * size.high[1] > 1.6 * size.low[0] * size.low[1], l + ': 高速と低速の差がありません：' + JSON.stringify(size));
                    e.startStripBreak('high');
                });
            });
        });

        runCase('N-271', '正常系(V31 高速・低速の選択)', '画面の2つのボタンと操作デスクの2つのボタンがそろい、選んだ種類で始まり、表示と速度が種類に合うこと', function () {
            withContext(function (c) {
                const S = c.Z.STRIP_BREAK;
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    const mpm = {};
                    [['btn-strip-break', 'high'], ['btn-strip-break-low', 'low']].forEach(function (q) {
                        e.reset();
                        e.jumpToStep(2);
                        e.update(3);
                        const b = c.doc.getElementById(q[0]);
                        assert(b && !b.disabled && b.textContent === S.KINDS[q[1]].name, l + ': ボタンがありません：' + q[0]);
                        b.click();
                        assert(e.state.mode === 'strip_break' && e.state.breakKind === q[1] && e.state.breakDuration === S.planOf(l, q[1]).TOTAL, l + ': 種類が違います');
                        assert(b.disabled && b.classList.contains('is-active') && b.textContent === S.KINDS[q[1]].name + '中', l + ': 進行中の表示がありません');
                        assert(e.state.telemetry.stageLabel.indexOf(S.KINDS[q[1]].name) === 0, l + ': 種類が表示されません');
                        mpm[q[1]] = e.state.telemetry.lineSpeedMpm;
                    });
                    assert(mpm.high >= 200 && mpm.low <= 60 && mpm.low > 0, l + ': 速度が種類に合いません：' + JSON.stringify(mpm));
                    ['brk', 'brkLow'].forEach(function (k) { assert(c.Z.operatorRooms.LINE_KEYS[l].indexOf(k) >= 0, l + ': 操作デスクに ' + k + ' がありません'); });
                });
                Object.keys(S.KINDS).forEach(function (k) {
                    assert(S.KINDS[k].PHASES.map(function (p) { return p.key; }).join() === 'snap,stop,hold,check,cut,clear,roll,thread,resume', k + ': 段階の順が違います');
                    S.KINDS[k].PHASES.forEach(function (p) { assert(p.sec > 0 && p.name && p.text.length > 30, k + ': 説明が足りません：' + p.key); });
                });
            });
        });

        /**
         * 板の線（側面から見た点列 pts）に、設備の面が tol より近づく所を探す。機器ID → [x, y] を返す
         * zc・zh: 板の幅の中央と、幅の半分
         */
        const findHits = function (c, kit, pts, zc, zh) {
            const T = c.T;
            const tol = 0.018;
            const size = 0.1;
            const cell = {};
            const b = [Infinity, -Infinity, Infinity, -Infinity];
            pts.forEach(function (p) {
                b[0] = Math.min(b[0], p[0]); b[1] = Math.max(b[1], p[0]); b[2] = Math.min(b[2], p[1]); b[3] = Math.max(b[3], p[1]);
                for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (Math.floor(p[0] / size) + i) + ',' + (Math.floor(p[1] / size) + j); (cell[k] = cell[k] || []).push(p); }
            });
            const v = [0, 1, 2].map(function () { return new T.Vector3(); });
            const M = new T.Matrix4();
            const B = new T.Box3();
            const out = {};
            const scene = c.app.sceneMgr.scene;
            scene.updateMatrixWorld(true);
            scene.traverseVisible(function (o) {
                if (!o.isMesh || !o.geometry.attributes.position) return;
                let id = null;
                for (let q = o; q; q = q.parent) { if (q === kit.group) return; if (!id && q.userData.equipmentId) id = q.userData.equipmentId; }
                if (/strip|arrow/.test(o.name) || /building/.test(id || '') || (o.material && o.material.transparent && !id)) return;
                if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
                const g = o.geometry.attributes.position;
                const ix = o.geometry.index;
                const m = ix ? ix.count : g.count;
                for (let s = 0; s < (o.isInstancedMesh ? o.count : 1); s++) {
                    if (o.isInstancedMesh) { o.getMatrixAt(s, M); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld);
                    B.copy(o.geometry.boundingBox).applyMatrix4(M);
                    if (B.max.x < b[0] - tol || B.min.x > b[1] + tol || B.max.y < b[2] - tol || B.min.y > b[3] + tol || B.max.z < zc - zh || B.min.z > zc + zh) continue;
                    for (let t = 0; t < m; t += 3) {
                        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(g, ix ? ix.getX(t + k) : t + k).applyMatrix4(M);
                        if (Math.max(v[0].x, v[1].x, v[2].x) < b[0] - tol || Math.min(v[0].x, v[1].x, v[2].x) > b[1] + tol || Math.max(v[0].y, v[1].y, v[2].y) < b[2] - tol || Math.min(v[0].y, v[1].y, v[2].y) > b[3] + tol) continue;
                        const n = Math.min(200, Math.ceil(Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])) / 0.025) + 1);
                        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
                            const e = i / n; const f = j / n; const h = 1 - e - f;
                            const z = v[0].z * e + v[1].z * f + v[2].z * h;
                            if (z < zc - zh || z > zc + zh) continue;
                            const x = v[0].x * e + v[1].x * f + v[2].x * h;
                            const y = v[0].y * e + v[1].y * f + v[2].y * h;
                            const near = cell[Math.floor(x / size) + ',' + Math.floor(y / size)];
                            if (near && near.some(function (p) { return Math.hypot(p[0] - x, p[1] - y) < tol; })) out[id || o.name || '?'] = [x.toFixed(2), y.toFixed(2)];
                        }
                    }
                }
            });
            return out;
        };
        /** 帯鋼の部品を、側面から見た 2 cm おきの点列にする */
        const lineOf = function (c, mesh) {
            const p = mesh.geometry.attributes.position;
            const v = new c.T.Vector3();
            const out = [];
            mesh.updateWorldMatrix(true, false);
            for (let i = 0; i < p.count / 8; i++) {
                v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
                const a = out[out.length - 1];
                const n = a ? Math.ceil(Math.hypot(v.x - a[0], v.y - a[1]) / 0.02) : 1;
                for (let j = 1; j < n; j++) out.push([a[0] + (v.x - a[0]) * j / n, a[1] + (v.y - a[1]) * j / n]);
                out.push([v.x, v.y]);
            }
            return out;
        };

        runCase('N-272', '正常系(V32 板が設備を突き抜けない)', '折れ重なり・たるみ・切れた端が、破断から搬出まで、コブルガードや計測器などの設備に触れないこと。わざと重ねた時は見つけられること', function () {
            withContext(function (c) {
                const none = function (h, why) { assert(Object.keys(h).length === 0, why + '：' + JSON.stringify(h)); };
                [['zrm', 2, 'high'], ['zrm', 2, 'low'], ['zrm', 4, 'high'], ['zrm', 7, 'high'], ['pltcm', 2, 'high'], ['pltcm', 2, 'low']].forEach(function (q) {
                    c.app.switchLine(q[0]);
                    const e = c.engine(q[0]);
                    const kit = c.kit(q[0]);
                    const m = kit.getMeshes();
                    const name = q.join(' ');
                    e.reset();
                    e.jumpToStep(q[1]);
                    e.update(3);
                    e.startStripBreak(q[2]);
                    let n = 0;
                    while (['snap', 'stop', 'hold', 'check'].indexOf(e.stripBreak.phase().key) >= 0) {
                        e.update(0.05);
                        n += 1;
                        const t = e.state.breakElapsed;
                        const above = function (p) { return p[1] > 1.65 + 0.045; };        // 平らに通っている所は、支えるロールに触れてよい
                        if (n % 20 === 0 && t > 1.5) {
                            none(findHits(c, kit, lineOf(c, m.heap), 0, 0.6), name + ' 折れ重なり ' + t.toFixed(1) + '秒');
                            const u = lineOf(c, m.up).filter(above);
                            if (u.length) none(findHits(c, kit, u, 0, 0.6), name + ' たるみ');
                        }
                        if (n % 3 === 0 && t < 8.5 && m.tail.visible) {
                            const w = kit.getReel();
                            const line = lineOf(c, m.tail);
                            const far = function (p) { return Math.hypot(p[0] - w.c[0], p[1] - w.c[1]) - w.r; };
                            const f = line.filter(far(line[0]) < 0.7 ? function (p) { return far(p) > 0.05; } : above);
                            if (f.length) none(findHits(c, kit, f, 0, 0.6), name + ' 切れた端 ' + t.toFixed(1) + '秒');
                        }
                    }
                    if (q[0] === 'pltcm' && q[2] === 'high') {
                        // 確かめ方の確認：V31 の位置（4STDのコブルガードの上）へずらすと、必ず見つかる
                        const old = lineOf(c, m.heap).map(function (p) { return [p[0] - 1.57, p[1]]; });
                        assert(findHits(c, kit, old, 0, 0.6).pltcm_tcm_cobble_guard, 'コブルガードへの突き抜けを、見つけられません');
                    }
                    while (e.stripBreak.phase().key !== 'clear') e.update(0.05);
                    while (e.stripBreak.phase().key === 'clear') {
                        e.update(0.4);
                        const h = m.heap.parent;
                        if (h.visible) none(findHits(c, kit, lineOf(c, m.heap), h.position.z, 0.6 * h.scale.x), name + ' 搬出');
                    }
                });
            });
        });

        runCase('E-171', '想定外(V31 板破断の種類)', '知らない種類・空・数・オブジェクト・__proto__ などを渡しても、高速破断として始まること', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    [undefined, null, '', 'HIGH', 'fast', 0, NaN, {}, [], ['low'], '__proto__', 'constructor', 'toString'].forEach(function (k) {
                        e.reset();
                        assert(e.startStripBreak(k) && e.state.breakKind === 'high' && isFinite(e.state.breakDuration), l + ': 受け付け方が違います：' + String(k));
                        e.update(0.1);
                        assert(isFinite(e.state.telemetry.lineSpeedMpm), l + ': 値が壊れました');
                    });
                });
            });
        });

        runCase('E-172', '想定外(V31 板破断の造形へ壊れた値)', '造形へ NaN・無限大・負の値・空の姿勢・リール無しの通り道を渡しても、頂点に壊れた値が入らないこと', function () {
            withContext(function (c) {
                const kit = c.kit('zrm');
                const ok = function (why) {
                    kit.group.traverse(function (o) {
                        if (!o.isMesh || !o.visible || !o.geometry.attributes.position) return;
                        const a = o.geometry.attributes.position.array;
                        for (let i = 0; i < a.length; i += 7) assert(isFinite(a[i]), why + ': 頂点が壊れました');
                    });
                };
                [NaN, Infinity, -Infinity, -5, 1e9, undefined, 'x'].forEach(function (v) {
                    kit.setPose({ up: v, pile: v, run: v, whip: v, flap: v, shake: v, lift: v, time: v });
                    ok(String(v));
                });
                kit.setPose({});
                ok('空');
                kit.setPath([[0, 1.65], [4, 1.65]], 1, { c: [5, 1], r: NaN, spin: 1 });
                kit.setPose({ up: 0, pile: 1, run: 99, whip: 1, flap: 1, shake: 1, lift: 0, time: 1 });
                ok('リール無し');
                assert(kit.getState().tail === false, 'リールが無いのに、巻き付いた端を描きました');
            });
        });

        runCase('E-173', '想定外(V31 コイル切替中の板破断)', 'PLTCMのどの工程のどの時点で押しても、板が張力リールにつながった状態から始まり、終わりまで進むこと', function () {
            withContext(function (c) {
                c.app.switchLine('pltcm');
                const e = c.engine('pltcm');
                const n = e.state.steps.length;
                for (let i = 0; i < n; i++) {
                    [0.02, 0.35, 0.6, 0.9].forEach(function (k) {
                        e.reset();
                        e.jumpToStep(i);
                        e.state.stepElapsed = e.state.steps[i].durationSec * k;
                        e.setPlaying(true);
                        e.update(0.01);
                        assert(e.startStripBreak('high'), '始まりません：' + i + ' ' + k);
                        const len = c.kit('pltcm').leadLength();
                        assert(len > 8 && len < 20, '先行材の長さがおかしい（' + i + ' ' + k + '）：' + len);
                        const p = c.app.pltcmModel.getBreakPath();
                        const q = p.points[p.points.length - 1];
                        assert(Math.abs(Math.hypot(q[0] - p.reel.c[0], q[1] - p.reel.c[1]) - p.reel.r) < 0.02, '通り道がコイルに届いていません：' + i + ' ' + k);
                    });
                }
                let guard = 0;
                while (e.state.mode === 'strip_break' && guard++ < 1000) e.update(0.1);
                assert(e.state.mode === 'rolling' && c.kit('pltcm').group.visible === false, '終わりません');
            });
        });

        runCase('E-174', '想定外(V31 視点の扱い)', '点検の段階で折れ重なりへ寄るのは、利用者が視点を動かしていない時だけであること', function () {
            withContext(function (c) {
                const e = c.engine('zrm');
                const cam = c.app.sceneMgr.camera;
                const go = function (move) {
                    e.reset();
                    c.app.uiCtrl.goView('overview');
                    c.doc.getElementById('btn-strip-break').click();
                    c.app.sceneMgr.update(5);
                    if (move) { cam.position.x += 3; }
                    const p = cam.position.clone();
                    let guard = 0;
                    while (e.stripBreak.phase().key !== 'check' && guard++ < 1000) e.update(0.05);
                    c.app.uiCtrl.updateUI();
                    c.app.sceneMgr.update(5);
                    return p.distanceTo(cam.position);
                };
                assert(go(false) > 1, '折れ重なりへ寄りません');
                assert(go(true) < 0.6, '利用者が動かした視点を、勝手に変えました');
            });
        });

        runCase('E-175', '想定外(V31 高速と低速の割込み)', '進行中に別の種類を押しても変わらず、大きな時間・10倍速・途中の中断を繰り返しても、元の板と造形の表示が正しく戻ること', function () {
            withContext(function (c) {
                LINES.forEach(function (l) {
                    c.app.switchLine(l);
                    const e = c.engine(l);
                    e.reset();
                    e.jumpToStep(2);
                    e.update(3);
                    e.startStripBreak('high');
                    e.update(1);
                    assert(e.startStripBreak('low') === false && e.state.breakKind === 'high', l + ': 途中で種類が変わりました');
                    e.setSpeedMultiplier(10);
                    let guard = 0;
                    while (e.state.mode === 'strip_break' && guard++ < 3000) e.update(5);
                    e.setSpeedMultiplier(1);
                    assert(e.state.mode === 'rolling' && !e.state.breakKind, l + ': 終わりません');
                    e.update(0.05);
                    for (let i = 0; i < 6; i++) {
                        e.startStripBreak(i % 2 ? 'low' : 'high');
                        c.run(e, 1 + i * 3);
                        e.jumpToStep(2);
                        e.setPlaying(true);
                        e.update(0.05);
                        assert(c.kit(l).group.visible === false, l + ': 造形が残りました');
                        const cs = c.app.models.coilAndStrip;
                        const shown = l === 'zrm' ? [cs.segDefLToMill, cs.segMillToDefR, cs.segDefRToRtr].every(function (s) { return s.mesh.visible; }) : c.app.pltcmModel.getTrLine().attached;
                        assert(shown, l + ': 元の板が戻りません');
                    }
                });
            });
        });
    };
})(window);
