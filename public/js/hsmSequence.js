/**
 * V11 熱延 工程の動き
 * 1周の通し時刻から、スラブ・圧延材・コイルと全機械の姿勢を決める（同じ時刻なら必ず同じ姿勢になる）。
 * 圧延材は「流れた断面積 Q」を基準に、板厚で割って長さへ直す（体積が変わらない）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function createHsmSequence(model, buildSteps) {
        const Z = global.ZRM;
        const L = Z.HSM_LAYOUT;
        const KT = Z.keyTrack;
        const steps = buildSteps();
        const TL = KT.timeline(steps);
        const at = TL.at;
        const C = TL.total;
        const clamp01 = KT.clamp01;
        const ramp = function (t, a, b) { return KT.smooth(clamp01((t - a) / (b - a))); };
        const T = L.TABLE_Y;
        const SH = Z.shownThickness;            // 見た目の板厚。ロールの開きも同じ値にそろえる
        const F = L.FURNACE;
        const HL = L.SLAB_L / 2;
        const HW = L.SLAB_W / 2;
        const S = L.STAND_X;
        const HF = L.PASSES.f;
        const H0 = L.PASSES.r2[2];

        // ------------------------------------------------------------
        // 1. スラブヤード・加熱炉
        // ------------------------------------------------------------
        const UP = 4.2;
        const PZ = L.YARD.z[0];
        const PY = model.furnace.pileTopY;
        const CP = model.furnace.carrierPos;
        const k = function (type, t, v, m) { return m ? [at(type, t), v, m] : [at(type, t), v]; };
        const crane = KT.track([
            [0, [UP, PZ]], k('charge', 0.10, [PY, PZ]), k('charge', 0.15, [PY, PZ]), k('charge', 0.24, [UP, PZ]), k('charge', 0.36, [UP, L.CHARGE_Z]), k('charge', 0.44, [T, L.CHARGE_Z]),
            k('charge', 0.48, [T, L.CHARGE_Z]), k('charge', 0.56, [UP, L.CHARGE_Z]), k('charge', 0.76, [UP, PZ]),
            k('rough1', 0.02, [UP, PZ]), k('rough1', 0.26, [UP, CP[2]]), k('rough1', 0.42, [CP[1], CP[2]]), k('rough1', 0.50, [CP[1], CP[2]]), k('rough1', 0.66, [UP, CP[2]]), k('rough1', 0.95, [UP, PZ]),
            k('rough2', 0.08, [PY, PZ]), k('rough2', 0.12, [PY, PZ]), k('rough2', 0.22, [UP, PZ])
        ]);
        const tongs = KT.track([
            [0, 1], k('charge', 0.10, 1), k('charge', 0.15, 0), k('charge', 0.44, 0), k('charge', 0.48, 1), k('rough1', 0.42, 1), k('rough1', 0.49, 0), k('rough2', 0.08, 0), k('rough2', 0.12, 1)
        ]);
        const carrier = KT.track([[0, 1], k('extract', 0.25, 1), k('extract', 0.95, 0), k('rough2', 0.10, 0), k('rough2', 0.45, 1)]);
        const chargeX = KT.track([k('charge', 0.49, L.YARD.x), k('charge', 0.70, F.x)]);
        const pushZ0 = L.CHARGE_Z - HW - 0.16;
        const pusher = KT.track([k('charge', 0.68, pushZ0), k('charge', 0.72, L.CHARGE_Z - HW), k('charge', 0.92, F.firstZ - HW), k('extract', 0.02, F.firstZ - HW), k('extract', 0.12, pushZ0)]);
        const door0 = KT.track([k('charge', 0.62, 0), k('charge', 0.72, 1), k('extract', 0.12, 1), k('extract', 0.20, 0)]);
        const door1 = KT.track([k('extract', 0, 0), k('extract', 0.09, 1), k('extract', 0.52, 1), k('extract', 0.62, 0)]);
        const LASTZ = F.firstZ + F.pitch * (F.n - 1);
        const exTip = KT.track([k('extract', 0.08, 1.6), k('extract', 0.25, LASTZ - 0.72), k('extract', 0.31, LASTZ - 0.72), k('extract', 0.49, -0.72), k('extract', 0.55, -0.72), k('extract', 0.63, 1.6)]);
        const exLift = KT.track([k('extract', 0.25, 0), k('extract', 0.31, 0.14), k('extract', 0.49, 0.14), k('extract', 0.55, 0)]);
        const wbLift = KT.track([k('rough1', 0.08, 0), k('rough1', 0.24, 1), k('rough1', 0.60, 1), k('rough1', 0.74, 0)]);
        const wbAdv = KT.track([k('rough1', 0.26, 0), k('rough1', 0.58, 1), k('rough1', 0.76, 1), k('rough1', 0.98, 0)]);
        const wbStep = KT.track([k('rough1', 0.26, 0), k('rough1', 0.58, 1)]);     // 炉内スラブの前進（ビームが戻っても残る）
        const SWAP = at('extract', 0.57);           // 抽出機がスラブをテーブルへ降ろした時刻

        // ------------------------------------------------------------
        // 2. 粗圧延（可逆6パス）
        // ------------------------------------------------------------
        const V = L.VOLUME;
        const X_WAIT1 = -54.6;                      // R1の前で待つ先端位置
        const X_WAIT2 = -31.5;                      // R2の前で待つ先端位置
        const passes = [];
        (function () {
            const R1 = L.R1_X;
            const R2 = L.R2_X;
            const p1 = L.PASSES.r1;
            const p2 = L.PASSES.r2;
            const g = 1.6;
            const add = function (type, t0, t1, mill, dir, hIn, hOut, u0, u1) { passes.push({ t0: at(type, t0), t1: at(type, t1), mill: mill, x: mill ? R2 : R1, dir: dir, hIn: hIn, hOut: hOut, u0: u0, u1: u1, len: V / hOut }); };
            add('rough1', 0.02, 0.28, 0, 1, L.SLAB_T, p1[0], X_WAIT1 - R1, V / p1[0] + g);
            add('rough1', 0.31, 0.60, 0, -1, p1[0], p1[1], -g, V / p1[1] + g);
            add('rough1', 0.63, 0.99, 0, 1, p1[1], p1[2], -g, X_WAIT2 - R1);
            add('rough2', 0.02, 0.25, 1, 1, p1[2], p2[0], X_WAIT2 - R2, V / p2[0] + 1.2);
            add('rough2', 0.28, 0.58, 1, -1, p2[0], p2[1], -1.2, V / p2[1] + 1.2);
            add('rough2', 0.61, 0.99, 1, 1, p2[1], p2[2], -1.2, V / p2[2] + 1.0);
        })();
        const X_END = L.R2_X + V / H0 + 1.0;        // 粗圧延が終わった時の先端位置
        const uOf = function (p, tau) { return p.u0 + (p.u1 - p.u0) * KT.cruise((tau - p.t0) / (p.t1 - p.t0), 0.22); };
        const toR1 = KT.track([k('extract', 0.64, F.x), k('extract', 0.99, X_WAIT1 - HL)]);

        /** 圧延材を、左から順の [x0, x1, 板厚] に直す。ミルの左右で板厚が変わる */
        function roughState(tau) {
            if (tau < passes[0].t0) { const c = toR1(tau); return { segs: [[c - HL, c + HL, L.SLAB_T]], pass: null }; }
            let i = 0;
            while (i + 1 < passes.length && tau >= passes[i + 1].t0) i++;
            const p = passes[i];
            const u = uOf(p, tau);
            const inLen = V / p.hIn;
            const segs = [];
            // 進む向きを正とした座標で求め、逆転パスでは左右を入れ替える
            if (u <= 0) segs.push([u - inLen, u, p.hIn]);
            else if (u >= p.len) segs.push([u - p.len, u, p.hOut]);
            else segs.push([-(p.len - u) * p.hOut / p.hIn, 0, p.hIn], [0, u, p.hOut]);
            const abs = segs.map(function (s) { return p.dir > 0 ? [p.x + s[0], p.x + s[1], s[2]] : [p.x - s[1], p.x - s[0], s[2]]; });
            if (p.dir < 0) abs.reverse();
            return { segs: abs, pass: p, u: u, rolling: tau > p.t0 && tau < p.t1, bite: u > 0 && u < p.len, index: i };
        }

        // ------------------------------------------------------------
        // 3. 仕上圧延（F1 を 0 とした断面積の座標 a(x)）
        // ------------------------------------------------------------
        const CROP = 0.35;
        const VF = V - CROP * H0;
        const cum = [0];
        for (let i = 0; i < 6; i++) cum.push(cum[i] + (S[i + 1] - S[i]) * HF[i]);
        const areaAt = function (x) {
            if (x <= S[0]) return (x - S[0]) * H0;
            for (let i = 0; i < 6; i++) if (x <= S[i + 1]) return cum[i] + (x - S[i]) * HF[i];
            return cum[6] + (x - S[6]) * HF[6];
        };
        const posAt = function (a) {
            if (a <= 0) return S[0] + a / H0;
            for (let i = 0; i < 6; i++) if (a <= cum[i + 1]) return S[i] + (a - cum[i]) / HF[i];
            return S[6] + (a - cum[6]) / HF[6];
        };
        const TF0 = at('thread', 0);
        const TF1 = at('coil', 0.90);
        const Q0 = areaAt(X_END - CROP);
        const NOSE = 3.0;                           // ピンチロールからコイルまでの帯鋼の長さ
        const pinchA = [0, 1].map(function (i) { return areaAt(L.DC_X[i] + L.PINCH_DX); });
        const qEnd = pinchA.map(function (a) { return VF + a + NOSE * HF[6]; });
        const qOf = function (tau, dc) { return Q0 + (qEnd[dc] - Q0) * KT.cruise((tau - TF0) / (TF1 - TF0), 0.04); };
        /** Q が q になる時刻（単調なので二分法で求める） */
        const timeOf = function (q, dc) {
            let a = TF0;
            let b = TF1;
            for (let i = 0; i < 44; i++) { const m = (a + b) / 2; if (qOf(m, dc) < q) a = m; else b = m; }
            return (a + b) / 2;
        };
        const RM = L.MANDREL_R;
        // 巻取機ごとの時刻（先端・尾端がピンチロールに届く時刻など）
        const ev = [0, 1].map(function (dc) {
            const head = timeOf(pinchA[dc], dc);
            const tail = timeOf(pinchA[dc] + VF, dc);
            return {
                cut: timeOf(areaAt(L.CROP_X), dc), head: head, tail: tail, wrap: timeOf(pinchA[dc] + NOSE * HF[6], dc), end: TF1,
                leave: S.map(function (x, i) { return timeOf(cum[i] + VF, dc); }),      // 尾端がスタンドを抜ける時刻
                loopUp: S.slice(0, 6).map(function (x, i) { return timeOf(cum[i + 1], dc); }),
                loopDown: S.slice(0, 6).map(function (x, i) { return timeOf(cum[i] + VF, dc); })
            };
        });
        // 切れ端は、切断後すこし進みながら受け箱へ落ちる
        const cropDrop = function (tau, cut) {
            const s = tau - cut;
            if (s < 0) return null;
            const p = clamp01(s / 0.75);
            return [L.CROP_X + CROP / 2 + 0.55 * p, T - 1.62 * p * p];
        };

        // ------------------------------------------------------------
        // 4. コイルの抜出し・コンベヤ
        // ------------------------------------------------------------
        const RC = model.coiler.coilR;
        const PICK = L.CONVEYOR_CY + 0.13;
        const D = 'deliver';
        const HOMEZ = 3.5;
        const carZ = KT.track([k(D, 0.02, HOMEZ), k(D, 0.16, 0), k(D, 0.30, 0), k(D, 0.46, L.STRIPPER_Z), k(D, 0.58, L.STRIPPER_Z), k(D, 0.72, L.CONVEYOR_Z), k(D, 0.88, L.CONVEYOR_Z), k(D, 0.97, HOMEZ)]);
        // 台車のサドルに載るコイル芯の高さ（コイルが無い時も同じ基準で表す）
        const LOWC = -2.02 + RC / Math.cos(Z.SADDLE_ANGLE);
        const carY = KT.track([k(D, 0.16, LOWC), k(D, 0.24, L.DC_Y), k(D, 0.46, L.DC_Y), k(D, 0.58, PICK), k(D, 0.73, PICK), k(D, 0.78, L.CONVEYOR_CY), k(D, 0.88, LOWC)]);
        const PLACED = at(D, 0.78);
        const support = KT.track([[0, 0], [1, 0], k(D, 0.08, 0), k(D, 0.18, 1), k(D, 0.60, 1), k(D, 0.72, 0)]);
        const conv = KT.track([k('charge', 0.30, 0), k('charge', 0.75, 1), k('rough2', 0.10, 1), k('rough2', 0.45, 2), k('thread', 0.20, 2), k('thread', 0.70, 3)]);
        const bindEven = KT.track([[0, 0], k('coil', 0.15, 0), k('coil', 0.30, 1), k('coil', 0.62, 1), k('coil', 0.78, 0)]);
        const bindOdd = KT.track([[0, 0], k('extract', 0.10, 0), k('extract', 0.35, 1), k('rough1', 0.30, 1), k('rough1', 0.50, 0)]);
        const wrapD = KT.track([k(D, 0, 1), k(D, 0.10, 0)]);
        const roughTemp = KT.track([[0, 1240], k('extract', 0.64, 1230), k('rough1', 0, 1190), k('rough1', 1, 1140), k('rough2', 1, 1060), k('coil', 0.5, 1010)]);

        const LINGER = 4.5;                         // 板が抜けた後に湯気が残る時間（秒）
        /** 粗バーが占める範囲 [x0, x1, パス]。無い時は null */
        const barAt = function (t) {
            if (t < SWAP) return null;
            if (t < TF0) { const s = roughState(t); return [s.segs[0][0], s.segs[s.segs.length - 1][1], s.pass]; }
            return null;
        };
        /** 直前まで a〜b に鋼があった時に残る水煙の強さ（0〜1）。mill を渡すと、その圧延機のパスだけを数える */
        const linger = function (tau, a, b, mill) {
            for (let d = 0.25; d < LINGER; d += 0.25) {
                const t = tau - d;
                let s = barAt(t);
                if (t >= TF0) { const x = posAt(qOf(t, 0) - VF); s = x < S[0] ? [x, S[0], null] : null; }
                if (s && s[1] > a && s[0] < b && (mill === undefined || (s[2] && s[2].mill === mill))) return 0.85 * (1 - d / LINGER);
            }
            return 0;
        };

        /** 1周の時刻 tau、周回番号 cyc の姿勢。prev は直前の時刻（回転量の計算に使う） */
        function pose(tau, cyc, prev) {
            const m = model;
            const f = m.furnace;
            const dc = cyc % 2 ? 1 : 0;
            const clock = tau + cyc * C;
            const E = ev[dc];

            // --- ヤード・クレーン ---
            const c = crane(tau);
            const grab = at('charge', 0.15);
            const put = at('charge', 0.44);
            const grab2 = at('rough1', 0.49);
            const put2 = at('rough2', 0.08);
            const holding = (tau >= grab && tau < put) || (tau >= grab2 && tau < put2);
            f.setCrane(L.YARD.x, c[0], c[1], tongs(tau), holding);
            if (tau < grab || tau >= put2) f.pileSlab.set(L.YARD.x - HL, L.YARD.x + HL, PY, L.SLAB_T, L.SLAB_W, PZ); else f.pileSlab.hide();
            f.setCarrier(carrier(tau), tau < grab2);

            // --- 加熱炉 ---
            const lift = wbLift(tau);
            const beamUp = Math.max(0, -0.10 + 0.18 * lift);
            f.setBeam(lift, wbAdv(tau));
            f.setPusher(pusher(tau));
            f.setDoor(0, door0(tau));
            f.setDoor(1, door1(tau));
            const tip = exTip(tau);
            const el = exLift(tau);
            f.setExtractor(tip, el);
            const adv = wbStep(tau);
            for (let i = 0; i < F.n; i++) {
                const id = (((cyc - i) % F.n) + F.n) % F.n;       // 位置 i にいるスラブの番号
                if (i === 0) {
                    if (tau < put) { f.setFurnaceSlab(id, null); continue; }
                    const pz = Math.max(L.CHARGE_Z, pusher(tau) + HW);
                    const z = tau < at('extract', 0) ? pz : F.firstZ;
                    f.setFurnaceSlab(id, { x: chargeX(tau), z: z + F.pitch * adv, lift: beamUp, temp: z < F.z0 ? 20 : undefined });
                } else if (i === F.n - 1) {
                    if (tau >= SWAP) { if (tau < put || id !== ((cyc % F.n) + F.n) % F.n) f.setFurnaceSlab(id, null); continue; }
                    const z = tau >= at('extract', 0.31) ? tip + 0.72 : LASTZ;
                    f.setFurnaceSlab(id, { z: z, lift: Math.max(0, el - 0.025), temp: z > LASTZ + 0.01 ? 1236 : undefined });
                } else f.setFurnaceSlab(id, { z: F.firstZ + F.pitch * (i + adv), lift: beamUp });
            }
            f.flames.visible = true;

            // --- 圧延材 ---
            const fin = tau >= TF0;
            const q = fin ? qOf(tau, dc) : Q0;
            const headX = posAt(q);
            const tailA = q - VF;
            const tailX = posAt(tailA);
            let segs = [];
            let rs = null;
            if (tau >= SWAP && !fin) { rs = roughState(tau); segs = rs.segs; } else if (fin && tailX < S[0]) {
                const nose = tau < E.cut ? CROP : 0;
                segs = [[tailX, Math.min(S[0], headX + nose), H0]];
            }
            const temp = roughTemp(tau);
            [0, 1].forEach(function (i) {
                const s = segs[i];
                // 圧延を重ねるほど、先端・尾端の中央が伸びて舌形になる。ロールにかんでいる側と、切断した後の先端は真っすぐ
                const n = s ? 0.34 * (1 - s[2] / L.SLAB_T) : 0;
                if (s) m.setBar(i, s[0], s[1], s[2], temp, i === 0 ? n : 0, i === segs.length - 1 && !(fin && tau >= E.cut) ? n : 0); else m.hideBar(i);
            });
            // 板の光（粗バーと、仕上圧延機から冷却テーブルまでの帯鋼）
            const lit = segs.map(function (s) { return [s[0], s[1], temp]; });
            if (fin && headX > S[0] && tailX < S[6] + 40) lit.push([Math.max(S[0], tailX), Math.min(headX, S[6] + 14), 960]);
            m.setGlow(lit);
            const x0 = segs.length ? segs[0][0] : 0;
            const x1 = segs.length ? segs[segs.length - 1][1] : 0;
            const slabZ = tau < SWAP ? (tau >= at('extract', 0.31) ? tip + 0.72 : LASTZ) : 0;      // 降ろす前は、抽出機の腕の先
            if (fin) m.setStock(NaN); else m.setStock(tau < SWAP ? F.x : (x0 + x1) / 2, T + L.SLAB_T / 2, slabZ);
            const over = function (a, b) { return segs.length > 0 && x1 > a && x0 < b; };

            // --- 粗圧延機 ---
            const r = m.rough;
            const p = rs && rs.pass;
            const next = passes.filter(function (o) { return tau < o.t1; });
            const gapOf = function (mill) {
                // 圧延が終わったら、次のパスの板厚へ移る
                let from = mill ? L.PASSES.r2[2] : L.PASSES.r1[2];
                let val = from;
                passes.forEach(function (o, i) {
                    if (o.mill !== mill) return;
                    const start = i === 0 || passes[i - 1].mill !== mill ? o.t0 - 3.0 : passes[i - 1].t1 - 0.1;
                    val = val + (o.hOut - val) * ramp(tau, start, start + 0.55);
                });
                return val;
            };
            r.r1.setGap(SH(gapOf(0)) + (tau > passes[2].t1 ? 0.10 * ramp(tau, passes[2].t1, passes[2].t1 + 1) * (1 - ramp(tau, C - 2, C)) : 0));
            r.r2.setGap(SH(gapOf(1)));
            const edge = function (e, x) {
                const near = segs.length ? Math.max(0, x0 - x - 0.6, x - x1 - 0.6) : 9;
                const fwd = !p || p.dir > 0;
                e.setOpen(fwd ? 0.10 * clamp01(near / 1.4) : 0.10);
            };
            edge(r.e1, L.E1_X);
            edge(r.e2, L.E2_X);
            [L.E1_X - 3.0, L.R1_X + 3.6, L.E2_X - 3.0, L.R2_X + 3.6].forEach(function (x, i) {
                const near = segs.length ? Math.max(0, x0 - x - 1.7, x - x1 - 1.7) : 9;
                r.guides[i].setOpen(0.02 + 0.22 * clamp01(near / 2.0));
            });
            const on1 = over(L.R1_X - 0.8, L.R1_X + 0.8) && Boolean(p) && p.mill === 0;
            const on2 = over(L.R2_X - 0.8, L.R2_X + 0.8) && Boolean(p) && p.mill === 1;
            r.jets[0].visible = on1;
            r.jets[1].visible = on2;
            r.steam[0].set(on1 ? 1 : linger(tau, L.R1_X - 0.8, L.R1_X + 0.8, 0), clock);
            r.steam[1].set(on2 ? 1 : linger(tau, L.R2_X - 0.8, L.R2_X + 0.8, 1), clock);
            r.hsb.set(tau >= SWAP && !fin && over(L.HSB_X - 1.3, L.HSB_X + 1.3), clock, linger(tau, L.HSB_X - 1.3, L.HSB_X + 1.3));

            // --- 仕上圧延機 ---
            const n = m.finish;
            n.setCropShear(clamp01(0.5 + (tau - E.cut) / 0.9));
            const cp = cropDrop(tau, E.cut);
            const cropEnd = at('coil', 0.45);
            if (cp && tau < cropEnd) n.crop.set(cp[0] - CROP / 2, cp[0] + CROP / 2, cp[1], SH(H0), L.SLAB_W, 0, 0, 0.34 * (1 - H0 / L.SLAB_T)); else n.crop.hide();
            n.crop.setTemp(1020 - 700 * clamp01((tau - E.cut) / 14));
            n.fsb.set(fin && over(L.FSB_X - 1.1, L.FSB_X + 1.1), clock, linger(tau, L.FSB_X - 1.1, L.FSB_X + 1.1));
            const inStand = S.map(function (x, i) { return fin && q > cum[i] && tailA < cum[i]; });
            n.stands.forEach(function (st, i) { st.setGap(SH(HF[i])); n.sprays[i].visible = inStand[i]; n.steam[i].set(inStand[i] ? 1 : (fin && tau > E.leave[i] ? 1 - ramp(tau, E.leave[i], E.leave[i] + LINGER) : 0), clock); });
            for (let i = 0; i < 6; i++) {
                const span = cum[i + 1] - cum[i];
                const b = fin ? clamp01((q - cum[i]) / span) : 0;
                const a = fin ? clamp01((tailA - cum[i]) / span) : 0;
                m.setGapStrip(i, a, b, ramp(tau, E.loopUp[i] + 0.10, E.loopUp[i] + 0.75) * (1 - ramp(tau, E.loopDown[i] - 0.80, E.loopDown[i] - 0.15)));
            }

            // --- 冷却テーブル・巻取機 ---
            const o = m.coiler;
            const px = L.DC_X[dc] + L.PINCH_DX;
            m.setRunout(fin ? Math.max(S[6], tailX) : 0, fin ? headX : 0, px);
            const wet = fin && headX > L.ROT[0] && tailX < L.ROT[1];
            o.setCooling(Math.max(tailX, 0), Math.min(headX, px), wet);
            // 湯気は、板が通り過ぎた後もしばらく低く残る（尾端より LINGER 秒遅れて引く）
            const steamTail = fin ? posAt(qOf(Math.max(TF0, tau - LINGER), dc) - VF) : 0;
            const foggy = fin && headX > L.ROT[0] && steamTail < L.ROT[1];
            o.rotSteam.forEach(function (s) { s.set(foggy ? 1 : 0, clock, steamTail, Math.min(headX, px)); });
            let coilR = 0;
            const dl = fin ? (q - pinchA[dc]) / HF[6] : -1;               // ピンチロールを過ぎた長さ
            const wound = clamp01((q - pinchA[dc] - NOSE * HF[6]) / VF) * VF;
            if (wound > 0) coilR = Math.sqrt(RM * RM + wound / Math.PI);
            const cz = carZ(tau);
            const cy = carY(tau);
            o.dcs.forEach(function (u, i) {
                const use = i === dc;
                const got = use && tau >= at(D, 0.24);
                const placed = use && tau >= PLACED;
                u.setCoil(use && fin && !placed ? coilR : 0, got ? cy : L.DC_Y, got ? cz : 0);
                u.setPinch(use ? 1 - ramp(tau, E.head - 0.9, E.head) + ramp(tau, E.tail, E.tail + 0.8) : 1);
                u.setGate(use ? ramp(tau, E.head - 2.4, E.head - 1.2) * (1 - ramp(tau, E.tail + 0.4, E.tail + 1.6)) : 0);
                const tailIn = use ? clamp01((q - pinchA[dc] - VF) / (NOSE * HF[6])) : 0;
                u.setStrip(coilR, use ? clamp01(dl / NOSE) : 0, tailIn);
                // 巻付けロール：先端が巻き付くまで抱き、尾端が来る前にもう一度押さえる
                const hug = use ? ramp(tau, E.head - 2.2, E.head - 0.8) * (1 - ramp(tau, E.wrap + 1.0, E.wrap + 2.2)) + ramp(tau, E.tail - 1.6, E.tail - 0.4) * wrapD(tau) : 0;
                u.setWrapper(hug, coilR);
                u.setSupport(use ? support(tau) : 0);
                u.mandrel.setExpand(use ? 1 - ramp(tau, at(D, 0.24), at(D, 0.29)) + ramp(tau, at(D, 0.60), at(D, 0.70)) : 1);
                u.car.setZ(use ? cz : HOMEZ);
                u.car.setForCoil(use ? cy : LOWC, RC);
                u.steam.set(use && tau > E.head && tau < at(D, 0.3) ? 1 : 0, clock);
            });
            // コンベヤ上のコイル（番号は周回番号。1周で3区画進む）
            const a = conv(tau);
            o.setConveyor(a);
            const list = [NaN, NaN, NaN, NaN];
            const slot = function (e) { return e % 2 ? 2 : 0; };
            for (let j = 0; j < 4; j++) {
                const e = cyc - j;
                const idx = ((e % 4) + 4) % 4;
                if (j === 0) { if (tau >= PLACED) list[idx] = slot(Math.abs(e)); } else list[idx] = slot(Math.abs(e)) + 3 * (j - 1) + a;
            }
            o.setConveyorCoils(list);
            o.setBinder(dc ? bindEven(tau) : bindOdd(tau));

            // --- 回転（進んだ距離の差から求める） ---
            if (prev !== null && tau > prev) {
                const slabX = function (t) { return t >= at('charge', 0.44) ? chargeX(t) : L.YARD.x; };
                f.chargeTable.roll(slabX(tau) - slabX(prev));
                let dL = 0;
                let dR = 0;
                if (!fin && tau >= SWAP) {
                    const b0 = roughState(Math.max(SWAP, prev)).segs;
                    dL = x0 - b0[0][0];
                    dR = x1 - b0[b0.length - 1][1];
                } else if (fin) dL = dR = tailX < S[0] ? tailX - posAt(qOf(Math.max(TF0, prev), dc) - VF) : 0;
                r.tables[0].roll(dL);
                r.tables[1].roll(dL);
                r.tables[2].roll(p && p.mill === 0 ? dR : dL);
                r.tables[3].roll(dR);
                r.feed[0].roll(dL);
                r.feed[1].roll(dL);
                n.tables.forEach(function (t) { t.roll(fin ? dR : 0); });
                if (p && tau <= p.t1) {
                    const du = (uOf(p, tau) - uOf(p, Math.max(p.t0, prev))) * p.dir;
                    (p.mill ? r.r2 : r.r1).roll(du);
                    (p.mill ? r.e2 : r.e1).roll(du * p.hOut / p.hIn);
                }
                if (fin && prev >= TF0) {
                    const dq = q - qOf(prev, dc);
                    n.stands.forEach(function (st, i) { st.roll(dq / HF[i]); });
                    const dv = dq / HF[6];
                    o.tables.forEach(function (t) { t.roll(dv); });
                    o.dcs[dc].roll(dv, tau > E.head - 2.2);
                }
            }
            return { q: q, fin: fin, coilR: coilR, segs: segs, pass: p, rs: rs, dc: dc, inStand: inStand, temp: temp, next: next.length };
        }

        // ------------------------------------------------------------
        // ロール組替
        // ------------------------------------------------------------
        function rollChange(step, t) {
            const n = model.finish;
            const q = { ext: 0, shift: 0, oldOn: 'none', newOn: 'table' };
            let gap = 1;
            let mill = true;
            let text;
            if (step.type === 'rc_open') {
                gap = ramp(t, 0.15, 0.9);
                text = '仕上圧延機 F1〜F7 を停止し、圧下を開放';
            } else if (step.type === 'rc_extract') {
                q.ext = ramp(t, 0.06, 0.40) - ramp(t, 0.50, 0.94);
                if (t >= 0.46) { mill = false; q.oldOn = t < 0.95 ? 'head' : 'table'; }
                text = 'プッシュプラーが前進し、使用済みワークロールを軸受箱ごと引き抜く';
            } else {
                q.oldOn = 'table';
                q.shift = ramp(t, 0.02, 0.16);
                q.ext = ramp(t, 0.18, 0.50) - ramp(t, 0.56, 0.82);
                mill = t >= 0.53;
                q.newOn = t < 0.18 ? 'table' : (t < 0.53 ? 'head' : 'none');
                gap = 1 - ramp(t, 0.82, 0.99);
                text = 'テーブルを横へ送って新しいロールを芯合せ → 押込み → 圧下を戻す';
            }
            n.setRollChanger(q);
            n.stands.forEach(function (s, i) { s.setGap(SH(HF[i]) + 0.05 * gap); s.setWorkRollsVisible(mill); n.sprays[i].visible = false; n.steam[i].set(0, 0); });
            return text;
        }

        const TEXT = {
            charge: 'スラブトングのクレーンが山の最上段を装入テーブルへ → プッシャーで加熱炉へ装入',
            extract: '1200℃に加熱したスラブを抽出機で取り出し → 高圧水で酸化膜を除去',
            thread: 'クロップシャーで先端を切り落とし → デスケーリング → 仕上圧延機 F1〜F7 が順に板をかみ込む',
            coil: '仕上圧延機 F1〜F7 が同時に圧下 → 水冷 → 地下巻取機で巻き取り',
            deliver: 'コイルカーで抜き出し → コンベヤへ → 結束・マーキング'
        };

        function apply(st, step, t, dt) {
            const tel = st.telemetry;
            const rc = st.mode === 'roll_change';
            const back = rc ? st.resume : null;
            const tau = rc ? TL.start[back.index] + back.elapsed : TL.time(st.stepIndex, t);
            const r = pose(tau, st.cycleCount, rc || !(dt > 0) ? null : Math.max(0, tau - dt));
            if (rc) tel.directionText = rollChange(step, t);
            else {
                model.finish.setRollChanger({ ext: 0, shift: 0, oldOn: 'none', newOn: 'table' });
                model.finish.stands.forEach(function (s) { s.setWorkRollsVisible(true); });
                const i = r.rs && r.rs.index;
                tel.directionText = TEXT[step.type] || (!r.pass ? 'スラブを粗圧延機 R1 へ送り込み' : '粗圧延機 R' + (r.pass.mill + 1) + ' ' + (i % 3 + 1) + 'パス目（' + (r.pass.dir > 0 ? '仕上側へ' : '炉側へ戻す') + '） ' + Math.round(r.pass.hIn * 1000) + ' → ' + Math.round(r.pass.hOut * 1000) + ' mm');
            }
            // 運転モニタの数値
            const run = !rc && r.fin && r.inStand.some(Boolean);
            const moving = !rc && r.fin && tau < TF1;
            const e = 0.05;
            const v = moving ? (qOf(tau + e, r.dc) - qOf(tau - e, r.dc)) / (2 * e) / HF[6] : (!rc && r.rs && r.rs.rolling ? Math.abs(uOf(r.pass, tau + e) - uOf(r.pass, tau - e)) / (2 * e) : 0);
            const active = !rc && Boolean(run || (r.rs && r.rs.bite));
            tel.lineSpeedMpm = Math.round(v * 60);
            tel.hInMm = run ? H0 * 1000 : (r.pass ? r.pass.hIn * 1000 : L.SLAB_T * 1000);
            tel.hOutMm = run ? HF[6] * 1000 : (r.pass ? r.pass.hOut * 1000 : L.SLAB_T * 1000);
            tel.reductionPct = Math.round((1 - tel.hOutMm / tel.hInMm) * 1000) / 10;
            tel.rollingForceKn = active ? (run ? 17500 : 21000 + 1500 * (r.rs.index % 3)) : 0;
            tel.furnaceTempC = 1250;
            tel.barTempC = tau >= SWAP && r.segs.length ? Math.round(r.temp) : 0;
            tel.finishTempC = run && r.q > cum[6] ? 880 : 0;
            tel.coilTempC = r.coilR > 0 ? 600 : 0;
            tel.coolantLpm = run && r.q > cum[6] ? 95000 : (active ? 28000 : 0);
            const dia = r.coilR > RM ? Math.round(r.coilR * 2000) : 0;
            tel.dc1DiaMm = r.dc === 0 ? dia : 0;
            tel.dc2DiaMm = r.dc === 1 ? dia : 0;
        }

        /** 組替を始める位置。仕上圧延機に鋼がある間は、巻き終わってから組み替える */
        function holdPoint(index, elapsed) {
            const type = steps[index].type;
            if (type === 'thread' || type === 'coil') return { index: steps.findIndex(function (s) { return s.type === 'deliver'; }), elapsed: 0 };
            return { index: index, elapsed: elapsed };
        }

        return { apply: apply, holdPoint: holdPoint, total: C, state: { passes: passes, events: ev, qOf: qOf, posAt: posAt, areaAt: areaAt, volume: VF } };
    }

    /** 単独操作 */
    function hsmManual(model) {
        return function (ov) {
            const Z = global.ZRM;
            const L = Z.HSM_LAYOUT;
            const F = L.FURNACE;
            const f = model.furnace;
            const n = model.finish;
            const o = model.coiler;
            const mix = function (a, b, k) { return a + (b - a) * k; };
            const crane = function () { f.setCrane(L.YARD.x, mix(4.2, f.pileTopY, ov('slabCraneDown', 0)), mix(L.CHARGE_Z, f.carrierPos[2], ov('slabCraneZ', 0.38)), ov('slabTongs', 1), false); };
            const beam = function () { f.setBeam(ov('beamLift', 0), ov('beamAdv', 0)); };
            const ex = function () { f.setExtractor(mix(1.6, F.firstZ + F.pitch * (F.n - 1) - 0.72, ov('extractorPos', 0)), 0.14 * ov('extractorLift', 0)); };
            const car = function () {
                const r = o.coilR;
                const low = -2.02 + r / Math.cos(Z.SADDLE_ANGLE);
                // 巻取機の下では、コイル芯の高さまでしか上げない
                const z = mix(0, L.CONVEYOR_Z, ov('dcCarPos', 0.46));
                const top = z < 3.2 ? L.DC_Y : L.CONVEYOR_CY + 0.13;
                o.dcs.forEach(function (d) { d.car.setZ(z); d.car.setForCoil(mix(low, top, ov('dcCarLift', 0)), r); });
            };
            const changer = function () { n.setRollChanger({ ext: 0, shift: ov('hsmRcShift', 0), oldOn: 'none', newOn: 'table' }); };
            return {
                slabCraneDown: crane, slabCraneZ: crane, slabTongs: crane,
                pusherPos: function (v) { f.setPusher(mix(L.CHARGE_Z - 0.78, F.firstZ - 0.62, v)); if (v > 0.1) f.setDoor(0, 1); },
                chargeDoor: function (v) { f.setDoor(0, ov('pusherPos', 0) > 0.1 ? 1 : v); },
                dischargeDoor: function (v) { f.setDoor(1, ov('extractorPos', 0) > 0.1 ? 1 : v); },
                beamLift: beam, beamAdv: beam,
                extractorPos: function (v) { if (v > 0.1) f.setDoor(1, 1); ex(); }, extractorLift: ex,
                e1Open: function (v) { model.rough.e1.setOpen(0.10 * v); },
                e2Open: function (v) { model.rough.e2.setOpen(0.10 * v); },
                r1Gap: function (v) { model.rough.r1.setGap(0.32 * v); },
                r2Gap: function (v) { model.rough.r2.setGap(0.20 * v); },
                sideGuideOpen: function (v) { model.rough.guides.forEach(function (g) { g.setOpen(0.02 + 0.30 * v); }); },
                descaler1On: function (v) { model.rough.hsb.set(v >= 0.5, 1); },
                descaler2On: function (v) { n.fsb.set(v >= 0.5, 1); },
                cropShearCut: function (v) { n.setCropShear(v); },
                finishGap: function (v) { n.stands.forEach(function (s, i) { s.setGap(L.PASSES.f[i] + 0.06 * v); }); },
                looperLift: function (v) { for (let i = 0; i < 6; i++) n.setLooper(i, v); },
                hsmRcShift: changer,
                laminarOn: function (v) { o.setCooling(L.ROT[0], L.ROT[0] + (L.ROT[1] - L.ROT[0]) * v, v > 0.02); },
                dcPinchOpen: function (v) { o.dcs.forEach(function (d) { d.setPinch(v); }); },
                dcGateOpen: function (v) { o.dcs.forEach(function (d) { d.setGate(v); }); },
                dcWrapper: function (v) { o.dcs.forEach(function (d) { d.setWrapper(v, d.coil.getRadius()); }); },
                dcSupportOpen: function (v) { o.dcs.forEach(function (d) { d.setSupport(v); }); },
                dcCarPos: car, dcCarLift: car,
                binderDown: function (v) { o.setBinder(v); }
            };
        };
    }

    global.ZRM.createHsmSequence = createHsmSequence;
    global.ZRM.createHsmEngine = function (model) {
        const Z = global.ZRM;
        return Z.createHotLineEngine({
            buildSteps: Z.buildHsmFlowSteps, buildRcSteps: Z.buildHsmRollChangeSteps, sequence: createHsmSequence(model, Z.buildHsmFlowSteps), manual: hsmManual(model),
            onRollChangeCount: function (n) { model.finish.setMirrored(n % 2 === 1); }
        });
    };
})(window);
