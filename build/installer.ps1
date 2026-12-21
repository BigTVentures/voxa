param(
    [Parameter(Mandatory)][string]$WhisperDirectory,
    [Parameter(Mandatory)][string]$Compiler
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+(-beta\.\d+)?$') { throw 'Invalid release version' }
$stage = New-Item -ItemType Directory -Path 'dist\installer-files'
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
& $Compiler "/DAppVersion=$version" 'build\voxa.iss'
if ($LASTEXITCODE) { throw 'Installer compilation failed' }
