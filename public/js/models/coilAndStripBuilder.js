/**
 * V2 動的コイル ＆ 動的形状波形ストリップビルダー
 * 帯鋼メッシュを長手×幅方向に細分割し、板形状（耳波・中伸び・平坦）の3D波形変形をリアルタイム表示する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildCoilAndStrip(scene, mats) {
        const PASSLINE_Y = 1.65;
        const COIL_WIDTH = 1.24; // 実設備 1250mm 相当
        const INNER_R = 0.254;   // φ508mm 相当

        const L = global.ZRM.ZRM_LAYOUT;
        const REEL_Y = L.REEL_Y;

        function createDynamicCoil(initX, initY, initZ) {
            const group = new THREE.Group();
            group.position.set(initX, initY, initZ || 0);

            // 半径を変えても内径（マンドレル穴）が一定の中空コイル
            const coil = global.ZRM.createHollowCoil(mats, COIL_WIDTH, INNER_R);
            const mesh = coil.mesh;
            group.add(mesh);
            scene.add(group);
            const setSleeve = global.ZRM.attachSleeve(mats, group, L.SLEEVE_R);

            return {
                group: group,
                mesh: mesh,
                getRadius: coil.getRadius,
                setRadius: function (r) { group.visible = coil.setRadius(r); },
                /**
                 * グリッパーで巻いたコイルの段差。r: コイルの半径（0なら段差なし）、dir: 巻き取る時に回る向き、
                 * angle: ドラムの回転角（省略すると、今の向きのまま）。setRadius より前に呼ぶ
                 */
                setStep: function (r, dir, angle) {
                    coil.setStep(r > 0 ? global.ZRM.coilStepHeight(r) : 0, dir);
                    if (typeof angle === 'number' && isFinite(angle)) mesh.rotation.z = angle;
                },
                getStep: coil.getStep,
                /** スリーブごと払い出したコイルか */
                setSleeve: setSleeve,
                rotate: function (dAngle) {
                    if (isFinite(dAngle)) mesh.rotation.z += dAngle;
                }
            };
        }

        const entryTransferCoil = createDynamicCoil(L.POR_X, L.SKID_CY, L.SKID_Z);
        const porCoil = createDynamicCoil(L.POR_X, REEL_Y, 0);
        const ltrCoil = createDynamicCoil(L.LTR_X, L.TR_Y, 0);
        const rtrCoil = createDynamicCoil(L.RTR_X, L.TR_Y, 0);
        const exitTransferCoil = createDynamicCoil(L.RTR_X, L.SKID_CY, L.SKID_Z);
        const leftTransferCoil = createDynamicCoil(L.LTR_X, L.SKID_CY, L.SKID_Z);     // 左から払い出す製品
        const smallTransferCoil = createDynamicCoil(L.LTR_X, L.LIFT_Y, L.SKID_Z);       // 分割で残る小コイル

        porCoil.setRadius(0);
        ltrCoil.setRadius(0);
        rtrCoil.setRadius(0);
        [exitTransferCoil, leftTransferCoil, smallTransferCoil].forEach(function (c) { c.setRadius(0); });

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

        // ペイオフリール〜ピンチロール間：ベンディングロールに沿って曲がるため、点列で形を作る
        const porBase = L.STRIP_HT * 2;
        const porStrip = global.ZRM.createStrip(mats, 140, porBase, COIL_WIDTH);
        porStrip.mesh.visible = false;
        porStrip.mesh.name = 'zrm_strip_por';
        scene.add(porStrip.mesh);
        const segPorToPinch = {
            mesh: porStrip.mesh,
            /** 点列のうち xFrom〜xTo の範囲だけを表示する */
            setPath: function (list, xFrom, xTo, thick) {
                const pts = global.ZRM.clipPathX(list, xFrom, xTo);
                porStrip.mesh.visible = Boolean(pts);
                if (!pts) return;
                porStrip.setPoints(pts);
                porStrip.setScale(1, thick / porBase);
            },
            /** 通板中：ペイオフリールから先端までを、先端の曲がりごと1枚で描く */
            setPoints: function (pts, thick) {
                porStrip.mesh.visible = Boolean(pts) && pts.length > 1;
                if (!porStrip.mesh.visible) return;
                porStrip.setPoints(pts);
                porStrip.setScale(1, thick / porBase);
            },
            hide: function () { porStrip.mesh.visible = false; }
        };

        /** デフロールの上から、下巻きのテンションリールへ入る帯鋼 */
        function createReelRun(name) {
            const s = global.ZRM.createStrip(mats, 90, porBase, COIL_WIDTH);
            s.mesh.visible = false;
            s.mesh.name = name;
            scene.add(s.mesh);
            return {
                mesh: s.mesh,
                /** run: エンジンの trRun()。デフロールからの距離 d0〜d1 の範囲だけを表示する */
                setRun: function (run, d0, d1, thick) {
                    const pts = global.ZRM.cutStripPath(run.pts, Math.max(0, d0), Math.min(run.len, d1));
                    s.mesh.visible = Boolean(pts);
                    if (!pts) return;
                    s.setPoints(pts);
                    s.setScale(1, thick / porBase);
                },
                hide: function () { s.mesh.visible = false; }
            };
        }
        const segPinchToDefL = createStripSegment(false);
        const segLtrToDefL = createReelRun('zrm_strip_ltr');
        const segDefLToMill = createStripSegment(true);
        const segMillToDefR = createStripSegment(true);
        const segDefRToRtr = createReelRun('zrm_strip_rtr');
        const segShearToDefR = createStripSegment(false);       // 分割した製品側の端

        // 進行方向アニメーション矢印
        const arrowsGroup = new THREE.Group();
        arrowsGroup.name = 'zrm_flow_arrows'; // 圧延中だけ出す進行方向の印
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
            segShearToDefR.hide();
            arrowsGroup.visible = false;
        }

        return {
            entryTransferCoil: entryTransferCoil,
            porCoil: porCoil,
            ltrCoil: ltrCoil,
            rtrCoil: rtrCoil,
            exitTransferCoil: exitTransferCoil,
            leftTransferCoil: leftTransferCoil,
            smallTransferCoil: smallTransferCoil,
            segPorToPinch: segPorToPinch,
            segPinchToDefL: segPinchToDefL,
            segLtrToDefL: segLtrToDefL,
            segDefLToMill: segDefLToMill,
            segMillToDefR: segMillToDefR,
            segDefRToRtr: segDefRToRtr,
            segShearToDefR: segShearToDefR,
            hideAllStrips: hideAllStrips,
            updateFlowArrows: updateFlowArrows,
            getWavePhase: function () { return stripWavePhase; }
        };
    }

    global.ZRM.buildCoilAndStrip = buildCoilAndStrip;
})(window);
