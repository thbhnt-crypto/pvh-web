[CmdletBinding()]
param(
    [string]$SourceRoot = '',
    [string]$OutputDirectory = '',
    [string]$EnvFile = '',
    [string]$Gitleaks = ''
)

$arguments = @('build')
if ($SourceRoot) { $arguments += "--source-root=$SourceRoot" }
if ($OutputDirectory) { $arguments += "--output-directory=$OutputDirectory" }
if ($EnvFile) { $arguments += "--env-file=$EnvFile" }
if ($Gitleaks) { $arguments += "--gitleaks=$Gitleaks" }
& py -3.12 -I -B (Join-Path $PSScriptRoot 'release_bundle.py') @arguments
if ($LASTEXITCODE -ne 0) { throw "Build failed (exit $LASTEXITCODE)." }
