/**
 * V7 CGL専用の材質（溶融亜鉛・めっき鋼板・赤熱帯鋼・炉材）
 * 画像ファイルは使わず、模様はCanvasで生成する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 決まった並びの疑似乱数（毎回同じ模様にする） */
    function lcg(seed) {
        let s = seed >>> 0;
        return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }

    function canvasTex(w, h, draw) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        draw(c.getContext('2d'));
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return t;
    }

    /** めっき表面の花模様（スパングル） */
    function spangleTexture() {
        return canvasTex(256, 256, function (g) {
            const rnd = lcg(71);
            g.fillStyle = '#e4e8eb';
            g.fillRect(0, 0, 256, 256);
            for (let i = 0; i < 520; i++) {
                const x = rnd() * 256;
                const y = rnd() * 256;
                const r = 7 + rnd() * 10;
                const v = 214 + Math.floor(rnd() * 34);
                g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 6) + ',0.55)';
                g.beginPath();
                const n = 6;
                const a0 = rnd() * 6.28;
                for (let k = 0; k < n; k++) {
                    const a = a0 + k / n * 6.283;
                    const q = r * (0.75 + rnd() * 0.4);
                    if (k) g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
                }
                g.closePath();
                g.fill();
            }
        });
    }

    /** 炉内壁のセラミックファイバーモジュール */
    function refractoryTexture() {
        return canvasTex(128, 128, function (g) {
            const rnd = lcg(19);
            g.fillStyle = '#d9d0c0';
            g.fillRect(0, 0, 128, 128);
            for (let i = 0; i < 4; i++) {
                for (let j = 0; j < 4; j++) {
                    const v = 200 + Math.floor(rnd() * 26);
                    g.fillStyle = 'rgb(' + v + ',' + (v - 10) + ',' + (v - 28) + ')';
                    g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30);
                    g.fillStyle = 'rgba(90,70,50,0.16)';
                    for (let k = 0; k < 5; k++) { if ((i + j) % 2) g.fillRect(i * 32 + 4 + k * 6, j * 32 + 2, 1, 28); else g.fillRect(i * 32 + 2, j * 32 + 4 + k * 6, 28, 1); }
                }
            }
        });
    }

    /** 温度(℃)から赤熱の色と強さを求める */
    function heatColor(tempC) {
        const t = Math.max(0, Math.min(1, (Number(tempC) - 470) / 350));
        return { color: new THREE.Color(1.0, 0.06 + 0.30 * t * t, 0.02 + 0.05 * t * t), intensity: t * 1.15 };
    }

    function addCglMaterials(mats) {
        if (mats.moltenZinc) return mats;
        const std = function (o) { return new THREE.MeshStandardMaterial(o); };
        mats.moltenZinc = std({ color: 0xd3d9de, metalness: 0.96, roughness: 0.10 });
        mats.zincDross = std({ color: 0x9aa0a3, metalness: 0.45, roughness: 0.72 });
        mats.zincIngot = std({ color: 0xb9c0c6, metalness: 0.85, roughness: 0.42 });
        mats.stripZinc = std({ map: spangleTexture(), color: 0xe9eef2, metalness: 0.90, roughness: 0.24, side: THREE.DoubleSide });
        mats.stripGa = std({ color: 0x8b9094, metalness: 0.42, roughness: 0.68, side: THREE.DoubleSide });
        mats.coilZinc = std({ color: 0xc9d0d6, metalness: 0.92, roughness: 0.20 });
        mats.coilGa = std({ color: 0x84898d, metalness: 0.45, roughness: 0.60 });
        mats.furnaceShell = std({ color: 0x9aa7a6, metalness: 0.18, roughness: 0.52 });
        mats.furnaceFrame = std({ color: 0x56676b, metalness: 0.20, roughness: 0.50 });
        mats.furnaceGlass = std({ color: 0xbfd3dc, metalness: 0.0, roughness: 0.10, transparent: true, opacity: 0.12, depthWrite: false });
        const ref = refractoryTexture();
        mats.refractory = std({ map: ref, metalness: 0, roughness: 0.95 });
        mats.refractoryHot = std({ map: ref, color: 0xffd9b0, metalness: 0, roughness: 0.95, emissive: 0xff4a12, emissiveIntensity: 0.34 });
        mats.radiantTube = std({ color: 0x6a3a26, metalness: 0.2, roughness: 0.6, emissive: 0xff5a18, emissiveIntensity: 1.05 });
        mats.hearthRoll = std({ color: 0x8f8a84, metalness: 0.55, roughness: 0.48 });
        mats.hearthRollHot = std({ color: 0x8a6a58, metalness: 0.45, roughness: 0.52, emissive: 0xd23a10, emissiveIntensity: 0.42 });
        mats.copper = std({ color: 0xc27a4a, metalness: 0.92, roughness: 0.28 });
        mats.liquidAlkali = std({ color: 0x7fb8b4, metalness: 0, roughness: 0.12, transparent: true, opacity: 0.34, depthWrite: false });
        mats.liquidWater = std({ color: 0x79b6d6, metalness: 0, roughness: 0.10, transparent: true, opacity: 0.38, depthWrite: false });
        mats.coatLiquid = std({ color: 0x66b96f, metalness: 0.0, roughness: 0.22 });
        mats.brushRoll = std({ color: 0x3f73b0, metalness: 0.0, roughness: 0.95 });
        mats.airJet = new THREE.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.20, side: THREE.DoubleSide, depthWrite: false });
        mats.oilMist = new THREE.MeshBasicMaterial({ color: 0xf0dfa0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
        mats.stackPaint = std({ color: 0xb9bec2, metalness: 0.35, roughness: 0.45 });
        mats.gasPipe = std({ color: 0xd8b23a, metalness: 0.15, roughness: 0.45 });
        mats.nitrogenPipe = std({ color: 0x8d9aa8, metalness: 0.2, roughness: 0.45 });
        return mats;
    }

    /** 赤熱を帯びた帯鋼の材質（温度ごとに1つ） */
    function makeHotStripMaterial(mats, tempC) {
        const h = heatColor(tempC);
        const m = mats.stripSteel.clone();
        m.emissive = h.color;
        m.emissiveIntensity = h.intensity;
        if (h.intensity > 0) { m.metalness = 0.55; m.roughness = 0.45; }
        return m;
    }

    global.ZRM.addCglMaterials = addCglMaterials;
    global.ZRM.makeHotStripMaterial = makeHotStripMaterial;
    global.ZRM.heatColor = heatColor;
})(window);
