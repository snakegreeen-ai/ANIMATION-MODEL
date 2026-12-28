/**
 * V23 台車に載るコイルの場所（動作箇所を追う視点で使う）
 * コイルカーは受け台だけが上がるため、車体を追うと、リールへ挿入する時にコイルが画面の上へ外れる。
 * そこで台車を見せるカットでは、車体ではなくコイルの中心を注目点にする。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const LOADED = 0.1;          // これより大きければ、コイルが載っている（m）

    // 機器ID → コイルの入れ物。seat: 空の時も、受け台に載せた時の中心を示しているか
    const HOLDERS = Object.freeze({
        zrm: Object.freeze({
            entry_coil_car: function (m) { return [m.coilAndStrip.entryTransferCoil]; },
            left_coil_car: function (m) { return [m.coilAndStrip.smallTransferCoil, m.coilAndStrip.leftTransferCoil]; },
            right_coil_car: function (m) { return [m.coilAndStrip.exitTransferCoil]; }
        }),
        pltcm: Object.freeze({
            pltcm_entry_cars: function (m) { return m.carCoils; },
            pltcm_skid_transfer: function (m) { return [m.transferCoil]; },
            pltcm_exit_coil_car: function (m) { return [m.exitCarCoil]; }
        }),
        cgl: Object.freeze({
            cgl_entry_cars: function (m) { return m.carCoils; },
            cgl_entry_transfer: function (m) { return [m.transferCoil]; },
            cgl_exit_cars: function (m) { return m.exitTransfer.carCoils; },
            cgl_exit_transfer: function (m) { return [m.exitTransfer.transferCoil]; }
        }),
        hsm: Object.freeze({ hsm_coil_car: function (m) { return m.coiler.dcs.map(function (d) { return d.coil; }); } })
    });
    const own = function (o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); };

    /** 今のラインの模型から、機器 id に載るコイルの一覧 [{ mesh, loaded }] を返す。コイルを載せない機器なら空 */
    Z.focusCoils = function (line, id, model) {
        if (!model || !own(HOLDERS, line) || !own(HOLDERS[line], id)) return [];
        return HOLDERS[line][id](model).filter(Boolean).map(function (c) {
            return { mesh: c.group || c.mesh, loaded: c.getRadius() > LOADED, seat: line === 'pltcm' || line === 'cgl' };
        });
    };
})(window);
