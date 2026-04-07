# WinServe

One-click Windows web server with automatic GoDaddy DNS configuration. Deploy a website from your Windows PC to a custom domain — entirely from the terminal.

## Quick Start

1. **Edit `config.json`** with your domain and GoDaddy API credentials
2. **Double-click `WinServe.bat`** (or run from terminal)

That's it. The deploy script will:
- Install Node.js if needed (via winget)
- Install npm dependencies
- Detect your public IP
- Update your GoDaddy DNS A record to point to your IP
- Open the firewall port (if running as Administrator)
- Start the web server

## Requirements

- Windows 10/11
- Internet connection
- A domain registered on GoDaddy
- GoDaddy API key ([get one here](https://developer.godaddy.com/keys))
- Port 80 accessible (port forwarding on your router if behind NAT)

## Configuration

All settings live in `config.json`:

```jsonc
{
  "server": {
    "port": 80,              // Port to serve on (80 = standard HTTP)
    "hostname": "0.0.0.0"    // Listen on all interfaces
  },
  "domain": {
    "name": "yourdomain.com",
    "godaddy": {
      "apiKey": "...",       // From developer.godaddy.com/keys
      "apiSecret": "...",    // From developer.godaddy.com/keys
      "updateDns": true,     // Set false to skip DNS update
      "ttl": 600             // DNS cache time in seconds
    }
  },
  "site": {
    "organizationName": "Your Org Name",
    "tagline": "Your tagline here",
    "description": "Description shown on the page",
    "contactEmail": "contact@yourdomain.com",
    "donationAmounts": [10, 25, 50, 100, 250, 500],
    "currency": "USD",
    "paypalEmail": "donate@yourdomain.com"
  }
}
```

## Project Structure

```
WinServe/
├── WinServe.bat         # One-click launcher (double-click this)
├── deploy.ps1           # PowerShell deploy script
├── server.js            # Node.js web server
├── config.json          # All configuration
├── package.json         # Node.js dependencies
├── html/                # Website files
│   ├── index.html       # Donation page
│   ├── css/
│   │   └── style.css    # Page styles
│   ├── js/
│   │   └── main.js      # Client-side logic
│   └── images/          # Image assets
└── README.md
```

## Terminal Usage

```powershell
# Standard deploy (installs deps, updates DNS, starts server)
powershell -ExecutionPolicy Bypass -File deploy.ps1

# Skip DNS update (useful for local testing)
powershell -ExecutionPolicy Bypass -File deploy.ps1 -SkipDns

# Skip dependency install (already installed)
powershell -ExecutionPolicy Bypass -File deploy.ps1 -SkipInstall
```

## GoDaddy DNS Setup

1. Go to [developer.godaddy.com/keys](https://developer.godaddy.com/keys)
2. Create a **Production** API key
3. Copy the Key and Secret into `config.json` under `domain.godaddy`
4. Set `domain.name` to your domain (e.g., `example.com`)
5. Run WinServe — DNS updates automatically

## Router / Port Forwarding

If your PC is behind a router (most home networks), you need to forward port 80 on your router to your PC's local IP:

1. Find your local IP: `ipconfig` in terminal
2. Log into your router admin panel
3. Forward external port 80 to your PC's local IP, port 80
4. Run WinServe — the deploy script detects your public IP and updates DNS

## SSL / HTTPS

To enable HTTPS, set `server.ssl.enabled` to `true` in `config.json` and provide paths to your certificate and key files:

```json
"ssl": {
  "enabled": true,
  "port": 443,
  "certPath": "C:/path/to/cert.pem",
  "keyPath": "C:/path/to/key.pem"
}
```

## Customizing the Website

All website files are in the `html/` folder. The donation page reads all text, amounts, and branding from `config.json` — no HTML editing needed for basic customization. For advanced changes, edit the files in `html/` directly.

## License

MIT
