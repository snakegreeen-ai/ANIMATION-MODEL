/**
 * V22 動作箇所を追う視点（見学・学習・「工程を追う」で共用）
 * カット割り（focusData.js）に沿って、今動いている機器や溶接点へ視点を寄せ、動きに合わせて付いていく。
 * カメラの位置は、機器ごとに決めた見やすい向き（機器データの視点、またはカット割りの指定）を保つ。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const THREE = global.THREE;

    const LAG_SEC = 0.36;        // 動く部品に追いつくまでの遅れ（秒）。大きいほど、ゆっくり動き出す
    const V_MAX = 30;            // 注目点が動く速さの上限（m/s）
    const TURN_RATE = 0.82;      // カットの移り変わりで、向きを変える速さの目安（ラジアン/秒）。速いと酔う
    const CUT_SEC = Object.freeze([1.0, 3.6]);   // 移り変わりにかける時間の範囲（秒）
    const LOOK_SEC = 0.12;       // 動いている部品を調べる間隔（秒）
    const STILL_SEC = 1.6;       // 追っている部品が、これだけ止まったら、ほかの動く部品へ移る
    const MOVE_MIN = 0.012;      // 動いているとみなす移動量（m）。ロールの回転による揺れは含めない
    const JUMP = 7;              // これより大きく飛んだら、別の物に入れ替わったとみなす（m）
    const PART_MAX = 2.6;        // 追う部品の大きさの上限（m）。ガーダーや長い帯の中心は、見せたい所と離れるため
    const CARRY_SEC = 0.4;       // カットが替わる瞬間の速さを、この時間で抜いていく（急に止まって見えないように）
    const SWAY = 0.10;           // 止まっている機器を見せる時に、回り込む角度（ラジアン。左右それぞれ）
    const SWAY_SEC = 14;
    const DIP = 2.0;             // 地下の溶接点を見る時に、天井スラブを避けて下げる量（m）
    const TALL = 1.4;            // 画面の縦横比がこれより小さい（縦長の）時は、左右がはみ出さないように離れて見る
    const WELD_OFF = Object.freeze([-3.6, 2.7, 7.4]);

    const smooth = function (t) { const x = Math.max(0, Math.min(1, t)); return x * x * x * (x * (x * 6 - 15) + 10); };
    const isPoint = function (p) { return Array.isArray(p) && p.length === 3 && p.every(function (v) { return typeof v === 'number' && isFinite(v); }); };

    /** 注目点から見たカメラの向き（方位・見下ろす角度・距離） */
    const polar = function (dx, dy, dz) {
        const flat = Math.hypot(dx, dz);
        return { az: Math.atan2(dx, dz), el: Math.atan2(dy, flat), d: Math.hypot(flat, dy) };
    };
    const near = function (a) { return Math.atan2(Math.sin(a), Math.cos(a)); };       // 近い回り方へ直す

    /**
     * @param {Object} o { meshesOf(id), equipmentOf(id), viewOf(key), weldPoint(), setSee({xray,floor,elec}), onShot(id|'weld'|null), getSide()（札でふさがる幅の割合 0〜0.5） }
     */
    function createFocusFollower(sceneMgr, o) {
        const cam = sceneMgr.camera;
        const eye = cam.position;
        const target = sceneMgr.controls.target;
        const still = Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
        let list = [];
        let byStep = true;           // true: 工程の進み具合で切り替える / false: 秒数で順に回る
        let on = false;
        let held = false;            // 利用者が視点を動かしたので、止めている
        let index = -1;
        let shotSec = 0;
        let clock = 0;
        let blend = 1;               // 前のカットからの移り変わり 0→1
        let blendSec = 1;
        let lookSec = 0;
        let seeKey = '';
        let part = null;             // 追っている部品
        let idle = 0;
        let seen = new Map();        // 部品 → 前に調べた時の中心
        let frame = null;            // 今のカットの { target, off, see, weld, id }
        const spot = new THREE.Vector3();        // 注目点（なめらかにした後）
        const goal = new THREE.Vector3();        // 注目点の行き先
        const speed = new THREE.Vector3();       // 注目点が今動いている速さ
        const fromEye = new THREE.Vector3();
        const carry = new THREE.Vector3();       // カットが替わる瞬間の、注目点の速さ
        const lastTarget = new THREE.Vector3();
        const pace = new THREE.Vector3();        // 画面の中心が動いている速さ
        let paced = false;                       // pace が使えるか（続けて2コマ動かした後）
        let tracked = false;
        let fromDir = null;                      // 移り変わりの始めの向き
        const fromTarget = new THREE.Vector3();
        const wantEye = new THREE.Vector3();
        const wantTarget = new THREE.Vector3();
        const side = new THREE.Vector3();
        const v = new THREE.Vector3();

        /** カットの指定を、注目点・カメラの向き・透かす物へ直す。使えない指定は null */
        function resolve(shot) {
            if (!shot) return null;
            if (shot.id === 'weld') {
                return o.weldPoint() ? { id: 'weld', weld: true, target: null, off: isPoint(shot.off) ? shot.off : WELD_OFF, see: {} } : null;
            }
            if (shot.view) {
                const w = o.viewOf(shot.view);
                return w && isPoint(w.pos) && isPoint(w.target)
                    ? { id: null, weld: false, target: w.target, off: w.pos.map(function (p, i) { return p - w.target[i]; }), see: { xray: Boolean(w.xray), floor: Boolean(w.floor), elec: Boolean(w.elec) }, fixed: true } : null;
            }
            const eq = o.equipmentOf(shot.id);
            if (!eq || !isPoint(eq.cameraPos) || !isPoint(eq.cameraTarget)) return null;
            const at = isPoint(shot.at3) ? shot.at3 : eq.cameraTarget;
            return {
                id: eq.id, weld: false, target: at,
                off: isPoint(shot.off) ? shot.off : eq.cameraPos.map(function (p, i) { return p - eq.cameraTarget[i]; }),
                up: shot.up > 0 ? shot.up : 0,
                see: { xray: Boolean(shot.xray || eq.insideMill), floor: Boolean(shot.floor || eq.floorContext === 'basement'), elec: eq.floorContext === 'electrical' },
                fixed: Boolean(shot.fixed)
            };
        }
        function centerOf(mesh, out) {
            const g = mesh.geometry;
            if (!g.boundingSphere) g.computeBoundingSphere();
            mesh.updateWorldMatrix(true, false);
            return out.copy(g.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
        }
        function shown(m) { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; }

        /** 動いている部品を探す。追っている部品が動いているうちは替えない */
        function look(sec) {
            if (!frame || frame.weld || frame.fixed || !frame.id) return;
            const now = new Map();
            let best = null;
            let size = 0;
            let kept = false;
            o.meshesOf(frame.id).forEach(function (m) {
                if (!m.geometry || m.isInstancedMesh || !shown(m)) return;
                const c = centerOf(m, new THREE.Vector3());
                const r = m.geometry.boundingSphere.radius;
                now.set(m, c);
                const was = seen.get(m);
                if (!was || !(r <= PART_MAX) || !isFinite(c.x + c.y + c.z)) return;
                const d = c.distanceTo(was);
                if (d < MOVE_MIN || d > JUMP) return;
                if (m === part) kept = true;
                // 大きさが同じなら、今の注目点に近い物を選ぶ
                const score = r - Math.min(1, c.distanceTo(spot) / 40);
                if (!best || score > size) { best = m; size = score; }
            });
            if (part && (!now.has(part) || (seen.has(part) && now.get(part).distanceTo(seen.get(part)) > JUMP))) part = null;
            seen = now;
            idle = kept ? 0 : idle + sec;
            if (best && (!part || idle > STILL_SEC)) { part = best; idle = 0; }
        }
        function place(sec) {
            if (frame.weld) {
                const w = o.weldPoint();
                if (w && isFinite(w.x) && isFinite(w.y)) goal.set(w.x, w.y, 0);
                frame.dip = w && w.y < -0.3 ? DIP : 0;
                frame.see = { floor: Boolean(w && w.y < -0.3), xray: Boolean(w && w.xray), elec: false };
            } else if (part) { goal.copy(centerOf(part, v)); goal.y += frame.up; }
            if (!(sec > 0)) { spot.copy(goal); speed.set(0, 0, 0); return; }
            // ばねとダンパーのように近づける（動き出しと止まり際で、急に速さが変わらない）
            const w = 2 / LAG_SEC;
            const x = w * sec;
            const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
            v.copy(spot).sub(goal).clampLength(0, V_MAX * LAG_SEC);
            const gx = spot.x - v.x, gy = spot.y - v.y, gz = spot.z - v.z;
            side.copy(speed).addScaledVector(v, w).multiplyScalar(sec);
            speed.addScaledVector(side, -w).multiplyScalar(e);
            v.add(side).multiplyScalar(e);
            spot.set(gx + v.x, gy + v.y, gz + v.z);
        }
        function aim() {
            const sway = still || part || frame.weld || frame.fixed ? 0 : SWAY * (smooth(Math.min(1, shotSec / SWAY_SEC)) * 2 - 1);
            frame.turn += (sway - frame.turn) * 0.05;
            const c = Math.cos(frame.turn);
            const s = Math.sin(frame.turn);
            const f = frame.off;
            frame.low += ((frame.dip || 0) - frame.low) * 0.06;
            wantTarget.copy(spot);
            const back = frame.fixed || !(cam.aspect > 0) ? 1 : Math.min(TALL, Math.max(1, TALL / cam.aspect));
            wantEye.set(spot.x + (f[0] * c + f[2] * s) * back, spot.y + f[1] * back - frame.low, spot.z + (f[2] * c - f[0] * s) * back);
            // 札が左をふさぐ分だけ、見せたい物を右へ寄せる（向きは変えずに平行に動かす）
            const share = o.getSide();
            if (share > 0) {
                side.set(-(wantTarget.z - wantEye.z), 0, wantTarget.x - wantEye.x);
                if (side.lengthSq() > 1e-6) {
                    const d = wantTarget.distanceTo(wantEye);
                    side.normalize().multiplyScalar(-Math.min(0.5, share) * d * Math.tan(cam.fov * Math.PI / 360) * cam.aspect);
                    wantTarget.add(side);
                    wantEye.add(side);
                }
            }
        }
        function see() {
            const n = frame.see;
            const key = [n.xray, n.floor, n.elec].map(Boolean).join();
            if (key !== seeKey) { seeKey = key; o.setSee(n); }
        }
        function cut(i) {
            const f = resolve(list[i]);
            index = i;
            shotSec = 0;
            if (!f) return false;
            // 同じ物を続けて見せるカットでは、動かさない
            if (frame && !held && f.id !== null && f.id === frame.id && f.off.join() === frame.off.join()) return true;
            f.turn = still || f.weld || f.fixed ? 0 : -SWAY;
            f.low = 0;
            frame = f;
            part = null;
            seen = new Map();
            idle = 0;
            lookSec = 0;
            if (f.target) goal.fromArray(f.target);
            place(0);
            if (f.weld) f.low = f.dip;
            aim();
            sceneMgr.stopFly();
            fromEye.copy(eye);
            fromTarget.copy(target);
            blend = 0;
            carry.copy(paced ? pace : side.set(0, 0, 0)).clampLength(0, V_MAX);
            fromDir = polar(eye.x - target.x, eye.y - target.y, eye.z - target.z);
            const to = polar(wantEye.x - wantTarget.x, wantEye.y - wantTarget.y, wantEye.z - wantTarget.z);
            fromDir.toAz = to.az;                // 右回りか左回りかは、ここで決めて変えない（真裏へ回る時に、途中で入れ替わるのを防ぐ）
            fromDir.turn = near(to.az - fromDir.az);
            const turn = Math.max(Math.abs(fromDir.turn), Math.abs(to.el - fromDir.el));
            blendSec = Math.max(CUT_SEC[0], Math.min(CUT_SEC[1], Math.max(0.9 + fromTarget.distanceTo(wantTarget) / 30, turn / TURN_RATE)));
            see();
            o.onShot(f.id);
            return true;
        }
        /** 今出すカットの番号。step: 工程の進み具合 0〜1 */
        function pick(progress) {
            if (byStep) {
                // 後戻りはしない。次の工程へ移った直後、新しいカット割りが届くまでの間に、前の工程の最初へ戻ろうとするのを防ぐ
                let n = Math.max(0, index);
                list.forEach(function (s, i) { if (i > n && s.at <= progress + 1e-6) n = i; });
                return n;
            }
            const total = list.reduce(function (a, s) { return a + s.sec; }, 0);
            let t = clock % total;
            for (let i = 0; i < list.length; i++) { if (t < list[i].sec) return i; t -= list[i].sec; }
            return list.length - 1;
        }
        function clear() {
            on = held = false;
            list = [];
            index = -1;
            frame = part = null;
            seen = new Map();
            seeKey = '';
        }
        /** ほかの操作で視点が動いた後は、前の速さを引き継がない */
        function rest() { paced = tracked = false; }

        sceneMgr.controls.addEventListener('start', function () { api.hold(); });

        const api = {
            /**
             * カットの一覧を渡して始める。shots: [{ id | view, at: 進み具合 | sec: 秒数, off?, at3?, up?, xray?, floor?, fixed? }]
             * 使えるカットが1つも無ければ false
             */
            play: function (shots, stepMode) {
                const ok = (Array.isArray(shots) ? shots : []).filter(function (s) { return s && resolve(s) && (stepMode ? isFinite(s.at) : s.sec > 0); });
                if (!ok.length) return false;
                const keep = on && !held ? frame : null;
                if (!keep) rest();
                clear();
                frame = keep;                // 直前まで同じ物を見せていたなら、視点を動かさずに続ける
                list = ok;
                byStep = Boolean(stepMode);
                clock = 0;
                on = true;
                return true;
            },
            stop: function () { if (on) { clear(); o.onShot(null); } },
            /** 利用者が視点を動かした。次に play か go が呼ばれるまで、カメラに触らない */
            hold: function () { if (on && !held) { held = true; o.onHold(); } },
            /** 止めた所から、また追いかける */
            go: function () { if (on && held) { rest(); index = -1; frame = null; seeKey = ''; held = false; } return on; },
            isOn: function () { return on; },
            isHeld: function () { return held; },
            /** 毎コマ呼ぶ。progress: 工程の進み具合 0〜1、playing: 運転中か */
            update: function (dt, progress, playing) {
                if (!on || held || !(dt > 0)) return false;
                const sec = Math.min(0.1, dt);
                if (playing) { clock += sec; shotSec += sec; }
                const i = pick(isFinite(progress) ? progress : 0);
                // 移り変わりの途中では、次のカットへ飛ばない（工程が替わって一覧ごと替わった時は別）
                if (i !== index && (blend >= 1 || index < 0) && !cut(i)) return false;
                if (!frame) return false;
                if ((lookSec += sec) >= LOOK_SEC) { look(lookSec); lookSec = 0; }
                place(sec);
                aim();
                see();
                if (blend < 1) {
                    blend = Math.min(1, blend + sec / blendSec);
                    const k = smooth(blend);
                    // 向きは角度で回す（位置だけを直線で結ぶと、途中で注目点のすぐ横を通り、画面が大きく振れる）
                    const to = polar(wantEye.x - wantTarget.x, wantEye.y - wantTarget.y, wantEye.z - wantTarget.z);
                    const az = fromDir.az + (fromDir.turn + near(to.az - fromDir.toAz)) * k;
                    const el = fromDir.el + (to.el - fromDir.el) * k;
                    const d = fromDir.d + (to.d - fromDir.d) * k;
                    v.copy(carry).multiplyScalar(CARRY_SEC * (1 - Math.exp(-blend * blendSec / CARRY_SEC))).add(fromTarget);
                    target.lerpVectors(v, wantTarget, k);
                    target.y += Math.min(5, Math.max(0, fromEye.distanceTo(wantEye) - 12) * 0.12) * Math.sin(Math.PI * k);   // 遠くへ移る時は、機械の上を越えていく
                    eye.set(target.x + d * Math.cos(el) * Math.sin(az), target.y + d * Math.sin(el), target.z + d * Math.cos(el) * Math.cos(az));
                } else { eye.copy(wantEye); target.copy(wantTarget); }
                pace.copy(target).sub(lastTarget).divideScalar(sec);
                lastTarget.copy(target);
                paced = tracked;
                tracked = true;
                return true;
            },
            /** 試験と画面の表示用 */
            getState: function () {
                return { on: on, held: held, index: index, id: frame ? frame.id : null, moving: Boolean(part), spot: spot.toArray(), settled: blend >= 1, count: list.length, see: frame ? frame.see : null };
            }
        };
        return api;
    }

    global.ZRM.createFocusFollower = createFocusFollower;
})(window);
