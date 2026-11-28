[CmdletBinding()]
param(
    [ValidateSet('Start','Stop','Status','Preflight')][string]$Action = 'Start',
    [string]$EnvFile = '',
    [switch]$SkipBuild,
    [switch]$WithAI,
    # Old school site processes (Node 8800 + Python 5180). Off by default since CLAUDE-M5:
    # the portal HTML is served by the frontend and the library is React at /thu-vien-so/.
    [switch]$WithLegacySchoolSite
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'native-env.ps1')
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtimeRoot = Join-Path $projectRoot '.runtime'
$manifestPath = Join-Path $runtimeRoot 'demo-processes.json'
$records = @()
if (Test-Path -LiteralPath $manifestPath) { $records = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json }

if ($Action -in @('Stop','Status')) {
    foreach ($record in $records) {
        $process = Get-OwnedNativeProcess $record
        if ($Action -eq 'Stop' -and $process) { Stop-OwnedNativeProcess $record; Write-Host "Stopped $($record.name)" }
        elseif ($Action -eq 'Status') { Write-Host "$($record.name): $(if ($process) { 'running' } else { 'stopped' })" }
    }
    if ($Action -eq 'Stop' -and (Test-Path -LiteralPath $manifestPath)) { Remove-Item -LiteralPath $manifestPath }
    if (-not $records.Count) { Write-Host 'No demo processes registered.' }
    return
}

if (-not $EnvFile) { $EnvFile = Join-Path $projectRoot '.env' }
if (-not (Test-Path -LiteralPath $EnvFile)) { Copy-Item -LiteralPath (Join-Path $projectRoot '.env.example') -Destination $EnvFile }
Import-NativeEnv $EnvFile
$pgBin = Get-NativeSetting 'NATIVE_PG_BIN' 'D:/pvh-native/postgres17/pgsql/bin'
$pgData = Get-NativeSetting 'NATIVE_PG_DATA' 'D:/pvh-native/postgres17/data'
$env:PATH = "$pgBin;$env:PATH"
$env:PGPASSWORD = [Environment]::GetEnvironmentVariable('POSTGRES_PASSWORD','Process')
$env:PGCONNECT_TIMEOUT = '3'
$dbHost = Get-NativeSetting 'POSTGRES_HOST' '127.0.0.1'
$dbPort = Get-NativeSetting 'POSTGRES_PORT' '55432'
$dbName = Get-NativeSetting 'POSTGRES_DB' 'thptphanvanhon'
$dbUser = Get-NativeSetting 'POSTGRES_USER' 'postgres'
$backendPort = [int](Get-NativeSetting 'SERVER_PORT' '8080')
$frontendPort = [int](Get-NativeSetting 'FRONTEND_PORT' '5173')
$mailPort = [int](Get-NativeSetting 'MAIL_PORT' '1025')
$mailWebPort = [int](Get-NativeSetting 'MAILPIT_WEB_PORT' '8025')
$mailpit = Get-NativeSetting 'MAILPIT_EXE' 'D:/pvh-native/mailpit/mailpit.exe'
$java = (Get-Command java.exe -ErrorAction Stop).Source
$node = (Get-Command node.exe -ErrorAction Stop).Source
if (-not (Test-Path -LiteralPath $mailpit)) { throw "Native Mailpit missing. Set MAILPIT_EXE in .env. See SETUP.md." }
if ($dbHost -notin @('127.0.0.1','localhost','::1')) { throw 'Demo launcher only manages loopback PostgreSQL.' }
if ($dbName -match '(?i)(prod|_test$)') { throw 'Demo launcher refuses production/test databases.' }
if ((Get-NativeSetting 'STORAGE_PROVIDER' 'local') -ne 'local') { throw 'Native demo requires STORAGE_PROVIDER=local.' }
$env:STORAGE_LOCAL_ROOT = Get-NativeSetting 'STORAGE_LOCAL_ROOT' (Join-Path $projectRoot 'data/uploads')
if (-not [IO.Path]::IsPathRooted($env:STORAGE_LOCAL_ROOT)) { $env:STORAGE_LOCAL_ROOT = [IO.Path]::GetFullPath((Join-Path $projectRoot $env:STORAGE_LOCAL_ROOT)) }
$env:DATABASE_URL = "jdbc:postgresql://${dbHost}:${dbPort}/${dbName}"
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SPRING_PROFILES_ACTIVE = 'demo'
$env:MAVEN_OPTS = '-Xmx384m'
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
# School portal HTML (phan-van-hon-local/web-chinh/public) is served by the frontend; library is React at /thu-vien-so/.
# -WithLegacySchoolSite starts the old Node 8800 + Python 5180 processes for comparison only.
$schoolRoot = Join-Path $projectRoot 'phan-van-hon-local'
$schoolPython = Join-Path $schoolRoot '.venv/Scripts/python.exe'
$schoolPort = [int](Get-NativeSetting 'SCHOOL_SITE_PORT' '8800')
$libraryPort = [int](Get-NativeSetting 'SCHOOL_LIBRARY_PORT' '5180')
if ($WithLegacySchoolSite -and -not (Test-Path -LiteralPath $schoolPython)) { throw 'Missing phan-van-hon-local/.venv. Run: py -3.12 -m venv phan-van-hon-local/.venv, then pip install -r phan-van-hon-local/requirements.txt.' }
$python = Join-Path $projectRoot 'ai-service/.venv/Scripts/python.exe'
if ($WithAI -and -not (Test-Path -LiteralPath $python)) { throw 'Create ai-service/.venv and install requirements first.' }
if (-not $WithAI -and (Get-NativeSetting 'AI_INGESTION_ENABLED' 'false') -eq 'true') { throw 'AI ingestion enabled but -WithAI is missing.' }
if ($WithAI) {
    Push-Location (Join-Path $projectRoot 'ai-service')
    try { & $python -X utf8 -c 'from app.encoder_setup import verify_model; verify_model()'; $encoderExit = $LASTEXITCODE }
    finally { Pop-Location }
    if ($encoderExit -ne 0) { throw 'Prepare local encoder first: cd ai-service; .venv\Scripts\python.exe -X utf8 -m app.encoder_setup' }
    $env:AI_INGESTION_ENABLED = 'true'
}

& (Join-Path $pgBin 'pg_isready.exe') -h $dbHost -p $dbPort -U $dbUser -d $dbName *> $null
if ($LASTEXITCODE -ne 0 -and $Action -eq 'Start') {
    Start-NativePostgres $pgBin $pgData (Join-Path $pgData 'native-demo.log')
}
$check = "select current_setting('server_version_num')::int/10000=17 and exists(select 1 from pg_extension where extname='vector');"
$ready = $check | & (Join-Path $pgBin 'psql.exe') -X -w -h $dbHost -p $dbPort -U $dbUser -d $dbName -At -v ON_ERROR_STOP=1
if ($LASTEXITCODE -ne 0 -or $ready.Trim() -ne 't') { throw 'PostgreSQL17/pgvector preflight failed. See SETUP.md.' }
if ($Action -eq 'Preflight') { Write-Host 'Native dependencies ready; no models loaded and no paid request made.'; return }
if (@($records | Where-Object { Get-OwnedNativeProcess $_ }).Count) { throw 'Demo already registered. Use -Action Status or Stop first.' }
$ports = @($backendPort,$frontendPort,$mailPort,$mailWebPort)
if ($WithLegacySchoolSite) { $ports += @($schoolPort,$libraryPort) }
if ($WithAI) { $ports += 8000 }
foreach ($port in $ports) {
    if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) { throw "Port $port is occupied; no process was killed." }
}
New-Item -ItemType Directory -Path $runtimeRoot -Force | Out-Null
if (-not $SkipBuild) {
    Push-Location $projectRoot
    try {
        if (-not (Test-Path 'frontend/node_modules')) { & npm.cmd --prefix frontend ci; if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' } }
        & npm.cmd --prefix frontend run build
        if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
        Push-Location backend
        try { & .\mvnw.cmd package '-DskipTests'; if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' } }
        finally { Pop-Location }
    } finally { Pop-Location }
}
$jar = Get-ChildItem -LiteralPath (Join-Path $projectRoot 'backend/target') -Filter '*.jar' | Where-Object { $_.Name -notmatch '\.original$' } | Select-Object -First 1
if (-not $jar -or -not (Test-Path (Join-Path $projectRoot 'frontend/dist/index.html'))) { throw 'Build artifacts missing; start without -SkipBuild.' }
$records = @()
function Start-DemoProcess([string]$Name,[string]$Executable,[string[]]$Arguments,[string]$Directory) {
    $quoted = @($Arguments | ForEach-Object { '"' + $_.Replace('"','\"') + '"' })
    $process = Start-Process -FilePath $Executable -ArgumentList $quoted -WorkingDirectory $Directory -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $runtimeRoot "$Name.out.log") -RedirectStandardError (Join-Path $runtimeRoot "$Name.err.log")
    $native = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)"
    if (-not $native) { throw "$Name exited immediately." }
    $script:records += [pscustomobject]@{ name=$Name; id=$process.Id; started=$native.CreationDate.ToUniversalTime().Ticks.ToString(); executable=$native.ExecutablePath }
    ConvertTo-Json -InputObject @($script:records) | Set-Content -LiteralPath $manifestPath -Encoding UTF8
}
function Wait-DemoHttp([string]$Url,[int]$Seconds) {
    $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        foreach ($record in $script:records) { if (-not (Get-OwnedNativeProcess $record)) { throw "$($record.name) exited; inspect .runtime logs." } }
        try { $result=Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3; if ($result.StatusCode -eq 200) { return } } catch { }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Readiness timeout: $Url"
}
try {
    Start-DemoProcess 'mailpit' $mailpit @('--listen',"127.0.0.1:$mailWebPort",'--smtp',"127.0.0.1:$mailPort",'--disable-version-check','--database',(Join-Path $runtimeRoot 'mailpit.db')) $projectRoot
    Wait-DemoHttp "http://127.0.0.1:$mailWebPort/livez" 20
    Start-DemoProcess 'backend' $java @('-Xmx384m','-jar',('target/'+$jar.Name)) (Join-Path $projectRoot 'backend')
    Wait-DemoHttp "http://127.0.0.1:$backendPort/actuator/health/readiness" 120
    if ($WithAI) {
        Start-DemoProcess 'ai-api' $python @('-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8000') (Join-Path $projectRoot 'ai-service')
        Wait-DemoHttp 'http://127.0.0.1:8000/health/ready' 120
        Start-DemoProcess 'ai-worker' $python @('-m','app.worker') (Join-Path $projectRoot 'ai-service')
    }
    if ($WithLegacySchoolSite) {
        $env:PUBLIC_ORIGIN = "http://127.0.0.1:$frontendPort"
        $env:SCHOOL_SITE_PORT = "$schoolPort"
        $env:SCHOOL_SITE = 'node'
        Start-DemoProcess 'school-site' $schoolPython @('-X','utf8','scripts/run_local.py','--no-browser','--portal-port',"$schoolPort",'--library-port',"$libraryPort") $schoolRoot
        Wait-DemoHttp "http://127.0.0.1:$schoolPort/thu-vien-so/api/status" 120
    } else {
        Remove-Item Env:SCHOOL_SITE -ErrorAction SilentlyContinue
    }
    Start-DemoProcess 'frontend' $node @((Join-Path $projectRoot 'frontend/node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port',"$frontendPort",'--strictPort') (Join-Path $projectRoot 'frontend')
    Wait-DemoHttp "http://127.0.0.1:$frontendPort" 30
    Write-Host "Demo ready: http://127.0.0.1:$frontendPort (school portal /, library /thu-vien-so/, internal portal /login) ; mailbox: http://127.0.0.1:$mailWebPort"
    Write-Host 'Stop: powershell -File infra/scripts/native-demo.ps1 -Action Stop (PostgreSQL is retained).'
} catch {
    foreach ($record in $records) { Stop-OwnedNativeProcess $record }
    if (Test-Path -LiteralPath $manifestPath) { Remove-Item -LiteralPath $manifestPath }
    throw
}
