import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { logAuditoria } from "../audit/auditLogger";

export class VentaSuspendidaController {
    static listar = async (_req: Request, res: Response) => {
        try {
            const rows = await AppDataSource.query(`
                SELECT
                    Id,
                    Codigo,
                    UsuarioId,
                    UsuarioNombre,
                    ClienteId,
                    ClienteNombre,
                    ClienteCedula,
                    ClienteTelefono,
                    ClienteDireccion,
                    Nota,
                    ItemsJson,
                    PagosJson,
                    CAST(DescuentoPorcentaje AS FLOAT) AS DescuentoPorcentaje,
                    CAST(DescuentoUSD AS FLOAT) AS DescuentoUSD,
                    CAST(TotalUSD AS FLOAT) AS TotalUSD,
                    Estado,
                    FechaCreacion,
                    FechaActualizacion
                FROM VentasSuspendidas
                WHERE Estado = 'ACTIVA'
                ORDER BY FechaActualizacion DESC
            `);

            const formatted = (rows || []).map((r: any) => {
                let items: any[] = [];
                let pagos: any[] = [];
                try { items = JSON.parse(r.ItemsJson || "[]"); } catch {}
                try { pagos = JSON.parse(r.PagosJson || "[]"); } catch {}
                return {
                    ...r,
                    items,
                    pagos,
                    totalItems: Array.isArray(items) ? items.length : 0,
                    totalUnidades: Array.isArray(items) ? items.reduce((acc, it) => acc + Number(it.Cantidad || 0), 0) : 0,
                };
            });

            return res.json(formatted);
        } catch (error: any) {
            console.error("Error listando ventas suspendidas:", error?.message);
            return res.status(500).json({ mensaje: "Error al listar ventas suspendidas", error: error?.message });
        }
    };

    static guardar = async (req: Request, res: Response) => {
        try {
            const {
                id,
                cliente,
                nota,
                items,
                pagos,
                descuentoPorcentaje = 0,
                descuentoUSD = 0,
                totalUSD = 0,
            } = req.body;

            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ mensaje: "Debe tener al menos un artículo para suspender o guardar la cotización." });
            }

            const user = (req as any).user;
            const usuarioId = user?.userId || user?.id || null;
            const usuarioNombre = user?.nombreCompleto || user?.usuario || "Cajero";

            const itemsStr = JSON.stringify(items);
            const pagosStr = JSON.stringify(Array.isArray(pagos) ? pagos : []);
            const clienteId = cliente?.Id ? Number(cliente.Id) : 1;
            const clienteNombre = String(cliente?.Nombre || "").trim() || "CLIENTE GENERAL";
            const clienteCedula = String(cliente?.Cedula || "").trim();
            const clienteTelefono = String(cliente?.Telefono || "").trim();
            const clienteDireccion = String(cliente?.Sector || cliente?.Direccion || "").trim();
            const notaFinal = String(nota || "").trim();

            if (id && Number(id) > 0) {
                await AppDataSource.query(
                    `UPDATE VentasSuspendidas
                     SET ClienteId = @0, ClienteNombre = @1, ClienteCedula = @2,
                         ClienteTelefono = @3, ClienteDireccion = @4, Nota = @5,
                         ItemsJson = @6, PagosJson = @7, DescuentoPorcentaje = @8,
                         DescuentoUSD = @9, TotalUSD = @10, FechaActualizacion = GETDATE()
                     WHERE Id = @11 AND Estado = 'ACTIVA'`,
                    [
                        clienteId,
                        clienteNombre,
                        clienteCedula,
                        clienteTelefono,
                        clienteDireccion,
                        notaFinal || null,
                        itemsStr,
                        pagosStr,
                        Number(descuentoPorcentaje) || 0,
                        Number(descuentoUSD) || 0,
                        Number(totalUSD) || 0,
                        Number(id),
                    ]
                );

                return res.json({ Id: Number(id), mensaje: "Venta en espera actualizada correctamente." });
            }

            const now = new Date();
            const pad = (n: number) => String(n).padStart(2, "0");
            const codigo = `SUSP-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

            const inserted = await AppDataSource.query(
                `INSERT INTO VentasSuspendidas (
                    Codigo, UsuarioId, UsuarioNombre, ClienteId, ClienteNombre, ClienteCedula,
                    ClienteTelefono, ClienteDireccion, Nota, ItemsJson, PagosJson,
                    DescuentoPorcentaje, DescuentoUSD, TotalUSD, Estado
                )
                OUTPUT INSERTED.Id, INSERTED.Codigo, INSERTED.FechaCreacion
                VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, 'ACTIVA')`,
                [
                    codigo,
                    usuarioId,
                    usuarioNombre,
                    clienteId,
                    clienteNombre,
                    clienteCedula,
                    clienteTelefono,
                    clienteDireccion,
                    notaFinal || null,
                    itemsStr,
                    pagosStr,
                    Number(descuentoPorcentaje) || 0,
                    Number(descuentoUSD) || 0,
                    Number(totalUSD) || 0,
                ]
            );

            await logAuditoria({
                req,
                modulo: "VENTAS",
                accion: "SUSPENDER_VENTA",
                entidad: "VentasSuspendidas",
                entidadId: inserted[0]?.Id,
                estado: "OK",
                httpStatus: 201,
                payload: { codigo, clienteNombre, nota: notaFinal, totalUSD, itemsCount: items.length },
            });

            return res.status(201).json({
                Id: inserted[0]?.Id,
                Codigo: inserted[0]?.Codigo,
                mensaje: `Venta guardada en espera (${inserted[0]?.Codigo}).`,
            });
        } catch (error: any) {
            console.error("Error guardando venta suspendida:", error?.message);
            return res.status(500).json({ mensaje: "Error al suspender la venta", error: error?.message });
        }
    };

    static retomar = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!id) return res.status(400).json({ mensaje: "ID inválido" });

            const rows = await AppDataSource.query(
                `SELECT TOP 1 * FROM VentasSuspendidas WHERE Id = @0 AND Estado = 'ACTIVA'`,
                [id]
            );
            if (!rows || rows.length === 0) {
                return res.status(404).json({ mensaje: "La venta suspendida no existe o ya fue procesada." });
            }

            const reg = rows[0];
            let items: any[] = [];
            let pagos: any[] = [];
            try { items = JSON.parse(reg.ItemsJson || "[]"); } catch {}
            try { pagos = JSON.parse(reg.PagosJson || "[]"); } catch {}

            // Enriquecer con stock y precio actual para avisar al cajero si hubo cambios mientras estuvo en espera
            const alertas: string[] = [];
            const itemsValidados: any[] = [];

            for (const it of items) {
                const artId = Number(it.ArticuloId);
                const artRows = await AppDataSource.query(
                    `SELECT a.Id, a.Nombre, a.PrecioVentaUSD, a.PrecioVenta, ISNULL(a.Activo, 1) AS Activo,
                            ISNULL((SELECT SUM(Existencia) FROM Stock WHERE ArticuloId = a.Id), 0) AS Existencia
                     FROM Articulos a WHERE a.Id = @0`,
                    [artId]
                );

                if (!artRows || artRows.length === 0) {
                    alertas.push(`"${it.Nombre}" ya no existe en el catálogo.`);
                    continue;
                }

                const art = artRows[0];
                const stockActual = Number(art.Existencia || 0);
                const esPreparado = String(it.TipoArticulo || "").toUpperCase() === "PREPARADO";

                if (!esPreparado && Number(it.Cantidad) > stockActual) {
                    alertas.push(`"${art.Nombre}": stock actual es ${stockActual} (en cotización había ${it.Cantidad}).`);
                }

                itemsValidados.push({
                    ...it,
                    StockActual: stockActual,
                    ActivoActual: Boolean(art.Activo),
                });
            }

            return res.json({
                Id: reg.Id,
                Codigo: reg.Codigo,
                Nota: reg.Nota || "",
                cliente: {
                    Id: reg.ClienteId || 1,
                    Nombre: reg.ClienteNombre === "CLIENTE GENERAL" ? "" : (reg.ClienteNombre || ""),
                    Cedula: reg.ClienteCedula || "",
                    Telefono: reg.ClienteTelefono || "",
                    Sector: reg.ClienteDireccion || "",
                },
                items: itemsValidados,
                pagos,
                descuentoPorcentaje: Number(reg.DescuentoPorcentaje || 0),
                descuentoUSD: Number(reg.DescuentoUSD || 0),
                alertas,
            });
        } catch (error: any) {
            console.error("Error retomando venta suspendida:", error?.message);
            return res.status(500).json({ mensaje: "Error al retomar venta suspendida", error: error?.message });
        }
    };

    static marcarProcesada = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!id) return res.status(400).json({ mensaje: "ID inválido" });
            await AppDataSource.query(
                `UPDATE VentasSuspendidas SET Estado = 'PROCESADA', FechaActualizacion = GETDATE() WHERE Id = @0`,
                [id]
            );
            return res.json({ mensaje: "Venta suspendida marcada como procesada." });
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error actualizando estado", error: error?.message });
        }
    };

    static eliminar = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!id) return res.status(400).json({ mensaje: "ID inválido" });

            await AppDataSource.query(
                `UPDATE VentasSuspendidas SET Estado = 'DESCARTADA', FechaActualizacion = GETDATE() WHERE Id = @0`,
                [id]
            );

            await logAuditoria({
                req,
                modulo: "VENTAS",
                accion: "DESCARTAR_VENTA_SUSPENDIDA",
                entidad: "VentasSuspendidas",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
            });

            return res.json({ mensaje: "Venta en espera descartada." });
        } catch (error: any) {
            console.error("Error descartando venta suspendida:", error?.message);
            return res.status(500).json({ mensaje: "Error al descartar venta suspendida", error: error?.message });
        }
    };
}
