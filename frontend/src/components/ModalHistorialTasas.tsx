import React, { useState, useEffect, useCallback } from 'react';
import {
  History,
  X,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  Calendar,
  User,
  Tag,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Save,
  Lock
} from 'lucide-react';
import api from '../api';
import { useCurrency, type MonedaTipo } from '../context/CurrencyContext';
import { useAuth } from '../auth/AuthContext';
import { NumericInput } from './NumericInput';

interface TasaHistorialItem {
  Id: number;
  Fecha: string;
  Moneda: string;
  Tasa: number;
  TasaAnterior?: number | null;
  UsuarioId?: number | null;
  Usuario?: string | null;
  Origen: string;
  Notas?: string | null;
}

interface ModalHistorialTasasProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ModalHistorialTasas: React.FC<ModalHistorialTasasProps> = ({ isOpen, onClose }) => {
  const { auth } = useAuth();
  const userRoles = (auth?.roles || []).map((r) => String(r).toUpperCase());
  const userPermisos = (auth?.permisos || []).map((p) => String(p).toUpperCase());
  const esAdmin = userRoles.includes("ADMIN") || userPermisos.includes("ADMIN_CONFIG");

  const { tasaVES, tasaCOP, tasaBRL, isMonedaActiva, actualizarTasas, sincronizarBCV, bcvUltimaTasa, bcvFechaOficial } = useCurrency();

  const [filtroMoneda, setFiltroMoneda] = useState<string>('TODAS');
  const [items, setItems] = useState<TasaHistorialItem[]>([]);
  const [cargando, setCargando] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const pageSize = 15;

  // Estado para formulario de ajuste rápido
  const [nuevaVES, setNuevaVES] = useState<string>(String(tasaVES));
  const [nuevaCOP, setNuevaCOP] = useState<string>(String(tasaCOP));
  const [nuevaBRL, setNuevaBRL] = useState<string>(String(tasaBRL));
  const [notaAjuste, setNotaAjuste] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);
  const [sincronizandoBCV, setSincronizandoBCV] = useState<boolean>(false);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  // Sincronizar inputs cuando cambian las tasas del contexto
  useEffect(() => {
    if (isOpen) {
      setNuevaVES(String(tasaVES));
      setNuevaCOP(String(tasaCOP));
      setNuevaBRL(String(tasaBRL));
    }
  }, [tasaVES, tasaCOP, tasaBRL, isOpen]);

  const cargarHistorial = useCallback(async () => {
    setCargando(true);
    try {
      const params: any = { page, pageSize };
      if (filtroMoneda !== 'TODAS') {
        params.moneda = filtroMoneda;
      }
      const res = await api.get('/config/tasas/historial', { params });
      if (res.data) {
        setItems(res.data.items || []);
        setTotal(res.data.total || 0);
      }
    } catch (error) {
      console.error('Error cargando historial de tasas:', error);
    } finally {
      setCargando(false);
    }
  }, [filtroMoneda, page]);

  useEffect(() => {
    if (isOpen) {
      cargarHistorial();
    }
  }, [isOpen, cargarHistorial]);

  if (!isOpen) return null;

  const handleGuardarNuevaTasa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensajeExito(null);
    setMensajeError(null);

    const vVES = parseFloat(nuevaVES);
    const vCOP = parseFloat(nuevaCOP);
    const vBRL = parseFloat(nuevaBRL);

    if (isNaN(vVES) || vVES <= 0) {
      setMensajeError('La tasa en Bolívares (VES) debe ser un número válido mayor a 0');
      return;
    }

    setGuardando(true);
    try {
      const ok = await actualizarTasas(
        {
          VES: vVES,
          COP: isNaN(vCOP) || vCOP <= 0 ? undefined : vCOP,
          BRL: isNaN(vBRL) || vBRL <= 0 ? undefined : vBRL,
        },
        'AJUSTE_RAPIDO',
        notaAjuste.trim() || 'Ajuste manual de tasa'
      );

      if (ok) {
        setMensajeExito('¡Tasa de cambio actualizada y registrada en el historial correctamente!');
        setNotaAjuste('');
        await cargarHistorial();
        setTimeout(() => setMensajeExito(null), 4000);
      } else {
        setMensajeError('No se pudo guardar la tasa en el servidor.');
      }
    } catch (err: any) {
      setMensajeError(err?.message || 'Error al guardar la nueva tasa.');
    } finally {
      setGuardando(false);
    }
  };

  const handleSincronizarBCV = async () => {
    setMensajeExito(null);
    setMensajeError(null);
    setSincronizandoBCV(true);
    try {
      const res = await sincronizarBCV();
      if (res.success) {
        setMensajeExito(res.mensaje);
        if (res.tasa) {
          setNuevaVES(String(res.tasa));
        }
        await cargarHistorial();
        setTimeout(() => setMensajeExito(null), 5000);
      } else {
        setMensajeError(res.mensaje);
      }
    } catch (err: any) {
      setMensajeError(err?.message || 'Error al sincronizar con el BCV');
    } finally {
      setSincronizandoBCV(false);
    }
  };

  const totalPages = Math.ceil(total / pageSize) || 1;

  const formatFecha = (fStr: string) => {
    try {
      const d = new Date(fStr);
      return d.toLocaleString('es-VE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return fStr;
    }
  };

  const getBadgeOrigen = (origen: string) => {
    switch (origen?.toUpperCase()) {
      case 'BCV_AUTOMATICO':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">BCV Automático</span>;
      case 'BCV_MANUAL':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-teal-500/10 text-teal-400 border border-teal-500/20">BCV Sincronizado</span>;
      case 'VENTAS':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20">Venta</span>;
      case 'CONFIGURACION':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-purple-500/10 text-purple-400 border border-purple-500/20">Configuración</span>;
      case 'AJUSTE_RAPIDO':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Ajuste Rápido</span>;
      case 'INICIAL':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-500/10 text-slate-400 border border-slate-500/20">Inicial</span>;
      default:
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-500/10 text-slate-400 border border-slate-500/20">{origen || 'Sistema'}</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 md:p-6 animate-in fade-in duration-200">
      <div className="bg-[#1a1c2e] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-200">
        {/* HEADER */}
        <div className="flex items-center justify-between p-4 md:p-5 border-b border-white/10 bg-[#161828]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <History size={22} />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold text-white flex items-center gap-2">
                Historial y Ajuste de Tasas de Cambio
              </h2>
              <p className="text-xs text-slate-400">
                Registro histórico de variaciones y actualización inmediata del valor activo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* CONTENIDO SCROLLABLE */}
        <div className="p-4 md:p-6 space-y-6 overflow-y-auto">
          {/* BANNER ACTUALIZACIÓN RÁPIDA DE TASA */}
          <div className="bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-slate-900 border border-indigo-500/20 rounded-xl p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                  <DollarSign size={15} /> Tasas Activas en el Sistema
                </span>
                {bcvUltimaTasa ? (
                  <span className="text-[10px] font-semibold text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
                    Oficial BCV: {bcvUltimaTasa.toLocaleString('es-VE', { maximumFractionDigits: 4 })} Bs.
                  </span>
                ) : null}
              </div>
              {esAdmin && (
                <button
                  type="button"
                  onClick={handleSincronizarBCV}
                  disabled={sincronizandoBCV}
                  className="flex items-center gap-1.5 px-3 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                  title="Consulta y actualiza la tasa oficial del BCV en tiempo real"
                >
                  <RefreshCw size={13} className={sincronizandoBCV ? "animate-spin text-cyan-400" : "text-cyan-400"} />
                  <span>{sincronizandoBCV ? 'Consultando BCV...' : 'Sincronizar BCV'}</span>
                </button>
              )}
            </div>

            {esAdmin ? (
              <form onSubmit={handleGuardarNuevaTasa} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {isMonedaActiva('VES') && (
                    <div className="bg-black/30 border border-white/10 rounded-xl p-3 focus-within:border-indigo-400 transition-colors">
                      <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        1 USD = Bolívares (VES)
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-indigo-400">Bs.</span>
                        <NumericInput
                          step="any"
                          value={nuevaVES}
                          onChange={(e) => setNuevaVES(e.target.value)}
                          className="w-full bg-transparent text-white font-mono text-base font-bold outline-none"
                          placeholder="Ej. 820"
                          required
                        />
                      </div>
                    </div>
                  )}

                  {isMonedaActiva('COP') && (
                    <div className="bg-black/30 border border-white/10 rounded-xl p-3 focus-within:border-indigo-400 transition-colors">
                      <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        1 USD = Pesos (COP)
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-indigo-400">COP$</span>
                        <NumericInput
                          step="any"
                          value={nuevaCOP}
                          onChange={(e) => setNuevaCOP(e.target.value)}
                          className="w-full bg-transparent text-white font-mono text-base font-bold outline-none"
                          placeholder="Ej. 4000"
                        />
                      </div>
                    </div>
                  )}

                  {isMonedaActiva('BRL') && (
                    <div className="bg-black/30 border border-white/10 rounded-xl p-3 focus-within:border-indigo-400 transition-colors">
                      <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        1 USD = Reales (BRL)
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-indigo-400">R$</span>
                        <NumericInput
                          step="any"
                          value={nuevaBRL}
                          onChange={(e) => setNuevaBRL(e.target.value)}
                          className="w-full bg-transparent text-white font-mono text-base font-bold outline-none"
                          placeholder="Ej. 5.5"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    type="text"
                    value={notaAjuste}
                    onChange={(e) => setNotaAjuste(e.target.value)}
                    placeholder="Motivo o nota (ej. Tasa oficial BCV día de hoy...)"
                    className="grow bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-indigo-400"
                  />
                  <button
                    type="submit"
                    disabled={guardando}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 transition-all shrink-0 cursor-pointer"
                  >
                    <Save size={15} />
                    {guardando ? 'Guardando...' : 'Fijar Nueva Tasa'}
                  </button>
                </div>

                {mensajeExito && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-xl">
                    <CheckCircle2 size={16} className="shrink-0" />
                    <span>{mensajeExito}</span>
                  </div>
                )}
                {mensajeError && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/20 p-2.5 rounded-xl">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{mensajeError}</span>
                  </div>
                )}
              </form>
            ) : (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {isMonedaActiva('VES') && (
                    <div className="bg-black/30 border border-white/10 rounded-xl p-3">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        1 USD = Bolívares (VES)
                      </span>
                      <div className="text-emerald-400 font-mono text-base font-bold">
                        Bs. {Number(tasaVES).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  )}
                  {isMonedaActiva('COP') && (
                    <div className="bg-black/30 border border-white/10 rounded-xl p-3">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        1 USD = Pesos (COP)
                      </span>
                      <div className="text-emerald-400 font-mono text-base font-bold">
                        COP$ {Number(tasaCOP).toLocaleString('es-CO')}
                      </div>
                    </div>
                  )}
                  {isMonedaActiva('BRL') && (
                    <div className="bg-black/30 border border-white/10 rounded-xl p-3">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        1 USD = Reales (BRL)
                      </span>
                      <div className="text-emerald-400 font-mono text-base font-bold">
                        R$ {Number(tasaBRL).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  )}
                </div>
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center gap-2.5 text-xs text-amber-300 font-medium">
                  <Lock size={15} className="shrink-0 text-amber-400" />
                  <span>Modo informativo: la tasa solo puede ser ajustada de forma manual por usuarios con perfil Administrador.</span>
                </div>
              </div>
            )}
          </div>

          {/* HISTORIAL: FILTROS Y CONTROLES */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 bg-black/30 p-1 rounded-xl border border-white/10 w-fit">
              {['TODAS', 'VES', 'COP', 'BRL'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setFiltroMoneda(m);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    filtroMoneda === m
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m === 'TODAS' ? 'Todas' : m}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={cargarHistorial}
                disabled={cargando}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 border border-white/10 transition-colors"
                title="Refrescar historial"
              >
                <RefreshCw size={14} className={cargando ? 'animate-spin' : ''} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          {/* TABLA DE HISTORIAL */}
          <div className="border border-white/10 rounded-xl overflow-hidden bg-black/20">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-white/5 border-b border-white/10 text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Fecha y Hora</th>
                    <th className="py-3 px-3">Moneda</th>
                    <th className="py-3 px-4">Tasa Registrada</th>
                    <th className="py-3 px-4">Tasa Anterior / Variación</th>
                    <th className="py-3 px-3">Origen</th>
                    <th className="py-3 px-3">Usuario</th>
                    <th className="py-3 px-4">Detalle / Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {cargando && items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-slate-400">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw size={16} className="animate-spin text-indigo-400" />
                          <span>Cargando historial de tasas...</span>
                        </div>
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-slate-400">
                        No hay registros de cambios de tasa aún.
                      </td>
                    </tr>
                  ) : (
                    items.map((row) => {
                      const prev = row.TasaAnterior ? Number(row.TasaAnterior) : null;
                      const actual = Number(row.Tasa);
                      const diff = prev ? actual - prev : 0;
                      const diffPct = prev && prev > 0 ? ((actual - prev) / prev) * 100 : 0;

                      return (
                        <tr key={row.Id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3 px-4 text-slate-300 font-mono flex items-center gap-2">
                            <Calendar size={13} className="text-indigo-400 shrink-0" />
                            <span>{formatFecha(row.Fecha)}</span>
                          </td>
                          <td className="py-3 px-3 font-bold">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-mono">
                              {row.Moneda}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-white text-sm">
                            {row.Moneda === 'VES' && 'Bs. '}
                            {row.Moneda === 'COP' && 'COP$ '}
                            {row.Moneda === 'BRL' && 'R$ '}
                            {actual.toLocaleString('es-VE', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs">
                            {prev ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-400 line-through">
                                  {prev.toLocaleString('es-VE', { maximumFractionDigits: 4 })}
                                </span>
                                <ArrowRight size={11} className="text-slate-500" />
                                {diff > 0 ? (
                                  <span className="text-emerald-400 font-bold flex items-center gap-0.5">
                                    <TrendingUp size={12} />+{diffPct.toFixed(2)}%
                                  </span>
                                ) : diff < 0 ? (
                                  <span className="text-red-400 font-bold flex items-center gap-0.5">
                                    <TrendingDown size={12} />{diffPct.toFixed(2)}%
                                  </span>
                                ) : (
                                  <span className="text-slate-400">0%</span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500">-</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {getBadgeOrigen(row.Origen)}
                          </td>
                          <td className="py-3 px-3 text-slate-300">
                            {row.Usuario ? (
                              <div className="flex items-center gap-1.5">
                                <User size={12} className="text-slate-400" />
                                <span>{row.Usuario}</span>
                              </div>
                            ) : (
                              <span className="text-slate-500">Sistema</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-400 max-w-xs truncate" title={row.Notas || ''}>
                            {row.Notas || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* PAGINACIÓN */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-white/10 bg-white/2 text-xs">
                <span className="text-slate-400">
                  Mostrando página <strong className="text-white">{page}</strong> de <strong className="text-white">{totalPages}</strong> ({total} registros)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 text-white font-bold"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 text-white font-bold"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="p-4 border-t border-white/10 bg-[#161828] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

export default ModalHistorialTasas;
