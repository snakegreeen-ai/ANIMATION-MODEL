/**
 * V13 続きからの再開
 * ブラウザがページを落として読み直した時に、直前のライン・工程・視点・運転条件へ戻す。
 * 保存先は sessionStorage（このタブを閉じるまで。外部へは送らない・個人情報は含めない）。
 * 保存値は書き換えられる前提で、読み込む時に全項目を検査する。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const KEY = 'steelLineSim.resume';
    const RUN_KEY = 'steelLineSim.run';
    const LINES = Object.freeze(['zrm', 'pltcm', 'cgl', 'steel', 'hsm']);
    const SPEEDS = Object.freeze([0.5, 1, 2, 5, 10]);   // 画面で選べる速度
    const SEE_KEYS = Object.freeze(['xray', 'floor', 'elec', 'room']);
    const MAX_LEN = 4000;          // 保存文字列の上限。これより長い値は読まない
    const MAX_FAILS = 3;           // 続けて落ちた回数がこれに達したら、再開をやめて最初から始める
    const STABLE_SEC = 60;         // この時間だけ動き続けたら、落ちた回数を0へ戻す
    const REPLAY_DT = 0.1;
    const REPLAY_MAX = 3000;       // 工程の途中まで進める計算の回数の上限

    function storage() {
        try { return global.sessionStorage; } catch (e) { return null; }
    }
    function read(key) {
        try {
            const s = storage().getItem(key);
            if (typeof s !== 'string' || s.length > MAX_LEN) return null;
            const v = JSON.parse(s);
            return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
        } catch (e) { return null; }
    }
    function write(key, value) {
        try { storage().setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    }

    const isNum = function (v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; };
    const isInt = function (v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; };
    const isPoint = function (p) { return Array.isArray(p) && p.length === 3 && p.every(function (v) { return isNum(v, -500, 500); }); };

    /** 「学ぶ」の続き。ここでは形だけを確かめ、実在する場所かどうかは uiTour・uiTheory が確かめる */
    function cleanLearn(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const word = function (v) { return typeof v === 'string' && v.length > 0 && v.length <= 20; };
        const t = raw.tour;
        const p = raw.page;
        const out = { tour: null, page: null };
        if (t && typeof t === 'object' && word(t.kind) && isInt(t.index, 0, 199)) out.tour = { kind: t.kind, line: word(t.line) ? t.line : null, index: t.index, auto: t.auto === true, hold: t.hold === true, ended: t.ended === true, chase: t.chase !== false };
        if (p && typeof p === 'object' && (p.dialog === 'theory' || p.dialog === 'control') && word(p.id)) {
            const input = {};
            if (p.input && typeof p.input === 'object') Object.keys(p.input).slice(0, 30).forEach(function (k) { const v = p.input[k]; if (word(k) && k !== '__proto__' && (isNum(v, -1e9, 1e9) || word(v))) input[k] = v; });
            out.page = { dialog: p.dialog, id: p.id, input: input };
        }
        return out.tour || out.page ? out : null;
    }

    /** 保存値を検査し、使える項目だけの新しい記録を返す。ライン・工程が不正なら null */
    function sanitize(raw) {
        if (!raw || typeof raw !== 'object') return null;
        if (LINES.indexOf(raw.line) === -1 || !isInt(raw.step, 0, 99) || !isNum(raw.elapsed, 0, 3600)) return null;
        const see = raw.see && typeof raw.see === 'object' ? raw.see : {};
        const w = raw.winding && typeof raw.winding === 'object' ? raw.winding : null;
        const out = {
            line: raw.line,
            step: raw.step,
            elapsed: raw.elapsed,
            cycle: isInt(raw.cycle, 0, 1e6) ? raw.cycle : 0,
            playing: raw.playing !== false,
            speed: SPEEDS.indexOf(raw.speed) !== -1 ? raw.speed : 1,
            repeat: raw.repeat !== false,
            inspect: raw.inspect === true,
            passCount: isInt(raw.passCount, 1, 9) ? raw.passCount : null,
            product: raw.product === 'GI' || raw.product === 'GA' ? raw.product : null,
            winding: w && typeof w.ltr === 'string' && typeof w.rtr === 'string' ? { ltr: w.ltr, rtr: w.rtr } : null,
            interleave: raw.interleave !== false,
            spmUse: raw.spmUse !== false,
            tlUse: raw.tlUse !== false,
            view: typeof raw.view === 'string' && raw.view.length <= 40 ? raw.view : null,
            see: {},
            follow: raw.follow === 'step' || raw.follow === 'weld' ? raw.follow : null,     // 「工程を追う」「溶接点を追う」
            pos: isPoint(raw.pos) ? raw.pos.slice() : null,
            target: isPoint(raw.target) ? raw.target.slice() : null,
            learn: cleanLearn(raw.learn),
            quality: typeof raw.quality === 'string' && raw.quality.length <= 20 ? raw.quality : null
        };
        SEE_KEYS.forEach(function (k) { out.see[k] = see[k] === true; });
        return out;
    }

    /** 今の運転から記録を作る。組替中は、中断した工程（直前の記録）を残す */
    function capture(line, state, prev) {
        const keep = state.mode !== 'rolling' && prev && prev.line === line;
        const rolling = state.mode === 'rolling';
        return {
            line: line,
            step: keep ? prev.step : (rolling ? state.stepIndex : 0),
            elapsed: keep ? prev.elapsed : (rolling ? state.stepElapsed : 0),
            cycle: state.cycleCount || 0,
            playing: Boolean(state.isPlaying),
            speed: state.speedMultiplier,
            repeat: state.continuousRepeat !== false,
            inspect: state.forceSamplingInspection === true,
            passCount: state.passCount,
            product: state.productMode,
            winding: state.winding ? { ltr: state.winding.ltr, rtr: state.winding.rtr } : null,
            interleave: state.interleave !== false,
            spmUse: state.spmUse !== false,
            tlUse: state.tlUse !== false
        };
    }

    /**
     * 記録した工程・経過時間まで運転を進める。
     * 姿勢を直接書き込まず、通常の運転と同じ計算で進めるため、途中の姿勢が食い違わない
     */
    function applyToEngine(engine, rec) {
        const st = engine.state;
        if (rec.passCount && rec.passCount !== st.passCount) engine.setPassCount(rec.passCount);
        if (rec.winding && engine.setReelWinding) {
            engine.setReelWinding('ltr', rec.winding.ltr);
            engine.setReelWinding('rtr', rec.winding.rtr);
        }
        if (engine.setInterleave) engine.setInterleave(rec.interleave);
        if (engine.setSpmUse && engine.setLevelerUse) {
            engine.setSpmUse(rec.spmUse !== false);
            engine.setLevelerUse(rec.tlUse !== false);
            engine.settleUse();
        }
        if (rec.product && engine.setProductMode && engine.setProductMode(rec.product)) st.gaPos = rec.product === 'GA' ? 1 : 0;
        if (engine.setContinuousRepeat) engine.setContinuousRepeat(rec.repeat);
        if (engine.setSamplingInspectionMode) engine.setSamplingInspectionMode(rec.inspect);
        st.cycleCount = rec.cycle;
        if (!engine.jumpToStep(rec.step)) {
            engine.reset();
            engine.setSpeedMultiplier(rec.speed);
            return false;
        }
        engine.setSpeedMultiplier(1);
        engine.setPlaying(true);
        const goal = Math.min(rec.elapsed, st.steps[rec.step].durationSec - REPLAY_DT * 1.5);
        for (let i = 0; i < REPLAY_MAX && st.stepIndex === rec.step && st.stepElapsed < goal; i++) engine.update(REPLAY_DT);
        engine.setSpeedMultiplier(rec.speed);
        engine.setPlaying(rec.playing);
        return true;
    }

    /** 異常終了の見張り。閉じる時に印を消し、次に開いた時に印が残っていれば「落ちた」と判断する */
    function createRunGuard() {
        const last = read(RUN_KEY);
        // ブラウザが省メモリーのために休ませたタブは、落ちたとは数えない（続きからは再開する）
        const discarded = global.document.wasDiscarded === true;
        const crashed = Boolean(last && last.alive === true) && !discarded;
        let fails = crashed ? Math.min(99, (isInt(last.fails, 0, 99) ? last.fails : 0) + 1) : 0;
        let alive = true;
        let stable = 0;
        const mark = function () { write(RUN_KEY, { alive: alive, fails: fails }); };
        mark();
        return {
            crashed: crashed,
            getFails: function () { return fails; },
            giveUp: function () { return fails >= MAX_FAILS; },
            /** 安定して動いた時間を数える */
            tick: function (sec) {
                if (!fails || !isNum(sec, 0, 10)) return;
                stable += sec;
                if (stable >= STABLE_SEC) { fails = 0; mark(); }
            },
            close: function () { alive = false; mark(); },
            reopen: function () { alive = true; mark(); }
        };
    }

    global.ZRM.sessionResume = Object.freeze({
        KEY: KEY, RUN_KEY: RUN_KEY,
        load: function () { return sanitize(read(KEY)); },
        save: function (rec) { return Boolean(sanitize(rec)) && write(KEY, rec); },
        clear: function () { try { storage().removeItem(KEY); } catch (e) { /* 消せなくても動作は続ける */ } },
        capture: capture,
        applyToEngine: applyToEngine,
        createRunGuard: createRunGuard
    });
})(window);
