/**
 * V30 「停止の記録」の画面。いつ・なぜ止まったかと、ブラウザの制限への対処を出す
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const TIPS = Object.freeze([
        ['タブを休ませる機能（メモリーセーバー・スリープタブ）', 'しばらく見ていないタブの中身をブラウザが捨て、戻った時に読み直します。Chrome は「設定 → パフォーマンス」、Edge は「設定 → システムとパフォーマンス」で、この画面を「常にアクティブ」の一覧に加えると防げます。'],
        ['止まった記録の無い読み直し', 'F5・Ctrl＋R、マウスやタッチパッドの「戻る・進む」、拡張機能や開発用サーバーの自動更新などで、ページが読み直された時の記録です。「直前の操作」は、F5・Ctrl＋R・キー操作なしの区別と、最後の操作（キー・クリック・タッチ・ホイール）からの秒数だけです。ほかのキーや文字は残しません。「キー操作なし」は、再読み込みのボタン・拡張機能・自動更新のほか、アドレス欄を選んでいる時のキーでも出ます。'],
        ['描画の準備のやり直し', '画質を変えた時にも残ります。変えた覚えが無いのに残っている時は、アプリの側の原因です。'],
        ['スリープ・画面の消灯', 'PCが省電力の状態に入ると、描画装置の中身が失われることがあります。戻ると自動で描き直します。画質は下げません。'],
        ['描画装置（GPU）の停止', 'ほかのタブやアプリの不具合、ドライバーの更新でも、ブラウザのすべての3D画面が止まります。続く時は、ブラウザと描画ドライバーを新しくしてください。'],
        ['止まる回数の制限', '短い間に何度も止まると、ブラウザがその画面の3Dを一時的に禁止します。その時はブラウザを一度すべて閉じて、開き直してください。']
    ]);

    function createStopLogView(button, dialog, body, getInfo) {
        if (!button || !dialog || !body) return null;
        const L = global.ZRM.stopLog;
        const make = function (tag, text) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; return e; };
        function render() {
            body.textContent = '';
            const list = L.load();
            body.appendChild(make('p', '画面が止まった時刻と種類を、このPCの中だけに最大30件残します。同じことが起きた時の手がかりになります。'));
            body.appendChild(make('h3', '記録（新しい順）'));
            if (!list.length) body.appendChild(make('p', '記録はありません。'));
            else {
                const ul = make('ul');
                list.slice().reverse().forEach(function (e) { ul.appendChild(make('li', L.textOf(e))); });
                body.appendChild(ul);
                const del = make('button', '記録を消す');
                del.type = 'button';
                del.className = 'btn-secondary';
                del.addEventListener('click', function () { L.clear(); render(); });
                body.appendChild(del);
            }
            body.appendChild(make('h3', '今の描画の条件'));
            const info = make('ul');
            getInfo().forEach(function (s) { info.appendChild(make('li', s)); });
            body.appendChild(info);
            body.appendChild(make('h3', 'ブラウザの制限と、対処'));
            const dl = make('dl');
            TIPS.forEach(function (t) { dl.appendChild(make('dt', t[0])); dl.appendChild(make('dd', t[1])); });
            body.appendChild(dl);
        }
        button.addEventListener('click', function () { render(); if (!dialog.open) dialog.showModal(); });
        return { render: render };
    }

    /** 描画の条件。装置の名前は、ブラウザが教えてくれる時だけ出す */
    function infoOf(sceneMgr) {
        const r = sceneMgr.renderer;
        const gl = r.getContext();
        const d = gl.getExtension('WEBGL_debug_renderer_info');
        const c = r.domElement;
        return [
            '描画装置：' + (d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)).slice(0, 120) : '不明'),
            '画質：' + sceneMgr.pipeline.getPreset().label + ' ／ 描画の大きさ：' + c.width + ' × ' + c.height,
            '形状 ' + r.info.memory.geometries + '個 ／ 画像 ' + r.info.memory.textures + '枚 ／ 描画プログラム ' + (r.info.programs || []).length + '個'
        ];
    }

    global.ZRM.createStopLogView = createStopLogView;
    global.ZRM.renderInfoOf = infoOf;
})(window);
