import React, { useState, useEffect } from 'react';
import { 
  X, DollarSign, AlertCircle, CheckCircle2, RefreshCw, Calculator, 
  Layers, Package, Eye, ArrowRight, Settings, Check
} from 'lucide-react';
import api from '../api';
import { useCurrency, type MonedaTipo } from '../context/CurrencyContext';
import { NumericInput } from './NumericInput';
import { ModalGestionCategorias } from './ModalGestionCategorias';
import { useCustomDialog } from '../context/CustomDialogContext';

interface CategoriaOption {
  Id: number;
  Codigo: string;
  Nombre: string;
  PorcentajeUtilidad: number;
  Activo: boolean;
  TotalArticulos?: number;
}

interface ModalCorreccionPrecioProps {
  abierto: boolean;
  alCerrar: () => void;
  articuloInicial?: any;
  onSuccess?: () => void;
}

export const ModalCorreccionPrecio: React.FC<ModalCorreccionPrecioProps> = ({
  abierto,
  alCerrar,
  articuloInicial,
  onSuccess,
}) => {
  const { showConfirm } = useCustomDialog();
  const { tasaCOP, tasaVES, tasaBRL, monedaDefecto, monedasActivas, isMonedaActiva, formatPrecio } = useCurrency();
  
  // Pestaña activa: 'INDIVIDUAL' o 'CATEGORIA'
  const [tabActiva, setTabActiva] = useState<'INDIVIDUAL' | 'CATEGORIA'>('INDIVIDUAL');

  // Modal para gestionar categorías
  const [modalCategoriasAbierto, setModalCategoriasAbierto] = useState(false);

  // Listas maestras
  const [articulos, setArticulos] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<CategoriaOption[]>([]);

  // Estados Tab 1: Individual
  const [articuloId, setArticuloId] = useState<number | ''>('');
  const [articuloSel, setArticuloSel] = useState<any>(null);
  const [busqueda, setBusqueda] = useState<string>('');
  const [monedaInput, setMonedaInput] = useState<MonedaTipo>(monedaDefecto || 'USD');
  const [precioVenta, setPrecioVenta] = useState<string>('');
  const [porcentajeUtilidadIndiv, setPorcentajeUtilidadIndiv] = useState<string>('30');

  // Estados Tab 2: Categoría Masiva
  const [categoriaSeleccionadaId, setCategoriaSeleccionadaId] = useState<number | ''>('');
  const [nuevaUtilidadCategoria, setNuevaUtilidadCategoria] = useState<string>('30');
  const [actualizarDefectoCat, setActualizarDefectoCat] = useState<boolean>(true);
  const [previsualizacion, setPrevisualizacion] = useState<any[]>([]);
  const [cargandoPreview, setCargandoPreview] = useState<boolean>(false);
  const [previewRealizado, setPreviewRealizado] = useState<boolean>(false);

  // Estados generales
  const [guardando, setGuardando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Helpers para cálculo y extracción de precios de referencia
  const enconPrecio = (art: any): { usd: number; ves: number; cop: number; brl: number } => {
    if (!art) return { usd: 0, ves: 0, cop: 0, brl: 0 };
    const pUSD = Number(art.PrecioVentaUSD ?? art.PrecioVenta ?? 0);
    const pVES = Number(art.PrecioVentaVES) > 0 ? Number(art.PrecioVentaVES) : (pUSD * (tasaVES || 1));
    const pCOP = Number(art.PrecioVentaCOP) > 0 ? Number(art.PrecioVentaCOP) : (pUSD * (tasaCOP || 1));
    const pBRL = Number(art.PrecioVentaBRL) > 0 ? Number(art.PrecioVentaBRL) : (pUSD * (tasaBRL || 5.5));
    return { usd: pUSD, ves: pVES, cop: pCOP, brl: pBRL };
  };

  const obtenerPrecioEnMoneda = (precios: { usd: number; ves: number; cop: number; brl: number }, m: MonedaTipo) => {
    if (m === 'VES') return precios.ves;
    if (m === 'COP') return precios.cop;
    if (m === 'BRL') return precios.brl;
    return precios.usd;
  };

  const cargarDatos = async () => {
    try {
      const [resArts, resCats] = await Promise.all([
        api.get('/articulos'),
        api.get('/categorias'),
      ]);
      const arts = resArts.data || [];
      setArticulos(arts);
      setCategorias(resCats.data || []);
      return arts;
    } catch (err: any) {
      console.error('Error al cargar datos:', err);
      return [];
    }
  };

  useEffect(() => {
    if (abierto) {
      setError(null);
      setMensaje(null);
      setPreviewRealizado(false);
      setPrevisualizacion([]);
      const monDef = monedaDefecto || 'USD';
      setMonedaInput(monDef);

      const inicializar = async () => {
        const arts = await cargarDatos();

        if (articuloInicial) {
          setTabActiva('INDIVIDUAL');
          const id = Number(articuloInicial.ArticuloId || articuloInicial.Id || articuloInicial.id);
          setArticuloId(id || '');

          // Priorizar datos completos del catálogo si existe, o usar articuloInicial enriquecido
          const match = arts.find((a: any) => Number(a.Id) === id);
          const articuloCompleto = match ? { ...articuloInicial, ...match } : articuloInicial;
          setArticuloSel(articuloCompleto);

          const precios = enconPrecio(articuloCompleto);
          const pActual = obtenerPrecioEnMoneda(precios, monDef);
          setPrecioVenta(pActual > 0 ? (monDef === 'COP' ? String(Math.round(pActual)) : String(Number(pActual.toFixed(2)))) : '');
          
          const costo = Number(articuloCompleto.CostoCompraUSD || articuloCompleto.CostoCompra || 0);
          const utilidad = (costo > 0 && precios.usd > 0)
            ? (((precios.usd - costo) / costo) * 100).toFixed(1)
            : String(articuloCompleto.UtilidadEsperada || articuloCompleto.CategoriaUtilidad || 30);
          setPorcentajeUtilidadIndiv(utilidad);
        } else {
          setArticuloId('');
          setArticuloSel(null);
          setPrecioVenta('');
          setPorcentajeUtilidadIndiv('30');
        }
      };

      inicializar();
    }
  }, [abierto, articuloInicial, monedaDefecto]);

  // Selección de artículo desde el buscador o select
  const handleSeleccionarArticulo = (id: number | '') => {
    setArticuloId(id);
    if (!id) {
      setArticuloSel(null);
      setPrecioVenta('');
      setPorcentajeUtilidadIndiv('30');
      return;
    }
    const encontrado = articulos.find((a) => Number(a.Id) === Number(id));
    if (encontrado) {
      setArticuloSel(encontrado);
      const precios = enconPrecio(encontrado);
      const p = obtenerPrecioEnMoneda(precios, monedaInput);
      setPrecioVenta(p > 0 ? (monedaInput === 'COP' ? String(Math.round(p)) : String(Number(p.toFixed(2)))) : '');

      const costo = Number(encontrado.CostoCompraUSD || encontrado.CostoCompra || 0);
      const utilidad = (costo > 0 && precios.usd > 0)
        ? (((precios.usd - costo) / costo) * 100).toFixed(1)
        : String(encontrado.UtilidadEsperada || encontrado.CategoriaUtilidad || 30);
      setPorcentajeUtilidadIndiv(utilidad);
    }
  };

  // Cambio de moneda en Tab 1 con preservación y conversión del precio
  const handleCambiarMonedaInput = (nuevaMoneda: MonedaTipo) => {
    const valActual = parseFloat(precioVenta) || 0;
    setMonedaInput(nuevaMoneda);

    const art = articuloSel || articuloInicial;
    if (art) {
      const preciosRef = enconPrecio(art);
      const pRefAnterior = obtenerPrecioEnMoneda(preciosRef, monedaInput);
      const pRefNueva = obtenerPrecioEnMoneda(preciosRef, nuevaMoneda);

      // Si el input estaba en blanco o tenía exactamente el precio de referencia anterior
      if (!valActual || Math.abs(valActual - pRefAnterior) < 0.01) {
        setPrecioVenta(pRefNueva > 0 ? (nuevaMoneda === 'COP' ? String(Math.round(pRefNueva)) : String(Number(pRefNueva.toFixed(2)))) : '');
        return;
      }

      // Si el usuario había escrito un precio manual, convertirlo proporcionalmente
      let pUSD = valActual;
      if (monedaInput === 'COP' && tasaCOP > 0) pUSD = valActual / tasaCOP;
      else if (monedaInput === 'VES' && tasaVES > 0) pUSD = valActual / tasaVES;
      else if (monedaInput === 'BRL' && tBRL > 0) pUSD = valActual / tBRL;

      let pNueva = pUSD;
      if (nuevaMoneda === 'COP') pNueva = pUSD * (tasaCOP || 1);
      else if (nuevaMoneda === 'VES') pNueva = pUSD * (tasaVES || 1);
      else if (nuevaMoneda === 'BRL') pNueva = pUSD * (tasaBRL || 5.5);

      setPrecioVenta(nuevaMoneda === 'COP' ? String(Math.round(pNueva)) : String(Number(pNueva.toFixed(2))));
    }
  };

  // Al seleccionar una categoría en Tab 2
  useEffect(() => {
    if (categoriaSeleccionadaId && categorias.length > 0) {
      const cat = categorias.find((c) => Number(c.Id) === Number(categoriaSeleccionadaId));
      if (cat) {
        setNuevaUtilidadCategoria(String(cat.PorcentajeUtilidad || 30));
        setPreviewRealizado(false);
        setPrevisualizacion([]);
      }
    }
  }, [categoriaSeleccionadaId, categorias]);

  if (!abierto) return null;

  const articulosFiltrados = articulos.filter(
    (a) =>
      (a.Nombre || '').toLowerCase().includes(busqueda.toLowerCase()) ||
      (a.Codigo || '').toLowerCase().includes(busqueda.toLowerCase())
  );

  // Cálculos dinámicos para Tab 1 (Individual)
  const articuloActivo = articuloSel || (articuloInicial && (Number(articuloInicial.ArticuloId || articuloInicial.Id) === Number(articuloId) ? articuloInicial : null));
  const preciosReferencia = enconPrecio(articuloActivo);
  const precioActualReferencia = obtenerPrecioEnMoneda(preciosReferencia, monedaInput);

  const numIngresado = parseFloat(precioVenta) || 0;
  let calcUSD = 0;
  let calcCOP = 0;
  let calcVES = 0;
  let calcBRL = 0;
  const tBRL = tasaBRL || 5.5;

  if (monedaInput === 'COP') {
    calcCOP = numIngresado;
    calcUSD = tasaCOP > 0 ? numIngresado / tasaCOP : 0;
    calcVES = calcUSD * tasaVES;
    calcBRL = calcUSD * tBRL;
  } else if (monedaInput === 'VES') {
    calcVES = numIngresado;
    calcUSD = tasaVES > 0 ? numIngresado / tasaVES : 0;
    calcCOP = calcUSD * tasaCOP;
    calcBRL = calcUSD * tBRL;
  } else if (monedaInput === 'BRL') {
    calcBRL = numIngresado;
    calcUSD = tBRL > 0 ? numIngresado / tBRL : 0;
    calcCOP = calcUSD * tasaCOP;
    calcVES = calcUSD * tasaVES;
  } else {
    calcUSD = numIngresado;
    calcCOP = calcUSD * tasaCOP;
    calcVES = calcUSD * tasaVES;
    calcBRL = calcUSD * tBRL;
  }

  const costoUSD = articuloActivo ? Number(articuloActivo.CostoCompraUSD || articuloActivo.CostoCompra || 0) : 0;
  const margenUsd = calcUSD - costoUSD;
  const margenPorcentaje = costoUSD > 0 ? ((calcUSD - costoUSD) / costoUSD) * 100 : 0;
  const margenActualReferencia = (costoUSD > 0 && preciosReferencia.usd > 0)
    ? (((preciosReferencia.usd - costoUSD) / costoUSD) * 100)
    : Number(articuloActivo?.UtilidadEsperada || articuloActivo?.CategoriaUtilidad || 30);

  // Ajuste por % de utilidad en Tab 1
  const handleUtilidadIndivChange = (valStr: string) => {
    setPorcentajeUtilidadIndiv(valStr);
    const u = parseFloat(valStr);
    if (!isNaN(u) && u >= 0 && costoUSD > 0) {
      const nuevoPrecioUSD = costoUSD * (1 + u / 100);
      let valorEnMoneda = nuevoPrecioUSD;
      if (monedaInput === 'COP') valorEnMoneda = nuevoPrecioUSD * tasaCOP;
      else if (monedaInput === 'VES') valorEnMoneda = nuevoPrecioUSD * tasaVES;
      else if (monedaInput === 'BRL') valorEnMoneda = nuevoPrecioUSD * tBRL;

      setPrecioVenta(valorEnMoneda.toFixed(monedaInput === 'COP' ? 0 : 2));
    }
  };

  // Ajuste por precio directo en Tab 1
  const handlePrecioVentaDirectoChange = (valStr: string) => {
    setPrecioVenta(valStr);
    const p = parseFloat(valStr);
    if (!isNaN(p) && p > 0 && costoUSD > 0) {
      let pUSD = p;
      if (monedaInput === 'COP' && tasaCOP > 0) pUSD = p / tasaCOP;
      else if (monedaInput === 'VES' && tasaVES > 0) pUSD = p / tasaVES;
      else if (monedaInput === 'BRL' && tBRL > 0) pUSD = p / tBRL;

      const nuevaUtil = ((pUSD - costoUSD) / costoUSD) * 100;
      setPorcentajeUtilidadIndiv(nuevaUtil.toFixed(1));
    }
  };

  // Aplicar utilidad de la categoría en Tab 1
  const aplicarUtilidadDeCategoria = () => {
    const utilCat = articuloActivo?.CategoriaUtilidad ?? 30;
    handleUtilidadIndivChange(String(utilCat));
  };

  // Guardar Tab 1: Individual
  const handleGuardarIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMensaje(null);

    if (!articuloId) {
      setError('Debes seleccionar un artículo para corregir su precio.');
      return;
    }
    if (!numIngresado || numIngresado <= 0) {
      setError('El nuevo precio debe ser mayor a cero.');
      return;
    }

    setGuardando(true);
    try {
      const res = await api.put('/articulos/precio-venta', {
        articuloId: Number(articuloId),
        precioVenta: numIngresado,
        moneda: monedaInput,
        utilidadEsperada: parseFloat(porcentajeUtilidadIndiv) || 30,
      });

      setMensaje(res.data.mensaje || 'Precio de venta corregido exitosamente.');
      if (onSuccess) onSuccess();
      setTimeout(() => {
        alCerrar();
      }, 1500);
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || err?.message || 'Error al actualizar precio.');
    } finally {
      setGuardando(false);
    }
  };

  // Previsualizar Tab 2: Categoría
  const handlePrevisualizarCategoria = async () => {
    if (!categoriaSeleccionadaId) {
      setError('Por favor selecciona una categoría.');
      return;
    }

    const u = parseFloat(nuevaUtilidadCategoria);
    if (isNaN(u) || u < 0) {
      setError('El porcentaje de utilidad debe ser mayor o igual a 0.');
      return;
    }

    setCargandoPreview(true);
    setError(null);
    setMensaje(null);
    try {
      const res = await api.post('/articulos/previsualizar-precios-categoria', {
        categoriaId: Number(categoriaSeleccionadaId),
        nuevaUtilidad: u,
      });

      setPrevisualizacion(res.data.articulos || []);
      setPreviewRealizado(true);
      if ((res.data.articulos || []).length === 0) {
        setMensaje('Esta categoría no tiene artículos registrados aún.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || 'Error al generar la previsualización.');
    } finally {
      setCargandoPreview(false);
    }
  };

  // Guardar Tab 2: Ajuste Masivo por Categoría
  const handleAplicarCategoria = async () => {
    if (!categoriaSeleccionadaId) return;

    const u = parseFloat(nuevaUtilidadCategoria);
    const cat = categorias.find((c) => Number(c.Id) === Number(categoriaSeleccionadaId));
    const confirmMsg = `¿Está seguro de aplicar ${u}% de utilidad a todos los artículos de la categoría "${cat?.Nombre || ''}"?`;
    const ok = await showConfirm({
      title: 'Ajuste Masivo por Categoría',
      message: confirmMsg,
      variant: 'warning',
      confirmText: 'Sí, Actualizar Precios',
      cancelText: 'Cancelar',
    });
    if (!ok) return;

    setGuardando(true);
    setError(null);
    setMensaje(null);
    try {
      const res = await api.put('/articulos/ajustar-precios-categoria', {
        categoriaId: Number(categoriaSeleccionadaId),
        nuevaUtilidad: u,
        actualizarUtilidadCategoria: actualizarDefectoCat,
      });

      setMensaje(res.data.mensaje || 'Precios actualizados exitosamente.');
      if (onSuccess) onSuccess();
      await cargarDatos();
      setTimeout(() => {
        alCerrar();
      }, 2000);
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || 'Error al aplicar actualización masiva.');
    } finally {
      setGuardando(false);
    }
  };

  const categoriaActualObj = categorias.find((c) => Number(c.Id) === Number(categoriaSeleccionadaId));

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
        <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
          {/* HEADER */}
          <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-600/30 border border-emerald-500/30 rounded-2xl text-emerald-400">
                <DollarSign size={22} />
              </div>
              <div>
                <h2 className="text-base font-black tracking-tight">Ajuste y Corrección de Precios</h2>
                <p className="text-xs text-slate-400">Por artículo individual o masivo por categorías y márgenes</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalCategoriasAbierto(true)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Crear o editar categorías del sistema"
              >
                <Settings size={14} />
                Gestionar Categorías
              </button>
              <button
                type="button"
                onClick={alCerrar}
                className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* TABS DE NAVEGACIÓN */}
          <div className="flex bg-slate-100 p-1.5 border-b border-slate-200 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTabActiva('INDIVIDUAL');
                setError(null);
                setMensaje(null);
              }}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                tabActiva === 'INDIVIDUAL'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Package size={16} />
              Ajuste Individual (Por Artículo)
            </button>
            <button
              type="button"
              onClick={() => {
                setTabActiva('CATEGORIA');
                setError(null);
                setMensaje(null);
              }}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                tabActiva === 'CATEGORIA'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Layers size={16} />
              Ajuste Masivo por Categoría
            </button>
          </div>

          {/* ALERTAS */}
          <div className="px-6 pt-4">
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
          </div>

          {/* CONTENIDO PESTAÑAS */}
          <div className="p-6 overflow-y-auto flex-1">
            {/* ========================================================================= */}
            {/* PESTAÑA 1: AJUSTE INDIVIDUAL */}
            {/* ========================================================================= */}
            {tabActiva === 'INDIVIDUAL' && (
              <form onSubmit={handleGuardarIndividual} className="space-y-4">
                {/* SELECCIÓN DE ARTÍCULO Y RECUADRO DE PRECIO ACTUAL */}
                {!articuloActivo ? (
                  <div className="space-y-3">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Seleccionar Artículo a Corregir *
                    </label>
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="Buscar artículo por nombre o código..."
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 font-medium"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                      />
                      <select
                        className="w-full text-xs font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                        value={articuloId}
                        onChange={(e) => handleSeleccionarArticulo(e.target.value ? Number(e.target.value) : '')}
                      >
                        <option value="">-- Seleccionar Artículo de la lista ({articulosFiltrados.length}) --</option>
                        {articulosFiltrados.map((a) => {
                          const pUSD = Number(a.PrecioVentaUSD ?? a.PrecioVenta ?? 0);
                          const cUSD = Number(a.CostoCompraUSD ?? a.CostoCompra ?? 0);
                          return (
                            <option key={a.Id} value={a.Id}>
                              {a.Nombre} [{a.Codigo}] — P. Venta: ${pUSD.toFixed(2)} USD — Costo: ${cUSD.toFixed(2)} USD
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="p-8 text-center text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-xs font-medium">
                      Selecciona un artículo de la lista o escribe en el buscador para visualizar su precio actual de venta y ajustar su margen.
                    </div>
                  </div>
                ) : (
                  <>
                    {/* TARJETA DE ARTÍCULO Y RECUADRO DE PRECIO ACTUAL DE VENTA (REFERENCIA) */}
                    <div className="p-4 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 border border-indigo-200/80 rounded-2xl space-y-3 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        {/* Datos del producto */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="text-[10px] font-black text-indigo-700 bg-indigo-100/90 px-2 py-0.5 rounded uppercase tracking-wider">
                              Artículo Seleccionado
                            </span>
                            <span className="text-[10px] font-mono text-slate-600 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200">
                              CÓD: {articuloActivo.Codigo || articuloActivo.codigo || 'S/C'}
                            </span>
                            {articuloActivo.Existencia !== undefined && (
                              <span className="text-[10px] font-bold text-slate-600 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                                Stock: <strong className="text-slate-800">{articuloActivo.Existencia} und</strong>
                              </span>
                            )}
                          </div>

                          <h4 className="text-base sm:text-lg font-black text-slate-900 uppercase truncate" title={articuloActivo.Nombre || articuloActivo.Producto}>
                            {articuloActivo.Nombre || articuloActivo.Producto}
                          </h4>

                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            {articuloActivo.CategoriaNombre && (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-white border border-indigo-200 text-indigo-700 rounded-md">
                                Cat: {articuloActivo.CategoriaNombre} ({articuloActivo.CategoriaUtilidad || 30}% base)
                              </span>
                            )}
                            <span className="text-[10px] font-semibold text-slate-500">
                              Costo Base: <strong className="text-slate-800 font-mono">${costoUSD.toFixed(2)} USD</strong>
                            </span>
                          </div>
                        </div>

                        {/* RECUADRO DESTACADO: PRECIO ACTUAL DE VENTA (REFERENCIA) */}
                        <div className="bg-white p-3.5 rounded-xl border border-indigo-200 shadow-sm text-right shrink-0 min-w-[190px]">
                          <div className="text-[10px] font-black text-indigo-700 uppercase tracking-wide flex items-center justify-end gap-1">
                            <DollarSign size={13} className="text-indigo-600" /> Precio Actual de Venta
                          </div>
                          <div className="text-2xl font-black font-mono text-slate-900 mt-0.5">
                            {monedaInput === 'VES' && `Bs. ${precioActualReferencia.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            {monedaInput === 'USD' && `$ ${precioActualReferencia.toFixed(2)} USD`}
                            {monedaInput === 'COP' && `COP$ ${Math.round(precioActualReferencia).toLocaleString('es-CO')}`}
                            {monedaInput === 'BRL' && `R$ ${precioActualReferencia.toFixed(2)}`}
                          </div>
                          <div className="flex items-center justify-end gap-1.5 text-[10px] text-slate-500 font-mono mt-0.5">
                            {monedaInput !== 'USD' && (
                              <span>≈ ${preciosReferencia.usd.toFixed(2)} USD</span>
                            )}
                            {monedaInput === 'USD' && (
                              <span>≈ Bs. {preciosReferencia.ves.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            )}
                            <span className="bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded border border-emerald-100">
                              Margen {margenActualReferencia.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Opción para cambiar de producto cuando no vino por fila fija */}
                      {!articuloInicial && (
                        <div className="border-t border-indigo-100 pt-2 flex justify-between items-center text-xs">
                          <span className="text-[11px] text-slate-500">¿Deseas corregir otro producto?</span>
                          <button
                            type="button"
                            onClick={() => {
                              setArticuloId('');
                              setArticuloSel(null);
                              setPrecioVenta('');
                            }}
                            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                          >
                            Seleccionar otro artículo
                          </button>
                        </div>
                      )}
                    </div>

                    {/* OPCIONES DE CÁLCULO BIDIRECCIONAL: POR UTILIDAD O POR PRECIO */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
                      {/* Utilidad % */}
                      <div className="md:col-span-5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider">
                            Margen de Utilidad Deseado (%)
                          </label>
                          {articuloActivo?.CategoriaUtilidad !== undefined && (
                            <button
                              type="button"
                              onClick={aplicarUtilidadDeCategoria}
                              className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
                            >
                              Usar {articuloActivo.CategoriaUtilidad}%
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <NumericInput
                            min="0"
                            step="0.5"
                            className="w-full text-base font-mono font-black p-2.5 pr-8 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 text-right"
                            value={porcentajeUtilidadIndiv}
                            onChange={(e) => handleUtilidadIndivChange(e.target.value)}
                            placeholder="30"
                          />
                          <span className="absolute right-3 top-3 text-xs font-bold text-slate-400">%</span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Calcula automáticamente el precio sobre el costo (${costoUSD.toFixed(2)} USD).
                        </p>
                      </div>

                      {/* Moneda y Precio Final */}
                      <div className="md:col-span-7 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-[10px] font-black text-slate-600 uppercase tracking-wider">
                            Nuevo Precio de Venta Directo
                          </label>
                          {precioActualReferencia > 0 && (
                            <button
                              type="button"
                              onClick={() => setPrecioVenta(monedaInput === 'COP' ? String(Math.round(precioActualReferencia)) : String(Number(precioActualReferencia.toFixed(2))))}
                              className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
                              title="Restablecer al precio actual de referencia"
                            >
                              Restablecer al Actual
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-5 gap-2">
                          <div className="col-span-2">
                            <select
                              className="w-full text-xs font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                              value={monedaInput}
                              onChange={(e) => handleCambiarMonedaInput(e.target.value as MonedaTipo)}
                            >
                              {monedasActivas.map((m) => (
                                <option key={m} value={m}>
                                  {m === 'USD' && 'USD ($)'}
                                  {m === 'COP' && 'COP ($)'}
                                  {m === 'VES' && 'VES (Bs.)'}
                                  {m === 'BRL' && 'BRL (R$)'}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-3">
                            <NumericInput
                              min="0.01"
                              step="any"
                              className="w-full text-base font-mono font-black p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 text-right"
                              value={precioVenta}
                              onChange={(e) => handlePrecioVentaDirectoChange(e.target.value)}
                              placeholder="0.00"
                            />
                          </div>
                        </div>

                        {/* Comparativa de Variación vs Precio Actual */}
                        {precioActualReferencia > 0 && numIngresado > 0 && (
                          <div className="flex items-center justify-between text-[11px] font-semibold pt-1 border-t border-slate-200/60">
                            <span className="text-slate-500">Variación vs Actual:</span>
                            <span className={`font-mono font-bold ${
                              Math.abs(numIngresado - precioActualReferencia) < 0.01
                                ? (Math.abs(calcUSD - preciosReferencia.usd) > 0.005 ? 'text-indigo-600' : 'text-slate-600')
                                : numIngresado > precioActualReferencia
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}>
                              {Math.abs(numIngresado - precioActualReferencia) < 0.01
                                ? (Math.abs(calcUSD - preciosReferencia.usd) > 0.005
                                    ? `Sincronizará base a $${calcUSD.toFixed(2)} USD`
                                    : 'Sin variación (Precio idéntico)')
                                : numIngresado > precioActualReferencia
                                ? `+${(numIngresado - precioActualReferencia).toFixed(2)} (+${(((numIngresado / precioActualReferencia) - 1) * 100).toFixed(1)}%)`
                                : `-${(precioActualReferencia - numIngresado).toFixed(2)} (-${((1 - (numIngresado / precioActualReferencia)) * 100).toFixed(1)}%)`}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* TARJETA DE CONVERSIÓN EN TIEMPO REAL */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider border-b border-slate-200 pb-2">
                    <Calculator size={15} className="text-indigo-600" />
                    Equivalencias Multi-Moneda Resultantes
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {isMonedaActiva('USD') && (
                      <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center">
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Dólares (USD)</span>
                        <span className="text-sm font-mono font-black text-slate-800">${calcUSD.toFixed(2)}</span>
                      </div>
                    )}

                    {isMonedaActiva('COP') && (
                      <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center">
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Pesos (COP)</span>
                        <span className="text-sm font-mono font-black text-slate-800">${Math.round(calcCOP).toLocaleString('es-CO')}</span>
                      </div>
                    )}

                    {isMonedaActiva('VES') && (
                      <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center">
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Bolívares (VES)</span>
                        <span className="text-sm font-mono font-black text-slate-800">Bs. {calcVES.toFixed(2)}</span>
                      </div>
                    )}

                    {isMonedaActiva('BRL') && (
                      <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center">
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">Reales (BRL)</span>
                        <span className="text-sm font-mono font-black text-slate-800">R$ {calcBRL.toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  {articuloSel && costoUSD > 0 && (
                    <div className="pt-2 flex items-center justify-between text-xs font-semibold text-slate-600 border-t border-slate-200/60 mt-2">
                      <span>Utilidad bruta calculada:</span>
                      <span className={`font-mono font-black ${margenUsd >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        ${margenUsd.toFixed(2)} USD ({margenPorcentaje.toFixed(1)}%)
                      </span>
                    </div>
                  )}
                </div>

                {/* BOTONES */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={alCerrar}
                    disabled={guardando}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando || !articuloId || !numIngresado}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {guardando ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" /> Guardando...
                      </>
                    ) : (
                      'Guardar Nuevo Precio'
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* ========================================================================= */}
            {/* PESTAÑA 2: AJUSTE MASIVO POR CATEGORÍA */}
            {/* ========================================================================= */}
            {tabActiva === 'CATEGORIA' && (
              <div className="space-y-5">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    {/* Selector de Categoría */}
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Seleccionar Categoría a Actualizar *
                      </label>
                      <select
                        className="w-full text-xs font-bold p-2.5 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                        value={categoriaSeleccionadaId}
                        onChange={(e) => setCategoriaSeleccionadaId(e.target.value ? Number(e.target.value) : '')}
                      >
                        <option value="">-- Seleccionar Categoría --</option>
                        {categorias.map((c) => (
                          <option key={c.Id} value={c.Id}>
                            [{c.Codigo || 'S/C'}] {c.Nombre} (Utilidad actual: {c.PorcentajeUtilidad}% — {c.TotalArticulos || 0} artículos)
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Nueva Utilidad % */}
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Nueva Utilidad (%) para la Categoría *
                      </label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <NumericInput
                            min="0"
                            step="0.5"
                            className="w-full text-sm font-mono font-black p-2.5 pr-8 border border-slate-300 rounded-xl bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 text-right"
                            value={nuevaUtilidadCategoria}
                            onChange={(e) => {
                              setNuevaUtilidadCategoria(e.target.value);
                              setPreviewRealizado(false);
                            }}
                            placeholder="30"
                          />
                          <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-400">%</span>
                        </div>
                        <button
                          type="button"
                          onClick={handlePrevisualizarCategoria}
                          disabled={cargandoPreview || !categoriaSeleccionadaId}
                          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {cargandoPreview ? (
                            <RefreshCw size={14} className="animate-spin" />
                          ) : (
                            <Eye size={14} />
                          )}
                          Previsualizar
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Checkbox actualizar default */}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="checkActualizarDefecto"
                      checked={actualizarDefectoCat}
                      onChange={(e) => setActualizarDefectoCat(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                    />
                    <label htmlFor="checkActualizarDefecto" className="text-xs text-slate-600 font-semibold cursor-pointer">
                      Actualizar también la utilidad por defecto de la categoría <strong>"{categoriaActualObj?.Nombre || 'seleccionada'}"</strong> a {nuevaUtilidadCategoria}% para futuras compras.
                    </label>
                  </div>
                </div>

                {/* TABLA DE PREVISUALIZACIÓN */}
                {previewRealizado && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-slate-700 uppercase tracking-wide">
                          Previsualización de Impacto
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full">
                          {previsualizacion.length} Artículos
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 font-medium">
                        Utilidad aplicada: <strong className="text-indigo-600">{nuevaUtilidadCategoria}%</strong>
                      </span>
                    </div>

                    {previsualizacion.length === 0 ? (
                      <div className="text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400 text-xs font-medium">
                        No hay artículos registrados bajo esta categoría.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-64 overflow-y-auto divide-y divide-slate-100">
                        <div className="grid grid-cols-12 bg-slate-100/80 p-2.5 text-[10px] font-black uppercase text-slate-500 tracking-wider sticky top-0">
                          <div className="col-span-2">Código</div>
                          <div className="col-span-4">Artículo</div>
                          <div className="col-span-2 text-right">Costo USD</div>
                          <div className="col-span-2 text-right">Precio Actual</div>
                          <div className="col-span-2 text-right text-emerald-700">Nuevo Precio</div>
                        </div>

                        {previsualizacion.map((art) => (
                          <div
                            key={art.Id}
                            className="grid grid-cols-12 p-2.5 items-center hover:bg-slate-50 text-xs transition-colors"
                          >
                            <div className="col-span-2 font-mono font-bold text-slate-500 text-[11px]">
                              {art.Codigo || 'S/C'}
                            </div>
                            <div className="col-span-4 font-bold text-slate-800 truncate" title={art.Nombre}>
                              {art.Nombre}
                            </div>
                            <div className="col-span-2 text-right font-mono text-slate-600">
                              ${Number(art.CostoActualUSD || 0).toFixed(2)}
                            </div>
                            <div className="col-span-2 text-right font-mono text-slate-500 line-through">
                              ${Number(art.PrecioAnteriorUSD || 0).toFixed(2)}
                            </div>
                            <div className="col-span-2 text-right font-mono font-black text-emerald-600 flex items-center justify-end gap-1">
                              <ArrowRight size={11} className="text-slate-400" />
                              ${Number(art.PrecioNuevoUSD || 0).toFixed(2)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* BOTÓN APLICAR CAMBIOS MASIVOS */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div className="text-xs text-slate-500">
                    {previewRealizado && previsualizacion.length > 0 && (
                      <span>
                        Se actualizarán los precios en <strong>USD, COP y VES</strong> de <strong>{previsualizacion.length}</strong> productos.
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={alCerrar}
                      disabled={guardando}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleAplicarCategoria}
                      disabled={guardando || !previewRealizado || previsualizacion.length === 0}
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {guardando ? (
                        <>
                          <RefreshCw size={15} className="animate-spin" /> Aplicando...
                        </>
                      ) : (
                        `Aplicar a los ${previsualizacion.length} artículos`
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL GESTIÓN DE CATEGORÍAS */}
      <ModalGestionCategorias
        abierto={modalCategoriasAbierto}
        alCerrar={() => setModalCategoriasAbierto(false)}
        onCategoriasChange={cargarDatos}
      />
    </>
  );
};
