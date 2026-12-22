@echo off
setlocal EnableExtensions
title Celeritas CRM - Installation and Runtime Checker
set "SELF_PATH=%~f0"
set "CHECK_ARGS=%*"

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$p = $env:SELF_PATH; $lines = [System.IO.File]::ReadAllLines($p); $idx = [Array]::IndexOf($lines, '#___POWERSHELL_START___'); if ($idx -lt 0) { Write-Error 'PowerShell payload marker not found.'; exit 2 }; $code = ($lines[($idx + 1)..($lines.Length - 1)] -join [Environment]::NewLine); $rc = & ([scriptblock]::Create($code)); if ($rc -is [int]) { exit $rc } else { exit 0 }"
set "EXIT_CODE=%ERRORLEVEL%"

if not defined CHECK_NO_PAUSE (
  echo.
  pause
)
exit /b %EXIT_CODE%

#___POWERSHELL_START___
# Celeritas CRM - Post-Install Verification & Diagnostic Logger
# Checks installation integrity, running process & visible window, port 3000,
# local web/API health, cloud DB connectivity, firewall/AV blocks, and crash logs.

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

$script:AppDisplayName = 'Celeritas CRM'
$script:ExeName = 'Celeritas CRM.exe'
$script:TargetPort = 3000
$script:DbHost = 'ep-flat-brook-ayxa3lha.c-5.us-east-2.aws.neon.tech'
$script:DbPort = 5432
$script:LogBuffer = New-Object System.Collections.Generic.List[string]

# Parse simple CLI arguments passed through CHECK_ARGS
$rawArgs = if ($env:CHECK_ARGS) { $env:CHECK_ARGS } else { '' }
$script:NoLaunch = ($rawArgs -match '(?i)(^|\s)(-NoLaunch|--no-launch)(\s|$)')
$script:CustomExePath = $null
if ($rawArgs -match '(?i)(?:-ExePath|--exe-path)\s+"([^"]+)"') {
  $script:CustomExePath = $matches[1]
} elseif ($rawArgs -match '(?i)(?:-ExePath|--exe-path)\s+(\S+)') {
  $script:CustomExePath = $matches[1]
}

function Initialize-LogFile {
  <# Selects a writable output path for the diagnostic log file (Desktop preferred). #>
  $candidates = @()
  $desktop = [Environment]::GetFolderPath('Desktop')
  if ($desktop) { $candidates += (Join-Path $desktop 'Celeritas-CRM-Check-Log.txt') }
  if ($env:USERPROFILE) { $candidates += (Join-Path $env:USERPROFILE 'Celeritas-CRM-Check-Log.txt') }
  $candidates += (Join-Path $env:TEMP 'Celeritas-CRM-Check-Log.txt')

  foreach ($path in $candidates) {
    try {
      $dir = Split-Path -Parent $path
      if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
      [System.IO.File]::WriteAllText($path, '', [System.Text.Encoding]::UTF8)
      return $path
    } catch {
      continue
    }
  }
  return $null
}

$script:LogFile = Initialize-LogFile

function Write-Log {
  <# Writes a message to both the console (color-coded) and the log file. #>
  param(
    [string]$Message,
    [ValidateSet('INFO', 'PASS', 'WARN', 'FAIL', 'HEAD')]
    [string]$Level = 'INFO'
  )

  $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
  $line = if ($Level -eq 'HEAD') { $Message } else { "[$ts] [$Level] $Message" }
  $script:LogBuffer.Add($line)

  if ($script:LogFile) {
    try {
      [System.IO.File]::AppendAllText($script:LogFile, $line + [Environment]::NewLine, [System.Text.Encoding]::UTF8)
    } catch {}
  }

  $color = switch ($Level) {
    'PASS' { 'Green' }
    'WARN' { 'Yellow' }
    'FAIL' { 'Red' }
    'HEAD' { 'Cyan' }
    default { 'Gray' }
  }
  Write-Host $line -ForegroundColor $color
}

function Write-Section {
  <# Logs a visual section divider. #>
  param([string]$Title)
  Write-Log '' 'HEAD'
  Write-Log ('=' * 70) 'HEAD'
  Write-Log "  $Title" 'HEAD'
  Write-Log ('=' * 70) 'HEAD'
}

function Test-TcpPort {
  <# Tests TCP connectivity to a host and port with an explicit timeout in milliseconds. #>
  param(
    [string]$TargetHost,
    [int]$Port,
    [int]$TimeoutMs = 4000
  )
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect($TargetHost, $Port, $null, $null)
    $connected = $iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)
    if (-not $connected) {
      return @{ Success = $false; Error = "Timed out after ${TimeoutMs}ms" }
    }
    $client.EndConnect($iar)
    return @{ Success = $true; Error = $null }
  } catch {
    return @{ Success = $false; Error = $_.Exception.Message }
  } finally {
    $client.Close()
  }
}

function Get-PeArchitecture {
  <# Reads the PE header machine type from a Windows executable. #>
  param([string]$FilePath)
  try {
    $fs = [System.IO.File]::OpenRead($FilePath)
    $br = New-Object System.IO.BinaryReader($fs)
    $mz = $br.ReadUInt16()
    if ($mz -ne 0x5A4D) { return 'Not a valid MZ executable' }
    $fs.Seek(0x3C, [System.IO.SeekOrigin]::Begin) | Out-Null
    $peOffset = $br.ReadInt32()
    $fs.Seek($peOffset, [System.IO.SeekOrigin]::Begin) | Out-Null
    $peSig = $br.ReadUInt32()
    if ($peSig -ne 0x00004550) { return 'Invalid PE signature' }
    $machine = $br.ReadUInt16()
    switch ($machine) {
      0x8664 { return 'x64 (64-bit)' }
      0x014C { return 'x86 (32-bit)' }
      0xAA64 { return 'ARM64' }
      default { return ("Unknown (0x{0:X4})" -f $machine) }
    }
  } catch {
    return "Unreadable ($($_.Exception.Message))"
  } finally {
    if ($br) { $br.Dispose() }
    if ($fs) { $fs.Dispose() }
  }
}

function Resolve-ShortcutInfo {
  <# Reads TargetPath and Arguments from a Windows .lnk shortcut using WScript.Shell. #>
  param([string]$LnkPath)
  try {
    $shell = New-Object -ComObject WScript.Shell
    $sc = $shell.CreateShortcut($LnkPath)
    return @{
      Path = $LnkPath
      TargetPath = $sc.TargetPath
      Arguments = $sc.Arguments
      WorkingDirectory = $sc.WorkingDirectory
    }
  } catch {
    return $null
  }
}

function Get-SystemInfo {
  <# Collects OS, architecture, user, memory, and disk space details. #>
  Write-Section '1. SYSTEM & ENVIRONMENT INFO'
  Write-Log ("Local Time       : {0}" -f (Get-Date).ToString('yyyy-MM-dd HH:mm:ss zzz')) 'INFO'
  Write-Log ("UTC Time         : {0}" -f (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ssZ')) 'INFO'
  Write-Log ("Computer Name    : {0}" -f $env:COMPUTERNAME) 'INFO'
  Write-Log ("User Name        : {0}\{1}" -f $env:USERDOMAIN, $env:USERNAME) 'INFO'
  Write-Log ("PowerShell Ver   : {0}" -f $PSVersionTable.PSVersion.ToString()) 'INFO'

  $is64Os = [Environment]::Is64BitOperatingSystem
  try {
    $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
    Write-Log ("OS               : {0} (Version {1}, Build {2}, Arch: {3})" -f $os.Caption, $os.Version, $os.BuildNumber, $os.OSArchitecture) 'INFO'
    $freeRamMb = [math]::Round($os.FreePhysicalMemory / 1024, 0)
    $totalRamMb = [math]::Round($os.TotalVisibleMemorySize / 1024, 0)
    Write-Log ("Memory           : {0} MB free / {1} MB total" -f $freeRamMb, $totalRamMb) 'INFO'
  } catch {
    Write-Log ("OS               : {0} (64-bit OS: {1})" -f [Environment]::OSVersion.VersionString, $is64Os) 'INFO'
  }

  try {
    $driveRoot = [System.IO.Path]::GetPathRoot($env:LOCALAPPDATA).TrimEnd('\')
    $disk = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='$driveRoot'" -ErrorAction Stop
    $freeGb = [math]::Round($disk.FreeSpace / 1GB, 2)
    Write-Log ("System Drive     : {0} ({1} GB free)" -f $driveRoot, $freeGb) 'INFO'
  } catch {}

  if (-not $is64Os) {
    Write-Log 'This PC is running 32-bit Windows. Celeritas CRM (x64) requires 64-bit Windows.' 'FAIL'
  } else {
    Write-Log '64-bit Windows confirmed.' 'PASS'
  }
  return $is64Os
}

function Find-CeleritasInstallation {
  <# Locates the Celeritas CRM installation via registry, shortcuts, and standard folders. #>
  Write-Section '2. INSTALLATION & FILE INTEGRITY CHECK'

  $foundExe = $null
  $installedVersion = $null

  if ($script:CustomExePath) {
    Write-Log ("Custom ExePath provided: {0}" -f $script:CustomExePath) 'INFO'
    if (Test-Path -LiteralPath $script:CustomExePath) {
      $foundExe = $script:CustomExePath
    }
  }

  # 2a. Check Uninstall Registry
  $regRoots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Wow6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  $regMatches = @()
  foreach ($root in $regRoots) {
    $items = Get-ItemProperty -Path $root -ErrorAction SilentlyContinue | Where-Object {
      $_.DisplayName -match 'Celeritas|sales-database' -or $_.PSChildName -match 'com\.celeritas\.crm'
    }
    if ($items) { $regMatches += $items }
  }

  if ($regMatches.Count -gt 0) {
    foreach ($entry in $regMatches) {
      Write-Log ("Registry Entry   : {0} | Version: {1} | Key: {2}" -f $entry.DisplayName, $entry.DisplayVersion, $entry.PSChildName) 'PASS'
      if (-not $installedVersion -and $entry.DisplayVersion) { $installedVersion = $entry.DisplayVersion }
      if ($entry.InstallLocation) {
        Write-Log ("InstallLocation  : {0}" -f $entry.InstallLocation) 'INFO'
        $candidate = Join-Path $entry.InstallLocation $script:ExeName
        if (-not $foundExe -and (Test-Path -LiteralPath $candidate)) { $foundExe = $candidate }
      }
      if ($entry.UninstallString) {
        Write-Log ("UninstallString  : {0}" -f $entry.UninstallString) 'INFO'
        if (-not $foundExe -and $entry.UninstallString -match '"([^"]+\\Uninstall [^"]+\.exe)"') {
          $uninstallDir = Split-Path -Parent $matches[1]
          $candidate = Join-Path $uninstallDir $script:ExeName
          if (Test-Path -LiteralPath $candidate) { $foundExe = $candidate }
        }
      }
    }
  } else {
    Write-Log 'No Uninstall registry entry found for Celeritas CRM.' 'WARN'
  }

  # 2b. Check Shortcuts on Desktop and Start Menu
  $shortcutDirs = @(
    [Environment]::GetFolderPath('Desktop'),
    [Environment]::GetFolderPath('CommonDesktopDirectory'),
    [Environment]::GetFolderPath('Programs'),
    [Environment]::GetFolderPath('CommonPrograms')
  ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique

  $foundShortcuts = @()
  foreach ($dir in $shortcutDirs) {
    $lnks = Get-ChildItem -Path $dir -Filter '*Celeritas*.lnk' -Recurse -ErrorAction SilentlyContinue
    foreach ($lnk in $lnks) {
      $info = Resolve-ShortcutInfo -LnkPath $lnk.FullName
      if ($info) {
        $foundShortcuts += $info
        $targetOk = ($info.TargetPath -and (Test-Path -LiteralPath $info.TargetPath))
        $lvl = if ($targetOk) { 'PASS' } else { 'WARN' }
        Write-Log ("Shortcut         : {0} -> {1} (Exists: {2})" -f $info.Path, $info.TargetPath, $targetOk) $lvl
        if (-not $foundExe -and $targetOk -and $info.TargetPath -like '*.exe') {
          $foundExe = $info.TargetPath
        }
      }
    }
  }
  if ($foundShortcuts.Count -eq 0) {
    Write-Log 'No Desktop or Start Menu shortcut found matching *Celeritas*.' 'WARN'
  }

  # 2c. Check Standard Install Locations
  $stdPaths = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\celeritas-crm\Celeritas CRM.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\sales-database\Celeritas CRM.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\Celeritas CRM\Celeritas CRM.exe'),
    (Join-Path $env:ProgramFiles 'Celeritas CRM\Celeritas CRM.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Celeritas CRM\Celeritas CRM.exe')
  ) | Where-Object { $_ } | Select-Object -Unique

  foreach ($p in $stdPaths) {
    if (Test-Path -LiteralPath $p) {
      Write-Log ("Standard Path Hit: {0}" -f $p) 'INFO'
      if (-not $foundExe) { $foundExe = $p }
    }
  }

  # 2d. Inspect Discovered Executable & Sibling Runtime Files
  if ($foundExe -and (Test-Path -LiteralPath $foundExe)) {
    $fi = Get-Item -LiteralPath $foundExe
    $vi = $fi.VersionInfo
    $arch = Get-PeArchitecture -FilePath $foundExe
    $sizeMb = [math]::Round($fi.Length / 1MB, 2)
    Write-Log ("Executable Found : {0}" -f $fi.FullName) 'PASS'
    Write-Log ("File Metadata    : Size={0} MB | ProductVer={1} | FileVer={2} | Arch={3}" -f $sizeMb, $vi.ProductVersion, $vi.FileVersion, $arch) 'INFO'
    Write-Log ("Timestamps       : Created={0} | Modified={1}" -f $fi.CreationTime, $fi.LastWriteTime) 'INFO'

    if (-not $installedVersion -and $vi.ProductVersion) { $installedVersion = $vi.ProductVersion }

    # Check Zone.Identifier (SmartScreen / downloaded block flag)
    try {
      $zone = Get-Content -LiteralPath $foundExe -Stream 'Zone.Identifier' -ErrorAction Stop
      Write-Log ("Zone.Identifier  : PRESENT (File marked as downloaded/untrusted): {0}" -f ($zone -join ' ; ')) 'WARN'
    } catch {
      Write-Log 'Zone.Identifier  : Not present (executable is unblocked).' 'PASS'
    }

    $installDir = Split-Path -Parent $foundExe
    $requiredFiles = @('icudtl.dat', 'v8_context_snapshot.bin', 'ffmpeg.dll', 'resources.pak')
    foreach ($rf in $requiredFiles) {
      $rfPath = Join-Path $installDir $rf
      if (-not (Test-Path -LiteralPath $rfPath)) {
        Write-Log ("Missing Runtime  : {0}" -f $rfPath) 'FAIL'
      }
    }
    $asarPath = Join-Path $installDir 'resources\app.asar'
    $appDirPath = Join-Path $installDir 'resources\app'
    if (Test-Path -LiteralPath $asarPath) {
      $asarSize = [math]::Round((Get-Item -LiteralPath $asarPath).Length / 1MB, 2)
      Write-Log ("App Bundle       : {0} ({1} MB)" -f $asarPath, $asarSize) 'PASS'
    } elseif (Test-Path -LiteralPath $appDirPath) {
      Write-Log ("App Bundle       : Unpacked folder {0}" -f $appDirPath) 'PASS'
    } else {
      Write-Log 'Missing resources\app.asar (or resources\app). Installation appears corrupted.' 'FAIL'
    }
  } else {
    Write-Log 'Celeritas CRM.exe was NOT found in registry, shortcuts, or standard install folders.' 'FAIL'
  }

  # 2e. Check AppData / Updater State & Existing Electron Logs
  $appDataDirs = @(
    (Join-Path $env:APPDATA 'celeritas-crm'),
    (Join-Path $env:APPDATA 'Celeritas CRM'),
    (Join-Path $env:APPDATA 'sales-database'),
    (Join-Path $env:LOCALAPPDATA 'celeritas-crm-updater')
  ) | Select-Object -Unique

  foreach ($ad in $appDataDirs) {
    if (Test-Path -LiteralPath $ad) {
      $items = Get-ChildItem -LiteralPath $ad -ErrorAction SilentlyContinue
      Write-Log ("AppData Dir      : {0} ({1} items)" -f $ad, $items.Count) 'INFO'
      $logCandidates = @()
      $logsSubDir = Join-Path $ad 'logs'
      if (Test-Path -LiteralPath $logsSubDir) {
        $logCandidates += @(Get-ChildItem -LiteralPath $logsSubDir -File -Filter '*.log' -ErrorAction SilentlyContinue)
      }
      $logCandidates += @(Get-ChildItem -LiteralPath $ad -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in @('.log', '.txt') })
      foreach ($lf in ($logCandidates | Select-Object -First 5)) {
        Write-Log ("  Existing Log   : {0} ({1} bytes, Modified {2})" -f $lf.FullName, $lf.Length, $lf.LastWriteTime) 'INFO'
        try {
          $tail = Get-Content -LiteralPath $lf.FullName -Tail 8 -ErrorAction Stop
          foreach ($t in $tail) { Write-Log ("    | {0}" -f $t) 'INFO' }
        } catch {}
      }
    }
  }

  return @{
    ExePath = $foundExe
    Version = $installedVersion
  }
}

function Get-CeleritasProcesses {
  <# Returns detailed info about all running Celeritas CRM processes and window handles. #>
  $procs = @(Get-Process -ErrorAction SilentlyContinue | Where-Object {
    $_.ProcessName -match '^Celeritas CRM' -and $_.Id -ne $PID
  })

  $cimMap = @{}
  try {
    $cimProcs = Get-CimInstance Win32_Process -Filter "Name LIKE 'Celeritas%'" -ErrorAction SilentlyContinue
    foreach ($cp in $cimProcs) { $cimMap[[int]$cp.ProcessId] = $cp }
  } catch {}

  $results = @()
  foreach ($p in $procs) {
    $cmd = ''
    $ppid = $null
    $exePath = ''
    if ($cimMap.ContainsKey($p.Id)) {
      $cmd = $cimMap[$p.Id].CommandLine
      $ppid = $cimMap[$p.Id].ParentProcessId
      $exePath = $cimMap[$p.Id].ExecutablePath
    }
    $isMainBrowser = ($cmd -notmatch '--type=')
    $isRenderer = ($cmd -match '--type=renderer')
    $hasWindow = ($p.MainWindowHandle -ne [IntPtr]::Zero)
    $results += [PSCustomObject]@{
      Id = $p.Id
      ParentId = $ppid
      Name = $p.ProcessName
      IsMainProcess = $isMainBrowser
      IsRendererProcess = $isRenderer
      HasWindow = $hasWindow
      MainWindowHandle = $p.MainWindowHandle
      MainWindowTitle = $p.MainWindowTitle
      Responding = $p.Responding
      MemoryMB = [math]::Round($p.WorkingSet64 / 1MB, 1)
      Path = $exePath
      CommandLine = $cmd
    }
  }
  return $results
}

function Get-Port3000Owner {
  <# Checks which process is listening on TCP port 3000. #>
  try {
    $conns = @(Get-NetTCPConnection -LocalPort $script:TargetPort -State Listen -ErrorAction Stop)
    if ($conns.Count -gt 0) {
      $ownerPid = $conns[0].OwningProcess
      $proc = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
      return @{
        Listening = $true
        Pid = $ownerPid
        ProcessName = if ($proc) { $proc.ProcessName } else { 'Unknown' }
        Address = $conns[0].LocalAddress
      }
    }
    return @{ Listening = $false; Pid = $null; ProcessName = $null; Address = $null }
  } catch {
    # Fallback to netstat -ano if Get-NetTCPConnection is unavailable
    $lines = netstat -ano -p TCP 2>$null | Select-String -Pattern ":$($script:TargetPort)\s+.*LISTENING\s+(\d+)$"
    foreach ($m in $lines) {
      if ($m.Line -match "LISTENING\s+(\d+)$") {
        $ownerPid = [int]$matches[1]
        $proc = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
        return @{
          Listening = $true
          Pid = $ownerPid
          ProcessName = if ($proc) { $proc.ProcessName } else { 'Unknown' }
          Address = '0.0.0.0'
        }
      }
    }
    return @{ Listening = $false; Pid = $null; ProcessName = $null; Address = $null }
  }
}

function Test-LocalEndpoints {
  <# Verifies HTTP reachability of the Express frontend and /api/users database endpoint. #>
  $uiOk = $false
  $uiStatus = 'Not tested'
  $apiOk = $false
  $apiStatus = 'Not tested'

  try {
    $resp = Invoke-WebRequest -Uri "http://localhost:$($script:TargetPort)/" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    $hasTitle = ($resp.Content -match 'Celeritas CRM')
    $uiOk = ($resp.StatusCode -eq 200 -and $hasTitle)
    $uiStatus = "HTTP $($resp.StatusCode) (Celeritas title match: $hasTitle)"
  } catch {
    $uiStatus = $_.Exception.Message
  }

  try {
    $apiResp = Invoke-WebRequest -Uri "http://localhost:$($script:TargetPort)/api/users" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    $parsed = $apiResp.Content | ConvertFrom-Json
    $count = if ($parsed -is [System.Array]) { $parsed.Count } else { 1 }
    $apiOk = ($apiResp.StatusCode -eq 200)
    $apiStatus = "HTTP $($apiResp.StatusCode) (DB query succeeded, $count users returned)"
  } catch {
    $apiStatus = $_.Exception.Message
  }

  return @{
    UiOk = $uiOk
    UiStatus = $uiStatus
    ApiOk = $apiOk
    ApiStatus = $apiStatus
  }
}

function Evaluate-RuntimeState {
  <# Inspects current processes, window handles, port 3000 ownership, and HTTP/API health. #>
  param([switch]$LogDetails)

  $procs = @(Get-CeleritasProcesses)
  $portInfo = Get-Port3000Owner
  $mainProcs = @($procs | Where-Object { $_.IsMainProcess })
  $rendererProcs = @($procs | Where-Object { $_.IsRendererProcess })
  $windowProcs = @($procs | Where-Object { $_.HasWindow })
  $portOwnedByApp = ($portInfo.Listening -and ($procs.Id -contains $portInfo.Pid))

  $endpoints = if ($portInfo.Listening) { Test-LocalEndpoints } else {
    @{ UiOk = $false; UiStatus = 'Port 3000 is not listening'; ApiOk = $false; ApiStatus = 'Port 3000 is not listening' }
  }

  if ($LogDetails) {
    if ($procs.Count -eq 0) {
      Write-Log 'Processes        : None running.' 'WARN'
    } else {
      Write-Log ("Processes        : {0} Celeritas CRM process(es) active." -f $procs.Count) 'INFO'
      foreach ($p in $procs) {
        $role = if ($p.IsMainProcess) { 'MAIN' } elseif ($p.IsRendererProcess) { 'RENDERER' } else { 'CHILD' }
        $winTxt = if ($p.HasWindow) { "Window='$($p.MainWindowTitle)' (Responding=$($p.Responding))" } else { 'No Window' }
        Write-Log ("  [{0}] PID={1} PPID={2} RAM={3}MB {4}" -f $role, $p.Id, $p.ParentId, $p.MemoryMB, $winTxt) 'INFO'
      }
    }

    if ($procs.Count -gt 0 -and $rendererProcs.Count -eq 0) {
      Write-Log 'Renderer Process : CRASHED or missing! (Window will appear as a blank white screen).' 'FAIL'
    } elseif ($rendererProcs.Count -gt 0) {
      Write-Log ("Renderer Process : Active (PID={0})" -f $rendererProcs[0].Id) 'PASS'
    }

    if ($windowProcs.Count -gt 0) {
      Write-Log ("App Window       : OPEN and visible (Title: '{0}', PID={1})" -f $windowProcs[0].MainWindowTitle, $windowProcs[0].Id) 'PASS'
    } elseif ($procs.Count -gt 0) {
      Write-Log 'App Window       : NOT visible (background/ghost process running without a window! Single-instance lock may block new opens).' 'FAIL'
    } else {
      Write-Log 'App Window       : NOT open (process not running).' 'WARN'
    }

    if ($portInfo.Listening) {
      if ($portOwnedByApp) {
        Write-Log ("Port 3000        : LISTENING by Celeritas CRM (PID={0})" -f $portInfo.Pid) 'PASS'
      } else {
        Write-Log ("Port 3000        : CONFLICT! Port 3000 is already used by '{0}' (PID={1}). Celeritas backend cannot bind port 3000!" -f $portInfo.ProcessName, $portInfo.Pid) 'FAIL'
      }
    } else {
      Write-Log 'Port 3000        : Not listening yet.' 'WARN'
    }

    $uiLvl = if ($endpoints.UiOk) { 'PASS' } else { 'FAIL' }
    $apiLvl = if ($endpoints.ApiOk) { 'PASS' } else { 'FAIL' }
    Write-Log ("Local Web UI     : {0}" -f $endpoints.UiStatus) $uiLvl
    Write-Log ("Backend API/DB   : {0}" -f $endpoints.ApiStatus) $apiLvl
  }

  $allHealthy = ($procs.Count -gt 0 -and $rendererProcs.Count -gt 0 -and $windowProcs.Count -gt 0 -and $portOwnedByApp -and $endpoints.UiOk -and $endpoints.ApiOk)
  return @{
    Procs = $procs
    MainProcs = $mainProcs
    RendererProcs = $rendererProcs
    WindowProcs = $windowProcs
    PortInfo = $portInfo
    PortOwnedByApp = $portOwnedByApp
    Endpoints = $endpoints
    AllHealthy = $allHealthy
  }
}

function Invoke-AppLaunchAttempt {
  <# Launches Celeritas CRM.exe with optional arguments, captures output, and polls up to 18s. #>
  param(
    [string]$ExePath,
    [string]$ArgString = ''
  )

  $stdoutTmp = Join-Path $env:TEMP ("celeritas_stdout_{0}_{1}.log" -f $PID, (Get-Random))
  $stderrTmp = Join-Path $env:TEMP ("celeritas_stderr_{0}_{1}.log" -f $PID, (Get-Random))
  Remove-Item -LiteralPath $stdoutTmp, $stderrTmp -Force -ErrorAction SilentlyContinue

  $launchLabel = if ($ArgString) { "$ExePath $ArgString" } else { $ExePath }
  Write-Log ("Launching        : {0}" -f $launchLabel) 'INFO'
  try {
    $startParams = @{
      FilePath               = $ExePath
      WorkingDirectory       = (Split-Path -Parent $ExePath)
      RedirectStandardOutput = $stdoutTmp
      RedirectStandardError  = $stderrTmp
      PassThru               = $true
      ErrorAction            = 'Stop'
    }
    if ($ArgString) { $startParams['ArgumentList'] = $ArgString }
    $launched = Start-Process @startParams
    $null = $launched.Handle
    Write-Log ("Launched PID     : {0}" -f $launched.Id) 'INFO'
  } catch {
    Write-Log ("Launch Failed    : {0}" -f $_.Exception.Message) 'FAIL'
    return @{ Healthy = $false; ExitedEarly = $true; ExitCode = $null; StdErrText = '' }
  }

  $exitedEarly = $false
  $exitCode = $null
  $state = Evaluate-RuntimeState
  for ($sec = 1; $sec -le 18; $sec++) {
    Start-Sleep -Seconds 1
    $launched.Refresh()
    if ($launched.HasExited) {
      $exitedEarly = $true
      $exitCode = $launched.ExitCode
      $hexCode = if ($null -ne $exitCode) { ('0x{0:X8}' -f ($exitCode -band 0xFFFFFFFFL)) } else { 'unknown' }
      Write-Log ("Process EXITED early after {0}s with ExitCode={1} ({2})" -f $sec, $exitCode, $hexCode) 'FAIL'
      break
    }
    $state = Evaluate-RuntimeState
    if ($state.AllHealthy) {
      Write-Log ("Startup Verified : Window open and server ready in {0}s!" -f $sec) 'PASS'
      break
    }
  }

  $stdErrJoined = ''
  foreach ($cap in @(@{ Label = 'STDOUT'; Path = $stdoutTmp }, @{ Label = 'STDERR'; Path = $stderrTmp })) {
    if (Test-Path -LiteralPath $cap.Path) {
      $txt = @(Get-Content -LiteralPath $cap.Path -ErrorAction SilentlyContinue)
      if ($txt -and $txt.Count -gt 0) {
        if ($cap.Label -eq 'STDERR') { $stdErrJoined = ($txt -join "`n") }
        Write-Log ("Captured {0}:" -f $cap.Label) 'INFO'
        foreach ($line in ($txt | Select-Object -First 30)) {
          Write-Log ("  > {0}" -f $line) 'INFO'
        }
      }
      Remove-Item -LiteralPath $cap.Path -Force -ErrorAction SilentlyContinue
    }
  }

  return @{
    Healthy     = $state.AllHealthy
    ExitedEarly = $exitedEarly
    ExitCode    = $exitCode
    StdErrText  = $stdErrJoined
  }
}

function Start-AndVerifyApp {
  <# Launches Celeritas CRM.exe if not running and probes GPU fallback flags if GPU startup crashes. #>
  param(
    [string]$ExePath,
    [hashtable]$InitialState
  )

  if ($InitialState.AllHealthy) {
    Write-Log 'App is already open, visible, and serving normally.' 'PASS'
    return $InitialState
  }

  if ($InitialState.Procs.Count -gt 0) {
    Write-Log 'Process already exists (possibly stuck or still starting). Waiting up to 8s before re-checking...' 'INFO'
    for ($i = 1; $i -le 8; $i++) {
      Start-Sleep -Seconds 1
      $s = Evaluate-RuntimeState
      if ($s.AllHealthy) {
        Write-Log ("App became ready after {0}s." -f $i) 'PASS'
        Evaluate-RuntimeState -LogDetails | Out-Null
        return $s
      }
    }
    Evaluate-RuntimeState -LogDetails | Out-Null
    return (Evaluate-RuntimeState)
  }

  if ($script:NoLaunch) {
    Write-Log '-NoLaunch specified; skipping automatic launch.' 'INFO'
    return $InitialState
  }

  if (-not $ExePath -or -not (Test-Path -LiteralPath $ExePath)) {
    Write-Log 'Cannot launch app because Celeritas CRM.exe was not found.' 'FAIL'
    return $InitialState
  }

  Write-Section '4. LAUNCHING APP TO VERIFY STARTUP'
  $attempt = Invoke-AppLaunchAttempt -ExePath $ExePath

  if (-not $attempt.Healthy -and $attempt.StdErrText -match 'GPU process') {
    Write-Log 'ROOT CAUSE DETECTED: Chromium GPU process crashed on startup on this PC.' 'FAIL'
    Write-Log 'Testing GPU compatibility flags to find the working startup mode...' 'INFO'

    $flagCandidates = @(
      '--disable-gpu',
      '--disable-gpu --disable-gpu-sandbox',
      '--disable-gpu --in-process-gpu',
      '--no-sandbox --disable-gpu'
    )

    foreach ($flags in $flagCandidates) {
      # Ensure no stray half-started process blocks single-instance lock
      Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '^Celeritas CRM' } | Stop-Process -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 500
      $retry = Invoke-AppLaunchAttempt -ExePath $ExePath -ArgString $flags
      if ($retry.Healthy) {
        Write-Log ("COMPATIBILITY FIX CONFIRMED: App opens and runs normally with flags: {0}" -f $flags) 'PASS'
        break
      }
    }
  }

  Write-Section '5. POST-LAUNCH RUNTIME VERIFICATION'
  return (Evaluate-RuntimeState -LogDetails)
}

function Get-EnvironmentDiagnostics {
  <# Checks cloud DB reachability, GitHub reachability, Event Viewer crashes, Defender, and Firewall rules. #>
  Write-Section '6. NETWORK, FIREWALL, DEFENDER & EVENT LOG DIAGNOSTICS'

  # 6a. Cloud PostgreSQL (Neon) & GitHub TCP Checks
  $dbTcp = Test-TcpPort -TargetHost $script:DbHost -Port $script:DbPort -TimeoutMs 5000
  if ($dbTcp.Success) {
    Write-Log ("Neon DB TCP 5432 : Reachable ({0}:{1})" -f $script:DbHost, $script:DbPort) 'PASS'
  } else {
    Write-Log ("Neon DB TCP 5432 : BLOCKED or unreachable ({0})" -f $dbTcp.Error) 'FAIL'
  }

  $ghTcp = Test-TcpPort -TargetHost 'github.com' -Port 443 -TimeoutMs 5000
  if ($ghTcp.Success) {
    Write-Log 'GitHub HTTPS 443 : Reachable' 'PASS'
  } else {
    Write-Log ("GitHub HTTPS 443 : Unreachable ({0}) - Auto-update checks may fail" -f $ghTcp.Error) 'WARN'
  }

  # 6b. Check Git presence (since user mentioned a Git popup)
  $gitCmd = Get-Command git.exe -ErrorAction SilentlyContinue
  if ($gitCmd) {
    Write-Log ("Git Installed    : {0}" -f $gitCmd.Source) 'INFO'
  } else {
    Write-Log 'Git Installed    : Not installed (Note: Celeritas CRM does NOT require Git to run).' 'INFO'
  }

  # 6c. Windows Firewall Rules mentioning Celeritas / Electron / Git / Node
  try {
    $fwRules = @(Get-NetFirewallRule -Enabled True -Action Block -ErrorAction SilentlyContinue | Where-Object {
      $_.DisplayName -match 'Celeritas|Electron|Git|Node'
    })
    if ($fwRules) {
      foreach ($r in $fwRules) {
        Write-Log ("Firewall BLOCK   : Rule='{0}' Profile={1} Direction={2}" -f $r.DisplayName, $r.Profile, $r.Direction) 'WARN'
      }
    } else {
      Write-Log 'Firewall Blocks  : No explicit BLOCK rules found for Celeritas/Electron/Git/Node.' 'PASS'
    }
  } catch {
    Write-Log ("Firewall Check   : Skipped or limited permissions ({0})" -f $_.Exception.Message) 'INFO'
  }

  # 6d. Windows Event Viewer - Application Errors/Hangs in last 48 hours
  try {
    $since = (Get-Date).AddHours(-48)
    $events = Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = $since } -MaxEvents 60 -ErrorAction Stop |
      Where-Object { $_.Message -match 'Celeritas|sales-database|electron' } |
      Select-Object -First 8
    if ($events) {
      Write-Log ("Event Viewer     : Found {0} matching Application Error event(s) in last 48h:" -f $events.Count) 'WARN'
      foreach ($ev in $events) {
        $snippet = ($ev.Message -replace '\r?\n', ' ')
        if ($snippet.Length -gt 220) { $snippet = $snippet.Substring(0, 220) + '...' }
        Write-Log ("  [{0}] ID={1} {2}: {3}" -f $ev.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss'), $ev.Id, $ev.ProviderName, $snippet) 'WARN'
      }
    } else {
      Write-Log 'Event Viewer     : No Application crash events for Celeritas/Electron in the last 48h.' 'PASS'
    }
  } catch {
    Write-Log 'Event Viewer     : No matching Application Error events in the last 48h.' 'INFO'
  }

  # 6e. Windows Defender Operational Log (Blocks / Quarantine)
  try {
    $since = (Get-Date).AddHours(-48)
    $defEvents = Get-WinEvent -FilterHashtable @{
      LogName = 'Microsoft-Windows-Windows Defender/Operational'
      Id = @(1116, 1117, 1121, 1123, 5007)
      StartTime = $since
    } -MaxEvents 15 -ErrorAction Stop | Where-Object { $_.Message -match 'Celeritas|electron|sales-database' }

    if ($defEvents) {
      Write-Log ("Defender Events  : Found {0} Defender action(s) involving Celeritas!" -f $defEvents.Count) 'FAIL'
      foreach ($de in $defEvents) {
        $snippet = ($de.Message -replace '\r?\n', ' ')
        if ($snippet.Length -gt 220) { $snippet = $snippet.Substring(0, 220) + '...' }
        Write-Log ("  [{0}] ID={1}: {2}" -f $de.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss'), $de.Id, $snippet) 'FAIL'
      }
    } else {
      Write-Log 'Defender Events  : No Defender block/quarantine events for Celeritas in last 48h.' 'PASS'
    }
  } catch {
    Write-Log 'Defender Events  : No recent Defender blocks or insufficient log permissions.' 'INFO'
  }
}

function Write-FinalSummary {
  <# Prints the final confirmation checklist and returns 0 if open and running, else 1. #>
  param(
    [bool]$Is64Os,
    [hashtable]$InstallInfo,
    [hashtable]$RuntimeState
  )

  Write-Section '7. FINAL CONFIRMATION SUMMARY'

  $installedOk = ($InstallInfo.ExePath -and (Test-Path -LiteralPath $InstallInfo.ExePath))
  $procOk = ($RuntimeState.Procs.Count -gt 0)
  $rendererOk = ($RuntimeState.RendererProcs.Count -gt 0)
  $winOk = ($RuntimeState.WindowProcs.Count -gt 0)
  $portOk = $RuntimeState.PortOwnedByApp
  $uiOk = $RuntimeState.Endpoints.UiOk
  $apiOk = $RuntimeState.Endpoints.ApiOk

  Write-Log ("  [1] 64-bit Windows OS        : {0}" -f $(if ($Is64Os) { 'PASS' } else { 'FAIL' })) $(if ($Is64Os) { 'PASS' } else { 'FAIL' })
  Write-Log ("  [2] App Installed            : {0} {1}" -f $(if ($installedOk) { 'PASS' } else { 'FAIL' }), $(if ($InstallInfo.Version) { "(v$($InstallInfo.Version))" } else { '' })) $(if ($installedOk) { 'PASS' } else { 'FAIL' })
  Write-Log ("  [3] Process Running          : {0}" -f $(if ($procOk) { 'PASS' } else { 'FAIL' })) $(if ($procOk) { 'PASS' } else { 'FAIL' })
  Write-Log ("  [4] Renderer UI Process      : {0}" -f $(if ($rendererOk) { 'PASS' } else { 'FAIL' })) $(if ($rendererOk) { 'PASS' } else { 'FAIL' })
  Write-Log ("  [5] App Window Open          : {0}" -f $(if ($winOk) { 'PASS' } else { 'FAIL' })) $(if ($winOk) { 'PASS' } else { 'FAIL' })
  Write-Log ("  [6] Port 3000 Owned by App   : {0}" -f $(if ($portOk) { 'PASS' } else { 'FAIL' })) $(if ($portOk) { 'PASS' } else { 'FAIL' })
  Write-Log ("  [7] Web UI Responding (200)  : {0}" -f $(if ($uiOk) { 'PASS' } else { 'FAIL' })) $(if ($uiOk) { 'PASS' } else { 'FAIL' })
  Write-Log ("  [8] Backend DB API Ready     : {0}" -f $(if ($apiOk) { 'PASS' } else { 'FAIL' })) $(if ($apiOk) { 'PASS' } else { 'FAIL' })

  Write-Log '' 'INFO'
  if ($installedOk -and $procOk -and $rendererOk -and $winOk -and $portOk -and $uiOk) {
    Write-Log '>>> CONFIRMED: CELERITAS CRM IS INSTALLED, OPEN, AND RUNNING NORMALLY! <<<' 'PASS'
    if (-not $apiOk) {
      Write-Log 'Note: UI is open, but the /api/users DB check failed (check internet/firewall to Neon DB).' 'WARN'
    }
    $exitCode = 0
  } else {
    Write-Log '>>> ISSUE DETECTED: CELERITAS CRM IS NOT FULLY OPEN / RUNNING. <<<' 'FAIL'
    if (-not $installedOk) {
      Write-Log '  -> Fix: Re-run the Celeritas CRM Setup installer to install the application.' 'WARN'
    } elseif ($procOk -and -not $rendererOk) {
      Write-Log '  -> Fix: Renderer process crashed (blank white screen). Update to the latest version with --no-sandbox.' 'WARN'
    } elseif ($RuntimeState.PortInfo.Listening -and -not $portOk) {
      Write-Log ("  -> Fix: Port 3000 is occupied by '{0}' (PID {1}). Close that program and relaunch Celeritas CRM." -f $RuntimeState.PortInfo.ProcessName, $RuntimeState.PortInfo.Pid) 'WARN'
    } elseif ($procOk -and -not $winOk) {
      Write-Log '  -> Fix: A background process is stuck without a window. End "Celeritas CRM" in Task Manager and relaunch.' 'WARN'
    } else {
      Write-Log '  -> Check Sections 2, 4, and 6 in the log file for crash exit codes, Zone.Identifier, or Defender blocks.' 'WARN'
    }
    $exitCode = 1
  }

  if ($script:LogFile) {
    Write-Log ("Log saved to: {0}" -f $script:LogFile) 'INFO'
  }
  return $exitCode
}

# --- MAIN EXECUTION ---
Write-Log 'Celeritas CRM Installation & Runtime Verification Tool' 'HEAD'
$is64 = Get-SystemInfo
$install = Find-CeleritasInstallation

Write-Section '3. INITIAL RUNTIME STATE'
$initialState = Evaluate-RuntimeState -LogDetails

$finalState = Start-AndVerifyApp -ExePath $install.ExePath -InitialState $initialState
Get-EnvironmentDiagnostics
$finalCode = Write-FinalSummary -Is64Os $is64 -InstallInfo $install -RuntimeState $finalState
return $finalCode
