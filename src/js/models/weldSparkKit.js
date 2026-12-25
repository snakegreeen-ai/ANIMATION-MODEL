/**
 * V12 レーザー溶接の光と火花
 * 溶け込む点の強い光、上へ噴き出す金属蒸気、板の上で跳ねる火花の筋、赤く残る溶接線を描く。
 * 光の強さは急に点滅させず、細かくゆらす（まぶしい点滅を避けるため）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const N = 760;                          // 火花の本数の上限
    const RATE = 1100;                       // 1秒に出る本数
    const G = 9.8;

    let dotTex = null;
    function dotTexture() {
        if (dotTex) return dotTex;
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const q = c.getContext('2d');
        const r = q.createRadialGradient(64, 64, 0, 64, 64, 63);
        [[0, 1], [0.10, 0.95], [0.22, 0.42], [0.50, 0.10], [1, 0]].forEach(function (s) { r.addColorStop(s[0], 'rgba(255,255,255,' + s[1] + ')'); });
        q.fillStyle = r;
        q.fillRect(0, 0, 128, 128);
        dotTex = new THREE.CanvasTexture(c);
        return dotTex;
    }

    /**
     * o = { x, y(板の上面), headY(レーザーヘッドの下端), gapX(押え金具の間の半幅), halfW(板の半幅), floorY }
     * 戻り値の update(on, z, dt, z0) を毎コマ呼ぶ。z は溶接中の位置、z0 は溶接の始点
     */
    function createLaserWeld(o) {
        const group = new THREE.Group();
        const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false };
        const mark = function (m) { ['noPick', 'noShadow', 'noDim', 'noTint', 'selfLit', 'noCull'].forEach(function (f) { m.userData[f] = true; }); m.castShadow = false; m.frustumCulled = false; group.add(m); return m; };
        const spr = function (color, size) { const s = mark(new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ map: dotTexture(), color: color }, add)))); s.scale.set(size, size, 1); return s; };
        const core = spr(0xffffff, 0.34);
        const aura = spr(0x9fd0ff, 1.50);
        const warm = spr(0xffa040, 0.95);
        // 光路と、溶けた金属の蒸気（上向きの細い炎）
        const beam = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.004, 1, 10, 1, true), new THREE.MeshBasicMaterial(Object.assign({ color: 0xbfe0ff, opacity: 0.85 }, add))));
        const plume = mark(new THREE.Mesh(new THREE.ConeGeometry(0.050, 0.34, 14, 1, true), new THREE.MeshBasicMaterial(Object.assign({ color: 0xcfe4ff, opacity: 0.45, side: THREE.DoubleSide }, add))));
        // 溶接線：先端は白熱、後ろほど暗い赤
        const bead = mark(new THREE.Mesh(new THREE.PlaneGeometry(0.030, 1, 1, 12), new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true, side: THREE.DoubleSide }, add))));
        bead.rotation.x = -Math.PI / 2;
        const bc = new Float32Array(bead.geometry.attributes.position.count * 3);
        for (let i = 0; i < bc.length / 3; i++) {
            const k = Math.max(0, 1 - bead.geometry.attributes.uv.getY(i));       // 1=先端
            const e = Math.pow(k, 2.2);
            bc[i * 3] = 0.35 + 0.65 * e; bc[i * 3 + 1] = 0.85 * e * e; bc[i * 3 + 2] = 0.6 * Math.pow(e, 4);
        }
        bead.geometry.setAttribute('color', new THREE.BufferAttribute(bc, 3));

        // 火花：1本を細い帯1枚で描く。帯は常にカメラの方を向ける
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(N * 12);
        const col = new Float32Array(N * 12);
        const idx = [];
        for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
        geo.setIndex(idx);
        const sparks = mark(new THREE.Mesh(geo, new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true, side: THREE.DoubleSide }, add))));
        const eye = new THREE.Vector3(o.x, o.y + 2, 6);
        sparks.onBeforeRender = function (r, s, camera) { eye.setFromMatrixPosition(camera.matrixWorld); };

        const P = new Float32Array(N * 3);
        const V = new Float32Array(N * 3);
        const life = new Float32Array(N);
        const span = new Float32Array(N);
        let next = 0;
        let carry = 0;
        let clock = 0;
        let active = false;
        let glowZ = 0;
        let glow = 0;

        function spawn(z) {
            const i = next;
            next = (next + 1) % N;
            const a = Math.random() * Math.PI * 2;
            const up = 1.6 + Math.random() * 3.6;
            const out = 0.5 + Math.random() * 2.3;
            P[i * 3] = o.x; P[i * 3 + 1] = o.y + 0.012; P[i * 3 + 2] = z;
            V[i * 3] = Math.cos(a) * out * 0.75;
            V[i * 3 + 1] = up;
            V[i * 3 + 2] = Math.sin(a) * out + 0.9;             // 開いている操作側へ多めに飛ぶ
            span[i] = life[i] = 0.30 + Math.random() * 0.75;
        }
        function advance(dt, z, emit) {
            if (emit) {
                carry += RATE * dt;
                while (carry >= 1) { spawn(z); carry -= 1; }
            }
            for (let i = 0; i < N; i++) {
                if (!(life[i] > 0)) continue;
                life[i] -= dt;
                const j = i * 3;
                V[j + 1] -= G * dt;
                P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
                const onPlate = Math.abs(P[j] - o.x) < o.gapX && Math.abs(P[j + 2]) < o.halfW;
                const floor = onPlate ? o.y + 0.006 : o.floorY + 0.006;
                if (P[j + 1] < floor && V[j + 1] < 0) { P[j + 1] = floor; V[j + 1] *= -0.42; V[j] *= 0.7; V[j + 2] *= 0.7; }
                // 押え金具より外へは、金具の上を越えたものだけが飛ぶ
                if (P[j + 1] < o.y + 0.17 && Math.abs(P[j] - o.x) > o.gapX && Math.abs(P[j + 2]) < o.halfW + 0.15) life[i] = 0;
            }
        }
        const dir = new THREE.Vector3();
        const view = new THREE.Vector3();
        const side = new THREE.Vector3();
        function write() {
            for (let i = 0; i < N; i++) {
                const j = i * 3;
                const q = i * 12;
                if (!(life[i] > 0)) { for (let k = 0; k < 12; k++) pos[q + k] = col[q + k] = 0; continue; }
                dir.set(V[j], V[j + 1], V[j + 2]);
                const sp = dir.length();
                const len = Math.min(0.26, 0.024 + sp * 0.034);
                dir.multiplyScalar(len / Math.max(0.01, sp));
                view.set(eye.x - P[j], eye.y - P[j + 1], eye.z - P[j + 2]);
                // 遠くから見ても消えないよう、離れるほど帯を太くする
                const w = Math.min(0.020, 0.0034 + view.length() * 0.0010);
                side.crossVectors(dir, view).normalize().multiplyScalar(w);
                const k = life[i] / span[i];
                const c = [1.0, 0.24 + 0.58 * k, 0.03 + 0.50 * k * k * k * k];
                const f = Math.min(1, k * 2.2);
                [[0, 1], [0, -1], [1, 1], [1, -1]].forEach(function (s, n) {
                    for (let a = 0; a < 3; a++) {
                        pos[q + n * 3 + a] = P[j + a] - dir.getComponent(a) * s[0] + side.getComponent(a) * s[1];
                        col[q + n * 3 + a] = s[0] ? c[a] * f * 0.12 : c[a] * f;
                    }
                });
            }
            geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
        }
        function clear() { life.fill(0); carry = 0; glow = 0; }

        function update(on, z, dt, z0) {
            const zz = typeof z === 'number' && isFinite(z) ? z : 0;
            const step = typeof dt === 'number' && isFinite(dt) && dt > 0 ? Math.min(0.1, dt) : 0;
            const run = Boolean(on);
            if (run && !active) { clear(); for (let i = 0; i < 12; i++) advance(0.03, zz, true); }     // 途中から見ても火花がある状態にする
            active = run;
            if (!run && step === 0) clear();      // 停止中の工程移動・リセットでは、飛んでいる途中の火花も消す
            clock += step;
            for (let r = step; r > 1e-6; r -= 0.02) advance(Math.min(0.02, r), zz, run);
            const alive = run || life.some(function (v) { return v > 0; });
            group.visible = alive;
            if (!alive) { glow = 0; return; }
            write();
            const q = 0.92 + 0.05 * Math.sin(clock * 23) + 0.03 * Math.sin(clock * 41);
            [core, aura, warm, beam, plume, bead].forEach(function (m) { m.visible = run; });
            glow = run ? q : 0;
            glowZ = zz;
            if (!run) return;
            core.position.set(o.x, o.y + 0.015, zz);
            aura.position.set(o.x, o.y + 0.05, zz);
            warm.position.set(o.x, o.y + 0.06, zz);
            aura.scale.setScalar(1.50 * q);
            warm.scale.setScalar(0.95 * q);
            const h = Math.max(0.05, o.headY - o.y);
            beam.position.set(o.x, o.y + h / 2, zz);
            beam.scale.y = h;
            plume.position.set(o.x, o.y + 0.17, zz);
            plume.scale.set(q, 0.9 + 0.12 * Math.sin(clock * 17), q);
            const from = typeof z0 === 'number' && isFinite(z0) ? z0 : zz;
            const len = Math.min(0.55, Math.max(0.01, zz - from));
            bead.position.set(o.x, o.y + 0.004, zz - len / 2);
            bead.scale.y = len;
        }
        group.visible = false;
        return {
            group: group, update: update,
            /** 周囲を照らす光 [x, y, z, 強さ]。溶接していない時は null */
            getLight: function () { return glow > 0 ? [o.x, o.y + 0.55, glowZ + 0.35, 5.2 * glow] : null; },
            getSparkCount: function () { let n = 0; for (let i = 0; i < N; i++) if (life[i] > 0) n += 1; return n; }
        };
    }

    Z.createLaserWeld = createLaserWeld;
})(window);
