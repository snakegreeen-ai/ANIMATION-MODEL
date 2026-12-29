/**
 * V17 機器の選択による見た目の切替（通常・強調・減光）と、材質の共有
 * 以前は部品ごとに材質を複製していたため、描画のたびに部品の数だけ材質の設定をやり直していた。
 * 同じ材質の部品は1つを共有し、強調と減光は、別に用意した材質へ差し替える。
 * 1部品だけ見た目を変える処理は、必ず privateMaterial(mesh) で専用の材質にしてから書き換えること。
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const HILITE = 0x0ea5e9;
    const HILITE_K = 0.36;             // 元の色や凹凸が残る強さ
    const DIM_OPACITY = 0.22;
    const groups = new Map();          // 元の材質 → { base, selected, dim }
    const entries = new WeakMap();     // 部品 → { group, own }

    function snapshot(m) {
        return {
            emissiveHex: m.emissive ? m.emissive.getHex() : 0x000000, emissiveIntensity: m.emissiveIntensity || 0,
            transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite
        };
    }
    /** 透過の有無が変わる時は描画プログラムの更新が要る（省くと不透明のまま描かれる） */
    function setBlend(m, transparent, opacity, depthWrite) {
        if (m.transparent !== transparent) m.needsUpdate = true;
        m.transparent = transparent;
        m.opacity = opacity;
        m.depthWrite = depthWrite;
    }
    function variant(group, state) {
        if (state === 'normal') return group.base;
        if (group[state]) return group[state];
        const m = group.base.clone();
        if (state === 'selected') {
            if (m.emissive) { m.emissive.setHex(HILITE); m.emissiveIntensity = HILITE_K; }
        } else setBlend(m, true, DIM_OPACITY, false);
        group[state] = m;
        return m;
    }

    /**
     * 部品を登録する。uses はその材質を使う部品の数。
     * 1部品だけの材質や、動作中に光り方が変わる部品は、専用の材質のまま扱う
     */
    function register(mesh, uses) {
        if (entries.has(mesh)) return;
        const src = mesh.material;
        if (mesh.userData.selfLit || !(uses > 1)) {
            mesh.material = src.clone();
            entries.set(mesh, { own: snapshot(mesh.material), group: null });
            return;
        }
        let g = groups.get(src);
        if (!g) { g = { base: src.clone(), selected: null, dim: null }; groups.set(src, g); }
        mesh.material = g.base;
        entries.set(mesh, { own: null, group: g });
    }

    /** この部品だけの材質にして返す。以後の書き換えは、ほかの部品に影響しない */
    function privateMaterial(mesh) {
        const e = entries.get(mesh);
        if (e && e.group && !Array.isArray(mesh.material)) {
            e.own = snapshot(e.group.base);
            mesh.material = mesh.material.clone();
            e.group = null;
        }
        return mesh.material;
    }

    /** state: 'normal' | 'selected' | 'dim' */
    function setState(mesh, state) {
        const e = entries.get(mesh);
        if (!e || !mesh.material) return;
        const u = mesh.userData;
        const want = (state === 'selected' && u.noTint) || (state === 'dim' && u.noDim) ? 'normal' : state;
        const g = e.group;
        if (g) {
            // 動作に合わせて別の材質へ差し替えられた部品（表示灯など）には触れない
            if (mesh.material !== g.base && mesh.material !== g.selected && mesh.material !== g.dim) return;
            mesh.material = variant(g, want);
            return;
        }
        const m = mesh.material;
        const o = e.own;
        // selfLit の部品（赤熱した鋼など）は、温度で光り方を変え続けるため、光は書き換えない
        if (m.emissive && !u.selfLit) {
            m.emissive.setHex(want === 'selected' ? HILITE : o.emissiveHex);
            m.emissiveIntensity = want === 'selected' ? HILITE_K : o.emissiveIntensity;
        }
        if (want === 'dim') setBlend(m, true, DIM_OPACITY, false);
        else setBlend(m, o.transparent, o.opacity, o.depthWrite);
    }

    /** 減光した時の材質を、部品の見た目を変えずに返す。その場限りの材質には userData.spareDim を付ける */
    function dimOf(mesh) {
        const e = entries.get(mesh);
        if (!e || !mesh.material || Array.isArray(mesh.material) || mesh.userData.noDim) return null;
        if (e.group) return variant(e.group, 'dim');
        const m = mesh.material.clone();
        setBlend(m, true, DIM_OPACITY, false);
        m.userData.spareDim = true;
        return m;
    }

    /** 今は使われていない差替え用の材質も含めて、すべてに処理を行う */
    function forEachMaterial(fn) {
        groups.forEach(function (g) { [g.base, g.selected, g.dim].forEach(function (m) { if (m) fn(m); }); });
    }

    global.ZRM.materialStates = Object.freeze({
        register: register, setState: setState, setBlend: setBlend, dimOf: dimOf, isRegistered: function (m) { return entries.has(m); },
        forEachMaterial: forEachMaterial, groupCount: function () { return groups.size; }
    });
    global.ZRM.privateMaterial = privateMaterial;
})(window);
