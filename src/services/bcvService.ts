import { AppDataSource } from "../data-source";
import { registrarCambioTasa } from "../controllers/ConfigController";

export interface BCVRateResult {
    tasa: number;
    fechaActualizacion: string;
    fuente: string;
    moneda: string;
}

export interface BCVSyncResult {
    actualizada: boolean;
    tasa: number;
    tasaAnterior?: number;
    fechaActualizacion: string;
    fuente: string;
    mensaje: string;
}

/**
 * Consulta la tasa oficial del BCV desde múltiples fuentes públicas con tolerancia a fallos
 */
export async function consultarTasaBCVOficial(): Promise<BCVRateResult> {
    const sources = [
        {
            name: "DolarApi Oficial (BCV)",
            url: "https://ve.dolarapi.com/v1/dolares/oficial",
            parse: (d: any) =>
                Number(d?.promedio) > 0
                    ? { tasa: Number(d.promedio), fecha: d.fechaActualizacion || new Date().toISOString() }
                    : null,
        },
        {
            name: "DolarApi Feed General (BCV)",
            url: "https://ve.dolarapi.com/v1/dolares",
            parse: (d: any) => {
                if (!Array.isArray(d)) return null;
                const ofi = d.find((x: any) => x.fuente === "oficial") || d[0];
                return Number(ofi?.promedio) > 0
                    ? { tasa: Number(ofi.promedio), fecha: ofi.fechaActualizacion || new Date().toISOString() }
                    : null;
            },
        },
        {
            name: "Open Exchange Rates (VES)",
            url: "https://open.er-api.com/v6/latest/USD",
            parse: (d: any) =>
                Number(d?.rates?.VES) > 0
                    ? { tasa: Number(d.rates.VES), fecha: d.time_last_update_utc || new Date().toISOString() }
                    : null,
        },
        {
            name: "Global Currency Mirror (VES)",
            url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
            parse: (d: any) =>
                Number(d?.usd?.ves) > 0
                    ? { tasa: Number(d.usd.ves), fecha: d.date || new Date().toISOString() }
                    : null,
        },
    ];

    let lastError: any = null;

    for (const src of sources) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 6000);

            const res = await fetch(src.url, {
                headers: {
                    Accept: "application/json",
                    "User-Agent": "VentasSoft-POS/1.0",
                },
                signal: controller.signal,
            });

            clearTimeout(timeoutId);

            if (!res.ok) {
                throw new Error(`HTTP ${res.status}: ${res.statusText}`);
            }

            const data: any = await res.json();
            const parsed = src.parse(data);

            if (parsed && Number.isFinite(parsed.tasa) && parsed.tasa > 0) {
                return {
                    tasa: Math.round(parsed.tasa * 10000) / 10000,
                    fechaActualizacion: parsed.fecha,
                    fuente: src.name,
                    moneda: "USD",
                };
            }
        } catch (err: any) {
            lastError = err;
            console.warn(`[BCV Service] Proveedor ${src.name} no respondió: ${err?.message}`);
        }
    }

    throw new Error(`No se pudo obtener la tasa BCV de los proveedores oficiales: ${lastError?.message || "Sin respuesta"}`);
}

/**
 * Obtiene la tasa BCV actual y la actualiza en el sistema y en el historial si corresponde
 */
export async function sincronizarTasaBCVSistema(options: {
    usuarioId?: number | null;
    usuario?: string | null;
    origen?: "BCV_AUTOMATICO" | "BCV_MANUAL";
    forzar?: boolean;
}): Promise<BCVSyncResult> {
    const origen = options.origen || "BCV_MANUAL";
    const forzar = !!options.forzar;

    const bcvData = await consultarTasaBCVOficial();
    const nuevaTasa = bcvData.tasa;

    // Obtener tasa actual de VES configurada en BD
    const cfgRow = await AppDataSource.query(
        `SELECT Valor FROM ConfiguracionSistema WHERE Clave = 'TASA_VES'`
    );
    const tasaActual = cfgRow && cfgRow.length > 0 ? parseFloat(cfgRow[0].Valor) : undefined;

    // Verificar si hay diferencia significativa (más de 0.0001)
    const hayCambio = tasaActual === undefined || Math.abs(tasaActual - nuevaTasa) > 0.0001;

    const upsertConfig = async (clave: string, valor: string, desc: string) => {
        await AppDataSource.query(`
            IF EXISTS (SELECT 1 FROM ConfiguracionSistema WHERE Clave = @0)
                UPDATE ConfiguracionSistema SET Valor = @1, FechaActualizacion = GETDATE() WHERE Clave = @0
            ELSE
                INSERT INTO ConfiguracionSistema (Clave, Valor, Descripcion) VALUES (@0, @1, @2)
        `, [clave, valor, desc]);
    };

    if (hayCambio || forzar) {
        // Registrar en historial si hay cambio de tasa
        if (hayCambio) {
            await registrarCambioTasa({
                moneda: "VES",
                tasaNueva: nuevaTasa,
                tasaAnterior: tasaActual,
                usuarioId: options.usuarioId,
                usuario: options.usuario || (origen === "BCV_AUTOMATICO" ? "Robot BCV" : "Usuario"),
                origen,
                notas: `Tasa oficial BCV sincronizada automáticamente (${bcvData.fechaActualizacion})`,
            });
        }

        // Actualizar clave TASA_VES
        await upsertConfig("TASA_VES", String(nuevaTasa), "Tasa de cambio Bolívares (VES) por 1 USD");
    }

    // Guardar metadata de última sincronización
    await upsertConfig("BCV_ULTIMA_ACTUALIZACION", new Date().toISOString(), "Fecha y hora de última verificación de tasa BCV");
    await upsertConfig("BCV_ULTIMA_TASA", String(nuevaTasa), "Última tasa obtenida de la API del BCV");
    await upsertConfig("BCV_FECHA_OFICIAL", String(bcvData.fechaActualizacion), "Fecha reportada por el BCV para la tasa");

    return {
        actualizada: hayCambio,
        tasa: nuevaTasa,
        tasaAnterior: tasaActual,
        fechaActualizacion: bcvData.fechaActualizacion,
        fuente: bcvData.fuente,
        mensaje: hayCambio
            ? `Tasa BCV actualizada exitosamente de ${tasaActual ?? 'N/A'} a ${nuevaTasa} Bs.`
            : `La tasa actual del sistema (${nuevaTasa} Bs.) ya coincide con la oficial del BCV.`,
    };
}
