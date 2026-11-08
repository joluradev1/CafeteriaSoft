import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class ProveedorController {
    // 1. OBTENER TODOS
    static getAll = async (req: Request, res: Response) => {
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
            const proveedores = await AppDataSource.query(query);
            res.json(proveedores);
        } catch (error: any) {
            console.error("Error al obtener proveedores:", error.message);
            res.status(500).json({ mensaje: "Error al obtener proveedores" });
        }
    };

    // 2. CREAR NUEVO
    static create = async (req: Request, res: Response) => {
        try {
            const { Nombre, NIT, Telefono, Email, Direccion } = req.body;
            const query = `
                INSERT INTO Proveedores (Rif_Cedula, RazonSocial, Direccion, Telefono, Email) 
                VALUES (@0, @1, @2, @3, @4)
            `;
            await AppDataSource.query(query, [NIT, Nombre, Direccion, Telefono, Email]);
            await logAuditoria({
                req,
                modulo: "PROVEEDORES",
                accion: "CREAR_PROVEEDOR",
                entidad: "Proveedores",
                estado: "OK",
                httpStatus: 201,
                payload: { nombre: Nombre, nit: NIT },
            });
            res.status(201).json({ mensaje: "Proveedor creado con éxito" });
        } catch (error: any) {
            console.error("Error al crear proveedor:", error.message);
            await logAuditoria({
                req,
                modulo: "PROVEEDORES",
                accion: "CREAR_PROVEEDOR",
                entidad: "Proveedores",
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al crear proveedor",
                payload: { nombre: req.body?.Nombre, nit: req.body?.NIT },
            });
            res.status(500).json({ mensaje: "Error al crear proveedor" });
        }
    };

    // 3. ACTUALIZAR (EDITAR)
    static update = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { Nombre, NIT, Telefono, Email, Direccion } = req.body;
            
            const query = `
                UPDATE Proveedores 
                SET Rif_Cedula = @0, RazonSocial = @1, Direccion = @2, Telefono = @3, Email = @4
                WHERE Id = @5
            `;
            
            await AppDataSource.query(query, [NIT, Nombre, Direccion, Telefono, Email, id]);
            await logAuditoria({
                req,
                modulo: "PROVEEDORES",
                accion: "ACTUALIZAR_PROVEEDOR",
                entidad: "Proveedores",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: { nombre: Nombre, nit: NIT },
            });
            res.json({ mensaje: "Proveedor actualizado correctamente" });
        } catch (error: any) {
            console.error("Error al actualizar:", error.message);
            await logAuditoria({
                req,
                modulo: "PROVEEDORES",
                accion: "ACTUALIZAR_PROVEEDOR",
                entidad: "Proveedores",
                entidadId: req.params?.id,
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al actualizar proveedor",
            });
            res.status(500).json({ mensaje: "Error al actualizar proveedor" });
        }
    };

    // 4. ELIMINAR
    static delete = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            await AppDataSource.query("DELETE FROM Proveedores WHERE Id = @0", [id]);
            await logAuditoria({
                req,
                modulo: "PROVEEDORES",
                accion: "ELIMINAR_PROVEEDOR",
                entidad: "Proveedores",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
            });
            res.json({ mensaje: "Proveedor eliminado con éxito" });
        } catch (error: any) {
            console.error("Error al eliminar:", error.message);
            await logAuditoria({
                req,
                modulo: "PROVEEDORES",
                accion: "ELIMINAR_PROVEEDOR",
                entidad: "Proveedores",
                entidadId: req.params?.id,
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al eliminar proveedor",
            });
            res.status(500).json({ mensaje: "Error al eliminar proveedor. Verifique si tiene compras asociadas." });
        }
    };
}