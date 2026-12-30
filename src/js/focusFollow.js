/**
 * V22 動作箇所を追う視点（見学・学習・「工程を追う」で共用）
 * カット割り（focusData.js）に沿って、今動いている機器や溶接点へ視点を寄せ、動きに合わせて付いていく。
 * カメラの位置は、機器ごとに決めた見やすい向き（機器データの視点、またはカット割りの指定）を保つ。
 * V24 場面の切替えは、工程の進み具合のほかに、溶接点の位置（x・y）と、出側で切ってからの秒数（cut）でも決められる。
 * V23 リールのように回る機器を映す間は、カメラを完全に止める。台車を映す間は、車体ではなく載せたコイルを追う。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const THREE = global.THREE;

    const LAG_SEC = 0.36;        // 動く部品に追いつくまでの遅れ（秒）。大きいほど、ゆっくり動き出す
    const LEVEL_LAG = 1.5;       // 高さを決めて横へだけ追う時の遅れ（秒）。炉の中で、板の列を移るたびに画面が動くのを防ぐ
    const V_MAX = 30;            // 注目点が動く速さの上限（m/s）
    const TURN_RATE = 0.82;      // カットの移り変わりで、向きを変える速さの目安（ラジアン/秒）。速いと酔う
    const CUT_SEC = Object.freeze([1.0, 3.6]);   // 移り変わりにかける時間の範囲（秒）
    const LOOK_SEC = 0.12;       // 動いている部品を調べる間隔（秒）
    const STILL_SEC = 1.6;       // 追っている部品が、これだけ止まったら、ほかの動く部品へ移る
    const MOVE_MIN = 0.012;      // 動いているとみなす移動量（m）。ロールの回転による揺れは含めない
    const JUMP = 7;              // これより大きく飛んだら、別の物に入れ替わったとみなす（m）
    const PART_MAX = 2.6;        // 追う部品の大きさの上限（m）。ガーダーや長い帯の中心は、見せたい所と離れるため
    const CARRY_SEC = 0.4;       // カットが替わる瞬間の速さを、この時間で抜いていく（急に止まって見えないように）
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
     * @param {Object} o { meshesOf(id), equipmentOf(id), viewOf(key), weldPoint(), weldPos()（溶接点がラインに無ければ null）, stockPoint()（熱延で今圧延している板の中心 [x,y,z]。無ければ null）, cutAgo()（出側で切ってからの秒数。無ければ null）, coilsOf(id)（台車に載るコイル）, setSee({xray,floor,elec}), onShot(id|'weld'|null), getSide()（札でふさがる幅の割合 0〜0.5） }
     */
    function createFocusFollower(sceneMgr, o) {
        const cam = sceneMgr.camera;
        const eye = cam.position;
        const target = sceneMgr.controls.target;
        let list = [];
        let byStep = true;           // true: 工程の進み具合で切り替える / false: 秒数で順に回る
        let on = false;
        let held = false;            // 利用者が視点を動かしたので、止めている
        let index = -1;
        let said = null;             // 今映しているカット。工程が替わって一覧ごと替わった直後も、次のカットが決まるまで説明を残す
        let clock = 0;
        let blend = 1;               // 前のカットからの移り変わり 0→1
        let blendSec = 1;
        let lookSec = 0;
        let seeKey = '';
        let part = null;             // 追っている部品
        let idle = 0;
        let coil = null;             // 追っているコイル（入れ物）
        let parked = false;          // コイルを渡し終えた。渡した所を見続ける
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

        const isSpin = function (id) { return (global.ZRM.FOCUS_SPIN || []).indexOf(id) !== -1; };
        const isLoaded = function (m) { return o.coilsOf(frame.id).some(function (c) { return c.mesh === m && c.loaded; }); };

        /** カットの指定を、注目点・カメラの向き・透かす物へ直す。使えない指定は null */
        function resolve(shot) {
            if (!shot) return null;
            if (shot.id === 'weld') {
                return o.weldPoint() ? {
                    id: 'weld', weld: true, target: null, off: isPoint(shot.off) ? shot.off : WELD_OFF, see: {},
                    // level: 上下に何度も往復する所（炉・ルーパー）では、高さを決めて横へだけ追う。上下に追うと酔う
                    level: typeof shot.level === 'number' && isFinite(shot.level) ? shot.level : null, xray: Boolean(shot.xray), floor: Boolean(shot.floor)
                } : null;
            }
            if (shot.view) {
                const w = o.viewOf(shot.view);
                return w && isPoint(w.pos) && isPoint(w.target)
                    ? { id: null, weld: false, target: w.target, off: w.pos.map(function (p, i) { return p - w.target[i]; }), see: { xray: Boolean(w.xray), floor: Boolean(w.floor), elec: Boolean(w.elec), room: Boolean(w.room) }, fixed: true } : null;
            }
            const eq = o.equipmentOf(shot.id);
            if (!eq || !isPoint(eq.cameraPos) || !isPoint(eq.cameraTarget)) return null;
            const at = isPoint(shot.at3) ? shot.at3 : eq.cameraTarget;
            return {
                id: eq.id, weld: false, target: at,
                off: isPoint(shot.off) ? shot.off : eq.cameraPos.map(function (p, i) { return p - eq.cameraTarget[i]; }),
                up: shot.up > 0 ? shot.up : 0,
                see: { xray: Boolean(shot.xray || eq.insideMill), floor: Boolean(shot.floor || eq.floorContext === 'basement'), elec: eq.floorContext === 'electrical', room: global.ZRM.operatorRooms.hasRoom(shot.id) },
                // 回る機器は、部品を追うと視点も一緒に回って酔うため、動かさない
                fixed: Boolean(shot.fixed), spin: isSpin(eq.id),
                stock: Boolean(shot.stock)          // 圧延している板そのものを追う
            };
        }
        function centerOf(mesh, out) {
            const g = mesh.geometry;
            if (!g.boundingSphere) g.computeBoundingSphere();
            mesh.updateWorldMatrix(true, false);
            return out.copy(g.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
        }
        function shown(m) { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; }

        /** 台車に載るコイルを追う。戻り値: コイルを追っている（または、渡した所を見ている）か */
        function lookCoil(sec, now) {
            let best = null;
            let kept = null;
            o.coilsOf(frame.id).forEach(function (c) {
                if (!c.loaded && !c.seat) return;
                const p = c.mesh.getWorldPosition(new THREE.Vector3());
                const was = seen.get(c.mesh);
                now.set(c.mesh, p);
                if (c.mesh === coil) kept = c;
                const d = was ? p.distanceTo(was) : 0;
                if (d < MOVE_MIN || d > JUMP) return;
                if (!best || (c.loaded && !best.loaded)) best = c;      // 空の受け台より、載っている方を優先する
            });
            if (coil && frame.loaded && !(kept && kept.loaded)) parked = true;
            if (kept && best && best.mesh === coil) idle = 0; else idle += sec;
            // 渡し終えた後は、空の台車が戻る動きに釣られない。次のコイルが動き出したら移る
            if (best && (parked ? best.loaded : !coil || idle > STILL_SEC || (best.loaded && !frame.loaded))) {
                coil = best.mesh; parked = false; idle = 0; kept = best;
            }
            if (!coil) return false;
            if (!parked) frame.loaded = Boolean(kept && kept.loaded);
            return true;
        }
        /** 動いている部品を探す。追っている部品が動いているうちは替えない */
        function look(sec) {
            if (!frame || frame.weld || frame.fixed || frame.spin || frame.stock || !frame.id) return;
            const now = new Map();
            if (lookCoil(sec, now)) { seen = now; part = null; return; }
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
                const lost = Boolean(o.weldPos) && o.weldPos() === null;
                // 切り落とされて溶接点が無くなった時は、最後に見た所にとどまる（溶接機まで戻らない）
                if (w && isFinite(w.x) && isFinite(w.y) && !(lost && frame.met)) goal.set(w.x, frame.level === null ? w.y : frame.level, 0);
                if (!lost) frame.met = true;
                const low = frame.level === null && Boolean(w && w.y < -0.3);
                frame.dip = low ? DIP : 0;
                frame.see = { floor: frame.floor || low, xray: frame.xray || Boolean(w && w.xray), elec: false, room: false };
            } else if (frame.stock) {
                const p = o.stockPoint ? o.stockPoint() : null;
                if (p) goal.fromArray(p);           // 仕上圧延へ移って無くなった時は、最後に見た所にとどまる
            } else if (coil) {
                // 渡し終える瞬間の位置は、入れ物が動き出す前の値を残す
                if (!parked && (!frame.loaded || isLoaded(coil))) coil.getWorldPosition(goal);
            } else if (part) { goal.copy(centerOf(part, v)); goal.y += frame.up; }
            if (!(sec > 0)) { spot.copy(goal); speed.set(0, 0, 0); return; }
            // ばねとダンパーのように近づける（動き出しと止まり際で、急に速さが変わらない）
            const lag = frame.weld && frame.level !== null ? LEVEL_LAG : LAG_SEC;
            const w = 2 / lag;
            const x = w * sec;
            const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
            v.copy(spot).sub(goal).clampLength(0, V_MAX * lag);
            const gx = spot.x - v.x, gy = spot.y - v.y, gz = spot.z - v.z;
            side.copy(speed).addScaledVector(v, w).multiplyScalar(sec);
            speed.addScaledVector(side, -w).multiplyScalar(e);
            v.add(side).multiplyScalar(e);
            spot.set(gx + v.x, gy + v.y, gz + v.z);
        }
        function aim() {
            const f = frame.off;
            frame.low += ((frame.dip || 0) - frame.low) * 0.06;
            wantTarget.copy(spot);
            const back = frame.fixed || !(cam.aspect > 0) ? 1 : Math.min(TALL, Math.max(1, TALL / cam.aspect));
            wantEye.set(spot.x + f[0] * back, spot.y + f[1] * back - frame.low, spot.z + f[2] * back);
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
            const key = [n.xray, n.floor, n.elec, n.room].map(Boolean).join();
            if (key !== seeKey) { seeKey = key; o.setSee(n); }
        }
        /** 手前をふさぐ機器を薄くする。追うのをやめたら元へ戻す */
        function ghost(ids) { if (o.setGhost) o.setGhost(ids || []); }
        function cut(i) {
            const f = resolve(list[i]);
            index = i;
            if (!f) return false;
            said = list[i];
            // 同じ物を続けて見せるカットでは、動かさない
            if (frame && !held && f.id !== null && f.id === frame.id && !f.stock === !frame.stock && f.off.join() === frame.off.join() && f.level === frame.level) return true;
            f.low = 0;
            frame = f;
            part = coil = null;
            parked = false;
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
            ghost(list[i].ghost);
            o.onShot(f.id);
            return true;
        }
        /** 溶接点の位置や、切ってからの秒数で決まるカットの、条件がそろったか */
        function ready(s) {
            if (s.x !== undefined) {
                const w = o.weldPos && o.weldPos() !== null ? o.weldPoint() : null;
                if (!w || !(w.x >= s.x) || (s.y !== undefined && !(w.y >= s.y))) return false;
            }
            if (s.cut !== undefined) {
                const c = o.cutAgo ? o.cutAgo() : null;
                if (typeof c !== 'number' || !(c >= s.cut)) return false;
            }
            return true;
        }
        /** 今出すカットの番号。step: 工程の進み具合 0〜1 */
        function pick(progress) {
            if (byStep) {
                // 後戻りはしない。次の工程へ移った直後、新しいカット割りが届くまでの間に、前の工程の最初へ戻ろうとするのを防ぐ
                let n = Math.max(0, index);
                list.forEach(function (s, i) { if (i > n && s.at <= progress + 1e-6 && ready(s)) n = i; });
                return n;
            }
            const total = list.reduce(function (a, s) { return a + s.sec; }, 0);
            let t = clock % total;
            for (let i = 0; i < list.length; i++) { if (t < list[i].sec) return i; t -= list[i].sec; }
            return list.length - 1;
        }
        function clear() {
            on = held = false;
            ghost(null);
            list = [];
            index = -1;
            said = null;
            frame = part = coil = null;
            parked = false;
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
                const last = keep ? said : null;
                if (!keep) rest();
                clear();
                said = last;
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
            go: function () { if (on && held) { rest(); index = -1; said = frame = null; seeKey = ''; held = false; } return on; },
            isOn: function () { return on; },
            isHeld: function () { return held; },
            /** 今のカットの説明 { name, say }。say が null なら、今の動きの文章（計器の directionText）を出す。無い時・手動の間は null */
            getGuide: function () { const s = on && !held ? said : null; return s && (s.say || s.live) ? { name: s.name, say: s.live ? null : s.say } : null; },
            /** 毎コマ呼ぶ。progress: 工程の進み具合 0〜1、playing: 運転中か */
            update: function (dt, progress, playing) {
                if (!on || held || !(dt > 0)) return false;
                const sec = Math.min(0.1, dt);
                if (playing) clock += sec;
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
                return { on: on, held: held, index: index, id: frame ? frame.id : null, moving: Boolean(part || coil), coil: Boolean(coil), spot: spot.toArray(), settled: blend >= 1, count: list.length, see: frame ? frame.see : null };
            }
        };
        return api;
    }

    global.ZRM.createFocusFollower = createFocusFollower;
})(window);
