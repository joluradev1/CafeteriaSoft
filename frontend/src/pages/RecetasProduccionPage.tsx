import React, { useEffect, useState } from 'react';
import api from '../api';
import { useCurrency } from '../context/CurrencyContext';
import { useCustomDialog } from '../context/CustomDialogContext';
import {
  Coffee,
  ChefHat,
  Plus,
  Trash2,
  Save,
  Search,
  Layers,
  CheckCircle2,
  AlertTriangle,
  PackagePlus,
  Flame,
  Calculator,
  Sparkles
} from 'lucide-react';

interface IngredienteLinea {
  InsumoId: number;
  InsumoCodigo?: string;
  InsumoNombre?: string;
  InsumoUnidad?: string;
  CostoUnitarioUSD?: number;
  ExistenciaInsumo?: number;
  CantidadRequerida: number;
  MermaPorcentaje: number;
  EsOpcional: boolean;
  GrupoModificador?: string;
  Notas?: string;
}

export const RecetasProduccionPage: React.FC = () => {
  const { formatPrecio, tasaCOP, tasaVES, monedaDefecto } = useCurrency();
  const { toast } = useCustomDialog();

  const [tabActiva, setTabActiva] = useState<'RECETAS' | 'PRODUCCION'>('RECETAS');
  const [catalogoCompleto, setCatalogoCompleto] = useState<any[]>([]);
  const [recetasResumen, setRecetasResumen] = useState<any[]>([]);
  const [ordenesProduccion, setOrdenesProduccion] = useState<any[]>([]);
  const [cargando, setCargando] = useState<boolean>(false);

  // Estado del Editor de Receta
  const [productoSelId, setProductoSelId] = useState<number | ''>('');
  const [tipoArticuloReceta, setTipoArticuloReceta] = useState<'PREPARADO' | 'PRODUCCION'>('PREPARADO');
  const [unidadProducto, setUnidadProducto] = useState<string>('und');
  const [rendimientoLote, setRendimientoLote] = useState<number>(1);
  const [precioVentaDirectoCOP, setPrecioVentaDirectoCOP] = useState<string>('');
  const [ingredientes, setIngredientes] = useState<IngredienteLinea[]>([]);
  const [insumoParaAgregarId, setInsumoParaAgregarId] = useState<number | ''>('');
  const [cantidadInsumoNueva, setCantidadInsumoNueva] = useState<string>('1');
  const [mermaInsumoNueva, setMermaInsumoNueva] = useState<string>('0');
  const [esOpcionalNuevo, setEsOpcionalNuevo] = useState<boolean>(false);
  const [guardandoReceta, setGuardandoReceta] = useState<boolean>(false);
  const [busquedaReceta, setBusquedaReceta] = useState<string>('');

  // Estado para Orden de Producción Interna (Horneado / Elaboración)
  const [prodArticuloId, setProdArticuloId] = useState<number | ''>('');
  const [prodCantidad, setProdCantidad] = useState<string>('12');
  const [prodObservaciones, setProdObservaciones] = useState<string>('');
  const [procesandoLote, setProcesandoLote] = useState<boolean>(false);

  const cargarTodo = async () => {
    try {
      setCargando(true);
      const [resArt, resRec, resProd] = await Promise.all([
        api.get('/articulos'),
        api.get('/cafeteria/recetas'),
        api.get('/cafeteria/produccion'),
      ]);
      setCatalogoCompleto(Array.isArray(resArt.data) ? resArt.data : []);
      setRecetasResumen(Array.isArray(resRec.data) ? resRec.data : []);
      setOrdenesProduccion(Array.isArray(resProd.data) ? resProd.data : []);
    } catch (e: any) {
      console.error('Error cargando datos de cafetería:', e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  const seleccionarProductoParaReceta = async (id: number) => {
    setProductoSelId(id);
    if (!id) {
      setIngredientes([]);
      return;
    }
    try {
      const res = await api.get(`/cafeteria/recetas/${id}`);
      const art = res.data?.articulo;
      const ings = res.data?.ingredientes || [];
      if (art) {
        setTipoArticuloReceta(art.TipoArticulo === 'PRODUCCION' ? 'PRODUCCION' : 'PREPARADO');
        setUnidadProducto(art.UnidadMedida || 'und');
        setRendimientoLote(Number(art.RendimientoLote) > 0 ? Number(art.RendimientoLote) : 1);
        const pCOP = Number(art.PrecioVentaCOP) > 0
          ? Math.round(Number(art.PrecioVentaCOP))
          : Math.round(Number(art.PrecioVentaUSD || 0) * (tasaCOP || 4000));
        setPrecioVentaDirectoCOP(pCOP > 0 ? String(pCOP) : '');
      }
      setIngredientes(
        ings.map((i: any) => ({
          InsumoId: Number(i.InsumoId),
          InsumoCodigo: i.InsumoCodigo,
          InsumoNombre: i.InsumoNombre,
          InsumoUnidad: i.InsumoUnidad || 'und',
          CostoUnitarioUSD: Number(i.CostoUnitarioUSD || 0),
          ExistenciaInsumo: Number(i.ExistenciaInsumo || 0),
          CantidadRequerida: Number(i.CantidadRequerida || 0),
          MermaPorcentaje: Number(i.MermaPorcentaje || 0),
          EsOpcional: Boolean(i.EsOpcional),
          GrupoModificador: i.GrupoModificador || '',
          Notas: i.Notas || '',
        }))
      );
    } catch (e: any) {
      toast.error('No se pudo cargar el detalle de la receta', 'Recetario');
    }
  };

  const agregarIngredienteALista = () => {
    const idIns = Number(insumoParaAgregarId);
    const cant = parseFloat(cantidadInsumoNueva);
    const merma = parseFloat(mermaInsumoNueva) || 0;
    if (!idIns || isNaN(cant) || cant <= 0) {
      toast.warning('Seleccione un insumo e indique una cantidad mayor a 0.', 'Receta');
      return;
    }
    if (idIns === Number(productoSelId)) {
      toast.warning('Un producto no puede ser ingrediente de sí mismo.', 'Receta');
      return;
    }

    const insumoCat = catalogoCompleto.find((a) => Number(a.Id) === idIns);
    if (!insumoCat) return;

    const yaExiste = ingredientes.findIndex((i) => Number(i.InsumoId) === idIns);
    if (yaExiste >= 0) {
      setIngredientes((prev) =>
        prev.map((item, idx) =>
          idx === yaExiste
            ? { ...item, CantidadRequerida: cant, MermaPorcentaje: merma, EsOpcional: esOpcionalNuevo }
            : item
        )
      );
    } else {
      setIngredientes((prev) => [
        ...prev,
        {
          InsumoId: idIns,
          InsumoCodigo: insumoCat.Codigo,
          InsumoNombre: insumoCat.Nombre,
          InsumoUnidad: insumoCat.UnidadMedida || 'und',
          CostoUnitarioUSD: Number(insumoCat.CostoCompraUSD ?? insumoCat.CostoCompra ?? 0),
          ExistenciaInsumo: Number(insumoCat.Existencia ?? 0),
          CantidadRequerida: cant,
          MermaPorcentaje: merma,
          EsOpcional: esOpcionalNuevo,
        },
      ]);
    }
    setInsumoParaAgregarId('');
    setCantidadInsumoNueva('1');
    setMermaInsumoNueva('0');
    setEsOpcionalNuevo(false);
  };

  const eliminarIngrediente = (insumoId: number) => {
    setIngredientes((prev) => prev.filter((i) => i.InsumoId !== insumoId));
  };

  // Cálculos de escandallo en tiempo real
  const costoTotalLoteUSD = ingredientes.reduce((acc, ing) => {
    if (ing.EsOpcional) return acc;
    const factorMerma = 1 + (Number(ing.MermaPorcentaje) || 0) / 100;
    return acc + Number(ing.CantidadRequerida || 0) * factorMerma * Number(ing.CostoUnitarioUSD || 0);
  }, 0);

  const rendSeguro = Number(rendimientoLote) > 0 ? Number(rendimientoLote) : 1;
  const costoUnitarioRecetaUSD = costoTotalLoteUSD / rendSeguro;
  const precioCOPNum = parseFloat(precioVentaDirectoCOP) || 0;
  const precioUSDCalculado = (tasaCOP || 4000) > 0 ? precioCOPNum / (tasaCOP || 4000) : 0;
  const margenCalculado =
    precioUSDCalculado > 0 && costoUnitarioRecetaUSD > 0
      ? ((precioUSDCalculado - costoUnitarioRecetaUSD) / precioUSDCalculado) * 100
      : 0;

  const guardarRecetaCompleta = async () => {
    if (!productoSelId) {
      toast.warning('Seleccione primero el producto al que desea configurar la receta.', 'Recetario');
      return;
    }
    try {
      setGuardandoReceta(true);
      await api.post(`/cafeteria/recetas/${productoSelId}`, {
        tipoArticulo: tipoArticuloReceta,
        unidadMedida: unidadProducto,
        rendimientoLote: rendSeguro,
        actualizarCostoArticulo: true,
        precioVentaCOP: precioCOPNum > 0 ? precioCOPNum : undefined,
        ingredientes,
      });
      toast.success('Receta guardada y costo de escandallo actualizado.', 'Recetario Cafetería');
      await cargarTodo();
    } catch (e: any) {
      toast.error(e.response?.data?.mensaje || 'Error al guardar la receta', 'Recetario');
    } finally {
      setGuardandoReceta(false);
    }
  };

  const registrarProduccion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodArticuloId || !parseFloat(prodCantidad) || parseFloat(prodCantidad) <= 0) {
      toast.warning('Seleccione un producto con receta e indique la cantidad producida.', 'Producción');
      return;
    }
    try {
      setProcesandoLote(true);
      const res = await api.post('/cafeteria/produccion', {
        articuloId: Number(prodArticuloId),
        cantidadProducida: parseFloat(prodCantidad),
        observaciones: prodObservaciones,
      });
      toast.success(res.data?.mensaje || 'Lote de producción registrado.', 'Producción Interna');
      setProdObservaciones('');
      await cargarTodo();
    } catch (err: any) {
      toast.error(err.response?.data?.mensaje || 'Error al registrar producción', 'Producción Interna');
    } finally {
      setProcesandoLote(false);
    }
  };

  const recetaSeleccionadaParaProduccion = recetasResumen.find(
    (r) => Number(r.Id) === Number(prodArticuloId)
  );

  const recetasFiltradas = recetasResumen.filter(
    (r) =>
      String(r.Nombre || '').toLowerCase().includes(busquedaReceta.toLowerCase()) ||
      String(r.Codigo || '').toLowerCase().includes(busquedaReceta.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* CABECERA */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600 uppercase tracking-wider mb-1">
            <Coffee size={15} />
            <span>Módulo Especializado Cafetería, Heladería y Pastelería</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">
            Recetario (Escandallos) y Producción Interna
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configura los ingredientes que descuenta cada café, copa de helado o postre y registra lotes de horneado/elaboración propia.
          </p>
        </div>

        <div className="flex bg-slate-100 p-1.5 rounded-xl border border-slate-200 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTabActiva('RECETAS')}
            className={`px-4 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
              tabActiva === 'RECETAS'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calculator size={15} />
            Recetario y Escandallos
          </button>
          <button
            type="button"
            onClick={() => setTabActiva('PRODUCCION')}
            className={`px-4 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
              tabActiva === 'PRODUCCION'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Flame size={15} />
            Lotes de Producción / Horneado
          </button>
        </div>
      </div>

      {tabActiva === 'RECETAS' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* COLUMNA IZQUIERDA: LISTA DE PRODUCTOS CON RECETA */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
                <ChefHat size={18} className="text-indigo-600" />
                Productos Preparados / Con Receta
              </h2>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                {recetasResumen.length} registrados
              </span>
            </div>

            <div className="relative">
              <Search size={15} className="absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar café, helado, galleta..."
                value={busquedaReceta}
                onChange={(e) => setBusquedaReceta(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {recetasFiltradas.length === 0 ? (
                <div className="text-center py-10 text-slate-400 text-xs">
                  Selecciona cualquier producto en el panel derecho para asignarle su primera receta.
                </div>
              ) : (
                recetasFiltradas.map((rec) => {
                  const activo = Number(productoSelId) === Number(rec.Id);
                  return (
                    <div
                      key={rec.Id}
                      onClick={() => seleccionarProductoParaReceta(Number(rec.Id))}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                        activo
                          ? 'bg-indigo-50/70 border-indigo-400 shadow-xs'
                          : 'bg-slate-50/60 hover:bg-slate-100/80 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-md uppercase ${
                              rec.TipoArticulo === 'PRODUCCION'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {rec.TipoArticulo === 'PRODUCCION' ? 'Lote / Vitrina' : 'Preparado al Momento'}
                          </span>
                          <h3 className="font-black text-slate-800 text-sm mt-1">{rec.Nombre}</h3>
                          <p className="text-[11px] text-slate-500 font-mono">
                            Cód: {rec.Codigo} • {rec.TotalIngredientes} ingrediente(s) • Rinde {rec.RendimientoLote} {rec.UnidadMedida}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-black text-emerald-700">
                            {formatPrecio(Number(rec.PrecioVentaUSD || 0))}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Costo: {formatPrecio(Number(rec.CostoRecetaUnitarioUSD || rec.CostoCompraUSD || 0))}
                          </div>
                          <div className="mt-1">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                Number(rec.DisponiblesPorInsumos) > 5
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              Insumos para ~{rec.DisponiblesPorInsumos} {rec.UnidadMedida}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* COLUMNA DERECHA: CONFIGURADOR DE ESCANDALLO */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                <Sparkles size={18} className="text-amber-500" />
                Configurador de Escandallo e Ingredientes
              </h2>
              <p className="text-xs text-slate-500">
                Elige un artículo del catálogo (o crea uno en Inventario) y define qué insumos consume por cada venta o lote.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                  Producto a Configurar
                </label>
                <select
                  value={productoSelId}
                  onChange={(e) => seleccionarProductoParaReceta(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Seleccione un producto del catálogo --</option>
                  {catalogoCompleto.map((art) => (
                    <option key={art.Id} value={art.Id}>
                      [{art.Codigo}] {art.Nombre} ({art.TipoArticulo || 'REVENTA'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                  Modo de Control
                </label>
                <select
                  value={tipoArticuloReceta}
                  onChange={(e) => setTipoArticuloReceta(e.target.value as any)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="PREPARADO">Preparado al Vender (Cafés/Copas)</option>
                  <option value="PRODUCCION">Producción en Lote (Galletas/Tortas)</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                  Rendimiento de la Receta
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={rendimientoLote}
                    onChange={(e) => setRendimientoLote(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black text-right outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <select
                    value={unidadProducto}
                    onChange={(e) => setUnidadProducto(e.target.value)}
                    className="p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold"
                  >
                    <option value="und">und</option>
                    <option value="porcion">porc</option>
                    <option value="bola">bola</option>
                    <option value="vaso">vaso</option>
                    <option value="g">g</option>
                    <option value="ml">ml</option>
                  </select>
                </div>
              </div>
            </div>

            {/* AGREGAR INGREDIENTE / INSUMO */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
              <span className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                Añadir Ingrediente / Insumo o Envase a la Receta
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Insumo / Materia Prima</label>
                  <select
                    value={insumoParaAgregarId}
                    onChange={(e) => setInsumoParaAgregarId(Number(e.target.value))}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Seleccione insumo (ej. Café g, Leche ml, Vaso und)...</option>
                    {catalogoCompleto
                      .filter((a) => Number(a.Id) !== Number(productoSelId))
                      .map((ins) => (
                        <option key={ins.Id} value={ins.Id}>
                          {ins.Nombre} ({ins.UnidadMedida || 'und'} - Stock: {Number(ins.Existencia || 0).toFixed(2)})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Cantidad Requerida</label>
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    value={cantidadInsumoNueva}
                    onChange={(e) => setCantidadInsumoNueva(e.target.value)}
                    placeholder="Ej: 18 (g) o 200 (ml)"
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-black text-right outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">% Merma Técnica</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={mermaInsumoNueva}
                    onChange={(e) => setMermaInsumoNueva(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-right outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={agregarIngredienteALista}
                    className="w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                  >
                    <Plus size={15} /> Incluir
                  </button>
                </div>
              </div>
            </div>

            {/* TABLA DE INGREDIENTES DE LA RECETA */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-black border-b border-slate-200">
                  <tr>
                    <th className="p-3">Ingrediente / Insumo</th>
                    <th className="p-3 text-center">Cant. Receta</th>
                    <th className="p-3 text-center">Merma %</th>
                    <th className="p-3 text-right">Costo Insumo</th>
                    <th className="p-3 text-right">Subtotal Receta</th>
                    <th className="p-3 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ingredientes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        No hay ingredientes cargados para este producto.
                      </td>
                    </tr>
                  ) : (
                    ingredientes.map((ing) => {
                      const cantReal = Number(ing.CantidadRequerida) * (1 + (Number(ing.MermaPorcentaje) || 0) / 100);
                      const subUSD = cantReal * Number(ing.CostoUnitarioUSD || 0);
                      return (
                        <tr key={ing.InsumoId} className="hover:bg-slate-50/80">
                          <td className="p-3">
                            <p className="font-bold text-slate-800">{ing.InsumoNombre}</p>
                            <span className="text-[10px] text-slate-400 font-mono">
                              Stock actual: {Number(ing.ExistenciaInsumo || 0).toFixed(2)} {ing.InsumoUnidad}
                            </span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-slate-700">
                            {ing.CantidadRequerida} {ing.InsumoUnidad}
                          </td>
                          <td className="p-3 text-center font-mono text-amber-700">
                            {Number(ing.MermaPorcentaje || 0).toFixed(1)}%
                          </td>
                          <td className="p-3 text-right font-mono text-slate-600">
                            {formatPrecio(Number(ing.CostoUnitarioUSD || 0))} / {ing.InsumoUnidad}
                          </td>
                          <td className="p-3 text-right font-mono font-black text-slate-800">
                            {formatPrecio(subUSD)}
                          </td>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => eliminarIngrediente(ing.InsumoId)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* RESUMEN FINANCIERO DEL ESCANDALLO Y BOTÓN GUARDAR */}
            <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                  Costo Unitario Calculado por Escandallo ({unidadProducto})
                </span>
                <div className="text-2xl font-black font-mono text-emerald-400">
                  {formatPrecio(costoUnitarioRecetaUSD)}{' '}
                  <span className="text-xs font-normal text-slate-300">
                    (${costoUnitarioRecetaUSD.toFixed(4)} USD)
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Margen estimado con precio actual: <strong className="text-amber-300">{margenCalculado.toFixed(1)}%</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-3 w-full sm:w-auto">
                <div>
                  <label className="block text-[10px] font-bold text-indigo-200 uppercase mb-1">
                    Precio Venta (COP$)
                  </label>
                  <input
                    type="number"
                    value={precioVentaDirectoCOP}
                    onChange={(e) => setPrecioVentaDirectoCOP(e.target.value)}
                    placeholder="Ej: 6000"
                    className="w-32 p-2.5 rounded-xl bg-white/10 border border-white/20 text-white font-mono font-black text-right text-sm outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>

                <button
                  type="button"
                  disabled={guardandoReceta || !productoSelId}
                  onClick={guardarRecetaCompleta}
                  className="px-5 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-600 text-white font-black text-xs rounded-xl flex items-center gap-2 shadow-lg transition-all cursor-pointer"
                >
                  <Save size={16} />
                  {guardandoReceta ? 'GUARDANDO...' : 'GUARDAR ESCANDALLO'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* PESTAÑA 2: ÓRDENES DE PRODUCCIÓN INTERNA / HORNEADO */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                <Flame size={18} className="text-amber-600" />
                Registrar Lote de Producción / Horneado
              </h2>
              <p className="text-xs text-slate-500">
                Suma al stock unidades terminadas (galletas, porciones de torta, helado artesanal) y descuenta automáticamente la materia prima.
              </p>
            </div>

            <form onSubmit={registrarProduccion} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                  Producto con Receta a Elaborar
                </label>
                <select
                  value={prodArticuloId}
                  onChange={(e) => setProdArticuloId(Number(e.target.value))}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="">-- Seleccione producto --</option>
                  {recetasResumen.map((r) => (
                    <option key={r.Id} value={r.Id}>
                      {r.Nombre} (Rinde base: {r.RendimientoLote} {r.UnidadMedida} • Stock actual: {r.ExistenciaActual})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                  Cantidad Total Producida ({recetaSeleccionadaParaProduccion?.UnidadMedida || 'und'})
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={prodCantidad}
                  onChange={(e) => setProdCantidad(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-base font-mono font-black text-right outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {recetaSeleccionadaParaProduccion && (
                <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2 text-xs">
                  <div className="font-black text-amber-900 uppercase text-[10px]">
                    Insumos que se descontarán de inventario:
                  </div>
                  {(recetaSeleccionadaParaProduccion.Ingredientes || []).map((ing: any) => {
                    const rend = Number(recetaSeleccionadaParaProduccion.RendimientoLote) || 1;
                    const factor = (parseFloat(prodCantidad) || 0) / rend;
                    const reqTotal =
                      Number(ing.CantidadRequerida) *
                      (1 + (Number(ing.MermaPorcentaje) || 0) / 100) *
                      factor;
                    const alcanza = Number(ing.InsumoExistencia) >= reqTotal;
                    return (
                      <div key={ing.Id} className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700">{ing.InsumoNombre}</span>
                        <span className={`font-mono font-bold ${alcanza ? 'text-emerald-700' : 'text-rose-600'}`}>
                          -{reqTotal.toFixed(2)} {ing.InsumoUnidad} (Disp: {Number(ing.InsumoExistencia).toFixed(2)})
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                  Observaciones del Lote / Turno
                </label>
                <input
                  type="text"
                  value={prodObservaciones}
                  onChange={(e) => setProdObservaciones(e.target.value)}
                  placeholder="Ej: Horneado turno mañana - Lote #1"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={procesandoLote || !prodArticuloId}
                className="w-full py-3.5 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white font-black text-xs rounded-xl flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <PackagePlus size={17} />
                {procesandoLote ? 'PROCESANDO LOTE...' : 'PROCESAR ORDEN DE PRODUCCIÓN'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-wide">
              Historial de Lotes Producidos
            </h2>
            <div className="border border-slate-200 rounded-2xl overflow-hidden overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-black border-b border-slate-200">
                  <tr>
                    <th className="p-3">Fecha</th>
                    <th className="p-3">Producto Elaborado</th>
                    <th className="p-3 text-center">Cantidad</th>
                    <th className="p-3 text-right">Costo Unit.</th>
                    <th className="p-3 text-right">Costo Total Lote</th>
                    <th className="p-3">Responsable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ordenesProduccion.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        Aún no se han registrado órdenes de producción interna.
                      </td>
                    </tr>
                  ) : (
                    ordenesProduccion.map((op) => (
                      <tr key={op.Id} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono text-[11px] text-slate-500">
                          {new Date(op.Fecha).toLocaleString('es-CO')}
                        </td>
                        <td className="p-3">
                          <p className="font-bold text-slate-800">{op.ArticuloNombre}</p>
                          <span className="text-[10px] text-slate-400">{op.Observaciones}</span>
                        </td>
                        <td className="p-3 text-center font-mono font-black text-emerald-700">
                          +{Number(op.CantidadProducida).toFixed(2)} {op.UnidadMedida}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-600">
                          {formatPrecio(Number(op.CostoUnitarioResultanteUSD || 0))}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-800">
                          {formatPrecio(Number(op.CostoTotalInsumosUSD || 0))}
                        </td>
                        <td className="p-3 text-[11px] font-semibold text-slate-600">
                          {op.UsuarioNombre || 'ADMIN'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecetasProduccionPage;
