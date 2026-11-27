[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$OutputDirectory,
    [string]$LocalFileRoot = '',
    [string]$EnvFile = ''
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backup-common.ps1')
Initialize-BackupEnvironment $EnvFile
try {
    if ($env:MAINTENANCE_CONFIRMED -ne 'true') { throw 'Stop all business writes and AI ingestion, then set MAINTENANCE_CONFIRMED=true for a consistent snapshot.' }
    if (-not $LocalFileRoot) { $LocalFileRoot = $script:BackupConfiguredRoot }
    $source = Get-BackupPath $LocalFileRoot $script:BackupProjectRoot
    $target = Get-BackupPath $OutputDirectory
    if ((Test-BackupPathInside $target $source) -or (Test-BackupPathInside $source $target)) { throw 'Backup and upload directories must be separate.' }
    Assert-BackupNewDirectory $target
    $pgDump = Get-BackupTool 'pg_dump'
    $before = Get-BackupDatabaseState $script:BackupPgDatabase
    $files = @(Get-BackupLocalObjects $source $before.storedFilesJson)

    New-BackupDirectory $target
    $dump = Join-Path $target 'database.dump'
    & $pgDump -w -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser --format=custom --no-owner --no-acl --file=$dump --dbname=$script:BackupPgDatabase
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL backup failed. Partial output is retained for inspection.' }
    $objects = Join-Path $target 'objects'
    New-BackupDirectory $objects
    foreach ($entry in $files) {
        $null = Get-BackupPath (Join-Path $source $entry.path)
        [IO.File]::Copy((Join-Path $source $entry.path), (Join-Path $objects $entry.path), $false)
    }
    $after = Get-BackupDatabaseState $script:BackupPgDatabase
    if ($before.storedFilesSha256 -cne $after.storedFilesSha256 -or $before.rowCountsSha256 -cne $after.rowCountsSha256) { throw 'Database changed during backup. Keep maintenance enabled and create a fresh backup.' }
    $manifest = @{
        formatVersion = 1; provider = 'local'; createdAt = [DateTime]::UtcNow.ToString('o')
        source = @{ host = $script:BackupPgHost; port = $script:BackupPgPort; database = $script:BackupPgDatabase; localFileRoot = $source }
        database = @{
            path = 'database.dump'; size = (Get-Item -LiteralPath $dump).Length
            sha256 = (Get-FileHash -LiteralPath $dump -Algorithm SHA256).Hash
            storedFilesJson = $before.storedFilesJson; storedFilesSha256 = $before.storedFilesSha256
            rowCountsJson = $before.rowCountsJson; rowCountsSha256 = $before.rowCountsSha256
        }
        files = $files
    }
    Assert-BackupObjects $objects $manifest
    Assert-BackupObjects $source $manifest
    Write-BackupJson (Join-Path $target 'manifest.json') $manifest
    Write-Output "Backup created and checksummed: $target. Restore and application workflow checks have not run."
} finally { [Console]::OutputEncoding = $script:BackupPreviousOutputEncoding }
