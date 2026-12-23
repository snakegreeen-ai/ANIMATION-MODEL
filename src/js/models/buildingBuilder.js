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
        const makeIBeam = global.ZRM.makeIBeam;
        const makeCylinderBetween = global.ZRM.makeCylinderBetween;
        const addContactShadow = global.ZRM.addContactShadow;
        const tag = global.ZRM.tagEquipment;

        // ============================================================
        // 1. 地下B1F ピット室構造（Y = -4.0 ～ 0.0）
        // ============================================================
        const basementGroup = new THREE.Group();
        const bFloorMat = mats.concreteMat;
        // 地下床スラブ (Y = -4.0)
        const bFloor = makeBox(32, 0.25, 18, bFloorMat, 0, -4.12, -4.5);
        bFloor.receiveShadow = true;
        basementGroup.add(bFloor);

        // 地下ピット外周壁（背面と左右のみ・手前は視認用オープン）
        const wallMat = mats.concreteMat;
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
        global.ZRM.compactGroup(basementGroup);
        scene.add(basementGroup);

        // ============================================================
        // 2. 1F 圧延フロア床面（PBRコンクリート＆オイル艶ムラ）
        // ============================================================
        const floor1Group = new THREE.Group();
        const floor1SolidMat = mats.epoxyFloorMat;
        const floor1TransMat = new THREE.MeshPhysicalMaterial({
            color: 0x9cc7dc,
            transparent: true,
            opacity: 0.18,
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
        // コイルカー走行ピット(POR/LTR/RTR)の開口を避けて床板を分割する
        const L = global.ZRM.ZRM_LAYOUT;
        const pits = [L.POR_X, L.LTR_X, L.RTR_X].map(function (x) {
            return { x0: x - L.PIT_HALF_W, x1: x + L.PIT_HALF_W, z0: L.PIT_Z0, z1: L.PIT_Z1 };
        });
        global.ZRM.tileFloor(-23, 23, -14.95, 12.05, pits, addFloorSlab);
        // 安全ライン（Z=0 中心線）
        const centerStrip = makeBox(3.4, 0.015, 0.07, mats.safetyYellow, 0, 0.008, 0);
        floor1Group.add(centerStrip);
        scene.add(floor1Group);

        // ============================================================
        // 3. 工場建屋H形鋼柱・屋根トラス・天井クレーンガーダー・高天井LED灯具
        // ============================================================
        const frameGroup = new THREE.Group();
        // 手前の柱と屋根梁は、建屋の外や上から見る時に隠せるよう別の組にする
        const frontCols = new THREE.Group();
        const roofFrame = new THREE.Group();
        const COL_H = global.ZRM.ZRM_LAYOUT.BUILDING.eave - 0.1; // 柱の高さ（コイル搬送クレーンの上部に余裕を取る）
        [-16, -8, 0, 8, 16].forEach(function (x) {
            const colF = makeIBeam(COL_H, 0.44, 0.36, 0.04, 0.03, mats.structureSteel, 'y');
            colF.position.set(x, COL_H / 2, 11.8);
            const colB = makeIBeam(COL_H, 0.44, 0.36, 0.04, 0.03, mats.structureSteel, 'y');
            colB.position.set(x, COL_H / 2, -14.8);
            // 柱脚ベースプレート
            frontCols.add(makeBox(0.62, 0.08, 0.62, mats.darkSteel, x, 0.04, 11.8));
            frameGroup.add(makeBox(0.62, 0.08, 0.62, mats.darkSteel, x, 0.04, -14.8));
            // クレーン受けブラケット＆屋根梁トラス
            frontCols.add(makeBox(0.32, 0.45, 0.72, mats.frameBlue, x, 7.95, 11.4));
            frameGroup.add(makeBox(0.32, 0.45, 0.72, mats.frameBlue, x, 7.95, -14.4));
            const rafter = makeIBeam(26.6, 0.36, 0.24, 0.03, 0.025, mats.darkSteel, 'z');
            rafter.position.set(x, COL_H - 0.15, -1.5);
            frontCols.add(colF);
            roofFrame.add(rafter);
            frameGroup.add(colB);
        });
        // 天井クレーンガーダー（I形鋼レール Y = 8.4）
        const railF = makeIBeam(36, 0.56, 0.36, 0.045, 0.03, mats.safetyYellow, 'x');
        railF.position.set(0, 8.4, 11.4);
        const railB = makeIBeam(36, 0.56, 0.36, 0.045, 0.03, mats.safetyYellow, 'x');
        railB.position.set(0, 8.4, -14.4);
        frontCols.add(railF);
        frameGroup.add(railB);
        // 天井クレーンブリッジ＆トロリーホイスト
        const craneBridge = makeIBeam(26.0, 0.52, 0.42, 0.04, 0.03, mats.safetyOrange, 'z');
        craneBridge.position.set(-3.5, 8.95, -1.5);
        const craneHoist = makeBox(1.4, 0.65, 1.5, mats.darkSteel, -3.5, 8.35, 0);
        const hookCable = makeCylinderBetween([-3.5, 8.0, 0], [-3.5, 6.9, 0], 0.02, mats.chromeRoll, 8);
        const hookBlock = makeBox(0.32, 0.36, 0.24, mats.hazardStripe, -3.5, 6.75, 0);
        frameGroup.add(craneBridge, craneHoist, hookCable, hookBlock);

        // 高天井LED灯具（発光面付き吊り下げ照明）
        const ledFixtureMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
        [-12, -4, 4, 12].forEach(function (lx) {
            [-4, 4].forEach(function (lz) {
                roofFrame.add(makeBox(1.1, 0.14, 0.48, mats.darkSteel, lx, COL_H - 0.75, lz));
                roofFrame.add(makeBox(0.95, 0.04, 0.38, ledFixtureMat, lx, COL_H - 0.83, lz));
            });
        });

        // 1F床上の安全ボラード（設備保護ポール）
        [[-15.3, 7.95], [-12.7, 7.95], [-7.9, 7.95], [-5.3, 7.95], [5.3, 7.95], [7.9, 7.95], [-1.9, 1.8], [2.75, 1.8]].forEach(function (bp) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.92, 12), mats.hazardStripe);
            bollard.position.set(bp[0], 0.46, bp[1]);
            frameGroup.add(bollard);
        });
        [frameGroup, frontCols, roofFrame].forEach(function (g) {
            global.ZRM.compactGroup(g);
            scene.add(g);
        });

        // ============================================================
        // 4. 電気室建屋（駆動側 Z = -9.0 ～ -14.6・壁透過切替対応）
        // ============================================================
        const elecRoomGroup = new THREE.Group();
        const elecWallSolidMat = mats.panelWallMat.clone();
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

        // 高架支持H形鋼柱（組替レールと干渉しないX=+2.0側配置）
        [[-2.1, -1.1], [2.1, -1.1], [-2.1, 1.1], [2.1, 1.1]].forEach(function (p) {
            const leg = makeIBeam(3.5, 0.26, 0.24, 0.03, 0.025, mats.frameBlue, 'y');
            leg.position.set(p[0], 1.75, p[1]);
            pulpitGroup.add(leg);
            pulpitGroup.add(makeBox(0.38, 0.06, 0.38, mats.darkSteel, p[0], 0.03, p[1]));
        });
        // 2Fフロアデッキ（Y = 3.55）＋斜め筋交い
        pulpitGroup.add(makeBox(4.8, 0.22, 2.9, mats.darkSteel, 0, 3.55, 0));
        // キャビン腰壁＆屋根（軒庇ひさし付）
        pulpitGroup.add(makeBox(4.6, 0.95, 0.16, mats.panelCabinet, 0, 4.12, -1.35));
        pulpitGroup.add(makeBox(4.6, 2.35, 0.16, mats.panelCabinet, 0, 4.82, 1.35));
        pulpitGroup.add(makeBox(0.16, 2.35, 2.7, mats.panelCabinet, -2.25, 4.82, 0));
        pulpitGroup.add(makeBox(0.16, 2.35, 2.7, mats.panelCabinet, 2.25, 4.82, 0));
        pulpitGroup.add(makeBox(5.1, 0.18, 3.5, mats.frameBlue, 0, 6.08, -0.15)); // ひさし付屋根
        // 窓サッシマリオン（縦桟）
        [-1.4, 0, 1.4].forEach(function (mx) {
            const mul = makeBox(0.07, 1.48, 0.09, mats.darkSteel, mx, 5.25, -1.25);
            mul.rotation.x = 0.14;
            pulpitGroup.add(mul);
        });
        // 背面エアコン室外機
        pulpitGroup.add(makeBox(0.85, 0.65, 0.35, mats.panelCabinet, -1.2, 4.35, 1.62));
        pulpitGroup.add(makeBox(0.38, 0.38, 0.04, mats.darkSteel, -1.35, 4.35, 1.80));

        // ラインを見下ろす大型傾斜フロントガラス窓
        const frontGlass = makeBox(4.3, 1.45, 0.06, mats.glassPanel, 0, 5.25, -1.25);
        frontGlass.rotation.x = 0.14;
        pulpitGroup.add(frontGlass);

        // 運転室内部：操作デスク・操縦レバー・多連HMIモニター・運転椅子
        pulpitGroup.add(makeBox(3.4, 0.88, 0.65, mats.darkSteel, 0, 4.08, -0.78));
        [-1.1, 1.1].forEach(function (lx) {
            pulpitGroup.add(makeCylinderBetween([lx, 4.52, -0.72], [lx, 4.72, -0.78], 0.018, mats.chromeRoll, 8));
            pulpitGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), mats.safetyOrange));
            pulpitGroup.children[pulpitGroup.children.length - 1].position.set(lx, 4.73, -0.78);
        });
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

        global.ZRM.compactGroup(pulpitGroup);
        tag(pulpitGroup, 'operator_pulpit');
        scene.add(pulpitGroup);

        // 主要重量機器の接地影デカール（1F & 地下B1F）
        addContactShadow(scene, mats, 0, 0, 0, 4.4, 3.8);          // 20段ミル本体
        addContactShadow(scene, mats, L.POR_X, 0, -2.0, 2.6, 2.2);    // POR
        addContactShadow(scene, mats, L.LTR_X, 0, -2.0, 2.6, 2.2);     // LTR
        addContactShadow(scene, mats, L.RTR_X, 0, -2.0, 2.6, 2.2);      // RTR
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
            /** 建屋の外・上から見る時は、手前の柱と屋根梁を隠す */
            updateView: function (camera) {
                if (!camera || !camera.position) return;
                frontCols.visible = camera.position.z < 12.6;
                roofFrame.visible = camera.position.y < COL_H - 0.4;
            },
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: setElecWallTransparent
        };
    }

    global.ZRM.buildBuildingAndFloors = buildBuildingAndFloors;
})(window);
