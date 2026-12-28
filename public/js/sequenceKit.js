/**
 * V7 工程シーケンス共用関数（PLTCM / CGL 共用）
 * 進捗(0〜1)から動作量を求める補間と、クレーン・コイルカーの定型動作。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    function clamp01(v) { return v > 0 ? (v < 1 ? v : 1) : 0; }
    /** 区間[a,b]の進み（0〜1、直線） */
    function seg(t, a, b) { return clamp01((t - a) / (b - a)); }
    /** 区間[a,b]の進み（加減速付き） */
    function ease(t, a, b) { const c = seg(t, a, b); return c * c * (3 - 2 * c); }
    function mix(a, b, k) { return a + (b - a) * k; }
    /** a〜bで立上り、c〜dで戻る動作 */
    function pulse(t, a, b, c, d) { return ease(t, a, b) * (1 - ease(t, c, d)); }

    /**
     * 溶接点での切断を中心にした工程の進み（0〜1）。切断の時刻 cut（秒）で必ず k になる。
     * 切断の後は full 秒で全体が進む速さ。切断が早い時は、前の準備だけを速めて、工程の始まりを必ず 0 にする
     */
    function cutProgress(sec, cut, k, full) {
        const pre = Math.max(1e-3, Math.min(cut, k * full));
        return sec < cut ? k * clamp01((sec - (cut - pre)) / pre) : clamp01(k + (sec - cut) / full);
    }

    /** コンベヤ先頭へのクレーン積込み。t内の[a,b]で行う。戻り値: 受台にコイルが載ったか */
    function craneLoad(p, t, a, b) {
        const k = seg(t, a, b);
        if (k <= 0) { p.crane = [0, 1, true, 0]; return false; }
        if (k < 0.52) { p.crane = [ease(k, 0, 0.28), 1 - ease(k, 0.24, 0.52), true, 0]; return false; }
        p.crane = [1 - ease(k, 0.88, 1), ease(k, 0.68, 0.90), false, 1.55 * pulse(k, 0.52, 0.68, 0.90, 1)];
        return true;
    }

    /** シャトル台車からの吊上げ。t内の[a,b]で行い、空になった台車は建屋外へ出る */
    function craneGrab(p, t, a, b, w) {
        const k = seg(t, a, b);
        const held = k >= 0.62;
        p.craneInW = w;
        if (t < b) p.crane = [0, held ? ease(k, 0.64, 1) : 1 - ease(k, 0.06, 0.42), held, 1.55 * pulse(k, 0, 0.06, 0.44, 0.60)];
        p.agvIn = [ease(t, b, b + 0.14), !held];
    }

    // リールへコイルを渡した後の順番。先端支持を閉じる → ドラムを拡げる → 受け台を下げる → 台車が戻る
    // （片持ちのまま拡げて受け台を下げると、コイルの重さでドラムがたわむ）
    const SEAT = Object.freeze({ on: 0.50, support: 0.61, expand: 0.68, down: 0.83 });
    /** 装入の今の動きの説明。k: loadReel の区間の進み。装入の前後は空文字 */
    function loadNote(k) {
        if (k < SEAT.on || k >= SEAT.down) return '';
        return k < SEAT.support ? '先端支持を閉じ中（片持ちのドラムの先を支える）' : (k < SEAT.expand ? '先端支持が閉じた → ドラムを拡げ、コイルの内側をつかむ' : 'コイルの重さを先端支持とドラムで受けた → 台車の受け台を下げる');
    }
    /** 待機位置から後続リールへの装入。戻り値は {car:[pos,lift,coil], reel:bool, expand, support, note} */
    function loadReel(t, a, b, from) {
        const k = seg(t, a, b);
        const pos = k < 0.62 ? mix(from, 1, ease(k, 0.10, 0.45)) : 1 - ease(k, SEAT.down, 1);
        const lift = k < SEAT.on ? mix(from > 0 ? 1 : 0, 1, ease(k, 0, 0.10)) : 1 - ease(k, SEAT.expand, SEAT.down);
        return { car: [pos, lift, k < SEAT.on], reel: k >= SEAT.on, expand: ease(k, SEAT.support, SEAT.expand), support: ease(k, SEAT.on, SEAT.support), note: loadNote(k) };
    }

    /**
     * 横行台車からコイルカーへの受渡し。q(0〜1) で「横行 → 受け取り → 待機位置へ前進 → 横行台車が戻る」
     * （横行台車は、受け台の支柱がレール上から抜けた後に戻る）
     */
    function receiveCoil(q, reelNorm, touch, wait) {
        const got = q >= 0.38;
        return {
            got: got, transfer: reelNorm * (ease(q, 0.03, 0.28) - ease(q, 0.76, 0.97)),
            car: got ? [wait * ease(q, 0.55, 0.74), mix(touch, 1, ease(q, 0.38, 0.54)), true] : [0, touch * seg(q, 0.29, 0.38), false]
        };
    }

    const AT_SHEAR = 0.62;      // 口出しした先端が、切断のために待つ位置（全長に対する割合）
    const AT_JOIN = 0.90;       // 次コイルの先端が、溶接の順番を待つ位置
    /**
     * 払出しレーンの帯鋼 [尾端, 先端]。戻り値 { lead:払出し中, fol:後続 }
     * phase: 'load' 装入中 / 'thread' 初回通板 / 'steady' 連続運転＋後続の口出し / 'weld' 尾端抜けと後続の送り込み / 'run' 切替後
     */
    function payoffStrip(phase, t) {
        if (phase === 'thread') return { lead: [0, AT_SHEAR * ease(t, 0.29, 0.44) + (1 - AT_SHEAR) * ease(t, 0.53, 0.60)], fol: null };
        if (phase === 'steady') return { lead: [0, 1], fol: t > 0.64 ? [0, AT_SHEAR * ease(t, 0.64, 0.77) + (AT_JOIN - AT_SHEAR) * ease(t, 0.86, 0.97)] : null };
        if (phase === 'weld') return { lead: t < 0.25 ? [ease(t, 0.16, 0.25), 1] : null, fol: [0, AT_JOIN + (1 - AT_JOIN) * ease(t, 0.25, 0.33)] };
        if (phase === 'run') return { lead: null, fol: [0, 1] };
        return { lead: null, fol: null };
    }

    const SNUB_ON = 0.02;       // 板の速さがこれ以下なら、スナバーロールで押さえる（m/s）
    const SNUB_OFF = 0.25;      // これ以上なら、完全に離す（m/s）
    /** ブライドルのスナバーロールの押付け 1〜0。止まっている間だけ板をロールへ押し付け、動き出したら離す */
    function snubPress(v) { const s = Math.abs(Number(v)); return isFinite(s) ? 1 - ease(s, SNUB_ON, SNUB_OFF) : 1; }
    /** bridles: 各ブライドルの { zone, setSnub }、v: { 区間の名前: 板の速さ（m/s） } */
    function setBridleSnubs(bridles, v) { bridles.forEach(function (b) { b.setSnub(snubPress(v && v[b.zone])); }); }

    global.ZRM.sequenceKit = Object.freeze({
        snubPress: snubPress, setBridleSnubs: setBridleSnubs,
        clamp01: clamp01, seg: seg, ease: ease, mix: mix, pulse: pulse, cutProgress: cutProgress,
        payoffStrip: payoffStrip, craneLoad: craneLoad, craneGrab: craneGrab, loadReel: loadReel, receiveCoil: receiveCoil
    });
})(window);
