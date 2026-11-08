import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api';

type UsuarioInfo = {
  id: number;
  usuario: string;
};

type AuthState = {
  token: string;
  usuario: UsuarioInfo;
  roles: string[];
  permisos: string[];
};

type AuthContextValue = {
  auth: AuthState | null;
  loading: boolean;
  login: (usuario: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token') || '';
    if (!token) {
      setAuth(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await api.get('/auth/me', { timeout: 6000 });
        if (cancelled) return;
        setAuth({
          token,
          usuario: res.data.usuario,
          roles: res.data.roles || [],
          permisos: res.data.permisos || [],
        });
      } catch (err: any) {
        console.warn('No se pudo validar sesión en el servidor:', err?.message || err);
        // Si el servidor rechazó las credenciales (401), removemos el token
        if (err?.response?.status === 401) {
          localStorage.removeItem('token');
        }
        if (!cancelled) setAuth(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      auth,
      loading,
      login: async (usuario, password) => {
        const res = await api.post('/auth/login', { usuario, password });
        const token = res.data.token as string;
        localStorage.setItem('token', token);
        setAuth({
          token,
          usuario: res.data.usuario,
          roles: res.data.roles || [],
          permisos: res.data.permisos || [],
        });
      },
      logout: () => {
        localStorage.removeItem('token');
        setAuth(null);
      },
    }),
    [auth, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}

