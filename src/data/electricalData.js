/**
 * 電気室棟のデータ
 * ・棟ごとの盤の並び（部屋・列・種類・用途）から、盤の位置と機器データを作り、各ラインの機器一覧へ加える
 * ・座標の元は js/lineLayout.js の ELEC_LAYOUT と ELEC_BUILDINGS だけ
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};
    const Z = global.ZRM;
    const E = Z.ELEC_LAYOUT;
    const TYPES = Z.ELEC_PANEL_TYPES;

    // ------------------------------------------------------------
    // 盤の並び。1面 = [種類, 用途, 中身の型(省略時0)]。左（X の小さい側）から順に並べる
    // ------------------------------------------------------------
    /** 部屋ごとの標準構成。引数で用途名と面数を変える */
    const HV_ROW1 = [['hhv_in', '受電'], ['hhv_vt', '母線'], ['hhv_fd', '主変圧器'], ['prot', '22 kV系統']];
    const TR = { row1: [['tr', '主変圧器 22 kV／3.3 kV']], row2: [['tr', '低圧用 3.3 kV／440 V']] };
    const LV = function (a, b) {
        return {
            row1: [['lv_in', '440 V主幹'], ['mcc', a[0], 0], ['mcc', a[1], 1], ['mcc', a[2], 2], ['dist', '動力 440 V']],
            row2: [['mcc', b[0], 3], ['mcc', b[1], 4], ['dist', '動力 220 V'], ['dist100', '制御電源 100 V']]
        };
    };
    const PCS = function (a, b) { return { row1: [['srv', a, 0], ['srv', b, 1], ['sto', '操業実績・品質データ'], ['rnet', '計算機ネットワーク']] }; };
    const UPS = { row1: [['ups', '計算機・PLC用'], ['batt', 'UPS用'], ['dcps', '制御盤 DC 24 V']] };

    const SPECS = {
        zrm_er: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '補機変圧器・照明変圧器'], ['hv_st', 'クーラントポンプ'], ['hv_st', '排気ファン'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '圧延主機・リール'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', '圧延主機', 1], ['drv_inv', '左テンションリール'], ['drv_inv', '右テンションリール']],
                row2: [['vvvf', 'ペイオフリール補機', 0], ['vvvf', 'ベンディングロール・シャー', 1], ['vvvf', 'クーラント送り・ミスト排気', 2], ['vvvf', 'コイルカー・スリーブ', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['油圧ユニット', '圧延油循環', '潤滑油'], ['入側・出側補機', '換気・照明']),
            plc: {
                row1: [['plc_cpu', 'ライン主幹・自動運転'], ['plc_cpu', 'トラッキング・リール制御', 1], ['plc_hs', '自動板厚制御（AGC）・形状制御'], ['plc_io', '入側・左リール', 0], ['plc_io', 'ミル本体', 1], ['plc_io', '出側・右リール', 2]],
                row2: [['plc_io', '油圧・圧延油', 0], ['ry', '機器間の連動'], ['safety', '非常停止・扉・光線式センサー'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('パススケジュール計算（1系）', 'パススケジュール計算（2系）'),
            inst: { row1: [['inst', 'X線板厚計（入側・出側）', 0], ['inst', '形状計・スプレー制御', 1], ['inst', 'ロードセル・位置検出', 3], ['inst', '圧延油温度・ミスト濃度', 2]] },
            ups: UPS
        },
        pltcm_er1: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', '酸循環ポンプ・排気ファン'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '入側・酸洗ドライブ'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', 'ペイオフリール1・2'], ['drv_inv', '#1・#2ブライドル', 1], ['drv_inv', '入側ルーパー']],
                row2: [['vvvf', 'ペイオフリール補機', 0], ['vvvf', '溶接機・ノッチャー', 1], ['vvvf', '酸洗タンク・リンガーロール', 2], ['vvvf', 'トリマー・屑処理', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['入側コイル搬送', '酸循環・加熱', '洗浄・乾燥'], ['油圧・潤滑', '換気・照明']),
            plc: {
                row1: [['plc_cpu', '入側・酸洗の自動運転'], ['plc_cpu', 'ルーパー・張力制御', 1], ['plc_hs', '溶接機・板位置の同期'], ['plc_io', '入側搬送・ペイオフリール', 0], ['plc_io', '酸濃度・温度・液位', 1], ['plc_io', 'ルーパー・ブライドル', 2]],
                row2: [['plc_io', 'トリマー・ノッチャー', 0], ['ry', '機器間の連動'], ['safety', '非常停止・安全柵'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('コイルトラッキング（1系）', 'コイルトラッキング（2系）'),
            inst: { row1: [['inst', '溶接部検出・溶接品質', 3], ['inst', '酸濃度・液温計測', 2], ['inst', '蛇行検出・板幅計', 4], ['inst', '張力計', 1]] },
            ups: UPS
        },
        pltcm_er2: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', '圧延油ポンプ'], ['hv_st', 'ヒューム排気ファン'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '5スタンド主機'], ['drv_conv', '1STD〜5STD共通'], ['drv_cap', '共通直流母線'], ['drv_inv', '1STD・2STD'], ['drv_inv', '3STD・4STD', 1], ['drv_inv', '5STD'], ['drv_inv', 'カローゼルリール', 1]],
                row2: [['vvvf', 'ロールシフト・組替台車', 0], ['vvvf', 'ロータリーシャー', 1], ['vvvf', 'ベルトラッパー・コイルカー', 2], ['vvvf', '出側コイル搬送', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['圧延油循環', '油圧・潤滑', '出側コイル搬送'], ['ロール組替', '換気・照明']),
            plc: {
                row1: [['plc_cpu', '圧延機の自動運転'], ['plc_cpu', '出側・切断・巻取', 1], ['plc_hs', '自動板厚制御（AGC）'], ['plc_hs', 'スタンド間張力・形状制御'], ['plc_io', '1STD〜3STD', 0], ['plc_io', '4STD・5STD', 1]],
                row2: [['plc_io', 'シャー・カローゼル', 2], ['plc_io', '圧延油・油圧', 0], ['ry', '機器間の連動'], ['safety', '非常停止・シャッター'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('圧延設定計算（1系）', '圧延設定計算（2系）'),
            inst: { row1: [['inst', 'X線板厚計（1STD・5STD）', 0], ['inst', '形状計・ロール冷却', 1], ['inst', 'レーザー板速計', 3], ['inst', '圧延荷重・張力計', 4]] },
            ups: UPS
        },
        cgl_er1: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', '炉の循環ファン'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '入側・炉内ドライブ'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', 'ペイオフリール1・2'], ['drv_inv', '#1〜#3ブライドル', 1], ['drv_inv', '入側ルーパー']],
                row2: [['vvvf', '炉内ハースロール（加熱）', 0], ['vvvf', '炉内ハースロール（均熱・冷却）', 1], ['vvvf', '洗浄ブラシ・リンガー', 2], ['vvvf', '入側搬送', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['アルカリ循環・電解', '燃焼・排気ファン', '入側搬送'], ['油圧・潤滑', '換気・照明']),
            plc: {
                row1: [['plc_cpu', '入側・洗浄の自動運転'], ['plc_cpu', '炉温・燃焼制御', 1], ['plc_hs', '張力・ルーパー制御'], ['plc_io', '入側・溶接機', 0], ['plc_io', '炉温・ガス流量・炉圧', 1], ['plc_io', 'ハースロール・ルーパー', 2]],
                row2: [['plc_io', '洗浄・電解', 0], ['ry', '機器間の連動'], ['safety', '燃焼安全・ガス遮断'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('炉温モデル計算（1系）', '炉温モデル計算（2系）'),
            inst: { row1: [['inst', '放射温度計（加熱・均熱）', 2], ['inst', '水素濃度・露点計', 4], ['inst', '溶接部検出・板幅計', 3], ['inst', '張力計・蛇行検出', 1]] },
            ups: UPS
        },
        cgl_er2: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', 'エアナイフ送風機'], ['hv_st', '冷却塔ファン'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '調質圧延・出側ドライブ'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', '調質圧延機'], ['drv_inv', '#4〜#8ブライドル', 1], ['drv_inv', 'テンションリール1・2']],
                row2: [['vvvf', 'ロールコーター', 0], ['vvvf', 'トリマー・屑コンベヤ', 1], ['vvvf', '出側ルーパー', 2], ['vvvf', '検査台・オイラー・搬送', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['冷却塔・乾燥', '調質圧延・レベラー', '出側搬送'], ['油圧・潤滑', '換気・照明']),
            plc: {
                row1: [['plc_cpu', 'めっき・合金化の自動運転'], ['plc_cpu', '出側・切断・巻取', 1], ['plc_hs', '付着量・調質圧延制御'], ['plc_io', 'ポット・エアナイフ', 1], ['plc_io', '調質圧延・レベラー', 0], ['plc_io', 'トリマー・検査・シャー', 2]],
                row2: [['plc_io', 'リール・オイラー', 0], ['ry', '機器間の連動'], ['safety', '非常停止・安全柵'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('付着量モデル計算（1系）', '付着量モデル計算（2系）'),
            inst: { row1: [['inst', '付着量計（蛍光X線）', 0], ['inst', 'ポット温度・合金化温度', 2], ['inst', '伸び率計・張力計', 1], ['inst', '表面検査・塗油量計', 4]] },
            ups: UPS
        },
        hsm_er1: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', 'デスケーリングポンプ'], ['hv_st', '加熱炉送風機'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '粗圧延R1・R2主機'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', 'R1 上下主電動機'], ['drv_inv', 'R2 上下主電動機', 1], ['drv_inv', 'エッジャーE1・E2']],
                row2: [['vvvf', '装入・炉前テーブル', 0], ['vvvf', '粗圧延テーブル', 1], ['vvvf', 'ウォーキングビーム油圧', 2], ['vvvf', 'スラブクレーン・抽出機', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['加熱炉の燃焼・送風', 'デスケーリング', 'スラブ搬送'], ['油圧・潤滑', '換気・照明']),
            plc: {
                row1: [['plc_cpu', '加熱炉の自動燃焼制御'], ['plc_cpu', '粗圧延の自動運転', 1], ['plc_hs', '粗圧下・幅制御'], ['plc_io', '加熱炉の温度・流量', 0], ['plc_io', 'R1・E1', 1], ['plc_io', 'R2・E2', 2]],
                row2: [['plc_io', 'スラブ搬送・抽出機', 0], ['ry', '機器間の連動'], ['safety', '燃焼安全・ガス遮断'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('スラブ加熱モデル（1系）', 'スラブ加熱モデル（2系）'),
            inst: { row1: [['inst', '炉温・排ガス酸素濃度', 2], ['inst', '放射温度計（R1・R2出側）', 0], ['inst', '板幅計・位置検出', 3], ['inst', '圧延荷重計', 1]] },
            ups: UPS
        },
        hsm_er2: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', '冷却水ポンプ'], ['hv_st', '集じんファン'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '仕上F1〜F7主機'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', 'F1〜F3'], ['drv_inv', 'F4・F5', 1], ['drv_inv', 'F6・F7'], ['drv_inv', '巻取機1・2']],
                row2: [['vvvf', 'ランアウトテーブル', 0], ['vvvf', 'クロップシャー', 1], ['vvvf', 'ピンチロール・ラッパーロール', 2], ['vvvf', 'コイル搬送・ロール組替', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['ロール冷却・水処理', '油圧・潤滑', 'コイル搬出'], ['ロール組替', '換気・照明']),
            plc: {
                row1: [['plc_cpu', '仕上圧延の自動運転'], ['plc_cpu', '冷却・巻取り', 1], ['plc_hs', '自動板厚制御（AGC）'], ['plc_hs', 'ルーパー・張力制御'], ['plc_io', 'F1〜F4', 0], ['plc_io', 'F5〜F7', 1]],
                row2: [['plc_io', '水冷ヘッダー・巻取機', 2], ['ry', '機器間の連動'], ['safety', '非常停止・安全柵'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('仕上設定・巻取温度計算（1系）', '仕上設定・巻取温度計算（2系）'),
            inst: { row1: [['inst', 'X線板厚計・板幅計', 0], ['inst', '形状計・平坦度', 1], ['inst', '仕上・巻取温度計', 2], ['inst', '圧延荷重・ルーパー張力', 4]] },
            ups: UPS
        },
        steel_er1: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', '高炉ガス集じん'], ['hv_st', '炉体冷却水ポンプ'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', 'コークス炉・高炉巻上機'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', 'スキップ巻上機'], ['drv_inv', '押出機・ガイド車', 1], ['drv_inv', '消火電車']],
                row2: [['vvvf', '装炭車', 0], ['vvvf', '原料ホッパー・コンベヤ', 1], ['vvvf', '炉頂ベル・旋回', 2], ['vvvf', '出銑機・閉塞機', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['コークス炉の燃焼', '熱風炉の弁', '原料輸送'], ['油圧・潤滑', '換気・照明']),
            plc: {
                row1: [['plc_cpu', 'コークス炉の自動運転'], ['plc_cpu', '高炉の原料装入', 1], ['plc_hs', '熱風炉切替・送風制御'], ['plc_io', '装炭車・押出機', 0], ['plc_io', '炉体温度・圧力', 1], ['plc_io', '熱風炉の弁', 2]],
                row2: [['plc_io', '冷却水・ガス清浄', 0], ['ry', '機器間の連動'], ['safety', 'ガス検知・遮断'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('高炉操業モデル（1系）', '高炉操業モデル（2系）'),
            inst: { row1: [['inst', '炉頂ガス分析計', 2], ['inst', '炉体温度計・圧力計', 4], ['inst', '原料の秤量', 3], ['inst', '溶銑温度計', 0]] },
            ups: UPS
        },
        steel_er2: {
            hv: { row1: HV_ROW1, row2: [['hv_in', '主変圧器二次'], ['hv_fd', '低圧変圧器'], ['hv_st', '転炉ガス回収ファン'], ['hv_st', '冷却水ポンプ'], ['hv_sc', '力率改善']] },
            tr: TR,
            drive: {
                row1: [['drv_ctl', '転炉傾動・鋳造機'], ['drv_conv', '共通コンバータ'], ['drv_cap', '共通直流母線'], ['drv_inv', '転炉傾動装置'], ['drv_inv', '酸素ランス昇降', 1], ['drv_inv', '鋳片引抜きロール']],
                row2: [['vvvf', '取鍋旋回台', 0], ['vvvf', '鋳型振動装置', 1], ['vvvf', '切断・搬出テーブル', 2], ['vvvf', '取鍋クレーン', 0], ['drv_aux', '補機インバータ用'], ['drv_wcu', '主機ドライブ用']]
            },
            lv: LV(['転炉の副原料', '二次精錬の真空', '鋳造の二次冷却'], ['油圧・潤滑', '換気・照明']),
            plc: {
                row1: [['plc_cpu', '転炉の自動吹錬'], ['plc_cpu', '連続鋳造の自動運転', 1], ['plc_hs', '鋳型湯面制御'], ['plc_io', '転炉・ランス', 0], ['plc_io', '二次精錬', 1], ['plc_io', '鋳造機・切断', 2]],
                row2: [['plc_io', '冷却水・ガス回収', 0], ['ry', '機器間の連動'], ['safety', '傾動・酸素の安全連動'], ['net', '制御LAN・光幹線']]
            },
            pcs: PCS('吹錬終点・凝固計算（1系）', '吹錬終点・凝固計算（2系）'),
            inst: { row1: [['inst', '溶鋼温度・炭素の測定', 0], ['inst', '排ガス分析計', 2], ['inst', '鋳型湯面計', 3], ['inst', '取鍋の秤量', 1]] },
            ups: UPS
        }
    };

    const ROOM_FLOOR = { hv: 1, tr: 1, drive: 1, lv: 1, plc: 2, pcs: 2, inst: 2, ups: 2 };
    const ROOM_ORDER = ['hv', 'tr', 'drive', 'lv', 'plc', 'pcs', 'inst', 'ups'];

    /** 部屋の中央に寄せて、盤を隙間なく並べる */
    function placeRow(out, bid, room, items, rowNo) {
        if (!items) return;
        const range = E.ROOMS[room];
        const total = items.reduce(function (a, it) { return a + TYPES[it[0]].size[0]; }, 0);
        let x = (range[0] + range[1]) / 2 - total / 2;
        items.forEach(function (it) {
            const t = TYPES[it[0]];
            const no = out.filter(function (p) { return p.type === it[0]; }).length + 1;
            out.push({
                id: bid + '_' + it[0] + no, type: it[0], variant: it[2] || 0, use: it[1], room: room, row: rowNo, floor: ROOM_FLOOR[room],
                x: x + t.size[0] / 2, y: ROOM_FLOOR[room] === 1 ? E.F1_Y : E.F2_Y, z: rowNo === 1 ? E.ROW1_Z : E.ROW2_Z
            });
            x += t.size[0];
        });
    }

    /** 1列目を見る位置は、同じ部屋の2列目の背面より手前にする */
    function viewZ(p, panels) {
        const front = p.z + TYPES[p.type].size[2] / 2;
        if (p.row === 2) return front + 3.2;
        const backs = panels.filter(function (q) { return q.floor === p.floor && q.row === 2 && Math.abs(q.x - p.x) < 2.2; })
            .map(function (q) { return q.z - TYPES[q.type].size[2] / 2; });
        return Math.min(front + 3.4, backs.length ? Math.min.apply(null, backs) - 0.22 : Infinity);
    }

    const LINES = [
        { layout: Z.ZRM_LAYOUT, areas: Z.EQUIPMENT_AREAS, list: Z.EQUIPMENT_LIST, map: Z.EQUIPMENT_MAP, views: Z.CAMERA_PRESETS },
        { layout: Z.PLTCM_LAYOUT, areas: Z.PLTCM_AREAS, list: Z.PLTCM_EQUIPMENT_LIST, map: Z.PLTCM_EQUIPMENT_MAP, views: Z.PLTCM_CAMERA_PRESETS },
        { layout: Z.CGL_LAYOUT, areas: Z.CGL_AREAS, list: Z.CGL_EQUIPMENT_LIST, map: Z.CGL_EQUIPMENT_MAP, views: Z.CGL_CAMERA_PRESETS },
        { layout: Z.STEEL_LAYOUT, areas: Z.STEEL_AREAS, list: Z.STEEL_EQUIPMENT_LIST, map: Z.STEEL_EQUIPMENT_MAP, views: Z.STEEL_CAMERA_PRESETS },
        { layout: Z.HSM_LAYOUT, areas: Z.HSM_AREAS, list: Z.HSM_EQUIPMENT_LIST, map: Z.HSM_EQUIPMENT_MAP, views: Z.HSM_CAMERA_PRESETS }
    ];
    const FLOOR_AREAS = [['f1', '1F 電力室', '#f59e0b'], ['f2', '2F 制御室', '#38bdf8'], ['cable', 'ケーブル室・建屋', '#a78bfa']];
    const BUILDINGS = {};

    const spec = function (a, b) { return { label: a, value: b }; };

    LINES.forEach(function (line) {
        const zMin = line.layout.BUILDING.zMin;
        line.layout.ELEC_BUILDINGS.forEach(function (bd) {
            const s = SPECS[bd.id];
            const panels = [];
            ROOM_ORDER.forEach(function (room) {
                if (!s[room]) return;
                placeRow(panels, bd.id, room, s[room].row1, 1);
                placeRow(panels, bd.id, room, s[room].row2, 2);
            });
            const W = function (p) { return Z.elecToWorld(bd, zMin, p); };
            const area = {};
            FLOOR_AREAS.forEach(function (f) { area[f[0]] = { id: bd.id + '_' + f[0], name: bd.name + '：' + f[1], color: f[2] }; });
            const items = { f1: [], f2: [], cable: [] };
            const add = function (key, o) {
                items[key].push({
                    id: o.id, areaId: area[key].id, name: o.name, enName: o.en, shortName: o.short, floorContext: 'electrical', elec: bd.id, elecKind: o.kind, alwaysOn: true,
                    description: o.desc, specs: o.specs, cameraPos: W(o.cam), cameraTarget: W(o.target), labelPos: W(o.label), insideMill: false
                });
            };
            panels.forEach(function (p) {
                const t = TYPES[p.type];
                const cy = p.y + t.size[1] * 0.52;
                const cz = p.z + t.size[2] / 2;
                add(p.floor === 1 ? 'f1' : 'f2', {
                    id: p.id, kind: 'panel', name: t.name + '：' + p.use, en: t.en, short: t.name.replace(/（.*）/, ''), desc: t.desc,
                    specs: [spec('電圧', t.volt), spec('大きさ（幅×高さ×奥行き）', t.size.map(function (v) { return Math.round(v * 1000); }).join(' × ') + ' mm（モデル値）'),
                        spec('設置場所', bd.name + ' ' + (p.floor === 1 ? '1F ' : '2F ') + Z.ELEC_ROOM_NAMES[p.room]), spec('用途', p.use)],
                    cam: [p.x, cy + 0.12, viewZ(p, panels)], target: [p.x, cy, cz], label: [p.x, p.y + t.size[1] + 0.25, cz]
                });
            });

            // ---- HMI端末 ----
            Z.ELEC_HMI.forEach(function (h) {
                add(h.floor === 1 ? 'f1' : 'f2', {
                    id: bd.id + '_hmi_' + h.key, kind: 'hmi', name: h.name, en: h.en, short: 'HMI端末', desc: h.desc,
                    specs: [spec('画面', h.screens + '台'), spec('表示内容', h.shows), spec('設置場所', bd.name + ' ' + (h.floor === 1 ? '1F ' : '2F ') + Z.ELEC_ROOM_NAMES[h.room])],
                    cam: [h.x + 0.25, (h.floor === 1 ? E.F1_Y : E.F2_Y) + 1.66, h.z + (h.screens > 2 ? 2.35 : 1.75)], target: [h.x, (h.floor === 1 ? E.F1_Y : E.F2_Y) + 1.02, h.z - 0.1], label: [h.x, (h.floor === 1 ? E.F1_Y : E.F2_Y) + 1.6, h.z]
                });
            });

            // ---- ケーブル（電圧の区分ごと） ----
            Z.ELEC_CABLES.forEach(function (c) {
                add('cable', { id: bd.id + '_cable_' + c.key, kind: 'cable', name: c.name, en: c.en, short: c.short, desc: c.desc, specs: c.specs.map(function (q) { return spec(q[0], q[1]); }), cam: c.cam, target: c.target, label: c.label });
            });
            // ---- 建屋・付帯 ----
            add('cable', {
                id: bd.id + '_aux', kind: 'aux', name: bd.name + ' 空調・照明・消火', en: 'HVAC, Lighting & Fire Protection', short: '空調・消火',
                desc: '電子機器を熱から守る空調機、天井の照明、水を使わずに火を消すガス消火設備です。ケーブル室には火災感知器を置きます。',
                specs: [spec('空調', '床置き形 4台'), spec('消火', 'ガス消火（窒素系）'), spec('目標室温', '26 ℃前後（代表値）')],
                cam: [-8.2, E.F2_Y + 1.9, 8.2], target: [-11.4, E.F2_Y + 1.0, 9.4], label: [-11.4, E.F2_Y + 2.2, 9.4]
            });
            add('cable', {
                id: bd.id + '_building', kind: 'building', name: bd.name + ' 建屋（地下1階・地上2階）', en: 'Electrical Building', short: bd.name,
                desc: 'ラインの駆動側に隣り合う電気室棟です。地下と、1階・2階の間の2か所にケーブル室を設け、下と上の両方から盤へ配線します。表示設定の「電気室の壁を透かす」で中を見られます。',
                specs: [spec('階構成', 'B1ケーブル室・1F電力室・中間ケーブル室・2F制御室'), spec('大きさ', '間口30 m × 奥行き10.5 m（モデル値）'), spec('盤の数', panels.length + '面')],
                cam: [6, 11.5, 33], target: [0, 3.0, 5.2], label: [0, E.ROOF_Y + 0.6, 5.2]
            });
            FLOOR_AREAS.forEach(function (f) { Z.appendDetailEquipment(line.areas, area[f[0]], line.list, line.map, items[f[0]]); });

            // ---- 視点（電気室の案内バーに並べる） ----
            const V = function (key, short, name, pos, target) { return Object.freeze({ key: key, short: short, name: bd.name + ' ' + name, pos: W(pos), target: W(target), elec: true }); };
            const views = [
                V('all', '全体', '全体（断面）', [5.5, 9.2, 31], [0, 2.5, 5]),
                V('plc', 'PLC室', '2F PLC室', [-6.0, 8.3, 17.2], [-6.5, 6.9, 4]),
                V('pcs', 'プロコン室', '2F プロコン室', [2.0, 7.9, 14.8], [2.0, 6.9, 4]),
                V('inst', '特殊計装室', '2F 特殊計装室', [8.0, 7.9, 14.8], [8.0, 6.9, 4]),
                V('ups', '電源室', '2F 無停電電源室', [13.0, 7.9, 13.6], [13.0, 6.9, 4]),
                V('mid', '中間ケーブル室', '中間ケーブル室', [-9.6, 5.2, 9.8], [-1.5, 4.55, 3.2]),
                V('hv', '高圧室', '1F 高圧室・変圧器室', [-4.0, 2.7, 18.6], [-5.0, 1.25, 4]),
                V('drive', 'ドライブ室', '1F ドライブ室', [4.7, 2.5, 17.2], [4.7, 1.2, 4]),
                V('lv', '低圧・MCC室', '1F 低圧・MCC室', [11.9, 2.4, 15.4], [11.9, 1.2, 4]),
                V('b1', '地下ケーブル室', '地下ケーブル室', [-9.8, -1.05, 6.1], [0.5, -1.75, 3.0])
            ];
            BUILDINGS[bd.id] = Object.freeze({ id: bd.id, name: bd.name, cx: bd.cx, zMin: zMin, panels: Object.freeze(panels.map(Object.freeze)), views: Object.freeze(views) });
        });

        // 視点バーのボタン：ZRMは1棟、それ以外は2棟
        line.layout.ELEC_BUILDINGS.forEach(function (bd, i) {
            const v = BUILDINGS[bd.id].views[0];
            line.views[i ? 'electrical_exit' : 'electrical'] = { short: bd.name, name: bd.name + '（全体の断面）', pos: v.pos, target: v.target, elec: true, building: bd.id };
        });
    });

    Z.ELEC_BUILDING_DATA = Object.freeze(BUILDINGS);
})(window);
