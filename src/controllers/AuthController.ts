import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { AppDataSource } from "../data-source";
import { Usuario } from "../entities/Usuario";
import { JWT_EXPIRATION, JWT_SECRET } from "../auth/jwt";
import { logAuditoria } from "../audit/auditLogger";

function normalizeUser(u: unknown): string {
    return String(u || "").trim();
}

export class AuthController {
    private static getRolesAndPermisos = async (usuarioId: number) => {
        const roles = await AppDataSource.query(
            `
            SELECT DISTINCT r.Nombre
            FROM UsuariosRoles ur
            INNER JOIN Roles r ON r.Id = ur.RolId
            WHERE ur.UsuarioId = @0
        `,
            [usuarioId]
        );

        const roleList = (roles || []).map((x: any) => String(x.Nombre));
        const isMaster = roleList.some((r: string) => r.toUpperCase() === "MASTER");

        if (isMaster) {
            const todosPermisos = await AppDataSource.query(`SELECT DISTINCT Codigo FROM Permisos`);
            const allCodes = new Set<string>((todosPermisos || []).map((x: any) => String(x.Codigo)));
            allCodes.add("ADMIN_CONFIG");
            allCodes.add("MASTER");
            return {
                roles: roleList,
                permisos: Array.from(allCodes),
            };
        }

        const permisos = await AppDataSource.query(
            `
            SELECT DISTINCT p.Codigo
            FROM UsuariosRoles ur
            INNER JOIN Roles r ON r.Id = ur.RolId
            INNER JOIN RolesPermisos rp ON rp.RolId = r.Id
            INNER JOIN Permisos p ON p.Id = rp.PermisoId
            WHERE ur.UsuarioId = @0
        `,
            [usuarioId]
        );

        return {
            roles: roleList,
            permisos: (permisos || []).map((x: any) => x.Codigo as string),
        };
    };

    static login = async (req: Request, res: Response) => {
        try {
            const usuario = normalizeUser(req.body?.usuario);
            const password = String(req.body?.password || "");

            if (!usuario || !password) {
                await logAuditoria({
                    req,
                    modulo: "AUTH",
                    accion: "LOGIN",
                    estado: "ERROR",
                    httpStatus: 400,
                    errorMensaje: "Usuario o contraseña faltante",
                    usuarioOverride: usuario || null,
                });
                return res.status(400).json({ mensaje: "Debe enviar usuario y contraseña." });
            }

            const repo = AppDataSource.getRepository(Usuario);
            const user = await repo.findOne({ where: { Usuario: usuario } });

            if (!user || !user.Activo) {
                await logAuditoria({
                    req,
                    modulo: "AUTH",
                    accion: "LOGIN",
                    estado: "ERROR",
                    httpStatus: 401,
                    errorMensaje: "Credenciales inválidas (usuario no existe o inactivo)",
                    usuarioOverride: usuario,
                });
                return res.status(401).json({ mensaje: "Credenciales inválidas." });
            }

            const ok = await bcrypt.compare(password, user.PasswordHash);
            if (!ok) {
                await logAuditoria({
                    req,
                    modulo: "AUTH",
                    accion: "LOGIN",
                    estado: "ERROR",
                    httpStatus: 401,
                    errorMensaje: "Credenciales inválidas (clave incorrecta)",
                    usuarioOverride: usuario,
                    usuarioIdOverride: user.Id,
                });
                return res.status(401).json({ mensaje: "Credenciales inválidas." });
            }

            const { roles, permisos } = await this.getRolesAndPermisos(user.Id);
            // Tipado de jsonwebtoken puede variar según versiones; forzamos casting seguro para compilar.
            const token = (jwt as any).sign(
                { sub: user.Id, roles, permisos },
                JWT_SECRET,
                { expiresIn: JWT_EXPIRATION }
            ) as string;

            await logAuditoria({
                req,
                modulo: "AUTH",
                accion: "LOGIN",
                estado: "OK",
                httpStatus: 200,
                usuarioOverride: user.Usuario,
                usuarioIdOverride: user.Id,
            });
            return res.json({
                token,
                usuario: { id: user.Id, usuario: user.Usuario },
                roles,
                permisos,
            });
        } catch (err: any) {
            await logAuditoria({
                req,
                modulo: "AUTH",
                accion: "LOGIN",
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: err?.message || "Error en login",
                usuarioOverride: normalizeUser(req.body?.usuario),
            });
            return res.status(500).json({ mensaje: "Error en login", error: err?.message });
        }
    };

    static me = async (req: Request, res: Response) => {
        const userPayload = (req as any).user as any;
        if (!userPayload?.sub) {
            return res.status(401).json({ mensaje: "No autorizado." });
        }

        const usuarioId = Number(userPayload.sub);
        if (!Number.isFinite(usuarioId)) {
            return res.status(401).json({ mensaje: "No autorizado." });
        }
        const repo = AppDataSource.getRepository(Usuario);
        const user = await repo.findOne({ where: { Id: usuarioId } });
        if (!user) return res.status(401).json({ mensaje: "No autorizado." });

        const { roles, permisos } = await this.getRolesAndPermisos(usuarioId);
        return res.json({
            usuario: { id: user.Id, usuario: user.Usuario },
            roles,
            permisos,
        });
    };

    static getAdministradores = async (_req: Request, res: Response) => {
        try {
            const admins = await AppDataSource.query(`
                SELECT DISTINCT u.Id as id, u.Usuario as usuario
                FROM Usuarios u
                INNER JOIN UsuariosRoles ur ON ur.UsuarioId = u.Id
                INNER JOIN Roles r ON r.Id = ur.RolId
                WHERE u.Activo = 1 
                  AND (r.Nombre = 'ADMIN' OR EXISTS (
                      SELECT 1 FROM RolesPermisos rp 
                      INNER JOIN Permisos p ON p.Id = rp.PermisoId 
                      WHERE rp.RolId = r.Id AND p.Codigo = 'ADMIN_CONFIG'
                  ))
                ORDER BY u.Usuario ASC
            `);
            return res.json(admins || []);
        } catch (err: any) {
            console.error("Error al obtener administradores:", err.message);
            return res.status(500).json({ mensaje: "Error al obtener administradores", error: err.message });
        }
    };

    static verificarAdminClave = async (req: Request, res: Response) => {
        const { clave, adminId, usuario } = req.body;
        if (!clave || typeof clave !== 'string') {
            return res.status(400).json({ valido: false, mensaje: "Debe ingresar la clave de administrador" });
        }

        try {
            let adminRows: any[] = [];
            if (adminId) {
                adminRows = await AppDataSource.query(`
                    SELECT DISTINCT u.Id, u.Usuario, u.PasswordHash
                    FROM Usuarios u
                    INNER JOIN UsuariosRoles ur ON ur.UsuarioId = u.Id
                    INNER JOIN Roles r ON r.Id = ur.RolId
                    WHERE u.Activo = 1 AND u.Id = @0
                      AND (r.Nombre = 'ADMIN' OR EXISTS (
                          SELECT 1 FROM RolesPermisos rp 
                          INNER JOIN Permisos p ON p.Id = rp.PermisoId 
                          WHERE rp.RolId = r.Id AND p.Codigo = 'ADMIN_CONFIG'
                      ))
                `, [adminId]);
            } else if (usuario) {
                adminRows = await AppDataSource.query(`
                    SELECT DISTINCT u.Id, u.Usuario, u.PasswordHash
                    FROM Usuarios u
                    INNER JOIN UsuariosRoles ur ON ur.UsuarioId = u.Id
                    INNER JOIN Roles r ON r.Id = ur.RolId
                    WHERE u.Activo = 1 AND LOWER(u.Usuario) = LOWER(@0)
                      AND (r.Nombre = 'ADMIN' OR EXISTS (
                          SELECT 1 FROM RolesPermisos rp 
                          INNER JOIN Permisos p ON p.Id = rp.PermisoId 
                          WHERE rp.RolId = r.Id AND p.Codigo = 'ADMIN_CONFIG'
                      ))
                `, [usuario]);
            } else {
                adminRows = await AppDataSource.query(`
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
            }

            for (const adm of adminRows || []) {
                const ok = await bcrypt.compare(clave, adm.PasswordHash);
                if (ok) {
                    await logAuditoria({
                        req,
                        modulo: "AUTH",
                        accion: "AUTORIZACION_ADMIN_OK",
                        entidad: "Usuarios",
                        entidadId: adm.Id,
                        estado: "OK",
                        httpStatus: 200,
                        payload: { adminId: adm.Id, adminUsuario: adm.Usuario }
                    });
                    return res.json({ valido: true, admin: { id: adm.Id, usuario: adm.Usuario } });
                }
            }

            await logAuditoria({
                req,
                modulo: "AUTH",
                accion: "AUTORIZACION_ADMIN_FALLIDA",
                entidad: "Usuarios",
                estado: "ERROR",
                httpStatus: 401,
                errorMensaje: "Clave de administrador incorrecta"
            });
            return res.status(401).json({ valido: false, mensaje: "Clave de administrador incorrecta" });
        } catch (error: any) {
            console.error("Error al verificar clave admin:", error.message);
            return res.status(500).json({ valido: false, mensaje: "Error interno al verificar clave", error: error.message });
        }
    };
}

