/**
 * ZRM ミル正面の信号灯
 * 運転の状態を、離れた所からも見える灯で知らせる。支柱は旋回アーム式操作盤（zrmPendantBuilder.js）と共用する。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const ID = 'zrm_signal_lamp';
    const P = Object.freeze({ X: 2.45, Z: 2.00, TOP: 2.85 });

    function buildZrmSignalLamps(scene, mats) {
        const post = Z.makePost;
        const lamps = { red: [], amber: [], green: [] };
        const dim = {};
        const KEYS = { red: 'ledRed', amber: 'ledAmber', green: 'ledGreen' };
        Object.keys(KEYS).forEach(function (k) {
            const m = mats[KEYS[k]].clone();
            m.color.multiplyScalar(0.32);
            m.emissiveIntensity = 0.02;
            dim[k] = m;
        });
        [-1, 1].forEach(function (sx) {
            const f = new THREE.Group();
            const x = sx * P.X;
            f.add(post(0.065, P.TOP, mats.frameTeal, x, P.TOP / 2, P.Z, 20), Z.makeBox(0.36, 0.03, 0.36, mats.darkSteel, x, 0.015, P.Z));
            f.add(post(0.014, 0.16, mats.galvSteel, x, P.TOP + 0.08, P.Z, 10), post(0.05, 0.03, mats.darkSteel, x, P.TOP + 0.16, P.Z, 18));
            Z.finishDetail(scene, f, ID);
            [['green', 0.22], ['amber', 0.31], ['red', 0.40]].forEach(function (l) {
                const m = post(0.045, 0.085, dim[l[0]], x, P.TOP + l[1], P.Z, 18);
                Z.tagEquipment(m, ID);
                scene.add(m);
                lamps[l[0]].push(m);
            });
        });
        let cur = '';
        /** green: 圧延中、amber: 段取り中、red: 停止して作業中 */
        function setLamp(name) {
            const n = Object.prototype.hasOwnProperty.call(KEYS, name) ? name : 'amber';
            if (n === cur) return;
            cur = n;
            Object.keys(lamps).forEach(function (k) { lamps[k].forEach(function (m) { m.material = k === n ? mats[KEYS[k]] : dim[k]; }); });
        }
        setLamp('amber');
        return { setLamp: setLamp, getLamp: function () { return cur; } };
    }

    Z.buildZrmSignalLamps = buildZrmSignalLamps;
})(window);
