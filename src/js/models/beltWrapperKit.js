/**
 * V6 ベルトラッパー（コイル先端巻付け装置）
 * 無端ベルトの経路を、ロール間の接線と巻付き円弧から毎回計算する。
 * ・走行台車／上下ラップアーム（油圧）／テンションロール（ベルト長を一定に保つ位置へ自動移動）
 * ・type 'over' : 帯鋼が反対側の上方から来て、上巻きにする配置
 *   type 'lower': 'over' を上下反転した配置。帯鋼が反対側からリールの下へ入り、下巻きにする（ZRMのLTR/RTR）
 *   type 'under': 帯鋼がラッパー側の上方から来る配置（CGLの固定リール。下アームが抱き込む）
 * PLTCMのカローゼルTRは、下から上がる beltWrapperLiftKit.js を使う
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const BELT_T = 0.018;
    const SAMPLES = 168;
    const RAD = Math.PI / 180;

    // マンドレル中心を原点とした寸法（m）。x はラッパー側が正
    // back: 下アームに付く戻りロール。戻り側のベルトを、マンドレルの外側へ回す
    const TYPES = {
        over: {
            pu: [0.95, 0.30], pl: [0.95, -0.55],
            u: [0.36, 108], l: [0.39, 205],
            armU: [[0.42, 0.47]], armL: [[0.35, -0.61], [-0.10, -0.52], [-0.40, -0.37]],
            back: [],
            openU: -40, openL: 30, travel: 1.62,
            r1: [1.28, 0.34], r2: [1.28, -0.62], ty: -0.14
        },
        under: {
            pu: [0.98, 0.02], pl: [0.62, -0.62],
            u: [0.37, 28], l: [0.39, 118],
            armU: [[0.62, 0.05]], armL: [[0.28, -0.64], [-0.14, -0.58], [-0.49, -0.30], [-0.52, 0.06], [-0.40, 0.29]],
            back: [[-0.50, 0.05], [-0.36, -0.45], [0.34, -0.66]],
            openU: 8, openL: 72, travel: 1.78,
            r1: [1.30, 0.13], r2: [1.30, -0.66], ty: -0.24
        }
    };

    // 下巻き：'over' と同じ寸法を上下反転して使う。床に当たらないよう、開く角度だけ小さくする
    TYPES.lower = Object.assign({}, TYPES.over, { flip: true, openU: -26 });

    /** 向き付き円どうしの共通接線。s=+1:反時計回り、-1:時計回り */
    function tangent(a, b) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const k = Math.max(-1, Math.min(1, (a.s * a.r - b.s * b.r) / d));
        const th = Math.atan2(dy, dx) + Math.asin(k);
        const nx = Math.sin(th);
        const ny = -Math.cos(th);
        return { p: [a.x + a.s * a.r * nx, a.y + a.s * a.r * ny], q: [b.x + b.s * b.r * nx, b.y + b.s * b.r * ny], nx: nx, ny: ny };
    }

    /** ロール列から閉じたベルト経路（点列と全長）を求める */
    function solveBelt(pulleys, points) {
        const n = pulleys.length;
        const tan = [];
        for (let i = 0; i < n; i++) tan.push(tangent(pulleys[i], pulleys[(i + 1) % n]));
        let len = 0;
        for (let i = 0; i < n; i++) {
            const c = pulleys[i];
            const tin = tan[(i + n - 1) % n].q;
            const tout = tan[i].p;
            const a0 = Math.atan2(tin[1] - c.y, tin[0] - c.x);
            let sweep = (Math.atan2(tout[1] - c.y, tout[0] - c.x) - a0) * c.s;
            sweep = ((sweep % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            if (sweep > Math.PI * 2 - 0.05) sweep = 0;
            len += sweep * c.r + Math.hypot(tan[i].q[0] - tout[0], tan[i].q[1] - tout[1]);
            c.wrap = sweep;
            if (points) {
                const m = Math.max(1, Math.ceil(sweep / 0.12));
                for (let k = 0; k <= m; k++) {
                    const a = a0 + c.s * sweep * k / m;
                    points.push([c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r]);
                }
            }
        }
        return len;
    }

    function rot(p, c, deg) {
        const a = deg * RAD;
        const x = p[0] - c[0];
        const y = p[1] - c[1];
        return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a)];
    }

    function polar(d) { return [d[0] * Math.cos(d[1] * RAD), d[0] * Math.sin(d[1] * RAD)]; }

    function createRibbon(mat, width) {
        const n = SAMPLES + 1;
        const pos = new Float32Array(n * 8 * 3);
        const nor = new Float32Array(n * 8 * 3);
        const idx = [];
        // 行の組: 0,1=外面 2,3=内面 4,5=+Z側面 6,7=-Z側面
        for (let b = 0; b < 4; b++) {
            for (let i = 0; i < SAMPLES; i++) {
                const p = (b * 2) * n + i;
                const q = p + n;
                idx.push(p, p + 1, q, q, p + 1, q + 1);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 8 * 2), 2));
        geo.setIndex(idx);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.6, 0, 0), 2.4);
        const mesh = new THREE.Mesh(geo, mat);
        const h = BELT_T / 2;
        const w = width / 2;
        return {
            mesh: mesh,
            update: function (pts, sx, my) {
                // 等間隔に再標本化
                const m = pts.length;
                const acc = [0];
                for (let i = 1; i <= m; i++) {
                    const a = pts[i - 1];
                    const b = pts[i % m];
                    acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
                }
                const total = acc[m];
                let k = 0;
                const line = [];
                for (let i = 0; i <= SAMPLES; i++) {
                    const s = total * i / SAMPLES;
                    while (k < m - 1 && acc[k + 1] < s) k++;
                    const seg = acc[k + 1] - acc[k] || 1;
                    const f = Math.min(1, (s - acc[k]) / seg);
                    const a = pts[k];
                    const b = pts[(k + 1) % m];
                    line.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
                }
                for (let i = 0; i <= SAMPLES; i++) {
                    const a = line[i === 0 ? SAMPLES - 1 : i - 1];
                    const b = line[i === SAMPLES ? 1 : i + 1];
                    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
                    const nx = (b[1] - a[1]) / l;
                    const ny = -(b[0] - a[0]) / l;
                    const p = line[i];
                    const rows = [[1, w, 0], [1, -w, 0], [-1, w, 0], [-1, -w, 0], [1, w, 1], [-1, w, 1], [1, -w, -1], [-1, -w, -1]];
                    for (let r = 0; r < 8; r++) {
                        const j = (r * n + i) * 3;
                        pos[j] = (p[0] + nx * h * rows[r][0]) * sx;
                        pos[j + 1] = (p[1] + ny * h * rows[r][0]) * my;
                        pos[j + 2] = rows[r][1];
                        nor[j] = r < 4 ? nx * rows[r][0] * sx : 0;
                        nor[j + 1] = r < 4 ? ny * rows[r][0] * my : 0;
                        nor[j + 2] = rows[r][2];
                    }
                }
                geo.attributes.position.needsUpdate = true;
                geo.attributes.normal.needsUpdate = true;
                return line;
            }
        };
    }

    /**
     * @param {object} o { type, side(+1/-1: ラッパーがある側), reelY, mandrelR, floorX(基礎の有無) }
     * 戻り値 group はマンドレル中心のX位置・床面を原点として配置する。
     */
    function createBeltWrapper(mats, o) {
        const cfg = TYPES[o.type] || TYPES.over;
        const sx = o.side < 0 ? -1 : 1;
        const Y = o.reelY;
        const rm = o.mandrelR + 0.006;
        const width = 1.08;
        const root = new THREE.Group();
        function X(v) { return sx * v; }
        // 上下反転する型では、計算は 'over' のまま行い、高さだけを反転して置く
        const my = cfg.flip ? -1 : 1;
        function W(v) { return Y + my * v; }
        const top = cfg.flip ? [cfg.pl[0], -cfg.pl[1]] : cfg.pu;      // 上側・下側の支点（マンドレル芯からの高さ）
        const low = cfg.flip ? [cfg.pu[0], -cfg.pu[1]] : cfg.pl;
        const ty = my * cfg.ty;
        function pts(list) { return list.map(function (p) { return [X(p[0]), p[1]]; }); }

        // --- 固定ベース（すべり案内・アンカー・前後進シリンダーの受け） ---
        const base = new THREE.Group();
        const bx0 = 0.62;
        const bx1 = 2.10 + cfg.travel;
        [-0.80, 0.80].forEach(function (z) {
            base.add(Z.makeBox(bx1 - bx0, 0.10, 0.34, mats.darkSteel, X((bx0 + bx1) / 2), 0.05, z));
            base.add(Z.makeBox(bx1 - bx0 - 0.06, 0.07, 0.15, mats.galvSteel, X((bx0 + bx1) / 2), 0.13, z));
            for (let x = bx0 + 0.12; x < bx1; x += 0.42) {
                [-0.125, 0.125].forEach(function (dz) { base.add(Z.makePost(0.018, 0.05, mats.galvSteel, X(x), 0.115, z + dz, 8)); });
            }
            [bx0 + 0.04, bx1 - 0.04].forEach(function (x) { base.add(Z.makeBox(0.07, 0.18, 0.24, mats.safetyYellow, X(x), 0.19, z)); });
        });
        [bx0 + 0.30, (bx0 + bx1) / 2, bx1 - 0.20].forEach(function (x) { base.add(Z.makeBox(0.18, 0.09, 1.30, mats.darkSteel, X(x), 0.05, 0)); });
        base.add(Z.makeBox(0.22, 0.26, 0.24, mats.frameTeal, X(bx1 - 0.16), 0.21, 0));
        Z.compactGroup(base);
        root.add(base);

        // --- 走行台車（溶接側板＋横梁＋カバー） ---
        const car = new THREE.Group();
        root.add(car);
        const frame = new THREE.Group();
        const fTop = top[1] + 0.13;
        const floor = -Y;
        [-0.80, 0.80].forEach(function (z) {
            frame.add(Z.makePlate(pts([[0.78, floor + 0.27], [2.02, floor + 0.27], [2.02, ty + 0.17], [1.52, fTop], [top[0] - 0.12, fTop],
                [top[0] - 0.14, top[1] - 0.14], [Math.min(low[0], 0.90) - 0.12, low[1] + 0.12], [Math.min(low[0], 0.90) - 0.12, low[1] - 0.12]]), 0.055, mats.frameTeal, 0, Y, z));
            frame.add(Z.makeBox(1.30, 0.10, 0.22, mats.frameTeal, X(1.40), 0.22, z));
            [0.92, 1.88].forEach(function (x) { frame.add(Z.makeBox(0.24, 0.06, 0.20, mats.brass, X(x), 0.185, z)); });
            // 補強リブとピボット軸受ボス
            [1.14, 1.62].forEach(function (x) { frame.add(Z.makeBox(0.035, Y + ty - 0.35, 0.10, mats.frameTeal, X(x), (Y + ty - 0.35) / 2 + 0.27, z + Math.sign(z) * 0.06)); });
            [top, low].forEach(function (p) {
                const f = Z.makeBoltedFlange(0.115, 0.05, 8, mats.galvSteel, mats.darkSteel);
                f.position.set(X(p[0]), Y + p[1], z + Math.sign(z) * 0.05);
                frame.add(f);
            });
            // テンションロールの直動案内
            [-0.10, 0.10].forEach(function (dy) { frame.add(Z.makeBox(0.90, 0.03, 0.05, mats.galvSteel, X(1.62), Y + ty + dy, z * 0.94)); });
        });
        [top, low].forEach(function (p) { frame.add(Z.makeZRoll(0.055, 1.66, mats.galvSteel, X(p[0]), Y + p[1], 0, 22)); });
        frame.add(Z.makeBox(0.16, 0.16, 1.56, mats.frameTeal, X(1.94), 0.42, 0), Z.makeBox(0.16, cfg.flip ? 0.10 : 0.14, 1.56, mats.frameTeal, X(1.10), cfg.flip ? 0.215 : 0.34, 0));
        frame.add(Z.makeBox(0.18, 0.18, 0.18, mats.darkSteel, X(1.40), 0.30, 0));
        // 弁ブロック・配管・操作側の銘板色カバー
        frame.add(Z.makeBox(0.34, 0.20, 0.10, mats.galvSteel, X(1.72), 0.62, 0.89));
        for (let i = 0; i < 3; i++) {
            frame.add(Z.makeBox(0.075, 0.10, 0.09, mats.waterPipe, X(1.62 + i * 0.10), 0.77, 0.89));
            frame.add(Z.makeHose([[X(1.62 + i * 0.10), 0.52, 0.90], [X(1.55 + i * 0.05), 0.34, 0.97], [X(1.20), 0.30 + i * 0.05, 0.93]], 0.014, mats.hoseRubber, 14));
        }
        Z.compactGroup(frame);
        car.add(frame);

        // --- 固定ガイドロール ---
        const RR = 0.075;
        const guide = new THREE.Group();
        [cfg.r1, cfg.r2].forEach(function (p) {
            guide.add(Z.makeZRoll(RR, 1.16, mats.galvSteel, X(p[0]), W(p[1]), 0, 24), Z.makeZRoll(0.032, 1.62, mats.darkSteel, X(p[0]), W(p[1]), 0, 14));
        });
        Z.compactGroup(guide);
        car.add(guide);

        // --- ラップアーム（左右2枚板＋先端ロール＋横つなぎ） ---
        const NR = 0.082;
        const uC = polar(cfg.u);
        const lC = polar(cfg.l);
        const BR = 0.048;
        function buildArm(pivot, mid, tip, w0, w1, back) {
            const g = new THREE.Group();
            g.position.set(X(pivot[0]), W(pivot[1]), 0);
            const path = [pivot].concat(mid, [tip]).map(function (p) { return [X(p[0] - pivot[0]), my * (p[1] - pivot[1])]; });
            [-0.655, 0.655].forEach(function (z) {
                g.add(Z.makeArmPlate(path, w0, w1, 0.05, mats.safetyYellow, z));
                const e = path[path.length - 1];
                g.add(Z.makeZRoll(0.062, 0.07, mats.darkSteel, e[0], e[1], z, 20), Z.makeZRoll(0.10, 0.09, mats.safetyYellow, 0, 0, z, 24));
            });
            const e = path[path.length - 1];
            g.add(Z.makeZRoll(NR, 1.14, mats.workRoll, e[0], e[1], 0, 26));
            back.forEach(function (p) {
                const bx = X(p[0] - pivot[0]);
                g.add(Z.makeZRoll(BR, 1.14, mats.galvSteel, bx, my * (p[1] - pivot[1]), 0, 20), Z.makeZRoll(0.024, 1.36, mats.darkSteel, bx, my * (p[1] - pivot[1]), 0, 12));
            });
            const q = path[1];
            g.add(Z.makeZRoll(0.034, 1.30, mats.safetyYellow, q[0] + X(0.06), q[1] + (q[1] > 0 ? 0.02 : -0.02), 0, 16));
            Z.compactGroup(g);
            car.add(g);
            return g;
        }
        const armU = buildArm(cfg.pu, cfg.armU, uC, 0.17, 0.12, []);
        const armL = buildArm(cfg.pl, cfg.armL, lC, 0.19, 0.12, cfg.back);

        // --- テンションロール（シリンダー推力でベルトを張る） ---
        const take = new THREE.Group();
        take.add(Z.makeZRoll(RR, 1.16, mats.workRoll, 0, 0, 0, 24));
        [-0.70, 0.70].forEach(function (z) { take.add(Z.makeBox(0.18, 0.16, 0.10, mats.safetyOrange, 0, 0, z)); });
        Z.compactGroup(take);
        car.add(take);

        const cylU = Z.createActuator(mats, 0.045, 0.36, mats.safetyOrange);
        const cylL = Z.createActuator(mats, 0.052, 0.42, mats.safetyOrange);
        const cylT = Z.createActuator(mats, 0.040, 0.72, mats.safetyOrange);
        const cylX = Z.createActuator(mats, 0.058, 1.75, mats.safetyOrange);
        car.add(cylU.group, cylL.group, cylT.group);
        root.add(cylX.group);

        const beltMat = (mats.rubberBelt.clone ? mats.rubberBelt.clone() : mats.rubberBelt);
        beltMat.side = THREE.DoubleSide;
        const ribbon = createRibbon(beltMat, width);
        ribbon.mesh.position.y = Y;
        car.add(ribbon.mesh);
        // ベルト継目（回転の見える目印）
        const splice = Z.makeBox(0.05, BELT_T * 1.5, width * 0.98, mats.galvSteel, 0, 0, 0);
        car.add(splice);

        const hb = BELT_T / 2;
        function pulleyList(aU, aL, xT, mandrelX, coreR) {
            const u = rot(uC, cfg.pu, aU);
            const l = rot(lC, cfg.pl, aL);
            const U = { x: u[0], y: u[1], r: NR + hb, s: 1 };
            const L = { x: l[0], y: l[1], r: NR + hb, s: 1 };
            const list = [{ x: cfg.r1[0], y: cfg.r1[1], r: RR + hb, s: 1 }, U];
            const t = tangent(U, L);
            const gap = (mandrelX - t.p[0]) * t.nx + (0 - t.p[1]) * t.ny;
            const inside = Math.abs(mandrelX) < 1.0;
            const rc = Math.max(rm, coreR || 0);
            if (inside && gap < rc + hb) list.push({ x: mandrelX, y: 0, r: rc + hb, s: -1, mandrel: true });
            list.push(L);
            cfg.back.forEach(function (p) { const b = rot(p, cfg.pl, aL); list.push({ x: b[0], y: b[1], r: BR + hb, s: 1 }); });
            list.push({ x: cfg.r2[0], y: cfg.r2[1], r: RR + hb, s: 1 }, { x: xT, y: cfg.ty, r: RR + hb, s: 1 });
            return list;
        }
        const T_MIN = 1.36;
        const T_MAX = 1.92;
        const beltLen = solveBelt(pulleyList(0, 0, 1.42, 0), null);

        const st = { key: '', wrap: 0, length: beltLen, line: null, phase: 0, takeup: 0 };
        function placeSplice() {
            if (!st.line) return;
            const f = ((st.phase % 1) + 1) % 1 * SAMPLES;
            const i = Math.min(SAMPLES - 1, Math.floor(f));
            const a = st.line[i];
            const b = st.line[i + 1];
            splice.position.set(X(a[0]), W(a[1]), 0);
            splice.rotation.z = Math.atan2(my * (b[1] - a[1]), X(b[0] - a[0]));
        }
        /** コイルが太った分だけアームを開き、ロールがコイル表面に載る角度を求める */
        function openFor(tip, pivot, base, dir, coreR) {
            const need = coreR + BELT_T + NR + 0.004;
            let a = base;
            for (let i = 0; i < 60; i++) {
                const p = rot(tip, pivot, a);
                if (Math.hypot(p[0], p[1]) >= need) break;
                a += dir;
            }
            return a;
        }
        /** engage: 0=退避/1=巻付位置、arms: 0=開/1=抱込、tension: 0..1（張力表示用の微小変位） */
        function setPose(engage, arms, tension, coilR) {
            const e = Z.clamp01(engage);
            const a = Z.clamp01(arms);
            const tn = Z.clamp01(tension);
            const cr = e > 0.98 && isFinite(coilR) && coilR > 0 ? Math.max(rm, coilR + 0.004) : rm;
            const key = e.toFixed(4) + a.toFixed(4) + tn.toFixed(2) + cr.toFixed(4);
            if (key === st.key) return st;
            st.key = key;
            // 退避位置ではアームを畳み、前進の後半で開く（パスライン設備と干渉しない）
            const open = (1 - a) * Math.min(1, Math.max(0, (e - 0.25) / 0.45));
            const aU = openFor(uC, cfg.pu, cfg.openU * open, Math.sign(cfg.openU), cr);
            const aL = openFor(lC, cfg.pl, cfg.openL * open, Math.sign(cfg.openL), cr);
            const off = cfg.travel * (1 - e);
            car.position.x = X(off);
            armU.rotation.z = my * sx * aU * RAD;
            armL.rotation.z = my * sx * aL * RAD;
            let lo = T_MIN;
            let hi = T_MAX;
            for (let i = 0; i < 20; i++) {
                const m = (lo + hi) / 2;
                if (solveBelt(pulleyList(aU, aL, m, -off, cr), null) < beltLen) lo = m; else hi = m;
            }
            const xT = (lo + hi) / 2;
            const list = pulleyList(aU, aL, xT, -off, cr);
            const points = [];
            st.length = solveBelt(list, points);
            const mr = list.find(function (p) { return p.mandrel; });
            st.wrap = mr ? mr.wrap : 0;
            st.takeup = xT;
            st.line = ribbon.update(points, sx, my);
            placeSplice();
            take.position.set(X(xT), Y + ty, 0);
            // シリンダーの追従
            const pu = rot([cfg.pu[0] - 0.02, cfg.pu[1] - 0.20], cfg.pu, aU);
            const pl = rot([cfg.pl[0] - 0.04, cfg.pl[1] - 0.17], cfg.pl, aL);
            cylU.set([X(1.60), W(cfg.pu[1] - 0.26), -0.745], [X(pu[0]), W(pu[1]), -0.745]);
            cylL.set([X(1.62), W(cfg.pl[1] - 0.12), -0.745], [X(pl[0]), W(pl[1]), -0.745]);
            cylT.set([X(1.02), Y + ty, 0.745], [X(xT), Y + ty, 0.745]);
            cylX.set([X(bx1 - 0.18), 0.27, 0], [X(1.40 + off), 0.30, 0]);
            return st;
        }
        setPose(0, 0, 0);
        return {
            group: root,
            setPose: setPose,
            /** ベルト走行（周速m/s×時間）で継目を進める */
            advance: function (ds) {
                if (!isFinite(ds) || !ds) return;
                st.phase += ds / beltLen;
                placeSplice();
            },
            getState: function () { return { wrapDeg: st.wrap / RAD, beltLength: st.length, nominalLength: beltLen, takeup: st.takeup }; }
        };
    }

    Z.createBeltWrapper = createBeltWrapper;
    Z.solveBeltPath = solveBelt;
    Z.circleTangent = tangent;
    Z.beltWrapperParts = Object.freeze({ createRibbon: createRibbon, rot: rot, polar: polar, BELT_T: BELT_T, SAMPLES: SAMPLES });
})(window);
