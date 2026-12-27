/**
 * V21 使っていないラインの形状と画像を、描画装置（GPU）から手放す
 * パソコン側のデータは残るため、そのラインへ戻ると Three.js が自動で送り直す（作り直しは要らない）。
 * 5ラインを順に開くと、GPUに載る量が増え続け、内蔵GPUのPCで画面が止まる原因になるため。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function eachTexture(material, fn) {
        (Array.isArray(material) ? material : [material]).forEach(function (m) {
            if (!m) return;
            Object.keys(m).forEach(function (k) {
                const t = m[k];
                // 反射などGPUの中で作った画像は、送り直せないので触らない
                if (t && t.isTexture && !t.isRenderTargetTexture) fn(t);
            });
        });
    }

    /**
     * @param {THREE.Object3D[]} away 手放すライン
     * @param {THREE.Object3D[]} keep 残すライン（ここでも使っている形状と画像は手放さない）
     * @return {number} 手放した形状の数
     */
    function releaseGpu(away, keep) {
        const used = new Set();
        const done = new Set();
        let count = 0;
        keep.forEach(function (root) {
            root.traverse(function (o) {
                if (o.geometry) used.add(o.geometry);
                if (o.material) eachTexture(o.material, function (t) { used.add(t); });
            });
        });
        const drop = function (x) { if (used.has(x) || done.has(x)) return false; done.add(x); x.dispose(); return true; };
        away.forEach(function (root) {
            root.traverse(function (o) {
                if (o.geometry && drop(o.geometry)) count += 1;
                if (o.isInstancedMesh) o.dispose();
                if (o.material) eachTexture(o.material, drop);
            });
        });
        return count;
    }

    global.ZRM.releaseGpu = releaseGpu;
})(window);
