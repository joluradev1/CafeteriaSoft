import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import api from '../api';
import { useAuth } from '../auth/AuthContext';

import { sincronizarBCVConRespaldo } from '../services/bcvClientService';
import type { FormatoTicket } from '../components/TicketVenta';

export type MonedaTipo = 'USD' | 'COP' | 'VES' | 'BRL';

const STORAGE_KEY = 'ventassoft_tasas_config';
const PRINT_STORAGE_KEY = 'ventassoft_formato_ticket';
const TICKET_CURRENCY_STORAGE_KEY = 'ventassoft_moneda_ticket';

function getStoredFormatoTicket(): FormatoTicket {
  try {
    const raw = localStorage.getItem(PRINT_STORAGE_KEY);
    if (raw === '58mm' || raw === '80mm') return raw;
  } catch {}
  return '80mm';
}

function getStoredMonedaTicket(): 'AUTO' | MonedaTipo {
  try {
    const raw = localStorage.getItem(TICKET_CURRENCY_STORAGE_KEY);
    if (raw && ['AUTO', 'USD', 'COP', 'VES', 'BRL'].includes(raw)) return raw as any;
  } catch {}
  return 'AUTO';
}

function getStoredTasas() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

function saveStoredTasas(data: {
  monedaDefecto?: MonedaTipo;
  monedasActivas?: MonedaTipo[];
  tasaCOP?: number;
  tasaVES?: number;
  tasaBRL?: number;
}) {
  try {
    const prev = getStoredTasas() || {};
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prev, ...data }));
  } catch {}
}

interface CurrencyContextType {
  monedaDefecto: MonedaTipo;
  monedasActivas: MonedaTipo[];
  isMonedaActiva: (moneda: string) => boolean;
  tasaCOP: number;
  tasaVES: number;
  tasaBRL: number;
  autoActualizarBCV: boolean;
  bcvUltimaActualizacion: string | null;
  bcvUltimaTasa: number | null;
  bcvFechaOficial: string | null;
  cargando: boolean;
  monedaTicket: 'AUTO' | MonedaTipo;
  monedaImpresionEfectiva: MonedaTipo;
  setMonedaTicket: (moneda: 'AUTO' | MonedaTipo) => void;
  guardarMonedaTicket: (moneda: 'AUTO' | MonedaTipo) => Promise<boolean>;
  formatoTicket: FormatoTicket;
  setFormatoTicket: (formato: FormatoTicket) => void;
  guardarFormatoTicket: (formato: FormatoTicket) => Promise<boolean>;
  reloadCurrencyConfig: () => Promise<void>;
  actualizarTasas: (
    nuevasTasas: { COP?: number; VES?: number; BRL?: number },
    origen?: string,
    notas?: string
  ) => Promise<boolean>;
  sincronizarBCV: () => Promise<{ success: boolean; tasa?: number; mensaje: string }>;
  formatPrecio: (montoUsd: number | string, monedaOverride?: MonedaTipo) => string;
  convertirDesdeUsd: (montoUsd: number | string, monedaTarget?: MonedaTipo) => number;
  simboloMoneda: (moneda?: MonedaTipo) => string;
}

const CurrencyContext = createContext<CurrencyContextType>({
  monedaDefecto: 'USD',
  monedasActivas: ['USD', 'VES'],
  isMonedaActiva: (m) => ['USD', 'VES'].includes(m),
  tasaCOP: 4000,
  tasaVES: 820,
  tasaBRL: 5.5,
  autoActualizarBCV: true,
  bcvUltimaActualizacion: null,
  bcvUltimaTasa: null,
  bcvFechaOficial: null,
  cargando: true,
  monedaTicket: 'AUTO',
  monedaImpresionEfectiva: 'USD',
  setMonedaTicket: () => {},
  guardarMonedaTicket: async () => false,
  formatoTicket: '80mm',
  setFormatoTicket: () => {},
  guardarFormatoTicket: async () => false,
  reloadCurrencyConfig: async () => {},
  actualizarTasas: async () => false,
  sincronizarBCV: async () => ({ success: false, mensaje: '' }),
  formatPrecio: () => '',
  convertirDesdeUsd: () => 0,
  simboloMoneda: () => '$',
});

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { auth } = useAuth();
  const stored = getStoredTasas();

  const [monedaDefecto, setMonedaDefecto] = useState<MonedaTipo>(stored?.monedaDefecto || 'USD');
  const [monedaTicket, setMonedaTicket] = useState<'AUTO' | MonedaTipo>(getStoredMonedaTicket);
  const [monedasActivas, setMonedasActivas] = useState<MonedaTipo[]>(stored?.monedasActivas || ['USD', 'VES']);
  const [tasaCOP, setTasaCOP] = useState<number>(Number(stored?.tasaCOP) || 4000);
  const [tasaVES, setTasaVES] = useState<number>(Number(stored?.tasaVES) || 820);
  const [tasaBRL, setTasaBRL] = useState<number>(Number(stored?.tasaBRL) || 5.5);
  const [autoActualizarBCV, setAutoActualizarBCV] = useState<boolean>(true);
  const [bcvUltimaActualizacion, setBcvUltimaActualizacion] = useState<string | null>(null);
  const [bcvUltimaTasa, setBcvUltimaTasa] = useState<number | null>(null);
  const [bcvFechaOficial, setBcvFechaOficial] = useState<string | null>(null);
  const [formatoTicket, setFormatoTicket] = useState<FormatoTicket>(getStoredFormatoTicket);
  const [cargando, setCargando] = useState<boolean>(true);

  const monedaImpresionEfectiva: MonedaTipo = useMemo(() => {
    if (monedaTicket && monedaTicket !== 'AUTO') return monedaTicket as MonedaTipo;
    return monedaDefecto || 'USD';
  }, [monedaTicket, monedaDefecto]);

  const guardarMonedaTicket = async (nuevaMoneda: 'AUTO' | MonedaTipo): Promise<boolean> => {
    setMonedaTicket(nuevaMoneda);
    try {
      localStorage.setItem(TICKET_CURRENCY_STORAGE_KEY, nuevaMoneda);
      await api.put('/config/monedas', { monedaTicket: nuevaMoneda });
      return true;
    } catch (e) {
      console.warn('Moneda de ticket guardada localmente:', e);
      return true;
    }
  };

  const guardarFormatoTicket = async (nuevoFormato: FormatoTicket): Promise<boolean> => {
    setFormatoTicket(nuevoFormato);
    try {
      localStorage.setItem(PRINT_STORAGE_KEY, nuevoFormato);
      await api.put('/config/impresion', { formato: nuevoFormato });
      return true;
    } catch (e) {
      console.warn('Formato de ticket guardado localmente (sin conexión a backend):', e);
      return true;
    }
  };

  const cargarConfig = useCallback(async () => {
    try {
      const res = await api.get('/config/monedas');
      if (res.data) {
        const nextDefecto = res.data.monedaDefecto || 'USD';
        const nextActivas = Array.isArray(res.data.monedasActivas) && res.data.monedasActivas.length > 0
          ? res.data.monedasActivas
          : ['USD', 'VES'];
        const nextCOP = Number(res.data.tasaCOP) || 4000;
        const nextVES = Number(res.data.tasaVES) || 820;
        const nextBRL = Number(res.data.tasaBRL) || 5.5;

        setMonedaDefecto(nextDefecto);
        setMonedasActivas(nextActivas);
        setTasaCOP(nextCOP);
        setTasaVES(nextVES);
        setTasaBRL(nextBRL);
        if (res.data.autoActualizarBCV !== undefined) {
          setAutoActualizarBCV(!!res.data.autoActualizarBCV);
        }
        if (res.data.bcvUltimaActualizacion) {
          setBcvUltimaActualizacion(res.data.bcvUltimaActualizacion);
        }
        if (res.data.bcvUltimaTasa) {
          setBcvUltimaTasa(Number(res.data.bcvUltimaTasa));
        }
        if (res.data.bcvFechaOficial) {
          setBcvFechaOficial(res.data.bcvFechaOficial);
        }
        if (res.data.formatoImpresion) {
          const fmt: FormatoTicket = res.data.formatoImpresion === '58mm' ? '58mm' : '80mm';
          setFormatoTicket(fmt);
          try {
            localStorage.setItem(PRINT_STORAGE_KEY, fmt);
          } catch {}
        }
        if (res.data.monedaTicket) {
          const mt = res.data.monedaTicket as ('AUTO' | MonedaTipo);
          setMonedaTicket(mt);
          try {
            localStorage.setItem(TICKET_CURRENCY_STORAGE_KEY, mt);
          } catch {}
        }

        saveStoredTasas({
          monedaDefecto: nextDefecto,
          monedasActivas: nextActivas,
          tasaCOP: nextCOP,
          tasaVES: nextVES,
          tasaBRL: nextBRL,
        });
      }
    } catch (e) {
      console.warn('Configuración de monedas cargada desde caché local o valores activos', e);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarConfig();
  }, [cargarConfig, auth?.token]);

  const sincronizarBCV = async (): Promise<{ success: boolean; tasa?: number; mensaje: string }> => {
    try {
      const res = await sincronizarBCVConRespaldo();
      if (res.success && res.tasa) {
        const nextTasa = res.tasa;
        setTasaVES(nextTasa);
        setBcvUltimaTasa(nextTasa);
        if (res.fecha) {
          setBcvFechaOficial(res.fecha);
        }
        setBcvUltimaActualizacion(new Date().toISOString());
        saveStoredTasas({ tasaVES: nextTasa });
        return {
          success: true,
          tasa: nextTasa,
          mensaje: res.mensaje,
        };
      }
      return { success: false, mensaje: res.mensaje };
    } catch (err: any) {
      const msg = err?.message || 'Error al sincronizar con el BCV';
      return { success: false, mensaje: msg };
    }
  };

  const actualizarTasas = async (
    nuevasTasas: { COP?: number; VES?: number; BRL?: number },
    origen: string = 'AJUSTE_RAPIDO',
    notas?: string
  ): Promise<boolean> => {
    try {
      const res = await api.post('/config/tasas', {
        tasas: nuevasTasas,
        origen,
        notas,
      });

      if (res.status === 200) {
        if (nuevasTasas.COP !== undefined && nuevasTasas.COP > 0) {
          setTasaCOP(Number(nuevasTasas.COP));
        }
        if (nuevasTasas.VES !== undefined && nuevasTasas.VES > 0) {
          setTasaVES(Number(nuevasTasas.VES));
        }
        if (nuevasTasas.BRL !== undefined && nuevasTasas.BRL > 0) {
          setTasaBRL(Number(nuevasTasas.BRL));
        }

        saveStoredTasas({
          tasaCOP: nuevasTasas.COP,
          tasaVES: nuevasTasas.VES,
          tasaBRL: nuevasTasas.BRL,
        });

        return true;
      }
      return false;
    } catch (error) {
      console.error('Error al actualizar tasas en servidor:', error);
      // Actualizar de todas formas localmente para que el usuario no pierda el valor
      if (nuevasTasas.COP !== undefined && nuevasTasas.COP > 0) setTasaCOP(Number(nuevasTasas.COP));
      if (nuevasTasas.VES !== undefined && nuevasTasas.VES > 0) setTasaVES(Number(nuevasTasas.VES));
      if (nuevasTasas.BRL !== undefined && nuevasTasas.BRL > 0) setTasaBRL(Number(nuevasTasas.BRL));

      saveStoredTasas({
        tasaCOP: nuevasTasas.COP,
        tasaVES: nuevasTasas.VES,
        tasaBRL: nuevasTasas.BRL,
      });
      return false;
    }
  };

  const isMonedaActiva = (moneda: string): boolean => {
    return monedasActivas.includes(moneda as MonedaTipo);
  };

  const convertirDesdeUsd = (montoUsd: number | string, monedaTarget?: MonedaTipo): number => {
    const num = Number(montoUsd) || 0;
    const target = monedaTarget || monedaDefecto;
    if (target === 'COP') return num * tasaCOP;
    if (target === 'VES') return num * tasaVES;
    if (target === 'BRL') return num * tasaBRL;
    return num;
  };

  const simboloMoneda = (moneda?: MonedaTipo): string => {
    const m = moneda || monedaDefecto;
    if (m === 'COP') return 'COP$';
    if (m === 'VES') return 'Bs.';
    if (m === 'BRL') return 'R$';
    return '$';
  };

  const formatPrecio = (montoUsd: number | string, monedaOverride?: MonedaTipo): string => {
    const num = Number(montoUsd) || 0;
    const m = monedaOverride || monedaDefecto;
    const val = convertirDesdeUsd(num, m);

    if (m === 'COP') {
      return `COP$ ${val.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
    }
    if (m === 'VES') {
      return `Bs. ${val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (m === 'BRL') {
      return `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `$ ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <CurrencyContext.Provider
      value={{
        monedaDefecto,
        monedasActivas,
        isMonedaActiva,
        tasaCOP,
        tasaVES,
        tasaBRL,
        autoActualizarBCV,
        bcvUltimaActualizacion,
        bcvUltimaTasa,
        bcvFechaOficial,
        cargando,
        monedaTicket,
        monedaImpresionEfectiva,
        setMonedaTicket,
        guardarMonedaTicket,
        formatoTicket,
        setFormatoTicket,
        guardarFormatoTicket,
        reloadCurrencyConfig: cargarConfig,
        actualizarTasas,
        sincronizarBCV,
        formatPrecio,
        convertirDesdeUsd,
        simboloMoneda,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => useContext(CurrencyContext);
