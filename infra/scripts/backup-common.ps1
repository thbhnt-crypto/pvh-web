$ErrorActionPreference = 'Stop'

function Initialize-BackupEnvironment([string]$EnvFile) {
    $script:BackupProjectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
    . (Join-Path $PSScriptRoot 'native-env.ps1')
    if ($EnvFile) { Import-NativeEnv $EnvFile }
    elseif (Test-Path -LiteralPath (Join-Path $script:BackupProjectRoot '.env')) {
        Import-NativeEnv (Join-Path $script:BackupProjectRoot '.env')
    }
    $script:BackupPgHost = Get-NativeSetting 'POSTGRES_HOST' (Get-NativeSetting 'PGHOST' '127.0.0.1')
    $script:BackupPgPort = Get-NativeSetting 'POSTGRES_PORT' (Get-NativeSetting 'PGPORT' '5432')
    $script:BackupPgUser = Get-NativeSetting 'POSTGRES_USER' (Get-NativeSetting 'PGUSER' 'postgres')
    $script:BackupPgDatabase = Get-NativeSetting 'POSTGRES_DB' (Get-NativeSetting 'PGDATABASE' 'thptphanvanhon')
    $script:BackupPgBin = Get-NativeSetting 'NATIVE_PG_BIN' ''
    $script:BackupConfiguredRoot = Get-NativeSetting 'STORAGE_LOCAL_ROOT' 'data/uploads'
    if ((Get-NativeSetting 'STORAGE_PROVIDER' 'local') -ne 'local') { throw 'This backup supports STORAGE_PROVIDER=local only.' }
    if ($script:BackupPgPort -notmatch '^\d{1,5}$' -or [int]$script:BackupPgPort -gt 65535 -or [int]$script:BackupPgPort -lt 1) { throw 'Invalid PostgreSQL port.' }
    $password = Get-NativeSetting 'POSTGRES_PASSWORD' (Get-NativeSetting 'PGPASSWORD' '')
    if ($password) { $env:PGPASSWORD = $password }
    $env:PGCONNECT_TIMEOUT = '5'
    $env:PGCLIENTENCODING = 'UTF8'
    # Native psql output must retain Vietnamese metadata on Windows PowerShell 5.1.
    $script:BackupPreviousOutputEncoding = [Console]::OutputEncoding
    [Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
}

function Get-BackupTool([string]$Name) {
    foreach ($dir in @($script:BackupPgBin, 'C:/pvh-native/postgres17/pgsql/bin', 'D:/pvh-native/postgres17/pgsql/bin')) {
        if ($dir) {
            $path = Join-Path $dir ($Name + '.exe')
            if (Test-Path -LiteralPath $path -PathType Leaf) { return (Resolve-Path -LiteralPath $path).Path }
        }
    }
    $command = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue
    if (-not $command) { throw "Missing PostgreSQL tool: $Name. Set NATIVE_PG_BIN or PATH." }
    return $command.Source
}

function Get-BackupPath([string]$Path, [string]$Base = '') {
    if ([string]::IsNullOrWhiteSpace($Path)) { throw 'A file-system path is required.' }
    if (-not [IO.Path]::IsPathRooted($Path)) {
        if (-not $Base) { $Base = (Get-Location).Path }
        $Path = Join-Path $Base $Path
    }
    $full = [IO.Path]::GetFullPath($Path)
    if ($full.StartsWith('\\')) { throw 'Use a local disk path, not a network share.' }
    $driveRoot = [IO.Path]::GetPathRoot($full)
    if ($full -ne $driveRoot) { $full = $full.TrimEnd([char[]]'\/') }
    $probe = $full
    while ($probe) {
        if (Test-Path -LiteralPath $probe) {
            $item = Get-Item -LiteralPath $probe -Force
            if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Linked paths are not allowed in backup or restore targets.' }
        }
        $parent = [IO.Directory]::GetParent($probe)
        if ($null -eq $parent) { break }
        $probe = $parent.FullName
    }
    return $full
}

function Test-BackupPathInside([string]$Path, [string]$Root) {
    return $Path.Equals($Root, [StringComparison]::OrdinalIgnoreCase) -or
        $Path.StartsWith($Root.TrimEnd([char[]]'\/') + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)
}

function Assert-BackupNewDirectory([string]$Path) {
    $null = Get-BackupPath $Path
    if (Test-Path -LiteralPath $Path) { throw 'The target directory already exists; choose a new directory.' }
    $parent = [IO.Directory]::GetParent($Path)
    if ($null -eq $parent -or -not (Test-Path -LiteralPath $parent.FullName -PathType Container)) { throw 'The target parent directory must already exist.' }
}

function New-BackupDirectory([string]$Path) {
    Assert-BackupNewDirectory $Path
    $null = [IO.Directory]::CreateDirectory($Path)
    $null = Get-BackupPath $Path
}

function Get-BackupTextHash([string]$Text) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Text)))).Replace('-', '') }
    finally { $sha.Dispose() }
}

function Write-BackupJson([string]$Path, $Value) {
    $null = Get-BackupPath $Path
    $stream = [IO.File]::Open($Path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes(($Value | ConvertTo-Json -Depth 15))
        $stream.Write($bytes, 0, $bytes.Length)
    } finally { $stream.Dispose() }
}

function Invoke-BackupQuery([string]$Database, [string]$Sql) {
    $psql = Get-BackupTool 'psql'
    $output = @(& $psql -X -q -w -h $script:BackupPgHost -p $script:BackupPgPort -U $script:BackupPgUser -d $Database -A -t -v ON_ERROR_STOP=1 -c ("SET TIME ZONE 'UTC'; SET datestyle TO 'ISO, YMD'; " + $Sql))
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL verification query failed.' }
    return ($output -join "`n").Trim()
}

function Get-BackupDatabaseState([string]$Database) {
    $metadata = Invoke-BackupQuery $Database "SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY f.id), '[]'::jsonb)::text FROM public.stored_files f;"
    $queries = Invoke-BackupQuery $Database "SELECT format('SELECT %L AS table_name, count(*) AS row_count FROM %I.%I', c.relname, n.nspname, c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname;"
    if (-not $queries) { throw 'The application database has no public tables.' }
    $countsSql = "SELECT jsonb_object_agg(table_name, row_count)::text FROM (" + (($queries -split "`n") -join ' UNION ALL ') + ') counts;'
    $counts = Invoke-BackupQuery $Database $countsSql
    return @{ storedFilesJson = $metadata; storedFilesSha256 = (Get-BackupTextHash $metadata); rowCountsJson = $counts; rowCountsSha256 = (Get-BackupTextHash $counts) }
}

function Expand-BackupArray($Value) {
    if ($null -eq $Value) { return @() }
    if ($Value -is [System.Array]) { return $Value }
    return @($Value)
}

function Get-BackupLocalObjects([string]$Root, [string]$MetadataJson) {
    if (-not (Test-Path -LiteralPath $Root -PathType Container)) { throw 'The local upload root does not exist.' }
    $null = Get-BackupPath $Root
    $metadata = Expand-BackupArray ($MetadataJson | ConvertFrom-Json)
    $referenced = @{}
    foreach ($entry in $metadata) {
        if ($null -eq $entry) { continue }
        if ($entry.bucket_name -ne 'local' -or [string]$entry.id -cne [string]$entry.object_key -or [string]$entry.id -notmatch '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') { throw 'Database contains unsupported storage metadata; local UUID objects are required.' }
        if ($referenced.ContainsKey([string]$entry.id)) { throw 'Duplicate stored-file metadata.' }
        $referenced[[string]$entry.id] = $entry
    }
    $objects = @()
    foreach ($file in @(Get-ChildItem -LiteralPath $Root -Force)) {
        if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $file.Name -notmatch '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') { throw 'The upload root must contain only regular UUID object files, without links or subdirectories.' }
        $entry = $referenced[$file.Name]
        if ($null -ne $entry -and [long]$entry.file_size -ne $file.Length) { throw 'A local object does not match its database file_size.' }
        $objects += @{ path = $file.Name; size = $file.Length; sha256 = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash; referenced = ($null -ne $entry) }
        $referenced.Remove($file.Name)
    }
    if ($referenced.Count -ne 0) { throw 'Database references missing local objects.' }
    return $objects
}

function Assert-BackupObjects([string]$Root, $Manifest) {
    $actual = @(Expand-BackupArray (Get-BackupLocalObjects $Root ([string]$Manifest.database.storedFilesJson)))
    $expected = @(Expand-BackupArray $Manifest.files)
    if ($actual.Count -ne $expected.Count) { throw 'Local object count differs from the manifest.' }
    $seen = @{}
    foreach ($entry in $expected) {
        if ($entry.path -notmatch '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' -or $seen.ContainsKey([string]$entry.path)) { throw 'Invalid or duplicate object path in manifest.' }
        $seen[[string]$entry.path] = $true
        $matches = @($actual | Where-Object { $_.path -ceq $entry.path })
        if ($matches.Count -ne 1 -or $matches[0].size -ne [long]$entry.size -or $matches[0].sha256 -cne $entry.sha256 -or $matches[0].referenced -ne [bool]$entry.referenced) { throw 'Local object hash, size, or metadata differs from the manifest.' }
    }
}
