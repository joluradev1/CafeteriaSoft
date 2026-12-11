import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import fs from "fs";
import path from "path";
import os from "os";
import { exec } from "child_process";

/** Columna de fecha en tabla Ventas (lista cerrada por seguridad). */
const VENTAS_FECHA_COL = ((): "Fecha" | "FechaVenta" | "FechaRegistro" => {
    const c = (process.env.VENTAS_FECHA_COLUMN || "Fecha").trim();
    if (c === "FechaVenta" || c === "FechaRegistro") return c;
    return "Fecha";
})();

export class ReporteController {
    static getUtilidades = async (req: Request, res: Response) => {
        try {
            // Consultamos directamente la vista que creamos en SQL
            const datos = await AppDataSource.query("SELECT * FROM vw_ReporteUtilidades ORDER BY Fecha DESC");
            res.json(datos);
        } catch (error) {
            res.status(500).json({ mensaje: "Error al obtener reporte", error });
        }
    };

    /**
     * Líneas de venta por rango de fechas con existencia actual del artículo (Stock).
     * BD DB_SJQVTA: Ventas, VentasDetalle (VentaId, ArticuloId, Cantidad, PrecioUnitario), Articulos, Stock.
     * Columna de fecha en Ventas: VENTAS_FECHA_COLUMN (Fecha | FechaVenta | FechaRegistro).
     */
    static getVentasDiarias = async (req: Request, res: Response) => {
        const desde = String(req.query.desde || "").slice(0, 10);
        const hasta = String(req.query.hasta || "").slice(0, 10);
        const fechaRe = /^\d{4}-\d{2}-\d{2}$/;
        if (!fechaRe.test(desde) || !fechaRe.test(hasta)) {
            return res.status(400).json({ mensaje: "Parámetros desde y hasta son obligatorios (formato YYYY-MM-DD)." });
        }
        if (desde > hasta) {
            return res.status(400).json({ mensaje: "La fecha inicial no puede ser posterior a la fecha final." });
        }

        const fc = VENTAS_FECHA_COL;
        const sql = `
            SELECT
                v.${fc} AS FechaVenta,
                v.NumeroFactura,
                v.Estado,
                v.FechaAnulacion,
                v.SubTotal AS VentaSubTotalUSD,
                v.TotalUSD AS VentaTotalUSD,
                ISNULL(v.DescuentoUSD, 0) AS VentaDescuentoUSD,
                ISNULL(v.DescuentoPorcentaje, 0) AS VentaDescuentoPorc,
                d.ArticuloId,
                a.Codigo AS CodigoArticulo,
                a.Nombre AS NombreArticulo,
                d.Cantidad,
                d.PrecioUnitario AS PrecioVenta,
                d.PrecioOriginal,
                d.DescuentoOferta,
                d.OfertaId,
                CAST(d.Cantidad AS DECIMAL(18,4)) * CAST(d.PrecioUnitario AS DECIMAL(18,4)) AS ImporteLinea,
                CAST(ISNULL(s.Existencia, 0) AS DECIMAL(18,4)) AS ExistenciaAlReporte
            FROM Ventas v
            INNER JOIN VentasDetalle d ON d.VentaId = v.Id
            INNER JOIN Articulos a ON a.Id = d.ArticuloId
            LEFT JOIN (
                SELECT ArticuloId, SUM(Existencia) AS Existencia
                FROM Stock
                GROUP BY ArticuloId
            ) s ON s.ArticuloId = a.Id
            WHERE (
                (CAST(v.${fc} AS DATE) >= CAST(@0 AS DATE) AND CAST(v.${fc} AS DATE) <= CAST(@1 AS DATE))
                OR
                (v.FechaAnulacion IS NOT NULL AND CAST(v.FechaAnulacion AS DATE) >= CAST(@0 AS DATE) AND CAST(v.FechaAnulacion AS DATE) <= CAST(@1 AS DATE))
            )
            ORDER BY v.${fc} ASC, v.Id ASC, d.Id ASC
        `;

        try {
            try {
                await AppDataSource.query(`
                    IF COL_LENGTH('dbo.Ventas', 'FechaAnulacion') IS NULL
                    BEGIN
                        ALTER TABLE dbo.Ventas ADD FechaAnulacion DATETIME NULL;
                    END
                `);
            } catch (_) {}

            const rows = await AppDataSource.query(sql, [desde, hasta]);
            const generadoEn = new Date().toISOString();

            // Consultar total de descuentos otorgados en el periodo
            let totalDescuentos = 0;
            let facturasConDescuento = 0;
            try {
                const descRows = await AppDataSource.query(`
                    SELECT 
                        ISNULL(SUM(v.DescuentoUSD), 0) AS TotalDescuentosUSD,
                        COUNT(CASE WHEN ISNULL(v.DescuentoUSD, 0) > 0 THEN 1 END) AS FacturasConDescuento
                    FROM Ventas v
                    WHERE (CAST(v.${fc} AS DATE) >= CAST(@0 AS DATE) AND CAST(v.${fc} AS DATE) <= CAST(@1 AS DATE))
                      AND (v.Estado = 1 OR v.Estado IS NULL)
                      AND v.NumeroFactura NOT LIKE 'ANULADA-%'
                `, [desde, hasta]);
                if (descRows && descRows.length > 0) {
                    totalDescuentos = Number(Number(descRows[0].TotalDescuentosUSD || 0).toFixed(4));
                    facturasConDescuento = Number(descRows[0].FacturasConDescuento || 0);
                }
            } catch (errD) {
                console.warn("No se pudo consultar descuentos en reporte ventas diarias:", errD);
            }

            let totalVentasBrutas = 0;
            let totalDevoluciones = 0;
            let unidadesVendidas = 0;
            let unidadesDevueltas = 0;
            const facturasDevueltasSet = new Set<string>();

            const filas = (rows as any[]).map((r) => {
                const importe = Number(r.ImporteLinea) || 0;
                const cant = Number(r.Cantidad) || 0;
                const esAnulada = Boolean(r.Estado === 0 || (r.NumeroFactura && String(r.NumeroFactura).startsWith("ANULADA-")));

                let esDevolucion = false;
                let importeEfectivo = 0;
                let cantidadEfectiva = 0;

                if (!esAnulada) {
                    totalVentasBrutas += importe;
                    unidadesVendidas += cant;
                    importeEfectivo = importe;
                    cantidadEfectiva = cant;
                } else {
                    esDevolucion = true;
                    totalDevoluciones += importe;
                    unidadesDevueltas += cant;
                    facturasDevueltasSet.add(r.NumeroFactura);

                    // La venta se generó en el sistema (suma a brutas) pero fue devuelta/anulada (descuenta del neto)
                    totalVentasBrutas += importe;
                    unidadesVendidas += cant;
                    importeEfectivo = 0;
                    cantidadEfectiva = 0;
                }

                return {
                    fechaVenta: r.FechaVenta,
                    fechaAnulacion: r.FechaAnulacion || null,
                    numeroFactura: r.NumeroFactura,
                    articuloId: r.ArticuloId,
                    codigoArticulo: r.CodigoArticulo,
                    nombreArticulo: r.NombreArticulo,
                    cantidad: cantidadEfectiva,
                    cantidadOriginal: cant,
                    precioVenta: Number(r.PrecioVenta) || 0,
                    precioOriginal: Number(r.PrecioOriginal || 0),
                    descuentoOferta: Number(r.DescuentoOferta || 0),
                    ofertaId: r.OfertaId || null,
                    descuentoVentaUSD: Number(r.VentaDescuentoUSD || 0),
                    descuentoPorcentaje: Number(r.VentaDescuentoPorc || 0),
                    importeLinea: importeEfectivo,
                    importeOriginal: importe,
                    existenciaAlReporte: Number(r.ExistenciaAlReporte) || 0,
                    esDevolucion,
                    esAnulada
                };
            });

            // Total general neto descontando devoluciones y descuentos
            const totalGeneral = Number((totalVentasBrutas - totalDevoluciones - totalDescuentos).toFixed(4));
            const unidadesNetas = unidadesVendidas - unidadesDevueltas;

            res.json({
                desde,
                hasta,
                generadoEn,
                filas,
                totalGeneral,
                totalVentasBrutas: Number(totalVentasBrutas.toFixed(4)),
                totalDevoluciones: Number(totalDevoluciones.toFixed(4)),
                totalDescuentos,
                facturasConDescuento,
                unidadesVendidas,
                unidadesDevueltas,
                unidadesNetas,
                conteoDevoluciones: facturasDevueltasSet.size
            });
        } catch (error: any) {
            console.error("getVentasDiarias:", error?.message || error);
            res.status(500).json({
                mensaje:
                    "Error al obtener ventas del periodo. Verifica Ventas, VentasDetalle (VentaId, ArticuloId, Cantidad, PrecioUnitario) y la columna de fecha en Ventas (VENTAS_FECHA_COLUMN: Fecha | FechaVenta | FechaRegistro).",
                detalle: error?.message || String(error),
            });
        }
    };

    /**
     * Guarda un archivo binario (Excel, PDF) recibido en base64 en la carpeta de Descargas del usuario
     * y opcionalmente lo abre con el programa predeterminado del sistema operativo.
     */
    static guardarArchivoReporte = async (req: Request, res: Response) => {
        try {
            const { nombre, base64, abrir } = req.body;
            if (!nombre || !base64) {
                return res.status(400).json({ mensaje: "Nombre y base64 son requeridos." });
            }

            // Sanitizar nombre de archivo
            const safeName = path.basename(nombre).replace(/[^\w\d_.-]/g, "_");

            // Buscar carpeta de Descargas en Windows
            let targetDir = path.join(os.homedir(), "Downloads");
            if (!fs.existsSync(targetDir)) {
                const spanishDir = path.join(os.homedir(), "Descargas");
                if (fs.existsSync(spanishDir)) {
                    targetDir = spanishDir;
                } else {
                    targetDir = path.join(os.homedir(), "Desktop");
                    if (!fs.existsSync(targetDir)) {
                        targetDir = os.homedir();
                    }
                }
            }

            const destino = path.join(targetDir, safeName);
            const buffer = Buffer.from(base64, "base64");
            fs.writeFileSync(destino, buffer);

            // Si se solicita abrir automáticamente con la aplicación predeterminada de Windows
            if (abrir) {
                try {
                    const cmd = `start "" "${destino}"`;
                    exec(cmd, { shell: "cmd.exe" }, (err) => {
                        if (err) console.error("Error al ejecutar start:", err);
                    });
                } catch (e) {
                    console.error("No se pudo abrir automáticamente el archivo:", e);
                }
            }

            return res.json({
                success: true,
                ruta: destino,
                mensaje: `Archivo guardado exitosamente en ${destino}`
            });
        } catch (error: any) {
            console.error("Error al guardar archivo de reporte:", error);
            return res.status(500).json({ mensaje: "Error al guardar el archivo", error: error?.message });
        }
    };

    /**
     * Reporte de artículos que han quedado en cero para reposición de inventario.
     * Rango de fechas configurable (desde, hasta) y criterio opcional.
     */
    static getArticulosEnCero = async (req: Request, res: Response) => {
        try {
            const desde = String(req.query.desde || "").slice(0, 10);
            const hasta = String(req.query.hasta || "").slice(0, 10);
            const criterio = String(req.query.criterio || "AGOTADOS_EN_RANGO");
            const filtroStock = String(req.query.filtroStock || "CERO_Y_BAJO_STOCK");
            const umbralBajoStock = Math.max(1, parseInt(String(req.query.umbralBajoStock || "3"), 10) || 3);

            const fechaRe = /^\d{4}-\d{2}-\d{2}$/;
            if (!fechaRe.test(desde) || !fechaRe.test(hasta)) {
                return res.status(400).json({ mensaje: "Parámetros desde y hasta son obligatorios (formato YYYY-MM-DD)." });
            }
            if (desde > hasta) {
                return res.status(400).json({ mensaje: "La fecha inicial no puede ser posterior a la fecha final." });
            }

            // Verificar dinámicamente si existen columnas opcionales (StockMinimo, Activo) para compatibilidad con BDs antiguas
            const colCheck = await AppDataSource.query(`
                SELECT COLUMN_NAME
                FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_NAME = 'Articulos' AND COLUMN_NAME IN ('StockMinimo', 'Activo')
            `);
            const colsSet = new Set((colCheck || []).map((c: any) => String(c.COLUMN_NAME).toLowerCase()));
            const exprStockMin = colsSet.has("stockminimo") ? "ISNULL(a.StockMinimo, 0)" : "0";
            const condActivo = colsSet.has("activo") ? "ISNULL(a.Activo, 1) = 1" : "1 = 1";

            let condicionStock = `(ISNULL(s.Existencia, 0) <= 0 OR ISNULL(s.Existencia, 0) <= @2 OR (${exprStockMin} > 0 AND ISNULL(s.Existencia, 0) <= ${exprStockMin}))`;
            if (filtroStock === "SOLO_CERO") {
                condicionStock = `(ISNULL(s.Existencia, 0) <= 0)`;
            } else if (filtroStock === "SOLO_BAJO_STOCK") {
                condicionStock = `(ISNULL(s.Existencia, 0) > 0 AND (ISNULL(s.Existencia, 0) <= @2 OR (${exprStockMin} > 0 AND ISNULL(s.Existencia, 0) <= ${exprStockMin})))`;
            }

            let filtroWhere = `
                WHERE ${condActivo}
                  AND ${condicionStock}
                  AND (
                      vp.CantidadVendidaPeriodo > 0 
                      OR (CAST(vh.UltimaVentaFecha AS DATE) >= CAST(@0 AS DATE) AND CAST(vh.UltimaVentaFecha AS DATE) <= CAST(@1 AS DATE))
                  )
            `;

            if (criterio === "ULTIMA_VENTA_EN_RANGO") {
                filtroWhere = `
                    WHERE ${condActivo}
                      AND ${condicionStock}
                      AND CAST(vh.UltimaVentaFecha AS DATE) >= CAST(@0 AS DATE) 
                      AND CAST(vh.UltimaVentaFecha AS DATE) <= CAST(@1 AS DATE)
                `;
            } else if (criterio === "TODOS_EN_CERO") {
                filtroWhere = `
                    WHERE ${condActivo}
                      AND ${condicionStock}
                `;
            }

            const exprOptimoBase = `CASE WHEN (ISNULL(s.Existencia, 0) * 2) > 1 THEN (ISNULL(s.Existencia, 0) * 2) ELSE 1 END`;
            const exprStockOptimo = `
                CASE 
                    WHEN ${exprStockMin} > ISNULL(vp.CantidadVendidaPeriodo, 0) THEN ${exprStockMin}
                    WHEN ISNULL(vp.CantidadVendidaPeriodo, 0) > 0 THEN ISNULL(vp.CantidadVendidaPeriodo, 0)
                    ELSE ${exprOptimoBase}
                END
            `;

            const query = `
                WITH VentasPeriodo AS (
                    SELECT 
                        vd.ArticuloId,
                        SUM(vd.Cantidad) AS CantidadVendidaPeriodo,
                        SUM(CAST(vd.Cantidad AS DECIMAL(18,4)) * CAST(vd.PrecioUnitario AS DECIMAL(18,4))) AS TotalVendidoPeriodo,
                        MAX(v.Fecha) AS UltimaVentaPeriodo
                    FROM VentasDetalle vd
                    INNER JOIN Ventas v ON vd.VentaId = v.Id
                    WHERE CAST(v.Fecha AS DATE) >= CAST(@0 AS DATE) 
                      AND CAST(v.Fecha AS DATE) <= CAST(@1 AS DATE)
                      AND (v.Estado = 1 OR v.Estado IS NULL)
                      AND (v.NumeroFactura IS NULL OR v.NumeroFactura NOT LIKE 'ANULADA-%')
                    GROUP BY vd.ArticuloId
                ),
                ComprasPeriodo AS (
                    SELECT 
                        cd.ArticuloId,
                        SUM(cd.Cantidad) AS CantidadCompradaPeriodo
                    FROM ComprasDetalle cd
                    INNER JOIN Compras c ON cd.CompraId = c.Id
                    WHERE CAST(c.FechaDocumento AS DATE) >= CAST(@0 AS DATE)
                      AND CAST(c.FechaDocumento AS DATE) <= CAST(@1 AS DATE)
                      AND (c.Estado = 1 OR c.Estado IS NULL)
                    GROUP BY cd.ArticuloId
                ),
                VentasHistoricas AS (
                    SELECT 
                        vd.ArticuloId,
                        SUM(vd.Cantidad) AS CantidadVendidaTotal,
                        MAX(v.Fecha) AS UltimaVentaFecha
                    FROM VentasDetalle vd
                    INNER JOIN Ventas v ON vd.VentaId = v.Id
                    WHERE (v.Estado = 1 OR v.Estado IS NULL)
                      AND (v.NumeroFactura IS NULL OR v.NumeroFactura NOT LIKE 'ANULADA-%')
                    GROUP BY vd.ArticuloId
                ),
                UltimaCompra AS (
                    SELECT 
                        cd.ArticuloId,
                        cd.CostoUnitario AS UltimoCostoCompra,
                        c.FechaDocumento AS UltimaCompraFecha,
                        p.RazonSocial AS UltimoProveedor,
                        c.NumeroFactura AS UltimaFacturaCompra,
                        ROW_NUMBER() OVER(PARTITION BY cd.ArticuloId ORDER BY c.FechaDocumento DESC, c.Id DESC) AS rn
                    FROM ComprasDetalle cd
                    INNER JOIN Compras c ON cd.CompraId = c.Id
                    LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                )
                SELECT 
                    a.Id AS ArticuloId,
                    a.Codigo AS CodigoArticulo,
                    a.Nombre AS NombreArticulo,
                    a.Descripcion,
                    ${exprStockMin} AS StockMinimo,
                    ISNULL(s.Existencia, 0) AS ExistenciaActual,
                    ISNULL(vp.CantidadVendidaPeriodo, 0) AS CantidadVendidaPeriodo,
                    ISNULL(cp.CantidadCompradaPeriodo, 0) AS CantidadCompradaPeriodo,
                    -- Stock Inicial (Habían) = StockActual + Vendido - Comprado
                    CASE 
                        WHEN (ISNULL(s.Existencia, 0) + ISNULL(vp.CantidadVendidaPeriodo, 0) - ISNULL(cp.CantidadCompradaPeriodo, 0)) > 0 
                        THEN (ISNULL(s.Existencia, 0) + ISNULL(vp.CantidadVendidaPeriodo, 0) - ISNULL(cp.CantidadCompradaPeriodo, 0))
                        ELSE (ISNULL(s.Existencia, 0) + ISNULL(vp.CantidadVendidaPeriodo, 0))
                    END AS StockInicial,
                    ISNULL(vp.TotalVendidoPeriodo, 0) AS TotalVendidoPeriodo,
                    CONVERT(VARCHAR(19), vh.UltimaVentaFecha, 120) AS UltimaVentaFecha,
                    DATEDIFF(DAY, vh.UltimaVentaFecha, GETDATE()) AS DiasAgotado,
                    ISNULL(vh.CantidadVendidaTotal, 0) AS CantidadVendidaTotal,
                    ISNULL(a.CostoCompra, 0) AS CostoCompra,
                    ISNULL(a.CostoCompraUSD, 0) AS CostoCompraUSD,
                    ISNULL(a.CostoCompraCOP, 0) AS CostoCompraCOP,
                    ISNULL(a.PrecioVenta, 0) AS PrecioVenta,
                    ISNULL(a.PrecioVentaUSD, 0) AS PrecioVentaUSD,
                    ISNULL(a.PrecioVentaCOP, 0) AS PrecioVentaCOP,
                    ISNULL(uc.UltimoProveedor, 'SIN PROVEEDOR REGISTRADO') AS UltimoProveedor,
                    CONVERT(VARCHAR(10), uc.UltimaCompraFecha, 103) AS UltimaCompraFecha,
                    uc.UltimoCostoCompra,
                    -- Stock Óptimo (Nivel ideal que debería tenerse en tienda)
                    ${exprStockOptimo} AS StockOptimo,
                    -- Sugerido a reponer: diferencia entre StockOptimo y ExistenciaActual
                    CASE 
                        WHEN (${exprStockOptimo}) > ISNULL(s.Existencia, 0) 
                        THEN ((${exprStockOptimo}) - ISNULL(s.Existencia, 0))
                        ELSE 1
                    END AS SugeridoReponer
                FROM Articulos a
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                LEFT JOIN VentasPeriodo vp ON vp.ArticuloId = a.Id
                LEFT JOIN ComprasPeriodo cp ON cp.ArticuloId = a.Id
                LEFT JOIN VentasHistoricas vh ON vh.ArticuloId = a.Id
                LEFT JOIN UltimaCompra uc ON uc.ArticuloId = a.Id AND uc.rn = 1
                ${filtroWhere}
                ORDER BY 
                    CASE WHEN ISNULL(s.Existencia, 0) <= 0 THEN 0 ELSE 1 END ASC,
                    vp.CantidadVendidaPeriodo DESC, 
                    vh.UltimaVentaFecha DESC, 
                    a.Nombre ASC;
            `;

            const paramsQuery = filtroStock === "SOLO_CERO" ? [desde, hasta] : [desde, hasta, umbralBajoStock];
            const rows = await AppDataSource.query(query, paramsQuery);

            let totalUnidadesVendidasPeriodo = 0;
            let totalInversionSugeridaUSD = 0;
            let totalInversionSugeridaCOP = 0;
            let totalAgotados = 0;
            let totalBajoStock = 0;
            const proveedoresSet = new Set<string>();

            const articulos = rows.map((r: any) => {
                const vendidasPeriodo = Number(r.CantidadVendidaPeriodo || 0);
                const compradasPeriodo = Number(r.CantidadCompradaPeriodo || 0);
                const stockInicial = Number(r.StockInicial || 0);
                const stockActual = Number(r.ExistenciaActual || 0);
                const stockOptimo = Number(r.StockOptimo || 0);
                const sugerido = Number(r.SugeridoReponer || 0);
                const costoUSD = Number(r.CostoCompraUSD || r.CostoCompra || 0);
                const costoCOP = Number(r.CostoCompraCOP || 0);
                const diasAgotado = r.DiasAgotado !== null && r.DiasAgotado !== undefined ? Number(r.DiasAgotado) : null;

                totalUnidadesVendidasPeriodo += vendidasPeriodo;
                totalInversionSugeridaUSD += sugerido * costoUSD;
                totalInversionSugeridaCOP += sugerido * costoCOP;

                if (stockActual <= 0) {
                    totalAgotados++;
                } else {
                    totalBajoStock++;
                }

                if (r.UltimoProveedor && r.UltimoProveedor !== 'SIN PROVEEDOR REGISTRADO') {
                    proveedoresSet.add(r.UltimoProveedor);
                }

                // Nivel de prioridad de reposición
                let prioridad: 'ALTA' | 'MEDIA' | 'BAJA' = 'BAJA';
                if (stockActual <= 0 && (vendidasPeriodo >= 10 || (vendidasPeriodo >= 5 && diasAgotado !== null && diasAgotado >= 3))) {
                    prioridad = 'ALTA';
                } else if (vendidasPeriodo >= 3) {
                    prioridad = 'MEDIA';
                }

                return {
                    articuloId: r.ArticuloId,
                    codigoArticulo: r.CodigoArticulo,
                    nombreArticulo: r.NombreArticulo,
                    descripcion: r.Descripcion,
                    stockInicial,
                    cantidadCompradaPeriodo: compradasPeriodo,
                    cantidadVendidaPeriodo: vendidasPeriodo,
                    existenciaActual: stockActual,
                    estadoStock: stockActual <= 0 ? 'AGOTADO' : 'BAJO_STOCK',
                    stockMinimo: Number(r.StockMinimo || 0),
                    stockOptimo,
                    sugeridoReponer: sugerido,
                    totalVendidoPeriodo: Number(r.TotalVendidoPeriodo || 0),
                    ultimaVentaFecha: r.UltimaVentaFecha || null,
                    diasAgotado,
                    prioridad,
                    cantidadVendidaTotal: Number(r.CantidadVendidaTotal || 0),
                    costoCompra: Number(r.CostoCompra || 0),
                    costoCompraUSD: costoUSD,
                    costoCompraCOP: costoCOP,
                    precioVenta: Number(r.PrecioVenta || 0),
                    precioVentaUSD: Number(r.PrecioVentaUSD || 0),
                    precioVentaCOP: Number(r.PrecioVentaCOP || 0),
                    ultimoProveedor: r.UltimoProveedor,
                    ultimaCompraFecha: r.UltimaCompraFecha || null,
                    ultimoCostoCompra: r.UltimoCostoCompra ? Number(r.UltimoCostoCompra) : null,
                    subtotalEstimadoUSD: Number((sugerido * costoUSD).toFixed(2)),
                    subtotalEstimadoCOP: Math.round(sugerido * costoCOP)
                };
            });

            res.json({
                desde,
                hasta,
                criterio,
                filtroStock,
                umbralBajoStock,
                generadoEn: new Date().toISOString(),
                totalArticulos: articulos.length,
                totalAgotados,
                totalBajoStock,
                totalUnidadesVendidasPeriodo,
                totalInversionSugeridaUSD: Number(totalInversionSugeridaUSD.toFixed(2)),
                totalInversionSugeridaCOP: Math.round(totalInversionSugeridaCOP),
                totalProveedores: proveedoresSet.size,
                proveedoresDisponibles: Array.from(proveedoresSet).sort(),
                articulos
            });
        } catch (error: any) {
            console.error("Error en getArticulosEnCero:", error?.message || error);
            res.status(500).json({
                mensaje: "Error al obtener reporte de artículos en cero.",
                detalle: error?.message || String(error)
            });
        }
    };
}