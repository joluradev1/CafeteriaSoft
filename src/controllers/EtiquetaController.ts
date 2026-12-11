import { Request, Response } from "express";
import { AppDataSource } from "../data-source";

export class EtiquetaController {
    // 1. Obtener artículos del inventario para etiquetas
    static getInventario = async (req: Request, res: Response) => {
        try {
            const query = `
                SELECT 
                    a.Id,
                    a.Codigo,
                    a.Codigo AS CodigoBarra,
                    a.Nombre AS Descripcion,
                    a.Nombre,
                    a.CostoCompra,
                    a.PrecioVenta,
                    a.CostoCompraUSD,
                    a.CostoCompraCOP,
                    a.CostoCompraVES,
                    a.PrecioVentaUSD,
                    a.PrecioVentaCOP,
                    a.PrecioVentaVES,
                    ISNULL(CONVERT(VARCHAR(10), a.FechaVencimiento, 103), '') AS FechaVencimiento,
                    ISNULL(s.Existencia, 0) AS Existencia,
                    'COL' AS Pais,
                    CASE 
                        WHEN COALESCE(c.FechaDocumento, a.FechaCreacion) IS NOT NULL 
                        THEN CONVERT(VARCHAR(10), COALESCE(c.FechaDocumento, a.FechaCreacion), 103)
                        ELSE ''
                    END AS FechaEntrada,
                    ISNULL(CONVERT(VARCHAR(10), c.FechaDocumento, 103), CONVERT(VARCHAR(10), a.FechaCreacion, 103)) AS FechaIngreso,
                    ISNULL(CONVERT(VARCHAR(10), c.FechaDocumento, 103), CONVERT(VARCHAR(10), a.FechaCreacion, 103)) AS Fecha,
                    '' AS CodigoDrogueria,
                    p.RazonSocial AS ProveedorNombre
                FROM Articulos a
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                OUTER APPLY (
                    SELECT TOP 1 cd.CompraId, comp.ProveedorId, comp.FechaDocumento
                    FROM ComprasDetalle cd
                    INNER JOIN Compras comp ON cd.CompraId = comp.Id
                    WHERE cd.ArticuloId = a.Id
                    ORDER BY comp.FechaDocumento DESC, comp.Id DESC
                ) c
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                ORDER BY a.Nombre ASC
            `;
            const articulos = await AppDataSource.query(query);
            res.json(articulos);
        } catch (error: any) {
            console.error("Error al obtener artículos para etiquetas:", error.message);
            res.status(500).json({ error: error.message });
        }
    };

    // 2. Obtener lista de compras para selección
    static getCompras = async (req: Request, res: Response) => {
        try {
            const query = `
                SELECT TOP 200
                    c.Id,
                    c.NumeroFactura,
                    CONVERT(VARCHAR(10), c.FechaDocumento, 103) AS Fecha,
                    c.Total,
                    ISNULL(p.RazonSocial, 'PROVEEDOR GENERAL') AS ProveedorNombre
                FROM Compras c
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                ORDER BY c.FechaDocumento DESC, c.Id DESC
            `;
            const compras = await AppDataSource.query(query);
            res.json(compras);
        } catch (error: any) {
            console.error("Error al obtener compras:", error.message);
            res.status(500).json({ error: error.message });
        }
    };

    // 3. Obtener detalle de ítems de una o varias compras para etiquetas
    static getCompraDetalle = async (req: Request, res: Response) => {
        try {
            const rawParam = (req.query.ids as string) || req.params.id || "";
            const ids = rawParam
                .split(",")
                .map((s) => parseInt(s.trim(), 10))
                .filter((n) => !isNaN(n) && n > 0);

            if (ids.length === 0) {
                return res.status(400).json({ error: "No se proporcionaron IDs de compra válidos" });
            }

            const placeholders = ids.map((_, idx) => `@${idx}`).join(", ");
            const query = `
                SELECT 
                    cd.Id AS DetalleId,
                    cd.ArticuloId AS Id,
                    cd.CompraId,
                    c.NumeroFactura,
                    a.Codigo,
                    a.Codigo AS CodigoBarra,
                    a.Nombre AS Descripcion,
                    a.Nombre,
                    cd.Cantidad,
                    cd.CostoUnitario AS CostoCompra,
                    a.PrecioVenta,
                    a.CostoCompraUSD,
                    a.CostoCompraCOP,
                    a.CostoCompraVES,
                    a.PrecioVentaUSD,
                    a.PrecioVentaCOP,
                    a.PrecioVentaVES,
                    ISNULL(CONVERT(VARCHAR(10), a.FechaVencimiento, 103), '') AS FechaVencimiento,
                    'COL' AS Pais,
                    CASE 
                        WHEN COALESCE(c.FechaDocumento, a.FechaCreacion) IS NOT NULL 
                        THEN CONVERT(VARCHAR(10), COALESCE(c.FechaDocumento, a.FechaCreacion), 103)
                        ELSE ''
                    END AS FechaEntrada,
                    CONVERT(VARCHAR(10), c.FechaDocumento, 103) AS FechaIngreso,
                    CONVERT(VARCHAR(10), c.FechaDocumento, 103) AS Fecha,
                    '' AS CodigoDrogueria,
                    p.RazonSocial AS ProveedorNombre
                FROM ComprasDetalle cd
                INNER JOIN Articulos a ON cd.ArticuloId = a.Id
                INNER JOIN Compras c ON cd.CompraId = c.Id
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                WHERE cd.CompraId IN (${placeholders})
                ORDER BY c.FechaDocumento DESC, cd.Id ASC
            `;
            const detalle = await AppDataSource.query(query, ids);
            res.json(detalle);
        } catch (error: any) {
            console.error("Error al obtener detalle de compra para etiquetas:", error.message);
            res.status(500).json({ error: error.message });
        }
    };

    // 4. Obtener cola de etiquetas pendientes de reemplazo (generadas desde Modo Admin en Inventario)
    static getPendientes = async (_req: Request, res: Response) => {
        try {
            const query = `
                SELECT
                    ep.Id AS PendienteId,
                    ep.ArticuloId AS Id,
                    ep.CantidadEtiquetas AS Cantidad,
                    ep.Motivo,
                    ep.UsuarioNombre,
                    CONVERT(VARCHAR(16), ep.FechaRegistro, 120) AS FechaRegistro,
                    a.Codigo,
                    a.Codigo AS CodigoBarra,
                    a.Nombre AS Descripcion,
                    a.Nombre,
                    a.CostoCompra,
                    a.PrecioVenta,
                    a.CostoCompraUSD,
                    a.CostoCompraCOP,
                    a.CostoCompraVES,
                    a.PrecioVentaUSD,
                    a.PrecioVentaCOP,
                    a.PrecioVentaVES,
                    ISNULL(CONVERT(VARCHAR(10), a.FechaVencimiento, 103), '') AS FechaVencimiento,
                    ISNULL(s.Existencia, 0) AS Existencia,
                    'COL' AS Pais,
                    CASE
                        WHEN COALESCE(c.FechaDocumento, a.FechaCreacion) IS NOT NULL
                        THEN CONVERT(VARCHAR(10), COALESCE(c.FechaDocumento, a.FechaCreacion), 103)
                        ELSE ''
                    END AS FechaEntrada,
                    '' AS CodigoDrogueria,
                    p.RazonSocial AS ProveedorNombre
                FROM EtiquetasPendientes ep
                INNER JOIN Articulos a ON ep.ArticuloId = a.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                OUTER APPLY (
                    SELECT TOP 1 cd.CompraId, comp.ProveedorId, comp.FechaDocumento
                    FROM ComprasDetalle cd
                    INNER JOIN Compras comp ON cd.CompraId = comp.Id
                    WHERE cd.ArticuloId = a.Id
                    ORDER BY comp.FechaDocumento DESC, comp.Id DESC
                ) c
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                WHERE ep.Estado = 'PENDIENTE'
                ORDER BY ep.FechaRegistro DESC
            `;
            const rows = await AppDataSource.query(query);
            res.json(rows || []);
        } catch (error: any) {
            console.error("Error al obtener etiquetas pendientes:", error.message);
            res.status(500).json({ error: error.message });
        }
    };

    // 5. Marcar etiquetas pendientes como impresas (seleccionadas o todas)
    static marcarPendientesImpresas = async (req: Request, res: Response) => {
        try {
            const ids = Array.isArray(req.body?.ids)
                ? req.body.ids.map((n: any) => Number(n)).filter((n: number) => n > 0)
                : [];

            if (ids.length > 0) {
                await AppDataSource.query(
                    `UPDATE EtiquetasPendientes SET Estado = 'IMPRESA', FechaImpresion = GETDATE()
                     WHERE ArticuloId IN (${ids.join(",")}) AND Estado = 'PENDIENTE'`
                );
            } else {
                await AppDataSource.query(
                    `UPDATE EtiquetasPendientes SET Estado = 'IMPRESA', FechaImpresion = GETDATE()
                     WHERE Estado = 'PENDIENTE'`
                );
            }
            return res.json({ mensaje: "Etiquetas marcadas como impresas correctamente." });
        } catch (error: any) {
            console.error("Error marcando etiquetas impresas:", error.message);
            return res.status(500).json({ mensaje: "Error al actualizar cola de etiquetas", error: error.message });
        }
    };

    // 6. Quitar un ítem individual de la cola de etiquetas pendientes
    static eliminarPendiente = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!id) return res.status(400).json({ mensaje: "ID inválido" });
            await AppDataSource.query(
                `UPDATE EtiquetasPendientes SET Estado = 'DESCARTADA' WHERE ArticuloId = @0 AND Estado = 'PENDIENTE'`,
                [id]
            );
            return res.json({ mensaje: "Etiqueta removida de la cola." });
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error al remover etiqueta", error: error.message });
        }
    };
}
