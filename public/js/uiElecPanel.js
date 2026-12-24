/**
 * V9 電気室の画面部品
 * ・createElecBar      : 電気室を見ている間だけ出す案内バー（棟の切替・部屋への移動・扉の一括開閉）
 * ・createElecInterior : 機器詳細に出す「盤の中身」（扉の開閉・部品の一覧と役割）
 * 文字はすべて textContent で入れ、HTMLとして解釈させない
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;

    /**
     * @param {HTMLElement} root 案内バーの入れ物
     * @param {Object} opt { getRooms(), onGo(view), doorBox(表示設定のチェックボックス) }
     */
    function createElecBar(root, opt) {
        const make = Z.uiKit.make;
        let rooms = null;
        let buildingId = null;
        let viewKey = null;
        let buildingButtons = {};
        let viewButtons = {};
        let doorButton = null;

        function press(btn, active) {
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        }
        function refresh() {
            Object.keys(buildingButtons).forEach(function (id) { press(buildingButtons[id], id === buildingId); });
            Object.keys(viewButtons).forEach(function (k) { press(viewButtons[k], k === viewKey); });
            const all = Boolean(rooms && rooms.getAllOpen());
            if (doorButton) { press(doorButton, all); Z.uiKit.setText(doorButton, all ? '扉をすべて閉じる' : '扉をすべて開く'); }
            if (opt.doorBox) opt.doorBox.checked = all;
        }
        function dataOf(id) {
            const b = rooms ? rooms.buildings.find(function (q) { return q.id === id; }) : null;
            return b ? b.data : null;
        }
        /** 棟と部屋を指定して視点を移す。無い名前なら何もしない */
        function go(id, key) {
            const d = dataOf(id);
            const v = d ? d.views.find(function (q) { return q.key === key; }) : null;
            if (!v) return false;
            opt.onGo(v);
            buildingId = id;
            viewKey = key;
            refresh();
            return true;
        }
        function setAllOpen(flag) {
            if (rooms) rooms.setAllOpen(Boolean(flag), false);
            refresh();
        }
        function button(text, title, fn) {
            const b = make('button', 'btn-view', text);
            b.type = 'button';
            if (title) b.title = title;
            b.addEventListener('click', fn);
            return b;
        }
        function setRooms(next) {
            rooms = next || null;
            buildingButtons = {};
            viewButtons = {};
            viewKey = null;
            buildingId = rooms && rooms.buildings.length ? rooms.buildings[0].id : null;
            if (!root) return;
            root.textContent = '';
            root.hidden = true;
            if (!buildingId) return;
            if (rooms.buildings.length > 1) {
                rooms.buildings.forEach(function (b) {
                    buildingButtons[b.id] = button(b.data.name, '', function () { go(b.id, viewKey || 'all'); });
                    root.appendChild(buildingButtons[b.id]);
                });
                root.appendChild(make('span', 'elec-bar-gap'));
            }
            rooms.buildings[0].data.views.forEach(function (v) {
                viewButtons[v.key] = button(v.short, '', function () { go(buildingId, v.key); });
                root.appendChild(viewButtons[v.key]);
            });
            root.appendChild(make('span', 'elec-bar-gap'));
            doorButton = button('扉をすべて開く', '', function () { setAllOpen(!rooms.getAllOpen()); });
            root.appendChild(doorButton);
            refresh();
        }
        if (opt.doorBox) opt.doorBox.addEventListener('change', function () { setAllOpen(opt.doorBox.checked); });

        return {
            setRooms: setRooms,
            go: go,
            setAllOpen: setAllOpen,
            /** ほかの場所から移動してきた時に、押された表示を合わせる */
            mark: function (id, key) { if (dataOf(id)) buildingId = id; viewKey = key || null; refresh(); },
            clearMark: function () { if (viewKey !== null) { viewKey = null; refresh(); } },
            /** 電気室が見えている間だけバーを出す */
            update: function () {
                if (!root || !rooms) return;
                const v = rooms.getView();
                if (root.hidden === Boolean(v)) root.hidden = !v;
                if (v && viewKey === null && v.building !== buildingId) { buildingId = v.building; refresh(); }
            }
        };
    }

    /**
     * 盤の中身の欄を作る。
     * 戻り値 { element, showPart(部品の番号) }。盤でなければ null
     */
    function createElecInterior(eq, rooms) {
        if (!eq || eq.elecKind !== 'panel' || !rooms || !rooms.hasPanel(eq.id)) return null;
        const make = Z.uiKit.make;
        const box = make('div', 'standalone-box');
        const head = make('div', 'standalone-header');
        head.appendChild(make('span', '', '盤の中身'));
        const door = make('button', 'btn-ghost-sm', '');
        door.type = 'button';
        head.appendChild(door);
        box.appendChild(head);
        box.appendChild(make('p', 'standalone-note', '3D画面の部品か、下の一覧を押すと、その部品を枠で囲んで役割を表示します。'));

        const info = make('div', 'part-info');
        info.setAttribute('aria-live', 'polite');
        const infoName = make('strong', '', '');
        const infoRole = make('p', '', '');
        info.appendChild(infoName);
        info.appendChild(infoRole);
        info.hidden = true;
        box.appendChild(info);

        const parts = rooms.getParts(eq.id);
        const counts = {};
        parts.forEach(function (p) { counts[p.key] = (counts[p.key] || 0) + 1; });
        const known = function (k) { return Object.prototype.hasOwnProperty.call(Z.ELEC_PARTS, k); };
        const list = make('div', 'part-list');
        const buttons = {};

        function refreshDoor() { Z.uiKit.setText(door, rooms.isOpen(eq.id) ? '扉を閉める' : '扉を開ける'); }
        function show(key, index) {
            if (!known(key)) return false;
            if (!rooms.isOpen(eq.id)) { rooms.setDoor(eq.id, true); refreshDoor(); }
            rooms.highlightPart(eq.id, key, index);
            infoName.textContent = Z.ELEC_PARTS[key].name;
            infoRole.textContent = Z.ELEC_PARTS[key].role;
            info.hidden = false;
            Object.keys(buttons).forEach(function (k) {
                buttons[k].classList.toggle('is-active', k === key);
                buttons[k].setAttribute('aria-pressed', String(k === key));
            });
            return true;
        }
        Object.keys(counts).filter(known).forEach(function (key) {
            const b = make('button', 'part-item', '');
            b.type = 'button';
            b.dataset.part = key;
            b.setAttribute('aria-pressed', 'false');
            b.appendChild(make('span', '', Z.ELEC_PARTS[key].name));
            b.appendChild(make('span', 'part-count', String(counts[key])));
            b.addEventListener('click', function () { show(key); });
            buttons[key] = b;
            list.appendChild(b);
        });
        box.appendChild(list);
        door.addEventListener('click', function () {
            const next = !rooms.isOpen(eq.id);
            rooms.setDoor(eq.id, next);
            if (!next) {
                info.hidden = true;
                Object.keys(buttons).forEach(function (k) { buttons[k].classList.remove('is-active'); buttons[k].setAttribute('aria-pressed', 'false'); });
            }
            refreshDoor();
        });
        refreshDoor();
        return { element: box, showPart: function (i) { return Number.isInteger(i) && Boolean(parts[i]) && show(parts[i].key, i); } };
    }

    Z.createElecBar = createElecBar;
    Z.createElecInterior = createElecInterior;
})(window);
