import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class CompraController {
    static registrarCompleta = async (req: Request, res: Response) => {
        const {
            CompraId, // Si se está procesando una factura que estaba guardada como borrador
            ProveedorId,
            NumeroFactura,
            NumeroControl,
            Items,
            AlmacenId = 4,
            FechaFactura,
            Moneda = 'USD',
            TasaCambio = 1,
            TasaBCV,
        } = req.body;

        if (!Array.isArray(Items) || Items.length === 0) {
            return res.status(400).json({ mensaje: "Debe incluir al menos un ítem en la compra." });
        }
        if (!NumeroFactura) {
            return res.status(400).json({ mensaje: "El número de factura es obligatorio." });
        }

        // Validar que ningún artículo de la compra esté INHABILITADO (Activo = 0)
        try {
            const artIds = Items.map((it: any) => Number(it.ArticuloId || it.Id)).filter((id: number) => id > 0);
            if (artIds.length > 0) {
                const inactivos = await AppDataSource.query(
                    `SELECT Id, Codigo, Nombre FROM Articulos WHERE Id IN (${artIds.join(",")}) AND ISNULL(Activo, 1) = 0`
                );
                if (inactivos && inactivos.length > 0) {
                    const lista = inactivos.map((a: any) => `${a.Nombre} (${a.Codigo})`).join(", ");
                    return res.status(400).json({
                        mensaje: `No se pueden ingresar unidades por compra a artículos inhabilitados: ${lista}. Reactívelos primero desde Inventario si desea comprarlos.`,
                    });
                }
            }
        } catch (valErr: any) {
            console.warn("No se pudo validar estado Activo en compra:", valErr?.message);
        }

        let fechaDocumento: Date | null = null;
        if (FechaFactura) {
            const partes = String(FechaFactura).split('T')[0].split('-');
            if (partes.length === 3) {
                const y = parseInt(partes[0], 10);
                const m = parseInt(partes[1], 10) - 1;
                const d = parseInt(partes[2], 10);
                const now = new Date();
                fechaDocumento = new Date(y, m, d, now.getHours(), now.getMinutes(), now.getSeconds());
            } else {
                fechaDocumento = new Date(FechaFactura);
            }
        }
        let tasaFactura = Number(TasaCambio) > 0 ? Number(TasaCambio) : 1;
        const tasaBCVInput = Number(TasaBCV) > 0 ? Number(TasaBCV) : undefined;
        const monedaUpper = String(Moneda || 'USD').toUpperCase();

        const queryRunner = AppDataSource.createQueryRunner();
        await queryRunner.connect();

        try {
            // Consultar tasas activas del sistema para conversiones de respaldo
            const configRows = await queryRunner.query(
                `SELECT Clave, Valor FROM ConfiguracionSistema WHERE Clave IN ('TASA_COP', 'TASA_VES')`
            );
            const cfgMap: Record<string, number> = {};
            for (const r of configRows || []) cfgMap[r.Clave] = parseFloat(r.Valor);
            const tasaVESActual = cfgMap['TASA_VES'] || 820;
            const tasaCOPActual = cfgMap['TASA_COP'] || 4000;
            const tasaBCVFinal = tasaBCVInput || tasaVESActual;

            // Validar coherencia de tasaFactura con la moneda de la factura (evita que TasaBCV se use como tasa COP)
            if (monedaUpper === 'COP' && tasaFactura < 1000) {
                tasaFactura = tasaCOPActual;
            } else if (monedaUpper === 'VES' && tasaCOPActual >= 2000 && Math.abs(tasaFactura - tasaCOPActual) < 1 && tasaVESActual < 2000) {
                tasaFactura = tasaVESActual;
            }

            // Calcular totales de la compra
            let calcSubTotal = 0;
            let calcImpuesto = 0;
            for (const item of Items) {
                const cant = Number(item.Cantidad) || 0;
                const costo = Number(item.CostoUnitario) || 0;
                const subItem = cant * costo;
                const montoImpuesto =
                    item.MontoImpuesto !== undefined && item.MontoImpuesto !== null
                        ? Number(item.MontoImpuesto)
                        : (item.LlevaIva ? subItem * ((Number(item.PorcentajeIva) || 16) / 100) : 0);
                calcSubTotal += subItem;
                calcImpuesto += montoImpuesto;
            }

            const finalSubTotal = Number(req.body.SubtotalNeto) > 0 ? Number(req.body.SubtotalNeto) : calcSubTotal;
            const finalImpuesto = req.body.MontoIVA !== undefined && req.body.MontoIVA !== null && Number(req.body.MontoIVA) >= 0 ? Number(req.body.MontoIVA) : calcImpuesto;
            const finalTotal = Number(req.body.MontoTotalFactura) > 0 ? Number(req.body.MontoTotalFactura) : (finalSubTotal + finalImpuesto);

            let totalUSDCalculado = finalTotal;
            if (monedaUpper === 'VES' || monedaUpper === 'COP') {
                totalUSDCalculado = tasaFactura > 0 ? (finalTotal / tasaFactura) : finalTotal;
            }

            await queryRunner.startTransaction();

            let targetCompraId = CompraId ? Number(CompraId) : null;

            if (targetCompraId) {
                // Si la factura ya existía como borrador pendiente (Estado = 0), limpiamos detalles previos y actualizamos cabecera
                await queryRunner.query(`
                    DELETE FROM ComprasDetalle WHERE CompraId = @0;
                    UPDATE Compras 
                    SET ProveedorId = @1, NumeroFactura = @2, Control = @3,
                        FechaDocumento = ISNULL(@4, FechaDocumento),
                        SubTotal = @5, Impuesto = @6, Total = @7, TotalUSD = @8,
                        Moneda = @9, TasaCambio = @10, TasaBCV = @11,
                        Estado = 1, DatosBorrador = NULL
                    WHERE Id = @0;
                `, [
                    targetCompraId,
                    Number(ProveedorId),
                    String(NumeroFactura).trim(),
                    NumeroControl || "",
                    fechaDocumento,
                    finalSubTotal,
                    finalImpuesto,
                    finalTotal,
                    totalUSDCalculado,
                    monedaUpper,
                    tasaFactura,
                    tasaBCVFinal
                ]);
            } else {
                // Insertar nueva cabecera en Compras con Estado = 1 (definitivo)
                const insertResult = await queryRunner.query(`
                    INSERT INTO Compras (
                        ProveedorId, NumeroFactura, Control, FechaDocumento,
                        SubTotal, Impuesto, Total, TotalUSD,
                        Moneda, TasaCambio, TasaBCV, Estado, DatosBorrador
                    )
                    OUTPUT INSERTED.Id
                    VALUES (
                        @0, @1, @2, ISNULL(@3, GETDATE()),
                        @4, @5, @6, @7,
                        @8, @9, @10, 1, NULL
                    );
                `, [
                    Number(ProveedorId),
                    String(NumeroFactura).trim(),
                    NumeroControl || "",
                    fechaDocumento,
                    finalSubTotal,
                    finalImpuesto,
                    finalTotal,
                    totalUSDCalculado,
                    monedaUpper,
                    tasaFactura,
                    tasaBCVFinal
                ]);
                targetCompraId = insertResult[0]?.Id;
            }

            for (const item of Items) {
                const articuloId = item.ArticuloId;
                const cantidad = Number(item.Cantidad) || 0;
                const costo = Number(item.CostoUnitario) || 0;
                const precioVenta = Number(item.PrecioVenta) || 0;
                const subItem = cantidad * costo;
                const montoImpuesto =
                    item.MontoImpuesto !== undefined && item.MontoImpuesto !== null
                        ? Number(item.MontoImpuesto)
                        : (item.LlevaIva ? subItem * ((Number(item.PorcentajeIva) || 16) / 100) : 0);

                // 1. Insertar detalle de compra
                await queryRunner.query(`
                    INSERT INTO ComprasDetalle (CompraId, ArticuloId, Cantidad, CostoUnitario, MontoImpuesto)
                    VALUES (@0, @1, @2, @3, @4);
                `, [targetCompraId, articuloId, cantidad, costo, montoImpuesto]);

                // 2. Actualizar Stock
                await queryRunner.query(`
                    IF EXISTS (SELECT 1 FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1)
                        UPDATE Stock SET Existencia = Existencia + @2 WHERE ArticuloId = @0 AND AlmacenId = @1;
                    ELSE
                        INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, @2);
                `, [articuloId, AlmacenId, cantidad]);

                // 3. Calcular conversiones multidivisa de forma determinística y consistente con la moneda de la factura
                let costoUSD = 0;
                let costoVES = 0;
                let costoCOP = 0;
                let precioUSD = 0;
                let precioVES = 0;
                let precioCOP = 0;

                const tasaVESParaConversion = tasaBCVFinal > 1 ? tasaBCVFinal : tasaVESActual;

                if (monedaUpper === 'COP') {
                    const divCOP = tasaFactura >= 1000 ? tasaFactura : tasaCOPActual;
                    costoCOP = Number(Number(costo).toFixed(2));
                    costoUSD = Number((costoCOP / divCOP).toFixed(4));
                    costoVES = Number((costoUSD * tasaVESParaConversion).toFixed(2));

                    if (Number(precioVenta) > 0) {
                        precioCOP = Math.round(Number(precioVenta));
                        precioUSD = Number((precioCOP / divCOP).toFixed(4));
                        precioVES = Number((precioUSD * tasaVESParaConversion).toFixed(2));
                    } else if (Number(item.PrecioVentaCOP) > 0) {
                        precioCOP = Math.round(Number(item.PrecioVentaCOP));
                        precioUSD = Number((precioCOP / divCOP).toFixed(4));
                        precioVES = Number((precioUSD * tasaVESParaConversion).toFixed(2));
                    }
                } else if (monedaUpper === 'VES') {
                    const divVES = tasaBCVFinal > 0 ? tasaBCVFinal : (tasaFactura > 0 ? tasaFactura : tasaVESActual);
                    costoVES = Number(Number(costo).toFixed(2));
                    costoUSD = Number((costoVES / divVES).toFixed(4));
                    costoCOP = Number((costoUSD * tasaCOPActual).toFixed(2));

                    if (Number(precioVenta) > 0) {
                        precioVES = Number(Number(precioVenta).toFixed(2));
                        precioUSD = Number((precioVES / divVES).toFixed(4));
                        precioCOP = Math.round(precioUSD * tasaCOPActual);
                    } else if (Number(item.PrecioVentaVES) > 0) {
                        precioVES = Number(Number(item.PrecioVentaVES).toFixed(2));
                        precioUSD = Number((precioVES / divVES).toFixed(4));
                        precioCOP = Math.round(precioUSD * tasaCOPActual);
                    }
                } else {
                    const factorDif = (tasaFactura > tasaBCVFinal && tasaBCVFinal > 0) ? (tasaFactura / tasaBCVFinal) : 1;
                    costoUSD = Number((Number(costo) * factorDif).toFixed(4));
                    costoVES = Number((Number(costo) * (tasaFactura > 1 ? tasaFactura : tasaVESActual)).toFixed(2));
                    costoCOP = Number((costoUSD * tasaCOPActual).toFixed(2));

                    const basePrecioUSD = Number(precioVenta) > 0 ? Number(precioVenta) : Number(item.PrecioVentaUSD || 0);
                    precioUSD = Number(basePrecioUSD.toFixed(4));
                    precioVES = Number((precioUSD * tasaVESParaConversion).toFixed(2));
                    precioCOP = Math.round(precioUSD * tasaCOPActual);
                }

                // 4. Actualizar costos y precios del catálogo en Articulos
                await queryRunner.query(`
                    UPDATE Articulos
                    SET CostoCompra = @0,
                        CostoCompraUSD = @0,
                        CostoCompraVES = @1,
                        CostoCompraCOP = @2,
                        PrecioVenta = @3,
                        PrecioVentaUSD = @3,
                        PrecioVentaVES = @4,
                        PrecioVentaCOP = @5
                    WHERE Id = @6;
                `, [costoUSD, costoVES, costoCOP, precioUSD, precioVES, precioCOP, articuloId]);

                await logAuditoria({
                    req,
                    modulo: "COMPRAS",
                    accion: "COMPRA_ARTICULO",
                    entidad: "Articulos",
                    entidadId: articuloId,
                    estado: "OK",
                    httpStatus: 201,
                    payload: {
                        numeroFactura: NumeroFactura,
                        proveedorId: ProveedorId,
                        cantidad: Number(cantidad),
                        costoFactura: Number(costo),
                        costoUSD: Number(costoUSD.toFixed(4)),
                        moneda: monedaUpper,
                        almacenId: AlmacenId,
                    },
                });
            }

            await queryRunner.commitTransaction();

            await logAuditoria({
                req,
                modulo: "COMPRAS",
                accion: "REGISTRAR_COMPRA",
                entidad: "Compras",
                entidadId: targetCompraId,
                estado: "OK",
                httpStatus: 201,
                payload: {
                    proveedorId: ProveedorId,
                    numeroFactura: NumeroFactura,
                    compraId: targetCompraId,
                    items: Items.length,
                    moneda: monedaUpper,
                    tasaCambio: tasaFactura,
                    totalUSD: totalUSDCalculado,
                    almacenId: AlmacenId,
                },
            });

            res.status(201).json({
                mensaje: "Compra registrada correctamente.",
                compraId: targetCompraId,
                total: finalTotal,
                moneda: monedaUpper,
            });
        } catch (error: any) {
            if (queryRunner.isTransactionActive) {
                await queryRunner.rollbackTransaction();
            }
            console.error("Error al registrar compra:", error.message);
            await logAuditoria({
                req,
                modulo: "COMPRAS",
                accion: "REGISTRAR_COMPRA",
                entidad: "Compras",
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al registrar compra",
                payload: {
                    proveedorId: ProveedorId,
                    numeroFactura: NumeroFactura,
                    compraId: CompraId,
                    items: Array.isArray(Items) ? Items.length : 0,
                    almacenId: AlmacenId,
                },
            });
            res.status(500).json({ 
                mensaje: "Error al registrar la compra", 
                error: error.message 
            });
        } finally {
            await queryRunner.release();
        }
    };

    static getHistorial = async (req: Request, res: Response) => {
        try {
            const historial = await AppDataSource.query(`
                SELECT TOP 100
                    c.Id, 
                    c.NumeroFactura, 
                    c.FechaDocumento as Fecha, 
                    c.Total,
                    c.TotalUSD,
                    c.Moneda,
                    c.TasaCambio,
                    c.TasaBCV,
                    p.RazonSocial as ProveedorNombre,
                    p.Rif_Cedula as ProveedorDocumento
                FROM Compras c
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                ORDER BY c.FechaDocumento DESC
            `);
            res.json(historial);
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    };

    static getDetalle = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const compraCabecera = await AppDataSource.query(`
                SELECT c.Id, c.NumeroFactura, c.FechaDocumento as Fecha, c.Total, c.TotalUSD, c.Moneda, c.TasaCambio, c.TasaBCV,
                       p.RazonSocial as ProveedorNombre, p.Rif_Cedula as ProveedorDocumento
                FROM Compras c
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                WHERE c.Id = @0
            `, [id]);
            
            const cab = compraCabecera[0] || null;
            const moneda = String(cab?.Moneda || 'USD').toUpperCase();
            const tasa = Number(cab?.TasaCambio) > 0 ? Number(cab?.TasaCambio) : 1;

            const detalle = await AppDataSource.query(`
                SELECT 
                    cd.Cantidad,
                    cd.CostoUnitario as PrecioUnitario,
                    (cd.Cantidad * cd.CostoUnitario) as Subtotal,
                    a.Codigo,
                    a.Nombre as ArticuloNombre
                FROM ComprasDetalle cd
                INNER JOIN Articulos a ON cd.ArticuloId = a.Id
                WHERE cd.CompraId = @0
            `, [id]);

            const itemsConConversion = detalle.map((d: any) => {
                const pu = Number(d.PrecioUnitario) || 0;
                const sub = Number(d.Subtotal) || 0;
                let puUSD = pu;
                let subUSD = sub;
                let puVES = pu;
                let subVES = sub;

                if (moneda === 'VES' || moneda === 'COP') {
                    puUSD = tasa > 0 ? (pu / tasa) : pu;
                    subUSD = tasa > 0 ? (sub / tasa) : sub;
                } else if (moneda === 'USD') {
                    puVES = tasa > 1 ? (pu * tasa) : pu;
                    subVES = tasa > 1 ? (sub * tasa) : sub;
                }

                return {
                    ...d,
                    Moneda: moneda,
                    TasaCambio: tasa,
                    PrecioUnitarioUSD: Number(puUSD.toFixed(4)),
                    SubtotalUSD: Number(subUSD.toFixed(2)),
                    PrecioUnitarioVES: Number(puVES.toFixed(2)),
                    SubtotalVES: Number(subVES.toFixed(2))
                };
            });

            res.json({
                items: itemsConConversion,
                compra: cab
            });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    };

    static corregirMoneda = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { Moneda, TasaCambio } = req.body;
            const monedaUpper = String(Moneda || 'VES').toUpperCase();

            const compras = await AppDataSource.query(`SELECT Id, Total, TasaCambio FROM Compras WHERE Id = @0`, [id]);
            if (!compras || compras.length === 0) {
                return res.status(404).json({ mensaje: "Compra no encontrada." });
            }

            const compra = compras[0];
            const tasa = Number(TasaCambio) > 0 ? Number(TasaCambio) : (Number(compra.TasaCambio) > 0 ? Number(compra.TasaCambio) : 1);
            const total = Number(compra.Total) || 0;

            let totalUSD = total;
            if (monedaUpper === 'VES' || monedaUpper === 'COP') {
                totalUSD = tasa > 0 ? (total / tasa) : total;
            }

            await AppDataSource.query(`
                UPDATE Compras 
                SET Moneda = @0, TasaCambio = @1, TotalUSD = @2 
                WHERE Id = @3
            `, [monedaUpper, tasa, totalUSD, id]);

            await logAuditoria({
                req,
                modulo: "COMPRAS",
                accion: "CORREGIR_MONEDA_COMPRA",
                entidad: "Compras",
                entidadId: Number(id),
                estado: "OK",
                httpStatus: 200,
                payload: {
                    compraId: Number(id),
                    monedaAnterior: compra.Moneda,
                    monedaNueva: monedaUpper,
                    tasaCambio: tasa,
                    totalUSD: totalUSD,
                },
            });

            res.json({
                mensaje: `Moneda de la factura corregida a ${monedaUpper} con éxito.`,
                Moneda: monedaUpper,
                TasaCambio: tasa,
                TotalUSD: totalUSD,
            });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    };

    static anular = async (req: Request, res: Response) => {
        const { id } = req.params;

        try {
            const compras = await AppDataSource.query(
                `SELECT Id, NumeroFactura FROM Compras WHERE Id = @0`,
                [id]
            );

            if (!compras || compras.length === 0) {
                return res.status(404).json({ mensaje: "Compra no encontrada." });
            }

            const compra = compras[0];
            if (compra.NumeroFactura && compra.NumeroFactura.startsWith("ANULADA-")) {
                return res.status(400).json({ mensaje: "Esta compra ya se encuentra anulada." });
            }

            const items = await AppDataSource.query(
                `SELECT cd.ArticuloId, cd.Cantidad, a.Nombre as ArticuloNombre, a.Codigo
                 FROM ComprasDetalle cd
                 INNER JOIN Articulos a ON cd.ArticuloId = a.Id
                 WHERE cd.CompraId = @0`,
                [id]
            );

            if (!items || items.length === 0) {
                return res.status(400).json({ mensaje: "La compra no contiene artículos para anular." });
            }

            const insuficientes: any[] = [];
            for (const item of items) {
                const cantRequerida = Number(item.Cantidad);
                const stockRows = await AppDataSource.query(
                    `SELECT ISNULL(SUM(Existencia), 0) as StockActual FROM Stock WHERE ArticuloId = @0`,
                    [item.ArticuloId]
                );
                const stockActual = Number(stockRows[0]?.StockActual || 0);

                if (stockActual < cantRequerida) {
                    insuficientes.push({
                        codigo: item.Codigo,
                        nombre: item.ArticuloNombre,
                        requerido: cantRequerida,
                        disponible: stockActual,
                    });
                }
            }

            if (insuficientes.length > 0) {
                return res.status(400).json({
                    mensaje: "No se puede anular la compra debido a que algunos artículos ya no cuentan con la existencia suficiente en inventario.",
                    insuficientes,
                });
            }

            const queryRunner = AppDataSource.createQueryRunner();
            await queryRunner.connect();
            await queryRunner.startTransaction();

            try {
                for (const item of items) {
                    const cant = Number(item.Cantidad);
                    const stockRow = await queryRunner.query(
                        `SELECT TOP 1 Existencia FROM Stock WHERE ArticuloId = @0 AND AlmacenId = 4`,
                        [item.ArticuloId]
                    );

                    if (stockRow && stockRow.length > 0) {
                        await queryRunner.query(
                            `UPDATE Stock SET Existencia = Existencia - @0 WHERE ArticuloId = @1 AND AlmacenId = 4`,
                            [cant, item.ArticuloId]
                        );
                    } else {
                        await queryRunner.query(
                            `UPDATE Stock SET Existencia = Existencia - @0 WHERE ArticuloId = @1`,
                            [cant, item.ArticuloId]
                        );
                    }
                }

                const nuevoNumero = `ANULADA-${compra.NumeroFactura}`;
                await queryRunner.query(
                    `UPDATE Compras SET NumeroFactura = @0, Estado = 0 WHERE Id = @1`,
                    [nuevoNumero, id]
                );

                await queryRunner.commitTransaction();

                await logAuditoria({
                    req,
                    modulo: "COMPRAS",
                    accion: "ANULAR_COMPRA",
                    entidad: "Compras",
                    entidadId: Number(id),
                    estado: "OK",
                    httpStatus: 200,
                    payload: { originalNumeroFactura: compra.NumeroFactura, nuevoNumeroFactura: nuevoNumero },
                });

                return res.json({ mensaje: "Factura de compra anulada correctamente." });
            } catch (err: any) {
                await queryRunner.rollbackTransaction();
                throw err;
            } finally {
                await queryRunner.release();
            }
        } catch (error: any) {
            console.error("Error al anular compra:", error.message);
            await logAuditoria({
                req,
                modulo: "COMPRAS",
                accion: "ANULAR_COMPRA",
                entidad: "Compras",
                entidadId: Number(id),
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al anular compra",
            });
            return res.status(500).json({ mensaje: "Error al anular la factura de compra.", error: error.message });
        }
    };

    // =========================================================================
    // GESTIÓN DE BORRADORES / FACTURAS PENDIENTES POR PROCESAR
    // =========================================================================

    /**
     * Guarda o actualiza un borrador de factura sin alterar Stock ni precios en Artículos.
     */
    static guardarBorrador = async (req: Request, res: Response) => {
        const {
            CompraId,
            ProveedorId,
            NumeroFactura,
            NumeroControl,
            Items,
            FechaFactura,
            Moneda = 'USD',
            TasaCambio = 1,
            TasaBCV,
            MontoTotalFactura = 0,
            SubtotalNeto = 0,
            MontoIVA = 0,
        } = req.body;

        if (!NumeroFactura || String(NumeroFactura).trim() === '') {
            return res.status(400).json({ mensaje: "El número de factura es obligatorio para guardar el borrador." });
        }
        if (!ProveedorId) {
            return res.status(400).json({ mensaje: "Debe seleccionar un proveedor para guardar el borrador." });
        }
        if (!Array.isArray(Items) || Items.length === 0) {
            return res.status(400).json({ mensaje: "Debe incluir al menos un producto en el borrador." });
        }

        let fechaDocumento: Date = new Date();
        if (FechaFactura) {
            const partes = String(FechaFactura).split('T')[0].split('-');
            if (partes.length === 3) {
                const y = parseInt(partes[0], 10);
                const m = parseInt(partes[1], 10) - 1;
                const d = parseInt(partes[2], 10);
                fechaDocumento = new Date(y, m, d, 12, 0, 0);
            } else {
                fechaDocumento = new Date(FechaFactura);
            }
        }

        const tasaFactura = Number(TasaCambio) > 0 ? Number(TasaCambio) : 1;
        const tasaBCVInput = Number(TasaBCV) > 0 ? Number(TasaBCV) : undefined;
        const monedaUpper = String(Moneda || 'USD').toUpperCase();
        const totalUSD = (monedaUpper === 'USD')
            ? Number(MontoTotalFactura)
            : (tasaFactura > 0 ? (Number(MontoTotalFactura) / tasaFactura) : Number(MontoTotalFactura));

        const datosBorradorJson = JSON.stringify({
            ProveedorId: Number(ProveedorId),
            NumeroFactura: String(NumeroFactura).trim(),
            NumeroControl: NumeroControl || "",
            FechaFactura,
            Moneda: monedaUpper,
            TasaCambio: tasaFactura,
            TasaBCV: tasaBCVInput,
            MontoTotalFactura: Number(MontoTotalFactura),
            SubtotalNeto: Number(SubtotalNeto),
            MontoIVA: Number(MontoIVA),
            Items: Items
        });

        try {
            let finalCompraId = CompraId ? Number(CompraId) : null;

            if (finalCompraId) {
                // Actualizar borrador existente (solo si su Estado es 0)
                await AppDataSource.query(`
                    UPDATE Compras
                    SET ProveedorId = @0,
                        NumeroFactura = @1,
                        Control = @2,
                        FechaDocumento = @3,
                        SubTotal = @4,
                        Impuesto = @5,
                        Total = @6,
                        TotalUSD = @7,
                        Moneda = @8,
                        TasaCambio = @9,
                        TasaBCV = @10,
                        Estado = 0,
                        DatosBorrador = @11
                    WHERE Id = @12 AND Estado = 0
                `, [
                    Number(ProveedorId),
                    String(NumeroFactura).trim(),
                    NumeroControl || "",
                    fechaDocumento,
                    Number(SubtotalNeto),
                    Number(MontoIVA),
                    Number(MontoTotalFactura),
                    Number(totalUSD.toFixed(2)),
                    monedaUpper,
                    tasaFactura,
                    tasaBCVInput || null,
                    datosBorradorJson,
                    finalCompraId
                ]);

                // Limpiar y reinsertar ComprasDetalle informativo
                await AppDataSource.query(`DELETE FROM ComprasDetalle WHERE CompraId = @0`, [finalCompraId]);
            } else {
                // Insertar nuevo borrador en Compras con Estado = 0
                const insertResult = await AppDataSource.query(`
                    INSERT INTO Compras (
                        ProveedorId, NumeroFactura, Control, FechaDocumento, 
                        SubTotal, Impuesto, Total, TotalUSD, Moneda, TasaCambio, TasaBCV, Estado, DatosBorrador
                    )
                    OUTPUT INSERTED.Id
                    VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, 0, @11)
                `, [
                    Number(ProveedorId),
                    String(NumeroFactura).trim(),
                    NumeroControl || "",
                    fechaDocumento,
                    Number(SubtotalNeto),
                    Number(MontoIVA),
                    Number(MontoTotalFactura),
                    Number(totalUSD.toFixed(2)),
                    monedaUpper,
                    tasaFactura,
                    tasaBCVInput || null,
                    datosBorradorJson
                ]);
                finalCompraId = insertResult[0]?.Id;
            }

            // Insertar líneas en ComprasDetalle (sin modificar inventario ni precios de catálogo)
            for (const it of Items) {
                const artId = it.ArticuloId;
                const cant = Number(it.Cantidad) || 1;
                const costo = Number(it.CostoUnitario) || 0;
                const iva = Number(it.MontoImpuesto ?? it.ValorIVA) || 0;
                if (artId && finalCompraId) {
                    await AppDataSource.query(`
                        INSERT INTO ComprasDetalle (CompraId, ArticuloId, Cantidad, CostoUnitario, MontoImpuesto)
                        VALUES (@0, @1, @2, @3, @4)
                    `, [finalCompraId, artId, cant, costo, iva]);
                }
            }

            return res.status(200).json({
                mensaje: "Borrador de factura guardado correctamente.",
                compraId: finalCompraId
            });
        } catch (e: any) {
            console.error("Error al guardar borrador:", e);
            return res.status(500).json({ mensaje: "Error al guardar borrador", error: e.message });
        }
    };

    /**
     * Retorna la lista de todas las facturas guardadas como borradores pendientes (Estado = 0).
     */
    static getBorradores = async (req: Request, res: Response) => {
        try {
            const borradores = await AppDataSource.query(`
                SELECT 
                    c.Id,
                    c.NumeroFactura,
                    c.Control,
                    c.FechaDocumento,
                    c.Total,
                    c.TotalUSD,
                    c.Moneda,
                    c.TasaCambio,
                    c.TasaBCV,
                    c.ProveedorId,
                    p.RazonSocial as ProveedorNombre,
                    p.Rif_Cedula as ProveedorDocumento,
                    (SELECT COUNT(1) FROM ComprasDetalle cd WHERE cd.CompraId = c.Id) as CantidadItems,
                    c.DatosBorrador
                FROM Compras c
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                WHERE c.Estado = 0 AND c.NumeroFactura NOT LIKE 'ANULADA-%'
                ORDER BY c.FechaDocumento DESC, c.Id DESC
            `);
            return res.json(borradores);
        } catch (e: any) {
            return res.status(500).json({ error: e.message });
        }
    };

    /**
     * Obtiene el detalle completo de un borrador para cargarlo en el formulario de Compras.
     */
    static getBorradorDetalle = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const rows = await AppDataSource.query(`
                SELECT c.Id, c.NumeroFactura, c.Control, c.FechaDocumento, c.Total, c.TotalUSD,
                       c.Moneda, c.TasaCambio, c.TasaBCV, c.ProveedorId, c.DatosBorrador,
                       p.RazonSocial as ProveedorNombre, p.Rif_Cedula as ProveedorDocumento
                FROM Compras c
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                WHERE c.Id = @0 AND c.Estado = 0 AND c.NumeroFactura NOT LIKE 'ANULADA-%'
            `, [id]);

            if (rows.length === 0) {
                return res.status(404).json({ mensaje: "Borrador no encontrado o ya procesado." });
            }

            const borrador = rows[0];
            let payloadParsed = null;
            if (borrador.DatosBorrador) {
                try {
                    payloadParsed = JSON.parse(borrador.DatosBorrador);
                } catch (err) {
                    console.warn("No se pudo parsear DatosBorrador JSON:", err);
                }
            }

            return res.json({
                compra: borrador,
                detalle: payloadParsed
            });
        } catch (e: any) {
            return res.status(500).json({ error: e.message });
        }
    };

    /**
     * Elimina un borrador pendiente (no procesado).
     */
    static eliminarBorrador = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const exists = await AppDataSource.query(`SELECT Id, Estado FROM Compras WHERE Id = @0`, [id]);
            if (exists.length === 0) {
                return res.status(404).json({ mensaje: "Compra no encontrada." });
            }
            if (exists[0].Estado !== 0) {
                return res.status(400).json({ mensaje: "No se puede eliminar una factura ya procesada desde los borradores." });
            }

            await AppDataSource.query(`DELETE FROM ComprasDetalle WHERE CompraId = @0`, [id]);
            await AppDataSource.query(`DELETE FROM Compras WHERE Id = @0 AND Estado = 0`, [id]);

            return res.json({ mensaje: "Borrador eliminado correctamente." });
        } catch (e: any) {
            return res.status(500).json({ error: e.message });
        }
    };
}