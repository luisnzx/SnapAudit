# SnapAudit

**English** | [Español](README.es.md)

Local Windows 10/11 network, startup, disk I/O, and hardware access inspector built with Electron.

![SnapAudit - Apps](assets/screenshot_apps.jpg)
![SnapAudit - Map](assets/screenshot_map.jpg)

## Modules

- **Apps & Sockets:** Groups active sockets by `Internet`, `Localhost`, `LAN`, and `Listening` per process, resolving `svchost.exe` hosted services, publisher, binary path, and command line.
- **Connection Map:** Interactive world map (`world-atlas` 50m) with zoom/pan, ASN/org lookup, and per-domain (`hosts`) or per-app (Windows Firewall) blocking.
- **PhantomStartup:** Audits `Run`/`RunOnce` registry keys, Startup folders, scheduled tasks, and third-party services.
- **DiskPulse:** Tracks per-process disk read/write rates, drive health, and large folders.
- **ClipboardVault:** Masks secrets (API keys, JWTs, IBANs, card numbers) in clipboard history with optional auto-wipe.
- **FolderGuard:** Places hidden decoy files in user folders to catch unexpected disk writes.
- **PortSentinel:** Reads Windows `CapabilityAccessManager` history for mic, camera, and location access, plus connected USB/HID devices.

## Run

```powershell
npm install
npm start
npm test
```

## License

[MIT](LICENSE)
