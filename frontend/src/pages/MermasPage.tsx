import React, { useEffect, useState } from 'react';
import api from '../api';
import { useCurrency } from '../context/CurrencyContext';
import { useCustomDialog } from '../context/CustomDialogContext';
import {
  AlertOctagon,
  IceCream,
  Coffee,
  Trash2,
  Calendar,
  PlusCircle,
  Filter,
  TrendingDown,
  Gift,
  UserCheck,
  Clock
} from 'lucide-react';

const TIPOS_MERMA = [
  { codigo: 'DERRETIMIENTO_HELADO', label: 'Derretimiento / Merma de Helado', color: 'bg-sky-100 text-sky-800 border-sky-200' },
  { codigo: 'VENCIMIENTO', label: 'Caducidad / Vencimiento (Repostería/Lácteos)', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  { codigo: 'PREPARACION_BARISTA', label: 'Calibración Molino / Purga Barista', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  { codigo: 'DEGUSTACION', label: 'Degustación a Clientes (Heladería/Café)', color: 'bg-purple-100 text-purple-800 border-purple-200' },
  { codigo: 'ROTURA_DANO', label: 'Rotura de Conos / Vasos / Empaques', color: 'bg-orange-100 text-orange-800 border-orange-200' },
  { codigo: 'CONSUMO_PERSONAL', label: 'Consumo Interno / Personal Autorizado', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
];

export const MermasPage: React.FC = () => {
  const { formatPrecio } = useCurrency();
  const { toast } = useCustomDialog();

  const [articulos, setArticulos] = useState<any[]>([]);
  const [mermas, setMermas] = useState<any[]>([]);
  const [resumen, setResumen] = useState<any>({
    totalRegistros: 0,
    totalCostoUSD: 0,
    porTipo: {},
  });

  // Formulario de registro de merma
  const [articuloId, setArticuloId] = useState<number | ''>('');
  const [tipoMerma, setTipoMerma] = useState<string>('DERRETIMIENTO_HELADO');
  const [cantidad, setCantidad] = useState<string>('1');
  const [motivo, setMotivo] = useState<string>('');
  const [descontarReceta, setDescontarReceta] = useState<boolean>(true);
  const [guardando, setGuardando] = useState<boolean>(false);

  // Filtros
  const [desde, setDesde] = useState<string>('');
  const [hasta, setHasta] = useState<string>('');
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');

  const cargarDatos = async () => {
    try {
      const [resArt, resMermas] = await Promise.all([
        api.get('/articulos'),
        api.get('/cafeteria/mermas', {
          params: {
            desde: desde || undefined,
            hasta: hasta || undefined,
            tipoMerma: filtroTipo !== 'TODOS' ? filtroTipo : undefined,
          },
        }),
      ]);
      setArticulos(Array.isArray(resArt.data) ? resArt.data : []);
      setMermas(Array.isArray(resMermas.data?.mermas) ? resMermas.data.mermas : []);
      if (resMermas.data?.resumen) setResumen(resMermas.data.resumen);
    } catch (e: any) {
      console.error('Error cargando mermas:', e);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, [desde, hasta, filtroTipo]);

  const articuloSeleccionado = articulos.find((a) => Number(a.Id) === Number(articuloId));

  const registrarMerma = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!articuloId || !parseFloat(cantidad) || parseFloat(cantidad) <= 0 || !motivo.trim()) {
      toast.warning('Complete el artículo, cantidad válida y observación/motivo.', 'Control de Mermas');
      return;
    }

    try {
      setGuardando(true);
      await api.post('/cafeteria/mermas', {
        articuloId: Number(articuloId),
        tipoMerma,
        cantidad: parseFloat(cantidad),
        motivo: motivo.trim(),
        descontarReceta,
      });
      toast.success('Merma registrada y descontada de inventario.', 'Control de Mermas');
      setCantidad('1');
      setMotivo('');
      await cargarDatos();
    } catch (err: any) {
      toast.error(err.response?.data?.mensaje || 'Error al registrar la merma', 'Control de Mermas');
    } finally {
      setGuardando(false);
    }
  };

  const getBadgeTipo = (codigo: string) => {
    const found = TIPOS_MERMA.find((t) => t.codigo === codigo);
    return found || { codigo, label: codigo, color: 'bg-slate-100 text-slate-700 border-slate-200' };
  };

  return (
    <div className="space-y-6">
      {/* CABECERA */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-rose-600 uppercase tracking-wider mb-1">
            <AlertOctagon size={15} />
            <span>Control de Desperdicios, Degustaciones y Caducidad</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">
            Gestión de Mermas y Consumo Interno
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Registra pérdidas de helado, calibración de café, productos vencidos o degustaciones para mantener el stock y la utilidad neta exactos.
          </p>
        </div>

        <div className="bg-rose-50 border border-rose-200 px-5 py-3 rounded-2xl text-right">
          <span className="text-[10px] font-black text-rose-500 uppercase block">
            Costo Total de Mermas Filtradas
          </span>
          <span className="text-2xl font-black font-mono text-rose-700">
            {formatPrecio(Number(resumen.totalCostoUSD || 0))}
          </span>
          <span className="block text-[10px] text-rose-600 font-semibold">
            {resumen.totalRegistros || 0} eventos registrados (${Number(resumen.totalCostoUSD || 0).toFixed(2)} USD)
          </span>
        </div>
      </div>

      {/* TARJETAS POR TIPO DE MERMA */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {TIPOS_MERMA.map((t) => {
          const info = resumen.porTipo?.[t.codigo] || { cantidadRegistros: 0, costoUSD: 0 };
          return (
            <div
              key={t.codigo}
              onClick={() => setFiltroTipo(filtroTipo === t.codigo ? 'TODOS' : t.codigo)}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                filtroTipo === t.codigo
                  ? 'ring-2 ring-indigo-600 bg-white shadow-sm'
                  : 'bg-white border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <span className={`inline-block text-[9px] font-black px-2 py-0.5 rounded-md border ${t.color}`}>
                {info.cantidadRegistros} reg.
              </span>
              <p className="text-[11px] font-bold text-slate-700 mt-2 line-clamp-1" title={t.label}>
                {t.label}
              </p>
              <p className="text-sm font-black font-mono text-slate-900 mt-0.5">
                {formatPrecio(Number(info.costoUSD || 0))}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* FORMULARIO DE REGISTRO */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4 self-start">
          <h2 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2 border-b border-slate-100 pb-3">
            <PlusCircle size={17} className="text-rose-600" />
            Registrar Salida por Merma
          </h2>

          <form onSubmit={registrarMerma} className="space-y-4">
            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                Categoría de Merma
              </label>
              <select
                value={tipoMerma}
                onChange={(e) => setTipoMerma(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
              >
                {TIPOS_MERMA.map((t) => (
                  <option key={t.codigo} value={t.codigo}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                Artículo o Insumo Afectado
              </label>
              <select
                value={articuloId}
                onChange={(e) => setArticuloId(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
              >
                <option value="">-- Seleccione producto o insumo --</option>
                {articulos.map((a) => (
                  <option key={a.Id} value={a.Id}>
                    [{a.Codigo}] {a.Nombre} (Stock: {Number(a.Existencia || 0).toFixed(2)} {a.UnidadMedida || 'und'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                  Cantidad ({articuloSeleccionado?.UnidadMedida || 'und'})
                </label>
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-black text-right outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-right flex flex-col justify-center">
                <span className="text-[9px] font-bold text-slate-400 uppercase">Costo Estimado</span>
                <span className="text-xs font-black font-mono text-rose-700">
                  {formatPrecio(
                    (parseFloat(cantidad) || 0) *
                      Number(articuloSeleccionado?.CostoCompraUSD ?? articuloSeleccionado?.CostoCompra ?? 0)
                  )}
                </span>
              </div>
            </div>

            {articuloSeleccionado?.TipoArticulo === 'PREPARADO' && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-amber-50 p-3 rounded-xl border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={descontarReceta}
                  onChange={(e) => setDescontarReceta(e.target.checked)}
                  className="rounded text-amber-600"
                />
                <span>Descontar automáticamente los insumos de su receta</span>
              </label>
            )}

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                Detalle / Justificación Obligatoria
              </label>
              <textarea
                rows={2}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej: 2 porciones de helado de fresa derretidas por corte eléctrico / Cucharitas de degustación turno tarde"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <button
              type="submit"
              disabled={guardando || !articuloId}
              className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              {guardando ? 'REGISTRANDO MERMA...' : 'CONFIRMAR Y DESCONTAR DE STOCK'}
            </button>
          </form>
        </div>

        {/* HISTORIAL DE MERMAS */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <TrendingDown size={17} className="text-rose-600" />
              Bitácora Auditable de Mermas
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              />
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              />
              <select
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
              >
                <option value="TODOS">Todos los tipos</option>
                {TIPOS_MERMA.map((t) => (
                  <option key={t.codigo} value={t.codigo}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-black border-b border-slate-200">
                <tr>
                  <th className="p-3">Fecha</th>
                  <th className="p-3">Artículo / Insumo</th>
                  <th className="p-3">Tipo de Merma</th>
                  <th className="p-3 text-center">Cantidad</th>
                  <th className="p-3 text-right">Costo Pérdida</th>
                  <th className="p-3">Motivo / Usuario</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mermas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No hay registros de mermas en el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  mermas.map((m) => {
                    const badge = getBadgeTipo(m.TipoMerma);
                    return (
                      <tr key={m.Id} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(m.Fecha).toLocaleString('es-CO')}
                        </td>
                        <td className="p-3">
                          <p className="font-bold text-slate-800">{m.ArticuloNombre}</p>
                          <span className="text-[10px] font-mono text-slate-400">{m.ArticuloCodigo}</span>
                        </td>
                        <td className="p-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.color}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="p-3 text-center font-mono font-black text-rose-600">
                          -{Number(m.Cantidad).toFixed(2)} {m.UnidadMedida}
                        </td>
                        <td className="p-3 text-right font-mono font-black text-slate-800">
                          {formatPrecio(Number(m.CostoTotalUSD || 0))}
                        </td>
                        <td className="p-3">
                          <p className="text-slate-700 font-medium">{m.Motivo}</p>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">
                            Por: {m.UsuarioNombre || 'ADMIN'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MermasPage;
