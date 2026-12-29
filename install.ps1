[CmdletBinding()]
param(
    [string]$ProjectDir = "E:\bloodNotes",
    [string]$Version = "0.0.25",
    [string]$OutDir = "src",
    [string[]]$Components = @("button", "tabs", "ruler"),
    [string]$RegistryDir = "",
    [switch]$ForceReinstall
)

$ErrorActionPreference = "Stop"

# 0. Move into E:\bloodNotes
if (-not (Test-Path $ProjectDir)) {
    New-Item -ItemType Directory -Path $ProjectDir -Force | Out-Null
}
Set-Location $ProjectDir
Write-Host "Working directory: $ProjectDir" -ForegroundColor Cyan

# Helper: write UTF-8 without BOM (works in both PowerShell 5.1 and 7+)
function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function Refresh-SessionPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath    = [Environment]::GetEnvironmentVariable("Path", "User")
    $parts = @($machinePath, $userPath) | Where-Object { $_ }
    $env:Path = ($parts -join ";")
}

# 1. Clean up empty failed clone folder E:\SerumUI if present
$failedClone = "E:\SerumUI"
if ((Test-Path $failedClone) -and -not (Get-ChildItem $failedClone -Force -ErrorAction SilentlyContinue)) {
    Remove-Item $failedClone -Force
    Write-Host "Removed empty folder: $failedClone" -ForegroundColor Yellow
}

# 2. Verify or install Blood 0.0.25
$bloodBin = Join-Path $env:LOCALAPPDATA "Programs\Blood\bin"
$bloodExe = Join-Path $bloodBin "blood.exe"

if ($ForceReinstall -or -not (Test-Path $bloodExe)) {
    $installerPath = Join-Path $env:TEMP "blood-install.ps1"
    $installerUrl  = "https://raw.githubusercontent.com/anomalyco/blood/HEAD/tools/install/install.ps1"

    Write-Host "Downloading Blood installer..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $installerUrl -OutFile $installerPath

    Write-Host "Installing Blood v$Version..." -ForegroundColor Cyan
    & powershell -ExecutionPolicy Bypass -File $installerPath -Version $Version
} else {
    Write-Host "Blood already installed at $bloodExe (use -ForceReinstall to reinstall)." -ForegroundColor Green
}

Refresh-SessionPath
if ((Test-Path $bloodExe) -and ($env:Path -notlike "*$bloodBin*")) {
    $env:Path = "$bloodBin;$env:Path"
}

if (-not (Get-Command blood -ErrorAction SilentlyContinue)) {
    throw "blood.exe not found on PATH. Check $bloodBin."
}
blood --version

# 3. Locate and run SerumUI registry\add.py if available
$addScript = $null
if ($RegistryDir) {
    $candidate = Join-Path $RegistryDir "registry\add.py"
    if (Test-Path $candidate) { $addScript = $candidate }
} else {
    $found = Get-ChildItem -Path $ProjectDir, "E:\", $env:USERPROFILE -Filter "add.py" -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match 'registry[\\/]add\.py$' } |
        Select-Object -First 1
    if ($found) {
        $addScript = $found.FullName
        $RegistryDir = Split-Path (Split-Path $addScript -Parent) -Parent
    }
}

if ($addScript) {
    $pythonCmd = if (Get-Command python -ErrorAction SilentlyContinue) { "python" }
                 elseif (Get-Command py -ErrorAction SilentlyContinue) { "py" }
                 else { $null }

    if ($pythonCmd) {
        $pyArgs = @()
        if ($pythonCmd -eq "py") { $pyArgs += "-3" }
        $pyArgs += @($addScript, "--registry", $RegistryDir, "--out", $OutDir) + $Components
        Write-Host "Running SerumUI add.py from $RegistryDir..." -ForegroundColor Cyan
        & $pythonCmd @pyArgs
    } else {
        Write-Warning "Found $addScript but Python is not in PATH. Skipping SerumUI add."
    }
} else {
    Write-Warning "SerumUI registry\add.py not found on disk. Skipping component install."
}

# 4. Inspect Blood's local package.blood docs (non-blocking)
$bloodShare = Join-Path $env:LOCALAPPDATA "Programs\Blood\share\blood"
@("skill\SKILL.md", "migrations\UPGRADE.md") | ForEach-Object {
    $docPath = Join-Path $bloodShare $_
    if (Test-Path $docPath) {
        $hits = Select-String -Path $docPath -Pattern "package\.blood|Dep\s*\{" -Context 1,2 -ErrorAction SilentlyContinue
        if ($hits) {
            Write-Host "`n--- Manifest hints in $_ ---" -ForegroundColor DarkCyan
            $hits | Select-Object -First 5 | ForEach-Object { Write-Host $_.ToString() }
        }
    }
}

# 5. Back up existing package.blood and write a valid single-entry manifest (no BOM)
$pkgFile = Join-Path $ProjectDir "package.blood"
if (Test-Path $pkgFile) {
    $backupFile = Join-Path $ProjectDir "package.blood.bak"
    Copy-Item $pkgFile $backupFile -Force
    Write-Host "Backed up existing package.blood -> $backupFile" -ForegroundColor Yellow
}

$pkgContent = 'Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] }' + "`n"
Write-Utf8NoBom -Path $pkgFile -Content $pkgContent
Write-Host "Wrote $pkgFile (UTF-8 no BOM)" -ForegroundColor Cyan

# 6. Verify
Write-Host "`nRunning verification..." -ForegroundColor Cyan
$steps = @(
    @{ Name = "blood pkg lock"; Cmd = { blood pkg lock } },
    @{ Name = "blood check";    Cmd = { blood check } },
    @{ Name = "blood lint";     Cmd = { blood lint } },
    @{ Name = "blood test";     Cmd = { blood test } }
)

foreach ($s in $steps) {
    Write-Host "`n> $($s.Name)" -ForegroundColor Cyan
    & $s.Cmd
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "$($s.Name) exited with code $LASTEXITCODE. Check the output above (and the manifest hints from SKILL.md if package.blood needs a different format)."
    }
}