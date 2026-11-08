import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { NotificacionService } from "../services/NotificacionService";

export class CajaController {
    static estadoSesion = async (req: Request, res: Response) => {
        const userId = (req as any).user?.sub;
        if (!userId) {
            return res.status(401).json({ mensaje: "No autorizado" });
        }

        try {
            const sesionRows = await AppDataSource.query(
                `SELECT TOP 1 * FROM SesionesCaja WHERE UsuarioId = @0 AND Estado = 'Abierta' ORDER BY Id DESC`,
                [userId]
            );

            if (sesionRows && sesionRows.length > 0) {
                return res.json({ abierta: true, sesion: sesionRows[0] });
            } else {
                return res.json({ abierta: false });
            }
        } catch (error: any) {
            console.error("Error al obtener estado de sesión:", error.message);
            return res.status(500).json({ mensaje: "Error interno del servidor", error: error.message });
        }
    };

    static abrirCaja = async (req: Request, res: Response) => {
        const userId = (req as any).user?.sub;
        const { montoInicial } = req.body;

        if (!userId) return res.status(401).json({ mensaje: "No autorizado" });

        // No es obligatorio ingresar un saldo inicial (se permite 0 o no enviarlo)
        const parsedMonto = parseFloat(String(montoInicial ?? 0).replace(',', '.'));
        const monto = Number.isFinite(parsedMonto) && parsedMonto >= 0 ? parsedMonto : 0;

        try {
            // Check if already open
            const sesionRows = await AppDataSource.query(
                `SELECT TOP 1 Id FROM SesionesCaja WHERE UsuarioId = @0 AND Estado = 'Abierta'`,
                [userId]
            );

            if (sesionRows && sesionRows.length > 0) {
                return res.status(400).json({ mensaje: "El usuario ya tiene una sesión abierta", sesionId: sesionRows[0].Id });
            }

            // Open new session
            await AppDataSource.query(
                `INSERT INTO SesionesCaja (UsuarioId, MontoInicial, Estado) VALUES (@0, @1, 'Abierta')`,
                [userId, monto]
            );

            const nuevaSesion = await AppDataSource.query(
                `SELECT TOP 1 * FROM SesionesCaja WHERE UsuarioId = @0 AND Estado = 'Abierta' ORDER BY Id DESC`,
                [userId]
            );

            return res.status(201).json({ mensaje: "Sesión iniciada correctamente", sesion: nuevaSesion[0] });
        } catch (error: any) {
            console.error("Error al abrir sesión de caja:", error.message);
            return res.status(500).json({ mensaje: "Error al abrir sesión", error: error.message });
        }
    };

    static cerrarCaja = async (req: Request, res: Response) => {
        const userId = (req as any).user?.sub;
        const { montoFinal, detalleCierre } = req.body;

        if (!userId) return res.status(401).json({ mensaje: "No autorizado" });
        if (montoFinal === undefined || montoFinal < 0) {
            return res.status(400).json({ mensaje: "Debe proveer el monto final" });
        }

        try {
            const sesionRows = await AppDataSource.query(
                `SELECT TOP 1 Id FROM SesionesCaja WHERE UsuarioId = @0 AND Estado = 'Abierta' ORDER BY Id DESC`,
                [userId]
            );

            if (!sesionRows || sesionRows.length === 0) {
                return res.status(400).json({ mensaje: "No hay una sesión abierta para cerrar." });
            }

            const sesionId = sesionRows[0].Id;
            const detalleStr = typeof detalleCierre === 'object' ? JSON.stringify(detalleCierre) : (detalleCierre || null);

            await AppDataSource.query(
                `UPDATE SesionesCaja 
                 SET Estado = 'Cerrada', FechaCierre = GETDATE(), MontoFinal = @0, DetalleCierre = @1 
                 WHERE Id = @2`,
                [montoFinal, detalleStr, sesionId]
            );

            // Disparar notificaciones automáticas por correo y WhatsApp a la gerente (en segundo plano)
            NotificacionService.procesarNotificacionesCierre(sesionId, req).catch((err: any) => {
                console.error("[CerrarCaja] Error no controlado en notificaciones de cierre:", err?.message || err);
            });

            return res.json({ mensaje: "Sesión cerrada correctamente", sesionId });
        } catch (error: any) {
            console.error("Error al cerrar sesión de caja:", error.message);
            return res.status(500).json({ mensaje: "Error al cerrar sesión", error: error.message });
        }
    };

    /**
     * Auditoría del supervisor / administrador sobre un turno de caja cerrado.
     * Permite registrar observaciones, estado de auditoría (CONFORME, CON_FALTANTE, CON_SOBRANTE, PAGOS_CRUZADOS, EN_REVISION),
     * y el monto físico real recibido.
     */
    static auditarSesionCaja = async (req: Request, res: Response) => {
        try {
            const { sesionId, estadoAuditoria, observacionesSupervisor, montoRecibidoFisico, detalleAuditoria } = req.body;
            const auditorId = (req as any).user?.id || (req as any).usuario?.id || null;

            if (!sesionId) {
                return res.status(400).json({ mensaje: "El ID del turno / sesión de caja es requerido." });
            }

            const sesionExistente = await AppDataSource.query(
                `SELECT Id, Estado FROM SesionesCaja WHERE Id = @0`,
                [sesionId]
            );

            if (!sesionExistente || sesionExistente.length === 0) {
                return res.status(404).json({ mensaje: "Turno de caja no encontrado." });
            }

            const detalleStr = typeof detalleAuditoria === 'object' ? JSON.stringify(detalleAuditoria) : (detalleAuditoria || null);
            const estadoFinal = estadoAuditoria || 'CONFORME';

            await AppDataSource.query(
                `UPDATE SesionesCaja 
                 SET ObservacionesSupervisor = @0,
                     EstadoAuditoria = @1,
                     AuditadoPorUsuarioId = @2,
                     FechaAuditoria = GETDATE(),
                     MontoRecibidoFisico = @3,
                     DetalleAuditoria = @4
                 WHERE Id = @5`,
                [
                    observacionesSupervisor || null,
                    estadoFinal,
                    auditorId,
                    montoRecibidoFisico !== undefined && montoRecibidoFisico !== null && montoRecibidoFisico !== '' ? Number(montoRecibidoFisico) : null,
                    detalleStr,
                    sesionId
                ]
            );

            return res.json({
                success: true,
                mensaje: "Auditoría de caja guardada exitosamente.",
                sesionId,
                estadoAuditoria: estadoFinal
            });
        } catch (error: any) {
            console.error("Error al auditar sesión de caja:", error.message);
            return res.status(500).json({ mensaje: "Error al registrar la auditoría de caja", error: error.message });
        }
    };
}

