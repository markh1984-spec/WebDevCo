# Sets up the photo collector on the mini PC. Safe to run again.
# Started by "Install.cmd", which asks Windows for administrator rights.
$ErrorActionPreference = 'Stop'
$app = Join-Path $env:ProgramData 'PhotoSender'
$task = 'Photo Sender'

function Find-Node {
  $n = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($n) { return $n.Source }
  $p = Join-Path $env:ProgramFiles 'nodejs\node.exe'
  if (Test-Path $p) { return $p }
}
function Assert-Ok($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (code $LASTEXITCODE)" } }

try {
  $node = Find-Node
  if (-not $node) {
    Write-Host 'Installing Node.js...'
    winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements
    $node = Find-Node
    if (-not $node) { throw 'Node.js did not install. Get it from https://nodejs.org and run this again.' }
  }
  $major = [int]((& $node -p 'process.versions.node.split(String.fromCharCode(46))[0]'))
  if ($major -lt 20) { throw "Node.js $major is too old. Install the current version from https://nodejs.org and run this again." }
  $env:Path = (Split-Path $node) + ';' + $env:Path

  if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $task }

  # Only administrators and this user may read the folder: it holds the storage token.
  New-Item -ItemType Directory -Force $app | Out-Null
  $me = [Security.Principal.WindowsIdentity]::GetCurrent()
  icacls $app /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' "*$($me.User.Value):(OI)(CI)F" | Out-Null
  Assert-Ok 'Protecting the program folder'
  foreach ($f in 'collector.js', 'filing.js', 'package.json', 'package-lock.json') {
    Copy-Item (Join-Path $PSScriptRoot $f) $app -Force
  }

  Write-Host 'Installing components...'
  Push-Location $app
  try { & (Join-Path (Split-Path $node) 'npm.cmd') ci --omit=dev --no-fund --no-audit; Assert-Ok 'Installing components' }
  finally { Pop-Location }

  $configFile = Join-Path $app 'config.json'
  if (-not (Test-Path $configFile)) {
    $token = (Read-Host 'Paste the BLOB_READ_WRITE_TOKEN from Vercel').Trim().Trim('"')
    $folder = (Read-Host 'Where should photos go? Press Enter for C:\Event Photos').Trim()
    if (-not $folder) { $folder = 'C:\Event Photos' }
    New-Item -ItemType Directory -Force $folder | Out-Null
    $json = [ordered]@{ blobToken = $token; folder = $folder; autoPublish = $false } | ConvertTo-Json
    [IO.File]::WriteAllText($configFile, $json)
  }

  Write-Host 'Testing the connection...'
  & $node (Join-Path $app 'collector.js') --once
  if ($LASTEXITCODE -ne 0) {
    Remove-Item $configFile
    throw 'Could not connect. Check the token, then run this again.'
  }

  # Runs in the background from start-up, signed in or not, and restarts if it stops.
  $action = New-ScheduledTaskAction -Execute $node -Argument 'collector.js' -WorkingDirectory $app
  $principal = New-ScheduledTaskPrincipal -UserId $me.Name -LogonType S4U -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
  Register-ScheduledTask -TaskName $task -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) `
    -Principal $principal -Settings $settings -Force | Out-Null
  Start-ScheduledTask -TaskName $task
  Write-Host ''
  Write-Host 'Done. Photos will appear within a minute or so of sending them.' -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host "Not finished: $_" -ForegroundColor Red
}
Read-Host 'Press Enter to close' | Out-Null
