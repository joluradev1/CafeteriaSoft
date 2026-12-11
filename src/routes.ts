import { Router } from "express";
import { ArticuloController } from "./controllers/ArticuloController";
import { CategoriaController } from "./controllers/CategoriaController";

import { CompraController } from "./controllers/CompraController";
import { VentaController } from "./controllers/VentaController";
import { ReporteController } from "./controllers/ReporteController";
import { ProveedorController } from "./controllers/ProveedorController";
import { DashboardController } from "./controllers/DashboardController";
import { ClienteController } from "./controllers/ClienteController";
import { AuthController } from "./controllers/AuthController";
import { ConfigController } from "./controllers/ConfigController";
import { CajaController } from "./controllers/CajaController";
import { EtiquetaController } from "./controllers/EtiquetaController";
import { OfertaController } from "./controllers/OfertaController";
import { CafeteriaController } from "./controllers/CafeteriaController";
import { UbicacionController } from "./controllers/UbicacionController";
import { VentaSuspendidaController } from "./controllers/VentaSuspendidaController";
import { TomaInventarioController } from "./controllers/TomaInventarioController";
import { requireAuth, requirePermiso } from "./middlewares/authMiddleware";

const routes = Router();

// --- AUTH ---
routes.post("/auth/login", AuthController.login);
routes.get("/auth/me", requireAuth, AuthController.me);
routes.get("/auth/administradores", requireAuth, AuthController.getAdministradores);
routes.post("/auth/verificar-admin", requireAuth, AuthController.verificarAdminClave);

// --- OFERTAS Y PROMOCIONES ---
routes.get("/ofertas", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), OfertaController.listar);
routes.get("/ofertas/activas", requireAuth, requirePermiso(["VENTAS", "INVENTARIO", "ADMIN_CONFIG"]), OfertaController.listarActivas);
routes.post("/ofertas", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), OfertaController.crear);
routes.put("/ofertas/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), OfertaController.actualizar);
routes.patch("/ofertas/:id/toggle", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), OfertaController.toggleActivo);
routes.delete("/ofertas/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), OfertaController.eliminar);

// --- CONFIG (solo ADMIN_CONFIG) ---
routes.get("/config/roles", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.getRoles);
routes.get("/config/usuarios", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.getUsuarios);
routes.post("/config/usuarios", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.createUsuario);
routes.put("/config/usuarios/:id", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.updateUsuario);
routes.get("/config/auditoria", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.getAuditoria);
routes.get("/config/monedas", ConfigController.getMonedasConfig);
routes.put("/config/monedas", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.updateMonedasConfig);
routes.get("/config/impresion", ConfigController.getImpresionConfig);
routes.put("/config/impresion", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.updateImpresionConfig);
routes.get("/config/empresa", ConfigController.getEmpresaConfig);
routes.post("/config/empresa/verificar-clave", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.verificarClaveDev);
routes.put("/config/empresa", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.updateEmpresaConfig);
routes.get("/config/tasas/historial", requireAuth, ConfigController.getHistorialTasas);
routes.post("/config/tasas", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.actualizarTasas);
routes.post("/config/tasas/bcv/sincronizar", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.sincronizarBCV);
routes.get("/config/notificaciones", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.getNotificacionesConfig);
routes.put("/config/notificaciones", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.updateNotificacionesConfig);
routes.post("/config/notificaciones/probar-email", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.probarEmail);
routes.post("/config/notificaciones/probar-whatsapp", requireAuth, requirePermiso(["ADMIN_CONFIG"]), ConfigController.probarWhatsApp);

// --- CONEXIÓN BASE DE DATOS (SQL SERVER) ---
routes.get("/config/db", ConfigController.getDbConfig);
routes.post("/config/db/probar", ConfigController.probarConexionDb);
routes.post("/config/db/guardar", ConfigController.guardarConexionDb);

// --- DASHBOARD ---
// Esta ruta resuelve el GET /api/dashboard/resumen
routes.get("/dashboard/resumen", requireAuth, requirePermiso(["DASHBOARD"]), DashboardController.getResumen);

// --- CATEGORÍAS ---
routes.get("/categorias", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "VENTAS", "ADMIN_CONFIG"]), CategoriaController.listar);
routes.get("/categorias/:id", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "VENTAS", "ADMIN_CONFIG"]), CategoriaController.obtenerPorId);
routes.post("/categorias", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), CategoriaController.crear);
routes.put("/categorias/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), CategoriaController.actualizar);
routes.delete("/categorias/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), CategoriaController.eliminar);

// --- ARTÍCULOS ---
routes.get("/articulos", requireAuth, requirePermiso(["INVENTARIO", "VENTAS", "COMPRAS"]), ArticuloController.getAll);
routes.get("/articulos/buscar", requireAuth, requirePermiso(["INVENTARIO", "VENTAS", "COMPRAS"]), ArticuloController.getSearch);
routes.get('/articulos/kardex/:id', requireAuth, requirePermiso(["INVENTARIO"]), ArticuloController.getKardex);
routes.put('/articulos/entrada', requireAuth, requirePermiso(["INVENTARIO", "COMPRAS"]), ArticuloController.updateStockEntry);
routes.post('/articulos/ajuste-inventario', requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.realizarAjusteInventario);
routes.put('/articulos/precio-venta', requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.corregirPrecioVenta);
routes.post('/articulos/previsualizar-precios-categoria', requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.previsualizarAjustePreciosCategoria);
routes.put('/articulos/ajustar-precios-categoria', requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.ajustarPreciosCategoria);
routes.get("/articulos/:id", requireAuth, requirePermiso(["INVENTARIO", "VENTAS", "COMPRAS", "ADMIN_CONFIG"]), ArticuloController.getById);
routes.post("/articulos", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.save);
routes.put("/articulos/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.save);
routes.delete("/articulos/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.eliminarOInhabilitar);
routes.put("/articulos/:id/estado", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), ArticuloController.cambiarEstado);

// --- UBICACIONES FÍSICAS ---
routes.get("/ubicaciones", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "VENTAS", "ADMIN_CONFIG"]), UbicacionController.listar);
routes.post("/ubicaciones", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), UbicacionController.crear);
routes.put("/ubicaciones/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), UbicacionController.actualizar);
routes.delete("/ubicaciones/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), UbicacionController.eliminar);

// --- TOMA DE INVENTARIO RÁPIDO ---
routes.get("/toma-inventario", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), TomaInventarioController.listarSesiones);
routes.post("/toma-inventario", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), TomaInventarioController.crearSesion);
routes.get("/toma-inventario/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), TomaInventarioController.obtenerDetalle);
routes.post("/toma-inventario/:id/contar", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), TomaInventarioController.registrarConteo);
routes.post("/toma-inventario/:id/aplicar", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), TomaInventarioController.aplicarToma);
routes.delete("/toma-inventario/:id", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), TomaInventarioController.cancelarToma);
routes.put("/toma-inventario/articulo/:id/admin", requireAuth, requirePermiso(["ADMIN_CONFIG"]), TomaInventarioController.corregirArticuloAdmin);


// --- PROVEEDORES ---
routes.get('/proveedores', requireAuth, requirePermiso(["PROVEEDORES", "COMPRAS"]), ProveedorController.getAll);
routes.post('/proveedores', requireAuth, requirePermiso(["PROVEEDORES", "ADMIN_CONFIG"]), ProveedorController.create);
routes.put('/proveedores/:id', requireAuth, requirePermiso(["PROVEEDORES", "ADMIN_CONFIG"]), ProveedorController.update);    // Para el botón Editar
routes.delete('/proveedores/:id', requireAuth, requirePermiso(["PROVEEDORES", "ADMIN_CONFIG"]), ProveedorController.delete); // Para el botón Eliminar

// --- COMPRAS ---
routes.post("/compras/completa", requireAuth, requirePermiso(["COMPRAS"]), CompraController.registrarCompleta);
routes.post("/compras/borrador", requireAuth, requirePermiso(["COMPRAS"]), CompraController.guardarBorrador);
routes.get("/compras/borradores", requireAuth, requirePermiso(["COMPRAS"]), CompraController.getBorradores);
routes.get("/compras/borradores/:id", requireAuth, requirePermiso(["COMPRAS"]), CompraController.getBorradorDetalle);
routes.delete("/compras/borradores/:id", requireAuth, requirePermiso(["COMPRAS"]), CompraController.eliminarBorrador);
routes.get("/compras/historial", requireAuth, requirePermiso(["COMPRAS"]), CompraController.getHistorial);
routes.get("/compras/:id/detalle", requireAuth, requirePermiso(["COMPRAS"]), CompraController.getDetalle);
routes.put("/compras/:id/anular", requireAuth, requirePermiso(["COMPRAS"]), CompraController.anular);
routes.put("/compras/:id/corregir-moneda", requireAuth, requirePermiso(["COMPRAS"]), CompraController.corregirMoneda);

// --- CAJAS ---
routes.get("/cajas/sesion", requireAuth, requirePermiso(["VENTAS"]), CajaController.estadoSesion);
routes.post("/cajas/abrir", requireAuth, requirePermiso(["VENTAS"]), CajaController.abrirCaja);
routes.post("/cajas/cerrar", requireAuth, requirePermiso(["VENTAS"]), CajaController.cerrarCaja);
routes.post("/cajas/auditar", requireAuth, requirePermiso(["REPORTE_CUADRE_CAJA", "ADMIN_CONFIG"]), CajaController.auditarSesionCaja);

// --- VENTAS ---
routes.post("/ventas", requireAuth, requirePermiso(["VENTAS"]), VentaController.registrar);
routes.get("/ventas/correlativo", requireAuth, requirePermiso(["VENTAS"]), VentaController.getSiguienteCorrelativo);
routes.get("/ventas/suspendidas", requireAuth, requirePermiso(["VENTAS"]), VentaSuspendidaController.listar);
routes.post("/ventas/suspendidas", requireAuth, requirePermiso(["VENTAS"]), VentaSuspendidaController.guardar);
routes.post("/ventas/suspendidas/:id/retomar", requireAuth, requirePermiso(["VENTAS"]), VentaSuspendidaController.retomar);
routes.put("/ventas/suspendidas/:id/procesada", requireAuth, requirePermiso(["VENTAS"]), VentaSuspendidaController.marcarProcesada);
routes.delete("/ventas/suspendidas/:id", requireAuth, requirePermiso(["VENTAS"]), VentaSuspendidaController.eliminar);
routes.get("/ventas/cuadre-caja", requireAuth, requirePermiso(["REPORTE_CUADRE_CAJA", "VENTAS", "ADMIN_CONFIG"]), VentaController.getCuadreCaja);
routes.get("/ventas/historial", requireAuth, requirePermiso(["HISTORIAL_FACTURAS", "ADMIN_CONFIG"]), VentaController.getHistorial);
routes.get("/ventas/:id/detalle", requireAuth, requirePermiso(["HISTORIAL_FACTURAS", "VENTAS", "ADMIN_CONFIG"]), VentaController.getDetalle);
routes.put("/ventas/:id/anular", requireAuth, requirePermiso(["HISTORIAL_FACTURAS", "ADMIN_CONFIG"]), VentaController.anular);

// --- REPORTES ---
routes.get('/reportes/inventario', requireAuth, requirePermiso(["INVENTARIO"]), ArticuloController.getInventario);
routes.get('/reportes/ganancias', requireAuth, requirePermiso(["RENTABILIDAD", "ADMIN_CONFIG"]), ArticuloController.getGanancias);
routes.get("/reportes/utilidad", requireAuth, requirePermiso(["RENTABILIDAD", "ADMIN_CONFIG"]), ReporteController.getUtilidades);
routes.get("/reportes/ventas-diarias", requireAuth, requirePermiso(["REPORTE_VENTAS_DIARIAS"]), ReporteController.getVentasDiarias);
routes.get("/reportes/articulos-en-cero", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "REPORTE_VENTAS_DIARIAS", "ADMIN_CONFIG"]), ReporteController.getArticulosEnCero);
routes.post("/reportes/guardar-archivo", requireAuth, ReporteController.guardarArchivoReporte);

routes.get("/clientes/buscar", requireAuth, requirePermiso(["VENTAS", "HISTORIAL_FACTURAS", "ADMIN_CONFIG"]), ClienteController.buscar);
routes.get("/clientes/cedula/:cedula", requireAuth, requirePermiso(["VENTAS"]), ClienteController.getByCedula);

// --- ETIQUETAS DE PRECIOS ---
routes.get("/etiquetas/inventario", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS"]), EtiquetaController.getInventario);
routes.get("/etiquetas/compras", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS"]), EtiquetaController.getCompras);
routes.get("/etiquetas/compras/:id", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS"]), EtiquetaController.getCompraDetalle);
routes.get("/etiquetas/pendientes", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "ADMIN_CONFIG"]), EtiquetaController.getPendientes);
routes.post("/etiquetas/pendientes/marcar-impresas", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "ADMIN_CONFIG"]), EtiquetaController.marcarPendientesImpresas);
routes.delete("/etiquetas/pendientes/:id", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "ADMIN_CONFIG"]), EtiquetaController.eliminarPendiente);

// --- CAFETERÍA, HELADERÍA Y REPOSTERÍA (RECETAS, PRODUCCIÓN Y MERMAS) ---
routes.get("/cafeteria/recetas", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "VENTAS", "ADMIN_CONFIG"]), CafeteriaController.getRecetasResumen);
routes.get("/cafeteria/recetas/:articuloId", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "VENTAS", "ADMIN_CONFIG"]), CafeteriaController.getRecetaDetalle);
routes.post("/cafeteria/recetas/:articuloId", requireAuth, requirePermiso(["INVENTARIO", "ADMIN_CONFIG"]), CafeteriaController.guardarReceta);
routes.get("/cafeteria/produccion", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "ADMIN_CONFIG"]), CafeteriaController.listarOrdenesProduccion);
routes.post("/cafeteria/produccion", requireAuth, requirePermiso(["INVENTARIO", "COMPRAS", "ADMIN_CONFIG"]), CafeteriaController.registrarOrdenProduccion);
routes.get("/cafeteria/mermas", requireAuth, requirePermiso(["INVENTARIO", "RENTABILIDAD", "ADMIN_CONFIG"]), CafeteriaController.listarMermas);
routes.post("/cafeteria/mermas", requireAuth, requirePermiso(["INVENTARIO", "VENTAS", "ADMIN_CONFIG"]), CafeteriaController.registrarMerma);
routes.get("/cafeteria/modificadores", requireAuth, requirePermiso(["VENTAS", "INVENTARIO", "ADMIN_CONFIG"]), CafeteriaController.getModificadoresDisponibles);

export default routes;