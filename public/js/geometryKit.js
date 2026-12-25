/**
 * V5 ジオメトリキット
 * ・面取り付き箱／円柱（角のハイライトを出し、単純形状に見えないようにする）
 * ・静止部品のマテリアル別結合（描画回数の削減）
 * ・詳細設備ビルダー用の共通部品（軸・ホース・グレーチング・はしご等）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // 色を物理的に正しい線形空間で扱う（マテリアル生成より前に設定する必要がある）
    if (typeof THREE !== 'undefined' && THREE.ColorManagement) {
        THREE.ColorManagement.legacyMode = false;
    }

    const AXES = [0, 1, 2];
    let bevelIndexCache = null;

    /** 有限の正数のみ通し、それ以外は fallback を返す */
    function positive(val, fallback) {
        return (typeof val === 'number' && isFinite(val) && val > 0) ? val : fallback;
    }

    function faceVertexIndex(axis, sign, su, sv) {
        return (axis * 2 + (sign > 0 ? 0 : 1)) * 4 + (su > 0 ? 1 : 0) + (sv > 0 ? 2 : 0);
    }

    /** 指定した角（各軸の符号）に対応する、axis面側の頂点番号 */
    function cornerVertex(axis, signs) {
        const u = (axis + 1) % 3;
        const v = (axis + 2) % 3;
        return faceVertexIndex(axis, signs[axis], signs[u], signs[v]);
    }

    /** 面取り箱の三角形インデックス（寸法に依存しないため一度だけ計算する） */
    function buildBevelIndex(positions) {
        const idx = [];
        function p(i) { return new THREE.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]); }
        function tri(a, b, c) {
            const pa = p(a);
            const n = p(b).sub(pa).cross(p(c).sub(pa));
            const center = p(a).add(p(b)).add(p(c));
            if (n.dot(center) >= 0) idx.push(a, b, c);
            else idx.push(a, c, b);
        }
        // 6面
        AXES.forEach(function (axis) {
            [1, -1].forEach(function (s) {
                const a = faceVertexIndex(axis, s, -1, -1);
                const b = faceVertexIndex(axis, s, 1, -1);
                const c = faceVertexIndex(axis, s, 1, 1);
                const d = faceVertexIndex(axis, s, -1, 1);
                tri(a, b, c);
                tri(a, c, d);
            });
        });
        // 12辺（隣接2面の法線を補間して丸みを表現）
        AXES.forEach(function (e) {
            const a = (e + 1) % 3;
            const b = (e + 2) % 3;
            [1, -1].forEach(function (sa) {
                [1, -1].forEach(function (sb) {
                    const lo = []; const hi = [];
                    lo[e] = -1; lo[a] = sa; lo[b] = sb;
                    hi[e] = 1; hi[a] = sa; hi[b] = sb;
                    const v1 = cornerVertex(a, lo); const v2 = cornerVertex(a, hi);
                    const v3 = cornerVertex(b, hi); const v4 = cornerVertex(b, lo);
                    tri(v1, v2, v3);
                    tri(v1, v3, v4);
                });
            });
        });
        // 8角
        [1, -1].forEach(function (x) {
            [1, -1].forEach(function (y) {
                [1, -1].forEach(function (z) {
                    const s = [x, y, z];
                    tri(cornerVertex(0, s), cornerVertex(1, s), cornerVertex(2, s));
                });
            });
        });
        return idx;
    }

    /** BoxGeometry と同じ向きの面UV（0..1）を求める */
    function boxFaceUv(axis, sign, n) {
        // n: 面内の正規化座標 (-1..1) を [x, y, z] で受け取る
        if (axis === 0) return [0.5 - 0.5 * sign * n[2], 0.5 + 0.5 * n[1]];
        if (axis === 1) return [0.5 + 0.5 * n[0], 0.5 - 0.5 * sign * n[2]];
        return [0.5 + 0.5 * sign * n[0], 0.5 + 0.5 * n[1]];
    }

    /**
     * 面取り箱ジオメトリ。uvMeters を渡すと 1タイル=uvMeters[m] の実寸UVになる。
     */
    function createBevelBox(w, h, d, uvMeters) {
        const size = [positive(w, 0.001), positive(h, 0.001), positive(d, 0.001)];
        const minDim = Math.min(size[0], size[1], size[2]);
        const bevel = Math.min(0.02, minDim * 0.14);
        const pos = new Float32Array(72);
        const nor = new Float32Array(72);
        const box = new Float32Array(72);
        const uv = new Float32Array(48);
        const tile = positive(uvMeters, 0);

        AXES.forEach(function (axis) {
            const u = (axis + 1) % 3;
            const v = (axis + 2) % 3;
            [1, -1].forEach(function (s) {
                [-1, 1].forEach(function (su) {
                    [-1, 1].forEach(function (sv) {
                        const i = faceVertexIndex(axis, s, su, sv);
                        const n = [0, 0, 0];
                        n[axis] = s;
                        n[u] = su;
                        n[v] = sv;
                        pos[i * 3 + axis] = s * size[axis] * 0.5;
                        pos[i * 3 + u] = su * (size[u] * 0.5 - bevel);
                        pos[i * 3 + v] = sv * (size[v] * 0.5 - bevel);
                        nor[i * 3 + axis] = s;
                        // 塗装剥がれ判定用に、結合後も失われない「箱ローカル法線」を保持
                        if (bevel >= 0.005) box[i * 3 + axis] = s;
                        const t = boxFaceUv(axis, s, n);
                        const du = axis === 0 ? size[2] : size[0];
                        const dv = axis === 1 ? size[2] : size[1];
                        uv[i * 2] = tile ? t[0] * du / tile : t[0];
                        uv[i * 2 + 1] = tile ? t[1] * dv / tile : t[1];
                    });
                });
            });
        });

        if (!bevelIndexCache) bevelIndexCache = buildBevelIndex(pos);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('aBox', new THREE.BufferAttribute(box, 3));
        geo.setIndex(bevelIndexCache);
        geo.parameters = { width: size[0], height: size[1], depth: size[2] };
        return geo;
    }

    /** 端部を面取りした円柱（Y軸向き） */
    function createBevelCylinder(radius, length, segs, uvMeters) {
        const r = positive(radius, 0.001);
        const h = positive(length, 0.001);
        const n = Math.max(6, Math.floor(positive(segs, 24)));
        const c = Math.min(0.014, r * 0.14, h * 0.14);
        const tile = positive(uvMeters, 0);
        const pos = [];
        const nor = [];
        const uv = [];
        const idx = [];
        // [半径, 高さ, 法線の向き(0=放射, ±1=上下)]
        const rings = [[r - c, h / 2, 1], [r, h / 2 - c, 0], [r, -h / 2 + c, 0], [r - c, -h / 2, -1]];
        rings.forEach(function (ring) {
            for (let i = 0; i <= n; i++) {
                const a = (i / n) * Math.PI * 2;
                const sx = Math.sin(a);
                const cz = Math.cos(a);
                pos.push(ring[0] * sx, ring[1], ring[0] * cz);
                if (ring[2] === 0) nor.push(sx, 0, cz);
                else nor.push(0, ring[2], 0);
                if (ring[2] === 0) {
                    uv.push(tile ? (i / n) * Math.PI * 2 * r / tile : i / n,
                        tile ? (ring[1] + h / 2) / tile : (ring[1] + h / 2) / h);
                } else {
                    uv.push(0.5 + 0.5 * sx, 0.5 + 0.5 * cz);
                }
            }
        });
        const row = n + 1;
        for (let k = 0; k < 3; k++) {
            for (let i = 0; i < n; i++) {
                const a = k * row + i;
                const b = a + row;
                idx.push(a, b, a + 1, b, b + 1, a + 1);
            }
        }
        const top = pos.length / 3;
        pos.push(0, h / 2, 0); nor.push(0, 1, 0); uv.push(0.5, 0.5);
        const bot = top + 1;
        pos.push(0, -h / 2, 0); nor.push(0, -1, 0); uv.push(0.5, 0.5);
        for (let i = 0; i < n; i++) {
            idx.push(top, i, i + 1);
            idx.push(bot, 3 * row + i + 1, 3 * row + i);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.parameters = { radiusTop: r, radiusBottom: r, height: h };
        return geo;
    }

    /** 複数の {geometry, matrix} を1つのジオメトリへ結合 */
    function mergeParts(parts) {
        let vCount = 0;
        let iCount = 0;
        parts.forEach(function (p) {
            const n = p.geometry.attributes.position.count;
            vCount += n;
            iCount += p.geometry.index ? p.geometry.index.count : n;
        });
        const pos = new Float32Array(vCount * 3);
        const nor = new Float32Array(vCount * 3);
        const box = new Float32Array(vCount * 3);
        const uv = new Float32Array(vCount * 2);
        const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
        const v = new THREE.Vector3();
        const nm = new THREE.Matrix3();
        let vo = 0;
        let io = 0;
        parts.forEach(function (p) {
            const a = p.geometry.attributes;
            const n = a.position.count;
            nm.getNormalMatrix(p.matrix);
            for (let i = 0; i < n; i++) {
                v.fromBufferAttribute(a.position, i).applyMatrix4(p.matrix).toArray(pos, (vo + i) * 3);
                if (a.normal) v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize().toArray(nor, (vo + i) * 3);
                if (a.aBox) v.fromBufferAttribute(a.aBox, i).toArray(box, (vo + i) * 3);
                if (a.uv) {
                    uv[(vo + i) * 2] = a.uv.getX(i);
                    uv[(vo + i) * 2 + 1] = a.uv.getY(i);
                }
            }
            const flip = p.matrix.determinant() < 0;
            const src = p.geometry.index;
            const cnt = src ? src.count : n;
            for (let i = 0; i < cnt; i += 3) {
                const i0 = src ? src.getX(i) : i;
                const i1 = src ? src.getX(i + 1) : i + 1;
                const i2 = src ? src.getX(i + 2) : i + 2;
                idx[io++] = vo + i0;
                idx[io++] = vo + (flip ? i2 : i1);
                idx[io++] = vo + (flip ? i1 : i2);
            }
            vo += n;
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('aBox', new THREE.BufferAttribute(box, 3));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        return geo;
    }

    /**
     * グループ内の静止メッシュをマテリアル別に1メッシュへ結合する。
     * 個別に動かす部品を含むグループには使用しないこと。
     */
    function compactGroup(group) {
        if (!group || !group.isObject3D) return group;
        group.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
        const buckets = new Map();
        const merged = [];
        group.traverse(function (o) {
            if (!o.isMesh || o === group || Array.isArray(o.material) || !o.visible) return;
            const flags = (o.userData.noShadow ? 'n' : '') + (o.userData.noPick ? 'p' : '') + (o.userData.noDim ? 'd' : '');
            const key = o.material.uuid + '|' + flags;
            if (!buckets.has(key)) buckets.set(key, { material: o.material, userData: o.userData, parts: [] });
            buckets.get(key).parts.push({
                geometry: o.geometry,
                matrix: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)
            });
            merged.push(o);
        });
        const sources = new Set();
        merged.forEach(function (o) {
            sources.add(o.geometry);
            // 子を持つメッシュは、結合対象外の子だけを親へ移す
            o.children.slice().forEach(function (c) {
                if (!c.isMesh) group.attach(c);
            });
            if (o.parent) o.parent.remove(o);
        });
        buckets.forEach(function (b) {
            const mesh = new THREE.Mesh(mergeParts(b.parts), b.material);
            ['noShadow', 'noPick', 'noDim'].forEach(function (k) {
                if (b.userData[k]) mesh.userData[k] = true;
            });
            mesh.castShadow = !b.userData.noShadow;
            mesh.receiveShadow = !b.userData.noShadow;
            group.add(mesh);
        });
        sources.forEach(function (g) { g.dispose(); });
        return group;
    }

    /** 曲線ホース／ケーブル（通過点を滑らかに接続） */
    function makeHose(points, radius, mat, tubular) {
        const curve = new THREE.CatmullRomCurve3(points.map(function (p) {
            return new THREE.Vector3(p[0], p[1], p[2]);
        }));
        return new THREE.Mesh(new THREE.TubeGeometry(curve, tubular || 18, positive(radius, 0.02), 8, false), mat);
    }

    /** Y軸向き円柱 */
    function makePost(radius, height, mat, x, y, z, segs) {
        const tile = mat && mat.userData ? mat.userData.uvWorld : 0;
        const m = new THREE.Mesh(createBevelCylinder(radius, height, segs || 20, tile), mat);
        m.position.set(x || 0, y || 0, z || 0);
        return m;
    }

    /** X軸向き円柱 */
    function makeXRoll(radius, length, mat, x, y, z, segs) {
        const m = makePost(radius, length, mat, x, y, z, segs);
        m.rotation.z = Math.PI / 2;
        return m;
    }

    /** 点検用はしご（背かご付き） */
    function makeLadder(height, mat, withCage) {
        const g = new THREE.Group();
        const box = global.ZRM.makeBox;
        [-0.22, 0.22].forEach(function (x) {
            g.add(box(0.05, height + 0.9, 0.03, mat, x, (height + 0.9) / 2, 0));
        });
        for (let y = 0.3; y <= height; y += 0.3) {
            g.add(makeXRoll(0.014, 0.44, mat, 0, y, 0, 8));
        }
        if (withCage) {
            for (let y = 2.2; y <= height + 0.8; y += 0.75) {
                const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.014, 6, 18, Math.PI), mat);
                ring.rotation.x = Math.PI / 2;
                ring.position.set(0, y, 0.02);
                g.add(ring);
            }
        }
        return g;
    }

    /** グレーチング床（枠＋縞鋼格子） */
    function makeGrating(w, d, mat, frameMat) {
        const g = new THREE.Group();
        const box = global.ZRM.makeBox;
        g.add(box(w, 0.09, 0.06, frameMat, 0, 0, d / 2 - 0.03));
        g.add(box(w, 0.09, 0.06, frameMat, 0, 0, -d / 2 + 0.03));
        g.add(box(0.06, 0.09, d, frameMat, w / 2 - 0.03, 0, 0));
        g.add(box(0.06, 0.09, d, frameMat, -w / 2 + 0.03, 0, 0));
        const nx = Math.min(240, Math.floor(w / 0.09));
        for (let i = 1; i < nx; i++) {
            g.add(box(0.012, 0.045, d - 0.08, mat, -w / 2 + (w / nx) * i, 0.01, 0));
        }
        const nz = Math.min(40, Math.floor(d / 0.3));
        for (let i = 1; i < nz; i++) {
            g.add(box(w - 0.08, 0.02, 0.014, mat, 0, 0.022, -d / 2 + (d / nz) * i));
        }
        return g;
    }

    /** 盤・制御箱（扉目地・取手・表示灯・脚付き） */
    function makeControlBox(w, h, d, mats, lampMat) {
        const g = new THREE.Group();
        const box = global.ZRM.makeBox;
        g.add(box(w, h, d, mats.panelPaint, 0, h / 2 + 0.08, 0));
        g.add(box(w * 0.94, 0.08, d * 0.9, mats.darkSteel, 0, 0.04, 0));
        g.add(box(w * 0.88, h * 0.88, 0.016, mats.panelPaint, 0, h / 2 + 0.08, d / 2 + 0.006));
        g.add(box(0.025, 0.14, 0.03, mats.darkSteel, w * 0.34, h * 0.5 + 0.08, d / 2 + 0.03));
        [-0.18, 0, 0.18].forEach(function (k, i) {
            const lamp = global.ZRM.makeZRoll(0.018, 0.03, [lampMat || mats.ledGreen, mats.ledAmber, mats.ledRed][i],
                w * k, h * 0.86 + 0.08, d / 2 + 0.03, 12);
            g.add(lamp);
        });
        return g;
    }

    /** 縦型タンク（鏡板・胴フランジ・マンホール・液面計） */
    function makeVerticalTank(radius, height, bodyMat, mats) {
        const g = new THREE.Group();
        g.add(makePost(radius, height, bodyMat, 0, height / 2 + 0.12, 0, 36));
        const dome = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.985, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
        dome.scale.y = 0.32;
        dome.position.y = height + 0.11;
        g.add(dome);
        g.add(makePost(radius * 1.04, 0.12, mats.concreteMat, 0, 0.06, 0, 36));
        [0.25, 0.62, 0.95].forEach(function (k) {
            g.add(makePost(radius * 1.018, 0.05, mats.darkSteel, 0, 0.12 + height * k, 0, 36));
        });
        const man = global.ZRM.makeBoltedFlange(Math.min(0.32, radius * 0.4), 0.12, 12, mats.galvSteel, mats.darkSteel);
        man.position.set(0, 0.75, radius + 0.03);
        g.add(man);
        g.add(makePost(0.025, height * 0.72, mats.glassPanel, radius * 0.72, height * 0.5, radius * 0.76, 8));
        g.add(makePost(0.11, 0.24, mats.galvSteel, radius * 0.4, height + radius * 0.3 + 0.12, 0, 16));
        return g;
    }

    /** 遠心ポンプ＋電動機（X軸向き・共通台盤付き） */
    function makePumpSet(scale, mats, bodyMat) {
        const s = positive(scale, 1);
        const g = new THREE.Group();
        const box = global.ZRM.makeBox;
        g.add(box(1.25 * s, 0.10 * s, 0.46 * s, mats.darkSteel, 0, 0.05 * s, 0));
        const mot = global.ZRM.makeCoolingMotor(0.16 * s, 0.48 * s, mats.motorBody, mats.darkSteel);
        mot.rotation.y = Math.PI / 2;
        mot.position.set(-0.30 * s, 0.30 * s, 0);
        g.add(mot);
        g.add(box(0.30 * s, 0.10 * s, 0.26 * s, mats.darkSteel, -0.30 * s, 0.13 * s, 0));
        g.add(box(0.20 * s, 0.16 * s, 0.20 * s, mats.safetyYellow, 0.07 * s, 0.30 * s, 0));
        g.add(makeXRoll(0.17 * s, 0.15 * s, bodyMat, 0.33 * s, 0.30 * s, 0, 24));
        g.add(makeXRoll(0.08 * s, 0.22 * s, bodyMat, 0.50 * s, 0.30 * s, 0, 16));
        g.add(makePost(0.065 * s, 0.30 * s, bodyMat, 0.33 * s, 0.55 * s, 0.08 * s, 16));
        g.add(makePost(0.11 * s, 0.035 * s, mats.galvSteel, 0.33 * s, 0.70 * s, 0.08 * s, 16));
        g.add(box(0.12 * s, 0.20 * s, 0.24 * s, mats.darkSteel, 0.33 * s, 0.18 * s, 0));
        return g;
    }

    /**
     * グループ直下のメッシュだけを結合する。動く部品・外部から参照される部品は keep で除外する。
     * 子グループ（可動部）には触れない。
     */
    function mergeDirect(group, keep) {
        if (!group || !group.isObject3D) return group;
        const skip = new Set(keep || []);
        const fixed = group.children.filter(function (o) { return o.isMesh && !skip.has(o); });
        if (fixed.length < 2) return group;
        const sub = new THREE.Group();
        group.add(sub);
        fixed.forEach(function (o) { sub.add(o); });
        compactGroup(sub);
        return group;
    }

    /** ボルト等の小物を影の描画対象から外す（見た目に影響しない大きさのみ） */
    function trimShadowCasters(root, minRadius) {
        if (!root || !root.isObject3D) return 0;
        const limit = positive(minRadius, 0.07);
        let count = 0;
        root.traverse(function (o) {
            if (!o.isMesh || !o.castShadow || !o.geometry) return;
            if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
            if (o.geometry.boundingSphere.radius < limit) {
                o.castShadow = false;
                count += 1;
            }
        });
        return count;
    }

    /** 詳細設備グループの仕上げ：結合→機器IDタグ付け→親へ追加 */
    function finishDetail(parent, group, equipmentId) {
        compactGroup(group);
        global.ZRM.tagEquipment(group, equipmentId);
        parent.add(group);
        return group;
    }

    /**
     * 同じ動き（平行移動だけ）をする組を、先頭の組へまとめて描画部品数を減らす。
     * 5スタンドの組替台車のように、全部が同時に同じ量だけ動くものにだけ使う（回転・伸縮する組には使えない）
     */
    function mergeParallelGroups(groups) {
        const list = (Array.isArray(groups) ? groups : []).filter(function (g) { return g && g.isObject3D; });
        if (list.length < 2) return list[0] || null;
        const head = list[0];
        list.forEach(function (g) { g.updateWorldMatrix(true, true); });
        list.slice(1).forEach(function (g) { g.children.slice().forEach(function (c) { head.attach(c); }); });
        compactGroup(head);
        const id = head.userData.equipmentId;       // 機器の札は結合で消えるため付け直す（クリック選択に使う）
        return id ? global.ZRM.tagEquipment(head, id) : head;
    }

    global.ZRM.createBevelBox = createBevelBox;
    global.ZRM.createBevelCylinder = createBevelCylinder;
    global.ZRM.compactGroup = compactGroup;
    global.ZRM.mergeParallelGroups = mergeParallelGroups;
    global.ZRM.mergeDirect = mergeDirect;
    global.ZRM.trimShadowCasters = trimShadowCasters;
    global.ZRM.makeHose = makeHose;
    global.ZRM.makePost = makePost;
    global.ZRM.makeXRoll = makeXRoll;
    global.ZRM.makeLadder = makeLadder;
    global.ZRM.makeGrating = makeGrating;
    global.ZRM.makeControlBox = makeControlBox;
    global.ZRM.makeVerticalTank = makeVerticalTank;
    global.ZRM.makePumpSet = makePumpSet;
    global.ZRM.finishDetail = finishDetail;
})(window);
