import { Request } from "express";
import { AppDataSource } from "../data-source";

type AuditInput = {
    req?: Request;
    modulo: string;
    accion: string;
    entidad?: string;
    entidadId?: string | number | null;
    estado?: "OK" | "ERROR";
    httpStatus?: number;
    errorMensaje?: string | null;
    payload?: unknown;
    usuarioOverride?: string | null;
    usuarioIdOverride?: number | null;
};

export async function logAuditoria(input: AuditInput) {
    const user = (input.req as any)?.user;
    const usuarioId = input.usuarioIdOverride ?? (user?.sub ? Number(user.sub) : null);
    const usuario = input.usuarioOverride ?? null;
    const payloadJson =
        input.payload === undefined
            ? null
            : JSON.stringify(input.payload, (_k, v) => (typeof v === "bigint" ? String(v) : v));

    try {
        await AppDataSource.query(
            `
            INSERT INTO AuditoriaAcciones
            (UsuarioId, Usuario, Modulo, Accion, Metodo, Ruta, Entidad, EntidadId, Estado, HttpStatus, ErrorMensaje, PayloadJson)
            VALUES
            (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11)
            `,
            [
                Number.isFinite(usuarioId as number) ? usuarioId : null,
                usuario || null,
                input.modulo,
                input.accion,
                input.req?.method || null,
                input.req?.originalUrl || null,
                input.entidad || null,
                input.entidadId == null ? null : String(input.entidadId),
                input.estado || "OK",
                input.httpStatus || null,
                input.errorMensaje || null,
                payloadJson,
            ]
        );
    } catch (err: any) {
        // No rompemos el flujo principal por falla de auditoría.
        console.error("AuditoriaAcciones insert error:", err?.message || err);
    }
}

