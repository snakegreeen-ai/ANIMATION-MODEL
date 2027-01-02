/**
 * V7 連続ライン共用機械キット（PLTCM / CGL 共用）
 * ・ペイオフリール、レベラー、クロップシャー、溶接機フレーム、ブライドル、サイドトリマー、尾端押えロール
 * ・運転室、現場操作盤、蒸気・排気ファン、高架デッキ
 * 座標・機器IDは引数で受け取り、特定ラインの配置には依存しない。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** ctx: { entryRolls, processRolls } 回転の対象を登録する配列。bridles（と zone）があれば、ブライドルのスナバーロールも登録する */
    function createLineUnits(root, mats, ctx) {
        const Z = global.ZRM;
        const makeBox = Z.makeBox;
        const box = Z.makeBox;
        const zroll = Z.makeZRoll;
        const xroll = Z.makeXRoll;
        const post = Z.makePost;
        const makeCylinderBetween = Z.makeCylinderBetween;
        const makeIBeam = Z.makeIBeam;
        const addContactShadow = Z.addContactShadow;
        const tag = Z.tagEquipment;
        const clamp01 = Z.clamp01;
        const RL = Z.stripRoll;
        const processRolls = ctx.processRolls;
        const RB = 0.254;                       // マンドレル半径（φ508）
        const HT = 0.007;                       // 帯鋼の半厚（表示用）

        /** 位置を指定した空のコイルを作る。parent省略時はライン直下 */
        function coilAt(x, y, z, parent) {
            const c = Z.createCoilHolder(mats, 1.24, RB);
            c.group.position.set(x, y, z);
            c.setRadius(0);
            (parent || root).add(c.group);
            return c;
        }

        // ------------------------------------------------------------
        // 共通CADヘルパー：現場ローカル操作盤（HMIペデスタル）
        // ------------------------------------------------------------
        function addLocalHmiStand(x, yBase, z) {
            const g = new THREE.Group();
            g.position.set(x, yBase, z);
            g.add(makeBox(0.14, 1.15, 0.14, mats.darkSteel, 0, 0.575, 0));
            const head = makeBox(0.55, 0.42, 0.28, mats.panelCabinet, 0, 1.25, 0);
            head.rotation.x = -0.35;
            g.add(head);
            const scr = makeBox(0.42, 0.28, 0.04, mats.screenMat, 0, 1.28, 0.14);
            scr.rotation.x = -0.35;
            g.add(scr);
            root.add(g);
        }

        // ------------------------------------------------------------
        // 共通CADヘルパー：高架階段・ガラス張り運転室ビルダー（3箇所共用）
        // ------------------------------------------------------------
        function buildOperatorPulpit(x, yDeck, z, w, d, viewDirZ, eqId) {
            const g = new THREE.Group();
            g.position.set(x, 0, z);
            const hw = w * 0.5 - 0.35;
            const hd = d * 0.5 - 0.35;
            [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(function (pt) {
                g.add(makeIBeam(yDeck, 0.24, 0.22, 0.03, 0.02, mats.frameBlue, 'y').translateX(pt[0]).translateY(yDeck * 0.5).translateZ(pt[1]));
            });
            // 斜め筋交いブレース
            g.add(makeCylinderBetween([-hw, 0.3, hd], [hw, yDeck - 0.2, hd], 0.045, mats.frameBlue, 8));
            // キャビン床・腰壁・屋根・柱（壁・屋根・窓は、まとめて透かせるように分ける）
            const shell = new THREE.Group();
            g.add(makeBox(w, 0.22, d, mats.darkSteel, 0, yDeck, 0));
            shell.add(makeBox(w, 0.92, 0.24, mats.frameTeal, 0, yDeck + 0.55, (d * 0.5 - 0.12) * -viewDirZ));
            shell.add(makeBox(w, 0.92, 0.24, mats.frameTeal, 0, yDeck + 0.55, (d * 0.5 - 0.12) * viewDirZ));
            shell.add(makeBox(0.24, 2.35, d, mats.frameTeal, -w * 0.5 + 0.12, yDeck + 1.25, 0));
            shell.add(makeBox(0.24, 2.35, d, mats.frameTeal, w * 0.5 - 0.12, yDeck + 1.25, 0));
            shell.add(makeBox(w + 0.3, 0.26, d + 0.3, mats.darkSteel, 0, yDeck + 2.55, 0));
            // ガラス窓（ライン向き側 Z = viewDirZ * d*0.5）
            const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.26, depthWrite: false, roughness: 0.12 });
            shell.add(makeBox(w - 0.5, 1.48, 0.05, glassMat, 0, yDeck + 1.70, (d * 0.5 - 0.10) * viewDirZ));
            // 内部コンソール＋マルチ監視画面
            g.add(makeBox(w * 0.72, 0.70, 0.68, mats.panelCabinet, 0, yDeck + 0.46, (d * 0.25) * viewDirZ));
            const scr = d * 0.25 + 0.17;        // 画面の位置。手前にボタン盤を置く
            [-0.75, 0.75].forEach(function (cx) { global.ZRM.operatorRooms.addChair(g, mats, cx, yDeck + 0.11, (d * 0.25 - 0.80) * viewDirZ, viewDirZ < 0 ? 0 : Math.PI); });
            // 圧延機のあるラインは、運転と連動する圧延モニターを付ける
            const monitor = Boolean(global.ZRM.millMonitor.MILLS[String(eqId).split('_')[0]]);
            for (let m = -1; m <= 1; m++) {
                // 画面は運転者（ライン反対側）へ向け、背面は筐体とする
                if (!monitor) g.add(makeBox(0.62, 0.40, 0.05, mats.hoseRubber, m * 0.78, yDeck + 1.21, scr * viewDirZ), makeBox(0.56, 0.34, 0.012, mats.screenMat, m * 0.78, yDeck + 1.21, scr * viewDirZ - viewDirZ * 0.03));
                g.add(makeBox(0.08, 0.12, 0.08, mats.darkSteel, m * 0.78, yDeck + 0.92, scr * viewDirZ));
            }
            // アクセス階段
            // （蹴上げ約0.2m・側桁＋両側手すり＋踊り場）
            const nStep = Math.round(yDeck / 0.21);
            const rise = yDeck / nStep;
            const run = 0.21;
            const landX = -w * 0.5 - 0.45;
            const topX = landX - 0.45;
            const botX = topX - run * nStep;
            g.add(makeBox(0.95, 0.07, 0.95, mats.galvSteel, landX, yDeck + 0.03, 0));
            for (let s = 1; s < nStep; s++) {
                g.add(makeBox(0.25, 0.04, 0.82, mats.galvSteel, botX + run * (s + 0.5), rise * s, 0));
            }
            [-0.45, 0.45].forEach(function (sz) {
                g.add(makeCylinderBetween([botX, 0.04, sz], [topX, yDeck, sz], 0.07, mats.safetyYellow, 10));
                g.add(global.ZRM.makeHandrail([botX + 0.1, 0.06, sz], [topX, yDeck, sz], 0.95, mats.safetyYellow));
                g.add(global.ZRM.makeHandrail([topX, yDeck + 0.05, sz], [landX + 0.42, yDeck + 0.05, sz], 0.95, mats.safetyYellow));
            });
            global.ZRM.compactGroup(g);
            tag(g, eqId);
            root.add(g);
            const rooms = global.ZRM.operatorRooms;
            const line = String(eqId).split('_')[0];
            rooms.addShell(g, shell, eqId);
            rooms.addDeskPanel(g, mats, { line: line, id: eqId, w: 2.0, at: [0, yDeck + 0.93, (d * 0.25 - 0.13) * viewDirZ], ry: viewDirZ < 0 ? 0 : Math.PI });
            rooms.addRoomNet(root, mats, { line: line, at: [x - w * 0.5 + 0.24, yDeck + 1.42, z - 0.62 * viewDirZ], ry: Math.PI / 2 });
            if (monitor) {
                const mill = eqId === 'pltcm_pulpit' || line === 'hsm';
                const ry = viewDirZ < 0 ? 0 : Math.PI;
                (mill ? ['shape', 'mill', 'trend'] : ['track', 'mill', 'trend']).forEach(function (page, i) {
                    global.ZRM.millMonitor.addPanel(root, mats, { line: line, page: page, w: 0.72, h: 0.45, at: [x + (i - 1) * 0.80, yDeck + 1.23, z + scr * viewDirZ], ry: ry, id: eqId });
                });
                // 側壁の大型モニター
                global.ZRM.millMonitor.addPanel(root, mats, { line: line, page: mill ? 'track' : 'mill', w: 1.60, h: 1.0, at: [x + w * 0.5 - 0.27, yDeck + 1.70, z], ry: -Math.PI / 2, id: eqId });
            }
            addContactShadow(root, mats, x, 0, z, w * 1.1, d * 1.1);
            return g;
        }

        // ------------------------------------------------------------
        // 共通CADヘルパー：蒸気・ヒュームファン
        // ------------------------------------------------------------
        function buildSteamEmitter(xStart, xEnd, yBase, zPos, count) {
            // 点の集まり1つで描く（球を並べていた時より描画部品が少なく、輪郭も出ない）
            const mist = global.ZRM.createMist({
                n: Math.max(12, count * 9), area: [Math.abs(xEnd - xStart), 0.15, 1.5], rise: 1.9, drift: [0.15, 0, -0.35],
                spread: [0.7, 0.9], size0: 0.45, size1: 1.7, life: 3.4, opacity: 0.20
            });
            mist.group.position.set((xStart + xEnd) / 2, yBase, zPos);
            root.add(mist.group);
            return { group: mist.group, update: function (timeSec, active) { mist.set(active ? 1 : 0, timeSec); } };
        }

        // ------------------------------------------------------------
        // 共通CADヘルパー：排気ヘッダー＋ターボファン
        // o: { x0, x1, y, z, fanX, branches:[[x,y,z]...], out:[[x,y,z]...], id }
        // ------------------------------------------------------------
        function buildFumeFanUnit(o) {
            const g = new THREE.Group();
            const f = new THREE.Group();
            f.add(xroll(0.36, o.x1 - o.x0, mats.exhaustDuct, (o.x0 + o.x1) / 2, o.y, o.z, 28));
            for (let x = o.x0; x <= o.x1 + 0.01; x += (o.x1 - o.x0) / Math.round((o.x1 - o.x0) / 2.4)) {
                f.add(xroll(0.40, 0.05, mats.galvSteel, x, o.y, o.z, 28));
            }
            o.branches.forEach(function (b) {
                f.add(Z.makePipeRun([[b[0], b[1], b[2]], [b[0], o.y - 0.62, b[2]], [b[0], o.y - 0.12, o.z]], 0.17, mats.exhaustDuct));
                f.add(post(0.24, 0.05, mats.galvSteel, b[0], b[1] + 0.12, b[2], 22), box(0.10, 0.20, 0.30, mats.safetyYellow, b[0] + 0.24, o.y - 0.72, b[2]));
            });
            const fy = o.y + 1.12;
            const fx = o.fanX;
            // 渦巻ケーシング・吸込コーン・架台
            f.add(box(2.3, 0.14, 1.9, mats.darkSteel, fx, fy - 0.86, o.z - 0.1));
            f.add(zroll(0.74, 0.52, mats.frameTeal, fx, fy, o.z, 40), zroll(0.80, 0.05, mats.frameTeal, fx, fy, o.z + 0.26, 40), zroll(0.80, 0.05, mats.frameTeal, fx, fy, o.z - 0.26, 40));
            f.add(box(0.62, 0.95, 0.50, mats.frameTeal, fx + 0.44, fy + 0.55, o.z));
            [-0.6, 0.6].forEach(function (dx) { f.add(Z.makePlate([[-0.16, 0], [0.16, 0], [0.08, 0.55], [-0.08, 0.55]], 0.60, mats.darkSteel, fx + dx, fy - 0.80, o.z)); });
            f.add(Z.makePipeRun([[fx - 0.9, o.y + 0.2, o.z], [fx - 0.9, fy, o.z + 0.62], [fx - 0.1, fy, o.z + 0.62]], 0.24, mats.exhaustDuct));
            const mt = Z.makeCoolingMotor(0.27, 0.62, mats.motorBody, mats.darkSteel);
            mt.position.set(fx, fy, o.z - 0.86);
            f.add(mt, box(0.50, 0.55, 0.60, mats.darkSteel, fx, fy - 0.54, o.z - 0.86));
            f.add(Z.makePipeRun([[fx + 0.44, fy + 0.95, o.z]].concat(o.out), 0.28, mats.exhaustDuct));
            Z.compactGroup(f);
            g.add(f);
            const impeller = new THREE.Group();
            impeller.position.set(fx, fy, o.z + 0.30);
            for (let b = 0; b < 8; b++) {
                const blade = box(0.40, 0.09, 0.03, mats.safetyOrange, Math.cos(b * Math.PI / 4) * 0.22, Math.sin(b * Math.PI / 4) * 0.22, 0);
                blade.rotation.z = b * Math.PI / 4 + 0.5;
                impeller.add(blade);
            }
            Z.compactGroup(impeller);
            g.add(impeller);
            tag(g, o.id);
            root.add(g);
            return {
                group: g,
                rotate: function (dt, active) { if (active) impeller.rotation.z += dt * 14.0; }
            };
        }

        // ------------------------------------------------------------
        // 共通CADヘルパー：ブライドルロール（V25 で、一般的な構成へ見直し）
        // ・4本：板は内側の上段へ上から入り、外側の下段 → 下を水平に通って反対側の下段 → 内側の上段と巻き付いて、上から出る。
        //   入口と出口の板の高さは、どちらもパスライン y に一致する
        // ・2本：板は上段へ上から入り、下段を回って、次の方向転換ロールへ斜めに上がる（すぐ先がルーパーの下り口になる所で使う）
        // ・スナバーロール：下段のロールの外側にあり、止まっている間だけ板をロールへ押し付ける
        // ------------------------------------------------------------
        const BR_R = 0.26;
        const BR_C = BR_R + HT;
        const BR_LOW = -BR_C - 0.60;            // 下段のロールの中心
        const SNUB_R = 0.085;
        const SNUB_GAP = BR_R + HT * 2 + SNUB_R;
        const SNUB_OPEN = 0.070;                // 開放する時に下がる量（m）
        const BR_HANG = -1.33;                  // デッキの開口に吊る時の、枠の下端
        // [中心X, 中心Y, 巻付き方向（+1:板が下を通る / -1:上を通る）]
        const BR4 = [[-0.34, -BR_C, -1], [-0.66, BR_LOW, 1], [0.66, BR_LOW, 1], [0.34, -BR_C, -1]];
        const BR2 = [[0.10, -BR_C, -1], [-0.22, BR_LOW, 1]];
        /** x: 中心, y: 板の高さ, floorY: 据え付ける床の高さ（低い床が近い時は、床の開口に吊る）, count: ロールの本数 4 | 2 */
        function buildBridleUnit(x, y, floorY, id, count) {
            const two = count === 2;
            const POS = two ? BR2 : BR4;
            const g = new THREE.Group();
            const f = new THREE.Group();
            const base = floorY - y;
            const hang = base > -1.2;
            const bot = hang ? BR_HANG : base;
            const green = mats.industrialGreenSteel;
            const x0 = two ? -0.56 : -0.98;
            const x1 = two ? 0.44 : 0.98;
            // 側面の枠は、ロールの軸受を結ぶ細い柱にして、板の巻き付き方とスナバーロールが見えるようにする
            const leg = function (s, c) {               // s: 柱が傾く向き（下段が外側）、c: 下段の軸受の位置
                return [[-0.15, bot + 0.06], [0.17, bot + 0.06], [0.15, BR_LOW + 0.06], [-0.15, -0.12], [-0.24, -0.02], [-0.42, -0.02], [-0.47, -0.12], [-0.46, -0.38], [-0.15, BR_LOW - 0.02]]
                    .map(function (q) { return [c + s * q[0], q[1]]; });
            };
            const legs = two ? [leg(-1, -0.22)] : [leg(-1, -0.66).reverse(), leg(1, 0.66)];
            [-0.90, 0.90].forEach(function (z) {
                legs.forEach(function (q) { f.add(Z.makeFramePlate(q, [], 0.10, green, x, y, z)); });
                if (!two) f.add(box(0.50, 0.10, 0.08, green, x, y - BR_C, z));
                f.add(box(x1 - x0, 0.08, hang ? 0.16 : 0.34, mats.darkSteel, x + (x0 + x1) / 2, y + bot + 0.04, z));
                POS.forEach(function (c) {
                    const fl = Z.makeBoltedFlange(0.17, 0.08, 8, mats.galvSteel, mats.darkSteel);
                    fl.position.set(x + c[0], y + c[1], z + Math.sign(z) * 0.075);
                    f.add(fl);
                });
            });
            (two ? [[-0.44, bot + 0.09], [0.36, bot + 0.09]] : [[-0.45, bot + 0.09], [0.45, bot + 0.09]]).forEach(function (q) { f.add(box(0.10, 0.10, 1.74, green, x + q[0], y + q[1], 0)); });
            if (hang) {
                // デッキの開口をまたぐ梁から、枠と下段の駆動部を吊る
                const wx = x1 - x0 + 0.36;
                [1.07, -2.24].forEach(function (z) { f.add(box(wx, 0.12, 0.10, green, x + (x0 + x1) / 2, y + base + 0.06, z)); });
                [x0 + 0.08, x1 - 0.08].forEach(function (dx) {
                    f.add(box(0.08, 0.12, 3.40, green, x + dx, y + base + 0.06, -0.585));
                    [-1.10, -2.16].forEach(function (z) { f.add(box(0.07, base - bot, 0.07, green, x + dx, y + (base + bot) / 2, z)); });
                });
                f.add(box(x1 - x0, 0.05, 1.12, mats.darkSteel, x + (x0 + x1) / 2, y + bot, -1.64));
            }
            // 上段の駆動部を載せる門形架台（下段の駆動部をまたぐ）
            const up = two ? [0.04, 0.30] : [-0.42, 0.42];
            f.add(box(two ? 0.46 : 1.30, 0.05, 0.94, green, x + (two ? 0.13 : 0), y - 0.535, -1.66));
            up.forEach(function (dx) { [-1.26, -2.06].forEach(function (z) { f.add(box(0.06, -0.56 - bot, 0.06, green, x + dx, y + (bot - 0.56) / 2, z)); }); });
            POS.forEach(function (c, i) {
                const px = x + c[0];
                const py = y + c[1];
                const r = Z.addLineRoll(g, null, mats, px, py, BR_R, { len: 1.48, mat: i % 2 ? mats.chromeRoll : mats.rubberBelt });
                r.userData.bridleRoll = id;
                processRolls.push({ mesh: r, radius: BR_R, inverted: c[2] > 0 });
                // すべてのロールを個別に駆動する（減速機一体の電動機）
                f.add(zroll(0.085, 0.34, mats.galvSteel, px, py, -1.10, 20));
                f.add(box(0.38, 0.48, 0.34, mats.frameBlue, px, py, -1.38), zroll(0.16, 0.06, mats.frameBlue, px, py, -1.57, 26));
                const m = Z.makeCoolingMotor(0.165, 0.44, mats.motorBody, mats.darkSteel);
                m.position.set(px, py, -1.86);
                f.add(m);
                const h = c[1] - 0.24 - bot;
                if (c[2] > 0 && h > 0.03) f.add(box(0.32, h, 0.62, mats.darkSteel, px, y + bot + h / 2, -1.68));
            });
            // スナバーロール：下段のロールの、斜め下の外側
            const sn = new THREE.Group();
            const low = POS.filter(function (c) { return c[2] > 0; });
            const rods = [];
            low.forEach(function (c) {
                const s = Math.sign(c[0]) * Math.SQRT1_2;
                const sx = x + c[0] + s * SNUB_GAP;
                const sy = y + c[1] - Math.SQRT1_2 * SNUB_GAP;
                sn.add(zroll(SNUB_R, 1.36, mats.urethane || mats.rubberBelt, sx, sy, 0, 24));
                rods.push(zroll(0.030, 2.14, mats.galvSteel, sx, sy, 0, 12));
                [-1.03, 1.03].forEach(function (z) {
                    rods.push(box(0.10, 0.10, 0.07, mats.galvSteel, sx, sy, z), post(0.018, 0.34, mats.galvSteel, sx + s * 0.02, sy + 0.17, z, 10));
                    // 昇降シリンダー。ロールの上に付け、縮めて押し付け、伸ばして開放する
                    f.add(post(0.045, 0.30, mats.safetyOrange, sx, sy + 0.45, z, 16), box(0.14, 0.05, 0.16, green, sx, sy + 0.61, z - Math.sign(z) * 0.03));
                });
            });
            rods.forEach(function (o) { sn.add(o); });
            Z.compactGroup(sn);
            sn.name = id + '_snubber';
            Z.compactGroup(f);
            g.add(f, sn);
            tag(g, id);
            root.add(g);
            /** k: 1=板をロールへ押し付ける / 0=離れて開放 */
            function setSnub(k) { sn.position.y = -(1 - clamp01(k)) * SNUB_OPEN; }
            setSnub(1);
            if (Array.isArray(ctx.bridles)) ctx.bridles.push({ id: id, x: x, zone: ctx.zone || null, rolls: POS.length, snubs: low.length, group: sn, setSnub: setSnub });
            return POS.map(function (c) { return RL(x + c[0], y + c[1], BR_C, c[2]); });
        }

        /**
         * ペイオフリール（拡縮マンドレル・先端支持・押えロール・口出し・ピンチロール）
         * o: { spot:{ x, y, base, driveDx }（lineLayout.js の POR1・POR2）, coilR:満巻の半径, passY, floorY, tower:鋼製架台の有無, lane, id }
         */
        function buildPor(o) {
            const P = o.spot;
            const id = o.id;
            const x = P.x;
            const baseY = P.base;
            const SH = P.y - baseY;             // 据付面から軸芯まで
            const DX = P.driveDx;
            const passY = o.passY;
            const g = new THREE.Group();
            const fixed = new THREE.Group();
            fixed.position.set(x, baseY, 0);
            const gc = Z.buildGearcase(mats, { w: 1.24, h: SH + 0.64, d: 1.0, shaftY: SH, bearingR: 0.33, mat: mats.frameBlue });
            gc.position.z = -1.65;
            fixed.add(gc, zroll(0.30, 0.10, mats.frameBlue, 0, SH, -1.12, 40));
            // 拡縮用ロータリーシリンダー・回転継手
            fixed.add(zroll(0.20, 0.34, mats.safetyOrange, 0, SH, -2.40, 32), zroll(0.225, 0.04, mats.darkSteel, 0, SH, -2.24, 32), zroll(0.075, 0.18, mats.brass, 0, SH, -2.62, 20));
            [-1, 1].forEach(function (s) {
                fixed.add(Z.makeHose([[s * 0.07, SH, -2.66], [s * 0.34, SH + 0.10, -2.70], [s * 0.60, SH * 0.64, -2.50], [s * 0.66, 0.12, -2.36]], 0.017, mats.hoseRubber, 20));
            });
            // 主電動機（減速機下段の入力軸へ直結）
            const mot = Z.makeCoolingMotor(0.36, 0.95, mats.motorBody, mats.darkSteel);
            mot.position.set(DX, 0.52, -3.72);
            fixed.add(mot, box(0.80, 0.16, 1.05, mats.darkSteel, DX, 0.09, -3.72), zroll(0.07, 1.10, mats.galvSteel, DX, 0.52, -2.68, 20));
            fixed.add(zroll(0.15, 0.22, mats.safetyYellow, DX, 0.52, -2.92, 26));
            // 押えロール（スナバー）支柱
            const SP = [-1.35, 0.35];
            const snY = Math.max(0.12, SH - 0.48);      // 押えシリンダーの根元の高さ
            fixed.add(box(0.50, 0.07, 0.50, mats.darkSteel, SP[0], 0.035, -1.26));
            fixed.add(Z.makePlate([[-0.21, 0], [0.21, 0], [0.13, SH + SP[1] + 0.12], [-0.13, SH + SP[1] + 0.12]], 0.24, mats.frameTeal, SP[0], 0.06, -1.26));
            fixed.add(zroll(0.12, 0.20, mats.frameTeal, SP[0], SH + SP[1], -1.06, 28), box(0.36, 0.10, 0.10, mats.frameTeal, SP[0] - 0.22, snY, -1.26));
            g.add(fixed);

            // 上段リールは鋼製タワー架台で支える
            const twr = new THREE.Group();
            twr.position.set(x, 0, 0);
            if (o.tower) {
                const xs = [-1.62, -0.78, 0.78];
                const zs = [-1.32, -2.70, -4.15];
                twr.add(box(2.95, 0.12, 3.30, mats.darkSteel, -0.40, baseY - 0.06, -2.72));
                xs.forEach(function (px) {
                    const b = Z.makeIBeam(3.2, 0.26, 0.20, 0.026, 0.018, mats.structureSteel, 'z');
                    b.position.set(px, baseY - 0.25, -2.72);
                    twr.add(b);
                    zs.forEach(function (pz) {
                        const c = Z.makeIBeam(baseY - 0.38, 0.28, 0.26, 0.028, 0.020, mats.structureSteel, 'y');
                        c.position.set(px, (baseY - 0.38) / 2, pz);
                        twr.add(c, box(0.50, 0.05, 0.50, mats.darkSteel, px, 0.025, pz));
                    });
                    twr.add(Z.makeCylinderBetween([px, 0.2, zs[0]], [px, baseY - 0.45, zs[1]], 0.045, mats.structureSteel, 10));
                    twr.add(Z.makeCylinderBetween([px, baseY - 0.45, zs[1]], [px, 0.2, zs[2]], 0.045, mats.structureSteel, 10));
                });
                twr.add(Z.makeHandrail([-1.85, baseY, -1.12], [-1.85, baseY, -4.35], 1.05, mats.safetyYellow), Z.makeHandrail([-1.85, baseY, -4.35], [1.05, baseY, -4.35], 1.05, mats.safetyYellow));
                const ld = Z.makeLadder(baseY, mats.safetyYellow, true);
                ld.position.set(-2.05, 0, -3.4);
                ld.rotation.y = -Math.PI / 2;
                twr.add(ld);
                // 先端支持軸受の架台（操作側）
                [[-1.10, 0.66], [-1.10, 1.30], [-1.72, 0.66], [-1.72, 1.30]].forEach(function (p) {
                    twr.add(box(0.18, baseY - 0.1, 0.18, mats.structureSteel, p[0], (baseY - 0.1) / 2, p[1]), box(0.36, 0.04, 0.36, mats.darkSteel, p[0], 0.02, p[1]));
                });
                twr.add(box(1.45, 0.12, 0.96, mats.structureSteel, -1.16, baseY - 0.06, 0.98));
                twr.add(Z.makeCylinderBetween([-1.72, 0.2, 1.30], [-1.72, baseY - 0.2, 0.66], 0.035, mats.structureSteel, 8));
            } else if (baseY > 0.05) {
                twr.add(box(3.0, baseY, 3.4, mats.concreteMat, -0.40, baseY / 2, -2.80));
                twr.add(box(1.46, baseY, 0.86, mats.concreteMat, -1.18, baseY / 2, 0.98));
            }
            g.add(twr);

            // 拡縮マンドレル・先端支持
            const mandrel = Z.createMandrel(mats, { radius: RB, length: 1.36, backLen: 0.62, gripper: false });
            mandrel.group.position.set(x, P.y, 0);
            g.add(mandrel.group);
            const support = SH < 0.9 ? Z.createOutboardSupport(mats, SH, -1, 0, 1.55, 1.10, mandrel.journalR) : Z.createOutboardSupport(mats, SH, -1, 0, undefined, undefined, mandrel.journalR);
            support.group.position.set(x, baseY, 0.90);
            g.add(support.group);

            // 押えロールアーム（コイル外径に追従）
            const sn = new THREE.Group();
            sn.position.set(x + SP[0], P.y + SP[1], 0);
            const SL = 1.05;
            const SR = 0.11;
            const snF = new THREE.Group();
            snF.add(zroll(0.062, 1.74, mats.safetyYellow, 0, 0, -0.16, 22));
            [-0.67, 0.67].forEach(function (z) { snF.add(Z.makeArmPlate([[0, 0], [SL * 0.5, 0.06], [SL, 0]], 0.17, 0.10, 0.045, mats.safetyYellow, z), zroll(0.05, 0.07, mats.darkSteel, SL, 0, z, 18)); });
            snF.add(zroll(0.040, 1.30, mats.safetyYellow, SL * 0.5, 0.07, 0, 16), Z.makeArmPlate([[0, 0], [-0.30, -0.08]], 0.15, 0.10, 0.05, mats.safetyYellow, -0.90));
            Z.compactGroup(snF);
            sn.add(snF);
            const snRoll = zroll(SR, 1.24, mats.rubberBelt, SL, 0, 0, 28);
            sn.add(snRoll);
            const snCyl = Z.createActuator(mats, 0.05, SH < 0.9 ? 0.38 : 0.60, mats.safetyOrange);
            g.add(sn, snCyl.group);
            function setSnubber(engage, coilR) {
                const e = clamp01(engage);
                const rr = isFinite(coilR) && coilR > 0 ? Math.min(0.88, Math.max(0.262, coilR)) : 0.88;
                const Rr = rr + SR + (1 - e) * (1.045 - rr - SR);
                const d = Math.hypot(SP[0], SP[1]);
                const k = (SL * SL + d * d - Rr * Rr) / (2 * SL * d);
                const a = Math.atan2(-SP[1], -SP[0]) + Math.acos(Math.max(-1, Math.min(1, k)));
                sn.rotation.z = a;
                const c = Math.cos(a);
                const s = Math.sin(a);
                snCyl.set([x + SP[0] - 0.36, baseY + snY, -0.90], [x + SP[0] - 0.30 * c + 0.08 * s, P.y + SP[1] - 0.30 * s - 0.08 * c, -0.90]);
                return Math.hypot(SP[0] + SL * c, SP[1] + SL * s) - SR;
            }

            // 口出しテーブル：左右のピラーで昇降し、板の下へ伸びて先端を乗せる。板はこの上を右斜め上へ滑り、ピンチロールへ入る
            const nipX = x + 1.72;
            const from = Z.upperTangent(x, P.y, o.coilR + 0.004, nipX, passY);      // 満巻コイルから板が離れる点
            const WORK_A = Math.atan2(passY - from[1], nipX - from[0]);
            const PVX = x + 1.46;
            const PVY = from[1] + Math.tan(WORK_A) * (PVX - from[0]) - 0.049 / Math.cos(WORK_A);     // 上面のころが、板の下面に触れる高さ
            const DOWN = 0.36;                  // 待避の時に下げる量。コイルが細くなると板の傾きが増すので、その下へ逃がす
            const EXT = 0.36;
            const pillar = new THREE.Group();   // 固定のガイド
            [-0.75, 0.75].forEach(function (z) {
                const h = PVY - DOWN - 0.10 - o.floorY;
                [-0.055, 0.055].forEach(function (dx) { pillar.add(box(0.035, h, 0.11, mats.frameBlue, PVX + dx, o.floorY + h / 2, z)); });
                pillar.add(box(0.26, 0.03, 0.20, mats.darkSteel, PVX, o.floorY + 0.015, z));
            });
            Z.compactGroup(pillar);
            g.add(pillar);
            const lift = new THREE.Group();     // 昇降するピラー
            lift.position.set(PVX, PVY, 0);
            const rodF = new THREE.Group();
            [-0.75, 0.75].forEach(function (z) { rodF.add(box(0.066, 0.50, 0.08, mats.safetyYellow, 0, -0.27, z), box(0.11, 0.10, 0.10, mats.safetyYellow, 0, 0, z)); });
            rodF.add(zroll(0.040, 1.56, mats.galvSteel, 0, 0, 0, 18));
            Z.compactGroup(rodF);
            lift.add(rodF);
            const peel = new THREE.Group();     // 旋回するテーブル（コイル側へ伸びる）
            const tableF = new THREE.Group();
            [-0.60, 0.60].forEach(function (z) { tableF.add(Z.makePlate([[0.05, 0.004], [0.05, -0.05], [-0.10, -0.09], [-0.46, -0.030], [-0.46, 0.004]], 0.04, mats.safetyYellow, 0, 0, z)); });
            tableF.add(box(0.44, 0.020, 1.20, mats.safetyYellow, -0.20, -0.012, 0));
            Z.compactGroup(tableF);
            const blade = new THREE.Group();
            blade.add(box(0.62, 0.020, 1.12, mats.galvSteel, -0.31, 0.012, 0));
            blade.add(Z.makePlate([[-0.61, 0.002], [-0.72, 0.012], [-0.61, 0.022]], 1.10, mats.chromeRoll, 0, 0, 0));
            [-0.06, -0.31, -0.55].forEach(function (dx) { blade.add(zroll(0.016, 1.06, mats.brass, dx, 0.020, 0, 12)); });
            Z.compactGroup(blade);
            peel.add(tableF, blade);
            lift.add(peel);
            const peelCyl = Z.createActuator(mats, 0.030, 0.24, mats.safetyOrange);
            lift.add(peelCyl.group);
            g.add(lift);
            /** 0=下げて畳む / 0.5=上げて板の線に沿わせる / 1=コイル側へ伸ばす */
            function setPeeler(p) {
                const v = clamp01(p);
                const rot = Math.min(1, v * 2);
                const a = WORK_A + (1 - rot) * 1.12;
                lift.position.y = PVY - DOWN * (1 - rot);
                peel.rotation.z = a;
                blade.position.x = -Math.max(0, v * 2 - 1) * EXT;
                peelCyl.set([0.02, -0.46, 0.66], [-0.24 * Math.cos(a), -0.24 * Math.sin(a), 0.66]);
            }

            // ピンチロールスタンド
            const px = nipX;
            const nip = passY;
            const pr = 0.12;
            const floorY = o.floorY;
            const pf = new THREE.Group();
            [-0.88, 0.88].forEach(function (z) {
                pf.add(Z.makePlate([[-0.30, floorY + 0.04], [0.30, floorY + 0.04], [0.24, nip + 0.62], [-0.24, nip + 0.62]], 0.08, mats.industrialGreenSteel, px, 0, z));
                pf.add(box(0.13, 0.66, 0.02, mats.darkSteel, px, nip + 0.10, z + Math.sign(z) * 0.045), box(0.80, 0.04, 0.30, mats.darkSteel, px, floorY + 0.02, z));
                const f = Z.makeBoltedFlange(0.095, 0.05, 6, mats.galvSteel, mats.darkSteel);
                f.position.set(px, nip - pr - 0.007, z + Math.sign(z) * 0.06);
                pf.add(f);
                pf.add(post(0.055, 0.30, mats.safetyOrange, px, nip + 0.80, z * 0.80, 18), post(0.07, 0.03, mats.darkSteel, px, nip + 0.66, z * 0.80, 18));
            });
            pf.add(box(0.30, 0.12, 1.84, mats.industrialGreenSteel, px, nip + 0.60, 0), box(0.12, 0.12, 1.70, mats.industrialGreenSteel, px - 0.17, floorY + 0.22, 0));
            pf.add(zroll(0.05, 0.55, mats.galvSteel, px, nip - pr - 0.007, -1.16, 16));
            const pm = Z.makeCoolingMotor(0.13, 0.32, mats.motorBody, mats.darkSteel);
            pm.position.set(px, nip - pr - 0.007, -1.62);
            pf.add(pm, box(0.30, nip - pr - floorY - 0.13, 0.36, mats.darkSteel, px, floorY + (nip - pr - floorY - 0.13) / 2, -1.62));
            Z.compactGroup(pf);
            g.add(pf);
            const pinchL = Z.addLineRoll(g, null, mats, px, nip - pr - 0.007, pr, { len: 1.46 });
            const pinchU = Z.addLineRoll(g, null, mats, px, nip + pr + 0.007, pr, { len: 1.46, mat: mats.rubberBelt });
            Z.compactGroup(fixed);
            Z.compactGroup(twr);
            tag(g, id);
            root.add(g);

            const coil = coilAt(x, P.y, 0);
            const lane = o.lane;
            ctx.entryRolls.push({ mesh: mandrel.group, coil: coil, radius: RB, lane: lane }, { mesh: coil.mesh, coil: coil, radius: RB, lane: lane },
                { mesh: pinchL, radius: pr, lane: lane }, { mesh: pinchU, radius: pr, inverted: true, lane: lane }, { mesh: snRoll, radius: SR, inverted: true, lane: lane });
            const ctrl = {
                drum: mandrel.group,
                coil: coil,
                exit: [px, nip],
                setPeeler: setPeeler,
                setPinch: function (p) { pinchU.position.y = nip + pr + 0.007 + (1 - clamp01(p)) * 0.13; },
                setSnubber: setSnubber,
                setSnubberForRadius: function (r) { return setSnubber(r > 0.26 ? 1 : 0, r); },
                /** 先端支持 0=開（コイル装入） / 1=閉（マンドレル先端を支持） */
                outboard: support,
                setSupport: function (v) { support.setOpen(1 - clamp01(v)); },
                setExpand: mandrel.setExpand
            };
            ctrl.setPeeler(0);
            ctrl.setPinch(0);
            ctrl.setSnubber(0);
            ctrl.setSupport(1);
            return ctrl;
        }

        /** コイル外周から口出しピンチまでの接線（巻き出し点の手前はコイル表面に沿わせる） */
        function reelStripPoints(c, r, exit) {
            const n = Number(r);
            if (!isFinite(n) || n <= RB) return null;
            const rr = Math.min(0.88, n) + 0.004;
            const t = Z.upperTangent(c.x, c.y, rr, exit[0], exit[1]);
            const a = Math.atan2(t[1] - c.y, t[0] - c.x);
            const list = [];
            for (let i = 4; i >= 0; i--) list.push([c.x + Math.cos(a + i * 0.10) * rr, c.y + Math.sin(a + i * 0.10) * rr]);
            list.push([exit[0], exit[1]]);
            return list;
        }

        function buildLeveler(x, y, floorY, id, lane, opts) {
            const o = opts || {};
            const kx = o.kx || 1;
            const g = new THREE.Group();
            const f = new THREE.Group();
            f.position.set(x, 0, 0);
            const H = y - floorY;
            [-0.90, 0.90].forEach(function (z) {
                // 溶接ハウジング（窓開口付き側板は上下桁＋4本柱で構成）
                f.add(box(2.10 * kx, 0.20, 0.16, mats.frameTeal, 0, floorY + 0.14, z), box(2.00 * kx, 0.22, 0.16, mats.frameTeal, 0, y + 0.72, z));
                [-0.92, -0.34, 0.34, 0.92].forEach(function (dx) { f.add(box(0.16, H + 0.62, 0.15, mats.frameTeal, dx * kx, floorY + (H + 0.62) / 2 + 0.05, z)); });
                f.add(box(1.90 * kx, Math.max(0.12, H - 0.46), 0.07, mats.frameTeal, 0, floorY + 0.2 + Math.max(0.12, H - 0.46) / 2, z));
                [-0.62, 0.62].forEach(function (dx) {
                    f.add(post(0.062, 0.34, mats.safetyOrange, dx, y + 1.00, z, 20), post(0.035, 0.30, mats.workRoll, dx, y + 0.70, z, 14), post(0.078, 0.03, mats.darkSteel, dx, y + 0.84, z, 20));
                });
            });
            // 上部昇降フレーム・下部受け台
            // movable: 上側のロール・バックアップロール・昇降フレームを1組にして、かみ合い量（インターメッシュ）を変えられるようにする
            const up = new THREE.Group();
            const upF = new THREE.Group();
            upF.position.x = x;
            const top = o.movable ? upF : f;
            top.add(box(1.62, 0.16, 1.62, mats.frameBlue, 0, y + 0.50, 0));
            f.add(box(1.62, 0.14, 1.66, mats.darkSteel, 0, y - 0.40, 0));
            [-0.92, 0.92].forEach(function (dx) { f.add(box(0.12, 0.14, 1.90, mats.frameTeal, dx * kx, y + 0.82, 0), box(0.12, 0.12, 1.90, mats.frameTeal, dx * kx, floorY + 0.14, 0)); });
            const rolls = [];
            // 入側ベンディングロール（コイル癖直し）＋5本レベラーロール
            (o.rolls || [[-0.72, -0.165, 0.150, false], [-0.40, 0.110, 0.095, true], [-0.13, -0.110, 0.095, false], [0.14, 0.110, 0.095, true], [0.41, -0.110, 0.095, false], [0.68, 0.110, 0.095, true]]).forEach(function (r, i) {
                const lift = Boolean(o.movable && r[3]);
                rolls.push([Z.addLineRoll(lift ? up : g, lift ? upF : f, mats, x + r[0], y + r[1], r[2], { len: 1.40, mat: i ? mats.workRoll : mats.chromeRoll, bearingZ: 0.76 }), r[2], r[3]]);
                // バックアップローラー
                if (i) for (let k = -2; k <= 2; k++) (lift ? upF : f).add(zroll(0.075, 0.12, mats.galvSteel, r[0], y + r[1] + (r[3] ? 0.172 : -0.172), k * 0.28, 18));
                // 駆動スピンドル
                if (i && !r[3]) f.add(zroll(0.030, 0.62, mats.galvSteel, r[0], y + r[1], -1.22, 14));
            });
            // addLineRoll が fixed(f) にワールドXで置いた軸受を、f のローカルへ補正
            [f, upF].forEach(function (q) { q.children.forEach(function (c) { if (Math.abs(c.position.x) > 5) c.position.x -= x; }); });
            f.add(box(1.05, 0.62, 0.34, mats.frameBlue, 0.10, y - 0.05, -1.70), box(1.12, 0.06, 0.40, mats.frameBlue, 0.10, y - 0.02, -1.70));
            f.add(box(0.95, Math.max(0.1, y - 0.36 - floorY), 0.30, mats.darkSteel, 0.10, floorY + Math.max(0.1, y - 0.36 - floorY) / 2, -1.70));
            const m = Z.makeCoolingMotor(0.20, 0.52, mats.motorBody, mats.darkSteel);
            m.position.set(0.10, y - 0.05, -2.18);
            f.add(m, box(0.34, Math.max(0.1, y - 0.26 - floorY), 0.40, mats.darkSteel, 0.10, floorY + Math.max(0.1, y - 0.26 - floorY) / 2, -2.18));
            Z.compactGroup(f);
            g.add(f);
            tag(g, id);
            root.add(g);
            rolls.forEach(function (r) { (o.registry || ctx.entryRolls).push({ mesh: r[0], radius: r[1], inverted: r[2], lane: lane }); });
            if (!o.movable) return null;
            [-0.62, 0.62].forEach(function (dx) { [-0.90, 0.90].forEach(function (z) { upF.add(post(0.035, 0.34, mats.workRoll, dx, y + 0.70, z * 0.86, 14)); }); });
            Z.compactGroup(upF);
            up.add(upF);
            tag(up, id);
            g.add(up);
            return {
                rolls: rolls,
                /** 上側ロールの高さ(m)。0=板に触れる高さ、負=押し込み（かみ合い）、正=開放 */
                setLift: function (v) { up.position.y = isFinite(v) ? Math.max(-0.06, Math.min(0.16, v)) : 0; return up.position.y; }
            };
        }

        /** opt.fly: 走間カット用。台の全体を板の流れ方向へ動かせるようにする（動ける量 ±opt.fly m） */
        function buildShear(x, y, floorY, id, opt) {
            const fly = opt && opt.fly > 0 ? opt.fly : 0;
            const g = new THREE.Group();
            const f = new THREE.Group();
            [-0.98, 0.98].forEach(function (z) {
                // 刃を通す切欠きのあるC形側板
                f.add(Z.makePlate([[-0.42, floorY], [0.42, floorY], [0.36, y - 0.30], [0.36, y + 1.10], [0.18, y + 1.34], [-0.30, y + 1.34], [-0.36, y + 1.10], [-0.36, y - 0.30]], 0.16, mats.housingSolid, x, 0, z));
                f.add(box(0.96, 0.05, 0.36, mats.darkSteel, x, floorY + 0.025, z));
                f.add(box(0.05, 1.20, 0.10, mats.brass, x + 0.14, y + 0.52, z * 0.87), box(0.05, 1.20, 0.10, mats.brass, x - 0.14, y + 0.52, z * 0.87));
            });
            f.add(box(0.52, 0.34, 1.86, mats.housingSolid, x, y + 1.18, 0), box(0.42, 0.26, 1.80, mats.housingSolid, x, y - 0.30, 0));
            f.add(box(0.06, 0.17, 1.44, mats.chromeRoll, x + 0.05, y - 0.095, 0));      // 固定下刃
            f.add(box(0.30, 0.03, 1.30, mats.galvSteel, x - 0.24, y - 0.045, 0), box(0.30, 0.03, 1.30, mats.galvSteel, x + 0.30, y - 0.045, 0));
            // 同調軸・ラック／クロップシュート
            f.add(zroll(0.045, 1.90, mats.galvSteel, x - 0.28, y + 1.02, 0, 16));
            const chute = Z.makePlate([[0.12, y - 0.44], [0.62, y - 0.86], [0.62, y - 0.90], [0.12, y - 0.48]], 1.30, mats.galvSteel, x, 0, 0);
            f.add(chute);
            Z.compactGroup(f);
            const cyls = [-0.52, 0.52].map(function (z) { const a = Z.createActuator(mats, 0.085, 0.52, mats.safetyOrange); g.add(a.group); return { a: a, z: z }; });
            const blade = new THREE.Group();
            const bl = new THREE.Group();
            bl.add(box(0.18, 0.44, 1.60, mats.safetyOrange, -0.02, 0.36, 0), box(0.26, 0.10, 1.62, mats.safetyOrange, -0.02, 0.58, 0));
            // 傾斜上刃（レーキ角）
            const kn = box(0.05, 0.20, 1.46, mats.chromeRoll, 0.0, 0.115, 0);
            kn.rotation.x = 0.045;
            bl.add(kn);
            [-0.5, 0, 0.5].forEach(function (z) { bl.add(post(0.022, 0.30, mats.galvSteel, -0.15, 0.27, z, 12), box(0.05, 0.03, 0.16, mats.rubberBelt, -0.15, 0.108, z)); });
            Z.compactGroup(bl);
            blade.add(bl);
            g.add(f, blade);
            tag(g, id);
            root.add(g);
            if (fly) {
                // 台が走る2本のレールと、クランクで前後に動かす駆動装置
                const r = new THREE.Group();
                [-0.98, 0.98].forEach(function (z) {
                    r.add(box(1.16 + fly * 2, 0.05, 0.10, mats.galvSteel, x, floorY + 0.025, z), box(1.16 + fly * 2, 0.02, 0.44, mats.darkSteel, x, floorY + 0.010, z));
                    [-1, 1].forEach(function (s) { r.add(box(0.05, 0.14, 0.16, mats.safetyYellow, x + s * (0.56 + fly), floorY + 0.07, z)); });
                });
                const m = Z.makeCoolingMotor(0.13, 0.30, mats.motorBody, mats.darkSteel);
                m.position.set(x - 0.70, floorY + 0.22, -1.42);
                r.add(m, box(0.40, 0.08, 0.62, mats.darkSteel, x - 0.70, floorY + 0.04, -1.42), zroll(0.10, 0.05, mats.safetyOrange, x - 0.70, floorY + 0.22, -1.10, 20), Z.makeCylinderBetween([x - 0.70, floorY + 0.28, -1.06], [x - 0.36, floorY + 0.20, -1.06], 0.025, mats.workRoll, 10));
                Z.compactGroup(r);
                tag(r, id);
                root.add(r);
            }
            /** v: 刃の下り 0〜1、dx: 台の前後（m。走間カット用の時だけ動く） */
            function setCut(v, dx) {
                g.position.x = fly && typeof dx === 'number' && isFinite(dx) ? Math.max(-fly, Math.min(fly, dx)) : 0;
                const by = y + 0.19 - clamp01(v) * 0.27;
                blade.position.set(x, by, 0);
                cyls.forEach(function (c) { c.a.set([x, y + 1.62, c.z], [x, by + 0.62, c.z]); });
            }
            setCut(0);
            // 切り落とした端。side=1:先端（下流側）/-1:尾端（上流側）、k=0〜1で下の回収箱へ落ちる
            const crop = box(0.24, 0.012, 1.20, mats.scrapSteel || mats.galvSteel, 0, 0, 0);
            crop.visible = false;
            g.add(crop);
            function setCrop(side, k) {
                const v = clamp01(k);
                const s = side < 0 ? -1 : 1;
                crop.visible = v > 0 && v < 1;
                crop.position.set(x + s * (0.13 + 0.10 * v), y - 0.72 * v * v, 0);
                crop.rotation.z = -s * 1.1 * v;
            }
            return { setCut: setCut, setCrop: setCrop };
        }

        /** 溶接機のCフレーム・板クランプ・裏当て。wf へ部品を追加する。seam=true は電極輪が通るため裏当てを省く */
        function addWelderFrame(wf, wx, WY, seam) {
            const D = WY - 2.20;            // 輪郭の高さは、パスライン2.20 mの時の値からのずれで表す
            // Cフレーム（駆動側に柱・操作側を開放）。輪郭はZY平面
            [-0.66, 0.66].forEach(function (dx) {
                const c = Z.makePlate([[-1.15, 0.30], [1.95, 0.30], [1.95, 3.45 + D], [1.70, 3.70 + D], [-1.05, 3.70 + D], [-1.15, 3.55 + D], [-1.15, 2.86 + D], [1.20, 2.86 + D], [1.20, 1.62 + D], [-1.15, 1.62 + D]], 0.16, mats.housingSolid, 0, 0, 0);
                c.rotation.y = Math.PI / 2;
                c.position.set(wx + dx, 0, 0);
                wf.add(c);
            });
            wf.add(box(1.90, 0.30, 3.60, mats.darkSteel, wx, 0.15, -0.35), box(1.24, 0.30, 0.50, mats.housingSolid, wx, 3.42 + D, -1.40), box(1.24, 2.40 + D, 0.16, mats.housingSolid, wx, 1.70 + D / 2, -1.75));
            wf.add(box(1.24, 0.20, 0.16, mats.housingSolid, wx, 3.40 + D, 0.90), box(1.24, 0.24, 2.00, mats.housingSolid, wx, 0.55, 0));
            // 入側・出側の板クランプ（下側固定／上側油圧）と裏当て銅バー
            [-0.42, 0.42].forEach(function (dx) {
                wf.add(box(0.34, 0.50, 1.66, mats.frameBlue, wx + dx, 1.86 + D, 0), box(0.30, 0.05, 1.50, mats.brass, wx + dx, WY - 0.035, 0));
                wf.add(box(0.32, 0.14, 1.60, mats.frameBlue, wx + dx, WY + 0.10, 0), box(0.28, 0.30, 1.66, mats.frameBlue, wx + dx, 2.74 + D, 0));
            });
            if (!seam) wf.add(box(0.12, 0.42, 1.46, mats.brass, wx, 1.90 + D, 0), box(0.30, 0.04, 1.8, mats.galvSteel, wx, 1.66 + D, 0));
            // 操作側ステップ・ローカル盤
            const st = Math.max(0.26, 0.62 + D);
            wf.add(box(1.70, 0.06, 0.62, mats.checkerPlate || mats.galvSteel, wx, st, 1.52));
            [-0.75, 0.75].forEach(function (dx) { wf.add(box(0.08, st - 0.02, 0.50, mats.safetyYellow, wx + dx, (st - 0.02) / 2, 1.52)); });
        }

        const TRIM_HALF = 0.600;                // 全幅1,240 mmの帯鋼を切る時の刃の位置
        /** サイドトリマー。DY=パスライン高さ、DF=据付面高さ */
        function buildTrimmer(tx, DY, DF, id) {
            const tg = new THREE.Group();
            const heads = [];
            tg.add(box(1.70, 0.10, 2.90, mats.darkSteel, tx, DF + 0.05, 0));
            [-0.55, 0.55].forEach(function (d) { tg.add(box(0.10, 0.07, 2.70, mats.galvSteel, tx + d, DF + 0.13, 0)); });
            [-1, 1].forEach(function (s) {
                const zk = s * TRIM_HALF;
                const head = new THREE.Group();     // 板幅方向（Z）へ動く部分
                const hf = new THREE.Group();
                // 幅寄せスライドベース＋カッターヘッド（C形鋳物）
                hf.add(box(1.36, 0.12, 0.62, mats.frameTeal, tx, DF + 0.22, s * 1.02));
                hf.add(box(1.02, 1.02, 0.26, mats.frameBlue, tx, DY + 0.05, s * 0.90), box(0.80, 0.24, 0.40, mats.frameBlue, tx, DY + 0.62, s * 0.86));
                [0.200, -0.200].forEach(function (dy, i) {
                    const b = zroll(0.205, 0.045, mats.workRoll, tx, DY + dy, zk + (i ? s * 0.046 : 0), 40);
                    Z.addRollRotationMark(b, 0.17, 0.026, mats.safetyOrange);
                    head.add(b);
                    processRolls.push({ mesh: b, radius: 0.205, inverted: i === 0 });
                    hf.add(zroll(0.075, 0.24, mats.galvSteel, tx, DY + dy, s * 0.74, 20));
                    const fl = Z.makeBoltedFlange(0.15, 0.06, 8, mats.galvSteel, mats.darkSteel);
                    fl.position.set(tx, DY + dy, s * 1.06);
                    hf.add(fl);
                });
                // ギャップ・ラップ調整ジャッキ
                hf.add(post(0.045, 0.34, mats.brass, tx - 0.28, DY + 0.90, s * 0.88, 16), post(0.09, 0.03, mats.safetyYellow, tx - 0.28, DY + 1.08, s * 0.88, 18));
                // 屑案内シュート・スクラップチョッパー
                const sh = box(0.60, 0.03, 0.42, mats.galvSteel, tx + 0.62, DY - 0.20, s * 0.60);
                sh.rotation.z = -0.5;
                tg.add(sh);
                // 切り落とした耳くず（刃からシュートへ垂れる細い帯）
                const ear = new THREE.Group();
                [[0.10, -0.03, 0.30, -0.20], [0.34, -0.12, 0.28, -0.55], [0.55, -0.27, 0.26, -0.75]].forEach(function (q) {
                    const e = box(q[2], 0.010, 0.036, mats.scrapSteel || mats.galvSteel, tx + q[0], DY + q[1], s * (TRIM_HALF + 0.022));
                    e.rotation.z = q[3];
                    ear.add(e);
                });
                Z.compactGroup(ear);
                Z.compactGroup(hf);
                head.add(hf, ear);
                tg.add(head);
                heads.push({ g: head, s: s, ear: ear });
                const ck = zroll(0.13, 0.24, mats.safetyOrange, tx + 0.98, DF + 0.24, s * 0.66, 20);
                tg.add(ck);
                processRolls.push({ mesh: ck, radius: 0.13 });
                for (let k = 0; k < 4; k++) {
                    const t = box(0.05, 0.03, 0.24, mats.chromeRoll, Math.cos(k * Math.PI / 2) * 0.135, Math.sin(k * Math.PI / 2) * 0.135, 0);
                    t.rotation.z = k * Math.PI / 2;
                    ck.add(t);
                }
                tg.add(box(0.44, 0.40, 0.06, mats.frameTeal, tx + 0.98, DF + 0.26, s * 0.83));
            });
            const tm = Z.makeCoolingMotor(0.22, 0.52, mats.motorBody, mats.darkSteel);
            tm.position.set(tx, DY - 0.20, -1.62);
            tg.add(tm, zroll(0.05, 0.40, mats.galvSteel, tx, DY - 0.20, -1.24, 16), box(0.50, DY - 0.44 - DF, 0.5, mats.darkSteel, tx, (DY - 0.44 + DF) / 2, -1.62));
            Z.mergeDirect(tg, processRolls.map(function (r) { return r.mesh; }));
            tag(tg, id);
            root.add(tg);
            return {
                group: tg,
                /** 刃の位置（板中心からの距離 m）。範囲外と不正値は安全な範囲へ直す */
                setHalfWidth: function (half) {
                    const h = isFinite(half) ? Math.max(0.40, Math.min(0.74, half)) : TRIM_HALF;
                    heads.forEach(function (q) { q.g.position.z = q.s * (h - TRIM_HALF); });
                    return h;
                },
                setTrimming: function (on) { heads.forEach(function (q) { q.ear.visible = Boolean(on); }); }
            };
        }

        /** 尾端押えロール（リール下流側の片持ち柱から降りる）。cr:可動部の親、cf:結合する固定部 */
        function buildTailSnubber(cr, cf, EX, CY, restAngle) {
            const SP = [1.62, 1.05];
            const sn = new THREE.Group();
            sn.position.set(EX + SP[0], CY + SP[1], 0);
            const SL = 1.08;
            const SR = 0.11;
            const snF = new THREE.Group();
            snF.add(zroll(0.065, 1.96, mats.safetyYellow, 0, 0, -0.22, 22));
            [-0.67, 0.67].forEach(function (z) { snF.add(Z.makeArmPlate([[0, 0], [SL * 0.5, 0.06], [SL, 0]], 0.18, 0.10, 0.045, mats.safetyYellow, z), zroll(0.05, 0.07, mats.darkSteel, SL, 0, z, 18)); });
            snF.add(zroll(0.040, 1.30, mats.safetyYellow, SL * 0.5, 0.07, 0, 16), Z.makeArmPlate([[0, 0], [-0.30, -0.10]], 0.15, 0.10, 0.05, mats.safetyYellow, -1.10));
            Z.compactGroup(snF);
            sn.add(snF);
            const snRoll = zroll(SR, 1.24, mats.rubberBelt, SL, 0, 0, 28);
            sn.add(snRoll);
            const snCyl = Z.createActuator(mats, 0.052, 0.62, mats.safetyOrange);
            cr.add(sn, snCyl.group);
            // 駆動側の片持ち柱（操作側はコイル抜出しのため開放）
            cf.add(box(0.34, CY + SP[1] + 0.12, 0.34, mats.frameTeal, EX + SP[0], (CY + SP[1] + 0.12) / 2, -1.52), box(0.72, 0.06, 0.72, mats.darkSteel, EX + SP[0], 0.03, -1.52));
            cf.add(zroll(0.12, 0.34, mats.frameTeal, EX + SP[0], CY + SP[1], -1.22, 28), box(0.40, 0.12, 0.12, mats.frameTeal, EX + SP[0] + 0.24, CY + 0.42, -1.44));
            function setSnubber(engage, coilR) {
                const r = isFinite(coilR) && coilR > 0 ? Math.min(0.88, Math.max(0.262, coilR)) : 0.88;
                const rest = isFinite(restAngle) ? restAngle : 2.02;   // 退避角
                const d = Math.hypot(SP[0], SP[1]);
                const Rr = r + SR;
                const k = (SL * SL + d * d - Rr * Rr) / (2 * SL * d);
                const on = Math.atan2(-SP[1], -SP[0]) - Math.acos(Math.max(-1, Math.min(1, k))) + Math.PI * 2;
                const a = rest + (on - rest) * clamp01(engage);
                sn.rotation.z = a;
                const c = Math.cos(a);
                const s = Math.sin(a);
                snCyl.set([EX + SP[0] + 0.40, CY + 0.42, -1.10], [EX + SP[0] - 0.30 * c + 0.10 * s, CY + SP[1] - 0.30 * s - 0.10 * c, -1.10]);
            }
            return { set: setSnubber, roll: snRoll };
        }

        /** デッキの床板と梁。holes: [{x0,x1,z0,z1}] の開口では、床板と梁を切る。beams: 流れ方向の梁の Z */
        function deckFrame(d, o, holes, beams) {
            const w = o.x1 - o.x0;
            Z.tileFloor(o.x0, o.x1, -o.half, o.half, holes, function (a, b, x, z) { d.add(box(a, 0.05, b, mats.checkerPlate || mats.galvSteel, x, o.y - 0.025, z)); });
            const spans = function (a, b, cuts) {               // a〜b から cuts を除いた残り
                return cuts.sort(function (p, q) { return p[0] - q[0]; }).reduce(function (r, c) {
                    const l = r.pop();
                    if (!l || c[1] <= l[0] || c[0] >= l[1]) return l ? r.concat([l]) : r;
                    return r.concat(c[0] > l[0] ? [[l[0], c[0]]] : [], [[c[1], l[1]]].filter(function (q) { return q[1] > q[0] + 0.02; }));
                }, [[a, b]]);
            };
            beams.forEach(function (z) {
                spans(o.x0, o.x1, holes.filter(function (h) { return z > h.z0 - 0.08 && z < h.z1 + 0.08; }).map(function (h) { return [h.x0, h.x1]; })).forEach(function (q) {
                    const b = Z.makeIBeam(q[1] - q[0], 0.24, 0.16, 0.022, 0.016, mats.industrialGreenSteel, 'x');
                    b.position.set((q[0] + q[1]) / 2, o.y - 0.17, z);
                    d.add(b);
                });
            });
            const n = Math.max(1, Math.round(w / 1.2));
            for (let i = 0; i <= n; i++) {
                const x = o.x0 + 0.05 + (w - 0.1) / n * i;
                spans(-o.half + 0.1, o.half - 0.1, holes.filter(function (h) { return x > h.x0 - 0.05 && x < h.x1 + 0.05; }).map(function (h) { return [h.z0 - 0.02, h.z1 + 0.02]; })).forEach(function (q) {
                    d.add(box(0.09, 0.14, q[1] - q[0], mats.industrialGreenSteel, x, o.y - 0.13, (q[0] + q[1]) / 2));
                });
            }
        }
        /** デッキに据え付けるブライドル（中心 x）のための開口 [x0, x1, z0, z1] */
        function bridleHole(x, count) { return count === 2 ? [x - 0.60, x + 0.48, -2.19, 1.02] : [x - 1.02, x + 1.02, -2.19, 1.02]; }

        function addDeck(o) {
            const d = new THREE.Group();
            const w = o.x1 - o.x0;
            const mx = (o.x0 + o.x1) / 2;
            deckFrame(d, o, (o.holes || []).map(function (h) { return { x0: h[0], x1: h[1], z0: h[2], z1: h[3] }; }), [-o.half + 0.09, 0, o.half - 0.09]);
            (o.railSides || [-1, 1]).forEach(function (s) {
                d.add(Z.makeHandrail([o.x0 + 0.05, o.y, s * (o.half - 0.06)], [o.x1 - 0.05, o.y, s * (o.half - 0.06)], 1.05, mats.safetyYellow));
                d.add(box(w, 0.12, 0.02, mats.safetyYellow, mx, o.y + 0.06, s * (o.half - 0.05)));
            });
            o.cols.forEach(function (x, i) {
                [-1, 1].forEach(function (s) {
                    const z = s * (o.half - 0.18);
                    const c = Z.makeIBeam(o.y - 0.28, 0.26, 0.24, 0.026, 0.018, mats.industrialGreenSteel, 'y');
                    c.position.set(x, (o.y - 0.28) / 2, z);
                    d.add(c, box(0.46, 0.04, 0.46, mats.darkSteel, x, 0.02, z));
                    if (i % 2 === 0 && o.cols[i + 1]) {
                        d.add(Z.makeCylinderBetween([x, 0.25, z], [o.cols[i + 1], o.y - 0.4, z], 0.045, mats.industrialGreenSteel, 10));
                    }
                });
            });
            Z.compactGroup(d);
            root.add(d);
        }

        return {
            coilAt: coilAt,
            addLocalHmiStand: addLocalHmiStand,
            buildOperatorPulpit: buildOperatorPulpit,
            buildSteamEmitter: buildSteamEmitter,
            buildFumeFanUnit: buildFumeFanUnit,
            buildBridleUnit: buildBridleUnit,
            buildPor: buildPor,
            reelStripPoints: reelStripPoints,
            buildLeveler: buildLeveler,
            buildShear: buildShear,
            addWelderFrame: addWelderFrame,
            buildTrimmer: buildTrimmer,
            TRIM_HALF: TRIM_HALF,
            buildTailSnubber: buildTailSnubber,
            addDeck: addDeck,
            deckFrame: deckFrame,
            bridleHole: bridleHole
        };
    }

    global.ZRM.createLineUnits = createLineUnits;
})(window);
