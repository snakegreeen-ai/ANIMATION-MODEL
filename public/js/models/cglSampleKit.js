/**
 * V24 CGL 出側：サンプル検査台（サンプルカットした板を、検査員が手元で調べる）
 * ・シャーの出口で吸着して持ち上げ、下を次の板が通っている間に、操作側の検査台まで運ぶ（走間カットなので、板は止まらない）
 * ・捨てる切れ端は、シャーの出口の案内板を下げて、下の回収箱へ滑り落とす
 * ・検査員は、照明と手持ちライトで表面を見る。調べ終わった板は、となりの保管台へ重ねる
 * 切る時刻は cglExitCut.js、板を動かす割合は cglSequence.js が渡す
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    /** o: { cutX: 刃の位置, passY, deckY, id, shearId: 案内板と切れ端を入れる機器, sheetMat } */
    function createSampleTable(root, mats, o) {
        const box = Z.makeBox;
        const xroll = Z.makeXRoll;
        const CUT = Z.cglExitCut;
        const LEN = CUT.LEN;
        const clamp01 = Z.clamp01;
        const Y = o.passY;
        const X = o.cutX + 0.77;            // 検査台の中心（シャーの側板とピンチロールの間を通す）
        const TZ = 1.78;                    // 検査台で止まる所
        const KX = X - 1.18;                // 保管台の中心
        const top = Y - 0.018;
        const cutMat = o.sheetMat.clone();              // 切った直後は、元の板と同じ色（板を色分けしている時）にして、どこから取ったかを分かるようにする
        const plain = cutMat.color.clone();
        const tint = new THREE.Color();
        let colored = true;
        const g = new THREE.Group();
        const f = new THREE.Group();
        // 検査台と保管台
        [[X, 0.76], [KX, 0.86]].forEach(function (t, i) {
            const y = top - (i ? 0.07 : 0);
            f.add(box(t[1], 0.035, 1.34, i ? mats.galvSteel : mats.lineWhite, t[0], y - 0.018, TZ), box(t[1] - 0.06, 0.07, 1.26, mats.frameTeal, t[0], y - 0.070, TZ));
            [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { f.add(box(0.06, y - 0.10 - o.deckY, 0.06, mats.frameTeal, t[0] + a * (t[1] / 2 - 0.05), (y - 0.10 + o.deckY) / 2, TZ + b * 0.60)); }); });
        });
        // 調べ終わった板の重なり
        for (let i = 0; i < 4; i++) { const q = box(LEN.sample, 0.006, 1.20, o.sheetMat, KX + [0.01, -0.015, 0.012, 0][i], top - 0.064 + i * 0.011, TZ + [0.012, -0.01, 0.006, 0][i]); f.add(q); }
        // 検査灯（台の上から照らす）と名札
        [-0.56, 0.56].forEach(function (dz) { f.add(box(0.05, 1.42, 0.05, mats.frameTeal, X - 0.44, top + 0.62, TZ + dz)); });
        f.add(box(0.05, 0.05, 1.17, mats.frameTeal, X - 0.44, top + 1.33, TZ), box(0.34, 0.06, 1.10, mats.frameTeal, X - 0.26, top + 1.31, TZ), box(0.26, 0.012, 1.02, mats.windowGlow || mats.lineWhite, X - 0.26, top + 1.274, TZ));
        f.add(box(0.02, 0.20, 0.86, Z.makeSignMaterial(['サンプル検査台'], '#1f3a5a', '#ffffff', 0.86, 0.20), X - 0.07, top + 1.44, TZ));
        // 検査員2人：1人が手持ちライトを当てて見て、もう1人が記録する
        const eyes = Z.facilityKit.makeWorker(mats, 'inspect');
        eyes.position.set(X + 0.66, o.deckY, TZ - 0.32);
        eyes.rotation.y = -Math.PI / 2;
        const note = Z.facilityKit.makeWorker(mats, 'panel');
        note.position.set(X + 0.70, o.deckY, TZ + 0.42);
        note.rotation.y = -Math.PI / 2 - 0.25;
        f.add(eyes, note);
        Z.compactGroup(f);
        g.add(f);
        // 手持ちライトの当たる所（検査中だけ動く）
        const spot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), mats.lampGlow);
        spot.rotation.x = -Math.PI / 2;
        spot.userData.noShadow = spot.userData.noPick = true;
        // 切り出した板と、捨てる切れ端（端に溶接の線が残る）
        const sheet = box(LEN.sample, 0.006, 1.20, cutMat, 0, 0, 0);
        g.add(sheet, spot);
        // 吸着搬送機：操作側へ渡した梁の下を、吸着パッドの付いた腕が走る
        const RY = Y + 0.66;
        const rail = new THREE.Group();
        [-0.17, 0.17].forEach(function (dx) { rail.add(box(0.06, 0.10, 3.95, mats.safetyYellow, X + dx, RY, 0.72)); });
        [-1.24, 2.66].forEach(function (z) {
            rail.add(box(0.50, 0.08, 0.08, mats.safetyYellow, X, RY + 0.09, z));
            [-0.17, 0.17].forEach(function (dx) { rail.add(box(0.07, RY + 0.05 - o.deckY, 0.07, mats.frameTeal, X + dx, (RY + 0.05 + o.deckY) / 2, z), box(0.18, 0.02, 0.18, mats.darkSteel, X + dx, o.deckY + 0.01, z)); });
        });
        Z.compactGroup(rail);
        const arm = new THREE.Group();          // 原点は、吸着面の中心
        arm.add(box(0.62, 0.05, 0.10, mats.frameBlue, 0, 0.16, 0), box(0.10, 0.05, 0.86, mats.frameBlue, 0, 0.12, 0), Z.makePost(0.030, 0.36, mats.galvSteel, 0, 0.34, 0, 14));
        [-0.20, 0.20].forEach(function (x) { [-0.36, 0.36].forEach(function (z) { arm.add(Z.makePost(0.045, 0.035, mats.hoseRubber, x * 0.6, 0.022, z, 16), Z.makePost(0.014, 0.10, mats.galvSteel, x * 0.6, 0.075, z, 10), box(Math.abs(x) + 0.04, 0.03, 0.05, mats.frameBlue, x * 0.3, 0.12, z)); }); });
        Z.compactGroup(arm);
        const cart = box(0.52, 0.12, 0.30, mats.safetyOrange, 0, RY - 0.10, 0);
        g.add(rail, arm, cart);
        Z.tagEquipment(g, o.id);
        root.add(g);

        // 案内板と、捨てる切れ端。切れ端は案内板に沿って曲がりながら進み、切り離された後は回収箱まで滑り落ちる
        const cg = new THREE.Group();
        const BOX_Y = 0.30;                     // 回収箱の底に積もる高さ
        const SLIDE = [[0, 0], [0.09, -0.012], [0.19, -0.06], [0.27, -0.15], [0.33, -0.28], [0.37, -0.45], [0.42, -1.30], [0.47, BOX_Y + 0.42 - Y], [0.52, BOX_Y + 0.18 - Y], [0.62, BOX_Y + 0.05 - Y], [0.74, BOX_Y - Y], [1.00, BOX_Y - Y]].map(function (p) { return [o.cutX + p[0], Y + p[1]]; });
        const path = SLIDE.reduce(function (a, p, i) {          // 曲がりをなめらかにする
            if (!i) return [p];
            const q = SLIDE[i - 1];
            for (let k = 1; k <= 4; k++) a.push([q[0] + (p[0] - q[0]) * k / 4, q[1] + (p[1] - q[1]) * k / 4]);
            return a;
        }, []);
        const total = Z.stripPathLength(path);
        const pieces = Array.from({ length: LEN.pieces }, function () {
            const s = Z.createStrip({ stripSteel: cutMat }, 60, 0.010);
            cg.add(s.mesh);
            return s;
        });
        const seam = box(0.022, 0.016, 1.20, mats.ledRed, 0, 0, 0);          // 溶接の線（1枚目の先頭）
        const flap = new THREE.Group();
        flap.position.set(o.cutX + 0.03, Y - 0.045, 0);
        flap.add(Z.makePlate([[0, 0], [0.36, 0], [0.36, -0.016], [0, -0.016]], 1.34, mats.galvSteel, 0, 0, 0), Z.makeZRoll(0.018, 1.44, mats.darkSteel, 0, -0.012, 0, 12));
        const fixed = Z.makePlate([[0.30, -0.42], [0.325, -0.42], [0.40, -1.62], [0.375, -1.62]], 1.34, mats.galvSteel, o.cutX, Y, 0);      // デッキの下へ続く、固定の案内板
        cg.add(seam, flap, fixed);
        Z.tagEquipment(cg, o.shearId || o.id);
        root.add(cg);

        const num = function (v) { return typeof v === 'number' && isFinite(v) ? clamp01(v) : 0; };
        /**
         * s: null=台の上に無い / { pull:前へ出す, lift:持ち上げる, slide:検査台へ運ぶ, arm:搬送機が戻る, store:保管台へ移す, look:調べる動き 0〜1, w:板幅の倍率 }
         * x: cglExitCut.at() の姿（off:切れ端の進み, chute:案内板の下がり。null=切っていない）、c: 元の板の色分け [r,g,b]
         */
        function set(s, x, w, c) {
            const k0 = colored && Array.isArray(c) && c.length === 3 && c.every(isFinite) ? 0.62 * (1 - num(s && s.slide)) : 0;
            cutMat.color.copy(plain);
            if (k0) cutMat.color.lerp(tint.fromArray(c), k0);
            const width = typeof w === 'number' && isFinite(w) ? Math.max(0.3, Math.min(1.2, w)) : 1;
            sheet.visible = Boolean(s);
            spot.visible = Boolean(s && s.look > 0 && s.look < 1);
            if (s) {
                const k = num(s.store);
                const x0 = o.cutX + LEN.sample / 2;
                sheet.position.set(x0 + (X - x0) * num(s.pull) + (KX - X) * k, Y - 0.010 + CUT.LIFT * num(s.lift) + 0.10 * Math.sin(Math.PI * k) - 0.021 * k, TZ * num(s.slide));
                sheet.scale.z = s.w > 0 && isFinite(s.w) ? Math.min(1.2, s.w) : width;
                const a = num(s.look) * Math.PI * 2;
                spot.position.set(X + 0.16 * Math.sin(a * 3), Y - 0.002, TZ + 0.40 * Math.sin(a));
            }
            // 搬送機：板を持っている間は板の上、放した後は少し上がって、シャーの出口へ戻って待つ
            const home = o.cutX + LEN.sample / 2;
            const back = s && s.arm !== undefined ? num(s.arm) : 1;
            const at = s ? { x: home + (X - home) * num(s.pull), z: TZ * num(s.slide) } : { x: home, z: 0 };
            const up = 0.12 * Math.min(1, back * 5);
            arm.position.set(at.x + (home - at.x) * back, Y + CUT.LIFT * num(s && s.lift) + up + (s ? 0 : 0.08), at.z * (1 - back));
            cart.position.set((arm.position.x + X) / 2, RY - 0.10, arm.position.z);
            // 切れ端
            const list = x && Array.isArray(x.off) ? x.off : [];
            pieces.forEach(function (p, i) {
                const go = typeof list[i] === 'number' && isFinite(list[i]) ? Math.max(0, Math.min(total, list[i])) : 0;
                p.mesh.visible = go > 0.02;
                if (i === 0) seam.visible = p.mesh.visible;
                if (!p.mesh.visible) return;
                const tail = Math.max(0, go - LEN.off);
                p.setPoints(cutOut(tail, go));
                p.mesh.scale.z = width;
                if (i === 0) { const e = Z.pointAlongStrip(path, go - 0.012); seam.position.set(e[0], e[1], 0); seam.rotation.z = Math.atan2(e[3], e[2]); seam.scale.z = width; }
            });
            flap.rotation.z = -1.05 * num(x && x.chute);
        }
        /** 案内板に沿った道の、a〜b (m) の部分 */
        function cutOut(a, b) {
            const out = [];
            let s0 = 0;
            const put = function (d) { const p = Z.pointAlongStrip(path, d); out.push([p[0], p[1]]); };
            put(a);
            for (let i = 1; i < path.length; i++) {
                s0 += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
                if (s0 > a + 1e-3 && s0 < b - 1e-3) out.push(path[i]);
            }
            put(b);
            return out;
        }
        set(null, null);
        return { set: set, setColored: function (on) { colored = Boolean(on); }, sheet: sheet, pieces: pieces.map(function (p) { return p.mesh; }), arm: arm, flap: flap, chuteLength: total, at: Object.freeze({ x: X, z: TZ, storeX: KX }) };
    }

    Z.createSampleTable = createSampleTable;
})(window);
