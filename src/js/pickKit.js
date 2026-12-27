/**
 * V17 画面の位置にある部品を速く見つける
 * まとめて1つにした部品は三角形が多いため、64枚ずつの小さな箱に分けて、光線が通る箱だけを調べる。
 * 箱は、その部品が初めて調べられた時に作り、形が変わった時だけ作り直す。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const CHUNK = 64;
    const cache = new WeakMap();      // BufferGeometry → { version, boxes, first, step }
    const inv = new THREE.Matrix4();
    const O = new THREE.Vector3();
    const D = new THREE.Vector3();
    const C = new THREE.Vector3();

    function plain(geometry) {
        const p = geometry && geometry.attributes && geometry.attributes.position;
        return p && p.array && !p.isInterleavedBufferAttribute && p.itemSize === 3 ? p : null;
    }

    function boxesOf(geometry, pos) {
        const index = geometry.index;
        const total = index ? index.count : pos.count;
        const start = Math.max(0, geometry.drawRange.start || 0);
        const end = Math.min(total, start + geometry.drawRange.count);
        const key = pos.version + '/' + (index ? index.version : '-') + '/' + start + '/' + end;
        let c = cache.get(geometry);
        if (c && c.key === key && c.array === pos.array) return c;
        const step = CHUNK * 3;
        const n = Math.max(0, Math.ceil((end - start) / step));
        const boxes = new Float32Array(n * 6);
        const a = pos.array;
        const ix = index ? index.array : null;
        for (let b = 0; b < n; b++) {
            let x0 = Infinity; let y0 = Infinity; let z0 = Infinity;
            let x1 = -Infinity; let y1 = -Infinity; let z1 = -Infinity;
            const e = Math.min(end, start + (b + 1) * step);
            for (let i = start + b * step; i < e; i++) {
                const j = (ix ? ix[i] : i) * 3;
                const x = a[j]; const y = a[j + 1]; const z = a[j + 2];
                if (x < x0) x0 = x; if (x > x1) x1 = x;
                if (y < y0) y0 = y; if (y > y1) y1 = y;
                if (z < z0) z0 = z; if (z > z1) z1 = z;
            }
            boxes.set([x0, y0, z0, x1, y1, z1], b * 6);
        }
        c = { key: key, array: pos.array, boxes: boxes, start: start, end: end, step: step, index: ix };
        cache.set(geometry, c);
        return c;
    }

    /** 光線と箱。当たる時は入口までの距離、外れる時は Infinity */
    function hitBox(b, i, ox, oy, oz, ix, iy, iz) {
        const pad = 1e-5;
        let t0 = (b[i] - pad - ox) * ix; let t1 = (b[i + 3] + pad - ox) * ix;
        let lo = Math.min(t0, t1); let hi = Math.max(t0, t1);
        t0 = (b[i + 1] - pad - oy) * iy; t1 = (b[i + 4] + pad - oy) * iy;
        lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
        t0 = (b[i + 2] - pad - oz) * iz; t1 = (b[i + 5] + pad - oz) * iz;
        lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
        return hi >= Math.max(lo, 0) ? Math.max(lo, 0) : Infinity;
    }
    const safeInv = function (v) { return 1 / (Math.abs(v) < 1e-12 ? (v < 0 ? -1e-12 : 1e-12) : v); };

    /** 1部品と光線（世界座標、向きは長さ1）の最も近い交点までの距離。無ければ Infinity */
    function castMesh(mesh, ray, limit) {
        const g = mesh.geometry;
        const pos = plain(g);
        if (!pos) return Infinity;
        const c = boxesOf(g, pos);
        inv.copy(mesh.matrixWorld).invert();
        O.copy(ray.origin).applyMatrix4(inv);
        const e = inv.elements;
        const d = ray.direction;
        // 向きを正規化しないため、交点までの値がそのまま世界座標での距離になる
        D.set(e[0] * d.x + e[4] * d.y + e[8] * d.z, e[1] * d.x + e[5] * d.y + e[9] * d.z, e[2] * d.x + e[6] * d.y + e[10] * d.z);
        const ix = safeInv(D.x); const iy = safeInv(D.y); const iz = safeInv(D.z);
        const mat = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const both = mat.some(function (m) { return m && m.side === THREE.DoubleSide; });
        const back = !both && mat[0] && mat[0].side === THREE.BackSide;
        const a = pos.array;
        const ox = O.x; const oy = O.y; const oz = O.z;
        const dx = D.x; const dy = D.y; const dz = D.z;
        let best = limit;
        const n = c.boxes.length / 6;
        for (let b = 0; b < n; b++) {
            if (hitBox(c.boxes, b * 6, ox, oy, oz, ix, iy, iz) >= best) continue;
            const end = Math.min(c.end, c.start + (b + 1) * c.step);
            for (let i = c.start + b * c.step; i + 2 < end; i += 3) {
                const p = (c.index ? c.index[i] : i) * 3;
                const q = (c.index ? c.index[i + 1] : i + 1) * 3;
                const r = (c.index ? c.index[i + 2] : i + 2) * 3;
                const e1x = a[q] - a[p]; const e1y = a[q + 1] - a[p + 1]; const e1z = a[q + 2] - a[p + 2];
                const e2x = a[r] - a[p]; const e2y = a[r + 1] - a[p + 1]; const e2z = a[r + 2] - a[p + 2];
                const hx = dy * e2z - dz * e2y; const hy = dz * e2x - dx * e2z; const hz = dx * e2y - dy * e2x;
                const det = e1x * hx + e1y * hy + e1z * hz;      // 正なら表から当たっている
                if (det === 0 || (!both && (back ? det > 0 : det < 0))) continue;
                const f = 1 / det;
                const sx = ox - a[p]; const sy = oy - a[p + 1]; const sz = oz - a[p + 2];
                const u = f * (sx * hx + sy * hy + sz * hz);
                if (u < 0 || u > 1) continue;
                const qx = sy * e1z - sz * e1y; const qy = sz * e1x - sx * e1z; const qz = sx * e1y - sy * e1x;
                const v = f * (dx * qx + dy * qy + dz * qz);
                if (v < 0 || u + v > 1) continue;
                const t = f * (e2x * qx + e2y * qy + e2z * qz);
                if (t > 1e-6 && t < best) best = t;
            }
        }
        return best < limit ? best : Infinity;
    }

    /**
     * 光線に最初に当たる部品を返す { object, distance } / 無ければ null
     * accept(mesh) が false の部品は、無いものとして奥を調べる
     */
    function pickNearest(raycaster, meshes, accept) {
        const ray = raycaster.ray;
        const shown = new Map();
        const visible = function (o) {
            if (!o) return true;
            let v = shown.get(o);
            if (v === undefined) { v = o.visible !== false && visible(o.parent); shown.set(o, v); }
            return v;
        };
        const list = [];
        const special = [];
        for (let i = 0; i < meshes.length; i++) {
            const m = meshes[i];
            if (!m.layers.test(raycaster.layers) || !accept(m) || !visible(m)) continue;
            if (m.isInstancedMesh || m.isSkinnedMesh || !plain(m.geometry)) { special.push(m); continue; }
            let near = 0;
            // 形の変わる部品（帯鋼など）は外接球が古いことがあるので、必ず箱まで調べる
            if (m.frustumCulled !== false && !m.userData.noCull) {
                const g = m.geometry;
                if (!g.boundingSphere) g.computeBoundingSphere();
                C.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld);
                const r = g.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis() * 1.001;
                const t = C.sub(ray.origin).dot(ray.direction);
                const off = C.lengthSq() - t * t;
                if (off > r * r) continue;
                const half = Math.sqrt(r * r - Math.max(0, off));
                if (t + half < 0) continue;
                near = Math.max(0, t - half);
            }
            list.push({ m: m, near: near });
        }
        list.sort(function (a, b) { return a.near - b.near; });
        let best = isFinite(raycaster.far) ? raycaster.far : 1e9;
        let hit = null;
        for (let i = 0; i < list.length && list[i].near < best; i++) {
            const t = castMesh(list[i].m, ray, best);
            if (t < best) { best = t; hit = list[i].m; }
        }
        special.forEach(function (m) {
            const h = raycaster.intersectObject(m, false)[0];
            if (h && h.distance < best) { best = h.distance; hit = m; }
        });
        return hit ? { object: hit, distance: best } : null;
    }

    global.ZRM.pickNearest = pickNearest;
})(window);
