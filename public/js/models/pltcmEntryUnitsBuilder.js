/**
 * V6 PLTCM 入側ビルダー（クレーン〜溶接機）
 * ・Cフッククレーン／WBコンベヤ／自動バンドカッター／横行トランスファーカー（跳上げレール橋付き）
 * ・ピット走行コイルカー2台／上下2段ペイオフリール（拡縮マンドレル・先端支持・押えロール・口出し・ピンチ）
 * ・レベラー／クロップシャー／合流ロール／Cフレーム溶接機
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmEntryUnits(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;

        const U = ctx.units;

        // ============================================================
        // 1. コイル搬送（クレーン〜コイルカー。coilTransferKit.js の共用機械）
        // ============================================================
        const ch = Z.buildEntryHandling(root, mats, U, L, {
            crane: 'pltcm_entry_crane', yard: 'pltcm_coil_yard', wb: 'pltcm_entry_wb', cutter: 'pltcm_band_cutter',
            transfer: 'pltcm_skid_transfer', cars: 'pltcm_entry_cars', reelPhoto: 'pltcm_por_photo'
        });
        const setCarPose = ch.setCarPose;

        // ============================================================
        // 3. ペイオフリール
        // ============================================================
        const E = L.ENTRY_LINE;
        const por1Ctrl = U.buildPor({ spot: L.POR1, coilR: L.COIL_R, passY: E.PASS1, floorY: E.DECK.y, tower: true, lane: 1, id: 'pltcm_por1' });
        const por2Ctrl = U.buildPor({ spot: L.POR2, coilR: L.COIL_R, passY: E.PASS2, floorY: 0, tower: false, lane: 2, id: 'pltcm_por2' });

        // ============================================================
        // 4. レベラー（プロセッサー）・クロップシャー
        // ============================================================
        U.buildLeveler(E.LEVELER1_X, E.PASS1, E.DECK.y, 'pltcm_proc1', 1);
        U.buildLeveler(E.LEVELER2_X, E.PASS2, 0, 'pltcm_proc2', 2);

        const shears = Z.buildEntryShears(root, mats, { x: E.SHEAR_X, pass: [E.PASS1, E.PASS2], ids: ['pltcm_shear1', 'pltcm_shear2'], scrapId: 'pltcm_entry_scrap' }).shears;
        const shear1 = shears[0];
        const shear2 = shears[1];

        // ============================================================
        // 5. 合流ロール・上向きループ案内・溶接機
        // ============================================================
        const WY = L.WELD_Y;
        const mg = new THREE.Group();
        const mgF = new THREE.Group();
        const merge = Z.buildEntryMerge(root, mats, U, L, { prefix: 'pltcm_strip_', cellId: 'pltcm_entry_pc', tableId: 'pltcm_entry_table', lifterId: 'pltcm_loop_lifter', bridleX: L.BRIDLES[0], por: [por1Ctrl, por2Ctrl], rolls: ctx.entryRolls, group: mg, fixed: mgF });

        Z.compactGroup(mgF);
        mg.add(mgF);

        const wg = new THREE.Group();
        const wf = new THREE.Group();
        const wx = L.WELDER_X;
        U.addWelderFrame(wf, wx, WY);
        Z.compactGroup(wf);
        wg.add(wf);
        tag(mg, 'pltcm_welder');
        tag(wg, 'pltcm_welder');
        // レーザー溶接の光と火花（溶接中だけ見える）
        const weldArc = Z.createLaserWeld({ x: wx, y: WY + 0.008, headY: WY + 0.42, gapX: 0.25, halfW: 0.62, floorY: 0.30 });
        const weldFume = Z.createPlume({ n: 9, rise: 1.5, spread: 0.30, size0: 0.10, size1: 0.75, life: 1.7, opacity: 0.30, color: 0xdfe6ea });
        root.add(mg, wg, weldArc.group, weldFume.group);
        U.addLocalHmiStand(wx + 1.55, 0, 2.15);
        Z.addContactShadow(root, mats, wx, 0, 0, 2.8, 3.6);

        // ============================================================
        // 6. 入側の連続帯鋼（2レーン＋上向きループ）
        // ============================================================
        const strips = merge.strips;

        setCarPose(0, 0, 0);
        setCarPose(1, 0, 0);

        return Object.assign({}, ch, {
            por1Ctrl: por1Ctrl,
            por2Ctrl: por2Ctrl,
            shear1: shear1,
            shear2: shear2,
            weldArc: weldArc,
            weldFume: weldFume,
            strips: strips,
            lanes: merge.lanes,
            setReelStrip: merge.setReelStrip,
            laneMarks: merge.marks,
            weldGap: merge.gap,
            photoCells: merge.photoCells,
            entryTables: merge.tables,
            setEntryGap: merge.setEntryGap,
            setWeldLoops: merge.setWeldLoops
        });
    }

    global.ZRM.buildPltcmEntryUnits = buildPltcmEntryUnits;
})(window);
