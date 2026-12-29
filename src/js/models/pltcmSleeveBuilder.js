/**
 * V27 PLTCM スリーブ挿入装置（カローゼルのベルトラッパー側のリール）
 * 1) ラック    : 下り傾斜のレールにスリーブを並べ、下端の切り出しレバーで1本ずつ転がし出す
 * 2) フィーダー: 電磁石のパッドを付けた旋回アーム。ラックの下端から取り、供給台車の受けへ渡す
 * 3) 供給台車  : レールを走り、受けに載せたスリーブを、安全柵の小さな扉からリールの正面まで運ぶ
 * 4) クランプ  : 左右の爪で、運ぶ間のスリーブをつかむ
 * 5) プッシャー: 多段シリンダーの筒で、縮めたマンドレルへスリーブを押し込む
 * 寸法は公開資料（スリーブを1本ずつ切り出し、リール芯に合わせて待ち、軸方向へ押し込む方式）をもとにしたモデル値。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    // 供給の進み（0〜1）の区切り：レバー → 転がり → 受渡し → アームが戻る
    const FEED = Object.freeze({ TILT: 0.08, ROLL: 0.28, TAKE: 0.30, BACK: 0.36, GIVE: 0.66, LEAVE: 0.74 });
    const ARM = Object.freeze({ X: -0.583, Y: -0.210, R: 0.62, RACK: 115.5 * Math.PI / 180, CAR: 19.8 * Math.PI / 180 });    // リール芯から見た旋回中心、旋回半径、向き
    const RACK = Object.freeze({ PITCH: 0.55, SLOPE: 8 * Math.PI / 180, COUNT: 5 });

    /** スリーブ（薄い筒）を、内側が見える2部品で作る。at: [[x, y, z]…] の位置に並べて1つにまとめる */
    function sleeveMesh(mats, r, len, at) {
        const g = new THREE.Group();
        const bore = r - 0.018;
        const skin = mats.sleeveSkin || mats.lineWhite;
        const inner = mats.sleeveInner || mats.lineWhite;
        at.forEach(function (p) {
            [[r, skin], [bore, inner]].forEach(function (c) {
                const m = new THREE.Mesh(new THREE.CylinderGeometry(c[0], c[0], len, 48, 1, true), c[1]);
                m.rotation.x = Math.PI / 2;
                m.position.set(p[0], p[1], p[2]);
                g.add(m);
            });
            [-1, 1].forEach(function (s) {
                const m = new THREE.Mesh(new THREE.RingGeometry(bore, r, 48), inner);
                m.position.set(p[0], p[1], p[2] + s * len / 2);
                if (s < 0) m.rotation.y = Math.PI;
                g.add(m);
            });
        });
        return Z.compactGroup(g);
    }

    function buildPltcmSleeveUnit(root, mats) {
        const L = Z.PLTCM_LAYOUT;
        const S = L.SLEEVE;
        const X = L.WIND_X;
        const Y = L.WIND_Y;
        const R = S.R;
        const ZT = S.Z_TAKE;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const clamp01 = Z.clamp01;
        const ease = Z.sequenceKit.ease;
        const seg = Z.sequenceKit.seg;
        function part(id, list) {
            const g = new THREE.Group();
            list.forEach(function (o) { g.add(o); });
            Z.tagEquipment(g, id);
            root.add(g);
            return g;
        }

        // ------------------------------------------------------------
        // 1. ラック（傾いたレール・補充箱・切り出しレバー）
        // ------------------------------------------------------------
        const C0 = [X + ARM.X + ARM.R * Math.cos(ARM.RACK), Y + ARM.Y + ARM.R * Math.sin(ARM.RACK)];      // 下端で待つスリーブの芯
        const ux = -Math.cos(RACK.SLOPE);
        const uy = Math.sin(RACK.SLOPE);
        /** 下端から、坂の上へ a、レールと直角の上向きへ n だけ進んだ点 */
        const at = function (a, n) { return [C0[0] + ux * a - uy * -n, C0[1] + uy * a - ux * n]; };
        const rk = new THREE.Group();
        const railLen = RACK.PITCH * RACK.COUNT + 0.42;
        [-0.45, 0.45].forEach(function (z) {
            const p = at(railLen / 2 - 0.10, -R - 0.035);
            const b = box(railLen, 0.07, 0.07, mats.galvSteel, p[0], p[1], ZT + z);
            b.rotation.z = -RACK.SLOPE;
            rk.add(b);
        });
        [-0.70, 0.70].forEach(function (z) {
            const p = at(railLen / 2 - 0.05, -R + 0.08);
            const b = box(railLen - 0.10, 0.10, 0.03, mats.safetyYellow, p[0], p[1], ZT + z);         // 横ずれを防ぐ案内
            b.rotation.z = -RACK.SLOPE;
            rk.add(b);
            [0.12, 1.45, 2.75].forEach(function (a) {
                const q = at(a, -R - 0.02);
                rk.add(box(0.09, q[1] - 0.02, 0.09, mats.frameBlue, q[0], (q[1] - 0.02) / 2, ZT + z), box(0.22, 0.02, 0.22, mats.frameBlue, q[0], 0.012, ZT + z));
            });
        });
        [0.12, 1.45, 2.75].forEach(function (a) { const q = at(a, -R - 0.10); rk.add(box(0.08, 0.06, 1.46, mats.frameBlue, q[0], q[1], ZT)); });
        // 坂の上の補充箱。のれん状のゴムの奥から、次のスリーブが出てくる
        const bx = at(RACK.PITCH * RACK.COUNT + 0.02, 0.02);
        rk.add(box(0.72, 0.84, 1.56, mats.frameBlue, bx[0], bx[1], ZT), box(0.02, 0.74, 1.40, mats.hoseRubber, bx[0] + 0.366, bx[1], ZT), box(0.80, 0.04, 1.64, mats.safetyYellow, bx[0], bx[1] + 0.44, ZT));
        Z.compactGroup(rk);
        const line = [];
        for (let i = 1; i <= RACK.COUNT; i++) { const p = at(RACK.PITCH * i, 0); line.push([p[0], p[1], ZT]); }
        const queue = sleeveMesh(mats, R, S.LEN, line);
        // 切り出しレバー：左右のピンが交互に上がり、下端の1本と、次の1本を分ける
        const lever = new THREE.Group();
        const lp = at(0.035, -0.37);
        lever.position.set(lp[0], lp[1], ZT);
        const lf = new THREE.Group();
        [-0.36, 0.36].forEach(function (z) {
            lf.add(box(0.60, 0.035, 0.03, mats.safetyOrange, 0, 0, z));
            [-0.275, 0.275].forEach(function (d) { lf.add(box(0.03, 0.155, 0.03, mats.safetyOrange, d, 0.0775, z)); });
        });
        lf.add(zroll(0.028, 0.80, mats.safetyOrange, 0, 0, 0, 16));
        Z.compactGroup(lf);
        lever.add(lf);
        part('pltcm_sleeve_rack', [rk, queue, lever]);

        // ------------------------------------------------------------
        // 2. フィーダー（旋回アーム＋電磁石パッド）
        // ------------------------------------------------------------
        const PX = X + ARM.X;
        const PY = Y + ARM.Y;
        const fb = new THREE.Group();
        fb.add(box(0.30, 0.04, 0.62, mats.darkSteel, PX, 0.02, ZT), box(0.18, PY - 0.10, 0.22, mats.frameTeal, PX, (PY - 0.10) / 2 + 0.02, ZT), box(0.20, 0.20, 0.26, mats.frameTeal, PX, PY - 0.02, ZT));
        const fm = Z.makeCoolingMotor(0.085, 0.22, mats.motorBody, mats.darkSteel);
        fm.position.set(PX, PY, ZT + 0.54);
        fb.add(fm, box(0.16, PY - 0.08, 0.10, mats.frameTeal, PX, (PY - 0.08) / 2, ZT + 0.52));
        Z.compactGroup(fb);
        const arm = new THREE.Group();
        arm.position.set(PX, PY, ZT);
        const af = new THREE.Group();
        const tip = ARM.R - R - 0.006;                  // パッドの面（スリーブとのすき間 6 mm）
        [-0.25, 0.25].forEach(function (z) {
            af.add(Z.makeArmPlate([[0, 0], [tip - 0.05, 0]], 0.17, 0.11, 0.045, mats.safetyYellow, z));
            af.add(box(0.045, 0.12, 0.16, mats.darkSteel, tip - 0.0225, 0, z));     // 電磁石
        });
        af.add(zroll(0.045, 0.66, mats.safetyYellow, 0, 0, 0.05, 18), box(0.05, 0.06, 0.50, mats.safetyYellow, tip - 0.10, 0, 0));
        Z.compactGroup(af);
        arm.add(af);
        part('pltcm_sleeve_feeder', [fb, arm]);

        // ------------------------------------------------------------
        // 3. 供給台車（Zはスリーブの中心を0とした位置）
        // ------------------------------------------------------------
        const rails = new THREE.Group();
        [-0.35, 0.35].forEach(function (d) { rails.add(box(0.05, 0.05, 4.10, mats.galvSteel, X + d, 0.025, 4.15)); });
        rails.add(box(0.90, 0.16, 0.10, mats.hazardStripe, X, 0.08, 6.25));
        Z.compactGroup(rails);
        const car = new THREE.Group();
        car.position.x = X;
        const cb = new THREE.Group();
        cb.add(box(0.66, 0.16, 1.30, mats.frameTeal, 0, 0.24, 1.37));
        [-0.35, 0.35].forEach(function (d) { [0.92, 1.82].forEach(function (z) { cb.add(zroll(0.085, 0.05, mats.darkSteel, d, 0.135, z, 20)); cb.children[cb.children.length - 1].rotation.y = Math.PI / 2; }); });
        // 受けの片持ちばりと、スリーブを支えるV字のころ
        cb.add(box(0.20, 0.11, 1.45, mats.frameTeal, 0, 0.435, 0.175), box(0.24, 0.20, 0.20, mats.frameTeal, 0, 0.40, 0.86));
        [-0.45, 0, 0.45].forEach(function (z) {
            [-1, 1].forEach(function (s) {
                const a = 55 * Math.PI / 180;
                cb.add(zroll(0.035, 0.09, mats.urethane || mats.rubberBelt, s * Math.cos(a) * (R + 0.036), Y - Math.sin(a) * (R + 0.036), z, 16), box(0.09, 0.05, 0.05, mats.frameTeal, s * 0.135, 0.475, z));
            });
        });
        cb.add(box(0.68, 0.05, 0.07, mats.frameTeal, 0, 0.43, -0.44));             // クランプの支点ばり
        // プッシャーの受け台・走行モーター・油圧ユニット
        [1.18, 1.84].forEach(function (z) { cb.add(box(0.20, Y - 0.36, 0.10, mats.frameTeal, 0, (Y - 0.04) / 2 + 0.14, z)); });
        const cm = Z.makeCoolingMotor(0.075, 0.24, mats.motorBody, mats.darkSteel);
        cm.position.set(0.22, 0.42, 1.55);
        cb.add(cm);
        Z.compactGroup(cb);
        car.add(cb);

        // ------------------------------------------------------------
        // 4. クランプ（左右の爪を、1本のシリンダーで開閉する）
        // ------------------------------------------------------------
        const HINGE = [0.30, -0.37];
        const jaws = [-1, 1].map(function (s) {
            const list = [];
            for (let a = 150; a <= 200; a += 10) list.push([Math.cos(a * Math.PI / 180) * (R + 0.004), Math.sin(a * Math.PI / 180) * (R + 0.004)]);
            list.push([-0.262, -0.34], [-0.262, -0.50], [-0.338, -0.50], [-0.338, -0.10]);
            for (let a = 195; a >= 150; a -= 15) list.push([Math.cos(a * Math.PI / 180) * (R + 0.045), Math.sin(a * Math.PI / 180) * (R + 0.045)]);
            const pts = list.map(function (p) { return [s < 0 ? p[0] + HINGE[0] : -p[0] - HINGE[0], p[1] - HINGE[1]]; });
            const g = new THREE.Group();
            g.position.set(s * HINGE[0], Y + HINGE[1], -0.44);
            const f = new THREE.Group();
            f.add(Z.makePlate(s < 0 ? pts : pts.reverse(), 0.12, mats.safetyOrange, 0, 0, 0), zroll(0.034, 0.17, mats.safetyOrange, 0, 0, 0, 16));
            Z.compactGroup(f);
            g.add(f);
            return g;
        });
        const jawCyl = Z.createSlimActuator(mats, 0.022, 0.30);
        const clampG = new THREE.Group();
        clampG.add(jaws[0], jaws[1], jawCyl.group);
        car.add(clampG);

        // ------------------------------------------------------------
        // 5. プッシャー（スリーブと同じ太さの筒で、端面を押す）
        // ------------------------------------------------------------
        const pushG = new THREE.Group();
        const F0 = S.LEN / 2 + 0.005;                   // 押し筒の前面（引いた位置）
        const barrel = new THREE.Group();
        barrel.add(zroll(0.100, 0.86, mats.safetyOrange, 0, Y, 1.51, 28), zroll(0.120, 0.05, mats.safetyOrange, 0, Y, 1.11, 28), zroll(0.120, 0.05, mats.safetyOrange, 0, Y, 1.92, 28));
        Z.compactGroup(barrel);
        const cup = new THREE.Group();
        const shell = new THREE.Shape();
        shell.absarc(0, 0, R - 0.002, 0, Math.PI * 2, false);
        const hole = new THREE.Path();
        hole.absarc(0, 0, R - 0.018, 0, Math.PI * 2, true);
        shell.holes.push(hole);
        const sg = new THREE.ExtrudeGeometry(shell, { depth: 0.36, bevelEnabled: false, curveSegments: 40 });
        const sm = new THREE.Mesh(sg, mats.safetyYellow);
        sm.position.set(0, Y, F0);
        cup.add(sm, zroll(R - 0.004, 0.030, mats.safetyYellow, 0, Y, F0 + 0.375, 40));
        Z.compactGroup(cup);
        const stages = [0.078, 0.060, 0.044].map(function (r) { return zroll(r, 0.66, mats.workRoll, 0, Y, 1.39, 20); });
        pushG.add(barrel, cup, stages[0], stages[1], stages[2]);
        car.add(pushG);
        part('pltcm_sleeve_car', [rails, car]);
        Z.tagEquipment(clampG, 'pltcm_sleeve_clamp');
        Z.tagEquipment(pushG, 'pltcm_sleeve_pusher');

        // 運んでいる1本
        const moving = sleeveMesh(mats, R, S.LEN, [[0, 0, 0]]);
        Z.tagEquipment(moving, 'pltcm_sleeve_car');
        root.add(moving);

        const WAIT = (ZT - S.Z_WAIT) / (ZT - S.Z_PUSH);
        const STROKE = S.Z_PUSH;                        // 押し切ると、スリーブの中心が板幅の中央（z=0）へ来る
        const st = { car: WAIT, clamp: 1, push: 0, feed: 0, inside: false, loaded: true, sleeve: null };
        /**
         * o: { car: 0=ラック側で受取り / WAIT=扉の外で待機 / 1=リールの正面, clamp: 1=つかむ, push: 0〜1, feed: 供給の進み 0〜1, loaded: 台車にスリーブがあるか,
         *      ready: リールが受け入れられるか（偽の時は、扉の外より先へ進まない） }
         * 連動：供給は台車が受取り位置にいる時だけ、押込みはリールの正面にいる時だけ動く
         */
        function setPose(o) {
            const n = function (v, d) { return typeof v === 'number' && isFinite(v) ? clamp01(v) : d; };
            let c = n(o.car, WAIT);
            if (o.ready === false) c = Math.min(c, WAIT);
            const push = c > 0.995 ? n(o.push, 0) : 0;
            const f = c < 0.005 ? n(o.feed, 0) : 0;
            const given = f >= FEED.GIVE;
            const loaded = o.loaded === true || given;
            const grip = f > 0 ? ease(f, FEED.GIVE + 0.01, FEED.LEAVE) : n(o.clamp, 1);
            const z = ZT + (S.Z_PUSH - ZT) * c;
            car.position.z = z;
            cup.position.z = -push * STROKE;
            stages.forEach(function (s, i) { s.position.z = 1.39 - push * STROKE * (i + 1) / 3; });

            const open = (1 - grip) * 0.58;
            jaws[0].rotation.z = open;
            jaws[1].rotation.z = -open;
            const lx = HINGE[0] - 0.115 * Math.sin(open);
            const ly = Y + HINGE[1] - 0.115 * Math.cos(open);
            jawCyl.set([-lx, ly, -0.44], [lx, ly, -0.44]);

            // 切り出しレバー：下端のピンを上げて次の1本を受け止め、アームが持ち上げる前に下げる
            lever.rotation.z = -RACK.SLOPE + 0.24 * (2 * (ease(f, 0, FEED.TILT) - ease(f, FEED.TAKE, FEED.BACK)) - 1);
            const roll = f < FEED.TAKE ? Math.pow(seg(f, FEED.TILT, FEED.ROLL), 1.6) * RACK.PITCH : 0;
            queue.position.set(-ux * roll, -uy * roll, 0);
            const a = ARM.RACK + (ARM.CAR - ARM.RACK) * (ease(f, FEED.BACK, FEED.GIVE) - ease(f, FEED.LEAVE, 1));
            arm.rotation.z = a;

            const carried = f >= FEED.TAKE && !given;
            moving.visible = carried || loaded;
            if (carried) moving.position.set(PX + ARM.R * Math.cos(a), PY + ARM.R * Math.sin(a), ZT);
            else moving.position.set(X, Y, z - push * STROKE);
            st.car = c; st.clamp = grip; st.push = push; st.feed = f; st.inside = c > WAIT + 0.002; st.loaded = loaded;
            st.sleeve = moving.visible ? moving.position.toArray() : null;
            return st;
        }
        setPose({ car: WAIT, clamp: 1, loaded: true });
        return { setPose: setPose, state: st, WAIT: WAIT, STROKE: STROKE, parts: { car: car, arm: arm, rack: rk, moving: moving, jaws: jaws, cup: cup } };
    }

    /** コイルの内側に、幅を変えても長さの変わらないスリーブを付ける。コイルが見えている間だけ表示する */
    function addCoilSleeve(mats, holder, r) {
        const show = Z.attachSleeve(mats, holder.group, r);
        const g = holder.group.children[holder.group.children.length - 1];
        g.updateMatrix = function () {
            this.scale.z = 1 / (holder.group.scale.z || 1);
            THREE.Object3D.prototype.updateMatrix.call(this);
        };
        const setRadius = holder.setRadius;
        holder.setRadius = function (v) {
            const out = setRadius(v);
            show(holder.getRadius() > 0);
            return out;
        };
        show(holder.getRadius() > 0);
        return holder;
    }

    Z.SLEEVE_FEED = FEED;
    Z.buildPltcmSleeveUnit = buildPltcmSleeveUnit;
    Z.addCoilSleeve = addCoilSleeve;
})(window);
