import { Request, Response } from "express";
import { AppDataSource } from "../data-source";

const VENTAS_FECHA_COL = ((): "Fecha" | "FechaVenta" | "FechaRegistro" => {
    const c = (process.env.VENTAS_FECHA_COLUMN || "Fecha").trim();
    if (c === "FechaVenta" || c === "FechaRegistro") return c;
    return "Fecha";
})();

export class DashboardController {
    static getResumen = async (req: Request, res: Response) => {
        try {
            const fc = VENTAS_FECHA_COL;

            // 1. Ventas reales del día (solo ventas activas Estado = 1, montos en base USD)
            const ventasQuery = await AppDataSource.query(`
                SELECT
                    COALESCE(SUM(COALESCE(v.TotalUSD, v.Total)), 0) AS total,
                    COUNT(v.Id) AS cantidad
                FROM Ventas v
                WHERE CAST(v.${fc} AS DATE) = CAST(GETDATE() AS DATE)
                  AND v.Estado = 1
            `);

            // 2. Utilidad bruta real del día (Ingresos de hoy - Costo de la mercancía vendida hoy)
            const utilidadQuery = await AppDataSource.query(`
                SELECT
                    COALESCE(SUM(
                        CAST(vd.Cantidad AS DECIMAL(18,4)) * 
                        (CAST(vd.PrecioUnitario AS DECIMAL(18,4)) - CAST(vd.CostoHistorico AS DECIMAL(18,4)))
                    ), 0) AS utilidadBruta,
                    COALESCE(SUM(
                        CAST(vd.Cantidad AS DECIMAL(18,4)) * CAST(vd.CostoHistorico AS DECIMAL(18,4))
                    ), 0) AS costoVentas
                FROM VentasDetalle vd
                INNER JOIN Ventas v ON vd.VentaId = v.Id
                WHERE CAST(v.${fc} AS DATE) = CAST(GETDATE() AS DATE)
                  AND v.Estado = 1
            `);

            // Consultar tasa VES del sistema para respaldo de compras en moneda local
            const configRows = await AppDataSource.query(`SELECT Clave, Valor FROM ConfiguracionSistema WHERE Clave = 'TASA_VES'`);
            const tasaVESActual = parseFloat(configRows[0]?.Valor || '820');

            // 3. Compras registradas en el día (solo compras activas Estado = 1, montos en base USD)
            const comprasQuery = await AppDataSource.query(`
                SELECT 
                    COALESCE(SUM(
                        CASE 
                            WHEN c.TotalUSD IS NOT NULL AND c.TotalUSD > 0 THEN c.TotalUSD
                            WHEN c.Moneda = 'VES' AND c.TasaCambio > 0 THEN c.Total / c.TasaCambio
                            WHEN c.Moneda = 'COP' AND c.TasaCambio > 0 THEN c.Total / c.TasaCambio
                            WHEN c.Total > 5000 AND @0 > 0 THEN c.Total / @0
                            ELSE c.Total
                        END
                    ), 0) AS total, 
                    COUNT(c.Id) AS cantidad
                FROM Compras c
                WHERE (
                    CAST(c.FechaDocumento AS DATE) = CAST(GETDATE() AS DATE)
                    OR CAST(DATEADD(hour, 6, c.FechaDocumento) AS DATE) = CAST(GETDATE() AS DATE)
                    OR CAST(DATEADD(hour, -6, c.FechaDocumento) AS DATE) = CAST(GETDATE() AS DATE)
                )
                  AND c.Estado = 1
            `, [tasaVESActual]);

            // 4. Productos con stock crítico (5 o menos unidades)
            const stockQuery = await AppDataSource.query(`
                SELECT COUNT(DISTINCT ArticuloId) AS critico 
                FROM Stock 
                WHERE Existencia <= 5
            `);

            const totalVentas = parseFloat(ventasQuery[0]?.total) || 0;
            const totalCompras = parseFloat(comprasQuery[0]?.total) || 0;
            let utilidadBruta = parseFloat(utilidadQuery[0]?.utilidadBruta) || 0;
            const costoVentas = parseFloat(utilidadQuery[0]?.costoVentas) || 0;

            // Fallback preventivo si no hay detalle pero hay ventas registradas
            if (utilidadBruta === 0 && totalVentas > 0 && costoVentas === 0) {
                utilidadBruta = totalVentas * 0.30;
            }

            res.json({
                totalVentas,
                totalCompras,
                cantidadVentas: parseInt(ventasQuery[0]?.cantidad) || 0,
                cantidadCompras: parseInt(comprasQuery[0]?.cantidad) || 0,
                productosBajoStock: parseInt(stockQuery[0]?.critico) || 0,
                utilidadBruta,
                costoVentas,
            });
        } catch (error) {
            console.error("Error en Dashboard:", error);
            res.status(500).json({ mensaje: "Error al calcular resumen" });
        }
    };
}
