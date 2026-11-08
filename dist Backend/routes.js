"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const ArticuloController_1 = require("./controllers/ArticuloController");
const CompraController_1 = require("./controllers/CompraController");
const VentaController_1 = require("./controllers/VentaController");
const ReporteController_1 = require("./controllers/ReporteController");
const ProveedorController_1 = require("./controllers/ProveedorController");
const DashboardController_1 = require("./controllers/DashboardController");
const ClienteController_1 = require("./controllers/ClienteController");
const routes = (0, express_1.Router)();
// --- DASHBOARD ---
// Esta ruta resuelve el GET /api/dashboard/resumen
routes.get("/dashboard/resumen", DashboardController_1.DashboardController.getResumen);
// --- ARTÍCULOS ---
routes.get("/articulos", ArticuloController_1.ArticuloController.getAll);
routes.post("/articulos", ArticuloController_1.ArticuloController.save);
routes.get('/articulos/kardex/:id', ArticuloController_1.ArticuloController.getKardex);
routes.put('/articulos/entrada', ArticuloController_1.ArticuloController.updateStockEntry);
// --- PROVEEDORES ---
routes.get('/proveedores', ProveedorController_1.ProveedorController.getAll);
routes.post('/proveedores', ProveedorController_1.ProveedorController.create);
routes.put('/proveedores/:id', ProveedorController_1.ProveedorController.update); // Para el botón Editar
routes.delete('/proveedores/:id', ProveedorController_1.ProveedorController.delete); // Para el botón Eliminar
// --- COMPRAS ---
routes.post("/compras/completa", CompraController_1.CompraController.registrarCompleta);
// --- VENTAS ---
routes.post("/ventas", VentaController_1.VentaController.registrar);
// --- REPORTES ---
routes.get('/reportes/inventario', ArticuloController_1.ArticuloController.getInventario);
routes.get('/reportes/ganancias', ArticuloController_1.ArticuloController.getGanancias);
routes.get("/reportes/utilidad", ReporteController_1.ReporteController.getUtilidades);
routes.get("/clientes/cedula/:cedula", ClienteController_1.ClienteController.getByCedula);
exports.default = routes;
