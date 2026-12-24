/**
 * V11 PLTCM シャー前ピンチロール・ミル入側ギロチンシャー
 * ・ロータリーシャーの手前：切断中と通板中に帯鋼を挟んで送るピンチロール
 * ・ミル入側（#6ブライドルと圧延機の間）：ギロチンシャーと、その手前のピンチロール
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const R = 0.13;             // ロール半径（φ260）
    const HT = 0.007;
    const OPEN = 0.11;          // 上ロールの開き

    /** 上下1対のピンチロール。上ロールが油圧シリンダーで昇降する */
    function buildPinch(root, mats, processRolls, x, id) {
        const PASS = Z.PLTCM_LAYOUT.PASS_Y;
        const box = Z.makeBox;
        const g = new THREE.Group();
        const f = new THREE.Group();
        [-1, 1].forEach(function (s) {
            const z = s * 0.90;
            // 上ロールの軸受箱が上下する窓を持つ側板
            f.add(Z.makeFramePlate([[-0.17, 0.05], [0.17, 0.05], [0.17, PASS + 0.66], [0.12, PASS + 0.72], [-0.12, PASS + 0.72], [-0.17, PASS + 0.66]],
                [[[-0.095, PASS - 0.24], [0.095, PASS - 0.24], [0.095, PASS + 0.48], [-0.095, PASS + 0.48]]], 0.14, mats.industrialGreenSteel, x, 0, z));
            f.add(box(0.40, 0.05, 0.30, mats.darkSteel, x, 0.025, z), box(0.18, 0.18, 0.17, mats.darkSteel, x, PASS - R - HT, z));
        });
        f.add(box(0.16, 0.12, 1.70, mats.industrialGreenSteel, x, PASS + 0.62, 0), box(0.14, 0.14, 1.70, mats.industrialGreenSteel, x, 0.42, 0));
        f.add(box(0.30, 0.03, 1.30, mats.galvSteel, x, PASS - 0.30, 0));
        const m = Z.makeCoolingMotor(0.15, 0.36, mats.motorBody, mats.darkSteel);
        m.position.set(x, PASS - R - HT, -1.62);
        f.add(m, Z.makeZRoll(0.045, 0.45, mats.galvSteel, x, PASS - R - HT, -1.18, 16), box(0.30, PASS - 0.32, 0.42, mats.darkSteel, x, (PASS - 0.32) / 2, -1.62));
        Z.compactGroup(f);
        const roll = function (mat) {
            const r = new THREE.Group();
            r.add(Z.makeZRoll(R, 1.46, mat, 0, 0, 0, 32), Z.makeZRoll(0.05, 1.88, mats.galvSteel, 0, 0, 0, 18));
            Z.compactGroup(r);
            Z.addRollRotationMark(r, R * 0.62, 0.735, mats.safetyOrange);
            return r;
        };
        const low = roll(mats.chromeRoll);
        low.position.set(x, PASS - R - HT, 0);
        const head = new THREE.Group();
        const top = roll(mats.rubberBelt);
        head.add(top);
        [-0.90, 0.90].forEach(function (z) { head.add(box(0.18, 0.18, 0.17, mats.safetyOrange, 0, 0, z)); });
        const cyl = [-0.90, 0.90].map(function (z) { const a = Z.createActuator(mats, 0.045, 0.26, mats.safetyOrange); g.add(a.group); return { a: a, z: z }; });
        g.add(f, low, head);
        Z.tagEquipment(g, id);
        root.add(g);
        processRolls.push({ mesh: low, radius: R }, { mesh: top, radius: R, inverted: true });
        const state = { close: 0 };
        /** 0=開 / 1=帯鋼を挟む */
        function setClose(v) {
            state.close = Z.clamp01(v);
            const y = PASS + R + HT + OPEN * (1 - state.close);
            head.position.set(x, y, 0);
            cyl.forEach(function (c) { c.a.set([x, PASS + 0.86, c.z], [x, y + 0.10, c.z]); });
        }
        setClose(0);
        return { setClose: setClose, state: state, head: head };
    }

    function buildPltcmShearUnits(root, mats, ctx) {
        const L = Z.PLTCM_LAYOUT;
        const pr = ctx.processRolls;
        const shearPinch = buildPinch(root, mats, pr, L.SHEAR_PINCH_X, 'pltcm_shear_pinch');
        const millPinch = buildPinch(root, mats, pr, L.MILL_PINCH_X, 'pltcm_mill_pinch');
        const blade = ctx.units.buildShear(L.MILL_SHEAR_X, L.PASS_Y, 0, 'pltcm_mill_shear');
        // 切れ端の受け箱
        const bin = new THREE.Group();
        const bx = L.MILL_SHEAR_X + 0.42;
        bin.add(Z.makeBox(0.46, 0.05, 1.10, mats.safetyYellow, bx, 0.06, 0));
        [-0.215, 0.215].forEach(function (dx) { bin.add(Z.makeBox(0.03, 0.46, 1.10, mats.safetyYellow, bx + dx, 0.30, 0)); });
        [-0.535, 0.535].forEach(function (z) { bin.add(Z.makeBox(0.46, 0.46, 0.03, mats.safetyYellow, bx, 0.30, z)); });
        Z.finishDetail(root, bin, 'pltcm_mill_shear');
        const mill = { cut: 0 };
        /** ギロチンシャーは、ピンチロールが帯鋼を挟んでいる時だけ刃を下ろせる */
        function setMillShear(pinch, cut) {
            millPinch.setClose(pinch);
            mill.cut = millPinch.state.close > 0.98 ? Z.clamp01(cut) : 0;
            blade.setCut(mill.cut);
            return mill.cut;
        }
        return { shearPinch: shearPinch, millPinch: millPinch, setShearPinch: shearPinch.setClose, setMillShear: setMillShear, millShear: mill };
    }

    Z.buildPltcmShearUnits = buildPltcmShearUnits;
})(window);
