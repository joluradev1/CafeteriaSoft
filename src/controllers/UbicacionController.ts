import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class UbicacionController {
    static listar = async (_req: Request, res: Response) => {
        try {
            const rows = await AppDataSource.query(`
                SELECT
                    u.Id,
                    u.Nombre,
                    u.Descripcion,
                    u.Activo,
                    u.FechaCreacion,
                    (SELECT COUNT(1) FROM Articulos a WHERE a.UbicacionId = u.Id) AS TotalArticulos
                FROM Ubicaciones u
                ORDER BY u.Nombre ASC
            `);
            return res.json(rows || []);
        } catch (error: any) {
            console.error("Error listando ubicaciones:", error?.message);
            return res.status(500).json({ mensaje: "Error al listar ubicaciones", error: error?.message });
        }
    };

    static crear = async (req: Request, res: Response) => {
        try {
            const nombre = String(req.body?.Nombre || req.body?.nombre || "").trim().toUpperCase();
            const descripcion = String(req.body?.Descripcion || req.body?.descripcion || "").trim();

            if (!nombre) {
                return res.status(400).json({ mensaje: "El nombre de la ubicación es obligatorio (ej: ESTANTE 1, NEVERA 1, VITRINA 2)." });
            }

            const existe = await AppDataSource.query(`SELECT Id FROM Ubicaciones WHERE UPPER(Nombre) = @0`, [nombre]);
            if (existe && existe.length > 0) {
                return res.status(400).json({ mensaje: `Ya existe una ubicación con el nombre "${nombre}".` });
            }

            const inserted = await AppDataSource.query(
                `INSERT INTO Ubicaciones (Nombre, Descripcion, Activo)
                 OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Descripcion, INSERTED.Activo, INSERTED.FechaCreacion
                 VALUES (@0, @1, 1)`,
                [nombre, descripcion || null]
            );

            const nueva = inserted[0];
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "CREAR_UBICACION",
                entidad: "Ubicaciones",
                entidadId: nueva?.Id,
                estado: "OK",
                httpStatus: 201,
                payload: { nombre, descripcion },
            });

            return res.status(201).json({ ...nueva, TotalArticulos: 0 });
        } catch (error: any) {
            console.error("Error creando ubicación:", error?.message);
            return res.status(400).json({ mensaje: error?.message || "Error al crear ubicación" });
        }
    };

    static actualizar = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            const nombre = String(req.body?.Nombre || req.body?.nombre || "").trim().toUpperCase();
            const descripcion = String(req.body?.Descripcion || req.body?.descripcion || "").trim();

            if (!id || !nombre) {
                return res.status(400).json({ mensaje: "ID y nombre de ubicación son obligatorios." });
            }

            const duplicada = await AppDataSource.query(
                `SELECT Id FROM Ubicaciones WHERE UPPER(Nombre) = @0 AND Id <> @1`,
                [nombre, id]
            );
            if (duplicada && duplicada.length > 0) {
                return res.status(400).json({ mensaje: `Ya existe otra ubicación llamada "${nombre}".` });
            }

            await AppDataSource.query(
                `UPDATE Ubicaciones SET Nombre = @0, Descripcion = @1 WHERE Id = @2`,
                [nombre, descripcion || null, id]
            );

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "EDITAR_UBICACION",
                entidad: "Ubicaciones",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: { nombre, descripcion },
            });

            return res.json({ Id: id, Nombre: nombre, Descripcion: descripcion });
        } catch (error: any) {
            console.error("Error actualizando ubicación:", error?.message);
            return res.status(400).json({ mensaje: error?.message || "Error al actualizar ubicación" });
        }
    };

    static eliminar = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!id) return res.status(400).json({ mensaje: "ID inválido" });

            // Liberar artículos que apuntaban a esta ubicación antes de eliminarla
            await AppDataSource.query(`UPDATE Articulos SET UbicacionId = NULL WHERE UbicacionId = @0`, [id]);
            await AppDataSource.query(`DELETE FROM Ubicaciones WHERE Id = @0`, [id]);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "ELIMINAR_UBICACION",
                entidad: "Ubicaciones",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
            });

            return res.json({ mensaje: "Ubicación eliminada correctamente." });
        } catch (error: any) {
            console.error("Error eliminando ubicación:", error?.message);
            return res.status(400).json({ mensaje: error?.message || "Error al eliminar ubicación" });
        }
    };
}
