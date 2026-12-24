/**
 * V2 3Dインタラクション管理
 * ・クリック選択＆双方向フォーカス
 * ・ハウジング透過 / 1F床透過（地下B1F用）/ 電気室壁透過 の自動・手動切替
 * ・3D投影HTMLラベル管理
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function createInteractionManager(sceneMgr, millModel, buildingModel, labelLayerEl) {
        const scene = sceneMgr.scene;
        const camera = sceneMgr.camera;
        const domElement = sceneMgr.renderer.domElement;
        let EQUIPMENT_MAP = global.ZRM.EQUIPMENT_MAP;
        let EQUIPMENT_LIST = global.ZRM.EQUIPMENT_LIST;

        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        const meshIndex = {};
        const allEquipmentMeshes = [];
        const pickableMeshes = []; // 建屋外装など背景扱いの部品はクリック対象から外す
        const originalStates = new Map();
        const indexed = new Set();

        /** 指定した階層の機器部品を索引へ加える（CGLのように後から構築するラインは、構築後に呼ぶ） */
        function indexSceneEquipment(rootObj) {
            rootObj.traverse(function (obj) {
                if (indexed.has(obj)) return;
                if (obj.isMesh && obj.userData && obj.userData.equipmentId) {
                    indexed.add(obj);
                    const eqId = obj.userData.equipmentId;
                    if (!meshIndex[eqId]) meshIndex[eqId] = [];
                    meshIndex[eqId].push(obj);
                    allEquipmentMeshes.push(obj);
                    if (!obj.userData.noPick || obj.userData.pickBlock) pickableMeshes.push(obj);

                    // noTint かつ noDim の部品（電気室の盤など）は、選択で見た目を変えないので材質を共有したままにする
                    if (obj.userData.noTint && obj.userData.noDim) return;
                    if (obj.material && !Array.isArray(obj.material) && eqId !== 'mill_housing') {
                        obj.material = obj.material.clone();
                        originalStates.set(obj, {
                            emissiveHex: obj.material.emissive ? obj.material.emissive.getHex() : 0x000000,
                            emissiveIntensity: obj.material.emissiveIntensity || 0,
                            transparent: obj.material.transparent,
                            opacity: obj.material.opacity,
                            depthWrite: obj.material.depthWrite
                        });
                    }
                }
            });
        }

        indexSceneEquipment(scene);

        let selectedEquipmentId = null;
        const lineModels = [];      // ZRM以外のライン（PLTCM・CGL）。透過設定を連動させる
        let isHousingTransparent = false;
        let isFloor1Transparent = false;
        let isElecWallTransparent = false;
        let isDimOthers = true;
        let focusOnPick = true;     // 3D画面で機器をクリックした時、その機器へ視点を寄せるか
        let showLabels = false;
        const selectListeners = [];
        const partListeners = [];   // 盤の中の部品をクリックした時の通知先
        let elecRooms = null;       // 表示中のラインの電気室

        /** ラインの3Dモデルを登録し、現在の透過設定を合わせる */
        function addLineModel(m) {
            if (!m || !m.root || lineModels.indexOf(m) !== -1) return false;
            indexSceneEquipment(m.root);
            lineModels.push(m);
            m.setHousingTransparent(isHousingTransparent);
            m.setFloor1Transparent(isFloor1Transparent);
            m.setElecWallTransparent(isElecWallTransparent);
            applyHighlightStyles();
            return true;
        }

        function onSelect(fn) {
            if (typeof fn === 'function') selectListeners.push(fn);
        }

        function setHousingTransparent(flag) {
            isHousingTransparent = Boolean(flag);
            if (millModel && millModel.setHousingTransparent) {
                millModel.setHousingTransparent(isHousingTransparent);
            }
            lineModels.forEach(function (m) { m.setHousingTransparent(isHousingTransparent); });
            applyHighlightStyles();
        }

        function setFloor1Transparent(flag) {
            isFloor1Transparent = Boolean(flag);
            if (buildingModel && buildingModel.setFloor1Transparent) {
                buildingModel.setFloor1Transparent(isFloor1Transparent);
            }
            lineModels.forEach(function (m) { m.setFloor1Transparent(isFloor1Transparent); });
        }

        function setElecWallTransparent(flag) {
            isElecWallTransparent = Boolean(flag);
            if (buildingModel && buildingModel.setElecWallTransparent) {
                buildingModel.setElecWallTransparent(isElecWallTransparent);
            }
            lineModels.forEach(function (m) { m.setElecWallTransparent(isElecWallTransparent); });
        }

        function setDimOthers(flag) {
            isDimOthers = Boolean(flag);
            applyHighlightStyles();
        }

        function setShowLabels(flag) {
            showLabels = Boolean(flag);
            if (labelLayerEl) {
                labelLayerEl.style.display = showLabels ? 'block' : 'none';
            }
        }

        /** 透過状態を設定する。透過の有無が変わる時は描画プログラムの更新が要る（省くと不透明のまま描かれる） */
        function setBlend(material, transparent, opacity, depthWrite) {
            if (material.transparent !== transparent) material.needsUpdate = true;
            material.transparent = transparent;
            material.opacity = opacity;
            material.depthWrite = depthWrite;
        }

        /** ハウジング透過中は、前面扉も透かして内部のロールを見せる（扉自体の選択中は除く） */
        function applyDoorClear() {
            if (!isHousingTransparent || selectedEquipmentId === 'mill_front_door') return;
            (meshIndex.mill_front_door || []).forEach(function (mesh) {
                if (!mesh.material) return;
                setBlend(mesh.material, true, 0.12, false);
            });
        }

        /** selfLit の部品（赤熱した鋼など）は、温度で光り方を変え続けるため、ここでは光を書き換えない */
        function applyHighlightStyles() {
            allEquipmentMeshes.forEach(function (mesh) {
                const eqId = mesh.userData.equipmentId;
                if (eqId === 'mill_housing') return;
                const orig = originalStates.get(mesh);
                if (!orig || !mesh.material) return;

                if (!selectedEquipmentId) {
                    if (mesh.material.emissive && !mesh.userData.selfLit) {
                        mesh.material.emissive.setHex(orig.emissiveHex);
                        mesh.material.emissiveIntensity = orig.emissiveIntensity;
                    }
                    setBlend(mesh.material, orig.transparent, orig.opacity, orig.depthWrite);
                } else if (eqId === selectedEquipmentId) {
                    if (mesh.material.emissive && !mesh.userData.noTint && !mesh.userData.selfLit) {
                        mesh.material.emissive.setHex(0x0ea5e9);
                        mesh.material.emissiveIntensity = 0.36; // 元の色や凹凸が残る強さ
                    }
                    setBlend(mesh.material, orig.transparent, orig.opacity, orig.depthWrite);
                } else {
                    if (mesh.material.emissive && !mesh.userData.selfLit) {
                        mesh.material.emissive.setHex(orig.emissiveHex);
                        mesh.material.emissiveIntensity = orig.emissiveIntensity;
                    }
                    if (isDimOthers && !mesh.userData.noDim) {
                        setBlend(mesh.material, true, 0.22, false);
                    } else {
                        setBlend(mesh.material, orig.transparent, orig.opacity, orig.depthWrite);
                    }
                }
            });
            applyDoorClear();
            // 強調・減光で書き換わった部品へ、現在の透過設定を再適用する
            lineModels.forEach(function (m) {
                if (isHousingTransparent) m.setHousingTransparent(true);
                if (isElecWallTransparent) m.setElecWallTransparent(true);
            });
        }

        function selectEquipment(eqId, shouldFocusCamera) {
            if (eqId !== null && !EQUIPMENT_MAP[eqId]) {
                return false;
            }
            selectedEquipmentId = eqId;
            const eq = eqId ? EQUIPMENT_MAP[eqId] : null;
            if (elecRooms) elecRooms.setSelected(eqId);

            // 階層・内部構造の自動透過連動
            if (eq) {
                if (eq.insideMill && !isHousingTransparent) {
                    setHousingTransparent(true);
                }
                if (eq.floorContext === 'basement' && !isFloor1Transparent) {
                    setFloor1Transparent(true);
                }
                if (eq.floorContext === 'electrical' && !isElecWallTransparent) {
                    setElecWallTransparent(true);
                }
            }

            applyHighlightStyles();

            if (eq && shouldFocusCamera !== false) {
                sceneMgr.flyTo(eq.cameraPos, eq.cameraTarget, 750);
            }

            selectListeners.forEach(function (fn) {
                fn(eq, {
                    housingTransparent: isHousingTransparent,
                    floor1Transparent: isFloor1Transparent,
                    elecWallTransparent: isElecWallTransparent
                });
            });
            return true;
        }

        let downX = 0;
        let downY = 0;

        domElement.addEventListener('pointerdown', function (e) {
            downX = e.clientX;
            downY = e.clientY;
        });

        domElement.addEventListener('pointerup', function (e) {
            const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
            if (dist > 6) return;

            const rect = domElement.getBoundingClientRect();
            pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

            raycaster.setFromCamera(pointer, camera);
            const hits = raycaster.intersectObjects(pickableMeshes, false);

            for (let i = 0; i < hits.length; i++) {
                // 非表示ラインのメッシュはスキップ
                let p = hits[i].object;
                let vis = true;
                while (p) {
                    if (p.visible === false) { vis = false; break; }
                    p = p.parent;
                }
                if (!vis) continue;

                const data = hits[i].object.userData;
                if (data.pickBlock) return;             // 電気室の床や壁の向こう側は選ばない
                if (data.noPick) continue;
                const hitEqId = data.equipmentId;
                if (isHousingTransparent && hitEqId === 'mill_housing') {
                    continue;
                }
                if (hitEqId && EQUIPMENT_MAP[hitEqId]) {
                    // 扉の開いた盤では、中の部品まで特定する。選択中の盤なら視点は動かさない
                    const part = elecRooms && !data.isDoor ? elecRooms.pickPart(hitEqId, raycaster.ray) : -1;
                    if (part < 0 && hitEqId === selectedEquipmentId && !data.isDoor && elecRooms && elecRooms.isOpen(hitEqId)) return;    // 部品の無い所
                    if (hitEqId !== selectedEquipmentId || part < 0) selectEquipment(hitEqId, focusOnPick);
                    if (part >= 0) partListeners.forEach(function (fn) { fn(hitEqId, part); });
                    return;
                }
            }
        });

        // 3D投影HTMLラベル管理
        const labelElements = [];
        function rebuildLabels() {
            labelElements.length = 0;
            if (!labelLayerEl) return;
            labelLayerEl.innerHTML = '';
            EQUIPMENT_LIST.forEach(function (eq) {
                const el = document.createElement('button');
                el.type = 'button';
                el.className = 'label-3d-pin';
                el.textContent = eq.shortName;
                el.dataset.eqId = eq.id;
                el.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    selectEquipment(eq.id, true);
                });
                labelLayerEl.appendChild(el);
                labelElements.push({
                    eq: eq,
                    el: el,
                    pos3d: new THREE.Vector3(eq.labelPos[0], eq.labelPos[1], eq.labelPos[2])
                });
            });
            labelLayerEl.style.display = showLabels ? 'block' : 'none';
        }
        rebuildLabels();

        function setLineCatalog(eqList, eqMap) {
            EQUIPMENT_LIST = eqList;
            EQUIPMENT_MAP = eqMap;
            selectEquipment(null, false);
            rebuildLabels();
        }

        const projVec = new THREE.Vector3();

        function updateLabels() {
            if (!showLabels || !labelLayerEl) return;
            const w = domElement.clientWidth;
            const h = domElement.clientHeight;

            for (let i = 0; i < labelElements.length; i++) {
                const item = labelElements[i];
                if (item.eq.insideMill && !isHousingTransparent && selectedEquipmentId !== item.eq.id) {
                    item.el.style.display = 'none';
                    continue;
                }
                if (item.eq.floorContext === 'basement' && !isFloor1Transparent && selectedEquipmentId !== item.eq.id) {
                    item.el.style.display = 'none';
                    continue;
                }
                if (item.eq.floorContext === 'electrical' && !isElecWallTransparent && selectedEquipmentId !== item.eq.id) {
                    item.el.style.display = 'none';
                    continue;
                }
                // 電気室は盤が多いため、近くの名前だけを出す
                if (item.eq.elec && item.eq.elecKind !== 'building' && selectedEquipmentId !== item.eq.id && item.pos3d.distanceTo(camera.position) > 13) {
                    item.el.style.display = 'none';
                    continue;
                }
                projVec.copy(item.pos3d).project(camera);
                if (projVec.z > 1 || projVec.z < -1) {
                    item.el.style.display = 'none';
                    continue;
                }
                const sx = (projVec.x * 0.5 + 0.5) * w;
                const sy = (-projVec.y * 0.5 + 0.5) * h;
                item.el.style.display = 'block';
                item.el.style.transform = 'translate(-50%, -100%) translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px)';
                item.el.classList.toggle('is-selected', item.eq.id === selectedEquipmentId);
            }
        }

        return {
            selectEquipment: selectEquipment,
            setLineCatalog: setLineCatalog,
            addLineModel: addLineModel,
            setHousingTransparent: setHousingTransparent,
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: setElecWallTransparent,
            setDimOthers: setDimOthers,
            setShowLabels: setShowLabels,
            setFocusOnPick: function (flag) { focusOnPick = Boolean(flag); },
            updateLabels: updateLabels,
            onSelect: onSelect,
            onPart: function (fn) { if (typeof fn === 'function') partListeners.push(fn); },
            setElecRooms: function (rooms) { if (elecRooms) elecRooms.setSelected(null); elecRooms = rooms || null; },
            getElecRooms: function () { return elecRooms; },
            getSelectedId: function () { return selectedEquipmentId; },
            getHousingTransparent: function () { return isHousingTransparent; },
            getFloor1Transparent: function () { return isFloor1Transparent; },
            getElecWallTransparent: function () { return isElecWallTransparent; },
            getIndexedEquipmentIds: function () {
                return Object.keys(meshIndex).filter(function (id) { return Boolean(EQUIPMENT_MAP[id]); });
            }
        };
    }

    global.ZRM.createInteractionManager = createInteractionManager;
})(window);
