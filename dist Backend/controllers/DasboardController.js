"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardController = void 0;
const data_source_1 = require("../data-source");
class DashboardController {
}
exports.DashboardController = DashboardController;
_a = DashboardController;
DashboardController.getResumen = async (req, res) => {
    try {
        // 1. Total Ventas (Suma de la columna MontoTotal en Ventas)
        const ventasQuery = await data_source_1.AppDataSource.query("SELECT SUM(MontoTotal) as total, COUNT(Id) as cantidad FROM Ventas");
        // 2. Total Compras (Suma de la columna MontoTotalFactura en Compras)
        const comprasQuery = await data_source_1.AppDataSource.query("SELECT SUM(MontoTotalFactura) as total, COUNT(Id) as cantidad FROM Compras");
        // 3. Stock Crítico (Artículos con stock <= 5 o el valor que prefieras)
        // Asumiendo que la columna de stock en Articulos es 'Existencia' o 'Stock'
        const stockQuery = await data_source_1.AppDataSource.query("SELECT COUNT(Id) as critico FROM Articulos WHERE Existencia <= 5");
        const totalVentas = parseFloat(ventasQuery[0]?.total) || 0;
        const totalCompras = parseFloat(comprasQuery[0]?.total) || 0;
        res.json({
            totalVentas: totalVentas,
            totalCompras: totalCompras,
            cantidadVentas: parseInt(ventasQuery[0]?.cantidad) || 0,
            cantidadCompras: parseInt(comprasQuery[0]?.cantidad) || 0,
            productosBajoStock: parseInt(stockQuery[0]?.critico) || 0,
            utilidadBruta: totalVentas - totalCompras
        });
    }
    catch (error) {
        console.error("Error en Dashboard:", error);
        res.status(500).json({ mensaje: "Error al calcular resumen" });
    }
};
