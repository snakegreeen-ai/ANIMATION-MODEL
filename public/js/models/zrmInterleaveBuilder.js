/**
 * V15 ZRM 合紙装置（左右テンションリールの外側）
 * ・紙ロールを片持ちの軸で支え、案内ロールを通してコイルの上側へ紙を送る（ほどく時は巻き取る）
 * ・旋回クレーンで、使い終わった紙ロールを受台へ下ろし、新しい紙ロールを軸へ差し込む
 * 右側の座標で計算し、左側は X を反転する。寸法は公開資料の立体図と人の背丈から推定したモデル値。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    // 右側（+X）での位置
    const G = Object.freeze({
        REEL: [8.70, 2.75], GUIDE: [7.85, 2.15], GUIDE_R: 0.06, CORE_R: 0.10, MIN_R: 0.125, MAX_R: 0.38, WIDTH: 1.26,
        POST_Z: -1.42, PIVOT: [9.95, 2.35], ARM_Y: 4.36, ARM_LEN: 2.85,
        NEW_X: 11.42, OLD_X: 12.30, STAND_Z: 2.00, STAND_Y: 0.60,
        LIFT: Object.freeze({ x0: 11.01, x1: 12.73, z0: 1.26, z1: 2.74, stroke: 3.20 }),   // 紙ロールの昇降台（床の開口）
        CARRY_Y: 2.75, SWING_Y: 3.35, PARK: [-0.95, 1.50], EMPTY_Y: 2.95
    });
    const TURN_TH = 0.004;      // 紙1巻き分の見た目の厚さ。回る速さを板の速さに近づける値

    /** 紙ロールの残量から半径を求める（巻かれた面積に比例） */
    function paperRadius(remain) {
        const k = typeof remain === 'number' && isFinite(remain) ? Math.max(0, Math.min(1, remain)) : 1;
        return Math.sqrt(G.MIN_R * G.MIN_R + k * (G.MAX_R * G.MAX_R - G.MIN_R * G.MIN_R));
    }

    /** 右側の座標での紙の経路（コイルの上側 → 案内ロールの下 → 紙ロールの下側） */
    function paperPath(coilR, rollR) {
        const L = Z.ZRM_LAYOUT;
        return Z.solveStripPath([
            Z.stripRoll(L.RTR_X, L.TR_Y, coilR + 0.004, -1),
            Z.stripRoll(G.GUIDE[0], G.GUIDE[1], G.GUIDE_R, 1),
            Z.stripRoll(G.REEL[0], G.REEL[1], rollR, 1)
        ]);
    }

    /** 旋回クレーンの吊り具の動き。0〜1 を渡すと { x, z, y, old:今吊っている物, ... } を返す */
    function cranePose(k) {
        const ANG = function (x, z) { return Math.atan2(z - G.PIVOT[1], x - G.PIVOT[0]); };
        const RAD = function (x, z) { return Math.hypot(x - G.PIVOT[0], z - G.PIVOT[1]); };
        const M1 = [ANG(G.REEL[0], 1.95) , RAD(G.REEL[0], 1.95)];
        const S_NEW = [ANG(G.NEW_X, G.STAND_Z), RAD(G.NEW_X, G.STAND_Z)];
        const S_OLD = [ANG(G.OLD_X, G.STAND_Z), RAD(G.OLD_X, G.STAND_Z)];
        const M0 = [ANG(G.REEL[0], 0), RAD(G.REEL[0], 0)];
        // 旋回中は、隣のピンチロールの上を越えるため高く吊る
        // [区間の長さ, 種類, 始点, 終点, 高さ始, 高さ終, 吊っている物]
        const LIST = [
            [0.09, 'swing', G.PARK, M0, G.EMPTY_Y, G.EMPTY_Y, null],
            [0.02, 'hold', M0, M0, G.EMPTY_Y, G.CARRY_Y, null],
            [0.10, 'pull', 0, 1.95, G.CARRY_Y, G.CARRY_Y, 'old'],
            [0.11, 'swing', M1, S_OLD, G.CARRY_Y, G.SWING_Y, 'old'],
            [0.08, 'hold', S_OLD, S_OLD, G.SWING_Y, G.STAND_Y, 'old'],
            [0.07, 'hold', S_OLD, S_OLD, G.STAND_Y, 1.70, null],
            [0.04, 'swing', S_OLD, S_NEW, 1.70, 1.70, null],
            [0.06, 'hold', S_NEW, S_NEW, 1.70, G.STAND_Y, null],
            [0.09, 'hold', S_NEW, S_NEW, G.STAND_Y, G.SWING_Y, 'new'],
            [0.12, 'swing', S_NEW, M1, G.SWING_Y, G.CARRY_Y, 'new'],
            [0.11, 'pull', 1.95, 0, G.CARRY_Y, G.CARRY_Y, 'new'],
            [0.02, 'hold', M0, M0, G.CARRY_Y, G.EMPTY_Y, null],
            [0.09, 'swing', M0, G.PARK, G.EMPTY_Y, G.EMPTY_Y, null]
        ];
        const at = function (s, e) {
            const q = e * e * (3 - 2 * e);
            const mix = function (a, b) { return a + (b - a) * q; };
            const y = mix(s[4], s[5]);
            if (s[1] === 'pull') return { x: G.REEL[0], z: mix(s[2], s[3]), y: y, load: s[6] };
            const a = mix(s[2][0], s[3][0]);
            const r = mix(s[2][1], s[3][1]);
            return { x: G.PIVOT[0] + Math.cos(a) * r, z: G.PIVOT[1] + Math.sin(a) * r, y: y, load: s[6] };
        };
        if (typeof k !== 'number' || !isFinite(k)) {
            const p = at(LIST[0], 0);
            return Object.assign(p, { oldOnReel: true, newOnReel: false, oldOnStand: false, newOnStand: true });
        }
        let u = Math.max(0, Math.min(1, k));
        let i = 0;
        while (i < LIST.length - 1 && u >= LIST[i][0]) { u -= LIST[i][0]; i += 1; }
        const p = at(LIST[i], Math.min(1, u / LIST[i][0]));
        return Object.assign(p, { oldOnReel: i < 2, newOnReel: i > 10, oldOnStand: i > 4, newOnStand: i < 8 });
    }

    function buildSide(scene, mats, pm, sx) {
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const post = Z.makePost;
        const X = function (x) { return sx * x; };
        const finish = function (g) { return Z.finishDetail(scene, g, 'zrm_interleave'); };

        // ---- 固定部：支柱・軸受・電動機・案内ロールの腕・交換用の受台・旋回クレーンの支柱 ----
        const f = new THREE.Group();
        const rx = X(G.REEL[0]);
        f.add(box(0.36, 3.02, 0.40, mats.frameTeal, rx, 1.53, G.POST_Z), box(0.72, 0.05, 0.70, mats.darkSteel, rx, 0.025, G.POST_Z));
        [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { f.add(post(0.022, 0.05, mats.galvSteel, rx + a * 0.29, 0.07, G.POST_Z + b * 0.28, 8)); }); });
        f.add(box(0.44, 0.44, 0.62, mats.frameTeal, rx, G.REEL[1], G.POST_Z + 0.12), zroll(0.19, 0.10, mats.darkSteel, rx, G.REEL[1], G.POST_Z + 0.48, 28));
        const mot = Z.makeCoolingMotor(0.15, 0.40, mats.motorBody, mats.darkSteel);
        mot.position.set(rx, G.REEL[1], G.POST_Z - 0.44);
        f.add(mot, zroll(0.10, 0.10, mats.galvSteel, rx, G.REEL[1], G.POST_Z - 0.21, 20));
        // 案内ロールを支える腕
        f.add(Z.makeArmPlate([[rx, G.REEL[1] - 0.10], [X(8.32), 2.30], [X(G.GUIDE[0]), G.GUIDE[1]]], 0.20, 0.13, 0.05, mats.frameTeal, G.POST_Z + 0.56));
        f.add(zroll(0.075, 0.12, mats.darkSteel, X(G.GUIDE[0]), G.GUIDE[1], G.POST_Z + 0.60, 20));
        const cb = Z.makeControlBox(0.34, 0.46, 0.18, mats);
        cb.position.set(rx + sx * 0.36, 1.35, G.POST_Z + 0.06);
        f.add(cb);
        // 昇降台（床の開口から地下の保管場所へ下りる）と、その上の受台（使用前・使用後の2本分）
        const K = G.LIFT;
        const lift = new THREE.Group();
        const kx = X((K.x0 + K.x1) / 2);
        const kz = (K.z0 + K.z1) / 2;
        const kw = K.x1 - K.x0;
        const kd = K.z1 - K.z0;
        lift.add(box(kw - 0.05, 0.05, kd - 0.05, mats.checkerPlate || mats.galvSteel, kx, -0.025, kz), box(kw - 0.4, 0.12, kd - 0.4, mats.frameBlue, kx, -0.11, kz));
        [-1, 1].forEach(function (s) { f.add(box(0.09, K.stroke + 0.62, 0.09, mats.frameBlue, kx + s * (kw / 2 + 0.03), -(K.stroke + 0.62) / 2 - 0.20, kz)); });
        [-1, 1].forEach(function (s) { f.add(box(kw + 0.20, 0.012, 0.09, mats.hazardStripe, kx, 0.006, kz + s * (kd / 2 + 0.05)), box(0.09, 0.012, kd + 0.02, mats.hazardStripe, kx + s * (kw / 2 + 0.05), 0.006, kz)); });
        [G.NEW_X, G.OLD_X].forEach(function (x) {
            [-0.44, 0.44].forEach(function (dz) {
                lift.add(box(0.74, 0.08, 0.10, mats.safetyYellow, X(x), 0.10, G.STAND_Z + dz));
                [-1, 1].forEach(function (s) {
                    const w = box(0.10, 0.34, 0.10, mats.safetyYellow, X(x) + s * 0.30, 0.25, G.STAND_Z + dz);
                    w.rotation.z = -s * 0.55;
                    lift.add(w);
                });
            });
            lift.add(box(0.08, 0.06, 1.0, mats.safetyYellow, X(x), 0.03, G.STAND_Z));
        });
        finish(lift);
        const ram = post(0.10, 1, mats.workRoll, kx, 0, kz, 18);
        Z.tagEquipment(ram, 'zrm_interleave');
        scene.add(ram);
        // 旋回クレーンの支柱
        const px = X(G.PIVOT[0]);
        f.add(post(0.075, G.ARM_Y - 0.16, mats.safetyYellow, px, (G.ARM_Y - 0.16) / 2, G.PIVOT[1], 24), box(0.52, 0.04, 0.52, mats.darkSteel, px, 0.02, G.PIVOT[1]));
        [0, 1, 2, 3].forEach(function (i) { const r = box(0.16, 0.30, 0.02, mats.safetyYellow, px + Math.cos(i * Math.PI / 2) * 0.15, 0.18, G.PIVOT[1] + Math.sin(i * Math.PI / 2) * 0.15); r.rotation.y = -i * Math.PI / 2; f.add(r); });
        finish(f);

        // ---- 旋回アーム ----
        const arm = new THREE.Group();
        arm.position.set(px, G.ARM_Y, G.PIVOT[1]);
        arm.add(box(G.ARM_LEN + 0.2, 0.14, 0.075, mats.safetyYellow, G.ARM_LEN / 2 - 0.05, 0, 0), post(0.10, 0.28, mats.safetyYellow, 0, -0.02, 0, 24));
        const stay = Z.makeCylinderBetween([0, 0.55, 0], [G.ARM_LEN * 0.72, 0.08, 0], 0.018, mats.galvSteel, 8);
        arm.add(stay, post(0.05, 0.50, mats.safetyYellow, 0, 0.32, 0, 16));
        finish(arm);

        // ---- 巻上げ機と吊り具 ----
        const hoist = new THREE.Group();
        hoist.add(box(0.30, 0.18, 0.22, mats.safetyOrange, 0, G.ARM_Y - 0.19, 0), Z.makeXRoll(0.07, 0.16, mats.darkSteel, 0.20, G.ARM_Y - 0.19, 0, 16));
        finish(hoist);
        const rope = post(0.008, 1, mats.darkSteel, 0, 0, 0, 6);
        const hook = new THREE.Group();
        hook.add(box(0.10, 0.09, 0.96, mats.safetyYellow, 0, 0.55, 0), box(0.12, 0.10, 0.12, mats.safetyOrange, 0, 0.62, 0));
        [-0.40, 0.40].forEach(function (z) { hook.add(box(0.012, 0.16, 0.07, mats.rubberBelt, 0, 0.46, z)); });
        finish(hook);
        Z.tagEquipment(rope, 'zrm_interleave');
        scene.add(rope);
        // 紙ロールを吊る帯（吊っている時だけ見せる）
        const sling = new THREE.Group();
        [-0.40, 0.40].forEach(function (z) {
            const t = new THREE.Mesh(new THREE.CylinderGeometry(G.MAX_R + 0.012, G.MAX_R + 0.012, 0.07, 32, 1, true), mats.rubberBelt);
            t.rotation.x = Math.PI / 2;
            t.position.z = z;
            sling.add(t);
        });
        finish(sling);

        // ---- 紙ロール（軸の上・運搬中・受台） ----
        const makeRoll = function () {
            const c = Z.createHollowCoil({ coilSteel: pm.paper, coilEndMat: pm.end, darkSteel: pm.core }, G.WIDTH, G.CORE_R);
            Z.tagEquipment(c.mesh, 'zrm_interleave');
            scene.add(c.mesh);
            return c;
        };
        const main = makeRoll();
        const carried = makeRoll();
        const standNew = makeRoll();
        const standOld = makeRoll();
        main.mesh.name = 'zrm_paper_roll_' + (sx < 0 ? 'l' : 'r');
        main.mesh.position.set(rx, G.REEL[1], 0);
        standNew.mesh.position.set(X(G.NEW_X), G.STAND_Y, G.STAND_Z);
        standOld.mesh.position.set(X(G.OLD_X), G.STAND_Y, G.STAND_Z);

        // ---- 軸（紙の芯を内側から押さえる爪付き） ----
        const shaft = new THREE.Group();
        shaft.position.set(rx, G.REEL[1], 0);
        shaft.add(zroll(0.062, 1.76, mats.mandrelSteel, 0, 0, -0.18, 24), zroll(0.080, 0.05, mats.darkSteel, 0, 0, -0.68, 24));
        for (let i = 0; i < 4; i++) {
            const a = i * Math.PI / 2;
            const k = box(0.036, 0.022, 1.20, mats.galvSteel, Math.cos(a) * 0.082, Math.sin(a) * 0.082, 0);
            k.rotation.z = a;
            shaft.add(k);
        }
        shaft.add(box(0.13, 0.03, 0.02, mats.safetyOrange, 0, 0, 0.705));
        finish(shaft);
        const guide = zroll(G.GUIDE_R - 0.004, 1.56, mats.workRoll, X(G.GUIDE[0]), G.GUIDE[1], -0.07, 24);
        Z.tagEquipment(guide, 'zrm_interleave');
        scene.add(guide);

        // ---- 紙 ----
        const web = Z.createStrip({ stripSteel: pm.web }, 40, 0.005, 1.22);
        web.mesh.name = 'zrm_paper_web_' + (sx < 0 ? 'l' : 'r');
        Z.tagEquipment(web.mesh, 'zrm_interleave');
        web.mesh.castShadow = false;
        web.mesh.frustumCulled = false;     // 形が変わるため、画面外判定と小部品の省略から外す
        scene.add(web.mesh);

        let shown = 1;
        /** coilR: リールの板コイルの半径（紙を渡す時）、remain・web・swap は zrmInterleave.js を参照 */
        function setPose(p, coilR) {
            const q = p || {};
            const r = paperRadius(q.remain);
            const full = paperRadius(1);
            const c = cranePose(q.swap);
            main.setRadius(c.oldOnReel ? r : (c.newOnReel ? full : 0));
            carried.setRadius(c.load === 'old' ? r : (c.load === 'new' ? full : 0));
            // 交換した後は、使い終わったロールを昇降台で地下へ下ろし、新しいロールを載せて戻る
            const st = q.stock;
            const down = st ? Z.clamp01(st.down) * G.LIFT.stroke : 0;
            const ru = st ? paperRadius(st.used) : r;
            const oldR = st ? ru * Z.clamp01(st.oldK) : (c.oldOnStand ? r : 0);
            lift.position.y = -down;
            ram.scale.y = Math.max(0.05, G.LIFT.stroke + 0.62 - down);
            ram.position.y = -0.17 - down - ram.scale.y / 2;
            standNew.setRadius(st ? full * Z.clamp01(st.newK) : (c.newOnStand ? full : 0));
            standNew.mesh.position.y = G.STAND_Y - down;
            standOld.setRadius(oldR);
            standOld.mesh.position.y = G.STAND_Y - down - (full - ru) * 1.15;      // 細いロールは受台の谷へ深く入る
            carried.mesh.position.set(X(c.x), c.y, c.z);
            sling.visible = carried.mesh.visible;
            sling.position.copy(carried.mesh.position);
            sling.scale.set((c.load === 'old' ? r : full) / full, (c.load === 'old' ? r : full) / full, 1);
            hook.position.set(X(c.x), c.y, c.z);
            hoist.position.set(X(c.x), 0, c.z);
            const top = G.ARM_Y - 0.28;
            const low = c.y + 0.66;
            rope.scale.y = Math.max(0.01, top - low);
            rope.position.set(X(c.x), (top + low) / 2, c.z);
            arm.rotation.y = -Math.atan2(c.z - G.PIVOT[1], sx * (c.x - G.PIVOT[0]));
            // 交換中は、軸を新しいロールの向きへゆっくり合わせる
            const turn = typeof q.swap === 'number' && isFinite(q.swap) ? Z.clamp01((q.swap - 0.22) / 0.55) : 0;
            const spin = sx * (r + (full - r) * turn - G.MIN_R) / TURN_TH * Math.PI * 2;
            shaft.rotation.z = main.mesh.rotation.z = spin;
            guide.rotation.z = -spin * 3;
            const k = Z.clamp01(q.web);
            const rc = typeof coilR === 'number' && isFinite(coilR) ? coilR : 0;
            shown = k > 0.02 && rc > 0.2 && c.oldOnReel ? k : 0;
            web.mesh.visible = shown > 0;
            if (!shown) return;
            // 紙の先端は、紙ロールの側からコイルへ向かって伸びる
            let pts = paperPath(rc, r).reverse();
            pts = Z.trimStripPath(pts, shown).reverse().map(function (v) { return [X(v[0]), v[1]]; });
            web.setPoints(sx < 0 ? pts.reverse() : pts);
        }
        setPose({ remain: 1, web: 0, swap: null }, 0);
        return { setPose: setPose, getPaperRadius: function () { return main.getRadius(); }, isWebVisible: function () { return web.mesh.visible; }, getWebPoints: web.getPoints };
    }

    /**
     * 合紙を挟んだコイルの端面。板の層の間に紙がのぞくため、茶色がかって見える
     * 戻り値の関数へ、コイルのメッシュと、紙を挟んでいるかを渡す
     */
    function createPaperTint(mats) {
        const paper = mats.coilEndMat.clone();
        paper.color.set('#c9a878');
        paper.metalness = 0.30;
        paper.roughness = 0.70;
        return function (mesh, on) {
            if (!mesh || !Array.isArray(mesh.material)) return;
            const m = on ? paper : mats.coilEndMat;
            if (mesh.material[1] !== m) mesh.material = [mesh.material[0], m, mesh.material[2]];
        };
    }

    function buildZrmInterleave(scene, mats) {
        const paper = new THREE.MeshStandardMaterial({ color: '#cdb78a', roughness: 0.86, metalness: 0 });
        const web = paper.clone();
        web.side = THREE.DoubleSide;
        const end = mats.coilEndMat.clone();
        end.color.set('#e2cfa6');
        end.metalness = 0;
        end.roughness = 0.9;
        const pm = { paper: paper, end: end, core: new THREE.MeshStandardMaterial({ color: '#7d6442', roughness: 0.9, metalness: 0 }), web: web };
        const sides = { ltr: buildSide(scene, mats, pm, -1), rtr: buildSide(scene, mats, pm, 1) };
        return {
            sides: sides,
            tintCoil: createPaperTint(mats),
            /** pose: zrmInterleavePose の戻り値、radii: { ltr, rtr } 板コイルの半径 */
            setPose: function (pose, radii) {
                ['ltr', 'rtr'].forEach(function (k) { sides[k].setPose(pose && pose[k], radii && radii[k]); });
            }
        };
    }

    Z.ZRM_INTERLEAVE = G;
    Z.zrmPaperRadius = paperRadius;
    Z.zrmPaperCranePose = cranePose;
    Z.buildZrmInterleave = buildZrmInterleave;
})(window);
