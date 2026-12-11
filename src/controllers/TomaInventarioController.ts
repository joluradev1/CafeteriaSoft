import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class TomaInventarioController {
    static listarSesiones = async (_req: Request, res: Response) => {
        try {
            const rows = await AppDataSource.query(`
                SELECT TOP 60
                    t.Id,
                    t.Codigo,
                    t.AlmacenId,
                    t.UbicacionId,
                    u.Nombre AS UbicacionNombre,
                    t.CategoriaId,
                    c.Nombre AS CategoriaNombre,
                    t.ModoCiego,
                    t.Estado,
                    t.Observacion,
                    t.UsuarioId,
                    t.UsuarioNombre,
                    t.TotalArticulosContados,
                    CAST(t.TotalDiferenciasPositivas AS FLOAT) AS TotalDiferenciasPositivas,
                    CAST(t.TotalDiferenciasNegativas AS FLOAT) AS TotalDiferenciasNegativas,
                    CAST(t.ImpactoFinancieroUSD AS FLOAT) AS ImpactoFinancieroUSD,
                    t.FechaInicio,
                    t.FechaCierre
                FROM TomasInventario t
                LEFT JOIN Ubicaciones u ON u.Id = t.UbicacionId
                LEFT JOIN Categorias c ON c.Id = t.CategoriaId
                ORDER BY
                    CASE WHEN t.Estado = 'EN_PROCESO' THEN 0 ELSE 1 END,
                    t.FechaInicio DESC
            `);
            return res.json(rows || []);
        } catch (error: any) {
            console.error("Error listando tomas de inventario:", error?.message);
            return res.status(500).json({ mensaje: "Error al listar tomas de inventario", error: error?.message });
        }
    };

    static crearSesion = async (req: Request, res: Response) => {
        try {
            const almacenId = Number(req.body?.almacenId || 4);
            const ubicacionId = req.body?.ubicacionId ? Number(req.body.ubicacionId) : null;
            const categoriaId = req.body?.categoriaId ? Number(req.body.categoriaId) : null;
            const modoCiego = Boolean(req.body?.modoCiego);
            const observacion = String(req.body?.observacion || "").trim();

            const user = (req as any).user;
            const usuarioId = user?.userId || user?.id || null;
            const usuarioNombre = user?.nombreCompleto || user?.usuario || "Admin";

            const now = new Date();
            const pad = (n: number) => String(n).padStart(2, "0");
            const codigo = `TI-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;

            const inserted = await AppDataSource.query(
                `INSERT INTO TomasInventario (
                    Codigo, AlmacenId, UbicacionId, CategoriaId, ModoCiego, Estado, Observacion, UsuarioId, UsuarioNombre
                )
                OUTPUT INSERTED.Id, INSERTED.Codigo, INSERTED.FechaInicio
                VALUES (@0, @1, @2, @3, @4, 'EN_PROCESO', @5, @6, @7)`,
                [codigo, almacenId, ubicacionId, categoriaId, modoCiego ? 1 : 0, observacion || null, usuarioId, usuarioNombre]
            );

            const tomaId = inserted[0]?.Id;
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "INICIAR_TOMA_INVENTARIO",
                entidad: "TomasInventario",
                entidadId: tomaId,
                estado: "OK",
                httpStatus: 201,
                payload: { codigo, almacenId, ubicacionId, categoriaId, modoCiego },
            });

            return res.status(201).json(inserted[0]);
        } catch (error: any) {
            console.error("Error creando toma de inventario:", error?.message);
            return res.status(500).json({ mensaje: "Error al iniciar la toma de inventario", error: error?.message });
        }
    };

    static obtenerDetalle = async (req: Request, res: Response) => {
        try {
            const tomaId = Number(req.params.id);
            if (!tomaId) return res.status(400).json({ mensaje: "ID inválido" });

            const cabRows = await AppDataSource.query(
                `SELECT TOP 1
                    t.*,
                    u.Nombre AS UbicacionNombre,
                    c.Nombre AS CategoriaNombre
                 FROM TomasInventario t
                 LEFT JOIN Ubicaciones u ON u.Id = t.UbicacionId
                 LEFT JOIN Categorias c ON c.Id = t.CategoriaId
                 WHERE t.Id = @0`,
                [tomaId]
            );
            if (!cabRows || cabRows.length === 0) {
                return res.status(404).json({ mensaje: "Sesión de toma de inventario no encontrada." });
            }

            const toma = cabRows[0];
            const almacenId = Number(toma.AlmacenId || 4);

            // Si la toma está APLICADA, mostramos únicamente los registros que se contaron en esa sesión
            if (toma.Estado !== "EN_PROCESO") {
                const detalleCerrado = await AppDataSource.query(
                    `SELECT
                        d.Id AS DetalleId,
                        d.ArticuloId,
                        a.Codigo,
                        a.Nombre,
                        c.Nombre AS CategoriaNombre,
                        d.UbicacionId,
                        u.Nombre AS UbicacionNombre,
                        CAST(d.StockSistema AS FLOAT) AS StockSistema,
                        CAST(d.StockFisico AS FLOAT) AS StockFisico,
                        CAST(d.Diferencia AS FLOAT) AS Diferencia,
                        CAST(d.CostoUnitarioUSD AS FLOAT) AS CostoUnitarioUSD,
                        CAST(ISNULL(a.PrecioVentaUSD, ISNULL(a.PrecioVenta, 0)) AS FLOAT) AS PrecioVentaUSD,
                        CAST(ISNULL(a.PrecioVentaCOP, 0) AS FLOAT) AS PrecioVentaCOP,
                        CAST(ISNULL(a.PrecioVentaVES, 0) AS FLOAT) AS PrecioVentaVES,
                        CONVERT(VARCHAR(10), a.FechaVencimiento, 23) AS FechaVencimiento,
                        CAST(d.ImpactoUSD AS FLOAT) AS ImpactoUSD,
                        1 AS Contado,
                        d.FechaConteo
                     FROM TomasInventarioDetalle d
                     INNER JOIN Articulos a ON a.Id = d.ArticuloId
                     LEFT JOIN Categorias c ON c.Id = a.CategoriaId
                     LEFT JOIN Ubicaciones u ON u.Id = ISNULL(d.UbicacionId, a.UbicacionId)
                     WHERE d.TomaId = @0
                     ORDER BY u.Nombre ASC, a.Nombre ASC`,
                    [tomaId]
                );
                return res.json({ toma, items: detalleCerrado || [] });
            }

            // Si está EN_PROCESO, combinamos los artículos del alcance (Ubicación / Categoría) con los ya contados
            const params: any[] = [tomaId, almacenId];
            let whereExtra = "WHERE ISNULL(a.Activo, 1) = 1";
            if (toma.UbicacionId) {
                params.push(Number(toma.UbicacionId));
                whereExtra += ` AND (a.UbicacionId = @${params.length - 1} OR d.Id IS NOT NULL)`;
            }
            if (toma.CategoriaId) {
                params.push(Number(toma.CategoriaId));
                whereExtra += ` AND (a.CategoriaId = @${params.length - 1} OR d.Id IS NOT NULL)`;
            }

            const items = await AppDataSource.query(
                `SELECT
                    d.Id AS DetalleId,
                    a.Id AS ArticuloId,
                    a.Codigo,
                    a.Nombre,
                    a.CategoriaId,
                    c.Nombre AS CategoriaNombre,
                    a.UbicacionId,
                    u.Nombre AS UbicacionNombre,
                    CAST(ISNULL(s.Existencia, 0) AS FLOAT) AS StockSistema,
                    CASE WHEN d.Id IS NOT NULL THEN CAST(d.StockFisico AS FLOAT) ELSE NULL END AS StockFisico,
                    CASE WHEN d.Id IS NOT NULL THEN CAST(d.StockFisico - ISNULL(s.Existencia, 0) AS FLOAT) ELSE 0 END AS Diferencia,
                    CAST(ISNULL(a.CostoCompraUSD, ISNULL(a.CostoCompra, 0)) AS FLOAT) AS CostoUnitarioUSD,
                    CAST(ISNULL(a.PrecioVentaUSD, ISNULL(a.PrecioVenta, 0)) AS FLOAT) AS PrecioVentaUSD,
                    CAST(ISNULL(a.PrecioVentaCOP, 0) AS FLOAT) AS PrecioVentaCOP,
                    CAST(ISNULL(a.PrecioVentaVES, 0) AS FLOAT) AS PrecioVentaVES,
                    CONVERT(VARCHAR(10), a.FechaVencimiento, 23) AS FechaVencimiento,
                    CASE WHEN d.Id IS NOT NULL THEN CAST((d.StockFisico - ISNULL(s.Existencia, 0)) * ISNULL(a.CostoCompraUSD, ISNULL(a.CostoCompra, 0)) AS FLOAT) ELSE 0 END AS ImpactoUSD,
                    CASE WHEN d.Id IS NOT NULL THEN 1 ELSE 0 END AS Contado,
                    d.FechaConteo
                 FROM Articulos a
                 LEFT JOIN Categorias c ON c.Id = a.CategoriaId
                 LEFT JOIN Ubicaciones u ON u.Id = a.UbicacionId
                 LEFT JOIN Stock s ON s.ArticuloId = a.Id AND s.AlmacenId = @1
                 LEFT JOIN TomasInventarioDetalle d ON d.ArticuloId = a.Id AND d.TomaId = @0
                 ${whereExtra}
                 ORDER BY CASE WHEN d.Id IS NOT NULL THEN 0 ELSE 1 END, u.Nombre ASC, a.Nombre ASC`,
                params
            );

            return res.json({ toma, items: items || [] });
        } catch (error: any) {
            console.error("Error obteniendo detalle de toma:", error?.message);
            return res.status(500).json({ mensaje: "Error al cargar el detalle de la toma de inventario", error: error?.message });
        }
    };

    static registrarConteo = async (req: Request, res: Response) => {
        try {
            const tomaId = Number(req.params.id);
            const {
                articuloId,
                codigo,
                cantidad,
                modo = "FIJAR",
                ubicacionId,
                fechaVencimiento,
                generarEtiqueta = false,
                cantidadEtiquetas,
            } = req.body;
            const cantNum = Number(cantidad);

            if (!tomaId || (!articuloId && !codigo) || isNaN(cantNum) || cantNum < 0) {
                return res.status(400).json({ mensaje: "Datos de conteo inválidos." });
            }

            const tomaRows = await AppDataSource.query(
                `SELECT TOP 1 * FROM TomasInventario WHERE Id = @0 AND Estado = 'EN_PROCESO'`,
                [tomaId]
            );
            if (!tomaRows || tomaRows.length === 0) {
                return res.status(400).json({ mensaje: "La toma de inventario no existe o ya fue finalizada." });
            }
            const toma = tomaRows[0];
            const almacenId = Number(toma.AlmacenId || 4);

            // Buscar artículo por ID o por Código exacto (escáner de código de barras)
            let artRows: any[] = [];
            if (articuloId) {
                artRows = await AppDataSource.query(
                    `SELECT TOP 1 a.Id, a.Codigo, a.Nombre, a.UbicacionId,
                            CAST(ISNULL(a.CostoCompraUSD, ISNULL(a.CostoCompra, 0)) AS FLOAT) AS CostoUSD,
                            CAST(ISNULL(a.PrecioVentaUSD, ISNULL(a.PrecioVenta, 0)) AS FLOAT) AS PrecioVentaUSD,
                            CAST(ISNULL(a.PrecioVentaCOP, 0) AS FLOAT) AS PrecioVentaCOP,
                            CAST(ISNULL(a.PrecioVentaVES, 0) AS FLOAT) AS PrecioVentaVES,
                            CONVERT(VARCHAR(10), a.FechaVencimiento, 23) AS FechaVencimiento,
                            CAST(ISNULL(s.Existencia, 0) AS FLOAT) AS StockSistema
                     FROM Articulos a
                     LEFT JOIN Stock s ON s.ArticuloId = a.Id AND s.AlmacenId = @1
                     WHERE a.Id = @0`,
                    [Number(articuloId), almacenId]
                );
            } else {
                const codClean = String(codigo).trim();
                artRows = await AppDataSource.query(
                    `SELECT TOP 1 a.Id, a.Codigo, a.Nombre, a.UbicacionId,
                            CAST(ISNULL(a.CostoCompraUSD, ISNULL(a.CostoCompra, 0)) AS FLOAT) AS CostoUSD,
                            CAST(ISNULL(a.PrecioVentaUSD, ISNULL(a.PrecioVenta, 0)) AS FLOAT) AS PrecioVentaUSD,
                            CAST(ISNULL(a.PrecioVentaCOP, 0) AS FLOAT) AS PrecioVentaCOP,
                            CAST(ISNULL(a.PrecioVentaVES, 0) AS FLOAT) AS PrecioVentaVES,
                            CONVERT(VARCHAR(10), a.FechaVencimiento, 23) AS FechaVencimiento,
                            CAST(ISNULL(s.Existencia, 0) AS FLOAT) AS StockSistema
                     FROM Articulos a
                     LEFT JOIN Stock s ON s.ArticuloId = a.Id AND s.AlmacenId = @1
                     WHERE UPPER(a.Codigo) = UPPER(@0)`,
                    [codClean, almacenId]
                );
            }

            if (!artRows || artRows.length === 0) {
                return res.status(404).json({ mensaje: `No se encontró ningún artículo con el código "${codigo || articuloId}".` });
            }

            const art = artRows[0];
            const stockSistema = Number(art.StockSistema || 0);
            const costoUSD = Number(art.CostoUSD || 0);

            // Si se envió una nueva ubicación desde el conteo, actualizarla también en Articulos
            let ubicacionFinal = art.UbicacionId || toma.UbicacionId || null;
            if (ubicacionId !== undefined) {
                ubicacionFinal = ubicacionId ? Number(ubicacionId) : null;
                await AppDataSource.query(`UPDATE Articulos SET UbicacionId = @0 WHERE Id = @1`, [ubicacionFinal, art.Id]);
            }

            // Si se envió Fecha de Vencimiento desde el conteo, actualizarla en Articulos (acepta YYYY-MM-DD o DD/MM/YYYY)
            let fechaVencFinal: string | null = art.FechaVencimiento || null;
            if (fechaVencimiento !== undefined) {
                const rawFv = String(fechaVencimiento || "").trim();
                if (!rawFv) {
                    fechaVencFinal = null;
                    await AppDataSource.query(`UPDATE Articulos SET FechaVencimiento = NULL WHERE Id = @0`, [art.Id]);
                } else {
                    let isoDate: string | null = null;
                    if (/^\d{4}-\d{2}-\d{2}$/.test(rawFv)) {
                        isoDate = rawFv;
                    } else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(rawFv)) {
                        const [dd, mm, yyyy] = rawFv.split("/");
                        isoDate = `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
                    }
                    if (isoDate) {
                        fechaVencFinal = isoDate;
                        await AppDataSource.query(
                            `UPDATE Articulos SET FechaVencimiento = CAST(@0 AS DATE) WHERE Id = @1`,
                            [isoDate, art.Id]
                        );
                    }
                }
            }

            const existingRows = await AppDataSource.query(
                `SELECT Id, CAST(StockFisico AS FLOAT) AS StockFisico FROM TomasInventarioDetalle WHERE TomaId = @0 AND ArticuloId = @1`,
                [tomaId, art.Id]
            );

            let stockFisicoFinal = cantNum;
            if (String(modo).toUpperCase() === "SUMAR" && existingRows && existingRows.length > 0) {
                stockFisicoFinal = Number(existingRows[0].StockFisico || 0) + cantNum;
            }

            const diferencia = Number((stockFisicoFinal - stockSistema).toFixed(4));
            const impactoUSD = Number((diferencia * costoUSD).toFixed(4));

            if (existingRows && existingRows.length > 0) {
                await AppDataSource.query(
                    `UPDATE TomasInventarioDetalle
                     SET StockSistema = @0, StockFisico = @1, Diferencia = @2,
                         CostoUnitarioUSD = @3, ImpactoUSD = @4, UbicacionId = @5, FechaConteo = GETDATE()
                     WHERE Id = @6`,
                    [stockSistema, stockFisicoFinal, diferencia, costoUSD, impactoUSD, ubicacionFinal, existingRows[0].Id]
                );
            } else {
                await AppDataSource.query(
                    `INSERT INTO TomasInventarioDetalle (
                        TomaId, ArticuloId, StockSistema, StockFisico, Diferencia, CostoUnitarioUSD, ImpactoUSD, UbicacionId
                    ) VALUES (@0, @1, @2, @3, @4, @5, @6, @7)`,
                    [tomaId, art.Id, stockSistema, stockFisicoFinal, diferencia, costoUSD, impactoUSD, ubicacionFinal]
                );
            }

            // Recalcular resumen en cabecera
            await AppDataSource.query(
                `UPDATE TomasInventario
                 SET TotalArticulosContados = (SELECT COUNT(1) FROM TomasInventarioDetalle WHERE TomaId = @0),
                     TotalDiferenciasPositivas = ISNULL((SELECT SUM(Diferencia) FROM TomasInventarioDetalle WHERE TomaId = @0 AND Diferencia > 0), 0),
                     TotalDiferenciasNegativas = ISNULL((SELECT SUM(ABS(Diferencia)) FROM TomasInventarioDetalle WHERE TomaId = @0 AND Diferencia < 0), 0),
                     ImpactoFinancieroUSD = ISNULL((SELECT SUM(ImpactoUSD) FROM TomasInventarioDetalle WHERE TomaId = @0), 0)
                 WHERE Id = @0`,
                [tomaId]
            );

            // Si el usuario marcó el checkbox "Generar etiqueta" desde el conteo, encolar en EtiquetasPendientes
            let etiquetaEncolada = false;
            if (Boolean(generarEtiqueta)) {
                const cantEtiq = Math.max(1, Math.round(Number(cantidadEtiquetas || stockFisicoFinal || 1)));
                const user = (req as any).user;
                const usuarioNombre = user?.nombreCompleto || user?.usuario || "Inventario";
                const motivoEtiq = "Etiqueta solicitada en Toma de Inventario";
                const existePend = await AppDataSource.query(
                    `SELECT TOP 1 Id FROM EtiquetasPendientes WHERE ArticuloId = @0 AND Estado = 'PENDIENTE'`,
                    [art.Id]
                );
                if (existePend && existePend.length > 0) {
                    await AppDataSource.query(
                        `UPDATE EtiquetasPendientes
                         SET CantidadEtiquetas = @0, Motivo = @1, UsuarioNombre = @2, FechaRegistro = GETDATE()
                         WHERE Id = @3`,
                        [cantEtiq, motivoEtiq, usuarioNombre, existePend[0].Id]
                    );
                } else {
                    await AppDataSource.query(
                        `INSERT INTO EtiquetasPendientes (ArticuloId, CantidadEtiquetas, Motivo, UsuarioNombre, Estado)
                         VALUES (@0, @1, @2, @3, 'PENDIENTE')`,
                        [art.Id, cantEtiq, motivoEtiq, usuarioNombre]
                    );
                }
                etiquetaEncolada = true;
            }

            return res.json({
                articuloId: art.Id,
                codigo: art.Codigo,
                nombre: art.Nombre,
                stockSistema,
                stockFisico: stockFisicoFinal,
                diferencia,
                impactoUSD,
                ubicacionId: ubicacionFinal,
                precioVentaUSD: Number(art.PrecioVentaUSD || 0),
                precioVentaCOP: Number(art.PrecioVentaCOP || 0),
                precioVentaVES: Number(art.PrecioVentaVES || 0),
                fechaVencimiento: fechaVencFinal,
                etiquetaEncolada,
            });
        } catch (error: any) {
            console.error("Error registrando conteo:", error?.message);
            return res.status(500).json({ mensaje: "Error al registrar conteo", error: error?.message });
        }
    };

    static aplicarToma = async (req: Request, res: Response) => {
        const tomaId = Number(req.params.id);
        if (!tomaId) return res.status(400).json({ mensaje: "ID inválido" });

        const queryRunner = AppDataSource.createQueryRunner();
        await queryRunner.connect();

        try {
            const tomaRows = await queryRunner.query(
                `SELECT TOP 1 * FROM TomasInventario WHERE Id = @0 AND Estado = 'EN_PROCESO'`,
                [tomaId]
            );
            if (!tomaRows || tomaRows.length === 0) {
                return res.status(400).json({ mensaje: "La toma de inventario no existe o ya fue cerrada." });
            }
            const toma = tomaRows[0];
            const almacenId = Number(toma.AlmacenId || 4);

            const detalles = await queryRunner.query(
                `SELECT
                    d.Id,
                    d.ArticuloId,
                    a.Codigo,
                    a.Nombre,
                    CAST(d.StockFisico AS FLOAT) AS StockFisico,
                    CAST(ISNULL(s.Existencia, 0) AS FLOAT) AS StockSistemaActual,
                    CAST(ISNULL(a.CostoCompraUSD, ISNULL(a.CostoCompra, 0)) AS FLOAT) AS CostoUSD
                 FROM TomasInventarioDetalle d
                 INNER JOIN Articulos a ON a.Id = d.ArticuloId
                 LEFT JOIN Stock s ON s.ArticuloId = d.ArticuloId AND s.AlmacenId = @1
                 WHERE d.TomaId = @0`,
                [tomaId, almacenId]
            );

            if (!detalles || detalles.length === 0) {
                return res.status(400).json({ mensaje: "Debe contar al menos un artículo antes de aplicar el inventario." });
            }

            await queryRunner.startTransaction();

            let totalAjustados = 0;
            let totalPositivas = 0;
            let totalNegativas = 0;
            let impactoTotalUSD = 0;

            for (const det of detalles) {
                const stockSistema = Number(det.StockSistemaActual || 0);
                const stockFisico = Number(det.StockFisico || 0);
                const diff = Number((stockFisico - stockSistema).toFixed(4));
                const costoUSD = Number(det.CostoUSD || 0);
                const impacto = Number((diff * costoUSD).toFixed(4));

                if (diff > 0) totalPositivas += diff;
                if (diff < 0) totalNegativas += Math.abs(diff);
                impactoTotalUSD += impacto;

                // Actualizar valores congelados del detalle al momento exacto del cierre
                await queryRunner.query(
                    `UPDATE TomasInventarioDetalle
                     SET StockSistema = @0, Diferencia = @1, CostoUnitarioUSD = @2, ImpactoUSD = @3
                     WHERE Id = @4`,
                    [stockSistema, diff, costoUSD, impacto, det.Id]
                );

                if (Math.abs(diff) > 0.0001) {
                    totalAjustados++;
                    const existeStock = await queryRunner.query(
                        `SELECT 1 AS Existe FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1`,
                        [det.ArticuloId, almacenId]
                    );
                    if (existeStock && existeStock.length > 0) {
                        await queryRunner.query(
                            `UPDATE Stock SET Existencia = @0 WHERE ArticuloId = @1 AND AlmacenId = @2`,
                            [stockFisico, det.ArticuloId, almacenId]
                        );
                    } else {
                        await queryRunner.query(
                            `INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, @2)`,
                            [det.ArticuloId, almacenId, stockFisico]
                        );
                    }
                }
            }

            await queryRunner.query(
                `UPDATE TomasInventario
                 SET Estado = 'APLICADA',
                     FechaCierre = GETDATE(),
                     TotalArticulosContados = @0,
                     TotalDiferenciasPositivas = @1,
                     TotalDiferenciasNegativas = @2,
                     ImpactoFinancieroUSD = @3
                 WHERE Id = @4`,
                [detalles.length, totalPositivas, totalNegativas, impactoTotalUSD, tomaId]
            );

            await queryRunner.commitTransaction();

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "APLICAR_TOMA_INVENTARIO",
                entidad: "TomasInventario",
                entidadId: tomaId,
                estado: "OK",
                httpStatus: 200,
                payload: {
                    codigo: toma.Codigo,
                    almacenId,
                    totalContados: detalles.length,
                    totalAjustados,
                    totalPositivas,
                    totalNegativas,
                    impactoTotalUSD,
                },
            });

            return res.json({
                mensaje: `Toma de inventario ${toma.Codigo} aplicada exitosamente. Se ajustaron ${totalAjustados} de ${detalles.length} artículos contados.`,
                totalContados: detalles.length,
                totalAjustados,
                impactoTotalUSD,
            });
        } catch (error: any) {
            if (queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
            console.error("Error aplicando toma de inventario:", error?.message);
            return res.status(500).json({ mensaje: `Error al aplicar la toma de inventario: ${error?.message || ''}`, error: error?.message });
        } finally {
            await queryRunner.release();
        }
    };

    static cancelarToma = async (req: Request, res: Response) => {
        try {
            const tomaId = Number(req.params.id);
            if (!tomaId) return res.status(400).json({ mensaje: "ID inválido" });

            await AppDataSource.query(
                `UPDATE TomasInventario SET Estado = 'CANCELADA', FechaCierre = GETDATE() WHERE Id = @0 AND Estado = 'EN_PROCESO'`,
                [tomaId]
            );

            return res.json({ mensaje: "Toma de inventario cancelada." });
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error cancelando toma de inventario", error: error?.message });
        }
    };

    /**
     * Modo Super / Administrador en Toma de Inventario (PC o App Móvil):
     * Permite corregir Nombre, Código de Barras, Precio de Venta (en USD/COP/VES) y Ubicación,
     * y agrega automáticamente el artículo a EtiquetasPendientes para imprimir el reemplazo.
     */
    static corregirArticuloAdmin = async (req: Request, res: Response) => {
        try {
            const articuloId = Number(req.params.id);
            if (!articuloId) return res.status(400).json({ mensaje: "ID de artículo inválido." });

            const {
                nombre,
                codigo,
                precioVenta,
                monedaPrecio = "COP",
                ubicacionId,
                fechaVencimiento,
                enviarEtiqueta = true,
                cantidadEtiquetas = 1,
            } = req.body;

            const artRows = await AppDataSource.query(
                `SELECT TOP 1 Id, Codigo, Nombre, PrecioVenta, PrecioVentaUSD, PrecioVentaCOP, PrecioVentaVES, UbicacionId,
                        CONVERT(VARCHAR(10), FechaVencimiento, 23) AS FechaVencimiento
                 FROM Articulos WHERE Id = @0`,
                [articuloId]
            );
            if (!artRows || artRows.length === 0) {
                return res.status(404).json({ mensaje: "Artículo no encontrado." });
            }
            const actual = artRows[0];

            const nuevoNombre = nombre !== undefined && String(nombre).trim() !== ""
                ? String(nombre).trim().toUpperCase()
                : String(actual.Nombre);
            const nuevoCodigo = codigo !== undefined && String(codigo).trim() !== ""
                ? String(codigo).trim().toUpperCase()
                : String(actual.Codigo);

            // Validar código de barras único si cambió
            if (nuevoCodigo !== String(actual.Codigo).toUpperCase()) {
                const dup = await AppDataSource.query(
                    `SELECT TOP 1 Id, Nombre FROM Articulos WHERE UPPER(Codigo) = UPPER(@0) AND Id <> @1`,
                    [nuevoCodigo, articuloId]
                );
                if (dup && dup.length > 0) {
                    return res.status(400).json({
                        mensaje: `El código "${nuevoCodigo}" ya pertenece al artículo "${dup[0].Nombre}".`,
                    });
                }
            }

            // Tasas activas del sistema para sincronizar USD / COP / VES
            const cfgRows = await AppDataSource.query(
                `SELECT Clave, Valor FROM ConfiguracionSistema WHERE Clave IN ('TASA_COP', 'TASA_VES')`
            );
            const cfg: Record<string, number> = {};
            for (const r of cfgRows || []) cfg[r.Clave] = parseFloat(r.Valor);
            const tasaCOP = cfg["TASA_COP"] > 0 ? cfg["TASA_COP"] : 4000;
            const tasaVES = cfg["TASA_VES"] > 0 ? cfg["TASA_VES"] : 820;

            let precioUSD = Number(actual.PrecioVentaUSD ?? actual.PrecioVenta ?? 0);
            let precioCOP = Number(actual.PrecioVentaCOP ?? 0);
            let precioVES = Number(actual.PrecioVentaVES ?? 0);
            let cambioPrecio = false;

            if (precioVenta !== undefined && precioVenta !== null && String(precioVenta).trim() !== "") {
                const pNum = Number(precioVenta);
                if (isNaN(pNum) || pNum < 0) {
                    return res.status(400).json({ mensaje: "El precio de venta debe ser un número válido." });
                }
                const mon = String(monedaPrecio || "COP").toUpperCase();
                if (mon === "COP") {
                    precioCOP = Math.round(pNum);
                    precioUSD = Number((precioCOP / tasaCOP).toFixed(4));
                    precioVES = Number((precioUSD * tasaVES).toFixed(2));
                } else if (mon === "VES") {
                    precioVES = Number(pNum.toFixed(2));
                    precioUSD = Number((precioVES / tasaVES).toFixed(4));
                    precioCOP = Math.round(precioUSD * tasaCOP);
                } else {
                    precioUSD = Number(pNum.toFixed(4));
                    precioCOP = Math.round(precioUSD * tasaCOP);
                    precioVES = Number((precioUSD * tasaVES).toFixed(2));
                }
                cambioPrecio = true;
            }

            const nuevaUbicacionId = ubicacionId !== undefined
                ? (ubicacionId ? Number(ubicacionId) : null)
                : actual.UbicacionId;

            let nuevaFechaVenc: string | null = actual.FechaVencimiento || null;
            let cambioVencimiento = false;
            if (fechaVencimiento !== undefined) {
                const rawFv = String(fechaVencimiento || "").trim();
                if (!rawFv) {
                    if (actual.FechaVencimiento) cambioVencimiento = true;
                    nuevaFechaVenc = null;
                } else {
                    let isoDate: string | null = null;
                    if (/^\d{4}-\d{2}-\d{2}$/.test(rawFv)) {
                        isoDate = rawFv;
                    } else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(rawFv)) {
                        const [dd, mm, yyyy] = rawFv.split("/");
                        isoDate = `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
                    }
                    if (isoDate) {
                        if (isoDate !== actual.FechaVencimiento) cambioVencimiento = true;
                        nuevaFechaVenc = isoDate;
                    }
                }
            }

            await AppDataSource.query(
                `UPDATE Articulos
                 SET Nombre = @0,
                     Codigo = @1,
                     PrecioVenta = @2,
                     PrecioVentaUSD = @2,
                     PrecioVentaCOP = @3,
                     PrecioVentaVES = @4,
                     UbicacionId = @5,
                     FechaVencimiento = CASE WHEN @6 IS NULL THEN NULL ELSE CAST(@6 AS DATE) END
                 WHERE Id = @7`,
                [nuevoNombre, nuevoCodigo, precioUSD, precioCOP, precioVES, nuevaUbicacionId, nuevaFechaVenc, articuloId]
            );

            // Detectar cambios para construir motivo de etiqueta
            const motivos: string[] = [];
            if (nuevoNombre !== String(actual.Nombre).toUpperCase()) motivos.push("Descripción");
            if (nuevoCodigo !== String(actual.Codigo).toUpperCase()) motivos.push("Código");
            if (cambioPrecio) motivos.push("Precio");
            if (cambioVencimiento) motivos.push("Vencimiento");
            const motivoFinal = motivos.length > 0
                ? `Corrección Admin en Inventario (${motivos.join(", ")})`
                : "Actualización de etiqueta desde Inventario";

            const user = (req as any).user;
            const usuarioNombre = user?.nombreCompleto || user?.usuario || "Admin";
            const cantEtiq = Math.max(1, Math.round(Number(cantidadEtiquetas) || 1));

            let etiquetaEncolada = false;
            if (Boolean(enviarEtiqueta)) {
                const existePend = await AppDataSource.query(
                    `SELECT TOP 1 Id FROM EtiquetasPendientes WHERE ArticuloId = @0 AND Estado = 'PENDIENTE'`,
                    [articuloId]
                );
                if (existePend && existePend.length > 0) {
                    await AppDataSource.query(
                        `UPDATE EtiquetasPendientes
                         SET CantidadEtiquetas = @0, Motivo = @1, UsuarioNombre = @2, FechaRegistro = GETDATE()
                         WHERE Id = @3`,
                        [cantEtiq, motivoFinal, usuarioNombre, existePend[0].Id]
                    );
                } else {
                    await AppDataSource.query(
                        `INSERT INTO EtiquetasPendientes (ArticuloId, CantidadEtiquetas, Motivo, UsuarioNombre, Estado)
                         VALUES (@0, @1, @2, @3, 'PENDIENTE')`,
                        [articuloId, cantEtiq, motivoFinal, usuarioNombre]
                    );
                }
                etiquetaEncolada = true;
            }

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "CORRECCION_ADMIN_INVENTARIO",
                entidad: "Articulos",
                entidadId: articuloId,
                estado: "OK",
                httpStatus: 200,
                payload: {
                    anterior: {
                        codigo: actual.Codigo,
                        nombre: actual.Nombre,
                        precioUSD: actual.PrecioVentaUSD,
                        precioCOP: actual.PrecioVentaCOP,
                    },
                    nuevo: {
                        codigo: nuevoCodigo,
                        nombre: nuevoNombre,
                        precioUSD,
                        precioCOP,
                        precioVES,
                        ubicacionId: nuevaUbicacionId,
                    },
                    etiquetaEncolada,
                    cantidadEtiquetas: cantEtiq,
                },
            });

            return res.json({
                mensaje: etiquetaEncolada
                    ? `Artículo actualizado y enviado a Etiquetas por Reemplazo (${cantEtiq} etiq.).`
                    : "Artículo actualizado correctamente.",
                articulo: {
                    Id: articuloId,
                    Codigo: nuevoCodigo,
                    Nombre: nuevoNombre,
                    PrecioVentaUSD: precioUSD,
                    PrecioVentaCOP: precioCOP,
                    PrecioVentaVES: precioVES,
                    UbicacionId: nuevaUbicacionId,
                    FechaVencimiento: nuevaFechaVenc,
                },
                etiquetaEncolada,
            });
        } catch (error: any) {
            console.error("Error en corregirArticuloAdmin:", error?.message);
            return res.status(500).json({
                mensaje: `Error al corregir artículo: ${error?.message || ""}`,
                error: error?.message,
            });
        }
    };
}
