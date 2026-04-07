const express = require('express');
const path = require('path');
const fs = require('fs');
const https = require('https');
const morgan = require('morgan');

// ---------------------------------------------------------------------------
// Load configuration
// ---------------------------------------------------------------------------
const CONFIG_PATH = path.join(__dirname, 'config.json');

if (!fs.existsSync(CONFIG_PATH)) {
    console.error('[ERROR] config.json not found. Copy config.json.example and edit it.');
    process.exit(1);
}

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));

// ---------------------------------------------------------------------------
// Logging setup
// ---------------------------------------------------------------------------
let logStream = process.stdout;
if (config.logging && config.logging.enabled && config.logging.file) {
    const logPath = path.join(__dirname, config.logging.file);
    logStream = fs.createWriteStream(logPath, { flags: 'a' });
}

function log(level, msg) {
    const ts = new Date().toISOString();
    const line = `[${ts}] [${level.toUpperCase()}] ${msg}\n`;
    logStream.write(line);
    if (logStream !== process.stdout) process.stdout.write(line);
}

// ---------------------------------------------------------------------------
// Inject site config into HTML at serve-time
// ---------------------------------------------------------------------------
function injectConfig(html) {
    const siteConfig = JSON.stringify(config.site);
    return html.replace('{{SITE_CONFIG}}', siteConfig);
}

// ---------------------------------------------------------------------------
// Express application
// ---------------------------------------------------------------------------
const app = express();

// Request logging
app.use(morgan('combined', {
    stream: { write: (msg) => log('info', msg.trim()) }
}));

// Serve index.html with config injection
app.get('/', (req, res) => {
    const indexPath = path.join(__dirname, 'html', 'index.html');
    if (!fs.existsSync(indexPath)) {
        res.status(404).send('index.html not found in html/ folder');
        return;
    }
    let html = fs.readFileSync(indexPath, 'utf8');
    html = injectConfig(html);
    res.type('html').send(html);
});

// Serve static files from html/ folder
app.use(express.static(path.join(__dirname, 'html')));

// Fallback — serve index with config injection for any unmatched route
app.get('*', (req, res) => {
    const indexPath = path.join(__dirname, 'html', 'index.html');
    if (!fs.existsSync(indexPath)) {
        res.status(404).send('Not found');
        return;
    }
    let html = fs.readFileSync(indexPath, 'utf8');
    html = injectConfig(html);
    res.type('html').send(html);
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
const PORT = config.server.port || 80;
const HOST = config.server.hostname || '0.0.0.0';

app.listen(PORT, HOST, () => {
    log('info', `WinServe running on http://${HOST}:${PORT}`);
    log('info', `Serving files from: ${path.join(__dirname, 'html')}`);
    log('info', `Domain: ${config.domain.name}`);
    console.log('');
    console.log('  ╔══════════════════════════════════════════════╗');
    console.log('  ║           WinServe is RUNNING                ║');
    console.log(`  ║  Local:  http://localhost:${PORT}                ║`);
    console.log(`  ║  Domain: http://${config.domain.name.padEnd(28)}║`);
    console.log('  ║                                              ║');
    console.log('  ║  Press Ctrl+C to stop the server             ║');
    console.log('  ╚══════════════════════════════════════════════╝');
    console.log('');
});

// SSL / HTTPS
if (config.server.ssl && config.server.ssl.enabled) {
    const sslPort = config.server.ssl.port || 443;
    try {
        const sslOptions = {
            cert: fs.readFileSync(config.server.ssl.certPath),
            key: fs.readFileSync(config.server.ssl.keyPath)
        };
        https.createServer(sslOptions, app).listen(sslPort, HOST, () => {
            log('info', `HTTPS running on https://${HOST}:${sslPort}`);
        });
    } catch (err) {
        log('warn', `SSL failed to start: ${err.message}`);
        log('warn', 'Server will continue on HTTP only.');
    }
}

// Graceful shutdown
process.on('SIGINT', () => {
    log('info', 'Shutting down WinServe...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    log('info', 'Shutting down WinServe...');
    process.exit(0);
});
