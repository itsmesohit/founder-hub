# Run from the source root using trusted independent publisher and manifest pins.
[CmdletBinding()]
param(
 [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{40}$')][string]$PublisherThumbprint,
 [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$TrustedManifestSHA256
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$manifest = Join-Path $PWD 'release/manifest.json'
if ((Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash -ne $TrustedManifestSHA256) { throw 'Invalid manifest' }
& node buildtools/receipt.mjs release
if ($LASTEXITCODE -ne 0) { throw 'Release reports conflict with the installer or manifest' }
$m = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
$version = (Get-Content -LiteralPath 'app/package.json' -Raw | ConvertFrom-Json).version
if ($m.version -ne $version) { throw 'Version mismatch' }
$publish = @('electron/win/Founder Hub Local.exe','release/Founder-Hub-Local-Setup.exe')
foreach ($f in ($publish + @('worker/package-lock.json','src/package-lock.json','buildtools/package-lock.json','electron/win/resources/app.asar','package/bin/node.exe'))) {
 if ((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash -ne $m.files.$f) { throw "Payload mismatch $f" }
}
foreach ($f in $publish) {
 $sig = Get-AuthenticodeSignature -LiteralPath $f
 if ($sig.Status -ne 'Valid' -or !$sig.SignerCertificate -or $sig.SignerCertificate.Thumbprint -ne $PublisherThumbprint -or !$sig.TimeStamperCertificate) { throw "Untrusted publisher or timestamp $f" }
}
if ($m.channel -ne 'signed-candidate' -or $m.windowsUpgrade -ne 'passed' -or $m.windowsRollback -ne 'passed') {throw 'Windows acceptance incomplete'}
Write-Output 'Local checks passed. Manual release review required.'
