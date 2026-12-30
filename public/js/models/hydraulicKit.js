/**
 * V12 油圧・空圧の共通部品
 * ・配管と、その中を流れる油・空気の見せ方（高圧=赤、低圧=橙、戻り=青、空気=水色）
 * ・高圧／低圧ポンプユニット、弁台、油圧シリンダー、空圧シリンダー、位置センサー
 * 流れは「配管に沿って動く帯」を1種類につき1つの材質で描くため、配管が増えても描画回数はほとんど増えない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    // pipe: 配管の色 / flow: 流れの色 / speed: 見た目の速さ(m/s) / span: 帯の間隔(m)
    const KINDS = Object.freeze({
        high: Object.freeze({ name: '高圧油', mpa: 28, pipe: 0xa82a20, flow: 0xff6a4a, speed: 1.5, span: 0.55 }),
        low: Object.freeze({ name: '低圧油', mpa: 14, pipe: 0xb8761a, flow: 0xffd24a, speed: 1.0, span: 0.55 }),
        ret: Object.freeze({ name: '戻り油', mpa: 0.5, pipe: 0x2a56a0, flow: 0x7fb4ff, speed: 0.7, span: 0.70 }),
        lube: Object.freeze({ name: '軸受給油', mpa: 0.2, pipe: 0x55812c, flow: 0xc9ff7a, speed: 0.6, span: 0.55 }),
        air: Object.freeze({ name: '空気', mpa: 0.5, pipe: 0x4fa9bd, flow: 0xd8fbff, speed: 2.2, span: 0.42 })
    });
    const ORDER = Object.freeze(Object.keys(KINDS));
    const RADIAL = 8;

    let shared = null;
    const flowMeshes = [];
    let flowOn = true;

    /** 流れの帯の絵（先端が明るく、後ろへ薄れる） */
    function flowTexture() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 4;
        const g = c.getContext('2d');
        const gr = g.createLinearGradient(0, 0, 128, 0);
        [[0, 0], [0.18, 0], [0.50, 0.45], [0.66, 1], [0.70, 1], [0.74, 0], [1, 0]].forEach(function (s) { gr.addColorStop(s[0], 'rgba(255,255,255,' + s[1] + ')'); });
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 4);
        const t = new THREE.CanvasTexture(c);
        t.wrapS = THREE.RepeatWrapping;
        return t;
    }
    function materials() {
        if (shared) return shared;
        shared = {};
        ORDER.forEach(function (k) {
            const q = KINDS[k];
            const tex = flowTexture();
            shared[k] = {
                pipe: new THREE.MeshStandardMaterial({ color: q.pipe, metalness: 0.35, roughness: 0.42 }),
                flow: new THREE.MeshBasicMaterial({ color: q.flow, map: tex, transparent: true, depthWrite: false, toneMapped: false }),
                tex: tex
            };
        });
        return shared;
    }

    const V = function (p) { return new THREE.Vector3(p[0], p[1], p[2]); };

    /** 折れ線の角を丸めた点列。戻り値は THREE.Vector3 の並び */
    function roundPath(points, bend) {
        const src = points.map(V).filter(function (p, i, a) { return i === 0 || p.distanceTo(a[i - 1]) > 1e-4; });
        if (src.length < 3) return src;
        const out = [src[0]];
        for (let i = 1; i < src.length - 1; i++) {
            const p = src[i];
            const a = src[i - 1].clone().sub(p);
            const b = src[i + 1].clone().sub(p);
            const q = Math.min(bend, a.length() * 0.45, b.length() * 0.45);
            const s = p.clone().addScaledVector(a.normalize(), q);
            const e = p.clone().addScaledVector(b.normalize(), q);
            if (a.dot(b) < -0.9999) { out.push(p); continue; }
            for (let n = 0; n <= 4; n++) {
                const t = n / 4;
                out.push(new THREE.Vector3().addScaledVector(s, (1 - t) * (1 - t)).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(e, t * t));
            }
        }
        out.push(src[src.length - 1]);
        return out;
    }

    /** 管の面を buf へ書き足す。u は長さ方向（span ごとに1周） */
    function sweep(buf, path, r, span, phase) {
        const n = path.length;
        const base = buf.pos.length / 3;
        const tan = new THREE.Vector3();
        const nor = new THREE.Vector3();
        const bi = new THREE.Vector3();
        let len = 0;
        for (let i = 0; i < n; i++) {
            tan.copy(path[Math.min(n - 1, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize();
            if (i === 0) nor.set(Math.abs(tan.y) > 0.9 ? 1 : 0, Math.abs(tan.y) > 0.9 ? 0 : 1, 0);
            nor.addScaledVector(tan, -nor.dot(tan)).normalize();
            bi.crossVectors(tan, nor);
            if (i) len += path[i].distanceTo(path[i - 1]);
            for (let k = 0; k <= RADIAL; k++) {
                const a = k / RADIAL * Math.PI * 2;
                const c = Math.cos(a);
                const s = Math.sin(a);
                const nx = nor.x * c + bi.x * s;
                const ny = nor.y * c + bi.y * s;
                const nz = nor.z * c + bi.z * s;
                buf.pos.push(path[i].x + nx * r, path[i].y + ny * r, path[i].z + nz * r);
                buf.nor.push(nx, ny, nz);
                buf.uv.push(len / span + phase, k / RADIAL);
                if (i && k) {
                    const w = RADIAL + 1;
                    const p = base + i * w + k;
                    buf.idx.push(p - w - 1, p - w, p - 1, p - w, p, p - 1);
                }
            }
        }
        return len;
    }
    const emptyBuf = function () { return { pos: [], nor: [], uv: [], idx: [] }; };
    function toMesh(buf, mat) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
        g.setIndex(buf.idx);
        return new THREE.Mesh(g, mat);
    }

    /** 配管のまとまり。pipe() で足し、build() で3D画面へ載せる */
    function createPiping() {
        const pipes = {};
        const flows = {};
        let count = 0;
        let length = 0;
        return {
            /** points は流れる向きの順。noFlow=true は配管だけ */
            pipe: function (kind, points, r, noFlow) {
                if (!Object.prototype.hasOwnProperty.call(KINDS, kind) || !Array.isArray(points) || points.length < 2) return 0;
                if (!points.every(function (p) { return Array.isArray(p) && p.length === 3 && p.every(isFinite); })) return 0;
                const rad = r > 0 && isFinite(r) ? r : 0.03;
                const path = roundPath(points, rad * 3.4);
                if (path.length < 2) return 0;
                pipes[kind] = pipes[kind] || emptyBuf();
                const len = sweep(pipes[kind], path, rad, KINDS[kind].span, 0);
                if (!noFlow) {
                    flows[kind] = flows[kind] || emptyBuf();
                    sweep(flows[kind], path, rad * 1.22 + 0.002, KINDS[kind].span, (count * 0.37) % 1);
                }
                count += 1;
                length += len;
                return len;
            },
            build: function (parent, id) {
                const m = materials();
                const g = new THREE.Group();
                g.name = 'fluid_piping';
                ORDER.forEach(function (k) {
                    if (pipes[k]) { const q = toMesh(pipes[k], m[k].pipe); q.castShadow = q.receiveShadow = true; g.add(q); }
                });
                if (id) Z.tagEquipment(g, id);
                ORDER.forEach(function (k) {
                    if (!flows[k]) return;
                    const q = toMesh(flows[k], m[k].flow);
                    ['noPick', 'noShadow', 'noDim', 'noTint', 'selfLit', 'noCull'].forEach(function (f) { q.userData[f] = true; });
                    q.name = 'fluid_flow_' + k;
                    q.castShadow = false;
                    q.renderOrder = 3;
                    q.visible = flowOn;
                    flowMeshes.push(q);
                    g.add(q);
                });
                parent.add(g);
                return { group: g, count: count, length: length };
            }
        };
    }

    // ------------------------------------------------------------
    // 向きを持つ部品（Y軸向きに作り、dir へ向けて置く）
    // ------------------------------------------------------------
    const UP = new THREE.Vector3(0, 1, 0);
    function oriented(parent, at, dir) {
        const g = new THREE.Group();
        g.position.set(at[0], at[1], at[2]);
        g.quaternion.setFromUnitVectors(UP, V(dir).normalize());
        parent.add(g);
        return g;
    }

    /**
     * シリンダー。o = { at:根元, dir:伸びる向き, r:半径, len:胴の長さ, out:ロッドの突出し, type:'high'|'low'|'air' }
     * 胴は fixed、ロッドは moving へ入れる（moving を dir の向きに動かすと伸び縮みする）
     */
    function addCylinder(fixed, moving, mats, o) {
        const r = o.r;
        const len = o.len;
        const b = oriented(fixed, o.at, o.dir);
        const box = Z.makeBox;
        const post = Z.makePost;
        if (o.type === 'air') {
            b.add(post(r, len, mats.galvSteel, 0, len / 2, 0, 14));
            [0.05, 0.95].forEach(function (k) { b.add(box(r * 2.3, len * 0.10, r * 2.3, mats.darkSteel, 0, len * k, 0)); });
            [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { b.add(post(r * 0.13, len * 0.94, mats.chromeRoll, s[0] * r * 0.95, len / 2, s[1] * r * 0.95, 6)); });
            [0.08, 0.92].forEach(function (k) { b.add(Z.makeXRoll(r * 0.28, r * 0.7, mats.airPipe, r * 1.35, len * k, 0, 8)); });
        } else {
            b.add(post(r, len, o.type === 'low' ? mats.safetyYellow : mats.safetyOrange, 0, len / 2, 0, 18));
            [0.05, 0.95].forEach(function (k) { b.add(post(r * 1.24, Math.min(r * 0.7, len * 0.12), mats.darkSteel, 0, len * k, 0, 18)); });
            [0.16, 0.84].forEach(function (k) { b.add(box(r * 0.7, r * 0.6, r * 0.7, mats.galvSteel, r * 1.05, len * k, 0), Z.makeXRoll(r * 0.22, r * 0.5, mats.brass, r * 1.55, len * k, 0, 8)); });
        }
        const rod = oriented(moving, o.at, o.dir);
        rod.add(post(r * (o.type === 'air' ? 0.34 : 0.55), len * 0.5 + o.out, mats.workRoll, 0, len * 0.5 + (len * 0.5 + o.out) / 2, 0, 12));
        rod.add(post(r * 0.72, Math.min(0.05, o.out * 0.4), mats.darkSteel, 0, len + o.out - Math.min(0.05, o.out * 0.4) / 2, 0, 8));
        return { tip: V(o.at).addScaledVector(V(o.dir).normalize(), len + o.out).toArray() };
    }

    /** 位置センサー。すべて表示灯付き。at=取付け位置、dir=検出する向き */
    const sensors = Object.freeze({
        /** 近接スイッチ（金属が近づくと入る） */
        prox: function (g, mats, at, dir, on) {
            const b = oriented(g, at, dir);
            b.add(Z.makePost(0.016, 0.085, mats.brass, 0, -0.045, 0, 10), Z.makePost(0.0165, 0.014, mats.waterPipe, 0, 0.002, 0, 10), Z.makePost(0.024, 0.010, mats.galvSteel, 0, -0.030, 0, 6), Z.makePost(0.010, 0.06, mats.hoseRubber, 0, -0.115, 0, 6));
            b.add(Z.makeBox(0.012, 0.012, 0.012, on === false ? mats.ledAmber : mats.ledGreen, 0.013, -0.075, 0), Z.makeBox(0.09, 0.008, 0.05, mats.galvSteel, 0.03, -0.045, 0));
        },
        /** リニアセンサー（磁石の輪で、シリンダーの伸びを0.01mm単位で測る） */
        linear: function (g, mats, at, dir, len) {
            const b = oriented(g, at, dir);
            b.add(Z.makePost(0.014, len, mats.galvSteel, 0, len / 2, 0, 10), Z.makePost(0.030, 0.10, mats.safetyOrange, 0, -0.05, 0, 14), Z.makePost(0.028, 0.030, mats.darkSteel, 0, len * 0.55, 0, 14));
            b.add(Z.makeBox(0.014, 0.014, 0.014, mats.ledGreen, 0.026, -0.05, 0), Z.makePost(0.009, 0.10, mats.hoseRubber, 0, -0.15, 0, 6));
        },
        /** エンコーダー（回転角） */
        encoder: function (g, mats, at, dir) {
            const b = oriented(g, at, dir);
            b.add(Z.makePost(0.048, 0.085, mats.darkSteel, 0, 0.042, 0, 18), Z.makePost(0.030, 0.012, mats.brass, 0, 0.091, 0, 14), Z.makeBox(0.030, 0.030, 0.040, mats.hoseRubber, 0.055, 0.042, 0), Z.makeBox(0.012, 0.012, 0.012, mats.ledGreen, 0.055, 0.064, 0));
        },
        /** 光電センサー（投光器と受光器の対。間を通る板やコイルを見つける） */
        photo: function (g, mats, a, b) {
            const d = V(b).sub(V(a)).normalize();
            [[a, 1], [b, -1]].forEach(function (p) {
                const q = oriented(g, p[0], d.clone().multiplyScalar(p[1]).toArray());
                q.add(Z.makeBox(0.055, 0.080, 0.080, mats.safetyYellow, 0, -0.04, 0), Z.makePost(0.018, 0.012, mats.glassPanel, 0, 0.006, 0, 12), Z.makeBox(0.014, 0.014, 0.014, mats.ledRed, 0.034, -0.05, 0));
            });
        },
        /** 圧力センサー（配管に付く） */
        pressure: function (g, mats, at) {
            g.add(Z.makePost(0.020, 0.09, mats.galvSteel, at[0], at[1] + 0.045, at[2], 10), Z.makePost(0.026, 0.045, mats.waterPipe, at[0], at[1] + 0.11, at[2], 12), Z.makeBox(0.014, 0.014, 0.014, mats.ledGreen, at[0] + 0.024, at[1] + 0.12, at[2]));
        }
    });

    const signs = {};
    function sign(text, bg, w, h) {
        const key = [text, bg, w, h].join('|');
        if (!signs[key]) signs[key] = Z.makeSignMaterial([text], bg, '#ffffff', w, h);
        return signs[key];
    }
    const SIGN_BG = Object.freeze({ high: '#b3261e', low: '#b46a00', lube: '#456b1f', air: '#1d7f95' });

    /**
     * ポンプユニット（油タンク・ポンプ・逆止弁・フィルター・クーラー・アキュムレーター）。
     * o = { kind, x, y(床), z, front(ポンプを置く側 ±1), pumps, accs, label }
     * 戻り値 { supply:[x,y,z], ret:[x,y,z] } は、吐出し口と戻り口の位置
     */
    function addPumpUnit(g, piping, mats, o) {
        const box = Z.makeBox;
        const post = Z.makePost;
        const xroll = Z.makeXRoll;
        const n = Math.max(1, o.pumps || 2);
        const s = 0.74;
        const W = n * 1.05 + 0.10;
        const f = o.front < 0 ? -1 : 1;
        const u = new THREE.Group();
        u.position.set(o.x, o.y, o.z);
        const body = o.kind === 'high' ? mats.frameTeal : mats.frameBlue;
        // 油受けパン・タンク
        u.add(box(W + 0.30, 0.10, 2.05, mats.darkSteel, 0, 0.05, f * 0.42), box(W, 0.86, 0.95, body, 0, 0.60, 0), box(W + 0.04, 0.03, 0.99, mats.galvSteel, 0, 1.045, 0));
        for (let i = 0; i <= n; i++) u.add(box(0.03, 0.84, 0.02, mats.darkSteel, -W / 2 + 0.05 + (W - 0.10) / n * i, 0.60, f * 0.482));
        // 油面計・給油口・点検ぶた
        u.add(box(0.05, 0.46, 0.03, mats.glassPanel, W / 2 - 0.16, 0.62, f * 0.49), post(0.05, 0.12, mats.safetyYellow, W / 2 - 0.20, 1.12, -f * 0.30, 14), xroll(0.17, 0.02, mats.galvSteel, -W / 2 - 0.008, 0.62, 0, 20));
        u.add(box(0.80, 0.26, 0.015, sign(o.label, SIGN_BG[o.kind], 0.80, 0.26), -W / 2 + 0.52, 0.80, f * 0.492));
        if (f < 0) u.children[u.children.length - 1].rotation.y = Math.PI;
        const hy = 1.62;
        const hz = f * 0.36;
        const Q = function (x, y, z) { return [o.x + x, o.y + y, o.z + z]; };
        for (let i = 0; i < n; i++) {
            const px = -W / 2 + 0.58 + i * 1.05;
            const p = Z.makePumpSet(s, mats, o.kind === 'high' ? mats.safetyOrange : mats.safetyYellow);
            p.position.set(px, 0.10, f * 0.98);
            u.add(p);
            const dx = px + 0.33 * s;
            piping.pipe('ret', [Q(dx + 0.10, 0.34, f * 0.48), Q(dx + 0.10, 0.34, f * 0.80)], 0.034);              // 吸込み
            piping.pipe(o.kind, [Q(dx, 0.62, f * 1.04), Q(dx, hy, f * 1.04), Q(dx, hy, hz)], 0.024);
            u.add(box(0.09, 0.13, 0.09, mats.galvSteel, dx, 1.02, f * 1.04), xroll(0.018, 0.10, mats.safetyYellow, dx + 0.08, 1.02, f * 1.04, 8));
            sensors.pressure(u, mats, [dx, hy + 0.01, f * 0.70]);
        }
        const accs = o.accs || 0;
        const xe = W / 2 + 0.26;
        piping.pipe(o.kind, [Q(-W / 2 + 0.30, hy, hz), Q(xe, hy, hz)], 0.034);
        // アキュムレーター（圧力をためて、急な動きに備える）
        for (let i = 0; i < accs; i++) {
            const ax = xe + 0.20 + i * 0.32;
            u.add(post(0.115, 1.10, o.kind === 'high' ? mats.firePipe : mats.safetyYellow, ax, 0.98, -f * 0.12, 18), new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 8), o.kind === 'high' ? mats.firePipe : mats.safetyYellow));
            u.children[u.children.length - 1].position.set(ax, 1.53, -f * 0.12);
            u.add(post(0.035, 0.14, mats.brass, ax, 1.69, -f * 0.12, 10), post(0.045, 0.30, mats.galvSteel, ax, 0.28, -f * 0.12, 10));
        }
        if (accs) {
            const w = accs * 0.32 + 0.10;
            u.add(box(w, 0.10, 0.36, mats.darkSteel, xe + 0.04 + accs * 0.16, 0.05, -f * 0.12), box(w, 0.05, 0.05, mats.structureSteel, xe + 0.04 + accs * 0.16, 1.20, -f * 0.25));
            piping.pipe(o.kind, [Q(xe, hy, hz), Q(xe, 0.22, hz), Q(xe + 0.06 + accs * 0.32, 0.22, hz)], 0.026);
        }
        // 戻り側：フィルター2本とオイルクーラー
        [0, 1].forEach(function (i) { u.add(post(0.075, 0.34, mats.waterPipe, -W / 2 + 0.24 + i * 0.22, 1.24, -f * 0.20, 16), post(0.085, 0.03, mats.galvSteel, -W / 2 + 0.24 + i * 0.22, 1.42, -f * 0.20, 16)); });
        const cl = Math.min(1.1, W - 0.75);
        u.add(xroll(0.10, cl, mats.galvSteel, W / 2 - cl / 2 - 0.12, 1.20, -f * 0.20, 20));
        [-1, 1].forEach(function (k) { u.add(xroll(0.125, 0.03, mats.darkSteel, W / 2 - cl / 2 - 0.12 + k * (cl / 2 - 0.05), 1.20, -f * 0.20, 20)); });
        const gg = Z.makePressureGauge(0.075, mats);
        gg.position.set(-W / 2 + 0.24, hy + 0.12, hz + f * 0.03);
        if (f < 0) gg.rotation.y = Math.PI;
        u.add(gg);
        g.add(u);
        return { supply: Q(xe, hy, hz), ret: Q(-W / 2 + 0.24, 1.44, -f * 0.20), width: W, x1: o.x + xe + (accs ? accs * 0.32 + 0.10 : 0), x0: o.x - W / 2 - 0.15 };
    }

    /**
     * 弁台。高圧はサーボ弁（電気信号で油の量を細かく変える）、低圧は電磁弁（開閉）。
     * o = { kind, x, y(床), z, front, n(弁の数), label }。戻り値 { in, ret, out:[[x,y,z], …] }
     */
    function addValveStand(g, piping, mats, o) {
        const box = Z.makeBox;
        const f = o.front < 0 ? -1 : 1;
        const n = Math.max(1, o.n || 4);
        const W = n * 0.17 + 0.16;
        const u = new THREE.Group();
        u.position.set(o.x, o.y, o.z);
        u.add(box(W + 0.14, 0.08, 0.50, mats.darkSteel, 0, 0.04, 0), box(W, 0.24, 0.20, mats.galvSteel, 0, 0.98, 0));
        [-1, 1].forEach(function (s) { u.add(box(0.07, 1.45, 0.07, mats.structureSteel, s * (W / 2 + 0.02), 0.77, 0)); });
        u.add(box(W + 0.10, 0.06, 0.06, mats.structureSteel, 0, 1.48, 0));
        const out = [];
        for (let i = 0; i < n; i++) {
            const x = -W / 2 + 0.165 + i * 0.17;
            if (o.kind === 'high') {
                u.add(box(0.125, 0.10, 0.17, mats.darkSteel, x, 1.15, f * 0.01), box(0.085, 0.085, 0.10, mats.frameTeal, x, 1.24, f * 0.01), Z.makeZRoll(0.018, 0.05, mats.brass, x, 1.15, f * 0.12, 8));
            } else {
                u.add(box(0.105, 0.09, 0.14, mats.frameBlue, x, 1.145, 0), Z.makeZRoll(0.034, 0.11, mats.safetyYellow, x, 1.145, 0.125, 12), Z.makeZRoll(0.034, 0.11, mats.safetyYellow, x, 1.145, -0.125, 12));
            }
            u.add(box(0.016, 0.016, 0.012, i % 3 ? mats.ledGreen : mats.ledAmber, x, 1.29 - (o.kind === 'high' ? 0 : 0.085), f * (o.kind === 'high' ? 0.064 : 0.076)));
            out.push([o.x + x, o.y + 0.98, o.z - f * 0.11]);
        }
        const gg = Z.makePressureGauge(0.06, mats);
        gg.position.set(W / 2 - 0.10, 1.60, f * 0.05);
        if (f < 0) gg.rotation.y = Math.PI;
        const sg = box(Math.min(W, 0.62), 0.18, 0.012, sign(o.label, SIGN_BG[o.kind], Math.min(W, 0.62), 0.18), 0, 0.62, f * 0.06);
        if (f < 0) sg.rotation.y = Math.PI;
        u.add(gg, sg);
        g.add(u);
        return { in: [o.x - W / 2, o.y + 1.04, o.z], ret: [o.x - W / 2, o.y + 0.92, o.z], out: out, width: W };
    }

    /** 空圧源（受圧タンク・フィルター・減圧弁・電磁弁）。戻り値は送り出し口 */
    function addAirUnit(g, piping, mats, o) {
        const box = Z.makeBox;
        const f = o.front < 0 ? -1 : 1;
        const u = new THREE.Group();
        u.position.set(o.x, o.y, o.z);
        const t = Z.makeVerticalTank(0.27, 1.15, mats.airPipe, mats);
        t.position.set(-0.42, 0, 0);
        u.add(t, box(0.78, 0.08, 0.40, mats.darkSteel, 0.36, 0.04, 0));
        [0.06, 0.66].forEach(function (x) { u.add(box(0.05, 1.20, 0.05, mats.structureSteel, x, 0.64, 0)); });
        u.add(box(0.66, 0.05, 0.06, mats.structureSteel, 0.36, 1.22, 0));
        [0.16, 0.30].forEach(function (x) { u.add(Z.makePost(0.038, 0.15, mats.glassPanel, x, 0.95, f * 0.05, 14), box(0.09, 0.08, 0.09, mats.galvSteel, x, 1.06, f * 0.05)); });
        for (let i = 0; i < 4; i++) u.add(box(0.045, 0.13, 0.10, mats.frameBlue, 0.42 + i * 0.055, 1.06, f * 0.05), box(0.012, 0.012, 0.010, mats.ledGreen, 0.42 + i * 0.055, 1.10, f * 0.104));
        const sg = box(0.52, 0.18, 0.012, sign(o.label || '計装空気 0.5 MPa', SIGN_BG.air, 0.52, 0.18), 0.36, 0.62, f * 0.035);
        if (f < 0) sg.rotation.y = Math.PI;
        u.add(sg);
        g.add(u);
        const at = [o.x + 0.66, o.y + 1.06, o.z + f * 0.05];
        piping.pipe('air', [[o.x - 0.42, o.y + 1.0, o.z + f * 0.27], [o.x - 0.42, o.y + 1.06, o.z + f * 0.32], [o.x + 0.10, o.y + 1.06, o.z + f * 0.32], [o.x + 0.12, o.y + 1.06, o.z + f * 0.05], at], 0.018);
        return at;
    }

    // ------------------------------------------------------------
    // 流れの表示
    // ------------------------------------------------------------
    function setFlowVisible(on) {
        flowOn = Boolean(on);
        flowMeshes.forEach(function (m) { m.visible = flowOn; });
        return flowOn;
    }
    /** 流れを進める。停止中は止まり、圧延中は速くなる */
    function update(dt, state) {
        if (!shared || !flowOn || !(dt > 0) || !isFinite(dt)) return;
        if (!state || !state.isPlaying) return;
        const tel = state.telemetry || {};
        const busy = Number(tel.rollingForceKn) > 0 || state.mode === 'roll_change' ? 1 : 0.55;
        const k = busy * Math.min(3, Math.max(0.25, Number(state.speedMultiplier) || 1));
        ORDER.forEach(function (n) {
            const t = shared[n].tex;
            t.offset.x = (t.offset.x - dt * KINDS[n].speed / KINDS[n].span * k) % 1;
        });
    }

    global.ZRM.fluidPower = Object.freeze({
        KINDS: KINDS,
        createPiping: createPiping,
        addCylinder: addCylinder,
        sensors: sensors,
        addPumpUnit: addPumpUnit,
        addValveStand: addValveStand,
        addAirUnit: addAirUnit,
        setFlowVisible: setFlowVisible,
        isFlowVisible: function () { return flowOn; },
        update: update,
        getFlowMeshes: function () { return flowMeshes.slice(); },
        getOffset: function (kind) { return shared && shared[kind] ? shared[kind].tex.offset.x : 0; }
    });
})(window);
