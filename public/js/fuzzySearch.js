/**
 * V25 あいまい検索。機器一覧と用語集で共用する
 * ・全角と半角、大文字と小文字、カタカナとひらがな、長音・中黒・ハイフン・空白の違いを区別しない
 * ・そのままで見つからない時だけ、1〜3文字の打ち間違いを許して探す（似た物が大量に並ぶのを防ぐ）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const MAX_QUERY = 60;                   // 長い文を貼り付けられても、計算量が増えないようにする
    const SMALL = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ', 'ゔ': 'ぶ', 'ぢ': 'じ', 'づ': 'ず', 'を': 'お' };
    // 点の順：完全に同じ、先頭が同じ、名前に含む、言い換えで見つかる、英単語の途中に含む、似ている、説明文に含む
    const SCORE = Object.freeze({ same: 0, head: 1, name: 2, synonym: 3, inner: 4, near: 5, text: 6 });

    /** 表記の違いをならす。spaced を渡すと、区切りの記号を空白1つにして残す */
    function normalize(s, spaced) {
        return (typeof s === 'string' ? s : '').normalize('NFKC').toLowerCase()
            .replace(/[ァ-ヴ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); })
            .replace(/[ぁぃぅぇぉっゃゅょゎゔぢづを]/g, function (c) { return SMALL[c]; })
            .replace(/ー/g, '')
            .replace(/[^\p{L}\p{N}.%]+/gu, spaced ? ' ' : '')
            .trim();
    }

    /** 何文字までの違いを許すか。短い言葉は、1文字違うと別の言葉になるので許さない */
    function allowance(q) {
        const n = q.length;
        if (/^[\x20-\x7e]+$/.test(q)) return n < 4 ? 0 : n < 7 ? 1 : n < 11 ? 2 : 3;
        if (n === 3) return /\p{Script=Han}/u.test(q) ? 1 : 0;
        return n < 3 ? 0 : n < 7 ? 1 : n < 11 ? 2 : 3;
    }

    /** q が text のどこかに、何文字違いで含まれるか（文字の抜け・余分・違い・隣どうしの入れ替わりを1と数える） */
    function distanceIn(q, text) {
        const n = text.length;
        let before = null;
        let prev = new Array(n + 1).fill(0);
        for (let i = 1; i <= q.length; i++) {
            const row = [i];
            for (let j = 1; j <= n; j++) {
                let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] === text[j - 1] ? 0 : 1));
                if (before && j > 1 && q[i - 1] === text[j - 2] && q[i - 2] === text[j - 1]) v = Math.min(v, before[j - 2] + 1);
                row.push(v);
            }
            before = prev;
            prev = row;
        }
        return Math.min.apply(null, prev);
    }

    /**
     * 検索の索引を作る。
     * @param {Array} items    探す相手
     * @param {function} fieldsOf  item → { names: [名前・読み・英語名…], texts: [説明文…] }
     * @param {function} [synonyms] 探す言葉 → 同じ意味の言葉の並び
     */
    function createIndex(items, fieldsOf, synonyms) {
        const list = (Array.isArray(items) ? items : []).map(function (it) {
            const f = fieldsOf(it);
            const names = f.names.filter(Boolean);
            return {
                item: it,
                names: names.map(function (s) { return normalize(s); }),
                spaced: names.map(function (s) { return ' ' + normalize(s, true); }),
                texts: (f.texts || []).map(function (s) { return normalize(s); }),
                textsSpaced: (f.texts || []).map(function (s) { return ' ' + normalize(s, true); })
            };
        });

        const isShortAscii = function (q) { return q.length <= 3 && /^[\x21-\x7e]+$/.test(q); };
        const startsWord = function (s, q) {                            // 英単語の頭（漢字やかなの直後も、頭と数える）
            for (let at = s.indexOf(q); at !== -1; at = s.indexOf(q, at + 1)) if (!/[a-z0-9]/.test(s[at - 1] || '')) return true;
            return false;
        };
        function nameScore(e, q) {
            if (e.names.indexOf(q) !== -1) return SCORE.same;
            if (e.names.some(function (s) { return s.startsWith(q); })) return SCORE.head;
            if (e.spaced.some(function (s) { return startsWord(s, q); })) return SCORE.name;
            if (e.names.some(function (s) { return s.indexOf(q) !== -1; })) return isShortAscii(q) ? SCORE.inner : SCORE.name;
            return Infinity;
        }
        function textScore(e, q) {
            const hit = isShortAscii(q) ? e.textsSpaced.some(function (s) { return startsWord(s, q); }) : e.texts.some(function (s) { return s.indexOf(q) !== -1; });
            return hit ? SCORE.text : Infinity;
        }
        const score = function (e, q) { return Math.min(nameScore(e, q), textScore(e, q)); };

        /** 空白で区切った言葉は、すべて当てはまる物を探す */
        function direct(whole, words) {
            const out = [];
            list.forEach(function (e) {
                let v = score(e, whole);
                if (words.length > 1) v = Math.min(v, Math.max.apply(null, words.map(function (w) { return Math.max(SCORE.name, score(e, w)); })));
                if (v < Infinity) out.push({ item: e.item, score: v });
            });
            return out;
        }
        function near(whole, words) {
            let best = Infinity;
            const found = [];
            const cost = function (e, q) {
                if (!q || q.length > MAX_QUERY) return Infinity;
                const d = Math.min.apply(null, e.names.map(function (s) { return s.indexOf(q) !== -1 ? 0 : distanceIn(q, s); }));
                return d <= allowance(q) ? d : Infinity;
            };
            list.forEach(function (e) {
                let d = cost(e, whole);
                if (words.length > 1) d = Math.min(d, words.reduce(function (sum, w) { return sum + cost(e, w); }, 0));
                if (d === Infinity) return;
                best = Math.min(best, d);
                found.push({ item: e.item, score: SCORE.near, d: d });
            });
            return found.filter(function (f) { return f.d === best; });         // 最も近い物だけを出す
        }

        /** @returns {{ hits: Array<{item, score}>, near: boolean }|null} 探す言葉が空なら null */
        function search(query) {
            const raw = (typeof query === 'string' ? query : '').slice(0, MAX_QUERY);
            const whole = normalize(raw).slice(0, MAX_QUERY);
            if (!whole) return raw.trim() ? { hits: [], near: false } : null;
            const words = normalize(raw, true).split(' ').filter(Boolean).slice(0, 6);
            let hits = direct(whole, words);
            const known = new Set(hits.filter(function (h) { return h.score <= SCORE.name; }).map(function (h) { return h.item; }));
            (synonyms ? synonyms(raw) : []).forEach(function (s) {
                const q = normalize(s).slice(0, MAX_QUERY);
                if (q.length < 2) return;
                list.forEach(function (e) {
                    if (known.has(e.item) || nameScore(e, q) > SCORE.name) return;
                    known.add(e.item);
                    hits = hits.filter(function (h) { return h.item !== e.item; });
                    hits.push({ item: e.item, score: SCORE.synonym });
                });
            });
            // 短い略語は、名前の頭に合う物があれば、英単語の途中に当たっただけの物を出さない
            if (hits.some(function (h) { return h.score <= SCORE.synonym; })) hits = hits.filter(function (h) { return h.score !== SCORE.inner; });
            let isNear = false;
            if (!hits.some(function (h) { return h.score <= SCORE.inner; })) {
                const extra = near(whole, words).filter(function (n) { return !hits.some(function (h) { return h.item === n.item; }); });
                isNear = extra.length > 0;
                hits = extra.concat(hits);
            }
            hits.sort(function (a, b) { return a.score - b.score; });           // 点が同じ物は、元の並びのまま
            return { hits: hits, near: isNear };
        }
        return { search: search };
    }

    global.ZRM.fuzzySearch = Object.freeze({ MAX_QUERY: MAX_QUERY, normalize: normalize, distanceIn: distanceIn, allowance: allowance, createIndex: createIndex });
})(window);
