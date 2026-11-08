import { Request, Response } from "express";
import bcrypt from "bcrypt";
import { AppDataSource, loadDbConfig, testDbConnection, reconnectDataSource, DbConfig } from "../data-source";
import { Usuario } from "../entities/Usuario";
import { Rol } from "../entities/Rol";
import { logAuditoria } from "../audit/auditLogger";
import { sincronizarTasaBCVSistema } from "../services/bcvService";
import { NotificacionService } from "../services/NotificacionService";

export async function registrarCambioTasa({
    moneda,
    tasaNueva,
    tasaAnterior,
    usuarioId,
    usuario,
    origen = 'SISTEMA',
    notas,
}: {
    moneda: string;
    tasaNueva: number;
    tasaAnterior?: number;
    usuarioId?: number | null;
    usuario?: string | null;
    origen?: string;
    notas?: string | null;
}) {
    if (!Number.isFinite(tasaNueva) || !(tasaNueva > 0)) return;

    let prev = tasaAnterior;
    if (prev === undefined) {
        const lastRow = await AppDataSource.query(
            `SELECT TOP 1 Tasa FROM HistorialTasasCambio WHERE Moneda = @0 ORDER BY Fecha DESC, Id DESC`,
            [moneda]
        );
        if (lastRow && lastRow.length > 0) {
            prev = Number(lastRow[0].Tasa);
        }
    }

    if (prev === undefined || Math.abs(prev - tasaNueva) > 0.000001) {
        await AppDataSource.query(
            `INSERT INTO HistorialTasasCambio (Fecha, Moneda, Tasa, TasaAnterior, UsuarioId, Usuario, Origen, Notas)
             VALUES (GETDATE(), @0, @1, @2, @3, @4, @5, @6)`,
            [moneda, tasaNueva, prev ?? null, usuarioId ?? null, usuario ?? null, origen, notas ?? null]
        );
    }
}

export async function actualizarTasasSistema({
    tasaVES,
    tasaCOP,
    tasaBRL,
    usuarioId,
    usuario,
    origen = 'MANUAL',
    notas,
}: {
    tasaVES?: number;
    tasaCOP?: number;
    tasaBRL?: number;
    usuarioId?: number | null;
    usuario?: string | null;
    origen?: string;
    notas?: string | null;
}) {
    const upsert = async (clave: string, valor: string, desc: string) => {
        await AppDataSource.query(`
            IF EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = @0)
                UPDATE ConfiguracionSistema SET Valor = @1, FechaActualizacion = GETDATE() WHERE Clave = @0
            ELSE
                INSERT INTO ConfiguracionSistema (Clave, Valor, Descripcion) VALUES (@0, @1, @2)
        `, [clave, valor, desc]);
    };

    if (tasaVES !== undefined && Number.isFinite(tasaVES) && tasaVES > 0) {
        await registrarCambioTasa({ moneda: 'VES', tasaNueva: tasaVES, usuarioId, usuario, origen, notas });
        await upsert('TASA_VES', String(tasaVES), 'Tasa de cambio Bolívares (VES) por 1 USD');
    }
    if (tasaCOP !== undefined && Number.isFinite(tasaCOP) && tasaCOP > 0) {
        await registrarCambioTasa({ moneda: 'COP', tasaNueva: tasaCOP, usuarioId, usuario, origen, notas });
        await upsert('TASA_COP', String(tasaCOP), 'Tasa de cambio Pesos Colombianos (COP) por 1 USD');
    }
    if (tasaBRL !== undefined && Number.isFinite(tasaBRL) && tasaBRL > 0) {
        await registrarCambioTasa({ moneda: 'BRL', tasaNueva: tasaBRL, usuarioId, usuario, origen, notas });
        await upsert('TASA_BRL', String(tasaBRL), 'Tasa de cambio Reales (BRL) por 1 USD');
    }
}

export class ConfigController {
    static getRoles = async (_req: Request, res: Response) => {
        try {
            const roles = await AppDataSource.getRepository(Rol).find({ where: { Activo: true } });
            return res.json(roles.map((r) => ({ id: r.Id, nombre: r.Nombre })));
        } catch (error: any) {
            console.error("Error al obtener roles:", error);
            return res.status(500).json({ mensaje: "Error al obtener roles", error: error?.message });
        }
    };

    static getUsuarios = async (_req: Request, res: Response) => {
        try {
            // Consulta compatible con todas las versiones de SQL Server (evitando STRING_AGG)
            const usuarios = await AppDataSource.query(`
                SELECT u.Id, u.Usuario, u.Activo
                FROM Usuarios u
                ORDER BY u.Id DESC
            `);

            const usuariosRoles = await AppDataSource.query(`
                SELECT ur.UsuarioId, r.Id AS RolId, r.Nombre AS RolNombre
                FROM UsuariosRoles ur
                INNER JOIN Roles r ON r.Id = ur.RolId
            `);

            const rolesByUser: Record<number, { names: string[]; ids: number[] }> = {};
            for (const ur of (usuariosRoles || [])) {
                if (!rolesByUser[ur.UsuarioId]) {
                    rolesByUser[ur.UsuarioId] = { names: [], ids: [] };
                }
                rolesByUser[ur.UsuarioId].names.push(ur.RolNombre);
                rolesByUser[ur.UsuarioId].ids.push(ur.RolId);
            }

            const resultado = (usuarios || []).map((u: any) => ({
                Id: u.Id,
                Usuario: u.Usuario,
                Activo: Boolean(u.Activo),
                Roles: (rolesByUser[u.Id]?.names || []).join(','),
                RolesIds: (rolesByUser[u.Id]?.ids || []).join(','),
            }));

            return res.json(resultado);
        } catch (error: any) {
            console.error("Error al obtener usuarios:", error);
            return res.status(500).json({ mensaje: "Error al obtener usuarios", error: error?.message });
        }
    };

    static createUsuario = async (req: Request, res: Response) => {
        const usuario = String(req.body?.usuario || "").trim();
        const password = String(req.body?.password || "");
        const rolesIdsRaw = req.body?.rolesIds ?? req.body?.rolId;

        if (!usuario || !password) {
            return res.status(400).json({ mensaje: "usuario y password son obligatorios." });
        }
        if (password.length < 4) {
            return res.status(400).json({ mensaje: "La contraseña debe tener mínimo 4 caracteres." });
        }

        const rolesIds: number[] = Array.isArray(rolesIdsRaw)
            ? rolesIdsRaw.map((x: any) => Number(x)).filter((n: number) => Number.isFinite(n))
            : Number.isFinite(Number(rolesIdsRaw))
              ? [Number(rolesIdsRaw)]
              : [];

        if (rolesIds.length === 0) {
            return res.status(400).json({ mensaje: "Debe enviar rolId o rolesIds." });
        }

        const existing = await AppDataSource.getRepository(Usuario).findOne({ where: { Usuario: usuario } });
        if (existing) {
            return res.status(409).json({ mensaje: "El usuario ya existe." });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const userRepo = AppDataSource.getRepository(Usuario);
        const user = userRepo.create({ Usuario: usuario, PasswordHash: passwordHash, Activo: true });
        const saved = await userRepo.save(user);

        try {
            for (const rolId of rolesIds) {
                await AppDataSource.query(
                    `INSERT INTO UsuariosRoles(UsuarioId, RolId) VALUES (@0, @1)`,
                    [saved.Id, rolId]
                );
            }
        } catch (err: any) {
            // Si falla el join, deshacemos el usuario (mejor que dejarlo huérfano).
            await AppDataSource.query(`DELETE FROM Usuarios WHERE Id = @0`, [saved.Id]);
            await logAuditoria({
                req,
                modulo: "CONFIG",
                accion: "CREAR_USUARIO",
                entidad: "Usuarios",
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: err?.message || "Error al asignar roles",
                payload: { usuario, rolesIds },
            });
            return res.status(500).json({ mensaje: "Error al asignar roles", error: err?.message });
        }

        await logAuditoria({
            req,
            modulo: "CONFIG",
            accion: "CREAR_USUARIO",
            entidad: "Usuarios",
            entidadId: saved.Id,
            estado: "OK",
            httpStatus: 201,
            payload: { usuario, rolesIds },
        });
        return res.status(201).json({ mensaje: "Usuario creado correctamente", id: saved.Id });
    };

    static updateUsuario = async (req: Request, res: Response) => {
        const id = Number(req.params.id);
        if (!Number.isFinite(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID de usuario inválido." });
        }

        const userRepo = AppDataSource.getRepository(Usuario);
        const user = await userRepo.findOne({ where: { Id: id } });
        if (!user) {
            return res.status(404).json({ mensaje: "Usuario no encontrado." });
        }

        const nuevoUsuario = req.body?.usuario !== undefined ? String(req.body.usuario).trim() : undefined;
        const password = req.body?.password !== undefined ? String(req.body.password).trim() : undefined;
        const rolesIdsRaw = req.body?.rolesIds ?? req.body?.rolId;
        const activo = req.body?.activo !== undefined ? Boolean(req.body.activo) : undefined;

        // Validar nombre si fue enviado
        if (nuevoUsuario !== undefined) {
            if (!nuevoUsuario) {
                return res.status(400).json({ mensaje: "El nombre de usuario no puede estar vacío." });
            }
            const existing = await AppDataSource.query(
                `SELECT Id FROM Usuarios WHERE Usuario = @0 AND Id <> @1`,
                [nuevoUsuario, id]
            );
            if (existing && existing.length > 0) {
                return res.status(409).json({ mensaje: "Ya existe otro usuario con ese nombre." });
            }
            user.Usuario = nuevoUsuario;
        }

        // Validar y cambiar contraseña si fue enviada
        if (password) {
            if (password.length < 4) {
                return res.status(400).json({ mensaje: "La contraseña debe tener mínimo 4 caracteres." });
            }
            user.PasswordHash = await bcrypt.hash(password, 10);
        }

        if (activo !== undefined) {
            user.Activo = activo;
        }

        await userRepo.save(user);

        // Actualizar roles si fueron enviados
        if (rolesIdsRaw !== undefined) {
            const rolesIds: number[] = Array.isArray(rolesIdsRaw)
                ? rolesIdsRaw.map((x: any) => Number(x)).filter((n: number) => Number.isFinite(n))
                : Number.isFinite(Number(rolesIdsRaw))
                  ? [Number(rolesIdsRaw)]
                  : [];

            if (rolesIds.length > 0) {
                await AppDataSource.query(`DELETE FROM UsuariosRoles WHERE UsuarioId = @0`, [id]);
                for (const rId of rolesIds) {
                    await AppDataSource.query(
                        `INSERT INTO UsuariosRoles(UsuarioId, RolId) VALUES (@0, @1)`,
                        [id, rId]
                    );
                }
            }
        }

        await logAuditoria({
            req,
            modulo: "CONFIG",
            accion: "EDITAR_USUARIO",
            entidad: "Usuarios",
            entidadId: id,
            estado: "OK",
            httpStatus: 200,
            payload: {
                usuario: nuevoUsuario || user.Usuario,
                cambioPassword: Boolean(password),
                activo: activo !== undefined ? activo : user.Activo,
                rolesIds: rolesIdsRaw,
            },
        });

        return res.json({ mensaje: "Usuario actualizado correctamente." });
    };

    static getAuditoria = async (req: Request, res: Response) => {
        const desde = String(req.query.desde || "").slice(0, 10);
        const hasta = String(req.query.hasta || "").slice(0, 10);
        const usuarioId = Number(req.query.usuarioId || 0);
        const page = Math.max(1, Number(req.query.page || 1) || 1);
        const pageSizeRaw = Number(req.query.pageSize || 50) || 50;
        const pageSize = Math.min(200, Math.max(10, pageSizeRaw));

        const fechaRe = /^\d{4}-\d{2}-\d{2}$/;
        const useFechas = fechaRe.test(desde) && fechaRe.test(hasta) && desde <= hasta;

        let where = ` WHERE 1=1 `;
        const params: any[] = [];
        if (useFechas) {
            where += ` AND CAST(Fecha AS DATE) >= CAST(@${params.length} AS DATE)`;
            params.push(desde);
            where += ` AND CAST(Fecha AS DATE) <= CAST(@${params.length} AS DATE)`;
            params.push(hasta);
        }
        if (Number.isFinite(usuarioId) && usuarioId > 0) {
            where += ` AND UsuarioId = @${params.length}`;
            params.push(usuarioId);
        }

        const countSql = `SELECT COUNT(1) AS Total FROM AuditoriaAcciones ${where}`;
        const countRows = await AppDataSource.query(countSql, params);
        const total = Number(countRows?.[0]?.Total || 0);

        const offset = (page - 1) * pageSize;
        const dataSql = `
            SELECT
                Id, UsuarioId, Usuario, Modulo, Accion, Metodo, Ruta, Entidad, EntidadId,
                Estado, HttpStatus, ErrorMensaje, Fecha
            FROM AuditoriaAcciones
            ${where}
            ORDER BY Id DESC
            OFFSET @${params.length} ROWS
            FETCH NEXT @${params.length + 1} ROWS ONLY
        `;

        const rows = await AppDataSource.query(dataSql, [...params, offset, pageSize]);
        return res.json({ items: rows || [], total, page, pageSize });
    };


    static getMonedasConfig = async (_req: Request, res: Response) => {
        try {
            const rows = await AppDataSource.query(`SELECT Clave, Valor FROM ConfiguracionSistema`);
            const map: Record<string, string> = {};
            for (const r of rows || []) {
                map[r.Clave] = r.Valor;
            }

            const rawActivas = map['MONEDAS_ACTIVAS'] || 'USD,VES';
            const monedasActivas = rawActivas
                .split(',')
                .map((m: string) => m.trim().toUpperCase())
                .filter((m: string) => ['USD', 'COP', 'VES', 'BRL'].includes(m));

            let tasaVES = parseFloat(map['TASA_VES']);
            let tasaCOP = parseFloat(map['TASA_COP']);
            let tasaBRL = parseFloat(map['TASA_BRL']);

            // Si por alguna razón alguna tasa no está configurada, buscar la última en HistorialTasasCambio o Ventas
            if (!tasaVES || !(tasaVES > 0)) {
                const histVES = await AppDataSource.query(`SELECT TOP 1 Tasa FROM HistorialTasasCambio WHERE Moneda = 'VES' ORDER BY Fecha DESC, Id DESC`);
                if (histVES && histVES.length > 0) {
                    tasaVES = Number(histVES[0].Tasa);
                } else {
                    const ventaVES = await AppDataSource.query(`SELECT TOP 1 TasaVES FROM Ventas WHERE TasaVES > 0 ORDER BY Id DESC`);
                    if (ventaVES && ventaVES.length > 0) tasaVES = Number(ventaVES[0].TasaVES);
                }
            }
            if (!tasaCOP || !(tasaCOP > 0)) {
                const histCOP = await AppDataSource.query(`SELECT TOP 1 Tasa FROM HistorialTasasCambio WHERE Moneda = 'COP' ORDER BY Fecha DESC, Id DESC`);
                if (histCOP && histCOP.length > 0) tasaCOP = Number(histCOP[0].Tasa);
            }
            if (!tasaBRL || !(tasaBRL > 0)) {
                const histBRL = await AppDataSource.query(`SELECT TOP 1 Tasa FROM HistorialTasasCambio WHERE Moneda = 'BRL' ORDER BY Fecha DESC, Id DESC`);
                if (histBRL && histBRL.length > 0) tasaBRL = Number(histBRL[0].Tasa);
            }

            return res.json({
                monedaDefecto: map['MONEDA_DEFECTO'] || 'USD',
                monedaTicket: map['MONEDA_TICKET'] || 'AUTO',
                tasaCOP: tasaCOP || 4000,
                tasaVES: tasaVES || 820,
                tasaBRL: tasaBRL || 5.5,
                monedasActivas: monedasActivas.length > 0 ? monedasActivas : ['USD', 'VES'],
                autoActualizarBCV: map['AUTO_ACTUALIZAR_BCV'] !== '0',
                bcvUltimaActualizacion: map['BCV_ULTIMA_ACTUALIZACION'] || null,
                bcvUltimaTasa: map['BCV_ULTIMA_TASA'] ? Number(map['BCV_ULTIMA_TASA']) : null,
                bcvFechaOficial: map['BCV_FECHA_OFICIAL'] || null,
                formatoImpresion: map['FORMATO_IMPRESION'] === '58mm' ? '58mm' : '80mm',
            });
        } catch (error: any) {
            console.error('Error al obtener configuracion de monedas:', error.message);
            return res.status(500).json({ mensaje: 'Error al obtener configuracion de monedas', error: error.message });
        }
    };

    static updateMonedasConfig = async (req: Request, res: Response) => {
        const { monedaDefecto, tasaCOP, tasaVES, tasaBRL, recalcularPrecios, monedasActivas, autoActualizarBCV } = req.body;

        const validas = ['USD', 'COP', 'VES', 'BRL'];

        if (monedaDefecto && !validas.includes(monedaDefecto)) {
            return res.status(400).json({ mensaje: 'Moneda por defecto invalida. Debe ser USD, COP, VES o BRL.' });
        }

        let activasFinales: string[] | undefined = undefined;
        if (monedasActivas !== undefined) {
            if (!Array.isArray(monedasActivas)) {
                return res.status(400).json({ mensaje: 'monedasActivas debe ser un arreglo de monedas.' });
            }
            activasFinales = monedasActivas
                .map((m: any) => String(m).trim().toUpperCase())
                .filter((m: string) => validas.includes(m));

            if (activasFinales.length === 0) {
                return res.status(400).json({ mensaje: 'Debe haber al menos una moneda activa en el sistema.' });
            }

            if (monedaDefecto && !activasFinales.includes(monedaDefecto)) {
                return res.status(400).json({ mensaje: `La moneda por defecto (${monedaDefecto}) debe ser una de las monedas activas.` });
            }
        }

        const tCOP = parseFloat(tasaCOP);
        const tVES = parseFloat(tasaVES);
        const tBRL = parseFloat(tasaBRL);

        if (tasaCOP !== undefined && (!(tCOP > 0) || !Number.isFinite(tCOP))) {
            return res.status(400).json({ mensaje: 'Tasa COP debe ser mayor a cero.' });
        }
        if (tasaVES !== undefined && (!(tVES > 0) || !Number.isFinite(tVES))) {
            return res.status(400).json({ mensaje: 'Tasa VES debe ser mayor a cero.' });
        }
        if (tasaBRL !== undefined && (!(tBRL > 0) || !Number.isFinite(tBRL))) {
            return res.status(400).json({ mensaje: 'Tasa BRL debe ser mayor a cero.' });
        }

        try {
            const upsert = async (clave: string, valor: string, desc: string) => {
                await AppDataSource.query(`
                    IF EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = @0)
                        UPDATE ConfiguracionSistema SET Valor = @1, FechaActualizacion = GETDATE() WHERE Clave = @0
                    ELSE
                        INSERT INTO ConfiguracionSistema (Clave, Valor, Descripcion) VALUES (@0, @1, @2)
                `, [clave, valor, desc]);
            };

            if (monedaDefecto) {
                await upsert('MONEDA_DEFECTO', monedaDefecto, 'Moneda principal por defecto del sistema (USD, COP, VES, BRL)');
            }
            if (activasFinales !== undefined) {
                await upsert('MONEDAS_ACTIVAS', activasFinales.join(','), 'Monedas activas en el sistema (USD, VES, COP, BRL)');
            }
            if (autoActualizarBCV !== undefined) {
                await upsert('AUTO_ACTUALIZAR_BCV', autoActualizarBCV ? '1' : '0', 'Indica si el sistema actualiza automáticamente la tasa del BCV');
            }
            if (req.body.formatoImpresion !== undefined) {
                const fmt = req.body.formatoImpresion === '58mm' ? '58mm' : '80mm';
                await upsert('FORMATO_IMPRESION', fmt, 'Formato de impresion de tickets (80mm o 58mm)');
            }
            if (req.body.monedaTicket !== undefined) {
                const val = String(req.body.monedaTicket).trim().toUpperCase();
                const validasTicket = ['AUTO', 'USD', 'COP', 'VES', 'BRL'];
                if (validasTicket.includes(val)) {
                    await upsert('MONEDA_TICKET', val, 'Moneda por defecto que sale en la factura e impresion de tickets (AUTO, USD, COP, VES, BRL)');
                }
            }

            const userId = (req as any).user?.sub;
            const usuarioNombre = (req as any).user?.usuario;

            await actualizarTasasSistema({
                tasaVES: tVES,
                tasaCOP: tCOP,
                tasaBRL: tBRL,
                usuarioId: userId,
                usuario: usuarioNombre,
                origen: 'CONFIGURACION',
                notas: 'Actualizado desde panel de configuración',
            });

            if (recalcularPrecios) {
                const finalCOP = tCOP || 4000;
                const finalVES = tVES || 820;

                await AppDataSource.query(`
                    UPDATE Articulos
                    SET 
                        CostoCompraCOP = ISNULL(CostoCompraUSD, ISNULL(CostoCompra, 0)) * @0,
                        CostoCompraVES = ISNULL(CostoCompraUSD, ISNULL(CostoCompra, 0)) * @1,
                        PrecioVentaCOP = ISNULL(PrecioVentaUSD, ISNULL(PrecioVenta, 0)) * @0,
                        PrecioVentaVES = ISNULL(PrecioVentaUSD, ISNULL(PrecioVenta, 0)) * @1
                `, [finalCOP, finalVES]);
            }

            await logAuditoria({
                req,
                modulo: 'CONFIG',
                accion: 'ACTUALIZAR_MONEDAS',
                entidad: 'ConfiguracionSistema',
                estado: 'OK',
                httpStatus: 200,
                payload: { monedaDefecto, monedasActivas: activasFinales, tasaCOP: tCOP, tasaVES: tVES, tasaBRL: tBRL, recalcularPrecios, autoActualizarBCV },
            });

            return res.json({ mensaje: 'Configuración de monedas guardada correctamente.' });
        } catch (error: any) {
            console.error('Error al guardar configuracion de monedas:', error.message);
            await logAuditoria({
                req,
                modulo: 'CONFIG',
                accion: 'ACTUALIZAR_MONEDAS',
                entidad: 'ConfiguracionSistema',
                estado: 'ERROR',
                httpStatus: 500,
                errorMensaje: error?.message || 'Error al guardar configuracion',
            });
            return res.status(500).json({ mensaje: 'Error al guardar configuración de monedas', error: error.message });
        }
    };

    static actualizarTasas = async (req: Request, res: Response) => {
        try {
            const { tasas, origen, notas } = req.body;
            if (!tasas || typeof tasas !== 'object') {
                return res.status(400).json({ mensaje: 'Debe enviar un objeto tasas con las nuevas tasas.' });
            }

            const tVES = tasas.VES !== undefined ? parseFloat(tasas.VES) : undefined;
            const tCOP = tasas.COP !== undefined ? parseFloat(tasas.COP) : undefined;
            const tBRL = tasas.BRL !== undefined ? parseFloat(tasas.BRL) : undefined;

            if (tVES !== undefined && (!(tVES > 0) || !Number.isFinite(tVES))) {
                return res.status(400).json({ mensaje: 'Tasa VES inválida (debe ser > 0).' });
            }
            if (tCOP !== undefined && (!(tCOP > 0) || !Number.isFinite(tCOP))) {
                return res.status(400).json({ mensaje: 'Tasa COP inválida (debe ser > 0).' });
            }
            if (tBRL !== undefined && (!(tBRL > 0) || !Number.isFinite(tBRL))) {
                return res.status(400).json({ mensaje: 'Tasa BRL inválida (debe ser > 0).' });
            }

            const userId = (req as any).user?.sub;
            const usuarioNombre = (req as any).user?.usuario;

            await actualizarTasasSistema({
                tasaVES: tVES,
                tasaCOP: tCOP,
                tasaBRL: tBRL,
                usuarioId: userId,
                usuario: usuarioNombre,
                origen: origen || 'AJUSTE_RAPIDO',
                notas: notas || null,
            });

            await logAuditoria({
                req,
                modulo: 'CONFIG',
                accion: 'ACTUALIZAR_TASAS',
                entidad: 'HistorialTasasCambio',
                estado: 'OK',
                httpStatus: 200,
                payload: { tasas, origen, notas },
            });

            return res.json({
                mensaje: 'Tasas de cambio actualizadas correctamente.',
                tasas: {
                    VES: tVES,
                    COP: tCOP,
                    BRL: tBRL,
                },
            });
        } catch (error: any) {
            console.error('Error al actualizar tasas:', error.message);
            return res.status(500).json({ mensaje: 'Error al actualizar tasas', error: error.message });
        }
    };

    static sincronizarBCV = async (req: Request, res: Response) => {
        try {
            const userId = (req as any).user?.sub;
            const usuarioNombre = (req as any).user?.usuario;

            const resultado = await sincronizarTasaBCVSistema({
                usuarioId: userId,
                usuario: usuarioNombre,
                origen: 'BCV_MANUAL',
                forzar: true,
            });

            await logAuditoria({
                req,
                modulo: 'CONFIG',
                accion: 'SINCRONIZAR_BCV',
                entidad: 'ConfiguracionSistema',
                estado: 'OK',
                httpStatus: 200,
                payload: resultado,
            });

            return res.json({
                mensaje: resultado.mensaje,
                tasa: resultado.tasa,
                tasaAnterior: resultado.tasaAnterior,
                fechaActualizacion: resultado.fechaActualizacion,
                actualizada: resultado.actualizada,
            });
        } catch (error: any) {
            console.error('Error al sincronizar tasa BCV:', error.message);
            return res.status(500).json({ mensaje: 'Error al sincronizar con el BCV', error: error.message });
        }
    };

    static getHistorialTasas = async (req: Request, res: Response) => {
        try {
            const moneda = typeof req.query.moneda === 'string' ? req.query.moneda.trim().toUpperCase() : undefined;
            const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
            const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize || '20'), 10) || 20));
            const offset = (page - 1) * pageSize;

            const whereClauses: string[] = [];
            const params: any[] = [];
            let pIdx = 0;

            if (moneda && ['VES', 'COP', 'BRL'].includes(moneda)) {
                whereClauses.push(`Moneda = @${pIdx++}`);
                params.push(moneda);
            }

            const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

            const countSql = `SELECT COUNT(1) AS total FROM HistorialTasasCambio ${whereSql}`;
            const countRows = await AppDataSource.query(countSql, params);
            const total = parseInt(countRows?.[0]?.total || 0, 10);

            const dataSql = `
                SELECT Id, Fecha, Moneda, Tasa, TasaAnterior, UsuarioId, Usuario, Origen, Notas
                FROM HistorialTasasCambio
                ${whereSql}
                ORDER BY Fecha DESC, Id DESC
                OFFSET @${pIdx++} ROWS FETCH NEXT @${pIdx++} ROWS ONLY
            `;

            const rows = await AppDataSource.query(dataSql, [...params, offset, pageSize]);

            return res.json({
                items: rows || [],
                total,
                page,
                pageSize,
            });
        } catch (error: any) {
            console.error('Error al obtener historial de tasas:', error.message);
            return res.status(500).json({ mensaje: 'Error al obtener historial de tasas', error: error.message });
        }
    };

    static getImpresionConfig = async (_req: Request, res: Response) => {
        try {
            const rows = await AppDataSource.query(`SELECT Valor FROM ConfiguracionSistema WHERE Clave = 'FORMATO_IMPRESION'`);
            const formato = rows && rows.length > 0 && rows[0].Valor === '58mm' ? '58mm' : '80mm';
            return res.json({ formato });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    };

    static updateImpresionConfig = async (req: Request, res: Response) => {
        try {
            const { formato } = req.body;
            const fmt = formato === '58mm' ? '58mm' : '80mm';
            await AppDataSource.query(`
                IF EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = 'FORMATO_IMPRESION')
                    UPDATE ConfiguracionSistema SET Valor = @0, FechaActualizacion = GETDATE() WHERE Clave = 'FORMATO_IMPRESION'
                ELSE
                    INSERT INTO ConfiguracionSistema (Clave, Valor, Descripcion) VALUES ('FORMATO_IMPRESION', @0, 'Formato de impresion de tickets (80mm o 58mm)')
            `, [fmt]);

            await logAuditoria({
                req,
                modulo: 'CONFIGURACION',
                accion: 'ACTUALIZAR_FORMATO_IMPRESION',
                entidad: 'ConfiguracionSistema',
                payload: { formato: fmt },
            });

            return res.json({ mensaje: 'Formato de impresión actualizado con éxito', formato: fmt });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    };

    static getEmpresaConfig = async (_req: Request, res: Response) => {
        try {
            const rows = await AppDataSource.query(`
                SELECT Clave, Valor 
                FROM ConfiguracionSistema 
                WHERE Clave IN ('NOMBRE_TIENDA', 'SLOGAN_TIENDA', 'RIF_TIENDA', 'DIRECCION_TIENDA', 'TELEFONO_TIENDA', 'MENSAJE_TICKET')
            `);

            const map: Record<string, string> = {};
            for (const r of rows || []) map[r.Clave] = r.Valor;

            return res.json({
                nombreTienda: map['NOMBRE_TIENDA'] || 'VENTASSOFT',
                sloganTienda: map['SLOGAN_TIENDA'] || 'Punto de Venta',
                rifTienda: map['RIF_TIENDA'] || '',
                direccionTienda: map['DIRECCION_TIENDA'] || '',
                telefonoTienda: map['TELEFONO_TIENDA'] || '',
                mensajeTicket: map['MENSAJE_TICKET'] || '¡Gracias por su compra!',
            });
        } catch (error: any) {
            console.error('Error al obtener configuración de empresa:', error.message);
            return res.status(500).json({ mensaje: 'Error al obtener configuración de empresa', error: error.message });
        }
    };

    static verificarClaveDev = async (req: Request, res: Response) => {
        try {
            const claveEnviada = String(req.body?.clave || req.headers['x-dev-key'] || '').trim();
            const claveMaestra = String(process.env.DEV_MASTER_PIN || 'adminDev2026*').trim();

            if (!claveEnviada) {
                return res.status(400).json({ valido: false, mensaje: 'Debe ingresar la clave de desarrollador.' });
            }

            if (claveEnviada !== claveMaestra) {
                await logAuditoria({
                    req,
                    modulo: 'CONFIG',
                    accion: 'VERIFICAR_CLAVE_DEV',
                    entidad: 'ConfiguracionSistema',
                    estado: 'ERROR',
                    httpStatus: 403,
                    errorMensaje: 'Clave de desarrollador incorrecta',
                });
                return res.status(403).json({ valido: false, mensaje: 'Clave de desarrollador incorrecta.' });
            }

            await logAuditoria({
                req,
                modulo: 'CONFIG',
                accion: 'VERIFICAR_CLAVE_DEV',
                entidad: 'ConfiguracionSistema',
                estado: 'OK',
                httpStatus: 200,
            });

            return res.json({ valido: true, mensaje: 'Clave de desarrollador verificada con éxito.' });
        } catch (error: any) {
            return res.status(500).json({ valido: false, mensaje: 'Error al verificar clave', error: error.message });
        }
    };

    static updateEmpresaConfig = async (req: Request, res: Response) => {
        try {
            const claveEnviada = String(req.body?.claveDev || req.headers['x-dev-key'] || '').trim();
            const claveMaestra = String(process.env.DEV_MASTER_PIN || 'adminDev2026*').trim();

            if (claveEnviada !== claveMaestra) {
                await logAuditoria({
                    req,
                    modulo: 'CONFIG',
                    accion: 'ACTUALIZAR_EMPRESA',
                    entidad: 'ConfiguracionSistema',
                    estado: 'ERROR',
                    httpStatus: 403,
                    errorMensaje: 'Intento no autorizado sin clave de desarrollador válida',
                });
                return res.status(403).json({ mensaje: 'No autorizado. Se requiere la clave exclusiva de desarrollador para guardar estos cambios.' });
            }

            const { nombreTienda, sloganTienda, rifTienda, direccionTienda, telefonoTienda, mensajeTicket } = req.body;

            const upsert = async (clave: string, valor: string, desc: string) => {
                await AppDataSource.query(`
                    IF EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = @0)
                        UPDATE ConfiguracionSistema SET Valor = @1, FechaActualizacion = GETDATE() WHERE Clave = @0
                    ELSE
                        INSERT INTO ConfiguracionSistema (Clave, Valor, Descripcion) VALUES (@0, @1, @2)
                `, [clave, valor, desc]);
            };

            if (nombreTienda !== undefined) await upsert('NOMBRE_TIENDA', String(nombreTienda).trim(), 'Nombre comercial de la tienda o negocio');
            if (sloganTienda !== undefined) await upsert('SLOGAN_TIENDA', String(sloganTienda).trim(), 'Slogan o subtítulo del negocio');
            if (rifTienda !== undefined) await upsert('RIF_TIENDA', String(rifTienda).trim(), 'RIF o identificación fiscal del negocio');
            if (direccionTienda !== undefined) await upsert('DIRECCION_TIENDA', String(direccionTienda).trim(), 'Dirección fiscal o del local');
            if (telefonoTienda !== undefined) await upsert('TELEFONO_TIENDA', String(telefonoTienda).trim(), 'Teléfono de contacto del negocio');
            if (mensajeTicket !== undefined) await upsert('MENSAJE_TICKET', String(mensajeTicket).trim(), 'Mensaje de agradecimiento al pie del ticket');

            await logAuditoria({
                req,
                modulo: 'CONFIG',
                accion: 'ACTUALIZAR_EMPRESA',
                entidad: 'ConfiguracionSistema',
                estado: 'OK',
                httpStatus: 200,
                payload: { nombreTienda, sloganTienda, rifTienda, direccionTienda, telefonoTienda, mensajeTicket },
            });

            return res.json({ mensaje: 'Datos de la empresa actualizados correctamente.' });
        } catch (error: any) {
            console.error('Error al guardar configuración de empresa:', error.message);
            return res.status(500).json({ mensaje: 'Error al guardar configuración de empresa', error: error.message });
        }
    };

    static getNotificacionesConfig = async (_req: Request, res: Response) => {
        try {
            const config = await NotificacionService.getConfiguracion();
            return res.json({
                activo: config['NOTIFICACIONES_CIERRE_ACTIVO'] !== '0',
                gerenteEmail: config['GERENTE_EMAIL'] || '',
                gerenteWhatsapp: config['GERENTE_WHATSAPP'] || '',
                smtpHost: config['SMTP_HOST'] || '',
                smtpPort: config['SMTP_PORT'] || '587',
                smtpUser: config['SMTP_USER'] || '',
                smtpPass: config['SMTP_PASS'] ? '********' : '',
                smtpSecure: config['SMTP_SECURE'] === '1',
                smtpFromName: config['SMTP_FROM_NAME'] || 'VentasSoft Notificaciones',
                whatsappApiUrl: config['WHATSAPP_API_URL'] || '',
                whatsappApiToken: config['WHATSAPP_API_TOKEN'] || '',
            });
        } catch (error: any) {
            console.error('Error al obtener configuración de notificaciones:', error.message);
            return res.status(500).json({ mensaje: 'Error al obtener configuración de notificaciones', error: error.message });
        }
    };

    static updateNotificacionesConfig = async (req: Request, res: Response) => {
        try {
            const {
                activo,
                gerenteEmail,
                gerenteWhatsapp,
                smtpHost,
                smtpPort,
                smtpUser,
                smtpPass,
                smtpSecure,
                smtpFromName,
                whatsappApiUrl,
                whatsappApiToken,
            } = req.body;

            const upsert = async (clave: string, valor: string, desc: string) => {
                await AppDataSource.query(`
                    IF EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = @0)
                        UPDATE ConfiguracionSistema SET Valor = @1, FechaActualizacion = GETDATE() WHERE Clave = @0
                    ELSE
                        INSERT INTO ConfiguracionSistema (Clave, Valor, Descripcion) VALUES (@0, @1, @2)
                `, [clave, valor, desc]);
            };

            if (activo !== undefined) await upsert('NOTIFICACIONES_CIERRE_ACTIVO', activo ? '1' : '0', 'Habilitar notificaciones automáticas al cerrar caja');
            if (gerenteEmail !== undefined) await upsert('GERENTE_EMAIL', String(gerenteEmail).trim(), 'Correo electrónico de la gerente para reportes');
            if (gerenteWhatsapp !== undefined) await upsert('GERENTE_WHATSAPP', String(gerenteWhatsapp).trim(), 'Número de WhatsApp de la gerente con código país');
            if (smtpHost !== undefined) await upsert('SMTP_HOST', String(smtpHost).trim(), 'Servidor SMTP saliente');
            if (smtpPort !== undefined) await upsert('SMTP_PORT', String(smtpPort).trim(), 'Puerto del servidor SMTP');
            if (smtpUser !== undefined) await upsert('SMTP_USER', String(smtpUser).trim(), 'Usuario / correo de autenticación SMTP');
            if (smtpPass !== undefined && smtpPass !== '********') {
                await upsert('SMTP_PASS', String(smtpPass).trim(), 'Contraseña o clave de aplicación SMTP');
            }
            if (smtpSecure !== undefined) await upsert('SMTP_SECURE', smtpSecure ? '1' : '0', 'Usar conexión segura SSL/TLS directa (puerto 465)');
            if (smtpFromName !== undefined) await upsert('SMTP_FROM_NAME', String(smtpFromName).trim(), 'Nombre de remitente mostrado en correos');
            if (whatsappApiUrl !== undefined) await upsert('WHATSAPP_API_URL', String(whatsappApiUrl).trim(), 'URL del endpoint de la API de WhatsApp');
            if (whatsappApiToken !== undefined) await upsert('WHATSAPP_API_TOKEN', String(whatsappApiToken).trim(), 'Token de autorización para la API de WhatsApp');

            await logAuditoria({
                req,
                modulo: 'CONFIG',
                accion: 'ACTUALIZAR_NOTIFICACIONES',
                entidad: 'ConfiguracionSistema',
                estado: 'OK',
                httpStatus: 200,
                payload: {
                    activo,
                    gerenteEmail,
                    gerenteWhatsapp,
                    smtpHost,
                    smtpPort,
                    smtpUser,
                    smtpSecure,
                    smtpFromName,
                    whatsappApiUrl,
                },
            });

            return res.json({ mensaje: 'Configuración de notificaciones guardada correctamente.' });
        } catch (error: any) {
            console.error('Error al guardar configuración de notificaciones:', error.message);
            return res.status(500).json({ mensaje: 'Error al guardar configuración de notificaciones', error: error.message });
        }
    };

    static probarEmail = async (req: Request, res: Response) => {
        try {
            const custom = req.body;
            const configMap: Record<string, string> = {};
            if (custom.gerenteEmail) configMap['GERENTE_EMAIL'] = custom.gerenteEmail;
            if (custom.smtpHost) configMap['SMTP_HOST'] = custom.smtpHost;
            if (custom.smtpPort) configMap['SMTP_PORT'] = custom.smtpPort;
            if (custom.smtpUser) configMap['SMTP_USER'] = custom.smtpUser;
            if (custom.smtpPass && custom.smtpPass !== '********') configMap['SMTP_PASS'] = custom.smtpPass;
            if (custom.smtpSecure !== undefined) configMap['SMTP_SECURE'] = custom.smtpSecure ? '1' : '0';
            if (custom.smtpFromName) configMap['SMTP_FROM_NAME'] = custom.smtpFromName;

            const resultado = await NotificacionService.probarCorreo(configMap);
            if (resultado.exito) {
                return res.json(resultado);
            } else {
                return res.status(400).json(resultado);
            }
        } catch (error: any) {
            return res.status(500).json({ exito: false, mensaje: error.message });
        }
    };

    static probarWhatsApp = async (req: Request, res: Response) => {
        try {
            const custom = req.body;
            const configMap: Record<string, string> = {};
            if (custom.gerenteWhatsapp) configMap['GERENTE_WHATSAPP'] = custom.gerenteWhatsapp;
            if (custom.whatsappApiUrl) configMap['WHATSAPP_API_URL'] = custom.whatsappApiUrl;
            if (custom.whatsappApiToken) configMap['WHATSAPP_API_TOKEN'] = custom.whatsappApiToken;

            const resultado = await NotificacionService.probarWhatsApp(configMap);
            if (resultado.exito) {
                return res.json(resultado);
            } else {
                return res.status(400).json(resultado);
            }
        } catch (error: any) {
            return res.status(500).json({ exito: false, mensaje: error.message });
        }
    };

    static getDbConfig = async (req: Request, res: Response) => {
        try {
            const cfg = loadDbConfig();
            return res.json({
                host: cfg.host,
                port: cfg.port,
                username: cfg.username,
                database: cfg.database,
                isConnected: AppDataSource.isInitialized,
            });
        } catch (error: any) {
            return res.status(500).json({ mensaje: "Error al obtener configuración de base de datos", error: error.message });
        }
    };

    static probarConexionDb = async (req: Request, res: Response) => {
        try {
            const { host, port, username, password, database } = req.body;
            const current = loadDbConfig();
            const configToTest: DbConfig = {
                host: String(host || current.host).trim(),
                port: Number(port) || current.port,
                username: String(username || current.username).trim(),
                password: password !== undefined ? String(password) : current.password,
                database: String(database || current.database).trim(),
            };

            const result = await testDbConnection(configToTest);
            return res.json(result);
        } catch (error: any) {
            return res.status(500).json({ success: false, mensaje: error.message });
        }
    };

    static guardarConexionDb = async (req: Request, res: Response) => {
        try {
            const { host, port, username, password, database, claveDev } = req.body;
            const claveMaestra = String(process.env.DEV_MASTER_PIN || 'adminDev2026*').trim();
            const claveEnviada = String(claveDev || req.headers['x-dev-key'] || '').trim();

            const user = (req as any).user;
            const esAdmin = user && (user.roles?.includes('ADMIN') || user.permisos?.includes('ADMIN_CONFIG'));

            if (!esAdmin && claveEnviada !== claveMaestra) {
                return res.status(403).json({
                    success: false,
                    mensaje: "Se requiere la clave maestra de desarrollador o permisos de Administrador para modificar la conexión a base de datos."
                });
            }

            const current = loadDbConfig();
            const newConfig: DbConfig = {
                host: String(host || current.host).trim(),
                port: Number(port) || current.port,
                username: String(username || current.username).trim(),
                password: password !== undefined && String(password).trim() !== '' ? String(password) : current.password,
                database: String(database || current.database).trim(),
            };

            if (!newConfig.database) {
                return res.status(400).json({ success: false, mensaje: "El nombre de la base de datos es obligatorio." });
            }

            const testResult = await testDbConnection(newConfig);
            if (!testResult.success) {
                return res.status(400).json({
                    success: false,
                    mensaje: `No se pudo conectar a la base de datos especificada: ${testResult.mensaje}`,
                });
            }

            await reconnectDataSource(newConfig);

            try {
                const { bootstrapAuth } = require("../auth/bootstrapAuth");
                await bootstrapAuth();
            } catch (e) {
                console.warn("[DB] Error en bootstrapAuth tras reconexión:", e);
            }

            try {
                const { iniciarBCVScheduler } = require("../jobs/bcvScheduler");
                iniciarBCVScheduler();
            } catch (e) {
                console.warn("[DB] Error en iniciarBCVScheduler tras reconexión:", e);
            }

            try {
                await logAuditoria({
                    req,
                    modulo: 'CONFIG',
                    accion: 'CAMBIAR_CONEXION_BD',
                    entidad: 'DataSource',
                    entidadId: newConfig.database,
                    estado: 'OK',
                    httpStatus: 200,
                });
            } catch {}

            return res.json({
                success: true,
                mensaje: `Conexión actualizada exitosamente a la base de datos '${newConfig.database}' en ${newConfig.host}:${newConfig.port}.`,
                config: {
                    host: newConfig.host,
                    port: newConfig.port,
                    username: newConfig.username,
                    database: newConfig.database,
                    isConnected: true,
                }
            });
        } catch (error: any) {
            console.error("Error al guardar conexión a BD:", error);
            return res.status(500).json({ success: false, mensaje: "Error al actualizar conexión a la base de datos", error: error.message });
        }
    };
}


