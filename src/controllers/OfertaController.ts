import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class OfertaController {
    static listar = async (_req: Request, res: Response) => {
        try {
            const ofertas = await AppDataSource.query(`
                SELECT 
                    o.Id, 
                    o.Nombre, 
                    o.Tipo, 
                    o.CategoriaId, 
                    c.Nombre as CategoriaNombre,
                    o.ArticuloId, 
                    a.Nombre as ArticuloNombre, 
                    a.PrecioVenta as ArticuloPrecio,
                    o.PorcentajeDescuento, 
                    o.FechaInicio, 
                    o.FechaFin, 
                    o.Activo, 
                    o.FechaCreacion
                FROM OfertasPromociones o
                LEFT JOIN Categorias c ON o.CategoriaId = c.Id
                LEFT JOIN Articulos a ON o.ArticuloId = a.Id
                ORDER BY o.Id DESC
            `);
            return res.json(ofertas || []);
        } catch (error: any) {
            console.error("Error al listar ofertas:", error.message);
            return res.status(500).json({ mensaje: "Error al listar ofertas", error: error.message });
        }
    };

    static listarActivas = async (_req: Request, res: Response) => {
        try {
            const activas = await AppDataSource.query(`
                SELECT 
                    o.Id, 
                    o.Nombre, 
                    o.Tipo, 
                    o.CategoriaId, 
                    o.ArticuloId, 
                    o.PorcentajeDescuento
                FROM OfertasPromociones o
                WHERE o.Activo = 1
                  AND (o.FechaInicio IS NULL OR o.FechaInicio <= GETDATE())
                  AND (o.FechaFin IS NULL OR o.FechaFin >= GETDATE())
            `);
            return res.json(activas || []);
        } catch (error: any) {
            console.error("Error al listar ofertas activas:", error.message);
            return res.status(500).json({ mensaje: "Error al listar ofertas activas", error: error.message });
        }
    };

    static crear = async (req: Request, res: Response) => {
        const { Nombre, Tipo, CategoriaId, ArticuloId, PorcentajeDescuento, FechaInicio, FechaFin, Activo } = req.body;

        if (!Nombre || typeof Nombre !== 'string' || !Nombre.trim()) {
            return res.status(400).json({ mensaje: "El nombre de la oferta es obligatorio" });
        }

        const tipoNorm = String(Tipo || '').toUpperCase();
        if (tipoNorm !== 'CATEGORIA' && tipoNorm !== 'ARTICULO') {
            return res.status(400).json({ mensaje: "El tipo de oferta debe ser 'CATEGORIA' o 'ARTICULO'" });
        }

        const catId = tipoNorm === 'CATEGORIA' ? (CategoriaId ? Number(CategoriaId) : null) : null;
        const artId = tipoNorm === 'ARTICULO' ? (ArticuloId ? Number(ArticuloId) : null) : null;

        if (tipoNorm === 'CATEGORIA' && (!catId || catId <= 0)) {
            return res.status(400).json({ mensaje: "Debe seleccionar una categoría válida" });
        }

        if (tipoNorm === 'ARTICULO' && (!artId || artId <= 0)) {
            return res.status(400).json({ mensaje: "Debe seleccionar un artículo válido" });
        }

        const porcentaje = parseFloat(String(PorcentajeDescuento || 0).replace(',', '.'));
        if (!Number.isFinite(porcentaje) || porcentaje <= 0 || porcentaje > 100) {
            return res.status(400).json({ mensaje: "El porcentaje de descuento debe ser mayor a 0 y menor o igual a 100" });
        }

        try {
            await AppDataSource.query(`
                INSERT INTO OfertasPromociones (Nombre, Tipo, CategoriaId, ArticuloId, PorcentajeDescuento, FechaInicio, FechaFin, Activo)
                VALUES (@0, @1, @2, @3, @4, @5, @6, @7)
            `, [
                Nombre.trim(),
                tipoNorm,
                catId,
                artId,
                porcentaje,
                FechaInicio || null,
                FechaFin || null,
                Activo !== false ? 1 : 0
            ]);

            const nueva = await AppDataSource.query(`
                SELECT TOP 1 * FROM OfertasPromociones ORDER BY Id DESC
            `);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "CREAR_OFERTA",
                entidad: "OfertasPromociones",
                entidadId: nueva[0]?.Id,
                estado: "OK",
                httpStatus: 201,
                payload: { Nombre, Tipo: tipoNorm, porcentaje }
            });

            return res.status(201).json({ mensaje: "Oferta creada exitosamente", oferta: nueva[0] });
        } catch (error: any) {
            console.error("Error al crear oferta:", error.message);
            return res.status(500).json({ mensaje: "Error al crear oferta", error: error.message });
        }
    };

    static actualizar = async (req: Request, res: Response) => {
        const id = Number(req.params.id);
        if (!id || id <= 0) return res.status(400).json({ mensaje: "ID de oferta inválido" });

        const { Nombre, Tipo, CategoriaId, ArticuloId, PorcentajeDescuento, FechaInicio, FechaFin, Activo } = req.body;

        const tipoNorm = String(Tipo || '').toUpperCase();
        const catId = tipoNorm === 'CATEGORIA' ? (CategoriaId ? Number(CategoriaId) : null) : null;
        const artId = tipoNorm === 'ARTICULO' ? (ArticuloId ? Number(ArticuloId) : null) : null;
        const porcentaje = parseFloat(String(PorcentajeDescuento || 0).replace(',', '.'));

        try {
            await AppDataSource.query(`
                UPDATE OfertasPromociones 
                SET Nombre = @0,
                    Tipo = @1,
                    CategoriaId = @2,
                    ArticuloId = @3,
                    PorcentajeDescuento = @4,
                    FechaInicio = @5,
                    FechaFin = @6,
                    Activo = @7
                WHERE Id = @8
            `, [
                Nombre ? String(Nombre).trim() : 'Oferta',
                tipoNorm,
                catId,
                artId,
                porcentaje,
                FechaInicio || null,
                FechaFin || null,
                Activo ? 1 : 0,
                id
            ]);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "ACTUALIZAR_OFERTA",
                entidad: "OfertasPromociones",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: { id, Nombre, porcentaje, Activo }
            });

            return res.json({ mensaje: "Oferta actualizada exitosamente" });
        } catch (error: any) {
            console.error("Error al actualizar oferta:", error.message);
            return res.status(500).json({ mensaje: "Error al actualizar oferta", error: error.message });
        }
    };

    static toggleActivo = async (req: Request, res: Response) => {
        const id = Number(req.params.id);
        if (!id || id <= 0) return res.status(400).json({ mensaje: "ID de oferta inválido" });

        try {
            const rows = await AppDataSource.query(`SELECT Id, Activo FROM OfertasPromociones WHERE Id = @0`, [id]);
            if (!rows || rows.length === 0) return res.status(404).json({ mensaje: "Oferta no encontrada" });

            const nuevoEstado = rows[0].Activo ? 0 : 1;
            await AppDataSource.query(`UPDATE OfertasPromociones SET Activo = @0 WHERE Id = @1`, [nuevoEstado, id]);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "TOGGLE_OFERTA",
                entidad: "OfertasPromociones",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: { id, activo: nuevoEstado }
            });

            return res.json({ mensaje: `Oferta ${nuevoEstado ? 'activada' : 'desactivada'} correctamente`, activo: nuevoEstado === 1 });
        } catch (error: any) {
            console.error("Error al cambiar estado de oferta:", error.message);
            return res.status(500).json({ mensaje: "Error al cambiar estado de oferta", error: error.message });
        }
    };

    static eliminar = async (req: Request, res: Response) => {
        const id = Number(req.params.id);
        if (!id || id <= 0) return res.status(400).json({ mensaje: "ID de oferta inválido" });

        try {
            await AppDataSource.query(`DELETE FROM OfertasPromociones WHERE Id = @0`, [id]);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "ELIMINAR_OFERTA",
                entidad: "OfertasPromociones",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: { id }
            });

            return res.json({ mensaje: "Oferta eliminada correctamente" });
        } catch (error: any) {
            console.error("Error al eliminar oferta:", error.message);
            return res.status(500).json({ mensaje: "Error al eliminar oferta", error: error.message });
        }
    };
}
