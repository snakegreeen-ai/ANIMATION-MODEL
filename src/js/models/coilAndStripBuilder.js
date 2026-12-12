/**
 * V2 動的コイル ＆ 動的形状波形ストリップビルダー
 * 帯鋼メッシュを長手×幅方向に細分割し、板形状（耳波・中伸び・平坦）の3D波形変形をリアルタイム表示する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function createCoilSideTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(0, 0, 256, 256);

        const cx = 128;
        const cy = 128;
        for (let r = 34; r < 124; r += 4) {
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle = (r % 8 === 0) ? '#475569' : '#cbd5e1';
            ctx.lineWidth = 1.6;
            ctx.stroke();
        }
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
            const ang = (Math.PI * 2 / 3) * i;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * 34, cy + Math.sin(ang) * 34);
            ctx.lineTo(cx + Math.cos(ang) * 124, cy + Math.sin(ang) * 124);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b';
        ctx.fill();

        const tex = new THREE.CanvasTexture(canvas);
        tex.needsUpdate = true;
        return tex;
    }

    function buildCoilAndStrip(scene, mats) {
        const PASSLINE_Y = 1.65;
        const REEL_Y = 1.10;
        const COIL_WIDTH = 1.24; // 実設備 1250mm 相当
        const INNER_R = 0.254;   // φ508mm 相当
        const sideTex = createCoilSideTexture();

        const coilSideMat = new THREE.MeshStandardMaterial({
            map: sideTex,
            metalness: 0.80,
            roughness: 0.26
        });
        const coilOuterMat = new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            metalness: 0.92,
            roughness: 0.14
        });

        function createDynamicCoil(initX, initY, initZ) {
            const group = new THREE.Group();
            group.position.set(initX, initY, initZ || 0);

            const geo = new THREE.CylinderGeometry(1, 1, COIL_WIDTH, 36);
            geo.rotateX(Math.PI / 2);
            const mesh = new THREE.Mesh(geo, [coilOuterMat, coilSideMat, coilSideMat]);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);

            const boreGeo = new THREE.CylinderGeometry(INNER_R, INNER_R, COIL_WIDTH + 0.03, 24);
            boreGeo.rotateX(Math.PI / 2);
            group.add(new THREE.Mesh(boreGeo, mats.darkSteel));
            scene.add(group);

            return {
                group: group,
                mesh: mesh,
                setRadius: function (r) {
                    if (r <= INNER_R + 0.015) {
                        group.visible = false;
                        return;
                    }
                    group.visible = true;
                    mesh.scale.set(r, r, 1);
                },
                rotate: function (dAngle) {
                    mesh.rotation.z += dAngle;
                }
            };
        }

        const entryTransferCoil = createDynamicCoil(-11.5, 1.1, 6.4);
        const porCoil = createDynamicCoil(-11.5, REEL_Y, 0);
        const ltrCoil = createDynamicCoil(-6.6, REEL_Y, 0);
        const rtrCoil = createDynamicCoil(6.6, REEL_Y, 0);
        const exitTransferCoil = createDynamicCoil(6.6, 1.1, 6.4);

        porCoil.setRadius(0);
        ltrCoil.setRadius(0);
        rtrCoil.setRadius(0);
        exitTransferCoil.setRadius(0);

        // ============================================================
        // 形状波形変形対応メッシュストリップビルダー
        // flatnessIndex: >0 耳波(Edge Wave), <0 中伸び(Center Buckle), 0 平坦
        // ============================================================
        function createStripSegment(enableShapeWave) {
            const segX = enableShapeWave ? 24 : 2;
            const segZ = enableShapeWave ? 12 : 2;
            const geo = new THREE.BoxGeometry(1, 1, COIL_WIDTH, segX, 1, segZ);
            const basePos = geo.attributes.position.array.slice();
            const mesh = new THREE.Mesh(geo, mats.stripSteel);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.visible = false;
            scene.add(mesh);

            return {
                mesh: mesh,
                setBetween: function (x1, y1, x2, y2, thicknessVisual, flatnessIndex, wavePhase) {
                    const dx = x2 - x1;
                    const dy = y2 - y1;
                    const len = Math.sqrt(dx * dx + dy * dy);
                    if (len < 0.02) {
                        mesh.visible = false;
                        return;
                    }
                    mesh.visible = true;
                    mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, 0);
                    mesh.scale.set(len, Math.max(0.008, thicknessVisual), 1);
                    mesh.rotation.z = Math.atan2(dy, dx);

                    if (enableShapeWave) {
                        const posAttr = geo.attributes.position;
                        const arr = posAttr.array;
                        const flat = Number(flatnessIndex) || 0;
                        const ph = Number(wavePhase) || 0;
                        const scaleY = mesh.scale.y;

                        for (let i = 0; i < arr.length; i += 3) {
                            const bx = basePos[i];     // -0.5 .. +0.5
                            const by = basePos[i + 1]; // -0.5 .. +0.5
                            const bz = basePos[i + 2]; // -W/2 .. +W/2
                            const normZ = bz / (COIL_WIDTH * 0.5); // -1 .. +1

                            // 端部は拘束(sin(pi*(bx+0.5))でロールバイト・デフロール付近の波打ちを0に収束)
                            const envX = Math.sin(Math.PI * (bx + 0.5));
                            // 耳波(>0): |normZ|^2 で縁が大きく波打つ / 中伸び(<0): (1 - normZ^2) で中央が波打つ
                            const edgeWeight = normZ * normZ;
                            const centerWeight = 1 - normZ * normZ;
                            const amp = (flat >= 0 ? edgeWeight * flat : centerWeight * Math.abs(flat)) * 0.0028;
                            const waveY = envX * amp * Math.sin(bx * Math.PI * 5.0 - ph);

                            arr[i] = bx;
                            arr[i + 1] = by + (waveY / scaleY);
                            arr[i + 2] = bz;
                        }
                        posAttr.needsUpdate = true;
                        geo.computeVertexNormals();
                    }
                },
                hide: function () {
                    mesh.visible = false;
                }
            };
        }

        const segPorToPinch = createStripSegment(false);
        const segPinchToDefL = createStripSegment(false);
        const segLtrToDefL = createStripSegment(false);
        const segDefLToMill = createStripSegment(true);
        const segMillToDefR = createStripSegment(true);
        const segDefRToRtr = createStripSegment(false);

        // 進行方向アニメーション矢印
        const arrowsGroup = new THREE.Group();
        const arrows = [];
        const arrowCount = 10;
        const arrowGeo = new THREE.ConeGeometry(0.14, 0.34, 4);
        arrowGeo.rotateZ(-Math.PI / 2);

        for (let i = 0; i < arrowCount; i++) {
            const arrow = new THREE.Mesh(arrowGeo, mats.arrowEmissive);
            arrow.position.set(-4.5 + i * 1.0, PASSLINE_Y + 0.18, 0);
            arrowsGroup.add(arrow);
            arrows.push(arrow);
        }
        arrowsGroup.visible = false;
        scene.add(arrowsGroup);

        let arrowPhase = 0;
        let stripWavePhase = 0;

        function updateFlowArrows(dt, dir, speedRatio, minX, maxX) {
            if (!dir || speedRatio <= 0.01) {
                arrowsGroup.visible = false;
                return;
            }
            arrowsGroup.visible = true;
            stripWavePhase += dt * dir * (3.0 + speedRatio * 10.0);
            const span = Math.max(1.0, maxX - minX);
            arrowPhase = (arrowPhase + dt * dir * (1.2 + speedRatio * 3.2)) % span;
            if (arrowPhase < 0) arrowPhase += span;

            for (let i = 0; i < arrowCount; i++) {
                const x = minX + ((i * (span / arrowCount) + arrowPhase) % span);
                arrows[i].position.set(x, PASSLINE_Y + 0.22, 0);
                arrows[i].rotation.y = dir > 0 ? 0 : Math.PI;
            }
        }

        function hideAllStrips() {
            segPorToPinch.hide();
            segPinchToDefL.hide();
            segLtrToDefL.hide();
            segDefLToMill.hide();
            segMillToDefR.hide();
            segDefRToRtr.hide();
            arrowsGroup.visible = false;
        }

        return {
            entryTransferCoil: entryTransferCoil,
            porCoil: porCoil,
            ltrCoil: ltrCoil,
            rtrCoil: rtrCoil,
            exitTransferCoil: exitTransferCoil,
            segPorToPinch: segPorToPinch,
            segPinchToDefL: segPinchToDefL,
            segLtrToDefL: segLtrToDefL,
            segDefLToMill: segDefLToMill,
            segMillToDefR: segMillToDefR,
            segDefRToRtr: segDefRToRtr,
            hideAllStrips: hideAllStrips,
            updateFlowArrows: updateFlowArrows,
            getWavePhase: function () { return stripWavePhase; }
        };
    }

    global.ZRM.buildCoilAndStrip = buildCoilAndStrip;
})(window);
