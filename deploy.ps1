# =============================================================================
#  WinServe — One-Click Deploy Script
#  Deploys a web server on Windows and configures GoDaddy DNS automatically.
# =============================================================================

param(
    [switch]$SkipDns,
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# ── Helpers ──────────────────────────────────────────────────────────────────

function Write-Banner {
    Write-Host ""
    Write-Host "  ╔══════════════════════════════════════════════╗" -ForegroundColor Cyan
    Write-Host "  ║            WinServe — Deploy                 ║" -ForegroundColor Cyan
    Write-Host "  ║      One-Click Windows Web Server            ║" -ForegroundColor Cyan
    Write-Host "  ╚══════════════════════════════════════════════╝" -ForegroundColor Cyan
    Write-Host ""
}

function Write-Step($step, $msg) {
    Write-Host "  [$step] " -ForegroundColor Yellow -NoNewline
    Write-Host $msg
}

function Write-Ok($msg) {
    Write-Host "   ✓ " -ForegroundColor Green -NoNewline
    Write-Host $msg
}

function Write-Fail($msg) {
    Write-Host "   ✗ " -ForegroundColor Red -NoNewline
    Write-Host $msg
}

function Write-Info($msg) {
    Write-Host "   → " -ForegroundColor DarkGray -NoNewline
    Write-Host $msg
}

# ── Load Configuration ──────────────────────────────────────────────────────

function Load-Config {
    $configPath = Join-Path $ScriptDir "config.json"
    if (-not (Test-Path $configPath)) {
        Write-Fail "config.json not found at $configPath"
        Write-Host "  Copy config.json and fill in your settings." -ForegroundColor Yellow
        exit 1
    }
    $script:Config = Get-Content $configPath -Raw | ConvertFrom-Json
    Write-Ok "Configuration loaded from config.json"
}

# ── Check / Install Node.js ────────────────────────────────────────────────

function Ensure-NodeJs {
    Write-Step "1" "Checking for Node.js..."

    $node = Get-Command node -ErrorAction SilentlyContinue
    if ($node) {
        $version = & node --version 2>&1
        Write-Ok "Node.js $version is installed"
        return
    }

    Write-Info "Node.js not found. Installing via winget..."

    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if (-not $winget) {
        Write-Fail "Neither Node.js nor winget found."
        Write-Host "  Please install Node.js manually from https://nodejs.org" -ForegroundColor Yellow
        exit 1
    }

    try {
        & winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements --silent
        Write-Ok "Node.js installed successfully"
        Write-Info "You may need to restart your terminal for PATH to update."
        Write-Info "Attempting to locate node in default install path..."

        # Refresh PATH
        $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
                     [System.Environment]::GetEnvironmentVariable("Path", "User")

        $node = Get-Command node -ErrorAction SilentlyContinue
        if (-not $node) {
            Write-Fail "Node.js installed but not found in PATH. Please restart your terminal and run deploy again."
            exit 1
        }
    } catch {
        Write-Fail "Failed to install Node.js: $_"
        Write-Host "  Please install Node.js manually from https://nodejs.org" -ForegroundColor Yellow
        exit 1
    }
}

# ── Install Dependencies ───────────────────────────────────────────────────

function Install-Dependencies {
    Write-Step "2" "Installing npm dependencies..."

    Push-Location $ScriptDir
    try {
        & npm install --production 2>&1 | Out-Null
        Write-Ok "Dependencies installed"
    } catch {
        Write-Fail "npm install failed: $_"
        exit 1
    } finally {
        Pop-Location
    }
}

# ── Get Public IP ──────────────────────────────────────────────────────────

function Get-PublicIP {
    Write-Step "3" "Detecting public IP address..."

    $services = @(
        "https://api.ipify.org",
        "https://ifconfig.me/ip",
        "https://icanhazip.com"
    )

    foreach ($svc in $services) {
        try {
            $ip = (Invoke-WebRequest -Uri $svc -UseBasicParsing -TimeoutSec 10).Content.Trim()
            if ($ip -match '^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$') {
                Write-Ok "Public IP: $ip"
                return $ip
            }
        } catch {
            continue
        }
    }

    Write-Fail "Could not detect public IP address"
    Write-Host "  Check your internet connection and try again." -ForegroundColor Yellow
    exit 1
}

# ── Update GoDaddy DNS ─────────────────────────────────────────────────────

function Update-GoDaddyDns($publicIp) {
    $domain   = $Config.domain.name
    $apiKey   = $Config.domain.godaddy.apiKey
    $apiSecret = $Config.domain.godaddy.apiSecret
    $ttl      = $Config.domain.godaddy.ttl
    $recType  = $Config.domain.godaddy.recordType

    if (-not $Config.domain.godaddy.updateDns) {
        Write-Step "4" "GoDaddy DNS update skipped (disabled in config)"
        return
    }

    if ($apiKey -eq "YOUR_GODADDY_API_KEY" -or $apiSecret -eq "YOUR_GODADDY_API_SECRET") {
        Write-Step "4" "GoDaddy DNS update skipped (API keys not configured)"
        Write-Info "Edit config.json with your GoDaddy API key and secret."
        Write-Info "Get your keys at: https://developer.godaddy.com/keys"
        return
    }

    Write-Step "4" "Updating GoDaddy DNS for $domain..."

    $headers = @{
        "Authorization" = "sso-key ${apiKey}:${apiSecret}"
        "Content-Type"  = "application/json"
    }

    $body = @(
        @{
            data = $publicIp
            ttl  = $ttl
        }
    ) | ConvertTo-Json -AsArray

    $uri = "https://api.godaddy.com/v1/domains/$domain/records/$recType/@"

    try {
        # First check current DNS
        $currentResponse = Invoke-RestMethod -Uri $uri -Method Get -Headers $headers -TimeoutSec 15
        if ($currentResponse -and $currentResponse.Count -gt 0) {
            $currentIp = $currentResponse[0].data
            Write-Info "Current DNS A record: $currentIp"

            if ($currentIp -eq $publicIp) {
                Write-Ok "DNS already points to $publicIp — no update needed"
                return
            }
        }
    } catch {
        Write-Info "Could not read current DNS record (will attempt update anyway)"
    }

    try {
        Invoke-RestMethod -Uri $uri -Method Put -Headers $headers -Body $body -TimeoutSec 15
        Write-Ok "DNS A record updated: $domain -> $publicIp (TTL: ${ttl}s)"
        Write-Info "DNS changes may take up to 10 minutes to propagate."
    } catch {
        $errMsg = $_.Exception.Message
        Write-Fail "Failed to update GoDaddy DNS: $errMsg"

        if ($errMsg -match "401|403") {
            Write-Info "Check your API key and secret in config.json"
            Write-Info "Ensure your key has 'Production' access at https://developer.godaddy.com/keys"
        } elseif ($errMsg -match "404") {
            Write-Info "Domain '$domain' not found in your GoDaddy account."
        } elseif ($errMsg -match "422") {
            Write-Info "Invalid record data. Verify your domain and IP settings."
        }

        Write-Host ""
        Write-Host "  The server will still start — update DNS manually if needed." -ForegroundColor Yellow
    }
}

# ── Firewall Rule ──────────────────────────────────────────────────────────

function Ensure-FirewallRule {
    $port = $Config.server.port

    Write-Step "5" "Checking Windows Firewall for port $port..."

    $isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator
    )

    if (-not $isAdmin) {
        Write-Info "Not running as Administrator — skipping firewall configuration."
        Write-Info "If the site is not reachable externally, run this script as Administrator."
        return
    }

    $ruleName = "WinServe-Port-$port"
    $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue

    if ($existing) {
        Write-Ok "Firewall rule '$ruleName' already exists"
    } else {
        try {
            New-NetFirewallRule -DisplayName $ruleName `
                -Direction Inbound `
                -Protocol TCP `
                -LocalPort $port `
                -Action Allow `
                -Profile Any | Out-Null
            Write-Ok "Firewall rule created for port $port"
        } catch {
            Write-Fail "Could not create firewall rule: $_"
            Write-Info "You may need to manually allow port $port in Windows Firewall."
        }
    }

    # Also handle SSL port if enabled
    if ($Config.server.ssl.enabled) {
        $sslPort = $Config.server.ssl.port
        $sslRuleName = "WinServe-Port-$sslPort"
        $sslExisting = Get-NetFirewallRule -DisplayName $sslRuleName -ErrorAction SilentlyContinue

        if (-not $sslExisting) {
            try {
                New-NetFirewallRule -DisplayName $sslRuleName `
                    -Direction Inbound `
                    -Protocol TCP `
                    -LocalPort $sslPort `
                    -Action Allow `
                    -Profile Any | Out-Null
                Write-Ok "Firewall rule created for SSL port $sslPort"
            } catch {
                Write-Info "Could not create firewall rule for SSL port $sslPort"
            }
        }
    }
}

# ── Start Server ───────────────────────────────────────────────────────────

function Start-WinServe {
    Write-Step "6" "Starting WinServe..."
    Write-Host ""

    $serverPath = Join-Path $ScriptDir "server.js"
    if (-not (Test-Path $serverPath)) {
        Write-Fail "server.js not found at $serverPath"
        exit 1
    }

    # Start the node process in the foreground so Ctrl+C works
    Push-Location $ScriptDir
    try {
        & node server.js
    } catch {
        Write-Fail "Server crashed: $_"
        exit 1
    } finally {
        Pop-Location
    }
}

# ── Main ───────────────────────────────────────────────────────────────────

Write-Banner
Load-Config

if (-not $SkipInstall) {
    Ensure-NodeJs
    Install-Dependencies
}

$publicIp = Get-PublicIP

if (-not $SkipDns) {
    Update-GoDaddyDns $publicIp
}

Ensure-FirewallRule
Start-WinServe
