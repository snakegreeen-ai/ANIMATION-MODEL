/**
 * V24 CGL 出側：サンプル検査台（サンプルカットした板を、検査員が手元で調べる）
 * ・シャーの出口から操作側へ、引出しローラーで検査台まで運ぶ
 * ・検査員は、照明と手持ちライトで表面を見る。調べ終わった板は、となりの保管台へ重ねる
 * 切る時刻は cglExitCut.js、板を動かす割合は cglSequence.js が渡す
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};

    /** o: { cutX: 刃の位置, passY, deckY, id, sheetMat } */
    function createSampleTable(root, mats, o) {
        const box = Z.makeBox;
        const xroll = Z.makeXRoll;
        const LEN = Z.cglExitCut.LEN;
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
        // 引出しローラーと受けレール（シャーの出口 → 検査台）
        [-0.24, 0.24].forEach(function (dx) { f.add(box(0.05, 0.08, 1.80, mats.industrialGreenSteel, X + dx, top - 0.095, 0.30)); });
        for (let z = -0.50; z < 1.12; z += 0.18) f.add(xroll(0.022, 0.52, mats.galvSteel, X, top - 0.022, z, 12));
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
        const scrap = new THREE.Group();
        scrap.add(box(LEN.off, 0.008, 1.20, cutMat, 0, 0, 0), box(0.022, 0.014, 1.20, mats.ledRed, LEN.off / 2 - 0.02, 0, 0));
        g.add(sheet, scrap, spot);
        Z.tagEquipment(g, o.id);
        root.add(g);

        const num = function (v) { return typeof v === 'number' && isFinite(v) ? clamp01(v) : 0; };
        /**
         * s: null=台の上に無い / { pull:前へ出す, slide:検査台へ運ぶ, store:保管台へ移す, look:調べる動き 0〜1, w:板幅の倍率 }
         * off: 切れ端の落下 0〜1（null=無い）、c: 元の板の色分け [r,g,b]
         */
        function set(s, off, w, c) {
            const k0 = colored && Array.isArray(c) && c.length === 3 && c.every(isFinite) ? 0.62 * (1 - num(s && s.slide)) : 0;
            cutMat.color.copy(plain);
            if (k0) cutMat.color.lerp(tint.fromArray(c), k0);
            const width = typeof w === 'number' && isFinite(w) ? Math.max(0.3, Math.min(1.2, w)) : 1;
            sheet.visible = Boolean(s);
            spot.visible = Boolean(s && s.look > 0 && s.look < 1);
            if (s) {
                const k = num(s.store);
                const x0 = o.cutX + LEN.sample / 2;
                sheet.position.set(x0 + (X - x0) * num(s.pull) + (KX - X) * k, Y - 0.010 + 0.10 * Math.sin(Math.PI * k) - 0.021 * k, TZ * num(s.slide));
                sheet.scale.z = s.w > 0 && isFinite(s.w) ? Math.min(1.2, s.w) : width;
                const a = num(s.look) * Math.PI * 2;
                spot.position.set(X + 0.16 * Math.sin(a * 3), Y - 0.002, TZ + 0.40 * Math.sin(a));
            }
            scrap.visible = typeof off === 'number' && isFinite(off);
            if (scrap.visible) {
                const k = clamp01(off);
                scrap.position.set(o.cutX + LEN.off / 2 + 0.12 * k, Y - (Y - 0.46) * k * k, 0);
                scrap.rotation.z = -0.9 * Math.sin(Math.PI * Math.min(1, k * 1.05));
                scrap.scale.z = width;
            }
        }
        set(null, null);
        return { set: set, setColored: function (on) { colored = Boolean(on); }, sheet: sheet, scrap: scrap, at: Object.freeze({ x: X, z: TZ, storeX: KX }) };
    }

    Z.createSampleTable = createSampleTable;
})(window);
