"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompraController = void 0;
const data_source_1 = require("../data-source");
class CompraController {
}
exports.CompraController = CompraController;
_a = CompraController;
CompraController.registrarCompleta = async (req, res) => {
    // Desestructuramos lo que viene del Frontend
    const { ProveedorId, NumeroFactura, NumeroControl, Items, AlmacenId = 4 } = req.body;
    try {
        for (const item of Items) {
            // MAPEAMOS LOS NOMBRES DEL FRONTEND AL BACKEND
            const articuloId = item.ArticuloId;
            const cantidad = item.Cantidad;
            const costo = item.CostoUnitario; // <-- Cambiado de item.Costo a item.CostoUnitario
            const precioVenta = item.PrecioVenta;
            // Ejecutamos el SP con los 8 parámetros en el orden correcto
            await data_source_1.AppDataSource.query("EXEC sp_Compra_Registrar @0, @1, @2, @3, @4, @5, @6, @7", [
                ProveedorId, // @0: int
                NumeroFactura, // @1: varchar
                NumeroControl || '', // @2: varchar
                articuloId, // @3: int
                cantidad, // @4: int
                costo, // @5: decimal (Costo Unitario)
                precioVenta, // @6: decimal (Precio Venta)
                AlmacenId // @7: int
            ]);
        }
        res.status(201).json({ mensaje: "Compra registrada correctamente." });
    }
    catch (error) {
        console.error("Error en SP:", error.message);
        res.status(500).json({
            mensaje: "Error al registrar la compra",
            error: error.message
        });
    }
};
