/**
 * V20 単位の変換の画面。どの欄に入れても、同じ量のほかの単位へ変換する。下に早見表を出す
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 有効5桁で表す（早見表）。98.0665 のような端数が、2進数の誤差で切り捨てられないよう、わずかに足して丸める */
    const show = function (v) { return isFinite(v) ? (v * (1 + 1e-12)).toLocaleString('ja-JP', { maximumSignificantDigits: 5 }) : '-'; };

    function buildUnits(root) {
        const U = global.ZRM.units;
        const make = global.ZRM.uiKit.make;
        root.textContent = '';
        root.appendChild(make('p', 'learn-lead', 'どの欄に数値を入れても、ほかの単位へすぐに変換します。'));
        let grid = null;
        let group = null;
        U.LIST.forEach(function (q) {
            if (q.group !== group) {
                group = q.group;
                root.appendChild(make('h3', '', group));
                grid = make('div', 'unit-grid');
                root.appendChild(grid);
            }
            const card = make('section', 'unit-card');
            card.dataset.quantity = q.id;
            card.appendChild(make('h4', '', q.name));
            card.appendChild(make('p', 'learn-note', q.say));
            const fields = q.units.map(function (u) {
                const row = make('label', 'unit-row');
                const input = make('input', 'theory-num');
                input.type = 'number';
                input.step = 'any';
                input.dataset.unit = u.id;
                input.setAttribute('aria-label', q.name + ' ' + u.label);
                row.appendChild(input);
                row.appendChild(make('span', '', u.label));
                card.appendChild(row);
                return input;
            });
            const spread = function (from, value) {
                fields.forEach(function (f) {
                    if (f === from) return;
                    const v = U.convert(q.id, value, from.dataset.unit, f.dataset.unit);
                    f.value = isFinite(v) ? String(Number(v.toPrecision(7))) : '';      // 数値でない時は空にし、前の結果を残さない
                });
            };
            fields.forEach(function (f) { f.addEventListener('input', function () { spread(f, f.value.trim() === '' ? NaN : Number(f.value)); }); });
            const start = fields[q.units.length === 2 ? 1 : 0];                          // 始めは代表の値を入れておく（空の欄だけだと使い方が伝わらない）
            start.value = String(q.rows[Math.floor(q.rows.length / 2)]);
            spread(start, Number(start.value));
            card.appendChild(table(q));
            grid.appendChild(card);
        });
        root.appendChild(make('p', 'learn-note', U.NOTE));
    }

    /** 早見表。単位が2つなら左右に両方の向き、3つ以上なら先頭の単位からの一覧 */
    function table(q) {
        const U = global.ZRM.units;
        const make = global.ZRM.uiKit.make;
        const t = make('table', 'theory-table unit-table');
        const line = function (tag, cells) {
            const tr = make('tr');
            cells.forEach(function (c) { const el = make(tag, '', c); if (tag === 'th') el.scope = 'col'; tr.appendChild(el); });
            t.appendChild(tr);
        };
        const u = q.units;
        const short = function (x) { return x.label.split('（')[0]; };       // 表は幅が狭いため、かっこ書きを省く
        if (u.length === 2) t.classList.add('is-pair');
        const to = function (v, a, b) { return show(U.convert(q.id, v, a.id, b.id)); };
        if (u.length === 2) {
            line('th', [short(u[1]), '→ ' + short(u[0]), short(u[0]), '→ ' + short(u[1])]);
            q.rows.forEach(function (v) { line('td', [show(v), to(v, u[1], u[0]), show(v), to(v, u[0], u[1])]); });
        } else {
            line('th', u.map(short));
            q.rows.forEach(function (v) { line('td', u.map(function (x) { return to(v, u[0], x); })); });
        }
        const wrap = make('div', 'theory-scroll');
        wrap.appendChild(t);
        return wrap;
    }

    global.ZRM.buildUnits = buildUnits;
})(window);
