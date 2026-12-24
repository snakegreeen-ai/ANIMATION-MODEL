/**
 * V10 ZRM 仕上げ工程（最終パスの後）とコイル搬送
 * ・分割        : 右シャーで帯鋼を切り、未圧延部を含む端を左の小コイルへ、製品側を右リールへ残す
 * ・小コイル払出し: 左リールの小コイルをスリーブごと（方式によってはコイルだけ）抜き出す
 * ・リワインド    : ミルを開けたまま、右リールの製品を左リールの新しいスリーブへ巻き直す
 * ・製品払出し    : 左リール（リワインド後）または右リール（右がスリーブ方式の場合）から抜き出す
 * ・クレーン／無人搬送台車による、次コイルの補充と製品・小コイルの搬出
 * 状態は工程と進み具合だけから決まり、途中の工程へ飛んでも同じ姿勢になる。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // 容積比（元のコイル＝1）。最終パスで左リールに残す量と、分割後の量
    const VOL = Object.freeze({ REMAIN: 0.10, SMALL: 0.105, PRODUCT: 0.895 });
    const GAP_OPEN = 0.055;         // ミル開放量

    /**
     * @param {object} h エンジン側の関数と状態
     *   { state, models, lerp, span, calcR, reelTangent, drawFrom, drawUpTo, turnReel, seatGripper, bladeStroke, thick }
     */
    function createZrmFinishSequence(h) {
        const Z = global.ZRM;
        const L = Z.ZRM_LAYOUT;
        const K = Z.sequenceKit;
        const ease = K.ease;
        const seg = K.seg;
        const PASS = L.PASS_Y;
        const DEF = L.DEFLECTOR_X;
        const PARK_X = DEF - 0.20;                          // 分割後、製品の端が待つ位置（右シャーの刃より右側）
        const state = h.state;
        const R_SMALL = h.calcR(VOL.SMALL);
        const R_PRODUCT = h.calcR(VOL.PRODUCT);
        const isSleeve = function (side) { return state.winding[side] === 'sleeve'; };
        /** 右リールがグリッパー方式のときは、左リールへ巻き直してから払い出す */
        const rewinds = function () { return !isSleeve('rtr'); };

        /** 加減速付きの移動。k:進み、v:速さ(m/s) */
        function motion(t, a, b, dist, dur) {
            const s = seg(t, a, b);
            return { k: s * s * (3 - 2 * s), v: s > 0 && s < 1 ? dist * 6 * s * (1 - s) / ((b - a) * dur) : 0 };
        }

        function telemetry(text, v, extra) {
            const tel = state.telemetry;
            Object.assign(tel, {
                currentPass: state.passCount, directionText: text, lineSpeedMpm: Math.round(v * 60),
                hInMm: 0.40, hOutMm: 0.40, reductionPct: 0, tensionInKn: 0, tensionOutKn: 0,
                rollingForceKn: 0, hydraulicMpa: 14.5, coolantLpm: 0
            }, extra || {});
        }

        /** 仕上げ工程に共通の機器状態 */
        function base(gap) {
            const m = h.models;
            if (!m) return;
            const er = m.entryAndReels;
            const cs = m.coilAndStrip;
            if (m.mill) m.mill.setRollGapOffset(GAP_OPEN * gap);
            if (cs) {
                cs.hideAllStrips();
                cs.leftTransferCoil.setRadius(0);
                cs.exitTransferCoil.setRadius(0);
            }
            if (er) {
                er.leftBeltWrapper.setPose(0, 0, 0);
                er.rightBeltWrapper.setPose(0, 0, 0);
                er.leftSideUnits.setWiperGap(0);
                er.rightSideUnits.setWiperGap(0);
                er.porReel.setExpand(1);
                er.ltrSleeveInserter.setLoaded(true);
                er.rtrSleeveInserter.setLoaded(true);
            }
        }
        function setReel(reel, side, hasCoil, expand) {
            reel.setSleeve(isSleeve(side) && hasCoil);
            reel.setGripper(!isSleeve(side) && hasCoil ? 1 : 0);
            reel.setExpand(expand === undefined ? (hasCoil ? 1 : 0) : expand);
        }

        /** 右リールで待つ製品コイルから、板端xまでの帯鋼 */
        function drawProductEnd(cs, x, r) {
            const p = h.reelTangent(L.RTR_X, r, DEF);
            const th = h.thick(0.40);
            h.drawFrom(cs.segMillToDefR, x, 0, PASS, DEF, PASS, th);
            h.drawFrom(cs.segDefRToRtr, x, DEF, PASS, p[0], p[1], th);
        }

        // ------------------------------------------------------------
        // 1. 分割
        // ------------------------------------------------------------
        function dividing(step, t, simDt) {
            const m = h.models || {};
            const cs = m.coilAndStrip;
            const er = m.entryAndReels;
            const CUT = 0.13;
            const last = state.steps.filter(function (s) { return s.type === 'rolling'; }).pop().passInfo;
            const cut = t >= CUT;
            const lEnd = h.reelTangent(L.LTR_X, R_SMALL, -DEF);
            const rEnd = h.reelTangent(L.RTR_X, R_PRODUCT, DEF);
            const left = motion(t, 0.20, 0.86, L.SHEAR_X - lEnd[0], step.durationSec);
            const right = motion(t, 0.18, rewinds() ? 0.28 : 0.42, (rewinds() ? PARK_X : rEnd[0]) - L.SHEAR_X, step.durationSec);
            const f = { por: 0, ltr: VOL.REMAIN + (VOL.SMALL - VOL.REMAIN) * left.k, rtr: 1 - VOL.REMAIN + (VOL.PRODUCT - 1 + VOL.REMAIN) * right.k };
            telemetry(t < 0.08 ? 'ミル停止・圧下開放中' : (t < 0.18 ? '右シャーで帯鋼を分割中' : (left.k < 1 ? '分割した端を左右のリールへ巻取り中' : '分割完了（左：小コイル／右：製品コイル）')), Math.max(left.v, right.v));
            base(ease(t, 0, 0.07));
            if (er) {
                er.leftSideUnits.setWiperGap(1 - seg(t, 0, 0.06));
                er.rightSideUnits.setWiperGap(1 - seg(t, 0, 0.06));
                er.rightShear.setCut(h.bladeStroke(t, 0.08, 0.18));
                setReel(er.ltrReel, 'ltr', true);
                setReel(er.rtrReel, 'rtr', true);
                er.rotateLineRolls(simDt, left.v, -1);
            }
            if (cs) {
                const rl = h.calcR(f.ltr);
                const rr = h.calcR(f.rtr);
                const p = h.reelTangent(L.LTR_X, rl, -DEF);
                const q = h.reelTangent(L.RTR_X, rr, DEF);
                const tl = h.thick(last.hIn);
                const tr = h.thick(last.hOut);
                // 左側：切り口がミルを通って左リールへ戻る（切る前は右リールまで1枚でつながっている）
                const xl = cut ? L.SHEAR_X - 0.012 + (p[0] - L.SHEAR_X + 0.012) * left.k : DEF;
                h.drawUpTo(cs.segLtrToDefL, xl, p[0], p[1], -DEF, PASS, tl);
                h.drawUpTo(cs.segDefLToMill, xl, -DEF, PASS, 0, PASS, tl);
                h.drawUpTo(cs.segMillToDefR, xl, 0, PASS, DEF, PASS, tr);
                // 右側：製品の端。左側の板がミルを抜けるまでは、別の区間として描く
                const xr = cut ? L.SHEAR_X + 0.012 + ((rewinds() ? PARK_X : q[0]) - L.SHEAR_X - 0.012) * right.k : 0;
                if (cut) h.drawFrom(xl > 0 ? cs.segShearToDefR : cs.segMillToDefR, xr, 0, PASS, DEF, PASS, tr);
                h.drawFrom(cs.segDefRToRtr, xr, DEF, PASS, q[0], q[1], tr);
                h.turnReel(cs.ltrCoil, er && er.ltrReel, rl, left.v, -1, simDt);
                h.turnReel(cs.rtrCoil, er && er.rtrReel, rr, right.v, 1, simDt);
                cs.updateFlowArrows(simDt, left.v > 0 ? -1 : 0, 0.2, -4.0, Math.max(-2.5, Math.min(4.0, xl)));
            }
            return f;
        }

        // ------------------------------------------------------------
        // 共通：リールからの払出し（台車進入 → 受け → 先端支持を開く → 縮径 → 押出し → 搬送）
        // ------------------------------------------------------------
        const FACE = 0.645;                                 // コイル半幅＋当て板厚
        const END_Z = -0.96 + 1.45 + 0.05 + FACE;           // 押出し完了時のコイル中心Z
        /** o:{ side, r, holder, rest } rest=falseは、置き台へ下ろさず台車の上で待つ。戻り値：リール上にあるか */
        function takeOff(u, o) {
            const m = h.models;
            const onReel = u < 0.36;
            if (!m) return onReel;
            const er = m.entryAndReels;
            const left = o.side === 'ltr';
            const reel = left ? er.ltrReel : er.rtrReel;
            const car = left ? er.leftCoilCar : er.rightCoilCar;
            const lift = ease(u, 0.14, 0.25) * (o.rest ? 1 - ease(u, 0.88, 0.98) : 1);
            reel.setOutboardOpen(ease(u, 0.25, 0.32) * (1 - ease(u, 0.88, 1)));
            setReel(reel, o.side, onReel, 1 - seg(u, 0.32, 0.36));
            if (u >= 0.25) reel.setGripper(0);
            reel.setStripper(ease(u, 0.36, 0.54) * (1 - ease(u, 0.58, 0.82)));
            let z;
            if (u < 0.14) z = L.SKID_Z * (1 - ease(u, 0, 0.14));
            else if (u < 0.54) z = Math.max(0, reel.stripperFaceZ() + FACE);
            else z = END_Z + (L.SKID_Z - END_Z) * ease(u, 0.54, 0.86);
            const pose = car.setPose(1 - z / L.SKID_Z, lift, o.r, o.rest);
            const c = o.holder;
            c.group.position.set(pose.x, pose.coilY, pose.z);
            c.setRadius(onReel ? 0 : o.r);
            c.setSleeve(isSleeve(o.side));
            return onReel;
        }

        // ------------------------------------------------------------
        // 2. 小コイル払出し
        // ------------------------------------------------------------
        function unloadSmall(step, t, simDt) {
            const m = h.models || {};
            const cs = m.coilAndStrip;
            const er = m.entryAndReels;
            telemetry(isSleeve('ltr') ? '左リールの小コイルをスリーブごと払出し中' : '左リールの小コイルを払出し中', 0);
            base(1);
            if (er) setReel(er.rtrReel, 'rtr', true);
            if (cs) {
                if (rewinds()) drawProductEnd(cs, PARK_X, R_PRODUCT);
                cs.updateFlowArrows(simDt, 0, 0, 0, 1);
            }
            const on = takeOff(t, { side: 'ltr', r: R_SMALL, holder: cs && cs.smallTransferCoil, rest: false });
            // グリッパー方式では、次のリワインドで先端が来る位置へ溝を回しておく
            if (er && !isSleeve('ltr') && t > 0.60) h.seatGripper(er.ltrReel, L.LTR_X, h.reelTangent(L.LTR_X, 0, -DEF), simDt);
            return { por: 0, ltr: on ? VOL.SMALL : 0, rtr: VOL.PRODUCT };
        }

        // ------------------------------------------------------------
        // 3. リワインド（右の製品 → 左リール）
        // ------------------------------------------------------------
        const RW = Object.freeze({ HEAD0: 0.17, HEAD1: 0.41, SLOW: 0.56, MAIN: 0.86, TAIL: 0.98 });
        function rewind(step, t, simDt) {
            const m = h.models || {};
            const cs = m.coilAndStrip;
            const er = m.entryAndReels;
            const sleeve = isSleeve('ltr');
            const dur = step.durationSec;
            const lp = h.reelTangent(L.LTR_X, 0, -DEF);
            const rp = h.reelTangent(L.RTR_X, 0, DEF);
            const head = motion(t, RW.HEAD0, RW.HEAD1, PARK_X - lp[0], dur);
            const tail = motion(t, RW.MAIN, RW.TAIL, rp[0] - lp[0], dur);
            const s = seg(t, RW.SLOW, RW.MAIN);
            const slow = seg(t, RW.HEAD1, RW.SLOW);
            const wound = 0.025 * slow + (VOL.PRODUCT - 0.045) * ease(t, RW.SLOW, RW.MAIN) + 0.02 * tail.k;
            const f = { por: 0, ltr: wound, rtr: t < RW.MAIN ? Math.max(0, VOL.PRODUCT - 0.02 * head.k - wound) : 0 };
            let v = head.v + tail.v;
            if (t >= RW.HEAD1 && t < RW.MAIN) v = Math.max(0.6 * Math.min(1, slow * 6), s > 0 ? 0.6 + 7.4 * Math.min(1, 5 * s * (1 - s)) : 0);
            const text = t < RW.HEAD1 ? (sleeve && t < 0.16 ? '左リールへ新しいスリーブを装着中' : '製品の端を、開いたミルを通して左リールへ送り中')
                : (t < RW.SLOW ? (sleeve ? '左ベルトラッパーで巻付け中' : '左グリッパーで把持し巻付け中') : (t < RW.MAIN ? 'リワインド運転中（RTR → LTR）' : (t < RW.TAIL ? '尾端を左リールへ巻取り中' : 'リワインド完了')));
            const pull = t >= RW.HEAD1 && t < RW.MAIN;
            telemetry(text, v, { tensionInKn: pull ? 25 : 0, tensionOutKn: pull ? 30 : 0 });
            base(1);
            if (er) {
                setReel(er.rtrReel, 'rtr', t < RW.MAIN, t < RW.MAIN ? 1 : 1 - seg(t, RW.MAIN, RW.MAIN + 0.02));
                if (sleeve) {
                    er.ltrReel.setOutboardOpen(ease(t, 0, 0.05) * (1 - ease(t, 0.29, 0.34)));
                    er.ltrSleeveInserter.setPose(ease(t, 0.04, 0.10) * (1 - ease(t, 0.23, 0.30)), ease(t, 0.10, 0.16) * (1 - ease(t, 0.17, 0.23)));
                    er.ltrSleeveInserter.setLoaded(t < 0.165);
                    setReel(er.ltrReel, 'ltr', t >= 0.165, seg(t, 0.165, 0.20));
                    const arms = ease(t, 0.35, 0.40) * (1 - ease(t, 0.51, 0.54));
                    er.leftBeltWrapper.setPose(ease(t, 0.28, 0.35) * (1 - ease(t, 0.54, 0.59)), arms, arms, Math.max(L.SLEEVE_R + (t > 0.36 ? 0.014 : 0), h.calcR(f.ltr)));
                    er.leftBeltWrapper.advance(t > 0.40 && t < 0.52 ? v * simDt : 0);
                } else {
                    er.ltrReel.setSleeve(false);
                    er.ltrReel.setExpand(seg(t, 0.10, 0.14));
                    er.ltrReel.setGripper(seg(t, RW.HEAD1, RW.HEAD1 + 0.02));
                    if (t < RW.HEAD1) h.seatGripper(er.ltrReel, L.LTR_X, lp, simDt);
                }
                er.rotateLineRolls(simDt, v, -1);
            }
            if (cs) {
                const rl = h.calcR(f.ltr);
                const rr = h.calcR(f.rtr);
                const p = h.reelTangent(L.LTR_X, rl, -DEF);
                const q = h.reelTangent(L.RTR_X, rr, DEF);
                const th = h.thick(0.40);
                const segs = [[cs.segLtrToDefL, p[0], p[1], -DEF, PASS], [cs.segDefLToMill, -DEF, PASS, 0, PASS], [cs.segMillToDefR, 0, PASS, DEF, PASS], [cs.segDefRToRtr, DEF, PASS, q[0], q[1]]];
                const x = t < RW.MAIN ? PARK_X + (p[0] - PARK_X) * head.k : q[0] + (p[0] - q[0]) * tail.k;
                segs.forEach(function (g) { (t < RW.MAIN ? h.drawFrom : h.drawUpTo)(g[0], x, g[1], g[2], g[3], g[4], th); });
                if (t >= RW.HEAD1) h.turnReel(cs.ltrCoil, er && er.ltrReel, rl, v, -1, simDt);
                if (t < RW.MAIN) h.turnReel(cs.rtrCoil, er && er.rtrReel, rr, v, -1, simDt);
                cs.updateFlowArrows(simDt, v > 0 ? -1 : 0, Math.min(1, 0.15 + v / 10), t < RW.MAIN ? Math.max(-4.0, Math.min(2.5, x)) : -4.0, t < RW.MAIN ? 4.0 : Math.max(-2.5, Math.min(4.0, x)));
            }
            smallOnCar(t);
            return f;
        }

        // ------------------------------------------------------------
        // 4. 製品払出し
        // ------------------------------------------------------------
        function unloadProduct(step, t, simDt) {
            const m = h.models || {};
            const cs = m.coilAndStrip;
            const er = m.entryAndReels;
            const side = step.side === 'ltr' ? 'ltr' : 'rtr';
            telemetry((side === 'ltr' ? '左' : '右') + 'リールの製品コイルを' + (isSleeve(side) ? 'スリーブごと' : '') + '払出し中', 0);
            base(1 - ease(t, 0.02, 0.12));
            if (er) {
                er.porReel.setExpand(1 - seg(t, 0, 0.10));
                setReel(side === 'ltr' ? er.rtrReel : er.ltrReel, side === 'ltr' ? 'rtr' : 'ltr', false);
                if (side === 'ltr') er.ltrSleeveInserter.setLoaded(!isSleeve('ltr') || t > 0.5);   // 次の1本を補充
                else smallOnCar(t);
            }
            if (cs) cs.updateFlowArrows(simDt, 0, 0, 0, 1);
            const holder = cs && (side === 'ltr' ? cs.leftTransferCoil : cs.exitTransferCoil);
            const on = takeOff(t, { side: side, r: R_PRODUCT, holder: holder, rest: true });
            const v = on ? VOL.PRODUCT : 0;
            return { por: 0, ltr: side === 'ltr' ? v : 0, rtr: side === 'ltr' ? 0 : v };
        }

        // ------------------------------------------------------------
        // 5. コイル搬送（クレーン・無人搬送台車）
        // ------------------------------------------------------------
        /** 左の台車に載った小コイルをクレーンが吊り、入側の無人搬送台車へ移す */
        function smallPick(k) {
            const held = k >= 0.39 && k < 0.84;
            return {
                onCar: k < 0.39,
                onCarrier: k >= 0.84,
                carLift: 1 - ease(k, 0.50, 0.60),
                crane: [ease(k, 0, 0.19) * (1 - ease(k, 0.48, 0.72)),
                    1 - ease(k, 0.17, 0.31) + ease(k, 0.40, 0.50) - ease(k, 0.70, 0.82) + ease(k, 0.90, 0.99),
                    held, 1.55 * (ease(k, 0.02, 0.10) - ease(k, 0.32, 0.38) + ease(k, 0.845, 0.90) - ease(k, 0.95, 1))]
            };
        }
        /** 小コイルを載せて待つ左コイルカー */
        function smallOnCar(t) {
            const m = h.models;
            if (!m) return;
            const s = smallPick(t);
            const pose = m.entryAndReels.leftCoilCar.setPose(0, s.carLift, R_SMALL, false);
            const c = m.coilAndStrip.smallTransferCoil;
            c.group.position.set(pose.x, pose.coilY, pose.z);
            c.setRadius(s.onCar ? R_SMALL : 0);
            c.setSleeve(isSleeve('ltr'));
        }

        /** スキッド上の製品を吊り上げ、無人搬送台車へ移す */
        function productPick(t) {
            const held = t >= 0.31 && t < 0.83;
            return {
                onSkid: t < 0.31, onCarrier: t >= 0.83,
                crane: [1 - ease(t, 0.42, 0.72), 1 - ease(t, 0.06, 0.22) + ease(t, 0.32, 0.44) - ease(t, 0.70, 0.82) + ease(t, 0.89, 1), held,
                    1.55 * (ease(t, 0, 0.06) - ease(t, 0.23, 0.30) + ease(t, 0.835, 0.89) - ease(t, 0.96, 1))]
            };
        }

        /**
         * 入側（クレーン1）：次のコイルを1パス目以降に補充／小コイルと、左から払い出した製品を搬出
         * 出側（クレーン2）：右から払い出した製品を、次の搬入中に積み出す
         */
        function logistics(step, t) {
            const m = h.models;
            const lg = m ? m.logistics : null;
            const cs = m ? m.coilAndStrip : null;
            if (!lg || !cs) return;
            const rw = rewinds();
            const product = state.cycleCount > 0;       // 前サイクルの製品コイルがあるか
            const type = step.type;
            const pass1 = type === 'rolling' && step.passInfo.pass === 1;
            const small = { r: R_SMALL, sleeve: isSleeve('ltr'), skidX: L.LTR_X, skidY: L.REEL_Y };
            const prodL = { r: R_PRODUCT, sleeve: isSleeve('ltr'), skidX: L.LTR_X, skidY: lg.skidRestY(R_PRODUCT) };
            const prodR = { r: R_PRODUCT, sleeve: isSleeve('rtr'), skidX: L.RTR_X, skidY: lg.skidRestY(R_PRODUCT) };
            const p = { crane: [0, 1, false, 0], agvIn: [0, false] };
            let load = null;                            // 入側クレーン・台車が扱うコイル（無指定は母材コイル）
            let entrySkid = !(type === 'loading' || type === 'threading' || pass1);
            let onLeftSkid = false;
            let onRightSkid = false;
            let crane2 = [0, 1, false, 0];
            let agvOut = [0, false];

            if (type === 'loading') {
                if (product && rw) {
                    const k = productPick(t);
                    p.crane = k.crane;
                    p.agvIn = [0, k.onCarrier];
                    load = prodL;
                    onLeftSkid = k.onSkid;
                } else if (product) {
                    p.agvIn = [ease(t, 0.05, 0.40), true];
                    load = small;
                    const k = productPick(t);
                    crane2 = k.crane;
                    agvOut = [0, k.onCarrier];
                    onRightSkid = k.onSkid;
                }
            } else if (type === 'threading') {
                if (product && rw) { p.agvIn = [ease(t, 0.05, 0.35), true]; load = prodL; }
                else p.agvIn = [product ? 1 : ease(t, 0.05, 0.35), false];
                if (product && !rw) agvOut = [ease(t, 0.05, 0.32), true];
            } else if (pass1) {
                if (product && !rw) agvOut = [1 - ease(t, 0.10, 0.40), false];
                if (t < 0.34) p.agvIn = [1 - ease(t, 0.04, 0.30), true];
                else {
                    K.craneGrab(p, t, 0.34, 1, 1);
                    p.agvIn = [0, !p.crane[2]];
                }
            } else if (type === 'tail_transfer') {
                entrySkid = K.craneLoad(p, t, 0.02, 0.70);
            } else if (type === 'rewind' || type === 'unloading') {
                const k = smallPick(t);
                p.crane = k.crane;
                p.agvIn = [0, k.onCarrier];
                load = small;
                // 右から払い出すときは、製品を吊るクレーンをスキッドの上へ先回りさせる
                if (type === 'unloading') crane2 = [ease(t, 0.60, 1), 1, false, 0];
            } else if (type === 'unload_left') {
                p.agvIn = t < 0.5 ? [ease(t, 0.04, 0.40), true] : [1 - ease(t, 0.60, 0.96), false];
                load = small;
                p.crane = [ease(t, 0.30, 0.95), 1, false, 0];
            }

            lg.setCrane(0, p.crane, load);
            lg.setCarrier(0, p.agvIn, load);
            lg.setCrane(1, crane2, prodR);
            lg.setCarrier(1, agvOut, prodR);
            if (type !== 'loading') {
                cs.entryTransferCoil.group.position.set(L.POR_X, L.SKID_CY, L.SKID_Z);
                cs.entryTransferCoil.setRadius(entrySkid ? L.COIL_R : 0);
            }
            if (type !== 'rewind' && type !== 'unload_small' && type !== 'unloading') cs.smallTransferCoil.setRadius(0);
            if (type !== 'unload_left') {
                cs.leftTransferCoil.group.position.set(L.LTR_X, prodL.skidY, L.SKID_Z);
                cs.leftTransferCoil.setRadius(onLeftSkid ? R_PRODUCT : 0);
                cs.leftTransferCoil.setSleeve(prodL.sleeve);
            }
            if (type !== 'unloading') {
                cs.exitTransferCoil.group.position.set(L.RTR_X, prodR.skidY, L.SKID_Z);
                cs.exitTransferCoil.setRadius(onRightSkid ? R_PRODUCT : 0);
                cs.exitTransferCoil.setSleeve(prodR.sleeve);
            }
        }

        const RUN = { dividing: dividing, unload_small: unloadSmall, rewind: rewind, unload_left: unloadProduct, unloading: unloadProduct };
        return {
            logistics: logistics,
            handles: function (type) { return Object.prototype.hasOwnProperty.call(RUN, type); },
            /** 仕上げ工程を1コマ描き、各リールの容積比を返す */
            apply: function (step, t, simDt) { return RUN[step.type](step, t, simDt); }
        };
    }

    global.ZRM.ZRM_FINISH_VOLUME = VOL;
    global.ZRM.createZrmFinishSequence = createZrmFinishSequence;
})(window);
