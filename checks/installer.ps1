# Exercise install, upgrade and removal only on an ephemeral GitHub runner.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:VOXA_RUNNER -ne 'github-hosted') { throw 'Requires a disposable GitHub-hosted runner' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$setup = (Resolve-Path "dist\Voxa-Local-$version-Setup-x64.exe").Path
$dir = Join-Path $env:LOCALAPPDATA 'Programs\Voxa Local'
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\BigTVentures.VoxaLocal_is1'
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'Voxa Local.lnk'
if ((Test-Path $dir) -or (Test-Path $key) -or (Test-Path $link)) { throw 'Requires clean install state' }
function Invoke-SetupCheck([string]$File) {
    $p = Start-Process -FilePath $File -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-' -Wait -PassThru -WindowStyle Hidden
    if ($p.ExitCode -ne 0) { throw "Setup check failed with exit code $($p.ExitCode)" }
}
Invoke-SetupCheck $setup
if (!(Test-Path "$dir\Voxa Local.exe") -or !(Test-Path "$dir\resources\VoxaKeys.exe") -or !(Test-Path $link)) { throw 'Missing app or shortcut' }
if ((New-Object -ComObject WScript.Shell).CreateShortcut($link).TargetPath -ne "$dir\Voxa Local.exe") { throw 'Invalid shortcut' }
$entry = Get-ItemProperty -LiteralPath $key
if ($entry.DisplayVersion -ne $version -or $entry.DisplayName -ne 'Voxa Local') { throw 'Missing or incorrect Installed apps entry' }
Write-Host 'PASS installed app, shortcut and Windows uninstall entry'
$files = "$dir\resources\Whisper"
$text = & "$files\whisper-cli.exe" -m "$files\tiny.en.bin" -f "$env:RUNNER_TEMP\Whisper Test\jfk.wav" -nt -np -l en
if ($LASTEXITCODE -or "$text" -notmatch 'your country') { throw 'Bundled offline transcription failed' }
Write-Host 'PASS installed Whisper and English model'
$installed = Start-Process -FilePath "$dir\Voxa Local.exe" -WindowStyle Hidden -PassThru
try {
    for ($i=0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        $installed.Refresh()
        if ($installed.HasExited) { throw 'Installed app exited early' }
        if (Get-Process -Name VoxaKeys -ErrorAction SilentlyContinue | Where-Object Path -eq "$dir\resources\VoxaKeys.exe") {
            Write-Host 'PASS installed app recognized bundled Whisper and started keyboard helper'
            break
        }
    }
    if ($i -ge 30) { throw 'Installed app did not activate bundled offline mode' }
} finally {
    if (!$installed.HasExited) { $installed.Kill($true); $installed.WaitForExit() }
}
Set-Content -LiteralPath "$dir\user-note.md" -Value 'keep me'
Invoke-SetupCheck $setup
if (!(Test-Path "$dir\user-note.md")) { throw 'Reinstall damaged user data' }
$uninstall = $entry.UninstallString.Trim('"')
if ((Split-Path $uninstall) -ne $dir -or (Split-Path $uninstall -Leaf) -notmatch '^unins\d+\.exe$') { throw 'Unexpected uninstaller' }
Invoke-SetupCheck $uninstall
if ((Test-Path $key) -or (Test-Path $link) -or (Test-Path "$dir\Voxa Local.exe") -or (Test-Path $files) -or
    !(Test-Path "$dir\user-note.md")) { throw 'Uninstall verification failed' }
Write-Host 'PASS reinstall and uninstall, unrelated user note preserved'
Get-FileHash $setup | Format-List
