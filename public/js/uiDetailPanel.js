/**
 * 機器詳細（右パネル）：解説・主要諸元・単独動作の操作
 * 文字はすべて textContent で入れ、HTMLとして解釈させない
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /**
     * @param {Object} opt { getEngine, getAreas, getElecRooms, onFocus(eq), onHousingChange(isSplit), renderText(eq) }
     */
    function createDetailPanel(opt) {
        const make = global.ZRM.uiKit.make;
        const root = document.getElementById('detail-content');
        let current = null;
        let statusEl = null;
        let interior = null;        // 電気室の盤を選んだ時の「盤の中身」

        function button(className, text, onClick) {
            const b = make('button', className, text);
            b.type = 'button';
            b.addEventListener('click', onClick);
            return b;
        }

        function renderEmpty() {
            const box = make('div', 'detail-placeholder');
            box.appendChild(make('p', 'placeholder-title', '機器が選ばれていません'));
            box.appendChild(make('p', '', '3D画面の機器をクリックするか、「機器一覧」から選ぶと、解説と主要諸元をここに表示します。'));
            box.appendChild(make('p', 'placeholder-hint', '「動作」の印がある機器は、開閉・進退などを1台だけ手で動かして確かめられます。'));
            root.appendChild(box);
        }

        function buildActionRow(eq, act) {
            const engine = opt.getEngine();
            const digits = act.step >= 1 ? 0 : 2;
            const saved = act.key === 'housingType' ? engine.state.housingType : engine.state.manualOverrides[act.key];
            const start = typeof saved === 'number' ? saved : 0;

            const row = make('div', 'standalone-control-row');
            const line = make('div', 'standalone-label-line');
            const value = make('strong', '', Number(start).toFixed(digits));
            line.appendChild(make('span', '', act.label));
            line.appendChild(value);
            row.appendChild(line);

            const slider = make('input', 'standalone-slider');
            slider.type = 'range';
            slider.min = String(act.min);
            slider.max = String(act.max);
            slider.step = String(act.step);
            slider.value = String(start);
            slider.setAttribute('aria-label', eq.name + '：' + act.label);
            const send = function (v) {
                value.textContent = Number(v).toFixed(digits);
                opt.getEngine().setManualOverride(act.key, v);
                if (act.key === 'housingType') opt.onHousingChange(v >= 0.5);
            };
            slider.addEventListener('input', function () { send(Number(slider.value)); });
            row.appendChild(slider);

            if (Array.isArray(act.presets) && act.presets.length) {
                const wrap = make('div', 'standalone-presets');
                act.presets.forEach(function (p) {
                    wrap.appendChild(button('btn-mini-preset', p.name, function () { slider.value = String(p.value); send(p.value); }));
                });
                row.appendChild(wrap);
            }
            return row;
        }

        function render(eq) {
            if (!root) return;
            current = eq || null;
            statusEl = null;
            interior = null;
            root.textContent = '';
            if (!eq) { renderEmpty(); return; }

            const area = opt.getAreas().find(function (a) { return a.id === eq.areaId; });
            const head = make('div', 'detail-header');
            const badge = make('div', 'detail-area-badge', area ? global.ZRM.nameLang.areaOf(area) : eq.areaId);
            if (area) badge.style.borderColor = area.color;
            statusEl = make('span', 'status-pill');
            head.appendChild(badge);
            head.appendChild(statusEl);
            root.appendChild(head);
            root.appendChild(make('h2', 'detail-name', global.ZRM.nameLang.nameOf(eq)));
            root.appendChild(make('div', 'detail-en', global.ZRM.nameLang.otherOf(eq)));
            root.appendChild(opt.renderText ? opt.renderText(eq) : make('p', 'detail-desc', eq.description));     // 渡されない時は、専門の説明だけを出す

            interior = opt.getElecRooms ? global.ZRM.createElecInterior(eq, opt.getElecRooms()) : null;
            if (interior) root.appendChild(interior.element);

            if (Array.isArray(eq.actions) && eq.actions.length) {
                const box = make('div', 'standalone-box');
                const title = make('div', 'standalone-header');
                title.appendChild(make('span', '', '単独で動かす'));
                title.appendChild(button('btn-ghost-sm', '元に戻す', function () {
                    opt.getEngine().clearManualOverrides();
                    render(eq);
                }));
                box.appendChild(title);
                box.appendChild(make('p', 'standalone-note', '操作中は自動運転が止まります。再生を押すと自動運転に戻ります。'));
                eq.actions.forEach(function (act) { box.appendChild(buildActionRow(eq, act)); });
                root.appendChild(box);
            }

            root.appendChild(make('div', 'detail-section-title', '主要諸元'));
            const table = make('table', 'spec-table');
            const body = make('tbody');
            (eq.specs || []).forEach(function (sp) {
                const tr = make('tr');
                tr.appendChild(make('th', '', sp.label));
                tr.appendChild(make('td', '', sp.value));
                body.appendChild(tr);
            });
            table.appendChild(body);
            root.appendChild(table);
            root.appendChild(button('btn-secondary', 'この機器を見る', function () { opt.onFocus(eq); }));
            updateStatus();
        }

        function updateStatus() {
            if (!current || !statusEl) return;
            // 電気室の盤は、ラインの工程にかかわらず電気が入っている
            const powered = current.alwaysOn === true;
            const on = powered || (opt.getEngine().state.telemetry.activeEquipment || []).indexOf(current.id) !== -1;
            statusEl.className = 'status-pill ' + (on ? 'is-running' : 'is-standby');
            statusEl.textContent = powered ? '通電中' : on ? '稼働中' : '待機中';
        }

        return { render: render, updateStatus: updateStatus, getCurrent: function () { return current; }, showPart: function (i) { return Boolean(interior) && interior.showPart(i); } };
    }

    global.ZRM.createDetailPanel = createDetailPanel;
})(window);
