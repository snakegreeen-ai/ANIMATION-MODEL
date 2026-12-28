/**
 * V5 建屋・共通設備ビルダー（ZRM / PLTCM 共用）
 * ・外壁／折板屋根／天窓／側窓／屋根トラス／高天井照明
 * ・配管・ケーブルラック、消火設備、安全柵・標識・通路、天井クレーン付帯、コイルヤード、作業員
 * 外壁と屋根は内側だけが見える片面表示とし、外からの俯瞰を妨げない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const Z = global.ZRM;

    function planeUv(w, h, mat, tile) {
        const geo = new THREE.PlaneGeometry(w, h);
        if (tile) {
            const uv = geo.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
        }
        const m = new THREE.Mesh(geo, mat);
        m.userData.noShadow = true;
        m.userData.noPick = true;
        m.userData.noDim = true;
        return m;
    }

    function markBackground(group, noShadow) {
        group.traverse(function (o) {
            if (!o.isMesh) return;
            o.userData.noPick = true;
            o.userData.noDim = true;
            if (noShadow) o.userData.noShadow = true;
        });
        return group;
    }

    /** 建屋外周の構内舗装（地下ピットが見えるよう建屋部分はくり抜く） */
    function makeApron(mats, o) {
        const ground = new THREE.Shape();
        ground.moveTo(-150, -110); ground.lineTo(150, -110); ground.lineTo(150, 110); ground.lineTo(-150, 110);
        ground.closePath();
        const hole = new THREE.Path();
        hole.moveTo(o.xMin, -o.zMin); hole.lineTo(o.xMax, -o.zMin);
        hole.lineTo(o.xMax, -o.zMax); hole.lineTo(o.xMin, -o.zMax);
        hole.closePath();
        ground.holes.push(hole);
        // 電気室棟の地下を見せる範囲もくり抜く（ふたは elecRoomBuilder.js が受け持つ）
        (o.pits || []).forEach(function (p) {
            const pit = new THREE.Path();
            pit.moveTo(p.x0, -p.z1); pit.lineTo(p.x1, -p.z1); pit.lineTo(p.x1, -p.z0); pit.lineTo(p.x0, -p.z0);
            pit.closePath();
            ground.holes.push(pit);
        });
        const gGeo = new THREE.ShapeGeometry(ground);
        const guv = gGeo.attributes.uv;
        for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) / 12, guv.getY(i) / 12);
        const apron = new THREE.Mesh(gGeo, mats.concreteMat);
        apron.rotation.x = -Math.PI / 2;
        apron.position.y = -0.06;
        return apron;
    }

    /**
     * 建屋鉄骨を「奥側・手前側（操作側）・屋根梁」に分ける入れ物。
     * 操作側の外から見る時は手前の柱とガーダーを、俯瞰時は屋根梁を隠し、設備を見やすくする。
     */
    function createSteelFrame(root, eave) {
        const back = new THREE.Group();
        const front = new THREE.Group();
        const top = new THREE.Group();
        return {
            top: top,
            side: function (z) { return z > 0 ? front : back; },
            finish: function () { [back, front, top].forEach(function (g) { Z.compactGroup(g); root.add(g); }); },
            updateView: function (camera) {
                if (!camera || !camera.position) return;
                front.visible = camera.position.z < 13.6;
                top.visible = camera.position.y < eave;
            }
        };
    }

    /**
     * 建屋外装。o = { xMin, xMax, zMin, zMax, eave, ridgeY, ridgeZ, bay, id, noGround, ends }
     * ends: 上流側・下流側の妻壁 ['full'|'none'|{eave,ridgeY}（隣の低い棟の屋根より上だけ）]
     */
    function buildShell(parent, mats, o) {
        const wallG = new THREE.Group();
        const roofG = new THREE.Group();
        const len = o.xMax - o.xMin;
        const wid = o.zMax - o.zMin;
        const cx = (o.xMin + o.xMax) / 2;
        const cz = (o.zMin + o.zMax) / 2;
        const winLo = o.eave * 0.60;
        const winHi = o.eave * 0.78;

        // --- 長手壁（腰壁コンクリート＋折板＋連窓） ---
        [[o.zMin, 0], [o.zMax, Math.PI]].forEach(function (w) {
            [[0, 1.3, mats.concreteMat, 12], [1.3, winLo, mats.wallMat, 1.4],
                [winLo, winHi, mats.windowGlow, 0], [winHi, o.eave, mats.wallMat, 1.4]].forEach(function (b) {
                const p = planeUv(len, b[1] - b[0], b[2], b[3]);
                p.position.set(cx, (b[0] + b[1]) / 2, w[0]);
                p.rotation.y = w[1];
                wallG.add(p);
            });
            // 窓の縦桟
            const nMul = Math.round(len / 1.5);
            for (let i = 0; i <= nMul; i++) {
                const mul = planeUv(0.07, winHi - winLo, mats.structureSteel, 0);
                mul.position.set(o.xMin + (len / nMul) * i, (winLo + winHi) / 2, w[0] + (w[1] ? -0.02 : 0.02));
                mul.rotation.y = w[1];
                wallG.add(mul);
            }
            [winLo, (winLo + winHi) / 2, winHi, 1.3].forEach(function (y) {
                const bar = planeUv(len, 0.09, mats.structureSteel, 0);
                bar.position.set(cx, y, w[0] + (w[1] ? -0.025 : 0.025));
                bar.rotation.y = w[1];
                wallG.add(bar);
            });
        });

        // --- 妻壁（五角形） ---
        const ends = o.ends || ['full', 'full'];
        [[o.xMin, Math.PI / 2], [o.xMax, -Math.PI / 2]].forEach(function (w, wi) {
            const end = ends[wi];
            if (end === 'none') return;
            const low = typeof end === 'object' ? end : null;
            const s = w[1] > 0 ? -1 : 1; // 面内の横軸とワールドZの対応
            const shape = new THREE.Shape();
            shape.moveTo(-wid / 2, low ? low.eave : 0);
            if (low) shape.lineTo(s * (o.ridgeZ - cz), low.ridgeY);
            shape.lineTo(wid / 2, low ? low.eave : 0);
            shape.lineTo(wid / 2, o.eave);
            shape.lineTo(s * (o.ridgeZ - cz), o.ridgeY);
            shape.lineTo(-wid / 2, o.eave);
            shape.closePath();
            const geo = new THREE.ShapeGeometry(shape);
            const uv = geo.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.4, uv.getY(i) / 1.4);
            const gable = new THREE.Mesh(geo, mats.wallMat);
            gable.position.set(w[0], 0, cz);
            gable.rotation.y = w[1];
            wallG.add(gable);
            if (low) return;
            // 製品・原料搬入用の大型シャッター
            const dir = w[1] > 0 ? 1 : -1;
            const door = planeUv(5.2, 5.0, mats.tcmShutterMat, 0);
            door.position.set(w[0] + dir * 0.03, 2.5, o.zMax - 5.0);
            door.rotation.y = w[1];
            wallG.add(door);
            [[-2.7, 2.5, 0.2, 5.0], [2.7, 2.5, 0.2, 5.0], [0, 5.1, 5.6, 0.3]].forEach(function (f) {
                const fr = planeUv(f[2], f[3], mats.safetyYellow, 0);
                fr.position.set(w[0] + dir * 0.05, f[1], o.zMax - 5.0 + f[0]);
                fr.rotation.y = w[1];
                wallG.add(fr);
            });
        });

        // --- 折板屋根＋天窓 ---
        [[o.zMin, 1], [o.zMax, -1]].forEach(function (e) {
            const run = Math.abs(o.ridgeZ - e[0]);
            const rise = o.ridgeY - o.eave;
            const slope = Math.hypot(run, rise);
            const holder = new THREE.Group();
            holder.position.set(cx, (o.eave + o.ridgeY) / 2, (e[0] + o.ridgeZ) / 2);
            holder.rotation.x = Math.PI / 2 - e[1] * Math.atan2(rise, run);
            const roof = planeUv(len, slope, mats.roofMat, 1.4);
            holder.add(roof);
            const sky = planeUv(len * 0.96, 1.7, mats.skylightMat, 0);
            sky.position.set(0, 0, 0.03);
            holder.add(sky);
            for (let x = -len * 0.48; x <= len * 0.48; x += 2.0) {
                const rib = planeUv(0.08, 1.7, mats.structureSteel, 0);
                rib.position.set(x, 0, 0.05);
                holder.add(rib);
            }
            wallG.add(holder);
            // 母屋（C形鋼）
            const nP = Math.max(4, Math.round(run / 2.2));
            for (let i = 0; i <= nP; i++) {
                const t = i / nP;
                roofG.add(Z.makeBox(len, 0.16, 0.07, mats.structureSteel,
                    cx, o.eave + rise * t - 0.14, e[0] + (o.ridgeZ - e[0]) * t));
            }
        });

        // --- 屋根トラス（上弦・下弦・束・斜材）と高天井照明 ---
        const bottomY = o.eave - 0.25;
        for (let x = o.trussStart; x <= o.xMax + 0.01; x += o.bay) {
            if (x < o.xMin - 0.01) continue;
            const n = 10;
            let prev = null;
            for (let i = 0; i <= n; i++) {
                const z = o.zMin + (wid / n) * i;
                const t = z <= o.ridgeZ ? (z - o.zMin) / (o.ridgeZ - o.zMin) : (o.zMax - z) / (o.zMax - o.ridgeZ);
                const yTop = o.eave + (o.ridgeY - o.eave) * t - 0.24;
                if (yTop - bottomY > 0.15) {
                    roofG.add(Z.makeCylinderBetween([x, bottomY, z], [x, yTop, z], 0.045, mats.structureSteel, 8));
                }
                if (prev) {
                    roofG.add(Z.makeCylinderBetween([x, prev.y, prev.z], [x, yTop, z], 0.07, mats.structureSteel, 8));
                    roofG.add(i % 2 ?
                        Z.makeCylinderBetween([x, bottomY, prev.z], [x, yTop, z], 0.035, mats.structureSteel, 8) :
                        Z.makeCylinderBetween([x, prev.y, prev.z], [x, bottomY, z], 0.035, mats.structureSteel, 8));
                }
                prev = { y: yTop, z: z };
            }
            roofG.add(Z.makeBox(0.12, 0.14, wid, mats.structureSteel, x, bottomY, cz));
        }
        for (let x = o.trussStart + o.bay / 2; x < o.xMax; x += o.bay / 2) {
            if (x < o.xMin + 1) continue;
            [0.25, 0.5, 0.75].forEach(function (k) {
                const z = o.zMin + wid * k;
                roofG.add(Z.makePost(0.012, 0.8, mats.darkSteel, x, bottomY - 0.1, z, 6));
                roofG.add(Z.makePost(0.14, 0.22, mats.galvSteel, x, bottomY - 0.55, z, 16));
                const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, 0.22, 24, 1, true), mats.galvSteel);
                shade.position.set(x, bottomY - 0.76, z);
                roofG.add(shade);
                const lens = new THREE.Mesh(new THREE.CircleGeometry(0.30, 24), mats.lampGlow);
                lens.rotation.x = Math.PI / 2;
                lens.position.set(x, bottomY - 0.86, z);
                roofG.add(lens);
            });
        }

        if (!o.noGround) wallG.add(makeApron(mats, o));

        markBackground(wallG, true);
        markBackground(roofG, true);
        Z.finishDetail(parent, wallG, o.id);
        Z.finishDetail(parent, roofG, o.id);
        return {
            /** 俯瞰時は屋根の骨組みを隠し、設備を見やすくする */
            updateView: function (camera) {
                if (camera && camera.position) roofG.visible = camera.position.y < o.eave - 0.4;
            },
            roofGroup: roofG
        };
    }

    /** 作業員（身長約1.72m・寸法比較用）。pose: stand / point / panel（盤や記録板に向かう）/ inspect（手元の板をのぞき込む） */
    function makeWorker(mats, pose) {
        const g = new THREE.Group();
        const armLift = pose === 'point' ? -1.25 : (pose === 'panel' || pose === 'inspect' ? -0.85 : -0.08);
        const lean = pose === 'inspect' ? 0.42 : 0;       // 頭を下げる角度
        [-0.095, 0.095].forEach(function (x) {
            g.add(Z.makeBox(0.10, 0.09, 0.26, mats.hoseRubber, x, 0.045, 0.035));
            g.add(Z.makeCylinderBetween([x, 0.08, 0], [x, 0.86, 0], 0.072, mats.workwear, 14));
        });
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.34, 6, 18), mats.workwear);
        torso.scale.z = 0.70;
        torso.position.y = 1.14;
        const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.182, 0.42, 20), mats.hiVis);
        vest.scale.z = 0.72;
        vest.position.y = 1.16;
        g.add(torso, vest);
        [1.06, 1.24].forEach(function (y) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.035, 20), mats.lineWhite);
            band.scale.z = 0.73;
            band.position.y = y;
            g.add(band);
        });
        [-1, 1].forEach(function (s) {
            const arm = new THREE.Group();
            arm.position.set(s * 0.215, 1.38, 0);
            arm.rotation.x = s > 0 ? armLift : (lean ? -0.70 : -0.10);
            arm.rotation.z = s * 0.10;
            arm.add(Z.makeCylinderBetween([0, 0, 0], [0, -0.52, 0], 0.048, mats.workwear, 12));
            const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), mats.lineWhite);
            hand.position.y = -0.56;
            arm.add(hand);
            g.add(arm);
        });
        g.add(Z.makePost(0.05, 0.12, mats.skin, 0, 1.47, 0, 12));
        const top = new THREE.Group();
        top.position.y = 1.50;
        top.rotation.x = lean;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.098, 18, 14), mats.skin);
        head.scale.y = 1.18;
        head.position.y = 0.09;
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.helmetWhite);
        helmet.position.y = 0.12;
        const brim = Z.makePost(0.142, 0.014, mats.helmetWhite, 0, 0.122, 0.022, 20);
        top.add(head, helmet, brim);
        g.add(top);
        return g;
    }

    function addWorkers(parent, mats, list, id) {
        const g = new THREE.Group();
        list.forEach(function (w) {
            const p = makeWorker(mats, w[4]);
            p.position.set(w[0], w[1], w[2]);
            p.rotation.y = w[3];
            g.add(p);
        });
        Z.finishDetail(parent, g, id);
    }

    /** ケーブルラック＋配管ラック（X方向） */
    function addPipeRack(parent, mats, o) {
        const g = new THREE.Group();
        const len = o.x1 - o.x0;
        const cx = (o.x0 + o.x1) / 2;
        // 門形支柱
        const n = Math.max(1, Math.round(len / 5));
        for (let i = 0; i <= n; i++) {
            const x = o.x0 + 0.3 + ((len - 0.6) / n) * i;
            if ((o.skip || []).some(function (s) { return x > s[0] && x < s[1]; })) continue;
            [-0.62, 0.62].forEach(function (dz) {
                g.add(Z.makeBox(0.16, o.y + 1.0, 0.16, mats.structureSteel, x, (o.y + 1.0) / 2, o.z + dz));
                g.add(Z.makeBox(0.34, 0.04, 0.34, mats.darkSteel, x, 0.02, o.z + dz));
            });
            [0, 0.92].forEach(function (dy) {
                g.add(Z.makeBox(0.12, 0.12, 1.55, mats.structureSteel, x, o.y + dy, o.z));
            });
        }
        // 下段：プロセス配管（識別色）
        [[mats.waterPipe, 0.11, -0.48], [mats.airPipe, 0.06, -0.22], [mats.steamPipe, 0.13, 0.08], [mats.pipeHydraulic, 0.05, 0.32],
            [mats.pipeReturn, 0.06, 0.50]].forEach(function (p) {
            g.add(Z.makeXRoll(p[1], len, p[0], cx, o.y + 0.06 + p[1], o.z + p[2], 18));
            for (let x = o.x0 + 2.5; x < o.x1; x += 6) {
                g.add(Z.makeXRoll(p[1] * 1.55, 0.05, mats.galvSteel, x + p[2], o.y + 0.06 + p[1], o.z + p[2], 18));
            }
        });
        // 上段：はしご形ケーブルラック＋電力／制御ケーブル
        [-0.34, 0.34].forEach(function (dz) {
            [-0.27, 0.27].forEach(function (e) {
                g.add(Z.makeBox(len, 0.11, 0.025, mats.galvSteel, cx, o.y + 1.04, o.z + dz + e));
            });
            for (let k = 0; k < 6; k++) {
                g.add(Z.makeXRoll(0.026 + (k % 3) * 0.006, len, mats.cableJacket, cx, o.y + 1.04, o.z + dz - 0.2 + k * 0.08, 8));
            }
        });
        for (let x = o.x0 + 0.4; x < o.x1; x += 0.8) {
            g.add(Z.makeBox(0.04, 0.025, 1.24, mats.galvSteel, x, o.y + 0.995, o.z));
        }
        Z.finishDetail(parent, g, o.id);
    }

    /** 粉末消火器＋標識 */
    function makeExtinguisher(mats, signMat) {
        const g = new THREE.Group();
        g.add(Z.makePost(0.085, 0.46, mats.firePipe, 0, 0.30, 0, 18));
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.084, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.firePipe);
        dome.position.y = 0.52;
        g.add(dome, Z.makePost(0.02, 0.10, mats.brass, 0, 0.62, 0, 8));
        g.add(Z.makeBox(0.03, 0.03, 0.16, mats.darkSteel, 0, 0.67, 0.03));
        g.add(Z.makeHose([[0.02, 0.62, 0], [0.13, 0.52, 0.02], [0.11, 0.22, 0.03]], 0.013, mats.hoseRubber, 10));
        g.add(Z.makeBox(0.26, 0.06, 0.26, mats.firePipe, 0, 0.03, 0));
        g.add(Z.makeBox(0.04, 1.5, 0.04, mats.darkSteel, 0, 0.75, -0.12));
        g.add(Z.makeBox(0.28, 0.42, 0.02, signMat, 0, 1.5, -0.09));
        return g;
    }

    function makeHydrantBox(mats, signMat) {
        const g = new THREE.Group();
        g.add(Z.makeBox(0.85, 1.25, 0.28, mats.firePipe, 0, 0.72, 0));
        g.add(Z.makeBox(0.78, 1.16, 0.02, mats.firePipe, 0, 0.72, 0.145));
        g.add(Z.makeBox(0.60, 0.24, 0.02, signMat, 0, 1.08, 0.158));
        g.add(Z.makeZRoll(0.07, 0.06, mats.ledRed, 0.28, 1.42, 0.08, 18));
        return g;
    }

    /** CO2ボンベ集合装置 */
    function makeCo2Rack(mats, count) {
        const g = new THREE.Group();
        const w = count * 0.32;
        g.add(Z.makeBox(w + 0.2, 0.08, 0.55, mats.darkSteel, 0, 0.04, 0));
        for (let i = 0; i < count; i++) {
            const x = -w / 2 + 0.16 + i * 0.32;
            g.add(Z.makePost(0.125, 1.35, mats.co2Bottle, x, 0.76, 0, 20));
            const d = new THREE.Mesh(new THREE.SphereGeometry(0.124, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.co2Bottle);
            d.position.set(x, 1.42, 0);
            g.add(d, Z.makePost(0.028, 0.16, mats.brass, x, 1.60, 0, 10));
            g.add(Z.makeHose([[x, 1.66, 0], [x + 0.05, 1.80, -0.08], [x, 1.90, -0.16]], 0.014, mats.hoseRubber, 8));
        }
        g.add(Z.makeXRoll(0.045, w + 0.3, mats.firePipe, 0, 1.90, -0.18, 14));
        [0.55, 1.15].forEach(function (y) {
            g.add(Z.makeBox(w + 0.15, 0.06, 0.04, mats.galvSteel, 0, y, 0.15));
            g.add(Z.makeBox(w + 0.15, 0.06, 0.04, mats.galvSteel, 0, y, -0.15));
        });
        [-w / 2 - 0.06, w / 2 + 0.06].forEach(function (x) { g.add(Z.makeBox(0.06, 2.0, 0.42, mats.galvSteel, x, 1.0, 0)); });
        return g;
    }

    /** 安全柵（メッシュパネル・X方向） */
    function makeFence(len, mats) {
        const g = new THREE.Group();
        const n = Math.max(1, Math.round(len / 1.5));
        const w = len / n;
        for (let i = 0; i <= n; i++) {
            g.add(Z.makeBox(0.06, 1.55, 0.06, mats.safetyYellow, -len / 2 + w * i, 0.775, 0));
            g.add(Z.makeBox(0.16, 0.02, 0.16, mats.safetyYellow, -len / 2 + w * i, 0.01, 0));
        }
        [0.18, 1.48].forEach(function (y) { g.add(Z.makeBox(len, 0.035, 0.035, mats.safetyYellow, 0, y, 0)); });
        const nv = Math.round(len / 0.12);
        for (let i = 1; i < nv; i++) g.add(Z.makeBox(0.008, 1.3, 0.008, mats.darkSteel, -len / 2 + (len / nv) * i, 0.83, 0));
        for (let y = 0.30; y < 1.45; y += 0.14) g.add(Z.makeBox(len, 0.008, 0.008, mats.darkSteel, 0, y, 0));
        return g;
    }

    /** 帯掛けされた在庫コイル（受け台付き） */
    let coilTags = null;
    /** コイルに貼る荷札（番号は見本。実在の製品番号ではない） */
    function coilTag(i) {
        if (!coilTags) coilTags = ['A-1021', 'B-2047', 'C-3068'].map(function (n) { return Z.makeSignMaterial([n, '見本'], '#f3f1ea', '#222222', 0.30, 0.20); });
        return coilTags[i % coilTags.length];
    }

    /** 結束帯を巻いたコイル（芯の高さ cy） */
    function addBoundCoil(g, mats, r, width, cx, cy) {
        g.add(Z.makeZRoll(r, width, mats.coilSteel, cx, cy, 0, 48));
        g.add(Z.makeZRoll(0.254, width + 0.012, mats.hoseRubber, cx, cy, 0, 28));
        [-0.30, 0, 0.30].forEach(function (k) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.032, 48, 1, true), mats.darkSteel);
            band.rotation.x = Math.PI / 2;
            band.position.set(cx, cy, width * k);
            g.add(band);
        });
        const tag = Z.makeBox(0.26, 0.17, 0.004, coilTag(Math.round(r * 100)), cx + r * 0.60, cy + r * 0.10, width / 2 + 0.006);
        tag.rotation.z = -0.12;
        g.add(tag);
    }

    function makeStoredCoil(mats, r, width) {
        const g = new THREE.Group();
        addBoundCoil(g, mats, r, width, 0, r + 0.16);
        [-1, 1].forEach(function (s) {
            const wedge = Z.makeBox(0.34, 0.24, width + 0.1, mats.safetyYellow, s * r * 0.62, 0.17, 0);
            wedge.rotation.z = s * 0.42;
            g.add(wedge);
        });
        g.add(Z.makeBox(r * 1.9, 0.10, width + 0.15, mats.darkSteel, 0, 0.05, 0));
        return g;
    }

    function addCoilYard(parent, mats, coils, id) {
        const g = new THREE.Group();
        coils.forEach(function (c) {
            const s = makeStoredCoil(mats, c[2], c[3]);
            s.position.set(c[0], 0, c[1]);
            g.add(s);
        });
        upperTier(coils).forEach(function (u) {
            const s = new THREE.Group();
            addBoundCoil(s, mats, u.r, u.width, 0, 0);
            s.position.set(u.x, u.y, u.z);
            g.add(s);
        });
        Z.finishDetail(parent, g, id);
    }

    /**
     * 2段目のコイル：同じ列で隣り合う2本の谷へ載せる（[x, z, 半径, 幅] の一覧から、1つおきの谷を選ぶ）。
     * 下の2本の両方に接する位置を求めるため、浮いたり食い込んだりしない
     */
    function upperTier(coils) {
        const out = [];
        const rows = {};
        coils.forEach(function (c) { (rows[c[1]] = rows[c[1]] || []).push(c); });
        Object.keys(rows).forEach(function (k) {
            const row = rows[k].slice().sort(function (a, b) { return a[0] - b[0]; });
            for (let i = 0; i + 1 < row.length; i += 2) {
                const a = row[i];
                const b = row[i + 1];
                const r = Math.min(a[2], b[2]) - 0.02;
                const ay = a[2] + 0.16;
                const by = b[2] + 0.16;
                const dx = b[0] - a[0];
                const dy = by - ay;
                const d = Math.hypot(dx, dy);
                const ra = a[2] + r;
                const rb = b[2] + r;
                if (d >= ra + rb || d < 2 * r * 0.98) continue;       // 谷が広すぎて落ちる、または下の2本が重なっている
                const m = (ra * ra - rb * rb + d * d) / (2 * d);
                const h = Math.sqrt(Math.max(0, ra * ra - m * m));
                if (h < 0.75 * r) continue;                           // 谷が広く、押し広げる力が大きい置き方は避ける
                out.push({ x: a[0] + dx * m / d - dy * h / d, y: ay + dy * m / d + dx * h / d, z: a[1], r: r, width: Math.min(a[3], b[3]) });
            }
        });
        return out;
    }

    /** 歩行者通路（緑帯＋白線）と横断部 */
    function addWalkway(g, mats, x0, x1, z, w) {
        const len = x1 - x0;
        const cx = (x0 + x1) / 2;
        const lane = Z.makeBox(len, 0.008, w, mats.walkwayMat, cx, 0.008, z);
        lane.userData.noPick = true;
        g.add(lane);
        [-1, 1].forEach(function (s) {
            const ln = Z.makeBox(len, 0.010, 0.09, mats.lineWhite, cx, 0.010, z + s * (w / 2 + 0.045));
            ln.userData.noPick = true;
            g.add(ln);
        });
    }

    function buildSigns(mats) {
        return {
            safety: Z.makeSignMaterial(['安全第一'], '#1f7a45', '#ffffff', 3, 0.8),
            crane: Z.makeSignMaterial(['頭上注意', '天井クレーン作動中'], '#f2c21a', '#1a1a1a', 1.6, 0.8),
            keepOut: Z.makeSignMaterial(['立入禁止', 'KEEP OUT'], '#c9302c', '#ffffff', 1.1, 0.7),
            fire: Z.makeSignMaterial(['消火器'], '#c9302c', '#ffffff', 0.28, 0.42),
            hydrant: Z.makeSignMaterial(['消火栓'], '#ffffff', '#c9302c', 0.6, 0.24),
            pinch: Z.makeSignMaterial(['巻込まれ注意'], '#f2c21a', '#1a1a1a', 1.1, 0.4),
            acid: Z.makeSignMaterial(['塩酸使用区域', '保護具着用'], '#e07b1f', '#1a1a1a', 1.4, 0.7)
        };
    }

    // ============================================================
    // ZRM 建屋・共通設備
    // ============================================================
    function buildZrmFacility(scene, mats) {
        const B = Z.ZRM_LAYOUT.BUILDING;
        const signs = buildSigns(mats);
        const shell = buildShell(scene, mats, {
            xMin: B.xMin, xMax: B.xMax, zMin: B.zMin, zMax: B.zMax, eave: B.eave, ridgeY: B.ridgeY, ridgeZ: B.ridgeZ,
            bay: 8, trussStart: -20, id: 'zrm_building_shell', pits: Z.elecGroundHoles(Z.ZRM_LAYOUT)
        });

        // 天井クレーン付帯（サドル・歩廊・給電ケーブル・ペンダント）
        const crane = new THREE.Group();
        const bx = -3.5;
        [11.4, -14.4].forEach(function (z) {
            crane.add(Z.makeBox(3.2, 0.34, 0.42, mats.safetyOrange, bx, 8.88, z));
            [-1.2, 1.2].forEach(function (dx) { crane.add(Z.makeZRoll(0.19, 0.14, mats.darkSteel, bx + dx, 8.79, z, 24)); });
            crane.add(Z.makeBox(0.36, 0.36, 0.42, mats.motorBody, bx + 1.2, 8.98, z + (z > 0 ? -0.42 : 0.42)));
            crane.add(Z.makeBox(0.12, 0.26, 0.26, mats.hoseRubber, bx + 1.66, 8.88, z));
            crane.add(Z.makeBox(0.12, 0.26, 0.26, mats.hoseRubber, bx - 1.66, 8.88, z));
        });
        const walk = Z.makeGrating(24.4, 0.62, mats.galvSteel, mats.safetyYellow);
        walk.rotation.y = Math.PI / 2;
        walk.position.set(bx - 0.60, 9.05, -1.5);
        crane.add(walk, Z.makeHandrail([bx - 0.90, 9.08, -13.6], [bx - 0.90, 9.08, 10.6], 0.95, mats.safetyYellow));
        [-0.42, 0.42].forEach(function (dx) {
            crane.add(Z.makeZRoll(0.10, 0.10, mats.darkSteel, bx + dx, 8.72, 0.6, 18));
            crane.add(Z.makeZRoll(0.10, 0.10, mats.darkSteel, bx + dx, 8.72, -0.6, 18));
        });
        const drum = Z.makeXRoll(0.21, 0.9, mats.galvSteel, bx, 8.02, 0.35, 28);
        crane.add(drum);
        for (let i = 0; i < 10; i++) {
            const z0 = -13 + i * 1.35;
            crane.add(Z.makeHose([[bx + 0.42, 8.62, z0], [bx + 0.42, 8.0, z0 + 0.67], [bx + 0.42, 8.62, z0 + 1.35]], 0.022, mats.cableJacket, 10));
        }
        crane.add(Z.makeHose([[bx + 0.55, 8.1, 0.7], [bx + 0.7, 5.6, 2.4], [bx + 0.7, 1.75, 2.6]], 0.016, mats.cableJacket, 14));
        crane.add(Z.makeBox(0.12, 0.42, 0.10, mats.safetyYellow, bx + 0.7, 1.55, 2.6));
        [-0.06, 0.06].forEach(function (dx) {
            crane.add(Z.makeCylinderBetween([bx + dx, 8.0, 0.05], [bx + dx, 6.9, 0.05], 0.012, mats.galvSteel, 8));
        });
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.036, 10, 24, Math.PI * 1.5), mats.galvSteel);
        hook.position.set(bx, 6.36, 0);
        hook.rotation.z = Math.PI * 0.75;
        crane.add(hook, Z.makePost(0.035, 0.2, mats.galvSteel, bx, 6.52, 0, 12));
        Z.finishDetail(scene, crane, 'zrm_overhead_crane');

        addPipeRack(scene, mats, { x0: -21.5, x1: 21.5, y: 4.55, z: -8.15, skip: [[-2.4, 2.4], [3.4, 5.6]], id: 'zrm_pipe_rack' });

        // 消火設備：CO2集合装置・ミル周囲放出ノズル・消火器・消火栓
        const fire = new THREE.Group();
        const co2 = makeCo2Rack(mats, 8);
        co2.position.set(12.5, 0, -10.6);
        fire.add(co2);
        fire.add(Z.makePipeRun([[11.2, 1.9, -10.78], [11.2, 4.25, -10.78], [11.2, 4.25, -2.2], [2.05, 4.25, -2.2]], 0.045, mats.firePipe));
        fire.add(Z.makePipeRun([[2.05, 4.25, -2.2], [2.05, 4.25, 1.75], [-2.05, 4.25, 1.75], [-2.05, 4.25, -2.2], [2.05, 4.25, -2.2]], 0.035, mats.firePipe));
        [[2.05, 1.2], [2.05, -1.2], [-2.05, 1.2], [-2.05, -1.2]].forEach(function (p) {
            fire.add(Z.makeCylinderBetween([p[0], 4.25, p[1]], [p[0] * 0.93, 3.88, p[1]], 0.018, mats.firePipe, 8));
            const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 16, 1, true), mats.hoseRubber);
            horn.position.set(p[0] * 0.90, 3.76, p[1]);
            horn.rotation.z = p[0] > 0 ? -0.35 : 0.35;
            fire.add(horn);
        });
        [[-18, 11.9, Math.PI], [16.5, 11.9, Math.PI], [-14.5, -14.75, 0], [11.7, -14.75, 0]].forEach(function (p) {
            const e = makeExtinguisher(mats, signs.fire);
            e.position.set(p[0], 0, p[1]);
            e.rotation.y = p[2];
            fire.add(e);
        });
        [[-10, 12.0, Math.PI], [20, 12.0, Math.PI]].forEach(function (p) {
            const h = makeHydrantBox(mats, signs.hydrant);
            h.position.set(p[0], 0, p[1]);
            h.rotation.y = p[2];
            fire.add(h);
        });
        Z.finishDetail(scene, fire, 'zrm_fire_protection');

        // 安全柵・通路・標識
        const safe = new THREE.Group();
        addWalkway(safe, mats, -22.5, 22.5, 11.1, 0.9);
        [[-10.9, 3.1], [11.6, 3.1]].forEach(function (f) {
            const fence = makeFence(3.0, mats);
            fence.position.set(f[0], 0, f[1]);
            safe.add(fence);
            safe.add(Z.makeBox(1.0, 0.36, 0.02, signs.pinch, f[0], 1.16, f[1] + 0.05));
        });
        [[-20.0, 3.2, -8.0], [20.0, 3.2, -8.0]].forEach(function (p) {
            safe.add(Z.makeBox(0.08, p[1] + 0.4, 0.08, mats.galvSteel, p[0], (p[1] + 0.4) / 2, p[2] + 1.0));
            safe.add(Z.makeBox(1.6, 0.8, 0.03, signs.crane, p[0], p[1], p[2] + 1.06));
        });
        const banner = Z.makeBox(4.6, 1.2, 0.05, signs.safety, -9.5, 5.6, -7.05);
        safe.add(banner);
        [-11.6, -7.4].forEach(function (x) { safe.add(Z.makePost(0.02, 0.6, mats.galvSteel, x, 5.0, -7.1, 8)); });
        safe.add(Z.makeBox(1.1, 0.7, 0.03, signs.keepOut, 11.2, 2.4, -15.08));
        Z.finishDetail(scene, safe, 'zrm_safety_facilities');

        addCoilYard(scene, mats, [
            // シャトル台車の走行帯（Z=5.6〜7.2）をあけて両側に置く
            [13.6, 4.2, 0.86, 1.24], [15.7, 4.2, 0.80, 1.24], [17.8, 4.2, 0.88, 1.10], [19.9, 4.2, 0.74, 1.24],
            [13.6, 8.7, 0.72, 1.24], [15.7, 8.7, 0.85, 1.24], [17.8, 8.7, 0.62, 1.00],
            [-17.0, 4.2, 0.88, 1.24], [-19.2, 4.2, 0.88, 1.24], [-17.0, 9.8, 0.84, 1.24], [-19.2, 9.8, 0.88, 1.24]
        ], 'zrm_coil_yard');

        addWorkers(scene, mats, [
            [3.55, 0, 3.65, Math.PI, 'panel'], [-11.6, 0, 5.6, -1.9, 'point'], [9.2, 0, 11.0, -Math.PI / 2, 'stand'],
            [2.6, 3.66, 9.9, Math.PI, 'panel'], [-2.7, -4.0, -2.9, Math.PI, 'panel']
        ], 'zrm_workers');

        return shell;
    }

    // ============================================================
    // PLTCM 建屋・共通設備
    // ============================================================
    function buildPltcmFacility(root, mats) {
        const L = Z.PLTCM_LAYOUT;
        const B = L.BUILDING;
        const E = L.ENCLOSURE;
        const F = L.STAND_X;
        const signs = buildSigns(mats);
        const shell = buildShell(root, mats, {
            xMin: B.xMin, xMax: B.xMax, zMin: B.zMin, zMax: B.zMax, eave: 12.4, ridgeY: 14.6, ridgeZ: 0.5,
            bay: 7, trussStart: -54, id: 'pltcm_building_shell', pits: Z.elecGroundHoles(L)
        });

        addPipeRack(root, mats, { x0: -31, x1: E.x0 - 1.5, y: 5.3, z: -12.6, skip: [[6.4, 11.0]], id: 'pltcm_pipe_rack' });

        // 消火・安全設備
        const fire = new THREE.Group();
        const cx = E.x1 + 2.6;
        const co2 = makeCo2Rack(mats, 12);
        co2.position.set(cx, 0, -8.6);
        fire.add(co2);
        const ry = E.top + 0.55;
        fire.add(Z.makePipeRun([[cx - 1.9, 1.9, -8.78], [cx - 1.9, ry, -8.78], [cx - 1.9, ry, -2.4], [F[0] - 0.6, ry, -2.4]], 0.05, mats.firePipe));
        F.forEach(function (x) { fire.add(Z.makeCylinderBetween([x, ry, -2.4], [x, E.top, -2.4], 0.03, mats.firePipe, 8)); });
        [-50, -24, 0, 24, 44, 75, 94].forEach(function (x, i) {
            const e = i % 2 ? makeHydrantBox(mats, signs.hydrant) : makeExtinguisher(mats, signs.fire);
            e.position.set(x, 0, B.zMax - 0.4);
            e.rotation.y = Math.PI;
            fire.add(e);
        });
        Z.finishDetail(root, fire, 'pltcm_fire_protection');

        const safe = new THREE.Group();
        addWalkway(safe, mats, B.xMin + 1, F[0] - 2.4, 11.4, 1.0);
        addWalkway(safe, mats, F[4] + 2.4, B.xMax - 1, 12.6, 1.0);
        // コイルカー走行域・出側コンベヤの安全柵
        const tz = L.TRENCH.z1 + 1.05;
        [[(L.TRENCH.x0 + L.TRENCH.x1) / 2, tz, L.TRENCH.x1 - L.TRENCH.x0], [L.EXIT_STATIONS[2] + 0.6, L.EXIT_WB_Z - 1.95, 5.4]].forEach(function (f) {
            const fence = makeFence(f[2], mats);
            fence.position.set(f[0], 0, f[1]);
            safe.add(fence);
            safe.add(Z.makeBox(1.1, 0.4, 0.02, signs.pinch, f[0], 1.16, f[1] + 0.05));
        });
        [[-20, 0], [24, 1], [80, 0]].forEach(function (p) {
            safe.add(Z.makeBox(4.6, 1.2, 0.05, p[1] ? signs.safety : signs.crane, p[0], 8.4, 13.9));
        });
        [2.70, -2.70].forEach(function (z) { safe.add(Z.makeBox(1.5, 0.75, 0.03, signs.acid, L.TANK_X[1], 2.7, z)); });
        // 非常用シャワー・洗眼器（酸取扱い区域）
        [1.2, L.RINSE_X + 1.6].forEach(function (x) {
            const z = 3.4;
            safe.add(Z.makePost(0.03, 2.3, mats.waterPipe, x, 1.15, z, 12));
            safe.add(Z.makeCylinderBetween([x, 2.28, z], [x + 0.5, 2.28, z], 0.026, mats.waterPipe, 10));
            safe.add(Z.makePost(0.13, 0.06, mats.safetyYellow, x + 0.5, 2.22, z, 18));
            const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.safetyYellow);
            bowl.position.set(x + 0.16, 1.08, z);
            safe.add(bowl);
        });
        Z.finishDetail(root, safe, 'pltcm_safety_facilities');

        // 2F酸洗デッキへの階段・はしご（デッキ操作側の側面に取り付く）
        const acc = new THREE.Group();
        const steps = 19;
        const sz = 3.20;
        const dy = 3.85;
        for (let i = 1; i <= steps; i++) acc.add(Z.makeBox(0.28, 0.04, 0.90, mats.galvSteel, -9.0 + (i - 0.5) * 0.25, dy / steps * i, sz));
        [sz - 0.48, sz + 0.48].forEach(function (z) {
            acc.add(Z.makeCylinderBetween([-9.2, 0.05, z], [-4.25, dy, z], 0.07, mats.safetyYellow, 10), Z.makeHandrail([-9.0, 0.20, z], [-4.3, dy, z], 0.95, mats.safetyYellow));
        });
        acc.add(Z.makeBox(1.1, 0.07, 1.10, mats.galvSteel, -3.70, dy - 0.02, sz - 0.02), Z.makeHandrail([-4.25, dy, sz + 0.5], [-3.15, dy, sz + 0.5], 1.0, mats.safetyYellow), Z.makeHandrail([-3.15, dy, sz + 0.5], [-3.15, dy, sz - 0.45], 1.0, mats.safetyYellow));
        [[-3.25, sz + 0.44], [-4.15, sz + 0.44]].forEach(function (p) { acc.add(Z.makeBox(0.12, dy - 0.06, 0.12, mats.structureSteel, p[0], (dy - 0.06) / 2, p[1])); });
        [[6.85 + L.PROCESS_SHIFT, -2.2], [18.55 + L.PROCESS_SHIFT, -1.9]].forEach(function (p) {
            const l = Z.makeLadder(dy, mats.safetyYellow, true);
            l.rotation.y = -Math.PI / 2;
            l.position.set(p[0], 0, p[1]);
            acc.add(l);
        });
        Z.finishDetail(root, acc, 'pltcm_access_stairs');

        addWorkers(root, mats, [
            [L.WELDER_X + 1.55, 0, 2.75, Math.PI, 'panel'], [-50.6, 0, 8.0, -2.6, 'point'], [2.0, dy + 0.01, 2.25, Math.PI, 'panel'],
            [L.TCM_CX + 2.42, 0, 8.05, Math.PI, 'panel'], [L.INSPECTION_TABLE_X, 0.20, L.INSPECTION_Z + 1.22, Math.PI, 'point'], [22.0, 0, 11.4, Math.PI / 2, 'stand'],
            [75.2, -4.12, 6.2, Math.PI, 'panel']
        ], 'pltcm_workers');

        const yard = [];
        [-4.5, -7.2, -9.9].forEach(function (z, k) {
            for (let i = 0; i < 4 - (k > 1 ? 1 : 0); i++) yard.push([L.CARRIER_IN_X - 0.6 + i * 2.1, z, [0.84, 0.84, 0.80, 0.84][(i + k) % 4], 1.24]);
        });
        [-4.6, -7.3].forEach(function (z, k) { for (let i = 0; i < 4; i++) yard.push([88.6 + i * 2.1, z, [0.80, 0.78, 0.82, 0.70][(i + k) % 4], 1.22]); });
        addCoilYard(root, mats, yard, 'pltcm_coil_yard');

        // シャトル台車の出入口（のれん状シート）
        const gates = new THREE.Group();
        [[B.xMin, 1, L.ENTRY_WB_Z], [B.xMax, -1, L.EXIT_WB_Z]].forEach(function (d) {
            const x = d[0] + d[1] * 0.10;
            [-1.45, 1.45].forEach(function (z) { gates.add(Z.makeBox(0.18, 3.2, 0.18, mats.safetyYellow, x, 1.6, d[2] + z)); });
            gates.add(Z.makeBox(0.24, 0.26, 3.1, mats.safetyYellow, x, 3.28, d[2]));
            for (let i = 0; i < 9; i++) gates.add(Z.makeBox(0.012, 3.10, 0.33, mats.sheetCurtain, x + (i % 2 ? 0.03 : -0.01), 1.60, d[2] - 1.20 + i * 0.30));
        });
        Z.finishDetail(root, gates, 'pltcm_building_shell');
        gates.traverse(function (o) { if (o.isMesh) o.userData.noPick = true; });

        return shell;
    }

    /** 他ラインの建屋ビルダーから使う共通部品 */
    global.ZRM.facilityKit = Object.freeze({
        coilUpperTier: upperTier, addBoundCoil: addBoundCoil, buildShell: buildShell, createSteelFrame: createSteelFrame, makeApron: makeApron, markBackground: markBackground, addPipeRack: addPipeRack, addWorkers: addWorkers, makeWorker: makeWorker, addCoilYard: addCoilYard,
        addWalkway: addWalkway, makeFence: makeFence, makeCo2Rack: makeCo2Rack, makeHydrantBox: makeHydrantBox, makeExtinguisher: makeExtinguisher, buildSigns: buildSigns
    });
    global.ZRM.buildZrmFacility = buildZrmFacility;
    global.ZRM.buildPltcmFacility = buildPltcmFacility;
})(window);
