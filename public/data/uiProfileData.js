/**
 * 画面（UI）のライン別設定。
 * ・工程ボタンの短い名前と、その工程を見るのに適した視点
 * ・運転モニタに並べる項目
 * ここにはデータだけを置き、描画は uiMonitor.js / uiController.js が行う
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const n = function (v, digits) {
        return typeof v === 'number' && isFinite(v) ? v.toLocaleString('ja-JP', { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 }) : '-';
    };
    const thickness = function (t) { return n(t.hInMm, 2) + ' → ' + n(t.hOutMm, 2) + ' mm'; };
    const tension = function (t) { return '入 ' + n(t.tensionInKn) + ' / 出 ' + n(t.tensionOutKn) + ' kN'; };
    const looper = function (label, get) {
        return { label: label, text: function (t) { return n(get(t)) + ' %'; }, bar: get };
    };

    /**
     * task     : 工程種別 → { name: 工程ボタンの名前, view: 視点キー }
     * monitor  : { label, text(telemetry, state), bar?(0〜100), wide?, accent? }
     * coils    : [見出し, telemetryのキー]
     * shape    : 板形状グラフを出すか
     */
    const UI_PROFILES = {
        zrm: {
            shortName: 'ZRM',
            task: {
                loading: { name: 'コイル搬入', view: 'entry' },
                threading: { name: '口出し・通板', view: 'entry' },
                rolling: { name: null, view: 'front' },
                tail_transfer: { name: '左リール巻付', view: 'left_reel' },
                dividing: { name: '分割', view: 'both_reels' },
                unload_small: { name: '小コイル', view: 'left_exit' },
                rewind: { name: 'リワインド', view: 'both_reels' },
                unload_left: { name: '左右払出し', view: 'both_exits' },
                unloading: { name: '製品払出し', view: 'exit' }
            },
            monitor: [
                { label: 'パス数', text: function (t) { return t.currentPass > 0 ? t.currentPass + ' / ' + t.totalPasses + ' パス' : '搬送中'; } },
                { label: '圧延速度', accent: 'amber', text: function (t) { return n(t.lineSpeedMpm) + ' m/min'; } },
                { label: '板厚（入側 → 出側）', text: thickness },
                { label: '圧下率', text: function (t) { return n(t.reductionPct, 1) + ' %'; } },
                { label: '帯鋼張力', text: tension, wide: true },
                { label: '圧延荷重', text: function (t) { return n(t.rollingForceKn) + ' kN'; } },
                { label: '油圧', text: function (t) { return n(t.hydraulicMpa, 1) + ' MPa'; } },
                { label: 'クーラント流量', accent: 'teal', text: function (t) { return n(t.coolantLpm) + ' L/min'; }, wide: true }
            ],
            shape: true,
            coils: [['ペイオフリール', 'porRadiusMm'], ['左リール', 'ltrRadiusMm'], ['右リール', 'rtrRadiusMm']]
        },
        pltcm: {
            shortName: 'PLTCM',
            task: {
                entry_wb_transfer_load1: { name: 'コイル搬入', view: 'entry' },
                por_peeler_thread: { name: '口出し・溶接', view: 'entry' },
                steady_and_prep2: { name: '連続圧延', view: 'tcm_6hi' },
                weld_with_looper: { name: '尾端切断・溶接', view: 'weld_looper' },
                looper_refill: { name: 'ルーパー追込み', view: 'entry_looper' },
                leveler_change: { name: 'レベラー変更', view: 'leveler' },
                trimmer_width: { name: 'トリマー幅替え', view: 'trimmer' },
                tcm_decel: { name: 'TCM自動減速', view: 'tcm_entry' },
                rotary_shear_carousel: { name: '切断・払出し', view: 'delivery_car' },
                inspect_wb_exit_crane: { name: 'カローゼル切替', view: 'delivery_car' },
                rc_shutter_open: { name: 'シャッター開', view: 'roll_change' },
                rc_extract: { name: '旧ロール引抜き', view: 'roll_change' },
                rc_insert: { name: '新ロール挿入', view: 'roll_change' }
            },
            monitor: [
                { label: '溶接点の位置', accent: 'cyan', wide: true, text: function (t) { return t.weldPlace || '-'; } },
                { label: '圧延機の出側速度', accent: 'amber', text: function (t) { return n(t.lineSpeedMpm) + ' m/min'; } },
                { label: '圧延荷重', text: function (t) { return n(t.rollingForceKn) + ' kN'; } },
                { label: 'PORの張力', text: function (t) { return t.entryTensionKn > 0 ? n(t.entryTensionKn) + ' kN' : '張力なし'; } },
                { label: '入側 / 酸洗 / トリマー速度', wide: true, text: function (t) { return t.sectionMpm ? t.sectionMpm.slice(0, 3).map(function (v) { return v > 0 ? n(v) : '停止'; }).join(' / ') + (t.sectionMpm[0] + t.sectionMpm[1] + t.sectionMpm[2] > 0 ? ' m/min' : '') : '-'; } },
                { label: 'インターメッシュ', text: function (t) { return t.levelerMeshMm < 0 ? '開放中' : n(t.levelerMeshMm, 1) + ' mm'; } },
                { label: 'トリマー幅', text: function (t) { return n(t.trimWidthMm) + ' mm'; } },
                { label: '板厚（入側 → 出側）', text: thickness },
                { label: '合計圧下率', text: function (t) { return n(t.reductionPct, 1) + ' %'; } },
                looper('入側ルーパー貯蔵量', function (t) { return t.looperPct ? t.looperPct[0] : 0; }),
                looper('中間ルーパー貯蔵量', function (t) { return t.looperPct ? t.looperPct[1] : 0; }),
                looper('圧延前ルーパー貯蔵量', function (t) { return t.looperPct ? t.looperPct[2] : 0; }),
                { label: 'クーラント流量', accent: 'teal', text: function (t) { return n(t.coolantLpm) + ' L/min'; } }
            ],
            shape: true,
            coils: [['ペイオフリール', 'porRadiusMm'], ['巻取リールA', 'ltrRadiusMm'], ['巻取リールB', 'rtrRadiusMm']]
        },
        cgl: {
            shortName: 'CGL',
            task: {
                load_first: { name: 'コイル搬入', view: 'entry' },
                thread_first: { name: '口出し・溶接', view: 'entry' },
                steady: { name: '連続めっき', view: 'pot' },
                weld: { name: '尾端切断・溶接', view: 'welder' },
                refill: { name: 'ルーパー充填', view: 'entry_looper' },
                traverse: { name: '溶接点の通過', view: 'furnace' },
                exit_change: { name: '切断・リール切替', view: 'reels' },
                deliver: { name: '製品搬出', view: 'reels' },
                rc_open: { name: '圧下開放', view: 'finishing' },
                rc_extract: { name: '旧ロール引抜き', view: 'finishing' },
                rc_insert: { name: '新ロール挿入', view: 'finishing' }
            },
            monitor: [
                { label: '製品', accent: 'cyan', wide: true, text: function (t, st) { return st.productMode === 'GA' ? 'GA（合金化溶融亜鉛めっき）' : 'GI（溶融亜鉛めっき）'; } },
                { label: '溶接点の位置', accent: 'cyan', wide: true, text: function (t) { return t.weldPlace || '-'; } },
                { label: 'めっき速度', accent: 'amber', text: function (t) { return n(t.lineSpeedMpm) + ' m/min'; } },
                { label: 'ペイオフリールの張力', text: function (t) { return t.entryTensionKn > 0 ? n(t.entryTensionKn) + ' kN' : '張力なし'; } },
                { label: '入側 / 出側速度', text: function (t) { return n(t.entrySpeedMpm) + ' / ' + n(t.exitSpeedMpm) + ' m/min'; } },
                { label: 'SPM部の速度', accent: 'amber', text: function (t) { return n(t.midSpeedMpm) + ' m/min' + (t.spmSlowing ? '（溶接点のため減速中）' : ''); } },
                { label: 'SPM / TLV', text: function (t) { return (t.spmUse === false ? '使わない' : '使う') + ' / ' + (t.tlUse === false ? '使わない' : '使う'); } },
                looper('入側ルーパー貯蔵量', function (t) { return t.entryLooperPct; }),
                looper('中間ルーパー貯蔵量', function (t) { return t.midLooperPct; }),
                looper('出側ルーパー貯蔵量', function (t) { return t.exitLooperPct; }),
                { label: '板厚 × 板幅', text: function (t) { return n(t.hInMm, 2) + ' × ' + n(t.widthMm) + ' mm'; } },
                { label: '付着量（片面）', text: function (t) { return n(t.coatingGsm) + ' g/m²'; } },
                { label: '均熱温度', text: function (t) { return n(t.soakTempC) + ' ℃'; } },
                { label: '亜鉛ポット温度', text: function (t) { return n(t.potTempC) + ' ℃'; } },
                { label: '合金化炉', text: function (t) { return t.gaTempC ? n(t.gaTempC) + ' ℃' : '退避中（不使用）'; } },
                { label: '調質圧延荷重', text: function (t) { return n(t.rollingForceKn) + ' kN'; } }
            ],
            shape: false,
            coils: [['ペイオフリール', 'porRadiusMm'], ['巻取リール1', 'ltrRadiusMm'], ['巻取リール2', 'rtrRadiusMm']]
        },
        steel: {
            shortName: '製銑・製鋼',
            task: {
                coking: { name: '石炭装入', view: 'coke' },
                push: { name: 'コークス押出し', view: 'coke_push' },
                bf_charge: { name: '原料装入・送風', view: 'bf' },
                tap: { name: '出銑', view: 'casthouse' },
                hotmetal: { name: '溶銑輸送・脱硫', view: 'hotmetal' },
                bof_charge: { name: '転炉へ装入', view: 'bof' },
                blow: { name: '吹錬', view: 'bof' },
                bof_tap: { name: '出鋼・二次精錬', view: 'secondary' },
                cast: { name: '連続鋳造', view: 'caster' },
                slab: { name: 'スラブ切断・搬出', view: 'cutting' }
            },
            monitor: [
                { label: '高炉 送風温度', accent: 'amber', text: function (t) { return n(t.blastTempC) + ' ℃'; } },
                { label: '高炉 炉内の溶銑', text: function (t) { return n(t.hearthPct) + ' %'; }, bar: function (t) { return t.hearthPct; } },
                { label: '溶銑温度', text: function (t) { return t.hotMetalTempC ? n(t.hotMetalTempC) + ' ℃' : '-'; } },
                { label: '転炉の状態', text: function (t) { return t.bofText || '-'; } },
                { label: '鋼の炭素', accent: 'cyan', text: function (t) { return n(t.carbonPct, 2) + ' %'; } },
                { label: '溶鋼温度', text: function (t) { return t.steelTempC ? n(t.steelTempC) + ' ℃' : '-'; } },
                { label: '酸素流量', accent: 'teal', text: function (t) { return n(t.oxygenNm3) + ' Nm³/min'; } },
                { label: '鋳造速度', accent: 'amber', text: function (t) { return n(t.castSpeedMpm, 2) + ' m/min'; } },
                { label: '取鍋の残り', text: function (t) { return n(t.ladlePct) + ' %'; }, bar: function (t) { return t.ladlePct; } },
                { label: 'スラブ寸法', text: function () { return '250 × 1,240 × 4,600 mm'; } }
            ],
            shape: false,
            coils: []
        },
        hsm: {
            shortName: '熱延',
            task: {
                charge: { name: 'スラブ装入', view: 'entry' },
                extract: { name: '抽出・脱スケール', view: 'furnace' },
                rough1: { name: '粗圧延 R1', view: 'r1' },
                rough2: { name: '粗圧延 R2', view: 'r2' },
                thread: { name: '先端切断・通板', view: 'finishing' },
                coil: { name: '仕上圧延・巻取り', view: 'finishing' },
                deliver: { name: 'コイル搬出', view: 'exit' },
                rc_open: { name: '圧下開放', view: 'roll_change' },
                rc_extract: { name: '旧ロール引抜き', view: 'roll_change' },
                rc_insert: { name: '新ロール挿入', view: 'roll_change' }
            },
            monitor: [
                { label: '圧延速度', accent: 'amber', text: function (t) { return n(t.lineSpeedMpm) + ' m/min'; } },
                { label: '圧延荷重（最大のスタンド）', text: function (t) { return n(t.rollingForceKn) + ' kN'; } },
                { label: '板厚（入側 → 出側）', text: thickness },
                { label: '圧下率', text: function (t) { return n(t.reductionPct, 1) + ' %'; } },
                { label: '加熱炉温度', text: function (t) { return n(t.furnaceTempC) + ' ℃'; } },
                { label: '圧延材の温度', text: function (t) { return t.barTempC ? n(t.barTempC) + ' ℃' : '-'; } },
                { label: '仕上出側温度', text: function (t) { return t.finishTempC ? n(t.finishTempC) + ' ℃' : '-'; } },
                { label: '巻取温度', text: function (t) { return t.coilTempC ? n(t.coilTempC) + ' ℃' : '-'; } },
                { label: '冷却水', accent: 'teal', wide: true, text: function (t) { return n(t.coolantLpm) + ' L/min'; } }
            ],
            shape: false,
            coils: [['巻取機1', 'dc1DiaMm'], ['巻取機2', 'dc2DiaMm']]
        }
    };

    global.ZRM.UI_PROFILES = Object.freeze(UI_PROFILES);
})(window);
