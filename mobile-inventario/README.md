# 📱 Inventario Móvil (Android Nativo `.apk`)

Aplicación nativa Android (Kotlin + Jetpack Compose + CameraX + Google ML Kit Barcode Scanning) para realizar **Toma de Inventario Rápido** desde cualquier teléfono Android conectado a la misma red Wi-Fi del servidor de **VentasSoft** o **Cafeteria Soft**.

## ✨ Características
- **Compatible con VentasSoft y Cafeteria Soft**: detecta automáticamente el nombre del negocio desde `/api/config/empresa`.
- **Sin necesidad de HTTPS en red local**: conecta directamente a `http://IP-DEL-SERVIDOR:4000`.
- **Escáner nativo de códigos de barras con cámara** (Google ML Kit) con linterna, pitido y vibración.
- **Dos modos de conteo**:
  - `Escaneo +1 Rápido`: cada lectura suma `+1` inmediatamente en SQL Server.
  - `Preguntar Cantidad`: abre el teclado rápido con botones `-1`, `+1`, `+5`, `+10` y selector de **Ubicación Física** (`Estante 1`, `Nevera 1`, `Vitrina 1`, etc.).
- **Soporte para entrada manual o pistola Bluetooth**: soporta `12*CODIGO` para sumar 12 unidades de golpe.
- **Modo Conteo Ciego** y **trabajo simultáneo con varios teléfonos** en distintas ubicaciones.

## 🛠️ Compilación del APK
```bash
./gradlew assembleRelease
```
El APK compilado se genera en `app/build/outputs/apk/release/app-release.apk` (copiado también a `releases/InventarioMovil-v1.2.0.apk`).
