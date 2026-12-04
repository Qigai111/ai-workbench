param(
  [ValidateSet('setup', 'sync', 'set-url', 'install-task', 'uninstall-task', 'status')]
  [string]$Action = 'sync',
  [string]$WorkbenchUrl = '',
  [string]$DeviceId = '',
  [int]$IntervalMinutes = 10,
  [switch]$Quiet,
  [switch]$SkipTask
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
$SelfScript = if ($PSCommandPath) { $PSCommandPath } else { Join-Path $ScriptDir 'sync-win.ps1' }
$SyncScript = Join-Path $ScriptDir 'sync.mjs'
$TaskName = 'AIWorkbenchAgyQuotaSync'
Unblock-File -LiteralPath $SelfScript -ErrorAction SilentlyContinue

function Find-CompatibleNode {
  $candidates = New-Object System.Collections.Generic.List[string]
  $cmd = Get-Command node -CommandType Application -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source) { $candidates.Add($cmd.Source) }
  foreach ($p in @(
    (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
  )) {
    if ($p -and (Test-Path -LiteralPath $p -PathType Leaf)) { $candidates.Add($p) }
  }
  foreach ($exe in ($candidates | Select-Object -Unique)) {
    & $exe -e "import('node:sqlite').then(m => process.exit(m.DatabaseSync ? 0 : 1)).catch(() => process.exit(1))" *> $null
    if ($LASTEXITCODE -eq 0) { return $exe }
  }
  throw '未检测到支持 node:sqlite 的 Node.js (>= 22.13)。请先安装 Node.js 22+ (https://nodejs.org/)。'
}

function Register-SyncTask([string]$NodeExe, [int]$Minutes) {
  $clamped = [Math]::Max(2, [Math]::Min(120, $Minutes))
  $psExe = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $selfPath = $SelfScript
  Unblock-File -LiteralPath $selfPath -ErrorAction SilentlyContinue
  $argStr = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$selfPath`" -Action sync -Quiet"
  $taskAction = New-ScheduledTaskAction -Execute $psExe -Argument $argStr -WorkingDirectory $ScriptDir
  $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes $clamped)
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName $TaskName -Action $taskAction -Trigger $trigger -Settings $settings -Description 'AI Workbench Antigravity shared quota periodic sync' -Force | Out-Null
  Write-Host "已注册 Windows 计划任务 '$TaskName'（每 $clamped 分钟后台静默同步一次）。" -ForegroundColor Green
}

$node = Find-CompatibleNode

switch ($Action) {
  'setup' {
    if (-not $WorkbenchUrl) {
      $inputUrl = Read-Host '请输入 Workbench 地址（备案前 SSH 隧道直接回车默认 http://127.0.0.1:13100）'
      $WorkbenchUrl = if ($inputUrl.Trim()) { $inputUrl.Trim() } else { 'http://127.0.0.1:13100' }
    }
    $sec = Read-Host '请粘贴网页端生成的上传密钥 (aiw_sq_...，输入不回显)' -AsSecureString
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    try {
      $plainToken = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    } finally {
      [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
    $argsList = @($SyncScript, 'setup', $WorkbenchUrl)
    if ($DeviceId) { $argsList += @('--device', $DeviceId) }
    $env:AIW_SHARED_QUOTA_TOKEN = $plainToken
    try {
      & $node @argsList
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } finally {
      Remove-Item Env:AIW_SHARED_QUOTA_TOKEN -ErrorAction SilentlyContinue
      $plainToken = ''
    }
    if (-not $SkipTask) {
      $ans = Read-Host "是否立即注册每 $IntervalMinutes 分钟自动后台同步的 Windows 计划任务？(Y/n)"
      if (-not $ans.Trim() -or $ans.Trim().ToLower().StartsWith('y')) {
        Register-SyncTask -NodeExe $node -Minutes $IntervalMinutes
      }
    }
  }
  'sync' {
    $argsList = @($SyncScript, 'sync')
    if ($Quiet) { $argsList += '--quiet' }
    & $node @argsList
    exit $LASTEXITCODE
  }
  'set-url' {
    if (-not $WorkbenchUrl) {
      $WorkbenchUrl = (Read-Host '请输入新的 Workbench HTTPS 根地址（例如 https://aiw.example.com）').Trim()
    }
    & $node $SyncScript 'set-url' $WorkbenchUrl
    exit $LASTEXITCODE
  }
  'install-task' {
    Register-SyncTask -NodeExe $node -Minutes $IntervalMinutes
  }
  'uninstall-task' {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "已移除 Windows 计划任务 '$TaskName'。"
  }
  'status' {
    & $node $SyncScript 'status'
    $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($task) { Write-Host "计划任务状态   : 已注册 ($($task.State))" }
    else { Write-Host '计划任务状态   : 未注册' }
  }
}
