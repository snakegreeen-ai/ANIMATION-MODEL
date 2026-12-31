/**
 * V31 板破断の進行（高速破断・低速破断）。圧延の工程を、その時の位置で止めたまま、発生から再開までを順に進める。
 * 終わると、中断した工程の続きへ戻る（止めている間、工程の時刻は進めない）。
 */
(function (global) {
    'use strict';

    const Z = global.ZRM = global.ZRM || {};
    const clamp01 = function (v) { return v > 0 ? (v < 1 ? v : 1) : 0; };
    const ease = function (v) { const c = clamp01(v); return c * c * (3 - 2 * c); };
    const GAP_OPEN_SEC = 0.6;       // 破断してから、圧下が開ききるまで

    /** 先行材（リール）が t 秒間に動いた長さ。hold 秒まで一定の速さで、stop 秒に止まる */
    function pulled(r, len, t) {
        const v = r.metres ? r.metres / ((r.hold + r.stop) / 2) : len / r.reach;
        const s = Math.max(0, Math.min(r.stop, t));
        const d = Math.max(0, s - r.hold);
        return v * (s - d * d / (2 * (r.stop - r.hold)));
    }

    /**
     * o: { line, state, kit: () => 造形, redraw(dt, reel): 止めた工程を描き直す（reel: 払い出しから後の、カローゼルの進み。それまでは null）, prepare(kit): 造形へ通り道を渡す,
     *      fullMpm(): 今の工程の圧延速度, spin(ds): 巻き取り側のリールだけを ds(m) 回す,
     *      hide(flag): 元の板を隠す・戻す, setGap(k): 圧下の開き 0〜1, setCoolant(flag), done(): 終わった後の後片付け }
     */
    function createStripBreakControl(o) {
        const S = Z.STRIP_BREAK;
        const D = S.LINES[o.line];
        const st = o.state;
        let kind = S.kindOf();
        let plan = S.planOf(o.line);
        /** 段階の順番（その段階が無い時は、最後の次） */
        const order = function (key) { const i = plan.PHASES.findIndex(function (p) { return p.key === key; }); return i < 0 ? plan.PHASES.length : i; };
        /** 段階が始まる秒 */
        const startOf = function (key) { return plan.PHASES.slice(0, order(key)).reduce(function (a, p) { return a + p.sec; }, 0); };
        let base = { speed: 0, full: 0, live: 0, force: 0, tIn: 0, tOut: 0 };
        let time = 0;
        let wound = 0;              // 先行材が動いた長さ（前回描いた時）
        st.breakElapsed = 0;
        st.breakDuration = plan.TOTAL;

        const isOn = function () { return st.mode === 'strip_break'; };
        /** 今の段階と、その中での進み 0〜1 */
        function phase() {
            let s = 0;
            const list = plan.PHASES;
            for (let i = 0; i < list.length; i++) {
                const p = list[i];
                if (st.breakElapsed < s + p.sec || i === list.length - 1) return { index: i, key: p.key, def: p, k: clamp01((st.breakElapsed - s) / p.sec) };
                s += p.sec;
            }
            return null;
        }
        /** 板を送る速さ（m/min） */
        function speedOf(p) {
            if (p.key === 'snap') return base.speed * (1 - 0.25 * p.k);
            if (p.key === 'stop') return base.speed * 0.75 * (1 - p.k) * (1 - 0.3 * p.k);
            if (p.key === 'thread') return p.k < 0.95 ? base.full * 0.06 : 0;
            if (p.key === 'resume') return base.full * (0.06 + 0.24 * p.k);
            if (p.key === 'turn') return base.full * (0.30 + 0.70 * ease(p.k));
            return 0;
        }
        /** kindKey: 'high'（高速破断）か 'low'（低速破断）。それ以外は高速破断として扱う */
        function begin(kindKey) {
            const t = st.telemetry;
            kind = S.kindOf(kindKey);
            plan = S.planOf(o.line, kind.key);
            const live = Number(t.lineSpeedMpm) || 0;
            const full = Math.max(live, Number(o.fullMpm()) || 0);
            base = {
                live: live, full: full, speed: kind.mpm ? Math.min(full, kind.mpm) : full,
                force: Number(t.rollingForceKn) || 0, tIn: Number(t.tensionInKn) || 0, tOut: Number(t.tensionOutKn) || 0
            };
            st.mode = 'strip_break';
            st.breakKind = kind.key;
            st.breakElapsed = 0;
            st.breakDuration = plan.TOTAL;
            st.isPlaying = true;
            st.manualOverrides = {};
            time = 0;
            wound = 0;
            const kit = o.kit();
            if (kit) { o.prepare(kit); kit.show(true); }
        }
        /** 造形を片付ける。工程を移る時や、組替を始める時にも呼ぶ */
        function clear() {
            st.breakElapsed = 0;
            st.breakKind = null;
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
            const last = order('eject');            // 途中のコイルを払い出す段階（無いラインでは、並びの最後の次）
            o.redraw(base.live > 0 ? dt * v / base.live : 0, p.index < last ? null : {
                key: p.key, k: p.k, s: st.breakElapsed - startOf('eject'), t: st.breakElapsed - startOf('turn'), dur: p.def.sec
            });
            time += dt;
            const i = p.index;
            const kit = o.kit();
            const after = function (n) { return i > n ? 1 : i === n ? p.k : 0; };     // 段階 n の進み
            // 圧下は、破断した瞬間に開き始める。戻すのは再開の時だけ
            const gap = p.key === 'turn' ? 0 : p.key === 'resume' ? 1 - ease(p.k * 2) : ease(st.breakElapsed / GAP_OPEN_SEC);
            if (kit) {
                o.hide(true);
                if (i >= last) o.prepare(kit);          // 板の行き先が、ラッパー側のリールへ変わる
                const gone = Math.min(last, order('thread'));
                // 先行材：破断から停止までリールが引き、切断の段階で残りを巻き取る
                const len = kit.leadLength();
                const stopAt = pulled(kind.reel, len, Infinity);
                const run = pulled(kind.reel, len, st.breakElapsed) + ease(after(4)) * Math.max(0.9, len + 0.9 - stopAt);
                if (i < gone) o.spin(Math.max(0, run - wound - dt * v / 60));
                wound = run;
                const moving = 1 - clamp01(st.breakElapsed / kind.reel.stop);
                kit.setPose({
                    heap: kind.heap, up: ease(after(order('thread'))), torn: i < 5, showTail: i < gone,
                    pile: i >= 6 ? 0 : clamp01(0.22 * after(0) + 0.78 * (1 - Math.pow(1 - after(1), 2))),
                    run: run, whip: kind.whip * Math.sqrt(moving), flap: kind.flap * (1 - ease(after(4))), shake: moving,
                    lift: after(5), box: i >= 4, time: time
                });
            }
            o.setGap(gap);
            const wet = i < 2 || (p.key === 'resume' && p.k > 0.5) || p.key === 'turn';
            o.setCoolant(wet);
            const t = st.telemetry;
            const pull = p.key === 'turn' ? 0.5 + 0.5 * ease(p.k) : p.key === 'resume' ? ease(p.k) * 0.5 : 0;
            t.stageLabel = kind.name + '：' + p.def.name;
            t.stepShortLabel = p.def.name;
            t.directionText = kind.name + '（' + D.place + '）：' + p.def.name;
            t.note = p.def.text;
            t.progressPct = Math.round(st.breakElapsed / plan.TOTAL * 100);
            t.lineSpeedMpm = Math.round(v);
            // 荷重は、圧下が開くのと一緒に抜ける
            t.rollingForceKn = Math.round(base.force * (i === 0 ? 1 - gap : pull > 0 ? (p.key === 'turn' ? pull : 0.5 * (1 - gap)) : 0));
            // 張力は切れた瞬間に抜ける
            const drop = i === 0 ? Math.max(0, 1 - p.k * 12) : 0;
            t.tensionInKn = Math.round(base.tIn * Math.max(drop, pull));
            t.tensionOutKn = Math.round(base.tOut * Math.max(drop, pull));
            t.coolantLpm = wet ? 1200 : 0;
            t.activeEquipment = D.ids.concat(D.reels[o.isReverse && o.isReverse() ? 1 : 0]);
        }
        /** 進める。終わったら true */
        function step(dt) {
            st.breakElapsed += dt;
            if (st.breakElapsed < plan.TOTAL) { draw(dt); return false; }
            st.mode = 'rolling';
            clear();
            return true;
        }
        return {
            isOn: isOn, begin: begin, clear: clear, draw: draw, step: step, phase: phase,
            getKind: function () { return kind; },
            /** 視点の番号。0: 停止まで、1: 点検から、2: 途中のコイルの払い出し、3: 巻き付けと再開、4: 公転（2〜4はPLTCMだけ） */
            viewStage: function () { const p = phase(); return p.index < 3 ? 0 : p.index < order('eject') ? 1 : p.key === 'eject' ? 2 : p.key === 'turn' ? 4 : 3; },
            /** 段階に合った視点。停止まではリールまで広く、点検からは折れ重なりに寄り、払い出しからはカローゼルに寄る。逆転圧延の時は、左右を反対にする */
            getView: function () {
                const n = this.viewStage();
                const v = [D.view, D.near, D.wind, D.wrap, D.wind][n];
                const flip = function (p) { return [-p[0], p[1], p[2]]; };
                return o.isReverse && o.isReverse() ? Object.assign({}, v, { pos: flip(v.pos), target: flip(v.target) }) : v;
            },
            getInfo: function () { return D; }
        };
    }

    Z.createStripBreakControl = createStripBreakControl;
})(window);
