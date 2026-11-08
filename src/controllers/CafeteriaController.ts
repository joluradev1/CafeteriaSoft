import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class CafeteriaController {
    private static async obtenerTasasSistema(): Promise<{ tasaCOP: number; tasaVES: number }> {
        const rows = await AppDataSource.query(
            `SELECT Clave, Valor FROM ConfiguracionSistema WHERE Clave IN ('TASA_COP', 'TASA_VES')`
        );
        const map: Record<string, number> = {};
        for (const r of rows || []) map[r.Clave] = parseFloat(r.Valor);
        return {
            tasaCOP: map["TASA_COP"] > 0 ? map["TASA_COP"] : 4000,
            tasaVES: map["TASA_VES"] > 0 ? map["TASA_VES"] : 893.2173,
        };
    }

    /**
     * GET /api/cafeteria/recetas
     * Lista todos los productos con receta o de tipo PREPARADO / PRODUCCION con su costo de escandallo y disponibilidad.
     */
    static getRecetasResumen = async (req: Request, res: Response) => {
        try {
            const { tasaCOP, tasaVES } = await CafeteriaController.obtenerTasasSistema();

            const productos = await AppDataSource.query(`
                SELECT 
                    a.Id,
                    a.Codigo,
                    a.Nombre,
                    a.CategoriaId,
                    c.Nombre AS CategoriaNombre,
                    ISNULL(a.TipoArticulo, 'REVENTA') AS TipoArticulo,
                    ISNULL(a.UnidadMedida, 'und') AS UnidadMedida,
                    ISNULL(a.RendimientoLote, 1) AS RendimientoLote,
                    ISNULL(a.CostoCompraUSD, a.CostoCompra) AS CostoCompraUSD,
                    ISNULL(a.PrecioVentaUSD, a.PrecioVenta) AS PrecioVentaUSD,
                    ISNULL(a.PrecioVentaCOP, ROUND(ISNULL(a.PrecioVentaUSD, a.PrecioVenta) * @0, 0)) AS PrecioVentaCOP,
                    ISNULL(a.PrecioVentaVES, ROUND(ISNULL(a.PrecioVentaUSD, a.PrecioVenta) * @1, 2)) AS PrecioVentaVES,
                    ISNULL(a.UtilidadEsperada, 30) AS UtilidadEsperada,
                    ISNULL(s.Existencia, 0) AS ExistenciaActual,
                    (SELECT COUNT(1) FROM ArticuloRecetas ar WHERE ar.ArticuloPadreId = a.Id) AS TotalIngredientes
                FROM Articulos a
                LEFT JOIN Categorias c ON a.CategoriaId = c.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                WHERE ISNULL(a.TipoArticulo, 'REVENTA') IN ('PREPARADO', 'PRODUCCION')
                   OR EXISTS (SELECT 1 FROM ArticuloRecetas ar WHERE ar.ArticuloPadreId = a.Id)
                ORDER BY a.Nombre ASC
            `, [tasaCOP, tasaVES]);

            const detallesRecetas = await AppDataSource.query(`
                SELECT 
                    ar.Id,
                    ar.ArticuloPadreId,
                    ar.InsumoId,
                    ar.CantidadRequerida,
                    ar.MermaPorcentaje,
                    ar.EsOpcional,
                    ar.GrupoModificador,
                    ar.Notas,
                    ins.Codigo AS InsumoCodigo,
                    ins.Nombre AS InsumoNombre,
                    ISNULL(ins.UnidadMedida, 'und') AS InsumoUnidad,
                    ISNULL(ins.CostoCompraUSD, ins.CostoCompra) AS InsumoCostoUSD,
                    ISNULL(st.Existencia, 0) AS InsumoExistencia
                FROM ArticuloRecetas ar
                INNER JOIN Articulos ins ON ar.InsumoId = ins.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) st ON ins.Id = st.ArticuloId
            `);

            const mapRecetas = new Map<number, any[]>();
            for (const d of detallesRecetas) {
                const padreId = Number(d.ArticuloPadreId);
                if (!mapRecetas.has(padreId)) mapRecetas.set(padreId, []);
                mapRecetas.get(padreId)!.push(d);
            }

            const resultado = productos.map((p: any) => {
                const ings = mapRecetas.get(Number(p.Id)) || [];
                const rendimiento = Number(p.RendimientoLote) > 0 ? Number(p.RendimientoLote) : 1;
                let costoTotalLoteUSD = 0;
                let maxLotesPosibles = ings.length > 0 ? Number.MAX_SAFE_INTEGER : 0;

                for (const ing of ings) {
                    const cantReq = Number(ing.CantidadRequerida) || 0;
                    const merma = Number(ing.MermaPorcentaje) || 0;
                    const cantConMerma = cantReq * (1 + merma / 100);
                    const costoInsumo = Number(ing.InsumoCostoUSD) || 0;

                    if (!ing.EsOpcional) {
                        costoTotalLoteUSD += cantConMerma * costoInsumo;
                        if (cantConMerma > 0) {
                            const lotesPorInsumo = Math.floor(Math.max(0, Number(ing.InsumoExistencia) || 0) / cantConMerma);
                            if (lotesPorInsumo < maxLotesPosibles) {
                                maxLotesPosibles = lotesPorInsumo;
                            }
                        }
                    }
                }

                if (maxLotesPosibles === Number.MAX_SAFE_INTEGER) maxLotesPosibles = 0;
                const costoUnitarioRecetaUSD = Number((costoTotalLoteUSD / rendimiento).toFixed(4));
                const disponiblesPorReceta = Math.floor(maxLotesPosibles * rendimiento);

                return {
                    ...p,
                    CostoLoteUSD: Number(costoTotalLoteUSD.toFixed(4)),
                    CostoRecetaUnitarioUSD: costoUnitarioRecetaUSD,
                    CostoRecetaUnitarioCOP: Math.round(costoUnitarioRecetaUSD * tasaCOP),
                    CostoRecetaUnitarioVES: Number((costoUnitarioRecetaUSD * tasaVES).toFixed(2)),
                    DisponiblesPorInsumos: disponiblesPorReceta,
                    Ingredientes: ings,
                };
            });

            return res.json(resultado);
        } catch (error: any) {
            console.error("Error en getRecetasResumen:", error);
            return res.status(500).json({ mensaje: "Error al obtener el recetario", error: error.message });
        }
    };

    /**
     * GET /api/cafeteria/recetas/:articuloId
     * Obtiene el detalle de escandallo de un artículo específico.
     */
    static getRecetaDetalle = async (req: Request, res: Response) => {
        try {
            const articuloId = Number(req.params.articuloId);
            if (!articuloId || isNaN(articuloId)) {
                return res.status(400).json({ mensaje: "ID de artículo inválido." });
            }

            const { tasaCOP, tasaVES } = await CafeteriaController.obtenerTasasSistema();

            const artRows = await AppDataSource.query(`
                SELECT Id, Codigo, Nombre, ISNULL(TipoArticulo, 'REVENTA') AS TipoArticulo,
                       ISNULL(UnidadMedida, 'und') AS UnidadMedida,
                       ISNULL(RendimientoLote, 1) AS RendimientoLote,
                       ISNULL(CostoCompraUSD, CostoCompra) AS CostoCompraUSD,
                       ISNULL(PrecioVentaUSD, PrecioVenta) AS PrecioVentaUSD,
                       ISNULL(PrecioVentaCOP, 0) AS PrecioVentaCOP,
                       ISNULL(PrecioVentaVES, 0) AS PrecioVentaVES,
                       ISNULL(UtilidadEsperada, 30) AS UtilidadEsperada
                FROM Articulos WHERE Id = @0
            `, [articuloId]);

            if (!artRows || artRows.length === 0) {
                return res.status(404).json({ mensaje: "Artículo no encontrado." });
            }

            const ingredientes = await AppDataSource.query(`
                SELECT 
                    ar.Id,
                    ar.ArticuloPadreId,
                    ar.InsumoId,
                    ar.CantidadRequerida,
                    ar.MermaPorcentaje,
                    ar.EsOpcional,
                    ar.GrupoModificador,
                    ar.Notas,
                    ins.Codigo AS InsumoCodigo,
                    ins.Nombre AS InsumoNombre,
                    ISNULL(ins.UnidadMedida, 'und') AS InsumoUnidad,
                    ISNULL(ins.CostoCompraUSD, ins.CostoCompra) AS CostoUnitarioUSD,
                    ISNULL(ins.CostoCompraCOP, ROUND(ISNULL(ins.CostoCompraUSD, ins.CostoCompra) * @1, 2)) AS CostoUnitarioCOP,
                    ISNULL(st.Existencia, 0) AS ExistenciaInsumo
                FROM ArticuloRecetas ar
                INNER JOIN Articulos ins ON ar.InsumoId = ins.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) st ON ins.Id = st.ArticuloId
                WHERE ar.ArticuloPadreId = @0
                ORDER BY ar.EsOpcional ASC, ins.Nombre ASC
            `, [articuloId, tasaCOP]);

            return res.json({
                articulo: artRows[0],
                ingredientes,
                tasas: { tasaCOP, tasaVES },
            });
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error al obtener la receta del artículo", error: error.message });
        }
    };

    /**
     * POST /api/cafeteria/recetas/:articuloId
     * Guarda la receta completa de un artículo y sincroniza su costo de escandallo multimoneda.
     */
    static guardarReceta = async (req: Request, res: Response) => {
        const articuloId = Number(req.params.articuloId);
        const {
            tipoArticulo = "PREPARADO",
            unidadMedida = "und",
            rendimientoLote = 1,
            actualizarCostoArticulo = true,
            precioVentaCOP,
            precioVentaUSD,
            ingredientes = [],
        } = req.body;

        if (!articuloId || isNaN(articuloId)) {
            return res.status(400).json({ mensaje: "ID de artículo inválido." });
        }

        const queryRunner = AppDataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();

        try {
            const { tasaCOP, tasaVES } = await CafeteriaController.obtenerTasasSistema();
            const rend = Number(rendimientoLote) > 0 ? Number(rendimientoLote) : 1;
            const tipoValido = ["PREPARADO", "PRODUCCION", "REVENTA", "INSUMO"].includes(String(tipoArticulo).toUpperCase())
                ? String(tipoArticulo).toUpperCase()
                : "PREPARADO";

            await queryRunner.query(`DELETE FROM ArticuloRecetas WHERE ArticuloPadreId = @0`, [articuloId]);

            let costoLoteUSD = 0;

            for (const ing of ingredientes) {
                const insumoId = Number(ing.InsumoId || ing.insumoId);
                const cantidadReq = Number(ing.CantidadRequerida ?? ing.cantidadRequerida ?? 0);
                const merma = Number(ing.MermaPorcentaje ?? ing.mermaPorcentaje ?? 0);
                const esOpcional = Boolean(ing.EsOpcional ?? ing.esOpcional ?? false);
                const grupoModificador = ing.GrupoModificador || ing.grupoModificador || null;
                const notas = ing.Notas || ing.notas || null;

                if (!insumoId || insumoId === articuloId || cantidadReq <= 0) continue;

                await queryRunner.query(`
                    INSERT INTO ArticuloRecetas (
                        ArticuloPadreId, InsumoId, CantidadRequerida, MermaPorcentaje, EsOpcional, GrupoModificador, Notas
                    ) VALUES (@0, @1, @2, @3, @4, @5, @6)
                `, [articuloId, insumoId, cantidadReq, merma, esOpcional ? 1 : 0, grupoModificador, notas]);

                if (!esOpcional) {
                    const insRow = await queryRunner.query(
                        `SELECT ISNULL(CostoCompraUSD, CostoCompra) AS CostoUSD FROM Articulos WHERE Id = @0`,
                        [insumoId]
                    );
                    const costoInsumoUSD = Number(insRow[0]?.CostoUSD || 0);
                    costoLoteUSD += cantidadReq * (1 + merma / 100) * costoInsumoUSD;
                }
            }

            const costoUnitarioUSD = Number((costoLoteUSD / rend).toFixed(4));
            const costoUnitarioCOP = Number((costoUnitarioUSD * tasaCOP).toFixed(2));
            const costoUnitarioVES = Number((costoUnitarioUSD * tasaVES).toFixed(2));

            if (actualizarCostoArticulo && costoUnitarioUSD > 0) {
                await queryRunner.query(`
                    UPDATE Articulos
                    SET TipoArticulo = @1,
                        UnidadMedida = @2,
                        RendimientoLote = @3,
                        CostoCompra = @4,
                        CostoCompraUSD = @4,
                        CostoCompraCOP = @5,
                        CostoCompraVES = @6
                    WHERE Id = @0
                `, [articuloId, tipoValido, unidadMedida, rend, costoUnitarioUSD, costoUnitarioCOP, costoUnitarioVES]);
            } else {
                await queryRunner.query(`
                    UPDATE Articulos
                    SET TipoArticulo = @1,
                        UnidadMedida = @2,
                        RendimientoLote = @3
                    WHERE Id = @0
                `, [articuloId, tipoValido, unidadMedida, rend]);
            }

            if (precioVentaCOP !== undefined && Number(precioVentaCOP) > 0) {
                const pCOP = Math.round(Number(precioVentaCOP));
                const pUSD = Number((pCOP / tasaCOP).toFixed(4));
                const pVES = Number((pUSD * tasaVES).toFixed(2));
                await queryRunner.query(`
                    UPDATE Articulos
                    SET PrecioVenta = @1, PrecioVentaUSD = @1, PrecioVentaCOP = @2, PrecioVentaVES = @3
                    WHERE Id = @0
                `, [articuloId, pUSD, pCOP, pVES]);
            } else if (precioVentaUSD !== undefined && Number(precioVentaUSD) > 0) {
                const pUSD = Number(Number(precioVentaUSD).toFixed(4));
                const pCOP = Math.round(pUSD * tasaCOP);
                const pVES = Number((pUSD * tasaVES).toFixed(2));
                await queryRunner.query(`
                    UPDATE Articulos
                    SET PrecioVenta = @1, PrecioVentaUSD = @1, PrecioVentaCOP = @2, PrecioVentaVES = @3
                    WHERE Id = @0
                `, [articuloId, pUSD, pCOP, pVES]);
            }

            await queryRunner.commitTransaction();

            await logAuditoria({
                req,
                modulo: "CAFETERIA_RECETAS",
                accion: "GUARDAR_RECETA",
                entidad: "Articulos",
                entidadId: articuloId,
                estado: "OK",
                httpStatus: 200,
                payload: {
                    articuloId,
                    tipoArticulo: tipoValido,
                    rendimientoLote: rend,
                    totalIngredientes: ingredientes.length,
                    costoUnitarioUSD,
                    costoUnitarioCOP,
                },
            });

            return res.json({
                mensaje: "Receta y escandallo guardados correctamente.",
                costoUnitarioUSD,
                costoUnitarioCOP,
                costoUnitarioVES,
            });
        } catch (error: any) {
            if (queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
            console.error("Error al guardar receta:", error);
            return res.status(500).json({ mensaje: "Error al guardar la receta", error: error.message });
        } finally {
            await queryRunner.release();
        }
    };

    /**
     * GET /api/cafeteria/produccion
     * Lista el historial de lotes de producción interna (horneado de galletas, tortas, bases de helado).
     */
    static listarOrdenesProduccion = async (req: Request, res: Response) => {
        try {
            const { tasaCOP, tasaVES } = await CafeteriaController.obtenerTasasSistema();
            const ordenes = await AppDataSource.query(`
                SELECT TOP 100
                    op.Id,
                    op.ArticuloId,
                    a.Codigo AS ArticuloCodigo,
                    a.Nombre AS ArticuloNombre,
                    ISNULL(a.UnidadMedida, 'und') AS UnidadMedida,
                    op.CantidadProducida,
                    op.CostoTotalInsumosUSD,
                    op.CostoUnitarioResultanteUSD,
                    ROUND(op.CostoTotalInsumosUSD * @0, 0) AS CostoTotalInsumosCOP,
                    ROUND(op.CostoUnitarioResultanteUSD * @0, 0) AS CostoUnitarioResultanteCOP,
                    ROUND(op.CostoTotalInsumosUSD * @1, 2) AS CostoTotalInsumosVES,
                    op.Observaciones,
                    op.DetalleInsumosJson,
                    op.UsuarioNombre,
                    op.Fecha,
                    op.Estado
                FROM OrdenesProduccion op
                INNER JOIN Articulos a ON op.ArticuloId = a.Id
                ORDER BY op.Fecha DESC, op.Id DESC
            `, [tasaCOP, tasaVES]);

            return res.json(ordenes);
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error al listar órdenes de producción", error: error.message });
        }
    };

    /**
     * POST /api/cafeteria/produccion
     * Registra un lote de producción (ej. hornear 24 galletas), descuenta sus insumos de Stock y suma el producto terminado.
     */
    static registrarOrdenProduccion = async (req: Request, res: Response) => {
        const { articuloId, cantidadProducida, almacenId = 4, observaciones = "" } = req.body;
        const artId = Number(articuloId);
        const cantProd = Number(cantidadProducida);

        if (!artId || !cantProd || cantProd <= 0) {
            return res.status(400).json({ mensaje: "Debe indicar el producto y una cantidad a producir mayor a cero." });
        }

        const queryRunner = AppDataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();

        try {
            const { tasaCOP, tasaVES } = await CafeteriaController.obtenerTasasSistema();
            const artRows = await queryRunner.query(
                `SELECT Id, Codigo, Nombre, ISNULL(RendimientoLote, 1) AS RendimientoLote FROM Articulos WHERE Id = @0`,
                [artId]
            );
            if (!artRows || artRows.length === 0) {
                await queryRunner.rollbackTransaction();
                return res.status(404).json({ mensaje: "El artículo a producir no existe." });
            }

            const producto = artRows[0];
            const rendimientoBase = Number(producto.RendimientoLote) > 0 ? Number(producto.RendimientoLote) : 1;
            const factorLote = cantProd / rendimientoBase;

            const recetaRows = await queryRunner.query(`
                SELECT 
                    ar.InsumoId,
                    ar.CantidadRequerida,
                    ar.MermaPorcentaje,
                    ar.EsOpcional,
                    ins.Codigo AS InsumoCodigo,
                    ins.Nombre AS InsumoNombre,
                    ISNULL(ins.UnidadMedida, 'und') AS InsumoUnidad,
                    ISNULL(ins.CostoCompraUSD, ins.CostoCompra) AS CostoUSD
                FROM ArticuloRecetas ar
                INNER JOIN Articulos ins ON ar.InsumoId = ins.Id
                WHERE ar.ArticuloPadreId = @0 AND ar.EsOpcional = 0
            `, [artId]);

            if (!recetaRows || recetaRows.length === 0) {
                await queryRunner.rollbackTransaction();
                return res.status(400).json({
                    mensaje: "Este producto no tiene ingredientes configurados en su receta. Configure la receta antes de registrar producción.",
                });
            }

            let costoTotalLoteUSD = 0;
            const insumosConsumidos: any[] = [];

            for (const ing of recetaRows) {
                const cantBase = Number(ing.CantidadRequerida) || 0;
                const merma = Number(ing.MermaPorcentaje) || 0;
                const cantTotalDescontar = Number((cantBase * (1 + merma / 100) * factorLote).toFixed(4));
                const costoInsumoUSD = Number(ing.CostoUSD) || 0;
                const costoLineaUSD = Number((cantTotalDescontar * costoInsumoUSD).toFixed(4));

                costoTotalLoteUSD += costoLineaUSD;

                // Descontar del Stock del insumo
                const stockInsumo = await queryRunner.query(
                    `SELECT Existencia FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1`,
                    [ing.InsumoId, almacenId]
                );
                if (stockInsumo && stockInsumo.length > 0) {
                    await queryRunner.query(
                        `UPDATE Stock SET Existencia = Existencia - @0 WHERE ArticuloId = @1 AND AlmacenId = @2`,
                        [cantTotalDescontar, ing.InsumoId, almacenId]
                    );
                } else {
                    await queryRunner.query(
                        `INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, @2)`,
                        [ing.InsumoId, almacenId, -cantTotalDescontar]
                    );
                }

                insumosConsumidos.push({
                    insumoId: ing.InsumoId,
                    codigo: ing.InsumoCodigo,
                    nombre: ing.InsumoNombre,
                    unidad: ing.InsumoUnidad,
                    cantidadConsumida: cantTotalDescontar,
                    costoUSD: costoLineaUSD,
                });
            }

            // Sumar la cantidad producida al Stock del artículo terminado
            const stockProd = await queryRunner.query(
                `SELECT Existencia FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1`,
                [artId, almacenId]
            );
            if (stockProd && stockProd.length > 0) {
                await queryRunner.query(
                    `UPDATE Stock SET Existencia = Existencia + @0 WHERE ArticuloId = @1 AND AlmacenId = @2`,
                    [cantProd, artId, almacenId]
                );
            } else {
                await queryRunner.query(
                    `INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, @2)`,
                    [artId, almacenId, cantProd]
                );
            }

            const costoUnitarioResultanteUSD = Number((costoTotalLoteUSD / cantProd).toFixed(4));
            const costoUnitarioResultanteCOP = Number((costoUnitarioResultanteUSD * tasaCOP).toFixed(2));
            const costoUnitarioResultanteVES = Number((costoUnitarioResultanteUSD * tasaVES).toFixed(2));

            await queryRunner.query(`
                UPDATE Articulos
                SET CostoCompra = @1,
                    CostoCompraUSD = @1,
                    CostoCompraCOP = @2,
                    CostoCompraVES = @3,
                    TipoArticulo = CASE WHEN ISNULL(TipoArticulo, 'REVENTA') = 'REVENTA' THEN 'PRODUCCION' ELSE TipoArticulo END
                WHERE Id = @0
            `, [artId, costoUnitarioResultanteUSD, costoUnitarioResultanteCOP, costoUnitarioResultanteVES]);

            const user = (req as any).user;
            const usuarioId = user?.sub || null;
            const usuarioNombre = user?.username || user?.nombre || "ADMIN";

            const insertOrden = await queryRunner.query(`
                INSERT INTO OrdenesProduccion (
                    ArticuloId, AlmacenId, CantidadProducida, CostoTotalInsumosUSD, CostoUnitarioResultanteUSD,
                    Observaciones, DetalleInsumosJson, UsuarioId, UsuarioNombre, Estado
                )
                OUTPUT INSERTED.Id
                VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, 1)
            `, [
                artId,
                almacenId,
                cantProd,
                Number(costoTotalLoteUSD.toFixed(4)),
                costoUnitarioResultanteUSD,
                observaciones || "Lote de producción interna",
                JSON.stringify(insumosConsumidos),
                usuarioId,
                usuarioNombre,
            ]);

            await queryRunner.commitTransaction();

            await logAuditoria({
                req,
                modulo: "CAFETERIA_PRODUCCION",
                accion: "REGISTRAR_LOTE_PRODUCCION",
                entidad: "OrdenesProduccion",
                entidadId: insertOrden[0]?.Id,
                estado: "OK",
                httpStatus: 201,
                payload: {
                    articuloId: artId,
                    producto: producto.Nombre,
                    cantidadProducida: cantProd,
                    costoTotalInsumosUSD: Number(costoTotalLoteUSD.toFixed(4)),
                    insumosConsumidos,
                },
            });

            return res.status(201).json({
                mensaje: `Se produjo el lote de ${cantProd} (${producto.Nombre}) y se descontaron sus insumos de inventario.`,
                ordenId: insertOrden[0]?.Id,
                costoTotalInsumosUSD: Number(costoTotalLoteUSD.toFixed(4)),
                costoUnitarioResultanteUSD,
                insumosConsumidos,
            });
        } catch (error: any) {
            if (queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
            console.error("Error en registrarOrdenProduccion:", error);
            return res.status(500).json({ mensaje: "Error al procesar el lote de producción", error: error.message });
        } finally {
            await queryRunner.release();
        }
    };

    /**
     * GET /api/cafeteria/mermas
     * Obtiene el historial de mermas y el resumen financiero por tipo de merma.
     */
    static listarMermas = async (req: Request, res: Response) => {
        try {
            const { desde, hasta, tipoMerma } = req.query;
            const { tasaCOP, tasaVES } = await CafeteriaController.obtenerTasasSistema();

            let filtroSQL = "WHERE 1=1";
            const params: any[] = [tasaCOP, tasaVES];

            if (desde) {
                params.push(String(desde));
                filtroSQL += ` AND CAST(m.Fecha AS DATE) >= CAST(@${params.length - 1} AS DATE)`;
            }
            if (hasta) {
                params.push(String(hasta));
                filtroSQL += ` AND CAST(m.Fecha AS DATE) <= CAST(@${params.length - 1} AS DATE)`;
            }
            if (tipoMerma && String(tipoMerma) !== "TODOS") {
                params.push(String(tipoMerma));
                filtroSQL += ` AND m.TipoMerma = @${params.length - 1}`;
            }

            const mermas = await AppDataSource.query(`
                SELECT TOP 200
                    m.Id,
                    m.ArticuloId,
                    a.Codigo AS ArticuloCodigo,
                    a.Nombre AS ArticuloNombre,
                    ISNULL(a.TipoArticulo, 'REVENTA') AS TipoArticulo,
                    m.TipoMerma,
                    m.Cantidad,
                    ISNULL(m.UnidadMedida, ISNULL(a.UnidadMedida, 'und')) AS UnidadMedida,
                    m.CostoUnitarioUSD,
                    m.CostoTotalUSD,
                    ROUND(m.CostoTotalUSD * @0, 0) AS CostoTotalCOP,
                    ROUND(m.CostoTotalUSD * @1, 2) AS CostoTotalVES,
                    m.Motivo,
                    m.UsuarioNombre,
                    m.Fecha
                FROM MermasInventario m
                INNER JOIN Articulos a ON m.ArticuloId = a.Id
                ${filtroSQL}
                ORDER BY m.Fecha DESC, m.Id DESC
            `, params);

            let totalUSD = 0;
            const porTipo: Record<string, { cantidadRegistros: number; costoUSD: number; costoCOP: number }> = {};

            for (const m of mermas) {
                const cUSD = Number(m.CostoTotalUSD) || 0;
                totalUSD += cUSD;
                const t = m.TipoMerma || "OTRO";
                if (!porTipo[t]) porTipo[t] = { cantidadRegistros: 0, costoUSD: 0, costoCOP: 0 };
                porTipo[t].cantidadRegistros += 1;
                porTipo[t].costoUSD = Number((porTipo[t].costoUSD + cUSD).toFixed(4));
                porTipo[t].costoCOP = Math.round(porTipo[t].costoUSD * tasaCOP);
            }

            return res.json({
                mermas,
                resumen: {
                    totalRegistros: mermas.length,
                    totalCostoUSD: Number(totalUSD.toFixed(4)),
                    totalCostoCOP: Math.round(totalUSD * tasaCOP),
                    totalCostoVES: Number((totalUSD * tasaVES).toFixed(2)),
                    porTipo,
                },
            });
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error al consultar mermas", error: error.message });
        }
    };

    /**
     * POST /api/cafeteria/mermas
     * Registra una merma (vencimiento, derretimiento de helado, calibración barista, degustación, rotura o consumo interno).
     */
    static registrarMerma = async (req: Request, res: Response) => {
        const {
            articuloId,
            tipoMerma = "VENCIMIENTO",
            cantidad,
            motivo,
            almacenId = 4,
            descontarReceta = true,
        } = req.body;

        const artId = Number(articuloId);
        const cantNum = Number(cantidad);

        if (!artId || !cantNum || cantNum <= 0 || !motivo || !String(motivo).trim()) {
            return res.status(400).json({
                mensaje: "Debe seleccionar un artículo, cantidad mayor a cero y el motivo detallado de la merma.",
            });
        }

        const queryRunner = AppDataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();

        try {
            const artRows = await queryRunner.query(`
                SELECT Id, Codigo, Nombre,
                       ISNULL(TipoArticulo, 'REVENTA') AS TipoArticulo,
                       ISNULL(UnidadMedida, 'und') AS UnidadMedida,
                       ISNULL(RendimientoLote, 1) AS RendimientoLote,
                       ISNULL(CostoCompraUSD, CostoCompra) AS CostoUSD
                FROM Articulos WHERE Id = @0
            `, [artId]);

            if (!artRows || artRows.length === 0) {
                await queryRunner.rollbackTransaction();
                return res.status(404).json({ mensaje: "El artículo seleccionado no existe." });
            }

            const art = artRows[0];
            let costoUnitarioUSD = Number(art.CostoUSD) || 0;

            // Si es un artículo PREPARADO al momento y tiene receta, descontamos los insumos de su receta
            if (art.TipoArticulo === "PREPARADO" && descontarReceta) {
                const recetaRows = await queryRunner.query(`
                    SELECT ar.InsumoId, ar.CantidadRequerida, ar.MermaPorcentaje,
                           ISNULL(ins.CostoCompraUSD, ins.CostoCompra) AS CostoInsumoUSD
                    FROM ArticuloRecetas ar
                    INNER JOIN Articulos ins ON ar.InsumoId = ins.Id
                    WHERE ar.ArticuloPadreId = @0 AND ar.EsOpcional = 0
                `, [artId]);

                if (recetaRows && recetaRows.length > 0) {
                    const rend = Number(art.RendimientoLote) > 0 ? Number(art.RendimientoLote) : 1;
                    let sumaCostoReceta = 0;
                    for (const r of recetaRows) {
                        const cantInsumo = (Number(r.CantidadRequerida) * (1 + (Number(r.MermaPorcentaje) || 0) / 100) * cantNum) / rend;
                        sumaCostoReceta += (Number(r.CantidadRequerida) * (1 + (Number(r.MermaPorcentaje) || 0) / 100) * Number(r.CostoInsumoUSD || 0)) / rend;

                        await queryRunner.query(`
                            IF EXISTS (SELECT 1 FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1)
                                UPDATE Stock SET Existencia = Existencia - @2 WHERE ArticuloId = @0 AND AlmacenId = @1;
                            ELSE
                                INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, -@2);
                        `, [r.InsumoId, almacenId, Number(cantInsumo.toFixed(4))]);
                    }
                    if (sumaCostoReceta > 0) costoUnitarioUSD = Number(sumaCostoReceta.toFixed(4));
                }
            } else {
                // Descontar directamente del Stock del artículo/insumo
                await queryRunner.query(`
                    IF EXISTS (SELECT 1 FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1)
                        UPDATE Stock SET Existencia = Existencia - @2 WHERE ArticuloId = @0 AND AlmacenId = @1;
                    ELSE
                        INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, -@2);
                `, [artId, almacenId, cantNum]);
            }

            const costoTotalUSD = Number((costoUnitarioUSD * cantNum).toFixed(4));
            const user = (req as any).user;
            const usuarioId = user?.sub || null;
            const usuarioNombre = user?.username || user?.nombre || "ADMIN";

            const insertMerma = await queryRunner.query(`
                INSERT INTO MermasInventario (
                    ArticuloId, AlmacenId, TipoMerma, Cantidad, UnidadMedida,
                    CostoUnitarioUSD, CostoTotalUSD, Motivo, UsuarioId, UsuarioNombre
                )
                OUTPUT INSERTED.Id
                VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9)
            `, [
                artId,
                almacenId,
                String(tipoMerma).toUpperCase(),
                cantNum,
                art.UnidadMedida || "und",
                costoUnitarioUSD,
                costoTotalUSD,
                String(motivo).trim(),
                usuarioId,
                usuarioNombre,
            ]);

            await queryRunner.commitTransaction();

            await logAuditoria({
                req,
                modulo: "CAFETERIA_MERMAS",
                accion: "REGISTRAR_MERMA",
                entidad: "Stock",
                entidadId: artId,
                estado: "OK",
                httpStatus: 201,
                payload: {
                    mermaId: insertMerma[0]?.Id,
                    articuloCodigo: art.Codigo,
                    articuloNombre: art.Nombre,
                    tipo: "NEGATIVO",
                    tipoMerma: String(tipoMerma).toUpperCase(),
                    cantidad: cantNum,
                    unidad: art.UnidadMedida,
                    costoTotalUSD,
                    motivo: `[MERMA: ${String(tipoMerma).toUpperCase()}] ${String(motivo).trim()}`,
                },
            });

            return res.status(201).json({
                mensaje: "Merma registrada y descontada de inventario correctamente.",
                mermaId: insertMerma[0]?.Id,
                costoTotalUSD,
            });
        } catch (error: any) {
            if (queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
            console.error("Error al registrar merma:", error);
            return res.status(500).json({ mensaje: "Error al registrar la merma", error: error.message });
        } finally {
            await queryRunner.release();
        }
    };

    /**
     * GET /api/cafeteria/modificadores
     * Devuelve insumos y sabores disponibles para asociar en el POS (sabores de helado, toppings, leches, siropes).
     */
    static getModificadoresDisponibles = async (req: Request, res: Response) => {
        try {
            const insumos = await AppDataSource.query(`
                SELECT 
                    a.Id,
                    a.Codigo,
                    a.Nombre,
                    c.Nombre AS CategoriaNombre,
                    ISNULL(a.TipoArticulo, 'REVENTA') AS TipoArticulo,
                    ISNULL(a.UnidadMedida, 'und') AS UnidadMedida,
                    ISNULL(a.CostoCompraUSD, a.CostoCompra) AS CostoCompraUSD,
                    ISNULL(a.PrecioVentaUSD, a.PrecioVenta) AS PrecioVentaUSD,
                    ISNULL(s.Existencia, 0) AS Existencia
                FROM Articulos a
                LEFT JOIN Categorias c ON a.CategoriaId = c.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                WHERE ISNULL(a.TipoArticulo, 'REVENTA') IN ('INSUMO', 'PRODUCCION', 'REVENTA')
                ORDER BY a.Nombre ASC
            `);
            return res.json(insumos);
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error al obtener modificadores", error: error.message });
        }
    };
}
