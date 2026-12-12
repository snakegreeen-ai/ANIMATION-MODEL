/**
 * V3 3Dシーン・実工場高天井ライティング・4096ソフトシャドウ・カメラ制御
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
        scene.background = new THREE.Color(0x090d14);
        scene.fog = new THREE.FogExp2(0x090d14, 0.0085);

        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;

        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 220);
        camera.position.set(16.5, 11.0, 21.5);

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        } catch (err) {
            throw new Error('WebGLレンダラーを初期化できませんでした: ' + err.message);
        }
        renderer.setSize(width, height);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.06;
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

        // 環境光は低く抑えて陰影の立体感（AO感）を残す
        const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.34);
        scene.add(hemiLight);

        // 主高天井指向性ライト（高解像度 4096 シャドウ）
        const mainDirLight = new THREE.DirectionalLight(0xf8fafc, 2.15);
        mainDirLight.position.set(16, 28, 18);
        mainDirLight.castShadow = true;
        mainDirLight.shadow.mapSize.width = 4096;
        mainDirLight.shadow.mapSize.height = 4096;
        mainDirLight.shadow.camera.near = 2;
        mainDirLight.shadow.camera.far = 85;
        mainDirLight.shadow.camera.left = -26;
        mainDirLight.shadow.camera.right = 26;
        mainDirLight.shadow.camera.top = 22;
        mainDirLight.shadow.camera.bottom = -22;
        mainDirLight.shadow.bias = -0.0004;
        scene.add(mainDirLight);

        // 背面クールリムライト（金属エッジを際立たせる）
        const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
        rimLight.position.set(-18, 14, -20);
        scene.add(rimLight);

        // ミル直上ハイベイスポットライト（20段ミル＋帯鋼のスペキュラ強調）
        const millSpot = new THREE.SpotLight(0xfffbeb, 1.8, 22, Math.PI / 4, 0.45, 1.2);
        millSpot.position.set(0, 9.2, 2.5);
        millSpot.target.position.set(0, 1.6, 0);
        scene.add(millSpot, millSpot.target);

        // ミル内部ロール照光
        const millInteriorLight = new THREE.PointLight(0xfffbeb, 1.25, 6.0);
        millInteriorLight.position.set(0, 1.85, 1.25);
        scene.add(millInteriorLight);

        // 地下B1Fピット照明（水銀灯風クール光）
        const basementLight1 = new THREE.PointLight(0xdbeafe, 1.35, 22);
        basementLight1.position.set(-6.0, -0.6, -4.5);
        const basementLight2 = new THREE.PointLight(0xdbeafe, 1.35, 22);
        basementLight2.position.set(6.0, -0.6, -4.5);
        scene.add(basementLight1, basementLight2);

        // 電気室照明
        const elecLight = new THREE.PointLight(0xf1f5f9, 1.25, 18);
        elecLight.position.set(0, 3.2, -11.5);
        scene.add(elecLight);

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
            resize: resize
        };
    }

    global.ZRM.createSceneManager = createSceneManager;
})(window);
