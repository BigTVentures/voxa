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
# Test the real migration path using the released, checksum-pinned Beta 1 installer.
if ($version -eq '1.3.0-beta.2') {
    $previous = Join-Path $env:RUNNER_TEMP 'Voxa-Local-1.3.0-beta.1-Setup-x64.exe'
    curl.exe -fsSL --retry 3 --max-time 180 'https://github.com/BigTVentures/voxa/releases/download/v1.3.0-beta.1/Voxa-Local-1.3.0-beta.1-Setup-x64.exe' -o $previous
    if ($LASTEXITCODE -or (Get-FileHash -LiteralPath $previous).Hash -ne 'C268F7B093F87CFD02CF337841F06433F2954C357B00AE58CDA39F39CA53BE60') {
        throw 'Unexpected Beta 1 installer'
    }
    Invoke-SetupCheck $previous
    if ((Get-ItemProperty -LiteralPath $key).DisplayVersion -ne '1.3.0-beta.1') { throw 'Beta 1 install failed' }
    Set-Content -LiteralPath "$dir\upgrade-check.md" -Value 'keep this note'
}
Invoke-SetupCheck $setup
if ($version -eq '1.3.0-beta.2') {
    $manifest = Get-Content -LiteralPath "$dir\resources\app\package.json" -Raw | ConvertFrom-Json
    if ($manifest.version -ne $version -or !(Test-Path "$dir\resources\app\reading.js") -or
        (Get-Content -LiteralPath "$dir\upgrade-check.md") -ne 'keep this note') { throw 'Beta 1 upgrade failed' }
    Write-Host 'PASS Beta 1 to Beta 2 in-place upgrade and note preservation'
}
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
