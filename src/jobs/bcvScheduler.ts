import { AppDataSource } from "../data-source";
import { sincronizarTasaBCVSistema } from "../services/bcvService";

let timerId: NodeJS.Timeout | null = null;
let enEjecucion = false;

/**
 * Ejecuta una verificación y sincronización de la tasa del BCV
 */
export async function ejecutarSincronizacionBCV(): Promise<void> {
    if (enEjecucion) return;
    enEjecucion = true;

    try {
        if (!AppDataSource.isInitialized) {
            return;
        }

        // Consultar si la actualización automática está activa
        const autoRow = await AppDataSource.query(
            `SELECT Valor FROM ConfiguracionSistema WHERE Clave = 'AUTO_ACTUALIZAR_BCV'`
        );
        const autoActivo = !autoRow || autoRow.length === 0 || autoRow[0].Valor !== '0';

        if (!autoActivo) {
            return;
        }

        const res = await sincronizarTasaBCVSistema({
            origen: "BCV_AUTOMATICO",
            usuario: "Sistema Automático",
        });

        if (res.actualizada) {
            console.log(`[BCV Scheduler] 🚀 Tasa VES actualizada automáticamente por BCV a: ${res.tasa} Bs.`);
        }
    } catch (error: any) {
        console.warn(`[BCV Scheduler] Error al consultar tasa automática del BCV:`, error?.message || error);
    } finally {
        enEjecucion = false;
    }
}

/**
 * Inicializa el programador en segundo plano para actualizar la tasa oficial diariamente
 */
export function iniciarBCVScheduler(): void {
    if (timerId) {
        clearInterval(timerId);
    }

    // Primera verificación poco después del arranque (5 segundos)
    setTimeout(() => {
        ejecutarSincronizacionBCV();
    }, 5000);

    // Verificación periódica cada 30 minutos
    const INTERVALO_MS = 30 * 60 * 1000;
    timerId = setInterval(() => {
        ejecutarSincronizacionBCV();
    }, INTERVALO_MS);

    console.log("[BCV Scheduler] 🕒 Servicio de actualización automática de tasa BCV iniciado.");
}
