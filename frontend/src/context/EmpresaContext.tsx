import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../api';

export interface EmpresaConfig {
  nombreTienda: string;
  sloganTienda: string;
  rifTienda: string;
  direccionTienda: string;
  telefonoTienda: string;
  mensajeTicket: string;
}

const DEFAULT_EMPRESA: EmpresaConfig = {
  nombreTienda: 'CAFETERIA SOFT',
  sloganTienda: 'Café, Helados & Dulces',
  rifTienda: '',
  direccionTienda: '',
  telefonoTienda: '',
  mensajeTicket: '¡Gracias por su visita, vuelva pronto!',
};

const STORAGE_KEY = 'cafeteriasoft_empresa_config';

function getStoredEmpresa(): EmpresaConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_EMPRESA, ...parsed };
    }
  } catch {}
  return DEFAULT_EMPRESA;
}

function saveStoredEmpresa(data: EmpresaConfig) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

export interface EmpresaContextType {
  empresa: EmpresaConfig;
  cargando: boolean;
  actualizarEmpresa: (datos: Partial<EmpresaConfig>, claveDev?: string) => Promise<{ success: boolean; mensaje?: string; error?: string }>;
  verificarClaveDev: (clave: string) => Promise<{ success: boolean; mensaje?: string }>;
  reloadEmpresa: () => Promise<void>;
}

const EmpresaContext = createContext<EmpresaContextType>({
  empresa: DEFAULT_EMPRESA,
  cargando: true,
  actualizarEmpresa: async () => ({ success: false }),
  verificarClaveDev: async () => ({ success: false }),
  reloadEmpresa: async () => {},
});

export const EmpresaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [empresa, setEmpresa] = useState<EmpresaConfig>(getStoredEmpresa);
  const [cargando, setCargando] = useState(true);

  const syncDocumentTitle = useCallback((nombre: string, slogan?: string) => {
    if (typeof document !== 'undefined') {
      const title = nombre || 'CAFETERIA SOFT';
      document.title = slogan ? `${title} | ${slogan}` : `${title} - Café, Heladería & Dulces`;
    }
  }, []);

  const reloadEmpresa = useCallback(async () => {
    try {
      const res = await api.get('/config/empresa');
      if (res.data) {
        const nueva: EmpresaConfig = {
          nombreTienda: res.data.nombreTienda || DEFAULT_EMPRESA.nombreTienda,
          sloganTienda: res.data.sloganTienda || DEFAULT_EMPRESA.sloganTienda,
          rifTienda: res.data.rifTienda || '',
          direccionTienda: res.data.direccionTienda || '',
          telefonoTienda: res.data.telefonoTienda || '',
          mensajeTicket: res.data.mensajeTicket || DEFAULT_EMPRESA.mensajeTicket,
        };
        setEmpresa(nueva);
        saveStoredEmpresa(nueva);
        syncDocumentTitle(nueva.nombreTienda, nueva.sloganTienda);
      }
    } catch (err) {
      console.warn('No se pudo cargar la configuración de empresa del servidor:', err);
    } finally {
      setCargando(false);
    }
  }, [syncDocumentTitle]);

  useEffect(() => {
    reloadEmpresa();
  }, [reloadEmpresa]);

  const verificarClaveDev = async (clave: string): Promise<{ success: boolean; mensaje?: string }> => {
    try {
      const res = await api.post(
        '/config/empresa/verificar-clave',
        { clave },
        { headers: { 'x-dev-key': clave } }
      );
      return { success: true, mensaje: res.data?.mensaje || 'Clave verificada' };
    } catch (err: any) {
      return {
        success: false,
        mensaje: err.response?.data?.mensaje || err.message || 'Clave de desarrollador incorrecta',
      };
    }
  };

  const actualizarEmpresa = async (
    datos: Partial<EmpresaConfig>,
    claveDev?: string
  ): Promise<{ success: boolean; mensaje?: string; error?: string }> => {
    try {
      const payload = {
        ...empresa,
        ...datos,
        claveDev,
      };

      const res = await api.put('/config/empresa', payload, {
        headers: claveDev ? { 'x-dev-key': claveDev } : {},
      });
      setEmpresa(payload);
      saveStoredEmpresa(payload);
      syncDocumentTitle(payload.nombreTienda, payload.sloganTienda);

      return {
        success: true,
        mensaje: res.data?.mensaje || 'Configuración guardada exitosamente',
      };
    } catch (err: any) {
      console.error('Error guardando configuración de empresa:', err);
      return {
        success: false,
        error: err.response?.data?.mensaje || err.message || 'Error al guardar configuración',
      };
    }
  };

  return (
    <EmpresaContext.Provider value={{ empresa, cargando, actualizarEmpresa, verificarClaveDev, reloadEmpresa }}>
      {children}
    </EmpresaContext.Provider>
  );
};

export const useEmpresa = () => useContext(EmpresaContext);
