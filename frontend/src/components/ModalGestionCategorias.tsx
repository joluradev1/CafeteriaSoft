import React, { useState, useEffect } from 'react';
import { X, FolderPlus, Edit2, Trash2, Check, AlertCircle, RefreshCw, Layers } from 'lucide-react';
import api from '../api';
import { NumericInput } from './NumericInput';
import { useCustomDialog } from '../context/CustomDialogContext';
import { handleUppercaseChange } from '../utils/textUtils';

interface CategoriaData {
  Id: number;
  Codigo: string;
  Nombre: string;
  PorcentajeUtilidad: number;
  Activo: boolean;
  TotalArticulos?: number;
}

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  onCategoriasChange?: () => void;
}

export const ModalGestionCategorias: React.FC<Props> = ({ abierto, alCerrar, onCategoriasChange }) => {
  const { showConfirm } = useCustomDialog();
  const [categorias, setCategorias] = useState<CategoriaData[]>([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Formulario nueva / editar categoría
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [porcentajeUtilidad, setPorcentajeUtilidad] = useState('30');

  const cargarCategorias = async () => {
    setCargando(true);
    try {
      const res = await api.get('/categorias');
      setCategorias(res.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || 'Error al cargar categorías');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (abierto) {
      setError(null);
      setMensaje(null);
      limpiarFormulario();
      cargarCategorias();
    }
  }, [abierto]);

  const limpiarFormulario = () => {
    setEditandoId(null);
    setNombre('');
    setCodigo('');
    setPorcentajeUtilidad('30');
  };

  const iniciarEdicion = (cat: CategoriaData) => {
    setEditandoId(cat.Id);
    setNombre(cat.Nombre);
    setCodigo(cat.Codigo || '');
    setPorcentajeUtilidad(String(cat.PorcentajeUtilidad || 30));
    setError(null);
    setMensaje(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMensaje(null);

    const nomLimpio = nombre.trim().toUpperCase();
    if (!nomLimpio) {
      setError('El nombre de la categoría es obligatorio.');
      return;
    }

    const utilidadNum = parseFloat(porcentajeUtilidad);
    if (isNaN(utilidadNum) || utilidadNum < 0) {
      setError('El porcentaje de utilidad debe ser un número mayor o igual a 0.');
      return;
    }

    setGuardando(true);
    try {
      const payload = {
        Nombre: nomLimpio,
        Codigo: codigo.trim().toUpperCase() || nomLimpio.substring(0, 3),
        PorcentajeUtilidad: utilidadNum,
      };

      if (editandoId) {
        await api.put(`/categorias/${editandoId}`, payload);
        setMensaje(`Categoría "${nomLimpio}" actualizada exitosamente.`);
      } else {
        await api.post('/categorias', payload);
        setMensaje(`Categoría "${nomLimpio}" creada con ${utilidadNum}% de utilidad.`);
      }

      limpiarFormulario();
      await cargarCategorias();
      if (onCategoriasChange) onCategoriasChange();
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || 'Error al guardar categoría.');
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = async (cat: CategoriaData) => {
    const confirmar = await showConfirm({
      title: 'Eliminar Categoría',
      message: `¿Estás seguro de eliminar la categoría "${cat.Nombre}"?`,
      variant: 'danger',
      confirmText: 'Sí, Eliminar',
      cancelText: 'Cancelar'
    });
    if (!confirmar) return;

    setError(null);
    setMensaje(null);
    try {
      await api.delete(`/categorias/${cat.Id}`);
      setMensaje(`Categoría "${cat.Nombre}" eliminada correctamente.`);
      await cargarCategorias();
      if (onCategoriasChange) onCategoriasChange();
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || 'No se pudo eliminar la categoría.');
    }
  };

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* HEADER */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600/30 border border-indigo-500/30 rounded-2xl text-indigo-400">
              <Layers size={22} />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight">Gestión de Categorías de Artículos</h2>
              <p className="text-xs text-slate-400">Define las categorías y sus porcentajes de utilidad por defecto</p>
            </div>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* CONTENIDO */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {mensaje && (
            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-bold">
              <Check size={18} className="text-emerald-600 shrink-0" />
              <span>{mensaje}</span>
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 p-3 rounded-2xl flex items-center gap-3 text-rose-800 text-xs font-bold">
              <AlertCircle size={18} className="text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* FORMULARIO CREAR / EDITAR */}
          <form onSubmit={handleSubmit} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-xs font-black text-slate-700 uppercase tracking-wide flex items-center gap-2">
                <FolderPlus size={16} className="text-indigo-600" />
                {editandoId ? 'Editar Categoría' : 'Nueva Categoría'}
              </span>
              {editandoId && (
                <button
                  type="button"
                  onClick={limpiarFormulario}
                  className="text-xs text-indigo-600 font-bold hover:underline"
                >
                  Cancelar Edición
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Código
                </label>
                <input
                  type="text"
                  placeholder="Ej. VIV"
                  maxLength={10}
                  className="w-full text-xs font-mono font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 uppercase"
                  value={codigo}
                  onChange={(e) => handleUppercaseChange(e, setCodigo)}
                />
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Nombre de Categoría *
                </label>
                <input
                  type="text"
                  placeholder="Ej. VÍVERES Y ABARROTES"
                  className="w-full text-xs font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 uppercase"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  required
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                  Utilidad Base (%) *
                </label>
                <div className="relative">
                  <NumericInput
                    min="0"
                    step="0.5"
                    className="w-full text-xs font-mono font-bold p-2.5 pr-8 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 text-right"
                    value={porcentajeUtilidad}
                    onChange={(e) => setPorcentajeUtilidad(e.target.value)}
                    placeholder="30"
                    required
                  />
                  <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-400">%</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={guardando || !nombre.trim()}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                {guardando ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" /> Guardando...
                  </>
                ) : editandoId ? (
                  'Actualizar Categoría'
                ) : (
                  '+ Guardar Categoría'
                )}
              </button>
            </div>
          </form>

          {/* LISTA DE CATEGORÍAS */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-slate-700 uppercase tracking-wide">
                Categorías Registradas ({categorias.length})
              </span>
            </div>

            {cargando ? (
              <div className="text-center py-8 text-slate-400 font-bold text-xs flex items-center justify-center gap-2">
                <RefreshCw size={16} className="animate-spin text-indigo-600" />
                Cargando categorías...
              </div>
            ) : categorias.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                No hay categorías registradas.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                <div className="grid grid-cols-12 bg-slate-100/70 p-3 text-[10px] font-black uppercase text-slate-500 tracking-wider">
                  <div className="col-span-2">Código</div>
                  <div className="col-span-5">Categoría</div>
                  <div className="col-span-2 text-center">Utilidad</div>
                  <div className="col-span-1 text-center">Arts.</div>
                  <div className="col-span-2 text-right">Acciones</div>
                </div>

                {categorias.map((cat) => (
                  <div
                    key={cat.Id}
                    className="grid grid-cols-12 p-3 items-center hover:bg-slate-50 text-xs transition-colors"
                  >
                    <div className="col-span-2 font-mono font-bold text-indigo-600">
                      {cat.Codigo || '---'}
                    </div>
                    <div className="col-span-5 font-bold text-slate-800 uppercase">
                      {cat.Nombre}
                    </div>
                    <div className="col-span-2 text-center font-mono font-black text-emerald-600 bg-emerald-50 py-1 rounded-lg">
                      {cat.PorcentajeUtilidad}%
                    </div>
                    <div className="col-span-1 text-center font-bold text-slate-500">
                      {cat.TotalArticulos || 0}
                    </div>
                    <div className="col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => iniciarEdicion(cat)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                        title="Editar categoría"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEliminar(cat)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Eliminar categoría"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={alCerrar}
            className="px-5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
