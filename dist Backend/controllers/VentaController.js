"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.VentaController = void 0;
const data_source_1 = require("../data-source");
class VentaController {
}
exports.VentaController = VentaController;
_a = VentaController;
VentaController.registrar = async (req, res) => {
    // 1. Extraemos los datos del body. 
    // Nota: 'cliente' es el objeto que enviamos desde el frontend con Nombre, Cedula, etc.
    const { items, clienteId, numeroFactura, almacenId, cliente } = req.body;
    console.log(`>>> PROCESANDO VENTA: Factura ${numeroFactura} | Cliente ID: ${clienteId}`);
    try {
        const idClienteFinal = parseInt(clienteId) || 1;
        for (const item of items) {
            // 2. Usamos AppDataSource directamente o un queryRunner. 
            // Para SPs simples, AppDataSource.query es suficiente.
            await data_source_1.AppDataSource.query("EXEC sp_Venta_Registrar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9", [
                idClienteFinal, // @0: ClienteId
                numeroFactura, // @1: NumeroFactura
                item.ArticuloId || item.Id, // @2: ArticuloId (ajusta según tu objeto item)
                item.Cantidad, // @3: Cantidad
                item.PrecioUnitario || item.Precio, // @4: PrecioVenta
                almacenId || 4, // @5: AlmacenId
                cliente?.Nombre || null, // @6: NombreNuevo
                cliente?.Cedula || null, // @7: CedulaNueva
                cliente?.Telefono || null, // @8: TelefonoNuevo
                cliente?.Sector || null // @9: DireccionNueva
            ]);
        }
        res.status(201).json({ mensaje: "Venta procesada con éxito" });
    }
    catch (error) {
        // Importante: Mandamos el error específico del SP (como el de stock) al frontend
        console.error("ERROR SQL:", error.message);
        res.status(500).json({
            mensaje: "Error al procesar venta",
            error: error.message
        });
    }
};
