/**
 * V6 PLTCM 共通部品・地下ルーパー・2F酸洗・トリマー ビルダー
 * ・床／入側ユニット（別ファイル）を組み立てたうえで、#1ブライドル以降の処理部を構築する
 * ・帯鋼はロールの接線と巻付き円弧で計算した連続リボン（ルーパーは台車位置に応じて毎回再計算）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function buildPltcmEntryAndPickling(root, mats, ctx) {
        const Z = global.ZRM;
        const L = Z.PLTCM_LAYOUT;
        const makeBox = Z.makeBox;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const makeCylinderBetween = Z.makeCylinderBetween;
        const makeIBeam = Z.makeIBeam;
        const tag = Z.tagEquipment;
        const P = Z.stripPoint;
        const RL = Z.stripRoll;
        const processRolls = ctx.processRolls;
        const HT = 0.007;                       // 帯鋼の半厚（表示用）

        // 共用機械（ブライドル・運転室・排気ファンなど）は lineUnitsKit.js にまとめてある
        const U = Z.createLineUnits(root, mats, ctx);
        ctx.units = U;
        const buildBridleUnit = U.buildBridleUnit;
        const buildOperatorPulpit = U.buildOperatorPulpit;
        const buildSteamEmitter = U.buildSteamEmitter;
        const buildFumeFanUnit = U.buildFumeFanUnit;

        // ============================================================
        // 建屋床 → 入側ユニット
        // ============================================================
        Z.buildPltcmFloor(root, mats, ctx);
        const eu = Z.buildPltcmEntryUnits(root, mats, ctx);

        // ============================================================
        // 方向転換ロール（帯鋼がロール表面に沿って90度曲がる）
        // ============================================================
        const CR = 0.24;
        const C = CR + HT;
        const cornerG = new THREE.Group();
        const cornerF = new THREE.Group();
        /** kind: 'rd'右→下 / 'ur'上→右。x: 縦の帯鋼位置、y: 横の帯鋼位置 */
        function corner(kind, x, y, floorY) {
            const cx = kind === 'rd' ? x - C : x + C;
            const r = Z.addLineRoll(cornerG, cornerF, mats, cx, y - C, CR, { len: 1.44, bearingZ: 0.86 });
            processRolls.push({ mesh: r, radius: CR });
            [-0.86, 0.86].forEach(function (z) {
                const h = y - C - 0.14 - floorY;
                cornerF.add(box(0.26, Math.max(0.08, h), 0.12, mats.industrialGreenSteel, cx, floorY + Math.max(0.08, h) / 2, z), box(0.44, 0.05, 0.30, mats.darkSteel, cx, floorY + 0.025, z));
            });
            return RL(cx, y - C, C, -1);
        }

        // ============================================================
        // 地下横ルーパー（pltcmLooperBuilder.js）
        // ============================================================
        const buildLooper = function (key, id) { return Z.buildPltcmLooper(root, mats, ctx, key, id); };
        const looperEntry = buildLooper('entry', 'pltcm_looper_entry');
        const looperMid = buildLooper('mid', 'pltcm_looper_mid');
        const looperPreTcm = buildLooper('pre', 'pltcm_looper_pre_tcm');
        [looperEntry, looperMid, looperPreTcm].forEach(function (l) { l.setPos(0.5); });

        // ============================================================
        // ブライドル・テンションレベラー
        // ============================================================
        const DY = L.DECK_PASS_Y;
        const DF = 3.85;
        const BX = L.BRIDLES;
        const br1 = buildBridleUnit(BX[0], L.WELD_Y, 0, 'pltcm_bridle1');
        const br2 = buildBridleUnit(BX[1], DY, DF, 'pltcm_bridle2');
        const br3 = buildBridleUnit(BX[2], DY, DF, 'pltcm_bridle3');
        const br4 = buildBridleUnit(BX[3], DY, DF, 'pltcm_bridle4');
        const br5 = buildBridleUnit(BX[4], DY, DF, 'pltcm_bridle5');
        const TLR = 0.075;
        const TLY = TLR + HT;                   // 板に触れる時の、ロール中心とパスラインの距離
        const tlRolls = [[-0.62, -TLY, TLR, false], [-0.38, TLY, TLR, true], [-0.14, -TLY, TLR, false], [0.10, TLY, TLR, true], [0.34, -TLY, TLR, false], [0.58, TLY, TLR, true]];
        const leveler = U.buildLeveler(L.LEVELER_X, DY, DF, 'pltcm_tension_leveler', undefined, { kx: 0.86, registry: processRolls, movable: true, rolls: tlRolls });

        // ============================================================
        // 2F 酸洗槽（浅型・3槽）・リンス槽・熱風ドライヤー
        // ============================================================
        const pk = new THREE.Group();
        const TL = L.TANK_LEN;
        function squeegee(x) {
            [[-0.137, false], [0.137, true]].forEach(function (r) {
                const m = zroll(0.13, 1.46, mats.rubberBelt, x, DY + r[0], 0, 24);
                pk.add(m);
                processRolls.push({ mesh: m, radius: 0.13, inverted: r[1] });
            });
        }
        const pf = new THREE.Group();
        function squeegeeFrame(x) {
            [-0.90, 0.90].forEach(function (z) {
                pf.add(box(0.24, 1.35, 0.14, mats.frpTank, x, DF + 0.70, z), post(0.055, 0.26, mats.safetyOrange, x, DF + 1.50, z, 18), post(0.03, 0.16, mats.galvSteel, x, DF + 1.32, z, 12));
                pf.add(box(0.15, 0.36, 0.17, mats.darkSteel, x, DY, z * 0.985));
            });
        }
        function tank(cx, len, lids, no) {
            // 樹脂ライニング槽・外周補強リブ・フランジ縁
            pf.add(box(len, 0.72, 1.92, mats.industrialGreenSteel, cx, DF + 0.42, 0), box(len + 0.06, 0.07, 2.06, mats.frpTank, cx, DF + 0.79, 0));
            const nr = Math.round(len / 0.75);
            for (let i = 0; i <= nr; i++) [-1, 1].forEach(function (s) { pf.add(box(0.05, 0.68, 0.07, mats.industrialGreenSteel, cx - len / 2 + 0.05 + (len - 0.1) / nr * i, DF + 0.42, s * 0.99)); });
            // 分割蓋（駆動側ヒンジ＋油圧開閉アーム）
            const lw = len / lids;
            for (let k = 0; k < lids; k++) {
                const lx = cx - len / 2 + lw * (k + 0.5);
                pf.add(Z.makePlate([[-0.98, 0], [0.98, 0], [0.80, 0.24], [-0.80, 0.24]], lw - 0.06, mats.frpTank, 0, 0, 0));
                const lid = pf.children[pf.children.length - 1];
                lid.rotation.y = Math.PI / 2;
                lid.position.set(lx, DF + 0.83, 0);
                pf.add(box(0.05, 0.05, 1.5, mats.galvSteel, lx - lw * 0.30, DF + 1.09, 0), box(0.05, 0.05, 1.5, mats.galvSteel, lx + lw * 0.30, DF + 1.09, 0));
                [-0.30, 0.30].forEach(function (q) {
                    const ax = lx + lw * q;
                    pf.add(box(0.16, 0.62, 0.16, mats.frameTeal, ax, DF + 0.60, -1.20));
                    pf.add(makeCylinderBetween([ax, DF + 0.92, -1.20], [ax, DF + 1.22, -0.62], 0.045, mats.frameTeal, 12), makeCylinderBetween([ax, DF + 1.22, -0.62], [ax, DF + 1.12, 0.35], 0.045, mats.frameTeal, 12));
                    pf.add(makeCylinderBetween([ax + 0.10, DF + 0.35, -1.22], [ax + 0.10, DF + 0.95, -1.02], 0.045, mats.safetyOrange, 14), makeCylinderBetween([ax + 0.10, DF + 0.95, -1.02], [ax + 0.10, DF + 1.16, -0.92], 0.022, mats.workRoll, 10));
                });
                pf.add(zroll(0.045, 0.02, mats.galvSteel, lx, DF + 0.92, 0.985, 18));
            }
            // 循環酸ヘッダー（操作側）・枝管・弁・圧力計
            const hy = DF + 0.42;
            pf.add(xroll(0.085, len - 0.5, mats.acidPipe, cx, hy, 1.30, 20));
            [-1, 1].forEach(function (s) {
                pf.add(xroll(0.13, 0.03, mats.galvSteel, cx + s * (len / 2 - 0.27), hy, 1.30, 20));
                const nz = cx + s * len * 0.28;
                pf.add(makeCylinderBetween([nz, hy, 1.30], [nz, hy + 0.12, 0.98], 0.05, mats.acidPipe, 14));
                const v = Z.makeValveAssembly(0.62, mats.acidPipe, mats.ledRed);
                v.position.set(nz, hy + 0.05, 1.30);
                pf.add(v);
            });
            const pg = Z.makePressureGauge(0.075, mats);
            pg.position.set(cx, hy + 0.22, 1.32);
            pf.add(pg);
            pf.add(box(0.62, 0.26, 0.015, Z.makeSignMaterial([no], '#f4f6f8', '#1f3a5a', 0.62, 0.26), cx, DF + 0.42, 1.035));
        }
        L.TANK_X.forEach(function (x, i) { tank(x, TL, 2, 'No.' + (i + 1) + ' 酸洗槽'); });
        tank(L.RINSE_X, 2.9, 1, 'リンス槽');
        const sq = [L.TANK_X[0] - TL / 2 - 0.20, L.TANK_X[0] + TL / 2 + 0.20, L.TANK_X[1] + TL / 2 + 0.20, L.TANK_X[2] + TL / 2 + 0.20, L.RINSE_X + 1.45 + 0.22];
        sq.forEach(function (x) { squeegeeFrame(x); });
        // 熱風ドライヤー（断熱箱・上下ノズル箱・送気フード）
        const dx = L.DRYER_X;
        [-1, 1].forEach(function (s) {
            pf.add(box(1.70, 0.44, 1.86, mats.safetyOrange, dx, DY + s * 0.36, 0));
            pf.add(box(1.74, 0.05, 1.90, mats.galvSteel, dx, DY + s * 0.60, 0));
            pf.add(box(1.60, 0.10, 0.14, mats.darkSteel, dx, DY, s * 0.88));
        });
        pf.add(Z.makePlate([[-0.62, 0], [0.62, 0], [0.24, 0.34], [-0.24, 0.34]], 1.2, mats.safetyOrange, dx, DY + 0.62, 0));
        [-0.75, 0.75].forEach(function (d) { [-0.85, 0.85].forEach(function (z) { pf.add(box(0.12, 0.30, 0.12, mats.darkSteel, dx + d, DF + 0.10, z)); }); });
        Z.compactGroup(pf);
        pk.add(pf);
        sq.forEach(squeegee);
        tag(pk, 'pltcm_pickling');
        root.add(pk);

        const picklingSteam = buildSteamEmitter(-4.0, 19.5, 5.30, 0, 12);
        const fanX = 8.0;
        const picklingFumeFan = buildFumeFanUnit({
            x0: L.TANK_X[0] - 2.4, x1: L.DRYER_X + 0.4, y: 6.35, z: -1.75, fanX: fanX, id: 'pltcm_pickling_fume',
            branches: L.TANK_X.concat([L.RINSE_X]).map(function (x) { return [x + 0.9, DF + 1.02, -0.45]; }),
            out: [[fanX + 0.44, 8.75, -1.75], [fanX + 0.44, 8.75, -10.2], [fanX + 0.44, 6.6, -10.2]]
        });
        // 排気ヘッダーの支持架構
        const hs = new THREE.Group();
        [-2.6, 1.6, 7.9, 14.2, 18.9].forEach(function (x) {
            hs.add(box(0.14, 6.0 - DF, 0.14, mats.structureSteel, x, (6.0 + DF) / 2, -2.30), box(0.12, 0.12, 0.95, mats.structureSteel, x, 5.94, -1.88));
        });
        hs.add(box(0.12, 0.9, 0.12, mats.structureSteel, fanX - 1.0, 6.45, -2.40), box(0.12, 0.9, 0.12, mats.structureSteel, fanX + 1.0, 6.45, -2.40));
        Z.finishDetail(root, hs, 'pltcm_pickling_fume');

        // ============================================================
        // ノッチャー・サイドトリマー
        // ============================================================
        const nx = L.NOTCHER_X;
        const nt = new THREE.Group();
        const punches = [];
        nt.add(box(1.30, 0.10, 2.45, mats.darkSteel, nx, DF + 0.05, 0));
        [-1, 1].forEach(function (s) {
            nt.add(box(0.90, 0.06, 0.86, mats.galvSteel, nx, DF + 0.13, s * 0.74));
            // 板端を挟むC形フレーム（板幅方向へスライド）
            const unit = new THREE.Group();
            const uf = new THREE.Group();
            const c = Z.makePlate([[0.98, -0.62], [0.98, 0.82], [0.40, 0.82], [0.40, 0.30], [0.72, 0.18], [0.72, -0.12], [0.40, -0.20], [0.40, -0.62]], 0.52, mats.frameBlue, 0, 0, 0);
            c.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
            c.position.set(nx, DY + 0.06, 0);
            uf.add(c);
            uf.add(post(0.10, 0.44, mats.safetyOrange, nx, DY + 1.08, s * 0.60, 24), post(0.12, 0.05, mats.darkSteel, nx, DY + 0.90, s * 0.60, 24));
            uf.add(post(0.10, 0.10, mats.brass, nx, DY - 0.085, s * 0.60, 24), box(0.16, 0.12, 0.30, mats.safetyOrange, nx + 0.34, DY + 0.55, s * 1.12));
            Z.compactGroup(uf);
            const punch = post(0.075, 0.24, mats.chromeRoll, nx, DY + 0.21, s * 0.60, 24);
            unit.add(uf, punch);
            nt.add(unit);
            punches.push({ g: unit, m: punch, s: s });
        });
        [-0.52, 0.52].forEach(function (d) {
            const m = zroll(0.085, 1.40, mats.chromeRoll, nx + d, DY - 0.093, 0, 20);
            nt.add(m);
            processRolls.push({ mesh: m, radius: 0.085 });
            [-0.78, 0.78].forEach(function (z) { nt.add(box(0.12, DY - 0.05 - DF, 0.08, mats.frameBlue, nx + d, (DY - 0.05 + DF) / 2, z)); });
        });
        Z.mergeDirect(nt, processRolls.map(function (r) { return r.mesh; }));
        tag(nt, 'pltcm_notcher');
        root.add(nt);
        /** ノッチャー。half=板端までの距離(m)、k=打抜き 0〜1 */
        function setNotcher(half, k) {
            const h = isFinite(half) ? Math.max(0.42, Math.min(0.72, half)) : 0.60;
            punches.forEach(function (q) {
                q.g.position.z = q.s * (h - 0.60);
                q.m.position.y = DY + 0.21 - 0.13 * Z.clamp01(k);
            });
        }

        const trimmer = U.buildTrimmer(L.TRIMMER_X, DY, DF, 'pltcm_trimmer');

        // ============================================================
        // 運転室
        // ============================================================
        buildOperatorPulpit(-32.0, 3.8, 7.8, 4.8, 3.0, -1, 'pltcm_pulpit_entry');
        Z.buildPltcmTrimmerPulpit(root, mats);

        // ============================================================
        // 連続帯鋼（静止区間）
        // ============================================================
        const LE = L.LOOPERS.entry;
        const LM = L.LOOPERS.mid;
        const LP = L.LOOPERS.pre;
        const levelerPath = { head: null, tail: null };
        const paths = [
            [P(L.LOOP_OUT[1], L.WELD_Y)].concat(br1, [corner('rd', LE.x0, L.WELD_Y, 0), P(LE.x0, 0.25)]),
            (function () {
                levelerPath.head = [P(LE.x1, 0.25), corner('ur', LE.x1, DY, DF)].concat(br2);
                levelerPath.tail = br3.concat(br4, [corner('rd', LM.x0, DY, DF), P(LM.x0, 0.25)]);
                return levelerPath.head.concat(levelerPath.tail);
            })(),
            [P(LM.x1, 0.25), corner('ur', LM.x1, DY, DF)].concat(br5, [corner('rd', LP.x0, DY, DF), P(LP.x0, 0.25)])
        ];
        const mainStrips = paths.map(function (p, i) {
            const s = Z.createStrip(mats, 340);
            s.setPoints(Z.solveStripPath(p));
            s.mesh.name = 'pltcm_strip_process_' + (i + 1);
            root.add(s.mesh);
            return s;
        });
        /**
         * テンションレベラーのかみ合い量（インターメッシュ）。1=最大の押込み、0=板に触れるだけ、-1=全開放。
         * 押し込むほど、帯鋼は上下のロールの間で波形に曲がる
         */
        const levelerState = { mesh: null };
        function setLevelerMesh(k) {
            const v = isFinite(k) ? Math.max(-1, Math.min(1, k)) : 0;
            if (levelerState.mesh !== null && Math.abs(v - levelerState.mesh) < 1e-4) return v;
            levelerState.mesh = v;
            const push = v > 0 ? v * L.TL_MESH_MAX : 0;
            leveler.setLift(v < 0 ? -v * 0.12 : -push);
            const bend = push < 0.0008 ? [] : tlRolls.map(function (r) { return RL(L.LEVELER_X + r[0], DY + r[1] - (r[3] ? push : 0), TLY, r[3] ? 1 : -1); });
            mainStrips[1].setPoints(Z.solveStripPath(levelerPath.head.concat(bend, levelerPath.tail)));
            return v;
        }
        setLevelerMesh(0.5);
        ctx.riserCorner = corner('ur', LP.x1, L.PASS_Y, 0);
        Z.compactGroup(cornerF);
        cornerG.add(cornerF);
        cornerG.name = 'pltcm_corner_rolls';
        root.add(cornerG);
        [looperEntry, looperMid, looperPreTcm].forEach(function (l) { mainStrips.push(l.strip); });
        mainStrips.push(eu.strips.weld);
        ctx.mainStrips = mainStrips;
        ctx.upstreamStrips = [eu.strips.loopIn];
        ctx.mainStrips.push(eu.strips.loopOut);

        return Object.assign({}, eu, {
            looperEntry: looperEntry,
            looperMid: looperMid,
            looperPreTcm: looperPreTcm,
            setLevelerMesh: setLevelerMesh,
            getLevelerMesh: function () { return levelerState.mesh; },
            setNotcher: setNotcher,
            trimmer: trimmer,
            picklingSteam: picklingSteam,
            picklingFumeFan: picklingFumeFan,
            setEntryLineStrips: function (lane1, lane2, mainOn) {
                eu.lanes[0].setRange(lane1);
                eu.lanes[1].setRange(lane2);
                eu.strips.loopIn.mesh.visible = Boolean(mainOn);
                ctx.mainStrips.forEach(function (s) { s.mesh.visible = Boolean(mainOn); });
            }
        });
    }

    global.ZRM.buildPltcmEntryAndPickling = buildPltcmEntryAndPickling;
})(window);
