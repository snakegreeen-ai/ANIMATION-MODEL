/**
 * V6 コイル搬送機械キット
 * ・コイルカー（ピット走行・溶接台枠・多段ガイドポスト＋中央油圧シリンダー・Vサドル）
 * ・走行ピット（レール・ケーブルチェーン・開口縁）／コイルスキッド（計量器付き）
 * ・ウォーキングビームコンベヤ／横行トランスファーカー
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const SADDLE_ANGLE = 20 * Math.PI / 180;       // Vサドルの傾斜
    const COS_S = Math.cos(SADDLE_ANGLE);
    const TAN_S = Math.tan(SADDLE_ANGLE);
    const SADDLE_HALF = 0.36;                      // サドル半幅（固定スキッドの間を通る寸法）
    const SKID_ANGLE = 32 * Math.PI / 180;         // 固定スキッドの接触角

    /** コイル中心高さcy・半径rを支えるVサドルの谷の高さ */
    function saddleApexFor(cy, r) { return cy - r / COS_S; }

    /** ウレタン張りVサドル（谷が y=0、X幅±SADDLE_HALF、長さlen） */
    function addVSaddle(g, mats, len, zc, depth) {
        const h = depth || 0.16;
        const top = SADDLE_HALF * TAN_S;
        [-1, 1].forEach(function (s) {
            g.add(Z.makePlate([[0, -h], [s * SADDLE_HALF, -h], [s * SADDLE_HALF, top - 0.032], [0, -0.032]], len, mats.frameBlue, 0, 0, zc));
            const pad = Z.makeBox(SADDLE_HALF / COS_S - 0.02, 0.030, len - 0.03, mats.urethane || mats.rubberBelt, s * SADDLE_HALF * 0.5, SADDLE_HALF * 0.5 * TAN_S - 0.016, zc);
            pad.rotation.z = s * SADDLE_ANGLE;
            g.add(pad);
        });
    }

    /**
     * コイルカー。原点は走行中心(X)・床面(Y=0)。車体はピット内、サドルが床上へ昇降する。
     * opts: { pit, saddleLen, reach(最大昇降時のサドル谷高さ), top(細いコイルを受ける時の上限。省略時は reach) }
     */
    function createCoilCar(mats, opts) {
        const o = opts || {};
        const pit = o.pit || 1.65;
        const reach = o.reach || 0.7;
        const root = new THREE.Group();
        const body = new THREE.Group();
        const yr = -pit + 0.16;       // レール頂面
        const wr = 0.165;
        const gx = 0.62;

        // 車輪・車輪箱・台枠（左右主桁＋端梁＋中央箱）
        [-0.70, 0.70].forEach(function (z) {
            [-gx, gx].forEach(function (x) {
                Z.addRailWheel(body, mats, x, yr + wr, z, wr);
                body.add(Z.makePlate([[-0.17, 0], [0.17, 0], [0.12, 0.26], [-0.12, 0.26]], 0.05, mats.safetyYellow, 0, 0, 0));
                const p = body.children[body.children.length - 1];
                p.rotation.y = Math.PI / 2;
                p.position.set(x + (x < 0 ? -0.075 : 0.075), yr + wr - 0.05, z);
            });
            body.add(Z.makeXRoll(0.045, gx * 2, mats.galvSteel, 0, yr + wr, z, 16));
        });
        const fy = yr + wr * 2 + 0.10;
        [-0.60, 0.60].forEach(function (x) { body.add(Z.makeBox(0.18, 0.26, 1.72, mats.safetyYellow, x, fy, 0)); });
        [-0.80, 0.80].forEach(function (z) { body.add(Z.makeBox(1.38, 0.22, 0.12, mats.safetyYellow, 0, fy, z)); });
        body.add(Z.makeBox(1.04, 0.10, 1.46, mats.safetyYellow, 0, fy - 0.06, 0));
        [-0.60, 0.60].forEach(function (x) {
            [-0.45, 0, 0.45].forEach(function (z) { body.add(Z.makeBox(0.21, 0.20, 0.025, mats.safetyYellow, x, fy, z)); });
        });
        // ガイドスリーブ（4本）と昇降シリンダー外筒
        const LOW = isFinite(o.low) ? o.low : -0.46;   // サドル谷の最下降高さ
        const sleeveTop = LOW - 0.28;
        const sleeveH = sleeveTop - (yr + 0.10);
        const posts = [[-0.25, -0.40], [0.25, -0.40], [-0.25, 0.40], [0.25, 0.40]];
        posts.forEach(function (p) {
            body.add(Z.makePost(0.122, sleeveH, mats.frameBlue, p[0], sleeveTop - sleeveH / 2, p[1], 24));
            body.add(Z.makePost(0.142, 0.05, mats.galvSteel, p[0], sleeveTop - 0.02, p[1], 24));
        });
        body.add(Z.makePost(0.168, sleeveH + 0.04, mats.safetyOrange, 0, sleeveTop - sleeveH / 2 - 0.04, 0, 28));
        body.add(Z.makePost(0.196, 0.07, mats.darkSteel, 0, sleeveTop - 0.07, 0, 28));
        [-0.40, 0.40].forEach(function (z) { body.add(Z.makeBox(0.66, 0.08, 0.05, mats.frameBlue, 0, sleeveTop - 0.12, z)); });
        // 走行駆動（ギヤードモーター・チェーンケース）と油圧ホース口・緩衝器・衝突防止センサー
        const m = Z.makeCoolingMotor(0.115, 0.30, mats.motorBody, mats.darkSteel);
        m.rotation.y = Math.PI / 2;
        m.position.set(-0.20, fy + 0.02, 1.00);
        body.add(m, Z.makeBox(0.20, 0.28, 0.24, mats.frameBlue, 0.10, fy - 0.02, 0.99), Z.makeXRoll(0.032, 0.42, mats.galvSteel, 0.36, fy - 0.10, 0.99, 14));
        body.add(Z.makeBox(0.09, 0.30, 0.30, mats.hazardStripe, 0.56, fy - 0.10, 0.90));
        [-1, 1].forEach(function (sz) {
            [-0.44, 0.44].forEach(function (x) {
                body.add(Z.makeZRoll(0.05, 0.10, mats.galvSteel, x, fy, sz * 0.90, 16), Z.makeZRoll(0.066, 0.05, mats.hoseRubber, x, fy, sz * 0.965, 18));
            });
        });
        body.add(Z.makeBox(0.16, 0.12, 0.34, mats.galvSteel, -0.76, fy + 0.02, 0.30));
        for (let i = 0; i < 3; i++) {
            body.add(Z.makeHose([[-0.74, fy + 0.10, 0.20 + i * 0.09], [-0.56, fy + 0.26, 0.16 + i * 0.05], [-0.18, sleeveTop - 0.20, 0.10 + i * 0.02]], 0.017, mats.hoseRubber, 14));
        }
        Z.compactGroup(body);
        root.add(body);

        // 多段ガイドポスト（伸長量を段数で等分）
        const stageL = 0.72;
        const stages = Math.max(2, Math.ceil((reach - sleeveTop) / (stageL - 0.12)));
        const mast = [];
        for (let k = 0; k < stages; k++) {
            const s = new THREE.Group();
            const r = Math.max(0.062, 0.104 - k * (0.040 / stages));
            posts.forEach(function (p) {
                s.add(Z.makePost(r, stageL, mats.workRoll, p[0], -stageL / 2, p[1], 22));
                if (k < stages - 1) s.add(Z.makePost(r + 0.014, 0.05, mats.galvSteel, p[0], -0.026, p[1], 22));
            });
            const cr = Math.max(0.075, 0.142 - k * (0.062 / stages));
            s.add(Z.makePost(cr, stageL, mats.workRoll, 0, -stageL / 2, 0, 26));
            if (k < stages - 1) s.add(Z.makePost(cr + 0.016, 0.05, mats.darkSteel, 0, -0.026, 0, 26));
            Z.compactGroup(s);
            root.add(s);
            mast.push(s);
        }
        // 昇降テーブル＋Vサドル
        const table = new THREE.Group();
        const L = o.saddleLen || 1.0;
        addVSaddle(table, mats, L, 0, 0.15);
        table.add(Z.makeBox(0.76, 0.07, L * 1.02, mats.safetyYellow, 0, -0.185, 0));
        [-0.40, 0.40].forEach(function (z) { table.add(Z.makeBox(0.70, 0.06, 0.18, mats.safetyYellow, 0, -0.235, z)); });
        table.add(Z.makePost(0.15, 0.06, mats.galvSteel, 0, -0.235, 0, 24));
        [-1, 1].forEach(function (s) {
            table.add(Z.makeBox(0.06, 0.07, 0.08, mats.hoseRubber, s * 0.335, 0.02, L / 2 + 0.05), Z.makeZRoll(0.016, 0.03, mats.ledGreen, s * 0.335, 0.02, L / 2 + 0.10, 10));
        });
        Z.compactGroup(table);
        root.add(table);

        const api = {
            group: root,
            low: LOW,
            table: table,
            /** サドル谷の高さを直接指定 */
            setTable: function (y) {
                const v = Math.max(LOW, Math.min(o.top > reach ? o.top : reach, isFinite(y) ? y : LOW));
                table.position.y = v;
                const under = v - 0.26;
                for (let k = 0; k < stages; k++) {
                    mast[k].position.y = sleeveTop + 0.03 + (under - sleeveTop - 0.03) * ((k + 1) / stages);
                }
                return v;
            },
            /** 中心高さcy・半径rのコイルをちょうど支える高さへ */
            setForCoil: function (cy, r) { return api.setTable(saddleApexFor(cy, r)); },
            setZ: function (z) { if (isFinite(z)) root.position.z = z; }
        };
        api.setTable(LOW);
        return api;
    }

    /**
     * コイルカー走行ピット（側壁・床・レール・ケーブルチェーン・開口縁・端部ストッパー）。
     * notch {z0,z1,y}: 横行台車やビームが横切る区間の側壁上端を高さyまで下げる
     * cut {side,z1,y}: 旋回ピットにつながる場合。side側の側壁(z1まで)と奥の端壁を高さyまで下げる
     */
    function addCarPit(g, mats, x, z0, z1, pit, half, notch, cut) {
        const len = z1 - z0;
        const cz = (z0 + z1) / 2;
        const spans = notch ? [[z0 - 0.18, notch.z0], [notch.z1, z1 + 0.18]].filter(function (s) { return s[1] - s[0] > 0.05; }) : [[z0 - 0.18, z1 + 0.18]];
        g.add(Z.makeBox(half * 2 + 0.36, 0.18, len + 0.36, mats.concreteMat, x, -pit - 0.09, cz));
        [-1, 1].forEach(function (s) {
            if (notch) {
                const h = pit + notch.y;
                g.add(Z.makeBox(0.18, h, notch.z1 - notch.z0, mats.concreteMat, x + s * (half + 0.09), -pit + h / 2, (notch.z0 + notch.z1) / 2));
            }
            const low = cut && cut.side === s;
            if (low) {
                const h = pit + cut.y;
                g.add(Z.makeBox(0.18, h, cut.z1 - z0 + 0.18, mats.concreteMat, x + s * (half + 0.09), -pit + h / 2, (cut.z1 + z0 - 0.18) / 2));
            }
            spans.forEach(function (sq) {
                const sp = low ? [Math.max(sq[0], cut.z1), sq[1]] : sq;
                const l = sp[1] - sp[0];
                if (l < 0.02) return;
                const c = (sp[0] + sp[1]) / 2;
                g.add(Z.makeBox(0.18, pit - 0.02, l, mats.concreteMat, x + s * (half + 0.09), -pit / 2 - 0.01, c));
                g.add(Z.makeBox(0.09, 0.02, l, mats.hazardStripe, x + s * (half + 0.045), 0.006, c));
                g.add(Z.makeBox(0.025, 0.12, l, mats.galvSteel, x + s * (half - 0.005), -0.06, c));
            });
            // レール（頭部・ウェブ・底）と締結金具
            const rx = x + s * 0.62;
            g.add(Z.makeBox(0.066, 0.045, len - 0.1, mats.galvSteel, rx, -pit + 0.138, cz), Z.makeBox(0.024, 0.08, len - 0.1, mats.darkSteel, rx, -pit + 0.08, cz));
            g.add(Z.makeBox(0.15, 0.03, len - 0.1, mats.darkSteel, rx, -pit + 0.02, cz));
            for (let z = z0 + 0.4; z < z1; z += 0.8) g.add(Z.makeBox(0.24, 0.035, 0.09, mats.galvSteel, rx, -pit + 0.03, z));
            [z0 + 0.02, z1 - 0.02].forEach(function (z) { g.add(Z.makeBox(0.12, 0.30, 0.05, mats.safetyYellow, x + s * 0.44, -pit + 0.30, z)); });
        });
        [z0 - 0.09, z1 + 0.09].forEach(function (z, i) {
            const h = cut && i === 0 ? pit + cut.y : pit - 0.02;
            g.add(Z.makeBox(half * 2 + 0.36, h, 0.18, mats.concreteMat, x, -pit + h / 2, z));
            if (!(cut && i === 0)) g.add(Z.makeBox(half * 2, 0.02, 0.09, mats.hazardStripe, x, 0.006, z));
        });
        // 可動ケーブルチェーン
        for (let z = z0 + 0.3; z < z1 - 0.3; z += 0.075) g.add(Z.makeBox(0.10, 0.055, 0.062, mats.hoseRubber, x - half + 0.09, -pit + 0.05, z));
        g.add(Z.makeBox(0.015, 0.10, len - 0.4, mats.galvSteel, x - half + 0.025, -pit + 0.06, cz), Z.makeBox(0.015, 0.10, len - 0.4, mats.galvSteel, x - half + 0.155, -pit + 0.06, cz));
        // ピット内はしご
        const top = notch && notch.z1 > z1 - 0.8 ? notch.y - 0.05 : -0.05;
        for (let y = -pit + 0.25; y < top; y += 0.28) g.add(Z.makeBox(0.02, 0.025, 0.34, mats.safetyYellow, x + half - 0.05, y, z1 - 0.45));
        return { x0: x - half, x1: x + half, z0: z0, z1: z1 };
    }

    /** 接触角φの受け面を持つ支持ブロック（コイルカーのサドルが中央を通れる） */
    function addSkidBlocks(g, mats, x, z, zLen, cy, r, baseY) {
        const px = r * Math.sin(SKID_ANGLE);
        const py = cy - r * Math.cos(SKID_ANGLE);
        const t = Math.tan(SKID_ANGLE);
        const x0 = 0.385;
        const x1 = 0.535;
        [-1, 1].forEach(function (s) {
            g.add(Z.makePlate([[s * x0, baseY], [s * (x1 + 0.09), baseY], [s * x1, py + (x1 - px) * t - 0.026], [s * x0, py + (x0 - px) * t - 0.026]], zLen, mats.frameTeal, x, 0, z));
            const pad = Z.makeBox((x1 - x0) / Math.cos(SKID_ANGLE), 0.026, zLen - 0.02, mats.urethane || mats.rubberBelt,
                x + s * (x0 + x1) / 2, py + ((x0 + x1) / 2 - px) * t - 0.014, z);
            pad.rotation.z = s * SKID_ANGLE;
            g.add(pad);
        });
    }

    /** 計量器付きコイルスキッド（ピット両脇の基礎に載る左右2本の鞍受け） */
    function buildScaleSkid(mats, x, z, cy, r, withScale) {
        const g = new THREE.Group();
        addSkidBlocks(g, mats, x, z, 1.30, cy, r, 0.09);
        [-1, 1].forEach(function (s) {
            // ピット縁をまたぐ片持ち梁（コイル下は薄く、外側で立ち上がる溶接構造）と基礎架台
            const beam = [[0.385, 0.03], [0.385, 0.13], [0.62, 0.16], [0.82, 0.32], [1.32, 0.32], [1.32, 0.19], [0.90, 0.19], [0.84, 0.03]];
            [-0.60, -0.20, 0.20, 0.60].forEach(function (dz) {
                g.add(Z.makePlate(beam.map(function (p) { return [s * p[0], p[1]]; }), 0.10, mats.frameTeal, x, 0, z + dz));
            });
            g.add(Z.makeBox(0.44, 0.10, 1.32, mats.frameTeal, x + s * 1.08, 0.255, z), Z.makeBox(0.24, 0.07, 1.30, mats.frameTeal, x + s * 0.50, 0.065, z));
            g.add(Z.makeBox(0.42, 0.05, 1.50, mats.darkSteel, x + s * 1.10, 0.025, z));
            [-0.52, 0.52].forEach(function (dz) {
                g.add(Z.makePost(0.062, 0.14, withScale ? mats.brass : mats.darkSteel, x + s * 1.08, 0.12, z + dz, 18));
                g.add(Z.makePost(0.020, 0.06, mats.galvSteel, x + s * 1.24, 0.07, z + dz + 0.14, 8));
            });
        });
        if (withScale) {
            g.add(Z.makeBox(0.08, 1.25, 0.08, mats.galvSteel, x + 1.55, 0.625, z + 0.55), Z.makeBox(0.22, 0.02, 0.22, mats.darkSteel, x + 1.55, 0.01, z + 0.55));
            g.add(Z.makeBox(0.46, 0.30, 0.13, mats.panelPaint, x + 1.55, 1.36, z + 0.55), Z.makeBox(0.38, 0.20, 0.012, mats.scaleReadoutMat, x + 1.55, 1.36, z + 0.622));
            g.add(Z.makeHose([[x + 1.55, 0.2, z + 0.50], [x + 1.40, 0.05, z + 0.2], [x + 1.12, 0.08, z - 0.4]], 0.012, mats.cableJacket, 12));
        }
        return g;
    }

    /**
     * ウォーキングビームコンベヤ（X方向搬送）。
     * stations: コイル停止位置のX、parkAdvanced: 待機時にビームを前進側へ逃がす（上流端をコイルカーが横切る場合）
     */
    function createWalkingBeam(mats, o) {
        const st = o.stations;
        const pitch = st[1] - st[0];
        const z = o.z;
        const cy = o.cy;
        const r = o.r;
        const root = new THREE.Group();
        const fixed = new THREE.Group();
        const xa = o.pitX0;
        const xb = o.pitX1;
        const depth = 1.05;
        const LIFT = 0.36;
        const CONTACT = 0.10;                   // この高さまで上昇するとコイルに接触
        const cx = (xa + xb) / 2;
        // 機械ピット
        fixed.add(Z.makeBox(xb - xa, 0.14, 1.30, mats.concreteMat, cx, -depth - 0.07, z));
        [-1, 1].forEach(function (s) {
            fixed.add(Z.makeBox(xb - xa, depth, 0.14, mats.concreteMat, cx, -depth / 2 - 0.02, z + s * 0.72));
            fixed.add(Z.makeBox(xb - xa, 0.02, 0.08, mats.hazardStripe, cx, 0.006, z + s * 0.69));
            fixed.add(Z.makeBox(xb - xa, 0.20, 0.16, mats.structureSteel, cx, -0.02, z + s * 0.50));
        });
        st.forEach(function (sx, i) {
            if ((o.openStations || []).indexOf(i) >= 0) return;
            [-0.50, 0.50].forEach(function (dz) { addSkidBlocks(fixed, mats, sx, z + dz, 0.18, cy, r, 0.06); });
            [-0.50, 0.50].forEach(function (dz) { fixed.add(Z.makeBox(1.30, 0.08, 0.20, mats.frameTeal, sx, 0.08, z + dz)); });
            fixed.add(Z.makeBox(0.10, 0.24, 0.10, mats.hoseRubber, sx + 0.75, 0.24, z + 0.82), Z.makeZRoll(0.022, 0.04, mats.ledGreen, sx + 0.75, 0.29, z + 0.76, 10));
        });
        // 昇降ベルクランク台座（固定側）
        const beamX0 = st[0];
        const beamX1 = st[st.length - 2];
        const crankX = [beamX0 + 0.9, beamX1 + (isFinite(o.crankEnd) ? o.crankEnd : 0.5)];
        crankX.forEach(function (px) {
            [-0.40, 0.40].forEach(function (dz) {
                fixed.add(Z.makePlate([[-0.24, 0], [0.24, 0], [0.09, 0.42], [-0.09, 0.42]], 0.05, mats.frameBlue, px + pitch / 2, -depth, z + dz));
            });
            fixed.add(Z.makeZRoll(0.05, 0.96, mats.galvSteel, px + pitch / 2, -depth + 0.34, z, 18));
        });
        const hpu = Z.makeControlBox(0.55, 1.15, 0.36, mats, mats.ledGreen);
        hpu.position.set(xa + 0.8, 0, z + 1.55);
        fixed.add(hpu);
        Z.compactGroup(fixed);
        root.add(fixed);

        // 移動ビーム（2本主桁＋横桁＋V受け）。advを0基準で構築
        const beam = new THREE.Group();
        const topY = cy - r / COS_S - CONTACT;
        [-0.24, 0.24].forEach(function (dz) {
            beam.add(Z.makeBox(beamX1 - beamX0 + 0.50, 0.12, 0.15, mats.safetyOrange, (beamX0 + beamX1) / 2, topY - 0.17, z + dz));
            beam.add(Z.makeBox(beamX1 - beamX0 - 0.7, 0.26, 0.11, mats.safetyOrange, (beamX0 + beamX1) / 2, topY - 0.34, z + dz));
        });
        for (let k = 0; k < st.length - 1; k++) {
            [-0.24, 0.24].forEach(function (dz) {
                [-1, 1].forEach(function (s) {
                    beam.add(Z.makePlate([[0, -0.13], [s * 0.30, -0.13], [s * 0.30, 0.30 * TAN_S - 0.026], [0, -0.026]], 0.15, mats.safetyOrange, st[k], topY, z + dz));
                    const pad = Z.makeBox(0.30 / COS_S - 0.01, 0.024, 0.14, mats.urethane || mats.rubberBelt, st[k] + s * 0.15, topY + 0.15 * TAN_S - 0.013, z + dz);
                    pad.rotation.z = s * SADDLE_ANGLE;
                    beam.add(pad);
                });
            });
        }
        for (let x = beamX0 + 1.15; x < beamX1 - 0.3; x += 1.1) beam.add(Z.makeBox(0.10, 0.16, 0.42, mats.safetyOrange, x, topY - 0.32, z));
        Z.compactGroup(beam);
        root.add(beam);
        // 昇降クランク（ローラー付きアーム）と前後進シリンダー
        const cranks = crankX.map(function (px) {
            const c = new THREE.Group();
            c.position.set(px + pitch / 2, -depth + 0.34, z);
            [-0.24, 0.24].forEach(function (dz) {
                c.add(Z.makeArmPlate([[0, 0], [0.20, 0.10], [0.38, 0]], 0.16, 0.12, 0.06, mats.frameBlue, dz));
                c.add(Z.makeZRoll(0.085, 0.09, mats.galvSteel, 0.38, 0, dz, 22));
            });
            Z.compactGroup(c);
            root.add(c);
            return c;
        });
        const adv = Z.createActuator(mats, 0.075, 2.6, mats.safetyOrange);
        root.add(adv.group);
        const baseBeamY = topY - 0.47;
        function set(liftNorm, advNorm) {
            const l = Z.clamp01(liftNorm) * LIFT;
            const a = Z.clamp01(advNorm) * pitch;
            beam.position.set(a, l, 0);
            const need = baseBeamY + l - 0.085 - (-depth + 0.34);
            const ang = Math.asin(Math.max(-0.95, Math.min(0.95, need / 0.38)));
            cranks.forEach(function (c) { c.rotation.z = ang; });
            const mid = isFinite(o.advPin) ? o.advPin : (beamX0 + beamX1) / 2 + 0.35;
            adv.set([mid - 2.7, -depth + 0.62, z], [mid + a, topY - 0.36 + l, z]);
            return { lift: Math.max(0, l - CONTACT), adv: a };
        }
        set(0, o.parkAdvanced ? 1 : 0);
        return { root: root, beam: beam, set: set, pitch: pitch, pit: { x0: xa, x1: xb, z0: z - 0.65, z1: z + 0.65 } };
    }

    /**
     * 横行トランスファーカー（X方向走行・浅いピット内のコの字台車）。
     * 台枠をWBビームより低く通し、リール側(-Z)を開放してコイルカーのマストを通過させる。
     */
    function createTransferCar(mats, z, cy, r, railTop) {
        const g = new THREE.Group();
        const y0 = railTop;
        [-0.50, 0.50].forEach(function (dz) { addSkidBlocks(g, mats, 0, z + dz, 0.18, cy, r, y0 + 0.10); });
        [-1, 1].forEach(function (s) {
            g.add(Z.makeBox(0.20, 0.13, 1.90, mats.safetyYellow, s * 0.66, y0 + 0.095, z + 0.05));
            [-0.50, 0.50].forEach(function (dz) {
                g.add(Z.makeBox(0.30, 0.11, 0.18, mats.frameTeal, s * 0.53, y0 + 0.11, z + dz));
                g.add(Z.makePlate([[s * 0.56, y0 + 0.16], [s * 0.76, y0 + 0.16], [s * 0.56, y0 + 0.60]], 0.03, mats.frameTeal, 0, 0, z + dz));
            });
            [-0.80, 0.80].forEach(function (dz) {
                g.add(Z.makeZRoll(0.085, 0.07, mats.galvSteel, s * 0.92, y0 + 0.085, z + dz, 22), Z.makeZRoll(0.10, 0.018, mats.galvSteel, s * 0.92, y0 + 0.085, z + dz - Math.sign(dz) * 0.050, 22));
                g.add(Z.makeBox(0.42, 0.13, 0.05, mats.safetyYellow, s * 0.82, y0 + 0.10, z + dz + Math.sign(dz) * 0.065));
            });
            g.add(Z.makeXRoll(0.05, 0.08, mats.hoseRubber, s * 1.07, y0 + 0.13, z + 0.86, 18));
        });
        // 操作側端梁＋走行駆動＋制御箱（リール側は開放）
        g.add(Z.makeBox(1.50, 0.16, 0.16, mats.safetyYellow, 0, y0 + 0.13, z + 1.00));
        const m = Z.makeCoolingMotor(0.10, 0.26, mats.motorBody, mats.darkSteel);
        m.rotation.y = Math.PI / 2;
        m.position.set(0.18, y0 + 0.31, z + 1.02);
        g.add(m, Z.makeBox(0.18, 0.24, 0.16, mats.frameBlue, -0.10, y0 + 0.29, z + 1.02), Z.makeBox(0.24, 0.40, 0.14, mats.panelPaint, -0.50, y0 + 0.41, z + 1.02));
        g.add(Z.makePost(0.012, 0.22, mats.galvSteel, -0.62, y0 + 0.70, z + 1.02, 8), Z.makePost(0.035, 0.07, mats.ledAmber, -0.62, y0 + 0.84, z + 1.02, 16));
        return Z.compactGroup(g);
    }

    /**
     * コイル搬送天井クレーン（ダブルガーダー＋横行トロリー＋Cフック）。
     * o: { x, z, yLow, yHigh, railY, z0, z1 }  yLow/yHigh はコイル芯の高さ
     */
    function createCoilCrane(mats, o) {
        const root = new THREE.Group();
        const bridge = new THREE.Group();
        const cz = (o.z0 + o.z1) / 2;
        const span = o.z1 - o.z0;
        const gy = o.railY + 0.72;
        const br = new THREE.Group();
        [-0.85, 0.85].forEach(function (x) {
            br.add(Z.makeBox(0.42, 0.86, span - 0.7, mats.safetyOrange, x, gy, cz));
            br.add(Z.makeBox(0.56, 0.04, span - 0.7, mats.safetyOrange, x, gy + 0.44, cz), Z.makeBox(0.56, 0.04, span - 0.7, mats.safetyOrange, x, gy - 0.44, cz));
            br.add(Z.makeBox(0.06, 0.05, span - 1.0, mats.galvSteel, x, gy + 0.485, cz));
        });
        [o.z0, o.z1].forEach(function (z) {
            br.add(Z.makeBox(3.3, 0.46, 0.40, mats.safetyOrange, 0, o.railY + 0.40, z));
            [-1.25, 1.25].forEach(function (x) {
                br.add(Z.makeZRoll(0.22, 0.12, mats.galvSteel, x, o.railY + 0.22, z, 26));
                br.add(Z.makeBox(0.10, 0.18, 0.14, mats.hoseRubber, x + Math.sign(x) * 0.46, o.railY + 0.40, z));
            });
        });
        br.add(Z.makeBox(0.75, 0.05, span - 1.6, mats.galvSteel, 1.45, gy + 0.34, cz));
        br.add(Z.makeHandrail([1.80, gy + 0.36, o.z0 + 0.9], [1.80, gy + 0.36, o.z1 - 0.9], 1.0, mats.safetyYellow));
        Z.compactGroup(br);
        bridge.add(br);

        const trolley = new THREE.Group();
        const ty = gy + 0.50;
        const tr = new THREE.Group();
        tr.add(Z.makeBox(2.15, 0.16, 1.70, mats.darkSteel, 0, ty + 0.30, 0));
        [-0.85, 0.85].forEach(function (x) { [-0.62, 0.62].forEach(function (z) { tr.add(Z.makeXRoll(0.14, 0.09, mats.galvSteel, x, ty + 0.14, z, 22)); }); });
        tr.add(Z.makeXRoll(0.26, 1.15, mats.galvSteel, -0.05, ty + 0.66, 0.30, 30));
        for (let i = 0; i < 12; i++) tr.add(Z.makeXRoll(0.272, 0.014, mats.darkSteel, -0.52 + i * 0.085, ty + 0.66, 0.30, 26));
        const hm = Z.makeCoolingMotor(0.20, 0.50, mats.motorBody, mats.darkSteel);
        hm.rotation.y = Math.PI / 2;
        hm.position.set(0.30, ty + 0.60, -0.42);
        tr.add(hm, Z.makeBox(0.34, 0.60, 1.05, mats.frameBlue, 0.78, ty + 0.68, -0.05), Z.makeBox(0.55, 0.70, 0.42, mats.panelPaint, -0.72, ty + 0.73, -0.55));
        Z.compactGroup(tr);
        trolley.add(tr);
        bridge.add(trolley);

        // Cフック（コイル内径へ下腕を差し込む）。原点はコイル芯
        const hook = new THREE.Group();
        const hk = new THREE.Group();
        const c = Z.makePlate([[-0.62, -0.20], [0.82, -0.20], [0.98, -0.02], [0.98, 1.02], [0.80, 1.20], [-0.14, 1.20], [-0.14, 0.96], [0.62, 0.94], [0.72, 0.84], [0.72, 0.10], [0.64, 0.02], [-0.62, 0.02]], 0.20, mats.safetyYellow, 0, 0, 0);
        c.rotation.y = -Math.PI / 2;
        hk.add(c);
        hk.add(Z.makeBox(0.23, 0.02, 1.20, mats.urethane || mats.rubberBelt, 0, 0.028, 0));
        hk.add(Z.makeBox(0.42, 0.66, 0.24, mats.darkSteel, 0, 0.45, 1.00));
        hk.add(Z.makeBox(0.10, 0.36, 0.30, mats.darkSteel, 0, 1.28, 0), Z.makeXRoll(0.055, 0.34, mats.galvSteel, 0, 1.40, 0, 18));
        [-0.15, 0.15].forEach(function (x) { hk.add(Z.makeBox(0.05, 0.62, 0.20, mats.hazardStripe, x, 1.60, 0)); });
        hk.add(Z.makeXRoll(0.19, 0.20, mats.safetyYellow, 0, 1.86, 0, 26));
        Z.compactGroup(hk);
        hook.add(hk);
        const coil = createHollowCoilHolder(mats, 1.24, 0.254);
        coil.setRadius(0.84);
        coil.group.position.y = -0.185;  // コイル内面がフック腕の上面に載る
        hook.add(coil.group);
        trolley.add(hook);
        const ropes = [];
        [[-0.09, -0.16], [0.09, -0.16], [-0.09, 0.16], [0.09, 0.16]].forEach(function (p) {
            const rp = Z.makePost(0.014, 1, mats.darkSteel, p[0], 0, p[1], 8);
            trolley.add(rp);
            ropes.push(rp);
        });
        root.add(bridge);
        const api = {
            group: root,
            bridge: bridge,
            hook: hook,
            coil: coil,
            /** x: 橋形のX、lift: 0=受渡し高さ〜1=走行高さ、dz: Cフックの抜き差し量、down: 細いコイルを置く時に、さらに下げる量（m） */
            setPose: function (x, lift, hasCoil, dz, down) {
                if (isFinite(x)) bridge.position.x = x;
                const y = o.yLow + (o.yHigh - o.yLow) * Z.clamp01(lift) - (down > 0 ? Math.min(0.6, down) : 0);
                hook.position.y = y + 0.185;
                trolley.position.z = o.z + (isFinite(dz) ? dz : 0);
                const y0 = hook.position.y + 1.90;
                const y1 = ty + 0.50;
                ropes.forEach(function (rp) { rp.scale.y = Math.max(0.1, y1 - y0); rp.position.y = (y0 + y1) / 2; });
                coil.group.visible = Boolean(hasCoil);
                return y;
            }
        };
        api.setPose(o.x, 1, false, 0);
        return api;
    }

    /**
     * シャトル式コイル台車（床のレール上を往復する無人台車）。原点は床面・コイル直下。
     * setPose(x, コイル有無, 幅の倍率)
     * opts.small: 小径コイルも載せる台車（荷台の中央に低い車止めを付ける）
     */
    const SHUTTLE_GAUGE = 0.52;               // レール中心からの距離
    function createCoilCarrier(mats, cy, r, opts) {
        const g = new THREE.Group();
        const b = new THREE.Group();
        const len = 2.10;
        // 黄色い車体。側板の下から、レールに乗る鍔付き車輪が見える
        b.add(Z.makeBox(len, 0.09, 1.50, mats.safetyYellow, 0, 0.205, 0), Z.makeBox(len - 0.12, 0.02, 1.38, mats.darkSteel, 0, 0.26, 0), Z.makeBox(len - 0.5, 0.08, 0.50, mats.darkSteel, 0, 0.13, 0));
        [-1, 1].forEach(function (s) { b.add(Z.makeBox(len, 0.05, 0.05, mats.safetyYellow, 0, 0.275, s * 0.72), Z.makeBox(0.46, 0.012, 0.012, mats.darkSteel, 0, 0.215, s * 0.756)); });
        [-1, 1].forEach(function (s) {
            b.add(Z.makeBox(0.05, 0.13, 1.54, mats.hazardStripe, s * (len / 2 + 0.02), 0.17, 0));           // 接触検知バンパー
            b.add(Z.makeBox(0.34, 0.10, 0.20, mats.darkSteel, s * 0.38, 0.12, 0.36));
            [-SHUTTLE_GAUGE, SHUTTLE_GAUGE].forEach(function (z) { b.add(Z.makeZRoll(0.085, 0.10, mats.galvSteel, s * 0.80, 0.135, z, 20), Z.makeZRoll(0.105, 0.02, mats.galvSteel, s * 0.80, 0.135, z - Math.sign(z) * 0.06, 20)); });
            [-0.74, 0.74].forEach(function (z) { b.add(Z.makePost(0.045, 0.07, mats.darkSteel, s * (len / 2 - 0.10), 0.30, z, 16), Z.makePost(0.047, 0.018, mats.ledAmber, s * (len / 2 - 0.10), 0.30, z, 16)); });
            // V形受け台（コイル外周に接する傾斜パッド）
            const a = 0.62;
            const nx = Math.sin(a);
            const ny = Math.cos(a);
            const t = 0.07;
            const pad = Z.makeBox(0.34, t, 1.20, mats.urethane || mats.rubberBelt, s * nx * (r + t / 2), cy - ny * (r + t / 2), 0);
            pad.rotation.z = s * a;
            b.add(pad);
            const top = cy - ny * (r + t) - 0.10;
            b.add(Z.makeBox(0.26, Math.max(0.05, top - 0.26), 1.16, mats.safetyYellow, s * nx * (r + t), 0.26 + Math.max(0.05, top - 0.26) / 2, 0));
        });
        const DECK = 0.28;
        if (opts && opts.small) [-1, 1].forEach(function (s) { b.add(Z.makeBox(0.07, 0.045, 1.10, mats.urethane || mats.rubberBelt, s * 0.205, DECK + 0.0225, 0)); });
        Z.compactGroup(b);
        g.add(b);
        /** 半径rrのコイル芯の高さ。V形受け台に届かない小径コイルは、荷台の車止めの間に載る */
        const centerY = function (rr) { return Math.max(cy - (r - rr) / Math.cos(0.62), DECK + rr); };
        const coil = createHollowCoilHolder(mats, 1.24, 0.254);
        coil.group.position.y = cy;
        coil.setRadius(0);
        g.add(coil.group);
        return {
            group: g,
            coil: coil,
            centerY: centerY,
            setPose: function (x, hasCoil, w, coilR) {
                if (isFinite(x)) g.position.x = x;
                const rr = isFinite(coilR) && coilR > 0 ? Math.min(r, coilR) : r;
                coil.group.position.y = centerY(rr);
                coil.setRadius(hasCoil ? rr : 0);
                if (isFinite(w) && w > 0) coil.group.scale.z = w;
            }
        };
    }

    /** シャトル台車のレール。床に置く青い受け梁・レール・給電線の溝・終端の車止め。o: { x0, x1, z, stop:車止めを付ける端のx, id } */
    function addShuttleTrack(root, mats, o) {
        const g = new THREE.Group();
        const a = Math.min(o.x0, o.x1);
        const b = Math.max(o.x0, o.x1);
        const c = (a + b) / 2;
        const n = Math.max(1, Math.round((b - a) / 0.9));
        [-SHUTTLE_GAUGE, SHUTTLE_GAUGE].forEach(function (dz) {
            g.add(Z.makeBox(b - a, 0.024, 0.20, mats.frameBlue, c, 0.012, o.z + dz), Z.makeBox(b - a, 0.026, 0.055, mats.galvSteel, c, 0.037, o.z + dz));
            for (let i = 0; i <= n; i++) g.add(Z.makeBox(0.07, 0.022, 0.29, mats.darkSteel, a + 0.06 + (b - a - 0.12) * i / n, 0.013, o.z + dz));
        });
        g.add(Z.makeBox(b - a, 0.016, 0.10, mats.frameBlue, c, 0.008, o.z), Z.makeBox(b - a, 0.006, 0.05, mats.darkSteel, c, 0.018, o.z));
        if (typeof o.stop !== 'number' || !isFinite(o.stop)) { Z.finishDetail(root, g, o.id); return; }      // 隣の設備が近い側には車止めを置かない
        const s = o.stop > c ? 1 : -1;
        const sx = o.stop + s * 1.20;
        [-SHUTTLE_GAUGE, SHUTTLE_GAUGE].forEach(function (dz) { g.add(Z.makeBox(0.14, 0.26, 0.16, mats.frameBlue, sx, 0.13, o.z + dz), Z.makeXRoll(0.05, 0.06, mats.darkSteel, sx - s * 0.10, 0.19, o.z + dz, 16)); });
        Z.finishDetail(root, g, o.id);
    }

    /** 位置決め用グループ付きの中空コイル */
    function createHollowCoilHolder(mats, width, innerR) {
        const c = Z.createHollowCoil(mats, width, innerR);
        const g = new THREE.Group();
        g.add(c.mesh);
        return { group: g, mesh: c.mesh, setRadius: c.setRadius, getRadius: c.getRadius, rotate: function (a) { if (isFinite(a)) c.mesh.rotation.z += a; } };
    }

    /** コイルの内側に残るスリーブ（紙管・鋼製筒）。parentはコイル芯を原点とするグループ。戻り値で表示を切り替える */
    function attachSleeve(mats, parent, outerR) {
        const g = new THREE.Group();
        g.name = 'coil_sleeve';
        const len = 1.27;
        const bore = outerR - 0.018;            // コイル内面より内側にして、中をのぞいたときに見えるようにする
        const skin = mats.sleeveSkin || mats.lineWhite;
        const inner = mats.sleeveInner || mats.lineWhite;
        [[outerR, skin], [bore, inner]].forEach(function (c) {
            const m = new THREE.Mesh(new THREE.CylinderGeometry(c[0], c[0], len, 48, 1, true), c[1]);
            m.rotation.x = Math.PI / 2;
            g.add(m);
        });
        [-1, 1].forEach(function (s) {
            const m = new THREE.Mesh(new THREE.RingGeometry(bore, outerR, 48), inner);
            m.position.z = s * len / 2;
            if (s < 0) m.rotation.y = Math.PI;
            g.add(m);
        });
        Z.compactGroup(g);
        g.visible = false;
        parent.add(g);
        return function (on) { g.visible = Boolean(on); };
    }

    /** 固定スキッド（中心高さcy・半径rのコイル用）に、半径rrのコイルを載せたときの芯の高さ */
    function skidRestY(cy, r, rr) { return cy - (r - rr) / Math.cos(SKID_ANGLE); }

    Z.attachSleeve = attachSleeve;
    Z.skidRestY = skidRestY;
    Z.SADDLE_ANGLE = SADDLE_ANGLE;
    Z.saddleApexFor = saddleApexFor;
    Z.createCoilCar = createCoilCar;
    Z.addCarPit = addCarPit;
    Z.addSkidBlocks = addSkidBlocks;
    Z.buildScaleSkid = buildScaleSkid;
    Z.createWalkingBeam = createWalkingBeam;
    Z.createCoilCarrier = createCoilCarrier;
    Z.addShuttleTrack = addShuttleTrack;
    Z.createTransferCar = createTransferCar;
    Z.createCoilCrane = createCoilCrane;
    Z.createCoilHolder = createHollowCoilHolder;
})(window);
