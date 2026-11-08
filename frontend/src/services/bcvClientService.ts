import api from '../api';

export interface BCVClientResult {
  tasa: number;
  fecha: string;
  fuente: string;
}

export interface BCVSyncResponse {
  success: boolean;
  tasa?: number;
  fecha?: string;
  fuente?: string;
  mensaje: string;
}

/**
 * Consulta la tasa oficial del BCV desde múltiples fuentes públicas en caso de falla de alguna
 */
export async function consultarTasaBCVDesdeCliente(): Promise<BCVClientResult> {
  const sources = [
    {
      name: 'DolarApi Oficial (BCV)',
      url: 'https://ve.dolarapi.com/v1/dolares/oficial',
      parse: (d: any) =>
        Number(d?.promedio) > 0
          ? { tasa: Number(d.promedio), fecha: d.fechaActualizacion || new Date().toISOString() }
          : null,
    },
    {
      name: 'DolarApi Feed General (BCV)',
      url: 'https://ve.dolarapi.com/v1/dolares',
      parse: (d: any) => {
        if (!Array.isArray(d)) return null;
        const ofi = d.find((x: any) => x.fuente === 'oficial') || d[0];
        return Number(ofi?.promedio) > 0
          ? { tasa: Number(ofi.promedio), fecha: ofi.fechaActualizacion || new Date().toISOString() }
          : null;
      },
    },
    {
      name: 'Open Exchange Rates (Oficial)',
      url: 'https://open.er-api.com/v6/latest/USD',
      parse: (d: any) =>
        Number(d?.rates?.VES) > 0
          ? { tasa: Number(d.rates.VES), fecha: d.time_last_update_utc || new Date().toISOString() }
          : null,
    },
    {
      name: 'Global Currency Mirror (BCV)',
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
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
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      const parsed = src.parse(data);

      if (parsed && Number.isFinite(parsed.tasa) && parsed.tasa > 0) {
        return {
          tasa: Math.round(parsed.tasa * 10000) / 10000,
          fecha: parsed.fecha,
          fuente: src.name,
        };
      }
    } catch (err: any) {
      lastError = err;
      console.warn(`[BCV Client] Proveedor ${src.name} no disponible:`, err?.message);
    }
  }

  throw new Error(`No se pudo consultar la tasa BCV en ninguno de los 4 servidores de respaldo: ${lastError?.message || 'Error'}`);
}

/**
 * Sincroniza la tasa oficial del BCV con el backend.
 * Si el endpoint dedicado no está disponible o responde 404, consulta directamente los proveedores
 * y persiste el valor mediante el endpoint estándar /config/tasas.
 */
export async function sincronizarBCVConRespaldo(): Promise<BCVSyncResponse> {
  // 1. Intentar primero el endpoint directo del backend
  try {
    const res = await api.post('/config/tasas/bcv/sincronizar');
    if (res.data && res.data.tasa) {
      return {
        success: true,
        tasa: Number(res.data.tasa),
        fecha: res.data.fechaActualizacion,
        fuente: 'Servidor Backend (BCV)',
        mensaje: res.data.mensaje || `Tasa BCV sincronizada a ${res.data.tasa} Bs.`,
      };
    }
  } catch (backendError: any) {
    // Si da 404 u otro error de ruta, procedemos al cliente directo con múltiples fuentes
    console.info('[BCV Sync] Endpoint dedicado no disponible, ejecutando sincronización cliente multi-fuente...');
  }

  // 2. Fallback: Consultar las fuentes desde el cliente y guardar en /config/tasas
  try {
    const bcvData = await consultarTasaBCVDesdeCliente();

    // Guardar en el sistema mediante el endpoint existente /config/tasas
    const postRes = await api.post('/config/tasas', {
      tasas: { VES: bcvData.tasa },
      origen: 'BCV_MANUAL',
      notas: `Sincronizado vía ${bcvData.fuente} (${bcvData.fecha})`,
    });

    if (postRes.status === 200) {
      return {
        success: true,
        tasa: bcvData.tasa,
        fecha: bcvData.fecha,
        fuente: bcvData.fuente,
        mensaje: `Tasa oficial BCV sincronizada exitosamente a ${bcvData.tasa} Bs. (${bcvData.fuente})`,
      };
    }

    return {
      success: false,
      mensaje: 'La tasa fue obtenida pero el servidor no pudo guardarla.',
    };
  } catch (clientErr: any) {
    return {
      success: false,
      mensaje: clientErr?.message || 'No se pudo sincronizar la tasa con ningún servidor del BCV.',
    };
  }
}
