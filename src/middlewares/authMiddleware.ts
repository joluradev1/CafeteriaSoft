import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { JWT_EXPIRATION, JWT_SECRET } from "../auth/jwt";

type JwtPayload = {
    sub: number; // usuarioId
    roles?: string[];
    permisos?: string[];
    iat?: number;
    exp?: number;
};

export function requireAuth(req: Request, res: Response, next: NextFunction) {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");
    if (scheme?.toLowerCase() !== "bearer" || !token) {
        return res.status(401).json({ mensaje: "No autorizado (token faltante)." });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET) as unknown as JwtPayload;
        (req as any).user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ mensaje: "No autorizado (token inválido o expirado)." });
    }
}

export function requirePermiso(permisos: string[]) {
    return (req: Request, res: Response, next: NextFunction) => {
        const user = (req as any).user as JwtPayload | undefined;
        const userPermisos = (user?.permisos || []).map((p) => String(p).toUpperCase());
        const userRoles = (user?.roles || []).map((r) => String(r).toUpperCase());
        const esMaster = userRoles.includes("MASTER");
        const esAdmin = esMaster || userRoles.includes("ADMIN") || userPermisos.includes("ADMIN_CONFIG");
        const tiene = esAdmin || permisos.some((p) => userPermisos.includes(String(p).toUpperCase()));
        if (!tiene) {
            return res.status(403).json({ mensaje: "Acceso denegado: se requieren permisos de administrador." });
        }
        next();
    };
}

export function requireAnyAuth(next: any) {
    // Placeholder intencional (no se usa); ayuda a evitar fallos en importaciones futuras.
    return next();
}

export function _debugTokenInfo() {
    // Evita linter por variables no usadas; sirve para recordar que el token tiene expiración.
    return JWT_EXPIRATION;
}

