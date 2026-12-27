/**
 * V17 3D画面の右端に置く、視点の補助（前の視点へ戻る・歩いて見る・拡大・縮小）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const LIMIT = 30;
    const NEAR = 0.05;            // これより近い視点は、同じ場所とみなす（m）
    const HINT = '左ドラッグで回転、右ドラッグで移動、ホイールでカーソルの場所へ拡大。クリックで選択、ダブルクリックで近づきます。';
    const WALK_HINT = 'W・A・S・Dキーで歩く、ドラッグで見回す、Shiftで速く、Escで終わる';

    /**
     * o.getSee() / o.setSee(状態) : 透過の状態を記録する・戻す
     * o.onLeave()                : 視点を移す直前（溶接点の追従などを止める）
     */
    function createViewTools(sceneMgr, o) {
        const $ = function (id) { return document.getElementById(id); };
        const back = $('btn-view-back');
        const walk = $('btn-walk');
        const hint = $('viewport-hint');
        const controls = sceneMgr.controls;
        let history = [];

        function refresh() { if (back) back.disabled = history.length === 0; }
        const far = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > NEAR; };

        /** 視点を移す直前に呼ぶ。今の視点を覚える */
        function remember() {
            const p = sceneMgr.getPose();
            const last = history[history.length - 1];
            if (last && !far(last.pos, p.pos) && !far(last.target, p.target)) return;
            history.push({ pos: p.pos, target: p.target, see: o.getSee(), walk: controls.isWalking() });
            if (history.length > LIMIT) history.shift();
            refresh();
        }
        function goBack() {
            const now = sceneMgr.getPose();
            let p = history.pop();
            while (p && !far(p.pos, now.pos) && !far(p.target, now.target)) p = history.pop();
            refresh();
            if (!p) return false;
            o.onLeave();
            showWalk(p.walk);
            o.setSee(p.see);
            sceneMgr.flyTo(p.pos, p.target, 600);
            return true;
        }
        function clear() { history = []; refresh(); }

        function showWalk(flag) {
            controls.setWalking(flag);
            if (walk) { walk.classList.toggle('is-active', flag); walk.setAttribute('aria-pressed', String(flag)); }
            if (hint) { hint.textContent = flag ? WALK_HINT : HINT; hint.hidden = !flag; }
        }
        /** 歩く視点を始める・終える。今見ている場所の手前の床に立つ */
        function setWalk(flag) {
            const on = Boolean(flag);
            if (on === controls.isWalking()) return;
            if (!on) { showWalk(false); return; }
            remember();
            o.onLeave();
            const c = sceneMgr.getPose();
            let dx = c.pos[0] - c.target[0];
            let dz = c.pos[2] - c.target[2];
            const len = Math.hypot(dx, dz);
            if (len < 0.1) { dx = 0; dz = 1; } else { dx /= len; dz /= len; }
            const d = Math.max(3, Math.min(9, len));
            const E = controls.EYE;
            o.setSee({});
            showWalk(true);
            sceneMgr.flyTo([c.target[0] + dx * d, E, c.target[2] + dz * d], [c.target[0], E, c.target[2]], 750);
        }

        const on = function (el, fn) { if (el) el.addEventListener('click', fn); };
        on(back, goBack);
        on(walk, function () { setWalk(!controls.isWalking()); });
        on($('btn-zoom-in'), function () { controls.zoomBy(-2); });
        on($('btn-zoom-out'), function () { controls.zoomBy(2); });
        if (hint) hint.textContent = HINT;
        refresh();

        return {
            remember: remember, back: goBack, clear: clear, setWalk: setWalk,
            /** ほかの視点へ移る時に、歩く視点だけを終える */
            leaveWalk: function () { if (controls.isWalking()) showWalk(false); },
            isWalking: controls.isWalking,
            depth: function () { return history.length; }
        };
    }

    global.ZRM.createViewTools = createViewTools;
})(window);
