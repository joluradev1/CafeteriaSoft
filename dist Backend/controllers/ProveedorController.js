"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProveedorController = void 0;
const data_source_1 = require("../data-source");
class ProveedorController {
}
exports.ProveedorController = ProveedorController;
_a = ProveedorController;
// 1. OBTENER TODOS
ProveedorController.getAll = async (req, res) => {
    try {
        const query = `
                SELECT 
                    Id, 
                    RazonSocial AS Nombre, 
                    Rif_Cedula AS NIT, 
                    Telefono, 
                    Email, 
                    Direccion 
                FROM Proveedores 
                ORDER BY RazonSocial ASC
            `;
        const proveedores = await data_source_1.AppDataSource.query(query);
        res.json(proveedores);
    }
    catch (error) {
        console.error("Error al obtener proveedores:", error.message);
        res.status(500).json({ mensaje: "Error al obtener proveedores" });
    }
};
// 2. CREAR NUEVO
ProveedorController.create = async (req, res) => {
    try {
        const { Nombre, NIT, Telefono, Email, Direccion } = req.body;
        const query = `
                INSERT INTO Proveedores (Rif_Cedula, RazonSocial, Direccion, Telefono, Email) 
                VALUES (@0, @1, @2, @3, @4)
            `;
        await data_source_1.AppDataSource.query(query, [NIT, Nombre, Direccion, Telefono, Email]);
        res.status(201).json({ mensaje: "Proveedor creado con éxito" });
    }
    catch (error) {
        console.error("Error al crear proveedor:", error.message);
        res.status(500).json({ mensaje: "Error al crear proveedor" });
    }
};
// 3. ACTUALIZAR (EDITAR)
ProveedorController.update = async (req, res) => {
    try {
        const { id } = req.params;
        const { Nombre, NIT, Telefono, Email, Direccion } = req.body;
        const query = `
                UPDATE Proveedores 
                SET Rif_Cedula = @0, RazonSocial = @1, Direccion = @2, Telefono = @3, Email = @4
                WHERE Id = @5
            `;
        await data_source_1.AppDataSource.query(query, [NIT, Nombre, Direccion, Telefono, Email, id]);
        res.json({ mensaje: "Proveedor actualizado correctamente" });
    }
    catch (error) {
        console.error("Error al actualizar:", error.message);
        res.status(500).json({ mensaje: "Error al actualizar proveedor" });
    }
};
// 4. ELIMINAR
ProveedorController.delete = async (req, res) => {
    try {
        const { id } = req.params;
        await data_source_1.AppDataSource.query("DELETE FROM Proveedores WHERE Id = @0", [id]);
        res.json({ mensaje: "Proveedor eliminado con éxito" });
    }
    catch (error) {
        console.error("Error al eliminar:", error.message);
        res.status(500).json({ mensaje: "Error al eliminar proveedor. Verifique si tiene compras asociadas." });
    }
};
