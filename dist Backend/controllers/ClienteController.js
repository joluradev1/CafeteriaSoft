"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClienteController = void 0;
const data_source_1 = require("../data-source");
const Cliente_1 = require("../entities/Cliente"); // Asegúrate de tener esta entidad
class ClienteController {
}
exports.ClienteController = ClienteController;
_a = ClienteController;
ClienteController.getByCedula = async (req, res) => {
    const { cedula } = req.params;
    try {
        const repo = data_source_1.AppDataSource.getRepository(Cliente_1.Cliente);
        // Buscamos ignorando espacios
        const cliente = await repo.findOneBy({ Cedula: cedula.trim() });
        if (!cliente) {
            return res.status(404).json({ message: "No existe" });
        }
        res.json(cliente);
    }
    catch (error) {
        res.status(500).json({ message: "Error", error });
    }
};
