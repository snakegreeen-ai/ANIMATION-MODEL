/**
 * V10 カローゼルリールの安全ドア
 * ・ベルトラッパー側：ラッパーと巻取リールの間を仕切る引き戸。ラッパーは下から昇るため、自動運転では閉じたまま。点検の時だけ駆動側へ開く
 * ・コイルカー側：操作側の引き戸。満巻コイルを抜き出す時だけ下流側へ開く
 * ・スリーブ用：コイルカー側の柵にある小さな引き戸（V27）。スリーブの供給台車が出入りする時だけ上流側へ開く
 * どれも旋回中は必ず閉じる（インターロックは pltcmMillAndDeliveryBuilder.js の setCarouselPose が判定する）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    /** 枠・透明板・縞帯からなる扉板。中心を原点に、幅方向をXとする */
    function doorLeaf(mats, w, h, windowed) {
        const box = Z.makeBox;
        const g = new THREE.Group();
        [-1, 1].forEach(function (s) {
            g.add(box(0.07, h, 0.05, mats.safetyYellow, s * (w / 2 - 0.035), 0, 0));
            g.add(box(w - 0.14, 0.07, 0.05, mats.safetyYellow, 0, s * (h / 2 - 0.035), 0));
        });
        const kick = windowed ? h * 0.28 : h - 0.14;        // 下部は鋼板、上部は中が見える透明板
        g.add(box(w - 0.14, kick, 0.018, mats.safetyYellow, 0, -h / 2 + 0.07 + kick / 2, 0));
        g.add(box(w - 0.14, 0.09, 0.022, mats.hazardStripe, 0, -h / 2 + 0.07 + kick - 0.06, 0.002));
        if (windowed) {
            g.add(box(w - 0.14, 0.05, 0.045, mats.safetyYellow, 0, -h / 2 + 0.07 + kick, 0));
            g.add(box(w - 0.14, h - 0.14 - kick, 0.010, mats.glassPanel, 0, (kick) / 2, 0));
            g.add(box(0.04, h - 0.14 - kick, 0.040, mats.safetyYellow, 0, kick / 2, 0));
        }
        return Z.compactGroup(g);
    }

    function buildPltcmCarouselDoors(root, mats) {
        const L = Z.PLTCM_LAYOUT;
        const D = L.SAFETY_DOOR;
        const box = Z.makeBox;
        const g = new THREE.Group();
        const f = new THREE.Group();

        // ------------------------------------------------------------
        // 1. ベルトラッパー側（帯鋼の下。X一定の面で、駆動側へ引き込む）
        // ------------------------------------------------------------
        const W = D.wrapper;
        // 操作側の角は、倒した先端支持の軸受箱が上を通るので一段低くする
        const mainW = W.half + W.notchZ;
        const wBody = doorLeaf(mats, mainW, W.y1 - W.y0, false);
        wBody.rotation.y = Math.PI / 2;
        wBody.position.set(0, (W.y0 + W.y1) / 2, (W.notchZ - W.half) / 2);
        const wNotch = doorLeaf(mats, W.half - W.notchZ, W.notchY - W.y0, false);
        wNotch.rotation.y = Math.PI / 2;
        wNotch.position.set(0, (W.y0 + W.notchY) / 2, (W.half + W.notchZ) / 2);
        const wLeaf = new THREE.Group();
        wLeaf.add(wBody, wNotch);
        wLeaf.position.x = W.x;
        const zEnd = -W.half - W.travel;
        // 床の案内レール、戸当たり、振れ止め、駆動モーター
        f.add(box(0.10, 0.02, W.travel, mats.galvSteel, W.x, 0.010, -W.half - W.travel / 2 - 0.03));
        [-W.half - 0.10, zEnd - 0.02].forEach(function (z) {
            [-0.075, 0.075].forEach(function (dx) { f.add(box(0.07, W.y1 + 0.10, 0.08, mats.frameBlue, W.x + dx, (W.y1 + 0.10) / 2, z)); });
            f.add(box(0.30, 0.02, 0.20, mats.darkSteel, W.x, 0.012, z));
        });
        f.add(box(0.16, W.notchY, 0.03, mats.frameBlue, W.x, W.notchY / 2, W.half + 0.035));
        const wm = Z.makeCoolingMotor(0.07, 0.20, mats.motorBody, mats.darkSteel);
        wm.position.set(W.x - 0.24, 0.62, -W.half - 0.30);
        f.add(wm, box(0.14, 0.60, 0.16, mats.frameBlue, W.x - 0.24, 0.30, -W.half - 0.30));

        // ------------------------------------------------------------
        // 2. コイルカー側（操作側。Z一定の面で、下流側へ引き込む）
        // ------------------------------------------------------------
        const C = D.car;
        const w = C.x1 - C.x0;
        const h = C.y1 - C.y0;
        const cLeaf = doorLeaf(mats, w, h, true);
        cLeaf.position.set((C.x0 + C.x1) / 2, (C.y0 + C.y1) / 2, C.z);
        [-0.32, 0.32].forEach(function (k) { cLeaf.add(box(0.09, 0.16, 0.03, mats.galvSteel, k * w, h / 2 + 0.04, 0.04)); });   // 吊り車
        const x1 = C.x1 + C.travel;
        const top = C.y1 + 0.10;
        // 上部の走行レール（開口をまたぐ）と柱
        f.add(box(x1 - C.x0 + 0.20, 0.12, 0.14, mats.frameBlue, (C.x0 + x1) / 2, top + 0.06, C.z));
        f.add(box(x1 - C.x0, 0.03, 0.05, mats.galvSteel, (C.x0 + x1) / 2, top - 0.02, C.z));
        [[C.x0 - 0.06, 0], [C.x1 + 0.06, 0.085], [x1 + 0.06, 0]].forEach(function (p) {
            f.add(box(0.10, top + 0.02, 0.10, mats.frameBlue, p[0], (top + 0.02) / 2, C.z + p[1]), box(0.24, 0.02, 0.24, mats.darkSteel, p[0], 0.012, C.z + p[1]));
        });
        const cm = Z.makeCoolingMotor(0.08, 0.24, mats.motorBody, mats.darkSteel);
        cm.rotation.y = Math.PI / 2;
        cm.position.set(x1 - 0.30, top + 0.22, C.z);
        f.add(cm);
        // ドアの上流側は固定柵でふさぐ
        const Q = D.sleeve;
        const panel = function (a, b, y0, y1, windowed) {
            const p = doorLeaf(mats, b - a, y1 - y0, windowed);
            p.position.set((a + b) / 2, (y0 + y1) / 2, C.z);
            f.add(p);
        };
        panel(C.fenceX0, Q.x0 - 0.06, C.y0, C.y1, true);
        panel(Q.x1 + 0.06, C.x0 - 0.12, C.y0, C.y1, true);
        panel(Q.x0 - 0.06, Q.x1 + 0.06, Q.y1 + 0.02, C.y1, true);
        // スリーブ用の小さな引き戸：柵の外側を、上のレールに沿って上流側へ開く
        const qw = Q.x1 - Q.x0;
        const qh = Q.y1 - C.y0;
        const sLeaf = doorLeaf(mats, qw + 0.06, qh, false);
        const sx = (Q.x0 + Q.x1) / 2;
        sLeaf.position.set(sx, C.y0 + qh / 2, C.z + Q.dz);
        f.add(box(qw + Q.travel + 0.10, 0.06, 0.05, mats.galvSteel, sx - Q.travel / 2, Q.y1 + 0.04, C.z + Q.dz));
        f.add(box(0.10, top, 0.10, mats.frameBlue, C.fenceX0 - 0.05, top / 2, C.z));
        // 操作箱と、ドア錠の状態を示す表示灯の台
        const cb = Z.makeControlBox(0.42, 1.25, 0.26, mats, mats.ledAmber);
        cb.position.set(C.fenceX0 + 0.40, 0, C.z + 0.32);
        f.add(cb);
        Z.compactGroup(f);
        g.add(f, wLeaf, cLeaf, sLeaf);

        // 表示灯：緑＝閉（旋回できる） / 赤＝開（旋回できない）
        const lamps = [[W.x, W.y1 + 0.16, -W.half - 0.10], [C.x0 - 0.06, top + 0.20, C.z]].map(function (p) {
            const on = Z.makePost(0.045, 0.12, mats.ledGreen, p[0], p[1], p[2], 14);
            const off = Z.makePost(0.045, 0.12, mats.ledRed, p[0], p[1], p[2], 14);
            off.visible = false;
            g.add(on, off);
            return { closed: on, open: off };
        });
        Z.tagEquipment(g, 'pltcm_carousel_doors');
        root.add(g);

        const state = { wrapper: 0, car: 0, sleeve: 0 };
        /** 開度 0=閉 / 1=全開 */
        function setDoors(wrapper, car, sleeve) {
            state.sleeve = Z.clamp01(sleeve || 0);
            sLeaf.position.x = sx - state.sleeve * Q.travel;
            state.wrapper = Z.clamp01(wrapper);
            state.car = Z.clamp01(car);
            wLeaf.position.z = -state.wrapper * W.travel;
            cLeaf.position.x = (C.x0 + C.x1) / 2 + state.car * C.travel;
            [state.wrapper, Math.max(state.car, state.sleeve)].forEach(function (v, i) {
                lamps[i].closed.visible = v < 0.002;
                lamps[i].open.visible = v >= 0.002;
            });
        }
        setDoors(0, 0);
        return { setDoors: setDoors, state: state, leaves: { wrapper: wLeaf, car: cLeaf, sleeve: sLeaf } };
    }

    Z.buildPltcmCarouselDoors = buildPltcmCarouselDoors;
})(window);
