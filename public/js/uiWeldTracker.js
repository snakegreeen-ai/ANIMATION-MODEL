/**
 * V12 溶接点の現在地を示す帯（PLTCM。V14 で CGL にも対応）
 * 設備を通板順に並べ、溶接点が今どこにあるか、いま何をしているかを3D画面の下に出す。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    // PLTCM の設備。CGL は、模型の帯鋼区間から求めた一覧を計器の値（tel.weldStations）で受け取る
    // [名前, 溶接点の位置（帯鋼区間の番号＋割合、0〜10）]。位置は表示の間隔をそろえるための目安
    const STATIONS = Object.freeze([
        ['溶接機', 0.5], ['入側ルーパー', 3.5], ['レベラー', 4.21], ['酸洗', 4.75], ['中間ルーパー', 5.5],
        ['トリマー', 6.36], ['圧延前ルーパー', 7.5], ['圧延機', 8.6], ['シャー', 8.974], ['巻取', 10]
    ].map(Object.freeze));

    /** 設備の一覧として使えるか（2つ以上、位置は小さい順の数値） */
    function stationsOf(tel) {
        const s = tel && tel.weldStations;
        return Array.isArray(s) && s.length > 1 && s.every(function (q, i) { return Array.isArray(q) && isFinite(q[1]) && (!i || q[1] > s[i - 1][1]); }) ? s : STATIONS;
    }

    /** 溶接点の位置を、設備を等間隔に並べた帯の上の割合(0〜1)へ直す。位置が無い時は null。stations を省くと PLTCM */
    function toRatio(pos, stations) {
        if (typeof pos !== 'number' || !isFinite(pos)) return null;
        const list = stations || STATIONS;
        const n = list.length - 1;
        if (pos <= list[0][1]) return 0;
        for (let i = 1; i <= n; i++) {
            const a = list[i - 1][1];
            const b = list[i][1];
            if (pos <= b) return (i - 1 + (pos - a) / (b - a)) / n;
        }
        return 1;
    }

    function createWeldTracker(host) {
        const make = global.ZRM.uiKit.make;
        const setText = global.ZRM.uiKit.setText;
        if (!host) return { update: function () { return false; } };
        host.textContent = '';
        const text = make('div', 'weld-track-text');
        const rail = make('div', 'weld-track-rail');
        const fill = make('span', 'weld-track-fill');
        const dot = make('span', 'weld-track-dot');
        rail.append(fill, dot);
        const names = make('div', 'weld-track-names');
        host.append(text, rail, names);
        let shown = null;
        let items = [];
        /** ラインが替わったら、設備名を並べ直す */
        function setStations(list) {
            if (list === shown) return;
            shown = list;
            names.textContent = '';
            items = list.map(function (s) {
                const el = make('span', '', String(s[0]).replace(/ルーパー$/, '\u200bルーパー'));       // 長い名前は「入側／ルーパー」の所で折り返す
                names.appendChild(el);
                return el;
            });
        }

        /** tel.weldPos を持つラインだけ表示する。戻り値は表示したかどうか */
        function update(tel, visible) {
            const show = Boolean(visible && tel && tel.weldPos !== undefined);
            host.hidden = !show;
            if (host.parentElement) host.parentElement.classList.toggle('has-tracker', show);   // 帯を出す間は操作の案内を畳む
            if (!show) return false;
            const list = stationsOf(tel);
            setStations(list);
            const k = toRatio(tel.weldPos, list);
            dot.hidden = k === null;
            const pct = (k === null ? 0 : k * 100).toFixed(1) + '%';
            if (dot.style.left !== pct) { dot.style.left = pct; fill.style.width = pct; }
            const near = k === null ? -1 : Math.round(k * (list.length - 1));
            items.forEach(function (el, i) { el.classList.toggle('is-near', i === near); });
            setText(text, String(tel.directionText || ''));
            return true;
        }
        return { update: update };
    }

    global.ZRM.weldTracker = Object.freeze({ STATIONS: STATIONS, toRatio: toRatio, stationsOf: stationsOf, create: createWeldTracker });
})(window);
