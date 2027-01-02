/**
 * V39 見学・学習で、説明中の工程が終わったら、その姿勢のまま運転を止める
 * 見学（uiTour.js）が止める工程の種類を決め、4つの運転（ZRM・PLTCM・CGL・製鋼と熱延）が、工程の終わりで check を呼ぶ。
 * 止まった後に「再生」を押すと、次の工程へ進む（1回止めたら、止める指定は消える）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    let type = null;
    let done = null;

    /** 止める工程の種類と、止まった時に呼ぶ処理。種類が null なら止めない */
    function set(stepType, onStop) {
        type = typeof stepType === 'string' && stepType ? stepType : null;
        done = type && typeof onStop === 'function' ? onStop : null;
    }
    /** 工程の長さに達した時に呼ぶ。止めたら true（呼んだ側は、次の工程へ進めない） */
    function check(state) {
        if (!type || state.mode !== 'rolling') return false;
        const cur = state.steps[state.stepIndex];
        const next = state.steps[state.stepIndex + 1];
        if (!cur || cur.type !== type || (next && next.type === type)) return false;      // 同じ種類が続く間（ZRMの圧延のパス）は、最後まで見せる
        const fn = done;
        set(null);
        state.stepElapsed = cur.durationSec;
        state.isPlaying = false;
        if (fn) fn();
        return true;
    }

    global.ZRM.stepStop = Object.freeze({ set: set, check: check, getType: function () { return type; } });
})(window);
