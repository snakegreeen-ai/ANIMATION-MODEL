/**
 * V5 リアル質感レイヤー
 * ・昼間工場の環境反射マップ
 * ・塗装色の実機寄せ、実寸スケールの表面テクスチャ
 * ・汚れ／塗装剥がれ／床の油染みを加えるシェーダー拡張（画質設定で切替）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // 全マテリアルで共有する汚れ強度（軽量モードでは 0）
    const weatherUniform = { value: 1.0 };
    let noiseTexture = null;

    function createRandom(seedInit) {
        let seed = seedInit;
        return function () {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        };
    }

    /** 継ぎ目なく繰り返せる多重ノイズ（R=大, G=中, B=細） */
    function getNoiseTexture() {
        if (noiseTexture) return noiseTexture;
        const size = 256;
        const data = new Uint8Array(size * size * 4);
        const rand = createRandom(90210);
        function octave(cells) {
            const grid = [];
            for (let i = 0; i < cells * cells; i++) grid.push(rand());
            return function (x, y) {
                const gx = (x / size) * cells;
                const gy = (y / size) * cells;
                const x0 = Math.floor(gx); const y0 = Math.floor(gy);
                let fx = gx - x0; let fy = gy - y0;
                fx = fx * fx * (3 - 2 * fx);
                fy = fy * fy * (3 - 2 * fy);
                const x1 = (x0 + 1) % cells; const y1 = (y0 + 1) % cells;
                const a = grid[y0 * cells + x0]; const b = grid[y0 * cells + x1];
                const c = grid[y1 * cells + x0]; const d = grid[y1 * cells + x1];
                return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
            };
        }
        const layers = [[4, 8, 16], [16, 32, 64], [64, 128, 256]].map(function (set) {
            return set.map(octave);
        });
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const i = (y * size + x) * 4;
                for (let c = 0; c < 3; c++) {
                    const l = layers[c];
                    data[i + c] = Math.round(255 * (l[0](x, y) * 0.55 + l[1](x, y) * 0.3 + l[2](x, y) * 0.15));
                }
                data[i + 3] = 255;
            }
        }
        noiseTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
        noiseTexture.wrapS = noiseTexture.wrapT = THREE.RepeatWrapping;
        noiseTexture.magFilter = THREE.LinearFilter;
        noiseTexture.minFilter = THREE.LinearMipmapLinearFilter;
        noiseTexture.generateMipmaps = true;
        noiseTexture.needsUpdate = true;
        return noiseTexture;
    }

    const VERT_HEAD = [
        'attribute vec3 aBox;',
        'varying vec3 vWxPos;',
        'varying vec3 vWxBox;',
        'varying vec3 vWxWorld;'
    ].join('\n');

    const VERT_BODY = [
        '#include <begin_vertex>',
        'vWxPos = position;',
        'vWxBox = aBox;',
        'vWxWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    ].join('\n');

    const FRAG_HEAD = [
        'uniform sampler2D uWxNoise;',
        'uniform float uWxOn;',
        'uniform vec3 uWxParam;', // x=汚れ量, y=剥がれ量, z=粗さ変化量
        'varying vec3 vWxPos;',
        'varying vec3 vWxBox;',
        'varying vec3 vWxWorld;',
        'float wxRough = 0.0;',
        'float wxMetal = 0.0;'
    ].join('\n');

    // 塗装・鋼材用：ムラ、床付近の埃、角の塗装剥がれ
    const FRAG_PAINT = [
        '#include <color_fragment>',
        'if (uWxOn > 0.01) {',
        '  vec3 p = vWxPos;',
        '  vec4 nA = texture2D(uWxNoise, vec2(p.x + p.z * 0.71, p.y + p.z * 0.37) * 0.21);',
        '  vec4 nB = texture2D(uWxNoise, vec2(p.z - p.x * 0.43, p.y * 0.35 + p.x * 0.61) * 0.93);',
        '  float mott = nA.g * 0.6 + nB.r * 0.4;',
        '  float dirt = smoothstep(0.48, 0.78, nA.r * 0.55 + nB.g * 0.45);',
        '  float low = (1.0 - smoothstep(0.0, 0.7, abs(vWxWorld.y))) * 0.5;',
        '  float k = clamp(dirt * 0.7 + low * nB.g, 0.0, 1.0) * uWxParam.x * uWxOn;',
        '  diffuseColor.rgb *= mix(1.0, 0.86 + mott * 0.26, uWxOn);',
        '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.38, 0.33) + vec3(0.012, 0.010, 0.008), k);',
        '  wxRough = ((nB.g - 0.5) * 0.7 + k * 0.35) * uWxParam.z * uWxOn;',
        '  vec3 b = abs(vWxBox);',
        '  float bl = length(vWxBox);',
        '  if (bl > 0.3) {',
        '    b /= bl;',
        '    float edge = smoothstep(0.06, 0.26, 1.0 - max(b.x, max(b.y, b.z)));',
        '    float chip = smoothstep(0.50, 0.60, nB.g * 0.6 + nB.b * 0.4 + edge * 0.10) * edge * uWxParam.y * uWxOn;',
        '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.28), chip);',
        '    wxMetal = chip * 0.75;',
        '  }',
        '}'
    ].join('\n');

    // 床用：打設ムラ、油染み、タイヤ跡（ワールド座標で繰り返しを崩す）
    const FRAG_FLOOR = [
        '#include <color_fragment>',
        'if (uWxOn > 0.01) {',
        '  vec2 q = vWxWorld.xz;',
        '  vec4 nA = texture2D(uWxNoise, q * 0.017 + 0.31);',
        '  vec4 nB = texture2D(uWxNoise, q.yx * 0.11 + nA.rg * 0.12);',
        '  vec4 nC = texture2D(uWxNoise, q * vec2(0.045, 0.62) + 0.17);',
        '  float tone = 0.80 + nA.r * 0.26 + nB.r * 0.12;',
        '  float oil = smoothstep(0.62, 0.80, nA.g * 0.55 + nB.r * 0.50) * uWxParam.x;',
        '  float scuff = smoothstep(0.58, 0.80, nC.g) * 0.16 * uWxParam.x;',
        '  diffuseColor.rgb *= mix(1.0, tone * (1.0 - scuff), uWxOn);',
        '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.43, 0.40), oil * 0.75 * uWxOn);',
        '  wxRough = ((nB.g - 0.5) * 0.35 - oil * 0.30) * uWxParam.z * uWxOn;',
        '}'
    ].join('\n');

    /**
     * 標準マテリアルに汚れ表現を付与する。clone() しても引き継がれる。
     */
    function applyWeathering(mat, opts) {
        if (!mat || !mat.isMeshStandardMaterial) return mat;
        const o = opts || {};
        const kind = o.kind === 'floor' ? 'floor' : 'paint';
        const param = new THREE.Vector3(
            o.dirt === undefined ? 0.6 : o.dirt,
            o.wear === undefined ? 0.6 : o.wear,
            o.rough === undefined ? 0.4 : o.rough
        );
        mat.onBeforeCompile = function (shader) {
            shader.uniforms.uWxNoise = { value: getNoiseTexture() };
            shader.uniforms.uWxOn = weatherUniform;
            shader.uniforms.uWxParam = { value: param };
            shader.vertexShader = VERT_HEAD + '\n' + shader.vertexShader
                .replace('#include <begin_vertex>', VERT_BODY);
            shader.fragmentShader = FRAG_HEAD + '\n' + shader.fragmentShader
                .replace('#include <color_fragment>', kind === 'floor' ? FRAG_FLOOR : FRAG_PAINT)
                .replace('#include <roughnessmap_fragment>',
                    '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + wxRough, 0.05, 1.0);')
                .replace('#include <metalnessmap_fragment>',
                    '#include <metalnessmap_fragment>\nmetalnessFactor = clamp(metalnessFactor + wxMetal, 0.0, 1.0);');
        };
        mat.customProgramCacheKey = function () { return 'zrm-wx-' + kind; };
        const proto = Object.getPrototypeOf(mat);
        mat.clone = function () {
            return applyWeathering(proto.clone.call(this), { kind: kind, dirt: param.x, wear: param.y, rough: param.z });
        };
        return mat;
    }

    function setWeatherStrength(val) {
        const n = Number(val);
        weatherUniform.value = isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
    }

    /** 昼間の工場内部を模した環境反射マップ（天窓・側窓・明るい床） */
    function buildProceduralEnvMap(renderer) {
        if (!renderer || !THREE.PMREMGenerator) return null;
        try {
            const pmrem = new THREE.PMREMGenerator(renderer);
            const env = new THREE.Scene();
            const disposables = [];
            function glow(r, g, b) {
                const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
                m.color.setRGB(r, g, b);
                disposables.push(m);
                return m;
            }
            function slab(w, h, d, mat, x, y, z) {
                const geo = new THREE.BoxGeometry(w, h, d);
                disposables.push(geo);
                const m = new THREE.Mesh(geo, mat);
                m.position.set(x, y, z);
                env.add(m);
            }
            slab(80, 0.2, 40, glow(0.22, 0.215, 0.205), 0, -2, 0);        // 床
            slab(80, 0.2, 40, glow(0.20, 0.21, 0.22), 0, 14, 0);          // 屋根裏
            slab(80, 16, 0.2, glow(0.36, 0.37, 0.37), 0, 6, 20);          // 壁
            slab(80, 16, 0.2, glow(0.30, 0.31, 0.32), 0, 6, -20);
            slab(0.2, 16, 40, glow(0.33, 0.34, 0.34), 40, 6, 0);
            slab(0.2, 16, 40, glow(0.33, 0.34, 0.34), -40, 6, 0);
            const sky = glow(7.5, 8.0, 8.6);
            slab(70, 0.1, 1.8, sky, 0, 13.6, -5);                         // 天窓
            slab(70, 0.1, 1.8, sky, 0, 13.6, 6);
            const win = glow(3.0, 3.2, 3.5);
            slab(70, 2.0, 0.1, win, 0, 9, 19.6);                          // 側窓
            slab(70, 2.0, 0.1, win, 0, 9, -19.6);
            const lamp = glow(9.0, 8.7, 8.0);
            const steel = glow(0.05, 0.055, 0.06);
            for (let x = -32; x <= 32; x += 8) {
                slab(1.4, 0.1, 0.7, lamp, x, 12, 0.5);
                slab(0.5, 16, 0.5, steel, x, 6, 18);                      // 柱の映り込み
                slab(0.5, 16, 0.5, steel, x, 6, -18);
                slab(0.4, 0.6, 38, steel, x, 13, 0);                      // 梁の映り込み
            }
            const rt = pmrem.fromScene(env, 0.012);
            pmrem.dispose();
            disposables.forEach(function (d) { d.dispose(); });
            return rt.texture;
        } catch (e) {
            return null;
        }
    }

    function canvasTexture(w, h, draw, isColor) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        draw(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        if (isColor) t.encoding = THREE.sRGBEncoding;
        return t;
    }

    /** 塗装肌（ゆず肌）凹凸 */
    function createOrangePeelTexture() {
        return canvasTexture(256, 256, function (ctx, w, h) {
            const rand = createRandom(4242);
            ctx.fillStyle = '#808080';
            ctx.fillRect(0, 0, w, h);
            for (let i = 0; i < 5200; i++) {
                const v = Math.floor(112 + rand() * 32);
                ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.5)';
                ctx.beginPath();
                ctx.arc(rand() * w, rand() * h, 0.8 + rand() * 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
        }, false);
    }

    /** 防塵塗装コンクリート床（12m角・6m打継目地） */
    function createFloorTextures() {
        const S = 1024;
        const map = canvasTexture(S, S, function (ctx) {
            const rand = createRandom(1337);
            ctx.fillStyle = '#a7aaa6';
            ctx.fillRect(0, 0, S, S);
            for (let i = 0; i < 26000; i++) {
                const v = Math.floor(140 + rand() * 60);
                ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + (v - 4) + ',0.22)';
                ctx.fillRect(rand() * S, rand() * S, 1 + rand() * 2, 1 + rand() * 2);
            }
            // 細かなひび・擦り傷
            for (let i = 0; i < 42; i++) {
                let x = rand() * S; let y = rand() * S;
                ctx.strokeStyle = 'rgba(70,70,68,' + (0.10 + rand() * 0.14).toFixed(2) + ')';
                ctx.lineWidth = 0.6 + rand() * 0.8;
                ctx.beginPath();
                ctx.moveTo(x, y);
                for (let k = 0; k < 7; k++) {
                    x += (rand() - 0.5) * 60; y += (rand() - 0.5) * 60;
                    ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
            ctx.fillStyle = 'rgba(48,48,46,0.62)';
            [0, S / 2].forEach(function (p) {
                ctx.fillRect(p, 0, 1.6, S);
                ctx.fillRect(0, p, S, 1.6);
            });
        }, true);
        const bump = canvasTexture(S, S, function (ctx) {
            ctx.fillStyle = '#808080';
            ctx.fillRect(0, 0, S, S);
            ctx.fillStyle = '#303030';
            [0, S / 2].forEach(function (p) {
                ctx.fillRect(p, 0, 2, S);
                ctx.fillRect(0, p, S, 2);
            });
        }, false);
        return { map: map, bumpMap: bump };
    }

    /** 折板（角波）外壁・屋根。1タイル=1m */
    function createCorrugatedTextures(base, line) {
        const map = canvasTexture(256, 256, function (ctx, w, h) {
            ctx.fillStyle = base;
            ctx.fillRect(0, 0, w, h);
            for (let i = 0; i < 5; i++) {
                const x = i * w / 5;
                const g = ctx.createLinearGradient(x, 0, x + w / 5, 0);
                g.addColorStop(0, line);
                g.addColorStop(0.16, 'rgba(255,255,255,0.20)');
                g.addColorStop(0.55, 'rgba(255,255,255,0)');
                g.addColorStop(0.92, 'rgba(0,0,0,0.05)');
                g.addColorStop(1, line);
                ctx.fillStyle = g;
                ctx.fillRect(x, 0, w / 5, h);
            }
        }, true);
        const bump = canvasTexture(256, 32, function (ctx, w, h) {
            for (let x = 0; x < w; x++) {
                const t = (x / (w / 5)) % 1;
                const v = Math.floor(255 * Math.min(1, Math.max(0, Math.min(t * 5, (1 - t) * 5))));
                ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
                ctx.fillRect(x, 0, 1, h);
            }
        }, false);
        return { map: map, bumpMap: bump };
    }

    /** コイル端面（板の巻き重なり） */
    function createCoilEndTexture() {
        const S = 1024;
        const t = canvasTexture(S, S, function (ctx) {
            const rand = createRandom(777);
            ctx.fillStyle = '#7d8187';
            ctx.fillRect(0, 0, S, S);
            // 実物の端面は細かい巻き目がそろい、所々に巻きずれの濃い筋が入る
            let drift = 0;
            for (let r = 60; r < S / 2; r += 1.3) {
                drift = drift * 0.94 + (rand() - 0.5) * 9;
                const v = Math.floor(rand() < 0.035 ? 62 + rand() * 24 : 124 + drift + rand() * 44);
                ctx.strokeStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 6) + ')';
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
                ctx.stroke();
            }
            for (let i = 0; i < 26; i++) {
                const a = rand() * Math.PI * 2;
                const r = 120 + rand() * 360;
                ctx.strokeStyle = 'rgba(30,30,32,0.22)';
                ctx.lineWidth = 1 + rand() * 2;
                ctx.beginPath();
                ctx.arc(S / 2, S / 2, r, a, a + 0.3 + rand() * 1.2);
                ctx.stroke();
            }
        }, true);
        return t;
    }

    /**
     * 標識・銘板用テクスチャ（文字列は固定文言のみを渡す）
     */
    function makeSignMaterial(lines, bg, fg, w, h) {
        const pxW = 512;
        const pxH = Math.max(64, Math.round(512 * (h || 0.5) / (w || 1)));
        const tex = canvasTexture(pxW, pxH, function (ctx) {
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, pxW, pxH);
            ctx.strokeStyle = fg;
            ctx.lineWidth = 8;
            ctx.strokeRect(10, 10, pxW - 20, pxH - 20);
            ctx.fillStyle = fg;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const rowH = (pxH - 40) / lines.length;
            lines.forEach(function (txt, i) {
                let fs = rowH * 0.74;
                ctx.font = 'bold ' + fs + 'px "Yu Gothic UI", "Meiryo", sans-serif';
                const tw = ctx.measureText(txt).width;
                if (tw > pxW - 56) fs *= (pxW - 56) / tw;
                ctx.font = 'bold ' + fs + 'px "Yu Gothic UI", "Meiryo", sans-serif';
                ctx.fillText(txt, pxW / 2, 20 + rowH * (i + 0.5));
            });
        }, true);
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.0 });
    }

    /** 塗装色と質感の割当表 [色, 金属度, 粗さ, 汚れ, 剥がれ] */
    const PAINT_TABLE = {
        housingSolid: ['#6f7f79', 0.12, 0.52, 0.75, 0.55],
        housingSplitUpper: ['#788983', 0.12, 0.50, 0.70, 0.55],
        housingSplitLower: ['#5f6d68', 0.12, 0.54, 0.80, 0.55],
        darkSteel: ['#41464b', 0.45, 0.50, 0.55, 0.65],
        frameBlue: ['#3a6286', 0.08, 0.46, 0.60, 0.75],
        frameTeal: ['#4d8279', 0.08, 0.48, 0.60, 0.75],
        industrialGreenSteel: ['#578f7e', 0.08, 0.46, 0.55, 0.65],
        safetyYellow: ['#dca51f', 0.04, 0.46, 0.55, 0.85],
        safetyOrange: ['#c65a26', 0.06, 0.44, 0.55, 0.80],
        motorBody: ['#456f8c', 0.10, 0.46, 0.55, 0.60],
        bubSaddle: ['#565d64', 0.60, 0.42, 0.50, 0.40],
        pipeHydraulic: ['#b4623a', 0.10, 0.42, 0.45, 0.30],
        pipeReturn: ['#8f3a3e', 0.10, 0.44, 0.45, 0.30],
        pipeCoolantSupply: ['#3f8396', 0.10, 0.40, 0.45, 0.30],
        pipeCoolantDrain: ['#47736a', 0.10, 0.44, 0.50, 0.30]
    };

    const METAL_TABLE = {
        chromeRoll: ['#c3c7cb', 0.95, 0.24],
        workRoll: ['#d5d8db', 0.98, 0.13],
        imr1Roll: ['#bcc3ca', 0.96, 0.18],
        imr2Roll: ['#b9b6ad', 0.95, 0.22],
        bubRoll: ['#a2a8ae', 0.92, 0.28],
        brass: ['#b08d4c', 0.90, 0.32],
        coilSteel: ['#b4b8bd', 0.90, 0.30],
        exhaustDuct: ['#a9afb4', 0.80, 0.38]
    };

    /** createMaterials() が作った材質を、実機寄りの色・質感へ更新する */
    function applyRealism(mats) {
        const peel = createOrangePeelTexture();
        const floor = createFloorTextures();

        Object.keys(PAINT_TABLE).forEach(function (key) {
            const m = mats[key];
            const p = PAINT_TABLE[key];
            if (!m) return;
            m.color.set(p[0]);
            m.metalness = p[1];
            m.roughness = p[2];
            m.roughnessMap = null;
            m.bumpMap = peel;
            m.bumpScale = 0.0016;
            m.userData.uvWorld = 0.55;
            applyWeathering(m, { dirt: p[3], wear: p[4], rough: 0.5 });
        });

        Object.keys(METAL_TABLE).forEach(function (key) {
            const m = mats[key];
            const p = METAL_TABLE[key];
            if (!m) return;
            m.color.set(p[0]);
            m.metalness = p[1];
            m.roughness = p[2];
            m.roughnessMap = null;
            m.map = null;
            m.bumpMap = null;
            m.userData.uvWorld = 0.6;
            applyWeathering(m, { dirt: 0.16, wear: 0, rough: 0.22 });
        });

        // カラーテクスチャは sRGB として扱う
        Object.keys(mats).forEach(function (key) {
            const m = mats[key];
            if (m && m.isMaterial && m.map) {
                m.map.encoding = THREE.sRGBEncoding;
                m.map.anisotropy = 8;
            }
        });

        // 床（12m角の実寸タイル）
        mats.floorTex = { map: floor.map, bumpMap: floor.bumpMap, roughnessMap: null };
        function floorMat(color, rough, dirt) {
            const m = new THREE.MeshStandardMaterial({
                map: floor.map, bumpMap: floor.bumpMap, bumpScale: 0.01, color: color, roughness: rough, metalness: 0.0
            });
            m.userData.uvWorld = 12;
            return applyWeathering(m, { kind: 'floor', dirt: dirt, rough: 0.6 });
        }
        mats.epoxyFloorMat = floorMat('#c9cdc9', 0.42, 0.85);
        mats.concreteMat = floorMat('#b5b3ac', 0.88, 0.8);
        mats.factoryRedFloorMat = floorMat('#c0694c', 0.55, 0.7);
        mats.walkwayMat = floorMat('#6fa183', 0.55, 0.7);

        // 防音カバー・シャッター・盤（塗装鋼板：非金属扱い）
        mats.tcmEnclosureMat.color.set('#e3e7ea');
        mats.tcmEnclosureMat.metalness = 0.12;
        mats.tcmEnclosureMat.roughness = 0.38;
        mats.tcmEnclosureMat.clearcoat = 0.25;
        mats.tcmEnclosureMat.map.repeat.set(1, 1);
        mats.tcmEnclosureMat.userData.uvWorld = 4.4;
        applyWeathering(mats.tcmEnclosureMat, { dirt: 0.35, wear: 0.15, rough: 0.35 });
        mats.tcmShutterMat.color.set('#eef1f3');
        mats.tcmShutterMat.metalness = 0.12;
        applyWeathering(mats.tcmShutterMat, { dirt: 0.35, wear: 0.1, rough: 0.35 });
        ['panelCabinet', 'hvCabinet'].forEach(function (key) {
            mats[key].color.set(key === 'hvCabinet' ? '#c3c9cf' : '#f1f0e8');
            mats[key].metalness = 0.05;
            mats[key].roughness = 0.5;
        });

        mats.hazardStripe.metalness = 0;
        mats.hazardStripe.color.set('#ffffff');
        mats.hazardStripe.userData.uvWorld = 0.42;
        mats.rubberBelt.color.set('#25272a');
        mats.stripSteel.map = null;
        mats.stripSteel.roughnessMap = null;
        mats.stripSteel.bumpMap = null;
        mats.stripSteel.color.set('#cfd4d8');
        mats.stripSteel.metalness = 0.92;
        mats.stripSteel.roughness = 0.26;
        mats.stripSteel.emissiveIntensity = 0;
        mats.contactShadowMat.opacity = 0.42;
        mats.skylightMat.color.setRGB(1.0, 1.0, 1.0);
        mats.sprayStrip.opacity = 0.32;
        mats.sprayWr.opacity = 0.34;
        mats.sprayImr.opacity = 0.30;

        // コイル端面：makeZRoll がこの指定を見て端面円板を付ける
        mats.coilSteel.userData.hasCoilEnds = true;
        mats.coilEndMat = new THREE.MeshStandardMaterial({
            map: createCoilEndTexture(), metalness: 0.75, roughness: 0.42
        });
        global.ZRM.coilEndMaterial = mats.coilEndMat;

        // 詳細設備用の追加材質
        function paint(color, metal, rough, dirt, wear) {
            const m = new THREE.MeshStandardMaterial({
                color: color, metalness: metal, roughness: rough, bumpMap: peel, bumpScale: 0.0014
            });
            m.userData.uvWorld = 0.55;
            return applyWeathering(m, { dirt: dirt, wear: wear, rough: 0.45 });
        }
        mats.panelPaint = paint('#d9d8cd', 0.04, 0.48, 0.3, 0.35);
        mats.galvSteel = paint('#a5abad', 0.72, 0.42, 0.35, 0.0);
        mats.structureSteel = paint('#8b9691', 0.08, 0.56, 0.45, 0.25);
        mats.frpTank = paint('#cfd8cf', 0.02, 0.40, 0.55, 0.0);
        mats.acidPipe = paint('#d08a2c', 0.04, 0.42, 0.45, 0.1);
        mats.steamPipe = paint('#c9cbc8', 0.55, 0.36, 0.3, 0.0);
        mats.airPipe = paint('#e4e2d6', 0.04, 0.42, 0.35, 0.1);
        mats.waterPipe = paint('#4c79a8', 0.06, 0.40, 0.35, 0.15);
        mats.firePipe = paint('#c02f28', 0.04, 0.38, 0.3, 0.2);
        mats.co2Bottle = paint('#4f8a57', 0.05, 0.38, 0.3, 0.3);
        mats.cableJacket = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.62, metalness: 0.0 });
        // V6: 機械部品用（ウレタン受け面・マンドレルセグメント）
        mats.urethane = new THREE.MeshStandardMaterial({ color: '#b8742c', roughness: 0.62, metalness: 0.0 });
        mats.urethaneRed = new THREE.MeshStandardMaterial({ color: '#a83a2c', roughness: 0.58, metalness: 0.0 });     // デフレクターロールのウレタン巻き
        mats.sleeveSkin = new THREE.MeshStandardMaterial({ color: '#c9b48c', roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide });
        mats.sleeveInner = mats.sleeveSkin;
        mats.mandrelSteel = new THREE.MeshStandardMaterial({ color: '#8f9498', roughness: 0.30, metalness: 0.85 });
        mats.hoseRubber = new THREE.MeshStandardMaterial({ color: '#1f2123', roughness: 0.55, metalness: 0.0 });
        mats.scrapSteel = new THREE.MeshStandardMaterial({ color: '#c0c4c7', roughness: 0.34, metalness: 0.9 });
        mats.lampGlow = new THREE.MeshBasicMaterial({ color: 0xffffff });
        mats.skin = new THREE.MeshStandardMaterial({ color: '#c99a7a', roughness: 0.7 });
        mats.workwear = new THREE.MeshStandardMaterial({ color: '#5a7590', roughness: 0.85 });
        mats.hiVis = new THREE.MeshStandardMaterial({ color: '#d9e021', roughness: 0.75 });
        mats.helmetWhite = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.3 });
        mats.lineWhite = new THREE.MeshStandardMaterial({ color: '#e6e6e0', roughness: 0.6 });
        mats.lineYellow = new THREE.MeshStandardMaterial({ color: '#dcaa28', roughness: 0.6 });

        const wall = createCorrugatedTextures('#d5d8d5', 'rgba(70,78,80,0.42)');
        const roof = createCorrugatedTextures('#aab1b3', 'rgba(50,56,60,0.45)');
        mats.wallMat = new THREE.MeshStandardMaterial({
            map: wall.map, bumpMap: wall.bumpMap, bumpScale: 0.03, roughness: 0.62, metalness: 0.0
        });
        mats.roofMat = new THREE.MeshStandardMaterial({
            map: roof.map, bumpMap: roof.bumpMap, bumpScale: 0.03, roughness: 0.7, metalness: 0.0
        });
        // 屋内区画壁（電気室など）用の角波パネル。箱形状へ実寸で貼るため1タイルの長さを持たせる
        const partition = createCorrugatedTextures('#b9c3c8', 'rgba(60,70,78,0.40)');
        mats.panelWallMat = new THREE.MeshStandardMaterial({
            map: partition.map, bumpMap: partition.bumpMap, bumpScale: 0.02, roughness: 0.6, metalness: 0.0
        });
        mats.panelWallMat.userData.uvWorld = 1.1;
        mats.windowGlow = new THREE.MeshBasicMaterial({ color: 0xf4faff });
        return mats;
    }

    global.ZRM.applyWeathering = applyWeathering;
    global.ZRM.setWeatherStrength = setWeatherStrength;
    global.ZRM.getWeatherStrength = function () { return weatherUniform.value; };
    global.ZRM.buildProceduralEnvMap = buildProceduralEnvMap;
    global.ZRM.makeSignMaterial = makeSignMaterial;
    global.ZRM.applyRealism = applyRealism;
})(window);
