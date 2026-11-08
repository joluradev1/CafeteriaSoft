import React, { useState, useEffect } from 'react';
import api from '../api';
import { FileText, X, Trash2, ArrowRight, Calendar, User, Search, Loader2, AlertCircle } from 'lucide-react';
import { useCustomDialog } from '../context/CustomDialogContext';

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  onSeleccionar: (borrador: any) => void;
}

export const ModalFacturasPendientes: React.FC<Props> = ({ abierto, alCerrar, onSeleccionar }) => {
  const { toast, showConfirm } = useCustomDialog();
  const [borradores, setBorradores] = useState<any[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [busqueda, setBusqueda] = useState<string>('');
  const [eliminandoId, setEliminandoId] = useState<number | null>(null);

  const cargarBorradores = async () => {
    try {
      setCargando(true);
      const res = await api.get('/compras/borradores');
      setBorradores(Array.isArray(res.data) ? res.data : []);
    } catch (error: any) {
      console.error("Error al cargar borradores:", error);
      toast.error("No se pudieron cargar las facturas pendientes.", "Facturas Pendientes");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (abierto) {
      cargarBorradores();
    }
  }, [abierto]);

  if (!abierto) return null;

  const borradoresFiltrados = borradores.filter((b: any) => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return true;
    const num = (b.NumeroFactura || '').toLowerCase();
    const ctrl = (b.Control || '').toLowerCase();
    const prov = (b.ProveedorNombre || '').toLowerCase();
    const rif = (b.ProveedorDocumento || '').toLowerCase();
    return num.includes(q) || ctrl.includes(q) || prov.includes(q) || rif.includes(q);
  });

  const handleEliminar = async (e: React.MouseEvent, id: number, numFactura: string) => {
    e.stopPropagation();
    const confirmado = await showConfirm({
      title: 'Eliminar Factura Pendiente',
      message: `¿Estás seguro de que deseas eliminar el borrador de la factura N° ${numFactura}? Esta acción no se puede deshacer.`,
      variant: 'danger',
      confirmText: 'Sí, Eliminar Borrador',
      cancelText: 'Cancelar'
    });

    if (!confirmado) return;

    try {
      setEliminandoId(id);
      await api.delete(`/compras/borradores/${id}`);
      toast.success("Borrador eliminado correctamente.", "Facturas Pendientes");
      setBorradores(prev => prev.filter(b => b.Id !== id));
    } catch (error: any) {
      toast.error(error.response?.data?.mensaje || "Error al eliminar el borrador.", "Facturas Pendientes");
    } finally {
      setEliminandoId(null);
    }
  };

  const handleSeleccionar = async (borrador: any) => {
    try {
      // Obtener el detalle estructurado
      const res = await api.get(`/compras/borradores/${borrador.Id}`);
      onSeleccionar(res.data);
      alCerrar();
    } catch (error: any) {
      toast.error("No se pudo cargar el detalle del borrador.", "Facturas Pendientes");
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex justify-center items-center z-[999] p-3 sm:p-4 overflow-hidden">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* Cabecera */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
              <FileText size={20} />
            </div>
            <div>
              <h3 className="font-black text-slate-800 text-sm sm:text-base uppercase tracking-tight">
                Facturas de Compra Pendientes
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Borradores guardados pendientes por procesar al inventario
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            className="hover:bg-slate-200 text-slate-400 hover:text-slate-700 p-2 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Buscador */}
        <div className="p-4 bg-white border-b border-slate-100 shrink-0">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input
              type="text"
              placeholder="Buscar por N° factura, control o proveedor..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white font-medium"
            />
          </div>
        </div>

        {/* Lista de Borradores */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1 bg-slate-50/50">
          {cargando ? (
            <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
              <Loader2 className="animate-spin text-indigo-600" size={28} />
              <p className="text-xs font-bold">Cargando facturas pendientes...</p>
            </div>
          ) : borradoresFiltrados.length === 0 ? (
            <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
              <AlertCircle size={32} className="text-slate-300" />
              <p className="text-sm font-bold text-slate-600">No hay facturas pendientes</p>
              <p className="text-xs text-slate-400 max-w-sm">
                Cuando guardes una factura sin procesar para continuarla más tarde, aparecerá en esta sección.
              </p>
            </div>
          ) : (
            borradoresFiltrados.map((b: any) => {
              const moneda = b.Moneda || 'USD';
              const simbolo = moneda === 'VES' ? 'Bs.' : moneda === 'COP' ? 'COP$' : '$';
              const totalNum = Number(b.Total) || 0;
              const totalUSD = Number(b.TotalUSD) || (b.TasaCambio > 0 ? totalNum / b.TasaCambio : totalNum);
              const cantItems = b.CantidadItems || 0;
              const fechaStr = b.FechaDocumento ? new Date(b.FechaDocumento).toLocaleDateString('es-VE') : '';

              return (
                <div
                  key={b.Id}
                  onClick={() => handleSeleccionar(b)}
                  className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md hover:border-indigo-300 transition-all cursor-pointer flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 group"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-slate-900 text-sm sm:text-base">
                        Factura N° {b.NumeroFactura}
                      </span>
                      {b.Control && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 font-mono font-bold px-2 py-0.5 rounded-md">
                          Ctrl: {b.Control}
                        </span>
                      )}
                      <span className="text-[10px] bg-amber-100 text-amber-800 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        Pendiente
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="flex items-center gap-1 font-semibold text-slate-700">
                        <User size={13} className="text-indigo-600" />
                        {b.ProveedorNombre || 'Proveedor sin nombre'}
                      </span>
                      {fechaStr && (
                        <span className="flex items-center gap-1 text-slate-400">
                          <Calendar size={13} /> {fechaStr}
                        </span>
                      )}
                      <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-[11px]">
                        {cantItems} {cantItems === 1 ? 'producto' : 'productos'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
                    <div className="text-left sm:text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Total Factura</p>
                      <p className="font-black text-slate-900 text-base sm:text-lg leading-tight font-mono">
                        {simbolo} {totalNum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      {moneda !== 'USD' && (
                        <p className="text-[10px] text-slate-400 font-mono font-bold">
                          ≈ ${totalUSD.toFixed(2)} USD
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 ml-2">
                      <button
                        type="button"
                        title="Eliminar borrador"
                        disabled={eliminandoId === b.Id}
                        onClick={(e) => handleEliminar(e, b.Id, b.NumeroFactura)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors disabled:opacity-50"
                      >
                        <Trash2 size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSeleccionar(b)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 sm:px-4 py-2 rounded-xl flex items-center gap-1.5 text-xs shadow-xs group-hover:translate-x-0.5 transition-all"
                      >
                        <span>Cargar</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500 shrink-0">
          <span>{borradoresFiltrados.length} facturas pendientes</span>
          <button
            type="button"
            onClick={alCerrar}
            className="px-4 py-1.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition-colors shadow-xs"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
