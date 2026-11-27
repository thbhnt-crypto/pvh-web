param([Parameter(Mandatory=$true)][string]$Url)
$ErrorActionPreference='Stop'
$address=[Uri]$Url
if($address.Scheme -ne 'https' -or $address.Host -ne 'taphuan.nxbgd.vn' -or $address.Port -ne 443 -or $address.UserInfo -or $address.AbsolutePath -notmatch '^/tap-huan(?:/|$)'){throw 'Unsupported metadata source'}
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
$response=Invoke-WebRequest -UseBasicParsing -Uri $address.AbsoluteUri -TimeoutSec 15 -MaximumRedirection 0
if($response.StatusCode -ne 200 -or $response.RawContentLength -gt 2000000){throw 'Invalid source response'}
[Console]::Write($response.Content)
