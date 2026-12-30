/**
 * V30 システム構成図の画面。LEVEL 3〜0 を上から下へ並べ、装置を押すと、その機器の場所へ移る
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /**
     * @param {HTMLDialogElement} dialog
     * @param {Object} opt { getLine()（今のラインのID）, lists（ラインID→機器の一覧）, onPick(line, id) }
     */
    function createSystemMap(dialog, opt) {
        const Z = global.ZRM;
        const make = Z.uiKit.make;
        const body = dialog ? dialog.querySelector('.learn-body') : null;
        const tabs = dialog ? dialog.querySelector('.theory-tabs') : null;
        const LINES = Object.keys(opt.lists);
        let line = LINES[0];

        function find(id) { return opt.lists[line].find(function (e) { return e.id === id; }) || null; }
        /** 電気室が2棟あるラインでは、どちらの棟かを名前に付ける */
        function labelOf(eq) {
            const L = Z[line.toUpperCase() + '_LAYOUT'].ELEC_BUILDINGS;
            const b = eq.elec && L.length > 1 ? L.find(function (q) { return q.id === eq.elec; }) : null;
            return Z.nameLang.shortOf(eq) + (b ? '（' + b.name + '）' : '');
        }
        function card(it) {
            const box = make('article', 'sys-item');
            box.dataset.item = it.key;
            box.appendChild(make('h4', '', it.name));
            box.appendChild(make('p', '', it.text));
            const w = make('div', 'tour-chips');
            const list = Z.SYSTEM_MAP.idsOf(it, line).map(find).filter(Boolean);
            const names = list.map(labelOf);
            list.forEach(function (eq, i) {
                // 同じ名前の盤が並ぶ時は、番号で見分ける
                const no = names.filter(function (n) { return n === names[i]; }).length > 1 ? ' ' + names.slice(0, i + 1).filter(function (n) { return n === names[i]; }).length : '';
                const b = make('button', 'chip', names[i] + no);
                b.type = 'button';
                b.title = Z.nameLang.nameOf(eq);
                b.dataset.eq = eq.id;
                b.addEventListener('click', function () { dialog.close(); opt.onPick(line, eq.id); });
                w.appendChild(b);
            });
            box.appendChild(w);
            return box;
        }
        function build() {
            if (!body) return;
            body.textContent = '';
            Array.from(tabs.children).forEach(function (b) { const on = b.dataset.line === line; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
            body.appendChild(make('p', 'learn-lead', Z.SYSTEM_MAP.lead));
            const flow = make('ol', 'sys-map');
            Z.SYSTEM_MAP.LEVELS.forEach(function (l) {
                const li = make('li', 'sys-level');
                li.dataset.level = String(l.no);
                const head = make('div', 'sys-head');
                head.appendChild(make('span', 'sys-no', 'LEVEL ' + l.no));
                head.appendChild(make('h3', '', l.name));
                head.appendChild(make('p', '', l.role));
                head.appendChild(make('p', 'sys-cycle', '動く間隔：' + l.cycle));
                li.appendChild(head);
                const grid = make('div', 'sys-items');
                // このラインに当てはまる機器が無い装置は出さない（製鋼の油圧圧下など）
                l.items.filter(function (it) { return Z.SYSTEM_MAP.idsOf(it, line).length; }).forEach(function (it) { grid.appendChild(card(it)); });
                li.appendChild(grid);
                flow.appendChild(li);
                if (l.down) {
                    const link = make('li', 'sys-link');
                    link.appendChild(make('span', '', '↓ ' + l.down));
                    link.appendChild(make('span', '', '↑ ' + l.up));
                    flow.appendChild(link);
                }
            });
            body.appendChild(flow);
            body.appendChild(make('p', 'learn-note', Z.SYSTEM_MAP.note));
        }
        function setLine(id) {
            if (LINES.indexOf(id) === -1) return false;
            line = id;
            build();
            if (body) body.scrollTop = 0;
            return true;
        }
        function open() {
            if (!dialog || typeof dialog.showModal !== 'function') return false;
            if (!dialog.open) dialog.showModal();
            return setLine(opt.getLine());
        }
        if (tabs) LINES.forEach(function (id) {
            const b = make('button', 'tab-btn', Z.UI_PROFILES[id].shortName);
            b.type = 'button';
            b.dataset.line = id;
            b.setAttribute('role', 'tab');
            b.addEventListener('click', function () { setLine(id); });
            tabs.appendChild(b);
        });
        if (dialog) dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
        Z.nameLang.onChange(function () { if (dialog && dialog.open) build(); });
        return { open: open, setLine: setLine, getLine: function () { return line; }, isOpen: function () { return Boolean(dialog && dialog.open); } };
    }

    global.ZRM.createSystemMap = createSystemMap;
})(window);
