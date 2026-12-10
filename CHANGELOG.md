# Changelog — Cafeteria Soft

Todos los cambios relevantes del sistema se documentan en este archivo siguiendo [Versionado Semántico (SemVer)](https://semver.org/lang/es/):
- **MAJOR (`X.0.0`)**: Cambios mayores de arquitectura o incompatibles con versiones previas.
- **MINOR (`1.X.0`)**: Nuevos módulos o funcionalidades compatibles hacia atrás.
- **PATCH (`1.1.X`)**: Correcciones de errores y mejoras menores.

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
