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
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.66;
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.physicallyCorrectLights = false;
        container.appendChild(renderer.domElement);

        if (global.ZRM.buildProceduralEnvMap) {
            const envTex = global.ZRM.buildProceduralEnvMap(renderer);
            if (envTex) {
                scene.environment = envTex;
            }
        }

        const controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.07;
        controls.maxPolarAngle = Math.PI * 0.85;
        controls.minDistance = 0.8;
        controls.maxDistance = 68;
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
            cgl: { spot: 0, a: [53.0, -0.8, 1.5, 1.4], b: [-2.0, -0.7, -0.5, 1.4], c: [-1.0, 3.2, -9.0, 1.1] },
            steel: { spot: 0, a: [-30.0, 3.4, 1.5, 1.4], b: [1.5, 4.6, 5.5, 1.4], c: [24.0, 4.0, 3.0, 1.2] },
            hsm: { spot: 0, a: [84.6, -0.8, 1.5, 1.5], b: [-66.0, 2.2, -8.0, 1.4], c: [22.0, 3.2, -9.0, 1.1] }
        };

        let roomLit = false;
        let lineLit = 'zrm';
        function setLineLighting(lineId) {
            const cfg = Object.prototype.hasOwnProperty.call(LINE_LIGHTS, lineId) ? LINE_LIGHTS[lineId] : LINE_LIGHTS.zrm;
            lineLit = lineId;
            millSpot.intensity = cfg.spot;
            [[lampA, cfg.a], [lampB, cfg.b], [lampC, cfg.c]].forEach(function (p) {
                p[0].position.set(p[1][0], p[1][1], p[1][2]);
                p[0].intensity = p[1][3];
            });
        }
        setLineLighting('zrm');

        /** 電気室の中を見る間だけ、局所照明を室内へ移す。lamps は [x, y, z, 強さ] を3つ、戻す時は null */
        function setRoomLamps(lamps) {
            if (!Array.isArray(lamps) || lamps.length !== 3) {
                if (roomLit) { roomLit = false; setLineLighting(lineLit); }
                return;
            }
            roomLit = true;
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
            if (!mainDirLight.target.position.equals(shadowCenter)) frameNo = 0; // 範囲が動いた時は即時更新
            mainDirLight.target.position.copy(shadowCenter);
            mainDirLight.position.copy(shadowCenter).addScaledVector(LIGHT_DIR, LIGHT_DIST);
        }

        // 影は画質に応じた間隔で更新する（動きは滑らかなまま、影の再描画負荷だけを下げる）
        renderer.shadowMap.autoUpdate = false;
        let shadowEvery = 1;
        let frameNo = 0;

        const pipeline = global.ZRM.createRenderPipeline(renderer, scene, camera, function (preset) {
            shadowEvery = Math.max(1, Math.floor(preset.shadowEvery) || 1);
            frameNo = 0;
            mainDirLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
            if (mainDirLight.shadow.map) {
                mainDirLight.shadow.map.dispose();
                mainDirLight.shadow.map = null;
            }
            const type = preset.shadowSoft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
            if (renderer.shadowMap.type !== type) {
                renderer.shadowMap.type = type;
                scene.traverse(function (o) {
                    if (!o.isMesh) return;
                    (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.needsUpdate = true; });
                });
            }
        });
        pipeline.applyQuality();

        // 見えない部品の描画省略（囲いの情報は表示中のラインから受け取る）
        let enclosureSource = null;
        const culler = global.ZRM.createDetailCuller(scene, camera, {
            getMinRadiusPx: function () { return pipeline.getPreset().minPartPx; },
            getEnclosure: function () { return enclosureSource ? enclosureSource() : null; }
        });
        /** 表示ラインの切替時に呼ぶ。source は閉じた囲いを返す関数（無ければ null） */
        function setCullingScope(source) {
            enclosureSource = typeof source === 'function' ? source : null;
            culler.collect();
        }

        function render() {
            culler.update(renderer.domElement.clientHeight);
            if (frameNo % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
            frameNo = (frameNo + 1) % 60000;
            pipeline.render();
        }

        let cameraTween = null;

        function flyTo(posArr, targetArr, durationMs) {
            if (!Array.isArray(posArr) || !Array.isArray(targetArr)) return;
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
            controls.update();
            updateShadowFrame();
        }

        function resize() {
            const w = container.clientWidth || window.innerWidth;
            const h = container.clientHeight || window.innerHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        }

        window.addEventListener('resize', resize);

        return {
            scene: scene,
            camera: camera,
            renderer: renderer,
            controls: controls,
            flyTo: flyTo,
            update: update,
            resize: resize,
            render: render,
            pipeline: pipeline,
            culler: culler,
            setCullingScope: setCullingScope,
            mainLight: mainDirLight,
            setLineLighting: setLineLighting,
            setRoomLamps: setRoomLamps
        };
    }

    global.ZRM.createSceneManager = createSceneManager;
})(window);
