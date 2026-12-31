/**
 * V30 ペイオフリールへコイルを差し込む時の PHOTO CELL（ZRM / PLTCM / CGL 共用）
 * ・高さ調整用（手前）：台車は、コイルの上端が光より低い高さで一時停止する。コイルを上げ、頂点が光をさえぎった時の受け台の高さから外径を求め、
 *   中心をリールの軸の高さに合わせる
 * ・幅測定・奥行き位置調整用：コイルが光をさえぎり始めてから光が戻るまでの台車の移動量が、コイルの幅になる。
 *   残りの走行距離も同じ点から数え、幅の中央をリール（ラインの中心線）に合わせる
 * 光はラインの流れの向き（X）に通す。検出はコイルの位置と大きさから計算する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const REACH = 0.36;             // コイルの外面から支柱までの空き（m）
    const BELOW = 0.10;             // 芯がリールの軸に合った時の最大コイルの上端から、高さ用の光までの深さ（m）
    const SCAN = -0.20;             // 測り始めの芯の高さ（リールの軸からの差 m。負は下）。上端が光より低い所から上げる
    const list = [];
    const signs = {};
    const signOf = function (label) { return signs[label] || (signs[label] = Z.makeSignMaterial(['PHOTO CELL', label], '#123a63', '#ffffff', 0.36, 0.17)); };

    /**
     * o: { x:リールのX, reelY:リール芯の高さ, r:最大コイル半径, zHeight, zWidth:光を通すZ, coil:台車の上のコイル, width:コイルの基準幅(m) }
     * coil は { group, getRadius } を持つ物
     */
    function createReelPhotoCells(root, mats, o) {
        const box = Z.makeBox;
        const half = o.r + REACH;
        const g = new THREE.Group();
        const f = new THREE.Group();
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xff3a2c, transparent: true, opacity: 0.85 });
        const geo = new THREE.CylinderGeometry(0.008, 0.008, 1, 8);
        geo.rotateZ(Math.PI / 2);
        geo.translate(0.5, 0, 0);           // 投光器の側を原点にして、長さだけを変える
        const cells = [
            { key: 'height', label: '高さ用', y: o.reelY + o.r - BELOW, z: o.zHeight },
            { key: 'width', label: '幅・奥行き用', y: o.reelY + Math.min(0.30, o.r * 0.4), z: o.zWidth }
        ];
        cells.forEach(function (c) {
            const sign = signOf(c.label);
            [-1, 1].forEach(function (s) {
                const px = o.x + s * half;
                const h = c.y + 0.16;
                f.add(box(0.07, h, 0.07, mats.frameBlue, px + s * 0.05, h / 2, c.z), box(0.24, 0.02, 0.24, mats.darkSteel, px + s * 0.05, 0.01, c.z));
                f.add(box(0.10, 0.11, 0.09, mats.safetyYellow, px, c.y, c.z), Z.makeXRoll(0.024, 0.016, mats.darkSteel, px - s * 0.056, c.y, c.z, 14));
                f.add(box(0.012, 0.17, 0.36, sign, px + s * 0.092, c.y - 0.24, c.z));
                f.add(box(0.05, 0.13, 0.10, mats.panelPaint, px + s * 0.05, 0.62, c.z + 0.08));
            });
            c.beam = new THREE.Mesh(geo, beamMat);
            c.beam.position.set(o.x - half + 0.06, c.y, c.z);
            c.beam.userData.noShadow = true;
            c.lamp = Z.makePost(0.040, 0.08, mats.ledGreen, o.x + half + 0.05, c.y + 0.21, c.z, 16);
            c.lamp.castShadow = false;
            c.on = null;
            g.add(c.beam, c.lamp);
        });
        Z.compactGroup(f);
        g.add(f);
        Z.tagEquipment(g, o.id);
        root.add(g);

        const full = 2 * half - 0.12;
        let first = null;
        let measured = null;
        let diameter = null;
        let lastZ = null;
        let lastY = 0;
        const api = {
            fixed: f,
            refresh: function () {
                const p = o.coil.group.position;
                const r = o.coil.group.visible ? Number(o.coil.getRadius()) || 0 : 0;
                const w = o.width * (o.coil.group.scale.z || 1);
                if (r > 0 && lastZ === null) diameter = null;       // 新しいコイルが来たら、測り直す
                cells.forEach(function (c) {
                    const dy = Math.abs(c.y - p.y);
                    const on = r > 0 && Math.abs(p.x - o.x) < 0.3 && Math.abs(p.z - c.z) <= w / 2 && dy < r;
                    c.beam.scale.x = on ? Math.max(0.02, full / 2 - Math.sqrt(r * r - dy * dy)) : full;
                    if (on === c.on) return;
                    if (c.key === 'width') {
                        // さえぎり始め → 光が戻るまでの移動量を測る。コイルが消えた時（装入の完了や工程の切替）は測り直す
                        if (on) first = p.z;
                        else if (r > 0 && first !== null) { measured = Math.abs(p.z - first); first = null; }
                        else first = null;
                    }
                    // 台車が止まったまま、上がってきた頂点が光をさえぎった時の芯の高さから、外径を求める
                    if (c.key === 'height') {
                        if (on && lastZ !== null && Math.abs(p.z - lastZ) < 0.01 && p.y > lastY) diameter = 2 * (c.y - Math.min(p.y, Math.max(lastY, c.y - r)));      // 1コマの間に光をさえぎった瞬間の高さで求める
                    }
                    c.on = on;
                    c.lamp.material = on ? mats.ledAmber : mats.ledGreen;
                });
                lastZ = r > 0 ? p.z : null;
                lastY = p.y;
            },
            getState: function () { return { height: cells[0].on, width: cells[1].on, measured: measured, diameter: diameter, y: cells[0].y, zHeight: o.zHeight, zWidth: o.zWidth, half: half }; }
        };
        api.refresh();
        list.push({ root: root, api: api, id: o.id, coil: o.coil });
        return api;
    }

    Z.createReelPhotoCells = createReelPhotoCells;
    Z.REEL_PHOTO_SCAN = SCAN;
    /** 指定した機器IDの組と、測る相手のコイル（1ラインに1〜2組） */
    Z.findReelPhotoCells = function (id) { return list.filter(function (q) { return q.id === id; }).map(function (q) { return { api: q.api, coil: q.coil }; }); };
    /** 表示中のラインの検出を更新する（毎コマ） */
    Z.updateReelPhotoCells = function () { list.forEach(function (q) { if (q.root.visible) q.api.refresh(); }); };
})(window);
