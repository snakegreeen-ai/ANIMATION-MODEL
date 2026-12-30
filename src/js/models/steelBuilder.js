/**
 * V11 製銑・製鋼ライン 3Dモデル統合ビルダー
 * コークス炉・高炉・溶銑予備処理・転炉・二次精錬・連続鋳造・建屋・電気室を組み立て、動作制御用の関数を公開する
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildSteelLine(scene, mats) {
        const Z = global.ZRM;
        const L = Z.STEEL_LAYOUT;
        Z.addHotMaterials(mats);
        const root = new THREE.Group();
        root.name = 'STEEL_Root';
        root.visible = false;
        scene.add(root);
        const ctx = { floor1Meshes: [], housingMeshes: [] };

        Z.buildSteelFloor(root, mats, ctx);
        const coke = Z.buildSteelCoke(root, mats, ctx);
        const bf = Z.buildSteelBlastFurnace(root, mats, ctx);
        const bof = Z.buildSteelConverter(root, mats, ctx);
        const cc = Z.buildSteelCaster(root, mats, ctx);
        const facility = Z.buildSteelFacility(root, mats);
        const elec = Z.buildElecRooms(root, mats, 'steel', L);

        const transparent = Z.setMeshesTransparent;
        Z.operatorRooms.addFiberRoutes(root, L, 'steel');
        Z.addFieldPanels(root, L, 'steel');
        return {
            root: root,
            layout: L,
            facility: { updateView: function (camera) { facility.updateView(camera); ctx.steelFrame.updateView(camera); } },
            coke: coke, bf: bf, bof: bof, cc: cc,
            setHousingTransparent: function (flag) { transparent(ctx.housingMeshes, flag, 0.20); },
            setFloor1Transparent: function (flag) { transparent(ctx.floor1Meshes, flag, 0.22); },
            setElecWallTransparent: elec.setWallTransparent,
            elec: elec
        };
    }

    global.ZRM.buildSteelLine = buildSteelLine;
})(window);
