[CmdletBinding(DefaultParameterSetName='Setup')]
param(
    [Parameter(Mandatory)][string]$WhisperDirectory,
    [Parameter(Mandatory,ParameterSetName='Setup')][string]$Compiler,
    [Parameter(Mandatory,ParameterSetName='Portable')][switch]$PortableOnly
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+(-beta\.\d+)?$') { throw 'Invalid release version' }
$folder = if ($PortableOnly) { 'dist\portable-' + [guid]::NewGuid().ToString('N') } else { 'dist\installer-files' }
$stage = New-Item -ItemType Directory -Path $folder
Expand-Archive -LiteralPath "dist\Voxa-Local-$version-x64.zip" -DestinationPath $stage.FullName -Force
$bundle = New-Item -ItemType Directory -Path "$stage\resources\Whisper"
$archive = Join-Path $WhisperDirectory 'whisper.zip'
$model = Join-Path $WhisperDirectory 'tiny.en.bin'
if ((Get-FileHash $archive).Hash -ne 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b' -or
    (Get-FileHash $model).Hash -ne '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f') {
    throw 'Whisper dependency verification failed'
}
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    foreach ($entry in $zip.Entries) {
        if ($entry.FullName -match '^Release/(whisper-cli\.exe|whisper\.dll|ggml-[a-z0-9-]+\.dll|ggml\.dll)$') {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $bundle.FullName $entry.Name))
        }
    }
} finally { $zip.Dispose() }
Copy-Item -LiteralPath $model -Destination $bundle.FullName
Copy-Item 'build\*LICENSE.txt' -Destination $bundle.FullName
if ($PortableOnly) {
    $out = Join-Path $PWD "dist\Voxa-Local-$version-Portable-x64.zip"
    & "$env:SystemRoot\System32\tar.exe" -a -cf $out -C $stage.FullName .
    if ($LASTEXITCODE) { throw 'Portable archive failed' }
    return
}
$numeric = $version.Replace('-beta.', '.')
if ($numeric.Split('.').Count -eq 3) { $numeric += '.0' }
& $Compiler "/DAppVersion=$version" "/DNumericVersion=$numeric" 'build\voxa.iss'
if ($LASTEXITCODE) { throw 'Installer compilation failed' }
