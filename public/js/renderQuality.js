/**
 * V5 画質切替・描画パイプライン
 * ・極低画質：影なし・粗い解像度・毎秒30コマまで。描画装置を休ませ、止まりにくくする
 * ・軽量 / 標準：画面へ直接描画（MSAA）
 * ・高画質：深度から陰影の溜まり（SSAO）を計算して合成
 * ・視点を動かす間は、コマ数が足りない時だけ影・小部品を軽くし、止めると元に戻す
 *   （解像度は変えない。描画先の作り直しで一瞬止まり、画面が黒くなる原因になるため）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // 軽い順に並べる（自動で下げる時は、この順に1段ずつ下げる）。maxFps: 0 は制限なし
    const PRESETS = {
        minimal: { label: '極低画質', minPartPx: 14, pixelRatio: 0.7, shadowSize: 512, shadowEvery: 60, shadows: false, maxFps: 30, weather: 0, mist: false, ssao: false },
        low: { label: '軽量', minPartPx: 5, pixelRatio: 1, shadowSize: 1024, shadowEvery: 3, shadows: true, maxFps: 0, weather: 0, mist: false, ssao: false },
        standard: { label: '標準', minPartPx: 3, pixelRatio: 1.5, shadowSize: 2048, shadowEvery: 2, shadows: true, maxFps: 0, weather: 1, mist: true, ssao: false },
        high: { label: '高画質', minPartPx: 0, pixelRatio: 2, shadowSize: 4096, shadowEvery: 1, shadows: true, maxFps: 0, weather: 1, mist: true, ssao: true }
    };
    const ORDER = Object.freeze(Object.keys(PRESETS));
    const DEFAULT_QUALITY = 'standard';
    const STORAGE_KEY = 'zrm.renderQuality';
    const SAFE_KEY = 'zrm.renderQuality.safe';      // 画面が止まった後に自動で下げた画質。利用者が選び直すまで引き継ぐ
    const LITE = Object.freeze({ slowSec: 0.021, frames: 8, minPartPx: 6 });   // slowSec: 毎秒約48コマを下回る時間

    function isValidQuality(q) {
        return typeof q === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, q);
    }

    /** 開いた時の画質。前に自動で下げていて、選んだ画質より軽ければ、そちらを使う（safe=true） */
    function loadSavedQuality() {
        try {
            const q = global.localStorage.getItem(STORAGE_KEY);
            const s = global.localStorage.getItem(SAFE_KEY);
            const chosen = isValidQuality(q) ? q : DEFAULT_QUALITY;
            const safe = isValidQuality(s) && ORDER.indexOf(s) < ORDER.indexOf(chosen);
            return { quality: safe ? s : chosen, safe: safe };
        } catch (e) {
            return { quality: DEFAULT_QUALITY, safe: false }; // 保存領域が使えない環境では既定値
        }
    }

    function saveSafe(q) {
        try {
            if (q === null) global.localStorage.removeItem(SAFE_KEY);
            else global.localStorage.setItem(SAFE_KEY, q);
        } catch (e) {
            // 保存できなくても、今の画面では下げた画質で動く
        }
    }

    function saveQuality(q) {
        try {
            global.localStorage.setItem(STORAGE_KEY, q);
        } catch (e) {
            // 保存できなくても描画には影響しない
        }
    }

    const QUAD_VERT = [
        'varying vec2 vUv;',
        'void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
    ].join('\n');

    const DEPTH_UTIL = [
        'uniform sampler2D tDepth;',
        'uniform vec2 uNearFar;',
        'uniform vec4 uProj;', // P00, P11, P20, P21
        'float viewZ(vec2 uv) {',
        '  float d = texture2D(tDepth, uv).x;',
        '  return (uNearFar.x * uNearFar.y) / ((uNearFar.y - uNearFar.x) * d - uNearFar.y);',
        '}',
        'vec3 viewPos(vec2 uv) {',
        '  float z = viewZ(uv);',
        '  vec2 ndc = uv * 2.0 - 1.0;',
        '  return vec3((ndc + uProj.zw) * -z / uProj.xy, z);',
        '}'
    ].join('\n');

    const AO_FRAG = DEPTH_UTIL + [
        '',
        'varying vec2 vUv;',
        'uniform vec2 uTexel;',
        'uniform float uRadius;',
        'float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }',
        'void main() {',
        '  if (texture2D(tDepth, vUv).x > 0.99995) { gl_FragColor = vec4(1.0); return; }',
        '  vec3 p = viewPos(vUv);',
        '  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p;',
        '  vec3 l = p - viewPos(vUv - vec2(uTexel.x, 0.0));',
        '  vec3 t = viewPos(vUv + vec2(0.0, uTexel.y)) - p;',
        '  vec3 b = p - viewPos(vUv - vec2(0.0, uTexel.y));',
        '  vec3 dx = abs(r.z) < abs(l.z) ? r : l;',
        '  vec3 dy = abs(t.z) < abs(b.z) ? t : b;',
        '  vec3 n = normalize(cross(dx, dy));',
        '  float rad = uRadius * uProj.y * 0.5 / -p.z;',
        '  rad = clamp(rad, uTexel.y * 3.0, 0.16);',
        '  float aspect = uTexel.x / uTexel.y;',
        '  float phi = hash(gl_FragCoord.xy) * 6.2831853;',
        '  float occ = 0.0;',
        '  for (int i = 0; i < 14; i++) {',
        '    float k = (float(i) + 0.5) / 14.0;',
        '    float a = phi + float(i) * 2.3999632;',
        '    vec2 o = vec2(cos(a) * aspect, sin(a)) * rad * sqrt(k);',
        '    vec3 v = viewPos(vUv + o) - p;',
        '    float d2 = dot(v, v);',
        '    float f = max(0.0, 1.0 - d2 / (uRadius * uRadius));',
        '    occ += f * max(0.0, dot(v, n) - 0.012 - 0.0012 * -p.z) / sqrt(d2 + 0.0004);',
        '  }',
        '  float ao = clamp(1.0 - occ * 2.4 / 14.0, 0.0, 1.0);',
        '  gl_FragColor = vec4(vec3(ao), 1.0);',
        '}'
    ].join('\n');

    const COMPOSITE_FRAG = DEPTH_UTIL + [
        '',
        'varying vec2 vUv;',
        'uniform sampler2D tColor;',
        'uniform sampler2D tAo;',
        'uniform vec2 uTexel;',
        'void main() {',
        '  vec4 col = texture2D(tColor, vUv);',
        '  float z0 = viewZ(vUv);',
        '  float sum = 0.0; float wsum = 0.0;',
        // 奥行きの近い画素だけで平均し、輪郭のにじみを防ぐ
        '  for (int y = -2; y <= 2; y++) {',
        '    for (int x = -2; x <= 2; x++) {',
        '      vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;',
        '      float w = exp(-abs(viewZ(uv) - z0) * 9.0 / (1.0 + 0.08 * -z0));',
        '      sum += texture2D(tAo, uv).r * w; wsum += w;',
        '    }',
        '  }',
        '  float ao = sum / max(wsum, 0.0001);',
        '  gl_FragColor = vec4(col.rgb * mix(1.0, ao, 0.92), 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <encodings_fragment>',
        '}'
    ].join('\n');

    function createRenderPipeline(renderer, scene, camera, onQualityApplied) {
        const saved = loadSavedQuality();
        let quality = saved.quality;
        let temporary = saved.safe;   // 負荷を避けるために一時的に下げているか（利用者が選んだ設定は書き換えない）
        let targets = null;
        let ssaoFailed = false;
        const size = new THREE.Vector2();
        const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const quadScene = new THREE.Scene();
        const depthUniforms = {
            tDepth: { value: null },
            uNearFar: { value: new THREE.Vector2(camera.near, camera.far) },
            uProj: { value: new THREE.Vector4(1, 1, 0, 0) }
        };
        const aoMat = new THREE.ShaderMaterial({
            vertexShader: QUAD_VERT,
            fragmentShader: AO_FRAG,
            uniforms: Object.assign({ uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.55 } }, depthUniforms),
            depthTest: false,
            depthWrite: false,
            toneMapped: false
        });
        const compMat = new THREE.ShaderMaterial({
            vertexShader: QUAD_VERT,
            fragmentShader: COMPOSITE_FRAG,
            uniforms: Object.assign({
                tColor: { value: null }, tAo: { value: null }, uTexel: { value: new THREE.Vector2() }
            }, depthUniforms),
            depthTest: false,
            depthWrite: false
        });
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), aoMat);
        quad.frustumCulled = false;
        quadScene.add(quad);

        function disposeTargets() {
            if (!targets) return;
            targets.color.depthTexture.dispose();
            targets.color.dispose();
            targets.ao.dispose();
            targets = null;
        }

        function ensureTargets() {
            renderer.getDrawingBufferSize(size);
            const w = Math.max(2, Math.floor(size.x));
            const h = Math.max(2, Math.floor(size.y));
            if (targets && targets.w === w && targets.h === h) return;
            disposeTargets();
            const color = new THREE.WebGLRenderTarget(w, h, {
                type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: 4,
                minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
            });
            color.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
            const ao = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { depthBuffer: false });
            targets = { color: color, ao: ao, w: w, h: h };
        }

        function renderWithSsao() {
            ensureTargets();
            const e = camera.projectionMatrix.elements;
            depthUniforms.uProj.value.set(e[0], e[5], e[8], e[9]);
            depthUniforms.uNearFar.value.set(camera.near, camera.far);
            depthUniforms.tDepth.value = targets.color.depthTexture;

            // 色調補正の二重適用を防ぐため、シーン描画中は無効化し合成時に1回だけ行う
            const tone = renderer.toneMapping;
            renderer.toneMapping = THREE.NoToneMapping;
            try {
                renderer.setRenderTarget(targets.color);
                renderer.render(scene, camera);
            } finally {
                renderer.toneMapping = tone;
            }

            quad.material = aoMat;
            aoMat.uniforms.uTexel.value.set(1 / targets.w, 1 / targets.h);
            renderer.setRenderTarget(targets.ao);
            renderer.render(quadScene, quadCam);

            quad.material = compMat;
            compMat.uniforms.tColor.value = targets.color.texture;
            compMat.uniforms.tAo.value = targets.ao.texture;
            compMat.uniforms.uTexel.value.set(2 / targets.w, 2 / targets.h);
            renderer.setRenderTarget(null);
            renderer.render(quadScene, quadCam);
        }

        function supportsSsao() {
            return renderer.capabilities.isWebGL2 && Boolean(renderer.extensions.get('EXT_color_buffer_float'));
        }

        function render() {
            if (PRESETS[quality].ssao && !ssaoFailed && supportsSsao()) {
                try {
                    renderWithSsao();
                    return;
                } catch (e) {
                    ssaoFailed = true; // 以降は通常描画へ切替（描画停止を防ぐ）
                    renderer.setRenderTarget(null);
                    disposeTargets();
                }
            }
            renderer.render(scene, camera);
        }

        let lite = false;        // 視点を動かす間だけ軽くしているか
        let slow = 0;
        function applyPixelRatio() {
            const want = Math.min(global.devicePixelRatio || 1, PRESETS[quality].pixelRatio);
            if (renderer.getPixelRatio() !== want) renderer.setPixelRatio(want);     // 同じ値なら描画先を作り直さない
        }
        /** 毎コマ呼ぶ。軽くした状態から戻った時だけ true */
        function trackMotion(dt, moving) {
            if (!moving) {
                slow = 0;
                if (!lite) return false;
                lite = false;
                return true;
            }
            if (lite || !(dt > 0)) return false;
            slow = dt > LITE.slowSec ? slow + 1 : Math.max(0, slow - 1);
            if (slow >= LITE.frames) lite = true;
            return false;
        }

        function applyQuality() {
            const p = PRESETS[quality];
            lite = false;
            slow = 0;
            applyPixelRatio();
            if (global.ZRM.setMistEnabled) global.ZRM.setMistEnabled(p.mist);     // 水煙は標準以上だけ
            if (global.ZRM.setWeatherStrength) global.ZRM.setWeatherStrength(p.weather);
            if (!p.ssao) disposeTargets();
            if (typeof onQualityApplied === 'function') onQualityApplied(p);
        }

        /** keepSaved=true なら、保存してある利用者の設定を残したまま一時的に変える */
        function setQuality(q, keepSaved) {
            if (!isValidQuality(q)) return false;
            quality = q;
            temporary = keepSaved === true;
            if (!temporary) { saveQuality(q); saveSafe(null); }
            applyQuality();
            return true;
        }
        /** 画面が止まった後に、画質を1段下げる。次に開いた時も引き継ぐ。既に最も軽い時は false */
        function lowerQuality() {
            const i = ORDER.indexOf(quality);
            if (i <= 0 || !setQuality(ORDER[i - 1], true)) return false;
            saveSafe(quality);
            return true;
        }
        /** 描画装置の停止から戻った後に、失われた描画先を作り直す */
        function restore() {
            ssaoFailed = false;
            disposeTargets();
            applyQuality();
        }

        const isSsaoActive = function () { return PRESETS[quality].ssao && !ssaoFailed && supportsSsao(); };

        return {
            render: render,
            applyQuality: applyQuality,
            setQuality: setQuality,
            lowerQuality: lowerQuality,
            restore: restore,
            trackMotion: trackMotion,
            isLite: function () { return lite; },
            getMinPartPx: function () { return lite ? Math.max(PRESETS[quality].minPartPx, LITE.minPartPx) : PRESETS[quality].minPartPx; },
            isTemporary: function () { return temporary; },
            getQuality: function () { return quality; },
            getPreset: function () { return PRESETS[quality]; },
            /** 今の画質の描き方。key が同じ画質どうしは、同じ描画プログラムを使う */
            getForm: function () { const s = !isSsaoActive(); return { key: (s ? 'screen' : 'buffer') + (PRESETS[quality].shadows ? '+shadow' : ''), screen: s }; },
            isSsaoActive: isSsaoActive
        };
    }

    global.ZRM.RENDER_QUALITY_PRESETS = PRESETS;
    global.ZRM.createRenderPipeline = createRenderPipeline;
})(window);
