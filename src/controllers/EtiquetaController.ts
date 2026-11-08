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
                        THEN RIGHT('0' + RTRIM(MONTH(COALESCE(c.FechaDocumento, a.FechaCreacion))), 2) + '/' + RIGHT(RTRIM(YEAR(COALESCE(c.FechaDocumento, a.FechaCreacion))), 2)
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
                        THEN RIGHT('0' + RTRIM(MONTH(COALESCE(c.FechaDocumento, a.FechaCreacion))), 2) + '/' + RIGHT(RTRIM(YEAR(COALESCE(c.FechaDocumento, a.FechaCreacion))), 2)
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
}
