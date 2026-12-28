/**
 * 運転モニタ（右パネル）。項目はラインごとの設定（uiProfileData.js）から組み立てる
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    /** 内容が変わった時だけ書き換える（毎秒10回呼ばれるため） */
    function setText(el, text) { if (el && el.textContent !== text) el.textContent = text; }

    function make(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }

    /**
     * @param {Function} onPick 稼働中機器のボタンが押された時に機器IDを渡す
     */
    function createMonitorPanel(onPick) {
        const grid = document.getElementById('monitor-grid');
        const headline = document.getElementById('mon-dir');
        const stage = document.getElementById('mon-stage');
        const shapeWrap = document.getElementById('mon-shape-section');
        const flatness = document.getElementById('mon-flatness');
        const coilGrid = document.getElementById('mon-coils');
        const activeList = document.getElementById('mon-active-equipment');
        const canvas = document.getElementById('shape-profile-canvas');
        const ctx = canvas ? canvas.getContext('2d') : null;

        let profile = null;
        let items = [];
        let coils = [];
        let lastShape = '';
        let colors = null;

        function readColors() {
            const css = global.getComputedStyle(document.documentElement);
            const v = function (name) { return css.getPropertyValue(name).trim(); };
            colors = { bg: v('--bg-inset'), line: v('--accent'), grid: v('--border-strong'), text: v('--text-muted') };
            lastShape = '';
        }

        function setProfile(p) {
            profile = p;
            items = [];
            coils = [];
            if (grid) {
                grid.textContent = '';
                p.monitor.forEach(function (m) {
                    const card = make('div', 'metric-card' + (m.wide ? ' metric-wide' : ''));
                    card.appendChild(make('span', 'metric-label', m.label));
                    const value = make('strong', 'metric-value' + (m.accent ? ' accent-' + m.accent : ''), '-');
                    card.appendChild(value);
                    let bar = null;
                    if (m.bar) {
                        const track = make('div', 'metric-bar');
                        bar = make('i');
                        track.appendChild(bar);
                        card.appendChild(track);
                    }
                    grid.appendChild(card);
                    items.push({ def: m, value: value, bar: bar });
                });
            }
            if (coilGrid) {
                coilGrid.textContent = '';
                const wrap = coilGrid.closest('[data-coil-section]') || coilGrid;
                wrap.hidden = p.coils.length === 0;
                p.coils.forEach(function (c) {
                    const box = make('div', 'coil-box');
                    box.appendChild(make('span', '', c[0]));
                    const value = make('strong', '', '空');
                    box.appendChild(value);
                    coilGrid.appendChild(box);
                    coils.push({ key: c[1], value: value });
                });
            }
            if (shapeWrap) shapeWrap.hidden = !p.shape;
            lastShape = '';
        }

        function drawShape(data) {
            if (!ctx || !Array.isArray(data) || data.length < 2) return;
            const key = data.join(',');
            if (key === lastShape) return;
            if (!colors) readColors();
            lastShape = key;
            const w = canvas.width;
            const h = canvas.height;
            const midY = h * 0.5;
            ctx.fillStyle = colors.bg;
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = colors.grid;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(0, midY);
            ctx.lineTo(w, midY);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = colors.line;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            data.forEach(function (v, i) {
                const x = (i / (data.length - 1)) * (w - 16) + 8;
                const y = midY - Math.max(-18, Math.min(18, v)) * ((h * 0.42) / 18);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();
            ctx.fillStyle = colors.text;
            ctx.font = '11px sans-serif';
            ctx.fillText('操作側', 6, 13);
            ctx.fillText('駆動側', w - 40, 13);
        }

        /** title: 工程の短い名前 */
        function update(state, title) {
            if (!profile) return;
            const tel = state.telemetry;
            setText(headline, tel.headline || title || '待機中');
            setText(stage, tel.directionText || '-');
            items.forEach(function (it) {
                setText(it.value, String(it.def.text(tel, state)));
                if (it.bar) {
                    const pct = Number(it.def.bar(tel));
                    it.bar.style.width = (isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0) + '%';
                }
            });
            coils.forEach(function (c) { setText(c.value, tel[c.key] > 0 ? 'φ' + tel[c.key].toLocaleString('ja-JP') + ' mm' : '空'); });
            if (profile.shape) {
                setText(flatness, tel.flatnessLabel || '-');
                drawShape(tel.shapeProfile);
            }
        }

        function setActiveEquipment(ids, equipmentMap) {
            if (!activeList) return;
            activeList.textContent = '';
            ids.forEach(function (id) {
                const eq = equipmentMap[id];
                if (!eq) return;
                const chip = make('button', 'active-chip', global.ZRM.nameLang.shortOf(eq));
                chip.type = 'button';
                chip.addEventListener('click', function () { onPick(id); });
                activeList.appendChild(chip);
            });
        }

        return { setProfile: setProfile, update: update, setActiveEquipment: setActiveEquipment, refreshColors: readColors };
    }

    global.ZRM.uiKit = Object.freeze({ setText: setText, make: make });
    global.ZRM.createMonitorPanel = createMonitorPanel;
})(window);
