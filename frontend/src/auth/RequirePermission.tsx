import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function RequirePermission({ code, children }: { code: string | string[]; children: React.ReactNode }) {
  const { auth } = useAuth();
  const permisos = (auth?.permisos || []).map(p => String(p).toUpperCase());
  const roles = (auth?.roles || []).map(r => String(r).toUpperCase());
  const codes = Array.isArray(code) ? code.map(c => String(c).toUpperCase()) : [String(code).toUpperCase()];
  const ok = roles.includes('MASTER') || roles.includes('ADMIN') || permisos.includes('ADMIN_CONFIG') || codes.some(c => permisos.includes(c));
  if (!ok) return <Navigate to="/" replace />;
  return <>{children}</>;
}
