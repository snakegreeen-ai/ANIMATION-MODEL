/**
 * V2 ワークロール組替装置（走行レール・組替台車・新旧ロール待機ラック）ビルダー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildRollChanger(scene, mats) {
        const makeBox = global.ZRM.makeBox;
        const makeZRoll = global.ZRM.makeZRoll;
        const tag = global.ZRM.tagEquipment;

        const PASSLINE_Y = 1.65;
        const ROLL_LEN = 1.45;

        // 1. ロール組替走行レール（Z = +1.5 ～ +7.6）
        const railsGroup = new THREE.Group();
        railsGroup.add(makeBox(0.14, 0.08, 6.2, mats.darkSteel, -0.72, 0.04, 4.6));
        railsGroup.add(makeBox(0.14, 0.08, 6.2, mats.darkSteel, 0.72, 0.04, 4.6));
        railsGroup.add(makeBox(3.6, 0.05, 0.14, mats.darkSteel, 0.95, 0.025, 5.1));
        railsGroup.add(makeBox(3.6, 0.05, 0.14, mats.darkSteel, 0.95, 0.025, 6.1));
        railsGroup.add(makeBox(1.7, 0.16, 0.14, mats.safetyYellow, 0, 0.08, 7.68));
        // ケーブルベア（可動電線管トラフ）
        railsGroup.add(makeBox(0.14, 0.10, 5.8, mats.hazardStripe, -0.96, 0.05, 4.5));
        tag(railsGroup, 'roll_change_rails');
        scene.add(railsGroup);

        // 2. ワークロール組替台車
        const carriageRoot = new THREE.Group();
        carriageRoot.position.set(0, 0.08, 5.6);

        carriageRoot.add(makeBox(1.85, 0.28, 1.95, mats.safetyOrange, 0, 0.24, 0));
        [[-0.72, -0.7], [0.72, -0.7], [-0.72, 0.7], [0.72, 0.7]].forEach(function (w) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 14), mats.darkSteel);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(w[0], 0.11, w[1]);
            carriageRoot.add(wheel);
        });

        carriageRoot.add(makeBox(0.24, 1.45, 1.6, mats.frameBlue, -0.58, 1.1, 0));
        carriageRoot.add(makeBox(0.24, 1.45, 1.6, mats.frameBlue, 0.58, 1.1, 0));
        carriageRoot.add(makeBox(1.4, 0.14, 1.65, mats.darkSteel, 0, 1.38, 0));

        const extractorArm = new THREE.Group();
        extractorArm.position.set(0, PASSLINE_Y - 0.08, 0);
        extractorArm.add(makeBox(0.22, 0.24, 1.55, mats.safetyYellow, 0, 0, -0.55));
        extractorArm.add(makeBox(0.26, 0.06, 0.24, mats.chromeRoll, 0, 0.12, -1.35));
        extractorArm.add(makeBox(0.26, 0.06, 0.24, mats.chromeRoll, 0, -0.12, -1.35));
        carriageRoot.add(extractorArm);

        const newWrPairMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            metalness: 0.92,
            roughness: 0.08,
            emissive: 0x0284c7,
            emissiveIntensity: 0.22
        });
        const spareNewWrGroup = new THREE.Group();
        spareNewWrGroup.position.set(0.32, PASSLINE_Y - 0.08, 0);
        spareNewWrGroup.add(makeZRoll(0.045, ROLL_LEN, newWrPairMat, 0, 0.055, 0, 20));
        spareNewWrGroup.add(makeZRoll(0.045, ROLL_LEN, newWrPairMat, 0, -0.055, 0, 20));
        carriageRoot.add(spareNewWrGroup);

        const carriedOldWrGroup = new THREE.Group();
        carriedOldWrGroup.position.set(-0.32, PASSLINE_Y - 0.08, 0);
        carriedOldWrGroup.add(makeZRoll(0.045, ROLL_LEN, mats.workRoll, 0, 0.055, 0, 20));
        carriedOldWrGroup.add(makeZRoll(0.045, ROLL_LEN, mats.workRoll, 0, -0.055, 0, 20));
        carriedOldWrGroup.visible = false;
        carriageRoot.add(carriedOldWrGroup);

        tag(carriageRoot, 'roll_changer_carriage');
        scene.add(carriageRoot);

        // 3. 新旧ワークロール待機ラック
        const rackGroup = new THREE.Group();
        rackGroup.position.set(2.25, 0, 5.6);
        rackGroup.add(makeBox(1.5, 0.14, 1.85, mats.darkSteel, 0, 0.07, 0));
        rackGroup.add(makeBox(1.35, 1.15, 0.16, mats.frameTeal, 0, 0.65, -0.7));
        rackGroup.add(makeBox(1.35, 1.15, 0.16, mats.frameTeal, 0, 0.65, 0.7));
        rackGroup.add(makeZRoll(0.048, ROLL_LEN, mats.chromeRoll, -0.35, 1.28, 0, 20));
        rackGroup.add(makeZRoll(0.048, ROLL_LEN, mats.chromeRoll, -0.15, 1.28, 0, 20));
        rackGroup.add(makeZRoll(0.048, ROLL_LEN, newWrPairMat, 0.25, 1.28, 0, 20));
        rackGroup.add(makeZRoll(0.048, ROLL_LEN, newWrPairMat, 0.45, 1.28, 0, 20));
        tag(rackGroup, 'roll_rack');
        scene.add(rackGroup);

        function setCarriagePose(xPos, zPos, armExtendZ) {
            carriageRoot.position.x = xPos;
            carriageRoot.position.z = zPos;
            extractorArm.position.z = -armExtendZ;
        }

        return {
            carriageRoot: carriageRoot,
            extractorArm: extractorArm,
            spareNewWrGroup: spareNewWrGroup,
            carriedOldWrGroup: carriedOldWrGroup,
            setCarriagePose: setCarriagePose
        };
    }

    global.ZRM.buildRollChanger = buildRollChanger;
})(window);
