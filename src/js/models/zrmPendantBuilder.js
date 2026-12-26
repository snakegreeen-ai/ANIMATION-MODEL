/**
 * V15 ZRM ミル正面の旋回アーム式操作盤と信号灯
 * 支柱の上から伸ばした腕に操作盤を吊り、作業する人の手元へ寄せて使う。ロール組替の時は腕を手前へ振って場所を空ける。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    const P = Object.freeze({ X: 2.45, Z: 2.00, ARM_Y: 2.55, LEN: 0.95, WORK: 0.45, PARK: 1.75 });   // WORK/PARK: ミル中央へ向く向きを0とした腕の角度

    function buildZrmPendants(scene, mats) {
        const box = Z.makeBox;
        const post = Z.makePost;
        const arms = [];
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
            f.add(post(0.065, P.ARM_Y + 0.30, mats.frameTeal, sx * P.X, (P.ARM_Y + 0.30) / 2, P.Z, 20), box(0.36, 0.03, 0.36, mats.darkSteel, sx * P.X, 0.015, P.Z));
            f.add(post(0.014, 0.16, mats.galvSteel, sx * P.X, P.ARM_Y + 0.38, P.Z, 10), post(0.05, 0.03, mats.darkSteel, sx * P.X, P.ARM_Y + 0.46, P.Z, 18));
            Z.finishDetail(scene, f, 'zrm_pendant');
            [['green', 0.52], ['amber', 0.61], ['red', 0.70]].forEach(function (l) {
                const m = post(0.045, 0.085, dim[l[0]], sx * P.X, P.ARM_Y + l[1], P.Z, 18);
                Z.tagEquipment(m, 'zrm_pendant');
                scene.add(m);
                lamps[l[0]].push(m);
            });
            // 腕と操作盤。中央(X=0)を向く側を +X とした座標で作り、右側は折り返す
            const a = new THREE.Group();
            a.position.set(sx * P.X, 0, P.Z);
            a.add(box(P.LEN, 0.10, 0.09, mats.frameTeal, P.LEN / 2, P.ARM_Y, 0), post(0.085, 0.20, mats.darkSteel, 0, P.ARM_Y, 0, 20));
            a.add(post(0.026, 0.42, mats.galvSteel, P.LEN, P.ARM_Y - 0.25, 0, 12));
            const c = new THREE.Group();
            c.position.set(P.LEN, 1.78, 0);
            c.add(box(0.46, 0.62, 0.16, mats.panelPaint, 0, 0, 0), box(0.50, 0.03, 0.22, mats.panelPaint, 0, 0.325, 0.02));
            Z.millMonitor.addPanel(c, mats, { line: 'zrm', page: sx < 0 ? 'mill' : 'track', w: 0.38, h: 0.2375, at: [0, 0.14, 0.086] });
            for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) c.add(Z.makeZRoll(0.016, 0.03, [mats.ledGreen, mats.galvSteel, mats.ledAmber, mats.lineWhite][(i + r * 2) % 4], -0.16 + i * 0.075, -0.09 - r * 0.075, 0.09, 12));
            c.add(Z.makeZRoll(0.032, 0.05, mats.safetyYellow, 0.16, -0.24, 0.09, 18), Z.makeZRoll(0.024, 0.05, mats.ledRed, 0.16, -0.24, 0.12, 18));
            [-1, 1].forEach(function (s) { c.add(post(0.012, 0.34, mats.galvSteel, s * 0.255, -0.06, 0.10, 8)); });
            a.add(c);
            a.add(Z.makeHose([[0.05, P.ARM_Y + 0.07, 0.03], [P.LEN * 0.5, P.ARM_Y + 0.02, 0.09], [P.LEN - 0.06, P.ARM_Y - 0.05, 0.05], [P.LEN - 0.05, 2.10, 0.02]], 0.014, mats.cableJacket, 14));
            Z.mergeDirect(a, []);
            Z.tagEquipment(a, 'zrm_pendant');
            scene.add(a);
            arms.push({ g: a, c: c, sx: sx });
        });

        /** k=0: 使う位置、1: ロール組替のために振り分けた位置 */
        function setSwing(k) {
            const q = Z.clamp01(k);
            const ang = P.WORK + (P.PARK - P.WORK) * q;
            arms.forEach(function (o) {
                // 腕の先を、中央向き(角度0)から手前(+Z)へ振る。操作盤の画面は常に手前を向ける
                o.g.rotation.y = o.sx < 0 ? -ang : Math.PI + ang;
                o.c.rotation.y = -o.g.rotation.y;
            });
        }
        let cur = '';
        /** 信号灯。green: 圧延中、amber: 段取り中、red: 停止して作業中 */
        function setLamp(name) {
            const n = Object.prototype.hasOwnProperty.call(KEYS, name) ? name : 'amber';
            if (n === cur) return;
            cur = n;
            Object.keys(lamps).forEach(function (k) { lamps[k].forEach(function (m) { m.material = k === n ? mats[KEYS[k]] : dim[k]; }); });
        }
        setSwing(0);
        setLamp('amber');
        return { setSwing: setSwing, setLamp: setLamp, getLamp: function () { return cur; }, arms: arms };
    }

    Z.buildZrmPendants = buildZrmPendants;
})(window);
