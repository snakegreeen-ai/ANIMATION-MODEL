# 鉄鋼ライン 3Dシミュレーター

製銑・製鋼から熱間圧延・冷間圧延・めっきまでの5つのラインを3Dで再現する、完全オフライン動作のWebアプリケーションです。

| ライン | 内容 | 機器数 |
| :--- | :--- | ---: |
| 製銑・製鋼 | コークス炉・高炉・転炉・二次精錬・連続鋳造 | 208 |
| 熱延 | 加熱炉・粗圧延2基・仕上圧延7基・巻取機2基 | 210 |
| ZRM | 20段リバース圧延機 | 154 |
| PLTCM | 酸洗・タンデム冷間圧延ライン | 222 |
| CGL | 連続溶融亜鉛めっきライン | 219 |

## 起動方法
- [src/index.html](src/index.html)（開発用）または [public/index.html](public/index.html)（配布用）を Chrome か Edge で開きます。`src/` は V23、`public/` は V22 です（V23 は未反映）。ソフトのインストール・サーバー・外部通信は不要です。
- 操作方法は [doc/user_manual.md](doc/user_manual.md) にあります。

## フォルダー構成
- `src/` : 開発用ソースコード（HTML / CSS / JavaScript + 同梱 Three.js r147）
- `public/` : 配布パッケージ（フォルダーごとコピーすれば別のPCでも動作。`build_public.ps1` で出力）
- `test/` : 自動テスト（350件）と結果・不具合対策の記録
- `doc/` : 設備仕様・配置の根拠・操作マニュアル
- `rule/` : プロジェクト独自ルール
- `MD/` : ソース構成の索引（`index.md`）

## ライセンス表示
Three.js（MIT License）を同梱しています。全文は [public/README.md](public/README.md) にあります。
