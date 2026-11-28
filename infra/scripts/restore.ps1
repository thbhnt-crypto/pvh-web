[CmdletBinding()]
param(
    [Parameter(Mandatory)][Alias('BackupDirectory')][string]$BackupDir,
    [string]$TargetDatabase = '',
    [Alias('TargetFileRoot')][string]$TargetUploadsDir = '',
    [string]$EnvFile = '',
    [switch]$Force
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backup-common.ps1')
Initialize-BackupEnvironment $EnvFile
try {
    $root = Get-BackupPath $BackupDir
    if (-not (Test-Path -LiteralPath $root -PathType Container)) { throw "Backup directory does not exist: $root" }
    $manifestPath = Get-BackupPath (Join-Path $root 'manifest.json')
    $manifest = [IO.File]::ReadAllText($manifestPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
    if ($manifest.formatVersion -ne 1 -or $manifest.provider -ne 'local' -or $manifest.database.path -cne 'database.dump') {
        throw 'Unsupported backup manifest.'
    }

    $dump = Get-BackupPath (Join-Path $root 'database.dump')
    $objects = Get-BackupPath (Join-Path $root 'objects')
    if ((Get-Item -LiteralPath $dump).Length -ne [long]$manifest.database.size -or (Get-FileHash -LiteralPath $dump -Algorithm SHA256).Hash -cne $manifest.database.sha256) {
        throw 'Database dump size or SHA-256 checksum mismatch.'
    }
    if ((Get-BackupTextHash $manifest.database.storedFilesJson) -cne $manifest.database.storedFilesSha256 -or (Get-BackupTextHash $manifest.database.rowCountsJson) -cne $manifest.database.rowCountsSha256) {
        throw 'Database metadata or row-count SHA-256 checksum mismatch.'
    }
    Assert-BackupObjects $objects $manifest

    $dbName = if ($TargetDatabase) { $TargetDatabase } else { $script:BackupPgDatabase }
    if ($script:BackupPgHost -notin @('127.0.0.1', 'localhost', '::1')) {
        throw 'restore.ps1 only operates on local loopback PostgreSQL.'
    }
    if ($dbName -match '(?i)prod' -or $dbName -notmatch '^[a-z][a-z0-9_]{0,62}$') {
        throw "Refusing unsafe target database name '$dbName'."
    }

    if (-not $TargetUploadsDir) { $TargetUploadsDir = $script:BackupConfiguredRoot }
    $targetFiles = Get-BackupPath $TargetUploadsDir $script:BackupProjectRoot
    if ((Test-BackupPathInside $targetFiles $root) -or (Test-BackupPathInside $root $targetFiles)) {
        throw 'Target uploads directory must be separate from backup directory.'
    }

    $psql = Get-BackupTool 'psql'
    $pgRestore = Get-BackupTool 'pg_restore'

    $exists = Invoke-BackupQuery 'postgres' "SELECT 1 FROM pg_database WHERE datname='$dbName';"
    if ($exists) {
        if (-not $Force) {
            throw "Target database '$dbName' already exists. Pass -Force to drop and recreate it."
        }
        $null = Invoke-BackupQuery 'postgres' "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$dbName' AND pid <> pg_backend_pid();"
        & $psql -X -q -w -v ON_ERROR_STOP=1 -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser -d postgres -c "DROP DATABASE IF EXISTS `"$dbName`";"
        if ($LASTEXITCODE -ne 0) { throw "Failed dropping existing database '$dbName'." }
    }

    & $psql -X -q -w -v ON_ERROR_STOP=1 -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser -d postgres -c "CREATE DATABASE `"$dbName`" TEMPLATE template0 ENCODING 'UTF8';"
    if ($LASTEXITCODE -ne 0) { throw "Cannot create target database '$dbName'." }

    Push-Location -LiteralPath $root
    try {
        & $pgRestore -w -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser --exit-on-error --no-owner --no-acl --dbname=$dbName 'database.dump'
        $restoreExit = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    if ($restoreExit -ne 0) { throw "pg_restore failed into database '$dbName'." }

    $state = Get-BackupDatabaseState $dbName
    if ($state.rowCountsSha256 -cne $manifest.database.rowCountsSha256) {
        throw 'Restored database row counts differ from backup manifest.'
    }
    if ($state.storedFilesSha256 -cne $manifest.database.storedFilesSha256) {
        throw 'Restored stored_files metadata differs from backup manifest.'
    }

    if (Test-Path -LiteralPath $targetFiles) {
        if (-not $Force) {
            throw "Target uploads directory '$targetFiles' already exists. Pass -Force to replace UUID objects."
        }
        foreach ($existing in @(Get-ChildItem -LiteralPath $targetFiles -Force -ErrorAction SilentlyContinue)) {
            Remove-Item -LiteralPath $existing.FullName -Recurse -Force
        }
    } else {
        [IO.Directory]::CreateDirectory($targetFiles) | Out-Null
    }

    $manifestFiles = @(Expand-BackupArray $manifest.files)
    foreach ($entry in $manifestFiles) {
        if ($null -eq $entry) { continue }
        $null = Get-BackupPath (Join-Path $objects $entry.path)
        [IO.File]::Copy((Join-Path $objects $entry.path), (Join-Path $targetFiles $entry.path), $true)
    }
    Assert-BackupObjects $targetFiles $manifest

    $summary = [ordered]@{
        status                     = 'RESTORED_AND_VERIFIED'
        restoredAt                 = [DateTime]::UtcNow.ToString('o')
        backupDir                  = $root
        targetDatabase             = $dbName
        targetUploadsDir           = $targetFiles
        dumpSha256                 = $manifest.database.sha256
        rowCountsSha256            = $state.rowCountsSha256
        rowCountsVerified          = $true
        storedFilesMetadataVerified= $true
        objectsRestoredCount       = $manifestFiles.Count
        objectsSha256Verified      = $true
    }
    Write-Output ($summary | ConvertTo-Json -Depth 6)
} finally { [Console]::OutputEncoding = $script:BackupPreviousOutputEncoding }
