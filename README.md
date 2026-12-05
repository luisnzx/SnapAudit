# SnapAudit

Inspector de privacidad, red, persistencia y seguridad local para Windows 10/11.

![SnapAudit - Apps y Análisis](assets/screenshot_apps.jpg)
![SnapAudit - Mapa Global](assets/screenshot_map.jpg)

## Módulos incluidos
- **Apps y Análisis Profundo**: Separa tráfico por `Internet`, `Localhost (IPC)`, `Red local (LAN)` y `Puertos en escucha`; distingue servicios ocultos de `svchost.exe`, fabricante, ruta `.exe` y línea de comandos.
- **Mapa Global (`Natural Earth 50m`)**: Arcos geodésicos interactivos con zoom, empresa/proveedor, propósito del tráfico y bloqueo directo.
- **PhantomStartup**: Auditoría de Registro (`Run`/`RunOnce`), carpetas de inicio, tareas programadas y servicios de terceros.
- **DiskPulse**: Monitor de lectura/escritura por proceso en tiempo real, salud de unidades y analizador de carpetas pesadas.
- **ClipboardVault**: Detección de secretos (API keys, JWT, IBAN, DNI, tarjetas, contraseñas) con autoborrado configurable y conversión de tablas a JSON.
- **FolderGuard**: Trampa honeypot local con archivos cebo ocultos y captura instantánea de procesos escritores.
- **PortSentinel**: Registro de accesos a micrófono, cámara y ubicación (`CapabilityAccessManager`) y monitor de dispositivos USB/HID.
- **Informes y Bandeja**: Puntuación de privacidad `0–100`, exportación de informes `.html`/`.json`, bandeja del sistema e inicio con Windows.

## Comandos
```powershell
npm start        # Arranca la aplicación en modo desarrollo
npm test         # Ejecuta la suite de pruebas unitarias
npm run build    # Genera la distribución empaquetada en dist/
```

## Generación de licencias offline
SnapAudit incluye validación de claves offline en `src/engine/settingsStore.js` con formato `SNAP-XXXX-XXXX-CCCC`:
```powershell
node -e "const { generateLicenseKey } = require('./src/engine/settingsStore'); console.log(generateLicenseKey('CLIENT01'));"
```
Puedes conectar ese generador a un webhook de **LemonSqueezy**, **Gumroad** o **Stripe** para enviar la clave automáticamente tras la compra.

## Checklist antes de vender al público
1. **Firma digital de código (Code Signing)**: Para evitar que **Windows Smart App Control** o **SmartScreen** muestren avisos al usuario final, firma `SnapAudit.exe` y el instalador con un certificado **Azure Trusted Signing** (~9,99 $/mes) o un certificado EV.
2. **Instalador Windows**: Ejecuta `npm run build` desde una terminal estándar de Windows para generar el paquete final en `dist/`.
3. **Landing page**: Tienes una plantilla lista en `site/index.html` para publicar en Cloudflare Pages, Vercel o Netlify junto al enlace de pago.
