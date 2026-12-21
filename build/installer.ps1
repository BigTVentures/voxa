[CmdletBinding(DefaultParameterSetName='Setup')]
param(
    [Parameter(Mandatory)][string]$WhisperDirectory,
    [Parameter(Mandatory,ParameterSetName='Setup')][string]$Compiler,
    [Parameter(ParameterSetName='Setup')][ValidateNotNullOrEmpty()][string]$SignToolCommand,
    [Parameter(Mandatory,ParameterSetName='Portable')][switch]$PortableOnly
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+(-beta\.\d+)?$') { throw 'Invalid release version' }
$sign = $PSBoundParameters.ContainsKey('SignToolCommand')
if ($sign -and (!$SignToolCommand.Contains('$f') -or $SignToolCommand -match '[\r\n]')) {
    throw 'Specify a single Inno SignTool command containing the $f filename placeholder.'
}
# Use an isolated payload so signing never mutates a prior build or source files.
$folder = 'dist\payload-' + [guid]::NewGuid().ToString('N')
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
$options = @("/DAppVersion=$version", "/DNumericVersion=$numeric", "/DPayload=$($stage.FullName)")
if ($sign) {
    $signed = New-Item -ItemType Directory -Path ('dist\signed-' + [guid]::NewGuid().ToString('N'))
    $options += @('/DSignBuild', "/Svoxa=$SignToolCommand", "/O$($signed.FullName)")
}
& $Compiler @options 'build\voxa.iss'
if ($LASTEXITCODE) { throw 'Installer compilation failed' }
if ($sign) {
    $setup = Get-Item -LiteralPath "$signed\Voxa-Local-$version-Setup-x64.exe"
    $binaries = Get-ChildItem -LiteralPath $stage.FullName -Recurse -File | Where-Object Extension -in '.exe','.dll'
    foreach ($file in @($setup) + @($binaries)) {
        $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
        if ($signature.Status -ne 'Valid') { throw "Signature verification failed for $($file.Name)" }
    }
    Write-Host "Verified signatures for staged binaries and $($setup.FullName)"
}
