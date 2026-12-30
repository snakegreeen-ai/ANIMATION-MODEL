/**
 * V2 3Dインタラクション管理
 * ・クリックで選択、ダブルクリックで機器へ近づく（V17）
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
        const States = global.ZRM.materialStates;
        const indexed = new Set();

        /** 指定した階層の機器部品を索引へ加える（CGLのように後から構築するラインは、構築後に呼ぶ） */
        function indexSceneEquipment(rootObj) {
            const uses = new Map();     // 材質 → 使っている部品の数
            rootObj.traverse(function (obj) {
                if (obj.isMesh && !indexed.has(obj) && obj.material && !Array.isArray(obj.material)) uses.set(obj.material, (uses.get(obj.material) || 0) + 1);
            });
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
                        // 前面扉は、ハウジングの透過に合わせて1枚ずつ透かすため、専用の材質にする
                        States.register(obj, eqId === 'mill_front_door' ? 1 : uses.get(obj.material));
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
        const rooms = global.ZRM.operatorRooms;
        const deskListeners = [];   // 運転室の操作デスクのボタンを押した時の通知先
        let focusOnPick = false;    // 1回のクリックでも機器へ視点を寄せるか（通常はダブルクリックで寄せる）
        let showLabels = false;
        const selectListeners = [];
        const focusListeners = [];  // 機器へ視点を寄せる直前の通知先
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

        /** 運転室の壁・屋根・窓を透かす */
        function setRoomTransparent(flag) { rooms.setClear(flag); }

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

        /** ハウジング透過中は、前面扉も透かして内部のロールを見せる（扉自体の選択中は除く） */
        function applyDoorClear() {
            if (!isHousingTransparent || selectedEquipmentId === 'mill_front_door') return;
            (meshIndex.mill_front_door || []).forEach(function (mesh) {
                if (!mesh.material) return;
                States.setBlend(mesh.material, true, 0.12, false);
            });
        }

        let ghosts = [];            // 追う視点で、手前をふさぐため薄く見せている機器
        /** 手前の機器を薄くして、奥の動きを見せる。ids が空なら元へ戻す */
        function setGhost(ids) {
            const next = (Array.isArray(ids) ? ids : []).filter(function (id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(meshIndex, id); });
            if (next.join() === ghosts.join()) return;
            ghosts = next;
            applyHighlightStyles();
        }

        function applyHighlightStyles() {
            rooms.release();
            allEquipmentMeshes.forEach(function (mesh) {
                const eqId = mesh.userData.equipmentId;
                if (eqId === 'mill_housing') return;
                States.setState(mesh, !selectedEquipmentId ? (ghosts.indexOf(eqId) !== -1 ? 'dim' : 'normal') : (eqId === selectedEquipmentId ? 'selected' : (isDimOthers ? 'dim' : 'normal')));
            });
            applyDoorClear();
            // 強調・減光で書き換わった部品へ、現在の透過設定を再適用する
            lineModels.forEach(function (m) {
                if (isHousingTransparent) m.setHousingTransparent(true);
                if (isElecWallTransparent) m.setElecWallTransparent(true);
            });
            rooms.refresh();
        }

        function selectEquipment(eqId, shouldFocusCamera) {
            if (eqId !== null && !EQUIPMENT_MAP[eqId]) {
                return false;
            }
            if (eqId && shouldFocusCamera !== false) focusListeners.forEach(function (fn) { fn(); });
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
                if (rooms.hasRoom(eq.id)) setRoomTransparent(true);
            }

            applyHighlightStyles();

            if (eq && shouldFocusCamera !== false) {
                sceneMgr.flyTo(eq.cameraPos, eq.cameraTarget, 750);
            }

            selectListeners.forEach(function (fn) {
                fn(eq, {
                    housingTransparent: isHousingTransparent,
                    floor1Transparent: isFloor1Transparent,
                    elecWallTransparent: isElecWallTransparent,
                    roomTransparent: rooms.isClear()
                });
            });
            return true;
        }

        /** クリックできる部品か。電気室の床や壁は、向こう側を選ばせないための目隠しとして当てる */
        function canHit(mesh) {
            const u = mesh.userData;
            if (u.pickBlock) return true;
            if (u.passClick) return false;
            return !u.noPick && !(isHousingTransparent && u.equipmentId === 'mill_housing') && Boolean(EQUIPMENT_MAP[u.equipmentId]);
        }
        /** 画面の位置で最初に当たる部品 { object, distance }。無ければ null */
        function hitAt(clientX, clientY) {
            const rect = domElement.getBoundingClientRect();
            if (!(rect.width > 0 && rect.height > 0) || !isFinite(clientX) || !isFinite(clientY)) return null;
            pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
            camera.updateMatrixWorld();
            raycaster.setFromCamera(pointer, camera);
            return global.ZRM.pickNearest(raycaster, pickableMeshes, canHit);
        }
        sceneMgr.setPicker(function (x, y) {
            const h = hitAt(x, y);
            return h ? raycaster.ray.at(h.distance, new THREE.Vector3()) : null;
        });

        const DOUBLE_MS = 380;
        let lastClick = { id: null, time: -Infinity, x: 0, y: 0 };
        domElement.addEventListener('pointerup', function (e) {
            if (e.button !== 0 || sceneMgr.controls.wasDrag()) return;
            const hit = hitAt(e.clientX, e.clientY);
            const data = hit ? hit.object.userData : null;
            if (!data || data.pickBlock) { lastClick.id = null; return; }
            // 運転室の操作デスクのボタン。押した時は機器の選択を変えない
            const key = data.deskKeyAt ? data.deskKeyAt(raycaster.ray.at(hit.distance, new THREE.Vector3())) : null;
            if (key) { lastClick.id = null; deskListeners.forEach(function (fn) { fn(key); }); return; }
            const hitEqId = data.equipmentId;
            const now = performance.now();
            const twice = lastClick.id === hitEqId && now - lastClick.time < DOUBLE_MS && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 8;
            lastClick = { id: twice ? null : hitEqId, time: now, x: e.clientX, y: e.clientY };
            // 扉の開いた盤では、中の部品まで特定する。選択中の盤なら視点は動かさない
            const part = elecRooms && !data.isDoor ? elecRooms.pickPart(hitEqId, raycaster.ray) : -1;
            if (twice && part < 0) { selectEquipment(hitEqId, true); return; }
            if (part < 0 && hitEqId === selectedEquipmentId && !data.isDoor && elecRooms && elecRooms.isOpen(hitEqId)) return;    // 部品の無い所
            if (hitEqId !== selectedEquipmentId || part < 0) selectEquipment(hitEqId, focusOnPick);
            if (part >= 0) partListeners.forEach(function (fn) { fn(hitEqId, part); });
        });

        // 3D投影HTMLラベル管理
        const labelElements = [];
        function rebuildLabels() {
            labelElements.length = 0;
            if (!labelLayerEl) return;
            labelLayerEl.textContent = '';
            EQUIPMENT_LIST.forEach(function (eq) {
                const el = document.createElement('button');
                el.type = 'button';
                el.className = 'label-3d-pin';
                el.textContent = global.ZRM.nameLang.shortOf(eq);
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
            setRoomTransparent: setRoomTransparent,
            getRoomTransparent: rooms.isClear,
            /** 運転室の操作デスクのボタンが押された時に呼ばれる fn(ボタンの種類) */
            onDesk: function (fn) { if (typeof fn === 'function') deskListeners.push(fn); },
            setDimOthers: setDimOthers,
            setGhost: setGhost,
            setShowLabels: setShowLabels,
            setFocusOnPick: function (flag) { focusOnPick = Boolean(flag); },
            updateLabels: updateLabels,
            onSelect: onSelect,
            onBeforeFocus: function (fn) { if (typeof fn === 'function') focusListeners.push(fn); },
            hitAt: hitAt,
            onPart: function (fn) { if (typeof fn === 'function') partListeners.push(fn); },
            setElecRooms: function (rooms) { if (elecRooms) elecRooms.setSelected(null); elecRooms = rooms || null; },
            getElecRooms: function () { return elecRooms; },
            getSelectedId: function () { return selectedEquipmentId; },
            getHousingTransparent: function () { return isHousingTransparent; },
            getFloor1Transparent: function () { return isFloor1Transparent; },
            getElecWallTransparent: function () { return isElecWallTransparent; },
            /** 機器の3D部品。動いている部品を追う視点が使う */
            /** 名前の言語が替わった時に、3D画面の札だけを書き直す */
            refreshNames: function () { labelElements.forEach(function (l) { l.el.textContent = global.ZRM.nameLang.shortOf(l.eq); }); },
            getMeshes: function (id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(meshIndex, id) ? meshIndex[id] : []; },
            getIndexedEquipmentIds: function () {
                return Object.keys(meshIndex).filter(function (id) { return Boolean(EQUIPMENT_MAP[id]); });
            }
        };
    }

    global.ZRM.createInteractionManager = createInteractionManager;
})(window);
