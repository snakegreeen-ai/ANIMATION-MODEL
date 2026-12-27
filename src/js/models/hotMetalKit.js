/**
 * V11 高温物キット（製銑・製鋼／熱延 共用）
 * ・赤熱した鋼・溶銑・溶鋼・スラグ・れんがの材質と、温度から色を求める関数
 * ・切断面を見せる回転体（高炉・転炉・取鍋）、傾けても水平を保つ湯面、流れ落ちる湯
 * ・湯気・炎・火花、ローラーテーブル、天井クレーン
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const TAU = Math.PI * 2;

    // ------------------------------------------------------------
    // 材質・温度の色
    // ------------------------------------------------------------
    // [温度℃, R, G, B, 光の強さ]
    const HEAT = [[480, 0.20, 0.00, 0.00, 0], [650, 0.62, 0.03, 0.01, 0.30], [800, 0.95, 0.09, 0.02, 0.62], [950, 1.0, 0.19, 0.03, 0.95], [1100, 1.0, 0.32, 0.06, 1.25], [1250, 1.0, 0.46, 0.12, 1.5], [1400, 1.0, 0.60, 0.22, 1.7], [1550, 1.0, 0.74, 0.36, 1.9]];
    function heatOf(tempC) {
        const t = Number(tempC);
        if (!(t > HEAT[0][0])) return [HEAT[0][1], HEAT[0][2], HEAT[0][3], 0];
        let i = 1;
        while (i < HEAT.length - 1 && t > HEAT[i][0]) i++;
        const a = HEAT[i - 1];
        const b = HEAT[i];
        const k = Math.min(1, (t - a[0]) / (b[0] - a[0]));
        return [1, 2, 3, 4].map(function (j) { return a[j] + (b[j] - a[j]) * k; });
    }
    /** 材質を温度に合わせた色と光にする（材質は部品ごとに1つ持つこと） */
    function setHeat(material, tempC) {
        const h = heatOf(tempC);
        material.emissive.setRGB(h[0], h[1], h[2]);
        // userData.glow：光の強調（熱延の板のように、光っていることを見せたい部品だけ大きくする）
        material.emissiveIntensity = h[3] * (material.userData.glow || 1);
    }
    /** 見た目の板厚。薄い板ほど厚めに描く（25cm のスラブは実寸、3mm の帯鋼は約3cm） */
    function shownThickness(h) {
        const t = Number(h);
        return t > 0 && isFinite(t) ? t + 0.030 * Math.exp(-t / 0.045) : 0;
    }
    let haloTex = null;
    /** 赤熱した板のまわりににじむ光。set(x0, x1, 高さ中心, 厚さ, 幅, 温度) */
    function createHeatHalo() {
        if (!haloTex) {
            const c = document.createElement('canvas');
            c.width = 4; c.height = 128;
            const q = c.getContext('2d');
            const gr = q.createLinearGradient(0, 0, 0, 128);
            [[0, 0], [0.16, 0.10], [0.34, 0.55], [0.5, 1], [0.66, 0.55], [0.84, 0.10], [1, 0]].forEach(function (s) { gr.addColorStop(s[0], 'rgba(255,255,255,' + s[1] + ')'); });
            q.fillStyle = gr;
            q.fillRect(0, 0, 4, 128);
            haloTex = new THREE.CanvasTexture(c);
        }
        const mat = new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        const g = new THREE.Group();
        const flat = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        flat.rotation.x = -Math.PI / 2;
        const upMat = mat.clone();
        const up = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), upMat);
        // 縦の面は真横から見る時のにじみ用。見下ろすと板の中央に立つ壁に見えるため、見下ろすほど薄くする
        up.onBeforeRender = function (r, sc, cam) { upMat.opacity = Math.max(0, 1 - Math.abs(cam.matrixWorld.elements[9]) * 3.2); };
        g.add(flat, up);
        g.traverse(function (o) { o.userData.noPick = o.userData.noShadow = o.userData.noCull = o.userData.selfLit = true; o.castShadow = false; });
        g.visible = false;
        return {
            group: g,
            set: function (x0, x1, y, h, w, tempC) {
                const q = heatOf(tempC);
                g.visible = x1 - x0 > 0.02 && q[3] > 0.02;
                if (!g.visible) return;
                g.position.set((x0 + x1) / 2, y, 0);
                flat.scale.set(x1 - x0, w + 1.0, 1);
                up.scale.set(x1 - x0, h + 0.62, 1);
                mat.color.setRGB(q[0], q[1] + 0.05, q[2]).multiplyScalar(Math.min(0.55, 0.10 + q[3] * 0.34));
                upMat.color.copy(mat.color);
            },
            hide: function () { g.visible = false; }
        };
    }
    function makeHotMaterial(tempC, glow) {
        const m = new THREE.MeshStandardMaterial({ color: 0x4a3c36, metalness: 0.15, roughness: 0.82, envMapIntensity: 0.4 });
        m.userData.glow = glow || 1;
        setHeat(m, tempC === undefined ? 20 : tempC);
        return m;
    }

    /** コイルを熱い鋼の色にする。戻り値の関数へ温度を渡すと、赤さが変わる */
    function heatCoil(coil, glow) {
        const mesh = coil.mesh;
        mesh.userData.selfLit = true;
        mesh.material = mesh.material.map(function (m) { const c = m.clone(); c.color.multiplyScalar(0.30); c.metalness = 0.10; c.roughness = 0.80; c.envMapIntensity = 0.35; c.userData = Object.assign({}, c.userData, { glow: glow || 1 }); return c; });
        let last = NaN;
        return function (tempC) {
            if (tempC === last) return;
            last = tempC;
            mesh.material.forEach(function (m) { setHeat(m, tempC); });
        };
    }

    function noiseTexture(base, spots, n, r0, r1, seed) {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const g = c.getContext('2d');
        let s = seed;
        const rnd = function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
        g.fillStyle = base;
        g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < n; i++) {
            const x = rnd() * 256;
            const y = rnd() * 256;
            const r = r0 + rnd() * (r1 - r0);
            g.fillStyle = spots[Math.floor(rnd() * spots.length)];
            [[0, 0], [256, 0], [0, 256], [-256, 0], [0, -256]].forEach(function (d) { g.beginPath(); g.ellipse(x + d[0], y + d[1], r, r * (0.6 + rnd() * 0.01), 0.5, 0, TAU); g.fill(); });
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.encoding = THREE.sRGBEncoding;
        return t;
    }
    function brickTexture() {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#6d4a38';
        g.fillRect(0, 0, 128, 128);
        for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const v = (i * 7 + j * 13) % 5; g.fillStyle = 'rgb(' + (150 + v * 7) + ',' + (100 + v * 5) + ',' + (74 + v * 4) + ')'; g.fillRect(i * 32 + (j % 2 ? 16 : 0) + 1, j * 16 + 1, 30, 14); }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.encoding = THREE.sRGBEncoding;
        return t;
    }

    function addHotMaterials(mats) {
        Z.addCglMaterials(mats);
        if (mats.moltenIron) return mats;
        const std = function (o) { return new THREE.MeshStandardMaterial(o); };
        const molten = function (t, rough) { const m = std({ color: 0x5a3a24, metalness: 0.1, roughness: rough || 0.35, side: THREE.DoubleSide }); setHeat(m, t); return m; };
        mats.moltenIron = molten(1420);
        mats.moltenSteel = molten(1550);
        mats.moltenSlag = molten(1300, 0.8);
        mats.slagCrust = std({ color: 0x5d5148, roughness: 0.95, metalness: 0.0, emissive: 0xff4a10, emissiveIntensity: 0.22 });
        const brick = brickTexture();
        const brickIn = brick.clone();
        brickIn.needsUpdate = true;
        brickIn.repeat.set(10, 6);
        mats.brick = std({ map: brick, roughness: 0.95, metalness: 0 });
        mats.brick.userData.uvWorld = 0.9;
        mats.liningBrick = std({ map: brickIn, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
        mats.liningHot = std({ map: brickIn, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, emissive: 0xff5a1c, emissiveIntensity: 0.42 });
        mats.liningCut = std({ color: 0x9a7a62, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
        mats.vesselShell = std({ color: 0x6b6560, roughness: 0.62, metalness: 0.45, side: THREE.DoubleSide });
        mats.vesselRed = std({ color: 0x8c4a3a, roughness: 0.66, metalness: 0.25, side: THREE.DoubleSide });
        mats.furnacePaint = std({ color: 0x8f5a48, roughness: 0.62, metalness: 0.20, side: THREE.DoubleSide });
        mats.plantSteel = std({ color: 0x7f5b4d, roughness: 0.66, metalness: 0.20 });
        mats.castIron = std({ color: 0x4d4f52, roughness: 0.70, metalness: 0.55 });
        mats.chockSteel = std({ color: 0x4a4d4b, roughness: 0.62, metalness: 0.40 });      // 軸受箱（油と煤で黒ずんだ鋳鋼）
        mats.heavyGrey = std({ color: 0x6f7270, roughness: 0.66, metalness: 0.30 });       // 出銑場の機械（粉じんをかぶった灰色）
        mats.torpedoShell = std({ color: 0x594a42, roughness: 0.80, metalness: 0.25, side: THREE.DoubleSide });
        mats.castSand = std({ color: 0x7c6f60, roughness: 0.97, metalness: 0 });          // 出銑場の床（砂と粉じん）
        mats.skull = std({ color: 0x5b5551, roughness: 0.95, metalness: 0.15, flatShading: true });   // 冷えて固まった地金
        mats.coolGreen = std({ color: 0x4d8a5c, roughness: 0.50, metalness: 0.10 });       // 冷却水の環状管
        mats.converterShell = std({ color: 0x8b8780, roughness: 0.74, metalness: 0.28, side: THREE.DoubleSide });
        if (Z.applyHotPaints) Z.applyHotPaints(mats);
        const coalTex = noiseTexture('#17181a', ['#26282b', '#0c0d0e', '#34373a'], 420, 3, 9, 11);
        coalTex.repeat.set(2, 2);
        mats.coal = std({ map: coalTex, roughness: 0.95, metalness: 0 });
        mats.coal.userData.uvWorld = 0.8;
        const cokeTex = noiseTexture('#3c3d3f', ['#55575a', '#2a2b2d', '#6a6c6f'], 420, 3, 9, 12);
        mats.coke = std({ map: cokeTex, roughness: 0.95, metalness: 0 });
        mats.coke.userData.uvWorld = 0.8;
        const oreTex = noiseTexture('#7a3f2b', ['#93523a', '#5e2e1f', '#a86a4c'], 420, 3, 9, 13);
        mats.ore = std({ map: oreTex, roughness: 0.95, metalness: 0 });
        mats.ore.userData.uvWorld = 0.8;
        mats.sand = std({ color: 0xa08a6c, roughness: 0.98, metalness: 0 });
        mats.scaleFloor = std({ color: 0x4c4a48, roughness: 0.9, metalness: 0.2 });
        mats.waterCurtain = new THREE.MeshBasicMaterial({ color: 0xcfe8f7, transparent: true, opacity: 0.30, depthWrite: false, side: THREE.DoubleSide });
        mats.waterMist = new THREE.MeshBasicMaterial({ color: 0xe6f1f7, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
        return mats;
    }

    // ------------------------------------------------------------
    // 赤熱した鋼片（X方向に伸び縮みする直方体）
    // ------------------------------------------------------------
    /** shaped: 圧延で伸びた材料の先端・尾端の舌形（平面で丸みのある形）を作れるようにする */
    function createHotBar(tempC, glow, shaped) {
        const NS = 7;                       // 舌形1か所を描く分割数
        const NX = NS * 2 + 1;
        const geo = new THREE.BoxGeometry(1, 1, 1, shaped ? NX : 1, 1, 1);
        const base = shaped ? geo.attributes.position.array.slice() : null;
        const tongue = [0, 0, 0];           // 今の形（長さ・先端側・尾端側）
        /** 端から d の位置の幅の割合。n は舌形の長さ */
        const wide = function (d, n) { const k = n > 0 ? 1 - Math.min(1, d / n) : 0; return 0.30 + 0.70 * Math.sqrt(Math.max(0, 1 - k * k)); };
        const shape = function (len, n0, n1) {
            if (tongue[0] === len && tongue[1] === n0 && tongue[2] === n1) return;
            tongue[0] = len; tongue[1] = n0; tongue[2] = n1;
            const p = geo.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const s = Math.round((base[i * 3] + 0.5) * NX);        // 何番目の断面か
                const d0 = s <= NS ? n0 * (1 - Math.cos(s / NS * Math.PI / 2)) : Infinity;
                const d1 = s > NS ? n1 * (1 - Math.cos((NX - s) / NS * Math.PI / 2)) : Infinity;
                const x = s <= NS ? d0 : len - d1;
                p.setXYZ(i, x / len - 0.5, base[i * 3 + 1], base[i * 3 + 2] * (s <= NS ? wide(d0, n0) : wide(d1, n1)));
            }
            p.needsUpdate = true;
        };
        const mesh = new THREE.Mesh(geo, makeHotMaterial(tempC, glow));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.noCull = mesh.userData.selfLit = true;
        mesh.name = 'hot_bar';
        let last = NaN;
        return {
            mesh: mesh,
            /** x0〜x1、下面の高さ y、厚さ h、幅 w、奥行き中心 z、n0・n1: x0側・x1側の舌形の長さ（shaped の時だけ） */
            set: function (x0, x1, y, h, w, z, n0, n1) {
                const on = x1 - x0 > 0.004 && h > 0;
                mesh.visible = on;
                if (!on) return;
                if (shaped) {
                    const half = (x1 - x0) * 0.45;
                    shape(x1 - x0, Math.max(0, Math.min(half, n0 || 0)), Math.max(0, Math.min(half, n1 || 0)));
                }
                mesh.scale.set(x1 - x0, h, w);
                mesh.position.set((x0 + x1) / 2, y + h / 2, z || 0);
            },
            setTemp: function (t) { if (Math.abs(t - last) < 1) return; last = t; setHeat(mesh.material, t); },
            hide: function () { mesh.visible = false; }
        };
    }

    // ------------------------------------------------------------
    // 回転体（断面を見せる切欠き付き）
    // ------------------------------------------------------------
    /**
     * profile: 断面の閉じた輪郭 [[r, y], ...]。cut: 手前(+Z)側に開ける角度の半分(rad)。0 で切欠きなし
     * 切断面には capMat を張る
     */
    function makeRevolved(profile, mat, cut, capMat, segs) {
        const g = new THREE.Group();
        const pts = profile.concat([profile[0]]).map(function (p) { return new THREE.Vector2(Math.max(0, p[0]), p[1]); });
        const a = cut > 0 ? cut : 0;
        g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, segs || 48, a, TAU - a * 2), mat));
        if (a > 0) {
            const s = new THREE.Shape();
            profile.forEach(function (p, i) { if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); });
            s.closePath();
            [a, TAU - a].forEach(function (phi) {
                const m = new THREE.Mesh(new THREE.ShapeGeometry(s), capMat || mat);
                m.rotation.y = phi - Math.PI / 2;
                g.add(m);
            });
        }
        return g;
    }
    /** 外側の線 outer（下→上）を厚さ t だけ内側へ寄せた、筒の輪郭 */
    function shellProfile(outer, t) {
        return outer.concat(outer.slice().reverse().map(function (p) { return [Math.max(0, p[0] - t), p[1]]; }));
    }

    // ------------------------------------------------------------
    // 傾けても水平を保つ湯面
    // ------------------------------------------------------------
    /**
     * inner: 容器の内面 [[r, y], ...]（下→上。y は回転中心からの高さ）
     * cutZ : 手前の切断面の位置。省略時は切欠きのない容器（湯面だけを作る）
     * set(level, angle): 立てた時の湯面高さ level と、Z軸まわりの傾き angle(rad、正で口が -X へ)
     */
    function createBath(inner, material, cutZ) {
        const K = 11;
        const M = 12;
        const rMax = Math.max.apply(null, inner.map(function (p) { return p[0]; }));
        const front = isFinite(cutZ);
        const zEnd = front ? cutZ : rMax * 0.97;
        const pos = new Float32Array((K + M) * 2 * 3);
        const idx = [];
        for (let i = 0; i < K - 1; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
        if (front) for (let i = 0; i < M - 1; i++) { const b = (K + i) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const nor = new Float32Array((K + M) * 2 * 3);
        for (let i = 0; i < (K + M) * 2; i++) nor[i * 3 + (i < K * 2 ? 1 : 2)] = 1;
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setIndex(idx);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rMax * 2.5);
        const mesh = new THREE.Mesh(geo, material.clone());
        mesh.userData.noShadow = true;

        // 断面の輪郭を細かく分けておく
        const fine = [];
        for (let i = 1; i < inner.length; i++) for (let k = 0; k < 6; k++) fine.push([inner[i - 1][0] + (inner[i][0] - inner[i - 1][0]) * k / 6, inner[i - 1][1] + (inner[i][1] - inner[i - 1][1]) * k / 6]);
        fine.push(inner[inner.length - 1]);

        /** 奥行き z での断面（多角形）を angle だけ回した点列 */
        function section(z, c, s) {
            const L = [];
            const R = [];
            fine.forEach(function (p) {
                const q = p[0] * p[0] - z * z;
                if (q < 0) return;
                const u = Math.sqrt(q);
                R.push([u * c - p[1] * s, u * s + p[1] * c]);
                L.unshift([-u * c - p[1] * s, -u * s + p[1] * c]);
            });
            return R.concat(L);
        }
        function span(poly, y) {
            let a = Infinity;
            let b = -Infinity;
            for (let i = 0; i < poly.length; i++) {
                const p = poly[i];
                const q = poly[(i + 1) % poly.length];
                if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue;
                const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]);
                a = Math.min(a, x);
                b = Math.max(b, x);
            }
            return b > a ? [a, b] : null;
        }
        function areaBelow(poly, y, y0) {
            let s = 0;
            const n = 24;
            for (let i = 0; i < n; i++) { const w = span(poly, y0 + (y - y0) * (i + 0.5) / n); if (w) s += w[1] - w[0]; }
            return s * (y - y0) / n;
        }
        const upright = section(0, 1, 0);
        const yb = inner[0][1];
        const yt = inner[inner.length - 1][1];
        let key = '';
        let surface = null;
        return {
            mesh: mesh,
            /** 湯面の高さ（回転中心から）と左右の端。空なら null */
            getSurface: function () { return surface; },
            set: function (level, angle) {
                const lv = isFinite(level) ? Math.min(yt, level) : yb;
                const an = isFinite(angle) ? angle : 0;
                const k = lv.toFixed(4) + '/' + an.toFixed(4);
                if (k === key) return surface;
                key = k;
                mesh.visible = lv > yb + 0.004;
                if (!mesh.visible) { surface = null; return null; }
                const c = Math.cos(an);
                const s = Math.sin(an);
                const mid = section(0, c, s);
                let lo = Infinity;
                let hi = -Infinity;
                mid.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); });
                // 口の低い方の縁より上には溜まらない
                const r1 = inner[inner.length - 1][0];
                const lip = Math.min(r1 * s + yt * c, -r1 * s + yt * c);
                const want = areaBelow(upright, lv, yb);
                let a = lo;
                let b = Math.min(hi, lip);
                if (b <= lo + 1e-4) { mesh.visible = false; surface = null; return null; }
                if (areaBelow(mid, b, lo) > want) for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (areaBelow(mid, m, lo) > want) b = m; else a = m; }
                const y = b;
                const z0 = -rMax * 0.97;
                let ref = span(mid, y - 1e-4) || [0, 0];
                surface = { y: y, x0: ref[0], x1: ref[1] };
                for (let i = 0; i < K; i++) {
                    const z = z0 + (zEnd - z0) * i / (K - 1);
                    const w = span(section(z, c, s), y - 1e-4);
                    if (w) ref = w; else ref = [(ref[0] + ref[1]) / 2, (ref[0] + ref[1]) / 2];
                    pos.set([ref[0], y, z, ref[1], y, z], i * 6);
                }
                if (front) {
                    const f = section(zEnd, c, s);
                    let fl = Infinity;
                    f.forEach(function (p) { fl = Math.min(fl, p[1]); });
                    for (let i = 0; i < M; i++) {
                        const yy = fl + (y - fl) * i / (M - 1);
                        const w = (y > fl && span(f, Math.max(fl + 1e-4, yy - 1e-4))) || [0, 0];
                        pos.set([w[0], Math.min(y, yy), zEnd, w[1], Math.min(y, yy), zEnd], (K + i) * 6);
                    }
                }
                geo.attributes.position.needsUpdate = true;
                geo.boundingBox = null;
                return surface;
            }
        };
    }

    // ------------------------------------------------------------
    // 流れ落ちる湯（放物線の管）
    // ------------------------------------------------------------
    function createStream(material) {
        const N = 9;
        const R = 8;
        const pos = new Float32Array(N * R * 3);
        const nor = new Float32Array(N * R * 3);
        const idx = [];
        for (let i = 0; i < N - 1; i++) for (let j = 0; j < R; j++) { const a = i * R + j; const b = i * R + (j + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setIndex(idx);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
        const mesh = new THREE.Mesh(geo, material.clone());
        mesh.visible = false;
        mesh.userData.noShadow = true;
        mesh.userData.noCull = true;
        return {
            mesh: mesh,
            /** p1（出口）から p2（受け）へ落とす。r は太さ、on で表示 */
            set: function (p1, p2, r, on) {
                mesh.visible = Boolean(on) && r > 0.001 && p1[1] - p2[1] > 0.02;
                if (!mesh.visible) return;
                for (let i = 0; i < N; i++) {
                    const k = i / (N - 1);
                    const h = Math.sqrt(k);          // 落ちるほど速いので、水平方向は初めに進む
                    const x = p1[0] + (p2[0] - p1[0]) * h;
                    const z = p1[2] + (p2[2] - p1[2]) * h;
                    const y = p1[1] + (p2[1] - p1[1]) * k;
                    const q = r * (1 - 0.35 * k);
                    for (let j = 0; j < R; j++) {
                        const a = j / R * TAU;
                        const o = (i * R + j) * 3;
                        pos[o] = x + Math.cos(a) * q;
                        pos[o + 1] = y;
                        pos[o + 2] = z + Math.sin(a) * q;
                        nor[o] = Math.cos(a);
                        nor[o + 1] = 0;
                        nor[o + 2] = Math.sin(a);
                    }
                }
                geo.attributes.position.needsUpdate = true;
                geo.attributes.normal.needsUpdate = true;
                geo.boundingSphere.center.set((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2);
                geo.boundingSphere.radius = Math.hypot(p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]) / 2 + r;
                geo.boundingBox = null;
            }
        };
    }

    // ------------------------------------------------------------
    // 湯気・炎・火花（時計の値から位置を決めるので、止めれば止まる）
    // ------------------------------------------------------------
    let puffTex = null;
    function createPlume(o) {
        if (!puffTex) {
            const c = document.createElement('canvas');
            c.width = c.height = 64;
            const g = c.getContext('2d');
            const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
            r.addColorStop(0, 'rgba(255,255,255,0.95)');
            r.addColorStop(0.45, 'rgba(255,255,255,0.45)');
            r.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = r;
            g.fillRect(0, 0, 64, 64);
            puffTex = new THREE.CanvasTexture(c);
        }
        const n = o.n || 10;
        const g = new THREE.Group();
        const list = [];
        for (let i = 0; i < n; i++) {
            const m = new THREE.SpriteMaterial({ map: puffTex, color: o.color || 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: o.glow ? THREE.AdditiveBlending : THREE.NormalBlending });
            const s = new THREE.Sprite(m);
            const q = function (k) { const v = Math.sin((i + 1) * k) * 43758.5453; return v - Math.floor(v); };
            list.push({ s: s, ph: i / n, a: q(12.9898) * TAU, d: q(78.233), z: q(37.719) });
            s.userData.noPick = true;
            g.add(s);
        }
        g.visible = false;
        const dir = o.dir || [0, 1, 0];
        return {
            group: g,
            /** strength 0〜1、clock は秒 */
            set: function (strength, clock) {
                const k = Z.clamp01(strength);
                g.visible = k > 0.01;
                if (!g.visible) return;
                list.forEach(function (p) {
                    let t = (clock / (o.life || 3) + p.ph) % 1;
                    if (t < 0) t += 1;
                    const sp = (o.spread || 0.3) * (0.25 + t) * p.d;
                    const L = (o.rise || 3) * t * (0.75 + p.z * 0.5);
                    p.s.position.set(dir[0] * L + Math.cos(p.a) * sp, dir[1] * L - (o.fall || 0) * t * t, dir[2] * L + Math.sin(p.a) * sp);
                    const size = (o.size0 || 0.4) + ((o.size1 || 1.4) - (o.size0 || 0.4)) * t;
                    p.s.scale.set(size, size, 1);
                    p.s.material.opacity = k * (o.opacity || 0.5) * Math.min(1, t * 6) * (1 - t);
                });
            }
        };
    }

    // ------------------------------------------------------------
    // ローラーテーブル
    // ------------------------------------------------------------
    /**
     * 固定のローラー列と側枠。端面の目印だけを回す。
     * o: { x0, x1, y（ローラー上面）, r, len, pitch, z, skip:[[x0,x1]], id, axis:'x'（既定）, legs }
     * 戻り値: { roll(dx) } dx = 材料が進んだ距離
     */
    function addRollerTable(parent, mats, o) {
        const g = new THREE.Group();
        const r = o.r || 0.16;
        const len = o.len || 1.7;
        const cz = o.z || 0;
        const cy = o.y - r;
        const xs = [];
        const pitch = o.pitch || 0.62;
        const n = Math.max(1, Math.round((o.x1 - o.x0) / pitch));
        for (let i = 0; i <= n; i++) {
            const x = o.x0 + (o.x1 - o.x0) * i / n;
            if (!(o.skip || []).some(function (s) { return x > s[0] && x < s[1]; })) xs.push(x);
        }
        // 連続する区間ごとに側枠を付ける
        let a = 0;
        const step = (o.x1 - o.x0) / n;
        for (let i = 1; i <= xs.length; i++) {
            if (i < xs.length && xs[i] - xs[i - 1] < step * 1.5) continue;
            const m = o.margin === undefined ? 0.25 : o.margin;     // 端のローラーから側枠の端まで
            const xa = xs[a] - m;
            const xb = xs[i - 1] + m;
            const cx = (xa + xb) / 2;
            [-1, 1].forEach(function (s) {
                g.add(Z.makeBox(xb - xa, 0.34, 0.14, mats.plantSteel, cx, cy - 0.05, cz + s * (len / 2 + 0.16)), Z.makeBox(xb - xa, 0.05, 0.24, mats.darkSteel, cx, cy - 0.24, cz + s * (len / 2 + 0.16)));
                if (o.legs !== false) for (let x = xa + 0.3; x <= xb - 0.2; x += 1.9) g.add(Z.makeBox(0.26, cy - 0.26, 0.24, mats.darkSteel, x, (cy - 0.26) / 2, cz + s * (len / 2 + 0.16)));
            });
            a = i;
        }
        xs.forEach(function (x, i) {
            g.add(Z.makeZRoll(r, len, mats.castIron, x, cy, cz, 20), Z.makeZRoll(r * 0.42, len + 0.52, mats.galvSteel, x, cy, cz, 12));
            // 駆動側の個別モーター（1本おきに大きさを変えず並べる）
            if (o.motors !== false) g.add(Z.makeZRoll(0.13, 0.34, mats.motorBody, x, cy, cz - len / 2 - 0.62, 16), Z.makeBox(0.22, 0.20, 0.26, mats.darkSteel, x, cy - 0.22, cz - len / 2 - 0.62));
            if (i % 4 === 0 && o.motors !== false) g.add(Z.makeBox(0.10, 0.14, 0.10, mats.panelPaint, x + 0.12, cy + 0.12, cz - len / 2 - 0.62));
        });
        Z.compactGroup(g);
        const mark = new THREE.InstancedMesh(new THREE.BoxGeometry(r * 1.6, r * 0.22, 0.012), mats.safetyOrange, xs.length);
        mark.position.set(xs[0], cy, cz + len / 2 + 0.265);
        mark.frustumCulled = false;
        mark.userData.noShadow = true;
        mark.userData.noPick = true;
        mark.userData.noDim = mark.userData.noTint = true;
        const M = new THREE.Matrix4();
        let ang = 0;
        const draw = function () {
            xs.forEach(function (x, i) { M.makeRotationZ(ang + i * 0.7); M.setPosition(x - xs[0], 0, 0); mark.setMatrixAt(i, M); });
            mark.instanceMatrix.needsUpdate = true;
        };
        draw();
        g.add(mark);
        Z.tagEquipment(g, o.id);
        parent.add(g);
        return {
            group: g,
            roll: function (dx) { if (!dx || !isFinite(dx)) return; ang = (ang - dx / r) % TAU; draw(); }
        };
    }

    // ------------------------------------------------------------
    // 天井クレーン（走行 X・横行 Z・巻上げ Y）
    // ------------------------------------------------------------
    /** o: { railY, z0, z1, rope:吊り具上端までの長さ, tool: THREE.Group（原点＝吊り点）, color, load } */
    function createOverheadCrane(mats, o) {
        const root = new THREE.Group();
        const bridge = new THREE.Group();
        const paint = o.paint || mats.safetyOrange;
        const heavy = o.heavy ? 1.35 : 1;
        const span = o.z1 - o.z0;
        const cz = (o.z0 + o.z1) / 2;
        const gy = o.railY + 0.75 * heavy;
        const b = new THREE.Group();
        [-0.95, 0.95].forEach(function (x) {
            b.add(Z.makeBox(0.44 * heavy, 0.92 * heavy, span - 0.6, paint, x * heavy, gy, cz), Z.makeBox(0.60 * heavy, 0.04, span - 0.6, paint, x * heavy, gy + 0.47 * heavy, cz), Z.makeBox(0.07, 0.06, span - 0.9, mats.galvSteel, x * heavy, gy + 0.52 * heavy, cz));
        });
        [o.z0, o.z1].forEach(function (z) {
            b.add(Z.makeBox(3.7 * heavy, 0.46, 0.44, paint, 0, o.railY + 0.42, z));
            [-1.45, -0.7, 0.7, 1.45].forEach(function (x) { b.add(Z.makeZRoll(0.21, 0.13, mats.galvSteel, x * heavy, o.railY + 0.21, z, 24)); });
        });
        b.add(Z.makeBox(0.75, 0.05, span - 1.4, mats.galvSteel, 1.62 * heavy, gy + 0.32, cz), Z.makeHandrail([1.98 * heavy, gy + 0.34, o.z0 + 0.8], [1.98 * heavy, gy + 0.34, o.z1 - 0.8], 1.0, mats.safetyYellow));
        // 運転室
        b.add(Z.makeBox(1.1, 1.15, 1.2, mats.panelPaint, -1.2 * heavy, gy - 1.25, o.z1 - 1.6), Z.makeBox(1.12, 0.52, 1.22, mats.glassPanel, -1.2 * heavy, gy - 1.12, o.z1 - 1.6));
        Z.compactGroup(b);
        bridge.add(b);
        const trolley = new THREE.Group();
        const ty = gy + 0.52 * heavy;
        const t = new THREE.Group();
        t.add(Z.makeBox(2.4 * heavy, 0.18, 1.9, mats.darkSteel, 0, ty + 0.32, 0));
        [-0.95, 0.95].forEach(function (x) { [-0.7, 0.7].forEach(function (z) { t.add(Z.makeXRoll(0.15, 0.10, mats.galvSteel, x * heavy, ty + 0.15, z, 22)); }); });
        t.add(Z.makeXRoll(0.32 * heavy, 1.4 * heavy, mats.galvSteel, 0, ty + 0.78, 0.25, 30));
        for (let i = 0; i < 14; i++) t.add(Z.makeXRoll(0.334 * heavy, 0.016, mats.darkSteel, (-0.62 + i * 0.095) * heavy, ty + 0.78, 0.25, 26));
        const m = Z.makeCoolingMotor(0.22, 0.55, mats.motorBody, mats.darkSteel);
        m.rotation.y = Math.PI / 2;
        m.position.set(0.4, ty + 0.66, -0.58);
        t.add(m, Z.makeBox(0.36, 0.66, 1.15, mats.frameBlue, 1.0 * heavy, ty + 0.72, -0.05), Z.makeControlBox(0.5, 0.7, 0.45, mats, -0.85, ty + 0.76, -0.62));
        Z.compactGroup(t);
        trolley.add(t);
        bridge.add(trolley);
        const hook = new THREE.Group();
        hook.add(o.tool);
        trolley.add(hook);
        const ropes = [];
        (o.ropes || [[-0.12, -0.14], [0.12, -0.14], [-0.12, 0.14], [0.12, 0.14]]).forEach(function (p) {
            const rp = Z.makePost(0.016, 1, mats.darkSteel, p[0], 0, p[1], 8);
            rp.userData.noCull = true;
            trolley.add(rp);
            ropes.push(rp);
        });
        root.add(bridge);
        const api = {
            group: root, hook: hook, bridge: bridge,
            /** 吊り具の原点を (x, y, z) へ動かす */
            setPose: function (x, y, z) {
                bridge.position.x = x;
                trolley.position.z = z;
                hook.position.y = y;
                const y0 = y + o.rope;
                const y1 = ty + 0.6;
                ropes.forEach(function (rp) { rp.scale.y = Math.max(0.05, y1 - y0); rp.position.y = (y0 + y1) / 2; });
            }
        };
        api.setPose(o.x || 0, o.y || o.railY - 3, o.z || 0);
        return api;
    }

    /** 部品群を透かす（元に戻せる） */
    function setMeshesTransparent(meshes, flag, opacity) {
        const on = Boolean(flag);
        meshes.forEach(function (m) {
            if (!m.material || Array.isArray(m.material)) return;
            const own = Z.privateMaterial(m);
            own.transparent = on;
            own.opacity = on ? opacity : 1.0;
            own.depthWrite = !on;
            own.needsUpdate = true;
        });
    }

    // ------------------------------------------------------------
    // 機側の制御盤（扉の合わせ目・取っ手・通気口・銘板・台座を正面と背面に付ける）
    // ------------------------------------------------------------
    function makeControlBox(w, h, d, mats, x, y, z) {
        const g = new THREE.Group();
        const base = Math.min(0.08, h * 0.08);
        g.add(Z.makeBox(w, h - base, d, mats.panelPaint, 0, base / 2, 0), Z.makeBox(w * 0.94, base, d * 0.94, mats.darkSteel, 0, (base - h) / 2, 0));
        const long = d > w;                 // 扉は広い面に付ける
        const W = long ? d : w;
        const D = (long ? w : d) / 2;
        const doors = Math.max(1, Math.round(W / 0.75));
        const front = new THREE.Group();
        const e = 0.012;
        const at = function (pw, ph, mat, px, py) { front.add(Z.makeBox(pw, ph, e, mat, px, py, D + e / 2)); };
        const top = h / 2 - 0.05;
        const low = -h / 2 + base + 0.04;
        for (let i = 0; i < doors; i++) {
            const dw = W / doors;
            const cx = -W / 2 + dw * (i + 0.5);
            [-1, 1].forEach(function (s) { at(0.014, top - low, mats.darkSteel, cx + s * (dw / 2 - 0.035), (top + low) / 2); });
            at(dw - 0.07, 0.014, mats.darkSteel, cx, top);
            at(dw - 0.07, 0.014, mats.darkSteel, cx, low);
            at(0.03, Math.min(0.18, h * 0.2), mats.blackMetal || mats.darkSteel, cx + dw / 2 - 0.09, 0);
            at(dw * 0.42, Math.min(0.10, h * 0.09), mats.frameBlue, cx, top - Math.min(0.14, h * 0.14));
            for (let k = 0; k < 4; k++) at(dw * 0.46, 0.016, mats.darkSteel, cx, low + 0.07 + k * 0.045);
        }
        const back = front.clone();
        back.rotation.y = Math.PI;
        const faces = new THREE.Group();
        faces.add(front, back);
        if (long) faces.rotation.y = Math.PI / 2;
        g.add(faces);
        g.position.set(x, y, z);
        return g;
    }

    Z.addHotMaterials = addHotMaterials;
    Z.setHeat = setHeat;
    Z.shownThickness = shownThickness;
    Z.createHeatHalo = createHeatHalo;
    Z.heatCoil = heatCoil;
    Z.heatOf = heatOf;
    Z.makeHotMaterial = makeHotMaterial;
    Z.createHotBar = createHotBar;
    Z.makeRevolved = makeRevolved;
    Z.shellProfile = shellProfile;
    Z.createBath = createBath;
    Z.createStream = createStream;
    Z.createPlume = createPlume;
    Z.addRollerTable = addRollerTable;
    Z.createOverheadCrane = createOverheadCrane;
    Z.setMeshesTransparent = setMeshesTransparent;
    Z.makeControlBox = makeControlBox;
})(window);
