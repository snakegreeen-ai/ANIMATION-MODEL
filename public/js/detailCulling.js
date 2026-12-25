/**
 * V6 見えない部品の描画省略
 * ・画面上で数画素にしかならない小部品を描かない（画質「高画質」では省略しない）
 * ・閉じた防音カバーの内側にある部品を、カバーの外から見ている間は描かない
 * 表示・非表示(visible)には触れず、カメラが見るレイヤーから外すだけなので、動作や機器選択の状態には影響しない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const HIDDEN_LAYER = 1;
    const INTERVAL = 6;      // 判定の間隔（フレーム）

    /**
     * opts.getMinRadiusPx(): 省略する見かけの半径(画素)
     * opts.getEnclosure(): 閉じている囲い {x0,x1,z,top,skip:Set} または null
     */
    function createDetailCuller(scene, camera, opts) {
        const o = opts || {};
        const center = new THREE.Vector3();
        const eye = new THREE.Vector3();
        const aabb = new THREE.Box3();
        const lastEye = new THREE.Vector3(Infinity, 0, 0);
        let items = [];
        let frame = 0;
        let lastEnclosed = false;
        let hidden = 0;

        function show(it) {
            if (!it.off) return;
            it.mesh.layers.enable(0);
            it.mesh.layers.disable(HIDDEN_LAYER);
            it.off = false;
        }
        function hide(it) {
            if (it.off) return;
            it.mesh.layers.enable(HIDDEN_LAYER);
            it.mesh.layers.disable(0);
            it.off = true;
        }

        /** 対象部品を集め直す（ライン切替時に呼ぶ） */
        function collect() {
            items.forEach(show);
            items = [];
            scene.updateMatrixWorld(true);      // 一度も描いていないラインでも、最初の判定から正しい位置を使う
            const add = function (m) {
                // 形が変わる部品（帯鋼など）は常に描く
                if (!m.isMesh || m.isInstancedMesh || m.frustumCulled === false || !m.geometry || m.userData.noCull) return;
                if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
                if (!m.geometry.boundingSphere || !isFinite(m.geometry.boundingSphere.radius)) return;
                items.push({ mesh: m, off: false });
            };
            // 表示中のラインだけを対象にする（工程途中で現れる部品も含める）
            scene.children.forEach(function (c) { if (c.visible) c.traverse(add); });
            frame = 0;
        }

        /** 囲いの操作側または上方から見ているか（駆動側はスピンドル開口から中が見えるため対象外） */
        function outside(box) {
            return eye.y > 0.3 && (eye.z > box.z + 0.05 || eye.y > box.top + 0.05);
        }

        function update(heightPx) {
            eye.copy(camera.position);
            const box = o.getEnclosure ? o.getEnclosure() : null;
            const enclosed = Boolean(box) && outside(box);
            if (enclosed !== lastEnclosed) frame = 0;   // 扉が動き始めたら即時に切り替える
            lastEnclosed = enclosed;
            if (!(eye.distanceToSquared(lastEye) < 0.25)) frame = 0;   // 視点が大きく動いたら待たずに判定し直す
            if (frame++ % INTERVAL !== 0) return;
            lastEye.copy(eye);
            const minPx = Math.max(0, Number(o.getMinRadiusPx ? o.getMinRadiusPx() : 0) || 0);
            const h = isFinite(heightPx) && heightPx > 0 ? heightPx : 600;
            const f = h / 2 / Math.tan(camera.fov * Math.PI / 360);
            hidden = 0;
            for (let i = 0; i < items.length; i++) {
                const it = items[i];
                const m = it.mesh;
                const s = m.geometry.boundingSphere;
                if (!s) { show(it); continue; }
                center.copy(s.center).applyMatrix4(m.matrixWorld);
                const r = s.radius * m.matrixWorld.getMaxScaleOnAxis();
                // いったん消した部品は少し大きく見えるまで戻さない（ちらつき防止）
                const limit = it.off ? minPx * 1.25 : minPx;
                let off = r * f < limit * center.distanceTo(eye);
                if (!off && enclosed && !box.skip.has(m)) {
                    off = center.x > box.x0 && center.x < box.x1 && Math.abs(center.z) + r < box.z && center.y + r < box.top;
                    // 長い部品は、球ではなく直方体の範囲で判定し直す
                    if (!off && center.x > box.x0 && center.x < box.x1 && Math.abs(center.z) < box.z && center.y < box.top) {
                        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
                        aabb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
                        off = aabb.min.x > box.x0 && aabb.max.x < box.x1 && Math.max(-aabb.min.z, aabb.max.z) < box.z && aabb.max.y < box.top;
                    }
                }
                if (off) { hide(it); hidden += 1; } else show(it);
            }
        }

        return {
            collect: collect,
            update: update,
            getHiddenCount: function () { return hidden; },
            getItemCount: function () { return items.length; }
        };
    }

    global.ZRM.createDetailCuller = createDetailCuller;
})(window);
