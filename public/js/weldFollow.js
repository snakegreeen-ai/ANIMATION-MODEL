/**
 * V14 溶接点を追う視点
 * 注視点を溶接点に重ね、カメラも同じだけ動かす。追っている間も、ドラッグで見る向き、ホイールで距離を変えられる。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const OFFSET = Object.freeze([-4.2, 3.2, 9.0]);     // 追い始めた時の、溶接点から見たカメラの位置（m）
    const DIP = 2.0;                                     // 地下では、天井スラブに隠れないようにカメラを下げる量（m）
    const RATE = 6;                                      // 追いつく速さ（1/秒）
    const V_MAX = 90;                                    // 視点が動く速さの上限（m/s）。次の溶接へ戻る時に、急に飛ばないようにする

    function createWeldFollower(sceneMgr) {
        const cam = sceneMgr.camera.position;
        const target = sceneMgr.controls.target;
        let on = false;
        let settle = false;      // 決まった向きへ寄せている途中か
        let dip = 0;
        sceneMgr.controls.addEventListener('start', function () { settle = false; });

        return {
            isOn: function () { return on; },
            setOn: function (flag) {
                const next = Boolean(flag);
                if (next === on) return;
                on = next;
                sceneMgr.controls.lockTarget = next;      // 追っている間は、溶接点を中心に回す
                settle = next;
                dip = 0;
                if (next) sceneMgr.stopFly();
            },
            /** at = { x, y }。不正な位置では動かさない */
            update: function (dt, at) {
                if (!on || !at || !isFinite(at.x) || !isFinite(at.y) || !(dt > 0)) return false;
                const k = 1 - Math.exp(-RATE * Math.min(0.1, dt));
                const want = at.y < -0.3 ? -DIP : 0;
                const dd = (want - dip) * k * 0.5;
                dip += dd;
                const far = Math.hypot(at.x - target.x, at.y - target.y, target.z) * k;
                const q = k * Math.min(1, V_MAX * Math.min(0.1, dt) / Math.max(1e-6, far));
                const mx = (at.x - target.x) * q;
                const my = (at.y - target.y) * q;
                const mz = -target.z * q;
                target.x += mx; target.y += my; target.z += mz;
                cam.x += mx; cam.y += my + dd; cam.z += mz;
                if (settle) {
                    const e = [target.x + OFFSET[0] - cam.x, target.y + OFFSET[1] + dip - cam.y, target.z + OFFSET[2] - cam.z];
                    cam.x += e[0] * k; cam.y += e[1] * k; cam.z += e[2] * k;
                    if (Math.hypot(e[0], e[1], e[2]) < 0.05) settle = false;
                }
                return true;
            }
        };
    }

    global.ZRM.createWeldFollower = createWeldFollower;
})(window);
