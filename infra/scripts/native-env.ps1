$ErrorActionPreference = 'Stop'

function Import-NativeEnv([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { throw "Environment file missing: $Path" }
    foreach ($line in [IO.File]::ReadAllLines($Path, [Text.Encoding]::UTF8)) {
        if ($line -match '^\s*(#|$)') { continue }
        if ($line -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') { throw 'Invalid .env assignment (values are never executed)' }
        $name = $Matches[1]
        $value = $Matches[2].Trim()
        if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        [Environment]::SetEnvironmentVariable($name, $value, 'Process')
    }
}

function Get-NativeSetting([string]$Name, [string]$Default) {
    $value = [Environment]::GetEnvironmentVariable($Name, 'Process')
    if ([string]::IsNullOrWhiteSpace($value)) { return $Default }
    return $value
}

function Start-NativePostgres([string]$BinDir, [string]$DataDir, [string]$LogFile) {
    New-Item -ItemType Directory -Path (Split-Path -Parent $LogFile) -Force | Out-Null
    $arguments = @('-D',$DataDir,'-l',$LogFile,'-w','-t','60','start') | ForEach-Object { '"' + $_.Replace('"','\"') + '"' }
    # A separate hidden console keeps the server from inheriting the caller's output pipes.
    $launcher = Start-Process -FilePath (Join-Path $BinDir 'pg_ctl.exe') -ArgumentList $arguments -WindowStyle Hidden -PassThru
    if (-not $launcher.WaitForExit(65000)) { throw "PostgreSQL startup timed out; inspect $LogFile and pg_isready before retrying." }
    $launcher.Refresh()
    if ($launcher.ExitCode -ne 0) { throw "PostgreSQL startup failed (exit $($launcher.ExitCode)); check data directory $DataDir and log $LogFile." }
}

function Get-OwnedNativeProcess($Record) {
    $process = Get-Process -Id $Record.id -ErrorAction SilentlyContinue
    $native = Get-CimInstance Win32_Process -Filter "ProcessId=$($Record.id)" -ErrorAction SilentlyContinue
    if ($process -and $native -and $native.CreationDate.ToUniversalTime().Ticks.ToString() -eq $Record.started -and $native.ExecutablePath -eq $Record.executable) { return $process }
    return $null
}

function Stop-OwnedNativeProcess($Record) {
    $process = Get-OwnedNativeProcess $Record
    if ($process) {
        # Windows venv redirectors have a child interpreter; stop the verified tree.
        & taskkill.exe /PID $process.Id /T /F *> $null
        if ($LASTEXITCODE -ne 0 -and (Get-OwnedNativeProcess $Record)) { throw "Could not stop $($Record.name)" }
    }
}
