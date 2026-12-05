# SnapAudit

**English** | [Español](README.es.md)

Local privacy, network, persistence, and security inspector for Windows 10/11 built with Electron.

![SnapAudit - Apps & Deep Analysis](assets/screenshot_apps.jpg)
![SnapAudit - Global Connection Map](assets/screenshot_map.jpg)

## Modules Included
- **Apps & Deep Analysis:** Splits traffic into `Internet`, `Localhost (IPC)`, `Local Network (LAN)`, and `Listening Ports`; identifies hidden `svchost.exe` services, publisher, `.exe` path, and command line.
- **Global Connection Map (`Natural Earth 50m`):** Interactive geodesic arcs with zoom, ISP/company attribution, traffic purpose, and 1-click firewall blocking.
- **PhantomStartup:** Audits Registry (`Run`/`RunOnce`), Startup folders, Scheduled Tasks, and third-party services.
- **DiskPulse:** Real-time per-process disk read/write monitor, drive health, and large folder analyzer.
- **ClipboardVault:** Detects sensitive secrets (API keys, JWT, IBAN, IDs, cards, passwords) with configurable auto-clear and table-to-JSON conversion.
- **FolderGuard:** Local honeypot trap with hidden decoy files and instant capture of writer processes.
- **PortSentinel:** Logs microphone, camera, and location accesses (`CapabilityAccessManager`) and monitors USB/HID devices.
- **Reports & System Tray:** `0–100` privacy health score, `.html`/`.json` report export, system tray, and Windows startup option.

## Commands
```powershell
npm install      # Install dependencies
npm start        # Launch the app in development mode
npm test         # Run unit test suite
npm run build    # Build packaged distribution in dist/
```

## Offline License Generation
SnapAudit includes offline license key validation in `src/engine/settingsStore.js` (`SNAP-XXXX-XXXX-CCCC`):
```powershell
node -e "const { generateLicenseKey } = require('./src/engine/settingsStore'); console.log(generateLicenseKey('CLIENT01'));"
```
You can connect this generator to **LemonSqueezy**, **Gumroad**, or **Stripe** webhooks to deliver keys automatically.
