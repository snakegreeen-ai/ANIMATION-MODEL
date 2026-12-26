/**
 * V15 水煙・湯気。1か所の湯気を点の集まり1つ（描画命令1回）で描く
 * 位置はすべて時計の値から決めるので、止めれば止まり、同じ時刻なら同じ形になる
 * 軽量・極低画質では出さない（renderQuality.js が setMistEnabled を呼ぶ）
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    let enabled = true;
    const listeners = [];

    const VERT = [
        'attribute vec4 aSeed;',            // x:位相 y,z:横のずれ w:大きさのばらつき
        'uniform float uTime, uLife, uRise, uSize0, uSize1, uH, uX0, uX1, uAlpha;',
        'uniform vec3 uDrift, uSpread;',
        'varying float vA;',
        'void main() {',
        '  float t = fract(uTime / uLife + aSeed.x);',
        '  vec3 p = position;',
        '  float inside = step(uX0, p.x) * step(p.x, uX1);',
        '  float s = t * (0.7 + 0.6 * aSeed.w);',
        '  p += uDrift * s + vec3(aSeed.y - 0.5, 0.0, aSeed.z - 0.5) * uSpread * (0.2 + t);',
        '  p.y += uRise * s + 0.10 * uRise * sin(6.2832 * (t + aSeed.y));',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float size = mix(uSize0, uSize1, t) * (0.7 + 0.6 * aSeed.w);',
        '  gl_PointSize = min(420.0, size * projectionMatrix[1][1] * uH * 0.5 / max(0.1, -mv.z));',
        // 目の前に来た粒は薄くして、画面を覆わないようにする
        '  vA = uAlpha * inside * min(1.0, t * 5.0) * (1.0 - t) * (1.0 - t * 0.4) * smoothstep(0.6, 3.0, -mv.z);',
        '}'
    ].join('\n');
    const FRAG = [
        'uniform vec3 uColor;',
        'varying float vA;',
        'void main() {',
        '  vec2 q = gl_PointCoord * 2.0 - 1.0;',
        '  float r = dot(q, q);',
        '  if (r > 1.0 || vA < 0.004) discard;',
        '  float k = (1.0 - r) * (1.0 - r);',
        '  gl_FragColor = vec4(uColor, vA * k);',
        '  #include <encodings_fragment>',
        '}'
    ].join('\n');

    function rnd(i, k) { const v = Math.sin((i + 1) * k) * 43758.5453; return v - Math.floor(v); }

    /**
     * o: { area:[幅x, 高さy, 奥行z] 湧き出す範囲, n:粒の数, rise:上昇量, drift:[x,y,z] 流れる向き, spread:[x,z] 横の広がり, size0, size1, life:秒, opacity, color }
     * 戻り値: { group, set(strength 0〜1, clock 秒, x0, x1) }。x0・x1 は湧き出す範囲（親の座標、省略可）
     */
    function createMist(o) {
        const n = Math.max(1, Math.min(600, Math.round(Number(o.n) || 60)));
        const a = o.area || [1, 0.2, 1];
        const pos = new Float32Array(n * 3);
        const seed = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
            pos[i * 3] = (rnd(i, 12.9898) - 0.5) * a[0];
            pos[i * 3 + 1] = (rnd(i, 45.164) - 0.5) * a[1];
            pos[i * 3 + 2] = (rnd(i, 78.233) - 0.5) * a[2];
            seed.set([i / n, rnd(i, 37.719), rnd(i, 94.673), rnd(i, 23.417)], i * 4);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
        const sp = o.spread || [0.5, 0.5];
        const d = o.drift || [0, 0, 0];
        const u = {
            uTime: { value: 0 }, uLife: { value: o.life || 3 }, uRise: { value: o.rise === undefined ? 2 : o.rise },
            uSize0: { value: o.size0 || 0.3 }, uSize1: { value: o.size1 || 1.4 }, uH: { value: 800 }, uX0: { value: -1e6 }, uX1: { value: 1e6 },
            uAlpha: { value: 0 }, uDrift: { value: new THREE.Vector3(d[0], d[1], d[2]) }, uSpread: { value: new THREE.Vector3(sp[0], 0, sp[1]) },
            uColor: { value: new THREE.Color(o.color === undefined ? 0xf2f5f7 : o.color) }
        };
        const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
        const pts = new THREE.Points(geo, mat);
        pts.frustumCulled = false;
        pts.castShadow = false;
        pts.renderOrder = 4;
        pts.userData.noPick = pts.userData.noShadow = pts.userData.noDim = pts.userData.noTint = pts.userData.noCull = true;
        pts.raycast = function () {};
        const buf = new THREE.Vector2();
        pts.onBeforeRender = function (renderer) { u.uH.value = renderer.getDrawingBufferSize(buf).y; };
        const g = new THREE.Group();
        g.add(pts);
        g.visible = false;
        let want = 0;
        const show = function () { g.visible = enabled && want > 0.01; };
        listeners.push(show);
        return {
            group: g,
            set: function (strength, clock, x0, x1) {
                want = Z.clamp01(typeof strength === 'number' && isFinite(strength) ? strength : 0);
                show();
                if (!g.visible) return;
                u.uAlpha.value = want * (o.opacity || 0.3);
                u.uTime.value = typeof clock === 'number' && isFinite(clock) ? clock % 3600 : 0;
                u.uX0.value = typeof x0 === 'number' && isFinite(x0) ? x0 - g.position.x : -1e6;
                u.uX1.value = typeof x1 === 'number' && isFinite(x1) ? x1 - g.position.x : 1e6;
            }
        };
    }

    Z.createMist = createMist;
    /** 水煙を出すかどうか（画質の切替から呼ぶ） */
    Z.setMistEnabled = function (flag) { enabled = Boolean(flag); listeners.forEach(function (f) { f(); }); };
    Z.isMistEnabled = function () { return enabled; };
})(window);
