/**
 * ZRM V3 リアル工場ビジュアル・PBR質感マテリアル＆細部ディテールヘルパー
 * ・オフライン完結プロシージャルPBRテクスチャ（アルベド＋roughnessMap＋bumpMap）
 * ・環境反射マップと汚れ表現は materialRealism.js、形状生成は geometryKit.js に分離
 * ・重厚な実工場メタリック・カラーパレット
 * ・接地影デカール、配管フランジ継手、安全手すりビルダー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /**
     * コンクリート＆オイル艶ムラ工場床テクスチャ群（アルベド・粗さ・凹凸バンプ）
     */
    function createConcreteFloorTextures() {
        const size = 512;
        const cDiff = document.createElement('canvas');
        const cRough = document.createElement('canvas');
        const cBump = document.createElement('canvas');
        cDiff.width = cRough.width = cBump.width = size;
        cDiff.height = cRough.height = cBump.height = size;

        const ctxD = cDiff.getContext('2d');
        const ctxR = cRough.getContext('2d');
        const ctxB = cBump.getContext('2d');

        ctxD.fillStyle = '#252b35';
        ctxD.fillRect(0, 0, size, size);
        ctxR.fillStyle = '#d4d4d4'; // 基本はマット(粗さ高め)
        ctxR.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#808080';
        ctxB.fillRect(0, 0, size, size);

        // 骨材粒子・微妙なムラ（決定的疑似乱数）
        let seed = 1337;
        function rand() {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        }

        for (let i = 0; i < 6500; i++) {
            const x = rand() * size;
            const y = rand() * size;
            const r = 1 + rand() * 3.5;
            const shade = Math.floor(30 + rand() * 24);
            ctxD.fillStyle = 'rgba(' + shade + ',' + (shade + 5) + ',' + (shade + 12) + ',0.35)';
            ctxD.fillRect(x, y, r, r);

            const b = Math.floor(110 + rand() * 36);
            ctxB.fillStyle = 'rgb(' + b + ',' + b + ',' + b + ')';
            ctxB.fillRect(x, y, r, r);
        }

        // オイル滲み・タイヤ摩擦による艶ムラパッチ
        for (let p = 0; p < 14; p++) {
            const px = rand() * size;
            const py = rand() * size;
            const rad = 28 + rand() * 65;
            const gD = ctxD.createRadialGradient(px, py, 2, px, py, rad);
            gD.addColorStop(0, 'rgba(15, 19, 26, 0.38)');
            gD.addColorStop(1, 'rgba(15, 19, 26, 0)');
            ctxD.fillStyle = gD;
            ctxD.beginPath();
            ctxD.arc(px, py, rad, 0, Math.PI * 2);
            ctxD.fill();

            const gR = ctxR.createRadialGradient(px, py, 2, px, py, rad);
            gR.addColorStop(0, 'rgba(95, 95, 95, 0.75)'); // オイル箇所は艶が出る
            gR.addColorStop(1, 'rgba(95, 95, 95, 0)');
            ctxR.fillStyle = gR;
            ctxR.beginPath();
            ctxR.arc(px, py, rad, 0, Math.PI * 2);
            ctxR.fill();
        }

        // コンクリート打設目地ライン（2x2スラブ分割）
        ctxD.strokeStyle = '#14181f';
        ctxD.lineWidth = 3;
        ctxB.strokeStyle = '#383838';
        ctxB.lineWidth = 4;
        [0, size / 2].forEach(function (pos) {
            ctxD.beginPath(); ctxD.moveTo(pos, 0); ctxD.lineTo(pos, size); ctxD.stroke();
            ctxD.beginPath(); ctxD.moveTo(0, pos); ctxD.lineTo(size, pos); ctxD.stroke();
            ctxB.beginPath(); ctxB.moveTo(pos, 0); ctxB.lineTo(pos, size); ctxB.stroke();
            ctxB.beginPath(); ctxB.moveTo(0, pos); ctxB.lineTo(size, pos); ctxB.stroke();
        });

        function wrapTex(canvas) {
            const t = new THREE.CanvasTexture(canvas);
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(14, 10);
            return t;
        }
        return {
            map: wrapTex(cDiff),
            roughnessMap: wrapTex(cRough),
            bumpMap: wrapTex(cBump)
        };
    }

    /**
     * 鋳鋼・重機械塗装テクスチャ（ゆず肌微凹凸・継ぎ目・ボルト表現）
     */
    function createCastMetalTextures() {
        const size = 256;
        const cRough = document.createElement('canvas');
        const cBump = document.createElement('canvas');
        cRough.width = cBump.width = size;
        cRough.height = cBump.height = size;
        const ctxR = cRough.getContext('2d');
        const ctxB = cBump.getContext('2d');

        ctxR.fillStyle = '#a8a8a8';
        ctxR.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#808080';
        ctxB.fillRect(0, 0, size, size);

        let seed = 4242;
        function rand() {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        }
        for (let i = 0; i < 3200; i++) {
            const x = rand() * size;
            const y = rand() * size;
            const b = Math.floor(112 + rand() * 34);
            ctxB.fillStyle = 'rgb(' + b + ',' + b + ',' + b + ')';
            ctxB.fillRect(x, y, 2.5, 2.5);
            const r = Math.floor(135 + rand() * 65);
            ctxR.fillStyle = 'rgb(' + r + ',' + r + ',' + r + ')';
            ctxR.fillRect(x, y, 3, 3);
        }

        // パネル継ぎ目と周囲リベットボルト
        ctxB.strokeStyle = '#505050';
        ctxB.lineWidth = 2;
        ctxB.strokeRect(4, 4, size - 8, size - 8);
        ctxB.fillStyle = '#b4b4b4';
        for (let p = 16; p < size - 12; p += 24) {
            ctxB.beginPath(); ctxB.arc(p, 12, 2.2, 0, Math.PI * 2); ctxB.fill();
            ctxB.beginPath(); ctxB.arc(p, size - 12, 2.2, 0, Math.PI * 2); ctxB.fill();
        }

        function wrapTex(canvas) {
            const t = new THREE.CanvasTexture(canvas);
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.RepeatWrapping;
            return t;
        }
        return { roughnessMap: wrapTex(cRough), bumpMap: wrapTex(cBump) };
    }

    /**
     * 異方性ヘアラインステンレス＆圧延鋼帯テクスチャ
     */
    function createBrushedMetalTextures() {
        const size = 256;
        const cDiff = document.createElement('canvas');
        const cRough = document.createElement('canvas');
        const cBump = document.createElement('canvas');
        cDiff.width = cRough.width = cBump.width = size;
        cDiff.height = cRough.height = cBump.height = size;

        const ctxD = cDiff.getContext('2d');
        const ctxR = cRough.getContext('2d');
        const ctxB = cBump.getContext('2d');

        ctxD.fillStyle = '#c8d0da';
        ctxD.fillRect(0, 0, size, size);
        ctxR.fillStyle = '#484848';
        ctxR.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#808080';
        ctxB.fillRect(0, 0, size, size);

        for (let y = 0; y < size; y++) {
            const wave = Math.sin(y * 1.9) * 0.5 + Math.cos(y * 0.7) * 0.5;
            const dVal = Math.floor(195 + wave * 18);
            ctxD.fillStyle = 'rgb(' + dVal + ',' + (dVal + 4) + ',' + (dVal + 9) + ')';
            ctxD.fillRect(0, y, size, 1);

            const rVal = Math.floor(55 + (wave + 1) * 26);
            ctxR.fillStyle = 'rgb(' + rVal + ',' + rVal + ',' + rVal + ')';
            ctxR.fillRect(0, y, size, 1);

            const bVal = Math.floor(124 + wave * 10);
            ctxB.fillStyle = 'rgb(' + bVal + ',' + bVal + ',' + bVal + ')';
            ctxB.fillRect(0, y, size, 1);
        }

        function wrapTex(canvas) {
            const t = new THREE.CanvasTexture(canvas);
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.RepeatWrapping;
            return t;
        }
        return { map: wrapTex(cDiff), roughnessMap: wrapTex(cRough), bumpMap: wrapTex(cBump) };
    }

    /**
     * 電気室盤面フロントグラフィック（ドア線・通気ルーバー・注意銘板）
     */
    function createCabinetFaceTexture(baseHex) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = baseHex || '#535e6b';
        ctx.fillRect(0, 0, 256, 512);

        // 扉枠と隙間影
        ctx.strokeStyle = '#1e242b';
        ctx.lineWidth = 6;
        ctx.strokeRect(10, 14, 236, 484);

        // 下部吸気ルーバー
        ctx.fillStyle = '#252c35';
        for (let y = 370; y < 460; y += 12) {
            ctx.fillRect(36, y, 184, 6);
        }
        // 上部銘板＋高圧危険マーク
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(48, 34, 160, 26);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(58, 44, 140, 6);

        ctx.fillStyle = '#a8741a';
        ctx.fillRect(174, 80, 44, 34);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(182, 88, 28, 18);

        // ドアハンドル
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(204, 240, 14, 48);

        const t = new THREE.CanvasTexture(c);
        return t;
    }

    function createHazardStripeTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#9a6b19'; // 落ち着いた産業用オーカー
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#14171c';
        for (let i = -128; i < 256; i += 32) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + 16, 0);
            ctx.lineTo(i + 144, 128);
            ctx.lineTo(i + 128, 128);
            ctx.closePath();
            ctx.fill();
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    function createContactShadowTexture() {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
        g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
        g.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(c);
    }

    function createNameplateTexture(title, sub) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 96;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#181e26';
        ctx.fillRect(0, 0, 256, 96);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, 248, 88);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(title || 'ZRM 20段ミル', 128, 44);
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(sub || '20段リバース圧延機', 128, 74);
        return new THREE.CanvasTexture(c);
    }

    function createGaugeDialTexture() {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(64, 64, 60, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 4;
        ctx.stroke();
        for (let i = 0; i <= 10; i++) {
            const ang = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
            ctx.beginPath();
            ctx.moveTo(64 + Math.cos(ang) * 40, 64 + Math.sin(ang) * 40);
            ctx.lineTo(64 + Math.cos(ang) * 52, 64 + Math.sin(ang) * 52);
            ctx.strokeStyle = i >= 8 ? '#dc2626' : '#0f172a';
            ctx.lineWidth = 2.5;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(64, 64);
        ctx.lineTo(96, 36);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 4;
        ctx.stroke();
        return new THREE.CanvasTexture(c);
    }

    /** 運転監視画面（系統図・トレンド・計器の模擬表示） */
    function createHmiScreenTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 320;
        const g = c.getContext('2d');
        g.fillStyle = '#0d1a26'; g.fillRect(0, 0, 512, 320);
        g.fillStyle = '#1b4f7a'; g.fillRect(0, 0, 512, 30);
        g.fillStyle = '#e8f1f8'; g.font = 'bold 18px sans-serif'; g.fillText('運転監視', 12, 21);
        g.fillStyle = '#35d07f'; g.fillRect(438, 8, 62, 15);
        // 系統図（スタンド列と帯鋼）
        g.strokeStyle = '#8fb7d4'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(16, 92); g.lineTo(496, 92); g.stroke();
        for (let i = 0; i < 5; i++) {
            const x = 84 + i * 86;
            [[54, 15], [79, 9], [105, 9], [130, 15]].forEach(function (r) { g.beginPath(); g.arc(x, r[0], r[1], 0, Math.PI * 2); g.stroke(); });
        }
        // トレンドグラフ
        g.fillStyle = '#081119'; g.fillRect(14, 160, 300, 146);
        g.strokeStyle = '#23405a'; g.lineWidth = 1;
        for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(14 + i * 50, 160); g.lineTo(14 + i * 50, 306); g.moveTo(14, 160 + i * 24); g.lineTo(314, 160 + i * 24); g.stroke(); }
        [['#f0b429', 200, 13], ['#37c3e0', 238, 9], ['#6fdc8c', 276, 6]].forEach(function (t) {
            g.strokeStyle = t[0]; g.lineWidth = 2.5; g.beginPath();
            for (let x = 0; x <= 300; x += 5) g.lineTo(14 + x, t[1] + Math.sin(x * 0.055 + t[1]) * t[2] + Math.sin(x * 0.19) * t[2] * 0.4);
            g.stroke();
        });
        // 棒グラフと数値欄
        for (let i = 0; i < 6; i++) {
            const w = [118, 86, 132, 70, 104, 92][i];
            g.fillStyle = '#17324a'; g.fillRect(330, 164 + i * 24, 166, 15);
            g.fillStyle = i === 3 ? '#f0b429' : '#35a8d8'; g.fillRect(330, 164 + i * 24, w, 15);
        }
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        return t;
    }

    function createScaleReadoutTexture() {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 80;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#090d14';
        ctx.fillRect(0, 0, 160, 80);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, 156, 76);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('18.00 t', 80, 50);
        return new THREE.CanvasTexture(c);
    }

    /**
     * 画像2枚目準拠：TCM大型防音エンクロージャー用 シルバーグレー目地パネルテクスチャ
     */
    function createEnclosurePanelTexture() {
        const size = 256;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, '#9aa6b2');
        grad.addColorStop(0.5, '#acb8c4');
        grad.addColorStop(1, '#8c98a4');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        // 規則的な建築パネル目地
        ctx.strokeStyle = 'rgba(42, 52, 64, 0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i <= size; i += 64) {
            ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(235, 245, 255, 0.35)';
        ctx.lineWidth = 1;
        for (let i = 2; i < size; i += 64) {
            ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 2);
        return tex;
    }

    /**
     * 画像2枚目準拠：TCM縦型ロール交換シャッター用 蛇腹スラットテクスチャ
     */
    function createRollupShutterTexture() {
        const size = 256;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 8) {
            ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
            ctx.fillRect(0, y, size, 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.fillRect(0, y + 2, size, 2);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, 3);
        return tex;
    }

    function createMaterials() {
        const floorTex = createConcreteFloorTextures();
        const castTex = createCastMetalTextures();
        const brushTex = createBrushedMetalTextures();
        const hazardTex = createHazardStripeTexture();
        const cabFaceTex = createCabinetFaceTexture('#535d68');
        const hvFaceTex = createCabinetFaceTexture('#3d4650');
        const contactShadowTex = createContactShadowTexture();
        const nameplateTex = createNameplateTexture('ZRM 20段ミル', '20段リバース冷間圧延機');
        const gaugeDialTex = createGaugeDialTexture();
        const scaleReadoutTex = createScaleReadoutTexture();
        const enclosureTex = createEnclosurePanelTexture();
        const shutterTex = createRollupShutterTexture();

        const mats = {
            floorTex: floorTex,
            enclosureTex: enclosureTex,
            shutterTex: shutterTex,
            tcmEnclosureMat: new THREE.MeshPhysicalMaterial({
                map: enclosureTex,
                color: 0xb0bcc8,
                metalness: 0.62,
                roughness: 0.24,
                clearcoat: 0.48,
                clearcoatRoughness: 0.22
            }),
            tcmShutterMat: new THREE.MeshStandardMaterial({
                map: shutterTex,
                color: 0xdbe3eb,
                metalness: 0.48,
                roughness: 0.36
            }),
            industrialGreenSteel: new THREE.MeshStandardMaterial({
                color: 0x3b8c7e,
                metalness: 0.46,
                roughness: 0.44,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.008
            }),
            epoxyFloorMat: new THREE.MeshStandardMaterial({
                map: floorTex.map,
                color: 0x7c8791,
                metalness: 0.22,
                roughness: 0.22
            }),
            factoryRedFloorMat: new THREE.MeshStandardMaterial({
                map: floorTex.map,
                color: 0x9c4c36,
                metalness: 0.12,
                roughness: 0.62
            }),
            skylightMat: new THREE.MeshBasicMaterial({
                color: 0xe0f2fe
            }),
            nameplateMat: new THREE.MeshStandardMaterial({ map: nameplateTex, metalness: 0.4, roughness: 0.35 }),
            gaugeDialMat: new THREE.MeshBasicMaterial({ map: gaugeDialTex }),
            scaleReadoutMat: new THREE.MeshBasicMaterial({ map: scaleReadoutTex }),
            contactShadowMat: new THREE.MeshBasicMaterial({
                map: contactShadowTex,
                transparent: true,
                depthWrite: false,
                opacity: 0.85
            }),
            // 重厚鋳鋼ガンメタル
            housingSolid: new THREE.MeshStandardMaterial({
                color: 0x444c56,
                metalness: 0.78,
                roughness: 0.44,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.012
            }),
            housingSplitUpper: new THREE.MeshStandardMaterial({
                color: 0x4d5661,
                metalness: 0.78,
                roughness: 0.42,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.012
            }),
            housingSplitLower: new THREE.MeshStandardMaterial({
                color: 0x373e47,
                metalness: 0.80,
                roughness: 0.46,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.012
            }),
            housingTransparent: new THREE.MeshPhysicalMaterial({
                color: 0x64748b,
                metalness: 0.25,
                roughness: 0.18,
                transparent: true,
                opacity: 0.14,
                depthWrite: false,
                side: THREE.DoubleSide
            }),
            housingWireframe: new THREE.LineBasicMaterial({
                color: 0x94a3b8,
                transparent: true,
                opacity: 0.45
            }),
            darkSteel: new THREE.MeshStandardMaterial({
                color: 0x20262e,
                metalness: 0.82,
                roughness: 0.48,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.008
            }),
            // 落ち着いた工業塗装ネイビーグレー
            frameBlue: new THREE.MeshStandardMaterial({
                color: 0x273b4f,
                metalness: 0.52,
                roughness: 0.46,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.008
            }),
            // 落ち着いた工業スレートティール
            frameTeal: new THREE.MeshStandardMaterial({
                color: 0x24474a,
                metalness: 0.50,
                roughness: 0.48,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.008
            }),
            // 産業オーカー（くすんだ安全黄）
            safetyYellow: new THREE.MeshStandardMaterial({
                color: 0xa6741c,
                metalness: 0.30,
                roughness: 0.52,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.006
            }),
            hazardStripe: new THREE.MeshStandardMaterial({
                map: hazardTex,
                metalness: 0.28,
                roughness: 0.54
            }),
            // 工業朱赤・渋オレンジ
            safetyOrange: new THREE.MeshStandardMaterial({
                color: 0x9e3f1a,
                metalness: 0.42,
                roughness: 0.44,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.007
            }),
            // ヘアラインステンレス／鏡面ロール
            chromeRoll: new THREE.MeshStandardMaterial({
                map: brushTex.map,
                color: 0xd0d7e0,
                metalness: 0.96,
                roughness: 0.22,
                roughnessMap: brushTex.roughnessMap,
                bumpMap: brushTex.bumpMap,
                bumpScale: 0.004
            }),
            workRoll: new THREE.MeshStandardMaterial({
                color: 0xe6ecf2,
                metalness: 0.98,
                roughness: 0.09,
                bumpMap: brushTex.bumpMap,
                bumpScale: 0.002
            }),
            imr1Roll: new THREE.MeshStandardMaterial({
                color: 0x9eb2c7,
                metalness: 0.92,
                roughness: 0.16,
                roughnessMap: brushTex.roughnessMap
            }),
            imr2Roll: new THREE.MeshStandardMaterial({
                color: 0xb5a482,
                metalness: 0.88,
                roughness: 0.22,
                roughnessMap: brushTex.roughnessMap
            }),
            bubRoll: new THREE.MeshStandardMaterial({
                color: 0x7b8694,
                metalness: 0.85,
                roughness: 0.30,
                roughnessMap: castTex.roughnessMap
            }),
            bubSaddle: new THREE.MeshStandardMaterial({
                color: 0x3b424c,
                metalness: 0.78,
                roughness: 0.42,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.008
            }),
            brass: new THREE.MeshStandardMaterial({
                color: 0x966d38,
                metalness: 0.86,
                roughness: 0.28
            }),
            stripSteel: new THREE.MeshStandardMaterial({
                map: brushTex.map,
                color: 0xd9e0e8,
                metalness: 0.36,
                roughness: 0.42,
                emissive: 0x1e2631,
                emissiveIntensity: 0.16,
                roughnessMap: brushTex.roughnessMap,
                bumpMap: brushTex.bumpMap,
                bumpScale: 0.003,
                side: THREE.DoubleSide
            }),
            coilSteel: new THREE.MeshStandardMaterial({
                color: 0xb0bac5,
                metalness: 0.90,
                roughness: 0.22
            }),
            motorBody: new THREE.MeshStandardMaterial({
                color: 0x2a4054,
                metalness: 0.62,
                roughness: 0.44,
                roughnessMap: castTex.roughnessMap,
                bumpMap: castTex.bumpMap,
                bumpScale: 0.009
            }),
            panelCabinet: new THREE.MeshStandardMaterial({
                map: cabFaceTex,
                color: 0xaab4c0,
                metalness: 0.42,
                roughness: 0.52
            }),
            hvCabinet: new THREE.MeshStandardMaterial({
                map: hvFaceTex,
                color: 0x8e98a4,
                metalness: 0.48,
                roughness: 0.48
            }),
            pipeHydraulic: new THREE.MeshStandardMaterial({
                color: 0x94421d,
                metalness: 0.65,
                roughness: 0.36
            }),
            pipeReturn: new THREE.MeshStandardMaterial({
                color: 0x7a2130,
                metalness: 0.60,
                roughness: 0.40
            }),
            pipeCoolantSupply: new THREE.MeshStandardMaterial({
                color: 0x27626e,
                metalness: 0.66,
                roughness: 0.32
            }),
            pipeCoolantDrain: new THREE.MeshStandardMaterial({
                color: 0x1d4745,
                metalness: 0.58,
                roughness: 0.42
            }),
            exhaustDuct: new THREE.MeshStandardMaterial({
                map: brushTex.map,
                color: 0x737d87,
                metalness: 0.72,
                roughness: 0.36,
                roughnessMap: brushTex.roughnessMap
            }),
            rubberBelt: new THREE.MeshStandardMaterial({
                color: 0x16181c,
                metalness: 0.06,
                roughness: 0.88
            }),
            sheetCurtain: new THREE.MeshStandardMaterial({ color: 0x9fc4b0, roughness: 0.35, metalness: 0.0, side: THREE.DoubleSide }),
            screenMat: new THREE.MeshBasicMaterial({ map: createHmiScreenTexture() }),
            ledGreen: new THREE.MeshStandardMaterial({
                color: 0x16a34a,
                emissive: 0x15803d,
                emissiveIntensity: 0.85
            }),
            ledAmber: new THREE.MeshStandardMaterial({
                color: 0xd97706,
                emissive: 0xb45309,
                emissiveIntensity: 0.85
            }),
            ledRed: new THREE.MeshStandardMaterial({
                color: 0xdc2626,
                emissive: 0xb91c1c,
                emissiveIntensity: 0.85
            }),
            glassPanel: new THREE.MeshPhysicalMaterial({
                color: 0x93c5fd,
                metalness: 0.08,
                roughness: 0.12,
                transparent: true,
                opacity: 0.18,
                depthWrite: false,
                side: THREE.DoubleSide
            }),
            arrowEmissive: new THREE.MeshStandardMaterial({
                color: 0x38bdf8,
                emissive: 0x0ea5e9,
                emissiveIntensity: 0.95,
                transparent: true,
                opacity: 0.85
            }),
            sprayStrip: new THREE.MeshBasicMaterial({
                color: 0xbae6fd,
                transparent: true,
                opacity: 0.24,
                depthWrite: false
            }),
            sprayWr: new THREE.MeshBasicMaterial({
                color: 0xe0f2fe,
                transparent: true,
                opacity: 0.26,
                depthWrite: false
            }),
            sprayImr: new THREE.MeshBasicMaterial({
                color: 0xdbeafe,
                transparent: true,
                opacity: 0.22,
                depthWrite: false
            })
        };
        // V5: 実機寄りの塗装色・実寸テクスチャ・汚れ表現へ更新
        return global.ZRM.applyRealism ? global.ZRM.applyRealism(mats) : mats;
    }

    function tagEquipment(rootObj, equipmentId) {
        rootObj.userData.equipmentId = equipmentId;
        rootObj.traverse(function (child) {
            child.userData.equipmentId = equipmentId;
            if (child.isMesh && !child.userData.noShadow) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        return rootObj;
    }

    function makeBox(w, h, d, mat, x, y, z) {
        const geo = global.ZRM.createBevelBox(w, h, d, mat && mat.userData ? mat.userData.uvWorld : 0);
        const mesh = new THREE.Mesh(geo, mat);
        if (x !== undefined) mesh.position.set(x, y, z);
        return mesh;
    }

    function makeZRoll(radius, length, mat, x, y, z, radialSegs) {
        const segs = Math.max(radialSegs || 28, radius >= 0.4 ? 48 : (radius >= 0.09 ? 28 : 0));
        const geo = global.ZRM.createBevelCylinder(radius, length, segs, mat && mat.userData ? mat.userData.uvWorld : 0);
        geo.rotateX(Math.PI / 2);
        const mesh = new THREE.Mesh(geo, mat);
        if (x !== undefined) mesh.position.set(x, y, z);
        // コイル材は両端面に板の巻き重なりを表示する
        if (mat && mat.userData && mat.userData.hasCoilEnds && global.ZRM.coilEndMaterial) {
            [1, -1].forEach(function (s) {
                const disc = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.985, 48), global.ZRM.coilEndMaterial);
                disc.position.z = s * (length * 0.5 + 0.002);
                if (s < 0) disc.rotation.y = Math.PI;
                mesh.add(disc);
            });
        }
        return mesh;
    }

    function makeCylinderBetween(p1, p2, radius, mat, radialSegs) {
        const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
        const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
        const dir = new THREE.Vector3().subVectors(v2, v1);
        const len = Math.max(0.001, dir.length());
        const geo = global.ZRM.createBevelCylinder(radius, len, Math.max(radialSegs || 14, radius >= 0.09 ? 24 : 0), mat && mat.userData ? mat.userData.uvWorld : 0);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        return mesh;
    }

    let pipeFlangeMat = null;

    /**
     * ボルトフランジ継手付きのリアル工業配管ラン生成
     */
    function makePipeRun(points, radius, mat) {
        const group = new THREE.Group();
        if (!pipeFlangeMat) pipeFlangeMat = new THREE.MeshStandardMaterial({ color: 0x7d858b, metalness: 0.75, roughness: 0.42 });
        const flangeMat = pipeFlangeMat;
        for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];
            const seg = makeCylinderBetween(p1, p2, radius, mat, 14);
            group.add(seg);

            // 中間エルボ＆フランジリング
            const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
            const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
            const dir = new THREE.Vector3().subVectors(v2, v1);
            if (dir.length() > 0.35) {
                const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
                const flange = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.55, radius * 1.55, radius * 0.55, 14), flangeMat);
                flange.position.copy(v1).addScaledVector(dir, 0.12);
                flange.quaternion.copy(quat);
                group.add(flange);
            }
            if (i > 0) {
                const elbow = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.18, 12, 12), mat);
                elbow.position.set(p1[0], p1[1], p1[2]);
                group.add(elbow);
            }
        }
        return global.ZRM.compactGroup(group);
    }

    function addRollRotationMark(rollMesh, radius, zEnd, mat) {
        // 両端の目印は同じ動きをするので、1つの部品にして描画の数を減らす
        const ends = new THREE.Group();
        [1, -1].forEach(function (s) {
            const m = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.75, radius * 0.16, 0.015), mat);
            m.position.z = s * zEnd;
            ends.add(m);
        });
        rollMesh.add(global.ZRM.compactGroup(ends).children[0]);
    }

    /**
     * 重量機器の床接地面にソフトな接地影（AOデカール）を配置
     */
    function addContactShadow(scene, mats, x, y, z, w, d) {
        if (!mats || !mats.contactShadowMat) return null;
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.contactShadowMat);
        plane.rotation.x = -Math.PI / 2;
        plane.position.set(x, y + 0.012, z);
        plane.userData.noShadow = true;
        scene.add(plane);
        return plane;
    }

    /**
     * 安全手すり（支柱＋上桟・中桟）生成
     */
    function makeHandrail(p1, p2, height, mat) {
        const g = new THREE.Group();
        const h = height || 0.95;
        const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
        const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
        const len = v1.distanceTo(v2);
        const postCount = Math.max(2, Math.ceil(len / 1.2) + 1);

        for (let i = 0; i < postCount; i++) {
            const t = i / (postCount - 1);
            const px = v1.x + (v2.x - v1.x) * t;
            const py = v1.y + (v2.y - v1.y) * t;
            const pz = v1.z + (v2.z - v1.z) * t;
            g.add(makeCylinderBetween([px, py, pz], [px, py + h, pz], 0.024, mat, 8));
        }
        g.add(makeCylinderBetween([v1.x, v1.y + h, v1.z], [v2.x, v2.y + h, v2.z], 0.026, mat, 8));
        g.add(makeCylinderBetween([v1.x, v1.y + h * 0.52, v1.z], [v2.x, v2.y + h * 0.52, v2.z], 0.020, mat, 8));
        return global.ZRM.compactGroup(g);
    }

    /**
     * H形 / I形鋼構造材生成（軸: 'x' | 'y' | 'z'）
     */
    function makeIBeam(length, h, w, flangeT, webT, mat, axis) {
        const g = new THREE.Group();
        const fl1 = makeBox(w, flangeT, length, mat, 0, (h - flangeT) * 0.5, 0);
        const fl2 = makeBox(w, flangeT, length, mat, 0, -(h - flangeT) * 0.5, 0);
        const web = makeBox(webT, h - flangeT * 2, length, mat, 0, 0, 0);
        g.add(fl1, fl2, web);
        global.ZRM.compactGroup(g);
        if (axis === 'x') {
            g.rotation.y = Math.PI / 2;
        } else if (axis === 'y') {
            g.rotation.x = Math.PI / 2;
        }
        return g;
    }

    /**
     * ボルト締め円形フランジ蓋 / 継手生成（Z軸向き）
     */
    function makeBoltedFlange(radius, thickness, boltCount, mat, boltMat) {
        const g = new THREE.Group();
        g.add(makeZRoll(radius, thickness, mat, 0, 0, 0, 24));
        const bMat = boltMat || mat;
        const cnt = boltCount || 8;
        const bRad = radius * 0.78;
        for (let i = 0; i < cnt; i++) {
            const ang = (Math.PI * 2 / cnt) * i;
            const bolt = makeZRoll(radius * 0.08, thickness + 0.03, bMat, Math.cos(ang) * bRad, Math.sin(ang) * bRad, 0, 6);
            g.add(bolt);
        }
        return global.ZRM.compactGroup(g);
    }

    /**
     * ピローブロック軸受（ロール軸端支持）生成
     */
    function makePillowBlock(shaftRadius, housingMat, capMat) {
        const g = new THREE.Group();
        const r = Math.max(0.06, shaftRadius);
        g.add(makeBox(r * 3.2, r * 0.5, r * 1.4, housingMat, 0, -r * 1.15, 0));
        g.add(makeBox(r * 2.3, r * 2.1, r * 1.2, housingMat, 0, 0, 0));
        g.add(makeZRoll(r * 1.05, r * 1.45, capMat || housingMat, 0, 0, 0, 16));
        // 上部グリースニップル
        g.add(makeBox(r * 0.25, r * 0.35, r * 0.25, capMat || housingMat, 0, r * 1.2, 0));
        return global.ZRM.compactGroup(g);
    }

    /**
     * 丸形ハンドル付き工業バルブ生成
     */
    function makeValveAssembly(scale, bodyMat, wheelMat) {
        const g = new THREE.Group();
        const s = scale || 1.0;
        g.add(new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 12, 10), bodyMat));
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * s, 0.024 * s, 0.22 * s, 10), bodyMat);
        stem.position.y = 0.14 * s;
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11 * s, 0.018 * s, 8, 18), wheelMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.y = 0.25 * s;
        const spoke = makeBox(0.22 * s, 0.018 * s, 0.02 * s, wheelMat, 0, 0.25 * s, 0);
        g.add(stem, wheel, spoke);
        return global.ZRM.compactGroup(g);
    }

    /**
     * ブルドン管式圧力計生成
     */
    function makePressureGauge(radius, mats) {
        const g = new THREE.Group();
        const r = radius || 0.08;
        g.add(makeZRoll(r, 0.04, mats.darkSteel, 0, 0, 0, 18));
        const dial = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 18), mats.gaugeDialMat);
        dial.position.z = 0.022;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, r * 0.9, 8), mats.brass);
        stem.position.y = -r * 1.2;
        g.add(dial, stem);
        return global.ZRM.compactGroup(g);
    }

    /**
     * 放射冷却フィン＋端子箱＋吊りアイボルト付き実機電動機生成（Z軸向き）
     */
    function makeCoolingMotor(radius, length, bodyMat, accentMat) {
        const g = new THREE.Group();
        g.add(makeZRoll(radius, length, bodyMat, 0, 0, 0, 24));
        // 軸方向冷却フィン（12本）
        for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 / 12) * i;
            const fin = makeBox(0.022, radius * 0.12, length * 0.86, bodyMat, 0, 0, 0);
            fin.position.set(Math.cos(ang) * radius * 1.01, Math.sin(ang) * radius * 1.01, 0);
            fin.rotation.z = ang - Math.PI / 2;
            g.add(fin);
        }
        // 前後エンドベル＆フランジ
        g.add(makeZRoll(radius * 0.92, 0.08, accentMat, 0, 0, length * 0.52, 20));
        g.add(makeZRoll(radius * 0.92, 0.08, accentMat, 0, 0, -length * 0.52, 20));
        // 上部端子箱＆吊りラグ
        g.add(makeBox(radius * 0.55, radius * 0.42, radius * 0.6, accentMat, radius * 0.85, radius * 0.35, 0));
        const lug = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.14, radius * 0.035, 8, 14), accentMat);
        lug.position.set(0, radius * 1.12, 0);
        g.add(lug);
        return global.ZRM.compactGroup(g);
    }

    global.ZRM.createMaterials = createMaterials;
    global.ZRM.tagEquipment = tagEquipment;
    global.ZRM.makeBox = makeBox;
    global.ZRM.makeZRoll = makeZRoll;
    global.ZRM.makeCylinderBetween = makeCylinderBetween;
    global.ZRM.makePipeRun = makePipeRun;
    global.ZRM.addRollRotationMark = addRollRotationMark;
    global.ZRM.addContactShadow = addContactShadow;
    global.ZRM.makeHandrail = makeHandrail;
    global.ZRM.makeIBeam = makeIBeam;
    global.ZRM.makeBoltedFlange = makeBoltedFlange;
    global.ZRM.makePillowBlock = makePillowBlock;
    global.ZRM.makeValveAssembly = makeValveAssembly;
    global.ZRM.makePressureGauge = makePressureGauge;
    global.ZRM.makeCoolingMotor = makeCoolingMotor;
})(window);
