# Guía para compilar el APK de Cacería de Regalos – Nochebuena

> **Nota honesta sobre el entorno:** Este proyecto ya incluye la configuración de **Capacitor 9** (`capacitor.config.ts`) y la base nativa de Android (`android/`), pero dentro de este contenedor no hay Android SDK, JDK ni un teléfono físico para generar o probar el archivo `.apk` final. Sigue estos pasos en tu computadora para compilarlo.

## 1. Requisitos previos
- **Node.js 20+** y `npm`
- **Android Studio** (con Android SDK 36 y Build Tools)
- **JDK 21** (incluido habitualmente con Android Studio reciente)
- Opcional: un teléfono Android con **Depuración USB** activada

## 2. Qué parte es nativa y qué parte sigue en JavaScript
- **Nativo Android (`android/` + plugins Capacitor):**
  - Canal de notificaciones de alta prioridad `caceria_victory_alarm`.
  - Plugin `VictoryAlarmPlugin.java`: reproduce el tono de alarma con `AudioAttributes.USAGE_ALARM`, vibración en patrón continuo y `WakeLock` parcial para mantener el aviso encendido.
  - Detección honesta de estado: informa si el modo **No Molestar** está bloqueando el audio o si el volumen de alarma está muy bajo (`mutedWarning`).
  - Permisos declarados en `AndroidManifest.xml`: cámara, internet, vibración, wake lock, notificaciones y servicio en primer plano.
  - Vibración háptica (`@capacitor/haptics`), red (`@capacitor/network`), barra de estado (`@capacitor/status-bar`) y pantalla de inicio (`@capacitor/splash-screen`).
- **JavaScript / React (`src/`):**
  - Escáner QR (`BarcodeDetector` nativo + respaldo `jsQR`), generación/impresión de códigos QR, lógica de 6 pistas, penalización de 25 s, comodines, reto del Grinch, 5 eventos sorpresa y UI.
  - **Compatibilidad web:** La misma compilación `dist/` funciona como **PWA instalable** para quienes usen iPhone o navegador.

## 3. Conectar el APK al servidor multijugador
Cuando la app corre dentro de un APK, su origen es `https://localhost`, así que necesita conocer la URL HTTPS pública donde está corriendo tu servidor `server.ts`:
1. Despliega este proyecto (o ejecútalo en una red accesible con HTTPS).
2. En la app, entra a **Sala → Ajustes avanzados (APK / ntfy heredado)** y pega la URL (ejemplo: `https://tu-caceria.ejemplo.com`).

## 4. Sincronizar y generar APK de depuración (debug)
```bash
npm install
npm run build

# Si instalas Capacitor CLI y el proyecto android aún no tiene el wrapper gradle:
npm install -D @capacitor/cli @capacitor/android
npx cap sync android
npx cap open android
```
En **Android Studio**:
1. Espera a que termine la sincronización de Gradle.
2. Verifica que tengas los íconos en `android/app/src/main/res/mipmap-*` (puedes generarlos desde `public/icons/icon-512.png` usando **Image Asset Studio** en Android Studio).
3. Ve a **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. El archivo quedará en `android/app/build/outputs/apk/debug/app-debug.apk`.

## 5. Generar APK firmado (release) para instalar o compartir
1. En Android Studio: **Build → Generate Signed Bundle / APK → APK**.
2. Crea un archivo keystore (guárdalo en lugar seguro y **nunca** lo subas a Git).
3. Selecciona la variante `release`.
4. Comparte el APK resultante únicamente con tus invitados de Nochebuena.

## 6. Lista de pruebas obligatorias en teléfono real
- [ ] Conceder permisos de cámara y probar escaneo de las 6 pistas impresas (incluyendo QR antiguos con formato `N1.`).
- [ ] Probar subida de foto de un QR cuando haya poca luz.
- [ ] Conceder permiso de notificaciones (`POST_NOTIFICATIONS` en Android 13+).
- [ ] Pulsar **Probar alarma global** con la pantalla encendida y con la pantalla bloqueada.
- [ ] Verificar que **Detener alarma** corta tanto el sonido como la vibración en todos los teléfonos.
- [ ] Comprobar que en modo **No Molestar** total o con el volumen de alarma en 0%, Android puede silenciar la sirena (la app muestra un aviso cuando detecta esto).
- [ ] Activar modo avión y confirmar que es posible seguir escaneando QR y respondiendo en modo local.
