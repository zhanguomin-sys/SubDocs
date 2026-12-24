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

$ReleaseRevision = "V0.15.0"
$ReleaseBase = "https://docs.myautoapi.com/install/myautoapi-imagines-tool/releases/v0.15.0"
$Architecture = if ([string]::IsNullOrWhiteSpace($env:PROCESSOR_ARCHITEW6432)) {
    $env:PROCESSOR_ARCHITECTURE
} else {
    $env:PROCESSOR_ARCHITEW6432
}

if ($Architecture.ToUpperInvariant() -ne "AMD64") {
    throw ("安装失败：V0.15.0 仅支持 64 位 x64 Windows，当前架构为 " + $Architecture + "。")
}
$Artifact = "myautoapi-imagines-tool-v0.15.0-windows-amd64.exe"
$ExpectedSha256 = "1119da3e4c4b28f0e864e8d9504d637a10eccdf8920209b9319cc70edbc4499f"

$ToolCodexHome = if ([string]::IsNullOrWhiteSpace($env:CODEX_HOME)) { Join-Path $HOME ".codex" } else { $env:CODEX_HOME }
$InstalledReleasePath = Join-Path $ToolCodexHome "tools\myautoapi-imagines-tool\RELEASE"
$InstalledBinaryPath = Join-Path $ToolCodexHome "tools\myautoapi-imagines-tool\myautoapi-imagines-tool.exe"
$NeedsDownload = $true
$BinaryPath = $InstalledBinaryPath
$TemporaryRoot = $null
$DedicatedImageKey = $null
$PreviousOutputEncoding = $OutputEncoding

try {
    # Windows PowerShell 5.1 defaults to ASCII for native pipeline input.
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    if ((Test-Path -LiteralPath $InstalledReleasePath -PathType Leaf) -and (Test-Path -LiteralPath $InstalledBinaryPath -PathType Leaf)) {
        $InstalledRelease = ([string](Get-Content -LiteralPath $InstalledReleasePath -Raw)).Trim()
        if ($InstalledRelease -eq $ReleaseRevision) {
            $InstalledSha256 = (Get-FileHash -LiteralPath $InstalledBinaryPath -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($InstalledSha256 -eq $ExpectedSha256) {
                Write-Output "中转站生图工具 $ReleaseRevision 已是最新版，无需下载，正在核对安装文件。"
                $NeedsDownload = $false
            }
        }
    }

    if ($NeedsDownload) {
        $TemporaryRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("myautoapi-imagines-tool-" + [System.Guid]::NewGuid().ToString("N"))
        $BinaryPath = Join-Path $TemporaryRoot $Artifact
        New-Item -ItemType Directory -Path $TemporaryRoot | Out-Null
        Download-WithPercent -Uri "$ReleaseBase/$Artifact" -Destination $BinaryPath -Activity "正在下载中转站生图工具 V0.15.0"
        $ActualSha256 = (Get-FileHash -LiteralPath $BinaryPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($ActualSha256 -ne $ExpectedSha256) {
            throw "安装程序 SHA-256 校验不通过，已停止安装。"
        }
    }

    # Only the native installer reads the saved credential. A shared legacy
    # configuration must not silently switch to an old dedicated credential.
    $ToolDirectory = Split-Path -Parent $InstalledBinaryPath
    $SourceMarker = Join-Path $ToolDirectory "key-source"
    $SavedPath = Join-Path $ToolDirectory "api-key"
    $CanKeep = $false
    if (Test-Path -LiteralPath $SavedPath -PathType Leaf) {
        $SavedFile = Get-Item -LiteralPath $SavedPath -Force
        $CanKeep = $SavedFile.Length -gt 0 -and -not ($SavedFile.Attributes -band [IO.FileAttributes]::ReparsePoint)
    }
    if (Test-Path -LiteralPath $SourceMarker) {
        $SourceFile = Get-Item -LiteralPath $SourceMarker -Force
        $CanKeep = $CanKeep -and -not $SourceFile.PSIsContainer -and
            -not ($SourceFile.Attributes -band [IO.FileAttributes]::ReparsePoint) -and
            ([IO.File]::ReadAllText($SourceMarker).Trim() -ceq "dedicated-image-key")
    }

    if ($CanKeep) {
        Write-Host "已保存专门画图分组 Key。直接回车保留原 Key，粘贴新 Key 可替换。"
    } else {
        Write-Host "现在需要填写专门画图分组的 Key。"
    }
    Write-Host "请勿填写编程分组 Key。输入仅用于本机生图工具。"
    do {
        if ([Console]::IsInputRedirected) {
            # Read exactly one line. Read-Host -AsSecureString needs a console.
            Write-Host "请输入专门画图分组 Key"
            $DedicatedImageKey = [Console]::ReadLine()
            if ($null -eq $DedicatedImageKey) {
                throw "未收到专门画图分组 Key，已停止安装。"
            }
        } else {
            $MaskedInput = Read-Host "请输入专门画图分组 Key（输入时隐藏）" -AsSecureString
            try {
                $DedicatedImageKey = [Net.NetworkCredential]::new("", $MaskedInput).Password
            } finally {
                $MaskedInput.Dispose()
            }
        }
        if ($CanKeep -and $DedicatedImageKey.Length -eq 0) {
            break
        }
        if ([string]::IsNullOrWhiteSpace($DedicatedImageKey)) {
            Write-Host "Key 不能为空，请重新输入。"
        }
    } while ([string]::IsNullOrWhiteSpace($DedicatedImageKey))

    if ($CanKeep -and $DedicatedImageKey.Length -eq 0) {
        & $BinaryPath install --keep-key
    } else {
        $DedicatedImageKey | & $BinaryPath install --key-stdin
    }
    if ($LASTEXITCODE -ne 0) {
        throw "安装程序返回退出码 $LASTEXITCODE。"
    }
}
catch {
    throw ("安装失败：" + $_.Exception.Message)
}
finally {
    $OutputEncoding = $PreviousOutputEncoding
    $DedicatedImageKey = $null
    if ($null -ne $TemporaryRoot -and (Test-Path -LiteralPath $TemporaryRoot)) {
        Remove-Item -LiteralPath $TemporaryRoot -Recurse -Force
    }
}
