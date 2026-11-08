import { Request, Response } from "express";
import bcrypt from "bcrypt";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";
import { actualizarTasasSistema } from "./ConfigController";

const VENTAS_FECHA_COL = ((): "Fecha" | "FechaVenta" | "FechaRegistro" => {
    const c = (process.env.VENTAS_FECHA_COLUMN || "Fecha").trim();
    if (c === "FechaVenta" || c === "FechaRegistro") return c;
    return "Fecha";
})();

const FORMAS_PAGO = new Set([
    "EFECTIVO_BS",
    "EFECTIVO_USD",
    "EFECTIVO_COP",
    "TARJETA_DEBITO",
    "TARJETA_CREDITO",
    "PAGO_MOVIL",
    "TRANSFERENCIA",
    "PIX",
    "NEKI",
    "BIOPAGO",
    "ZELLE",
    "BINANCE",
    "CASHEA",
]);

const MONEDAS = new Set(["USD", "COP", "VES", "BRL"]);

type TasasBody = { COP?: number; VES?: number; BRL?: number };

type PagoBody = {
    formaPago: string;
    moneda: string;
    monto: number;
    esVuelto?: boolean;
};

function toNum(v: unknown): number {
    const n = typeof v === "string" ? parseFloat(v) : Number(v);
    return Number.isFinite(n) ? n : NaN;
}

function montoAUsd(monto: number, moneda: string, tasas: Required<TasasBody>): number {
    if (moneda === "USD") return monto;
    if (moneda === "COP") {
        if (tasas.COP <= 0) throw new Error("Tasa COP invalida (debe ser > 0).");
        return monto / tasas.COP;
    }
    if (moneda === "VES") {
        if (tasas.VES <= 0) throw new Error("Tasa VES invalida (debe ser > 0).");
        return monto / tasas.VES;
    }
    if (moneda === "BRL") {
        if (tasas.BRL <= 0) throw new Error("Tasa BRL invalida (debe ser > 0).");
        return monto / tasas.BRL;
    }
    throw new Error(`Moneda no soportada: ${moneda}`);
}

export class VentaController {
    static registrar = async (req: Request, res: Response) => {
        const { items, clienteId, numeroFactura, almacenId, cliente, tasas, pagos, descuentoPorcentaje, descuentoUSD, adminAutorizoId, adminClave } = req.body;

        console.log(`>>> PROCESANDO VENTA: Factura ${numeroFactura} | Cliente ID: ${clienteId}`);

        try {
            const userId = (req as any).user?.sub;
            if (!userId) return res.status(401).json({ mensaje: "No autorizado" });

            // Verificar sesion de caja abierta
            const sesionRows = await AppDataSource.query(
                `SELECT TOP 1 Id FROM SesionesCaja WHERE UsuarioId = @0 AND Estado = 'Abierta' ORDER BY Id DESC`,
                [userId]
            );

            if (!sesionRows || sesionRows.length === 0) {
                return res.status(400).json({ mensaje: "Debe abrir una sesion de caja antes de registrar ventas." });
            }
            const sesionCajaId = sesionRows[0].Id;

            const idClienteFinal = parseInt(clienteId) || 1;

            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ mensaje: "La venta debe incluir al menos un item." });
            }

            // Obtener tasas activas de la configuración
            const configRows = await AppDataSource.query(
                `SELECT Clave, Valor FROM ConfiguracionSistema WHERE Clave IN ('TASA_COP', 'TASA_VES', 'TASA_BRL')`
            );
            const configMap: Record<string, number> = {};
            for (const r of configRows || []) {
                configMap[r.Clave] = parseFloat(r.Valor);
            }

            const tasaVESActual = configMap['TASA_VES'] || 820;
            const tasaCOPActual = configMap['TASA_COP'] || 4000;
            const tasaBRLActual = configMap['TASA_BRL'] || 5.5;

            let tCOP = toNum((tasas as TasasBody)?.COP);
            let tVES = toNum((tasas as TasasBody)?.VES);
            let tBRL = toNum((tasas as TasasBody)?.BRL);
            if (!(tCOP > 0)) tCOP = tasaCOPActual;
            if (!(tVES > 0)) tVES = tasaVESActual;
            if (!(tBRL > 0)) tBRL = tasaBRLActual;
            const tasasOk: Required<TasasBody> = { COP: tCOP, VES: tVES, BRL: tBRL };

            if (!Array.isArray(pagos) || pagos.length === 0) {
                return res.status(400).json({ mensaje: "Debe indicar al menos una linea de cobro o vuelto." });
            }

            let subtotalUSD = 0;
            for (const item of items) {
                const cant = toNum(item.Cantidad);
                const precio = toNum(item.PrecioUnitario ?? item.Precio);
                if (!(cant > 0) || !(precio >= 0)) {
                    return res.status(400).json({
                        mensaje: "Cada item debe tener cantidad y precio validos (precio unitario en USD).",
                    });
                }
                subtotalUSD += cant * precio;
            }

            let descPorc = toNum(descuentoPorcentaje);
            let descUSD = toNum(descuentoUSD);

            if (descPorc > 0 && !(descUSD > 0)) {
                descUSD = (subtotalUSD * descPorc) / 100;
            } else if (descUSD > 0 && !(descPorc > 0) && subtotalUSD > 0) {
                descPorc = (descUSD / subtotalUSD) * 100;
            }

            descUSD = Math.min(subtotalUSD, Math.max(0, descUSD));
            const totalUSD = Math.max(0, subtotalUSD - descUSD);

            let idAdminAutorizo = adminAutorizoId ? Number(adminAutorizoId) : null;
            if (descUSD > 0) {
                if (adminClave) {
                    const admins = await AppDataSource.query(`
                        SELECT DISTINCT u.Id, u.PasswordHash
                        FROM Usuarios u
                        INNER JOIN UsuariosRoles ur ON ur.UsuarioId = u.Id
                        INNER JOIN Roles r ON r.Id = ur.RolId
                        WHERE u.Activo = 1 
                          AND (r.Nombre = 'ADMIN' OR EXISTS (
                              SELECT 1 FROM RolesPermisos rp 
                              INNER JOIN Permisos p ON p.Id = rp.PermisoId 
                              WHERE rp.RolId = r.Id AND p.Codigo = 'ADMIN_CONFIG'
                          ))
                    `);
                    let ok = false;
                    for (const adm of admins || []) {
                        if (await bcrypt.compare(adminClave, adm.PasswordHash)) {
                            ok = true;
                            idAdminAutorizo = adm.Id;
                            break;
                        }
                    }
                    if (!ok) {
                        return res.status(401).json({ mensaje: "Clave de administrador incorrecta para autorizar el descuento." });
                    }
                }
            }

            const pagosNorm: {
                formaPago: string;
                moneda: string;
                monto: number;
                esVuelto: boolean;
                montoUsd: number;
            }[] = [];

            for (const p of pagos as PagoBody[]) {
                const forma = String(p.formaPago || "")
                    .trim()
                    .toUpperCase();
                const moneda = String(p.moneda || "")
                    .trim()
                    .toUpperCase();
                const monto = toNum(p.monto);
                const esVuelto = Boolean(p.esVuelto);
                if (!FORMAS_PAGO.has(forma)) {
                    return res.status(400).json({ mensaje: `Forma de pago no permitida: ${forma || "(vacio)"}` });
                }
                if (!MONEDAS.has(moneda)) {
                    return res.status(400).json({ mensaje: `Moneda no permitida: ${moneda}` });
                }
                if (!(monto >= 0)) {
                    return res.status(400).json({ mensaje: "Cada monto debe ser mayor o igual a cero." });
                }
                // Si el monto es cero o insignificante (< 0.0001), no se debe registrar como pago ni vuelto
                if (monto <= 0.0001) {
                    continue;
                }
                try {
                    const montoUsd = montoAUsd(monto, moneda, tasasOk);
                    pagosNorm.push({ formaPago: forma, moneda, monto, esVuelto, montoUsd });
                } catch (e: any) {
                    return res.status(400).json({ mensaje: e.message || "Error convirtiendo montos a USD" });
                }
            }

            let cobrosUsd = 0;
            let vueltosUsd = 0;
            for (const p of pagosNorm) {
                if (p.esVuelto) vueltosUsd += p.montoUsd;
                else cobrosUsd += p.montoUsd;
            }
            const eps = 0.05;
            if (Math.abs(cobrosUsd - vueltosUsd - totalUSD) > eps) {
                return res.status(400).json({
                    mensaje: `Los cobros menos vueltos (${(cobrosUsd - vueltosUsd).toFixed(
                        4
                    )} USD) no cuadran con el total (${totalUSD.toFixed(4)} USD). Revise montos o vueltos.`,
                    detalle: { cobrosUsd, vueltosUsd, totalUSD },
                });
            }

            for (const item of items) {
                await AppDataSource.query("EXEC sp_Venta_Registrar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10", [
                    idClienteFinal,
                    numeroFactura,
                    item.ArticuloId || item.Id,
                    item.Cantidad,
                    item.PrecioUnitario || item.Precio,
                    almacenId || 4,
                    cliente?.Nombre || null,
                    cliente?.Cedula || null,
                    cliente?.Telefono || null,
                    cliente?.Sector || null,
                    sesionCajaId
                ]);
            }

            const ventaRows = await AppDataSource.query(
                "SELECT TOP 1 Id FROM Ventas WHERE NumeroFactura = @0 ORDER BY Id DESC",
                [numeroFactura]
            );
            if (!ventaRows?.length) {
                return res.status(500).json({ mensaje: "Venta registrada pero no se encontro el Id en Ventas." });
            }
            const ventaId = ventaRows[0].Id;

            // Descuento automático de insumos por Receta (Escandallo) y Sabores/Modificadores (Cafetería / Heladería)
            const targetAlmacen = Number(almacenId) || 4;
            for (const item of items) {
                const artId = Number(item.ArticuloId || item.Id);
                const cantVendida = Number(item.Cantidad) || 1;
                try {
                    const artInfo = await AppDataSource.query(
                        `SELECT ISNULL(TipoArticulo, 'REVENTA') AS TipoArticulo, ISNULL(RendimientoLote, 1) AS RendimientoLote, ISNULL(CostoCompraUSD, CostoCompra) AS CostoUSD FROM Articulos WHERE Id = @0`,
                        [artId]
                    );
                    const tipoArt = artInfo[0]?.TipoArticulo || "REVENTA";
                    const rendLote = Number(artInfo[0]?.RendimientoLote) > 0 ? Number(artInfo[0]?.RendimientoLote) : 1;
                    let costoUnitarioCalculadoUSD = Number(artInfo[0]?.CostoUSD || 0);

                    if (tipoArt === "PREPARADO") {
                        const recetaRows = await AppDataSource.query(`
                            SELECT ar.InsumoId, ar.CantidadRequerida, ar.MermaPorcentaje,
                                   ISNULL(ins.CostoCompraUSD, ins.CostoCompra) AS CostoInsumoUSD
                            FROM ArticuloRecetas ar
                            INNER JOIN Articulos ins ON ar.InsumoId = ins.Id
                            WHERE ar.ArticuloPadreId = @0 AND ar.EsOpcional = 0
                        `, [artId]);

                        if (recetaRows && recetaRows.length > 0) {
                            // Revertir el descuento directo que sp_Venta_Registrar hizo sobre el producto virtual PREPARADO
                            await AppDataSource.query(
                                `UPDATE Stock SET Existencia = Existencia + @0 WHERE ArticuloId = @1 AND AlmacenId = @2`,
                                [cantVendida, artId, targetAlmacen]
                            );

                            let costoRecetaPorUnidad = 0;
                            for (const r of recetaRows) {
                                const cantPorUnidad = (Number(r.CantidadRequerida) * (1 + (Number(r.MermaPorcentaje) || 0) / 100)) / rendLote;
                                const cantTotalInsumo = Number((cantPorUnidad * cantVendida).toFixed(4));
                                costoRecetaPorUnidad += cantPorUnidad * Number(r.CostoInsumoUSD || 0);

                                await AppDataSource.query(`
                                    IF EXISTS (SELECT 1 FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1)
                                        UPDATE Stock SET Existencia = Existencia - @2 WHERE ArticuloId = @0 AND AlmacenId = @1;
                                    ELSE
                                        INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, -@2);
                                `, [r.InsumoId, targetAlmacen, cantTotalInsumo]);
                            }
                            if (costoRecetaPorUnidad > 0) {
                                costoUnitarioCalculadoUSD = Number(costoRecetaPorUnidad.toFixed(4));
                            }
                        }
                    }

                    // Si el ítem incluye sabores de helado o toppings/modificadores seleccionados en caja
                    if (Array.isArray(item.modificadores) && item.modificadores.length > 0) {
                        for (const mod of item.modificadores) {
                            const modInsumoId = Number(mod.insumoId || mod.InsumoId);
                            const modCantUnit = Number(mod.cantidad || mod.Cantidad || 1);
                            if (!modInsumoId || modCantUnit <= 0) continue;

                            const cantTotalMod = Number((modCantUnit * cantVendida).toFixed(4));
                            await AppDataSource.query(`
                                IF EXISTS (SELECT 1 FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1)
                                    UPDATE Stock SET Existencia = Existencia - @2 WHERE ArticuloId = @0 AND AlmacenId = @1;
                                ELSE
                                    INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, -@2);
                            `, [modInsumoId, targetAlmacen, cantTotalMod]);

                            const modCostoRow = await AppDataSource.query(
                                `SELECT ISNULL(CostoCompraUSD, CostoCompra) AS CostoUSD FROM Articulos WHERE Id = @0`,
                                [modInsumoId]
                            );
                            costoUnitarioCalculadoUSD += modCantUnit * Number(modCostoRow[0]?.CostoUSD || 0);
                        }
                    }

                    if (costoUnitarioCalculadoUSD > 0) {
                        await AppDataSource.query(
                            `UPDATE VentasDetalle SET CostoHistorico = @0 WHERE VentaId = @1 AND ArticuloId = @2`,
                            [Number(costoUnitarioCalculadoUSD.toFixed(4)), ventaId, artId]
                        );
                    }
                } catch (recErr: any) {
                    console.warn("Advertencia procesando receta/modificadores en venta:", recErr?.message);
                }
            }

            // Auditoria por articulo para poder identificar usuario en Kardex/Historial.
            for (const item of items) {
                await logAuditoria({
                    req,
                    modulo: "VENTAS",
                    accion: "VENTA_ARTICULO",
                    entidad: "Articulos",
                    entidadId: item.ArticuloId || item.Id,
                    estado: "OK",
                    httpStatus: 201,
                    payload: {
                        ventaId,
                        numeroFactura,
                        cantidad: Number(item.Cantidad),
                        precio: Number(item.PrecioUnitario || item.Precio),
                    },
                });
            }

            // Actualizar ofertas aplicadas a items en VentasDetalle si corresponde
            for (const item of items) {
                if (item.OfertaId || item.esOferta || item.PrecioOriginal) {
                    try {
                        await AppDataSource.query(`
                            UPDATE TOP (1) VentasDetalle 
                            SET OfertaId = @0, PrecioOriginal = @1, DescuentoOferta = @2
                            WHERE VentaId = @3 AND ArticuloId = @4 AND OfertaId IS NULL
                        `, [
                            item.OfertaId || null,
                            item.PrecioOriginal || null,
                            item.DescuentoOferta || null,
                            ventaId,
                            item.ArticuloId || item.Id
                        ]);
                    } catch (e: any) {
                        console.warn("No se pudo actualizar OfertaId en VentasDetalle:", e.message);
                    }
                }
            }

            try {
                await AppDataSource.query(
                    `UPDATE Ventas 
                     SET Total = @0, TotalUSD = @0, SubTotal = @7, TasaCOP = @1, TasaVES = @2, TasaBRL = @3,
                         DescuentoPorcentaje = @4, DescuentoUSD = @5, AdminAutorizoId = @6
                     WHERE Id = @8`,
                    [totalUSD, tCOP, tVES, tBRL, descPorc, descUSD, idAdminAutorizo, subtotalUSD, ventaId]
                );

                if (descUSD > 0) {
                    await logAuditoria({
                        req,
                        modulo: "VENTAS",
                        accion: "DESCUENTO_AUTORIZADO_VENTA",
                        entidad: "Ventas",
                        entidadId: ventaId,
                        estado: "OK",
                        httpStatus: 201,
                        payload: {
                            ventaId,
                            numeroFactura,
                            subtotalUSD,
                            descuentoPorcentaje: descPorc,
                            descuentoUSD: descUSD,
                            totalUSD,
                            adminAutorizoId: idAdminAutorizo
                        }
                    });
                }
            } catch (updErr: any) {
                console.error("UPDATE Ventas multimoneda/descuentos:", updErr.message);
                return res.status(500).json({
                    mensaje:
                        "Venta guardada pero no se pudieron actualizar TotalUSD/tasas/descuentos.",
                    error: updErr.message,
                });
            }

            try {
                for (const p of pagosNorm) {
                    if (p.monto <= 0.0001) continue;
                    await AppDataSource.query(
                        `INSERT INTO VentasPagos (VentaId, FormaPago, Moneda, Monto, MontoUSD, EsVuelto)
                         VALUES (@0, @1, @2, @3, @4, @5)`,
                        [ventaId, p.formaPago, p.moneda, p.monto, p.montoUsd, p.esVuelto ? 1 : 0]
                    );
                }
            } catch (insErr: any) {
                console.error("INSERT VentasPagos:", insErr.message);
                return res.status(500).json({
                    mensaje:
                        "Venta guardada pero no se pudieron guardar pagos/vueltos. Ejecute database/multimoneda_y_pagos_ventas.sql en SQL Server.",
                    error: insErr.message,
                });
            }

            await logAuditoria({
                req,
                modulo: "VENTAS",
                accion: "REGISTRAR_VENTA",
                entidad: "Ventas",
                entidadId: ventaId,
                estado: "OK",
                httpStatus: 201,
                payload: {
                    numeroFactura,
                    clienteId: idClienteFinal,
                    items: Array.isArray(items) ? items.length : 0,
                    totalUSD,
                },
            });

            // Si las tasas de la venta difieren de la configuración guardada, solo actualizar la tasa del sistema si el usuario es administrador
            if (
                Math.abs(tVES - tasaVESActual) > 0.0001 ||
                Math.abs(tCOP - tasaCOPActual) > 0.0001 ||
                Math.abs(tBRL - tasaBRLActual) > 0.0001
            ) {
                const user = (req as any).user;
                const userRoles = (user?.roles || []).map((r: any) => String(r).toUpperCase());
                const userPermisos = (user?.permisos || []).map((p: any) => String(p).toUpperCase());
                const esAdmin = userRoles.includes("ADMIN") || userPermisos.includes("ADMIN_CONFIG");
                if (esAdmin) {
                    const usuarioNombre = user?.usuario;
                    actualizarTasasSistema({
                        tasaVES: tVES,
                        tasaCOP: tCOP,
                        tasaBRL: tBRL,
                        usuarioId: userId,
                        usuario: usuarioNombre,
                        origen: 'VENTAS',
                        notas: `Aplicada en venta #${numeroFactura}`,
                    }).catch((err) => console.error("Error al actualizar tasas desde venta:", err.message));
                }
            }

            res.status(201).json({ mensaje: "Venta procesada con Exito", ventaId, totalUSD });
        } catch (error: any) {
            console.error("ERROR SQL:", error.message);
            await logAuditoria({
                req,
                modulo: "VENTAS",
                accion: "REGISTRAR_VENTA",
                entidad: "Ventas",
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al procesar venta",
                payload: { numeroFactura, clienteId, items: Array.isArray(items) ? items.length : 0 },
            });
            res.status(500).json({
                mensaje: "Error al procesar venta",
                error: error.message,
            });
        }
    };

    static getCuadreCaja = async (req: Request, res: Response) => {
        const desde = String(req.query.desde || "").slice(0, 10);
        const hasta = String(req.query.hasta || "").slice(0, 10);
        const sesionCajaId = req.query.sesionCajaId ? parseInt(String(req.query.sesionCajaId)) : null;

        const fc = VENTAS_FECHA_COL;

        let filtroSesion = "";
        const params: any[] = [];

        if (sesionCajaId) {
            filtroSesion = "AND v.SesionCajaId = @0";
            params.push(sesionCajaId);
        } else {
            const fechaRe = /^\d{4}-\d{2}-\d{2}$/;
            if (!fechaRe.test(desde) || !fechaRe.test(hasta)) {
                return res.status(400).json({ mensaje: "Parametros desde y hasta obligatorios (YYYY-MM-DD)." });
            }
            if (desde > hasta) {
                return res.status(400).json({ mensaje: "La fecha inicial no puede ser posterior a la final." });
            }
            filtroSesion = `AND CAST(v.${fc} AS DATE) >= CAST(@0 AS DATE) AND CAST(v.${fc} AS DATE) <= CAST(@1 AS DATE)`;
            params.push(desde, hasta);
        }

        const sql = `
            SELECT
                p.FormaPago,
                p.Moneda,
                p.EsVuelto,
                SUM(p.Monto) AS TotalMontoMoneda,
                SUM(p.MontoUSD) AS TotalMontoUSD,
                COUNT(*) AS Lineas
            FROM VentasPagos p
            INNER JOIN Ventas v ON v.Id = p.VentaId
            WHERE (v.Estado = 1 OR v.Estado IS NULL) AND v.NumeroFactura NOT LIKE 'ANULADA-%' AND p.Monto > 0.0001 ${filtroSesion}
            GROUP BY p.FormaPago, p.Moneda, p.EsVuelto
            ORDER BY p.EsVuelto ASC, p.FormaPago ASC, p.Moneda ASC
        `;

        const sqlDetalle = `
            SELECT
                v.Id AS VentaId,
                v.NumeroFactura,
                v.${fc} AS FechaVenta,
                ISNULL(v.SubTotal, v.Total) AS SubTotalVentaUSD,
                ISNULL(v.TotalUSD, v.Total) AS TotalVentaUSD,
                ISNULL(v.DescuentoUSD, 0) AS DescuentoUSD,
                ISNULL(v.DescuentoPorcentaje, 0) AS DescuentoPorcentaje,
                p.FormaPago,
                p.Moneda,
                p.Monto,
                p.MontoUSD,
                p.EsVuelto
            FROM VentasPagos p
            INNER JOIN Ventas v ON v.Id = p.VentaId
            WHERE (v.Estado = 1 OR v.Estado IS NULL) AND v.NumeroFactura NOT LIKE 'ANULADA-%' AND p.Monto > 0.0001 ${filtroSesion}
            ORDER BY v.${fc} ASC, v.Id ASC, p.Id ASC
        `;

        try {
            const resumen = await AppDataSource.query(sql, params);
            const detalle = await AppDataSource.query(sqlDetalle, params);

            // Consultar resumen de ventas, subtotal bruto y descuentos otorgados
            let totalesVenta: any = {
                totalFacturas: 0,
                totalVentasBrutasUSD: 0,
                totalVentasNetasUSD: 0,
                totalDescuentosUSD: 0,
                facturasConDescuento: 0,
            };
            let ventasConDescuento: any[] = [];

            try {
                const tvRows = await AppDataSource.query(`
                    SELECT 
                        COUNT(v.Id) AS TotalFacturas,
                        ISNULL(SUM(ISNULL(v.SubTotal, v.Total)), 0) AS TotalVentasBrutasUSD,
                        ISNULL(SUM(ISNULL(v.TotalUSD, v.Total)), 0) AS TotalVentasNetasUSD,
                        ISNULL(SUM(ISNULL(v.DescuentoUSD, 0)), 0) AS TotalDescuentosUSD,
                        COUNT(CASE WHEN ISNULL(v.DescuentoUSD, 0) > 0 THEN 1 END) AS FacturasConDescuento
                    FROM Ventas v
                    WHERE (v.Estado = 1 OR v.Estado IS NULL) AND v.NumeroFactura NOT LIKE 'ANULADA-%' ${filtroSesion}
                `, params);

                if (tvRows && tvRows.length > 0) {
                    totalesVenta = {
                        totalFacturas: Number(tvRows[0].TotalFacturas || 0),
                        totalVentasBrutasUSD: Number(Number(tvRows[0].TotalVentasBrutasUSD || 0).toFixed(4)),
                        totalVentasNetasUSD: Number(Number(tvRows[0].TotalVentasNetasUSD || 0).toFixed(4)),
                        totalDescuentosUSD: Number(Number(tvRows[0].TotalDescuentosUSD || 0).toFixed(4)),
                        facturasConDescuento: Number(tvRows[0].FacturasConDescuento || 0),
                    };
                }

                if (totalesVenta.facturasConDescuento > 0) {
                    ventasConDescuento = await AppDataSource.query(`
                        SELECT 
                            v.Id,
                            v.NumeroFactura,
                            v.${fc} AS Fecha,
                            ISNULL(v.SubTotal, v.Total) AS SubTotalUSD,
                            ISNULL(v.TotalUSD, v.Total) AS TotalUSD,
                            v.DescuentoPorcentaje,
                            v.DescuentoUSD,
                            uAdmin.Usuario AS AdminAutorizo
                        FROM Ventas v
                        LEFT JOIN Usuarios uAdmin ON v.AdminAutorizoId = uAdmin.Id
                        WHERE (v.Estado = 1 OR v.Estado IS NULL) 
                          AND v.NumeroFactura NOT LIKE 'ANULADA-%' 
                          AND ISNULL(v.DescuentoUSD, 0) > 0 
                          ${filtroSesion}
                        ORDER BY v.${fc} ASC
                    `, params);
                }
            } catch (errTV) {
                console.warn("No se pudo obtener resumen de descuentos en cuadre:", errTV);
            }

            // Calcular desglose neto por forma de pago y moneda (Cobrado - Vuelto)
            const netoMap = new Map<string, any>();
            for (const r of resumen) {
                const key = `${r.FormaPago}_${r.Moneda}`;
                const monto = parseFloat(r.TotalMontoMoneda) || 0;
                const montoUSD = parseFloat(r.TotalMontoUSD) || 0;
                const esVuelto = r.EsVuelto === 1 || r.EsVuelto === true;

                if (!netoMap.has(key)) {
                    netoMap.set(key, {
                        formaPago: r.FormaPago,
                        moneda: r.Moneda,
                        totalCobrado: 0,
                        totalVuelto: 0,
                        montoNeto: 0,
                        montoNetoUSD: 0,
                        lineas: 0
                    });
                }
                const item = netoMap.get(key);
                item.lineas += Number(r.Lineas) || 0;
                if (esVuelto) {
                    item.totalVuelto += monto;
                    item.montoNeto -= monto;
                    item.montoNetoUSD -= montoUSD;
                } else {
                    item.totalCobrado += monto;
                    item.montoNeto += monto;
                    item.montoNetoUSD += montoUSD;
                }
            }
            const netoPorForma = Array.from(netoMap.values())
                .filter(item => Math.abs(item.totalCobrado) > 0.0001 || Math.abs(item.totalVuelto) > 0.0001 || Math.abs(item.montoNeto) > 0.0001)
                .map(item => ({
                    ...item,
                    totalCobrado: Number(item.totalCobrado.toFixed(4)),
                    totalVuelto: Number(item.totalVuelto.toFixed(4)),
                    montoNeto: Number(item.montoNeto.toFixed(4)),
                    montoNetoUSD: Number(item.montoNetoUSD.toFixed(4)),
                }));

            let sesionInfo: any = null;
            if (sesionCajaId) {
                const sRows = await AppDataSource.query(
                    `SELECT s.*, 
                            u.Usuario, u.NombreCompleto AS CajeroNombre,
                            auditor.Usuario AS AuditorUsuario, auditor.NombreCompleto AS AuditorNombre
                     FROM SesionesCaja s 
                     LEFT JOIN Usuarios u ON u.Id = s.UsuarioId 
                     LEFT JOIN Usuarios auditor ON auditor.Id = s.AuditadoPorUsuarioId
                     WHERE s.Id = @0`,
                    [sesionCajaId]
                );
                if (sRows && sRows.length > 0) {
                    sesionInfo = sRows[0];
                    if (sesionInfo.DetalleCierre && typeof sesionInfo.DetalleCierre === 'string') {
                        try {
                            sesionInfo.DetalleCierre = JSON.parse(sesionInfo.DetalleCierre);
                        } catch {}
                    }
                    if (sesionInfo.DetalleAuditoria && typeof sesionInfo.DetalleAuditoria === 'string') {
                        try {
                            sesionInfo.DetalleAuditoria = JSON.parse(sesionInfo.DetalleAuditoria);
                        } catch {}
                    }
                }
            }

            // Consultar sesiones de caja existentes en el rango de fechas para selección rápida
            let sesionesEnRango: any[] = [];
            try {
                if (desde && hasta) {
                    sesionesEnRango = await AppDataSource.query(
                        `SELECT s.Id, s.FechaApertura, s.FechaCierre, s.Estado, s.MontoInicial, s.MontoFinal,
                                s.EstadoAuditoria, s.ObservacionesSupervisor, s.MontoRecibidoFisico, s.FechaAuditoria,
                                u.Usuario, u.NombreCompleto AS CajeroNombre,
                                auditor.Usuario AS AuditorUsuario, auditor.NombreCompleto AS AuditorNombre
                         FROM SesionesCaja s
                         LEFT JOIN Usuarios u ON u.Id = s.UsuarioId
                         LEFT JOIN Usuarios auditor ON auditor.Id = s.AuditadoPorUsuarioId
                         WHERE (CAST(s.FechaApertura AS DATE) >= @0 AND CAST(s.FechaApertura AS DATE) <= @1)
                            OR (s.FechaCierre IS NOT NULL AND CAST(s.FechaCierre AS DATE) >= @0 AND CAST(s.FechaCierre AS DATE) <= @1)
                         ORDER BY s.Id DESC`,
                        [desde, hasta]
                    );
                } else {
                    sesionesEnRango = await AppDataSource.query(
                        `SELECT TOP 20 s.Id, s.FechaApertura, s.FechaCierre, s.Estado, s.MontoInicial, s.MontoFinal,
                                s.EstadoAuditoria, s.ObservacionesSupervisor, s.MontoRecibidoFisico, s.FechaAuditoria,
                                u.Usuario, u.NombreCompleto AS CajeroNombre,
                                auditor.Usuario AS AuditorUsuario, auditor.NombreCompleto AS AuditorNombre
                         FROM SesionesCaja s
                         LEFT JOIN Usuarios u ON u.Id = s.UsuarioId
                         LEFT JOIN Usuarios auditor ON auditor.Id = s.AuditadoPorUsuarioId
                         ORDER BY s.Id DESC`
                    );
                }
            } catch (errSes: any) {
                console.error("Error al obtener sesiones en rango:", errSes?.message);
            }

            res.json({ 
                resumen, 
                detalle, 
                netoPorForma, 
                totalesVenta,
                ventasConDescuento,
                sesion: sesionInfo, 
                sesionesEnRango,
                desde, 
                hasta, 
                sesionCajaId 
            });
        } catch (e: any) {
            console.error("getCuadreCaja:", e?.message || e);
            res.status(500).json({ mensaje: "Error al obtener cuadre de caja.", error: e?.message });
        }
    };


    static getSiguienteCorrelativo = async (req: Request, res: Response) => {
        try {
            const resultado = await AppDataSource.query(`
                SELECT TOP 1 NumeroFactura 
                FROM Ventas
                WHERE NumeroFactura LIKE 'COT-%' 
                ORDER BY Id DESC
            `);

            let siguienteNum = 1;

            if (resultado && resultado.length > 0) {
                const ultimoCorrelativo = resultado[0].NumeroFactura;
                const ultimoNumero = parseInt(ultimoCorrelativo.split("-")[1]);
                siguienteNum = isNaN(ultimoNumero) ? 1 : ultimoNumero + 1;
            }

            const correlativoFinal = `COT-${siguienteNum.toString().padStart(6, "0")}`;
            res.json({ correlativo: correlativoFinal });
        } catch (error) {
            res.status(500).json({ mensaje: "Error al generar correlativo" });
        }
    }


    static getHistorial = async (req: Request, res: Response) => {
        try {
            const historial = await AppDataSource.query(`
                    SELECT TOP 100
                        v.Id, 
                        v.NumeroFactura, 
                        v.Fecha, 
                        v.Total,
                        v.TotalUSD,
                        v.TasaCOP,
                        c.Nombre as ClienteNombre,
                        c.Cedula_Rif as ClienteDocumento
                    FROM Ventas v
                    LEFT JOIN Clientes c ON v.ClienteId = c.Id
                    ORDER BY v.Fecha DESC
                `);
            res.json(historial);
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    };

    static getDetalle = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const detalle = await AppDataSource.query(`
                    SELECT 
                        vd.Cantidad,
                        vd.PrecioUnitario,
                        (vd.Cantidad * vd.PrecioUnitario) as Subtotal,
                        vd.OfertaId,
                        vd.PrecioOriginal,
                        vd.DescuentoOferta,
                        a.Codigo,
                        a.Nombre as ArticuloNombre
                    FROM VentasDetalle vd
                    INNER JOIN Articulos a ON vd.ArticuloId = a.Id
                    WHERE vd.VentaId = @0
                `, [id]);

            let pagos: any[] = [];
            try {
                pagos = await AppDataSource.query(`
                    SELECT FormaPago, Moneda, Monto, MontoUSD, EsVuelto
                    FROM VentasPagos
                    WHERE VentaId = @0
                    ORDER BY EsVuelto ASC, Id ASC
                `, [id]);
            } catch (errPagos) {
                // Si la tabla no existiera
            }

            let ventaCabecera = null;
            try {
                const vRows = await AppDataSource.query(`
                    SELECT 
                        v.Id, 
                        v.NumeroFactura, 
                        v.Fecha, 
                        v.SubTotal,
                        v.Total, 
                        v.TotalUSD, 
                        v.DescuentoPorcentaje,
                        v.DescuentoUSD,
                        v.AdminAutorizoId,
                        uAdmin.Usuario as AdminAutorizoUsuario,
                        uAdmin.Usuario as AdminAutorizoNombre,
                        v.TasaCOP, 
                        v.TasaVES, 
                        v.TasaBRL,
                        c.Nombre as ClienteNombre,
                        c.Cedula_Rif as ClienteCedula,
                        c.Telefono as ClienteTelefono,
                        c.Direccion as ClienteDireccion
                    FROM Ventas v
                    LEFT JOIN Clientes c ON v.ClienteId = c.Id
                    LEFT JOIN Usuarios uAdmin ON v.AdminAutorizoId = uAdmin.Id
                    WHERE v.Id = @0
                `, [id]);
                if (vRows && vRows.length > 0) ventaCabecera = vRows[0];
            } catch (errV) {}

            res.json({
                items: detalle || [],
                pagos: pagos || [],
                venta: ventaCabecera,
            });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    };

    static anular = async (req: Request, res: Response) => {
        const { id } = req.params;

        try {
            // 1. Verificación de roles y permisos del usuario autenticado
            const user = (req as any).user;
            const userRoles: string[] = Array.isArray(user?.roles)
                ? user.roles.map((r: string) => String(r).toUpperCase())
                : [];
            const userPermisos: string[] = Array.isArray(user?.permisos)
                ? user.permisos.map((p: string) => String(p).toUpperCase())
                : [];
            const esAdmin = userRoles.includes("ADMIN") || userPermisos.includes("ADMIN_CONFIG");

            let adminAutorizador: { Id: number; Usuario: string } | null = null;

            // Si el usuario NO es administrador (perfil cajero u otro), requiere autorización de administrador mediante clave
            if (!esAdmin) {
                const adminClave = String(req.body?.adminPassword || req.body?.claveAdmin || "").trim();
                const adminUserNombre = String(req.body?.adminUsuario || req.body?.usuarioAdmin || "").trim();

                if (!adminClave) {
                    return res.status(403).json({
                        mensaje: "Un usuario con perfil de cajero no puede realizar devoluciones sin autorización de un administrador mediante clave.",
                        requiereAutorizacionAdmin: true,
                    });
                }

                if (adminUserNombre) {
                    const adminRows = await AppDataSource.query(`
                        SELECT DISTINCT u.Id, u.Usuario, u.PasswordHash
                        FROM Usuarios u
                        INNER JOIN UsuariosRoles ur ON ur.UsuarioId = u.Id
                        INNER JOIN Roles r ON r.Id = ur.RolId
                        WHERE u.Activo = 1 
                          AND LOWER(u.Usuario) = LOWER(@0)
                          AND (r.Nombre = 'ADMIN' OR EXISTS (
                              SELECT 1 FROM RolesPermisos rp 
                              INNER JOIN Permisos p ON p.Id = rp.PermisoId 
                              WHERE rp.RolId = r.Id AND p.Codigo = 'ADMIN_CONFIG'
                          ))
                    `, [adminUserNombre]);

                    if (adminRows && adminRows.length > 0) {
                        const ok = await bcrypt.compare(adminClave, adminRows[0].PasswordHash);
                        if (ok) {
                            adminAutorizador = { Id: adminRows[0].Id, Usuario: adminRows[0].Usuario };
                        }
                    }
                } else {
                    const todosAdmins = await AppDataSource.query(`
                        SELECT DISTINCT u.Id, u.Usuario, u.PasswordHash
                        FROM Usuarios u
                        INNER JOIN UsuariosRoles ur ON ur.UsuarioId = u.Id
                        INNER JOIN Roles r ON r.Id = ur.RolId
                        WHERE u.Activo = 1 
                          AND (r.Nombre = 'ADMIN' OR EXISTS (
                              SELECT 1 FROM RolesPermisos rp 
                              INNER JOIN Permisos p ON p.Id = rp.PermisoId 
                              WHERE rp.RolId = r.Id AND p.Codigo = 'ADMIN_CONFIG'
                          ))
                    `);

                    for (const adm of todosAdmins || []) {
                        const ok = await bcrypt.compare(adminClave, adm.PasswordHash);
                        if (ok) {
                            adminAutorizador = { Id: adm.Id, Usuario: adm.Usuario };
                            break;
                        }
                    }
                }

                if (!adminAutorizador) {
                    await logAuditoria({
                        req,
                        modulo: "VENTAS",
                        accion: "DEVOLUCION_DENEGADA_CLAVE_ADMIN",
                        entidad: "Ventas",
                        entidadId: Number(id),
                        estado: "ERROR",
                        httpStatus: 401,
                        errorMensaje: "Clave de administrador incorrecta al intentar autorizar devolución de venta",
                        payload: { adminUsuarioIntentado: adminUserNombre || null },
                    });
                    return res.status(401).json({
                        mensaje: "Clave de administrador incorrecta. Autorización denegada para la devolución.",
                        requiereAutorizacionAdmin: true,
                    });
                }
            }

            const ventas = await AppDataSource.query(
                `SELECT Id, NumeroFactura FROM Ventas WHERE Id = @0`,
                [id]
            );

            if (!ventas || ventas.length === 0) {
                return res.status(404).json({ mensaje: "Venta no encontrada." });
            }

            const venta = ventas[0];
            if (venta.NumeroFactura && venta.NumeroFactura.startsWith("ANULADA-")) {
                return res.status(400).json({ mensaje: "Esta venta ya se encuentra anulada / devuelta." });
            }

            const items = await AppDataSource.query(
                `SELECT vd.ArticuloId, vd.Cantidad, a.Nombre as ArticuloNombre, a.Codigo
                 FROM VentasDetalle vd
                 INNER JOIN Articulos a ON vd.ArticuloId = a.Id
                 WHERE vd.VentaId = @0`,
                [id]
            );

            if (!items || items.length === 0) {
                return res.status(400).json({ mensaje: "La venta no contiene artículos para devolver." });
            }

            const queryRunner = AppDataSource.createQueryRunner();
            await queryRunner.connect();
            await queryRunner.startTransaction();

            try {
                for (const item of items) {
                    const cant = Number(item.Cantidad);
                    const almacenId = 4;
                    const stockRow = await queryRunner.query(
                        `SELECT TOP 1 Existencia FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1`,
                        [item.ArticuloId, almacenId]
                    );

                    if (stockRow && stockRow.length > 0) {
                        await queryRunner.query(
                            `UPDATE Stock SET Existencia = Existencia + @0 WHERE ArticuloId = @1 AND AlmacenId = @2`,
                            [cant, item.ArticuloId, almacenId]
                        );
                    } else {
                        await queryRunner.query(
                            `INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, @2)`,
                            [item.ArticuloId, almacenId, cant]
                        );
                    }
                }

                const nuevoNumero = `ANULADA-${venta.NumeroFactura}`;
                await queryRunner.query(
                    `UPDATE Ventas SET NumeroFactura = @0, Estado = 0, FechaAnulacion = GETDATE() WHERE Id = @1`,
                    [nuevoNumero, id]
                );

                await queryRunner.commitTransaction();

                await logAuditoria({
                    req,
                    modulo: "VENTAS",
                    accion: "ANULAR_VENTA",
                    entidad: "Ventas",
                    entidadId: Number(id),
                    estado: "OK",
                    httpStatus: 200,
                    payload: {
                        originalNumeroFactura: venta.NumeroFactura,
                        nuevoNumeroFactura: nuevoNumero,
                        autorizadoPorAdmin: adminAutorizador ? adminAutorizador.Usuario : null,
                        esAdminDirecto: esAdmin,
                    },
                });

                return res.json({
                    mensaje: adminAutorizador
                        ? `Devolución de venta procesada y autorizada correctamente por el administrador (${adminAutorizador.Usuario}).`
                        : "Devolución de venta procesada correctamente.",
                    autorizadoPor: adminAutorizador?.Usuario || null,
                });
            } catch (err: any) {
                await queryRunner.rollbackTransaction();
                throw err;
            } finally {
                await queryRunner.release();
            }
        } catch (error: any) {
            console.error("Error al anular venta:", error.message);
            await logAuditoria({
                req,
                modulo: "VENTAS",
                accion: "ANULAR_VENTA",
                entidad: "Ventas",
                entidadId: Number(id),
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al anular venta",
            });
            return res.status(500).json({ mensaje: "Error al procesar la devolución de la venta.", error: error.message });
        }
    };

}