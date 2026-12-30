/**
 * V26 描画装置（GPU）への送り込みを小分けにする
 * ラインの切替・画質の変更・描画装置の復帰の直後は、描画プログラムの作成と、形状・画像の転送が1コマに集中し、
 * 描画装置が長く応答しなくなる。これが続くと、OSやブラウザが描画装置を止め、3Dの画面だけが黒くなる。
 * そこで、画面には出さない1画素の描画先へ少しずつ描き、毎回終わりを待ってから次へ進む。
 * V30 描画プログラムは、先にまとめて頼んで並列に作らせ、できてから本番の用意をする。
 * 1個ずつ作って待つと約40個で10秒かかり、PCの性能を上げても縮まらなかった（1個ずつの作業は並列にならないため）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const BUDGET_MS = 40;            // 1コマに使う時間の目安
    const WARM_MS = 12000;           // 並列に作らせた物を待つ時間の上限。過ぎたら、待たずに本番の用意へ進む
    const DONE_KHR = 0x91B1;         // COMPLETION_STATUS_KHR：待たずに、できたかだけを聞く
    const TIMEOUT_MS = 20000;        // これを超えたら打ち切り、残りは通常の描画に任せる
    // 1回に送る量の上限（どれか1つに達したら区切る）
    const CHUNK = Object.freeze({ meshes: 40, vertices: 120000, pixels: 3000000, release: 200 });

    /**
     * @param {Object} opt { getForm(): { key, screen }（今の画質の描き方。screen=画面へ直接描く）, getDim(mesh): 減光用の材質 または null }
     */
    function createGpuPreparer(renderer, scene, camera, opt) {
        const stage = new THREE.Scene();
        stage.matrixWorldAutoUpdate = false;
        const layers = new THREE.Layers();
        const pixel = new Uint8Array(4);
        const noop = function () {};
        let targets = null;
        let geoReady = new WeakSet();
        let texReady = new WeakSet();
        let matReady = new WeakMap();        // 材質 → 用意の済んだ描き方の集まり
        let spare = [];                      // 減光用のプログラムを残しておくための材質
        let away = [];                       // これから手放す物
        let jobs = [];
        let warm = [];                       // 並列に作らせる分
        let ghosts = [];                     // 並列に作らせるための、材質の代役
        let making = [];                     // 作っている途中のプログラム
        let warmTotal = 0;
        let warmAt = 0;
        let meshes = [];
        let lights = [];
        let total = 0;
        let done = 0;
        let formKey = '';
        let startedAt = 0;

        const listOf = function (m) { return (Array.isArray(m) ? m : [m]).filter(Boolean); };
        function isReady(m) { const s = matReady.get(m); return Boolean(s && s.has(formKey)); }
        function markReady(m) { if (!matReady.has(m)) matReady.set(m, new Set()); matReady.get(m).add(formKey); }

        /** 部品の代役。元の部品の表示・位置・親子には触れない */
        function standIn(o, material) {
            return Object.create(o, {
                visible: { value: true }, frustumCulled: { value: false }, children: { value: [] }, layers: { value: layers },
                material: { value: material, writable: true }, onBeforeRender: { value: noop }, onAfterRender: { value: noop }
            });
        }

        /**
         * 画面と同じ描き方の、1画素の描画先。
         * isXRRenderTarget を立てると、画面へ描く時と同じ色の変換になり、同じ描画プログラムが使われる
         */
        function ensureTargets() {
            if (targets) return;
            targets = { screen: new THREE.WebGLRenderTarget(1, 1), buffer: new THREE.WebGLRenderTarget(1, 1) };
            targets.screen.texture.encoding = renderer.outputEncoding;
            targets.screen.isXRRenderTarget = true;
        }

        function inForm(fn) {
            ensureTargets();
            const screen = opt.getForm().screen;
            const target = screen ? targets.screen : targets.buffer;
            const tone = renderer.toneMapping;
            const shadow = renderer.shadowMap.needsUpdate;
            const before = renderer.getRenderTarget();
            stage.environment = scene.environment;
            stage.fog = scene.fog;
            renderer.shadowMap.needsUpdate = false;          // 影はここでは描かない
            if (!screen) renderer.toneMapping = THREE.NoToneMapping;
            try {
                renderer.setRenderTarget(target);
                fn(target);
            } finally {
                stage.children = [];
                renderer.toneMapping = tone;
                renderer.shadowMap.needsUpdate = shadow;
                renderer.setRenderTarget(before);
            }
        }

        function compileOne(job) {
            let m = job.material;
            let extra = false;
            if (job.dim) {
                m = opt.getDim(job.mesh);
                if (!m) return;
                extra = m.userData.spareDim === true;
            }
            const before = renderer.info.programs.length;
            inForm(function () {
                stage.children = lights.concat(standIn(job.mesh, m));
                renderer.compile(stage, camera);
            });
            // この場限りの材質は、新しいプログラムを作った時だけ残す（捨てるとプログラムも消えるため）
            if (extra) { if (renderer.info.programs.length > before) spare.push(m); else m.dispose(); }
        }

        /**
         * 並列に作らせる。本番と同じ描画プログラムを、材質の代役で頼むだけで、できるのを待たない。
         * できた物はブラウザの中に残るため、本番で同じ物を頼んだ時はすぐに用意できる
         */
        function warmOne(job) {
            const m = job.dim ? opt.getDim(job.mesh) : job.material;
            if (!m) return;
            const g = Object.create(m, { _listeners: { value: undefined, writable: true } });
            const gl = renderer.getContext();
            const check = renderer.debug.checkShaderErrors;
            const n = renderer.info.programs.length;
            renderer.debug.checkShaderErrors = false;
            gl.getProgramParameter = function () { return 0; };          // 中身を聞くと、できるまで待たされる
            try {
                inForm(function () {
                    stage.children = lights.concat(standIn(job.mesh, g));
                    renderer.compile(stage, camera);
                });
            } finally {
                delete gl.getProgramParameter;
                renderer.debug.checkShaderErrors = check;
                ghosts.push(g);
                if (job.dim && m.userData.spareDim === true) ghosts.push(m);
            }
            renderer.info.programs.slice(n).forEach(function (p) { making.push(p.program); });
        }
        function endWarm() {
            ghosts.forEach(function (g) { g.dispose(); });
            ghosts = [];
            making = [];
            warm = [];
        }
        /** まだできていない物があれば true */
        function isMaking() {
            if (!making.length) return false;
            const gl = renderer.getContext();
            making = making.filter(function (p) { return !gl.getProgramParameter(p, DONE_KHR); });
            return making.length > 0 && performance.now() - warmAt < WARM_MS;
        }

        /** 次のひとかたまりを描く。画素を読み戻して、描画装置が終わるまで待つ */
        function drawChunk() {
            const list = [];
            const w = { vertices: 0, pixels: 0 };
            while (meshes.length && list.length < CHUNK.meshes && w.vertices < CHUNK.vertices && w.pixels < CHUNK.pixels) {
                const o = meshes.pop();
                done += 1;
                const pos = o.geometry.attributes && o.geometry.attributes.position;
                if (!geoReady.has(o.geometry)) w.vertices += pos ? pos.count : 0;
                geoReady.add(o.geometry);
                listOf(o.material).forEach(function (m) {
                    Object.keys(m).forEach(function (k) {
                        const t = m[k];
                        if (!t || !t.isTexture || texReady.has(t)) return;
                        texReady.add(t);
                        const img = t.image;
                        const px = img ? Number(img.width) * Number(img.height) : 0;
                        w.pixels += px > 0 ? px : 0;
                    });
                });
                list.push(standIn(o, o.material));
            }
            inForm(function (target) {
                stage.children = lights.concat(list);
                renderer.render(stage, camera);
                renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
            });
        }

        /** 使わなくなった物を少しだけ手放し、描画装置が終わるまで待つ */
        function releaseChunk() {
            away.splice(-CHUNK.release).forEach(function (x) { x.dispose(); done += 1; });
            inForm(function (target) { renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel); });
        }
        /** 手放す物を入れ替える。前の分の残りは、また使うラインの物かもしれないので引き継がない（呼ぶ側が毎回すべて渡す） */
        function release(list) { away = (Array.isArray(list) ? list : []).filter(function (x) { return x && typeof x.dispose === 'function'; }); }

        function clear() { endWarm(); warmTotal = 0; jobs = []; meshes = []; lights = []; total = 0; done = 0; }
        /** 打ち切り。送る分は通常の描画に任せ、手放す分はここで済ませる */
        function abort() {
            const rest = away;
            away = [];
            clear();
            rest.forEach(function (x) { try { x.dispose(); } catch (e) { /* 1つの失敗で残りを止めない */ } });
        }

        /** 表示中のラインのうち、まだ送っていない物を調べて始める。送る物が無ければ false */
        function start() {
            clear();
            formKey = String(opt.getForm().key);
            const seen = new Set();
            scene.traverseVisible(function (o) { if (o.isLight) lights.push(o); });
            scene.children.forEach(function (c) {
                if (!c.visible) return;
                c.traverse(function (o) {
                    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite) || !o.geometry || !o.material) return;
                    const mats = listOf(o.material);
                    let need = !geoReady.has(o.geometry);
                    mats.forEach(function (m) {
                        if (isReady(m)) return;
                        need = true;
                        if (seen.has(m)) return;
                        seen.add(m);
                        jobs.push({ mesh: o, material: m, dim: false });
                        if (mats.length === 1) jobs.push({ mesh: o, material: m, dim: true });
                    });
                    if (need) meshes.push(o);
                });
            });
            if (renderer.getContext().getExtension('KHR_parallel_shader_compile')) warm = jobs.slice();
            warmTotal = warm.length;
            warmAt = performance.now();
            total = away.length + warm.length + jobs.length + meshes.length;
            startedAt = performance.now();
            return total > 0;
        }

        const isActive = function () { return away.length + warm.length + ghosts.length + jobs.length + meshes.length > 0; };

        /** 1コマ分だけ進める。残りがあれば true */
        function step(budgetMs) {
            if (!isActive()) return false;
            const t0 = performance.now();
            const limit = budgetMs > 0 && isFinite(budgetMs) ? budgetMs : BUDGET_MS;
            try {
                do {
                    if (away.length) releaseChunk();
                    else if (warm.length) { warmOne(warm.pop()); done += 1; }
                    else if (ghosts.length) {
                        if (isMaking()) return true;             // 待つ間は手を離し、画面を固めない
                        endWarm();
                        startedAt = performance.now();
                    }
                    else if (jobs.length) {
                        const j = jobs.pop();
                        done += 1;
                        compileOne(j);
                        if (!j.dim) markReady(j.material);
                    } else drawChunk();
                } while (isActive() && performance.now() - t0 < limit);
            } catch (e) {
                console.error('描画の準備を途中でやめました', e);     // 残りは、映った時に通常の描画で送られる
                abort();
            }
            if (isActive() && performance.now() - startedAt > TIMEOUT_MS) abort();
            return isActive();
        }

        /** 描画装置から手放したラインを、送っていない扱いに戻す */
        function forget(roots) {
            (Array.isArray(roots) ? roots : []).forEach(function (r) {
                if (!r || typeof r.traverse !== 'function') return;
                r.traverse(function (o) {
                    if (o.geometry) geoReady.delete(o.geometry);
                    listOf(o.material).forEach(function (m) { Object.keys(m).forEach(function (k) { if (m[k] && m[k].isTexture) texReady.delete(m[k]); }); });
                });
            });
        }

        /** 描画装置が止まると中身がすべて失われるため、最初からやり直す */
        function reset() {
            away = [];
            clear();
            geoReady = new WeakSet();
            texReady = new WeakSet();
            matReady = new WeakMap();
            spare = [];
            targets = null;
        }

        return {
            release: release, start: start, step: step, isActive: isActive, forget: forget, reset: reset,
            /** ブラウザが描画プログラムを作っていて、こちらは待つだけの間 true */
            isWaiting: function () { return !warm.length && making.length > 0; },
            /** 0〜1 */
            getProgress: function () { return total > 0 ? Math.min(1, done / total) : 1; }
        };
    }

    global.ZRM.createGpuPreparer = createGpuPreparer;
})(window);
