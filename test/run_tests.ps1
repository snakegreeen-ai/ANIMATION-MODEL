# 20段リバースミル（ZRM）シミュレーター 自動テスト実行スクリプト
# 再利用可能（想定テスト7件＋想定外テスト9件＝計16件＋静的検証）

param(
    [string]$TargetDir = "src"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$TargetPath = Join-Path $Root $TargetDir
$RunnerUri = "file:///" + ((Join-Path $Root "test\test_runner.html") -replace "\\", "/")

Write-Output "=== ZRM Simulator テスト実行開始 (対象: $TargetDir) ==="

# 1. 静的整合性・セキュリティ検証
$files = Get-ChildItem -Path $TargetPath -Recurse -File | Where-Object { $_.DirectoryName -notlike "*\lib*" }
$maxLines = 0
foreach ($f in $files) {
    $cnt = (Get-Content $f.FullName).Count
    if ($cnt -gt $maxLines) { $maxLines = $cnt }
    if ($cnt -gt 3000) {
        throw "ファイル行数上限(3000行)超過: $($f.Name) ($cnt 行)"
    }
}
$extHits = Select-String -Path (Get-ChildItem -Path $TargetPath -Recurse -Include *.html,*.css,*.js | Where-Object { $_.DirectoryName -notlike "*\lib*" }) -Pattern "https?://"
if ($extHits) {
    throw "外部URL参照が検出されました: $($extHits | Out-String)"
}
Write-Output "[OK] 静的チェック合格 (最大行数: $maxLines 行 / 外部通信参照: 0件)"

# 2. ヘッドレスブラウザでのテストランナー実行
$browserExe = $null
if (Test-Path "C:\Program Files\Google\Chrome\Application\chrome.exe") {
    $browserExe = "C:\Program Files\Google\Chrome\Application\chrome.exe"
} elseif (Test-Path "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe") {
    $browserExe = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
} else {
    throw "ChromeまたはEdgeが見つかりません。"
}

Write-Output "使用ブラウザ: $browserExe"
$dump = & $browserExe --headless=new --disable-gpu --enable-webgl --use-gl=angle --use-angle=swiftshader --allow-file-access-from-files --virtual-time-budget=6000 --dump-dom $RunnerUri 2>$null
$domText = $dump -join "`n"

$match = [regex]::Match($domText, '<pre id="json-output">([\s\S]*?)</pre>')
if (-not $match.Success -or [string]::IsNullOrWhiteSpace($match.Groups[1].Value)) {
    throw "テスト結果JSONを取得できませんでした。DOM抜粋:`n$($domText.Substring(0, [Math]::Min(1200, $domText.Length)))"
}

$jsonRaw = [System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value)
$report = $jsonRaw | ConvertFrom-Json

Write-Output "合計: $($report.total)件 / 合格: $($report.passed)件 / 失敗: $($report.failed)件 / 想定外テスト: $($report.unexpectedCases)件"
foreach ($r in $report.results) {
    Write-Output ("  [{0}] {1} ({2}): {3} ({4}ms) {5}" -f $r.status, $r.id, $r.category, $r.title, $r.durationMs, $r.detail)
}

if ($report.failed -gt 0) {
    throw "テスト失敗が $($report.failed) 件あります。"
}
Write-Output "=== 全テスト合格 ==="
