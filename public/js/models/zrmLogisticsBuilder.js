/**
 * V7 ZRM コイル搬送（入側・出側）
 * シャトル台車 ⇔ 天井クレーン ⇔ 計量スキッドの受渡しを行い、
 * コイルが工程の切替わりで突然現れたり消えたりしないようにする。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    function buildZrmLogistics(root, mats) {
        const L = Z.ZRM_LAYOUT;
        const B = L.BUILDING;
        const clamp01 = Z.clamp01;
        const HIGH = 5.6;           // 走行時のコイル芯高さ

        // i=0: 入側（ペイオフリール前） / i=1: 出側（右テンションリール前）
        const sides = [
            { station: L.CARRIER_IN_X, skid: L.POR_X, out: B.xMin - 1.6 },
            { station: L.CARRIER_OUT_X, skid: L.RTR_X, out: B.xMax + 1.6 }
        ].map(function (s) {
            const crane = Z.createCoilCrane(mats, { x: s.station, z: L.SKID_Z, yLow: L.SKID_CY, yHigh: HIGH, railY: L.CRANE_RAIL_Y, z0: -14.36, z1: 11.36 });
            crane.coil.setRadius(L.COIL_R);
            Z.tagEquipment(crane.group, 'zrm_overhead_crane');
            root.add(crane.group);
            const carrier = Z.createCoilCarrier(mats, L.CARRIER_CY, L.COIL_R, { small: true });
            carrier.group.position.set(s.station, 0, L.SKID_Z);
            Z.tagEquipment(carrier.group, 'zrm_coil_shuttle');
            root.add(carrier.group);
            const dir = Math.sign(s.out - s.station);
            Z.addShuttleTrack(root, mats, { x0: s.station - dir * 1.35, x1: s.out - dir * 1.85, z: L.SKID_Z, stop: s.station, id: 'zrm_coil_shuttle' });
            return {
                station: s.station, skid: s.skid, out: s.out, crane: crane, carrier: carrier,
                craneSleeve: Z.attachSleeve(mats, crane.coil.group, L.SLEEVE_R), carrierSleeve: Z.attachSleeve(mats, carrier.coil.group, L.SLEEVE_R)
            };
        });

        // シャトル台車の出入口（のれん状シート）
        const gates = new THREE.Group();
        [[B.xMin, 1], [B.xMax, -1]].forEach(function (d) {
            const x = d[0] + d[1] * 0.12;
            [-1.45, 1.45].forEach(function (z) { gates.add(Z.makeBox(0.18, 3.2, 0.18, mats.safetyYellow, x, 1.6, L.SKID_Z + z)); });
            gates.add(Z.makeBox(0.24, 0.26, 3.1, mats.safetyYellow, x, 3.28, L.SKID_Z));
            for (let i = 0; i < 9; i++) gates.add(Z.makeBox(0.012, 3.10, 0.33, mats.sheetCurtain, x + (i % 2 ? 0.03 : -0.01), 1.60, L.SKID_Z - 1.20 + i * 0.30));
        });
        Z.finishDetail(root, gates, 'zrm_building_shell');
        gates.traverse(function (o) { if (o.isMesh) o.userData.noPick = true; });

        /**
         * クレーン。pose=[位置 0:台車側〜1:スキッド側, 高さ 0:受渡し〜1:走行, コイル有無, フック抜き量]
         * load={ r:半径, sleeve:スリーブ付きか, skidX, skidY:吊り上げ（下ろし）位置のコイル芯 }。省略時は母材コイル
         */
        function setCrane(i, pose, load) {
            const s = sides[i === 1 ? 1 : 0];
            const x = clamp01(pose[0]);
            const r = load ? load.r : L.COIL_R;
            const skidX = load ? load.skidX : s.skid;
            // 台車上とスキッド上ではコイル芯の高さが違うため、下限を位置に合わせる
            const a = s.carrier.centerY(r);
            const b = load ? load.skidY : L.SKID_CY;
            const y = a + (b - a) * x;
            const low = (y - L.SKID_CY) / (HIGH - L.SKID_CY);
            s.crane.coil.setRadius(r);
            s.craneSleeve(load && load.sleeve);
            s.crane.setPose(s.station + (skidX - s.station) * x, low + (1 - low) * clamp01(pose[1]), pose[2], Math.max(0, Math.min(1.8, pose[3])));
        }
        /** シャトル台車。pose=[離れ量 0:受渡し位置〜1:建屋外（表示しない）, コイル有無] */
        function setCarrier(i, pose, load) {
            const s = sides[i === 1 ? 1 : 0];
            const k = clamp01(pose[0]);
            s.carrier.setPose(s.station + (s.out - s.station) * k, pose[1], undefined, load ? load.r : L.COIL_R);
            s.carrierSleeve(load && load.sleeve && pose[1]);
            s.carrier.group.visible = k < 0.995;
        }
        setCrane(0, [0, 1, false, 0]);
        setCrane(1, [0, 1, false, 0]);
        setCarrier(0, [0, true]);
        setCarrier(1, [0, false]);

        return {
            /** 半径rのコイルがスキッドに載ったときの芯の高さ */
            skidRestY: function (r) { return Z.skidRestY(L.SKID_CY, L.COIL_R, r); },
            setCrane: setCrane,
            setCarrier: setCarrier,
            cranes: sides.map(function (s) { return s.crane; }),
            carriers: sides.map(function (s) { return s.carrier; })
        };
    }

    Z.buildZrmLogistics = buildZrmLogistics;
})(window);
