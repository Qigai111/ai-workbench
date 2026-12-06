[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('setup', 'sync', 'mcp', 'install-task', 'uninstall-task')]
    [string] $Action = 'setup',

    [Parameter(Position = 1)]
    [ValidateSet('mock', 'local')]
    [string] $Mode = 'local',

    [Parameter(Position = 2)]
    [string] $WorkbenchUrl,

    [string] $CodexExe,

    [int] $IntervalMinutes = 15,

    [switch] $Quiet,

    [switch] $SkipTask
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor ([Net.SecurityProtocolType]12288)
    } catch { }
} catch { }
if ($Action -ne 'mcp') {
    try {
        if (-not [Console]::IsOutputRedirected) {
            [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
        }
    } catch { }
}
$script:ReportPath = '/api/codex-connector/snapshots'
$script:TokenPattern = '^aiw_quota_[A-Za-z0-9_-]{43}$'
$script:SkillText = @'
---
name: aiw-codex-quota
description: Trigger a paired AI Workbench Codex quota sync interactively or from a Codex desktop scheduled task.
---

# AI Workbench Codex quota sync

Call the `sync_codex_quota` tool on the configured `aiw-codex-quota` MCP server once with an empty argument object. The local connector reads and uploads the snapshot directly.

Report only the receipt status and sample time, or the tool's short error. `stored` means Workbench accepted a new snapshot. `ignored` means the snapshot did not replace the displayed sample.

If the tool is unavailable or requires approval, report that and stop. Never ask for credentials, inspect account files or browser data, substitute shell or browser commands, make network requests yourself, or infer quota numbers.
'@

function Get-Property($Object, [string] $Name) {
    if ($null -eq $Object) { return $null }
    $property = $Object.PSObject.Properties[$Name]
    if ($null -ne $property) { return ,$property.Value }
    return $null
}

function Get-InstallDirectory {
    if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) { throw 'Windows LOCALAPPDATA is unavailable.' }
    return Join-Path $env:LOCALAPPDATA 'AI Workbench\Codex Quota'
}

function Get-SettingsPath([string] $SelectedMode) {
    return Join-Path (Get-InstallDirectory) "$SelectedMode.json"
}

function Get-TaskName([string] $SelectedMode) {
    if ($SelectedMode -eq 'local') { return 'AIWorkbenchCodexQuotaSync' }
    return "AIWorkbenchCodexQuotaSync-$SelectedMode"
}

function Get-DeviceId {
    $rawHost = if ($env:COMPUTERNAME) { $env:COMPUTERNAME } else { [Environment]::MachineName }
    $clean = ([string]$rawHost).ToLowerInvariant() -replace '[^a-z0-9._-]+', '-'
    $clean = $clean.Trim('-')
    if (-not $clean) { $clean = 'host' }
    $prefix = if ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT) { 'win' } else { 'unix' }
    $id = "$prefix-$clean"
    if ($id.Length -gt 64) { $id = $id.Substring(0, 64) }
    return $id
}

function Get-LongProp($Object, [string] $Name) {
    $val = Get-Property $Object $Name
    if ($null -eq $val) { return 0L }
    $parsed = 0L
    if ([long]::TryParse([string]$val, [Globalization.NumberStyles]::Integer, [Globalization.CultureInfo]::InvariantCulture, [ref]$parsed) -and $parsed -gt 0) {
        return $parsed
    }
    return 0L
}

function Get-CodexSessionUsage([int] $LookbackDays = 8) {
    $result = [System.Collections.Generic.List[object]]::new()
    try {
        $codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
        $searchRoots = @(@((Join-Path $codexHome 'sessions'), (Join-Path $codexHome 'archived_sessions')) | Where-Object { Test-Path -LiteralPath $_ -PathType Container })
        if ($searchRoots.Count -eq 0) { return @() }

        $utcNow = [DateTimeOffset]::UtcNow
        $mtimeCutoff = $utcNow.AddDays(-($LookbackDays + 1)).UtcDateTime
        $dateCutoff = $utcNow.AddHours(8).AddDays(-($LookbackDays - 1)).ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
        $agg = @{}
        $seenFileNames = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)

        foreach ($root in $searchRoots) {
            $files = @(Get-ChildItem -LiteralPath $root -Filter '*.jsonl' -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTimeUtc -ge $mtimeCutoff } | Sort-Object LastWriteTimeUtc -Descending)
            foreach ($file in $files) {
                if (-not $seenFileNames.Add($file.Name)) { continue }
                $currentModel = 'codex'
                $prevTotal = $null
                $stream = $null
                $reader = $null
                try {
                    $stream = [IO.FileStream]::new($file.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
                    $reader = [IO.StreamReader]::new($stream, [Text.Encoding]::UTF8, $true)
                    while ($null -ne ($line = $reader.ReadLine())) {
                        if ([string]::IsNullOrWhiteSpace($line)) { continue }
                        if (-not ($line.Contains('"token_count"') -or $line.Contains('"turn_context"') -or $line.Contains('"session_meta"'))) { continue }
                        try { $entry = ConvertFrom-Json -InputObject $line -ErrorAction Stop }
                        catch { continue }

                        $entryType = [string](Get-Property $entry 'type')
                        $payload = Get-Property $entry 'payload'
                        if ($null -eq $payload) { continue }

                        if ($entryType -eq 'turn_context' -or $entryType -eq 'session_meta') {
                            $m = Get-Property $payload 'model'
                            if ($m -is [string] -and -not [string]::IsNullOrWhiteSpace($m)) {
                                $cleanModel = $m.Trim()
                                if ($cleanModel.Length -gt 80) { $cleanModel = $cleanModel.Substring(0, 80) }
                                $currentModel = $cleanModel
                            }
                            continue
                        }

                        if ($entryType -ne 'event_msg' -or ([string](Get-Property $payload 'type')) -ne 'token_count') { continue }
                        $info = Get-Property $payload 'info'
                        if ($null -eq $info) { continue }

                        $infoModel = Get-Property $info 'model'
                        if ($infoModel -is [string] -and -not [string]::IsNullOrWhiteSpace($infoModel)) {
                            $cleanInfoModel = $infoModel.Trim()
                            if ($cleanInfoModel.Length -gt 80) { $cleanInfoModel = $cleanInfoModel.Substring(0, 80) }
                            $currentModel = $cleanInfoModel
                        }

                        $tot = Get-Property $info 'total_token_usage'
                        $last = Get-Property $info 'last_token_usage'
                        $lInput = 0L; $lCached = 0L; $lOutput = 0L; $lReasoning = 0L; $lTotal = 0L
                        if ($null -ne $last) {
                            $lInput = Get-LongProp $last 'input_tokens'
                            $lCached = Get-LongProp $last 'cached_input_tokens'
                            $lOutput = Get-LongProp $last 'output_tokens'
                            $lReasoning = Get-LongProp $last 'reasoning_output_tokens'
                            $lTotal = Get-LongProp $last 'total_tokens'
                            if ($lTotal -le 0) { $lTotal = $lInput + $lOutput }
                        }

                        $dInput = 0L; $dCached = 0L; $dOutput = 0L; $dReasoning = 0L; $dTotal = 0L

                        if ($null -ne $tot) {
                            $cInput = Get-LongProp $tot 'input_tokens'
                            $cCached = Get-LongProp $tot 'cached_input_tokens'
                            $cOutput = Get-LongProp $tot 'output_tokens'
                            $cReasoning = Get-LongProp $tot 'reasoning_output_tokens'
                            $cTotal = Get-LongProp $tot 'total_tokens'
                            if ($cTotal -le 0) { $cTotal = $cInput + $cOutput }

                            if ($null -eq $prevTotal) {
                                # First event in a file: prefer last_token_usage so resumed/forked sessions never double-count inherited totals.
                                if ($lTotal -gt 0) {
                                    $dInput = $lInput; $dCached = $lCached; $dOutput = $lOutput; $dReasoning = $lReasoning; $dTotal = $lTotal
                                } else {
                                    $dInput = $cInput; $dCached = $cCached; $dOutput = $cOutput; $dReasoning = $cReasoning; $dTotal = $cTotal
                                }
                            } elseif ($cTotal -eq $prevTotal.total -and $cInput -eq $prevTotal.input -and $cOutput -eq $prevTotal.output) {
                                continue
                            } elseif ($cTotal -gt $prevTotal.total) {
                                $dInput = [Math]::Max(0L, $cInput - $prevTotal.input)
                                $dCached = [Math]::Max(0L, $cCached - $prevTotal.cached)
                                $dOutput = [Math]::Max(0L, $cOutput - $prevTotal.output)
                                $dReasoning = [Math]::Max(0L, $cReasoning - $prevTotal.reasoning)
                                $dTotal = [Math]::Max(0L, $cTotal - $prevTotal.total)
                                if ($lTotal -gt 0 -and $dTotal -gt ($lTotal * 2) -and $dTotal -gt 2000000L) {
                                    $dInput = $lInput; $dCached = $lCached; $dOutput = $lOutput; $dReasoning = $lReasoning; $dTotal = $lTotal
                                }
                            } else {
                                if ($lTotal -gt 0) {
                                    $dInput = $lInput; $dCached = $lCached; $dOutput = $lOutput; $dReasoning = $lReasoning; $dTotal = $lTotal
                                } else {
                                    $prevTotal = @{ input = $cInput; cached = $cCached; output = $cOutput; reasoning = $cReasoning; total = $cTotal }
                                    continue
                                }
                            }
                            $prevTotal = @{ input = $cInput; cached = $cCached; output = $cOutput; reasoning = $cReasoning; total = $cTotal }
                        } elseif ($lTotal -gt 0) {
                            $dInput = $lInput; $dCached = $lCached; $dOutput = $lOutput; $dReasoning = $lReasoning; $dTotal = $lTotal
                        } else {
                            continue
                        }

                        if ($dTotal -le 0) { continue }

                        $tsRaw = Get-Property $entry 'timestamp'
                        $eventTime = [DateTimeOffset]::new($file.LastWriteTimeUtc, [TimeSpan]::Zero)
                        if ($tsRaw -is [string] -and -not [string]::IsNullOrWhiteSpace($tsRaw)) {
                            $parsedTs = [DateTimeOffset]::MinValue
                            if ([DateTimeOffset]::TryParse($tsRaw, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind, [ref]$parsedTs)) {
                                $eventTime = $parsedTs.ToUniversalTime()
                            }
                        }
                        $beijingDate = $eventTime.AddHours(8).ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
                        if ($beijingDate -lt $dateCutoff) { continue }

                        $key = "$beijingDate|$currentModel"
                        if (-not $agg.ContainsKey($key)) {
                            $agg[$key] = @{
                                date = $beijingDate
                                model = $currentModel
                                requests = 0L
                                inputTokens = 0L
                                cachedInputTokens = 0L
                                outputTokens = 0L
                                reasoningOutputTokens = 0L
                                totalTokens = 0L
                            }
                        }
                        $bucket = $agg[$key]
                        $bucket.requests += 1L
                        $bucket.inputTokens += $dInput
                        $bucket.cachedInputTokens += $dCached
                        $bucket.outputTokens += $dOutput
                        $bucket.reasoningOutputTokens += $dReasoning
                        $bucket.totalTokens += $dTotal
                    }
                } catch {
                    # Ignore unreadable or rotating session files so quota upload always succeeds.
                } finally {
                    if ($null -ne $reader) { $reader.Dispose() }
                    elseif ($null -ne $stream) { $stream.Dispose() }
                }
            }
        }

        foreach ($row in ($agg.Values | Sort-Object { $_.date }, { $_.model } -Descending | Select-Object -First 200)) {
            $result.Add($row)
        }
    } catch {
        return @()
    }
    return $result.ToArray()
}

function Register-CodexSyncTask([string] $SelectedMode, [string] $InstalledScript, [int] $Minutes) {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return $false }
    $clamped = [Math]::Max(5, [Math]::Min(120, $Minutes))
    $taskName = Get-TaskName $SelectedMode
    $psExe = [IO.Path]::Combine($env:WINDIR, 'System32\WindowsPowerShell\v1.0\powershell.exe')
    if (-not [IO.File]::Exists($psExe)) {
        $psExe = [IO.Path]::Combine($PSHOME, 'powershell.exe')
    }
    try { Unblock-File -LiteralPath $InstalledScript -ErrorAction SilentlyContinue } catch { }
    $workDir = [IO.Path]::GetDirectoryName($InstalledScript)
    $argStr = "-NoLogo -NoProfile -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File `"$InstalledScript`" -Action sync -Mode $SelectedMode -Quiet"

    $service = New-Object -ComObject 'Schedule.Service'
    $service.Connect()
    $rootFolder = $service.GetFolder('\')
    $taskDef = $service.NewTask(0)
    $taskDef.RegistrationInfo.Description = 'AI Workbench Codex quota and usage periodic sync'
    $taskDef.Principal.LogonType = 3
    $taskDef.Settings.Enabled = $true
    $taskDef.Settings.Hidden = $true
    $taskDef.Settings.DisallowStartIfOnBatteries = $false
    $taskDef.Settings.StopIfGoingOnBatteries = $false
    $taskDef.Settings.StartWhenAvailable = $true
    $taskDef.Settings.MultipleInstances = 2
    $taskDef.Settings.ExecutionTimeLimit = 'PT5M'

    $trigger = $taskDef.Triggers.Create(1)
    $trigger.StartBoundary = [DateTime]::Now.AddMinutes(1).ToString('yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
    $trigger.Enabled = $true
    $trigger.Repetition.Interval = "PT${clamped}M"
    $trigger.Repetition.StopAtDurationEnd = $false

    $action = $taskDef.Actions.Create(0)
    $action.Path = $psExe
    $action.Arguments = $argStr
    $action.WorkingDirectory = $workDir

    # 6 = TASK_CREATE_OR_UPDATE, 3 = TASK_LOGON_INTERACTIVE_TOKEN (no admin required)
    $null = $rootFolder.RegisterTaskDefinition($taskName, $taskDef, 6, $null, $null, 3)
    Write-Host "已注册 Windows 计划任务 '$taskName'（每 $clamped 分钟后台静默同步额度与用量）。" -ForegroundColor Green
    return $true
}

function Unregister-CodexSyncTask([string] $SelectedMode) {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { return }
    $taskName = Get-TaskName $SelectedMode
    try {
        $service = New-Object -ComObject 'Schedule.Service'
        $service.Connect()
        $service.GetFolder('\').DeleteTask($taskName, 0)
        Write-Host "已移除 Windows 计划任务 '$taskName'。"
    } catch { }
}

function Write-ConnectorFile([string] $Path, [string] $Text, [bool] $Bom) {
    $temporary = "$Path.$([Guid]::NewGuid().ToString('N')).tmp"
    try {
        [IO.File]::WriteAllText($temporary, $Text, [Text.UTF8Encoding]::new($Bom))
        if ([IO.File]::Exists($Path)) {
            [IO.File]::Replace($temporary, $Path, [System.Management.Automation.Language.NullString]::Value)
        } else { [IO.File]::Move($temporary, $Path) }
    } finally { Remove-Item -LiteralPath $temporary -Force -ErrorAction SilentlyContinue }
}

function Protect-FileAcl([string] $Path) {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
        [IO.File]::SetUnixFileMode($Path, [IO.UnixFileMode]::UserRead -bor [IO.UnixFileMode]::UserWrite -bor [IO.UnixFileMode]::UserExecute)
        return
    }
    $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    & icacls.exe $Path '/inheritance:r' '/grant:r' "*${identity}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Unable to restrict the connector directory to this Windows account.' }
}

function Get-CodexPath([string] $ExplicitPath) {
    if ($ExplicitPath) {
        $fileName = [IO.Path]::GetFileName($ExplicitPath).ToLowerInvariant()
        if (-not [IO.Path]::IsPathRooted($ExplicitPath) -or ($fileName -notin @('codex.exe', 'codex.cmd')) -or -not (Test-Path -LiteralPath $ExplicitPath -PathType Leaf)) {
            throw '请填写官方 codex.exe 或 codex.cmd 的完整路径。'
        }
        return $ExplicitPath
    }
    $exeCandidates = [System.Collections.Generic.List[string]]::new()
    $cmdCandidates = [System.Collections.Generic.List[string]]::new()
    $npmRoots = [System.Collections.Generic.List[string]]::new()
    foreach ($commandName in @('codex.exe', 'codex.cmd', 'codex')) {
        $command = Get-Command $commandName -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $command -or -not $command.Source) { continue }
        if ($command.Source.EndsWith('.exe', [StringComparison]::OrdinalIgnoreCase)) {
            $exeCandidates.Add($command.Source)
        } elseif ($command.Source.EndsWith('.cmd', [StringComparison]::OrdinalIgnoreCase)) {
            $cmdCandidates.Add($command.Source)
            $npmRoots.Add((Split-Path -LiteralPath $command.Source -Parent))
        } elseif ($command.Source.EndsWith('.ps1', [StringComparison]::OrdinalIgnoreCase)) {
            $parentDir = Split-Path -LiteralPath $command.Source -Parent
            $npmRoots.Add($parentDir)
            $siblingCmd = Join-Path $parentDir 'codex.cmd'
            if (Test-Path -LiteralPath $siblingCmd -PathType Leaf) { $cmdCandidates.Add($siblingCmd) }
        }
    }

    $userData = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
    $localData = $env:LOCALAPPDATA
    if ($localData) {
        $standalone = Join-Path $localData 'Programs\OpenAI\Codex\bin\codex.exe'
        if (Test-Path -LiteralPath $standalone -PathType Leaf) { $exeCandidates.Add($standalone) }
        foreach ($pattern in @(
            (Join-Path $localData 'OpenAI\Codex\bin\*\codex.exe'),
            (Join-Path $localData 'OpenAI\Codex\bin\codex.exe'),
            (Join-Path $userData 'packages\standalone\releases\*\bin\codex.exe')
        )) {
            Get-Item -Path $pattern -ErrorAction SilentlyContinue | ForEach-Object { $exeCandidates.Add($_.FullName) }
        }
    }

    $roamingData = $env:APPDATA
    if ($roamingData) {
        $defaultNpm = Join-Path $roamingData 'npm'
        $npmRoots.Add($defaultNpm)
        $npmCmd = Join-Path $defaultNpm 'codex.cmd'
        if (Test-Path -LiteralPath $npmCmd -PathType Leaf) { $cmdCandidates.Add($npmCmd) }
    }
    foreach ($npmRoot in $npmRoots | Select-Object -Unique) {
        if (-not $npmRoot) { continue }
        foreach ($pattern in @(
            (Join-Path $npmRoot 'node_modules\@openai\codex\vendor\*\codex\codex.exe'),
            (Join-Path $npmRoot 'node_modules\@openai\codex\node_modules\@openai\codex-*\vendor\*\codex\codex.exe'),
            (Join-Path $npmRoot 'node_modules\@openai\codex-*\vendor\*\codex\codex.exe')
        )) {
            Get-Item -Path $pattern -ErrorAction SilentlyContinue | ForEach-Object { $exeCandidates.Add($_.FullName) }
        }
    }

    $package = if (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue) { Get-AppxPackage -Name 'OpenAI.Codex' -ErrorAction SilentlyContinue | Select-Object -First 1 }
    if ($package -and $package.InstallLocation) {
        foreach ($relative in @('app\resources\codex.exe', 'resources\codex.exe')) {
            $candidate = Join-Path $package.InstallLocation $relative
            if (Test-Path -LiteralPath $candidate -PathType Leaf) { $exeCandidates.Add($candidate) }
        }
    }

    foreach ($candidate in (@($exeCandidates) + @($cmdCandidates)) | Select-Object -Unique) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
    }
    throw '找不到官方 Codex CLI。请在 Codex 官方文档安装 Windows CLI，然后重新运行此安装程序：https://developers.openai.com/codex/cli'
}

function Start-CodexAppServer([string] $CodexPath) {
    $start = [System.Diagnostics.ProcessStartInfo]::new()
    if ($CodexPath.EndsWith('.cmd', [StringComparison]::OrdinalIgnoreCase)) {
        $start.FileName = if ($env:ComSpec) { $env:ComSpec } else { 'cmd.exe' }
        $start.Arguments = "/d /s /c `"`"$CodexPath`" app-server --listen stdio://`""
    } else {
        $start.FileName = $CodexPath
        $start.Arguments = 'app-server --listen stdio://'
    }
    $start.WorkingDirectory = $HOME
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $start.StandardOutputEncoding = [Text.Encoding]::UTF8
    $start.EnvironmentVariables['HOME'] = $HOME
    $start.EnvironmentVariables['USERPROFILE'] = $HOME
    foreach ($name in @($start.EnvironmentVariables.Keys)) {
        if ($name -notmatch '^(path|home|userprofile|username|userdomain|userdnsdomain|computername|sessionname|appdata|localappdata|systemroot|windir|systemdrive|comspec|temp|tmp|public|programfiles(\(x86\))?|commonprogramfiles(\(x86\))?|programdata|homedrive|homepath|os|number_of_processors|processor_architecture|processor_identifier|processor_level|processor_revision|pathext|codex_home|https?_proxy|all_proxy|no_proxy|ssl_cert_(file|dir)|codex_ca_certificate)$') {
            $start.EnvironmentVariables.Remove($name)
        }
    }
    $process = [System.Diagnostics.Process]::new()
    $process.StartInfo = $start
    if (-not $process.Start()) { throw '无法启动官方 Codex App Server。' }
    $null = $process.BeginErrorReadLine()
    return $process
}

function Send-Rpc([System.Diagnostics.Process] $Process, [object] $Message) {
    $json = ConvertTo-Json -InputObject $Message -Compress -Depth 30
    $Process.StandardInput.WriteLine($json)
    $Process.StandardInput.Flush()
}

function Read-Rpc([System.Diagnostics.Process] $Process, [int] $ExpectedId, [DateTime] $Deadline) {
    while ([DateTime]::UtcNow -lt $deadline) {
        if ($Process.HasExited) { throw '官方 Codex App Server 提前退出；请确认 Codex 已登录且没有使用 API Key。' }
        $read = $Process.StandardOutput.ReadLineAsync()
        $remaining = [int][Math]::Max(1, ($deadline - [DateTime]::UtcNow).TotalMilliseconds)
        if (-not $read.Wait($remaining)) { throw '读取 Codex 官方额度超时；请检查网络和登录状态。' }
        $line = $read.GetAwaiter().GetResult()
        if ($null -eq $line) { throw '官方 Codex App Server 已关闭。' }
        try { $response = ConvertFrom-Json -InputObject $line -ErrorAction Stop }
        catch { continue }
        if ($null -ne (Get-Property $response 'method')) { continue }
        if ((Get-Property $response 'id') -ne $ExpectedId) { continue }
        if ($null -ne (Get-Property $response 'error')) { throw "官方 Codex 接口拒绝读取账户或额度（请求 $ExpectedId）；请确认已用 ChatGPT 登录。" }
        return Get-Property $response 'result'
    }
    throw '读取 Codex 官方额度超时；请检查网络和登录状态。'
}

function Get-WorkbenchOrigin([string] $SiteUrl) {
    $uri = $null
    if (-not [Uri]::TryCreate($SiteUrl, [UriKind]::Absolute, [ref]$uri) -or $uri.UserInfo -or $uri.Query -or $uri.Fragment -or $uri.AbsolutePath -ne '/') {
        throw '请填写 Workbench 根地址，不要加 /login 或其他路径。'
    }
    if ($uri.Scheme -ne 'https' -and -not ($uri.Scheme -eq 'http' -and $uri.Host -in @('localhost', '127.0.0.1', '[::1]'))) {
        throw '请使用 Workbench 的 HTTPS 地址或这台电脑上的 SSH 隧道地址。'
    }
    return $uri.GetLeftPart([UriPartial]::Authority)
}

function Test-WorkbenchConnection([string] $Origin) {
    try {
        $health = Invoke-RestMethod -UseBasicParsing -Uri ($Origin + '/api/health') -TimeoutSec 8 -MaximumRedirection 0
        if ($health.status -eq 'ok' -and $health.service -eq 'ai-workbench') { return }
    } catch { }
    throw '这台电脑无法连接 Workbench。请先用本机浏览器打开该地址，使用 SSH 隧道时请保持连接。'
}

function Get-OfficialQuota([string] $CodexPath, [string] $ExpectedFingerprint, [string] $HmacKey) {
    $process = Start-CodexAppServer $CodexPath
    $deadline = [DateTime]::UtcNow.AddSeconds(20)
    try {
        Send-Rpc $process @{ id = 1; method = 'initialize'; params = @{ clientInfo = @{ name = 'ai_workbench_local_quota'; title = 'AI Workbench'; version = '0.1.0' } } }
        $null = Read-Rpc $process 1 $deadline
        Send-Rpc $process @{ method = 'initialized'; params = @{} }
        Send-Rpc $process @{ id = 2; method = 'account/read'; params = @{ refreshToken = $false } }
        $accountResult = Read-Rpc $process 2 $deadline
        $account = Get-Property $accountResult 'account'
        if ((Get-Property $account 'type') -ne 'chatgpt') { throw '官方 Codex CLI 未识别到 ChatGPT 登录。请先在官方 Codex CLI 使用 ChatGPT 账户登录。' }
        $plan = Get-Property $account 'planType'
        if ($null -eq $plan -or ([string]$plan).ToLowerInvariant() -ne 'plus') { throw '本试点目前仅支持个人 ChatGPT Plus。' }
        $email = Get-Property $account 'email'
        if (-not ($email -is [string]) -or [string]::IsNullOrWhiteSpace($email)) { throw 'Codex 官方接口未返回用于本机账户绑定的标识。' }
        $hmac = [System.Security.Cryptography.HMACSHA256]::new([Text.Encoding]::UTF8.GetBytes($HmacKey))
        try {
            $digest = $hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes($email.Trim().ToLowerInvariant()))
            $fingerprint = [BitConverter]::ToString($digest).Replace('-', '').ToLowerInvariant()
        } finally { $hmac.Dispose() }
        if ($ExpectedFingerprint -and $ExpectedFingerprint -ne $fingerprint) { throw '当前登录的 Codex 账户与配对账户不同。请换回原账户或在 Workbench 重新配对。' }

        Send-Rpc $process @{ id = 3; method = 'account/rateLimits/read'; params = @{} }
        $quotaResult = Read-Rpc $process 3 $deadline
        return @{ quota = Convert-OfficialQuota $quotaResult; fingerprint = $fingerprint; sampledAt = [DateTimeOffset]::UtcNow }
    } finally {
        try {
            if (-not $process.HasExited) {
                try { $process.StandardInput.Close() } catch { }
                if (-not $process.WaitForExit(1000)) {
                    if ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT -and (Get-Command taskkill.exe -ErrorAction SilentlyContinue)) {
                        $killStart = [System.Diagnostics.ProcessStartInfo]::new()
                        $killStart.FileName = 'taskkill.exe'
                        $killStart.Arguments = "/PID $($process.Id) /T /F"
                        $killStart.UseShellExecute = $false
                        $killStart.CreateNoWindow = $true
                        $killStart.RedirectStandardOutput = $true
                        $killStart.RedirectStandardError = $true
                        $killProcess = [System.Diagnostics.Process]::Start($killStart)
                        if ($killProcess) {
                            try { $null = $killProcess.WaitForExit(3000) } finally { $killProcess.Dispose() }
                        }
                    } else {
                        try { $process.Kill($true) } catch { $process.Kill() }
                    }
                    $null = $process.WaitForExit(3000)
                }
            }
        } catch { }
        $process.Dispose()
    }
}

function Convert-QuotaWindow($Window) {
    if ($null -eq $Window) { return $null }
    $used = Get-Property $Window 'usedPercent'
    $duration = Get-Property $Window 'windowDurationMins'
    $reset = Get-Property $Window 'resetsAt'
    $usedValue = $null
    if ($null -ne $used) {
        $number = 0.0
        if ([double]::TryParse([string]$used, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$number) -and $number -ge 0 -and $number -le 100) { $usedValue = $number }
    }
    $durationValue = $null
    $long = 0L
    if ($null -ne $duration -and [long]::TryParse([string]$duration, [ref]$long) -and $long -gt 0 -and $long -le 525600) { $durationValue = $long }
    $resetValue = $null
    $seconds = 0L
    if ($null -ne $reset -and [long]::TryParse([string]$reset, [ref]$seconds) -and $seconds -gt 0) {
        try { $resetValue = [DateTimeOffset]::FromUnixTimeSeconds($seconds).UtcDateTime.ToString('yyyy-MM-ddTHH:mm:ss.fffZ') } catch { }
    }
    if ($null -eq $usedValue -and $null -eq $resetValue) { return $null }
    return @{ usedPercent = $usedValue; durationMinutes = $durationValue; resetAt = $resetValue }
}

function Convert-OfficialQuota($Result) {
    $buckets = [ordered]@{}
    $legacy = Get-Property $Result 'rateLimits'
    if ($legacy) {
        $id = Get-Property $legacy 'limitId'
        if (-not $id) { $id = 'codex' }
        $buckets[[string]$id] = $legacy
    }
    $grouped = Get-Property $Result 'rateLimitsByLimitId'
    if ($grouped) {
        foreach ($entry in $grouped.PSObject.Properties) {
            $bucket = $entry.Value
            $id = Get-Property $bucket 'limitId'
            if (-not $id) { $id = $entry.Name }
            $buckets[[string]$id] = $bucket
        }
    }
    if ($buckets.Count -eq 0) { throw '官方 Codex 接口未返回额度窗口。' }
    $limits = [System.Collections.Generic.List[object]]::new()
    foreach ($key in $buckets.Keys) {
        if ($key -notmatch '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$') { continue }
        $bucket = $buckets[$key]
        $primary = Convert-QuotaWindow (Get-Property $bucket 'primary')
        $secondary = Convert-QuotaWindow (Get-Property $bucket 'secondary')
        if ($primary -or $secondary) { $limits.Add(@{ id = $key; primary = $primary; secondary = $secondary }) }
    }
    $main = $buckets['codex']
    $credits = Get-Property $main 'credits'
    if (-not $credits) { $credits = Get-Property $legacy 'credits' }
    $creditValue = $null
    if ($credits) {
        $balance = Get-Property $credits 'balance'
        if ($balance -isnot [string] -or $balance -notmatch '^-?\d+(\.\d+)?$' -or $balance.Length -gt 40) { $balance = $null }
        $unlimited = Get-Property $credits 'unlimited'
        if ($unlimited -isnot [bool]) { $unlimited = $null }
        if ($null -ne $balance -or $unlimited -eq $true) { $creditValue = @{ balance = $balance; unlimited = $unlimited } }
    }
    return @{ plan = 'plus'; limits = @($limits.ToArray() | Select-Object -First 16); credits = $creditValue }
}

function Get-Configuration([string] $SelectedMode) {
    $path = Get-SettingsPath $SelectedMode
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "本机尚未配置 $SelectedMode 模式，请先在 Workbench 下载并运行安装程序。" }
    try { $config = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($path)) -ErrorAction Stop }
    catch { throw '本机配对配置无法读取；请重新运行 Workbench 上的安装步骤。' }
    if ((Get-Property $config 'mode') -ne $SelectedMode) { throw '本机配对模式与 MCP 配置不符。' }
    if ((Get-Property $config 'tokenProtected') -notmatch '^.+$') { throw '本机上传密钥缺失；请重新配对。' }
    if ($SelectedMode -eq 'local' -and ($config.bindingKey -notmatch '^[A-Za-z0-9_-]{43}$' -or $config.fingerprint -notmatch '^[a-f0-9]{64}$')) {
        throw '本机账户绑定缺失，请重新配对。'
    }
    return $config
}

function Get-PlainToken($Config) {
    try { $secure = ConvertTo-SecureString ([string]$Config.tokenProtected) -ErrorAction Stop }
    catch { throw '无法解锁本机上传密钥；请用配置此电脑的 Windows 用户运行 Codex。' }
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer); $secure.Dispose() }
    if ($token -notmatch $script:TokenPattern) { throw '本机上传密钥格式错误；请在 Workbench 重新生成。' }
    return $token
}

function Send-Snapshot([string] $SelectedMode, $Config, [string] $Token, $VerifiedSample = $null) {
    $now = [DateTimeOffset]::UtcNow
    if ($SelectedMode -eq 'mock') {
        $quota = @{ plan = 'plus'; limits = @(@{
            id = 'codex'
            primary = @{ usedPercent = 24; durationMinutes = 300; resetAt = $now.AddHours(2).ToString('yyyy-MM-ddTHH:mm:ss.fffZ') }
            secondary = @{ usedPercent = 42; durationMinutes = 10080; resetAt = $now.AddDays(3).ToString('yyyy-MM-ddTHH:mm:ss.fffZ') }
        }); credits = $null }
    } else {
        $sample = $VerifiedSample
        if ($null -eq $sample) { $sample = Get-OfficialQuota ([string]$Config.codexPath) ([string]$Config.fingerprint) ([string]$Config.bindingKey) }
        $quota = $sample.quota
        $now = $sample.sampledAt
    }
    $payloadObj = @{
        version = 1
        mode = $SelectedMode
        eventId = [Guid]::NewGuid().ToString()
        sampledAt = $now.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
        quota = $quota
    }
    if ($SelectedMode -eq 'local') {
        $payloadObj.deviceId = Get-DeviceId
        $usageRows = @(Get-CodexSessionUsage 8)
        if ($usageRows.Count -gt 0) {
            $payloadObj.usage = $usageRows
        }
    }
    $body = ConvertTo-Json -InputObject $payloadObj -Compress -Depth 16
    $uri = (Get-WorkbenchOrigin $Config.origin) + $script:ReportPath
    $headers = @{ Authorization = "Bearer $Token" }
    $bodyBytes = [Text.Encoding]::UTF8.GetBytes($body)
    try {
        $receipt = Invoke-RestMethod -UseBasicParsing -Method Post -Uri $uri -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $bodyBytes -TimeoutSec 15 -MaximumRedirection 0 -ErrorAction Stop
        $receiptStatus = Get-Property $receipt 'status'
        if ($receiptStatus -notin @('stored', 'ignored')) { throw 'Workbench 返回了无法识别的收件状态。' }
        return @{ status = $receiptStatus; sampledAt = $now.ToString('yyyy-MM-ddTHH:mm:ss.fffZ') }
    } catch {
        $status = 0
        try { $status = [int]$_.Exception.Response.StatusCode } catch { }
        if ($status -eq 401) { throw 'Workbench 拒绝了上传密钥。请检查是否已撤销或重新生成密钥。' }
        if ($status -eq 400) { throw 'Workbench 拒绝了快照。请检查电脑时间和同步模式。' }
        if ($status -eq 404) { throw '找不到 Workbench 上传接口。请检查服务器地址和试点是否启用。' }
        if ($status -ge 300 -and $status -lt 400) { throw 'Workbench 重定向了上传请求。请通过 HTTPS 或保持本机 SSH 隧道，并检查服务器地址。' }
        throw '无法上传 Codex 额度。请检查网络、Workbench 地址或上报授权后重试。'
    }
}

function Invoke-Sync([string] $SelectedMode) {
    $config = Get-Configuration $SelectedMode
    $token = Get-PlainToken $config
    try { return Send-Snapshot $SelectedMode $config $token }
    finally { $token = $null }
}

function Test-McpEntry([string] $CodexPath, [string] $ShellPath, [string[]] $LaunchArgs) {
    $entries = & $CodexPath mcp list --json | Out-String
    if ($LASTEXITCODE -ne 0) { throw '无法读取本机 Codex MCP 配置。请检查 Codex CLI 是否正常。' }
    try { $servers = ConvertFrom-Json -InputObject $entries -ErrorAction Stop }
    catch { throw '无法识别 Codex MCP 配置。请更新官方 Codex CLI 后重试。' }
    $current = @($servers | Where-Object { $_.name -eq 'aiw-codex-quota' })
    if ($current.Count -eq 0) { return $false }
    $transport = $current[0].transport
    if ($current.Count -ne 1 -or $transport.type -ne 'stdio' -or $transport.command -ne $ShellPath -or ($transport.args -join "`0") -cne ($LaunchArgs -join "`0")) {
        throw 'Codex 中已有不同配置的 aiw-codex-quota。请先在 Codex 设置中核对同名服务和同步模式，再运行配置程序。'
    }
    if ($current[0].enabled -eq $false) { throw '请先在 Codex 设置中启用 aiw-codex-quota。' }
    $detailJson = & $CodexPath mcp get aiw-codex-quota --json | Out-String
    if ($LASTEXITCODE -ne 0) { throw '无法验证已注册的 Codex MCP。请检查本机 Codex 配置。' }
    $detail = ConvertFrom-Json -InputObject $detailJson
    if ($detail.disabled_tools -contains 'sync_codex_quota' -or ($null -ne $detail.enabled_tools -and $detail.enabled_tools -notcontains 'sync_codex_quota')) {
        throw '当前 Codex 配置已禁用 sync_codex_quota。请在 Codex 中核对该工具的设置。'
    }
    return $true
}

function Setup-Connector([string] $SelectedMode, [string] $SiteUrl) {
    $origin = Get-WorkbenchOrigin $SiteUrl
    Test-WorkbenchConnection $origin
    $installDirectory = Get-InstallDirectory
    $installedScript = Join-Path $installDirectory 'ai-workbench-codex-quota.ps1'

    # If this computer is already paired for the same Workbench URL, upgrade in place without re-entering a token.
    $existingPath = Get-SettingsPath $SelectedMode
    if (Test-Path -LiteralPath $existingPath -PathType Leaf) {
        $existingOrigin = $null
        try {
            $existingConfig = Get-Configuration $SelectedMode
            $existingOrigin = [string](Get-Property $existingConfig 'origin')
        } catch { }
        if ($existingOrigin -eq $origin) {
            try {
                if ([IO.Path]::GetFullPath($PSCommandPath) -ne [IO.Path]::GetFullPath($installedScript)) {
                    Write-ConnectorFile $installedScript ([IO.File]::ReadAllText($PSCommandPath)) $true
                }
                $receipt = Invoke-Sync $SelectedMode
                $taskRegistered = $false
                if (-not $SkipTask -and $SelectedMode -eq 'local' -and [Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT) {
                    try {
                        $taskRegistered = Register-CodexSyncTask $SelectedMode $installedScript $IntervalMinutes
                    } catch {
                        Write-Warning "自动注册 Windows 计划任务失败（不影响本次同步）：$($_.Exception.Message)"
                    }
                }
                $msg = if ($taskRegistered) { '检测到本机已配对，已自动更新脚本、注册 15 分钟定时任务并完成同步（免重配密钥）' } else { '检测到本机已配对，已自动更新脚本并完成同步（免重配密钥）' }
                Write-Host "${msg}。上传回执 $($receipt | ConvertTo-Json -Compress)" -ForegroundColor Green
                return
            } catch {
                Write-Warning "本机已有配对但自动同步未通过（$($_.Exception.Message)），将转为重新配对。"
            }
        }
    }

    $codexPath = Get-CodexPath $CodexExe
    $skillDirectory = Join-Path $HOME '.agents\skills\aiw-codex-quota'
    $skillPath = Join-Path $skillDirectory 'SKILL.md'
    $shellName = if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { 'pwsh' }
        elseif ($PSVersionTable.PSEdition -eq 'Core') { 'pwsh.exe' } else { 'powershell.exe' }
    $shell = Join-Path $PSHOME $shellName
    $launchArgs = @('-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', $installedScript, '-Action', 'mcp', '-Mode', $SelectedMode)
    $null = Test-McpEntry $codexPath $shell $launchArgs

    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    $randomBytes = New-Object byte[] 32
    try { $random.GetBytes($randomBytes) }
    finally { $random.Dispose() }
    $bindingKey = [Convert]::ToBase64String($randomBytes).TrimEnd([char]'=').Replace('+', '-').Replace('/', '_')
    $fingerprint = ''
    $verified = $null
    if ($SelectedMode -eq 'local') {
        Write-Host '正在使用官方 Codex App Server 验证 Plus 登录和读取额度…'
        $verified = Get-OfficialQuota $codexPath '' $bindingKey
        $fingerprint = $verified.fingerprint
    }

    Write-Host "额度快照将上传至 $origin"
    $secureInput = Read-Host '请粘贴该 Workbench 的上传密钥（输入隐藏）' -AsSecureString
    $protectedToken = ConvertFrom-SecureString $secureInput
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureInput)
    try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer); $secureInput.Dispose() }
    if ($token -notmatch $script:TokenPattern) { $token = $null; throw '上传密钥格式无效。请从 Workbench 重新生成并复制完整密钥。' }

    $settings = @{
        version = 1
        mode = $SelectedMode
        origin = $origin
        tokenProtected = $protectedToken
        fingerprint = $fingerprint
        bindingKey = $bindingKey
        codexPath = $codexPath
    }
    # Verify the key and mode before saving a pairing or changing Codex configuration.
    $receipt = Send-Snapshot $SelectedMode ([pscustomobject]$settings) $token $verified
    $token = $null
    $null = New-Item -ItemType Directory -Path $installDirectory -Force
    Protect-FileAcl $installDirectory
    $lockPath = Join-Path $installDirectory 'setup.lock'
    try { $lock = [IO.File]::Open($lockPath, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
    catch { throw '无法锁定本机配对目录。请确认当前用户有写权限，并在其他配置窗口完成后重试。' }
    try {
        $registered = Test-McpEntry $codexPath $shell $launchArgs
        if ([IO.Path]::GetFullPath($PSCommandPath) -ne [IO.Path]::GetFullPath($installedScript)) {
            Write-ConnectorFile $installedScript ([IO.File]::ReadAllText($PSCommandPath)) $true
        }
        if (-not $registered) {
            & $codexPath mcp add aiw-codex-quota '--' $shell @launchArgs | Out-Null
            if ($LASTEXITCODE -ne 0 -or -not (Test-McpEntry $codexPath $shell $launchArgs)) {
                throw '快照已接收，本机 MCP 注册失败。检查 Codex 配置后可重新运行安装程序。'
            }
        }
        $null = New-Item -ItemType Directory -Path $skillDirectory -Force
        if (-not [IO.File]::Exists($skillPath)) { Write-ConnectorFile $skillPath ($script:SkillText.Trim() + "`r`n") $false }
        elseif ([IO.File]::ReadAllText($skillPath).Replace("`r`n", "`n").Trim() -cne $script:SkillText.Replace("`r`n", "`n").Trim()) {
            Write-Host "已保留现有 Skill。请确认 $skillPath 调用 sync_codex_quota。"
        }
        Write-ConnectorFile (Get-SettingsPath $SelectedMode) ($settings | ConvertTo-Json -Compress) $false
    } finally { $lock.Dispose() }
    if (-not $SkipTask -and $SelectedMode -eq 'local' -and [Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT) {
        try {
            $null = Register-CodexSyncTask $SelectedMode $installedScript $IntervalMinutes
        } catch {
            Write-Warning "自动注册 Windows 计划任务失败（不影响已保存的配对）：$($_.Exception.Message)"
        }
    }
    Write-Host "配置完成。上传回执 $($receipt | ConvertTo-Json -Compress)" -ForegroundColor Green
    Write-Host '请刷新爱之家网页查看最新额度与用量；后续由 Windows 计划任务后台自动刷新，无需手动触发。'
}

function Install-TaskAndSync([string] $SelectedMode) {
    $null = Get-Configuration $SelectedMode
    $installDirectory = Get-InstallDirectory
    $installedScript = Join-Path $installDirectory 'ai-workbench-codex-quota.ps1'
    if ([IO.Path]::GetFullPath($PSCommandPath) -ne [IO.Path]::GetFullPath($installedScript)) {
        Write-ConnectorFile $installedScript ([IO.File]::ReadAllText($PSCommandPath)) $true
    }
    $taskRegistered = $false
    try {
        $taskRegistered = Register-CodexSyncTask $SelectedMode $installedScript $IntervalMinutes
    } catch {
        Write-Warning "自动注册 Windows 计划任务失败（仍会继续本次同步）：$($_.Exception.Message)"
    }
    $receipt = Invoke-Sync $SelectedMode
    $statusText = if ($taskRegistered) { '已完成升级、注册定时任务并同步' } else { '已更新脚本并完成本次同步' }
    Write-Host "${statusText}。上传回执 $($receipt | ConvertTo-Json -Compress)" -ForegroundColor Green
}

function Start-Mcp([string] $SelectedMode) {
    $utf8 = [Text.UTF8Encoding]::new($false)
    $reader = [IO.StreamReader]::new([Console]::OpenStandardInput(), $utf8, $true)
    $writer = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), $utf8)
    $writer.NewLine = "`n"
    $writer.AutoFlush = $true
    $supportedVersions = @('2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05')
    try {
        while ($null -ne ($line = $reader.ReadLine())) {
            if ([string]::IsNullOrWhiteSpace($line)) { continue }
            try { $request = ConvertFrom-Json -InputObject $line -ErrorAction Stop }
            catch { continue }
            $id = Get-Property $request 'id'
            $method = [string](Get-Property $request 'method')
            if ($null -eq $id) { continue }
            $response = $null
            $errorResponse = $null
            switch ($method) {
                'initialize' {
                    $params = Get-Property $request 'params'
                    $requestedVersion = [string](Get-Property $params 'protocolVersion')
                    $negotiatedVersion = if ($requestedVersion -and ($supportedVersions -contains $requestedVersion)) { $requestedVersion } else { '2025-06-18' }
                    $response = @{ protocolVersion = $negotiatedVersion; capabilities = @{ tools = @{ listChanged = $false } }; serverInfo = @{ name = 'ai-workbench-codex-quota'; version = '0.1.0' } }
                }
                'ping' { $response = @{} }
                'tools/list' {
                    $response = @{ tools = @(@{ name = 'sync_codex_quota'; description = '读取配对的 Codex Plus 额度并直接上传到 Workbench。仅返回上传状态和采样时间。'; inputSchema = @{ type = 'object'; properties = @{}; additionalProperties = $false }; annotations = @{ readOnlyHint = $false; destructiveHint = $false; openWorldHint = $true } }) }
                }
                'tools/call' {
                    $params = Get-Property $request 'params'
                    $toolArguments = Get-Property $params 'arguments'
                    if ((Get-Property $params 'name') -ne 'sync_codex_quota' -or ($null -ne $toolArguments -and ($toolArguments -isnot [pscustomobject] -or @($toolArguments.PSObject.Properties).Count -ne 0))) {
                        $response = @{ content = @(@{ type = 'text'; text = '仅支持无参数调用 sync_codex_quota。' }); isError = $true }
                    } else {
                        try {
                            $receipt = Invoke-Sync $SelectedMode | ConvertTo-Json -Compress
                            $response = @{ content = @(@{ type = 'text'; text = $receipt }); isError = $false }
                        } catch {
                            $response = @{ content = @(@{ type = 'text'; text = $_.Exception.Message }); isError = $true }
                        }
                    }
                }
                default {
                    $errorResponse = @{ jsonrpc = '2.0'; id = $id; error = @{ code = -32601; message = 'Method not found' } }
                }
            }
            if ($null -ne $errorResponse) {
                $writer.WriteLine(($errorResponse | ConvertTo-Json -Compress -Depth 30))
            } else {
                $writer.WriteLine((@{ jsonrpc = '2.0'; id = $id; result = $response } | ConvertTo-Json -Compress -Depth 30))
            }
        }
    } finally {
        try { $writer.Flush() } catch { }
    }
}

try {
    switch ($Action) {
        'setup' { Setup-Connector $Mode $WorkbenchUrl }
        'sync' {
            try {
                $receipt = Invoke-Sync $Mode | ConvertTo-Json -Compress
                if (-not $Quiet) { Write-Host $receipt }
            } catch {
                if ($Quiet) { exit 0 }
                throw
            }
        }
        'install-task' { Install-TaskAndSync $Mode }
        'uninstall-task' { Unregister-CodexSyncTask $Mode }
        'mcp' { Start-Mcp $Mode }
    }
} catch {
    if ($Action -eq 'mcp') {
        try {
            $errWriter = [IO.StreamWriter]::new([Console]::OpenStandardError(), [Text.UTF8Encoding]::new($false))
            $errWriter.AutoFlush = $true
            $errWriter.WriteLine($_.Exception.Message)
        } catch { }
        exit 1
    }
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
}
