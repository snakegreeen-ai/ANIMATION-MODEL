# 20段リバースミル（ZRM）V2 操作およびメンテナンスマニュアル

## 1. 配布パッケージ構成 (`public/`)
- `index.html`: エントリーHTML（オフライン直接起動対応）
- `css/style.css`: 産業HMI風UIスタイルシート
- `lib/three.min.js`, `lib/OrbitControls.js`: 同梱3Dエンジン（Three.js r147・MITライセンス）
- `data/`: V2 69機器マスター（単独動作確認定義含む）・拡張工程データ
- `js/`: 建屋4階層・ミル2種・POR/TR分解・電気室・地下B1F・形状ストリップ各ビルダー、エンジン、UI
- `README.md`: 利用ガイド

## 2. 再テスト手順
ソース（`src/`）を更新した場合は、`test/test_runner.html` をブラウザで開くか `test/run_tests.ps1` を実行し、全23件のテスト（正常系11件＋想定外テスト12件）が合格することを確認したうえで `public/` へ再反映してください。
