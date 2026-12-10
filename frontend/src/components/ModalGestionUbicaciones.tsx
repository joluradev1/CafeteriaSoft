import React, { useState, useEffect } from 'react';
import { X, MapPin, Plus, Pencil, Trash2, Save, Loader2 } from 'lucide-react';
import api from '../api';
import { handleUppercaseChange } from '../utils/textUtils';
import { useCustomDialog } from '../context/CustomDialogContext';

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  onUbicacionesChange?: () => void;
}

export const ModalGestionUbicaciones: React.FC<Props> = ({
  abierto,
  alCerrar,
  onUbicacionesChange,
}) => {
  const { toast, showConfirm } = useCustomDialog();
  const [ubicaciones, setUbicaciones] = useState<any[]>([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const [editId, setEditId] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');

  const cargar = async () => {
    setCargando(true);
    try {
      const res = await api.get('/ubicaciones');
      setUbicaciones(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error('Error cargando ubicaciones:', e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (abierto) {
      cargar();
      setEditId(null);
      setNombre('');
      setDescripcion('');
    }
  }, [abierto]);

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setGuardando(true);
    try {
      if (editId) {
        await api.put(`/ubicaciones/${editId}`, {
          Nombre: nombre.trim().toUpperCase(),
          Descripcion: descripcion.trim(),
        });
        toast.success('Ubicación actualizada correctamente.', 'Ubicaciones');
      } else {
        await api.post('/ubicaciones', {
          Nombre: nombre.trim().toUpperCase(),
          Descripcion: descripcion.trim(),
        });
        toast.success('Ubicación creada correctamente.', 'Ubicaciones');
      }
      setEditId(null);
      setNombre('');
      setDescripcion('');
      await cargar();
      if (onUbicacionesChange) onUbicacionesChange();
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'No se pudo guardar la ubicación', 'Error');
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = async (u: any) => {
    const ok = await showConfirm({
      title: 'Eliminar Ubicación',
      message: `¿Seguro que deseas eliminar "${u.Nombre}"?${Number(u.TotalArticulos) > 0 ? `\n\nLos ${u.TotalArticulos} artículo(s) asignados quedarán sin ubicación.` : ''}`,
      variant: 'danger',
      confirmText: 'Sí, Eliminar',
      cancelText: 'Cancelar',
    });
    if (!ok) return;

    try {
      await api.delete(`/ubicaciones/${u.Id}`);
      toast.success(`Ubicación "${u.Nombre}" eliminada.`, 'Ubicaciones');
      await cargar();
      if (onUbicacionesChange) onUbicacionesChange();
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al eliminar', 'Error');
    }
  };

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-white w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300">
              <MapPin size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black uppercase tracking-tight">
                Gestión de Ubicaciones Físicas
              </h2>
              <p className="text-[11px] text-slate-400">
                Crea estantes, vitrinas, neveras o depósitos para agilizar el conteo de inventario
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <form onSubmit={handleGuardar} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                  Nombre de Ubicación *
                </label>
                <input
                  type="text"
                  required
                  placeholder="EJ: ESTANTE 1, VITRINA 2, NEVERA 1"
                  value={nombre}
                  onChange={(e) => handleUppercaseChange(e, setNombre)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold uppercase text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                  Descripción / Referencia (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Pasillo central, lado izquierdo..."
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              {editId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditId(null);
                    setNombre('');
                    setDescripcion('');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancelar Edición
                </button>
              )}
              <button
                type="submit"
                disabled={guardando}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {editId ? <Save size={14} /> : <Plus size={14} />}
                {guardando ? 'Guardando...' : editId ? 'Actualizar Ubicación' : 'Agregar Ubicación'}
              </button>
            </div>
          </form>

          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            {cargando ? (
              <div className="p-8 flex items-center justify-center gap-2 text-slate-400 text-xs font-semibold">
                <Loader2 size={18} className="animate-spin text-indigo-500" />
                Cargando ubicaciones...
              </div>
            ) : ubicaciones.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs font-medium">
                Aún no hay ubicaciones creadas. Agrega tu primera ubicación arriba (ej: <strong>ESTANTE 1</strong>, <strong>NEVERA 1</strong>, <strong>VITRINA 1</strong>).
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase">
                    <th className="py-2.5 px-4">Ubicación</th>
                    <th className="py-2.5 px-4">Descripción</th>
                    <th className="py-2.5 px-4 text-center">Artículos</th>
                    <th className="py-2.5 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {ubicaciones.map((u) => (
                    <tr key={u.Id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-black text-slate-800 uppercase flex items-center gap-1.5">
                        <MapPin size={13} className="text-indigo-500 shrink-0" />
                        {u.Nombre}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{u.Descripcion || '—'}</td>
                      <td className="py-2.5 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[11px] border border-indigo-100">
                          {u.TotalArticulos || 0}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditId(u.Id);
                              setNombre(u.Nombre || '');
                              setDescripcion(u.Descripcion || '');
                            }}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 cursor-pointer"
                            title="Editar ubicación"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEliminar(u)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 cursor-pointer"
                            title="Eliminar ubicación"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
