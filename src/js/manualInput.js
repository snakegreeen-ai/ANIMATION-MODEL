/**
 * V17 単独動作の入力の検査
 * 受け付ける項目名と範囲は、機器データの「単独で動かす」の一覧から作る。
 * 画面だけでなく、将来の外部入力（PLCなど）も同じ検査を通すことを想定している。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 戻り値 check(key, value) は、範囲に収めた数値。受け付けない時は null */
    function createManualCheck(equipmentList) {
        const table = new Map();
        (Array.isArray(equipmentList) ? equipmentList : []).forEach(function (eq) {
            (eq.actions || []).forEach(function (a) {
                if (typeof a.key !== 'string' || !isFinite(a.min) || !isFinite(a.max)) return;
                const old = table.get(a.key);
                table.set(a.key, old ? [Math.min(old[0], a.min), Math.max(old[1], a.max)] : [a.min, a.max]);
            });
        });
        return function (key, value) {
            if (typeof key !== 'string' || !table.has(key) || value === null || value === '' || typeof value === 'boolean') return null;
            const n = Number(value);
            if (!isFinite(n)) return null;
            const r = table.get(key);
            return Math.max(r[0], Math.min(r[1], n));
        };
    }

    global.ZRM.createManualCheck = createManualCheck;
})(window);
