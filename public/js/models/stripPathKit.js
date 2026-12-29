/**
 * V6 連続帯鋼キット
 * ・ロールの中心・半径・回転方向の列から、接線と巻付き円弧で帯鋼の経路を求める
 *   （帯鋼がロール中心を突き抜けたり、折返しで途切れたりしない）
 * ・板幅・板厚は溶接点の前後で切替可能
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const TWO_PI = Math.PI * 2;
    const BASE_WIDTH = 1.24;

    /** 経路上の点（ロールではない通過点） */
    function pt(x, y) { return { x: x, y: y, r: 0, s: 1 }; }

    /** ロール。s=-1: 帯鋼が時計回りに巻付く（上を通る）、+1: 反時計回り（下を通る） */
    function rl(x, y, r, s) { return { x: x, y: y, r: r, s: s < 0 ? -1 : 1 }; }

    const WHITE = Object.freeze([1, 1, 1]);
    function isColor(c) { return Array.isArray(c) && c.length === 3 && c.every(function (v) { return typeof v === 'number' && v >= 0 && v <= 1; }); }

    /** 開いた帯鋼経路の点列を返す */
    function solveStripPath(items) {
        const out = [];
        const n = items.length;
        if (n < 2) return out;
        const tan = [];
        for (let i = 0; i < n - 1; i++) tan.push(Z.circleTangent(items[i], items[i + 1]));
        out.push(tan[0].p);
        for (let i = 1; i < n - 1; i++) {
            const c = items[i];
            if (c.r <= 0) { out.push([c.x, c.y]); continue; }
            const a0 = Math.atan2(tan[i - 1].q[1] - c.y, tan[i - 1].q[0] - c.x);
            const a1 = Math.atan2(tan[i].p[1] - c.y, tan[i].p[0] - c.x);
            let sweep = (a1 - a0) * c.s;
            sweep = ((sweep % TWO_PI) + TWO_PI) % TWO_PI;
            if (sweep > TWO_PI - 0.35) sweep = 0;      // 触れるだけのロールは巻付きなし
            const m = Math.max(1, Math.ceil(sweep / 0.20));
            for (let k = 0; k <= m; k++) {
                const a = a0 + c.s * sweep * k / m;
                out.push([c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r]);
            }
        }
        out.push(tan[n - 2].q);
        return out;
    }

    /** 点列を先頭から長さの割合kまでに切り詰める（通板中の先端位置） */
    function trimStripPath(list, k) {
        if (k >= 0.999) return list;
        let total = 0;
        for (let i = 1; i < list.length; i++) total += Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]);
        let left = Math.max(0.01, total * Z.clamp01(k));
        const out = [list[0]];
        for (let i = 1; i < list.length; i++) {
            const a = list[i - 1];
            const b = list[i];
            const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (d >= left) { out.push([a[0] + (b[0] - a[0]) * left / d, a[1] + (b[1] - a[1]) * left / d]); return out; }
            left -= d;
            out.push(b);
        }
        return out;
    }

    /** 点列を長さmaxLen以下の区間に分ける（境界の点は両側で共有する） */
    function splitStripPath(list, maxLen) {
        const out = [];
        const lim = maxLen > 0.05 ? maxLen : 0.05;
        let cur = list.length ? [list[0]] : [];
        let left = lim;
        for (let i = 1; i < list.length; i++) {
            let a = list[i - 1];
            const b = list[i];
            let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
            while (d > left) {
                const m = [a[0] + (b[0] - a[0]) * left / d, a[1] + (b[1] - a[1]) * left / d];
                cur.push(m);
                out.push(cur);
                cur = [m];
                d -= left;
                a = m;
                left = lim;
            }
            cur.push(b);
            left -= d;
        }
        if (cur.length > 1) out.push(cur);
        return out;
    }

    /**
     * 帯鋼リボン。setPoints(点列) で形状を更新する（頂点バッファは使い回し、メモリ確保を伴わない）。
     */
    function createStrip(mats, maxPoints, thick, width) {
        const N = Math.max(2, maxPoints | 0);
        const pos = new Float32Array(N * 8 * 3);
        const nor = new Float32Array(N * 8 * 3);
        const uv = new Float32Array(N * 8 * 2);
        const idx = [];
        // 行の組: 0,1=下面 2,3=上面 4,5=+Z側面 6,7=-Z側面
        [true, false, false, true].forEach(function (flip, b) {
            for (let i = 0; i < N - 1; i++) {
                const p = b * 2 * N + i;
                const q = p + N;
                if (flip) idx.push(p, q, p + 1, q, q + 1, p + 1);
                else idx.push(p, p + 1, q, q, p + 1, q + 1);
            }
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(idx);
        // stripLine は、板を見分けやすく色分けするライン（PLTCM）だけが持つ専用の材質
        const mat = mats.stripLine || mats.stripSteel;
        const col = mat.userData.stripTint ? new Float32Array(N * 8 * 3).fill(1) : null;
        if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const w = (width || BASE_WIDTH) / 2;
        const ROWS = [[1, w, 0], [1, -w, 0], [-1, w, 0], [-1, -w, 0], [1, w, 1], [-1, w, 1], [1, -w, -1], [-1, -w, -1]];
        const base = thick || 0.014;
        let h = base / 2;
        let pts = null;
        let profile = null;          // [{ d:先頭からの距離, w:板幅倍率, t:板厚倍率 }]。d から下流の寸法を表す
        let ratio = null;            // 点ごとの [幅の比, 板厚の半分, 色]。profile が無い時は null
        let tint = WHITE;            // 色分け用の色 [r, g, b]

        /** 寸法の切替点に同じ位置の点を2つ置き、段差のある帯鋼にする */
        function expand(list) {
            const out = [];
            ratio = [];
            const w0 = profile[0].w;
            let n = 0;
            let s0 = 0;
            const push = function (p, q) { out.push(p); ratio.push([q.w / w0, base * q.t / 2, q.c]); };
            push(list[0], profile[0]);
            for (let i = 1; i < list.length; i++) {
                const a = list[i - 1];
                const b = list[i];
                const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                while (n + 1 < profile.length && profile[n + 1].d < s0 + len) {
                    const k = len > 1e-9 ? Math.max(0, profile[n + 1].d - s0) / len : 0;
                    const m = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
                    push(m, profile[n]);
                    n += 1;
                    push(m, profile[n]);
                }
                push(b, profile[n]);
                s0 += len;
            }
            return out;
        }

        function finitePoint(p) { return Boolean(p) && isFinite(p[0]) && isFinite(p[1]); }

        function rebuild() {
            if (!pts || pts.length < 2) return;
            const list = profile ? expand(pts) : pts;
            if (!profile) ratio = null;
            // 点が用意した上限を超えると、下流側の帯鋼が欠ける。試験で検出できるよう記録する
            mesh.userData.stripOverflow = Math.max(0, list.length - N);
            const m = Math.min(N, list.length);
            let len = 0;
            let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
            for (let i = 0; i < N; i++) {
                const k = Math.min(m - 1, i);
                const p = list[k];
                const a = list[Math.max(0, k - 1)];
                const b = list[Math.min(m - 1, k + 1)];
                const rw = ratio ? ratio[k][0] : 1;
                const hh = ratio ? ratio[k][1] : h;
                const cc = ratio ? ratio[k][2] : tint;
                if (i && i < m) len += Math.hypot(p[0] - a[0], p[1] - a[1]);
                const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
                const nx = (b[1] - a[1]) / l;
                const ny = -(b[0] - a[0]) / l;
                x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
                y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
                for (let r = 0; r < 8; r++) {
                    const R = ROWS[r];
                    const v = r * N + i;
                    pos[v * 3] = p[0] + nx * hh * R[0];
                    pos[v * 3 + 1] = p[1] + ny * hh * R[0];
                    pos[v * 3 + 2] = R[1] * rw;
                    nor[v * 3] = r < 4 ? nx * R[0] : 0;
                    nor[v * 3 + 1] = r < 4 ? ny * R[0] : 0;
                    nor[v * 3 + 2] = R[2];
                    if (col) { col[v * 3] = cc[0]; col[v * 3 + 1] = cc[1]; col[v * 3 + 2] = cc[2]; }
                    uv[v * 2] = len / BASE_WIDTH;
                    uv[v * 2 + 1] = R[1] > 0 ? 1 : 0;
                }
            }
            geo.attributes.position.needsUpdate = true;
            geo.attributes.normal.needsUpdate = true;
            geo.attributes.uv.needsUpdate = true;
            if (col) geo.attributes.color.needsUpdate = true;
            if (!geo.boundingSphere) geo.boundingSphere = new THREE.Sphere();
            geo.boundingSphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
            geo.boundingSphere.radius = Math.hypot((x1 - x0) / 2, (y1 - y0) / 2, w * 1.3) + 0.05;
            geo.boundingBox = null;
        }

        return {
            mesh: mesh,
            setPoints: function (list) {
                const ok = Array.isArray(list) ? list : [];
                // 非有限の点は取り除く（1点でも混ざると描画が壊れるため）
                pts = ok.every(finitePoint) ? ok : ok.filter(finitePoint);
                rebuild();
            },
            getPoints: function () { return pts; },
            /** 板幅倍率・板厚倍率・色（異幅異厚の溶接点通過を表す。色は省略できる） */
            setScale: function (ws, ts, color) {
                const sw = Number(ws);
                const st = Number(ts);
                const nc = isColor(color) ? color : tint;
                const had = Boolean(profile) || nc !== tint;
                profile = null;
                tint = nc;
                if (isFinite(sw) && sw > 0) mesh.scale.z = Math.max(0.3, Math.min(1.25, sw));
                if (isFinite(st) && st > 0) {
                    const nh = base * Math.max(0.4, Math.min(1.8, st)) / 2;
                    if (had || Math.abs(nh - h) > 1e-5) { h = nh; rebuild(); }
                } else if (had) rebuild();
            },
            /**
             * 長手方向に寸法が変わる帯鋼。list=[{ d, w, t, c:色 }]（d の小さい順、先頭は d=0）。
             * 同じ内容なら作り直さない。不正な内容は受け付けず false を返す
             */
            setProfile: function (list) {
                const ok = Array.isArray(list) && list.length > 0 && list.every(function (q, i) {
                    return Boolean(q) && [q.d, q.w, q.t].every(function (v) { return typeof v === 'number' && isFinite(v); }) && q.w > 0 && q.t > 0 && (i === 0 || q.d >= list[i - 1].d);
                });
                if (!ok) return false;
                const next = list.map(function (q) { return { d: Math.max(0, q.d), w: Math.max(0.3, Math.min(1.25, q.w)), t: Math.max(0.2, Math.min(1.8, q.t)), c: isColor(q.c) ? q.c : WHITE }; });
                const same = Boolean(profile) && profile.length === next.length && next.every(function (q, i) {
                    return Math.abs(q.d - profile[i].d) < 1e-4 && q.w === profile[i].w && q.t === profile[i].t && q.c === profile[i].c;
                });
                if (same) return true;
                profile = next;
                mesh.scale.z = next[0].w;
                rebuild();
                return true;
            },
            getProfile: function () { return profile; }
        };
    }

    function pathLength(list) {
        let n = 0;
        for (let i = 1; i < list.length; i++) n += Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]);
        return n;
    }

    /** 点列の先頭から距離 d の位置と向き [x, y, 向きx, 向きy] */
    function pointAlong(list, d) {
        if (!Array.isArray(list) || list.length < 2) return null;
        let left = isFinite(d) ? Math.max(0, d) : 0;
        for (let i = 1; i < list.length; i++) {
            const a = list[i - 1];
            const b = list[i];
            const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (n > 1e-9 && (left <= n || i === list.length - 1)) {
                const k = Math.min(1, left / n);
                return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / n, (b[1] - a[1]) / n];
            }
            left -= n;
        }
        return null;
    }

    /** 点列が高さ y 付近で位置 x を通る所までの距離。無ければ -1 */
    function distanceAtX(list, x, y, tol) {
        let s = 0;
        for (let i = 1; i < list.length; i++) {
            const a = list[i - 1];
            const b = list[i];
            const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (Math.min(a[0], b[0]) <= x && Math.max(a[0], b[0]) >= x && Math.abs(b[0] - a[0]) > 1e-9) {
                const k = (x - a[0]) / (b[0] - a[0]);
                if (Math.abs(a[1] + (b[1] - a[1]) * k - y) < (tol || 0.1)) return s + n * k;
            }
            s += n;
        }
        return -1;
    }

    /** 点列のうち、先頭からの距離 a〜b の範囲を取り出す。範囲が空なら null */
    function cutStripPath(list, a, b) {
        const out = [];
        let s0 = 0;
        for (let i = 1; i < list.length; i++) {
            const p = list[i - 1];
            const q = list[i];
            const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
            const s1 = s0 + d;
            if (d > 1e-9 && s1 > a && s0 < b) {
                const at = function (s) { const k = (s - s0) / d; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
                if (!out.length) out.push(s0 >= a ? p : at(a));
                out.push(s1 <= b ? q : at(b));
            }
            s0 = s1;
        }
        return out.length > 1 && pathLength(out) > 0.02 ? out : null;
    }

    /** 左から右へ進む点列のうち、X が xa〜xb の範囲を取り出す。範囲が空なら null */
    function clipPathX(list, xa, xb) {
        if (!Array.isArray(list) || !(xb - xa > 0.02)) return null;
        const out = [];
        for (let i = 1; i < list.length; i++) {
            const p = list[i - 1];
            const q = list[i];
            const d = q[0] - p[0];
            if (!(d > 1e-9) || q[0] <= xa || p[0] >= xb) continue;
            const at = function (x) { return [x, p[1] + (q[1] - p[1]) * (x - p[0]) / d]; };
            if (!out.length) out.push(p[0] >= xa ? p : at(xa));
            out.push(q[0] <= xb ? q : at(xb));
        }
        return out.length > 1 && out[out.length - 1][0] - out[0][0] > 0.02 ? out : null;
    }

    /**
     * 帯鋼の先端の曲がりを付ける（点列の終わりが先端側）。
     * o.hump : 巻きぐせ。先端が下を向いて支えに触れ、その後ろが持ち上がる高さ(m)。長さ o.humpLen
     * o.up   : 曲げロールで付けた上向きの反り(m)。長さ o.upLen
     * o.past : この点列の終わりから、実際の先端までの距離(m)
     * o.nips : 上下から挟むロールの位置X。その近くでは曲がりを押さえる
     * o.flat : マグネットガイドが板を平らに吸い付ける範囲 [始めのX, 終わりのX, 効き 0〜1]
     */
    function shapeStripHead(list, o) {
        if (!Array.isArray(list) || list.length < 2 || !o) return list;
        const val = function (v, max) { return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; };
        const hump = val(o.hump, 0.2);
        const up = val(o.up, 0.2);
        const hl = val(o.humpLen, 3) || 0.8;
        const ul = val(o.upLen, 3) || 0.6;
        const past = val(o.past, 1e6);
        const reach = Math.max(hump > 0 ? hl : 0, up > 0 ? ul : 0) - past;
        if (reach <= 0) return list;
        const nips = Array.isArray(o.nips) ? o.nips : [];
        const flat = Array.isArray(o.flat) && o.flat.length === 3 && o.flat.every(function (v) { return typeof v === 'number' && isFinite(v); }) ? o.flat : null;
        const out = [];
        let d = 0;                              // 点列の終わりからの距離
        const push = function (p, tx, ty, s) {
            const a = Z.clamp01((s + past) / hl);
            const b = Z.clamp01((s + past) / ul);
            let h = hump * 6.75 * a * (1 - a) * (1 - a) + up * (1 - b) * (1 - b);
            for (let i = 0; i < nips.length; i++) {
                const q = nips[i];
                const k = Z.clamp01(Math.abs(p[0] - (Array.isArray(q) ? q[0] : q)) / 0.30);
                h *= 1 - (Array.isArray(q) ? Z.clamp01(q[1]) : 1) * (1 - k * k * (3 - 2 * k));
            }
            if (flat) {
                const k = Z.clamp01(Math.max(flat[0] - p[0], p[0] - flat[1], 0) / 0.30);
                h *= 1 - Z.clamp01(flat[2]) * (1 - k * k * (3 - 2 * k));
            }
            out.push([p[0] - ty * h, p[1] + tx * h]);
        };
        let i = list.length - 1;
        for (; i > 0 && d < reach; i--) {
            const p = list[i];
            const q = list[i - 1];
            const n = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (n < 1e-9) continue;
            const tx = (p[0] - q[0]) / n;
            const ty = (p[1] - q[1]) / n;
            const m = Math.max(1, Math.ceil(Math.min(n, reach - d) / 0.07));
            const w = Math.min(n, reach - d) / m;
            for (let k = 0; k < m; k++) push([p[0] - tx * w * k, p[1] - ty * w * k], tx, ty, d + w * k);
            if (n > reach - d) { out.push([p[0] - tx * w * m, p[1] - ty * w * m]); d = reach; i--; break; }
            d += n;
        }
        for (; i >= 0; i--) out.push(list[i]);
        return out.reverse();
    }

    /** 上巻きのペイオフリールから出た先端の巻きぐせ（高さ・長さ m） */
    const COIL_SET = Object.freeze({ hump: 0.045, len: 0.80 });

    /**
     * 払出しレーン（コイル外周〜口出しピンチ〜合流部）の帯鋼。
     * 先端の通板と尾端抜けを、全長に対する範囲 [尾端, 先端]（0〜1）で表す。
     * 通板中の先端には、コイルの巻きぐせによる曲がりが残る。nips: 板を挟むロールの位置X
     */
    function createPayoffLane(reelStrip, laneStrip, nips) {
        const lanePts = laneStrip.getPoints();
        const laneLen = pathLength(lanePts);
        let reelPts = reelStrip.getPoints();
        let laneFull = true;
        let flat = null;
        return {
            /** マグネットガイドが板を平らに吸い付ける範囲 [始めのX, 終わりのX, 効き]。null=なし。setRange の前に呼ぶ */
            setFlat: function (f) { flat = f || null; },
            setReel: function (list) { reelPts = list; },
            /**
             * range: null=なし / true=全長 / [from, to]（全長に対する割合）
             * / { tail, head }: レーンの終わりから上流へ測った長さ（m）。tail=null はコイルにつながっている
             */
            setRange: function (r0) {
                let range = r0;
                if (r0 && typeof r0 === 'object' && !Array.isArray(r0)) {
                    const n = pathLength(reelPts) + laneLen;
                    const e = function (v) { return typeof v === 'number' && isFinite(v) ? Z.clamp01(1 - v / n) : 0; };
                    range = [r0.tail === null || r0.tail === undefined ? 0 : e(r0.tail), e(r0.head)];
                }
                const full = range === true || (Array.isArray(range) && !(range[0] > 0) && range[1] >= 1);
                if (full) {
                    reelStrip.setPoints(reelPts);
                    if (!laneFull) { laneStrip.setPoints(lanePts); laneFull = true; }
                    reelStrip.mesh.visible = laneStrip.mesh.visible = true;
                    return;
                }
                const a = Array.isArray(range) ? Z.clamp01(range[0]) : 0;
                const b = Array.isArray(range) ? Z.clamp01(range[1]) : 0;
                const reelLen = pathLength(reelPts);
                const total = reelLen + laneLen;
                const r = b > a ? cutStripPath(reelPts, a * total, Math.min(b * total, reelLen)) : null;
                const l = b > a ? cutStripPath(lanePts, a * total - reelLen, b * total - reelLen) : null;
                reelStrip.mesh.visible = Boolean(r);
                laneStrip.mesh.visible = Boolean(l);
                // 巻きぐせは、口出しピンチで平らに近づき、合流部へ届くまでに消える
                const head = b * total;
                const set = COIL_SET.hump * (1 - 0.55 * Z.clamp01((head - reelLen) / 0.8)) * Z.clamp01((total - head) / 0.8);
                const o = { hump: set, humpLen: COIL_SET.len, nips: nips, flat: flat };
                if (r) reelStrip.setPoints(shapeStripHead(r, Object.assign({ past: Math.max(0, head - reelLen) }, o)));
                if (l) { laneStrip.setPoints(shapeStripHead(l, o)); laneFull = false; }
            },
            setScale: function (w, t, c) { reelStrip.setScale(w, t, c); laneStrip.setScale(w, t, c); }
        };
    }

    /**
     * 帯鋼ロール1本（胴・ジャーナル・回転目印・両側のピローブロック）。
     * 胴は回転するため個別メッシュ、軸受は fixed グループへ入れて結合する。
     */
    function addLineRoll(parent, fixed, mats, x, y, r, opts) {
        const o = opts || {};
        const len = o.len || 1.44;
        const roll = Z.makeZRoll(r, len, o.mat || mats.chromeRoll, x, y, 0, r > 0.2 ? 36 : 24);
        Z.addRollRotationMark(roll, r * 0.95, len / 2 + 0.01, mats.safetyOrange);
        Z.compactGroup(roll);       // 両端の回転目印を1つにまとめる
        parent.add(roll);
        if (fixed) {
            const jr = Math.max(0.035, r * 0.34);
            fixed.add(Z.makeZRoll(jr, len + 0.34, mats.galvSteel, x, y, 0, 16));
            [-1, 1].forEach(function (s) {
                const pb = Z.makePillowBlock(jr, mats.darkSteel, mats.brass);
                pb.position.set(x, y, s * (o.bearingZ || len / 2 + 0.13));
                fixed.add(pb);
            });
        }
        return roll;
    }

    Z.STRIP_BASE_WIDTH = BASE_WIDTH;
    Z.stripPoint = pt;
    Z.stripRoll = rl;
    Z.clipPathX = clipPathX;
    Z.solveStripPath = solveStripPath;
    Z.trimStripPath = trimStripPath;
    Z.splitStripPath = splitStripPath;
    Z.cutStripPath = cutStripPath;
    Z.shapeStripHead = shapeStripHead;
    Z.COIL_SET = COIL_SET;
    Z.stripPathLength = pathLength;
    Z.pointAlongStrip = pointAlong;
    Z.stripDistanceAtX = distanceAtX;
    Z.createPayoffLane = createPayoffLane;
    Z.createStrip = createStrip;
    Z.addLineRoll = addLineRoll;
})(window);
