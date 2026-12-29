/**
 * V10 ZRM 仕上げ工程（最終パスの後）とコイル搬送
 * ・分割        : 右シャーで帯鋼を切り、未圧延部を含む端を左の小コイルへ、製品側を右リールへ残す
 * ・小コイル払出し: 左リールの小コイルをスリーブごと（方式によってはコイルだけ）抜き出す
 * ・リワインド    : ミルを開けたまま、右リールの製品を左リールの新しいスリーブへ巻き直す。
 *                   全長は巻き直さず、板厚が外れた部分（オフゲージ）を右リールに少し残して切る
 * ・左右払出し    : 左から製品、右から残したオフゲージ材（スクラップコイル）を同時に抜き出す
 * ・製品払出し    : 右がスリーブ方式の場合は、リワインドせず右リールから製品を抜き出す
 * ・クレーン／シャトル台車による、次コイルの補充と、製品・スクラップコイルの搬出
 * 状態は工程と進み具合だけから決まり、途中の工程へ飛んでも同じ姿勢になる。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // 容積比（元のコイル＝1）。最終パスで左リールに残す量と、分割後の量。SCRAP: リワインドで右リールに残すオフゲージ材、REWOUND: 左へ巻き直す製品
    const VOL = Object.freeze({ REMAIN: 0.10, SMALL: 0.105, PRODUCT: 0.895, SCRAP: 0.07, REWOUND: 0.825 });
    const GAP_OPEN = 0.055;         // ミル開放量

    /**
     * @param {object} h エンジン側の関数と状態
     *   { state, models, guide, lerp, span, calcR, trRun, showRun, drawFrom, drawUpTo, showGrip, reachAt, leadRun, followGrip, turnReel, seatGripper, bladeStroke, thick }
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
        const R_REWOUND = h.calcR(VOL.REWOUND);
        const R_SCRAP = h.calcR(VOL.SCRAP);
        const INF = Infinity;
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
            const th = h.thick(0.40);
            h.drawFrom(cs.segMillToDefR, x, 0, PASS, DEF, PASS, th);
            h.showRun(cs.segDefRToRtr, h.trRun(L.RTR_X, r), x, INF, th);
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
            const lEnd = h.trRun(L.LTR_X, R_SMALL).s;
            const rEnd = h.trRun(L.RTR_X, R_PRODUCT).s;
            const left = motion(t, 0.20, 0.86, L.SHEAR_X - lEnd, step.durationSec);
            const right = motion(t, 0.18, rewinds() ? 0.28 : 0.42, (rewinds() ? PARK_X : rEnd) - L.SHEAR_X, step.durationSec);
            const f = { por: 0, ltr: VOL.REMAIN + (VOL.SMALL - VOL.REMAIN) * left.k, rtr: 1 - VOL.REMAIN + (VOL.PRODUCT - 1 + VOL.REMAIN) * right.k };
            telemetry(t < 0.08 ? 'ミル停止・圧下開放中' : (t < 0.18 ? '右シャーで帯鋼を分割中' : (left.k < 1 ? '分割した端を左右のリールへ巻取り中' : '分割完了（左：小コイル／右：製品コイル）')), Math.max(left.v, right.v));
            base(ease(t, 0, 0.07));
            // 切ると張力が無くなるので、先に左右のスナバーロールでコイルを下から押さえ、緩みを防ぐ
            h.guide.ltr.snub = h.guide.rtr.snub = ease(t, 0, 0.06);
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
                const runL = h.trRun(L.LTR_X, rl);
                const runR = h.trRun(L.RTR_X, rr);
                const tl = h.thick(last.hIn);
                const tr = h.thick(last.hOut);
                // 左側：切り口がミルを通って左リールへ戻る（切る前は右リールまで1枚でつながっている）
                const xl = cut ? L.SHEAR_X - 0.012 + (runL.s - L.SHEAR_X + 0.012) * left.k : DEF;
                h.showRun(cs.segLtrToDefL, runL, -INF, xl, tl);
                h.drawUpTo(cs.segDefLToMill, xl, -DEF, PASS, 0, PASS, tl);
                h.drawUpTo(cs.segMillToDefR, xl, 0, PASS, DEF, PASS, tr);
                // 右側：製品の端。左側の板がミルを抜けるまでは、別の区間として描く
                const xr = cut ? L.SHEAR_X + 0.012 + ((rewinds() ? PARK_X : runR.s) - L.SHEAR_X - 0.012) * right.k : 0;
                if (cut) h.drawFrom(xl > 0 ? cs.segShearToDefR : cs.segMillToDefR, xr, 0, PASS, DEF, PASS, tr);
                h.showRun(cs.segDefRToRtr, runR, xr, INF, tr);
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
        /** グリッパーで巻いたコイルは、抜き出した後も段差が残る。reel を渡すと、リール上の向きに合わせる */
        function stepOn(coil, side, r, reel) {
            coil.setStep(isSleeve(side) ? 0 : r, side === 'ltr' ? -1 : 1, reel && !isSleeve(side) ? reel.drumGroup.rotation.z : undefined);
        }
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
            const raise = ease(u, 0.56, 0.68) * (o.rest ? 1 - ease(u, 0.86, 0.96) : 1);     // マンドレルから抜いた後、スキッドを越える高さへ
            reel.setOutboardOpen(ease(u, 0.25, 0.32) * (1 - ease(u, 0.88, 1)));
            setReel(reel, o.side, onReel, 1 - seg(u, 0.32, 0.36));
            if (u >= 0.25) reel.setGripper(0);
            reel.setStripper(ease(u, 0.36, 0.54) * (1 - ease(u, 0.58, 0.82)));
            let z;
            if (u < 0.14) z = L.SKID_Z * (1 - ease(u, 0, 0.14));
            else if (u < 0.54) z = Math.max(0, reel.stripperFaceZ() + FACE);
            else z = END_Z + (L.SKID_Z - END_Z) * ease(u, 0.54, 0.86);
            const pose = car.setPose(1 - z / L.SKID_Z, lift, o.r, o.rest, raise);
            const c = o.holder;
            c.group.position.set(pose.x, pose.coilY, pose.z);
            stepOn(c, o.side, o.r, onReel ? reel : null);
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
            h.guide.ltr.snub = 1 - ease(t, 0, 0.05);            // 左は、コイルカーが入る前に離す。右は製品を押さえたまま待つ
            h.guide.rtr.snub = 1;
            if (er) setReel(er.rtrReel, 'rtr', true);
            if (cs) {
                if (rewinds()) drawProductEnd(cs, PARK_X, R_PRODUCT);
                cs.updateFlowArrows(simDt, 0, 0, 0, 1);
            }
            const on = takeOff(t, { side: 'ltr', r: R_SMALL, holder: cs && cs.smallTransferCoil, rest: false });
            // グリッパー方式では、次のリワインドで先端が来る位置へ溝を回しておく
            if (er && !isSleeve('ltr') && t > 0.60) h.seatGripper(er.ltrReel, L.LTR_X, simDt);
            return { por: 0, ltr: on ? VOL.SMALL : 0, rtr: VOL.PRODUCT };
        }

        // ------------------------------------------------------------
        // 3. リワインド（右の製品 → 左リール。オフゲージ材を右に残して切る）
        // ------------------------------------------------------------
        // 時刻 w は、42秒を1とした経過時間（工程は50秒なので、最後は約1.19）
        const RW = Object.freeze({ SEC: 42, HEAD0: 0.17, HEAD1: 0.41, SLOW: 0.56, MAIN: 0.86, CUT: 0.925, TAIL0: 0.98, TAIL1: 1.15, STUB1: 1.09 });
        function rewind(step, t, simDt) {
            const m = h.models || {};
            const cs = m.coilAndStrip;
            const er = m.entryAndReels;
            const sleeve = isSleeve('ltr');
            const dur = RW.SEC;
            const time = Z.zrmGripTime(step, t * step.durationSec);     // グリッパーの作業中は、時間割を止める
            const grip = time.grip === null ? null : Z.zrmGripPose(time.grip);
            const turned = grip ? grip.wound + (time.busy ? 0 : 0.6 * Math.max(0, time.sec - step.gripAt)) : 0;      // 差し込んでから、左リールが巻き取った長さ
            const w = time.sec / dur;
            const lead = h.reachAt(L.LTR_X);
            const head = motion(w, RW.HEAD0, RW.HEAD1, PARK_X - lead, dur);
            const cut = w >= RW.CUT;
            const tail = motion(w, RW.TAIL0, RW.TAIL1, L.SHEAR_X - h.trRun(L.LTR_X, R_REWOUND).s, dur);
            const stub = motion(w, RW.TAIL0, RW.STUB1, h.trRun(L.RTR_X, R_SCRAP).s - L.SHEAR_X, dur);
            const s = seg(w, RW.SLOW, RW.MAIN);
            const slow = seg(w, RW.HEAD1, RW.SLOW);
            const wound = 0.025 * slow + (VOL.REWOUND - 0.035) * ease(w, RW.SLOW, RW.MAIN) + 0.01 * tail.k;
            const f = { por: 0, ltr: wound, rtr: w < RW.MAIN ? VOL.PRODUCT - 0.02 * head.k - wound : VOL.SCRAP - 0.01 + 0.01 * stub.k };
            let v = time.busy ? grip.feed : head.v + Math.max(tail.v, stub.v);
            if (!time.busy && w >= RW.HEAD1 && w < RW.MAIN) v = Math.max(0.6 * Math.min(1, slow * 6) * (1 - seg(w, RW.MAIN - 0.01, RW.MAIN)), s > 0 && s < 1 ? (0.6 + 7.4 * Math.min(1, 5 * s * (1 - s))) * (1 - seg(w, RW.MAIN - 0.01, RW.MAIN)) : 0);
            const text = w < RW.HEAD1 ? (sleeve && w < 0.16 ? '左リールへ新しいスリーブを装着中' : '製品の端を、開いたミルを通して左リールへ送り中')
                : (w < RW.SLOW ? (sleeve ? '左ベルトラッパーで巻付け中' : (time.busy ? grip.text : '左グリッパーで把持し巻付け中'))
                    : (w < RW.MAIN ? 'リワインド運転中（RTR → LTR）'
                        : (w < RW.TAIL0 ? 'オフゲージ材を右リールに残し、右シャーで切断中' : (w < RW.TAIL1 ? '切った端を左右のリールへ巻取り中' : 'リワインド完了（左：製品／右：オフゲージ材）'))));
            state.telemetry.note = time.busy ? '左リール：' + grip.text : '';
            const pull = !time.busy && w >= RW.HEAD1 && w < RW.MAIN;
            telemetry(text, v, { tensionInKn: pull ? 25 : 0, tensionOutKn: pull ? 30 : 0 });
            base(1);
            const G = h.guide;
            G.ltr.table = ease(w, 0.29, 0.36) * (1 - ease(w, RW.SLOW - 0.04, RW.SLOW + 0.02));
            G.ltr.turned = grip ? turned : (w < RW.HEAD1 ? 0 : null);
            // 左：ベルトラッパーが離れてから巻き始めを押さえる。左右とも、切断で張力が無くなる前に押さえ直す
            const s0 = sleeve ? 0.60 : 0.50;
            G.ltr.snub = ease(w, s0, s0 + 0.04) * (1 - ease(w, 0.66, 0.70)) + ease(w, RW.CUT - 0.045, RW.CUT - 0.01);
            G.rtr.snub = 1 - ease(w, 0.10, 0.16) + ease(w, RW.CUT - 0.045, RW.CUT - 0.01);
            if (er) {
                setReel(er.rtrReel, 'rtr', true);
                er.rightShear.setCut(h.bladeStroke(w, RW.CUT - 0.045, RW.CUT + 0.045));
                if (sleeve) {
                    er.ltrReel.setOutboardOpen(ease(w, 0, 0.05) * (1 - ease(w, 0.29, 0.34)));
                    er.ltrSleeveInserter.setPose(ease(w, 0.04, 0.10) * (1 - ease(w, 0.23, 0.30)), ease(w, 0.10, 0.16) * (1 - ease(w, 0.17, 0.23)));
                    er.ltrSleeveInserter.setLoaded(w < 0.165);
                    setReel(er.ltrReel, 'ltr', w >= 0.165, seg(w, 0.165, 0.20));
                    const arms = ease(w, 0.35, 0.40) * (1 - ease(w, 0.51, 0.54));
                    er.leftBeltWrapper.setPose(ease(w, 0.28, 0.35) * (1 - ease(w, 0.54, 0.59)), arms, arms, Math.max(L.SLEEVE_R + (w > 0.36 ? 0.014 : 0), h.calcR(f.ltr)));
                    er.leftBeltWrapper.advance(w > 0.40 && w < 0.52 ? v * simDt : 0);
                } else {
                    er.ltrReel.setSleeve(false);
                    er.ltrReel.setExpand(seg(w, 0.10, 0.14));
                    er.ltrReel.setGripper(grip ? grip.clamp : 0);
                    if (!grip) h.seatGripper(er.ltrReel, L.LTR_X, simDt);
                    else h.followGrip(er.ltrReel, L.LTR_X, turned);
                }
                er.rotateLineRolls(simDt, w < RW.MAIN ? v : tail.v, -1);
            }
            if (cs) {
                const rl = h.calcR(f.ltr);
                const rr = h.calcR(f.rtr);
                const runL = sleeve || grip ? h.trRun(L.LTR_X, rl) : h.leadRun(L.LTR_X, rl);
                const runR = h.trRun(L.RTR_X, rr);
                const th = h.thick(0.40);
                if (!cut) {
                    const x = PARK_X + ((w < RW.HEAD1 ? lead : runL.s) - PARK_X) * head.k;
                    h.showRun(cs.segLtrToDefL, runL, x, INF, th);
                    if (grip) h.showGrip(cs.segLtrToDefL, L.LTR_X, rl, grip, turned, th);
                    h.drawFrom(cs.segDefLToMill, x, -DEF, PASS, 0, PASS, th);
                    h.drawFrom(cs.segMillToDefR, x, 0, PASS, DEF, PASS, th);
                    h.showRun(cs.segDefRToRtr, runR, x, INF, th);
                } else {
                    const xl = L.SHEAR_X - 0.012 + (runL.s - L.SHEAR_X + 0.012) * tail.k;
                    h.showRun(cs.segLtrToDefL, runL, -INF, xl, th);
                    h.drawUpTo(cs.segDefLToMill, xl, -DEF, PASS, 0, PASS, th);
                    h.drawUpTo(cs.segMillToDefR, xl, 0, PASS, DEF, PASS, th);
                    const xr = L.SHEAR_X + 0.012 + (runR.s - L.SHEAR_X - 0.012) * stub.k;
                    h.drawFrom(cs.segShearToDefR, xr, 0, PASS, DEF, PASS, th);
                    h.showRun(cs.segDefRToRtr, runR, xr, INF, th);
                }
                if (w >= RW.HEAD1 && !(grip && turned < Z.ZRM_GRIP.coverLength())) h.turnReel(cs.ltrCoil, er && er.ltrReel, rl, w < RW.MAIN ? v : tail.v, -1, simDt);
                if (w < RW.MAIN) h.turnReel(cs.rtrCoil, er && er.rtrReel, rr, v, -1, simDt);
                else h.turnReel(cs.rtrCoil, er && er.rtrReel, rr, stub.v, 1, simDt);
                const flow = w < RW.MAIN ? v : tail.v;
                cs.updateFlowArrows(simDt, flow > 0 ? -1 : 0, Math.min(1, 0.15 + flow / 10), -4.0, 4.0);
            }
            smallOnCar(t);
            return f;
        }

        // ------------------------------------------------------------
        // 4. 製品払出し（リワインド後は、左の製品と右のスクラップコイルを同時に）
        // ------------------------------------------------------------
        const OUT = 0.56;           // 左右払出しのうち、リールから抜き出す部分。残りでクレーンがスクラップコイルを運ぶ
        function unloadProduct(step, t, simDt) {
            const m = h.models || {};
            const cs = m.coilAndStrip;
            const er = m.entryAndReels;
            const both = step.side === 'ltr';
            const u = both ? Math.min(1, t / OUT) : t;
            const sleeved = isSleeve(both ? 'ltr' : 'rtr') ? 'スリーブごと' : '';
            telemetry(both ? (t < OUT ? '左から製品を' + sleeved + '、右からオフゲージ材を払出し中' : 'スクラップコイル（オフゲージ材）をクレーンで搬出中') : '右リールの製品コイルを' + sleeved + '払出し中', 0);
            base(1 - ease(u, 0.02, 0.12));
            h.guide.rtr.snub = 1 - ease(u, 0, 0.05);            // コイルカーが入る前に、スナバーロールを下げる
            if (both) h.guide.ltr.snub = h.guide.rtr.snub;
            if (er) {
                er.porReel.setExpand(1 - seg(u, 0, 0.10));
                if (both) er.ltrSleeveInserter.setLoaded(!isSleeve('ltr') || u > 0.5);   // 次の1本を補充
                else {
                    setReel(er.ltrReel, 'ltr', false);
                    smallOnCar(t);
                }
            }
            if (cs) cs.updateFlowArrows(simDt, 0, 0, 0, 1);
            if (!both) return { por: 0, ltr: 0, rtr: takeOff(u, { side: 'rtr', r: R_PRODUCT, holder: cs && cs.exitTransferCoil, rest: true }) ? VOL.PRODUCT : 0 };
            const onL = takeOff(u, { side: 'ltr', r: R_REWOUND, holder: cs && cs.leftTransferCoil, rest: true });
            const onR = takeOff(u, { side: 'rtr', r: R_SCRAP, holder: cs && cs.exitTransferCoil, rest: false });
            if (t >= OUT) scrapOnCar('rtr', scrapTime(t));
            return { por: 0, ltr: onL ? VOL.REWOUND : 0, rtr: onR ? VOL.SCRAP : 0 };
        }
        /** 左右払出しの中で、クレーンがスクラップコイルを運ぶ進み（0〜1） */
        function scrapTime(t) { return seg(t, OUT, 1); }

        // ------------------------------------------------------------
        // 5. コイル搬送（クレーン・シャトル台車）
        // ------------------------------------------------------------
        /** 台車に載ったスクラップコイル（左：分割の小コイル／右：オフゲージ材）をクレーンが吊り、シャトル台車へ移す */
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
        /** スクラップコイルを載せて待つコイルカー。side: 'ltr' | 'rtr'、k: クレーンの進み */
        function scrapOnCar(side, k) {
            const m = h.models;
            if (!m) return;
            const left = side === 'ltr';
            const r = left ? R_SMALL : R_SCRAP;
            const s = smallPick(k);
            const pose = m.entryAndReels[left ? 'leftCoilCar' : 'rightCoilCar'].setPose(0, s.carLift, r, false, s.carLift);
            const c = m.coilAndStrip[left ? 'smallTransferCoil' : 'exitTransferCoil'];
            c.group.position.set(pose.x, pose.coilY, pose.z);
            stepOn(c, side, r, null);
            c.setRadius(s.onCar ? r : 0);
            c.setSleeve(isSleeve(side));
        }
        function smallOnCar(t) { scrapOnCar('ltr', t); }

        /** スキッド上の製品を吊り上げ、シャトル台車へ移す */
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
         * 出側（クレーン2）：右から払い出した製品を、次の搬入中に積み出す／リワインドの時は、右のスクラップコイルを払出しに続けて搬出する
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
            const small = { r: R_SMALL, sleeve: isSleeve('ltr'), skidX: L.LTR_X, skidY: L.LIFT_Y };
            const prodL = { r: R_REWOUND, sleeve: isSleeve('ltr'), skidX: L.LTR_X, skidY: lg.skidRestY(R_REWOUND) };
            const scrapR = { r: R_SCRAP, sleeve: false, skidX: L.RTR_X, skidY: L.LIFT_Y };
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
                    agvOut = [ease(t, 0.05, 0.40), true];           // 前サイクルのスクラップコイルを積み出す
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
                if (product) agvOut = rw ? [1 - ease(t, 0.20, 0.60), false] : [ease(t, 0.05, 0.32), true];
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
                const k = smallPick(scrapTime(t));
                crane2 = k.crane;
                agvOut = [0, k.onCarrier];
            }

            lg.setCrane(0, p.crane, load);
            lg.setCarrier(0, p.agvIn, load);
            lg.setCrane(1, crane2, rw ? scrapR : prodR);
            lg.setCarrier(1, agvOut, rw ? scrapR : prodR);
            if (type !== 'loading') {
                cs.entryTransferCoil.group.position.set(L.POR_X, L.SKID_CY, L.SKID_Z);
                cs.entryTransferCoil.setRadius(entrySkid ? L.COIL_R : 0);
            }
            if (type !== 'rewind' && type !== 'unload_small' && type !== 'unloading') cs.smallTransferCoil.setRadius(0);
            if (type !== 'unload_left') {
                cs.leftTransferCoil.group.position.set(L.LTR_X, prodL.skidY, L.SKID_Z);
                cs.leftTransferCoil.setRadius(onLeftSkid ? R_REWOUND : 0);
                cs.leftTransferCoil.setSleeve(prodL.sleeve);
            }
            if (type !== 'unloading' && type !== 'unload_left') {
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
