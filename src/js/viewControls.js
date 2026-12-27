/**
 * V17 視点の操作（マウス・タッチ・歩く視点）
 * ・ホイールは、カーソルの指す場所へなめらかに近づく
 * ・左ドラッグは、つかんだ場所を中心に回る。右ドラッグ（中ボタンも同じ）は、つかんだ場所がカーソルに付いてくる
 * ・動きの追いつく速さは秒で決めるため、コマ数が変わっても操作感が変わらない
 * カメラと注視点の位置は外から直接書き換えてよい（視点の移動や、溶接点を追う視点が使う）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const DRAG_PX = 4;            // これより動いたらドラッグとみなす（画素）
    const FOLLOW = 22;            // ドラッグに追いつく速さ（1/秒）
    const ZOOM_FOLLOW = 13;       // ホイールの拡大に追いつく速さ（1/秒）
    const ZOOM_STEP = 0.15;       // ホイール1目盛りの拡大量（距離の比の対数）
    const MIN_GAP = 0.45;         // 物の表面へ近づける限界（m）
    const EYE = 1.6;              // 歩く視点の目の高さ（m）
    const WALK_V = 2.4;           // 歩く速さ（m/s）。Shiftで3倍
    const REST = 0.22;            // 操作が終わったとみなすまでの時間（秒）
    const FLOOR_GAP = 0.25;       // 床の上から回す時、床へ潜らないように残す高さ（m）
    const BOX = Object.freeze({ min: Object.freeze([-140, -9, -75]), max: Object.freeze([140, 45, 75]) });   // 注視点を置ける範囲
    const WALK_KEYS = Object.freeze({ KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] });

    const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

    /**
     * pick(clientX, clientY) : 画面の位置にある物の場所（Vector3）。無ければ null
     */
    function createViewControls(camera, dom, pick) {
        const events = new THREE.EventDispatcher();
        const target = new THREE.Vector3();
        const UP = new THREE.Vector3(0, 1, 0);
        const fwd = new THREE.Vector3();
        const right = new THREE.Vector3();
        const up = new THREE.Vector3();
        const tmp = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const pivot = new THREE.Vector3();
        const anchor = new THREE.Vector3();
        const pan = new THREE.Vector3();
        const pointers = new Map();
        const keys = new Set();
        const ray = new THREE.Raycaster();
        const ndc = new THREE.Vector2();

        let yaw = 0;                 // まだカメラへ反映していない回転・拡大
        let pitch = 0;
        let zoom = 0;
        let mode = null;             // 'rotate' | 'pan' | 'touch'
        let dragging = false;
        let travel = 0;              // 押してからの最大の移動量（クリックとの区別に使う）
        let rest = Infinity;         // 最後の操作からの時間
        let perPx = 0;               // 1画素あたりの移動量（m）
        let pinch = null;
        let anchorAt = null;
        let walk = false;
        let run = false;

        const api = {
            target: target,
            minDistance: 0.8,
            maxDistance: 68,
            minPolarAngle: 0.02,
            maxPolarAngle: Math.PI * 0.85,
            rotateSpeed: 1,
            /** 注視点から中心を動かさない（溶接点を追う視点が使う） */
            lockTarget: false
        };

        function height() { return Math.max(1, dom.clientHeight || 600); }
        function axes() {
            fwd.copy(target).sub(camera.position);
            if (!(fwd.lengthSq() > 1e-9)) fwd.set(0, 0, -1);
            fwd.normalize();
            right.crossVectors(fwd, UP);
            if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
            right.normalize();
            up.crossVectors(right, fwd).normalize();
        }
        function distance() { return camera.position.distanceTo(target); }

        /** 画面の位置が指す場所。物が無ければ床、床も無ければ注視点と同じ奥行きの点を返す */
        function pointAt(x, y, out) {
            const hit = pick ? pick(x, y) : null;
            if (hit) return out.copy(hit);
            const r = dom.getBoundingClientRect();
            ndc.set(((x - r.left) / Math.max(1, r.width)) * 2 - 1, 1 - ((y - r.top) / Math.max(1, r.height)) * 2);
            camera.updateMatrixWorld();
            ray.setFromCamera(ndc, camera);
            const o = ray.ray.origin;
            const d = ray.ray.direction;
            const t = d.y < -1e-3 && o.y > 0 ? -o.y / d.y : Infinity;
            axes();
            const plane = distance() / Math.max(0.1, d.dot(fwd));
            return out.copy(o).addScaledVector(d, t < api.maxDistance * 1.5 ? t : plane);
        }
        /** 注視点を、向きを変えずに点pと同じ奥行きへ移す。画面は動かない */
        function setDepth(p) {
            if (api.lockTarget || walk) return;
            axes();
            const d = tmp.copy(p).sub(camera.position).dot(fwd);
            if (isFinite(d) && d > 0) target.copy(camera.position).addScaledVector(fwd, clamp(d, api.minDistance, api.maxDistance));
        }
        function touchStart() { rest = 0; }
        function begin() {
            touchStart();
            events.dispatchEvent({ type: 'start' });
        }
        function clearPending() { yaw = pitch = zoom = 0; pan.set(0, 0, 0); }

        // ------------------------------------------------------------
        // 入力
        // ------------------------------------------------------------
        function listen(el, type, fn, opt) { el.addEventListener(type, fn, opt); }

        function startDrag(x, y) {
            dragging = true;
            clearPending();
            begin();
            if (walk) { perPx = 0.012; return; }
            pointAt(x, y, pivot);
            setDepth(pivot);
            if (api.lockTarget) pivot.copy(target);
            axes();
            const depth = Math.max(0.3, tmp.copy(pivot).sub(camera.position).dot(fwd));
            perPx = 2 * depth * Math.tan(camera.fov * Math.PI / 360) / height();
        }
        function rotateBy(dx, dy) {
            // 歩く視点では、景色をつかんで引く向きに見回す
            const k = walk ? -camera.fov * Math.PI / 180 / height() * 1.4 : 2 * Math.PI / height() * api.rotateSpeed;
            yaw -= dx * k;
            pitch -= dy * k;
        }
        function panBy(dx, dy) {
            axes();
            if (walk) {
                pan.addScaledVector(right, -dx * perPx);
                pan.addScaledVector(tmp.set(fwd.x, 0, fwd.z).normalize(), dy * perPx);
                return;
            }
            pan.addScaledVector(right, -dx * perPx).addScaledVector(up, dy * perPx);
        }
        function touchState() {
            const p = Array.from(pointers.values());
            return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.max(10, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) };
        }

        listen(dom, 'pointerdown', function (e) {
            if (pointers.size === 0) travel = 0;
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
            try { dom.setPointerCapture(e.pointerId); } catch (err) { /* 合成した事象では使えない */ }
            if (pointers.size === 2) {
                pinch = touchState();
                travel = Infinity;
                mode = 'touch';
                startDrag(pinch.x, pinch.y);
                anchor.copy(pivot);
                return;
            }
            const wantPan = e.button === 1 || e.button === 2 || (e.button === 0 && (e.shiftKey || e.ctrlKey || e.metaKey));
            mode = wantPan ? 'pan' : 'rotate';
            dragging = false;
        });
        listen(dom, 'pointermove', function (e) {
            const p = pointers.get(e.pointerId);
            if (!p || !isFinite(e.clientX) || !isFinite(e.clientY)) return;
            const dx = e.clientX - p.x;
            const dy = e.clientY - p.y;
            if (mode === 'touch') {
                p.x = e.clientX; p.y = e.clientY;
                if (pointers.size < 2) return;
                const s = touchState();
                panBy(s.x - pinch.x, s.y - pinch.y);
                zoom -= Math.log(s.d / pinch.d);
                pinch = s;
                touchStart();
                return;
            }
            travel = Math.max(travel, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
            if (!dragging) {
                if (travel < DRAG_PX) return;
                startDrag(p.x0, p.y0);
                p.x = e.clientX; p.y = e.clientY;      // しきい値の分だけ急に動かないように、ここから数え始める
                return;
            }
            p.x = e.clientX; p.y = e.clientY;
            if (mode === 'pan') panBy(dx, dy); else rotateBy(dx, dy);
            touchStart();
        });
        function release(e) {
            if (!pointers.delete(e.pointerId)) return;
            try { dom.releasePointerCapture(e.pointerId); } catch (err) { /* 既に離れている */ }
            if (pointers.size === 0) {
                if (dragging) events.dispatchEvent({ type: 'end' });
                dragging = false;
                mode = null;
                pinch = null;
            }
        }
        listen(dom, 'pointerup', release);
        listen(dom, 'pointercancel', release);
        listen(dom, 'lostpointercapture', release);
        listen(dom, 'contextmenu', function (e) { e.preventDefault(); });
        listen(dom, 'mousedown', function (e) { if (e.button === 1) e.preventDefault(); });   // 中ボタンの自動スクロールを止める
        listen(dom, 'wheel', function (e) {
            e.preventDefault();
            const unit = e.deltaMode === 1 ? 33 : (e.deltaMode === 2 ? 300 : 1);
            const px = Number(e.deltaY) * unit * (e.ctrlKey ? 6 : 1);      // ctrlKey はタッチパッドのつまむ操作
            if (!isFinite(px) || px === 0) return;
            zoomBy(clamp(px / 100, -3, 3), e.clientX, e.clientY);
        }, { passive: false });
        dom.style.touchAction = 'none';

        /** 拡大・縮小。ticks はホイールの目盛り（負で近づく）。位置を省くと画面の中央 */
        function zoomBy(ticks, x, y) {
            if (typeof ticks !== 'number' || !isFinite(ticks)) return false;
            const r = dom.getBoundingClientRect();
            const cx = isFinite(x) ? x : r.left + r.width / 2;
            const cy = isFinite(y) ? y : r.top + r.height / 2;
            // 続けて回している間は、同じ場所を狙い続ける
            const keep = anchorAt && rest < REST && Math.hypot(cx - anchorAt[0], cy - anchorAt[1]) < 6;
            if (!keep) {
                begin();
                if (!walk) {
                    if (api.lockTarget) anchor.copy(target);
                    else { pointAt(cx, cy, anchor); setDepth(anchor); }
                }
                anchorAt = [cx, cy];
            }
            zoom = clamp(zoom + ticks * ZOOM_STEP, -2.2, 2.2);
            touchStart();
            return true;
        }

        // 歩く視点のキー。文字の入力中と、修飾キーを使う操作は邪魔しない
        listen(global, 'keydown', function (e) {
            run = e.shiftKey;
            if (!walk || !WALK_KEYS[e.code] || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
            const t = e.target;
            const tag = t && t.tagName;
            if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'INPUT' && t.type !== 'checkbox' || t && t.isContentEditable) return;
            if (document.querySelector('dialog[open]')) return;
            if (!keys.size) begin();
            keys.add(e.code);
            e.preventDefault();
            e.stopPropagation();
        }, true);
        listen(global, 'keyup', function (e) { run = e.shiftKey; keys.delete(e.code); }, true);
        listen(global, 'blur', function () { keys.clear(); run = false; });

        // ------------------------------------------------------------
        // 毎コマの反映
        // ------------------------------------------------------------
        function turn(center, dYaw, dPitch) {
            const p = camera.position;
            if (dYaw) {
                quat.setFromAxisAngle(UP, dYaw);
                p.sub(center).applyQuaternion(quat).add(center);
                target.sub(center).applyQuaternion(quat).add(center);
            }
            if (!dPitch) return;
            const offset = tmp.copy(p).sub(target);
            const len = offset.length();
            if (!(len > 1e-6)) return;
            const phi = Math.acos(clamp(offset.y / len, -1, 1));
            const d = clamp(phi + dPitch, api.minPolarAngle, api.maxPolarAngle) - phi;
            right.crossVectors(UP, offset);
            if (right.lengthSq() < 1e-10) return;
            quat.setFromAxisAngle(right.normalize(), d);
            const nextP = p.clone().sub(center).applyQuaternion(quat).add(center);
            const nextT = target.clone().sub(center).applyQuaternion(quat).add(center);
            // 床の上を見ている時は、床の下へ潜り込ませない
            if (!walk && center.y > -0.2 && p.y >= FLOOR_GAP && nextP.y < FLOOR_GAP && nextP.y < p.y) return;
            p.copy(nextP);
            target.copy(nextT);
        }
        function dolly(step) {
            const p = camera.position;
            if (walk) {
                axes();
                tmp.set(fwd.x, 0, fwd.z).normalize().multiplyScalar(-step * 6);
                p.add(tmp); target.add(tmp);
                return;
            }
            let k = Math.exp(step);
            const gap = p.distanceTo(anchor);
            if (k < 1) k = Math.min(1, Math.max(k, MIN_GAP / Math.max(1e-6, gap)));
            else k = Math.max(1, Math.min(k, api.maxDistance / Math.max(1e-6, distance())));
            if (k === 1) { zoom = 0; return; }
            p.sub(anchor).multiplyScalar(k).add(anchor);
            target.sub(anchor).multiplyScalar(k).add(anchor);
        }
        /** 注視点が工場から離れすぎないように、カメラごと戻す */
        function keepInside() {
            const c = [clamp(target.x, BOX.min[0], BOX.max[0]) - target.x, clamp(target.y, BOX.min[1], BOX.max[1]) - target.y, clamp(target.z, BOX.min[2], BOX.max[2]) - target.z];
            if (!c[0] && !c[1] && !c[2]) return;
            tmp.fromArray(c);
            target.add(tmp);
            camera.position.add(tmp);
        }

        api.update = function (dt) {
            const sec = isFinite(dt) && dt > 0 ? Math.min(0.1, dt) : 0;
            rest += sec;
            if (sec > 0) {
                const k = 1 - Math.exp(-FOLLOW * sec);
                if (Math.abs(yaw) + Math.abs(pitch) > 1e-6) {
                    if (api.lockTarget) pivot.copy(target);
                    turn(walk ? camera.position.clone() : pivot, yaw * k, pitch * k);
                    yaw *= 1 - k; pitch *= 1 - k;
                } else yaw = pitch = 0;
                if (pan.lengthSq() > 1e-10) {
                    tmp.copy(pan).multiplyScalar(k);
                    camera.position.add(tmp); target.add(tmp);
                    if (mode === 'touch') anchor.add(tmp);
                    pan.multiplyScalar(1 - k);
                } else pan.set(0, 0, 0);
                if (Math.abs(zoom) > 1e-4) {
                    const z = 1 - Math.exp(-ZOOM_FOLLOW * sec);
                    const s = zoom * z;
                    zoom -= s;
                    dolly(s);
                } else zoom = 0;
                if (walk && keys.size) {
                    axes();
                    const flat = up.set(fwd.x, 0, fwd.z).normalize();
                    const go = tmp.set(0, 0, 0);
                    keys.forEach(function (c) { go.addScaledVector(right, WALK_KEYS[c][0]).addScaledVector(flat, WALK_KEYS[c][1]); });
                    if (go.lengthSq() > 0) go.normalize().multiplyScalar(WALK_V * (run ? 3 : 1) * sec);
                    camera.position.add(go); target.add(go);
                    touchStart();
                }
                if (walk) { const dy = EYE - camera.position.y; camera.position.y += dy; target.y += dy; }
                if (api.isMoving()) keepInside();
            }
            camera.lookAt(target);
        };
        /** 操作中か、操作の余韻でまだ動いているか */
        api.isMoving = function () { return dragging || rest < REST || Math.abs(yaw) + Math.abs(pitch) > 1e-4 || Math.abs(zoom) > 1e-3 || pan.lengthSq() > 1e-7; };
        /** 直前に離したボタンが、クリックではなくドラッグだったか */
        api.wasDrag = function () { return travel >= DRAG_PX; };
        api.stop = function () { clearPending(); keys.clear(); anchorAt = null; };
        api.zoomBy = zoomBy;
        api.isWalking = function () { return walk; };
        api.setWalking = function (flag) { walk = Boolean(flag); api.stop(); };
        api.EYE = EYE;
        api.addEventListener = events.addEventListener.bind(events);
        api.removeEventListener = events.removeEventListener.bind(events);
        return api;
    }

    global.ZRM.createViewControls = createViewControls;
})(window);
