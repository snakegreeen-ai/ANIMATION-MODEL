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
        const originalStates = new Map();

        function indexSceneEquipment() {
            scene.traverse(function (obj) {
                if (obj.isMesh && obj.userData && obj.userData.equipmentId) {
                    const eqId = obj.userData.equipmentId;
                    if (!meshIndex[eqId]) meshIndex[eqId] = [];
                    meshIndex[eqId].push(obj);
                    allEquipmentMeshes.push(obj);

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

        indexSceneEquipment();

        let selectedEquipmentId = null;
        let pltcmModel = null;
        let isHousingTransparent = false;
        let isFloor1Transparent = false;
        let isElecWallTransparent = false;
        let isDimOthers = true;
        let showLabels = false;
        const selectListeners = [];

        function setPltcmModel(m) {
            pltcmModel = m;
        }

        function onSelect(fn) {
            if (typeof fn === 'function') selectListeners.push(fn);
        }

        function setHousingTransparent(flag) {
            isHousingTransparent = Boolean(flag);
            if (millModel && millModel.setHousingTransparent) {
                millModel.setHousingTransparent(isHousingTransparent);
            }
            if (pltcmModel && pltcmModel.setHousingTransparent) {
                pltcmModel.setHousingTransparent(isHousingTransparent);
            }
        }

        function setFloor1Transparent(flag) {
            isFloor1Transparent = Boolean(flag);
            if (buildingModel && buildingModel.setFloor1Transparent) {
                buildingModel.setFloor1Transparent(isFloor1Transparent);
            }
            if (pltcmModel && pltcmModel.setFloor1Transparent) {
                pltcmModel.setFloor1Transparent(isFloor1Transparent);
            }
        }

        function setElecWallTransparent(flag) {
            isElecWallTransparent = Boolean(flag);
            if (buildingModel && buildingModel.setElecWallTransparent) {
                buildingModel.setElecWallTransparent(isElecWallTransparent);
            }
            if (pltcmModel && pltcmModel.setElecWallTransparent) {
                pltcmModel.setElecWallTransparent(isElecWallTransparent);
            }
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

        function applyHighlightStyles() {
            allEquipmentMeshes.forEach(function (mesh) {
                const eqId = mesh.userData.equipmentId;
                if (eqId === 'mill_housing') return;
                const orig = originalStates.get(mesh);
                if (!orig || !mesh.material) return;

                if (!selectedEquipmentId) {
                    if (mesh.material.emissive) {
                        mesh.material.emissive.setHex(orig.emissiveHex);
                        mesh.material.emissiveIntensity = orig.emissiveIntensity;
                    }
                    mesh.material.transparent = orig.transparent;
                    mesh.material.opacity = orig.opacity;
                    mesh.material.depthWrite = orig.depthWrite;
                } else if (eqId === selectedEquipmentId) {
                    if (mesh.material.emissive) {
                        mesh.material.emissive.setHex(0x0ea5e9);
                        mesh.material.emissiveIntensity = 0.72;
                    }
                    mesh.material.transparent = orig.transparent;
                    mesh.material.opacity = orig.opacity;
                    mesh.material.depthWrite = orig.depthWrite;
                } else {
                    if (mesh.material.emissive) {
                        mesh.material.emissive.setHex(orig.emissiveHex);
                        mesh.material.emissiveIntensity = orig.emissiveIntensity;
                    }
                    if (isDimOthers) {
                        mesh.material.transparent = true;
                        mesh.material.opacity = 0.22;
                        mesh.material.depthWrite = false;
                    } else {
                        mesh.material.transparent = orig.transparent;
                        mesh.material.opacity = orig.opacity;
                        mesh.material.depthWrite = orig.depthWrite;
                    }
                }
            });
        }

        function selectEquipment(eqId, shouldFocusCamera) {
            if (eqId !== null && !EQUIPMENT_MAP[eqId]) {
                return false;
            }
            selectedEquipmentId = eqId;
            const eq = eqId ? EQUIPMENT_MAP[eqId] : null;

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
            const hits = raycaster.intersectObjects(allEquipmentMeshes, false);

            for (let i = 0; i < hits.length; i++) {
                // 非表示ラインのメッシュはスキップ
                let p = hits[i].object;
                let vis = true;
                while (p) {
                    if (p.visible === false) { vis = false; break; }
                    p = p.parent;
                }
                if (!vis) continue;

                const hitEqId = hits[i].object.userData.equipmentId;
                if (isHousingTransparent && hitEqId === 'mill_housing') {
                    continue;
                }
                if (hitEqId && EQUIPMENT_MAP[hitEqId]) {
                    selectEquipment(hitEqId, true);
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
            setPltcmModel: setPltcmModel,
            setHousingTransparent: setHousingTransparent,
            setFloor1Transparent: setFloor1Transparent,
            setElecWallTransparent: setElecWallTransparent,
            setDimOthers: setDimOthers,
            setShowLabels: setShowLabels,
            updateLabels: updateLabels,
            onSelect: onSelect,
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
