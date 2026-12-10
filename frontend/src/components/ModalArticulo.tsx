import React, { useState, useEffect, useRef } from 'react';
import api from '../api';
import { Search, X, Plus, Barcode, Save, ArrowLeft, Calendar, PackagePlus, Coins, Tag, Settings } from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';
import { NumericInput } from './NumericInput';
import { ModalGestionCategorias } from './ModalGestionCategorias';
import { handleUppercaseChange } from '../utils/textUtils';

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  articuloParaEditar?: any;
  onSelect?: (articulo: any, config: any) => void;
  tipo?: 'compra' | 'venta';
  soloBusqueda?: boolean;
  monedaCompra?: 'USD' | 'VES' | 'COP' | 'BRL';
  tasaCambio?: number;
  tasaBCV?: number;
}

export const ModalArticulo = ({
  abierto,
  alCerrar,
  articuloParaEditar,
  onSelect,
  tipo = 'compra',
  soloBusqueda = false,
  monedaCompra,
  tasaCambio,
  tasaBCV,
}: Props) => {
  const { formatPrecio, tasaCOP, tasaVES, monedaDefecto } = useCurrency();

  const monedaActiva = monedaCompra || monedaDefecto || 'USD';
  // Tasa del proveedor (o tasa activa de la compra), protegiendo contra mezcla de tasa VES en compras COP
  const tasaCandidata = Number(tasaCambio) > 0 ? Number(tasaCambio) : 0;
  const tasaEfectiva = monedaActiva === 'COP'
    ? (tasaCandidata >= 1000 ? tasaCandidata : (tasaCOP || 4000))
    : monedaActiva === 'VES'
      ? (tasaCandidata > 0 && !(tasaCOP >= 2000 && Math.abs(tasaCandidata - tasaCOP) < 1 && tasaVES > 0 && tasaVES < 2000) ? tasaCandidata : (tasaVES || 1))
      : (tasaCandidata > 0 ? tasaCandidata : 1);
  const simboloMonedaActiva = monedaActiva === 'VES' ? 'Bs.' : monedaActiva === 'COP' ? 'COP$' : '$';

  // Tasa oficial del BCV para ventas y conversiones protegidas
  const tasaOficialBCV = Number(tasaBCV) > 0 ? Number(tasaBCV) : (tasaVES || 1);

  // Factor de protección por diferencial cambiario (cuando compra en USD con tasa proveedor > tasa oficial BCV)
  const tieneDiferencial = monedaActiva === 'USD' && tasaEfectiva > tasaOficialBCV && tasaOficialBCV > 0;
  const factorDiferencial = tieneDiferencial ? (tasaEfectiva / tasaOficialBCV) : 1;
  const porcentajeAjusteDiferencial = tieneDiferencial ? ((factorDiferencial - 1) * 100) : 0;

  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState([]);
  const [modoCrear, setModoCrear] = useState(false);
  const [esExistente, setEsExistente] = useState(false);

  // Rastrea si el precio actual fue ingresado manualmente por el usuario o si debe calcularse por utilidad
  const origenPrecioRef = useRef<'utilidad' | 'manual'>('utilidad');

  const [categorias, setCategorias] = useState<any[]>([]);
  const [ubicaciones, setUbicaciones] = useState<any[]>([]);
  const [mostrarGestionCategorias, setMostrarGestionCategorias] = useState(false);

  const [nuevoArt, setNuevoArt] = useState({
    Id: null,
    Nombre: '',
    Codigo: '',
    CostoCompra: 0,
    PrecioVenta: 0,
    LlevaIva: false,
    CategoriaId: 1,
    UbicacionId: '' as string | number,
    UnidadMedidaId: 1,
    TipoArticulo: 'REVENTA',
    UnidadMedida: 'und',
    RendimientoLote: 1,
    StockMinimo: 0,
    cantBultos: 1,
    unidXBulto: 1,
    porcentajeIva: 0,
    FechaVencimiento: '',
    UtilidadEsperada: 30
  });

  const unidadesTotales = nuevoArt.cantBultos * nuevoArt.unidXBulto;
  // Costo facial según la factura del proveedor
  const costoUnitarioNeto = nuevoArt.unidXBulto > 0 ? (nuevoArt.CostoCompra / nuevoArt.unidXBulto) : 0;
  const costoUnitarioConIva = costoUnitarioNeto * (1 + (nuevoArt.porcentajeIva / 100));

  // Costo real base indexado a tasa BCV (protege el margen neto en Bs frente a la tasa oficial de venta)
  const costoRealBaseNetoUSD = monedaActiva === 'USD'
    ? (costoUnitarioNeto * factorDiferencial)
    : (monedaActiva === 'VES'
        ? (tasaOficialBCV > 0 ? (costoUnitarioNeto / tasaOficialBCV) : costoUnitarioNeto)
        : (tasaEfectiva > 0 ? (costoUnitarioNeto / tasaEfectiva) : costoUnitarioNeto));

  const costoRealBaseConIvaUSD = monedaActiva === 'USD'
    ? (costoUnitarioConIva * factorDiferencial)
    : (monedaActiva === 'VES'
        ? (tasaOficialBCV > 0 ? (costoUnitarioConIva / tasaOficialBCV) : costoUnitarioConIva)
        : (tasaEfectiva > 0 ? (costoUnitarioConIva / tasaEfectiva) : costoUnitarioConIva));

  // Variables para compatibilidad y catálogo
  const costoUnitarioUSD = costoRealBaseNetoUSD;
  const costoConIvaUSD = costoRealBaseConIvaUSD;

  // Costo pagado en Bolívares (en USD es el costo facial * tasa proveedor; en VES es el costo nominal)
  const costoUnitarioVES = monedaActiva === 'VES'
    ? costoUnitarioNeto
    : (monedaActiva === 'USD' ? (costoUnitarioNeto * tasaEfectiva) : (costoRealBaseNetoUSD * tasaOficialBCV));

  const costoUnitarioCOP = monedaActiva === 'COP'
    ? costoUnitarioNeto
    : (costoRealBaseNetoUSD * (tasaCOP || 1));

  // Precios de venta
  const precioVentaUSD = monedaActiva === 'USD'
    ? nuevoArt.PrecioVenta
    : (monedaActiva === 'VES'
        ? (tasaOficialBCV > 0 ? (nuevoArt.PrecioVenta / tasaOficialBCV) : nuevoArt.PrecioVenta)
        : (tasaEfectiva > 0 ? (nuevoArt.PrecioVenta / tasaEfectiva) : nuevoArt.PrecioVenta));

  // La venta en Bolívares en caja siempre se rige por la tasa oficial BCV
  const precioVentaVES = monedaActiva === 'VES'
    ? nuevoArt.PrecioVenta
    : (precioVentaUSD * tasaOficialBCV);

  const precioVentaCOP = monedaActiva === 'COP'
    ? nuevoArt.PrecioVenta
    : (precioVentaUSD * (tasaCOP || 1));

  const cargarCategorias = async () => {
    try {
      const [resCat, resUbi] = await Promise.all([
        api.get('/categorias'),
        api.get('/ubicaciones').catch(() => ({ data: [] })),
      ]);
      setCategorias(resCat.data || []);
      setUbicaciones(Array.isArray(resUbi.data) ? resUbi.data : []);
    } catch (e) {
      console.error("Error al cargar categorías", e);
    }
  };

  const handleCategoriaChange = (catId: number) => {
    origenPrecioRef.current = 'utilidad';
    const catSeleccionada = categorias.find((c: any) => Number(c.Id) === Number(catId));
    const nuevaUtilidad = (catSeleccionada && catSeleccionada.PorcentajeUtilidad !== undefined)
      ? Number(catSeleccionada.PorcentajeUtilidad)
      : nuevoArt.UtilidadEsperada;

    const baseParaPrecio = (monedaActiva === 'USD' && tieneDiferencial)
      ? costoRealBaseConIvaUSD
      : costoUnitarioConIva;
    const nuevoPrecio = baseParaPrecio > 0 ? (baseParaPrecio * (1 + (nuevaUtilidad / 100))) : 0;

    setNuevoArt(prev => ({
      ...prev,
      CategoriaId: Number(catId),
      UtilidadEsperada: Number(nuevaUtilidad),
      PrecioVenta: nuevoPrecio > 0 ? Number(nuevoPrecio.toFixed(2)) : prev.PrecioVenta
    }));
  };

  useEffect(() => {
    if (abierto) {
      cargarCategorias();
      if (articuloParaEditar) {
        origenPrecioRef.current = 'manual';
        setModoCrear(true);
        setEsExistente(true);
        const cantBultos = articuloParaEditar.cantBultos ?? 1;
        const unidXBulto = articuloParaEditar.unidXBulto ?? (articuloParaEditar.Cantidad || 1);
        const costoBulto = articuloParaEditar.costoBulto ?? (articuloParaEditar.CostoCompra ?? (articuloParaEditar.CostoUnitario ? articuloParaEditar.CostoUnitario * unidXBulto : 0));
        const porcentajeIva = articuloParaEditar.PorcentajeIVA ?? (articuloParaEditar.porcentajeIva ?? (articuloParaEditar.EsExento ? 0 : 16));

        setNuevoArt({
          Id: articuloParaEditar.Id || articuloParaEditar.ArticuloId,
          Nombre: (articuloParaEditar.Producto || articuloParaEditar.Nombre || '').toUpperCase(),
          Codigo: (articuloParaEditar.Codigo || '').toUpperCase(),
          CostoCompra: costoBulto,
          PrecioVenta: articuloParaEditar.PrecioVenta || 0,
          LlevaIva: porcentajeIva > 0,
          CategoriaId: articuloParaEditar.CategoriaId || 1,
          UbicacionId: articuloParaEditar.UbicacionId || '',
          UnidadMedidaId: articuloParaEditar.UnidadMedidaId || 1,
          TipoArticulo: articuloParaEditar.TipoArticulo || 'REVENTA',
          UnidadMedida: articuloParaEditar.UnidadMedida || 'und',
          RendimientoLote: Number(articuloParaEditar.RendimientoLote || 1),
          StockMinimo: Number(articuloParaEditar.StockMinimo || 0),
          cantBultos: cantBultos,
          unidXBulto: unidXBulto,
          porcentajeIva: porcentajeIva,
          FechaVencimiento: articuloParaEditar.FechaVencimiento || articuloParaEditar.fechaVencimiento || '',
          UtilidadEsperada: articuloParaEditar.UtilidadEsperada ?? articuloParaEditar.Margen ?? 30
        });
      } else {
        origenPrecioRef.current = 'utilidad';
        setModoCrear(false);
        setEsExistente(false);
        setBusqueda('');
        setNuevoArt({
          Id: null, Nombre: '', Codigo: '', CostoCompra: 0, PrecioVenta: 0, LlevaIva: false,
          CategoriaId: 1, UbicacionId: '', UnidadMedidaId: 1, TipoArticulo: 'REVENTA', UnidadMedida: 'und',
          RendimientoLote: 1, StockMinimo: 0, cantBultos: 1, unidXBulto: 1, porcentajeIva: 0,
          FechaVencimiento: '', UtilidadEsperada: 30
        });
      }
    }
  }, [abierto, articuloParaEditar]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (busqueda.length > 1) {
        api.get(`/articulos?q=${encodeURIComponent(busqueda.trim())}&contexto=${tipo}`).then(res => setResultados(res.data));
      } else {
        setResultados([]);
      }
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [busqueda, tipo]);

  useEffect(() => {
    const baseParaPrecio = (monedaActiva === 'USD' && tieneDiferencial)
      ? costoRealBaseConIvaUSD
      : costoUnitarioConIva;

    if (origenPrecioRef.current === 'utilidad') {
      if (baseParaPrecio > 0 && nuevoArt.UtilidadEsperada >= 0) {
        const nuevoPrecio = Number((baseParaPrecio * (1 + (nuevoArt.UtilidadEsperada / 100))).toFixed(2));
        setNuevoArt(prev => {
          if (prev.PrecioVenta !== nuevoPrecio) {
            return { ...prev, PrecioVenta: nuevoPrecio };
          }
          return prev;
        });
      }
    } else {
      // Si el usuario fijó un precio personalizado o viene de un producto existente,
      // respetamos el PrecioVenta intacto y solo recalculamos informativamente el margen.
      if (baseParaPrecio > 0 && nuevoArt.PrecioVenta > 0) {
        const utilCalculada = Number((((nuevoArt.PrecioVenta / baseParaPrecio) - 1) * 100).toFixed(2));
        setNuevoArt(prev => {
          if (prev.UtilidadEsperada !== utilCalculada) {
            return { ...prev, UtilidadEsperada: utilCalculada };
          }
          return prev;
        });
      }
    }
  }, [costoUnitarioConIva, costoRealBaseConIvaUSD, tieneDiferencial, monedaActiva]);

  if (!abierto) return null;

  const prepararItem = (art: any) => {
    if (tipo === 'venta') {
      if (typeof onSelect === 'function') {
        const precioUnitarioUSD = Number(art.PrecioVentaUSD ?? art.PrecioVenta ?? 0);
        const costoUnitarioUSD = Number(art.CostoCompraUSD ?? art.CostoCompra ?? 0);
        onSelect(art, {
          cantidad: 1,
          costo: costoUnitarioUSD > 0 ? costoUnitarioUSD : precioUnitarioUSD,
          precioVenta: precioUnitarioUSD
        });
        alCerrar();
      }
    } else {
      setEsExistente(true);
      setModoCrear(true);

      const costoUSD = Number(art.CostoCompraUSD ?? art.CostoCompra ?? art.PrecioCosto ?? 0);
      const precioUSD = Number(art.PrecioVentaUSD ?? art.PrecioVenta ?? 0);
      let costoInicial = costoUSD;
      let precioInicial = precioUSD;

      // Precargar en la moneda correspondiente a la compra
      if (monedaActiva === 'VES') {
        costoInicial = costoUSD > 0 ? (costoUSD * tasaEfectiva) : Number(art.CostoCompraVES || 0);
        precioInicial = precioUSD > 0 ? (precioUSD * tasaOficialBCV) : Number(art.PrecioVentaVES || 0);
      } else if (monedaActiva === 'COP') {
        costoInicial = Number(art.CostoCompraCOP) > 0 ? Number(art.CostoCompraCOP) : (costoUSD * tasaEfectiva);
        precioInicial = Number(art.PrecioVentaCOP) > 0 ? Math.round(Number(art.PrecioVentaCOP)) : Math.round(precioUSD * tasaEfectiva);
      } else {
        costoInicial = costoUSD;
        precioInicial = precioUSD;
      }

      origenPrecioRef.current = (precioInicial > 0 ? 'manual' : 'utilidad');

      setNuevoArt({
        Id: art.Id || art.ArticuloId,
        Nombre: (art.Nombre || art.Producto || '').toUpperCase(),
        Codigo: (art.Codigo || '').toUpperCase(),
        CostoCompra: Number(costoInicial.toFixed(2)),
        PrecioVenta: Number(precioInicial.toFixed(2)),
        LlevaIva: !art.EsExento,
        CategoriaId: art.CategoriaId || 1,
        UbicacionId: art.UbicacionId || '',
        UnidadMedidaId: art.UnidadMedidaId || 1,
        TipoArticulo: art.TipoArticulo || 'REVENTA',
        UnidadMedida: art.UnidadMedida || 'und',
        RendimientoLote: Number(art.RendimientoLote || 1),
        StockMinimo: Number(art.StockMinimo || 0),
        cantBultos: 1,
        unidXBulto: 1,
        porcentajeIva: art.EsExento ? 0 : (art.PorcentajeIva ?? 16),
        FechaVencimiento: art.FechaVencimiento || '',
        UtilidadEsperada: art.UtilidadEsperada ?? (art.CategoriaUtilidad ?? 30)
      });
    }
  };

  const handleCrearYSeleccionar = async () => {
    if (typeof onSelect !== 'function') return alCerrar();

    try {
      const nombreFinal = nuevoArt.Nombre.trim();
      if (!nombreFinal) return alert("El nombre es obligatorio.");

      // Sincronizar catálogo: Costo base y precios en USD (4 decimales), VES y COP
      const datosCompra = {
        CostoCompra: parseFloat(costoUnitarioUSD.toFixed(4)),
        PrecioVenta: parseFloat(precioVentaUSD.toFixed(4)),
        EsExento: nuevoArt.porcentajeIva === 0,
        FechaVencimiento: nuevoArt.FechaVencimiento || null,
        UtilidadEsperada: Number(nuevoArt.UtilidadEsperada),
        CategoriaId: Number(nuevoArt.CategoriaId || 1),
        UbicacionId: nuevoArt.UbicacionId ? Number(nuevoArt.UbicacionId) : null,
        TipoArticulo: nuevoArt.TipoArticulo || 'REVENTA',
        UnidadMedida: nuevoArt.UnidadMedida || 'und',
        RendimientoLote: Number(nuevoArt.RendimientoLote || 1),
        StockMinimo: Number(nuevoArt.StockMinimo || 0),
        PrecioVentaUSD: parseFloat(precioVentaUSD.toFixed(4)),
        PrecioVentaCOP: Math.round(precioVentaCOP),
        PrecioVentaVES: parseFloat(precioVentaVES.toFixed(2)),
        CostoCompraUSD: parseFloat(costoUnitarioUSD.toFixed(4)),
        CostoCompraCOP: parseFloat(costoUnitarioCOP.toFixed(2)),
        CostoCompraVES: parseFloat(costoUnitarioVES.toFixed(2)),
      };

      let res;
      if (esExistente) {
        res = await api.put('/articulos/entrada', {
          Id: nuevoArt.Id,
          Nombre: nombreFinal.toUpperCase(),
          ...datosCompra
        });
      } else {
        res = await api.post('/articulos', {
          Nombre: nombreFinal.toUpperCase(),
          Codigo: nuevoArt.Codigo.toUpperCase() || `ART-${Math.floor(Math.random() * 1000)}`,
          Descripcion: "",
          ...datosCompra
        });
      }

      // En la compra mantenemos el costo exacto en la moneda de la factura (ej: VES)
      onSelect(res.data, {
        cantidad: unidadesTotales,
        cantBultos: nuevoArt.cantBultos,
        unidXBulto: nuevoArt.unidXBulto,
        costoBulto: nuevoArt.CostoCompra,
        costo: costoUnitarioNeto,
        costoUnitarioNeto: costoUnitarioNeto,
        costoUnitarioConIva: costoUnitarioConIva,
        costoUnitarioUSD: costoUnitarioUSD,
        costoUnitarioVES: costoUnitarioVES,
        costoUnitarioCOP: costoUnitarioCOP,
        porcentajeIva: nuevoArt.porcentajeIva,
        tieneIVA: nuevoArt.porcentajeIva > 0,
        precioVenta: nuevoArt.PrecioVenta,
        precioVentaUSD: precioVentaUSD,
        precioVentaVES: precioVentaVES,
        precioVentaCOP: precioVentaCOP,
        fechaVencimiento: nuevoArt.FechaVencimiento
      });

      alCerrar();
    } catch (error: any) {
      console.error("Error:", error.response?.data);
      alert(error.response?.data?.message || "Error al procesar");
    }
  };

  const inputStyle = "w-full mt-1 p-2 sm:p-2.5 bg-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-bold text-xs sm:text-sm";
  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => e.target.select();

  const handlePrecioVentaChange = (val: number) => {
    origenPrecioRef.current = 'manual';
    let nuevaUtilidad = nuevoArt.UtilidadEsperada;
    const baseCosto = (monedaActiva === 'USD' && tieneDiferencial)
      ? costoRealBaseConIvaUSD
      : costoUnitarioConIva;
    if (baseCosto > 0) {
      nuevaUtilidad = ((val / baseCosto) - 1) * 100;
    }
    setNuevoArt(prev => ({
      ...prev,
      PrecioVenta: val,
      UtilidadEsperada: Number(nuevaUtilidad.toFixed(2))
    }));
  };

  const handleUtilidadChange = (nuevaUtilidad: number) => {
    origenPrecioRef.current = 'utilidad';
    const baseParaPrecio = (monedaActiva === 'USD' && tieneDiferencial)
      ? costoRealBaseConIvaUSD
      : costoUnitarioConIva;
    const nuevoPrecio = baseParaPrecio > 0 ? (baseParaPrecio * (1 + (nuevaUtilidad / 100))) : 0;
    setNuevoArt(prev => ({
      ...prev,
      UtilidadEsperada: nuevaUtilidad,
      PrecioVenta: Number(nuevoPrecio.toFixed(2))
    }));
  };

  const categoriaActiva = categorias.find((c: any) => Number(c.Id) === Number(nuevoArt.CategoriaId));

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex justify-center items-center z-[999] p-2 sm:p-4 overflow-hidden">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl lg:max-w-3xl max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">

        {/* Cabecera Pinned */}
        <div className="px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center shrink-0">
          <h3 className="font-bold text-slate-700 flex items-center gap-2 uppercase text-xs sm:text-sm tracking-tight">
            {modoCrear ? <PackagePlus className="text-green-600" size={18} /> : <Search className="text-blue-600" size={18} />}
            <span>
              {articuloParaEditar ? 'Editar Producto en Compra' : esExistente ? 'Configurar Ingreso' : modoCrear ? 'Nuevo Producto' : 'Buscador de Productos'}
            </span>
          </h3>
          <button 
            type="button"
            onClick={alCerrar} 
            className="hover:bg-slate-200 text-slate-400 hover:text-slate-700 p-1.5 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Contenido con scroll vertical automático */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5 min-h-0">
          {!modoCrear ? (
            <div className="animate-in fade-in duration-300 space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-3 text-slate-400" size={18} />
                  <input 
                    autoFocus 
                    className="w-full pl-10 pr-3 py-2.5 bg-slate-100 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-medium text-xs sm:text-sm"
                    placeholder="Escribe nombre o código..." 
                    value={busqueda} 
                    onChange={(e) => setBusqueda(e.target.value)} 
                  />
                </div>
                {!soloBusqueda && (
                  <button 
                    type="button"
                    onClick={() => { 
                      origenPrecioRef.current = 'utilidad';
                      setModoCrear(true); 
                      setEsExistente(false);
                      const catDef = categorias[0];
                      setNuevoArt({
                        Id: null, Nombre: '', Codigo: '', CostoCompra: 0, PrecioVenta: 0, LlevaIva: false,
                        CategoriaId: catDef ? catDef.Id : 1, UbicacionId: '', UnidadMedidaId: 1,
                        TipoArticulo: 'REVENTA', UnidadMedida: 'und', RendimientoLote: 1, StockMinimo: 0,
                        cantBultos: 1, unidXBulto: 1, porcentajeIva: 0,
                        FechaVencimiento: '', UtilidadEsperada: catDef ? Number(catDef.PorcentajeUtilidad) : 30
                      });
                    }} 
                    className="bg-green-600 hover:bg-green-700 text-white px-3 sm:px-4 py-2.5 rounded-xl font-bold shadow-md flex items-center gap-1.5 text-xs sm:text-sm shrink-0"
                  >
                    <Plus size={18} />
                    <span className="hidden sm:inline">Nuevo</span>
                  </button>
                )}
              </div>

              <div className="max-h-[50vh] sm:max-h-[55vh] overflow-y-auto divide-y divide-slate-100 pr-1">
                {resultados.length === 0 && busqueda.length > 1 && (
                  <div className="py-8 text-center text-slate-400 text-xs sm:text-sm">
                    No se encontraron productos que coincidan con &quot;{busqueda}&quot;
                  </div>
                )}
                {resultados.map((art: any) => {
                  const montoUsd = Number(tipo === 'venta' ? (art.PrecioVentaUSD ?? art.PrecioVenta ?? 0) : (art.CostoCompraUSD ?? art.CostoCompra ?? art.PrecioCosto ?? 0));
                  return (
                    <div
                      key={art.Id}
                      onClick={() => prepararItem(art)}
                      className="p-3 sm:p-3.5 hover:bg-blue-50/50 cursor-pointer flex justify-between items-center group transition-all rounded-xl"
                    >
                      {/* SECCIÓN IZQUIERDA: ÍCONO Y DATOS PRINCIPALES */}
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <div className="p-2 bg-slate-100 rounded-lg group-hover:bg-blue-100 transition-colors shrink-0">
                          <Barcode size={18} className="text-slate-400 group-hover:text-blue-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 text-sm sm:text-base leading-tight uppercase truncate">
                            {art.Nombre || art.Producto}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="text-[10px] text-slate-400 font-mono tracking-wider">
                              CÓD: <span className="font-bold text-slate-600">{art.Codigo || 'S/C'}</span>
                            </span>
                            {art.CategoriaNombre && (
                              <span className="text-[9px] bg-slate-100 text-slate-600 font-bold px-1.5 py-0.5 rounded border border-slate-200">
                                {art.CategoriaNombre} ({art.CategoriaUtilidad || 30}%)
                              </span>
                            )}
                            {art.TipoArticulo && (
                              <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border ${
                                art.TipoArticulo === 'PREPARADO' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                art.TipoArticulo === 'PRODUCCION' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                                art.TipoArticulo === 'INSUMO' ? 'bg-sky-50 text-sky-700 border-sky-200' :
                                'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}>
                                {art.TipoArticulo}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* SECCIÓN DERECHA: STOCK Y PRECIO */}
                      <div className="flex gap-4 sm:gap-6 items-center shrink-0">
                        <div className="text-center min-w-[45px]">
                          <p className="text-[9px] font-black text-slate-400 uppercase leading-none mb-1">Stock</p>
                          <p className="text-base sm:text-lg font-bold text-red-500">
                            {art.TipoArticulo === 'PREPARADO' ? 'Receta' : (art.Existencia ?? 0)}{' '}
                            <span className="text-[10px] font-medium">{art.UnidadMedida || 'und'}</span>
                          </p>
                        </div>

                        <div className="text-right min-w-[100px] sm:min-w-[120px]">
                          <p className="text-[9px] font-black text-slate-400 uppercase leading-none mb-1">Precio ({monedaDefecto})</p>
                          <p className="text-base sm:text-lg font-black text-slate-800">
                            {formatPrecio(montoUsd)}
                          </p>
                          {monedaDefecto !== 'USD' && (
                            <p className="text-[10px] text-slate-400 font-mono font-semibold">
                              ${montoUsd.toFixed(2)} USD
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-200">
              {/* Código y Nombre en fila responsiva */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Código</label>
                  <input 
                    type="text"
                    className={`${inputStyle} ${esExistente ? 'bg-slate-200 text-slate-500 cursor-not-allowed' : ''}`}
                    value={nuevoArt.Codigo}
                    readOnly={esExistente}
                    onChange={e => handleUppercaseChange(e, val => setNuevoArt(prev => ({ ...prev, Codigo: val })))} 
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Nombre del Producto</label>
                    {esExistente && (
                      <span className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                        Editable
                      </span>
                    )}
                  </div>
                  <input 
                    type="text"
                    className={inputStyle}
                    value={nuevoArt.Nombre}
                    onChange={e => handleUppercaseChange(e, val => setNuevoArt(prev => ({ ...prev, Nombre: val })))} 
                    placeholder="NOMBRE DEL PRODUCTO"
                  />
                </div>
              </div>

              {/* Selector de Categoría compacto */}
              <div className="bg-indigo-50/60 p-2.5 sm:p-3 rounded-xl border border-indigo-100">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-black text-indigo-700 uppercase flex items-center gap-1.5">
                    <Tag size={13} className="text-indigo-600" /> Categoría (Define Margen Sugerido)
                  </label>
                  <button
                    type="button"
                    onClick={() => setMostrarGestionCategorias(true)}
                    className="text-[10px] sm:text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 hover:underline"
                  >
                    <Settings size={12} /> Gestionar Categorías
                  </button>
                </div>
                <div className="flex gap-2">
                  <select
                    className="flex-1 p-2 sm:p-2.5 bg-white rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-xs border border-indigo-200 cursor-pointer shadow-xs"
                    value={nuevoArt.CategoriaId || 1}
                    onChange={(e) => handleCategoriaChange(Number(e.target.value))}
                  >
                    {categorias.map((cat) => (
                      <option key={cat.Id} value={cat.Id}>
                        {cat.Nombre} — {Number(cat.PorcentajeUtilidad || 0)}% Utilidad Base
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    title="Nueva categoría"
                    onClick={() => setMostrarGestionCategorias(true)}
                    className="px-2.5 sm:px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center justify-center shadow-xs transition-colors shrink-0"
                  >
                    <Plus size={16} />
                  </button>
                </div>

                {/* Clasificación Cafetería / Heladería: Tipo de Mercancía y Unidad de Medida */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2.5 pt-2.5 border-t border-indigo-100">
                  <div>
                    <label className="text-[9px] font-black text-indigo-700 uppercase">Tipo de Mercancía</label>
                    <select
                      className="w-full mt-1 p-2 bg-white rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-xs border border-indigo-200 cursor-pointer"
                      value={nuevoArt.TipoArticulo}
                      onChange={e => setNuevoArt(prev => ({ ...prev, TipoArticulo: e.target.value }))}
                    >
                      <option value="REVENTA">REVENTA DIRECTA (Dulces/Bebidas)</option>
                      <option value="INSUMO">INSUMO / MATERIA PRIMA (Leche/Café/Helado)</option>
                      <option value="PREPARADO">PREPARADO AL MOMENTO (Receta/Escandallo)</option>
                      <option value="PRODUCCION">PRODUCCIÓN INTERNA (Galletas/Tortas)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-indigo-700 uppercase">Unidad de Control</label>
                    <select
                      className="w-full mt-1 p-2 bg-white rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-xs border border-indigo-200 cursor-pointer"
                      value={nuevoArt.UnidadMedida}
                      onChange={e => setNuevoArt(prev => ({ ...prev, UnidadMedida: e.target.value }))}
                    >
                      <option value="und">Unidad (und)</option>
                      <option value="g">Gramos (g)</option>
                      <option value="kg">Kilogramos (kg)</option>
                      <option value="ml">Mililitros (ml)</option>
                      <option value="L">Litros (L)</option>
                      <option value="oz">Onzas (oz)</option>
                      <option value="porcion">Porción (porcion)</option>
                      <option value="bola">Bola de Helado (bola)</option>
                      <option value="vaso">Vaso / Copa (vaso)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-indigo-700 uppercase">Stock Mínimo Alerta</label>
                    <NumericInput
                      className="w-full mt-1 p-2 bg-white rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-xs border border-indigo-200"
                      value={nuevoArt.StockMinimo}
                      onFocus={handleFocus}
                      onChange={e => setNuevoArt(prev => ({ ...prev, StockMinimo: Number(e.target.value) }))}
                    />
                  </div>
                </div>
                {ubicaciones.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-indigo-100">
                    <label className="text-[9px] font-black text-indigo-700 uppercase">Ubicación Física (Estante / Vitrina / Nevera)</label>
                    <select
                      className="w-full mt-1 p-2 bg-white rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-xs border border-indigo-200 cursor-pointer"
                      value={nuevoArt.UbicacionId}
                      onChange={(e) => setNuevoArt(prev => ({ ...prev, UbicacionId: e.target.value }))}
                    >
                      <option value="">— Sin Ubicación Asignada —</option>
                      {ubicaciones.map((u) => (
                        <option key={u.Id} value={u.Id}>{u.Nombre}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Recuadro de Ingreso: Bultos, Costos, IVA y Cálculos */}
              <div className="p-3 sm:p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase">Cant. Bultos</label>
                    <NumericInput className={inputStyle} value={nuevoArt.cantBultos} onFocus={handleFocus}
                      onChange={e => setNuevoArt({ ...nuevoArt, cantBultos: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase">Unid x Bulto</label>
                    <NumericInput className={inputStyle} value={nuevoArt.unidXBulto} onFocus={handleFocus}
                      onChange={e => setNuevoArt({ ...nuevoArt, unidXBulto: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase">Costo Bulto ({monedaActiva})</label>
                    <NumericInput className={inputStyle} value={nuevoArt.CostoCompra} onFocus={handleFocus}
                      onChange={e => setNuevoArt({ ...nuevoArt, CostoCompra: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase flex items-center gap-1 truncate">
                      <Calendar size={11} className="text-blue-500 shrink-0" /> F. Vencimiento
                    </label>
                    <input
                      type="date"
                      className={`${inputStyle} text-center`}
                      value={nuevoArt.FechaVencimiento}
                      onChange={e => setNuevoArt({ ...nuevoArt, FechaVencimiento: e.target.value })}
                    />
                  </div>
                </div>

                {/* Fila IVA y Resumen de Costo */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[9px] font-black text-slate-500 uppercase">Seleccionar IVA (%)</label>
                    <div className="flex bg-white p-1 rounded-xl border border-slate-200 gap-1">
                      {[0, 5, 16, 19].map((val) => (
                        <button 
                          key={val} 
                          type="button" 
                          onClick={() => setNuevoArt({ ...nuevoArt, porcentajeIva: val })}
                          className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all ${nuevoArt.porcentajeIva === val ? "bg-blue-600 text-white shadow-xs" : "text-slate-500 hover:bg-slate-100"}`}
                        >
                          {val === 0 ? 'EXENTO' : `${val}%`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-3 bg-white p-2 sm:p-2.5 rounded-xl border border-slate-200 text-center flex flex-col justify-center">
                    <p className="text-[8px] font-black text-slate-400 uppercase">Unidades Totales</p>
                    <p className="text-base sm:text-lg font-black text-slate-700 leading-tight">{unidadesTotales}</p>
                  </div>

                  <div className="sm:col-span-3 bg-emerald-600 p-2 sm:p-2.5 rounded-xl text-white text-center shadow-xs flex flex-col justify-center">
                    <p className="text-[8px] font-black text-emerald-100 uppercase truncate">
                      Costo Unit + IVA ({nuevoArt.porcentajeIva === 0 ? 'EXENTO' : `${nuevoArt.porcentajeIva}%`})
                    </p>
                    <p className="text-sm sm:text-base font-black truncate leading-tight">
                      {simboloMonedaActiva} {costoUnitarioConIva.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    {monedaActiva !== 'USD' && (
                      <p className="text-[9px] text-emerald-100 font-mono font-bold">
                        ≈ ${costoConIvaUSD.toFixed(2)} USD
                      </p>
                    )}
                  </div>
                </div>

                {tieneDiferencial && (
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-2.5 text-xs text-blue-900 space-y-1 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
                      <span className="flex items-center gap-1 text-blue-700 font-black uppercase text-[10px] tracking-wide">
                        ⚡ Protección de Brecha Cambiaria
                      </span>
                      <span className="text-[9px] bg-blue-200 text-blue-800 px-1.5 py-0.5 rounded font-mono font-bold">
                        x{factorDiferencial.toFixed(4)} (+{porcentajeAjusteDiferencial.toFixed(2)}%)
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px] sm:text-[11px] text-slate-600">
                      <span>Costo facial en Bs. (Tasa Proveedor):</span>
                      <strong className="font-mono text-slate-800">Bs. {costoUnitarioVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                    </div>
                    <div className="flex justify-between text-[10px] sm:text-[11px] text-blue-800 font-bold border-t border-blue-200/80 pt-1">
                      <span>Costo Real Indexado a BCV ({tasaOficialBCV.toLocaleString('es-VE')} Bs.):</span>
                      <strong className="font-mono text-blue-900">${costoRealBaseConIvaUSD.toFixed(2)} USD</strong>
                    </div>
                  </div>
                )}
              </div>

              {/* Margen y Precio Final en 2 columnas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="bg-blue-50/60 p-2.5 sm:p-3 rounded-xl border border-blue-100">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-black text-blue-600 uppercase flex items-center gap-1">Utilidad Esperada (%)</label>
                    {categoriaActiva && (
                      <button
                        type="button"
                        onClick={() => handleCategoriaChange(nuevoArt.CategoriaId)}
                        className="text-[9px] text-indigo-600 font-bold hover:underline"
                        title="Restablecer al margen por defecto de la categoría"
                      >
                        Reset Cat ({Number(categoriaActiva.PorcentajeUtilidad || 0)}%)
                      </button>
                    )}
                  </div>
                  <NumericInput 
                    className="w-full p-2 sm:p-2.5 bg-white border border-blue-200 rounded-xl outline-none font-black text-blue-700 text-xl sm:text-2xl text-center shadow-xs" 
                    onFocus={handleFocus}
                    value={nuevoArt.UtilidadEsperada} 
                    onChange={e => handleUtilidadChange(Number(e.target.value))} 
                  />
                </div>

                <div className="bg-emerald-50/60 p-2.5 sm:p-3 rounded-xl border border-emerald-100">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-black text-emerald-700 uppercase">Precio Venta Final ({monedaActiva})</label>
                    {monedaActiva !== 'USD' && (
                      <span className="text-[10px] text-slate-500 font-mono font-bold">
                        ≈ ${precioVentaUSD.toFixed(2)} USD
                      </span>
                    )}
                  </div>
                  <NumericInput 
                    className="w-full p-2 sm:p-2.5 bg-white border border-emerald-300 rounded-xl outline-none font-black text-emerald-700 text-xl sm:text-2xl text-center shadow-xs" 
                    onFocus={handleFocus}
                    value={nuevoArt.PrecioVenta} 
                    onChange={e => handlePrecioVentaChange(Number(e.target.value))} 
                  />
                  {monedaActiva === 'USD' && (
                    <p className="text-[10px] text-slate-500 font-semibold font-mono text-right mt-1 truncate">
                      ≈ Bs. {precioVentaVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Tasa BCV)
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Pinned para acciones de modoCrear */}
        {modoCrear && (
          <div className="px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50 border-t border-slate-200 flex gap-2 sm:gap-3 shrink-0">
            <button 
              type="button"
              onClick={articuloParaEditar ? alCerrar : () => setModoCrear(false)} 
              className="flex-1 py-2.5 sm:py-3 text-slate-600 font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200/70 bg-white border border-slate-200 rounded-xl transition-all text-xs sm:text-sm shadow-xs"
            >
              <ArrowLeft size={16} /> {articuloParaEditar ? 'Cancelar' : 'Volver'}
            </button>
            <button 
              type="button"
              onClick={handleCrearYSeleccionar} 
              className="flex-[2] py-2.5 sm:py-3 bg-green-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-md hover:bg-green-700 active:scale-[0.99] transition-all uppercase text-xs sm:text-sm tracking-wider"
            >
              <Save size={18} /> {articuloParaEditar ? 'Actualizar en Compra' : esExistente ? 'Confirmar Ingreso' : 'Registrar Producto'}
            </button>
          </div>
        )}
      </div>

      {/* Modal de Gestión de Categorías */}
      {mostrarGestionCategorias && (
        <ModalGestionCategorias
          abierto={mostrarGestionCategorias}
          alCerrar={() => {
            setMostrarGestionCategorias(false);
            cargarCategorias();
          }}
          onCategoriasChange={cargarCategorias}
        />
      )}
    </div>
  );
};