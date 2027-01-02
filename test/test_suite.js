/**
 * 20段リバースミル（ZRM）V2 自動テストスイート
 * 従来機能の回帰テスト＋V5・V6追加分（58件）。V7追加分（22件）は test_suite_v7.js、V8追加分（14件）は test_suite_v8.js
 * URLの ?part=i/n で分割実行、?report=ポート番号 で結果を同一PC内（127.0.0.1）の実行スクリプトへ返す。
 */
(function (global) {
    'use strict';

    const results = [];

    function assert(condition, message) {
        if (!condition) {
            throw new Error(message || 'アサーション失敗');
        }
    }

    // 分割実行の設定（不正な指定は無視して全件実行する）
    const query = new URLSearchParams(global.location.search);
    const partMatch = /^([1-9]\d?)\/([1-9]\d?)$/.exec(query.get('part') || '');
    const part = partMatch && Number(partMatch[1]) <= Number(partMatch[2]) ?
        { index: Number(partMatch[1]) - 1, total: Number(partMatch[2]) } : { index: 0, total: 1 };
    let caseNo = 0;

    function getApp() {
        const iframe = document.getElementById('app-frame');
        const win = iframe && iframe.contentWindow;
        assert(win && win.ZRM && win.ZRM.app, '実アプリ(src/index.html)が起動していません');
        return { win: win, app: win.ZRM.app };
    }

    /** 指定した機器IDのメッシュを集める */
    function meshesOf(root, eqId) {
        const out = [];
        root.traverse(function (o) { if (o.isMesh && o.userData.equipmentId === eqId) out.push(o); });
        return out;
    }

    function runCase(id, category, title, fn) {
        const mine = caseNo % part.total === part.index;
        caseNo += 1;
        if (!mine) return;
        const start = performance.now();
        try {
            fn();
            results.push({
                id: id,
                category: category,
                title: title,
                status: 'PASS',
                durationMs: Number((performance.now() - start).toFixed(2)),
                detail: ''
            });
        } catch (err) {
            results.push({
                id: id,
                category: category,
                title: title,
                status: 'FAIL',
                durationMs: Number((performance.now() - start).toFixed(2)),
                detail: err && err.message ? err.message : String(err)
            });
        }
    }

    function runAllTests() {
        results.length = 0;

        // ============================================================
        // 想定テスト（正常系：11件）
        // ============================================================
        runCase('N-01', '正常系', '全12エリア・166機器マスターデータの完全性とID一意性', function () {
            const areas = global.ZRM.EQUIPMENT_AREAS;
            const list = global.ZRM.EQUIPMENT_LIST;
            const map = global.ZRM.EQUIPMENT_MAP;
            assert(Array.isArray(areas) && areas.length === 12, 'エリア数が12ではありません');
            assert(Array.isArray(list) && list.length === 166, '機器数が166ではありません: ' + list.length);
            const ids = new Set();
            list.forEach(function (eq) {
                assert(eq.id && !ids.has(eq.id), '重複または空のID: ' + eq.id);
                ids.add(eq.id);
                assert(map[eq.id] === eq, 'EQUIPMENT_MAPとの不整合: ' + eq.id);
                assert(Array.isArray(eq.cameraPos) && eq.cameraPos.length === 3, 'cameraPos不正: ' + eq.id);
                assert(Array.isArray(eq.cameraTarget) && eq.cameraTarget.length === 3, 'cameraTarget不正: ' + eq.id);
                assert(Array.isArray(eq.specs) && eq.specs.length >= 1, 'specs不足: ' + eq.id);
            });
        });

        runCase('N-02', '正常系(回帰)', '3/5/7パススケジュール生成と板厚単調減少・正逆交互性', function () {
            [3, 5, 7].forEach(function (cnt) {
                const sched = global.ZRM.buildPassSchedules(cnt);
                assert(Array.isArray(sched) && sched.length === cnt, cnt + 'パス生成失敗');
                for (let i = 0; i < sched.length; i++) {
                    const p = sched[i];
                    assert(p.hOut < p.hIn, '板厚が減少していません: Pass ' + p.pass);
                    const expectedDir = (p.pass % 2 === 1) ? 1 : -1;
                    assert(p.dir === expectedDir, '正逆方向が不正です: Pass ' + p.pass);
                    if (i > 0) {
                        assert(Math.abs(p.hIn - sched[i - 1].hOut) < 1e-6, '前パス出側板厚と不一致');
                    }
                }
            });
        });

        runCase('N-03', '正常系(回帰)', '体積保存則に基づくコイル外径計算（実寸φ508〜1,760mm）', function () {
            const calc = global.ZRM.calcCoilRadius;
            const r0 = calc(0, 0.254, 0.88);
            const rHalf = calc(0.5, 0.254, 0.88);
            const r1 = calc(1.0, 0.254, 0.88);
            assert(Math.abs(r0 - 0.254) < 1e-6, '空巻半径不一致: ' + r0);
            assert(Math.abs(r1 - 0.88) < 1e-6, '満巻半径不一致: ' + r1);
            assert(r0 < rHalf && rHalf < r1, '単調増加していません');
        });

        runCase('N-04', '正常系(回帰)', '拡張自動圧延フロー全工程完走（搬入→口出し→多パス→分割→リワインド→払出し）', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            eng.setPassCount(3);
            eng.setPlaying(true);
            let guard = 0;
            while (eng.state.cycleCount < 1 && guard < 4000) {
                eng.update(0.1);
                guard++;
            }
            assert(eng.state.cycleCount === 1, '1サイクル完走できませんでした');
            assert(eng.state.stepIndex === 0, '次サイクル先頭に戻っていません');
        });

        runCase('N-05', '正常系(回帰)', 'ロール組替6段階シーケンス完走と、完了後の圧延再開', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            const seenStages = new Set();
            eng.startRollChange();
            assert(eng.state.mode === 'roll_change', 'ロール組替モードへ遷移していません');
            for (let i = 0; i < 600; i++) {
                eng.update(0.08);
                seenStages.add(eng.state.telemetry.stageLabel);
                if (eng.state.mode !== 'roll_change') break;
            }
            assert(eng.state.rollChangeCompletedCount === 1, 'ロール組替完了カウント未増加');
            assert(eng.state.mode === 'rolling' && eng.state.isPlaying, '完了後に圧延を再開していません');
            assert(seenStages.size >= 5, 'サブフェーズ遷移数が不足: ' + seenStages.size);
        });

        runCase('N-06', '正常系(回帰)', '工程手動ジャンプおよび再生速度変更の動作', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            const targetIdx = eng.state.steps.length - 1;
            assert(eng.jumpToStep(targetIdx) === true, '最終工程ジャンプ失敗');
            assert(eng.state.stepIndex === targetIdx, 'stepIndex不一致');
            assert(eng.setSpeedMultiplier(2.0) === true, '速度設定失敗');
            assert(eng.state.speedMultiplier === 2.0, '速度倍率不一致');
        });

        runCase('N-07', '正常系(V2統合)', '実アプリDOM・3Dシーン・全166機器タグ付け・ハウジング自動透過', function () {
            const iframe = document.getElementById('app-frame');
            const appWin = iframe && iframe.contentWindow;
            assert(appWin && appWin.ZRM && appWin.ZRM.app, '実アプリ(src/index.html)が起動していません');

            const app = appWin.ZRM.app;
            const indexedIds = app.interactionMgr.getIndexedEquipmentIds();
            assert(indexedIds.length === 166, '3Dシーンにタグ付けされた機器数が166ではありません: ' + indexedIds.length);

            app.interactionMgr.setHousingTransparent(false);
            assert(app.interactionMgr.selectEquipment('wr_rolls', false) === true, 'wr_rolls選択失敗');
            assert(app.interactionMgr.getHousingTransparent() === true, '内部機器選択時にハウジングが自動透過されませんでした');

            app.interactionMgr.setShowLabels(true);
            app.interactionMgr.updateLabels();
            const labelLayer = appWin.document.getElementById('label-3d-layer');
            assert(labelLayer && labelLayer.style.display === 'block', '3Dラベル表示切替が反映されません');
            app.interactionMgr.setShowLabels(false);

            assert(app.interactionMgr.selectEquipment(null, false) === true, '選択解除失敗');
            assert(app.interactionMgr.getSelectedId() === null, '選択IDがnullになっていません');
        });

        runCase('N-08', '正常系(V2新機能)', 'モノブロック / 分割ハウジング2パターン切替と上部昇降分離', function () {
            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;
            app.simEngine.setHousingType(true);
            assert(app.simEngine.state.housingType === 1, '分割ハウジングへ切り替わりませんでした');
            assert(app.simEngine.setManualOverride('splitHousingLift', 1) === true, '分割ハウジング昇降失敗');
            assert(app.simEngine.state.manualOverrides.splitHousingLift === 1, '昇降値が保持されていません');
            app.simEngine.setHousingType(false);
            app.simEngine.clearManualOverrides();
        });

        runCase('N-09', '正常系(V2新機能)', '対象機器単独選択時の単独動作確認UI生成と安全一時停止・解除', function () {
            const iframe = document.getElementById('app-frame');
            const appWin = iframe.contentWindow;
            const doc = appWin.document;
            const app = appWin.ZRM.app;

            app.simEngine.setPlaying(true);
            assert(app.interactionMgr.selectEquipment('por_peeler', false) === true, 'por_peeler選択失敗');
            const standaloneBox = doc.querySelector('.standalone-box');
            assert(standaloneBox !== null, '単独動作確認パネルが表示されていません');

            assert(app.simEngine.setManualOverride('porPeelerSwing', 1) === true, '単独動作設定失敗');
            assert(app.simEngine.state.isPlaying === false, '単独操作時に自動再生が安全停止しませんでした');

            app.simEngine.clearManualOverrides();
            assert(Object.keys(app.simEngine.state.manualOverrides).length === 0, '単独操作解除失敗');
        });

        runCase('N-10', '正常系(V2新機能)', '板形状(I-unit)プロファイル算出（耳波・中伸び・平坦）', function () {
            const calcShape = global.ZRM.computeShapeProfile;
            const edgeWave = calcShape(20);
            const centerBuckle = calcShape(-20);
            const flat = calcShape(0);
            assert(edgeWave.length === 21, 'プロファイル要素数が21ではありません');
            assert(edgeWave[0] > edgeWave[10], '耳波プロファイルで端部が中央より大きくなっていません');
            assert(centerBuckle[10] > centerBuckle[0], '中伸びプロファイルで中央が端部より大きくなっていません');
            assert(flat[0] === 0 && flat[10] === 0, '平坦時のプロファイルが0ではありません');
        });

        runCase('N-11', '正常系(V2新機能)', '地下B1F/電気室機器選択時の自動フロア透過連動', function () {
            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;

            app.interactionMgr.setFloor1Transparent(false);
            app.interactionMgr.selectEquipment('hpu_unit', false);
            assert(app.interactionMgr.getFloor1Transparent() === true, '地下B1F機器選択時に1F床が自動透過されませんでした');

            app.interactionMgr.setElecWallTransparent(false);
            app.interactionMgr.selectEquipment('zrm_er_mcc1', false);
            assert(app.interactionMgr.getElecWallTransparent() === true, '電気室機器選択時に電気室壁が自動透過されませんでした');

            app.interactionMgr.setFloor1Transparent(false);
            app.interactionMgr.setElecWallTransparent(false);
            app.interactionMgr.selectEquipment(null, false);
        });

        runCase('N-12', '正常系(PLTCM)', 'PLTCM 237機器・10ステップ連続通板/溶接中ルーパー払出/カローゼル旋回検証', function () {
            assert(Array.isArray(global.ZRM.PLTCM_EQUIPMENT_LIST) && global.ZRM.PLTCM_EQUIPMENT_LIST.length === 237,
                'PLTCM機器数が237ではありません: ' + (global.ZRM.PLTCM_EQUIPMENT_LIST ? global.ZRM.PLTCM_EQUIPMENT_LIST.length : 0));
            const eng = global.ZRM.createPltcmEngine(null);
            assert(eng.state.steps.length === 10, 'PLTCM工程数が10ではありません');

            // ステップ4(溶接停止・入側ルーパー払出中)へジャンプして状態を確認
            assert(eng.jumpToStep(3) === true, 'ステップ4ジャンプ失敗');
            eng.setPlaying(true);
            for (let i = 0; i < 120; i++) eng.update(0.1);        // 尾端を切って通し、溶接が始まる所まで進める
            assert(eng.state.telemetry.lineSpeedMpm >= 850, '溶接停止中にTCMライン速度が維持されていません');
            assert(eng.state.telemetry.directionText.indexOf('ルーパー吐出') !== -1, '溶接中のルーパー吐出状態が反映されていません');

            // 切断・払出しとカローゼル公転の工程
            const at = function (type) { return eng.state.steps.findIndex(function (q) { return q.type === type; }); };
            assert(eng.jumpToStep(at('rotary_shear_carousel')) === true, '切断工程へのジャンプ失敗');
            eng.update(0.1);
            assert(eng.state.telemetry.directionText.indexOf('シャー') !== -1, '切断工程の状態表示が不正です: ' + eng.state.telemetry.directionText);
            assert(eng.jumpToStep(at('inspect_wb_exit_crane')) === true, '公転工程へのジャンプ失敗');
            eng.update(0.1);
            assert(eng.state.telemetry.directionText.indexOf('カローゼル') !== -1, '公転工程の状態表示が不正です: ' + eng.state.telemetry.directionText);
        });

        runCase('N-13', '正常系(ライン切替)', 'ZRM ⇔ PLTCM リアルタイムライン切替と3D表示/UI連動検証', function () {
            const iframe = document.getElementById('app-frame');
            const doc = iframe.contentWindow.document;
            const app = iframe.contentWindow.ZRM.app;

            assert(typeof app.switchLine === 'function', 'switchLine関数が公開されていません');
            app.switchLine('pltcm');
            assert(app.getActiveLineId() === 'pltcm', 'PLTCMへの切替に失敗しました');
            assert(app.pltcmModel && app.pltcmModel.root.visible === true, 'PLTCM 3Dモデルが表示されていません');

            const leftTitle = doc.getElementById('left-panel-title');
            assert(leftTitle && leftTitle.textContent.indexOf('237機器') !== -1, 'PLTCM機器数見出しが更新されていません');
            const stepPills = doc.querySelectorAll('#step-pills .step-pill');
            assert(stepPills.length === 10, 'PLTCM工程ピルが10個ではありません: ' + stepPills.length);

            // ZRMへ復帰
            app.switchLine('zrm');
            assert(app.getActiveLineId() === 'zrm', 'ZRMへの復帰に失敗しました');
            assert(app.pltcmModel.root.visible === false, 'ZRM復帰後にPLTCMモデルが非表示になりませんでした');
            assert(leftTitle && leftTitle.textContent.indexOf('166機器') !== -1, 'ZRM機器数見出しに復帰しませんでした');
        });

        runCase('N-14', '正常系(PLTCM高度機能)', '連続圧延リピート循環・TCM 6Hi/地下透過連動・反転カローゼル角度検証', function () {
            const eng = global.ZRM.createPltcmEngine(null);
            eng.setContinuousRepeat(true);
            eng.setSpeedMultiplier(10.0);
            eng.jumpToStep(9); // 最終工程
            eng.setPlaying(true);
            for (let i = 0; i < 20; i++) eng.update(0.1); // 20秒相当進行 → 最終工程を完走
            assert(eng.state.cycleCount >= 1 && eng.state.stepIndex === 2,
                '連続リピートで定常サイクル(Step3)へ循環しませんでした: idx=' + eng.state.stepIndex);

            eng.setContinuousRepeat(false);
            eng.jumpToStep(9);
            eng.setPlaying(true);
            for (let i = 0; i < 20; i++) eng.update(0.1);
            assert(eng.state.isPlaying === false, '単発モードで最終工程の完了後に停止しませんでした');

            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;
            app.switchLine('pltcm');
            app.interactionMgr.setHousingTransparent(true);
            app.interactionMgr.setFloor1Transparent(true);
            app.interactionMgr.selectEquipment('pltcm_tcm', false);
            assert(app.interactionMgr.getHousingTransparent() === true, 'PLTCM TCM選択時にハウジング透過が維持されません');
            app.switchLine('zrm');
            app.interactionMgr.setHousingTransparent(false);
            app.interactionMgr.setFloor1Transparent(false);
            app.interactionMgr.selectEquipment(null, false);
        });

        runCase('N-15', '正常系(PLTCM実機精密化)', '5STD縦シャッター/長ストローク組替台車・3運転室・対面間欠抜取検査分岐検証', function () {
            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;
            const pe = app.pltcmEngine;
            const pm = app.pltcmModel;

            // 3運転室登録確認
            assert(global.ZRM.PLTCM_EQUIPMENT_MAP.pltcm_pulpit_entry &&
                global.ZRM.PLTCM_EQUIPMENT_MAP.pltcm_pulpit_trim &&
                global.ZRM.PLTCM_EQUIPMENT_MAP.pltcm_pulpit, '3運転室のいずれかが未定義です');
            assert(pm.rollChangerUnits && pm.rollChangerUnits.length === 5, '各STD長ストローク組替台車が5基ではありません');

            // ロール組替モード：RC1→RC2へ進めてシャッター開＆長ストローク台車前進を確認
            pe.setSpeedMultiplier(1.0);
            pe.startRollChange();
            assert(pe.state.mode === 'roll_change' && pe.state.steps.length === 3, 'PLTCMロール組替モード開始失敗');
            pe.setPlaying(true);
            for (let i = 0; i < 95; i++) pe.update(0.1); // RC1(5秒)完了→RC2中盤(4.5秒)
            assert(pm.standList[0].shutterDoor.position.y > 2.5, '組替時に縦型シャッターが開いていません');
            assert(pm.rollChangerUnits[0].carGrp.position.z < pm.layout.RC_WORK_Z + 0.05, '組替台車が長ストローク前進していません: z=' + pm.rollChangerUnits[0].carGrp.position.z);
            pe.reset();

            // 毎回検査台に行かない間欠分岐検証
            pe.setSamplingInspectionMode(false);
            pe.jumpToStep(9);
            assert(pe.isSamplingInspectionCycle() === false, '偶数サイクルで通常直行判定になりません');
            assert(pe.state.telemetry.directionText.indexOf('スキップ') !== -1, '通常直行時のメッセージが不適切です');

            pe.setSamplingInspectionMode(true);
            assert(pe.isSamplingInspectionCycle() === true, '抜取検査強制ONが機能していません');
            assert(pe.state.telemetry.directionText.indexOf('対面検査') !== -1, '抜取検査時のメッセージが不適切です');
            pe.setSamplingInspectionMode(false);
        });

        runCase('N-16', '正常系(PLTCM非干渉/新配置)', '上方溶接ループ・WS正面(+Z)検査POR・+X右流出側WB・POR/TR接線追従検証', function () {
            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;
            const pm = app.pltcmModel;
            assert(pm.inspPorCoil.group.position.z > 7.0, '検査PORがWS正面(+Z=7.8)に配置されていません: z=' + pm.inspPorCoil.group.position.z);
            const wpos = new (iframe.contentWindow.THREE.Vector3)();
            pm.setExitCarPose(0, 1.0, 0.5);
            pm.root.updateMatrixWorld(true);
            assert(pm.exitCarCoil.group.getWorldPosition(wpos).z >= 7.7, '出側カーがWS正面(+Z)検査位置へ到達していません: z=' + wpos.z);
            pm.setExitWbPose(0.5, 1.0);
            const shown = pm.exitWbCoils.filter(function (c) { return c.getRadius() > 0; });
            assert(shown.length > 0, '出側WB上にコイルがありません');
            shown.forEach(function (c, i) {
                assert(c.group.position.z === pm.layout.EXIT_WB_Z, '出側WBの列がずれています');
                assert(c.group.position.x > pm.layout.CAROUSEL_X, '出側WBがカローゼルより下流にありません');
                assert(i === 0 || c.group.position.x > shown[i - 1].group.position.x, '出側WBが+X右流になっていません');
            });
            pm.setPorTangents(0.84, 0.35, 1, 1);
            pm.setTrTangent(0.84, 1, 1);
            pm.setInspectionPose(0.5, 1.0);
            pm.setInspectionPose(0, 0);
            pm.setExitCarPose(0, 0, 0);
            pm.setExitWbPose(0, 0);
        });

        // ============================================================
        // 想定外テスト（異常系・境界値・エラーケース：12件）
        // ============================================================
        runCase('E-01', '想定外(異常系)', '不正なパス数指定(0, -3, 99, 文字列, null, NaN)の防御', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            const origCount = eng.state.passCount;
            [0, -3, 99, 'abc', null, NaN, undefined].forEach(function (bad) {
                assert(eng.setPassCount(bad) === false, '不正パス数を受理してしまいました: ' + bad);
            });
            assert(eng.state.passCount === origCount, '既存パス数が破壊されました');
        });

        runCase('E-02', '想定外(異常系)', '範囲外・非整数・不正型(null/boolean/空文字)での工程ステップジャンプ防御', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            eng.jumpToStep(2);
            [-1, 999, 1.5, NaN, null, undefined, false, true, '', 'step0'].forEach(function (badIdx) {
                assert(eng.jumpToStep(badIdx) === false, '不正ステップを受理してしまいました: ' + String(badIdx));
            });
            assert(eng.state.stepIndex === 2, '不正ジャンプ後に現在工程が変化しました');
        });

        runCase('E-03', '想定外(境界値)', '再生速度倍率の異常値拒否および上下限クランプ', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            [0, -1.5, NaN, Infinity, -Infinity, 'fast'].forEach(function (badSpd) {
                assert(eng.setSpeedMultiplier(badSpd) === false, '不正速度を受理してしまいました: ' + badSpd);
            });
            assert(eng.setSpeedMultiplier(100) === true && eng.state.speedMultiplier === 10.0, '上限クランプ(10.0)失敗');
            assert(eng.setSpeedMultiplier(0.01) === true && eng.state.speedMultiplier === 0.25, '下限クランプ(0.25)失敗');
        });

        runCase('E-04', '想定外(境界値)', '極端なΔt入力(9999秒, 負値, NaN, Infinity)でのフレーム飛び越し防止', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            eng.setPlaying(true);
            eng.update(9999);
            assert(eng.state.stepIndex === 0, 'Δt上限クランプが効かず工程を飛び越しました');
            eng.update(-50);
            eng.update(NaN);
            eng.update(Infinity);
            assert(isFinite(eng.state.stepElapsed) && eng.state.stepElapsed >= 0, 'stepElapsedがNaN/負値汚染されました');
        });

        runCase('E-05', '想定外(異常系)', '未定義機器ID・空文字の選択要求に対する安全拒否', function () {
            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;
            app.interactionMgr.selectEquipment('por', false);
            assert(app.interactionMgr.selectEquipment('unknown_machine_999', false) === false, '未定義IDを受理しました');
            assert(app.interactionMgr.selectEquipment('', false) === false, '空文字IDを受理しました');
            assert(app.interactionMgr.getSelectedId() === 'por', '元の選択状態が失われました');
        });

        runCase('E-06', '想定外(境界値)', 'コイル外径計算への負値・過大値・NaN・逆転半径入力の防御', function () {
            const calc = global.ZRM.calcCoilRadius;
            assert(calc(-10, 0.254, 0.88) === 0.254, '負の体積比クランプ失敗');
            assert(calc(2.5, 0.254, 0.88) === 0.88, '1.0超の体積比クランプ失敗');
            assert(isFinite(calc(NaN, 0.254, 0.88)), 'NaN入力でNaN返却');
            assert(isFinite(calc(0.5, 0.95, 0.40)), '内径>=外径の異常入力で非有限値');
        });

        runCase('E-07', '想定外(割込み)', 'ロール組替中の工程ジャンプ・パス数変更・リセット割込み整合性', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            eng.startRollChange();
            eng.update(0.05);
            eng.update(0.05);
            assert(eng.state.mode === 'roll_change', '組替モードに入っていません');
            assert(eng.jumpToStep(1) === true, '組替中の工程ジャンプ失敗');
            assert(eng.state.mode === 'rolling' && eng.state.stepIndex === 1, '通常工程へ正常復帰しませんでした');
            eng.startRollChange();
            eng.reset();
            assert(eng.state.mode === 'rolling' && !eng.state.isPlaying && eng.state.stepIndex === 0, 'リセット復帰失敗');
        });

        runCase('E-08', '想定外(セキュリティ/UI)', '機器検索ボックスへのXSS文字列・特殊文字・該当なし入力の防御', function () {
            const iframe = document.getElementById('app-frame');
            const doc = iframe.contentWindow.document;
            const app = iframe.contentWindow.ZRM.app;
            const searchEl = doc.getElementById('equipment-search');

            app.uiCtrl.renderEquipmentTree('<img src=x onerror=alert(1)>');
            const treeEl = doc.getElementById('equipment-tree');
            assert(treeEl.querySelectorAll('img').length === 0, '検索結果にHTMLタグが注入されました');
            assert(treeEl.textContent.indexOf('該当する機器が見つかりませんでした') !== -1, '該当なしメッセージ未表示');

            if (searchEl) searchEl.value = '';
            app.uiCtrl.renderEquipmentTree('');
        });

        runCase('E-09', '想定外(エラー処理)', 'WebGLコンテナ未存在・不正初期化時の明確なエラーハンドリング', function () {
            let caught = null;
            try {
                global.ZRM.createSceneManager(null);
            } catch (err) {
                caught = err;
            }
            assert(caught !== null && caught.message.indexOf('コンテナ') !== -1, '適切なエラーメッセージが送出されませんでした');
        });

        runCase('E-10', '想定外(型防御/UI)', '不正boolean/空文字の速度・パス設定防御とサイドパネル開閉切替', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            assert(eng.setSpeedMultiplier(true) === false, 'boolean trueを速度として受理しました');
            assert(eng.setPassCount(null) === false, 'nullをパス数として受理しました');
            assert(eng.setPassCount('') === false, '空文字をパス数として受理しました');

            const iframe = document.getElementById('app-frame');
            const doc = iframe.contentWindow.document;
            const leftPanel = doc.getElementById('panel-left');
            const toggleBtn = doc.getElementById('btn-toggle-left');
            assert(leftPanel && toggleBtn, 'パネル開閉要素が見つかりません');
            const beforeHidden = leftPanel.classList.contains('is-hidden');
            toggleBtn.click();
            assert(leftPanel.classList.contains('is-hidden') !== beforeHidden, 'パネル開閉トグルが反応しません');
            toggleBtn.click();
        });

        runCase('E-11', '想定外(V2単独操作)', '単独動作確認オーバーライドへの空キー・NaN・Infinity入力防御', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            assert(eng.setManualOverride('', 1) === false, '空キーを受理しました');
            assert(eng.setManualOverride(null, 1) === false, 'nullキーを受理しました');
            assert(eng.setManualOverride('porExpand', NaN) === false, 'NaN値を受理しました');
            assert(eng.setManualOverride('porExpand', Infinity) === false, 'Infinity値を受理しました');
        });

        runCase('E-12', '想定外(V2板形状)', '板形状プロファイル計算へのNaN・非数値入力時の有限値保証', function () {
            const calcShape = global.ZRM.computeShapeProfile;
            const pNaN = calcShape(NaN);
            const pStr = calcShape('invalid');
            assert(pNaN.length === 21 && pNaN.every(function (v) { return isFinite(v); }), 'NaN入力で非有限値が出力されました');
            assert(pStr.length === 21 && pStr.every(function (v) { return isFinite(v); }), '不正文字列で非有限値が出力されました');
        });

        runCase('E-13', '想定外(PLTCM境界/型防御)', 'PLTCMエンジンの不正ステップ・不正速度・不正単独操作入力の防御', function () {
            const eng = global.ZRM.createPltcmEngine(null);
            [-1, 99, 1.5, NaN, null, 'step1', true].forEach(function (bad) {
                assert(eng.jumpToStep(bad) === false, 'PLTCM不正ステップを受理しました: ' + String(bad));
            });
            [0, -2, NaN, Infinity, 'fast', true].forEach(function (badSpd) {
                assert(eng.setSpeedMultiplier(badSpd) === false, 'PLTCM不正速度を受理しました: ' + String(badSpd));
            });
            assert(eng.setSpeedMultiplier(50) === true && eng.state.speedMultiplier === 10.0, 'PLTCM上限クランプ失敗');
            assert(eng.setManualOverride('', 1) === false, 'PLTCM空オーバーライドキーを受理しました');
            assert(eng.setManualOverride('looperEntryFill', NaN) === false, 'PLTCM NaNオーバーライドを受理しました');
            assert(eng.setManualOverride('carouselAngleDeg', Infinity) === false, 'PLTCM Infinityオーバーライドを受理しました');
        });

        runCase('E-14', '想定外(PLTCM新規機構防御)', 'PLTCM 6Hiアクチュエータ・ロール交換・昇降カー等へのNaN/範囲外境界入力防御', function () {
            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;
            const pm = app.pltcmModel;
            pm.setEntryCranePose(NaN, -10, false);
            pm.setTransferPose(999);
            pm.setEntryCarsPose(-5, 99, 5, -2);
            pm.setCarouselPose(2.5, -1, 5);
            pm.setExitCarPose(-1, 5);
            pm.setInspectionPose(NaN, 0);
            pm.setRollChangerPose(5, -2);
            pm.setTcmActuators(null);
            pm.setStripGeometryByWeld(1, 1, 1, 1);
            assert(isFinite(pm.por1Coil.group.position.x), '境界値入力で3D位置が非有限になりました');
        });

        runCase('E-15', '想定外(PLTCMループ/シャッター防御)', '縦シャッター・溶接前後U字ループ・2軸出側カーへのNaN/極端境界入力防御', function () {
            const iframe = document.getElementById('app-frame');
            const app = iframe.contentWindow.ZRM.app;
            const pm = app.pltcmModel;
            pm.setTcmShutters(NaN);
            assert(Math.abs(pm.standList[0].shutterDoor.position.y - pm.layout.SHUTTER_CLOSED_Y) < 1e-6, 'シャッターNaN入力で基準閉位置から逸脱しました');
            pm.setTcmShutters(999);
            assert(Math.abs(pm.standList[0].shutterDoor.position.y - pm.layout.SHUTTER_OPEN_Y) < 0.01, 'シャッター上限クランプ失敗: y=' + pm.standList[0].shutterDoor.position.y);
            pm.setWeldLoops(NaN, -5, NaN, Infinity, -1, 0);
            pm.setPorTangents(NaN, -5, NaN, Infinity);
            pm.setTrTangent(-99, NaN, 0);
            pm.setExitCarPose(NaN, 99, -10);
            assert(isFinite(pm.exitCarCoil.group.position.x) && isFinite(pm.exitCarCoil.group.position.z), '出側カー座標がNaN汚染されました');
            pm.setTcmShutters(0);
        });

        // ============================================================
        // V5 追加：詳細設備・質感・画質切替
        // ============================================================
        runCase('N-17', '正常系(V5詳細設備)', '追加47機器の3Dモデル1対1対応・解説・視点データの完全性', function () {
            const ctx = getApp();
            const Z = ctx.win.ZRM;
            assert(Z.ZRM_DETAIL_IDS.length === 19 && Z.PLTCM_DETAIL_IDS.length === 28, '追加機器数が想定と異なります');
            [[Z.ZRM_DETAIL_IDS, Z.EQUIPMENT_MAP, Z.EQUIPMENT_AREAS], [Z.PLTCM_DETAIL_IDS, Z.PLTCM_EQUIPMENT_MAP, Z.PLTCM_AREAS]].forEach(function (g) {
                const areaIds = g[2].map(function (a) { return a.id; });
                g[0].forEach(function (id) {
                    const eq = g[1][id];
                    assert(eq, 'マスターデータがありません: ' + id);
                    assert(areaIds.indexOf(eq.areaId) !== -1, 'エリアIDが不正です: ' + id);
                    assert(eq.description.length >= 20 && eq.specs.length >= 2, '解説または諸元が不足: ' + id);
                    [eq.cameraPos, eq.cameraTarget, eq.labelPos].forEach(function (v) {
                        assert(v.length === 3 && v.every(isFinite), '座標が不正です: ' + id);
                    });
                    assert(meshesOf(ctx.app.sceneMgr.scene, id).length > 0, '3Dモデルがありません: ' + id);
                });
            });
            // 3D側にデータの無いIDが無いこと
            ctx.app.sceneMgr.scene.traverse(function (o) {
                const id = o.isMesh && o.userData.equipmentId;
                assert(!id || Z.EQUIPMENT_MAP[id] || Z.PLTCM_EQUIPMENT_MAP[id] || Z.CGL_EQUIPMENT_MAP[id], '未登録の機器IDが3Dにあります: ' + id);
            });
        });

        runCase('N-18', '正常系(V5画質)', '画質4段階の切替・UI連動・影解像度・各画質で実際に描画されること', function () {
            const ctx = getApp();
            const pl = ctx.app.sceneMgr.pipeline;
            const before = pl.getQuality();
            const sel = ctx.win.document.getElementById('quality-select');
            const gl = ctx.app.sceneMgr.renderer.getContext();
            const w = gl.drawingBufferWidth;
            try {
                ['minimal', 'low', 'standard', 'high'].forEach(function (q) {
                    sel.value = q;
                    sel.dispatchEvent(new ctx.win.Event('change'));
                    assert(pl.getQuality() === q, 'UIから画質が切り替わりません: ' + q);
                    assert(ctx.app.sceneMgr.mainLight.shadow.mapSize.width === ctx.win.ZRM.RENDER_QUALITY_PRESETS[q].shadowSize, '影の解像度が不一致: ' + q);
                    ctx.app.sceneMgr.render();
                    const px = new Uint8Array(4 * 16);
                    const seen = new Set();
                    for (let i = 1; i < 8; i++) {
                        gl.readPixels(Math.floor(gl.drawingBufferWidth * i / 8), Math.floor(gl.drawingBufferHeight / 2), 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, px);
                        seen.add(px[0] + ',' + px[1] + ',' + px[2]);
                    }
                    assert(seen.size >= 3, '画面が単色です（描画されていません）: ' + q);
                });
                assert(w > 0, '描画領域がありません');
            } finally {
                pl.setQuality(before);
                sel.value = before;
            }
        });

        runCase('N-19', '正常系(V5照明)', '影の範囲が注視点に追従し、長いPLTCM全域で有効であること', function () {
            const s = getApp().app.sceneMgr;
            const pos = s.camera.position.toArray();
            const tgt = s.controls.target.toArray();
            [-50, 0, 37, 60].forEach(function (x) {
                s.camera.position.set(x, 6, 12);
                s.controls.target.set(x, 1.5, 0);
                s.update(0);
                const d = s.mainLight.target.position.distanceTo(s.controls.target);
                assert(d < 1.0, '影の中心が注視点から離れています: x=' + x + ' 距離=' + d.toFixed(2));
            });
            s.camera.position.fromArray(pos);
            s.controls.target.fromArray(tgt);
            s.update(0);
        });

        runCase('N-20', '正常系(V5描画負荷)', '静止部品の結合で三角形数を保ったまま描画部品数を抑えること', function () {
            const ctx = getApp();
            const T = ctx.win.THREE;
            const Z = ctx.win.ZRM;
            const mat = new T.MeshStandardMaterial();
            const g = new T.Group();
            let tris = 0;
            for (let i = 0; i < 6; i++) {
                const m = Z.makeBox(1, 1, 1, mat, i, 0, 0);
                tris += m.geometry.index.count / 3;
                g.add(m);
            }
            Z.compactGroup(g);
            assert(g.children.length === 1, '同一マテリアルが1つに結合されていません');
            const geo = g.children[0].geometry;
            assert((geo.index ? geo.index.count : geo.attributes.position.count) / 3 === tris, '結合で三角形数が変わりました');
            geo.computeBoundingBox();
            assert(Math.abs(geo.boundingBox.max.x - 5.5) < 1e-4, '結合で位置がずれました');
            let count = 0;
            // 電気室棟の中身は、見る時だけ描くため別に数える（test_suite_v9.js の N-60）
            const rooms = ctx.app.pltcmModel.elec.buildings.map(function (b) { return b.group; });
            (function walk(o) {
                if (rooms.indexOf(o) !== -1) return;
                if (o.isMesh) count += 1;
                o.children.forEach(walk);
            })(ctx.app.pltcmModel.root);
            assert(count < 2300, 'PLTCMの描画部品が多すぎます: ' + count);
        });

        runCase('N-21', '正常系(V5非干渉)', '扉スラスト受けの退避とTCMチョックのロールシフト追従', function () {
            const ctx = getApp();
            const T = ctx.win.THREE;
            const mill = ctx.app.models.mill;
            const th = mill.doorPivot.userData.thrustUnit;
            assert(th, 'スラスト受けが扉に付いていません');
            mill.setDoorOpenRatio(0);
            assert(Math.abs(th.scale.z - 1) < 1e-6, '閉位置でスラスト受けが伸びていません');
            mill.doorPivot.updateMatrixWorld(true);
            // ワークロール端のつかみ部は z=+0.94 まで
            assert(new T.Box3().setFromObject(th).min.z > 0.94, '閉位置でワークロール端に重なります');
            mill.setDoorOpenRatio(1);
            mill.doorPivot.updateMatrixWorld(true);
            assert(new T.Box3().setFromObject(th).max.x < -1.0, '開位置で組替台車の通路へはみ出します');
            mill.setDoorOpenRatio(0);

            const pm = ctx.app.pltcmModel;
            const st = pm.standList[0];
            pm.setTcmActuators({ imrShift: 1, wrShift: -1 });
            assert(Math.abs(st.imrU.position.z) > 0.1, 'IMRがシフトしていません');
            assert(st.chocks.imrU.position.z === st.imrU.position.z && st.chocks.imrL.position.z === st.imrL.position.z, 'IMRチョックが追従していません');
            assert(st.chocks.wrU.position.z === st.wrU.position.z, 'WRチョックが追従していません');
            pm.setTcmActuators({ imrShift: 0, wrShift: 0 });
        });

        runCase('N-22', '正常系(V5建屋)', '俯瞰時は屋根骨組みを隠し、床視点では表示・外壁はクリック対象外', function () {
            const ctx = getApp();
            [ctx.app.models.facility, ctx.app.pltcmModel.facility].forEach(function (f) {
                f.updateView({ position: { y: 30 } });
                assert(f.roofGroup.visible === false, '俯瞰で屋根骨組みが隠れません');
                f.updateView({ position: { y: 3 } });
                assert(f.roofGroup.visible === true, '床視点で屋根骨組みが表示されません');
            });
            ['zrm_building_shell', 'pltcm_building_shell'].forEach(function (id) {
                meshesOf(ctx.app.sceneMgr.scene, id).forEach(function (m) {
                    assert(m.userData.noPick === true, '外壁がクリックを遮ります: ' + id);
                });
            });
        });

        runCase('E-16', '想定外(V5画質/保存値)', '不正な画質指定と改ざんされた保存値の拒否', function () {
            const ctx = getApp();
            const pl = ctx.app.sceneMgr.pipeline;
            const before = pl.getQuality();
            [null, undefined, '', 'ultra', '__proto__', 'constructor', 'toString', NaN, 1, true, {}, ['high']].forEach(function (bad) {
                assert(pl.setQuality(bad) === false, '不正な画質を受理しました: ' + String(bad));
                assert(pl.getQuality() === before, '不正入力で画質が変わりました');
            });
            const key = 'zrm.renderQuality';
            const saved = ctx.win.localStorage.getItem(key);
            try {
                ['<img src=x onerror=alert(1)>', '__proto__', '{"a":1}'].forEach(function (v) {
                    ctx.win.localStorage.setItem(key, v);
                    const s = ctx.app.sceneMgr;
                    const p = ctx.win.ZRM.createRenderPipeline(s.renderer, s.scene, s.camera, null);
                    assert(p.getQuality() === 'standard', '改ざんされた保存値を採用しました: ' + v);
                });
            } finally {
                if (saved === null) ctx.win.localStorage.removeItem(key);
                else ctx.win.localStorage.setItem(key, saved);
            }
        });

        runCase('E-17', '想定外(V5質感)', '汚れ強度へのNaN・無限大・範囲外・文字列入力の防御', function () {
            const Z = getApp().win.ZRM;
            const before = Z.getWeatherStrength();
            [NaN, Infinity, -Infinity, -5, 99, 'abc', null, undefined, {}].forEach(function (v) {
                Z.setWeatherStrength(v);
                const now = Z.getWeatherStrength();
                assert(typeof now === 'number' && now >= 0 && now <= 1, '汚れ強度が範囲外です: ' + String(v) + ' → ' + now);
            });
            Z.setWeatherStrength(before);
        });

        runCase('E-18', '想定外(V5形状生成)', '寸法0・負値・NaN・文字列でも頂点が有限値であること', function () {
            const Z = getApp().win.ZRM;
            [[0, 1, 1], [-1, 1, 1], [NaN, 1, 1], [1, Infinity, 1], ['a', null, undefined]].forEach(function (d) {
                [Z.createBevelBox(d[0], d[1], d[2]), Z.createBevelCylinder(d[0], d[1], d[2])].forEach(function (geo) {
                    const arr = geo.attributes.position.array;
                    assert(arr.length > 0 && Array.prototype.every.call(arr, isFinite), '非有限の頂点: ' + d.join(','));
                });
            });
        });

        runCase('E-19', '想定外(V5データ追記)', '機器データの二重登録・不正引数の防御', function () {
            const Z = getApp().win.ZRM;
            const n = Z.EQUIPMENT_LIST.length;
            const areaN = Z.EQUIPMENT_AREAS.length;
            const dup = [{ id: 'mill_oil_pan', name: '重複' }];
            const added = Z.appendDetailEquipment(Z.EQUIPMENT_AREAS, Z.EQUIPMENT_AREAS[areaN - 1], Z.EQUIPMENT_LIST, Z.EQUIPMENT_MAP, dup);
            assert(added === 0 && Z.EQUIPMENT_LIST.length === n && Z.EQUIPMENT_AREAS.length === areaN, '二重登録されました');
            assert(Z.EQUIPMENT_MAP.mill_oil_pan.name !== '重複', '既存データが上書きされました');
            assert(Z.appendDetailEquipment(null, null, null, null, dup) === 0, '不正引数を拒否できません');
        });

        runCase('E-20', '想定外(V5結合処理)', '空・null・参照中部品を含む結合要求の防御', function () {
            const ctx = getApp();
            const T = ctx.win.THREE;
            const Z = ctx.win.ZRM;
            [null, undefined, {}, 5].forEach(function (bad) {
                Z.compactGroup(bad);
                Z.mergeDirect(bad, null);
                assert(Z.trimShadowCasters(bad) === 0, '不正引数を処理しました');
            });
            assert(Z.compactGroup(new T.Group()).children.length === 0, '空グループで部品が増えました');
            const mat = new T.MeshStandardMaterial();
            const g = new T.Group();
            const moving = Z.makeBox(1, 1, 1, mat, 0, 0, 0);
            g.add(moving, Z.makeBox(1, 1, 1, mat, 2, 0, 0), Z.makeBox(1, 1, 1, mat, 4, 0, 0));
            Z.mergeDirect(g, [moving]);
            assert(moving.parent === g, '可動部品まで結合されました');
        });

        runCase('E-21', '想定外(V5視点連動)', '不正なカメラ・不正なライン指定でも表示が壊れないこと', function () {
            const app = getApp().app;
            [null, undefined, {}, { position: null }].forEach(function (c) { app.models.facility.updateView(c); });
            [null, '', '__proto__', 'CGL', 99].forEach(function (l) {
                app.sceneMgr.setLineLighting(l);
                app.switchLine(l);
                assert(app.getActiveLineId() === 'zrm', '不正なラインへ切り替わりました: ' + String(l));
            });
            app.sceneMgr.setLineLighting('zrm');
            app.sceneMgr.render();
        });

        // ============================================================
        // V6 追加：実機準拠の造形・配置・工程連続性
        // ============================================================
        /** 工程位置(step, t, cycle)の姿勢にする */
        function pose(app, step, t, cyc) {
            const e = app.pltcmEngine;
            if (e.state.mode !== 'rolling') e.reset();
            e.state.cycleCount = cyc;
            e.state.stepIndex = step;
            e.state.stepElapsed = e.state.steps[step].durationSec * t;
            e.state.manualOverrides = {};
            e.setSamplingInspectionMode(false);
        }
        /** 見えているコイルの [x, y, z, 半径, 幅倍率] を集める */
        function coilsOf(ctx) {
            const pm = ctx.app.pltcmModel;
            const v = new ctx.win.THREE.Vector3();
            const out = [];
            pm.root.updateMatrixWorld(true);
            const add = function (h, tag) {
                const r = h.getRadius();
                if (!(r > 0)) return;
                let p = h.group;
                while (p && p !== pm.root) { if (!p.visible) return; p = p.parent; }
                h.group.getWorldPosition(v);
                out.push({ tag: tag, v: [v.x, v.y, v.z, r, h.group.scale.z] });
            };
            pm.wbCoils.forEach(function (h) { add(h, 'wb'); });
            pm.carCoils.forEach(function (h) { add(h, 'car'); });
            pm.trCoils.forEach(function (h) { add(h, 'tr'); });
            pm.exitWbCoils.forEach(function (h) { add(h, 'ewb'); });
            pm.carriers.forEach(function (c) { add(c.coil, 'agv'); });
            add(pm.transferCoil, 'transfer');
            add(pm.por1Coil, 'por1');
            add(pm.por2Coil, 'por2');
            add(pm.exitCarCoil, 'exitCar');
            add(pm.inspPorCoil, 'insp');
            return out;
        }

        runCase('N-23', '正常系(V6配置)', 'スタンド等間隔・機器の並び順・設備間隔が実機の流れに合うこと', function () {
            const L = getApp().win.ZRM.PLTCM_LAYOUT;
            const pitch = L.STAND_X[1] - L.STAND_X[0];
            assert(L.STAND_X.length === 5 && pitch >= 4.0 && pitch <= 6.0, 'スタンド間隔が実機の範囲外です: ' + pitch);
            for (let i = 1; i < 5; i++) assert(Math.abs(L.STAND_X[i] - L.STAND_X[i - 1] - pitch) < 1e-9, 'スタンド間隔が不揃いです');
            const order = [L.ENTRY_STATIONS[0], L.POR1.x, L.POR2.x, L.WELDER_X, L.LOOPERS.entry.x0, L.LEVELER_X, L.TANK_X[0], L.TANK_X[1], L.TANK_X[2],
                L.RINSE_X, L.DRYER_X, L.LOOPERS.mid.x0, L.NOTCHER_X, L.TRIMMER_X, L.BRIDLES[4], L.LOOPERS.pre.x0, L.IH_X, L.BRIDLES[5], L.STAND_X[0], L.STAND_X[4], L.SHEAR_X, L.CAROUSEL_X, L.EXIT_STATIONS[3]];
            order.forEach(function (x, i) {
                assert(isFinite(x), '配置値が未定義です: ' + i);
                assert(i === 0 || x > order[i - 1], 'ラインの流れ順になっていません: ' + i + ' ' + order[i - 1] + '→' + x);
            });
            assert(L.EXIT_STATIONS[0] > L.CAROUSEL_X && L.BUILDING.xMax > L.EXIT_STATIONS[3] + 5, '建屋内に収まっていません');
        });

        runCase('N-24', '正常系(V6視点)', '既存3ラインの全638機器の視点・ラベルが実際の3D位置を指すこと', function () {
            const ctx = getApp();
            const T = ctx.win.THREE;
            const Z = ctx.win.ZRM;
            const bad = [];
            ctx.app.switchLine('cgl');
            ctx.app.switchLine('pltcm');
            pose(ctx.app, 2, 0.5, 0);
            ctx.app.sceneMgr.scene.updateMatrixWorld(true);
            const boxes = {};
            ctx.app.sceneMgr.scene.traverse(function (o) {
                const id = o.isMesh && o.userData.equipmentId;
                if (!id) return;
                if (!boxes[id]) boxes[id] = new T.Box3();
                boxes[id].union(new T.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld));
            });
            const list = Z.EQUIPMENT_LIST.concat(Z.PLTCM_EQUIPMENT_LIST, Z.CGL_EQUIPMENT_LIST);
            list.forEach(function (eq) {
                const b = boxes[eq.id];
                if (!b) { bad.push(eq.id + '(モデル無し)'); return; }
                const dt = b.distanceToPoint(new T.Vector3().fromArray(eq.cameraTarget));
                const dl = b.distanceToPoint(new T.Vector3().fromArray(eq.labelPos));
                if (dt > 1.5 || dl > 2.5) bad.push(eq.id + '(注視' + dt.toFixed(1) + 'm ラベル' + dl.toFixed(1) + 'm)');
            });
            ctx.app.switchLine('zrm');
            assert(list.length === 638, '機器数が638ではありません: ' + list.length);
            assert(bad.length === 0, '視点が機器から外れています: ' + bad.join(' / '));
        });

        runCase('N-25', '正常系(V6工程連続性)', '工程の切替わりでコイルが出現・消失・瞬間移動しないこと（2サイクル）', function () {
            const ctx = getApp();
            const app = ctx.app;
            app.switchLine('pltcm');
            app.pltcmEngine.setPlaying(false);
            const seq = [];
            for (let i = 1; i < 10; i++) seq.push([i, 0]);
            for (let i = 2; i < 10; i++) seq.push([i, 1]);
            seq.push([2, 2]);
            const errs = [];
            for (let i = 1; i < seq.length; i++) {
                pose(app, seq[i - 1][0], 1, seq[i - 1][1]);
                const a = coilsOf(ctx);
                pose(app, seq[i][0], 0, seq[i][1]);
                const rest = coilsOf(ctx);
                a.forEach(function (c) {
                    const k = rest.findIndex(function (d) { return c.v.every(function (x, n) { return Math.abs(x - d.v[n]) < 0.06; }); });
                    if (k >= 0) rest.splice(k, 1); else errs.push(seq[i - 1].join('-') + '終了時の' + c.tag);
                });
                rest.forEach(function (d) { errs.push(seq[i].join('-') + '開始時の' + d.tag); });
            }
            app.pltcmEngine.reset();
            app.switchLine('zrm');
            assert(errs.length === 0, 'コイルが不連続です: ' + errs.join(' / '));
        });

        runCase('N-26', '正常系(V6ロール組替)', '台車前進→旧ロール引抜→新ロール挿入の順序とシャッター連動', function () {
            const app = getApp().app;
            const pm = app.pltcmModel;
            const L = pm.layout;
            // シャッター閉ではプッシュプラーがカバー内へ入らない
            pm.setTcmShutters(0);
            const blocked = pm.setRollChangerPose(1, 1);
            assert(blocked.limited === true, 'シャッター閉のままプッシュプラーが全伸長しました');
            const tip = L.RC_WORK_Z + 1.65 - blocked.ext * L.RC_WORK_Z;
            assert(tip > L.ENCLOSURE.z, 'シャッター閉のまま先端が防音カバーへ入りました: z=' + tip);
            pm.setTcmShutters(1);
            const free = pm.setRollChangerPose(1, 1);
            assert(free.limited === false && free.ext === 1, 'シャッター全開で伸長できません');
            pm.setRollChangerPose(0, 0);
            pm.setTcmShutters(0);
            const e = app.pltcmEngine;
            e.setSpeedMultiplier(1);
            e.startRollChange();
            let removed = false;
            let zMin = Infinity;
            for (let i = 0; i < 440 && e.state.mode === 'roll_change'; i++) {
                e.update(0.1);
                zMin = Math.min(zMin, pm.rollChangerUnits[2].carGrp.position.z);
                if (!pm.standList[2].wrU.visible) removed = true;
            }
            assert(e.state.isPlaying && e.state.mode === 'rolling', '組替が完了しません');
            assert(removed, '旧ロールがミルから抜けていません');
            assert(pm.standList[2].wrU.visible === true, '新ロールが入っていません');
            assert(Math.abs(zMin - L.RC_WORK_Z) < 0.05, '台車が作業位置まで前進していません: ' + zMin);
            e.reset();
        });

        runCase('N-27', '正常系(V6単発運転)', '単発運転は最終姿勢で停止し、再生で次サイクルへ進むこと', function () {
            const eng = global.ZRM.createPltcmEngine(null);
            eng.setContinuousRepeat(false);
            eng.setSpeedMultiplier(10);
            eng.jumpToStep(9);
            eng.setPlaying(true);
            for (let i = 0; i < 40 && eng.state.isPlaying; i++) eng.update(0.1);
            assert(!eng.state.isPlaying && eng.state.stepIndex === 9, '最終工程で停止していません');
            assert(eng.state.cycleCount === 0, '停止した時点でリールの役割が入れ替わりました');
            eng.setPlaying(true);
            eng.update(0.1);
            assert(eng.state.cycleCount === 1 && eng.state.stepIndex === 2 && eng.state.isPlaying, '再生で次サイクルへ進みません');
        });

        runCase('N-28', '正常系(V6描画省略)', '閉じた防音カバー内だけを省略し、透過・扉開・ライン切替で元へ戻すこと', function () {
            const app = getApp().app;
            const s = app.sceneMgr;
            const pm = app.pltcmModel;
            app.switchLine('pltcm');
            app.pltcmEngine.setPlaying(false);
            app.interactionMgr.selectEquipment(null, false);
            app.interactionMgr.setHousingTransparent(false);
            app.interactionMgr.setFloor1Transparent(false);
            s.update(5);        // ライン切替で始まった視点移動を終わらせてから、カメラを置く
            const L = pm.layout;
            s.camera.position.set(L.STAND_X[2], 3, 11);
            s.controls.target.set(L.STAND_X[2], 1.6, 0);
            const wr = pm.standList[2].wrU;
            let probe = null;
            wr.traverse(function (o) { if (!probe && o.isMesh) probe = o; });
            const seen = function () { s.update(0); s.render(); return probe.layers.test(s.camera.layers); };
            pm.setTcmShutters(0);
            assert(seen() === false, '閉じたカバー内のロールが省略されていません');
            assert(pm.standList[2].shutterDoor.isMesh ? pm.standList[2].shutterDoor.layers.test(s.camera.layers) : true, 'シャッターまで消えました');
            app.interactionMgr.setHousingTransparent(true);
            assert(seen() === true, '透過表示にしてもロールが見えません');
            app.interactionMgr.setHousingTransparent(false);
            pm.setTcmShutters(0.2);
            assert(seen() === true, 'シャッターが開いてもロールが見えません');
            pm.setTcmShutters(0);
            seen();
            app.switchLine('zrm');
            assert(probe.layers.test(s.camera.layers), 'ライン切替で描画対象へ戻っていません');
        });

        runCase('N-29', '正常系(V6カローゼル)', '180°旋回で2本のマンドレルの巻取側・払出側が入れ替わること', function () {
            const ctx = getApp();
            const pm = ctx.app.pltcmModel;
            const L = pm.layout;
            const v = new ctx.win.THREE.Vector3();
            const at = function (i) { pm.root.updateMatrixWorld(true); return pm.trCoils[i].group.getWorldPosition(v).clone(); };
            pm.setCarouselPose(0, 0, 1);
            const a = [at(0), at(1)];
            assert(a[0].x < L.CAROUSEL_X && a[1].x > L.CAROUSEL_X, '巻取側・払出側の位置が不正です');
            pm.setCarouselPose(1, 0, 1);
            const b = [at(0), at(1)];
            assert(b[0].distanceTo(a[1]) < 0.01 && b[1].distanceTo(a[0]) < 0.01, '旋回後に入れ替わっていません');
            assert(Math.abs(b[0].x - L.EXIT_X) < 0.05, '払出側がコイルカーの位置と合いません');
            pm.setCarouselPose(0, 0, 1);
        });

        runCase('N-30', '正常系(V6 ZRM)', '透過時に前面扉も透け、解除で元の材質へ戻ること', function () {
            const app = getApp().app;
            const mill = app.models.mill;
            const door = [];
            mill.doorPivot.traverse(function (o) { if (o.isMesh && o.userData.equipmentId === 'mill_front_door') door.push(o); });
            const clear = function () { return door.every(function (o) { return o.material.transparent && o.material.opacity < 0.5; }); };
            const solid = function () { return door.every(function (o) { return o.material.opacity === 1 || o.userData.glassDoor; }); };
            const im = app.interactionMgr;
            door.forEach(function (o) { if (o.material.opacity < 1) o.userData.glassDoor = true; });
            im.selectEquipment(null, false);
            im.setHousingTransparent(false);
            assert(door.length > 0 && solid(), '通常時に前面扉が透けています');
            const ver = door[0].material.version;
            im.selectEquipment('wr_rolls', false);      // 内部機器の選択でハウジングが自動透過する
            assert(door[0].material.version > ver, '透過切替で描画プログラムが更新されません（不透明のまま描かれる）');
            assert(clear(), '内部機器を選んでも前面扉が透けません');
            im.selectEquipment('mill_front_door', false);
            assert(!clear(), '選択した前面扉が見えません');
            im.selectEquipment(null, false);
            assert(clear(), '選択解除後に透過表示へ戻りません');
            im.setHousingTransparent(false);
            assert(solid(), '前面扉の材質が元へ戻りません');
        });

        runCase('E-22', '想定外(V6可動部)', 'V6で追加した全可動部へのNaN・無限大・文字列・null入力', function () {
            const ctx = getApp();
            const pm = ctx.app.pltcmModel;
            const names = ['setEntryCranePose', 'setExitCranePose', 'setEntryConveyor', 'setExitConveyor', 'setBandCutterPose', 'setTransferPose', 'setCarPose', 'setWeldLoops', 'setWeldPose',
                'setCarouselPose', 'setTrSnubber', 'setExitCarPose', 'setInspectionPose', 'setRollChangerPose', 'setRollChangerState', 'setTcmActuators', 'setStripGeometryByWeld',
                'setPorTangents', 'rotateTr', 'rotateContinuousRolls'];
            [NaN, Infinity, -Infinity, 'abc', null, undefined].forEach(function (bad) {
                names.forEach(function (n) {
                    assert(typeof pm[n] === 'function', '公開関数がありません: ' + n);
                    try {
                        if (n === 'setCarPose') pm[n](0, bad, bad); else pm[n](bad, bad, bad, bad, bad);
                    } catch (err) { throw new Error(n + '(' + String(bad) + ') で例外: ' + err.message); }
                });
                [0, 1].forEach(function (i) { pm.setCarrierPose(i, bad, true, bad); });
            });
            pm.root.updateMatrixWorld(true);
            pm.root.traverse(function (o) {
                assert(o.matrixWorld.elements.every(isFinite), '非有限の姿勢になりました: ' + (o.userData.equipmentId || o.name || o.type));
            });
            ctx.app.pltcmEngine.reset();
        });

        runCase('E-23', '想定外(V6配置定義)', '配置定義は実行中に書き換えられないこと', function () {
            const Z = getApp().win.ZRM;
            const L = Z.PLTCM_LAYOUT;
            const x = L.STAND_X[0];
            try { L.STAND_X[0] = 999; } catch (e) { /* 厳格モードでは例外になる */ }
            try { L.CAROUSEL_X = -1; } catch (e) { /* 同上 */ }
            try { L.BUILDING.xMax = 0; } catch (e) { /* 同上 */ }
            assert(Object.isFrozen(L) && Object.isFrozen(L.STAND_X) && L.STAND_X[0] === x && L.CAROUSEL_X > 0 && L.BUILDING.xMax > 0, '配置定義が書き換えられました');
            assert(Object.isFrozen(Z.ZRM_LAYOUT), 'ZRMの配置定義が保護されていません');
        });

        runCase('E-24', '想定外(V6床分割)', '穴の重複・範囲外・nullでも床面積が正しいこと', function () {
            const Z = getApp().win.ZRM;
            const area = function (holes) { let s = 0; Z.tileFloor(0, 10, 0, 10, holes, function (w, d) { assert(w > 0 && d > 0, '幅または奥行が0以下です'); s += w * d; }); return s; };
            assert(Math.abs(area(null) - 100) < 1e-9, '穴なしの面積が不正です');
            assert(Math.abs(area([{ x0: 20, x1: 30, z0: 0, z1: 5 }]) - 100) < 1e-9, '範囲外の穴で床が欠けました');
            assert(Math.abs(area([{ x0: 2, x1: 4, z0: 2, z1: 4 }, { x0: 3, x1: 5, z0: 3, z1: 5 }]) - 93) < 1e-9, '重なった穴の面積が不正です');
            assert(Math.abs(area([{ x0: -5, x1: 15, z0: -5, z1: 15 }])) < 1e-9, '全面の穴で床が残りました');
        });

        runCase('E-25', '想定外(V6接線計算)', 'コイル内部の点・半径0・NaNでも接点が有限値であること', function () {
            const Z = getApp().win.ZRM;
            [[0, 0, 1, 0, 0], [0, 0, 1, 0.5, 0], [0, 0, 0, 3, 3], [0, 0, NaN, 3, 3], [0, 0, 1, NaN, 3], [0, 0, 1, Infinity, 3]].forEach(function (a) {
                const p = Z.upperTangent.apply(null, a);
                assert(p.length === 2 && p.every(isFinite), '非有限の接点: ' + a.join(','));
            });
            const q = Z.upperTangent(0, 0, 1, 5, 0);
            assert(Math.abs(Math.hypot(q[0], q[1]) - 1) < 1e-9 && q[1] > 0, '正しい接点になっていません');
        });

        runCase('E-26', '想定外(V6描画省略)', '不正な画面高さ・不正な囲い・消えた部品でも描画が止まらないこと', function () {
            const s = getApp().app.sceneMgr;
            [NaN, 0, -5, Infinity, undefined, 'x'].forEach(function (h) { s.culler.update(h); });
            [null, undefined, 5, 'x'].forEach(function (f) { s.setCullingScope(f); s.render(); });
            s.setCullingScope(function () { return null; });
            s.render();
            s.setCullingScope(null);
            assert(s.culler.getItemCount() > 0, '判定対象が空です');
        });

        runCase('E-27', '想定外(V6割込み)', '組替・検査・工程移動を無作為に割り込ませても姿勢が壊れないこと', function () {
            const app = getApp().app;
            const e = app.pltcmEngine;
            const pm = app.pltcmModel;
            app.switchLine('pltcm');
            let seed = 20261223;
            const rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
            for (let i = 0; i < 150; i++) {
                const k = Math.floor(rnd() * 7);
                if (k === 0) e.startRollChange();
                else if (k === 1) e.reset();
                else if (k === 2) e.jumpToStep(Math.floor(rnd() * 12) - 1);
                else if (k === 3) e.setSamplingInspectionMode(rnd() > 0.5);
                else if (k === 4) e.setContinuousRepeat(rnd() > 0.5);
                else if (k === 5) e.setManualOverride('carouselAngle', rnd() * 3 - 1);
                else e.setPlaying(true);
                for (let j = 0; j < 4; j++) e.update(rnd() * 0.2);
            }
            pm.root.updateMatrixWorld(true);
            pm.root.traverse(function (o) { assert(o.matrixWorld.elements.every(isFinite), '非有限の姿勢: ' + (o.userData.equipmentId || o.type)); });
            e.setContinuousRepeat(true);
            e.setSamplingInspectionMode(false);
            e.reset();
            assert(pm.standList.every(function (st) { return st.wrU.visible; }), 'リセット後にロールが消えたままです');
            assert(Math.abs(pm.rollChangerUnits[0].carGrp.position.z - pm.layout.RC_WAIT_Z) < 0.01, 'リセット後に組替台車が戻っていません');
            app.switchLine('zrm');
        });

        runCase('E-28', '想定外(V6帯鋼)', '点が無い・1点・重複・NaNを含む帯鋼形状の防御', function () {
            const ctx = getApp();
            const Z = ctx.win.ZRM;
            const st = Z.createStrip({ stripSteel: new ctx.win.THREE.MeshStandardMaterial() }, 16, 0.004, 1.2);
            [[], [[0, 0]], [[0, 0], [0, 0], [1, 0]], [[0, 0], [NaN, 1], [2, 0]], null].forEach(function (p) {
                try { st.setPoints(p); } catch (err) { throw new Error('帯鋼の更新で例外: ' + JSON.stringify(p) + ' ' + err.message); }
                assert(Array.prototype.every.call(st.mesh.geometry.attributes.position.array, isFinite), '非有限の頂点: ' + JSON.stringify(p));
            });
        });

        // V7 追加分（test_suite_v7.js）
        global.runV7Tests(runCase, assert, getApp, meshesOf);
        // V8 追加分（test_suite_v8.js）
        global.runV8Tests(runCase, assert, getApp, meshesOf);
        // V9 追加分（test_suite_v9.js）
        global.runV9Tests(runCase, assert, getApp, meshesOf);
        // V10 追加分（test_suite_v10.js）
        global.runV10Tests(runCase, assert, getApp, meshesOf);
        // V11 追加分（test_suite_v11.js）
        global.runV11Tests(runCase, assert, getApp, meshesOf);
        // V12 追加分（test_suite_v12.js）
        global.runV12Tests(runCase, assert, getApp, meshesOf);
        global.runV13Tests(runCase, assert, getApp, meshesOf);
        global.runV14Tests(runCase, assert, getApp);
        global.runV15Tests(runCase, assert, getApp, meshesOf);
        global.runV16Tests(runCase, assert, getApp, meshesOf);
        global.runV17Tests(runCase, assert, getApp, meshesOf);
        global.runV18Tests(runCase, assert, getApp, meshesOf);
        global.runV19Tests(runCase, assert, getApp);
        global.runV20Tests(runCase, assert, getApp);
        global.runV21Tests(runCase, assert, getApp);
        global.runV22Tests(runCase, assert, getApp);
        global.runV23Tests(runCase, assert, getApp);
        global.runV24Tests(runCase, assert, getApp);
        global.runV25Tests(runCase, assert, getApp);
        global.runV26Tests(runCase, assert, getApp);
        global.runV27Tests(runCase, assert, getApp);
        global.runV28Tests(runCase, assert, getApp);
        global.runV29Tests(runCase, assert, getApp);
        global.runV30Tests(runCase, assert, getApp);
        global.runV31Tests(runCase, assert, getApp);
        global.runV33Tests(runCase, assert, getApp);
        global.runV34Tests(runCase, assert, getApp);
        global.runV35Tests(runCase, assert, getApp);
        global.runV36Tests(runCase, assert, getApp);
        global.runV37Tests(runCase, assert, getApp);
        global.runV38Tests(runCase, assert, getApp);
        global.runV39Tests(runCase, assert, getApp);
        global.runV40Tests(runCase, assert, getApp);
    }

    function renderSummary() {
        const passCount = results.filter(function (r) { return r.status === 'PASS'; }).length;
        const failCount = results.length - passCount;
        const unexpectedCount = results.filter(function (r) { return r.category.indexOf('想定外') !== -1; }).length;

        const summaryEl = document.getElementById('summary');
        const tbody = document.getElementById('results-body');
        const jsonEl = document.getElementById('json-output');

        summaryEl.textContent =
            '合計: ' + results.length + '件 | 合格: ' + passCount + '件 | 失敗: ' + failCount +
            '件 | うち想定外テスト: ' + unexpectedCount + '件';
        summaryEl.className = failCount === 0 ? 'summary-pass' : 'summary-fail';

        tbody.innerHTML = '';
        results.forEach(function (r) {
            const tr = document.createElement('tr');
            tr.innerHTML =
                '<td>' + r.id + '</td>' +
                '<td>' + r.category + '</td>' +
                '<td>' + r.title + '</td>' +
                '<td class="' + (r.status === 'PASS' ? 'st-pass' : 'st-fail') + '">' + r.status + '</td>' +
                '<td>' + r.durationMs + ' ms</td>' +
                '<td>' + (r.detail || '-') + '</td>';
            tbody.appendChild(tr);
        });

        jsonEl.textContent = JSON.stringify({
            total: results.length,
            passed: passCount,
            target: document.getElementById('app-frame').getAttribute('src'),
            failed: failCount,
            unexpectedCases: unexpectedCount,
            results: results
        }, null, 2);
        sendReport(jsonEl.textContent);
    }

    /** 実行スクリプトが同一PC内で待ち受けている場合だけ結果を返す（外部へは送信しない） */
    function sendReport(text) {
        const port = Number(query.get('report'));
        if (!Number.isInteger(port) || port < 1024 || port > 65535) return;
        fetch('http://127.0.0.1:' + port + '/', { method: 'POST', mode: 'no-cors', body: text }).catch(function () { /* 受信側終了済み */ })
            // 終わった画面が裏で描画を続けると、並列実行中のほかのテストが遅くなるので閉じる
            .then(function () { document.getElementById('app-frame').remove(); });
    }

    window.addEventListener('load', function () {
        const iframe = document.getElementById('app-frame');
        const started = performance.now();
        function checkAndRun() {
            if (performance.now() - started > 40000) {
                results.length = 0;
                results.push({ id: 'BOOT', category: '起動', title: '実アプリの起動', status: 'FAIL', durationMs: 40000, detail: '40秒以内に起動しませんでした' });
                renderSummary();
                return;
            }
            if (iframe.contentWindow && iframe.contentWindow.ZRM && iframe.contentWindow.ZRM.app) {
                runAllTests();
                renderSummary();
            } else {
                setTimeout(checkAndRun, 150);
            }
        }
        checkAndRun();
    });
})(window);
