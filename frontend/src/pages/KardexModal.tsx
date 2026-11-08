import React, { useState, useEffect } from 'react';
import { X, History, ArrowUpRight, ArrowDownRight, RefreshCw, User, FileText, Tag } from 'lucide-react';
import api from '../api';
import { useCurrency } from '../context/CurrencyContext';

interface KardexModalProps {
  articuloId: number;
  nombre: string;
  onClose: () => void;
}

export const KardexModal: React.FC<KardexModalProps> = ({ articuloId, nombre, onClose }) => {
  const { formatPrecio } = useCurrency();
  const [movimientos, setMovimientos] = useState<any[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);

  const cargarHistorial = async () => {
    setCargando(true);
    try {
      const res = await api.get(`/articulos/kardex/${articuloId}`);
      setMovimientos(res.data || []);
    } catch (err) {
      console.error('Error al cargar kardex del artículo:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarHistorial();
  }, [articuloId]);

  const getTipoBadge = (tipo: string) => {
    const t = String(tipo || '').toUpperCase();
    if (t.includes('COMPRA') || t.includes('AJUSTE POSITIVO')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (t.includes('VENTA') || t.includes('AJUSTE NEGATIVO')) {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* HEADER */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600/30 border border-indigo-500/30 rounded-2xl text-indigo-400">
              <History size={22} />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight flex items-center gap-2">
                Historial de Movimientos (Kardex)
              </h2>
              <p className="text-xs text-indigo-300 font-bold uppercase tracking-wider">{nombre}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* TABLA DE MOVIMIENTOS */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Total Movimientos: <strong className="text-slate-800">{movimientos.length}</strong>
            </span>
            <button
              type="button"
              onClick={cargarHistorial}
              disabled={cargando}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              <RefreshCw size={14} className={cargando ? 'animate-spin' : ''} /> Recargar
            </button>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
            <div className="overflow-x-auto max-h-[55vh]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 z-10 bg-slate-50">
                    <th className="py-3 px-4">Fecha y Hora</th>
                    <th className="py-3 px-4">Tipo Movimiento</th>
                    <th className="py-3 px-4">Usuario</th>
                    <th className="py-3 px-4">Referencia</th>
                    <th className="py-3 px-4">Detalle / Motivo</th>
                    <th className="py-3 px-4 text-center">Cantidad</th>
                    <th className="py-3 px-4 text-right">Precio / Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {movimientos.map((m, idx) => {
                    const cant = Number(m.Cantidad || 0);
                    return (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                          {m.Fecha ? new Date(m.Fecha).toLocaleString('es-CO') : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${getTipoBadge(
                              m.Tipo
                            )}`}
                          >
                            {m.Tipo}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800 flex items-center gap-1.5">
                          <User size={13} className="text-slate-400 shrink-0" />
                          <span>{m.UsuarioMovimiento || m.Usuario || 'SISTEMA'}</span>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-indigo-600">
                          {m.Referencia || '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium">
                          {m.Detalle || '—'}
                        </td>
                        <td className="py-3 px-4 text-center font-black">
                          {cant > 0 ? (
                            <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md inline-flex items-center gap-0.5">
                              <ArrowUpRight size={13} />+{cant}
                            </span>
                          ) : cant < 0 ? (
                            <span className="text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md inline-flex items-center gap-0.5">
                              <ArrowDownRight size={13} />{cant}
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                          {m.Precio && Number(m.Precio) > 0 ? formatPrecio(m.Precio) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {movimientos.length === 0 && !cargando && (
              <div className="p-8 text-center text-slate-400 text-xs font-medium">
                No hay movimientos registrados para este artículo.
              </div>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};