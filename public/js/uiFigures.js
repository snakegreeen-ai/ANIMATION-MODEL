/**
 * V35 工程の断面図と大きさ比べの画面。絵の中の番号と、横に並べた説明を組にして見せる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /**
     * @param {HTMLDialogElement} dialog
     * @param {Object} opt { openDialog(dialog), onVisit(line, index)（見学の場所を開く） }
     */
    function createFigures(dialog, opt) {
        const Z = global.ZRM;
        const make = Z.uiKit.make;
        const SIZE = 'size';
        const body = dialog ? dialog.querySelector('.learn-body') : null;
        const tabs = dialog ? dialog.querySelector('.theory-tabs') : null;
        const find = function (id) { return Z.SECTION_FIGURES.find(function (f) { return f.id === id; }) || null; };
        let page = Z.SECTION_FIGURES[0].id;

        function buildSection(f) {
            const grid = make('div', 'fig-grid');
            const pic = Z.sectionArt.draw(f.id, f.notes.map(function (n) { return n.at; }), 1, f.name + 'の断面図。' + f.notes.map(function (n, i) { return (i + 1) + ' ' + n.name; }).join('、'));
            if (pic) { const w = make('div', 'fig-pic'); w.appendChild(pic); grid.appendChild(w); }
            const side = make('div', 'fig-side');
            const list = make('ol', 'fig-notes');
            f.notes.forEach(function (n, i) {
                const li = make('li', '');
                li.appendChild(make('span', 'map-no', String(i + 1)));
                const t = make('div', '');
                t.appendChild(make('b', '', n.name));
                t.appendChild(make('p', '', n.text));
                li.appendChild(t);
                list.appendChild(li);
            });
            side.appendChild(list);
            const dl = make('dl', 'fig-facts');
            f.temps.forEach(function (q) { const r = make('div', ''); r.appendChild(make('dt', '', q[0])); r.appendChild(make('dd', '', q[1])); dl.appendChild(r); });
            side.appendChild(dl);
            const go = make('div', 'fig-go');
            f.stops.forEach(function (q) {
                const b = make('button', 'btn-secondary', '3Dで見る：' + Z.UI_PROFILES[q[0]].shortName + '「' + Z.TOURS[q[0]][q[1]].title + '」');
                b.type = 'button';
                b.addEventListener('click', function () { dialog.close(); opt.onVisit(q[0], q[1]); });
                go.appendChild(b);
            });
            side.appendChild(go);
            grid.appendChild(side);
            return grid;
        }
        function buildSize() {
            const box = make('div', 'fig-sizes');
            Z.SIZE_FIGURES.items.forEach(function (q) {
                const s = make('section', 'fig-size');
                s.appendChild(make('h3', '', q.name));
                const pic = Z.sectionArt.draw(q.art, [], 1, q.name);
                if (pic) s.appendChild(pic);
                s.appendChild(make('p', '', q.text));
                box.appendChild(s);
            });
            return box;
        }
        function build() {
            if (!body) return;
            Array.from(tabs.children).forEach(function (b) { const on = b.dataset.figure === page; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
            const f = find(page);
            body.textContent = '';
            body.appendChild(make('p', 'learn-lead', f ? f.lead : Z.SIZE_FIGURES.lead));
            body.appendChild(f ? buildSection(f) : buildSize());
            if (f) body.appendChild(make('p', 'learn-note', '説明用に形を簡単にした図です。大きさの比率は実物どおりではなく、数値は代表的な値です。'));
            body.scrollTop = 0;
        }
        if (tabs) {
            Z.SECTION_FIGURES.concat([{ id: SIZE, name: Z.SIZE_FIGURES.name }]).forEach(function (f) {
                const b = make('button', 'tab-btn', f.name);
                b.type = 'button';
                b.dataset.figure = f.id;
                b.setAttribute('role', 'tab');
                b.addEventListener('click', function () { page = f.id; build(); });
                tabs.appendChild(b);
            });
        }
        return {
            /** 開く。id が無い・知らない時は、前に見ていた図を出す */
            open: function (id) {
                if (id === SIZE || find(id)) page = id;
                build();
                const ok = opt.openDialog(dialog);
                const tab = tabs && tabs.querySelector('.is-active');
                if (ok && tab) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                return ok;
            },
            /** 見学の場所に合う断面図。無ければ null */
            forStop: function (line, index) { return Z.SECTION_FIGURES.find(function (f) { return f.stops.some(function (q) { return q[0] === line && q[1] === index; }); }) || null; },
            getPage: function () { return page; }
        };
    }

    global.ZRM.createFigures = createFigures;
})(window);
