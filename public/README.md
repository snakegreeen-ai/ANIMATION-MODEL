# 鉄鋼ライン 3Dシミュレーター（製銑・製鋼 / 熱延 / ZRM / PLTCM / CGL） ご利用ガイド

5つの設備ラインの動きを3Dで見られる、**完全オフライン動作**のWebアプリです。

| ライン | 内容 | 機器数 |
| :--- | :--- | :---: |
| 製銑・製鋼 | コークス炉・高炉・転炉・二次精錬・連続鋳造 | 208 |
| 熱延 | 加熱炉・粗圧延2基・仕上圧延7基・巻取機2基 | 210 |
| ZRM | 20段リバース圧延機 | 154 |
| PLTCM | 連続酸洗・冷間タンデム圧延 | 219 |
| CGL | 連続溶融亜鉛めっき（GI・GA兼用） | 217 |

## 1. 起動方法
`index.html` をダブルクリックするだけで動きます。**ソフトのインストールは要りません。** 必要なのは Windows に標準で入っている Edge（または Chrome）だけです。サーバー・Python・Node.js・インターネット接続・管理者権限は使いません。

このフォルダーを丸ごとコピーすれば、別のPCでも使えます（`index.html` だけを取り出すと動きません。ZIPで受け取った時は、先にすべて展開してください）。

## 2. 画面の使い方

| 場所 | できること |
| :--- | :--- |
| 左上 | ラインの切替。再読込しても直前のラインから始まります |
| 右上「機器一覧」 | 機器の検索と選択。「動作」の印がある機器は1台だけ動かせます |
| 右上「運転モニタ」 | 速度・板厚・ルーパー量など。項目はラインごとに変わります |
| 右上「表示設定」 | 透過、機器名の表示、板の色分け、油の流れ、熱延の減光、配色（黒基調・白基調）、画質、移動・拡大の速さ |
| 3D画面の上端 | 視点の切替 |
| 下の1段目 | 工程。押すとその工程へ進み、視点もその場所へ移ります |
| 下の2段目 | 再生、前後の工程、速度、ラインごとの運転条件、ロール組替 |

- 3D画面は、左ドラッグで回転、右ドラッグで移動します。ホイールでカーソルの向きへ近づきます。動く量は「表示設定」の「移動・拡大の速さ」で選べます。
- 機器をクリックすると解説が出ます。ダブルクリックすると、その機器へ近づきます。
- 3D画面の右端のボタンで、前の視点へ戻る、歩いて見る、拡大、縮小ができます。歩く時は W・A・S・D キー、終わる時は Esc キーです。
- 「工程を追う」を入れると、工程が進むたびに視点が移ります。
- 「溶接点を追う」（PLTCM・CGL）を入れると、視点が溶接点に付いて動きます。別の視点を選ぶと解除されます。
- ZRMは、左右のリールの巻付け方式（スリーブ・グリッパー）を選べます。右がグリッパーのときは、最後にリワインドを行い、左から製品、右からオフゲージ材を払い出します。
- ZRMは、合紙装置を「使う」「使わない」から選べます。合紙は、ステンレスの板どうしが擦れて傷つくのを防ぐ紙です。
- PLTCMの酸洗槽のカバーは、機器一覧で「酸洗槽の開閉カバー」を選ぶと、槽ごとに開けられます。
- 水煙と湯気は、画質が「標準」以上の時に出ます。
- CGLの検査台では、板が縦に立ち上がります。視点「検査・切断」で板の面を正面から見られます。
- 製銑・製鋼と熱延は、最初に開くとき組み立てに少し時間がかかります。炉や容器は、中が見えるように断面で表しています。
- PLTCMとCGLは、画面下の帯に溶接点の位置を示します。板は、溶接点の前後のコイルを水色と黄色で塗り分けます。
- ZRM・PLTCM・CGL・熱延では、配管に油と空気の流れが見えます。赤が高圧、黄が低圧、青が戻り、水色が空気です。
- 同じ4ラインの運転室には、運転と連動する圧延モニターがあります。動力とロールの隙間は計算による目安で、わずかなゆらぎは演出です。
- PLTCMとCGLの板は、1倍の再生で実際の速さで動きます。CGLは1周が約5分なので、急ぐ時は速度を上げてください。
- PLTCMの圧延機出側の防音カバーは、「表示設定」で隠せます。
- PLTCMのロール組替では、ミルの前のフロアプレート（通行用の床板）が下がってから台車が前進し、台車が戻ると上がります。
- PLTCMのカローゼルは、コイルカーが製品を払い出して離れると自動で公転します。
- 視点「電気室」では、棟の断面と、部屋を選ぶ案内バーが出ます。盤をクリックすると扉が開き、中の部品をクリックすると名前と役割が出ます。
- 動きが重いPCや、ときどき止まるPCでは、「表示設定」の画質を「極低画質」か「軽量」にしてください。
- 途中で画面が止まって読み直されても、同じタブなら、直前の工程・視点から再開します。最初から見たい時は「最初から」を押します。

## 3. キーボード

| キー | 動作 |
| :--- | :--- |
| スペース | 再生・一時停止 |
| ← → | 前・次の工程 |
| 1〜9 | 視点（左から順） |
| B | 前の視点へ戻る |
| V | 歩いて見る |
| + / - | 拡大 / 縮小 |
| F | 工程を追う |
| W | 溶接点を追う（PLTCM・CGL） |
| E / M | 機器一覧 / 運転モニタの開閉 |
| / | 機器を検索 |
| L / X | 機器名の表示 / ハウジング透過 |
| ? | 操作方法 |
| Esc | 選択を解除、メニューを閉じる |

## 4. ご注意
- 配置・寸法・運転条件は、公開資料と一般的な設備知識に基づく参考値です。特定の実機図面とは照合していません。
- 製銑・製鋼の炉と容器は実機の約1/3の大きさです。鋳片の断面と熱延の圧延機は実寸で、時間と長さは縮めています。
- 酸洗槽・ルーパー・焼鈍炉・冷却塔は、全体を見渡せるように実機より短く、または低くしています。
- 画質・配色・移動と拡大の速さの設定はブラウザに、直前のライン・工程・視点・運転条件はタブを閉じるまで残ります。個人情報は扱わず、外部へは何も送信しません。

## 5. 使用ソフトウェアの著作権表示
Three.js r147 — Copyright 2010-2022 Three.js Authors、MIT License

```text
The MIT License

Copyright © 2010-2022 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
