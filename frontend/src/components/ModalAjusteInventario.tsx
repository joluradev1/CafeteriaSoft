import React, { useState, useEffect } from 'react';
import { X, ArrowUpRight, ArrowDownRight, Package, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import api from '../api';
import { NumericInput } from './NumericInput';

interface ModalAjusteInventarioProps {
  abierto: boolean;
  alCerrar: () => void;
  articuloInicial?: any;
  onSuccess?: () => void;
}

export const ModalAjusteInventario: React.FC<ModalAjusteInventarioProps> = ({
  abierto,
  alCerrar,
  articuloInicial,
  onSuccess,
}) => {
  const [articulos, setArticulos] = useState<any[]>([]);
  const [articuloId, setArticuloId] = useState<number | ''>('');
  const [articuloSel, setArticuloSel] = useState<any>(null);
  const [tipo, setTipo] = useState<'POSITIVO' | 'NEGATIVO'>('POSITIVO');
  const [cantidad, setCantidad] = useState<string>('1');
  const [motivo, setMotivo] = useState<string>('Conteo físico / Inventario inicial');
  const [almacenId, setAlmacenId] = useState<number>(4);
  const [busqueda, setBusqueda] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [guardando, setGuardando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const motivosPredefinidos = [
    'Conteo físico / Inventario inicial',
    'Deterioro / Daño de mercancía',
    'Vencimiento / Caducidad',
    'Merma / Pérdida',
    'Muestra médica / Promoción',
    'Corrección por error de digitación',
    'Devolución de cliente no registrada',
    'Otro motivo'
  ];

  const cargarArticulos = async () => {
    setLoading(true);
    try {
      const res = await api.get('/articulos');
      setArticulos(res.data || []);
    } catch (err: any) {
      console.error('Error al cargar artículos para ajuste:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (abierto) {
      setError(null);
      setMensaje(null);
      cargarArticulos();
      if (articuloInicial) {
        const id = articuloInicial.ArticuloId || articuloInicial.Id || articuloInicial.id;
        setArticuloId(Number(id) || '');
        setArticuloSel(articuloInicial);
      } else {
        setArticuloId('');
        setArticuloSel(null);
      }
      setTipo('POSITIVO');
      setCantidad('1');
      setMotivo('Conteo físico / Inventario inicial');
      setAlmacenId(4);
    }
  }, [abierto, articuloInicial]);

  useEffect(() => {
    if (articuloId && articulos.length > 0) {
      const encon = articulos.find((a) => Number(a.Id) === Number(articuloId));
      if (encon) setArticuloSel(encon);
    }
  }, [articuloId, articulos]);

  if (!abierto) return null;

  const articulosFiltrados = articulos.filter(
    (a) =>
      (a.Nombre || '').toLowerCase().includes(busqueda.toLowerCase()) ||
      (a.Codigo || '').toLowerCase().includes(busqueda.toLowerCase())
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMensaje(null);

    const cantNum = parseFloat(cantidad);
    if (!articuloId) {
      setError('Debes seleccionar un artículo para ajustar.');
      return;
    }
    if (!cantNum || cantNum <= 0 || isNaN(cantNum)) {
      setError('Ingresa una cantidad válida mayor a cero.');
      return;
    }
    if (!motivo.trim()) {
      setError('Debes ingresar un motivo o justificación para el ajuste.');
      return;
    }

    const stockActual = Number(articuloSel?.Existencia || 0);
    if (tipo === 'NEGATIVO' && cantNum > stockActual) {
      setError(`No se puede realizar un ajuste negativo de ${cantNum} unidades. El stock actual es de ${stockActual} unidades.`);
      return;
    }

    setGuardando(true);
    try {
      const res = await api.post('/articulos/ajuste-inventario', {
        articuloId: Number(articuloId),
        tipo,
        cantidad: cantNum,
        motivo: motivo.trim(),
        almacenId
      });

      setMensaje(res.data.mensaje || 'Ajuste de inventario registrado correctamente.');
      if (onSuccess) onSuccess();
      setTimeout(() => {
        alCerrar();
      }, 1500);
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || err?.message || 'Error al procesar el ajuste.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* HEADER */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600/30 border border-indigo-500/30 rounded-2xl text-indigo-400">
              <Package size={22} />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight">Ajuste de Inventario (Entrada / Salida)</h2>
              <p className="text-xs text-slate-400">Ajuste de existencias por conteo o merma</p>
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

        {/* CONTENIDO FORMULARIO */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {mensaje && (
            <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-bold animate-fadeIn">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>{mensaje}</span>
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-2xl flex items-center gap-3 text-rose-800 text-xs font-bold animate-fadeIn">
              <AlertCircle size={18} className="text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* SELECCIÓN DE ARTÍCULO */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Artículo a Ajustar *
            </label>
            {articuloInicial ? (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-800 uppercase">{articuloInicial.Producto || articuloInicial.Nombre}</div>
                  <div className="text-[10px] font-mono text-indigo-600 font-bold">{articuloInicial.Codigo || articuloInicial.codigo}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Stock Actual</div>
                  <div className="text-sm font-black text-slate-800">{articuloInicial.Existencia ?? 'N/A'}</div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Filtrar producto por nombre o código..."
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
                <select
                  className="w-full text-xs font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                  value={articuloId}
                  onChange={(e) => setArticuloId(e.target.value ? Number(e.target.value) : '')}
                >
                  <option value="">-- Seleccionar Artículo --</option>
                  {articulosFiltrados.map((a) => (
                    <option key={a.Id} value={a.Id}>
                      {a.Nombre} [{a.Codigo}] — Stock: {a.Existencia || 0}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* TIPO DE AJUSTE (+ ENTRADA / - SALIDA) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Tipo de Ajuste *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTipo('POSITIVO')}
                className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all ${
                  tipo === 'POSITIVO'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/20'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <ArrowUpRight size={18} />
                Entrada Positiva (+)
              </button>

              <button
                type="button"
                onClick={() => setTipo('NEGATIVO')}
                className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all ${
                  tipo === 'NEGATIVO'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-md shadow-rose-600/20'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <ArrowDownRight size={18} />
                Salida Negativa (-)
              </button>
            </div>
          </div>

          {/* ALMACÉN Y CANTIDAD */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Almacén *
              </label>
              <select
                className="w-full text-xs font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                value={almacenId}
                onChange={(e) => setAlmacenId(Number(e.target.value))}
              >
                <option value={4}>Almacén Central</option>
                <option value={1}>Almacén Sucursal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Cantidad a Ajustar *
              </label>
              <NumericInput
                min="0.01"
                step="any"
                className="w-full text-xs font-mono font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                placeholder="Ej. 5"
              />
            </div>
          </div>

          {/* RESUMEN PREVISTO DEL STOCK */}
          {articuloSel && (
            <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl text-xs flex items-center justify-between">
              <span className="font-semibold text-slate-600">Stock Resultante Estimado:</span>
              <span className="font-black text-indigo-700 text-sm">
                {Number(articuloSel.Existencia || 0)} {tipo === 'POSITIVO' ? '+' : '-'} {parseFloat(cantidad) || 0} ={' '}
                <strong className="underline">
                  {Math.max(0, Number(articuloSel.Existencia || 0) + (tipo === 'POSITIVO' ? (parseFloat(cantidad) || 0) : -(parseFloat(cantidad) || 0)))}
                </strong>
              </span>
            </div>
          )}

          {/* MOTIVO / JUSTIFICACIÓN */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Motivo o Justificación *
            </label>
            <select
              className="w-full text-xs font-semibold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 mb-2 outline-none focus:ring-2 focus:ring-indigo-500"
              value={motivosPredefinidos.includes(motivo) ? motivo : 'Otro motivo'}
              onChange={(e) => {
                if (e.target.value !== 'Otro motivo') {
                  setMotivo(e.target.value);
                } else {
                  setMotivo('');
                }
              }}
            >
              {motivosPredefinidos.map((m, idx) => (
                <option key={idx} value={m}>
                  {m}
                </option>
              ))}
            </select>

            {(!motivosPredefinidos.includes(motivo) || motivo === '') && (
              <textarea
                rows={2}
                placeholder="Escribe el motivo detallado del ajuste de inventario..."
                className="w-full text-xs p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
              />
            )}
          </div>

          {/* FOOTER BOTONES */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={alCerrar}
              disabled={guardando}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando || !articuloId}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 flex items-center gap-2 transition-all disabled:opacity-50"
            >
              {guardando ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Guardando...
                </>
              ) : (
                'Confirmar Ajuste'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
