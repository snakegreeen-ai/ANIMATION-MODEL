/**
 * V30 板破断の進行。圧延の工程を、その時の位置で止めたまま、発生から再開までを順に進める。
 * 終わると、中断した工程の続きへ戻る（止めている間、工程の時刻は進めない）。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const clamp01 = function (v) { return v > 0 ? (v < 1 ? v : 1) : 0; };
    const ease = function (v) { const c = clamp01(v); return c * c * (3 - 2 * c); };

    /**
     * o: { line, state, kit: () => 造形, redraw(dt): 止めた工程を描き直す, prepare(): 造形へ通り道を渡す,
     *      hide(flag): 元の板を隠す・戻す, setGap(k): 圧下の開き 0〜1, setCoolant(flag), done(): 終わった後の後片付け }
     */
    function createStripBreakControl(o) {
        const S = Z.STRIP_BREAK;
        const D = S.LINES[o.line];
        const st = o.state;
        let base = { speed: 0, force: 0, tIn: 0, tOut: 0 };
        let time = 0;
        st.breakElapsed = 0;
        st.breakDuration = S.TOTAL;

        const isOn = function () { return st.mode === 'strip_break'; };
        /** 今の段階と、その中での進み 0〜1 */
        function phase() {
            let s = 0;
            for (let i = 0; i < S.PHASES.length; i++) {
                const p = S.PHASES[i];
                if (st.breakElapsed < s + p.sec || i === S.PHASES.length - 1) return { index: i, key: p.key, def: p, k: clamp01((st.breakElapsed - s) / p.sec) };
                s += p.sec;
            }
            return null;
        }
        /** 板が動く速さの割合 */
        function speedOf(p) {
            if (p.key === 'snap') return 1 - 0.25 * p.k;
            if (p.key === 'stop') return 0.75 * (1 - p.k) * (1 - 0.3 * p.k);
            if (p.key === 'thread') return p.k < 0.95 ? 0.06 : 0;
            if (p.key === 'resume') return 0.06 + 0.24 * p.k;
            return 0;
        }
        function begin() {
            const t = st.telemetry;
            base = { speed: Number(t.lineSpeedMpm) || 0, force: Number(t.rollingForceKn) || 0, tIn: Number(t.tensionInKn) || 0, tOut: Number(t.tensionOutKn) || 0 };
            st.mode = 'strip_break';
            st.breakElapsed = 0;
            st.isPlaying = true;
            st.manualOverrides = {};
            time = 0;
            const kit = o.kit();
            if (kit) { o.prepare(kit); kit.show(true); }
        }
        /** 造形を片付ける。工程を移る時や、組替を始める時にも呼ぶ */
        function clear() {
            st.breakElapsed = 0;
            st.telemetry.note = '';
            const kit = o.kit();
            if (kit) kit.show(false);
            o.hide(false);
            o.setGap(0);
            o.done();
        }
        function draw(dt) {
            const p = phase();
            const v = speedOf(p);
            o.redraw(dt * v);
            time += dt;
            const i = p.index;
            const kit = o.kit();
            const after = function (n) { return i > n ? 1 : i === n ? p.k : 0; };     // 段階 n の進み
            const gap = p.key === 'resume' ? 1 - ease(p.k * 2) : ease(after(2) * 1.6);
            if (kit) {
                o.hide(true);
                kit.setPose({
                    up: ease(after(7)), torn: i < 5,
                    pile: i >= 6 ? 0 : clamp01(0.18 * after(0) + 0.82 * (1 - Math.pow(1 - after(1), 2))),
                    tail: 0.25 * clamp01(after(0) * 1.5) + 0.75 * ease(after(4)), whip: i < 2 ? (1 - after(1)) : 0,
                    lift: after(5), time: time
                });
            }
            o.setGap(gap);
            const wet = i < 2 || (i === 8 && p.k > 0.5);
            o.setCoolant(wet);
            const t = st.telemetry;
            const pull = i === 8 ? ease(p.k) * 0.5 : 0;
            t.stageLabel = '板破断：' + p.def.name;
            t.stepShortLabel = p.def.name;
            t.directionText = '板破断（' + D.place + '）：' + p.def.name;
            t.note = p.def.text;
            t.progressPct = Math.round(st.breakElapsed / S.TOTAL * 100);
            t.lineSpeedMpm = Math.round(base.speed * v);
            t.rollingForceKn = Math.round(base.force * (i < 2 ? 1.12 - 0.5 * after(1) : i === 2 ? 0.62 * (1 - gap) : i === 8 ? 0.5 * (1 - gap) : 0));
            // 張力は切れた瞬間に抜ける
            const drop = i === 0 ? Math.max(0, 1 - p.k * 12) : 0;
            t.tensionInKn = Math.round(base.tIn * Math.max(drop, pull));
            t.tensionOutKn = Math.round(base.tOut * Math.max(drop, pull));
            t.coolantLpm = wet ? 1200 : 0;
            t.activeEquipment = D.ids.slice();
        }
        /** 進める。終わったら true */
        function step(dt) {
            st.breakElapsed += dt;
            if (st.breakElapsed < S.TOTAL) { draw(dt); return false; }
            st.mode = 'rolling';
            clear();
            return true;
        }
        return { isOn: isOn, begin: begin, clear: clear, draw: draw, step: step, phase: phase, 
            /** 破断した所を見る視点。逆転圧延の時は、左右を反対にする */
            getView: function () {
                const flip = function (p) { return [-p[0], p[1], p[2]]; };
                return o.isReverse && o.isReverse() ? Object.assign({}, D.view, { pos: flip(D.view.pos), target: flip(D.view.target) }) : D.view;
            }, getInfo: function () { return D; } };
    }

    Z.createStripBreakControl = createStripBreakControl;
})(window);
