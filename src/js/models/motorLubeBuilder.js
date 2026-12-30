/**
 * V30 大形主電動機の軸受給油装置（ZRM・PLTCM）
 * 油膜で軸を浮かせる「すべり軸受」へ、ろ過して温度を整えた油を送り続ける。
 * 戻り油は自分の重さで流れ落ちるため、装置は軸受より低い地下に置く。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    /** ポンプユニットと、油温・油量を見張る制御箱・ヒーター */
    function addUnit(g, p, mats, o) {
        const u = Z.fluidPower.addPumpUnit(g, p, mats, { kind: 'lube', x: o.x, y: o.y, z: o.z, front: 1, pumps: 2, accs: 0, label: '軸受給油ユニット' });
        const c = Z.makeControlBox(0.56, 1.45, 0.36, mats, o.x - 1.62, o.y + 0.725, o.z + 0.55);
        const h = Z.makeXRoll(0.09, 0.26, mats.safetyOrange, o.x - 1.20, o.y + 0.36, o.z - 0.22, 18);     // 油を温めるヒーターの端子箱
        g.add(c, h);
        Z.fluidPower.sensors.pressure(g, mats, [u.supply[0], u.supply[1] + 0.03, u.supply[2]]);
        return u;
    }
    /** 床を抜ける所の化粧ぶた */
    function collar(g, mats, x, z) { g.add(Z.makeBox(0.34, 0.03, 0.22, mats.galvSteel, x, 0.015, z)); }
    /**
     * 軸受1個への枝管。給油（緑）が上から入り、戻り（青）が下から出る。
     * o = { at:[軸受の x,y,z], hx:床の主管の X, floor:床の主管の高さ, side:軸受から見た主管の側(±1), r:軸受の外半径 }
     */
    function bearing(g, p, mats, o) {
        const b = o.at;
        const s = o.side;
        const x1 = b[0] + s * o.r;
        g.add(Z.makeZRoll(o.r, 0.11, mats.galvSteel, b[0], b[1], b[2], 28));
        p.pipe('lube', [[o.hx, o.floor, b[2] + 0.05], [o.hx, b[1] + 0.10, b[2] + 0.05], [x1, b[1] + 0.10, b[2] + 0.05]], 0.016);
        p.pipe('ret', [[x1, b[1] - 0.12, b[2] - 0.05], [o.hx + s * 0.10, b[1] - 0.16, b[2] - 0.05], [o.hx + s * 0.10, o.floor, b[2] - 0.05]], 0.024);
        // 流量計（のぞき窓つき）。油が止まると電動機を止める
        g.add(Z.makeBox(0.075, 0.12, 0.075, mats.glassPanel, o.hx, b[1] - 0.16, b[2] + 0.05), Z.makeBox(0.018, 0.018, 0.012, mats.ledGreen, o.hx, b[1] - 0.12, b[2] + 0.094));
    }

    function buildZrmMotorLube(root, mats) {
        const L = Z.ZRM_LAYOUT;
        const G = L.MOTOR_LUBE;
        const g = new THREE.Group();
        const p = Z.fluidPower.createPiping();
        const u = addUnit(g, p, mats, G);
        const F = 0.10;
        const top = -0.80;
        const tz = -9.60;
        // 主電動機（2台直列）：両端と中央の軸受
        const hx = 1.44;
        p.pipe('lube', [u.supply, [u.supply[0], top, u.supply[2]], [u.supply[0], top, tz], [hx, top, tz], [hx, top, -9.15], [hx, F, -9.15], [hx, F, -5.45]], 0.034);
        p.pipe('ret', [[hx + 0.10, F, -5.55], [hx + 0.10, F, -9.30], [hx + 0.10, top - 0.18, -9.30], [hx + 0.10, top - 0.18, tz - 0.18], [u.ret[0], top - 0.24, tz - 0.18], [u.ret[0], top - 0.24, u.ret[2]], u.ret], 0.048);
        collar(g, mats, hx + 0.05, -9.22);
        [[-8.53, 1.35, 0.26], [-7.00, 0.98, 0.10], [-5.50, 1.35, 0.26]].forEach(function (q) { bearing(g, p, mats, { at: [0, q[1], q[0]], hx: hx, floor: F, side: 1, r: q[2] }); });
        // 左右テンションリールの電動機
        [-1, 1].forEach(function (s) {
            const mx = (s < 0 ? L.LTR_X : L.RTR_X) + s * L.TR_DRIVE_DX;
            const rx = mx + s * 0.82;
            p.pipe('lube', [[s < 0 ? u.supply[0] : hx, top, tz], [rx, top, tz], [rx, top, -5.05], [rx, F, -5.05], [rx, F, -2.90]], 0.026);
            p.pipe('ret', [[rx + s * 0.10, F, -2.95], [rx + s * 0.10, F, -5.20], [rx + s * 0.10, top - 0.18, -5.20], [rx + s * 0.10, top - 0.18, tz - 0.18], [s < 0 ? u.ret[0] : hx + 0.10, top - 0.24, tz - 0.18]], 0.036);
            collar(g, mats, rx + s * 0.05, -5.12);
            [-4.32, -2.92].forEach(function (z) { bearing(g, p, mats, { at: [mx, 0.62, z], hx: rx, floor: F, side: s, r: 0.17 }); });
        });
        Z.finishDetail(root, g, 'zrm_motor_lube');
        return p.build(root, 'zrm_motor_lube');
    }

    function buildPltcmMotorLube(root, mats) {
        const L = Z.PLTCM_LAYOUT;
        const X = L.STAND_X;
        const g = new THREE.Group();
        const p = Z.fluidPower.createPiping();
        const u = addUnit(g, p, mats, L.MOTOR_LUBE);
        const F = 0.10;
        const top = -0.80;
        const hz = -9.12;                       // 主電動機の後ろを通る主管
        const x1 = X[4] + 1.90;
        p.pipe('lube', [u.supply, [u.supply[0], top, u.supply[2]], [x1, top, u.supply[2]], [x1, top, hz], [x1, F, hz], [X[0] - 0.2, F, hz]], 0.036);
        p.pipe('ret', [[X[0] - 0.2, F, hz - 0.13], [x1 + 0.14, F, hz - 0.13], [x1 + 0.14, top - 0.2, hz - 0.13], [u.ret[0], top - 0.26, hz - 0.13], [u.ret[0], top - 0.26, u.ret[2]], u.ret], 0.052);
        collar(g, mats, x1 + 0.07, hz - 0.06);
        X.forEach(function (x) {
            const rx = x + 1.26;                // 冷却水の立管より外側
            p.pipe('lube', [[rx, F, hz], [rx, F, -6.50]], 0.020);
            p.pipe('ret', [[rx + 0.10, F, -6.60], [rx + 0.10, F, hz - 0.13]], 0.030);
            [-8.36, -6.54].forEach(function (z) { bearing(g, p, mats, { at: [x, 1.25, z], hx: rx, floor: F, side: 1, r: 0.255 }); });
        });
        // 張力リール（カローゼル）の電動機2台。間の通路側から両方へ送る
        const cx = L.CAROUSEL_X + 0.35;
        const cz = -7.05;
        p.pipe('lube', [[u.supply[0], top, u.supply[2]], [u.supply[0] + 0.3, top, u.supply[2]], [cx, top, u.supply[2]], [cx, top, cz], [cx, F, cz], [cx, F, -4.75]], 0.028);
        p.pipe('ret', [[cx + 0.10, F, -4.85], [cx + 0.10, F, cz - 0.15], [cx + 0.10, top - 0.2, cz - 0.15], [cx + 0.10, top - 0.2, hz - 0.13], [u.ret[0], top - 0.26, hz - 0.13]], 0.038);
        collar(g, mats, cx + 0.05, cz - 0.08);
        [-0.85, 0.85].forEach(function (d) { [-6.39, -4.81].forEach(function (z) { bearing(g, p, mats, { at: [cx + d, 1.05, z], hx: cx, floor: F, side: d < 0 ? 1 : -1, r: 0.19 }); }); });
        Z.finishDetail(root, g, 'pltcm_motor_lube');
        return p.build(root, 'pltcm_motor_lube');
    }

    Z.buildZrmMotorLube = buildZrmMotorLube;
    Z.buildPltcmMotorLube = buildPltcmMotorLube;
})(window);
