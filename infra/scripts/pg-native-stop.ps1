<#
.SYNOPSIS
    Stops the project-owned portable native PostgreSQL daemon.
#>
[CmdletBinding()]
param(
    [string]$DataDir = "D:\pvh-native\postgres17\data",
    [string]$BinDir = "D:\pvh-native\postgres17\pgsql\bin"
)

$pgCtl = Join-Path $BinDir "pg_ctl.exe"
if (-not (Test-Path $pgCtl)) {
    Write-Error "pg_ctl.exe not found at $pgCtl"
    exit 1
}

$status = & $pgCtl -D $DataDir status 2>&1
if ($status -match "no server running") {
    Write-Host "PostgreSQL is not running."
    exit 0
}

Write-Host "Stopping native PostgreSQL..."
& $pgCtl -D $DataDir -m fast stop
$exitCode = $LASTEXITCODE

if ($exitCode -eq 0) {
    Write-Host "PostgreSQL stopped successfully."
    exit 0
} else {
    Write-Error "Failed to stop PostgreSQL (exit code: $exitCode)."
    exit $exitCode
}
