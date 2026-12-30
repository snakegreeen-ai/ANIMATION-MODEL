/**
 * V5 3Dシーン・昼間工場ライティング・注視点追従シャドウ・画質切替・カメラ制御
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function createSceneManager(container) {
        if (!container) {
            throw new Error('3Dビューコンテナが見つかりません。');
        }
        if (typeof THREE === 'undefined') {
            throw new Error('Three.jsライブラリが読み込まれていません。');
        }

        const scene = new THREE.Scene();
        // シーン自体は動かさない。自動更新のままだと、毎コマ「子も全部計算し直す」印が付き、隠したラインの計算を止める設定（main.js の showRoot）が無視される
        scene.matrixAutoUpdate = false;
        scene.background = new THREE.Color(0xc3ccd2);
        scene.fog = new THREE.FogExp2(0xc3ccd2, 0.0042);

        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;

        const camera = new THREE.PerspectiveCamera(42, width / height, 0.15, 260);
        camera.position.set(16.5, 11.0, 21.5);

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        } catch (err) {
            throw new Error('WebGLレンダラーを初期化できませんでした: ' + err.message);
        }
        renderer.setSize(width, height);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;       // 画質で変えない（変えると全材質の描画プログラムを作り直す。計算の量は PCF と同じ）
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        const EXPOSURE = 0.66;
        renderer.toneMappingExposure = EXPOSURE;
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.physicallyCorrectLights = false;
        container.appendChild(renderer.domElement);

        /** 金属の反射に使う周囲の絵。GPUの中だけにあるため、描画装置が止まると失われる */
        function buildEnvironment() {
            const envTex = global.ZRM.buildProceduralEnvMap ? global.ZRM.buildProceduralEnvMap(renderer) : null;
            if (envTex) scene.environment = envTex;
        }
        buildEnvironment();

        // 視点の操作。カーソルの指す場所は、機器の選択と同じ当たり判定で調べる（interactionManager が登録する）
        let picker = null;
        const controls = global.ZRM.createViewControls(camera, renderer.domElement, function (x, y) { return picker ? picker(x, y) : null; });
        controls.target.set(0, 1.4, -1.0);

        // 天窓・側窓から回り込む拡散光
        const hemiLight = new THREE.HemisphereLight(0xeaf1f6, 0x9a958c, 0.22);
        scene.add(hemiLight);

        // 天窓からの主光源（影はカメラ注視点に追従させ、長大なPLTCM全域で有効にする）
        const LIGHT_DIR = new THREE.Vector3(0.34, 1.0, 0.46).normalize();
        const LIGHT_DIST = 46;
        const mainDirLight = new THREE.DirectionalLight(0xfff5e6, 2.6);
        mainDirLight.castShadow = true;
        mainDirLight.shadow.camera.near = 4;
        mainDirLight.shadow.camera.far = 92;
        mainDirLight.shadow.bias = -0.0003;
        mainDirLight.shadow.normalBias = 0.022;
        scene.add(mainDirLight, mainDirLight.target);

        // 反対側の窓からの弱い補助光
        const rimLight = new THREE.DirectionalLight(0xdce9f4, 0.42);
        rimLight.position.set(-18, 14, -20);
        scene.add(rimLight);

        // ライン別の局所照明（切替時に強度だけを変え、シェーダー再生成を避ける）
        const millSpot = new THREE.SpotLight(0xfff6e4, 0, 22, Math.PI / 4, 0.6, 1.2);
        millSpot.position.set(0, 9.2, 5.5);
        millSpot.target.position.set(0, 1.6, 0);
        scene.add(millSpot, millSpot.target);
        const lampA = new THREE.PointLight(0xeef4ff, 0, 24, 1.6);
        const lampB = new THREE.PointLight(0xeef4ff, 0, 24, 1.6);
        const lampC = new THREE.PointLight(0xf6f3ea, 0, 16, 1.6);
        scene.add(lampA, lampB, lampC);

        const LINE_LIGHTS = {
            zrm: { spot: 0.9, a: [-6.0, -0.7, -4.5, 1.5], b: [6.0, -0.7, -4.5, 1.5], c: [0, 3.2, -11.5, 1.1] },
            pltcm: { spot: 0, a: [37.0, -0.8, 3.8, 1.5], b: [-15.0, -0.6, 0.0, 1.3], c: [37.0, 3.4, -8.0, 1.1] },
            cgl: { spot: 0, a: [61.6, -0.8, 1.5, 1.4], b: [-2.0, -0.7, -0.5, 1.4], c: [-1.0, 3.2, -9.0, 1.1] },
            steel: { spot: 0, a: [-30.0, 3.4, 1.5, 1.4], b: [1.5, 4.6, 5.5, 1.4], c: [24.0, 4.0, 3.0, 1.2] },
            hsm: { spot: 0, a: [84.6, -0.8, 1.5, 1.5], b: [-66.0, 2.2, -8.0, 1.4], c: [22.0, 3.2, -9.0, 1.1] }
        };

        let frameNo = 0;
        let roomLit = false;
        let lineLit = 'zrm';
        /**
         * 工場の照明を落として、赤熱した板の光を見せる（熱延だけで使う）。
         * 光源の数は変えないため、材質の作り直しは起きない
         */
        const DAY = { sky: new THREE.Color(0xc3ccd2), fog: 0.0042, sun: 2.6, rim: 0.42, hemi: 0.22, exposure: EXPOSURE };
        const DIM = { sky: new THREE.Color(0x3a434b), fog: 0.0060, sun: 0.88, rim: 0.18, hemi: 0.11, exposure: 0.45 };
        const LAMP_C = new THREE.Color(0xf6f3ea);
        const GLOW_C = new THREE.Color(0xff6a24);
        const ARC_C = new THREE.Color(0xc4dcff);
        let plantDim = true;
        function applyPlantLight() {
            const q = plantDim && lineLit === 'hsm' ? DIM : DAY;
            scene.background.copy(q.sky);
            scene.fog.color.copy(q.sky);
            scene.fog.density = q.fog;
            mainDirLight.intensity = q.sun;
            rimLight.intensity = q.rim;
            hemiLight.intensity = q.hemi;
            renderer.toneMappingExposure = q.exposure;
            arcShown = 0;
            frameNo = 0;
        }
        /**
         * 溶接の強い光を見ている間は、カメラの絞りのように周りを少しずつ暗くする（k: 0=通常〜1）。
         * 急な明暗の変化を避けるため、約0.5秒かけて変える
         */
        let arcLevel = 0;
        let arcShown = 0;
        const ARC_SKY = new THREE.Color(0x4a545d);
        function setArcLevel(target) {
            arcLevel += (target - arcLevel) * 0.08;
            if (Math.abs(target - arcLevel) < 0.01) arcLevel = target;
            if (Math.abs(arcLevel - arcShown) < 1e-4) return;
            arcShown = arcLevel;
            const q = plantDim && lineLit === 'hsm' ? DIM : DAY;
            renderer.toneMappingExposure = q.exposure * (1 - 0.52 * arcLevel);
            scene.background.copy(q.sky).lerp(ARC_SKY, arcLevel);
        }
        function setPlantDim(flag) { plantDim = Boolean(flag); applyPlantLight(); }
        /** 赤熱した板が周りを照らす光。at=[x, y, z, 強さ]。無い時は null */
        function setHotGlow(at) {
            if (roomLit) { setArcLevel(0); return; }
            const on = Array.isArray(at) && at.length >= 4 && at.slice(0, 4).every(isFinite) && at[3] > 0;
            setArcLevel(on && at[4] === 'arc' ? 1 : 0);
            const base = (LINE_LIGHTS[lineLit] || LINE_LIGHTS.zrm).c;
            lampC.color.copy(on ? (at[4] === 'arc' ? ARC_C : GLOW_C) : LAMP_C);     // 'arc' は溶接の青白い光
            lampC.position.set(on ? at[0] : base[0], on ? at[1] : base[1], on ? at[2] : base[2]);
            lampC.intensity = on ? at[3] : base[3];
        }
        function setLineLighting(lineId) {
            const cfg = Object.prototype.hasOwnProperty.call(LINE_LIGHTS, lineId) ? LINE_LIGHTS[lineId] : LINE_LIGHTS.zrm;
            lineLit = lineId;
            millSpot.intensity = cfg.spot;
            [[lampA, cfg.a], [lampB, cfg.b], [lampC, cfg.c]].forEach(function (p) {
                p[0].position.set(p[1][0], p[1][1], p[1][2]);
                p[0].intensity = p[1][3];
            });
            lampC.color.copy(LAMP_C);
            applyPlantLight();
        }

        /** 電気室の中を見る間だけ、局所照明を室内へ移す。lamps は [x, y, z, 強さ] を3つ、戻す時は null */
        function setRoomLamps(lamps) {
            if (!Array.isArray(lamps) || lamps.length !== 3) {
                if (roomLit) { roomLit = false; setLineLighting(lineLit); }
                return;
            }
            roomLit = true;
            lampC.color.copy(LAMP_C);
            [lampA, lampB, lampC].forEach(function (l, i) {
                l.position.set(lamps[i][0], lamps[i][1], lamps[i][2]);
                l.intensity = lamps[i][3];
            });
        }

        // 注視点と視距離に合わせて影の範囲を更新（影の揺れを防ぐため画素単位で位置を丸める）
        const lightQuat = new THREE.Quaternion().setFromRotationMatrix(
            new THREE.Matrix4().lookAt(LIGHT_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
        const lightQuatInv = lightQuat.clone().invert();
        const shadowCenter = new THREE.Vector3();
        let shadowHalf = 0;

        function updateShadowFrame() {
            const dist = camera.position.distanceTo(controls.target);
            const want = dist < 7 ? 10 : (dist < 16 ? 18 : (dist < 34 ? 30 : 46));
            const cam = mainDirLight.shadow.camera;
            if (want !== shadowHalf) {
                shadowHalf = want;
                cam.left = -want;
                cam.right = want;
                cam.top = want;
                cam.bottom = -want;
                cam.updateProjectionMatrix();
            }
            const texel = (shadowHalf * 2) / mainDirLight.shadow.mapSize.width;
            shadowCenter.copy(controls.target).applyQuaternion(lightQuatInv);
            shadowCenter.x = Math.round(shadowCenter.x / texel) * texel;
            shadowCenter.y = Math.round(shadowCenter.y / texel) * texel;
            shadowCenter.applyQuaternion(lightQuat);
            // 範囲が動いた時は即時更新。ただし視点を動かして負荷を下げている間は、毎コマの描き直しを避ける
            if (!pipeline.isLite() && !mainDirLight.target.position.equals(shadowCenter)) frameNo = 0;
            mainDirLight.target.position.copy(shadowCenter);
            mainDirLight.position.copy(shadowCenter).addScaledVector(LIGHT_DIR, LIGHT_DIST);
        }

        // 描画先の大きさを変えると、中身が消えて黒くなる。次に描くまでの間を、空と同じ色で埋めておく
        const blank = new THREE.Scene();
        let dirty = true;
        function fillBlank() {
            dirty = true;
            blank.background = scene.background;
            const need = renderer.shadowMap.needsUpdate;
            renderer.render(blank, camera);
            renderer.shadowMap.needsUpdate = need;
        }

        // 影は画質に応じた間隔で更新する（動きは滑らかなまま、影の再描画負荷だけを下げる）
        renderer.shadowMap.autoUpdate = false;
        let shadowEvery = 1;
        const LITE_SHADOW_EVERY = 6;

        setLineLighting('zrm');

        let preparer = null;
        const pipeline = global.ZRM.createRenderPipeline(renderer, scene, camera, function (preset) {
            shadowEvery = Math.max(1, Math.floor(preset.shadowEvery) || 1);
            frameNo = 0;
            mainDirLight.castShadow = preset.shadows;
            mainDirLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
            if (mainDirLight.shadow.map) {
                mainDirLight.shadow.map.dispose();
                mainDirLight.shadow.map = null;
            }
            fillBlank();
            if (preparer) preparer.start();          // 描き方が変わった分を、小分けにして用意する
        });
        preparer = global.ZRM.createGpuPreparer(renderer, scene, camera, {
            getForm: pipeline.getForm,
            getDim: global.ZRM.materialStates.dimOf
        });
        pipeline.applyQuality();

        // 見えない部品の描画省略（囲いの情報は表示中のラインから受け取る）
        let enclosureSource = null;
        const culler = global.ZRM.createDetailCuller(scene, camera, {
            getMinRadiusPx: function () { return pipeline.getMinPartPx(); },
            getEnclosure: function () { return enclosureSource ? enclosureSource() : null; }
        });
        /** 表示ラインの切替時に呼ぶ。source は閉じた囲いを返す関数（無ければ null） */
        function setCullingScope(source) {
            enclosureSource = typeof source === 'function' ? source : null;
            culler.collect();
        }

        function render() {
            dirty = false;
            culler.update(renderer.domElement.clientHeight);
            const every = pipeline.isLite() ? Math.max(shadowEvery, LITE_SHADOW_EVERY) : shadowEvery;
            if (frameNo % every === 0) renderer.shadowMap.needsUpdate = true;
            frameNo = (frameNo + 1) % 60000;
            pipeline.render();
        }

        /** 描画装置の停止から戻った時に、GPUの中にしか無かった物（反射・影・合成用の画面）を作り直す */
        function restoreGpu() {
            preparer.reset();
            buildEnvironment();
            pipeline.restore();
            frameNo = 0;
        }

        /** 画面を離れて戻った時。影を作り直し、描画先に古い絵や空白が残らないようにする */
        function wake() { frameNo = 0; dirty = true; }

        let cameraTween = null;

        function flyTo(posArr, targetArr, durationMs) {
            if (!Array.isArray(posArr) || !Array.isArray(targetArr)) return;
            controls.stop();
            cameraTween = {
                startPos: camera.position.clone(),
                endPos: new THREE.Vector3(posArr[0], posArr[1], posArr[2]),
                startTarget: controls.target.clone(),
                endTarget: new THREE.Vector3(targetArr[0], targetArr[1], targetArr[2]),
                elapsed: 0,
                duration: (durationMs || 750) / 1000
            };
        }

        controls.addEventListener('start', function () {
            cameraTween = null;
        });

        function update(dt) {
            if (cameraTween) {
                cameraTween.elapsed += dt;
                const rawT = Math.min(1, cameraTween.elapsed / cameraTween.duration);
                const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
                camera.position.lerpVectors(cameraTween.startPos, cameraTween.endPos, t);
                controls.target.lerpVectors(cameraTween.startTarget, cameraTween.endTarget, t);
                if (rawT >= 1) cameraTween = null;
            }
            controls.update(dt);
            if (pipeline.trackMotion(dt, Boolean(cameraTween) || controls.isMoving())) frameNo = 0;
            updateShadowFrame();
        }

        function resize() {
            const w = container.clientWidth || window.innerWidth;
            const h = container.clientHeight || window.innerHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
            fillBlank();
        }

        window.addEventListener('resize', resize);

        return {
            scene: scene,
            camera: camera,
            renderer: renderer,
            controls: controls,
            flyTo: flyTo,
            /** 今の視点。移動の途中なら、その行き先を返す */
            getPose: function () {
                return cameraTween ? { pos: cameraTween.endPos.toArray(), target: cameraTween.endTarget.toArray() } : { pos: camera.position.toArray(), target: controls.target.toArray() };
            },
            setPicker: function (fn) { picker = typeof fn === 'function' ? fn : null; },
            /** 描画装置への送り込みを小分けにする処理。機器を選んだ時の減光の分も、先に用意する */
            preparer: preparer,
            /** 描画先の大きさを変えた後、まだ描いていないか */
            isDirty: function () { return dirty; },
            /** 視点の移動を途中で止める（溶接点を追う視点が、カメラを引き継ぐ時） */
            stopFly: function () { cameraTween = null; },
            update: update,
            resize: resize,
            render: render,
            restoreGpu: restoreGpu,
            wake: wake,
            pipeline: pipeline,
            culler: culler,
            setCullingScope: setCullingScope,
            mainLight: mainDirLight,
            setLineLighting: setLineLighting,
            setRoomLamps: setRoomLamps,
            setPlantDim: setPlantDim,
            isPlantDim: function () { return plantDim; },
            setHotGlow: setHotGlow
        };
    }

    global.ZRM.createSceneManager = createSceneManager;
})(window);
