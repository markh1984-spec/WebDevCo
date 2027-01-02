# Tosser on the mini PC. Run in Terminal (Admin). Safe to run again.
param([string]$Key, [string]$Folder, [string]$Url = 'https://tosser-lime.vercel.app',
  [string]$From = 'https://raw.githubusercontent.com/markh1984-spec/WebDevCo/claude/lucid-johnson-gtx574/tosser/pc')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$app = Join-Path $env:ProgramData 'Tosser'
$task = 'Tosser'
$service = '*S-1-5-19'   # the built-in LOCAL SERVICE account: no sign-in, no password to expire

function Find-Node {
  $p = Join-Path $env:ProgramFiles 'nodejs\node.exe'
  if (Test-Path $p) { return $p }
}
function Assert-Ok($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (code $LASTEXITCODE)" } }

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw 'Right-click the Start button, choose "Terminal (Admin)", and run this there.' }

$node = Find-Node
if (-not $node) {
  Write-Host 'Installing Node.js...'
  winget install --id OpenJS.NodeJS.LTS -e --source winget --scope machine --silent --accept-package-agreements --accept-source-agreements
  $node = Find-Node
  if (-not $node) { throw 'Node.js did not install. Get it from https://nodejs.org and run this again.' }
}
$major = [int](& $node -p 'parseInt(process.versions.node)')
if ($major -lt 20) { throw "Node.js $major is too old. Install the current one from https://nodejs.org and run this again." }

if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $task }
New-Item -ItemType Directory -Force $app | Out-Null
icacls $app /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' "${service}:(OI)(CI)M" | Out-Null
Assert-Ok 'Protecting the program folder'
if (Test-Path $From) { Copy-Item (Join-Path $From 'collector.js') $app -Force }
else { Invoke-WebRequest "$From/collector.js" -OutFile (Join-Path $app 'collector.js') -UseBasicParsing }
[IO.File]::WriteAllText((Join-Path $app 'package.json'), '{"type":"module"}')

$configFile = Join-Path $app 'config.json'
$old = if (Test-Path $configFile) { Get-Content $configFile -Raw | ConvertFrom-Json }
if (-not $Key) { $Key = if ($old) { $old.key } else { (Read-Host 'Your photo key').Trim() } }
if (-not $Folder) { $Folder = if ($old) { $old.folder } else { 'C:\Tosser Photos' } }
New-Item -ItemType Directory -Force $Folder | Out-Null
icacls $Folder /grant "${service}:(OI)(CI)M" | Out-Null
Assert-Ok 'Preparing the photo folder'
[IO.File]::WriteAllText($configFile, ([ordered]@{ url = $Url; key = $Key; folder = $Folder } | ConvertTo-Json))

Write-Host 'Testing the connection...'
& $node (Join-Path $app 'collector.js') --once
if ($LASTEXITCODE -ne 0) {
  if (-not $old) { Remove-Item $configFile }
  throw 'Could not connect. Check the key and the internet, then run this again.'
}

# From start-up, signed in or not. The hourly trigger restarts it if it ever stops.
$action = New-ScheduledTaskAction -Execute $node -Argument 'collector.js' -WorkingDirectory $app
$triggers = @((New-ScheduledTaskTrigger -AtStartup),
  (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Hours 1)))
$principal = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\LOCAL SERVICE' -LogonType ServiceAccount
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $task -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $task
Start-Sleep 5
if ((Get-ScheduledTask -TaskName $task).State -ne 'Running') { throw 'It installed but did not start. The log is C:\ProgramData\Tosser\collector.log' }
Write-Host "Done. Backing up to $Folder from now on." -ForegroundColor Green
