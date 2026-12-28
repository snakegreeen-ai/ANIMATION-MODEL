/**
 * V25 機器名と用語の言語（日本語・英語）。説明の文は、どちらを選んでも日本語のまま
 * 名前を画面へ出す所は、必ずここを通す
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const KEY = 'zrm.nameLang';
    const LANGS = Object.freeze(['ja', 'en']);
    const isValid = function (v) { return typeof v === 'string' && LANGS.indexOf(v) !== -1; };
    const own = function (o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); };
    const listeners = [];
    let lang = 'ja';
    try { const v = global.localStorage.getItem(KEY); if (isValid(v)) lang = v; } catch (e) { /* 保存領域が使えない環境では日本語 */ }

    const isEn = function () { return lang === 'en'; };
    /** 札に出す短い英語名。かっこの中と、階の前置きを省く */
    const shortEn = function (s) { return s.replace(/\s*\([^)]*\)/g, '').replace(/^Basement B1F:\s*/, 'B1F ').trim() || s; };

    /** 機器の名前 */
    function nameOf(eq) { return isEn() && eq.enName ? eq.enName : eq.name; }
    /** 選んでいない方の言語の名前 */
    function otherOf(eq) { return isEn() ? eq.name : eq.enName || ''; }
    /** 機器の短い名前（3D画面の札、運転モニタ） */
    function shortOf(eq) { return isEn() && eq.enName ? shortEn(eq.enName) : eq.shortName || eq.name; }
    /** 機器一覧の区分 */
    function areaOf(area) {
        const en = global.ZRM.AREA_EN || {};
        return isEn() && own(en, area.id) ? en[area.id] : area.name;
    }
    /** 用語集の言葉 */
    function termOf(g) { return isEn() && g.en ? g.en : g.term; }

    /** 言語を替える。使えない値なら false */
    function setLang(v) {
        if (!isValid(v)) return false;
        if (v === lang) return true;
        lang = v;
        try { global.localStorage.setItem(KEY, v); } catch (e) { /* 保存できなくても表示は変わる */ }
        paint();
        listeners.forEach(function (fn) { fn(lang); });
        return true;
    }
    function paint() {
        document.querySelectorAll('[data-name-lang]').forEach(function (b) {
            const on = b.dataset.nameLang === lang;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', String(on));
        });
    }
    /** 切替ボタン（画面に何か所あってもよい）を働かせる */
    function wireButtons() {
        document.querySelectorAll('[data-name-lang]').forEach(function (b) { b.addEventListener('click', function () { setLang(b.dataset.nameLang); }); });
        paint();
    }

    global.ZRM.nameLang = Object.freeze({
        LANGS: LANGS, get: function () { return lang; }, set: setLang, wireButtons: wireButtons,
        onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
        nameOf: nameOf, otherOf: otherOf, shortOf: shortOf, areaOf: areaOf, termOf: termOf
    });
})(window);
