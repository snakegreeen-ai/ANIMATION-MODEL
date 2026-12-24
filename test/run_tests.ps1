# ZRM / PLTCM / CGL / 製銑・製鋼 / 熱延 3Dシミュレーター 自動テスト実行スクリプト
# 静的検証 ＋ 実ブラウザ（ヘッドレス）での回帰テスト・想定外テスト
#   -TargetDir : 試験対象フォルダー（src または public。既定 src）
#   -Parts     : 並列分割数（既定 3）
#   -TimeoutSec: 全体の制限時間（既定 90秒）

param(
    [ValidateSet("src", "public")][string]$TargetDir = "src",
    [ValidateRange(1, 6)][int]$Parts = 3,
    [ValidateRange(20, 600)][int]$TimeoutSec = 90
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$TargetPath = Join-Path $Root $TargetDir
$RunnerUri = ([System.Uri](Join-Path $Root "test\test_runner.html")).AbsoluteUri

Write-Output "=== ZRM / PLTCM / CGL / 製銑・製鋼 / 熱延 Simulator テスト実行開始 (対象: $TargetDir) ==="

# ------------------------------------------------------------
# 1. 静的整合性・セキュリティ検証
# ------------------------------------------------------------
$files = Get-ChildItem -Path $TargetPath -Recurse -File | Where-Object { $_.DirectoryName -notlike "*\lib*" }
$maxLines = 0
foreach ($f in $files) {
    $cnt = [System.IO.File]::ReadAllLines($f.FullName).Length
    if ($cnt -gt $maxLines) { $maxLines = $cnt }
    if ($cnt -gt 3000) { throw "ファイル行数上限(3000行)超過: $($f.Name) ($cnt 行)" }
}
$codeFiles = $files | Where-Object { @(".html", ".css", ".js") -contains $_.Extension }
$extHits = $codeFiles | Select-String -Pattern "https?://"
if ($extHits) { throw "外部URL参照が検出されました: $($extHits | Out-String)" }
$badHits = $codeFiles | Select-String -Pattern "\beval\s*\(|new\s+Function\s*\(|document\.write|XMLHttpRequest|\bfetch\s*\(|WebSocket|sendBeacon"
if ($badHits) { throw "危険または通信を伴うAPIの使用が検出されました: $($badHits | Out-String)" }

# index.html が参照するファイルの存在確認
$indexPath = Join-Path $TargetPath "index.html"
$refs = [regex]::Matches([System.IO.File]::ReadAllText($indexPath), '(?:src|href)="([^"#]+\.(?:js|css))"')
foreach ($m in $refs) {
    if (-not (Test-Path (Join-Path $TargetPath $m.Groups[1].Value))) { throw "index.html の参照先がありません: $($m.Groups[1].Value)" }
}
Write-Output "[OK] 静的チェック合格 (最大行数: $maxLines 行 / 外部URL: 0件 / 通信・動的実行API: 0件 / 参照ファイル: $($refs.Count)件)"

# ------------------------------------------------------------
# 2. ヘッドレスブラウザでのテスト（分割並列・結果は同一PC内で受信）
# ------------------------------------------------------------
$candidates = @(
    (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
    (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe")
)
$browserExe = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $browserExe) { throw "ChromeまたはEdgeが見つかりません。" }
Write-Output "使用ブラウザ: $browserExe / 並列数: $Parts"

# 1件分のHTTP POST本文を読み取る（ループバックのみ・上限2MB）
function Read-Report([System.Net.Sockets.TcpClient]$Client) {
    try {
        $Client.ReceiveTimeout = 5000
        $stream = $Client.GetStream()
        $buf = New-Object byte[] 65536
        $ms = New-Object System.IO.MemoryStream
        $need = -1
        $bodyStart = -1
        while ($true) {
            $n = $stream.Read($buf, 0, $buf.Length)
            if ($n -le 0) { break }
            $ms.Write($buf, 0, $n)
            if ($ms.Length -gt 2MB) { return $null }
            if ($bodyStart -lt 0) {
                $head = [System.Text.Encoding]::ASCII.GetString($ms.ToArray())
                $idx = $head.IndexOf("`r`n`r`n")
                if ($idx -ge 0) {
                    $bodyStart = $idx + 4
                    if (-not $head.StartsWith("POST ")) { return $null }
                    $lm = [regex]::Match($head.Substring(0, $idx), '(?im)^Content-Length:\s*(\d{1,7})')
                    if (-not $lm.Success) { return $null }
                    $need = [int]$lm.Groups[1].Value
                }
            }
            if ($bodyStart -ge 0 -and ($ms.Length - $bodyStart) -ge $need) { break }
        }
        $reply = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 204 No Content`r`nConnection: close`r`n`r`n")
        $stream.Write($reply, 0, $reply.Length)
        if ($bodyStart -lt 0) { return $null }
        return [System.Text.Encoding]::UTF8.GetString($ms.ToArray(), $bodyStart, $need)
    } catch {
        return $null
    } finally {
        $Client.Close()
    }
}

$workDir = Join-Path ([System.IO.Path]::GetTempPath()) ("zrm_test_" + [guid]::NewGuid().ToString("N"))
[void](New-Item -ItemType Directory -Path $workDir)
$listener = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Loopback), 0
$procs = @()
$reports = @()
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $listener.Start()
    $port = $listener.LocalEndpoint.Port
    for ($i = 1; $i -le $Parts; $i++) {
        $url = "{0}?part={1}/{2}&report={3}&target={4}" -f $RunnerUri, $i, $Parts, $port, $TargetDir
        $browserArgs = @(
            "--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
            "--disable-background-networking", "--disable-component-update", "--disable-sync", "--mute-audio",
            "--allow-file-access-from-files", "--window-size=1320,860",
            ('--user-data-dir="{0}"' -f (Join-Path $workDir "p$i")), ('"{0}"' -f $url)
        )
        $procs += Start-Process -FilePath $browserExe -ArgumentList $browserArgs -PassThru -WindowStyle Hidden
    }
    while ($reports.Count -lt $Parts -and $sw.Elapsed.TotalSeconds -lt $TimeoutSec) {
        if ($listener.Pending()) {
            $body = Read-Report $listener.AcceptTcpClient()
            if ($body) { $reports += ($body | ConvertFrom-Json) }
        } else {
            Start-Sleep -Milliseconds 100
        }
    }
} finally {
    $listener.Stop()
    # このスクリプトが起動したブラウザだけを、専用プロファイル名で特定して終了する
    $mine = Get-CimInstance Win32_Process -Filter ("Name = '{0}'" -f (Split-Path $browserExe -Leaf)) |
        Where-Object { $_.CommandLine -and $_.CommandLine.Contains($workDir) }
    foreach ($p in $mine) { try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop } catch { } }
    foreach ($p in $procs) { [void]$p.WaitForExit(3000) }
    for ($t = 0; $t -lt 10 -and (Test-Path $workDir); $t++) {
        try { Remove-Item -Path $workDir -Recurse -Force -Confirm:$false -ErrorAction Stop } catch { Start-Sleep -Milliseconds 300 }
    }
}

if ($reports.Count -lt $Parts) {
    throw "テスト結果を $Parts 分割中 $($reports.Count) 件しか受信できませんでした（制限時間 $TimeoutSec 秒）。"
}

if (@($reports | Where-Object { $_.target -ne "../$TargetDir/index.html" }).Count -gt 0) { throw "指定と異なる対象が試験されました。" }
$all = @($reports | ForEach-Object { $_.results } | Sort-Object { $_.id -replace '^E', 'Z' })
$failed = @($all | Where-Object { $_.status -ne "PASS" })
$unexpected = @($all | Where-Object { $_.category -like "*想定外*" })
Write-Output ("合計: {0}件 / 合格: {1}件 / 失敗: {2}件 / 想定外テスト: {3}件 / 所要: {4:N1}秒" -f $all.Count, ($all.Count - $failed.Count), $failed.Count, $unexpected.Count, $sw.Elapsed.TotalSeconds)
foreach ($r in $all) {
    Write-Output ("  [{0}] {1} ({2}): {3} ({4}ms) {5}" -f $r.status, $r.id, $r.category, $r.title, $r.durationMs, $r.detail)
}
if (@($all | Group-Object id | Where-Object { $_.Count -gt 1 }).Count -gt 0) { throw "同じテストIDが重複して実行されました。" }
if ($failed.Count -gt 0) { throw "テスト失敗が $($failed.Count) 件あります。" }
Write-Output "=== 全テスト合格 ==="
