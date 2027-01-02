/**
 * V38 ZRM の先端支持（PORと左右のテンションリール）
 * 動きはすべて水平。横からリールの正面へ張り出し → 軸の向きにはめ込み → スリーブ（3つの爪）で、マンドレルの先の軸をつかんで固定する
 * スリーブはマンドレルと一緒に回り、後ろの軸受箱が受ける。PLTCM・CGL の先端支持（下から支える形）は machineKit.js
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const TWO_PI = Math.PI * 2;

    // 開度（0=固定 〜 1=退避）のうち、爪を開き終わる所と、軸から抜き終わる所
    const PART = Object.freeze({ clamp: 0.18, pull: 0.48 });
    const TRAVEL = 1.14;            // 横へ退く量。満巻コイル（半径 0.88 m）が通れる
    const PULL = 0.32;              // 軸の向きに抜く量
    const GRIP = 0.030;             // 爪が外へ開く量
    const HEAD_Z = 0.54;            // 軸受箱の中心（group の原点から操作側へ）
    const HOUSING = Object.freeze({ x0: 1.37, x1: 2.13 });      // 床に固定した伸縮箱（リール芯からの距離）

    /**
     * group の原点は、床の高さの、軸の先の中心（z=0.90）に置く
     * dir: 架台を置く側（-1=上流 / 1=下流）、journalR: つかむ軸の半径、getSpin: マンドレルの回転角を返す関数
     */
    function createZrmOutboard(mats, reelY, dir, journalR, getSpin) {
        const s = dir < 0 ? -1 : 1;
        const H = reelY > 0.3 && reelY < 5 ? reelY : 1;
        const JR = journalR > 0.03 && journalR < 0.3 ? journalR : 0.107;
        const g = new THREE.Group();
        const box = Z.makeBox;
        const mid = (HOUSING.x0 + HOUSING.x1) / 2;
        const long = HOUSING.x1 - HOUSING.x0;

        // 床に固定した架台と、横へ伸びる腕を納めた箱
        const base = new THREE.Group();
        base.add(box(long + 0.10, 0.06, 0.44, mats.darkSteel, s * mid, 0.03, HEAD_Z));
        [HOUSING.x0 + 0.12, HOUSING.x1 - 0.12].forEach(function (x) { base.add(box(0.14, H - 0.17, 0.30, mats.frameTeal, s * x, 0.06 + (H - 0.17) / 2, HEAD_Z)); });
        base.add(box(long, 0.26, 0.30, mats.frameTeal, s * mid, H, HEAD_Z));
        base.add(box(0.05, 0.30, 0.34, mats.darkSteel, s * (HOUSING.x0 + 0.025), H, HEAD_Z));
        // 腕を出し入れするシリンダーの後ろ側（箱の外へ出ている部分）
        base.add(Z.makeCylinderBetween([s * HOUSING.x1, H, HEAD_Z], [s * (HOUSING.x1 + 0.22), H, HEAD_Z], 0.075, mats.safetyOrange, 20));
        Z.compactGroup(base);
        g.add(base);

        // 2段に伸びる腕。1段目は、先の半分だけ動く
        const stage = new THREE.Group();
        stage.add(box(0.75, 0.19, 0.20, mats.frameTeal, s * 1.115, H, HEAD_Z));
        g.add(stage);
        const head = new THREE.Group();
        const body = new THREE.Group();
        body.add(box(0.72, 0.13, 0.14, mats.galvSteel, s * 0.50, H, HEAD_Z));
        // 軸受箱
        body.add(Z.makeZRoll(0.190, 0.36, mats.frameTeal, 0, H, HEAD_Z - 0.02, 36), Z.makeZRoll(0.120, 0.03, mats.darkSteel, 0, H, HEAD_Z + 0.17, 28));
        Z.compactGroup(body);
        head.add(body);

        // スリーブ：軸の向きに進み、3つの爪で軸をつかむ。マンドレルと一緒に回る
        const sleeve = new THREE.Group();
        sleeve.position.y = H;
        const barrel = new THREE.Group();
        barrel.add(Z.makeZRoll(0.150, 0.27, mats.chromeRoll, 0, 0, 0.225, 36));
        for (let i = 0; i < 6; i++) {
            const a = (i + 0.5) / 6 * TWO_PI;
            barrel.add(Z.makeZRoll(0.014, 0.02, mats.darkSteel, Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0.086, 10));
        }
        Z.compactGroup(barrel);
        sleeve.add(barrel);
        const jaws = [0, 1, 2].map(function (i) {
            const a = Math.PI / 2 + i / 3 * TWO_PI;
            const jaw = new THREE.Group();
            const half = 54 * Math.PI / 180;
            const m = Z.arcSegment(JR + 0.008, JR + 0.052, a - half, a + half, 0.15, mats.safetyOrange);
            m.position.z = -0.005;
            jaw.add(m);
            jaw.userData.out = [Math.cos(a), Math.sin(a)];
            sleeve.add(jaw);
            return jaw;
        });
        head.add(sleeve);
        g.add(head);

        const st = { open: 0, grip: 1, pull: 0, slide: 0 };
        function syncSpin() {
            const a = typeof getSpin === 'function' ? Number(getSpin()) : 0;
            if (st.grip > 0.5 && isFinite(a)) sleeve.rotation.z = a;        // つかんでいる間だけ、マンドレルと一緒に回る
        }
        /** 0=軸をつかんで固定 / 1=横へ退避 */
        function setOpen(v) {
            const k = Z.clamp01(v);
            const c = Math.min(1, k / PART.clamp);
            st.open = k;
            st.grip = 1 - c;
            st.pull = Z.clamp01((k - PART.clamp) / (PART.pull - PART.clamp)) * PULL;
            st.slide = Z.clamp01((k - PART.pull) / (1 - PART.pull)) * TRAVEL;
            jaws.forEach(function (j) { j.position.set(j.userData.out[0] * GRIP * c, j.userData.out[1] * GRIP * c, 0); });
            sleeve.position.z = st.pull;
            head.position.x = s * st.slide;
            stage.position.x = s * st.slide / 2;
            syncSpin();
        }
        setOpen(0);
        return { group: g, head: head, sleeve: sleeve, jaws: jaws, setOpen: setOpen, syncSpin: syncSpin, state: st, part: PART };
    }

    Z.createZrmOutboard = createZrmOutboard;
})(window);
