<#
.SYNOPSIS
    Thực thi tự động toàn bộ diễn tập Phần D (NF-04 Sao lưu/Khôi phục, NF-05 Cài máy mới 3 kịch bản gồm tự initdb khi thiếu PG_VERSION + đồng bộ .env, TH-10 Kiểm gói mã nguồn)
    và xuất minh chứng JSON vào thư mục evidence/AGY-BE-M6/.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$EvidenceDir,
    [string]$BaseUrl = 'http://127.0.0.1:8180'
)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
. (Join-Path $projectRoot 'infra/scripts/native-env.ps1')
Import-NativeEnv (Join-Path $projectRoot '.env')

$psql = 'C:\pvh-native\postgres17\pgsql\bin\psql.exe'
$env:PGPASSWORD = Get-NativeSetting 'POSTGRES_PASSWORD' 'postgres'
$env:PGCLIENTENCODING = 'UTF8'
$dbHost = Get-NativeSetting 'POSTGRES_HOST' '127.0.0.1'
$dbPort = Get-NativeSetting 'POSTGRES_PORT' '55432'
$dbUser = Get-NativeSetting 'POSTGRES_USER' 'postgres'

New-Item -ItemType Directory -Path $EvidenceDir -Force | Out-Null

Write-Host "[Part D - 1/4] Tải lên 1 tệp PDF mẫu vào :8180 để kiểm chứng SHA-256 sao lưu/khôi phục (NF-04) ..."
$sess = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/csrf" -WebSession $sess -UseBasicParsing | Out-Null
$csrf = [Uri]::UnescapeDataString(($sess.Cookies.GetCookies($BaseUrl) | Where-Object { $_.Name -eq 'XSRF-TOKEN' } | Select-Object -First 1).Value)
Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/login" -Method POST -Headers @{ 'Content-Type' = 'application/json'; 'X-XSRF-TOKEN' = $csrf } `
    -Body '{"username":"demo_school_staff_0049","password":"Demo@2026"}' -WebSession $sess -UseBasicParsing | Out-Null

$csrf2 = [Uri]::UnescapeDataString(($sess.Cookies.GetCookies($BaseUrl) | Where-Object { $_.Name -eq 'XSRF-TOKEN' } | Select-Object -First 1).Value)
$pdfBytes = [Text.Encoding]::ASCII.GetBytes("%PDF-1.4`n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj`n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj`n3 0 obj<</Type/Page/MediaBox[0 0 200 200]/Parent 2 0 R>>endobj`nxref`n0 4`n0000000000 65535 f `n0000000009 00000 n `n0000000052 00000 n `n0000000101 00000 n `ntrailer<</Size 4/Root 1 0 R>>`nstartxref`n164`n%%EOF`n")
$origSha = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($pdfBytes)).Replace('-', '').ToLowerInvariant()

$boundary = "----DrillBoundary$([Guid]::NewGuid().ToString('N'))"
$headerBytes = [Text.Encoding]::UTF8.GetBytes("--$boundary`r`nContent-Disposition: form-data; name=`"file`"; filename=`"kt-nf04-drill.pdf`"`r`nContent-Type: application/pdf`r`n`r`n")
$footerBytes = [Text.Encoding]::UTF8.GetBytes("`r`n--$boundary--`r`n")
$ms = New-Object IO.MemoryStream
$ms.Write($headerBytes, 0, $headerBytes.Length)
$ms.Write($pdfBytes, 0, $pdfBytes.Length)
$ms.Write($footerBytes, 0, $footerBytes.Length)
$upResp = Invoke-WebRequest -Uri "$BaseUrl/api/v1/files" -Method POST `
    -Headers @{ 'X-XSRF-TOKEN' = $csrf2; 'Content-Type' = "multipart/form-data; boundary=$boundary" } `
    -Body $ms.ToArray() -WebSession $sess -UseBasicParsing
$uploadedId = (($upResp.Content | ConvertFrom-Json).data.id)

$liveUploadsDir = Join-Path $projectRoot 'backend/data/uploads'
if (-not (Test-Path -LiteralPath $liveUploadsDir)) {
    $liveUploadsDir = Join-Path $projectRoot (Get-NativeSetting 'STORAGE_LOCAL_ROOT' 'data/uploads')
}

$backupDir = Join-Path $projectRoot '.backups/m6-nf04-drill'
$restoreUploads = Join-Path $projectRoot '.runtime/m6-nf04-restore-uploads'
$setupUploads = Join-Path $projectRoot '.runtime/m6-nf05-restore-uploads'
$drillEnvPreexisting = Join-Path $projectRoot '.runtime/m6-nf05-preexisting.env'
$initdbRoot = Join-Path ([IO.Path]::GetTempPath()) 'pvh-m6-initdb-drill'
$initdbDataDir = Join-Path $initdbRoot 'postgres17/data'
$initdbEnvFile = Join-Path $initdbRoot 'clean-machine.env'

foreach ($d in @($backupDir, $restoreUploads, $setupUploads, $initdbRoot)) {
    if (Test-Path -LiteralPath $d) { Remove-Item -LiteralPath $d -Recurse -Force }
}
if (Test-Path -LiteralPath $drillEnvPreexisting) { Remove-Item -LiteralPath $drillEnvPreexisting -Force }

$restoreDb = 'thptphanvanhon_restore_m6_demo'
$freshDb = 'thptphanvanhon_fresh_m6_demo'
$fromBackupDb = 'thptphanvanhon_clone_m6_demo'
$initdbDb = 'thptphanvanhon_initdb_m6_demo'

try {
    Write-Host "[Part D - 2/4] Chạy backup.ps1 (-Online) & restore.ps1 sang $restoreDb ..."
    $backupJson = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $projectRoot 'infra/scripts/backup.ps1') `
        -OutputDirectory $backupDir -Database 'thptphanvanhon_codex' -LocalFileRoot $liveUploadsDir -Online) -join "`n" | ConvertFrom-Json

    $restoreJson = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $projectRoot 'infra/scripts/restore.ps1') `
        -BackupDir $backupDir -TargetDatabase $restoreDb -TargetUploadsDir $restoreUploads -Force) -join "`n" | ConvertFrom-Json

    # Khởi chạy backend tạm trên cổng 18280 nối vào DB đã khôi phục để đăng nhập + đọc học bạ + tải lại tệp đối chiếu SHA-256
    $jar = Get-ChildItem -LiteralPath (Join-Path $projectRoot 'backend/target') -Filter '*.jar' | Where-Object { $_.Name -notmatch '\.original$' } | Select-Object -First 1
    $javaExe = (Get-Command java.exe -ErrorAction Stop).Source
    $env:DATABASE_URL = "jdbc:postgresql://${dbHost}:${dbPort}/${restoreDb}"
    $env:POSTGRES_DB = $restoreDb
    $env:SPRING_PROFILES_ACTIVE = 'demo'
    $env:SERVER_PORT = '18280'
    $env:STORAGE_LOCAL_ROOT = $restoreUploads
    $env:PORTAL_NEWS_SYNC_ENABLED = 'false'
    $env:LIBRARY_DAILY_JOB_ENABLED = 'false'
    $env:EXAMBANK_AUTO_IMPORT_ON_STARTUP = 'false'

    $outLog = Join-Path $projectRoot '.runtime/nf04-18280.out.log'
    $errLog = Join-Path $projectRoot '.runtime/nf04-18280.err.log'
    $proc = Start-Process -FilePath $javaExe -ArgumentList @('-Xmx512m', '-jar', ('target/' + $jar.Name)) `
        -WorkingDirectory (Join-Path $projectRoot 'backend') -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $outLog -RedirectStandardError $errLog
    try {
        $ready = $false
        $dl = [DateTime]::UtcNow.AddSeconds(120)
        while ([DateTime]::UtcNow -lt $dl) {
            if ($proc.HasExited) { throw "Backend khôi phục thoát sớm: $(Get-Content $errLog -Tail 20)" }
            try {
                $r = Invoke-WebRequest -Uri 'http://127.0.0.1:18280/api/v1/portal/home' -UseBasicParsing -TimeoutSec 3
                if ($r.StatusCode -eq 200) { $ready = $true; break }
            } catch { }
            Start-Sleep -Seconds 2
        }
        if (-not $ready) { throw 'Timeout chờ cổng 18280.' }

        $s2 = New-Object Microsoft.PowerShell.Commands.WebRequestSession
        Invoke-WebRequest -Uri 'http://127.0.0.1:18280/api/v1/auth/csrf' -WebSession $s2 -UseBasicParsing | Out-Null
        $c2 = [Uri]::UnescapeDataString(($s2.Cookies.GetCookies('http://127.0.0.1:18280') | Where-Object { $_.Name -eq 'XSRF-TOKEN' } | Select-Object -First 1).Value)
        $loginR = Invoke-WebRequest -Uri 'http://127.0.0.1:18280/api/v1/auth/login' -Method POST `
            -Headers @{ 'Content-Type' = 'application/json'; 'X-XSRF-TOKEN' = $c2 } `
            -Body '{"username":"demo_school_staff_0043","password":"Demo@2026"}' -WebSession $s2 -UseBasicParsing
        $stuId = ("SELECT s.id FROM students s JOIN users u ON u.id = s.id WHERE u.username = 'demo_school_student_0339' LIMIT 1;" | & $psql -X -w -q -A -t -h $dbHost -p $dbPort -U $dbUser -d $restoreDb).Trim()
        $transR = Invoke-WebRequest -Uri "http://127.0.0.1:18280/api/v1/grading/students/$stuId/transcript" -WebSession $s2 -UseBasicParsing
        $transYears = @(($transR.Content | ConvertFrom-Json).data.years).Count

        # Đăng nhập tài khoản người tải lên để tải tệp và đối chiếu SHA-256
        $s3 = New-Object Microsoft.PowerShell.Commands.WebRequestSession
        Invoke-WebRequest -Uri 'http://127.0.0.1:18280/api/v1/auth/csrf' -WebSession $s3 -UseBasicParsing | Out-Null
        $c3 = [Uri]::UnescapeDataString(($s3.Cookies.GetCookies('http://127.0.0.1:18280') | Where-Object { $_.Name -eq 'XSRF-TOKEN' } | Select-Object -First 1).Value)
        Invoke-WebRequest -Uri 'http://127.0.0.1:18280/api/v1/auth/login' -Method POST `
            -Headers @{ 'Content-Type' = 'application/json'; 'X-XSRF-TOKEN' = $c3 } `
            -Body '{"username":"demo_school_staff_0049","password":"Demo@2026"}' -WebSession $s3 -UseBasicParsing | Out-Null
        $dlFile = Join-Path $projectRoot '.runtime/nf04-downloaded.pdf'
        Invoke-WebRequest -Uri "http://127.0.0.1:18280/api/v1/files/$uploadedId" -WebSession $s3 -OutFile $dlFile -UseBasicParsing
        $restoredSha = (Get-FileHash -LiteralPath $dlFile -Algorithm SHA256).Hash.ToLowerInvariant()
        Remove-Item -LiteralPath $dlFile -Force -ErrorAction SilentlyContinue
    } finally {
        if ($proc -and -not $proc.HasExited) { & taskkill.exe /PID $proc.Id /T /F *> $null }
    }

    $nf04Report = [ordered]@{
        testId                     = 'NF-04'
        sourceDatabase             = 'thptphanvanhon_codex'
        restoredDatabase           = $restoreDb
        dumpSizeBytes              = $backupJson.database.size
        dumpSha256                 = $backupJson.database.sha256
        rowCountsSha256Match       = ($backupJson.database.rowCountsSha256 -ceq $restoreJson.rowCountsSha256)
        storedFilesMetadataMatch   = [bool]$restoreJson.storedFilesMetadataVerified
        objectsCount               = $restoreJson.objectsRestoredCount
        uploadedFileId             = $uploadedId
        originalFileSha256         = $origSha
        downloadedRestoredSha256   = $restoredSha
        downloadedFileSha256Match  = ($origSha -ceq $restoredSha)
        loginStatusOnRestoredDb    = $loginR.StatusCode
        transcriptYearsOnRestoredDb= $transYears
        passed                     = (($origSha -ceq $restoredSha) -and ($loginR.StatusCode -eq 200) -and ($transYears -ge 3) -and [bool]$restoreJson.rowCountsVerified)
    }
    [IO.File]::WriteAllText((Join-Path $EvidenceDir 'nf-04-backup-restore.json'), (($nf04Report | ConvertTo-Json -Depth 6) + "`n"), (New-Object Text.UTF8Encoding($false)))

    Write-Host "[Part D - 3/4] Chạy setup-new-machine.ps1 ở 3 kịch bản (Fresh Seed với .env tồn tại trước, -FromBackup, và thư mục PG mới chưa có PG_VERSION tự initdb trên cổng 55433) (NF-05) ..."
    New-Item -ItemType Directory -Path (Join-Path $projectRoot '.runtime') -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $projectRoot '.env.example') -Destination $drillEnvPreexisting -Force

    $freshOut = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $projectRoot 'infra/scripts/setup-new-machine.ps1') `
        -EnvFile $drillEnvPreexisting -Database $freshDb -VerifyPort 18281 -BackendOnly -SkipBuild -ForceRecreateDb)
    $joinedFresh = $freshOut -join "`n"
    $idxFreshStart = $joinedFresh.LastIndexOf('{', $joinedFresh.LastIndexOf('"status"'))
    $freshObj = $joinedFresh.Substring($idxFreshStart) | ConvertFrom-Json

    $cloneOut = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $projectRoot 'infra/scripts/setup-new-machine.ps1') `
        -EnvFile $drillEnvPreexisting -Database $fromBackupDb -FromBackup $backupDir -UploadsDir $setupUploads -VerifyPort 18282 -BackendOnly -SkipBuild -ForceRecreateDb)
    $joinedClone = $cloneOut -join "`n"
    $idxCloneStart = $joinedClone.LastIndexOf('{', $joinedClone.LastIndexOf('"status"'))
    $cloneObj = $joinedClone.Substring($idxCloneStart) | ConvertFrom-Json

    New-Item -ItemType Directory -Path $initdbRoot -Force | Out-Null
    $pgVerBeforeInitdb = Test-Path -LiteralPath (Join-Path $initdbDataDir 'PG_VERSION')
    $initdbOut = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $projectRoot 'infra/scripts/setup-new-machine.ps1') `
        -EnvFile $initdbEnvFile -PgDataDir $initdbDataDir -PgPort 55433 -Database $initdbDb -VerifyPort 18283 -BackendOnly -SkipBuild -StopPostgresOnExit)
    $joinedInitdb = $initdbOut -join "`n"
    $idxInitdbStart = $joinedInitdb.LastIndexOf('{', $joinedInitdb.LastIndexOf('"status"'))
    $initdbObj = $joinedInitdb.Substring($idxInitdbStart) | ConvertFrom-Json
    $pgVerAfterInitdb = Test-Path -LiteralPath (Join-Path $initdbDataDir 'PG_VERSION')

    $nf05Report = [ordered]@{
        testId                        = 'NF-05'
        freshSetup                    = $freshObj
        preexistingEnvDbUpdatedOnFresh= ($freshObj.envPostgresDb -ceq $freshDb)
        fromBackupSetup               = $cloneObj
        preexistingEnvDbUpdatedOnClone= ($cloneObj.envPostgresDb -ceq $fromBackupDb)
        initdbBrandNewClusterSetup    = $initdbObj
        pgVersionExistedBeforeInitdb  = $pgVerBeforeInitdb
        pgVersionCreatedByInitdb      = $pgVerAfterInitdb
        readmeDocumented              = [bool](Select-String -Path (Join-Path $projectRoot 'README.md') -Pattern 'setup-new-machine\.ps1' -Quiet)
        passed                        = (
            ($freshObj.status -eq 'READY') -and ($freshObj.loginStatus -eq 200) -and ($freshObj.envPostgresDb -ceq $freshDb) -and
            ($cloneObj.status -eq 'READY') -and ($cloneObj.loginStatus -eq 200) -and ($cloneObj.envPostgresDb -ceq $fromBackupDb) -and
            (-not $pgVerBeforeInitdb) -and $pgVerAfterInitdb -and ($initdbObj.pgDataInitialized -eq $true) -and
            ($initdbObj.status -eq 'READY') -and ($initdbObj.loginStatus -eq 200) -and ($initdbObj.envPostgresDb -ceq $initdbDb)
        )
    }
    [IO.File]::WriteAllText((Join-Path $EvidenceDir 'nf-05-setup-new-machine.json'), (($nf05Report | ConvertTo-Json -Depth 6) + "`n"), (New-Object Text.UTF8Encoding($false)))

    Write-Host "[Part D - 4/4] Chạy kiểm gói mã nguồn TH-10 (check_source_package.py) ..."
    $pyExe = if (Get-Command py.exe -ErrorAction SilentlyContinue) { 'py' } else { 'python' }
    if ($pyExe -eq 'py') {
        & py -3.12 -I (Join-Path $projectRoot 'infra/scripts/acceptance/check_source_package.py') --out (Join-Path $EvidenceDir 'th-10-source-package.json')
    } else {
        & python -I (Join-Path $projectRoot 'infra/scripts/acceptance/check_source_package.py') --out (Join-Path $EvidenceDir 'th-10-source-package.json')
    }
    $th10Exit = $LASTEXITCODE

    Write-Output ([ordered]@{
        NF_04_passed = $nf04Report.passed
        NF_05_passed = $nf05Report.passed
        TH_10_passed = ($th10Exit -eq 0)
    } | ConvertTo-Json)
} finally {
    $ErrorActionPreference = 'Continue'
    # Dọn dẹp tệp mẫu đã tải lên & các CSDL/thư mục tạm diễn tập
    "DELETE FROM stored_files WHERE id = '$uploadedId'::uuid;" | & $psql -X -w -q -h $dbHost -p $dbPort -U $dbUser -d thptphanvanhon_codex *> $null
    $upFileDisk = Join-Path $liveUploadsDir $uploadedId
    if (Test-Path -LiteralPath $upFileDisk) { Remove-Item -LiteralPath $upFileDisk -Force -ErrorAction SilentlyContinue }

    foreach ($tmpDb in @($restoreDb, $freshDb, $fromBackupDb)) {
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$tmpDb' AND pid <> pg_backend_pid();" | & $psql -X -w -q -h $dbHost -p $dbPort -U $dbUser -d postgres *> $null
        & $psql -X -w -q -h $dbHost -p $dbPort -U $dbUser -d postgres -c "SET client_min_messages TO WARNING; DROP DATABASE IF EXISTS `"$tmpDb`";" *> $null
    }
    if (Test-Path -LiteralPath (Join-Path $initdbDataDir 'postmaster.pid')) {
        & 'C:\pvh-native\postgres17\pgsql\bin\pg_ctl.exe' -D $initdbDataDir -m fast -w stop *> $null
    }
    if (Test-Path -LiteralPath $drillEnvPreexisting) { Remove-Item -LiteralPath $drillEnvPreexisting -Force -ErrorAction SilentlyContinue }
    foreach ($tmpDir in @($backupDir, $restoreUploads, $setupUploads, $initdbRoot)) {
        if (Test-Path -LiteralPath $tmpDir) { Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue }
    }
}
