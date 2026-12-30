/**
 * V13 描画装置（GPU）の停止からの復帰
 * 停止中は運転を進めずに待ち、復帰したら失われた反射・影を作り直す。
 * 一定時間たっても戻らない時は、ページを読み直して続きから再開する。
 * V30 画面を離れている間に止まった時は、戻った時から待ち始める（以前は、戻った直後に待たず読み直すことがあった）。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const WAIT_MS = 8000;

    /**
     * canvas  : 描画先（webglcontextlost / webglcontextrestored を発生させる要素）
     * opts    : { onLost, onRestored, canReload, reload, waitMs }
     */
    function createGpuGuard(canvas, opts) {
        const o = opts || {};
        const call = function (f) { return typeof f === 'function' ? f() : undefined; };
        const wait = typeof o.waitMs === 'number' && isFinite(o.waitMs) && o.waitMs > 0 ? o.waitMs : WAIT_MS;
        let lost = false;
        let timer = 0;
        let count = 0;

        function arm() {
            clearTimeout(timer);
            timer = setTimeout(function () {
                if (!lost) return;
                // 画面が隠れている間（スリープ等）は判断を延ばす
                if (global.document.hidden) { arm(); return; }
                if (call(o.canReload)) call(o.reload);
            }, wait);
        }
        global.document.addEventListener('visibilitychange', function () { if (lost && !global.document.hidden) arm(); });
        canvas.addEventListener('webglcontextlost', function (e) {
            e.preventDefault();                 // これを省くと、ブラウザは復帰を試みない
            if (lost) return;
            lost = true;
            count += 1;
            call(o.onLost);
            arm();
        });
        canvas.addEventListener('webglcontextrestored', function () {
            if (!lost) return;
            lost = false;
            clearTimeout(timer);
            call(o.onRestored);
        });
        return {
            isLost: function () { return lost; },
            getCount: function () { return count; }
        };
    }

    global.ZRM.createGpuGuard = createGpuGuard;
})(window);
