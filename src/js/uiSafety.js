/**
 * V20 危険な場所の印。機器の位置へ、危険の種類を書いた札を重ねる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const FAR = 45;                   // これより遠い機器には出さない（m）
    const MAX = 14;                   // 1画面に出す札の数。多すぎると読めない
    const CHAR_W = 12.5;              // 札の1文字の幅と、左右の余白（画素）。重なりを、文字数から見積もる
    const PAD_W = 28;
    const MAX_W = 216;                // learn.css の max-width より少し広く取る
    const GAP_Y = 30;

    /**
     * @param {HTMLElement} layer
     * @param {Object} opt { sceneMgr, interactionMgr, onPick(id) }
     */
    function createHazardMarks(layer, opt) {
        const Z = global.ZRM;
        const make = Z.uiKit.make;
        const v = new THREE.Vector3();
        const pins = [];
        let items = [];
        let on = false;

        function pinAt(i) {
            if (pins[i]) return pins[i];
            const el = make('button', 'hazard-pin');
            el.type = 'button';
            el.addEventListener('click', function () { if (el.dataset.eqId) opt.onPick(el.dataset.eqId); });
            layer.appendChild(el);
            pins[i] = el;
            return el;
        }
        function setLine(list) {
            items = list.map(function (eq) {
                const h = Z.safety.hazardsFor(eq);
                // 電気室の盤は数が多いため、建屋の1つだけで代表させる
                if (!h.length || !Array.isArray(eq.labelPos) || eq.elec && eq.elecKind !== 'building') return null;
                const text = h.slice(0, 2).map(function (x) { return x.name; }).join('／') + (h.length > 2 ? ' ほか' : '');   // 長いと読めないため2つまで
                return { eq: eq, pos: new THREE.Vector3().fromArray(eq.labelPos), text: text, w: Math.min(MAX_W, text.length * CHAR_W + PAD_W) };
            }).filter(Boolean);
            update();
        }
        function hideFrom(i) { for (; i < pins.length; i++) pins[i].style.display = 'none'; }

        function update() {
            if (!layer) return;
            if (!on) { hideFrom(0); return; }
            const cam = opt.sceneMgr.camera;
            const im = opt.interactionMgr;
            const w = layer.clientWidth;
            const h = layer.clientHeight;
            const list = [];
            items.forEach(function (it) {
                const f = it.eq.floorContext;
                if (it.eq.insideMill && !im.getHousingTransparent() || f === 'basement' && !im.getFloor1Transparent() || f === 'electrical' && !im.getElecWallTransparent()) return;
                const d = it.pos.distanceTo(cam.position);
                if (!(d < FAR)) return;
                v.copy(it.pos).project(cam);
                if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.9) return;
                list.push({ it: it, d: d, x: (v.x * 0.5 + 0.5) * w, y: (0.5 - v.y * 0.5) * h });
            });
            // 近い機器を優先し、重なる札は出さない
            list.sort(function (a, b) { return a.d - b.d; });
            const used = [];
            list.forEach(function (p) {
                if (used.length >= MAX || used.some(function (q) { return Math.abs(q.x - p.x) < (q.it.w + p.it.w) / 2 && Math.abs(q.y - p.y) < GAP_Y; })) return;
                used.push(p);
            });
            used.forEach(function (p, i) {
                const el = pinAt(i);
                if (el.dataset.eqId !== p.it.eq.id) { el.dataset.eqId = p.it.eq.id; el.textContent = p.it.text; el.title = global.ZRM.nameLang.nameOf(p.it.eq); }
                el.style.display = 'block';
                el.style.transform = 'translate(-50%, -50%) translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
            });
            hideFrom(used.length);
        }
        return { setLine: setLine, update: update, setOn: function (flag) { on = Boolean(flag); update(); }, isOn: function () { return on; } };
    }

    global.ZRM.createHazardMarks = createHazardMarks;
})(window);
