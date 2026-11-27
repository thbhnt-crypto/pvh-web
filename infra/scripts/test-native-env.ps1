$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'native-env.ps1')
$fixture=Join-Path ([IO.Path]::GetTempPath()) ('pvh-env-test-'+[guid]::NewGuid()+'.txt')
try {
    [IO.File]::WriteAllText($fixture, "# fixture`nPVH_TEST_VALUE='spaces # and literal `$()'`nPVH_TEST_EMPTY=`n", [Text.UTF8Encoding]::new($false))
    Import-NativeEnv $fixture
    if ($env:PVH_TEST_VALUE -cne 'spaces # and literal $()') { throw 'Quoted values must be literal, without execution or expansion.' }
    if ((Get-NativeSetting 'PVH_TEST_EMPTY' 'fallback') -ne 'fallback') { throw 'Empty fallback failed.' }
    $current=Get-CimInstance Win32_Process -Filter "ProcessId=$PID"
    $record=[pscustomobject]@{id=$PID;started=$current.CreationDate.ToUniversalTime().Ticks.ToString();executable=$current.ExecutablePath}
    if (-not (Get-OwnedNativeProcess $record)) { throw 'Expected process identity to match.' }
    $record.started='0'
    if (Get-OwnedNativeProcess $record) { throw 'Reused PID must not match a different start time.' }
    [IO.File]::WriteAllText($fixture,'invalid assignment')
    $rejected=$false
    try { Import-NativeEnv $fixture } catch { $rejected=$true }
    if (-not $rejected) { throw 'Invalid .env must fail clearly.' }
    Write-Output 'PASS: literal env parsing, empty defaults, process identity and reused PID refusal.'
} finally {
    Remove-Item -LiteralPath $fixture -ErrorAction SilentlyContinue
    [Environment]::SetEnvironmentVariable('PVH_TEST_VALUE',$null,'Process')
    [Environment]::SetEnvironmentVariable('PVH_TEST_EMPTY',$null,'Process')
}
