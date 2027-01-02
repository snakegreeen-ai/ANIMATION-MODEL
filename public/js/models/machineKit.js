/**
 * V6 機械要素キット（主要機械ビルダー共用）
 * ・油圧シリンダー（両端ピン基準で追従）／中空コイル／拡縮マンドレル
 * ・減速機ケーシング／先端支持（スイング軸受）／ギヤリング／走行車輪
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const UP = new THREE.Vector3(0, 1, 0);

    function clamp01(v) {
        const n = Number(v);
        return isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    }

    /** 2D輪郭（[x,y]の配列）を厚みdのプレートにする。中心は z=0 */
    function makePlate(points, d, mat, x, y, z) {
        const s = new THREE.Shape();
        points.forEach(function (p, i) { if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); });
        s.closePath();
        const b = Math.min(0.012, d * 0.16);
        const geo = new THREE.ExtrudeGeometry(s, {
            depth: d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 12
        });
        geo.translate(0, 0, -(d - b * 2) / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x || 0, y || 0, z || 0);
        return m;
    }

    /** 窓（穴）付きの厚板。holes は [x,y] 配列の配列、または {x,y,r} の円 */
    function makeFramePlate(outer, holes, d, mat, x, y, z) {
        const s = new THREE.Shape();
        if (Array.isArray(outer)) {
            outer.forEach(function (p, i) { if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); });
            s.closePath();
        } else {
            s.absarc(outer.x || 0, outer.y || 0, outer.r, 0, Math.PI * 2, false);
        }
        holes.forEach(function (h) {
            const q = new THREE.Path();
            if (Array.isArray(h)) {
                h.forEach(function (p, i) { if (i) q.lineTo(p[0], p[1]); else q.moveTo(p[0], p[1]); });
                q.closePath();
            } else {
                q.absarc(h.x, h.y, h.r, 0, Math.PI * 2, true);
            }
            s.holes.push(q);
        });
        const b = Math.min(0.018, d * 0.12);
        const geo = new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 40 });
        geo.translate(0, 0, -(d - b * 2) / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x || 0, y || 0, z || 0);
        return m;
    }

    /** 折れ線に沿った幅wの帯状プレート輪郭（アーム形状）を作る */
    function makeArmPlate(path, w0, w1, d, mat, z) {
        const L = [];
        const R = [];
        const n = path.length;
        for (let i = 0; i < n; i++) {
            const a = path[Math.max(0, i - 1)];
            const b = path[Math.min(n - 1, i + 1)];
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            const len = Math.hypot(dx, dy) || 1;
            const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
            L.push([path[i][0] - dy / len * w, path[i][1] + dx / len * w]);
            R.unshift([path[i][0] + dy / len * w, path[i][1] - dx / len * w]);
        }
        return makePlate(L.concat(R), d, mat, 0, 0, z);
    }

    /** 油圧シリンダー。set(p1, p2) で本体側ピンp1・ロッド側ピンp2に合わせて伸縮・首振りする */
    function createActuator(mats, r, len, bodyMat, plain) {
        const g = new THREE.Group();
        const body = new THREE.Group();
        const mat = bodyMat || mats.safetyOrange;
        const trim = plain ? mat : mats.darkSteel;              // plain：つばと継手を本体・棒と同じ材質にして、描画の部品数を減らす
        body.add(Z.makePost(r, len, mat, 0, len / 2, 0, 22));
        [0.06, 0.94].forEach(function (k) { body.add(Z.makePost(r * 1.22, r * 0.55, trim, 0, len * k, 0, 22)); });
        body.add(Z.makeZRoll(r * 0.75, r * 1.9, trim, 0, 0, 0, 16));
        [0.14, 0.86].forEach(function (k) {
            body.add(Z.makeBox(r * 0.7, r * 0.7, r * 0.7, trim, 0, len * k, r * 1.05));      // 口金は、つばと同じ材質にして部品を1つにまとめる
        });
        Z.compactGroup(body);
        const rod = new THREE.Group();
        rod.add(Z.makePost(r * 0.55, len * 0.96, mats.workRoll, 0, -len * 0.48, 0, 18));
        rod.add(Z.makeZRoll(r * 0.72, r * 1.7, plain ? mats.workRoll : mats.darkSteel, 0, 0, 0, 16));
        Z.compactGroup(rod);
        g.add(body, rod);
        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        return {
            group: g,
            set: function (p1, p2) {
                a.set(p1[0], p1[1], p1[2]);
                b.set(p2[0], p2[1], p2[2]).sub(a);
                const dist = Math.max(0.01, b.length());
                g.position.copy(a);
                g.quaternion.setFromUnitVectors(UP, b.divideScalar(dist));
                rod.position.y = dist;
                return this;
            }
        };
    }

    /**
     * 中空コイル。半径を変えても内径（マンドレル穴）は一定に保つ。
     * setStep(高さ, 向き): グリッパーの溝（回していない時の真上）で外周が1段高くなる形にする。向きは巻き取る時に回る向き（1=反時計回り）
     */
    function createHollowCoil(mats, width, innerR) {
        const N = 72;
        const row = N + 1;
        const w = width * 0.5;
        const ri = innerR;
        const pos = new Float32Array(row * 8 * 3);
        const nor = new Float32Array(row * 8 * 3);
        const uv = new Float32Array(row * 8 * 2);
        const idx = [];
        // 行: 0,1=外周 2,3=内周 4,5=+Z端面(内,外) 6,7=-Z端面(内,外)
        const zs = [w, -w, w, -w, w, w, -w, -w];
        const cs = [];
        for (let i = 0; i <= N; i++) cs.push([Math.cos(i / N * Math.PI * 2), Math.sin(i / N * Math.PI * 2)]);
        function strip(a, b, flip) {
            for (let i = 0; i < N; i++) {
                const p = a * row + i;
                const q = b * row + i;
                if (flip) idx.push(p, q, p + 1, q, q + 1, p + 1);
                else idx.push(p, p + 1, q, q, p + 1, q + 1);
            }
        }
        strip(0, 1, true);
        strip(4, 5, true);
        strip(6, 7, false);
        strip(2, 3, false);
        for (let k = 0; k < 8; k++) {
            for (let i = 0; i <= N; i++) {
                const j = (k * row + i) * 3;
                pos[j + 2] = zs[k];
                if (k < 4) {
                    const s = k < 2 ? 1 : -1;
                    nor[j] = cs[i][0] * s;
                    nor[j + 1] = cs[i][1] * s;
                    uv[(k * row + i) * 2] = i / N;
                    uv[(k * row + i) * 2 + 1] = zs[k] > 0 ? 1 : 0;
                } else {
                    nor[j + 2] = k < 6 ? 1 : -1;
                }
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(idx);
        const each = N * 6;
        geo.addGroup(0, each, 0);
        geo.addGroup(each, each * 2, 1);
        geo.addGroup(each * 3, each, 2);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.4);
        const mesh = new THREE.Mesh(geo, [mats.coilSteel, mats.coilEndMat, mats.darkSteel]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        let cur = -1;
        let step = 0;               // 段差の高さ（m）
        let dir = 1;
        let shown = -1;             // 今の形に使っている段差
        const TOP = N / 4;          // 溝（真上）の頂点番号
        const EDGE = 0.016;         // 段差の立ち上がりの幅（rad）
        /** 頂点 i の [cos, sin, 溝から巻いた順にたどった割合]。段差のすぐ手前の頂点は、溝へ寄せて角を立てる */
        function around(i) {
            const k = (((TOP - i) * dir) % N + N) % N / N;
            if (!step || k < 1 - 1.5 / N) return [cs[i][0], cs[i][1], k];
            const a = Math.PI / 2 + dir * EDGE;
            return [Math.cos(a), Math.sin(a), 1];
        }
        function setRadius(rv) {
            const r = Number(rv);
            if (!isFinite(r) || r <= ri + 0.012) { mesh.visible = false; return false; }
            mesh.visible = true;
            const mark = step * dir;
            if (Math.abs(r - cur) < 0.0004 && Math.abs(mark - shown) < 0.0002) return true;
            cur = r;
            shown = mark;
            for (let i = 0; i <= N; i++) {
                const c = around(i);
                const low = step * c[2];
                for (let k = 0; k < 8; k++) {
                    const outer = k < 2 || k === 5 || k === 7;
                    const rr = outer ? r - low : ri;
                    const j = k * row + i;
                    pos[j * 3] = c[0] * rr;
                    pos[j * 3 + 1] = c[1] * rr;
                    if (k > 3) {
                        // 端面の層の模様も、段差に沿ってずらす
                        const q = (outer ? r : ri + low) / r * 0.5;
                        uv[j * 2] = 0.5 + c[0] * q;
                        uv[j * 2 + 1] = 0.5 + c[1] * q;
                    }
                }
            }
            geo.attributes.position.needsUpdate = true;
            geo.attributes.uv.needsUpdate = true;
            return true;
        }
        /** 段差の高さ（m）と向き。次の setRadius で形に反映する */
        function setStep(h, d) {
            step = typeof h === 'number' && isFinite(h) ? Math.max(0, Math.min(0.03, h)) : 0;
            dir = d < 0 ? -1 : 1;
        }
        setRadius(0.6);
        return { mesh: mesh, setRadius: setRadius, setStep: setStep, getStep: function () { return step; }, getRadius: function () { return mesh.visible ? cur : 0; } };
    }

    function arcSegment(r0, r1, a0, a1, len, mat) {
        const s = new THREE.Shape();
        s.absarc(0, 0, r1, a0, a1, false);
        s.absarc(0, 0, r0, a1, a0, true);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.006, bevelOffset: -0.004, bevelSegments: 1, curveSegments: 16 });
        geo.translate(0, 0, -len / 2);
        return new THREE.Mesh(geo, mat);
    }

    /**
     * 拡縮マンドレル（4セグメント＋角錐シャフト＋グリッパー溝）。先端は +Z。
     * z=0 が通板中心、drive側は backLen まで伸びる軸を持つ。
     */
    const JOURNAL = 0.42;               // 先端支持が受ける軸の太さ（マンドレルの半径に対する割合）
    function createMandrel(mats, o) {
        const r = o.radius;
        const len = o.length;
        const back = o.backLen || 1.2;
        const g = new THREE.Group();
        const core = new THREE.Group();
        // 角錐ウェッジ部を持つ中心軸
        const pyr = Z.makeBox(r * 1.02, r * 1.02, len * 0.99, mats.darkSteel, 0, 0, 0);
        pyr.rotation.z = Math.PI / 4;
        core.add(pyr, Z.makeZRoll(r * 0.50, len + 0.10, mats.galvSteel, 0, 0, 0.02, 24));
        core.add(Z.makeZRoll(r * 1.12, 0.10, mats.galvSteel, 0, 0, -len / 2 - 0.06, 40));
        core.add(Z.makeZRoll(r * 0.86, back, mats.galvSteel, 0, 0, -len / 2 - 0.10 - back / 2, 36));
        // 先端：端板・ボルト・先端支持のくぼみにはまる軸
        core.add(Z.makeZRoll(r * 0.80, 0.045, mats.galvSteel, 0, 0, len / 2 + 0.03, 36));
        for (let i = 0; i < 8; i++) {
            const a = i / 8 * Math.PI * 2 + 0.2;
            core.add(Z.makeZRoll(0.013, 0.03, mats.darkSteel, Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, len / 2 + 0.06, 8));
        }
        const journalR = r * JOURNAL;
        const nose = new THREE.Mesh(new THREE.CylinderGeometry(journalR, journalR, 0.20, 28), mats.workRoll);
        nose.rotation.x = Math.PI / 2;
        nose.position.z = len / 2 + 0.15;
        core.add(nose);
        Z.compactGroup(core);
        g.add(core);

        const segs = [];
        const gap = 0.055;
        const slot = o.gripDir ? (o.gripDir > 0 ? [0.17, 0.30] : [0.30, 0.17]) : null;      // [左側のセグメント, 右側のセグメント] の逃げ
        for (let i = 0; i < 4; i++) {
            const mid = Math.PI / 4 + i * Math.PI / 2;
            const s = new THREE.Group();
            // 溝のあるドラムは、上側の継ぎ目を広げて板の先端の入口にする（gripDir: 巻き取る時に回る向き。1=反時計回り、板は左上から入る）
            const g0 = slot && i === 1 ? slot[0] : gap;
            const g1 = slot && i === 0 ? slot[1] : gap;
            s.add(arcSegment(r * 0.70, r, mid - Math.PI / 4 + g0, mid + Math.PI / 4 - g1, len, mats.mandrelSteel || mats.chromeRoll));
            // 端面の摺動ガイド板
            const gd = Z.makeBox(0.07, 0.035, 0.02, mats.mandrelSteel || mats.chromeRoll, Math.cos(mid) * r * 0.84, Math.sin(mid) * r * 0.84, len / 2 + 0.012);     // ドラムと同じ材質にして、部品を1つにまとめる
            gd.rotation.z = mid;
            s.add(gd);
            Z.compactGroup(s);
            g.add(s);
            segs.push({ g: s, x: Math.cos(mid), y: Math.sin(mid) });
        }
        let grip = null;
        let openGrip = function (v) { if (grip) grip.position.y = (1 - v) * -0.02; };
        if (o.gripper && slot) {
            // 斜めの溝：奥側の固定あごと、入口側の動くあごの間へ板の先端を差し込み、動くあごを寄せて挟む
            // 巻き取ると、板は固定あごの角で折れ曲がり、回る向きと反対側のドラム表面へ重なる
            const s = o.gripDir;
            const G = Z.ZRM_GRIP.SLOT;
            const dx = Math.sin(G.TILT);
            const dy = -Math.cos(G.TILT);
            /** 溝の中心線から横へ n、口から奥へ t の点 */
            const at = function (n, t) { return [-dy * n + dx * t, dx * n + dy * t]; };
            const end = G.LEN + 0.004;
            const plate = function (list, m) {
                const sh = new THREE.Shape(list.map(function (p) { return new THREE.Vector2(s * p[0], r + p[1]); }));
                const geo = new THREE.ExtrudeGeometry(sh, { depth: len * 0.96, bevelEnabled: false });
                geo.translate(0, 0, -len * 0.48);
                return new THREE.Mesh(geo, m);
            };
            const fix = new THREE.Group();
            fix.add(plate([[0.036, -0.003], at(0.013, 0.030), at(0.013, end), at(-0.010, end), at(-0.010, end + 0.010), [0.074, -0.070], [0.074, -0.014]], mats.brass));
            grip = new THREE.Group();
            grip.add(plate([[-0.016, -0.001], at(-0.012, 0.016), at(-0.012, end - 0.008), at(-0.030, end - 0.022), [-0.031, -0.003]], mats.safetyOrange));
            Z.compactGroup(fix);
            Z.compactGroup(grip);
            g.add(fix, grip);
            openGrip = function (v) { const q = at(-0.012 * (1 - v), 0); grip.position.set(s * q[0], q[1], 0); };
        } else if (o.gripper) {
            grip = new THREE.Group();
            grip.add(Z.makeBox(0.030, 0.045, len * 0.94, mats.brass, 0, r - 0.022, 0));
            for (let i = 0; i < 9; i++) grip.add(Z.makeBox(0.034, 0.018, 0.05, mats.darkSteel, 0, r - 0.006, -len * 0.42 + i * len * 0.105));
            Z.compactGroup(grip);
            g.add(grip);
        }
        const api = {
            group: g,
            journalR: journalR,
            setExpand: function (v) {
                const d = -0.014 * (1 - clamp01(v));
                segs.forEach(function (s) { s.g.position.set(s.x * d, s.y * d, 0); });
            },
            setGripper: function (v) { openGrip(clamp01(v)); }
        };
        api.setExpand(1);
        return api;
    }

    /**
     * 溶接構造の減速機／軸受ケーシング（上下割り・リブ・点検蓋・アンカーボルト付き）
     * 原点は底面中心。shaftY は出力軸高さ、前面は +Z。
     */
    function buildGearcase(mats, o) {
        const g = new THREE.Group();
        const w = o.w;
        const h = o.h;
        const d = o.d;
        const y = o.shaftY;
        const mat = o.mat || mats.frameBlue;
        g.add(Z.makeBox(w + 0.34, 0.10, d + 0.26, mats.darkSteel, 0, 0.05, 0));
        const lower = y - 0.12;
        g.add(Z.makeBox(w, lower, d, mat, 0, 0.10 + lower / 2, 0));
        // 上ケースは肩を落とした多角形断面
        const top = h - y;
        g.add(makePlate([[-w / 2, 0], [w / 2, 0], [w / 2, top * 0.55], [w * 0.30, top], [-w * 0.30, top], [-w / 2, top * 0.55]], d, mat, 0, y, 0));
        g.add(Z.makeBox(w + 0.12, 0.07, d + 0.10, mat, 0, y, 0));
        const nb = Math.max(4, Math.round(w / 0.17));
        for (let i = 0; i <= nb; i++) {
            const x = -w / 2 - 0.01 + (w + 0.02) / nb * i;
            [-1, 1].forEach(function (s) { g.add(Z.makePost(0.016, 0.12, mats.galvSteel, x, y, s * (d / 2 + 0.028), 8)); });
        }
        [-1, 1].forEach(function (s) {
            for (let i = 0; i < 3; i++) g.add(Z.makeBox(0.045, lower * 0.86, 0.05, mat, s * w * 0.32 * (i ? 1 : 0) + (i === 2 ? -s * w * 0.12 : 0), 0.10 + lower * 0.43, -d / 2 - 0.02));
            [-0.30, 0, 0.30].forEach(function (k) {
                g.add(makePlate([[0, 0], [s * 0.13, 0], [0, lower * 0.62]], 0.03, mat, s * w / 2, 0.10, d * k));
                g.add(Z.makePost(0.026, 0.10, mats.galvSteel, s * (w / 2 + 0.11), 0.13, d * (k + 0.12), 10));
            });
            const cov = Z.makeBoltedFlange(Math.min(0.20, lower * 0.22), 0.04, 8, mats.galvSteel, mats.darkSteel);
            cov.rotation.y = Math.PI / 2;
            cov.position.set(s * (w / 2 + 0.01), 0.10 + lower * 0.52, 0);
            g.add(cov);
            const eye = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 8, 18), mats.darkSteel);
            eye.position.set(s * w * 0.22, h + 0.03, 0);
            g.add(eye);
        });
        g.add(Z.makePost(0.045, 0.14, mats.galvSteel, w * 0.10, h + 0.05, d * 0.22, 14));
        g.add(Z.makeBox(0.035, 0.24, 0.02, mats.glassPanel, -w * 0.40, 0.10 + lower * 0.45, d / 2 + 0.012));
        // 前後の軸受カバー
        if (o.bearingR) [1, -1].forEach(function (s) {
            const f = Z.makeBoltedFlange(o.bearingR, 0.09, 12, mats.galvSteel, mats.darkSteel);
            f.position.set(0, y, s * (d / 2 + 0.045));
            g.add(f);
        });
        return g;
    }

    /**
     * 先端支持（アウトボードサポート）。上が開いたくぼみ（受け）を、マンドレルの先の軸へ真下から垂直に上げてはめ、支える。z=0 が受けの中心
     * 開く時は、①受けを真下へ下げて軸から外す → ②腕を縮めて軸の下から横へ退く → ③床の支点まわりに横へ倒す。閉じる時はその逆
     * pivotX: 支点をリール芯から離す量（省略時 0.76）。低いリールでは、出し入れするコイルに当たらないよう外へ離す
     * journalR: 受ける軸の半径（createMandrel の journalR と同じ値）
     */
    const SUPPORT_PART = Object.freeze({ drop: 0.28, pull: 0.58 });      // 開度のうち、受けを下げ終わる所と、腕を縮め終わる所
    function createOutboardSupport(
mats, reelY, dir, reachZ, openAngle, pivotX, journalR) {
        const dz = isFinite(reachZ) ? reachZ : 0;   // 架台を操作側へ離す量（受けと腕をつなぐ軸がその分長くなる）
        const maxA = openAngle > 0.3 && openAngle < 1.6 ? openAngle : 1.36;   // 全開時の倒れ角（隣の機器に当たる場合は小さくする）
        const JR = journalR > 0.03 && journalR < 0.3 ? journalR : 0.107;
        const g = new THREE.Group();
        const s = dir < 0 ? -1 : 1;
        const out = pivotX > 0.76 && pivotX < 3 ? pivotX - 0.76 : 0;
        const px = s * (0.76 + out);
        const py = reelY < 0.6 ? 0.16 : 0.26;       // 低いリールでは支点も下げる。腕を縮めた時に、受けが持ち上がって軸へ当たるのを防ぐ
        const base = new THREE.Group();
        base.add(Z.makeBox(1.36, 0.08, 0.66, mats.darkSteel, s * (1.12 + out), 0.04, 0.06));
        [-0.20, 0.32].forEach(function (z) {
            base.add(makePlate([[-0.17, 0], [0.17, 0], [0.09, py + 0.05], [-0.09, py + 0.05]], 0.07, mats.frameTeal, px, 0.06, z));
        });
        base.add(Z.makeZRoll(0.055, 0.66, mats.darkSteel, px, py, 0.06, 20));
        base.add(makePlate([[-0.10, 0], [0.10, 0], [0.05, 0.22], [-0.05, 0.22]], 0.16, mats.frameTeal, s * (1.64 + out), 0.06, 0.06));
        [[0.50, -0.2], [0.50, 0.32], [1.74, -0.2], [1.74, 0.32]].forEach(function (p) {
            base.add(Z.makePost(0.022, 0.06, mats.darkSteel, s * (p[0] + out), 0.10, p[1], 8));
        });
        Z.compactGroup(base);
        base.position.z = dz;
        g.add(base);

        // 腕（支点まわりに倒れる）。arm の原点は支点、(hx, hy) がマンドレルの芯。腕の先（受けの昇降台）は、軸の真下に来る
        const arm = new THREE.Group();
        arm.position.set(px, py, 0);
        const hx = -px;
        const hy = reelY - py;
        const SHELL = JR + 0.078;                   // 受けの外側の半径
        const BLOCK = 0.10;                         // 昇降台の高さ
        const drop = Math.max(0.06, Math.min(0.10, reelY - SHELL - BLOCK - 0.005));      // 受けを下げる量。低いリールでは床に当たらない分だけ
        const ny = hy - SHELL - drop - BLOCK / 2;
        const len = Math.hypot(hx, ny);
        const ux = -hx / len;                       // 昇降台から支点へ向かう向き
        const uy = -ny / len;
        const at = function (d) { return [hx + ux * d, ny + uy * d]; };      // 昇降台から支点側へ d 離れた点
        const pull = 0.34;                          // 縮める長さ。倒し始める前に、受けが軸の真下から横へ出る量
        // 全開の時の腕の向きを、芯と支点を結ぶ線から openAngle 倒した向きにそろえる
        const swing = maxA + Math.atan2(hy, Math.abs(hx)) - Math.atan2(ny, Math.abs(hx));
        const body = new THREE.Group();
        const tip = at(Math.min(len * 0.64, pull + 0.16));
        [-0.085, 0.085].forEach(function (z) { body.add(makeArmPlate([[0, 0], tip], 0.24, 0.17, 0.04, mats.frameTeal, 0.06 + dz + z)); });
        body.add(Z.makeZRoll(0.10, 0.30, mats.frameTeal, 0, 0, 0.06 + dz, 22));
        const ax = hx * 0.30;
        const ay = ny * 0.30;
        body.add(Z.makeZRoll(0.045, 0.30, mats.frameTeal, ax, ay, 0.06 + dz, 14));
        const side = 0.06 + dz + 0.16;
        body.add(Z.makeCylinderBetween([-ux * 0.02, -uy * 0.02, side], [tip[0], tip[1], side], 0.045, mats.safetyOrange, 18));      // 腕を伸び縮みさせるシリンダー
        Z.compactGroup(body);

        // 伸び縮みする部分：腕の中を滑る棒と、先の昇降台
        const ram = new THREE.Group();
        const slide = new THREE.Group();
        const CUP = Object.freeze({ z: -0.06, len: 0.16 });
        const z0 = CUP.z - CUP.len / 2 + 0.01;
        const z1 = 0.105 + dz;
        slide.add(Z.makeBox(0.19, BLOCK, z1 - z0, mats.frameTeal, hx, ny, (z0 + z1) / 2));
        slide.add(makeArmPlate([[hx, ny], at(Math.min(len * 0.64, pull + 0.16) + 0.12)], 0.095, 0.12, 0.10, mats.chromeRoll, 0.06 + dz));
        slide.add(Z.makeBox(0.07, 0.07, 0.16, mats.frameTeal, hx, ny, side - 0.06), Z.makeCylinderBetween([hx, ny, side], [tip[0] + ux * 0.10, tip[1] + uy * 0.10, side], 0.022, mats.chromeRoll, 14));
        Z.compactGroup(slide);

        // 受け（くぼみ）。昇降台の上で、真上・真下にだけ動く
        const cup = new THREE.Group();
        const HALF = 62 * Math.PI / 180;            // 真下から左右へ受ける角度。縁は軸の芯より低く、上は開いている
        const a0 = -Math.PI / 2 - HALF;
        const a1 = -Math.PI / 2 + HALF;
        const ring = function (r0, r1, depth, mat) { const m = arcSegment(r0, r1, a0, a1, depth, mat); m.position.set(hx, hy, CUP.z); cup.add(m); };
        ring(JR + 0.006, JR + 0.026, CUP.len, mats.brass);                  // 軸に触れる軸受の面
        ring(JR + 0.022, SHELL, CUP.len - 0.02, mats.frameTeal);
        const top = hy - SHELL + 0.012;
        const foot = ny + BLOCK / 2 - 0.004;
        [-0.05, 0.05].forEach(function (x) { cup.add(Z.makePost(0.020, top - foot + 0.012, mats.frameTeal, hx + x, (top + foot) / 2 + 0.006, CUP.z, 16)); });      // 押し上げる棒
        Z.compactGroup(cup);
        ram.add(slide, cup);
        arm.add(body, ram);
        g.add(arm);
        const cyl = createActuator(mats, 0.062, 0.62, mats.safetyOrange, true);
        g.add(cyl.group);
        const st = { open: 0, drop: 0, pull: 0, angle: 0 };
        function setOpen(v) {
            const k = clamp01(v);
            const P = SUPPORT_PART;
            const d = Math.min(1, k / P.drop) * drop;
            const p = clamp01((k - P.drop) / (P.pull - P.drop)) * pull;
            const a = -s * clamp01((k - P.pull) / (1 - P.pull)) * swing;
            cup.position.y = -d;
            ram.position.set(ux * p, uy * p, 0);
            arm.rotation.z = a;
            const c = Math.cos(a);
            const q = Math.sin(a);
            cyl.set([s * (1.64 + out), 0.24, 0.24 + dz], [px + ax * c - ay * q, py + ax * q + ay * c, 0.24 + dz]);
            st.open = k; st.drop = d; st.pull = p; st.angle = a;
        }
        setOpen(0);
        return { group: g, arm: arm, ram: ram, cupGroup: cup, setOpen: setOpen, state: st, cup: { from: a0, to: a1, r: JR + 0.006 }, part: SUPPORT_PART };
    }

    /** 外歯車（リングギヤ・ピニオン） */
    function makeGear(r, width, teeth, mat, hubMat) {
        const g = new THREE.Group();
        g.add(Z.makeZRoll(r, width, hubMat || mat, 0, 0, 0, 56));
        const th = Math.PI * 2 * r / teeth * 0.46;
        for (let i = 0; i < teeth; i++) {
            const a = i / teeth * Math.PI * 2;
            const t = Z.makeBox(th * 1.1, th, width * 0.96, mat, Math.cos(a) * (r + th * 0.42), Math.sin(a) * (r + th * 0.42), 0);
            t.rotation.z = a;
            g.add(t);
        }
        return Z.compactGroup(g);
    }

    /** フランジ付き走行車輪（車軸はX向き）。x位置の内側にフランジ */
    function addRailWheel(g, mats, x, y, z, r) {
        const s = x < 0 ? 1 : -1;
        g.add(Z.makeXRoll(r, 0.085, mats.galvSteel, x, y, z, 28), Z.makeXRoll(r * 1.16, 0.022, mats.galvSteel, x + s * 0.052, y, z, 28));
        g.add(Z.makeXRoll(r * 0.42, 0.13, mats.darkSteel, x, y, z, 18));
    }

    Z.clamp01 = clamp01;
    Z.makePlate = makePlate;
    Z.makeFramePlate = makeFramePlate;
    Z.makeArmPlate = makeArmPlate;
    Z.createActuator = createActuator;
    Z.createHollowCoil = createHollowCoil;
    Z.createMandrel = createMandrel;
    Z.buildGearcase = buildGearcase;
    Z.createOutboardSupport = createOutboardSupport;
    Z.arcSegment = arcSegment;
    Z.makeGear = makeGear;
    Z.addRailWheel = addRailWheel;
})(window);
