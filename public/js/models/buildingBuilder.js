/**
 * V2 建屋階層ビルダー
 * 1F圧延フロア（透過切替）・地下B1Fピット室・電気室（壁透過切替）・2F運転室（階段・操作卓・モニター付）を構築する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildBuildingAndFloors(scene, mats) {
        const makeBox = global.ZRM.makeBox;
        const makeHandrail = global.ZRM.makeHandrail;
        const addContactShadow = global.ZRM.addContactShadow;
        const tag = global.ZRM.tagEquipment;

        // ============================================================
        // 1. 地下B1F ピット室構造（Y = -4.0 ～ 0.0）
        // ============================================================
        const basementGroup = new THREE.Group();
        const bFloorMat = new THREE.MeshStandardMaterial({
            map: mats.floorTex.map,
            roughnessMap: mats.floorTex.roughnessMap,
            bumpMap: mats.floorTex.bumpMap,
            bumpScale: 0.014,
            color: 0x7b8694,
            metalness: 0.12,
            roughness: 0.88
        });
        // 地下床スラブ (Y = -4.0)
        const bFloor = makeBox(32, 0.25, 18, bFloorMat, 0, -4.12, -4.5);
        bFloor.receiveShadow = true;
        basementGroup.add(bFloor);

        // 地下室グリッド
        const bGrid = new THREE.GridHelper(30, 30, 0x334155, 0x1e293b);
        bGrid.position.set(0, -3.98, -4.5);
        basementGroup.add(bGrid);

        // 地下ピット外周壁（背面と左右のみ・手前は視認用オープン）
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.2, roughness: 0.85 });
        basementGroup.add(makeBox(32, 4.0, 0.35, wallMat, 0, -2.0, -13.5));
        basementGroup.add(makeBox(0.35, 4.0, 18, wallMat, -16, -2.0, -4.5));
        basementGroup.add(makeBox(0.35, 4.0, 18, wallMat, 16, -2.0, -4.5));
        // 地下柱
        [-10, -4, 4, 10].forEach(function (x) {
            basementGroup.add(makeBox(0.42, 4.0, 0.42, mats.frameBlue, x, -2.0, -8.5));
            basementGroup.add(makeBox(0.42, 4.0, 0.42, mats.frameBlue, x, -2.0, -2.2));
        });
        // 地下へ降りる階段（X = +13.8）＋側桁・安全手すり
        for (let s = 0; s < 14; s++) {
            basementGroup.add(makeBox(1.1, 0.12, 0.28, mats.darkSteel, 13.8, -3.8 + s * 0.28, -2.8 + s * 0.26));
        }
        basementGroup.add(makeHandrail([13.25, -3.7, -2.8], [13.25, 0.0, 0.8], 0.92, mats.safetyYellow));
        basementGroup.add(makeHandrail([14.35, -3.7, -2.8], [14.35, 0.0, 0.8], 0.92, mats.safetyYellow));
        scene.add(basementGroup);

        // ============================================================
        // 2. 1F 圧延フロア床面（PBRコンクリート＆オイル艶ムラ）
        // ============================================================
        const floor1Group = new THREE.Group();
        const floor1SolidMat = new THREE.MeshStandardMaterial({
            map: mats.floorTex.map,
            roughnessMap: mats.floorTex.roughnessMap,
            bumpMap: mats.floorTex.bumpMap,
            bumpScale: 0.015,
            color: 0x8c96a4,
            metalness: 0.15,
            roughness: 0.85
        });
        const floor1TransMat = new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
            side: THREE.DoubleSide
        });

        const floor1Meshes = [];
        function addFloorSlab(w, d, x, z) {
            const m = makeBox(w, 0.18, d, floor1SolidMat, x, -0.09, z);
            m.receiveShadow = true;
            floor1Group.add(m);
            floor1Meshes.push(m);
        }

        // 1F床を左右・前後に分割配置（ライン中央・地下ピット上部を透過可能に）
        addFloorSlab(46, 12.5, 0, 5.8);   // 操作側フロア (+Z)
        addFloorSlab(46, 14.5, 0, -7.7);  // 駆動側・電気室フロア (-Z)
        // 安全ライン（Z=0 中心線）
        const centerStrip = makeBox(32, 0.015, 0.07, mats.safetyYellow, 0, 0.008, 0);
        floor1Group.add(centerStrip);
        scene.add(floor1Group);

        // ============================================================
        // 3. 工場建屋鉄骨柱・天井クレーンガーダー
        // ============================================================
        const frameGroup = new THREE.Group();
        [-16, -8, 0, 8, 16].forEach(function (x) {
            frameGroup.add(makeBox(0.38, 10.5, 0.38, mats.frameBlue, x, 5.25, 11.8));
            frameGroup.add(makeBox(0.38, 10.5, 0.38, mats.frameBlue, x, 5.25, -14.8));
        });
        // 天井クレーンガーダーレール (Y = 8.4)
        frameGroup.add(makeBox(36, 0.55, 0.45, mats.safetyYellow, 0, 8.4, 11.4));
        frameGroup.add(makeBox(36, 0.55, 0.45, mats.safetyYellow, 0, 8.4, -14.4));
        // 天井クレーンブリッジ (X = -3.0)
        const craneBridge = makeBox(1.1, 0.52, 26.2, mats.safetyOrange, -3.5, 8.95, -1.5);
        const craneHoist = makeBox(1.4, 0.65, 1.5, mats.darkSteel, -3.5, 8.35, 0);
        frameGroup.add(craneBridge, craneHoist);
        scene.add(frameGroup);

        // ============================================================
        // 4. 電気室建屋（駆動側 Z = -9.0 ～ -14.6・壁透過切替対応）
        // ============================================================
        const elecRoomGroup = new THREE.Group();
        const elecWallSolidMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.25,
            roughness: 0.72
        });
        const elecWallTransMat = new THREE.MeshPhysicalMaterial({
            color: 0x64748b,
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const elecWallMeshes = [];

        function addElecWall(w, h, d, x, y, z) {
            const m = makeBox(w, h, d, elecWallSolidMat, x, y, z);
            elecRoomGroup.add(m);
            elecWallMeshes.push(m);
        }

        // 電気室区画床（少し嵩上げ・ケーブルピット付）
        elecRoomGroup.add(makeBox(16.5, 0.18, 5.6, mats.darkSteel, 0, 0.09, -11.8));
        // 前壁（ライン側 Z = -9.0）・天井・左右壁・背面壁
        addElecWall(16.5, 3.6, 0.16, 0, 1.8, -9.0);
        addElecWall(16.5, 0.16, 5.6, 0, 3.68, -11.8);
        addElecWall(0.16, 3.6, 5.6, -8.25, 1.8, -11.8);
        addElecWall(0.16, 3.6, 5.6, 8.25, 1.8, -11.8);
        addElecWall(16.5, 3.6, 0.16, 0, 1.8, -14.6);
        // 電気室扉（外枠装飾）
        elecRoomGroup.add(makeBox(1.3, 2.3, 0.2, mats.safetyYellow, -7.0, 1.15, -8.98));
        scene.add(elecRoomGroup);

        // ============================================================
        // 5. 2F 運転室（オペレーターパルピット：組替台車の手前 Z = +9.4, Y = +3.6）
        // ============================================================
        const pulpitGroup = new THREE.Group();
        pulpitGroup.position.set(2.0, 0, 9.5);

        // 高架支持鉄骨柱（組替レールと干渉しないX=+2.0側配置）
        [[-2.1, -1.1], [2.1, -1.1], [-2.1, 1.1], [2.1, 1.1]].forEach(function (p) {
            pulpitGroup.add(makeBox(0.24, 3.5, 0.24, mats.frameBlue, p[0], 1.75, p[1]));
        });
        // 2Fフロアデッキ（Y = 3.55）
        pulpitGroup.add(makeBox(4.8, 0.22, 2.9, mats.darkSteel, 0, 3.55, 0));
        // キャビン腰壁＆屋根
        pulpitGroup.add(makeBox(4.6, 0.95, 0.16, mats.panelCabinet, 0, 4.12, -1.35)); // 前腰壁
        pulpitGroup.add(makeBox(4.6, 2.35, 0.16, mats.panelCabinet, 0, 4.82, 1.35));  // 後壁
        pulpitGroup.add(makeBox(0.16, 2.35, 2.7, mats.panelCabinet, -2.25, 4.82, 0)); // 左壁
        pulpitGroup.add(makeBox(0.16, 2.35, 2.7, mats.panelCabinet, 2.25, 4.82, 0));  // 右壁
        pulpitGroup.add(makeBox(4.8, 0.18, 3.1, mats.frameBlue, 0, 6.08, 0));         // 屋根

        // ラインを見下ろす大型傾斜フロントガラス窓
        const frontGlass = makeBox(4.3, 1.45, 0.06, mats.glassPanel, 0, 5.25, -1.25);
        frontGlass.rotation.x = 0.14;
        pulpitGroup.add(frontGlass);

        // 運転室内部：操作デスク・多連HMIモニター・運転椅子
        pulpitGroup.add(makeBox(3.4, 0.88, 0.65, mats.darkSteel, 0, 4.08, -0.78));
        const hmiScreenMat = new THREE.MeshStandardMaterial({
            color: 0x0ea5e9,
            emissive: 0x0284c7,
            emissiveIntensity: 0.75
        });
        for (let m = -1; m <= 1; m++) {
            pulpitGroup.add(makeBox(0.68, 0.42, 0.06, mats.darkSteel, m * 0.85, 4.78, -0.88));
            pulpitGroup.add(makeBox(0.62, 0.36, 0.07, hmiScreenMat, m * 0.85, 4.78, -0.86));
        }
        // 運転椅子 × 2
        [-0.65, 0.65].forEach(function (cx) {
            pulpitGroup.add(makeBox(0.48, 0.12, 0.48, mats.rubberBelt, cx, 4.15, -0.05));
            pulpitGroup.add(makeBox(0.46, 0.62, 0.12, mats.rubberBelt, cx, 4.5, 0.18));
        });

        // 2Fアクセス階段（運転室右横）＋安全手すり
        for (let st = 0; st < 12; st++) {
            pulpitGroup.add(makeBox(0.92, 0.10, 0.28, mats.darkSteel, 2.85, 0.25 + st * 0.28, 1.8 - st * 0.22));
        }
        pulpitGroup.add(makeHandrail([2.38, 0.25, 1.8], [2.38, 3.55, -0.7], 0.92, mats.safetyYellow));
        pulpitGroup.add(makeHandrail([3.32, 0.25, 1.8], [3.32, 3.55, -0.7], 0.92, mats.safetyYellow));
        pulpitGroup.add(makeHandrail([2.35, 3.65, 1.35], [3.35, 3.65, 1.35], 0.95, mats.safetyYellow));

        tag(pulpitGroup, 'operator_pulpit');
        scene.add(pulpitGroup);

        // 主要重量機器の接地影デカール（1F & 地下B1F）
        addContactShadow(scene, mats, 0, 0, 0, 4.4, 3.8);          // 20段ミル本体
        addContactShadow(scene, mats, -11.5, 0, -0.6, 2.6, 3.6);    // POR
        addContactShadow(scene, mats, -6.6, 0, -0.6, 2.6, 3.6);     // LTR
        addContactShadow(scene, mats, 6.6, 0, -0.6, 2.6, 3.6);      // RTR
        addContactShadow(scene, mats, 0, 0, -4.8, 2.8, 2.4);        // ピニオン
        addContactShadow(scene, mats, 0, 0, -7.0, 3.2, 4.2);        // 主電動機
        addContactShadow(scene, mats, 2.0, 0, 9.5, 5.4, 3.4);       // 2F運転室支柱
        addContactShadow(scene, mats, -6.5, -4.0, -6.2, 4.4, 3.0);  // 地下HPU
        addContactShadow(scene, mats, 6.8, -4.0, -6.8, 5.4, 3.2);   // 地下クーラントタンク
        addContactShadow(scene, mats, 6.6, -4.0, -4.4, 3.4, 2.0);   // 地下濾過塔
        addContactShadow(scene, mats, 4.0, -4.0, -5.8, 2.6, 2.8);   // 地下クーラントポンプ

        // 階層透過切替メソッド
        function setFloor1Transparent(isTrans) {
            floor1Meshes.forEach(function (m) {
                m.material = isTrans ? floor1TransMat : floor1SolidMat;
                m.receiveShadow = !isTrans;
            });
        }

        function setElecWallTransparent(isTrans) {
            elecWallMeshes.forEach(function (m) {
                m.material = isTrans ? elecWallTransMat : elecWallSolidMat;
                m.castShadow = !isTrans;
            });
        }

        return {
            basementGroup: basementGroup,
            floor1Group: floor1Group,
            elecRoomGroup: elecRoomGroup,
            pulpitGroup: pulpitGroup,
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: setElecWallTransparent
        };
    }

    global.ZRM.buildBuildingAndFloors = buildBuildingAndFloors;
})(window);
