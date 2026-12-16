/**
 * 20段リバースミル（ZRM）V2 自動テストスイート
 * 従来機能回帰テスト＋V2新機能テスト：正常系11件＋想定外テスト12件＝計23件
 */
(function (global) {
    'use strict';

    const results = [];

    function assert(condition, message) {
        if (!condition) {
            throw new Error(message || 'アサーション失敗');
        }
    }

    function runCase(id, category, title, fn) {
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
        runCase('N-01', '正常系', '全8エリア・69機器マスターデータの完全性とID一意性', function () {
            const areas = global.ZRM.EQUIPMENT_AREAS;
            const list = global.ZRM.EQUIPMENT_LIST;
            const map = global.ZRM.EQUIPMENT_MAP;
            assert(Array.isArray(areas) && areas.length === 8, 'エリア数が8ではありません');
            assert(Array.isArray(list) && list.length === 69, '機器数が69ではありません: ' + list.length);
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

        runCase('N-04', '正常系(回帰)', '拡張自動圧延フロー全工程完走（搬入→口出し→多パス→正面搬出）', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            eng.setPassCount(3);
            eng.setPlaying(true);
            let guard = 0;
            while (eng.state.cycleCount < 1 && guard < 2500) {
                eng.update(0.1);
                guard++;
            }
            assert(eng.state.cycleCount === 1, '1サイクル完走できませんでした');
            assert(eng.state.stepIndex === 0, '次サイクル先頭に戻っていません');
        });

        runCase('N-05', '正常系(回帰)', 'ロール組替6段階シーケンス完走と完了後自動停止', function () {
            const eng = global.ZRM.createSimulationEngine(null);
            const seenStages = new Set();
            eng.startRollChange();
            assert(eng.state.mode === 'roll_change', 'ロール組替モードへ遷移していません');
            for (let i = 0; i < 600; i++) {
                eng.update(0.08);
                seenStages.add(eng.state.telemetry.stageLabel);
                if (!eng.state.isPlaying) break;
            }
            assert(eng.state.rollChangeCompletedCount === 1, 'ロール組替完了カウント未増加');
            assert(!eng.state.isPlaying, '完了後に安全停止していません');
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

        runCase('N-07', '正常系(V2統合)', '実アプリDOM・3Dシーン・全69機器タグ付け・ハウジング自動透過', function () {
            const iframe = document.getElementById('app-frame');
            const appWin = iframe && iframe.contentWindow;
            assert(appWin && appWin.ZRM && appWin.ZRM.app, '実アプリ(src/index.html)が起動していません');

            const app = appWin.ZRM.app;
            const indexedIds = app.interactionMgr.getIndexedEquipmentIds();
            assert(indexedIds.length === 69, '3Dシーンにタグ付けされた機器数が69ではありません: ' + indexedIds.length);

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
            app.interactionMgr.selectEquipment('elec_mcc_panel', false);
            assert(app.interactionMgr.getElecWallTransparent() === true, '電気室機器選択時に電気室壁が自動透過されませんでした');

            app.interactionMgr.setFloor1Transparent(false);
            app.interactionMgr.setElecWallTransparent(false);
            app.interactionMgr.selectEquipment(null, false);
        });

        runCase('N-12', '正常系(PLTCM)', 'PLTCM 47機器・7ステップ連続通板/溶接中ルーパー払出/カローゼル旋回検証', function () {
            assert(Array.isArray(global.ZRM.PLTCM_EQUIPMENT_LIST) && global.ZRM.PLTCM_EQUIPMENT_LIST.length === 47,
                'PLTCM機器数が47ではありません: ' + (global.ZRM.PLTCM_EQUIPMENT_LIST ? global.ZRM.PLTCM_EQUIPMENT_LIST.length : 0));
            const eng = global.ZRM.createPltcmEngine(null);
            assert(eng.state.steps.length === 7, 'PLTCM工程数が7ではありません');

            // ステップ4(溶接停止・入側ルーパー払出中)へジャンプして状態を確認
            assert(eng.jumpToStep(3) === true, 'ステップ4ジャンプ失敗');
            eng.setPlaying(true);
            eng.update(0.5);
            assert(eng.state.telemetry.lineSpeedMpm >= 850, '溶接停止中にTCMライン速度が維持されていません');
            assert(eng.state.telemetry.directionText.indexOf('ルーパー吐出') !== -1, '溶接中のルーパー吐出状態が反映されていません');

            // ステップ6(フライングシャー切断・カローゼル180°旋回)へジャンプ
            assert(eng.jumpToStep(5) === true, 'ステップ6ジャンプ失敗');
            eng.update(0.8);
            assert(eng.state.telemetry.directionText.indexOf('カローゼル') !== -1 || eng.state.telemetry.directionText.indexOf('シャー') !== -1,
                'ステップ6のライン状態表示が不正です: ' + eng.state.telemetry.directionText);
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
            assert(leftTitle && leftTitle.textContent.indexOf('47機器') !== -1, 'PLTCM機器数見出しが更新されていません');
            const stepPills = doc.querySelectorAll('#step-pills .step-pill');
            assert(stepPills.length === 7, 'PLTCM工程ピルが7個ではありません: ' + stepPills.length);

            // ZRMへ復帰
            app.switchLine('zrm');
            assert(app.getActiveLineId() === 'zrm', 'ZRMへの復帰に失敗しました');
            assert(app.pltcmModel.root.visible === false, 'ZRM復帰後にPLTCMモデルが非表示になりませんでした');
            assert(leftTitle && leftTitle.textContent.indexOf('69機器') !== -1, 'ZRM機器数見出しに復帰しませんでした');
        });

        runCase('N-14', '正常系(PLTCM高度機能)', '連続圧延リピート循環・TCM 6Hi/地下透過連動・反転カローゼル角度検証', function () {
            const eng = global.ZRM.createPltcmEngine(null);
            eng.setContinuousRepeat(true);
            eng.setSpeedMultiplier(10.0);
            eng.jumpToStep(6); // Step 7
            eng.setPlaying(true);
            for (let i = 0; i < 20; i++) eng.update(0.1); // 20秒相当進行 → Step 7完走
            assert(eng.state.cycleCount >= 1 && eng.state.stepIndex === 2,
                '連続リピートで定常サイクル(Step3)へ循環しませんでした: idx=' + eng.state.stepIndex);

            eng.setContinuousRepeat(false);
            eng.jumpToStep(6);
            eng.setPlaying(true);
            for (let i = 0; i < 20; i++) eng.update(0.1);
            assert(eng.state.isPlaying === false, '単発モードでStep 7完了後に停止しませんでした');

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
            assert(pm.rollChangerUnits[0].carGrp.position.z < 5.0, '組替台車が長ストローク前進していません: z=' + pm.rollChangerUnits[0].carGrp.position.z);
            pe.reset();

            // 毎回検査台に行かない間欠分岐検証
            pe.setSamplingInspectionMode(false);
            pe.jumpToStep(6);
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
            pm.setExitCarPose(0, 1.0, 0.5);
            assert(pm.exitCarCoil.group.position.z >= 7.7, '出側カーがWS正面(+Z)検査位置へ到達していません');
            pm.setExitWbPose(0.5, 1.0);
            assert(pm.exitWbCoil.group.position.z === 3.6 && pm.exitWbCoil.group.position.x > 50.0, '出側WBが+X右流ライン上に配置されていません');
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
            assert(pm.standList[0].shutterDoor.position.y === 1.78, 'シャッターNaN入力で基準閉位置から逸脱しました');
            pm.setTcmShutters(999);
            assert(pm.standList[0].shutterDoor.position.y <= 3.80 && pm.standList[0].shutterDoor.position.y >= 3.70, 'シャッター上限クランプ失敗: y=' + pm.standList[0].shutterDoor.position.y);
            pm.setWeldLoops(NaN, -5, NaN, Infinity, -1, 0);
            pm.setPorTangents(NaN, -5, NaN, Infinity);
            pm.setTrTangent(-99, NaN, 0);
            pm.setExitCarPose(NaN, 99, -10);
            assert(isFinite(pm.exitCarCoil.group.position.x) && isFinite(pm.exitCarCoil.group.position.z), '出側カー座標がNaN汚染されました');
            pm.setTcmShutters(0);
        });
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
            failed: failCount,
            unexpectedCases: unexpectedCount,
            results: results
        }, null, 2);
    }

    window.addEventListener('load', function () {
        const iframe = document.getElementById('app-frame');
        function checkAndRun() {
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
