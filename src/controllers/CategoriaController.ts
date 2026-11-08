import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class CategoriaController {
    static listar = async (req: Request, res: Response) => {
        try {
            const rows = await AppDataSource.query(`
                SELECT 
                    c.Id, 
                    c.Codigo, 
                    c.Nombre, 
                    CAST(c.PorcentajeUtilidad AS FLOAT) AS PorcentajeUtilidad, 
                    c.Activo, 
                    COUNT(a.Id) AS TotalArticulos
                FROM Categorias c
                LEFT JOIN Articulos a ON a.CategoriaId = c.Id
                GROUP BY c.Id, c.Codigo, c.Nombre, c.PorcentajeUtilidad, c.Activo
                ORDER BY c.Nombre ASC
            `);

            return res.json(rows);
        } catch (error: any) {
            console.error("Error al listar categorías:", error.message);
            return res.status(500).json({ mensaje: "Error interno al listar categorías.", error: error.message });
        }
    };

    static obtenerPorId = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const rows = await AppDataSource.query(`
                SELECT 
                    c.Id, 
                    c.Codigo, 
                    c.Nombre, 
                    CAST(c.PorcentajeUtilidad AS FLOAT) AS PorcentajeUtilidad, 
                    c.Activo, 
                    COUNT(a.Id) AS TotalArticulos
                FROM Categorias c
                LEFT JOIN Articulos a ON a.CategoriaId = c.Id
                WHERE c.Id = @0
                GROUP BY c.Id, c.Codigo, c.Nombre, c.PorcentajeUtilidad, c.Activo
            `, [id]);

            if (!rows || rows.length === 0) {
                return res.status(404).json({ mensaje: "Categoría no encontrada." });
            }

            return res.json(rows[0]);
        } catch (error: any) {
            console.error("Error al obtener categoría:", error.message);
            return res.status(500).json({ mensaje: "Error al obtener categoría.", error: error.message });
        }
    };

    static crear = async (req: Request, res: Response) => {
        try {
            const { Codigo, Nombre, PorcentajeUtilidad = 30 } = req.body;

            const nombreLimpio = String(Nombre || "").trim().toUpperCase();
            if (!nombreLimpio) {
                return res.status(400).json({ mensaje: "El nombre de la categoría es obligatorio." });
            }

            const codigoLimpio = Codigo ? String(Codigo).trim().toUpperCase() : nombreLimpio.substring(0, 3);
            const utilidad = Number(PorcentajeUtilidad) >= 0 ? Number(PorcentajeUtilidad) : 30;

            const existe = await AppDataSource.query(`SELECT Id FROM Categorias WHERE UPPER(Nombre) = @0`, [nombreLimpio]);
            if (existe && existe.length > 0) {
                return res.status(400).json({ mensaje: `Ya existe una categoría con el nombre "${nombreLimpio}".` });
            }

            const insertResult = await AppDataSource.query(`
                INSERT INTO Categorias (Codigo, Nombre, PorcentajeUtilidad, Activo)
                OUTPUT INSERTED.Id, INSERTED.Codigo, INSERTED.Nombre, CAST(INSERTED.PorcentajeUtilidad AS FLOAT) AS PorcentajeUtilidad, INSERTED.Activo
                VALUES (@0, @1, @2, 1)
            `, [codigoLimpio, nombreLimpio, utilidad]);

            const nuevaCat = insertResult[0];

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "CREAR_CATEGORIA",
                entidad: "Categorias",
                entidadId: nuevaCat.Id,
                estado: "OK",
                httpStatus: 201,
                payload: nuevaCat,
            });

            return res.status(201).json({
                mensaje: "Categoría creada con éxito.",
                categoria: { ...nuevaCat, TotalArticulos: 0 },
            });
        } catch (error: any) {
            console.error("Error al crear categoría:", error.message);
            return res.status(500).json({ mensaje: "Error interno al crear categoría.", error: error.message });
        }
    };

    static actualizar = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { Codigo, Nombre, PorcentajeUtilidad, Activo } = req.body;

            const catRows = await AppDataSource.query(`SELECT Id, Codigo, Nombre, PorcentajeUtilidad, Activo FROM Categorias WHERE Id = @0`, [id]);
            if (!catRows || catRows.length === 0) {
                return res.status(404).json({ mensaje: "Categoría no encontrada." });
            }

            const catActual = catRows[0];
            const nombreLimpio = Nombre !== undefined ? String(Nombre).trim().toUpperCase() : catActual.Nombre;
            if (!nombreLimpio) {
                return res.status(400).json({ mensaje: "El nombre de la categoría no puede estar vacío." });
            }

            const codigoLimpio = Codigo !== undefined ? String(Codigo).trim().toUpperCase() : catActual.Codigo;
            const utilidad = PorcentajeUtilidad !== undefined ? Number(PorcentajeUtilidad) : Number(catActual.PorcentajeUtilidad);
            const activo = Activo !== undefined ? (Boolean(Activo) ? 1 : 0) : (catActual.Activo ? 1 : 0);

            // Verificar duplicados de nombre
            const existe = await AppDataSource.query(`SELECT Id FROM Categorias WHERE UPPER(Nombre) = @0 AND Id != @1`, [nombreLimpio, id]);
            if (existe && existe.length > 0) {
                return res.status(400).json({ mensaje: `Ya existe otra categoría con el nombre "${nombreLimpio}".` });
            }

            await AppDataSource.query(`
                UPDATE Categorias
                SET Codigo = @1, Nombre = @2, PorcentajeUtilidad = @3, Activo = @4
                WHERE Id = @0
            `, [id, codigoLimpio, nombreLimpio, utilidad, activo]);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "ACTUALIZAR_CATEGORIA",
                entidad: "Categorias",
                entidadId: Number(id),
                estado: "OK",
                httpStatus: 200,
                payload: {
                    anterior: catActual,
                    nuevo: { Codigo: codigoLimpio, Nombre: nombreLimpio, PorcentajeUtilidad: utilidad, Activo: activo },
                },
            });

            return res.json({
                mensaje: "Categoría actualizada con éxito.",
                categoria: { Id: Number(id), Codigo: codigoLimpio, Nombre: nombreLimpio, PorcentajeUtilidad: utilidad, Activo: Boolean(activo) },
            });
        } catch (error: any) {
            console.error("Error al actualizar categoría:", error.message);
            return res.status(500).json({ mensaje: "Error interno al actualizar categoría.", error: error.message });
        }
    };

    static eliminar = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;

            const artCount = await AppDataSource.query(`SELECT COUNT(*) AS cnt FROM Articulos WHERE CategoriaId = @0`, [id]);
            const total = artCount[0]?.cnt || 0;

            if (total > 0) {
                return res.status(400).json({
                    mensaje: `No se puede eliminar la categoría porque tiene ${total} artículo(s) asignado(s). Puedes desactivarla o reasignar los artículos a otra categoría.`,
                    articulosAsociados: total,
                });
            }

            await AppDataSource.query(`DELETE FROM Categorias WHERE Id = @0`, [id]);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "ELIMINAR_CATEGORIA",
                entidad: "Categorias",
                entidadId: Number(id),
                estado: "OK",
                httpStatus: 200,
            });

            return res.json({ mensaje: "Categoría eliminada exitosamente." });
        } catch (error: any) {
            console.error("Error al eliminar categoría:", error.message);
            return res.status(500).json({ mensaje: "Error interno al eliminar categoría.", error: error.message });
        }
    };
}
