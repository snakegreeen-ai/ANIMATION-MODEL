/**
 * V14 追加テスト：ZRMの下巻き・先端の曲げ直し・左右払出し、PLTCM/CGLの入側（パスライン・尾端切断・溶接前後のループ・コイル径）、
 * CGLの板と溶接点の強調、溶接点を追う視点
 * test_suite.js の runAllTests から呼ばれる（単独では動かない）
 */
(function (global) {
    'use strict';

    global.runV14Tests = function (runCase, assert, getApp) {
        const DEFS = {
            pltcm: { engine: 'pltcmEngine', model: 'pltcmModel', L: 'PLTCM_LAYOUT', thread: 'por_peeler_thread', steady: 'steady_and_prep2', weld: 'weld_with_looper', pre: 'pltcm_strip_' },
            cgl: { engine: 'cglEngine', model: 'cglModel', L: 'CGL_LAYOUT', thread: 'thread_first', steady: 'steady', weld: 'weld', pre: 'cgl_strip_' }
        };
        const BOTH = Object.keys(DEFS);
        const BAD = [NaN, Infinity, -Infinity, -9, 1e9, 'x', null, undefined, {}, []];
        function open(line) {
            const c = getApp();
            c.app.switchLine(line);
            const d = DEFS[line];
            const e = d ? c.app[d.engine] : c.app.simEngine;
            e.reset();
            e.setPlaying(false);
            return { win: c.win, doc: c.win.document, app: c.app, Z: c.win.ZRM, T: c.win.THREE, d: d, e: e, m: d ? c.app[d.model] : c.app.models, L: c.win.ZRM[d ? d.L : 'ZRM_LAYOUT'], line: line };
        }
        function close(c) {
            c.app.uiCtrl.setWeldFollow(false);
            if (c.m.setStripEmphasis) c.m.setStripEmphasis(true);
            c.e.reset();
            c.e.setSpeedMultiplier(1);
            c.app.switchLine('zrm');
        }
        const root = function (c) { return c.m.root; };
        const durOf = function (c, type) { return c.e.state.steps.find(function (s) { return s.type === type; }).durationSec; };
        const entryMpm = function (c) { const t = c.e.state.telemetry; return c.line === 'cgl' ? t.entrySpeedMpm : t.sectionMpm[0]; };
        /** 工程 type の sec 秒後、cyc 周目の姿勢 */
        function pose(c, type, sec, cyc) {
            const s = c.e.state;
            s.cycleCount = cyc || 0;
            s.stepIndex = s.steps.findIndex(function (q) { return q.type === type; });
            assert(s.stepIndex >= 0, '工程がありません: ' + type);
            s.stepElapsed = Math.min(sec, s.steps[s.stepIndex].durationSec - 1e-4);
            c.e.clearManualOverrides();
        }
        function mesh(c, name) {
            let r = null;
            root(c).traverse(function (o) { if (o.name === name) r = o; });
            assert(r, '帯鋼がありません: ' + name);
            return r;
        }
        /** 帯鋼の外接箱（見えていない時は null） */
        function box(c, name) {
            const o = mesh(c, name);
            root(c).updateMatrixWorld(true);
            o.geometry.computeBoundingBox();
            return o.visible ? o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld) : null;
        }
        const coil = function (c, i) { return c.m[i ? 'por2Ctrl' : 'por1Ctrl'].coil.getRadius(); };

        // ============================================================
        // ZRM
        // ============================================================
        runCase('N-100', '正常系(V14 ZRM下巻き)', 'テンションリールがデフロールより十分低く、板がリールの下側へ入り、ペイオフリールと逆に回ること', function () {
            const c = open('zrm');
            const L = c.L;
            assert(L.TR_Y < L.PASS_Y - 0.5 && L.TR_Y > 0.4, 'リールの高さが不適切です: ' + L.TR_Y);
            const cs = c.m.coilAndStrip;
            pose(c, 'rolling', 6);
            const b = box(c, 'zrm_strip_rtr');
            const r = cs.rtrCoil.getRadius();
            assert(b && b.min.y < L.TR_Y - r * 0.4, '板がリールの下側へ入っていません: ' + (b && b.min.y) + ' / 中心 ' + L.TR_Y);
            const turn = function (h) { let z = 0; h.group.traverse(function (o) { z += o.rotation.z; }); return z; };
            const a = [turn(cs.porCoil), turn(cs.rtrCoil)];
            c.e.setPlaying(true);
            c.e.update(0.02);
            c.e.setPlaying(false);
            const d = [turn(cs.porCoil) - a[0], turn(cs.rtrCoil) - a[1]];
            assert(d[0] * d[1] < 0, '上巻きのPORと下巻きのTRが同じ向きに回っています: ' + d.join());
            close(c);
        });

        runCase('N-101', '正常系(V14 先端の曲がり)', '口出しした先端が、ZRM・PLTCM・CGLとも少し曲がっていて、ZRMはベンディングロールで上向きへ曲げ直されること', function () {
            const z = open('zrm');
            const step = z.e.state.steps.find(function (s) { return s.type === 'threading'; });
            const at = function (sec) { return z.Z.zrmThreadingPose(step, sec, { start: -14.66, reel: 6.4 }); };
            let before = null;
            let after = null;
            for (let s = 0; s < step.reachSec; s += 0.1) { const p = at(s); if (p.bending && !before) before = p; if (p.gripped && !after) after = p; }
            assert(before && before.head.hump > 0.02 && before.head.up === 0, '曲げる前の先端に巻きぐせがありません');
            assert(after && after.head.hump < 0.001 && after.head.up > 0.02, 'ベンディングロールで曲げ直されていません');
            close(z);
            BOTH.forEach(function (line) {
                const c = open(line);
                let bent = 0;
                for (let s = 3.6; s < 9; s += 0.1) {
                    pose(c, c.d.thread, s);
                    const b = box(c, c.d.pre + 'lane1');
                    if (b) bent = Math.max(bent, b.max.y - c.L.ENTRY_LINE.PASS1);
                }
                assert(bent > 0.015 && bent < 0.12, line + ' 口出しの先端が曲がっていません: ' + bent.toFixed(3));
                close(c);
            });
        });

        runCase('N-102', '正常系(V14 20段ミル)', '画面と機器解説に「20Hi」の表記が残らず、20段ミルと表示されること', function () {
            const c = open('zrm');
            const text = JSON.stringify([c.Z.EQUIPMENT_LIST, c.Z.EQUIPMENT_AREAS, c.Z.CAMERA_PRESETS, c.e.state.steps]) + c.doc.body.textContent;
            assert(!/20\s*-?\s*Hi(?!gh)|20-HIGH/.test(text), '古い表記が残っています');
            assert(/20段/.test(text), '20段の表記がありません');
            close(c);
        });

        runCase('N-103', '正常系(V14 左右払出し)', 'リワインドの最後に右へオフゲージ材を残し、左の製品と同時に払い出して、スクラップコイルはクレーンで運ぶこと', function () {
            const c = open('zrm');
            const cs = c.m.coilAndStrip;
            pose(c, 'rewind', durOf(c, 'rewind'));
            const left = cs.ltrCoil.getRadius();
            const right = cs.rtrCoil.getRadius();
            assert(right > 0.26 && right < left * 0.6, '右に残る量が不適切です: ' + right + ' / ' + left);
            let both = 0;
            let high = 0;
            let held = 0;
            const real = c.m.logistics.setCrane;
            c.m.logistics.setCrane = function (i, p) { if (i === 1 && p[2]) { held += 1; high = Math.max(high, p[1]); } return real.apply(null, arguments); };
            const W = durOf(c, 'unload_left');
            try {
                for (let s = 0; s < W; s += 0.4) {
                    pose(c, 'unload_left', s);
                    if (cs.leftTransferCoil.getRadius() > 0 && cs.exitTransferCoil.getRadius() > 0 && cs.leftTransferCoil.group.position.z > 1 && cs.exitTransferCoil.group.position.z > 1) both += 1;
                }
            } finally { c.m.logistics.setCrane = real; }
            assert(both > 5, '左右同時に払い出していません');
            assert(held > 5 && high > 0.9, 'スクラップコイルがクレーンで吊り上がりません: ' + held + ' / ' + high.toFixed(2));
            assert(!cs.rtrCoil.getRadius() && !cs.ltrCoil.getRadius(), 'リールにコイルが残っています');
            close(c);
        });

        // ============================================================
        // PLTCM / CGL の入側
        // ============================================================
        runCase('N-104', '正常系(V14 入側パスライン)', 'PLTCM・CGLとも、2号PORのパスラインが溶接機と同じ高さで、板がまっすぐ溶接機へ入ること', function () {
            BOTH.forEach(function (line) {
                const c = open(line);
                assert(Math.abs(c.L.ENTRY_LINE.PASS2 - c.L.WELD_Y) < 0.02, line + ' 2号PORと溶接機のパスラインが違います');
                pose(c, c.d.steady, 4, 1);          // 2周目は下段のリールが払出し中
                const b = box(c, c.d.pre + 'lane2');
                const w = box(c, c.d.pre + 'weld');
                assert(b && b.max.y - b.min.y < 0.04 && Math.abs(b.max.y - w.max.y) < 0.02, line + ' 下段の板がまっすぐではありません');
                pose(c, c.d.steady, 4, 0);
                const a = box(c, c.d.pre + 'lane1');
                assert(a && Math.abs(a.max.y - c.L.ENTRY_LINE.PASS1) < 0.03 && Math.abs(a.min.y - c.L.WELD_Y) < 0.03, line + ' 上段の板が溶接機の高さまで下りていません');
                close(c);
            });
        });

        runCase('N-105', '正常系(V14 尾端切断)', '尾端をシャーで止めて切ってから溶接機へ通し、次の先端が後を追い、突き合わせた後にだけ溶接すること', function () {
            BOTH.forEach(function (line) {
                [0, 1].forEach(function (cyc) {
                    const c = open(line);
                    const tag = line + ' ' + (cyc + 1) + '本目: ';
                    const S = c.m[cyc ? 'shear2' : 'shear1'];
                    const real = [S.setCut, S.setScrap];
                    let cut = 0;
                    let crop = false;                      // シャーの下へ落ちていく切れ端があるか（V23 で屑の搬出に替わった）
                    let cropped = 0;
                    let joinedAt = -1;
                    let weldAt = -1;
                    let cutAt = -1;
                    let parted = false;                    // 尾端を切り離し終えたか。残った切れ端の2回目の切断中は、板は先へ進んでいる（V23）
                    let gapSeen = 0;
                    S.setCut = function (v) { cut = v; return real[0](v); };
                    S.setScrap = function (l) { const r = real[1](l); crop = S.getScrap().length > 0; return r; };
                    try {
                        for (let s = 0; s < durOf(c, c.d.weld); s += 0.1) {
                            pose(c, c.d.weld, s, cyc);
                            if (cut > 0.5 && joinedAt < 0) {      // 突き合わせた後の切断は、次のコイルの先端切断（V22 前詰め）
                                if (cutAt < 0) cutAt = s; assert(parted || entryMpm(c) === 0, tag + '板を止めずに切っています'); }
                            if (cutAt >= 0 && cut < 0.1) parted = true;
                            if (crop && joinedAt < 0) cropped += 1;
                            const w = box(c, c.d.pre + 'weld');
                            if (w && w.min.x > c.L.LOOP_IN[0] + 0.3 && w.min.x < c.L.LOOP_IN[1] - 0.05) gapSeen += 1;
                            const t = c.e.state.telemetry;
                            if (t.weldPos !== null && t.weldPos < 1 && joinedAt < 0) joinedAt = s;       // 1周目は、始業の時の溶接点が先を進んでいる
                            if (/溶接中/.test(t.directionText) && weldAt < 0) weldAt = s;
                        }
                    } finally { S.setCut = real[0]; S.setScrap = real[1]; }
                    assert(cutAt > 0 && cropped > 3, tag + '尾端を切っていません');
                    assert(gapSeen >= 2, tag + '切った尾端が溶接機まで進む様子が見えません: ' + gapSeen);
                    assert(joinedAt > cutAt + 1 && weldAt >= joinedAt - 0.11, tag + '順序が違います 切断' + cutAt + ' 突合せ' + joinedAt + ' 溶接' + weldAt);
                    close(c);
                });
            });
        });

        runCase('N-106', '正常系(V14 溶接前後のループ)', 'PLTCM・CGLとも、最初の溶接から毎回、溶接中は溶接機の入側と出側の両方にループがあること', function () {
            BOTH.forEach(function (line) {
                const c = open(line);
                const key = line === 'cgl' ? 'setWelder' : 'setWeldPose';
                [[c.d.thread, 0], [c.d.weld, 0], [c.d.weld, 1]].forEach(function (q) {
                    const real = c.m[key];
                    let k = 0;
                    let top = 0;
                    let n = 0;
                    c.m[key] = function (v) { k = v; return real.apply(null, arguments); };
                    try {
                        for (let s = 0; s < durOf(c, q[0]); s += 0.1) {
                            k = 0;
                            pose(c, q[0], s, q[1]);
                            if (k <= 0.02 || k < top) continue;            // 溶接ヘッドが板幅方向へ進んでいる間だけ調べる
                            top = k;
                            n += 1;
                            ['loopIn', 'loopOut'].forEach(function (name) {
                                const b = box(c, c.d.pre + name);
                                assert(b && b.max.y > c.L.WELD_Y + c.L.LOOP_RISE * 0.6, line + ' ' + q[0] + ' ' + s.toFixed(1) + '秒: ' + name + ' のループがありません');
                            });
                        }
                    } finally { c.m[key] = real; }
                    assert(n > 15, line + ' ' + q[0] + ': 溶接の時間が短すぎます ' + n);
                });
                close(c);
            });
        });

        runCase('N-107', '正常系(V14 PORの径)', '3周の連続運転で、板が出ているPORの径が必ず減り、途中で増えたり止まったりしないこと', function () {
            BOTH.forEach(function (line) {
                const c = open(line);
                c.e.setPlaying(true);
                const prev = [0, 0];
                const fell = [0, 0];
                let still = 0;
                for (let n = 0; c.e.state.cycleCount < 3 && n < 9500; n++) {
                    c.e.update(0.1);
                    const st = c.e.state;
                    const type = st.steps[st.stepIndex].type;
                    const now = [coil(c, 0), coil(c, 1)];
                    [0, 1].forEach(function (i) {
                        if (!(now[i] > 0 && prev[i] > 0)) return;
                        assert(now[i] <= prev[i] + 1e-6, line + ' #' + (i + 1) + 'リールの径が増えました: ' + prev[i] + '→' + now[i]);
                        if (now[i] < prev[i] - 1e-7) fell[i] += 1;
                    });
                    // コイルの形は半径0.4 mm刻みで描き直すため、始めの数コマは同じ径のままになる
                    if (entryMpm(c) > 60 && type !== c.d.weld) {
                        still = [0, 1].some(function (i) { return prev[i] > 0 && now[i] < prev[i] - 1e-7; }) ? 0 : still + 1;
                        assert(still < 15, line + ' ' + type + ': 入側が動いているのに径が減りません ' + st.stepElapsed.toFixed(1) + '秒');
                    }
                    prev[0] = now[0]; prev[1] = now[1];
                }
                assert(c.e.state.cycleCount === 3 && fell[0] > 100 && fell[1] > 100, line + ' 2台のPORが交互に使われていません: ' + fell.join());
                close(c);
            });
        });

        // ============================================================
        // 強調・追従
        // ============================================================
        runCase('N-108', '正常系(V14 CGLの板と溶接点)', 'CGLでも、前後の板を色分けし、溶接点が溶接機からシャーまで順に進んで、現在地の帯に出ること', function () {
            const c = open('cgl');
            const S = c.m.weldStations;
            const seen = [];
            let last = -1;
            ['refill', 'traverse', 'exit_change'].forEach(function (type) {
                const D = durOf(c, type);
                for (let s = 0; s < D; s += 0.25) {
                    pose(c, type, s, 0);
                    const t = c.e.state.telemetry;
                    if (t.weldPos === null) continue;
                    assert(t.weldPos >= last - 0.02, '溶接点が戻りました: ' + last + '→' + t.weldPos);
                    last = Math.max(last, t.weldPos);
                    assert(c.m.weldMark.visible, '目印が出ていません: ' + t.weldPos);
                    if (seen.indexOf(t.weldPlace) < 0) seen.push(t.weldPlace);
                }
            });
            assert(['入側ルーパー', '焼鈍炉', 'めっき', '出側ルーパー'].every(function (n) { return seen.indexOf(n) >= 0; }) && Math.abs(last - S.shear) < 0.01, '通らない設備があります: ' + seen.join() + ' / ' + last);
            pose(c, 'refill', durOf(c, 'refill') / 2, 0);
            const tone = new Set();
            root(c).traverse(function (o) {
                const a = o.isMesh && o.visible && /^cgl_strip_/.test(o.name) && o.geometry.attributes.color;
                if (a) tone.add(a.getX(0) > a.getZ(0) ? '橙' : '青');
            });
            assert(tone.size === 2, '前後の板が色分けされていません');
            c.app.uiCtrl.updateUI();
            const el = c.doc.getElementById('weld-tracker');
            assert(!el.hidden && /焼鈍炉/.test(el.textContent) && !/酸洗/.test(el.textContent), '現在地の帯がCGLの設備になっていません');
            const sw = c.doc.getElementById('toggle-strip-color');
            sw.click();
            assert(c.m.getStripEmphasis() === false && !c.m.weldMark.visible, '色分けを外せません');
            sw.click();
            assert(c.m.getStripEmphasis() === true, '色分けへ戻りません');
            close(c);
        });

        runCase('N-109', '正常系(V14 溶接点を追う視点)', 'PLTCM・CGLで、視点が溶接点に付いて動き、ほかの視点を選ぶと解除されること', function () {
            BOTH.forEach(function (line) {
                const c = open(line);
                const ui = c.app.uiCtrl;
                const tgt = c.app.sceneMgr.controls.target;
                const chk = c.doc.getElementById('toggle-weld-follow');
                const flow = c.doc.getElementById('toggle-follow');
                assert(!chk.closest('[hidden]'), line + ' 切替が表示されていません');
                chk.click();
                assert(ui.isWeldFollow() && chk.checked, line + ' 追従が始まりません');
                const type = line === 'cgl' ? 'refill' : 'looper_refill';
                let x0 = null;
                for (let s = 0; s < durOf(c, type); s += 0.05) {
                    pose(c, type, s, 0);
                    ui.updateFollow(0.05);
                    const p = c.m.getWeldPoint();
                    if (x0 === null) x0 = p.x;
                    if (s > 3) assert(Math.hypot(tgt.x - p.x, tgt.y - p.y) < 14, line + ' 溶接点から離れました: ' + s.toFixed(1));
                    if (line === 'pltcm') assert(c.app.interactionMgr.getFloor1Transparent() === (p.y < -0.3), '地下に合わせて床が透けません: ' + s.toFixed(1));
                }
                for (let i = 0; i < 80; i++) ui.updateFollow(0.05);
                const p = c.m.getWeldPoint();
                assert(p.live && p.x > x0 + 5 && Math.hypot(tgt.x - p.x, tgt.y - p.y, tgt.z) < 0.05, line + ' 溶接点に追い付きません');
                ui.goView('entry');
                assert(!ui.isWeldFollow() && !chk.checked, line + ' 視点を選んでも解除されません');
                chk.click();
                flow.click();
                assert(!ui.isWeldFollow() && flow.checked, line + ' 「工程を追う」と同時に有効です');
                flow.click();
                close(c);
            });
        });

        runCase('N-110', '正常系(V14 最初の溶接点)', '最初の溶接点も目印付きでラインの最後まで進み、連続運転の途中で消えずに巻き取られること', function () {
            BOTH.forEach(function (line) {
                const c = open(line);
                const S = c.m.weldStations;
                const steps = c.e.state.steps.map(function (q) { return q.type; });
                let last = 0;
                let gone = false;
                // V18：板の実際の速さで進むため、次の溶接が始まった後も「先を行く溶接点」としてライン内を進む
                steps.slice(steps.indexOf(c.d.thread)).forEach(function (type, k) {
                    for (let s = k ? 0 : c.Z[line === 'cgl' ? 'CGL_SPEED' : 'PLTCM_SPEED'].RUN0; s < durOf(c, type) && !gone; s += 0.2) {
                        pose(c, type, s, 0);
                        const t = c.e.state.telemetry;
                        const u = t.weldPosAhead === null ? t.weldPos : t.weldPosAhead;
                        if (u === null || u < last - 0.02) { gone = true; break; }
                        assert(t.weldPosAhead === null ? c.m.weldMark.visible : c.m.aheadWeldMark.visible, line + ' ' + type + ' ' + s.toFixed(1) + '秒: 目印が出ていません');
                        last = u;
                    }
                });
                assert(gone && last > S.shear - 0.4, line + ' 最初の溶接点が、シャーに届く前に消えました: ' + last + ' / ' + S.shear);
                close(c);
            });
        });

        // ============================================================
        // 想定外
        // ============================================================
        runCase('E-74', '想定外(V14 払出しの範囲外)', '帯鋼の範囲・切れ目・ループの高さに不正な値を渡しても、板の形が壊れないこと', function () {
            BOTH.forEach(function (line) {
                const c = open(line);
                const ok = function (what) {
                    ['lane1', 'lane2', 'loopIn', 'weld', 'loopOut'].forEach(function (n) {
                        const b = box(c, c.d.pre + n);
                        assert(!b || ([b.min.x, b.min.y, b.max.x, b.max.y].every(isFinite) && b.max.y < 6 && b.min.y > 0), line + ' ' + n + ' が壊れました: ' + what);
                    });
                };
                BAD.forEach(function (v) {
                    const r = { tail: v, head: v };
                    c.m.setEntryGap(r); c.m.setWeldLoops(v, v); ok('切れ目 ' + String(v));
                    c.m.setEntryGap(v); c.m.setWeldLoops(0.5, 0.5); ok('切れ目そのもの ' + String(v));
                    if (line === 'cgl') c.m.setLaneStrips(r, r); else c.m.setStripVisibility(r, r, true);
                    ok('範囲 ' + String(v));
                    c.m.shear1.setScrap(v);
                    c.m.shear1.setScrap([v, { c: v, len: v, s: v }]);
                    c.m.shear1.setFlap(v);
                    c.m.shear2.setCut(v);
                });
                close(c);
            });
        });

        runCase('E-75', '想定外(V14 溶接点の位置)', '溶接点の位置に不正・範囲外の値を渡しても、例外や不正な座標にならないこと', function () {
            const c = open('cgl');
            const A = { w: 1, t: 1, c: [0.1, 0.5, 0.9] };
            BAD.concat([0, 0.5, 51.9999, 52]).forEach(function (v) {
                c.m.setWeldPosition(v, A, A, true);
                const p = c.m.getWeldPoint();
                assert(isFinite(p.x) && isFinite(p.y), '位置が不正です: ' + String(v));
                assert(isFinite(c.m.weldTravel(v, 5, 0.5)) && isFinite(c.m.weldTravel(0, 5, v)), '移動量が不正です: ' + String(v));
            });
            const w = c.Z.weldTracker;
            [null, {}, { weldStations: [] }, { weldStations: [['a', 1]] }, { weldStations: [['a', 2], ['b', 1]] }, { weldStations: 'x' }, { weldStations: [['a', NaN], ['b', 1]] }].forEach(function (t) {
                assert(w.stationsOf(t) === w.STATIONS, '不正な設備一覧を使いました: ' + JSON.stringify(t));
            });
            BAD.forEach(function (v) { const r = w.toRatio(v, w.STATIONS); assert(r === null || (r >= 0 && r <= 1), '割合が範囲外です: ' + String(v)); });
            close(c);
        });

        runCase('E-76', '想定外(V14 追従の異常値)', '時間や位置が不正でも視点が飛ばず、対象のないラインでは追従を始めないこと', function () {
            const c = open('pltcm');
            const cam = c.app.sceneMgr.camera.position;
            const tgt = c.app.sceneMgr.controls.target;
            const f = c.Z.createWeldFollower(c.app.sceneMgr);
            f.setOn(true);
            const a = cam.toArray().join();
            [[NaN, { x: 0, y: 0 }], [-1, { x: 0, y: 0 }], [0, { x: 0, y: 0 }], [0.02, null], [0.02, { x: NaN, y: 0 }], [0.02, { x: 0, y: Infinity }], ['x', {}]].forEach(function (q) {
                assert(f.update(q[0], q[1]) === false, '不正な値で動きました');
            });
            assert(cam.toArray().join() === a, 'カメラが動きました');
            const x0 = tgt.x;
            f.update(1e6, { x: 5000, y: 0 });
            assert(Math.abs(tgt.x - x0) < 10, '1コマで大きく飛びました');
            f.setOn(false);
            close(c);
            ['zrm', 'hsm', 'steel'].forEach(function (l) {
                c.app.switchLine(l);
                c.app.uiCtrl.setWeldFollow(true);
                assert(!c.app.uiCtrl.isWeldFollow(), l + ' で追従が始まりました');
                c.app.uiCtrl.updateFollow(0.1);
            });
            c.app.switchLine('zrm');
        });

        runCase('E-77', '想定外(V14 追従中の割込み)', '追従中に工程移動・ロール組替・リセットをしても例外を出さず、ライン切替では解除されること', function () {
            const c = open('pltcm');
            const ui = c.app.uiCtrl;
            ui.setWeldFollow(true);
            c.e.setPlaying(true);
            [function () { c.e.jumpToStep(7); }, function () { c.e.startRollChange(); }, function () { c.e.reset(); }, function () { c.e.jumpToStep(0); }].forEach(function (f) {
                f();
                for (let i = 0; i < 20; i++) { c.e.update(0.1); ui.updateFollow(0.05); }
                assert(ui.isWeldFollow() && c.app.sceneMgr.camera.position.toArray().every(isFinite), '割込みの後に追従が壊れました');
            });
            c.app.switchLine('cgl');
            assert(!ui.isWeldFollow(), 'ライン切替の後も追従が残りました');
            assert(!c.app.interactionMgr.getFloor1Transparent(), '自動で透かした床が戻りません');
            close(c);
        });

        runCase('E-78', '想定外(V14 時間割の異常値)', '長さ0・負・極端な時間でも、尾端切断の時間割が有限の値を返し、順序が崩れないこと', function () {
            const P = global.ZRM.entryPayoff;
            [0, -1, 1e-9, 0.5, 1e4].forEach(function (d) {
                [0, 5.5, 20].forEach(function (v0) {
                    const m = P.motion(d, v0, 4.2);
                    assert(isFinite(m.T) && m.T >= 0, '所要時間が不正です: ' + d);
                    let s = -1;
                    for (let k = 0; k <= 20; k++) {
                        const r = m.at(m.T * k / 20);
                        assert(isFinite(r[0]) && r[0] >= s - 1e-6 && r[1] >= -1e-9, '動きが戻りました: ' + d + ' / ' + v0);
                        s = r[0];
                    }
                    assert(Math.abs(s - Math.max(1e-6, d)) < 1e-3 * Math.max(1, d), '到達位置が違います: ' + d + ' / ' + v0 + ' → ' + s);
                });
            });
            const marks = [{ full: 13, empty: 12.7, shear: 5.6, wait: 1.5 }, { full: 7.6, empty: 7.3, shear: 2.6, wait: 1.5 }];
            const q = P.create({ marks: marks, gap: 4, endSpeed: 5.5, settle: 1 });
            [0, 1].forEach(function (i) {
                [-5, 0, 3, 1e6].forEach(function (s) { const h = q.change(i, s); assert([h.tail, h.head, h.v, h.headV, h.cut].every(isFinite) && h.cut >= 0 && h.cut <= 1, '不正な値です: ' + s); });
                for (let s = 0; s < 20; s += 0.05) { const h = q.change(i, s); assert(h.head >= 0 || h.tail <= h.head + 1e-6, '次の先端が前の尾端を追い越しました: ' + s.toFixed(2)); }
            });
        });
    };
})(window);
