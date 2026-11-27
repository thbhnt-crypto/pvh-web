<#
.SYNOPSIS
    Starts the project-owned portable native PostgreSQL daemon on port 55432.
.DESCRIPTION
    Uses pg_ctl or Start-Process to launch postgres in user-space without Windows service or Administrator elevation.
#>
[CmdletBinding()]
param(
    [string]$DataDir = "D:\pvh-native\postgres17\data",
    [string]$BinDir = "D:\pvh-native\postgres17\pgsql\bin",
    [string]$LogFile = "D:\pvh-native\postgres17\log\postgres.log"
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'native-env.ps1')

$pgCtl = Join-Path $BinDir "pg_ctl.exe"
if (-not (Test-Path $pgCtl)) {
    Write-Error "pg_ctl.exe not found at $pgCtl"
    exit 1
}

& $pgCtl -D $DataDir status *> $null
if ($LASTEXITCODE -eq 0) {
    Write-Host "PostgreSQL is already running."
    exit 0
}

Write-Host "Starting native PostgreSQL from $DataDir..."
$logDir = Split-Path -Parent $LogFile
if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

try {
    Start-NativePostgres $BinDir $DataDir $LogFile
    Write-Host "PostgreSQL started successfully."
    exit 0
} catch {
    Write-Error $_
    exit 1
}
