/**
 * V14 帯鋼の強調と溶接点の追跡（PLTCM / CGL 共用。V12 の PLTCM 用を分けたもの）
 * ・先行材と後続材を色で見分ける。溶接点には光る線と札を付ける
 * ・溶接点の位置は「帯鋼区間の番号 + その区間の中の割合」で表す
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 帯鋼を見分けやすくするための専用材質。setEmphasis で「色分け」と「鋼板そのままの色」を切り替える */
    function createStripLineMaterial(steel) {
        const m = steel.clone();
        m.userData = Object.assign({}, steel.userData, { stripTint: true });
        function set(on) {
            const k = Boolean(on);
            m.vertexColors = k;
            m.metalness = k ? 0.30 : steel.metalness;
            m.roughness = k ? 0.36 : steel.roughness;
            m.color.set(k ? '#ffffff' : '#cfd4d8');
            m.emissive.set(k ? '#50606c' : '#000000');
            m.emissiveIntensity = k ? 0.16 : 0;
            m.needsUpdate = true;
        }
        set(true);
        return { material: m, setEmphasis: set };
    }

    /** 溶接点の目印。板幅いっぱいの光る線と検出穴、遠くからも読める札（地下にあっても見える） */
    function createWeldMark(name) {
        const g = new THREE.Group();
        g.name = name;
        const lineMat = new THREE.MeshBasicMaterial({ color: 0xff3d2e, toneMapped: false });
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.030, 1.24), lineMat);
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.034, 20), new THREE.MeshBasicMaterial({ color: 0x101418 }));
        hole.position.set(0.16, 0, 0);
        const plate = new THREE.Group();
        plate.add(seam, hole);
        const cv = document.createElement('canvas');
        cv.width = 256; cv.height = 128;
        const c = cv.getContext('2d');
        c.fillStyle = '#ff3d2e';
        c.strokeStyle = '#ffffff';
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(12, 8); c.lineTo(244, 8); c.lineTo(244, 82); c.lineTo(152, 82); c.lineTo(128, 120); c.lineTo(104, 82); c.lineTo(12, 82);
        c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#ffffff';
        c.font = 'bold 54px "Yu Gothic UI", "Meiryo", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('溶接点', 128, 47);
        const tex = new THREE.CanvasTexture(cv);
        tex.encoding = THREE.sRGBEncoding;
        const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false }));
        tag.center.set(0.5, 0);
        tag.scale.set(0.085, 0.0425, 1);
        tag.renderOrder = 20;
        g.add(plate, tag);
        g.traverse(function (o) { o.userData.noPick = true; o.userData.noShadow = true; o.userData.noCull = true; o.castShadow = false; });
        g.visible = false;
        return {
            group: g,
            /** 溶接している間は、火花が見えるように目印を隠す */
            setHidden: function (f) { plate.visible = tag.visible = !f; },
            /** at=[x, y, 向きx, 向きy]、w=板幅倍率 */
            place: function (at, w, half) {
                g.position.set(at[0], at[1], 0);
                plate.rotation.z = Math.atan2(at[3], at[2]);
                plate.scale.set(1, Math.max(1, half / 0.012), w);
                tag.position.y = 0.10;
            }
        };
    }

    const NOTCH = 0.075;        // 切欠きの半分の長さ(m)

    /**
     * 通板順に並べた帯鋼区間 order の上で、溶接点を追う。
     * o: { name, order, upstream: 溶接機より上流の帯鋼, home: [x, y]（溶接機の位置） }
     */
    function createStripTracker(root, o) {
        const Z = global.ZRM;
        const order = o.order;
        const total = order.length;
        const mark = createWeldMark(o.name);
        root.add(mark.group);
        const aheadMark = createWeldMark(o.name + '_ahead');      // 先に進んでいる、1つ前の溶接点
        root.add(aheadMark.group);
        const num = function (v, d) { const n = Number(v); return isFinite(n) ? n : d; };
        const lengthOf = function (i) { return Z.stripPathLength(order[i].getPoints() || []); };
        const cleanPos = function (u) { return Math.max(0, Math.min(total, num(u, 0))); };
        let weldPos = null;
        let point = null;
        let emphasis = true;

        function stationAt(i, x, y) {
            const list = order[i].getPoints();
            const d = Z.stripDistanceAtX(list, x, y, 0.12);
            return i + (d < 0 ? 0 : Math.min(0.9999, d / Z.stripPathLength(list)));
        }
        /** 位置 a から b まで、実際の帯鋼の長さに沿って割合 k だけ進んだ位置 */
        function weldTravel(a, b, k) {
            const u0 = cleanPos(a);
            const u1 = Math.max(u0, cleanPos(b));
            let sum = 0;
            const part = [];
            for (let i = Math.floor(u0); i < u1 && i < total; i++) {
                const f0 = Math.max(0, u0 - i);
                const f1 = Math.min(1, u1 - i);
                const len = lengthOf(i) * (f1 - f0);
                part.push([i, f0, f1, len]);
                sum += len;
            }
            let left = sum * Z.clamp01(k);
            for (let n = 0; n < part.length; n++) {
                const q = part[n];
                if (left <= q[3] || n === part.length - 1) return q[0] + q[1] + (q[2] - q[1]) * (q[3] > 1e-9 ? Math.min(1, left / q[3]) : 1);
                left -= q[3];
            }
            return u1;
        }
        /**
         * 溶接点の位置に合わせて、帯鋼の板幅・板厚・色を切り替える。戻り値は溶接点 [x, y, 向きx, 向きy]（無ければ null）
         * u=null は溶接点なし（全区間が down の寸法）。up / down = { w, t, c }。notch: 溶接部の板端を切り欠いてあるか
         */
        function setWeldPosition(u, up, down, showMark, notch, feed) {
            const none = typeof u !== 'number' || !isFinite(u);
            const pos = none ? -1 : cleanPos(u);
            const at = Math.floor(pos);
            const lead = feed || up;                                // 溶接機より上流の板（溶接の前は、次のコイル）
            o.upstream.forEach(function (s) { s.setScale(lead.w, lead.t, lead.c); });
            order.forEach(function (s, i) {
                if (i !== at) { const q = i < at ? up : down; s.setScale(q.w, q.t, q.c); return; }
                const d = (pos - at) * lengthOf(i);
                const list = [{ d: 0, w: up.w, t: up.t, c: up.c }];
                if (notch) {
                    const w = Math.min(up.w, down.w) - 0.10;      // ノッチャーで板端を切り欠いた所
                    list.push({ d: Math.max(0, d - NOTCH), w: w, t: up.t, c: up.c }, { d: d + NOTCH, w: down.w, t: down.t, c: down.c });
                } else list.push({ d: d, w: down.w, t: down.t, c: down.c });
                s.setProfile(list);
            });
            const p = none || at >= total ? null : Z.pointAlongStrip(order[at].getPoints(), (pos - at) * lengthOf(at));
            mark.group.visible = Boolean(p && showMark !== false && emphasis);
            if (p) mark.place(p, Math.min(up.w, down.w), 0.007 * Math.max(up.t, down.t) + 0.004);
            weldPos = none ? null : pos;
            point = p;
            return p;
        }
        /** 1つ前の溶接点の目印。前後の板が同じ寸法の時だけ使うため、板の形は変えない */
        function setAheadWeld(u, w, t) {
            const on = typeof u === 'number' && isFinite(u) && u >= 0 && u < total;
            const i = Math.floor(u);
            const p = on ? Z.pointAlongStrip(order[i].getPoints(), (u - i) * lengthOf(i)) : null;
            aheadMark.group.visible = Boolean(p && emphasis);
            if (p) aheadMark.place(p, num(w, 1), 0.007 * num(t, 1) + 0.004);
        }
        return {
            total: total,
            lengthOf: lengthOf,
            setAheadWeld: setAheadWeld,
            aheadMark: aheadMark,
            mark: mark,
            stationAt: stationAt,
            weldTravel: weldTravel,
            setWeldPosition: setWeldPosition,
            getWeldPosition: function () { return weldPos; },
            /** 追従する視点の行き先。溶接点が無い間は、次に溶接する場所（溶接機） */
            getWeldPoint: function () { return point ? { x: point[0], y: point[1], live: true } : { x: o.home[0], y: o.home[1], live: false }; },
            setEmphasis: function (on) { emphasis = Boolean(on); if (!emphasis) mark.group.visible = aheadMark.group.visible = false; },
            getEmphasis: function () { return emphasis; }
        };
    }

    /**
     * 速度の計算に使う、帯鋼区間の長さ（m）。loopers: { 区間の番号: ルーパー }
     * ルーパーは、台車の位置 0〜1 を10等分した時の長さを測る。終わったら中央へ戻す
     */
    function measureStripFlow(tracker, loopers) {
        const len = [];
        const loop = {};
        for (let i = 0; i < tracker.total; i++) {
            if (!loopers[i]) { len.push(tracker.lengthOf(i)); continue; }
            len.push(0);
            loop[i] = [];
            for (let k = 0; k <= 10; k++) { loopers[i].setPos(k / 10); loop[i].push(tracker.lengthOf(i)); }
            loopers[i].setPos(0.5);
        }
        return Object.freeze({ len: len, loop: loop });
    }

    global.ZRM.measureStripFlow = measureStripFlow;
    global.ZRM.createStripLineMaterial = createStripLineMaterial;
    global.ZRM.createStripTracker = createStripTracker;
})(window);
