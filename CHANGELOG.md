# Changelog — Cafeteria Soft

Todos los cambios relevantes del sistema se documentan en este archivo siguiendo [Versionado Semántico (SemVer)](https://semver.org/lang/es/):
- **MAJOR (`X.0.0`)**: Cambios mayores de arquitectura o incompatibles con versiones previas.
- **MINOR (`1.X.0`)**: Nuevos módulos o funcionalidades compatibles hacia atrás.
- **PATCH (`1.1.X`)**: Correcciones de errores y mejoras menores.

---

## [1.3.0] - 2026-12-11

### Agregado
- **Modo Super / Administrador en App Móvil (`InventarioMovil-v1.3.0.apk`)**:
  - Detecta automáticamente si el usuario es `ADMIN` / `ADMIN_CONFIG` y habilita el interruptor de **Modo Admin** durante la toma de inventario.
  - Permite corregir en vivo **Descripción / Nombre**, **Código de Barras**, **Precio de Venta** (`COP`/`USD`/`VES` sincronizados) y **Ubicación Física**, enviando automáticamente el producto a la cola de **Etiquetas por Reemplazo** (`EtiquetasPendientes`).
- **Pestaña "Por Reemplazo / Inventario" en Módulo de Etiquetas (`EtiquetasPage.tsx`)**:
  - Impresión en bloque de etiquetas actualizadas durante el inventario y botón para marcar como impresas.
  - Script SQL standalone: [`database/migracion_etiquetas_pendientes.sql`](./database/migracion_etiquetas_pendientes.sql).

### Corregido
- Corrección de consulta en `Stock` al aplicar Toma de Inventario y compatibilidad SQL Server en Reporte de Artículos en Cero.

---

## [1.2.1] - 2026-12-10

### Mejorado
- **Etiquetas de Precios (`EtiquetasPage.tsx` y `EtiquetaController.ts`)**: La fecha de entrada de la mercancía ahora se muestra completa con **día, mes y año** (`E: DD/MM/AAAA`).
- **Reportes de Toma de Inventario (`TomaInventarioPage.tsx`)**:
  - Filtro por rango de fechas (`Desde` / `Hasta`) y estado (`Aplicadas`, `En Proceso`) en el historial de inventarios realizados.
  - Nuevos botones **PDF Acta** y **PDF Solo Ajustes** junto a Excel y acceso directo al **Reporte de Artículos en Cero**.
- **Reporte de Artículos en Cero (`ReporteController.ts`)**: Excluye artículos inhabilitados (`Activo = 0`) de las consultas por rango de fechas.

---

## [1.2.0] - 2026-12-10

### Agregado
- **Aplicación Nativa Android (`Inventario Móvil` — `.apk`)** en [`mobile-inventario/`](./mobile-inventario) y compilado listo para instalar en [`releases/InventarioMovil-v1.2.0.apk`](./releases/InventarioMovil-v1.2.0.apk):
  - Conexión directa por Wi-Fi local (`http://IP-SERVIDOR:4000`, sin necesidad de HTTPS) con autodetección de **Cafeteria Soft** / **VentasSoft**.
  - **Escáner nativo con cámara (CameraX + Google ML Kit)** con linterna, sonido y vibración.
  - Modos de **Escaneo +1 Rápido** y **Preguntar Cantidad** (con teclado rápido `-1`, `+1`, `+5`, `+10` y cambio de **Ubicación Física** en vivo).
  - Soporte para entrada manual o pistola Bluetooth (`12*CODIGO`), creación de ubicaciones y sesiones desde el teléfono, conteo ciego y aplicación directa al stock.

---

## [1.1.0] - 2026-12-09

### Agregado
- **Gestión de Ubicaciones Físicas (`Ubicaciones`)**: Creación y asignación de ubicaciones (`ESTANTE 1`, `VITRINA 1`, `NEVERA 1`, `CONGELADOR 1`, etc.) en artículos, compras, inventario y toma física.
- **Eliminación e Inhabilitación Inteligente de Artículos**: Borrado físico si no posee historial, o inhabilitación lógica (`Activo = 0`) preservando Kardex, recetas, mermas e historial y bloqueando nuevas compras.
- **Suspensión / Guardado de Ventas y Cotizaciones (`VentasSuspendidas`)**: Auto-guardado automático en `localStorage` + guardado en BD con nota (ej. `Mesa 3`, `Para llevar`) y modal **En Espera** con validación de stock en vivo al retomar.
- **Módulo de Toma de Inventario Rápido (`/toma-inventario`)**: Sesiones por almacén, ubicación y categoría, modo ciego, escáner rápido (`+1` o `12*CODIGO`), exportación a Excel (`.xlsx`) y aplicación transaccional masiva al stock.
- **Control de Versiones visible**: Badge `v1.1.0` en Sidebar y Login, sincronizado con Backend, Frontend y Tauri.

---

## [1.0.0] - Lanzamiento Inicial Cafeteria Soft
- Clasificación de mercancía (`REVENTA`, `INSUMO`, `PREPARADO`, `PRODUCCION`) y existencias fraccionarias `DECIMAL(18,4)` (`g`, `kg`, `ml`, `L`, `oz`, `bola`, `porcion`, `vaso`).
- Módulo de Recetas / Escandallos y Órdenes de Producción Interna (`/recetas`).
- Módulo de Control de Mermas tipificadas (`/mermas`) integrado a Rentabilidad Neta (`/rentabilidad`).
- POS con descuento automático de recetas y modificadores de sabores/toppings (`/ventas`).
