<#
.SYNOPSIS
  Build and package EZ-Up production release for 103.236.98.145 (ezupwork.cn).

.DESCRIPTION
  1. Run `npm run build:prod` (vue-tsc type-check + vite build --mode production)
  2. Verify dist/index.html, dist/PetWidget/index.html, and guard against Turnstile test key leakage
  3. Package release/ez-frontend-release.tar.gz (dist/, deploy/, minimal pet-server/ without node_modules or preview GIFs)
  4. Optionally upload via scp when -Upload is provided

.EXAMPLE
  .\deploy\build-release.ps1
  .\deploy\build-release.ps1 -Upload
  .\deploy\build-release.ps1 -Upload -ServerUser ubuntu -ServerHost 103.236.98.145
#>
[CmdletBinding()]
param(
    [switch]$Upload,
    [string]$ServerHost = '',
    [string]$Domain = '',
    [string]$PublicOrigin = '',
    [string]$ServerUser = 'root',
    [string]$RemotePath = '/tmp/ez-frontend-release.tar.gz'
)

$ErrorActionPreference = 'Stop'

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ReleaseDir = Join-Path $RepoRoot 'release'
$StagingDir = Join-Path $ReleaseDir 'staging'
$ArchivePath = Join-Path $ReleaseDir 'ez-frontend-release.tar.gz'

Push-Location $RepoRoot
try {
    if (-not [string]::IsNullOrWhiteSpace($Domain)) {
        $env:APP_PUBLIC_DOMAIN = $Domain.Trim()
    }
    if (-not [string]::IsNullOrWhiteSpace($PublicOrigin)) {
        $env:APP_PUBLIC_ORIGIN = $PublicOrigin.Trim()
    }
    if (-not [string]::IsNullOrWhiteSpace($ServerHost)) {
        $env:APP_SERVER_HOST = $ServerHost.Trim()
    }
    # Read product profile directly from single source of truth: env.config.ts
    $ProdJson = node -e "import { getEnvConfig } from './env.config.ts'; console.log(JSON.stringify(getEnvConfig('product')))"
    if ($LASTEXITCODE -ne 0 -or -not $ProdJson) {
        throw 'Failed to read product config from env.config.ts'
    }
    $ProdCfg = $ProdJson | ConvertFrom-Json
    if ([string]::IsNullOrWhiteSpace($ServerHost)) {
        $ServerHost = $ProdCfg.serverHost
    }

    Write-Host '[1/4] Running production type-check and build (npm run build:prod)...' -ForegroundColor Cyan
    npm run build:prod
    if ($LASTEXITCODE -ne 0) {
        throw "Production build failed with exit code $LASTEXITCODE"
    }

    Write-Host '[2/4] Verifying dist artifacts and production Turnstile site key...' -ForegroundColor Cyan
    $IndexHtml = Join-Path $RepoRoot 'dist\index.html'
    $PetHtml = Join-Path $RepoRoot 'dist\PetWidget\index.html'
    if (-not (Test-Path $IndexHtml)) { throw "Missing build artifact: $IndexHtml" }
    if (-not (Test-Path $PetHtml)) { throw "Missing PetWidget static page: $PetHtml" }

    # Guardrail: verify product Turnstile Site Key from env.config.ts is live and baked into dist/assets/*.js
    if ($ProdCfg.turnstileEnabled -eq $false) {
        Write-Host '  -> Build artifacts check passed (Turnstile disabled in product profile).' -ForegroundColor Green
    } else {
        $ExpectedSiteKey = [string]$ProdCfg.turnstileSiteKey
        if ([string]::IsNullOrWhiteSpace($ExpectedSiteKey)) {
            throw 'turnstileSiteKey is empty in env.config.ts (product profile)'
        }
        if ($ExpectedSiteKey -match '^[123]x00000000000000000000') {
            throw "Safety check failed: env.config.ts product profile uses a Cloudflare test Site Key ($ExpectedSiteKey)."
        }
        $AssetsJs = Get-ChildItem -Path (Join-Path $RepoRoot 'dist\assets') -Filter '*.js' -ErrorAction SilentlyContinue
        $ProdKeyHit = $AssetsJs | Select-String -Pattern $ExpectedSiteKey -SimpleMatch -Encoding utf8
        if (-not $ProdKeyHit) {
            throw "Safety check failed: Expected production Turnstile Site Key ($ExpectedSiteKey) was not found in dist/assets/*.js."
        }
        $TestKeyFallbackHit = $AssetsJs | Select-String -Pattern '\|\|\s*["''`][123]x00000000000000000000' -Encoding utf8
        if ($TestKeyFallbackHit) {
            throw 'Safety check failed: Cloudflare test Turnstile Site Key was baked into dist/assets/*.js as active default.'
        }
        if ($ProdCfg.sourcemap -eq $false) {
            $MapFiles = Get-ChildItem -Path (Join-Path $RepoRoot 'dist\assets') -Filter '*.map' -ErrorAction SilentlyContinue
            if ($MapFiles -and $MapFiles.Count -gt 0) {
                throw "Safety check failed: Found $($MapFiles.Count) sourcemap files in dist/assets/ despite sourcemap=false."
            }
        }
        Write-Host ("  -> Build artifacts and Turnstile production key ({0}) check passed." -f $ExpectedSiteKey) -ForegroundColor Green
    }

    Write-Host '[3/4] Staging release files and creating tarball...' -ForegroundColor Cyan
    if (Test-Path $StagingDir) { Remove-Item -Path $StagingDir -Recurse -Force }
    if (Test-Path $ArchivePath) { Remove-Item -Path $ArchivePath -Force }
    New-Item -ItemType Directory -Path $StagingDir -Force | Out-Null

    # Copy built frontend static assets
    Copy-Item -Path (Join-Path $RepoRoot 'dist') -Destination (Join-Path $StagingDir 'dist') -Recurse -Force

    # Copy deployment configs and runtime scripts (excluding unit tests)
    $StageDeploy = Join-Path $StagingDir 'deploy'
    New-Item -ItemType Directory -Path $StageDeploy -Force | Out-Null
    Copy-Item -Path (Join-Path $RepoRoot 'deploy\nginx') -Destination (Join-Path $StageDeploy 'nginx') -Recurse -Force
    Copy-Item -Path (Join-Path $RepoRoot 'deploy\systemd') -Destination (Join-Path $StageDeploy 'systemd') -Recurse -Force
    Copy-Item -Path (Join-Path $RepoRoot 'deploy\pet-proxy.mjs') -Destination $StageDeploy -Force
    Copy-Item -Path (Join-Path $RepoRoot 'deploy\server-install.sh') -Destination $StageDeploy -Force
    Copy-Item -Path (Join-Path $RepoRoot 'deploy\DEPLOY.md') -Destination $StageDeploy -Force

    # Copy minimal pet-server runtime files (skip node_modules and 67MB assets/preview)
    $StagePet = Join-Path $StagingDir 'pet-server'
    New-Item -ItemType Directory -Path $StagePet -Force | Out-Null
    foreach ($file in @('package.json', 'package-lock.json', 'LICENSE', 'cordis.patch.yml')) {
        $src = Join-Path $RepoRoot ("pet-server\" + $file)
        if (Test-Path $src) { Copy-Item -Path $src -Destination $StagePet -Force }
    }
    Copy-Item -Path (Join-Path $RepoRoot 'pet-server\lib') -Destination (Join-Path $StagePet 'lib') -Recurse -Force

    $StagePetAssets = Join-Path $StagePet 'assets'
    New-Item -ItemType Directory -Path $StagePetAssets -Force | Out-Null
    Get-ChildItem -Path (Join-Path $RepoRoot 'pet-server\assets') | Where-Object { $_.Name -ne 'preview' } | ForEach-Object {
        Copy-Item -Path $_.FullName -Destination (Join-Path $StagePetAssets $_.Name) -Recurse -Force
    }

    # Normalize Linux scripts and configs to LF to avoid CRLF issues on Linux servers
    $Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    foreach ($lfTarget in @(
        (Join-Path $StageDeploy 'server-install.sh'),
        (Join-Path $StageDeploy 'pet-proxy.mjs'),
        (Join-Path $StageDeploy 'nginx\ezupwork.cn.conf'),
        (Join-Path $StageDeploy 'systemd\ez-pet-server.service'),
        (Join-Path $StageDeploy 'systemd\ez-pet-proxy.service')
    )) {
        if (Test-Path $lfTarget) {
            $raw = [System.IO.File]::ReadAllText($lfTarget)
            $normalized = $raw -replace "`r`n", "`n"
            [System.IO.File]::WriteAllText($lfTarget, $normalized, $Utf8NoBom)
        }
    }

    tar -czf $ArchivePath -C $StagingDir .
    if ($LASTEXITCODE -ne 0) {
        throw "tar packaging failed with exit code $LASTEXITCODE"
    }
    Remove-Item -Path $StagingDir -Recurse -Force

    $SizeMB = [Math]::Round((Get-Item $ArchivePath).Length / 1MB, 2)
    Write-Host ("  -> Release archive ready: {0} ({1} MB)" -f $ArchivePath, $SizeMB) -ForegroundColor Green

    $RemoteCmd = "mkdir -p /tmp/ez-release && tar -xzf $RemotePath -C /tmp/ez-release && sudo bash /tmp/ez-release/deploy/server-install.sh $RemotePath"

    if ($Upload) {
        Write-Host ("[4/4] Uploading archive to {0}@{1}:{2}..." -f $ServerUser, $ServerHost, $RemotePath) -ForegroundColor Cyan
        scp $ArchivePath ("{0}@{1}:{2}" -f $ServerUser, $ServerHost, $RemotePath)
        if ($LASTEXITCODE -ne 0) {
            throw "scp upload failed with exit code $LASTEXITCODE"
        }
        Write-Host 'Upload complete. Run on server:' -ForegroundColor Green
        Write-Host ("  ssh {0}@{1} `"{2}`"" -f $ServerUser, $ServerHost, $RemoteCmd) -ForegroundColor Yellow
    } else {
        Write-Host '[4/4] Upload skipped (pass -Upload to scp automatically).' -ForegroundColor DarkGray
        Write-Host 'Manual upload and deploy commands:' -ForegroundColor Yellow
        Write-Host ("  scp `"{0}`" {1}@{2}:{3}" -f $ArchivePath, $ServerUser, $ServerHost, $RemotePath)
        Write-Host ("  ssh {0}@{1} `"{2}`"" -f $ServerUser, $ServerHost, $RemoteCmd)
    }
}
finally {
    Pop-Location
}
