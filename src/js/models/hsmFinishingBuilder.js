/**
 * V11 熱延 仕上圧延ビルダー
 * クロップシャー、仕上デスケーラー、4段式仕上圧延機 F1〜F7、ルーパー、スタンド間の案内・冷却、ワークロール組替装置
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const BARREL = 1.45;

    function buildHsmFinishing(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.HSM_LAYOUT;
        const T = L.TABLE_Y;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const S = L.STAND_X;

        // ============================================================
        // 1. クロップシャー（ドラム式）と切りくず処理
        // ============================================================
        const cx = L.CROP_X;
        const cs = new THREE.Group();
        [-1, 1].forEach(function (s) {
            cs.add(Z.makeFramePlate([[-0.95, -0.9], [0.95, -0.9], [0.95, 2.35], [0.70, 2.60], [-0.70, 2.60], [-0.95, 2.35]], [[[-0.34, 0.10], [0.34, 0.10], [0.34, 1.90], [-0.34, 1.90]]], 0.42, mats.housingSolid, cx, 0, s * 1.42));
            [T - 0.47, T + 0.55].forEach(function (y) { const f = Z.makeBoltedFlange(0.27, 0.10, 10, mats.galvSteel, mats.darkSteel); f.position.set(cx, y, s * 1.68); cs.add(f); });
        });
        cs.add(box(1.5, 0.30, 2.5, mats.housingSolid, cx, 2.42, 0), box(1.0, 0.36, 0.02, Z.makeSignMaterial(['クロップシャー'], '#16425b', '#ffffff', 1.0, 0.36), cx, 2.24, 1.64));
        const gb = Z.buildGearcase(mats, { w: 1.5, h: 1.95, d: 1.0, shaftY: T, bearingR: 0.26 });
        gb.position.set(cx, 0, -3.0);
        const mt = Z.makeCoolingMotor(0.44, 1.2, mats.motorBody, mats.darkSteel);
        mt.position.set(cx, T, -4.6);
        cs.add(gb, mt, box(0.9, 0.5, 1.1, mats.darkSteel, cx, 0.25, -4.6), zroll(0.13, 0.9, mats.galvSteel, cx, T - 0.47, -2.0, 20), zroll(0.13, 0.9, mats.galvSteel, cx, T + 0.55, -2.0, 20));
        Z.finishDetail(root, cs, 'hsm_crop_shear');
        const drums = [[T - 0.47, 1], [T + 0.55, -1]].map(function (d) {
            const g = new THREE.Group();
            g.add(zroll(0.34, 2.1, mats.castIron, 0, 0, 0, 40), zroll(0.17, 3.0, mats.galvSteel, 0, 0, 0, 26));
            [1, -1].forEach(function (k) { g.add(box(0.12, 0.16, 1.7, k > 0 ? mats.workRoll : mats.darkSteel, 0, k * d[1] * 0.38, 0)); });
            Z.compactGroup(g);
            g.position.set(cx, d[0], 0);
            Z.tagEquipment(g, 'hsm_crop_shear');
            root.add(g);
            return { g: g, dir: d[1] };
        });
        /** 0〜1 で1回転。0.5 で刃がかみ合う */
        function setCropShear(k) { drums.forEach(function (d) { d.g.rotation.z = d.dir * (k - 0.5) * Math.PI * 2; }); }
        const sc = new THREE.Group();
        const chute = Z.makePlate([[0, 0], [0.12, 0], [1.35, -1.05], [1.23, -1.05]], 1.7, mats.darkSteel, cx - 0.35, -0.10, 0);
        chute.rotation.y = 0;
        sc.add(chute, box(0.9, 0.62, 1.6, mats.safetyYellow, cx + 0.72, -1.36, 0));
        [-0.38, 0.38].forEach(function (dx) { sc.add(box(0.07, 0.62, 1.6, mats.safetyYellow, cx + 0.72 + dx, -1.0, 0)); });
        Z.finishDetail(root, sc, 'hsm_crop_scrap');
        const crop = Z.createHotBar(1020, 1.55, true);
        Z.tagEquipment(crop.mesh, 'hsm_crop_scrap');
        root.add(crop.mesh);

        // ============================================================
        // 2. 仕上デスケーラー・入側テーブル
        // ============================================================
        const tables = [
            Z.addRollerTable(root, mats, { x0: cx + 1.15, x1: S[0] - 3.4, y: T, pitch: 0.62, id: 'hsm_finish_entry' }),
            Z.addRollerTable(root, mats, { x0: S[0] - 2.8, x1: S[0] - 1.5, y: T, pitch: 0.62, id: 'hsm_finish_entry', legs: false, motors: false })
        ];
        const fsb = Z.buildHsmDescaler(root, mats, L, { x: L.FSB_X, w: 1.9, rows: [-0.34, 0.34], id: 'hsm_descaler2' });
        const guide = Z.createSideGuide(mats, { len: 1.7, pass: T, width: L.SLAB_W, id: 'hsm_finish_entry' });
        guide.group.position.x = S[0] - 2.4;
        root.add(guide.group);
        guide.setOpen(0.02);

        // ============================================================
        // 3. 仕上圧延機 F1〜F7
        // ============================================================
        const stands = S.map(function (x, i) {
            const st = Z.createHotStand(mats, {
                wr: L.WR_R[i], bur: L.BUR_R, barrel: BARREL, pass: T, gapMax: 0.10, screw: false, name: 'F' + (i + 1), drive: { motorR: 0.86 },
                ids: { housing: 'hsm_f' + (i + 1), wr: 'hsm_finish_wr', bur: 'hsm_finish_bur', agc: 'hsm_finish_agc', drive: 'hsm_finish_drive' }
            });
            st.group.position.x = x;
            root.add(st.group);
            st.housing.traverse(function (m) { if (m.isMesh) ctx.housingMeshes.push(m); });
            return st;
        });
        // ワークロールのシフト・ベンディング装置（操作側・駆動側の窓枠）
        const sh = new THREE.Group();
        S.forEach(function (x, i) {
            const r = L.WR_R[i];
            [-1, 1].forEach(function (s) {
                [-1, 1].forEach(function (k) {
                    sh.add(box(0.22, r * 1.5, 0.66, mats.frameTeal, x + s * 0.64, T, k * (BARREL / 2 + 0.46)));
                    [-0.18, 0.18].forEach(function (dz) { [-1, 1].forEach(function (v) { sh.add(Z.makePost(0.06, 0.10, mats.galvSteel, x + s * 0.60, T + v * r * 0.80, k * (BARREL / 2 + 0.46) + dz, 14)); }); });
                });
                sh.add(zroll(0.09, 0.62, mats.safetyOrange, x + s * 0.86, T + 0.40, -(BARREL / 2 + 1.10), 18));
            });
        });
        Z.finishDetail(root, sh, 'hsm_finish_shift');

        // ============================================================
        // 4. スタンド間：ルーパー・案内板・冷却水
        // ============================================================
        const gd = new THREE.Group();
        const LP = 2.95;                         // スタンドからルーパーロールまで
        const loopers = [];
        let looperCylinders = [];                // ルーパーを持ち上げる油圧シリンダー（油圧系統側で取り付ける）
        for (let i = 0; i < 6; i++) {
            const x = S[i];
            gd.add(box(1.25, 0.06, 1.5, mats.darkSteel, x + 1.70, T - 0.045, 0), box(1.35, 0.06, 1.5, mats.darkSteel, x + 4.02, T - 0.045, 0));
            [-1, 1].forEach(function (s) {
                gd.add(box(1.25, 0.24, 0.08, mats.darkSteel, x + 4.02, T + 0.10, s * 0.72), box(0.16, T, 0.18, mats.plantSteel, x + 1.6, T / 2 - 0.04, s * 0.98), box(0.16, T, 0.18, mats.plantSteel, x + 4.0, T / 2 - 0.04, s * 0.98));
                gd.add(box(3.4, 0.12, 0.16, mats.plantSteel, x + 2.8, T - 0.14, s * 0.98));
            });
            gd.add(box(0.40, 0.05, 1.4, mats.brass, x + 0.84, T - 0.05, 0), box(0.40, 0.05, 1.4, mats.brass, x + 5.5 - 0.84, T - 0.05, 0));
            // ルーパー
            const base = new THREE.Group();
            [-1, 1].forEach(function (s) { base.add(box(0.44, 0.40, 0.20, mats.frameBlue, x + 2.25, 0.48, s * 0.98)); });
            base.add(zroll(0.07, 2.2, mats.galvSteel, x + 2.25, 0.55, 0, 18), zroll(0.17, 0.5, mats.safetyOrange, x + 2.25, 0.55, -1.38, 22), box(0.5, 0.3, 2.3, mats.darkSteel, x + 2.25, 0.15, 0));
            Z.finishDetail(root, base, 'hsm_looper');
            const arm = new THREE.Group();
            [-1, 1].forEach(function (s) { arm.add(Z.makeArmPlate([[0, 0], [0.70, 0.0]], 0.20, 0.15, 0.09, mats.safetyYellow, s * 0.80)); });
            arm.add(zroll(0.095, 1.55, mats.workRoll, 0.70, 0, 0, 26));
            Z.compactGroup(arm);
            arm.position.set(x + 2.25, 0.55, 0);
            Z.tagEquipment(arm, 'hsm_looper');
            root.add(arm);
            loopers.push(arm);
        }
        Z.finishDetail(root, gd, 'hsm_finish_guide');
        /** k 0〜1。戻り値はルーパーロールの [x, y]（中心） */
        function setLooper(i, k) {
            const a = 0.20 + 0.55 * Z.clamp01(k);
            loopers[i].rotation.z = a;
            if (looperCylinders[i]) looperCylinders[i](a);
            return [S[i] + 2.25 + 0.70 * Math.cos(a), 0.55 + 0.70 * Math.sin(a)];
        }

        const wc = new THREE.Group();
        const sprays = S.map(function (x, i) {
            const j = new THREE.Group();
            [-1, 1].forEach(function (s) {
                [T + 0.86, T - 0.72].forEach(function (y) { wc.add(zroll(0.045, 1.55, mats.waterPipe, x + s * 0.66, y, 0, 14)); });
                wc.add(Z.makePipeRun([[x + s * 0.66, T + 0.86, 0.75], [x + s * 0.66, T + 0.86, 1.70], [x + s * 1.38, T + 0.86, 1.70], [x + s * 1.38, 3.9, 1.70], [x + s * 1.38, 3.9, -1.6]], 0.035, mats.waterPipe));
                const m = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.35), mats.waterMist);
                m.rotation.x = Math.PI / 2;
                m.position.set(x + s * 0.50, T + 0.84, 0);
                j.add(m);
            });
            if (i < 6) wc.add(zroll(0.05, 1.6, mats.waterPipe, x + 1.35, T + 0.62, 0, 14));
            Z.compactGroup(j);
            Z.tagEquipment(j, 'hsm_roll_cooling');
            j.traverse(function (m) { if (m.isMesh) { m.castShadow = false; m.userData.noPick = true; } });
            root.add(j);
            return j;
        });
        wc.add(Z.makeCylinderBetween([S[0] - 1.6, 3.9, -1.72], [S[6] + 1.6, 3.9, -1.72], 0.13, mats.waterPipe));
        Z.finishDetail(root, wc, 'hsm_roll_cooling');
        const steam = S.map(function (x) {
            const p = Z.createPlume({ n: 5, rise: 2.4, spread: 0.6, size0: 0.3, size1: 1.4, life: 2.0, opacity: 0.24 });
            p.group.position.set(x + 1.1, T + 0.4, 0.1);
            root.add(p.group);
            return p;
        });

        // --- ヒューム排気 ---
        const fm = new THREE.Group();
        for (let i = 0; i < 6; i++) {
            const x = S[i] + 2.75;
            fm.add(Z.makePlate([[-0.9, 0], [0.9, 0], [0.35, 0.8], [-0.35, 0.8]], 1.6, mats.exhaustDuct || mats.galvSteel, x, 3.25, -0.5), Z.makePipeRun([[x, 4.05, -0.5], [x, 5.4, -0.5], [x, 5.4, -3.4]], 0.24, mats.exhaustDuct || mats.galvSteel));
        }
        fm.add(Z.makeCylinderBetween([S[0], 5.4, -3.4], [S[6] + 2.2, 5.4, -3.4], 0.42, mats.exhaustDuct || mats.galvSteel), Z.makePipeRun([[S[6] + 2.2, 5.4, -3.4], [S[6] + 2.2, 5.4, -13.4], [S[6] + 2.2, 2.2, -13.4]], 0.42, mats.exhaustDuct || mats.galvSteel));
        fm.add(box(2.6, 2.4, 2.2, mats.stackPaint, S[6] + 2.2, 1.3, -14.4), Z.makePost(0.5, 11.0, mats.stackPaint, S[6] + 2.2, 7.8, -15.8, 28), box(1.0, 0.8, 0.8, mats.motorBody, S[6] + 4.2, 0.6, -14.4));
        Z.finishDetail(root, fm, 'hsm_fume');

        // ============================================================
        // 5. ワークロール組替装置（横移動テーブル＋プッシュプル）
        // ============================================================
        const SLOT = 0.74;
        const TZ = 4.7;                          // テーブル上のロール中心
        const fix = new THREE.Group();
        const units = S.map(function (x, i) {
            fix.add(box(4.3, 0.05, 0.16, mats.galvSteel, x, 0.035, TZ - 1.25), box(4.3, 0.05, 0.16, mats.galvSteel, x, 0.035, TZ + 1.25));
            fix.add(box(0.60, 0.55, 1.9, mats.frameBlue, x + 0.95, 0.30, 8.4), box(0.90, 0.40, 2.4, mats.frameBlue, x, 0.24, 8.4), Z.makeControlBox(0.46, 1.25, 0.34, mats, x + 1.0, 1.15, 9.3));
            [-0.26, 0.26].forEach(function (dx) { fix.add(box(0.10, 0.55, 2.4, mats.darkSteel, x + dx, 0.62, 8.4)); });
            const m = Z.makeCoolingMotor(0.16, 0.42, mats.motorBody, mats.darkSteel);
            m.rotation.y = Math.PI / 2;
            m.position.set(x - 0.80, 0.62, 8.6);
            fix.add(m);
            // テーブル
            const table = new THREE.Group();
            const tf = new THREE.Group();
            [-1.25, 1.25].forEach(function (z) { tf.add(box(2.9, 0.08, 0.40, mats.frameTeal, 0, 0.10, z)); });
            [-SLOT, SLOT].forEach(function (s) { [-0.36, 0.36].forEach(function (d) { tf.add(box(0.10, 0.08, 3.4, mats.galvSteel, s + d, 0.18, 0)); }); });
            Z.compactGroup(tf);
            table.add(tf);
            table.position.set(x, 0, TZ);
            const make = function (fresh) { const s = Z.makeWorkRollSet(mats, L.WR_R[i], BARREL, T, fresh); return s; };
            const oldSet = make(false);
            const newSet = make(true);
            const beam = new THREE.Group();
            beam.add(box(0.30, 0.20, 5.0, mats.galvSteel, 0, 0.62, 2.55), box(0.70, 0.95, 0.14, mats.safetyYellow, 0, T - 0.10, 0.0));
            [-0.2, 0.2].forEach(function (dx) { [T - 0.38, T + 0.24].forEach(function (y) { beam.add(box(0.07, 0.12, 0.24, mats.darkSteel, dx, y, -0.12)); }); });
            Z.compactGroup(beam);
            beam.position.x = x;
            [table, oldSet, newSet, beam].forEach(function (g) { Z.tagEquipment(g, 'hsm_roll_changer'); root.add(g); });
            return { x: x, table: table, oldSet: oldSet, newSet: newSet, beam: beam };
        });
        Z.finishDetail(root, fix, 'hsm_roll_changer');
        let mirrored = false;
        /** q: { ext 0〜1, shift 0〜1, oldOn/newOn: 'none'|'head'|'table' } */
        function setRollChanger(q) {
            const s = mirrored ? { ext: q.ext, shift: 1 - Z.clamp01(q.shift), oldOn: q.newOn, newOn: q.oldOn } : q;
            const z = TZ * (1 - Z.clamp01(s.ext));
            units.forEach(function (u) {
                const tx = SLOT * (1 - 2 * Z.clamp01(s.shift));
                u.table.position.x = u.x + tx;
                u.beam.position.z = z + BARREL / 2 + 0.98;
                u.oldSet.visible = s.oldOn !== 'none';
                u.newSet.visible = s.newOn !== 'none';
                u.oldSet.position.set(s.oldOn === 'head' ? u.x : u.x + tx - SLOT, 0, s.oldOn === 'head' ? z : TZ);
                u.newSet.position.set(s.newOn === 'head' ? u.x : u.x + tx + SLOT, 0, s.newOn === 'head' ? z : TZ);
            });
        }
        setRollChanger({ ext: 0, shift: 0, oldOn: 'none', newOn: 'table' });

        return {
            tables: tables, fsb: fsb, stands: stands, setCropShear: setCropShear, crop: crop, loopers: loopers, setLooper: setLooper, looperDx: LP,
            setLooperCylinders: function (list) { looperCylinders = Array.isArray(list) ? list : []; loopers.forEach(function (m, i) { setLooper(i, 0); }); },
            sprays: sprays, steam: steam, setRollChanger: setRollChanger, setMirrored: function (f) { mirrored = Boolean(f); }, rollChanger: units
        };
    }

    global.ZRM.buildHsmFinishing = buildHsmFinishing;
})(window);
