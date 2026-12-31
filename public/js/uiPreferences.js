/**
 * 配色（黒基調・白基調）、視点の速さ、表示設定メニュー、操作方法の案内、キーボード操作
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const THEME_KEY = 'zrm.uiTheme';
    const THEMES = Object.freeze(['dark', 'light']);

    function isValidTheme(v) { return typeof v === 'string' && THEMES.indexOf(v) !== -1; }

    function loadTheme() {
        try {
            const v = global.localStorage.getItem(THEME_KEY);
            return isValidTheme(v) ? v : 'dark';
        } catch (e) {
            return 'dark'; // 保存領域が使えない環境では既定の黒基調
        }
    }

    /** 配色の切替。onChange は、グラフのように自分で色を塗る部品へ知らせるために使う */
    function createThemeSwitch(onChange) {
        let theme = loadTheme();
        const buttons = document.querySelectorAll('[data-theme-choice]');
        function apply() {
            document.documentElement.dataset.theme = theme;
            buttons.forEach(function (b) {
                const on = b.dataset.themeChoice === theme;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-pressed', String(on));
            });
            if (typeof onChange === 'function') onChange(theme);
        }
        function setTheme(v) {
            if (!isValidTheme(v)) return false;
            theme = v;
            try { global.localStorage.setItem(THEME_KEY, v); } catch (e) { /* 保存できなくても表示には影響しない */ }
            apply();
            return true;
        }
        buttons.forEach(function (b) { b.addEventListener('click', function () { setTheme(b.dataset.themeChoice); }); });
        apply();
        return { setTheme: setTheme, getTheme: function () { return theme; } };
    }

    const SPEED_KEY = 'zrm.viewSpeed';

    /** 視点の移動と拡大の速さの選択。apply(名前) は、使えない名前なら false を返す */
    function createViewSpeedSwitch(select, apply) {
        if (!select) return;
        let saved = null;
        try { saved = global.localStorage.getItem(SPEED_KEY); } catch (e) { /* 保存領域が使えない環境では標準の速さ */ }
        select.value = apply(saved) ? saved : 'normal';
        select.addEventListener('change', function () {
            if (!apply(select.value)) return;
            try { global.localStorage.setItem(SPEED_KEY, select.value); } catch (e) { /* 保存できなくても、選んだ速さで動く */ }
        });
    }

    /** ボタンで開閉する小さな設定メニュー。外側のクリックとEscキーで閉じる */
    function createPopover(button, panel) {
        if (!button || !panel) return { close: function () { return false; } };
        function setOpen(open) {
            panel.hidden = !open;
            button.setAttribute('aria-expanded', String(open));
            button.classList.toggle('is-active', open);
        }
        button.addEventListener('click', function () { setOpen(panel.hidden); });
        document.addEventListener('pointerdown', function (e) {
            if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) setOpen(false);
        });
        setOpen(false);
        return {
            close: function (returnFocus) {
                if (panel.hidden) return false;
                setOpen(false);
                if (returnFocus) button.focus();
                return true;
            }
        };
    }

    /** 操作方法の案内。閉じるボタン・枠の外・Escキーで閉じる */
    function createHelpDialog(button, dialog) {
        const usable = Boolean(dialog && typeof dialog.showModal === 'function');
        function open() { if (usable && !dialog.open) dialog.showModal(); }
        if (button) button.addEventListener('click', open);
        if (dialog) dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
        return { open: open, isOpen: function () { return usable && dialog.open; } };
    }

    /**
     * キーボード操作。文字入力中・修飾キー併用時・案内表示中は何もしない
     * @param {Object} actions キー名 → 処理。'digit' は数字1〜9を受け取る
     */
    function bindShortcuts(actions, isBlocked) {
        document.addEventListener('keydown', function (e) {
            if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
            const el = e.target;
            const tag = el && el.tagName;
            if (e.key === 'Escape') { if (!isBlocked()) actions.Escape(el); return; }
            if (isBlocked() || tag === 'INPUT' && el.type !== 'checkbox' || tag === 'SELECT' || tag === 'TEXTAREA' || el && el.isContentEditable) return;
            // ボタンやチェック欄の上では、スペースキー本来の「押す」動作を優先する
            if (e.key === ' ' && (tag === 'BUTTON' || tag === 'INPUT')) return;
            if (/^[1-9]$/.test(e.key)) { actions.digit(Number(e.key)); e.preventDefault(); return; }
            const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            if (key === 'digit' || !Object.prototype.hasOwnProperty.call(actions, key)) return;
            if (e.repeat && key !== 'ArrowLeft' && key !== 'ArrowRight') return;
            if (actions[key](el) !== false) e.preventDefault();      // false は「今は使わない」。画面の送りなど、本来の動きに任せる
        });
    }

    global.ZRM.uiPreferences = Object.freeze({
        THEMES: THEMES, createThemeSwitch: createThemeSwitch, createViewSpeedSwitch: createViewSpeedSwitch, createPopover: createPopover,
        createHelpDialog: createHelpDialog, bindShortcuts: bindShortcuts
    });
})(window);
