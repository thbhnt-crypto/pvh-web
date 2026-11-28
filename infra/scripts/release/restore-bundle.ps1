[CmdletBinding()]
param(
    [string]$BundlePath = $PSScriptRoot,
    [string]$RepoRoot = '',
    [string]$EnvFile = '',
    [string]$TargetDb = '',
    [switch]$SkipStackRestart,
    [switch]$SkipFileCopy
)

if (-not $RepoRoot) {
    # The script can run from the checkout or from an extracted bundle.
    $checkout = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
    if (Test-Path -LiteralPath (Join-Path $checkout 'infra/scripts/release/release_bundle.py')) {
        $RepoRoot = $checkout
    } else {
        $RepoRoot = (Get-Location).Path
    }
}

$arguments = @('restore', "--bundle-path=$BundlePath", "--stack-shell=$((Get-Process -Id $PID).Path)")
if ($EnvFile) { $arguments += "--env-file=$EnvFile" }
if ($TargetDb) { $arguments += "--target-db=$TargetDb" }
if ($SkipStackRestart) { $arguments += '--skip-stack-restart' }
if ($SkipFileCopy) { $arguments += '--skip-file-copy' }
& py -3.12 -I -B (Join-Path $RepoRoot 'infra/scripts/release/release_bundle.py') @arguments
if ($LASTEXITCODE -ne 0) { throw "Restore failed (exit $LASTEXITCODE)." }
