[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$HandoverDirectory,
    [string]$EnvFile = '',
    [string]$Gitleaks = ''
)

$arguments = @('check', "--handover-directory=$HandoverDirectory")
if ($EnvFile) { $arguments += "--env-file=$EnvFile" }
if ($Gitleaks) { $arguments += "--gitleaks=$Gitleaks" }
& py -3.12 -I -B (Join-Path $PSScriptRoot 'release_bundle.py') @arguments
if ($LASTEXITCODE -ne 0) { throw "Release check failed (exit $LASTEXITCODE)." }
