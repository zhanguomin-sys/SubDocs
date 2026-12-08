$ErrorActionPreference = "Stop"

function Download-WithPercent {
    param(
        [Parameter(Mandatory = $true)][string]$Uri,
        [Parameter(Mandatory = $true)][string]$Destination,
        [Parameter(Mandatory = $true)][string]$Activity
    )

    Add-Type -AssemblyName System.Net.Http
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $Handler = [System.Net.Http.HttpClientHandler]::new()
    $Handler.AllowAutoRedirect = $false
    $Client = [System.Net.Http.HttpClient]::new($Handler)
    $Response = $null
    $Source = $null
    $Target = $null
    try {
        $Response = $Client.GetAsync($Uri, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        if (-not $Response.IsSuccessStatusCode) {
            throw ("下载返回 HTTP " + [int]$Response.StatusCode + "。")
        }
        $TotalBytes = $Response.Content.Headers.ContentLength
        if ($null -eq $TotalBytes -or $TotalBytes -le 0) {
            throw "服务器未返回文件大小，无法显示下载百分比。"
        }
        $Source = $Response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
        $Target = [System.IO.FileStream]::new($Destination, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
        $Buffer = [byte[]]::new(131072)
        [long]$DownloadedBytes = 0
        while (($ReadCount = $Source.Read($Buffer, 0, $Buffer.Length)) -gt 0) {
            $Target.Write($Buffer, 0, $ReadCount)
            $DownloadedBytes += $ReadCount
            $Percent = [Math]::Min(100, [int][Math]::Floor(($DownloadedBytes * 100.0) / $TotalBytes))
            Write-Progress -Activity $Activity -Status ("{0}%" -f $Percent) -PercentComplete $Percent
        }
    }
    finally {
        Write-Progress -Activity $Activity -Completed
        if ($null -ne $Target) { $Target.Dispose() }
        if ($null -ne $Source) { $Source.Dispose() }
        if ($null -ne $Response) { $Response.Dispose() }
        $Client.Dispose()
    }
}

$ReleaseRevision = "V0.9.11"
$ReleaseBase = "https://docs.myautoapi.com/install/myautoapi-imagines-tool/releases/v0.9.11"
$Architecture = if ([string]::IsNullOrWhiteSpace($env:PROCESSOR_ARCHITEW6432)) {
    $env:PROCESSOR_ARCHITECTURE
} else {
    $env:PROCESSOR_ARCHITEW6432
}

if ($Architecture.ToUpperInvariant() -ne "AMD64") {
    throw ("安装失败：V0.9.11 仅支持 64 位 x64 Windows，当前架构为 " + $Architecture + "。")
}
$Artifact = "myautoapi-imagines-tool-v0.9.11-windows-amd64.exe"
$ExpectedSha256 = "13308366b50bfd51768b3548bdc2d2c85317c300124a674405ff1b72d704dc94"

$ToolCodexHome = if ([string]::IsNullOrWhiteSpace($env:CODEX_HOME)) { Join-Path $HOME ".codex" } else { $env:CODEX_HOME }
$InstalledReleasePath = Join-Path $ToolCodexHome "tools\myautoapi-imagines-tool\RELEASE"
$InstalledBinaryPath = Join-Path $ToolCodexHome "tools\myautoapi-imagines-tool\myautoapi-imagines-tool.exe"
$NeedsDownload = $true
$BinaryPath = $InstalledBinaryPath
$TemporaryRoot = $null
$DedicatedImageKey = $null

try {
    if ((Test-Path -LiteralPath $InstalledReleasePath -PathType Leaf) -and (Test-Path -LiteralPath $InstalledBinaryPath -PathType Leaf)) {
        $InstalledRelease = (Get-Content -LiteralPath $InstalledReleasePath -Raw).Trim()
        if ($InstalledRelease -eq $ReleaseRevision) {
            $InstalledSha256 = (Get-FileHash -LiteralPath $InstalledBinaryPath -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($InstalledSha256 -eq $ExpectedSha256) {
                Write-Output "中转站生图工具 $ReleaseRevision 已是最新版，无需下载，继续配置画图 Key。"
                $NeedsDownload = $false
            }
        }
    }

    if ($NeedsDownload) {
        $TemporaryRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("myautoapi-imagines-tool-" + [System.Guid]::NewGuid().ToString("N"))
        $BinaryPath = Join-Path $TemporaryRoot $Artifact
        New-Item -ItemType Directory -Path $TemporaryRoot | Out-Null
        Download-WithPercent -Uri "$ReleaseBase/$Artifact" -Destination $BinaryPath -Activity "正在下载中转站生图工具 V0.9.11"
        $ActualSha256 = (Get-FileHash -LiteralPath $BinaryPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($ActualSha256 -ne $ExpectedSha256) {
            throw "安装程序 SHA-256 校验不通过，已停止安装。"
        }
    }

    Write-Host "现在需要填写‘专门画图分组’的 Key。"
    Write-Host "请勿填写编程分组 Key；输入仅用于本机生图工具。"
    do {
        $DedicatedImageKey = Read-Host "请输入专门画图分组 Key"
        if ([string]::IsNullOrWhiteSpace($DedicatedImageKey)) {
            Write-Host "Key 不能为空，请重新输入。"
        }
    } while ([string]::IsNullOrWhiteSpace($DedicatedImageKey))

    $DedicatedImageKey | & $BinaryPath install --key-stdin @args
    if ($LASTEXITCODE -ne 0) {
        throw "安装程序返回退出码 $LASTEXITCODE。"
    }
}
catch {
    throw ("安装失败：" + $_.Exception.Message)
}
finally {
    $DedicatedImageKey = $null
    if ($null -ne $TemporaryRoot -and (Test-Path -LiteralPath $TemporaryRoot)) {
        Remove-Item -LiteralPath $TemporaryRoot -Recurse -Force
    }
}
