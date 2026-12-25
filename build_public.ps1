# 配布用フォルダー public/ の出力
# 開発用 src/ を、前提ソフトなし（ブラウザだけ）で動く形で public/ へ出力し、過不足がないか確かめる。
#   使い方: powershell -NoProfile -ExecutionPolicy Bypass -File build_public.ps1 [-Test]
#   -Test : 出力した後に、配布版の自動テストも実行する
# 使うのは Windows 標準の PowerShell だけ。出力した public/ の利用には、このスクリプトも要らない。

param([switch]$Test)

$ErrorActionPreference = "Stop"
$Src = Join-Path $PSScriptRoot "src"
$Out = Join-Path $PSScriptRoot "public"
$Keep = @("README.md")          # public/ だけに置くファイル
$Allowed = @(".html", ".css", ".js")

function Get-RelativeFiles([string]$Root) {
    $base = (Resolve-Path -LiteralPath $Root).Path.TrimEnd("\") + "\"
    Get-ChildItem -LiteralPath $Root -Recurse -File | ForEach-Object { $_.FullName.Substring($base.Length) }
}

# 1. 出力してよい内容か（ブラウザ以外の物に頼っていないか）
if (-not (Test-Path -LiteralPath (Join-Path $Src "index.html"))) { throw "src/index.html がありません。" }
if (-not (Test-Path -LiteralPath (Join-Path $Out "README.md"))) { throw "public/README.md（利用案内と著作権表示）がありません。" }
$files = @(Get-RelativeFiles $Src)
foreach ($f in $files) {
    if ($Allowed -notcontains [System.IO.Path]::GetExtension($f).ToLower()) { throw "配布の対象ではない種類のファイルが src/ にあります: $f" }
}
$html = [System.IO.File]::ReadAllText((Join-Path $Src "index.html"))
$refs = @([regex]::Matches($html, '<(?:script|link|img)\b[^>]*?(?:src|href)="([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
foreach ($r in $refs) {
    if ($r -match '^([a-z]+:|/|\\)' -or $r.Contains("..")) { throw "フォルダーの外を参照しています: $r" }
    if ($files -notcontains $r.Replace("/", "\")) { throw "参照先のファイルがありません: $r" }
}
# type="module" は、サーバーなし（ダブルクリック）で開くとブラウザに止められる
if ($html -match 'type="module"') { throw "サーバーが必要な読み込み方（type=module）が使われています。" }
$own = $files | Where-Object { $_ -notlike "lib\*" } | ForEach-Object { Join-Path $Src $_ }
$bad = Select-String -LiteralPath $own -Pattern 'https?://', '\bfetch\s*\(', 'XMLHttpRequest', '\bimport\s*\(', 'importScripts', 'new\s+Worker'
if ($bad) { throw "通信やサーバーが必要な処理が見つかりました: $($bad | Select-Object -First 3 | Out-String)" }

# 2. 出力（同じ内容のファイルは書き直さない）
$written = 0
foreach ($f in $files) {
    $from = Join-Path $Src $f
    $to = Join-Path $Out $f
    if ((Test-Path -LiteralPath $to) -and (Get-FileHash -LiteralPath $from).Hash -eq (Get-FileHash -LiteralPath $to).Hash) { continue }
    $dir = Split-Path -Parent $to
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    Copy-Item -LiteralPath $from -Destination $to -Force
    $written++
}

# 3. 照合。src/ に無いファイルは自動では消さず、知らせて止める
foreach ($f in $files) {
    if ((Get-FileHash -LiteralPath (Join-Path $Src $f)).Hash -ne (Get-FileHash -LiteralPath (Join-Path $Out $f)).Hash) { throw "出力した内容が一致しません: $f" }
}
$extra = @(Get-RelativeFiles $Out | Where-Object { $files -notcontains $_ -and $Keep -notcontains $_ })
if ($extra.Count) { throw "public/ に不要なファイルがあります。確認して取り除いてください: $($extra -join ', ')" }

$size = (Get-ChildItem -LiteralPath $Out -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB
Write-Output ("[OK] public/ へ出力しました（{0}ファイル中 {1} 件を更新、合計 {2:N1} MB、参照 {3} 件すべてあり、外部参照 0 件）" -f $files.Count, $written, $size, $refs.Count)
Write-Output "     public/ フォルダーをコピーし、index.html をダブルクリックすれば動きます。"

if ($Test) {
    & (Join-Path $PSScriptRoot "test\run_tests.ps1") -TargetDir public -Parts 6 -TimeoutSec 300
}
