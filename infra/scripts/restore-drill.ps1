[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$BackupDirectory,
    [Parameter(Mandatory)][ValidatePattern('^[a-z][a-z0-9_]{0,57}_test$')][string]$TargetDatabase,
    [Parameter(Mandatory)][string]$TargetFileRoot,
    [string]$EnvFile = '',
    [switch]$Execute
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backup-common.ps1')
Initialize-BackupEnvironment $EnvFile
try {
    $root = Get-BackupPath $BackupDirectory
    if (-not (Test-Path -LiteralPath $root -PathType Container)) { throw 'Backup directory does not exist.' }
    $manifestPath = Get-BackupPath (Join-Path $root 'manifest.json')
    $manifest = [IO.File]::ReadAllText($manifestPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
    if ($manifest.formatVersion -ne 1 -or $manifest.provider -ne 'local' -or $manifest.database.path -cne 'database.dump') { throw 'Unsupported backup manifest.' }
    $dump = Get-BackupPath (Join-Path $root 'database.dump')
    $objects = Get-BackupPath (Join-Path $root 'objects')
    if ((Get-Item -LiteralPath $dump).Length -ne [long]$manifest.database.size -or (Get-FileHash -LiteralPath $dump -Algorithm SHA256).Hash -cne $manifest.database.sha256) { throw 'Database dump size or checksum mismatch.' }
    if ((Get-BackupTextHash $manifest.database.storedFilesJson) -cne $manifest.database.storedFilesSha256 -or (Get-BackupTextHash $manifest.database.rowCountsJson) -cne $manifest.database.rowCountsSha256) { throw 'Database metadata or row-count checksum mismatch.' }
    Assert-BackupObjects $objects $manifest
    $target = Get-BackupPath $TargetFileRoot
    $configured = Get-BackupPath $script:BackupConfiguredRoot $script:BackupProjectRoot
    $original = Get-BackupPath ([string]$manifest.source.localFileRoot)
    foreach ($protected in @($root, $configured, $original)) {
        if ((Test-BackupPathInside $target $protected) -or (Test-BackupPathInside $protected $target)) { throw 'Restore file root must be separate from backup and existing uploads.' }
    }
    Assert-BackupNewDirectory $target
    if ($TargetDatabase -eq $script:BackupPgDatabase -or $TargetDatabase -eq $manifest.source.database) { throw 'Restore database must differ from current and source databases.' }
    if (-not $Execute) {
        Write-Output "Verified dump, metadata, row-count manifest and $(@($manifest.files).Count) objects. Plan: create NEW database $TargetDatabase and NEW file root $target. Database availability is checked only with -Execute."
        return
    }
    if ($env:MAINTENANCE_CONFIRMED -ne 'true') { throw 'Stop all business writes and AI ingestion, then set MAINTENANCE_CONFIRMED=true before executing the drill.' }
    $createDb = Get-BackupTool 'createdb'
    $pgRestore = Get-BackupTool 'pg_restore'
    $exists = Invoke-BackupQuery 'postgres' "SELECT 1 FROM pg_database WHERE datname='$TargetDatabase';"
    if ($exists) { throw 'Target database already exists. Choose a new _test database.' }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $report = @{
        status = 'FAILED'; targetDatabase = $TargetDatabase; targetFileRoot = $target
        databaseCreated = $false; databaseRestored = $false; databaseRowCountsVerified = $false
        storedFileMetadataVerified = $false; objectsVerified = 0
        databaseApplicationQueriesVerified = $false; loginAndFileWorkflowVerified = $false; accepted = $false
    }
    $reportPath = Join-Path $root ('restore-drill-result-' + [Guid]::NewGuid().ToString('N') + '.json')
    try {
        Assert-BackupNewDirectory $target
        & $createDb -w -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser --maintenance-db=postgres --template=template0 $TargetDatabase
        if ($LASTEXITCODE -ne 0) { throw 'Cannot create isolated database. No existing database was changed.' }
        $report.databaseCreated = $true
        & $pgRestore -w -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser --exit-on-error --no-owner --no-acl --dbname=$TargetDatabase $dump
        if ($LASTEXITCODE -ne 0) { throw 'Database restore failed. Isolated targets are retained for inspection.' }
        $report.databaseRestored = $true
        $state = Get-BackupDatabaseState $TargetDatabase
        if ($state.rowCountsSha256 -cne $manifest.database.rowCountsSha256) { throw 'Restored database row counts differ from the backup.' }
        $report.databaseRowCountsVerified = $true
        if ($state.storedFilesSha256 -cne $manifest.database.storedFilesSha256) { throw 'Restored stored_files metadata differs from the backup.' }
        $report.storedFileMetadataVerified = $true
        New-BackupDirectory $target
        foreach ($entry in @($manifest.files)) {
            $null = Get-BackupPath (Join-Path $objects $entry.path)
            [IO.File]::Copy((Join-Path $objects $entry.path), (Join-Path $target $entry.path), $false)
        }
        Assert-BackupObjects $target $manifest
        $report.objectsVerified = @($manifest.files).Count
        $report.status = 'MEASURED'
    } catch {
        $report.error = $_.Exception.Message
        throw
    } finally {
        $timer.Stop()
        $report.elapsedSeconds = $timer.Elapsed.TotalSeconds
        $report.within15Minutes = ($timer.Elapsed.TotalMinutes -lt 15)
        Write-BackupJson $reportPath $report
        Write-Output "Drill result: $reportPath. All isolated targets are retained."
    }
    Write-Output 'Database, table row counts, stored_files metadata and every local object verified. Login and application download workflows remain unverified; accepted=false.'
} finally { [Console]::OutputEncoding = $script:BackupPreviousOutputEncoding }
