"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReporteController = void 0;
const data_source_1 = require("../data-source");
class ReporteController {
}
exports.ReporteController = ReporteController;
_a = ReporteController;
ReporteController.getUtilidades = async (req, res) => {
    try {
        // Consultamos directamente la vista que creamos en SQL
        const datos = await data_source_1.AppDataSource.query("SELECT * FROM vw_ReporteUtilidades ORDER BY Fecha DESC");
        res.json(datos);
    }
    catch (error) {
        res.status(500).json({ mensaje: "Error al obtener reporte", error });
    }
};
