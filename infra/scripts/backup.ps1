[CmdletBinding()]
param(
    [Alias('OutputDir')][string]$OutputDirectory = '',
    [string]$Database = '',
    [Alias('UploadsDir')][string]$LocalFileRoot = '',
    [string]$EnvFile = '',
    [switch]$Online
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backup-common.ps1')
Initialize-BackupEnvironment $EnvFile
try {
    if ($Database) { $script:BackupPgDatabase = $Database }
    if (-not $OutputDirectory) {
        $stamp = (Get-Date).ToString('yyyyMMdd-HHmmss')
        $baseBackups = Join-Path $script:BackupProjectRoot '.backups'
        if (-not (Test-Path -LiteralPath $baseBackups)) { [IO.Directory]::CreateDirectory($baseBackups) | Out-Null }
        $OutputDirectory = Join-Path $baseBackups "backup-$stamp"
    } else {
        $parentDir = Split-Path -Parent ([IO.Path]::GetFullPath($OutputDirectory))
        if ($parentDir -and -not (Test-Path -LiteralPath $parentDir)) { [IO.Directory]::CreateDirectory($parentDir) | Out-Null }
    }
    if (-not $LocalFileRoot) { $LocalFileRoot = $script:BackupConfiguredRoot }
    $source = Get-BackupPath $LocalFileRoot $script:BackupProjectRoot
    if (-not (Test-Path -LiteralPath $source)) {
        [IO.Directory]::CreateDirectory($source) | Out-Null
    }
    $target = Get-BackupPath $OutputDirectory
    if ((Test-BackupPathInside $target $source) -or (Test-BackupPathInside $source $target)) { throw 'Backup and upload directories must be separate.' }
    Assert-BackupNewDirectory $target
    $pgDump = Get-BackupTool 'pg_dump'
    $before = Get-BackupDatabaseState $script:BackupPgDatabase
    $files = @(Get-BackupLocalObjects $source $before.storedFilesJson)

    New-BackupDirectory $target
    $dump = Join-Path $target 'database.dump'
    Push-Location -LiteralPath $target
    try {
        & $pgDump -w -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser --format=custom --no-owner --no-acl --file='database.dump' --dbname=$script:BackupPgDatabase
        $dumpExit = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    if ($dumpExit -ne 0) { throw 'PostgreSQL backup failed. Partial output is retained for inspection.' }
    $objects = Join-Path $target 'objects'
    New-BackupDirectory $objects
    foreach ($entry in $files) {
        $null = Get-BackupPath (Join-Path $source $entry.path)
        [IO.File]::Copy((Join-Path $source $entry.path), (Join-Path $objects $entry.path), $false)
    }
    if (-not $Online) {
        $after = Get-BackupDatabaseState $script:BackupPgDatabase
        if ($before.storedFilesSha256 -cne $after.storedFilesSha256 -or $before.rowCountsSha256 -cne $after.rowCountsSha256) {
            throw 'Database changed during backup. Stop concurrent writes or pass -Online.'
        }
    }
    $dumpHash = (Get-FileHash -LiteralPath $dump -Algorithm SHA256).Hash
    $manifest = [ordered]@{
        formatVersion = 1; provider = 'local'; createdAt = [DateTime]::UtcNow.ToString('o')
        source = @{ host = $script:BackupPgHost; port = $script:BackupPgPort; database = $script:BackupPgDatabase; localFileRoot = $source }
        database = @{
            path = 'database.dump'; size = (Get-Item -LiteralPath $dump).Length
            sha256 = $dumpHash
            storedFilesJson = $before.storedFilesJson; storedFilesSha256 = $before.storedFilesSha256
            rowCountsJson = $before.rowCountsJson; rowCountsSha256 = $before.rowCountsSha256
        }
        files = $files
    }
    Assert-BackupObjects $objects $manifest
    Assert-BackupObjects $source $manifest
    Write-BackupJson (Join-Path $target 'manifest.json') $manifest

    $shaLines = @("$($dumpHash.ToLowerInvariant())  database.dump")
    foreach ($entry in $files) {
        $shaLines += "$($entry.sha256.ToLowerInvariant())  objects/$($entry.path)"
    }
    [IO.File]::WriteAllLines((Join-Path $target 'SHA256SUMS.txt'), $shaLines, (New-Object Text.UTF8Encoding($false)))
    Write-Output ($manifest | ConvertTo-Json -Depth 6)
} finally { [Console]::OutputEncoding = $script:BackupPreviousOutputEncoding }
